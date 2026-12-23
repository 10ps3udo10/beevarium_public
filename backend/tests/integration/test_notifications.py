"""Notifications e-mail (docs/24) : preferences, tache quotidienne, desabonnement.

La tache s'execute dans le conteneur API (`docker exec ... python -m app.notifications --capture`) :
les e-mails sont captures en JSON au lieu d'etre envoyes. Conteneur : BEEVARIUM_API_CONTAINER
(defaut `beevarium_api`) ; les tests de la tache sont ignores si docker ou le conteneur manque.
"""

import json
import os
import random
import subprocess
import uuid
from datetime import date, datetime, timedelta, timezone

import pytest
import requests

API_BASE_URL = os.getenv("BEEVARIUM_API_URL", "http://localhost:8000").rstrip("/")
CONTENEUR = os.getenv("BEEVARIUM_API_CONTAINER", "beevarium_api")
LUNDI = "2026-06-08"  # lundi : jour par defaut du resume
VISITE_CELLULES = "2026-06-01T10:00:00Z"  # J-7 le LUNDI


TYPES = ("declaration", "cellules_royales", "resume_surveillance", "fin_traitement")


def _compte(prefix: str = "nt", ruche: bool = True, actives: bool = True) -> tuple[dict, str, str | None]:
    """`actives` : active explicitement les quatre types (ils sont desactives par defaut, docs/24)."""
    email = f"{prefix}{random.randint(10**8, 10**9)}@example.com"
    registered = requests.post(f"{API_BASE_URL}/auth/register", json={"email": email, "password": "motdepasse123"}, timeout=10)
    assert registered.status_code == 201, registered.text
    headers = {"Authorization": f"Bearer {registered.json()['access_token']}"}
    if actives:
        active = requests.put(f"{API_BASE_URL}/users/me/notifications", headers=headers, json=dict.fromkeys(TYPES, True), timeout=10)
        assert active.status_code == 200, active.text
    if not ruche:
        return headers, email, None
    created = requests.post(
        f"{API_BASE_URL}/ruchers/creation-rapide", headers=headers,
        json={"rucher": {"nom": "Rucher N"}, "ruches": [{"identifiant_personnalise": "N1"}]}, timeout=15,
    )
    assert created.status_code == 201, created.text
    return headers, email, requests.get(f"{API_BASE_URL}/ruches", headers=headers, timeout=10).json()[0]["id"]


def _visite(headers: dict, ruche_id: str, quand: str, **extra):
    body = {"ruche_id": ruche_id, "reine_vue": True, "statut_validation": "valide", "date_visite": quand, **extra}
    reponse = requests.post(f"{API_BASE_URL}/visites", headers=headers, json=body, timeout=10)
    assert reponse.status_code == 201, reponse.text


def _traitement(headers: dict, ruche_id: str, fin: str):
    body = {"ruche_ids": [ruche_id], "produit": "Apivar", "date_debut": "2026-05-20", "date_fin": fin}
    reponse = requests.post(f"{API_BASE_URL}/traitements", headers=headers, json=body, timeout=10)
    assert reponse.status_code == 201, reponse.text


def _preparer_complet() -> tuple[dict, str, str]:
    headers, email, ruche_id = _compte()
    _visite(headers, ruche_id, VISITE_CELLULES, cellules_royales=True)
    _traitement(headers, ruche_id, LUNDI)
    return headers, email, ruche_id


def _lancer(jour: str, *emails: str, mode: str = "--capture", email_actif: bool = True, tout: bool = False) -> list[dict]:
    """Sortie JSON de la tache. Par defaut : e-mails actifs, et seuls les e-mails sont renvoyes (`tout` : push compris)."""
    commande = ["docker", "exec", "-e", f"NOTIFICATIONS_EMAIL_ACTIF={'true' if email_actif else 'false'}",
                CONTENEUR, "python", "-m", "app.notifications", mode, "--date", jour]
    for email in emails:
        commande += ["--compte", email]
    try:
        sortie = subprocess.run(commande, capture_output=True, text=True, timeout=60)
    except FileNotFoundError:
        pytest.skip("docker indisponible")
    if sortie.returncode != 0 and "No such container" in sortie.stderr:
        pytest.skip(f"conteneur {CONTENEUR} absent")
    assert sortie.returncode == 0, sortie.stderr[-2000:]
    lignes = [json.loads(ligne) for ligne in sortie.stdout.splitlines() if ligne.startswith("{")]
    return lignes if tout else [m for m in lignes if m["canal"] == "email"]


