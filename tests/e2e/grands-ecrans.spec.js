// Grands ecrans (lot 7a) : navigation laterale, contenu sans debordement, panneaux en fenetre centree.
const { test, expect } = require("@playwright/test");
const { collecterErreurs, preparerCompte } = require("./aides-mobile");

for (const [largeur, hauteur] of [[1024, 700], [1440, 900]]) {
  test(`grands ecrans ${largeur} px : navigation laterale, contenu, panneau centre @critical`, async ({ browser }) => {
    const contexte = await browser.newContext({ viewport: { width: largeur, height: hauteur } });
    const page = await contexte.newPage();
    const erreurs = collecterErreurs(page);
    await preparerCompte(page, `grand-${largeur}-`, { ruches: ["R1"] });

    const nav = page.locator("#m-onglets");
    for (const nom of ["Accueil", "Ruchers", "Journal", "Atelier"]) await expect(nav.getByText(nom, { exact: true })).toBeVisible();
    const plus = page.locator("#m-visiter");
    await expect(plus).toBeVisible();
    // Navigation a gauche, verticale, pas de barre en bas.
    const boiteNav = await page.locator("#m-dock").boundingBox();
    expect(boiteNav.x).toBe(0);
    expect(boiteNav.height).toBeGreaterThan(hauteur - 2);
    expect(boiteNav.width).toBeLessThan(largeur / 3);
    const boitePlus = await plus.boundingBox();
    expect(boitePlus.x + boitePlus.width).toBeLessThanOrEqual(boiteNav.width);
    if (largeur >= 1200) {
      await expect(plus).toContainText("Nouvelle visite");
      await expect(page.locator("#m-dock .m-marque")).toContainText("Beevarium");
    }
    // Contenu : pas de defilement horizontal, colonne de 760 px au plus.
    const debord = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(debord).toBe(0);
    await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
    const boitePage = await page.locator("#m-ecran .m-page").boundingBox();
    expect(boitePage.x).toBeGreaterThanOrEqual(boiteNav.width);
    expect(boitePage.width).toBeLessThanOrEqual(1100);

    // Panneau d'actions de la ruche : fenetre centree, fermee par Echap.
    await nav.getByText("Ruchers", { exact: true }).click();
    await page.getByRole("button", { name: /Les Acacias/ }).click();
    await page.getByRole("button", { name: /R1/ }).first().click();
    await expect(page.locator(".m-titre-fiche")).toHaveText("Ruche R1");
    await page.getByRole("button", { name: "Plus d'actions sur la ruche" }).click();
    const panneau = page.getByRole("dialog", { name: "Actions de la ruche" });
    await expect(panneau).toBeVisible();
    const boite = await panneau.boundingBox();
    expect(Math.round(boite.width)).toBe(460);
    expect(Math.abs(boite.x + boite.width / 2 - largeur / 2)).toBeLessThan(2);
    expect(boite.y).toBeGreaterThan(0);
    expect(boite.y + boite.height).toBeLessThan(hauteur);
    await page.keyboard.press("Escape");
    await expect(panneau).toHaveCount(0);
    expect(erreurs).toEqual([]);
    await contexte.close();
  });
}

test("grands ecrans : redimensionnement sans rechargement @critical", async ({ browser }) => {
  const contexte = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await contexte.newPage();
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "grand-resize-", { ruches: ["R1"] });
  const dock = page.locator("#m-dock");
  expect((await dock.boundingBox()).width).toBeGreaterThan(200);
  await page.setViewportSize({ width: 1000, height: 700 });
  await expect.poll(async () => (await dock.boundingBox()).width).toBeLessThan(100);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await dock.boundingBox()).width).toBeGreaterThan(300);
  expect((await dock.boundingBox()).y).toBeGreaterThan(600);
  expect(erreurs).toEqual([]);
  await contexte.close();
});
