// Ecran Fiche ruche : resume, visites et reine, plus le panneau d'actions.
import { requete } from "../noyau/http.js";
import { QUEEN_ORIGIN_LABELS, TAG_CATALOG } from "../state.js";
import { classeNiveau } from "./couleurs.js";
import { champ, confirmer, formulairePage, select } from "./formulaires.js";
import { enregistrerEcran, pousser, retour } from "./routeur.js";
import { ouvrirTransvasement } from "./transvasement.js";
import { carteTraitements } from "./traitements.js";
import { favorisTags, tagSaisi } from "../noyau/tags.js";
import { pastilleTag } from "./tags-couleurs.js";
import { aDesPoints, listePoints, saisiePoints } from "./points.js";
import { boutonRetour, el, notice, ouvrirPanneau } from "./ui.js";
import { formatDate, t } from "../noyau/i18n.js";

const SVG = "http://www.w3.org/2000/svg";
const LIBELLES = {
  couvain: { faible: "Faible", normal: "Normal", excellent: "Excellent" },
  reserves: { critique: "Critique", correct: "Correct", abondant: "Abondant" },
};
const ACTIONS_CELLULES = { destruction_totale: "destruction totale", destruction_partielle: "destruction partielle", aucune: "pas d'action" };
const NOMS_MATERIEL = { plancher: "Plancher", corps: "Corps", couvre_cadre: "Couvre-cadre", toit: "Toit", partition: "Partition", grille: "Grille a reine", nourrisseur: "Nourrisseur", cadres: "Cadres", hausses: "Hausses" };

const dateCourte = (iso) => formatDate(iso, { day: "numeric", month: "short", year: "numeric" });
const joursDepuis = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));

// Regle d'alerte : reserves critiques, couvain faible, pas de ponte, reine non vue.
function carte(libelle, valeur, alerte, champ, brut) {
  return el("div", { class: `m-carte-etat${classeNiveau(champ, brut)}` },
    el("span", { class: "m-carte-libelle" }, t(libelle)),
    el("strong", { class: classeNiveau(champ, brut).trim() }, valeur),
    valeur !== "-" && el("span", {
      class: `m-pastille ${alerte ? "m-pastille-alerte" : "m-pastille-ok"}`, role: "img", "aria-label": t(alerte ? "A surveiller" : "Correct"),
    }, alerte ? "!" : "ok"));
}

function carteDerniere(visite) {
  if (!visite) return el("div", { class: "m-carte-derniere" }, el("strong", {}, t("Aucune visite")), el("span", {}, t("Visitez la ruche pour voir son etat ici.")));
  const jours = joursDepuis(visite.date_visite);
  return el("div", { class: "m-carte-derniere" },
    el("span", { class: "m-carte-libelle" }, t("Derniere visite")),
    el("strong", {}, jours === 0 ? t("Aujourd'hui") : t(jours > 1 ? "Il y a {n} jours" : "Il y a {n} jour", { n: jours })),
    el("span", {}, dateCourte(visite.date_visite)),
    visite.note_texte && el("p", { class: "m-note-texte" }, visite.note_texte));
}

// Tags : un tag pose a la main se retire d'un appui ; un tag derive (a surveiller, atelier) est seulement affiche.
function carteTags(tags, retirer, ajouter) {
  return el("div", { class: "m-fiche-tags" }, tags.map((tag) => (tag.source === "derive"
    ? pastilleTag(tag.libelle)
    : el("button", { type: "button", class: `${pastilleTag(tag.libelle).className} m-tag-bouton`, "aria-label": t("Retirer {libelle}", { libelle: t(tag.libelle) }), onclick: () => retirer(tag) }, `${t(tag.libelle)} x`))),
  el("button", { type: "button", class: "m-tag m-tag-bouton m-tag-ajout", onclick: ajouter }, t("+ Tag")));
}

// Graphique de l'annee : cadres de couvain, note de visite (1 a 5) ou les deux.
// "Les deux" garde deux vraies echelles (cadres a gauche, note a droite) : les valeurs restent lisibles.
const SERIES_COURBE = {
  cadres: { champ: "nombre_cadres_couvain", titre: "cadres", libelle: "cadres de couvain", classe: "m-courbe-ligne", point: "m-courbe-point", min: 0 },
  note: { champ: "note_ruche", titre: "note /5", libelle: "note", classe: "m-courbe-ligne m-courbe-ligne-note", point: "m-courbe-point m-courbe-point-note", min: 0, max: 5, pas: 1 },
};
const MODES_COURBE = [["cadres", "Cadres"], ["note", "Note"], ["deux", "Les deux"]];

