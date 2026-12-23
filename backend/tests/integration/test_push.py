"""Push mobile : routes des appareils (HTTP) et service FCM (en memoire, faux serveur FCM)."""

import json
import os
import random
import subprocess
import sys
import threading
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
import requests
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

API_BASE_URL = os.getenv("BEEVARIUM_API_URL", "http://localhost:8000").rstrip("/")
JETON_A = "jeton-android-" + "a" * 30
JETON_B = "jeton-ios-" + "b" * 30
JETON_C = "jeton-ios-" + "c" * 30


def _user() -> dict[str, str]:
    email = f"push{random.randint(10**8, 10**9)}@example.com"
    r = requests.post(f"{API_BASE_URL}/auth/register", json={"email": email, "password": "motdepasse123"}, timeout=10)
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _enregistrer(headers: dict, jeton: str, plateforme: str = "android"):
    return requests.post(f"{API_BASE_URL}/users/me/appareils", headers=headers, json={"plateforme": plateforme, "jeton": jeton}, timeout=10)


def _retirer(headers: dict, jeton: str):
    return requests.post(f"{API_BASE_URL}/users/me/appareils/retrait", headers=headers, json={"jeton": jeton}, timeout=10)


def _jeton_unique(prefixe: str) -> str:
    return f"{prefixe}-{uuid.uuid4().hex}"


def _export_appareils(headers: dict) -> list[dict]:
    r = requests.get(f"{API_BASE_URL}/users/me/export", headers=headers, timeout=15)
    assert r.status_code == 200, r.text
    return r.json()["donnees"]["appareils_push"]


def test_enregistrement_upsert_et_export_sans_jeton() -> None:
    h = _user()
    jeton = _jeton_unique("upsert")
    assert _enregistrer(h, jeton).status_code == 204
    assert _enregistrer(h, jeton, "ios").status_code == 204
    appareils = _export_appareils(h)
    assert [a["plateforme"] for a in appareils] == ["ios"]
    assert all("jeton" not in a for a in appareils)


def test_jeton_change_de_compte() -> None:
    h1, h2 = _user(), _user()
    jeton = _jeton_unique("partage")
    assert _enregistrer(h1, jeton).status_code == 204
    assert _enregistrer(h2, jeton).status_code == 204
    assert _export_appareils(h1) == []
    assert len(_export_appareils(h2)) == 1


def test_suppression_et_ownership() -> None:
    h1, h2 = _user(), _user()
    jeton = _jeton_unique("supp")
    assert _enregistrer(h1, jeton).status_code == 204
    assert _retirer(h2, jeton).status_code == 404
    assert len(_export_appareils(h1)) == 1
    assert _retirer(h1, jeton).status_code == 204
    assert _retirer(h1, jeton).status_code == 404


def test_validation_et_authentification() -> None:
    h = _user()
    assert _enregistrer(h, "court").status_code == 422
    assert _enregistrer(h, JETON_A, "windows").status_code == 422
    r = requests.post(f"{API_BASE_URL}/users/me/appareils", json={"plateforme": "android", "jeton": JETON_A}, timeout=10)
    assert r.status_code in (401, 403)


# --- Service envoyer_push : base SQLite en memoire, faux serveur FCM ---

@pytest.fixture()
def push():
    # Le service tourne en memoire : saute si l'application n'est pas importable dans cet environnement.
    return pytest.importorskip("app.push", exc_type=ImportError)


@pytest.fixture()
def models(push):
    from app import models

    return models


@pytest.fixture()
def settings(push):
    from app.config import settings

    return settings


@pytest.fixture()
def db(models):
    engine = create_engine("sqlite://")
    models.Base.metadata.create_all(engine, tables=[models.User.__table__, models.AppareilPush.__table__])
    with Session(engine) as session:
        user = models.User(email="p@example.com", password_hash="x")
        session.add(user)
        session.commit()
        session.add_all([
            models.AppareilPush(user_id=user.id, plateforme="android", jeton=JETON_A),
            models.AppareilPush(user_id=user.id, plateforme="ios", jeton=JETON_B),
        ])
        session.commit()
        session.info["user_id"] = user.id
        yield session


@pytest.fixture()
def faux_fcm(monkeypatch, settings):
    recues = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):  # noqa: N802
            corps = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            recues.append({"chemin": self.path, "auth": self.headers["Authorization"], "corps": corps})
            if corps["message"]["token"] == JETON_C:
                self.send_response(404)
                self.end_headers()
                self.wfile.write(b'{"error": {"status": "NOT_FOUND", "message": "projet inconnu"}}')
            elif corps["message"]["token"] == JETON_B:
                self.send_response(404)
                self.end_headers()
                self.wfile.write(b'{"error": {"details": [{"errorCode": "UNREGISTERED"}]}}')
            else:
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b'{"name": "ok"}')

        def log_message(self, *args):
            pass

    serveur = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=serveur.serve_forever, daemon=True).start()
    monkeypatch.setattr(settings, "fcm_base_url", f"http://127.0.0.1:{serveur.server_port}")
    yield recues
    serveur.shutdown()


