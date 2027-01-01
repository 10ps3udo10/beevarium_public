-- Notifications par e-mail (docs/24) : preferences, langue, journal d'envoi.
ALTER TABLE users ADD COLUMN IF NOT EXISTS notifications JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE users ADD COLUMN IF NOT EXISTS langue VARCHAR(5);

CREATE TABLE IF NOT EXISTS notifications_envoyees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(40) NOT NULL,
    cle VARCHAR(120) NOT NULL,
    canal VARCHAR(20) NOT NULL DEFAULT 'email',
    envoye_le TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Motifs du resume envoye (resume quotidien : seulement s'il y a un motif nouveau).
    details JSONB,
    UNIQUE (user_id, type, cle, canal)
);

CREATE INDEX IF NOT EXISTS idx_notifications_envoyees_user_type ON notifications_envoyees(user_id, type, envoye_le DESC);
