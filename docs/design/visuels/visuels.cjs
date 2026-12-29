// Compose les visuels Facebook et l'image de partage du site depuis captures/ (voir README.md).
const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const racine = path.resolve(__dirname, "../../..");
const donnees = (chemin, type) => `data:${type};base64,${fs.readFileSync(path.join(racine, chemin)).toString("base64")}`;
const ecran = (nom) => `<div class="tel"><img src="${donnees(`docs/design/visuels/captures/${nom}.png`, "image/png")}"></div>`;
const logo = donnees("docs/design/logos/logo.png", "image/png");
const style = `
@font-face { font-family: Kalam; font-weight: 700; src: url(${donnees("site/assets/fonts/kalam-latin-700.woff2", "font/woff2")}); }
@font-face { font-family: Nunito; font-weight: 200 1000; src: url(${donnees("site/assets/fonts/nunito-sans-latin-wght.woff2", "font/woff2")}); }
* { box-sizing: border-box; margin: 0; }
body { width: 100vw; height: 100vh; overflow: hidden; position: relative; font-family: Nunito, sans-serif; color: #2f302d; background: #f8f5ed; }
body.sauge { background: #425348; color: #fffdf6; } body.miel { background: #f3e6c8; }
.marque { display: flex; align-items: center; gap: 16px; font: 700 46px Kalam; }
.marque img { width: 72px; height: 72px; object-fit: contain; background: #fff; border-radius: 18px; padding: 6px; }
h1 { font-weight: 800; letter-spacing: -.025em; line-height: 1.06; text-wrap: balance; }
p { line-height: 1.35; }
.tel { position: absolute; border: 12px solid #1f211e; border-radius: 58px; overflow: hidden; background: #f8f5ed; box-shadow: 0 30px 60px rgba(31,33,30,.28); }
.tel img { display: block; width: 100%; }
.post { padding: 64px 72px; } .post h1 { font-size: 82px; margin-top: 40px; } .post p { font-size: 36px; margin-top: 22px; max-width: 24em; }
.post .tel { width: 640px; left: 220px; top: 540px; }
.adresse { position: absolute; right: 72px; top: 76px; font-size: 36px; font-weight: 800; }
.trio .tel { width: 338px; border-width: 8px; border-radius: 42px; top: 650px; } .trio .tel:nth-of-type(2) { left: 21px; } .trio .tel:nth-of-type(3) { left: 371px; top: 590px; } .trio .tel:nth-of-type(4) { left: 721px; }
.partage { padding: 56px 64px; } .partage h1 { font-size: 66px; width: 600px; margin-top: 44px; } .partage p { font-size: 29px; width: 540px; margin-top: 24px; }
.partage .tel { width: 300px; border-width: 9px; border-radius: 44px; top: 56px; left: 690px; } .partage .tel + .tel { left: 930px; top: 150px; }
`;
const marque = `<div class="marque"><img src="${logo}">Beevarium</div>`;
const adresse = `<span class="adresse">beevarium.fr</span>`;
// `noms` : un ecran, ou trois cote a cote (classe `trio`).
const post = (fond, titre, texte, ...noms) => [`post ${fond} ${noms.length > 1 ? "trio" : ""}`, `${marque}${adresse}<h1>${titre}</h1><p>${texte}</p>${noms.map(ecran).join("")}`, 1080, 1350];
const visuels = {
  "docs/design/visuels/facebook/1-accroche.png": post("miel", "Ne perdez plus rien de ce qui se passe dans vos ruches", "Ruches, reines, visites, récoltes et matériel au même endroit. Gratuit.", "accueil", "fiche", "atelier"),
  "docs/design/visuels/facebook/2-fiche.png": post("", "Le suivi précis de chaque ruche", "Les informations qui comptent vraiment : reine, ponte, couvain, réserves, cadres.", "fiche"),
  "docs/design/visuels/facebook/3-visite.png": post("sauge", "Une visite notée en quelques instants", "Au rucher, sur le téléphone : la visite précédente est reprise, vous changez ce qui a bougé.", "visite"),
  "docs/design/visuels/facebook/4-statistiques.png": post("", "Voyez d'un coup d'œil ce qu'on ne voit pas au rucher", "L'âge des reines, l'évolution des cadres, le miel de chaque ruche.", "stats-chiffres", "stats-evolution", "stats-miel"),
  "site/assets/partage.png": ["partage", `${marque}<h1>Le carnet de rucher qui tient dans la poche</h1><p>Ruchers, ruches, reines, visites, récoltes et matériel. Gratuit.</p>${ecran("fiche")}${ecran("visite")}`, 1200, 630],
};
(async () => {
  const navigateur = await chromium.launch();
  await Promise.all(Object.entries(visuels).map(async ([sortie, [classe, corps, width, height]]) => {
    const page = await navigateur.newPage({ viewport: { width, height } });
    await page.setContent(`<style>${style}</style><body class="${classe}">${corps}</body>`);
    await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode())); });
    await page.screenshot({ path: path.join(racine, sortie) });
  }));
  await navigateur.close();
  fs.copyFileSync(path.join(__dirname, "captures/fiche.png"), path.join(racine, "site/assets/ecran-fiche.png"));
})().catch((e) => { console.error(e.message); process.exit(1); });
