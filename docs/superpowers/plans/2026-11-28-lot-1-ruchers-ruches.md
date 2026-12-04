# Lot 1 : ruchers et ruches dans l'interface mobile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reprendre dans l'interface mobile toutes les fonctions « ruchers et ruches » de la version complete, puis retirer les liens « Version complete » qu'elles remplacent.

**Architecture:** Client vanilla en modules ES (`backend/app/static/app/js/mobile/`), briques communes `js/mobile/formulaires.js` (`formulairePage`, `champ`, `select`, `confirmer`) et `js/mobile/ui.js` (`el`, `ouvrirPanneau`, `notice`, `boutonRetour`, `grandTitre`). Aucune route API ne change : on appelle les routes existantes, avec leurs regles (ruches.py, ruchers.py, reines.py, statistiques.py). Tests Playwright par domaine dans des specs separees qui importent `tests/e2e/aides-mobile.js`.

**Tech Stack:** JavaScript ES modules sans build ; Playwright 1.55.0 dans Docker.

**Spec:** `docs/superpowers/specs/2026-11-28-interface-unique-design.md` (sections 5, 6 lot 1, 7, 11).

## Global Constraints

- Branche `feat/lot1-ruchers`. Ne pas toucher `index.html` ni les modules du client complet, ni le serveur.
- Formulaires longs en page (`formulairePage`), actions courtes en panneau (`ouvrirPanneau`), confirmations par `confirmer({ titre, texte, libelle, danger })` (jamais `window.confirm`).
- Textes repris de la version complete quand ils existent (voir chaque tache). Messages d'erreur : `Enregistrement impossible : <message serveur>` (deja fait par `formulairePage`) ou `<Action> impossible : <message serveur>`.
- Style v1 : pas d'`innerHTML` ; cibles 44 px ; nouvelles classes CSS dans `mobile.css` seulement si aucune existante ne convient.
- Tests : `bash scripts/linux/check_client_assets.sh` ; `bash scripts/linux/e2e_test.sh <url> tests/e2e/<spec>` ; jamais contre la beta ; aucun test supprime.
- Regles serveur a respecter telles quelles (ne pas les dupliquer cote client) : PUT remplace tout le rucher ou toute la ruche (renvoyer tous les champs, sinon GPS, reine ou materiel sont effaces) ; suppression d'un rucher refusee (409) s'il contient des ruches ; tags derives (`source: "derive"`, ex. « a surveiller », « atelier ») non retirables ; demontage = elements au stock, reine terminee, ruche archivee (D3) ; transvasement = colonie, reine, visites et identifiant conserves (F9).

## Review Focus

- Modifier une ruche ou un rucher sans toucher a certains champs : les valeurs existantes (GPS, reine, cadres, materiel) restent identiques apres enregistrement.
- Supprimer un rucher qui contient des ruches sans autre rucher disponible : message clair, aucune action possible, pas d'erreur.
- Action refusee par le serveur (identifiant deja utilise 409, stock insuffisant 409 au transvasement) : message lisible, formulaire toujours utilisable.
- Panneau de confirmation ferme par le fond ou Echap : l'action n'est pas executee.
- Liste du rucher apres un deplacement, un demontage ou un transvasement : rafraichie, sans ruche fantome.

---

### Task 1 (agent A) : ecran Rucher complet

**Files:** `js/mobile/ruchers.js` (remplacer ses `formulaire`, `champ`, `select` locaux par ceux de `formulaires.js`), `mobile.css` si besoin, nouveau `tests/e2e/mobile-ruchers.spec.js`.

