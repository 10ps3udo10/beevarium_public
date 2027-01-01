#!/usr/bin/env bash
# PostToolUse (Edit|Write) : verifie la syntaxe d'un module JS du client.
# Une erreur de syntaxe dans static/app/js peut casser tout le bootstrap alors que l'API reste verte.
set -uo pipefail

file="$(jq -r '.tool_input.file_path // empty')"
case "$file" in
  */backend/app/static/app/js/*.js) ;;
  *) exit 0 ;;
esac
case "$file" in */js/vendor/*) exit 0 ;; esac
[ -f "$file" ] || exit 0
command -v node >/dev/null 2>&1 || exit 0

if ! out="$(node --input-type=module --check < "$file" 2>&1)"; then
  echo "Erreur de syntaxe JS dans $file :" >&2
  echo "$out" | head -8 >&2
  exit 2
fi
exit 0
