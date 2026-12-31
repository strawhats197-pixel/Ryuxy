import {
  AiringScheduleItem,
  AnimeMedia,
  AnimeTitle,
  CountryCode,
  FuzzyDate,
  MediaFormat,
  MediaSeason,
  MediaStatus,
  MediaType,
  UnifiedFranchiseGroup,
} from '../types/anime';
import {
  TMDB_MOVIE_OFFSET,
  isBookMedia,
  normalizeExternalStatus,
  resolveKnownAnimeStudioAlias,
} from './mediaUtils';
import {fetchCinemaDetail} from './tmdb';
import {idbCacheGet, idbCacheSet} from './idbCache';
import {jikanFetchJson} from './jikan';
import {bookToAnimeMedia, getCachedBookMetaById, offlineBookToCatalogItem} from './booksCatalog';
import {getOfflineBookById} from './offlineBooks';
export {resolveKnownAnimeStudioAlias};
import {SWR_DEFAULT_TTL_MS, swrFetch} from './swrCache';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const CACHE_TTL_MS = SWR_DEFAULT_TTL_MS; // 12 minutes
const MAX_MEMORY_CACHE_ENTRIES = 120;

function resolveAniListEndpoint(): string {
  if (typeof window === 'undefined') return ANILIST_ENDPOINT;
  const cap = (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor;
  const isNative = Boolean(cap?.isNativePlatform?.());
  const rawBase =
    (typeof import.meta !== 'undefined'
      ? (import.meta as unknown as {env?: Record<string, string | undefined>}).env?.VITE_API_BASE_URL
      : '') || '';
  const cleanBase = rawBase.trim().replace(/\/+$/, '');
  if (!isNative) return '/api/anilist';
  if (cleanBase) return `${cleanBase}/api/anilist`;
  return ANILIST_ENDPOINT;
}

function isAbortLikeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as {name?: unknown}).name || '') : '';
  const msg = 'message' in err ? String((err as {message?: unknown}).message || '') : '';
  return (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    /signal is aborted|the user aborted a request|timed out/i.test(msg)
  );
}

function buildTimedSignal(
  externalSignal?: AbortSignal,
  timeoutMs = 8000
): AbortSignal {
  const timeoutSig = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timeoutSig;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([externalSignal, timeoutSig]);
  }
  const ctrl = new AbortController();
  const onAbort = () =>
    ctrl.abort(externalSignal.reason ?? new DOMException('Request cancelled', 'AbortError'));
  let timer: ReturnType<typeof setTimeout> | null = null;
  if (externalSignal.aborted) {
    onAbort();
  } else {
    externalSignal.addEventListener('abort', onAbort, {once: true});
    timer = setTimeout(() => {
      ctrl.abort(new DOMException('Request timed out', 'TimeoutError'));
    }, timeoutMs);
    ctrl.signal.addEventListener(
      'abort',
      () => {
        if (timer) clearTimeout(timer);
        externalSignal.removeEventListener('abort', onAbort);
      },
      {once: true}
    );
  }
  return ctrl.signal;
}

async function fetchAniListWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 10000,
  externalSignal?: AbortSignal
): Promise<Response> {
  const ctrl = new AbortController();
  let timedOut = false;
  const onAbort = () =>
    ctrl.abort(externalSignal?.reason ?? new DOMException('Request cancelled', 'AbortError'));
  if (externalSignal) {
    if (externalSignal.aborted) onAbort();
    else externalSignal.addEventListener('abort', onAbort, {once: true});
  }
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort(new DOMException('AniList request timed out', 'TimeoutError'));
  }, timeoutMs);
  try {
    return await fetch(url, {...init, signal: ctrl.signal});
  } catch (err) {
    if (timedOut && !externalSignal?.aborted) {
      throw new DOMException('AniList request timed out', 'TimeoutError');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onAbort);
    }
  }
}

interface CacheEntry<T> {
  timestamp: number;
  data: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

function setMemoryCache<T>(key: string, entry: CacheEntry<T>): void {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  }
  memoryCache.set(key, entry);
  if (memoryCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      memoryCache.delete(oldestKey);
    }
  }
}

async function fetchAniListNetwork<T>(
  query: string,
  variables: Record<string, unknown>,
  cacheKey: string,
  signal?: AbortSignal,
  timeoutMs = 10000
): Promise<T> {
  const primaryEndpoint = resolveAniListEndpoint();
  const endpoints =
    primaryEndpoint !== ANILIST_ENDPOINT
      ? [primaryEndpoint, ANILIST_ENDPOINT]
      : [ANILIST_ENDPOINT];

  let lastErr: unknown = null;
  for (let i = 0; i < endpoints.length; i += 1) {
    const endpoint = endpoints[i];
    if (signal?.aborted) {
      throw new DOMException('Request cancelled', 'AbortError');
    }
    try {
      const response = await fetchAniListWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({query, variables}),
        },
        timeoutMs,
        signal
      );

      const json = (await response.json().catch(() => null)) as {
        data?: T;
        errors?: {message?: string; status?: number}[];
      } | null;

      const hasGraphqlNotFound = Boolean(
        json?.errors?.some(
          (e) => e?.status === 404 || (typeof e?.message === 'string' && /not found/i.test(e.message))
        )
      );

      // Nullable root lookups (Studio/Staff) return data: { Studio: null } + errors[404] on misses; return cleanly without throwing 404
      if (
        hasGraphqlNotFound &&
        json?.data &&
        typeof json.data === 'object' &&
        ('Studio' in json.data || 'Staff' in json.data)
      ) {
        return json.data;
      }

      if (response.status === 404 || hasGraphqlNotFound) {
        const notFoundErr = new Error(
          json?.errors?.[0]?.message || 'Requested AniList entry was not found (404).'
        );
        notFoundErr.name = 'AniListNotFoundError';
        lastErr = notFoundErr;
        // GraphQL 404 from AniList is definitive — do not issue a second 404 request to graphql.anilist.co
        if (endpoint === ANILIST_ENDPOINT || json !== null) {
          break;
        }
        continue;
      }

      if (!response.ok) {
        lastErr = new Error(`AniList request failed (${response.status})`);
        continue;
      }

      if (!json || json.errors?.length || !json.data) {
        lastErr = new Error(json?.errors?.[0]?.message || 'Invalid AniList response');
        continue;
      }

      setMemoryCache(cacheKey, {timestamp: Date.now(), data: json.data});
      void idbCacheSet('anilist', cacheKey, json.data, {
        maxBytes: 350_000,
        maxEntries: 220,
      });
      return json.data;
    } catch (err) {
      if (signal?.aborted) {
        throw err instanceof Error
          ? err
          : new DOMException('Request cancelled', 'AbortError');
      }
      lastErr = err;
    }
  }

  const stale = await idbCacheGet<T>('anilist', cacheKey, {allowExpired: true});
  if (stale !== null) {
    return stale;
  }
  if (isAbortLikeError(lastErr)) {
    throw new Error('AniList took too long to respond. Please try again.');
  }
  throw lastErr instanceof Error ? lastErr : new Error('AniList request failed');
}

async function queryAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  cacheKey: string,
  opts?: {signal?: AbortSignal; timeoutMs?: number; onUpdate?: (fresh: T) => void}
): Promise<T> {
  const mem = memoryCache.get(cacheKey) as CacheEntry<T> | undefined;
  if (mem && Date.now() - mem.timestamp < CACHE_TTL_MS) {
    return mem.data;
  }

  return swrFetch<T>(
    `anilist:${cacheKey}`,
    (sig) => fetchAniListNetwork<T>(query, variables, cacheKey, sig, opts?.timeoutMs),
    {
      signal: opts?.signal,
      ttlMs: CACHE_TTL_MS,
      onUpdate: opts?.onUpdate,
    }
  );
}

const MEDIA_SEARCH_FRAGMENT = `
  id
  idMal
  type
  countryOfOrigin
  title {
    romaji
    english
    native
  }
  coverImage {
    large
    extraLarge
    color
  }
  genres
  averageScore
  popularity
  format
  episodes
  chapters
  volumes
  duration
  status
  startDate {
    year
    month
    day
  }
  season
  seasonYear
  nextAiringEpisode {
    episode
    airingAt
    timeUntilAiring
  }
  externalLinks {
    site
    url
    language
  }
`;

const MEDIA_CARD_FRAGMENT = `
  id
  idMal
  type
  countryOfOrigin
  title {
    romaji
    english
    native
  }
  synonyms
  coverImage {
    large
    extraLarge
    color
  }
  bannerImage
  description(asHtml: false)
  genres
  studios(isMain: true) {
    nodes {
      id
      name
      isAnimationStudio
    }
  }
  averageScore
  popularity
  format
  episodes
  chapters
  volumes
  duration
  status
  startDate {
    year
    month
    day
  }
  externalLinks {
    site
    url
    language
  }
  endDate {
    year
    month
    day
  }
  season
  seasonYear
  nextAiringEpisode {
    episode
    airingAt
    timeUntilAiring
  }
  relations {
    edges {
      relationType(version: 2)
      node {
        id
        type
        format
        status
        episodes
        chapters
        countryOfOrigin
        nextAiringEpisode {
          episode
        }
        seasonYear
        startDate {
          year
          month
          day
        }
        title {
          romaji
          english
          native
        }
        coverImage {
          large
          extraLarge
        }
      }
    }
  }
`;

export function resolveKnownEpisodeCount(media?: {
  episodes?: number | null;
  chapters?: number | null;
  format?: MediaFormat | null;
  status?: MediaStatus | null;
  type?: MediaType;
  nextAiringEpisode?: {episode: number} | null;
} | null): number | null {
  if (!media) return null;
  if (media.status === 'NOT_YET_RELEASED') return null;
  if (isMangaMedia(media)) {
    return typeof media.chapters === 'number' && media.chapters > 0 ? media.chapters : null;
  }
  if (media.status === 'RELEASING' && media.nextAiringEpisode && media.nextAiringEpisode.episode > 1) {
    return media.nextAiringEpisode.episode - 1;
  }
  if (typeof media.episodes === 'number' && media.episodes > 0) {
    return media.episodes;
  }
  if (media.nextAiringEpisode && media.nextAiringEpisode.episode > 1) {
    return media.nextAiringEpisode.episode - 1;
  }
  return null;
}

export function groupUnifiedFranchises(items: AnimeMedia[]): UnifiedFranchiseGroup[] {
  const byId = new Map<number, AnimeMedia>();
  for (const m of items) byId.set(m.id, m);

  const isMainTvSeries = (format?: MediaFormat | null) => format === 'TV';
  const visited = new Set<number>();
  const groups: UnifiedFranchiseGroup[] = [];

  for (const media of items) {
    if (visited.has(media.id)) continue;
    const cluster: AnimeMedia[] = [media];
    visited.add(media.id);

    if (isMainTvSeries(media.format)) {
      const edges = media.relations?.edges ?? [];
      for (const edge of edges) {
        if (edge.relationType !== 'PREQUEL' && edge.relationType !== 'SEQUEL') continue;
        if (edge.node.type !== (media.type || 'ANIME')) continue;
        if (!isMainTvSeries(edge.node.format)) continue;
        const related = byId.get(edge.node.id);
        if (related && isMainTvSeries(related.format) && !visited.has(related.id)) {
          cluster.push(related);
          visited.add(related.id);
        }
      }
    }

    cluster.sort((a, b) => {
      const ya = a.seasonYear || a.startDate?.year || 9999;
      const yb = b.seasonYear || b.startDate?.year || 9999;
      if (ya !== yb) return ya - yb;
      return a.id - b.id;
    });

    const primaryMedia =
      cluster.find((c) => c.id === media.id) ||
      cluster[cluster.length - 1] ||
      media;
    const extraRelationSeasons = isMainTvSeries(primaryMedia.format)
      ? (primaryMedia.relations?.edges ?? []).filter(
          (e) =>
            (e.relationType === 'PREQUEL' || e.relationType === 'SEQUEL') &&
            e.node.type === (primaryMedia.type || 'ANIME') &&
            isMainTvSeries(e.node.format) &&
            !cluster.some((c) => c.id === e.node.id)
        ).length
      : 0;

    groups.push({
      primaryMedia,
      seasons: cluster,
      seasonCount: cluster.length + extraRelationSeasons,
    });
  }

  return groups;
}

