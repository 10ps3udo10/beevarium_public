// Visite de ruche en 4 etapes (Colonie, Cadres, Materiel, Notes), hors ligne compris.
import { listOfflineOperations, queueOfflineVisit } from "../noyau/file-visites.js";
import { requete } from "../noyau/http.js";
import { lireCopie } from "../lecture-cache.js";
import { dicteeDisponible, demarrerDictee, messageDictee } from "../natif-dictee.js";
import { state } from "../state.js";
import { favorisTags, suggestionsVisite } from "../noyau/tags.js";
import { construireVisite, deltaCadres, estVisiteVide } from "../noyau/visite.js";
import { analyserVisite } from "../noyau/visite-vocale.js";
import { classeNiveau } from "./couleurs.js";
import { enregistrerEcran, remplacer, retour } from "./routeur.js";
import { choisirRucheTournee, rucheSuivante, terminerTournee, tourneeCourante } from "./tournee.js";
import { ouvrirTransvasement } from "./transvasement.js";
import { maxCadres } from "./creation.js";
import { aDesPoints, listePoints, MAX_LIBRES, saisiePoints } from "./points.js";
import { suggestionsSuivi } from "../noyau/suggestions-visite.js";
import { el, notice } from "./ui.js";
import { formatDate, comparer, t } from "../noyau/i18n.js";

const ETAPES = ["Colonie", "Cadres", "Materiel", "Notes"];
const MATERIEL = [["corps", "Corps", "corps_present", "has_corps"], ["hausse", "Hausses", "hausse_presente", "has_hausse"],
  ["grille", "Grille a reine", "grille_a_reine_presente", "has_grille_a_reine"], ["nourrisseur", "Nourrisseur", "nourrisseur_present", "has_nourrisseur"],
  ["partition", "Partition", "partition_presente", "has_partition"], ["plancher", "Plancher", "plancher_present", "has_plancher"],
  ["toit", "Toit", "toit_present", "has_toit"]];

const NOTE_MAX = 2000;
const SVG = "http://www.w3.org/2000/svg";

// Dictee native (Premium, application avec modele) : `surTexte` recoit le texte final.
function creerDictee(surTexte) {
  const zone = el("div", { class: "m-dictee", hidden: true });
  const etat = el("p", { class: "m-hint-doux m-dictee-etat", "aria-live": "polite" });
  const dicter = el("button", { type: "button", class: "m-dictee-bouton m-dictee-dicter" }, iconeMicro(), t("Dicter la visite"));
  const arretBouton = el("button", { type: "button", class: "m-dictee-bouton m-dictee-arreter", hidden: true }, t("Arreter"));
  let arret = null;
  let partiel = "";
  let muet = false;
  let occupe = false;
  let veille = null;
  const afficherEcoute = () => {
    etat.textContent = muet ? t("Aucun son capte, verifiez le micro.") : `${t("Ecoute...")} ${partiel}`.trim();
  };
  const fin = (erreur) => {
    arret = null;
    occupe = false;
    clearInterval(veille);
    arretBouton.hidden = true;
    dicter.hidden = false;
    etat.textContent = erreur ? messageDictee(erreur) : "";
  };
  dicter.onclick = async () => {
    dicter.hidden = true;
    occupe = true;
    partiel = "";
    muet = false;
    afficherEcoute();
    try {
      // Noms des ruchers lus dans la copie prechargee (app.js), sans nouvel appel API.
      const ruchers = ((await lireCopie("/ruchers"))?.payload || []).map((r) => r.nom);
      arret = await demarrerDictee({
        ruchers,
        surPartiel: (texte) => { partiel = texte; if (arret) afficherEcoute(); },
        surSilence: (sansSon) => { muet = sansSon; if (arret) afficherEcoute(); },
        // Appel ou veille du telephone : ce qui etait deja reconnu est garde.
        surErreur: (e) => { const garde = partiel; fin(e); if (garde) surTexte(garde); },
      });
      arretBouton.hidden = false;
      // Visite quittee sans arreter : le micro ne doit pas rester ouvert.
      veille = setInterval(() => {
        if (zone.isConnected) return;
        const arreter = arret;
        fin();
        arreter?.().catch(() => {});
      }, 1000);
    } catch (erreur) { fin(erreur); }
  };
  arretBouton.onclick = async () => {
    const arreter = arret;
    if (!arreter) return;
    arretBouton.disabled = true;
    // Le texte final peut prendre quelques secondes : plus de partiel ni de second arret.
    arret = null;
    etat.textContent = t("Transcription...");
    try {
      const texte = await arreter();
      fin();
      if (texte) surTexte(texte);
      if (!texte && muet) afficherEcoute();
    } catch (erreur) { fin(erreur); }
    arretBouton.disabled = false;
  };
  zone.append(dicter, arretBouton, etat);
  if (state.isPremium) dicteeDisponible().then((ok) => { zone.hidden = !ok; });
  return { zone, enCours: () => occupe };
}

function iconeMicro() {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of ["M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z", "M5 11a7 7 0 0 0 14 0M12 18v3"]) {
    const trait = document.createElementNS(SVG, "path");
    trait.setAttribute("d", d);
    svg.append(trait);
  }
  return svg;
}

