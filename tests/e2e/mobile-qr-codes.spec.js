// QR codes des ruches : planche imprimable, QR d'une ruche, liens profonds (#ruche=<uuid>).
const { test, expect } = require("@playwright/test");
const { BASE_URL, MOT_DE_PASSE, VUE_MOBILE, collecterErreurs, creerCompte, clientApi, creerRucher, creerRuche, emailUnique, preparerCompte } = require("./aides-mobile");

const VUES = [["mobile", VUE_MOBILE], ["desktop", { viewport: { width: 1280, height: 900 } }]];

for (const [nom, vue] of VUES) {
  test.describe(`QR codes (${nom})`, () => {
    test.use(vue);

    test("planche d'un rucher : une carte et un QR par ruche, selection, impression", async ({ page }) => {
      const erreurs = collecterErreurs(page);
      const { ruches } = await preparerCompte(page, "qrp", { ruches: ["R1", "R2", "R3"] });
      await page.evaluate(() => { window.__impressions = 0; window.print = () => { window.__impressions += 1; }; });
      await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
      await page.locator(".m-rucher-ligne", { hasText: "Les Acacias" }).click();
      await page.getByRole("button", { name: "Plus d'actions" }).click();
      await page.getByRole("button", { name: "Imprimer les QR codes" }).click();
      await expect(page.locator(".m-qr-carte")).toHaveCount(3);
      await expect(page.locator(".m-qr-image")).toHaveCount(3);
      await expect(page.locator(".m-qr-carte").first()).toContainText("Les Acacias");
      for (const src of await page.locator(".m-qr-image").evaluateAll((imgs) => imgs.map((i) => i.src))) expect(src).toMatch(/^data:image\//);
      // Au moins 3 cm de cote a l'ecran comme a l'impression (1 cm = 37,8 px).
      expect((await page.locator(".m-qr-image").first().boundingBox()).width).toBeGreaterThanOrEqual(113);
      await expect(page.getByRole("status")).toContainText("3 sur 3");
      await page.getByRole("button", { name: "Aucune" }).click();
      await expect(page.getByRole("status")).toContainText("0 sur 3");
      await page.getByRole("checkbox", { name: "Imprimer la ruche R2" }).check();
      await expect(page.getByRole("status")).toContainText("1 sur 3");
      await page.getByRole("button", { name: "Imprimer" }).click();
      expect(await page.evaluate(() => window.__impressions)).toBe(1);
      // En impression : seules les cartes cochees restent.
      await page.emulateMedia({ media: "print" });
      await expect(page.locator(".m-qr-carte:visible")).toHaveCount(1);
      await expect(page.locator(".m-qr-hors-print")).toBeHidden();
      await page.emulateMedia({ media: "screen" });
      expect(ruches).toHaveLength(3);
      expect(erreurs).toEqual([]);
    });

    test("QR d'une ruche depuis son menu, avec le lien profond de la ruche", async ({ page }) => {
      const erreurs = collecterErreurs(page);
      const { ruches } = await preparerCompte(page, "qr1", { ruches: ["R1"] });
      await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).click();
      await page.locator(".m-rucher-ligne", { hasText: "Les Acacias" }).click();
      await page.locator(".m-ruche-ligne", { hasText: "R1" }).click();
      await page.getByRole("button", { name: "Plus d'actions sur la ruche" }).click();
      await page.getByRole("button", { name: "QR code de la ruche" }).click();
      await expect(page.locator(".m-qr-carte")).toHaveCount(1);
      await expect(page.locator(".m-qr-carte")).toContainText("R1");
      await expect(page.locator(".m-qr-image")).toHaveAttribute("alt", "QR code de la ruche R1");
      expect(ruches[0].id).toBeTruthy();
      expect(erreurs).toEqual([]);
    });

    test("lien profond : connecte -> fiche de la bonne ruche", async ({ page }) => {
      const erreurs = collecterErreurs(page);
      const { ruches } = await preparerCompte(page, "qrd", { ruches: ["R1", "R2"] });
      await page.goto(`${BASE_URL}/app/#ruche=${ruches[1].id}`);
      await page.reload();
      await expect(page.locator("h1.m-titre-fiche")).toHaveText("Ruche R2");
      expect(new URL(page.url()).hash).toBe("");
      expect(erreurs).toEqual([]);
    });

    test("lien profond d'une ruche d'un autre compte : message et Accueil", async ({ page }) => {
      const erreurs = collecterErreurs(page);
      const emailAutre = emailUnique("qrx");
      await creerCompte(page, emailAutre);
      const apiAutre = await clientApi(page, emailAutre);
      const rucherAutre = await creerRucher(apiAutre, "Rucher voisin");
      const rucheAutre = await creerRuche(apiAutre, rucherAutre.id, "X1");
      await preparerCompte(page, "qrm", { ruches: ["R1"] });
      await page.goto(`${BASE_URL}/app/#ruche=${rucheAutre.id}`);
      await page.reload();
      await expect(page.getByText("Ruche introuvable")).toBeVisible();
      await expect(page.locator("#m-onglets [data-onglet=accueil]")).toHaveAttribute("aria-current", "page");
      await expect(page.locator("h1.m-titre-fiche")).toHaveCount(0);
      expect(erreurs).toEqual([]);
    });

    test("lien profond non connecte : la fiche s'ouvre apres connexion", async ({ page }) => {
      const erreurs = collecterErreurs(page);
      const email = emailUnique("qrc");
      await creerCompte(page, email);
      const api = await clientApi(page, email);
      const rucher = await creerRucher(api, "Les Acacias");
      const ruche = await creerRuche(api, rucher.id, "R7");
      await page.goto(`${BASE_URL}/app/#ruche=${ruche.id}`);
      await page.fill("#m-email", email);
      await page.fill("#m-mdp", MOT_DE_PASSE);
      await page.click("#m-se-connecter");
      await expect(page.locator("h1.m-titre-fiche")).toHaveText("Ruche R7");
      expect(erreurs).toEqual([]);
    });
  });
}
