"""Session de 30 jours prolongee par POST /auth/refresh ; session courte pour un administrateur."""

import base64
import json
import time

import requests

from test_creation_rapide import API_BASE_URL, _user
from test_mfa_admin import _psql

JOUR = 86400


def _duree(jeton: str) -> float:
    corps = jeton.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(corps + "=" * (-len(corps) % 4)))["exp"] - time.time()


def test_session_de_30_jours_prolongee() -> None:
    headers = _user(premium=False)
    assert 29 * JOUR < _duree(headers["Authorization"].split()[1]) <= 30 * JOUR
    reponse = requests.post(f"{API_BASE_URL}/auth/refresh", headers=headers, timeout=10)
    assert reponse.status_code == 200, reponse.text
    jeton = reponse.json()["access_token"]
    assert 29 * JOUR < _duree(jeton) <= 30 * JOUR
    assert "Max-Age=25" in reponse.headers["set-cookie"]
    assert requests.get(f"{API_BASE_URL}/auth/me", headers={"Authorization": f"Bearer {jeton}"}, timeout=10).status_code == 200


def test_pas_de_prolongation_apres_deconnexion() -> None:
    headers = _user(premium=False)
    assert requests.post(f"{API_BASE_URL}/auth/logout", headers=headers, timeout=10).status_code == 200
    assert requests.post(f"{API_BASE_URL}/auth/refresh", headers=headers, timeout=10).status_code == 401


def test_administrateur_non_prolonge() -> None:
    headers = _user(premium=False)
    email = requests.get(f"{API_BASE_URL}/auth/me", headers=headers, timeout=10).json()["email"]
    _psql("UPDATE users SET is_admin = true WHERE email = :'email';", email=email)
    reponse = requests.post(f"{API_BASE_URL}/auth/refresh", headers=headers, timeout=10)
    assert reponse.status_code == 204 and "set-cookie" not in reponse.headers
    connexion = requests.post(f"{API_BASE_URL}/auth/login", json={"email": email, "password": "motdepasse123"}, timeout=10)
    assert _duree(connexion.json()["access_token"]) <= 3600
    _psql("UPDATE users SET is_admin = false WHERE email = :'email';", email=email)
