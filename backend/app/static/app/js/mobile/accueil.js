// Ecran Accueil : indicateurs, ruches a surveiller, ruchers et saison.
import { requete } from "../noyau/http.js";
import { allerOnglet, enregistrerEcran, ouvrirDansOnglet, pousser } from "./routeur.js";
import { afficherFileBloquee, ZONE_FILE_BLOQUEE } from "./file-bloquee.js";
import { ouvrirChoixVisite } from "./tournee.js";
import { el, grandTitre, infobulle, ouvrirPanneau } from "./ui.js";
import { formatDate, langue, t } from "../noyau/i18n.js";
import { carteDeclaration, chargerPreferences } from "./notifications.js";
import { motifSurveillance } from "./ruchers.js";
import { ouvrirRetour } from "./aide-admin.js";
import { chargerSuivi, contenuSuivi, unirSurveillance } from "./suivi.js";

const MAX_SURVEILLER = 5;

// Textes d'aide : ils decrivent le calcul serveur (statistiques.py, surveillance.py).
export const AIDE_COLONIES = () => t("Nombre de ruches placees en rucher. Les ruches a l'atelier et les ruches archivees ne comptent pas.");
export const AIDE_SURVEILLER = () => t("Ruche en rucher (colonie morte exclue) qui a au moins un motif : reine de 2 ans ou plus, derniere note de 2/5 ou moins, pas de ponte ou reine non vue a la derniere visite, couvain sous 30 % des cadres (avril a septembre), pas de visite depuis plus de 21 jours (avril a septembre) ou 60 jours (hors saison) par defaut (reglables), tag orpheline, controle des cellules royales 7 jours apres une visite qui en signale. La liste reprend aussi les ruches avec des points notes ou, en Premium, des suggestions apres une visite de moins de 30 jours.");
export const AIDE_MIEL = () => t("Poids de miel des recoltes enregistrees depuis le 1er janvier de l'annee en cours.");

function dateLongue() {
  const texte = formatDate(new Date(), { weekday: "long", day: "numeric", month: "long" });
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
  el("span", { class: "m-surveiller-lieu" }, item.rucher_nom || t("Atelier")),
  item.motifs?.length > 0 && el("span", { class: "m-surveiller-motif" }, item.motifs.map(motifSurveillance).join(" · ")),
  contenuSuivi(item));
}

function carteRucher(rucher, nbRuches) {
  return el("button", {
    type: "button", class: "m-rucher-carte", onclick: () => ouvrirRucher(rucher.id),
  }, el("strong", {}, rucher.nom), el("span", {}, nombre(nbRuches, "ruche", "ruches")));
}

// Bouton de l'Accueil pendant la beta seulement ; sans reponse du serveur, pas de bouton.
async function ajouterBoutonRetour(zone) {
  // Hors ligne, un retour ne peut pas partir : ni requete ni bouton.
  if (!navigator.onLine) return;
  const inscription = await requete("/auth/inscription").catch(() => null);
  if (inscription?.beta) {
    zone.append(el("button", { type: "button", class: "m-bouton m-bouton-second m-pleine", onclick: ouvrirRetour }, t("Envoyer un retour")));
  }
}

// Pluriel francais a partir de 2, anglais des que n != 1 ; les deux formes sont des cles de traduction.
const nombre = (n, un, plusieurs) => `${n} ${t((langue() === "fr" ? n > 1 : n !== 1) ? plusieurs : un)}`;

function ouvrirSurveiller(aSurveiller) {
  const liste = el("div", { class: "m-liste" });
  const panneau = ouvrirPanneau({
    titre: t("A surveiller"),
    contenu: el("div", {}, el("p", { class: "m-hint-doux" }, AIDE_SURVEILLER()),
      aSurveiller.length ? liste : el("p", { class: "m-hint-doux" }, t("Aucune ruche a surveiller."))),
  });
  liste.append(...aSurveiller.map((item) => carteSurveiller(item, panneau)));
}

function ouvrirColonies(cheptel, ruchers, ruches) {
  const comptes = {};
  for (const ruche of ruches) if (ruche.rucher_id && !ruche.is_at_atelier) comptes[ruche.rucher_id] = (comptes[ruche.rucher_id] || 0) + 1;
  const liste = el("div", { class: "m-liste" });
  const panneau = ouvrirPanneau({
    titre: t("Colonies"),
    contenu: el("div", {}, el("p", { class: "m-hint-doux" }, AIDE_COLONIES()),
      el("p", { class: "m-panneau-total" }, t("Total : {valeur}", { valeur: nombre(cheptel.ruches_suivies, "colonie", "colonies") })),
      liste,
      el("p", { class: "m-hint-doux" }, t("A l'atelier : {valeur}", { valeur: nombre(cheptel.ruches_atelier ?? 0, "ruche", "ruches") }))),
  });
  liste.append(...ruchers.filter((r) => comptes[r.id]).map((r) => el("button", {
    type: "button", class: "m-ruche-ligne", onclick: () => ouvrirRucher(r.id, panneau),
  }, el("strong", {}, r.nom), el("span", {}, nombre(comptes[r.id], "colonie", "colonies")))));
}

