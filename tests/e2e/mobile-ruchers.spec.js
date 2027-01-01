// Ecran Rucher de l'interface mobile : modifier, supprimer, statistiques, deplacer en nombre.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, creerRucher, creerRuche, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirRucher(page, nom) {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
  await page.locator(".m-rucher-ligne", { hasText: nom }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText(nom);
}

test("modifier le rucher garde le GPS pose par l'API", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, rucher } = await preparerCompte(page, "mrmod", { ruches: ["R1"] });
  await api.put(`/ruchers/${rucher.id}`, { nom: "Les Acacias", latitude: 45.5, longitude: 3.25, type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" });
  await page.reload();
  await ouvrirRucher(page, "Les Acacias");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Modifier le rucher" }).click();
  await expect(page.locator("#m-rucher-nom")).toHaveValue("Les Acacias");
  await expect(page.getByText("Les ruches du rucher restent en place après modification.")).toBeVisible();
  await page.fill("#m-rucher-nom", "Les Tilleuls");
  await page.selectOption("#m-rucher-activite", "inactif");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Les Tilleuls");
  const apres = await api.get(`/ruchers/${rucher.id}`);
  expect(apres).toMatchObject({ nom: "Les Tilleuls", latitude: 45.5, longitude: 3.25, statut_activite: "inactif", type_terrain: "plaine" });
  expect(erreurs).toEqual([]);
});

test("supprimer un rucher vide", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mrdel", { ruches: [] });
  await ouvrirRucher(page, "Les Acacias");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Modifier le rucher" }).click();
  await page.getByRole("button", { name: "Supprimer le rucher" }).click();
  await expect(page.getByText("Le rucher Les Acacias est vide. Confirmer sa suppression définitive ?")).toBeVisible();
  await page.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page.getByText("Rucher Les Acacias supprimé.")).toBeVisible();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Ruchers");
  expect(await api.get("/ruchers")).toHaveLength(0);
  expect(erreurs).toEqual([]);
});

test("supprimer un rucher avec ruches : transhumance puis suppression", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, rucher } = await preparerCompte(page, "mrtr");
  const autre = await creerRucher(api, "Les Chenes");
  await page.reload();
  await ouvrirRucher(page, "Les Acacias");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Modifier le rucher" }).click();
  await page.getByRole("button", { name: "Supprimer le rucher" }).click();
  await expect(page.getByText("Ce rucher contient 2 ruches. Transhume-les vers un autre rucher avant de le supprimer : leur historique est conservé.")).toBeVisible();
  await page.selectOption("#m-suppr-cible", autre.id);
  await page.getByRole("button", { name: "Transhumer les ruches" }).click();
  await page.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page.getByText("Rucher Les Acacias supprimé.")).toBeVisible();
  const ruches = await api.get(`/ruches?rucher_id=${autre.id}`);
  expect(ruches).toHaveLength(2);
  expect((await api.get("/ruchers")).map((r) => r.id)).not.toContain(rucher.id);
  expect(erreurs).toEqual([]);
});

test("supprimer un rucher avec ruches sans autre rucher : message", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, rucher } = await preparerCompte(page, "mrsolo");
  await ouvrirRucher(page, "Les Acacias");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Modifier le rucher" }).click();
  await page.getByRole("button", { name: "Supprimer le rucher" }).click();
  await expect(page.getByText("Crée d'abord un autre rucher pour y transhumer ces ruches.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Transhumer les ruches" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Supprimer définitivement" })).toHaveCount(0);
  expect((await api.get("/ruchers")).map((r) => r.id)).toContain(rucher.id);
  expect(erreurs).toEqual([]);
});

test("statistiques du rucher affichees", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "mrstat");
  await ouvrirRucher(page, "Les Acacias");
  for (const libelle of ["Ruches actives", "Visitées", "Visites", "Note moyenne", "Couvain moyen", "Reines actives", "Âge moyen des reines", "Reines de 2 ans et plus", "Miel récolté"]) {
    await expect(page.locator(".m-carte-libelle", { hasText: libelle }).first()).toBeVisible();
  }
  await expect(page.locator(".m-carte-etat", { hasText: "Ruches actives" }).locator("strong")).toHaveText("2");
  await expect(page.locator(".m-carte-etat", { hasText: "Visitées" }).locator("strong")).toHaveText("0/2");
  await expect(page.locator(".m-carte-etat", { hasText: "Note moyenne" }).locator("strong")).toHaveText("-");
  expect(erreurs).toEqual([]);
});

