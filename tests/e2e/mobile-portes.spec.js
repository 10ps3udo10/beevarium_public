// Parcours portes de l'ancien client (parcours.spec.js) vers l'interface unique : compte, CSP, hors ligne,
// ruchers, visites, stock. Chaque test reprend le resultat verifie par son test d'origine.
const { test, expect } = require("@playwright/test");
const { BASE_URL, MOT_DE_PASSE, VUE_MOBILE, collecterErreurs, creerCompte, emailUnique, preparerCompte, seConnecter, verifierOnglets } = require("./aides-mobile");

test.use(VUE_MOBILE);

const onglet = (page, nom) => page.locator("#m-onglets").getByText(nom, { exact: true });
async function ouvrirOnglet(page, nom) {
  await onglet(page, nom).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText(nom === "Accueil" ? "Aujourd'hui" : nom);
}
async function ouvrirRucher(page, nom) {
  await ouvrirOnglet(page, "Ruchers");
  await page.locator(".m-rucher-ligne", { hasText: nom }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText(nom);
}
const compteBoisJoli = async (page, prefixe, ruches = ["R17", "E22"]) => {
  const contexte = await preparerCompte(page, prefixe, { rucher: "Bois Joli", ruches });
  await contexte.api.put(`/ruchers/${contexte.rucher.id}`, { nom: "Bois Joli", latitude: 45.9, longitude: 3.9, type_terrain: "plaine", statut_activite: "actif", statut_peuplement: "peuple" });
  return contexte;
};
// Visite de la ruche choisie par le « + » : ruche -> rucher -> ruche.
async function choisirRuche(page, rucher, ruche) {
  await page.locator("#m-visiter").click();
  await page.getByRole("dialog").getByRole("button", { name: "Visiter une ruche" }).click();
  await page.getByRole("dialog").getByRole("button", { name: rucher }).click();
  await page.getByRole("dialog").getByRole("button", { name: ruche, exact: true }).click();
  await expect(page.locator(".m-visite")).toBeVisible();
}
async function versNotes(page) {
  for (const etape of ["Cadres", "Matériel", "Notes"]) {
    await page.getByRole("button", { name: new RegExp(`Suivant : ${etape}`) }).click();
    await expect(page.locator(`.m-etape[aria-label="${etape}"] .m-etape-titre`)).toBeInViewport({ ratio: 1 });
  }
}
const copiesLecture = (page) => page.evaluate(() => new Promise((resolve) => {
  const request = indexedDB.open("beevarium-lecture", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("reponses", { keyPath: "path" });
  request.onsuccess = () => {
    const count = request.result.transaction("reponses").objectStore("reponses").count();
    count.onsuccess = () => { request.result.close(); resolve(count.result); };
  };
}));

// --- Connexion et inscription -------------------------------------------------------------

test("un testeur cree son compte depuis l'ecran de connexion @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await page.goto(`${BASE_URL}/app/`);
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await page.fill("#m-prenom", "Testeur");
  await page.fill("#m-email-inscription", emailUnique("e2einscription"));
  await page.fill("#m-mdp-inscription", MOT_DE_PASSE);
  // Sans la case des conditions, le compte n'est pas cree et le formulaire reste affiche.
  await page.click("#m-creer-compte");
  await expect(page.locator("#m-conditions")).toHaveJSProperty("validity.valueMissing", true);
  await expect(page.locator("#m-creer-compte")).toBeVisible();
  await expect(page.locator("#m-onglets")).toBeHidden();
  await page.check("#m-conditions");
  await page.click("#m-creer-compte");
  await verifierOnglets(page);
  await expect(page.locator("#m-connexion")).toBeHidden();
  expect(erreurs).toEqual([]);
});

test("le lien direct #inscription ouvre la creation de compte, une seule fois @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await page.goto(`${BASE_URL}/app/#inscription`);
  await expect(page.getByRole("heading", { name: "Créer un compte" })).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
  await page.getByRole("button", { name: "J'ai déjà un compte" }).click();
  await expect(page.locator("#m-se-connecter")).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("le lien #inscription n'interrompt pas une session ouverte", async ({ page }) => {
  const email = emailUnique("e2elien");
  await creerCompte(page, email);
  await seConnecter(page, email);
  await verifierOnglets(page);
  await page.goto("about:blank");
  await page.goto(`${BASE_URL}/app/#inscription`);
  await verifierOnglets(page);
  await expect(page.locator("#m-connexion")).toBeHidden();
});

test("l'application est installable : manifeste et icones servis", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/`);
  const adresse = await page.locator('link[rel="manifest"]').evaluate((l) => l.href);
  const reponse = await page.request.get(adresse);
  expect(reponse.headers()["content-type"]).toContain("application/manifest+json");
  const manifeste = await reponse.json();
  expect(manifeste.display).toBe("standalone");
  const apple = await page.locator('link[rel="apple-touch-icon"]').evaluate((l) => l.href);
  const icones = [...manifeste.icons.map((i) => ({ src: new URL(i.src, adresse).href, taille: parseInt(i.sizes, 10) })), { src: apple, taille: 180 }];
  for (const { src, taille } of icones) {
    const largeur = await page.evaluate(async (url) => { const i = new Image(); i.src = url; await i.decode(); return i.naturalWidth; }, src);
    expect(largeur).toBe(taille);
  }
});

test("l'inscription ouverte pendant un demarrage lent reste affichee", async ({ page }) => {
  // Reseau lent : /auth/me repond apres 1,5 s ; aucun ecran de connexion avant, puis l'inscription tient.
  await page.route("**/auth/me", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  const reponse = page.waitForResponse("**/auth/me");
  await page.goto(`${BASE_URL}/app/`);
  await expect(page.locator("#m-connexion")).toBeHidden();
  await reponse;
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await expect(page.getByRole("heading", { name: "Créer un compte" })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator("#m-creer-compte")).toBeVisible();
});

test("l'oeil affiche puis masque le mot de passe", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/`);
  await page.fill("#m-mdp", "secret-visible");
  const oeil = page.locator("#m-connexion .m-oeil");
  await oeil.click();
  await expect(page.locator("#m-mdp")).toHaveAttribute("type", "text");
  await expect(oeil).toHaveAttribute("aria-pressed", "true");
  await oeil.click();
  await expect(page.locator("#m-mdp")).toHaveAttribute("type", "password");
  await expect(oeil).toHaveAttribute("aria-pressed", "false");
});

