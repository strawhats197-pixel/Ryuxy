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
import {TMDB_MOVIE_OFFSET, fetchCinemaDetail} from './tmdb';
import {idbCacheGet, idbCacheSet} from './idbCache';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const CACHE_TTL_MS = 1000 * 60 * 15; // 15 minutes
const MAX_MEMORY_CACHE_ENTRIES = 120;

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

async function readCache<T>(key: string): Promise<T | null> {
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (mem && (!navigator.onLine || Date.now() - mem.timestamp < CACHE_TTL_MS)) {
    return mem.data;
  }
  const stored = await idbCacheGet<T>('anilist', key, {
    ttlMs: CACHE_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (stored !== null) {
    setMemoryCache(key, {timestamp: Date.now(), data: stored});
    return stored;
  }
  return null;
}

function writeCache<T>(key: string, data: T): void {
  const entry: CacheEntry<T> = {timestamp: Date.now(), data};
  setMemoryCache(key, entry);
  void idbCacheSet('anilist', key, data, {
    maxBytes: 350_000,
    maxEntries: 220,
  });
}

async function queryAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  cacheKey: string
): Promise<T> {
  const cached = await readCache<T>(cacheKey);
  if (cached) return cached;

  try {
    const response = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({query, variables}),
      signal: AbortSignal.timeout(6500),
    });

    if (!response.ok) {
      const stale = await idbCacheGet<T>('anilist', cacheKey, {allowExpired: true});
      if (stale !== null) {
        return stale;
      }
      throw new Error(`AniList request failed (${response.status})`);
    }

    const json = (await response.json()) as {data?: T; errors?: {message: string}[]};
    if (json.errors?.length || !json.data) {
      throw new Error(json.errors?.[0]?.message || 'Invalid AniList response');
    }

    writeCache(cacheKey, json.data);
    return json.data;
  } catch (err) {
    const stale = await idbCacheGet<T>('anilist', cacheKey, {allowExpired: true});
    if (stale !== null) {
      return stale;
    }
    throw err;
  }
}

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
  const cleanIds = Array.from(new Set(mediaIds.filter((n) => n > 0))).slice(0, 40);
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

export function getCurrentAndNextSeason(): {
  current: {season: MediaSeason; year: number; label: string; key: string};
  next: {season: MediaSeason; year: number; label: string; key: string};
} {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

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
  perPage = 24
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
    `seasonal_${season}_${seasonYear}_${page}_${perPage}`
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
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

async function fetchJikanAndKitsuAnimeFallback(
  queryStr: string,
  existingItems: AnimeMedia[]
): Promise<AnimeMedia[]> {
  const clean = queryStr.trim();
  if (!clean) return [];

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
    fetch(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(clean)}&limit=20&sfw=true`, {
      signal: AbortSignal.timeout(5500),
    }).then((r) => (r.ok ? (r.json() as Promise<{data?: JikanSearchRow[]}>) : {data: []})),
    fetch(`https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(clean)}&page[limit]=20`, {
      headers: {Accept: 'application/vnd.api+json'},
      signal: AbortSignal.timeout(5500),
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
        signal: AbortSignal.timeout(5000),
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
    const statusLower = (row.status || '').toLowerCase();
    const mappedStatus: MediaStatus = statusLower.includes('currently')
      ? 'RELEASING'
      : statusLower.includes('not yet')
      ? 'NOT_YET_RELEASED'
      : 'FINISHED';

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
      startDate: row.year ? {year: row.year, month: null, day: null} : null,
      endDate: null,
      season: null,
      seasonYear: row.year ?? null,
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
    const mappedStatus: MediaStatus =
      attr?.status === 'current'
        ? 'RELEASING'
        : attr?.status === 'upcoming'
        ? 'NOT_YET_RELEASED'
        : 'FINISHED';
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
      startDate: year ? {year, month: null, day: null} : null,
      endDate: null,
      season: null,
      seasonYear: year,
      nextAiringEpisode: null,
    });
  }

  return extras;
}

export async function searchAnime(params: SearchAnimeParams): Promise<AnimeMedia[]> {
  const {search, genre, format, status, sort = 'POPULARITY_DESC', page = 1, perPage} = params;
  const trimmedSearch = search?.trim() || '';
  const hasSearch = Boolean(trimmedSearch);
  const effectivePerPage = perPage ?? (hasSearch ? 50 : 24);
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
    perPage: hasSearch ? Math.max(effectivePerPage, 50) : effectivePerPage,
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
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;

  const key = `search_anime_v2_${JSON.stringify(variables)}`;
  let primaryResults: AnimeMedia[] = [];
  let anilistFailed = false;
  try {
    const data = await queryAniList<{Page: {media: AnimeMedia[]}}>(query, variables, key);
    primaryResults = data.Page.media ?? [];
  } catch (err) {
    if (!hasSearch || page > 1) {
      throw err;
    }
    anilistFailed = true;
  }

  // Trigger Jikan + Kitsu typo & universal catalog fallback whenever text search yields < 5 results
  if (hasSearch && page === 1 && primaryResults.length < 5) {
    try {
      const fallbackExtras = await fetchJikanAndKitsuAnimeFallback(trimmedSearch, primaryResults);
      const merged = [...primaryResults, ...fallbackExtras];
      if (merged.length > 0) {
        return merged;
      }
    } catch {
      if (anilistFailed) {
        throw new Error('Search unavailable right now. Please try again.');
      }
    }
  }

  return primaryResults;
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

  const key = `search_manga_${JSON.stringify(variables)}`;
  const data = await queryAniList<{Page: {media: AnimeMedia[]}}>(query, variables, key);
  return data.Page.media;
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
const FRANCHISE_SESSION_PREFIX = 'ryuxy_franchise_v2_';

function readFranchiseCache(animeId: number): FranchiseEntry[] | null {
  const mem = franchiseMemCache.get(animeId);
  if (mem && Date.now() - mem.ts < FRANCHISE_CACHE_TTL_MS) {
    return mem.entries;
  }
  try {
    const raw = sessionStorage.getItem(`${FRANCHISE_SESSION_PREFIX}${animeId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {ts: number; entries: FranchiseEntry[]};
    if (!parsed || Date.now() - parsed.ts > FRANCHISE_CACHE_TTL_MS || !Array.isArray(parsed.entries)) {
      return null;
    }
    for (const e of parsed.entries) {
      franchiseMemCache.set(e.id, {ts: parsed.ts, entries: parsed.entries});
    }
    return parsed.entries;
  } catch {
    return null;
  }
}

