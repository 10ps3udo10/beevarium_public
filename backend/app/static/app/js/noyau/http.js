// Noyau HTTP sans DOM, partage par le client web et le client mobile.
import { estLisible, garderCopie, lireCopie } from "../lecture-cache.js";
import { estNatif } from "../natif.js";
import { t } from "./i18n.js";
import { state } from "../state.js";

export const RETRYABLE_STATUS_CODES = new Set([429, 502, 503, 504]);

// Le web branche `copieServie` (badge hors ligne) ; `nonAutorise` : session expiree.
export const rappels = { copieServie: () => {}, nonAutorise: () => {} };

export function resoudreApiBaseUrl({ config, profil, override, natif, origin, hote }) {
  const profiles = config?.profiles || {};
  // Application mobile : origine locale mais API distante fixee au build.
  if (natif) {
    const profileData = profiles[config?.defaultProfile] || {};
    return String(profileData.apiBaseUrl || "").replace(/\/$/, "");
  }
  if (!["localhost", "127.0.0.1", "::1"].includes(hote)) return origin;
  const profileData = profiles[profil] || {};
  const rawValue = (override || "").trim() || profileData.apiBaseUrl || "same-origin";
  return rawValue === "same-origin" ? origin : rawValue.replace(/\/$/, "");
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeApiDetail(detail) {
  if (Array.isArray(detail)) {
    return detail.map((item) => item?.msg || JSON.stringify(item)).join(" | ");
  }
  if (detail && typeof detail === "object") {
    return JSON.stringify(detail);
  }
  return String(detail);
}

// Messages du serveur (francais) : traduits par le dictionnaire ; les nombres deviennent {1}, {2}... (cf. motifSurveillance).
// Un message inconnu reste en francais.
export function traduireServeur(message) {
  const valeurs = {};
  let i = 0;
  const cle = String(message).replace(/\d+(?:[.,]\d+)*/g, (x) => { valeurs[++i] = x; return `{${i}}`; });
  return t(cle, valeurs);
}

// Noms des champs refuses par la validation (`loc` de Pydantic, sans "body" ni les index), lisibles et sans doublon.
export function champsInvalides(details) {
  if (!Array.isArray(details)) return "";
  const noms = details
    .map((d) => (Array.isArray(d?.loc) ? [...d.loc].reverse().find((x) => typeof x === "string" && x !== "body") : null))
    .filter(Boolean)
    .map((nom) => nom.replace(/_/g, " "));
  return [...new Set(noms)].join(", ");
}

// Corps d'erreur de l'API : `{ error: { code, message } }` (ou `detail` pour les erreurs du middleware).
function detailErreur(payload, status, statusText) {
  const erreur = payload?.error;
  if (erreur?.code === "validation_error") {
    const champs = champsInvalides(erreur.details);
    return champs ? t("Donnees invalides ({champs}) : verifiez les champs saisis.", { champs }) : t("Donnees invalides : verifiez les champs saisis.");
  }
  const detail = payload?.detail || (typeof erreur?.message === "string" && erreur.message) || erreur || `${status} ${statusText}`;
  return typeof detail === "string" ? traduireServeur(detail) : normalizeApiDetail(detail);
}

export async function fetchWithRetry(url, init, maxAttempts = 3, baseDelayMs = 220) {
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url, init);
      if (RETRYABLE_STATUS_CODES.has(response.status) && attempt < maxAttempts) {
        await sleep(baseDelayMs * attempt);
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        await sleep(baseDelayMs * attempt);
        continue;
      }
      throw error;
    }
  }

  throw lastError || new Error("Echec reseau");
}

function servirCopie(copie) {
  state.offlineDataSince = Math.min(state.offlineDataSince || copie.savedAt, copie.savedAt);
  rappels.copieServie();
  return copie.payload;
}

export async function requete(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const method = options.method || "GET";
  const lisible = method === "GET" && estLisible(path);
  // Hors ligne declare : la copie evite trois tentatives reseau par lecture.
  if (lisible && navigator.onLine === false) {
    const copie = await lireCopie(path);
    if (copie) return servirCopie(copie);
  }

  let response;
  try {
    response = await fetchWithRetry(`${state.apiBaseUrl}${path}`, {
      method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  } catch (error) {
    // Seul un echec reseau sert une copie : une erreur HTTP remonte telle quelle.
    const copie = lisible ? await lireCopie(path) : null;
    if (copie) return servirCopie(copie);
    throw error;
  }
  if (lisible) state.offlineDataSince = null;

  let payload = null;
  const asText = await response.text();
  if (asText) {
    try {
      payload = JSON.parse(asText);
    } catch {
      payload = { detail: asText };
    }
  }

  if (!response.ok) {
    // 403 « Not authenticated » = aucun identifiant (cookie expire) ; les 403 metier ne comptent pas.
    const sansIdentifiants = response.status === 403
      && (payload?.error?.message === "Not authenticated" || payload?.detail === "Not authenticated");
    if ((response.status === 401 || sansIdentifiants) && !path.startsWith("/auth/")) rappels.nonAutorise();
    const error = new Error(detailErreur(payload, response.status, response.statusText));
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  if (lisible) garderCopie(path, payload);
  return payload;
}

// Telechargement de fichier (GET) : renvoie un Blob, erreurs au meme format que requete.
export async function requeteBlob(path) {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  const response = await fetch(`${state.apiBaseUrl}${path}`, { headers });
  if (!response.ok) {
    let payload = null;
    try { payload = await response.json(); } catch { /* corps non JSON */ }
    const error = new Error(detailErreur(payload, response.status, response.statusText));
    error.status = response.status;
    throw error;
  }
  return response.blob();
}
