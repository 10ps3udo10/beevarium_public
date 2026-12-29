"""Notifications par e-mail et push (docs/24-cadrage-notifications.md).

Les e-mails ne partent que si NOTIFICATIONS_EMAIL_ACTIF est vrai (faux pendant la beta) ; le push
(app/push.py) seulement si FCM est configure, ou avec --capture. Journal : un canal par ligne.

Lancee chaque jour par le timer systemd : `python -m app.notifications [--date AAAA-MM-JJ] [--a-blanc]`.
Un e-mail par type et par compte (les ruches sont regroupees), jamais deux fois pour la meme
cle (table `notifications_envoyees`). `--a-blanc` (ou NOTIFICATIONS_A_BLANC=1) journalise sans
envoyer ni ecrire dans le journal. Les adresses et jetons ne sont jamais journalises ici.
"""
import argparse
import json
import logging
import os
import re
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from typing import Callable
from zoneinfo import ZoneInfo

from sqlalchemy import exists, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import models, push
from app.config import settings
from app.database import SessionLocal
from app.emailer import send_email
from app.notifications_prefs import creer_jeton, preferences
from app.notifications_textes import LIGNES, rendre, rendre_push
from app.surveillance import watch_reasons

logger = logging.getLogger("beevarium.notifications")

JALONS_DECLARATION = ((9, 1), (12, 1), (12, 20))
# Un jalon de declaration part jusqu'a 3 jours apres sa date : un echec SMTP est retente les jours suivants.
RATTRAPAGE_DECLARATION_JOURS = 3
# Rappel des cellules royales : 7 jours apres la visite, avec 2 jours de tolerance si un passage est manque.
CELLULES_JOURS_MIN, CELLULES_JOURS_MAX = 7, 9
# Fin de traitement : meme tolerance, pour ne pas perdre le rappel apres un passage manque.
TRAITEMENT_TOLERANCE_JOURS = 3
# Verrou PostgreSQL : deux executions simultanees (timer et lancement manuel) ne doivent pas doubler les envois.
VERROU_NOTIFICATIONS = 7_240_001
PARIS = ZoneInfo("Europe/Paris")
MAX_RUCHES_PAR_LIGNE = 5

Envoyeur = Callable[..., bool]
Pousseur = Callable[..., int]
# (cles de journal, lignes de l'e-mail, details a conserver, ids des ruches concernees)
Contenu = tuple[list[str], list[str], list[str] | None, set]


def _jour_paris() -> date:
    return datetime.now(ZoneInfo("Europe/Paris")).date()


def _jour(valeur) -> date | None:
    """Jour calendaire a Paris (une visite du soir en UTC peut tomber le lendemain a Paris)."""
    if isinstance(valeur, datetime):
        return (valeur.astimezone(PARIS) if valeur.tzinfo else valeur).date()
    return valeur


def _jalon_declaration(jour: date) -> date | None:
    """Dernier jalon atteint depuis RATTRAPAGE_DECLARATION_JOURS jours au plus, sinon None."""
    atteints = [date(jour.year, m, j) for m, j in JALONS_DECLARATION if date(jour.year, m, j) <= jour]
    if atteints and (jour - max(atteints)).days <= RATTRAPAGE_DECLARATION_JOURS:
        return max(atteints)
    return None


_NOMBRES = re.compile(r"\d+(?:[.,]\d+)?")


def _cle_motif(ruche_id, motif: str) -> str:
    # Les nombres changent chaque jour (« depuis 23 jours ») : seul le type de motif compte.
    return f"{ruche_id}|{_NOMBRES.sub('#', motif)}"


def _champs_ruche(hive: models.Ruche, ruchers: dict) -> str:
    return f"{hive.identifiant_personnalise} ({ruchers.get(hive.rucher_id, '-')})"