export async function fetchTrendingAnime(page = 1, perPage = 16): Promise<AnimeMedia[]> {
  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(type: ANIME, sort: TRENDING_DESC, isAdult: false) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;
  const data = await queryAniList<{Page: {media: AnimeMedia[]}}>(
    query,
    {page, perPage},
    `trending_anime_${page}_${perPage}`
  );
  return data.Page.media;
}

export function getLocalWeekBoundsSec(): {startSec: number; endSec: number} {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() + diffToMon);
  const startSec = Math.floor(monday.getTime() / 1000);
  const endSec = startSec + 7 * 86400;
  return {startSec, endSec};
}

export async function fetchAiringToday(hoursAhead = 48): Promise<AiringScheduleItem[]> {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startSec = Math.floor(startOfToday.getTime() / 1000);
  const nowSec = Math.floor(Date.now() / 1000);
  const endSec = nowSec + 3600 * hoursAhead;
  const query = `
    query ($start: Int, $end: Int) {
      Page(page: 1, perPage: 45) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          episode
          airingAt
          timeUntilAiring
          media {
            ${MEDIA_CARD_FRAGMENT}
          }
        }
      }
    }
  `;
  const bucket = Math.floor(nowSec / 600);
  const data = await queryAniList<{Page: {airingSchedules: AiringScheduleItem[]}}>(
    query,
    {start: startSec - 1, end: endSec},
    `airing_${hoursAhead}_${bucket}`
  );
  return data.Page.airingSchedules.filter(
    (item) => item.media && item.media.format !== 'MUSIC'
  );
}