async function ouvrirMiel(tableau) {
  const liste = el("div", { class: "m-liste" });
  const total = `${Number(tableau.miel_total_kg || 0).toFixed(1)} kg`;
  const panneau = ouvrirPanneau({
    titre: t("Miel de l'annee"),
    contenu: el("div", {}, el("p", { class: "m-hint-doux" }, AIDE_MIEL()),
      el("p", { class: "m-panneau-total" }, t("Total : {valeur}", { valeur: total })), liste,
      el("button", { type: "button", class: "m-lien", onclick: () => { panneau.fermer(); pousser("statistiques"); } }, t("Voir les statistiques"))),
  });
  try {
    const lignes = await requete(`/recoltes/stats/par-rucher?year=${new Date().getFullYear()}`);
    liste.append(...(lignes.length
      ? lignes.map((l) => el("button", { type: "button", class: "m-ruche-ligne", onclick: () => ouvrirRucher(l.rucher_id, panneau) },
        el("strong", {}, l.nom_rucher), el("span", {}, `${Number(l.poids_total_kg).toFixed(1)} kg · ${nombre(l.total_recoltes, "recolte", "recoltes")}`)))
      : [el("p", { class: "m-hint-doux" }, t("Aucune recolte cette annee."))]));
  } catch {
    liste.append(el("p", { class: "m-hint", role: "alert" }, t("Detail par rucher indisponible.")));
  }
}

async function rendreAccueil(conteneur) {
  const [cheptel, tableau, ruchers, ruches, prefsNotifications, suivi] = await Promise.all([
    requete("/statistiques/cheptel"),
    requete("/statistiques/tableau-de-bord"),
    requete("/ruchers"),
    requete("/ruches"),
    chargerPreferences().catch(() => null),
    chargerSuivi(),
  ]);
  conteneur.classList.add("m-page-large");
  conteneur.append(grandTitre(t("Aujourd'hui")), el("p", { class: "m-intro" }, dateLongue()));
  const zoneFile = el("div", { id: ZONE_FILE_BLOQUEE });
  conteneur.append(zoneFile);
  void afficherFileBloquee(zoneFile);
  const zoneRetour = el("div");
  conteneur.append(zoneRetour);
  void ajouterBoutonRetour(zoneRetour);

  if (!ruchers.length) {
    conteneur.append(el("button", {
      type: "button", class: "m-carte m-invitation", onclick: () => pousser("creer-rucher"),
    }, el("strong", {}, t("Creez votre premier rucher")),
    el("span", {}, t("Ajoutez vos ruches pour suivre visites et recoltes."))));
    return;
  }

  // Guidage : des ruchers mais aucune visite -> prochaine etape : ajouter des ruches, puis visiter (meme action que « + »).
  if (tableau.visites_count === 0 && !ruches.some((r) => r.rucher_id && !r.is_at_atelier)) {
    conteneur.append(el("button", {
      type: "button", class: "m-carte m-invitation m-guidage",
      onclick: () => (ruchers.length === 1 ? ouvrirRucher(ruchers[0].id) : allerOnglet("ruchers")),
    }, el("strong", {}, t("Prochaine etape : ajoutez vos ruches")),
    el("span", {}, t("Une par une ou plusieurs d'un coup, depuis la page du rucher."))));
  } else if (tableau.visites_count === 0) {
    conteneur.append(el("button", { type: "button", class: "m-carte m-invitation m-guidage", onclick: ouvrirChoixVisite },
      el("strong", {}, t("Prochaine etape : visitez une ruche")),
      el("span", {}, t("Choisissez un rucher puis une ruche pour noter votre premiere visite."))));
  }

  const declaration = carteDeclaration(prefsNotifications, ruches.some((r) => r.rucher_id && !r.is_at_atelier));
  if (declaration) conteneur.append(declaration);

  const aSurveiller = unirSurveillance(cheptel.ruches_a_surveiller || [], suivi);
  conteneur.append(el("div", { class: "m-carrousel m-kpis" },
    kpi(cheptel.ruches_suivies, t("Colonies"), AIDE_COLONIES(), () => ouvrirColonies(cheptel, ruchers, ruches)),
    kpi(aSurveiller.length, t("A surveiller"), AIDE_SURVEILLER(), () => ouvrirSurveiller(aSurveiller), aSurveiller.length > 0),
    kpi(`${Number(tableau.miel_total_kg || 0).toFixed(1)} kg`, t("Miel de l'annee"), AIDE_MIEL(), () => { void ouvrirMiel(tableau); })));

  if (aSurveiller.length) {
    conteneur.append(el("div", { class: "m-section-tete" },
      el("h2", {}, t("A surveiller")),
      el("button", { type: "button", class: "m-lien", onclick: () => ouvrirSurveiller(aSurveiller) }, t("Tout voir"))),
    el("div", { class: "m-liste m-surveiller-liste" }, aSurveiller.slice(0, MAX_SURVEILLER).map((i) => carteSurveiller(i))));
  }

  const comptes = {};
  for (const ruche of ruches) if (ruche.rucher_id) comptes[ruche.rucher_id] = (comptes[ruche.rucher_id] || 0) + 1;
  conteneur.append(el("div", { class: "m-section-tete" }, el("h2", {}, t("Mes ruchers"))),
    el("div", { class: "m-carrousel" }, ruchers.map((r) => carteRucher(r, comptes[r.id] || 0))));

  conteneur.append(el("div", { class: "m-carte m-saison" },
    el("h2", {}, t("Saison")),
    el("p", {}, `${nombre(tableau.visites_count, "visite", "visites")} · ${nombre(tableau.recoltes_count, "recolte", "recoltes")}`),
    el("p", {}, t("{n}/{total} ruches visitees", { n: cheptel.ruches_visitees_annee ?? 0, total: cheptel.ruches_suivies })),
    el("button", { type: "button", class: "m-lien", onclick: () => pousser("statistiques") }, t("Voir les statistiques"))));
}

enregistrerEcran("accueil", { onglet: true, rendre: rendreAccueil });
