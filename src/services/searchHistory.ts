const RECENT_SEARCHES_KEY = 'ryuxy_recent_searches_v1';
const MAX_RECENT_SEARCHES = 5;

const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener error
    }
  });
}

export function subscribeRecentSearches(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function getRecentSearches(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function saveRecentSearches(items: string[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      RECENT_SEARCHES_KEY,
      JSON.stringify(items.slice(0, MAX_RECENT_SEARCHES))
    );
  } catch {
    // ignore storage errors
  }
  notifyListeners();
}

export function addRecentSearch(rawQuery: string): string[] {
  const clean = rawQuery.trim().replace(/\s+/g, ' ');
  if (clean.length < 2) return getRecentSearches();
  const existing = getRecentSearches().filter(
    (item) => item.toLowerCase() !== clean.toLowerCase()
  );
  const next = [clean, ...existing].slice(0, MAX_RECENT_SEARCHES);
  saveRecentSearches(next);
  return next;
}

export function removeRecentSearch(term: string): string[] {
  const target = term.trim().toLowerCase();
  const next = getRecentSearches().filter((item) => item.toLowerCase() !== target);
  saveRecentSearches(next);
  return next;
}

export function clearRecentSearches(): string[] {
  saveRecentSearches([]);
  return [];
}
