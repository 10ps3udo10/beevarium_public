# ADR 0023 : Notifications push par Firebase Cloud Messaging

- Statut : Propose (2026-12-23)
- Contexte : `docs/24-cadrage-notifications.md`, section 5, chantier N3.

## Contexte

Le catalogue de notifications (declaration des ruches, cellules royales, ruches a surveiller, fin de traitement varroa) part d'abord par e-mail (N1). Le push complete l'e-mail sur l'application mobile Capacitor. Il n'existe encore ni projet Firebase ni compte Apple Developer : tout est code, rien n'est actif.

## Decision

- **FCM HTTP v1** pour Android et iOS. Sur iOS, FCM relaie vers APNs : le serveur ne parle jamais APNs directement (une seule integration, un seul format de jeton, une seule cle `.p8` a deposer dans Firebase).
- Authentification du serveur par **compte de service** : cle JSON hors depot (`FCM_CREDENTIALS_FILE`), assertion JWT RS256 signee avec PyJWT (+ `cryptography`), echangee contre un jeton OAuth2 garde en memoire jusqu'a son expiration. Appels HTTP avec `urllib` (stdlib), sans SDK Google.
- **Inactif par defaut** : sans `FCM_CREDENTIALS_FILE` et `FCM_PROJECT_ID`, `app.push.envoyer_push` renvoie 0 sans appel reseau ; cote client, sans `"push": true` dans `config.json`, le plugin n'est jamais appele (sans `google-services.json`, l'enregistrement ferait planter l'application Android).
- Table `appareils_push` (jeton unique, rattache a un compte ; un jeton repris par un autre compte lui change de proprietaire). Jeton supprime seulement si la reponse FCM contient `UNREGISTERED` ; tout autre refus, dont un 404 (ex. `FCM_PROJECT_ID` errone), est une erreur sans suppression.
- Retrait du jeton : `POST /users/me/appareils/retrait` (corps `{"jeton"}`, jamais dans l'URL pour eviter les logs d'acces), a chaque deconnexion y compris sur session expiree. Best effort : erreurs ignorees. Si l'API refuse faute de session (401), le jeton reste rattache a l'ancien compte jusqu'a la prochaine connexion sur ce telephone, qui le reattribue (upsert).
- Permission demandee apres la premiere visite enregistree, jamais au demarrage a froid ; refus non reitere.

## Donnees envoyees

Minimales : un titre et un corps generiques (« 2 ruches a surveiller »), et `donnees.ruche_id` (identifiant opaque) pour le lien profond `#ruche=<uuid>`. Ni nom de rucher, ni observation, ni donnee de sante des colonies dans le corps : Google et Apple voient transiter le message. Le jeton n'est jamais journalise en entier ni expose par l'export.

## Risques acceptes et contraintes

- La reattribution d'un jeton connu detourne les pushs de l'ancien compte vers le nouveau (telephones partages). Accepte : le jeton est un secret a forte entropie, jamais expose (ni export, ni URL, ni logs complets).
- `urlopen` est bloquant : `envoyer_push` doit etre appele hors de la boucle async (tache de fond `app.notifications` ou threadpool), jamais depuis une route `async def`.

## Alternatives ecartees

- APNs direct : deuxieme integration, cles et format de jeton distincts, aucun gain.
- SDK `firebase-admin` : dependance lourde pour un seul appel REST.
- Web push : hors perimetre (application Capacitor).

## Consequences

- Nouvelle dependance Python : `cryptography` (necessaire a RS256).
- Google (FCM) et Apple (APNs) deviennent sous-traitants pour la livraison : ligne au registre RGPD.
- L'envoi reel est branche par la tache `app.notifications` (N1) via `envoyer_push(db, user_id, titre, corps, donnees)`.

## Activer le push (etapes pour le concepteur)

1. Creer un projet Firebase (console.firebase.google.com) ; noter l'identifiant du projet.
2. Ajouter une application Android `fr.beevarium.app` ; telecharger `google-services.json` dans `mobile/android/app/` (ignore par Git : ne pas le versionner si le projet est prive de cle ; il ne contient pas de secret serveur).
3. Apres ouverture du compte Apple Developer : application iOS dans Firebase, cle APNs `.p8` deposee dans Firebase (Parametres du projet > Cloud Messaging), `GoogleService-Info.plist` dans le projet iOS, capacites Push Notifications et Background Modes.
4. Firebase > Parametres > Comptes de service : generer une cle privee JSON. La copier sur le VPS hors depot (ex. `/home/beevarium/secrets/fcm.json`, mode 600).
5. Dans `.env.target` : `FCM_CREDENTIALS_FILE=/home/beevarium/secrets/fcm.json` et `FCM_PROJECT_ID=<id du projet>` ; le fichier doit etre monte dans le conteneur API a ce meme chemin (volume a ajouter a `docker-compose.target.yml`), puis redeployer.
6. Dans `config.json` du client mobile : `"push": true`, puis `cd mobile && npm ci && npm run sync` et reconstruire l'application.
7. Verifier : se connecter sur un telephone, enregistrer une visite, accepter la permission ; la table `appareils_push` contient le jeton ; envoyer un test avec `envoyer_push`.
