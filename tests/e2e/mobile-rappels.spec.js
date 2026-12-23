// Rappels locaux du telephone (Capacitor LocalNotifications simule) : cellules royales J+7, preferences, deconnexion.
const { test, expect } = require("@playwright/test");
const { BASE_URL, VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

// Faux plugin : garde les rappels programmes et le journal des appels dans window.
const PREFS_ACTIVES = { declaration: true, cellules_royales: true, resume_surveillance: true, fin_traitement: true, declaration_faite_annee: null };

async function simulerNatif(page, { natif = true, prefs = PREFS_ACTIVES } = {}) {
  await page.addInitScript((natifActif) => {
    window.__ln = { pending: [], appels: [], permission: "prompt", ecouteurs: {} };
    if (!natifActif) return;
    const prefsStock = {};
    window.Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        Preferences: { get: async ({ key }) => ({ value: prefsStock[key] || null }), set: async ({ key, value }) => { prefsStock[key] = value; }, remove: async ({ key }) => { delete prefsStock[key]; } },
        App: { addListener: () => {}, exitApp: () => {} },
        LocalNotifications: {
          checkPermissions: async () => ({ display: window.__ln.permission }),
          requestPermissions: async () => { window.__ln.appels.push("requestPermissions"); window.__ln.permission = "granted"; return { display: "granted" }; },
          getPending: async () => ({ notifications: window.__ln.pending.map((n) => ({ ...n })) }),
          schedule: async ({ notifications }) => {
            window.__ln.appels.push("schedule");
            for (const n of notifications) { window.__ln.pending = window.__ln.pending.filter((p) => p.id !== n.id); window.__ln.pending.push({ ...n, schedule: { at: new Date(n.schedule.at).toISOString() } }); }
          },
          cancel: async ({ notifications }) => { window.__ln.appels.push("cancel"); const ids = notifications.map((n) => n.id); window.__ln.pending = window.__ln.pending.filter((p) => !ids.includes(p.id)); },
          addListener: (nom, fn) => { window.__ln.ecouteurs[nom] = fn; },
        },
      },
    };
  }, natif);
  await page.route("**/app/config.json", (route) => route.fulfill({ json: { defaultProfile: "local", profiles: { local: { apiBaseUrl: BASE_URL } } } }));
  await page.route("**/users/me/notifications", (route) => route.fulfill({ json: prefs }));
}

const pending = (page) => page.evaluate(() => window.__ln.pending);
const appels = (page) => page.evaluate(() => window.__ln.appels);
const question = (page, libelle) => page.locator(".m-question").filter({ has: page.locator(".m-question-libelle", { hasText: libelle }) });

// Depuis la fiche ruche ou la liste : ouvre la ruche, saisit une visite minimale et l'enregistre.
async function visiter(page, identifiant, cellules, depuisListe = true) {
  if (depuisListe) {
    await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
    await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
    await page.locator(".m-ruche-ligne").filter({ hasText: identifiant }).tap();
  }
  await page.getByRole("button", { name: `Visiter la ruche ${identifiant}` }).tap();
  await question(page, "Reine vue").getByRole("button", { name: "Oui" }).tap();
  await question(page, "Cellules royales").getByRole("button", { name: cellules ? "Oui" : "Non" }).tap();
  if (cellules) await question(page, "Action sur les cellules").getByRole("button", { name: "Pas d'action" }).tap();
  await page.getByRole("button", { name: /Suivant : Cadres/ }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByRole("heading", { name: `Ruche ${identifiant} enregistree` })).toBeVisible();
}

test("cellules royales : rappel J+7 09:00, permission demandee a ce moment, annule par une visite posterieure", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerNatif(page);
  await preparerCompte(page, "e2erappel", { ruches: ["R1"] });
  // Demarrage a froid : aucune demande de permission.
  expect(await appels(page)).not.toContain("requestPermissions");
  await visiter(page, "R1", true);
  await expect.poll(() => pending(page)).toHaveLength(1);
  const [rappel] = await pending(page);
  expect(await appels(page)).toContain("requestPermissions");
  expect(rappel).toMatchObject({ title: "Controle des cellules royales", body: "Ruche R1" });
  const attendu = new Date();
  attendu.setDate(attendu.getDate() + 7);
  attendu.setHours(9, 0, 0, 0);
  expect(new Date(rappel.schedule.at).getTime()).toBe(attendu.getTime());
  expect(rappel.extra.rucheId).toBeTruthy();

  // Visite posterieure sans cellules : rappel annule.
  await page.getByRole("button", { name: "Retour a la ruche" }).tap();
  await visiter(page, "R1", false, false);
  await expect.poll(() => pending(page)).toHaveLength(0);
  expect(erreurs).toEqual([]);
});

test("notifications desactivees par defaut : aucun rappel planifie, aucune permission demandee", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerNatif(page, { prefs: {} }); // reponse sans cle : defauts du client
  await preparerCompte(page, "e2erappeldef", { ruches: ["R1"] });
  await visiter(page, "R1", true);
  expect(await pending(page)).toHaveLength(0);
  expect(await appels(page)).not.toContain("schedule");
  expect(await appels(page)).not.toContain("requestPermissions");
  expect(erreurs).toEqual([]);
});

test("tap sur le rappel : ouvre la fiche de la ruche", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerNatif(page);
  const { ruches } = await preparerCompte(page, "e2erappeltap", { ruches: ["R7"] });
  await page.evaluate((id) => window.__ln.ecouteurs.localNotificationActionPerformed({ notification: { extra: { rucheId: id } } }), ruches[0].id);
  await expect(page.getByRole("heading", { name: "Ruche R7" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("preference desactivee : aucun rappel ; deconnexion : tout est annule", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerNatif(page, { prefs: { declaration: true, cellules_royales: false, resume_surveillance: true, fin_traitement: true, declaration_faite_annee: null } });
  await preparerCompte(page, "e2erappelpref", { ruches: ["R1"] });
  await visiter(page, "R1", true);
  expect(await pending(page)).toHaveLength(0);
  expect(await appels(page)).not.toContain("schedule");

  // Un rappel deja planifie puis une deconnexion : plus rien.
  await page.evaluate(() => { window.__ln.pending.push({ id: 42, extra: { type: "declaration" } }); });
  await page.getByRole("button", { name: "Retour a la ruche" }).tap();
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: "Se deconnecter" }).tap();
  await expect.poll(() => pending(page)).toHaveLength(0);
  expect(erreurs).toEqual([]);
});

test("navigateur non natif : aucun appel de notification", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerNatif(page, { natif: false });
  await preparerCompte(page, "e2erappelweb", { ruches: ["R1"] });
  await visiter(page, "R1", true);
  expect(await appels(page)).toEqual([]);
  expect(erreurs).toEqual([]);
});
