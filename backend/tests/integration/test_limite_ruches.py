"""Compte gratuit : 40 ruches actives au plus (placees dans un rucher, hors colonie morte, archivees et Atelier)."""

import random

import requests

from test_creation_rapide import API_BASE_URL, _hives, _user

LIMITE = "passez premium pour depasser 40 ruches actives (places restantes : {})"


def _call(method: str, path: str, headers: dict, **body) -> requests.Response:
    return requests.request(method, f"{API_BASE_URL}{path}", headers=headers, json=body or None, timeout=30)


def _rucher(headers: dict, count: int = 0, nom: str = "Rucher") -> str:
    created = _call("POST", "/ruchers", headers, nom=nom)
    assert created.status_code == 201, created.text
    rucher_id = created.json()["id"]
    if count:
        batch = _call("POST", "/ruchers/creation-rapide", headers, rucher_id=rucher_id, ruches=_hives(f"{nom}-", count))
        assert batch.status_code == 201, batch.text
    return rucher_id


def _list(headers: dict) -> list[dict]:
    return _call("GET", "/ruches", headers).json()


def _create(headers: dict, **body) -> requests.Response:
    return _call("POST", "/ruches", headers, identifiant_personnalise=f"U{random.randint(10**8, 10**9)}", **body)


def _refused(response: requests.Response, remaining: int) -> None:
    assert response.status_code == 403, response.text
    assert LIMITE.format(remaining) in response.text


def test_free_account_is_refused_beyond_40_by_every_way_in() -> None:
    headers = _user(premium=False)
    rucher_id = _rucher(headers, 39)

    # Ajout en nombre : tout ou rien, sans rucher orphelin.
    batch = _call("POST", "/ruchers/creation-rapide", headers, rucher={"nom": "Second"}, ruches=_hives("S", 2))
    _refused(batch, 1)
    assert len(_call("GET", "/ruchers", headers).json()) == 1

    assert _create(headers, rucher_id=rucher_id).status_code == 201  # 40e
    _refused(_create(headers, rucher_id=rucher_id), 0)
    _refused(_call("POST", "/ruchers/creation-rapide", headers, rucher_id=rucher_id, ruches=_hives("X", 1)), 0)

    # Atelier : non compte, mais la mise en service est bloquee.
    stored = _create(headers, is_at_atelier=True)
    assert stored.status_code == 201, stored.text
    hive = stored.json()
    _refused(_call("POST", "/ruches/move", headers, ruche_ids=[hive["id"]], target_rucher_id=rucher_id), 0)
    update = {"identifiant_personnalise": hive["identifiant_personnalise"], "rucher_id": rucher_id, "is_at_atelier": False}
    _refused(_call("PUT", f"/ruches/{hive['id']}", headers, **update), 0)

    # Import : reserve au Premium, donc ferme au compte gratuit.
    assert _call("POST", "/import/ruches", headers, lignes=[{"rucher": "Rucher", "identifiant": "I1"}]).status_code == 403
    assert len([h for h in _list(headers) if h["rucher_id"]]) == 40

    # Demonter libere une place.
    victim = next(h for h in _list(headers) if h["rucher_id"])
    assert _call("POST", "/ruches/demontage", headers, ruche_ids=[victim["id"]]).status_code == 200
    moved = _call("POST", "/ruches/move", headers, ruche_ids=[hive["id"]], target_rucher_id=rucher_id)
    assert moved.status_code == 200, moved.text


def test_group_move_from_atelier_is_all_or_nothing() -> None:
    headers = _user(premium=False)
    rucher_id = _rucher(headers, 39)
    ids = [_create(headers, is_at_atelier=True).json()["id"] for _ in range(2)]
    _refused(_call("POST", "/ruches/move", headers, ruche_ids=ids, target_rucher_id=rucher_id), 1)
    assert len([h for h in _list(headers) if h["is_at_atelier"]]) == 2


def test_dead_colony_frees_a_slot_and_its_removal_and_visits_are_never_refused() -> None:
    headers = _user(premium=False)
    rucher_id = _rucher(headers, 40)
    other = _rucher(headers, nom="Autre")
    dead = _list(headers)[0]["id"]
    tag = _call("POST", f"/ruches/{dead}/tags", headers, libelle="colonie morte")
    assert tag.status_code == 201, tag.text
    added = _create(headers, rucher_id=rucher_id)
    assert added.status_code == 201, added.text

    # Retrait accepte : 41 actives.
    assert _call("DELETE", f"/ruches/{dead}/tags/{tag.json()['id']}", headers).status_code == 204
    _refused(_create(headers, rucher_id=rucher_id), 0)

    # Au-dela de la limite : deplacement, fiche et visite passent toujours.
    assert _call("POST", "/ruches/move", headers, ruche_ids=[dead], target_rucher_id=other).status_code == 200
    hive = next(h for h in _list(headers) if h["id"] == dead)
    update = {"identifiant_personnalise": hive["identifiant_personnalise"], "rucher_id": rucher_id, "is_at_atelier": False}
    assert _call("PUT", f"/ruches/{dead}", headers, **update).status_code == 200
    visit = _call("POST", "/visites", headers, ruche_id=dead, reine_vue=True, tags_ajoutes=["a nourrir"])
    assert visit.status_code == 201, visit.text
    assert visit.json()["tags_ajoutes"] == ["a nourrir"]


def test_template_does_not_bypass_the_limit() -> None:
    headers = _user(premium=False)
    rucher_id = _rucher(headers, 40)
    modele = _call("POST", "/modeles-ruche", headers, nom="Dadant", format_ruche="dadant", nombre_cadres=10)
    assert modele.status_code == 201, modele.text
    _refused(_call("POST", "/ruchers/creation-rapide", headers, rucher_id=rucher_id, ruches=_hives("M", 1)), 0)


def test_premium_is_unlimited_and_accounts_are_isolated() -> None:
    premium = _user(premium=True)
    rucher_id = _rucher(premium, 41)
    assert _create(premium, rucher_id=rucher_id).status_code == 201
    stored = _create(premium, is_at_atelier=True).json()["id"]
    assert _call("POST", "/ruches/move", premium, ruche_ids=[stored], target_rucher_id=rucher_id).status_code == 200
    imported = _call("POST", "/import/ruches", premium, lignes=[{"rucher": "Rucher", "identifiant": "I1"}])
    assert imported.status_code == 201, imported.text

    # Les ruches d'un autre compte ne comptent pas.
    free = _user(premium=False)
    assert _create(free, rucher_id=_rucher(free)).status_code == 201
