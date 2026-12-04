"""Traitements detailles du registre sanitaire (lot R-C).

Une saisie = une ligne InterventionSanitaire par ruche, groupees par traitement_id.
L'historique survit a la suppression d'une ruche ou d'une visite grace a user_id et
aux copies (rucher, identifiant de ruche).
"""
import uuid
from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.ownership import get_owned_ruche, get_owned_rucher
from app.routers.ruches import _active_tag_filter, add_manual_tag
from app.security import get_current_user


router = APIRouter(prefix="/traitements", tags=["traitements"])

LIBELLE_VARROA = "Traitement varroa"
LIMITE_TRAITEMENTS = 1000


def _type_traitement(db: Session, user_id: UUID, type_id: UUID | None) -> models.RefTypeIntervention:
    query = db.query(models.RefTypeIntervention)
    if type_id is None:
        ref = query.filter(models.RefTypeIntervention.libelle == LIBELLE_VARROA, models.RefTypeIntervention.is_system.is_(True)).first()
    else:
        ref = query.filter(
            models.RefTypeIntervention.id == type_id,
            (models.RefTypeIntervention.is_system.is_(True)) | (models.RefTypeIntervention.user_id == user_id),
        ).first()
        if ref is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Type d'intervention introuvable")
    if ref is None or not ref.libelle.lower().startswith("traitement"):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Ce type d'intervention n'est pas un traitement")
    return ref


@router.post("", response_model=schemas.TraitementResponse, status_code=status.HTTP_201_CREATED)
def create_traitement(payload: schemas.TraitementCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    ref = _type_traitement(db, current_user.id, payload.type_intervention_id)
    ruches = [get_owned_ruche(db, ruche_id, current_user.id) for ruche_id in payload.ruche_ids]
    for ruche in ruches:
        if ruche.is_at_atelier:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"La ruche {ruche.identifiant_personnalise} est a l'atelier : un traitement se saisit au rucher")
    noms = {r.id: r.nom for r in db.query(models.Rucher).filter(models.Rucher.id.in_({r.rucher_id for r in ruches if r.rucher_id})).all()}
    traitement_id = uuid.uuid4()
    date_action = datetime.combine(payload.date_debut, time(12, 0), tzinfo=timezone.utc)
    lignes = []
    for ruche in ruches:
        ligne = models.InterventionSanitaire(
            user_id=current_user.id,
            traitement_id=traitement_id,
            ruche_id=ruche.id,
            ref_type_intervention_id=ref.id,
            date_action=date_action,
            details=payload.details,
            produit=payload.produit,
            substance_active=payload.substance_active,
            lot=payload.lot,
            quantite=payload.quantite,
            unite=payload.unite,
            date_debut=payload.date_debut,
            date_fin=payload.date_fin,
            ordonnance_ref=payload.ordonnance_ref,
            rucher_id=ruche.rucher_id,
            rucher_nom=noms.get(ruche.rucher_id),
            ruche_identifiant=ruche.identifiant_personnalise,
        )
        db.add(ligne)
        lignes.append(ligne)
        # Meme mecanisme que les tags choisis en visite (effets metier, expiration, doublons).
        if ref.libelle == LIBELLE_VARROA:
            actif = (
                db.query(models.RucheTag.id)
                .filter(models.RucheTag.ruche_id == ruche.id, func.lower(models.RucheTag.libelle) == "traitement varroa", _active_tag_filter())
                .first()
            )
            if actif is None:
                add_manual_tag(db, ruche, current_user.id, "traitement varroa")
    db.commit()
    return _grouper(db, lignes)[0]


def _grouper(db: Session, lignes: list[models.InterventionSanitaire]) -> list[schemas.TraitementResponse]:
    """Une entree par traitement_id ; une ligne sans traitement_id (visite) reste seule."""
    types = {t.id: t.libelle for t in db.query(models.RefTypeIntervention).filter(models.RefTypeIntervention.id.in_({l.ref_type_intervention_id for l in lignes if l.ref_type_intervention_id})).all()}
    groupes: dict = {}
    for ligne in lignes:
        cle = ligne.traitement_id or ligne.id
        entree = groupes.get(cle)
        if entree is None:
            entree = groupes[cle] = schemas.TraitementResponse(
                traitement_id=ligne.traitement_id,
                intervention_id=None if ligne.traitement_id else ligne.id,
                type_intervention=types.get(ligne.ref_type_intervention_id),
                date_action=ligne.date_action,
                produit=ligne.produit,
                substance_active=ligne.substance_active,
                lot=ligne.lot,
                quantite=ligne.quantite,
                unite=ligne.unite,
                date_debut=ligne.date_debut,
                date_fin=ligne.date_fin,
                ordonnance_ref=ligne.ordonnance_ref,
                details=ligne.details,
                rucher_id=ligne.rucher_id,
                rucher_nom=ligne.rucher_nom,
            )
        entree.ruches.append(schemas.TraitementRucheResponse(ruche_id=ligne.ruche_id, identifiant=ligne.ruche_identifiant))
    return list(groupes.values())


@router.get("", response_model=list[schemas.TraitementResponse])
def list_traitements(
    rucher_id: UUID | None = None,
    ruche_id: UUID | None = None,
    du: date | None = None,
    au: date | None = None,
    limit: int = Query(default=200, ge=1, le=LIMITE_TRAITEMENTS),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    I = models.InterventionSanitaire
    query = db.query(I).filter(I.user_id == current_user.id)
    if rucher_id is not None:
        get_owned_rucher(db, rucher_id, current_user.id)
        query = query.filter(I.rucher_id == rucher_id)
    if ruche_id is not None:
        get_owned_ruche(db, ruche_id, current_user.id)
        query = query.filter(I.ruche_id == ruche_id)
    if du is not None:
        query = query.filter(I.date_action >= datetime.combine(du, time.min, tzinfo=timezone.utc))
    if au is not None:
        query = query.filter(I.date_action < datetime.combine(au + timedelta(days=1), time.min, tzinfo=timezone.utc))
    # Limite appliquee apres regroupement (une saisie = une entree) ; marge pour les grosses saisies.
    lignes = query.order_by(I.date_action.desc(), I.id).limit(limit * 50).all()
    return _grouper(db, lignes)[:limit]


@router.get("/suggestions", response_model=list[schemas.TraitementSuggestion])
def suggestions_traitements(current_user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.is_premium:
        return []
    I = models.InterventionSanitaire
    lignes = (
        db.query(I)
        .filter(I.user_id == current_user.id, I.produit.is_not(None))
        .order_by(I.date_action.desc(), I.id)
        .limit(500)
        .all()
    )
    vus: dict = {}
    for ligne in lignes:
        vus.setdefault(ligne.produit.lower(), schemas.TraitementSuggestion(produit=ligne.produit, substance_active=ligne.substance_active, lot=ligne.lot, unite=ligne.unite))
    return list(vus.values())[:20]
