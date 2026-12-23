// Simulation d'usage par un apiculteur professionnel (plan : docs/05-qualite-et-tests.md).
// Lancement : bash scripts/linux/simulation_apiculteur.sh http://localhost:8000
// Jamais sur la beta. Les effets metier sont verifies par l'API (moins couteux
// que la lecture du DOM) ; captures limitees aux ecrans cles, en 1440 et 390 px.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");

const BASE_URL = process.env.BEEVARIUM_APP_URL || "http://127.0.0.1:18001";
const MOT_DE_PASSE = "motdepasse123";
const SORTIE = path.join(process.cwd(), "artifacts", "simulation");
const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const ANNEE = new Date().getFullYear();

const journal = [];
const note = (scenario, constat) => journal.push({ scenario, constat });

test.describe.configure({ mode: "serial" });
test.setTimeout(6 * 60 * 1000);

test.afterAll(() => {
  fs.mkdirSync(SORTIE, { recursive: true });
  const lignes = ["# Simulation apiculteur professionnel", "", `Date : ${new Date().toISOString()}`, `Cible : ${BASE_URL}`, ""];
  for (const { scenario, constat } of journal) lignes.push(`- **${scenario}** : ${constat}`);
  fs.writeFileSync(path.join(SORTIE, "journal.md"), `${lignes.join("\n")}\n`);
});

async function api(page, method, url, data) {
  const reponse = await page.request.fetch(`${BASE_URL}${url}`, { method, data });
  const corps = reponse.status() === 204 ? null : await reponse.json().catch(() => null);
  return { status: reponse.status(), corps };
}

async function capture(page, nom) {
  fs.mkdirSync(SORTIE, { recursive: true });
  await page.screenshot({ path: path.join(SORTIE, `${nom}.png`), fullPage: false });
}

