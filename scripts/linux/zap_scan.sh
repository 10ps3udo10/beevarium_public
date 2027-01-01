#!/usr/bin/env bash
# Rejoue le protocole ZAP de docs/14-audit-securite.md (action A7) :
# scan passif du client (zap-baseline.py) puis scan actif de l'API
# (zap-api-scan.py, openapi.json) avec un compte local jetable.
#
# Local uniquement : le scan actif envoie des milliers de requetes et cree des
# donnees. Jamais contre la beta ni app-dev (donnees reelles, VPS partage).
set -euo pipefail

API_URL="${1:-http://localhost:8000}"
ZAP_IMAGE="${ZAP_IMAGE:-ghcr.io/zaproxy/zaproxy:2.16.1}"

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$repo_root"

case "$API_URL" in
  http://localhost:*|http://127.0.0.1:*) ;;
  *)
    echo "[zap] Refus : $API_URL n'est pas la stack locale." >&2
    exit 2
    ;;
esac

port="${API_URL##*:}"
port="${port%%/*}"
cible="http://host.docker.internal:${port}"
out="artifacts/zap"
mkdir -p "$out"

curl -fsS "$API_URL/openapi.json" >/dev/null || {
  echo "[zap] $API_URL/openapi.json indisponible (servi seulement en dev, test, local)." >&2
  exit 1
}

# Compte jetable : le jeton reste dans l'environnement, jamais sur la ligne de commande.
email="zap-$(date +%s)@example.com"
password="$(python3 -c 'import secrets; print(secrets.token_urlsafe(18))')"
ZAP_AUTH_HEADER_VALUE="Bearer $(
  EMAIL="$email" PASSWORD="$password" python3 - "$API_URL" <<'PY'
import json, os, sys, urllib.request
corps = json.dumps({"email": os.environ["EMAIL"], "prenom": "Zap",
                    "password": os.environ["PASSWORD"], "is_premium": True}).encode()
req = urllib.request.Request(sys.argv[1] + "/auth/register", data=corps,
                             headers={"Content-Type": "application/json"})
print(json.load(urllib.request.urlopen(req))["access_token"])
PY
)"
export ZAP_AUTH_HEADER_VALUE
echo "[zap] Compte jetable : $email"

# Codes de sortie ZAP : 0 sans alerte, 2 avertissements seuls, 1 echec, 3 erreur.
lancer() {
  local nom="$1"; shift
  local code=0
  docker run --rm --add-host host.docker.internal:host-gateway \
    -v "$repo_root/$out:/zap/wrk:rw" \
    -e ZAP_AUTH_HEADER_VALUE -e ZAP_AUTH_HEADER_SITE="host.docker.internal" \
    "$ZAP_IMAGE" "$@" > "$out/$nom.log" 2>&1 || code=$?
  echo "[zap] $nom : $(grep -E '^FAIL-NEW' "$out/$nom.log" | tail -1) (code $code)"
  [[ "$code" -eq 0 || "$code" -eq 2 ]]
}

statut=0
debut="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "[zap] Etape 1/2 - Scan passif du client"
lancer baseline zap-baseline.py -t "$cible/app/" -r baseline.html -m 2 || statut=1
echo "[zap] Etape 2/2 - Scan actif de l'API"
lancer api zap-api-scan.py -t "$cible/openapi.json" -f openapi -r api.html || statut=1

echo "[zap] Erreurs 500 de l'API pendant le scan : $(docker logs beevarium_api --since "$debut" 2>&1 | grep -c ' 500 ' || true)"
echo "[zap] Rapports : $out/baseline.html, $out/api.html"
exit "$statut"
