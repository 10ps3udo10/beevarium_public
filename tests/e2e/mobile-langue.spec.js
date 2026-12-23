// Langue de l'interface : detection automatique, choix dans Mon compte, variante britannique.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirCompte(page) {
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: /^(Mon compte|My account)$/ }).tap();
}

test.describe("navigateur en-US", () => {
  test.use({ locale: "en-US" });

  test("anglais automatique, puis choix du francais conserve apres rechargement", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparerCompte(page, "langue-us-", { ruches: [] });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await ouvrirCompte(page);
    await expect(page.getByRole("button", { name: "Automatic" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("English (US)")).toBeVisible();
    await page.getByRole("button", { name: "Francais" }).tap();
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await ouvrirCompte(page);
    await expect(page.getByRole("button", { name: "Francais" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "English" }).tap();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await ouvrirCompte(page);
    await expect(page.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
    expect(erreurs).toEqual([]);
  });
});

test.describe("navigateur en-GB", () => {
  test.use({ locale: "en-GB" });

  test("variante britannique", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparerCompte(page, "langue-gb-", { ruches: [] });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await ouvrirCompte(page);
    await expect(page.getByText("English (UK)")).toBeVisible();
    expect(erreurs).toEqual([]);
  });
});

test("navigateur fr-FR : francais par defaut", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "langue-fr-", { ruches: [] });
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await ouvrirCompte(page);
  await expect(page.getByRole("button", { name: "Automatique" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Francais", { exact: true }).last()).toBeVisible();
  expect(erreurs).toEqual([]);
});

const PAGES_PUBLIQUES = ["legal", "privacy", "terms", "accessibility"];

test.describe("pages publiques en-US", () => {
  test.use({ locale: "en-US" });

  test("les liens du Profil menent aux pages .en.html, qui repondent et renvoient au francais", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparerCompte(page, "langue-pages-en-", { ruches: [] });
    await page.getByRole("button", { name: "Profile" }).tap();
    for (const nom of PAGES_PUBLIQUES) {
      await expect(page.locator(`a[href="./${nom}.en.html"]`)).toHaveCount(1);
      const reponse = await page.request.get(new URL(`${nom}.en.html`, page.url()).href);
      expect(reponse.status()).toBe(200);
      expect(await reponse.text()).toContain("This is a translation; the French version is the legally binding one.");
    }
    await page.goto(new URL("privacy.en.html", page.url()).href);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator('a[href="./privacy.html"]')).toBeVisible();
    expect(erreurs).toEqual([]);
  });
});

test("pages publiques fr-FR : les liens du Profil restent en francais", async ({ page }) => {
  await preparerCompte(page, "langue-pages-fr-", { ruches: [] });
  await page.getByRole("button", { name: "Profil" }).tap();
  for (const nom of PAGES_PUBLIQUES) {
    await expect(page.locator(`a[href="./${nom}.html"]`)).toHaveCount(1);
    await expect(page.locator(`a[href="./${nom}.en.html"]`)).toHaveCount(0);
    const reponse = await page.request.get(new URL(`${nom}.html`, page.url()).href);
    expect(await reponse.text()).toContain(`href="./${nom}.en.html"`);
  }
});