function dessinerCourbe(visites, mode) {
  const actives = (mode === "deux" ? ["cadres", "note"] : [mode]).map((cle) => {
    const s = SERIES_COURBE[cle];
    const pts = visites.filter((v) => v[s.champ] != null);
    const sommet = Math.max(...pts.map((v) => v[s.champ]), 1);
    const pas = s.pas || Math.max(1, Math.ceil(sommet / 4));
    return { ...s, pts, pas, max: s.max || pas * Math.ceil(sommet / pas) };
  }).filter((s) => s.pts.length > 0);
  // « Les deux » sans note (ou sans cadres) : on trace la seule serie mesuree.
  if (mode === "deux" && actives.length === 1) mode = actives[0].champ === "note_ruche" ? "note" : "cadres";
  const tous = actives.flatMap((s) => s.pts);
  if (!actives.length || tous.length < 2) {
    return el("p", { class: "m-hint-doux" }, t(tous.length ? "Une seule mesure cette annee." : "Pas encore de mesure cette annee."));
  }
  const L = 300; const H = 130; const gauche = 30; const droite = mode === "deux" ? 30 : 10; const haut = 18; const bas = 24;
  const temps = tous.map((v) => new Date(v.date_visite).getTime());
  const t0 = Math.min(...temps);
  const dt = (Math.max(...temps) - t0) || 1;
  const xDe = (instant) => gauche + ((instant - t0) / dt) * (L - gauche - droite);
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${L} ${H}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", actives.map((s) => t("{libelle} : de {de} a {a}", { libelle: t(s.libelle), de: s.pts[0][s.champ], a: s.pts[s.pts.length - 1][s.champ] })).join(" ; "));
  const trait = (x1, y1, x2, y2, classe = "m-courbe-axe") => {
    const l = document.createElementNS(SVG, "line");
    for (const [k, v] of Object.entries({ x1, y1, x2, y2, class: classe })) l.setAttribute(k, v);
    return l;
  };
  const texte = (x, y, contenu, ancre, classe = "m-courbe-texte") => {
    const noeud = document.createElementNS(SVG, "text");
    for (const [k, v] of Object.entries({ x, y, "text-anchor": ancre, class: classe })) noeud.setAttribute(k, v);
    noeud.textContent = contenu;
    return noeud;
  };
  svg.append(trait(gauche, haut, gauche, H - bas), trait(gauche, H - bas, L - droite, H - bas));
  if (mode === "deux") svg.append(trait(L - droite, haut, L - droite, H - bas));
  // Ordonnees : entiers ; la grille suit la premiere serie, la seconde a son axe a droite.
  for (const [i, s] of actives.entries()) {
    const yDe = (n) => H - bas - (n / s.max) * (H - bas - haut);
    const droit = i === 1;
    for (let n = 0; n <= s.max; n += s.pas) {
      if (n > 0 && !droit) svg.append(trait(gauche, yDe(n), L - droite, yDe(n), "m-courbe-grille"));
      svg.append(texte(droit ? L - droite + 4 : gauche - 4, yDe(n) + 3.5, String(n), droit ? "start" : "end"));
    }
    svg.append(texte(droit ? L - 2 : 2, 9, t(s.titre), droit ? "end" : "start", "m-courbe-texte m-courbe-titre"));
  }
  // Abscisse : 3 a 5 dates jj/mm reparties dans la periode.
  const nbDates = Math.min(5, Math.max(3, tous.length));
  const jjmm = (instant) => formatDate(instant, { day: "2-digit", month: "2-digit" });
  for (let i = 0; i < nbDates; i++) {
    const instant = t0 + (dt * i) / (nbDates - 1);
    svg.append(texte(xDe(instant), H - bas + 13, jjmm(instant), i === 0 ? "start" : i === nbDates - 1 ? "end" : "middle"));
  }
  for (const s of actives) {
    const yDe = (n) => H - bas - (n / s.max) * (H - bas - haut);
    const xy = s.pts.map((v) => [xDe(new Date(v.date_visite).getTime()), yDe(v[s.champ])]);
    const ligne = document.createElementNS(SVG, "polyline");
    ligne.setAttribute("points", xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
    ligne.setAttribute("class", s.classe);
    svg.append(ligne);
    for (const [i, [x, y]] of xy.entries()) {
      const pt = document.createElementNS(SVG, "circle");
      const info = document.createElementNS(SVG, "title");
      info.textContent = `${jjmm(s.pts[i].date_visite)} : ${s.pts[i][s.champ]} ${t(s.libelle)}`;
      pt.append(info);
      pt.setAttribute("cx", x.toFixed(1));
      pt.setAttribute("cy", y.toFixed(1));
      pt.setAttribute("r", "4");
      pt.setAttribute("class", s.point);
      svg.append(pt);
    }
  }
  return svg;
}

function courbe(visites) {
  const annee = new Date().getFullYear();
  const delAnnee = visites.filter((v) => new Date(v.date_visite).getFullYear() === annee)
    .sort((a, b) => new Date(a.date_visite) - new Date(b.date_visite));
  const zone = el("div", { class: "m-courbe-zone" });
  const boutons = MODES_COURBE.map(([mode, texte]) => el("button", { type: "button", class: "m-segment", "data-courbe-mode": mode, onclick: () => choisir(mode) }, t(texte)));
  const choisir = (mode) => {
    for (const b of boutons) {
      const actif = b.dataset.courbeMode === mode;
      b.classList.toggle("on", actif);
      b.setAttribute("aria-pressed", String(actif));
    }
    zone.replaceChildren(dessinerCourbe(delAnnee, mode));
  };
  choisir("cadres");
  return el("div", { class: "m-courbe" }, el("span", { class: "m-carte-libelle" }, t("Evolution {annee}", { annee })),
    el("div", { class: "m-segments m-courbe-modes", role: "group", "aria-label": t("Donnees du graphique") }, boutons), zone);
}

const dateNumerique = (iso) => formatDate(iso, { day: "2-digit", month: "2-digit", year: "numeric" });
function libelleMouvement(m) {
  const origine = m.rucher_origine_nom || t("Atelier");
  const destination = m.rucher_destination_nom || t("Atelier");
  if (m.type_mouvement === "creation") return m.rucher_destination_nom ? t("Creation dans {destination}", { destination }) : t("Creation a l'atelier");
  if (m.type_mouvement === "vers_atelier") return t("Mise a l'atelier");
  if (m.type_mouvement === "demontage") return t("Demontage");
  return `${origine} -> ${destination}`;
}
const ligneMouvement = (m) => el("li", { class: "m-mouvement" }, el("strong", {}, dateNumerique(m.date_mouvement)), el("span", {}, libelleMouvement(m)));

function carteMouvements(mouvements) {
  const corps = mouvements.length
    ? [el("ul", { class: "m-mouvements" }, mouvements.slice(0, 5).map(ligneMouvement)),
      mouvements.length > 5 && el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: () => ouvrirPanneau({
        titre: t("Historique des deplacements"), contenu: el("ul", { class: "m-mouvements" }, mouvements.map(ligneMouvement)),
      }) }, t("Tout voir"))]
    : [el("p", { class: "m-hint-doux" }, t("Aucun deplacement enregistre."))];
  return el("div", { class: "m-carte-materiel m-carte-mouvements" }, el("span", { class: "m-carte-libelle" }, t("Historique des deplacements")), ...corps.filter(Boolean));
}

