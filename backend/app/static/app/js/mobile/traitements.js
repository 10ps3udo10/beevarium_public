// Registre sanitaire : formulaire « Traiter » (rucher, sous-ensemble ou une ruche) et historique des traitements.
// En ligne seulement : l'ecriture de traitements n'entre pas dans la file hors ligne.
import { requete } from "../noyau/http.js";
import { champ, formulairePage, select } from "./formulaires.js";
import { enregistrerEcran } from "./routeur.js";
import { el, notice, ouvrirPanneau } from "./ui.js";
import { formatDate, langue, t } from "../noyau/i18n.js";

const dateFr = (iso) => formatDate(iso, { day: "2-digit", month: "2-digit", year: "numeric" });
const nombre = (n, un, plusieurs) => `${n} ${t((langue() === "fr" ? n > 1 : n !== 1) ? plusieurs : un)}`;
const aujourdhui = () => new Date().toISOString().slice(0, 10);

export const ligneTraitement = (tr) => el("li", { class: "m-traitement" },
  el("strong", {}, `${dateFr(tr.date_action)} · ${tr.produit || (tr.type_intervention ? t(tr.type_intervention) : t("Intervention"))}`),
  el("span", {}, [tr.lot && t("Lot {lot}", { lot: tr.lot }), tr.rucher_nom, nombre(tr.ruches.length, "ruche", "ruches")].filter(Boolean).join(" · ")));

// Panneau d'historique : filtre = { rucher_id } ou { ruche_id }.
export async function ouvrirHistoriqueTraitements(filtre, titre = t("Historique des traitements")) {
  const liste = await requete(`/traitements?${new URLSearchParams(filtre)}`);
  ouvrirPanneau({ titre, contenu: liste.length
    ? el("ul", { class: "m-traitements" }, liste.map(ligneTraitement))
    : el("p", { class: "m-hint-doux" }, t("Aucun traitement enregistre.")) });
}

export function carteTraitements(liste) {
  const corps = liste.length
    ? [el("ul", { class: "m-traitements" }, liste.slice(0, 5).map(ligneTraitement)),
      liste.length > 5 && el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: () => ouvrirPanneau({
        titre: t("Historique des traitements"), contenu: el("ul", { class: "m-traitements" }, liste.map(ligneTraitement)),
      }) }, t("Tout voir"))]
    : [el("p", { class: "m-hint-doux" }, t("Aucun traitement enregistre."))];
  return el("div", { class: "m-carte-materiel", id: "m-carte-traitements" }, el("span", { class: "m-carte-libelle" }, t("Traitements")), ...corps.filter(Boolean));
}

