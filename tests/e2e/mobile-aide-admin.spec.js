// Profil mobile : aide, retour testeur, administration, fin de « Version complete ».
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirProfil(page) {
  await page.click("#m-profil");
  await expect(page.getByRole("dialog", { name: "Profil" })).toBeVisible();
}

const json = (route, corps, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(corps) });

// Admin simule : reponses /auth/login et /auth/me avec is_admin, et /admin/*, par page.route
// (set_admin.sh passe par docker exec, inutilisable depuis le test).
async function simulerAdmin(page) {
  await page.route(/\/auth\/(login|me)$/, async (route) => {
    const reponse = await route.fetch();
    const corps = await reponse.json();
    if (corps.user) corps.user.is_admin = true; else corps.is_admin = true;
    await route.fulfill({ response: reponse, json: corps });
  });
}

test("l'aide affiche les problemes frequents", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "aide", { ruches: [] });
  await ouvrirProfil(page);
  await page.getByRole("button", { name: "Aide", exact: true }).click();
  const aide = page.getByRole("dialog", { name: "Aide" });
  await expect(aide).toContainText("Une visite faite hors ligne n'apparaît pas");
  await expect(aide).toContainText("Le stock de l'Atelier ne correspond pas");
  expect(erreurs).toEqual([]);
});

test("retour testeur envoye depuis l'aide", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "retour", { ruches: [] });
  await ouvrirProfil(page);
  await page.getByRole("button", { name: "Aide", exact: true }).click();
  await page.getByRole("dialog", { name: "Aide" }).getByRole("button", { name: "Envoyer un retour" }).click();
  await page.selectOption("#m-retour-categorie", "idee");
  await page.fill("#m-retour-message", "Une idee pour la tournee.");
  const envoi = page.waitForRequest((r) => r.url().endsWith("/feedback") && r.method() === "POST");
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  expect((await envoi).postDataJSON()).toEqual({ category: "idee", message: "Une idee pour la tournee.", context: null });
  await expect(page.getByText("Merci, votre retour a bien été envoyé.")).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("retour hors reseau : message clair et saisie conservee", async ({ page }) => {
  await preparerCompte(page, "retoff", { ruches: [] });
  await page.route("**/feedback", (route) => route.abort());
  await ouvrirProfil(page);
  await page.getByRole("button", { name: "Aide", exact: true }).click();
  await page.getByRole("dialog", { name: "Aide" }).getByRole("button", { name: "Envoyer un retour" }).click();
  await page.fill("#m-retour-message", "Texte a ne pas perdre.");
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(page.getByText("Envoi impossible hors réseau. Votre texte est conservé.")).toBeVisible();
  await expect(page.locator("#m-retour-message")).toHaveValue("Texte a ne pas perdre.");
});

test("compte normal : ni Administration ni Version complete", async ({ page }) => {
  await preparerCompte(page, "norm", { ruches: [] });
  await ouvrirProfil(page);
  await expect(page.getByRole("button", { name: "Aide", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Administration" })).toHaveCount(0);
  await expect(page.getByText(/Version compl[eè]te/)).toHaveCount(0);
});

test("administration : statistiques, bascule Tous / A traiter, traiter un retour", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const retour = { id: 7, category: "bug", email: "t@example.com", created_at: "2026-11-20T10:00:00", message: "Ca plante" };
  await simulerAdmin(page);
  await page.route("**/admin/stats", (route) => json(route, { comptes: 12, comptes_actifs_30j: 5, visites_30j: 40 }));
  const demandes = [];
  await page.route("**/admin/feedback?*", (route) => {
    const url = route.request().url();
    demandes.push(url);
    return json(route, url.includes("tous=true") ? [retour, { ...retour, id: 8, message: "Deja vu" }] : [retour]);
  });
  let corpsTraiter = null;
  await page.route("**/admin/feedback/7/traiter", (route) => { corpsTraiter = route.request().postDataJSON(); return json(route, {}); });
  await preparerCompte(page, "adm", { ruches: [] });
  await ouvrirProfil(page);
  await page.getByRole("button", { name: "Administration" }).click();
  const panneau = page.getByRole("dialog", { name: "Administration" });
  await expect(panneau).toContainText("12 comptes, 5 actifs sur 30 jours, 40 visites sur 30 jours.");
  await expect(panneau).toContainText("[bug] t@example.com (2026-11-20) : Ca plante");
  await panneau.getByRole("button", { name: "Tous", exact: true }).click();
  await expect(panneau).toContainText("Deja vu");
  expect(demandes.some((u) => u.includes("tous=true"))).toBe(true);
  await panneau.getByRole("button", { name: "À traiter", exact: true }).click();
  await expect(panneau).not.toContainText("Deja vu");
  await panneau.getByPlaceholder("Note (facultative)").fill("vu");
  await panneau.getByRole("button", { name: "Traiter", exact: true }).click();
  await expect(panneau).not.toContainText("Ca plante");
  expect(corpsTraiter).toEqual({ note: "vu" });
  expect(erreurs).toEqual([]);
});

test("administration : l'erreur 403 du serveur est affichee telle quelle", async ({ page }) => {
  await simulerAdmin(page);
  await page.route("**/admin/**", (route) => json(route, { detail: "Activez la double authentification pour administrer" }, 403));
  await preparerCompte(page, "adm403", { ruches: [] });
  await ouvrirProfil(page);
  await page.getByRole("button", { name: "Administration" }).click();
  await expect(page.getByText("Activez la double authentification pour administrer")).toBeVisible();
  await expect(page.locator("#m-profil")).toBeVisible();
});
