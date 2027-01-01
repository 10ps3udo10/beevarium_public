// Registre d'elevage (Mon compte) : export tableur et PDF, ouvert au compte gratuit.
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
  await page.getByRole("button", { name: "Registre d'élevage" }).click();
}

for (const [nom, viewport] of VUES) {
  test.describe(`registre d'elevage ${nom}`, () => {
    test.use({ viewport });

    test("compte gratuit : mention et telechargement du tableur et du PDF", async ({ page }) => {
      const erreurs = collecterErreurs(page);
      await ouvrirRegistre(page, false);
      await expect(page.getByText("ne garantit pas sa conformité")).toBeVisible();
      for (const [libelle, extension] of [[/\(\.xlsx\)$/, /\.xlsx$/], [/PDF\)?$/, /\.pdf$/]]) {
        const bouton = page.getByRole("button", { name: libelle });
        await expect(bouton).toBeVisible();
        const [telechargement] = await Promise.all([page.waitForEvent("download"), bouton.click()]);
        expect(telechargement.suggestedFilename()).toMatch(/^registre-elevage-/);
        expect(telechargement.suggestedFilename()).toMatch(extension);
      }
      expect(erreurs).toEqual([]);
    });
  });
}
