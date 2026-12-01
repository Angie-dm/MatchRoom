// Private offline records are scoped to an already authenticated account.
// They are not credentials and never restore a server session. No PIN/key is
// persisted, so this service never claims strong encryption for browser data.
const DATABASE = "matchroom-offline-access";
const SNAPSHOT_STORE = "snapshots";
const DEFAULT_FRESHNESS_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const SNAPSHOT_MAX_BYTES = 1024 * 1024;

function openDatabase() {
  if (!("indexedDB" in globalThis)) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(SNAPSHOT_STORE)) request.result.createObjectStore(SNAPSHOT_STORE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("No pudimos abrir el almacenamiento local."));
  });
}

async function transact(mode, action) {
  const database = await openDatabase();
  if (!database) throw new Error("Este navegador no permite almacenamiento local.");
  try {
    const transaction = database.transaction(SNAPSHOT_STORE, mode);
    const result = await action(transaction.objectStore(SNAPSHOT_STORE));
    await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onerror = () => reject(transaction.error); transaction.onabort = () => reject(transaction.error); });
    return result;
  } finally { database.close(); }
}

function requestValue(request) {
  return new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
}

function snapshotKey(ownerId, key) { return `${ownerId}:${key}`; }

export async function savePrivateSnapshot(ownerId, key, value, freshnessMs = DEFAULT_FRESHNESS_MS) {
  if (!ownerId) throw new Error("No pudimos asociar el contenido a una cuenta.");
  if (new TextEncoder().encode(JSON.stringify(value)).byteLength > SNAPSHOT_MAX_BYTES) throw new Error("El contenido es demasiado grande para guardarlo sin conexión.");
  const now = Date.now();
  await transact("readwrite", (store) => store.put({ key: snapshotKey(ownerId, key), ownerId, value, updatedAt: now, expiresAt: now + freshnessMs, retainUntil: now + MAX_RETENTION_MS }));
  return { updatedAt: now, expiresAt: now + freshnessMs };
}

export async function readPrivateSnapshot(ownerId, key) {
  if (!ownerId) return null;
  const record = await transact("readonly", (store) => requestValue(store.get(snapshotKey(ownerId, key))));
  if (!record || record.ownerId !== ownerId || record.retainUntil <= Date.now()) return null;
  return { value: record.value, updatedAt: record.updatedAt, expiresAt: record.expiresAt, stale: record.expiresAt <= Date.now() };
}

// Logout removes only the current account's private cache. It does not touch
// public PWA/cache data or private records belonging to other accounts.
export async function clearOfflineAccess(ownerId) {
  if (!ownerId) return;
  await transact("readwrite", async (store) => {
    const keys = await requestValue(store.getAllKeys());
    keys.filter((key) => String(key).startsWith(`${ownerId}:`)).forEach((key) => store.delete(key));
  });
}
