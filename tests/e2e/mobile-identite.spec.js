// Identite de l'apiculteur (Mon compte) et commune du rucher.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirCompte(page) {
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: "Mon compte" }).tap();
}

test("exploitation : saisie, rechargement, SIRET invalide", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "e2eide", { ruches: [] });
  await ouvrirCompte(page);
  await expect(page.getByText(/Le NAPI est le numéro d'apiculteur/)).toBeVisible();

  await page.locator("#m-exploit-siret").fill("1234");
  await page.locator("#m-exploit-nom_exploitation").fill("Miels du Val");
  await page.getByRole("button", { name: "Valider l'exploitation" }).tap();
  await expect(page.getByText(/SIRET invalide/)).toBeVisible();
  expect((await api.get("/auth/me")).nom_exploitation).toBeFalsy();

  await page.locator("#m-exploit-siret").fill("123 456 789 01234");
  await page.locator("#m-exploit-commune").fill("Clermont");
  await page.locator("#m-exploit-napi").fill("A1234567");
  await page.getByRole("button", { name: "Valider l'exploitation" }).tap();
  await expect(page.getByText("Exploitation mise à jour.")).toBeVisible();
  const moi = await api.get("/auth/me");
  expect(moi).toMatchObject({ nom_exploitation: "Miels du Val", siret: "12345678901234", commune: "Clermont", napi: "A1234567" });

  await page.reload();
  await ouvrirCompte(page);
  await expect(page.locator("#m-exploit-nom_exploitation")).toHaveValue("Miels du Val");
  await expect(page.locator("#m-exploit-siret")).toHaveValue("12345678901234");
  await expect(page.locator("#m-exploit-commune")).toHaveValue("Clermont");
  expect(erreurs).toEqual([]);
});

test("rucher : commune a la creation, invitation et modification", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "e2eruc", { ruches: [] });
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
  await page.getByRole("button", { name: "Nouveau rucher" }).click();
  await page.fill("#m-rucher-nom", "Verger");
  await page.fill("#m-rucher-commune", "Riom");
  await page.fill("#m-rucher-code-postal", "63200");
  await page.getByRole("button", { name: "Créer le rucher" }).click();
  await page.locator(".m-rucher-ligne", { hasText: "Verger" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Verger");
  await expect(page.getByText(/63200 Riom/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Ajouter la commune" })).toHaveCount(0);

  // Rucher existant sans commune : invitation puis modification.
  await page.getByRole("button", { name: "Retour" }).first().click();
  await page.locator(".m-rucher-ligne", { hasText: "Les Acacias" }).click();
  await page.getByRole("button", { name: "Ajouter la commune" }).click();
  await page.fill("#m-rucher-commune", "Volvic");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText(/Volvic/)).toBeVisible();
  const liste = await api.get("/ruchers");
  expect(liste.find((r) => r.nom === "Les Acacias").commune).toBe("Volvic");
  expect(erreurs).toEqual([]);
});

test("creation en nombre : commune du nouveau rucher", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "e2ecre", { ruches: [] });
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
  await page.getByRole("button", { name: "Créer des ruches en nombre" }).click();
  await page.selectOption("#m-creation-rucher", { label: "Nouveau rucher" });
  await page.fill("#m-creation-rucher-nom", "Verger");
  await page.fill("#m-creation-rucher-commune", "Thiers");
  await page.fill("#m-creation-rucher-code-postal", "63300");
  await page.fill("#m-creation-nombre", "2");
  await page.fill("#m-creation-prefixe", "V");
  await page.getByRole("button", { name: /^Créer/ }).last().click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Verger");
  const liste = await api.get("/ruchers");
  expect(liste.find((r) => r.nom === "Verger")).toMatchObject({ commune: "Thiers", code_postal: "63300" });
  expect(erreurs).toEqual([]);
});
