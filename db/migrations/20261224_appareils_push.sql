-- Jetons d'appareil pour les notifications push (FCM) : un jeton appartient a un seul compte.
CREATE TABLE IF NOT EXISTS appareils_push (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plateforme VARCHAR(10) NOT NULL CHECK (plateforme IN ('android', 'ios')),
    jeton TEXT NOT NULL UNIQUE,
    cree_le TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    vu_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appareils_push_user ON appareils_push(user_id);
