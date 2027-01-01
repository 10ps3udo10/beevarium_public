-- Consommables tenus a la main (A36) et journal d'entretien du materiel (A37) ; idempotent.
CREATE TABLE IF NOT EXISTS consommables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    nom VARCHAR(100) NOT NULL,
    unite VARCHAR(10) NOT NULL CHECK (unite IN ('unite', 'kg', 'g', 'l', 'ml', 'm')),
    quantite NUMERIC(10,3) NOT NULL DEFAULT 0 CHECK (quantite >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_consommables_user_nom ON consommables (user_id, lower(nom));

CREATE TABLE IF NOT EXISTS journal_entretien (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date_action DATE NOT NULL,
    action VARCHAR(100) NOT NULL,
    materiel VARCHAR(100) NOT NULL,
    nombre INTEGER CHECK (nombre IS NULL OR nombre > 0),
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_journal_entretien_user_date ON journal_entretien (user_id, date_action);
