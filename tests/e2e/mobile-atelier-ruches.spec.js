// Ruches de l'Atelier dans l'interface mobile : liste, ajout (achat ou stock), fiche, deplacement.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

const ouvrirAtelier = async (page) => {
  await page.locator("#m-onglets").getByText("Atelier", { exact: true }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Atelier");
};

async function ajouter(page, identifiant, { origine, format = "dadant", cadres = "2" } = {}) {
  await page.getByRole("button", { name: "Ajouter une ruche à l'atelier" }).click();
  await page.fill("#m-atelier-ruche-identifiant", identifiant);
  await page.selectOption("#m-atelier-ruche-format", format);
  await page.fill("#m-atelier-ruche-cadres", cadres);
  if (origine) await page.selectOption("#m-atelier-ruche-origine", origine);
  await page.getByRole("button", { name: "Ajouter la ruche" }).click();
}

async function poserStock(api, quantites) {
  const types = await api.get("/references/type-materiel");
  for (const [libelle, quantite] of Object.entries(quantites)) {
    const type = types.find((t) => t.libelle === libelle);
    await api.post("/materiel-atelier", { ref_type_materiel_id: type.id, format_materiel: "dadant", quantite_atelier: quantite, quantite_en_service: 0 });
  }
  return types;
}

const rangee = async (api, types, libelle) => {
  const id = types.find((t) => t.libelle === libelle).id;
  const stock = await api.get("/materiel-atelier/stats/stock-synthetique-par-type");
  return Number(stock.find((s) => s.ref_type_materiel_id === id && s.format_materiel === "dadant")?.quantite_atelier_totale || 0);
};

test("section vide puis ajout d'une ruche neuve", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mar1", { ruches: [] });
  await ouvrirAtelier(page);
  await expect(page.getByText("Aucune ruche à l'atelier.")).toBeVisible();
  await ajouter(page, "A1", { origine: "achat" });
  await expect(page.getByText("Ruche ajoutée à l'atelier.")).toBeVisible();
  await expect(page.locator(".m-ruche-ligne", { hasText: "A1" })).toBeVisible();
  const ruches = await api.get("/ruches?atelier_only=true");
  expect(ruches).toHaveLength(1);
  expect(ruches[0]).toMatchObject({ identifiant_personnalise: "A1", is_at_atelier: true, format_ruche: "dadant", nombre_cadres: 2 });
  expect(erreurs).toEqual([]);
});

test("ajout depuis le stock : le stock diminue", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mar2", { ruches: [] });
  const types = await poserStock(api, { Corps: 3, Toit: 3, Plancher: 3, Cadre: 20 });
  await ouvrirAtelier(page);
  await ajouter(page, "S1", { origine: "stock" });
  await expect(page.locator(".m-ruche-ligne", { hasText: "S1" })).toBeVisible();
  expect(await rangee(api, types, "Corps")).toBe(2);
  expect(await rangee(api, types, "Cadre")).toBe(18);
  expect(erreurs).toEqual([]);
});

test("stock insuffisant : message lisible, puis creation avec du nouveau materiel", async ({ page }) => {
  const { api } = await preparerCompte(page, "mar3", { ruches: [] });
  await ouvrirAtelier(page);
  await ajouter(page, "S2", { origine: "stock" });
  await expect(page.getByRole("alert").filter({ hasText: "Stock atelier insuffisant" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ajouter la ruche" })).toBeEnabled();
  await page.getByRole("button", { name: "Utiliser du nouveau matériel" }).click();
  await expect(page.locator(".m-ruche-ligne", { hasText: "S2" })).toBeVisible();
  expect(await api.get("/ruches?atelier_only=true")).toHaveLength(1);
});

test("identifiant deja utilise : message lisible", async ({ page }) => {
  await preparerCompte(page, "mar4", { ruches: ["R1"] });
  await ouvrirAtelier(page);
  await ajouter(page, "R1", { origine: "achat" });
  await expect(page.getByRole("alert").filter({ hasText: "Cet identifiant de ruche est déjà utilisé." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Utiliser du nouveau matériel" })).toHaveCount(0);
});

test("fiche d'une ruche de l'atelier puis deplacement vers un rucher", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mar5", { ruches: [] });
  await ouvrirAtelier(page);
  await ajouter(page, "A2", { origine: "achat" });
  await page.locator(".m-ruche-ligne", { hasText: "A2" }).click();
  await expect(page.locator("h1.m-titre-fiche")).toHaveText("Ruche A2");
  await expect(page.locator(".m-intro").first()).toContainText("Atelier");
  await page.getByRole("button", { name: "Mettre en service" }).click();
  await page.selectOption("#m-deplacer-cible", { label: "Les Acacias" });
  await page.getByRole("button", { name: "Mettre en service", exact: true }).last().click();
  await expect.poll(async () => (await api.get("/ruches?atelier_only=true")).length).toBe(0);
  expect(erreurs).toEqual([]);
});
