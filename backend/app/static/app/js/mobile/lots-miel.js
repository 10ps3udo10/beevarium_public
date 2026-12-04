// Lots de miel : un lot = une extraction en miellerie (liste, creation, edition, suppression).
import { requete } from "../noyau/http.js";
import { enregistrerEcran, pousser, retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice } from "./ui.js";
import { champ, confirmer } from "./formulaires.js";

const kg = (poids) => `${Number(Number(poids).toFixed(2))} kg`;
const aujourdhui = () => new Date().toISOString().slice(0, 10);

export const libelleLot = (lot) => [lot.numero, lot.type_miel].filter(Boolean).join(" — ");

function ligneLot(lot) {
  const poids = lot.poids_kg != null ? kg(lot.poids_kg) : Number(lot.poids_recoltes_kg) ? kg(lot.poids_recoltes_kg) : null;
  const nb = lot.nombre_recoltes;
  return el("button", { type: "button", class: "m-journal-ligne", "data-sel": lot.id, onclick: () => pousser("lot-miel", { lotId: lot.id }) },
    el("span", { class: "m-journal-type m-journal-recolte" }, "Lot"),
    el("strong", {}, lot.numero),
    el("span", { class: "m-journal-detail" }, [lot.type_miel, poids, `${nb} recolte${nb > 1 ? "s" : ""}`, lot.ruchers.join(", ")].filter(Boolean).join(" · ")),
    el("span", { class: "m-journal-date" }, new Date(lot.date_extraction).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })));
}

async function rendreLots(conteneur) {
  const lots = await requete("/lots-miel");
  conteneur.append(boutonRetour(), grandTitre("Lots de miel"),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("lot-miel", {}) }, "+ Nouveau lot"),
    lots.length ? el("div", { class: "m-liste" }, lots.map(ligneLot)) : el("p", { class: "m-intro" }, "Aucun lot. Un lot regroupe le miel d'une extraction."));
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
  const bouton = el("button", { type: "submit", class: "m-bouton" }, "Enregistrer");
  const supprimer = lot && el("button", { type: "button", class: "m-bouton m-bouton-alerte" }, "Supprimer le lot");
  const form = el("form", { class: "m-formulaire", novalidate: true },
    champ("Numero", numero), el("p", { class: "m-hint-doux" }, "Laisser vide pour une numerotation automatique (2026-01, 2026-02...)"),
    champ("Date d'extraction", date), champ("Type de miel", type), types,
    champ("Poids du lot (kg)", poids), el("p", { class: "m-hint-doux" }, "Facultatif si vous rattachez les recoltes de chaque ruche"),
    champ("Remarques", remarques), bouton, indice, supprimer && el("div", { class: "m-danger" }, supprimer));
  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    const valeur = poids.value === "" ? null : Number(poids.value);
    if (!date.value) { indice.textContent = "Enregistrement impossible : renseignez la date d'extraction."; return; }
    if (valeur !== null && (!Number.isFinite(valeur) || valeur < 0)) { indice.textContent = "Enregistrement impossible : poids invalide."; return; }
    if (lot && !numero.value.trim()) { indice.textContent = "Enregistrement impossible : renseignez le numero du lot."; return; }
    bouton.disabled = true;
    try {
      const body = { numero: numero.value.trim() || null, date_extraction: date.value, type_miel: type.value.trim() || null, poids_kg: valeur, remarques: remarques.value.trim() || null };
      await requete(lot ? `/lots-miel/${lotId}` : "/lots-miel", { method: lot ? "PUT" : "POST", body });
      notice(lot ? "Lot modifie." : "Lot enregistre.");
      retour();
    } catch (erreur) {
      indice.textContent = `Enregistrement impossible : ${erreur.message}`;
      bouton.disabled = false;
    }
  });
  supprimer?.addEventListener("click", async () => {
    if (!await confirmer({ titre: "Supprimer le lot", texte: `Supprimer le lot ${lot.numero} ? Les recoltes rattachees sont conservees.`, libelle: "Supprimer definitivement", danger: true })) return;
    try {
      await requete(`/lots-miel/${lotId}`, { method: "DELETE" });
      notice("Lot supprime.");
      retour();
    } catch (erreur) {
      indice.textContent = `Suppression impossible : ${erreur.message}`;
    }
  });
  conteneur.append(boutonRetour(), grandTitre(lot ? "Modifier le lot" : "Nouveau lot"), form);
}

enregistrerEcran("lots-miel", { rendre: rendreLots });
enregistrerEcran("lot-miel", { rendre: rendreLot });