const dateCourte = (iso) => formatDate(iso, { day: "numeric", month: "short" });
const texteValeur = (v) => (v === true ? t("oui") : v === false ? t("non") : t(String(v)));

function question(libelle, rappel, ...contenu) {
  return el("div", { class: "m-question", role: "group", "aria-label": libelle },
    el("div", { class: "m-question-libelle" }, el("span", {}, libelle), rappel && el("small", {}, rappel)), ...contenu);
}

// Choix exclusifs ; toucher le choix selectionne revient a « non renseigne » (null).
function choix(options, lire, ecrire, { alerte, apres, champ } = {}) {
  const boutons = options.map(([valeur, texte]) => el("button", {
    type: "button", class: `m-choix${valeur === alerte ? " m-alerte" : ""}${champ ? classeNiveau(champ, valeur) : ""}`, "aria-pressed": "false",
    onclick: () => { ecrire(lire() === valeur ? null : valeur); synchro(); apres?.(); },
  }, texte));
  const synchro = () => boutons.forEach((b, i) => b.setAttribute("aria-pressed", String(lire() === options[i][0])));
  synchro();
  return { ligne: el("div", { class: "m-choix-ligne" }, boutons), boutons, synchro };
}

// Compteur +/- ; null s'affiche « - » et part de `base` au premier appui.
function compteur(lire, ecrire, { moins, plus, base = 0, min = 0, max = 100, petit = false, apres } = {}) {
  const valeur = el("span", { class: "m-compteur-valeur", "aria-live": "polite" });
  const synchro = () => { valeur.textContent = lire() == null ? "-" : String(lire()); };
  const changer = (d) => { ecrire(Math.min(max, Math.max(min, (lire() ?? base) + d))); synchro(); apres?.(); };
  synchro();
  return { noeud: el("div", { class: `m-compteur${petit ? " m-compteur-petit" : ""}` },
    el("button", { type: "button", "aria-label": moins, onclick: () => changer(-1) }, "−"), valeur,
    el("button", { type: "button", "aria-label": plus, onclick: () => changer(1) }, "+")), synchro };
}