test("la connexion par touche Entree fonctionne", async ({ page }) => {
  const email = emailUnique("e2eenter");
  await creerCompte(page, email);
  await page.goto(`${BASE_URL}/app/`);
  await page.fill("#m-email", email);
  await page.fill("#m-mdp", MOT_DE_PASSE);
  await page.press("#m-mdp", "Enter");
  await verifierOnglets(page);
});

test("aucune violation de CSP en parcourant les onglets (styles sans unsafe-inline)", async ({ page }) => {
  // Audit A6 : la CSP n'autorise plus les styles en ligne ; une barre de graphique posee autrement
  // que par le CSSOM serait bloquee silencieusement.
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.__cspViolations.push(`${event.violatedDirective} ${event.sourceFile || ""}:${event.lineNumber || ""}`);
    });
  });
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await compteBoisJoli(page, "e2ecsp");
  await api.post("/visites", { ruche_id: ruches[0].id, source_saisie: "manuelle", statut_validation: "valide", note_ruche: 4, etat_couvain: "normal" });
  await api.post("/recoltes", { ruche_id: ruches[0].id, visite_ruche_id: null, poids_miel_kg: 5 });
  await page.reload();
  await verifierOnglets(page);
  for (const nom of ["Ruchers", "Journal", "Atelier", "Accueil"]) await ouvrirOnglet(page, nom);
  await page.getByRole("button", { name: "Voir les statistiques" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Statistiques");
  await expect(page.locator(".m-stat-remplissage").first()).toHaveAttribute("style", /width:/);
  await expect(page.locator(".m-stat-pile i").first()).toHaveAttribute("style", /height:/);
  expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
  expect(erreurs).toEqual([]);
});

// --- Navigation et ruchers ----------------------------------------------------------------

