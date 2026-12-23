"""Cellules royales en visite : champs, tag, rappel J+7, idempotence, ownership (R2)."""

import os
import random
from datetime import datetime, timedelta, timezone

import requests

API_BASE_URL = os.getenv("BEEVARIUM_API_URL", "http://localhost:8000").rstrip("/")
TAG = "cellules royales"


def _setup(prefix: str = "cr") -> tuple[dict, str]:
    email = f"{prefix}{random.randint(10**8, 10**9)}@example.com"
    registered = requests.post(f"{API_BASE_URL}/auth/register", json={"email": email, "password": "motdepasse123"}, timeout=10)
    assert registered.status_code == 201, registered.text
    headers = {"Authorization": f"Bearer {registered.json()['access_token']}"}
    created = requests.post(
        f"{API_BASE_URL}/ruchers/creation-rapide", headers=headers,
        json={"rucher": {"nom": "Rucher CR"}, "ruches": [{"identifiant_personnalise": "CR1"}]}, timeout=15,
    )
    assert created.status_code == 201, created.text
    ruches = requests.get(f"{API_BASE_URL}/ruches", headers=headers, timeout=10).json()
    return headers, ruches[0]["id"]


def _visite(headers: dict, ruche_id: str, extra: dict | None = None, key: str | None = None):
    body = {"ruche_id": ruche_id, "reine_vue": True, "statut_validation": "valide", **(extra or {})}
    return requests.post(f"{API_BASE_URL}/visites", headers={**headers, **({"Idempotency-Key": key} if key else {})}, json=body, timeout=10)


def _tags(headers: dict, ruche_id: str) -> list[str]:
    return [t["libelle"] for t in requests.get(f"{API_BASE_URL}/ruches/{ruche_id}/tags", headers=headers, timeout=10).json() if t["source"] == "manuel"]


def _motifs(headers: dict, ruche_id: str) -> list[str]:
    cheptel = requests.get(f"{API_BASE_URL}/statistiques/cheptel", headers=headers, timeout=10).json()
    return next((e["motifs"] for e in cheptel["ruches_a_surveiller"] if e["ruche_id"] == ruche_id), [])


def test_creation_avec_et_sans_cellules() -> None:
    headers, ruche_id = _setup()
    avec = _visite(headers, ruche_id, {"cellules_royales": True, "action_cellules_royales": "destruction_partielle"})
    assert avec.status_code == 201, avec.text
    assert avec.json()["cellules_royales"] is True and avec.json()["action_cellules_royales"] == "destruction_partielle"
    relue = requests.get(f"{API_BASE_URL}/visites/{avec.json()['id']}", headers=headers, timeout=10).json()
    assert relue["action_cellules_royales"] == "destruction_partielle"
    sans = _visite(headers, ruche_id)
    assert sans.json()["cellules_royales"] is None and sans.json()["action_cellules_royales"] is None


def test_action_sans_presence_refusee() -> None:
    headers, ruche_id = _setup()
    assert _visite(headers, ruche_id, {"action_cellules_royales": "aucune"}).status_code == 422
    assert _visite(headers, ruche_id, {"cellules_royales": False, "action_cellules_royales": "aucune"}).status_code == 422
    assert _visite(headers, ruche_id, {"cellules_royales": True, "action_cellules_royales": "autre"}).status_code == 422
    visite = _visite(headers, ruche_id, {"cellules_royales": True}).json()
    patched = requests.patch(f"{API_BASE_URL}/visites/{visite['id']}", headers=headers, json={"cellules_royales": False, "action_cellules_royales": "aucune"}, timeout=10)
    assert patched.status_code == 422, patched.text


def test_tag_pose_puis_retire_et_correction() -> None:
    headers, ruche_id = _setup()
    assert _tags(headers, ruche_id) == []
    first = _visite(headers, ruche_id, {"cellules_royales": True, "action_cellules_royales": "destruction_totale"})
    assert first.status_code == 201, first.text
    assert _tags(headers, ruche_id) == [TAG]
    # Une seconde visite qui signale encore des cellules ne duplique pas le tag.
    assert _visite(headers, ruche_id, {"cellules_royales": True}).status_code == 201
    assert _tags(headers, ruche_id) == [TAG]
    # Une visite qui ne repond pas a la question n'y touche pas.
    assert _visite(headers, ruche_id).status_code == 201
    assert _tags(headers, ruche_id) == [TAG]
    assert _visite(headers, ruche_id, {"cellules_royales": False}).status_code == 201
    assert _tags(headers, ruche_id) == []
    # Correction : PATCH retire le tag et efface l'action avec la presence.
    visite = _visite(headers, ruche_id, {"cellules_royales": True, "action_cellules_royales": "aucune"}).json()
    assert _tags(headers, ruche_id) == [TAG]
    patched = requests.patch(f"{API_BASE_URL}/visites/{visite['id']}", headers=headers, json={"cellules_royales": False}, timeout=10)
    assert patched.status_code == 200, patched.text
    assert patched.json()["action_cellules_royales"] is None
    assert _tags(headers, ruche_id) == []