test("selection et deplacement vers un autre rucher", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mrmv", { ruches: ["R1", "R2", "R3"] });
  const autre = await creerRucher(api, "Les Chenes");
  await page.reload();
  await ouvrirRucher(page, "Les Acacias");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Sélectionner des ruches" }).click();
  await expect(page.getByText("0 ruche sélectionnée")).toBeVisible();
  await page.locator(".m-ruche-ligne", { hasText: "R1" }).click();
  await page.locator(".m-ruche-ligne", { hasText: "R3" }).click();
  await expect(page.getByText("2 ruches sélectionnées")).toBeVisible();
  await page.getByRole("button", { name: "Déplacer", exact: true }).click();
  await page.selectOption("#m-selection-cible", autre.id);
  await page.getByRole("button", { name: "Déplacer vers cette destination" }).click();
  await expect(page.getByText("2 ruches déplacées.")).toBeVisible();
  await expect(page.locator(".m-ruche-ligne")).toHaveCount(1);
  await expect(page.locator(".m-ruche-ligne", { hasText: "R2" })).toBeVisible();
  expect(await api.get(`/ruches?rucher_id=${autre.id}`)).toHaveLength(2);
  expect(erreurs).toEqual([]);
});

test("selection et demontage : annulation puis confirmation", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, rucher } = await preparerCompte(page, "mrdem", { ruches: ["R1", "R2"] });
  await ouvrirRucher(page, "Les Acacias");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Sélectionner des ruches" }).click();
  await page.locator(".m-ruche-ligne", { hasText: "R1" }).click();
  await page.getByRole("button", { name: "Déplacer", exact: true }).click();
  await page.selectOption("#m-selection-cible", "demonter");
  await page.getByRole("button", { name: "Déplacer vers cette destination" }).click();
  const texte = "Démonter 1 ruche ? Les éléments reviennent dans le stock de l'Atelier, la reine active est terminée et la ruche sort de la liste. Ses visites et récoltes restent dans l'historique.";
  await expect(page.getByText(texte)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText(texte)).toHaveCount(0);
  expect((await api.get(`/ruches?rucher_id=${rucher.id}`)).length).toBe(2);
  await page.getByRole("button", { name: "Déplacer", exact: true }).click();
  await page.selectOption("#m-selection-cible", "demonter");
  await page.getByRole("button", { name: "Déplacer vers cette destination" }).click();
  await page.getByRole("button", { name: "Démonter", exact: true }).click();
  await expect(page.getByText("1 ruche démontée, éléments remis en stock.")).toBeVisible();
  await expect(page.locator(".m-ruche-ligne")).toHaveCount(1);
  await expect(page.locator(".m-ruche-ligne", { hasText: "R1" })).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("la liste des ruches montre la couleur de la reine active, sans pastille sans reine", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, rucher } = await preparerCompte(page, "mrcoul", { ruches: ["SANS"] });
  await creerRuche(api, rucher.id, "AVEC", { reine_annee_marquage: 2025 });
  for (const taille of [{ width: 390, height: 800 }, { width: 1400, height: 900 }]) {
    // Recharger avant de redimensionner : passer 1200 px redessine l'ecran, un rechargement couperait ses requetes.
    await page.reload();
    await page.setViewportSize(taille);
    await ouvrirRucher(page, "Les Acacias");
    const pastille = page.locator(".m-ruche-ligne", { hasText: "AVEC" }).locator(".m-marquage-bleu");
    await expect(pastille).toHaveAttribute("aria-label", "Reine marquée bleu (2025)");
    await expect(page.locator(".m-ruche-ligne", { hasText: "SANS" }).locator(".m-marquage")).toHaveCount(0);
  }
  expect(erreurs).toEqual([]);
});