function cartePoints(points, modifier) {
  return el("div", { class: "m-carte-materiel m-carte-points" }, el("span", { class: "m-carte-libelle" }, t("Points a surveiller")),
    aDesPoints(points) ? listePoints(points) : el("p", { class: "m-hint-doux" }, t("Aucun point note.")),
    el("button", { type: "button", class: "m-lien", "aria-label": t("Modifier les points a surveiller"), onclick: modifier }, t("Modifier")));
}

function resume(fiche, visites, retirerTag, ajouterTag, mouvements, traitements, modifierPoints) {
  const v = visites[0] || null;
  const oui = (x) => (x == null ? "-" : t(x ? "Oui" : "Non"));
  const grille = el("div", { class: "m-grille-etat" },
    carte("Couvain", v?.etat_couvain ? t(LIBELLES.couvain[v.etat_couvain]) : "-", v?.etat_couvain === "faible", "etat_couvain", v?.etat_couvain),
    carte("Reserves", v?.reserves_nourriture ? t(LIBELLES.reserves[v.reserves_nourriture]) : "-", v?.reserves_nourriture === "critique", "reserves_nourriture", v?.reserves_nourriture),
    carte("Reine", v?.reine_vue == null ? "-" : t(v.reine_vue ? "Vue" : "Non vue"), v?.reine_vue === false, "reine_vue", v?.reine_vue),
    carte("Ponte", oui(v?.presence_ponte), v?.presence_ponte === false, "presence_ponte", v?.presence_ponte),
    carte("Cadres", v?.nombre_cadres_total == null ? "-" : `${v.nombre_cadres_couvain ?? 0} / ${v.nombre_cadres_total}`, false),
    carte("Hausses", oui(v?.hausse_presente), false));
  const materiel = Object.entries(fiche.materiel || {});
  return [carteDerniere(v), carteTags(fiche.ruche.tags || [], retirerTag, ajouterTag), fiche.points && cartePoints(fiche.points, modifierPoints), grille, courbe(visites),
    el("div", { class: "m-carte-materiel" }, el("span", { class: "m-carte-libelle" }, t("Materiel")),
      materiel.length
        ? el("p", {}, materiel.map(([k, n]) => `${t(NOMS_MATERIEL[k] || k)} ${n}`).join(" · "))
        : el("p", { class: "m-hint-doux" }, t("Aucun element renseigne."))),
    carteTraitements(traitements), carteMouvements(mouvements)];
}

