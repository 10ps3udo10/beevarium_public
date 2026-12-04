// Visite de ruche en 4 etapes (Colonie, Cadres, Materiel, Notes), hors ligne compris.
import { listOfflineOperations, queueOfflineVisit } from "../noyau/file-visites.js";
import { requete } from "../noyau/http.js";
import { favorisTags, suggestionsVisite } from "../noyau/tags.js";
import { construireVisite, deltaCadres, estVisiteVide } from "../noyau/visite.js";
import { classeNiveau } from "./couleurs.js";
import { enregistrerEcran, remplacer, retour } from "./routeur.js";
import { choisirRucheTournee, rucheSuivante, terminerTournee, tourneeCourante } from "./tournee.js";
import { ouvrirTransvasement } from "./transvasement.js";
import { el, notice } from "./ui.js";

const ETAPES = ["Colonie", "Cadres", "Materiel", "Notes"];
const MATERIEL = [["corps", "Corps", "corps_present", "has_corps"], ["hausse", "Hausses", "hausse_presente", "has_hausse"],
  ["grille", "Grille a reine", "grille_a_reine_presente", "has_grille_a_reine"], ["nourrisseur", "Nourrisseur", "nourrisseur_present", "has_nourrisseur"],
  ["partition", "Partition", "partition_presente", "has_partition"], ["plancher", "Plancher", "plancher_present", "has_plancher"],
  ["toit", "Toit", "toit_present", "has_toit"]];

const NOTE_MAX = 2000;
const SVG = "http://www.w3.org/2000/svg";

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

const dateCourte = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const texteValeur = (v) => (v === true ? "oui" : v === false ? "non" : String(v));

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
  const [fiche, visites, types, actions, file] = await Promise.all([
    requete(`/statistiques/fiche-ruche?ruche_id=${id}`).catch(depuisListes),
    facultatif(requete(`/visites?ruche_id=${id}`)),
    facultatif(requete("/references/type-ruche")),
    facultatif(requete("/references/action-cadre")),
    listOfflineOperations().catch(() => []),
  ]);
  // Une visite en file pour cette ruche n'est pas encore sur le serveur : elle est la plus recente.
  const enFile = file.filter((o) => o.entity_type === "visite_ruche" && o.payload?.ruche_id === rucheId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return { fiche, types, actions, precedente: enFile?.payload || visites[0] || null, depuisFile: Boolean(enFile) };
}

