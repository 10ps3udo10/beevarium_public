# Interface mobile v1 : conception

Date : 2026-11-26. Statut : valide par le concepteur en conversation (maquettes, option A, approche 1, perimetre). Maquettes de reference (versionnees, a ouvrir dans un navigateur) : `docs/superpowers/specs/2026-11-26-ui-mobile-maquettes.html`. Elles font foi pour la mise en page ; seul le bouton « + » detache a droite (option A) est retenu parmi les deux variantes en bas de page.

## 1. Intention

Apres essai de l'application Capacitor sur emulateur (2026-11-24), le concepteur juge le client web embarque ni ergonomique ni moderne sur mobile. Le menu tiroir (trois barres) et les popups longues sont des codes du web. Les utilisateurs attendent les codes d'une application : onglets en bas, pages qu'on empile, panneaux du bas, gros elements tactiles.

Usage cible, confirme par le concepteur : l'apiculteur saisit **devant la ruche ouverte**, debout, gants, soleil, souvent une main, parfois a travers le voile. Tout le design en decoule : gros boutons, pas de liste deroulante ni de clavier quand c'est evitable, peu de defilement, pre-remplissage.

References visuelles choisies par le concepteur : Withings (fond papier, cartes blanches arrondies, gros chiffres, fiches detail avec boutons ronds et titre en capitales espacees, grille de cartes a pastille) et Apple Music (grand titre + avatar, barre d'onglets en verre flottante, mini-lecteur au-dessus des onglets, bouton d'action detache a droite).

## 2. Objectifs, non-objectifs, anti-objectifs

Objectifs :
- Une interface mobile dediee, servie a tout telephone : application Capacitor (Android, puis iOS) **et** navigateur d'un telephone sur la beta.
- Saisie d'une visite de ruche en 4 etapes tenant chacune sur un ecran, enchainement ruche suivante.
- Perimetre v1 (section 5) utilisable sans jamais ouvrir l'interface web.

Non-objectifs v1 : statistiques detaillees, creation en nombre, modeles, import, reglages des tags, administration, MFA, revue des brouillons IA vocale, transcription Whisper locale. Ils restent accessibles par le lien « Version complete ».

Anti-objectifs (echec meme si ca marche) :
- Regression du client web desktop ou du parcours offline des visites.
- Texte peu lisible au soleil a cause de la transparence.
- Perte ou doublon d'une visite (offline, idempotence, conflits).
- Framework frontend ou etape de build ajoutes (interdit par `CLAUDE.md`).

## 3. Contraintes

- Client vanilla, modules ES natifs, sans build, sous `backend/app/static/app/`.
- Aucun changement de contrat API requis en v1 ; toute route manquante se signale avant d'etre ajoutee.
- Offline : seule l'ecriture des visites de ruche passe par la file IndexedDB (`offline.js`, `Idempotency-Key` = `operation_id`, conflits par version). Lecture hors ligne via `lecture-cache.js`. Rien de neuf a etendre.
- Authentification : cookie HttpOnly dans le navigateur, jeton natif via `natif.js` dans Capacitor. Inchange.
- Build Capacitor : `scripts/linux/build_mobile_web.sh` copie `backend/app/static/app/` vers `mobile/www/` ; l'entree Capacitor est `index.html`.
- Les regles mobiles de `docs/12-refonte-visuelle.md` valent pour le web ; l'interface mobile a ses propres regles (section 6), a documenter dans `docs/12`.

## 4. Approches

1. **Retenue : point d'entree mobile separe, moteur partage.** Nouvelle page `mobile.html` et modules `js/mobile/`, qui reutilisent les modules de donnees (API, file offline, cache de lecture, natif). Le client web n'est pas touche visuellement.
2. Ecartee : couche mobile par-dessus `index.html` (CSS + JS conditionnels). Moins de code au depart, mais retouche de `styles.css` (~3000 lignes) et d'un bootstrap fragile ; les etapes et la navigation empilee se plient mal aux 21 popups.
3. Ecartee : framework mobile (Ionic, React). Interdit par `CLAUDE.md`, reecriture complete.

## 5. Perimetre v1 et ecrans

Navigation : barre d'onglets en verre flottante en bas, **4 onglets** (Accueil, Ruchers, Journal, Atelier) + **bouton rond « + Visiter » detache a droite** (option A). Profil derriere l'avatar en haut a droite. La barre ne se reduit pas au defilement.

