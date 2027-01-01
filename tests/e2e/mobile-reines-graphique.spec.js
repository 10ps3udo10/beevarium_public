// R1 : pastille de marquage de la reine et selecteur du graphique (cadres, note, les deux).
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

const VISITE = { source_saisie: "manuelle", note_ruche: 4, etat_couvain: "normal", reserves_nourriture: "correct", reine_vue: true, presence_ponte: true,
  nombre_cadres_couvain: 5, nombre_cadres_total: 9, statut_validation: "valide" };

async function ouvrirFiche(page) {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: /Les Acacias/ }).tap();
  await page.locator("button.m-ruche-ligne").filter({ has: page.locator("strong", { hasText: /^R1$/ }) }).tap();
}

test("pastille de marquage de la reine et annee de la ruche", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "mrg1", { ruches: ["R1"] });
  await api.post(`/ruches/${ruches[0].id}/reines`, { date_mise_en_place: "2025-05-10T00:00:00Z", origine: "inconnue" });
  await page.reload();
  await ouvrirFiche(page);
  await page.getByRole("tab", { name: "Reine" }).tap();
  await expect(page.locator(".m-marquage-bleu")).toBeVisible();
  await expect(page.getByText("Marquage bleu (2025)")).toBeVisible();
  await expect(page.getByText("Modifiable via l'année de marquage de la ruche (Modifier).")).toBeVisible();
  // L'annee de marquage de la ruche pilote la couleur de la reine active.
  await api.put(`/ruches/${ruches[0].id}`, { identifiant_personnalise: "R1", rucher_id: ruches[0].rucher_id, is_at_atelier: false, reine_annee_marquage: 2026 });
  await page.reload();
  await ouvrirFiche(page);
  await page.getByRole("tab", { name: "Reine" }).tap();
  await expect(page.locator(".m-marquage-blanc")).toBeVisible();
  await expect(page.getByText("Marquage blanc (2026)")).toBeVisible();
  // Le blanc reste visible : bordure presente.
  const bordure = await page.locator(".m-marquage-blanc").first().evaluate((n) => getComputedStyle(n).borderTopWidth);
  expect(bordure).toBe("2px");
  expect(erreurs).toEqual([]);
});

test("graphique de la fiche : cadres, note, les deux", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "mrg2", { ruches: ["R1"] });
  const debut = new Date(Math.max(Date.now() - 20 * 86400000, Date.UTC(new Date().getUTCFullYear(), 0, 1))).toISOString();
  await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE, date_visite: debut, note_ruche: 2 });
  await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE, nombre_cadres_couvain: 7 });
  await page.reload();
  await ouvrirFiche(page);
  const cadres = page.getByRole("button", { name: "Cadres", exact: true });
  const note = page.getByRole("button", { name: "Note", exact: true });
  const deux = page.getByRole("button", { name: "Les deux", exact: true });
  await expect(cadres).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".m-courbe svg title")).toHaveCount(2);
  await note.tap();
  await expect(note).toHaveAttribute("aria-pressed", "true");
  await expect(cadres).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".m-courbe svg title")).toHaveCount(2);
  await expect(page.locator(".m-courbe-ligne-note")).toHaveCount(1);
  await deux.tap();
  await expect(page.locator(".m-courbe svg title")).toHaveCount(4);
  await expect(page.locator(".m-courbe svg polyline")).toHaveCount(2);
  expect(erreurs).toEqual([]);
});
