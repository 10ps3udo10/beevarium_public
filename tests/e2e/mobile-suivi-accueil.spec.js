// « A surveiller » avec points notes et suggestions (Accueil, rucher), bouton de retour pendant la beta.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, emailUnique, clientApi, creerRucher, creerRuche, preparerCompte, seConnecter, verifierOnglets, MOT_DE_PASSE, BASE_URL } = require("./aides-mobile");

test.use(VUE_MOBILE);

const POINT = "Surveiller le guepier";
const SUGGESTION = "Suggestion : Contrôler les cellules royales dans 7 jours";

// R1 : rien ; R2 : point note sans motif ; R3 : visite avec cellules royales.
async function preparerDonnees(api, [rien, notee, visitee]) {
  await api.put(`/ruches/${notee.id}/points`, { cases: ["reine"], libres: [POINT] });
  await api.post("/visites", { ruche_id: visitee.id, cellules_royales: true, note_ruche: 4 });
  // Le tag ecarte la suggestion de comptage des varroas en juillet-aout : R1 reste hors liste toute l'annee.
  await api.post(`/ruches/${rien.id}/tags`, { libelle: "traitement varroa" });
  await api.post("/visites", { ruche_id: rien.id, note_ruche: 4 });
}

async function ouvrirRucher(page) {
  await page.locator('#m-onglets [data-onglet="ruchers"]').tap();
  await page.locator(".m-rucher-ligne", { hasText: "Les Acacias" }).tap();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Les Acacias");
}

const sansDebordement = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("point note et suggestion : Accueil, panneau, rucher et tri", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "suivi", { ruches: ["R1", "R2", "R3"] });
  await preparerDonnees(api, ruches);
  // R4 : un motif, donc en tete du tri malgre son nom. R1 : tag pose en visite puis retire, sans suggestion.
  const faible = await creerRuche(api, ruches[0].rucher_id, "R4");
  await api.post("/visites", { ruche_id: faible.id, note_ruche: 1 });
  await api.post("/visites", { ruche_id: ruches[0].id, note_ruche: 4, tags_ajoutes: ["pillage"] });
  const { tags } = await api.get(`/ruches/${ruches[0].id}`);
  await api.del(`/ruches/${ruches[0].id}/tags/${tags.find((tag) => tag.libelle === "pillage").id}`);
  await page.reload();
  const cartes = page.locator(".m-surveiller-liste .m-surveiller");
  await expect(cartes.filter({ hasText: "R2" })).toContainText(POINT);
  await expect(cartes.filter({ hasText: "R2" })).toContainText("Reine");
  await expect(cartes.filter({ hasText: "R3" })).toContainText(SUGGESTION);
  await expect(cartes.filter({ hasText: "R1" })).toHaveCount(0);
  await expect(page.locator(".m-kpi", { hasText: "À surveiller" }).locator("strong")).toHaveText("3");
  expect(await sansDebordement(page)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await sansDebordement(page)).toBe(true);
  await page.setViewportSize(VUE_MOBILE.viewport);
  await page.getByRole("button", { name: "Tout voir" }).tap();
  await expect(page.getByRole("dialog", { name: "À surveiller" })).toContainText(POINT);
  await page.keyboard.press("Escape");
  await ouvrirRucher(page);
  const carte = page.locator(".m-carte", { hasText: "Ruches à surveiller" });
  await expect(carte).toContainText(POINT);
  await expect(carte).toContainText(SUGGESTION);
  await expect(carte).not.toContainText("R1");
  await page.getByLabel("Trier par").selectOption("surveiller");
  expect(await page.locator(".m-ruche-ligne strong").allTextContents()).toEqual(["R4", "R2", "R3", "R1"]);
  expect(erreurs).toEqual([]);
});

test("compte gratuit : points notes, aucune suggestion", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("suivigratuit");
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: false },
  });
  expect(inscription.status()).toBe(201);
  await page.context().clearCookies();
  // Une cible en beta donne Premium a tout nouveau compte : le statut gratuit est impose au client.
  await page.route(/\/auth\/(login|me)$/, async (route) => {
    const reponse = await route.fetch();
    const corps = await reponse.json();
    if (corps.user) corps.user.is_premium = false;
    else corps.is_premium = false;
    await route.fulfill({ response: reponse, json: corps });
  });
  const api = await clientApi(page, email);
  const rucher = await creerRucher(api, "Les Acacias");
  const ruches = [];
  for (const identifiant of ["R1", "R2", "R3"]) ruches.push(await creerRuche(api, rucher.id, identifiant));
  await preparerDonnees(api, ruches);
  await seConnecter(page, email);
  await verifierOnglets(page);
  const cartes = page.locator(".m-surveiller-liste .m-surveiller");
  await expect(cartes.filter({ hasText: "R2" })).toContainText(POINT);
  await expect(cartes).toHaveCount(1);
  await expect(page.getByText(/Suggestion :/)).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

for (const beta of [true, false]) {
  test(`bouton Envoyer un retour ${beta ? "present en beta" : "absent hors beta"}`, async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await page.route("**/auth/inscription", (route) => route.fulfill({ json: { ouverte: true, beta } }));
    await preparerCompte(page, "suivibeta", { ruches: [] });
    const reponse = page.waitForResponse("**/auth/inscription");
    await page.reload();
    await reponse;
    await expect(page.locator(".m-rucher-carte")).toBeVisible();
    const bouton = page.getByRole("button", { name: "Envoyer un retour" });
    if (beta) {
      await bouton.tap();
      await expect(page.getByRole("dialog", { name: "Votre retour" })).toBeVisible();
    } else {
      await expect(bouton).toHaveCount(0);
    }
    expect(erreurs).toEqual([]);
  });
}
