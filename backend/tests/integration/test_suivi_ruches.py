"""GET /statistiques/suivi : points courants et derniere visite recente des ruches en rucher."""

from datetime import datetime, timedelta, timezone

import requests

from test_creation_rapide import API_BASE_URL, _user
from test_limite_ruches import _call, _rucher


def _hive(headers: dict, rucher_id: str, name: str) -> str:
    created = _call("POST", "/ruches", headers, identifiant_personnalise=name, rucher_id=rucher_id, format_ruche="dadant")
    assert created.status_code == 201, created.text
    return created.json()["id"]


def _visit(headers: dict, ruche_id: str, days_ago: int = 0, **body) -> None:
    date = (datetime.now(timezone.utc) - timedelta(days=days_ago)).isoformat()
    created = _call("POST", "/visites", headers, ruche_id=ruche_id, date_visite=date, **body)
    assert created.status_code == 201, created.text


def _suivi(headers: dict, **params) -> requests.Response:
    return requests.get(f"{API_BASE_URL}/statistiques/suivi", headers=headers, params=params, timeout=10)


def test_suivi_reports_recent_visit_and_current_points() -> None:
    headers = _user(premium=True)
    rucher_id = _rucher(headers, nom="Les Acacias")
    recent = _hive(headers, rucher_id, "S02")
    old_with_points = _hive(headers, rucher_id, "S01")
    old = _hive(headers, rucher_id, "S03")
    _hive(headers, rucher_id, "S04")  # jamais visitee, sans point
    dead = _hive(headers, rucher_id, "S05")

    actions = requests.get(f"{API_BASE_URL}/references/action-cadre", headers=headers, timeout=10).json()
    witness = next(a["id"] for a in actions if a["libelle"] == "Ajout cadre temoin")

    _visit(headers, recent, days_ago=10, hausse_presente=True, note_ruche=3)
    _visit(
        headers,
        recent,
        reine_vue=True,
        presence_ponte=False,
        etat_couvain="normal",
        reserves_nourriture="correct",
        cellules_royales=True,
        note_ruche=4,
        nombre_cadres_couvain=5,
        hausse_presente=False,
        points_surveiller={"cases": ["reine"], "libres": ["Toit a changer"]},
        mouvements_cadres=[{"ref_action_cadre_id": witness, "quantite": 1}],
        tags_ajoutes=["a nourrir"],
    )
    _visit(headers, old_with_points, days_ago=45, points_surveiller={"cases": ["couvain"], "libres": []})
    _visit(headers, old, days_ago=45, note_ruche=2)
    _visit(headers, dead, note_ruche=1)
    assert _call("POST", f"/ruches/{dead}/tags", headers, libelle="colonie morte").status_code == 201

    response = _suivi(headers)
    assert response.status_code == 200, response.text
    rows = response.json()
    assert [row["identifiant_personnalise"] for row in rows] == ["S01", "S02"]
    assert rows[0]["derniere_visite"] is None
    assert rows[0]["points"] == {"cases": ["couvain"], "libres": []}

    row = rows[1]
    assert (row["ruche_id"], row["rucher_id"], row["rucher_nom"], row["format_ruche"]) == (recent, rucher_id, "Les Acacias", "dadant")
    assert "a nourrir" in row["tags"]
    assert row["points"] == {"cases": ["reine"], "libres": ["Toit a changer"]}
    visit = row["derniere_visite"]
    assert visit.pop("date_visite")
    assert visit == {
        "reine_vue": True,
        "presence_ponte": False,
        "etat_couvain": "normal",
        "reserves_nourriture": "correct",
        "cellules_royales": True,
        "note_ruche": 4,
        "nombre_cadres_couvain": 5,
        "hausse_presente": False,
        "hausse_posee": False,
        "hausses_retirees": True,
        "cadre_temoin_ajoute": True,
        "transvasement": False,
        "tags_poses": ["a nourrir", "cellules royales"],
    }

    # Modification hors visite : memes points que la fiche ruche.
    assert _call("PUT", f"/ruches/{recent}/points", headers, cases=["nourriture"], libres=[]).status_code == 200
    assert _suivi(headers, rucher_id=rucher_id).json()[1]["points"] == {"cases": ["nourriture"], "libres": []}


def test_suivi_reports_added_super_and_transfer() -> None:
    headers = _user(premium=True)
    hive = _hive(headers, _rucher(headers), "H01")
    _visit(
        headers,
        hive,
        hausse_presente=True,
        mouvements_hausses=[{"quantite_delta": 1}],
        transvasement={"format_apres": "dadant", "provenance": "achat", "cadres_transferes": 6},
    )
    visit = _suivi(headers).json()[0]["derniere_visite"]
    assert visit["hausse_posee"] is True and visit["hausses_retirees"] is False
    assert visit["transvasement"] is True


def test_suivi_premiere_visite_sans_hausse_retiree() -> None:
    headers = _user(premium=True)
    hive = _hive(headers, _rucher(headers), "P01")
    _visit(headers, hive, hausse_presente=False, note_ruche=4)
    assert _suivi(headers).json()[0]["derniere_visite"]["hausses_retirees"] is False


def test_suivi_is_isolated_between_accounts() -> None:
    owner = _user(premium=False)
    rucher_id = _rucher(owner)
    _visit(owner, _hive(owner, rucher_id, "P01"), note_ruche=3)
    other = _user(premium=False)
    assert _suivi(other, rucher_id=rucher_id).status_code == 404
    assert _suivi(other).json() == []


def test_inscription_state_exposes_beta() -> None:
    state = requests.get(f"{API_BASE_URL}/auth/inscription", timeout=10).json()
    assert isinstance(state["beta"], bool) and isinstance(state["ouverte"], bool)
