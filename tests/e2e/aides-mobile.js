// Aides partagees des tests de l'interface mobile : compte, connexion, donnees creees par l'API.
const { expect } = require("@playwright/test");

const BASE_URL = process.env.BEEVARIUM_APP_URL || "http://127.0.0.1:18001";
const MOT_DE_PASSE = "motdepasse123";
const VUE_MOBILE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

function emailUnique(prefixe) {
  return `${prefixe}${Date.now()}${Math.floor(Math.random() * 1000)}@example.com`;
}

function collecterErreurs(page) {
  const erreurs = [];
  page.on("pageerror", (erreur) => erreurs.push(erreur.message));
  // Le navigateur journalise lui-meme les 401/403 attendus (pas de session) : seules les autres erreurs comptent.
  page.on("console", (message) => {
    if (message.type() === "error" && !/Failed to load resource.*status of 40[13]/.test(message.text())) erreurs.push(message.text());
  });
  return erreurs;
}

async function creerCompte(page, email) {
  const reponse = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  expect(reponse.status()).toBe(201);
  await page.context().clearCookies();
}

async function seConnecter(page, email) {
  await page.goto(`${BASE_URL}/app/`);
  await page.fill("#m-email", email);
  await page.fill("#m-mdp", MOT_DE_PASSE);
  await page.click("#m-se-connecter");
}

async function verifierOnglets(page) {
  // Par identifiant d'onglet : independant de la langue de l'interface.
  for (const nom of ["accueil", "ruchers", "journal", "atelier"]) {
    await expect(page.locator(`#m-onglets [data-onglet="${nom}"]`)).toBeVisible();
  }
  await expect(page.locator("#m-visiter")).toBeVisible();
}

// Client API authentifie par jeton (sans cookie) pour preparer les donnees d'un test.
async function clientApi(page, email) {
  const connexion = await page.request.post(`${BASE_URL}/auth/login`, { data: { email, password: MOT_DE_PASSE } });
  expect(connexion.ok()).toBeTruthy();
  const { access_token: jeton } = await connexion.json();
  await page.context().clearCookies();
  const appel = async (methode, chemin, data) => {
    const reponse = await page.request.fetch(`${BASE_URL}${chemin}`, {
      method: methode, data, headers: { Authorization: `Bearer ${jeton}` },
    });
    expect(reponse.ok(), `${methode} ${chemin} -> ${reponse.status()}`).toBeTruthy();
    return reponse.status() === 204 ? null : reponse.json();
  };
  return {
    get: (chemin) => appel("GET", chemin),
    post: (chemin, data) => appel("POST", chemin, data),
    put: (chemin, data) => appel("PUT", chemin, data),
    del: (chemin) => appel("DELETE", chemin),
  };
}

async function creerRucher(api, nom, terrain = "plaine") {
  return api.post("/ruchers", { nom, type_terrain: terrain, statut_activite: "actif", statut_peuplement: "peuple" });
}

async function creerRuche(api, rucherId, identifiant, extra = {}) {
  const statuts = await api.get("/references/statut-ruche");
  const active = statuts.find((s) => s.libelle.toLowerCase() === "active") || statuts[0];
  return api.post("/ruches", {
    identifiant_personnalise: identifiant, rucher_id: rucherId, is_at_atelier: false, ref_statut_ruche_id: active.id,
    has_corps: true, has_toit: true, has_plancher: true, ...extra,
  });
}

// Compte neuf + rucher + ruches, puis connexion dans l'interface mobile.
// Retourne { email, api, rucher, ruches }.
async function preparerCompte(page, prefixe, { rucher = "Les Acacias", ruches = ["R1", "R2"] } = {}) {
  const email = emailUnique(prefixe);
  await creerCompte(page, email);
  const api = await clientApi(page, email);
  const r = await creerRucher(api, rucher);
  const creees = [];
  for (const identifiant of ruches) creees.push(await creerRuche(api, r.id, identifiant));
  await seConnecter(page, email);
  await verifierOnglets(page);
  return { email, api, rucher: r, ruches: creees };
}

module.exports = {
  BASE_URL, MOT_DE_PASSE, VUE_MOBILE, emailUnique, collecterErreurs, creerCompte, seConnecter, verifierOnglets,
  clientApi, creerRucher, creerRuche, preparerCompte,
};
