-- A35 : points a surveiller. Sur la visite : ce qui a ete saisi avec elle (NULL = non renseigne).
-- Sur la ruche : derniere modification hors visite et sa date. Les points courants sont le plus recent des deux.
ALTER TABLE visites_ruche ADD COLUMN IF NOT EXISTS points_surveiller JSONB;
ALTER TABLE ruches ADD COLUMN IF NOT EXISTS points_surveiller JSONB;
ALTER TABLE ruches ADD COLUMN IF NOT EXISTS points_surveiller_le TIMESTAMPTZ;
