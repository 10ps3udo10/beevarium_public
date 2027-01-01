// Ecrans Journal (visites et recoltes par mois) et saisie d'une recolte.
import { requete } from "../noyau/http.js";
import { enregistrerEcran, pousser, retour } from "./routeur.js";
import { boutonRetour, el, grandTitre, notice, ouvrirPanneau } from "./ui.js";
import { classeNiveau } from "./couleurs.js";
import { pastilleTag } from "./tags-couleurs.js";
import { champ, confirmer, select } from "./formulaires.js";
import { libelleLot } from "./lots-miel.js";
import { formatDate, formatNombre, comparer, langue, t } from "../noyau/i18n.js";

// Francais inchange (point decimal historique) ; en anglais, separateurs de milliers de la locale.
const kg = (poids) => `${langue() === "fr" ? Number(Number(poids).toFixed(2)) : formatNombre(poids, { maximumFractionDigits: 2 })} kg`;

function ligne(item) {
  const recolte = item.type_evenement === "recolte";
  const jour = formatDate(item.date_visite, { day: "numeric", month: "short" });
  return el("button", {
    type: "button", "data-sel": item.id, class: "m-journal-ligne", onclick: () => (recolte ? pousser("modifier-recolte", { recolteId: item.id }) : pousser("corriger-visite", { visiteId: item.id })),
  }, el("span", { class: `m-journal-type${recolte ? " m-journal-recolte" : ""}` }, recolte ? t("Recolte") : t("Visite")),
  el("strong", {}, item.ruche_label),
  el("span", { class: "m-journal-detail" }, [item.rucher_label, recolte ? kg(item.poids_miel_kg) : item.statut_validation === "brouillon" ? t("Brouillon") : null].filter(Boolean).join(" · "),
    !recolte && item.note_ruche != null && el("b", { class: `m-journal-note${classeNiveau("note_ruche", item.note_ruche)}` }, t("Note {n}/5", { n: item.note_ruche }))),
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
      const texte = formatDate(d, { month: "long", year: "numeric" });
      mois.set(cle, { titre: texte.charAt(0).toUpperCase() + texte.slice(1), items: [] });
    }
    mois.get(cle).items.push(item);
  }
  return [...mois.values()].flatMap(({ titre, items }) => [el("h2", { class: "m-mois" }, titre), el("div", { class: "m-liste" }, items.map(ligne))]);
}

