// Couleurs de visite (vert / jaune / rouge) sur la fiche ruche et le Journal ; le texte des valeurs reste affiche.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirFiche(page, identifiant) {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: /Les Acacias/ }).tap();
  await page.getByRole("button", { name: new RegExp(`^${identifiant}( ·|$)`) }).tap();
  await expect(page.getByRole("heading", { name: `Ruche ${identifiant}` })).toBeVisible();
}

const carte = (page, libelle) => page.locator(".m-carte-etat", { hasText: libelle });

test("couleurs de visite sur la fiche ruche et le Journal", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2ecoul", { ruches: ["R1", "R2", "R3"] });
  await api.post("/visites", { ruche_id: ruches[0].id, note_ruche: 2, reserves_nourriture: "critique" });
  await api.post("/visites", { ruche_id: ruches[1].id, note_ruche: 5, reine_vue: true });
  await api.post("/visites", { ruche_id: ruches[2].id, note_texte: "Rien a signaler" });

  await ouvrirFiche(page, "R1");
  await expect(carte(page, "Reserves")).toHaveClass(/m-niveau-critique/);
  await expect(carte(page, "Reserves")).toContainText("Critique");
  await expect(carte(page, "Reine")).not.toHaveClass(/m-niveau-/);
  // Ruche sans tag : la carte des tags absente ne doit pas s'ecrire « null ».
  await expect(page.getByRole("tabpanel")).not.toContainText("null");
  await page.getByRole("tab", { name: "Visites" }).click();
  await expect(page.locator(".m-visite-ligne b.m-niveau-critique", { hasText: "Note 2/5" })).toBeVisible();

  await ouvrirFiche(page, "R2");
  await expect(carte(page, "Reine")).toHaveClass(/m-niveau-bon/);
  await expect(carte(page, "Reine")).toContainText("Vue");
  await page.getByRole("tab", { name: "Visites" }).click();
  await expect(page.locator(".m-visite-ligne b.m-niveau-bon", { hasText: "Note 5/5" })).toBeVisible();

  await ouvrirFiche(page, "R3");
  await expect(carte(page, "Reserves")).not.toHaveClass(/m-niveau-/);
  await expect(page.locator(".m-visite-ligne b.m-niveau")).toHaveCount(0);

  await page.locator("#m-onglets").getByText("Journal", { exact: true }).tap();
  const ligne = (id) => page.locator(".m-journal-ligne", { has: page.locator("strong", { hasText: new RegExp(`^${id}$`) }) });
  await expect(ligne("R1").locator(".m-journal-note")).toHaveClass(/m-niveau-critique/);
  await expect(ligne("R1").locator(".m-journal-note")).toHaveText("Note 2/5");
  await expect(ligne("R2").locator(".m-journal-note")).toHaveClass(/m-niveau-bon/);
  await expect(ligne("R3").locator(".m-journal-note")).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("l'option choisie dans le formulaire de visite prend la couleur de son niveau", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { ruches } = await preparerCompte(page, "e2ecoulf", { ruches: ["R1"] });
  await ouvrirFiche(page, "R1");
  await page.getByRole("button", { name: "Visiter la ruche R1" }).tap();
  await page.getByRole("button", { name: "Critique", exact: true }).tap();
  await expect(page.getByRole("button", { name: "Critique", exact: true })).toHaveClass(/m-niveau-critique/);
  await expect(page.getByRole("button", { name: "Critique", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Oui", exact: true }).first().tap();
  await expect(page.getByRole("button", { name: "Oui", exact: true }).first()).toHaveClass(/m-niveau-bon/);
  expect(ruches.length).toBe(1);
  expect(erreurs).toEqual([]);
});
