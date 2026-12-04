"""Export du registre d'elevage en tableur (lot R-D, Premium).

Aide a la tenue du registre : l'apiculteur le produit et en reste responsable,
aucune garantie de conformite n'est donnee.
"""
from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app import models, registre_elevage, schemas
from app.database import get_db
from app.ownership import get_owned_ruche, get_owned_rucher
from app.security import get_current_user


router = APIRouter(prefix="/registres", tags=["registres"])

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _require_premium(user: models.User) -> None:
    if not user.is_premium:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Fonction reservee aux comptes premium")


@router.get("/elevage/controle", response_model=schemas.RegistreControleResponse)
def controle_registre(current_user: models.User = Depends(get_current_user)):
    _require_premium(current_user)
    return schemas.RegistreControleResponse(champs_manquants=registre_elevage.champs_manquants(current_user), mention=registre_elevage.MENTION)


@router.get("/elevage")
def export_registre_elevage(
    rucher_id: UUID | None = None,
    ruche_id: UUID | None = None,
    du: date | None = None,
    au: date | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _require_premium(current_user)
    rucher = get_owned_rucher(db, rucher_id, current_user.id) if rucher_id is not None else None
    ruche = get_owned_ruche(db, ruche_id, current_user.id) if ruche_id is not None else None
    debut, fin = registre_elevage.periode_par_defaut(du, au)
    if debut > fin:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="La date de debut doit preceder la date de fin")
    contenu = registre_elevage.construire_registre(db, current_user, rucher=rucher, ruche=ruche, du=debut, au=fin)
    return Response(
        content=contenu,
        media_type=XLSX,
        headers={
            "Content-Disposition": f'attachment; filename="registre-elevage-{date.today().isoformat()}.xlsx"',
            "Cache-Control": "no-store",
        },
    )