export async function fetchWeeklyAllAiring(): Promise<AiringScheduleItem[]> {
  const {startSec, endSec} = getLocalWeekBoundsSec();
  const query = `
    query ($page: Int, $start: Int, $end: Int) {
      Page(page: $page, perPage: 50) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          episode
          airingAt
          timeUntilAiring
          media {
            ${MEDIA_CARD_FRAGMENT}
          }
        }
      }
    }
  `;
  const bucket = Math.floor(Date.now() / 600000);
  const [p1, p2] = await Promise.all([
    queryAniList<{Page: {airingSchedules: AiringScheduleItem[]}}>(
      query,
      {page: 1, start: startSec - 1, end: endSec},
      `weekly_all_1_${startSec}_${bucket}`
    ),
    queryAniList<{Page: {airingSchedules: AiringScheduleItem[]}}>(
      query,
      {page: 2, start: startSec - 1, end: endSec},
      `weekly_all_2_${startSec}_${bucket}`
    ).catch(() => ({Page: {airingSchedules: [] as AiringScheduleItem[]}})),
  ]);

  const combined = [...p1.Page.airingSchedules, ...p2.Page.airingSchedules].filter(
    (item) => item.media && item.media.format !== 'MUSIC'
  );
  const seen = new Set<string>();
  return combined.filter((item) => {
    const key = `${item.media.id}_${item.episode}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function fetchWeeklyAiringForIds(mediaIds: number[]): Promise<AiringScheduleItem[]> {
  const cleanIds = Array.from(
    new Set(mediaIds.filter((n) => Number.isFinite(n) && n > 0 && n < 40_000_000))
  ).slice(0, 40);
  if (cleanIds.length === 0) return [];
  const {startSec, endSec} = getLocalWeekBoundsSec();

  const query = `
    query ($page: Int, $mediaIds: [Int], $start: Int, $end: Int) {
      Page(page: $page, perPage: 50) {
        airingSchedules(mediaId_in: $mediaIds, airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          episode
          airingAt
          timeUntilAiring
          media {
            ${MEDIA_CARD_FRAGMENT}
          }
        }
      }
    }
  `;
  const bucket = Math.floor(Date.now() / 600000);
  const data = await queryAniList<{Page: {airingSchedules: AiringScheduleItem[]}}>(
    query,
    {page: 1, mediaIds: cleanIds, start: startSec - 1, end: endSec},
    `weekly_airing_${cleanIds.join('_')}_${startSec}_${bucket}`
  );
  const seen = new Set<string>();
  return data.Page.airingSchedules.filter((item) => {
    const key = `${item.media.id}_${item.episode}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function fetchUpcomingAnime(page = 1, perPage = 16): Promise<AnimeMedia[]> {
  const query = `
    query ($page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC, isAdult: false) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;
  const data = await queryAniList<{Page: {media: AnimeMedia[]}}>(
    query,
    {page, perPage},
    `upcoming_${page}_${perPage}`
  );
  return data.Page.media;
}

export function getCurrentAndNextSeason(date: Date = new Date()): {
  current: {season: MediaSeason; year: number; label: string; key: string};
  next: {season: MediaSeason; year: number; label: string; key: string};
} {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();

  const order: MediaSeason[] = ['WINTER', 'SPRING', 'SUMMER', 'FALL'];
  const currentIdx = month <= 3 ? 0 : month <= 6 ? 1 : month <= 9 ? 2 : 3;
  const currentSeason = order[currentIdx];
  const nextIdx = (currentIdx + 1) % 4;
  const nextSeason = order[nextIdx];
  const nextYear = currentIdx === 3 ? year + 1 : year;

  const fmt = (s: MediaSeason, y: number) => `${s.charAt(0)}${s.slice(1).toLowerCase()} ${y}`;
  return {
    current: {
      season: currentSeason,
      year,
      label: fmt(currentSeason, year),
      key: `${currentSeason}_${year}`,
    },
    next: {
      season: nextSeason,
      year: nextYear,
      label: fmt(nextSeason, nextYear),
      key: `${nextSeason}_${nextYear}`,
    },
  };
}

export async function fetchSeasonalAnime(
  season: MediaSeason,
  seasonYear: number,
  page = 1,
  perPage = 24,
  signal?: AbortSignal,
  onUpdate?: (items: AnimeMedia[]) => void
): Promise<AnimeMedia[]> {
  const query = `
    query ($season: MediaSeason, $seasonYear: Int, $page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(
          type: ANIME,
          season: $season,
          seasonYear: $seasonYear,
          sort: POPULARITY_DESC,
          isAdult: false
        ) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;
  const data = await queryAniList<{Page: {media: AnimeMedia[]}}>(
    query,
    {season, seasonYear, page, perPage},
    `seasonal_${season}_${seasonYear}_${page}_${perPage}`,
    {
      signal,
      onUpdate: onUpdate ? (fresh) => onUpdate(fresh.Page.media ?? []) : undefined,
    }
  );
  return data.Page.media;
}

export async function fetchTopRatedSeasonalAnime(
  season: MediaSeason,
  seasonYear: number,
  page = 1,
  perPage = 24,
  signal?: AbortSignal,
  onUpdate?: (items: AnimeMedia[]) => void
): Promise<AnimeMedia[]> {
  const query = `
    query ($season: MediaSeason, $seasonYear: Int, $page: Int, $perPage: Int) {
      Page(page: $page, perPage: $perPage) {
        media(
          type: ANIME,
          season: $season,
          seasonYear: $seasonYear,
          sort: [SCORE_DESC, POPULARITY_DESC],
          isAdult: false
        ) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;
  const data = await queryAniList<{Page: {media: AnimeMedia[]}}>(
    query,
    {season, seasonYear, page, perPage},
    `seasonal_top_rated_${season}_${seasonYear}_${page}_${perPage}`,
    {
      signal,
      onUpdate: onUpdate ? (fresh) => onUpdate(fresh.Page.media ?? []) : undefined,
    }
  );
  return data.Page.media;
}

export interface SearchAnimeParams {
  search?: string;
  genre?: string;
  format?: MediaFormat | '';
  status?: MediaStatus | '';
  sort?: 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC';
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
  onUpdate?: (items: AnimeMedia[]) => void;
}

function mapExternalAnimeFormat(raw?: string | null): MediaFormat {
  const upper = (raw || '').toUpperCase();
  if (upper === 'MOVIE') return 'MOVIE';
  if (upper === 'OVA') return 'OVA';
  if (upper === 'ONA') return 'ONA';
  if (upper === 'SPECIAL') return 'SPECIAL';
  if (upper === 'TV_SHORT' || upper === 'TV SHORT') return 'TV_SHORT';
  if (upper === 'MUSIC') return 'MUSIC';
  return 'TV';
}

function normalizeSearchKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Deduplicates mixed AniList + Jikan/Kitsu results by `id`, `idMal`, and normalized English/Romaji title.
 * Always prioritizes native AniList entries (id < 40_000_000) over synthetic Jikan/Kitsu entries.
 */
export function dedupeAnimeResults(items: AnimeMedia[]): AnimeMedia[] {
  // Sort native AniList items ahead of synthetic Jikan (>=40M) / Kitsu (>=45M) items without distorting intra-source order
  const indexed = items.map((item, idx) => ({
    item,
    idx,
    isSynthetic: item.id >= 40_000_000 && item.id < 100_000_000 ? 1 : 0,
  }));
  indexed.sort((a, b) => a.isSynthetic - b.isSynthetic || a.idx - b.idx);

  const seenIds = new Set<number>();
  const seenMalIds = new Set<number>();
  const seenTitles = new Set<string>();
  const out: AnimeMedia[] = [];

  for (const {item} of indexed) {
    if (seenIds.has(item.id)) continue;
    if (typeof item.idMal === 'number' && item.idMal > 0 && seenMalIds.has(item.idMal)) {
      continue;
    }
    const candidateKeys = [item.title?.english, item.title?.romaji]
      .filter((t): t is string => Boolean(t && t.trim()))
      .map(normalizeSearchKey)
      .filter(Boolean);
    if (candidateKeys.some((k) => seenTitles.has(k))) {
      continue;
    }
    seenIds.add(item.id);
    if (typeof item.idMal === 'number' && item.idMal > 0) {
      seenMalIds.add(item.idMal);
    }
    candidateKeys.forEach((k) => seenTitles.add(k));
    out.push(item);
  }
  return out;
}

async function fetchJikanAndKitsuAnimeFallback(
  queryStr: string,
  existingItems: AnimeMedia[],
  signal?: AbortSignal
): Promise<AnimeMedia[]> {
  const clean = queryStr.trim();
  if (!clean || signal?.aborted) return [];

  interface JikanSearchRow {
    mal_id?: number;
    title?: string;
    title_english?: string | null;
    title_japanese?: string | null;
    synopsis?: string | null;
    type?: string | null;
    episodes?: number | null;
    score?: number | null;
    status?: string | null;
    year?: number | null;
    images?: {jpg?: {large_image_url?: string; image_url?: string}};
    genres?: {name?: string}[];
    studios?: {id?: number; name?: string}[];
  }

  interface KitsuSearchRow {
    id?: string;
    attributes?: {
      canonicalTitle?: string;
      titles?: {en?: string; en_jp?: string; ja_jp?: string};
      synopsis?: string | null;
      subtype?: string | null;
      episodeCount?: number | null;
      averageRating?: string | null;
      status?: string | null;
      startDate?: string | null;
      posterImage?: {large?: string; medium?: string; original?: string};
    };
  }

  const [jikanSettled, kitsuSettled] = await Promise.allSettled([
    jikanFetchJson<{data?: JikanSearchRow[]}>(
      `/anime?q=${encodeURIComponent(clean)}&limit=20&sfw=true`,
      {signal, cacheKey: `search_${clean.toLowerCase()}`}
    ),
    fetch(`https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(clean)}&page[limit]=20`, {
      headers: {Accept: 'application/vnd.api+json'},
      signal: buildTimedSignal(signal, 5500),
    }).then((r) => (r.ok ? (r.json() as Promise<{data?: KitsuSearchRow[]}>) : {data: []})),
  ]);

  const jikanRows =
    jikanSettled.status === 'fulfilled' && Array.isArray(jikanSettled.value?.data)
      ? jikanSettled.value.data
      : [];
  const kitsuRows =
    kitsuSettled.status === 'fulfilled' && Array.isArray(kitsuSettled.value?.data)
      ? kitsuSettled.value.data
      : [];

  const existingMalIds = new Set(
    existingItems.map((m) => m.idMal).filter((id): id is number => typeof id === 'number' && id > 0)
  );
  const existingTitles = new Set(
    existingItems
      .flatMap((m) => [m.title.english, m.title.romaji, m.title.native])
      .filter((t): t is string => Boolean(t))
      .map(normalizeSearchKey)
  );

  // Hydrate Jikan hits through AniList idMal_in so we get native AniList IDs & full relation trees when available
  const candidateMalIds = Array.from(
    new Set(
      jikanRows
        .map((row) => row.mal_id)
        .filter((id): id is number => typeof id === 'number' && id > 0 && !existingMalIds.has(id))
    )
  ).slice(0, 18);

  const hydratedByMal = new Map<number, AnimeMedia>();
  if (candidateMalIds.length > 0) {
    try {
      const hydrateQuery = `
        query ($malIds: [Int]) {
          Page(page: 1, perPage: 20) {
            media(type: ANIME, idMal_in: $malIds, isAdult: false) {
              ${MEDIA_CARD_FRAGMENT}
            }
          }
        }
      `;
      const resp = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({query: hydrateQuery, variables: {malIds: candidateMalIds}}),
        signal: buildTimedSignal(signal, 5000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as {data?: {Page?: {media?: AnimeMedia[]}}};
        for (const media of json.data?.Page?.media ?? []) {
          if (media.idMal) hydratedByMal.set(media.idMal, media);
        }
      }
    } catch {
      // Fall back to direct Jikan normalization below
    }
  }

  const extras: AnimeMedia[] = [];
  const seenIds = new Set(existingItems.map((m) => m.id));

  for (const row of jikanRows) {
    const malId = row.mal_id;
    if (!malId) continue;
    if (existingMalIds.has(malId)) continue;
    const hydrated = hydratedByMal.get(malId);
    if (hydrated && !seenIds.has(hydrated.id)) {
      seenIds.add(hydrated.id);
      existingMalIds.add(malId);
      const tKey = normalizeSearchKey(getPreferredTitle(hydrated.title));
      if (tKey) existingTitles.add(tKey);
      extras.push(hydrated);
      continue;
    }

    const titleText = (row.title_english || row.title || '').trim();
    const tKey = normalizeSearchKey(titleText);
    if (!titleText || (tKey && existingTitles.has(tKey))) continue;

    const syntheticId = 40_000_000 + malId;
    if (seenIds.has(syntheticId)) continue;
    seenIds.add(syntheticId);
    existingMalIds.add(malId);
    if (tKey) existingTitles.add(tKey);

    const coverUrl = row.images?.jpg?.large_image_url || row.images?.jpg?.image_url || null;
    const yearNum = row.year ?? null;
    const startDate = yearNum ? {year: yearNum, month: null, day: null} : null;
    const mappedStatus = normalizeExternalStatus(row.status, startDate);

    extras.push({
      id: syntheticId,
      idMal: malId,
      type: 'ANIME',
      title: {
        english: row.title_english || null,
        romaji: row.title || titleText,
        native: row.title_japanese || null,
      },
      coverImage: {large: coverUrl, extraLarge: coverUrl, color: null},
      bannerImage: null,
      description: row.synopsis || null,
      genres: (row.genres ?? []).map((g) => g.name || '').filter(Boolean),
      studios: row.studios?.length
        ? {
            nodes: row.studios.map((s, idx) => ({
              id: s.id ?? idx + 1,
              name: s.name || 'Studio',
              isAnimationStudio: true,
            })),
          }
        : undefined,
      averageScore: typeof row.score === 'number' && row.score > 0 ? Math.round(row.score * 10) : null,
      popularity: null,
      format: mapExternalAnimeFormat(row.type),
      episodes: row.episodes ?? null,
      chapters: null,
      volumes: null,
      duration: null,
      status: mappedStatus,
      startDate,
      endDate: null,
      season: null,
      seasonYear: yearNum,
      nextAiringEpisode: null,
    });
  }

  for (const row of kitsuRows) {
    const attr = row.attributes;
    const kTitle = (attr?.titles?.en || attr?.canonicalTitle || attr?.titles?.en_jp || '').trim();
    const tKey = normalizeSearchKey(kTitle);
    if (!kTitle || (tKey && existingTitles.has(tKey))) continue;
    const numericKitsu = parseInt(String(row.id || ''), 10);
    if (!Number.isFinite(numericKitsu) || numericKitsu <= 0) continue;
    const syntheticId = 45_000_000 + numericKitsu;
    if (seenIds.has(syntheticId)) continue;
    seenIds.add(syntheticId);
    if (tKey) existingTitles.add(tKey);

    const coverUrl =
      attr?.posterImage?.medium || attr?.posterImage?.large || attr?.posterImage?.original || null;
    const year = attr?.startDate ? Number(attr.startDate.slice(0, 4)) || null : null;
    const startDate = year ? {year, month: null, day: null} : null;
    const mappedStatus = normalizeExternalStatus(attr?.status, startDate);
    const avg = attr?.averageRating ? Math.round(Number(attr.averageRating)) : null;

    extras.push({
      id: syntheticId,
      idMal: null,
      type: 'ANIME',
      title: {
        english: attr?.titles?.en || attr?.canonicalTitle || null,
        romaji: attr?.titles?.en_jp || attr?.canonicalTitle || kTitle,
        native: attr?.titles?.ja_jp || null,
      },
      coverImage: {large: coverUrl, extraLarge: coverUrl, color: null},
      bannerImage: null,
      description: attr?.synopsis || null,
      genres: [],
      averageScore: avg && Number.isFinite(avg) ? avg : null,
      popularity: null,
      format: mapExternalAnimeFormat(attr?.subtype),
      episodes: attr?.episodeCount ?? null,
      chapters: null,
      volumes: null,
      duration: null,
      status: mappedStatus,
      startDate,
      endDate: null,
      season: null,
      seasonYear: year,
      nextAiringEpisode: null,
    });
  }

  return extras;
}

interface JikanRawSearchRow {
  mal_id?: number;
  title?: string;
  title_english?: string | null;
  title_japanese?: string | null;
  synopsis?: string | null;
  type?: string | null;
  episodes?: number | null;
  score?: number | null;
  status?: string | null;
  year?: number | null;
  aired?: {from?: string | null};
  images?: {jpg?: {large_image_url?: string; image_url?: string}};
  genres?: {name?: string}[];
  studios?: {mal_id?: number; id?: number; name?: string}[];
}

function normalizeJikanRow(row: JikanRawSearchRow): AnimeMedia | null {
  const malId = row.mal_id;
  if (!malId) return null;
  const titleText = (row.title_english || row.title || '').trim();
  if (!titleText) return null;
  const airedFrom = row.aired?.from ? row.aired.from.slice(0, 10) : '';
  const yr =
    row.year ?? (airedFrom && /^\d{4}/.test(airedFrom) ? Number(airedFrom.slice(0, 4)) : null);
  const mo =
    airedFrom && /^\d{4}-\d{2}/.test(airedFrom) ? Number(airedFrom.slice(5, 7)) || null : null;
  const dy =
    airedFrom && /^\d{4}-\d{2}-\d{2}/.test(airedFrom)
      ? Number(airedFrom.slice(8, 10)) || null
      : null;
  const startDate = yr ? {year: yr, month: mo, day: dy} : null;
  const coverUrl = row.images?.jpg?.large_image_url || row.images?.jpg?.image_url || null;
  return {
    id: 40_000_000 + malId,
    idMal: malId,
    type: 'ANIME',
    title: {
      english: row.title_english || null,
      romaji: row.title || titleText,
      native: row.title_japanese || null,
    },
    coverImage: {large: coverUrl, extraLarge: coverUrl, color: null},
    bannerImage: null,
    description: row.synopsis || null,
    genres: (row.genres ?? []).map((g) => g.name || '').filter(Boolean),
    studios: row.studios?.length
      ? {
          nodes: row.studios.map((s, idx) => ({
            id: s.mal_id ?? s.id ?? idx + 1,
            name: s.name || 'Studio',
            isAnimationStudio: true,
          })),
        }
      : undefined,
    averageScore: typeof row.score === 'number' && row.score > 0 ? Math.round(row.score * 10) : null,
    popularity: null,
    format: mapExternalAnimeFormat(row.type),
    episodes: row.episodes ?? null,
    chapters: null,
    volumes: null,
    duration: null,
    status: normalizeExternalStatus(row.status, startDate),
    startDate,
    endDate: null,
    season: null,
    seasonYear: yr,
    nextAiringEpisode: null,
  };
}

async function fetchJikanBrowseFallback(params: {
  genre?: string;
  format?: MediaFormat | '';
  status?: MediaStatus | '';
  sort?: 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC';
  page?: number;
  signal?: AbortSignal;
}): Promise<AnimeMedia[]> {
  const {status, sort = 'POPULARITY_DESC', page = 1, format, signal} = params;
  if (signal?.aborted) return [];
  let endpoint = `/top/anime?filter=bypopularity&limit=24&page=${page}`;
  if (status === 'NOT_YET_RELEASED') {
    endpoint = `/seasons/upcoming?limit=24&page=${page}`;
  } else if (status === 'RELEASING') {
    endpoint = `/top/anime?filter=airing&limit=24&page=${page}`;
  } else if (sort === 'TRENDING_DESC') {
    endpoint = `/top/anime?filter=airing&limit=24&page=${page}`;
  } else if (sort === 'SCORE_DESC') {
    endpoint = `/top/anime?limit=24&page=${page}`;
  } else if (sort === 'START_DATE_DESC') {
    endpoint = `/seasons/now?limit=24&page=${page}`;
  }
  const res = await jikanFetchJson<{data?: JikanRawSearchRow[]}>(endpoint, {
    signal,
    cacheKey: `browse_${status || 'all'}_${sort}_${format || 'all'}_${page}`,
  });
  let items = (res?.data ?? [])
    .map(normalizeJikanRow)
    .filter((m): m is AnimeMedia => Boolean(m));
  if (format) {
    items = items.filter((m) => m.format === format);
  }
  return dedupeAnimeResults(items);
}

export async function searchAnimeByStudio(
  studioQuery: string,
  opts: {
    page?: number;
    perPage?: number;
    sort?: 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC';
    signal?: AbortSignal;
  } = {}
): Promise<{studioName: string; items: AnimeMedia[]} | null> {
  const clean = studioQuery.trim();
  if (!clean || opts.signal?.aborted) return null;
  const page = opts.page ?? 1;
  const perPage = opts.perPage ?? 24;
  const sort = opts.sort === 'TRENDING_DESC' ? 'POPULARITY_DESC' : opts.sort ?? 'POPULARITY_DESC';
  const studioSearchTerm = resolveKnownAnimeStudioAlias(clean) || clean;

  const studioQueryGql = `
    query ($studioSearch: String, $page: Int, $perPage: Int, $sort: [MediaSort]) {
      Studio(search: $studioSearch) {
        id
        name
        isAnimationStudio
        media(page: $page, perPage: $perPage, sort: $sort, isMain: true) {
          nodes {
            ${MEDIA_SEARCH_FRAGMENT}
          }
        }
      }
    }
  `;

  try {
    const data = await queryAniList<{
      Studio?: {
        id?: number;
        name?: string;
        isAnimationStudio?: boolean;
        media?: {nodes?: AnimeMedia[]};
      } | null;
    }>(
      studioQueryGql,
      {studioSearch: studioSearchTerm, page, perPage, sort: [sort]},
      `studio_${studioSearchTerm.toLowerCase()}_${page}_${sort}`,
      {signal: opts.signal, timeoutMs: 5000}
    );
    const studio = data?.Studio;
    const nodes = (studio?.media?.nodes ?? []).filter(
      (m) => m && m.type === 'ANIME' && m.format !== 'MUSIC'
    );
    if (studio?.name && nodes.length > 0) {
      const normFound = normalizeSearchKey(studio.name);
      const normWanted = normalizeSearchKey(studioSearchTerm);
      const isCloseMatch =
        normFound === normWanted ||
        normFound.includes(normWanted) ||
        normWanted.includes(normFound);
      if (isCloseMatch) {
        return {studioName: studio.name, items: dedupeAnimeResults(nodes)};
      }
    }
  } catch {
    // Fall through to Jikan producers lookup
  }

  // Jikan /producers fallback
  try {
    const prodRes = await jikanFetchJson<{
      data?: {mal_id?: number; titles?: {title?: string}[]}[];
    }>(`/producers?q=${encodeURIComponent(studioSearchTerm)}&limit=5`, {
      signal: opts.signal,
      cacheKey: `producer_${studioSearchTerm.toLowerCase()}`,
    });
    const firstProducer = prodRes?.data?.[0];
    if (firstProducer?.mal_id) {
      const animeRes = await jikanFetchJson<{data?: JikanRawSearchRow[]}>(
        `/anime?producers=${firstProducer.mal_id}&order_by=members&sort=desc&limit=24&page=${page}`,
        {signal: opts.signal, cacheKey: `producer_anime_${firstProducer.mal_id}_${page}`}
      );
      const mapped = dedupeAnimeResults(
        (animeRes?.data ?? [])
          .map(normalizeJikanRow)
          .filter((m): m is AnimeMedia => Boolean(m))
      );
      if (mapped.length > 0) {
        const sName = firstProducer.titles?.[0]?.title || studioSearchTerm;
        return {studioName: sName, items: mapped};
      }
    }
  } catch {
    // ignore Jikan producer failure
  }

  return null;
}

const ANILIST_SEARCH_MEM_TTL_MS = 5 * 60 * 1000;
const ANILIST_SEARCH_MEM_MAX = 120;

const animeSearchMemCache = new Map<
  string,
  {expiresAt: number; value: {items: AnimeMedia[]; matchedStudio?: string}}
>();

const mangaSearchMemCache = new Map<string, {expiresAt: number; value: AnimeMedia[]}>();

function readAnimeSearchMemCache(
  key: string
): {items: AnimeMedia[]; matchedStudio?: string} | null {
  const hit = animeSearchMemCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    animeSearchMemCache.delete(key);
    return null;
  }
  return hit.value;
}

function writeAnimeSearchMemCache(
  key: string,
  value: {items: AnimeMedia[]; matchedStudio?: string}
): void {
  if (value.items.length === 0) return;
  if (animeSearchMemCache.size >= ANILIST_SEARCH_MEM_MAX) {
    const oldestKey = animeSearchMemCache.keys().next().value;
    if (oldestKey !== undefined) animeSearchMemCache.delete(oldestKey);
  }
  animeSearchMemCache.set(key, {
    expiresAt: Date.now() + ANILIST_SEARCH_MEM_TTL_MS,
    value,
  });
}

function readMangaSearchMemCache(key: string): AnimeMedia[] | null {
  const hit = mangaSearchMemCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    mangaSearchMemCache.delete(key);
    return null;
  }
  return hit.value;
}

function writeMangaSearchMemCache(key: string, value: AnimeMedia[]): void {
  if (value.length === 0) return;
  if (mangaSearchMemCache.size >= ANILIST_SEARCH_MEM_MAX) {
    const oldestKey = mangaSearchMemCache.keys().next().value;
    if (oldestKey !== undefined) mangaSearchMemCache.delete(oldestKey);
  }
  mangaSearchMemCache.set(key, {
    expiresAt: Date.now() + ANILIST_SEARCH_MEM_TTL_MS,
    value,
  });
}

export async function searchAnimeWithMeta(
  params: SearchAnimeParams
): Promise<{items: AnimeMedia[]; matchedStudio?: string}> {
  const {
    search,
    genre,
    format,
    status,
    sort = 'POPULARITY_DESC',
    page = 1,
    perPage,
    signal,
    onUpdate,
  } = params;
  const trimmedSearch = search?.trim() || '';
  const hasSearch = Boolean(trimmedSearch);
  const memCacheKey = `${trimmedSearch.toLowerCase()}|${genre || ''}|${format || ''}|${status || ''}|${sort}|${page}|${perPage || ''}`;
  const memHit = readAnimeSearchMemCache(memCacheKey);
  if (memHit) {
    return memHit;
  }

  const studioAlias = hasSearch ? resolveKnownAnimeStudioAlias(trimmedSearch) : null;
  const looksLikeStudioQuery =
    Boolean(studioAlias) || /\b(studio|studios|animation|pictures|works|films)\b/i.test(trimmedSearch);

  // Run studio query immediately when query matches a known animation studio or explicit studio phrasing
  if (hasSearch && (looksLikeStudioQuery || studioAlias) && !genre && !format && !status) {
    const studioRes = await searchAnimeByStudio(trimmedSearch, {
      page,
      perPage: perPage ?? 24,
      sort,
      signal,
    });
    if (studioRes && studioRes.items.length > 0) {
      const payload = {items: studioRes.items, matchedStudio: studioRes.studioName};
      writeAnimeSearchMemCache(memCacheKey, payload);
      return payload;
    }
  }

  const effectivePerPage = perPage ?? (hasSearch ? 20 : 24);
  const effectiveSort = hasSearch
    ? Array.from(
        new Set([
          'SEARCH_MATCH',
          ...(sort && sort !== 'TRENDING_DESC' ? [sort] : []),
          'POPULARITY_DESC',
        ])
      )
    : [sort];

  const variables: Record<string, unknown> = {
    page,
    perPage: effectivePerPage,
    sort: effectiveSort,
  };
  if (hasSearch) variables.search = trimmedSearch;
  if (genre) variables.genre = genre;
  if (format) variables.format = format;
  if (status) variables.status = status;

  const query = `
    query (
      $page: Int,
      $perPage: Int,
      $search: String,
      $genre: String,
      $format: MediaFormat,
      $status: MediaStatus,
      $sort: [MediaSort]
    ) {
      Page(page: $page, perPage: $perPage) {
        media(
          type: ANIME,
          isAdult: false,
          search: $search,
          genre: $genre,
          format: $format,
          status: $status,
          sort: $sort
        ) {
          ${hasSearch ? MEDIA_SEARCH_FRAGMENT : MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;

  const key = `search_anime_v3_${hasSearch ? 'slim' : 'full'}_${JSON.stringify(variables)}`;
  let primaryResults: AnimeMedia[] = [];
  let anilistFailed = false;
  try {
    const data = await queryAniList<{Page: {media: AnimeMedia[]}}>(query, variables, key, {
      signal,
      timeoutMs: hasSearch ? 5000 : 8000,
      onUpdate: onUpdate
        ? (fresh) => onUpdate(dedupeAnimeResults(fresh.Page.media ?? []))
        : undefined,
    });
    primaryResults = dedupeAnimeResults(data.Page.media ?? []);
  } catch (err) {
    if (signal?.aborted || (err as {name?: string})?.name === 'AbortError') {
      throw err;
    }
    anilistFailed = true;
  }

  // Empty-query Trending/Popular fallback through Jikan v4 so Explore -> Anime never fails with "Failed to fetch"
  if (!hasSearch && (anilistFailed || primaryResults.length === 0) && !signal?.aborted) {
    try {
      const browseFallback = await fetchJikanBrowseFallback({
        genre,
        format,
        status,
        sort,
        page,
        signal,
      });
      if (browseFallback.length > 0) {
        const payload = {items: browseFallback};
        writeAnimeSearchMemCache(memCacheKey, payload);
        return payload;
      }
    } catch {
      // ignore fallback error
    }
    if (anilistFailed) {
      throw new Error('Unable to load anime catalog right now. Please try again.');
    }
  }

  const rankSearchHits = (list: AnimeMedia[]): AnimeMedia[] => {
    if (!hasSearch || list.length <= 1) return list;
    const normQuery = normalizeSearchKey(trimmedSearch);
    const scoreHit = (m: AnimeMedia): number => {
      const candidates = [m.title.english, m.title.romaji, m.title.native, ...(m.synonyms ?? [])]
        .filter((t): t is string => Boolean(t && t.trim()));
      let best = 0;
      for (const c of candidates) {
        const nc = normalizeSearchKey(c);
        if (!nc) continue;
        if (nc === normQuery) best = Math.max(best, 10000);
        else if (nc.startsWith(normQuery)) best = Math.max(best, 6000);
        else if (nc.includes(normQuery)) best = Math.max(best, 3000);
      }
      if (m.format === 'TV' || m.format === 'MOVIE') best += 80;
      if (m.popularity) best += Math.min(250, Math.round(m.popularity / 1000));
      return best;
    };
    return [...list].sort((a, b) => scoreHit(b) - scoreHit(a));
  };

  // Render primary results immediately — never block initial search rendering on secondary studio/Jikan enrichment
  if (hasSearch && primaryResults.length > 0) {
    const rankedPrimary = rankSearchHits(primaryResults);
    const immediatePayload = {items: rankedPrimary};
    writeAnimeSearchMemCache(memCacheKey, immediatePayload);

    if (page === 1 && primaryResults.length <= 3 && onUpdate && !signal?.aborted) {
      void (async () => {
        try {
          if (!genre && !format && !status && trimmedSearch.length >= 3) {
            const dynamicStudio = await searchAnimeByStudio(trimmedSearch, {
              page,
              perPage: perPage ?? 24,
              sort,
              signal,
            }).catch(() => null);
            if (signal?.aborted) return;
            if (dynamicStudio && dynamicStudio.items.length > rankedPrimary.length) {
              writeAnimeSearchMemCache(memCacheKey, {
                items: dynamicStudio.items,
                matchedStudio: dynamicStudio.studioName,
              });
              onUpdate(dynamicStudio.items);
              return;
            }
          }
          if (primaryResults.length <= 2) {
            const fallbackExtras = await fetchJikanAndKitsuAnimeFallback(
              trimmedSearch,
              primaryResults,
              signal
            ).catch(() => []);
            if (signal?.aborted || fallbackExtras.length === 0) return;
            const merged = rankSearchHits(
              dedupeAnimeResults([...primaryResults, ...fallbackExtras])
            );
            if (merged.length > rankedPrimary.length) {
              writeAnimeSearchMemCache(memCacheKey, {items: merged});
              onUpdate(merged);
            }
          }
        } catch {
          // keep primary results visible
        }
      })();
    }

    return immediatePayload;
  }

  // Only await secondary studio/Jikan+Kitsu fallback when primary AniList returned zero hits
  if (
    hasSearch &&
    page === 1 &&
    primaryResults.length === 0 &&
    !genre &&
    !format &&
    !status &&
    trimmedSearch.length >= 3 &&
    !signal?.aborted
  ) {
    const dynamicStudio = await searchAnimeByStudio(trimmedSearch, {
      page,
      perPage: perPage ?? 24,
      sort,
      signal,
    }).catch(() => null);
    if (dynamicStudio && dynamicStudio.items.length > 0) {
      const payload = {items: dynamicStudio.items, matchedStudio: dynamicStudio.studioName};
      writeAnimeSearchMemCache(memCacheKey, payload);
      return payload;
    }
  }

  if (hasSearch && page === 1 && primaryResults.length === 0 && !signal?.aborted) {
    try {
      const fallbackExtras = await fetchJikanAndKitsuAnimeFallback(
        trimmedSearch,
        primaryResults,
        signal
      );
      const merged = rankSearchHits(dedupeAnimeResults([...primaryResults, ...fallbackExtras]));
      if (merged.length > 0) {
        const payload = {items: merged};
        writeAnimeSearchMemCache(memCacheKey, payload);
        return payload;
      }
    } catch {
      if (anilistFailed) {
        throw new Error('Search unavailable right now. Please try again.');
      }
    }
  }

  if (anilistFailed && primaryResults.length === 0) {
    throw new Error('Search unavailable right now. Please try again.');
  }

  const finalPayload = {items: rankSearchHits(primaryResults)};
  writeAnimeSearchMemCache(memCacheKey, finalPayload);
  return finalPayload;
}

export async function searchAnime(params: SearchAnimeParams): Promise<AnimeMedia[]> {
  const res = await searchAnimeWithMeta(params);
  return res.items;
}

export interface AniListStaffProfile {
  id?: number;
  name: string;
  description: string;
  imageUrl: string | null;
  primaryOccupations: string[];
  birthDate: string | null;
  homeTown: string | null;
}

export async function fetchStaffWorks(
  staffName: string,
  opts: {staffId?: number; signal?: AbortSignal} = {}
): Promise<{staffName: string; profile?: AniListStaffProfile; items: AnimeMedia[]} | null> {
  const clean = staffName.trim();
  if (!clean && !opts.staffId) return null;
  const gql = `
    query ($search: String, $id: Int) {
      Staff(search: $search, id: $id) {
        id
        name { full }
        image { large }
        description(asHtml: false)
        primaryOccupations
        dateOfBirth { year month day }
        homeTown
        staffMedia(page: 1, perPage: 24, sort: [POPULARITY_DESC]) {
          nodes {
            ${MEDIA_SEARCH_FRAGMENT}
          }
        }
      }
    }
  `;
  try {
    const vars: Record<string, unknown> = opts.staffId ? {id: opts.staffId} : {search: clean};
    const data = await queryAniList<{
      Staff?: {
        id?: number;
        name?: {full?: string | null};
        image?: {large?: string | null};
        description?: string | null;
        primaryOccupations?: string[] | null;
        dateOfBirth?: {year?: number | null; month?: number | null; day?: number | null} | null;
        homeTown?: string | null;
        staffMedia?: {nodes?: AnimeMedia[]};
      } | null;
    }>(gql, vars, `staff_works_v2_${opts.staffId || clean.toLowerCase()}`, {
      signal: opts.signal,
      timeoutMs: 7500,
    });
    const st = data?.Staff;
    const nodes = dedupeAnimeResults(
      (st?.staffMedia?.nodes ?? []).filter((m) => Boolean(m && m.format !== 'MUSIC'))
    );
    const dob = st?.dateOfBirth;
    const birthDate =
      dob?.year && dob?.month && dob?.day
        ? `${dob.year}-${String(dob.month).padStart(2, '0')}-${String(dob.day).padStart(2, '0')}`
        : dob?.year
        ? String(dob.year)
        : null;
    const profile: AniListStaffProfile | undefined = st
      ? {
          id: st.id,
          name: st.name?.full || clean,
          description: (st.description || '').replace(/<[^>]+>/g, '').trim(),
          imageUrl: st.image?.large || null,
          primaryOccupations: Array.isArray(st.primaryOccupations)
            ? st.primaryOccupations.filter(Boolean)
            : [],
          birthDate,
          homeTown: st.homeTown || null,
        }
      : undefined;
    if (nodes.length > 0 || profile) {
      return {staffName: st?.name?.full || clean, profile, items: nodes};
    }
  } catch {
    // ignore and return null
  }
  return null;
}

export interface SearchMangaParams {
  search?: string;
  countryOfOrigin?: CountryCode | '';
  genre?: string;
  tagIn?: string[];
  format?: 'MANGA' | 'NOVEL' | 'ONE_SHOT' | '';
  status?: MediaStatus | '';
  sort?: 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC';
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
  onUpdate?: (items: AnimeMedia[]) => void;
}

interface JikanMangaNode {
  mal_id: number;
  title?: string;
  title_english?: string | null;
  title_japanese?: string | null;
  images?: {
    jpg?: {image_url?: string; large_image_url?: string};
    webp?: {image_url?: string; large_image_url?: string};
  };
  synopsis?: string | null;
  genres?: {name?: string}[];
  score?: number | null;
  members?: number | null;
  chapters?: number | null;
  volumes?: number | null;
  status?: string | null;
  published?: {prop?: {from?: {year?: number | null; month?: number | null; day?: number | null}}};
}

function mapJikanStatus(raw?: string | null): MediaStatus | null {
  const s = (raw || '').toLowerCase();
  if (s.includes('publishing')) return 'RELEASING';
  if (s.includes('finished') || s.includes('complete')) return 'FINISHED';
  if (s.includes('not yet') || s.includes('upcoming')) return 'NOT_YET_RELEASED';
  if (s.includes('hiatus')) return 'HIATUS';
  if (s.includes('discontinued')) return 'CANCELLED';
  return null;
}

async function fetchJikanLightNovelsFallback(params: {
  search?: string;
  status?: MediaStatus | '';
  sort?: 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC';
  page?: number;
  perPage?: number;
  signal?: AbortSignal;
}): Promise<AnimeMedia[]> {
  try {
    const qs = new URLSearchParams();
    qs.set('type', 'lightnovel');
    qs.set('sfw', 'true');
    qs.set('page', String(Math.max(1, params.page ?? 1)));
    qs.set('limit', String(Math.min(25, Math.max(1, params.perPage ?? 24))));
    if (params.search?.trim()) {
      qs.set('q', params.search.trim());
    }
    if (params.status === 'RELEASING') qs.set('status', 'publishing');
    else if (params.status === 'FINISHED') qs.set('status', 'complete');
    else if (params.status === 'NOT_YET_RELEASED') qs.set('status', 'upcoming');

    if (params.sort === 'SCORE_DESC') {
      qs.set('order_by', 'score');
      qs.set('sort', 'desc');
    } else if (params.sort === 'START_DATE_DESC') {
      qs.set('order_by', 'start_date');
      qs.set('sort', 'desc');
    } else {
      qs.set('order_by', 'members');
      qs.set('sort', 'desc');
    }

    const res = await fetch(`https://api.jikan.moe/v4/manga?${qs.toString()}`, {
      signal: params.signal,
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as {data?: JikanMangaNode[]};
    const nodes = Array.isArray(payload?.data) ? payload.data : [];
    return nodes
      .filter((n) => n && Number.isFinite(n.mal_id) && n.mal_id > 0)
      .map((n): AnimeMedia => {
        const img =
          n.images?.webp?.large_image_url ||
          n.images?.jpg?.large_image_url ||
          n.images?.webp?.image_url ||
          n.images?.jpg?.image_url ||
          null;
        const from = n.published?.prop?.from;
        return {
          id: 90_000_000 + n.mal_id,
          idMal: n.mal_id,
          type: 'MANGA',
          countryOfOrigin: 'JP',
          title: {
            english: n.title_english || n.title || 'Untitled Light Novel',
            romaji: n.title || n.title_english || 'Untitled Light Novel',
            native: n.title_japanese || null,
          },
          coverImage: {large: img, extraLarge: img, color: null},
          bannerImage: null,
          description: n.synopsis || null,
          genres: Array.isArray(n.genres)
            ? n.genres.map((g) => g?.name || '').filter(Boolean)
            : [],
          averageScore:
            typeof n.score === 'number' && Number.isFinite(n.score) && n.score > 0
              ? Math.round(n.score * 10)
              : null,
          popularity: typeof n.members === 'number' ? n.members : null,
          format: 'NOVEL',
          episodes: null,
          chapters:
            typeof n.chapters === 'number' && n.chapters > 0 ? n.chapters : null,
          volumes:
            typeof n.volumes === 'number' && n.volumes > 0 ? n.volumes : null,
          duration: null,
          status: mapJikanStatus(n.status),
          startDate: from?.year
            ? {year: from.year, month: from.month ?? null, day: from.day ?? null}
            : null,
          endDate: null,
          season: null,
          seasonYear: from?.year ?? null,
          nextAiringEpisode: null,
        };
      });
  } catch {
    return [];
  }
}

export async function searchManga(params: SearchMangaParams): Promise<AnimeMedia[]> {
  const {
    search,
    countryOfOrigin,
    genre,
    tagIn,
    format,
    status,
    sort = 'TRENDING_DESC',
    page = 1,
    perPage = 24,
    signal,
    onUpdate,
  } = params;

  const variables: Record<string, unknown> = {
    page,
    perPage,
    sort: [sort],
  };
  if (search?.trim()) variables.search = search.trim();
  if (countryOfOrigin) variables.countryOfOrigin = countryOfOrigin;
  if (genre) variables.genre = genre;
  if (tagIn && tagIn.length > 0) variables.tagIn = tagIn;
  if (format) variables.format = format;
  if (status) variables.status = status;

  const query = `
    query (
      $page: Int,
      $perPage: Int,
      $search: String,
      $countryOfOrigin: CountryCode,
      $genre: String,
      $tagIn: [String],
      $format: MediaFormat,
      $status: MediaStatus,
      $sort: [MediaSort]
    ) {
      Page(page: $page, perPage: $perPage) {
        media(
          type: MANGA,
          isAdult: false,
          search: $search,
          countryOfOrigin: $countryOfOrigin,
          genre: $genre,
          tag_in: $tagIn,
          format: $format,
          status: $status,
          sort: $sort
        ) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;

  const trimmed = search?.trim() || '';
  const key = `search_manga_${JSON.stringify(variables)}`;
  const memHit = readMangaSearchMemCache(key);
  if (memHit) {
    return memHit;
  }
  try {
    const data = await queryAniList<{Page: {media: AnimeMedia[]}}>(query, variables, key, {
      signal,
      timeoutMs: trimmed ? 5000 : 8000,
      onUpdate: onUpdate
        ? (fresh) => {
            const list = fresh.Page.media ?? [];
            writeMangaSearchMemCache(key, list);
            onUpdate(list);
          }
        : undefined,
    });
    let list = data.Page.media ?? [];
    if (list.length === 0 && format === 'NOVEL') {
      list = await fetchJikanLightNovelsFallback({
        search,
        status,
        sort,
        page,
        perPage,
        signal,
      });
    }
    if (list.length > 0) {
      writeMangaSearchMemCache(key, list);
    }
    return list;
  } catch (err) {
    if (format === 'NOVEL' && !signal?.aborted) {
      const fallback = await fetchJikanLightNovelsFallback({
        search,
        status,
        sort,
        page,
        perPage,
        signal,
      });
      if (fallback.length > 0) {
        writeMangaSearchMemCache(key, fallback);
        return fallback;
      }
    }
    throw err;
  }
}

export async function resolveAniListMalId(id: number): Promise<number | null> {
  if (!Number.isFinite(id) || id <= 0 || id >= 40_000_000) return null;
  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        idMal
      }
    }
  `;
  try {
    const data = await queryAniList<{Media?: {idMal?: number | null}}>(
      query,
      {id},
      `mal_id_${id}`
    );
    const found = data?.Media?.idMal;
    return typeof found === 'number' && found > 0 ? found : null;
  } catch {
    return null;
  }
}

export interface FranchiseEntry {
  id: number;
  idMal?: number | null;
  format: MediaFormat | null;
  status: MediaStatus | null;
  relationType: string;
  title: AnimeTitle;
  coverImage: {
    large: string | null;
    extraLarge: string | null;
  };
  seasonYear: number | null;
  startDate: FuzzyDate | null;
  episodes: number | null;
  nextAiringEpisode?: {episode: number} | null;
  prequelIds: number[];
  sequelIds: number[];
}

const FRANCHISE_ALLOWED_REL = new Set([
  'PREQUEL',
  'SEQUEL',
  'SIDE_STORY',
  'SPIN_OFF',
  'PARENT',
  'SUMMARY',
  'ALTERNATIVE',
]);
const FRANCHISE_ALLOWED_FMT = new Set(['TV', 'TV_SHORT', 'MOVIE', 'OVA', 'ONA', 'SPECIAL']);
const franchiseMemCache = new Map<number, {ts: number; entries: FranchiseEntry[]}>();
const FRANCHISE_CACHE_TTL_MS = 1000 * 60 * 30;
const FRANCHISE_MAX_NODES = 70;
const FRANCHISE_MAX_HOPS = 6;
const FRANCHISE_BATCH_SIZE = 35;
const FRANCHISE_SESSION_PREFIX = 'ryuxy_franchise_v3_';

async function fetchAniListFranchiseWithRetry(
  body: Record<string, unknown>,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<{ok: boolean; data: unknown}> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (signal?.aborted) return {ok: false, data: null};
    try {
      const resp = await fetchAniListWithTimeout(
        resolveAniListEndpoint(),
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json', Accept: 'application/json'},
          body: JSON.stringify(body),
        },
        timeoutMs,
        signal
      );
      if (resp.ok) {
        const json = await resp.json().catch(() => null);
        return {ok: Boolean(json), data: json};
      }
      if ((resp.status === 429 || resp.status >= 500) && attempt === 0 && !signal?.aborted) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      return {ok: false, data: null};
    } catch {
      if (attempt === 0 && !signal?.aborted) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
      return {ok: false, data: null};
    }
  }
  return {ok: false, data: null};
}

function readFranchiseCache(animeId: number): FranchiseEntry[] | null {
  const mem = franchiseMemCache.get(animeId);
  if (mem && Date.now() - mem.ts < FRANCHISE_CACHE_TTL_MS) {
    return mem.entries;
  }
  try {
    const raw = sessionStorage.getItem(`${FRANCHISE_SESSION_PREFIX}${animeId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {ts: number; entries?: FranchiseEntry[]; ref?: string};
    let target = parsed;
    if (parsed && typeof parsed.ref === 'string') {
      const rootRaw = sessionStorage.getItem(parsed.ref);
      if (!rootRaw) return null;
      target = JSON.parse(rootRaw) as {ts: number; entries?: FranchiseEntry[]};
    }
    if (!target || Date.now() - target.ts > FRANCHISE_CACHE_TTL_MS || !Array.isArray(target.entries)) {
      return null;
    }
    for (const e of target.entries) {
      franchiseMemCache.set(e.id, {ts: target.ts, entries: target.entries});
    }
    return target.entries;
  } catch {
    return null;
  }
}

function writeFranchiseCache(entries: FranchiseEntry[]): void {
  if (entries.length === 0) return;
  const ts = Date.now();
  const payload = {ts, entries};
  const rootId = Math.min(...entries.map((e) => e.id));
  const canonKey = `${FRANCHISE_SESSION_PREFIX}root_${rootId}`;
  const pointerSerialized = JSON.stringify({ts, ref: canonKey});
  try {
    sessionStorage.setItem(canonKey, JSON.stringify(payload));
  } catch {
    // ignore sessionStorage quota
  }
  for (const e of entries) {
    franchiseMemCache.set(e.id, payload);
    try {
      sessionStorage.setItem(`${FRANCHISE_SESSION_PREFIX}${e.id}`, pointerSerialized);
    } catch {
      // ignore sessionStorage quota
    }
  }
}

function resolveNodeEpisodes(node: {
  episodes?: number | null;
  status?: MediaStatus | null;
  nextAiringEpisode?: {episode: number} | null;
}): number | null {
  if (typeof node.episodes === 'number' && node.episodes > 0) return node.episodes;
  if (node.status === 'RELEASING' && node.nextAiringEpisode?.episode && node.nextAiringEpisode.episode > 1) {
    return node.nextAiringEpisode.episode - 1;
  }
  return null;
}

export async function fetchFullFranchiseTree(
  rootAnime: AnimeMedia,
  signal?: AbortSignal
): Promise<FranchiseEntry[]> {
  if (!rootAnime?.id || rootAnime.type === 'MANGA' || rootAnime.type === 'CINEMA') {
    return [];
  }

  const cached = readFranchiseCache(rootAnime.id);
  if (cached && cached.length > 2) {
    return cached;
  }

  let hadIncompleteFetch = false;
  const nodes = new Map<number, FranchiseEntry>();
  const upsertNode = (
    id: number,
    patch: Partial<FranchiseEntry> & {prequelId?: number; sequelId?: number}
  ) => {
    const prev = nodes.get(id);
    const prequelIds = new Set(prev?.prequelIds ?? []);
    const sequelIds = new Set(prev?.sequelIds ?? []);
    if (patch.prequelId) prequelIds.add(patch.prequelId);
    if (patch.sequelId) sequelIds.add(patch.sequelId);
    for (const p of patch.prequelIds ?? []) prequelIds.add(p);
    for (const s of patch.sequelIds ?? []) sequelIds.add(s);

    nodes.set(id, {
      id,
      idMal: patch.idMal ?? prev?.idMal ?? null,
      format: patch.format ?? prev?.format ?? 'TV',
      status: patch.status ?? prev?.status ?? null,
      relationType:
        prev?.relationType === 'CURRENT'
          ? 'CURRENT'
          : patch.relationType ?? prev?.relationType ?? 'OTHER',
      title: patch.title ?? prev?.title ?? {romaji: null, english: null, native: null},
      coverImage: patch.coverImage ?? prev?.coverImage ?? {large: null, extraLarge: null},
      seasonYear: patch.seasonYear ?? prev?.seasonYear ?? null,
      startDate: patch.startDate ?? prev?.startDate ?? null,
      episodes: patch.episodes ?? prev?.episodes ?? null,
      nextAiringEpisode: patch.nextAiringEpisode ?? prev?.nextAiringEpisode ?? null,
      prequelIds: Array.from(prequelIds),
      sequelIds: Array.from(sequelIds),
    });
  };

  upsertNode(rootAnime.id, {
    idMal: rootAnime.idMal ?? null,
    format: rootAnime.format,
    status: rootAnime.status,
    relationType: 'CURRENT',
    title: rootAnime.title,
    coverImage: rootAnime.coverImage,
    seasonYear: rootAnime.seasonYear,
    startDate: rootAnime.startDate,
    episodes: resolveNodeEpisodes(rootAnime),
    nextAiringEpisode: rootAnime.nextAiringEpisode,
  });

  const expandedIds = new Set<number>();
  const frontier: number[] = [];

  const absorbEdges = (
    sourceId: number,
    edges: AnimeMedia['relations'] extends {edges: infer E} | undefined ? NonNullable<E> : never[]
  ) => {
    for (const e of edges) {
      if (!e?.node || !FRANCHISE_ALLOWED_REL.has(e.relationType)) continue;
      if (e.node.type !== 'ANIME') continue;
      if (e.node.format && !FRANCHISE_ALLOWED_FMT.has(e.node.format)) continue;

      const prequelId =
        e.relationType === 'SEQUEL'
          ? sourceId
          : undefined;
      const sequelId =
        e.relationType === 'PREQUEL'
          ? sourceId
          : undefined;

      if (e.relationType === 'PREQUEL') {
        upsertNode(sourceId, {prequelId: e.node.id});
      } else if (e.relationType === 'SEQUEL') {
        upsertNode(sourceId, {sequelId: e.node.id});
      }

      upsertNode(e.node.id, {
        format: e.node.format,
        status: e.node.status,
        relationType: e.relationType,
        title: e.node.title,
        coverImage: e.node.coverImage,
        seasonYear: e.node.seasonYear,
        startDate: e.node.startDate,
        episodes: resolveNodeEpisodes(e.node),
        nextAiringEpisode: e.node.nextAiringEpisode,
        prequelId,
        sequelId,
      });

      if (!expandedIds.has(e.node.id) && !frontier.includes(e.node.id) && nodes.size < FRANCHISE_MAX_NODES) {
        frontier.push(e.node.id);
      }
    }
  };

  if (rootAnime.relations?.edges?.length) {
    expandedIds.add(rootAnime.id);
    absorbEdges(rootAnime.id, rootAnime.relations.edges);
  } else if (rootAnime.id < 40_000_000) {
    frontier.push(rootAnime.id);
  } else if (!signal?.aborted) {
    // Synthetic Jikan/MAL fallback ID: resolve the real AniList node first so Watch Order populates
    const derivedMalId =
      rootAnime.idMal ||
      (rootAnime.id >= 40_000_000 && rootAnime.id < 45_000_000 ? rootAnime.id - 40_000_000 : null);
    const searchTitle = getPreferredTitle(rootAnime.title).trim();
    const resolveSelection = `
      id
      idMal
      type
      format
      status
      episodes
      seasonYear
      startDate { year month day }
      nextAiringEpisode { episode }
      title { romaji english native }
      coverImage { large extraLarge }
      relations {
        edges {
          relationType(version: 2)
          node {
            id
            type
            format
            status
            episodes
            seasonYear
            startDate { year month day }
            nextAiringEpisode { episode }
            title { romaji english native }
            coverImage { large extraLarge }
          }
        }
      }
    `;
    const resolveQuery = derivedMalId
      ? `query ($idMal: Int) { Media(idMal: $idMal, type: ANIME) { ${resolveSelection} } }`
      : searchTitle
      ? `query ($search: String) { Media(search: $search, type: ANIME, isAdult: false) { ${resolveSelection} } }`
      : '';

    if (resolveQuery) {
      const resResp = await fetchAniListFranchiseWithRetry(
        {
          query: resolveQuery,
          variables: derivedMalId ? {idMal: derivedMalId} : {search: searchTitle},
        },
        6500,
        signal
      );
      if (resResp.ok) {
        const resJson = resResp.data as {data?: {Media?: AnimeMedia | null}};
        const realNode = resJson?.data?.Media ?? null;
        if (realNode?.id && realNode.id < 40_000_000) {
          nodes.delete(rootAnime.id);
          upsertNode(realNode.id, {
            idMal: realNode.idMal ?? derivedMalId ?? null,
            format: realNode.format,
            status: realNode.status,
            relationType: 'CURRENT',
            title: realNode.title,
            coverImage: realNode.coverImage,
            seasonYear: realNode.seasonYear,
            startDate: realNode.startDate,
            episodes: resolveNodeEpisodes(realNode),
            nextAiringEpisode: realNode.nextAiringEpisode,
          });
          if (realNode.relations?.edges?.length) {
            expandedIds.add(realNode.id);
            absorbEdges(realNode.id, realNode.relations.edges);
          } else {
            frontier.push(realNode.id);
          }
        }
      } else if (!signal?.aborted) {
        hadIncompleteFetch = true;
      }
    }
  }

  const batchQuery = `
    query ($ids: [Int]) {
      Page(page: 1, perPage: 50) {
        media(id_in: $ids, type: ANIME, isAdult: false) {
          id
          idMal
          type
          format
          status
          episodes
          seasonYear
          startDate { year month day }
          nextAiringEpisode { episode }
          title { romaji english native }
          coverImage { large extraLarge }
          relations {
            edges {
              relationType(version: 2)
              node {
                id
                type
                format
                status
                episodes
                seasonYear
                startDate { year month day }
                nextAiringEpisode { episode }
                title { romaji english native }
                coverImage { large extraLarge }
              }
            }
          }
        }
      }
    }
  `;

  // Multi-hop BFS (up to 6 hops, capped at 70 nodes)
  for (let hop = 0; hop < FRANCHISE_MAX_HOPS && frontier.length > 0 && nodes.size < FRANCHISE_MAX_NODES; hop += 1) {
    if (signal?.aborted) break;
    const batchIds = frontier
      .splice(0, FRANCHISE_BATCH_SIZE)
      .filter((id) => !expandedIds.has(id) && id < 40_000_000);
    if (batchIds.length === 0) break;
    for (const id of batchIds) expandedIds.add(id);

    const resp = await fetchAniListFranchiseWithRetry(
      {query: batchQuery, variables: {ids: batchIds}},
      7000,
      signal
    );
    if (!resp.ok) {
      if (!signal?.aborted) hadIncompleteFetch = true;
      break;
    }
    const json = resp.data as {
      data?: {Page?: {media?: AnimeMedia[]}};
    };
    for (const m of json?.data?.Page?.media ?? []) {
      upsertNode(m.id, {
        idMal: m.idMal ?? null,
        format: m.format,
        status: m.status,
        title: m.title,
        coverImage: m.coverImage,
        seasonYear: m.seasonYear,
        startDate: m.startDate,
        episodes: resolveNodeEpisodes(m),
        nextAiringEpisode: m.nextAiringEpisode,
      });
      if (m.relations?.edges?.length) {
        absorbEdges(m.id, m.relations.edges);
      }
    }
  }

  // Fallback: Jikan MAL relations (supports missing idMal search + 3-hop Jikan walk)
  if ((nodes.size <= 1 || hadIncompleteFetch) && !signal?.aborted) {
    try {
      let fallbackMalId =
        rootAnime.idMal ||
        Array.from(nodes.values()).find((n) => n.relationType === 'CURRENT' && n.idMal)?.idMal ||
        (rootAnime.id >= 40_000_000 && rootAnime.id < 45_000_000 ? rootAnime.id - 40_000_000 : null);

      if (!fallbackMalId) {
        const searchTitle = getPreferredTitle(rootAnime.title).trim();
        if (searchTitle) {
          const searchJson = await jikanFetchJson<{
            data?: {mal_id?: number; title?: string; title_english?: string; year?: number | null}[];
          }>(`/anime?q=${encodeURIComponent(searchTitle)}&limit=3`, {
            signal,
            cacheKey: `rel_search_${searchTitle.toLowerCase()}`,
          });
          const candidates = searchJson?.data ?? [];
          const targetYear = rootAnime.seasonYear ?? rootAnime.startDate?.year ?? null;
          const best =
            (targetYear
              ? candidates.find((c) => c.year && Math.abs(c.year - targetYear) <= 1)
              : undefined) || candidates[0];
          if (best?.mal_id) {
            fallbackMalId = best.mal_id;
          }
        }
      }

      if (fallbackMalId && !signal?.aborted) {
        const existingMalIds = new Set<number>();
        const nodeIdByMal = new Map<number, number>();
        for (const n of nodes.values()) {
          if (n.idMal) {
            existingMalIds.add(n.idMal);
            nodeIdByMal.set(n.idMal, n.id);
          }
        }
        if (!nodeIdByMal.has(fallbackMalId)) {
          nodeIdByMal.set(fallbackMalId, rootAnime.id);
        }

        const jikanVisited = new Set<number>();
        const jikanFrontier: number[] = [fallbackMalId];
        const discoveredTargets = new Map<
          number,
          {malId: number; relType: string; parentMalId: number}
        >();

        for (let jHop = 0; jHop < 3 && jikanFrontier.length > 0 && discoveredTargets.size < 45; jHop += 1) {
          if (signal?.aborted) break;
          const levelBatch = jikanFrontier.splice(0, 6).filter((id) => !jikanVisited.has(id));
          if (levelBatch.length === 0) break;

          for (const sourceMalId of levelBatch) {
            if (signal?.aborted) break;
            jikanVisited.add(sourceMalId);
            const jJson = await jikanFetchJson<{
              data?: {
                relation?: string;
                entry?: {mal_id?: number; type?: string; name?: string}[];
              }[];
            }>(`/anime/${sourceMalId}/relations`, {
              signal,
              cacheKey: `relations_${sourceMalId}`,
            });
            if (!jJson) continue;

            for (const group of jJson.data ?? []) {
              const relUpper = (group.relation || '').toUpperCase().replace(/[^A-Z]+/g, '_');
              const mappedRel =
                relUpper === 'SIDE_STORY'
                  ? 'SIDE_STORY'
                  : relUpper === 'SPIN_OFF'
                  ? 'SPIN_OFF'
                  : relUpper === 'PREQUEL'
                  ? 'PREQUEL'
                  : relUpper === 'SEQUEL'
                  ? 'SEQUEL'
                  : relUpper.includes('PARENT')
                  ? 'PARENT'
                  : relUpper === 'SUMMARY'
                  ? 'SUMMARY'
                  : relUpper.includes('ALTERNATIVE')
                  ? 'ALTERNATIVE'
                  : null;
              if (!mappedRel) continue;
              for (const e of group.entry ?? []) {
                if (e.type !== 'anime' || !e.mal_id || e.mal_id === fallbackMalId) continue;
                if (!discoveredTargets.has(e.mal_id)) {
                  discoveredTargets.set(e.mal_id, {
                    malId: e.mal_id,
                    relType: mappedRel,
                    parentMalId: sourceMalId,
                  });
                }
                if (!jikanVisited.has(e.mal_id) && !jikanFrontier.includes(e.mal_id)) {
                  jikanFrontier.push(e.mal_id);
                }
              }
            }
          }
        }

        const missingMalIds = Array.from(discoveredTargets.keys()).filter(
          (mid) => !existingMalIds.has(mid)
        );
        if (missingMalIds.length > 0 && !signal?.aborted) {
          const malQuery = `
            query ($idMalIn: [Int]) {
              Page(page: 1, perPage: 35) {
                media(idMal_in: $idMalIn, type: ANIME, isAdult: false) {
                  id idMal type format status episodes seasonYear
                  startDate { year month day }
                  nextAiringEpisode { episode }
                  title { romaji english native }
                  coverImage { large extraLarge }
                }
              }
            }
          `;
          for (let offset = 0; offset < missingMalIds.length; offset += 35) {
            if (signal?.aborted) break;
            const chunk = missingMalIds.slice(offset, offset + 35);
            const mResp = await fetchAniListFranchiseWithRetry(
              {
                query: malQuery,
                variables: {idMalIn: chunk},
              },
              6500,
              signal
            );
            if (!mResp.ok) {
              if (!signal?.aborted) hadIncompleteFetch = true;
              continue;
            }
            const mJson = mResp.data as {data?: {Page?: {media?: AnimeMedia[]}}};
            for (const m of mJson?.data?.Page?.media ?? []) {
              const target = m.idMal ? discoveredTargets.get(m.idMal) : undefined;
              const parentId =
                (target && nodeIdByMal.get(target.parentMalId)) || rootAnime.id;
              if (m.idMal) nodeIdByMal.set(m.idMal, m.id);
              if (target?.relType === 'PREQUEL') {
                upsertNode(parentId, {prequelId: m.id});
              } else if (target?.relType === 'SEQUEL') {
                upsertNode(parentId, {sequelId: m.id});
              }
              upsertNode(m.id, {
                idMal: m.idMal ?? null,
                format: m.format,
                status: m.status,
                relationType: target?.relType ?? 'SIDE_STORY',
                title: m.title,
                coverImage: m.coverImage,
                seasonYear: m.seasonYear,
                startDate: m.startDate,
                episodes: resolveNodeEpisodes(m),
                nextAiringEpisode: m.nextAiringEpisode,
                prequelId: target?.relType === 'SEQUEL' ? parentId : undefined,
                sequelId: target?.relType === 'PREQUEL' ? parentId : undefined,
              });
            }
          }
        }
      }
    } catch {
      hadIncompleteFetch = true;
    }
  }

  const list = Array.from(nodes.values());
  if (list.length > 1 && !hadIncompleteFetch && !signal?.aborted) {
    writeFranchiseCache(list);
  }
  return list;
}

export async function fetchMediaDetail(
  id: number,
  typeHint?: MediaType,
  opts?: {signal?: AbortSignal; onUpdate?: (fresh: AnimeMedia) => void}
): Promise<AnimeMedia> {
  if (!Number.isFinite(id) || id <= 0) {
    throw new Error('Invalid media ID.');
  }
  if (typeHint === 'BOOK' || isBookMedia({id, type: typeHint})) {
    const cachedBook = getCachedBookMetaById(id);
    if (cachedBook) return bookToAnimeMedia(cachedBook);
    const offlineBook = await getOfflineBookById(id).catch(() => null);
    if (offlineBook) return bookToAnimeMedia(offlineBookToCatalogItem(offlineBook));
    throw new Error('Book metadata is only available offline or in the Books catalog.');
  }
  if (typeHint === 'CINEMA' || id >= TMDB_MOVIE_OFFSET) {
    return fetchCinemaDetail(id, undefined, opts);
  }
  // Jikan synthetic ID range (40_000_000 .. 44_999_999)
  if (id >= 40_000_000 && id < 45_000_000) {
    const malId = id - 40_000_000;
    const malQuery = `
      query ($idMal: Int) {
        Media(idMal: $idMal, type: ANIME) {
          ${MEDIA_CARD_FRAGMENT}
          trailer { id site thumbnail }
          streamingEpisodes { title thumbnail url site }
        }
      }
    `;
    try {
      const byMal = await queryAniList<{Media: AnimeMedia}>(
        malQuery,
        {idMal: malId},
        `detail_mal_v1_${malId}`,
        {signal: opts?.signal}
      );
      if (byMal?.Media) return byMal.Media;
    } catch {
      // Fall back to Jikan directly
    }
    const jRes = await jikanFetchJson<{data?: JikanRawSearchRow}>(`/anime/${malId}/full`, {
      signal: opts?.signal,
      cacheKey: `detail_jikan_${malId}`,
    });
    const mapped = jRes?.data ? normalizeJikanRow(jRes.data) : null;
    if (mapped) return mapped;
    throw new Error('Anime details unavailable right now.');
  }
  // Kitsu synthetic ID range (45_000_000 .. 49_999_999)
  if (id >= 45_000_000 && id < 50_000_000) {
    const kitsuId = id - 45_000_000;
    const resp = await fetch(`https://kitsu.io/api/edge/anime/${kitsuId}`, {
      headers: {Accept: 'application/vnd.api+json'},
      signal: buildTimedSignal(opts?.signal, 6000),
    });
    if (resp.ok) {
      const kJson = (await resp.json().catch(() => null)) as {
        data?: {
          id?: string;
          attributes?: {
            canonicalTitle?: string;
            titles?: {en?: string; en_jp?: string; ja_jp?: string};
            synopsis?: string | null;
            subtype?: string | null;
            episodeCount?: number | null;
            averageRating?: string | null;
            status?: string | null;
            startDate?: string | null;
            posterImage?: {large?: string; medium?: string; original?: string};
          };
        };
      } | null;
      const attr = kJson?.data?.attributes;
      if (attr) {
        const kTitle = (attr.titles?.en || attr.canonicalTitle || attr.titles?.en_jp || 'Anime').trim();
        const coverUrl =
          attr.posterImage?.large || attr.posterImage?.medium || attr.posterImage?.original || null;
        const year = attr.startDate ? Number(attr.startDate.slice(0, 4)) || null : null;
        const startDate = year ? {year, month: null, day: null} : null;
        const avg = attr.averageRating ? Math.round(Number(attr.averageRating)) : null;
        return {
          id,
          idMal: null,
          type: 'ANIME',
          title: {
            english: attr.titles?.en || attr.canonicalTitle || null,
            romaji: attr.titles?.en_jp || attr.canonicalTitle || kTitle,
            native: attr.titles?.ja_jp || null,
          },
          coverImage: {large: coverUrl, extraLarge: coverUrl, color: null},
          bannerImage: null,
          description: attr.synopsis || null,
          genres: [],
          averageScore: avg && Number.isFinite(avg) ? avg : null,
          popularity: null,
          format: mapExternalAnimeFormat(attr.subtype),
          episodes: attr.episodeCount ?? null,
          chapters: null,
          volumes: null,
          duration: null,
          status: normalizeExternalStatus(attr.status, startDate),
          startDate,
          endDate: null,
          season: null,
          seasonYear: year,
          nextAiringEpisode: null,
        };
      }
    }
    throw new Error('Anime details unavailable right now.');
  }

  const query = `
    query ($id: Int, $type: MediaType) {
      Media(id: $id, type: $type) {
        ${MEDIA_CARD_FRAGMENT}
        staff(sort: RELEVANCE, perPage: 4) {
          edges {
            role
            node {
              id
              name {
                full
              }
            }
          }
        }
        trailer {
          id
          site
          thumbnail
        }
        streamingEpisodes {
          title
          thumbnail
          url
          site
        }
      }
    }
  `;
  const variables: Record<string, unknown> = {id};
  if (typeHint === 'ANIME' || typeHint === 'MANGA') {
    variables.type = typeHint;
  }
  try {
    const data = await queryAniList<{Media: AnimeMedia}>(
      query,
      variables,
      `detail_v2_${variables.type || 'ANY'}_${id}`,
      {
        signal: opts?.signal,
        onUpdate: opts?.onUpdate ? (fresh) => opts.onUpdate?.(fresh.Media) : undefined,
      }
    );
    return data.Media;
  } catch (err) {
    // If a stale/mismatched typeHint caused a 404, retry once without $type
    if (
      variables.type &&
      err instanceof Error &&
      (err.name === 'AniListNotFoundError' || /404|not found/i.test(err.message))
    ) {
      const untyped = await queryAniList<{Media: AnimeMedia}>(
        query,
        {id},
        `detail_v2_ANY_${id}`,
        {
          signal: opts?.signal,
          onUpdate: opts?.onUpdate ? (fresh) => opts.onUpdate?.(fresh.Media) : undefined,
        }
      );
      return untyped.Media;
    }
    throw err;
  }
}

export async function fetchAnimeDetail(id: number): Promise<AnimeMedia> {
  return fetchMediaDetail(id);
}

export async function fetchAniListUserList(
  userName: string
): Promise<
  {
    anilistId: number;
    malId: number | null;
    title: string;
    coverImage: string;
    format: MediaFormat;
    mediaType: MediaType;
    countryOfOrigin?: CountryCode;
    totalEpisodes: number | null;
    status: 'watching' | 'watch_later' | 'completed' | 'dropped';
    episodesWatched: number;
    rating: number | null;
    genres: string[];
  }[]
> {
  const cleanUser = userName.trim();
  if (!cleanUser) return [];

  const query = `
    query ($userName: String, $type: MediaType) {
      MediaListCollection(userName: $userName, type: $type) {
        lists {
          status
          entries {
            status
            score(format: POINT_10)
            progress
            media {
              id
              idMal
              type
              countryOfOrigin
              format
              episodes
              chapters
              genres
              nextAiringEpisode { episode }
              title { english romaji native }
              coverImage { extraLarge large }
            }
          }
        }
      }
    }
  `;

  const statusMap: Record<string, 'watching' | 'watch_later' | 'completed' | 'dropped'> = {
    CURRENT: 'watching',
    REPEATING: 'watching',
    PLANNING: 'watch_later',
    COMPLETED: 'completed',
    PAUSED: 'watch_later',
    DROPPED: 'dropped',
  };

  const results: {
    anilistId: number;
    malId: number | null;
    title: string;
    coverImage: string;
    format: MediaFormat;
    mediaType: MediaType;
    countryOfOrigin?: CountryCode;
    totalEpisodes: number | null;
    status: 'watching' | 'watch_later' | 'completed' | 'dropped';
    episodesWatched: number;
    rating: number | null;
    genres: string[];
  }[] = [];

  for (const type of ['ANIME', 'MANGA'] as MediaType[]) {
    try {
      const resp = await fetchAniListWithTimeout(
        ANILIST_ENDPOINT,
        {
          method: 'POST',
          headers: {'Content-Type': 'application/json', Accept: 'application/json'},
          body: JSON.stringify({query, variables: {userName: cleanUser, type}}),
        },
        10000
      );
      if (!resp.ok) continue;
      const json = (await resp.json()) as {
        data?: {
          MediaListCollection?: {
            lists?: {
              entries?: {
                status?: string;
                score?: number;
                progress?: number;
                media?: AnimeMedia;
              }[];
            }[];
          };
        };
      };
      const lists = json.data?.MediaListCollection?.lists ?? [];
      for (const list of lists) {
        for (const entry of list.entries ?? []) {
          const m = entry.media;
          if (!m) continue;
          const total = resolveKnownEpisodeCount(m);
          results.push({
            anilistId: m.id,
            malId: m.idMal ?? null,
            title: getPreferredTitle(m.title),
            coverImage: m.coverImage?.extraLarge || m.coverImage?.large || '',
            format: m.format || (type === 'MANGA' ? 'MANGA' : 'TV'),
            mediaType: type,
            countryOfOrigin: m.countryOfOrigin || undefined,
            totalEpisodes: total,
            status: statusMap[entry.status || 'PLANNING'] || 'watch_later',
            episodesWatched: Math.max(0, Number(entry.progress) || 0),
            rating:
              entry.score && entry.score >= 1 && entry.score <= 10
                ? Math.round(entry.score)
                : null,
            genres: (m.genres ?? []).slice(0, 8),
          });
        }
      }
    } catch {
      // continue to next media type
    }
  }

  return results;
}

export function isMangaMedia(media?: {type?: MediaType; format?: MediaFormat | null} | null): boolean {
  if (!media) return false;
  if (media.type === 'MANGA') return true;
  return media.format === 'MANGA' || media.format === 'NOVEL' || media.format === 'ONE_SHOT';
}

export function getOriginLabel(country?: string | null, format?: MediaFormat | null): string {
  if (format === 'NOVEL') return 'Light Novel';
  if (format === 'ONE_SHOT') return 'One-Shot';
  if (country === 'KR') return 'Manhwa';
  if (country === 'CN' || country === 'TW') return 'Manhua';
  if (country === 'JP') return 'Manga';
  return 'Manga';
}

export function getPreferredTitle(title?: AnimeTitle | null): string {
  if (!title) return 'Untitled';
  return title.english || title.romaji || title.native || 'Untitled';
}

export function formatAniListDate(
  date?: FuzzyDate | null,
  season?: string | null,
  seasonYear?: number | null
): string {
  if (date?.year) {
    if (date.month && date.day) {
      const d = new Date(date.year, date.month - 1, date.day);
      return d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
    }
    if (date.month) {
      const d = new Date(date.year, date.month - 1, 1);
      return d.toLocaleDateString('en-US', {month: 'short', year: 'numeric'});
    }
    if (season) {
      return `${season.charAt(0) + season.slice(1).toLowerCase()} ${date.year}`;
    }
    return String(date.year);
  }
  if (season && seasonYear) {
    return `${season.charAt(0) + season.slice(1).toLowerCase()} ${seasonYear}`;
  }
  if (seasonYear) return String(seasonYear);
  return 'TBA';
}

export function stripHtml(raw?: string | null): string {
  if (!raw) return 'No synopsis available yet.';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatCountdown(airingAtUnix: number): string {
  const diffSec = airingAtUnix - Math.floor(Date.now() / 1000);
  if (diffSec <= 0) {
    const agoMin = Math.floor(Math.abs(diffSec) / 60);
    if (agoMin < 60) return `Aired ${agoMin}m ago`;
    const agoHrs = Math.floor(agoMin / 60);
    return `Aired ${agoHrs}h ago`;
  }
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export const ANILIST_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Mecha',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
];