async function charger(rucheId) {
  const id = encodeURIComponent(rucheId);
  const facultatif = (promesse) => promesse.catch(() => []);
  // Hors reseau sans copie de la fiche : la visite n'a besoin que de la ruche et du nom
  // du rucher, repris des listes prechargees a l'ouverture de session (app.js).
  const depuisListes = async (erreur) => {
    const [ruches, ruchers] = await Promise.all([requete("/ruches"), requete("/ruchers")]).catch(() => { throw erreur; });
    const ruche = ruches.find((r) => r.id === rucheId);
    if (!ruche) throw erreur;
    return { ruche, rucher_nom: ruchers.find((r) => r.id === ruche.rucher_id)?.nom || null };
  };
  const [fiche, visites, types, actions, file, points] = await Promise.all([
    requete(`/statistiques/fiche-ruche?ruche_id=${id}`).catch(depuisListes),
    facultatif(requete(`/visites?ruche_id=${id}`)),
    facultatif(requete("/references/type-ruche")),
    facultatif(requete("/references/action-cadre")),
    listOfflineOperations().catch(() => []),
    requete(`/ruches/${id}/points`).catch(() => null),
  ]);
  // Une visite en file pour cette ruche n'est pas encore sur le serveur : elle est la plus recente.
  const enFile = file.filter((o) => o.entity_type === "visite_ruche" && o.payload?.ruche_id === rucheId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return { fiche, types, actions, precedente: enFile?.payload || visites[0] || null, depuisFile: Boolean(enFile),
    // Une visite en file qui porte des points (meme vides) remplace ceux du serveur.
    points: enFile?.payload.points_surveiller || points };
}

async function rendreVisite(conteneur, { rucheId, tournee = false }) {
  const { fiche, types, actions, precedente: p, depuisFile, points: pointsCourants } = await charger(rucheId);
  const ruche = fiche.ruche;
  const quand = p && (depuisFile ? t("en attente") : dateCourte(p.date_visite));
  const rappel = (cle) => (p && p[cle] != null && p[cle] !== "" ? `${quand} : ${texteValeur(p[cle])}` : null);
  const typeInitial = p?.ref_type_ruche_id || ruche.ref_type_ruche_id || "";
  const baseCadres = ruche.nombre_cadres ?? (["ruchette", "nucleus"].includes(ruche.format_ruche) ? 6 : 10);
  // Seuls les etats sont repris ; jamais tags, mouvements, note ni transvasement.
  const s = {
    reineVue: p?.reine_vue ?? null, ponte: p?.presence_ponte ?? null, couvain: p?.etat_couvain || null, reserves: p?.reserves_nourriture || null,
    cadresCouvain: p?.nombre_cadres_couvain ?? null, cadresTotal: p?.nombre_cadres_total ?? null,
    mouvement: null, actionId: null, quantite: 1, anneeCire: new Date().getFullYear(), ecartApplique: 0,
    cellulesRoyales: null, actionCellules: null,
    hausseQuantite: null, typeRucheId: typeInitial, transvasement: null, note: null, noteTexte: "", tags: new Set(),
    points: { cases: [], libres: [] },
  };
  for (const [cle, , champVisite, champRuche] of MATERIEL) s[cle] = p?.[champVisite] ?? ruche[champRuche] === true;

  const prerempli = (texte) => el("p", { class: "m-prerempli" }, texte);
  const origine = p ? (depuisFile ? t("Pre-rempli d'apres la visite en attente d'envoi.") : t("Pre-rempli d'apres la visite du {date}", { date: dateCourte(p.date_visite) }))
    : t("Premiere visite : rien n'est pre-rempli.");

  // Cellules royales : jamais reprises de la visite precedente ; l'action n'apparait que si Oui.
  const actionsCellules = choix([["destruction_totale", t("Destruction totale")], ["destruction_partielle", t("Destruction partielle")], ["aucune", t("Pas d'action")]],
    () => s.actionCellules, (a) => { s.actionCellules = a; });
  const questionAction = question(t("Action sur les cellules"), null, actionsCellules.ligne);
  questionAction.hidden = true;
  const cellules = choix([[true, t("Oui")], [false, t("Non")]], () => s.cellulesRoyales, (c) => { s.cellulesRoyales = c; }, {
    apres: () => { if (s.cellulesRoyales !== true) { s.actionCellules = null; actionsCellules.synchro(); } questionAction.hidden = s.cellulesRoyales !== true; },
  });

  // Etape 1 : colonie. Les commandes sont gardees : la dictee les met a jour (`appliquerDictee`).
  const ouiNon = () => [[true, t("Oui")], [false, t("Non")]];
  const reine = choix(ouiNon(), () => s.reineVue, (v) => { s.reineVue = v; }, { alerte: false, champ: "reine_vue" });
  const ponte = choix(ouiNon(), () => s.ponte, (v) => { s.ponte = v; }, { alerte: false, champ: "presence_ponte" });
  const couvain = choix([["faible", t("Faible")], ["normal", t("Normal")], ["excellent", t("Excellent")]], () => s.couvain, (v) => { s.couvain = v; }, { alerte: "faible", champ: "etat_couvain" });
  const reserves = choix([["critique", t("Critique")], ["correct", t("Correct")], ["abondant", t("Abondant")]], () => s.reserves, (v) => { s.reserves = v; }, { alerte: "critique", champ: "reserves_nourriture" });
  const rappelPoints = aDesPoints(pointsCourants) && el("div", { class: "m-carte-materiel" },
    el("span", { class: "m-carte-libelle" }, t("Points a surveiller")), listePoints(pointsCourants));
  const etape1 = el("section", { class: "m-etape", "aria-label": t("Colonie") }, el("h2", { class: "m-etape-titre" }, t("Colonie")), prerempli(origine),
    rappelPoints || "",
    question(t("Reine vue"), rappel("reine_vue"), reine.ligne),
    question(t("Ponte"), rappel("presence_ponte"), ponte.ligne),
    question(t("Couvain"), rappel("etat_couvain"), couvain.ligne),
    question(t("Reserves"), rappel("reserves_nourriture"), reserves.ligne),
    question(t("Cellules royales"), null, cellules.ligne), questionAction);

  // Etape 2 : cadres. Un mouvement corrige le total sans ecraser une saisie manuelle (meme regle que le web).
  const libelleAction = (id) => actions.find((a) => a.id === id)?.libelle;
  const total = compteur(() => s.cadresTotal, (v) => { s.cadresTotal = v; }, { moins: t("Retirer un cadre"), plus: t("Ajouter un cadre"), base: baseCadres, max: maxCadres(ruche.format_ruche) });
  const appliquerEcart = () => {
    const ecart = s.mouvement ? deltaCadres(libelleAction(s.actionId), s.quantite) : 0;
    if (s.cadresTotal != null) s.cadresTotal = Math.max(0, s.cadresTotal - s.ecartApplique + ecart);
    s.ecartApplique = s.cadresTotal != null ? ecart : 0;
    total.synchro();
  };
  const parSorte = { ajout: actions.filter((a) => a.libelle.toLowerCase().startsWith("ajout")), retrait: actions.filter((a) => a.libelle.toLowerCase().startsWith("retrait")) };
  const nature = el("select", { "aria-label": t("Nature du mouvement"), onchange: () => { s.actionId = nature.value; appliquerEcart(); } });
  const compteurQuantite = compteur(() => s.quantite, (v) => { s.quantite = v; }, { moins: t("Moins de cadres"), plus: t("Plus de cadres"), min: 1, petit: true, apres: appliquerEcart });
  const compteurAnnee = compteur(() => s.anneeCire, (v) => { s.anneeCire = v; }, { moins: t("Annee precedente"), plus: t("Annee suivante"), min: 1900, max: 2100, petit: true });
  const detail = el("div", { class: "m-mouvement", hidden: true }, nature, el("div", { class: "m-deux" },
    question(t("Quantite"), null, compteurQuantite.noeud), question(t("Annee de cire"), null, compteurAnnee.noeud)));
  const surMouvement = () => {
    detail.hidden = !s.mouvement;
    nature.replaceChildren(...(parSorte[s.mouvement] || []).map((a) => el("option", { value: a.id }, t(a.libelle))));
    // Cas le plus courant d'abord : cire gaufree a l'ajout, vieux cadre au retrait.
    const sorte = parSorte[s.mouvement] || [];
    s.actionId = (sorte.find((a) => /cire gaufree|vieux/i.test(a.libelle)) || sorte[0])?.id || null;
    if (s.actionId) nature.value = s.actionId;
    appliquerEcart();
  };
  const mouvement = choix([[null, t("Aucun")], ["ajout", t("Ajout")], ["retrait", t("Retrait")]], () => s.mouvement, (v) => { s.mouvement = v; }, {
    apres: surMouvement,
  });
  mouvement.boutons[1].disabled = !parSorte.ajout.length;
  mouvement.boutons[2].disabled = !parSorte.retrait.length;
  const cadresCouvain = compteur(() => s.cadresCouvain, (v) => { s.cadresCouvain = v; }, { moins: t("Retirer un cadre de couvain"), plus: t("Ajouter un cadre de couvain"), max: maxCadres(ruche.format_ruche) });
  const etape2 = el("section", { class: "m-etape", "aria-label": t("Cadres") }, el("h2", { class: "m-etape-titre" }, t("Cadres")),
    prerempli(p?.nombre_cadres_total != null
      ? t("{quand} : {couvain} cadres de couvain sur {total}.", { quand: depuisFile ? t("Visite en attente") : t("Le {date}", { date: quand }), couvain: p.nombre_cadres_couvain ?? 0, total: p.nombre_cadres_total })
      : t("{n} cadres d'apres la ruche.", { n: baseCadres })),
    question(t("Cadres de couvain"), rappel("nombre_cadres_couvain"), cadresCouvain.noeud),
    question(t("Cadres au total"), rappel("nombre_cadres_total"), total.noeud),
    question(t("Mouvement de cadres"), null, mouvement.ligne, !actions.length && el("p", { class: "m-hint-doux" }, t("Mouvements indisponibles : liste non chargee.")), detail));

  // Etape 3 : materiel et type de ruche.
  const compteurHausses = compteur(() => s.hausseQuantite, (v) => { s.hausseQuantite = v; }, { moins: t("Retirer une hausse"), plus: t("Ajouter une hausse"), min: 1, petit: true });
  const hausses = el("div", { hidden: !s.hausse }, question(t("Nombre de hausses"), null, compteurHausses.noeud));
  const synchrosMateriel = [];
  const interrupteurs = MATERIEL.map(([cle, libelle]) => {
    const synchro = () => { bouton.setAttribute("aria-checked", String(s[cle])); if (cle === "hausse") hausses.hidden = !s.hausse; };
    const bouton = el("button", { type: "button", role: "switch", class: "m-interrupteur", "aria-checked": String(s[cle]),
      onclick: () => { s[cle] = !s[cle]; synchro(); } }, t(libelle));
    synchrosMateriel.push(synchro);
    return bouton;
  });
  const type = el("select", { "aria-label": t("Type de ruche"), onchange: () => { s.typeRucheId = type.value; } },
    el("option", { value: "" }, t("Non renseigne")),
    [...types].sort((a, b) => comparer(a.libelle, b.libelle)).map((tr) => el("option", { value: tr.id }, t(tr.libelle))));
  type.value = typeInitial;
  const etape3 = el("section", { class: "m-etape", "aria-label": t("Materiel") }, el("h2", { class: "m-etape-titre" }, t("Materiel")),
    prerempli(t("Touchez un element pour le marquer present ou absent.")),
    el("div", { class: "m-interrupteurs" }, interrupteurs), hausses, question(t("Type de ruche"), null, type));

  // Etape 4 : note et tags (poses avec la visite, donc aussi hors ligne).
  const actifs = new Set((ruche.tags || []).map((tg) => tg.libelle.toLowerCase()));
  const puces = el("div", { class: "m-puces" });
  const rafraichirPuces = () => {
    const proposes = [...new Set([...suggestionsVisite(s), ...s.tags, ...favorisTags()])].filter((tg) => !actifs.has(tg.toLowerCase()));
    puces.replaceChildren(...proposes.map((libelle) => {
      const puce = el("button", { type: "button", class: "m-puce", "aria-pressed": String(s.tags.has(libelle)),
        onclick: () => { if (s.tags.has(libelle)) s.tags.delete(libelle); else s.tags.add(libelle); puce.setAttribute("aria-pressed", String(s.tags.has(libelle))); rafraichirSuggestions(); } }, t(libelle));
      return puce;
    }));
  };
  // Suggestions de suivi (Premium) : calculees sur le telephone, jamais ajoutees sans un appui.
  let zonePoints = saisiePoints(s.points);
  const zoneSuggestions = el("div", { class: "m-suggestions", role: "region", "aria-label": t("Suggestions"), hidden: true });
  const ignorees = new Set();
  const haussesAvant = (p?.hausse_presente ?? ruche.has_hausse) === true;
  const rafraichirSuggestions = () => {
    if (!state.isPremium) return;
    const proposees = suggestionsSuivi({
      reineVue: s.reineVue, ponte: s.ponte, couvain: s.couvain, reserves: s.reserves, cellulesRoyales: s.cellulesRoyales, note: s.note,
      cadresCouvain: s.cadresCouvain, hausse: s.hausse, haussePosee: s.hausse && s.hausseQuantite != null, haussesRetirees: haussesAvant && !s.hausse,
      cadreTemoinAjoute: s.mouvement === "ajout" && /temoin/i.test(libelleAction(s.actionId) || ""), transvasement: Boolean(s.transvasement),
      tagsPoses: [...s.tags], tagsRuche: [...actifs], format: ruche.format_ruche, mois: new Date().getMonth() + 1,
    }).filter((x) => !ignorees.has(x.id) && !s.points.libres.includes(t(x.texte)));
    const complet = s.points.libres.length >= MAX_LIBRES;
    zoneSuggestions.replaceChildren(...proposees.map((x) => el("div", { class: "m-suggestion" },
      el("p", {}, t(x.texte)),
      el("button", { type: "button", class: "m-lien", "aria-label": t("Ajouter la suggestion : {texte}", { texte: t(x.texte) }), disabled: complet, onclick: () => {
        // Des points ont pu etre ajoutes a la main depuis l'affichage : le serveur en refuse plus de 10.
        if (s.points.libres.filter((l) => l.trim()).length >= MAX_LIBRES) {
          notice(t("Dix points au plus : retirez-en un pour ajouter la suggestion."), "erreur");
          return;
        }
        s.points.libres = [...s.points.libres.filter((l) => l.trim()), t(x.texte)];
        if (!s.points.cases.includes(x.case)) s.points.cases = [...s.points.cases, x.case];
        const nouvelle = saisiePoints(s.points);
        zonePoints.replaceWith(nouvelle);
        zonePoints = nouvelle;
        rafraichirSuggestions();
      } }, t("Ajouter")),
      el("button", { type: "button", class: "m-lien", "aria-label": t("Ignorer la suggestion : {texte}", { texte: t(x.texte) }), onclick: () => { ignorees.add(x.id); rafraichirSuggestions(); } }, t("Ignorer")))));
    zoneSuggestions.hidden = !proposees.length;
  };
  // Note libre : le micro donne le focus au champ, la dictee est celle du clavier du telephone.
  const compteurNote = el("small", { class: "m-note-compteur", "aria-live": "polite" }, `0 / ${NOTE_MAX}`);
  const saisieNote = el("textarea", {
    id: "m-visite-note-texte", rows: "2", maxlength: String(NOTE_MAX), "aria-label": t("Note"), placeholder: t("Tapez ou dictez avec le micro du clavier"),
    oninput: () => { s.noteTexte = saisieNote.value; compteurNote.textContent = `${saisieNote.value.length} / ${NOTE_MAX}`; },
  });
  const noteRuche = choix([1, 2, 3, 4, 5].map((n) => [n, String(n)]), () => s.note, (v) => { s.note = v; }, { champ: "note_ruche", apres: () => rafraichirSuggestions() });
  const resumeTransvasement = el("p", { class: "m-hint-doux", id: "m-visite-transvasement", hidden: true });
  const etape4 = el("section", { class: "m-etape", "aria-label": t("Notes") }, el("h2", { class: "m-etape-titre" }, t("Notes")),
    prerempli(t("Note et tags ne sont jamais repris de la visite precedente.")),
    question(t("Note de la ruche"), null, noteRuche.ligne),
    el("div", { class: "m-question", role: "group", "aria-label": t("Note") },
      el("div", { class: "m-question-libelle" }, el("span", {}, t("Note")), compteurNote),
      el("div", { class: "m-note-saisie" }, saisieNote,
        el("button", { type: "button", class: "m-micro", "aria-label": t("Dicter une note"), onclick: () => saisieNote.focus() }, iconeMicro()))),
    question(t("Tags a poser"), null, puces),
    question(t("Points a surveiller"), t("Remplacent ceux de la visite precedente."), zonePoints),
    zoneSuggestions,
    resumeTransvasement,
    el("button", { type: "button", class: "m-lien", onclick: () => { ouvrirTransvasement(ruche, { depuisVisite: true, surValide: (payload, resume) => { s.transvasement = payload; resumeTransvasement.textContent = resume; resumeTransvasement.hidden = false; rafraichirSuggestions(); } }).catch((e) => notice(t("Transvasement impossible : {message}", { message: e.message }), "erreur")); } }, t("Transvasement")));

  // Visite dictee : remplit le formulaire, montre ce qui est compris et n'enregistre jamais. Le texte entier va dans la note.
  const bilan = el("div", { class: "m-dictee-bilan", role: "region", "aria-label": t("Ce que j'ai compris"), hidden: true });
  const REPRIS = [["reineVue", "Reine vue"], ["ponte", "Ponte"], ["couvain", "Couvain"], ["reserves", "Reserves"], ["cadresCouvain", "Cadres de couvain"], ["cadresTotal", "Cadres au total"]];
  const NOMMES = [...REPRIS, ["cellulesRoyales", "Cellules royales"], ["actionCellules", "Action sur les cellules"], ["note", "Note de la ruche"], ...MATERIEL];
  const VALEURS = { faible: "Faible", normal: "Normal", excellent: "Excellent", critique: "Critique", correct: "Correct", abondant: "Abondant",
    destruction_totale: "Destruction totale", destruction_partielle: "Destruction partielle", aucune: "Pas d'action" };
  const ALERTES = {
    "plusieurs-ruches": "Plusieurs ruches dictees : rien n'est rempli. Dictez une ruche a la fois.",
    transvasement: "Transvasement : a remplir a l'etape Notes.",
    "mouvement-incomplet": "Mouvement de cadres : verifiez ou completez a l'etape Cadres.",
    "hausses-retirees": "Hausses retirees : a corriger a l'etape Materiel.",
    "changement-reine": "Changement de reine : a enregistrer depuis la fiche de la ruche.",
    "note-coupee": "Note trop longue : la fin du texte dicte est coupee.",
  };
  const dictes = new Set();
  const appliquerDictee = (texte) => {
    const lu = analyserVisite(texte, { identifiant: ruche.identifiant_personnalise });
    const base = saisieNote.value;
    const complet = `${base}${base && !/\s$/.test(base) ? " " : ""}${texte}`;
    saisieNote.value = complet.slice(0, NOTE_MAX);
    saisieNote.dispatchEvent(new Event("input"));
    if (complet.length > NOTE_MAX) lu.alertes.push("note-coupee");
    const { cadresTotal, ...autres } = lu.champs;
    Object.assign(s, autres);
    if (s.cellulesRoyales !== true) s.actionCellules = null;
    questionAction.hidden = s.cellulesRoyales !== true;
    // Le mouvement corrige le total repris ; un total dicte, lui, est l'etat final.
    let action = null;
    if (lu.mouvement) {
      action = (parSorte[lu.mouvement.sens] || []).find((a) => a.libelle.toLowerCase().includes(lu.mouvement.nature));
      if (action) {
        s.mouvement = lu.mouvement.sens;
        s.quantite = lu.mouvement.quantite;
        s.anneeCire = lu.mouvement.anneeCire ?? s.anneeCire;
        surMouvement();
        s.actionId = action.id;
        nature.value = action.id;
      } else if (!lu.alertes.includes("mouvement-incomplet")) lu.alertes.push("mouvement-incomplet");
    }
    if (cadresTotal != null) { s.cadresTotal = cadresTotal; s.ecartApplique = 0; }
    lu.tags.filter((tg) => !actifs.has(tg)).forEach((tg) => s.tags.add(tg));
    [reine, ponte, couvain, reserves, cellules, actionsCellules, noteRuche, mouvement, total, cadresCouvain, compteurQuantite, compteurAnnee, compteurHausses].forEach((c) => c.synchro());
    synchrosMateriel.forEach((synchro) => synchro());
    rafraichirPuces();
    rafraichirSuggestions();

    const compris = NOMMES.filter(([cle]) => lu.champs[cle] !== undefined).map(([cle, libelle]) => {
      const v = lu.champs[cle];
      const valeur = typeof v === "boolean" ? texteValeur(v) : VALEURS[v] ? t(VALEURS[v]) : String(v);
      return `${t(libelle)} : ${valeur}${cle === "hausse" && lu.champs.hausseQuantite ? ` (+${lu.champs.hausseQuantite})` : ""}`;
    });
    if (action) compris.push(`${t(action.libelle)} : ${s.quantite}`);
    if (lu.tags.length) compris.push(`${t("Tags a poser")} : ${lu.tags.map((tg) => t(tg)).join(", ")}`);
    Object.keys(lu.champs).forEach((cle) => dictes.add(cle));
    const repris = p ? REPRIS.filter(([cle]) => s[cle] != null && !dictes.has(cle) && !(cle === "cadresTotal" && action)).map(([, libelle]) => t(libelle)) : [];
    const proposes = lu.tagsProposes.filter((tg) => !actifs.has(tg) && !s.tags.has(tg));
    bilan.replaceChildren(
      el("div", { class: "m-dictee-bilan-tete" }, el("strong", {}, t("Ce que j'ai compris")),
        el("button", { type: "button", class: "m-lien", onclick: () => { bilan.hidden = true; } }, t("Masquer"))),
      lu.autre ? el("p", { class: "m-dictee-alerte" }, t("Vous avez dicte la ruche {dictee}, mais la visite ouverte est celle de {ouverte}.", { dictee: lu.autre, ouverte: ruche.identifiant_personnalise })) : "",
      ...lu.alertes.map((code) => el("p", { class: "m-dictee-alerte" }, t(ALERTES[code]))),
      compris.length ? el("ul", {}, compris.map((ligne) => el("li", {}, ligne))) : el("p", {}, t("Aucun champ reconnu : le texte est garde dans la note.")),
      repris.length ? el("p", { class: "m-hint-doux" }, t("Pas entendu, repris de la visite precedente : {champs}.", { champs: repris.join(", ") })) : "",
      proposes.length ? el("div", {}, el("p", { class: "m-hint-doux" }, t("Tags proposes, touchez pour poser :")), el("div", { class: "m-puces" }, proposes.map((tg) => {
        const puce = el("button", { type: "button", class: "m-puce", "aria-pressed": "false", onclick: () => {
          if (s.tags.has(tg)) s.tags.delete(tg); else s.tags.add(tg);
          puce.setAttribute("aria-pressed", String(s.tags.has(tg)));
          rafraichirPuces();
          rafraichirSuggestions();
        } }, t(tg));
        return puce;
      }))) : "",
      el("p", { class: "m-hint-doux" }, t("Relisez, corrigez si besoin, puis enregistrez.")));
    bilan.hidden = false;
    bilan.scrollTop = 0;
  };
  const dictee = creerDictee(appliquerDictee);

  // Navigation : balayage horizontal (defilement aimante) et boutons.
  const etapes = el("div", { class: "m-etapes" }, etape1, etape2, etape3, etape4);
  const barres = ETAPES.map(() => el("i", {}));
  // Doigt gante : un double appui pendant le defilement doux est ignore (une seule etape,
  // jamais de retour) ; le defilement ne recalcule l'etape qu'une fois la cible atteinte.
  let cible = null;
  let verrou = 0;
  const enTransition = () => performance.now() < verrou;
  const gauche = el("button", { type: "button", class: "m-rond", onclick: () => { if (!enTransition()) (actuelle === 0 ? retour() : aller(actuelle - 1)); } });
  const suivant = el("button", { type: "button", class: "m-suivant", onclick: () => { if (!enTransition()) (actuelle < 3 ? aller(actuelle + 1) : void enregistrer()); } });
  let actuelle = -1;
  const majEtape = (i) => {
    if (i === actuelle) return;
    actuelle = i;
    barres.forEach((b, j) => b.classList.toggle("on", j <= i));
    gauche.textContent = i === 0 ? "✕" : "‹";
    gauche.setAttribute("aria-label", i === 0 ? t("Fermer la visite") : t("Etape precedente"));
    suivant.textContent = i < 3 ? t("Suivant : {etape} →", { etape: t(ETAPES[i + 1]) }) : t("Enregistrer la visite");
    if (i === 3) { rafraichirPuces(); rafraichirSuggestions(); }
  };
  const aller = (i) => {
    const doux = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    cible = i;
    verrou = performance.now() + 400;
    majEtape(i);
    etapes.scrollTo({ left: i * etapes.clientWidth, behavior: doux ? "smooth" : "auto" });
  };
  etapes.addEventListener("scroll", () => {
    if (!etapes.clientWidth) return;
    const position = etapes.scrollLeft / etapes.clientWidth;
    // Pendant un defilement lance par un bouton, les positions intermediaires sont ignorees.
    if (cible !== null && Math.abs(position - cible) > 0.02 && performance.now() < verrou + 600) return;
    cible = null;
    majEtape(Math.round(position));
  }, { passive: true });
  majEtape(0);

  let envoi = false;
  // Une cle par formulaire, pas par appui : si le serveur a enregistre mais que la reponse
  // arrive en erreur (proxy 502...), un nouvel appui renvoie la meme visite, sans doublon.
  // Le serveur ne memorise une cle qu'en cas de succes : apres une vraie erreur, la cle resert.
  const operationId = crypto.randomUUID();
  async function enregistrer() {
    if (envoi) return;
    if (dictee.enCours()) {
      notice(t("Arretez la dictee avant d'enregistrer."), "erreur");
      return;
    }
    const body = construireVisite({
      rucheId, reineVue: s.reineVue, ponte: s.ponte, couvain: s.couvain, reserves: s.reserves, cadresCouvain: s.cadresCouvain,
      cellulesRoyales: s.cellulesRoyales, actionCellules: s.actionCellules, cadresTotal: s.cadresTotal, note: s.note, corps: s.corps, hausse: s.hausse, partition: s.partition, grille: s.grille,
      nourrisseur: s.nourrisseur, toit: s.toit, plancher: s.plancher,
      mouvementCadres: s.mouvement && s.actionId ? { actionId: s.actionId, quantite: s.quantite, anneeCire: s.anneeCire } : null,
      hausseQuantite: s.hausse ? s.hausseQuantite : null, tags: [...s.tags], points: s.points,
      typeRucheId: s.typeRucheId && s.typeRucheId !== typeInitial ? s.typeRucheId : null, transvasement: s.transvasement, noteTexte: s.noteTexte, date: new Date(),
    });
    if (estVisiteVide(body)) {
      notice(t("Renseigne au moins un indicateur de visite."), "erreur");
      return;
    }
    envoi = true;
    // Meme cle pour le POST et pour la file : une reponse perdue ne cree pas de doublon a la synchronisation.
    let reponse = null;
    let horsLigne = false;
    try {
      if (navigator.onLine) {
        reponse = await requete("/visites", { method: "POST", body, headers: { "Idempotency-Key": operationId, "X-Sync-Protocol": "1" } });
      } else {
        horsLigne = true;
      }
    } catch (erreur) {
      // Sans statut HTTP = echec reseau (message variable selon le navigateur) : la visite part en file.
      if (erreur.status !== undefined) {
        envoi = false;
        notice(t("Enregistrement impossible : {message}", { message: erreur.message }), "erreur");
        return;
      }
      horsLigne = true;
    }
    if (horsLigne) {
      try {
        await queueOfflineVisit(body, operationId);
      } catch (erreur) {
        envoi = false;
        notice(t("Visite non gardee sur le telephone : {message}", { message: erreur.message }), "erreur");
        return;
      }
    }
    document.dispatchEvent(new CustomEvent("bee:visite-enregistree", { detail: { rucheId, cellules: body.cellules_royales === true, identifiant: ruche.identifiant_personnalise } }));
    void remplacer("visite-enregistree", { rucheId, reponse, horsLigne, tournee, identifiant: ruche.identifiant_personnalise, rucherNom: fiche.rucher_nom });
  }

  conteneur.append(el("div", { class: "m-visite" },
    el("div", { class: "m-visite-tete" }, gauche,
      el("h1", { class: "m-visite-ruche" }, t("Ruche {id}", { id: ruche.identifiant_personnalise }), el("small", {}, fiche.rucher_nom || t("Atelier"))),
      el("button", { type: "button", class: "m-enregistrer", onclick: () => { void enregistrer(); } }, t("Enregistrer"))),
    el("div", { class: "m-barres", "aria-hidden": "true" }, barres),
    el("p", { class: "m-barres-libelle" }, ETAPES.map((e) => t(e)).join(" · ")),
    dictee.zone, bilan,
    etapes,
    el("div", { class: "m-visite-pied" }, suivant)));
}

function recap(point, titre, texte, alerte = false, ...suite) {
  return el("div", { class: `m-recap${alerte ? " m-recap-alerte" : ""}` }, el("span", { class: "m-recap-point", "aria-hidden": "true" }, point),
    el("div", {}, el("strong", {}, titre), texte && el("span", {}, texte), ...suite));
}

function rendreEnregistree(conteneur, { rucheId, reponse, horsLigne, identifiant, rucherNom, tournee = false }) {
  const enTournee = tournee && tourneeCourante();
  const suivante = enTournee ? rucheSuivante() : null;
  const suggestions = (reponse?.tag_suggestions || []).map((libelle) => {
    const bouton = el("button", { type: "button", class: "m-puce", onclick: async () => {
      bouton.disabled = true;
      try {
        await requete(`/ruches/${encodeURIComponent(rucheId)}/tags`, { method: "POST", body: { libelle } });
        bouton.textContent = t("{libelle} : ajoute", { libelle: t(libelle) });
      } catch (erreur) {
        bouton.disabled = false;
        notice(t("Tag impossible : {message}", { message: erreur.message }), "erreur");
      }
    } }, t("Ajouter « {libelle} »", { libelle: t(libelle) }));
    return bouton;
  });
  conteneur.append(el("div", {}, el("div", { class: "m-fait" },
    el("div", { class: "m-fait-rond", "aria-hidden": "true" }, "✓"),
    el("h1", {}, enTournee && !suivante ? t("Rucher termine") : t("Ruche {identifiant} enregistree", { identifiant })),
    el("p", {}, enTournee && !suivante ? t("{rucher} : {n} ruches visitees", { rucher: rucherNom || t("Atelier"), n: enTournee.ruches.length }) : rucherNom || t("Atelier"))),
  (reponse?.avertissements || []).map((texte) => recap("!", t("A noter"), texte, true)),
  suggestions.length > 0 && recap("#", t("Tags suggeres"), null, false, el("div", { class: "m-puces m-puces-recap" }, suggestions)),
  horsLigne && recap("☁", t("Hors reseau"), t("Visite gardee sur le telephone : elle sera envoyee automatiquement au retour du reseau.")),
  reponse?.id && !horsLigne && el("button", { type: "button", class: "m-lien", onclick: () => { void remplacer("corriger-visite", { visiteId: reponse.id }); } }, t("Corriger cette visite")),
  el("div", { class: "m-fait-actions" }, enTournee ? [
    suivante && el("button", { type: "button", class: "m-suivant", onclick: () => choisirRucheTournee(enTournee.rucherId, true) }, t("Ruche suivante : {nom}", { nom: suivante.nom })),
    el("button", { type: "button", class: suivante ? "m-lien" : "m-suivant", onclick: () => { terminerTournee(); retour(); } }, t("Terminer le rucher")),
  ] : el("button", { type: "button", class: "m-suivant", onclick: () => retour() }, t("Retour a la ruche")))));
}

enregistrerEcran("visite", { pleinEcran: true, rendre: rendreVisite });
enregistrerEcran("visite-enregistree", { pleinEcran: true, rendre: rendreEnregistree });
