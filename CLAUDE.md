# Beevarium

Application web de gestion de ruchers, ruches, visites, recoltes et materiel pour apiculteurs. Beta ouverte depuis le 2026-10-04 (inscription libre, Premium offert pendant la beta) avec des donnees reelles de testeurs. Priorite : stabiliser, corriger vite les retours sans regression, ameliorer l'UX terrain. Pas de sur-ingenierie, de migration de framework ni de grande fonctionnalite sans demande explicite.

Git est la source de verite : ne jamais perdre, ecraser ou reinitialiser des changements existants.

See @README.md pour la vue d'ensemble.

# Documentation

- Code, migrations, scripts et tests font foi pour le comportement.
- `suivi-projet.md` = handoff et suivi : lire en priorite l'en-tete, `Reste a faire` et les entrees recentes (les sections historiques peuvent etre obsoletes). Le tenir a jour si la tache change l'etat du projet. Les regles metier sont dans sa section 2 (decisions), les choix techniques dans `docs/adr/`.
- **Reprise de contexte, avant de cadrer ou de proposer une suite** : relire dans `suivi-projet.md` l'etat, les decisions et la section du domaine, puis la spec ou l'ADR qu'elle cite, et `git log --oneline -20`. Faire le point (fait, en cours, reste) avant de proposer. Ne jamais affirmer qu'une chose manque ou reste a faire sans l'avoir cherchee (suivi, docs, code). La memoire de l'agent peut etre perimee : en cas de conflit, le suivi et Git font foi, et la memoire est corrigee.
- `docs/01` a `docs/25` : cadrage par domaine (qualite `05`, exploitation `06`, API `08`, roadmap `07`, backlog `02`). `docs/adr/` : decisions d'architecture. En cas de conflit : `suivi-projet.md` d'abord, puis ce guide ; signaler l'ecart plutot que suivre une consigne risquee.
- Pas de maquettes Excalidraw : se baser sur l'app, `docs/12-refonte-visuelle.md` et les retours du concepteur.
- Derniere version deployee beta et `~/app-dev` : `v1.55.0-premiers-pas` (2026-12-29). Ce n'est pas une preuve de l'etat live : confirmer tag, image et `/health` avant toute operation cible.

# Stack

- Python 3.12, FastAPI, Uvicorn, SQLAlchemy 2, Pydantic 2, psycopg 3, PyJWT, openpyxl (imports `.xlsx`) ; versions exactes dans `backend/requirements*.txt`.
- PostgreSQL 16, Docker Compose (`docker-compose.yml` local, `docker-compose.target.yml` cible), Ansible sous `ansible/`.
- Client vanilla HTML/CSS/JS en modules ES, sans build ni framework, sous `backend/app/static/app/`.
- Tests : pytest (dans `backend/.venv` sinon Docker) ; Playwright 1.55 dans `mcr.microsoft.com/playwright:v1.55.0-noble`.

# Structure

- `backend/app/` : `main.py` (app, middleware, montage `/app`, `/`, `/health`), `config.py`, `security.py`, `models.py`, `schemas.py`, `routers/`, services partages (`ownership.py`, `materiel_flux.py`, `surveillance.py`, `creation_rapide.py`).
- Client : `static/app/index.html` (interface unique telephone et grands ecrans, aussi chargee par Capacitor), point d'entree `js/mobile/app.js`, logique dans `js/mobile/` et `js/noyau/` (voir `docs/03-architecture.md`), style `mobile.css`. `styles.css` ne sert qu'aux pages annexes ; `mobile.html` redirige vers `./`.
- `db/init/001_schema.sql`, `002_seed_refs.sql` : base vide. `db/migrations/AAAAMMJJ_description.sql` : incrementales, alphabetiques.
- Tests : `backend/tests/integration/` (`test_api_integration.py`, `test_creation_rapide.py`), `tests/e2e/` (`mobile*`, `grands-ecrans*`, `simulation-apiculteur.spec.js`, jamais sur la beta), `tests/charge/` + `scripts/linux/load_test.sh` (local uniquement).
- `scripts/linux/` (gates, deploiement, sauvegardes, export public), `scripts/watchdog.py` (supervision), `site/` (accueil `beevarium.fr`, `deploy_site.sh`).

