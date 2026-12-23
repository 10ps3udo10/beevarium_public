// File hors ligne : une visite refusee ou en conflit ne bloque plus les suivantes ; visites non envoyees sur l'Accueil mobile.
const { test, expect } = require("@playwright/test");
const { VUE_MOBILE, collecterErreurs, preparerCompte } = require("./aides-mobile");

test.use(VUE_MOBILE);

const visite = (rucheId, extra = {}) => ({ ruche_id: rucheId, source_saisie: "manuelle", statut_validation: "valide", etat_couvain: "normal", ...extra });
const mettreEnFile = (page, payloads) => page.evaluate(async (liste) => {
  const { queueOfflineVisit } = await import("/app/js/noyau/file-visites.js");
  for (const payload of liste) { await queueOfflineVisit(payload); await new Promise((r) => setTimeout(r, 5)); }
}, payloads);
const synchroniser = (page) => page.evaluate(async () => {
  const { synchroniserVisites } = await import("/app/js/noyau/file-visites.js");
  await synchroniserVisites({ surEtat: () => {}, surConflit: () => {}, surMessage: () => {} });
});
const etat = (page) => page.evaluate(async () => {
  const { listOfflineOperations } = await import("/app/js/noyau/file-visites.js");
  return (await listOfflineOperations()).map((o) => ({ id: o.operation_id, status: o.status, message: o.rejet_message || null }));
});

test("file : un 409 sur une creation est un rejet et la visite suivante part", async ({ page }) => {
  const { api, ruches } = await preparerCompte(page, "nyrej", { ruches: ["R1", "R2"] });
  await api.post("/ruches/demontage", { ruche_ids: [ruches[0].id] });
  await mettreEnFile(page, [visite(ruches[0].id, { note_texte: "perdue" }), visite(ruches[1].id, { note_texte: "valide" })]);
  await synchroniser(page);
  const file = await etat(page);
  expect(file).toHaveLength(1);
  expect(file[0].status).toBe("rejet");
  expect(file[0].message).toMatch(/archivee/);
  expect(await api.get(`/visites?ruche_id=${ruches[1].id}`)).toHaveLength(1);
  // Une operation rejetee n'est pas renvoyee.
  await synchroniser(page);
  expect(await etat(page)).toHaveLength(1);
});

test("file : un conflit de mise a jour attend un choix et ne bloque pas les suivantes", async ({ page }) => {
  const { api, ruches } = await preparerCompte(page, "nycon", { ruches: ["R1", "R2"] });
  const existante = await api.post("/visites", visite(ruches[0].id));
  const operationId = await page.evaluate(async ({ visiteId, ancienne }) => {
    const { updateOfflineOperation } = await import("/app/js/noyau/file-visites.js");
    const { state } = await import("/app/js/state.js");
    const operation = { operation_id: crypto.randomUUID(), entity_type: "visite_ruche", operation: "update", entity_id: visiteId,
      payload: { etat_couvain: "faible" }, created_at: new Date(Date.now() - 60000).toISOString(), status: "pending",
      user_id: state.userId || null, client_base_updated_at: ancienne };
    await updateOfflineOperation(operation);
    return operation.operation_id;
  }, { visiteId: existante.id, ancienne: "2000-01-01T00:00:00+00:00" });
  await mettreEnFile(page, [visite(ruches[1].id, { note_texte: "suivante" })]);
  await synchroniser(page);
  expect(await etat(page)).toEqual([expect.objectContaining({ id: operationId, status: "conflict" })]);
  expect(await api.get(`/visites?ruche_id=${ruches[1].id}`)).toHaveLength(1);
  // Le conflit n'est pas renvoye seul ; la saisie locale gardee repart sur la version serveur.
  await synchroniser(page);
  expect((await api.get(`/visites/${existante.id}`)).etat_couvain).toBe("normal");
  await page.evaluate(async (id) => (await import("/app/js/noyau/file-visites.js")).garderSaisieLocale(id), operationId);
  await synchroniser(page);
  expect(await etat(page)).toEqual([]);
  expect((await api.get(`/visites/${existante.id}`)).etat_couvain).toBe("faible");
});