function listeVisites(visites) {
  if (!visites.length) return [el("p", { class: "m-hint-doux" }, t("Aucune visite enregistree."))];
  return visites.map((v) => {
    const morceaux = [["note_ruche", v.note_ruche, v.note_ruche != null && t("Note {n}/5", { n: v.note_ruche })],
      ["etat_couvain", v.etat_couvain, v.etat_couvain && t("Couvain {etat}", { etat: t(LIBELLES.couvain[v.etat_couvain]) })],
      ["reserves_nourriture", v.reserves_nourriture, v.reserves_nourriture && t("Reserves {etat}", { etat: t(LIBELLES.reserves[v.reserves_nourriture]) })],
      ["cellules_royales", v.cellules_royales, v.cellules_royales && `${t("Cellules royales")}${v.action_cellules_royales ? ` (${t(ACTIONS_CELLULES[v.action_cellules_royales])})` : ""}`]].filter((m) => m[2]);
    const resumeVisite = morceaux.length ? el("span", {}, morceaux.flatMap(([champ, brut, texte], i) => [i > 0 && " · ",
      el("b", { class: classeNiveau(champ, brut).trim() }, texte)])) : (v.note_texte ? null : el("span", {}, t("Visite")));
    return el("button", { type: "button", class: "m-visite-ligne", onclick: () => pousser("corriger-visite", { visiteId: v.id }) },
      el("strong", {}, dateCourte(v.date_visite)),
      resumeVisite,
      v.note_texte && el("p", { class: "m-note-texte" }, v.note_texte));
  });
}

function ongletReine(fiche, agir) {
  const r = fiche.reine_active;
  const boutons = el("div", { class: "m-reine-actions" },
    el("button", { type: "button", class: "m-bouton", onclick: () => agir("reine") }, t(r ? "Changer de reine" : "Ajouter une reine")),
    r && el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: () => agir("reine-modifier") }, t("Modifier")));
  if (!r) return [el("p", { class: "m-hint-doux" }, t("Aucune reine active. Ajoutez la reine pour suivre son age et son historique.")), boutons];
  return [el("div", { class: "m-reine" },
    el("strong", {}, t("Reine {annee}", { annee: new Date(r.date_mise_en_place).getFullYear() })),
    el("span", { class: "m-marquage-ligne" },
      el("span", { class: `m-marquage m-marquage-${r.couleur_marquage}`, "aria-hidden": "true" }),
      t("Marquage {couleur} ({annee})", { couleur: t(r.couleur_marquage), annee: r.annee_couleur })),
    el("span", { class: "m-hint-doux" }, t("Modifiable via l'annee de marquage de la ruche (Modifier).")),
    el("span", {}, t(QUEEN_ORIGIN_LABELS[r.origine] || r.origine)),
    el("span", {}, t("En place depuis le {date}", { date: dateCourte(r.date_mise_en_place) })),
    r.race && el("span", {}, t("Race {race}", { race: r.race })),
    r.provenance && el("span", {}, t("Provenance {provenance}", { provenance: r.provenance }))), boutons];
}

// Demontage d'une ruche (confirmation puis POST) : vrai si fait.
async function demonterRuche(ruche) {
  const ok = await confirmer({
    titre: t("Demonter la ruche ?"), libelle: t("Demonter"), danger: true,
    texte: t("Demonter la ruche ? Les elements reviennent dans le stock de l'Atelier, la reine active est terminee et la ruche sort de la liste. Ses visites et recoltes restent dans l'historique."),
  });
  if (!ok) return false;
  await requete("/ruches/demontage", { method: "POST", body: { ruche_ids: [ruche.id] } });
  return true;
}

