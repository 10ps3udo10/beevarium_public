# Capacitor Android (etapes 1 et 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** un build Android de debogage de Beevarium, client embarque, qui se connecte a une API et fonctionne dans l'emulateur ; le web reste identique.

**Architecture:** `mobile/` contient le projet Capacitor (Android seulement pour l'instant ; iOS plus tard par un build dans le cloud, le Mac Intel ne peut pas installer Xcode). `scripts/linux/build_mobile_web.sh` copie le client vanilla dans `mobile/www/` et y ecrit la configuration mobile. Le client detecte Capacitor a l'execution (`window.Capacitor?.isNativePlatform?.()`) et utilise les plugins par `window.Capacitor.Plugins`, sans bundler.

**Tech Stack:** Capacitor 8.6.2 (`@capacitor/core`, `cli`, `android`), plugins `@capacitor/preferences` 8.0.1, `filesystem` 8.1.5, `share` 8.0.3, `app` 8.1.2, `status-bar` 8.0.4, `splash-screen` 8.0.2 ; `typescript` pour `capacitor.config.ts` ; JDK fourni par Android Studio (`/Applications/Android Studio.app/Contents/jbr/Contents/Home`) ; SDK `~/Library/Android/sdk`, emulateur `Medium_Phone_API_37.0`.

**Spec:** `docs/superpowers/specs/2026-11-24-application-mobile-v1-design.md`.

## Global Constraints

- Versions npm exactes (`--save-exact`), `package-lock.json` versionne ; `node_modules/`, `mobile/www/`, sorties Gradle, `local.properties` et keystores ignores par Git.
- Identifiant `fr.beevarium.app`, nom `Beevarium`.
- Adresse de l'API du build : variable `BEEVARIUM_MOBILE_API`, defaut `https://app.beevarium.fr` ; en developpement `http://10.0.2.2:8000` (API locale vue depuis l'emulateur). `allowMixedContent` seulement si l'adresse est en `http:`.
- Mobile : jeton Bearer (`access_token` des reponses de connexion et d'inscription) garde par `Preferences` (cle `bee.token`) ; le web garde le cookie et n'en est pas modifie.
- `demo-access.json` exclu du build mobile ; CSP en balise `meta` dans le build mobile, `connect-src` limite a l'API.
- Aucun prix, bouton ou lien d'achat (deja le cas dans le client : verifie par `grep`).

## Review Focus

- Web inchange : `window.Capacitor` absent, tous les chemins natifs inertes (suite e2e complete).
- Deconnexion sur mobile : jeton efface de `Preferences` (sinon session ressuscitee au lancement suivant).
- Jeton expire ou revoque sur mobile : `/auth/me` en 401 -> ecran de connexion, jeton efface.
- Telechargement (export du compte, modele CSV) sur mobile : feuille de partage, pas de lien mort.
- Bouton retour Android : ferme le dialogue ouvert avant de quitter.

---

### Task 1: client compatible Capacitor (testable sur le web)

**Files:**
- Create: `backend/app/static/app/js/natif.js`
- Modify: `js/api.js` (`applyApiBaseUrl`), `js/auth.js` (succes de connexion, inscription, deconnexion), `app.js` (demarrage : jeton natif avant `/auth/me`, bouton retour), `js/auth.js:50` et `js/creation.js:270` (telechargements), `styles.css` (zones sures)

**Interfaces:**
- Produces: `estNatif(): boolean`, `lireJetonNatif(): Promise<string>`, `garderJetonNatif(token: string): Promise<void>`, `effacerJetonNatif(): Promise<void>`, `telecharger(nom: string, blob: Blob): Promise<void>`, `ecouterRetourAndroid(fermer: () => boolean): void`.

- [ ] Implementer `natif.js` ; sur le web chaque fonction est inerte ou garde le comportement actuel (`telecharger` = lien `download`).
- [ ] Brancher : `applyApiBaseUrl` prend le profil de `config.json` si `estNatif()` ; demarrage : `state.token = await lireJetonNatif()` si natif et pas d'effacement de `bee.token` dans ce cas ; connexion et inscription : `garderJetonNatif(data.access_token)` et `state.token` si natif ; deconnexion : `effacerJetonNatif()`.
- [ ] `padding` en `env(safe-area-inset-*)` sur l'en-tete et le bas de page (sans effet sans `viewport-fit=cover`).
- [ ] `bash scripts/linux/check_client_assets.sh` vert ; suite e2e complete verte (web inchange).

### Task 2: projet Capacitor et build Android

**Files:**
- Create: `mobile/package.json`, `mobile/package-lock.json`, `mobile/capacitor.config.ts`, `mobile/.gitignore`, `mobile/android/` (genere par `npx cap add android`), `scripts/linux/build_mobile_web.sh`, `mobile/README.md`
- Modify: `.env.example` (`CORS_ALLOWED_ORIGINS` + `https://localhost`), `.gitignore` si besoin

- [ ] `build_mobile_web.sh [api_url]` : copie `backend/app/static/app/` vers `mobile/www/`, supprime `demo-access.json`, ecrit `config.json` (`defaultProfile: "mobile"`, profil `mobile` = API), ajoute `viewport-fit=cover` et une balise CSP (meta) dans chaque page HTML.
- [ ] `npx cap add android` puis `npx cap sync android` ; `./gradlew assembleDebug` -> `app-debug.apk`.
- [ ] Emulateur : installer l'APK, lancer, se connecter avec un compte local cree par l'API ; capture d'ecran du tableau de bord ; `adb logcat` sans erreur JavaScript.
- [ ] Documentation : `mobile/README.md` (commandes), `docs/03-architecture.md`, `suivi-projet.md`, ADR `0019` (Capacitor client embarque).