1. **Modifier le rucher** : bouton « Modifier » sur l'ecran Rucher -> page `modifier-rucher` (`{ rucherId }`). Champs pre-remplis : Nom (requis, 150), Biotope (`TERRAINS`, defaut « autre » si vide), Activite (actif / inactif), Peuplement (peuple / vide), Latitude et Longitude (nombre, facultatifs, -90..90 et -180..180). `PUT /ruchers/{id}` avec tous les champs. Note sous le formulaire : « Les ruches du rucher restent en place apres modification. »
2. **Supprimer le rucher** : action dans la page de modification (bouton `m-danger` « Supprimer le rucher »). Ruches au terrain presentes : panneau « Ce rucher contient N ruche(s). Transhume-les vers un autre rucher avant de le supprimer : leur historique est conserve. », liste des autres ruchers, bouton « Transhumer les ruches » (`POST /ruches/move`), puis on enchaine sur la confirmation. Aucun autre rucher : « Cree d'abord un autre rucher pour y transhumer ces ruches. », rien d'autre. Rucher vide : `confirmer` « Le rucher <nom> est vide. Confirmer sa suppression definitive ? », libelle « Supprimer definitivement », `danger`. `DELETE /ruchers/{id}` puis retour a la liste des ruchers et `notice("Rucher <nom> supprime.")`.
3. **Statistiques du rucher** : section sur l'ecran Rucher sous les boutons, `GET /statistiques/fiche-rucher?rucher_id=` (annee civile par defaut) : cartes Ruches actives, Visitees (x/actives), Visites, Note moyenne /5, Couvain moyen %, Reines actives, Age moyen des reines, Reines de 2 ans et plus, Miel recolte kg ; puis « Miel par ruche » et « Ruches a surveiller » (identifiant + motifs). Valeur absente : « - ».
4. **Deplacer plusieurs ruches** : bouton « Selectionner » sur l'ecran Rucher ; la liste passe en mode selection (cases, compteur « N ruche(s) selectionnee(s) ») et un bouton « Deplacer » ouvre un panneau de destination : « Atelier : stocker telle quelle », « Atelier : demonter (elements remis en stock) », puis les autres ruchers. Demonter : `confirmer` avec le texte « Demonter N ruche(s) ? Les elements reviennent dans le stock de l'Atelier, la reine active est terminee et la ruche sort de la liste. Ses visites et recoltes restent dans l'historique. », `danger`, puis `POST /ruches/demontage { ruche_ids }`. Sinon `POST /ruches/move { ruche_ids, target_rucher_id, move_to_atelier }`. Notices « N ruche(s) deplacee(s). » / « N ruche(s) demontee(s), elements remis en stock. ».
5. Tests (spec `mobile-ruchers.spec.js`, `test.use(VUE_MOBILE)`) : modifier le rucher en gardant le GPS pose par l'API ; supprimer un rucher vide ; suppression avec ruches -> transhumance puis suppression ; suppression sans autre rucher -> message ; statistiques affichees ; selection + deplacement vers un autre rucher ; selection + demontage avec annulation (rien ne change) puis confirmation. `collecterErreurs` vide a la fin de chaque test.

### Task 2 (agent B) : fiche ruche complete

**Files:** `js/mobile/fiche-ruche.js` (remplacer ses briques locales par `formulaires.js`), `mobile.css` si besoin, nouveau `tests/e2e/mobile-fiche-ruche.spec.js`.

1. **Modifier la ruche** : l'action « Modifier la ruche » ouvre la page `modifier-ruche` (`{ rucheId }`) au lieu de la version complete ; supprimer `versionComplete` de ce fichier. Champs pre-remplis depuis `GET /ruches/{id}` : Identifiant (requis, 100), Type (references type-ruche, « Non renseigne »), Statut (references statut-ruche), Format (dadant, langstroth, ruchette, nucleus, « Non renseigne »), Cadres (0-100), Annee de marquage de la reine, Date de mise en place, Race, Provenance, Materiel present (cases corps, hausse, partition, grille a reine, nourrisseur, toit, plancher). `PUT /ruches/{id}` avec tous les champs de `RucheUpdate`, `rucher_id`, `is_at_atelier`, `atelier_id` repris tels quels de la ruche.
2. **Deplacer** (action existante) : ajouter « Atelier : demonter (elements remis en stock) » a la liste de destinations, avec la meme confirmation que la tache 1 (texte au singulier possible : « Demonter la ruche ? ... »), puis `POST /ruches/demontage` et retour a l'ecran precedent avec la notice « Ruche demontee, elements remis en stock. ».
3. **Retirer un tag** : dans la carte des tags, chaque tag non derive devient un bouton « <libelle> x » (`aria-label` « Retirer <libelle> ») ; `confirmer` « Retirer le tag <libelle> ? » ; `DELETE /ruches/{id}/tags/{tagId}` ; notice « Tag retire. » ; rafraichir. Tags derives : affichage simple, non cliquable.
4. Tests (spec `mobile-fiche-ruche.spec.js`) : modifier identifiant et format en gardant reine et materiel ; identifiant deja utilise -> message 409 lisible ; demontage depuis la fiche (annuler puis confirmer) ; retirer un tag ; un tag derive (« a surveiller ») n'est pas cliquable ; plus aucun lien « Version complete » sur la fiche.

