"""Lots de miel (registre de production, lot R-E) : un lot = une extraction.

Les recoltes par ruche s'y rattachent si l'apiculteur garde le detail ; sinon le lot
porte seul son poids. Supprimer un lot conserve les recoltes (lot_id SET NULL).
"""
from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import extract, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.security import get_current_user


router = APIRouter(prefix="/lots-miel", tags=["lots-miel"])

NUMERO_PRIS = "Ce numero de lot existe deja"


def _get_owned_lot(db: Session, lot_id: UUID, user_id: UUID) -> models.LotMiel:
    lot = db.get(models.LotMiel, lot_id)
    if lot is None or lot.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lot introuvable")
    return lot


def _numero_propose(db: Session, user_id: UUID, jour: date) -> str:
    L = models.LotMiel
    n = db.query(func.count(L.id)).filter(L.user_id == user_id, extract("year", L.date_extraction) == jour.year).scalar() + 1
    pris = {numero for (numero,) in db.query(L.numero).filter(L.user_id == user_id)}
    while f"{jour.year}-{n:02d}" in pris:
        n += 1
    return f"{jour.year}-{n:02d}"


def _reponses(db: Session, lots: list[models.LotMiel]) -> list[schemas.LotMielResponse]:
    R = models.Recolte
    agregats = {}
    if lots:
        rows = (
            db.query(R.lot_id, func.count(R.id), func.coalesce(func.sum(R.poids_miel_kg), 0), func.array_agg(func.distinct(R.rucher_nom)))
            .filter(R.lot_id.in_([lot.id for lot in lots]))
            .group_by(R.lot_id)
            .all()
        )
        agregats = {lot_id: (nombre, float(poids), sorted(n for n in noms if n)) for lot_id, nombre, poids, noms in rows}
    reponses = []
    for lot in lots:
        nombre, poids, ruchers = agregats.get(lot.id, (0, 0.0, []))
        reponses.append(
            schemas.LotMielResponse(
                id=lot.id,
                numero=lot.numero,
                date_extraction=lot.date_extraction,
                type_miel=lot.type_miel,
                poids_kg=float(lot.poids_kg) if lot.poids_kg is not None else None,
                remarques=lot.remarques,
                nombre_recoltes=nombre,
                poids_recoltes_kg=poids,
                ruchers=ruchers,
            )
        )
    return reponses


def _enregistrer(db: Session, lot: models.LotMiel) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=NUMERO_PRIS)


@router.get("", response_model=list[schemas.LotMielResponse])
def list_lots(
    du: date | None = None,
    au: date | None = None,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    L = models.LotMiel
    query = db.query(L).filter(L.user_id == current_user.id)
    if du is not None:
        query = query.filter(L.date_extraction >= du)
    if au is not None:
        query = query.filter(L.date_extraction <= au)
    return _reponses(db, query.order_by(L.date_extraction.desc(), L.numero.desc()).all())


@router.get("/suggestions", response_model=list[str])
def suggestions_types(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    L = models.LotMiel
    rows = (
        db.query(L.type_miel)
        .filter(L.user_id == current_user.id, L.type_miel.is_not(None))
        .group_by(L.type_miel)
        .order_by(func.max(L.date_extraction).desc())
        .limit(20)
        .all()
    )
    return [type_miel for (type_miel,) in rows]


@router.post("", response_model=schemas.LotMielResponse, status_code=status.HTTP_201_CREATED)
def create_lot(payload: schemas.LotMielCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    donnees = payload.model_dump()
    donnees["numero"] = payload.numero or _numero_propose(db, current_user.id, payload.date_extraction)
    lot = models.LotMiel(user_id=current_user.id, **donnees)
    db.add(lot)
    _enregistrer(db, lot)
    db.refresh(lot)
    return _reponses(db, [lot])[0]


@router.get("/{lot_id}", response_model=schemas.LotMielResponse)
def get_lot(lot_id: UUID, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _reponses(db, [_get_owned_lot(db, lot_id, current_user.id)])[0]


@router.put("/{lot_id}", response_model=schemas.LotMielResponse)
def update_lot(lot_id: UUID, payload: schemas.LotMielUpdate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    lot = _get_owned_lot(db, lot_id, current_user.id)
    for field, value in payload.model_dump().items():
        setattr(lot, field, value)
    _enregistrer(db, lot)
    db.refresh(lot)
    return _reponses(db, [lot])[0]


@router.delete("/{lot_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lot(lot_id: UUID, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_get_owned_lot(db, lot_id, current_user.id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
