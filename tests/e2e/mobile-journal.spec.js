// Journal de l'interface mobile : filtres, correction d'une visite, modifier et supprimer une recolte.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirJournal(page) {
  await page.locator("#m-onglets").getByText("Journal", { exact: true }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Journal");
}

async function donnees(page, prefixe) {
  const ctx = await preparerCompte(page, prefixe);
  const [r1, r2] = ctx.ruches;
  await ctx.api.post("/visites", { ruche_id: r1.id, note_ruche: 3, note_texte: "reine vue" });
  await ctx.api.post("/visites", { ruche_id: r2.id, note_ruche: 2, note_texte: "calme" });
  const recolte = await ctx.api.post("/recoltes", { ruche_id: r1.id, visite_ruche_id: null, poids_miel_kg: 12.5 });
  return { ...ctx, recolte };
}

test("filtrer le journal par type, recherche et effacer", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await donnees(page, "mjfil");
  await ouvrirJournal(page);
  await expect(page.getByText("Total 3 evenement(s).")).toBeVisible();
  await page.getByRole("button", { name: "Filtrer" }).click();
  await page.selectOption("#m-filtre-type", "recolte");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await expect(page.getByText("Total 1 recolte(s) correspondant aux filtres.")).toBeVisible();
  await expect(page.locator(".m-journal-ligne")).toHaveCount(1);
  await page.getByRole("button", { name: "Filtrer (actifs)" }).click();
  await page.getByRole("button", { name: "Effacer les filtres" }).click();
  await expect(page.getByText("Total 3 evenement(s).")).toBeVisible();
  await page.getByRole("button", { name: "Filtrer" }).click();
  await page.fill("#m-filtre-recherche", "r2");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await expect(page.locator(".m-journal-ligne")).toHaveCount(1);
  await expect(page.locator(".m-journal-ligne")).toContainText("R2");
  expect(erreurs).toEqual([]);
});

test("toucher une visite ouvre la correction", async ({ page }) => {
  await donnees(page, "mjcor");
  await ouvrirJournal(page);
  const ligne = page.locator(".m-journal-ligne", { hasText: "calme" });
  await expect(ligne).toHaveJSProperty("tagName", "BUTTON");
  await ligne.click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Corriger la visite");
});

test("modifier une recolte", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, recolte } = await donnees(page, "mjmod");
  await ouvrirJournal(page);
  await page.locator(".m-journal-ligne", { hasText: "12.5 kg" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Modifier la recolte");
  await expect(page.locator("#m-recolte-poids")).toHaveValue("12.5");
  await page.fill("#m-recolte-poids", "-1");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("renseignez un poids de miel en kg.")).toBeVisible();
  await page.fill("#m-recolte-poids", "8.25");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Recolte modifiee.")).toBeVisible();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Journal");
  expect(Number((await api.get(`/recoltes/${recolte.id}`)).poids_miel_kg)).toBe(8.25);
  expect(erreurs).toEqual([]);
});

test("supprimer une recolte, annulation puis confirmation", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, recolte } = await donnees(page, "mjsup");
  await ouvrirJournal(page);
  await page.locator(".m-journal-ligne", { hasText: "12.5 kg" }).click();
  await page.getByRole("button", { name: "Supprimer la recolte" }).click();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Modifier la recolte");
  expect((await api.get("/recoltes")).some((r) => r.id === recolte.id)).toBeTruthy();
  await page.getByRole("button", { name: "Supprimer la recolte" }).click();
  await page.getByRole("button", { name: "Supprimer definitivement" }).click();
  await expect(page.getByText("Recolte supprimee.")).toBeVisible();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Journal");
  expect((await api.get("/recoltes")).some((r) => r.id === recolte.id)).toBeFalsy();
  expect(erreurs).toEqual([]);
});
