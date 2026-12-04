"""Traitements detailles du registre sanitaire (lot R-C)."""

import os
import random
from datetime import date

import requests

API_BASE_URL = os.getenv("BEEVARIUM_API_URL", "http://localhost:8000").rstrip("/")
TODAY = date.today().isoformat()


def _user(premium: bool = True) -> dict[str, str]:
    email = f"trait{random.randint(10**8, 10**9)}@example.com"
    response = requests.post(
        f"{API_BASE_URL}/auth/register", json={"email": email, "password": "motdepasse123", "is_premium": premium}, timeout=10
    )
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _rucher(headers: dict, nom: str = "Rucher T", count: int = 3, prefix: str = "H") -> tuple[str, list[str]]:
    body = {"rucher": {"nom": nom}, "ruches": [{"identifiant_personnalise": f"{prefix}{i}"} for i in range(1, count + 1)]}
    created = requests.post(f"{API_BASE_URL}/ruchers/creation-rapide", headers=headers, json=body, timeout=15)
    assert created.status_code == 201, created.text
    rucher_id = created.json()["rucher"]["id"]
    hives = requests.get(f"{API_BASE_URL}/ruches", headers=headers, params={"rucher_id": rucher_id}, timeout=10).json()
    return rucher_id, [h["id"] for h in sorted(hives, key=lambda h: h["identifiant_personnalise"])]


def _traiter(headers: dict, ruche_ids: list[str], **extra):
    body = {"ruche_ids": ruche_ids, "produit": "Apivar", "date_debut": TODAY, **extra}
    return requests.post(f"{API_BASE_URL}/traitements", headers=headers, json=body, timeout=10)


def _list(headers: dict, **params):
    response = requests.get(f"{API_BASE_URL}/traitements", headers=headers, params=params, timeout=10)
    assert response.status_code == 200, response.text
    return response.json()


def _tags(headers: dict, ruche_id: str) -> list[str]:
    return [t["libelle"] for t in requests.get(f"{API_BASE_URL}/ruches/{ruche_id}/tags", headers=headers, timeout=10).json()]


def test_targeted_treatment_on_one_hive_of_three_then_all() -> None:
    headers = _user()
    rucher_id, hives = _rucher(headers)
    created = _traiter(headers, [hives[1]], lot="L42", quantite="2.5", unite="lanières", substance_active="amitraze", ordonnance_ref="ORD-1", date_fin=TODAY)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["produit"] == "Apivar" and body["lot"] == "L42" and body["rucher_nom"] == "Rucher T"
    assert [r["identifiant"] for r in body["ruches"]] == ["H2"]
    assert "traitement varroa" in _tags(headers, hives[1])
    assert "traitement varroa" not in _tags(headers, hives[0])

    everything = _traiter(headers, hives, produit="Acide oxalique")
    assert everything.status_code == 201, everything.text
    assert len(everything.json()["ruches"]) == 3
    # Tag deja pose sur H2 : pas de doublon.
    assert _tags(headers, hives[1]).count("traitement varroa") == 1

    listing = _list(headers, rucher_id=rucher_id)
    assert len(listing) == 2 and {e["produit"] for e in listing} == {"Apivar", "Acide oxalique"}
    assert len(_list(headers, ruche_id=hives[1])) == 2
    assert len(_list(headers, ruche_id=hives[0])) == 1
    assert _list(headers, du="2000-01-01", au="2000-01-02") == []
    assert len(_list(headers, limit=1)) == 1


def test_treatment_rejects_other_account_atelier_and_invalid_payloads() -> None:
    owner, other = _user(), _user()
    _, hives = _rucher(owner)
    _, other_hives = _rucher(other, nom="Autre", prefix="X")

    foreign = _traiter(owner, [hives[0], other_hives[0]])
    assert foreign.status_code == 404
    assert _list(owner) == [] and _list(other) == []

    moved = requests.put(
        f"{API_BASE_URL}/ruches/{hives[2]}", headers=owner,
        json={"identifiant_personnalise": "H3", "is_at_atelier": True}, timeout=10,
    )
    assert moved.status_code == 200, moved.text
    assert _traiter(owner, [hives[0], hives[2]]).status_code == 409
    assert _list(owner) == []

    assert _traiter(owner, [hives[0]], produit="   ").status_code == 422
    assert _traiter(owner, [hives[0]], date_fin="2000-01-01").status_code == 422
    assert _traiter(owner, [hives[0]], quantite=-1).status_code == 422
    assert _traiter(owner, []).status_code == 422
    assert _traiter(owner, [hives[0], hives[0]]).status_code == 422
    assert _list(owner) == []

    # Ownership des filtres.
    other_rucher, _ = _rucher(other, nom="Autre 2", prefix="Y")
    assert requests.get(f"{API_BASE_URL}/traitements", headers=owner, params={"rucher_id": other_rucher}, timeout=10).status_code == 404
    assert requests.get(f"{API_BASE_URL}/traitements", headers=owner, params={"ruche_id": other_hives[0]}, timeout=10).status_code == 404


