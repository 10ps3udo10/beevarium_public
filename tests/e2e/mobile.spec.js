// Client mobile (/app/) : connexion, barre d'onglets, profil.
const { test, expect } = require("@playwright/test");

const BASE_URL = process.env.BEEVARIUM_APP_URL || "http://127.0.0.1:18001";
const MOT_DE_PASSE = "motdepasse123";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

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
  for (const nom of ["Accueil", "Ruchers", "Journal", "Atelier"]) {
    await expect(page.locator("#m-onglets").getByText(nom, { exact: true })).toBeVisible();
  }
  await expect(page.locator("#m-visiter")).toBeVisible();
}

// TOTP (RFC 6238, SHA-1, 6 chiffres) calcule cote test avec le seul module crypto de Node.
function codeTotp(secret, pas) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secret.toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const cle = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(pas));
  const hmac = require("crypto").createHmac("sha1", cle).update(message).digest();
  const decalage = hmac[hmac.length - 1] & 0x0f;
  return String(hmac.readUInt32BE(decalage) & 0x7fffffff).slice(-6).padStart(6, "0");
}

test("/app/ ouvre l'interface unique sur telephone @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await page.goto(`${BASE_URL}/app/`);
  await expect(page.locator("#m-connexion")).toBeVisible();
  await expect(page).toHaveURL(/\/app\/$/);
  expect(erreurs).toEqual([]);
});

test("/app/ ouvre la meme interface sur ordinateur", async ({ browser }) => {
  const contexte = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await contexte.newPage();
  const erreurs = collecterErreurs(page);
  await page.goto(`${BASE_URL}/app/`);
  await expect(page.locator("#m-connexion")).toBeVisible();
  await expect(page).toHaveURL(/\/app\/$/);
  expect(erreurs).toEqual([]);
  await contexte.close();
});

test("localStorage indisponible : pas de boucle", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await page.addInitScript(() => {
    const leve = () => { throw new DOMException("bloque", "SecurityError"); };
    Storage.prototype.getItem = leve;
    Storage.prototype.setItem = leve;
  });
  const navigations = [];
  page.on("framenavigated", (frame) => { if (frame === page.mainFrame()) navigations.push(frame.url()); });
  await page.goto(`${BASE_URL}/app/`);
  await expect(page.locator("#m-connexion")).toBeVisible();
  expect(navigations).toHaveLength(1);
  expect(erreurs).toEqual([]);
});

test("connexion : mot de passe oublie envoie la demande", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = `inconnu-${emailUnique("e2eoubli")}`;
  await page.goto(`${BASE_URL}/app/`);
  await page.fill("#m-email", email);
  await page.getByRole("button", { name: "Mot de passe oublié" }).click();
  await expect(page.locator("#m-oubli-email")).toHaveValue(email);
  await page.click("#m-oubli-envoyer");
  await expect(page.getByText("Si un compte existe pour cette adresse")).toBeVisible();
  await expect(page).toHaveURL(/\/app\/(#.*)?$/);
  expect(erreurs).toEqual([]);
});

test("connexion : mot de passe oublie refuse une adresse vide ou invalide", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await page.goto(`${BASE_URL}/app/`);
  await page.getByRole("button", { name: "Mot de passe oublié" }).click();
  await page.click("#m-oubli-envoyer");
  await expect(page.getByText("Indiquez votre adresse e-mail.")).toBeVisible();
  await page.fill("#m-oubli-email", "pas-un-email");
  await page.click("#m-oubli-envoyer");
  await expect(page.locator("#m-oubli-etat")).toHaveText("Adresse e-mail invalide.");
  expect(erreurs.filter((e) => !/status of 422/.test(e))).toEqual([]);
});

test("connexion puis barre d'onglets @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2em");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await expect(page.locator("#m-connexion")).toBeHidden();
  expect(erreurs).toEqual([]);
});

async function verifierDemarrageSansApi(page) {
  await expect(page.getByText("Connexion impossible pour le moment. Réessayez.")).toBeVisible({ timeout: 5000 });
  const reessayer = page.getByRole("button", { name: "Réessayer" });
  await expect(reessayer).toBeVisible();
  await page.unroute("**/auth/me");
  await reessayer.tap();
  await expect(page.locator("#m-connexion")).toBeVisible();
  await expect(page.getByText("Connexion impossible pour le moment. Réessayez.")).toBeHidden();
}

test("demarrage : API injoignable affiche le message et Reessayer", async ({ page }) => {
  await page.route("**/auth/me", (route) => route.abort("failed"));
  await page.goto(`${BASE_URL}/app/`);
  await verifierDemarrageSansApi(page);
});

test("demarrage : IndexedDB qui ne repond jamais n'empeche pas le message", async ({ page }) => {
  // WebKit (iOS) peut laisser indexedDB.open sans reponse : la lecture de copie ne doit pas bloquer.
  await page.addInitScript(() => {
    indexedDB.open = () => ({ result: null, error: null });
  });
  await page.route("**/auth/me", (route) => route.abort("failed"));
  await page.goto(`${BASE_URL}/app/`);
  await verifierDemarrageSansApi(page);
});

test("demarrage : Reessayer ne lie les onglets qu'une fois", async ({ page }) => {
  const email = emailUnique("e2emre");
  await creerCompte(page, email);
  await page.route("**/auth/me", (route) => route.abort("failed"));
  await page.goto(`${BASE_URL}/app/`);
  await expect(page.getByRole("button", { name: "Réessayer" })).toBeVisible({ timeout: 5000 });
  await page.unroute("**/auth/me");
  await page.getByRole("button", { name: "Réessayer" }).tap();
  await page.fill("#m-email", email);
  await page.fill("#m-mdp", MOT_DE_PASSE);
  await page.click("#m-se-connecter");
  await verifierOnglets(page);
  let appels = 0;
  await page.route((url) => url.pathname === "/ruchers", (route) => { appels += 1; return route.continue(); });
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await expect(page.locator("#m-ecran")).toContainText(/rucher/i);
  expect(appels).toBeLessThanOrEqual(1);
});

test("connexion avec MFA", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emmfa");
  await creerCompte(page, email);
  const connexion = await page.request.post(`${BASE_URL}/auth/login`, { data: { email, password: MOT_DE_PASSE } });
  expect(connexion.status()).toBe(200);
  const setup = await page.request.post(`${BASE_URL}/users/me/mfa/setup`, { data: { password: MOT_DE_PASSE } });
  const secret = (await setup.json()).secret;
  const pas = () => Math.floor(Date.now() / 30000);
  const activation = await page.request.post(`${BASE_URL}/users/me/mfa/enable`, { data: { code: codeTotp(secret, pas() - 1) } });
  expect(activation.ok()).toBeTruthy();
  await page.context().clearCookies();

  await seConnecter(page, email);
  await expect(page.locator("#m-code")).toBeVisible();
  await expect(page.locator("#m-onglets")).toBeHidden();
  await page.fill("#m-code", codeTotp(secret, pas()));
  await page.click("#m-valider-code");
  await verifierOnglets(page);
  expect(erreurs).toEqual([]);
});

test("session expiree : retour a la connexion", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emexp");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await context.clearCookies();
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await expect(page.locator("#m-connexion")).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("plus de Version complete dans le Profil ; index.html est l'interface unique", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emver");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.click("#m-profil");
  await expect(page.getByRole("button", { name: "Aide", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Version compl[eè]te/ })).toHaveCount(0);
  await page.goto(`${BASE_URL}/app/index.html`);
  await verifierOnglets(page);
  expect(erreurs).toEqual([]);
});

test("retour arriere ferme d'abord le panneau", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emret");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.click("#m-profil");
  await expect(page.locator(".m-panneau")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".m-panneau")).toHaveCount(0);
  await expect(page).toHaveURL(/\/app\/(#.*)?$/);
  expect(erreurs).toEqual([]);
});

