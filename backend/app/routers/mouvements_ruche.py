from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.ownership import get_owned_ruche, get_owned_rucher
from app.security import get_current_user


router = APIRouter(tags=["mouvements"])

LIMITE_MOUVEMENTS = 1000


@router.get("/ruches/{ruche_id}/mouvements", response_model=list[schemas.MouvementRucheResponse])
def list_mouvements_ruche(ruche_id: UUID, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    get_owned_ruche(db, ruche_id, current_user.id)
    return (
        db.query(models.MouvementRuche)
        .filter(models.MouvementRuche.user_id == current_user.id, models.MouvementRuche.ruche_id == ruche_id)
        .order_by(models.MouvementRuche.date_mouvement.desc(), models.MouvementRuche.created_at.desc())
        .limit(LIMITE_MOUVEMENTS)
        .all()
    )


@router.get("/mouvements-ruche", response_model=list[schemas.MouvementRucheResponse])
def list_mouvements(
    rucher_id: UUID | None = None,
    du: date | None = None,
    au: date | None = None,
    limit: int = Query(default=500, ge=1, le=LIMITE_MOUVEMENTS),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(models.MouvementRuche).filter(models.MouvementRuche.user_id == current_user.id)
    if rucher_id is not None:
        get_owned_rucher(db, rucher_id, current_user.id)
        query = query.filter(or_(models.MouvementRuche.rucher_origine_id == rucher_id, models.MouvementRuche.rucher_destination_id == rucher_id))
    if du is not None:
        query = query.filter(models.MouvementRuche.date_mouvement >= datetime.combine(du, time.min, tzinfo=timezone.utc))
    if au is not None:
        query = query.filter(models.MouvementRuche.date_mouvement < datetime.combine(au + timedelta(days=1), time.min, tzinfo=timezone.utc))
    return query.order_by(models.MouvementRuche.date_mouvement.desc(), models.MouvementRuche.created_at.desc()).limit(limit).all()
