#!/usr/bin/env bash
# Lance la tache de notifications e-mail dans le conteneur API de la cible.
# Usage : run_notifications.sh [env-file] [--a-blanc]   (a blanc : journalise sans envoyer ni ecrire)
set -euo pipefail

ENV_FILE="${1:-.env.target}"
A_BLANC="${2:-}"

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$repo_root"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "[notifications] Fichier d'environnement absent: $ENV_FILE" >&2
  exit 1
fi

# Une seule execution a la fois par cible (le verrou PostgreSQL de la tache double cette garde).
if command -v flock >/dev/null 2>&1; then
  mkdir -p artifacts
  exec 9>"artifacts/notifications-$(basename "$(dirname "$(realpath "$ENV_FILE")")").lock"
  flock -n 9 || { echo "[notifications] Deja en cours, abandon"; exit 0; }
fi

stack_name="$(grep -E '^STACK_NAME=' "$ENV_FILE" | tail -1 | cut -d= -f2- || true)"
api_container="${stack_name:-beevarium}_api_target"

echo "[notifications] $api_container ${A_BLANC:-(envoi reel)}"
docker exec "$api_container" python -m app.notifications ${A_BLANC:+"$A_BLANC"}
