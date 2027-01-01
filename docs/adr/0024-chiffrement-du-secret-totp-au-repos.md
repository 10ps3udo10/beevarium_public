# ADR 0024 : Chiffrement du secret TOTP au repos

- Date : 2026-12-23
- Statut : Propose (code livre, activation par le concepteur)
- Complete : [ADR 0018](0018-double-authentification-totp-et-role-administrateur.md)

## Contexte

L'ADR 0018 stockait `users.mfa_secret` en clair faute de dependance de chiffrement. `cryptography` est desormais une dependance acceptee (`backend/requirements.txt`).

## Decision

- Reglage optionnel `TOTP_ENCRYPTION_KEY` (cle Fernet), vide par defaut. Avec une cle, tout nouveau secret est stocke `enc:v1:<jeton Fernet>` ; sans cle, il reste en clair (comportement inchange).
- Lecture : `enc:v1:` est dechiffre ; une valeur en clair est lue telle quelle (compatibilite, migration progressive). Valeur chiffree sans cle ou avec une mauvaise cle : la verification MFA est refusee (503 « Verification MFA indisponible »), l'erreur est journalisee sans secret.
- Aucune migration de schema : la colonne est `TEXT`.
- `python -m app.chiffrer_totp [--a-blanc]` chiffre les secrets existants (idempotent, refuse de tourner sans cle, n'affiche aucun secret).
- Le secret n'est jamais exporte (export RGPD), chiffre ou non.

## Consequences

- La cle vit dans `.env.target`, a cote de `JWT_SECRET_KEY` mais separee de la base et des sauvegardes de la base : une fuite de la seule base ne suffit plus a generer des codes. Une fuite du serveur entier (base et `.env`) reste couverte par rien.
- **Perdre la cle rend la MFA inutilisable** pour les comptes chiffres (reinitialisation manuelle en base) : la cle doit etre sauvegardee hors du VPS.
- Pas de rotation de cle automatisee (prefixe `v1` reserve pour une evolution).

## Sources

`backend/app/totp_secret.py`, `backend/app/chiffrer_totp.py`, `backend/app/mfa.py`, `docs/06-exploitation.md` (section 12).
