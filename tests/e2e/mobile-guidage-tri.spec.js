// Lot 7b : carte de guidage de l'Accueil, tri des ruches d'un rucher, logo cliquable (1440 px).
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, creerRuche, preparerCompte } = require("./aides-mobile");

async function ouvrirRucher(page, nom) {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
  await page.locator(".m-rucher-ligne", { hasText: nom }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText(nom);
}

const ordre = (page) => page.locator(".m-ruche-ligne strong").allTextContents();

test.describe("mobile", () => {
  test.use(VUE_MOBILE);

  test("la carte de guidage disparait apres une premiere visite", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    const { api, ruches } = await preparerCompte(page, "mguid", { ruches: ["R1"] });
    const carte = page.getByRole("button", { name: /Prochaine étape : visitez une ruche/ });
    await expect(carte).toBeVisible();
    await carte.click();
    await expect(page.getByRole("button", { name: "Visiter une ruche" })).toBeVisible();
    await api.post("/visites", { ruche_id: ruches[0].id, note_ruche: 3 });
    await page.reload();
    await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
    await expect(carte).toHaveCount(0);
    expect(erreurs).toEqual([]);
  });

  test("rucher vide : l'Accueil et le rucher menent a l'ajout de ruches", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    const { api } = await preparerCompte(page, "mvide", { ruches: [] });
    await expect(page.getByRole("button", { name: /Prochaine étape : visitez une ruche/ })).toHaveCount(0);
    await page.getByRole("button", { name: /Prochaine étape : ajoutez vos ruches/ }).click();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Les Acacias");
    await expect(page.getByRole("button", { name: "Visiter une ruche" })).toHaveCount(0);
    await page.getByRole("button", { name: "Ajouter plusieurs ruches" }).click();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Ajouter des ruches");
    await page.goBack();
    await page.getByRole("button", { name: "Nouvelle ruche", exact: true }).click();
    await page.fill("#m-ruche-identifiant", "V1");
    await expect(page.locator("#m-ruche-cadres")).toHaveValue("10");
    await page.selectOption("#m-ruche-format", "ruchette");
    await expect(page.locator("#m-ruche-cadres")).toHaveValue("6");
    await page.getByRole("button", { name: "Créer la ruche" }).click();
    await expect(page.locator(".m-ruche-ligne", { hasText: "V1" })).toBeVisible();
    expect((await api.get("/ruches"))[0]).toMatchObject({ format_ruche: "ruchette", nombre_cadres: 6 });
    await expect(page.getByRole("button", { name: "Visiter une ruche" })).toBeVisible();
    expect(erreurs).toEqual([]);
  });

  test("tri des ruches : identifiant, derniere visite, a surveiller, choix conserve", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    const { api, rucher, ruches } = await preparerCompte(page, "mtri", { ruches: ["R1", "R2"] });
    const r10 = await creerRuche(api, rucher.id, "R10");
    const [r1, r2] = ruches;
    // Sans suggestions (elles dependent du mois) : le tri sur l'union est couvert par mobile-suivi-accueil.
    await page.route("**/statistiques/suivi*", (route) => route.fulfill({ json: [] }));
    // Dates relatives et recentes (moins de 21 jours) : seule la note faible de R10 la met a surveiller,
    // jamais l'anciennete de la visite (sinon les trois ruches seraient a surveiller selon la date du jour).
    const ilYa = (jours) => new Date(Date.now() - jours * 86400000).toISOString();
    await api.post("/visites", { ruche_id: r1.id, note_ruche: 3, date_visite: ilYa(10) });
    await api.post("/visites", { ruche_id: r2.id, note_ruche: 3, date_visite: ilYa(20) });
    await api.post("/visites", { ruche_id: r10.id, note_ruche: 1, date_visite: ilYa(2) });
    await page.reload();
    await ouvrirRucher(page, "Les Acacias");
    expect(await ordre(page)).toEqual(["R1", "R2", "R10"]);
    await page.getByLabel("Trier par").selectOption("visite");
    expect(await ordre(page)).toEqual(["R2", "R1", "R10"]);
    await page.getByLabel("Trier par").selectOption("surveiller");
    expect(await ordre(page)).toEqual(["R10", "R1", "R2"]);
    await page.reload();
    await ouvrirRucher(page, "Les Acacias");
    await expect(page.getByLabel("Trier par")).toHaveValue("surveiller");
    expect(await ordre(page)).toEqual(["R10", "R1", "R2"]);
    expect(erreurs).toEqual([]);
  });
});

test.describe("grand ecran", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("le logo ramene a l'Accueil", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparerCompte(page, "mlogo", { ruches: ["R1"] });
    await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Ruchers");
    await page.getByRole("button", { name: "Beevarium, accueil" }).click();
    await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
    expect(erreurs).toEqual([]);
  });
});
