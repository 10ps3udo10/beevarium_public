// Traduction : le texte francais sert de cle (`t("Enregistrer")`), repli sur le francais si absent.
// Les cles sont sans accents : en francais, js/i18n/fr.js donne le texte accentue.
// Les dictionnaires anglais (js/i18n/en/, surcouche js/i18n/en-GB.js) ne sont charges que si la langue est « en ».
// `t` est utilisable de facon synchrone une fois `initialiserLangue()` attendu (app.js) : ne pas l'appeler au chargement d'un module.
const CLE_STOCKAGE = "bee.langue";
const CHOIX = ["auto", "fr", "en"];

let langueActive = "fr";
let varianteActive = "en-US";
let dictionnaire = {};

function lireChoix() {
  try {
    const valeur = localStorage.getItem(CLE_STOCKAGE);
    return CHOIX.includes(valeur) ? valeur : "auto";
  } catch {
    return "auto";
  }
}

const languesNavigateur = () => (navigator.languages?.length ? [...navigator.languages] : [navigator.language || "fr"]);

// "auto" | "fr" | "en" : choix enregistre dans Mon compte.
export const choixLangue = lireChoix;

export const langue = () => langueActive;
export const variante = () => varianteActive;
// Lien vers une page annexe publique (terms, privacy, legal, accessibility) : version anglaise si la langue est « en ».
export const pagePublique = (nom) => `./${nom}${langueActive === "en" ? ".en" : ""}.html`;

export async function initialiserLangue() {
  const choix = lireChoix();
  const langues = languesNavigateur();
  langueActive = choix === "auto" ? (/^fr/i.test(langues[0] || "") ? "fr" : "en") : choix;
  const anglais = langues.find((l) => /^en/i.test(l)) || "";
  varianteActive = /^en-(GB|IE)/i.test(anglais) ? "en-GB" : "en-US";
  document.documentElement.lang = langueActive;
  dictionnaire = {};
  try {
    if (langueActive === "fr") {
      dictionnaire = (await import("../i18n/fr.js")).default;
      return;
    }
    dictionnaire = { ...(await import("../i18n/en/index.js")).default };
    if (varianteActive === "en-GB") Object.assign(dictionnaire, (await import("../i18n/en-GB.js")).default);
  } catch (erreur) {
    console.warn("dictionnaire indisponible, repli sur les cles francaises", erreur);
  }
}

// `code` : "auto" | "fr" | "en". Recharge la page : tous les ecrans sont rendus dans la nouvelle langue.
export function choisirLangue(code) {
  try { localStorage.setItem(CLE_STOCKAGE, CHOIX.includes(code) ? code : "auto"); } catch { /* stockage indisponible : choix non garde */ }
  location.reload();
}

export function t(texteFrancais, valeurs) {
  const texte = dictionnaire[texteFrancais] ?? texteFrancais;
  return valeurs ? texte.replace(/\{(\w+)\}/g, (brut, nom) => (nom in valeurs ? String(valeurs[nom]) : brut)) : texte;
}

// Textes statiques du HTML : `data-t` (texte), `data-t-aria-label`, `data-t-placeholder` portent la cle francaise.
// A appeler apres `initialiserLangue()`.
export function traduireDocument(racine = document) {
  for (const noeud of racine.querySelectorAll("[data-t]")) noeud.textContent = t(noeud.dataset.t);
  for (const attribut of ["aria-label", "placeholder"]) {
    for (const noeud of racine.querySelectorAll(`[data-t-${attribut}]`)) noeud.setAttribute(attribut, t(noeud.getAttribute(`data-t-${attribut}`)));
  }
}

const locale = () => (langueActive === "fr" ? "fr-FR" : varianteActive);

// `d` : Date, chaine ISO ou timestamp.
export const formatDate = (d, options) => new Date(d).toLocaleDateString(locale(), options);
export const formatNombre = (n, options) => Number(n).toLocaleString(locale(), options);
export const comparer = (a, b, options) => String(a).localeCompare(String(b), locale(), options);
