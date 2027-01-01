// Points a surveiller : saisie (visite et fiche) et liste lisible.
import { el } from "./ui.js";
import { t } from "../noyau/i18n.js";

const CASES = [["reine", "Reine"], ["couvain", "Couvain"], ["cellules", "Cellules"], ["nourriture", "Nourriture"], ["comportement", "Comportement"]];
export const MAX_LIBRES = 10;

export const aDesPoints = (points) => Boolean(points?.cases?.length || points?.libres?.length);

export const libellesPoints = (points) => [
  ...CASES.filter(([cle]) => points?.cases?.includes(cle)).map(([, libelle]) => t(libelle)),
  ...(points?.libres || []),
];

export function listePoints(points) {
  return el("ul", { class: "m-points" }, libellesPoints(points).map((texte) => el("li", {}, texte)));
}

// `points` ({cases: [], libres: []}) est modifie sur place.
export function saisiePoints(points) {
  const puces = CASES.map(([cle, libelle]) => {
    const puce = el("button", { type: "button", class: "m-puce", "aria-pressed": String(points.cases.includes(cle)), onclick: () => {
      const present = points.cases.includes(cle);
      points.cases = present ? points.cases.filter((c) => c !== cle) : [...points.cases, cle];
      puce.setAttribute("aria-pressed", String(!present));
    } }, t(libelle));
    return puce;
  });
  const libres = el("div", { class: "m-points-libres" });
  const ajouter = el("button", { type: "button", class: "m-lien", onclick: () => { points.libres.push(""); ligne(points.libres.length - 1).focus(); } }, t("+ Ajouter un point"));
  function ligne(i) {
    const saisie = el("input", { type: "text", maxlength: "200", autocomplete: "off", value: points.libres[i], "aria-label": t("Point libre {n}", { n: i + 1 }),
      oninput: () => { points.libres[i] = saisie.value; } });
    libres.append(saisie);
    ajouter.hidden = points.libres.length >= MAX_LIBRES;
    return saisie;
  }
  points.libres.forEach((_, i) => ligne(i));
  return el("div", { class: "m-points-saisie" }, el("div", { class: "m-puces" }, puces), libres, ajouter);
}
