# 22. Cadrage : registres d'elevage, sanitaire et de production

Statut : cadrage du 2026-12-01 ; lots R-A, R-B, R-C livres (v1.43.0) ; decisions du 2026-12-03 en section 8 (elles remplacent les passages contraires : format, PDF, catalogue de produits). **Decision du 2026-12-31 (`suivi-projet.md` A31), qui prime : export Excel et PDF (`reportlab`), gratuit, suggestions de produits gratuites ; non developpe.**
Origine : retour concepteur du 2026-11-30 (extraire les donnees pour produire un registre d'elevage, de production, sanitaire).

## 1. Cadre reglementaire (a faire verifier)

Constats issus de sources apicoles et publiques (recherche du 2026-12-01). Ce n'est pas un avis juridique : a faire relire par un GDS ou un syndicat apicole, et par la DDPP en cas de doute.

- Texte de reference : arrete du 5 juin 2000 relatif au registre d'elevage ([Legifrance](https://legifrance.gouv.fr/loda/id/JORFTEXT000000583065/2026-07-18)), pris pour l'article L234-1 du Code rural. Guide de l'ITSAP : [fiche D2](https://bonnes-pratiques.itsap.asso.fr/wp-content/uploads/2018/09/Pages-de-ITSAP-GBPA-MAJ_2018-Fiche_D2-Web.pdf).
- Qui : les sources divergent. SNA et Chambre d'agriculture de la Dordogne : obligatoire pour qui vend ou cede sa production hors du cadre domestique prive, meme gratuitement. GDSA Grand Est : tout detenteur de ruche. Position retenue (concepteur) : professionnels, et amateurs qui vendent ou donnent. Beevarium le propose a tous.
- Conservation : 5 ans a partir de la derniere information inscrite, avec le recepisse de declaration annuelle de ruchers (10 ans pour les factures, selon l'ITSAP). Alignement retenu : 5 ans.
- Contenu : fiche d'exploitation (nom, adresse, numero d'apiculteur NAPI, SIRET ou NUMAGRIT) ; fiche encadrement technique et sanitaire ; interventions sanitaires (rucher, emplacement, dates, interventions, analyses, traitements, ordonnances). Facultatif : nourrissement, mouvements de colonies.
- Traitements (article 7) : nature du medicament (nom commercial ou substance active), ruchers concernes, quantite par ruche, date de debut ou periode. Ces mentions peuvent etre remplacees par une reference a l'ordonnance ; sans ordonnance, conserver les bons de livraison ou les factures.
- Pieces jointes a conserver par l'apiculteur (hors application) : ordonnances, analyses, factures, comptes rendus de visite sanitaire.
- Format : aucun modele officiel. **Tranche (2026-12-03)** : l'arrete dit que le detenteur tient le registre « de facon ordonnee » et veille a en assurer « une lecture et une comprehension aisees » ; papier ou electronique, il est opposable. Voir section 8.
- Distinct du registre d'elevage : le registre de tracabilite (cahier de miellerie : recoltes, lots, conditionnement), conserve aussi 5 ans.

## 2. Decisions deja prises par le concepteur

1. Conservation alignee sur 5 ans.
2. Identite de l'apiculteur (nom, adresse, NAPI, SIRET) facultative dans l'application ; message d'avertissement a l'export si des informations manquent (l'export reste possible).
3. ~~Export en PDF et xlsx~~ : remplace le 2026-12-03 par un export tableur seul (section 8).

## 3. Ecart entre le registre et les donnees actuelles

| Besoin du registre | Aujourd'hui | Ecart |
|---|---|---|
| Nom, adresse, telephone, NAPI, SIRET | `User` : email et prenom seulement | A creer |
| Adresse ou commune du rucher | `Rucher` : latitude, longitude, type de terrain | A creer (commune, code postal) |
| Mouvements de colonies | `ruches.rucher_id` modifiable, aucun historique | A creer (historique) |
| Interventions sanitaires | `InterventionSanitaire` (type, date, texte libre) ; tag `traitement varroa` qui expire a 30 jours | Produit, substance, lot, quantite, dates, ordonnance a creer |
| Mortalites | Tag `colonie morte` : fin de la reine active a la date de pose | Date exploitable, cause non structuree |
| Nourrissement | Type d'intervention existant | Rien d'obligatoire |
| Recoltes (production) | date, poids, ruche | Lot, rucher direct, type de miel absents |
| Export tableur (xlsx) | Aucun (seul l'export RGPD en JSON ; openpyxl en lecture) | A creer |

Piege de donnees : un historique ne se reconstitue pas. Les mouvements et les traitements saisis avant la livraison de ces fonctions n'existeront pas dans le registre. **Il faut donc livrer l'enregistrement avant l'export.**

## 4. Implications techniques et solutions

### 4.1 Identite (petit, sans risque)
- Colonnes facultatives sur `users` : `nom_exploitation`, `adresse`, `code_postal`, `commune`, `telephone`, `napi`, `siret`. Migration datee et `db/init/001_schema.sql` ; `UserUpdate`, `UserResponse` ; saisie dans Mon compte (`js/mobile/compte.js`).
- Validation legere : SIRET 14 chiffres (cle de Luhn en avertissement, pas en blocage), NAPI en texte libre (format non verifie).
- RGPD : nouvelles donnees personnelles. Mettre a jour `docs/13-registre-rgpd.md` et verifier `GET /users/me/export`.
- `Rucher` : `commune`, `code_postal` facultatifs.
- Avertissement a l'export : le serveur renvoie la liste des champs manquants ; le client l'affiche avec « Exporter quand meme ». Le tableur indique « non renseigne ».

### 4.2 Mouvements de colonies
- Nouvelle table `mouvements_ruche` : ruche, rucher d'origine, rucher de destination (ou atelier), date, type (deplacement, mise a l'atelier, mise en service, creation, demontage, cession). Ecriture dans la meme transaction que `POST /ruches/move`, le demontage et la creation (`routers/ruches.py`).
- Ecritures en ligne uniquement : pas d'extension du mecanisme hors ligne (regle de `CLAUDE.md`).
- Pas de reprise de l'historique passe.

### 4.3 Traitements : trois solutions

- **A. Enrichir `InterventionSanitaire`** (colonnes `produit`, `substance_active`, `lot`, `quantite`, `unite`, `date_debut`, `date_fin`, `ordonnance_ref`), saisie dans la visite. Simple et coherent avec l'existant, mais l'apiculteur traite un rucher entier : il ressaisirait la meme chose ruche par ruche. Les visites partent hors ligne : les nouveaux champs devraient suivre le payload idempotent.
- **B. Traitement de rucher** : nouvelle entite (un traitement, des ruches concernees), ce que decrit l'article 7 (« ruchers concernes, quantite par ruche »). Saisie en un seul formulaire. Cree une entite de plus, a rapprocher de l'existant.
- **C. Hybride (recommande)** : formulaire « Traiter le rucher » (produit, lot, quantite par ruche, dates, reference d'ordonnance, ruches cochees, toutes par defaut) qui ecrit une ligne `InterventionSanitaire` enrichie (solution A) par ruche concernee, plus le tag `traitement varroa` existant. Une seule table, la saisie reste unitaire, la fiche ruche et la surveillance restent coherentes. Premiere version en ligne uniquement.
- Catalogue de produits : **abandonne** (decision du 2026-12-01, livre en R-C : saisie libre, aide et suggestions tirees des saisies de l'apiculteur ; voir section 8). L'application ne donne pas de conseil therapeutique.
- Ordonnances, factures, analyses : pas de televersement en v1 (reference texte seulement). Piece jointe possible plus tard.

### 4.4 Integrite : suppressions physiques
- L'inventaire montre des suppressions definitives : `DELETE /visites/{id}` (`routers/visites.py`), retrait d'un tag, suppression d'une ruche (cascade vers visites, reines, interventions). **Contradiction a trancher** : la decision du lot 2 (pas de suppression de visite) ne vaut que pour l'interface ; la route serveur existe et n'est pas documentee dans `docs/08-reference-api.md`.
- Pour un registre a valeur de preuve : les interventions et les mouvements ne doivent pas disparaitre avec une visite (`ON DELETE SET NULL` sur le lien a la visite) ; une ruche ayant des entrees de registre est archivee (`archived_at` existe) plutot que supprimee, avec un avertissement a la suppression.
- Le registre est genere a la demande a partir des donnees, pas un journal infalsifiable. L'export porte la date et l'heure de generation.
- La suppression du compte efface le registre alors que l'obligation de 5 ans pese sur l'apiculteur : afficher « Exportez votre registre » avant la suppression.

### 4.5 Export
- Endpoint cible : `GET /registres/elevage?format=xlsx&rucher_id=&ruche_id=&du=&au=` (ruche, rucher ou compte ; periode, 5 ans par defaut). Ownership comme toutes les routes metier ; tests d'acces entre comptes.
- Contenu du registre d'elevage : 1) fiche d'exploitation ; 2) ruchers (localisation, nombre de ruches) ; 3) mouvements ; 4) interventions sanitaires et traitements ; 5) mortalites ; 6) nourrissement (facultatif).
- xlsx : `openpyxl` est deja une dependance (ecriture possible). Un onglet par section. CSV en option, facile a ajouter.
- PDF : **abandonne** (2026-12-03), donc pas de `reportlab`. L'apiculteur imprime ou signe le tableur s'il le souhaite.
- Application mobile (Capacitor) : le telechargement demande les plugins Filesystem et Partage ; sur le web, telechargement direct.
- Mention obligatoire a l'export et dans l'interface (feuille « Informations » du tableur, ecran d'export) : voir section 8.
- Registre de production : recoltes par periode, rucher et ruche. Un vrai cahier de miellerie exige un numero de lot (et DLUO, conditionnement) : nouvelle donnee sur `Recolte`, **hors perimetre de la v1**.

## 5. Decoupage propose

| Lot | Contenu | Taille |
|---|---|---|
| R-A | Identite de l'apiculteur et commune du rucher, avec avertissement a l'export | Petit |
| R-B | Historique des mouvements | Petit a moyen |
| R-C | Traitements detailles (solution C) et protection des donnees a la suppression | Moyen |
| R-D | Export registre d'elevage et sanitaire, tableur xlsx | Moyen |
| R-E | Registre de production et numero de lot | Moyen, plus tard |

Ordre recommande : R-A, R-B et R-C d'abord (les donnees s'accumulent des la livraison), puis R-D. Chaque lot comporte migration, route, interface, tests (propriete, regression) et documentation (`docs/08`, `docs/13`).

