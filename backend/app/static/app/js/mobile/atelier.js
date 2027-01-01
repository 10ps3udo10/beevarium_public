// Ecran Atelier : stock par type et format, ajustement de la quantite en stock.
import { requete } from "../noyau/http.js";
import { FORMAT_LABELS } from "../state.js";
import { champ, formulairePage, select } from "./formulaires.js";
import { allerOnglet, enregistrerEcran, pousser } from "./routeur.js";
import { el, grandTitre, notice, ouvrirPanneau } from "./ui.js";
import { sectionRuchesAtelier } from "./atelier-ruches.js";
import { pastilleMateriel } from "./icones-materiel.js";
import "./consommables.js";
import { t } from "../noyau/i18n.js";

const quantite = (valeur, libelle) => el("span", {}, el("b", {}, String(valeur)), ` ${libelle}`);

function ouvrirAjustement(stock, materiel, rafraichir) {
  let valeur = Number(stock.quantite_atelier_totale) || 0;
  const affichage = el("output", { class: "m-stepper-valeur", "aria-live": "polite" }, String(valeur));
  const pas = (delta) => { valeur = Math.max(0, valeur + delta); affichage.textContent = String(valeur); };
  const indice = el("p", { class: "m-hint", role: "alert" });
  const enregistrer = el("button", { type: "button", class: "m-bouton" }, t("Enregistrer"));
  const contenu = el("div", { class: "m-liste" },
    el("p", { class: "m-intro" }, t("Quantite en stock a l'atelier.")),
    el("p", { class: "m-hint" }, t("Indiquez le nombre d'elements en stock (hors ruches en service). La quantite en service est calculee automatiquement.")),
    el("p", { class: "m-hint" }, t("En service : {n} (calculee a partir des ruches).", { n: Number(stock.quantite_en_service_totale) || 0 })),
    el("div", { class: "m-stepper" },
      el("button", { type: "button", class: "m-rond", "aria-label": t("Retirer une unite"), onclick: () => pas(-1) }, "−"),
      affichage,
      el("button", { type: "button", class: "m-rond", "aria-label": t("Ajouter une unite"), onclick: () => pas(1) }, "+")),
    enregistrer, indice);
  const panneau = ouvrirPanneau({ titre: t("Ajuster le stock : {type}", { type: t(stock.libelle_type_materiel) }), contenu });
  enregistrer.addEventListener("click", async () => {
    enregistrer.disabled = true;
    indice.textContent = "";
    try {
      // Meme corps que le web : la quantite en service n'est pas modifiable ici, le serveur l'ignore.
      // Carte calculee depuis les ruches sans ligne de stock : on cree la ligne (POST).
      await requete(materiel ? `/materiel-atelier/${encodeURIComponent(materiel.id)}` : "/materiel-atelier", { method: materiel ? "PUT" : "POST", body: {
        ref_type_materiel_id: stock.ref_type_materiel_id, modele: null, format_materiel: stock.format_materiel || null,
        quantite_atelier: valeur, quantite_en_service: 0,
      } });
      panneau.fermer();
      notice(t("Stock mis a jour."));
      rafraichir();
    } catch (erreur) {
      indice.textContent = t("Mise a jour impossible : {message}", { message: erreur.message });
      enregistrer.disabled = false;
    }
  });
}

function carte(stock, materiel, rafraichir) {
  const format = stock.format_materiel ? t(FORMAT_LABELS[stock.format_materiel] || stock.format_materiel) : t("Non renseigne");
  return el("div", { class: "m-carte m-stock-carte" },
    pastilleMateriel(stock.libelle_type_materiel),
    el("div", { class: "m-stock-corps" },
      el("strong", {}, t(stock.libelle_type_materiel), el("small", {}, ` · ${format}`)),
      el("div", { class: "m-stock-quantites" },
        quantite(Number(stock.quantite_en_service_totale), t("en service")),
        quantite(Number(stock.quantite_atelier_totale), t("en stock")),
        Number(stock.quantite_ruches_atelier_calculee) > 0 && quantite(Number(stock.quantite_ruches_atelier_calculee), t("ruches atelier")),
        quantite(Number(stock.quantite_stock_totale), t("total"))),
      el("button", { type: "button", class: "m-lien", onclick: () => ouvrirAjustement(stock, materiel, rafraichir) }, t("Ajuster"))));
}

