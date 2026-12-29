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
  await page.getByRole("button", { name: "Créer des ruches en nombre" }).click();
  await page.selectOption("#m-creation-rucher", { label: "Nouveau rucher" });
  await page.fill("#m-creation-rucher-nom", "Verger");
  await page.fill("#m-creation-nombre", "5");
  await page.fill("#m-creation-prefixe", "V");
  await expect(page.locator("#m-creation-depart")).toHaveValue("1");
  const attendu = await apercu(page);
  expect(attendu).toEqual(["V01", "V02", "V03", "V04", "V05"]);
  await sansDefilement(page);
  await page.getByRole("button", { name: "Créer 5 ruches" }).click();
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
  await page.getByRole("button", { name: "Créer 3 ruches" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Les Acacias");
  const ids = (await api.get("/ruches")).filter((r) => r.rucher_id === rucher.id).map((r) => r.identifiant_personnalise).sort();
  expect(ids).toEqual(["R03", "R04", "R05", "R1", "R2"]);
  expect(erreurs).toEqual([]);
});

test("depuis l'onglet Ruchers : le rucher vide est propose, aucun rucher en double", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mcexi", { ruches: ["R1"] });
  const second = await api.post("/ruchers", { nom: "Bois Joli", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" });
  await ongletRuchers(page);
  await page.getByRole("button", { name: "Créer des ruches en nombre" }).click();
  await expect(page.locator("#m-creation-rucher option:checked")).toHaveText("Bois Joli");
  await expect(page.locator("#m-creation-rucher-nom")).toBeHidden();
  await expect(page.locator("#m-creation-cadres")).toBeHidden();
  await sansDefilement(page);
  await expect(page.locator("form.m-formulaire").first()).not.toContainText("[object");
  await page.fill("#m-creation-nombre", "2");
  await page.getByRole("button", { name: "Créer 2 ruches" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Bois Joli");
  expect(await api.get("/ruchers")).toHaveLength(2);
  const ruches = (await api.get("/ruches")).filter((r) => r.rucher_id === second.id);
  expect(ruches.map((r) => r.identifiant_personnalise).sort()).toEqual(["R02", "R03"]);
  expect(ruches[0]).toMatchObject({ format_ruche: "dadant", nombre_cadres: 10, has_corps: true });
  expect(erreurs).toEqual([]);
});

test("identifiant deja utilise : message serveur et saisie conservee", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "mcdup", { ruches: ["R01"] });
  await ongletRuchers(page);
  await page.getByRole("button", { name: "Créer des ruches en nombre" }).click();
  await page.selectOption("#m-creation-rucher", { label: "Nouveau rucher" });
  await page.fill("#m-creation-rucher-nom", "Doublon");
  await page.fill("#m-creation-nombre", "2");
  await page.locator("#m-creation-options summary").click();
  await page.fill("#m-creation-depart", "1");
  await page.getByRole("button", { name: "Créer 2 ruches" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Création impossible" })).toContainText("deja utilise");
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
  await page.getByRole("button", { name: "Créer des ruches en nombre" }).click();
  await page.locator("#m-creation-options summary").click();
  await expect(page.locator("#m-creation-modele")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Enregistrer comme modèle" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Gérer les modèles" })).toBeDisabled();
  await expect(page.getByText("Fonction Premium").first()).toBeVisible();
  await page.selectOption("#m-creation-rucher", { label: "Nouveau rucher" });
  await page.fill("#m-creation-rucher-nom", "Deux");
  await page.fill("#m-creation-nombre", "2");
  await page.getByRole("button", { name: "Créer 2 ruches" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Deux");
  await ongletRuchers(page);
  await page.getByRole("button", { name: "Créer des ruches en nombre" }).click();
  await page.selectOption("#m-creation-rucher", { label: "Nouveau rucher" });
  await page.fill("#m-creation-rucher-nom", "Trois");
  await page.getByRole("button", { name: /^Créer \d+ ruches$/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Création impossible" })).toContainText("Limite gratuite");
  await expect(page.locator("#m-creation-rucher-nom")).toHaveValue("Trois");
  expect(erreurs.filter((e) => !/status of 40[39]/.test(e))).toEqual([]);
});

test("compte Premium : enregistrer, appliquer puis supprimer un modele", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "mcmod", { ruches: [] });
  await ongletRuchers(page);
  await page.getByRole("button", { name: "Créer des ruches en nombre" }).click();
  await page.locator("#m-creation-options summary").click();
  await page.selectOption("#m-creation-format", "langstroth");
  await page.fill("#m-creation-cadres", "9");
  await page.getByRole("button", { name: "Enregistrer comme modèle" }).click();
  await page.fill("#m-modele-nom", "Langstroth 9");
  await page.getByRole("button", { name: "Enregistrer le modèle" }).click();
  await expect(page.locator("#m-creation-modele option:checked")).toHaveText("Langstroth 9");
  // Le modele s'applique : on change le format puis on le reselectionne.
  await page.selectOption("#m-creation-format", "dadant");
  await page.selectOption("#m-creation-modele", { label: "Aucun modèle" });
  await page.selectOption("#m-creation-modele", { label: "Langstroth 9" });
  await expect(page.locator("#m-creation-format")).toHaveValue("langstroth");
  await expect(page.locator("#m-creation-cadres")).toHaveValue("9");
  // Nom deja pris : message lisible.
  await page.getByRole("button", { name: "Enregistrer comme modèle" }).click();
  await page.fill("#m-modele-nom", "Langstroth 9");
  await page.getByRole("button", { name: "Enregistrer le modèle" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Modèle impossible");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Gérer les modèles" }).click();
  await page.getByRole("button", { name: "Supprimer le modèle Langstroth 9" }).click();
  await page.getByRole("button", { name: "Supprimer", exact: true }).last().click();
  await expect(page.getByText("Aucun modèle enregistré.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#m-creation-modele option")).toHaveCount(1);
  expect(erreurs.filter((e) => !/status of 409/.test(e))).toEqual([]);
});