// Panneau « ... » : menu, puis sous-formulaires dans le meme panneau (une seule entree d'historique).
function ouvrirActions(fiche, rafraichir, depart = null) {
  const ruche = fiche.ruche;
  const corps = el("div", { class: "m-actions" });
  let panneau = null;
  const termine = (message) => { panneau.fermer(); notice(t(message)); rafraichir().catch((e) => notice(t("Actualisation impossible : {message}", { message: e.message }), "erreur")); };
  const sous = (titre, ...contenu) => corps.replaceChildren(el("h3", { class: "m-sous-titre" }, t(titre)), ...contenu);
  const ligne = (action, ...contenu) => el("button", { type: "button", class: "m-action", onclick: action }, ...contenu);
  const formulaire = (champs, libelle, envoyer) => {
    const indice = el("p", { class: "m-hint", role: "alert" });
    const bouton = el("button", { type: "submit", class: "m-bouton" }, t(libelle));
    const form = el("form", { class: "m-formulaire", novalidate: true }, champs, bouton, indice);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      indice.textContent = "";
      bouton.disabled = true;
      try {
        await envoyer();
        bouton.disabled = false;
      } catch (erreur) {
        indice.textContent = t("Impossible : {message}", { message: erreur.message });
        bouton.disabled = false;
      }
    });
    return form;
  };

  // Tags geres ailleurs (type et format de la ruche : ecran Modifier) : non proposes ici.
  const FAMILLES_EXCLUES = new Set(["Type de ruche", "Format"]);
  const menuTag = () => {
    const actifs = new Set((ruche.tags || []).map((tag) => tag.libelle.toLowerCase()));
    const exclus = new Set(TAG_CATALOG.filter((g) => FAMILLES_EXCLUES.has(g.category)).flatMap((g) => g.tags));
    const vus = new Set();
    const libres = (tags) => tags.filter((x) => !exclus.has(x) && !actifs.has(x) && !vus.has(x) && vus.add(x));
    const familles = [["Favoris", libres(favorisTags())],
      ...TAG_CATALOG.filter((g) => !FAMILLES_EXCLUES.has(g.category)).map((g) => [g.category, libres(g.tags)])].filter(([, tags]) => tags.length);
    const choisis = new Set();
    const bouton = el("button", { type: "submit", class: "m-bouton", disabled: true }, t("Ajouter ({n})", { n: 0 }));
    const maj = () => { bouton.textContent = t("Ajouter ({n})", { n: choisis.size }); bouton.disabled = choisis.size === 0 && !saisie.value.trim(); };
    const saisie = el("input", { id: "m-tag-saisie", type: "text", autocomplete: "off", placeholder: t("ex. a nourrir, essaimage") });
    saisie.addEventListener("input", maj);
    const pastille = (libelle) => {
      const b = el("button", { type: "button", class: `${pastilleTag(libelle).className} m-tag-choix`, "aria-pressed": "false", "data-tag": libelle }, t(libelle));
      b.addEventListener("click", () => {
        if (!choisis.delete(libelle)) choisis.add(libelle);
        b.setAttribute("aria-pressed", String(choisis.has(libelle)));
        maj();
      });
      return b;
    };
    const indice = el("p", { class: "m-hint", role: "alert" });
    const autre = el("details", { class: "m-tag-autre" }, el("summary", {}, t("Autre tag")), champ(t("Tags (separes par des virgules)"), saisie));
    const form = el("form", { class: "m-formulaire", novalidate: true },
      familles.map(([nom, tags]) => el("fieldset", { class: "m-tags-groupe" }, el("legend", {}, t(nom)), el("div", { class: "m-tags-pastilles" }, tags.map(pastille)))),
      autre, bouton, indice);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      indice.textContent = "";
      const libres2 = saisie.value.split(",").map((l) => l.trim()).filter(Boolean).map(tagSaisi);
      const labels = [...new Map([...choisis, ...libres2].map((l) => [l.toLowerCase(), l])).values()].filter((l) => !actifs.has(l.toLowerCase()));
      if (!labels.length) { indice.textContent = t("Impossible : choisissez un tag ou saisissez-en un."); return; }
      bouton.disabled = true;
      try {
        for (const libelle of labels) await requete(`/ruches/${encodeURIComponent(ruche.id)}/tags`, { method: "POST", body: { libelle } });
        termine(labels.length > 1 ? "Tags ajoutes." : "Tag ajoute.");
      } catch (erreur) {
        indice.textContent = t("Impossible : {message}", { message: erreur.message });
        bouton.disabled = false;
      }
    });
    sous("Ajouter un tag", form);
  };

  const menuDeplacer = async (serviceSeul = false) => {
    const ruchers = (await requete("/ruchers")).filter((r) => r.id !== ruche.rucher_id);
    if (serviceSeul && !ruchers.length) { sous("Mettre en service", el("p", { class: "m-hint-doux" }, t("Creez d'abord un rucher."))); return; }
    const cible = el("select", { id: "m-deplacer-cible" }, !serviceSeul && [el("option", { value: "atelier" }, t("Atelier : stocker telle quelle")),
      el("option", { value: "demonter" }, t("Atelier : demonter (elements remis en stock)"))],
    ruchers.map((r) => el("option", { value: r.id }, r.nom)));
    sous(serviceSeul ? "Mettre en service" : "Deplacer", el("p", { class: "m-intro" }, t("Depuis {lieu}.", { lieu: fiche.rucher_nom || t("Atelier") })),
      formulaire([champ(t(serviceSeul ? "Rucher" : "Vers"), cible)], serviceSeul ? "Mettre en service" : "Deplacer", async () => {
        const destination = cible.value;
        if (destination === "demonter") {
          if (!await demonterRuche(ruche)) return;
          panneau.fermer();
          retour();
          notice(t("Ruche demontee, elements remis en stock."));
          return;
        }
        await requete("/ruches/move", { method: "POST", body: {
          ruche_ids: [ruche.id], target_rucher_id: destination === "atelier" ? null : destination, move_to_atelier: destination === "atelier",
        } });
        termine(serviceSeul ? "Ruche mise en service." : "Ruche deplacee.");
      }));
  };

  const menuReine = () => {
    const premiere = !fiche.reine_active;
    const date = el("input", { id: "m-reine-date", type: "date", value: new Date().toISOString().slice(0, 10) });
    const origine = el("select", { id: "m-reine-origine" }, Object.entries(QUEEN_ORIGIN_LABELS).map(([v, libelle]) => el("option", { value: v }, t(libelle))));
    const race = el("input", { id: "m-reine-race", type: "text", maxlength: "100", autocomplete: "off" });
    sous(premiere ? "Nouvelle reine" : "Changer de reine",
      el("p", { class: "m-intro" }, t(premiere ? "Renseignez la reine de cette ruche." : "La reine active est remplacee, son historique est conserve.")),
      formulaire([champ(t("Date de mise en place"), date), champ(t("Origine"), origine), champ(t("Race"), race)], premiere ? "Ajouter la reine" : "Remplacer la reine", async () => {
        if (!date.value) throw new Error(t("la date est obligatoire."));
        await requete(`/ruches/${encodeURIComponent(ruche.id)}/reines`, { method: "POST", body: {
          date_mise_en_place: `${date.value}T00:00:00Z`, origine: origine.value, race: race.value.trim() || null, provenance: null,
        } });
        termine(premiere ? "Reine ajoutee." : "Reine remplacee.");
      }));
  };

  const menuReineModifier = () => {
    const r = fiche.reine_active;
    const origine = el("select", { id: "m-reine-origine" }, Object.entries(QUEEN_ORIGIN_LABELS).map(([v, libelle]) => el("option", { value: v, selected: v === r.origine }, t(libelle))));
    const date = el("input", { id: "m-reine-date", type: "date", value: String(r.date_mise_en_place).slice(0, 10) });
    const race = el("input", { id: "m-reine-race", type: "text", maxlength: "100", autocomplete: "off", value: r.race ?? "" });
    const provenance = el("input", { id: "m-reine-provenance", type: "text", maxlength: "150", autocomplete: "off", value: r.provenance ?? "" });
    sous("Modifier la reine", formulaire([champ(t("Date de mise en place"), date), champ(t("Origine"), origine), champ(t("Race"), race), champ(t("Provenance"), provenance)], "Enregistrer", async () => {
      if (!date.value) throw new Error(t("la date est obligatoire."));
      await requete(`/ruches/${encodeURIComponent(ruche.id)}/reines/${encodeURIComponent(r.id)}`, { method: "PUT", body: {
        date_mise_en_place: `${date.value}T00:00:00Z`, origine: origine.value, race: race.value.trim() || null, provenance: provenance.value.trim() || null,
      } });
      termine("Reine modifiee.");
    }));
  };

  const menuPoints = () => {
    const points = { cases: [...fiche.points.cases], libres: [...fiche.points.libres] };
    sous("Points a surveiller", formulaire([saisiePoints(points)], "Enregistrer", async () => {
      if (!navigator.onLine) throw new Error(t("modification impossible hors reseau."));
      await requete(`/ruches/${encodeURIComponent(ruche.id)}/points`, { method: "PUT", body: {
        cases: points.cases, libres: points.libres.map((x) => x.trim()).filter(Boolean),
      } });
      termine("Points enregistres.");
    }));
  };

  corps.append(ligne(menuTag, t("Ajouter un tag")), ligne(() => { menuDeplacer().catch((e) => notice(t("Deplacement impossible : {message}", { message: e.message }), "erreur")); }, t("Deplacer")), ligne(menuReine, t(fiche.reine_active ? "Changer de reine" : "Ajouter une reine")),
    ligne(() => { panneau.fermer(); ouvrirTransvasement(ruche, { surValide: () => rafraichir() }).catch((e) => notice(t("Transvasement impossible : {message}", { message: e.message }), "erreur")); }, t("Transvaser")),
    ligne(() => { panneau.fermer(); pousser("traiter", { rucheId: ruche.id }); }, t("Traiter cette ruche")),
    ligne(() => { panneau.fermer(); pousser("qr-ruches", { rucheId: ruche.id }); }, t("QR code de la ruche")),
    ligne(() => { panneau.fermer(); pousser("modifier-ruche", { rucheId: ruche.id }); }, t("Modifier la ruche")));
  panneau = ouvrirPanneau({ titre: t("Actions de la ruche"), contenu: corps });
  if (depart === "points") menuPoints();
  else if (depart === "tag") menuTag();
  else if (depart === "reine") menuReine();
  else if (depart === "reine-modifier" && fiche.reine_active) menuReineModifier();
  else if (depart === "service") menuDeplacer(true).catch((e) => notice(t("Deplacement impossible : {message}", { message: e.message }), "erreur"));
}

