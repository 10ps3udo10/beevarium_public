-- Cellules royales signalees en visite et action menee (decision du concepteur, 2026-12-23 ; idempotent).
ALTER TABLE visites_ruche ADD COLUMN IF NOT EXISTS cellules_royales BOOLEAN;
ALTER TABLE visites_ruche ADD COLUMN IF NOT EXISTS action_cellules_royales VARCHAR(30);
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_visites_ruche_action_cellules_royales') THEN
        ALTER TABLE visites_ruche ADD CONSTRAINT ck_visites_ruche_action_cellules_royales CHECK (
            action_cellules_royales IS NULL
            OR (action_cellules_royales IN ('destruction_totale', 'destruction_partielle', 'aucune') AND cellules_royales IS TRUE));
    END IF;
END $$;
