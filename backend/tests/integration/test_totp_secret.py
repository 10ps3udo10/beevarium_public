"""Chiffrement au repos du secret TOTP : fonctions pures, sans stack."""

import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

# Teste le code de l'application (pas l'API HTTP) : il faut ses dependances. Le venv local
# en Python 3.10 ne peut pas les installer (SQLAlchemy 2.1) ; la CI les installe et lance ce test.
pytest.importorskip("cryptography")
pytest.importorskip("sqlalchemy", minversion="2.1")
from cryptography.fernet import Fernet  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from app import chiffrer_totp, totp_secret  # noqa: E402

SECRET = "JBSWY3DPEHPK3PXP"


def test_aller_retour():
    cle = Fernet.generate_key().decode()
    stocke = totp_secret.chiffrer(SECRET, cle)
    assert stocke.startswith("enc:v1:") and SECRET not in stocke
    assert totp_secret.dechiffrer(stocke, cle) == SECRET


def test_sans_cle_ecriture_et_lecture_en_clair():
    assert totp_secret.chiffrer(SECRET, "") == SECRET
    assert totp_secret.dechiffrer(SECRET, "") == SECRET


def test_valeur_en_clair_lue_avec_cle():
    assert totp_secret.dechiffrer(SECRET, Fernet.generate_key().decode()) == SECRET


def test_valeur_chiffree_sans_cle_erreur():
    stocke = totp_secret.chiffrer(SECRET, Fernet.generate_key().decode())
    with pytest.raises(totp_secret.SecretTotpIllisible) as err:
        totp_secret.dechiffrer(stocke, "")
    assert SECRET not in str(err.value)


def test_mauvaise_cle_erreur():
    stocke = totp_secret.chiffrer(SECRET, Fernet.generate_key().decode())
    with pytest.raises(totp_secret.SecretTotpIllisible) as err:
        totp_secret.dechiffrer(stocke, Fernet.generate_key().decode())
    assert SECRET not in str(err.value)


class _FauxDb:
    def __init__(self, users):
        self.users, self.commits = users, 0

    def scalars(self, _requete):
        return self.users

    def commit(self):
        self.commits += 1


def test_script_idempotent_et_a_blanc():
    cle = Fernet.generate_key().decode()
    users = [SimpleNamespace(mfa_secret=SECRET), SimpleNamespace(mfa_secret=totp_secret.chiffrer(SECRET, cle))]
    assert chiffrer_totp.chiffrer_tous(_FauxDb(users), cle, a_blanc=True) == (1, 1)
    assert users[0].mfa_secret == SECRET  # a blanc : rien d'ecrit
    db = _FauxDb(users)
    assert chiffrer_totp.chiffrer_tous(db, cle, a_blanc=False) == (1, 1)
    chiffre = users[0].mfa_secret
    assert totp_secret.dechiffrer(chiffre, cle) == SECRET
    assert chiffrer_totp.chiffrer_tous(db, cle, a_blanc=False) == (0, 2)
    assert users[0].mfa_secret == chiffre  # pas de double chiffrement
