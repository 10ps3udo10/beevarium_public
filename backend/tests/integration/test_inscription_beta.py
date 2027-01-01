"""Fermeture des inscriptions a la beta (BETA_MAX_COMPTES) : en memoire, SQLite."""

import os
import sys

import pytest
from fastapi import HTTPException, Request, Response
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

auth = pytest.importorskip("app.routers.auth", exc_type=ImportError)
from app import models, schemas  # noqa: E402


@pytest.fixture()
def db():
    engine = create_engine("sqlite://")
    # Verrou consultatif propre a PostgreSQL : sans effet ici.
    event.listen(engine, "connect", lambda c, _: c.create_function("pg_advisory_xact_lock", 1, lambda n: None))
    models.Base.metadata.create_all(engine, tables=[models.User.__table__, models.Atelier.__table__])
    with Session(engine) as session:
        session.add_all([
            models.User(email="admin@example.com", password_hash="x", is_admin=True),
            models.User(email="a@example.com", password_hash="x"),
        ])
        session.commit()
        yield session


def _inscrire(db, email: str):
    payload = schemas.UserCreate(email=email, password="motdepasse123")
    request = Request({"type": "http", "headers": [], "client": ("127.0.0.1", 1)})
    return auth.register(payload, Response(), request, db)


def test_limite_atteinte_ferme_les_inscriptions(db, monkeypatch) -> None:
    monkeypatch.setattr(auth.settings, "beta_max_comptes", 2)
    # L'administrateur ne compte pas : il reste une place.
    assert auth.etat_inscription(db).ouverte is True
    _inscrire(db, "b@example.com")
    assert auth.etat_inscription(db).ouverte is False
    with pytest.raises(HTTPException) as refus:
        _inscrire(db, "c@example.com")
    assert refus.value.status_code == 403
    assert db.query(models.User).count() == 3


def test_sans_limite_par_defaut(db, monkeypatch) -> None:
    monkeypatch.setattr(auth.settings, "beta_max_comptes", 0)
    assert auth.etat_inscription(db).ouverte is True
    _inscrire(db, "b@example.com")


@pytest.mark.parametrize("beta", [True, False])
def test_origine_beta_suit_la_config_serveur_et_pas_le_client(db, monkeypatch, beta) -> None:
    monkeypatch.setattr(auth.settings, "beta_max_comptes", 0)
    monkeypatch.setattr(auth.settings, "beta_new_users_premium", beta)
    payload = schemas.UserCreate.model_validate(
        {"email": "d@example.com", "password": "motdepasse123", "premium_beta": not beta}
    )
    request = Request({"type": "http", "headers": [], "client": ("127.0.0.1", 1)})
    auth.register(payload, Response(), request, db)
    assert db.query(models.User).filter_by(email="d@example.com").one().premium_beta is beta
