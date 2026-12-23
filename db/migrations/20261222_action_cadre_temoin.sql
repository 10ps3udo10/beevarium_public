-- Actions de cadre « cadre temoin » (retour testeur du 2026-12-22 ; idempotent).
-- Le libelle commence par Ajout ou Retrait : le client en deduit le sens du mouvement de cadres.
INSERT INTO ref_action_cadre (libelle, is_system) VALUES
('Ajout cadre temoin', TRUE),
('Retrait cadre temoin', TRUE)
ON CONFLICT DO NOTHING;
