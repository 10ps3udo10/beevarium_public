# Architecture technique

## 1. Stack

| Couche | Choix | Pourquoi |
|---|---|---|
| API | FastAPI + SQLAlchemy + Pydantic | Typage fort, OpenAPI generee, rapide a iterer |
| Base | PostgreSQL 16 | Relationnel, contraintes metier, extensions disponibles |
| Client | HTML/CSS/JS servi par l'API sous `/app` | Zero CORS, zero build, un seul artefact a deployer |
| Offline | IndexedDB | Objets structures et payloads volumineux |
| Execution | Docker Compose | Environnement identique en local et sur le VPS |
| Proxy | Caddy | Certificats Let's Encrypt automatiques |
| Mobile (Android en cours, iOS a venir) | Capacitor 8 | Client web embarque sans reimplementation (`mobile/`, ADR 0019) |

Le client web est servi par l'API elle-meme. C'est ce qui permet de n'avoir qu'un
seul conteneur a deployer et d'eviter toute configuration CORS entre le front et
l'API.

## 2. Structure du depot

```
backend/app/          API FastAPI
  routers/            un module par domaine metier
  models.py           mapping SQLAlchemy
  schemas.py          contrats Pydantic
  security.py         hachage PBKDF2, JWT, revocation par token_version
  static/app/         client web
db/init/              schema initial et seeds de references
db/migrations/        migrations incrementales horodatees
scripts/linux/        outillage de verification et de deploiement
ansible/              orchestration locale
docs/                 documentation projet
```

## 3. Authentification

- Hachage PBKDF2-SHA256, 600 000 iterations, sel par utilisateur ; un hash plus
  ancien (100 000 iterations) est recalcule a la connexion suivante
- JWT signe en HS256, portant `sub`, `exp`, `type` et `ver`
- La revocation passe par `token_version` : incrementer le compteur en base
  invalide immediatement tous les jetons deja emis pour cet utilisateur
- Double authentification TOTP facultative (`totp.py`, stdlib) : si elle est active, `/auth/login`
  ne pose ni cookie ni jeton de session et renvoie un `mfa_token` (type `mfa`, 5 minutes) ; `/auth/login/mfa`
  verifie le code (anti-rejeu par `mfa_last_step`, codes de secours a usage unique, 5 echecs / 15 min)
- Role `is_admin` (attribue par `scripts/linux/set_admin.sh`) : `/admin/*` exige aussi la MFA active
- `auth_provider` et `provider_subject` sont deja presents en base pour accueillir
  Apple et Google sans casser le modele

## 4. Contrat d'erreur

Toutes les erreurs suivent la meme enveloppe :

```json
{ "error": { "code": "http_404", "message": "Rucher introuvable" } }
```

Les erreurs de validation ajoutent un tableau `details` reprenant les champs en
faute.

## 5. Modele freemium

La limite est appliquee cote serveur, jamais cote client :

- Compte Free : maximum 2 ruchers, la creation du 3e retourne `403`
- Fonctions IA vocale : reservees aux comptes `is_premium`, sinon `403`

---

# Offline et synchronisation

## Objectif
Permettre la saisie d une visite terrain sans reseau, puis sa synchronisation fiable au retour de la connexion, sans perte ni ecrasement silencieux.

## Perimetre du premier increment
Le premier increment offline couvre uniquement les visites manuelles de ruche. Les creations de rucher, de ruche, les remplacements de reine et les operations complexes restent en ligne jusqu a validation du mecanisme.

Lecture hors ligne (2026-11-24) : `js/lecture-cache.js` garde la derniere copie de chaque reponse `GET` reussie dans la base IndexedDB `beevarium-lecture` (store `reponses`, cle = chemin), distincte de la file `beevarium-offline`. `api()` sert la copie seulement sur echec reseau (ou `navigator.onLine === false`), jamais a la place d'une erreur HTTP ; `#sync-status` affiche alors `Hors ligne - donnees du JJ/MM a HH:MM`. Exclus : `/auth/*` sauf `/auth/me`, `/users/me/export`, `/users/me/mfa/*`, `/admin/*`. Copies videes a chaque connexion et par `clearOfflineData()` (deconnexion, suppression du compte). Sur le web, sans service worker, la page ne se recharge pas hors ligne : la lecture vaut pour une page deja ouverte ; l'application Capacitor embarque le client et demarre hors ligne.

## Application mobile (Capacitor)

