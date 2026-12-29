#!/usr/bin/env bash
# Gate complet local, etapes independantes lancees en meme temps. Memes controles que
# `gate_fast.sh --full-integration`, plus la simulation, en quelques minutes.
# Local uniquement ; sur app-dev, deploy.sh garde le gate sequentiel.
#
# Usage : gate_parallele.sh [--api-base-url URL] [--lots N] [--rebuild-api] [--sans-simulation]
# Journaux : artifacts/gate/<etape>.log. Rapport si tout passe : artifacts/v1-readiness.json.
set -euo pipefail

API_BASE_URL="http://localhost:8000"
LOTS=3
REBUILD_API=0
SIMULATION=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --api-base-url) API_BASE_URL="$2"; shift 2 ;;
    --lots) LOTS="$2"; shift 2 ;;
    --rebuild-api) REBUILD_API=1; shift ;;
    --sans-simulation) SIMULATION=0; shift ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

case "$API_BASE_URL" in
  http://localhost:8000 | http://127.0.0.1:8000) ;;
  *) echo "[gate] Refus : gate parallele reserve a la stack locale (port 8000)." >&2; exit 1 ;;
esac

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$repo_root"
python="$repo_root/backend/.venv/bin/python"
if [[ ! -x "$python" ]]; then
  echo "[gate] backend/.venv absent : utiliser gate_fast.sh --full-integration." >&2
  exit 1
fi

debut_iso="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
debut="$(date +%s)"
journaux="artifacts/gate"
mkdir -p "$journaux"
rm -f "$journaux"/*.log "$journaux"/*.code artifacts/v1-readiness.json

if [[ "$REBUILD_API" -eq 1 ]]; then
  echo "[gate] Reconstruction de l'image API locale (--pull --no-cache)"
  docker compose --env-file .env build --pull --no-cache api > "$journaux/rebuild.log" 2>&1 \
    || { tail -20 "$journaux/rebuild.log"; exit 1; }
  docker compose --env-file .env up -d api >> "$journaux/rebuild.log" 2>&1
fi
bash scripts/linux/wait_for_api.sh --api-base-url "$API_BASE_URL"

smoke() {
  bash scripts/linux/smoke_api.sh --api-base-url "$API_BASE_URL" --strict-revocation \
    --output-json-path artifacts/smoke-result.json \
    && bash scripts/linux/validate_smoke_json.sh artifacts/smoke-result.json
}

integration() {
  BEEVARIUM_API_URL="$API_BASE_URL" "$python" -m pytest backend/tests/integration -q -p no:cacheprovider
}

etapes=""
lancer() { # nom, commande...
  local nom="$1"
  shift
  etapes="$etapes $nom"
  {
    code=0
    "$@" > "$journaux/$nom.log" 2>&1 || code=$?
    echo "$code" > "$journaux/$nom.code"
  } &
}

# Premier lancement : e2e_test.sh installe node_modules, a ne pas faire en parallele.
[[ -d node_modules/@playwright/test ]] || LOTS=1

# Vague 1 : etapes courtes mais gourmandes (Trivy, pip). Menees avec les parcours
# navigateur, elles faisaient expirer les premiers chargements de page.
echo "[gate] Assets, securite, smoke (journaux : $journaux/)"
lancer assets bash scripts/linux/check_client_assets.sh
lancer securite bash scripts/linux/security_audit.sh
lancer smoke smoke
wait

echo "[gate] Integration et parcours navigateur en $LOTS lots"
lancer integration integration
for ((i = 1; i <= LOTS; i++)); do
  lancer "e2e-$i" bash scripts/linux/e2e_test.sh "$API_BASE_URL" \
    --shard="$i/$LOTS" --reporter=line --output="test-results/lot$i"
done
wait

if [[ "$SIMULATION" -eq 1 ]]; then
  # Seule, apres les lots : parcours long, sensible a la charge.
  echo "[gate] Simulation apiculteur"
  lancer simulation bash scripts/linux/simulation_apiculteur.sh "$API_BASE_URL"
  wait
fi

echecs=0
for nom in $etapes; do
  code="$(cat "$journaux/$nom.code" 2>/dev/null || echo absent)"
  resume="$(LC_ALL=C sed -E $'s/\x1b\\[[0-9;]*[A-Za-z]//g' < "$journaux/$nom.log" | grep -aE '[0-9]+ (passed|failed|flaky|skipped)' | tail -4 | sed -E 's/^[= ]+//; s/[= ]+$//' | paste -sd ',' - || true)"
  if [[ "$code" == "0" ]]; then
    echo "  OK     $nom  $resume"
  else
    echecs=$((echecs + 1))
    echo "  ECHEC  $nom (code $code)  $resume  -> $journaux/$nom.log"
  fi
done
duree=$(($(date +%s) - debut))

if [[ "$echecs" -gt 0 ]]; then
  echo "[gate] ECHEC : $echecs etape(s), ${duree}s"
  exit 1
fi

DEBUT="$debut_iso" DUREE="$duree" URL="$API_BASE_URL" SHA="$(git rev-parse --short HEAD)" python3 - <<'PY'
import json, os
from datetime import datetime, timezone
from pathlib import Path
Path('artifacts/v1-readiness.json').write_text(json.dumps({
    'status': 'ok', 'api_base_url': os.environ['URL'], 'git_sha': os.environ['SHA'],
    'started_at': os.environ['DEBUT'], 'ended_at': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'duration_seconds': int(os.environ['DUREE']), 'gate': 'gate_parallele', 'error': '',
}, indent=2), encoding='utf-8')
PY
echo "[gate] OK, ${duree}s"
