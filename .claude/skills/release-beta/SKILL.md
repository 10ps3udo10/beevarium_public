---
name: release-beta
description: Prepare une release groupee Beevarium (gate complet, version, tag, notes, commandes de deploiement) sans deployer. A utiliser quand le concepteur annonce une livraison.
---

# Release groupee

Principe : enchainer les taches, une seule release groupee. Le deploiement beta appartient au concepteur.

1. `git status` : changements en cours identifies ; branches de lots fusionnees dans `main`.
2. `/gate-local` en mode complet, plus `bash scripts/linux/gate_release_candidate.sh artifacts/v1-readiness.json http://localhost:8000`.
3. Agent `revue-garde-fous` sur `git diff <dernier-tag>..HEAD`.
4. Agent `preparateur-release` : version, migrations, notes, `suivi-projet.md`.
5. Commit du suivi puis tag `vX.Y.Z-<theme>` : seulement sur demande explicite du concepteur.
6. L'agent pousse `main` et le tag (`git push origin main <tag>`) apres accord du concepteur sur la release ; le concepteur lance `ssh -t <utilisateur>@<vps> 'bash ~/app/scripts/linux/deploy.sh'` (jamais l'agent).
7. Apres le deploiement du concepteur, verifier en lecture seule : `/health` (version), image, migrations dans `schema_migrations`, aucune erreur 500 dans les logs. Pas de smoke ni de gate sur la beta.
8. Consigner l'etat deploye dans `suivi-projet.md` et `CLAUDE.md` (tag de derniere version deployee).
