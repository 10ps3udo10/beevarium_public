#!/usr/bin/env bash
# PreToolUse (Bash) : bloque les commandes interdites par CLAUDE.md.
set -uo pipefail

cmd="$(jq -r '.tool_input.command // empty')"
# Retire le contenu des here-documents (scripts Python, messages de commit) :
# un motif cite dans un texte ne doit pas bloquer la commande.
cmd="$(printf '%s\n' "$cmd" | awk '
  fin != "" { if ($0 ~ "^[ \t]*" fin "[ \t]*$") fin = ""; next }
  { print }
  match($0, /<<-?[ \t]*["\047]?[A-Za-z_][A-Za-z0-9_]*/) {
    m = substr($0, RSTART, RLENGTH); gsub(/^<<-?[ \t]*["\047]?/, "", m); fin = m
  }')"

refuse() {
  echo "Bloque par .claude/hooks/garde-commandes.sh : $1" >&2
  exit 2
}

# Restauration destructive de l'arbre de travail
if echo "$cmd" | grep -Eq 'git +reset +--hard|git +checkout +--( |$)|git +clean +-[a-z]*f'; then
  refuse "restauration destructive interdite (CLAUDE.md, regle 7). Demander au concepteur."
fi

# Smoke ou gate contre la beta
if echo "$cmd" | grep -Eq '(smoke_api|gate_fast|e2e_test|simulation_apiculteur|load_test)\.sh' \
   && echo "$cmd" | grep -Eq 'beta\.beevarium\.fr|(127\.0\.0\.1|localhost):18000'; then
  refuse "jamais de smoke, gate, e2e ni simulation sur la beta (donnees reelles de testeurs)."
fi

# Lecture de fichiers de secrets
if echo "$cmd" | grep -Eq '(cat|less|more|head|tail|grep|sed|awk) +[^|;&]*\.env(\.target)?( |$)'; then
  refuse "ne pas afficher .env ni .env.target (secrets)."
fi

exit 0
