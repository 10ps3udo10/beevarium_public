// Ecran Statistiques (portee globale) : chiffres cles, syntheses, miel, visites par mois, dernieres visites.
import { requete } from "../noyau/http.js";
import { enregistrerEcran, pousser } from "./routeur.js";
import { boutonRetour, el, grandTitre, infobulle } from "./ui.js";
import { champ, select } from "./formulaires.js";

const PERIODES = [["saison", "Cette saison"], ["derniere", "Saison derniere"], ["30", "30 jours"], ["90", "90 jours"], ["180", "180 jours"]];
const MAX_DERNIERES = 10;

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dateFr = (valeur) => new Date(`${String(valeur).slice(0, 10)}T00:00:00`).toLocaleDateString("fr-FR");
const arrondi = (v, n = 1) => Number(v).toFixed(n);
const ratio = (v) => (v == null ? "-" : `${Math.round(Number(v) * 100)} %`);
const signe = (v, texte) => `${v >= 0 ? "+" : ""}${texte}`;

// Fenetre de dates et fenetre de tendances (30/90/180 comme le web, 30 pour les saisons).
export function fenetre(cle, aujourdhui = new Date()) {
  const annee = aujourdhui.getFullYear();
  if (cle === "saison") return { debut: `${annee}-01-01`, fin: iso(aujourdhui), jours: 30 };
  if (cle === "derniere") return { debut: `${annee - 1}-01-01`, fin: `${annee - 1}-12-31`, jours: 30 };
  const jours = Number(cle);
  const debut = new Date(aujourdhui);
  debut.setDate(aujourdhui.getDate() - jours + 1);
  return { debut: iso(debut), fin: iso(aujourdhui), jours };
}

// `aide` : texte de l'infobulle (calcul serveur) ; `teinte` : "miel" ou "sauge" pour un fond teinte.
function tuile(libelle, valeur, id, aide = null, teinte = null) {
  return el("div", { class: `m-carte-etat${teinte ? ` m-teinte-${teinte}` : ""}` },
    el("span", { class: "m-carte-libelle" }, libelle), el("strong", { id }, valeur), aide && infobulle(aide));
}

function vide(texte) {
  return el("p", { class: "m-hint-doux" }, texte);
}

function section(titre, cle, ...contenu) {
  return el("section", { class: `m-stat-section m-stat-bloc-${cle}` }, el("div", { class: "m-section-tete" }, el("h2", {}, titre)), ...contenu);
}

// Une barre par ligne : `valeur` fixe la largeur (rapportee au maximum), `texte` s'affiche a droite.
function barres(lignes, classe = "") {
  const maximum = Math.max(...lignes.map((l) => l.valeur), 0);
  return el("div", { class: `m-stat-barres ${classe}`.trim() }, lignes.map((l) => {
    const remplissage = el("div", { class: "m-stat-remplissage" });
    remplissage.style.width = `${maximum > 0 ? Math.round((l.valeur / maximum) * 100) : 0}%`;
    return el("div", { class: "m-stat-ligne" },
      el("span", { class: "m-stat-nom" }, l.label),
      el("div", { class: "m-stat-piste" }, remplissage),
      el("strong", { class: "m-stat-valeur" }, l.texte));
  }));
}

function repartition(comptes, videTexte) {
  const entrees = Object.entries(comptes || {}).sort((a, b) => b[1] - a[1]);
  const total = entrees.reduce((s, [, n]) => s + n, 0);
  if (!total) return vide(videTexte);
  return barres(entrees.map(([label, n]) => ({ label, valeur: n, texte: `${n} · ${Math.round((n / total) * 100)} %` })));
}

function miel(lignes, videTexte) {
  if (!lignes.length) return vide(videTexte);
  return barres(lignes.map((l) => ({ label: l.label, valeur: l.value, texte: `${arrondi(l.value)} kg` })), "m-barres-miel");
}

function sectionChiffres(t) {
  return section("Chiffres cles", "chiffres",
    el("div", { class: "m-grille-etat" },
      tuile("Miel", `${arrondi(t.miel_total_kg || 0)} kg`, "m-stat-miel", "Poids de miel des recoltes de la periode choisie, ruches archivees comprises.", "miel"),
      tuile("Recoltes", String(t.recoltes_count), "m-stat-recoltes", "Nombre de recoltes enregistrees sur la periode choisie.", "miel"),
      tuile("Visites", String(t.visites_count), "m-stat-visites", "Nombre de visites de ruche sur la periode choisie, ruches archivees comprises.", "sauge"),
      tuile("Mortalite", `${t.mortalite_percent} %`, undefined, "Part des ruches actuelles (atelier compris, archivees exclues) dont le statut est colonie morte."),
      tuile("Age moyen des reines", t.age_moyen_reines == null ? "-" : `${arrondi(t.age_moyen_reines)} an(s)`, undefined, "Age moyen des reines actives, depuis leur mise en place."),
      tuile("Reines de 2 ans ou plus", String(t.reines_agees_count), undefined, "Nombre de reines actives de 2 ans ou plus."),
      tuile("Age moyen des cadres", t.age_moyen_cadres == null ? "A renseigner" : `${arrondi(t.age_moyen_cadres)} an(s)`, undefined, "Age moyen de la cire des cadres suivis en ruche (annee de fin de periode moins annee de cire), pondere par la quantite. Il faut renseigner l'annee de cire."),
      tuile("Cadres anciens", String(t.cadres_anciens_count), undefined, "Nombre de cadres dont la cire date de 3 ans ou plus."),
      tuile("Nouvelles colonies possibles", String(t.potential_new_colonies), undefined, "Colonies montables avec le materiel de l'atelier : le plus petit stock entre corps, planchers et toits, calcule format par format.")),
    el("div", { class: "m-stat-repart" },
      el("div", {}, el("h3", { class: "m-stat-sous-titre" }, "Par type"), repartition(t.type_distribution, "Aucune ruche.")),
      el("div", {}, el("h3", { class: "m-stat-sous-titre" }, "Par rucher"), repartition(t.rucher_distribution, "Aucune ruche."))));
}

