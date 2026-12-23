// Lecture hors ligne : derniere copie de chaque reponse GET reussie, servie par
// api() quand le reseau manque. Base distincte de la file des visites
// (offline.js) pour ne jamais toucher sa version. Toute erreur IndexedDB est
// avalee : sans cache, le client se comporte comme avant.

const DB_NAME = "beevarium-lecture";
const STORE_NAME = "reponses";
const EXCLUS = [/^\/auth\/(?!me$)/, /^\/users\/me\/(export|mfa)/, /^\/admin\//];

export function estLisible(path) {
  return !EXCLUS.some((motif) => motif.test(path));
}

// WebKit (WebView iOS) peut laisser indexedDB.open sans reponse : sans delai, la lecture
// d'une copie bloquerait pour toujours la requete qui la demande (ecran vide au demarrage).
const DELAI_OUVERTURE_MS = 2500;

function ouvrir() {
  return new Promise((resolve, reject) => {
    const minuteur = setTimeout(() => reject(new Error("IndexedDB ne repond pas")), DELAI_OUVERTURE_MS);
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "path" });
    request.onsuccess = () => { clearTimeout(minuteur); resolve(request.result); };
    request.onerror = () => { clearTimeout(minuteur); reject(request.error); };
    request.onblocked = () => { clearTimeout(minuteur); reject(new Error("IndexedDB bloquee")); };
  });
}

async function operation(mode, action) {
  const db = await ouvrir();
  try {
    return await new Promise((resolve, reject) => {
      const request = action(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function lireCopie(path) {
  try {
    return (await operation("readonly", (store) => store.get(path))) || null;
  } catch {
    return null;
  }
}

export async function garderCopie(path, payload) {
  try {
    await operation("readwrite", (store) => store.put({ path, payload, savedAt: Date.now() }));
  } catch (error) {
    console.warn("Copie hors ligne non gardee", error);
  }
}

export async function viderCopies() {
  try {
    await operation("readwrite", (store) => store.clear());
  } catch (error) {
    console.warn("Copies hors ligne non videes", error);
  }
}
