// « A surveiller » : union des ruches a motifs (serveur), des points notes et des suggestions (Premium).
import { requete } from "../noyau/http.js";
import { comparer, t } from "../noyau/i18n.js";
import { suggestionsSuivi } from "../noyau/suggestions-visite.js";
import { state } from "../state.js";
import { libellesPoints } from "./points.js";
import { el } from "./ui.js";

// En echec, l'ecran s'affiche avec les seuls motifs.
export const chargerSuivi = (rucherId) =>
  requete(`/statistiques/suivi${rucherId ? `?rucher_id=${encodeURIComponent(rucherId)}` : ""}`).catch(() => []);

function suggestions(item) {
  const v = item.derniere_visite;
  if (!state.isPremium || !v) return [];
  return suggestionsSuivi({
    reineVue: v.reine_vue, ponte: v.presence_ponte, couvain: v.etat_couvain, reserves: v.reserves_nourriture,
    cellulesRoyales: v.cellules_royales, note: v.note_ruche, cadresCouvain: v.nombre_cadres_couvain, hausse: v.hausse_presente,
    haussePosee: v.hausse_posee, haussesRetirees: v.hausses_retirees, cadreTemoinAjoute: v.cadre_temoin_ajoute,
    transvasement: v.transvasement, // Un tag pose puis retire (ou expire) ne propose plus rien.
    tagsPoses: v.tags_poses.filter((tag) => item.tags.includes(tag)), tagsRuche: item.tags, format: item.format_ruche,
    mois: new Date(v.date_visite).getMonth() + 1,
  }).map((s) => t(s.texte)).filter((texte) => !item.points?.libres?.includes(texte));
}

// `surveillees` : [{ruche_id, identifiant_personnalise, motifs}] ; `suivi` : reponse de /statistiques/suivi.
export function unirSurveillance(surveillees, suivi) {
  const union = new Map(surveillees.map((s) => [s.ruche_id, { ...s, points: [], suggestions: [] }]));
  for (const item of suivi) {
    if (!item.rucher_id || (item.tags || []).includes("colonie morte")) continue;
    const contenu = { points: libellesPoints(item.points), suggestions: suggestions(item) };
    const existante = union.get(item.ruche_id);
    if (existante) Object.assign(existante, contenu);
    else if (contenu.points.length || contenu.suggestions.length) union.set(item.ruche_id, { ...item, motifs: [], ...contenu });
  }
  return [...union.values()].sort((a, b) => Boolean(b.motifs?.length) - Boolean(a.motifs?.length)
    || comparer(a.identifiant_personnalise, b.identifiant_personnalise, { numeric: true }));
}

// Points notes (puces) puis suggestions.
export const contenuSuivi = (entree) => [
  ...entree.points.map((texte) => el("span", { class: "m-surveiller-point" }, texte)),
  ...entree.suggestions.map((texte) => el("span", { class: "m-surveiller-suggestion" }, t("Suggestion : {texte}", { texte }))),
];