def _contenus(db: Session, jour: date, users: list[models.User], hives_par_user: dict) -> dict:
    """Notifications dues : {(user_id, type): (cles, lignes, details, ruches)}, avant filtre du journal."""
    prefs = {u.id: preferences(u) for u in users}
    ruchers = {r.id: r.nom for r in db.query(models.Rucher.id, models.Rucher.nom).filter(models.Rucher.user_id.in_(prefs)).all()}
    dus: dict[tuple, Contenu] = {}

    langues = {u.id: (u.langue if u.langue in LIGNES else "fr") for u in users}
    jalon = _jalon_declaration(jour)
    for user in users:
        p = prefs[user.id]
        if jalon and p["declaration"] and p["declaration_faite_annee"] != jour.year:
            dus[(user.id, "declaration")] = ([f"declaration-{jalon.isoformat()}"], [], None, set())

    # Cellules royales : derniere visite de chaque ruche, une seule requete.
    avec_cellules = [u for u in users if prefs[u.id]["cellules_royales"]]
    ids = [h.id for u in avec_cellules for h in hives_par_user[u.id]]
    if ids:
        V = models.VisiteRuche
        derniere = {
            v.ruche_id: v
            for v in db.query(V).filter(V.ruche_id.in_(ids)).order_by(V.ruche_id, V.date_visite.desc()).distinct(V.ruche_id).all()
        }
        for user in avec_cellules:
            cles, lignes = [], []
            for hive in sorted(hives_par_user[user.id], key=lambda h: h.identifiant_personnalise):
                visite = derniere.get(hive.id)
                jour_visite = _jour(visite.date_visite) if visite else None
                if visite is None or visite.cellules_royales is not True or jour_visite is None:
                    continue
                if CELLULES_JOURS_MIN <= (jour - jour_visite).days <= CELLULES_JOURS_MAX:
                    cles.append(f"cellules-{visite.id}")
                    lignes.append(f"{_champs_ruche(hive, ruchers)} - {LIGNES[langues[user.id]]['visite']} {jour_visite:%d/%m}")
            if cles:
                dus[(user.id, "cellules_royales")] = (cles, lignes, None, set())

    # Fin de traitement : date de fin prevue atteinte (une ligne par ruche, regroupee par traitement).
    # Seules les ruches actives en rucher comptent (ni demontees, ni archivees, ni a l'atelier, ni mortes).
    actives = {h.id for hives in hives_par_user.values() for h in hives}
    avec_traitement = [u.id for u in users if prefs[u.id]["fin_traitement"]]
    if avec_traitement:
        I = models.InterventionSanitaire
        lignes_sql = (
            db.query(I)
            .filter(
                I.user_id.in_(avec_traitement), I.traitement_id.is_not(None), I.date_fin.is_not(None),
                I.date_fin <= jour, I.date_fin >= jour - timedelta(days=TRAITEMENT_TOLERANCE_JOURS),
            )
            .order_by(I.date_fin, I.traitement_id, I.ruche_identifiant)
            .all()
        )
        groupes: dict = defaultdict(list)
        for ligne in lignes_sql:
            if ligne.ruche_id not in actives:
                continue
            groupes[(ligne.user_id, ligne.traitement_id)].append(ligne)
        par_user: dict = defaultdict(lambda: ([], [], set()))
        for (user_id, traitement_id), membres in groupes.items():
            noms = [m.ruche_identifiant or "?" for m in membres]
            suite = f" +{len(noms) - MAX_RUCHES_PAR_LIGNE}" if len(noms) > MAX_RUCHES_PAR_LIGNE else ""
            premier = membres[0]
            textes = LIGNES[langues[user_id]]
            libelle = premier.produit or textes["traitement"]
            lieu = f" - {premier.rucher_nom}" if premier.rucher_nom else ""
            par_user[user_id][0].append(f"traitement-{traitement_id}")
            par_user[user_id][2].update(m.ruche_id for m in membres)
            par_user[user_id][1].append(f"{libelle}{lieu} : {', '.join(noms[:MAX_RUCHES_PAR_LIGNE])}{suite} ({textes['fin']} {premier.date_fin:%d/%m})")
        for user_id, (cles, lignes, ruches) in par_user.items():
            dus[(user_id, "fin_traitement")] = (cles, lignes, None, ruches)

    # Resume « ruches a surveiller » : les motifs sont calcules en une fois pour tous les comptes concernes.
    iso = jour.isocalendar()
    concernes = [
        u for u in users
        if prefs[u.id]["resume_surveillance"]
        and (prefs[u.id]["resume_frequence"] == "quotidien" or iso.weekday >= prefs[u.id]["resume_jour"])
    ]
    if concernes:
        hives = [h for u in concernes for h in hives_par_user[u.id]]
        motifs = watch_reasons(db, hives, datetime.combine(jour, time(12, 0), tzinfo=timezone.utc))
        derniers = {}
        if any(prefs[u.id]["resume_frequence"] == "quotidien" for u in concernes):
            derniers = {
                n.user_id: n.details or []
                for n in db.query(models.NotificationEnvoyee)
                .filter(models.NotificationEnvoyee.user_id.in_([u.id for u in concernes]), models.NotificationEnvoyee.type == "resume_surveillance")
                .order_by(models.NotificationEnvoyee.user_id, models.NotificationEnvoyee.envoye_le.desc())
                .distinct(models.NotificationEnvoyee.user_id)
                .all()
            }
        for user in concernes:
            lignes, details, ruches = [], [], set()
            for hive in sorted(hives_par_user[user.id], key=lambda h: h.identifiant_personnalise):
                if hive.id in motifs:
                    lignes.append(f"{_champs_ruche(hive, ruchers)} : {' ; '.join(motifs[hive.id])}")
                    details += [_cle_motif(hive.id, m) for m in motifs[hive.id]]
                    ruches.add(hive.id)
            if not lignes:
                continue
            quotidien = prefs[user.id]["resume_frequence"] == "quotidien"
            if quotidien and not set(details) - set(derniers.get(user.id, [])):
                continue
            cle = f"resume-{jour.isoformat()}" if quotidien else f"resume-{iso.year}-W{iso.week:02d}"
            dus[(user.id, "resume_surveillance")] = ([cle], lignes, details, ruches)
    return dus


