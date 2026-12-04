-- Note texte libre d'une visite de ruche, dictee ou tapee (idempotent).
ALTER TABLE visites_ruche ADD COLUMN IF NOT EXISTS note_texte TEXT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_visites_ruche_note_texte') THEN
        ALTER TABLE visites_ruche ADD CONSTRAINT ck_visites_ruche_note_texte CHECK (char_length(note_texte) <= 2000);
    END IF;
END $$;
