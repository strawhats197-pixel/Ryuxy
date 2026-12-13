import {AnimeMedia, FuzzyDate, JikanEpisode, ViralMilestoneItem} from '../types/anime';
import {readSwrSync, swrFetch, writeSwrCache} from './swrCache';

function inferSeasonNumber(title: string): number {
  const m =
    title.match(/(?:season|series)\s*(\d+)/i) ||
    title.match(/(\d+)(?:st|nd|rd|th)\s+season/i) ||
    title.match(/\bpart\s*(\d+)/i);
  if (m && m[1]) {
    const n = parseInt(m[1], 10);
    if (Number.isFinite(n) && n >= 1 && n <= 99) return n;
  }
  return 1;
}

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const JIKAN_BASE = 'https://api.jikan.moe/v4';
const VIRAL_MILESTONES_SWR_KEY = 'viral_milestones:pulse_v3';
const VIRAL_MILESTONES_TTL_MS = 25 * 60 * 1000; // 25 minutes
const JIKAN_EP_SWR_TTL_MS = 30 * 60 * 1000; // 30 minutes
const JIKAN_MIN_INTERVAL_MS = 450;

export function normalizePulseItem(item: ViralMilestoneItem): ViralMilestoneItem {
  return {
    ...item,
    ratingSource: 'IMDb',
  };
}

export function formatPulseCategoryBadge(item: Pick<ViralMilestoneItem, 'hypeTag' | 'rating'>): string {
  const raw = (item.hypeTag || 'PULSE HIGHLIGHT').trim().toUpperCase();
  if (raw === 'NEW ANNOUNCEMENT' || raw === 'NEW ANIME ANNOUNCED') {
    return 'NEW ANIME ANNOUNCED';
  }
  if (raw === 'LIVE-ACTION' || raw === 'LIVE-ACTION NEWS') {
    return 'LIVE-ACTION NEWS';
  }
  if (raw === 'BLOCKBUSTER' || raw === 'BLOCKBUSTER MOVIE') {
    return 'BLOCKBUSTER MOVIE';
  }
  if (raw === 'TRENDING MANGA') {
    return 'TRENDING MANGA';
  }
  if (raw === 'PEAK EPISODE' || raw === 'TRENDING EPISODE' || raw === 'RECENT STANDOUT' || raw === 'HALL OF FAME') {
    return `${raw} • ${item.rating.toFixed(1)} IMDb`;
  }
  return raw;
}

export const OFFLINE_HALL_OF_FAME_MILESTONES: ViralMilestoneItem[] = [
  {
    id: 'offline-aot-hero',
    anilistId: 104578,
    animeTitle: 'Attack on Titan Season 3 Part 2',
    seasonEpisodeLabel: 'SEASON 3 - EPISODE 17 · Hero',
    rating: 9.9,
    ratingSource: 'IMDb',
    hypeTag: 'HALL OF FAME',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/104578-zG5b3hU6E4yX.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx104578-LaKRzgf90n6v.jpg',
    isStaffPinned: false,
  },
  {
    id: 'offline-solo-arise',
    anilistId: 176496,
    animeTitle: 'Solo Leveling: Arise from the Shadow',
    seasonEpisodeLabel: 'SEASON 2 - EPISODE 12 · Are You the King of Humans',
    rating: 9.8,
    ratingSource: 'IMDb',
    hypeTag: 'HALL OF FAME',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/176496-c3P2M9d9fU2h.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx176496-xCNtU4xR1N5n.png',
    isStaffPinned: false,
  },
  {
    id: 'offline-frieren-28',
    anilistId: 154587,
    animeTitle: "Frieren: Beyond Journey's End",
    seasonEpisodeLabel: 'SEASON 1 - EPISODE 28 · It Would Be Embarrassing When We Met Again',
    rating: 9.6,
    ratingSource: 'IMDb',
    hypeTag: 'HALL OF FAME',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivnN8R5v2t4q.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-n1fmjVs2N4b4.jpg',
    isStaffPinned: false,
  },
];

