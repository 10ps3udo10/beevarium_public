// Noyau sans DOM : charge sans le client web, meme payload de visite, URL d'API.
const { test, expect } = require("@playwright/test");

const BASE_URL = process.env.BEEVARIUM_APP_URL || "http://127.0.0.1:18001";

test("le noyau se charge sans le client web", async ({ page }) => {
  const charges = [];
  page.on("request", (r) => charges.push(new URL(r.url()).pathname));
  await page.goto(`${BASE_URL}/app/legal.html`);
  await page.evaluate(async () => {
    await import("/app/js/noyau/http.js"); await import("/app/js/noyau/file-visites.js");
    await import("/app/js/noyau/session.js"); await import("/app/js/noyau/visite.js");
  });
  expect(charges.filter((p) => /\/js\/(dom|utils|auth|api|offline|visites)\.js$/.test(p))).toEqual([]);
  expect(charges.filter((p) => /\/js\/noyau\//.test(p)).length).toBe(5); // http, file-visites, session, visite + i18n (messages de la file)
});

test("construireVisite reproduit le payload web", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/legal.html`);
  const body = await page.evaluate(async () => {
    const { construireVisite } = await import("/app/js/noyau/visite.js");
    return construireVisite({ rucheId: 7, reineVue: true, ponte: false, couvain: "normal", reserves: "critique",
      cadresCouvain: 6, cadresTotal: 10, note: null, corps: true, hausse: true, partition: false, grille: false,
      nourrisseur: true, toit: true, plancher: true, mouvementCadres: null, hausseQuantite: 2, tags: ["a nourrir"],
      typeRucheId: null, transvasement: null, noteTexte: "  Essaim calme  ", date: new Date("2026-11-26T09:00:00Z") });
  });
  expect(body).toMatchObject({ ruche_id: 7, reine_vue: true, presence_ponte: false, etat_couvain: "normal",
    reserves_nourriture: "critique", nombre_cadres_couvain: 6, nombre_cadres_total: 10, source_saisie: "manuelle",
    statut_validation: "valide", visite_rucher_id: null, mouvements_cadres: [], tags_ajoutes: ["a nourrir"],
    mouvements_hausses: [{ quantite_delta: 2, note: "Hausses notees en visite" }], date_visite: "2026-11-26T09:00:00.000Z",
    note_texte: "Essaim calme" });
  expect(body).not.toHaveProperty("ref_type_ruche_id");
  expect(body).not.toHaveProperty("transvasement");
});

test("resoudreApiBaseUrl : natif, hors localhost, localhost avec surcharge", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/legal.html`);
  const r = await page.evaluate(async () => {
    const { resoudreApiBaseUrl } = await import("/app/js/noyau/http.js");
    const config = { defaultProfile: "prod", profiles: { prod: { apiBaseUrl: "https://api.exemple.fr/" }, local: { apiBaseUrl: "same-origin" } } };
    const origin = "https://o.test";
    return [
      resoudreApiBaseUrl({ config, profil: "local", override: "", natif: true, origin, hote: "localhost" }),
      resoudreApiBaseUrl({ config, profil: "local", override: "", natif: false, origin, hote: "beta.beevarium.fr" }),
      resoudreApiBaseUrl({ config, profil: "local", override: "http://x:1/", natif: false, origin, hote: "localhost" }),
      resoudreApiBaseUrl({ config: { profiles: {} }, profil: "local", override: "", natif: false, origin, hote: "localhost" }),
    ];
  });
  expect(r).toEqual(["https://api.exemple.fr", "https://o.test", "http://x:1", "https://o.test"]);
});

test("champsInvalides nomme les champs refuses par la validation (422)", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/legal.html`);
  const r = await page.evaluate(async () => {
    const { champsInvalides } = await import("/app/js/noyau/http.js");
    return [
      champsInvalides([{ loc: ["body", "nombre_cadres_couvain"] }, { loc: ["body", "tags", 0, "nom"] }, { loc: ["body", "nombre_cadres_couvain"] }]),
      champsInvalides([{ loc: ["body"] }]),
      champsInvalides(undefined),
    ];
  });
  expect(r).toEqual(["nombre cadres couvain, nom", "", ""]);
});

test("estVisiteVide ignore les metadonnees et le materiel", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/legal.html`);
  const r = await page.evaluate(async () => {
    const { construireVisite, estVisiteVide } = await import("/app/js/noyau/visite.js");
    const base = { rucheId: 7, reineVue: null, ponte: null, couvain: "", reserves: "", cadresCouvain: null, cadresTotal: null,
      note: null, corps: true, hausse: false, partition: false, grille: false, nourrisseur: false, toit: true, plancher: true,
      mouvementCadres: null, hausseQuantite: null, tags: [], typeRucheId: null, transvasement: null, date: new Date() };
    const vide = (extra) => estVisiteVide(construireVisite({ ...base, ...extra }));
    return [vide({}), vide({ couvain: "normal" }), vide({ cadresCouvain: 0 }), vide({ tags: ["a nourrir"] }),
      vide({ mouvementCadres: { actionId: "a", quantite: 1, anneeCire: 2026 } }), vide({ typeRucheId: "t" }),
      vide({ hausse: true, hausseQuantite: 2 }), vide({ noteTexte: "  \n " }), vide({ noteTexte: "Abeilles calmes" }),
      construireVisite({ ...base, noteTexte: " " }).note_texte, construireVisite(base).note_texte];
  });
  expect(r).toEqual([true, false, false, false, false, false, false, true, false, null, null]);
});
