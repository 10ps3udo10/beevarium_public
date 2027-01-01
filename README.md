# Beevarium

Application de gestion de ruchers pour apiculteurs amateurs et
professionnels : ruchers, ruches, reines, visites, recoltes, materiel d'atelier
et statistiques. Pensee pour le terrain : utilisable au telephone, saisie des
visites hors ligne avec synchronisation au retour du reseau.

**Beta ouverte : https://beta.beevarium.fr** (inscription libre)

- **Gratuit** : jusqu'a 2 ruchers et 40 ruches actives, registre d'elevage compris.
- **Premium** : ruchers et ruches illimites, import de tableur, saisie vocale des visites
  (en preparation).

## Fonctionnalites

- **Cheptel** : ruchers (biotope, statut, coordonnees), ruches par format
  (Dadant, ruchette...), transhumance, Atelier pour les ruches stockees.
- **Reines** : historique, remplacement, age, alerte au-dela de 2 ans.
- **Visites** : observations, cadres et couvain, hausses, tags metier
  (`a nourrir`, `orpheline`...), saisie hors ligne, transvasement d'une colonie
  vers un nouveau contenant.
- **Materiel** : stock par type et format, ruche montee depuis le stock ou
  achetee, demontage qui remet les elements en stock.
- **Suivi** : tableau de bord, ruches a surveiller detectees automatiquement,
  statistiques par saison, par rucher et fiche detaillee par ruche, points a
  surveiller notes par ruche.
- **Registre et stocks** : registre d'elevage en Excel ou PDF, consommables,
  journal d'entretien du materiel.

## Architecture

| Couche | Choix |
|---|---|
| API | Python 3.12, FastAPI, SQLAlchemy, Pydantic |
| Donnees | PostgreSQL 16, migrations SQL versionnees |
| Client | HTML, CSS et JavaScript sans framework, servi par l'API sous `/app` ; file hors ligne IndexedDB |
| Exploitation | Docker Compose, Caddy, sauvegardes chiffrees hors site, supervision |
| Qualite | pytest (integration HTTP et isolation des comptes), Playwright (parcours desktop et mobile), simulation d'usage |

Details : [docs/03-architecture.md](docs/03-architecture.md).

## Demarrage local

Prerequis : Docker.

```bash
cp .env.example .env
docker compose --env-file .env up -d --build
bash scripts/linux/wait_for_api.sh --api-base-url http://localhost:8000
```

- Application : http://localhost:8000/app
- Sante : http://localhost:8000/health

Compte de demonstration avec donnees :

```bash
bash scripts/linux/bootstrap_demo_data.sh --premium --output-json-path artifacts/demo-access.json
```

