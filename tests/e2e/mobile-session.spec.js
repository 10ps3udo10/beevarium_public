// Session glissante : prolongee a l'ouverture de l'application.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte, verifierOnglets } = require("./aides-mobile");

test.use(VUE_MOBILE);

test("la session est prolongee a l'ouverture", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "e2esession", { ruches: [] });
  const echeance = async () => (await context.cookies()).find((c) => c.name === "bee_access_token").expires;
  expect(await echeance() - Date.now() / 1000).toBeGreaterThan(29 * 86400);
  const prolongation = page.waitForResponse((r) => r.url().endsWith("/auth/refresh"));
  await page.reload();
  expect((await prolongation).status()).toBe(200);
  await verifierOnglets(page);
  expect(erreurs).toEqual([]);
});
