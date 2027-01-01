---
name: release-beta
description: Prepare une release groupee Beevarium (gate complet, revues, version, tag, notes, commandes de deploiement) sans deployer, puis la verifie apres le deploiement du concepteur. A utiliser quand le concepteur annonce une livraison ou dit avoir deploye.
---

# Release groupee

Une release par jour au plus, le maximum d'avancees dedans. L'agent prepare, pousse et verifie ; le concepteur deploie.

## Avant le tag

1. `git status` identifie, branches de lots fusionnees, puis `git fetch origin` et `git log --oneline main..origin/main` : integrer `origin/main` (fusions Dependabot) **avant** le gate, sinon le tag ne contient pas ce qui a ete teste.
2. En parallele : agents `revue-garde-fous` et `revue-code` sur `<dernier-tag>..HEAD`. Corriger les bloquants.
3. Agent `preparateur-release` : version, migrations, notes, `suivi-projet.md`. Relire son diff.
4. Gate complet, une seule fois, sur l'etat final : `bash scripts/linux/gate_parallele.sh --rebuild-api` (3 minutes environ, ecrit `artifacts/v1-readiness.json`). Un correctif posterieur impose de rejouer au moins les tests qu'il touche, et de dire ce qui n'a pas ete rejoue.

## Tag et envoi (sur demande de release du concepteur)

5. Commit, tag annote `vX.Y.Z-<theme>`, `git push origin main <tag>`.
6. Attendre la CI : `gh run list --limit 3`, puis `gh run watch <id> --exit-status`. Rouge : `gh run view <id> --log-failed`, corriger, ne pas donner la commande de deploiement.
7. Donner au concepteur : `ssh -t <utilisateur>@<vps> 'bash ~/app/scripts/linux/deploy.sh'`, ce qui change pour les testeurs, et toute variable `.env.target` a ajouter. Aucun changement de `backend/` ou `db/` sur `main` avant son deploiement.

## Apres le deploiement

8. Agent `verificateur-deploiement`, une fois pour `beta` et une fois pour `app-dev`. Jamais de smoke ni de gate sur la beta.
9. Consigner l'etat deploye dans `suivi-projet.md` et le tag dans `CLAUDE.md`, commit, push. Proposer ensuite `retours-testeurs` (retours livres a classer) et `export-public`.
