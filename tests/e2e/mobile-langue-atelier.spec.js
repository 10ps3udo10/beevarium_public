// Traduction anglaise : Atelier, lots de miel, traitements, ecran de recolte, terme britannique.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

// Textes francais qui ne doivent plus apparaitre dans ces ecrans en anglais.
const FRANCAIS = [
  "Ajouter du materiel", "Aucun materiel", "Ruches a l'atelier", "Quantite a ajouter", "Lots de miel", "Nouveau lot",
  "Type de miel", "Date d'extraction", "Type de traitement", "Ruches concernees", "Tout decocher", "Substance active",
  "Numero de lot", "Enregistrer le traitement", "Aucun traitement", "Non renseigne", "en stock",
];

async function aucunFrancais(page) {
  const texte = await page.locator("#m-contenu, main, body").first().innerText();
  for (const mot of FRANCAIS) expect(texte, mot).not.toContain(mot);
}

const onglet = (page, nom) => page.locator(`#m-onglets [data-onglet="${nom}"]`).tap();

async function preparer(page, prefixe) {
  const { api, ruches } = await preparerCompte(page, prefixe, { ruches: ["R1"] });
  const types = await api.get("/references/type-materiel");
  const corps = types.find((x) => x.libelle === "Corps");
  await api.post("/materiel-atelier", { ref_type_materiel_id: corps.id, modele: null, format_materiel: "dadant", quantite_atelier: 3, quantite_en_service: 0 });
  await api.post("/lots-miel", { date_extraction: "2026-07-20", type_miel: "Acacia", poids_kg: 12.5 });
  const interventions = await api.get("/references/type-intervention");
  const varroa = interventions.find((x) => x.libelle === "Traitement varroa");
  await api.post("/traitements", { ruche_ids: [ruches[0].id], type_intervention_id: varroa.id, produit: "Apivar", lot: "L42", date_debut: "2026-08-20" });
  await page.reload();
}

test.describe("en-US", () => {
  test.use({ locale: "en-US" });

  test("Atelier, lot de miel, traitement et recolte en anglais", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparer(page, "la-us");
    await onglet(page, "atelier");
    await expect(page.getByRole("heading", { name: "Workshop", exact: true })).toBeVisible();
    await expect(page.locator("strong", { hasText: "Hive body" }).first()).toBeVisible();
    await expect(page.getByText("in stock").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hives in the workshop" })).toBeVisible();
    await expect(page.getByText("No hives in the workshop.")).toBeVisible();
    await aucunFrancais(page);
    await page.getByRole("button", { name: "Adjust" }).first().tap();
    await expect(page.getByText("Quantity in stock at the workshop.")).toBeVisible();
    await expect(page.getByText(/In use: \d+ \(calculated from the hives\)\./)).toBeVisible();
    await page.goBack();
    await page.getByRole("button", { name: "Add equipment" }).tap();
    await expect(page.getByText("Quantity to add")).toBeVisible();
    await expect(page.getByText("If this type and format already exist, the quantity is added to the stock.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add", exact: true })).toBeVisible();
    await aucunFrancais(page);
    await page.goBack();
    await page.getByRole("button", { name: "Add a hive to the workshop" }).tap();
    await expect(page.getByText("Frames", { exact: true })).toBeVisible();
    await expect(page.getByText("Parts", { exact: true })).toBeVisible();
    await expect(page.locator("label", { hasText: "Hive body" })).toBeVisible();
    await expect(page.getByText("Follower board")).toBeVisible();
    await aucunFrancais(page);
    await page.goBack();

    await onglet(page, "journal");
    await page.getByRole("button", { name: /Honey batches|Lots de miel/ }).tap();
    await expect(page.getByRole("heading", { name: "Honey batches" })).toBeVisible();
    await expect(page.getByText("Batch", { exact: true })).toBeVisible();
    await expect(page.getByText("Acacia · 12.5 kg · 0 harvests")).toBeVisible();
    await aucunFrancais(page);
    await page.getByRole("button", { name: "+ New batch" }).tap();
    await expect(page.getByText("Extraction date")).toBeVisible();
    await expect(page.getByText("Honey type")).toBeVisible();
    await expect(page.getByText("Leave empty for automatic numbering (2026-01, 2026-02...)")).toBeVisible();
    await aucunFrancais(page);
    await page.goBack();
    await page.getByRole("button", { name: /Acacia/ }).tap();
    await expect(page.getByRole("heading", { name: "Edit batch" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete batch" })).toBeVisible();
    await aucunFrancais(page);
    await page.goBack();
    await page.goBack();

    await onglet(page, "ruchers");
    await page.getByRole("button", { name: /Les Acacias/ }).tap();
    await page.locator("#m-historique-traitements").tap();
    await expect(page.getByText("Apivar")).toBeVisible();
    await expect(page.getByText("Batch L42 · Les Acacias · 1 hive")).toBeVisible();
    await page.goBack();
    await page.locator("#m-traiter-rucher").tap();
    await expect(page.getByText("Treatment type")).toBeVisible();
    await expect(page.locator("#m-tr-type")).toContainText("Varroa treatment");
    await expect(page.getByText("Hives treated")).toBeVisible();
    await expect(page.getByRole("button", { name: "Uncheck all" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save treatment" })).toBeVisible();
    await aucunFrancais(page);
    await page.getByRole("button", { name: "Save treatment" }).tap();
    await expect(page.getByText("Couldn't save: the product is required.")).toBeVisible();
    await page.goBack();
    await page.goBack();

    // Ecran de recolte (journal.js, autre groupe) : ouverture sans erreur.
    await onglet(page, "journal");
    await page.getByRole("button", { name: /^\+ (Harvest|Récolte)/ }).tap();
    await expect(page.locator("#m-recolte-rucher")).toBeVisible();
    expect(erreurs).toEqual([]);
  });
});

test.describe("en-GB", () => {
  test.use({ locale: "en-GB" });

  test("termes britanniques dans l'Atelier", async ({ page }) => {
    const erreurs = collecterErreurs(page);
    await preparer(page, "la-gb");
    await onglet(page, "atelier");
    await expect(page.locator("strong", { hasText: "Brood box" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Add a hive to the workshop" }).tap();
    await expect(page.locator("label", { hasText: "Brood box" })).toBeVisible();
    await expect(page.getByText("Dummy board")).toBeVisible();
    expect(erreurs).toEqual([]);
  });
});
