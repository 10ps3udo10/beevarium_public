// Transvasement dans l'interface mobile : depuis la fiche et dans la visite.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirFiche(page, nomRuche) {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await page.getByRole("button", { name: nomRuche, exact: true }).tap();
  await expect(page.getByRole("heading", { name: `Ruche ${nomRuche}` })).toBeVisible();
}

async function ouvrirTransvasement(page) {
  await page.getByRole("button", { name: "Plus d'actions" }).tap();
  await page.getByRole("button", { name: "Transvaser" }).tap();
  await expect(page.getByRole("dialog", { name: /Transvaser/ })).toBeVisible();
}

test("transvasement depuis la fiche : format et cadres mis a jour", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2emtv1", { ruches: [] });
  const rucher = (await api.get("/ruchers"))[0];
  const ruche = await api.post("/ruches", {
    identifiant_personnalise: "T1", rucher_id: rucher.id, is_at_atelier: false, format_ruche: "dadant", nombre_cadres: 10,
    has_corps: true, has_toit: true, has_plancher: true,
  });
  await page.reload();
  await ouvrirFiche(page, "T1");
  await ouvrirTransvasement(page);
  await expect(page.getByRole("dialog")).toContainText("Contenant actuel : Dadant, 10 cadre(s).");
  await page.locator("#m-tv-format").selectOption("langstroth");
  await page.locator("#m-tv-provenance").selectOption("achat");
  await page.fill("#m-tv-transferes", "8");
  await page.getByRole("button", { name: "Transvaser", exact: true }).tap();
  await expect(page.locator("#m-notices")).toContainText("Colonie transvasée en Langstroth.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const apres = await api.get(`/ruches/${ruche.id}`);
  expect(apres.format_ruche).toBe("langstroth");
  expect(apres.nombre_cadres).toBe(8);
  expect(ruches).toEqual([]);
  expect(erreurs).toEqual([]);
});

test("transvasement : stock insuffisant, message lisible et formulaire utilisable", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "e2emtv2", { ruches: ["T2"] });
  await ouvrirFiche(page, "T2");
  await ouvrirTransvasement(page);
  await expect(page.locator("#m-tv-provenance")).toHaveValue("achat");
  await page.locator("#m-tv-provenance").selectOption("stock");
  await page.fill("#m-tv-transferes", "5");
  await page.getByRole("button", { name: "Transvaser", exact: true }).tap();
  await expect(page.locator(".m-hint")).toContainText("Transvasement impossible :");
  await expect(page.getByRole("button", { name: "Transvaser", exact: true })).toBeEnabled();
  await expect(page.getByRole("dialog", { name: /Transvaser/ })).toBeVisible();
  await page.getByRole("button", { name: "Utiliser du nouveau matériel" }).tap();
  await expect(page.locator("#m-notices")).toContainText("Colonie transvasée en");
  expect(erreurs.filter((e) => !/status of 409/.test(e))).toEqual([]);
});

test("transvasement dans une visite : enregistre avec la visite", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2emtv3", { ruches: ["T3"] });
  await ouvrirFiche(page, "T3");
  await page.getByRole("button", { name: "Visiter la ruche T3" }).tap();
  await page.getByRole("group", { name: "Reine vue" }).getByRole("button", { name: "Oui" }).tap();
  for (const etape of ["Cadres", "Matériel", "Notes"]) {
    await page.getByRole("button", { name: new RegExp(`Suivant : ${etape}`) }).tap();
    await expect(page.locator(`.m-etape[aria-label="${etape}"] .m-etape-titre`)).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole("button", { name: "Transvasement", exact: true }).tap();
  await page.locator("#m-tv-format").selectOption("langstroth");
  await page.locator("#m-tv-provenance").selectOption("achat");
  await page.fill("#m-tv-transferes", "9");
  await page.getByRole("button", { name: "Ajouter à la visite" }).tap();
  await expect(page.locator("#m-visite-transvasement")).toContainText("Transvasement prévu : Langstroth (nouveau matériel), 9 cadre(s)");
  // Rien n'est applique avant l'enregistrement de la visite.
  expect((await api.get(`/ruches/${ruches[0].id}`)).format_ruche).not.toBe("langstroth");
  await page.getByRole("button", { name: "Enregistrer la visite" }).tap();
  await expect(page.getByRole("heading", { name: "Ruche T3 enregistrée" })).toBeVisible();
  expect((await api.get(`/ruches/${ruches[0].id}`)).format_ruche).toBe("langstroth");
  expect(erreurs).toEqual([]);
});

test("transvasement dans une visite : stock insuffisant, avertissement affiche", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2emtv4", { ruches: ["T4"] });
  await ouvrirFiche(page, "T4");
  await page.getByRole("button", { name: "Visiter la ruche T4" }).tap();
  await page.getByRole("group", { name: "Reine vue" }).getByRole("button", { name: "Oui" }).tap();
  for (const etape of ["Cadres", "Matériel", "Notes"]) {
    await page.getByRole("button", { name: new RegExp(`Suivant : ${etape}`) }).tap();
    await expect(page.locator(`.m-etape[aria-label="${etape}"] .m-etape-titre`)).toBeInViewport({ ratio: 1 });
  }
  await page.getByRole("button", { name: "Transvasement", exact: true }).tap();
  await expect(page.locator("#m-tv-provenance")).toHaveValue("achat");
  await page.locator("#m-tv-provenance").selectOption("stock");
  await page.fill("#m-tv-transferes", "5");
  await page.getByRole("button", { name: "Ajouter à la visite" }).tap();
  await page.getByRole("button", { name: "Enregistrer la visite" }).tap();
  await expect(page.getByRole("heading", { name: "Ruche T4 enregistrée" })).toBeVisible();
  await expect(page.locator(".m-recap-alerte")).toContainText("Transvasement non applique");
  expect((await api.get(`/ruches/${ruches[0].id}`)).format_ruche ?? null).toBe(null);
  expect(erreurs).toEqual([]);
});

test("transvasement d'une ruchette vers dadant : suggestion du tag production", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "e2emtv5", { ruches: [] });
  const rucher = (await api.get("/ruchers"))[0];
  const ruche = await api.post("/ruches", {
    identifiant_personnalise: "T5", rucher_id: rucher.id, is_at_atelier: false, format_ruche: "ruchette", nombre_cadres: 6,
    has_corps: true, has_toit: true, has_plancher: true,
  });
  await page.reload();
  await ouvrirFiche(page, "T5");
  await ouvrirTransvasement(page);
  await expect(page.locator("#m-tv-format")).toHaveValue("dadant");
  await page.locator("#m-tv-provenance").selectOption("achat");
  await page.getByRole("button", { name: "Transvaser", exact: true }).tap();
  await expect(page.getByRole("dialog", { name: "Tag production" })).toBeVisible();
  await page.getByRole("button", { name: "Ajouter", exact: true }).tap();
  await expect.poll(async () => (await api.get(`/ruches/${ruche.id}/tags`)).map((t) => t.libelle)).toContain("production");
  expect((await api.get(`/ruches/${ruche.id}`)).format_ruche).toBe("dadant");
  expect(erreurs).toEqual([]);
});
