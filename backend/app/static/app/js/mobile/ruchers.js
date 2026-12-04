// Ecrans Ruchers (onglet), Rucher, modification, creation de rucher et de ruche.
import { requete } from "../noyau/http.js";
import { allerOnglet, enregistrerEcran, pousser, remplacer } from "./routeur.js";
import { lancerTournee } from "./tournee.js";
import { boutonRetour, el, grandTitre, notice, ouvrirPanneau } from "./ui.js";
import { champ, confirmer, formulairePage, select } from "./formulaires.js";
import { ouvrirCreationRuches } from "./creation.js";
import { ouvrirImport } from "./import.js";
import { state } from "../state.js";
import { pastilleTag } from "./tags-couleurs.js";
import { ouvrirHistoriqueTraitements } from "./traitements.js";

const TERRAINS = ["plaine", "bocage", "montagne", "foret", "ville", "littoral", "autre"];
const auTerrain = (ruche) => !ruche.is_at_atelier;
export const estMorte = (ruche) => (ruche.tags || []).some((t) => t.libelle === "colonie morte");

function compter(n, mot) {
  return `${n} ${mot}${n > 1 ? "s" : ""}`;
}

const pluriel = (n, singulier, pluralise) => (n > 1 ? pluralise : singulier);
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const valeurOuTiret = (v, formater) => (v === null || v === undefined ? "-" : formater(v));
const arrondi = (v) => String(Math.round(v * 10) / 10);
// Ferme un panneau et attend son retour d'historique (asynchrone) : sinon il refermerait le panneau suivant.
function fermerPuisAttendre(panneau) {
  return new Promise((resoudre) => {
    const fin = () => { clearTimeout(delai); window.removeEventListener("popstate", fin); resoudre(); };
    const delai = setTimeout(fin, 500);
    window.addEventListener("popstate", fin);
    panneau.fermer();
  });
}

async function rendreRuchers(conteneur) {
  const [ruchers, toutes] = await Promise.all([requete("/ruchers"), requete("/ruches")]);
  const ruches = toutes.filter(auTerrain);
  const comptes = {};
  for (const ruche of ruches) if (ruche.rucher_id && !estMorte(ruche)) comptes[ruche.rucher_id] = (comptes[ruche.rucher_id] || 0) + 1;
  conteneur.append(grandTitre("Ruchers"),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => pousser("creer-rucher") }, "Nouveau rucher"),
    el("button", { type: "button", class: "m-bouton m-pleine", onclick: () => ouvrirCreationRuches() }, "Creer des ruches en nombre"),
    el("button", { type: "button", class: "m-bouton m-pleine", id: "m-import-ouvrir", disabled: !state.isPremium, onclick: ouvrirImport },
      state.isPremium ? "Importer un tableur" : "Importer un tableur : Fonction Premium"),
    el("div", { class: "m-liste" }, ruchers.map((r) => el("button", {
      type: "button", class: "m-rucher-ligne", onclick: () => pousser("rucher", { rucherId: r.id }),
    }, el("strong", {}, r.nom), el("span", {}, compter(comptes[r.id] || 0, "ruche"))))));
}

function carteStat(libelle, valeur) {
  return el("div", { class: "m-carte-etat" }, el("span", { class: "m-carte-libelle" }, libelle), el("strong", {}, valeur));
}

function carteListe(titre, lignes) {
  return el("div", { class: "m-carte" }, el("span", { class: "m-carte-libelle" }, titre),
    lignes.length ? lignes.map((l) => el("p", {}, l)) : el("p", { class: "m-hint" }, "-"));
}

function sectionStatistiques(s) {
  return el("section", { class: "m-formulaire" }, el("h2", { class: "m-panneau-titre" }, "Statistiques de l'annee"),
    el("div", { class: "m-grille-etat" },
      carteStat("Ruches actives", String(s.ruches_actives)),
      carteStat("Visitees", `${s.ruches_visitees_periode}/${s.ruches_actives}`),
      carteStat("Visites", String(s.visites_periode)),
      carteStat("Note moyenne", valeurOuTiret(s.note_moyenne, (v) => `${arrondi(v)}/5`)),
      carteStat("Couvain moyen", valeurOuTiret(s.couvain_moyen, (v) => `${Math.round(v * 100)} %`)),
      carteStat("Reines actives", String(s.reines_actives)),
      carteStat("Age moyen des reines", valeurOuTiret(s.age_moyen_reines, (v) => `${arrondi(v)} an${v >= 2 ? "s" : ""}`)),
      carteStat("Reines de 2 ans et plus", String(s.reines_plus_2_ans)),
      carteStat("Miel recolte", `${arrondi(s.miel_total_kg)} kg`)),
    carteListe("Miel par ruche", s.miel_par_ruche.map((m) => `${m.identifiant_personnalise} : ${arrondi(m.poids_total_kg)} kg`)),
    carteListe("Ruches a surveiller", s.surveillance.map((r) => `${r.identifiant_personnalise} : ${r.motifs.join(", ")}`)));
}