test("la creation d'une ruche tient quand la liste des ruches du rucher arrive tard", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await compteBoisJoli(page, "e2erucheretard");
  await ouvrirOnglet(page, "Ruchers");
  let liberer;
  const attente = new Promise((resolve) => { liberer = resolve; });
  await page.route("**/ruches?rucher_id=*", async (route) => { await attente; await route.continue(); });
  await page.locator(".m-rucher-ligne", { hasText: "Bois Joli" }).click();
  // Le rucher n'est affiche qu'avec ses ruches : rien d'ouvert ni de casse pendant l'attente.
  await expect(page.locator(".m-ruche-ligne")).toHaveCount(0);
  liberer();
  await expect(page.locator(".m-ruche-ligne", { hasText: "R17" })).toBeVisible();
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Nouvelle ruche" }).click();
  await expect(page.getByRole("heading", { name: "Nouvelle ruche" })).toBeVisible();
  await page.fill("#m-ruche-identifiant", "LENT-01");
  await page.getByRole("button", { name: "Créer la ruche" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Bois Joli");
  await expect(page.locator(".m-ruche-ligne", { hasText: "LENT-01" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("le detail du rucher reste dans son onglet", async ({ page }) => {
  await compteBoisJoli(page, "e2eonglet");
  await ouvrirRucher(page, "Bois Joli");
  for (const nom of ["Journal", "Atelier"]) {
    await ouvrirOnglet(page, nom);
    await expect(page.locator(".m-ruche-ligne")).toHaveCount(0);
    await expect(page.locator("h1.m-grand-titre")).not.toHaveText("Bois Joli");
  }
  // L'onglet Ruchers garde son detail ouvert.
  await onglet(page, "Ruchers").click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Bois Joli");
});

test("Nouvelle recolte s'ouvre depuis le Journal sans ruche choisie", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await compteBoisJoli(page, "e2erecolte");
  await ouvrirOnglet(page, "Journal");
  await page.getByRole("button", { name: "+ Récolte" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Nouvelle récolte");
  await expect(page.locator("#m-recolte-ruche")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Supprimer la récolte" })).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("l'actualisation conserve l'onglet actif", async ({ page }) => {
  await compteBoisJoli(page, "e2eonglethash");
  await ouvrirOnglet(page, "Journal");
  await page.reload();
  await verifierOnglets(page);
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Journal");
});

// --- Hors ligne ---------------------------------------------------------------------------

test("des tags choisis hors ligne sont poses a la synchronisation", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await compteBoisJoli(page, "e2etagoffline");
  await choisirRuche(page, "Bois Joli", "E22");
  await context.setOffline(true);
  // Les propositions de tags viennent des observations : reine non vue, reserves critiques.
  const reponse = (libelle, choix) => page.locator(".m-question").filter({ has: page.locator(".m-question-libelle", { hasText: libelle }) }).getByRole("button", { name: choix }).click();
  await reponse("Reine vue", "Non");
  await reponse("Réserves", "Critique");
  await versNotes(page);
  await page.getByRole("button", { name: "3", exact: true }).click();
  // Plusieurs tags d'un coup, choisis dans les propositions.
  for (const tag of ["à nourrir", "reine non vue"]) await page.getByRole("button", { name: tag, exact: true }).click();
  await expect(page.getByRole("button", { name: "à nourrir", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Enregistrer la visite" }).click();
  await expect(page.getByText("Hors réseau")).toBeVisible();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  const e22 = ruches.find((r) => r.identifiant_personnalise === "E22");
  await expect.poll(async () => (await api.get(`/ruches/${e22.id}/tags`)).map((t) => t.libelle).sort(), { timeout: 15000 })
    .toEqual(expect.arrayContaining(["a nourrir", "reine non vue"]));
  expect(erreurs.filter((e) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(e))).toEqual([]);
});

test("une ruche deja ouverte se relit hors ligne", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  await compteBoisJoli(page, "e2electurehorsligne");
  await ouvrirRucher(page, "Bois Joli");
  for (const ruche of ["E22", "R17"]) {
    await page.locator(".m-ruche-ligne", { hasText: ruche }).click();
    await expect(page.locator(".m-titre-fiche")).toHaveText(`Ruche ${ruche}`);
    await page.goBack();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Bois Joli");
  }
  await context.setOffline(true);
  await page.locator(".m-ruche-ligne", { hasText: "E22" }).click();
  await expect(page.locator(".m-titre-fiche")).toHaveText("Ruche E22");
  await expect(page.getByText("aucune copie de cet écran")).toHaveCount(0);
  await context.setOffline(false);
  expect(erreurs.filter((e) => !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(e))).toEqual([]);
});

test("la deconnexion vide les copies hors ligne", async ({ page }) => {
  await compteBoisJoli(page, "e2electurevidage");
  await ouvrirRucher(page, "Bois Joli");
  await page.locator(".m-ruche-ligne", { hasText: "E22" }).click();
  await expect(page.locator(".m-titre-fiche")).toHaveText("Ruche E22");
  await expect.poll(() => copiesLecture(page)).toBeGreaterThan(0);
  await page.click("#m-profil");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page.locator("#m-email")).toBeVisible();
  await expect.poll(() => copiesLecture(page)).toBe(0);
});

test("cocher des ruches ne decale pas la liste sous le doigt", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const noms = Array.from({ length: 12 }, (_, i) => `M${String(i + 1).padStart(2, "0")}`);
  await compteBoisJoli(page, "e2ecochemobile", noms);
  await ouvrirRucher(page, "Bois Joli");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Sélectionner des ruches" }).click();
  // Safari iOS n'a pas d'ancrage du defilement : on le coupe pour reproduire (feuille construite : la CSP refuse <style>).
  await page.evaluate(() => {
    const feuille = new CSSStyleSheet();
    feuille.replaceSync("* { overflow-anchor: none !important; }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, feuille];
  });
  for (const nom of ["M03", "M04"]) {
    const ligne = page.locator(".m-ruche-ligne", { hasText: nom });
    await ligne.scrollIntoViewIfNeeded();
    const avant = (await ligne.boundingBox()).y;
    await ligne.click();
    await expect(ligne).toHaveAttribute("aria-pressed", "true");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
    expect(Math.abs((await ligne.boundingBox()).y - avant)).toBeLessThan(2);
  }
  await expect(page.getByText("2 ruches sélectionnées")).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("modifier un rucher garde ses ruches, ses coordonnees et change le type", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, rucher } = await compteBoisJoli(page, "e2erucheredit");
  await page.reload();
  await ouvrirRucher(page, "Bois Joli");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Modifier le rucher" }).click();
  await expect(page.locator("#m-rucher-latitude")).toHaveValue("45.9");
  await page.fill("#m-rucher-nom", "Bois Joli Haut");
  await page.selectOption("#m-rucher-terrain", "foret");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText("Bois Joli Haut");
  await expect(page.locator(".m-ruche-ligne", { hasText: "R17" })).toBeVisible();
  const apres = await api.get(`/ruchers/${rucher.id}`);
  expect(apres).toMatchObject({ nom: "Bois Joli Haut", latitude: 45.9, type_terrain: "foret" });
  expect(await api.get(`/ruches?rucher_id=${rucher.id}`)).toHaveLength(2);
  expect(erreurs).toEqual([]);
});

// --- Visites ------------------------------------------------------------------------------

test("le choix rucher puis ruche enregistre la visite", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await compteBoisJoli(page, "e2evisitscope");
  await page.locator("#m-visiter").click();
  await page.getByRole("dialog").getByRole("button", { name: "Visiter une ruche" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Bois Joli" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "R17", exact: true }).click();
  await expect(page.locator(".m-visite-ruche")).toContainText("R17");
  await page.locator('.m-etape[aria-label="Colonie"]').getByRole("button", { name: "Normal" }).click();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ruche R17 enregistrée" })).toBeVisible();
  expect(await api.get(`/visites?ruche_id=${ruches[0].id}`)).toHaveLength(1);
  await page.getByRole("button", { name: "Retour à la ruche" }).click();
  await ouvrirOnglet(page, "Journal");
  await expect(page.locator(".m-journal-ligne").filter({ hasText: "R17" })).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("une visite avec seulement une note libre, puis la note modifiee, sans HTML rendu", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await compteBoisJoli(page, "e2evisitnote");
  await choisirRuche(page, "Bois Joli", "R17");
  await versNotes(page);
  await page.fill("#m-visite-note-texte", "  Essaim calme, miellee de tilleul  ");
  await page.getByRole("button", { name: "Enregistrer la visite" }).click();
  await expect(page.getByRole("heading", { name: "Ruche R17 enregistrée" })).toBeVisible();
  await page.getByRole("button", { name: "Retour à la ruche" }).click();
  await ouvrirOnglet(page, "Journal");
  const ligne = page.locator(".m-journal-ligne").filter({ hasText: "R17" });
  await expect(ligne.locator(".m-note-texte")).toHaveText("Essaim calme, miellee de tilleul");
  await ligne.click();
  await expect(page.locator("#m-cv-note-texte")).toHaveValue("Essaim calme, miellee de tilleul");
  await page.fill("#m-cv-note-texte", "Reine vue <b>marquee</b>");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Visite modifiée.")).toBeVisible();
  await ouvrirOnglet(page, "Journal");
  const apres = page.locator(".m-journal-ligne").filter({ hasText: "R17" });
  await expect(apres.locator(".m-note-texte")).toHaveText("Reine vue <b>marquee</b>");
  await expect(apres.locator("b")).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

async function mettreEnConflit(page, api, ruche, noteLocale) {
  const existante = await api.post("/visites", { ruche_id: ruche.id, source_saisie: "manuelle", statut_validation: "valide", note_ruche: 4, note_texte: "Serveur calme" });
  await page.evaluate(async ({ visiteId, note, rucheId }) => {
    const { updateOfflineOperation } = await import("/app/js/noyau/file-visites.js");
    const { synchroniserVisites } = await import("/app/js/noyau/file-visites.js");
    const { state } = await import("/app/js/state.js");
    await updateOfflineOperation({ operation_id: crypto.randomUUID(), entity_type: "visite_ruche", operation: "update", entity_id: visiteId,
      payload: { ruche_id: rucheId, note_ruche: 3, note_texte: note }, created_at: new Date(Date.now() - 60000).toISOString(), status: "pending",
      user_id: state.userId || null, client_base_updated_at: "2000-01-01T00:00:00+00:00" });
    await synchroniserVisites({ surEtat: () => {}, surConflit: () => {}, surMessage: () => {} });
  }, { visiteId: existante.id, note: noteLocale, rucheId: ruche.id });
  await page.reload();
  await verifierOnglets(page);
  await expect(page.getByRole("heading", { name: "Mes ruchers" })).toBeVisible();
  await page.getByRole("button", { name: /1 visite non envoyée/ }).click();
  return page.getByRole("dialog", { name: "Visites non envoyées" });
}

test("le bandeau des visites non envoyees apparait apres un rechargement", async ({ page }) => {
  const { api, ruches } = await compteBoisJoli(page, "e2econflitbandeau");
  await mettreEnConflit(page, api, ruches[0], "Locale");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Mes ruchers" })).toBeVisible();
  await expect(page.getByRole("button", { name: /1 visite non envoyée/ })).toBeVisible();
});

test("le conflit de synchronisation montre la note locale sans HTML", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await compteBoisJoli(page, "e2econflitnote");
  const panneau = await mettreEnConflit(page, api, ruches[0], "Locale <b>gras</b>");
  await expect(panneau).toContainText("Modifiée sur le serveur depuis votre saisie");
  await expect(panneau).toContainText("Locale <b>gras</b>");
  await expect(panneau.locator("b")).toHaveCount(0);
  // Le navigateur journalise lui-meme le 409 attendu du conflit.
  expect(erreurs.filter((e) => !/status of 409/.test(e))).toEqual([]);
});

test("le conflit de synchronisation montre aussi la note du serveur", async ({ page }) => {
  const { api, ruches } = await compteBoisJoli(page, "e2econflitserveur");
  const panneau = await mettreEnConflit(page, api, ruches[0], "Locale <b>gras</b>");
  await expect(panneau).toContainText("Note sur le serveur : Serveur calme");
  await expect(panneau).toContainText("Votre note : Locale <b>gras</b>");
});

// --- Atelier ------------------------------------------------------------------------------

const typeMateriel = async (api, libelle) => (await api.get("/references/type-materiel")).find((t) => t.libelle === libelle);
const carteCorps = (page) => page.locator(".m-stock-carte").filter({ hasText: "Corps" }).filter({ hasText: "Dadant" });

test("modifier un stock avec - retire sans creer de doublon", async ({ page }) => {
  // Retour beta : "Modifier" creait une nouvelle ligne, un retrait devenait un ajout.
  const erreurs = collecterErreurs(page);
  const { api } = await compteBoisJoli(page, "e2estockedit", []);
  const corps = await typeMateriel(api, "Corps");
  await api.post("/materiel-atelier", { ref_type_materiel_id: corps.id, modele: null, format_materiel: "dadant", quantite_atelier: 5, quantite_en_service: 0 });
  await page.reload();
  await ouvrirOnglet(page, "Atelier");
  await expect(carteCorps(page)).toContainText("5 en stock");
  await carteCorps(page).getByRole("button", { name: "Ajuster" }).click();
  await expect(page.locator(".m-stepper-valeur")).toHaveText("5");
  await page.getByRole("button", { name: "Retirer une unité" }).click();
  await page.getByRole("button", { name: "Retirer une unité" }).click();
  await expect(page.locator(".m-stepper-valeur")).toHaveText("3");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Stock mis à jour.")).toBeVisible();
  await expect(carteCorps(page)).toContainText("3 en stock");
  await expect(carteCorps(page)).toHaveCount(1);
  expect((await api.get("/materiel-atelier")).filter((m) => m.ref_type_materiel_id === corps.id)).toHaveLength(1);
  expect(erreurs).toEqual([]);
});

test("un materiel a 0 partout n'apparait plus dans l'Atelier, puis revient sans doublon", async ({ page }) => {
  // Retour testeur 2026-10-28 : "Grille a reine · Ruchette 0 en service 0 en stock 0 total" est inutile.
  const erreurs = collecterErreurs(page);
  const { api } = await compteBoisJoli(page, "e2estockzero", []);
  const [corps, toit] = [await typeMateriel(api, "Corps"), await typeMateriel(api, "Toit")];
  await api.post("/materiel-atelier", { ref_type_materiel_id: corps.id, modele: null, format_materiel: "dadant", quantite_atelier: 1, quantite_en_service: 0 });
  await api.post("/materiel-atelier", { ref_type_materiel_id: toit.id, modele: null, format_materiel: "dadant", quantite_atelier: 2, quantite_en_service: 0 });
  await page.reload();
  await ouvrirOnglet(page, "Atelier");
  await expect(carteCorps(page)).toContainText("1 en stock");
  await carteCorps(page).getByRole("button", { name: "Ajuster" }).click();
  await page.getByRole("button", { name: "Retirer une unité" }).click();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("Stock mis à jour.")).toBeVisible();
  await expect(carteCorps(page)).toHaveCount(0);
  await expect(page.locator(".m-stock-carte").filter({ hasText: "Toit" })).toContainText("2 en stock");
  // Reajouter le meme type et format reutilise la ligne existante, sans doublon.
  await page.getByRole("button", { name: "Ajouter du matériel" }).click();
  await page.selectOption("#m-materiel-type", { label: "Corps" });
  await page.selectOption("#m-materiel-format", "dadant");
  await page.fill("#m-materiel-quantite", "3");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(carteCorps(page)).toHaveCount(1);
  await expect(carteCorps(page)).toContainText("3 en stock");
  expect((await api.get("/materiel-atelier")).filter((m) => m.ref_type_materiel_id === corps.id)).toHaveLength(1);
  expect(erreurs).toEqual([]);
});

test("demonter une ruche remet son corps et ses cadres en stock", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const email = emailUnique("e2edemontage");
  await creerCompte(page, email);
  const api = await require("./aides-mobile").clientApi(page, email);
  const rucher = await require("./aides-mobile").creerRucher(api, "Bois Joli");
  await require("./aides-mobile").creerRuche(api, rucher.id, "R17", { format_ruche: "dadant", nombre_cadres: 10 });
  await seConnecter(page, email);
  await verifierOnglets(page);
  await ouvrirRucher(page, "Bois Joli");
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Sélectionner des ruches" }).click();
  await page.locator(".m-ruche-ligne", { hasText: "R17" }).click();
  await page.getByRole("button", { name: "Déplacer", exact: true }).click();
  await page.selectOption("#m-selection-cible", "demonter");
  await page.getByRole("button", { name: "Déplacer vers cette destination" }).click();
  await page.getByRole("button", { name: "Démonter", exact: true }).click();
  await expect(page.getByText("1 ruche démontée, éléments remis en stock.")).toBeVisible();
  await expect(page.locator(".m-ruche-ligne")).toHaveCount(0);
  await ouvrirOnglet(page, "Atelier");
  await expect(carteCorps(page)).toContainText("1 en stock");
  const cadre = await typeMateriel(api, "Cadre");
  const stock = await api.get("/materiel-atelier/stats/stock-synthetique-par-type");
  expect(Number(stock.find((s) => s.ref_type_materiel_id === cadre.id && s.format_materiel === "dadant")?.quantite_atelier_totale || 0)).toBe(10);
  expect(erreurs).toEqual([]);
});

// --- Accessibilite ------------------------------------------------------------------------

// Garde-fou accessibilite (R13) : quelques regles critiques, sans dependance.
const champsSansNom = (page) => page.evaluate(() => [...document.querySelectorAll("input:not([type=hidden]), select, textarea")]
  .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().width > 0)
  .filter((e) => !e.labels.length && !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby") && !e.title)
  .map((e) => e.id || e.name || e.tagName));

test("accessibilite : langue, libelles des champs, panneaux et pages titres", async ({ page }) => {
  await page.goto(`${BASE_URL}/app/`);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator("#m-se-connecter")).toBeVisible();
  expect(await champsSansNom(page)).toEqual([]);

  await compteBoisJoli(page, "e2ea11y");
  await ouvrirRucher(page, "Bois Joli");
  expect(await champsSansNom(page)).toEqual([]);
  await choisirRuche(page, "Bois Joli", "R17");
  await expect(page.locator("h1")).toHaveCount(1);
  expect(await champsSansNom(page)).toEqual([]);
  await versNotes(page);
  expect(await champsSansNom(page)).toEqual([]);
  await page.reload();
  await verifierOnglets(page);

  // Chaque panneau a un nom accessible et un titre ; chaque page un titre de premier niveau.
  await page.click("#m-profil");
  await expect(page.getByRole("dialog")).toHaveAttribute("aria-label", /\S/);
  await expect(page.getByRole("dialog").getByRole("heading").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  for (const nom of ["Accueil", "Ruchers", "Journal", "Atelier"]) {
    await onglet(page, nom).click();
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await champsSansNom(page)).toEqual([]);
  }
});

// Ratio de contraste WCAG entre la couleur du texte et le fond effectif (premier ancetre non transparent).
const ratioContraste = (page, selecteur) => page.locator(selecteur).first().evaluate((noeud) => {
  const rgb = (c) => c.match(/[\d.]+/g).map(Number);
  const lum = ([r, v, b]) => [r, v, b].map((x) => (x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
  let fond = noeud;
  while (fond && (rgb(getComputedStyle(fond).backgroundColor)[3] ?? 1) === 0) fond = fond.parentElement;
  const [a, b] = [lum(rgb(getComputedStyle(noeud).color)), lum(rgb(fond ? getComputedStyle(fond).backgroundColor : "rgb(255,255,255)"))].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
});

test("accessibilite : contraste du detail des lignes de rucher sur fond sauge", async ({ page }) => {
  await compteBoisJoli(page, "e2econtraste");
  await ouvrirOnglet(page, "Ruchers");
  expect(await ratioContraste(page, ".m-rucher-ligne span")).toBeGreaterThanOrEqual(4.5);
});

test.describe("grand ecran", () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test("accessibilite : un seul h1 sur la fiche ruche a deux colonnes", async ({ page }) => {
    await compteBoisJoli(page, "e2eh1large");
    await ouvrirOnglet(page, "Ruchers");
    await page.locator(".m-rucher-ligne", { hasText: "Bois Joli" }).click();
    await page.locator(".m-ruche-ligne", { hasText: "R17" }).click();
    await expect(page.locator(".m-col-detail h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
  });
});

// Les cles sont sans accents, l'affichage francais les retablit (js/i18n/fr.js) ; l'API garde les valeurs brutes.
test("en francais l'affichage est accentue, l'API garde le tag brut @critical", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await page.goto(`${BASE_URL}/app/`);
  await expect(page.getByRole("button", { name: "Créer un compte", exact: true })).toBeVisible();
  const { api, ruches: [ruche] } = await preparerCompte(page, "e2eaccents", { ruches: ["R1"] });
  await api.post(`/ruches/${ruche.id}/tags`, { libelle: "a surveiller" });
  await page.reload();
  await ouvrirRucher(page, "Les Acacias");
  await expect(page.locator(".m-tag", { hasText: "à surveiller" }).first()).toBeVisible();
  const relu = await api.get(`/ruches/${ruche.id}`);
  expect(relu.tags.map((tag) => tag.libelle)).toContain("a surveiller");
  expect(erreurs).toEqual([]);
});
