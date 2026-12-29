// Navigation mobile : enchainement de panneaux et historique du navigateur.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

test("panneaux : un panneau ouvert juste apres en avoir ferme un reste ouvert, et le retour le ferme @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "nav-panneaux-", { ruches: ["R1"] });
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: /Les Acacias/ }).tap();
  await page.getByRole("button", { name: /R1/ }).first().tap();
  // Le rucher a aussi un bouton « Plus d'actions » : attendre la fiche (CI lente).
  await expect(page.locator(".m-titre-fiche")).toHaveText("Ruche R1");
  await page.getByRole("button", { name: "Plus d'actions" }).tap();
  await expect(page.getByRole("dialog", { name: "Actions de la ruche" })).toBeVisible();
  // Fermeture du panneau d'actions puis ouverture immediate du transvasement.
  await page.getByRole("button", { name: "Transvaser" }).tap();
  const transvasement = page.getByRole("dialog", { name: "Transvaser R1" });
  await expect(transvasement).toBeVisible();
  // Le retour d'historique de la premiere fermeture ne doit pas refermer le second panneau.
  await page.waitForTimeout(800);
  await expect(transvasement).toBeVisible();
  // Le bouton retour du telephone ferme ce panneau et laisse la fiche affichee.
  await page.goBack();
  await expect(transvasement).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Ruche R1" })).toBeVisible();
  // Un second retour revient a l'ecran du rucher.
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  expect(erreurs).toEqual([]);
});
