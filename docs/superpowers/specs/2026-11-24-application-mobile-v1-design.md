# Application mobile v1 (iOS et Android) - design

Date : 2026-11-24. Statut : valide par le concepteur le 2026-11-24.

## Intention

Publier Beevarium sur l'App Store et Google Play au printemps 2027, en
**v1** et non en beta, puis une v2 rapide si l'adoption suit. La campagne de
recrutement de testeurs (novembre-decembre 2026) tourne en parallele sur le
web ; ses retours alimentent la v1.

Ce document couvre le **chantier 1 : l'application mobile**. Les chantiers 2
(paiement web : statut juridique, prix, CGV, Stripe) et 3 (bascule de la beta
en production) sont decrits en fin de document seulement pour leurs
dependances.

## Objectifs

- L'application embarque **toutes les fonctionnalites du web** a la date de
  sortie : ruchers, ruches, visites (dont file offline), reines, recoltes,
  Atelier et materiel, cadres, statistiques, creation rapide et import,
  modeles, tags, transvasement, IA vocale telle qu'elle existe sur le web,
  feedback, profil, MFA, export et suppression du compte, pages legales.
- Un seul code client : le client web vanilla de
  `backend/app/static/app/` est la source ; le mobile n'en est pas une copie
  maintenue a la main.
- L'application demarre sans reseau (client embarque) et retrouve la file de
  visites offline existante.
- Le backend reste unique, heberge, commun au web et au mobile.

## Non-objectifs v1

- Achats in-app (v2). *Remplace le 2026-12-31 : achats integres des la mise en vente du Premium (`suivi-projet.md` A30).*
- Transcription vocale locale Whisper (prevue a la roadmap, pas presente sur
  le web : hors parite, v2 ou plus tard).
- Notifications push, capteurs, fonctions natives nouvelles.
- Extension du perimetre offline au-dela des visites (regle de `CLAUDE.md`).

## Anti-objectifs (echec meme si ca marche)

- Refus Apple pour application qui ne fait qu'afficher un site (4.2) ou pour
  incitation a un achat hors App Store (3.1.1).
- Regression du web : le web reste le produit principal des testeurs.
- Deux clients qui divergent.
- Perte ou duplication de visites offline sur mobile.
- Secret, certificat ou cle de signature dans Git.

## Decisions du concepteur (2026-11-24)

1. Parite fonctionnelle complete avec le web a la sortie.
2. Sortie en v1 (pas de beta sur les stores), v2 rapide si ca avance.
*Point 3 remplace le 2026-12-31 (`suivi-projet.md` A30).*
3. **Premium payant a la v1, achete uniquement sur le web.** L'application
   lit le statut Premium du compte et n'affiche ni prix, ni bouton d'achat,
   ni lien vers le paiement (App Store 3.1.3(b), « multiplatform services »).
   Achats in-app en v2.
4. **La beta devient la production** : meme stack, memes donnees ; les
   testeurs gardent comptes, ruchers et ruches.
5. Approche technique : **Capacitor avec client embarque** (A).
6. Adresse de production de l'API : **`app.beevarium.fr`**, `beta.beevarium.fr`
   reste un alias de la meme stack. C'est l'`apiBaseUrl` du build publie.
7. Statut juridique (particulier ou entreprise) **ouvert**. Il conditionne
   les comptes Apple Developer et Google Play, le nom du vendeur et le
   paiement web (chantier 2). Contraintes de calendrier : compte Google
   personnel = test ferme de 12 testeurs pendant 14 jours avant production ;
   compte entreprise = numero D-U-N-S (quelques semaines). Decision a prendre
   au plus tard debut fevrier 2027 pour tenir le printemps.
8. Appareils de test : **un iPhone 17**, aucun Android. Android se teste sur
   l'emulateur d'Android Studio, puis sur les telephones des testeurs via le
   test interne ou ferme de Google Play.

## Approches considerees

