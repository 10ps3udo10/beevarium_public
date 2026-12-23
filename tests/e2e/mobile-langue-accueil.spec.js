// Interface en anglais (navigateur en-US) : navigation, connexion et Accueil traduits.
const { test, expect } = require("@playwright/test");
const { BASE_URL, MOT_DE_PASSE, VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

const CAPTURES = "artifacts/capture";

test.use({ locale: "en-US" });

test.describe("mobile", () => {
  test.use(VUE_MOBILE);

  test("connexion et Accueil en anglais", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await page.goto(`${BASE_URL}/app/`);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
    await expect(page.getByPlaceholder("Email address")).toBeVisible();
    await expect(page.getByPlaceholder("Password")).toBeVisible();

    await preparerCompte(page, "langue-accueil-");
    const onglets = page.locator("#m-onglets");
    for (const nom of ["Home", "Apiaries", "Log", "Workshop"]) await expect(onglets.getByText(nom, { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "New visit" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
    await expect(page.locator(".m-kpis").getByText("Colonies", { exact: true })).toBeVisible();
    await expect(page.locator(".m-kpis").getByText("Needs attention", { exact: true })).toBeVisible();
    await expect(page.locator(".m-kpis").getByText("Honey this year", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "My apiaries" })).toBeVisible();
    await expect(page.getByText("2 hives", { exact: true })).toBeVisible();
    await expect(page.getByText("hives visited")).toBeVisible();
    await page.screenshot({ path: `${CAPTURES}/accueil-en-mobile.png` });

    await page.getByRole("button", { name: "Profile" }).tap();
    await expect(page.getByRole("button", { name: "My account" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    await page.getByRole("button", { name: "Help" }).first().waitFor();
    expect(erreurs).toEqual([]);
  });
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("Accueil en anglais sur grand ecran", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    expect(MOT_DE_PASSE).toBeTruthy();
    await preparerCompte(page, "langue-accueil-d-");
    await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
    await expect(page.locator("#m-onglets").getByText("Home", { exact: true })).toBeVisible();
    await page.screenshot({ path: `${CAPTURES}/accueil-en-desktop.png` });
    expect(erreurs).toEqual([]);
  });
});
