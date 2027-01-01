# Fiches des stores (Google Play et App Store)

Statut : brouillon du 2026-12-23, pour la fin du lot L3 de
`docs/23-cadrage-version-anglaise.md`. Lancement vise fin fevrier ou debut mars 2027.
Rien n'est soumis. Les reponses marquees **a verifier** attendent le concepteur.

Sources : `README.md`, `docs/01`, `docs/07` (section 4), `docs/11`, `docs/13`,
`docs/24`, `backend/app/static/app/privacy.html`, `suivi-projet.md` (A13, A19, A24,
section Stores), `mobile/capacitor.config.ts`, `mobile/package.json`,
`mobile/android/app/src/main/AndroidManifest.xml`, `mobile/ios/App/App/Info.plist`.

## 1. Textes des fiches

Decisions qui cadrent les textes :

- Textes alignes sur la limite (A31, A40) le 2027-01-01 : Premium « bientot disponible »
  (A34), sans achat. A reprendre avec l'achat integre (A30).
- A40 : « appli complete » ; l'absence de publicite n'est pas mise en avant, la phrase sur
  la mesure d'audience reste.
- La saisie vocale est « en preparation » (`README.md`, `docs/01`) : indiquee comme non
  disponible, jamais comme une fonction livree.
- Les notifications sont facultatives et desactivees par defaut (`docs/24` section 8,
  decision 6). Aucun e-mail de notification pendant la beta.
- Les fonctions decrites sont celles du `README.md`. La declaration annuelle des ruches
  est une obligation francaise : elle est indiquee « (France) » dans le texte anglais.
- Anglais americain, glossaire de `docs/23` section 5 (apiary, hive, super, frame).

Recapitulatif des decomptes (calcules par script, caracteres Unicode) :

