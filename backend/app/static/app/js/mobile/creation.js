// Creation de ruches en nombre (gratuite) et modeles de ruche (Premium). Une seule requete, tout ou rien.
// Ces ecritures ne passent pas par la file hors ligne : saisie conservee en cas d'echec.
import { requete } from "../noyau/http.js";
import { FORMAT_LABELS, state } from "../state.js";
import { enregistrerEcran, pousser, remplacer, retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice, ouvrirPanneau } from "./ui.js";
import { champ, confirmer, select } from "./formulaires.js";
import { comparer, t } from "../noyau/i18n.js";

const TERRAINS = ["plaine", "bocage", "montagne", "foret", "ville", "littoral", "autre"];
export const FORMATS = ["dadant", "langstroth", "warre", "ruchette", "nucleus", "autre"];
const ELEMENTS = [["has_corps", "Corps et couvre-cadre"], ["has_toit", "Toit"], ["has_plancher", "Plancher"],
  ["has_grille_a_reine", "Grille a reine"], ["has_nourrisseur", "Nourrisseur"], ["has_hausse", "Hausse"]];
const PAR_DEFAUT = ["has_corps", "has_toit", "has_plancher"];
const MAX_RUCHES = 200;

export const ouvrirCreationRuches = ({ rucherId } = {}) => pousser("creer-ruches", { rucherId });

export const cadresParDefaut = (format) => (format === "ruchette" || format === "nucleus" ? 6 : format === "warre" ? 8 : 10);

// Numero suivant libre pour un prefixe, d'apres les identifiants existants.
function numeroSuivant(ruches, prefixe) {
  const motif = new RegExp(`^${prefixe.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\d+)$`, "i");
  const numeros = ruches.map((r) => motif.exec(r.identifiant_personnalise || "")).filter(Boolean).map((m) => Number(m[1]));
  return numeros.length ? Math.max(...numeros) + 1 : 1;
}

const entier = (champSaisie) => (champSaisie.value.trim() === "" ? null : Number(champSaisie.value));
const horsReseau = (erreur) => navigator.onLine === false || erreur.status === undefined;

