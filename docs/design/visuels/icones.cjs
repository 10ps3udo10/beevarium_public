// Genere les icones de l'application installable depuis docs/design/logos/logo.png (voir README.md).
const { chromium } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");
const racine = path.resolve(__dirname, "../../..");
const logo = `data:image/png;base64,${fs.readFileSync(path.join(racine, "docs/design/logos/logo.png")).toString("base64")}`;
const sortie = path.join(racine, "backend/app/static/app/assets");
// `part` : cote du logo rapporte a l'icone. Masque Android : contenu dans le disque central de 80 %.
const icones = [["icone-192.png", 192, 0.82], ["icone-512.png", 512, 0.82], ["icone-masque-512.png", 512, 0.6], ["icone-apple-180.png", 180, 0.78]];
(async () => {
  const navigateur = await chromium.launch();
  await Promise.all(icones.map(async ([nom, cote, part]) => {
    const page = await navigateur.newPage({ viewport: { width: cote, height: cote } });
    await page.setContent(`<body style="margin:0;background:#fff;height:100vh;display:grid;place-items:center"><img src="${logo}" style="width:${part * 100}%;height:${part * 100}%;object-fit:contain"></body>`);
    await page.locator("img").evaluate((i) => i.decode());
    await page.screenshot({ path: path.join(sortie, nom) });
  }));
  await navigateur.close();
})();
