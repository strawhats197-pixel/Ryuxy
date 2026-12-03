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

  const response = await fetch(ANILIST_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({query, variables}),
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

export async function searchAnime(params: SearchAnimeParams): Promise<AnimeMedia[]> {
  const {search, genre, format, status, sort = 'POPULARITY_DESC', page = 1, perPage = 24} = params;
  const variables: Record<string, unknown> = {
    page,
    perPage,
    sort: [sort],
  };
  if (search?.trim()) variables.search = search.trim();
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

  const key = `search_anime_${JSON.stringify(variables)}`;
  const data = await queryAniList<{Page: {media: AnimeMedia[]}}>(query, variables, key);
  return data.Page.media;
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
      }
    }
  `;
  const variables: Record<string, unknown> = {id};
  if (typeHint) variables.type = typeHint;
  const data = await queryAniList<{Media: AnimeMedia}>(
    query,
    variables,
    `detail_${typeHint || 'ANY'}_${id}`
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