// Vues du journal : liste (defaut), calendrier mensuel, tableau (grand ecran seulement).
const CLE_VUE = "bee.journalVue";
const GRAND_ECRAN = "(min-width: 768px)";
const grandEcran = () => window.matchMedia(GRAND_ECRAN).matches;
function vueMemorisee() {
  let v = "liste";
  try { v = localStorage.getItem(CLE_VUE) || "liste"; } catch { /* stockage indisponible */ }
  return v === "calendrier" || (v === "tableau" && grandEcran()) ? v : "liste";
}
// Lundi a dimanche, abreges par la locale (« lun. » -> « Lun » en francais, « Mon » en anglais).
const JOURS_SEMAINE = () => Array.from({ length: 7 }, (_, i) => {
  const nom = formatDate(new Date(2024, 0, 1 + i), { weekday: "short" }).replace(".", "");
  return nom.charAt(0).toUpperCase() + nom.slice(1);
});
const deuxChiffres = (n) => String(n).padStart(2, "0");
const cleJour = (d) => `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
const ouvrirEntree = (item) => (item.type_evenement === "recolte" ? pousser("modifier-recolte", { recolteId: item.id }) : pousser("corriger-visite", { visiteId: item.id }));

function calendrier(visits, mois, jourChoisi, { changerMois, choisirJour }) {
  const parJour = new Map();
  for (const item of visits) {
    const cle = cleJour(new Date(item.date_visite));
    if (!parJour.has(cle)) parJour.set(cle, []);
    parJour.get(cle).push(item);
  }
  const titre = formatDate(mois, { month: "long", year: "numeric" });
  const aujourdhui = cleJour(new Date());
  const decalage = (mois.getDay() + 6) % 7;
  const nbJours = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
  const cases = Array.from({ length: decalage }, () => el("span", { class: "m-cal-vide", "aria-hidden": "true" }));
  for (let j = 1; j <= nbJours; j++) {
    const cle = `${mois.getFullYear()}-${deuxChiffres(mois.getMonth() + 1)}-${deuxChiffres(j)}`;
    const items = parJour.get(cle) || [];
    const nbVisites = items.filter((i) => i.type_evenement !== "recolte").length;
    const nbRecoltes = items.length - nbVisites;
    const libelle = `${j} ${titre}${nbVisites ? `, ${t("{n} visite(s)", { n: nbVisites })}` : ""}${nbRecoltes ? `, ${t("{n} recolte(s)", { n: nbRecoltes })}` : ""}`;
    cases.push(el("button", {
      type: "button", class: `m-cal-jour${cle === aujourdhui ? " m-cal-aujourdhui" : ""}${cle === jourChoisi ? " on" : ""}`,
      "data-jour": cle, "aria-label": libelle, "aria-pressed": cle === jourChoisi ? "true" : "false", onclick: () => choisirJour(cle),
    }, el("span", {}, String(j)),
    nbVisites > 0 && el("b", { class: "m-cal-pastille" }, String(nbVisites)),
    nbRecoltes > 0 && el("b", { class: "m-cal-pastille m-cal-recolte" }, String(nbRecoltes))));
  }
  const detail = jourChoisi ? parJour.get(jourChoisi) || [] : null;
  const jourTexte = jourChoisi && formatDate(`${jourChoisi}T12:00:00`, { weekday: "long", day: "numeric", month: "long" });
  return el("div", { class: "m-cal" },
    el("div", { class: "m-cal-nav" },
      el("button", { type: "button", class: "m-rond", "aria-label": t("Mois precedent"), onclick: () => changerMois(-1) }, "‹"),
      el("h2", { class: "m-mois", "aria-live": "polite" }, titre.charAt(0).toUpperCase() + titre.slice(1)),
      el("button", { type: "button", class: "m-rond", "aria-label": t("Mois suivant"), onclick: () => changerMois(1) }, "›")),
    el("div", { class: "m-cal-grille" },
      JOURS_SEMAINE().map((n) => el("span", { class: "m-cal-entete", "aria-hidden": "true" }, n)), cases),
    detail && el("div", { class: "m-cal-detail" }, el("h3", { class: "m-mois" }, jourTexte),
      detail.length ? el("div", { class: "m-liste" }, detail.map(ligne)) : el("p", { class: "m-intro" }, t("Aucune entree ce jour."))));
}

function tableau(visits, tri, changerTri) {
  const tries = [...visits].sort((a, b) => (tri.col === "ruche"
    ? comparer(a.ruche_label, b.ruche_label, { numeric: true })
    : tri.col === "cadres" ? (a.nombre_cadres_couvain ?? -1) - (b.nombre_cadres_couvain ?? -1)
      : new Date(a.date_visite) - new Date(b.date_visite)) * tri.sens);
  const entete = (col, texte) => el("th", { scope: "col", "aria-sort": tri.col === col ? (tri.sens > 0 ? "ascending" : "descending") : "none" },
    el("button", { type: "button", class: "m-tab-tri", "data-tri": col, onclick: () => changerTri(col) }, texte, tri.col === col ? (tri.sens > 0 ? " ▲" : " ▼") : ""));
  const simple = (texte) => el("th", { scope: "col" }, texte);
  return el("div", { class: "m-tab-conteneur" }, el("table", { class: "m-tab" },
    el("caption", { class: "m-sr" }, t("Visites et recoltes")),
    el("thead", {}, el("tr", {}, entete("date", t("Date")), simple(t("Rucher")), entete("ruche", t("Ruche")), simple(t("Type")), simple(t("Note")),
      entete("cadres", t("Cadres de couvain")), simple(t("Reine vue")), simple(t("Tags")), simple(t("Observation")))),
    el("tbody", {}, tries.map((item) => {
      const recolte = item.type_evenement === "recolte";
      const brouillon = !recolte && item.statut_validation === "brouillon";
      return el("tr", { class: "m-tab-ligne", tabindex: "0", "data-sel": item.id, onclick: () => ouvrirEntree(item),
        onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvrirEntree(item); } } },
      el("th", { scope: "row", class: "m-tab-nowrap" }, formatDate(item.date_visite)),
      el("td", {}, item.rucher_label), el("td", {}, item.ruche_label),
      el("td", {}, el("span", { class: `m-journal-type${recolte ? " m-journal-recolte" : ""}` }, recolte ? t("Recolte") : brouillon ? t("Brouillon") : t("Visite"))),
      el("td", { class: "m-tab-nowrap" }, recolte ? kg(item.poids_miel_kg) : item.note_ruche != null && el("b", { class: `m-journal-note${classeNiveau("note_ruche", item.note_ruche)}` }, `${item.note_ruche}/5`)),
      el("td", { "data-col": "cadres" }, recolte || item.nombre_cadres_couvain == null ? "" : String(item.nombre_cadres_couvain)),
      el("td", { "data-col": "reine" }, !recolte && item.reine_vue != null && el("b", { class: `m-journal-note${classeNiveau("reine_vue", item.reine_vue)}` }, item.reine_vue ? t("Vue") : t("Non vue"))),
      el("td", { "data-col": "tags" }, el("div", { class: "m-tab-tags" }, [...(item.tags_ajoutes || []).map((tag) => pastilleTag(tag, "m-tag-mini")),
        ...(item.tags_retires || []).map((tag) => el("span", { class: "m-tag-retire" }, pastilleTag(tag, "m-tag-mini"), el("span", { class: "m-sr" }, ` (${t("retire")})`)))])),
      el("td", {}, recolte ? "" : item.note_texte || ""));
    }))));
}

async function rendreJournal(conteneur) {
  const resume = el("p", { class: "m-intro", role: "status" });
  const liste = el("div", {});
  const actifs = () => Object.values(filtres).some(Boolean);
  let vue = vueMemorisee();
  let mois = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let jourChoisi = cleJour(new Date());
  let tri = { col: "date", sens: -1 };
  let visits = [];
  const peindre = () => {
    conteneur.classList.toggle("m-page-journal-tableau", vue === "tableau");
    if (vue === "calendrier") {
      liste.replaceChildren(calendrier(visits, mois, jourChoisi, {
        changerMois: (delta) => { mois = new Date(mois.getFullYear(), mois.getMonth() + delta, 1); jourChoisi = ""; void recharger(); },
        choisirJour: (cle) => { jourChoisi = cle; peindre(); },
      }));
    } else if (vue === "tableau") {
      liste.replaceChildren(tableau(visits, tri, (col) => { tri = { col, sens: tri.col === col ? -tri.sens : col === "date" ? -1 : 1 }; peindre(); }));
    } else liste.replaceChildren(...listeParMois(visits));
    for (const b of segments.children) {
      const actif = b.dataset.vue === vue;
      b.classList.toggle("on", actif);
      b.setAttribute("aria-pressed", String(actif));
    }
  };
  const charger = async () => {
    const params = new URLSearchParams({ limit: "200" });
    for (const [cle, valeur] of Object.entries(filtres)) if (valeur) params.set(cle, valeur.trim());
    if (vue === "calendrier") {
      // Periode du mois affiche, bornee par les dates des filtres actifs.
      const debut = cleJour(mois);
      const fin = cleJour(new Date(mois.getFullYear(), mois.getMonth() + 1, 0));
      params.set("start_date", filtres.start_date && filtres.start_date > debut ? filtres.start_date : debut);
      params.set("end_date", filtres.end_date && filtres.end_date < fin ? filtres.end_date : fin);
    }
    const reponse = await requete(`/visites/historique?${params}`);
    const total = reponse.total;
    visits = reponse.visits;
    const unite = filtres.type_evenement === "recolte" ? t("recolte(s)") : filtres.type_evenement === "visite" ? t("visite(s)") : t("evenement(s)");
    const suite = total > visits.length ? ` · ${t("{n} plus recents affiches.", { n: visits.length })}` : ".";
    resume.textContent = !visits.length && !actifs() && vue !== "calendrier" ? t("Aucune visite ni recolte pour le moment.")
      : [t("Total {total} {unite}", { total, unite }), actifs() && t("correspondant aux filtres"), vue === "calendrier" && t("ce mois")].filter(Boolean).join(" ") + suite;
    peindre();
    bouton.textContent = actifs() ? t("Filtrer (actifs)") : t("Filtrer");
  };
  const recharger = async () => {
    try { await charger(); } catch (erreur) { notice(t("Journal indisponible : {message}", { message: erreur.message }), "erreur"); }
  };
  const choisirVue = (v) => {
    if (v === vue) return;
    vue = v;
    try { localStorage.setItem(CLE_VUE, v); } catch { /* stockage indisponible : choix non garde */ }
    void recharger();
  };
  const segments = el("div", { class: "m-segments m-journal-vues", role: "group", "aria-label": t("Affichage du journal") },
    [["liste", t("Liste")], ["calendrier", t("Calendrier")], ["tableau", t("Tableau")]].map(([v, texte]) => el("button", {
      type: "button", class: `m-segment${v === "tableau" ? " m-vue-tableau" : ""}`, "data-vue": v, "aria-pressed": "false", onclick: () => choisirVue(v),
    }, texte)));
  // Sur telephone le tableau n'existe pas : retour a la liste si l'ecran retrecit.
  // L'ecouteur se retire de lui-meme une fois l'ecran quitte (pas d'accumulation a chaque ouverture).
  const mq = window.matchMedia(GRAND_ECRAN);
  const surRedimension = () => {
    if (!conteneur.isConnected) { mq.removeEventListener("change", surRedimension); return; }
    if (vue === "tableau" && !grandEcran()) choisirVue("liste");
  };
  mq.addEventListener("change", surRedimension);
  const ouvrirFiltres = () => {
    const recherche = el("input", { id: "m-filtre-recherche", type: "search", value: filtres.search, placeholder: t("Identifiant de ruche") });
    const type = select("m-filtre-type", [["", t("Tous")], ["visite", t("Visites")], ["recolte", t("Recoltes")]], filtres.type_evenement);
    const statut = select("m-filtre-statut", [["", t("Tous")], ["valide", t("Completes")], ["brouillon", t("Brouillons")]], filtres.statut_validation);
    const source = select("m-filtre-source", [["", t("Toutes")], ["manuelle", t("Manuelles")], ["ia_vocale", t("IA")]], filtres.source_saisie);
    const debut = el("input", { id: "m-filtre-debut", type: "date", value: filtres.start_date });
    const fin = el("input", { id: "m-filtre-fin", type: "date", value: filtres.end_date });
    const appliquer = el("button", { type: "submit", class: "m-bouton m-pleine" }, t("Appliquer"));
    const effacer = el("button", { type: "button", class: "m-lien" }, t("Effacer les filtres"));
    const form = el("form", { class: "m-formulaire", novalidate: true }, champ(t("Recherche"), recherche), champ(t("Type"), type),
      champ(t("Statut"), statut), champ(t("Saisie"), source), champ(t("Du"), debut), champ(t("Au"), fin), appliquer, effacer);
    const panneau = ouvrirPanneau({ titre: t("Filtrer le journal"), contenu: form });
    const appliqueEtFerme = async (valeurs) => {
      filtres = valeurs;
      panneau.fermer();
      try { await charger(); } catch (erreur) { notice(t("Journal indisponible : {message}", { message: erreur.message }), "erreur"); }
    };
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      void appliqueEtFerme({ search: recherche.value, type_evenement: type.value, statut_validation: statut.value,
        source_saisie: source.value, start_date: debut.value, end_date: fin.value });
    });
    effacer.addEventListener("click", () => { void appliqueEtFerme({ ...VIDES }); });
  };
  const bouton = el("button", { type: "button", class: "m-bouton m-pleine", onclick: ouvrirFiltres }, t("Filtrer"));
  conteneur.append(grandTitre(t("Journal")),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("recolte") }, t("+ Recolte")),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("lots-miel") }, t("Lots de miel")), bouton, segments, resume, liste);
  await charger();
}

// Choix facultatif du lot de miel d'une recolte.
const selectLot = (lots, valeur) => select("m-recolte-lot", [["", t("Aucun lot")], ...lots.map((l) => [l.id, libelleLot(l)])], valeur);

async function rendreModifierRecolte(conteneur, { recolteId }) {
  const recolte = await requete(`/recoltes/${recolteId}`);
  const [ruche, lots] = await Promise.all([requete(`/ruches/${recolte.ruche_id}`), requete("/lots-miel")]);
  const lot = selectLot(lots, recolte.lot_id);
  const poids = el("input", { id: "m-recolte-poids", type: "number", min: "0", step: "0.01", inputmode: "decimal", value: String(Number(recolte.poids_miel_kg)) });
  const indice = el("p", { class: "m-hint", role: "alert" });
  const bouton = el("button", { type: "submit", class: "m-bouton" }, t("Enregistrer"));
  const supprimer = el("button", { type: "button", class: "m-bouton m-bouton-alerte" }, t("Supprimer la recolte"));
  const form = el("form", { class: "m-formulaire", novalidate: true },
    el("p", { class: "m-intro" }, `${t("Ruche")} ${ruche.identifiant_personnalise} · ${formatDate(recolte.date_recolte)}`),
    champ(t("Poids de miel (kg)"), poids), champ(t("Lot"), lot), bouton, indice, el("div", { class: "m-danger" }, supprimer));
  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    const valeur = Number(poids.value);
    if (poids.value === "" || !Number.isFinite(valeur) || valeur < 0) { indice.textContent = t("Enregistrement impossible : renseignez un poids de miel en kg."); return; }
    bouton.disabled = true;
    try {
      await requete(`/recoltes/${recolteId}`, { method: "PUT", body: { ruche_id: recolte.ruche_id, visite_ruche_id: recolte.visite_ruche_id, poids_miel_kg: valeur, lot_id: lot.value || null } });
      notice(t("Recolte modifiee."));
      retour();
    } catch (erreur) {
      indice.textContent = t("Enregistrement impossible : {message}", { message: erreur.message });
      bouton.disabled = false;
    }
  });
  supprimer.addEventListener("click", async () => {
    if (!await confirmer({ titre: t("Supprimer la recolte"), texte: t("Supprimer la recolte de {poids} de la ruche {id} ?", { poids: kg(recolte.poids_miel_kg), id: ruche.identifiant_personnalise }), libelle: t("Supprimer definitivement"), danger: true })) return;
    try {
      await requete(`/recoltes/${recolteId}`, { method: "DELETE" });
      notice(t("Recolte supprimee."));
      retour();
    } catch (erreur) {
      indice.textContent = t("Suppression impossible : {message}", { message: erreur.message });
    }
  });
  conteneur.append(boutonRetour(), grandTitre(t("Modifier la recolte")), form);
}

async function rendreRecolte(conteneur) {
  const [ruchers, toutes, lots] = await Promise.all([requete("/ruchers"), requete("/ruches"), requete("/lots-miel")]);
  const lot = selectLot(lots);
  const ruches = toutes.filter((r) => !r.is_at_atelier);
  const rucher = el("select", { id: "m-recolte-rucher" }, el("option", { value: "" }, t("Tous les ruchers")),
    ruchers.map((r) => el("option", { value: r.id }, r.nom)));
  const ruche = el("select", { id: "m-recolte-ruche" });
  const poids = el("input", { id: "m-recolte-poids", type: "number", min: "0", step: "0.01", inputmode: "decimal" });
  const choisies = () => ruches.filter((r) => (!rucher.value || r.rucher_id === rucher.value));
  const remplir = () => ruche.replaceChildren(el("option", { value: "" }, t("Toutes les ruches du rucher")),
    ...choisies().map((r) => el("option", { value: r.id }, r.identifiant_personnalise)));
  rucher.addEventListener("change", remplir);
  remplir();

  const indice = el("p", { class: "m-hint", role: "alert" });
  const bouton = el("button", { type: "submit", class: "m-bouton" }, t("Enregistrer la recolte"));
  const form = el("form", { class: "m-formulaire", novalidate: true },
    el("label", { class: "m-champ" }, el("span", {}, t("Rucher")), rucher),
    el("label", { class: "m-champ" }, el("span", {}, t("Ruche")), ruche),
    el("label", { class: "m-champ" }, el("span", {}, t("Poids de miel (kg)")), poids), champ(t("Lot"), lot), bouton, indice);
  form.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    indice.textContent = "";
    bouton.disabled = true;
    try {
      const total = Number(poids.value);
      if (poids.value === "" || !Number.isFinite(total) || total < 0) throw new Error(t("renseignez un poids de miel en kg."));
      const cibles = choisies().filter((r) => !ruche.value || r.id === ruche.value);
      if (!cibles.length) throw new Error(t("choisissez au moins un rucher ou une ruche."));
      const part = total / cibles.length;
      // Repartition a parts egales : elle masque les ruches faibles dans les statistiques, comme sur le web.
      if (cibles.length > 1 && !window.confirm(t("{total} seront repartis a parts egales sur {n} ruches, soit {part} par ruche. Les statistiques ne distingueront plus les bonnes et les faibles productrices. Confirmer ?", { total: kg(total), n: cibles.length, part: kg(part) }))) {
        bouton.disabled = false;
        return;
      }
      await Promise.all(cibles.map((r) => requete("/recoltes", { method: "POST", body: { ruche_id: r.id, visite_ruche_id: null, poids_miel_kg: part, lot_id: lot.value || null } })));
      retour();
    } catch (erreur) {
      indice.textContent = t("Enregistrement impossible : {message}", { message: erreur.message });
      bouton.disabled = false;
    }
  });
  conteneur.append(boutonRetour(), grandTitre(t("Nouvelle recolte")), form);
}

enregistrerEcran("journal", { onglet: true, rendre: rendreJournal });
enregistrerEcran("recolte", { rendre: rendreRecolte });
enregistrerEcran("modifier-recolte", { maitres: ["journal"], rendre: rendreModifierRecolte });
