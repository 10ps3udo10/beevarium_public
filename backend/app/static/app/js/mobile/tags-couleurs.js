// Couleur des tags : critique (rouge), attention (jaune), elevage (bleu), neutre (gris), bon (vert, par defaut).
import { el } from "./ui.js";
import { t } from "../noyau/i18n.js";

const norme = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const liste = (...l) => new Set(l.map(norme));
const CRITIQUE = liste("suspicion maladie", "quarantaine", "pillage", "fausse teigne", "colonie morte", "agressive");
const ATTENTION = liste("a surveiller", "varroa a controler", "traitement varroa", "colonie faible", "essaimeuse", "reine non vue", "couvain faible", "reserves faibles", "a nourrir", "absence couvain");
const ELEVAGE = liste("souche interessante", "a multiplier", "donneuse greffage", "hygienique", "test genetique");
const NEUTRE = liste("dadant", "langstroth", "warre", "ruchette", "nucleus", "atelier");

export function niveauTag(libelle) {
  const n = norme(libelle);
  if (CRITIQUE.has(n)) return "critique";
  if (ATTENTION.has(n)) return "attention";
  if (ELEVAGE.has(n)) return "elevage";
  if (NEUTRE.has(n)) return "neutre";
  return "bon";
}

export const classeTag = (libelle) => `m-tag m-tag-${niveauTag(libelle)}`;

// Pastille de tag coloree (le texte reste affiche : la couleur s'ajoute).
export const pastilleTag = (libelle, classeEnPlus = "") => el("span", { class: `${classeTag(libelle)} ${classeEnPlus}`.trim() }, t(libelle));
