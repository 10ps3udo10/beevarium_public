// Routeur du client mobile : une pile d'ecrans par onglet, historique navigateur
// et bouton retour Android partages avec les panneaux du bas.
import { t } from "../noyau/i18n.js";

export const ONGLETS = ["accueil", "ruchers", "journal", "atelier"];

const ecrans = new Map();
const piles = Object.fromEntries(ONGLETS.map((nom) => [nom, [{ nom, params: {} }]]));
let onglet = "accueil";
let rendu = 0;
let conteneur = null;
let surOnglet = () => {};

// Grands ecrans : un ecran qui declare `maitres: [...]` s'affiche a droite de l'ecran
// empile juste en dessous de lui s'il en fait partie (liste a gauche, detail a droite).
const large = window.matchMedia("(min-width: 1200px)");
const zonesAffichees = new Map(); // entree de pile -> zone deja rendue, pour ne pas la redemander
let colonnes = null; // { racine, gauche, droite, maitre } tant que la vue a deux colonnes est affichee

// Entrees d'historique ouvertes, de la plus ancienne a la plus recente :
// { fermer() } annule l'entree (ferme un panneau, depile un ecran).
const histo = [];
let ignorer = 0;

export function enregistrerEcran(nom, definition) {
  ecrans.set(nom, definition);
}

export function initialiser(zone, { changementOnglet } = {}) {
  conteneur = zone;
  if (changementOnglet) surOnglet = changementOnglet;
  large.addEventListener("change", () => { void afficher(); });
  window.addEventListener("popstate", () => {
    if (ignorer > 0) {
      ignorer -= 1;
      if (ignorer === 0) viderDifferes();
      return;
    }
    const entree = prendreEntreeRetour();
    if (entree) entree.fermer();
    // Rien a fermer ici mais des ecrans restent dans d'autres onglets : on remet
    // l'entree consommee pour que leur retour ne sorte pas de l'application.
    else if (histo.length) history.pushState({ m: histo.length }, "");
  });
}

// Entree a annuler au retour : le dernier panneau ouvert ou le dernier ecran de
// l'onglet affiche, jamais l'ecran empile d'un autre onglet.
function prendreEntreeRetour() {
  for (let i = histo.length - 1; i >= 0; i -= 1) {
    if (!histo[i].ecran || histo[i].onglet === onglet) return histo.splice(i, 1)[0];
  }
  return null;
}

// Ajoute une entree d'historique ; renvoie `retirer()` a appeler quand l'element
// se ferme autrement que par le bouton retour.
// Un history.back() est asynchrone : une entree ajoutee avant son popstate serait
// consommee par ce retour (panneau ferme puis autre panneau ouvert aussitot).
// Tant qu'un retour est en attente, l'ajout est differe jusqu'a son popstate.
let differes = [];
let minuteurDifferes = null;
function viderDifferes() {
  clearTimeout(minuteurDifferes);
  minuteurDifferes = null;
  const aFaire = differes;
  differes = [];
  aFaire.forEach((pousserEtat) => pousserEtat());
}

function pousserEtat() {
  if (ignorer === 0) {
    history.pushState({ m: histo.length }, "");
    return;
  }
  differes.push(() => history.pushState({ m: histo.length }, ""));
  // Filet : si le popstate attendu ne vient jamais (debut d'historique), on n'attend pas indefiniment.
  if (!minuteurDifferes) minuteurDifferes = setTimeout(viderDifferes, 500);
}

export function empilerHistorique(fermer, { ecran = false, ongletEcran = null } = {}) {
  const entree = { fermer, ecran, onglet: ongletEcran };
  histo.push(entree);
  pousserEtat();
  return () => {
    const i = histo.indexOf(entree);
    if (i < 0) return;
    histo.splice(i, 1);
    ignorer += 1;
    history.back();
  };
}

export function ecranCourant() {
  const pile = piles[onglet];
  return pile[pile.length - 1];
}

// Entree maitre de l'ecran courant si la vue a deux colonnes s'applique, sinon null.
function maitreDe(pile) {
  const maitre = pile[pile.length - 2];
  return large.matches && maitre && ecrans.get(pile[pile.length - 1].nom)?.maitres?.includes(maitre.nom) ? maitre : null;
}

