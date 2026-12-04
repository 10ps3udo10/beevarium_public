// Ecran Accueil : indicateurs, ruches a surveiller, ruchers et saison.
import { requete } from "../noyau/http.js";
import { enregistrerEcran, ouvrirDansOnglet, pousser } from "./routeur.js";
import { afficherFileBloquee, ZONE_FILE_BLOQUEE } from "./file-bloquee.js";
import { ouvrirChoixVisite } from "./tournee.js";
import { el, grandTitre, infobulle, ouvrirPanneau } from "./ui.js";

const MAX_SURVEILLER = 5;

// Textes d'aide : ils decrivent le calcul serveur (statistiques.py, surveillance.py).
export const AIDE_COLONIES = "Nombre de ruches placees en rucher. Les ruches a l'atelier et les ruches archivees ne comptent pas.";
export const AIDE_SURVEILLER = "Ruche en rucher (colonie morte exclue) qui a au moins un motif : reine de 2 ans ou plus, derniere note de 2/5 ou moins, pas de ponte ou reine non vue a la derniere visite, couvain sous 30 % des cadres (avril a septembre), pas de visite depuis plus de 21 jours (avril a septembre) ou 60 jours (hors saison), tag orpheline.";
export const AIDE_MIEL = "Poids de miel des recoltes enregistrees depuis le 1er janvier de l'annee en cours.";