| | Approche | Gain | Cout | Verdict |
|---|---|---|---|---|
| A | Capacitor, fichiers du client copies dans l'application, API de production appelee a distance | Demarrage hors ligne, risque 4.2 faible, un seul code | Adapter l'adresse de l'API, CORS, CSP ; chaque mise a jour du client passe par les stores | **Choisie** |
| B | Capacitor chargeant le site distant (`server.url`) | Presque aucune modification, mises a jour instantanees | Pas de demarrage sans reseau au rucher ; refus 4.2 probable | Ecartee |
| C | Reecriture React Native ou Flutter | Natif complet | Deux clients, contraire a la roadmap et a `CLAUDE.md` | Ecartee |
| D | Application web installable (PWA) seule | Aucun store | Absente des stores, objectif rate | Ecartee |

## Etat actuel utile (verifie dans le code le 2026-11-24)

- Client vanilla en modules ES sans build ; `app.js` point d'entree.
- Session web par cookie HttpOnly `SameSite=strict` (`security.py:81`) ;
  `bee.token` n'est lu que pour migrer une ancienne session puis efface au
  demarrage (`app.js`). `api()` sait encore envoyer `Authorization: Bearer`
  (`js/api.js`). Le cookie ne traverse pas l'origine Capacitor : le mobile
  doit garder le jeton renvoye par `/auth/login` (`access_token`) et
  l'envoyer en Bearer (correction du 2026-11-24).
- Adresse de l'API : `applyApiBaseUrl` (`js/api.js`) prend
  `window.location.origin` hors `localhost`, sinon le profil de
  `config.json`. Dans Capacitor l'origine est `https://localhost` (Android) ou
  `capacitor://localhost` (iOS) : la logique actuelle choisirait le profil
  `local` (`same-origin`), donc une mauvaise adresse.
- CORS : `CORS_ALLOWED_ORIGINS`, par defaut `localhost:8000` et
  `localhost:3000` (`config.py:15`).
- CSP posee par l'API (`main.py:60`) avec `connect-src 'self'` : elle ne
  s'applique pas aux fichiers embarques (servis par Capacitor), mais une CSP
  equivalente doit etre posee dans l'application (balise `meta`), avec
  `connect-src` vers l'API de production.
- Aucun service worker ni manifeste : aujourd'hui le web ne demarre pas sans
  reseau ; seule la file de visites (IndexedDB) fonctionne hors ligne.
- Telechargements par `<a download>` + `URL.createObjectURL` : export du
  compte (`js/auth.js:50`) et modele d'import CSV (`js/creation.js:270`). Ne
  fonctionne pas dans une WebView : passer par le partage natif ou le systeme
  de fichiers.
- Import `.xlsx`/`.csv` par champ fichier : fonctionne dans la WebView
  (selecteur natif).
- IA vocale : pas d'enregistrement audio dans le client actuel
  (aucun `getUserMedia`) ; rien de natif a prevoir pour la parite.
- Liens e-mail (reinitialisation du mot de passe) : ouvrent le web, ce qui
  suffit en v1.
- Aucun SDK Android ni Xcode complet sur le poste du concepteur.

## Design

### Structure

- Nouveau dossier `mobile/` a la racine : projet Capacitor (`package.json`,
  `capacitor.config.*`, plateformes `android/` et `ios/` versionnees,
  hors secrets et hors builds).
- `webDir` pointe sur un dossier genere (`mobile/www/`, ignore par Git),
  produit par un script `scripts/linux/build_mobile_web.sh` qui copie
  `backend/app/static/app/` et ecrit une `config.json` mobile. Pas de
  bundler : on copie les fichiers tels quels, coherent avec le client sans
  build.
- Les plugins Capacitor se limitent au necessaire : `@capacitor/filesystem`
  et `@capacitor/share` (telechargements), `@capacitor/app` (bouton retour
  Android, reprise), `@capacitor/splash-screen`, `@capacitor/status-bar`.
  Les versions exactes sont fixees au moment de l'installation.

### Adresse de l'API

- `config.json` mobile : profil `mobile` avec `apiBaseUrl` = adresse de
  production (chantier 3), `defaultProfile: "mobile"`.
