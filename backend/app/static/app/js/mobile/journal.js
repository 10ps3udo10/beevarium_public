// Ecrans Journal (visites et recoltes par mois) et saisie d'une recolte.
import { requete } from "../noyau/http.js";
import { enregistrerEcran, pousser, retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice, ouvrirPanneau } from "./ui.js";
import { classeNiveau } from "./couleurs.js";
import { champ, confirmer, select } from "./formulaires.js";
import { libelleLot } from "./lots-miel.js";

const kg = (poids) => `${Number(Number(poids).toFixed(2))} kg`;

function ligne(item) {
  const recolte = item.type_evenement === "recolte";
  const jour = new Date(item.date_visite).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return el("button", {
    type: "button", "data-sel": item.id, class: "m-journal-ligne", onclick: () => (recolte ? pousser("modifier-recolte", { recolteId: item.id }) : pousser("corriger-visite", { visiteId: item.id })),
  }, el("span", { class: `m-journal-type${recolte ? " m-journal-recolte" : ""}` }, recolte ? "Recolte" : "Visite"),
  el("strong", {}, item.ruche_label),
  el("span", { class: "m-journal-detail" }, [item.rucher_label, recolte ? kg(item.poids_miel_kg) : item.statut_validation === "brouillon" ? "Brouillon" : null].filter(Boolean).join(" · "),
    !recolte && item.note_ruche != null && el("b", { class: `m-journal-note${classeNiveau("note_ruche", item.note_ruche)}` }, `Note ${item.note_ruche}/5`)),
  el("span", { class: "m-journal-date" }, jour),
  !recolte && item.note_texte && el("p", { class: "m-note-texte" }, item.note_texte));
}

// Filtres gardes entre deux ouvertures de l'ecran (retour depuis une correction).
const VIDES = { search: "", type_evenement: "", statut_validation: "", source_saisie: "", start_date: "", end_date: "" };
let filtres = { ...VIDES };

function listeParMois(visits) {
  const mois = new Map();
  for (const item of visits) {
    const d = new Date(item.date_visite);
    const cle = `${d.getFullYear()}-${d.getMonth()}`;
    if (!mois.has(cle)) {
      const texte = d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
      mois.set(cle, { titre: texte.charAt(0).toUpperCase() + texte.slice(1), items: [] });
    }
    mois.get(cle).items.push(item);
  }
  return [...mois.values()].flatMap(({ titre, items }) => [el("h2", { class: "m-mois" }, titre), el("div", { class: "m-liste" }, items.map(ligne))]);
}

