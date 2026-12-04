// Ecran Fiche ruche : resume, visites et reine, plus le panneau d'actions.
import { requete } from "../noyau/http.js";
import { QUEEN_ORIGIN_LABELS, TAG_CATALOG } from "../state.js";
import { classeNiveau } from "./couleurs.js";
import { champ, confirmer, formulairePage, select } from "./formulaires.js";
import { enregistrerEcran, pousser, retour } from "./routeur.js";
import { ouvrirTransvasement } from "./transvasement.js";
import { carteTraitements } from "./traitements.js";
import { favorisTags } from "../noyau/tags.js";
import { pastilleTag } from "./tags-couleurs.js";
import { boutonRetour, el, notice, ouvrirPanneau } from "./ui.js";

const SVG = "http://www.w3.org/2000/svg";
const LIBELLES = {
  couvain: { faible: "Faible", normal: "Normal", excellent: "Excellent" },
  reserves: { critique: "Critique", correct: "Correct", abondant: "Abondant" },
};
const NOMS_MATERIEL = { plancher: "Plancher", corps: "Corps", couvre_cadre: "Couvre-cadre", toit: "Toit", partition: "Partition", grille: "Grille a reine", nourrisseur: "Nourrisseur", cadres: "Cadres", hausses: "Hausses" };

const dateCourte = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const joursDepuis = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));

// Regle d'alerte : reserves critiques, couvain faible, pas de ponte, reine non vue.
function carte(libelle, valeur, alerte, champ, brut) {
  return el("div", { class: `m-carte-etat${classeNiveau(champ, brut)}` },
    el("span", { class: "m-carte-libelle" }, libelle),
    el("strong", { class: classeNiveau(champ, brut).trim() }, valeur),
    valeur !== "-" && el("span", {
      class: `m-pastille ${alerte ? "m-pastille-alerte" : "m-pastille-ok"}`, role: "img", "aria-label": alerte ? "A surveiller" : "Correct",
    }, alerte ? "!" : "ok"));
}

function carteDerniere(visite) {
  if (!visite) return el("div", { class: "m-carte-derniere" }, el("strong", {}, "Aucune visite"), el("span", {}, "Visitez la ruche pour voir son etat ici."));
  const jours = joursDepuis(visite.date_visite);
  return el("div", { class: "m-carte-derniere" },
    el("span", { class: "m-carte-libelle" }, "Derniere visite"),
    el("strong", {}, jours === 0 ? "Aujourd'hui" : `Il y a ${jours} jour${jours > 1 ? "s" : ""}`),
    el("span", {}, dateCourte(visite.date_visite)),
    visite.note_texte && el("p", { class: "m-note-texte" }, visite.note_texte));
}

// Tags : un tag pose a la main se retire d'un appui ; un tag derive (a surveiller, atelier) est seulement affiche.
function carteTags(tags, retirer, ajouter) {
  return el("div", { class: "m-fiche-tags" }, tags.map((t) => (t.source === "derive"
    ? pastilleTag(t.libelle)
    : el("button", { type: "button", class: `${pastilleTag(t.libelle).className} m-tag-bouton`, "aria-label": `Retirer ${t.libelle}`, onclick: () => retirer(t) }, `${t.libelle} x`))),
  el("button", { type: "button", class: "m-tag m-tag-bouton m-tag-ajout", onclick: ajouter }, "+ Tag"));
}