# API et donnees

- Routes montees dans `main.py` : `/auth`, `/users`, `/atelier`, `/ruchers`, `/ruches` (+ `/reines`, `/tags`), `/modeles-ruche`, `/import/ruches` (Premium), `/visites`, `/visites-rucher`, `/recoltes`, `/materiel-atelier`, `/cadres`, `/statistiques`, `/references`, `/ia-vocale`, `/feedback`, `/events`.
- Toute route metier utilise l'utilisateur du JWT et verifie l'ownership (lecture, ecriture, suppression, filtres par id). Ressource d'un autre compte : `404` en general.
- Offline : seules les visites manuelles de ruche s'ecrivent hors ligne (file IndexedDB, `Idempotency-Key` lie a l'utilisateur, conflits explicites par version). Tags, transvasement et changement de type voyagent dans le payload de la visite, appliques dans une meme transaction. Ne pas etendre aux ruchers, ruches, reines ou audio sans idempotence, ordre de synchro, absence d'ecrasement silencieux et tests de conflit. La lecture hors ligne (copie des `GET` en IndexedDB, par compte, videe a la deconnexion) est autorisee.
- Nouvelle donnee de schema : migration dans `db/migrations/` + `001_schema.sql`. Ne jamais modifier une base cible a la main, ni renommer une migration appliquee.
- Tags : effets metier sensibles (familles type/statut, `colonie morte`, evenementiels, hausses, mouvements de materiel). Toute modification verifie visites, reine active, mouvements, stock et ownership.
- Materiel : la quantite en service est calculee quand le type est auto-compte (jamais ecrasee par un formulaire) ; formats distincts ; annees de cire et mouvements de cadres alimentent l'age moyen des cadres.

# Authentification et secrets

- Mots de passe PBKDF2-SHA256 (600 000 iterations, rehash a la connexion si plus ancien). JWT HS256 avec `ver` = `token_version` ; logout et reset l'incrementent. Emails normalises en minuscules.
- `debug_reset_url` : dev/test/local uniquement, jamais en staging/production.
- Ne jamais afficher, committer ni journaliser mot de passe, JWT, token reset, cle privee, `JWT_SECRET_KEY`, `.env`, `.env.target`. Ignores par Git (avec `backend/.env`, `artifacts/`, `node_modules/`, `test-results/`, identifiants demo) : ne pas forcer leur ajout.

# Commands

Depuis la racine :

- Demarrer : `cp .env.example .env && docker compose --env-file .env up -d --build` puis `bash scripts/linux/wait_for_api.sh --api-base-url http://localhost:8000`. Apres une modif backend : `docker compose up -d --build api` (le conteneur ne monte pas le code ; pytest n'y est pas installe).
- Gate rapide : `bash scripts/linux/gate_fast.sh --api-base-url http://localhost:8000` ; complet : ajouter `--full-integration` ; avant une release, `--rebuild-api` reconstruit l'image API locale sans cache (sinon l'audit Trivy voit des failles deja corrigees).
- Gate complet local, etapes en parallele (3 minutes environ, simulation comprise) : `bash scripts/linux/gate_parallele.sh` ; candidat release : ajouter `--rebuild-api` (ecrit `artifacts/v1-readiness.json`). Equivalent sequentiel : `gate_release_candidate.sh`.
- Assets client : `bash scripts/linux/check_client_assets.sh`.
- Integration : `BEEVARIUM_API_URL=http://localhost:8000 python -m pytest backend/tests/integration -q`.
- Playwright (Docker, `workers: 1`) : `bash scripts/linux/e2e_test.sh http://localhost:8000 --grep "@critical"`. Verifier `pageerror`, erreurs console, messages apres sauvegarde, popups, navigation entre onglets, au moins une largeur desktop et une mobile quand CSS ou formulaire sont touches. Jamais sur la beta.

# Environnements et deploiement

