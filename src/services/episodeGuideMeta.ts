import {apiUrl} from './appMeta';

export interface EpisodeGuideSeasonInfo {
  seasonNumber: number;
  label: string;
  episodeCount?: number;
}

export interface EpisodeGuideRemoteEpisode {
  number: number;
  name?: string;
  overview?: string;
  airDate?: string | null;
  runtime?: number | null;
  stillUrl?: string | null;
  imdbRating?: number | null;
  tmdbRating?: number | null;
  tvmazeRating?: number | null;
}

export interface EpisodeGuideMetaPayload {
  ok: boolean;
  tmdbId: number | null;
  imdbId: string | null;
  season: number;
  seasons: EpisodeGuideSeasonInfo[];
  episodes: EpisodeGuideRemoteEpisode[];
  fetchedAt?: number;
}

export interface ResolvedEpisodeRating {
  score: number;
  source: 'imdb' | 'tmdb' | 'mal' | 'tvmaze';
  label: 'IMDb' | 'TMDB' | 'MAL' | 'TVmaze';
}

const EP_META_CACHE_PREFIX = 'ryuxy_ep_meta_v4_';
const EP_META_TTL_MS = 24 * 60 * 60 * 1000;
const EP_META_MISS_TTL_MS = 10 * 60 * 1000;

const memCache = new Map<string, {ts: number; data: EpisodeGuideMetaPayload}>();
const inFlight = new Map<string, Promise<EpisodeGuideMetaPayload | null>>();

/**
 * Extract an explicit sequel season number from an anime title (e.g., "Black Clover Season 2",
 * "The Apothecary Diaries 3rd Season", "Mob Psycho 100 II", "Blue Box S2").
 * Returns 1 when no sequel season number is present.
 */
export function inferAnimeSeasonNumber(title?: string | null, altTitle?: string | null): number {
  const candidates = [title, altTitle].filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
  for (const raw of candidates) {
    const clean = raw
      .replace(/\s*\((?:19|20)\d{2}\)\s*$/g, '')
      .replace(/\s*\((?:tv|ova|ona|special|movie)\)\s*$/gi, '')
      .trim();

    // "Season 2", "Season 02", "S2", "S02"
    const sMatch = /\b(?:season|s)\s*(\d{1,2})\b/i.exec(clean);
    if (sMatch) {
      const n = Number(sMatch[1]);
      if (Number.isFinite(n) && n >= 1 && n <= 30) return n;
    }

    // "2nd Season", "3rd Season", "4th Season"
    const ordMatch = /\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i.exec(clean);
    if (ordMatch) {
      const n = Number(ordMatch[1]);
      if (Number.isFinite(n) && n >= 1 && n <= 30) return n;
    }

    // Trailing Roman numeral sequel marker (II, III, IV, V) — avoid matching standalone "I"
    const romanMatch = /(?:\s|:|-)(II|III|IV|V|VI)(?:\s*:\s*.+|\s+part\s+\d+)?$/i.exec(clean);
    if (romanMatch) {
      const map: Record<string, number> = {ii: 2, iii: 3, iv: 4, v: 5, vi: 6};
      const n = map[romanMatch[1].toLowerCase()];
      if (n) return n;
    }
  }
  return 1;
}

function buildCacheKey(params: {
  kind: 'anime' | 'tv';
  title: string;
  year?: number | null;
  tmdbId?: number | null;
  imdbId?: string | null;
  season: number;
}): string {
  const safeTitle = params.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  const yearPart = params.year && params.year > 1900 ? `_y${Math.round(params.year)}` : '';
  const idPart =
    params.tmdbId && params.tmdbId > 0
      ? `tmdb_${Math.round(params.tmdbId)}`
      : params.imdbId
      ? `imdb_${params.imdbId}`
      : `q_${safeTitle || 'show'}`;
  return `${params.kind}_${idPart}${yearPart}_s${Math.max(1, Math.round(params.season))}`;
}

