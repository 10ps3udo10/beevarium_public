// Correction d'une visite dans l'interface mobile : acces, enregistrement, conflit, hors ligne.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

const VISITE = { note_ruche: 2, etat_couvain: "faible", reserves_nourriture: "correct", reine_vue: true, presence_ponte: false,
  nombre_cadres_couvain: 4, nombre_cadres_total: 9, note_texte: "Ruche calme", statut_validation: "valide" };

async function ouvrirVisites(page, identifiant) {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: /Les Acacias/ }).tap();
  await page.getByRole("button", { name: new RegExp(`^${identifiant}( ·|$)`) }).tap();
  await expect(page.getByRole("heading", { name: `Ruche ${identifiant}` })).toBeVisible();
  await page.getByRole("tab", { name: "Visites" }).tap();
}

async function ouvrirCorrection(page, identifiant) {
  await ouvrirVisites(page, identifiant);
  await page.locator(".m-visite-ligne").first().tap();
  await expect(page.getByRole("heading", { name: "Corriger la visite" })).toBeVisible();
}

test("corriger la note et le couvain garde les autres champs", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2ecv", { ruches: ["R1"] });
  const creee = await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE });
  await ouvrirCorrection(page, "R1");
  await expect(page.locator("#m-cv-note")).toHaveValue("2");
  await expect(page.locator("#m-cv-couvain")).toHaveValue("faible");
  await expect(page.locator("#m-cv-note-texte")).toHaveValue("Ruche calme");
  await page.fill("#m-cv-note", "4");
  await page.selectOption("#m-cv-couvain", "excellent");
  await page.getByRole("button", { name: "Enregistrer" }).tap();
  await expect(page.getByText("Visite modifiée.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ruche R1" })).toBeVisible();
  const apres = await api.get(`/visites/${creee.id}`);
  expect(apres).toMatchObject({ ...VISITE, note_ruche: 4, etat_couvain: "excellent" });
  expect(apres.mouvements_cadres).toEqual(creee.mouvements_cadres);
  expect(apres.mouvements_hausses).toEqual(creee.mouvements_hausses);
  expect(erreurs).toEqual([]);
});

test("corriger une visite garde le materiel jamais renseigne a non renseigne", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2ecvn", { ruches: ["R1"] });
  const creee = await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE, toit_present: true });
  await ouvrirCorrection(page, "R1");
  await page.getByLabel("Toit").uncheck();
  await page.getByRole("button", { name: "Enregistrer" }).tap();
  await expect(page.getByText("Visite modifiée.")).toBeVisible();
  const apres = await api.get(`/visites/${creee.id}`);
  expect(apres.toit_present).toBe(false);
  for (const cle of ["corps_present", "hausse_presente", "partition_presente", "grille_a_reine_presente", "nourrisseur_present", "plancher_present"]) {
    expect(apres[cle], cle).toBe(creee[cle]);
  }
  expect(erreurs).toEqual([]);
});

test("corriger le materiel observe : la case decochee est enregistrée", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2ecvm", { ruches: ["R1"] });
  const creee = await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE, corps_present: true, hausse_presente: true, partition_presente: false, grille_a_reine_presente: true,
    nourrisseur_present: false, toit_present: true, plancher_present: true });
  await ouvrirCorrection(page, "R1");
  await expect(page.getByLabel("Toit")).toBeChecked();
  await page.getByLabel("Toit").uncheck();
  await page.getByRole("button", { name: "Enregistrer" }).tap();
  await expect(page.getByText("Visite modifiée.")).toBeVisible();
  const apres = await api.get(`/visites/${creee.id}`);
  expect(apres.toit_present).toBe(false);
  const { toit_present: _a, ...autresAvant } = creee;
  const { toit_present: _b, ...autresApres } = apres;
  for (const cle of ["corps_present", "hausse_presente", "partition_presente", "grille_a_reine_presente", "nourrisseur_present", "plancher_present"]) {
    expect(autresApres[cle]).toBe(autresAvant[cle]);
  }
  expect(erreurs).toEqual([]);
});

test("acces depuis Visite enregistrée", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "e2ecve", { ruches: ["R1"] });
  await ouvrirVisites(page, "R1");
  await page.getByRole("button", { name: "Visiter la ruche R1" }).tap();
  await page.getByRole("group", { name: "Reine vue" }).getByRole("button", { name: "Oui" }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R1 enregistrée" })).toBeVisible();
  await expect(page.getByText(/version compl[eè]te/)).toHaveCount(0);
  await page.getByRole("button", { name: "Corriger cette visite" }).tap();
  await expect(page.getByRole("heading", { name: "Corriger la visite" })).toBeVisible();
  await expect(page.locator("#m-cv-reine")).toHaveValue("true");
  expect(erreurs).toEqual([]);
});

test("visite modifiee entre-temps : message de conflit, rien d'ecrase", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2ecvc", { ruches: ["R1"] });
  const creee = await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE });
  await ouvrirCorrection(page, "R1");
  await api.put(`/visites/${creee.id}`, { ruche_id: ruches[0].id, ...VISITE, note_ruche: 5 });
  await page.fill("#m-cv-note", "1");
  await page.getByRole("button", { name: "Enregistrer" }).tap();
  await expect(page.locator(".m-hint[role=alert]")).toContainText("La visite a été modifiée entre-temps. Rechargez-la avant de la corriger.");
  expect((await api.get(`/visites/${creee.id}`)).note_ruche).toBe(5);
  expect(erreurs.filter((e) => !/409/.test(e))).toEqual([]);
});

test("hors ligne : correction refusee avec un message", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2ecvo", { ruches: ["R1"] });
  const creee = await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE });
  await ouvrirCorrection(page, "R1");
  await page.context().setOffline(true);
  await page.fill("#m-cv-note", "5");
  await page.getByRole("button", { name: "Enregistrer" }).tap();
  await expect(page.locator(".m-hint[role=alert]")).toContainText("Correction impossible hors réseau. Réessayez avec du réseau.");
  await page.context().setOffline(false);
  expect((await api.get(`/visites/${creee.id}`)).note_ruche).toBe(2);
  expect(erreurs.filter((e) => !/Failed to load resource|net::/.test(e))).toEqual([]);
});