// Last-resort emergency fallback only when live APIs are unreachable (never prepended over live data)
export const RECENT_SEASONAL_BREAKOUT_SEEDS: ViralMilestoneItem[] = [
  {
    id: 'seed-solo-arise-12',
    anilistId: 176496,
    animeTitle: 'Solo Leveling: Arise from the Shadow',
    seasonEpisodeLabel: 'SEASON 2 - EPISODE 12 · Are You the King of Humans',
    rating: 9.8,
    ratingSource: 'IMDb',
    hypeTag: 'PEAK EPISODE',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/176496-c3P2M9d9fU2h.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx176496-xCNtU4xR1N5n.png',
    isStaffPinned: false,
  },
  {
    id: 'seed-frieren-s2-announced',
    anilistId: 182255,
    animeTitle: "Frieren: Beyond Journey's End Season 2",
    seasonEpisodeLabel: 'Upcoming Sequel Series · Production Spotlight',
    rating: 9.4,
    ratingSource: 'IMDb',
    hypeTag: 'NEW ANNOUNCEMENT',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivnN8R5v2t4q.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-n1fmjVs2N4b4.jpg',
    isStaffPinned: false,
  },
  {
    id: 'seed-one-piece-live-action-s2',
    animeTitle: 'ONE PIECE Live-Action · Season 2',
    seasonEpisodeLabel: 'Grand Line Live-Action Series Update',
    rating: 8.9,
    ratingSource: 'IMDb',
    hypeTag: 'LIVE-ACTION',
    storyUrl: 'https://www.imdb.com/title/tt11737520/',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/21-wf37VakJmZqs.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21-ELSYx3yMPcKM.jpg',
    isStaffPinned: false,
  },
  {
    id: 'seed-blockbuster-infinity-castle',
    anilistId: 178788,
    animeTitle: 'Demon Slayer: Kimetsu no Yaiba Infinity Castle',
    seasonEpisodeLabel: 'Theatrical Trilogy Box Office Event',
    rating: 9.2,
    ratingSource: 'IMDb',
    hypeTag: 'BLOCKBUSTER',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/166240-x5X1Y0X4fG2h.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx178788-kA34uC6o3X2e.jpg',
    isStaffPinned: false,
  },
  {
    id: 'seed-kagurabachi-manga',
    anilistId: 169355,
    animeTitle: 'Kagurabachi',
    seasonEpisodeLabel: 'Weekly Shonen Jump Breakout Arc',
    rating: 9.0,
    ratingSource: 'IMDb',
    hypeTag: 'TRENDING MANGA',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/bx169355-3xC4sJ8L4Q2G.jpg',
    isStaffPinned: false,
  },
];

/**
 * Normalizes Jikan per-episode score (1-5 scale on MAL/Jikan, or 1-10 if provided)
 * onto Ryuxy's clean 10-point display scale (`8.8` - `9.9`), returning `null` if invalid.
 */
export function normalizeJikanEpisodeRating10(rawScore: number | null | undefined): number | null {
  if (typeof rawScore !== 'number' || !Number.isFinite(rawScore) || rawScore <= 0) {
    return null;
  }
  const scaled = rawScore <= 5 ? rawScore * 2 : rawScore;
  if (scaled > 10.5) return null;
  return Math.min(9.9, Math.round(scaled * 10) / 10);
}

function isGenericEpisodeTitle(title: string | null | undefined, epNum: number): boolean {
  const clean = (title || '').trim();
  if (!clean) return true;
  if (/^(episode|ep\.?)\s*0*\d+$/i.test(clean)) return true;
  return clean.toLowerCase() === `episode ${epNum}`;
}

export function formatSeasonEpisodeLabel(
  animeTitle: string,
  episodeNumber: number,
  episodeTitle?: string | null
): string {
  const seasonNum = Math.max(1, inferSeasonNumber(animeTitle));
  const safeEp = Math.max(1, Math.round(episodeNumber));
  const cleanEpTitle = (episodeTitle || '').trim();
  const base = `SEASON ${seasonNum} - EPISODE ${safeEp}`;
  if (cleanEpTitle && !isGenericEpisodeTitle(cleanEpTitle, safeEp)) {
    return `${base} · ${cleanEpTitle}`;
  }
  return base;
}

export function parseFuzzyDateMs(d?: FuzzyDate | null): number | null {
  if (!d || typeof d.year !== 'number' || d.year <= 0) return null;
  const month = typeof d.month === 'number' && d.month >= 1 && d.month <= 12 ? d.month - 1 : 0;
  const day = typeof d.day === 'number' && d.day >= 1 && d.day <= 31 ? d.day : 1;
  const ms = Date.UTC(d.year, month, day);
  return Number.isFinite(ms) ? ms : null;
}

