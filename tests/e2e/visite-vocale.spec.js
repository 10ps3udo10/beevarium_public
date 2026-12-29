// Lecture d'une visite dictee (js/noyau/visite-vocale.js) : transcriptions reelles de TinyASR, puis formulations a risque.
const { test, expect } = require("@playwright/test");

const BASE_URL = process.env.BEEVARIUM_APP_URL || "http://127.0.0.1:18001";
const VIDE = { champs: {}, mouvement: null, tags: [], tagsProposes: [], alertes: [], autre: null };

// [texte, identifiant de la ruche ouverte, resultat attendu (le reste est vide)]
const CAS = [
  // Memos reels, erreurs de reconnaissance comprises.
  ["Enregistrement 1. Ruche 12, reine vue ponte présente, note 4 sur 5.", "R12", { champs: { reineVue: true, ponte: true, note: 4 } }],
  ["R3, réserve critique, il faut nourrir rapidement. Je pose le tag à nourrir. Note 2.", "R3", { champs: { reserves: "critique", note: 2 }, tags: ["a nourrir"] }],
  ["Visite de la ruche B7 aux Acacias, 8 cadres de couvent sur 10: Couvain compact, colonie calme, je pose une deuxième hausse", "B7",
    { champs: { cadresCouvain: 8, cadresTotal: 10, couvain: "normal", hausse: true, hausseQuantite: 1 }, tagsProposes: ["douce"] }],
  ["Ruche 5, pas de reine vue, pas d'œufs, quelques cellules royales sur le cadre 4. Un risque d'essaimage, je laisse une cellule et je détruis les autres. Note 3:5.", "R5",
    { champs: { reineVue: false, ponte: false, cellulesRoyales: true, actionCellules: "destruction_partielle", note: 3 } }],
  ["Récolte au rucher du verger. La ruche V2, deux hausses pleines, environ 18 kg, sur la V4, une hausse 9,5 kg", "V2", { alertes: ["plusieurs-ruches"] }],
  ["Contrôle Varois sur R8. Comptage au sucre glace, 6 varois pour 300 abeilles, soit 2%. Le couvain étant mosaïque à surveiller.", "R8", { tagsProposes: ["couvain irregulier", "a surveiller"] }],
  ["Changement de reine sur la ruche 14. L'ancienne reine avait environ 3 ans, ponte faible. J'introduis une reine buckfast marquée en bleu née cette année.", "R14", { alertes: ["changement-reine"] }],
  ["Ruche R2, transvasement de la ruchette vers une dadant 10 cadres. Je mets les cinq cadres, deux cadres de cergo frais de chaque côté et un cadre de nourriture. La reine est vue sur le deuxième cadre ponte régulière. J'ajoute un nourrisseur avec un litre de sirop. Note 4 sur 5, colonie douce. Je reviens dans dix jours pour poser la grille à reine et la première hausse.", "R2",
    { champs: { reineVue: true, ponte: true, nourrisseur: true, note: 4 }, tagsProposes: ["sirop donne", "hausse a poser", "douce"], alertes: ["transvasement"] }],
  ["7 colonies fortes avec 8 à 10 cadres de couvain, reine vue ou pont récente. R4 et R9 faibles.", "R4", { alertes: ["plusieurs-ruches"] }],
  // Formulations a risque.
  ["Reine vue oui, ponte non, couvain faible, réserves abondantes, cellules royales non, cadres de couvain 4, cadres au total 10, nourrisseur présent, pas de grille à reine, note 3", "R1",
    { champs: { reineVue: true, ponte: false, couvain: "faible", reserves: "abondant", cellulesRoyales: false, cadresCouvain: 4, cadresTotal: 10, nourrisseur: true, grille: false, note: 3 } }],
  ["j'ai pas vu la reine mais il y a des œufs couvain magnifique six cadres de couvain sur dix réserves correctes pas de cellules royales j'ajoute deux cadres de cire gaufrée note 4", "R1",
    { champs: { reineVue: false, ponte: true, couvain: "excellent", reserves: "correct", cellulesRoyales: false, cadresCouvain: 6, cadresTotal: 10, note: 4 },
      mouvement: { sens: "ajout", nature: "gaufree", quantite: 2, anneeCire: null } }],
  ["Reine non vue. Ah si, reine vue sur le cadre 3. J'enlève la hausse", "R1", { champs: { reineVue: true, hausse: false } }],
  ["Je retire un cadre. Je note 3 cadres de couvain. Le couvain n'est pas très beau", "R1", { champs: { cadresCouvain: 3 }, alertes: ["mouvement-incomplet"] }],
  ["J'ai donné un cadre de couvain à la R4. Je ne pose pas de hausse.", "R1", { alertes: ["mouvement-incomplet"] }],
  ["Pas besoin de nourrir, colonie pas agressive, pas de loque. Il faudra poser une hausse la semaine prochaine", "R1", { tagsProposes: ["hausse a poser"] }],
  ["La dernière fois la reine était vue, réserves critiques. Il faudra nourrir, note 3", "R1", { champs: { note: 3 }, tagsProposes: ["a nourrir"] }],
  ["Tag colonie morte", "R1", { tagsProposes: ["colonie morte"] }],
  ["Note 45, note 4 sur 10, il fait beau", "R1", {}],
  ["Ruche 12, reine vue", "R5", { champs: { reineVue: true }, autre: "12" }],
  // Contresens releves en revue : negation, passe, doute, tag refuse, phrase sans ponctuation.
  ["Pas beaucoup de réserves", "R1", { champs: { reserves: "critique" } }],
  ["Pas de grosses provisions, pas beaucoup de couvain", "R1", { champs: { reserves: "critique", couvain: "faible" } }],
  ["J'avais ajouté une hausse au printemps. J'ai ajouté une hausse il y a trois semaines. Note 4", "R1", { champs: { note: 4 } }],
  ["Pas sûr d'avoir vu la reine. Reine vue je crois. Ponte présente", "R1", { champs: { ponte: true } }],
  ["Tu peux enlever le tag orpheline", "R1", {}],
  ["Tag à surveiller pas orpheline", "R1", { tags: ["a surveiller"] }],
  ["Le tag à nourrir n'est plus utile", "R1", {}],
  ["Tag à surveiller et reine à remplacer", "R1", { tags: ["a surveiller", "reine a remplacer"] }],
  ["je pose le tag à nourrir reine vue ponte ok 5 cadres de couvain", "R1", { champs: { reineVue: true, ponte: true, cadresCouvain: 5 }, tags: ["a nourrir"] }],
  ["", "R1", {}],
];

test("lecture des visites dictees", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/legal.html`);
  const lus = await page.evaluate(async (cas) => {
    const { analyserVisite } = await import("/app/js/noyau/visite-vocale.js");
    return cas.map(([texte, identifiant]) => analyserVisite(texte, { identifiant }));
  }, CAS);
  CAS.forEach(([texte, , attendu], i) => expect.soft(lus[i], texte).toEqual({ ...VIDE, ...attendu }));
});