async function rendreJournal(conteneur) {
  const resume = el("p", { class: "m-intro", role: "status" });
  const liste = el("div", {});
  const actifs = () => Object.values(filtres).some(Boolean);
  const charger = async () => {
    const params = new URLSearchParams({ limit: "200" });
    for (const [cle, valeur] of Object.entries(filtres)) if (valeur) params.set(cle, valeur.trim());
    const { total, visits } = await requete(`/visites/historique?${params}`);
    const unite = filtres.type_evenement === "recolte" ? "recolte(s)" : filtres.type_evenement === "visite" ? "visite(s)" : "evenement(s)";
    const suite = total > visits.length ? ` · ${visits.length} plus recents affiches.` : ".";
    resume.textContent = !visits.length && !actifs() ? "Aucune visite ni recolte pour le moment."
      : `Total ${total} ${unite}${actifs() ? " correspondant aux filtres" : ""}${suite}`;
    liste.replaceChildren(...listeParMois(visits));
    bouton.textContent = actifs() ? "Filtrer (actifs)" : "Filtrer";
  };
  const ouvrirFiltres = () => {
    const recherche = el("input", { id: "m-filtre-recherche", type: "search", value: filtres.search, placeholder: "Identifiant de ruche" });
    const type = select("m-filtre-type", [["", "Tous"], ["visite", "Visites"], ["recolte", "Recoltes"]], filtres.type_evenement);
    const statut = select("m-filtre-statut", [["", "Tous"], ["valide", "Completes"], ["brouillon", "Brouillons"]], filtres.statut_validation);
    const source = select("m-filtre-source", [["", "Toutes"], ["manuelle", "Manuelles"], ["ia_vocale", "IA"]], filtres.source_saisie);
    const debut = el("input", { id: "m-filtre-debut", type: "date", value: filtres.start_date });
    const fin = el("input", { id: "m-filtre-fin", type: "date", value: filtres.end_date });
    const appliquer = el("button", { type: "submit", class: "m-bouton m-pleine" }, "Appliquer");
    const effacer = el("button", { type: "button", class: "m-lien" }, "Effacer les filtres");
    const form = el("form", { class: "m-formulaire", novalidate: true }, champ("Recherche", recherche), champ("Type", type),
      champ("Statut", statut), champ("Saisie", source), champ("Du", debut), champ("Au", fin), appliquer, effacer);
    const panneau = ouvrirPanneau({ titre: "Filtrer le journal", contenu: form });
    const appliqueEtFerme = async (valeurs) => {
      filtres = valeurs;
      panneau.fermer();
      try { await charger(); } catch (erreur) { notice(`Journal indisponible : ${erreur.message}`, "erreur"); }
    };
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      void appliqueEtFerme({ search: recherche.value, type_evenement: type.value, statut_validation: statut.value,
        source_saisie: source.value, start_date: debut.value, end_date: fin.value });
    });
    effacer.addEventListener("click", () => { void appliqueEtFerme({ ...VIDES }); });
  };
  const bouton = el("button", { type: "button", class: "m-bouton m-pleine", onclick: ouvrirFiltres }, "Filtrer");
  conteneur.append(grandTitre("Journal"),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("recolte") }, "+ Recolte"),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("lots-miel") }, "Lots de miel"), bouton, resume, liste);
  await charger();
}

// Choix facultatif du lot de miel d'une recolte.
const selectLot = (lots, valeur) => select("m-recolte-lot", [["", "Aucun lot"], ...lots.map((l) => [l.id, libelleLot(l)])], valeur);

async function rendreModifierRecolte(conteneur, { recolteId }) {
  const recolte = await requete(`/recoltes/${recolteId}`);
  const [ruche, lots] = await Promise.all([requete(`/ruches/${recolte.ruche_id}`), requete("/lots-miel")]);
  const lot = selectLot(lots, recolte.lot_id);
  const poids = el("input", { id: "m-recolte-poids", type: "number", min: "0", step: "0.01", inputmode: "decimal", value: String(Number(recolte.poids_miel_kg)) });
  const indice = el("p", { class: "m-hint", role: "alert" });
  const bouton = el("button", { type: "submit", class: "m-bouton" }, "Enregistrer");
  const supprimer = el("button", { type: "button", class: "m-bouton m-bouton-alerte" }, "Supprimer la recolte");
  const form = el("form", { class: "m-formulaire", novalidate: true },
    el("p", { class: "m-intro" }, `Ruche ${ruche.identifiant_personnalise} · ${new Date(recolte.date_recolte).toLocaleDateString("fr-FR")}`),
    champ("Poids de miel (kg)", poids), champ("Lot", lot), bouton, indice, el("div", { class: "m-danger" }, supprimer));
  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    const valeur = Number(poids.value);
    if (poids.value === "" || !Number.isFinite(valeur) || valeur < 0) { indice.textContent = "Enregistrement impossible : renseignez un poids de miel en kg."; return; }
    bouton.disabled = true;
    try {
      await requete(`/recoltes/${recolteId}`, { method: "PUT", body: { ruche_id: recolte.ruche_id, visite_ruche_id: recolte.visite_ruche_id, poids_miel_kg: valeur, lot_id: lot.value || null } });
      notice("Recolte modifiee.");
      retour();
    } catch (erreur) {
      indice.textContent = `Enregistrement impossible : ${erreur.message}`;
      bouton.disabled = false;
    }
  });
  supprimer.addEventListener("click", async () => {
    if (!await confirmer({ titre: "Supprimer la recolte", texte: `Supprimer la recolte de ${kg(recolte.poids_miel_kg)} de la ruche ${ruche.identifiant_personnalise} ?`, libelle: "Supprimer definitivement", danger: true })) return;
    try {
      await requete(`/recoltes/${recolteId}`, { method: "DELETE" });
      notice("Recolte supprimee.");
      retour();
    } catch (erreur) {
      indice.textContent = `Suppression impossible : ${erreur.message}`;
    }
  });
  conteneur.append(boutonRetour(), grandTitre("Modifier la recolte"), form);
}

