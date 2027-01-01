"""Desabonnement en un clic des e-mails de notification (sans connexion, jeton signe).

Le GET n'affiche qu'une page de confirmation : les scanners de liens des messageries l'ouvrent
sans que l'utilisateur l'ait voulu. Seul le POST (formulaire de la page, ou RFC 8058
`List-Unsubscribe-Post` sans corps) desactive le type. Aucun style ni script en ligne (CSP).
"""
from datetime import timedelta
from html import escape
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from app import models
from app.database import get_db
from app.notifications_prefs import fusionner, lire_jeton
from app.rate_limit import anonymous_limiter

router = APIRouter(prefix="/notifications", tags=["notifications"])

_LIBELLES = {
    "declaration": "la declaration annuelle des ruches",
    "cellules_royales": "le controle des cellules royales",
    "resume_surveillance": "le resume des ruches a surveiller",
    "fin_traitement": "la fin de traitement varroa",
}
_EN_TETES = {"Cache-Control": "no-store"}


def _limiter(request: Request) -> None:
    cle = f"desabonner:{request.client.host if request.client else 'inconnu'}"
    if not anonymous_limiter.allow(cle, limit=60, window=timedelta(minutes=15)):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Reessayez plus tard")


def _page(titre: str, message: str, statut: int = 200, formulaire: str = "") -> HTMLResponse:
    html = (
        '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        f"<title>{titre}</title></head><body><h1>{titre}</h1><p>{message}</p>{formulaire}"
        '<p><a href="/app/">Ouvrir Beevarium</a></p></body></html>'
    )
    return HTMLResponse(html, status_code=statut, headers=_EN_TETES)


@router.get("/desabonner", response_class=HTMLResponse)
def confirmer_desabonnement(request: Request, jeton: str = Query(max_length=300)):
    _limiter(request)
    lu = lire_jeton(jeton)
    if lu is None:
        return _page("Lien invalide", "Ce lien de desabonnement n'est pas valide.", 400)
    formulaire = (
        f'<form method="post" action="/notifications/desabonner?jeton={escape(quote(jeton))}">'
        '<button type="submit">Confirmer le desabonnement</button></form>'
    )
    return _page("Desabonnement", f"Ne plus recevoir d'e-mail pour {_LIBELLES[lu[1]]} ?", formulaire=formulaire)


@router.post("/desabonner", response_class=HTMLResponse)
def desabonner(request: Request, jeton: str = Query(max_length=300), db: Session = Depends(get_db)):
    _limiter(request)
    lu = lire_jeton(jeton)
    user = db.get(models.User, lu[0]) if lu else None
    if lu is None or user is None:
        return _page("Lien invalide", "Ce lien de desabonnement n'est pas valide.", 400)
    fusionner(db, user, {lu[1]: False})
    return _page(
        "Desabonnement enregistre",
        f"Vous ne recevrez plus d'e-mail pour {_LIBELLES[lu[1]]}. "
        "Vous pouvez le reactiver a tout moment dans Mon compte > Notifications.",
    )
