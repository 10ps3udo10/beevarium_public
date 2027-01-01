"""Gabarits des e-mails de notification (texte et HTML), en francais et en anglais.

Les textes restent sans accents, comme les autres e-mails de l'application.
"""
from html import escape

MESDEMARCHES = "https://mesdemarches.agriculture.gouv.fr"

# type -> langue -> (sujet, introduction, pied optionnel). `{n}` = nombre de lignes.
TEXTES = {
    "declaration": {
        "fr": (
            "Declaration annuelle de vos ruches",
            "La declaration annuelle des ruches se fait chaque annee du 1er septembre au 31 decembre sur MesDemarches. "
            "Une declaration oubliee ne peut plus etre rattrapee apres le 31 decembre.",
            "Une fois la declaration faite, cliquez sur « J'ai declare mes ruches » dans l'accueil de l'application : les rappels s'arretent.",
        ),
        "en": (
            "Annual declaration of your hives",
            "In France, hives must be declared every year between 1 September and 31 December on MesDemarches. "
            "A missed declaration cannot be made up after 31 December.",
            "Once done, tap \"I have declared my hives\" on the app home screen to stop the reminders.",
        ),
    },
    "cellules_royales": {
        "fr": (
            "Controle des cellules royales",
            "Ces ruches avaient des cellules royales a leur derniere visite, il y a une semaine environ. Pensez a les controler :",
            None,
        ),
        "en": (
            "Queen cells check",
            "These hives had queen cells at their last visit, about a week ago. Time to check them:",
            None,
        ),
    },
    "resume_surveillance": {
        "fr": ("Ruches a surveiller ({n})", "Ces ruches meritent votre attention :", None),
        "en": ("Hives to watch ({n})", "These hives need your attention:", None),
    },
    "fin_traitement": {
        "fr": (
            "Fin de traitement varroa",
            "La date de fin prevue de ces traitements est atteinte : pensez a retirer les lanieres.",
            None,
        ),
        "en": (
            "Varroa treatment ends",
            "The planned end date of these treatments has been reached: remember to remove the strips.",
            None,
        ),
    },
}

# Fragments des lignes construites par app/notifications.py.
LIGNES = {
    "fr": {"visite": "visite du", "fin": "fin prevue le", "traitement": "Traitement"},
    "en": {"visite": "visit on", "fin": "planned end", "traitement": "Treatment"},
}

_COMMUN = {
    "fr": {
        "salut": "Bonjour {prenom},",
        "salut_vide": "Bonjour,",
        "ouvrir": "Ouvrir Beevarium",
        "desabo": "Ne plus recevoir ces e-mails",
        "pied": "Vous recevez cet e-mail de service car vous utilisez Beevarium. Reglages : Mon compte > Notifications.",
        "signature": "L'equipe Beevarium",
        "mesdemarches": "Declarer mes ruches sur MesDemarches",
    },
    "en": {
        "salut": "Hello {prenom},",
        "salut_vide": "Hello,",
        "ouvrir": "Open Beevarium",
        "desabo": "Stop receiving these emails",
        "pied": "You receive this service email because you use Beevarium. Settings: My account > Notifications.",
        "signature": "The Beevarium team",
        "mesdemarches": "Declare my hives on MesDemarches",
    },
}


def rendre(type_: str, langue: str, prenom: str | None, lignes: list[str], lien_app: str, lien_desabo: str) -> tuple[str, str, str]:
    """(sujet, texte, html) d'un e-mail."""
    langue = langue if langue in _COMMUN else "fr"
    commun = _COMMUN[langue]
    sujet, intro, pied = TEXTES[type_][langue]
    sujet = sujet.format(n=len(lignes))
    salut = commun["salut"].format(prenom=prenom) if prenom else commun["salut_vide"]
    lien_action = (MESDEMARCHES, commun["mesdemarches"]) if type_ == "declaration" else (lien_app, commun["ouvrir"])

    texte = [salut, "", intro, ""]
    texte += [f"- {ligne}" for ligne in lignes]
    texte += [""] if lignes else []
    texte += [f"{lien_action[1]} : {lien_action[0]}", ""]
    if pied:
        texte += [pied, ""]
    texte += [commun["signature"], "", "--", commun["pied"], f"{commun['desabo']} : {lien_desabo}"]

    html_lignes = "".join(f"<li>{escape(ligne)}</li>" for ligne in lignes)
    html = f"""<!DOCTYPE html>
<html lang="{langue}">
<body style="font-family: Arial, Helvetica, sans-serif; color: #2b2b2b; line-height: 1.5;">
  <p>{escape(salut)}</p>
  <p>{escape(intro)}</p>
  {f"<ul>{html_lignes}</ul>" if lignes else ""}
  <p><a href="{escape(lien_action[0])}" style="background:#c8860d;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;display:inline-block;">{escape(lien_action[1])}</a></p>
  {f"<p>{escape(pied)}</p>" if pied else ""}
  <p>{escape(commun["signature"])}</p>
  <hr>
  <p style="font-size:12px;color:#666;">{escape(commun["pied"])}<br><a href="{escape(lien_desabo)}">{escape(commun["desabo"])}</a></p>
</body>
</html>"""
    return sujet, "\n".join(texte), html

# Push : (titre, corps), courts et sans donnee sensible. `{n}` = nombre de ruches (resume).
PUSH = {
    "declaration": {"fr": ("Declaration des ruches", "Pensez a declarer vos ruches"),
                    "en": ("Hive declaration", "Remember to declare your hives")},
    "fin_traitement": {"fr": ("Fin de traitement", "Fin de traitement varroa a retirer"),
                       "en": ("Treatment ends", "Varroa treatment to remove")},
    "resume_surveillance": {"fr": ("Ruches a surveiller", "{n} ruche(s) a surveiller"),
                            "en": ("Hives to watch", "{n} hive(s) to watch")},
}


def rendre_push(type_: str, langue: str, n: int) -> tuple[str, str]:
    titre, corps = PUSH[type_][langue if langue in LIGNES else "fr"]
    if "{n}" in corps:
        corps = corps.format(n=n).replace("(s)", "" if n == 1 else "s")
    return titre, corps