async function rendreZone(entree) {
  const definition = ecrans.get(entree.nom);
  const zone = document.createElement("div");
  zone.className = "m-page";
  try {
    await definition.rendre(zone, entree.params);
  } catch (erreur) {
    // Session expiree : la connexion reprend la main, ce n'est pas une panne d'ecran.
    const sessionPerdue = erreur?.status === 401 || (erreur?.status === 403 && (erreur.payload?.error?.message === "Not authenticated" || erreur.payload?.detail === "Not authenticated"));
    (sessionPerdue ? console.warn : console.error)("Ecran mobile en echec", entree.nom, erreur);
    if (!sessionPerdue) zone.replaceChildren(etatErreur(erreur));
  }
  return zone;
}

// `garder` : l'ecran maitre deja affiche est conserve (seul le detail change).
async function afficher(garder = false) {
  const pile = piles[onglet];
  const courant = ecranCourant();
  const definition = ecrans.get(courant.nom);
  const jeton = ++rendu;
  document.querySelectorAll("[data-onglet]").forEach((bouton) => {
    const actif = bouton.dataset.onglet === onglet;
    bouton.classList.toggle("on", actif);
    if (actif) bouton.setAttribute("aria-current", "page");
    else bouton.removeAttribute("aria-current");
  });
  if (!definition || !conteneur) return;
  // Ecran plein ecran (visite) : ni barre d'onglets ni avatar.
  document.body.classList.toggle("m-plein-ecran", Boolean(definition.pleinEcran));
  const maitre = maitreDe(pile);
  const gardee = garder && maitre ? zonesAffichees.get(maitre) : null;
  const avant = conteneur.scrollTop;
  const [zoneMaitre, zone] = await Promise.all([
    maitre ? (gardee || rendreZone(maitre)) : null,
    rendreZone(courant),
  ]);
  if (jeton !== rendu) return;
  zonesAffichees.clear();
  document.body.classList.toggle("m-deux-colonnes", Boolean(maitre));
  if (!maitre) {
    colonnes = null;
    zonesAffichees.set(courant, zone);
    conteneur.replaceChildren(zone);
    conteneur.scrollTop = 0;
    return;
  }
  zonesAffichees.set(maitre, zoneMaitre);
  // Un seul h1 par ecran : le titre de la liste passe en h2 (meme style, porte par la classe).
  zoneMaitre.querySelectorAll("h1").forEach((h1) => {
    const h2 = document.createElement("h2");
    h2.className = h1.className;
    h2.append(...h1.childNodes);
    h1.replaceWith(h2);
  });
  zone.classList.add("m-detail-colonne");
  if (colonnes && gardee && colonnes.racine.parentNode === conteneur && colonnes.maitre === maitre) {
    colonnes.droite.replaceChildren(zone);
    colonnes.droite.scrollTop = 0;
  } else {
    const gauche = Object.assign(document.createElement("div"), { className: "m-col-maitre" });
    const droite = Object.assign(document.createElement("div"), { className: "m-col-detail" });
    const racine = Object.assign(document.createElement("div"), { className: "m-colonnes" });
    gauche.append(zoneMaitre);
    droite.append(zone);
    racine.append(gauche, droite);
    colonnes = { racine, gauche, droite, maitre };
    conteneur.replaceChildren(racine);
    conteneur.scrollTop = 0;
    if (gardee || garder) gauche.scrollTop = avant;
  }
  surligner(colonnes.gauche, courant.params);
}

// Met en evidence dans la liste l'element ouvert a droite (lignes marquees data-sel).
function surligner(gauche, params) {
  const ouverts = [params.rucheId, params.visiteId, params.recolteId].filter(Boolean).map(String);
  gauche.querySelectorAll("[data-sel]").forEach((ligne) => {
    const choisie = ouverts.includes(ligne.dataset.sel);
    ligne.classList.toggle("m-selection", choisie);
    if (choisie) ligne.setAttribute("aria-current", "true");
    else ligne.removeAttribute("aria-current");
  });
}

