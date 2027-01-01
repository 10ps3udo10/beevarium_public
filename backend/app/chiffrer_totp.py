"""Chiffre les secrets TOTP existants : python -m app.chiffrer_totp [--a-blanc]. Idempotent, n'affiche jamais un secret."""

import argparse
import sys

from sqlalchemy import select

from app import models, totp_secret
from app.config import settings
from app.database import SessionLocal


def chiffrer_tous(db, cle: str, *, a_blanc: bool) -> tuple[int, int]:
    """Retourne (a chiffrer ou chiffres, deja chiffres)."""
    faits = deja = 0
    for user in db.scalars(select(models.User).where(models.User.mfa_secret.is_not(None))):
        if totp_secret.est_chiffre(user.mfa_secret):
            deja += 1
            continue
        faits += 1
        if not a_blanc:
            user.mfa_secret = totp_secret.chiffrer(user.mfa_secret, cle)
    if not a_blanc:
        db.commit()
    return faits, deja


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--a-blanc", action="store_true", help="compte sans ecrire")
    args = parser.parse_args()
    if not settings.totp_encryption_key:
        print("TOTP_ENCRYPTION_KEY absente : rien n'a ete fait.", file=sys.stderr)
        return 1
    with SessionLocal() as db:
        faits, deja = chiffrer_tous(db, settings.totp_encryption_key, a_blanc=args.a_blanc)
    verbe = "a chiffrer" if args.a_blanc else "chiffres"
    print(f"{faits} secret(s) {verbe}, {deja} deja chiffre(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