test("l'accueil montre les ruches a surveiller", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emacc");
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  expect(inscription.status()).toBe(201);
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  const rucher = await (await page.request.post(`${BASE_URL}/ruchers`, {
    headers, data: { nom: "Bois Joli", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" },
  })).json();
  const ruche = await (await page.request.post(`${BASE_URL}/ruches`, {
    headers, data: { identifiant_personnalise: "R17", rucher_id: rucher.id, is_at_atelier: false },
  })).json();
  const visite = await page.request.post(`${BASE_URL}/visites`, {
    headers, data: { ruche_id: ruche.id, note_ruche: 1, source_saisie: "manuelle", statut_validation: "valide" },
  });
  expect(visite.status()).toBe(201);
  await page.context().clearCookies();
  await seConnecter(page, email);
  await verifierOnglets(page);
  await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
  const carte = page.locator(".m-surveiller").filter({ hasText: "R17" });
  await expect(carte).toContainText("Note faible");
  await expect(page.locator(".m-rucher-carte").filter({ hasText: "Bois Joli" })).toBeVisible();
  await carte.tap();
  await expect(page.getByRole("heading", { name: "Ruche" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("compte vide : invitation a creer un rucher", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emvide");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await expect(page.getByText("Créez votre premier rucher")).toBeVisible();
  await page.locator(".m-invitation").tap();
  await expect(page.getByRole("heading", { name: "Nouveau rucher" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("creer un rucher puis une ruche sur mobile @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emcre");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruchers" })).toBeVisible();
  await page.getByRole("button", { name: "Nouveau rucher" }).tap();
  await expect(page.getByRole("heading", { name: "Nouveau rucher" })).toBeVisible();
  await page.fill("#m-rucher-nom", "Les Tilleuls");
  await page.getByRole("button", { name: "Créer le rucher" }).tap();
  const carte = page.locator(".m-rucher-ligne").filter({ hasText: "Les Tilleuls" });
  await expect(carte).toBeVisible();
  await carte.tap();
  await expect(page.getByRole("heading", { name: "Les Tilleuls" })).toBeVisible();
  await page.getByRole("button", { name: "Plus d'actions" }).tap();
  await page.getByRole("dialog").getByRole("button", { name: "Nouvelle ruche" }).tap();
  await expect(page.getByRole("heading", { name: "Nouvelle ruche" })).toBeVisible();
  await page.fill("#m-ruche-identifiant", "R1");
  await page.getByRole("button", { name: "Créer la ruche" }).tap();
  await expect(page.getByRole("heading", { name: "Les Tilleuls" })).toBeVisible();
  await expect(page.locator(".m-ruche-ligne").filter({ hasText: "R1" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("retour depuis le rucher revient a la liste", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emrtr");
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  await page.request.post(`${BASE_URL}/ruchers`, {
    headers, data: { nom: "Pres du Lac", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" },
  });
  await page.context().clearCookies();
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Pres du Lac" }).tap();
  await expect(page.getByRole("heading", { name: "Pres du Lac" })).toBeVisible();
  await page.getByRole("button", { name: "Retour" }).tap();
  await expect(page.getByRole("heading", { name: "Ruchers" })).toBeVisible();
  await expect(page.locator(".m-rucher-ligne").filter({ hasText: "Pres du Lac" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

async function preparerFiche(page, prefixe) {
  const email = emailUnique(prefixe);
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  expect(inscription.status()).toBe(201);
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  const rucher = await (await page.request.post(`${BASE_URL}/ruchers`, {
    headers, data: { nom: "Les Acacias", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" },
  })).json();
  const ruche = await (await page.request.post(`${BASE_URL}/ruches`, {
    headers, data: { identifiant_personnalise: "R5", rucher_id: rucher.id, is_at_atelier: false },
  })).json();
  const visite = await page.request.post(`${BASE_URL}/visites`, {
    headers, data: {
      ruche_id: ruche.id, reserves_nourriture: "critique", nombre_cadres_couvain: 6, nombre_cadres_total: 10,
      source_saisie: "manuelle", statut_validation: "valide",
    },
  });
  expect(visite.status()).toBe(201);
  await page.request.post(`${BASE_URL}/ruches/${ruche.id}/reines`, {
    headers, data: { date_mise_en_place: "2025-04-01T00:00:00Z", origine: "essaimage" },
  });
  await page.context().clearCookies();
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await page.locator(".m-ruche-ligne").filter({ hasText: "R5" }).tap();
  // Le rucher a aussi un bouton « Plus d'actions » : attendre la fiche avant de rendre la main (CI lente).
  await expect(page.locator(".m-titre-fiche")).toHaveText("Ruche R5");
}

test("la fiche ruche resume la derniere visite", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerFiche(page, "e2emfic");
  await expect(page.getByRole("heading", { name: "Ruche R5" })).toBeVisible();
  const reserves = page.locator(".m-carte-etat").filter({ hasText: "Réserves" });
  await expect(reserves).toContainText("Critique");
  await expect(reserves.locator(".m-pastille-alerte")).toBeVisible();
  await expect(page.locator(".m-carte-etat").filter({ hasText: "Cadres" })).toContainText("6 / 10");
  await expect(page.getByRole("button", { name: "Visiter la ruche R5" })).toBeVisible();
  await page.getByRole("button", { name: "Retour" }).tap();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("le bouton flottant de la fiche est l'action principale en verre teinte", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerFiche(page, "e2emfve");
  const bouton = page.getByRole("button", { name: "Visiter la ruche R5" });
  for (const [schema, encre] of [["light", "rgb(255, 255, 255)"], ["dark", "rgb(18, 19, 17)"]]) {
    await page.emulateMedia({ colorScheme: schema });
    const style = await bouton.evaluate((n) => { const c = getComputedStyle(n); return { fond: c.backgroundColor, texte: c.color }; });
    const alpha = Number((style.fond.match(/rgba\(.*,\s*([\d.]+)\)/) || [])[1]);
    expect(alpha, `fond ${schema}: ${style.fond}`).toBeLessThan(1);
    expect(style.texte).toBe(encre);
  }
  expect(erreurs).toEqual([]);
});

test("les onglets Visites et Reine s affichent", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerFiche(page, "e2emfov");
  await page.getByRole("tab", { name: "Visites" }).tap();
  await expect(page.locator(".m-visite-ligne")).toHaveCount(1);
  await page.getByRole("tab", { name: "Reine" }).tap();
  await expect(page.locator(".m-reine")).toContainText("Essaimage");
  await expect(page.locator(".m-reine")).toContainText("2025");
  expect(erreurs).toEqual([]);
});

test("la fiche ruche permet d ajouter un tag", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerFiche(page, "e2emfac");
  await page.getByRole("button", { name: "Plus d'actions" }).tap();
  await page.getByRole("button", { name: "Ajouter un tag" }).tap();
  await page.getByText("Autre tag", { exact: true }).tap();
  await page.fill("#m-tag-saisie", "a nourrir");
  await page.getByRole("button", { name: /^Ajouter \(/ }).tap();
  await expect(page.locator(".m-fiche-tags")).toContainText("à nourrir");
  expect(erreurs).toEqual([]);
});

// Visite de ruche : compte, rucher « Les Acacias », ruche R5 (visite precedente en option), fiche ouverte.
async function preparerVisite(page, prefixe, visitePrecedente = null) {
  const email = emailUnique(prefixe);
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  expect(inscription.status()).toBe(201);
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  const rucher = await (await page.request.post(`${BASE_URL}/ruchers`, {
    headers, data: { nom: "Les Acacias", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" },
  })).json();
  const ruche = await (await page.request.post(`${BASE_URL}/ruches`, {
    headers, data: { identifiant_personnalise: "R5", rucher_id: rucher.id, is_at_atelier: false },
  })).json();
  if (visitePrecedente) {
    const visite = await page.request.post(`${BASE_URL}/visites`, {
      headers, data: { ruche_id: ruche.id, source_saisie: "manuelle", statut_validation: "valide", ...visitePrecedente },
    });
    expect(visite.status()).toBe(201);
  }
  await page.context().clearCookies();
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await page.locator(".m-ruche-ligne").filter({ hasText: "R5" }).tap();
  await page.getByRole("button", { name: "Visiter la ruche R5" }).tap();
  await expect(page.locator(".m-visite")).toBeVisible();
  const visites = async () => (await (await page.request.get(`${BASE_URL}/visites?ruche_id=${ruche.id}`, { headers })).json());
  return { headers, ruche, visites };
}

const question = (page, libelle) => page.locator(".m-question").filter({ has: page.locator(".m-question-libelle", { hasText: libelle }) });
const fileVisites = (page) => page.evaluate(async () => (await (await import("/app/js/noyau/file-visites.js")).listOfflineOperations()).length);

test("visite en 4 etapes enregistree en ligne @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await page.addInitScript(() => document.addEventListener("bee:visite-enregistree", (e) => { window.__visiteEnregistree = e.detail; }));
  const { ruche, visites } = await preparerVisite(page, "e2emvis");
  await expect(page.locator("#m-dock")).toBeHidden();
  await question(page, "Reine vue").getByRole("button", { name: "Oui" }).tap();
  await question(page, "Ponte").getByRole("button", { name: "Oui" }).tap();
  await question(page, "Couvain").getByRole("button", { name: "Normal" }).tap();
  await question(page, "Réserves").getByRole("button", { name: "Correct" }).tap();
  await expect(question(page, "Réserves").getByRole("button", { name: "Correct" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Suivant : Cadres/ }).tap();
  await page.getByRole("button", { name: "Ajouter un cadre de couvain" }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R5 enregistrée" })).toBeVisible();
  const [v] = await visites();
  expect(v).toMatchObject({ reine_vue: true, presence_ponte: true, etat_couvain: "normal", reserves_nourriture: "correct", nombre_cadres_couvain: 1 });
  expect(await page.evaluate(() => window.__visiteEnregistree)).toEqual({ rucheId: ruche.id, cellules: false, identifiant: "R5" });
  await page.getByRole("button", { name: "Retour à la ruche" }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R5" })).toBeVisible();
  await expect(page.locator(".m-carte-etat").filter({ hasText: "Couvain" })).toContainText("Normal");
  expect(erreurs).toEqual([]);
});

test("cellules royales : action choisie, visite enregistree et tag pose", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { headers, ruche, visites } = await preparerVisite(page, "e2emcr");
  const action = question(page, "Action sur les cellules");
  await expect(action).toBeHidden();
  await question(page, "Cellules royales").getByRole("button", { name: "Oui" }).tap();
  await expect(action).toBeVisible();
  await action.getByRole("button", { name: "Destruction partielle" }).tap();
  await page.getByRole("button", { name: /Suivant : Cadres/ }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R5 enregistrée" })).toBeVisible();
  const [v] = await visites();
  expect(v).toMatchObject({ cellules_royales: true, action_cellules_royales: "destruction_partielle" });
  const tags = async () => (await (await page.request.get(`${BASE_URL}/ruches/${ruche.id}/tags`, { headers })).json()).map((t) => t.libelle);
  expect(await tags()).toContain("cellules royales");
  expect(erreurs).toEqual([]);
});

test("cellules royales hors ligne : champs dans la file, tag pose une seule fois", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  const { headers, ruche, visites } = await preparerVisite(page, "e2emcroff");
  await context.setOffline(true);
  await question(page, "Cellules royales").getByRole("button", { name: "Oui" }).tap();
  await question(page, "Action sur les cellules").getByRole("button", { name: "Destruction totale" }).tap();
  await page.getByRole("button", { name: /Suivant : Cadres/ }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByText("Hors réseau")).toBeVisible();
  expect(await fileVisites(page)).toBe(1);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => fileVisites(page), { timeout: 15000 }).toBe(0);
  const liste = await visites();
  expect(liste).toHaveLength(1);
  expect(liste[0]).toMatchObject({ cellules_royales: true, action_cellules_royales: "destruction_totale" });
  const tags = (await (await page.request.get(`${BASE_URL}/ruches/${ruche.id}/tags`, { headers })).json()).filter((t) => t.libelle === "cellules royales");
  expect(tags).toHaveLength(1);
  expect(erreurs).toEqual([]);
});

test("chaque etape tient sans defilement", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerVisite(page, "e2emvfit");
  // Pire cas : mouvement de cadres et hausses ouverts.
  await page.getByRole("button", { name: /Suivant : Cadres/ }).tap();
  await question(page, "Mouvement de cadres").getByRole("button", { name: "Ajout" }).tap();
  await page.getByRole("button", { name: /Suivant : Matériel/ }).tap();
  await page.getByRole("switch", { name: "Hausses" }).tap();
  const etapes = await page.locator(".m-etape").evaluateAll((noeuds) => noeuds.map((n) => [n.scrollHeight, n.clientHeight]));
  expect(etapes).toHaveLength(4);
  for (const [hauteur, visible] of etapes) expect(hauteur).toBeLessThanOrEqual(visible + 1);
  expect(erreurs).toEqual([]);
});

test("visite hors ligne envoyee une seule fois au retour du reseau @critical", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  const { visites } = await preparerVisite(page, "e2emvoff");
  await context.setOffline(true);
  await question(page, "Couvain").getByRole("button", { name: "Normal" }).tap();
  await page.fill("#m-visite-note-texte", "Note saisie hors reseau");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R5 enregistrée" })).toBeVisible();
  await expect(page.getByText("Hors réseau")).toBeVisible();
  expect(await fileVisites(page)).toBe(1);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => fileVisites(page), { timeout: 15000 }).toBe(0);
  const liste = await visites();
  expect(liste).toHaveLength(1);
  expect(liste[0].etat_couvain).toBe("normal");
  expect(liste[0].note_texte).toBe("Note saisie hors reseau");
  expect(erreurs).toEqual([]);
});

test("le pre-remplissage reprend la visite precedente", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerVisite(page, "e2emvpre", { reserves_nourriture: "critique", nombre_cadres_couvain: 6, nombre_cadres_total: 10, note_texte: "Ancienne note" });
  await expect(page.locator("#m-visite-note-texte")).toHaveValue("");
  const reserves = question(page, "Réserves");
  await expect(reserves.getByRole("button", { name: "Critique" })).toHaveAttribute("aria-pressed", "true");
  await expect(reserves.locator(".m-question-libelle")).toContainText("critique");
  // Toucher le choix deja selectionne revient a « non renseigne ».
  await reserves.getByRole("button", { name: "Critique" }).tap();
  await expect(reserves.getByRole("button", { name: "Critique" })).toHaveAttribute("aria-pressed", "false");
  await expect(question(page, "Cadres de couvain").locator(".m-compteur-valeur")).toHaveText("6");
  expect(erreurs).toEqual([]);
});

test("visite vide refusee", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { visites } = await preparerVisite(page, "e2emvvid");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByText("Renseigne au moins un indicateur")).toBeVisible();
  await expect(page.locator(".m-visite")).toBeVisible();
  expect(await visites()).toHaveLength(0);
  expect(erreurs).toEqual([]);
});

test("double appui sur Suivant : une seule etape, jamais de retour", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerVisite(page, "e2emvdbl");
  const suivant = page.locator(".m-visite-pied .m-suivant");
  const etapeVisible = () => page.locator(".m-etapes").evaluate((n) => Math.round(n.scrollLeft / n.clientWidth));
  // Doigt gante : deux appuis rapproches (0 a 250 ms), pendant le defilement doux.
  for (const [titre, prochain, ecart] of [["Cadres", "Matériel", 0], ["Matériel", "Notes", 120], ["Notes", null, 250]]) {
    await suivant.tap();
    await page.waitForTimeout(ecart);
    await suivant.tap();
    await page.waitForTimeout(1200);
    await expect(page.locator(`.m-etape[aria-label="${titre}"] .m-etape-titre`)).toBeInViewport({ ratio: 1 });
    await expect(suivant).toHaveText(prochain ? `Suivant : ${prochain} →` : "Enregistrer la visite");
    expect(await etapeVisible()).toBe(["Colonie", "Cadres", "Matériel", "Notes"].indexOf(titre));
  }
  expect(erreurs).toEqual([]);
});

test("visite avec seulement une note dictee, visible dans la fiche", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { visites } = await preparerVisite(page, "e2emvnote");
  for (const etape of ["Cadres", "Matériel", "Notes"]) {
    const suivant = page.getByRole("button", { name: new RegExp(`Suivant : ${etape}`) });
    await suivant.tap();
    // Un appui pendant le defilement doux est ignore : attendre la fin avant le suivant.
    await expect(page.locator(`.m-etape[aria-label="${etape}"] .m-etape-titre`)).toBeInViewport({ ratio: 1 });
  }
  const micro = page.getByRole("button", { name: "Dicter une note" });
  const box = await micro.boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(56);
  await micro.tap();
  await expect(page.locator("#m-visite-note-texte")).toBeFocused();
  await page.keyboard.type("Abeilles calmes, miellee de tilleul");
  await expect(page.locator(".m-note-compteur")).toHaveText("35 / 2000");
  await page.getByRole("button", { name: "Enregistrer la visite" }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R5 enregistrée" })).toBeVisible();
  const [v] = await visites();
  expect(v.note_texte).toBe("Abeilles calmes, miellee de tilleul");
  await page.getByRole("button", { name: "Retour à la ruche" }).tap();
  await expect(page.locator(".m-carte-derniere .m-note-texte")).toHaveText("Abeilles calmes, miellee de tilleul");
  await page.getByRole("tab", { name: "Visites" }).tap();
  await expect(page.locator(".m-visite-ligne .m-note-texte")).toHaveText("Abeilles calmes, miellee de tilleul");
  expect(erreurs).toEqual([]);
});

test("un nouvel appui apres une reponse 502 ne cree pas de doublon", async ({ page }) => {
  const erreursJs = [];
  page.on("pageerror", (erreur) => erreursJs.push(erreur.message));
  const { visites } = await preparerVisite(page, "e2emv502");
  // Le serveur enregistre la visite mais le proxy repond 502 (toutes les tentatives du premier appui).
  let bloquer = true;
  const post = (url) => url.pathname === "/visites";
  await page.route(post, async (route) => {
    if (route.request().method() !== "POST" || !bloquer) return route.continue();
    await route.fetch();
    return route.fulfill({ status: 502, contentType: "application/json", body: "{\"detail\":\"Bad Gateway\"}" });
  });
  await question(page, "Couvain").getByRole("button", { name: "Normal" }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByText("Enregistrement impossible")).toBeVisible();
  bloquer = false;
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R5 enregistrée" })).toBeVisible();
  expect(await visites()).toHaveLength(1);
  expect(erreursJs).toEqual([]);
});

test("demarrage sans reseau apres une session : l'app s'ouvre et la visite fonctionne", async ({ page, context }) => {
  const erreursJs = [];
  page.on("pageerror", (erreur) => erreursJs.push(erreur.message));
  const { visites } = await preparerVisite(page, "e2emvdem");
  // Sans service worker, le navigateur ne recharge pas la page hors ligne : seule l'API est coupee,
  // comme dans l'app native dont les fichiers sont locaux.
  const api = (url) => !url.pathname.startsWith("/app/");
  await page.route(api, (route) => route.abort("internetdisconnected"));
  await page.reload();
  await verifierOnglets(page);
  await expect(page.locator("#m-connexion")).toBeHidden();
  await context.setOffline(true);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await page.locator(".m-ruche-ligne").filter({ hasText: "R5" }).tap();
  await page.getByRole("button", { name: "Visiter la ruche R5" }).tap();
  await question(page, "Réserves").getByRole("button", { name: "Abondant" }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByText("Hors réseau")).toBeVisible();
  await page.unroute(api);
  await context.setOffline(false);
  await expect.poll(() => fileVisites(page), { timeout: 15000 }).toBe(0);
  expect(await visites()).toHaveLength(1);
  expect(erreursJs).toEqual([]);
});

test("un ecran sans donnees propose de reessayer", async ({ page }) => {
  const erreursJs = [];
  page.on("pageerror", (erreur) => erreursJs.push(erreur.message));
  const email = emailUnique("e2emerr");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  // Une erreur serveur n'est jamais remplacee par une copie hors ligne.
  const ruchers = (url) => url.pathname === "/ruchers";
  await page.route(ruchers, (route) => route.fulfill({ status: 500, contentType: "application/json", body: "{\"detail\":\"panne\"}" }));
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await expect(page.getByText("Impossible d'afficher cet écran")).toBeVisible();
  await page.unroute(ruchers);
  await page.getByRole("button", { name: "Réessayer" }).tap();
  await expect(page.getByRole("heading", { name: "Ruchers" })).toBeVisible();
  expect(erreursJs).toEqual([]);
});

// Visite de rucher en cours : mini-barre et ruche suivante.
async function preparerRucher(page, prefixe) {
  const email = emailUnique(prefixe);
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  expect(inscription.status()).toBe(201);
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  const rucher = await (await page.request.post(`${BASE_URL}/ruchers`, {
    headers, data: { nom: "Les Acacias", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" },
  })).json();
  for (const identifiant of ["3", "1", "2"]) {
    const reponse = await page.request.post(`${BASE_URL}/ruches`, { headers, data: { identifiant_personnalise: identifiant, rucher_id: rucher.id, is_at_atelier: false } });
    expect(reponse.status()).toBe(201);
  }
  await page.context().clearCookies();
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
}

// Tournee : apres « Visiter une ruche », aucune ruche n'est ouverte d'office ; on choisit dans la liste.
async function choisirRucheListe(page, nom) {
  await page.getByRole("dialog").getByRole("button", { name: `Ruche ${nom}` }).tap();
}

async function visiterEtEnregistrer(page) {
  await question(page, "Reine vue").getByRole("button", { name: "Oui" }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
}

test("tournee : ruche suivante puis reprise apres rechargement @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerRucher(page, "e2emtour");
  await page.getByRole("button", { name: "Visiter une ruche" }).tap();
  await choisirRucheListe(page, "1");
  await expect(page.locator(".m-visite-ruche")).toContainText("Ruche 1");
  await visiterEtEnregistrer(page);
  await expect(page.getByRole("heading", { name: "Ruche 1 enregistrée" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ruche suivante : 2" })).toBeVisible();
  await page.reload();
  await expect(page.locator("#m-tournee")).toBeVisible();
  await expect(page.locator("#m-tournee")).toContainText("Visite Les Acacias");
  await expect(page.locator("#m-tournee")).toContainText("1 ruche sur 3 · ruche 2 ensuite");
  await page.getByRole("button", { name: "Reprendre" }).tap();
  await expect(page.locator(".m-visite-ruche")).toContainText("Ruche 2");
  await visiterEtEnregistrer(page);
  await page.getByRole("button", { name: "Ruche suivante : 3" }).tap();
  await choisirRucheListe(page, "3");
  await visiterEtEnregistrer(page);
  await expect(page.getByRole("heading", { name: "Rucher terminé" })).toBeVisible();
  await page.getByRole("button", { name: "Terminer le rucher" }).tap();
  await expect(page.locator("#m-tournee")).toBeHidden();
  expect(erreurs).toEqual([]);
});

test("tournee : choisir le rucher ouvre la liste de ses ruches sans en ouvrir une @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerRucher(page, "e2emtlist");
  await page.locator("#m-visiter").tap();
  await page.getByRole("button", { name: "Visiter un rucher" }).tap();
  await page.getByRole("dialog").getByRole("button", { name: "Les Acacias" }).tap();
  const liste = page.getByRole("dialog", { name: "Les Acacias" });
  await expect(liste.getByRole("button")).toHaveCount(3);
  await expect(page.locator(".m-visite-ruche")).toHaveCount(0);
  for (const bouton of await liste.getByRole("button").all()) expect((await bouton.boundingBox()).height).toBeGreaterThanOrEqual(56);
  await liste.getByRole("button", { name: "Ruche 2" }).tap();
  await expect(page.locator(".m-visite-ruche")).toContainText("Ruche 2");
  await visiterEtEnregistrer(page);
  await page.getByRole("button", { name: "Ruche suivante : 1" }).tap();
  const retour = page.getByRole("dialog", { name: "Les Acacias" });
  await expect(retour.getByRole("button", { name: "Ruche 2" })).toContainText("Faite");
  await expect(retour.getByRole("button", { name: "Ruche 1" })).toContainText("Suivante");
  await expect(page.locator(".m-visite-ruche")).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("tournee : rucher sans ruche visitable affiche un message", async ({ page }) => {
  const email = emailUnique("e2emtvide");
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  const rucher = await (await page.request.post(`${BASE_URL}/ruchers`, {
    headers, data: { nom: "Les Acacias", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" },
  })).json();
  const reponse = await page.request.post(`${BASE_URL}/ruches`, { headers, data: { identifiant_personnalise: "1", rucher_id: rucher.id, is_at_atelier: true } });
  expect(reponse.status()).toBe(201);
  const erreurs = collecterErreurs(page);
  await page.context().clearCookies();
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-visiter").tap();
  await page.getByRole("button", { name: "Visiter un rucher" }).tap();
  await page.getByRole("dialog").getByRole("button", { name: "Les Acacias" }).tap();
  await expect(page.getByRole("dialog", { name: "Les Acacias" })).toContainText("Aucune ruche à visiter dans ce rucher.");
  await expect(page.locator(".m-visite-ruche")).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("tournee : toutes les ruches faites, la liste reste sans ouverture automatique", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerRucher(page, "e2emtfaites");
  await page.getByRole("button", { name: "Visiter une ruche" }).tap();
  await choisirRucheListe(page, "1");
  await visiterEtEnregistrer(page);
  await page.getByRole("button", { name: "Ruche suivante : 2" }).tap();
  await choisirRucheListe(page, "2");
  await visiterEtEnregistrer(page);
  await page.getByRole("button", { name: "Ruche suivante : 3" }).tap();
  await choisirRucheListe(page, "3");
  await visiterEtEnregistrer(page);
  await expect(page.getByRole("heading", { name: "Rucher terminé" })).toBeVisible();
  await page.reload();
  await expect(page.locator("#m-tournee")).toContainText("rucher terminé");
  await page.locator("#m-visiter").tap();
  await page.getByRole("button", { name: "Visiter un rucher" }).tap();
  await page.getByRole("dialog").getByRole("button", { name: "Les Acacias" }).tap();
  const liste = page.getByRole("dialog", { name: "Les Acacias" });
  await expect(liste).toContainText("Tournée terminée");
  await expect(liste.getByText("Faite")).toHaveCount(3);
  await expect(page.locator(".m-visite-ruche")).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("tournee : terminer efface la mini-barre", async ({ page }) => {
  await preparerRucher(page, "e2emtfin");
  await page.getByRole("button", { name: "Visiter une ruche" }).tap();
  await choisirRucheListe(page, "1");
  await visiterEtEnregistrer(page);
  await page.getByRole("button", { name: "Terminer le rucher" }).tap();
  await expect(page.locator("#m-tournee")).toBeHidden();
  await page.reload();
  await expect(page.locator("#m-onglets")).toBeVisible();
  await expect(page.locator("#m-tournee")).toBeHidden();
});

test("tournee expiree apres 24 h", async ({ page }) => {
  await preparerRucher(page, "e2emtexp");
  await page.getByRole("button", { name: "Visiter une ruche" }).tap();
  await choisirRucheListe(page, "1");
  await visiterEtEnregistrer(page);
  await page.evaluate(() => {
    const cle = Object.keys(localStorage).find((k) => k.startsWith("bee.tournee."));
    const t = JSON.parse(localStorage.getItem(cle));
    t.debut = new Date(Date.now() - 25 * 3600 * 1000).toISOString();
    localStorage.setItem(cle, JSON.stringify(t));
  });
  await page.reload();
  await expect(page.locator("#m-onglets")).toBeVisible();
  await expect(page.locator("#m-tournee")).toBeHidden();
});

test("tournee : la mini-barre ne chevauche pas le bouton de la fiche, le bouton + ouvre le choix", async ({ page }) => {
  await preparerRucher(page, "e2emtplus");
  await page.getByRole("button", { name: "Visiter une ruche" }).tap();
  await choisirRucheListe(page, "1");
  await visiterEtEnregistrer(page);
  await page.getByRole("button", { name: "Terminer le rucher" }).tap();
  // Tournee terminee : le + propose ruche ou rucher.
  await page.locator("#m-visiter").tap();
  await page.getByRole("button", { name: "Visiter un rucher" }).tap();
  await page.getByRole("dialog").getByRole("button", { name: "Les Acacias" }).tap();
  await choisirRucheListe(page, "1");
  await expect(page.locator(".m-visite-ruche")).toContainText("Ruche 1");
  await page.getByRole("button", { name: "Fermer la visite" }).tap();
  await expect(page.locator("#m-tournee")).toBeVisible();
  await page.locator(".m-ruche-ligne").filter({ hasText: "3" }).tap();
  const mini = await page.locator("#m-tournee").boundingBox();
  const bouton = await page.getByRole("button", { name: "Visiter la ruche 3" }).boundingBox();
  expect(bouton.y + bouton.height).toBeLessThanOrEqual(mini.y);
});

test("tournee : stockage en ecriture impossible, la tournee vit en memoire", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = function setItem(cle, valeur) {
      if (String(cle).startsWith("bee.tournee.")) throw new Error("quota");
      return Object.getPrototypeOf(this).setItem.call(this, cle, valeur);
    };
  });
  await preparerRucher(page, "e2emtmem");
  await page.getByRole("button", { name: "Visiter une ruche" }).tap();
  await choisirRucheListe(page, "1");
  await visiterEtEnregistrer(page);
  await expect(page.getByRole("button", { name: "Ruche suivante : 2" })).toBeVisible();
  await page.getByRole("button", { name: "Ruche suivante : 2" }).tap();
  await choisirRucheListe(page, "2");
  await expect(page.locator(".m-visite-ruche")).toContainText("Ruche 2");
});

test("tournee : la deconnexion efface la tournee", async ({ page }) => {
  await preparerRucher(page, "e2emtlogout");
  await page.getByRole("button", { name: "Visiter une ruche" }).tap();
  await choisirRucheListe(page, "1");
  await visiterEtEnregistrer(page);
  await page.getByRole("button", { name: "Ruche suivante : 2" }).tap();
  await choisirRucheListe(page, "2");
  await page.getByRole("button", { name: "Fermer la visite" }).tap();
  await expect(page.locator("#m-tournee")).toBeVisible();
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: "Se déconnecter" }).tap();
  await expect(page.locator("#m-email")).toBeVisible();
  const restes = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("bee.tournee.")));
  expect(restes).toEqual([]);
});

// Journal et Atelier
async function preparerJournal(page, prefixe) {
  const email = emailUnique(prefixe);
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  expect(inscription.status()).toBe(201);
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  const rucher = await (await page.request.post(`${BASE_URL}/ruchers`, {
    headers, data: { nom: "Les Acacias", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" },
  })).json();
  const ruche = await (await page.request.post(`${BASE_URL}/ruches`, {
    headers, data: { identifiant_personnalise: "R5", rucher_id: rucher.id, is_at_atelier: false },
  })).json();
  return { email, headers, rucher, ruche };
}

async function ouvrirOnglet(page, email, nom) {
  await page.context().clearCookies();
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText(nom, { exact: true }).tap();
}

test("le journal liste visites et recoltes", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { email, headers, ruche } = await preparerJournal(page, "e2emjournal");
  expect((await page.request.post(`${BASE_URL}/visites`, { headers, data: { ruche_id: ruche.id, note_ruche: 4, note_texte: "Hausse posee", source_saisie: "manuelle", statut_validation: "valide" } })).status()).toBe(201);
  expect((await page.request.post(`${BASE_URL}/recoltes`, { headers, data: { ruche_id: ruche.id, poids_miel_kg: 12.5 } })).status()).toBe(201);
  await ouvrirOnglet(page, email, "Journal");
  await expect(page.locator(".m-mois")).toHaveCount(1);
  await expect(page.locator(".m-journal-ligne")).toHaveCount(2);
  await expect(page.locator(".m-journal-ligne").filter({ hasText: "Récolte" })).toContainText("12.5 kg");
  await expect(page.locator(".m-journal-ligne").filter({ hasText: "Visite" }).locator(".m-note-texte")).toHaveText("Hausse posee");
  await page.locator(".m-journal-ligne").filter({ hasText: "Visite" }).tap();
  await expect(page.getByRole("heading", { name: "Corriger la visite" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("saisir une recolte depuis le journal", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { email, headers, ruche } = await preparerJournal(page, "e2emrecolte");
  await ouvrirOnglet(page, email, "Journal");
  await page.getByRole("button", { name: "+ Récolte" }).tap();
  await page.locator("#m-recolte-rucher").selectOption({ label: "Les Acacias" });
  await page.locator("#m-recolte-ruche").selectOption({ label: "R5" });
  await page.locator("#m-recolte-poids").fill("7.5");
  await page.getByRole("button", { name: "Enregistrer la récolte" }).tap();
  await expect(page.locator(".m-journal-ligne").filter({ hasText: "Récolte" })).toContainText("7.5 kg");
  const liste = await (await page.request.get(`${BASE_URL}/recoltes?ruche_id=${ruche.id}`, { headers })).json();
  expect(liste).toHaveLength(1);
  expect(Number(liste[0].poids_miel_kg)).toBe(7.5);
  expect(erreurs).toEqual([]);
});

test("ajuster la quantite en stock sans toucher a la quantite en service", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { email, headers, rucher } = await preparerJournal(page, "e2ematelier");
  const types = await (await page.request.get(`${BASE_URL}/references/type-materiel`, { headers })).json();
  const corps = types.find((t) => t.libelle === "Corps");
  await page.request.post(`${BASE_URL}/ruches`, { headers, data: { identifiant_personnalise: "R6", rucher_id: rucher.id, is_at_atelier: false, has_corps: true, format_ruche: "dadant" } });
  const cree = await page.request.post(`${BASE_URL}/materiel-atelier`, {
    headers, data: { ref_type_materiel_id: corps.id, format_materiel: "dadant", quantite_atelier: 5, quantite_en_service: 3 },
  });
  expect(cree.status()).toBe(201);
  const ligne = (stock) => stock.find((s) => s.ref_type_materiel_id === corps.id && s.format_materiel === "dadant");
  const avant = ligne(await (await page.request.get(`${BASE_URL}/materiel-atelier/stats/stock-synthetique-par-type`, { headers })).json());
  await ouvrirOnglet(page, email, "Atelier");
  const carte = page.locator(".m-stock-carte").filter({ hasText: "Corps" });
  await expect(carte).toContainText("Dadant");
  await carte.getByRole("button", { name: "Ajuster" }).tap();
  await page.getByRole("button", { name: "Ajouter une unité" }).tap();
  await page.getByRole("button", { name: "Ajouter une unité" }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(carte).toContainText("7");
  const apres = ligne(await (await page.request.get(`${BASE_URL}/materiel-atelier/stats/stock-synthetique-par-type`, { headers })).json());
  expect(apres.quantite_atelier_totale).toBe(avant.quantite_atelier_totale + 2);
  expect(apres.quantite_en_service_totale).toBe(avant.quantite_en_service_totale);
  expect(apres.quantite_en_service_manuelle_totale).toBe(avant.quantite_en_service_manuelle_totale);
  expect(erreurs).toEqual([]);
});

// --- Mes donnees, verre et contraste ---

async function ouvrirMesDonnees(page) {
  await page.click("#m-profil");
  await page.getByRole("button", { name: "Mes données" }).tap();
}

test("exporter mes donnees depuis le profil mobile", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emexp");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await ouvrirMesDonnees(page);
  const [telechargement] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exporter mes données" }).tap()]);
  expect(telechargement.suggestedFilename()).toMatch(/^beevarium-export-\d{4}-\d{2}-\d{2}\.json$/);
  const contenu = JSON.parse(require("fs").readFileSync(await telechargement.path(), "utf8"));
  expect(contenu.format).toBe("beevarium-export-v1");
  expect(erreurs).toEqual([]);
});

test("supprimer mon compte depuis le profil mobile", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emsup");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await ouvrirMesDonnees(page);
  page.on("dialog", (dialogue) => dialogue.accept());
  await page.getByLabel("Mot de passe").fill("pas-le-bon");
  await page.getByRole("button", { name: "Supprimer mon compte" }).tap();
  await expect(page.getByText("Mot de passe incorrect.")).toBeVisible();
  await page.getByLabel("Mot de passe").fill(MOT_DE_PASSE);
  await page.getByRole("button", { name: "Supprimer mon compte" }).tap();
  await expect(page.locator("#m-se-connecter")).toBeVisible();
  const connexion = await page.request.post(`${BASE_URL}/auth/login`, { data: { email, password: MOT_DE_PASSE } });
  expect(connexion.status()).toBe(401);
  expect(erreurs).toEqual([]);
});

// Injecte une mini-barre, une notice d'erreur et un bouton flottant pour mesurer les vrais styles.
async function preparerVerre(page) {
  await page.evaluate(() => {
    const mini = document.getElementById("m-tournee");
    mini.hidden = false;
    const texte = document.createElement("div");
    texte.className = "m-tournee-texte";
    texte.innerHTML = "<strong>Visite Test</strong><span>Ruche 2 sur 3</span>";
    mini.replaceChildren(texte);
    const notice = document.createElement("div");
    notice.className = "m-notice m-notice-erreur m-verre";
    notice.id = "test-notice";
    notice.textContent = "Erreur de test";
    document.getElementById("m-notices").append(notice);
    const flottant = document.createElement("button");
    flottant.className = "m-bouton m-flottant m-verre";
    flottant.id = "test-flottant";
    flottant.textContent = "Visiter";
    document.body.append(flottant);
  });
}

test("contraste du texte sur verre >= 4,5:1 en clair et en sombre", async ({ page }) => {
  const email = emailUnique("e2emcontr");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await preparerVerre(page);
  for (const schema of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: schema });
    for (const fond of ["#ffffff", "#d6a336", "#78917f"]) {
      const resultats = await page.evaluate((couleurFond) => {
        document.getElementById("test-fond")?.remove();
        const cale = document.createElement("div");
        cale.id = "test-fond";
        cale.style.cssText = `position:fixed;inset:0;z-index:19;background:${couleurFond}`;
        document.body.append(cale);
        const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
        const lum = ([r, g, b]) => {
          const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const sorties = [];
        const mesurer = (conteneur, texte, nom, min = 4.5) => {
          const [r, g, b, a = 1] = parse(getComputedStyle(conteneur).backgroundColor);
          const [fr, fg, fb] = parse(getComputedStyle(cale).backgroundColor);
          const eff = [r * a + fr * (1 - a), g * a + fg * (1 - a), b * a + fb * (1 - a)];
          const t = parse(getComputedStyle(texte).color);
          const ta = t[3] ?? 1;
          const tc = [t[0] * ta + eff[0] * (1 - ta), t[1] * ta + eff[1] * (1 - ta), t[2] * ta + eff[2] * (1 - ta)];
          const l1 = lum(eff); const l2 = lum(tc);
          sorties.push({ nom, min, ratio: (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05) });
        };
        const barre = document.getElementById("m-onglets");
        barre.querySelectorAll(".m-onglet").forEach((o, i) => mesurer(barre, o, `onglet ${i}${o.classList.contains("on") ? " actif" : ""}`));
        const mini = document.getElementById("m-tournee");
        mini.querySelectorAll("strong, span").forEach((n) => mesurer(mini, n, `mini ${n.tagName}`));
        const notice = document.getElementById("test-notice");
        mesurer(notice, notice, "notice");
        const flottant = document.getElementById("test-flottant");
        mesurer(flottant, flottant, "flottant");
        // Glyphe du bouton « + » : element graphique, seuil 3:1.
        const plus = document.getElementById("m-visiter");
        mesurer(plus, plus, "bouton +", 3);
        return sorties;
      }, fond);
      expect(resultats.length).toBeGreaterThanOrEqual(8);
      for (const r of resultats) expect(r.ratio, `${schema} ${fond} ${r.nom}`).toBeGreaterThanOrEqual(r.min);
    }
  }
});

test("transparence reduite : fond plein", async ({ page }) => {
  const email = emailUnique("e2emtrans");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await preparerVerre(page);
  await page.click("#m-profil");
  await expect(page.locator(".m-panneau")).toBeVisible();
  // Playwright 1.55 n'emule pas prefers-reduced-transparency : classe posee par l'application, forcee ici.
  await page.evaluate(() => document.documentElement.classList.add("sans-verre"));
  for (const selecteur of ["#m-onglets", "#m-tournee", "#m-visiter", "#test-flottant", ".m-panneau"]) {
    const { filtre, alpha } = await page.locator(selecteur).evaluate((n) => {
      const s = getComputedStyle(n);
      const m = s.backgroundColor.match(/[\d.]+/g).map(Number);
      return { filtre: s.backdropFilter, alpha: m.length > 3 ? m[3] : 1 };
    });
    expect(filtre, selecteur).toBe("none");
    expect(alpha, selecteur).toBe(1);
  }
});

test("la classe sans-verre suit prefers-reduced-transparency", async ({ page }) => {
  await page.addInitScript(() => {
    const natif = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q.includes("reduced-transparency")
      ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} }
      : natif(q));
  });
  await page.goto(`${BASE_URL}/app/`);
  await expect(page.locator("html")).toHaveClass(/sans-verre/);
});

// Revue finale : routeur, session expiree, file hors ligne par compte, deconnexion.
async function compteAvecRuche(page, prefixe, nomRuche = "R5") {
  const email = emailUnique(prefixe);
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  expect(inscription.status()).toBe(201);
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  const rucher = await (await page.request.post(`${BASE_URL}/ruchers`, {
    headers, data: { nom: "Les Acacias", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" },
  })).json();
  const ruche = await (await page.request.post(`${BASE_URL}/ruches`, {
    headers, data: { identifiant_personnalise: nomRuche, rucher_id: rucher.id, is_at_atelier: false },
  })).json();
  await page.context().clearCookies();
  const visites = async () => (await (await page.request.get(`${BASE_URL}/visites?ruche_id=${ruche.id}`, { headers })).json());
  return { email, ruche, visites };
}

const operationsEnFile = (page) => page.evaluate(async () => (await import("/app/js/noyau/file-visites.js")).listOfflineOperations());
const mettreEnFile = (page, payloads) => page.evaluate(async (liste) => {
  const { queueOfflineVisit } = await import("/app/js/noyau/file-visites.js");
  for (const payload of liste) {
    await queueOfflineVisit(payload);
    await new Promise((resolu) => setTimeout(resolu, 5));
  }
}, payloads);
const synchroniser = (page) => page.evaluate(async () => {
  const { synchroniserVisites } = await import("/app/js/noyau/file-visites.js");
  await synchroniserVisites({ surEtat: () => {}, surConflit: () => {}, surMessage: () => {} });
});
const visiteValide = (rucheId, extra = {}) => ({ ruche_id: rucheId, source_saisie: "manuelle", statut_validation: "valide", etat_couvain: "normal", ...extra });

test("routeur : retoucher l'onglet puis retour arriere ne casse pas l'onglet", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { email } = await compteAvecRuche(page, "e2emrta");
  await seConnecter(page, email);
  await verifierOnglets(page);
  const ruchers = page.locator("#m-onglets").getByText("Ruchers", { exact: true });
  await ruchers.tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  await ruchers.tap();
  await expect(page.getByRole("heading", { name: "Ruchers" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Ruchers" })).toBeVisible();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("routeur : retour arriere sur un autre onglet garde la pile de Ruchers", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { email } = await compteAvecRuche(page, "e2emrtb");
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  await page.locator("#m-onglets").getByText("Accueil", { exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
  // Chaque onglet garde sa pile : le retour sur Accueil ne touche pas Ruchers.
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  await page.getByRole("button", { name: "Retour" }).tap();
  await expect(page.getByRole("heading", { name: "Ruchers" })).toBeVisible();
  await page.locator("#m-onglets").getByText("Accueil", { exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("routeur : retoucher un autre onglet garde le retour de l'onglet Ruchers", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { email } = await compteAvecRuche(page, "e2emrtd");
  await seConnecter(page, email);
  await verifierOnglets(page);
  const onglets = page.locator("#m-onglets");
  await onglets.getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  await onglets.getByText("Journal", { exact: true }).tap();
  await onglets.getByText("Journal", { exact: true }).tap();
  await onglets.getByText("Ruchers", { exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  await page.getByRole("button", { name: "Retour" }).tap();
  await expect(page.getByRole("heading", { name: "Ruchers" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("routeur : le retour d'un onglet ne depile pas l'ecran d'un autre onglet", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { email } = await compteAvecRuche(page, "e2emrte");
  await seConnecter(page, email);
  await verifierOnglets(page);
  const onglets = page.locator("#m-onglets");
  await onglets.getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  await onglets.getByText("Accueil", { exact: true }).tap();
  await page.click("#m-profil");
  await expect(page.locator(".m-panneau")).toBeVisible();
  await page.keyboard.press("Escape");
  await onglets.getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: "Retour" }).tap();
  await expect(page.getByRole("heading", { name: "Ruchers" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("routeur : apres expiration et reconnexion, le retour arriere reste sans effet", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  const { email } = await compteAvecRuche(page, "e2emrtc");
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Les Acacias" }).tap();
  await expect(page.getByRole("heading", { name: "Les Acacias" })).toBeVisible();
  await context.clearCookies();
  await page.locator("#m-onglets").getByText("Accueil", { exact: true }).tap();
  await expect(page.locator("#m-connexion")).toBeVisible();
  await page.fill("#m-email", email);
  await page.fill("#m-mdp", MOT_DE_PASSE);
  await page.click("#m-se-connecter");
  await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Aujourd'hui" })).toBeVisible();
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruchers" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("session expiree : plusieurs refus, connexion affichee une fois, panneau ferme", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emexp2");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.click("#m-profil");
  await expect(page.locator(".m-panneau")).toBeVisible();
  await context.clearCookies();
  const deuxRequetes = () => page.evaluate(async () => {
    const { requete } = await import("/app/js/noyau/http.js");
    await Promise.allSettled([requete("/ruchers"), requete("/ruches")]);
  });
  await deuxRequetes();
  await expect(page.locator("#m-connexion")).toBeVisible();
  await expect(page.locator(".m-panneau")).toHaveCount(0);
  await page.fill("#m-email", "garde@example.com");
  await deuxRequetes();
  await expect(page.locator("#m-email")).toHaveValue("garde@example.com");
  expect(erreurs).toEqual([]);
});

test("visite hors ligne : ligne en attente d'envoi puis envoi sans evenement online @critical", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  const { visites } = await preparerVisite(page, "e2emvat");
  await context.setOffline(true);
  await question(page, "Couvain").getByRole("button", { name: "Normal" }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R5 enregistrée" })).toBeVisible();
  await page.getByRole("button", { name: "Retour à la ruche" }).tap();
  await page.locator("#m-onglets").getByText("Accueil", { exact: true }).tap();
  await expect(page.locator("#m-file-attente")).toHaveText("1 visite en attente d'envoi");
  // Retour du reseau sans evenement `online` : seul le retour au premier plan declenche l'envoi.
  await context.setOffline(false);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect.poll(() => fileVisites(page), { timeout: 15000 }).toBe(0);
  await expect(page.locator("#m-file-attente")).toHaveCount(0);
  expect(await visites()).toHaveLength(1);
  expect(erreurs).toEqual([]);
});

test("fiche rucher avec commune : aucun texte parasite « false » @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2emfalse");
  const inscription = await page.request.post(`${BASE_URL}/auth/register`, {
    data: { email, prenom: "E2E", password: MOT_DE_PASSE, is_premium: true },
  });
  const headers = { Authorization: `Bearer ${(await inscription.json()).access_token}` };
  const creation = await page.request.post(`${BASE_URL}/ruchers/creation-rapide`, {
    headers, data: { rucher: { nom: "Rucher Lyon", type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple", commune: "Lyon" }, ruches: [{ identifiant_personnalise: "L1" }] },
  });
  expect(creation.status()).toBe(201);
  await page.context().clearCookies();
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.locator(".m-rucher-ligne").filter({ hasText: "Rucher Lyon" }).tap();
  await expect(page.getByRole("heading", { name: "Rucher Lyon" })).toBeVisible();
  await expect(page.locator("#m-ecran, main, body").first()).not.toContainText("false");
  expect(erreurs).toEqual([]);
});

test("bouton + hors ligne : la liste des ruches vient de la copie @critical", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  await preparerVisite(page, "e2emplus");
  await page.goto(`${BASE_URL}/app/`);
  await verifierOnglets(page);
  await page.waitForTimeout(1500);
  const api = (url) => !url.pathname.startsWith("/app/");
  await page.route(api, (route) => route.abort("internetdisconnected"));
  await context.setOffline(true);
  await page.locator("#m-visiter").tap();
  await page.getByRole("button", { name: "Visiter une ruche" }).tap();
  await page.locator(".m-panneau").getByRole("button", { name: /Les Acacias/ }).tap();
  await expect(page.locator(".m-panneau").getByRole("button", { name: /R5/ })).toBeVisible();
  // Le formulaire de visite s'ouvre aussi hors reseau, meme sans copie de la fiche de la ruche.
  await page.evaluate(async () => {
    const ouverture = indexedDB.open("beevarium-lecture");
    const db = await new Promise((ok, ko) => { ouverture.onsuccess = () => ok(ouverture.result); ouverture.onerror = () => ko(ouverture.error); });
    for (const nom of db.objectStoreNames) {
      const store = db.transaction(nom, "readwrite").objectStore(nom);
      const cles = await new Promise((ok) => { const r = store.getAllKeys(); r.onsuccess = () => ok(r.result); });
      for (const cle of cles) if (String(cle).includes("fiche-ruche")) store.delete(cle);
    }
  });
  await page.locator(".m-panneau").getByRole("button", { name: /R5/ }).tap();
  await expect(page.getByRole("heading", { name: /Ruche R5/ })).toBeVisible();
  expect(erreurs.filter((e) => !/Failed to load resource|ERR_/.test(e))).toEqual([]);
});

test("file hors ligne : la visite d'un autre compte n'est jamais envoyee avec ma session", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  const a = await preparerVisite(page, "e2emfa");
  await context.setOffline(true);
  await question(page, "Couvain").getByRole("button", { name: "Normal" }).tap();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Ruche R5 enregistrée" })).toBeVisible();
  expect(await fileVisites(page)).toBe(1);
  // La session de A expire avant le retour du reseau ; B se connecte sur le meme telephone.
  await context.clearCookies();
  await context.setOffline(false);
  const b = await compteAvecRuche(page, "e2emfb", "B1");
  await seConnecter(page, b.email);
  await verifierOnglets(page);
  await mettreEnFile(page, [visiteValide(b.ruche.id)]);
  await synchroniser(page);
  await expect.poll(async () => (await b.visites()).length, { timeout: 15000 }).toBe(1);
  const restes = await operationsEnFile(page);
  expect(restes).toHaveLength(1);
  expect(restes[0].payload.ruche_id).toBe(a.ruche.id);
  expect(restes[0].status).toBe("pending");
  expect(await a.visites()).toHaveLength(0);
  expect(erreurs).toEqual([]);
});

test("file hors ligne : une visite refusee (422) ne bloque pas les suivantes", async ({ page }) => {
  const { email, ruche, visites } = await compteAvecRuche(page, "e2emfrej");
  await seConnecter(page, email);
  await verifierOnglets(page);
  await mettreEnFile(page, [visiteValide(ruche.id, { note_ruche: 99 }), visiteValide(ruche.id)]);
  await synchroniser(page);
  expect(await visites()).toHaveLength(1);
  const restes = await operationsEnFile(page);
  expect(restes).toHaveLength(1);
  expect(restes[0].status).toBe("rejet");
  expect(restes[0].rejet_message).toBeTruthy();
  // Une operation rejetee n'est plus renvoyee.
  await synchroniser(page);
  expect(await visites()).toHaveLength(1);
  await page.click("#m-profil");
  await expect(page.locator(".m-panneau")).toContainText("1 visite refusée par le serveur");
});

test("deconnexion avec des visites non envoyees : confirmation demandee", async ({ page }) => {
  const { email, ruche } = await compteAvecRuche(page, "e2emdeco");
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.context().setOffline(true);
  await mettreEnFile(page, [visiteValide(ruche.id)]);
  let message = "";
  page.once("dialog", (dialogue) => { message = dialogue.message(); void dialogue.dismiss(); });
  await page.click("#m-profil");
  await page.getByRole("button", { name: "Se déconnecter" }).tap();
  await expect.poll(() => message).toContain("1 visite n'est pas encore envoyée. Se déconnecter la supprimera.");
  await expect(page.locator("#m-onglets")).toBeVisible();
  await expect(page.locator("#m-connexion")).toBeHidden();
  expect(await fileVisites(page)).toBe(1);
  // Le panneau Profil reste ouvert apres l'annulation.
  page.once("dialog", (dialogue) => { void dialogue.accept(); });
  await page.getByRole("button", { name: "Se déconnecter" }).tap();
  await expect(page.locator("#m-email")).toBeVisible();
  expect(await fileVisites(page)).toBe(0);
  await page.context().setOffline(false);
});

test("tournee : relancer le meme rucher reprend la visite en cours", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerRucher(page, "e2emtrep");
  await page.getByRole("button", { name: "Visiter une ruche" }).tap();
  await choisirRucheListe(page, "1");
  await expect(page.locator(".m-visite-ruche")).toContainText("Ruche 1");
  await visiterEtEnregistrer(page);
  await expect(page.getByRole("heading", { name: "Ruche 1 enregistrée" })).toBeVisible();
  await page.reload();
  await expect(page.locator("#m-tournee")).toContainText("1 ruche sur 3");
  await page.locator("#m-visiter").tap();
  await page.getByRole("button", { name: "Visiter un rucher" }).tap();
  await page.getByRole("dialog").getByRole("button", { name: "Les Acacias" }).tap();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Ruche 1" })).toContainText("Faite");
  await choisirRucheListe(page, "2");
  await expect(page.locator(".m-visite-ruche")).toContainText("Ruche 2");
  await page.getByRole("button", { name: "Fermer la visite" }).tap();
  await expect(page.locator("#m-tournee")).toContainText("1 ruche sur 3 · ruche 2 ensuite");
  expect(erreurs).toEqual([]);
});

test("mobile.html redirige vers /app/ en gardant la recherche et l'ancre", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/mobile.html?x=1#visites`);
  await expect(page).toHaveURL(/\/app\/\?x=1#visites$/);
});

test("bouton retour Android : Ruchers revient a l'Accueil puis quitte", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await page.addInitScript(() => {
    const prefs = {};
    window.__retour = null;
    window.__quitte = 0;
    window.Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        Preferences: { get: async ({ key }) => ({ value: prefs[key] || null }), set: async ({ key, value }) => { prefs[key] = value; }, remove: async ({ key }) => { delete prefs[key]; } },
        App: { addListener: (nom, fn) => { if (nom === "backButton") window.__retour = fn; }, exitApp: () => { window.__quitte += 1; } },
      },
    };
  });
  // En natif l'API vient de config.json : on la fixe sur le serveur de test.
  await page.route("**/app/config.json", (route) => route.fulfill({ json: { defaultProfile: "local", profiles: { local: { apiBaseUrl: BASE_URL } } } }));
  const email = emailUnique("e2eretour");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await expect(page.locator('[data-onglet="ruchers"]')).toHaveAttribute("aria-current", "page");
  await page.evaluate(() => window.__retour());
  await expect(page.locator('[data-onglet="accueil"]')).toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => window.__quitte)).toBe(0);
  await page.evaluate(() => window.__retour());
  expect(await page.evaluate(() => window.__quitte)).toBe(1);
  expect(erreurs).toEqual([]);
});
