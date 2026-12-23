#!/usr/bin/env bash
# Gate de validation : assets client, audit securite, smoke strict, tests
# d'integration et parcours navigateur (@critical, ou complets avec --full-integration).
set -euo pipefail

FULL_INTEGRATION=0
API_BASE_URL="http://localhost:8000"
E2E_MODE="critical"
SKIP_SECURITY=0
REBUILD_API=0

run_pytest() {
  local repo_root
  repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

  if [[ -x "$repo_root/backend/.venv/bin/python" ]] && "$repo_root/backend/.venv/bin/python" -c "import pytest" >/dev/null 2>&1; then
    "$repo_root/backend/.venv/bin/python" -m pytest "$@"
    return
  fi

  if python3 -c "import pytest" >/dev/null 2>&1; then
    python3 -m pytest "$@"
    return
  fi

  if command -v python >/dev/null 2>&1; then
    python -c "import pytest" >/dev/null 2>&1 && python -m pytest "$@" && return
  fi

  if command -v /c/Windows/py.exe >/dev/null 2>&1; then
    /c/Windows/py.exe -3.10 -m pytest "$@"
    return
  fi

  # Fallback useful on Windows+Git Bash where pytest can be installed in py launcher env.
  if command -v py >/dev/null 2>&1; then
    py -3.10 -m pytest "$@"
    return
  fi

  if command -v docker >/dev/null 2>&1; then
    docker run --rm --network host -v "$repo_root:/w" -w /w \
      -e BEEVARIUM_API_URL="$API_BASE_URL" \
      python:3.12-slim sh -c "pip install -q --disable-pip-version-check --root-user-action=ignore -r backend/requirements-dev.txt && python -m pytest \"\$@\"" sh "$@"
    return
  fi

  echo "pytest introuvable et docker indisponible." >&2
  exit 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --full-integration)
      FULL_INTEGRATION=1
      E2E_MODE="full"
      shift
      ;;
    --e2e-mode)
      E2E_MODE="$2"
      shift 2
      ;;
    --api-base-url)
      API_BASE_URL="$2"
      shift 2
      ;;
    --skip-security)
      SKIP_SECURITY=1
      shift
      ;;
    --rebuild-api)
      # Stack locale seulement : reconstruit l'image API sans cache, comme deploy_release.sh.
      # `up --build` reprend la couche `apt-get upgrade` en cache : l'audit Trivy
      # signale alors des failles deja corrigees en amont.
      REBUILD_API=1
      shift
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

if [[ "$REBUILD_API" -eq 1 ]]; then
  echo "[gate] Reconstruction de l'image API locale (--pull --no-cache)"
  docker compose --env-file .env build --pull --no-cache api
  docker compose --env-file .env up -d api
  scripts/linux/wait_for_api.sh --api-base-url "$API_BASE_URL"
fi

echo "[gate] Step 1/6 - Client assets"
scripts/linux/check_client_assets.sh

if [[ "$SKIP_SECURITY" -eq 1 ]]; then
  echo "[gate] Step 2/6 - Audit securite ignore (--skip-security)"
else
  echo "[gate] Step 2/6 - Audit securite (dependances et image API)"
  scripts/linux/security_audit.sh
fi

echo "[gate] Step 3/6 - Strict smoke"
scripts/linux/smoke_api.sh --api-base-url "$API_BASE_URL" --strict-revocation --output-json-path artifacts/smoke-result.json

echo "[gate] Step 4/6 - Validate smoke JSON"
scripts/linux/validate_smoke_json.sh artifacts/smoke-result.json

echo "[gate] Step 5/6 - Tests"
if [[ "$FULL_INTEGRATION" -eq 1 ]]; then
  run_pytest backend/tests/integration -q
else
  run_pytest backend/tests/integration -q -k "auth or rucher or ia or visites_synthese"
fi

case "$E2E_MODE" in
  full)
  echo "[gate] Step 6/6 - Parcours navigateur"
  scripts/linux/e2e_test.sh "$API_BASE_URL"
    ;;
  critical)
    echo "[gate] Step 6/6 - Parcours navigateur critiques"
    scripts/linux/e2e_test.sh "$API_BASE_URL" --grep "@critical"
    ;;
  skip)
    echo "[gate] Step 6/6 - Parcours navigateur ignores"
    ;;
  *)
    echo "Mode E2E invalide: $E2E_MODE (attendu: critical, full ou skip)" >&2
    exit 1
    ;;
esac

echo "[gate] OK"
