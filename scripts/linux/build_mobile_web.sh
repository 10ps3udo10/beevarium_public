#!/usr/bin/env bash
# Copie le client web dans mobile/www/ pour l'application Capacitor.
# Le client reste unique : backend/app/static/app/ est la source, www/ une
# copie generee (ignoree par Git) avec la configuration mobile.
#
# Usage : build_mobile_web.sh [api_url]
#   api_url : defaut $BEEVARIUM_MOBILE_API, sinon https://app.beevarium.fr
#   developpement (emulateur Android vers l'API locale) : http://10.0.2.2:8000
set -euo pipefail

API_URL="${1:-${BEEVARIUM_MOBILE_API:-https://app.beevarium.fr}}"
API_URL="${API_URL%/}"

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
src="$repo_root/backend/app/static/app"
dest="$repo_root/mobile/www"

case "$API_URL" in
  https://*|http://10.0.2.2:*|http://localhost:*) ;;
  *)
    echo "[mobile] Adresse d'API refusee : $API_URL (HTTPS, ou API locale en developpement)." >&2
    exit 2
    ;;
esac

rm -rf "$dest"
mkdir -p "$dest"
cp -R "$src/." "$dest/"
# Identifiants de demonstration locaux : jamais dans l'application.
rm -f "$dest/demo-access.json"

python3 - "$dest" "$API_URL" <<'PY'
import json, pathlib, sys

dest, api = pathlib.Path(sys.argv[1]), sys.argv[2]
(dest / "config.json").write_text(json.dumps(
    {"defaultProfile": "mobile", "profiles": {"mobile": {"label": "Application", "apiBaseUrl": api}}},
    indent=2) + "\n")

# Meme politique que l'en-tete CSP de l'API (main.py), connect-src vers l'API ;
# frame-ancestors n'existe pas en balise meta.
csp = ("default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; "
       f"img-src 'self' data:; connect-src 'self' {api}; base-uri 'self'; form-action 'self'")
for page in dest.glob("*.html"):
    html = page.read_text()
    viewport = '<meta name="viewport" content="width=device-width, initial-scale=1">'
    if viewport in html:
        html = html.replace(viewport, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">', 1)
    html = html.replace("<head>", f'<head>\n  <meta http-equiv="Content-Security-Policy" content="{csp}">', 1)
    page.write_text(html)
PY

echo "[mobile] Client copie dans $dest (API : $API_URL)."
