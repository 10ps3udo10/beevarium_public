# Lecture hors ligne (etape 0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** sans reseau, le client affiche la derniere copie des donnees deja lues (ruchers, ruches, visites, references...) au lieu d'une erreur.

**Architecture:** un module `js/lecture-cache.js` garde chaque reponse `GET` reussie dans une base IndexedDB dediee (`beevarium-lecture`) ; `api()` la sert quand `fetch` echoue ou que le navigateur est hors ligne ; le cache est vide a la connexion et a la deconnexion. Les ecritures et la file de visites ne changent pas.

**Tech Stack:** JavaScript vanilla en modules ES, IndexedDB, Playwright 1.55.

**Spec:** `docs/superpowers/specs/2026-11-24-application-mobile-v1-design.md`, section « Lecture hors ligne ».

## Global Constraints

- Base separee `beevarium-lecture` : ne jamais toucher la version ni les stores de `beevarium-offline` (file des visites).
- Seules les reponses `GET` 2xx sont gardees ; une erreur HTTP n'est jamais remplacee par une copie.
- Chemins exclus : `/auth/*` sauf `/auth/me`, `/users/me/export`, `/users/me/mfa/*`, `/admin/*`.
- Bandeau : texte `Hors ligne - donnees du JJ/MM a HH:MM` dans `#sync-status` (heure locale de la plus ancienne copie servie).
- Connexion : vide le cache de lecture seulement (la file de visites reste). Deconnexion et suppression du compte : `clearOfflineData()` vide les deux.
- Aucun nouvel id HTML ; aucune dependance.

## Review Focus

- Copie d'un autre compte servie apres changement de compte : vidage a la connexion (test e2e de deconnexion + base vide).
- Erreur 401/404 en ligne masquee par une copie : `api()` ne lit le cache que sur exception reseau (verifie par lecture du diff).
- Hors ligne sans copie : l'erreur reseau d'origine remonte, message actuel (test e2e : ruche jamais ouverte -> pas de plantage).
- IndexedDB indisponible (navigation privee) : toute erreur du cache est avalee, `api()` se comporte comme avant.
- Lenteur : hors ligne, pas de tentatives `fetch` repetees si `navigator.onLine === false`.

---

### Task 1: module de cache et branchement dans `api()`

**Files:**
- Create: `backend/app/static/app/js/lecture-cache.js`
- Modify: `backend/app/static/app/js/api.js` (`api()`), `js/offline.js` (`clearOfflineData`, `updateSyncStatus`), `js/auth.js` (succes de connexion, connexion MFA, inscription), `js/state.js` (`offlineDataSince: null`)
- Test: `tests/e2e/parcours.spec.js`

**Interfaces:**
- Produces: `estLisible(path: string): boolean`, `lireCopie(path): Promise<{payload, savedAt} | null>`, `garderCopie(path, payload): Promise<void>`, `viderCopies(): Promise<void>` ; `state.offlineDataSince: number | null` (ms epoch).

- [ ] **Step 1: tests e2e** dans le `describe("mobile")` existant :
  - `une ruche deja ouverte se relit hors ligne` : `compteAvecRucher`, onglet visites, choisir Bois Joli puis E22 puis R17 ; `context.setOffline(true)` ; choisir E22 ; attendre `#status` = `Visites chargees.` ; `#sync-status` contient `Hors ligne - donnees du` ; aucune `pageerror`.
  - `la deconnexion vide les copies hors ligne` : meme navigation en ligne, deconnexion, puis `indexedDB.open("beevarium-lecture")` -> store `reponses` compte 0 (ou base absente).
- [ ] **Step 2:** `bash scripts/linux/e2e_test.sh http://localhost:8000 -g "hors ligne|copies hors ligne"` -> FAIL sur les 2 nouveaux.
- [ ] **Step 3:** implementer `lecture-cache.js` (store `reponses`, keyPath `path`, valeurs `{path, payload, savedAt}`), puis dans `api()` : `GET` + `estLisible` -> si `navigator.onLine === false` et copie presente, la servir ; sinon `fetch` ; succes 2xx -> `garderCopie` (sans attendre) ; exception reseau -> copie si presente (met `state.offlineDataSince = min(...)`, appelle `updateSyncStatus("offline")`), sinon relancer l'erreur. Retour en ligne reussi -> `state.offlineDataSince = null`.
- [ ] **Step 4:** `updateSyncStatus("offline")` prefixe le texte par `Hors ligne - donnees du JJ/MM a HH:MM` quand `state.offlineDataSince` est defini. `clearOfflineData()` appelle aussi `viderCopies()`. Les trois succes de connexion appellent `viderCopies()`.
- [ ] **Step 5:** `bash scripts/linux/check_client_assets.sh` vert ; tests du step 2 PASS ; suite `parcours.spec.js` complete verte.
- [ ] **Step 6:** documentation : `docs/03-architecture.md` (offline), `suivi-projet.md`, version `1.39.0`.
