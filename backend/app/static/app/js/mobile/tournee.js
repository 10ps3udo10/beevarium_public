// Visite d'un rucher en cours : etat (localStorage, 24 h), mini-barre au-dessus des onglets, choix du « + ».
import { requete } from "../noyau/http.js";
import { estMorte } from "./ruchers.js";
import { ouvrirPanneau, el, notice } from "./ui.js";
import { pousser, remplacer } from "./routeur.js";
import { comparer, t } from "../noyau/i18n.js";

const DUREE_MAX = 24 * 60 * 60 * 1000;
let utilisateur = "";
let memoire = null;

const cle = () => `bee.tournee.${utilisateur}`;
const compter = (n, mot) => `${n} ${t(n > 1 ? `${mot}s` : mot)}`;

function lire() {
  let brut = null;
  try { brut = JSON.parse(localStorage.getItem(cle())) ?? memoire; } catch (erreur) { brut = memoire; }
  if (!brut || !Array.isArray(brut.ruches) || !(Date.now() - Date.parse(brut.debut) < DUREE_MAX)) {
    if (brut) ecrire(null);
    return null;
  }
  return brut;
}

function ecrire(tournee) {
  memoire = tournee;
  try {
    if (tournee) localStorage.setItem(cle(), JSON.stringify(tournee));
    else localStorage.removeItem(cle());
  } catch (erreur) { console.warn("Tournee gardee en memoire seulement", erreur); }
}

// Appele a l'ouverture de session : la tournee d'un autre compte n'est jamais reprise.
export function fixerUtilisateur(user) {
  utilisateur = String(user?.id ?? user?.email ?? "");
  memoire = null;
  afficherMiniBarre();
}

export const tourneeCourante = () => (utilisateur ? lire() : null);

export function rucheSuivante() {
  const courante = tourneeCourante();
  return courante?.ruches.find((r) => !courante.faites.includes(r.id)) || null;
}

export function terminerTournee() {
  if (utilisateur) ecrire(null);
  afficherMiniBarre();
}

export async function demarrerTournee(rucherId) {
  const [ruchers, brutes] = await Promise.all([requete("/ruchers"), requete(`/ruches?rucher_id=${encodeURIComponent(rucherId)}`)]);
  const ruches = brutes.filter((r) => !r.is_at_atelier && !estMorte(r))
    .map((r) => ({ id: r.id, nom: r.identifiant_personnalise }))
    .sort((a, b) => comparer(a.nom, b.nom, { numeric: true }));
  const ancienne = tourneeCourante();
  // Meme rucher, visite non terminee : elle reprend (ruches deja faites gardees).
  const reprise = ancienne?.rucherId === rucherId ? ancienne.faites.filter((id) => ruches.some((r) => r.id === id)) : [];
  const faites = reprise;
  const tournee = { rucherId, rucherNom: ruchers.find((r) => r.id === rucherId)?.nom || t("Rucher"), ruches, faites, debut: faites.length ? ancienne.debut : new Date().toISOString() };
  if (ruches.length) {
    if (ancienne && ancienne.rucherId !== rucherId) notice(t("Visite du rucher {nom} remplacee", { nom: ancienne.rucherNom }));
    ecrire(tournee);
  }
  afficherMiniBarre();
  return tournee;
}

// La fermeture d'un panneau rend la main au navigateur (history.back) : agir avant son popstate le defairait.
async function fermerPuisPanneau(panneau, suite) {
  const retourFait = new Promise((resolu) => {
    addEventListener("popstate", resolu, { once: true });
    setTimeout(() => { removeEventListener("popstate", resolu); resolu(); }, 300);
  });
  panneau.fermer();
  await retourFait;
  return suite();
}