async function rendreRecolte(conteneur) {
  const [ruchers, toutes, lots] = await Promise.all([requete("/ruchers"), requete("/ruches"), requete("/lots-miel")]);
  const lot = selectLot(lots);
  const ruches = toutes.filter((r) => !r.is_at_atelier);
  const rucher = el("select", { id: "m-recolte-rucher" }, el("option", { value: "" }, "Tous les ruchers"),
    ruchers.map((r) => el("option", { value: r.id }, r.nom)));
  const ruche = el("select", { id: "m-recolte-ruche" });
  const poids = el("input", { id: "m-recolte-poids", type: "number", min: "0", step: "0.01", inputmode: "decimal" });
  const choisies = () => ruches.filter((r) => (!rucher.value || r.rucher_id === rucher.value));
  const remplir = () => ruche.replaceChildren(el("option", { value: "" }, "Toutes les ruches du rucher"),
    ...choisies().map((r) => el("option", { value: r.id }, r.identifiant_personnalise)));
  rucher.addEventListener("change", remplir);
  remplir();

  const indice = el("p", { class: "m-hint", role: "alert" });
  const bouton = el("button", { type: "submit", class: "m-bouton" }, "Enregistrer la recolte");
  const form = el("form", { class: "m-formulaire", novalidate: true },
    el("label", { class: "m-champ" }, el("span", {}, "Rucher"), rucher),
    el("label", { class: "m-champ" }, el("span", {}, "Ruche"), ruche),
    el("label", { class: "m-champ" }, el("span", {}, "Poids de miel (kg)"), poids), champ("Lot", lot), bouton, indice);
  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    bouton.disabled = true;
    try {
      const total = Number(poids.value);
      if (poids.value === "" || !Number.isFinite(total) || total < 0) throw new Error("renseignez un poids de miel en kg.");
      const cibles = choisies().filter((r) => !ruche.value || r.id === ruche.value);
      if (!cibles.length) throw new Error("choisissez au moins un rucher ou une ruche.");
      const part = total / cibles.length;
      // Repartition a parts egales : elle masque les ruches faibles dans les statistiques, comme sur le web.
      if (cibles.length > 1 && !window.confirm(`${kg(total)} seront repartis a parts egales sur ${cibles.length} ruches, soit ${kg(part)} par ruche. Les statistiques ne distingueront plus les bonnes et les faibles productrices. Confirmer ?`)) {
        bouton.disabled = false;
        return;
      }
      await Promise.all(cibles.map((r) => requete("/recoltes", { method: "POST", body: { ruche_id: r.id, visite_ruche_id: null, poids_miel_kg: part, lot_id: lot.value || null } })));
      retour();
    } catch (erreur) {
      indice.textContent = `Enregistrement impossible : ${erreur.message}`;
      bouton.disabled = false;
    }
  });
  conteneur.append(boutonRetour(), grandTitre("Nouvelle recolte"), form);
}

enregistrerEcran("journal", { onglet: true, rendre: rendreJournal });
enregistrerEcran("recolte", { rendre: rendreRecolte });
enregistrerEcran("modifier-recolte", { maitres: ["journal"], rendre: rendreModifierRecolte });
