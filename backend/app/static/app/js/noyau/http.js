// Noyau HTTP sans DOM, partage par le client web et le client mobile.
import { estLisible, garderCopie, lireCopie } from "../lecture-cache.js";
import { estNatif } from "../natif.js";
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
    const detail = payload?.detail || payload?.error || `${response.status} ${response.statusText}`;
    const error = new Error(normalizeApiDetail(detail));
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
    let detail = `${response.status} ${response.statusText}`;
    try { const p = await response.json(); detail = p?.detail || p?.error || detail; } catch { /* corps non JSON */ }
    const error = new Error(normalizeApiDetail(detail));
    error.status = response.status;
    throw error;
  }
  return response.blob();
}
