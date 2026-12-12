import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {getFirebaseIdToken} from '../lib/firebase';
import {apiUrl} from './appMeta';
import {MangaChapter, MangaPage, OfflineChapterRecord} from '../types/anime';

const DB_NAME = 'ryuxy_offline_manga_v1';
const DB_VERSION = 1;
const STORE_NAME = 'chapters';

function isSameApiOriginUrl(rawUrl: string): boolean {
  try {
    const baseOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://ryuxy.app';
    const apiOrigin = new URL(apiUrl('/api/health'), baseOrigin).origin;
    const target = new URL(rawUrl, baseOrigin);
    return target.origin === apiOrigin;
  } catch {
    return false;
  }
}

async function fetchImageBlobForOffline(url: string, referer?: string): Promise<Blob> {
  const isProxyEndpoint =
    isSameApiOriginUrl(url) &&
    (url.includes('/api/manga/image-proxy') || url.includes('/api/suwayomi/image'));
  const token = isProxyEndpoint ? await getFirebaseIdToken() : null;

  try {
    const resp = await fetch(url, {
      headers: token ? {Authorization: `Bearer ${token}`} : undefined,
      signal: AbortSignal.timeout(15000),
    });
    if (resp.ok) {
      return await resp.blob();
    }
  } catch {
    // Fall back to CapacitorHttp on native Android
  }

  if (Capacitor.isNativePlatform()) {
    const nativeHeaders: Record<string, string> = {};
    if (referer) nativeHeaders.Referer = referer;
    if (token && isSameApiOriginUrl(url)) {
      nativeHeaders.Authorization = `Bearer ${token}`;
    }
    const nativeResp = await CapacitorHttp.get({
      url,
      responseType: 'blob',
      headers: Object.keys(nativeHeaders).length > 0 ? nativeHeaders : undefined,
      connectTimeout: 15000,
      readTimeout: 15000,
    });
    if (nativeResp.status >= 200 && nativeResp.status < 300 && typeof nativeResp.data === 'string') {
      const base64Clean = nativeResp.data.replace(/^data:[^;]+;base64,/, '');
      const bin = atob(base64Clean);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      const ctHeader =
        nativeResp.headers?.['content-type'] ||
        nativeResp.headers?.['Content-Type'] ||
        'image/jpeg';
      return new Blob([bytes], {type: ctHeader});
    }
  }

  throw new Error('Unable to fetch offline page image.');
}

let offlineDbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (offlineDbPromise) return offlineDbPromise;
  offlineDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      offlineDbPromise = null;
      reject(new Error('IndexedDB is unavailable on this device.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {keyPath: 'key'});
        store.createIndex('anilistId', 'anilistId', {unique: false});
        store.createIndex('downloadedAt', 'downloadedAt', {unique: false});
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        offlineDbPromise = null;
      };
      db.onclose = () => {
        offlineDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      offlineDbPromise = null;
      reject(req.error || new Error('Failed to open offline manga DB.'));
    };
    req.onblocked = () => {
      offlineDbPromise = null;
      reject(new Error('Offline manga IndexedDB open was blocked.'));
    };
  });
  return offlineDbPromise;
}

export function makeOfflineChapterKey(anilistId: number, chapterId: string): string {
  return `${anilistId}__${chapterId}`;
}

export async function saveOfflineChapter(params: {
  anilistId: number;
  mangaTitle: string;
  coverImage?: string;
  chapter: MangaChapter;
  pages: MangaPage[];
  onProgress?: (done: number, total: number) => void;
}): Promise<OfflineChapterRecord> {
  const {anilistId, mangaTitle, coverImage, chapter, pages, onProgress} = params;
  if (!pages.length) {
    throw new Error('No readable pages found to download.');
  }

  let refererOrigin = '';
  try {
    if (/^https?:\/\//i.test(chapter.url)) {
      refererOrigin = `${new URL(chapter.url).origin}/`;
    }
  } catch {
    refererOrigin = '';
  }

  const pageBlobs: {index: number; blob: Blob}[] = [];
  let sizeBytes = 0;

  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i];
    const targetUrl = Capacitor.isNativePlatform() ? page.rawUrl || page.imageUrl : page.imageUrl;
    const blob = await fetchImageBlobForOffline(targetUrl, refererOrigin || undefined);
    sizeBytes += blob.size;
    pageBlobs.push({index: page.index || i + 1, blob});
    onProgress?.(i + 1, pages.length);
  }

  const record: OfflineChapterRecord = {
    key: makeOfflineChapterKey(anilistId, chapter.id),
    anilistId,
    mangaTitle: mangaTitle.slice(0, 200),
    ...(coverImage ? {coverImage: coverImage.slice(0, 500)} : {}),
    chapterId: chapter.id,
    chapterNumber: chapter.chapterNumber,
    label: chapter.label,
    source: chapter.source,
    pages: pageBlobs,
    sizeBytes,
    downloadedAt: Date.now(),
  };

  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.onabort = () => reject(tx.error || new Error('Failed to save offline chapter (aborted).'));
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save offline chapter.'));
  });
  return record;
}

