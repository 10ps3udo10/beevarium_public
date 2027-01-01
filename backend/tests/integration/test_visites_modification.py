import requests

from test_api_integration import API_BASE_URL, _auth_headers, _create_rucher_and_hive, _rand_email, _register_user


def _setup(prefix: str):
    user = _register_user(_rand_email(prefix), prenom="Modif")
    headers = _auth_headers(user["access_token"])
    _, ruche_id = _create_rucher_and_hive(headers, "MOD-1")
    return headers, ruche_id


def _reine(headers: dict, ruche_id: str) -> str:
    response = requests.post(
        f"{API_BASE_URL}/ruches/{ruche_id}/reines",
        headers=headers,
        json={"date_mise_en_place": "2026-01-01T00:00:00Z", "origine": "inconnue"},
        timeout=10,
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _visite(headers: dict, ruche_id: str, **extra) -> dict:
    response = requests.post(
        f"{API_BASE_URL}/visites",
        headers=headers,
        json={"ruche_id": ruche_id, "reine_vue": True, "note_texte": "Note initiale", **extra},
        timeout=10,
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_patch_applies_materiel_observe_fields() -> None:
    headers, ruche_id = _setup("patchmat")
    visite = _visite(headers, ruche_id, corps_present=True, toit_present=True)
    response = requests.patch(
        f"{API_BASE_URL}/visites/{visite['id']}",
        headers=headers,
        json={"hausse_presente": True, "toit_present": False, "partition_presente": True},
        timeout=10,
    )
    assert response.status_code == 200, response.text
    after = requests.get(f"{API_BASE_URL}/visites/{visite['id']}", headers=headers, timeout=10).json()
    assert after["hausse_presente"] is True
    assert after["toit_present"] is False
    assert after["partition_presente"] is True
    assert after["corps_present"] is True


def test_patch_without_materiel_keeps_other_fields() -> None:
    headers, ruche_id = _setup("patchkeep")
    visite = _visite(headers, ruche_id, corps_present=True, nourrisseur_present=True, plancher_present=True)
    response = requests.patch(f"{API_BASE_URL}/visites/{visite['id']}", headers=headers, json={"note_texte": "Corrigee"}, timeout=10)
    assert response.status_code == 200, response.text
    after = requests.get(f"{API_BASE_URL}/visites/{visite['id']}", headers=headers, timeout=10).json()
    assert after["note_texte"] == "Corrigee"
    assert after["reine_vue"] is True
    assert after["corps_present"] is True
    assert after["nourrisseur_present"] is True
    assert after["plancher_present"] is True


def _put(headers: dict, visite_id: str, ruche_id: str, reine_id: str):
    return requests.put(
        f"{API_BASE_URL}/visites/{visite_id}",
        headers=headers,
        json={"ruche_id": ruche_id, "reine_id": reine_id, "reine_vue": True, "note_texte": "PUT"},
        timeout=10,
    )


def test_put_refuses_reine_of_another_hive_same_account() -> None:
    headers, ruche_id = _setup("putreine")
    _, autre_ruche = _create_rucher_and_hive(headers, "MOD-2")
    autre_reine = _reine(headers, autre_ruche)
    visite = _visite(headers, ruche_id)
    response = _put(headers, visite["id"], ruche_id, autre_reine)
    assert response.status_code == 422, response.text
    assert response.json()["error"]["message"] == "La reine ne correspond pas a la ruche"


def test_put_refuses_reine_of_another_account() -> None:
    headers, ruche_id = _setup("putreinea")
    headers_b, ruche_b = _setup("putreineb")
    reine_b = _reine(headers_b, ruche_b)
    visite = _visite(headers, ruche_id)
    response = _put(headers, visite["id"], ruche_id, reine_b)
    assert response.status_code == 422, response.text
    assert response.json()["error"]["message"] == "La reine ne correspond pas a la ruche"


def test_put_accepts_reine_of_the_visit_hive() -> None:
    headers, ruche_id = _setup("putreineok")
    reine = _reine(headers, ruche_id)
    visite = _visite(headers, ruche_id)
    response = _put(headers, visite["id"], ruche_id, reine)
    assert response.status_code == 200, response.text
    assert response.json()["reine_id"] == reine
