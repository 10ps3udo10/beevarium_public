import type { CapacitorConfig } from "@capacitor/cli";

// Adresse de l'API ecrite dans www/config.json par build_mobile_web.sh ;
// repetee ici pour autoriser le HTTP en clair seulement en developpement
// (emulateur vers l'API locale http://10.0.2.2:8000). Une page servie en
// https://localhost ne peut pas appeler une API en http (contenu mixte).
const api = process.env.BEEVARIUM_MOBILE_API || "https://app.beevarium.fr";
const developpement = api.startsWith("http:");

const config: CapacitorConfig = {
  appId: "fr.beevarium.app",
  appName: "Beevarium",
  webDir: "www",
  // Ecran de demarrage : masque par le client des que l'interface est montee (natif.js), au plus tard apres 3 s.
  plugins: { SystemBars: { insetsHandling: "disable" }, SplashScreen: { launchShowDuration: 3000 } },
  ...(developpement ? { server: { androidScheme: "http", cleartext: true } } : {}),
};

export default config;
