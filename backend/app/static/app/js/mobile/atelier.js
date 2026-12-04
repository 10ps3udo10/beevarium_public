// Ecran Atelier : stock par type et format, ajustement de la quantite en stock.
import { requete } from "../noyau/http.js";
import { FORMAT_LABELS } from "../state.js";
import { champ, formulairePage, select } from "./formulaires.js";
import { allerOnglet, enregistrerEcran, pousser } from "./routeur.js";
import { el, grandTitre, notice, ouvrirPanneau } from "./ui.js";
import { sectionRuchesAtelier } from "./atelier-ruches.js";

const quantite = (valeur, libelle) => el("span", {}, el("b", {}, String(valeur)), ` ${libelle}`);

function ouvrirAjustement(stock, materiel, rafraichir) {
  let valeur = Number(stock.quantite_atelier_totale) || 0;
  const affichage = el("output", { class: "m-stepper-valeur", "aria-live": "polite" }, String(valeur));
  const pas = (delta) => { valeur = Math.max(0, valeur + delta); affichage.textContent = String(valeur); };
  const indice = el("p", { class: "m-hint", role: "alert" });
  const enregistrer = el("button", { type: "button", class: "m-bouton" }, "Enregistrer");
  const contenu = el("div", { class: "m-liste" },
    el("p", { class: "m-intro" }, "Quantite en stock a l'atelier."),
    el("p", { class: "m-hint" }, "Indiquez le nombre d'elements en stock (hors ruches en service). La quantite en service est calculee automatiquement."),
    el("p", { class: "m-hint" }, `En service : ${Number(stock.quantite_en_service_totale) || 0} (calculee a partir des ruches).`),
    el("div", { class: "m-stepper" },
      el("button", { type: "button", class: "m-rond", "aria-label": "Retirer une unite", onclick: () => pas(-1) }, "−"),
      affichage,
      el("button", { type: "button", class: "m-rond", "aria-label": "Ajouter une unite", onclick: () => pas(1) }, "+")),
    enregistrer, indice);
  const panneau = ouvrirPanneau({ titre: `Ajuster le stock : ${stock.libelle_type_materiel}`, contenu });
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
      notice("Stock mis a jour.");
      rafraichir();
    } catch (erreur) {
      indice.textContent = `Mise a jour impossible : ${erreur.message}`;
      enregistrer.disabled = false;
    }
  });
}

function carte(stock, materiel, rafraichir) {
  const format = stock.format_materiel ? FORMAT_LABELS[stock.format_materiel] || stock.format_materiel : "Non renseigne";
  return el("div", { class: "m-carte m-stock-carte" },
    el("strong", {}, stock.libelle_type_materiel, el("small", {}, ` · ${format}`)),
    el("div", { class: "m-stock-quantites" },
      quantite(Number(stock.quantite_en_service_totale), "en service"),
      quantite(Number(stock.quantite_atelier_totale), "en stock"),
      Number(stock.quantite_ruches_atelier_calculee) > 0 && quantite(Number(stock.quantite_ruches_atelier_calculee), "ruches atelier"),
      quantite(Number(stock.quantite_stock_totale), "total")),
    el("button", { type: "button", class: "m-lien", onclick: () => ouvrirAjustement(stock, materiel, rafraichir) }, "Ajuster"));
}

async function rendreAtelier(conteneur) {
  const [lignes, stocks] = await Promise.all([
    requete("/materiel-atelier"), requete("/materiel-atelier/stats/stock-synthetique-par-type"),
  ]);
  const rafraichir = () => { void allerOnglet("atelier"); };
  // Lignes a 0 partout masquees (comme le web) ; le type ruchette est exclu comme dans le client complet.
  const visibles = stocks.filter((s) => s.libelle_type_materiel.toLowerCase() !== "ruchette" && Number(s.quantite_stock_totale) > 0);
  conteneur.append(grandTitre("Atelier"));
  conteneur.append(el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("ajouter-materiel") }, "Ajouter du materiel"));
  conteneur.append(visibles.length
    ? el("div", { class: "m-liste" }, visibles.map((s) => carte(s,
      lignes.find((m) => m.ref_type_materiel_id === s.ref_type_materiel_id && (m.format_materiel || null) === (s.format_materiel || null)), rafraichir)))
    : el("p", { class: "m-intro" }, "Aucun materiel en stock ni en service."));
  conteneur.append(await sectionRuchesAtelier());
}

const FORMATS = ["dadant", "langstroth", "warre", "ruchette", "nucleus", "autre"];
// Cadres et partitions suivent le format du cadre : pas de format ruchette.
const TYPES_CADRE = new Set(["cadre", "partition"]);

async function rendreAjouterMateriel(conteneur) {
  const types = (await requete("/references/type-materiel")).filter((t) => t.libelle.toLowerCase() !== "ruchette");
  const type = select("m-materiel-type", types.map((t) => [t.id, t.libelle]));
  const format = select("m-materiel-format", [["", "Non renseigne"], ...FORMATS.map((f) => [f, FORMAT_LABELS[f] || f])]);
  const synchroniser = () => {
    const option = format.querySelector('option[value="ruchette"]');
    option.disabled = TYPES_CADRE.has(type.selectedOptions[0]?.textContent.trim().toLowerCase());
    if (option.disabled && format.value === "ruchette") format.value = "dadant";
  };
  type.addEventListener("change", synchroniser);
  synchroniser();
  const qte = el("input", { id: "m-materiel-quantite", type: "number", inputmode: "numeric", step: "1", min: "0", value: "1" });
  const pas = (delta) => { qte.value = String(Math.max(0, (Number(qte.value) || 0) + delta)); };
  const stepper = el("div", { class: "m-stepper" },
    el("button", { type: "button", class: "m-rond", "aria-label": "Retirer une unite", onclick: () => pas(-1) }, "−"),
    qte,
    el("button", { type: "button", class: "m-rond", "aria-label": "Ajouter une unite", onclick: () => pas(1) }, "+"));
  formulairePage(conteneur, "Ajouter du materiel", [
    champ("Type", type), champ("Format", format), champ("Quantite a ajouter", stepper),
    el("p", { class: "m-hint" }, "Si ce type et ce format existent deja, la quantite s'ajoute au stock."),
  ], "Ajouter", async () => {
    const valeur = Number(qte.value);
    if (qte.value.trim() === "" || !Number.isInteger(valeur) || valeur < 0) throw new Error("Renseigne une quantite entiere positive ou nulle.");
    await requete("/materiel-atelier", { method: "POST", body: {
      ref_type_materiel_id: type.value, modele: null, format_materiel: format.value || null, quantite_atelier: valeur, quantite_en_service: 0,
    } });
    notice("Stock mis a jour.");
  });
}

enregistrerEcran("ajouter-materiel", { rendre: rendreAjouterMateriel });
enregistrerEcran("atelier", { onglet: true, rendre: rendreAtelier });