def executer(db: Session, jour: date, a_blanc: bool = False, envoyer: Envoyeur = send_email, comptes: list[str] | None = None,
             pousser: Pousseur | None = None) -> list[tuple]:
    """Envoie les notifications dues ce jour ; retourne [(user_id, type, nombre_de_lignes, canal)] des envois faits (ou simules).

    `pousser` : fonction d'envoi push ; par defaut `push.envoyer_push` si le push est configure, sinon pas de push.
    Verrou consultatif sur une connexion dediee (il survit aux commit de la session) : si une autre
    execution est en cours, on sort sans rien faire.
    """
    if pousser is None and push.push_actif():
        pousser = push.envoyer_push
    with db.get_bind().connect() as verrou:
        if not verrou.execute(text("SELECT pg_try_advisory_lock(:cle)"), {"cle": VERROU_NOTIFICATIONS}).scalar():
            logger.warning("Une autre execution des notifications est en cours : abandon")
            return []
        try:
            return _executer(db, jour, a_blanc, envoyer, comptes, pousser)
        finally:
            verrou.execute(text("SELECT pg_advisory_unlock(:cle)"), {"cle": VERROU_NOTIFICATIONS})


def _journaliser(db: Session, user_id, type_: str, cles: list[str], canal: str, details) -> bool:
    try:
        db.execute(insert(models.NotificationEnvoyee).values([
            {"user_id": user_id, "type": type_, "cle": c, "canal": canal, "details": details} for c in cles
        ]).on_conflict_do_nothing())
        db.commit()
        return True
    except Exception:
        db.rollback()
        logger.exception("Journal non ecrit pour la notification %s du compte %s", type_, user_id)
        return False


