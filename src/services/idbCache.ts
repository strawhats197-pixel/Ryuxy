const CACHE_DB_NAME = 'ryuxy_cache_v1';
const CACHE_DB_VERSION = 1;
const API_CACHE_STORE = 'kv_cache';
const USER_CACHE_STORE = 'user_store';

const DEFAULT_MAX_ENTRY_BYTES = 450_000;
const DEFAULT_MAX_API_ENTRIES = 220;

interface ApiCacheRecord<T = unknown> {
  key: string;
  namespace: string;
  timestamp: number;
  updatedAt: number;
  approxBytes: number;
  data: T;
}

interface UserCacheRecord<T = unknown> {
  key: string;
  updatedAt: number;
  data: T;
}

export interface IdbCacheReadOptions {
  ttlMs?: number;
  allowExpired?: boolean;
}

export interface IdbCacheWriteOptions {
  maxBytes?: number;
  maxEntries?: number;
}

const REBUILDABLE_LOCAL_STORAGE_PREFIXES = [
  'ryuxy_al_',
  'anivault_jikan_eps_',
  'ryuxy_jikan_themes_',
  'ryuxy_manga_ch_v1_',
  'ryuxy_dub_v1_',
  'ryuxy_anime_episodes_v1_',
  'ryuxy_catch_up_',
  'ryuxy_filler_',
] as const;

let dbPromise: Promise<IDBDatabase> | null = null;
let pendingPruneTimer: ReturnType<typeof setTimeout> | null = null;
let legacyCacheCleanupRan = false;

function openCacheDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser/WebView.'));
      return;
    }
    try {
      const req = indexedDB.open(CACHE_DB_NAME, CACHE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(API_CACHE_STORE)) {
          const store = db.createObjectStore(API_CACHE_STORE, {keyPath: 'key'});
          store.createIndex('updatedAt', 'updatedAt', {unique: false});
          store.createIndex('namespace', 'namespace', {unique: false});
        }
        if (!db.objectStoreNames.contains(USER_CACHE_STORE)) {
          db.createObjectStore(USER_CACHE_STORE, {keyPath: 'key'});
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('Failed to open Ryuxy IndexedDB cache.'));
      };
      req.onblocked = () => {
        dbPromise = null;
        reject(new Error('Ryuxy IndexedDB cache open was blocked.'));
      };
    } catch (err) {
      dbPromise = null;
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
  return dbPromise;
}

function makeNamespacedKey(namespace: string, key: string): string {
  return `${namespace}::${key}`;
}

export async function idbCacheGet<T>(
  namespace: string,
  key: string,
  options?: IdbCacheReadOptions
): Promise<T | null> {
  try {
    const db = await openCacheDb();
    const record = await new Promise<ApiCacheRecord<T> | undefined>((resolve, reject) => {
      const tx = db.transaction(API_CACHE_STORE, 'readonly');
      tx.onabort = () => reject(tx.error || new Error('IndexedDB read transaction aborted.'));
      const req = tx.objectStore(API_CACHE_STORE).get(makeNamespacedKey(namespace, key));
      req.onsuccess = () => resolve(req.result as ApiCacheRecord<T> | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record) return null;
    if (
      !options?.allowExpired &&
      options?.ttlMs !== undefined &&
      Date.now() - record.timestamp >= options.ttlMs
    ) {
      return null;
    }
    return record.data;
  } catch {
    return null;
  }
}

async function pruneApiCacheStore(maxEntries: number): Promise<void> {
  try {
    const db = await openCacheDb();
    const allRecords = await new Promise<ApiCacheRecord[]>((resolve, reject) => {
      const tx = db.transaction(API_CACHE_STORE, 'readonly');
      tx.onabort = () => reject(tx.error || new Error('IndexedDB prune read aborted.'));
      const req = tx.objectStore(API_CACHE_STORE).getAll();
      req.onsuccess = () => resolve((req.result as ApiCacheRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    if (allRecords.length <= maxEntries) return;
    allRecords.sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
    const toDelete = allRecords.slice(0, allRecords.length - maxEntries);
    if (toDelete.length === 0) return;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(API_CACHE_STORE, 'readwrite');
      tx.onabort = () => reject(tx.error || new Error('IndexedDB prune delete aborted.'));
      const store = tx.objectStore(API_CACHE_STORE);
      for (const item of toDelete) {
        store.delete(item.key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore background prune errors
  }
}

function schedulePrune(maxEntries: number): void {
  if (pendingPruneTimer) return;
  pendingPruneTimer = setTimeout(() => {
    pendingPruneTimer = null;
    void pruneApiCacheStore(maxEntries);
  }, 1500);
}

export async function idbCacheSet<T>(
  namespace: string,
  key: string,
  data: T,
  options?: IdbCacheWriteOptions
): Promise<boolean> {
  try {
    const maxBytes = options?.maxBytes ?? DEFAULT_MAX_ENTRY_BYTES;
    const maxEntries = options?.maxEntries ?? DEFAULT_MAX_API_ENTRIES;
    const serialized = JSON.stringify(data);
    if (!serialized || serialized.length > maxBytes) {
      return false;
    }
    const now = Date.now();
    const record: ApiCacheRecord<T> = {
      key: makeNamespacedKey(namespace, key),
      namespace,
      timestamp: now,
      updatedAt: now,
      approxBytes: serialized.length,
      data,
    };
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(API_CACHE_STORE, 'readwrite');
      tx.onabort = () => reject(tx.error || new Error('IndexedDB write transaction aborted.'));
      tx.objectStore(API_CACHE_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    schedulePrune(maxEntries);
    return true;
  } catch {
    return false;
  }
}

export async function saveUserCacheToIdb<T>(key: string, data: T): Promise<boolean> {
  try {
    const db = await openCacheDb();
    const record: UserCacheRecord<T> = {
      key,
      updatedAt: Date.now(),
      data,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(USER_CACHE_STORE, 'readwrite');
      tx.onabort = () => reject(tx.error || new Error('IndexedDB user write aborted.'));
      tx.objectStore(USER_CACHE_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export async function loadUserCacheFromIdb<T>(key: string): Promise<T | null> {
  try {
    const db = await openCacheDb();
    const record = await new Promise<UserCacheRecord<T> | undefined>((resolve, reject) => {
      const tx = db.transaction(USER_CACHE_STORE, 'readonly');
      tx.onabort = () => reject(tx.error || new Error('IndexedDB user read aborted.'));
      const req = tx.objectStore(USER_CACHE_STORE).get(key);
      req.onsuccess = () => resolve(req.result as UserCacheRecord<T> | undefined);
      req.onerror = () => reject(req.error);
    });
    return record ? record.data : null;
  } catch {
    return null;
  }
}

export async function removeUserCacheFromIdb(key: string): Promise<void> {
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(USER_CACHE_STORE, 'readwrite');
      tx.onabort = () => reject(tx.error || new Error('IndexedDB user delete aborted.'));
      tx.objectStore(USER_CACHE_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

/**
 * Frees bloated localStorage entries from older builds that stored large, rebuildable
 * API/metadata caches (AniList, Jikan, Manga chapter lists, Dub info, Episode arcs, Filler/CatchUp).
 * Never calls localStorage.clear(), never deletes firebase:* keys, and never touches user settings,
 * watchlists, profiles, or offline queues.
 */
export function evictRebuildableLocalStorageCaches(): number {
  if (legacyCacheCleanupRan) return 0;
  legacyCacheCleanupRan = true;
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k || k.startsWith('firebase:')) continue;
      if (REBUILDABLE_LOCAL_STORAGE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
    return keysToRemove.length;
  } catch {
    return 0;
  }
}