function sectionSynthese(s) {
  const totalRuche = Number(s.total_visites_ruche || 0);
  const partIa = totalRuche > 0 ? Math.round((Number(s.visites_ia_vocale || 0) / totalRuche) * 100) : 0;
  const note = (v) => (v == null ? "-" : arrondi(v, 2));
  return section("Synthese de la periode", "synthese", el("div", { class: "m-grille-etat" },
    tuile("Visites de ruche", String(totalRuche), undefined, "Visites de ruche enregistrees sur la periode choisie.", "sauge"),
    tuile("Visites de rucher", String(s.total_visites_rucher || 0), undefined, "Visites de rucher (hors ruche) enregistrees sur la periode choisie.", "sauge"),
    tuile("Part IA vocale", `${partIa} %`, undefined, "Part des visites de ruche de la periode saisies par IA vocale."),
    tuile("Reine vue", ratio(s.taux_reine_vue), undefined, "Part des visites de la periode ou la reine est notee vue, parmi celles qui renseignent ce point."),
    tuile("Note ruche", note(s.note_ruche_moyenne), undefined, "Moyenne des notes de ruche (sur 5) des visites de la periode."),
    tuile("Note rucher", note(s.note_rucher_moyenne), undefined, "Moyenne des notes globales des visites de rucher de la periode."),
    tuile("Brouillons IA", String(s.brouillons_ia ?? 0), undefined, "Visites saisies par IA vocale de la periode, encore en brouillon a valider.")));
}

// Ecart de tendance colore : hausse en vert, baisse en rouge (le signe reste ecrit).
function ecart(libelle, valeur, texte) {
  const classe = valeur == null || valeur === 0 ? "" : valeur > 0 ? " m-niveau-bon" : " m-niveau-critique";
  return el("span", { class: `m-ecart${classe}` }, `${libelle} ${texte}`);
}

function sectionTendances(d) {
  const c = d.current || {};
  const notes = d.note_delta == null ? "n/d" : signe(d.note_delta, arrondi(d.note_delta, 2));
  const reine = d.reine_delta == null ? "n/d" : signe(d.reine_delta, `${Math.round(d.reine_delta * 100)} pts`);
  const couvain = d.couvain_delta == null ? "n/d" : signe(d.couvain_delta, `${Math.round(d.couvain_delta * 100)} pts`);
  const sans = d.uncovered_hives || [];
  const fen = `sur la fenetre de ${d.window_days} jours se terminant aujourd'hui`;
  return section("Tendances", "tendances",
    el("p", { class: "m-intro" }, `Fenetre de ${d.window_days} jours (${dateFr(c.start_date)} au ${dateFr(c.end_date)}) : ${c.total_visites} visite(s).`),
    el("div", { class: "m-grille-etat" },
      tuile("Note moyenne", c.note_moyenne == null ? "-" : arrondi(c.note_moyenne, 2), undefined, `Moyenne des notes de ruche (sur 5) ${fen}.`),
      tuile("Reine vue", ratio(c.taux_reine_vue), undefined, `Part des visites ou la reine est notee vue ${fen}.`),
      tuile("Cadres moyens", c.cadres_total_moyens == null ? "-" : arrondi(c.cadres_total_moyens), undefined, `Nombre moyen de cadres total par visite ${fen}.`),
      tuile("Part de couvain", ratio(c.taux_cadres_couvain), undefined, `Moyenne, par visite, des cadres de couvain divises par les cadres total ${fen}.`)),
    el("p", { class: "m-stat-ecarts" }, "Ecart avec la periode precedente de meme duree : ",
      ecart("note", d.note_delta, notes), ", ", ecart("reine", d.reine_delta, reine), ", ", ecart("couvain", d.couvain_delta, couvain), "."),
    el("h3", { class: "m-stat-sous-titre" }, "Ruches sans visite recente"),
    sans.length
      ? el("ul", { class: "m-stat-liste" }, sans.map((h) => el("li", {}, `${h.identifiant_personnalise} - ${h.jours_depuis_visite == null ? "jamais visitee" : `${h.jours_depuis_visite} jours`}`)))
      : vide("Toutes les ruches ont une visite recente."));
}

