#!/usr/bin/env bash
# PreToolUse (Bash, Read, Grep) : bloque ce que CLAUDE.md interdit.
# Filet contre l'erreur, pas une barriere de securite : un script ecrit puis lance y echappe.
# Cas couverts : test-garde-commandes.sh (a relancer apres toute modification).
set -uo pipefail

refuse() {
  echo "Bloque par .claude/hooks/garde-commandes.sh : $1" >&2
  exit 2
}

command -v jq >/dev/null 2>&1 || refuse "jq introuvable, controle impossible."
entree="$(cat)"
champ() { printf '%s' "$entree" | jq -r "$1 // empty" 2>/dev/null; }
printf '%s' "$entree" | jq -e . >/dev/null 2>&1 || refuse "entree JSON illisible."

SECRETS="ne pas afficher .env, .env.target ni les secrets. Lire une variable non secrete par 'docker exec <conteneur> printenv NOM'."

# Outils Read et Grep : le fichier vise
fichier="$(champ '.tool_input.file_path // .tool_input.path')"
case "${fichier##*/}" in
  .env | .env.target) refuse "$SECRETS" ;;
esac

cmd="$(champ '.tool_input.command')"
[ -n "$cmd" ] || exit 0

# Retire le corps des here-documents (scripts Python, messages de commit) : un motif
# cite dans un texte ne doit pas bloquer. Le corps est garde s'il alimente un shell ou ssh.
cmd="$(printf '%s\n' "$cmd" | awk '
  fin != "" { if ($0 ~ "^[ \t]*" fin "[ \t]*$") { fin = ""; next } if (garder) print; next }
  { print
    ligne = $0; gsub(/<<</, "   ", ligne)
    if (match(ligne, /<<-?[ \t]*["\047]?[A-Za-z_][A-Za-z0-9_]*/)) {
      m = substr(ligne, RSTART, RLENGTH); gsub(/^<<-?[ \t]*["\047]?/, "", m); fin = m
      garder = (ligne ~ /(^|[ \t;|&(])(bash|sh|zsh|ssh)[ \t]/)
    }
  }')"

# Smoke, gate ou e2e contre la production (beta et app = meme base)
if printf '%s\n' "$cmd" | grep -Eq '(smoke_api|gate_[a-z_]+|e2e_test|simulation_apiculteur|load_test)\.sh' \
   && printf '%s\n' "$cmd" | grep -Eq '(beta|app)\.beevarium\.fr|(127\.0\.0\.1|localhost):18000'; then
  refuse "jamais de smoke, gate, e2e ni simulation sur la beta (donnees reelles de testeurs)."
fi

# Lecture d'un fichier de secrets. Neutralise d'abord les usages legitimes :
# option --env-file, --exclude, argument d'un script Bash.
lecture="$(printf '%s\n' "$cmd" | sed -E \
  -e 's/--(env-file|exclude)[= ]+[^ ]+//g' \
  -e 's/(bash|sh) +[^;|& ]*\.sh[^;|&]*//g')"
lecteurs="(^|[^A-Za-z0-9_./-])(cat|less|more|head|tail|grep|egrep|rg|sed|awk|cut|sort|strings|base64|xxd|od|nl|tac|diff|bat)"
if printf '%s\n' "$lecture" | grep -Eq "$lecteurs +([^;&]*[ /\"'<=])?\\.env(\\.target)?([^A-Za-z0-9._-]|\$)"; then
  refuse "$SECRETS"
fi

# Controles commande par commande (decoupage sur ; & | et fin de ligne)
while IFS= read -r seg; do
  seg="$(printf '%s' "$seg" | sed -E 's/^[[:space:]"'"'"'({]+//')"
  a() { printf '%s\n' "$seg" | grep -Eq -- "$1"; }

  # Un motif seulement cite (recherche, texte, message de commit) ne compte pas
  a '^(grep|egrep|rg|echo|printf|cat|sed|awk|less|head|tail|ls|wc)( |$)|^git +(commit|log|grep|show|tag)( |$)' \
    && ! a '\$\{?[A-Z_]*(SECRET|PASSWORD|TOKEN)' && continue

  # Restauration destructive de l'arbre de travail
  git='(^|[^A-Za-z0-9_./-])git( +-[Cc] +[^ ]+)* +'
  if a "${git}reset +(.* )?--hard" || a "${git}clean +(.* )?(-[a-zA-Z]*f|--force)" \
     || a "${git}checkout +(.* )?(--|\\.)([ \"']|\$)" || a "${git}stash +(drop|clear)" \
     || { a "${git}restore +" && { ! a ' (--staged|-S)( |$)' || a ' (--worktree|-W)( |$)'; }; }; then
    refuse "restauration destructive interdite (CLAUDE.md, regle 7). Demander au concepteur."
  fi

  # Envoi force : reserve a l'export public (dossier bvexport)
  if a "${git}push +(.* )?(--force[a-z-]*|-[a-z]*f[a-z]*)([ =\"']|\$)"; then
    case "$cmd$(champ '.cwd')" in
      *bvexport*) ;;
      *) refuse "git push force interdit hors export public. Demander au concepteur." ;;
    esac
  fi

  # Deploiement, migration de cible, retour arriere : lances par le concepteur
  if a '(^|[^A-Za-z0-9_./-])(bash|sh|sudo|nohup) +([^ -][^ ]*/)?deploy(_release|_rollback|_apply_migrations)?\.sh' \
     || a "(^|ssh .*[ \"'])[^ ]*/deploy(_release|_rollback|_apply_migrations)?\\.sh"; then
    refuse "deploiement reserve au concepteur : lui donner la commande, puis verifier en lecture seule."
  fi

  # Affichage de l'environnement d'un conteneur ou d'une variable secrete
  if a "docker +(compose .*)?exec .* env *[\"')]*\$" || a "(^|[^A-Za-z0-9_./-])printenv *[\"')]*\$" \
     || a 'printenv .*(KEY|SECRET|PASS|TOKEN)' \
     || a '(echo|printf) .*\$\{?[A-Z_]*(SECRET|PASSWORD|TOKEN)' \
     || { a 'docker +(container +)?inspect ' && { ! a ' (--format|-f)[ =]' || a '\.Config *}|\.Env|json +\. *}'; }; } \
     || { a 'docker +compose .*config' && ! a '(--quiet|-q|--services|--images|--volumes)( |$)'; }; then
    refuse "$SECRETS"
  fi
done <<EOF
$(printf '%s\n' "$cmd" | tr ';&|' '\n\n\n')
EOF

exit 0