function courbe(visites) {
  const annee = new Date().getFullYear();
  const points = visites.filter((v) => v.nombre_cadres_couvain != null && new Date(v.date_visite).getFullYear() === annee)
    .sort((a, b) => new Date(a.date_visite) - new Date(b.date_visite));
  const boite = el("div", { class: "m-courbe" }, el("span", { class: "m-carte-libelle" }, `Cadres de couvain ${annee}`));
  if (points.length < 2) {
    boite.append(el("p", { class: "m-hint-doux" }, points.length ? "Une seule mesure cette annee." : "Pas encore de mesure cette annee."));
    return boite;
  }
  const L = 300; const H = 130; const gauche = 30; const droite = 10; const haut = 18; const bas = 24;
  const t0 = new Date(points[0].date_visite).getTime();
  const dt = (new Date(points[points.length - 1].date_visite).getTime() - t0) || 1;
  // Graduations entieres (4 intervalles au plus) ; le maximum de l'axe est arrondi au pas superieur.
  const pas = Math.max(1, Math.ceil(Math.max(...points.map((v) => v.nombre_cadres_couvain), 1) / 4));
  const max = pas * Math.ceil(Math.max(...points.map((v) => v.nombre_cadres_couvain), 1) / pas);
  const xDe = (t) => gauche + ((t - t0) / dt) * (L - gauche - droite);
  const yDe = (n) => H - bas - (n / max) * (H - bas - haut);
  const xy = points.map((v) => [xDe(new Date(v.date_visite).getTime()), yDe(v.nombre_cadres_couvain)]);
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${L} ${H}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Cadres de couvain : de ${points[0].nombre_cadres_couvain} a ${points[points.length - 1].nombre_cadres_couvain}`);
  const ligne = document.createElementNS(SVG, "polyline");
  ligne.setAttribute("points", xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
  ligne.setAttribute("class", "m-courbe-ligne");
  const trait = (x1, y1, x2, y2) => {
    const l = document.createElementNS(SVG, "line");
    for (const [k, v] of Object.entries({ x1, y1, x2, y2, class: "m-courbe-axe" })) l.setAttribute(k, v);
    return l;
  };
  const texte = (x, y, contenu, ancre, classe = "m-courbe-texte") => {
    const t = document.createElementNS(SVG, "text");
    for (const [k, v] of Object.entries({ x, y, "text-anchor": ancre, class: classe })) t.setAttribute(k, v);
    t.textContent = contenu;
    return t;
  };
  svg.append(trait(gauche, haut, gauche, H - bas), trait(gauche, H - bas, L - droite, H - bas));
  // Ordonnee : 0 et le maximum (entiers). Abscisse : 3 a 5 dates jj/mm reparties dans la periode.
  for (let n = 0; n <= max; n += pas) {
    if (n > 0) { const g = trait(gauche, yDe(n), L - droite, yDe(n)); g.setAttribute("class", "m-courbe-grille"); svg.append(g); }
    svg.append(texte(gauche - 4, yDe(n) + 3.5, String(n), "end"));
  }
  svg.append(texte(2, 9, "cadres", "start", "m-courbe-texte m-courbe-titre"));
  const nbDates = Math.min(5, Math.max(3, points.length));
  const jjmm = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
  for (let i = 0; i < nbDates; i++) {
    const t = t0 + (dt * i) / (nbDates - 1);
    svg.append(texte(xDe(t), H - bas + 13, jjmm(t), i === 0 ? "start" : i === nbDates - 1 ? "end" : "middle"));
  }
  svg.append(ligne);
  for (const [i, [x, y]] of xy.entries()) {
    const pt = document.createElementNS(SVG, "circle");
    const info = document.createElementNS(SVG, "title");
    info.textContent = `${jjmm(points[i].date_visite)} : ${points[i].nombre_cadres_couvain} cadres de couvain`;
    pt.append(info);
    pt.setAttribute("cx", x.toFixed(1));
    pt.setAttribute("cy", y.toFixed(1));
    pt.setAttribute("r", "4");
    pt.setAttribute("class", "m-courbe-point");
    svg.append(pt);
  }
  boite.append(svg);
  return boite;
}

const dateNumerique = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
const ATELIER = "Atelier";
function libelleMouvement(m) {
  const origine = m.rucher_origine_nom || ATELIER;
  const destination = m.rucher_destination_nom || ATELIER;
  if (m.type_mouvement === "creation") return m.rucher_destination_nom ? `Creation dans ${destination}` : "Creation a l'atelier";
  if (m.type_mouvement === "vers_atelier") return "Mise a l'atelier";
  if (m.type_mouvement === "demontage") return "Demontage";
  return `${origine} -> ${destination}`;
}
const ligneMouvement = (m) => el("li", { class: "m-mouvement" }, el("strong", {}, dateNumerique(m.date_mouvement)), el("span", {}, libelleMouvement(m)));

function carteMouvements(mouvements) {
  const corps = mouvements.length
    ? [el("ul", { class: "m-mouvements" }, mouvements.slice(0, 5).map(ligneMouvement)),
      mouvements.length > 5 && el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: () => ouvrirPanneau({
        titre: "Historique des deplacements", contenu: el("ul", { class: "m-mouvements" }, mouvements.map(ligneMouvement)),
      }) }, "Tout voir")]
    : [el("p", { class: "m-hint-doux" }, "Aucun deplacement enregistre.")];
  return el("div", { class: "m-carte-materiel m-carte-mouvements" }, el("span", { class: "m-carte-libelle" }, "Historique des deplacements"), ...corps.filter(Boolean));
}

function resume(fiche, visites, retirerTag, ajouterTag, mouvements, traitements) {
  const v = visites[0] || null;
  const oui = (x) => (x == null ? "-" : x ? "Oui" : "Non");
  const grille = el("div", { class: "m-grille-etat" },
    carte("Couvain", v?.etat_couvain ? LIBELLES.couvain[v.etat_couvain] : "-", v?.etat_couvain === "faible", "etat_couvain", v?.etat_couvain),
    carte("Reserves", v?.reserves_nourriture ? LIBELLES.reserves[v.reserves_nourriture] : "-", v?.reserves_nourriture === "critique", "reserves_nourriture", v?.reserves_nourriture),
    carte("Reine", v?.reine_vue == null ? "-" : v.reine_vue ? "Vue" : "Non vue", v?.reine_vue === false, "reine_vue", v?.reine_vue),
    carte("Ponte", oui(v?.presence_ponte), v?.presence_ponte === false, "presence_ponte", v?.presence_ponte),
    carte("Cadres", v?.nombre_cadres_total == null ? "-" : `${v.nombre_cadres_couvain ?? 0} / ${v.nombre_cadres_total}`, false),
    carte("Hausses", oui(v?.hausse_presente), false));
  const materiel = Object.entries(fiche.materiel || {});
  return [carteDerniere(v), carteTags(fiche.ruche.tags || [], retirerTag, ajouterTag), grille, courbe(visites),
    el("div", { class: "m-carte-materiel" }, el("span", { class: "m-carte-libelle" }, "Materiel"),
      materiel.length
        ? el("p", {}, materiel.map(([k, n]) => `${NOMS_MATERIEL[k] || k} ${n}`).join(" · "))
        : el("p", { class: "m-hint-doux" }, "Aucun element renseigne.")),
    carteTraitements(traitements), carteMouvements(mouvements)];
}

function listeVisites(visites) {
  if (!visites.length) return [el("p", { class: "m-hint-doux" }, "Aucune visite enregistree.")];
  return visites.map((v) => {
    const morceaux = [["note_ruche", v.note_ruche, v.note_ruche != null && `Note ${v.note_ruche}/5`],
      ["etat_couvain", v.etat_couvain, v.etat_couvain && `Couvain ${LIBELLES.couvain[v.etat_couvain]}`],
      ["reserves_nourriture", v.reserves_nourriture, v.reserves_nourriture && `Reserves ${LIBELLES.reserves[v.reserves_nourriture]}`]].filter((m) => m[2]);
    const resumeVisite = morceaux.length ? el("span", {}, morceaux.flatMap(([champ, brut, texte], i) => [i > 0 && " · ",
      el("b", { class: classeNiveau(champ, brut).trim() }, texte)])) : (v.note_texte ? null : el("span", {}, "Visite"));
    return el("button", { type: "button", class: "m-visite-ligne", onclick: () => pousser("corriger-visite", { visiteId: v.id }) },
      el("strong", {}, dateCourte(v.date_visite)),
      resumeVisite,
      v.note_texte && el("p", { class: "m-note-texte" }, v.note_texte));
  });
}

function ongletReine(fiche, agir) {
  const r = fiche.reine_active;
  const boutons = el("div", { class: "m-reine-actions" },
    el("button", { type: "button", class: "m-bouton", onclick: () => agir("reine") }, "Changer de reine"),
    r && el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: () => agir("reine-modifier") }, "Modifier"));
  if (!r) return [el("p", { class: "m-hint-doux" }, "Aucune reine active."), boutons];
  return [el("div", { class: "m-reine" },
    el("strong", {}, `Reine ${new Date(r.date_mise_en_place).getFullYear()}`),
    el("span", {}, QUEEN_ORIGIN_LABELS[r.origine] || r.origine),
    el("span", {}, `En place depuis le ${dateCourte(r.date_mise_en_place)}`),
    r.race && el("span", {}, `Race ${r.race}`),
    r.provenance && el("span", {}, `Provenance ${r.provenance}`)), boutons];
}

// Demontage d'une ruche (confirmation puis POST) : vrai si fait.
async function demonterRuche(ruche) {
  const ok = await confirmer({
    titre: "Demonter la ruche ?", libelle: "Demonter", danger: true,
    texte: "Demonter la ruche ? Les elements reviennent dans le stock de l'Atelier, la reine active est terminee et la ruche sort de la liste. Ses visites et recoltes restent dans l'historique.",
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
  const termine = (message) => { panneau.fermer(); notice(message); rafraichir().catch((e) => notice(`Actualisation impossible : ${e.message}`, "erreur")); };
  const sous = (titre, ...contenu) => corps.replaceChildren(el("h3", { class: "m-sous-titre" }, titre), ...contenu);
  const ligne = (action, ...contenu) => el("button", { type: "button", class: "m-action", onclick: action }, ...contenu);
  const formulaire = (champs, libelle, envoyer) => {
    const indice = el("p", { class: "m-hint", role: "alert" });
    const bouton = el("button", { type: "submit", class: "m-bouton" }, libelle);
    const form = el("form", { class: "m-formulaire", novalidate: true }, champs, bouton, indice);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      indice.textContent = "";
      bouton.disabled = true;
      try {
        await envoyer();
        bouton.disabled = false;
      } catch (erreur) {
        indice.textContent = `Impossible : ${erreur.message}`;
        bouton.disabled = false;
      }
    });
    return form;
  };

  // Tags geres ailleurs (type et format de la ruche : ecran Modifier) : non proposes ici.
  const FAMILLES_EXCLUES = new Set(["Type de ruche", "Format"]);
  const menuTag = () => {
    const actifs = new Set((ruche.tags || []).map((t) => t.libelle.toLowerCase()));
    const exclus = new Set(TAG_CATALOG.filter((g) => FAMILLES_EXCLUES.has(g.category)).flatMap((g) => g.tags));
    const vus = new Set();
    const libres = (tags) => tags.filter((t) => !exclus.has(t) && !actifs.has(t) && !vus.has(t) && vus.add(t));
    const familles = [["Favoris", libres(favorisTags())],
      ...TAG_CATALOG.filter((g) => !FAMILLES_EXCLUES.has(g.category)).map((g) => [g.category, libres(g.tags)])].filter(([, tags]) => tags.length);
    const choisis = new Set();
    const bouton = el("button", { type: "submit", class: "m-bouton", disabled: true }, "Ajouter (0)");
    const maj = () => { bouton.textContent = `Ajouter (${choisis.size})`; bouton.disabled = choisis.size === 0 && !saisie.value.trim(); };
    const saisie = el("input", { id: "m-tag-saisie", type: "text", autocomplete: "off", placeholder: "ex. a nourrir, essaimage" });
    saisie.addEventListener("input", maj);
    const pastille = (libelle) => {
      const b = el("button", { type: "button", class: `${pastilleTag(libelle).className} m-tag-choix`, "aria-pressed": "false", "data-tag": libelle }, libelle);
      b.addEventListener("click", () => {
        if (!choisis.delete(libelle)) choisis.add(libelle);
        b.setAttribute("aria-pressed", String(choisis.has(libelle)));
        maj();
      });
      return b;
    };
    const indice = el("p", { class: "m-hint", role: "alert" });
    const autre = el("details", { class: "m-tag-autre" }, el("summary", {}, "Autre tag"), champ("Tags (separes par des virgules)", saisie));
    const form = el("form", { class: "m-formulaire", novalidate: true },
      familles.map(([nom, tags]) => el("fieldset", { class: "m-tags-groupe" }, el("legend", {}, nom), el("div", { class: "m-tags-pastilles" }, tags.map(pastille)))),
      autre, bouton, indice);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      indice.textContent = "";
      const libres2 = saisie.value.split(",").map((l) => l.trim()).filter(Boolean);
      const labels = [...new Map([...choisis, ...libres2].map((l) => [l.toLowerCase(), l])).values()].filter((l) => !actifs.has(l.toLowerCase()));
      if (!labels.length) { indice.textContent = "Impossible : choisissez un tag ou saisissez-en un."; return; }
      bouton.disabled = true;
      try {
        for (const libelle of labels) await requete(`/ruches/${encodeURIComponent(ruche.id)}/tags`, { method: "POST", body: { libelle } });
        termine(labels.length > 1 ? "Tags ajoutes." : "Tag ajoute.");
      } catch (erreur) {
        indice.textContent = `Impossible : ${erreur.message}`;
        bouton.disabled = false;
      }
    });
    sous("Ajouter un tag", form);
  };

  const menuDeplacer = async (serviceSeul = false) => {
    const ruchers = (await requete("/ruchers")).filter((r) => r.id !== ruche.rucher_id);
    if (serviceSeul && !ruchers.length) { sous("Mettre en service", el("p", { class: "m-hint-doux" }, "Creez d'abord un rucher.")); return; }
    const cible = el("select", { id: "m-deplacer-cible" }, !serviceSeul && [el("option", { value: "atelier" }, "Atelier : stocker telle quelle"),
      el("option", { value: "demonter" }, "Atelier : demonter (elements remis en stock)")],
    ruchers.map((r) => el("option", { value: r.id }, r.nom)));
    sous(serviceSeul ? "Mettre en service" : "Deplacer", el("p", { class: "m-intro" }, `Depuis ${fiche.rucher_nom || "Atelier"}.`),
      formulaire([champ(serviceSeul ? "Rucher" : "Vers", cible)], serviceSeul ? "Mettre en service" : "Deplacer", async () => {
        const destination = cible.value;
        if (destination === "demonter") {
          if (!await demonterRuche(ruche)) return;
          panneau.fermer();
          retour();
          notice("Ruche demontee, elements remis en stock.");
          return;
        }
        await requete("/ruches/move", { method: "POST", body: {
          ruche_ids: [ruche.id], target_rucher_id: destination === "atelier" ? null : destination, move_to_atelier: destination === "atelier",
        } });
        termine(serviceSeul ? "Ruche mise en service." : "Ruche deplacee.");
      }));
  };

  const menuReine = () => {
    const date = el("input", { id: "m-reine-date", type: "date", value: new Date().toISOString().slice(0, 10) });
    const origine = el("select", { id: "m-reine-origine" }, Object.entries(QUEEN_ORIGIN_LABELS).map(([v, t]) => el("option", { value: v }, t)));
    const race = el("input", { id: "m-reine-race", type: "text", maxlength: "100", autocomplete: "off" });
    sous("Changer de reine", el("p", { class: "m-intro" }, "La reine active est remplacee, son historique est conserve."),
      formulaire([champ("Date de mise en place", date), champ("Origine", origine), champ("Race", race)], "Remplacer la reine", async () => {
        if (!date.value) throw new Error("la date est obligatoire.");
        await requete(`/ruches/${encodeURIComponent(ruche.id)}/reines`, { method: "POST", body: {
          date_mise_en_place: `${date.value}T00:00:00Z`, origine: origine.value, race: race.value.trim() || null, provenance: null,
        } });
        termine("Reine remplacee.");
      }));
  };

  const menuReineModifier = () => {
    const r = fiche.reine_active;
    const origine = el("select", { id: "m-reine-origine" }, Object.entries(QUEEN_ORIGIN_LABELS).map(([v, t]) => el("option", { value: v, selected: v === r.origine }, t)));
    const date = el("input", { id: "m-reine-date", type: "date", value: String(r.date_mise_en_place).slice(0, 10) });
    const race = el("input", { id: "m-reine-race", type: "text", maxlength: "100", autocomplete: "off", value: r.race ?? "" });
    const provenance = el("input", { id: "m-reine-provenance", type: "text", maxlength: "150", autocomplete: "off", value: r.provenance ?? "" });
    sous("Modifier la reine", formulaire([champ("Date de mise en place", date), champ("Origine", origine), champ("Race", race), champ("Provenance", provenance)], "Enregistrer", async () => {
      if (!date.value) throw new Error("la date est obligatoire.");
      await requete(`/ruches/${encodeURIComponent(ruche.id)}/reines/${encodeURIComponent(r.id)}`, { method: "PUT", body: {
        date_mise_en_place: `${date.value}T00:00:00Z`, origine: origine.value, race: race.value.trim() || null, provenance: provenance.value.trim() || null,
      } });
      termine("Reine modifiee.");
    }));
  };

  corps.append(ligne(menuTag, "Ajouter un tag"), ligne(() => { menuDeplacer().catch((e) => notice(`Deplacement impossible : ${e.message}`, "erreur")); }, "Deplacer"), ligne(menuReine, "Changer de reine"),
    ligne(() => { panneau.fermer(); ouvrirTransvasement(ruche, { surValide: () => rafraichir() }).catch((e) => notice(`Transvasement impossible : ${e.message}`, "erreur")); }, "Transvaser"),
    ligne(() => { panneau.fermer(); pousser("traiter", { rucheId: ruche.id }); }, "Traiter cette ruche"),
    ligne(() => { panneau.fermer(); pousser("modifier-ruche", { rucheId: ruche.id }); }, "Modifier la ruche"));
  panneau = ouvrirPanneau({ titre: "Actions de la ruche", contenu: corps });
  if (depart === "tag") menuTag();
  else if (depart === "reine") menuReine();
  else if (depart === "reine-modifier" && fiche.reine_active) menuReineModifier();
  else if (depart === "service") menuDeplacer(true).catch((e) => notice(`Deplacement impossible : ${e.message}`, "erreur"));
}

async function rendreFiche(conteneur, { rucheId }) {
  const id = encodeURIComponent(rucheId);
  // La fiche ne porte que les tags poses a la main : /ruches/{id}/tags ajoute les tags derives (a surveiller, atelier).
  const charger = async () => {
    const [fiche, visites, tags, mouvements, traitements] = await Promise.all([
      requete(`/statistiques/fiche-ruche?ruche_id=${id}`), requete(`/visites?ruche_id=${id}`), requete(`/ruches/${id}/tags`),
      requete(`/ruches/${id}/mouvements`), requete(`/traitements?ruche_id=${id}`),
    ]);
    fiche.ruche.tags = tags;
    return [fiche, visites, mouvements, traitements];
  };
  const [[fiche0, visites0, mouvements0, traitements0], types] = await Promise.all([charger(), requete("/references/type-ruche")]);
  let fiche = fiche0;
  let visites = visites0;
  let mouvements = mouvements0;
  let traitements = traitements0;
  const type = types.find((t) => t.id === fiche.ruche.ref_type_ruche_id)?.libelle;
  const zoneContenu = el("div", { class: "m-fiche-contenu", role: "tabpanel" });
  const retirerTag = async (tag) => {
    if (!await confirmer({ titre: `Retirer le tag ${tag.libelle} ?`, texte: `Retirer le tag ${tag.libelle} ?`, libelle: "Retirer" })) return;
    try {
      await requete(`/ruches/${encodeURIComponent(rucheId)}/tags/${encodeURIComponent(tag.id)}`, { method: "DELETE" });
      notice("Tag retire.");
      await rafraichir();
    } catch (erreur) {
      notice(`Retrait impossible : ${erreur.message}`, "erreur");
    }
  };
  const agir = (depart) => ouvrirActions(fiche, rafraichir, depart);
  const rendus = [() => resume(fiche, visites, retirerTag, () => agir("tag"), mouvements, traitements), () => listeVisites(visites), () => ongletReine(fiche, agir)];
  let actif = 0;
  const boutons = ["Resume", "Visites", "Reine"].map((nom, i) => el("button", {
    type: "button", role: "tab", class: "m-segment", onclick: () => afficherOnglet(i),
  }, nom));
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
    lieu.textContent = "Atelier";
    const r = fiche.ruche;
    const elements = MATERIEL.filter(([cle]) => r[cle]).map(([, libelle]) => libelle);
    const demonter = async () => {
      try {
        if (!await demonterRuche(r)) return;
        retour();
        notice("Ruche demontee, elements remis en stock.");
      } catch (erreur) {
        notice(`Demontage impossible : ${erreur.message}`, "erreur");
      }
    };
    conteneur.append(boutonRetourFiche(), el("h1", { class: "m-titre-fiche" }, `Ruche ${identifiant}`), lieu,
      el("div", { class: "m-carte-materiel" }, el("span", { class: "m-carte-libelle" }, "Materiel"),
        el("p", {}, `Format ${r.format_ruche || "non renseigne"} · Cadres ${r.nombre_cadres ?? "-"}`),
        el("p", {}, elements.length ? elements.join(" · ") : "Aucun element renseigne.")),
      el("div", { class: "m-actions-atelier" },
        el("button", { type: "button", class: "m-bouton", onclick: () => ouvrirActions(fiche, async () => retour(), "service") }, "Mettre en service"),
        el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: () => pousser("modifier-ruche", { rucheId }) }, "Modifier"),
        el("button", { type: "button", class: "m-bouton m-bouton-second", onclick: demonter }, "Demonter")));
    return;
  }
  conteneur.append(
    el("div", { class: "m-fiche-tete" }, boutonRetour(),
      el("button", { type: "button", class: "m-rond", "aria-label": "Plus d'actions sur la ruche", onclick: () => ouvrirActions(fiche, rafraichir) }, "…")),
    el("h1", { class: "m-titre-fiche" }, `Ruche ${identifiant}`),
    lieu,
    el("div", { class: "m-segments", role: "tablist" }, boutons),
    zoneContenu,
    el("button", { type: "button", class: "m-bouton m-flottant m-principal m-verre", onclick: () => pousser("visite", { rucheId }) }, `Visiter la ruche ${identifiant}`));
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
  const formats = FORMATS.some(([v]) => v === (r.format_ruche || "")) ? FORMATS : [...FORMATS, [r.format_ruche, r.format_ruche]];
  const identifiant = texte("m-mod-identifiant", r.identifiant_personnalise, 100);
  const type = select("m-mod-type", [["", "Non renseigne"], ...types.map((t) => [t.id, t.libelle])], r.ref_type_ruche_id || "");
  const statut = select("m-mod-statut", [["", "Non renseigne"], ...statuts.map((t) => [t.id, t.libelle])], r.ref_statut_ruche_id || "");
  const format = select("m-mod-format", formats, r.format_ruche || "");
  const cadres = nombre("m-mod-cadres", r.nombre_cadres);
  const marquage = nombre("m-mod-marquage", r.reine_annee_marquage);
  const miseEnPlace = el("input", { id: "m-mod-mise-en-place", type: "date", value: r.reine_date_mise_en_place ?? "" });
  const race = texte("m-mod-race", r.reine_race, 100);
  const provenance = texte("m-mod-provenance", r.reine_provenance, 150);
  const cases = MATERIEL.map(([cle, libelle]) => [cle, el("input", { type: "checkbox", id: `m-mod-${cle}`, checked: Boolean(r[cle]) }), libelle]);
  const entier = (saisie, nom, min, max) => {
    if (saisie.value.trim() === "") return null;
    const n = Number(saisie.value);
    if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${nom} doit etre un entier entre ${min} et ${max}.`);
    return n;
  };
  formulairePage(conteneur, "Modifier la ruche", [
    champ("Identifiant", identifiant), champ("Type", type), champ("Statut", statut), champ("Format", format), champ("Cadres", cadres),
    champ("Annee de marquage de la reine", marquage), champ("Date de mise en place", miseEnPlace), champ("Race", race), champ("Provenance", provenance),
    el("fieldset", { class: "m-champ" }, el("legend", {}, "Materiel present"),
      cases.map(([, saisie, libelle]) => el("label", { class: "m-case" }, saisie, el("span", {}, libelle))))], "Enregistrer", async () => {
    if (!identifiant.value.trim()) throw new Error("l'identifiant est obligatoire.");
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
