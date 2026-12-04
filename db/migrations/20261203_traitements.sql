-- Traitements detailles du registre sanitaire (lot R-C ; idempotent).
-- L'historique survit a la suppression d'une ruche ou d'une visite : user_id et copies
-- (rucher, identifiant de ruche) portent la ligne, ruche_id passe a NULL.
ALTER TABLE interventions_sanitaires
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS traitement_id UUID,
    ADD COLUMN IF NOT EXISTS produit VARCHAR(150),
    ADD COLUMN IF NOT EXISTS substance_active VARCHAR(150),
    ADD COLUMN IF NOT EXISTS lot VARCHAR(80),
    ADD COLUMN IF NOT EXISTS quantite NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS unite VARCHAR(20),
    ADD COLUMN IF NOT EXISTS date_debut DATE,
    ADD COLUMN IF NOT EXISTS date_fin DATE,
    ADD COLUMN IF NOT EXISTS ordonnance_ref VARCHAR(150),
    ADD COLUMN IF NOT EXISTS rucher_id UUID REFERENCES ruchers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS rucher_nom VARCHAR(150),
    ADD COLUMN IF NOT EXISTS ruche_identifiant VARCHAR(100);

UPDATE interventions_sanitaires i
SET user_id = r.user_id,
    rucher_id = COALESCE(i.rucher_id, r.rucher_id),
    rucher_nom = COALESCE(i.rucher_nom, (SELECT nom FROM ruchers WHERE id = r.rucher_id)),
    ruche_identifiant = COALESCE(i.ruche_identifiant, r.identifiant_personnalise)
FROM ruches r
WHERE r.id = i.ruche_id AND (i.user_id IS NULL OR i.ruche_identifiant IS NULL);

ALTER TABLE interventions_sanitaires ALTER COLUMN ruche_id DROP NOT NULL;
ALTER TABLE interventions_sanitaires DROP CONSTRAINT IF EXISTS interventions_sanitaires_ruche_id_fkey;
ALTER TABLE interventions_sanitaires
    ADD CONSTRAINT interventions_sanitaires_ruche_id_fkey FOREIGN KEY (ruche_id) REFERENCES ruches(id) ON DELETE SET NULL;
ALTER TABLE interventions_sanitaires DROP CONSTRAINT IF EXISTS interventions_sanitaires_visite_ruche_id_fkey;
ALTER TABLE interventions_sanitaires
    ADD CONSTRAINT interventions_sanitaires_visite_ruche_id_fkey FOREIGN KEY (visite_ruche_id) REFERENCES visites_ruche(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS ix_interventions_sanitaires_user_date ON interventions_sanitaires (user_id, date_action);
CREATE INDEX IF NOT EXISTS ix_interventions_sanitaires_traitement ON interventions_sanitaires (traitement_id);
