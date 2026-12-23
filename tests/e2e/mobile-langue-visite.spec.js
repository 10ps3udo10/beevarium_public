// Visite et file hors ligne en anglais : textes traduits, valeurs envoyees au serveur identiques au francais.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);
test.use({ locale: "en-US" });

const CAPTURE = "/private/tmp/claude-501/s/257433979837/scratchpad/trc";
const question = (page, libelle) => page.locator(".m-question").filter({ has: page.locator(".m-question-libelle", { hasText: libelle }) });
// Les choix Oui/Non et les etapes sont designes par position : leurs libelles generiques viennent de commun.js.
const ouvrirVisite = (page, rucheId) => page.evaluate(async (id) => (await import("/app/js/mobile/routeur.js")).pousser("visite", { rucheId: id }), rucheId);
// Le double appui pendant le defilement est ignore par l'application : on attend le libelle de l'etape suivante.
const suivant = (page, attendu) => expect(async () => { await page.locator(".m-suivant").tap(); await expect(page.locator(".m-suivant")).toHaveText(attendu, { timeout: 1500 }); }).toPass({ timeout: 10000 });
const fileVisites = (page) => page.evaluate(async () => (await (await import("/app/js/noyau/file-visites.js")).listOfflineOperations()).length);

test("visite saisie en anglais : memes valeurs enregistrees qu'en francais", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "lvis", { ruches: ["R5"] });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await ouvrirVisite(page, ruches[0].id);
  await expect(page.locator(".m-visite")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hive R5" })).toBeVisible();
  await expect(page.getByText("First visit: nothing is pre-filled.")).toBeVisible();
  await question(page, "Queen seen").locator(".m-choix").nth(0).tap();
  await question(page, "Eggs").locator(".m-choix").nth(0).tap();
  await question(page, "Brood").getByRole("button", { name: "Normal" }).tap();
  await question(page, "Stores").getByRole("button", { name: "Adequate" }).tap();
  await question(page, "Queen cells").locator(".m-choix").nth(0).tap();
  await question(page, "Action on cells").getByRole("button", { name: "Some destroyed" }).tap();
  await page.screenshot({ path: `${CAPTURE}/visite-en-etape1.png` });
  await suivant(page, "Next: Equipment →");
  await expect(page.getByRole("button", { name: "Add a brood frame" })).toBeVisible();
  await page.getByRole("button", { name: "Add a brood frame" }).tap();
  await suivant(page, "Next: Notes →");
  await expect(page.getByText("Tap an item to mark it present or absent.")).toBeVisible();
  await suivant(page, "Save visit");
  await page.locator("#m-visite-note-texte").fill("Cellules vues, une detruite");
  await page.screenshot({ path: `${CAPTURE}/visite-en-etape4.png` });
  await page.locator(".m-enregistrer").tap();
  await expect(page.getByRole("heading", { name: "Hive R5 saved" })).toBeVisible();
  const [v] = await api.get(`/visites?ruche_id=${ruches[0].id}`);
  expect(v).toMatchObject({
    reine_vue: true, presence_ponte: true, etat_couvain: "normal", reserves_nourriture: "correct", nombre_cadres_couvain: 1,
    cellules_royales: true, action_cellules_royales: "destruction_partielle", note_texte: "Cellules vues, une detruite",
  });
  // Le tag part en francais, seul l'affichage est traduit.
  expect((await api.get(`/ruches/${ruches[0].id}/tags`)).map((t) => t.libelle)).toContain("cellules royales");
  expect(erreurs).toEqual([]);
});

test("visite hors ligne puis synchronisation : messages en anglais", async ({ page, context }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "lvoff", { ruches: ["R5", "R6"] });
  await ouvrirVisite(page, ruches[0].id);
  await expect(page.locator(".m-visite")).toBeVisible();
  await context.setOffline(true);
  await question(page, "Queen seen").locator(".m-choix").nth(0).tap();
  await question(page, "Queen cells").locator(".m-choix").nth(0).tap();
  await question(page, "Action on cells").getByRole("button", { name: "All destroyed" }).tap();
  await page.locator(".m-enregistrer").tap();
  await expect(page.getByText("Offline", { exact: true })).toBeVisible();
  await expect(page.getByText("Visit stored on the phone: it will be sent automatically when you are back online.")).toBeVisible();
  expect(await fileVisites(page)).toBe(1);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => fileVisites(page), { timeout: 15000 }).toBe(0);
  const liste = await api.get(`/visites?ruche_id=${ruches[0].id}`);
  expect(liste).toHaveLength(1);
  expect(liste[0]).toMatchObject({ reine_vue: true, cellules_royales: true, action_cellules_royales: "destruction_totale" });

  // Visite refusee a la synchronisation (ruche demontee) : message et carte de la file en anglais.
  await api.post("/ruches/demontage", { ruche_ids: [ruches[1].id] });
  await page.evaluate(async (rucheId) => {
    const { queueOfflineVisit, synchroniserVisites } = await import("/app/js/noyau/file-visites.js");
    await queueOfflineVisit({ ruche_id: rucheId, source_saisie: "manuelle", statut_validation: "valide", etat_couvain: "normal" });
    window.__messages = [];
    await synchroniserVisites({ surEtat: () => {}, surConflit: () => {}, surMessage: (m) => window.__messages.push(m) });
  }, ruches[1].id);
  const messages = await page.evaluate(() => window.__messages);
  expect(messages).toHaveLength(1);
  expect(messages[0]).toMatch(/^Visit rejected by the server: /);
  await page.evaluate(async () => (await import("/app/js/mobile/file-bloquee.js")).afficherFileBloquee?.());
  await page.screenshot({ path: `${CAPTURE}/visite-en-file.png` });
  expect(erreurs.filter((e) => !/status of 409/.test(e))).toEqual([]);
});
