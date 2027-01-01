"""Remplit la pile de capture (port 18100, jetable) : exploitation fictive en pleine saison, au 20 juin 2026."""
import json
import subprocess
import urllib.error
import urllib.request
from datetime import date, timedelta
from pathlib import Path

URL = "http://127.0.0.1:18100"
COMPTE = {"email": "vitrine@example.com", "password": "captures-locales"}
JOUR = date(2026, 6, 20)
jeton = None


def appel(methode, chemin, corps=None):
    requete = urllib.request.Request(URL + chemin, method=methode, data=json.dumps(corps).encode() if corps is not None else None)
    requete.add_header("Content-Type", "application/json")
    if jeton:
        requete.add_header("Authorization", f"Bearer {jeton}")
    try:
        with urllib.request.urlopen(requete, timeout=30) as reponse:
            return json.loads(reponse.read() or "{}")
    except urllib.error.HTTPError as erreur:
        raise SystemExit(f"{methode} {chemin} -> {erreur.code} {erreur.read().decode()[:400]}")


def sql(texte):
    subprocess.run(["docker", "compose", "-f", str(Path(__file__).with_name("docker-compose.yml")), "exec", "-T", "db",
                    "psql", "-q", "-U", "api_user", "-d", "apiculture_db", "-v", "ON_ERROR_STOP=1", "-c", texte], check=True)


appel("POST", "/auth/register", {**COMPTE, "prenom": "Camille"})
sql("UPDATE users SET is_premium = TRUE")
jeton = appel("POST", "/auth/login", COMPTE)["access_token"]
types = {t["libelle"]: t["id"] for t in appel("GET", "/references/type-ruche")}
actions = {a["libelle"]: a["id"] for a in appel("GET", "/references/action-cadre")}
materiels = {m["libelle"]: m["id"] for m in appel("GET", "/references/type-materiel")}

RUCHERS = [("Les Tilleuls", "plaine", "Montbrison", "42600", 10), ("Coteau Sud", "bocage", "Boën", "42130", 8), ("Bois Joli", "foret", "Noirétable", "42440", 6)]
RACES = ["Buckfast", "Noire", "Carnica"]
numero = 0
ids = []
for nom, terrain, commune, code_postal, nombre in RUCHERS:
    rucher = appel("POST", "/ruchers", {"nom": nom, "type_terrain": terrain, "commune": commune, "code_postal": code_postal, "statut_activite": "actif", "statut_peuplement": "peuple"})
    for rang in range(nombre):
        numero += 1
        essaim = rang >= nombre - 2
        cadres = 6 if essaim else 10
        annee_reine = 2026 if essaim else 2023 if numero in (4, 13) else 2025
        ruche = appel("POST", "/ruches", {
            "identifiant_personnalise": f"{numero:02d}", "rucher_id": rucher["id"], "is_at_atelier": False,
            "ref_type_ruche_id": types["Essaim" if essaim else "Production"], "format_ruche": "ruchette" if essaim else "dadant", "nombre_cadres": cadres,
            "reine_annee_marquage": annee_reine, "reine_race": RACES[numero % 3], "reine_provenance": "Elevage local",
            "has_corps": True, "has_hausse": not essaim, "has_grille_a_reine": not essaim, "has_nourrisseur": False, "has_toit": True, "has_plancher": True})
        ids.append(ruche["id"])
        appel("POST", f"/ruches/{ruche['id']}/reines", {"date_mise_en_place": f"{annee_reine}-05-15T08:00:00Z", "origine": "apport_reine_fecondee", "race": RACES[numero % 3], "provenance": "Elevage local"})
        # Progression du couvain de mars a juin ; une ruche decroche (13).
        couvains = [1, 2, 3, 4] if essaim else [3, 5, 6, 4] if numero == 13 else [3, 5, 7, 8] if numero % 2 else [2, 4, 6, 7]
        notes = [3, 4, 3, 2] if numero == 13 else [3, 4, 4, 5] if numero % 3 else [3, 3, 4, 4]
        dates = [date(2026, 5, 2), date(2026, 5, 14), date(2026, 5, 30)] if essaim else [date(2026, 3, 18), date(2026, 4, 14), date(2026, 5, 16)]
        dates = [d + timedelta(days=numero % 6) for d in dates] + [JOUR - timedelta(days=2 + numero % 9)]
        for i, (jour, couvain, note) in enumerate(zip(dates, couvains, notes, strict=True)):
            appel("POST", "/visites", {
                "ruche_id": ruche["id"], "date_visite": f"{jour}T09:{10 + numero}:00Z", "reine_vue": True, "presence_ponte": True,
                "etat_couvain": "normal" if note < 4 else "excellent", "nombre_cadres_couvain": couvain, "nombre_cadres_total": cadres,
                "reserves_nourriture": "correct" if note < 4 else "abondant", "agressivite": 1, "note_ruche": note, "corps_present": True,
                "hausse_presente": not essaim and i >= 2, "grille_a_reine_presente": not essaim, "toit_present": True, "plancher_present": True, "cellules_royales": False,
                "mouvements_cadres": [{"ref_action_cadre_id": actions["Ajout cadre cire gaufree"], "quantite": 2 + numero % 2, "annee_cire": 2026 if i else 2024}] if i < 2 else []})
        if not essaim:
            recolte = appel("POST", "/recoltes", {"ruche_id": ruche["id"], "poids_miel_kg": 7.5 if numero == 13 else round(14 + (numero * 7 % 12) * 1.1, 1)})
            sql(f"UPDATE recoltes SET date_recolte = '2026-06-08T10:00:00Z' WHERE id = '{recolte['id']}'")
appel("POST", "/traitements", {"ruche_ids": ids, "produit": "Acide oxalique", "date_debut": "2026-01-08", "date_fin": "2026-01-08"})
sql("DELETE FROM ruche_tags WHERE libelle = 'traitement varroa'")  # pose au jour simule, le traitement date de janvier
sql("UPDATE mouvements_ruche SET date_mouvement = '2026-03-10T09:00:00Z'")
for libelle, formats in {"Corps": {"dadant": 12, "ruchette": 8}, "Hausse": {"dadant": 34}, "Cadre": {"dadant": 160, "ruchette": 48}, "Toit": {"dadant": 12}, "Plancher": {"dadant": 12}, "Couvre-cadre": {"dadant": 12}, "Nourrisseur": {"dadant": 20}}.items():
    for format_materiel, quantite in formats.items():
        appel("POST", "/materiel-atelier", {"ref_type_materiel_id": materiels[libelle], "format_materiel": format_materiel, "quantite_atelier": quantite, "quantite_en_service": 0})
print(f"captures : {len(RUCHERS)} ruchers, {numero} ruches")