def test_colonie_morte_non_affectee() -> None:
    headers, ruche_id = _setup()
    assert requests.post(f"{API_BASE_URL}/ruches/{ruche_id}/tags", headers=headers, json={"libelle": "colonie morte"}, timeout=10).status_code == 201
    assert _visite(headers, ruche_id, {"cellules_royales": True}).status_code == 201
    assert _tags(headers, ruche_id) == ["colonie morte"]  # une colonie morte ne porte pas d'autre tag


def test_rappel_de_controle_a_j_plus_7() -> None:
    now = datetime.now(timezone.utc)
    headers, ruche_id = _setup()
    assert _visite(headers, ruche_id, {"cellules_royales": True, "date_visite": (now - timedelta(days=6)).isoformat()}).status_code == 201
    assert not any("cellules royales" in m for m in _motifs(headers, ruche_id))
    headers2, ruche2 = _setup("cr2")
    ancien = now - timedelta(days=8)
    assert _visite(headers2, ruche2, {"cellules_royales": True, "date_visite": ancien.isoformat()}).status_code == 201
    assert f"Controle des cellules royales (visite du {ancien:%d/%m})" in _motifs(headers2, ruche2)
    # Une visite posterieure efface le rappel.
    assert _visite(headers2, ruche2, {"cellules_royales": False}).status_code == 201
    assert not any("cellules royales" in m for m in _motifs(headers2, ruche2))


def test_idempotence_ne_duplique_ni_visite_ni_tag() -> None:
    headers, ruche_id = _setup()
    key = f"cr-{random.randint(10**8, 10**9)}"
    body = {"cellules_royales": True, "action_cellules_royales": "destruction_totale"}
    first = _visite(headers, ruche_id, body, key)
    assert first.status_code == 201, first.text
    # Le tag est retire a la main, puis la meme cle est rejouee : rien n'est repose.
    tag = next(t for t in requests.get(f"{API_BASE_URL}/ruches/{ruche_id}/tags", headers=headers, timeout=10).json() if t["libelle"] == TAG)
    assert requests.delete(f"{API_BASE_URL}/ruches/{ruche_id}/tags/{tag['id']}", headers=headers, timeout=10).status_code == 204
    replay = _visite(headers, ruche_id, body, key)
    assert replay.status_code == 201 and replay.json()["id"] == first.json()["id"]
    assert _tags(headers, ruche_id) == []
    visites = requests.get(f"{API_BASE_URL}/visites", headers=headers, params={"ruche_id": ruche_id}, timeout=10).json()
    assert len(visites) == 1


def test_ownership_404() -> None:
    headers, ruche_id = _setup()
    autre, _ = _setup("cr3")
    assert _visite(autre, ruche_id, {"cellules_royales": True}).status_code == 404
    visite = _visite(headers, ruche_id, {"cellules_royales": True}).json()
    assert requests.patch(f"{API_BASE_URL}/visites/{visite['id']}", headers=autre, json={"cellules_royales": False}, timeout=10).status_code == 404
    assert _tags(headers, ruche_id) == [TAG]


def test_put_sans_les_champs_ne_les_efface_pas() -> None:
    headers, ruche_id = _setup()
    visite = _visite(headers, ruche_id, {"cellules_royales": True, "action_cellules_royales": "aucune"}).json()
    assert _tags(headers, ruche_id) == [TAG]
    put = requests.put(f"{API_BASE_URL}/visites/{visite['id']}", headers=headers, json={"ruche_id": ruche_id, "reine_vue": False}, timeout=10)
    assert put.status_code == 200, put.text
    assert put.json()["cellules_royales"] is True and put.json()["action_cellules_royales"] == "aucune"
    assert _tags(headers, ruche_id) == [TAG]


def test_visite_ancienne_ne_touche_pas_au_tag() -> None:
    headers, ruche_id = _setup()
    now = datetime.now(timezone.utc)
    ancienne = _visite(headers, ruche_id, {"date_visite": (now - timedelta(days=10)).isoformat()}).json()
    assert _visite(headers, ruche_id, {"cellules_royales": False, "date_visite": (now - timedelta(days=2)).isoformat()}).status_code == 201
    # Correction de l'ancienne visite (PATCH puis PUT) : le tag n'est pas pose.
    assert requests.patch(f"{API_BASE_URL}/visites/{ancienne['id']}", headers=headers, json={"cellules_royales": True}, timeout=10).status_code == 200
    assert _tags(headers, ruche_id) == []
    put = requests.put(f"{API_BASE_URL}/visites/{ancienne['id']}", headers=headers, json={"ruche_id": ruche_id, "reine_vue": True, "cellules_royales": True}, timeout=10)
    assert put.status_code == 200, put.text
    assert _tags(headers, ruche_id) == []
    # POST antidate (rejeu hors ligne tardif) : tag non pose non plus.
    assert _visite(headers, ruche_id, {"cellules_royales": True, "date_visite": (now - timedelta(days=5)).isoformat()}).status_code == 201
    assert _tags(headers, ruche_id) == []
