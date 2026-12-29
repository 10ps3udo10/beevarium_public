// Captures de l'application sur la pile jetable de pile/ (donnees fictives, 20 juin 2026), voir README.md.
const { chromium } = require("@playwright/test");
const path = require("node:path");
const URL_APP = "http://localhost:18100";
const RUCHE = "07";
(async () => {
  const navigateur = await chromium.launch();
  const contexte = await navigateur.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR", timezoneId: "Europe/Paris", colorScheme: "light" });
  const page = await contexte.newPage();
  page.setDefaultTimeout(8000);
  await page.clock.setFixedTime(new Date("2026-06-20T10:30:00+02:00"));
  const ecran = page.locator("#m-ecran");
  const pause = () => page.waitForTimeout(800);
  const onglet = async (nom) => { await page.locator(`#m-onglets [data-onglet="${nom}"]`).click(); await pause(); };
  const prendre = async (nom) => { await pause(); await page.screenshot({ path: path.join(__dirname, "captures", `${nom}.png`) }); };
  // Amene un titre en haut de l'ecran ; marge basse ajoutee pour pouvoir defiler jusqu'au dernier bloc.
  const cadrer = (cible, marge = 20) => cible.first().evaluate((n, m) => { document.getElementById("m-ecran").style.paddingBottom = "260px"; n.style.scrollMarginTop = `${m}px`; n.scrollIntoView(); }, marge);
  const ouvrirRuche = async () => {
    await onglet("ruchers");
    await page.locator(".m-rucher-ligne", { hasText: "Les Tilleuls" }).click();
    await ecran.getByText(RUCHE, { exact: true }).first().click();
    await pause();
  };
  await page.goto(`${URL_APP}/app/`);
  await page.fill("#m-email", "vitrine@example.com");
  await page.fill("#m-mdp", "captures-locales");
  await page.click("#m-se-connecter");
  await page.locator("#m-onglets").waitFor();
  await prendre("accueil");
  await onglet("ruchers");
  await prendre("ruchers");
  await ouvrirRuche();
  await prendre("fiche");
  await onglet("journal");
  await prendre("journal");
  await onglet("atelier");
  await prendre("atelier");
  await page.locator("#m-visiter").click();
  for (const choix of ["Visiter une ruche", /Les Tilleuls/, new RegExp(`^${RUCHE}`)]) {
    await page.getByRole("dialog").getByRole("button", { name: choix }).first().click();
    await pause();
  }
  await page.locator(".m-visite").waitFor();
  await prendre("visite");
  // Ecran etroit : textes plus grands une fois les telephones reduits dans la slide a trois ecrans.
  await page.reload();
  await page.locator("#m-onglets").waitFor();
  await page.setViewportSize({ width: 330, height: 760 });
  await onglet("accueil");
  await ecran.getByRole("button", { name: /statistiques/i }).first().click();
  await pause();
  await cadrer(ecran.locator("h2", { hasText: /^Chiffres/ }));
  await prendre("stats-chiffres");
  await cadrer(ecran.locator("h2", { hasText: /^Miel$/ }));
  await prendre("stats-miel");
  await ouvrirRuche();
  await cadrer(ecran.getByText(/^[EÉ]volution/i), 28);
  await prendre("stats-evolution");
  await navigateur.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