Le script copie les identifiants dans le conteneur API (jamais dans l'image) : le relancer
apres un rebuild de l'API. Puis, sur la page de connexion, `Utiliser un acces de demonstration`
et `Se connecter`. Pour un
cheptel professionnel realiste (plusieurs ruchers, ~200 ruches) :
`python3 scripts/seed_realistic_data.py --api-base-url http://localhost:8000 --amateurs 0 --pluriactifs 0 --pros 1 --sortie-json artifacts/pro.json` (identifiants dans le fichier JSON).

## Verifier

```bash
# Gate rapide : assets client, smoke API, integration, parcours critiques
bash scripts/linux/gate_fast.sh --api-base-url http://localhost:8000

# Gate complet avant livraison
bash scripts/linux/gate_fast.sh --full-integration --api-base-url http://localhost:8000

# Simulation d'une journee d'apiculteur professionnel (desktop et mobile)
bash scripts/linux/simulation_apiculteur.sh http://localhost:8000
```

Strategie de test : [docs/05-qualite-et-tests.md](docs/05-qualite-et-tests.md).

## Structure

```
backend/app/        API FastAPI (routers, modeles, schemas) et client web (static/app)
backend/tests/      tests d'integration HTTP
db/                 schema initial, references et migrations
tests/e2e/          parcours Playwright et simulation apiculteur
scripts/linux/      gates, deploiement, sauvegardes, donnees de demonstration
ansible/            orchestration locale
docs/               documentation projet
site/               page d accueil statique de beevarium.fr
```

## Documentation

| Document | Contenu |
|---|---|
| [suivi-projet.md](suivi-projet.md) | Etat du projet, plan d'action, reste a faire |
| [CLAUDE.md](CLAUDE.md) | Regles de travail des agents IA sur le depot |
| [docs/01-vision-produit.md](docs/01-vision-produit.md) | Cadrage produit, cibles, contraintes terrain |
| [docs/02-backlog.md](docs/02-backlog.md) | Backlog par epics |
| [docs/03-architecture.md](docs/03-architecture.md) | Stack, offline, choix techniques |
| [docs/04-ux-ui.md](docs/04-ux-ui.md) | Cahier des charges de l'interface |
| [docs/05-qualite-et-tests.md](docs/05-qualite-et-tests.md) | Gates, tests, simulation |
| [docs/06-exploitation.md](docs/06-exploitation.md) | Deploiement, sauvegardes, supervision, rollback |
| [docs/07-roadmap.md](docs/07-roadmap.md) | Trajectoire beta puis stores |
| [docs/08-reference-api.md](docs/08-reference-api.md) | Reference des endpoints |
| [docs/09-ouverture-beta-testeurs.md](docs/09-ouverture-beta-testeurs.md) | Kit testeurs et support |
| [docs/10-audit-mobile-et-test-terrain.md](docs/10-audit-mobile-et-test-terrain.md) | Protocole de test sur telephone |
| [docs/11-paiements-et-abonnements.md](docs/11-paiements-et-abonnements.md) | Paiement web et stores |
| [docs/12-refonte-visuelle.md](docs/12-refonte-visuelle.md) | Principes visuels |
| [docs/13-registre-rgpd.md](docs/13-registre-rgpd.md) | Registre des traitements, export et suppression du compte |
| [docs/14-audit-securite.md](docs/14-audit-securite.md) | Audit de securite et plan d'actions correctives |
| [docs/15-incidents.md](docs/15-incidents.md) | Processus d'incident, modele et registre des comptes rendus |
| [docs/16-analyse-risques.md](docs/16-analyse-risques.md) | Analyse de risques (EBIOS RM simplifiee, DICT) et politique de securite |
| [docs/17-plan-reprise.md](docs/17-plan-reprise.md) | Plan de reprise d'activite, repetition chronometree |
| [docs/18-engagement-service.md](docs/18-engagement-service.md) | Engagement de service et tableau mensuel de disponibilite |
| [docs/19-budget.md](docs/19-budget.md) | Suivi budgetaire |
| [docs/20-inventaire-actifs.md](docs/20-inventaire-actifs.md) | Inventaire des actifs |
| [docs/21-audit-accessibilite.md](docs/21-audit-accessibilite.md) | Audit d'accessibilite (WCAG 2.1 AA, RGAA) |
| [docs/23-cadrage-version-anglaise.md](docs/23-cadrage-version-anglaise.md) | Version anglaise : architecture, glossaire UK/US, registres hors de France |
| [docs/24-cadrage-notifications.md](docs/24-cadrage-notifications.md) | Notifications : catalogue, reglages, e-mail, notifications locales et push |
| [docs/25-fiches-stores.md](docs/25-fiches-stores.md) | Fiches Google Play et App Store : textes, donnees, permissions, captures, checklist |
| [docs/adr/](docs/adr/README.md) | Decisions d'architecture (ADR) : contexte, alternatives ecartees, consequences |

## Securite

Aucun secret n'est versionne : configuration par fichiers `.env` ignores par Git
(modeles `.env.example` et `.env.target.example`). Mots de passe hashes
PBKDF2-SHA256, sessions par cookie HttpOnly revocables, isolation stricte des
donnees entre comptes, couverte par les tests d'integration.

## Licence

L'application mobile (`mobile/`) et le client web qu'elle embarque (`backend/app/static/app/`)
sont sous [GPL-3.0](mobile/LICENSE), hors elements tiers qui gardent leur licence. Le reste du
depot, dont le serveur, n'est pas sous licence libre : toute reutilisation demande l'accord de l'editeur.
