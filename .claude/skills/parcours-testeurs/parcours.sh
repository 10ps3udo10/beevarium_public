#!/usr/bin/env bash
# Lance parcours.sql sur la base beta, en lecture seule.
# Usage : parcours.sh <utilisateur@vps> [numeros-a-exclure] [jours]
#   ex. parcours.sh <utilisateur@vps> 1,2,3 14 > artifacts/retours/parcours.txt
set -euo pipefail
hote="${1:?hote SSH attendu (voir CLAUDE.local.md)}"
exclure="${2:-0}"
jours="${3:-30}"
[[ "$exclure" =~ ^[0-9]+(,[0-9]+)*$ && "$jours" =~ ^[0-9]+$ ]] || { echo "Parametres invalides." >&2; exit 1; }
sql="$(cd "$(dirname "$0")" && pwd)/parcours.sql"
# Utilisateur et base sont lus dans le conteneur, sans afficher son environnement.
ssh "$hote" "docker exec -i beevarium_db_target sh -c 'psql -q -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -v exclure=$exclure -v jours=$jours'" < "$sql"
