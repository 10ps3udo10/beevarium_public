# Lot 6 : creation en nombre, modeles et import dans l'interface mobile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Creer des ruches en nombre (nouveau rucher ou rucher existant), utiliser et gerer les modeles de ruche, importer un tableur, depuis l'interface mobile, a parite avec le client complet.

**Architecture:** Client vanilla (`backend/app/static/app/js/mobile/`), briques `ui.js`, `formulaires.js` (`formulairePage`, `champ`, `select`, `confirmer`), `routeur.js`. Aucune route serveur modifiee. Tests Playwright avec `tests/e2e/aides-mobile.js`.

**Spec:** `docs/superpowers/specs/2026-11-28-interface-unique-design.md` (L45 : Premium controle par le serveur, affiche dans le client ; L63 : creation en nombre `/ruchers/creation-rapide`, modeles `/modeles-ruche`, tableur `/import/ruches` ; L81 : lot 6). Reference : client complet `js/creation.js` (`nextNumber`, `buildQuickRows`, `renderQuickPreview`, `openQuickCreate`, `applyTemplate`, `saveTemplate`, `submitQuickCreate`, `renderPremiumLocks`, `openImport`, `downloadTemplate`, `readFileAsBase64`, `analyseImport`, `renderMapping`, `renderImportResult`, `submitImport`), `index.html` (`quick-create-dialog`, `import-dialog`). Serveur : `backend/app/routers/creation_rapide.py`, `backend/app/creation_rapide.py`, `schemas.py` (`CreationRapideRequest` : `rucher` OU `rucher_id`, 1 a 200 ruches ; `ModeleRucheCreate` ; `ImportAnalyseRequest`, `ImportVerificationRequest`).

## Decision de perimetre (2026-11-29)

- IA vocale hors lot : la transcription serveur est un bouchon (`ia_vocale.py`), aucun enregistrement audio n'existe et le client complet n'affiche qu'un avis « en cours de developpement ». Parite = rien a reprendre. Le vrai chantier (fournisseur de transcription, cout, micro natif) est a decider par le concepteur.

## Global Constraints

- Branche `feat/lot6-creation-ia`. Ne pas toucher le serveur. Client complet : seulement si une fonction pure de `js/creation.js` est deplacee dans `js/noyau/` pour etre partagee (comportement identique, imports ajustes, tests web existants verts).
- Creation en nombre gratuite (quota serveur : 2 ruchers en gratuit, message serveur affiche tel quel). Modeles et import Premium : visibles mais verrouilles avec « Fonction Premium » pour un compte gratuit (comme `renderPremiumLocks`) ; un 403 serveur s'affiche tel quel.
- Tout ou rien : la creation en nombre est une seule requete ; apercu de la liste des identifiants avant validation (comme `renderQuickPreview`), identifiants deja utilises signales par le serveur (409) sans perte de saisie.
- Hors reseau : ces ecritures ne passent pas par la file offline (regle CLAUDE.md) ; message « Creation impossible hors reseau », saisie conservee.
- Style v1, pas d'`innerHTML`, cibles 44 px, `confirmer` avant toute suppression.

## Review Focus

- Nouveau rucher avec 0 ruche : comportement actuel inchange (`POST /ruchers`).
- Numerotation : prefixe + numero de depart propose a la suite des identifiants existants (`nextNumber`), apercu exact des identifiants envoyes.
- Compte gratuit : modeles et import verrouilles, creation en nombre possible ; 3e rucher refuse avec le message serveur.
- Import : analyse -> correspondance des colonnes -> verification (erreurs par ligne lisibles) -> import ; fichier invalide ou trop gros : message clair.

---

### Task A : creation en nombre et modeles (nouveau `js/mobile/creation.js`)

**Produces:** `export function ouvrirCreationRuches({ rucherId } = {})` (page `formulairePage`).

1. Formulaire : rucher (nouveau : nom, terrain ; ou existant : nom affiche), nombre de ruches (1 a 200), prefixe et numero de depart (pre-rempli par la logique `nextNumber`), type de ruche (references comme la fiche ruche), format, nombre de cadres et elements (`ElementsRuche` : reprendre les champs du client complet). Apercu des identifiants. `POST /ruchers/creation-rapide` puis ouverture du rucher cree ou mis a jour.
2. Modeles (Premium) : choisir un modele (`GET /modeles-ruche`) pre-remplit type, format, cadres, elements ; « Enregistrer comme modele » (`POST /modeles-ruche`, nom, 409 lisible) ; liste des modeles avec suppression (`DELETE /modeles-ruche/{id}`, `confirmer`).
3. Entrees : ecran Ruchers, a cote de « Nouveau rucher », « Creer des ruches en nombre » ; ecran d'un rucher, action « Ajouter des ruches » (`rucherId`). Le formulaire « Nouveau rucher » simple reste.
4. Tests `tests/e2e/mobile-creation.spec.js` : nouveau rucher + 5 ruches (identifiants de l'apercu = identifiants crees) ; ajout de 3 ruches a un rucher existant avec numerotation a la suite ; compte gratuit : modeles verrouilles, 3e rucher refuse avec message ; compte Premium : enregistrer un modele, l'appliquer, le supprimer ; identifiant deja utilise : message et saisie conservee ; aucune erreur console ; 390 px sans defilement horizontal.

### Task B : import d'un tableur (nouveau `js/mobile/import.js`)

**Produces:** `export function ouvrirImport()`.

1. Entree « Importer un tableur » (Premium, verrouillee sinon) dans l'ecran Ruchers.
2. Telecharger le modele de tableur (reprendre `downloadTemplate` ; dans l'application native, passer par le partage de `js/natif.js` comme l'export Mes donnees).
3. Choisir un fichier `.xlsx`/`.csv` -> base64 -> `POST /import/ruches/analyse` -> correspondance des colonnes (selects pre-remplis par le serveur) -> `POST /import/ruches/verifier` -> apercu (lignes valides, erreurs par ligne) -> `POST /import/ruches` -> resultat (ruches et ruchers crees).
4. Tests `tests/e2e/mobile-import.spec.js` : compte Premium, CSV valide importe (ruches visibles ensuite) ; CSV avec une ligne en erreur : erreur affichee, import bloque ou limite comme le client complet ; compte gratuit : entree verrouillee.

### Task C (orchestrateur)

- [ ] Fusionner A et B (conflit attendu dans `ruchers.js`, `app.js`, `mobile.css`), relire, `check_client_assets.sh`, specs ciblees, gate complet, captures, suivi, PR.