def _journal(headers: dict) -> list[dict]:
    export = requests.get(f"{API_BASE_URL}/users/me/export", headers=headers, timeout=15)
    assert export.status_code == 200, export.text
    return export.json()["donnees"]["notifications_envoyees"]


def _appareil(headers: dict) -> None:
    r = requests.post(f"{API_BASE_URL}/users/me/appareils", headers=headers,
                      json={"plateforme": "android", "jeton": "jeton-nt-" + uuid.uuid4().hex}, timeout=10)
    assert r.status_code == 204, r.text


def _prefs(headers: dict) -> dict:
    reponse = requests.get(f"{API_BASE_URL}/users/me/notifications", headers=headers, timeout=10)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def _put(headers: dict, corps: dict):
    return requests.put(f"{API_BASE_URL}/users/me/notifications", headers=headers, json=corps, timeout=10)


# --- Preferences -----------------------------------------------------------------


def test_preferences_defauts_validation_et_ownership() -> None:
    headers, _, _ = _compte(ruche=False, actives=False)
    autre, _, _ = _compte(ruche=False, actives=False)
    assert _prefs(headers) == {
        "declaration": False, "cellules_royales": False, "resume_surveillance": False, "fin_traitement": False,
        "resume_frequence": "hebdo", "resume_jour": 1, "jours_sans_visite_saison": 21,
        "jours_sans_visite_hors_saison": 60, "declaration_faite_annee": None,
    }
    mise_a_jour = _put(headers, {"cellules_royales": True, "resume_frequence": "quotidien", "resume_jour": 5, "jours_sans_visite_saison": 30})
    assert mise_a_jour.status_code == 200, mise_a_jour.text
    relu = _prefs(headers)
    assert relu["cellules_royales"] is True and relu["resume_frequence"] == "quotidien" and relu["resume_jour"] == 5
    assert relu["jours_sans_visite_saison"] == 30 and relu["declaration"] is False  # cles non envoyees conservees
    assert _prefs(autre)["cellules_royales"] is False  # un autre compte n'est pas touche

    for invalide in ({"inconnue": True}, {"declaration_faite_annee": 2026}, {"jours_sans_visite_saison": 6},
                     {"jours_sans_visite_hors_saison": 181}, {"resume_jour": 8}, {"resume_frequence": "mensuel"}, {"declaration": None}):
        assert _put(headers, invalide).status_code == 422, invalide
    assert requests.get(f"{API_BASE_URL}/users/me/notifications", timeout=10).status_code in {401, 403}


def test_declaration_faite_et_langue_et_export() -> None:
    headers, _, _ = _compte(ruche=False)
    faite = requests.post(f"{API_BASE_URL}/users/me/notifications/declaration-faite", headers=headers, timeout=10)
    assert faite.status_code == 200 and faite.json()["declaration_faite_annee"] == date.today().year
    assert requests.put(f"{API_BASE_URL}/users/me/langue", headers=headers, json={"langue": "de"}, timeout=10).status_code == 422
    langue = requests.put(f"{API_BASE_URL}/users/me/langue", headers=headers, json={"langue": "en"}, timeout=10)
    assert langue.status_code == 200 and langue.json()["langue"] == "en"
    donnees = requests.get(f"{API_BASE_URL}/users/me/export", headers=headers, timeout=10).json()["donnees"]
    assert donnees["preferences_notifications"][0]["langue"] == "en"
    assert donnees["preferences_notifications"][0]["notifications"]["declaration_faite_annee"] == date.today().year
    assert donnees["notifications_envoyees"] == []


# --- Tache quotidienne -------------------------------------------------------------


