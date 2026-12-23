# Lot 0 : stabiliser l'interface mobile v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corriger les trois defauts de la v1 mobile (mot de passe oublie, choix de la ruche en tournee, ecran vide si l'API est injoignable), consigner la decision D7, puis fusionner la PR #10.

**Architecture:** Client vanilla en modules ES sous `backend/app/static/app/js/mobile/`, moteur partage `js/noyau/`. Aucune route API ne change. Tests Playwright dans `tests/e2e/mobile.spec.js` (viewport 390x844, `isMobile`, `hasTouch`).

**Tech Stack:** JavaScript ES modules sans build, FastAPI (inchange), Playwright 1.55.0 dans Docker.

**Spec:** `docs/superpowers/specs/2026-11-28-interface-unique-design.md` (sections 6 lot 0, 10 et 11).

## Global Constraints

- Branche `feat/ui-mobile` (PR #10) ; ne pas toucher `index.html` ni les modules du client complet.
- Aucune ruche preselectionnee, meme quand le rucher n'en compte qu'une ; pas de visite sans ruche choisie (spec section 11).
- Texte serveur du mot de passe oublie affiche tel quel : « Si un compte existe pour cette adresse, un e-mail de reinitialisation vient d etre envoye. » (`backend/app/routers/auth.py:156-158`).
- Message de demarrage sans API : « Connexion impossible pour le moment. Reessayez. » (`js/mobile/app.js:88`), complete d'un bouton « Reessayer ».
- Style v1 : briques `el`, `ouvrirPanneau`, `notice` de `js/mobile/ui.js`, jamais `innerHTML` ; cibles 44 px (56 px pour les choix de visite).
- Tests : `bash scripts/linux/check_client_assets.sh` apres chaque tache ; `bash scripts/linux/e2e_test.sh http://localhost:8000 tests/e2e/mobile.spec.js` pour les tests mobiles ; jamais contre la beta.
- Ne supprimer aucun test : les tests de tournee existants sont adaptes au nouveau choix explicite.

## Review Focus

- Rucher dont toutes les ruches sont deja visitees dans la tournee : la liste les montre toutes marquees « faite », aucune ouverture automatique, pas d'erreur.
- Rucher sans ruche visitable (toutes a l'atelier ou mortes) : message clair dans le panneau, pas de panneau vide ni d'exception.
- Mot de passe oublie avec une adresse mal formee (422) ou sans reseau : message lisible dans le formulaire, pas d'erreur console non geree.
- Demarrage sans API avec un jeton deja enregistre (application) : message et bouton « Reessayer », pas d'ecran vide ni de retour a la connexion.
- « Reessayer » quand l'API revient : l'application demarre normalement (Accueil ou connexion), sans doublon d'ecouteurs sur les onglets.

---

### Task 1: Mot de passe oublie dans l'ecran de connexion mobile

**Files:**
- Modify: `backend/app/static/app/js/mobile/connexion.js:72` (le lien vers `./reset-password.html`)
- Test: `tests/e2e/mobile.spec.js`

**Interfaces:**
- Consumes: `requete(path, options)` de `js/noyau/http.js` (meme forme d'appel que `auth.js:188` du client complet : `{ method: "POST", body: { email } }`) ; `ouvrirPanneau` et `el` de `js/mobile/ui.js`.
- Produces: `function ouvrirOubli(emailSaisi: string): void` dans `connexion.js`, non exportee.

- [ ] **Step 1: Ecrire les tests qui echouent** dans `mobile.spec.js` :
  - `connexion : mot de passe oublie envoie la demande` : `page.goto(BASE + "/app/mobile.html")`, clic sur le bouton « Mot de passe oublie », le champ e-mail du panneau est pre-rempli avec la saisie de `#m-email` ; remplir `inconnu-<emailUnique>`, valider ; attendre le texte `Si un compte existe pour cette adresse` ; aucune navigation hors de `mobile.html` ; `collecterErreurs` vide.
  - `connexion : mot de passe oublie refuse une adresse vide ou invalide` : valider vide, attendre « Indiquez votre adresse e-mail. » ; saisir `pas-un-email`, valider, attendre un message d'erreur visible dans le panneau (texte non vide), aucune erreur `pageerror`.
- [ ] **Step 2: Lancer les tests, constater l'echec** : `bash scripts/linux/e2e_test.sh http://localhost:8000 tests/e2e/mobile.spec.js -g "mot de passe oublie"`. Attendu : FAIL (le lien ouvre `reset-password.html`).
- [ ] **Step 3: Implementer** : remplacer le lien par un bouton `type="button"` de classe `m-lien` qui appelle `ouvrirOubli(valeur de #m-email)`. Le panneau contient un champ e-mail (`autocomplete="email"`, `inputmode="email"`), un bouton « Envoyer le lien », une zone de message (`role="status"`). Envoi : `requete("/auth/forgot-password", { method: "POST", body: { email } })` ; succes = afficher `resultat.message` ; erreur = `erreur.message` ou « Envoi impossible pour le moment. Reessayez. » si l'erreur n'a pas de `status` (reseau). Bouton desactive pendant l'envoi. Ne pas lire `debug_reset_url`.
- [ ] **Step 4: Relancer les tests** (meme commande). Attendu : PASS. Puis `bash scripts/linux/check_client_assets.sh` : OK.
- [ ] **Step 5: Commit** : `fix(mobile): mot de passe oublie dans l'ecran de connexion`.

### Task 2: Tournee : choisir le rucher, puis la ruche

**Files:**
- Modify: `backend/app/static/app/js/mobile/tournee.js:69-72` (`lancerTournee`) et l'endroit ou la visite enregistree en tournee enchaine sur la ruche suivante (`rucheSuivante`, `tournee.js:41-43`, et son appelant dans `visite.js` si l'ecran « Visite enregistree » propose « Ruche suivante »)
- Test: `tests/e2e/mobile.spec.js` (tests existants `:594`, `:643`, `:1135` et un nouveau)

**Interfaces:**
- Consumes: `pousser(ecran, params)` du routeur, `ouvrirPanneau` de `ui.js`, l'etat de tournee existant (`t.ruches` trie et filtre a `tournee.js:52-54`, `faites`).
- Produces: `function choisirRucheTournee(rucherId: number): void` dans `tournee.js`, exportee si `visite.js` en a besoin pour « Ruche suivante ». `lancerTournee(rucherId)` n'ouvre plus aucune visite : il prepare l'etat de tournee puis appelle `choisirRucheTournee`.

- [ ] **Step 1: Ecrire le test qui echoue** `tournee : choisir le rucher ouvre la liste de ses ruches sans en ouvrir une @critical` : rucher de 3 ruches (helper `preparerRucher`) ; « + » puis « Visiter un rucher » puis le rucher ; attendu : un panneau liste les 3 ruches (cibles >= 56 px), aucun ecran de visite ouvert ; choisir la 2e ruche ; attendu : la visite de la ruche 2 s'ouvre ; enregistrer ; attendu : la liste revient, ruche 2 marquee « faite », la ruche suggeree (premiere non faite) est mise en avant sans etre ouverte.
- [ ] **Step 2: Lancer le test, constater l'echec** : `bash scripts/linux/e2e_test.sh http://localhost:8000 tests/e2e/mobile.spec.js -g "tournee"`. Attendu : le nouveau test FAIL (la ruche 1 s'ouvre d'office).
- [ ] **Step 3: Implementer** `choisirRucheTournee` : panneau du bas, titre = nom du rucher, une ligne par ruche de `t.ruches` (nom, « Faite » si dans `faites`, mention « Suivante » sur `rucheSuivante()`), clic = `pousser("visite", { rucheId, tournee: true })`. Rucher sans ruche visitable : message « Aucune ruche a visiter dans ce rucher. ». Toutes faites : la liste reste affichee avec « Tournee terminee » en tete. Apres l'enregistrement d'une visite en tournee, rouvrir `choisirRucheTournee` au lieu d'ouvrir la ruche suivante.
- [ ] **Step 4: Adapter les tests existants** `:594`, `:643`, `:1135` : apres le choix du rucher, choisir explicitement « Ruche 1 » (ou « Ruche 2 » pour la reprise) dans la liste ; les assertions de fond (mini-barre, reprise apres rechargement) restent.
- [ ] **Step 5: Ajouter les tests des cas limites** : `tournee : rucher sans ruche visitable affiche un message` (toutes les ruches a l'atelier) et `tournee : toutes les ruches faites, la liste reste sans ouverture automatique`.
- [ ] **Step 6: Lancer tous les tests mobiles** : `bash scripts/linux/e2e_test.sh http://localhost:8000 tests/e2e/mobile.spec.js`. Attendu : PASS. `check_client_assets.sh` : OK.
- [ ] **Step 7: Commit** : `fix(mobile): tournee, choisir le rucher puis la ruche`.

### Task 3: Ecran vide au demarrage quand l'API est injoignable

**Files:**
- Modify: `backend/app/static/app/js/mobile/app.js:54-94` (`charger`) et, selon la cause trouvee, `js/noyau/http.js` ou `js/noyau/lecture-cache.js`
- Test: `tests/e2e/mobile.spec.js`

**Interfaces:**
- Consumes: `sessionCourante()` (`js/noyau/session.js:56-67`).
- Produces: `function afficherErreurDemarrage(): void` dans `app.js` (message + bouton « Reessayer » qui relance uniquement la session, pas les ecouteurs deja poses).

- [ ] **Step 1: Ecrire le test** `demarrage : API injoignable affiche le message et Reessayer` : `page.route("**/auth/me", (r) => r.abort("failed"))`, ouvrir `mobile.html` ; attendu sous 5 s : texte « Connexion impossible pour le moment. Reessayez. » et bouton « Reessayer » ; retirer la route (`page.unroute`), cliquer « Reessayer » ; attendu : ecran de connexion (`#m-connexion` visible) ; les onglets ne sont pas lies deux fois (un clic sur un onglet apres connexion ne pousse qu'un ecran).
- [ ] **Step 2: Lancer le test.** S'il passe deja sous Chromium pour le message, le defaut est propre a iOS : passer a l'etape 3 ; sinon corriger d'abord la cause revelee par le test.
- [ ] **Step 3: Reproduire sur le simulateur iOS** : retirer `capacitor://localhost` de `CORS_ALLOWED_ORIGINS` dans `.env` (local, a remettre ensuite), `docker compose --env-file .env up -d api`, relancer l'application (`xcrun simctl launch --console-pty booted fr.beevarium.app`), relever la console et l'ecran. Chercher pourquoi le message ne s'affiche pas (promesse jamais resolue, IndexedDB bloquee, `lireCopie`, exception avant `charger`). Appliquer superpowers:systematic-debugging : hypothese, controle qui la falsifie, correction a la cause.
- [ ] **Step 4: Implementer** `afficherErreurDemarrage` et la correction de cause ; « Reessayer » relance `sessionCourante()` puis `demarrer` ou `afficherConnexion`, sans rappeler `initialiser` ni reposer les ecouteurs.
- [ ] **Step 5: Verifier** : test Playwright PASS ; sur le simulateur iOS, message et bouton visibles sans l'origine CORS ; remettre `capacitor://localhost` dans `.env`, redemarrer l'API, « Reessayer » mene a l'Accueil (jeton du compte vitrine). `check_client_assets.sh` : OK.
- [ ] **Step 6: Commit** : `fix(mobile): message et Reessayer quand l'API est injoignable au demarrage`.

### Task 4: Decision D7, ADR 0021, gate et fusion de la PR #10

**Files:**
- Modify: `suivi-projet.md` (section 2 : ajouter D7, annoter D6 ; en-tete ; section 5 Stores ; entree de livraison du lot 0)
- Create: `docs/adr/0021-interface-unique.md` (format des ADR existants, statut Accepte, date 2026-11-28)
- Modify: `docs/adr/0020-interface-mobile-entree-separee.md` (statut « Remplace en partie par 0021 »), `docs/adr/README.md` (index)
- Commit aussi : `docs/superpowers/specs/2026-11-28-interface-unique-design.md` et ce plan.

- [ ] **Step 1: Ecrire D7** : « Interface unique : la version mobile devient l'interface de tous les appareils ; completee par lots (spec 2026-11-28), adaptee aux grands ecrans, puis `index.html` retire ; Statistiques depuis l'Accueil, sans 5e onglet. » D6 : ajouter « remplacee en partie par D7 (fin de la Version complete) ».
- [ ] **Step 2: Ecrire l'ADR 0021** : contexte (retour du concepteur 2026-11-28), decision (approche A), alternatives ecartees B et C avec leur raison (spec section 4), consequences (retrait de `index.html` au lot 7, tests du client complet reecrits, `aiguillage.js` et `bee.ui` retires).
- [ ] **Step 3: Gate complet** : `bash scripts/linux/gate_fast.sh --full-integration --api-base-url http://localhost:8000 > <scratchpad>/gate-lot0.log 2>&1` puis lire `[gate] OK` et les compteurs pytest et Playwright. Attendu : tout vert.
- [ ] **Step 4: Commit et push** : `docs: decision D7 et ADR 0021, interface unique` ; `git push origin feat/ui-mobile`.
- [ ] **Step 5: Fusion de la PR #10** : action visible sur le depot ; demander l'accord explicite du concepteur avant `gh pr merge 10 --merge` (pas de squash : l'historique de la v1 reste lisible). Rien n'est deploye.
