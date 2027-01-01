// Suggestions de suivi en fin de visite (Premium, docs/26) : regles, ajout, refus, hors ligne, compte gratuit.
const { test, expect } = require("@playwright/test");
const { BASE_URL, MOT_DE_PASSE, VUE_MOBILE, emailUnique, collecterErreurs, clientApi, creerRucher, creerRuche, seConnecter, verifierOnglets, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

test("regles : ordre, trois au plus, mois, doublons et colonie morte", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/legal.html`);
  const r = await page.evaluate(async () => {
    const { suggestionsSuivi } = await import("/app/js/noyau/suggestions-visite.js");
    const ids = (saisie) => suggestionsSuivi({ format: "dadant", mois: 5, ...saisie }).map((x) => x.id);
    return {
      rien: ids({}),
      trois: ids({ cellulesRoyales: true, ponte: false, reineVue: false, reserves: "critique", couvain: "faible" }),
      hiver: ids({ couvain: "faible", mois: 12 }),
      doublon: ids({ reserves: "critique", tagsPoses: ["a nourrir"] }),
      dejaPose: ids({ tagsRuche: ["orpheline"] }),
      petite: ids({ format: "ruchette", cadresCouvain: 5 }),
      traitement: ids({ mois: 7, tagsRuche: ["traitement varroa"] }),
      transvasee: ids({ format: "ruchette", cadresCouvain: 5, transvasement: true }),
      morte: ids({ cellulesRoyales: true, tagsPoses: ["colonie morte"] }),
    };
  });
  expect(r).toEqual({ rien: [], trois: ["1", "2", "5"], hiver: [], doublon: ["5"], dejaPose: [], petite: ["18"], transvasee: ["17"], traitement: [], morte: [] });
});

const ouvrirNotes = async (page, rucheId) => {
  await page.evaluate(async (id) => (await import("/app/js/mobile/routeur.js")).pousser("visite", { rucheId: id }), rucheId);
  await expect(page.locator(".m-visite")).toBeVisible();
  await page.getByRole("group", { name: "Cellules royales" }).getByRole("button", { name: "Oui" }).tap();
  const suivant = page.locator(".m-visite-pied .m-suivant");
  for (const etape of ["Cadres", "Matériel", "Notes"]) {
    await expect(suivant).toHaveText(`Suivant : ${etape} →`);
    await page.waitForTimeout(450); // le formulaire ignore un double appui pendant le defilement
    await suivant.tap();
  }
};

test("ajout et refus d'une suggestion, hors ligne compris", async ({ page, context }) => {
  await page.clock.setFixedTime(new Date("2026-05-15T10:00:00"));
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2esugg", { ruches: ["S1"] });
  await ouvrirNotes(page, ruches[0].id);
  await context.setOffline(true);
  const zone = page.locator(".m-suggestions");
  await expect(zone).toContainText("Contrôler les cellules royales dans 7 jours");
  await page.getByRole("button", { name: "orpheline" }).tap();
  await expect(zone).toContainText("Introduire une reine");
  await page.getByRole("button", { name: /^Ignorer la suggestion : Introduire/ }).tap();
  await expect(zone).not.toContainText("Introduire une reine");
  await page.getByRole("button", { name: /^Ajouter la suggestion : Contrôler/ }).tap();
  await expect(zone).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Point libre 1" })).toHaveValue("Contrôler les cellules royales dans 7 jours");
  await context.setOffline(false);
  await page.getByRole("button", { name: "Enregistrer la visite" }).tap();
  await expect(page.locator(".m-fait")).toBeVisible();
  await expect.poll(async () => (await api.get(`/ruches/${ruches[0].id}/points`))).toMatchObject({ cases: ["cellules"], libres: ["Contrôler les cellules royales dans 7 jours"] });
  expect(erreurs.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|Load failed/.test(e))).toEqual([]);
});

test("compte gratuit : aucune suggestion", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-05-15T10:00:00"));
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2esugggr");
  const r = await page.request.post(`${BASE_URL}/auth/register`, { data: { email, prenom: "Free", password: MOT_DE_PASSE, is_premium: false } });
  expect(r.status()).toBe(201);
  await page.context().clearCookies();
  const api = await clientApi(page, email);
  const ruche = await creerRuche(api, (await creerRucher(api, "Gratuit")).id, "G1");
  await seConnecter(page, email);
  await verifierOnglets(page);
  await ouvrirNotes(page, ruche.id);
  await expect(page.locator("#m-visite-note-texte")).toBeVisible();
  await expect(page.locator(".m-suggestions")).toBeHidden();
  expect(erreurs).toEqual([]);
});