function dateLongue() {
  const texte = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

// Navigation transverse : l'onglet Ruchers est surligne et le retour ramene a sa liste.
// `panneau` (ou son conteneur) est ferme avant d'ouvrir l'ecran.
const ouvrirRucher = (rucherId, panneau = null) => { panneau?.fermer(); return ouvrirDansOnglet("ruchers", "rucher", { rucherId }); };
const ouvrirRuche = (rucheId, panneau = null) => { panneau?.fermer(); return ouvrirDansOnglet("ruchers", "fiche-ruche", { rucheId }); };

function kpi(valeur, libelle, aide, onclick, alerte = false) {
  return el("div", { class: "m-kpi-cadre" },
    el("button", { type: "button", class: `m-kpi${alerte ? " m-kpi-alerte" : ""}`, onclick },
      el("strong", {}, String(valeur)), el("span", {}, libelle)),
    infobulle(aide));
}

function carteSurveiller(item, panneau = null) {
  return el("button", {
    type: "button", class: "m-surveiller", onclick: () => ouvrirRuche(item.ruche_id, panneau),
  }, el("strong", {}, item.identifiant_personnalise),
  el("span", { class: "m-surveiller-lieu" }, item.rucher_nom || "Atelier"),
  el("span", { class: "m-surveiller-motif" }, (item.motifs || []).join(" · ")));
}

function carteRucher(rucher, nbRuches) {
  return el("button", {
    type: "button", class: "m-rucher-carte", onclick: () => ouvrirRucher(rucher.id),
  }, el("strong", {}, rucher.nom), el("span", {}, `${nbRuches} ruche${nbRuches > 1 ? "s" : ""}`));
}

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

function ouvrirSurveiller(aSurveiller) {
  const liste = el("div", { class: "m-liste" });
  const panneau = ouvrirPanneau({
    titre: "A surveiller",
    contenu: el("div", {}, el("p", { class: "m-hint-doux" }, AIDE_SURVEILLER),
      aSurveiller.length ? liste : el("p", { class: "m-hint-doux" }, "Aucune ruche a surveiller.")),
  });
  liste.append(...aSurveiller.map((item) => carteSurveiller(item, panneau)));
}

function ouvrirColonies(cheptel, ruchers, ruches) {
  const comptes = {};
  for (const ruche of ruches) if (ruche.rucher_id && !ruche.is_at_atelier) comptes[ruche.rucher_id] = (comptes[ruche.rucher_id] || 0) + 1;
  const liste = el("div", { class: "m-liste" });
  const panneau = ouvrirPanneau({
    titre: "Colonies",
    contenu: el("div", {}, el("p", { class: "m-hint-doux" }, AIDE_COLONIES),
      el("p", { class: "m-panneau-total" }, `Total : ${pluriel(cheptel.ruches_suivies, "colonie")}`),
      liste,
      el("p", { class: "m-hint-doux" }, `A l'atelier : ${pluriel(cheptel.ruches_atelier ?? 0, "ruche")}`)),
  });
  liste.append(...ruchers.filter((r) => comptes[r.id]).map((r) => el("button", {
    type: "button", class: "m-ruche-ligne", onclick: () => ouvrirRucher(r.id, panneau),
  }, el("strong", {}, r.nom), el("span", {}, pluriel(comptes[r.id], "colonie")))));
}

async function ouvrirMiel(tableau) {
  const liste = el("div", { class: "m-liste" });
  const total = `${Number(tableau.miel_total_kg || 0).toFixed(1)} kg`;
  const panneau = ouvrirPanneau({
    titre: "Miel de l'annee",
    contenu: el("div", {}, el("p", { class: "m-hint-doux" }, AIDE_MIEL),
      el("p", { class: "m-panneau-total" }, `Total : ${total}`), liste,
      el("button", { type: "button", class: "m-lien", onclick: () => { panneau.fermer(); pousser("statistiques"); } }, "Voir les statistiques")),
  });
  try {
    const lignes = await requete(`/recoltes/stats/par-rucher?year=${new Date().getFullYear()}`);
    liste.append(...(lignes.length
      ? lignes.map((l) => el("button", { type: "button", class: "m-ruche-ligne", onclick: () => ouvrirRucher(l.rucher_id, panneau) },
        el("strong", {}, l.nom_rucher), el("span", {}, `${Number(l.poids_total_kg).toFixed(1)} kg · ${pluriel(l.total_recoltes, "recolte")}`)))
      : [el("p", { class: "m-hint-doux" }, "Aucune recolte cette annee.")]));
  } catch {
    liste.append(el("p", { class: "m-hint", role: "alert" }, "Detail par rucher indisponible."));
  }
}

async function rendreAccueil(conteneur) {
  const [cheptel, tableau, ruchers, ruches] = await Promise.all([
    requete("/statistiques/cheptel"),
    requete("/statistiques/tableau-de-bord"),
    requete("/ruchers"),
    requete("/ruches"),
  ]);
  conteneur.classList.add("m-page-large");
  conteneur.append(grandTitre("Aujourd'hui"), el("p", { class: "m-intro" }, dateLongue()));
  const zoneFile = el("div", { id: ZONE_FILE_BLOQUEE });
  conteneur.append(zoneFile);
  void afficherFileBloquee(zoneFile);

  if (!ruchers.length) {
    conteneur.append(el("button", {
      type: "button", class: "m-carte m-invitation", onclick: () => pousser("creer-rucher"),
    }, el("strong", {}, "Creez votre premier rucher"),
    el("span", {}, "Ajoutez vos ruches pour suivre visites et recoltes.")));
    return;
  }

  // Guidage : des ruchers mais aucune visite -> prochaine etape (meme action que le bouton « + »).
  if (tableau.visites_count === 0) {
    conteneur.append(el("button", { type: "button", class: "m-carte m-invitation m-guidage", onclick: ouvrirChoixVisite },
      el("strong", {}, "Prochaine etape : visitez une ruche"),
      el("span", {}, "Choisissez un rucher puis une ruche pour noter votre premiere visite.")));
  }

  const aSurveiller = cheptel.ruches_a_surveiller || [];
  conteneur.append(el("div", { class: "m-carrousel m-kpis" },
    kpi(cheptel.ruches_suivies, "Colonies", AIDE_COLONIES, () => ouvrirColonies(cheptel, ruchers, ruches)),
    kpi(aSurveiller.length, "A surveiller", AIDE_SURVEILLER, () => ouvrirSurveiller(aSurveiller), aSurveiller.length > 0),
    kpi(`${Number(tableau.miel_total_kg || 0).toFixed(1)} kg`, "Miel de l'annee", AIDE_MIEL, () => { void ouvrirMiel(tableau); })));

  if (aSurveiller.length) {
    conteneur.append(el("div", { class: "m-section-tete" },
      el("h2", {}, "A surveiller"),
      el("button", { type: "button", class: "m-lien", onclick: () => ouvrirSurveiller(aSurveiller) }, "Tout voir")),
    el("div", { class: "m-liste m-surveiller-liste" }, aSurveiller.slice(0, MAX_SURVEILLER).map((i) => carteSurveiller(i))));
  }

  const comptes = {};
  for (const ruche of ruches) if (ruche.rucher_id) comptes[ruche.rucher_id] = (comptes[ruche.rucher_id] || 0) + 1;
  conteneur.append(el("div", { class: "m-section-tete" }, el("h2", {}, "Mes ruchers")),
    el("div", { class: "m-carrousel" }, ruchers.map((r) => carteRucher(r, comptes[r.id] || 0))));

  conteneur.append(el("div", { class: "m-carte m-saison" },
    el("h2", {}, "Saison"),
    el("p", {}, `${tableau.visites_count} visite${tableau.visites_count > 1 ? "s" : ""} · ${tableau.recoltes_count} recolte${tableau.recoltes_count > 1 ? "s" : ""}`),
    el("p", {}, `${cheptel.ruches_visitees_annee ?? 0}/${cheptel.ruches_suivies} ruches visitees`),
    el("button", { type: "button", class: "m-lien", onclick: () => pousser("statistiques") }, "Voir les statistiques")));
}

enregistrerEcran("accueil", { onglet: true, rendre: rendreAccueil });