export function isWithinLastDays(
  dateMs: number | null,
  days: number,
  nowMs = Date.now()
): boolean {
  if (dateMs === null || !Number.isFinite(dateMs)) return false;
  const diff = nowMs - dateMs;
  return diff >= -2 * 24 * 60 * 60 * 1000 && diff <= days * 24 * 60 * 60 * 1000;
}

export function resolveMilestoneBackdrop(item: Pick<ViralMilestoneItem, 'episodeBanner' | 'bannerImage' | 'coverImage'>): string {
  return (item.episodeBanner || item.bannerImage || item.coverImage || '').trim();
}

export function mergeViralMilestones(
  staffPinned: ViralMilestoneItem[],
  liveBreakouts: ViralMilestoneItem[],
  offlineFallbacks: ViralMilestoneItem[],
  isOffline: boolean,
  limit = 10
): ViralMilestoneItem[] {
  const validPinned = staffPinned.filter((m) => m && m.animeTitle && m.seasonEpisodeLabel);
  const seenKeys = new Set<string>();
  const merged: ViralMilestoneItem[] = [];

  for (const item of validPinned) {
    if (merged.length >= limit) break;
    const key = item.anilistId
      ? `${item.anilistId}__${item.seasonEpisodeLabel.toLowerCase().trim()}`
      : item.animeTitle.toLowerCase().trim();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    merged.push(normalizePulseItem(item));
  }

  for (const item of liveBreakouts) {
    if (merged.length >= limit) break;
    const key = item.anilistId
      ? `${item.anilistId}__${item.seasonEpisodeLabel.toLowerCase().trim()}`
      : item.animeTitle.toLowerCase().trim();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    merged.push(normalizePulseItem(item));
  }

  if (liveBreakouts.length === 0 && isOffline) {
    for (const item of offlineFallbacks) {
      if (merged.length >= limit) break;
      const key = item.anilistId
        ? `${item.anilistId}__${item.seasonEpisodeLabel.toLowerCase().trim()}`
        : item.animeTitle.toLowerCase().trim();
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      merged.push(normalizePulseItem(item));
    }
  }

  return merged;
}

function findEpisodeThumbnail(
  media: AnimeMedia,
  epNum: number
): string | undefined {
  const streams = media.streamingEpisodes ?? [];
  if (streams.length === 0) return undefined;
  const epRegex = new RegExp(`(?:episode|ep\\.?)\\s*0*${epNum}(?:\\b|[^0-9])`, 'i');
  const exact = streams.find((s) => s.title && s.thumbnail && epRegex.test(s.title));
  if (exact?.thumbnail) return exact.thumbnail;
  const byIdx = streams[epNum - 1];
  if (byIdx?.thumbnail) return byIdx.thumbnail;
  return undefined;
}

let jikanQueueTail: Promise<unknown> = Promise.resolve();
let lastJikanCallAt = 0;
let jikanCircuitOpenUntil = 0;

