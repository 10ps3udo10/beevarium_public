// Lecture d'une visite dictee (francais), sans DOM ni reseau : fonctionne hors ligne.
// Prudence avant tout : ce qui n'est pas dit clairement n'est pas renseigne, l'apiculteur relit
// et enregistre lui-meme. Les intentions (« je reviens poser une hausse ») ne sont pas des faits.
import { TAG_CATALOG } from "../state.js";

const NOMBRES = { zero: 0, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13,
  quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30 };
const MOTS_NOMBRES = Object.keys(NOMBRES).join("|");

// Confusions relevees sur de vrais memos (tests/ia-vocale), apres retrait des accents.
const CORRECTIONS = [
  [/\bcouv(?:ent|in|ains)s?\b/g, "couvain"], [/\bvaroi?s\b|\bvaroas?\b/g, "varroa"], [/\bcandi(?:d|de|t|s)\b|\bcandy\b/g, "candi"], [/\bpont\b/g, "ponte"],
  [/\brennes?\b/g, "reine"], [/\b(?:loc|lock|locks|loques)\b/g, "loque"], [/\bcergo frais\b|\bcire gau?ffre\w*|\bcire gaufre\b/g, "cire gaufree"],
  [/\broya(?:l|les|ls|ux)\b/g, "royale"], [/\bcellule\b/g, "cellules"], [/\bgrilles? a reines?\b/g, "grille_reine"],
];

