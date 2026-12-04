// Registre d'elevage (Mon compte) : export tableur Premium, message de reserve pour un compte gratuit.
const { test, expect } = require("@playwright/test");
const { BASE_URL, MOT_DE_PASSE, collecterErreurs, emailUnique, seConnecter } = require("./aides-mobile");

const VUES = [
  ["mobile", { width: 390, height: 844 }],
  ["desktop", { width: 1280, height: 800 }],
];

async function ouvrirRegistre(page, premium) {
  const email = emailUnique("e2ereg");
  const reponse = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: premium },
  });
  expect(reponse.status()).toBe(201);
  await page.context().clearCookies();
  await seConnecter(page, email);
  await expect(page.locator("#m-visiter")).toBeVisible();
  await page.locator("#m-profil").click();
  await page.getByRole("button", { name: "Mon compte" }).click();
  await page.getByRole("button", { name: "Registre d'elevage" }).click();
}

for (const [nom, viewport] of VUES) {
  test.describe(`registre d'elevage ${nom}`, () => {
    test.use({ viewport });

    test("compte Premium : mention et telechargement du tableur", async ({ page }) => {
      const erreurs = collecterErreurs(page);
      await ouvrirRegistre(page, true);
      await expect(page.getByText("ne garantit pas sa conformite")).toBeVisible();
      const bouton = page.getByRole("button", { name: /Telecharger le tableur|Exporter quand meme/ });
      await expect(bouton).toBeVisible();
      const [telechargement] = await Promise.all([page.waitForEvent("download"), bouton.click()]);
      expect(telechargement.suggestedFilename()).toMatch(/^registre-elevage-.*\.xlsx$/);
      expect(erreurs).toEqual([]);
    });

    test("compte gratuit : reserve aux comptes Premium, pas d'export", async ({ page }) => {
      const erreurs = collecterErreurs(page);
      await ouvrirRegistre(page, false);
      await expect(page.getByText(/reservee aux comptes Premium/)).toBeVisible();
      await expect(page.getByRole("button", { name: /Telecharger le tableur|Exporter quand meme/ })).toHaveCount(0);
      expect(erreurs).toEqual([]);
    });
  });
}