function readLocalCache(key: string): EpisodeGuideMetaPayload | null {
  const mem = memCache.get(key);
  if (mem) {
    const ttl = mem.data.episodes.length > 0 ? EP_META_TTL_MS : EP_META_MISS_TTL_MS;
    if (Date.now() - mem.ts < ttl) return mem.data;
  }
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${EP_META_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {ts?: number; data?: EpisodeGuideMetaPayload};
    if (!parsed?.data || typeof parsed.ts !== 'number') return null;
    const ttl = parsed.data.episodes?.length > 0 ? EP_META_TTL_MS : EP_META_MISS_TTL_MS;
    if (Date.now() - parsed.ts >= ttl) return null;
    memCache.set(key, {ts: parsed.ts, data: parsed.data});
    return parsed.data;
  } catch {
    return null;
  }
}

function writeLocalCache(key: string, data: EpisodeGuideMetaPayload): void {
  const ts = Date.now();
  memCache.set(key, {ts, data});
  if (memCache.size > 100) {
    const oldest = memCache.keys().next().value;
    if (oldest !== undefined) memCache.delete(oldest);
  }
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${EP_META_CACHE_PREFIX}${key}`, JSON.stringify({ts, data}));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Normalize Jikan v4 episode score.
 * Jikan `/anime/{id}/episodes` scores are on a 1.0–5.0 star scale.
 * Convert values <= 5 to the 0–10 scale so they compare accurately against IMDb/TMDB.
 */
export function normalizeJikanEpisodeScore(raw: number | null | undefined): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return null;
  const scaled = raw <= 5 ? raw * 2 : raw;
  const clamped = Math.min(10, Math.max(0.1, scaled));
  return Math.round(clamped * 10) / 10;
}

/**
 * Choose the single best episode rating with strict fallback priority:
 * IMDb (real episode rating) -> TMDB vote_average -> Jikan/MAL score -> null (Unrated).
 */
export function resolveBestEpisodeRating(input: {
  imdbRating?: number | null;
  tmdbRating?: number | null;
  jikanScore?: number | null;
  tvmazeRating?: number | null;
}): ResolvedEpisodeRating | null {
  if (typeof input.imdbRating === 'number' && Number.isFinite(input.imdbRating) && input.imdbRating > 0 && input.imdbRating <= 10) {
    return {
      score: Math.round(input.imdbRating * 10) / 10,
      source: 'imdb',
      label: 'IMDb',
    };
  }
  if (typeof input.tmdbRating === 'number' && Number.isFinite(input.tmdbRating) && input.tmdbRating > 0 && input.tmdbRating <= 10) {
    return {
      score: Math.round(input.tmdbRating * 10) / 10,
      source: 'tmdb',
      label: 'TMDB',
    };
  }
  const normJikan = normalizeJikanEpisodeScore(input.jikanScore);
  if (normJikan !== null) {
    return {
      score: normJikan,
      source: 'mal',
      label: 'MAL',
    };
  }
  if (typeof input.tvmazeRating === 'number' && Number.isFinite(input.tvmazeRating) && input.tvmazeRating > 0 && input.tvmazeRating <= 10) {
    return {
      score: Math.round(input.tvmazeRating * 10) / 10,
      source: 'tvmaze',
      label: 'TVmaze',
    };
  }
  return null;
}

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Format an ISO or YYYY-MM-DD air date as "Apr 6, 2011".
 */
export function formatEpisodeAirDate(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (ymd) {
    const year = Number(ymd[1]);
    const monthIdx = Number(ymd[2]) - 1;
    const day = Number(ymd[3]);
    if (monthIdx >= 0 && monthIdx <= 11 && day >= 1 && day <= 31 && year >= 1900) {
      return `${MONTH_ABBR[monthIdx]} ${day}, ${year}`;
    }
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return `${MONTH_ABBR[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function formatEpisodeRuntime(minutes?: number | null): string | null {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) return null;
  const mins = Math.round(minutes);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

/**
 * Merge two episode arrays by episode number, preferring fields from primary and filling gaps from fallback.
 */
export function mergeRemoteEpisodeLists(
  primary: EpisodeGuideRemoteEpisode[],
  fallback: EpisodeGuideRemoteEpisode[]
): EpisodeGuideRemoteEpisode[] {
  const byNum = new Map<number, EpisodeGuideRemoteEpisode>();
  for (const ep of fallback) {
    if (!ep || !Number.isFinite(ep.number) || ep.number <= 0) continue;
    byNum.set(ep.number, {...ep});
  }
  for (const ep of primary) {
    if (!ep || !Number.isFinite(ep.number) || ep.number <= 0) continue;
    const prev = byNum.get(ep.number);
    byNum.set(ep.number, {
      number: ep.number,
      name: ep.name || prev?.name,
      overview: (ep.overview || '').trim() || (prev?.overview || '').trim() || undefined,
      airDate: ep.airDate || prev?.airDate || null,
      runtime: ep.runtime || prev?.runtime || null,
      stillUrl: ep.stillUrl || prev?.stillUrl || null,
      imdbRating: ep.imdbRating ?? prev?.imdbRating ?? null,
      tmdbRating: ep.tmdbRating ?? prev?.tmdbRating ?? null,
      tvmazeRating: ep.tvmazeRating ?? prev?.tvmazeRating ?? null,
    });
  }
  return Array.from(byNum.values()).sort((a, b) => a.number - b.number);
}

/**
 * Direct client-side Kitsu fallback (CORS-enabled public API) when server metadata lacks stills/overviews.
 */
async function fetchKitsuEpisodesFallback(
  title: string,
  expectedCount: number,
  targetYear?: number | null
): Promise<EpisodeGuideRemoteEpisode[]> {
  const cleanTitle = title.replace(/\s+/g, ' ').trim();
  if (!cleanTitle) return [];
  try {
    const searchRes = await fetch(
      `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(cleanTitle)}&page[limit]=6`,
      {headers: {Accept: 'application/vnd.api+json'}, signal: AbortSignal.timeout(7000)}
    );
    if (!searchRes.ok) return [];
    const searchJson = (await searchRes.json()) as {
      data?: {
        id: string;
        attributes?: {
          canonicalTitle?: string;
          startDate?: string | null;
          episodeCount?: number | null;
          titles?: Record<string, string>;
        };
      }[];
    };
    const hits = searchJson.data || [];
    if (hits.length === 0) return [];
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const targetNorm = norm(cleanTitle);
    const ranked = hits
      .map((h) => {
        const attr = h.attributes;
        const candTitles = [attr?.canonicalTitle || '', ...Object.values(attr?.titles || {})].map(norm);
        const exact = candTitles.includes(targetNorm);
        const startYear = attr?.startDate ? Number(attr.startDate.slice(0, 4)) : null;
        const yearDiff =
          targetYear && startYear && Number.isFinite(startYear) ? Math.abs(targetYear - startYear) : null;
        let pts = 0;
        if (exact) pts += 60;
        if (yearDiff === 0) pts += 50;
        else if (yearDiff === 1) pts += 25;
        else if (yearDiff !== null && yearDiff >= 3) pts -= 40;
        if (expectedCount > 0 && attr?.episodeCount && attr.episodeCount === expectedCount) pts += 20;
        return {id: h.id, pts, exact, yearDiff};
      })
      .sort((a, b) => b.pts - a.pts);

    const best = ranked[0];
    // Reject obvious season mismatch (e.g., 2017 Season 1 when looking for 2026 Season 2)
    if (!best || (targetYear && best.yearDiff !== null && best.yearDiff >= 3 && !best.exact)) {
      return [];
    }
    const kitsuId = best.id;

    const maxPages = Math.min(5, Math.max(1, Math.ceil((expectedCount || 24) / 20)));
    const out: EpisodeGuideRemoteEpisode[] = [];
    for (let p = 0; p < maxPages; p += 1) {
      const epRes = await fetch(
        `https://kitsu.io/api/edge/anime/${encodeURIComponent(kitsuId)}/episodes?page[limit]=20&page[offset]=${p * 20}&sort=number`,
        {headers: {Accept: 'application/vnd.api+json'}, signal: AbortSignal.timeout(7000)}
      );
      if (!epRes.ok) break;
      const epJson = (await epRes.json()) as {
        data?: {
          attributes?: {
            number?: number;
            canonicalTitle?: string;
            synopsis?: string;
            airdate?: string;
            length?: number;
            thumbnail?: {original?: string; large?: string; medium?: string};
          };
        }[];
      };
      const rows = epJson.data || [];
      if (rows.length === 0) break;
      for (const row of rows) {
        const attr = row.attributes;
        if (!attr || typeof attr.number !== 'number' || attr.number <= 0) continue;
        const still =
          attr.thumbnail?.medium ||
          attr.thumbnail?.large ||
          attr.thumbnail?.original ||
          null;
        out.push({
          number: attr.number,
          name: attr.canonicalTitle || undefined,
          overview: (attr.synopsis || '').replace(/\s+/g, ' ').trim() || undefined,
          airDate: attr.airdate || null,
          runtime: typeof attr.length === 'number' && attr.length > 0 ? attr.length : null,
          stillUrl: still && still.startsWith('http') ? still : null,
        });
      }
      if (rows.length < 20) break;
    }
    return out;
  } catch {
    return [];
  }
}

export async function fetchEpisodeGuideMetadata(params: {
  title: string;
  altTitle?: string;
  year?: number | null;
  kind: 'anime' | 'tv';
  tmdbId?: number | null;
  imdbId?: string | null;
  malId?: number | null;
  season: number;
  totalEpisodes?: number;
}): Promise<EpisodeGuideMetaPayload | null> {
  const inferredSeason =
    params.kind === 'anime' && (!params.season || params.season <= 1)
      ? inferAnimeSeasonNumber(params.title, params.altTitle)
      : Math.max(1, Math.round(params.season || 1));
  const safeSeason = Math.max(1, Math.round(inferredSeason || 1));
  const key = buildCacheKey({
    kind: params.kind,
    title: params.title,
    year: params.year,
    tmdbId: params.tmdbId,
    imdbId: params.imdbId,
    season: safeSeason,
  });

  const cached = readLocalCache(key);
  if (cached) return cached;

  const existing = inFlight.get(key);
  if (existing) return existing;

  const task = (async () => {
    try {
      const qs = new URLSearchParams();
      qs.set('title', params.title);
      if (params.altTitle) qs.set('altTitle', params.altTitle);
      if (params.year && params.year > 1900) qs.set('year', String(Math.round(params.year)));
      qs.set('kind', params.kind);
      qs.set('season', String(safeSeason));
      if (params.tmdbId && params.tmdbId > 0) qs.set('tmdbId', String(Math.round(params.tmdbId)));
      if (params.imdbId && /^tt\d{5,12}$/i.test(params.imdbId)) qs.set('imdbId', params.imdbId);
      if (params.malId && params.malId > 0) qs.set('malId', String(Math.round(params.malId)));
      if (params.totalEpisodes && params.totalEpisodes > 0) {
        qs.set('totalEpisodes', String(Math.min(2000, Math.round(params.totalEpisodes))));
      }

      const res = await fetch(apiUrl(`/api/episodes/metadata?${qs.toString()}`), {
        signal: AbortSignal.timeout(14000),
      }).catch(() => null);

      let payload: EpisodeGuideMetaPayload | null = null;
      if (res && res.ok) {
        const data = (await res.json()) as EpisodeGuideMetaPayload;
        if (data && data.ok && Array.isArray(data.episodes)) {
          payload = {
            ...data,
            seasons: Array.isArray(data.seasons) ? data.seasons : [],
            episodes: data.episodes,
            fetchedAt: Date.now(),
          };
        }
      }

      // If anime still lacks stills/overviews (e.g. server has no TMDB key), enrich via public Kitsu API directly
      const hasStillsOrOverview = Boolean(
        payload?.episodes?.some((e) => Boolean(e.stillUrl) || Boolean(e.overview))
      );
      if (params.kind === 'anime' && !hasStillsOrOverview) {
        const kitsuEps = await fetchKitsuEpisodesFallback(
          params.title,
          params.totalEpisodes || 24,
          params.year
        );
        if (kitsuEps.length > 0) {
          payload = {
            ok: true,
            tmdbId: payload?.tmdbId ?? params.tmdbId ?? null,
            imdbId: payload?.imdbId ?? params.imdbId ?? null,
            season: payload?.season ?? safeSeason,
            seasons: payload?.seasons || [],
            episodes: mergeRemoteEpisodeLists(payload?.episodes || [], kitsuEps),
            fetchedAt: Date.now(),
          };
        }
      }

      if (payload) {
        writeLocalCache(key, payload);
      }
      return payload;
    } catch {
      return null;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, task);
  return task;
}
