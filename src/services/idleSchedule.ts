/**
 * Schedules non-critical background work until after initial paint / idle time,
 * falling back to setTimeout when requestIdleCallback is unavailable (e.g. Safari/older WebViews).
 * Returns a cancel function safe to call from React effect cleanups.
 */
export function scheduleIdleWork(callback: () => void, timeoutMs = 1200): () => void {
  if (typeof window === 'undefined') {
    const timer = setTimeout(callback, Math.min(timeoutMs, 100));
    return () => clearTimeout(timer);
  }

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  if (typeof win.requestIdleCallback === 'function') {
    let cancelled = false;
    const id = win.requestIdleCallback(
      () => {
        if (!cancelled) callback();
      },
      {timeout: timeoutMs}
    );
    return () => {
      cancelled = true;
      if (typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(id);
      }
    };
  }

  const timer = window.setTimeout(callback, Math.min(timeoutMs, 350));
  return () => window.clearTimeout(timer);
}
