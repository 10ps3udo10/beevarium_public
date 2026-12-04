// Creation de ruches en nombre et modeles dans l'interface mobile.
const { test, expect } = require("@playwright/test");
const { BASE_URL, MOT_DE_PASSE, VUE_MOBILE, collecterErreurs, emailUnique, preparerCompte, seConnecter, verifierOnglets, clientApi } = require("./aides-mobile");

test.use(VUE_MOBILE);

const ongletRuchers = (page) => page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
const apercu = (page) => page.locator("#m-creation-apercu .m-apercu-id").allTextContents();
const sansDefilement = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

async function compteGratuit(page, prefixe) {
  const email = emailUnique(prefixe);
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, { data: { email, prenom: "Free", password: MOT_DE_PASSE, is_premium: false } });
  expect(inscription.status()).toBe(201);
  await page.context().clearCookies();
  const api = await clientApi(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  return { email, api };
}

test("nouveau rucher avec 5 ruches : l'apercu est ce qui est cree", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mcnew", { ruches: [] });
  await ongletRuchers(page);
  await page.getByRole("button", { name: "Creer des ruches en nombre" }).click();
  await page.fill("#m-creation-rucher-nom", "Verger");
  await page.fill("#m-creation-nombre", "5");
  await page.fill("#m-creation-prefixe", "V");
  await expect(page.locator("#m-creation-depart")).toHaveValue("1");
  const attendu = await apercu(page);
  expect(attendu).toEqual(["V01", "V02", "V03", "V04", "V05"]);
  await sansDefilement(page);
  await page.getByRole("button", { name: "Creer 5 ruches" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Verger");
  const ruchers = await api.get("/ruchers");
  const verger = ruchers.find((r) => r.nom === "Verger");
  const ruches = (await api.get("/ruches")).filter((r) => r.rucher_id === verger.id);
  expect(ruches.map((r) => r.identifiant_personnalise).sort()).toEqual(attendu);
  expect(erreurs).toEqual([]);
});

test("ajouter 3 ruches a un rucher existant : numerotation a la suite", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, rucher } = await preparerCompte(page, "mcadd", { ruches: ["R1", "R2"] });
  await ongletRuchers(page);
  await page.locator(".m-rucher-ligne", { hasText: "Les Acacias" }).click();
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Ajouter des ruches" }).click();
  await expect(page.getByText("Rucher : Les Acacias")).toBeVisible();
  await page.fill("#m-creation-nombre", "3");
  await expect(page.locator("#m-creation-depart")).toHaveValue("3");
  expect(await apercu(page)).toEqual(["R03", "R04", "R05"]);
  await page.getByRole("button", { name: "Creer 3 ruches" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Les Acacias");
  const ids = (await api.get("/ruches")).filter((r) => r.rucher_id === rucher.id).map((r) => r.identifiant_personnalise).sort();
  expect(ids).toEqual(["R03", "R04", "R05", "R1", "R2"]);
  expect(erreurs).toEqual([]);
});

test("identifiant deja utilise : message serveur et saisie conservee", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "mcdup", { ruches: ["R01"] });
  await ongletRuchers(page);
  await page.getByRole("button", { name: "Creer des ruches en nombre" }).click();
  await page.fill("#m-creation-rucher-nom", "Doublon");
  await page.fill("#m-creation-nombre", "2");
  await page.fill("#m-creation-depart", "1");
  await page.getByRole("button", { name: "Creer 2 ruches" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Creation impossible" })).toContainText("deja utilise");
  await expect(page.locator("#m-creation-rucher-nom")).toHaveValue("Doublon");
  await expect(page.locator("#m-creation-nombre")).toHaveValue("2");
  await expect(page.locator("#m-creation-depart")).toHaveValue("1");
  expect(erreurs.filter((e) => !/status of 409/.test(e))).toEqual([]);
});

test("compte gratuit : modeles verrouilles, 3e rucher refuse", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await compteGratuit(page, "mcfree");
  await api.post("/ruchers", { nom: "Un", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" });
  await ongletRuchers(page);
  await page.getByRole("button", { name: "Creer des ruches en nombre" }).click();
  await expect(page.locator("#m-creation-modele")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Enregistrer comme modele" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Gerer les modeles" })).toBeDisabled();
  await expect(page.getByText("Fonction Premium").first()).toBeVisible();
  await page.fill("#m-creation-rucher-nom", "Deux");
  await page.fill("#m-creation-nombre", "2");
  await page.getByRole("button", { name: "Creer 2 ruches" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Deux");
  await ongletRuchers(page);
  await page.getByRole("button", { name: "Creer des ruches en nombre" }).click();
  await page.fill("#m-creation-rucher-nom", "Trois");
  await page.getByRole("button", { name: /^Creer \d+ ruches$/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Creation impossible" })).toContainText("Limite gratuite");
  await expect(page.locator("#m-creation-rucher-nom")).toHaveValue("Trois");
  expect(erreurs.filter((e) => !/status of 40[39]/.test(e))).toEqual([]);
});

test("compte Premium : enregistrer, appliquer puis supprimer un modele", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "mcmod", { ruches: [] });
  await ongletRuchers(page);
  await page.getByRole("button", { name: "Creer des ruches en nombre" }).click();
  await page.selectOption("#m-creation-format", "langstroth");
  await page.fill("#m-creation-cadres", "9");
  await page.getByRole("button", { name: "Enregistrer comme modele" }).click();
  await page.fill("#m-modele-nom", "Langstroth 9");
  await page.getByRole("button", { name: "Enregistrer le modele" }).click();
  await expect(page.locator("#m-creation-modele option:checked")).toHaveText("Langstroth 9");
  // Le modele s'applique : on change le format puis on le reselectionne.
  await page.selectOption("#m-creation-format", "dadant");
  await page.selectOption("#m-creation-modele", { label: "Aucun modele" });
  await page.selectOption("#m-creation-modele", { label: "Langstroth 9" });
  await expect(page.locator("#m-creation-format")).toHaveValue("langstroth");
  await expect(page.locator("#m-creation-cadres")).toHaveValue("9");
  // Nom deja pris : message lisible.
  await page.getByRole("button", { name: "Enregistrer comme modele" }).click();
  await page.fill("#m-modele-nom", "Langstroth 9");
  await page.getByRole("button", { name: "Enregistrer le modele" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Modele impossible");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Gerer les modeles" }).click();
  await page.getByRole("button", { name: "Supprimer le modele Langstroth 9" }).click();
  await page.getByRole("button", { name: "Supprimer", exact: true }).last().click();
  await expect(page.getByText("Aucun modele enregistre.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#m-creation-modele option")).toHaveCount(1);
  expect(erreurs.filter((e) => !/status of 409/.test(e))).toEqual([]);
});
