// Suggestions pour la prochaine visite (Premium), sans DOM ni reseau : voir docs/26-suggestions-visite.md.
// `texte` est une cle de traduction ; l'ordre des regles est celui du tableau (le plus urgent d'abord).
const MAX_SUGGESTIONS = 3;
const PETITS_FORMATS = ["ruchette", "nucleus"];

const dans = (mois, debut, fin) => mois >= debut && mois <= fin;

const CAS = [
  ["1", "cellules", "Controler les cellules royales dans 7 jours", (v) => v.cellulesRoyales === true],
  ["2", "reine", "Chercher oeufs et reine dans 7 jours ; envisager un cadre temoin", (v) => v.ponte === false && v.reineVue === false],
  ["3", "reine", "Ponte vue sans la reine : verifier que les oeufs sont toujours la", (v) => v.reineVue === false && v.ponte === true],
  ["4", "reine", "Reine sans ponte : verifier la reprise dans 10 jours", (v) => v.reineVue === true && v.ponte === false && dans(v.mois, 3, 9)],
  ["5", "nourriture", "Verifier les reserves et l'effet du nourrissement dans 7 jours", (v) => v.reserves === "critique"],
  ["6", "couvain", "Revoir la surface de couvain dans 2 semaines", (v) => v.couvain === "faible" && dans(v.mois, 4, 9)],
  ["7", "cellules", "Regarder le cadre temoin dans 4 jours : cellules royales ou non", (v) => v.cadreTemoinAjoute],
  ["8", "reine", "Verifier la ponte de la nouvelle reine dans 3 semaines, sans deranger avant", (v) => v.pose("remereage en cours", "jeune reine")],
  ["9", "comportement", "Retirer le traitement a la date prevue par la notice, puis controler son efficacite par un comptage", (v) => v.pose("traitement varroa")],
  ["10", "comportement", "Colonie faible : verifier qu'elle se redresse, envisager une reunion", (v) => v.note != null && v.note <= 2],
  ["11", "couvain", "Surveiller l'essaimage et poser une hausse", (v) => !v.petit && v.cadresCouvain >= 8 && !v.hausse && dans(v.mois, 4, 6)],
  ["12", "nourriture", "Verifier le remplissage de la hausse", (v) => v.haussePosee],
  ["13", "comportement", "Compter les varroas pour decider de la date du traitement", (v) => dans(v.mois, 7, 8) && !v.porte("traitement varroa")],
  ["14", "nourriture", "Completer les reserves avant l'hiver : soupeser la ruche", (v) => ["correct", "critique"].includes(v.reserves) && dans(v.mois, 9, 10)],
  ["15", "nourriture", "Verifier les reserves du corps et compter les varroas", (v) => v.haussesRetirees],
  ["17", "comportement", "Verifier dans 7 jours que la colonie occupe son nouveau contenant", (v) => v.transvasement],
  ["18", "couvain", "Prevoir le passage en ruche", (v) => v.petit && !v.transvasement && v.cadresCouvain >= 5 && dans(v.mois, 4, 7)],
  ["19", "reine", "Introduire une reine ou un cadre de jeune couvain sans tarder", (v) => v.pose("orpheline")],
  ["20", "nourriture", "Colonie en difficulte : nourrir et reduire le volume avec une partition", (v) => v.couvain === "faible" && v.reserves === "critique"],
  // Par tag. Le dernier element liste les cas qui disent deja la meme chose.
  ["T1", "reine", "Reunir ou remerer sans tarder", (v) => v.pose("bourdonneuse")],
  ["T2", "reine", "Prevoir le remplacement de la reine", (v) => v.pose("reine a remplacer", "vieille reine")],
  ["T3", "couvain", "Revoir la ponte et l'aspect du couvain dans 10 jours", (v) => v.pose("ponte faible", "couvain irregulier"), ["6"]],
  ["T4", "nourriture", "Nourrir, puis verifier les reserves dans 7 jours", (v) => v.pose("a nourrir", "reserves faibles"), ["5", "20"]],
  ["T5", "nourriture", "Verifier dans 7 jours ce qui a ete consomme", (v) => v.pose("candi pose", "sirop donne"), ["5"]],
  ["T9", "couvain", "Revoir sous 7 jours sans echanger de cadres ; demander un avis sanitaire", (v) => v.pose("suspicion maladie", "quarantaine")],
  ["T10", "comportement", "Reduire l'entree et verifier que le pillage a cesse", (v) => v.pose("pillage")],
  ["T11", "comportement", "Retirer les cadres atteints et resserrer la colonie", (v) => v.pose("fausse teigne")],
  ["T12", "comportement", "Suivre le comportement ; envisager de changer de reine", (v) => v.pose("agressive", "essaimeuse")],
  ["T13", "cellules", "Verifier cellules royales et ponte dans 3 semaines", (v) => v.pose("division prevue", "essaim recent"), ["1"]],
  ["T14", "comportement", "Apporter le materiel a la prochaine visite", (v) => v.pose("cadres a renouveler", "manque cadres", "plancher a nettoyer", "toit a verifier")],
];

// `saisie` : observations de la visite, `tagsPoses` (par cette visite), `tagsRuche` (deja poses), `format`, `mois` (1 a 12).
export function suggestionsSuivi(saisie) {
  const poses = new Set(saisie.tagsPoses || []);
  const portes = new Set([...(saisie.tagsRuche || []), ...poses]);
  if (portes.has("colonie morte")) return [];
  const v = {
    ...saisie,
    petit: PETITS_FORMATS.includes(saisie.format),
    pose: (...tags) => tags.some((tag) => poses.has(tag)),
    porte: (tag) => portes.has(tag),
  };
  const retenus = [];
  for (const [id, caseCochee, texte, condition, doublons = []] of CAS) {
    if (condition(v) && !doublons.some((d) => retenus.some((r) => r.id === d))) retenus.push({ id, case: caseCochee, texte });
  }
  return retenus.slice(0, MAX_SUGGESTIONS);
}
