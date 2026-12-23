---
name: gate-local
description: Lance les validations locales Beevarium proportionnees au risque (assets client, pytest cible, gate rapide ou complet, Playwright). A utiliser apres une modification, avant un commit ou un tag.
---

# Gate local

Toujours depuis la racine du depot, sur `http://localhost:8000` (jamais la beta).

1. **Stack** : `docker info >/dev/null 2>&1` (sinon demarrer Docker), puis si le backend a change `docker compose --env-file .env up -d --build api` et `bash scripts/linux/wait_for_api.sh --api-base-url http://localhost:8000`.
2. **Choisir le niveau** selon le diff (`git diff --stat`) :
   - doc seule : relire le diff, rien d'autre ;
   - JS, HTML, CSS : `bash scripts/linux/check_client_assets.sh`, puis Playwright cible ;
   - route, schema, modele : `backend/.venv/bin/python -m pytest backend/tests/integration -q -k <motif>` avec `BEEVARIUM_API_URL=http://localhost:8000`, puis integration complete ;
   - auth, ownership, migration, offline, stock, ou candidat release : gate complet.
3. **Playwright cible** : `bash scripts/linux/e2e_test.sh http://localhost:8000 -g "<motif>"` (l'URL par defaut `18001` est fausse en local ; toujours la passer).
4. **Gate** : `bash scripts/linux/gate_fast.sh [--full-integration] --api-base-url http://localhost:8000 > artifacts/gate.log 2>&1` en redirigeant dans un fichier, puis `grep -E "passed|failed|FAIL|Error" artifacts/gate.log` (un `| tail` a deja masque un resultat).
5. **Echec** : lancer l'agent `diagnostic-e2e` ; corriger la cause, jamais le test pour le faire passer.
6. **Rapport** : commandes reellement lancees et resultat (passes/echecs), ce qui n'a pas ete lance et pourquoi. Ne jamais affirmer un succes non execute.
