// Creation de ruches en nombre (gratuite) et modeles de ruche (Premium). Une seule requete, tout ou rien.
// Ces ecritures ne passent pas par la file hors ligne : saisie conservee en cas d'echec.
import { requete } from "../noyau/http.js";
import { FORMAT_LABELS, state } from "../state.js";
import { enregistrerEcran, pousser, remplacer, retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice, ouvrirPanneau } from "./ui.js";
import { champ, confirmer, select } from "./formulaires.js";

const TERRAINS = ["plaine", "bocage", "montagne", "foret", "ville", "littoral", "autre"];
const FORMATS = ["dadant", "langstroth", "warre", "ruchette", "nucleus", "autre"];
const ELEMENTS = [["has_corps", "Corps et couvre-cadre"], ["has_toit", "Toit"], ["has_plancher", "Plancher"],
  ["has_grille_a_reine", "Grille a reine"], ["has_nourrisseur", "Nourrisseur"], ["has_hausse", "Hausse"]];
const PAR_DEFAUT = ["has_corps", "has_toit", "has_plancher"];
const MAX_RUCHES = 200;

export const ouvrirCreationRuches = ({ rucherId } = {}) => pousser("creer-ruches", { rucherId });

const cadresParDefaut = (format) => (format === "ruchette" || format === "nucleus" ? 6 : format === "warre" ? 8 : 10);

// Numero suivant libre pour un prefixe, d'apres les identifiants existants.
function numeroSuivant(ruches, prefixe) {
  const motif = new RegExp(`^${prefixe.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\d+)$`, "i");
  const numeros = ruches.map((r) => motif.exec(r.identifiant_personnalise || "")).filter(Boolean).map((m) => Number(m[1]));
  return numeros.length ? Math.max(...numeros) + 1 : 1;
}

const entier = (champSaisie) => (champSaisie.value.trim() === "" ? null : Number(champSaisie.value));
const horsReseau = (erreur) => navigator.onLine === false || erreur.status === undefined;

