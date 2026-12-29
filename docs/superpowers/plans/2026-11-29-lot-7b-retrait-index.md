# Lot 7b : retrait de l'ancien client (index.html) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire de l'interface unique la seule interface : porter d'abord les parcours encore utiles des tests de l'ancien client, combler les trois manques decides par le concepteur, puis retirer l'ancien client sans perte de couverture.

**Spec:** `docs/superpowers/specs/2026-11-28-interface-unique-design.md` sections 8 et 9 ; ADR 0021. Inventaire du 2026-11-29 (45 tests de l'ancien client) : 17 deja couverts par les specs mobiles, 21 a porter, 1 obsolete (« Visites tient dans un ecran de telephone », panneau propre a l'ancien client), 5 fonctions absentes (voir decisions).

## Decisions du concepteur (2026-11-29)

- Guidage du premier compte : oui, carte simple sur l'Accueil.
- Tri des ruches : oui, un choix de tri.
- Recherche de ruche et fiches rucher/ruche dans Statistiques : non, deja tranche le 2026-11-28 (les statistiques d'un rucher ou d'une ruche restent dans leur fiche) ; tests correspondants obsoletes.
- Logo cliquable vers l'Accueil : repris (petit ecart, meme comportement que l'ancien client).

## Global Constraints

- CLAUDE.md : ne jamais supprimer un test pour obtenir une suite verte. Un test de l'ancien client n'est retire qu'une fois son comportement verifie par un test de l'interface unique (ou classe obsolete ci-dessus, avec la raison dans le compte rendu de PR).
- Aucune route serveur modifiee. Telephone et grands ecrans (lot 7a) inchanges hors des nouvelles fonctions.
- Pas d'`innerHTML`, CSP `style-src 'self'`, cibles 44 px, textes sans accents comme le reste de l'interface.
- Tests : `tests/e2e/aides-mobile.js` ; jamais la beta.

---

### Task A : trois fonctions (Accueil, tri, logo)

1. Carte de guidage sur l'Accueil (`accueil.js`) : tant que le compte a des ruchers mais aucune visite (`tableau.visites_count === 0` et aucune visite connue), carte « Prochaine etape : visitez une ruche » avec un bouton qui ouvre le choix rucher puis ruche (meme action que « + »). Disparait apres la premiere visite.
2. Tri des ruches dans l'ecran d'un rucher (`ruchers.js`) : selecteur « Trier par » : identifiant (ordre naturel R1, R2, R10, par defaut), derniere visite (plus ancienne d'abord), a surveiller d'abord. Choix garde par appareil (`localStorage`, lecture et ecriture protegees par try/catch). La selection multiple (deplacer, demonter) suit le meme ordre.
3. Logo cliquable : la marque (`mobile.html`, visible a partir de 768 px) devient un lien-bouton vers l'onglet Accueil (`allerOnglet("accueil")`), nom accessible « Beevarium, accueil ».
4. Tests `tests/e2e/mobile-guidage-tri.spec.js` : carte presente sans visite puis absente apres une visite ; tri par identifiant puis derniere visite puis a surveiller (ordre des lignes verifie), choix conserve apres rechargement ; logo a 1440 px ramene a l'Accueil.

### Task B : porter les 21 parcours

Porter chaque test classe PORT de `parcours.spec.js` vers les specs mobiles (fichier existant le plus proche, ou `tests/e2e/mobile-portes.spec.js`), en verifiant le meme resultat sur l'interface unique : inscription depuis l'ecran de connexion ; inscription qui reste affichee pendant un demarrage lent ; oeil du mot de passe ; connexion par Entree ; aucune violation CSP en parcourant les onglets (et les barres de graphique stylees) ; formulaire de ruche ouvert si les ruches arrivent tard ; detail du rucher reste dans son onglet ; recolte ouverte sans ruche choisie ; onglet actif garde au rechargement ; tags choisis hors ligne poses a la synchronisation ; ruche deja ouverte relue hors ligne ; deconnexion qui vide les copies hors ligne ; cocher des ruches ne decale pas la liste ; modifier un rucher garde ruches, coordonnees et type ; choix rucher puis ruche avec visite enregistree ; visite avec seulement une note libre puis corrigee, sans HTML rendu ; conflit de synchronisation montrant les deux notes sans HTML ; retrait de stock avec « - » sans doublon ; materiel a 0 masque puis reajoute sans doublon ; demontage qui remet corps et cadres en stock ; accessibilite (lang fr, champs nommes, panneaux et pages titres).

Puis reecrire `simulation-apiculteur.spec.js` sur l'interface unique (meme journee : stock, visite hors ligne, recolte, reine, transhumance, statistiques), lance par `scripts/linux/simulation_apiculteur.sh` (jamais sur la beta).

Si un parcours revele un manque de l'interface unique, le signaler a l'orchestrateur au lieu de l'implementer.

### Task C (apres A et B) : retrait de l'ancien client

1. `index.html` devient l'interface unique (contenu actuel de `mobile.html`) : `/app/` et l'application Capacitor (qui charge `index.html`) ouvrent directement l'interface. `mobile.html` devient une petite page qui redirige vers `./` en gardant le reste de l'adresse (anciens liens et favoris des testeurs).
2. Retirer `aiguillage.js`, le bouton « Version mobile » et la preference « version complete » ; supprimer les modules de `js/` que l'interface unique n'importe plus (calculer le graphe d'import depuis `index.html` ; garder `state.js`, `natif.js`, `lecture-cache.js`, `vendor/qrcode.js`, `js/noyau/` et `js/mobile/`) ; `styles.css` reste tant que les pages annexes (aide legale, confidentialite, conditions, retour, mot de passe) l'utilisent, en retirant seulement ce qui ne sert plus si c'est simple.
3. Liens « retour » des pages annexes vers `./` ; `reset-password.js` redirige vers `./`.
4. Tests : retirer `parcours.spec.js` (tous ses parcours sont couverts ou classes obsoletes), adapter les tests d'aiguillage de `mobile.spec.js` (plus de bascule), remplacer `mobile.html` par `/app/` dans les specs, `playwright.config.js` a jour.
5. Documentation : `docs/03-architecture.md`, `docs/12-refonte-visuelle.md`, `docs/21-audit-accessibilite.md`, CLAUDE.md (structure : `app.js`, `index.html`, `styles.css`, pieges `dom.js`), commentaire de `main.py`, ecart signale dans `docs/superpowers/plans/2026-11-24-capacitor-android.md:52`.
6. `check_client_assets.sh`, gate complet, `simulation_apiculteur.sh` en local, captures 390/1440, suivi, PR.
