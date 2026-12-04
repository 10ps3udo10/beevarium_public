"""Export tableur du registre d'elevage (lot R-D)."""

import io
import os
import random
from datetime import date

import requests
from openpyxl import load_workbook

API_BASE_URL = os.getenv("BEEVARIUM_API_URL", "http://localhost:8000").rstrip("/")
TODAY = date.today().isoformat()
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _user(premium: bool = True) -> dict[str, str]:
    email = f"registre{random.randint(10**8, 10**9)}@example.com"
    response = requests.post(
        f"{API_BASE_URL}/auth/register", json={"email": email, "password": "motdepasse123", "is_premium": premium}, timeout=10
    )
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _rucher(headers: dict, nom: str, prefix: str, count: int = 2) -> tuple[str, list[str]]:
    body = {"rucher": {"nom": nom}, "ruches": [{"identifiant_personnalise": f"{prefix}{i}"} for i in range(1, count + 1)]}
    created = requests.post(f"{API_BASE_URL}/ruchers/creation-rapide", headers=headers, json=body, timeout=15)
    assert created.status_code == 201, created.text
    rucher_id = created.json()["rucher"]["id"]
    hives = requests.get(f"{API_BASE_URL}/ruches", headers=headers, params={"rucher_id": rucher_id}, timeout=10).json()
    return rucher_id, [h["id"] for h in sorted(hives, key=lambda h: h["identifiant_personnalise"])]


def _export(headers: dict, **params):
    return requests.get(f"{API_BASE_URL}/registres/elevage", headers=headers, params=params, timeout=20)


def _classeur(response):
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith(XLSX)
    assert "registre-elevage-" in response.headers["content-disposition"]
    return load_workbook(io.BytesIO(response.content))


def _valeurs(feuille) -> list[list]:
    lignes = [[c.value for c in ligne] for ligne in feuille.iter_rows(min_row=2)]
    for ligne in lignes:
        while ligne and ligne[-1] is None:
            ligne.pop()
    return lignes


def test_export_reserved_to_premium() -> None:
    free = _user(premium=False)
    assert _export(free).status_code == 403
    assert requests.get(f"{API_BASE_URL}/registres/elevage/controle", headers=free, timeout=10).status_code == 403
    assert requests.get(f"{API_BASE_URL}/registres/elevage", timeout=10).status_code in (401, 403)


def test_export_contains_sections_mention_and_missing_fields() -> None:
    headers = _user()
    rucher_id, hives = _rucher(headers, "Rucher R", "R")
    controle = requests.get(f"{API_BASE_URL}/registres/elevage/controle", headers=headers, timeout=10).json()
    assert "SIRET" in controle["champs_manquants"] and "garantit pas" in controle["mention"]
    requests.patch(f"{API_BASE_URL}/users/me", headers=headers, json={"napi": "A1234567", "nom_exploitation": "=Miel"}, timeout=10)
    traitement = requests.post(
        f"{API_BASE_URL}/traitements", headers=headers,
        json={"ruche_ids": hives, "produit": "Apivar", "lot": "L1", "quantite": "2", "unite": "lanieres", "date_debut": TODAY}, timeout=10,
    )
    assert traitement.status_code == 201, traitement.text

    wb = _classeur(_export(headers))
    assert wb.sheetnames == ["Informations", "Ruchers", "Mouvements", "Traitements", "Mortalites", "Lots de miel", "Recoltes"]
    info = {ligne[0].value: ligne[1].value for ligne in wb["Informations"].iter_rows() if ligne[0].value}
    assert "ne garantit pas la conformite" in info["Mention"]
    assert "SIRET" in info["Informations manquantes"] and "NAPI" not in info["Informations manquantes"]
    assert info["Nom de l'exploitation"] == "=Miel"  # texte, jamais une formule
    assert next(c for l in wb["Informations"].iter_rows() for c in l if c.value == "=Miel").data_type == "s"
    assert [v[0] for v in _valeurs(wb["Ruchers"])] == ["Rucher R"]
    assert _valeurs(wb["Ruchers"])[0][-1] == 2
    trait = _valeurs(wb["Traitements"])
    assert len(trait) == 1 and trait[0][3] == "R1, R2" and trait[0][4] == 2 and trait[0][6] == "Apivar" and trait[0][8] == "L1"
    assert _valeurs(wb["Mortalites"]) == [["Aucune entree sur la periode."]]


def test_export_filters_scope_period_and_dead_colony() -> None:
    headers = _user()
    rucher_a, hives_a = _rucher(headers, "Rucher A", "A")
    _rucher_b, hives_b = _rucher(headers, "Rucher B", "B")
    requests.post(f"{API_BASE_URL}/traitements", headers=headers, json={"ruche_ids": hives_b, "produit": "Thymol", "date_debut": TODAY}, timeout=10)
    requests.post(f"{API_BASE_URL}/traitements", headers=headers, json={"ruche_ids": hives_a[:1], "produit": "Oxalique", "date_debut": TODAY}, timeout=10)
    tag = requests.post(f"{API_BASE_URL}/ruches/{hives_a[1]}/tags", headers=headers, json={"libelle": "colonie morte"}, timeout=10)
    assert tag.status_code in (200, 201), tag.text

    par_rucher = _classeur(_export(headers, rucher_id=rucher_a))
    assert [v[6] for v in _valeurs(par_rucher["Traitements"])] == ["Oxalique"]
    assert [v[0] for v in _valeurs(par_rucher["Ruchers"])] == ["Rucher A"]
    mortes = _valeurs(par_rucher["Mortalites"])
    assert len(mortes) == 1 and mortes[0][1] == "A2" and mortes[0][2] == "Rucher A"

    par_ruche = _classeur(_export(headers, ruche_id=hives_b[0]))
    assert [v[6] for v in _valeurs(par_ruche["Traitements"])] == ["Thymol"]

    ancien = _classeur(_export(headers, du="2000-01-01", au="2000-12-31"))
    assert _valeurs(ancien["Traitements"]) == [["Aucune entree sur la periode."]]
    assert _export(headers, du="2026-01-02", au="2026-01-01").status_code == 422


def test_export_ownership() -> None:
    owner = _user()
    other = _user()
    rucher_id, hives = _rucher(owner, "Rucher P", "P")
    assert _export(other, rucher_id=rucher_id).status_code == 404
    assert _export(other, ruche_id=hives[0]).status_code == 404
    requests.post(f"{API_BASE_URL}/traitements", headers=owner, json={"ruche_ids": hives, "produit": "Secret", "date_debut": TODAY}, timeout=10)
    wb = _classeur(_export(other))
    assert _valeurs(wb["Traitements"]) == [["Aucune entree sur la periode."]]
    assert _valeurs(wb["Ruchers"]) == [["Aucune entree sur la periode."]]
