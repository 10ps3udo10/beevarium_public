# Cadrage : notifications

Statut : decisions du concepteur du 2026-12-23 (section 8).
Origine : idee du concepteur du 2026-12-23 (Epic O), priorite A24 (au plus tot).
Question posee : quelles notifications sont envoyees, et comment l'apiculteur les gere facilement ?

## 1. Existant (inventaire du 2026-12-23)

- E-mail : `emailer.py` (SMTP OVH) ; seul e-mail applicatif : reinitialisation du mot de passe.
  Aucun journal d'envoi.
- Taches planifiees : timers systemd utilisateur sur le VPS (`scripts/systemd/`, Ansible) pour la
  supervision, les sauvegardes et le scan d'images ; aucune tache metier.
- « Ruches a surveiller » (`surveillance.py`, calcule a la demande) : pas de visite depuis 21 jours
  (avril-septembre) ou 60 jours, reine de 2 ans ou plus, note faible, pas de ponte, reine non vue,
  couvain faible, tag orpheline, controle des cellules royales a J+7 (v1.47.0). Affiche sur l'Accueil.
- Preferences utilisateur : seulement `tag_favorites` (JSON). Pas de champ langue.
- App native : aucun plugin de notification, pas de Firebase ; pas de service worker ni Web Push.

## 2. Reglementation utile

Declaration annuelle des ruches (France) : obligatoire des la premiere colonie, chaque annee entre
le 1er septembre et le 31 decembre, sur MesDemarches (mesdemarches.agriculture.gouv.fr) ; une
declaration oubliee ne se rattrape pas apres le 31 decembre ; contravention de 4e classe
(agriculture.gouv.fr, service-public.gouv.fr). Le recepisse est deja demande dans le registre
d'elevage (`registre_elevage.py`).

## 3. Catalogue propose (v1)

| Notification | Declencheur | Frequence | Defaut |
|---|---|---|---|
| Declaration annuelle des ruches | 1er septembre (ouverture), rappel le 1er decembre et le 20 decembre si pas « J'ai declare » | 1 a 3 par an | desactive par defaut |
| Controle des cellules royales | J+7 apres une visite signalant des cellules, sans visite depuis | evenement | desactive par defaut |
| Resume « ruches a surveiller » | au moins une ruche avec un motif (dont « pas de visite depuis X jours ») | hebdomadaire (lundi) par defaut, reglable : jour, ou quotidien si nouveau motif | desactive par defaut |
| Fin de traitement varroa | date de fin prevue d'un traitement en cours (duree du produit, onglet Traitements) : retirer les lanieres | evenement | desactive par defaut |

Regles communes : pas d'e-mail vide ; une notification n'est jamais envoyee deux fois pour la
meme cle (journal) ; aucun envoi pour un compte inactif, supprime ou sans ruche en rucher.

Plus tard (V2, selon retours) : retrait des hausses avant traitement, nourrissement d'automne, reine a remplacer,
recolte a enregistrer.

## 4. Gestion par l'apiculteur

- Mon compte > Notifications : un interrupteur par notification ; seuil « pas de visite depuis X
  jours » (defaut 21 jours en saison, 60 hors saison) ; jour du resume (lundi par defaut).
  Le seuil choisi s'applique aussi aux « ruches a surveiller » de l'Accueil (une seule notion).
- Bouton « J'ai declare mes ruches » (Accueil pendant la campagne et e-mail) : arrete les rappels
  de l'annee.
- Chaque e-mail porte un lien de desabonnement en un clic (jeton signe, sans connexion) qui
  desactive ce type, et l'en-tete `List-Unsubscribe` (RFC 8058).

## 5. Canaux et livraisons

- **N1, e-mail (avant le lancement)** :
  - Migration : `users.notifications` (JSON des preferences, valeurs par defaut) et table
    `notifications_envoyees` (utilisateur, type, cle, canal, date ; unicite utilisateur + type +
    cle : idempotence et trace).
  - Tache `python -m app.notifications` (reutilise `surveillance.py`, agregations SQL, pas de N+1),
    lancee chaque jour a 06:00 Europe/Paris par un timer systemd utilisateur
    (`beevarium-notifications.timer`, meme mecanisme que les sauvegardes), sur la beta et la
    production seulement (app-dev : mode « a blanc » qui journalise sans envoyer).
  - Gabarits texte + HTML dans la langue de l'utilisateur (champ `users.langue`, ajoute par la meme
    migration : prepare la L3 de la version anglaise).
  - Mon compte > Notifications, carte « Declaration des ruches » sur l'Accueil en septembre-decembre.
  - RGPD : ligne « e-mails de service » au registre (`docs/13`, interet legitime, opposition en un
    clic) ; export et suppression du compte incluent les preferences et le journal.
  - ADR : choix du timer systemd plutot qu'un planificateur dans l'API.
- **N2, notifications locales sur le telephone (avec la premiere version stores)** : plugin
  Capacitor `local-notifications` ; rappel J+7 des cellules programme sur le telephone au moment
  de la visite (fonctionne hors ligne, sans Firebase) ; rappels de la campagne de declaration.
- **N3, push serveur (apres les comptes stores)** : Firebase Cloud Messaging et APNs, jetons
  d'appareil, meme catalogue que l'e-mail, choix du canal par notification.

## 6. Risques

- Testeurs beta : les premiers e-mails partiraient vers des adresses reelles ; message prealable
  aux testeurs et premier envoi le lundi suivant la livraison.
- Delivrabilite : SPF/DKIM/DMARC deja en place ; volume faible ; suivre les rebonds.
- Faux rappels : un seuil mal regle fatigue l'utilisateur ; resume hebdomadaire plutot qu'un
  e-mail par ruche.

## 7. Tests

Tache executee avec une date fixe (parametre `--date`) : chaque notification envoyee une seule
fois, rien pour un autre compte, rien si desactivee ou desabonnee, pas d'e-mail vide ; SMTP de test
(capture) en local ; e2e du reglage dans Mon compte et du bouton « J'ai declare ».

## 8. Decisions (2026-12-23)

1. Catalogue v1 : declaration annuelle, controle des cellules royales a J+7, resume « ruches a
   surveiller », fin de traitement varroa.
2. Desactivees par defaut pour tous les utilisateurs ; chacun les active dans Mon compte ; desabonnement en un clic et reglages dans Mon compte (e-mails de service).
3. Resume hebdomadaire par defaut, personnalisable (jour de la semaine, ou quotidien seulement
   s'il y a un nouveau motif).
4. Notifications locales sur le telephone (N2) a la premiere version stores, avant le push serveur.
5. 2026-12-23 : pas d'e-mail de notification pendant la beta (NOTIFICATIONS_EMAIL_ACTIF=false), push dans l'app d'abord.
6. 2026-12-23 : notifications desactivees par defaut, activation par l'utilisateur dans Mon compte (remplace « actives par defaut »). Les comptes existants (`users.notifications = '{}'`) heritent du nouveau defaut sans migration. La permission systeme push n'est demandee que si au moins un type est actif.
