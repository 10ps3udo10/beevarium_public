-- Tags poses et retires par chaque visite de ruche (pas de reprise du passe : les anciennes visites gardent []).
ALTER TABLE visites_ruche ADD COLUMN IF NOT EXISTS tags_ajoutes JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE visites_ruche ADD COLUMN IF NOT EXISTS tags_retires JSONB NOT NULL DEFAULT '[]'::jsonb;
