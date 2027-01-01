"""Notifications push via FCM HTTP v1 (Android, et iOS par APNs derriere FCM).

Inactif tant que FCM_CREDENTIALS_FILE et FCM_PROJECT_ID sont vides : aucun appel reseau.
Le corps d'une notification reste generique (pas de donnees apicoles sensibles) ; `donnees`
ne porte que des identifiants. Un jeton n'est jamais journalise en entier.
"""

import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request

import jwt
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app import models
from app.config import settings

logger = logging.getLogger("beevarium.push")

_PORTEE = "https://www.googleapis.com/auth/firebase.messaging"
_acces: dict = {"jeton": "", "expire": 0.0}
_inactif_journalise = False


def push_actif() -> bool:
    return bool(settings.fcm_credentials_file and settings.fcm_project_id)


def _url_autorisee(url: str) -> str:
    """Seules les URL https sont appelees (http seulement en local, pour le faux serveur FCM des tests)."""
    partie = urllib.parse.urlsplit(url)
    if partie.scheme == "https" or (partie.scheme == "http" and partie.hostname in ("127.0.0.1", "localhost")):
        return url
    raise ValueError("URL FCM refusee : schema https attendu")


def _masque(jeton: str) -> str:
    return f"{jeton[:6]}..." if len(jeton) > 6 else "..."


def _jeton_acces() -> str:
    """Jeton OAuth2 du compte de service (assertion JWT RS256), garde jusqu'a son expiration."""
    if _acces["jeton"] and time.time() < _acces["expire"] - 60:
        return _acces["jeton"]
    with open(settings.fcm_credentials_file, encoding="utf-8") as fichier:
        compte = json.load(fichier)
    maintenant = int(time.time())
    uri = compte.get("token_uri", "https://oauth2.googleapis.com/token")
    assertion = jwt.encode(
        {"iss": compte["client_email"], "scope": _PORTEE, "aud": uri, "iat": maintenant, "exp": maintenant + 3600},
        compte["private_key"],
        algorithm="RS256",
    )
    corps = urllib.parse.urlencode(
        {"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion}
    ).encode()
    requete = urllib.request.Request(_url_autorisee(uri), data=corps)
    # Schema verifie par _url_autorisee (https, ou http local pour les tests).
    with urllib.request.urlopen(requete, timeout=10) as reponse:  # nosec B310
        donnees = json.load(reponse)
    _acces["jeton"] = donnees["access_token"]
    _acces["expire"] = time.time() + int(donnees.get("expires_in", 3600))
    return _acces["jeton"]


def _envoyer_un(acces: str, jeton: str, titre: str, corps: str, donnees: dict) -> str:
    """Renvoie 'ok', 'invalide' (jeton a supprimer) ou 'erreur'."""
    message = {"message": {"token": jeton, "notification": {"title": titre, "body": corps},
                           "data": {k: str(v) for k, v in donnees.items()}}}
    try:
        url = _url_autorisee(f"{settings.fcm_base_url}/v1/projects/{settings.fcm_project_id}/messages:send")
    except ValueError:
        logger.warning("Push : FCM_BASE_URL refusee (schema https attendu)")
        return "erreur"
    requete = urllib.request.Request(
        url,
        data=json.dumps(message).encode(),
        headers={"Authorization": f"Bearer {acces}", "Content-Type": "application/json"},
    )
    try:
        # Schema verifie par _url_autorisee (https, ou http local pour les tests).
        with urllib.request.urlopen(requete, timeout=10):  # nosec B310
            return "ok"
    except urllib.error.HTTPError as erreur:
        detail = erreur.read().decode(errors="replace")
        # Un 404 seul (projet FCM errone, par exemple) n'invalide pas le jeton.
        if "UNREGISTERED" in detail:
            return "invalide"
        logger.warning("FCM refuse l'envoi (%s) pour %s", erreur.code, _masque(jeton))
    except (urllib.error.URLError, TimeoutError, OSError) as erreur:
        logger.warning("FCM injoignable (%s) pour %s", type(erreur).__name__, _masque(jeton))
    return "erreur"


def envoyer_push(db: Session, user_id, titre: str, corps: str, donnees: dict | None = None) -> int:
    """Envoie la notification a tous les appareils du compte ; renvoie le nombre d'envois reussis."""
    global _inactif_journalise
    if not push_actif():
        if not _inactif_journalise:
            logger.info("Push inactif : FCM_CREDENTIALS_FILE ou FCM_PROJECT_ID non renseigne")
            _inactif_journalise = True
        return 0
    jetons = db.scalars(select(models.AppareilPush.jeton).where(models.AppareilPush.user_id == user_id)).all()
    if not jetons:
        return 0
    try:
        acces = _jeton_acces()
    except Exception as erreur:  # fichier illisible, OAuth refuse : pas d'envoi, l'appelant continue
        logger.warning("Push : jeton d'acces FCM indisponible (%s)", type(erreur).__name__)
        return 0
    envoyes, invalides = 0, []
    for jeton in jetons:
        resultat = _envoyer_un(acces, jeton, titre, corps, donnees or {})
        if resultat == "ok":
            envoyes += 1
        elif resultat == "invalide":
            invalides.append(jeton)
    if invalides:
        db.execute(delete(models.AppareilPush).where(models.AppareilPush.jeton.in_(invalides)))
        db.commit()
    return envoyes