// Tags de la tuile : 3 pastilles au plus, puis "+N".
function pastillesLigne(ruche) {
  const tags = (ruche.tags || []).map((t) => t.libelle);
  if (!tags.length) return null;
  return el("span", { class: "m-tuile-tags" }, " · ", tags.slice(0, 3).map((l) => pastilleTag(l, "m-tag-mini")),
    tags.length > 3 && el("span", { class: "m-tag m-tag-neutre m-tag-mini" }, `+${tags.length - 3}`));
}

const CLE_TRI = "beevarium.tri-ruches";
const comparerId = (a, b) => a.identifiant_personnalise.localeCompare(b.identifiant_personnalise, "fr", { numeric: true });
function lireTri() {
  try { const v = localStorage.getItem(CLE_TRI); return ["identifiant", "visite", "surveiller"].includes(v) ? v : "identifiant"; } catch { return "identifiant"; }
}

async function rendreRucher(conteneur, { rucherId }) {
  const id = encodeURIComponent(rucherId);
  const [ruchers, brutes, stats, dernieres] = await Promise.all([
    requete("/ruchers"), requete(`/ruches?rucher_id=${id}`), requete(`/statistiques/fiche-rucher?rucher_id=${id}`),
    requete(`/statistiques/dernieres-visites?rucher_id=${id}`)]);
  const ruches = brutes.filter(auTerrain);
  const rucher = ruchers.find((r) => r.id === rucherId);
  // Derniere visite par ruche (une ligne par ruche) ; sans visite : 0.
  const derniere = new Map(dernieres.map((v) => [v.ruche_id, Date.parse(v.date_visite)]));
  const aSurveiller = new Set(stats.surveillance.map((s) => s.ruche_id));
  let tri = lireTri();
  // Colonies mortes toujours en fin de liste ; puis le tri choisi, a egalite l'ordre naturel des identifiants.
  const ordonner = () => [...ruches].sort((a, b) => estMorte(a) - estMorte(b)
    || (tri === "visite" ? (derniere.get(a.id) || 0) - (derniere.get(b.id) || 0) : 0)
    || (tri === "surveiller" ? aSurveiller.has(b.id) - aSurveiller.has(a.id) : 0)
    || comparerId(a, b));
  let triees = ordonner();
  const choixTri = select("m-tri-ruches", [["identifiant", "Identifiant"], ["visite", "Derniere visite (la plus ancienne)"], ["surveiller", "A surveiller d'abord"]], tri);
  choixTri.addEventListener("change", () => {
    tri = choixTri.value;
    try { localStorage.setItem(CLE_TRI, tri); } catch { /* stockage indisponible : choix non garde */ }
    triees = ordonner();
    dessiner();
  });
  const choisies = new Set();
  let selection = false;
  const zone = el("div", { class: "m-formulaire" });

  const deplacer = () => {
    const ids = [...choisies];
    const n = ids.length;
    const cible = select("m-selection-cible", [["atelier", "Atelier : stocker telle quelle"],
      ["demonter", "Atelier : demonter (elements remis en stock)"],
      ...ruchers.filter((r) => r.id !== rucherId).map((r) => [r.id, r.nom])]);
    const valider = el("button", { type: "button", class: "m-bouton m-pleine" }, "Deplacer vers cette destination");
    const panneau = ouvrirPanneau({ titre: "Deplacer", contenu: el("div", { class: "m-confirmation" },
      el("p", { class: "m-intro" }, `${n} ${pluriel(n, "ruche selectionnee", "ruches selectionnees")}.`), champ("Vers", cible), valider) });
    valider.addEventListener("click", async () => {
      const destination = cible.value;
      await fermerPuisAttendre(panneau);
      try {
        if (destination === "demonter") {
          const ok = await confirmer({
            titre: "Demonter", libelle: "Demonter", danger: true,
            texte: `Demonter ${n} ${pluriel(n, "ruche", "ruches")} ? Les elements reviennent dans le stock de l'Atelier, la reine active est terminee et la ruche sort de la liste. Ses visites et recoltes restent dans l'historique.`,
          });
          if (!ok) return;
          await requete("/ruches/demontage", { method: "POST", body: { ruche_ids: ids } });
          notice(`${n} ${pluriel(n, "ruche demontee", "ruches demontees")}, elements remis en stock.`);
        } else {
          await requete("/ruches/move", { method: "POST", body: {
            ruche_ids: ids, target_rucher_id: destination === "atelier" ? null : destination, move_to_atelier: destination === "atelier",
          } });
          notice(`${n} ${pluriel(n, "ruche deplacee", "ruches deplacees")}.`);
        }
        await remplacer("rucher", { rucherId });
      } catch (erreur) {
        notice(`Deplacement impossible : ${erreur.message}`, "erreur");
      }
    });
  };

  const dessiner = () => {
    const bouton = (texte, surClic, attrs = {}) => el("button", { type: "button", class: "m-bouton m-pleine", onclick: surClic, ...attrs }, texte);
    const actions = selection
      ? [el("p", { class: "m-intro" }, `${choisies.size} ${pluriel(choisies.size, "ruche selectionnee", "ruches selectionnees")}`),
        bouton("Deplacer", deplacer, { disabled: choisies.size === 0 }),
        el("button", { type: "button", class: "m-lien", onclick: () => { selection = false; choisies.clear(); dessiner(); } }, "Annuler")]
      : [bouton("Visiter une ruche", () => { void lancerTournee(rucherId); }),
        triees.length > 0 && bouton("Traiter le rucher", () => pousser("traiter", { rucherId }), { id: "m-traiter-rucher" }),
        bouton("Historique des traitements", () => { ouvrirHistoriqueTraitements({ rucher_id: rucherId }).catch((e) => notice(`Historique impossible : ${e.message}`, "erreur")); }, { id: "m-historique-traitements" })];
    const liste = el("div", { class: "m-liste" }, triees.map((r) => el("button", {
      type: "button", "data-sel": r.id, class: `m-ruche-ligne${estMorte(r) ? " m-morte" : ""}`, "aria-pressed": selection ? String(choisies.has(r.id)) : false,
      onclick: () => {
        if (!selection) { pousser("fiche-ruche", { rucheId: r.id }); return; }
        if (!choisies.delete(r.id)) choisies.add(r.id);
        dessiner();
      },
    }, el("strong", {}, selection && (choisies.has(r.id) ? "☑ " : "☐ "), r.identifiant_personnalise), pastillesLigne(r), estMorte(r) && el("span", {}, "Colonie morte"))));
    zone.replaceChildren(...actions.filter(Boolean), ...(triees.length > 1 ? [champ("Trier par", choixTri)] : []), liste);
  };
  dessiner();
  const ouvrirActions = () => {
    const action = (texte, suite) => el("button", { type: "button", class: "m-action", onclick: async () => { await fermerPuisAttendre(panneau); suite(); } }, texte);
    const panneau = ouvrirPanneau({ titre: "Actions du rucher", contenu: el("div", { class: "m-actions" },
      action("Nouvelle ruche", () => pousser("creer-ruche", { rucherId })),
      action("Ajouter des ruches", () => ouvrirCreationRuches({ rucherId })),
      action("Modifier le rucher", () => pousser("modifier-rucher", { rucherId })),
      triees.length > 0 && action("Selectionner des ruches", () => { selection = true; dessiner(); })) });
  };
  conteneur.append(el("div", { class: "m-fiche-tete" }, boutonRetour(),
    el("button", { type: "button", class: "m-rond", "aria-label": "Plus d'actions sur le rucher", onclick: ouvrirActions }, "…")),
    grandTitre(rucher?.nom || "Rucher"),
    ...(rucher && !rucher.commune ? [el("button", { type: "button", class: "m-lien", onclick: () => pousser("modifier-rucher", { rucherId }) }, "Ajouter la commune")] : []),
    el("p", { class: "m-intro" }, [rucher?.type_terrain, [rucher?.code_postal, rucher?.commune].filter(Boolean).join(" "), compter(ruches.length, "ruche")].filter(Boolean).join(" · ")),
    zone, sectionStatistiques(stats));
}