def test_chaque_type_une_seule_fois_et_idempotence() -> None:
    _, email, _ = _preparer_complet()
    _, autre_email, _ = _compte("autre")  # compte voisin avec une ruche mais sans motif
    envoyes = _lancer(LUNDI, email, autre_email)
    assert {m["to"] for m in envoyes} == {email}
    assert sorted(m["subject"] for m in envoyes) == ["Controle des cellules royales", "Fin de traitement varroa", "Ruches a surveiller (1)"]
    for message in envoyes:
        assert "/notifications/desabonner?jeton=" in message["text"] and "N1" in message["text"]
        assert message["headers"]["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"
        assert message["headers"]["List-Unsubscribe"].startswith("<") and "desabonner?jeton=" in message["headers"]["List-Unsubscribe"]
        assert "<html" in message["html"]
    assert _lancer(LUNDI, email, autre_email) == []  # idempotent
    assert _lancer("2026-06-10", email) == []  # mercredi : ni resume, ni nouveau rappel


def test_compte_sans_reglage_ne_recoit_rien_ni_email_ni_push() -> None:
    headers, email, ruche_id = _compte("def", actives=False)
    _visite(headers, ruche_id, VISITE_CELLULES, cellules_royales=True)
    _traitement(headers, ruche_id, LUNDI)
    _appareil(headers)
    assert _lancer(LUNDI, email, tout=True) == []  # e-mail actif et appareil enregistre : rien quand meme
    assert _lancer(LUNDI, email, email_actif=False, tout=True) == []
    assert _lancer(f"{date.today().year}-12-20", email, tout=True) == []  # jalon de declaration
    assert _journal(headers) == []


def test_rien_si_desactive_ou_sans_ruche_en_rucher() -> None:
    headers, email, _ = _preparer_complet()
    assert _put(headers, {"cellules_royales": False, "resume_surveillance": False, "fin_traitement": False}).status_code == 200
    _, sans_ruche, _ = _compte("vide", ruche=False)
    assert _lancer(LUNDI, email, sans_ruche) == []
    # Un compte sans ruche en rucher ne recoit pas non plus la declaration.
    assert _lancer(f"{date.today().year}-12-20", sans_ruche) == []


def test_declaration_jalons_et_declaration_faite() -> None:
    headers, email, _ = _compte("decl")
    assert _put(headers, {"resume_surveillance": False}).status_code == 200  # le resume n'est pas l'objet du test
    annee = date.today().year
    premier = _lancer(f"{annee}-09-01", email)
    assert [m["subject"] for m in premier] == ["Declaration annuelle de vos ruches"]
    assert "mesdemarches.agriculture.gouv.fr" in premier[0]["text"]
    assert _lancer(f"{annee}-09-01", email) == []
    assert _lancer(f"{annee}-09-03", email) == []  # meme jalon, deja envoye
    assert _lancer(f"{annee}-10-15", email) == []  # pas un jalon
    assert len(_lancer(f"{annee}-12-01", email)) == 1  # autre jalon, autre cle
    requests.post(f"{API_BASE_URL}/users/me/notifications/declaration-faite", headers=headers, timeout=10)
    assert _lancer(f"{annee}-12-20", email) == []


def test_declaration_rattrapee_dans_la_limite_de_3_jours() -> None:
    headers, email, _ = _compte("decl3")
    assert _put(headers, {"resume_surveillance": False}).status_code == 200
    assert _lancer("2026-09-02", email, mode="--capture-echec") == []  # SMTP en panne le jour du jalon + 1
    assert [m["subject"] for m in _lancer("2026-09-03", email)] == ["Declaration annuelle de vos ruches"]  # retentee, jalon du 1er
    _, tardif, _ = _compte("decl4")
    assert _lancer("2026-09-05", tardif) == []  # 4 jours : hors fenetre


def test_langue_anglaise() -> None:
    headers, email, _ = _compte("lang")
    requests.put(f"{API_BASE_URL}/users/me/langue", headers=headers, json={"langue": "en"}, timeout=10)
    message = _lancer(f"{date.today().year}-12-20", email)[0]
    assert message["subject"] == "Annual declaration of your hives" and "Hello" in message["text"]


def test_resume_quotidien_seulement_si_motif_nouveau() -> None:
    headers, email, ruche_id = _compte("quot")
    _visite(headers, ruche_id, VISITE_CELLULES, cellules_royales=True)
    assert _put(headers, {"resume_frequence": "quotidien", "cellules_royales": False}).status_code == 200
    assert [m["subject"] for m in _lancer("2026-06-09", email)] == ["Ruches a surveiller (1)"]  # mardi : quotidien
    assert _lancer("2026-06-09", email) == []  # meme jour
    assert _lancer("2026-06-10", email) == []  # meme motif, rien de nouveau


def test_seuils_de_visite_de_l_utilisateur() -> None:
    headers, email, ruche_id = _compte("seuil")
    _visite(headers, ruche_id, (datetime.now(timezone.utc) - timedelta(days=10)).isoformat())

    def motifs() -> list[str]:
        cheptel = requests.get(f"{API_BASE_URL}/statistiques/cheptel", headers=headers, timeout=10).json()
        return [m for e in cheptel["ruches_a_surveiller"] if e["ruche_id"] == ruche_id for m in e["motifs"]]

    assert motifs() == []
    assert _put(headers, {"jours_sans_visite_saison": 7, "jours_sans_visite_hors_saison": 7}).status_code == 200
    assert any(m.startswith("Pas de visite depuis") for m in motifs())


# --- Desabonnement -----------------------------------------------------------------


def test_desabonnement_par_jeton() -> None:
    headers, email, _ = _preparer_complet()
    voisin, voisin_email, _ = _preparer_complet()
    envoyes = _lancer(LUNDI, email)
    cellules = next(m for m in envoyes if m["subject"] == "Controle des cellules royales")
    url = cellules["headers"]["List-Unsubscribe"].strip("<>")
    jeton = url.split("jeton=")[1]
    base = f"{API_BASE_URL}/notifications/desabonner"

    # Jeton invalide ou trafique : refuse, GET comme POST.
    for mauvais in (jeton[:-3] + "AAA", "n-importe-quoi"):
        assert requests.get(base, params={"jeton": mauvais}, timeout=10).status_code == 400
        assert requests.post(base, params={"jeton": mauvais}, timeout=10).status_code == 400

    # Le GET (scanner de liens) n'a aucun effet : il ne fait que proposer le formulaire, sans style ni script en ligne.
    page = requests.get(base, params={"jeton": jeton}, timeout=10)
    assert page.status_code == 200 and '<form method="post"' in page.text
    assert "style=" not in page.text and "<script" not in page.text and "<style" not in page.text
    assert page.headers["Cache-Control"] == "no-store"
    assert _prefs(headers)["cellules_royales"] is True

    # Le POST desactive ce seul type, pour ce seul compte (formulaire ou RFC 8058, sans corps).
    fait = requests.post(base, params={"jeton": jeton}, timeout=10)
    assert fait.status_code == 200 and "Desabonnement enregistre" in fait.text
    relues = _prefs(headers)
    assert relues["cellules_royales"] is False and relues["fin_traitement"] is True
    assert _prefs(voisin)["cellules_royales"] is True


def test_envoi_echoue_puis_renvoye_au_passage_suivant() -> None:
    _, email, _ = _preparer_complet()
    assert _lancer(LUNDI, email, mode="--capture-echec") == []  # rien n'est journalise
    assert len(_lancer(LUNDI, email)) == 3  # les trois types partent au passage suivant
    assert _lancer(LUNDI, email) == []


def test_ruche_demontee_ou_colonie_morte_exclue() -> None:
    headers, email, ruche_id = _preparer_complet()
    morte_headers, morte_email, morte_id = _preparer_complet()
    assert requests.post(f"{API_BASE_URL}/ruches/{morte_id}/tags", headers=morte_headers, json={"libelle": "colonie morte"}, timeout=10).status_code == 201
    demontage = requests.post(f"{API_BASE_URL}/ruches/demontage", headers=headers, json={"ruche_ids": [ruche_id]}, timeout=15)
    assert demontage.status_code == 200, demontage.text
    # Plus aucune ruche en rucher : ni cellules, ni fin de traitement, ni resume.
    assert _lancer(LUNDI, email, morte_email) == []


def test_cellules_royales_fenetre_j7_a_j9() -> None:
    headers, email, ruche_id = _compte("fen")
    _visite(headers, ruche_id, "2026-05-29T10:00:00Z", cellules_royales=True)  # J+10 le lundi 8 juin
    sujets = [m["subject"] for m in _lancer(LUNDI, email)]
    assert "Controle des cellules royales" not in sujets  # hors fenetre : plus de rappel
    headers, email, ruche_id = _compte("fen9")
    _visite(headers, ruche_id, "2026-05-30T10:00:00Z", cellules_royales=True)  # J+9
    assert "Controle des cellules royales" in [m["subject"] for m in _lancer(LUNDI, email)]


def test_resume_hebdo_rattrape_le_lendemain() -> None:
    headers, email, ruche_id = _compte("hebdo")
    _visite(headers, ruche_id, VISITE_CELLULES, cellules_royales=True)
    assert _put(headers, {"cellules_royales": False, "resume_jour": 4}).status_code == 200  # jeudi
    assert _lancer("2026-06-10", email) == []  # mercredi : pas encore le jour choisi
    assert _lancer("2026-06-11", email, mode="--capture-echec") == []  # jeudi : SMTP en panne
    assert [m["subject"] for m in _lancer("2026-06-12", email)] == ["Ruches a surveiller (1)"]  # vendredi : rattrape
    assert _lancer("2026-06-13", email) == []  # une seule fois dans la semaine


def test_resume_quotidien_avec_un_nouveau_motif() -> None:
    headers, email, ruche_id = _compte("quotn")
    _visite(headers, ruche_id, VISITE_CELLULES, cellules_royales=True)
    assert _put(headers, {"resume_frequence": "quotidien", "cellules_royales": False}).status_code == 200
    assert len(_lancer("2026-06-09", email)) == 1
    assert _lancer("2026-06-10", email) == []  # meme motif : rien de nouveau
    autre = requests.post(
        f"{API_BASE_URL}/ruchers/creation-rapide", headers=headers,
        json={"rucher": {"nom": "Rucher 2"}, "ruches": [{"identifiant_personnalise": "N2"}]}, timeout=15,
    )
    assert autre.status_code == 201, autre.text
    nouvelle = next(r["id"] for r in requests.get(f"{API_BASE_URL}/ruches", headers=headers, timeout=10).json() if r["identifiant_personnalise"] == "N2")
    _visite(headers, nouvelle, "2026-06-10T10:00:00Z", note_ruche=1)  # note faible : nouveau motif
    envoyes = _lancer("2026-06-11", email)
    assert [m["subject"] for m in envoyes] == ["Ruches a surveiller (2)"]
    assert "Note faible" in envoyes[0]["text"]


def test_langue_anglaise_lignes_traduites() -> None:
    headers, email, _ = _preparer_complet()
    requests.put(f"{API_BASE_URL}/users/me/langue", headers=headers, json={"langue": "en"}, timeout=10)
    textes = " ".join(m["text"] for m in _lancer(LUNDI, email) if "Ruches" not in m["subject"] and "Hives" not in m["subject"])  # motifs du resume : francais (lot L2)
    assert "visit on" in textes and "planned end" in textes and "visite du" not in textes and "fin prevue" not in textes


# --- Reglage NOTIFICATIONS_EMAIL_ACTIF et canal push -----------------------------------


def test_email_coupe_par_defaut_aucun_email_ni_journal() -> None:
    headers, email, _ = _preparer_complet()
    assert _lancer(LUNDI, email, email_actif=False, tout=True) == []
    assert _journal(headers) == []
    assert _lancer(LUNDI, email, email_actif=False, mode="--a-blanc", tout=True) == []
    assert len(_lancer(LUNDI, email)) == 3  # reglage active : les e-mails partent normalement
    assert {n["canal"] for n in _journal(headers)} == {"email"}


def test_push_capture_journal_exclusions_et_langue() -> None:
    headers, email, ruche_id = _preparer_complet()
    _, sans_appareil, _ = _preparer_complet()
    _appareil(headers)
    envoyes = _lancer(LUNDI, email, sans_appareil, email_actif=False, tout=True)
    assert all(m["canal"] == "push" for m in envoyes)
    par_type = {m["donnees"]["type"]: m for m in envoyes}
    assert set(par_type) == {"resume_surveillance", "fin_traitement"}  # jamais cellules_royales, jamais sans appareil
    assert par_type["resume_surveillance"]["corps"] == "1 ruche a surveiller"
    assert par_type["fin_traitement"]["corps"] == "Fin de traitement varroa a retirer"
    assert all(m["donnees"]["ruche_id"] == ruche_id for m in envoyes)
    assert {(n["type"], n["canal"]) for n in _journal(headers)} == {("resume_surveillance", "push"), ("fin_traitement", "push")}
    assert _lancer(LUNDI, email, email_actif=False, tout=True) == []  # idempotent
    # E-mail et push sont journalises separement : activer l'e-mail apres coup envoie les e-mails.
    assert len(_lancer(LUNDI, email)) == 3


def test_a_blanc_et_echec_sans_journal() -> None:
    headers, email, _ = _preparer_complet()
    _appareil(headers)
    assert _lancer(LUNDI, email, mode="--a-blanc", tout=True) == [] and _journal(headers) == []  # a blanc : rien d'ecrit
    assert _lancer(LUNDI, email, email_actif=False, mode="--capture-echec", tout=True) == []
    assert _journal(headers) == []  # echec : retente au passage suivant
    assert len(_lancer(LUNDI, email, email_actif=False, tout=True)) == 2


def test_push_langue_anglaise_et_declaration() -> None:
    headers, email, _ = _compte("pushen")
    requests.put(f"{API_BASE_URL}/users/me/langue", headers=headers, json={"langue": "en"}, timeout=10)
    assert _put(headers, {"resume_surveillance": False}).status_code == 200
    _appareil(headers)
    [message] = _lancer(f"{date.today().year}-12-20", email, email_actif=False, tout=True)
    assert message["corps"] == "Remember to declare your hives" and message["donnees"] == {"type": "declaration"}