test("une modification en conflit retient les modifications suivantes de la meme visite", async ({ page }) => {
  const { api, ruches } = await preparerCompte(page, "nyret", { ruches: ["R1"] });
  const existante = await api.post("/visites", visite(ruches[0].id));
  const ids = await page.evaluate(async ({ visiteId, ancienne }) => {
    const { updateOfflineOperation } = await import("/app/js/noyau/file-visites.js");
    const { state } = await import("/app/js/state.js");
    const base = Date.now() - 60000;
    const ops = ["faible", "excellent"].map((valeur, i) => ({ operation_id: crypto.randomUUID(), entity_type: "visite_ruche", operation: "update",
      entity_id: visiteId, payload: { etat_couvain: valeur }, created_at: new Date(base + i * 1000).toISOString(), status: "pending",
      user_id: state.userId || null, client_base_updated_at: ancienne }));
    for (const op of ops) await updateOfflineOperation(op);
    return ops.map((o) => o.operation_id);
  }, { visiteId: existante.id, ancienne: "2000-01-01T00:00:00+00:00" });
  await synchroniser(page);
  // L'ordre de lecture de la file depend des identifiants : on compare sans ordre.
  const apresPremiere = await etat(page);
  expect(apresPremiere).toHaveLength(2);
  expect(apresPremiere).toEqual(expect.arrayContaining([expect.objectContaining({ id: ids[0], status: "conflict" }), expect.objectContaining({ id: ids[1], status: "pending" })]));
  expect((await api.get(`/visites/${existante.id}`)).etat_couvain).toBe("normal");
  await page.evaluate(async (id) => (await import("/app/js/noyau/file-visites.js")).garderSaisieLocale(id), ids[0]);
  await synchroniser(page);
  expect(await etat(page)).toEqual([]);
  expect((await api.get(`/visites/${existante.id}`)).etat_couvain).toBe("excellent");
});

test("ruche demontee apres saisie hors ligne : bandeau, raison, abandon", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api, ruches } = await preparerCompte(page, "mfile", { ruches: ["R1", "R2"] });
  await mettreEnFile(page, [visite(ruches[0].id, { note_texte: "Note perdue" }), visite(ruches[1].id, { note_texte: "Note valide" })]);
  await api.post("/ruches/demontage", { ruche_ids: [ruches[0].id] });
  await page.reload();
  await expect(page.getByText("1 visite non envoyee")).toBeVisible();
  // Le bandeau apparait des le refus de R1, la visite de R2 peut encore etre en cours d'envoi.
  await expect.poll(async () => (await api.get(`/visites?ruche_id=${ruches[1].id}`)).length).toBe(1);
  await page.getByText("1 visite non envoyee").tap();
  const panneau = page.getByRole("dialog", { name: "Visites non envoyees" });
  await expect(panneau.getByText("R1")).toBeVisible();
  await expect(panneau.getByText(/archivee/)).toBeVisible();
  await expect(panneau.getByText("Note perdue")).toBeVisible();
  await expect(panneau.getByRole("button", { name: "Garder ma saisie" })).toHaveCount(0);
  await panneau.getByRole("button", { name: "Abandonner cette visite" }).tap();
  await page.getByRole("button", { name: "Annuler" }).tap();
  await expect(panneau.getByText("Note perdue")).toBeVisible();
  await panneau.getByRole("button", { name: "Abandonner cette visite" }).tap();
  await page.getByRole("button", { name: "Abandonner", exact: true }).tap();
  await expect(page.getByText("non envoyee")).toHaveCount(0);
  expect(await etat(page)).toEqual([]);
  // Le navigateur journalise lui-meme le 409 attendu du refus.
  expect(erreurs.filter((e) => !/status of 409/.test(e))).toEqual([]);
});