async function rendreModifierRucher(conteneur, { rucherId }) {
  const id = encodeURIComponent(rucherId);
  const rucher = await requete(`/ruchers/${id}`);
  // Un biotope hors liste (donnee ancienne) reste proposable pour ne pas etre remplace a l'enregistrement.
  const terrains = !rucher.type_terrain || TERRAINS.includes(rucher.type_terrain) ? TERRAINS : [...TERRAINS, rucher.type_terrain];
  const nom = el("input", { id: "m-rucher-nom", type: "text", maxlength: "150", autocomplete: "off", value: rucher.nom });
  const terrain = select("m-rucher-terrain", terrains.map((t) => [t, majuscule(t)]), rucher.type_terrain || "autre");
  const activite = select("m-rucher-activite", [["actif", "Actif"], ["inactif", "Inactif"]], rucher.statut_activite);
  const peuplement = select("m-rucher-peuplement", [["peuple", "Peuple"], ["vide", "Vide"]], rucher.statut_peuplement);
  const coordonnee = (idChamp, valeur) => el("input", { id: idChamp, type: "number", step: "any", inputmode: "decimal", value: valeur ?? "" });
  const commune = el("input", { id: "m-rucher-commune", type: "text", maxlength: "100", autocomplete: "off", value: rucher.commune || "" });
  const codePostal = el("input", { id: "m-rucher-code-postal", type: "text", maxlength: "10", autocomplete: "off", value: rucher.code_postal || "" });
  const latitude = coordonnee("m-rucher-latitude", rucher.latitude);
  const longitude = coordonnee("m-rucher-longitude", rucher.longitude);
  const lire = (saisie, libelle, borne) => {
    if (saisie.value.trim() === "") return null;
    const v = Number(saisie.value);
    if (!Number.isFinite(v) || Math.abs(v) > borne) throw new Error(`${libelle} doit etre comprise entre -${borne} et ${borne}.`);
    return v;
  };
  formulairePage(conteneur, "Modifier le rucher", [champ("Nom", nom), champ("Biotope", terrain), champ("Activite", activite),
    champ("Peuplement", peuplement), champ("Commune", commune), champ("Code postal", codePostal), champ("Latitude", latitude), champ("Longitude", longitude)], "Enregistrer", async () => {
    if (!nom.value.trim()) throw new Error("le nom est obligatoire.");
    await requete(`/ruchers/${id}`, { method: "PUT", body: {
      nom: nom.value.trim(), type_terrain: terrain.value, statut_activite: activite.value, statut_peuplement: peuplement.value,
      commune: commune.value.trim() || null, code_postal: codePostal.value.trim() || null,
      latitude: lire(latitude, "La latitude", 90), longitude: lire(longitude, "La longitude", 180),
    } });
  });
  conteneur.append(el("p", { class: "m-hint" }, "Les ruches du rucher restent en place apres modification."),
    el("button", { type: "button", class: "m-bouton m-bouton-alerte m-pleine", onclick: () => { void supprimerRucher(rucher); } }, "Supprimer le rucher"));
}

