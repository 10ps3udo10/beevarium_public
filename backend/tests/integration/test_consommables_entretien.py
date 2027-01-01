"""Consommables (A36) et journal d'entretien du materiel (A37) : gratuits, tenus a la main."""

import os
import random

import pytest
import requests

API_BASE_URL = os.getenv("BEEVARIUM_API_URL", "http://localhost:8000").rstrip("/")


def _user() -> dict[str, str]:
    email = f"conso{random.randint(10**8, 10**9)}@example.com"
    response = requests.post(f"{API_BASE_URL}/auth/register", json={"email": email, "password": "motdepasse123", "is_premium": False}, timeout=10)
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _req(method: str, path: str, headers: dict, body=None):
    return requests.request(method, f"{API_BASE_URL}{path}", headers=headers, json=body, timeout=15)


CONSO = {"nom": "Sirop", "unite": "l", "quantite": "2.5"}
ENTREE = {"date_action": "2026-11-03", "action": "Desinfection", "materiel": "Hausses", "nombre": 12, "note": "flamme"}


def test_consommables_crud_et_decimales() -> None:
    headers = _user()
    created = _req("POST", "/consommables", headers, {**CONSO, "nom": "  Sirop "})
    assert created.status_code == 201, created.text
    assert created.json()["nom"] == "Sirop" and created.json()["quantite"] == "2.500"
    assert _req("POST", "/consommables", headers, {**CONSO, "nom": "sirop"}).status_code == 409
    assert _req("POST", "/consommables", headers, {"nom": "Candi", "unite": "kg"}).json()["quantite"] == "0.000"

    url = f"/consommables/{created.json()['id']}"
    for valeur in ("0.1", "0.2"):
        updated = _req("PUT", url, headers, {**CONSO, "quantite": valeur})
        assert updated.status_code == 200, updated.text
    assert updated.json()["quantite"] == "0.200"
    assert _req("PUT", url, headers, {**CONSO, "nom": "Candi"}).status_code == 409
    assert [c["nom"] for c in _req("GET", "/consommables", headers).json()] == ["Candi", "Sirop"]
    assert _req("DELETE", url, headers).status_code == 204
    assert [c["nom"] for c in _req("GET", "/consommables", headers).json()] == ["Candi"]


@pytest.mark.parametrize("champ, valeur", [
    ("quantite", "-0.001"), ("quantite", "1.2345"), ("quantite", "10000000"), ("quantite", "NaN"),
    ("quantite", None), ("unite", "tonne"), ("nom", "   "), ("nom", "x" * 101),
])
def test_consommables_bornes(champ, valeur) -> None:
    headers = _user()
    assert _req("POST", "/consommables", headers, {**CONSO, champ: valeur}).status_code == 422


def test_entretien_crud_et_bornes() -> None:
    headers = _user()
    created = _req("POST", "/journal-entretien", headers, ENTREE)
    assert created.status_code == 201, created.text
    minimal = _req("POST", "/journal-entretien", headers, {"date_action": "2026-12-01", "action": "Peinture", "materiel": "Toits", "note": " "})
    assert minimal.status_code == 201 and minimal.json()["nombre"] is None and minimal.json()["note"] is None
    assert [e["action"] for e in _req("GET", "/journal-entretien", headers).json()] == ["Peinture", "Desinfection"]
    for champ, valeur in (("nombre", 0), ("nombre", 1.5), ("action", " "), ("materiel", ""), ("date_action", None)):
        assert _req("POST", "/journal-entretien", headers, {**ENTREE, champ: valeur}).status_code == 422, champ
    url = f"/journal-entretien/{created.json()['id']}"
    updated = _req("PUT", url, headers, {**ENTREE, "nombre": 10})
    assert updated.status_code == 200 and updated.json()["nombre"] == 10
    assert _req("DELETE", url, headers).status_code == 204
    assert len(_req("GET", "/journal-entretien", headers).json()) == 1


def test_isolation_export_et_suppression_du_compte() -> None:
    owner, other = _user(), _user()
    conso = _req("POST", "/consommables", owner, CONSO).json()
    entree = _req("POST", "/journal-entretien", owner, ENTREE).json()
    for path, body, ressource in (("/consommables", CONSO, conso), ("/journal-entretien", ENTREE, entree)):
        url = f"{path}/{ressource['id']}"
        assert _req("PUT", url, other, body).status_code == 404
        assert _req("DELETE", url, other).status_code == 404
        assert _req("GET", path, other).json() == []
        assert requests.get(f"{API_BASE_URL}{path}", timeout=10).status_code in (401, 403)
        assert len(_req("GET", path, owner).json()) == 1
    # le meme nom reste libre pour un autre compte
    assert _req("POST", "/consommables", other, CONSO).status_code == 201

    donnees = _req("GET", "/users/me/export", owner).json()["donnees"]
    assert [c["id"] for c in donnees["consommables"]] == [conso["id"]] and donnees["consommables"][0]["quantite"] == 2.5
    assert [e["id"] for e in donnees["journal_entretien"]] == [entree["id"]]

    assert _req("DELETE", "/users/me", owner, {"password": "motdepasse123"}).status_code == 204
    assert len(_req("GET", "/consommables", other).json()) == 1