function sectionMiel(parRucher, parRuche, ruches) {
  const produit = new Map(parRuche.map((i) => [i.ruche_id, Number(i.poids_total_kg)]));
  const toutes = ruches.filter((r) => !r.is_at_atelier)
    .map((r) => ({ label: r.identifiant_personnalise, value: produit.get(r.id) || 0 }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "fr", { numeric: true }));
  return section("Miel", "miel",
    el("h3", { class: "m-stat-sous-titre" }, "Par rucher"),
    miel(parRucher.map((i) => ({ label: i.nom_rucher, value: Number(i.poids_total_kg) })), "Aucune recolte sur la periode."),
    el("h3", { class: "m-stat-sous-titre" }, "Par ruche"),
    miel(toutes, "Aucune ruche en rucher."));
}

function sectionMois(data) {
  const mois = data.months || [];
  const maximum = Math.max(...mois.map((m) => m.count), 1);
  const nom = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
  const total = mois.reduce((s, m) => s + m.count, 0);
  const graphique = el("div", {
    class: "m-stat-mois", role: "img",
    "aria-label": `Visites par mois en ${data.season_start_year} : ${total} au total. ${mois.map((m) => `${nom(m.month)} ${m.count}`).join(", ")}`,
  }, mois.map((m) => {
    const barre = el("i", {});
    barre.style.height = `${Math.round((m.count / maximum) * 100)}%`;
    return el("div", { class: "m-stat-colonne", "aria-hidden": "true" },
      el("strong", {}, m.count > 0 ? String(m.count) : ""), el("div", { class: "m-stat-pile" }, barre), el("span", {}, nom(m.month)));
  }));
  return section(`Visites par mois en ${data.season_start_year}`, "mois", total ? graphique : vide("Aucune visite cette annee."));
}

function sectionDernieres(dernieres, ruches, ruchers) {
  const parRuche = new Map(ruches.map((r) => [r.id, r]));
  const nomRucher = new Map(ruchers.map((r) => [r.id, r.nom]));
  const lignes = dernieres.filter((v) => v.date_visite && parRuche.has(v.ruche_id))
    .sort((a, b) => String(b.date_visite).localeCompare(String(a.date_visite))).slice(0, MAX_DERNIERES);
  return section("Dernieres visites", "dernieres", lignes.length
    ? el("div", { class: "m-liste" }, lignes.map((v) => {
      const ruche = parRuche.get(v.ruche_id);
      return el("button", { type: "button", class: "m-ruche-ligne", onclick: () => pousser("fiche-ruche", { rucheId: ruche.id }) },
        el("strong", {}, ruche.identifiant_personnalise),
        el("span", {}, `${dateFr(v.date_visite)} · ${nomRucher.get(ruche.rucher_id) || "Atelier"}`));
    }))
    : vide("Aucune visite enregistree."));
}

async function rendreStatistiques(conteneur) {
  conteneur.classList.add("m-page-large");
  // Donnees independantes de la periode : chargees une fois avec la premiere vague.
  const periode = el("div", { class: "m-intro", id: "m-stat-dates" });
  const zone = el("div", { class: "m-stat-zone" });
  const choix = select("m-stat-periode", PERIODES, "saison");
  let fixes = null;
  let jeton = 0;

  const charger = async () => {
    const mon = ++jeton;
    const { debut, fin, jours } = fenetre(choix.value);
    periode.textContent = `Du ${dateFr(debut)} au ${dateFr(fin)}`;
    const q = `start_date=${debut}&end_date=${fin}`;
    try {
      const [tableau, synthese, avancee, parRucher, parRuche, autres] = await Promise.all([
        requete(`/statistiques/tableau-de-bord?${q}`),
        requete(`/visites/synthese/periode?${q}`),
        requete(`/visites/synthese/avancee?window_days=${jours}`),
        requete(`/recoltes/stats/par-rucher?${q}`),
        requete(`/recoltes/stats/par-ruche?${q}`),
        fixes || Promise.all([requete("/ruches"), requete("/ruchers"), requete("/statistiques/visites-par-mois"), requete("/statistiques/dernieres-visites")]),
      ]);
      if (mon !== jeton) return;
      fixes = autres;
      const [ruches, ruchers, mois, dernieres] = fixes;
      zone.replaceChildren(sectionChiffres(tableau), sectionSynthese(synthese), sectionTendances(avancee),
        sectionMiel(parRucher, parRuche, ruches), sectionMois(mois), sectionDernieres(dernieres, ruches, ruchers));
    } catch (erreur) {
      if (mon !== jeton) return;
      const message = erreur?.status ? erreur.message : "Hors reseau, et aucune copie des statistiques n'est gardee sur ce telephone.";
      zone.replaceChildren(el("p", { class: "m-hint", role: "alert" }, `Statistiques indisponibles : ${message}`));
    }
  };

  choix.addEventListener("change", () => { void charger(); });
  conteneur.append(boutonRetour(), grandTitre("Statistiques"), champ("Periode", choix), periode, zone);
  await charger();
}

enregistrerEcran("statistiques", { rendre: rendreStatistiques });
