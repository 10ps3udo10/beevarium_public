// Fiche ruche de l'interface mobile : modifier, demonter, retirer un tag.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

async function ouvrirFiche(page, identifiant) {
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: /Les Acacias/ }).tap();
  // Le nom accessible de la ligne inclut la pastille de la reine : cible l'identifiant affiche.
  await page.locator("button.m-ruche-ligne").filter({ has: page.locator("strong", { hasText: new RegExp(`^${identifiant}$`) }) }).tap();
  await expect(page.getByRole("heading", { name: `Ruche ${identifiant}` })).toBeVisible();
}

async function ouvrirModifier(page) {
  await page.getByRole("button", { name: "Plus d'actions" }).tap();
  await page.getByRole("button", { name: "Modifier la ruche" }).tap();
  await expect(page.getByRole("heading", { name: "Modifier la ruche" })).toBeVisible();
}

test("modifier la ruche garde la reine et le materiel", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2efrm", { ruches: ["R1"] });
  const id = ruches[0].id;
  await api.put(`/ruches/${id}`, {
    identifiant_personnalise: "R1", rucher_id: ruches[0].rucher_id, is_at_atelier: false, reine_annee_marquage: 2024, reine_race: "Buckfast",
    reine_provenance: "Elevage local", nombre_cadres: 9, has_corps: true, has_toit: true, has_plancher: true, has_hausse: true,
  });
  await ouvrirFiche(page, "R1");
  await ouvrirModifier(page);
  await expect(page.locator("#m-mod-race")).toHaveValue("Buckfast");
  await page.fill("#m-mod-identifiant", "R1bis");
  await page.selectOption("#m-mod-format", "langstroth");
  await page.getByRole("button", { name: "Enregistrer" }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R1bis" })).toBeVisible();
  const apres = await api.get(`/ruches/${id}`);
  expect(apres).toMatchObject({
    identifiant_personnalise: "R1bis", format_ruche: "langstroth", reine_annee_marquage: 2024, reine_race: "Buckfast",
    reine_provenance: "Elevage local", nombre_cadres: 9, has_hausse: true, has_corps: true, rucher_id: ruches[0].rucher_id,
  });
  expect(erreurs).toEqual([]);
});

test("identifiant deja utilise : message lisible, formulaire utilisable", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "e2efrd", { ruches: ["R1", "R2"] });
  await ouvrirFiche(page, "R1");
  await ouvrirModifier(page);
  await page.fill("#m-mod-identifiant", "R2");
  await page.getByRole("button", { name: "Enregistrer" }).tap();
  await expect(page.locator(".m-hint[role=alert]")).toContainText("Enregistrement impossible");
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeEnabled();
  await page.fill("#m-mod-identifiant", "R3");
  await page.getByRole("button", { name: "Enregistrer" }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R3" })).toBeVisible();
  // 409 attendu du serveur : le navigateur le journalise lui-meme.
  expect(erreurs.filter((e) => !/status of 409/.test(e))).toEqual([]);
});

test("demonter depuis la fiche : annuler puis confirmer", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2efdm", { ruches: ["R1", "R2"] });
  await ouvrirFiche(page, "R1");
  await page.getByRole("button", { name: "Plus d'actions" }).tap();
  await page.getByRole("button", { name: "Déplacer", exact: true }).tap();
  await page.selectOption("#m-deplacer-cible", "demonter");
  await page.getByRole("button", { name: "Déplacer", exact: true }).last().tap();
  await expect(page.getByRole("dialog", { name: "Démonter la ruche ?" })).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).tap();
  expect((await api.get("/ruches")).map((r) => r.identifiant_personnalise).sort()).toEqual(["R1", "R2"]);
  await page.getByRole("button", { name: "Déplacer", exact: true }).last().tap();
  await page.getByRole("button", { name: "Démonter", exact: true }).tap();
  await expect(page.locator("#m-notices")).toContainText("Ruche démontée, éléments remis en stock.");
  await expect(page.locator("button.m-ruche-ligne").filter({ has: page.locator("strong", { hasText: /^R1$/ }) })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "R2", exact: true })).toBeVisible();
  expect((await api.get("/ruches")).map((r) => r.id)).toEqual([ruches[1].id]);
  expect(erreurs).toEqual([]);
});

test("retirer un tag, et un tag derive n'est pas cliquable", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "e2eftg", { ruches: ["R1"] });
  await api.post(`/ruches/${ruches[0].id}/tags`, { libelle: "a nourrir" });
  await api.post("/visites", { ruche_id: ruches[0].id, note_ruche: 1 });
  await ouvrirFiche(page, "R1");
  const tags = page.locator(".m-fiche-tags");
  await expect(tags.getByRole("button", { name: "Retirer à nourrir" })).toBeVisible();
  await tags.getByRole("button", { name: "Retirer à nourrir" }).tap();
  await expect(page.getByRole("dialog", { name: "Retirer le tag à nourrir ?" })).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).tap();
  await expect(tags.getByRole("button", { name: "Retirer à nourrir" })).toBeVisible();
  await tags.getByRole("button", { name: "Retirer à nourrir" }).tap();
  await page.getByRole("button", { name: "Retirer", exact: true }).tap();
  await expect(page.locator("#m-notices")).toContainText("Tag retiré.");
  await expect(page.getByRole("button", { name: "Retirer à nourrir" })).toHaveCount(0);
  expect((await api.get(`/ruches/${ruches[0].id}`)).tags).toEqual([]);

  // Tag derive : la visite a note faible rend la ruche « a surveiller », affichee sans bouton.
  await expect(tags.locator("span.m-tag", { hasText: "à surveiller" })).toBeVisible();
  await expect(tags.getByRole("button", { name: /à surveiller/ })).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("plus aucun lien Version complete sur la fiche", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "e2efvc", { ruches: ["R1"] });
  await ouvrirFiche(page, "R1");
  await page.getByRole("button", { name: "Plus d'actions" }).tap();
  await expect(page.getByRole("button", { name: "Modifier la ruche" })).toBeVisible();
  await expect(page.getByText(/Version compl[eè]te/)).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("un tag systeme saisi avec ses accents reste le tag systeme, un tag personnel est garde tel quel", async ({ page }) => {
  const { api, ruches } = await preparerCompte(page, "e2etagaccent", { rucher: "Les Acacias", ruches: ["T1"] });
  const id = ruches[0].id;
  await ouvrirFiche(page, "T1");
  await page.getByRole("button", { name: "+ Tag" }).click();
  await page.locator(".m-tag-autre summary").click();
  await page.fill("#m-tag-saisie", "À nourrir, Forêt nord");
  await page.getByRole("dialog").getByRole("button", { name: /^Ajouter/ }).click();
  await expect(page.getByText("Tags ajoutés.")).toBeVisible();
  const libelles = (await api.get(`/ruches/${id}/tags`)).map((tag) => tag.libelle);
  expect(libelles).toContain("a nourrir");
  expect(libelles).toContain("Forêt nord");
  expect(libelles).not.toContain("À nourrir");
});
