"""Consommables tenus a la main (A36) : aucune deduction automatique, sans lien avec le materiel d'atelier."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.security import get_current_user


router = APIRouter(prefix="/consommables", tags=["consommables"])


def _get_owned(db: Session, consommable_id: UUID, user_id: UUID) -> models.Consommable:
    ligne = db.get(models.Consommable, consommable_id)
    if ligne is None or ligne.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Consommable introuvable")
    return ligne


def _enregistrer(db: Session, ligne: models.Consommable) -> models.Consommable:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ce consommable existe deja")
    db.refresh(ligne)
    return ligne


@router.get("", response_model=list[schemas.ConsommableResponse])
def list_consommables(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    C = models.Consommable
    return db.query(C).filter(C.user_id == current_user.id).order_by(func.lower(C.nom)).all()


@router.post("", response_model=schemas.ConsommableResponse, status_code=status.HTTP_201_CREATED)
def create_consommable(payload: schemas.ConsommablePayload, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    ligne = models.Consommable(user_id=current_user.id, **payload.model_dump())
    db.add(ligne)
    return _enregistrer(db, ligne)


@router.put("/{consommable_id}", response_model=schemas.ConsommableResponse)
def update_consommable(consommable_id: UUID, payload: schemas.ConsommablePayload, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    ligne = _get_owned(db, consommable_id, current_user.id)
    for field, value in payload.model_dump().items():
        setattr(ligne, field, value)
    return _enregistrer(db, ligne)


@router.delete("/{consommable_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_consommable(consommable_id: UUID, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_get_owned(db, consommable_id, current_user.id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
