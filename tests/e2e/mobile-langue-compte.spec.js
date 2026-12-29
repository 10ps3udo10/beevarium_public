// Traduction anglaise : Mon compte (exploitation, double authentification, tags favoris, registre, notifications),
// pastille de tag systeme et message d'erreur du serveur.
const { test, expect } = require("@playwright/test");
const { BASE_URL, VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);
test.use({ locale: "en-US" });

async function ouvrirCompte(page) {
  await page.getByRole("button", { name: "Profile" }).tap();
  await page.getByRole("button", { name: "My account" }).tap();
}

test("Mon compte complet en anglais", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "lc-compte-", { ruches: [] });
  await ouvrirCompte(page);
  await expect(page.getByText("First name", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "My operation" })).toBeVisible();
  await expect(page.getByText("Name or company name")).toBeVisible();
  await expect(page.getByText("Address", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save farm details" })).toBeVisible();
  await page.fill("#m-exploit-siret", "123");
  await page.getByRole("button", { name: "Save farm details" }).tap();
  await expect(page.getByText("Invalid SIRET: it must have 14 digits.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Language" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Automatic" })).toBeVisible();

  // Double authentification
  await page.getByRole("button", { name: "Two-factor authentication" }).tap();
  await expect(page.getByText("Two-factor authentication is off.")).toBeVisible();
  await expect(page.getByText("New phone or lost phone")).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("mauvais-mot-de-passe");
  await page.getByRole("button", { name: "Turn on", exact: true }).tap();
  await expect(page.getByText("Incorrect password.")).toBeVisible();
  await page.goBack();

  // Tags favoris : familles et noms de tags systeme traduits
  await page.getByRole("button", { name: "Favorite tags" }).tap();
  await expect(page.getByText("These tags are suggested first during a visit.")).toBeVisible();
  await expect(page.getByText("Field priority")).toBeVisible();
  await expect(page.getByText("Hive type", { exact: true })).toBeVisible();
  await expect(page.getByText("queenless", { exact: true })).toBeVisible();
  await page.goBack();

  // Registre d'elevage (compte Premium)
  await page.getByRole("button", { name: "Livestock register" }).tap();
  await expect(page.getByRole("button", { name: /Download the spreadsheet|Export anyway/ })).toBeVisible();
  await expect(page.getByText("From (optional)")).toBeVisible();
  await page.goBack();

  // Notifications
  await page.getByRole("button", { name: "Notifications" }).tap();
  await expect(page.getByText("Service notifications. Choose the reminders you want to receive.")).toBeVisible();
  await expect(page.getByText("Summary of hives to watch").first()).toBeVisible();
  await expect(page.getByText("\"No visit\" thresholds")).toBeVisible();
  await expect(page.getByText("Every week")).toBeAttached();
  expect(erreurs).toEqual([]);
});

test("pastille de tag systeme traduite, valeur serveur inchangee", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "lc-tag-", { ruches: ["R1"] });
  await api.post(`/ruches/${ruches[0].id}/tags`, { libelle: "orpheline" });
  await api.post(`/ruches/${ruches[0].id}/tags`, { libelle: "mon tag perso" });
  await page.reload();
  await page.locator("#m-onglets").getByRole("button").nth(1).tap();
  await expect(page.getByRole("button", { name: "Create hives in bulk" })).toBeVisible();
  await page.getByRole("button", { name: "Les Acacias 1 hive" }).tap();
  await expect(page.locator(".m-tag", { hasText: "queenless" }).first()).toBeVisible();
  await expect(page.locator(".m-tag", { hasText: "mon tag perso" }).first()).toBeVisible();
  const tags = await api.get(`/ruches/${ruches[0].id}/tags`);
  expect(tags.map((tag) => tag.libelle)).toContain("orpheline");
  expect(erreurs).toEqual([]);
});

test("erreur du serveur traduite : mauvais mot de passe a la connexion", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await page.goto(`${BASE_URL}/app/`);
  await page.fill("#m-email", "inconnu-lc@example.com");
  await page.fill("#m-mdp", "mauvais-mot-de-passe");
  await page.click("#m-se-connecter");
  await expect(page.getByText("Invalid email or password")).toBeVisible();
  await expect(page.getByText("Identifiants invalides")).toHaveCount(0);
  expect(erreurs).toEqual([]);
});