Le dossier `mobile/` contient un projet Capacitor (Android pour l'instant) qui embarque une copie du client vanilla, generee par `scripts/linux/build_mobile_web.sh` dans `mobile/www/` (ignore par Git). L'API reste distante.
Les plugins natifs sont atteints via `window.Capacitor.Plugins` dans `js/natif.js`, sans bundler. La session mobile utilise un jeton Bearer stocke dans `@capacitor/preferences` ; le web reste inchange (cookie HttpOnly).
Voir `mobile/README.md` (prerequis, commandes) et `docs/adr/0019-application-mobile-capacitor-client-embarque.md`.

## Decisions

### Stockage local
- Utiliser IndexedDB dans le client web, pas localStorage, pour conserver des objets structures et des payloads volumineux.
- Une base locale contient une file `sync_operations` et un cache de lecture minimal.
- Les donnees sensibles restent limitees au navigateur de l utilisateur et sont supprimees a la deconnexion explicite.

### Format d une operation
Chaque operation de la file contient:
- `operation_id`: UUID genere cote client et idempotent.
- `entity_type`: `visite_ruche`.
- `entity_id`: UUID client genere avant envoi.
- `operation`: `create` ou `update`.
- `payload`: corps JSON complet de l operation.
- `created_at`: horodatage UTC.
- `attempts`: nombre de tentatives.
- `status`: `pending`, `syncing`, `synced`, `conflict`, `failed`.
- `last_error`: dernier message non sensible.

### Idempotence serveur
- Ajouter un header `Idempotency-Key: operation_id` sur les creations offline.
- Le serveur doit enregistrer les cles deja traitees par utilisateur.
- Une repetition de la meme operation retourne le resultat precedent au lieu de creer une seconde visite.
- La cle est liee a l utilisateur authentifie, jamais globale.

### Reprise reseau
- Le client detecte `online`/`offline`, mais considere l API comme seule source de verite.
- A la reconnexion, les operations sont envoyees dans l ordre de creation.
- Une seule operation est synchronisee a la fois pour le premier increment.
- Backoff progressif: 1 s, 3 s, 10 s, puis attente d une action utilisateur.
- Les erreurs 401 stoppent la file et demandent une reconnexion.
- Les erreurs 409 deviennent des conflits explicites.

### Conflits
Un conflit ne doit jamais etre ecrase silencieusement.

Pour une visite:
- comparer `updated_at` serveur et `client_base_version` quand le serveur supportera la version;
- conserver le payload local dans la file;
- afficher les valeurs locales et serveur;
- proposer `garder ma saisie`, `garder serveur` ou `fusionner`;
- journaliser la decision.

Le premier increment peut commencer par une regle stricte: toute modification d une visite deja modifiee serveur devient `conflict`, sans fusion automatique.

## Contrat API a ajouter

### Creation idempotente
`POST /visites` accepte:
- header `Idempotency-Key` obligatoire pour les operations offline;
- reponse identique lors d une repetition de la meme cle.

### Synchronisation
Le client reutilise les endpoints metier existants. Un endpoint de diagnostic peut etre ajoute plus tard:
- `GET /sync/status` pour retourner les compteurs serveur et la version de protocole.

### Version de protocole
Le client envoie `X-Sync-Protocol: 1` afin de permettre une evolution ulterieure sans ambiguite.

## Etats UX
Toujours afficher un etat visible pres du formulaire:
- `En ligne`;
- `Hors ligne - saisie locale`;
- `A synchroniser (N)`;
- `Synchronisation en cours`;
- `Conflit a resoudre`;
- `Echec - nouvelle tentative`.

Une visite locale doit rester consultable dans la liste avec un badge `A synchroniser`, meme sans reseau.

## Etat d implementation
- [FAIT] IndexedDB et file locale des visites manuelles cote client.
- [FAIT] Etats UX en ligne/hors ligne et compteur des operations en attente.
- [FAIT] Synchronisation sequentielle au retour reseau avec `Idempotency-Key`.
- [FAIT] Table serveur des cles d idempotence par utilisateur.
- [FAIT] Detection serveur des conflits par version et tests dedies.
- [FAIT] Resolution UX explicite des conflits: garder local, garder serveur ou fusion manuelle.
- [FAIT] Validation sur telephone reel en conditions terrain (concepteur, 2026-10-16). L extension aux ruchers, ruches et reines reste hors perimetre.

## Criteres de sortie
- Une visite saisie hors reseau est visible localement.
- Le retour reseau la synchronise une seule fois.
- Une repetition de requete ne cree pas de doublon.
- Une erreur 401 bloque la file sans perte.
- Un conflit est visible et resolvable explicitement.
- Les tests de reprise et idempotence sont automatises.

## Hors perimetre initial
- Synchronisation automatique des capteurs.
- Fusion intelligente de champs.
- Edition offline des dictionnaires.
- Synchronisation de fichiers audio.
- Modification offline des structures ruchers/ruches.

## Evaluation : remplacer JavaScript par Rust (2026-10-03)

**Question du concepteur** : Rust peut-il remplacer JavaScript « en mieux », y
compris pour la future version mobile ?

**Constat** :

- Le JavaScript de Beevarium est uniquement le client navigateur
  (`backend/app/static/app/js/`, sans build). Le
  backend est en Python ; les scripts d'exploitation sont en Bash.
- Un navigateur n'execute pas Rust directement. Rust y tourne compile en
  WebAssembly (frameworks Leptos, Yew, Dioxus), et chaque acces au DOM passe par
  une couche de liaison JavaScript.
- Le client de Beevarium manipule surtout des formulaires, des popups, des
  tableaux et des appels API. Son temps d'execution est domine par le reseau et
  la base de donnees, pas par le calcul : Rust n'apporterait pas de gain
  perceptible.

**Couts d'un portage** :

- Reecriture complete du client et de la file offline IndexedDB, avec un risque
  de regression eleve sur des parcours valides par le concepteur.
- Ajout d'une chaine de compilation (cargo, wasm-pack, bundler) la ou le projet
  n'a aujourd'hui aucun build frontend ; paquet initial plus lourd a charger sur
  mobile en zone peu couverte.
- Tests Playwright a reprendre, competences Rust necessaires pour maintenir.

**Mobile** : la trajectoire retenue est Capacitor, qui embarque le client web
existant. Rust ne simplifie ni Capacitor, ni les achats in-app, ni les plugins
natifs. La transcription locale passe par TinyASR, bibliotheque Rust existante appelee par une
passerelle C (ADR 0025), sans besoin d'ecrire du Rust.

**Decision recommandee** : ne pas porter le client en Rust. Les vrais gains
viennent de la qualite du JavaScript existant : decouper l'ancien `app.js` en modules ES
natifs (sans build), supprimer les doublons et le code mort, et ajouter un
controle de types leger (JSDoc + `// @ts-check`) si besoin. Rust pourra etre
reconsidere pour un composant isole et gourmand en calcul (par exemple un
traitement audio), jamais pour l'interface.

## Client : interface unique (2026-11-29)

Un seul client, sans framework ni build (ADR `0021`, qui remplace la separation de `0020`) :

- `index.html` est l'interface unique (telephone et grands ecrans) : shell, `mobile.css`, point d'entree `js/mobile/app.js` (`type="module"`). `/app/` et l'application Capacitor l'ouvrent directement.
- `mobile.html` n'est plus qu'une redirection vers `./` (via `mobile-redirection.js`, CSP oblige), qui garde la recherche et l'ancre : anciens liens et favoris.
- `styles.css` ne sert plus qu'aux pages annexes (`feedback.html`, `reset-password.html`, `legal.html`, `privacy.html`, `terms.html`), dont les liens « retour » vont vers `./`.
- L'ancien client (`app.js`, modules `js/*.js` par domaine, `aiguillage.js`, « Version complete ») est retire. Restent `js/state.js`, `js/natif.js`, `js/lecture-cache.js`, `js/vendor/qrcode.js`, `js/noyau/` et `js/mobile/`. `check_client_assets.sh` verifie la syntaxe de `js/*.js` et `js/noyau/*.js`.

`js/noyau/` (sans DOM, partage web et mobile) :

| Module | Role |
|---|---|
| `http.js` | appels API (`requete`), base d'API, lecture hors ligne |
| `session.js` | connexion, MFA, inscription, deconnexion (jeton natif) |
| `file-visites.js` | file IndexedDB des visites hors ligne et synchronisation |
| `visite.js` | corps d'une visite de ruche, deltas de cadres |
| `visite-vocale.js` | lecture d'une visite dictee : champs, mouvement, tags et alertes |
| `tags.js` | catalogue et suggestions de tags |

`js/mobile/` :

| Module | Role |
|---|---|
| `app.js` | point d'entree, demarrage, synchro |
| `routeur.js` | pile d'ecrans par onglet, historique, retour Android |
| `ui.js` | briques DOM (`el`, panneaux du bas, notices) |
| `connexion.js` | ecran de connexion |
| `accueil.js` | indicateurs, ruches a surveiller |
| `ruchers.js` | ruchers, creation de rucher et de ruche |
| `fiche-ruche.js` | fiche ruche et actions |
| `tournee.js` | visite de rucher en cours, mini-barre, choix du « + » |
| `visite.js` | visite de ruche en 4 etapes, hors ligne compris |
| `profil.js` | profil, aide, administration, deconnexion |

Offline inchange : seules les visites de ruche passent par la file ; l'`Idempotency-Key` est aussi envoyee par le POST direct du mobile. Tests : `tests/e2e/noyau.spec.js` (noyau), `tests/e2e/mobile.spec.js` (mobile).