def test_envoyer_push_sans_configuration(push, settings, db, monkeypatch) -> None:
    monkeypatch.setattr(settings, "fcm_credentials_file", "")
    monkeypatch.setattr(settings, "fcm_project_id", "")
    assert push.envoyer_push(db, db.info["user_id"], "Titre", "Corps", {}) == 0


def test_envoyer_push_requete_et_nettoyage_du_jeton_invalide(push, models, settings, db, faux_fcm, monkeypatch) -> None:
    monkeypatch.setattr(settings, "fcm_credentials_file", "/inutile.json")
    monkeypatch.setattr(settings, "fcm_project_id", "proj-test")
    monkeypatch.setattr(push, "_jeton_acces", lambda: "acces-test")
    envoyes = push.envoyer_push(db, db.info["user_id"], "Titre", "Corps", {"ruche_id": "r-1"})
    assert envoyes == 1
    assert len(faux_fcm) == 2
    premiere = faux_fcm[0]
    assert premiere["chemin"] == "/v1/projects/proj-test/messages:send"
    assert premiere["auth"] == "Bearer acces-test"
    assert premiere["corps"]["message"]["notification"] == {"title": "Titre", "body": "Corps"}
    assert premiere["corps"]["message"]["data"] == {"ruche_id": "r-1"}
    restants = db.scalars(select(models.AppareilPush.jeton)).all()
    assert restants == [JETON_A]


def test_404_sans_unregistered_conserve_le_jeton(push, models, settings, db, faux_fcm, monkeypatch) -> None:
    monkeypatch.setattr(settings, "fcm_credentials_file", "/inutile.json")
    monkeypatch.setattr(settings, "fcm_project_id", "proj-erreur")
    monkeypatch.setattr(push, "_jeton_acces", lambda: "acces-test")
    db.add(models.AppareilPush(user_id=db.info["user_id"], plateforme="ios", jeton=JETON_C))
    db.commit()
    push.envoyer_push(db, db.info["user_id"], "Titre", "Corps", {})
    restants = db.scalars(select(models.AppareilPush.jeton)).all()
    assert JETON_C in restants
    assert JETON_B not in restants


# --- Canal push de la tache de notifications (faux serveur FCM dans le conteneur API) ---

_SCRIPT_TACHE = """
import json, sys, threading
from datetime import date
from http.server import BaseHTTPRequestHandler, HTTPServer
from app import push
from app.config import settings
from app.database import SessionLocal
from app.notifications import executer
recues = []
class H(BaseHTTPRequestHandler):
    def do_POST(self):
        recues.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
        self.send_response(200); self.end_headers(); self.wfile.write(b"{}")
    def log_message(self, *a): pass
srv = HTTPServer(("127.0.0.1", 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
settings.fcm_base_url = f"http://127.0.0.1:{srv.server_port}"
push._jeton_acces = lambda: "acces"
with SessionLocal() as db:
    envois = executer(db, date.fromisoformat(sys.argv[1]), comptes=[sys.argv[2]])
print(json.dumps({"envois": [[e[1], e[3]] for e in envois], "recues": [r["message"] for r in recues]}))
"""


def _tache_fcm(email: str) -> dict:
    from test_notifications import CONTENEUR, LUNDI

    commande = ["docker", "exec", "-e", "FCM_CREDENTIALS_FILE=/inutile.json", "-e", "FCM_PROJECT_ID=proj-test",
                "-e", "NOTIFICATIONS_EMAIL_ACTIF=false", CONTENEUR, "python", "-c", _SCRIPT_TACHE, LUNDI, email]
    try:
        sortie = subprocess.run(commande, capture_output=True, text=True, timeout=60)
    except FileNotFoundError:
        pytest.skip("docker indisponible")
    if sortie.returncode != 0 and "No such container" in sortie.stderr:
        pytest.skip(f"conteneur {CONTENEUR} absent")
    assert sortie.returncode == 0, sortie.stderr[-2000:]
    return json.loads(sortie.stdout.strip().splitlines()[-1])


def test_tache_push_fcm_journal_canal_push_sans_cellules_ni_email() -> None:
    from test_notifications import _appareil, _journal, _preparer_complet

    headers, email, ruche_id = _preparer_complet()
    _appareil(headers)
    resultat = _tache_fcm(email)
    assert sorted(resultat["envois"]) == [["fin_traitement", "push"], ["resume_surveillance", "push"]]
    assert len(resultat["recues"]) == 2
    for message in resultat["recues"]:
        assert message["data"]["ruche_id"] == ruche_id and message["data"]["type"] in {"fin_traitement", "resume_surveillance"}
        assert "N1" not in message["notification"]["body"]  # pas de donnee apicole
    assert {(n["type"], n["canal"]) for n in _journal(headers)} == {("fin_traitement", "push"), ("resume_surveillance", "push")}
    assert _tache_fcm(email) == {"envois": [], "recues": []}  # idempotent


def test_tache_push_fcm_sans_appareil_rien_n_est_journalise() -> None:
    from test_notifications import _journal, _preparer_complet

    headers, email, _ = _preparer_complet()
    assert _tache_fcm(email) == {"envois": [], "recues": []}
    assert _journal(headers) == []
