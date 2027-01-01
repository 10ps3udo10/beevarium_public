// Ouverture et fermeture de session, sans DOM.
import { garderCopie, viderCopies } from "../lecture-cache.js";
import { effacerJetonNatif, estNatif, garderJetonNatif, lireJetonNatif } from "../natif.js";
import { state } from "../state.js";
import { clearOfflineData } from "./file-visites.js";
import { retirerPush } from "../push.js";
import { requete } from "./http.js";

async function ouvrir(data) {
  // Nouvelle session : aucune copie hors ligne d'un compte precedent.
  await viderCopies();
  // Copie de /auth/me : l'app rouverte sans reseau retrouve la session.
  if (data.user) await garderCopie("/auth/me", data.user);
  if (estNatif()) {
    state.token = data.access_token;
    await garderJetonNatif(data.access_token);
  }
  state.authenticated = true;
  state.userId = data.user?.id || null;
  return { user: data.user };
}

// Active/desactive la MFA : le serveur renouvelle la session (cookie pose par la reponse) ;
// dans l'application le jeton porte par l'en-tete doit etre remplace, sinon 401 au prochain appel.
export async function adopterSession(data) {
  if (data.user) await garderCopie("/auth/me", data.user);
  if (estNatif() && data.access_token) {
    state.token = data.access_token;
    await garderJetonNatif(data.access_token);
  }
}

// Session glissante : prolongee a l'ouverture et au retour sur l'application, au plus toutes les 12 h.
const ATTENTE_PROLONGATION = 12 * 3600 * 1000;
let prolongeeLe = 0;

export async function prolongerSession() {
  if (!state.authenticated || !navigator.onLine || Date.now() - prolongeeLe < ATTENTE_PROLONGATION) return;
  prolongeeLe = Date.now();
  const jeton = state.token;
  try {
    const data = await requete("/auth/refresh", { method: "POST" });
    // Deconnexion ou autre connexion pendant l'attente : ce jeton ne sert plus.
    if (data && state.authenticated && state.token === jeton) await adopterSession(data);
  } catch {
    prolongeeLe = 0; // session actuelle toujours valable : nouvel essai au prochain retour
  }
}

export async function seConnecter(email, motDePasse) {
  const data = await requete("/auth/login", { method: "POST", body: { email, password: motDePasse } });
  if (data.mfa_required) return { mfaRequis: true, mfaToken: data.mfa_token };
  return { mfaRequis: false, ...(await ouvrir(data)) };
}

export async function validerMfa(mfaToken, code) {
  return ouvrir(await requete("/auth/login/mfa", { method: "POST", body: { mfa_token: mfaToken, code } }));
}

// Beta complete : le serveur ferme les inscriptions. Sans reponse, on laisse essayer (le serveur tranche).
export async function inscriptionOuverte() {
  try {
    return (await requete("/auth/inscription")).ouverte !== false;
  } catch {
    return true;
  }
}

export async function inscrire({ email, motDePasse, prenom }) {
  return ouvrir(await requete("/auth/register", { method: "POST", body: { email, password: motDePasse, prenom: prenom || null } }));
}

export async function seDeconnecter({ revoquer = true } = {}) {
  // Avant la revocation, meme sans revocation serveur : echec ignore (session expiree).
  await retirerPush().catch(() => {});
  if (revoquer) {
    try {
      await requete("/auth/logout", { method: "POST" });
    } catch (error) {
      console.warn("Revocation serveur impossible", error);
    }
  }
  state.token = "";
  await effacerJetonNatif().catch((error) => console.warn("Jeton natif non efface", error));
  state.authenticated = false;
  state.userId = null;
  try {
    await clearOfflineData();
  } catch (error) {
    console.warn("Effacement offline incomplet", error);
  }
  await viderCopies().catch(() => {});
}

export async function sessionCourante() {
  if (estNatif()) state.token = await lireJetonNatif();
  try {
    const user = await requete("/auth/me");
    state.authenticated = true;
    state.userId = user?.id || null;
    void prolongerSession();
    return user;
  } catch (error) {
    if (error.status === 401) return null;
    throw error;
  }
}