async function confirmerSuppression(rucher) {
  const ok = await confirmer({
    titre: "Supprimer le rucher", libelle: "Supprimer definitivement", danger: true,
    texte: `Le rucher ${rucher.nom} est vide. Confirmer sa suppression definitive ?`,
  });
  if (!ok) return;
  try {
    await requete(`/ruchers/${encodeURIComponent(rucher.id)}`, { method: "DELETE" });
  } catch (erreur) {
    notice(`Suppression impossible : ${erreur.message}`, "erreur");
    return;
  }
  await allerOnglet("ruchers");
  notice(`Rucher ${rucher.nom} supprime.`);
}

// Rucher vide : confirmation. Avec des ruches : transhumance d'abord (le serveur refuse sinon, 409).
async function supprimerRucher(rucher) {
  try {
    const [ruchers, brutes] = await Promise.all([requete("/ruchers"), requete(`/ruches?rucher_id=${encodeURIComponent(rucher.id)}`)]);
    const aDeplacer = brutes.filter(auTerrain).map((r) => r.id);
    if (aDeplacer.length === 0) { await confirmerSuppression(rucher); return; }
    const n = aDeplacer.length;
    const autres = ruchers.filter((r) => r.id !== rucher.id);
    const contenu = el("div", { class: "m-confirmation" },
      el("p", { class: "m-intro" }, `Ce rucher contient ${n} ${pluriel(n, "ruche", "ruches")}. Transhume-les vers un autre rucher avant de le supprimer : leur historique est conserve.`));
    const panneau = ouvrirPanneau({ titre: "Supprimer le rucher", contenu });
    if (autres.length === 0) {
      contenu.append(el("p", { class: "m-hint" }, "Cree d'abord un autre rucher pour y transhumer ces ruches."));
      return;
    }
    const cible = select("m-suppr-cible", autres.map((r) => [r.id, r.nom]));
    const valider = el("button", { type: "button", class: "m-bouton m-pleine" }, "Transhumer les ruches");
    contenu.append(champ("Vers", cible), valider);
    valider.addEventListener("click", async () => {
      valider.disabled = true;
      try {
        await requete("/ruches/move", { method: "POST", body: { ruche_ids: aDeplacer, target_rucher_id: cible.value, move_to_atelier: false } });
      } catch (erreur) {
        valider.disabled = false;
        notice(`Transhumance impossible : ${erreur.message}`, "erreur");
        return;
      }
      await fermerPuisAttendre(panneau);
      await confirmerSuppression(rucher);
    });
  } catch (erreur) {
    notice(`Suppression impossible : ${erreur.message}`, "erreur");
  }
}

