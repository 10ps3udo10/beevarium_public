// Journal : vues Liste / Calendrier / Tableau, memorisation du choix.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

const ouvrirJournal = async (page) => {
  await page.locator("#m-onglets").getByText("Journal", { exact: true }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Journal");
};

// Visites les jours 1 et 2 du mois courant, ou du mois precedent en tout debut de mois :
// le serveur ramene une date future a maintenant.
const MOIS_PRECEDENT = new Date().getDate() < 3;
async function donnees(page, prefixe) {
  const ctx = await preparerCompte(page, prefixe);
  const [r1, r2] = ctx.ruches;
  const d = new Date();
  const jour = (n) => new Date(d.getFullYear(), d.getMonth() - (MOIS_PRECEDENT ? 1 : 0), n, 12).toISOString();
  await ctx.api.post("/visites", { ruche_id: r1.id, note_ruche: 3, note_texte: "alpha", date_visite: jour(1) });
  await ctx.api.post("/visites", { ruche_id: r2.id, note_ruche: 2, note_texte: "beta", date_visite: jour(2) });
  await ctx.api.post(`/ruches/${r1.id}/tags`, { libelle: "absence couvain" });
  await ctx.api.post("/visites", { ruche_id: r1.id, note_ruche: 4, note_texte: "gamma", date_visite: jour(2), nombre_cadres_couvain: 7, reine_vue: true, tags_ajoutes: ["a nourrir"] });
  return ctx;
}

test.describe("telephone", () => {
  test.use(VUE_MOBILE);
  test("calendrier : pastilles, jour, navigation, persistance", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await donnees(page, "mjvc");
    await ouvrirJournal(page);
    await expect(page.locator(".m-journal-ligne")).toHaveCount(3);
    await expect(page.getByRole("button", { name: "Tableau" })).toBeHidden();
    await page.getByRole("button", { name: "Calendrier" }).click();
    await expect(page.getByRole("button", { name: "Calendrier" })).toHaveAttribute("aria-pressed", "true");
    if (MOIS_PRECEDENT) await page.getByRole("button", { name: "Mois précédent" }).click();
    const j2 = page.locator('.m-cal-jour[data-jour$="-02"]');
    await expect(j2.locator(".m-cal-pastille")).toHaveText("2");
    await expect(page.locator('.m-cal-jour[data-jour$="-01"] .m-cal-pastille')).toHaveText("1");
    expect((await j2.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await j2.click();
    await expect(page.locator(".m-cal-detail .m-journal-ligne")).toHaveCount(2);
    await page.locator(".m-cal-detail .m-journal-ligne", { hasText: "beta" }).click();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Corriger la visite");
    await page.goBack();
    await page.getByRole("button", { name: "Mois précédent" }).click();
    await expect(page.locator(".m-cal-pastille")).toHaveCount(0);
    await page.getByRole("button", { name: "Mois suivant" }).click();
    await expect(page.locator(".m-cal-pastille")).toHaveCount(2);
    await page.reload();
    await ouvrirJournal(page);
    await expect(page.locator(".m-cal")).toBeVisible();
    expect(erreurs).toEqual([]);
  });
});

test("tableau sur grand ecran : lignes, tri, detail, persistance", async ({ browser }) => {
  const contexte = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await contexte.newPage();
  const erreurs = collecterErreurs(page);
  await donnees(page, "mjvt");
  await ouvrirJournal(page);
  await page.getByRole("button", { name: "Tableau" }).click();
  await expect(page.locator("table.m-tab tbody tr")).toHaveCount(3);
  await expect(page.locator("table.m-tab th[scope=col]").first()).toBeVisible();
  await expect(page.locator("table.m-tab th[scope=col]")).toHaveCount(9);
  await expect(page.locator("table.m-tab thead")).toContainText(/Cadres de couvain.*Reine vue.*Tags/);
  const gamma = page.locator("tbody tr", { hasText: "gamma" });
  await expect(gamma.locator('td[data-col="cadres"]')).toHaveText("7");
  await expect(gamma.locator('td[data-col="reine"]')).toHaveText("Vue");
  await expect(gamma.locator('td[data-col="tags"] > div > .m-tag')).toHaveText("à nourrir");
  await expect(gamma.locator('td[data-col="tags"] .m-tag-retire .m-tag')).toHaveText("absence couvain");
  await expect(gamma.locator('td[data-col="tags"] .m-tag-retire .m-sr')).toHaveText("(retiré)");
  await expect(gamma.locator(".m-journal-type")).toHaveText("Visite");
  // Tri par date decroissante par defaut : la plus recente en tete.
  await expect(page.locator("tbody tr").first()).toContainText(/gamma|beta/);
  await page.locator('[data-tri="ruche"]').click();
  await expect(page.locator("tbody tr").first()).toContainText("R1");
  await page.locator('[data-tri="ruche"]').click();
  await expect(page.locator("tbody tr").first()).toContainText("R2");
  await page.locator("tbody tr", { hasText: "beta" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Corriger la visite");
  await page.goBack();
  await page.reload();
  await ouvrirJournal(page);
  await expect(page.locator("table.m-tab")).toBeVisible();
  expect(erreurs).toEqual([]);
  await contexte.close();
});
