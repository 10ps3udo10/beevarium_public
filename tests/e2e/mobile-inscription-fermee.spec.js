// Beta complete (BETA_MAX_COMPTES) : la connexion reste possible, la creation de compte n'est plus proposee.
const { test, expect } = require("@playwright/test");
const { BASE_URL, VUE_MOBILE, collecterErreurs } = require("./aides-mobile");

test.use(VUE_MOBILE);

const COMPLET = "La bêta est complète : les inscriptions sont fermées.";

for (const lien of ["", "#inscription"]) {
  test(`inscriptions fermees : message sur la connexion (${lien || "acces direct"})`, async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await page.route("**/auth/inscription", (route) => route.fulfill({ json: { ouverte: false } }));
    await page.goto(`${BASE_URL}/app/${lien}`);
    await expect(page.getByText(COMPLET)).toBeVisible();
    await expect(page.locator("#m-se-connecter")).toBeVisible();
    await expect(page.getByRole("button", { name: "Créer un compte" })).toHaveCount(0);
    await expect(page.locator("#m-creer-compte")).toHaveCount(0);
    expect(erreurs).toEqual([]);
  });
}

test("inscriptions ouvertes : la creation de compte reste proposee", async ({ page }) => {
  const reponse = page.waitForResponse("**/auth/inscription");
  await page.goto(`${BASE_URL}/app/`);
  expect(await (await reponse).json()).toEqual({ ouverte: true, beta: expect.any(Boolean) });
  await expect(page.getByRole("button", { name: "Créer un compte" })).toBeVisible();
});