function writeFranchiseCache(entries: FranchiseEntry[]): void {
  if (entries.length === 0) return;
  const payload = {ts: Date.now(), entries};
  const serialized = JSON.stringify(payload);
  for (const e of entries) {
    franchiseMemCache.set(e.id, payload);
    try {
      sessionStorage.setItem(`${FRANCHISE_SESSION_PREFIX}${e.id}`, serialized);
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
  if (cached && cached.length > 0) {
    return cached;
  }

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

      if (!expandedIds.has(e.node.id) && !frontier.includes(e.node.id) && nodes.size < 45) {
        frontier.push(e.node.id);
      }
    }
  };

  if (rootAnime.relations?.edges?.length) {
    expandedIds.add(rootAnime.id);
    absorbEdges(rootAnime.id, rootAnime.relations.edges);
  } else if (rootAnime.id < 40_000_000) {
    frontier.push(rootAnime.id);
  }

  const batchQuery = `
    query ($ids: [Int]) {
      Page(page: 1, perPage: 45) {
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

  // Multi-hop BFS (up to 3 hops, capped at 45 nodes)
  for (let hop = 0; hop < 3 && frontier.length > 0 && nodes.size < 45; hop += 1) {
    if (signal?.aborted) break;
    const batchIds = frontier.splice(0, 25).filter((id) => !expandedIds.has(id) && id < 40_000_000);
    if (batchIds.length === 0) break;
    for (const id of batchIds) expandedIds.add(id);

    try {
      const resp = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({query: batchQuery, variables: {ids: batchIds}}),
        signal: signal ?? AbortSignal.timeout(6500),
      });
      if (!resp.ok) break;
      const json = (await resp.json()) as {
        data?: {Page?: {media?: AnimeMedia[]}};
      };
      for (const m of json.data?.Page?.media ?? []) {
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
    } catch {
      break;
    }
  }

  // Fallback: Jikan MAL relations if AniList returned only the root node and we have idMal
  if (nodes.size <= 1 && rootAnime.idMal && !signal?.aborted) {
    try {
      const jResp = await fetch(`https://api.jikan.moe/v4/anime/${rootAnime.idMal}/relations`, {
        signal: signal ?? AbortSignal.timeout(5500),
      });
      if (jResp.ok) {
        const jJson = (await jResp.json()) as {
          data?: {
            relation?: string;
            entry?: {mal_id?: number; type?: string; name?: string}[];
          }[];
        };
        const malTargets: {malId: number; relType: string}[] = [];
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
            if (e.type === 'anime' && e.mal_id && malTargets.length < 24) {
              malTargets.push({malId: e.mal_id, relType: mappedRel});
            }
          }
        }
        if (malTargets.length > 0) {
          const malQuery = `
            query ($idMalIn: [Int]) {
              Page(page: 1, perPage: 25) {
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
          const mResp = await fetch(ANILIST_ENDPOINT, {
            method: 'POST',
            headers: {'Content-Type': 'application/json', Accept: 'application/json'},
            body: JSON.stringify({
              query: malQuery,
              variables: {idMalIn: malTargets.map((t) => t.malId)},
            }),
            signal: signal ?? AbortSignal.timeout(6000),
          });
          if (mResp.ok) {
            const mJson = (await mResp.json()) as {data?: {Page?: {media?: AnimeMedia[]}}};
            for (const m of mJson.data?.Page?.media ?? []) {
              const target = malTargets.find((t) => t.malId === m.idMal);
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
                prequelId: target?.relType === 'SEQUEL' ? rootAnime.id : undefined,
                sequelId: target?.relType === 'PREQUEL' ? rootAnime.id : undefined,
              });
            }
          }
        }
      }
    } catch {
      // ignore Jikan relations failure
    }
  }

  const list = Array.from(nodes.values());
  if (list.length > 1 && !signal?.aborted) {
    writeFranchiseCache(list);
  }
  return list;
}

export async function fetchMediaDetail(id: number, typeHint?: MediaType): Promise<AnimeMedia> {
  if (typeHint === 'CINEMA' || id >= TMDB_MOVIE_OFFSET) {
    return fetchCinemaDetail(id);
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
  if (typeHint) variables.type = typeHint;
  const data = await queryAniList<{Media: AnimeMedia}>(
    query,
    variables,
    `detail_v2_${typeHint || 'ANY'}_${id}`
  );
  return data.Media;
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
      const resp = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({query, variables: {userName: cleanUser, type}}),
      });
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