- `applyApiBaseUrl` detecte Capacitor (`window.Capacitor?.isNativePlatform()`)
  et utilise alors le profil de `config.json`, sans le selecteur
  d'environnement ni l'URL de surcharge (masques comme hors localhost).
- Le comportement web reste strictement identique.

### Backend

- Ajouter les origines `https://localhost` et `capacitor://localhost` a
  `CORS_ALLOWED_ORIGINS` de la production (configuration, pas de code si la
  variable suffit).
- Verifier que toutes les routes utilisees par le client acceptent le Bearer
  seul (pas de dependance au cookie). Test d'integration : parcours
  principal sans cookie, avec en-tete `Origin: capacitor://localhost`.
- Aucun changement de schema attendu.

### Client : adaptations mobiles

- **Telechargements** : une fonction unique `telecharger(nom, blob)` dans
  `js/utils.js` : sur le web, comportement actuel ; dans Capacitor, ecriture
  par Filesystem puis feuille de partage native. Utilisee par l'export du
  compte et le modele d'import.
- **Premium** : sur mobile, aucun prix, bouton ou lien d'achat. Une fonction
  Premium non accessible affiche « Fonction reservee aux comptes Premium »
  sans renvoi. Le web garde son affichage.
- **Liens externes** (pages legales, feedback, site) : les pages embarquees
  restent dans l'application ; les liens vers un autre domaine s'ouvrent dans
  le navigateur du systeme.
- **Bouton retour Android** : ferme d'abord le dialogue ou le tiroir ouvert,
  puis l'ecran precedent, puis l'Accueil, puis quitte.
- **Zones sures** (encoche, barre de statut) : `env(safe-area-inset-*)` dans
  `styles.css`, sans effet sur le web.
- **Compte de demonstration** : `demo-access.json` exclu du build mobile.

### Offline

- Client embarque : l'application s'ouvre sans reseau. Les ecrans qui
  demandent l'API affichent l'etat hors ligne existant ; la file de visites
  fonctionne comme sur le web.
- IndexedDB et `localStorage` de la WebView persistent entre lancements ;
  verification sur appareil reel (iOS peut purger le stockage d'une WebView
  sous pression : a mesurer, sans changer le mecanisme offline en v1).

### Lecture hors ligne (etape 0, livree d'abord sur la beta web)

Decision du concepteur (2026-11-24) : faite des la beta, sur le web, avant
Capacitor ; le mobile en herite.

- Toutes les lectures passent par `api()` (`js/api.js`). Chaque reponse `GET`
  reussie est gardee dans IndexedDB, cle = utilisateur + chemin.
- Sans reseau (echec de `fetch`, pas une erreur HTTP), `api()` renvoie la
  derniere copie ; un bandeau indique « Hors ligne : donnees du JJ/MM a
  HH:MM ». Une erreur HTTP (401, 404, 500) ne sert jamais de copie.
- Les ecritures ne changent pas : seule la visite passe par la file offline ;
  les autres ecritures restent refusees hors ligne avec le message actuel.
- Demarrage hors ligne : si un jeton est present, la session est conservee
  et l'application s'ouvre sur les donnees en cache au lieu de l'ecran de
  connexion.
- Le cache est vide a la deconnexion, au changement de compte et a la
  suppression du compte (comme la file actuelle).
- Exclusions : routes d'authentification, export du compte, administration.
- Une visite creee hors ligne n'apparait dans l'historique qu'apres la
  synchronisation (limite assumee).
- Tests : Playwright hors ligne (contexte `offline`) : demarrage, ruchers,
  ruches, ouverture d'une visite, file, retour en ligne ; vidage a la
  deconnexion.

### Versions et livraison

- Version de l'application alignee sur celle du client (`app_version`), plus
  un numero de build par store.