// Liste des ruches du rucher : la visite s'ouvre seulement sur un choix explicite, jamais d'office.
function listerRuches(tournee, remplacerEcran) {
  const suivante = tournee.ruches.find((r) => !tournee.faites.includes(r.id));
  const corps = el("div", { class: "m-liste" });
  const panneau = ouvrirPanneau({ titre: tournee.rucherNom, contenu: corps });
  if (!tournee.ruches.length) {
    corps.append(el("p", { class: "m-intro" }, t("Aucune ruche a visiter dans ce rucher.")));
    return;
  }
  if (!suivante) corps.append(el("p", { class: "m-intro" }, t("Tournee terminee")));
  tournee.ruches.forEach((r) => {
    const faite = tournee.faites.includes(r.id);
    const ouvrir = () => fermerPuisPanneau(panneau, () => (remplacerEcran ? remplacer : pousser)("visite", { rucheId: r.id, tournee: true }));
    corps.append(el("button", { type: "button", class: `m-ligne m-ligne-visite${r.id === suivante?.id ? " m-ligne-suivante" : ""}`, onclick: ouvrir },
      t("Ruche {id}", { id: r.nom }), (faite || r.id === suivante?.id) && el("small", {}, t(faite ? "Faite" : "Suivante"))));
  });
}

export function choisirRucheTournee(rucherId, remplacerEcran = false) {
  const courante = tourneeCourante();
  if (courante?.rucherId === rucherId) listerRuches(courante, remplacerEcran);
}

export async function lancerTournee(rucherId) {
  const courante = await demarrerTournee(rucherId);
  listerRuches(courante, false);
}

export function afficherMiniBarre() {
  const zone = document.getElementById("m-tournee");
  const courante = tourneeCourante();
  document.body.classList.toggle("m-avec-tournee", Boolean(courante));
  if (!zone) return;
  zone.hidden = !courante;
  if (!courante) { zone.replaceChildren(); return; }
  const suivante = rucheSuivante();
  const fait = courante.faites.length;
  const total = courante.ruches.length;
  const detail = suivante ? t("{fait} sur {total} · ruche {suivante} ensuite", { fait: compter(fait, "ruche"), total, suivante: suivante.nom }) : t("{total} ruches sur {total} · rucher termine", { total });
  zone.replaceChildren(el("div", { class: "m-tournee-texte" }, el("strong", {}, t("Visite {nom}", { nom: courante.rucherNom })), el("span", {}, detail)),
    el("button", { type: "button", class: "m-tournee-bouton", onclick: () => (suivante ? pousser("visite", { rucheId: suivante.id, tournee: true }) : terminerTournee()) },
      t(suivante ? "Reprendre" : "Terminer")));
}

document.addEventListener("bee:visite-enregistree", (evenement) => {
  const courante = tourneeCourante();
  const id = evenement.detail?.rucheId;
  if (!courante || !courante.ruches.some((r) => r.id === id) || courante.faites.includes(id)) return;
  ecrire({ ...courante, faites: [...courante.faites, id] });
  afficherMiniBarre();
});

// Bouton « + » : visiter une ruche ou un rucher (choix du rucher, puis de la ruche).
export function ouvrirChoixVisite() {
  const corps = el("div", { class: "m-liste" });
  const panneau = ouvrirPanneau({ titre: t("Nouvelle visite"), contenu: corps });
  const fermerPuis = (suite) => fermerPuisPanneau(panneau, suite);
  const ligne = (texte, surClic, detail) => el("button", { type: "button", class: "m-ligne", onclick: surClic }, texte, detail && el("small", {}, detail));
  const choisirRucher = async (pourRuche) => {
    corps.replaceChildren(el("p", { class: "m-intro" }, t("Chargement...")));
    const ruchers = await requete("/ruchers");
    corps.replaceChildren(...(ruchers.length ? ruchers.map((r) => ligne(r.nom, () => (pourRuche ? choisirRuche(r) : fermerPuis(() => lancerTournee(r.id)))))
      : [el("p", { class: "m-intro" }, t("Aucun rucher : creez-en un depuis l'onglet Ruchers."))]));
  };
  const choisirRuche = async (rucher) => {
    const ruches = (await requete("/ruches")).filter((r) => r.rucher_id === rucher.id && !r.is_at_atelier);
    corps.replaceChildren(el("p", { class: "m-intro" }, rucher.nom), ...ruches.map((r) => ligne(r.identifiant_personnalise,
      () => fermerPuis(() => pousser("visite", { rucheId: r.id })), estMorte(r) ? t("Colonie morte") : null)));
  };
  const sur = (promesse) => promesse.catch((e) => notice(t("Chargement impossible : {message}", { message: e.message }), "erreur"));
  corps.append(ligne(t("Visiter une ruche"), () => sur(choisirRucher(true))), ligne(t("Visiter un rucher"), () => sur(choisirRucher(false))));
}
