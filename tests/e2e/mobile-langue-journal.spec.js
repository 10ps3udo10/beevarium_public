// Traduction anglaise : Journal (liste, calendrier, tableau), statistiques, planche QR, motifs a surveiller de l'Accueil.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

const VISITE = { source_saisie: "manuelle", note_ruche: 4, etat_couvain: "normal", reserves_nourriture: "correct", reine_vue: true, presence_ponte: true,
  nombre_cadres_couvain: 5, nombre_cadres_total: 9, statut_validation: "valide" };

async function preparer(page, prefixe) {
  const ctx = await preparerCompte(page, prefixe, { ruches: ["R1", "R2"] });
  const [r1, r2] = ctx.ruches;
  await ctx.api.post("/ruches/" + r1.id + "/reines", { date_mise_en_place: "2023-04-01T00:00:00Z", origine: "essaimage" });
  await ctx.api.post("/visites", { ruche_id: r1.id, ...VISITE, note_texte: "calm colony" });
  await ctx.api.post("/visites", { ruche_id: r2.id, ...VISITE, note_ruche: 2, statut_validation: "brouillon" });
  await ctx.api.post("/recoltes", { ruche_id: r1.id, visite_ruche_id: null, poids_miel_kg: 12.5 });
  await page.reload();
  return ctx;
}

test.describe("en-US mobile", () => {
  test.use({ ...VUE_MOBILE, locale: "en-US" });

  test("journal liste et calendrier, statistiques, planche QR, motifs de l'accueil", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparer(page, "lj-us");

    // Accueil : motif de surveillance traduit (reine de plus de 2 ans).
    await expect(page.locator(".m-surveiller-motif").first()).toContainText(/Queen [\d.]+ year\(s\) old/);
    await expect(page.locator(".m-surveiller-motif").first()).not.toContainText("Reine");

    // Journal, vue Liste.
    await page.locator("#m-onglets").getByText("Log", { exact: true }).click();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Log");
    await expect(page.getByRole("button", { name: "+ Harvest" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Honey batches" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Log view" })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "in total" })).toContainText("3 event(s) in total.");
    await expect(page.locator(".m-journal-type", { hasText: "Harvest" })).toBeVisible();
    await expect(page.locator(".m-journal-ligne", { hasText: "12.5 kg" })).toBeVisible();
    await expect(page.locator(".m-journal-ligne", { hasText: "Draft" })).toBeVisible();
    await expect(page.locator(".m-journal-note", { hasText: "Rating 4/5" })).toBeVisible();
    const mois = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
    await expect(page.locator("h2.m-mois").first()).toHaveText(mois);

    // Filtres.
    await page.getByRole("button", { name: "Filter", exact: true }).tap();
    await expect(page.getByText("Filter the log")).toBeVisible();
    await expect(page.getByRole("button", { name: "Apply" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Clear filters" })).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).tap();

    // Vue Calendrier.
    await page.getByRole("button", { name: "Calendar", exact: true }).tap();
    await expect(page.getByRole("button", { name: "Previous month" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Next month" })).toBeVisible();
    await expect(page.locator(".m-cal-entete").first()).toHaveText("Mon");
    await expect(page.locator(".m-cal-entete").last()).toHaveText("Sun");
    await expect(page.locator(".m-cal-jour.m-cal-aujourdhui")).toHaveAttribute("aria-label", /2 visit\(s\), 1 harvest\(s\)/);
    await expect(page.locator("h2.m-mois[aria-live]")).toHaveText(mois);
    await expect(page.locator(".m-cal-detail h3")).toContainText(/\w+day, \w+ \d+/);
    await page.getByRole("button", { name: "Previous month" }).tap();
    await page.locator(".m-cal-jour").first().tap();
    await expect(page.getByText("No entries on this day.")).toBeVisible();

    // Recolte : saisie.
    await page.getByRole("button", { name: "+ Harvest" }).tap();
    await expect(page.getByRole("heading", { name: "New harvest" })).toBeVisible();
    await expect(page.getByText("Honey weight (kg)")).toBeVisible();
    await page.getByRole("button", { name: "Save harvest" }).tap();
    await expect(page.getByText("Couldn't save: enter a honey weight in kg.")).toBeVisible();
    await page.goBack();

    // Statistiques depuis l'Accueil.
    await page.locator("#m-onglets").getByText("Home", { exact: true }).click();
    await page.getByRole("button", { name: "View statistics" }).tap();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Statistics");
    await expect(page.locator("#m-stat-miel")).toHaveText("12.5 kg");
    await expect(page.getByRole("heading", { name: "Key figures" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Period summary" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Trends" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Honey", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Visits per month in \d{4}$/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Latest visits" })).toBeVisible();
    await expect(page.getByText("Average frame age")).toBeVisible();
    await expect(page.getByText("Possible new colonies")).toBeVisible();
    await expect(page.locator(".m-stat-mois")).toHaveAttribute("aria-label", /Visits per month in \d{4}: \d+ in total\./);
    await expect(page.locator("#m-stat-dates")).toContainText(/^From \d+\/\d+\/\d{4} to \d+\/\d+\/\d{4}$/);
    await page.locator("#m-stat-periode").selectOption("derniere");
    await expect(page.locator("#m-stat-miel")).toHaveText("0.0 kg");
    await expect(page.getByText("No harvests in the period.")).toBeVisible();

    // Planche QR d'un rucher.
    await page.locator("#m-onglets").getByText("Apiaries", { exact: true }).tap();
    await page.locator(".m-rucher-ligne", { hasText: "Les Acacias" }).tap();
    await page.getByRole("button", { name: "More apiary actions" }).tap();
    await page.getByRole("button", { name: "Print QR codes" }).tap();
    await expect(page.getByRole("heading", { name: "Hive QR codes" })).toBeVisible();
    await expect(page.getByText("Stick the QR code on the hive")).toBeVisible();
    await expect(page.getByRole("status")).toContainText("2 of 2 hives to print");
    await expect(page.locator(".m-qr-image").first()).toHaveAttribute("alt", /^QR code for hive R\d$/);
    await expect(page.getByRole("checkbox", { name: "Print hive R1" })).toBeChecked();
    await page.getByRole("button", { name: "None" }).tap();
    await expect(page.getByRole("status")).toContainText("0 of 2 hives to print");
    await expect(page.getByRole("button", { name: "Select all" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Print", exact: true })).toBeVisible();
    expect(erreurs).toEqual([]);
  });
});

test.describe("en-US desktop", () => {
  test.use({ viewport: { width: 1280, height: 900 }, locale: "en-US" });

  test("journal en tableau", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparer(page, "lj-tab");
    await page.locator("#m-onglets").getByText("Log", { exact: true }).click();
    await page.getByRole("button", { name: "Table", exact: true }).click();
    const table = page.locator("table.m-tab");
    await expect(table.locator("caption")).toHaveText("Visits and harvests");
    for (const entete of ["Date", "Hive", "Apiary", "Type", "Note", "Observation"]) await expect(table.getByRole("columnheader", { name: entete })).toBeVisible();
    await expect(table.getByRole("row", { name: /Harvest/ })).toContainText("12.5 kg");
    await expect(table.getByRole("cell", { name: "Draft" })).toBeVisible();
    await expect(table.getByRole("cell", { name: "Visit", exact: true })).toBeVisible();
    await expect(table.getByRole("cell", { name: "calm colony" })).toBeVisible();
    expect(await table.locator("tbody th").first().innerText()).toMatch(/^\d{1,2}\/\d{1,2}\/\d{4}$/);
    expect(erreurs).toEqual([]);
  });
});
