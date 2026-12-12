import {BookCatalogItem, OfflineBookRecord} from '../types/anime';
import {hashBookKeyToId} from './mediaUtils';

const DB_NAME = 'ryuxy_offline_books_db';
const DB_VERSION = 1;
const STORE_NAME = 'books';

let booksDbPromise: Promise<IDBDatabase> | null = null;

function openBooksDb(): Promise<IDBDatabase> {
  if (booksDbPromise) return booksDbPromise;
  booksDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      booksDbPromise = null;
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {keyPath: 'id'});
        store.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        booksDbPromise = null;
      };
      db.onclose = () => {
        booksDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      booksDbPromise = null;
      reject(req.error ?? new Error('Failed to open offline books DB'));
    };
    req.onblocked = () => {
      booksDbPromise = null;
      reject(new Error('Offline books IndexedDB open was blocked.'));
    };
  });
  return booksDbPromise;
}

export async function getAllOfflineBooks(): Promise<OfflineBookRecord[]> {
  try {
    const db = await openBooksDb();
    return await new Promise<OfflineBookRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      tx.onabort = () => reject(tx.error ?? new Error('Offline books read aborted.'));
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? (req.result as OfflineBookRecord[]) : [];
        list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getOfflineBookById(id: number): Promise<OfflineBookRecord | null> {
  try {
    const db = await openBooksDb();
    return await new Promise<OfflineBookRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      tx.onabort = () => reject(tx.error ?? new Error('Offline book lookup aborted.'));
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as OfflineBookRecord) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveOfflineBookFile(params: {
  file: File | Blob;
  fileName: string;
  targetBook?: BookCatalogItem | null;
  titleOverride?: string;
}): Promise<OfflineBookRecord> {
  const cleanName = params.fileName.trim() || 'Book.epub';
  const isPdf = cleanName.toLowerCase().endsWith('.pdf') || params.file.type === 'application/pdf';
  const format: 'EPUB' | 'PDF' = isPdf ? 'PDF' : 'EPUB';
  const inferredTitle =
    params.titleOverride?.trim() ||
    params.targetBook?.title ||
    cleanName.replace(/\.(epub|pdf)$/i, '').replace(/[_-]+/g, ' ').trim() ||
    'Imported Book';
  const bookKey = params.targetBook?.bookKey || `local:${cleanName}:${params.file.size}`;
  const id = params.targetBook?.id ?? hashBookKeyToId(bookKey);

  const existing = await getOfflineBookById(id);
  const record: OfflineBookRecord = {
    id,
    bookKey,
    title: inferredTitle,
    authors: params.targetBook?.authors ?? (existing?.authors || []),
    coverUrl: params.targetBook?.coverUrl ?? existing?.coverUrl,
    format,
    fileName: cleanName,
    blob: params.file,
    sizeBytes: params.file.size,
    lastCfi: existing?.lastCfi,
    lastPage: existing?.lastPage,
    totalPages: existing?.totalPages ?? params.targetBook?.pageCount ?? undefined,
    updatedAt: Date.now(),
  };

  const db = await openBooksDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.onabort = () => reject(tx.error ?? new Error('Failed to save offline book (aborted).'));
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save offline book'));
  });
  return record;
}

export async function updateOfflineBookProgress(
  id: number,
  patch: {lastCfi?: string; lastPage?: number; totalPages?: number}
): Promise<void> {
  try {
    const existing = await getOfflineBookById(id);
    if (!existing) return;
    const updated: OfflineBookRecord = {
      ...existing,
      ...(patch.lastCfi !== undefined ? {lastCfi: patch.lastCfi} : {}),
      ...(patch.lastPage !== undefined ? {lastPage: patch.lastPage} : {}),
      ...(patch.totalPages !== undefined ? {totalPages: patch.totalPages} : {}),
      updatedAt: Date.now(),
    };
    const db = await openBooksDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.onabort = () => reject(tx.error ?? new Error('Offline book progress update aborted.'));
      tx.objectStore(STORE_NAME).put(updated);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage errors
  }
}

export async function deleteOfflineBook(id: number): Promise<void> {
  try {
    const db = await openBooksDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.onabort = () => reject(tx.error ?? new Error('Offline book delete aborted.'));
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}
