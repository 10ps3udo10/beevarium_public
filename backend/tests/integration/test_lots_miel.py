"""Lots de miel et registre de production (lot R-E)."""

import io
import os
import random

import requests
from openpyxl import load_workbook

API_BASE_URL = os.getenv("BEEVARIUM_API_URL", "http://localhost:8000").rstrip("/")


def _user() -> dict[str, str]:
    email = f"lots{random.randint(10**8, 10**9)}@example.com"
    response = requests.post(f"{API_BASE_URL}/auth/register", json={"email": email, "password": "motdepasse123", "is_premium": True}, timeout=10)
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _rucher(headers: dict, nom: str = "Rucher L", count: int = 2, prefix: str = "H") -> list[str]:
    body = {"rucher": {"nom": nom}, "ruches": [{"identifiant_personnalise": f"{prefix}{i}"} for i in range(1, count + 1)]}
    created = requests.post(f"{API_BASE_URL}/ruchers/creation-rapide", headers=headers, json=body, timeout=15)
    assert created.status_code == 201, created.text
    hives = requests.get(f"{API_BASE_URL}/ruches", headers=headers, params={"rucher_id": created.json()["rucher"]["id"]}, timeout=10).json()
    return [h["id"] for h in sorted(hives, key=lambda h: h["identifiant_personnalise"])]


def _lot(headers: dict, **extra):
    body = {"date_extraction": "2026-07-10", "type_miel": " Toutes fleurs ", **extra}
    return requests.post(f"{API_BASE_URL}/lots-miel", headers=headers, json=body, timeout=10)


def _recolte(headers: dict, ruche_id: str, poids: float, **extra):
    return requests.post(f"{API_BASE_URL}/recoltes", headers=headers, json={"ruche_id": ruche_id, "poids_miel_kg": poids, **extra}, timeout=10)


def test_lot_numero_auto_doublon_et_calcules() -> None:
    headers = _user()
    hives = _rucher(headers)
    premier = _lot(headers)
    assert premier.status_code == 201, premier.text
    assert premier.json()["numero"] == "2026-01" and premier.json()["type_miel"] == "Toutes fleurs"
    assert _lot(headers, date_extraction="2026-08-01").json()["numero"] == "2026-02"
    assert _lot(headers, date_extraction="2025-08-01").json()["numero"] == "2025-01"
    assert _lot(headers, numero="2026-01").status_code == 409

    lot_id = premier.json()["id"]
    assert _recolte(headers, hives[0], 10.5, lot_id=lot_id).status_code == 201
    assert _recolte(headers, hives[1], 4, lot_id=lot_id).status_code == 201
    lot = requests.get(f"{API_BASE_URL}/lots-miel/{lot_id}", headers=headers, timeout=10).json()
    assert lot["nombre_recoltes"] == 2 and lot["poids_recoltes_kg"] == 14.5 and lot["ruchers"] == ["Rucher L"]
    listing = requests.get(f"{API_BASE_URL}/lots-miel", headers=headers, timeout=10).json()
    assert [item["numero"] for item in listing] == ["2026-02", "2026-01", "2025-01"]
    assert requests.get(f"{API_BASE_URL}/lots-miel/suggestions", headers=headers, timeout=10).json() == ["Toutes fleurs"]

    updated = requests.put(f"{API_BASE_URL}/lots-miel/{lot_id}", headers=headers, json={"numero": "2026-02", "date_extraction": "2026-07-10", "poids_kg": 20}, timeout=10)
    assert updated.status_code == 409


def test_lot_isolation_entre_comptes() -> None:
    owner, other = _user(), _user()
    lot_id = _lot(owner).json()["id"]
    other_hives = _rucher(other, prefix="X")
    assert _recolte(other, other_hives[0], 3, lot_id=lot_id).status_code == 404
    url = f"{API_BASE_URL}/lots-miel/{lot_id}"
    assert requests.get(url, headers=other, timeout=10).status_code == 404
    assert requests.put(url, headers=other, json={"numero": "Z", "date_extraction": "2026-07-10"}, timeout=10).status_code == 404
    assert requests.delete(url, headers=other, timeout=10).status_code == 404
    assert requests.get(f"{API_BASE_URL}/lots-miel", headers=other, timeout=10).json() == []


def test_recolte_survit_a_la_ruche_et_au_lot_et_export() -> None:
    headers = _user()
    hives = _rucher(headers)
    lot_id = _lot(headers).json()["id"]
    recolte = _recolte(headers, hives[0], 8, lot_id=lot_id)
    assert recolte.status_code == 201, recolte.text
    recolte_id = recolte.json()["id"]
    assert recolte.json()["ruche_identifiant"] == "H1" and recolte.json()["rucher_nom"] == "Rucher L"

    export = requests.get(f"{API_BASE_URL}/registres/elevage", headers=headers, timeout=30)
    assert export.status_code == 200, export.text
    wb = load_workbook(io.BytesIO(export.content))
    assert "Lots de miel" in wb.sheetnames and "Recoltes" in wb.sheetnames
    assert [c.value for c in wb["Recoltes"][2]][1:] == ["H1", "Rucher L", 8, "2026-01"]
    assert wb["Lots de miel"][2][5].value == 1

    assert requests.delete(f"{API_BASE_URL}/ruches/{hives[0]}", headers=headers, timeout=10).status_code in (200, 204)
    items = requests.get(f"{API_BASE_URL}/recoltes", headers=headers, timeout=10).json()
    assert len(items) == 1 and items[0]["ruche_id"] is None and items[0]["ruche_identifiant"] == "H1"
    assert requests.get(f"{API_BASE_URL}/recoltes/{recolte_id}", headers=headers, timeout=10).status_code == 200

    assert requests.delete(f"{API_BASE_URL}/lots-miel/{lot_id}", headers=headers, timeout=10).status_code == 204
    items = requests.get(f"{API_BASE_URL}/recoltes", headers=headers, timeout=10).json()
    assert len(items) == 1 and items[0]["lot_id"] is None
