const SWR_STORAGE_KEY = 'ryuxy_swr_cache_v1';
export const SWR_DEFAULT_TTL_MS = 12 * 60 * 1000; // 12 minutes
const MAX_MEM_ENTRIES = 160;
const MAX_LS_ENTRIES = 60;
const MAX_LS_ITEM_CHARS = 45_000;

interface SwrEntry<T> {
  ts: number;
  data: T;
}

const memCache = new Map<string, SwrEntry<unknown>>();
const inFlightFetches = new Map<string, Promise<unknown>>();
let lsIndexLoaded = false;
let lsStore: Record<string, {ts: number; data: unknown}> = {};

function ensureLsLoaded(): void {
  if (lsIndexLoaded || typeof localStorage === 'undefined') return;
  lsIndexLoaded = true;
  try {
    const raw = localStorage.getItem(SWR_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, {ts: number; data: unknown}>;
    if (parsed && typeof parsed === 'object') {
      lsStore = parsed;
    }
  } catch {
    lsStore = {};
  }
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleLsFlush(): void {
  if (typeof localStorage === 'undefined') return;
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    try {
      const entries = Object.entries(lsStore).sort((a, b) => b[1].ts - a[1].ts);
      const trimmed: Record<string, {ts: number; data: unknown}> = {};
      for (const [k, v] of entries.slice(0, MAX_LS_ENTRIES)) {
        trimmed[k] = v;
      }
      lsStore = trimmed;
      localStorage.setItem(SWR_STORAGE_KEY, JSON.stringify(lsStore));
    } catch {
      // If localStorage quota is full, trim aggressively
      try {
        const entries = Object.entries(lsStore)
          .sort((a, b) => b[1].ts - a[1].ts)
          .slice(0, 20);
        lsStore = Object.fromEntries(entries);
        localStorage.setItem(SWR_STORAGE_KEY, JSON.stringify(lsStore));
      } catch {
        // ignore storage errors
      }
    }
  }, 250);
}

function setMem<T>(key: string, entry: SwrEntry<T>): void {
  if (memCache.has(key)) memCache.delete(key);
  memCache.set(key, entry);
  if (memCache.size > MAX_MEM_ENTRIES) {
    const oldest = memCache.keys().next().value;
    if (oldest !== undefined) memCache.delete(oldest);
  }
}

export function readSwrSync<T>(
  key: string,
  opts?: {ttlMs?: number; allowStale?: boolean}
): {data: T; isFresh: boolean; ts: number} | null {
  const ttlMs = opts?.ttlMs ?? SWR_DEFAULT_TTL_MS;
  const allowStale = opts?.allowStale ?? true;

  const mem = memCache.get(key) as SwrEntry<T> | undefined;
  if (mem) {
    const age = Date.now() - mem.ts;
    const isFresh = age < ttlMs;
    if (isFresh || allowStale) {
      return {data: mem.data, isFresh, ts: mem.ts};
    }
  }

  ensureLsLoaded();
  const stored = lsStore[key];
  if (stored && typeof stored.ts === 'number') {
    const age = Date.now() - stored.ts;
    const isFresh = age < ttlMs;
    if (isFresh || allowStale) {
      const typed: SwrEntry<T> = {ts: stored.ts, data: stored.data as T};
      setMem(key, typed);
      return {data: typed.data, isFresh, ts: typed.ts};
    }
  }

  return null;
}

export function writeSwrCache<T>(key: string, data: T): void {
  const ts = Date.now();
  setMem(key, {ts, data});
  if (typeof localStorage === 'undefined') return;
  try {
    const serialized = JSON.stringify(data);
    if (typeof serialized === 'string' && serialized.length <= MAX_LS_ITEM_CHARS) {
      ensureLsLoaded();
      lsStore[key] = {ts, data};
      scheduleLsFlush();
    }
  } catch {
    // ignore non-serializable payloads
  }
}

export interface SwrFetchOptions<T> {
  signal?: AbortSignal;
  ttlMs?: number;
  forceRefresh?: boolean;
  onUpdate?: (fresh: T) => void;
}

/**
 * Stale-While-Revalidate fetch:
 * - If fresh (<12m) cache exists: returns it immediately in 0ms.
 * - If stale (>=12m) cache exists: returns stale immediately AND revalidates silently in the background,
 *   calling `onUpdate(fresh)` once fresh data arrives.
 * - Deduplicates concurrent in-flight network requests for the same key.
 */
export async function swrFetch<T>(
  key: string,
  fetcher: (signal?: AbortSignal) => Promise<T>,
  opts?: SwrFetchOptions<T>
): Promise<T> {
  const ttlMs = opts?.ttlMs ?? SWR_DEFAULT_TTL_MS;
  const signal = opts?.signal;

  if (!opts?.forceRefresh) {
    const cached = readSwrSync<T>(key, {ttlMs, allowStale: true});
    if (cached) {
      if (!cached.isFresh && (typeof navigator === 'undefined' || navigator.onLine)) {
        // Trigger background revalidation cleanly without blocking return
        void runAndStore(key, fetcher, undefined)
          .then((fresh) => {
            if (!signal?.aborted) {
              opts?.onUpdate?.(fresh);
            }
          })
          .catch(() => undefined);
      }
      return cached.data;
    }
  }

  try {
    return await runAndStore(key, fetcher, signal);
  } catch (err) {
    const fallback = readSwrSync<T>(key, {ttlMs, allowStale: true});
    if (fallback) return fallback.data;
    throw err;
  }
}

async function runAndStore<T>(
  key: string,
  fetcher: (signal?: AbortSignal) => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  if (!signal) {
    const existing = inFlightFetches.get(key) as Promise<T> | undefined;
    if (existing) return existing;
  }

  const task = fetcher(signal).then((fresh) => {
    writeSwrCache(key, fresh);
    return fresh;
  });

  if (!signal) {
    inFlightFetches.set(key, task);
    const clearInFlight = () => {
      if (inFlightFetches.get(key) === task) {
        inFlightFetches.delete(key);
      }
    };
    void task.then(clearInFlight, clearInFlight);
  }

  return task;
}