// Params : { rucherId } (toutes les ruches cochees) ou { rucheId } (seule celle-ci cochee, les autres du rucher restent cochables).
async function rendreTraiter(conteneur, { rucherId, rucheId }) {
  let ruches;
  let cochees;
  if (rucheId) {
    const ruche = await requete(`/ruches/${encodeURIComponent(rucheId)}`);
    ruches = ruche.rucher_id ? await requete(`/ruches?rucher_id=${encodeURIComponent(ruche.rucher_id)}`) : [ruche];
    cochees = new Set([rucheId]);
  } else {
    ruches = await requete(`/ruches?rucher_id=${encodeURIComponent(rucherId)}`);
    cochees = null;
  }
  ruches = ruches.filter((r) => !r.is_at_atelier);
  const [types, suggestions] = await Promise.all([requete("/references/type-intervention"), requete("/traitements/suggestions")]);
  const traitements = types.filter((ty) => ty.libelle.toLowerCase().startsWith("traitement"));
  const type = select("m-tr-type", traitements.map((ty) => [ty.id, t(ty.libelle)]), traitements.find((ty) => ty.libelle === "Traitement varroa")?.id);
  const produit = el("input", { id: "m-tr-produit", type: "text", maxlength: "150", autocomplete: "off", list: "m-tr-suggestions" });
  const liste = el("datalist", { id: "m-tr-suggestions" }, suggestions.map((s) => el("option", { value: s.produit })));
  const substance = el("input", { id: "m-tr-substance", type: "text", maxlength: "150", autocomplete: "off" });
  const lot = el("input", { id: "m-tr-lot", type: "text", maxlength: "80", autocomplete: "off" });
  const quantite = el("input", { id: "m-tr-quantite", type: "number", min: "0", step: "any", inputmode: "decimal" });
  const unite = el("input", { id: "m-tr-unite", type: "text", maxlength: "20", autocomplete: "off", placeholder: t("g, ml, lanieres...") });
  const debut = el("input", { id: "m-tr-debut", type: "date", value: aujourdhui() });
  const fin = el("input", { id: "m-tr-fin", type: "date" });
  const ordonnance = el("input", { id: "m-tr-ordonnance", type: "text", maxlength: "150", autocomplete: "off" });
  const boites = ruches.map((r) => ({ ruche: r, boite: el("input", { type: "checkbox", value: r.id, "data-ruche": r.id, checked: cochees ? cochees.has(r.id) : true }) }));
  const tout = el("button", { type: "button", id: "m-tr-tout", class: "m-lien" }, t("Tout decocher"));
  const synchro = () => { tout.textContent = boites.every((b) => b.boite.checked) ? t("Tout decocher") : t("Tout cocher"); };
  tout.addEventListener("click", () => { const cocher = !boites.every((b) => b.boite.checked); boites.forEach((b) => { b.boite.checked = cocher; }); synchro(); });
  boites.forEach((b) => b.boite.addEventListener("change", synchro));
  synchro();
  const zone = el("fieldset", { class: "m-tr-ruches" }, el("legend", {}, t("Ruches concernees")), tout,
    boites.map((b) => el("label", { class: "m-case" }, b.boite, b.ruche.identifiant_personnalise)),
    el("p", { class: "m-hint-doux" }, t("Pour traiter une partie des ruches (une division, un essaim), decochez les autres.")));

  formulairePage(conteneur, rucheId ? t("Traiter cette ruche") : t("Traiter le rucher"), [
    champ(t("Type de traitement"), type),
    champ(t("Produit *"), produit), liste,
    el("p", { class: "m-hint-doux" }, t("Nom commercial ou substance active, comme sur l'ordonnance ou la notice. Beevarium ne propose pas de liste de produits.")),
    champ(t("Substance active"), substance), champ(t("Numero de lot"), lot),
    champ(t("Quantite par ruche"), quantite), champ(t("Unite"), unite),
    champ(t("Date de debut"), debut), champ(t("Date de fin (facultative)"), fin),
    champ(t("Reference d'ordonnance ou de facture"), ordonnance), zone,
  ], t("Enregistrer le traitement"), async () => {
    if (navigator.onLine === false) throw new Error(t("Connexion requise pour enregistrer un traitement"));
    const ids = boites.filter((b) => b.boite.checked).map((b) => b.ruche.id);
    if (!produit.value.trim()) throw new Error(t("le produit est obligatoire."));
    if (!ids.length) throw new Error(t("cochez au moins une ruche."));
    if (!debut.value) throw new Error(t("la date de debut est obligatoire."));
    if (fin.value && fin.value < debut.value) throw new Error(t("la date de fin precede la date de debut."));
    await requete("/traitements", { method: "POST", body: {
      ruche_ids: ids, type_intervention_id: type.value || null, produit: produit.value.trim(),
      substance_active: substance.value.trim() || null, lot: lot.value.trim() || null,
      quantite: quantite.value === "" ? null : Number(quantite.value), unite: unite.value.trim() || null,
      date_debut: debut.value, date_fin: fin.value || null, ordonnance_ref: ordonnance.value.trim() || null,
    } });
    notice(t("Traitement enregistre ({n}).", { n: nombre(ids.length, "ruche", "ruches") }));
  });
}

enregistrerEcran("traiter", { rendre: rendreTraiter });
