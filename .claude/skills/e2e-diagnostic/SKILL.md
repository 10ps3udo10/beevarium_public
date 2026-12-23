---
name: e2e-diagnostic
description: Investigue un test Playwright en echec sur Beevarium (artefacts, logs API, rejeu isole). A utiliser quand un test e2e ou le gate echoue.
---

# Diagnostic e2e

1. Identifier le test en echec dans la sortie ; lire `test-results/<nom>/error-context.md`.
2. Erreurs backend : `docker logs beevarium_api --since 5m 2>&1 | grep -E "Error|Traceback| 500 "`.
3. Rejouer seul, au moins 3 fois : `bash scripts/linux/e2e_test.sh http://localhost:8000 -g "<motif>"`.
4. Causes frequentes : nom accessible change par des tags ou libelles ; DOM duplique (rail et barre laterale) ; reponse reseau interceptee trop tot ; API non reconstruite apres modification backend ; Docker arrete.
5. Captures temporaires seulement via un spec jetable (`tests/e2e/tmp-capture.spec.js`, `diag-*.spec.js`) ecrivant dans `artifacts/capture/` ; le supprimer ensuite.
6. Conclure : cause racine, correctif, test relance vert. Ne pas qualifier un echec d'instabilite sans rejeu isole.

Pour un diagnostic sans modification, deleguer a l'agent `diagnostic-e2e`.