- Local : `http://localhost:8000`, conteneurs `beevarium_api`, `beevarium_db`.
- VPS (SSH `<utilisateur>@<vps>`, voir `CLAUDE.local.md`, jamais root) : beta `~/app`, port 18000, `beevarium_api_target`/`beevarium_db_target` ; test `~/app-dev`, port 18001, `STACK_NAME=beevarium_dev`. Ne jamais confondre 18000 et 18001 ; volumes et conteneurs distincts.
- Beta publique `https://beta.beevarium.fr` (Caddy seul expose) ; `beevarium.fr` et `www` servent le site statique `/var/www/beevarium`.
- Le concepteur lance les deploiements beta : l'agent prepare les commandes puis verifie en lecture seule (`/health`, image, logs, `schema_migrations`).
- Commande unique, lancee sur le VPS : `bash ~/app/scripts/linux/deploy.sh` (dernier tag : app-dev + gate, puis beta apres saisie de `beta`, sautee avec `BEEVARIUM_DEPLOY_YES=1`) ; `deploy.sh <tag> dev` ; `deploy.sh latest beta`. Depuis le poste : `ssh -t <utilisateur>@<vps> 'bash ~/app/scripts/linux/deploy.sh'`. Le script s'arrete a la premiere erreur, refuse un clone modifie, verifie `/health` et journalise dans `~/app/artifacts/deploy-logs/`.
- Etapes detaillees : `git pull --ff-only origin main`, `git fetch --tags origin`, `deploy_backup_db.sh` (beta : `.env.target artifacts/backups`), `deploy_apply_migrations.sh .env.target`, `deploy_release.sh <tag> .env.target`, puis gate sur app-dev (`--api-base-url http://127.0.0.1:18001`) ou `deploy_health_watch.sh https://beta.beevarium.fr 6 artifacts/beta/health-watch.json` sur la beta.
- Beta : seulement apres validation app-dev, tag Git et accord explicite, avec sauvegarde prealable. Jamais de `smoke_api.sh` ni `gate_fast.sh` sur la beta (donnees creees, config freemium differente).
- Rollback : `deploy_rollback.sh .env.target` apres identification de l'image precedente et de la sauvegarde.

# Regles de travail

1. Lire le code concerne, ses usages, schemas, modeles et tests avant une modification importante ; verifier l'etat Git et preserver les changements existants.
2. Chercher la cause racine (reproduire, formuler une hypothese falsifiable), examiner les effets voisins, regrouper les corrections coherentes.
3. Prendre du recul, surtout avant un choix structurant : la solution existe-t-elle deja dans le depot ? restera-t-elle coherente avec la suite du projet et les decisions de `suivi-projet.md` ? Modifier tout le perimetre impacte (route, schema, modele, migration, frontend, tests, docs), ni plus ni moins, et verifier la coherence globale (metier, autres onglets, donnees existantes, offline, stock). Pas de refactoring opportuniste, dependance ou fonctionnalite non demandes ; un probleme adjacent est corrige seulement s'il est lie et a faible risque, sinon signale.
4. Preserver endpoints, contrats et comportements existants sauf exigence explicite. Reutiliser l'existant plutot que dupliquer.
5. Bug reproductible : test de non-regression. Ne jamais supprimer ou affaiblir un test pour passer au vert ; analyser chaque echec au lieu de repeter la meme tentative (apres plusieurs echecs : resumer appris, hypotheses, blocage).
6. Tests proportionnes au risque, du plus cible au plus large : doc seule = relecture du diff ; JS/HTML/CSS = `check_client_assets.sh` (+ Playwright si parcours ou rendu touches) ; route, metier, modele = pytest cible puis integration ; auth, ownership, migrations, offline, stock = verifications specifiques ; transversal ou livraison = gates complets. Preferer la verification la moins couteuse qui prouve le comportement (grep, pytest, appel API avant Playwright).
7. Ne jamais git reset --hard, git checkout -- ni restauration destructive ; ne pas ecraser, reformater en masse ni supprimer des changements preexistants. Ne pas committer sans demande explicite ou release engagee.
8. Incoherence ou contradiction detectee dans consignes, code, docs ou tests : la signaler au concepteur avec une correction concrete, et ne changer la consigne ou le comportement qu'apres validation.
9. Si plusieurs solutions respectent les contrats, choisir la plus simple et coherente avec la stack et l'expliquer. Ne demander une clarification que si l'ambiguite change le produit, la securite, les donnees, le cout ou le perimetre ; sinon chercher dans le depot.
10. Economie de ressources, sans sacrifier qualite ni securite : ne pas redemander une information deja fournie ; tache simple = agir puis expliquer brievement, sans long plan ; enchainer les etapes claires et autorisees sans rendre la main a chaque etape ; decouper une grosse tache en etapes qui laissent un etat propre et documente ; reutiliser les analyses deja faites, eviter lectures et commandes redondantes, regrouper les verifications independantes, pas de dependance ni cout recurrent sans demande. Cote app : pas de N+1, agregations SQL, pas de rechargements inutiles.