def test_treatment_types_and_varroa_tag_only_for_varroa() -> None:
    headers = _user()
    _, hives = _rucher(headers)
    refs = requests.get(f"{API_BASE_URL}/references/type-intervention", headers=headers, timeout=10).json()
    by_label = {r["libelle"]: r["id"] for r in refs}
    nosema = _traiter(headers, [hives[0]], type_intervention_id=by_label["Traitement nosemose"])
    assert nosema.status_code == 201, nosema.text
    assert nosema.json()["type_intervention"] == "Traitement nosemose"
    assert "traitement varroa" not in _tags(headers, hives[0])
    assert _traiter(headers, [hives[0]], type_intervention_id=by_label["Nourrissement"]).status_code == 422
    assert _traiter(headers, [hives[0]], type_intervention_id="00000000-0000-0000-0000-000000000000").status_code == 404


def test_history_survives_visit_and_hive_deletion_and_legacy_visit_lines_listed() -> None:
    headers = _user()
    rucher_id, hives = _rucher(headers, nom="Historique")
    assert _traiter(headers, [hives[0], hives[1]], lot="LOT-H").status_code == 201

    # Ligne creee par une visite (sans traitement_id).
    refs = requests.get(f"{API_BASE_URL}/references/type-intervention", headers=headers, timeout=10).json()
    varroa = next(r["id"] for r in refs if r["libelle"] == "Traitement varroa")
    visit = requests.post(
        f"{API_BASE_URL}/visites", headers=headers,
        json={"ruche_id": hives[2], "note_ruche": 3, "interventions": [{"ref_type_intervention_id": varroa, "details": "Bande posee"}]},
        timeout=10,
    )
    assert visit.status_code == 201, visit.text
    entries = _list(headers, ruche_id=hives[2])
    assert len(entries) == 1 and entries[0]["traitement_id"] is None and entries[0]["details"] == "Bande posee"
    assert entries[0]["ruches"][0]["identifiant"] == "H3" and entries[0]["rucher_nom"] == "Historique"

    assert requests.delete(f"{API_BASE_URL}/visites/{visit.json()['id']}", headers=headers, timeout=10).status_code == 204
    assert len(_list(headers)) == 2  # la ligne de la visite survit

    assert requests.delete(f"{API_BASE_URL}/ruches/{hives[0]}", headers=headers, timeout=10).status_code == 204
    entries = _list(headers, rucher_id=rucher_id)
    group = next(e for e in entries if e["lot"] == "LOT-H")
    assert sorted(r["identifiant"] for r in group["ruches"]) == ["H1", "H2"]
    assert group["rucher_nom"] == "Historique"
    assert any(r["ruche_id"] is None for r in group["ruches"])

    export = requests.get(f"{API_BASE_URL}/users/me/export", headers=headers, timeout=10).json()
    lines = export["donnees"]["interventions_sanitaires"]
    assert len(lines) == 3
    sample = next(line for line in lines if line["ruche_id"] is None)
    for column in ("traitement_id", "produit", "lot", "date_debut", "rucher_nom", "ruche_identifiant", "ordonnance_ref"):
        assert column in sample
    assert sample["ruche_identifiant"] == "H1"


def test_suggestions_are_premium_only_and_most_recent_first() -> None:
    premium, free = _user(True), _user(False)
    for headers in (premium, free):
        _, hives = _rucher(headers)
        assert _traiter(headers, [hives[0]], produit="Apivar", date_debut="2026-01-10", lot="A1").status_code == 201
        assert _traiter(headers, [hives[0]], produit="Acide oxalique", date_debut="2026-03-10", unite="g", substance_active="oxalique").status_code == 201
        assert _traiter(headers, [hives[1]], produit="apivar", date_debut="2026-02-10").status_code == 201
    suggestions = requests.get(f"{API_BASE_URL}/traitements/suggestions", headers=premium, timeout=10)
    assert suggestions.status_code == 200
    assert [s["produit"] for s in suggestions.json()] == ["Acide oxalique", "apivar"]
    assert suggestions.json()[0]["unite"] == "g"
    free_response = requests.get(f"{API_BASE_URL}/traitements/suggestions", headers=free, timeout=10)
    assert free_response.status_code == 200 and free_response.json() == []