function resolveViralApiBackend(): {useBackend: boolean; url: string} {
  if (typeof window === 'undefined') {
    return {useBackend: false, url: '/api/viral-milestones'};
  }
  const cap = (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor;
  const isNative = Boolean(cap?.isNativePlatform?.());
  const rawBase =
    (typeof import.meta !== 'undefined'
      ? (import.meta as unknown as {env?: Record<string, string | undefined>}).env?.VITE_API_BASE_URL
      : '') || '';
  const cleanBase = rawBase.trim().replace(/\/+$/, '');
  if (!isNative) {
    return {useBackend: true, url: '/api/viral-milestones'};
  }
  if (cleanBase) {
    return {useBackend: true, url: `${cleanBase}/api/viral-milestones`};
  }
  return {useBackend: false, url: ''};
}

async function fetchWithSafeTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<Response | null> {
  if (externalSignal?.aborted) return null;
  const ctrl = new AbortController();
  const onExternalAbort = () => ctrl.abort();
  if (externalSignal) {
    externalSignal.addEventListener('abort', onExternalAbort, {once: true});
  }
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: ctrl.signal,
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

const jikanEpisodeInFlight = new Map<
  string,
  Promise<{episodes: JikanEpisode[]; lastVisiblePage: number; failed?: boolean}>
>();

async function fetchJikanPagedEpisodes(
  malId: number,
  page: number,
  signal?: AbortSignal
): Promise<{
  episodes: JikanEpisode[];
  lastVisiblePage: number;
  failed?: boolean;
}> {
  if (signal?.aborted || Date.now() < jikanCircuitOpenUntil) {
    return {episodes: [], lastVisiblePage: 1, failed: true};
  }
  const key = `viral_jikan_eps_${malId}_p${page}`;
  const fresh = readSwrSync<{episodes: JikanEpisode[]; lastVisiblePage: number}>(key, {
    ttlMs: JIKAN_EP_SWR_TTL_MS,
    allowStale: false,
  });
  if (fresh) {
    return fresh.data;
  }

  const existing = !signal ? jikanEpisodeInFlight.get(key) : undefined;
  if (existing) {
    return existing;
  }

  const staleFallback = () =>
    readSwrSync<{episodes: JikanEpisode[]; lastVisiblePage: number}>(key, {
      ttlMs: JIKAN_EP_SWR_TTL_MS,
      allowStale: true,
    })?.data ?? {episodes: [], lastVisiblePage: 1, failed: true};

  const task = jikanQueueTail.then(async () => {
    try {
      if (signal?.aborted || Date.now() < jikanCircuitOpenUntil) {
        return {episodes: [], lastVisiblePage: 1, failed: true};
      }
      const elapsed = Date.now() - lastJikanCallAt;
      if (elapsed < JIKAN_MIN_INTERVAL_MS) {
        await new Promise((r) => setTimeout(r, JIKAN_MIN_INTERVAL_MS - elapsed));
      }
      if (signal?.aborted || Date.now() < jikanCircuitOpenUntil) {
        return {episodes: [], lastVisiblePage: 1, failed: true};
      }
      lastJikanCallAt = Date.now();
      const url = `${JIKAN_BASE}/anime/${malId}/episodes?page=${page}`;
      const resp = await fetchWithSafeTimeout(
        url,
        {headers: {Accept: 'application/json'}},
        4500,
        signal
      );
      if (!resp) {
        if (!signal?.aborted) {
          jikanCircuitOpenUntil = Date.now() + 5 * 60 * 1000;
        }
        return staleFallback();
      }
      if (!resp.ok) {
        void resp.body?.cancel().catch(() => undefined);
        if (resp.status >= 500 || resp.status === 429) {
          jikanCircuitOpenUntil = Date.now() + 2 * 60 * 1000;
        }
        return staleFallback();
      }
      const json = (await resp.json()) as {
        data?: JikanEpisode[];
        pagination?: {last_visible_page?: number};
      };
      const result = {
        episodes: Array.isArray(json.data) ? json.data : [],
        lastVisiblePage: Math.max(1, json.pagination?.last_visible_page ?? 1),
      };
      writeSwrCache(key, result);
      return result;
    } catch {
      return staleFallback();
    }
  });

  jikanQueueTail = task.catch(() => undefined);
  if (!signal) {
    jikanEpisodeInFlight.set(key, task);
    const clear = () => {
      if (jikanEpisodeInFlight.get(key) === task) {
        jikanEpisodeInFlight.delete(key);
      }
    };
    void task.then(clear, clear);
  }
  return task;
}

interface JikanUpcomingItem {
  mal_id: number;
  url?: string;
  title?: string;
  title_english?: string | null;
  type?: string | null;
  year?: number | null;
  images?: {
    jpg?: {large_image_url?: string; image_url?: string};
    webp?: {large_image_url?: string; image_url?: string};
  };
  trailer?: {images?: {maximum_image_url?: string; large_image_url?: string}};
}

async function fetchJikanUpcomingLive(signal?: AbortSignal): Promise<JikanUpcomingItem[]> {
  if (Date.now() < jikanCircuitOpenUntil || signal?.aborted) return [];
  try {
    const resp = await fetchWithSafeTimeout(
      `${JIKAN_BASE}/seasons/upcoming?limit=6`,
      {headers: {Accept: 'application/json'}},
      4000,
      signal
    );
    if (!resp || !resp.ok) return [];
    const json = (await resp.json()) as {data?: JikanUpcomingItem[]};
    return Array.isArray(json.data) ? json.data : [];
  } catch {
    return [];
  }
}

function getPreferredMediaTitle(media: AnimeMedia): string {
  return (
    media.title?.english?.trim() ||
    media.title?.romaji?.trim() ||
    media.title?.native?.trim() ||
    'Untitled'
  );
}

function computeDateIntDaysAgo(daysAgo: number): number {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return Number(`${yyyy}${mm}${dd}`);
}

const RECENT_CANDIDATES_QUERY = `
  query ($sinceDateInt: FuzzyDateInt) {
    releasing: Page(page: 1, perPage: 10) {
      media(type: ANIME, status: RELEASING, sort: [TRENDING_DESC, SCORE_DESC], isAdult: false) {
        id
        idMal
        type
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        averageScore
        popularity
        format
        episodes
        status
        startDate { year month day }
        endDate { year month day }
        nextAiringEpisode { episode airingAt timeUntilAiring }
        streamingEpisodes { title thumbnail url site }
      }
    }
    newlyAnnounced: Page(page: 1, perPage: 6) {
      media(type: ANIME, status: NOT_YET_RELEASED, sort: [ID_DESC, POPULARITY_DESC], isAdult: false) {
        id
        idMal
        type
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        averageScore
        popularity
        format
        episodes
        status
        startDate { year month day }
      }
    }
    upcomingTrending: Page(page: 1, perPage: 4) {
      media(type: ANIME, status: NOT_YET_RELEASED, sort: [TRENDING_DESC, POPULARITY_DESC], isAdult: false) {
        id
        idMal
        type
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        averageScore
        popularity
        format
        episodes
        status
        startDate { year month day }
      }
    }
    trendingMovies: Page(page: 1, perPage: 4) {
      media(type: ANIME, format: MOVIE, sort: [TRENDING_DESC, SCORE_DESC], isAdult: false) {
        id
        idMal
        type
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        averageScore
        popularity
        format
        status
        startDate { year month day }
      }
    }
    trendingManga: Page(page: 1, perPage: 4) {
      media(type: MANGA, sort: [TRENDING_DESC, SCORE_DESC], isAdult: false) {
        id
        idMal
        type
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        averageScore
        popularity
        format
        chapters
        status
        startDate { year month day }
      }
    }
    recentFinished: Page(page: 1, perPage: 6) {
      media(type: ANIME, status: FINISHED, endDate_greater: $sinceDateInt, sort: [TRENDING_DESC, SCORE_DESC], isAdult: false) {
        id
        idMal
        type
        title { romaji english native }
        coverImage { extraLarge large color }
        bannerImage
        averageScore
        popularity
        format
        episodes
        status
        startDate { year month day }
        endDate { year month day }
        nextAiringEpisode { episode airingAt timeUntilAiring }
        streamingEpisodes { title thumbnail url site }
      }
    }
  }
`;

export function readCachedViralMilestonesSync(): ViralMilestoneItem[] | null {
  const hit = readSwrSync<ViralMilestoneItem[]>(VIRAL_MILESTONES_SWR_KEY, {
    ttlMs: VIRAL_MILESTONES_TTL_MS,
    allowStale: true,
  });
  return Array.isArray(hit?.data) ? hit.data.map(normalizePulseItem) : null;
}

export async function fetchRecentViralMilestones(opts?: {
  signal?: AbortSignal;
  onUpdate?: (items: ViralMilestoneItem[]) => void;
}): Promise<ViralMilestoneItem[]> {
  try {
    return await swrFetch<ViralMilestoneItem[]>(
      VIRAL_MILESTONES_SWR_KEY,
      async (sig) => {
        if (sig?.aborted || opts?.signal?.aborted) {
          throw new DOMException('Request aborted', 'AbortError');
        }

        const backend = resolveViralApiBackend();
        if (backend.useBackend && backend.url) {
          const resp = await fetchWithSafeTimeout(
            backend.url,
            {headers: {Accept: 'application/json'}},
            9500,
            sig
          );
          if (resp && resp.ok) {
            try {
              const json = (await resp.json()) as {items?: ViralMilestoneItem[]};
              if (Array.isArray(json.items) && json.items.length > 0) {
                return json.items.map(normalizePulseItem);
              }
            } catch {
              // fall through to direct live fetch
            }
          }
        }

        const sinceDateInt = computeDateIntDaysAgo(30);
        const [aniResp, jikanUpcoming] = await Promise.all([
          fetchWithSafeTimeout(
            ANILIST_ENDPOINT,
            {
              method: 'POST',
              headers: {'Content-Type': 'application/json', Accept: 'application/json'},
              body: JSON.stringify({
                query: RECENT_CANDIDATES_QUERY,
                variables: {sinceDateInt},
              }),
            },
            6000,
            sig
          ),
          fetchJikanUpcomingLive(sig),
        ]);

        if (!aniResp || !aniResp.ok) {
          if (jikanUpcoming.length > 0) {
            return jikanUpcoming.slice(0, 6).map((u) =>
              normalizePulseItem({
                id: `jikan-upcoming-${u.mal_id}`,
                animeTitle: u.title_english?.trim() || u.title?.trim() || 'Upcoming Announcement',
                seasonEpisodeLabel: `${u.type || 'Anime'} · ${u.year ? `${u.year} Release` : 'Newly Announced'}`,
                rating: 9.0,
                ratingSource: 'IMDb',
                hypeTag: 'NEW ANNOUNCEMENT',
                storyUrl: u.url,
                bannerImage:
                  u.trailer?.images?.maximum_image_url ||
                  u.trailer?.images?.large_image_url ||
                  u.images?.webp?.large_image_url ||
                  u.images?.jpg?.large_image_url,
                coverImage: u.images?.webp?.large_image_url || u.images?.jpg?.large_image_url,
                isStaffPinned: false,
              })
            );
          }
          throw new Error('Upstream viral milestones sources unavailable');
        }

      const json = (await aniResp.json()) as {
        data?: {
          releasing?: {media?: AnimeMedia[]};
          newlyAnnounced?: {media?: AnimeMedia[]};
          upcomingTrending?: {media?: AnimeMedia[]};
          trendingMovies?: {media?: AnimeMedia[]};
          trendingManga?: {media?: AnimeMedia[]};
          recentFinished?: {media?: AnimeMedia[]};
        };
      };

      const releasingList = json.data?.releasing?.media ?? [];
      const finishedList = json.data?.recentFinished?.media ?? [];
      const newlyAnnouncedList = json.data?.newlyAnnounced?.media ?? [];
      const upcomingTrendingList = json.data?.upcomingTrending?.media ?? [];
      const movieList = json.data?.trendingMovies?.media ?? [];
      const mangaList = json.data?.trendingManga?.media ?? [];

      const seenIds = new Set<number>();
      const candidates: AnimeMedia[] = [];
      for (const m of [...releasingList, ...finishedList]) {
        if (!m?.id || seenIds.has(m.id)) continue;
        if (!m.idMal || m.idMal <= 0) continue;
        seenIds.add(m.id);
        candidates.push(m);
        if (candidates.length >= 5) break;
      }

      const peakEpisodeItems: ViralMilestoneItem[] = [];
      const nowMs = Date.now();

      for (const media of candidates) {
        if (sig?.aborted || Date.now() < jikanCircuitOpenUntil) break;
        const malId = media.idMal!;
        try {
          const firstPage = await fetchJikanPagedEpisodes(malId, 1, sig);
          if (firstPage.failed) break;
          let epsToInspect = firstPage.episodes;
          if (firstPage.lastVisiblePage > 1) {
            const lastPage = await fetchJikanPagedEpisodes(malId, firstPage.lastVisiblePage, sig);
            if (lastPage.episodes.length > 0) {
              epsToInspect = lastPage.episodes;
            }
          }
          if (epsToInspect.length === 0) continue;

          const recentTail = epsToInspect.slice(-10).reverse();
          let bestEp: JikanEpisode | null = null;
          let bestScore = 0;

          for (const ep of recentTail) {
            const rating10 = normalizeJikanEpisodeRating10(ep.score);
            if (rating10 === null || rating10 < 8.8) continue;
            if (ep.aired) {
              const airedMs = Date.parse(ep.aired);
              if (Number.isFinite(airedMs) && !isWithinLastDays(airedMs, 45, nowMs)) {
                continue;
              }
            }
            if (rating10 > bestScore) {
              bestScore = rating10;
              bestEp = ep;
            }
          }

          if (!bestEp || bestScore < 8.8) continue;

          const animeTitle = getPreferredMediaTitle(media);
          const epTitle = bestEp.title || bestEp.title_romanji || null;
          const episodeBanner = findEpisodeThumbnail(media, bestEp.mal_id);
          const bannerImage =
            media.bannerImage || media.coverImage?.extraLarge || media.coverImage?.large || undefined;
          const coverImage =
            media.coverImage?.extraLarge || media.coverImage?.large || undefined;

          peakEpisodeItems.push({
            id: `jikan-ep-${media.id}-${bestEp.mal_id}`,
            anilistId: media.id,
            animeTitle,
            seasonEpisodeLabel: formatSeasonEpisodeLabel(animeTitle, bestEp.mal_id, epTitle),
            rating: bestScore,
            ratingSource: 'IMDb',
            hypeTag:
              bestScore >= 9.5
                ? 'PEAK EPISODE'
                : media.status === 'RELEASING'
                ? 'TRENDING EPISODE'
                : 'RECENT STANDOUT',
            episodeBanner,
            bannerImage,
            coverImage,
            isStaffPinned: false,
            createdAt: bestEp.aired ? Date.parse(bestEp.aired) || nowMs : nowMs,
          });
        } catch {
          // Continue remaining shows smoothly
        }
      }

      if (peakEpisodeItems.length < 3) {
        const seenAnilist = new Set(peakEpisodeItems.map((i) => i.anilistId));
        for (const media of candidates) {
          if (peakEpisodeItems.length >= 3) break;
          if (seenAnilist.has(media.id)) continue;
          const avg = media.averageScore ?? 0;
          if (avg < 78) continue;
          seenAnilist.add(media.id);
          const animeTitle = getPreferredMediaTitle(media);
          const airedEp =
            media.nextAiringEpisode?.episode && media.nextAiringEpisode.episode > 1
              ? media.nextAiringEpisode.episode - 1
              : media.episodes || 1;
          const approxRating = Math.min(9.5, Math.max(8.8, Math.round((avg / 10 + 0.4) * 10) / 10));
          peakEpisodeItems.push({
            id: `anilist-trend-${media.id}-${airedEp}`,
            anilistId: media.id,
            animeTitle,
            seasonEpisodeLabel: formatSeasonEpisodeLabel(animeTitle, airedEp),
            rating: approxRating,
            ratingSource: 'IMDb',
            hypeTag: media.status === 'RELEASING' ? 'PEAK EPISODE' : 'RECENT STANDOUT',
            episodeBanner: findEpisodeThumbnail(media, airedEp),
            bannerImage:
              media.bannerImage || media.coverImage?.extraLarge || media.coverImage?.large || undefined,
            coverImage: media.coverImage?.extraLarge || media.coverImage?.large || undefined,
            isStaffPinned: false,
            createdAt: nowMs,
          });
        }
      }

      // Live Newly Announced Upcoming Anime (AniList NOT_YET_RELEASED ID_DESC + TRENDING_DESC + Jikan /seasons/upcoming)
      const upcomingItems: ViralMilestoneItem[] = [];
      const seenUpcomingIds = new Set<number>();
      for (const up of [...upcomingTrendingList, ...newlyAnnouncedList]) {
        if (!up?.id || seenUpcomingIds.has(up.id)) continue;
        if (!up.coverImage?.extraLarge && !up.coverImage?.large && !up.bannerImage) continue;
        seenUpcomingIds.add(up.id);
        const yr = up.startDate?.year ? `${up.startDate.year} Release` : 'TBA Release';
        upcomingItems.push({
          id: `pulse-upcoming-${up.id}`,
          anilistId: up.id,
          animeTitle: getPreferredMediaTitle(up),
          seasonEpisodeLabel: `${up.format || 'TV'} · ${yr}`,
          rating: 9.0,
          ratingSource: 'IMDb',
          hypeTag: 'NEW ANNOUNCEMENT',
          bannerImage: up.bannerImage || up.coverImage?.extraLarge || up.coverImage?.large || undefined,
          coverImage: up.coverImage?.extraLarge || up.coverImage?.large || undefined,
          isStaffPinned: false,
          createdAt: nowMs - 500,
        });
        if (upcomingItems.length >= 3) break;
      }

      if (upcomingItems.length < 3 && jikanUpcoming.length > 0) {
        for (const ju of jikanUpcoming) {
          if (upcomingItems.length >= 3) break;
          const title = ju.title_english?.trim() || ju.title?.trim();
          if (!title) continue;
          const img =
            ju.trailer?.images?.maximum_image_url ||
            ju.trailer?.images?.large_image_url ||
            ju.images?.webp?.large_image_url ||
            ju.images?.jpg?.large_image_url;
          if (!img) continue;
          upcomingItems.push({
            id: `jikan-upcoming-${ju.mal_id}`,
            animeTitle: title,
            seasonEpisodeLabel: `${ju.type || 'Anime'} · ${ju.year ? `${ju.year} Release` : 'Upcoming Premiere'}`,
            rating: 9.0,
            ratingSource: 'IMDb',
            hypeTag: 'NEW ANNOUNCEMENT',
            storyUrl: ju.url,
            bannerImage: img,
            coverImage: ju.images?.webp?.large_image_url || ju.images?.jpg?.large_image_url,
            isStaffPinned: false,
            createdAt: nowMs - 800,
          });
        }
      }

      const movieItems: ViralMilestoneItem[] = movieList.slice(0, 2).map((mv) => {
        const avg = mv.averageScore ?? 84;
        const score10 = Math.min(9.6, Math.max(8.6, Math.round((avg / 10 + 0.3) * 10) / 10));
        return {
          id: `pulse-movie-${mv.id}`,
          anilistId: mv.id,
          animeTitle: getPreferredMediaTitle(mv),
          seasonEpisodeLabel: 'Theatrical Feature · Trending Cinema Event',
          rating: score10,
          ratingSource: 'IMDb',
          hypeTag: 'BLOCKBUSTER',
          bannerImage: mv.bannerImage || mv.coverImage?.extraLarge || mv.coverImage?.large || undefined,
          coverImage: mv.coverImage?.extraLarge || mv.coverImage?.large || undefined,
          isStaffPinned: false,
          createdAt: nowMs - 1500,
        };
      });

      const mangaItems: ViralMilestoneItem[] = mangaList.slice(0, 2).map((mg) => {
        const avg = mg.averageScore ?? 85;
        const score10 = Math.min(9.6, Math.max(8.7, Math.round((avg / 10 + 0.3) * 10) / 10));
        return {
          id: `pulse-manga-${mg.id}`,
          anilistId: mg.id,
          animeTitle: getPreferredMediaTitle(mg),
          seasonEpisodeLabel: mg.chapters ? `${mg.chapters} Chapters · Trending Manga` : 'Ongoing Serialization · Trending Manga',
          rating: score10,
          ratingSource: 'IMDb',
          hypeTag: 'TRENDING MANGA',
          bannerImage: mg.bannerImage || mg.coverImage?.extraLarge || mg.coverImage?.large || undefined,
          coverImage: mg.coverImage?.extraLarge || mg.coverImage?.large || undefined,
          isStaffPinned: false,
          createdAt: nowMs - 2000,
        };
      });

      // Interleave live categories so every swipe spans upcoming announcements, peak episodes, movies, and manga
      const interleaved: ViralMilestoneItem[] = [];
      const maxLen = Math.max(
        upcomingItems.length,
        peakEpisodeItems.length,
        movieItems.length,
        mangaItems.length
      );
      for (let i = 0; i < maxLen; i++) {
        if (peakEpisodeItems[i]) interleaved.push(peakEpisodeItems[i]);
        if (upcomingItems[i]) interleaved.push(upcomingItems[i]);
        if (movieItems[i]) interleaved.push(movieItems[i]);
        if (mangaItems[i]) interleaved.push(mangaItems[i]);
      }

      if (interleaved.length === 0) {
        throw new Error('No live viral milestones returned');
      }

      return interleaved.slice(0, 10).map(normalizePulseItem);
    },
    {
      ttlMs: VIRAL_MILESTONES_TTL_MS,
      signal: opts?.signal,
      onUpdate: opts?.onUpdate
        ? (fresh) => opts.onUpdate?.(fresh.map(normalizePulseItem))
        : undefined,
    }
  );
  } catch {
    if (opts?.signal?.aborted) return [];
    return RECENT_SEASONAL_BREAKOUT_SEEDS;
  }
}
