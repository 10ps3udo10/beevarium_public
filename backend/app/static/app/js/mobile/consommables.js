// Consommables (stock tenu a la main) et journal d'entretien du materiel, ouverts depuis l'Atelier.
// Ecritures en ligne uniquement.
import { requete } from "../noyau/http.js";
import { champ, confirmer, formulairePage, select } from "./formulaires.js";
import { enregistrerEcran, pousser, retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice } from "./ui.js";
import { formatDate, formatNombre, t } from "../noyau/i18n.js";

// Liste proposee, que l'utilisateur active element par element et complete librement : [nom, unite par defaut].
const CATALOGUE = [
  ["Sirop", "l"], ["Candi", "kg"], ["Proteines", "kg"], ["Lanieres", "unite"], ["Feuilles de cire", "kg"],
  ["Sucre", "kg"], ["Acide oxalique", "g"], ["Pots", "unite"], ["Couvercles", "unite"], ["Etiquettes", "unite"],
  ["Fil a cadre", "g"], ["Combustible d'enfumoir", "kg"],
];
const LIBELLES_UNITE = { l: "L", ml: "mL" };
const libelleUnite = (unite) => (unite === "unite" ? t("unite") : LIBELLES_UNITE[unite] || unite);
const libelleNom = (nom) => (CATALOGUE.some(([n]) => n === nom) ? t(nom) : nom);
const aujourdhui = () => new Date().toISOString().slice(0, 10);

const selectUnite = (valeur) => select("m-conso-unite", ["unite", "kg", "g", "l", "ml", "m"].map((u) => [u, libelleUnite(u)]), valeur);
const champQuantite = (valeur) => el("input", { id: "m-conso-quantite", type: "number", min: "0", step: "0.001", inputmode: "decimal", value: valeur });

function lireQuantite(controle) {
  // Envoyee en texte : le serveur la lit en decimal exact.
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(controle.value)) throw new Error(t("Renseigne une quantite positive ou nulle, 3 decimales au plus."));
  return controle.value;
}

function boutonSupprimer(libelle, texte, chemin, message) {
  const bouton = el("button", { type: "button", class: "m-bouton m-bouton-alerte" }, libelle);
  const indice = el("p", { class: "m-hint", role: "alert" });
  bouton.addEventListener("click", async () => {
    if (!await confirmer({ titre: libelle, texte, libelle: t("Supprimer definitivement"), danger: true })) return;
    try {
      await requete(chemin, { method: "DELETE" });
      notice(message);
      retour();
    } catch (erreur) {
      indice.textContent = t("Suppression impossible : {message}", { message: erreur.message });
    }
  });
  return el("div", { class: "m-danger" }, bouton, indice);
}

async function rendreConsommables(conteneur) {
  const lignes = await requete("/consommables");
  conteneur.append(boutonRetour(), grandTitre(t("Consommables")),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("ajouter-consommable") }, t("Ajouter un consommable")),
    lignes.length
      ? el("div", { class: "m-liste" }, lignes.map((c) => el("button", {
        type: "button", class: "m-ruche-ligne", "data-sel": c.id, onclick: () => pousser("consommable", { consommableId: c.id }),
      }, el("strong", {}, libelleNom(c.nom)), el("span", {}, `${formatNombre(c.quantite, { maximumFractionDigits: 3 })} ${libelleUnite(c.unite)}`))))
      : el("p", { class: "m-intro" }, t("Aucun consommable suivi. Ajoutez ceux dont vous voulez connaitre le stock.")));
}

async function rendreAjouterConsommable(conteneur) {
  const pris = new Set((await requete("/consommables")).map((c) => c.nom.toLowerCase()));
  const proposes = CATALOGUE.filter(([nom]) => !pris.has(nom.toLowerCase()));
  const choix = select("m-conso-choix", [...proposes.map(([nom]) => [nom, t(nom)]), ["", t("Autre consommable")]]);
  const nom = el("input", { id: "m-conso-nom", type: "text", maxlength: "100", autocomplete: "off" });
  const champNom = champ(t("Nom"), nom);
  const unite = selectUnite("unite");
  const quantite = champQuantite("0");
  const synchroniser = () => {
    champNom.hidden = choix.value !== "";
    unite.value = proposes.find(([n]) => n === choix.value)?.[1] || "unite";
  };
  choix.addEventListener("change", synchroniser);
  synchroniser();
  formulairePage(conteneur, t("Ajouter un consommable"), [
    champ(t("Consommable"), choix), champNom, champ(t("Unite"), unite), champ(t("Quantite en stock"), quantite),
  ], t("Ajouter"), async () => {
    const libre = choix.value || nom.value.trim();
    if (!libre) throw new Error(t("le nom est obligatoire."));
    await requete("/consommables", { method: "POST", body: { nom: libre, unite: unite.value, quantite: lireQuantite(quantite) } });
    notice(t("Stock mis a jour."));
  });
}

