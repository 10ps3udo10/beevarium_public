// Import d'un tableur dans l'interface mobile : Premium, erreurs par ligne, compte gratuit verrouille.
const { test, expect } = require("@playwright/test");
const { BASE_URL, MOT_DE_PASSE, VUE_MOBILE, collecterErreurs, emailUnique, preparerCompte, seConnecter, verifierOnglets } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirImport(page) {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
  await page.locator("#m-import-ouvrir").click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Importer un tableur");
}

const fichier = (nom, csv) => ({ name: nom, mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") });

test("compte premium : un CSV valide est importe", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mimp", { ruches: [] });
  await ouvrirImport(page);
  await page.setInputFiles("#m-import-fichier", fichier("cheptel.csv", "Rucher;N° ruche;Type de ruche;Format\nColline;C01;Production;dadant\nColline;C02;Production;warre\n"));
  await expect(page.locator("#m-import-resume")).toContainText("2 ruche(s) prêtes à importer");
  await expect(page.locator("#m-import-map-identifiant")).toHaveValue("N° ruche");
  await page.locator("#m-import-valider").click();
  await expect(page.getByText("2 ruche(s) importée(s)")).toBeVisible();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Ruchers");
  await page.locator(".m-rucher-ligne", { hasText: "Colline" }).click();
  await expect(page.locator(".m-ruche-ligne", { hasText: "C01" })).toBeVisible();
  await expect(page.locator(".m-ruche-ligne", { hasText: "C02" })).toBeVisible();
  const ruches = await api.get("/ruches");
  expect(ruches.map((r) => r.format_ruche).sort()).toEqual(["dadant", "warre"]);
  expect(erreurs).toEqual([]);
});

test("modele de tableur : colonne reine, reimporte tel quel", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mimpmod", { ruches: [] });
  await ouvrirImport(page);
  const attente = page.waitForEvent("download");
  await page.getByRole("button", { name: "Télécharger le modèle de tableur" }).click();
  const csv = require("fs").readFileSync(await (await attente).path(), "utf8");
  await page.setInputFiles("#m-import-fichier", fichier("modele.csv", csv));
  await expect(page.locator("#m-import-resume")).toContainText("3 ruche(s) prêtes à importer");
  await expect(page.locator("#m-import-map-annee_reine")).toHaveValue("Année de la reine");
  await page.locator("#m-import-valider").click();
  await expect(page.getByText("3 ruche(s) importée(s)")).toBeVisible();
  const annee = new Date().getFullYear();
  const annees = Object.fromEntries((await api.get("/ruches")).map((r) => [r.identifiant_personnalise, r.reine_annee_marquage]));
  expect(annees).toEqual({ R01: annee - 1, R02: annee, E01: null });
  expect(erreurs).toEqual([]);
});

test("compte premium : une ligne en erreur bloque l'import", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "mimperr", { ruches: [] });
  await ouvrirImport(page);
  await page.setInputFiles("#m-import-fichier", fichier("types.csv", "Rucher;Ruche;Type de ruche;Format\nTypage;T1;production;dadant\nTypage;T2;Kenyane;dadant\n"));
  await expect(page.locator("#m-import-resume")).toContainText("1 en erreur");
  await expect(page.locator("#m-import-lignes .m-hint")).toHaveCount(1);
  await expect(page.locator("#m-import-valider")).toBeDisabled();
  expect(await api.get("/ruches")).toHaveLength(0);
  expect(erreurs).toEqual([]);
});

test("compte gratuit : l'entree d'import est verrouillee", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("mimpfree");
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "Free", password: MOT_DE_PASSE, is_premium: false },
  });
  expect(inscription.status()).toBe(201);
  await page.context().clearCookies();
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
  await expect(page.locator("#m-import-ouvrir")).toBeDisabled();
  await expect(page.locator("#m-import-ouvrir")).toContainText("Fonction Premium");
  expect(erreurs).toEqual([]);
});