## 6. Decisions et verifications attendues

1. ~~Dependance PDF~~ : sans objet, PDF abandonne (section 8).
2. **Traitements** : solution C retenue ?
3. **DELETE /visites** : conserver, restreindre ou retirer ? Archiver une ruche qui a des entrees de registre ?
4. **Premium ou gratuit** : l'export et le catalogue de produits sont-ils reserves au Premium ? (La beta donne Premium a tous.)
5. ~~Format~~ : tranche (section 8). La validation du contenu par un GDS reste souhaitable, sans la promettre aux testeurs.
6. ~~Liste de produits~~ : sans objet, aucune liste publiee.
7. **Ton de communication** : « aide a tenir son registre », jamais « registre conforme garanti ».

## 7. Decisions du concepteur (2026-12-01)

1. ~~PDF : reportlab accepte~~ : annule le 2026-12-03 (section 8).
2. Traitements : solution C retenue, avec **traitements cibles** : le formulaire doit aussi servir pour une seule ruche ou un sous-ensemble (ex. acide oxalique sur une division), depuis la fiche ruche comme depuis le rucher.
3. Suppressions : si le registre l'exige, **archiver** pour garder l'historique (ruche archivee plutot que supprimee, interventions et mouvements conserves). Le sort de `DELETE /visites` se decide au lot R-C.
4. Premium : export du registre et aides a la saisie reserves au Premium pour l'instant.
5. Produits de traitement : pas de catalogue a tenir a jour. Saisie libre (nom commercial ou substance active) avec un message d'aide, et suggestions tirees des saisies precedentes de l'apiculteur. Aucune liste de produits autorises n'est publiee par Beevarium.
6. Reste a faire valider hors application : contenu et support du registre aupres d'un GDS ou de la DDPP.
7. **R-C fait (2026-12-01, `feat/registre-bc`, non deploye)** : traitements detailles, ciblables (un rucher, un sous-ensemble ou une ruche), produit en saisie libre, suggestions Premium. Regle retenue pour l'integrite : l'historique survit par copies (`user_id`, `rucher_nom`, `ruche_identifiant`) et `ON DELETE SET NULL` sur `ruche_id` et `visite_ruche_id` ; **aucun blocage de suppression ni 409**. `DELETE /visites/{id}` et `DELETE /ruches/{id}` gardent leur contrat (204) et conservent les interventions. Le texte de la confirmation de suppression de compte rappelle la conservation de 5 ans.

