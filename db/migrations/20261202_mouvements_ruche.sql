-- Historique des mouvements de colonies (registre d'elevage, lot R-B ; idempotent). Pas de reprise du passe.
CREATE TABLE IF NOT EXISTS mouvements_ruche (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ruche_id UUID REFERENCES ruches(id) ON DELETE SET NULL,
    ruche_identifiant VARCHAR(100) NOT NULL,
    rucher_origine_id UUID REFERENCES ruchers(id) ON DELETE SET NULL,
    rucher_origine_nom VARCHAR(150),
    rucher_destination_id UUID REFERENCES ruchers(id) ON DELETE SET NULL,
    rucher_destination_nom VARCHAR(150),
    type_mouvement VARCHAR(30) NOT NULL CHECK (type_mouvement IN ('creation', 'deplacement', 'vers_atelier', 'depuis_atelier', 'demontage')),
    date_mouvement TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_mouvements_ruche_user_date ON mouvements_ruche (user_id, date_mouvement);
CREATE INDEX IF NOT EXISTS ix_mouvements_ruche_ruche ON mouvements_ruche (ruche_id);
