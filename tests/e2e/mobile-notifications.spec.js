// Notifications : reglages dans Mon compte, carte « Declaration des ruches » de l'Accueil, langue des e-mails.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirNotifications(page) {
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: "Mon compte" }).tap();
  await page.getByRole("button", { name: "Notifications" }).tap();
}

test("reglages des notifications dans Mon compte", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "e2enotif");
  await ouvrirNotifications(page);

  // Desactivees par defaut : l'utilisateur les active lui-meme.
  for (const type of ["declaration", "cellules_royales", "resume_surveillance", "fin_traitement"]) {
    await expect(page.locator(`#m-notif-${type}`)).not.toBeChecked();
  }
  expect((await api.get("/users/me/notifications")).cellules_royales).toBe(false);
  await page.locator("#m-notif-cellules_royales").check();
  await expect(page.getByText("Notifications mises a jour.").first()).toBeVisible();
  expect((await api.get("/users/me/notifications")).cellules_royales).toBe(true);
  await page.locator("#m-notif-cellules_royales").uncheck();
  await expect.poll(async () => (await api.get("/users/me/notifications")).cellules_royales).toBe(false);

  await page.locator("#m-notif-frequence").selectOption("quotidien");
  await expect(page.locator("#m-notif-jour")).toBeDisabled();
  await page.locator("#m-notif-frequence").selectOption("hebdo");
  await page.locator("#m-notif-jour").selectOption("5");
  await page.locator("#m-notif-seuil-saison").fill("30");
  await page.locator("#m-notif-seuil-saison").blur();
  await expect.poll(async () => (await api.get("/users/me/notifications")).jours_sans_visite_saison).toBe(30);
  const prefs = await api.get("/users/me/notifications");
  expect(prefs.resume_frequence).toBe("hebdo");
  expect(prefs.resume_jour).toBe(5);

  // Valeur hors bornes : refusee cote client, rien n'est enregistre.
  await page.locator("#m-notif-seuil-saison").fill("3");
  await page.locator("#m-notif-seuil-saison").blur();
  await expect(page.getByText("Choisissez un nombre de jours entre 7 et 180.")).toBeVisible();
  expect((await api.get("/users/me/notifications")).jours_sans_visite_saison).toBe(30);
  expect(erreurs).toEqual([]);
});

test("carte declaration : visible de septembre a decembre, disparait apres « J'ai declare mes ruches »", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const annee = new Date().getFullYear();
  const carte = page.locator("#m-carte-declaration");
  // Hors campagne (juin) : pas de carte.
  await page.clock.install({ time: new Date(`${annee}-06-15T10:00:00`) });
  const { api } = await preparerCompte(page, "e2edecl");
  await expect(page.getByRole("heading", { name: "Mes ruchers" })).toBeVisible();
  await expect(carte).toHaveCount(0);

  // Pendant la campagne (octobre) : carte, lien MesDemarches, puis bouton « J'ai declare ».
  await page.clock.setFixedTime(new Date(`${annee}-10-15T10:00:00`));
  await page.reload();
  await expect(carte).toBeVisible();
  await expect(carte.getByRole("link", { name: "Declarer sur MesDemarches" })).toHaveAttribute("href", "https://mesdemarches.agriculture.gouv.fr");
  await carte.getByRole("button", { name: "J'ai declare mes ruches" }).tap();
  await expect(carte).toHaveCount(0);
  expect((await api.get("/users/me/notifications")).declaration_faite_annee).toBe(annee);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Mes ruchers" })).toBeVisible();
  await expect(carte).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("la langue de l'interface est envoyee au serveur", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "e2elangue");
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: "Mon compte" }).tap();
  await page.getByRole("button", { name: "English" }).tap();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect.poll(async () => (await api.get("/users/me")).langue).toBe("en");
  expect(erreurs).toEqual([]);
});
