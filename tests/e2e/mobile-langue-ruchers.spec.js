// Traduction anglaise : ruchers, fiche ruche (onglets, reine, graphique), creation en nombre, termes britanniques.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

const CAPTURES = process.env.BEEVARIUM_CAPTURES || "";
const VISITE = { source_saisie: "manuelle", note_ruche: 4, etat_couvain: "normal", reserves_nourriture: "correct", reine_vue: true, presence_ponte: true,
  nombre_cadres_couvain: 5, nombre_cadres_total: 9, statut_validation: "valide" };

async function capturer(page, nom) {
  if (!CAPTURES) return;
  await page.screenshot({ path: `${CAPTURES}/${nom}-mobile.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: `${CAPTURES}/${nom}-desktop.png` });
  await page.setViewportSize({ width: 390, height: 844 });
}

async function ouvrirRucher(page) {
  await page.locator("#m-onglets").getByRole("button").nth(1).tap();
  await page.getByRole("button", { name: /Les Acacias/ }).tap();
}

async function preparerFiche(page, prefixe) {
  const { api, ruches } = await preparerCompte(page, prefixe, { ruches: ["R1"] });
  await api.post(`/ruches/${ruches[0].id}/reines`, { date_mise_en_place: "2025-05-10T00:00:00Z", origine: "inconnue" });
  const debut = new Date(Date.now() - 20 * 86400000).toISOString();
  await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE, date_visite: debut, note_ruche: 2 });
  await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE, nombre_cadres_couvain: 7 });
  await page.reload();
  await ouvrirRucher(page);
}

test.describe("en-US", () => {
  test.use({ locale: "en-US" });

  test("liste des ruchers, fiche ruche et creation rapide en anglais", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparerFiche(page, "lr-us");
    await expect(page.getByRole("button", { name: "Visit a hive" })).toBeVisible();
    await expect(page.getByText("plains · 1 hive")).toBeVisible();
    await expect(page.getByText("This year's statistics")).toBeVisible();
    await expect(page.getByText("Active hives")).toBeVisible();
    await capturer(page, "rucher-us");
    await page.locator("button.m-ruche-ligne").filter({ has: page.locator("strong", { hasText: /^R1$/ }) }).tap();
    await expect(page.getByRole("heading", { name: "Hive R1" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Summary" })).toBeVisible();
    await expect(page.getByText("Last visit", { exact: true })).toBeVisible();
    await expect(page.getByText("Hive body 1")).toBeVisible();
    await expect(page.getByRole("button", { name: "Both", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Both", exact: true }).tap();
    await expect(page.getByText("rating /5")).toBeVisible();
    await capturer(page, "fiche-us");
    await page.getByRole("tab").nth(2).tap();
    await expect(page.getByText("Marked blue (2025)")).toBeVisible();
    await expect(page.getByText("Unknown origin")).toBeVisible();
    await expect(page.getByText("Editable through the hive's marking year (Edit).")).toBeVisible();
    await capturer(page, "reine-us");
    await page.goBack();
    await page.goBack();
    await page.locator("#m-onglets").getByRole("button").nth(1).tap();
    await page.getByRole("button", { name: "Create hives in bulk" }).tap();
    await page.selectOption("#m-creation-rucher", { label: "New apiary" });
    await page.locator("#m-creation-options summary").tap();
    await expect(page.getByText("Apiary name")).toBeVisible();
    await expect(page.getByText("Number of hives (1 to 200)")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create 5 hives" })).toBeVisible();
    await expect(page.getByText("Equipment for each hive")).toBeVisible();
    await expect(page.getByText("Hive body and inner cover")).toBeVisible();
    await capturer(page, "creation-us");
    expect(erreurs).toEqual([]);
  });
});

test.describe("en-GB", () => {
  test.use({ locale: "en-GB" });

  test("termes britanniques sur la fiche ruche et la creation", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparerFiche(page, "lr-gb");
    await page.locator("button.m-ruche-ligne").filter({ has: page.locator("strong", { hasText: /^R1$/ }) }).tap();
    await expect(page.getByText("Brood box 1")).toBeVisible();
    await expect(page.getByText("Roof 1")).toBeVisible();
    await expect(page.getByText("Floor 1")).toBeVisible();
    await page.goBack();
    await page.goBack();
    await page.locator("#m-onglets").getByRole("button").nth(1).tap();
    await page.getByRole("button", { name: "Create hives in bulk" }).tap();
    await page.locator("#m-creation-options summary").tap();
    await expect(page.getByText("Brood box and crown board")).toBeVisible();
    expect(erreurs).toEqual([]);
  });
});
