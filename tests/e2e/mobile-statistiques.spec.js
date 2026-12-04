// Ecran Statistiques de l'interface mobile : acces depuis l'Accueil, periode, sections, compte vide.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

const VISITE = { source_saisie: "manuelle", note_ruche: 4, etat_couvain: "normal", reserves_nourriture: "correct", reine_vue: true, presence_ponte: true,
  nombre_cadres_couvain: 5, nombre_cadres_total: 9, statut_validation: "valide" };

async function sansDebordement(page) {
  const largeur = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vue: window.innerWidth }));
  expect(largeur.doc).toBeLessThanOrEqual(largeur.vue);
}

test("ouverture par le bouton et par un indicateur, valeurs, periode, derniere visite", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "mstat", { ruches: ["R1", "R2"] });
  await api.post("/visites", { ruche_id: ruches[0].id, ...VISITE });
  await api.post("/recoltes", { ruche_id: ruches[0].id, visite_ruche_id: null, poids_miel_kg: 12.5 });
  await page.reload();

  await page.getByRole("button", { name: "Voir les statistiques" }).tap();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Statistiques");
  await expect(page.locator("#m-stat-miel")).toHaveText("12.5 kg");
  await expect(page.locator("#m-stat-visites")).toHaveText("1");
  await expect(page.locator("#m-stat-recoltes")).toHaveText("1");
  await expect(page.getByRole("heading", { name: "Synthese de la periode" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tendances" })).toBeVisible();
  await expect(page.locator(".m-stat-mois")).toHaveAttribute("aria-label", /Visites par mois/);
  await sansDebordement(page);

  // Ruche sans recolte listee a 0 kg.
  const ligneR2 = page.locator(".m-stat-ligne", { hasText: "R2" });
  await expect(ligneR2.locator(".m-stat-valeur")).toHaveText("0.0 kg");

  // Saison derniere : miel 0, dates affichees.
  await page.selectOption("#m-stat-periode", "derniere");
  const annee = new Date().getFullYear() - 1;
  await expect(page.locator("#m-stat-dates")).toHaveText(`Du 01/01/${annee} au 31/12/${annee}`);
  await expect(page.locator("#m-stat-miel")).toHaveText("0.0 kg");
  await expect(page.getByText("Aucune recolte sur la periode.")).toBeVisible();
  await page.selectOption("#m-stat-periode", "30");
  await expect(page.locator("#m-stat-miel")).toHaveText("12.5 kg");

  // Derniere visite cliquable vers la fiche.
  await page.locator(".m-ruche-ligne", { hasText: "R1" }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R1" })).toBeVisible();
  await page.goBack();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Statistiques");
  await page.goBack();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Aujourd'hui");

  // Les indicateurs de l'Accueil ouvrent desormais un panneau (retours 2026-11-30), plus l'ecran Statistiques.
  await page.locator(".m-kpi", { hasText: "Colonies" }).tap();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("compte sans donnees : textes vides, aucune erreur", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "mstatv", { ruches: [] });
  await page.getByRole("button", { name: "Voir les statistiques" }).tap();
  await expect(page.locator("#m-stat-miel")).toHaveText("0.0 kg");
  await expect(page.getByText("Aucune recolte sur la periode.")).toBeVisible();
  await expect(page.getByText("Aucune visite cette annee.")).toBeVisible();
  await expect(page.getByText("Aucune visite enregistree.")).toBeVisible();
  await sansDebordement(page);
  expect(erreurs).toEqual([]);
});
