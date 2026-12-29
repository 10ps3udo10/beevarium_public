# ADR 0022 : Notifications par timer systemd (e-mail et push)

- Date : 2026-12-23
- Statut : Propose (cadrage `docs/24-cadrage-notifications.md`, decisions du concepteur du 2026-12-23)

## Contexte

Beevarium n'envoyait qu'un e-mail applicatif (reinitialisation du mot de passe). Les rappels utiles a
l'apiculteur (declaration annuelle des ruches, cellules royales a J+7, resume des ruches a surveiller, fin de
traitement varroa) demandent une tache planifiee quotidienne. L'API tourne en un conteneur FastAPI, sans
planificateur ; le VPS execute deja les sauvegardes, la supervision et le scan d'images avec des timers systemd
utilisateur.

## Decision

- Tache `python -m app.notifications` (commande unique, option `--date` pour les tests, `--a-blanc`), lancee
  chaque jour a 06h00 Europe/Paris par `beevarium-notifications.timer`, via `docker exec` dans le conteneur API
  de la cible (`scripts/linux/run_notifications.sh`).
- Idempotence : table `notifications_envoyees`, unicite (compte, type, cle, canal) ; la cle porte le fait
  declencheur (`declaration-2026-09-01`, `cellules-<visite>`, `traitement-<id>`, `resume-2026-W02`).
- app-dev execute la meme tache en `--a-blanc` (journal sans envoi) ; la beta et la production envoient.
- Desabonnement en un clic : jeton HMAC signe avec la cle serveur (compte + type), `List-Unsubscribe` et
  `List-Unsubscribe-Post` (RFC 8058).

- Pendant la beta, aucun e-mail n'est envoye : `NOTIFICATIONS_EMAIL_ACTIF=false` (defaut) coupe le canal e-mail (ni envoi, ni ligne `email` au journal) ; le push (`canal='push'`, meme cle, journalise seulement si au moins un appareil a recu) passe par la meme tache, sauf les cellules royales (notification locale du telephone).
- Tous les types sont desactives par defaut (decision du 2026-12-23) : un compte sans reglage (`users.notifications = '{}'`) ne recoit rien tant qu'il n'a pas active un type dans Mon compte.

## Alternatives ecartees

- Planificateur dans l'API (thread ou APScheduler) : deux instances ou un redemarrage dupliquent ou perdent un
  passage, charge dans le processus web, rien de plus fiable que le journal d'envoi deja necessaire.
- File de taches (Celery, Redis) : un service de plus a exploiter pour quelques e-mails par jour.
- Cron : non installe sur le VPS ; les timers utilisateur sont deja le mecanisme du projet.

## Consequences

- Un passage manque (VPS eteint) est rattrape par `Persistent=true` ; les fenetres de la tache (cellules
  7 a 9 jours, fin de traitement 3 jours) absorbent un retard court, la declaration reste aux jalons exacts.
- Le journal permet de relancer la tache sans doublon ; un e-mail non remis (SMTP en erreur) n'est pas journalise
  et sera retente au passage suivant tant que sa fenetre court.
- Les notifications locales du telephone (N2) et le push serveur (N3) viendront en plus, sans changer ce socle.