async function rendreFiche(conteneur, { rucheId }) {
  const id = encodeURIComponent(rucheId);
  // La fiche ne porte que les tags poses a la main : /ruches/{id}/tags ajoute les tags derives (a surveiller, atelier).
  const charger = async () => {
    const [fiche, visites, tags, mouvements, traitements, points] = await Promise.all([
      requete(`/statistiques/fiche-ruche?ruche_id=${id}`), requete(`/visites?ruche_id=${id}`), requete(`/ruches/${id}/tags`),
      requete(`/ruches/${id}/mouvements`), requete(`/traitements?ruche_id=${id}`),
      requete(`/ruches/${id}/points`).catch(() => null),
    ]);
    fiche.ruche.tags = tags;
    fiche.points = points;
    return [fiche, visites, mouvements, traitements];
  };
  const [[fiche0, visites0, mouvements0, traitements0], types] = await Promise.all([charger(), requete("/references/type-ruche")]);
  let fiche = fiche0;
  let visites = visites0;
  let mouvements = mouvements0;
  let traitements = traitements0;
  const type = t(types.find((x) => x.id === fiche.ruche.ref_type_ruche_id)?.libelle || "");
  const zoneContenu = el("div", { class: "m-fiche-contenu", role: "tabpanel" });
  const retirerTag = async (tag) => {
    if (!await confirmer({ titre: t("Retirer le tag {libelle} ?", { libelle: t(tag.libelle) }), texte: t("Retirer le tag {libelle} ?", { libelle: t(tag.libelle) }), libelle: t("Retirer") })) return;
    try {
      await requete(`/ruches/${encodeURIComponent(rucheId)}/tags/${encodeURIComponent(tag.id)}`, { method: "DELETE" });
      notice(t("Tag retire."));
      await rafraichir();
    } catch (erreur) {
      notice(t("Retrait impossible : {message}", { message: erreur.message }), "erreur");
    }
  };
  const agir = (depart) => ouvrirActions(fiche, rafraichir, depart);
  const rendus = [() => resume(fiche, visites, retirerTag, () => agir("tag"), mouvements, traitements, () => agir("points")), () => listeVisites(visites), () => ongletReine(fiche, agir)];
  let actif = 0;
  const boutons = ["Resume", "Visites", "Reine"].map((nom, i) => el("button", {
    type: "button", role: "tab", class: "m-segment", onclick: () => afficherOnglet(i),
  }, t(nom)));
  function afficherOnglet(i) {
    actif = i;
    boutons.forEach((b, j) => { b.setAttribute("aria-selected", j === i ? "true" : "false"); b.classList.toggle("on", j === i); });
    // Une carte absente (ex. aucun tag) vaut null : replaceChildren l'ecrirait « null ».
    zoneContenu.replaceChildren(...rendus[i]().filter(Boolean));
  }
  const rafraichir = async () => {
    [fiche, visites, mouvements, traitements] = await charger();
    lieu.textContent = [fiche.rucher_nom, type].filter(Boolean).join(" · ");
    afficherOnglet(actif);
  };
  const identifiant = fiche.ruche.identifiant_personnalise;
  const lieu = el("p", { class: "m-intro" }, [fiche.rucher_nom, type].filter(Boolean).join(" · "));
  if (fiche.ruche.is_at_atelier === true) {
    // Ruche a l'atelier : ni visites, ni reine, ni tags ; seulement le materiel et trois actions.
    lieu.textContent = t("Atelier");
    const r = fiche.ruche;
    const elements = MATERIEL.filter(([cle]) => r[cle]).map(([, libelle]) => t(libelle));
    const demonter = async () => {
      try {
        if (!await demonterRuche(r)) return;
        retour();
        notice(t("Ruche demontee, elements remis en stock."));
      } catch (erreur) {
        notice(t("Demontage impossible : {message}", { message: erreur.message }), "erreur");
      }
    };
    conteneur.append(boutonRetourFiche(), el("h1", { class: "m-titre-fiche" }, t("Ruche {id}", { id: identifiant })), lieu,
      el("div", { class: "m-carte-materiel" }, el("span", { class: "m-carte-libelle" }, t("Materiel")),
        el("p", {}, t("Format {format} · Cadres {n}", { format: r.format_ruche || t("non renseigne"), n: r.nombre_cadres ?? "-" })),
        el("p", {}, elements.length ? elements.join(" · ") : t("Aucun element renseigne."))),
      el("div", { class: "m-actions-atelier" },
        el("button", { type: "button", class: "m-bouton", onclick: () => ouvrirActions(fiche, async () => retour(), "service") }, t("Mettre en service")),
        el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: () => pousser("modifier-ruche", { rucheId }) }, t("Modifier")),
        el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: demonter }, t("Demonter"))));
    return;
  }
  conteneur.append(
    el("div", { class: "m-fiche-tete" }, boutonRetour(),
      el("button", { type: "button", class: "m-rond", "aria-label": t("Plus d'actions sur la ruche"), onclick: () => ouvrirActions(fiche, rafraichir) }, "…")),
    el("h1", { class: "m-titre-fiche" }, t("Ruche {id}", { id: identifiant })),
    lieu,
    el("div", { class: "m-segments", role: "tablist" }, boutons),
    zoneContenu,
    el("button", { type: "button", class: "m-bouton m-flottant m-principal m-verre", onclick: () => pousser("visite", { rucheId }) }, t("Visiter la ruche {id}", { id: identifiant })));
  afficherOnglet(0);
}

