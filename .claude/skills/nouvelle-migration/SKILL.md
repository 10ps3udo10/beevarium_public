---
name: nouvelle-migration
description: Ajoute une migration de schema Beevarium de bout en bout (fichier date, schema initial, modeles, export RGPD, tests). A utiliser pour toute nouvelle colonne ou table.
---

# Nouvelle migration

1. Nom : `db/migrations/AAAAMMJJ_description_courte.sql`, date du jour, posterieure aux migrations existantes (`ls db/migrations | tail`). Ne jamais renommer ni modifier une migration deja appliquee.
2. Idempotente : `CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, index `IF NOT EXISTS`.
3. Reprendre la meme structure dans `db/init/001_schema.sql` pour qu'une base vide fonctionne.
4. `backend/app/models.py` et `schemas.py` ; routes avec ownership (utilisateur du JWT).
5. Donnee utilisateur : l'ajouter a `_EXPORT_QUERIES` (`routers/users.py`) et verifier la cascade de suppression du compte.
6. Documenter : `docs/08-reference-api.md` si contrat API, `suivi-projet.md` (migration a appliquer).
7. Tests : integration (cas nominal, ownership autre compte = 404) ; rebuild API puis `/gate-local`.
8. Ne jamais appliquer a la main sur une cible : `deploy_apply_migrations.sh` via `deploy.sh`, avec sauvegarde prealable et accord pour la beta.
