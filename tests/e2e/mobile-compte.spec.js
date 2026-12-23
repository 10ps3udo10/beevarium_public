// Mon compte dans l'interface mobile : prenom, double authentification, tags favoris.
const { test, expect } = require("@playwright/test");
const { MOT_DE_PASSE, VUE_MOBILE, collecterErreurs, preparerCompte, verifierOnglets } = require("./aides-mobile");

test.use(VUE_MOBILE);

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
const pas = () => Math.floor(Date.now() / 30000);

async function ouvrirCompte(page) {
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: "Mon compte" }).tap();
}

async function ouvrirMfa(page) {
  await ouvrirCompte(page);
  await page.getByRole("button", { name: "Double authentification" }).tap();
}

test("modifier le prenom", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "e2ecpn", { ruches: [] });
  await ouvrirCompte(page);
  await page.getByLabel("Prenom").fill("Camille");
  await page.getByRole("button", { name: "Enregistrer" }).tap();
  await expect(page.getByText("Profil mis a jour.")).toBeVisible();
  expect((await api.get("/auth/me")).prenom).toBe("Camille");
  expect(erreurs).toEqual([]);
});

test("double authentification : erreurs lisibles, activation, session conservee, desactivation", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  await preparerCompte(page, "e2ecmfa", { ruches: [] });
  await ouvrirMfa(page);
  await expect(page.getByText("Double authentification inactive.")).toBeVisible();

  await page.getByLabel("Mot de passe").fill("mauvaismdp");
  await page.getByRole("button", { name: "Activer", exact: true }).tap();
  await expect(page.getByText("Mot de passe incorrect.")).toBeVisible();

  await page.getByLabel("Mot de passe").fill(MOT_DE_PASSE);
  await page.getByRole("button", { name: "Activer", exact: true }).tap();
  await expect(page.getByAltText(/QR code/)).toBeVisible();
  await expect(page.getByText(/Changer de telephone ou telephone perdu/)).toBeVisible();
  const secret = (await page.locator(".m-cle-mfa").textContent()).trim();

  await page.getByLabel("Code a 6 chiffres").fill("000000");
  await page.getByRole("button", { name: "Activer la double authentification" }).tap();
  await expect(page.getByText("Code invalide.")).toBeVisible();

  await page.getByLabel("Code a 6 chiffres").fill(codeTotp(secret, pas()));
  await page.getByRole("button", { name: "Activer la double authentification" }).tap();
  await expect(page.getByText(/ne seront plus affiches/)).toBeVisible();
  const codes = (await page.locator(".m-codes-secours").textContent()).trim().split("\n");
  expect(codes.length).toBeGreaterThan(1);
  await page.getByRole("button", { name: "J'ai note mes codes" }).tap();
  await expect(page.getByText("Double authentification active.")).toBeVisible();

  // La session renouvelee reste valide : navigation puis rechargement sans retour a la connexion.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await expect(page.locator("#m-connexion")).toBeHidden();
  await page.reload();
  await verifierOnglets(page);

  // Desactivation : mot de passe faux, code faux, puis valide (code de secours).
  await ouvrirMfa(page);
  await page.getByLabel("Mot de passe").fill("mauvaismdp");
  await page.getByLabel("Code ou code de secours").fill(codeTotp(secret, pas()));
  await page.getByRole("button", { name: "Desactiver" }).tap();
  await expect(page.getByText("Mot de passe ou code incorrect.")).toBeVisible();
  await page.getByLabel("Mot de passe").fill(MOT_DE_PASSE);
  await page.getByLabel("Code ou code de secours").fill("000000");
  await page.getByRole("button", { name: "Desactiver" }).tap();
  await expect(page.getByText("Mot de passe ou code incorrect.")).toBeVisible();
  await page.getByLabel("Code ou code de secours").fill(codes[0].trim());
  await page.getByRole("button", { name: "Desactiver" }).tap();
  await expect(page.getByText("Double authentification inactive.")).toBeVisible();
  await page.reload();
  await verifierOnglets(page);
  expect(erreurs.filter((e) => !/403/.test(e))).toEqual([]);
});

test("changer le mot de passe : erreurs lisibles, session conservee, reconnexion avec le nouveau", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { email } = await preparerCompte(page, "e2ecmdp", { ruches: [] });
  const nouveau = "nouveaumotdepasse456";
  const valider = () => page.getByRole("button", { name: "Changer le mot de passe" }).last().tap();
  await ouvrirCompte(page);
  await page.getByRole("button", { name: "Changer le mot de passe" }).tap();
  await expect(page.locator("#m-mdp-actuel")).toHaveAttribute("autocomplete", "current-password");
  await expect(page.locator("#m-mdp-nouveau")).toHaveAttribute("autocomplete", "new-password");

  await page.locator("#m-mdp-actuel").fill("mauvaismdp1234");
  await page.locator("#m-mdp-nouveau").fill(nouveau);
  await page.locator("#m-mdp-confirmation").fill(nouveau);
  await valider();
  await expect(page.getByText("Mot de passe actuel incorrect.")).toBeVisible();

  await page.locator("#m-mdp-actuel").fill(MOT_DE_PASSE);
  await page.locator("#m-mdp-confirmation").fill("autrechose123456");
  await valider();
  await expect(page.getByText("Les deux mots de passe ne correspondent pas.")).toBeVisible();

  await page.locator("#m-mdp-confirmation").fill(nouveau);
  await valider();
  await expect(page.getByText("Mot de passe modifie.")).toBeVisible();
  await verifierOnglets(page); // la session courante reste ouverte

  await page.keyboard.press("Escape"); // ferme les panneaux ouverts
  await page.getByRole("button", { name: "Profil" }).tap();
  await page.getByRole("button", { name: "Se deconnecter" }).tap();
  await page.fill("#m-email", email);
  await page.fill("#m-mdp", nouveau);
  await page.click("#m-se-connecter");
  await verifierOnglets(page);
  expect(erreurs).toEqual([]);
});

test("tags favoris enregistres puis proposes dans une visite", async ({ page }) => {
  const erreurs = collecterErreurs(page);
  const { api } = await preparerCompte(page, "e2ectag", { ruches: ["R1"] });
  await ouvrirCompte(page);
  await page.getByRole("button", { name: "Tags favoris" }).tap();
  await page.getByRole("checkbox", { name: "cellules royales", exact: true }).check();
  await expect.poll(async () => (await api.get("/auth/me")).tag_favorites).toContain("cellules royales");

  await page.reload();
  await verifierOnglets(page);
  await page.locator("#m-onglets").getByText("Ruchers", { exact: true }).tap();
  await page.getByRole("button", { name: /Les Acacias/ }).tap();
  await page.getByRole("button", { name: "R1", exact: true }).tap();
  await page.getByRole("button", { name: "Visiter la ruche R1" }).tap();
  for (const etape of ["Cadres", "Materiel", "Notes"]) {
    await page.getByRole("button", { name: new RegExp(`Suivant : ${etape}`) }).tap();
    await page.waitForTimeout(1200); // defilement doux entre etapes
  }
  await expect(page.getByRole("button", { name: "cellules royales", exact: true })).toBeVisible();
  expect(erreurs).toEqual([]);
});
