// Lots de miel (interface mobile) : creer sans numero, rattacher une recolte, modifier, supprimer.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

const VUES = [["mobile 390x844", VUE_MOBILE], ["desktop 1280x800", { viewport: { width: 1280, height: 800 } }]];

for (const [nom, vue] of VUES) {
  test.describe(nom, () => {
    test.use(vue);

    test("cycle de vie d'un lot de miel", async ({ page }) => {
      const erreurs = collecterErreurs(page);
      const { api, ruches } = await preparerCompte(page, "mlot");
      const titre = page.locator("h1.m-grand-titre");
      await page.locator("#m-onglets").getByText("Journal", { exact: true }).click();
      await page.getByRole("button", { name: "Lots de miel" }).click();
      await expect(titre).toHaveText("Lots de miel");
      await expect(page.getByText("Aucun lot. Un lot regroupe le miel d'une extraction.")).toBeVisible();

      await page.getByRole("button", { name: "+ Nouveau lot" }).click();
      await expect(titre).toHaveText("Nouveau lot");
      await page.fill("#m-lot-type", "Acacia");
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(page.getByText("Lot enregistre.")).toBeVisible();
      const annee = new Date().getFullYear();
      const ligne = page.locator(".m-journal-ligne", { hasText: `${annee}-01` });
      await expect(ligne).toContainText("0 recolte");

      await api.post("/recoltes", { ruche_id: ruches[0].id, visite_ruche_id: null, poids_miel_kg: 5 });
      await page.locator("#m-onglets").getByText("Journal", { exact: true }).click();
      await page.getByRole("button", { name: "+ Recolte" }).click();
      await page.selectOption("#m-recolte-ruche", { label: "R1" });
      await page.fill("#m-recolte-poids", "7");
      await page.selectOption("#m-recolte-lot", { label: `${annee}-01 — Acacia` });
      await page.getByRole("button", { name: "Enregistrer la recolte" }).click();
      await expect(titre).toHaveText("Journal");

      await page.getByRole("button", { name: "Lots de miel" }).click();
      await expect(page.locator(".m-journal-ligne", { hasText: `${annee}-01` })).toContainText("1 recolte");

      await page.locator(".m-journal-ligne", { hasText: `${annee}-01` }).click();
      await expect(titre).toHaveText("Modifier le lot");
      await page.fill("#m-lot-type", "Tilleul");
      await page.fill("#m-lot-poids", "20");
      await page.getByRole("button", { name: "Enregistrer" }).click();
      await expect(page.getByText("Lot modifie.")).toBeVisible();
      await expect(page.locator(".m-journal-ligne", { hasText: "Tilleul" })).toContainText("20 kg");

      await page.locator(".m-journal-ligne", { hasText: "Tilleul" }).click();
      await page.getByRole("button", { name: "Supprimer le lot" }).click();
      await page.getByRole("button", { name: "Supprimer definitivement" }).click();
      await expect(page.getByText("Lot supprime.")).toBeVisible();
      await expect(page.getByText("Aucun lot. Un lot regroupe le miel d'une extraction.")).toBeVisible();
      expect((await api.get("/recoltes")).length).toBe(2);
      expect(erreurs).toEqual([]);
    });
  });
}