| Texte | Limite | Francais | Anglais (US) |
|---|---|---|---|
| Google Play, titre | 30 | 29 | 25 |
| Google Play, description courte | 80 | 68 | 75 |
| Google Play, description longue | 4000 | 1906 | 1824 |
| App Store, nom | 30 | 9 | 9 |
| App Store, sous-titre | 30 | 26 | 23 |
| App Store, texte promotionnel | 170 | 146 | 149 |
| App Store, description | 4000 | 1906 | 1824 |
| App Store, mots-cles | 100 | 96 | 93 |
| Nouveautes 1.0 (500 sur Google Play, 4000 sur l'App Store) | 500 | 297 | 270 |

La description de l'App Store est identique a la description longue de Google Play
(meme texte, meme decompte).

### 1.1 Google Play, francais

**Google Play, titre** (29/30 caracteres)

```text
Beevarium : carnet de ruchers
```

**Google Play, description courte** (68/80 caracteres)

```text
Ruchers, ruches, reines et visites, y compris sans réseau au rucher.
```

**Google Play, description longue** (1906/4000 caracteres)

```text
Beevarium est une appli complète de suivi pour apiculteurs, amateurs comme professionnels. Il rassemble ruchers, ruches, reines, visites, récoltes et matériel, et il se consulte au téléphone, sur le terrain.

CHEPTEL
- Ruchers : biotope, statut, coordonnées (facultatives).
- Ruches par format (Dadant, ruchette...), transhumance, Atelier pour les ruches stockées.

REINES
- Historique, remplacement, âge de la reine.
- Alerte au-delà de 2 ans.

VISITES
- Observations, cadres et couvain, hausses.
- Tags métier : à nourrir, orpheline...
- Saisie hors ligne : la visite est enregistrée sur le téléphone et envoyée dès que le réseau revient.
- Transvasement d'une colonie vers un nouveau contenant.

MATÉRIEL
- Stock par type et par format.
- Ruche montée depuis le stock ou achetée ; le démontage remet les éléments en stock.

SUIVI
- Tableau de bord et ruches à surveiller, détectées automatiquement (par exemple pas de visite depuis longtemps, reine âgée).
- Statistiques par saison, par rucher et fiche détaillée par ruche.
- Points à surveiller notés par ruche.

REGISTRE ET STOCKS
- Traitements, mouvements et registre d'élevage exporté en Excel ou en PDF.
- Consommables et journal d'entretien du matériel.

NOTIFICATIONS (FACULTATIVES)
Désactivées par défaut. Vous choisissez dans Mon compte celles que vous voulez : déclaration annuelle des ruches, contrôle des cellules royales, résumé des ruches à surveiller, fin de traitement varroa.

VOS DONNÉES
- Aucun outil de mesure d'audience.
- Export de toutes vos données et suppression du compte depuis l'application (Profil, Mes données).

COMPTE ET OFFRES
Un compte est nécessaire. L'offre gratuite va jusqu'à 2 ruchers et 40 ruches actives. Premium (bientôt disponible) : ruchers et ruches illimités, import de tableur.

La saisie vocale des visites est en préparation : elle n'est pas disponible dans cette version.

Support : contact@beevarium.fr
```

### 1.2 Google Play, anglais (US)

**Google Play, title** (25/30 caracteres)

```text
Beevarium: Apiary Manager
```

**Google Play, short description** (75/80 caracteres)

```text
Apiaries, hives, queens and inspections, even with no signal at the apiary.
```

**Google Play, full description** (1824/4000 caracteres)

```text
Beevarium is a complete record-keeping app for beekeepers, hobbyist and professional alike. It keeps your apiaries, hives, queens, inspections, harvests and equipment in one place, and it works on your phone in the field.

APIARIES AND HIVES
- Apiaries: habitat, status, optional coordinates.
- Hives by format (Dadant, nucleus...), migratory moves, and a Workshop for stored hives.

QUEENS
- History, replacement, queen age.
- Alert once a queen is over 2 years old.

INSPECTIONS
- Observations, frames and brood, supers.
- Beekeeping tags: needs feeding, queenless...
- Offline entry: the inspection is saved on your phone and sent as soon as you are back online.
- Transfer of a colony to a new hive body.

EQUIPMENT
- Stock by type and format.
- A hive assembled from stock or bought; taking it apart returns the parts to stock.

FOLLOW-UP
- Dashboard and hives to watch, detected automatically (for example no inspection for a long time, an older queen).
- Statistics by season, by apiary, and a detailed page for each hive.
- Your own points to watch on each hive.

REGISTER AND STOCK
- Treatments, movements and the apiary register exported to Excel or PDF (in French).
- Consumables and equipment maintenance log.

NOTIFICATIONS (OPTIONAL)
Off by default. In My account, you choose which ones you want: yearly hive declaration (France), queen cell check, summary of hives to watch, end of varroa treatment.

YOUR DATA
- No analytics tools.
- Export all your data and delete your account from within the app (Profile, My data).

ACCOUNT AND PLANS
An account is required. The free plan covers up to 2 apiaries and 40 active hives. Premium (coming soon): unlimited apiaries and hives, spreadsheet import.

Voice entry of inspections is in preparation: it is not available in this version.

Support: contact@beevarium.fr
```

### 1.3 App Store, francais

**App Store, nom** (9/30 caracteres)

```text
Beevarium
```

**App Store, sous-titre** (26/30 caracteres)

```text
Ruchers, ruches et visites
```

**App Store, texte promotionnel** (146/170 caracteres)

```text
Suivez vos ruchers, vos ruches et vos reines, et saisissez vos visites au rucher même sans réseau : elles sont envoyées au retour de la connexion.
```

**App Store, mots-clés** (96/100 caracteres)

```text
apiculture,rucher,ruche,reine,visite,miel,récolte,abeille,apiculteur,colonie,varroa,cadre,hausse
```

Description : reprendre le texte de la section 1.1 (1906 caracteres sur 4000).

### 1.4 App Store, anglais (US)

**App Store, name** (9/30 caracteres)

```text
Beevarium
```

**App Store, subtitle** (23/30 caracteres)

```text
Apiary and hive records
```

**App Store, promotional text** (149/170 caracteres)

```text
Keep track of your apiaries, hives and queens, and log inspections in the field even with no signal: they are sent as soon as the connection is back.
```

**App Store, keywords** (93/100 caracteres)

```text
beekeeping,apiary,hive,queen,inspection,honey,harvest,bee,beekeeper,colony,varroa,frame,super
```

Description : reprendre le texte de la section 1.2 (1824 caracteres sur 4000).

### 1.5 Nouveautes de la version 1.0

**Francais** (297/500 caracteres)

```text
Première version de Beevarium sur mobile.
- Ruchers, ruches, reines, visites, récoltes, matériel et statistiques.
- Saisie des visites hors ligne, envoyée au retour du réseau.
- Notifications facultatives, désactivées par défaut.
- Export des données et suppression du compte depuis l'application.
```

**Anglais (US)** (270/500 caracteres)

```text
First version of Beevarium on mobile.
- Apiaries, hives, queens, inspections, harvests, equipment and statistics.
- Offline inspection entry, sent when the network is back.
- Optional notifications, off by default.
- Data export and account deletion from within the app.
```

### 1.6 Points a verifier sur les textes

- **A verifier** : le terme anglais de « Atelier » (Workshop) : `docs/23` ne le fixe pas ;
  la relecture par un apiculteur anglophone est deja prevue (`suivi-projet.md`).
- **A verifier** : la mention « Premium (bientot disponible) ». Apple peut refuser une
  offre annoncee mais absente : la retirer au besoin a la soumission.
- **A verifier** : la mention de la saisie vocale « en preparation ». Apple peut refuser
  une fonction annoncee mais absente ; la retirer si elle n'est pas livree a la
  soumission.
- **A verifier** : le nom « Beevarium : carnet de ruchers » (29/30) est un choix de
  redaction ; le nom reste « Beevarium » seul si le concepteur prefere.
- La description dit « aucun outil de mesure d'audience » : source `privacy.html`
  (section Donnees traitees et finalites). A ne maintenir que si cela reste vrai.

## 2. Google Play, brouillon du formulaire « Securite des donnees »

Sources : `docs/13` (traitements, sous-traitants, securite), `privacy.html`,
`mobile/package.json` (aucun plugin d'analyse, de publicite ni de rapport de plantage).
Chiffrement en transit : HTTPS partout (Caddy, `docs/13` section Securite ; adresse de
l'API en `https://` par defaut dans `mobile/capacitor.config.ts`, HTTP en clair
seulement en developpement). Suppression : Profil, Mes donnees, `DELETE /users/me`
(mot de passe exige), tables liees supprimees en cascade (`docs/13`).

Questions generales du formulaire :

| Question | Reponse | Source |
|---|---|---|
| L'application collecte ou partage-t-elle des donnees ? | Oui | `docs/13` |
| Toutes les donnees sont-elles chiffrees en transit ? | Oui (HTTPS) | `docs/13`, `capacitor.config.ts` |
| Un moyen de demander la suppression des donnees ? | Oui : dans l'application (Mon compte, Mes donnees) et par la page web `https://beta.beevarium.fr/app/suppression-compte.html` (version anglaise `suppression-compte.en.html`), qui indique aussi la demande par e-mail sans acces a l'app. |
| Donnees vendues ? Publicite ? Mesure d'audience ? | Non, non, non | `privacy.html` |

Google ne considere pas comme un « partage » le transfert a un prestataire qui traite les
donnees pour le compte de l'editeur (OVH, hebergement) : **a verifier** a la lecture de
la definition en vigueur au moment du depot. Le jeton push va a Google (FCM) et, sur
iPhone, a Apple : meme analyse.

| Donnee (categorie Google) | Collectee | Partagee | Finalite | Facultative | Chiffree en transit | Suppression demandable | Source et remarque |
|---|---|---|---|---|---|---|---|
| Adresse e-mail (Informations personnelles > Adresse e-mail) | Oui | Non (OVH, hebergement et envoi des e-mails : prestataire) | Fonctionnalites de l'application, gestion du compte | Non, requise pour le compte | Oui | Oui | `docs/13` traitement « Compte » |
| Prenom (Informations personnelles > Nom) | Oui | Non | Fonctionnalites de l'application, gestion du compte | Non, requis a l'inscription (**a verifier** : confirmer que le champ est obligatoire) | Oui | Oui | `docs/13` « Compte » |
| Mot de passe (Informations personnelles > Autres informations) | Oui, stocke sous forme d'empreinte PBKDF2 | Non | Gestion du compte, securite | Non | Oui | Oui | `docs/13` « Compte » ; **a verifier** : le formulaire Google ne propose pas de categorie « identifiants », a declarer sous « Autres informations » par prudence |
| Identite de l'exploitation : nom ou raison sociale, adresse, telephone, NAPI, SIRET (Informations personnelles > Adresse, Numero de telephone, Autres informations) | Oui, si l'utilisateur les saisit | Non | Fonctionnalites de l'application (registre d'elevage) | Oui | Oui | Oui | `docs/13` « Identite de l'exploitation (facultative) » |
| Donnees d'exploitation apicole : ruchers, ruches, reines, visites, recoltes, materiel, tags (Activite dans l'application > Autre contenu genere par l'utilisateur) | Oui | Non | Fonctionnalites de l'application | Non (c'est l'objet du service) | Oui | Oui | `docs/13` « Donnees apicoles » |
| Coordonnees GPS d'un rucher, saisies a la main (Position > Position precise ?) | Oui, si renseignees | Non | Fonctionnalites de l'application | Oui | Oui | Oui | `privacy.html`, `docs/13`. Le client n'appelle pas la geolocalisation de l'appareil (aucune occurrence de `geolocation` dans `static/app/js`, aucune permission de position). **A verifier** : declarer ou non une « position precise » pour des coordonnees saisies par l'utilisateur ; l'option prudente est de la declarer, facultative |
| Retours envoyes depuis l'application (Messages > Autres messages dans l'application ou Commentaires) | Oui, si l'utilisateur en envoie | Non | Fonctionnalites de l'application, assistance | Oui | Oui | Oui | `docs/13` « Retours beta » ; **a verifier** : categorie exacte |
| Jeton d'appareil pour les notifications push (Identifiants d'appareil ou autres) | Oui, seulement apres activation volontaire des notifications et acceptation de la permission systeme | Oui : Google (Firebase Cloud Messaging) et, sur iPhone, Apple (APNs) | Fonctionnalites de l'application (rappels choisis par l'utilisateur) | Oui | Oui | Oui : supprime a la deconnexion, a l'invalidation du jeton, ou avec le compte | `docs/13` « Notifications push », `privacy.html` (section Notifications push). Le push est inactif tant que `FCM_*` n'est pas configure (`suivi-projet.md`) : **a verifier** que le formulaire est coherent avec l'etat reel a la soumission |
| Secret TOTP et codes de secours (double authentification, facultative) | Oui, si activee | Non | Securite du compte | Oui | Oui | Oui (supprimes avec le compte) | `docs/13` « Double authentification » ; **a verifier** : categorie (« Autres informations ») |
| Journal technique des requetes : date, chemin, code, duree, identifiant du compte (Infos sur l'appli et performances > Diagnostics ou Activite dans l'application) | Oui, cote serveur | Non | Securite, diagnostic | Non | Oui | Detache du compte a sa suppression, purge a 6 mois | `docs/13` « Journal technique », `privacy.html`. **A verifier** : categorie Google |
| Diagnostics et rapports de plantage | Non : aucun SDK de rapport de plantage ni d'analyse dans `mobile/package.json` | Non | sans objet | sans objet | sans objet | sans objet | **A verifier** : que le SDK Firebase Messaging, tire par `@capacitor/push-notifications`, ne collecte pas de donnees d'analyse par defaut (examiner le manifeste fusionne de l'APK) |
| Donnees stockees sur l'appareil : file des visites hors ligne, jeton de session (Preferences) | Non transmise a un tiers ; restee sur l'appareil | Non | Fonctionnalites de l'application | Non | sans objet | Videe a la deconnexion | `docs/13` « Saisie hors ligne », `natif.js` |

Non collectes (a cocher « non ») : position de l'appareil, contacts, photos et videos,
fichiers, audio et microphone, calendrier, historique de navigation, informations de
paiement ou financieres (aucun achat dans l'application, A13), sante, SMS, journaux
d'appels. Sources : manifestes et `docs/11` ; la saisie vocale n'est pas livree.

## 3. App Store, brouillon de « Confidentialite de l'app »

Apple demande, pour chaque type de donnee collectee : les finalites, si elle est liee a
l'identite de l'utilisateur, si elle sert au suivi (tracking). Reponse globale :

- Suivi (tracking) : **non**, pour toutes les donnees. Aucune publicite, aucun outil de
  mesure d'audience, aucune donnee vendue ni cedee (`privacy.html`, `docs/13`). Il n'y a
  donc rien a declarer pour l'App Tracking Transparency, ni de fenetre de consentement
  au suivi.
- Lien avec l'identite : **oui** pour tout, car toutes les donnees sont rattachees au
  compte de l'utilisateur (e-mail, identifiant de compte dans le journal technique).
- Finalites : « Fonctionnalites de l'app » partout ; « Securite » n'est pas une finalite
  Apple distincte : **a verifier** si le journal technique releve de « Analytique » ou
  de « Fonctionnalites de l'app ».

| Categorie Apple | Type de donnee | Collectee | Liee a l'identite | Suivi | Finalite | Source et remarque |
|---|---|---|---|---|---|---|
| Coordonnees | Adresse e-mail | Oui | Oui | Non | Fonctionnalites de l'app | `docs/13` « Compte » |
| Coordonnees | Nom (prenom) | Oui | Oui | Non | Fonctionnalites de l'app | `docs/13` « Compte » |
| Coordonnees | Numero de telephone et adresse physique (identite de l'exploitation) | Oui, si saisis (facultatif) | Oui | Non | Fonctionnalites de l'app | `docs/13` « Identite de l'exploitation » |
| Contenu de l'utilisateur | Autre contenu de l'utilisateur : ruchers, ruches, reines, visites, recoltes, materiel, tags | Oui | Oui | Non | Fonctionnalites de l'app | `docs/13` « Donnees apicoles » |
| Contenu de l'utilisateur | Service client : retours envoyes depuis l'app | Oui, si envoyes | Oui | Non | Fonctionnalites de l'app | `docs/13` « Retours beta » ; **a verifier** : categorie |
| Position | Position approximative ou precise (coordonnees GPS d'un rucher saisies a la main) | **A verifier** : Apple vise la position de l'appareil, que l'app ne lit pas ; si declaree, facultative | Oui | Non | Fonctionnalites de l'app | `privacy.html` ; meme question que pour Google |
| Identifiants | Identifiant de l'appareil (jeton push) | Oui, apres activation volontaire des notifications | Oui | Non | Fonctionnalites de l'app | `docs/13` « Notifications push » ; **a verifier** : Apple range-t-il le jeton APNs sous « Identifiant de l'appareil » ; Firebase Cloud Messaging joue le role de sous-traitant |
| Identifiants | Identifiant de l'utilisateur (compte) | Oui | Oui | Non | Fonctionnalites de l'app | journal technique, `docs/13` |
| Diagnostics | Autres donnees de diagnostic (journal des requetes : date, chemin, code, duree) | Oui, cote serveur | Oui | Non | Fonctionnalites de l'app ou Analytique : **a verifier** | `docs/13` « Journal technique » |
| Autres donnees | NAPI, SIRET, secret TOTP (facultatifs) | Oui, si saisis ou activee | Oui | Non | Fonctionnalites de l'app | `docs/13` ; **a verifier** : categorie |

Non collectes : achats, informations financieres, sante et forme physique, donnees
sensibles, contacts, historique de navigation ou de recherche, photos, audio.
**A verifier** : les mots de passe n'ont pas de categorie Apple ; ils sont stockes sous
forme d'empreinte et ne sont pas declares separement (a confirmer avec la definition
d'Apple au moment du depot).

Rappel iOS : l'App Store demande aussi une URL de politique de confidentialite et, pour
les apps avec creation de compte, la possibilite de supprimer le compte depuis l'app
(deja fournie : Profil, Mes donnees).

## 4. Permissions Android et iOS

Etat relu dans les manifestes du depot au 2026-12-23. L'APK fusionne ajoute les
permissions des plugins : cette liste doit etre reverifiee sur le manifeste fusionne
du build de release.

### Android

| Permission | Origine | Declaree | Justification a donner |
|---|---|---|---|
| `INTERNET` | `AndroidManifest.xml` | Oui | Synchronisation avec l'API. Permission normale, sans demande a l'utilisateur. |
| `POST_NOTIFICATIONS` | `AndroidManifest.xml` et plugin `local-notifications` | Oui | Rappels facultatifs (declaration annuelle, cellules royales, ruches a surveiller, fin de traitement varroa). Android 13 et plus : demandee a l'execution, seulement apres activation d'un type de notification (`docs/24` decision 6 ; `docs/13` dit « apres la premiere visite » : **a verifier** laquelle des deux formulations est exacte dans le code). |
| `SCHEDULE_EXACT_ALARM` | Confirme dans le manifeste fusionne de l'APK (2026-12-23), apporte par `@capacitor/local-notifications` 8.3.2, avec `RECEIVE_BOOT_COMPLETED` et `WAKE_LOCK`. Decision en attente : la garder (justification « rappel a heure fixe » dans la console Google) ou la retirer du manifeste (`tools:node="remove"`) et passer en alarme inexacte. |
| `RECEIVE_BOOT_COMPLETED` | Plugin `local-notifications` | Fusionnee | Reprogrammer les rappels locaux apres un redemarrage du telephone. |
| `WAKE_LOCK` | Plugin `local-notifications` | Fusionnee | Declenchement des rappels locaux. |
| Permissions Firebase Messaging (reception des messages push) | Dependance de `@capacitor/push-notifications` | **A verifier** (visibles seulement dans le manifeste fusionne) | Reception des notifications push. |

Pas de permission de stockage : le telechargement du registre d'elevage (xlsx) ecrit
dans le cache de l'application via `@capacitor/filesystem` puis ouvre la feuille de
partage du systeme via `@capacitor/share` (`natif.js`, `docs/superpowers/specs/2026-11-24-application-mobile-v1-design.md`).
Aucun acces aux photos ou aux fichiers de l'utilisateur. Pas de camera, pas de position,
pas de contacts. **Microphone (Android, depuis le 2026-12-23)** : `RECORD_AUDIO`, demandee au
premier appui sur « Dicter » (comptes Premium, application native). L'audio est transcrit sur le
telephone (TinyASR, modele embarque) et n'est jamais envoye ni conserve (decision A8) ; seul le
texte rejoint la note de visite. Avant soumission : declarer « Audio > Enregistrements vocaux ou
audio » comme non collecte (traitement sur l'appareil uniquement), verifier
`NSMicrophoneUsageDescription` cote iOS, et mettre a jour la politique de confidentialite.

### iOS

| Permission | Etat dans `Info.plist` | Justification |
|---|---|---|
| Notifications (locales et push) | Aucune cle `UsageDescription` necessaire ; autorisation demandee a l'execution par le systeme | Memes rappels facultatifs que sur Android. |
| Push (APNs) | Aucun fichier `.entitlements` dans `mobile/ios/App/App/`, aucune cle `UIBackgroundModes` : **a verifier** que la capacite « Push Notifications » et le mode d'arriere-plan « Remote notifications » sont ajoutes dans Xcode avant la soumission | Notifications push (N3, `docs/24`). |
| Partage de fichiers | Aucune cle requise : feuille de partage du systeme | Telechargement du registre d'elevage. |
| Microphone | `NSMicrophoneUsageDescription` presente ; dictee absente de la version App Store (ADR 0025), texte a retirer si elle est publiee sans | Audio traite sur l'appareil, jamais collecte : rien a declarer comme collecte. |
| Camera, photos, position, suivi (ATT) | Aucune cle, aucune demande | Non utilises. Ne rien declarer. |

## 5. Captures d'ecran a produire

Compte de demonstration : le **compte vitrine** (cheptel fictif de saison, reconstruit
par le script d'amorcage decrit dans les notes locales du concepteur). Ne jamais
utiliser un compte reel de testeur. Aucun identifiant n'est ecrit ici. Produire les
captures en francais et en anglais (langue de l'application, Mon compte), avec des
donnees fictives lisibles dans les deux langues.

Ecrans, dans cet ordre (6 captures par taille et par langue) :

1. Accueil (tableau de bord, ruches a surveiller).
2. Un rucher (liste de ses ruches).
3. Fiche d'une ruche (reine, historique).
4. Visite hors ligne (message « visites en attente d'envoi » visible).
5. Journal.
6. Statistiques.

Tailles exigees (a reverifier dans la console de chaque store au moment du depot,
les exigences changent) :

| Store | Appareil | Taille (pixels) | Nombre | Source |
|---|---|---|---|---|
| Google Play | Telephone | JPEG ou PNG 24 bits, cote court au moins 320, cote long au plus 3840, rapport ne depassant pas 2 pour 1 ; 2 a 8 captures. Prevoir 1080 x 1920 | 2 a 8 | **A verifier** (regles Google, non presentes dans le depot) |
| Google Play | Tablette 7 et 10 pouces | Facultatif (l'interface est unique et aussi chargee sur grands ecrans) | 0 a 8 | **A verifier** |
| App Store | iPhone 6,9 pouces | 1320 x 2868 (portrait) | 1 a 10 | **A verifier** (regles Apple) |
| App Store | iPhone 6,5 pouces | 1284 x 2778 ou 1242 x 2688 (portrait) | 1 a 10 | **A verifier** ; requis si les captures 6,9 pouces ne sont pas fournies |

Aucune capture iPad requise tant que l'app n'est pas declaree compatible iPad :
**a verifier** dans le projet Xcode (`TARGETED_DEVICE_FAMILY`). Une icone Google Play de
512 x 512 et une image de presentation de 1024 x 500 sont aussi demandees : **a verifier**,
non presentes dans le depot (seules les icones Android de l'application existent,
`scripts/generer_icones_android.py`). L'App Store demande une icone de 1024 x 1024.

Verifier sur chaque capture : aucun e-mail, nom ou donnee reelle ; langue coherente avec
la fiche ; pas de prix, pas de bouton d'achat (A13).

## 6. Checklist avant soumission

Statut juridique : micro-entreprise (A18, accord de principe, creation par le
concepteur, en attente et sans date arretee, A38). Les comptes Google Play et Apple Developer sont ouverts des l'obtention du
SIRET (`suivi-projet.md`). Tant que le statut n'est pas fixe, les coordonnees de
l'editeur ne peuvent pas etre saisies.

- [ ] Compte Google Play Console ouvert (frais uniques, **a verifier** : montant et verification d'identite exigee).
- [ ] Compte Apple Developer ouvert (99 EUR/an, `suivi-projet.md`), accord explicite du concepteur.
- [ ] Coordonnees de l'editeur (nom, adresse, SIRET) : **en attente du statut juridique** ; a reporter dans les consoles, dans les mentions legales (`legal.html`, `legal.en.html`) et dans les CGU. Google et Apple affichent le nom de l'editeur ; la verification D-U-N-S d'Apple concerne une organisation, pas un particulier : **a verifier** pour une micro-entreprise.
- [ ] Politique de confidentialite en francais : `https://beta.beevarium.fr/app/privacy.html`. Version anglaise : `https://beta.beevarium.fr/app/privacy.en.html`. **A verifier** : `suivi-projet.md` (A13, A19) prevoit que l'API et le client passent a `app.beevarium.fr` et que `beta` devient un alias ; choisir l'adresse definitive avant de la figer dans les consoles, car une URL de store est difficile a changer apres validation.
- [ ] Politique de confidentialite a jour des permissions et donnees ci-dessus (notifications push : deja ajoutee le 2026-12-23).
- [ ] URL de support : **a creer ou a choisir** (le depot ne contient pas de page de support ; `contact@beevarium.fr` est l'adresse publique de contact). Apple exige une URL de support, Google une adresse e-mail.
- [x] URL de suppression du compte pour Google Play : `https://beta.beevarium.fr/app/suppression-compte.html` (adresse a ajuster si `app.beevarium.fr` devient l'adresse definitive).
- [ ] Categorie : Productivite par defaut. **A verifier** dans chaque console si une categorie Agriculture existe (je ne l'ai pas pu confirmer depuis le depot) ; si oui, la preferer a Productivite.
- [ ] Classification d'age : questionnaire IARC (Google) et questionnaire d'age d'Apple a remplir ; l'app n'a ni contenu genere par d'autres utilisateurs, ni achat, ni publicite, ni violence, ni jeu d'argent. **A verifier** : resultat attendu 3+ ou equivalent ; l'App Store applique depuis 2025 de nouvelles tranches d'age.
- [ ] Formulaire « Securite des donnees » (section 2) et « Confidentialite de l'app » (section 3) revus par le concepteur.
- [ ] Decision `SCHEDULE_EXACT_ALARM` prise (section 4) et manifeste fusionne relu.
- [ ] Push : projet Firebase, `google-services.json`, cle APNs, capacite Push Notifications dans Xcode (`suivi-projet.md`). Sans cela, ne pas declarer le jeton push.
- [ ] Captures d'ecran produites (section 5), icone et image de presentation prets.
- [ ] Textes de la section 1 relus par un apiculteur anglophone (`suivi-projet.md`).
- [ ] Notes de revue pour Apple et Google : un compte de test fourni dans la console (jamais dans le depot) ; expliquer que le Premium n'est pas achetable dans l'app.
- [ ] Verification de non-regression des parcours (`gate_release_candidate.sh`) sur le build soumis ; test interne Google Play puis TestFlight avant la production (`docs/07` section 4).
- [ ] Rien dans la fiche ne promet une fonction absente (saisie vocale, achat) ni un prix.


## Verification de l'APK (2026-12-23)

APK de debug construit depuis `main` (9,3 Mo), manifeste fusionne et dependances `releaseRuntimeClasspath` relus :
- Permissions : `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`. `android.permission.DUMP` n'est pas demandee : c'est la protection du recepteur `androidx.profileinstaller.ProfileInstallReceiver`.
- Firebase : `firebase-messaging` 25.0.1 et ses dependances (dont `firebase-installations`, `firebase-datatransport`, `firebase-measurement-connector`). Ni `firebase-analytics` ni `play-services-measurement` : aucune analyse d'audience. `firebase-installations` cree un identifiant d'installation (FID) pour l'envoi des push : a declarer comme « Identifiants de l'appareil ou autres » (Google) et « Identifiants > Identifiant de l'appareil » (Apple), finalite fonctionnalite de l'app, sans suivi.