- L'application verifie au demarrage `/health` ; si l'API exige une version
  minimale du client (champ a ajouter seulement si un changement de contrat
  l'impose), elle invite a mettre a jour. En v1, la regle est de garder l'API
  retrocompatible avec la derniere version publiee de l'application.
- Signature : keystore Android et certificats iOS hors Git, dans un
  emplacement documente du poste du concepteur (comme `.env.target`).

### Tests

- Existants inchanges sur le web (`check_client_assets.sh`, pytest,
  Playwright).
- Integration : Bearer seul, origine Capacitor (CORS).
- Playwright : un parcours sur le build mobile servi localement, avec
  `window.Capacitor` simule, pour l'adresse de l'API, les telechargements et
  l'absence d'incitation a l'achat.
- Appareils reels : Android puis iPhone, parcours complet terrain dont la
  file offline (meme grille que `docs/10-audit-mobile-et-test-terrain.md`).

### Ordre de realisation

0. Lecture hors ligne sur le web, livree sur la beta (ci-dessus).
1. Adaptations du client et du backend, testables sur le web (adresse de
   l'API, telechargements, Premium neutre, zones sures, CORS).
2. Projet Capacitor iOS et Android ; iOS installe sur l'iPhone 17 du
   concepteur par Xcode (compte Apple gratuit suffisant pour son propre
   appareil), Android sur emulateur.
3. Comptes stores une fois le statut juridique decide : TestFlight, test
   interne puis ferme Google Play (testeurs de la campagne).
4. Fiches stores, captures, politique de confidentialite, formulaire de
   securite des donnees Google, etiquettes de confidentialite Apple.
5. Soumission apres chantiers 2 et 3.

## Dependances hors de ce chantier

- **Chantier 2, paiement web** : decisions du concepteur (statut juridique,
  prix, CGV) puis Stripe en production ; requis avant la sortie, puisque le
  Premium est payant des la v1 (`docs/11-paiements-et-abonnements.md`).
- **Chantier 3, bascule de la beta en production** : adresse de production
  de l'API `app.beevarium.fr` (DNS, Caddy, alias `beta`), fin du Premium gratuit (`BETA_NEW_USERS_PREMIUM`),
  sort des Premium des testeurs, communication. Requis pour fixer
  `apiBaseUrl` du build publie.
- **Comptes et couts** (accord concepteur) : Apple Developer 99 EUR/an,
  Google Play environ 25 USD une fois ; installation d'Android Studio et
  Xcode (plusieurs Go) sur le poste.

## Choix de l'agent (a verifier par le concepteur)

- **Identite** : nom « Beevarium », identifiant `fr.beevarium.app` (Android et
  iOS), icones et ecran de lancement tires de `docs/design/logos/`.
- **Session** : meme base, meme `JWT_SECRET_KEY` a la bascule ; aucun testeur
  deconnecte par la bascule elle-meme. Le mobile lit `is_premium` tel quel :
  le sort des Premium des testeurs (chantier 3) ne change rien au client.
- **Stockage** : sur mobile seulement, jeton Bearer dans le stockage natif
  (`@capacitor/preferences`), le web garde son cookie ; file offline et
  copies de lecture dans IndexedDB comme le web. Si l'iPhone montre une
  purge d'IndexedDB, nouvelle decision avant de changer le mecanisme.
- **Apple 3.1.3(b)** : message neutre sans aucune indication d'achat. Si
  Apple refuse quand meme, Android sort d'abord et iOS attend les achats
  in-app (v2).
- **Ordre** : developpement et tests reels d'abord sur iOS (seul appareil
  disponible), Android sur emulateur en parallele ; les soumissions suivent
  le statut juridique.
- **Mises a jour** : le mobile peut avoir quelques jours de retard sur le
  web ; l'API reste retrocompatible avec la derniere version publiee. Pas de
  version minimale imposee en v1 (champ ajoute seulement si un changement de
  contrat l'exige).
- **Builds** : en local sur le Mac du concepteur (Android Studio, Xcode),
  sans service de CI payant.

## Laisse au constructeur

- Versions exactes de Capacitor et des plugins, structure fine de `mobile/`.
- Detail de la balise CSP embarquee, tant qu'elle reste au moins aussi
  stricte que celle du web.
- Forme exacte de la detection Capacitor dans le client.
