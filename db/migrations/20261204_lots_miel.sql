-- Registre de production (lot R-E ; idempotent).
-- Un lot = une extraction en miellerie. Les recoltes par ruche s'y rattachent si
-- l'apiculteur garde le detail ; sinon le lot porte seul son poids total.
-- Les recoltes survivent a la suppression d'une ruche : user_id et copies
-- (identifiant de ruche, rucher) portent la ligne, ruche_id passe a NULL.
CREATE TABLE IF NOT EXISTS lots_miel (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    numero VARCHAR(50) NOT NULL,
    date_extraction DATE NOT NULL,
    type_miel VARCHAR(100),
    poids_kg NUMERIC(8,2) CHECK (poids_kg IS NULL OR poids_kg >= 0),
    remarques TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_lots_miel_user_numero UNIQUE (user_id, numero)
);
CREATE INDEX IF NOT EXISTS ix_lots_miel_user_date ON lots_miel (user_id, date_extraction);

ALTER TABLE recoltes
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS lot_id UUID REFERENCES lots_miel(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS ruche_identifiant VARCHAR(100),
    ADD COLUMN IF NOT EXISTS rucher_id UUID REFERENCES ruchers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS rucher_nom VARCHAR(150);

UPDATE recoltes t
SET user_id = r.user_id,
    ruche_identifiant = COALESCE(t.ruche_identifiant, r.identifiant_personnalise),
    rucher_id = COALESCE(t.rucher_id, r.rucher_id),
    rucher_nom = COALESCE(t.rucher_nom, (SELECT nom FROM ruchers WHERE id = r.rucher_id))
FROM ruches r
WHERE r.id = t.ruche_id AND (t.user_id IS NULL OR t.ruche_identifiant IS NULL);

ALTER TABLE recoltes ALTER COLUMN ruche_id DROP NOT NULL;
ALTER TABLE recoltes DROP CONSTRAINT IF EXISTS recoltes_ruche_id_fkey;
ALTER TABLE recoltes
    ADD CONSTRAINT recoltes_ruche_id_fkey FOREIGN KEY (ruche_id) REFERENCES ruches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS ix_recoltes_user_date ON recoltes (user_id, date_recolte);
CREATE INDEX IF NOT EXISTS ix_recoltes_lot ON recoltes (lot_id);
