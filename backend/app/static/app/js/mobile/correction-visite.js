// Ecran Corriger la visite : PATCH d'une visite deja enregistree (en ligne seulement).
import { requete } from "../noyau/http.js";
import { deltaCadres } from "../noyau/visite.js";
import { champ, formulairePage, select } from "./formulaires.js";
import { enregistrerEcran } from "./routeur.js";
import { el, notice } from "./ui.js";
import { formatDate, t } from "../noyau/i18n.js";

const OUI_NON = [["", "Non renseigne"], ["true", "Oui"], ["false", "Non"]];
const ACTIONS_CELLULES = [["", "Non renseignee"], ["destruction_totale", "Destruction totale"], ["destruction_partielle", "Destruction partielle"], ["aucune", "Pas d'action"]];
const COUVAIN = [["", "Non renseigne"], ["faible", "Faible"], ["normal", "Normal"], ["excellent", "Excellent"]];
const RESERVES = [["", "Non renseigne"], ["critique", "Critique"], ["correct", "Correct"], ["abondant", "Abondant"]];
const MATERIEL = [["corps_present", "Corps"], ["hausse_presente", "Hausse"], ["partition_presente", "Partition"], ["grille_a_reine_presente", "Grille a reine"],
  ["nourrisseur_present", "Nourrisseur"], ["toit_present", "Toit"], ["plancher_present", "Plancher"]];
const MESSAGE_HORS_RESEAU = () => t("Correction impossible hors reseau. Reessayez avec du reseau.");

const trad = (liste) => liste.map(([valeur, texte]) => [valeur, t(texte)]);
const dateLongue = (iso) => formatDate(iso, { day: "numeric", month: "long", year: "numeric" });
const booleen = (valeur) => (valeur === "" ? null : valeur === "true");
const nombre = (saisie) => (saisie.value.trim() === "" ? null : Number(saisie.value));