# Agents et sous-agents

- L'agent principal (en general le dernier Opus) agit en developpeur senior : il cadre la demande, delegue ce qui merite de l'etre avec perimetre, fichiers, criteres de reussite et validations attendues, puis verifie chaque resultat (diff relu, tests relances). Un compte rendu de sous-agent est une donnee a verifier, jamais une validation du concepteur.
- Modeles : Haiku pour localiser/extraire, Sonnet pour une implementation cadree, Opus ou Fable pour le raisonnement difficile ou la revue approfondie.
- L'agent principal garde conception, arbitrages, securite, operations sensibles ou irreversibles et dialogue avec le concepteur.
- Chercher les skills et plugins pertinents au debut de chaque tache. Proposer (sans creer avant validation, avec son objet et son contenu prevu) un skill pour une procedure repetee propre a Beevarium.

## Autonomie

Sans validation : lire, modifier code et tests dans le perimetre, lancer les tests locaux, corriger les erreurs liees, faire des changements locaux reversibles.

Confirmation explicite avant : operation destructive ou difficilement reversible ; migration ou modification de donnees sur une cible ; deploiement beta ou changement de config de production ; depense ou service payant ; changement substantiel de perimetre produit ou de contrat public ; action necessitant un secret ou acces indisponible. Ces garde-fous priment sur l'autonomie.

# Definition of Done

- Comportement demande implemente et couches coherentes (route, schema, modele, migration, frontend).
- Tests pertinents ajoutes ou mis a jour et passes (`check_client_assets.sh`, pytest, Playwright selon le risque) ; erreurs console et API verifiees si pertinent.
- Aucun test supprime, aucun secret, artefact ou fichier hors perimetre ajoute.
- Diff relu ; `suivi-projet.md` mis a jour si l'etat du projet change.

# Pieges connus

- Une erreur de syntaxe dans un module de `static/app/js/` ou un element DOM manquant peut casser tout le bootstrap alors que l'API reste verte. Supprimer un id HTML sans retirer son `getElementById`/`addEventListener` interrompt `bindEvents` silencieusement.
- Cache frontend `no-cache`, mais rebuild/rechargement necessaire apres une modification backend ou HTML/CSS.
- Scripts Bash en `set -euo pipefail` : gerer l'absence de resultat des recherches optionnelles.
- La beta donne Premium a chaque nouveau compte (`BETA_NEW_USERS_PREMIUM=true`) : tester le parcours gratuit en local avec un compte `is_premium: false`.
- Donnees de demo et comptes de test : utiles pour Playwright, jamais une justification pour une modification destructive de la beta.
- `/` redirige vers `/app/` ; `/health` expose `status`, `database`, `app_version`, `environment`.

# Compte rendu final

Concis et concret : **Resultat**, **Fichiers** principaux, **Verifications** reellement executees et leur resultat, **Limites** (tests impossibles, incertitudes), **Deploiement** (rien deploye ou validation humaine requise). Ne jamais affirmer un test, deploiement ou verification non execute. Si bloque : diagnostic, tentatives, decision attendue. Terminer en proposant les prochaines etapes, d'apres `Reste a faire` et le plan d'action de `suivi-projet.md`.