// Requetes en echec (hors reseau sans copie, erreur serveur) : message lisible et nouvel essai.
function etatErreur(erreur) {
  const creer = (tag, classe, texte) => Object.assign(document.createElement(tag), { className: classe, textContent: texte });
  const boite = creer("div", "m-erreur-ecran", "");
  const detail = erreur?.status ? erreur.message : t("Hors reseau, et aucune copie de cet ecran n'est gardee sur ce telephone.");
  const reessayer = creer("button", "m-bouton", t("Reessayer"));
  reessayer.type = "button";
  reessayer.addEventListener("click", () => { void afficher(); });
  boite.append(creer("h1", "m-grand-titre", t("Impossible d'afficher cet ecran")), creer("p", "m-intro", detail), reessayer);
  if (piles[onglet].length > 1) {
    const precedent = creer("button", "m-lien", t("Retour"));
    precedent.type = "button";
    precedent.addEventListener("click", () => retour());
    boite.append(precedent);
  }
  return boite;
}

// Onglet actif garde pour l'actualisation de la page (pas la pile) ; stockage bloque : sans effet.
const CLE_ONGLET = "bee.mobile.onglet";
export function ongletMemorise() {
  try {
    const nom = sessionStorage.getItem(CLE_ONGLET);
    return ONGLETS.includes(nom) ? nom : "accueil";
  } catch { return "accueil"; }
}
export function oublierOnglet() {
  try { sessionStorage.removeItem(CLE_ONGLET); } catch { /* sans effet */ }
}

export const ongletCourant = () => onglet;

export function allerOnglet(nom) {
  if (!ONGLETS.includes(nom)) return Promise.resolve();
  const memeOnglet = nom === onglet;
  onglet = nom;
  try { sessionStorage.setItem(CLE_ONGLET, nom); } catch { /* sans effet */ }
  // Retoucher l'onglet actif revient a sa racine.
  if (memeOnglet) {
    piles[nom].length = 1;
    viderHistorique(nom);
  }
  surOnglet(nom);
  return afficher();
}

export function pousser(nom, params = {}) {
  // L'onglet qui empile est celui qui depile, meme si un autre est affiche au retour.
  const pile = piles[onglet];
  // Deux colonnes : un autre detail du meme maitre remplace celui de droite, sans entree d'historique.
  const maitre = maitreDe(pile);
  if (maitre && ecrans.get(nom)?.maitres?.includes(maitre.nom)) {
    pile[pile.length - 1] = { nom, params };
    return afficher(true);
  }
  pile.push({ nom, params });
  const ouvreDetail = Boolean(maitreDe(pile));
  empilerHistorique(() => {
    if (pile.length > 1) pile.pop();
    if (pile === piles[onglet]) void afficher();
  }, { ecran: true, ongletEcran: onglet });
  return afficher(ouvreDetail);
}

// Navigation transverse : ouvre `ecran` dans la pile de `nom` (onglet surligne), le retour ramene a la racine de cet onglet.
export function ouvrirDansOnglet(nom, ecran, params = {}) {
  if (ONGLETS.includes(nom) && nom !== onglet) {
    onglet = nom;
    try { sessionStorage.setItem(CLE_ONGLET, nom); } catch { /* sans effet */ }
    piles[nom].length = 1;
    viderHistorique(nom);
    surOnglet(nom);
  }
  return pousser(ecran, params);
}

// Remplace l'ecran courant sans nouvelle entree d'historique (visite -> visite enregistree).
export function remplacer(nom, params = {}) {
  const pile = piles[onglet];
  // Deux colonnes : l'ecran maitre qui se recharge lui-meme (remplacer("rucher")) ne remplace pas le detail.
  const maitre = maitreDe(pile);
  if (maitre && maitre.nom === nom) {
    pile[pile.length - 2] = { nom, params };
    return afficher();
  }
  pile[pile.length - 1] = { nom, params };
  return afficher();
}

// Retour interne : panneau ouvert d'abord, puis ecran empile. false = rien a faire.
export function retour() {
  const entree = prendreEntreeRetour();
  if (!entree) return false;
  ignorer += 1;
  history.back();
  entree.fermer();
  return true;
}

// Ferme les panneaux et oublie les ecrans empiles : ceux de `seulOnglet` si donne
// (les autres onglets gardent leur retour), sinon tous.
function viderHistorique(seulOnglet = null) {
  for (let i = histo.length - 1; i >= 0; i -= 1) {
    const entree = histo[i];
    if (entree.ecran && seulOnglet && entree.onglet !== seulOnglet) continue;
    histo.splice(i, 1);
    if (!entree.ecran) entree.fermer();
  }
}

export function reinitialiser() {
  viderHistorique();
  ONGLETS.forEach((nom) => { piles[nom] = [{ nom, params: {} }]; });
  onglet = "accueil";
}
