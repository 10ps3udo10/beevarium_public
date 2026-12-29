---
name: export-public
description: Met a jour le depot public Beevarium (export sans historique et envoi force). A utiliser apres un commit sur main a publier, seulement avec feu vert du concepteur.
---

# Export public

Operation externe et destructive (`--force` remplace l'unique commit public) : demander confirmation explicite avant l'envoi.

1. Sur `main`, a jour, commit a publier deja pousse sur `origin`.
2. Export, dans le scratchpad de la session : `rm -rf <scratchpad>/bvexport && bash scripts/linux/export_public.sh <scratchpad>/bvexport`.
3. Si le controle des motifs sensibles bloque (IP, acces VPS, compte de demo) : corriger le fichier source ou la liste d'exclusion, jamais forcer le contournement ; un faux positif (ex. numero de version ressemblant a une IP) se regle en generalisant le texte.
4. Envoi (apres accord), avec la cle dediee, commandes de `CLAUDE.local.md` : `git config core.sshCommand "ssh -i ~/.ssh/beevarium_public -o IdentitiesOnly=yes"`, `git remote add origin git@github.com:10ps3udo10/beevarium_public.git`, `git push --force -u origin main`.
5. Mettre a jour la ligne Depot public de `suivi-projet.md`.
