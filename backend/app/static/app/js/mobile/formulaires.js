// Briques de formulaire communes aux ecrans mobiles : page de formulaire, champ, liste, confirmation.
import { t } from "../noyau/i18n.js";
import { retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, ouvrirPanneau } from "./ui.js";

// Page de formulaire : bouton retour, grand titre, champs, bouton d'envoi, message d'erreur.
// `envoyer` leve en cas d'echec (message affiche) ; en cas de succes, retour a l'ecran precedent.
export function formulairePage(conteneur, titre, champs, libelleBouton, envoyer) {
  const indice = el("p", { class: "m-hint", role: "alert" });
  const bouton = el("button", { type: "submit", class: "m-bouton" }, libelleBouton);
  const form = el("form", { class: "m-formulaire", novalidate: true }, champs, bouton, indice);
  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    bouton.disabled = true;
    try {
      await envoyer();
      retour();
    } catch (erreur) {
      indice.textContent = t("Enregistrement impossible : {message}", { message: erreur.message });
      bouton.disabled = false;
    }
  });
  conteneur.append(boutonRetour(), grandTitre(titre), form);
  return form;
}

export const champ = (libelle, controle) => el("label", { class: "m-champ" }, el("span", {}, libelle), controle);

// options : [[valeur, texte], ...] ; `valeur` selectionnee si fournie.
export function select(id, options, valeur) {
  const liste = el("select", { id }, options.map(([v, texte]) => el("option", { value: v }, texte)));
  if (valeur !== undefined && valeur !== null) liste.value = String(valeur);
  return liste;
}

// Stock de l'Atelier insuffisant : propose de renvoyer le formulaire avec du nouveau materiel.
// `origine` : liste dont les valeurs sont "stock" et "achat". Le bouton disparait au prochain envoi.
export function proposerNouveauMateriel(form, origine, erreur) {
  const detail = erreur.payload?.error?.message || erreur.payload?.detail || "";
  if (erreur.status !== 409 || origine.value !== "stock" || !String(detail).startsWith("Stock atelier insuffisant")) return;
  const bouton = el("button", { type: "button", class: "m-bouton m-pleine" }, t("Utiliser du nouveau materiel"));
  bouton.addEventListener("click", () => {
    origine.value = "achat";
    form.querySelector("button[type=submit]").click();
  });
  form.addEventListener("submit", () => bouton.remove(), { once: true });
  form.append(bouton);
}

// Confirmation en panneau du bas. Resout true si l'utilisateur confirme, false s'il ferme ou annule.
// `danger` : bouton de confirmation rouge (suppression, demontage).
export function confirmer({ titre, texte, libelle = t("Confirmer"), danger = false }) {
  return new Promise((resoudre) => {
    let reponse = false;
    const corps = el("div", { class: "m-confirmation" });
    const panneau = ouvrirPanneau({ titre, contenu: corps });
    const valider = el("button", { type: "button", class: `m-bouton m-pleine${danger ? " m-danger" : ""}` }, libelle);
    const annuler = el("button", { type: "button", class: "m-lien" }, t("Annuler"));
    valider.addEventListener("click", () => { reponse = true; panneau.fermer(); });
    annuler.addEventListener("click", () => panneau.fermer());
    corps.append(el("p", { class: "m-intro" }, texte), valider, annuler);
    // Le panneau se ferme aussi par le fond, Echap ou un glissement : on attend sa disparition.
    const observateur = new MutationObserver(() => {
      if (!corps.isConnected) { observateur.disconnect(); resoudre(reponse); }
    });
    observateur.observe(document.body, { childList: true, subtree: true });
  });
}