def _executer(db: Session, jour: date, a_blanc: bool, envoyer: Envoyeur, comptes: list[str] | None, pousser: Pousseur | None) -> list[tuple]:
    email_actif = settings.notifications_email_actif
    if not email_actif and pousser is None:
        return []
    requete = db.query(models.User).filter(exists().where(
        models.Ruche.user_id == models.User.id, models.Ruche.rucher_id.is_not(None),
        models.Ruche.is_at_atelier.is_(False), models.Ruche.archived_at.is_(None),
    ))
    if comptes:  # tests : restreint l'execution a quelques comptes
        requete = requete.filter(models.User.email.in_([c.lower() for c in comptes]))
    users = requete.all()
    if not users:
        return []
    hives_par_user: dict = defaultdict(list)
    hives = db.query(models.Ruche).filter(
        models.Ruche.user_id.in_([u.id for u in users]), models.Ruche.rucher_id.is_not(None),
        models.Ruche.is_at_atelier.is_(False), models.Ruche.archived_at.is_(None),
    ).all()
    mortes = {
        t.ruche_id for t in db.query(models.RucheTag.ruche_id, models.RucheTag.expires_at).filter(
            models.RucheTag.ruche_id.in_([h.id for h in hives]), models.RucheTag.libelle == "colonie morte",
        ) if t.expires_at is None or t.expires_at > datetime.now(timezone.utc)
    }
    for hive in hives:
        if hive.id not in mortes:
            hives_par_user[hive.user_id].append(hive)

    dus = _contenus(db, jour, users, hives_par_user)
    toutes_cles = {cle for cles, _, _, _ in dus.values() for cle in cles}
    deja = {
        (n.user_id, n.type, n.cle, n.canal)
        for n in db.query(models.NotificationEnvoyee).filter(
            models.NotificationEnvoyee.user_id.in_([u.id for u in users]),
            models.NotificationEnvoyee.cle.in_(toutes_cles),
            models.NotificationEnvoyee.canal.in_(("email", "push")),
        )
    } if toutes_cles else set()
    # Comptes ayant au moins un appareil push : une seule requete.
    avec_appareil = set(db.scalars(
        select(models.AppareilPush.user_id).where(models.AppareilPush.user_id.in_([u.id for u in users])).distinct()
    )) if pousser else set()

    def a_envoyer(user_id, type_, cles, lignes, canal):
        nouvelles = [c for c in cles if (user_id, type_, c, canal) not in deja]
        if type_ != "declaration" and len(nouvelles) < len(cles):
            # Cles deja envoyees : ne garder que les lignes correspondantes (listes alignees sauf declaration).
            lignes = [l for c, l in zip(cles, lignes) if c in nouvelles]
        return nouvelles, lignes

    par_id = {u.id: u for u in users}
    envois = []
    for (user_id, type_), (cles, lignes_dues, details, ruches) in sorted(dus.items(), key=lambda kv: (str(kv[0][0]), kv[0][1])):
        user = par_id[user_id]
        if email_actif:
            nouvelles, lignes = a_envoyer(user_id, type_, cles, lignes_dues, "email")
            if nouvelles and a_blanc:
                logger.info("A blanc : %s pour le compte %s (%d ligne(s))", type_, user_id, len(lignes))
                envois.append((user_id, type_, len(lignes), "email"))
            elif nouvelles:
                base = settings.public_base_url.rstrip("/")
                lien_desabo = f"{base}/notifications/desabonner?jeton={creer_jeton(user_id, type_)}"
                sujet, texte, html = rendre(type_, user.langue or "fr", user.prenom, lignes, f"{base}/app/", lien_desabo)
                try:
                    envoye = envoyer(user.email, sujet, texte, html_body=html, headers={
                        "List-Unsubscribe": f"<{lien_desabo}>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                    })
                except Exception:  # un compte en erreur ne bloque pas les autres
                    logger.exception("Echec de la notification %s pour le compte %s", type_, user_id)
                    envoye = False
                if not envoye:
                    logger.warning("Notification %s non envoyee au compte %s : reessayee au prochain passage", type_, user_id)
                elif _journaliser(db, user_id, type_, nouvelles, "email", details):
                    envois.append((user_id, type_, len(lignes), "email"))
        # Pas de push pour cellules_royales : la notification locale native (js/mobile/rappels.js, lot N2)
        # couvre deja J+7 sur le telephone, un push ferait doublon.
        if pousser and type_ != "cellules_royales" and user_id in avec_appareil:
            nouvelles, lignes = a_envoyer(user_id, type_, cles, lignes_dues, "push")
            if not nouvelles:
                continue
            if a_blanc:
                logger.info("A blanc : push %s pour le compte %s (%d ligne(s))", type_, user_id, len(lignes))
                envois.append((user_id, type_, len(lignes), "push"))
                continue
            titre, corps = rendre_push(type_, user.langue or "fr", len(lignes))
            donnees = {"type": type_}
            if len(ruches) == 1:
                donnees["ruche_id"] = str(next(iter(ruches)))
            try:
                nb = pousser(db, user_id, titre, corps, donnees)
            except Exception:
                logger.exception("Echec du push %s pour le compte %s", type_, user_id)
                continue
            # Aucun appareil joint (0) : rien n'est journalise, l'envoi est retente dans les fenetres existantes.
            if nb >= 1 and _journaliser(db, user_id, type_, nouvelles, "push", details):
                envois.append((user_id, type_, len(lignes), "push"))
    logger.info("Notifications : %d envoi(s)%s", len(envois), " (a blanc)" if a_blanc else "")
    return envois


def _capturer(to_email: str, subject: str, text_body: str, html_body: str | None = None, headers: dict | None = None) -> bool:
    print(json.dumps({"canal": "email", "to": to_email, "subject": subject, "text": text_body, "html": html_body, "headers": headers or {}}), flush=True)
    return True


def _capturer_push(db, user_id, titre: str, corps: str, donnees: dict | None = None) -> int:
    print(json.dumps({"canal": "push", "user_id": str(user_id), "titre": titre, "corps": corps, "donnees": donnees or {}}), flush=True)
    return 1


def _capturer_echec(*_args, **_kwargs) -> bool:
    return False


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.notifications")
    parser.add_argument("--date", type=date.fromisoformat, default=None, help="jour simule (AAAA-MM-JJ), defaut : aujourd'hui a Paris")
    parser.add_argument("--a-blanc", action="store_true", default=os.getenv("NOTIFICATIONS_A_BLANC") == "1",
                        help="journalise sans envoyer ni ecrire (aussi : NOTIFICATIONS_A_BLANC=1)")
    parser.add_argument("--capture", action="store_true", help="tests : affiche chaque e-mail en JSON au lieu de l'envoyer (dev/test/local uniquement)")
    parser.add_argument("--capture-echec", action="store_true", help="tests : comme --capture mais l'envoi echoue (rien n'est journalise)")
    parser.add_argument("--compte", action="append", help="tests : limite l'execution a ce compte (repetable)")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
    envoyer = send_email
    if args.capture or args.capture_echec:
        if settings.environment.lower() not in {"dev", "test", "local"}:
            raise SystemExit("--capture est reserve aux environnements dev/test/local")
        envoyer = _capturer_echec if args.capture_echec else _capturer
        pousser = (lambda *_a, **_k: 0) if args.capture_echec else _capturer_push
    else:
        pousser = None
    logger.info("Canaux de notification actifs : e-mail=%s push=%s", settings.notifications_email_actif,
                bool(pousser) or push.push_actif())
    with SessionLocal() as db:
        executer(db, args.date or _jour_paris(), a_blanc=args.a_blanc, envoyer=envoyer, comptes=args.compte, pousser=pousser)


if __name__ == "__main__":
    main()