- **Accueil** : grand titre « Aujourd'hui », date, avatar. Carrousel de chiffres (colonies, a surveiller, miel de l'annee). Section « A surveiller » (cartes ruche + motif). Carrousel « Mes ruchers ». Carte « Saison » (recoltes). Donnees : `GET /statistiques/tableau-de-bord` (`ruches_a_surveiller`, indicateurs), `GET /ruchers`, `GET /ruches`.
- **Ruchers** : liste des ruchers, puis rucher (ses ruches), puis fiche ruche. Creation simple d'un rucher et d'une ruche (une a la fois).
- **Fiche ruche** (style Withings) : boutons ronds retour et « ... », titre en capitales espacees + rucher et type, selecteur Resume / Visites / Reine. Resume : carte derniere visite + tags, grille 2 colonnes a pastille (couvain, reserves, reine, ponte, cadres, hausses ; pastille verte ou rouge alerte), courbe des cadres de couvain de la saison, materiel. Bouton en verre flottant « Visiter la ruche N ». Donnees : `GET /statistiques/fiche-ruche`, historique `GET /visites/historique`.
- **Visite d'une ruche, 4 etapes** (page plein ecran, sans onglets) : en-tete fermer / ruche et rang dans le rucher / « Enregistrer » toujours visible ; barre de progression 4 segments ; balayage entre etapes.
  1. Colonie : reine vue (Oui/Non), ponte (Oui/Non), couvain (Faible/Normal/Excellent), reserves (Critique/Correct/Abondant).
  2. Cadres : boutons +/- cadres de couvain et cadres au total ; mouvement de cadres (Aucun/Ajout/Retrait, puis quantite et annee de cire).
  3. Materiel : corps, hausses (+ quantite), grille, nourrisseur, partition, plancher, toit ; type de ruche.
  4. Notes : note de la ruche, tags, transvasement, note texte avec dictee du clavier (bouton micro = focus du champ texte ; pas de transcription serveur en v1).
  Pre-remplissage depuis la visite precedente, valeur precedente rappelee a cote du libelle. On peut enregistrer des l'etape 1.
