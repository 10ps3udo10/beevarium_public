// Traitements detailles du registre sanitaire (lot R-C).
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

const ouvrirRucher = async (page, nom) => {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: new RegExp(nom) }).tap();
};

test("traiter un rucher en decochant une ruche, puis historique du rucher et des ruches", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "e2etrait", { rucher: "Rucher T", ruches: ["R1", "R2", "R3"] });
  await ouvrirRucher(page, "Rucher T");
  await page.locator("#m-traiter-rucher").tap();
  await expect(page.getByText("Beevarium ne propose pas de liste de produits.")).toBeVisible();
  await expect(page.locator("[data-ruche]:checked")).toHaveCount(3);
  await page.locator("#m-tr-produit").fill("Apivar");
  await page.locator("#m-tr-lot").fill("LOT-77");
  await page.getByLabel("R3").uncheck();
  await page.getByRole("button", { name: "Enregistrer le traitement" }).tap();
  await expect(page.getByRole("heading", { name: "Rucher T" })).toBeVisible();

  await page.locator("#m-historique-traitements").tap();
  await expect(page.getByRole("dialog").getByText(/Apivar/)).toBeVisible();
  await expect(page.getByRole("dialog").getByText(/LOT-77.*2 ruches/)).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /^R1( ·|$)/ }).tap();
  await expect(page.locator("#m-carte-traitements").getByText(/Apivar/)).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("traiter une seule ruche depuis sa fiche, suggestion a la 2e saisie, erreur si produit vide", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2etrait2", { rucher: "Rucher U", ruches: ["R1", "R2"] });
  await api.post("/traitements", { ruche_ids: [ruches[1].id], produit: "Acide oxalique", date_debut: new Date().toISOString().slice(0, 10) });
  await ouvrirRucher(page, "Rucher U");
  await page.getByRole("button", { name: /^R1( ·|$)/ }).tap();
  await page.getByRole("button", { name: "Plus d'actions sur la ruche" }).tap();
  await page.getByRole("button", { name: "Traiter cette ruche" }).tap();
  await expect(page.getByRole("heading", { name: "Traiter cette ruche" })).toBeVisible();
  await expect(page.locator("[data-ruche]:checked")).toHaveCount(1);
  await expect(page.getByLabel("R1")).toBeChecked();
  await expect(page.locator('#m-tr-suggestions option[value="Acide oxalique"]')).toHaveCount(1);

  await page.getByRole("button", { name: "Enregistrer le traitement" }).tap();
  await expect(page.getByText("le produit est obligatoire")).toBeVisible();

  await page.locator("#m-tr-produit").fill("Acide oxalique");
  await page.getByRole("button", { name: "Enregistrer le traitement" }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R1" })).toBeVisible();
  await expect(page.locator("#m-carte-traitements").getByText(/Acide oxalique/)).toBeVisible();
  expect((await api.get(`/traitements?ruche_id=${ruches[0].id}`)).length).toBe(1);
  expect(erreurs).toEqual([]);
});