async function rendreCorrection(conteneur, { visiteId }) {
  const v = await requete(`/visites/${encodeURIComponent(visiteId)}`);
  const [ruche, actions] = await Promise.all([requete(`/ruches/${encodeURIComponent(v.ruche_id)}`), requete("/references/action-cadre")]);
  const base = v.updated_at;
  const entier = (id, valeur, min, max) => el("input", { id, type: "number", inputmode: "numeric", min: String(min), max: String(max), value: valeur ?? "" });
  const reine = select("m-cv-reine", trad(OUI_NON), v.reine_vue == null ? "" : String(v.reine_vue));
  const ponte = select("m-cv-ponte", trad(OUI_NON), v.presence_ponte == null ? "" : String(v.presence_ponte));
  const couvain = select("m-cv-couvain", trad(COUVAIN), v.etat_couvain || "");
  const reserves = select("m-cv-reserves", trad(RESERVES), v.reserves_nourriture || "");
  const cellules = select("m-cv-cellules", trad(OUI_NON), v.cellules_royales == null ? "" : String(v.cellules_royales));
  const actionCellules = select("m-cv-action-cellules", trad(ACTIONS_CELLULES), v.action_cellules_royales || "");
  const note = entier("m-cv-note", v.note_ruche, 1, 5);
  const cadresCouvain = entier("m-cv-cadres-couvain", v.nombre_cadres_couvain, 0, 100);
  const cadresTotal = entier("m-cv-cadres-total", v.nombre_cadres_total, 0, 100);
  const statut = select("m-cv-statut", [["valide", t("Complete")], ["brouillon", t("Brouillon")]], v.statut_validation || "valide");
  const texte = el("textarea", { id: "m-cv-note-texte", maxlength: "2000", rows: "4" });
  texte.value = v.note_texte || "";
  const mouvement = (v.mouvements_cadres || []).find((m) => m.annee_cire);
  const libelles = new Map(actions.map((a) => [a.id, a.libelle]));
  const action = select("m-cv-cadres-action", [["", t("Aucun mouvement")], ...actions.map((a) => [a.id, t(a.libelle)])], mouvement?.ref_action_cadre_id || "");
  const quantite = el("input", { id: "m-cv-cadres-quantite", type: "number", inputmode: "numeric", min: "1", max: "100", value: mouvement?.quantite || 1 });
  const annee = el("input", { id: "m-cv-cadres-annee", type: "number", inputmode: "numeric", min: "1900", max: "2100", value: mouvement?.annee_cire ?? "" });
  const cases = MATERIEL.map(([cle, libelle]) => [cle, el("input", { type: "checkbox", id: `m-cv-${cle}`, checked: v[cle] === true }), libelle]);
  const hausse = cases.find(([cle]) => cle === "hausse_presente")[1];
  const hausses = entier("m-cv-hausses", "", 1, 50);
  hausses.disabled = !hausse.checked;
  hausse.addEventListener("change", () => { hausses.disabled = !hausse.checked; });

  // Le total enregistre inclut deja le mouvement : on n'ajuste que l'ecart.
  const ecart = () => deltaCadres(libelles.get(action.value), Number(quantite.value || 1));
  let applique = cadresTotal.value !== "" ? ecart() : 0;
  let mouvementModifie = false;
  const surMouvement = () => {
    mouvementModifie = true;
    if (action.value && !annee.value) annee.value = String(new Date().getFullYear());
    const delta = ecart();
    if (cadresTotal.value !== "") cadresTotal.value = String(Math.max(0, Number(cadresTotal.value) - applique + delta));
    applique = cadresTotal.value !== "" ? delta : 0;
  };
  for (const saisie of [action, quantite, annee]) saisie.addEventListener("change", surMouvement);

  formulairePage(conteneur, t("Corriger la visite"), [
    el("p", { class: "m-intro" }, t("{ruche} · visite du {date}", { ruche: ruche.identifiant_personnalise, date: dateLongue(v.date_visite) })),
    champ(t("Reine vue"), reine), champ(t("Ponte"), ponte), champ(t("Couvain"), couvain), champ(t("Reserves"), reserves),
    champ(t("Cellules royales"), cellules), champ(t("Action sur les cellules"), actionCellules), champ(t("Note (1 a 5)"), note),
    champ(t("Cadres de couvain"), cadresCouvain), champ(t("Cadres totaux"), cadresTotal), champ(t("Statut"), statut), champ(t("Note libre"), texte),
    champ(t("Mouvement de cadres"), action), champ(t("Quantite de cadres"), quantite), champ(t("Annee de cire"), annee),
    el("fieldset", { class: "m-champ" }, el("legend", {}, t("Materiel observe")),
      cases.map(([, saisie, libelle]) => el("label", { class: "m-case" }, saisie, el("span", {}, t(libelle))))),
    champ(t("Nombre de hausses ajoutees"), hausses)], t("Enregistrer"), async () => {
    if (!navigator.onLine) throw new Error(MESSAGE_HORS_RESEAU());
    const body = {
      reine_vue: booleen(reine.value), presence_ponte: booleen(ponte.value), etat_couvain: couvain.value || null,
      reserves_nourriture: reserves.value || null,
      cellules_royales: booleen(cellules.value), action_cellules_royales: booleen(cellules.value) ? actionCellules.value || null : null, note_ruche: nombre(note), nombre_cadres_couvain: nombre(cadresCouvain),
      nombre_cadres_total: nombre(cadresTotal), statut_validation: statut.value, note_texte: texte.value.trim() || null,
      // Seules les cases changees partent : un materiel jamais observe (null) ne devient pas « absent ».
      ...Object.fromEntries(cases.filter(([cle, saisie]) => saisie.checked !== (v[cle] === true)).map(([cle, saisie]) => [cle, saisie.checked])),
    };
    // Mouvements existants intacts tant que l'utilisateur n'y touche pas.
    if (mouvementModifie && action.value && annee.value) {
      body.mouvements_cadres = [{ ref_action_cadre_id: action.value, quantite: Number(quantite.value || 1), annee_cire: Number(annee.value) }];
    }
    if (hausse.checked && hausses.value) body.mouvements_hausses = [{ quantite_delta: Number(hausses.value), note: "Hausses notees en visite" }];
    try {
      await requete(`/visites/${encodeURIComponent(visiteId)}`, { method: "PATCH", body, headers: base ? { "X-Client-Base-Updated-At": base } : {} });
    } catch (erreur) {
      if (erreur.status === 409) throw new Error(t("La visite a ete modifiee entre-temps. Rechargez-la avant de la corriger."));
      if (erreur instanceof TypeError) throw new Error(MESSAGE_HORS_RESEAU());
      throw erreur;
    }
    notice(t("Visite modifiee."));
  });
}

enregistrerEcran("corriger-visite", { maitres: ["journal"], rendre: rendreCorrection });
