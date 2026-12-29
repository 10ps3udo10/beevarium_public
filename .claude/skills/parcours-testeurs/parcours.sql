-- Parcours des testeurs, en lecture seule et sans donnee personnelle : comptes numerotes
-- par date d'inscription, jamais d'e-mail, de nom ni de texte saisi.
-- Variables psql : exclure (numeros separes par des virgules, 0 = aucun), jours (periode).
\set ON_ERROR_STOP on
\pset footer off
SET default_transaction_read_only = on;
SET statement_timeout = '50s';

\echo == COMPTES (toute la vie du compte)
WITH u AS (SELECT *, row_number() OVER (ORDER BY created_at) n FROM users)
SELECT n, u.created_at::date inscrit, langue, is_admin adm,
 (SELECT count(*) FROM ruchers r WHERE r.user_id = u.id) ruchers,
 (SELECT count(*) FROM ruches r WHERE r.user_id = u.id) ruches,
 (SELECT count(*) FROM reines q JOIN ruches r ON r.id = q.ruche_id WHERE r.user_id = u.id) reines,
 (SELECT count(*) FROM visites_ruche v JOIN ruches r ON r.id = v.ruche_id WHERE r.user_id = u.id) visites,
 (SELECT count(*) FROM materiel_atelier m WHERE m.user_id = u.id) materiel,
 (SELECT count(*) FROM recoltes m WHERE m.user_id = u.id) recoltes,
 (SELECT count(*) FROM beta_feedback f WHERE f.user_id = u.id) retours,
 (SELECT count(DISTINCT e.created_at::date) FROM api_events e WHERE e.user_id = u.id) jours_actifs,
 (SELECT max(e.created_at)::date FROM api_events e WHERE e.user_id = u.id) dernier
FROM u WHERE n <> ALL (string_to_array(:'exclure', ',')::int[]) ORDER BY n;

\echo == SESSIONS (coupure apres 30 min sans appel)
WITH u AS (SELECT id, row_number() OVER (ORDER BY created_at) n FROM users),
e AS (SELECT u.n, e.created_at, e.method, e.status_code,
  CASE WHEN e.created_at - lag(e.created_at) OVER (PARTITION BY u.n ORDER BY e.created_at) < interval '30 min' THEN 0 ELSE 1 END debut
  FROM api_events e JOIN u ON u.id = e.user_id
  WHERE n <> ALL (string_to_array(:'exclure', ',')::int[]) AND e.created_at > now() - make_interval(days => :jours)),
s AS (SELECT *, sum(debut) OVER (PARTITION BY n ORDER BY created_at) ses FROM e)
SELECT n, ses, min(created_at)::timestamp(0) debut, (max(created_at) - min(created_at))::interval(0) duree,
 count(*) appels, count(*) FILTER (WHERE method <> 'GET') ecritures, count(*) FILTER (WHERE status_code >= 400) erreurs
FROM s GROUP BY 1, 2 ORDER BY 1, 2;

\echo == ECRITURES ET ERREURS
WITH u AS (SELECT id, row_number() OVER (ORDER BY created_at) n FROM users)
SELECT n, method || ' ' || regexp_replace(path, '[0-9a-f]{8}-[0-9a-f-]{27}', 'ID', 'g') action, status_code st, count(*),
 min(e.created_at)::timestamp(0) premier, max(e.created_at)::timestamp(0) dernier
FROM api_events e JOIN u ON u.id = e.user_id
WHERE n <> ALL (string_to_array(:'exclure', ',')::int[]) AND e.created_at > now() - make_interval(days => :jours)
 AND (method <> 'GET' OR status_code >= 400)
GROUP BY 1, 2, 3 ORDER BY 1, 5;

\echo == ECRANS (testeurs distincts par route lue)
WITH u AS (SELECT id, row_number() OVER (ORDER BY created_at) n FROM users)
SELECT regexp_replace(path, '[0-9a-f]{8}-[0-9a-f-]{27}', 'ID', 'g') route, count(DISTINCT n) testeurs, count(*) appels,
 round(percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms)::numeric) p95_ms, string_agg(DISTINCT n::text, ',') qui
FROM api_events e JOIN u ON u.id = e.user_id
WHERE n <> ALL (string_to_array(:'exclure', ',')::int[]) AND e.created_at > now() - make_interval(days => :jours) AND method = 'GET'
GROUP BY 1 ORDER BY 2 DESC, 3 DESC LIMIT 60;
