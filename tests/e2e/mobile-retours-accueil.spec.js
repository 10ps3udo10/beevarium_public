// Retours 2026-11-30 : navigation depuis l'Accueil, panneaux des KPI, infobulles, statistiques en tableau de bord.
const { test, expect } = require("@playwright/test");

const BASE_URL = process.env.BEEVARIUM_APP_URL || "http://127.0.0.1:18001";
const MOT_DE_PASSE = "motdepasse123";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

function emailUnique(prefixe) {
  return `${prefixe}${Date.now()}${Math.floor(Math.random() * 1000)}@example.com`;
}

function collecterErreurs(page) {
  const erreurs = [];
  page.on("pageerror", (erreur) => erreurs.push(erreur.message));
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource.*status of 40[13]/.test(message.text())) erreurs.push(message.text());
  });
  return erreurs;
}

// Compte avec un rucher et une ruche a surveiller (reine de plus de 2 ans), puis connexion.
async function preparerAccueil(page, prefixe) {
  const email = emailUnique(prefixe);
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  expect(inscription.status()).toBe(201);
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  const rucher = await (await page.request.post(`${BASE_URL}/ruchers`, {
    headers, data: { nom: "Les Acacias", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" },
  })).json();
  const ruche = await (await page.request.post(`${BASE_URL}/ruches`, {
    headers, data: { identifiant_personnalise: "R7", rucher_id: rucher.id, is_at_atelier: false },
  })).json();
  const reine = await page.request.post(`${BASE_URL}/ruches/${ruche.id}/reines`, {
    headers, data: { date_mise_en_place: "2023-04-01T00:00:00Z", origine: "essaimage" },
  });
  expect(reine.status()).toBe(201);
  await page.context().clearCookies();
  await page.goto(`${BASE_URL}/app/`);
  await page.fill("#m-email", email);
  await page.fill("#m-mdp", MOT_DE_PASSE);
  await page.click("#m-se-connecter");
  await expect(page.locator(".m-kpi").first()).toBeVisible();
}

const ongletRuchersActif = (page) => expect(page.locator('[data-onglet="ruchers"]')).toHaveAttribute("aria-current", "page");

test("accueil : ouvrir un rucher surligne l'onglet Ruchers, le retour ramene a la liste", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerAccueil(page, "acc-rucher");
  await expect(page.locator('[data-onglet="accueil"]')).toHaveAttribute("aria-current", "page");
  await page.locator(".m-rucher-carte").filter({ hasText: "Les Acacias" }).tap();
  await ongletRuchersActif(page);
  await page.getByRole("button", { name: "Retour" }).first().tap();
  await ongletRuchersActif(page);
  await expect(page.locator('[data-onglet="accueil"]')).not.toHaveAttribute("aria-current", "page");
  expect(erreurs).toEqual([]);
});

test("accueil : le KPI A surveiller ouvre un panneau, un clic ouvre la fiche ruche", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerAccueil(page, "acc-surv");
  await page.locator(".m-kpi").filter({ hasText: "A surveiller" }).tap();
  const panneau = page.getByRole("dialog", { name: "A surveiller" });
  await expect(panneau).toBeVisible();
  const ligne = panneau.locator(".m-surveiller").filter({ hasText: "R7" });
  await expect(ligne).toContainText("Les Acacias");
  await expect(ligne).toContainText("Reine de");
  await ligne.tap();
  await expect(panneau).toHaveCount(0);
  await ongletRuchersActif(page);
  await expect(page.getByText("R7").first()).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("accueil : le lien Tout voir et le KPI Colonies ouvrent leur panneau", async ({ page }) => {
  await preparerAccueil(page, "acc-tout");
  await page.getByRole("button", { name: "Tout voir" }).tap();
  await expect(page.getByRole("dialog", { name: "A surveiller" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator(".m-kpi").filter({ hasText: "Colonies" }).tap();
  const colonies = page.getByRole("dialog", { name: "Colonies" });
  await expect(colonies).toContainText("Total : 1 colonie");
  await colonies.getByRole("button", { name: /Les Acacias/ }).tap();
  await ongletRuchersActif(page);
});

test("infobulle : s'ouvre, se ferme par Echap et par clic exterieur", async ({ page }) => {
  await preparerAccueil(page, "acc-info");
  const bouton = page.getByRole("button", { name: /^Aide : Ruche en rucher/ });
  await expect(bouton).toHaveAttribute("aria-expanded", "false");
  await bouton.tap();
  await expect(bouton).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("note")).toContainText("reine de 2 ans ou plus");
  await page.keyboard.press("Escape");
  await expect(bouton).toHaveAttribute("aria-expanded", "false");
  await bouton.tap();
  await page.locator(".m-grand-titre").tap();
  await expect(bouton).toHaveAttribute("aria-expanded", "false");
});

test.describe("statistiques grand ecran", () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });

  test("tableau de bord en grille de deux colonnes", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparerAccueil(page, "acc-stats");
    await page.getByRole("button", { name: "Voir les statistiques" }).click();
    const zone = page.locator(".m-stat-zone");
    await expect(zone.locator(".m-stat-bloc-chiffres")).toBeVisible();
    const cases = async (cle) => (await zone.locator(`.m-stat-bloc-${cle}`).first().boundingBox());
    const [chiffres, synthese, tendances, miel, mois, dernieres] = await Promise.all(
      ["chiffres", "synthese", "tendances", "miel", "mois", "dernieres"].map(cases),
    );
    expect(chiffres.width).toBeGreaterThan(synthese.width * 1.8);
    expect(Math.abs(synthese.y - tendances.y)).toBeLessThan(2);
    expect(tendances.x).toBeGreaterThan(synthese.x + synthese.width - 1);
    expect(Math.abs(miel.y - mois.y)).toBeLessThan(2);
    expect(dernieres.width).toBeGreaterThan(miel.width * 1.8);
    expect(erreurs).toEqual([]);
  });
});
