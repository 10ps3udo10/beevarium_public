// Push mobile (Capacitor simule) : inactif sans "push": true, enregistrement du jeton avec, retrait a la deconnexion.
const { test, expect } = require("@playwright/test");
const { BASE_URL, VUE_MOBILE, clientApi, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function simulerCapacitor(page, push) {
  await page.addInitScript(() => {
    const prefs = {};
    window.__pushAppels = [];
    window.__pushEcouteurs = {};
    const notifier = (appel, retour) => async (...args) => { window.__pushAppels.push(appel); return typeof retour === "function" ? retour(...args) : retour; };
    window.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => "android",
      Plugins: {
        Preferences: { get: async ({ key }) => ({ value: prefs[key] || null }), set: async ({ key, value }) => { prefs[key] = value; }, remove: async ({ key }) => { delete prefs[key]; } },
        App: { addListener: () => {}, exitApp: () => {} },
        PushNotifications: {
          addListener: notifier("addListener", (nom, fn) => { window.__pushEcouteurs[nom] = fn; }),
          checkPermissions: notifier("checkPermissions", { receive: "prompt" }),
          requestPermissions: notifier("requestPermissions", { receive: "granted" }),
          register: notifier("register", () => window.__pushEcouteurs.registration?.({ value: "e2e-jeton-push-0123456789abcdef" })),
        },
      },
    };
  });
  await page.route("**/app/config.json", (route) => route.fulfill({
    json: { defaultProfile: "local", ...(push ? { push: true } : {}), profiles: { local: { apiBaseUrl: BASE_URL } } },
  }));
}

const visiteEnregistree = (page) => page.evaluate(() => document.dispatchEvent(new CustomEvent("bee:visite-enregistree", { detail: {} })));

test("sans push:true, le plugin push n'est jamais appele", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerCapacitor(page, false);
  const { api } = await preparerCompte(page, "e2epushoff", { ruches: [] });
  await visiteEnregistree(page);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__pushAppels)).toEqual([]);
  expect((await api.get("/users/me/export")).donnees.appareils_push).toEqual([]);
  expect(erreurs).toEqual([]);
});

test("avec push:true mais notifications desactivees (defaut), aucune permission demandee", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerCapacitor(page, true);
  const { api } = await preparerCompte(page, "e2epushdef", { ruches: [] });
  await visiteEnregistree(page);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__pushAppels.filter((a) => a !== "addListener"))).toEqual([]);
  expect((await api.get("/users/me/export")).donnees.appareils_push).toEqual([]);
  expect(erreurs).toEqual([]);
});

test("avec push:true, le jeton est enregistre apres la visite puis retire a la deconnexion", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerCapacitor(page, true);
  const { api, email } = await preparerCompte(page, "e2epushon", { ruches: [] });
  await api.put("/users/me/notifications", { resume_surveillance: true }); // desactivees par defaut
  // Pas de demande au demarrage a froid.
  expect(await page.evaluate(() => window.__pushAppels.filter((a) => a !== "addListener"))).toEqual([]);
  await visiteEnregistree(page);
  await expect.poll(async () => (await api.get("/users/me/export")).donnees.appareils_push.length).toBe(1);
  expect((await api.get("/users/me/export")).donnees.appareils_push[0].plateforme).toBe("android");
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: "Se deconnecter" }).tap();
  await expect(page.locator("#m-connexion")).toBeVisible();
  // La deconnexion revoque les jetons de session : nouvelle connexion pour verifier.
  const apres = await clientApi(page, email);
  await expect.poll(async () => (await apres.get("/users/me/export")).donnees.appareils_push.length).toBe(0);
  expect(erreurs).toEqual([]);
});

test("avec push:true, activer un type dans Mon compte demande la permission", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerCapacitor(page, true);
  const { api } = await preparerCompte(page, "e2epushact", { ruches: [] });
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: "Mon compte" }).tap();
  await page.getByRole("button", { name: "Notifications" }).tap();
  await page.locator("#m-notif-resume_surveillance").check();
  await expect.poll(async () => (await api.get("/users/me/export")).donnees.appareils_push.length).toBe(1);
  expect(await page.evaluate(() => window.__pushAppels)).toContain("requestPermissions");
  expect(erreurs).toEqual([]);
});
