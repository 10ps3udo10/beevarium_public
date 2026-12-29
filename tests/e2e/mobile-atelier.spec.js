// Atelier mobile : ajouter du materiel, ajuster une ligne (existante ou calculee depuis les ruches).
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirAtelier(page) {
  await page.locator("#m-onglets").getByText("Atelier", { exact: true }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Atelier");
}

const typeCorps = async (api) => (await api.get("/references/type-materiel")).find((t) => t.libelle === "Corps");
const ligne = async (api, type, format) =>
  (await api.get("/materiel-atelier/stats/stock-synthetique-par-type")).find((s) => s.ref_type_materiel_id === type.id && s.format_materiel === format);

async function remplir(page, { type, format, quantite }) {
  await page.selectOption("#m-materiel-type", { label: type });
  await page.selectOption("#m-materiel-format", format);
  await page.fill("#m-materiel-quantite", String(quantite));
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
}

test("ajouter du materiel puis le meme type et format additionne", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mat1", { ruches: [] });
  const corps = await typeCorps(api);
  await ouvrirAtelier(page);
  await page.getByRole("button", { name: "Ajouter du matériel" }).click();
  await remplir(page, { type: "Corps", format: "dadant", quantite: 4 });
  await expect(page.getByText("Stock mis à jour.")).toBeVisible();
  await expect(page.locator(".m-stock-carte").filter({ hasText: "Corps" })).toContainText("Dadant");
  await page.getByRole("button", { name: "Ajouter du matériel" }).click();
  await expect(page.getByText("Si ce type et ce format existent déjà, la quantité s'ajoute au stock.")).toBeVisible();
  await remplir(page, { type: "Corps", format: "dadant", quantite: 3 });
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Atelier");
  await expect(page.locator(".m-stock-carte").filter({ hasText: "Corps" })).toHaveCount(1);
  expect((await ligne(api, corps, "dadant")).quantite_atelier_totale).toBe(7);
  expect((await api.get("/materiel-atelier")).filter((m) => m.ref_type_materiel_id === corps.id)).toHaveLength(1);
  expect(erreurs).toEqual([]);
});

test("quantite invalide refusee", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mat2", { ruches: [] });
  await ouvrirAtelier(page);
  await page.getByRole("button", { name: "Ajouter du matériel" }).click();
  for (const mauvaise of ["-2", "1.5", ""]) {
    await remplir(page, { type: "Corps", format: "dadant", quantite: mauvaise });
    await expect(page.getByText("Renseigne une quantité entière positive ou nulle.")).toBeVisible();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Ajouter du matériel");
  }
  expect(await api.get("/materiel-atelier")).toHaveLength(0);
  expect(erreurs).toEqual([]);
});

test("ajuster une ligne existante", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mat3", { ruches: [] });
  const corps = await typeCorps(api);
  await api.post("/materiel-atelier", { ref_type_materiel_id: corps.id, modele: null, format_materiel: "dadant", quantite_atelier: 5, quantite_en_service: 0 });
  await page.reload();
  await ouvrirAtelier(page);
  const carte = page.locator(".m-stock-carte").filter({ hasText: "Corps" });
  await carte.getByRole("button", { name: "Ajuster" }).click();
  await page.getByRole("button", { name: "Retirer une unité" }).click();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Stock mis à jour.")).toBeVisible();
  expect((await ligne(api, corps, "dadant")).quantite_atelier_totale).toBe(4);
  expect(erreurs).toEqual([]);
});

test("ajuster une carte calculee depuis une ruche cree la ligne", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, rucher } = await preparerCompte(page, "mat4", { ruches: [] });
  const corps = await typeCorps(api);
  await api.post("/ruches", { identifiant_personnalise: "R1", rucher_id: rucher.id, is_at_atelier: false, has_corps: true, format_ruche: "dadant" });
  expect(await api.get("/materiel-atelier")).toHaveLength(0);
  await page.reload();
  await ouvrirAtelier(page);
  const carte = page.locator(".m-stock-carte").filter({ hasText: "Corps" });
  await expect(carte).toContainText("Dadant");
  await carte.getByRole("button", { name: "Ajuster" }).click();
  await expect(page.getByText("En service : 1 (calculée à partir des ruches).")).toBeVisible();
  await page.getByRole("button", { name: "Ajouter une unité" }).click();
  await page.getByRole("button", { name: "Ajouter une unité" }).click();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Stock mis à jour.")).toBeVisible();
  const lignes = await api.get("/materiel-atelier");
  expect(lignes).toHaveLength(1);
  expect(lignes[0]).toMatchObject({ ref_type_materiel_id: corps.id, format_materiel: "dadant", quantite_atelier: 2 });
  expect(erreurs).toEqual([]);
});

test("plus de lien version complete dans l'Atelier", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "mat5", { ruches: [] });
  await ouvrirAtelier(page);
  await expect(page.getByText(/version compl[eè]te/i, { exact: false })).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("atelier : libelle en stock ; profil : liens d'informations et declaration d'accessibilite", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mat6", { ruches: [] });
  const corps = await typeCorps(api);
  await api.post("/materiel-atelier", { ref_type_materiel_id: corps.id, modele: null, format_materiel: "dadant", quantite_atelier: 2, quantite_en_service: 0 });
  await page.reload();
  await ouvrirAtelier(page);
  const carte = page.locator(".m-stock-carte").filter({ hasText: "Corps" });
  await expect(carte).toContainText("2 en stock");
  await carte.getByRole("button", { name: "Ajuster" }).click();
  await expect(page.getByText("Ajuster le stock : Corps")).toBeVisible();
  await expect(page.getByText("La quantité en service est calculée automatiquement.")).toBeVisible();
  await page.reload();
  await page.click("#m-profil");
  for (const [nom, href] of [["Mentions légales", "legal.html"], ["Confidentialité", "privacy.html"], ["Conditions d'utilisation", "terms.html"], ["Accessibilité", "accessibility.html"]]) {
    await expect(page.getByRole("link", { name: nom })).toHaveAttribute("href", `./${href}`);
  }
  const reponse = await page.request.get(new URL("accessibility.html", page.url()).href);
  expect(reponse.status()).toBe(200);
  expect(erreurs).toEqual([]);
});
