"""Historique des mouvements de colonies (registre d'elevage).

Ecriture unique, dans la transaction de l'appelant (sans commit). Les noms de
ruche et de rucher sont copies pour rester lisibles apres renommage ou suppression.
"""
from sqlalchemy.orm import Session

from app import models


def enregistrer_mouvement(
    db: Session,
    ruche: models.Ruche,
    origine: models.Rucher | None,
    destination: models.Rucher | None,
    type_mouvement: str,
) -> models.MouvementRuche:
    mouvement = models.MouvementRuche(
        user_id=ruche.user_id,
        ruche_id=ruche.id,
        ruche_identifiant=ruche.identifiant_personnalise,
        rucher_origine_id=origine.id if origine else None,
        rucher_origine_nom=origine.nom if origine else None,
        rucher_destination_id=destination.id if destination else None,
        rucher_destination_nom=destination.nom if destination else None,
        type_mouvement=type_mouvement,
    )
    db.add(mouvement)
    return mouvement


def enregistrer_changement(db: Session, ruche: models.Ruche, rucher_avant_id, atelier_avant: bool) -> None:
    """Compare l'emplacement avant/apres sur une ruche modifiee ; rien si inchange."""
    if ruche.rucher_id == rucher_avant_id and bool(ruche.is_at_atelier) == bool(atelier_avant):
        return
    if ruche.is_at_atelier:
        if atelier_avant:
            return
        type_mouvement = "vers_atelier"
    elif atelier_avant:
        type_mouvement = "depuis_atelier"
    else:
        type_mouvement = "deplacement"
    origine = db.get(models.Rucher, rucher_avant_id) if rucher_avant_id else None
    destination = db.get(models.Rucher, ruche.rucher_id) if ruche.rucher_id else None
    enregistrer_mouvement(db, ruche, origine, destination, type_mouvement)