async function rendreCreerRuches(conteneur, { rucherId } = {}) {
  const [types, toutes, existant, ruchers] = await Promise.all([
    requete("/references/type-ruche"), requete("/ruches"),
    rucherId ? requete(`/ruchers/${encodeURIComponent(rucherId)}`) : null, rucherId ? [] : requete("/ruchers")]);
  const premium = Boolean(state.isPremium);
  let modeles = [];
  if (premium) {
    try { modeles = await requete("/modeles-ruche"); } catch { modeles = []; }
  }
  const production = types.find((x) => x.libelle.toLowerCase() === "production")?.id || "";

  // Depuis l'onglet Ruchers : un rucher existant est preselectionne (un rucher vide d'abord), "" = nouveau rucher.
  const vide = ruchers.find((r) => !toutes.some((x) => x.rucher_id === r.id));
  const choixRucher = select("m-creation-rucher", [...ruchers.map((r) => [r.id, r.nom]), ["", t("Nouveau rucher")]], (vide || ruchers[0])?.id || "");
  const cible = () => existant || ruchers.find((r) => r.id === choixRucher.value) || null;
  const nom = el("input", { id: "m-creation-rucher-nom", type: "text", maxlength: "150", autocomplete: "off" });
  const commune = el("input", { id: "m-creation-rucher-commune", type: "text", maxlength: "100", autocomplete: "off" });
  const codePostal = el("input", { id: "m-creation-rucher-code-postal", type: "text", maxlength: "10", autocomplete: "off" });
  const terrain = select("m-creation-terrain", TERRAINS.map((x) => [x, t(x.charAt(0).toUpperCase() + x.slice(1))]));
  const nombre = el("input", { id: "m-creation-nombre", type: "number", min: "1", max: String(MAX_RUCHES), step: "1", inputmode: "numeric", value: cible() ? "5" : "10" });
  const prefixe = el("input", { id: "m-creation-prefixe", type: "text", maxlength: "20", autocomplete: "off", value: "R" });
  const depart = el("input", { id: "m-creation-depart", type: "number", min: "0", step: "1", inputmode: "numeric", value: String(numeroSuivant(toutes, "R")) });
  const type = select("m-creation-type", [["", t("Non renseigne")], ...types.map((x) => [x.id, t(x.libelle)])], production);
  const format = select("m-creation-format", FORMATS.map((f) => [f, t(FORMAT_LABELS[f] || f)]), "dadant");
  const cadres = el("input", { id: "m-creation-cadres", type: "number", min: "0", max: "100", step: "1", inputmode: "numeric", value: String(cadresParDefaut("dadant")) });
  const cases = ELEMENTS.map(([cle, libelle]) => ({ cle, boite: el("input", { type: "checkbox", checked: PAR_DEFAUT.includes(cle) }), libelle: t(libelle) }));
  const modele = select("m-creation-modele", [["", t(premium ? "Aucun modele" : "Fonction Premium")]]);
  const titreApercu = el("strong", { id: "m-creation-apercu-titre" });
  const apercu = el("div", { class: "m-apercu-ids", id: "m-creation-apercu" });
  const indice = el("p", { class: "m-hint", role: "alert" });
  const bouton = el("button", { type: "submit", class: "m-bouton" });

  const identifiants = () => {
    const n = Math.min(MAX_RUCHES, Math.max(1, Number(nombre.value) || 1));
    const debut = Math.max(0, Number(depart.value) || 0);
    const largeur = Math.max(2, String(debut + n - 1).length);
    return Array.from({ length: n }, (_, i) => `${prefixe.value.trim()}${String(debut + i).padStart(largeur, "0")}`);
  };
  const dessinerApercu = () => {
    const ids = identifiants();
    titreApercu.textContent = t("Apercu : {ruches}", { ruches: compter(ids.length) });
    apercu.replaceChildren(...ids.map((id) => el("span", { class: "m-apercu-id" }, id)));
    bouton.textContent = t("Creer {ruches}", { ruches: compter(ids.length) });
  };
  const compter = (n) => `${n} ${t(n > 1 ? "ruches" : "ruche")}`;
  const dessinerModeles = (choisi = "") => {
    modele.replaceChildren(...[["", t("Aucun modele")], ...modeles.map((m) => [m.id, m.nom])].map(([v, libelle]) => el("option", { value: v }, libelle)));
    modele.value = choisi;
  };
  if (premium) dessinerModeles();
  modele.disabled = !premium;

  const appliquer = () => {
    const m = modeles.find((x) => x.id === modele.value);
    if (!m) return;
    if (m.format_ruche) format.value = m.format_ruche;
    type.value = m.ref_type_ruche_id || "";
    cadres.value = String(m.nombre_cadres ?? cadresParDefaut(format.value));
    cases.forEach((c) => { c.boite.checked = Boolean(m[c.cle]); });
  };
  const elements = () => Object.fromEntries(cases.map((c) => [c.cle, c.boite.checked]));

  const enregistrerModele = () => {
    const nomModele = el("input", { id: "m-modele-nom", type: "text", maxlength: "80", autocomplete: "off" });
    const messageModele = el("p", { class: "m-hint", role: "alert" });
    const valider = el("button", { type: "submit", class: "m-bouton m-pleine" }, t("Enregistrer le modele"));
    const form = el("form", { class: "m-formulaire", novalidate: true }, champ(t("Nom du modele"), nomModele), valider, messageModele);
    const panneau = ouvrirPanneau({ titre: t("Enregistrer comme modele"), contenu: form });
    form.addEventListener("submit", async (evenement) => {
      evenement.preventDefault();
      messageModele.textContent = "";
      if (!nomModele.value.trim()) { messageModele.textContent = t("Le nom du modele est obligatoire."); return; }
      valider.disabled = true;
      try {
        const cree = await requete("/modeles-ruche", { method: "POST", body: {
          nom: nomModele.value.trim(), ref_type_ruche_id: type.value || null, format_ruche: format.value,
          nombre_cadres: entier(cadres), ...elements(),
        } });
        modeles = [...modeles, cree].sort((a, b) => comparer(a.nom, b.nom));
        dessinerModeles(cree.id);
        panneau.fermer();
        notice(t("Modele \"{nom}\" enregistre.", { nom: cree.nom }));
      } catch (erreur) {
        messageModele.textContent = horsReseau(erreur) ? t("Creation impossible hors reseau.") : t("Modele impossible : {message}", { message: erreur.message });
        valider.disabled = false;
      }
    });
  };

  const gererModeles = () => {
    const liste = el("div", { class: "m-liste" });
    const dessiner = () => liste.replaceChildren(...(modeles.length ? modeles.map((m) => el("div", { class: "m-modele-ligne" },
      el("strong", {}, m.nom),
      el("button", { type: "button", class: "m-lien", "aria-label": t("Supprimer le modele {nom}", { nom: m.nom }), onclick: async () => {
        const ok = await confirmer({ titre: t("Supprimer le modele"), texte: t("Supprimer le modele {nom} ? Les ruches deja creees ne changent pas.", { nom: m.nom }), libelle: t("Supprimer"), danger: true });
        if (!ok) return;
        try {
          await requete(`/modeles-ruche/${encodeURIComponent(m.id)}`, { method: "DELETE" });
          modeles = modeles.filter((x) => x.id !== m.id);
          dessinerModeles(modele.value === m.id ? "" : modele.value);
          dessiner();
          notice(t("Modele supprime."));
        } catch (erreur) {
          notice(horsReseau(erreur) ? t("Suppression impossible hors reseau.") : t("Suppression impossible : {message}", { message: erreur.message }), "erreur");
        }
      } }, t("Supprimer")))) : [el("p", { class: "m-intro" }, t("Aucun modele enregistre."))]));
    dessiner();
    ouvrirPanneau({ titre: t("Mes modeles"), contenu: liste });
  };

  [nombre, depart].forEach((c) => c.addEventListener("input", dessinerApercu));
  prefixe.addEventListener("input", () => { depart.value = String(numeroSuivant(toutes, prefixe.value.trim())); dessinerApercu(); });
  format.addEventListener("change", () => { cadres.value = String(cadresParDefaut(format.value)); });
  modele.addEventListener("change", () => { appliquer(); });

  const verrou = (texte, surClic) => el("button", { type: "button", class: "m-lien", disabled: !premium, onclick: surClic }, texte);
  const champsNouveau = [champ(t("Nom du rucher"), nom), champ(t("Terrain"), terrain),
    champ(t("Commune (facultatif)"), commune), champ(t("Code postal (facultatif)"), codePostal)];
  const montrerNouveau = () => champsNouveau.forEach((c) => { c.hidden = Boolean(cible()); });
  choixRucher.addEventListener("change", montrerNouveau);
  montrerNouveau();
  const options = el("details", { class: "m-options", id: "m-creation-options" }, el("summary", {}, t("Plus d'options")), el("div", { class: "m-formulaire" },
    champ(t("Numero de depart"), depart), champ(t(premium ? "Modele" : "Modele (Fonction Premium)"), modele),
    champ(t("Type de ruche"), type), champ(t("Cadres"), cadres),
    el("fieldset", { class: "m-tv-elements" }, el("legend", {}, t("Materiel de chaque ruche")),
      cases.map((c) => el("label", { class: "m-case" }, c.boite, c.libelle))),
    el("div", { class: "m-modeles-actions" }, verrou(t("Enregistrer comme modele"), enregistrerModele), verrou(t("Gerer les modeles"), gererModeles),
      !premium && el("span", { class: "m-hint-doux" }, t("Fonction Premium")))));
  const form = el("form", { class: "m-formulaire", novalidate: true },
    existant ? el("p", { class: "m-intro" }, t("Rucher : {nom}", { nom: existant.nom }))
      : [ruchers.length > 0 && champ(t("Dans quel rucher ?"), choixRucher), ...champsNouveau],
    champ(t("Nombre de ruches (1 a 200)"), nombre), champ(t("Prefixe"), prefixe), champ(t("Format"), format), options,
    el("div", { class: "m-apercu" }, titreApercu, apercu), bouton, indice);
  dessinerApercu();

  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    const rucher = cible();
    if (!rucher && !nom.value.trim()) { indice.textContent = t("Creation impossible : le nom du rucher est obligatoire."); return; }
    const ids = identifiants();
    const n = entier(nombre);
    if (!Number.isInteger(n) || n < 1 || n > MAX_RUCHES) { indice.textContent = t("Creation impossible : le nombre de ruches doit etre de 1 a {max}.", { max: MAX_RUCHES }); return; }
    const nbCadres = entier(cadres);
    if (nbCadres !== null && (!Number.isInteger(nbCadres) || nbCadres < 0 || nbCadres > 100)) { options.open = true; indice.textContent = t("Creation impossible : les cadres doivent etre un entier de 0 a 100."); return; }
    if (navigator.onLine === false) { indice.textContent = t("Creation impossible hors reseau."); return; }
    const ruches = ids.map((identifiant) => ({
      identifiant_personnalise: identifiant, ref_type_ruche_id: type.value || null, format_ruche: format.value, nombre_cadres: nbCadres, ...elements(),
    }));
    const body = rucher ? { rucher_id: rucher.id, ruches }
      : { rucher: { nom: nom.value.trim(), type_terrain: terrain.value, statut_activite: "actif", statut_peuplement: "peuple",
        commune: commune.value.trim() || null, code_postal: codePostal.value.trim() || null }, ruches };
    bouton.disabled = true;
    try {
      const resultat = await requete("/ruchers/creation-rapide", { method: "POST", body });
      notice(t(resultat.ruches_creees > 1 ? "{ruches} creees dans {rucher}." : "{ruches} creee dans {rucher}.", { ruches: compter(resultat.ruches_creees), rucher: resultat.rucher.nom }));
      if (existant) retour();
      else await remplacer("rucher", { rucherId: resultat.rucher.id });
    } catch (erreur) {
      indice.textContent = horsReseau(erreur) ? t("Creation impossible hors reseau.") : t("Creation impossible : {message}", { message: erreur.message });
      bouton.disabled = false;
    }
  });
  conteneur.append(boutonRetour(), grandTitre(t(existant ? "Ajouter des ruches" : "Creer des ruches en nombre")), form);
}

enregistrerEcran("creer-ruches", { rendre: rendreCreerRuches });
