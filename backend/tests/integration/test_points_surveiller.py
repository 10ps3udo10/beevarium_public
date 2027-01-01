"""Points a surveiller (A35) : saisis avec la visite, remplaces a la suivante, modifiables hors visite."""

from datetime import datetime, timedelta, timezone
from uuid import uuid4

import requests

from test_api_integration import API_BASE_URL, _auth_headers, _create_rucher_and_hive, _rand_email, _register_user


VIDE = {"cases": [], "libres": []}


def _setup():
    headers = _auth_headers(_register_user(_rand_email("points"), prenom="Points")["access_token"])
    _, ruche_id = _create_rucher_and_hive(headers, "PTS-1")
    return headers, ruche_id


def _il_y_a(jours: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=jours)).isoformat()


def _visite(headers, ruche_id, cle=None, **extra):
    response = requests.post(
        f"{API_BASE_URL}/visites",
        headers={**headers, **({"Idempotency-Key": cle} if cle else {})},
        json={"ruche_id": ruche_id, "reine_vue": True, **extra},
        timeout=10,
    )
    assert response.status_code == 201, response.text
    return response.json()


def _points(headers, ruche_id) -> dict:
    response = requests.get(f"{API_BASE_URL}/ruches/{ruche_id}/points", headers=headers, timeout=10)
    assert response.status_code == 200, response.text
    return {k: response.json()[k] for k in ("cases", "libres")}


def _modifier(headers, ruche_id, body):
    return requests.put(f"{API_BASE_URL}/ruches/{ruche_id}/points", headers=headers, json=body, timeout=10)


def test_visite_remplace_les_points_et_un_ancien_client_les_garde() -> None:
    headers, ruche_id = _setup()
    assert _points(headers, ruche_id) == VIDE
    un = {"cases": ["reine", "couvain"], "libres": ["  Voir le plancher  ", "  "]}
    assert _visite(headers, ruche_id, points_surveiller=un)["points_surveiller"]["libres"] == ["Voir le plancher"]
    assert _points(headers, ruche_id) == {"cases": ["reine", "couvain"], "libres": ["Voir le plancher"]}
    _visite(headers, ruche_id)  # ancien client : champ absent, points conserves
    assert _points(headers, ruche_id)["cases"] == ["reine", "couvain"]
    _visite(headers, ruche_id, points_surveiller={"cases": ["nourriture"], "libres": []})
    assert _points(headers, ruche_id) == {"cases": ["nourriture"], "libres": []}
    _visite(headers, ruche_id, points_surveiller=VIDE)  # remplacement par rien
    assert _points(headers, ruche_id) == VIDE


def test_visite_antidatee_correction_et_suppression() -> None:
    headers, ruche_id = _setup()
    ancienne = _visite(headers, ruche_id, date_visite=_il_y_a(10), points_surveiller={"cases": ["reine"]})
    recente = _visite(headers, ruche_id, date_visite=_il_y_a(1), points_surveiller={"cases": ["couvain"]})
    _visite(headers, ruche_id, date_visite=_il_y_a(5), points_surveiller={"cases": ["cellules"]})
    assert _points(headers, ruche_id)["cases"] == ["couvain"]

    url = f"{API_BASE_URL}/visites/{recente['id']}"
    assert requests.patch(url, headers=headers, json={"note_texte": "x"}, timeout=10).status_code == 200
    assert _points(headers, ruche_id)["cases"] == ["couvain"]
    corrige = requests.patch(url, headers=headers, json={"points_surveiller": {"libres": ["Corrige"]}}, timeout=10)
    assert corrige.status_code == 200, corrige.text
    assert _points(headers, ruche_id) == {"cases": [], "libres": ["Corrige"]}
    put = requests.put(url, headers=headers, json={"ruche_id": ruche_id, "reine_vue": True}, timeout=10)
    assert put.status_code == 200, put.text
    assert _points(headers, ruche_id)["libres"] == ["Corrige"]
    requests.patch(f"{API_BASE_URL}/visites/{ancienne['id']}", headers=headers, json={"points_surveiller": {"cases": ["comportement"]}}, timeout=10)
    assert _points(headers, ruche_id)["libres"] == ["Corrige"]

    assert requests.delete(url, headers=headers, timeout=10).status_code == 204
    assert _points(headers, ruche_id)["cases"] == ["cellules"]


def test_modification_hors_visite_et_visite_synchronisee_en_retard() -> None:
    headers, ruche_id = _setup()
    _visite(headers, ruche_id, date_visite=_il_y_a(3), points_surveiller={"cases": ["reine"]})
    response = _modifier(headers, ruche_id, {"cases": ["comportement"], "libres": ["Agressive"]})
    assert response.status_code == 200, response.text
    _visite(headers, ruche_id, date_visite=_il_y_a(2), points_surveiller={"cases": ["couvain"]})  # saisie avant la modification
    assert _points(headers, ruche_id) == {"cases": ["comportement"], "libres": ["Agressive"]}
    _visite(headers, ruche_id, points_surveiller={"cases": ["nourriture"]})
    assert _points(headers, ruche_id)["cases"] == ["nourriture"]


def test_rejeu_idempotent_points_seuls() -> None:
    headers, ruche_id = _setup()
    cle = str(uuid4())
    corps = {"reine_vue": None, "points_surveiller": {"libres": ["Seulement un point"]}}
    un = _visite(headers, ruche_id, cle, **corps)
    deux = _visite(headers, ruche_id, cle, **corps)
    assert un["id"] == deux["id"]
    assert deux["points_surveiller"] == {"cases": [], "libres": ["Seulement un point"]}
    assert len(requests.get(f"{API_BASE_URL}/visites?ruche_id={ruche_id}", headers=headers, timeout=10).json()) == 1


def test_bornes() -> None:
    headers, ruche_id = _setup()
    for corps in ({"cases": ["autre"]}, {"libres": ["x"] * 11}, {"libres": ["x" * 201]}):
        assert _modifier(headers, ruche_id, corps).status_code == 422, corps
    assert _modifier(headers, ruche_id, {"cases": ["reine", "reine"], "libres": ["x" * 200] * 10}).json()["cases"] == ["reine"]


def test_isolation_export_et_suppression() -> None:
    headers, ruche_id = _setup()
    autre, _ = _setup()
    _visite(headers, ruche_id, points_surveiller={"libres": ["point de visite"]})
    _modifier(headers, ruche_id, {"libres": ["point manuel"]})
    assert requests.get(f"{API_BASE_URL}/ruches/{ruche_id}/points", headers=autre, timeout=10).status_code == 404
    assert _modifier(autre, ruche_id, VIDE).status_code == 404
    assert _points(headers, ruche_id)["libres"] == ["point manuel"]

    donnees = requests.get(f"{API_BASE_URL}/users/me/export", headers=headers, timeout=10).json()["donnees"]
    assert donnees["ruches"][0]["points_surveiller"]["libres"] == ["point manuel"]
    assert donnees["visites_ruche"][0]["points_surveiller"]["libres"] == ["point de visite"]

    assert requests.delete(f"{API_BASE_URL}/ruches/{ruche_id}", headers=headers, timeout=10).status_code == 204
    assert requests.get(f"{API_BASE_URL}/ruches/{ruche_id}/points", headers=headers, timeout=10).status_code == 404
