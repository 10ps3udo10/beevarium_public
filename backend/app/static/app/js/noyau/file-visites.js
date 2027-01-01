// File des visites saisies hors ligne (IndexedDB) et synchronisation, sans DOM.
import { viderCopies } from "../lecture-cache.js";
import { state } from "../state.js";
import { requete } from "./http.js";
import { t } from "./i18n.js";

export const SYNC_DB_NAME = "beevarium-offline";
export const SYNC_STORE_NAME = "sync_operations";

export function openSyncDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SYNC_DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(SYNC_STORE_NAME, { keyPath: "operation_id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// `operationId` : cle d'idempotence deja envoyee avec un POST dont la reponse s'est perdue,
// pour que la synchronisation ne cree pas de doublon.
// `user_id` : la visite n'est envoyee qu'avec la session de son auteur.
export async function queueOfflineVisit(payload, operationId = crypto.randomUUID()) {
  const db = await openSyncDb();
  const operation = { operation_id: operationId, entity_type: "visite_ruche", operation: "create", payload, created_at: new Date().toISOString(), status: "pending", user_id: state.userId || null };
  await new Promise((resolve, reject) => {
    const request = db.transaction(SYNC_STORE_NAME, "readwrite").objectStore(SYNC_STORE_NAME).add(operation);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
  db.close();
  return operation;
}

export async function listOfflineOperations() {
  const db = await openSyncDb();
  const operations = await new Promise((resolve, reject) => {
    const request = db.transaction(SYNC_STORE_NAME, "readonly").objectStore(SYNC_STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return operations;
}

export async function removeOfflineOperation(operationId) {
  const db = await openSyncDb();
  await new Promise((resolve, reject) => {
    const request = db.transaction(SYNC_STORE_NAME, "readwrite").objectStore(SYNC_STORE_NAME).delete(operationId);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
  db.close();
}

export async function clearOfflineData() {
  await viderCopies();
  const db = await openSyncDb();
  db.close();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(SYNC_DB_NAME);
    request.onsuccess = resolve;
    request.onblocked = () => reject(new Error(t("Fermez les autres onglets Beevarium pour effacer les donnees locales.")));
    request.onerror = () => reject(request.error);
  });
}

export async function updateOfflineOperation(operation) {
  const db = await openSyncDb();
  await new Promise((resolve, reject) => {
    const request = db.transaction(SYNC_STORE_NAME, "readwrite").objectStore(SYNC_STORE_NAME).put(operation);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
  db.close();
}

// Operations du compte connecte ; une operation sans `user_id` (file d'avant ce champ) lui revient.
export async function operationsDuCompte() {
  const operations = await listOfflineOperations().catch(() => []);
  return operations.filter((operation) => !operation.user_id || operation.user_id === state.userId);
}

// Deconnexion : la file entiere est effacee ; "" si elle est vide.
export async function messageAbandonFile() {
  const nombre = (await listOfflineOperations().catch(() => [])).length;
  if (!nombre) return "";
  return nombre > 1
    ? t("{n} visites ne sont pas encore envoyees. Se deconnecter les supprimera.", { n: nombre })
    : t("1 visite n'est pas encore envoyee. Se deconnecter la supprimera.");
}

export async function getOfflineOperation(operationId) {
  const operations = await listOfflineOperations();
  return operations.find((operation) => operation.operation_id === operationId);
}

// Operations qui ne partent plus seules : refusees par le serveur ou en conflit de version.
export async function operationsBloquees() {
  return (await operationsDuCompte()).filter((operation) => operation.status === "rejet" || operation.status === "conflict");
}

export async function abandonnerOperation(operationId) {
  await removeOfflineOperation(operationId);
}

// Conflit : on garde la saisie locale, rebasee sur la version serveur ; elle repart a la prochaine synchronisation.
export async function garderSaisieLocale(operationId) {
  const operation = await getOfflineOperation(operationId);
  if (!operation || !operation.server_visit?.updated_at) return false;
  operation.status = "pending";
  operation.client_base_updated_at = operation.server_visit.updated_at;
  await updateOfflineOperation(operation);
  return true;
}

async function premierConflit() {
  const operations = await operationsDuCompte();
  return operations.find((operation) => operation.status === "conflict");
}

// Une seule synchronisation a la fois : l'evenement `online` peut arriver
// pendant une synchronisation deja lancee et renverrait les memes visites.
let enCours = null;

export function synchroniserVisites(rappels) {
  if (!enCours) {
    enCours = executer(rappels).finally(() => { enCours = null; });
  }
  return enCours;
}

async function executer({ surEtat, surConflit, surMessage }) {
  // navigator.onLine peut rester bloque a tort (WebView Android) : on tente reellement, un echec reseau garde l'operation en file.
  if (!state.authenticated) {
    await surEtat(navigator.onLine ? "online" : "offline");
    return;
  }
  // Une operation rejetee ou en conflit attend un choix explicite ; celles d'un autre compte attendent sa session.
  const duCompte = await operationsDuCompte();
  const operations = duCompte.filter((operation) => operation.status !== "rejet" && operation.status !== "conflict");
  if (!operations.length) {
    await surEtat("online");
    return;
  }
  // Ordre par visite : tant qu'une operation d'une visite attend un choix, les suivantes de la meme visite attendent aussi.
  const visitesBloquees = new Set(duCompte.filter((operation) => (operation.status === "rejet" || operation.status === "conflict") && operation.entity_id).map((operation) => operation.entity_id));
  await surEtat("syncing");
  for (const operation of operations.sort((left, right) => left.created_at.localeCompare(right.created_at))) {
    if (operation.entity_id && visitesBloquees.has(operation.entity_id)) continue;
    try {
      const path = operation.operation === "update" ? `/visites/${operation.entity_id}` : "/visites";
      const method = operation.operation === "update" ? "PATCH" : "POST";
      const headers = { "Idempotency-Key": operation.operation_id, "X-Sync-Protocol": "1" };
      if (operation.client_base_updated_at) headers["X-Client-Base-Updated-At"] = operation.client_base_updated_at;
      const synced = await requete(path, { method, body: operation.payload, headers });
      await removeOfflineOperation(operation.operation_id);
      // Modification envoyee : les modifications suivantes (pas les deja envoyees, que updateOfflineOperation ressusciterait) repartent de la nouvelle version serveur.
      if (operation.operation === "update" && synced?.updated_at) {
        for (const suivante of operations) {
          if (suivante.created_at > operation.created_at && suivante.operation === "update" && suivante.entity_id === operation.entity_id && suivante.client_base_updated_at) {
            suivante.client_base_updated_at = synced.updated_at;
            await updateOfflineOperation(suivante);
          }
        }
      }
      if (synced?.avertissements?.length) surMessage(t("Visite synchronisee. {avertissements}", { avertissements: synced.avertissements.join(" ") }));
    } catch (error) {
      if (error.status === 409 && operation.operation === "update") {
        // Conflit de version : la saisie attend un choix, les suivantes continuent.
        operation.status = "conflict";
        try {
          operation.server_visit = await requete(`/visites/${operation.entity_id}`);
        } catch {
          operation.server_visit = null;
        }
        await updateOfflineOperation(operation);
        visitesBloquees.add(operation.entity_id);
        surConflit(await premierConflit());
        continue;
      } else if (error.status === 404 || error.status === 409 || error.status === 422) {
        // Refus definitif (ruche supprimee ou demontee, saisie invalide) : gardee et signalee, les suivantes passent.
        operation.status = "rejet";
        operation.rejet_message = error.message;
        await updateOfflineOperation(operation);
        if (operation.entity_id) visitesBloquees.add(operation.entity_id);
        surMessage(t("Visite refusee par le serveur: {message}", { message: error.message }));
        continue;
      }
      if (navigator.onLine) surMessage(t("Synchronisation en attente: {message}", { message: error.message }));
      break;
    }
  }
  await surEtat("online");
}
