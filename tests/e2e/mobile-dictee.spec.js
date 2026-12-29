// Dictee native (plugin Capacitor `Dictee` simule) : bouton reserve a l'app native Premium, formulaire rempli
// a la voix sans enregistrement automatique, texte ajoute a la note, erreurs lisibles.
const { test, expect } = require("@playwright/test");
const { BASE_URL, MOT_DE_PASSE, VUE_MOBILE, clientApi, collecterErreurs, creerRucher, creerRuche, emailUnique, preparerCompte, seConnecter, verifierOnglets } = require("./aides-mobile");

test.use(VUE_MOBILE);

// `dictee` : comportement du faux plugin ; null = pas de Capacitor (web).
async function simulerDictee(page, dictee) {
  if (!dictee) return;
  await page.addInitScript((cfg) => {
    const prefs = {};
    const ecouteurs = {};
    window.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => "android",
      Plugins: {
        Preferences: { get: async ({ key }) => ({ value: prefs[key] || null }), set: async ({ key, value }) => { prefs[key] = value; }, remove: async ({ key }) => { delete prefs[key]; } },
        App: { addListener: () => {}, exitApp: () => {} },
        Dictee: {
          disponible: async () => ({ disponible: true }),
          addListener: async (nom, fn) => { ecouteurs[nom] = fn; return { remove: () => { delete ecouteurs[nom]; } }; },
          demarrer: async (options) => {
            window.__demarrer = options;
            if (cfg.refus) throw Object.assign(new Error("Permission micro refusee"), { code: "PERMISSION_REFUSEE" });
            window.__emettre = (nom, e) => ecouteurs[nom]?.(e);
            if (!cfg.muet) setTimeout(() => ecouteurs.partiel?.({ texte: "cellules royales" }), 50);
          },
          // Delai : la transcription finale n'est pas immediate sur le telephone.
          arreter: async () => { await new Promise((r) => setTimeout(r, 500)); return { texte: cfg.texte }; },
        },
      },
    };
  }, dictee);
  await page.route("**/app/config.json", (route) => route.fulfill({ json: { defaultProfile: "local", profiles: { local: { apiBaseUrl: BASE_URL } } } }));
}

const ouvrirNote = async (page, rucheId) => {
  await page.evaluate(async (id) => (await import("/app/js/mobile/routeur.js")).pousser("visite", { rucheId: id }), rucheId);
  await expect(page.locator(".m-visite")).toBeVisible();
  await page.locator("#m-visite-note-texte").scrollIntoViewIfNeeded();
};

async function compteGratuit(page) {
  const email = emailUnique("e2edicgr");
  const r = await page.request.post(`${BASE_URL}/auth/register`, { data: { email, prenom: "Free", password: MOT_DE_PASSE, is_premium: false } });
  expect(r.status()).toBe(201);
  await page.context().clearCookies();
  const api = await clientApi(page, email);
  const ruche = await creerRuche(api, (await creerRucher(api, "Gratuit")).id, "G1");
  await seConnecter(page, email);
  await verifierOnglets(page);
  return { ruche };
}

test("web : pas de bouton Dicter la visite", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerDictee(page, null);
  const { ruches } = await preparerCompte(page, "e2edicweb", { ruches: ["R1"] });
  await ouvrirNote(page, ruches[0].id);
  await page.waitForTimeout(300);
  await expect(page.locator(".m-dictee-dicter")).toBeHidden();
  expect(erreurs).toEqual([]);
});

test("natif mais compte non Premium : pas de bouton Dicter la visite", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerDictee(page, { texte: "x" });
  const { ruche } = await compteGratuit(page);
  await ouvrirNote(page, ruche.id);
  await page.waitForTimeout(300);
  await expect(page.locator(".m-dictee-dicter")).toBeHidden();
  expect(erreurs).toEqual([]);
});