async function rendreCreerRuches(conteneur, { rucherId } = {}) {
  const [types, toutes, existant] = await Promise.all([
    requete("/references/type-ruche"), requete("/ruches"),
    rucherId ? requete(`/ruchers/${encodeURIComponent(rucherId)}`) : null]);
  const premium = Boolean(state.isPremium);
  let modeles = [];
  if (premium) {
    try { modeles = await requete("/modeles-ruche"); } catch { modeles = []; }
  }
  const production = types.find((t) => t.libelle.toLowerCase() === "production")?.id || "";

  const nom = el("input", { id: "m-creation-rucher-nom", type: "text", maxlength: "150", autocomplete: "off" });
  const commune = el("input", { id: "m-creation-rucher-commune", type: "text", maxlength: "100", autocomplete: "off" });
  const codePostal = el("input", { id: "m-creation-rucher-code-postal", type: "text", maxlength: "10", autocomplete: "off" });
  const terrain = select("m-creation-terrain", TERRAINS.map((t) => [t, t.charAt(0).toUpperCase() + t.slice(1)]));
  const nombre = el("input", { id: "m-creation-nombre", type: "number", min: "1", max: String(MAX_RUCHES), step: "1", inputmode: "numeric", value: existant ? "5" : "10" });
  const prefixe = el("input", { id: "m-creation-prefixe", type: "text", maxlength: "20", autocomplete: "off", value: "R" });
  const depart = el("input", { id: "m-creation-depart", type: "number", min: "0", step: "1", inputmode: "numeric", value: String(numeroSuivant(toutes, "R")) });
  const type = select("m-creation-type", [["", "Non renseigne"], ...types.map((t) => [t.id, t.libelle])], production);
  const format = select("m-creation-format", FORMATS.map((f) => [f, FORMAT_LABELS[f] || f]), "dadant");
  const cadres = el("input", { id: "m-creation-cadres", type: "number", min: "0", max: "100", step: "1", inputmode: "numeric", value: String(cadresParDefaut("dadant")) });
  const cases = ELEMENTS.map(([cle, libelle]) => ({ cle, boite: el("input", { type: "checkbox", checked: PAR_DEFAUT.includes(cle) }), libelle }));
  const modele = select("m-creation-modele", [["", premium ? "Aucun modele" : "Fonction Premium"]]);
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
    titreApercu.textContent = `Apercu : ${compter(ids.length)}`;
    apercu.replaceChildren(...ids.map((id) => el("span", { class: "m-apercu-id" }, id)));
    bouton.textContent = `Creer ${compter(ids.length)}`;
  };
  const compter = (n) => `${n} ruche${n > 1 ? "s" : ""}`;
  const dessinerModeles = (choisi = "") => {
    modele.replaceChildren(...[["", "Aucun modele"], ...modeles.map((m) => [m.id, m.nom])].map(([v, t]) => el("option", { value: v }, t)));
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
    const valider = el("button", { type: "submit", class: "m-bouton m-pleine" }, "Enregistrer le modele");
    const form = el("form", { class: "m-formulaire", novalidate: true }, champ("Nom du modele", nomModele), valider, messageModele);
    const panneau = ouvrirPanneau({ titre: "Enregistrer comme modele", contenu: form });
    form.addEventListener("submit", async (evenement) => {
      evenement.preventDefault();
      messageModele.textContent = "";
      if (!nomModele.value.trim()) { messageModele.textContent = "Le nom du modele est obligatoire."; return; }
      valider.disabled = true;
      try {
        const cree = await requete("/modeles-ruche", { method: "POST", body: {
          nom: nomModele.value.trim(), ref_type_ruche_id: type.value || null, format_ruche: format.value,
          nombre_cadres: entier(cadres), ...elements(),
        } });
        modeles = [...modeles, cree].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
        dessinerModeles(cree.id);
        panneau.fermer();
        notice(`Modele "${cree.nom}" enregistre.`);
      } catch (erreur) {
        messageModele.textContent = horsReseau(erreur) ? "Creation impossible hors reseau." : `Modele impossible : ${erreur.message}`;
        valider.disabled = false;
      }
    });
  };

  const gererModeles = () => {
    const liste = el("div", { class: "m-liste" });
    const dessiner = () => liste.replaceChildren(...(modeles.length ? modeles.map((m) => el("div", { class: "m-modele-ligne" },
      el("strong", {}, m.nom),
      el("button", { type: "button", class: "m-lien", "aria-label": `Supprimer le modele ${m.nom}`, onclick: async () => {
        const ok = await confirmer({ titre: "Supprimer le modele", texte: `Supprimer le modele ${m.nom} ? Les ruches deja creees ne changent pas.`, libelle: "Supprimer", danger: true });
        if (!ok) return;
        try {
          await requete(`/modeles-ruche/${encodeURIComponent(m.id)}`, { method: "DELETE" });
          modeles = modeles.filter((x) => x.id !== m.id);
          dessinerModeles(modele.value === m.id ? "" : modele.value);
          dessiner();
          notice("Modele supprime.");
        } catch (erreur) {
          notice(horsReseau(erreur) ? "Suppression impossible hors reseau." : `Suppression impossible : ${erreur.message}`, "erreur");
        }
      } }, "Supprimer"))) : [el("p", { class: "m-intro" }, "Aucun modele enregistre.")]));
    dessiner();
    ouvrirPanneau({ titre: "Mes modeles", contenu: liste });
  };

  [nombre, depart].forEach((c) => c.addEventListener("input", dessinerApercu));
  prefixe.addEventListener("input", () => { depart.value = String(numeroSuivant(toutes, prefixe.value.trim())); dessinerApercu(); });
  format.addEventListener("change", () => { cadres.value = String(cadresParDefaut(format.value)); });
  modele.addEventListener("change", () => { appliquer(); });

  const verrou = (texte, surClic) => el("button", { type: "button", class: "m-lien", disabled: !premium, onclick: surClic }, texte);
  const form = el("form", { class: "m-formulaire", novalidate: true },
    existant ? el("p", { class: "m-intro" }, `Rucher : ${existant.nom}`) : [champ("Nom du rucher", nom), champ("Terrain", terrain),
      champ("Commune (facultatif)", commune), champ("Code postal (facultatif)", codePostal)],
    champ("Nombre de ruches (1 a 200)", nombre), champ("Prefixe", prefixe), champ("Numero de depart", depart),
    champ(premium ? "Modele" : "Modele (Fonction Premium)", modele),
    champ("Type de ruche", type), champ("Format", format), champ("Cadres", cadres),
    el("fieldset", { class: "m-tv-elements" }, el("legend", {}, "Materiel de chaque ruche"),
      cases.map((c) => el("label", { class: "m-case" }, c.boite, c.libelle))),
    el("div", { class: "m-modeles-actions" }, verrou("Enregistrer comme modele", enregistrerModele), verrou("Gerer les modeles", gererModeles),
      !premium && el("span", { class: "m-hint-doux" }, "Fonction Premium")),
    el("div", { class: "m-apercu" }, titreApercu, apercu), bouton, indice);
  dessinerApercu();

  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    if (!existant && !nom.value.trim()) { indice.textContent = "Creation impossible : le nom du rucher est obligatoire."; return; }
    const ids = identifiants();
    const n = entier(nombre);
    if (!Number.isInteger(n) || n < 1 || n > MAX_RUCHES) { indice.textContent = `Creation impossible : le nombre de ruches doit etre de 1 a ${MAX_RUCHES}.`; return; }
    const nbCadres = entier(cadres);
    if (nbCadres !== null && (!Number.isInteger(nbCadres) || nbCadres < 0 || nbCadres > 100)) { indice.textContent = "Creation impossible : les cadres doivent etre un entier de 0 a 100."; return; }
    if (navigator.onLine === false) { indice.textContent = "Creation impossible hors reseau."; return; }
    const ruches = ids.map((identifiant) => ({
      identifiant_personnalise: identifiant, ref_type_ruche_id: type.value || null, format_ruche: format.value, nombre_cadres: nbCadres, ...elements(),
    }));
    const body = existant ? { rucher_id: existant.id, ruches }
      : { rucher: { nom: nom.value.trim(), type_terrain: terrain.value, statut_activite: "actif", statut_peuplement: "peuple",
        commune: commune.value.trim() || null, code_postal: codePostal.value.trim() || null }, ruches };
    bouton.disabled = true;
    try {
      const resultat = await requete("/ruchers/creation-rapide", { method: "POST", body });
      notice(`${compter(resultat.ruches_creees)} creee${resultat.ruches_creees > 1 ? "s" : ""} dans ${resultat.rucher.nom}.`);
      if (existant) retour();
      else await remplacer("rucher", { rucherId: resultat.rucher.id });
    } catch (erreur) {
      indice.textContent = horsReseau(erreur) ? "Creation impossible hors reseau." : `Creation impossible : ${erreur.message}`;
      bouton.disabled = false;
    }
  });
  conteneur.append(boutonRetour(), grandTitre(existant ? "Ajouter des ruches" : "Creer des ruches en nombre"), form);
}

enregistrerEcran("creer-ruches", { rendre: rendreCreerRuches });
