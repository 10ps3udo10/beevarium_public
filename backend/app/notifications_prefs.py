"""Preferences de notification (docs/24) et jeton de desabonnement en un clic."""
import base64
import hashlib
import hmac
import json
from uuid import UUID

from sqlalchemy import text

from app.config import settings

TYPES = ("declaration", "cellules_royales", "resume_surveillance", "fin_traitement")

DEFAUTS = {
    "declaration": False,
    "cellules_royales": False,
    "resume_surveillance": False,
    "fin_traitement": False,
    "resume_frequence": "hebdo",
    "resume_jour": 1,
    "jours_sans_visite_saison": 21,
    "jours_sans_visite_hors_saison": 60,
    "declaration_faite_annee": None,
}


def preferences(user) -> dict:
    """Preferences completes : les cles absentes ou inconnues du JSON stocke prennent le defaut."""
    stockees = user.notifications or {}
    return {cle: stockees.get(cle, defaut) for cle, defaut in DEFAUTS.items()}


def _signature(user_id: UUID, type_: str) -> str:
    cle = settings.jwt_secret_key.encode()
    return hmac.new(cle, f"desabonnement:{user_id}:{type_}".encode(), hashlib.sha256).hexdigest()[:32]


def creer_jeton(user_id: UUID, type_: str) -> str:
    brut = f"{user_id}:{type_}:{_signature(user_id, type_)}"
    return base64.urlsafe_b64encode(brut.encode()).decode().rstrip("=")


def lire_jeton(jeton: str) -> tuple[UUID, str] | None:
    """(user_id, type) si le jeton est authentique, sinon None."""
    try:
        brut = base64.urlsafe_b64decode(jeton + "=" * (-len(jeton) % 4)).decode()
        user_txt, type_, signature = brut.split(":")
        user_id = UUID(user_txt)
    except (ValueError, UnicodeDecodeError):
        return None
    if type_ not in TYPES or not hmac.compare_digest(signature, _signature(user_id, type_)):
        return None
    return user_id, type_


def fusionner(db, user, modifications: dict) -> None:
    """Fusionne des cles dans `users.notifications` en un seul UPDATE (pas de lecture puis ecriture)."""
    db.execute(
        text("UPDATE users SET notifications = COALESCE(notifications, '{}'::jsonb) || CAST(:patch AS jsonb) WHERE id = :id"),
        {"patch": json.dumps(modifications), "id": user.id},
    )
    db.commit()
    db.refresh(user)
