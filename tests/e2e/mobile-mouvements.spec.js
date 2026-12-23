// Historique des deplacements dans la fiche ruche (lot R-B).
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, creerRucher, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

test("deplacer une ruche l'ajoute a l'historique de la fiche", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2emvt", { rucher: "Rucher A", ruches: ["R1"] });
  const b = await creerRucher(api, "Rucher B");
  await api.post("/ruches/move", { ruche_ids: [ruches[0].id], target_rucher_id: b.id, move_to_atelier: false });

  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: /Rucher B/ }).tap();
  await page.getByRole("button", { name: /^R1( ·|$)/ }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R1" })).toBeVisible();
  await expect(page.getByText("Historique des deplacements")).toBeVisible();
  await expect(page.getByText("Rucher A -> Rucher B")).toBeVisible();
  await expect(page.getByText("Creation dans Rucher A")).toBeVisible();
  expect(erreurs).toEqual([]);
});