async function rendreConsommable(conteneur, { consommableId }) {
  const ligne = (await requete("/consommables")).find((c) => c.id === consommableId);
  if (!ligne) { conteneur.append(boutonRetour(), el("p", { class: "m-intro" }, t("Consommable introuvable"))); return; }
  const unite = selectUnite(ligne.unite);
  const quantite = champQuantite(String(Number(ligne.quantite)));
  const chemin = `/consommables/${encodeURIComponent(ligne.id)}`;
  formulairePage(conteneur, libelleNom(ligne.nom), [champ(t("Quantite en stock"), quantite), champ(t("Unite"), unite)], t("Enregistrer"), async () => {
    await requete(chemin, { method: "PUT", body: { nom: ligne.nom, unite: unite.value, quantite: lireQuantite(quantite) } });
    notice(t("Stock mis a jour."));
  });
  conteneur.append(boutonSupprimer(t("Retirer de ma liste"), t("Retirer {nom} de la liste ? Sa quantite sera effacee.", { nom: libelleNom(ligne.nom) }), chemin, t("Consommable retire.")));
}

async function rendreEntretien(conteneur) {
  const entrees = await requete("/journal-entretien");
  conteneur.append(boutonRetour(), grandTitre(t("Journal d'entretien")),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("entree-entretien", {}) }, t("+ Nouvelle entree")),
    entrees.length
      ? el("div", { class: "m-liste" }, entrees.map((e) => el("button", {
        type: "button", class: "m-journal-ligne", "data-sel": e.id, onclick: () => pousser("entree-entretien", { entreeId: e.id }),
      },
      el("strong", {}, e.action),
      el("span", { class: "m-journal-detail" }, [e.nombre ? `${e.nombre} × ${e.materiel}` : e.materiel, e.note].filter(Boolean).join(" · ")),
      el("span", { class: "m-journal-date" }, formatDate(e.date_action, { day: "numeric", month: "short", year: "numeric" })))))
      : el("p", { class: "m-intro" }, t("Aucune entree. Notez ici nettoyages, reparations et desinfections de vos lots de materiel.")));
}

async function rendreEntree(conteneur, { entreeId } = {}) {
  const entrees = await requete("/journal-entretien");
  const entree = entreeId ? entrees.find((e) => e.id === entreeId) : null;
  if (entreeId && !entree) { conteneur.append(boutonRetour(), el("p", { class: "m-intro" }, t("Entree introuvable"))); return; }
  const date = el("input", { id: "m-entretien-date", type: "date", value: entree ? entree.date_action : aujourdhui() });
  const action = el("input", { id: "m-entretien-action", type: "text", maxlength: "100", list: "m-entretien-actions", value: entree?.action ?? "" });
  const materiel = el("input", { id: "m-entretien-materiel", type: "text", maxlength: "100", list: "m-entretien-materiels", value: entree?.materiel ?? "" });
  const suggestions = (id, valeurs) => el("datalist", { id }, [...new Set(valeurs)].map((v) => el("option", { value: v })));
  const nombre = el("input", { id: "m-entretien-nombre", type: "number", min: "1", step: "1", inputmode: "numeric", value: entree?.nombre ? String(entree.nombre) : "" });
  const note = el("textarea", { id: "m-entretien-note", rows: "3", maxlength: "2000" }, entree?.note ?? "");
  const chemin = entree && `/journal-entretien/${encodeURIComponent(entree.id)}`;
  formulairePage(conteneur, entree ? t("Modifier l'entree") : t("Nouvelle entree"), [
    champ(t("Date"), date), champ(t("Action"), action), champ(t("Materiel"), materiel),
    suggestions("m-entretien-actions", entrees.map((e) => e.action)), suggestions("m-entretien-materiels", entrees.map((e) => e.materiel)),
    champ(t("Nombre (facultatif)"), nombre), champ(t("Note"), note),
  ], t("Enregistrer"), async () => {
    if (!date.value || !action.value.trim() || !materiel.value.trim()) throw new Error(t("la date, l'action et le materiel sont obligatoires."));
    const valeur = nombre.value === "" ? null : Number(nombre.value);
    if (nombre.validity.badInput || (valeur !== null && (!Number.isInteger(valeur) || valeur < 1))) throw new Error(t("le nombre doit etre un entier superieur a 0."));
    await requete(chemin || "/journal-entretien", { method: entree ? "PUT" : "POST", body: {
      date_action: date.value, action: action.value.trim(), materiel: materiel.value.trim(), nombre: valeur, note: note.value.trim() || null,
    } });
    notice(t("Entree enregistree."));
  });
  if (entree) conteneur.append(boutonSupprimer(t("Supprimer l'entree"), t("Supprimer cette entree du journal d'entretien ?"), chemin, t("Entree supprimee.")));
}

enregistrerEcran("consommables", { rendre: rendreConsommables });
enregistrerEcran("ajouter-consommable", { rendre: rendreAjouterConsommable });
enregistrerEcran("consommable", { rendre: rendreConsommable });
enregistrerEcran("journal-entretien", { rendre: rendreEntretien });
enregistrerEcran("entree-entretien", { rendre: rendreEntree });