const ONGLETS = { accueil: "Accueil", ruchers: "Ruchers", journal: "Journal", atelier: "Atelier" };
async function onglet(page, nom) {
  await page.locator("#m-onglets").getByText(ONGLETS[nom], { exact: true }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText(nom === "accueil" ? "Aujourd'hui" : ONGLETS[nom]);
}

async function ouvrirRucher(page, nom) {
  await onglet(page, "ruchers");
  await page.locator(".m-rucher-ligne", { hasText: nom }).click();
  await expect(page.locator("h1.m-grand-titre")).toHaveText(nom);
}

// Choix du « + » : une ruche precise (rucher puis ruche).
async function visiterRuche(page, rucher, ruche) {
  await page.locator("#m-visiter").click();
  await page.getByRole("dialog").getByRole("button", { name: "Visiter une ruche" }).click();
  await page.getByRole("dialog").getByRole("button", { name: rucher }).click();
  await page.getByRole("dialog").getByRole("button", { name: ruche, exact: true }).click();
  await expect(page.locator(".m-visite")).toBeVisible();
}
const reponse = (page, libelle, choix) => page.locator(".m-question").filter({ has: page.locator(".m-question-libelle", { hasText: libelle }) }).getByRole("button", { name: choix, exact: true }).click();
async function versEtape(page, etape) {
  await page.getByRole("button", { name: new RegExp(`Suivant : ${etape}`) }).click();
  await expect(page.locator(`.m-etape[aria-label="${etape}"] .m-etape-titre`)).toBeInViewport({ ratio: 1 });
}

// Selection de ruches dans un rucher puis action groupee (deplacer ou demonter).
async function deplacerRuche(page, ruche, cible) {
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("button", { name: "Selectionner des ruches" }).click();
  await page.locator(".m-ruche-ligne", { hasText: ruche }).click();
  await page.getByRole("button", { name: "Deplacer", exact: true }).click();
  await page.selectOption("#m-selection-cible", cible);
  await page.getByRole("button", { name: "Deplacer vers cette destination" }).click();
}

async function stock(page) {
  const lignes = (await api(page, "GET", "/materiel-atelier/stats/stock-synthetique-par-type")).corps;
  const parCle = {};
  for (const ligne of lignes) parCle[`${ligne.libelle_type_materiel.toLowerCase()}|${ligne.format_materiel}`] = ligne;
  return parCle;
}

async function ruches(page) {
  return (await api(page, "GET", "/ruches")).corps;
}

test("journee d'un apiculteur professionnel @simulation", async ({ page, context }) => {
  const erreurs = [];
  page.on("pageerror", (erreur) => erreurs.push(`pageerror ${erreur.message}`));
  // Les 401/403/409/422 refuses par le serveur sont journalises par le navigateur : seuls les autres echecs comptent.
  page.on("console", (message) => { if (message.type() === "error" && !/40[13]|Failed to load resource/.test(message.text())) erreurs.push(`console ${message.text()}`); });
  await page.setViewportSize(DESKTOP);

  const email = `simulation${Date.now()}@example.com`;
  await test.step("Compte et connexion", async () => {
    const inscription = await page.request.post(`${BASE_URL}/auth/register`, { data: { email, prenom: "Simon", password: MOT_DE_PASSE, is_premium: true } });
    expect(inscription.status()).toBe(201);
    await page.context().clearCookies();
    await page.goto(`${BASE_URL}/app/`);
    await page.fill("#m-email", email);
    await page.fill("#m-mdp", MOT_DE_PASSE);
    const debut = Date.now();
    await page.click("#m-se-connecter");
    await expect(page.locator("#m-onglets")).toBeVisible();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Aujourd'hui");
    note("Connexion", `accueil affiche en ${Date.now() - debut} ms`);
  });

  let types;
  await test.step("S1 Installation : ruchers, stock, ruche depuis le stock et achetee", async () => {
    await onglet(page, "ruchers");
    for (const [nom, biotope] of [["Les Granges", "bocage"], ["Bois Joli", "foret"]]) {
      await page.getByRole("button", { name: "Nouveau rucher" }).click();
      await page.fill("#m-rucher-nom", nom);
      await page.selectOption("#m-rucher-terrain", biotope);
      await page.getByRole("button", { name: "Creer le rucher" }).click();
      await expect(page.locator(".m-rucher-ligne", { hasText: nom })).toBeVisible();
    }
    types = Object.fromEntries((await api(page, "GET", "/references/type-materiel")).corps.map((type) => [type.libelle.toLowerCase(), type.id]));
    for (const [format, quantites] of [["dadant", { corps: 3, plancher: 3, toit: 3, cadre: 30, partition: 1 }], ["ruchette", { corps: 2, plancher: 2, toit: 2, cadre: 12 }]]) {
      for (const [libelle, quantite] of Object.entries(quantites)) {
        const ajout = await api(page, "POST", "/materiel-atelier", { ref_type_materiel_id: types[libelle], format_materiel: format, quantite_atelier: quantite, quantite_en_service: 0 });
        expect(ajout.status).toBe(201);
      }
    }
    // Ruche G01 montee depuis le stock dans l'Atelier, puis placee aux Granges.
    await page.reload();
    await onglet(page, "atelier");
    await page.getByRole("button", { name: "Ajouter une ruche a l'atelier" }).click();
    await page.fill("#m-atelier-ruche-identifiant", "G01");
    await page.selectOption("#m-atelier-ruche-format", "dadant");
    await page.fill("#m-atelier-ruche-cadres", "10");
    await page.selectOption("#m-atelier-ruche-origine", "stock");
    await page.getByRole("button", { name: "Ajouter la ruche" }).click();
    await expect(page.locator(".m-ruche-ligne", { hasText: "G01" })).toBeVisible();
    const apres = await stock(page);
    expect(apres["corps|dadant"].quantite_atelier_totale).toBe(2);
    // Cadres au format du cadre (v1.36.2) : les 12 cadres ruchette sont ranges en Dadant.
    expect(apres["cadre|ruchette"]).toBeUndefined();
    expect(apres["cadre|dadant"].quantite_atelier_totale).toBe(32);
    // Fiche restreinte d'une ruche a l'atelier : « Mettre en service » remplace « Plus d'actions ».
    await page.locator(".m-ruche-ligne", { hasText: "G01" }).click();
    await page.getByRole("button", { name: "Mettre en service" }).click();
    await page.selectOption("#m-deplacer-cible", { label: "Les Granges" });
    await page.getByRole("button", { name: "Mettre en service", exact: true }).last().click();
    await expect.poll(async () => ((await api(page, "GET", "/ruches?atelier_only=true")).corps).length).toBe(0);
    note("S1", "ruche G01 montee depuis le stock puis placee aux Granges : corps 3 -> 2, cadres Dadant 42 (30 + 12 ruchette) -> 32");

    // Le reste du cheptel est saisi par l'API : un pro ne cree pas 20 ruches a la main pour un test.
    const rucherIds = Object.fromEntries((await api(page, "GET", "/ruchers")).corps.map((rucher) => [rucher.nom, rucher.id]));
    for (let numero = 2; numero <= 12; numero += 1) {
      const creation = await api(page, "POST", "/ruches", { identifiant_personnalise: `G${String(numero).padStart(2, "0")}`, rucher_id: rucherIds["Les Granges"], is_at_atelier: false, format_ruche: "dadant", nombre_cadres: 10, reine_race: "Buckfast", reine_annee_marquage: numero % 4 === 0 ? ANNEE - 3 : ANNEE - 1 });
      expect(creation.status).toBe(201);
    }
    for (const id of ["B01", "B02", "B03", "E22"]) {
      const creation = await api(page, "POST", "/ruches", { identifiant_personnalise: id, rucher_id: rucherIds["Bois Joli"], is_at_atelier: false, format_ruche: id === "E22" ? "ruchette" : "dadant", nombre_cadres: id === "E22" ? 6 : 10 });
      expect(creation.status).toBe(201);
    }
    const achat = await api(page, "POST", "/ruches", { identifiant_personnalise: "PREP-D1", rucher_id: null, is_at_atelier: true, format_ruche: "dadant", nombre_cadres: 10, origine_materiel: "achat" });
    expect(achat.status).toBe(201);
    const stockFinal = await stock(page);
    expect(stockFinal["corps|dadant"].quantite_ruches_atelier_calculee).toBe(1);
    note("S1", `cheptel de ${(await ruches(page)).length} ruches ; ruche achetee PREP-D1 rangee montee a l'atelier comptee dans le total (ruches atelier)`);
    await page.reload();
    await onglet(page, "accueil");
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Aujourd'hui");
    await capture(page, "s1-accueil-1440");
  });

  await test.step("S2 Tournee de visites sur telephone, dont hors ligne", async () => {
    await page.setViewportSize(MOBILE);
    await page.reload();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Aujourd'hui");
    await capture(page, "s2-accueil-390");
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    for (const [ruche, bon] of [["B01", true], ["B02", false]]) {
      await visiterRuche(page, "Bois Joli", ruche);
      await reponse(page, "Reine vue", bon ? "Oui" : "Non");
      await reponse(page, "Couvain", bon ? "Normal" : "Faible");
      await versEtape(page, "Cadres");
      await versEtape(page, "Materiel");
      await versEtape(page, "Notes");
      await page.getByRole("button", { name: bon ? "4" : "2", exact: true }).click();
      await page.getByRole("button", { name: "Enregistrer la visite" }).click();
      await expect(page.getByRole("heading", { name: `Ruche ${ruche} enregistree` })).toBeVisible();
      await page.getByRole("button", { name: "Retour a la ruche" }).click();
    }
    // Hors ligne : visite de E22 avec tag et transvasement ruchette -> Dadant achete.
    await visiterRuche(page, "Bois Joli", "E22");
    await context.setOffline(true);
    const saisie = Date.now();
    await reponse(page, "Reserves", "Critique");
    await versEtape(page, "Cadres");
    await versEtape(page, "Materiel");
    await versEtape(page, "Notes");
    await page.getByRole("button", { name: "4", exact: true }).click();
    await page.getByRole("button", { name: "a nourrir", exact: true }).click();
    await page.getByRole("button", { name: "Transvasement", exact: true }).click();
    await page.locator("#m-tv-format").selectOption("dadant");
    await page.locator("#m-tv-provenance").selectOption("achat");
    await page.fill("#m-tv-transferes", "6");
    await page.fill("#m-tv-ajoutes", "4");
    await page.getByRole("button", { name: "Ajouter a la visite" }).click();
    await page.getByRole("button", { name: "Enregistrer la visite" }).click();
    await expect(page.getByRole("heading", { name: "Ruche E22 enregistree" })).toBeVisible();
    await expect(page.getByText("Hors reseau")).toBeVisible();
    await page.waitForTimeout(2000);
    await page.getByRole("button", { name: "Retour a la ruche" }).click();
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect.poll(async () => (await ruches(page)).find((ruche) => ruche.identifiant_personnalise === "E22")?.format_ruche, { timeout: 20000 }).toBe("dadant");
    const e22 = (await ruches(page)).find((ruche) => ruche.identifiant_personnalise === "E22");
    const visitesE22 = (await api(page, "GET", `/visites?ruche_id=${e22.id}`)).corps;
    expect(visitesE22).toHaveLength(1);
    const ecart = Math.abs(new Date(visitesE22[0].date_visite).getTime() - saisie);
    expect(ecart).toBeLessThan(60000);
    expect(e22.tags.map((tag) => tag.libelle)).toContain("a nourrir");
    note("S2", `visite hors ligne de E22 synchronisee une seule fois, heure de saisie conservee (ecart ${Math.round(ecart / 1000)} s), tag et transvasement ruchette -> Dadant appliques`);
  });

  await test.step("S3 Recoltes par ruche et par rucher entier", async () => {
    await page.setViewportSize(DESKTOP);
    await onglet(page, "journal");
    await page.getByRole("button", { name: "+ Recolte" }).click();
    await page.selectOption("#m-recolte-rucher", { label: "Bois Joli" });
    await page.selectOption("#m-recolte-ruche", { label: "B01" });
    await page.fill("#m-recolte-poids", "18");
    await page.getByRole("button", { name: "Enregistrer la recolte" }).click();
    await expect(page.locator(".m-journal-ligne", { hasText: "18 kg" })).toBeVisible();
    await page.getByRole("button", { name: "+ Recolte" }).click();
    await page.selectOption("#m-recolte-rucher", { label: "Les Granges" });
    await page.selectOption("#m-recolte-ruche", "");
    await page.fill("#m-recolte-poids", "120");
    let alerte = "";
    page.once("dialog", (dialogue) => { alerte = dialogue.message(); void dialogue.accept(); });
    await page.getByRole("button", { name: "Enregistrer la recolte" }).click();
    await expect.poll(() => alerte).toContain("parts egales");
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Journal");
    const parRucher = (await api(page, "GET", `/recoltes/stats/par-rucher?start_date=${ANNEE}-01-01&end_date=${ANNEE}-12-31`)).corps;
    const granges = parRucher.find((item) => item.nom_rucher === "Les Granges");
    expect(granges.poids_total_kg).toBeCloseTo(120, 1);
    note("S3", `120 kg repartis sur ${granges.total_recoltes} ruches des Granges (${(120 / granges.total_recoltes).toFixed(1)} kg chacune) : la repartition egale masque les ecarts reels entre ruches`);
  });

  await test.step("S4 Remplacement de reine depuis la fiche ruche", async () => {
    await ouvrirRucher(page, "Les Granges");
    await page.locator(".m-ruche-ligne", { hasText: "G04" }).click();
    await expect(page.locator(".m-titre-fiche")).toHaveText("Ruche G04");
    // A 1440 px la liste du rucher reste a gauche : deux boutons d'actions.
    await page.getByRole("button", { name: "Plus d'actions sur la ruche" }).click();
    await page.getByRole("button", { name: "Changer de reine" }).click();
    await page.fill("#m-reine-date", `${ANNEE}-06-15`);
    await page.selectOption("#m-reine-origine", "apport_reine_fecondee");
    await page.fill("#m-reine-race", "Carnica");
    await page.getByRole("button", { name: "Remplacer la reine" }).click();
    await expect(page.locator("#m-notices")).toContainText("Reine remplacee.");
    const g04 = (await ruches(page)).find((ruche) => ruche.identifiant_personnalise === "G04");
    const reines = (await api(page, "GET", `/ruches/${g04.id}/reines`)).corps;
    expect(reines.filter((reine) => reine.statut === "active")).toHaveLength(1);
    expect(reines.find((reine) => reine.statut === "active").race).toBe("Carnica");
    note("S4", `G04 : ancienne reine terminee, Carnica active ; historique de ${reines.length} reines`);
  });

  await test.step("S5 Transhumance et demontage", async () => {
    await ouvrirRucher(page, "Les Granges");
    await deplacerRuche(page, "G11", { label: "Bois Joli" });
    await expect(page.getByText("1 ruche deplacee.")).toBeVisible();
    const avant = await stock(page);
    await deplacerRuche(page, "G12", "demonter");
    await page.getByRole("button", { name: "Demonter", exact: true }).click();
    await expect(page.getByText("1 ruche demontee, elements remis en stock.")).toBeVisible();
    const apres = await stock(page);
    expect(apres["corps|dadant"].quantite_atelier_totale).toBe(avant["corps|dadant"].quantite_atelier_totale + 1);
    expect(apres["cadre|dadant"].quantite_atelier_totale).toBe(avant["cadre|dadant"].quantite_atelier_totale + 10);
    const liste = await ruches(page);
    expect(liste.some((ruche) => ruche.identifiant_personnalise === "G12")).toBe(false);
    expect(liste.find((ruche) => ruche.identifiant_personnalise === "G11").rucher_nom || "").not.toBe("Les Granges");
    note("S5", "G11 transhumee vers Bois Joli ; G12 demontee : +1 corps, +10 cadres en stock, ruche sortie de la liste, historique conserve");
  });

  await test.step("S6 Modification puis suppression d'un rucher", async () => {
    await onglet(page, "ruchers");
    await page.getByRole("button", { name: "Nouveau rucher" }).click();
    await page.fill("#m-rucher-nom", "Rucher provisoire");
    await page.getByRole("button", { name: "Creer le rucher" }).click();
    await ouvrirRucher(page, "Rucher provisoire");
    await page.getByRole("button", { name: "Plus d'actions" }).click();
    await page.getByRole("button", { name: "Modifier le rucher" }).click();
    await page.fill("#m-rucher-latitude", "45.75");
    await page.fill("#m-rucher-longitude", "4.85");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Rucher provisoire");
    const provisoire = (await api(page, "GET", "/ruchers")).corps.find((rucher) => rucher.nom === "Rucher provisoire");
    expect(provisoire.latitude).toBe(45.75);
    await page.getByRole("button", { name: "Plus d'actions" }).click();
    await page.getByRole("button", { name: "Modifier le rucher" }).click();
    await page.getByRole("button", { name: "Supprimer le rucher" }).click();
    await page.getByRole("button", { name: "Supprimer definitivement" }).click();
    await expect(page.locator(".m-rucher-ligne", { hasText: "Rucher provisoire" })).toHaveCount(0);
    note("S6", "rucher vide modifie (coordonnees) puis supprime avec simple confirmation");
  });

  await test.step("S7 Statistiques : saison, ruche, saison derniere", async () => {
    await onglet(page, "accueil");
    await page.getByRole("button", { name: "Voir les statistiques" }).click();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Statistiques");
    await expect(page.locator("#m-stat-miel")).toContainText("138.0 kg");
    await capture(page, "s7-statistiques-1440");
    // La fiche d'une ruche (visite de B02 : reine non vue, couvain faible, note 2).
    await ouvrirRucher(page, "Bois Joli");
    await page.locator(".m-ruche-ligne", { hasText: "B02" }).click();
    await expect(page.locator(".m-titre-fiche")).toHaveText("Ruche B02");
    await capture(page, "s7-fiche-ruche-1440");
    // L'onglet Accueil garde sa pile : on y retrouve les Statistiques.
    await page.locator("#m-onglets").getByText("Accueil", { exact: true }).click();
    await expect(page.locator("h1.m-grand-titre")).toHaveText("Statistiques");
    await page.selectOption("#m-stat-periode", "derniere");
    await expect(page.locator("#m-stat-miel")).toHaveText("0.0 kg");
    await page.getByRole("button", { name: "Retour" }).click();
    note("S7", "miel saison = 138 kg (18 + 120), saison derniere = 0 kg");
  });

  await test.step("S8 Ruches a surveiller", async () => {
    const cheptel = (await api(page, "GET", "/statistiques/cheptel")).corps;
    const motifs = cheptel.ruches_a_surveiller.map((entree) => `${entree.identifiant_personnalise} (${entree.motifs.join(", ")})`);
    expect(cheptel.ruches_a_surveiller.some((entree) => entree.identifiant_personnalise === "B02")).toBe(true);
    await onglet(page, "accueil");
    await expect(page.locator(".m-surveiller", { hasText: "B02" })).toBeVisible();
    note("S8", `${cheptel.ruches_a_surveiller.length} ruches a surveiller : ${motifs.slice(0, 6).join(" ; ")}`);
  });

  await test.step("S9 Navigation et rendu mobile", async () => {
    await page.setViewportSize(MOBILE);
    await onglet(page, "accueil");
    await capture(page, "s9-accueil-390");
    await onglet(page, "atelier");
    await capture(page, "s9-atelier-390");
    const debordement = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    note("S9", `Atelier 390 px : ${debordement ? "debordement horizontal" : "aucun debordement"} ; l'onglet actif n'est pas conserve au rechargement (Accueil)`);
  });

  note("Erreurs", erreurs.length ? erreurs.slice(0, 10).join(" | ") : "aucune erreur JavaScript ni console");
  expect(erreurs).toEqual([]);
});
