// Lots de miel : un lot = une extraction en miellerie (liste, creation, edition, suppression).
import { requete } from "../noyau/http.js";
import { enregistrerEcran, pousser, retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice } from "./ui.js";
import { champ, confirmer } from "./formulaires.js";
import { formatDate, langue, t } from "../noyau/i18n.js";

const kg = (poids) => `${Number(Number(poids).toFixed(2))} kg`;
const nombre = (n, un, plusieurs) => `${n} ${t((langue() === "fr" ? n > 1 : n !== 1) ? plusieurs : un)}`;
const aujourdhui = () => new Date().toISOString().slice(0, 10);

export const libelleLot = (lot) => [lot.numero, lot.type_miel].filter(Boolean).join(" — ");

function ligneLot(lot) {
  const poids = lot.poids_kg != null ? kg(lot.poids_kg) : Number(lot.poids_recoltes_kg) ? kg(lot.poids_recoltes_kg) : null;
  const nb = lot.nombre_recoltes;
  return el("button", { type: "button", class: "m-journal-ligne", "data-sel": lot.id, onclick: () => pousser("lot-miel", { lotId: lot.id }) },
    el("span", { class: "m-journal-type m-journal-recolte" }, t("Lot")),
    el("strong", {}, lot.numero),
    el("span", { class: "m-journal-detail" }, [lot.type_miel, poids, nombre(nb, "recolte", "recoltes"), lot.ruchers.join(", ")].filter(Boolean).join(" · ")),
    el("span", { class: "m-journal-date" }, formatDate(lot.date_extraction, { day: "numeric", month: "short", year: "numeric" })));
}

async function rendreLots(conteneur) {
  const lots = await requete("/lots-miel");
  conteneur.append(boutonRetour(), grandTitre(t("Lots de miel")),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("lot-miel", {}) }, t("+ Nouveau lot")),
    lots.length ? el("div", { class: "m-liste" }, lots.map(ligneLot)) : el("p", { class: "m-intro" }, t("Aucun lot. Un lot regroupe le miel d'une extraction.")));
}

async function rendreLot(conteneur, { lotId } = {}) {
  const [lot, suggestions] = await Promise.all([lotId ? requete(`/lots-miel/${lotId}`) : null, requete("/lots-miel/suggestions").catch(() => [])]);
  const numero = el("input", { id: "m-lot-numero", type: "text", maxlength: "40", value: lot ? lot.numero : "" });
  const date = el("input", { id: "m-lot-date", type: "date", value: lot ? lot.date_extraction : aujourdhui() });
  const type = el("input", { id: "m-lot-type", type: "text", list: "m-lot-types", value: lot?.type_miel ?? "" });
  const types = el("datalist", { id: "m-lot-types" }, suggestions.map((s) => el("option", { value: s })));
  const poids = el("input", { id: "m-lot-poids", type: "number", min: "0", step: "0.01", inputmode: "decimal", value: lot?.poids_kg != null ? String(Number(lot.poids_kg)) : "" });
  const remarques = el("textarea", { id: "m-lot-remarques", rows: "3" }, lot?.remarques ?? "");
  const indice = el("p", { class: "m-hint", role: "alert" });
  const bouton = el("button", { type: "submit", class: "m-bouton" }, t("Enregistrer"));
  const supprimer = lot && el("button", { type: "button", class: "m-bouton m-bouton-alerte" }, t("Supprimer le lot"));
  const form = el("form", { class: "m-formulaire", novalidate: true },
    champ(t("Numero"), numero), el("p", { class: "m-hint-doux" }, t("Laisser vide pour une numerotation automatique (2026-01, 2026-02...)")),
    champ(t("Date d'extraction"), date), champ(t("Type de miel"), type), types,
    champ(t("Poids du lot (kg)"), poids), el("p", { class: "m-hint-doux" }, t("Facultatif si vous rattachez les recoltes de chaque ruche")),
    champ(t("Remarques"), remarques), bouton, indice, supprimer && el("div", { class: "m-danger" }, supprimer));
  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    const valeur = poids.value === "" ? null : Number(poids.value);
    if (!date.value) { indice.textContent = t("Enregistrement impossible : renseignez la date d'extraction."); return; }
    if (valeur !== null && (!Number.isFinite(valeur) || valeur < 0)) { indice.textContent = t("Enregistrement impossible : poids invalide."); return; }
    if (lot && !numero.value.trim()) { indice.textContent = t("Enregistrement impossible : renseignez le numero du lot."); return; }
    bouton.disabled = true;
    try {
      const body = { numero: numero.value.trim() || null, date_extraction: date.value, type_miel: type.value.trim() || null, poids_kg: valeur, remarques: remarques.value.trim() || null };
      await requete(lot ? `/lots-miel/${lotId}` : "/lots-miel", { method: lot ? "PUT" : "POST", body });
      notice(lot ? t("Lot modifie.") : t("Lot enregistre."));
      retour();
    } catch (erreur) {
      indice.textContent = t("Enregistrement impossible : {message}", { message: erreur.message });
      bouton.disabled = false;
    }
  });
  supprimer?.addEventListener("click", async () => {
    if (!await confirmer({ titre: t("Supprimer le lot"), texte: t("Supprimer le lot {numero} ? Les recoltes rattachees sont conservees.", { numero: lot.numero }), libelle: t("Supprimer definitivement"), danger: true })) return;
    try {
      await requete(`/lots-miel/${lotId}`, { method: "DELETE" });
      notice(t("Lot supprime."));
      retour();
    } catch (erreur) {
      indice.textContent = t("Suppression impossible : {message}", { message: erreur.message });
    }
  });
  conteneur.append(boutonRetour(), grandTitre(lot ? t("Modifier le lot") : t("Nouveau lot")), form);
}

enregistrerEcran("lots-miel", { rendre: rendreLots });
enregistrerEcran("lot-miel", { rendre: rendreLot });
