// Transvasement : changer le contenant sans changer la colonie. Hors visite, appelle l'API ;
// depuis la visite, renvoie le payload (il part avec la visite, donc aussi hors ligne).
import { maxCadres } from "./creation.js";
import { requete } from "../noyau/http.js";
import { FORMAT_LABELS } from "../state.js";
import { champ, confirmer, proposerNouveauMateriel, select } from "./formulaires.js";
import { el, notice, ouvrirPanneau } from "./ui.js";
import { t } from "../noyau/i18n.js";

const FORMATS = ["dadant", "langstroth", "warre", "ruchette", "nucleus", "autre"];
const PROVENANCES = [["achat", "Nouveau materiel"], ["stock", "Stock atelier"], ["ruche_atelier", "Ruche preparee a l'atelier"]];
const ELEMENTS = [["plancher", "Plancher"], ["corps", "Corps"], ["toit", "Toit"], ["partition", "Partition"], ["grille", "Grille a reine"], ["nourrisseur", "Nourrisseur"]];
const PAR_DEFAUT = ["plancher", "corps", "toit"];

export function decrireTransvasement(payload) {
  const origine = t({ stock: "stock atelier", achat: "nouveau materiel", ruche_atelier: "ruche preparee" }[payload.provenance]);
  return t("Transvasement prevu : {format} ({origine}), {transferes} cadre(s) transferes + {ajoutes} ajoute(s).", {
    format: t(FORMAT_LABELS[payload.format_apres] || payload.format_apres), origine, transferes: payload.cadres_transferes, ajoutes: payload.cadres_ajoutes });
}

export async function ouvrirTransvasement(ruche, { depuisVisite = false, surValide } = {}) {
  const petit = ["ruchette", "nucleus"].includes(ruche.format_ruche);
  const cadres = ruche.nombre_cadres ?? (petit ? 6 : 10);
  let atelier = [];
  try {
    atelier = (await requete("/ruches?atelier_only=true")).filter((r) => r.id !== ruche.id);
  } catch (erreur) {
    // Hors ligne : seules les provenances stock et achat restent proposees.
    if (erreur.status !== undefined) throw erreur;
  }
  const format = select("m-tv-format", FORMATS.map((f) => [f, t(FORMAT_LABELS[f])]), petit ? "dadant" : (ruche.format_ruche || "dadant"));
  const provenance = select("m-tv-provenance", PROVENANCES.filter(([v]) => v !== "ruche_atelier" || atelier.length).map(([v, l]) => [v, t(l)]), "achat");
  const source = select("m-tv-source", atelier.map((r) => [r.id, `${r.identifiant_personnalise} · ${t(FORMAT_LABELS[r.format_ruche] || "format ?")}`]));
  const elements = ELEMENTS.map(([valeur, libelle]) => ({ valeur, libelle: t(libelle),
    boite: el("input", { type: "checkbox", value: valeur, checked: PAR_DEFAUT.includes(valeur) }) }));
  const zoneElements = el("fieldset", { class: "m-tv-elements" }, el("legend", {}, t("Elements du nouveau contenant")),
    elements.map((e) => el("label", { class: "m-case" }, e.boite, e.libelle)));
  const zoneSource = champ(t("Ruche preparee"), source);
  const transferes = el("input", { id: "m-tv-transferes", type: "number", min: "0", max: "100", value: String(cadres), inputmode: "numeric" });
  const ajoutes = el("input", { id: "m-tv-ajoutes", type: "number", min: "0", max: "100", value: "0", inputmode: "numeric" });
  const cire = el("input", { id: "m-tv-cire", type: "number", min: "1900", max: "2100", value: String(new Date().getFullYear()), inputmode: "numeric" });
  const identifiant = el("input", { id: "m-tv-identifiant", type: "text", maxlength: "100", autocomplete: "off" });
  const synchro = () => {
    const preparee = provenance.value === "ruche_atelier";
    zoneSource.hidden = !preparee;
    zoneElements.hidden = preparee;
    format.disabled = preparee;
  };
  provenance.addEventListener("change", synchro);
  synchro();

  const indice = el("p", { class: "m-hint", role: "alert" });
  const bouton = el("button", { type: "submit", class: "m-bouton" }, depuisVisite ? t("Ajouter a la visite") : t("Transvaser"));
  const form = el("form", { class: "m-formulaire", novalidate: true },
    el("p", { class: "m-intro" }, t("Contenant actuel : {format}, {cadres} cadre(s).", { format: t(FORMAT_LABELS[ruche.format_ruche] || "format non renseigne"), cadres })),
    champ(t("Nouveau format"), format), champ(t("Provenance"), provenance), zoneSource, zoneElements,
    champ(t("Cadres transferes"), transferes), champ(t("Cadres ajoutes"), ajoutes), champ(t("Annee de cire des cadres ajoutes"), cire),
    champ(t("Nouvel identifiant (facultatif)"), identifiant),
    el("p", { class: "m-hint-doux" }, t("La colonie garde sa reine, ses visites et ses recoltes. L'ancien contenant et les cadres non transferes reviennent dans le stock de l'Atelier.")),
    bouton, indice);
  const panneau = ouvrirPanneau({ titre: t("Transvaser {id}", { id: ruche.identifiant_personnalise }), contenu: form });

  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    const payload = {
      format_apres: format.value, provenance: provenance.value,
      elements: elements.filter((e) => e.boite.checked).map((e) => e.valeur),
      cadres_transferes: Number(transferes.value || 0), cadres_ajoutes: Number(ajoutes.value || 0),
      annee_cire: cire.value ? Number(cire.value) : null, nouvel_identifiant: identifiant.value.trim() || null,
    };
    if (payload.provenance === "ruche_atelier") {
      const choisie = atelier.find((r) => r.id === source.value);
      payload.ruche_atelier_id = choisie?.id || null;
      payload.format_apres = choisie?.format_ruche || payload.format_apres;
    }
    const maximum = maxCadres(payload.format_apres);
    if (payload.cadres_transferes + payload.cadres_ajoutes > maximum) {
      indice.textContent = t("Trop de cadres pour ce format (maximum : {max})", { max: maximum });
      return;
    }
    if (depuisVisite) {
      panneau.fermer();
      surValide?.(payload, decrireTransvasement(payload));
      return;
    }
    bouton.disabled = true;
    try {
      const resultat = await requete(`/ruches/${encodeURIComponent(ruche.id)}/transvasements`, { method: "POST", body: payload });
      panneau.fermer();
      notice(t("Colonie transvasee en {format}.", { format: t(FORMAT_LABELS[resultat.format_apres] || resultat.format_apres) }));
      if ((resultat.tag_suggestions || []).includes("production")
        && await confirmer({ titre: t("Tag production"), texte: t("La colonie passe en ruche : ajouter le tag production ?"), libelle: t("Ajouter") })) {
        await requete(`/ruches/${encodeURIComponent(ruche.id)}/tags`, { method: "POST", body: { libelle: "production" } });
      }
      surValide?.(resultat);
    } catch (erreur) {
      indice.textContent = t("Transvasement impossible : {message}", { message: erreur.message });
      bouton.disabled = false;
      proposerNouveauMateriel(form, provenance, erreur);
    }
  });
}
