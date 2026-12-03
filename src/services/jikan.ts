import {JikanEpisode, JikanThemes} from '../types/anime';
import {idbCacheGet, idbCacheSet} from './idbCache';

const JIKAN_BASE = 'https://api.jikan.moe/v4';
const JIKAN_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

interface JikanEpisodesResult {
  episodes: JikanEpisode[];
  hasNextPage: boolean;
  lastVisiblePage: number;
}

// Polite serial queue so rapid clicks don't trigger Jikan 429 rate-limits (max 3 req/sec)
let queueTail: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

function enqueueJikan<T>(task: () => Promise<T>): Promise<T> {
  const run = queueTail.then(async () => {
    const elapsed = Date.now() - lastRequestAt;
    if (elapsed < 450) {
      await new Promise((r) => setTimeout(r, 450 - elapsed));
    }
    lastRequestAt = Date.now();
    return task();
  });
  queueTail = run.catch(() => undefined);
  return run;
}

export async function fetchAnimeEpisodes(malId: number, page = 1): Promise<JikanEpisodesResult> {
  const cacheKey = `eps_${malId}_p${page}`;
  const cached = await idbCacheGet<JikanEpisodesResult>('jikan', cacheKey, {
    ttlMs: JIKAN_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached) {
    return cached;
  }

  return enqueueJikan(async () => {
    let attempt = 0;
    while (attempt < 3) {
      attempt += 1;
      const res = await fetch(`${JIKAN_BASE}/anime/${malId}/episodes?page=${page}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 900 * attempt));
        continue;
      }
      if (!res.ok) {
        throw new Error(`Jikan API returned ${res.status}`);
      }
      const json = (await res.json()) as {
        data?: JikanEpisode[];
        pagination?: {has_next_page?: boolean; last_visible_page?: number};
      };
      const result: JikanEpisodesResult = {
        episodes: json.data ?? [],
        hasNextPage: Boolean(json.pagination?.has_next_page),
        lastVisiblePage: json.pagination?.last_visible_page ?? 1,
      };
      void idbCacheSet('jikan', cacheKey, result, {maxBytes: 400_000});
      return result;
    }
    throw new Error('Jikan API rate limit exceeded. Please retry in a moment.');
  });
}

export async function fetchAnimeThemes(malId: number): Promise<JikanThemes> {
  const cacheKey = `themes_${malId}`;
  const cached = await idbCacheGet<JikanThemes>('jikan', cacheKey, {
    ttlMs: JIKAN_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached) {
    return cached;
  }

  return enqueueJikan(async () => {
    let attempt = 0;
    while (attempt < 3) {
      attempt += 1;
      const res = await fetch(`${JIKAN_BASE}/anime/${malId}/themes`, {
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 900 * attempt));
        continue;
      }
      if (!res.ok) {
        throw new Error(`Jikan themes returned ${res.status}`);
      }
      const json = (await res.json()) as {
        data?: {openings?: string[]; endings?: string[]};
      };
      const result: JikanThemes = {
        openings: (json.data?.openings ?? []).filter(Boolean),
        endings: (json.data?.endings ?? []).filter(Boolean),
      };
      void idbCacheSet('jikan', cacheKey, result, {maxBytes: 100_000});
      return result;
    }
    throw new Error('Jikan themes rate limit exceeded.');
  });
}
