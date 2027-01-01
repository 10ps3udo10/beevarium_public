-- Decision A27 : les comptes de la beta gardent Premium a vie. Marque leur origine pour
-- qu'aucun webhook ni fin d'abonnement ne le leur retire (is_premium n'est pas modifie).
-- Le rattrapage n'a lieu qu'a la creation de la colonne : un rejeu, ou une base neuve
-- initialisee par 001_schema.sql, ne marque aucun compte.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'premium_beta'
    ) THEN
        ALTER TABLE users ADD COLUMN premium_beta BOOLEAN NOT NULL DEFAULT FALSE;
        UPDATE users SET premium_beta = TRUE;
    END IF;
END $$;
