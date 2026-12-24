/**
 * Lightweight trailing-debounce localStorage writer that prevents synchronous
 * JSON.stringify calls from blocking user taps on the main thread.
 * Pending writes flush automatically on pagehide / visibilitychange so no
 * user state is ever lost when backgrounding or closing the app.
 */

type PendingWriter = {
  timer: number;
  write: () => void;
};

const pendingWriters = new Map<string, PendingWriter>();
let flushListenersAttached = false;

function flushAllPendingWrites(): void {
  for (const [key, entry] of pendingWriters.entries()) {
    if (typeof window !== 'undefined') {
      window.clearTimeout(entry.timer);
    }
    pendingWriters.delete(key);
    try {
      entry.write();
    } catch {
      // Ignore quota / privacy mode errors on background flush
    }
  }
}

function ensureFlushListeners(): void {
  if (flushListenersAttached || typeof window === 'undefined') return;
  flushListenersAttached = true;
  window.addEventListener('pagehide', flushAllPendingWrites);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushAllPendingWrites();
      }
    });
  }
}

/**
 * Schedules a trailing debounced localStorage write for `key`.
 * Repeated taps within `delayMs` collapse into a single serialization pass.
 */
export function scheduleLocalStorageWrite(
  key: string,
  write: () => void,
  delayMs = 500
): void {
  if (typeof window === 'undefined') return;
  ensureFlushListeners();
  const existing = pendingWriters.get(key);
  if (existing) {
    window.clearTimeout(existing.timer);
  }
  const timer = window.setTimeout(() => {
    pendingWriters.delete(key);
    try {
      write();
    } catch {
      // Ignore quota / privacy mode errors
    }
  }, delayMs);
  pendingWriters.set(key, {timer, write});
}

/**
 * Cancels any pending write for `key`.
 */
export function cancelScheduledLocalStorageWrite(key: string): void {
  const existing = pendingWriters.get(key);
  if (!existing) return;
  if (typeof window !== 'undefined') {
    window.clearTimeout(existing.timer);
  }
  pendingWriters.delete(key);
}
