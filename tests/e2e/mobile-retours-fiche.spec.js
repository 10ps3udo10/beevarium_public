// Retours 2026-11-30 : couvain moyen en %, couleurs et ajout de tags, axes du graphe, fiche d'une ruche de l'atelier.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

const VISITE = { source_saisie: "manuelle", note_ruche: 4, etat_couvain: "normal", reserves_nourriture: "correct", reine_vue: true, presence_ponte: true,
  nombre_cadres_couvain: 5, nombre_cadres_total: 9, statut_validation: "valide" };

async function ouvrirRucher(page) {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: /Les Acacias/ }).tap();
}

test("couvain moyen en pourcentage, tags en pastilles sur la tuile", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "mrf1", { ruches: ["R1", "R2"] });
  await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE });
  await api.post(`/ruches/${ruches[0].id}/tags`, { libelle: "quarantaine" });
  await page.reload();
  await ouvrirRucher(page);
  const valeur = await page.locator(".m-carte-etat", { hasText: "Couvain moyen" }).locator("strong").innerText();
  expect(valeur).toMatch(/%$/);
  expect(parseInt(valeur, 10)).toBeGreaterThan(1);
  await expect(page.locator(".m-ruche-ligne", { hasText: "R1" }).locator(".m-tag-critique")).toHaveText("quarantaine");
  await expect(page.getByRole("button", { name: "Visiter une ruche" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("fiche ruche : ajout d'un tag par suggestion et axes du graphe", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "mrf2", { ruches: ["R1"] });
  const debut = new Date(Math.max(Date.now() - 20 * 86400000, Date.UTC(new Date().getUTCFullYear(), 0, 1))).toISOString();
  await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE, date_visite: debut });
  await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE, nombre_cadres_couvain: 7 });
  await page.reload();
  await ouvrirRucher(page);
  await page.getByRole("button", { name: "R1", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R1" })).toBeVisible();
  await expect(page.locator(".m-courbe svg text").first()).toBeVisible();
  await expect(page.locator(".m-courbe svg title")).toHaveCount(2);
  // Ordonnee graduee (couvain 5 puis 7 : 0, 2, 4, 6, 8), etiquettes sans chevauchement.
  const graduations = await page.locator(".m-courbe svg text").evaluateAll((ts) => ts
    .filter((t) => /^\d+$/.test(t.textContent)).map((t) => ({ n: Number(t.textContent), y: Number(t.getAttribute("y")) })));
  expect(graduations.map((g) => g.n)).toEqual([0, 2, 4, 6, 8]);
  for (let i = 1; i < graduations.length; i++) expect(graduations[i - 1].y - graduations[i].y).toBeGreaterThanOrEqual(12);

  // Champ date natif lisible en mode sombre (texte clair sur fond sombre).
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("tab", { name: "Reine" }).tap();
  // Ruche sans reine : libelle d'ajout et aide (retour testeur 442edabe).
  await expect(page.getByText("Aucune reine active. Ajoutez la reine")).toBeVisible();
  await expect(page.getByRole("button", { name: "Changer de reine" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ajouter une reine" }).first().tap();
  await expect(page.getByRole("button", { name: "Ajouter la reine" })).toBeVisible();
  const couleurs = await page.locator("#m-reine-date").evaluate((n) => { const c = getComputedStyle(n); return [c.color, c.backgroundColor]; });
  expect(couleurs).toEqual(["rgb(241, 239, 232)", "rgb(34, 36, 31)"]);
  await page.emulateMedia({ colorScheme: "light" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("tab", { name: "Résumé" }).tap();

  await page.getByRole("button", { name: "+ Tag" }).tap();
  await page.locator('[data-tag="a surveiller"]').tap();
  await page.getByRole("button", { name: "Ajouter (1)" }).tap();
  await expect(page.locator(".m-fiche-tags .m-tag-attention")).toContainText("à surveiller");
  expect(erreurs).toEqual([]);
});

test("ruche de l'atelier : fiche restreinte", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mrf3", { ruches: [] });
  await api.post("/ruches", { identifiant_personnalise: "AT1", rucher_id: null, is_at_atelier: true, format_ruche: "dadant", nombre_cadres: 9, has_corps: true });
  await page.reload();
  await page.locator("#m-onglets").getByText("Atelier", { exact: true }).tap();
  await page.locator(".m-ruche-ligne", { hasText: "AT1" }).tap();
  await expect(page.getByRole("heading", { name: "Ruche AT1" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Visiter la ruche/ })).toHaveCount(0);
  await expect(page.getByRole("tab")).toHaveCount(0);
  for (const nom of ["Mettre en service", "Modifier", "Démonter"]) await expect(page.getByRole("button", { name: nom, exact: true })).toBeVisible();
  expect(erreurs).toEqual([]);
});