export async function getOfflineChapter(
  anilistId: number,
  chapterId: string
): Promise<OfflineChapterRecord | null> {
  try {
    const db = await openOfflineDb();
    const record = await new Promise<OfflineChapterRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      tx.onabort = () => reject(tx.error || new Error('Offline chapter lookup aborted.'));
      const req = tx.objectStore(STORE_NAME).get(makeOfflineChapterKey(anilistId, chapterId));
      req.onsuccess = () => resolve((req.result as OfflineChapterRecord | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    return record;
  } catch {
    return null;
  }
}

export async function getOfflineChaptersForManga(anilistId: number): Promise<OfflineChapterRecord[]> {
  try {
    const db = await openOfflineDb();
    const list = await new Promise<OfflineChapterRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      tx.onabort = () => reject(tx.error || new Error('Offline chapters lookup aborted.'));
      const idx = tx.objectStore(STORE_NAME).index('anilistId');
      const req = idx.getAll(IDBKeyRange.only(anilistId));
      req.onsuccess = () => resolve((req.result as OfflineChapterRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return list.sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
  } catch {
    return [];
  }
}

export async function getAllOfflineChapters(): Promise<OfflineChapterRecord[]> {
  try {
    const db = await openOfflineDb();
    const list = await new Promise<OfflineChapterRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      tx.onabort = () => reject(tx.error || new Error('Offline chapters list aborted.'));
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineChapterRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    return list.sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
  } catch {
    return [];
  }
}

export async function deleteOfflineChapter(anilistId: number, chapterId: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.onabort = () => reject(tx.error || new Error('Offline chapter delete aborted.'));
      tx.objectStore(STORE_NAME).delete(makeOfflineChapterKey(anilistId, chapterId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function deleteOfflineManga(anilistId: number): Promise<void> {
  const chapters = await getOfflineChaptersForManga(anilistId);
  if (chapters.length === 0) return;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.onabort = () => reject(tx.error || new Error('Offline manga delete aborted.'));
      const store = tx.objectStore(STORE_NAME);
      for (const ch of chapters) {
        store.delete(ch.key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function getOfflineStorageBytes(): Promise<{bytes: number; chaptersCount: number; mangaCount: number}> {
  const all = await getAllOfflineChapters();
  let bytes = 0;
  const mangaSet = new Set<number>();
  for (const ch of all) {
    bytes += ch.sizeBytes || 0;
    mangaSet.add(ch.anilistId);
  }
  return {
    bytes,
    chaptersCount: all.length,
    mangaCount: mangaSet.size,
  };
}

export function offlineRecordToMangaPages(record: OfflineChapterRecord): {
  pages: MangaPage[];
  cleanup: () => void;
} {
  const urls: string[] = [];
  const sorted = [...(record.pages ?? [])].sort((a, b) => a.index - b.index);
  const pages: MangaPage[] = sorted.map((p, idx) => {
    const objUrl = URL.createObjectURL(p.blob);
    urls.push(objUrl);
    return {
      index: p.index || idx + 1,
      imageUrl: objUrl,
      rawUrl: objUrl,
    };
  });
  return {
    pages,
    cleanup: () => {
      for (const u of urls) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      }
    },
  };
}

export function offlineRecordToMangaChapter(record: OfflineChapterRecord): MangaChapter {
  const numeric = parseFloat(record.chapterNumber);
  return {
    id: record.chapterId,
    chapterNumber: record.chapterNumber,
    numericChapter: Number.isFinite(numeric) ? numeric : null,
    label: record.label,
    url: `offline://${record.key}`,
    pagesCount: record.pages?.length ?? 0,
    scanlationGroup: 'Offline Storage',
    publishedAt: new Date(record.downloadedAt).toISOString(),
    source: 'offline',
  };
}

export function formatStorageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
