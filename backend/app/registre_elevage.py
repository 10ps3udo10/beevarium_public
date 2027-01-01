"""Construction du registre d'elevage, en tableur ou en PDF (lot R-D).

Beevarium aide l'apiculteur a produire son registre ; il le produit, le complete et
en reste responsable. Aucune garantie de conformite (arrete du 5 juin 2000).
"""
from datetime import date, datetime, time, timedelta, timezone
from io import BytesIO
import re
from uuid import UUID
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import CondPageBreak, LongTable, Paragraph, SimpleDocTemplate
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app import models
from app.routers.traitements import _grouper

MENTION = (
    "Document genere par Beevarium pour aider l'apiculteur a tenir son registre d'elevage "
    "(arrete du 5 juin 2000). L'apiculteur produit son registre, le verifie, le complete si besoin "
    "et en reste seul responsable. Beevarium ne garantit pas la conformite de ce document."
)
DUREE_CONSERVATION_JOURS = 5 * 366
NON_RENSEIGNE = "non renseigne"
LIBELLES_MOUVEMENT = {
    "creation": "Creation",
    "deplacement": "Deplacement",
    "vers_atelier": "Mise a l'atelier",
    "depuis_atelier": "Sortie de l'atelier",
    "demontage": "Demontage",
}
# Les libelles fixes sont ecrits sans accents (xlsx, interface) ; le PDF les retablit.
# Applique aux seuls textes fixes, jamais aux saisies de l'utilisateur.
ACCENTS = {
    "a": "à", "arrete": "arrêté", "complete": "complète", "concernees": "concernées", "conformite": "conformité",
    "creation": "création", "debut": "début", "declaration": "déclaration", "demontage": "démontage",
    "deplacement": "déplacement", "derniere": "dernière", "elevage": "élevage", "entree": "entrée", "genere": "généré",
    "mortalites": "mortalités", "numero": "numéro", "perimetre": "périmètre", "periode": "période", "pieces": "pièces",
    "quantite": "quantité", "rattachees": "rattachées", "recepisse": "récépissé", "recoltes": "récoltes",
    "renseigne": "renseigné", "telephone": "téléphone", "unite": "unité", "verifie": "vérifie",
}
_MOTS = re.compile(r"\b(" + "|".join(ACCENTS) + r")\b", re.IGNORECASE)


def _accentuer(texte: str) -> str:
    def remplacer(mot: re.Match) -> str:
        accentue = ACCENTS[mot[0].lower()]
        return accentue[0].upper() + accentue[1:] if mot[0][0].isupper() else accentue

    return _MOTS.sub(remplacer, texte)


def champs_manquants(user: models.User) -> list[str]:
    champs = [
        ("Nom de l'exploitation", user.nom_exploitation),
        ("Adresse", user.adresse),
        ("Code postal", user.code_postal),
        ("Commune", user.commune),
        ("Telephone", user.telephone),
        ("Numero d'apiculteur (NAPI)", user.napi),
        ("SIRET", user.siret),
    ]
    return [libelle for libelle, valeur in champs if not (valeur or "").strip()]


def periode_par_defaut(du: date | None, au: date | None) -> tuple[date, date]:
    fin = au or date.today()
    debut = du or fin - timedelta(days=DUREE_CONSERVATION_JOURS)
    return debut, fin


def _debut(jour: date) -> datetime:
    return datetime.combine(jour, time.min, tzinfo=timezone.utc)


def _fin(jour: date) -> datetime:
    return datetime.combine(jour + timedelta(days=1), time.min, tzinfo=timezone.utc)


def _jour(valeur):
    return valeur.date() if isinstance(valeur, datetime) else valeur


def _nombre(valeur):
    return float(valeur) if valeur is not None else None