const boutonRetourFiche = () => el("div", { class: "m-fiche-tete" }, boutonRetour());

const FORMATS = [["", "Non renseigne"], ["dadant", "Dadant"], ["langstroth", "Langstroth"], ["ruchette", "Ruchette"], ["nucleus", "Nucleus"]];
const MATERIEL = [["has_corps", "Corps"], ["has_hausse", "Hausse"], ["has_partition", "Partition"], ["has_grille_a_reine", "Grille a reine"],
  ["has_nourrisseur", "Nourrisseur"], ["has_toit", "Toit"], ["has_plancher", "Plancher"]];

// Page de modification : PUT remplace toute la ruche, donc on renvoie chaque champ lu sur GET.
async function rendreModifier(conteneur, { rucheId }) {
  const [r, types, statuts] = await Promise.all([requete(`/ruches/${encodeURIComponent(rucheId)}`),
    requete("/references/type-ruche"), requete("/references/statut-ruche")]);
  const texte = (id, valeur, max) => el("input", { id, type: "text", maxlength: String(max), autocomplete: "off", value: valeur ?? "" });
  const nombre = (id, valeur) => el("input", { id, type: "number", inputmode: "numeric", value: valeur ?? "" });
  const formats = (FORMATS.some(([v]) => v === (r.format_ruche || "")) ? FORMATS : [...FORMATS, [r.format_ruche, r.format_ruche]]).map(([v, libelle]) => [v, t(libelle)]);
  const identifiant = texte("m-mod-identifiant", r.identifiant_personnalise, 100);
  const type = select("m-mod-type", [["", t("Non renseigne")], ...types.map((x) => [x.id, t(x.libelle)])], r.ref_type_ruche_id || "");
  const statut = select("m-mod-statut", [["", t("Non renseigne")], ...statuts.map((x) => [x.id, t(x.libelle)])], r.ref_statut_ruche_id || "");
  const format = select("m-mod-format", formats, r.format_ruche || "");
  const cadres = nombre("m-mod-cadres", r.nombre_cadres);
  const marquage = nombre("m-mod-marquage", r.reine_annee_marquage);
  const miseEnPlace = el("input", { id: "m-mod-mise-en-place", type: "date", value: r.reine_date_mise_en_place ?? "" });
  const race = texte("m-mod-race", r.reine_race, 100);
  const provenance = texte("m-mod-provenance", r.reine_provenance, 150);
  const cases = MATERIEL.map(([cle, libelle]) => [cle, el("input", { type: "checkbox", id: `m-mod-${cle}`, checked: Boolean(r[cle]) }), t(libelle)]);
  const entier = (saisie, nom, min, max) => {
    if (saisie.value.trim() === "") return null;
    const n = Number(saisie.value);
    if (!Number.isInteger(n) || n < min || n > max) throw new Error(t("{nom} doit etre un entier entre {min} et {max}.", { nom: t(nom), min, max }));
    return n;
  };
  formulairePage(conteneur, t("Modifier la ruche"), [
    champ(t("Identifiant"), identifiant), champ(t("Type"), type), champ(t("Statut"), statut), champ(t("Format"), format), champ(t("Cadres"), cadres),
    champ(t("Annee de marquage de la reine"), marquage), champ(t("Date de mise en place"), miseEnPlace), champ(t("Race"), race), champ(t("Provenance"), provenance),
    el("fieldset", { class: "m-champ" }, el("legend", {}, t("Materiel present")),
      cases.map(([, saisie, libelle]) => el("label", { class: "m-case" }, saisie, el("span", {}, libelle))))], t("Enregistrer"), async () => {
    if (!identifiant.value.trim()) throw new Error(t("l'identifiant est obligatoire."));
    await requete(`/ruches/${encodeURIComponent(rucheId)}`, { method: "PUT", body: {
      identifiant_personnalise: identifiant.value.trim(), rucher_id: r.rucher_id, is_at_atelier: r.is_at_atelier, atelier_id: r.atelier_id,
      ref_type_ruche_id: type.value || null, ref_statut_ruche_id: statut.value || null, format_ruche: format.value || null,
      nombre_cadres: entier(cadres, "Cadres", 0, 100), reine_annee_marquage: entier(marquage, "L'annee de marquage", 1900, 2100),
      reine_date_mise_en_place: miseEnPlace.value || null, reine_race: race.value.trim() || null, reine_provenance: provenance.value.trim() || null,
      ...Object.fromEntries(cases.map(([cle, saisie]) => [cle, saisie.checked])),
    } });
  });
}

enregistrerEcran("modifier-ruche", { rendre: rendreModifier });
enregistrerEcran("fiche-ruche", { maitres: ["rucher"], rendre: rendreFiche });
