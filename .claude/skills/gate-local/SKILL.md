---
name: gate-local
description: Lance les validations locales Beevarium proportionnees au risque (assets client, pytest cible, Playwright cible, gate complet en parallele) et traite un echec. A utiliser apres une modification, avant un commit ou un tag, ou quand un test ou le gate echoue.
---

# Gate local

Depuis la racine du depot, sur `http://localhost:8000`, jamais la beta.

1. **Stack** : si le backend a change, `docker compose --env-file .env up -d --build api`, puis `bash scripts/linux/wait_for_api.sh --api-base-url http://localhost:8000`. Le conteneur ne monte pas le code : sans reconstruction, on teste l'ancien.
2. **Niveau**, selon `git diff --stat` :
   - doc seule : relire le diff ;
   - JS, HTML, CSS : `bash scripts/linux/check_client_assets.sh`, puis Playwright cible ;
   - route, schema, modele : `BEEVARIUM_API_URL=http://localhost:8000 backend/.venv/bin/python -m pytest backend/tests/integration -q -k <motif>`, puis integration complete ;
   - auth, ownership, migration, offline, stock, lot transversal ou release : gate complet.
3. **Playwright cible** : `bash scripts/linux/e2e_test.sh http://localhost:8000 -g "<motif>"`. Toujours passer l'URL, celle par defaut (18001) est fausse en local. Deux lancements simultanes : un `--output=test-results/<nom>` chacun, sinon l'un efface les artefacts de l'autre.
4. **Gate complet** : `bash scripts/linux/gate_parallele.sh` (moins de 3 minutes ; `--rebuild-api` avant une release). Une ligne par etape, journaux dans `artifacts/gate/`. `gate_fast.sh --full-integration` reste l'equivalent sequentiel, utilise sur app-dev et sans `backend/.venv`.
5. **Echec** : lire `artifacts/gate/<etape>.log`, puis pour un parcours l'agent `diagnostic-e2e`. Corriger la cause, jamais le test pour le faire passer. Une instabilite ne se conclut qu'apres 3 rejeux isoles verts. Audit securite rouge : reconstruire sans cache avant de chercher plus loin.
6. **Capture d'ecran** : spec jetable `tests/e2e/tmp-capture.spec.js` ecrivant dans `artifacts/capture/`, supprime ensuite.
7. **Rapport** : ce qui a ete lance, les resultats, ce qui ne l'a pas ete et pourquoi.
