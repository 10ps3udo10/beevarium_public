"""Plafond de cadres par format : refus des formulaires, visite ramenee sans refus."""

from test_creation_rapide import _hives, _user
from test_limite_ruches import _call, _create, _rucher


def test_formulaires_refuses_au_dela_du_plafond() -> None:
    headers = _user(premium=False)
    rucher_id = _rucher(headers)
    for format_ruche, maximum in (("dadant", 12), ("langstroth", 10), ("warre", 8), ("ruchette", 6), ("autre", 20)):
        refus = _create(headers, rucher_id=rucher_id, format_ruche=format_ruche, nombre_cadres=maximum + 1)
        assert refus.status_code == 422 and f"maximum : {maximum}" in refus.text, refus.text
        assert _create(headers, rucher_id=rucher_id, format_ruche=format_ruche, nombre_cadres=maximum).status_code == 201

    ruches = _hives("C", 1)
    ruches[0].update(format_ruche="ruchette", nombre_cadres=100)
    assert _call("POST", "/ruchers/creation-rapide", headers, rucher_id=rucher_id, ruches=ruches).status_code == 422
    assert _call("POST", "/modeles-ruche", headers, nom="M", format_ruche="dadant", nombre_cadres=100).status_code == 422


def test_correction_ne_tronque_pas_une_ancienne_valeur() -> None:
    headers = _user(premium=False)
    hive = _create(headers, rucher_id=_rucher(headers), format_ruche="dadant", nombre_cadres=10).json()["id"]
    visite = _call("POST", "/visites", headers, ruche_id=hive, nombre_cadres_total=10, nombre_cadres_couvain=8).json()["id"]
    transvasee = _call("POST", "/visites", headers, ruche_id=hive, nombre_cadres_total=5,
                       transvasement={"format_apres": "ruchette", "provenance": "achat", "cadres_transferes": 5})
    assert transvasee.status_code == 201 and not transvasee.json()["avertissements"], transvasee.text

    # Le formulaire de correction renvoie toujours les deux nombres : inchanges, ils sont gardes.
    corrigee = _call("PATCH", f"/visites/{visite}", headers, note_texte="relue", nombre_cadres_total=10, nombre_cadres_couvain=8)
    assert corrigee.status_code == 200, corrigee.text
    assert (corrigee.json()["nombre_cadres_total"], corrigee.json()["nombre_cadres_couvain"]) == (10, 8)
    # La fiche reste celle de la visite la plus recente.
    assert next(h for h in _call("GET", "/ruches", headers).json() if h["id"] == hive)["nombre_cadres"] == 5
    # Une visite d'avant le transvasement, synchronisee en retard, garde ses nombres.
    tardive = _call("POST", "/visites", headers, ruche_id=hive, nombre_cadres_total=9, date_visite="2026-01-10T10:00:00Z")
    assert tardive.status_code == 201 and tardive.json()["nombre_cadres_total"] == 9, tardive.text


def test_visite_ramenee_au_plafond_sans_refus() -> None:
    headers = _user(premium=False)
    hive = _create(headers, rucher_id=_rucher(headers), format_ruche="ruchette", nombre_cadres=5).json()["id"]
    visite = _call("POST", "/visites", headers, ruche_id=hive, nombre_cadres_total=100, nombre_cadres_couvain=40)
    assert visite.status_code == 201, visite.text
    assert (visite.json()["nombre_cadres_total"], visite.json()["nombre_cadres_couvain"]) == (6, 6)
    assert next(h for h in _call("GET", "/ruches", headers).json() if h["id"] == hive)["nombre_cadres"] == 6