### Task 3 (agent C) : transvasement

**Files:** nouveau `js/mobile/transvasement.js`, `js/mobile/fiche-ruche.js` (une ligne : action « Transvaser » dans `ouvrirActions`), `js/mobile/visite.js` (etape Notes et ecran « Visite enregistree »), `mobile.css` si besoin, nouveau `tests/e2e/mobile-transvasement.spec.js`.

**Produces:** `export function ouvrirTransvasement(ruche, { depuisVisite = false, surValide })` dans `transvasement.js`. Hors visite : page ou panneau qui envoie `POST /ruches/{id}/transvasements`. Depuis la visite : ne fait aucun appel, renvoie le payload a `surValide(payload, resume)`.

1. Formulaire (reprendre `js/transvasement.js` du client complet : defauts et payload) : texte « Contenant actuel : <format>, N cadre(s). » ; Nouveau format (dadant, langstroth, warre, ruchette, nucleus, autre ; defaut dadant si ruchette ou nucleus) ; Provenance (Stock atelier `stock`, Nouveau materiel `achat`, Ruche preparee a l'atelier `ruche_atelier`) ; si `ruche_atelier` : liste des ruches de l'atelier (`GET /ruches?atelier_only=true` ou filtre `is_at_atelier`), format repris de la ruche choisie, elements masques ; sinon cases plancher, corps, toit, partition, grille, nourrisseur (defaut plancher, corps, toit) ; Cadres transferes (requis, defaut N) ; Cadres ajoutes (defaut 0) ; Annee de cire (defaut annee courante) ; Nouvel identifiant (facultatif). Texte d'aide : « La colonie garde sa reine, ses visites et ses recoltes. L'ancien contenant et les cadres non transferes reviennent dans le stock de l'Atelier. »
2. Hors visite : succes -> notice « Colonie transvasee en <format>. » ; si `tag_suggestions` contient « production » : `confirmer` « La colonie passe en ruche : ajouter le tag production ? » -> `POST /ruches/{id}/tags { libelle: "production" }`. Erreur -> « Transvasement impossible : <message> » dans le formulaire.
3. Dans la visite, etape Notes : remplacer le lien « Transvasement ou correction : version complete » par un bouton « Transvasement » qui ouvre le formulaire en mode visite ; le resume s'affiche dans l'etape ; le payload part dans le champ `transvasement` de la visite (aujourd'hui `transvasement: null` dans `visite.js`). Hors ligne : la visite garde le transvasement dans sa file comme les autres champs. L'ecran « Visite enregistree » affiche l'avertissement serveur s'il existe (« Transvasement non applique : ... »). La correction d'une visite reste au lot 2 : garder un lien « Corriger une visite : version complete » d'ici la.
4. Tests (spec `mobile-transvasement.spec.js`) : transvasement depuis la fiche (stock suffisant cree par l'API ou provenance `achat`), format et cadres mis a jour ; stock insuffisant -> message 409 ; transvasement dans une visite -> visite enregistree, format change ; suggestion production d'une ruchette vers dadant.

### Task 4 (orchestrateur) : integration

- [ ] Relire chaque diff, fusionner A, B, C dans `feat/lot1-ruchers` (conflit attendu sur `ouvrirActions` de `fiche-ruche.js`).
- [ ] Verifier qu'il ne reste aucun lien « Version complete » sur les fonctions couvertes (`grep -rn "ersion complete" backend/app/static/app/js/mobile/`) : seuls le Profil et la correction de visite restent.
- [ ] Gate complet, puis captures iPhone (simulateur) de l'ecran Rucher, de la fiche et du transvasement.
- [ ] `suivi-projet.md` : entree du lot 1. Commit, push, PR vers `main` ; fusion sur accord du concepteur.