async function rendreAtelier(conteneur) {
  const [lignes, stocks] = await Promise.all([
    requete("/materiel-atelier"), requete("/materiel-atelier/stats/stock-synthetique-par-type"),
  ]);
  const rafraichir = () => { void allerOnglet("atelier"); };
  // Lignes a 0 partout masquees (comme le web) ; le type ruchette est exclu comme dans le client complet.
  const visibles = stocks.filter((s) => s.libelle_type_materiel.toLowerCase() !== "ruchette" && Number(s.quantite_stock_totale) > 0);
  conteneur.append(grandTitre(t("Atelier")));
  conteneur.append(el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("ajouter-materiel") }, t("Ajouter du materiel")));
  conteneur.append(...[["consommables", t("Consommables")], ["journal-entretien", t("Journal d'entretien")]].map(([ecran, libelle]) =>
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser(ecran) }, libelle)));
  conteneur.append(visibles.length
    ? el("div", { class: "m-liste" }, visibles.map((s) => carte(s,
      lignes.find((m) => m.ref_type_materiel_id === s.ref_type_materiel_id && (m.format_materiel || null) === (s.format_materiel || null)), rafraichir)))
    : el("p", { class: "m-intro" }, t("Aucun materiel en stock ni en service.")));
  conteneur.append(await sectionRuchesAtelier());
}

const FORMATS = ["dadant", "langstroth", "warre", "ruchette", "nucleus", "autre"];
// Cadres et partitions suivent le format du cadre : pas de format ruchette.
const TYPES_CADRE = new Set(["cadre", "partition"]);

async function rendreAjouterMateriel(conteneur) {
  const types = (await requete("/references/type-materiel")).filter((ty) => ty.libelle.toLowerCase() !== "ruchette");
  const type = select("m-materiel-type", types.map((ty) => [ty.id, t(ty.libelle)]));
  const format = select("m-materiel-format", [["", t("Non renseigne")], ...FORMATS.map((f) => [f, t(FORMAT_LABELS[f] || f)])]);
  const synchroniser = () => {
    const option = format.querySelector('option[value="ruchette"]');
    option.disabled = TYPES_CADRE.has(types.find((ty) => String(ty.id) === type.value)?.libelle.trim().toLowerCase());
    if (option.disabled && format.value === "ruchette") format.value = "dadant";
  };
  type.addEventListener("change", synchroniser);
  synchroniser();
  const qte = el("input", { id: "m-materiel-quantite", type: "number", inputmode: "numeric", step: "1", min: "0", value: "1" });
  const pas = (delta) => { qte.value = String(Math.max(0, (Number(qte.value) || 0) + delta)); };
  const stepper = el("div", { class: "m-stepper" },
    el("button", { type: "button", class: "m-rond", "aria-label": t("Retirer une unite"), onclick: () => pas(-1) }, "−"),
    qte,
    el("button", { type: "button", class: "m-rond", "aria-label": t("Ajouter une unite"), onclick: () => pas(1) }, "+"));
  formulairePage(conteneur, t("Ajouter du materiel"), [
    champ(t("Type"), type), champ(t("Format"), format), champ(t("Quantite a ajouter"), stepper),
    el("p", { class: "m-hint" }, t("Si ce type et ce format existent deja, la quantite s'ajoute au stock.")),
  ], t("Ajouter"), async () => {
    const valeur = Number(qte.value);
    if (qte.value.trim() === "" || !Number.isInteger(valeur) || valeur < 0) throw new Error(t("Renseigne une quantite entiere positive ou nulle."));
    await requete("/materiel-atelier", { method: "POST", body: {
      ref_type_materiel_id: type.value, modele: null, format_materiel: format.value || null, quantite_atelier: valeur, quantite_en_service: 0,
    } });
    notice(t("Stock mis a jour."));
  });
}

enregistrerEcran("ajouter-materiel", { rendre: rendreAjouterMateriel });
enregistrerEcran("atelier", { onglet: true, rendre: rendreAtelier });