- **Visite enregistree** : confirmation, alertes issues de la reponse (`avertissements`, suggestions de tags), etat hors reseau, gros bouton « Ruche suivante : N », lien « Terminer le rucher ».
- **Barre « visite en cours »** (mini-lecteur) au-dessus des onglets tant qu'une visite de rucher est commencee : rucher, progression (n sur total), « Reprendre ». Etat garde localement (par compte) pour survivre a la fermeture de l'app.
- **Journal** : visites et recoltes, par ordre chronologique ; saisie d'une recolte.
- **Atelier** : consultation du stock, ajustements simples ; regles existantes respectees (quantite auto-comptee non ecrasable, formats distincts).
- **Profil** (panneau du bas depuis l'avatar) : compte, deconnexion, Mes donnees, aide, lien « Version complete ».
- Actions courtes (tag, deplacement, reine) en **panneaux du bas** qu'on referme en glissant ; formulaires longs en **pages** avec retour (geste iOS, bouton retour Android via `ecouterRetourAndroid`).

## 6. Regles visuelles mobile

- Palette existante : papier `#f8f5ed`, encre `#2f302d`, sauge `#78917f`, sauge sombre `#425348`, sauge pale `#dfe8dc`, miel `#d6a336` (action principale « + »), alerte `#b85b38`. Mode sombre automatique.
- Cartes : fond plein, rayon ~24 px. Gros chiffres (~34 px, graisse 800).
- Verre reserve aux elements flottants : barre d'onglets, bouton « + », mini-barre visite, boutons flottants, panneaux du bas. **Opacite 75 a 85 %**, flou fort (~24-30 px). Texte sur verre : encre ou blanc pur uniquement, **contraste >= 4,5:1** (verifie par test). Fond plein si `prefers-reduced-transparency` ou si `backdrop-filter` non supporte.
- Cibles tactiles >= 56 px pour les choix de visite, >= 44 px ailleurs. Une action principale par ecran.
- Zones sures (encoche, barre gestuelle) respectees (`viewport-fit=cover`, `env(safe-area-inset-*)`).

## 7. Decisions techniques prises en conversation

- Approche 1 (section 4).
- L'interface mobile s'applique a tout telephone, application et navigateur.
- Bouton « + Visiter » detache a droite.

## 8. Laisse au constructeur (avec mes choix par defaut)

- **Aiguillage** (choix de l'agent) : script en tete d'`index.html` qui redirige vers `mobile.html` si l'appareil est un telephone (`estNatif()` ou `pointer: coarse` et largeur <= 700 px), sauf si la preference locale « version complete » est posee par le lien du Profil. `mobile.html` propose le retour inverse. Tablette et desktop restent sur le web.
- **Decouplage du moteur** (choix de l'agent, point de vigilance) : `api.js` et `offline.js` importent `dom.js`, lie aux ids d'`index.html`. Extraire un noyau sans DOM (appel API, file offline et synchronisation, cache de lecture, construction du payload de visite aujourd'hui dans `saveVisite` de `visites.js`) avec des rappels pour les messages ; les modules web gardent leurs exports et leur comportement. Ce refactor du web est couvert par la suite Playwright existante et les tests offline.
- **Telephone ou non** (choix de l'agent) : telephone = `estNatif()` ou (`pointer: coarse` et plus petit cote de l'ecran `min(screen.width, screen.height)` <= 600 px). Un telephone en paysage reste donc en mobile ; les tablettes (petit cote >= 744 px) restent sur le web.
- **Preference « version complete »** (choix de l'agent) : par appareil, en `localStorage` (cle `bee.ui`), lue dans un try/catch. `mobile.html` ne redirige jamais automatiquement vers `index.html` : seul le lien du Profil le fait, apres avoir pose la preference ; le lien « Version mobile » du web la retire. Pas de boucle possible. L'entree Capacitor reste `index.html` (redirection immediate car `estNatif()`), pas de reecriture du build.
- **Visite de rucher en cours** (choix de l'agent) : etat purement client, par compte, en `localStorage` : rucher, liste ordonnee des ruches, ruches deja faites, date de debut. Total = ruches du rucher hors `colonie morte`, triees par identifiant. « Ruche suivante » = premiere non faite ; on peut sauter a n'importe quelle ruche depuis la liste. Chaque ruche est une visite de ruche normale (`POST /visites` ou file offline, `visite_rucher_id: null` comme le web aujourd'hui) : pas d'appel a `/visites-rucher`, qui ne fonctionne pas hors ligne. « Terminer le rucher » efface l'etat local ; il expire aussi au bout de 24 h. Un abandon ne perd aucune visite deja enregistree.
- **Regles metier dans la visite** (choix de l'agent) : le serveur reste la source de verite. Le mobile reutilise les fonctions pures existantes du web pour le choix des tags (catalogue, familles exclusives) et le transvasement (`transvasementPayload`), envoie le payload et affiche `avertissements`, `tag_suggestions` et `tag_removal_suggestions` de la reponse. Aucune regle de stock ou de type n'est recodee cote mobile.
- **Pre-remplissage** (choix de l'agent) : derniere visite de la ruche lue via la route d'historique (servie par le cache de lecture hors ligne) ; si une visite de cette ruche attend dans la file offline, elle est plus recente et sert de base. Le pre-remplissage n'est qu'une valeur par defaut d'une nouvelle visite (creation) : il n'intervient pas dans la detection de conflit, qui ne concerne que l'edition.
- **Decouplage** (choix de l'agent) : fait dans la premiere tranche, avant tout ecran ; pas d'ids factices dans `mobile.html`.
- **Atelier** (choix de l'agent) : consultation du stock par type et format ; seul ajustement en v1 = quantite rangee d'une ligne via `PUT /materiel-atelier/{id}` ; la quantite en service auto-comptee reste en lecture seule ; creation et suppression de materiel via « Version complete ».
- **Recolte** (choix de l'agent) : memes champs et route que le popup de recolte du web.
- **Contraste** (choix de l'agent) : test Playwright qui calcule le ratio des libelles de la barre d'onglets et de la mini-barre, en clair et en sombre, au-dessus des fonds les plus defavorables de l'app (carte miel, carrousel sauge, blanc). Textes en francais uniquement, comme aujourd'hui ; exigences d'accessibilite de `docs/21` appliquees.
- Pagination, animations, icones (SVG inline), decoupage exact des modules `js/mobile/`.
- Ordre de livraison : le plan decoupera en tranches livrables (coquille + navigation + Accueil ; Ruchers + fiche ; visite en etapes ; Journal + Atelier + Profil).

## 9. Validation attendue

- `check_client_assets.sh` (glob deja `js/*.js` ; ajouter `js/mobile/*.js`).
- Projet Playwright mobile (viewport ~390 x 844, `hasTouch`, `isMobile`) : parcours critique connexion, Accueil, visite 4 etapes en ligne et hors ligne (file + synchro sans doublon), ruche suivante, lien Version complete ; contraste du texte sur verre ; absence de `pageerror` et d'erreurs console.
- Suite Playwright web existante verte (non-regression du decouplage).
- Essai sur emulateur Android et simulateur iOS sur le nouveau Mac (a partir du 2026-11-28).
- Documentation : `docs/12` (regles mobile), `docs/03-architecture.md`, ADR pour l'entree mobile separee, `suivi-projet.md`.
