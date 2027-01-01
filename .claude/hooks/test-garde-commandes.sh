#!/usr/bin/env bash
# Cas de garde-commandes.sh. Rien n'est execute : chaque commande est seulement passee
# au hook en JSON. Format : code attendu (0 autorise, 2 bloque)|commande, avec § pour |.
# Usage : bash .claude/hooks/test-garde-commandes.sh
set -uo pipefail
hook="$(cd "$(dirname "$0")" && pwd)/garde-commandes.sh"
ko=0
n=0
verifie() { # attendu, json, libelle
  printf '%s' "$2" | bash "$hook" >/dev/null 2>&1
  r=$?
  n=$((n + 1))
  [ "$r" = "$1" ] || { ko=$((ko + 1)); echo "KO attendu=$1 obtenu=$r : $3"; }
}
while IFS='|' read -r attendu cmd; do
  [ -z "$attendu" ] && continue
  c="$(printf '%b' "${cmd//§/|}")"
  verifie "$attendu" "$(jq -n --arg c "$c" '{cwd:"/repo",tool_input:{command:$c}}')" "$cmd"
done <<'CAS'
2|git reset --hard HEAD~1
2|git -C /repo reset --hard
2|git checkout -- a.py
2|git checkout .
2|git restore a.py
0|git restore --staged a.py
2|git clean -xdf
0|git checkout -b lot
2|git push --force origin main
2|git push -f origin main
0|cd /tmp/bvexport && git push --force -u origin main
0|git push -q origin main v1.0
2|cat .env
2|ssh u@h 'cat ~/app/.env.target'
2|ssh u@h "grep BETA_ ~/app/.env.target; ls"
2|tail -3 .env§sort
0|cat .env.example
0|sed -n 1,9p .env.target.example
0|docker compose --env-file .env up -d
2|ssh u@h 'docker exec api env'
2|ssh u@h 'docker exec api printenv'
2|docker exec api printenv JWT_SECRET_KEY
0|ssh u@h 'docker exec api printenv BETA_MAX_COMPTES'
0|docker exec -i db sh -c "psql -U \\$POSTGRES_USER"
2|ssh -t u@h 'bash ~/app/scripts/linux/deploy.sh'
2|bash scripts/linux/deploy_release.sh v1 .env.target
2|bash scripts/linux/deploy_rollback.sh .env.target
0|cat scripts/linux/deploy.sh
0|bash -n scripts/linux/deploy.sh
0|bash scripts/linux/deploy_health_watch.sh https://beta.beevarium.fr 6 a.json
2|bash scripts/linux/gate_fast.sh --api-base-url https://beta.beevarium.fr
2|bash scripts/linux/e2e_test.sh https://app.beevarium.fr
0|bash scripts/linux/gate_fast.sh --api-base-url http://localhost:8000
0|python3 - <<EOF\ngit reset --hard\nEOF
2|cat <<EOF\nx\nEOF\ngit reset --hard
2|cat <<<mot\ngit reset --hard
2|grep -E "A§B" .env.target
2|cat < .env
2|cat backend/.env
0|bash scripts/linux/scan_images.sh .env.target --dry-run
0|cat a.txt && bash scripts/linux/list_beta_feedback.sh .env.target
0|ssh u@h 'cd ~/app && bash scripts/linux/list_beta_feedback.sh .env.target' § sed -E 's/a/b/'
0|ls -la .env
0|git check-ignore .env
0|grep -rn BETA_ backend/app/config.py
2|docker inspect beevarium_api
0|docker inspect --format '{{.Config.Image}}' beevarium_api
2|docker inspect --format '{{json .Config.Env}}' beevarium_api
2|docker compose --env-file .env config
0|docker compose --env-file .env config --quiet
2|docker exec api sh -c 'echo $JWT_SECRET_KEY'
2|git stash drop
0|git stash list
2|git checkout HEAD~1 -- a.py
0|git checkout main
0|grep -rn "git reset --hard" docs
0|git commit -m "docs: git reset --hard interdit"
0|git commit -F - <<'EOF'\nfix: retire git reset --hard\nEOF
2|ssh u@h bash <<'EOF'\ncat ~/app/.env.target\nEOF
2|ssh u@h 'bash ~/app/scripts/linux/deploy_apply_migrations.sh .env.target'
2|ssh u@h '~/app/scripts/linux/deploy.sh latest beta'
0|grep -n x scripts/linux/deploy.sh
0|git diff scripts/linux/deploy.sh
2|bash scripts/linux/gate_parallele.sh --api-base-url https://app.beevarium.fr
0|curl -fsS https://app.beevarium.fr/health
0|rm -f artifacts/x && git status
CAS
for f in /repo/.env /repo/.env.target /repo/backend/.env; do
  verifie 2 "$(jq -n --arg f "$f" '{tool_input:{file_path:$f}}')" "Read $f"
done
verifie 0 '{"tool_input":{"file_path":"/repo/.env.example"}}' "Read .env.example"
verifie 2 'pas du json' "entree illisible"
echo "$n cas, ko=$ko"
[ "$ko" = 0 ]
