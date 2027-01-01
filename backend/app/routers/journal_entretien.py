"""Journal d'entretien du materiel par lot (A37) : sans lien avec le stock ni le registre d'elevage."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.security import get_current_user


router = APIRouter(prefix="/journal-entretien", tags=["journal-entretien"])


def _get_owned(db: Session, entree_id: UUID, user_id: UUID) -> models.EntretienMateriel:
    entree = db.get(models.EntretienMateriel, entree_id)
    if entree is None or entree.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entree introuvable")
    return entree


@router.get("", response_model=list[schemas.EntretienResponse])
def list_entrees(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    E = models.EntretienMateriel
    return db.query(E).filter(E.user_id == current_user.id).order_by(E.date_action.desc(), E.created_at.desc()).all()


@router.post("", response_model=schemas.EntretienResponse, status_code=status.HTTP_201_CREATED)
def create_entree(payload: schemas.EntretienPayload, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    entree = models.EntretienMateriel(user_id=current_user.id, **payload.model_dump())
    db.add(entree)
    db.commit()
    db.refresh(entree)
    return entree


@router.put("/{entree_id}", response_model=schemas.EntretienResponse)
def update_entree(entree_id: UUID, payload: schemas.EntretienPayload, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    entree = _get_owned(db, entree_id, current_user.id)
    for field, value in payload.model_dump().items():
        setattr(entree, field, value)
    db.commit()
    db.refresh(entree)
    return entree


@router.delete("/{entree_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entree(entree_id: UUID, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_get_owned(db, entree_id, current_user.id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
