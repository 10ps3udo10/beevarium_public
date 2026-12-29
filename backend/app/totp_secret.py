"""Chiffrement au repos du secret TOTP (Fernet), actif seulement si TOTP_ENCRYPTION_KEY est definie."""

from cryptography.fernet import Fernet, InvalidToken

from app.config import settings

PREFIXE = "enc:v1:"


class SecretTotpIllisible(Exception):
    """Valeur chiffree impossible a lire (cle absente ou incorrecte). Le message ne contient aucun secret."""


def est_chiffre(valeur: str) -> bool:
    return valeur.startswith(PREFIXE)


def chiffrer(secret: str, cle: str | None = None) -> str:
    cle = settings.totp_encryption_key if cle is None else cle
    if not cle:
        return secret
    return PREFIXE + Fernet(cle.encode()).encrypt(secret.encode()).decode()


def dechiffrer(valeur: str, cle: str | None = None) -> str:
    if not est_chiffre(valeur):
        return valeur
    cle = settings.totp_encryption_key if cle is None else cle
    if not cle:
        raise SecretTotpIllisible("secret TOTP chiffre mais TOTP_ENCRYPTION_KEY est absente")
    try:
        return Fernet(cle.encode()).decrypt(valeur[len(PREFIXE) :].encode()).decode()
    except (InvalidToken, ValueError) as exc:
        raise SecretTotpIllisible("secret TOTP chiffre illisible avec TOTP_ENCRYPTION_KEY (mauvaise cle ?)") from exc