function normaliser(texte) {
  let s = texte.toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/\p{M}/gu, "").replace(/[’'`-]/g, " ").replace(/\s+/g, " ");
  // « neuf » reste un adjectif apres un nom de materiel (« un cadre neuf »).
  s = s.replace(/\bdix (sept|huit|neuf)\b/g, (_, u) => String(10 + NOMBRES[u]))
    .replace(/\b(vingt|trente)(?: et)? (un|une|deux|trois|quatre|cinq|six|sept|huit|neuf)\b/g, (_, d, u) => String(NOMBRES[d] + (NOMBRES[u] ?? 1)))
    .replace(/\b(cadre|corps|nourrisseur|toit|plancher|nid|bois) neuf\b/g, "$1 nouveau")
    .replace(new RegExp(`\\b(?:${MOTS_NOMBRES})\\b`, "g"), (mot) => String(NOMBRES[mot]))
    .replace(/\b0 (?=\d)/g, "0");
  for (const [motif, valeur] of CORRECTIONS) s = s.replace(motif, valeur);
  return s
    // « ni » prolonge la negation ; « Ponte : non » garde sa reponse dans la meme proposition.
    .replace(/,? \bni\b/g, ", pas")
    .replace(/\b(reine vue|ponte|cellules royale|oeufs|grille_reine|nourrisseur|partition|plancher|toit|corps|hausses?)\s*[:,]? (oui|non)\b(?! (?:vue?|presente?|visible)\b)/g, "$1 $2")
    .replace(/ et (?=(?:je|j|il faut|il faudra)\b)/g, ", ");
}

// Intention ou passe : retire de la lecture des champs, garde pour les tags « a faire ».
const A_VENIR_SUITE = /\b(?:il faut|je reviens|je reviendrai|je repasse|il faudra|faudra|il faudrait|je vais|je compte|je pense(?!r)|prevoir|(?:en )?prevoyant|prevu|a prevoir|la prochaine (?:fois|visite)|prochaine visite|(?:je|j|on|l) (?:la |le |les |l |y )?\w+(?:erai|rai|ra)\b|pour (?:poser|mettre|ajouter|retirer|enlever|installer|recolter|detruire|donner)|a (?:poser|mettre|ajouter|retirer|enlever|installer|detruire))\b.*$/;
const A_VENIR_ENTIERE = /\b(?:demain|apres demain|la semaine prochaine|le mois prochain|bientot|plus tard|dans (?:\d+|une?|quelques) (?:jours?|semaines?|mois))\b/;
// Fait date (« au printemps », « il y a 3 semaines ») ou doute : la proposition n'est pas lue.
const AUTRE_MOMENT = /\b(?:au printemps|en automne|en hiver|cet ete|(?:le |l )?(?:mois|printemps|automne|hiver|ete) dernier|il y a (?:\d+|une?|quelques) (?:jours?|semaines?|mois|ans?))\b/;
const DOUTE_ENTIER = /\b(?:je crois|peut etre|il me semble|sans doute|je doute)\b/;
const DOUTE_SUITE = /\b(?:pas sure? (?:d|de|que|qu)|pas certaine?|je ne sais pas|je sais pas|je me demande)\b.*$/;
const PASSE_SUITE = /\b(?:j avais|on avait|(?:l )?(?:ancienne? (?:reine|colonie)|(?:la )?derniere (?:fois|visite)|(?:la )?semaine derniere|hier|l an dernier|l annee derniere))\b.*$/;

// Decoupe en phrases puis en propositions ; les decimales (« 9,5 ») et « 3:5 » restent entieres.
function decouper(texte) {
  const presentes = [];
  const futures = [];
  for (const phrase of texte.split(/[;!?\n]|\.(?!\d)/)) {
    let passee = false;
    for (const partie of phrase.split(/[,:](?!\d)/)) {
      let p = partie.trim();
      if (!p) continue;
      // Un rappel du passe (« l'ancienne reine avait 3 ans, ponte faible ») court jusqu'a la fin de la phrase.
      if (passee && !/^(?:je|j)\b/.test(p)) continue;
      passee = false;
      const passe = p.match(PASSE_SUITE);
      if (passe) { p = p.slice(0, passe.index).trim(); passee = true; }
      if (AUTRE_MOMENT.test(p) || DOUTE_ENTIER.test(p)) continue;
      p = p.replace(DOUTE_SUITE, "").trim();
      if (A_VENIR_ENTIERE.test(p) && !A_VENIR_SUITE.test(p)) { futures.push(p); continue; }
      const venir = p.match(A_VENIR_SUITE);
      if (venir) { futures.push(venir[0]); p = p.slice(0, venir.index).trim(); }
      if (p) presentes.push(p);
    }
  }
  return { presentes, futures };
}

// Quelques mots de liaison, sans traverser un autre sujet ni une negation.
const LIEN = "(?:(?!(?:reine|ponte|oeufs?|couvain|reserves?|provisions|cellules|hausses?|cadres?|colonie|note|pas|non|sans|et|mais|grille_reine|nourrisseur|partition)\\b)\\w+ ){0,3}?";
const VUE = "(?:vue?|visible|presente|trouvee|apercue|reperee)";
// « plus de ponte » seul est ambigu (davantage ou aucune) : la negation doit etre dite (« il n'y a plus de »).
const PLUS = "n (?:\\w+ ){1,2}plus";
const NEGATION = `(?:pas|${PLUS}|aucune?|sans|absence|0)`;
const m = (source) => new RegExp(`\\b(?:${source})\\b`, "g");

// Par champ : motifs du plus sur au plus general. Un texte reconnu est efface avant le motif suivant
// (« pas de reine vue » ne compte pas aussi comme « reine vue ») ; la derniere mention l'emporte.
const LECTURES = {
  reineVue: [
    [m(`reine vue non|reine ${LIEN}(?:pas|non|jamais) (?:ete |encore |bien |du tout ){0,2}${VUE}|reine (?:introuvable|invisible|absente)`), false],
    [m(`${NEGATION} (?:de |la |ma |vu |trouve |apercu |voir |trouver |reussi a (?:voir |trouver )){0,3}(?:de |la )?reine(?: ${VUE})?(?! a (?:changer|remplacer))`), false],
    [m(`reine ${LIEN}${VUE}|(?:vu|trouve|apercu|repere|vois) (?:bien |aussi )?(?:la |une |sa )?(?:belle |jeune |vieille )?reine`), true],
  ],
  ponte: [
    [m(`ponte ${LIEN}(?:non|absente|nulle|arretee|stoppee)|oeufs non|(?:arret|absence) de (?:la )?ponte|(?:reine|elle) (?:ne )?pond (?:pas|plus)|ne pond (?:pas|plus)|ponte pas (?:\\w+ )?${VUE}`), false],
    [m(`${NEGATION} (?:de |d |vu |la |les |un seul ){0,3}(?:ponte|oeufs?)`), false],
    [m(`ponte ${LIEN}(?:oui|presente|reguliere|recente|fraiche|bonne|belle|faible|correcte|active|compacte|normale|importante|visible|vue|en cours|ok)|(?:belle|bonne|jolie|grosse|en|presence de) ponte|oeufs ${LIEN}(?:oui|vus?|presents?|frais|visibles?)|(?:vu|vois|presence|beaucoup|quelques|il y a) (?:de |d |des |les )?(?:oeufs|ponte)|(?:reine|elle) pond`), true],
  ],
  couvain: [
    [m(`couvain ${LIEN}pas (?:\\w+ )?(?:beau|bon|terrible|excellent|regulier|compact|normal)`), undefined],
    [m(`couvain ${LIEN}(?:faible|petit|maigre|insuffisant|pauvre)|(?:peu|tres peu|pas beaucoup) de couvain|(?:faible|petit) couvain`), "faible"],
    [m(`couvain ${LIEN}(?:excellent|magnifique|superbe|splendide|tres beau|tres bon)|(?:excellent|magnifique|superbe|tres beau|tres bon) couvain`), "excellent"],
    [m(`couvain ${LIEN}(?:normal|correct|compact|regulier|beau|bon|ok)|(?:beau|bon) couvain`), "normal"],
  ],
  reserves: [
    [m(`(?:reserves?|provisions) ${LIEN}(?:pas|non) (?:\\w+ )?(?:critiques?|faibles?)`), undefined],
    [m(`(?:reserves?|provisions) ${LIEN}(?:(?:pas|non) (?:\\w+ )?(?:suffisantes?|bonnes?|correctes?)|critiques?|faibles?|insuffisantes?|basses?|vides?|maigres?|nulles?)|(?:peu|pas|${PLUS}|manque|pas assez|pas beaucoup) (?:de |d )?(?:reserves?|provisions)|pas (?:de )?(?:grosses|enormes|tres bonnes|bonnes) (?:reserves|provisions)|(?:faibles|maigres) (?:reserves|provisions)`), "critique"],
    [m(`(?:reserves?|provisions) ${LIEN}(?:abondantes?|pleines?|enormes?|importantes?|tres bonnes?)|(?:beaucoup de|grosses|enormes|tres bonnes) (?:reserves|provisions)`), "abondant"],
    [m(`(?:reserves?|provisions) ${LIEN}(?:correcte?s?|suffisantes?|bonnes?|normales?|moyennes?|ok)|bonnes (?:reserves|provisions)`), "correct"],
  ],
  cellulesRoyales: [
    [m("(?:controle|verifie|cherche|recherche|surveille)\\w* (?:de |des |les )?cellules royale"), undefined],
    [m(`${NEGATION} (?:de |d |vu |trouve ){0,3}cellules(?: royale)?|cellules royale non`), false],
    [m("cellules (?:royale|de sauvete|d essaimage|de supersedure)"), true],
  ],
};

function lire(texte, motifs) {
  let reste = texte;
  let retenu = null;
  for (const [motif, valeur] of motifs) {
    reste = reste.replace(motif, (trouve, ...suite) => {
      const position = suite.find((x) => typeof x === "number");
      if (!retenu || position >= retenu.position) retenu = { position, valeur };
      return "#".repeat(trouve.length);
    });
  }
  return retenu?.valeur;
}

const UN = "(\\d+|une?|la|l|le)";
const quantite = (mot) => (/^\d+$/.test(mot) ? Number(mot) : 1);
const AJOUT = "(?:pose|posee|posees|posant|ajoute|ajoutee?s?|ajoutant|rajoute|rajoutee?s?|mets|met|mis|mise|installe|installee?|insere|glisse|introduis)";
// Cadre qui change de ruche ou sans sens clair : signale, jamais compte.
const DEPLACEMENT = "(?:donne|donnee?s?|prends|pris|prise?s?|transfere|recupere|deplace|echange)";
const RETRAIT = "(?:retire|retiree?s?|enleve|enlevee?s?|preleve|prelevee?s?|sors|sorti|supprime)";

const NATURES = [["gaufree", /gaufree|cire/], ["construit", /construit|bati/], ["nourriture", /nourriture|miel|provisions|reserves/], ["males", /males?\b/],
  ["temoin", /temoin/], ["vieux", /vieux|noirs?\b|ancien/], ["couvain", /couvain/]];
const NATURES_PAR_SENS = { ajout: ["gaufree", "construit", "nourriture", "males", "temoin"], retrait: ["vieux", "couvain", "temoin"] };

function lireMouvements(texte) {
  const trouves = [];
  const reste = [[AJOUT, "ajout"], [RETRAIT, "retrait"], [DEPLACEMENT, null]].reduce((courant, [verbe, sens]) => courant.replace(
    new RegExp(`\\b(pas )?${verbe} (?:aussi |encore |donc )?${UN}? ?((?:vieux |anciens? |beaux? )?cadres?(?!\\w)[^|#]*?)(?= et |\\||$)`, "g"),
    (tout, negation, nombre, groupe) => {
      if (negation) return "#".repeat(tout.length);
      // « j'ajoute 2 cadres sur 10 » : la suite apres « sur » n'est pas la nature du cadre.
      const nature = sens && NATURES.find(([cle, motif]) => NATURES_PAR_SENS[sens].includes(cle) && motif.test(groupe.split(/ (?:sur|dans) /)[0]))?.[0] || null;
      trouves.push({ sens, nature, quantite: nombre ? quantite(nombre) : 1, anneeCire: Number(groupe.match(/\b20\d\d\b/)?.[0]) || null });
      return "#".repeat(tout.length);
    }), texte);
  return { trouves, reste };
}

function lireCadres(texte) {
  // « 7 a 8 cadres » : fourchette, aucun nombre retenu.
  const s = texte.replace(/\b\d+ (?:a|ou) \d+ cadres?\b/g, "#");
  const champs = {};
  const sur = [...s.matchAll(/\b(\d+)(?: cadres?)? (?:de |avec du |a |occupes? par (?:le |du ))?couvain (?:sur|\/) (\d+)\b/g)].pop();
  const couvain = sur || [...s.matchAll(/\b(\d+|une?) cadres? (?:de |avec du |a |occupes? par (?:le |du )|remplis de |pleins de )?couvain\b/g)].pop()
    || [...s.matchAll(/\bcadres? de couvain ?[:|]? ?(\d+)(?! cadres)\b/g)].pop() || [...s.matchAll(/\bcouvain (?:\w+ ){0,2}?sur (\d+) cadres?\b/g)].pop();
  if (couvain) champs.cadresCouvain = quantite(couvain[1]);
  else if (new RegExp(`\\b(?:pas|${PLUS}|aucun|absence|sans) (?:de |du )?couvain\\b(?! (?:mosaique|irregulier|malade))`).test(s)) champs.cadresCouvain = 0;
  const total = sur ? sur[2] : ([...s.matchAll(/\b(\d+) cadres? (?:au total|en tout)\b|\b(?:total|en tout|au total)(?: de| :| \|)? ?(\d+)(?: cadres?)?\b|\bcadres? (?:au total|en tout) ?[:|]? ?(\d+)\b/g)].pop() || []).slice(1).find(Boolean);
  if (total) champs.cadresTotal = Number(total);
  for (const cle of Object.keys(champs)) if (champs[cle] > 100) delete champs[cle];
  if (champs.cadresTotal != null && champs.cadresCouvain > champs.cadresTotal) delete champs.cadresTotal;
  return champs;
}

function lireMateriel(texte) {
  const champs = {};
  const alertes = [];
  for (const [cle, nom, verbes] of [["grille", "grille_reine", true], ["nourrisseur", "nourrisseur", true], ["partition", "partition", true],
    ["plancher", "plancher", false], ["toit", "toit", false], ["corps", "corps", false]]) {
    const valeur = lire(texte, [
      [m(`(?:pas|sans|aucun) (?:de |la |le )?${nom}|${nom} (?:non|absente?|retiree?|enlevee?)${verbes ? `|${RETRAIT} (?:la |le |l )?${nom}` : ""}`), false],
      [m(`${nom} (?:oui|presente?|en place|posee?|installee?)${verbes ? `|(?:${AJOUT}|avec) (?:aussi )?(?:la |le |une? )?${nom}` : ""}`), true],
    ]);
    if (valeur !== undefined) champs[cle] = valeur;
  }
  const pose = [...texte.matchAll(new RegExp(`\\b(pas )?${AJOUT} (?:aussi |encore )?(\\d+|une?|la|les)? ?(?:premiere |deuxieme |troisieme |quatrieme |2eme |3eme |seconde |nouvelle |autre )?hausses?\\b`, "g"))].filter((x) => !x[1]).pop();
  const retrait = texte.match(new RegExp(`\\b${RETRAIT} (?:aussi )?(\\d+|une|la|les|toutes les)? ?hausses?\\b`));
  if (pose) {
    champs.hausse = true;
    champs.hausseQuantite = Math.max(1, quantite(pose[2] || "1"));
  } else if (retrait) {
    // Le formulaire ne sait pas retirer une partie des hausses : on ne devine pas.
    if (["la", "les", "toutes les"].includes(retrait[1])) champs.hausse = false;
    else alertes.push("hausses-retirees");
  } else {
    const presence = lire(texte, [
      [/(?:^|\| ?|il y a |il n y a |y a )pas de hausses?\b|\bhausses? (?:non|absentes?)\b|\bsans hausse\b/g, false],
      [m("hausses? (?:oui|presentes?|en place|pleines?|remplies?|vides?)"), true],
    ]);
    if (presence !== undefined) champs.hausse = presence;
  }
  return { champs, alertes };
}

function lireNote(texte) {
  const trouve = [...texte.matchAll(/\bnote(?: de la ruche| de la colonie| globale| finale| generale)?(?: est| de| a)? ?[:|]? ?([1-5])(?: ?(?:sur|\/|:) ?5\b|(?![\d.,:/]*\d| (?:sur|cadres?|hausses?|cellules|oeufs|abeilles|varroa|kilos?|kg|ruches?)\b))|(?:^|\| ?)([1-5]) ?(?:sur|\/) ?5(?=\s*(?:\||$))/g)].pop();
  return trouve ? Number(trouve[1] || trouve[2]) : undefined;
}

function lireActionCellules(texte) {
  if (/\b(?:laisse|garde|conserve)\w* (?:\w+ )?(?:\d+|une|quelques|la plus belle|les plus belles)(?: \w+){0,2}? cellules\b|\b(?:laisse|garde|conserve)\w* (?:une|la plus belle)\b/.test(texte)) {
    return /\b(?:detrui|supprim|ecras|enlev|retir)\w*/.test(texte) ? "destruction_partielle" : "aucune";
  }
  if (/\bdestruction partielle\b|\bdetrui\w* (?:\w+ )?(?:quelques|certaines|une partie|\d+|une)\b/.test(texte)) return "destruction_partielle";
  if (/\b(?:pas|rien|aucune) (?:d )?(?:action|touche|detrui\w*)\b|\b(?:laisse|garde|conserve)\w* (?:toutes )?(?:les |ces )?cellules\b/.test(texte)) return "aucune";
  if (/\bdestruction totale\b|\b(?:detrui|supprim|ecras)\w* (?:toutes |toutes les |les |tout\b)|\bcellules royale (?:toutes )?(?:detruites|supprimees|ecrasees)\b/.test(texte)) return "destruction_totale";
  return undefined;
}

// Tags que la voix peut poser quand ils sont nommes (« tag a nourrir »). Les familles exclusives (type, statut, format),
// le materiel et ceux qui changent le suivi (colonie morte, quarantaine) restent a poser au doigt.
const FAMILLES_VOCALES = ["Priorite Terrain", "Nourrissement", "Reine", "Couvain", "Sanitaire", "Comportement"];
const TAGS_SENSIBLES = ["colonie morte", "quarantaine"];
const TAGS_VOCAUX = new Set(TAG_CATALOG.filter((g) => FAMILLES_VOCALES.includes(g.category)).flatMap((g) => g.tags).filter((tag) => !TAGS_SENSIBLES.includes(tag)));
const TAGS_CATALOGUE = [...new Set(TAG_CATALOG.flatMap((g) => g.tags))].sort((a, b) => b.length - a.length);

// Tags deduits de ce qui est dit : seulement proposes. `futur` : lu aussi dans les intentions.
const TAGS_DEDUITS = [
  ["a nourrir", /\b(?:faut|faudra|besoin de|pense a|a|vais|urgent de) nourrir\b|\bnourrir (?:rapidement|vite)\b/, true],
  ["sirop donne", /\b(?:donne|ajoute|mets|mis|verse|litres?)\b[^|]*\bsirop\b/], ["candi pose", new RegExp(`\\b${AJOUT}\\b[^|]*\\bcandi\\b`)],
  ["hausse a poser", /\bposer (?:\w+ )*?(?:une|la|les|des|\d+) (?:\w+ )?hausses?\b|\bhausses? a poser\b/, true],
  ["prete recolte", /\bprete? a (?:etre )?recolte\w*/],
  ["douce", /\b(?:colonie|ruche|abeilles?)(?: \w+)? (?:douces?|calmes?)\b/], ["agressive", /\bagressives?\b/],
  ["orpheline", /\borpheline\b/], ["bourdonneuse", /\bbourdonneuse\b/], ["ponte faible", /\bponte (?:\w+ )?faible\b/],
  ["couvain irregulier", /\bcouvain (?:\w+ ){0,2}(?:mosaique|irregulier|clairseme|lacunaire)\b/], ["suspicion maladie", /\bloque\b|\bcouvain (?:\w+ )?malade\b/],
  ["a surveiller", /\ba surveiller\b/, true], ["reine a remplacer", /\breine a (?:remplacer|changer)\b/, true],
  ["varroa a controler", /\bvarroa a controler\b|\bcontroler (?:le |les )?varroa\b/, true], ["pillage", /\bpillage\b/], ["fausse teigne", /\bfausse teigne\b/],
  ["colonie faible", /\bcolonie (?:\w+ )?faible\b/], ["colonie morte", /\bcolonie (?:est )?morte\b/],
];

function lireTags(presentes, futures) {
  const dits = new Set();
  const proposes = new Set();
  const sansTags = presentes.map((p) => p.replace(/(.*?)\btags?\b ?(.*)$/, (tout, avant, suite) => {
    // Tags nommes juste apres « tag », relies par « et » ; la suite de la phrase est lue normalement.
    const nommes = [];
    let reste = suite.replace(/^(?:de |le |la |: ?)/, "");
    for (;;) {
      const tag = TAGS_CATALOGUE.find((x) => reste === x || reste.startsWith(`${x} `));
      if (!tag) break;
      nommes.push(tag);
      reste = reste.slice(tag.length).trim();
      if (!/^(?:et|puis) /.test(reste)) break;
      reste = reste.replace(/^(?:et|puis) (?:le tag |de |le |la )?/, "");
    }
    // « enlever le tag », « le tag a nourrir n'est plus utile » : rien n'est pose.
    const refuse = /\b(?:pas|sans|plus|enlev\w*|retir\w*|supprim\w*|ote[rsz]?)\b/.test(avant) || /^(?:n|ne|est|plus|pas (?:utile|necessaire|besoin|la peine)|a (?:enlever|retirer|supprimer))\b/.test(reste);
    if (!refuse) nommes.forEach((tag) => (TAGS_VOCAUX.has(tag) ? dits : proposes).add(tag));
    return `${avant} # ${refuse ? reste.replace(/^(?:n|ne|est|plus|pas)\b.*$/, "") : reste}`;
  }));
  const nie = (p, position) => /\b(?:pas|aucune?|sans|plus|ni)\b(?: \w+){0,5} ?$/.test(p.slice(0, position));
  for (const [tag, motif, futur] of TAGS_DEDUITS) {
    if (dits.has(tag)) continue;
    if ([...sansTags, ...(futur ? futures : [])].some((p) => { const x = p.match(motif); return x && !nie(p, x.index); })) proposes.add(tag);
  }
  return { dits: [...dits], proposes: [...proposes], sansTags };
}

// Ruches nommees : « ruche 12 », « R3 », « ruche B 7 ». La reconnaissance perd souvent la lettre.
const CITATION = /\b(?:ruches? (?:numero |n )?(?:([b-z]) ?)?(\d+)(?! ?(?:cadres?|hausses?|cellules|kg|kilos?|jours?|corps)\b)|([a-z])(\d{1,3}))\b/g;
function lireRuches(texte) {
  const citees = [];
  for (const x of texte.matchAll(CITATION)) {
    const [lettre, numero] = [x[1] || x[3] || "", Number(x[2] || x[4])];
    // « un cadre donne a la R4 » : autre ruche mentionnee en passant, pas une deuxieme visite.
    const avant = texte.slice(0, x.index);
    if (/\b(?:a|vers|pour|depuis)(?: la| le)? $/.test(avant) && !/\bvisite a(?: la)? $/.test(avant)) continue;
    if (citees.length && /\b(?:de|du|dans|avec)(?: la| le)? $/.test(avant)) continue;
    if (!citees.some((c) => c.numero === numero)) citees.push({ lettre, numero, nom: `${lettre.toUpperCase()}${x[2] || x[4]}` });
  }
  const pluriel = /\btoutes les (?:ruches|colonies)\b|\b(?:[2-9]|\d{2,}) (?:ruches|colonies)\b/.test(texte);
  return { citees, plusieurs: citees.length > 1 || pluriel };
}

function autreRuche(citee, identifiant) {
  const id = String(identifiant || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const nombres = (id.match(/\d+/g) || []).map(Number);
  if (!nombres.includes(citee.numero)) return true;
  const lettre = id.match(/([a-z])[ -]?0*\d+$/)?.[1];
  return Boolean(citee.lettre && lettre && citee.lettre !== lettre);
}

// Rend { champs, mouvement, tags, tagsProposes, alertes, autre } : `champs` ne contient que ce qui a ete dit.
// `alertes` : codes traduits par l'ecran ; `autre` : nom de la ruche dictee si ce n'est pas `identifiant`.
export function analyserVisite(texte, { identifiant = "" } = {}) {
  const resultat = { champs: {}, mouvement: null, tags: [], tagsProposes: [], alertes: [], autre: null };
  const norme = normaliser(texte || "");
  const { citees, plusieurs } = lireRuches(norme);
  if (plusieurs) {
    // Impossible de savoir a quelle ruche rattacher chaque observation : rien n'est rempli.
    resultat.alertes.push("plusieurs-ruches");
    return resultat;
  }
  if (citees[0] && identifiant && autreRuche(citees[0], identifiant)) resultat.autre = citees[0].nom;
  const { presentes, futures } = decouper(norme);
  const { dits, proposes, sansTags } = lireTags(presentes, futures);
  resultat.tags = dits;
  resultat.tagsProposes = proposes;
  const fait = sansTags.join(" | ");
  const { champs, alertes } = resultat;

  const transvasement = /\btransvas\w*/.test(fait);
  const { trouves, reste } = lireMouvements(fait);
  for (const [cle, motifs] of Object.entries(LECTURES)) {
    const valeur = lire(fait, motifs);
    if (valeur !== undefined) champs[cle] = valeur;
  }
  Object.assign(champs, lireCadres(reste));
  const materiel = lireMateriel(fait);
  Object.assign(champs, materiel.champs);
  alertes.push(...materiel.alertes);
  const note = lireNote(fait);
  if (note !== undefined) champs.note = note;
  const action = champs.cellulesRoyales !== false && /\bcellules\b/.test(fait) ? lireActionCellules(fait) : undefined;
  if (action) Object.assign(champs, { cellulesRoyales: true, actionCellules: action });

  if (transvasement) alertes.push("transvasement");
  else if (trouves.length) {
    const premier = trouves.find((x) => x.nature);
    if (premier) resultat.mouvement = premier;
    if (!premier || trouves.length > 1) alertes.push("mouvement-incomplet");
  }
  if (/\bchangement de reine\b|\b(?:introduis|introduit|introduite|remplace) (?:\w+ ){0,2}reine\b|\bnouvelle reine\b/.test(fait)) alertes.push("changement-reine");
  return resultat;
}
