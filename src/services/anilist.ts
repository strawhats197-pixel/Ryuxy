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
} from '../types/anime';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const CACHE_TTL_MS = 1000 * 60 * 15; // 15 minutes

interface CacheEntry<T> {
  timestamp: number;
  data: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

function readCache<T>(key: string): T | null {
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (mem && Date.now() - mem.timestamp < CACHE_TTL_MS) {
    return mem.data;
  }
  try {
    const raw = localStorage.getItem(`ryuxy_al_${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!navigator.onLine || Date.now() - parsed.timestamp < CACHE_TTL_MS) {
      memoryCache.set(key, parsed);
      return parsed.data;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCache<T>(key: string, data: T): void {
  const entry: CacheEntry<T> = {timestamp: Date.now(), data};
  memoryCache.set(key, entry);
  try {
    localStorage.setItem(`ryuxy_al_${key}`, JSON.stringify(entry));
  } catch {
    // ignore quota errors
  }
}

async function queryAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  cacheKey: string
): Promise<T> {
  const cached = readCache<T>(cacheKey);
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
    try {
      const raw = localStorage.getItem(`ryuxy_al_${cacheKey}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry<T>;
        return parsed.data;
      }
    } catch {
      // ignore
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
`;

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

export async function fetchAiringToday(hoursAhead = 48): Promise<AiringScheduleItem[]> {
  const nowSec = Math.floor(Date.now() / 1000);
  const startSec = nowSec - 3600 * 3;
  const endSec = nowSec + 3600 * hoursAhead;
  const query = `
    query ($start: Int, $end: Int) {
      Page(page: 1, perPage: 24) {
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
    {start: startSec, end: endSec},
    `airing_${hoursAhead}_${bucket}`
  );
  return data.Page.airingSchedules.filter(
    (item) => item.media && item.media.format !== 'MUSIC'
  );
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
  current: {season: MediaSeason; year: number; label: string};
  next: {season: MediaSeason; year: number; label: string};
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
    current: {season: currentSeason, year, label: fmt(currentSeason, year)},
    next: {season: nextSeason, year: nextYear, label: fmt(nextSeason, nextYear)},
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
  if (format) variables.format = format;
  if (status) variables.status = status;

  const query = `
    query (
      $page: Int,
      $perPage: Int,
      $search: String,
      $countryOfOrigin: CountryCode,
      $genre: String,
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