async function rendreVisite(conteneur, { rucheId, tournee = false }) {
  const { fiche, types, actions, precedente: p, depuisFile } = await charger(rucheId);
  const ruche = fiche.ruche;
  const quand = p && (depuisFile ? "en attente" : dateCourte(p.date_visite));
  const rappel = (cle) => (p && p[cle] != null && p[cle] !== "" ? `${quand} : ${texteValeur(p[cle])}` : null);
  const typeInitial = p?.ref_type_ruche_id || ruche.ref_type_ruche_id || "";
  const baseCadres = ruche.nombre_cadres ?? (["ruchette", "nucleus"].includes(ruche.format_ruche) ? 6 : 10);
  // Seuls les etats sont repris ; jamais tags, mouvements, note ni transvasement.
  const s = {
    reineVue: p?.reine_vue ?? null, ponte: p?.presence_ponte ?? null, couvain: p?.etat_couvain || null, reserves: p?.reserves_nourriture || null,
    cadresCouvain: p?.nombre_cadres_couvain ?? null, cadresTotal: p?.nombre_cadres_total ?? null,
    mouvement: null, actionId: null, quantite: 1, anneeCire: new Date().getFullYear(), ecartApplique: 0,
    hausseQuantite: null, typeRucheId: typeInitial, transvasement: null, note: null, noteTexte: "", tags: new Set(),
  };
  for (const [cle, , champVisite, champRuche] of MATERIEL) s[cle] = p?.[champVisite] ?? ruche[champRuche] === true;

  const prerempli = (texte) => el("p", { class: "m-prerempli" }, texte);
  const origine = p ? (depuisFile ? "Pre-rempli d'apres la visite en attente d'envoi." : `Pre-rempli d'apres la visite du ${dateCourte(p.date_visite)}`)
    : "Premiere visite : rien n'est pre-rempli.";

  // Etape 1 : colonie.
  const etape1 = el("section", { class: "m-etape", "aria-label": "Colonie" }, el("h2", { class: "m-etape-titre" }, "Colonie"), prerempli(origine),
    question("Reine vue", rappel("reine_vue"), choix([[true, "Oui"], [false, "Non"]], () => s.reineVue, (v) => { s.reineVue = v; }, { alerte: false, champ: "reine_vue" }).ligne),
    question("Ponte", rappel("presence_ponte"), choix([[true, "Oui"], [false, "Non"]], () => s.ponte, (v) => { s.ponte = v; }, { alerte: false, champ: "presence_ponte" }).ligne),
    question("Couvain", rappel("etat_couvain"), choix([["faible", "Faible"], ["normal", "Normal"], ["excellent", "Excellent"]], () => s.couvain, (v) => { s.couvain = v; }, { alerte: "faible", champ: "etat_couvain" }).ligne),
    question("Reserves", rappel("reserves_nourriture"), choix([["critique", "Critique"], ["correct", "Correct"], ["abondant", "Abondant"]], () => s.reserves, (v) => { s.reserves = v; }, { alerte: "critique", champ: "reserves_nourriture" }).ligne));

  // Etape 2 : cadres. Un mouvement corrige le total sans ecraser une saisie manuelle (meme regle que le web).
  const libelleAction = (id) => actions.find((a) => a.id === id)?.libelle;
  const total = compteur(() => s.cadresTotal, (v) => { s.cadresTotal = v; }, { moins: "Retirer un cadre", plus: "Ajouter un cadre", base: baseCadres });
  const appliquerEcart = () => {
    const ecart = s.mouvement ? deltaCadres(libelleAction(s.actionId), s.quantite) : 0;
    if (s.cadresTotal != null) s.cadresTotal = Math.max(0, s.cadresTotal - s.ecartApplique + ecart);
    s.ecartApplique = s.cadresTotal != null ? ecart : 0;
    total.synchro();
  };
  const parSorte = { ajout: actions.filter((a) => a.libelle.toLowerCase().startsWith("ajout")), retrait: actions.filter((a) => a.libelle.toLowerCase().startsWith("retrait")) };
  const nature = el("select", { "aria-label": "Nature du mouvement", onchange: () => { s.actionId = nature.value; appliquerEcart(); } });
  const detail = el("div", { class: "m-mouvement", hidden: true }, nature, el("div", { class: "m-deux" },
    question("Quantite", null, compteur(() => s.quantite, (v) => { s.quantite = v; }, { moins: "Moins de cadres", plus: "Plus de cadres", min: 1, petit: true, apres: appliquerEcart }).noeud),
    question("Annee de cire", null, compteur(() => s.anneeCire, (v) => { s.anneeCire = v; }, { moins: "Annee precedente", plus: "Annee suivante", min: 1900, max: 2100, petit: true }).noeud)));
  const mouvement = choix([[null, "Aucun"], ["ajout", "Ajout"], ["retrait", "Retrait"]], () => s.mouvement, (v) => { s.mouvement = v; }, {
    apres: () => {
      detail.hidden = !s.mouvement;
      nature.replaceChildren(...(parSorte[s.mouvement] || []).map((a) => el("option", { value: a.id }, a.libelle)));
      // Cas le plus courant d'abord : cire gaufree a l'ajout, vieux cadre au retrait.
      const sorte = parSorte[s.mouvement] || [];
      s.actionId = (sorte.find((a) => /cire gaufree|vieux/i.test(a.libelle)) || sorte[0])?.id || null;
      if (s.actionId) nature.value = s.actionId;
      appliquerEcart();
    },
  });
  mouvement.boutons[1].disabled = !parSorte.ajout.length;
  mouvement.boutons[2].disabled = !parSorte.retrait.length;
  const etape2 = el("section", { class: "m-etape", "aria-label": "Cadres" }, el("h2", { class: "m-etape-titre" }, "Cadres"),
    prerempli(p?.nombre_cadres_total != null
      ? `${depuisFile ? "Visite en attente" : `Le ${quand}`} : ${p.nombre_cadres_couvain ?? 0} cadres de couvain sur ${p.nombre_cadres_total}.`
      : `${baseCadres} cadres d'apres la ruche.`),
    question("Cadres de couvain", rappel("nombre_cadres_couvain"), compteur(() => s.cadresCouvain, (v) => { s.cadresCouvain = v; }, { moins: "Retirer un cadre de couvain", plus: "Ajouter un cadre de couvain" }).noeud),
    question("Cadres au total", rappel("nombre_cadres_total"), total.noeud),
    question("Mouvement de cadres", null, mouvement.ligne, !actions.length && el("p", { class: "m-hint-doux" }, "Mouvements indisponibles : liste non chargee."), detail));

  // Etape 3 : materiel et type de ruche.
  const hausses = el("div", { hidden: !s.hausse }, question("Nombre de hausses", null,
    compteur(() => s.hausseQuantite, (v) => { s.hausseQuantite = v; }, { moins: "Retirer une hausse", plus: "Ajouter une hausse", min: 1, petit: true }).noeud));
  const interrupteurs = MATERIEL.map(([cle, libelle]) => {
    const bouton = el("button", { type: "button", role: "switch", class: "m-interrupteur", "aria-checked": String(s[cle]),
      onclick: () => { s[cle] = !s[cle]; bouton.setAttribute("aria-checked", String(s[cle])); if (cle === "hausse") hausses.hidden = !s.hausse; } }, libelle);
    return bouton;
  });
  const type = el("select", { "aria-label": "Type de ruche", onchange: () => { s.typeRucheId = type.value; } },
    el("option", { value: "" }, "Non renseigne"),
    [...types].sort((a, b) => a.libelle.localeCompare(b.libelle, "fr")).map((t) => el("option", { value: t.id }, t.libelle)));
  type.value = typeInitial;
  const etape3 = el("section", { class: "m-etape", "aria-label": "Materiel" }, el("h2", { class: "m-etape-titre" }, "Materiel"),
    prerempli("Touchez un element pour le marquer present ou absent."),
    el("div", { class: "m-interrupteurs" }, interrupteurs), hausses, question("Type de ruche", null, type));

  // Etape 4 : note et tags (poses avec la visite, donc aussi hors ligne).
  const actifs = new Set((ruche.tags || []).map((t) => t.libelle.toLowerCase()));
  const puces = el("div", { class: "m-puces" });
  const rafraichirPuces = () => {
    const proposes = [...new Set([...suggestionsVisite(s), ...s.tags, ...favorisTags()])].filter((t) => !actifs.has(t.toLowerCase()));
    puces.replaceChildren(...proposes.map((libelle) => {
      const puce = el("button", { type: "button", class: "m-puce", "aria-pressed": String(s.tags.has(libelle)),
        onclick: () => { if (s.tags.has(libelle)) s.tags.delete(libelle); else s.tags.add(libelle); puce.setAttribute("aria-pressed", String(s.tags.has(libelle))); } }, libelle);
      return puce;
    }));
  };
  // Note libre : le micro donne le focus au champ, la dictee est celle du clavier du telephone.
  const compteurNote = el("small", { class: "m-note-compteur", "aria-live": "polite" }, `0 / ${NOTE_MAX}`);
  const saisieNote = el("textarea", {
    id: "m-visite-note-texte", rows: "2", maxlength: String(NOTE_MAX), "aria-label": "Note", placeholder: "Tapez ou dictez avec le micro du clavier",
    oninput: () => { s.noteTexte = saisieNote.value; compteurNote.textContent = `${saisieNote.value.length} / ${NOTE_MAX}`; },
  });
  const resumeTransvasement = el("p", { class: "m-hint-doux", id: "m-visite-transvasement", hidden: true });
  const etape4 = el("section", { class: "m-etape", "aria-label": "Notes" }, el("h2", { class: "m-etape-titre" }, "Notes"),
    prerempli("Note et tags ne sont jamais repris de la visite precedente."),
    question("Note de la ruche", null, choix([1, 2, 3, 4, 5].map((n) => [n, String(n)]), () => s.note, (v) => { s.note = v; }, { champ: "note_ruche" }).ligne),
    el("div", { class: "m-question", role: "group", "aria-label": "Note" },
      el("div", { class: "m-question-libelle" }, el("span", {}, "Note"), compteurNote),
      el("div", { class: "m-note-saisie" }, saisieNote,
        el("button", { type: "button", class: "m-micro", "aria-label": "Dicter une note", onclick: () => saisieNote.focus() }, iconeMicro()))),
    question("Tags a poser", null, puces),
    resumeTransvasement,
    el("button", { type: "button", class: "m-lien", onclick: () => { ouvrirTransvasement(ruche, { depuisVisite: true, surValide: (payload, resume) => { s.transvasement = payload; resumeTransvasement.textContent = resume; resumeTransvasement.hidden = false; } }).catch((e) => notice(`Transvasement impossible : ${e.message}`, "erreur")); } }, "Transvasement"));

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
    gauche.setAttribute("aria-label", i === 0 ? "Fermer la visite" : "Etape precedente");
    suivant.textContent = i < 3 ? `Suivant : ${ETAPES[i + 1]} →` : "Enregistrer la visite";
    if (i === 3) rafraichirPuces();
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
    const body = construireVisite({
      rucheId, reineVue: s.reineVue, ponte: s.ponte, couvain: s.couvain, reserves: s.reserves, cadresCouvain: s.cadresCouvain,
      cadresTotal: s.cadresTotal, note: s.note, corps: s.corps, hausse: s.hausse, partition: s.partition, grille: s.grille,
      nourrisseur: s.nourrisseur, toit: s.toit, plancher: s.plancher,
      mouvementCadres: s.mouvement && s.actionId ? { actionId: s.actionId, quantite: s.quantite, anneeCire: s.anneeCire } : null,
      hausseQuantite: s.hausse ? s.hausseQuantite : null, tags: [...s.tags],
      typeRucheId: s.typeRucheId && s.typeRucheId !== typeInitial ? s.typeRucheId : null, transvasement: s.transvasement, noteTexte: s.noteTexte, date: new Date(),
    });
    if (estVisiteVide(body)) {
      notice("Renseigne au moins un indicateur de visite.", "erreur");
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
        notice(`Enregistrement impossible : ${erreur.message}`, "erreur");
        return;
      }
      horsLigne = true;
    }
    if (horsLigne) {
      try {
        await queueOfflineVisit(body, operationId);
      } catch (erreur) {
        envoi = false;
        notice(`Visite non gardee sur le telephone : ${erreur.message}`, "erreur");
        return;
      }
    }
    document.dispatchEvent(new CustomEvent("bee:visite-enregistree", { detail: { rucheId } }));
    void remplacer("visite-enregistree", { rucheId, reponse, horsLigne, tournee, identifiant: ruche.identifiant_personnalise, rucherNom: fiche.rucher_nom });
  }

  conteneur.append(el("div", { class: "m-visite" },
    el("div", { class: "m-visite-tete" }, gauche,
      el("h1", { class: "m-visite-ruche" }, `Ruche ${ruche.identifiant_personnalise}`, el("small", {}, fiche.rucher_nom || "Atelier")),
      el("button", { type: "button", class: "m-enregistrer", onclick: () => { void enregistrer(); } }, "Enregistrer")),
    el("div", { class: "m-barres", "aria-hidden": "true" }, barres),
    el("p", { class: "m-barres-libelle" }, ETAPES.join(" · ")),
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
        bouton.textContent = `${libelle} : ajoute`;
      } catch (erreur) {
        bouton.disabled = false;
        notice(`Tag impossible : ${erreur.message}`, "erreur");
      }
    } }, `Ajouter « ${libelle} »`);
    return bouton;
  });
  conteneur.append(el("div", {}, el("div", { class: "m-fait" },
    el("div", { class: "m-fait-rond", "aria-hidden": "true" }, "✓"),
    el("h1", {}, enTournee && !suivante ? "Rucher termine" : `Ruche ${identifiant} enregistree`),
    el("p", {}, enTournee && !suivante ? `${rucherNom || "Atelier"} : ${enTournee.ruches.length} ruches visitees` : rucherNom || "Atelier")),
  (reponse?.avertissements || []).map((texte) => recap("!", "A noter", texte, true)),
  suggestions.length > 0 && recap("#", "Tags suggeres", null, false, el("div", { class: "m-puces m-puces-recap" }, suggestions)),
  horsLigne && recap("☁", "Hors reseau", "Visite gardee sur le telephone : elle sera envoyee automatiquement au retour du reseau."),
  reponse?.id && !horsLigne && el("button", { type: "button", class: "m-lien", onclick: () => { void remplacer("corriger-visite", { visiteId: reponse.id }); } }, "Corriger cette visite"),
  el("div", { class: "m-fait-actions" }, enTournee ? [
    suivante && el("button", { type: "button", class: "m-suivant", onclick: () => choisirRucheTournee(enTournee.rucherId, true) }, `Ruche suivante : ${suivante.nom}`),
    el("button", { type: "button", class: suivante ? "m-lien" : "m-suivant", onclick: () => { terminerTournee(); retour(); } }, "Terminer le rucher"),
  ] : el("button", { type: "button", class: "m-suivant", onclick: () => retour() }, "Retour a la ruche"))));
}

enregistrerEcran("visite", { pleinEcran: true, rendre: rendreVisite });
enregistrerEcran("visite-enregistree", { pleinEcran: true, rendre: rendreEnregistree });