test("natif Premium : la dictee s'ajoute a la note sans l'ecraser", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerDictee(page, { texte: "cellules royales vues" });
  const { ruches } = await preparerCompte(page, "e2edicok", { ruches: ["R1"] });
  await ouvrirNote(page, ruches[0].id);
  await page.locator("#m-visite-note-texte").fill("Ruche calme.");
  await page.getByRole("button", { name: "Dicter la visite" }).tap();
  await expect(page.locator(".m-dictee-etat")).toContainText("Écoute... cellules royales");
  const { lexique } = await page.evaluate(() => window.__demarrer);
  expect(lexique).toEqual(expect.arrayContaining(["couvain", "Les Acacias"]));
  await page.getByRole("button", { name: "Arrêter" }).tap();
  await expect(page.locator(".m-dictee-etat")).toHaveText("Transcription...");
  await expect(page.getByRole("button", { name: "Arrêter" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Dicter la visite" })).toBeHidden();
  await expect(page.locator("#m-visite-note-texte")).toHaveValue("Ruche calme. cellules royales vues");
  await expect(page.locator(".m-dictee-etat")).toHaveText("");
  await expect(page.getByRole("button", { name: "Dicter la visite" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("natif Premium : micro sans son signale, puis retour du son", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerDictee(page, { texte: "", muet: true });
  const { ruches } = await preparerCompte(page, "e2edicmu", { ruches: ["R1"] });
  await ouvrirNote(page, ruches[0].id);
  const etat = page.locator(".m-dictee-etat");
  const message = "Aucun son capté, vérifiez le micro.";
  await page.getByRole("button", { name: "Dicter la visite" }).tap();
  await expect(page.getByRole("button", { name: "Arrêter" })).toBeVisible();
  await expect(etat).toHaveText("Écoute...");
  await page.evaluate(() => window.__emettre("silence", { muet: true }));
  await expect(etat).toHaveText(message);
  await page.evaluate(() => { window.__emettre("silence", { muet: false }); window.__emettre("partiel", { texte: "ponte" }); });
  await expect(etat).toHaveText("Écoute... ponte");
  // Arret sans texte alors que le micro est muet : le message reste affiche.
  await page.evaluate(() => window.__emettre("silence", { muet: true }));
  await page.getByRole("button", { name: "Arrêter" }).tap();
  await expect(page.getByRole("button", { name: "Dicter la visite" })).toBeVisible();
  await expect(etat).toHaveText(message);
  await expect(page.locator("#m-visite-note-texte")).toHaveValue("");
  expect(erreurs).toEqual([]);
});

test("natif Premium : permission refusee, message lisible", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerDictee(page, { refus: true });
  const { ruches } = await preparerCompte(page, "e2edicko", { ruches: ["R1"] });
  await ouvrirNote(page, ruches[0].id);
  await page.getByRole("button", { name: "Dicter la visite" }).tap();
  await expect(page.locator(".m-dictee-etat")).toHaveText("Autorisez le micro dans les réglages du téléphone pour dicter.");
  await expect(page.getByRole("button", { name: "Dicter la visite" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

const presse = (page, groupe, bouton) => expect(page.getByRole("group", { name: groupe, exact: true }).getByRole("button", { name: bouton, exact: true })).toHaveAttribute("aria-pressed", "true");
const dicter = async (page) => {
  await page.getByRole("button", { name: "Dicter la visite" }).tap();
  await page.getByRole("button", { name: "Arrêter" }).tap();
  await expect(page.locator(".m-dictee-bilan")).toBeVisible();
};

test("visite complete a la voix : formulaire rempli, valeurs reprises corrigees, enregistree seulement au bouton", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const texte = "Ruche 1, pas de reine vue, pas d'œufs, quelques cellules royales sur le cadre 4. Je laisse une cellule et je détruis les autres. "
    + "5 cadres de couvain sur 9, couvain faible. J'ajoute deux cadres de cire gaufrée, je pose une hausse. Tag à surveiller. Note 3 sur 5, colonie calme.";
  await simulerDictee(page, { texte });
  const { api, ruches } = await preparerCompte(page, "e2edicvi", { ruches: ["R1"] });
  // Visite precedente : la reine etait vue, valeur reprise que la voix doit remplacer.
  await api.post("/visites", { ruche_id: ruches[0].id, reine_vue: true, presence_ponte: true, etat_couvain: "normal", reserves_nourriture: "correct", nombre_cadres_couvain: 7, nombre_cadres_total: 10 });
  await page.reload();
  await verifierOnglets(page);
  await page.evaluate(async (id) => (await import("/app/js/mobile/routeur.js")).pousser("visite", { rucheId: id }), ruches[0].id);
  await presse(page, "Reine vue", "Oui");
  await page.getByRole("button", { name: "Dicter la visite" }).tap();
  await expect(page.getByRole("button", { name: "Arrêter" })).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.locator("#m-notices")).toContainText("Arrêtez la dictée avant d'enregistrer.");
  await page.getByRole("button", { name: "Arrêter" }).tap();
  const bilan = page.locator(".m-dictee-bilan");
  await expect(bilan).toContainText("Reine vue : non");
  await expect(bilan).toContainText("Pas entendu, repris de la visite précédente : Réserves.");
  await expect(bilan.locator(".m-dictee-alerte")).toHaveCount(0);
  await presse(page, "Reine vue", "Non");
  await presse(page, "Ponte", "Non");
  await presse(page, "Action sur les cellules", "Destruction partielle");
  await bilan.getByRole("button", { name: "douce" }).tap();
  expect(await api.get(`/visites?ruche_id=${ruches[0].id}`)).toHaveLength(1);
  const envoi = page.waitForRequest((q) => q.method() === "POST" && new URL(q.url()).pathname === "/visites");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  const corps = (await envoi).postDataJSON();
  expect(corps).toMatchObject({ reine_vue: false, presence_ponte: false, etat_couvain: "faible", reserves_nourriture: "correct", nombre_cadres_couvain: 5, nombre_cadres_total: 9,
    cellules_royales: true, action_cellules_royales: "destruction_partielle", note_ruche: 3, hausse_presente: true, note_texte: texte });
  expect(corps.mouvements_cadres).toMatchObject([{ quantite: 2 }]);
  expect(corps.mouvements_hausses).toMatchObject([{ quantite_delta: 1 }]);
  expect([...corps.tags_ajoutes].sort()).toEqual(["a surveiller", "douce"]);
  await expect(page.locator(".m-fait")).toBeVisible();
  expect(await api.get(`/visites?ruche_id=${ruches[0].id}`)).toHaveLength(2);
  expect(erreurs).toEqual([]);
});

test("visite a la voix : autre ruche signalee, plusieurs ruches jamais melangees", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await simulerDictee(page, { texte: "Ruche 12, reine vue, note 4 sur 5." });
  const { ruches } = await preparerCompte(page, "e2edicau", { ruches: ["R1"] });
  await ouvrirNote(page, ruches[0].id);
  await dicter(page);
  await expect(page.locator(".m-dictee-alerte")).toHaveText("Vous avez dicté la ruche 12, mais la visite ouverte est celle de R1.");
  await page.evaluate(() => { window.Capacitor.Plugins.Dictee.arreter = async () => ({ texte: "R4, pas de reine vue, note 1. R9, note 2." }); });
  await dicter(page);
  await expect(page.locator(".m-dictee-alerte")).toContainText("Plusieurs ruches dictées");
  await presse(page, "Note de la ruche", "4");
  await expect(page.locator("#m-visite-note-texte")).toHaveValue(/note 4 sur 5\. R4, pas de reine vue/);
  expect(erreurs).toEqual([]);
});

test("quitter la visite pendant la dictee arrete le micro", async ({ page }) => {
  await simulerDictee(page, { texte: "x" });
  const { ruches } = await preparerCompte(page, "e2edicqu", { ruches: ["R1"] });
  await ouvrirNote(page, ruches[0].id);
  await page.evaluate(() => { const d = window.Capacitor.Plugins.Dictee; const f = d.arreter; d.arreter = () => { window.__arrete = true; return f(); }; });
  await page.getByRole("button", { name: "Dicter la visite" }).tap();
  await expect(page.getByRole("button", { name: "Arrêter" })).toBeVisible();
  await page.evaluate(async () => (await import("/app/js/mobile/routeur.js")).retour());
  await expect.poll(() => page.evaluate(() => window.__arrete === true)).toBe(true);
});

test("dictee interrompue (appel, veille) : le texte deja reconnu est garde", async ({ page }) => {
  await simulerDictee(page, { texte: "x", muet: true });
  const { ruches } = await preparerCompte(page, "e2edicin", { ruches: ["R1"] });
  await ouvrirNote(page, ruches[0].id);
  await page.getByRole("button", { name: "Dicter la visite" }).tap();
  await expect(page.getByRole("button", { name: "Arrêter" })).toBeVisible();
  await page.evaluate(() => { window.__emettre("partiel", { texte: "Reine vue, note 4" }); window.__emettre("erreur", { code: "INTERROMPU" }); });
  await expect(page.locator(".m-dictee-bilan")).toContainText("Note de la ruche : 4");
  await expect(page.locator("#m-visite-note-texte")).toHaveValue("Reine vue, note 4");
  await expect(page.getByRole("button", { name: "Dicter la visite" })).toBeVisible();
});