def _ecrire(feuille, ligne: list, style_date: str = "DD/MM/YYYY") -> None:
    feuille.append(ligne)
    for cellule in feuille[feuille.max_row]:
        # Une saisie libre commencant par "=" ne doit jamais devenir une formule.
        if isinstance(cellule.value, str):
            cellule.data_type = "s"
        elif isinstance(cellule.value, date):
            cellule.number_format = style_date
        cellule.alignment = Alignment(vertical="top", wrap_text=True)


def _feuille_tableau(classeur: Workbook, titre: str, entetes: list[str], lignes: list[list], largeurs: list[int]) -> None:
    feuille = classeur.create_sheet(titre)
    feuille.append(entetes)
    for cellule in feuille[1]:
        cellule.font = Font(bold=True, color="FFFFFF")
        cellule.fill = PatternFill("solid", fgColor="8A5A00")
        cellule.alignment = Alignment(vertical="center", wrap_text=True)
    for ligne in lignes:
        _ecrire(feuille, ligne)
    for index, largeur in enumerate(largeurs, start=1):
        feuille.column_dimensions[get_column_letter(index)].width = largeur
    feuille.freeze_panes = "A2"


def construire_registre(
    db: Session,
    user: models.User,
    *,
    rucher: models.Rucher | None,
    ruche: models.Ruche | None,
    du: date,
    au: date,
    pdf: bool = False,
) -> bytes:
    fr = _accentuer if pdf else str
    uid = user.id
    perimetre = ruche.rucher if ruche is not None and rucher is None else rucher
    manquants = champs_manquants(user)

    # Ruchers (etat a la date de generation).
    q_ruchers = db.query(models.Rucher).filter(models.Rucher.user_id == uid)
    if perimetre is not None:
        q_ruchers = q_ruchers.filter(models.Rucher.id == perimetre.id)
    ruchers = q_ruchers.order_by(models.Rucher.nom).all()
    q_compte = db.query(models.Ruche).filter(models.Ruche.user_id == uid, models.Ruche.archived_at.is_(None), models.Ruche.rucher_id.is_not(None))
    if ruche is not None:
        q_compte = q_compte.filter(models.Ruche.id == ruche.id)
    compte: dict = {}
    for r in q_compte.all():
        compte[r.rucher_id] = compte.get(r.rucher_id, 0) + 1
    lignes_ruchers = [
        [r.nom, r.commune, r.code_postal, _nombre(r.latitude), _nombre(r.longitude), r.type_terrain, r.statut_activite, compte.get(r.id, 0)]
        for r in ruchers
    ]

    # Mouvements.
    M = models.MouvementRuche
    q_mouv = db.query(M).filter(M.user_id == uid, M.date_mouvement >= _debut(du), M.date_mouvement < _fin(au))
    if ruche is not None:
        q_mouv = q_mouv.filter(M.ruche_id == ruche.id)
    elif rucher is not None:
        q_mouv = q_mouv.filter(or_(M.rucher_origine_id == rucher.id, M.rucher_destination_id == rucher.id))
    lignes_mouv = [
        [_jour(m.date_mouvement), m.ruche_identifiant, fr(LIBELLES_MOUVEMENT.get(m.type_mouvement, m.type_mouvement)), m.rucher_origine_nom, m.rucher_destination_nom]
        for m in q_mouv.order_by(M.date_mouvement, M.created_at).all()
    ]

    # Interventions sanitaires et traitements.
    I = models.InterventionSanitaire
    q_int = db.query(I).filter(I.user_id == uid, I.date_action >= _debut(du), I.date_action < _fin(au))
    if ruche is not None:
        q_int = q_int.filter(I.ruche_id == ruche.id)
    elif rucher is not None:
        q_int = q_int.filter(I.rucher_id == rucher.id)
    entrees = _grouper(db, q_int.order_by(I.date_action, I.id).all())
    lignes_trait = []
    for e in entrees:
        identifiants = sorted({r.identifiant for r in e.ruches if r.identifiant})
        lignes_trait.append([
            e.date_debut or _jour(e.date_action),
            e.date_fin,
            e.rucher_nom,
            ", ".join(identifiants),
            len(e.ruches),
            e.type_intervention,
            e.produit,
            e.substance_active,
            e.lot,
            _nombre(e.quantite),
            e.unite,
            e.ordonnance_ref,
            e.details,
        ])

    # Mortalites : fin de la reine active pour colonie morte, ou a defaut date de pose du tag.
    R = models.Reine
    T = models.RucheTag
    q_mort = (
        db.query(R.ruche_id, R.date_fin, models.Ruche)
        .join(models.Ruche, models.Ruche.id == R.ruche_id)
        .filter(models.Ruche.user_id == uid, R.motif_fin == "colonie_morte", R.date_fin.is_not(None))
    )
    q_tag = (
        db.query(T.ruche_id, T.created_at, models.Ruche)
        .join(models.Ruche, models.Ruche.id == T.ruche_id)
        .filter(models.Ruche.user_id == uid, func.lower(T.libelle) == "colonie morte")
    )
    if ruche is not None:
        q_mort = q_mort.filter(models.Ruche.id == ruche.id)
        q_tag = q_tag.filter(models.Ruche.id == ruche.id)
    elif rucher is not None:
        q_mort = q_mort.filter(models.Ruche.rucher_id == rucher.id)
        q_tag = q_tag.filter(models.Ruche.rucher_id == rucher.id)
    morts: dict = {}
    for ruche_id, date_mort, r in q_mort.all():
        morts[ruche_id] = (date_mort, r)
    for ruche_id, date_mort, r in q_tag.all():
        morts.setdefault(ruche_id, (date_mort, r))
    noms = {r.id: r.nom for r in ruchers} if perimetre is not None else {r.id: r.nom for r in db.query(models.Rucher).filter(models.Rucher.user_id == uid).all()}
    lignes_mort = sorted(
        ([_jour(date_mort), r.identifiant_personnalise, noms.get(r.rucher_id)] for date_mort, r in morts.values() if _debut(du) <= date_mort < _fin(au)),
        key=lambda ligne: (ligne[0], ligne[1]),
    )

    # Recoltes et lots de miel (les recoltes survivent a la suppression de la ruche).
    Rc = models.Recolte
    q_rec = db.query(Rc, models.LotMiel.numero).outerjoin(models.LotMiel, Rc.lot_id == models.LotMiel.id).filter(
        Rc.user_id == uid, Rc.date_recolte >= _debut(du), Rc.date_recolte < _fin(au)
    )
    if ruche is not None:
        q_rec = q_rec.filter(Rc.ruche_id == ruche.id)
    elif rucher is not None:
        q_rec = q_rec.filter(Rc.rucher_id == rucher.id)
    lignes_rec = [
        [_jour(rc.date_recolte), rc.ruche_identifiant, rc.rucher_nom, _nombre(rc.poids_miel_kg), numero]
        for rc, numero in q_rec.order_by(Rc.date_recolte, Rc.id).all()
    ]

    L = models.LotMiel
    q_lots = db.query(L).filter(L.user_id == uid, L.date_extraction >= du, L.date_extraction <= au)
    if ruche is not None or rucher is not None:
        sous = db.query(Rc.lot_id).filter(Rc.user_id == uid, Rc.lot_id.is_not(None))
        sous = sous.filter(Rc.ruche_id == ruche.id) if ruche is not None else sous.filter(Rc.rucher_id == rucher.id)
        q_lots = q_lots.filter(L.id.in_(sous))
    lots = q_lots.order_by(L.date_extraction, L.numero).all()
    agregats: dict = {}
    if lots:
        for lot_id, nombre, poids, noms_ruchers in (
            db.query(Rc.lot_id, func.count(Rc.id), func.coalesce(func.sum(Rc.poids_miel_kg), 0), func.array_agg(func.distinct(Rc.rucher_nom)))
            .filter(Rc.lot_id.in_([lot.id for lot in lots]))
            .group_by(Rc.lot_id)
            .all()
        ):
            agregats[lot_id] = (nombre, float(poids), ", ".join(sorted(n for n in noms_ruchers if n)))
    lignes_lots = [
        [lot.numero, lot.date_extraction, lot.type_miel, _nombre(lot.poids_kg), agregats.get(lot.id, (0, 0.0, ""))[1], agregats.get(lot.id, (0, 0.0, ""))[0], agregats.get(lot.id, (0, 0.0, ""))[2], lot.remarques]
        for lot in lots
    ]

    absent = fr(NON_RENSEIGNE)
    lignes_info = [
        ["Mention", fr(MENTION)],
        ["Genere le", datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M UTC")],
        ["Periode", f"du {du.strftime('%d/%m/%Y')} au {au.strftime('%d/%m/%Y')}"],
        ["Perimetre", ruche.identifiant_personnalise if ruche is not None else (rucher.nom if rucher is not None else "Toutes les ruches du compte")],
        ["Conservation", fr("5 ans a partir de la derniere information inscrite, avec le recepisse de declaration annuelle de ruchers.")],
        [],
        ["Fiche d'exploitation"],
        ["Nom de l'exploitation", user.nom_exploitation or absent],
        ["Apiculteur", user.prenom or absent],
        ["Adresse", user.adresse or absent],
        ["Code postal", user.code_postal or absent],
        ["Commune", user.commune or absent],
        ["Telephone", user.telephone or absent],
        ["Numero d'apiculteur (NAPI)", user.napi or absent],
        ["SIRET", user.siret or absent],
        [],
        [
            "Pieces a conserver en plus du " + ("registre" if pdf else "tableur"),
            fr("Ordonnances, analyses, factures ou bons de livraison, comptes rendus de visite sanitaire, recepisse de declaration de ruchers."),
        ],
    ]
    if manquants:
        lignes_info.insert(5, ["Informations manquantes", fr(", ".join(manquants))])
    lignes_info = [[fr(ligne[0]), *ligne[1:]] if ligne else ligne for ligne in lignes_info]

    # (titre, entetes, lignes, largeurs) : communs aux deux formats.
    sections = [
        ("Ruchers", ["Rucher", "Commune", "Code postal", "Latitude", "Longitude", "Type de terrain", "Statut", "Nombre de ruches"], lignes_ruchers, [28, 22, 12, 12, 12, 20, 12, 12]),
        ("Mouvements", ["Date", "Ruche", "Mouvement", "Rucher d'origine", "Rucher de destination"], lignes_mouv, [14, 22, 22, 28, 28]),
        (
            "Traitements",
            ["Date de debut", "Date de fin", "Rucher", "Ruches concernees", "Nombre de ruches", "Type", "Produit", "Substance active", "Lot", "Quantite par ruche", "Unite", "Ordonnance", "Remarques"],
            lignes_trait,
            [14, 14, 24, 36, 10, 22, 24, 24, 14, 12, 10, 20, 36],
        ),
        ("Mortalites", ["Date", "Ruche", "Rucher"], lignes_mort, [14, 24, 28]),
        (
            "Lots de miel",
            ["Numero", "Date d'extraction", "Type de miel", "Poids du lot (kg)", "Poids des recoltes rattachees (kg)", "Nombre de recoltes", "Ruchers", "Remarques"],
            lignes_lots,
            [14, 16, 22, 14, 18, 12, 30, 36],
        ),
        ("Recoltes", ["Date", "Ruche", "Rucher", "Poids (kg)", "Lot"], lignes_rec, [14, 22, 28, 12, 14]),
    ]
    vide = [fr("Aucune entree sur la periode.")]
    sections = [(fr(titre), [fr(e) for e in entetes], lignes or [vide], largeurs) for titre, entetes, lignes, largeurs in sections]
    titre = fr("Registre d'elevage et de production")
    return (_pdf if pdf else _xlsx)(titre, lignes_info, sections)


def _xlsx(titre: str, lignes_info: list[list], sections: list[tuple]) -> bytes:
    classeur = Workbook()
    info = classeur.active
    info.title = "Informations"
    info.column_dimensions["A"].width = 34
    info.column_dimensions["B"].width = 80
    info.append([titre])
    info["A1"].font = Font(bold=True, size=14)
    for ligne in lignes_info:
        _ecrire(info, ligne)
    for ligne in info.iter_rows(min_row=2):
        if ligne[0].value:
            ligne[0].font = Font(bold=True)

    for section in sections:
        _feuille_tableau(classeur, *section)

    sortie = BytesIO()
    classeur.save(sortie)
    return sortie.getvalue()


def _texte(valeur) -> str:
    if valeur is None:
        return ""
    if isinstance(valeur, date):
        return valeur.strftime("%d/%m/%Y")
    if isinstance(valeur, float):
        return f"{valeur:.10g}".replace(".", ",") if abs(valeur) < 1e9 else str(valeur)
    return str(valeur)


def _pdf(titre: str, lignes_info: list[list], sections: list[tuple]) -> bytes:
    styles = getSampleStyleSheet()
    normal = styles["BodyText"].clone("cellule", fontSize=7, leading=8.5, spaceBefore=0)
    gras = normal.clone("gras", fontName="Helvetica-Bold")
    entete = gras.clone("entete", textColor=colors.white)
    sortie = BytesIO()
    document = SimpleDocTemplate(sortie, pagesize=landscape(A4), title=titre, leftMargin=10 * mm, rightMargin=10 * mm, topMargin=10 * mm, bottomMargin=12 * mm)

    # Paragraph interprete un balisage : toute valeur est echappee (saisies libres).
    def paragraphe(valeur, style=normal) -> Paragraph:
        return Paragraph(escape(_texte(valeur)).replace("\n", "<br/>"), style)

    def tableau(lignes: list[list], largeurs: list[float], entetes: bool) -> LongTable:
        style = [("GRID", (0, 0), (-1, -1), 0.4, colors.grey), ("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 3), ("RIGHTPADDING", (0, 0), (-1, -1), 3)]
        if entetes:
            style.append(("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#8A5A00")))
        total = sum(largeurs)
        # splitInRow : une saisie tres longue se poursuit page suivante au lieu de faire echouer la mise en page.
        return LongTable(lignes, colWidths=[document.width * l / total for l in largeurs], style=style, repeatRows=int(entetes), splitInRow=1)

    def pied(canvas, doc) -> None:
        canvas.setFont("Helvetica", 7)
        canvas.drawRightString(doc.pagesize[0] - doc.rightMargin, 6 * mm, f"{titre} - page {doc.page}")

    contenu = [
        Paragraph(escape(titre), styles["Title"]),
        tableau([[paragraphe(l[0], gras), paragraphe(l[1] if len(l) > 1 else "")] for l in lignes_info if l], [1, 3], False),
    ]
    for nom, colonnes, lignes, largeurs in sections:
        cellules = [[paragraphe(c, entete) for c in colonnes]]
        cellules += [[paragraphe(c) for c in ligne] + [""] * (len(colonnes) - len(ligne)) for ligne in lignes]
        bloc = tableau(cellules, [max(l, 17) for l in largeurs], True)
        if len(lignes[0]) == 1:  # aucune entree : la phrase occupe toute la largeur
            bloc.setStyle([("SPAN", (0, 1), (-1, 1))])
        contenu += [CondPageBreak(35 * mm), Paragraph(escape(nom), styles["Heading2"]), bloc]
    document.build(contenu, onFirstPage=pied, onLaterPages=pied)
    return sortie.getvalue()
