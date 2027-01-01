// Lot 7a, tache B : deux colonnes Ruchers/Journal a 1440 px, pile inchangee a 390 px.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.describe("Deux colonnes sur grand ecran", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("rucher + fiche cote a cote, remplacement, retour navigateur", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparerCompte(page, "colonnes", { rucher: "Les Acacias", ruches: ["R1", "R2"] });
    await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
    await page.getByRole("button", { name: /Les Acacias/ }).click();
    await page.locator(".m-ruche-ligne", { hasText: "R1" }).click();
    const gauche = page.locator(".m-col-maitre");
    const droite = page.locator(".m-col-detail");
    await expect(gauche.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
    await expect(droite.getByRole("heading", { name: /R1/ })).toBeVisible();
    await expect(droite.locator(".m-retour")).toBeHidden();
    const largeur = (await gauche.boundingBox()).width;
    expect(largeur).toBeGreaterThan(375);
    expect(largeur).toBeLessThan(385);

    // Une autre ruche remplace la fiche de droite, sans entree d'historique.
    const longueur = await page.evaluate(() => history.length);
    await gauche.locator(".m-ruche-ligne", { hasText: "R2" }).click();
    await expect(droite.getByRole("heading", { name: /R2/ })).toBeVisible();
    expect(await page.evaluate(() => history.length)).toBe(longueur);

    // Retour navigateur : la fiche se ferme, le rucher reste.
    await page.goBack();
    await expect(page.locator(".m-col-detail")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
    expect(erreurs).toEqual([]);
  });

  test("Journal : liste et detail de visite cote a cote", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    const { api, ruches } = await preparerCompte(page, "colonnesj", { ruches: ["R1"] });
    await api.post("/visites", { ruche_id: ruches[0].id, date_visite: new Date().toISOString(), note_texte: "Visite colonnes", statut_validation: "valide" });
    await page.locator("#m-onglets").getByText("Journal", { exact: true }).click();
    await page.locator(".m-journal-ligne", { hasText: "R1" }).first().click();
    await expect(page.locator(".m-col-maitre .m-journal-ligne").first()).toBeVisible();
    await expect(page.locator(".m-col-detail")).toBeVisible();
    await expect(page.locator(".m-col-detail .m-retour")).toBeHidden();
    await page.goBack();
    await expect(page.locator(".m-col-detail")).toHaveCount(0);
    await expect(page.locator(".m-journal-ligne").first()).toBeVisible();
    expect(erreurs).toEqual([]);
  });
});

test.describe("Telephone inchange", () => {
  test.use(VUE_MOBILE);

  test("rucher puis fiche restent en pile", async ({ page }) => {
    await preparerCompte(page, "colonnestel", { ruches: ["R1"] });
    await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
    await page.getByRole("button", { name: /Les Acacias/ }).click();
    await page.locator(".m-ruche-ligne", { hasText: "R1" }).click();
    await expect(page.locator(".m-colonnes")).toHaveCount(0);
    await expect(page.locator(".m-retour")).toBeVisible();
    await page.locator(".m-retour").click();
    await expect(page.locator(".m-ruche-ligne", { hasText: "R1" })).toBeVisible();
  });
});