## 8. Decisions du concepteur (2026-12-03)

R-D livre (2026-12-03, non deploye) : export xlsx, routes `GET /registres/elevage/controle` et `GET /registres/elevage` (voir `docs/08-reference-api.md`) ; mortalites = reine terminee pour colonie morte ou tag colonie morte ; nourrissement et production hors perimetre.

1. **Source de verite** : arrete du 5 juin 2000 relatif au registre d'elevage ([Legifrance](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000583065/2026-07-18)). Le contenu du registre s'en tient a ce texte.
2. **Format tranche** : l'arrete impose que le registre soit tenu « de facon ordonnee » avec « une lecture et une comprehension aisees ». Papier ou electronique, il est opposable. Le point ouvert de la section 1 est clos.
3. **Pas de liste de produits sanitaires** : decision prise et livree en R-C (saisie libre, aide, suggestions des saisies precedentes). Elle n'apparaissait pas dans ce document ; c'est corrige.
4. **Role de Beevarium** : une aide pour que l'apiculteur produise son registre. L'apiculteur le produit et en reste responsable ; Beevarium fournit des outils. **Beevarium ne garantit pas la conformite.** Cette mention doit figurer dans l'ecran d'export, dans l'export lui-meme et dans les CGU / mentions legales. Jamais « registre conforme garanti ».
5. **Export en tableur (xlsx), pas de PDF** : l'apiculteur peut se l'approprier et le completer. `reportlab` n'est pas ajoute. Un onglet par section (section 4.5), colonnes lisibles, entetes explicites, feuille « Informations » (identite, periode, date de generation, mention de l'item 4). CSV reste optionnel.
6. **R-E livre (2026-12-03, non deploye)** : un lot de miel = une extraction (numero auto `AAAA-NN` si vide, date, type de miel, poids facultatif, remarques ; pas de DDM ni de conditionnement). Les recoltes par ruche s'y rattachent si l'apiculteur garde le detail. Les recoltes survivent a la suppression de la ruche (copies, `ON DELETE SET NULL`). Saisie gratuite, export Premium.
