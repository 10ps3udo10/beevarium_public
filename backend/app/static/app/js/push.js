// Notifications push (FCM), natif seulement et seulement si config.json a "push": true.
// Sans cela, le plugin n'est jamais appele : une application Android sans google-services.json
// planterait a l'enregistrement. Permission demandee apres la premiere visite enregistree.

import { estNatif } from "./natif.js";
import { requete } from "./noyau/http.js";

const CLE_DEMANDE = "bee.push.demande";
const CLE_JETON = "bee.push.jeton";

let actif = false;
let surOuvrirRuche = null;

function plugin() {
  return window.Capacitor?.Plugins?.PushNotifications;
}

function lire(cle) {
  try { return localStorage.getItem(cle) || ""; } catch { return ""; }
}

function ecrire(cle, valeur) {
  try { localStorage.setItem(cle, valeur); } catch { /* stockage indisponible */ }
}

function plateforme() {
  return window.Capacitor?.getPlatform?.() === "ios" ? "ios" : "android";
}

export function initialiserPush(config, { ouvrirRuche } = {}) {
  actif = estNatif() && config?.push === true && Boolean(plugin());
  if (!actif) return;
  surOuvrirRuche = ouvrirRuche;
  const push = plugin();
  push.addListener("registration", async ({ value }) => {
    if (!value) return;
    try {
      await requete("/users/me/appareils", { method: "POST", body: { plateforme: plateforme(), jeton: value } });
      ecrire(CLE_JETON, value);
    } catch (erreur) {
      console.warn("Jeton push non enregistre", erreur.message);
    }
  });
  push.addListener("registrationError", (erreur) => console.warn("Push indisponible", erreur?.error));
  push.addListener("pushNotificationActionPerformed", ({ notification }) => {
    const id = notification?.data?.ruche_id;
    if (id) surOuvrirRuche?.(String(id));
  });
  document.addEventListener("bee:visite-enregistree", () => { void demanderPush(); });
  document.addEventListener("bee:notifications-activees", () => { void demanderPush(); });
}

async function enregistrer() {
  const push = plugin();
  const { receive } = await push.checkPermissions();
  if (receive !== "granted") return;
  await push.register();
}

// Notifications desactivees par defaut : pas de demande de permission tant qu'aucun type n'est actif.
async function notificationsActives() {
  try {
    const prefs = await requete("/users/me/notifications");
    return ["declaration", "cellules_royales", "resume_surveillance", "fin_traitement"].some((cle) => prefs[cle] === true);
  } catch {
    return false;
  }
}

// Apres une visite ou l'activation d'un type : une seule demande de permission (le refus n'est pas reitere).
async function demanderPush() {
  if (!actif || lire(CLE_DEMANDE) || !(await notificationsActives())) return;
  ecrire(CLE_DEMANDE, "1");
  try {
    const push = plugin();
    const { receive } = await push.requestPermissions();
    if (receive === "granted") await push.register();
  } catch (erreur) {
    console.warn("Permission push", erreur.message);
  }
}

// A l'ouverture de session : le jeton peut changer, on le renvoie si la permission est deja accordee.
export async function rafraichirPush() {
  if (!actif || !lire(CLE_DEMANDE)) return;
  try { await enregistrer(); } catch (erreur) { console.warn("Push", erreur.message); }
}

// Deconnexion (volontaire ou session expiree) : le jeton quitte le compte, avant la revocation.
export async function retirerPush() {
  if (!actif) return;
  const jeton = lire(CLE_JETON);
  if (!jeton) return;
  try {
    await requete("/users/me/appareils/retrait", { method: "POST", body: { jeton } });
  } catch (erreur) {
    // Best effort : session expiree (401) ou jeton deja retire (404) ; la reattribution se fait a la prochaine connexion.
    console.warn("Jeton push non retire", erreur.message);
  }
  ecrire(CLE_JETON, "");
}
