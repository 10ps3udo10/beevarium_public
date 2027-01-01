// Construction du corps d'une visite de ruche, sans DOM.
export function construireVisite(v) {
  return {
    ruche_id: v.rucheId,
    visite_rucher_id: null,
    reine_vue: v.reineVue,
    presence_ponte: v.ponte,
    etat_couvain: v.couvain || null,
    nombre_cadres_couvain: v.cadresCouvain,
    nombre_cadres_total: v.cadresTotal,
    reserves_nourriture: v.reserves || null,
    // Cellules royales : l'action n'a de sens que si elles sont signalees (meme regle que le serveur).
    cellules_royales: v.cellulesRoyales ?? null,
    action_cellules_royales: v.cellulesRoyales ? v.actionCellules ?? null : null,
    note_ruche: v.note,
    corps_present: v.corps,
    hausse_presente: v.hausse,
    partition_presente: v.partition,
    grille_a_reine_presente: v.grille,
    nourrisseur_present: v.nourrisseur,
    toit_present: v.toit,
    plancher_present: v.plancher,
    source_saisie: "manuelle",
    statut_validation: "valide",
    action_ids: [],
    interventions: [],
    mouvements_cadres: v.mouvementCadres
      ? [{ ref_action_cadre_id: v.mouvementCadres.actionId, quantite: v.mouvementCadres.quantite, annee_cire: v.mouvementCadres.anneeCire }]
      : [],
    mouvements_hausses: v.hausse && v.hausseQuantite != null
      ? [{ quantite_delta: v.hausseQuantite, note: "Hausses notees en visite" }]
      : [],
    tags_ajoutes: [...(v.tags || [])],
    // Toujours envoyes : les points de la visite remplacent les precedents, meme vides.
    points_surveiller: { cases: [...(v.points?.cases || [])], libres: (v.points?.libres || []).map((x) => x.trim()).filter(Boolean) },
    // Note libre (dictee ou tapee) : bords retires, vide = pas de note, comme le serveur.
    note_texte: (v.noteTexte || "").trim() || null,
    ...(v.typeRucheId ? { ref_type_ruche_id: v.typeRucheId } : {}),
    // Heure de saisie : une visite synchronisee plus tard garde la bonne date.
    date_visite: v.date.toISOString(),
    ...(v.transvasement ? { transvasement: v.transvasement } : {})
  };
}

// Meme regle que le serveur (`_validate_visite_has_content`) : seules les observations,
// actions, mouvements et note libre comptent ; ruche, date, source, statut et materiel present non.
const OBSERVATIONS = ["reine_vue", "presence_ponte", "etat_couvain", "nombre_cadres_couvain", "reserves_nourriture", "cellules_royales", "agressivite", "note_ruche", "nombre_cadres_total"];
const ACTIONS = ["action_ids", "interventions", "mouvements_cadres", "mouvements_hausses", "tags_ajoutes"];

export function estVisiteVide(body) {
  return OBSERVATIONS.every((cle) => body[cle] == null || body[cle] === "")
    && !body.note_texte?.trim()
    && ACTIONS.every((cle) => !body[cle]?.length)
    && !body.points_surveiller?.cases.length && !body.points_surveiller?.libres.length
    && !body.transvasement && !body.ref_type_ruche_id;
}

// Ecart du nombre total de cadres : +quantite pour un ajout, -quantite pour un retrait, 0 sinon.
export function deltaCadres(libelleAction, quantite) {
  const libelle = (libelleAction || "").toLowerCase();
  if (libelle.startsWith("ajout")) return quantite;
  if (libelle.startsWith("retrait")) return -quantite;
  return 0;
}