function rendreCreerRucher(conteneur) {
  const nom = el("input", { id: "m-rucher-nom", type: "text", maxlength: "150", autocomplete: "off" });
  const terrain = select("m-rucher-terrain", TERRAINS.map((t) => [t, majuscule(t)]));
  const commune = el("input", { id: "m-rucher-commune", type: "text", maxlength: "100", autocomplete: "off" });
  const codePostal = el("input", { id: "m-rucher-code-postal", type: "text", maxlength: "10", autocomplete: "off" });
  formulairePage(conteneur, "Nouveau rucher", [champ("Nom", nom), champ("Terrain", terrain), champ("Commune (facultatif)", commune), champ("Code postal (facultatif)", codePostal)], "Creer le rucher", async () => {
    if (!nom.value.trim()) throw new Error("le nom est obligatoire.");
    await requete("/ruchers", { method: "POST", body: {
      nom: nom.value.trim(), type_terrain: terrain.value, statut_activite: "actif", statut_peuplement: "peuple",
      commune: commune.value.trim() || null, code_postal: codePostal.value.trim() || null,
    } });
  });
}

async function rendreCreerRuche(conteneur, { rucherId }) {
  const [types, statuts] = await Promise.all([requete("/references/type-ruche"), requete("/references/statut-ruche")]);
  const identifiant = el("input", { id: "m-ruche-identifiant", type: "text", maxlength: "100", autocomplete: "off" });
  const type = select("m-ruche-type", [["", "Non renseigne"], ...types.map((t) => [t.id, t.libelle])]);
  const statutActif = statuts.find((s) => s.libelle.toLowerCase() === "active")?.id || null;
  formulairePage(conteneur, "Nouvelle ruche", [champ("Identifiant", identifiant), champ("Type de ruche", type)], "Creer la ruche", async () => {
    if (!identifiant.value.trim()) throw new Error("l'identifiant est obligatoire.");
    await requete("/ruches", { method: "POST", body: {
      identifiant_personnalise: identifiant.value.trim(), ref_type_ruche_id: type.value || null, ref_statut_ruche_id: statutActif,
      rucher_id: rucherId, is_at_atelier: false, has_corps: true, has_toit: true, has_plancher: true,
    } });
  });
}

enregistrerEcran("ruchers", { onglet: true, rendre: rendreRuchers });
enregistrerEcran("rucher", { rendre: rendreRucher });
enregistrerEcran("modifier-rucher", { rendre: rendreModifierRucher });
enregistrerEcran("creer-rucher", { rendre: rendreCreerRucher });
enregistrerEcran("creer-ruche", { rendre: rendreCreerRuche });
