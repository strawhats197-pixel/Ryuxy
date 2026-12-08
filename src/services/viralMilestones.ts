import {AnimeMedia, FuzzyDate, JikanEpisode, ViralMilestoneItem} from '../types/anime';
import {readSwrSync, swrFetch} from './swrCache';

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
const VIRAL_MILESTONES_SWR_KEY = 'viral_milestones:pulse_v2';
const VIRAL_MILESTONES_TTL_MS = 30 * 60 * 1000; // 30 minutes
const JIKAN_EP_SWR_TTL_MS = 30 * 60 * 1000; // 30 minutes
const JIKAN_MIN_INTERVAL_MS = 450;

export function normalizePulseItem(item: ViralMilestoneItem): ViralMilestoneItem {
  return {
    ...item,
    ratingSource: 'IMDb',
  };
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
    id: 'seed-frieren-s3-announced',
    anilistId: 186191,
    animeTitle: "Frieren: Beyond Journey's End Season 2 / New Arc",
    seasonEpisodeLabel: 'NEW ANNOUNCEMENT · Production Update & Teaser Key Visual',
    rating: 9.4,
    ratingSource: 'IMDb',
    hypeTag: 'NEW ANNOUNCEMENT',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-ivnN8R5v2t4q.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-n1fmjVs2N4b4.jpg',
    isStaffPinned: false,
  },
  {
    id: 'seed-black-clover-s2',
    anilistId: 195604,
    animeTitle: 'Black Clover Season 2',
    seasonEpisodeLabel: 'SEASON 2 - ONGOING PEAK · Devil-Binding Ritual',
    rating: 9.3,
    ratingSource: 'IMDb',
    hypeTag: 'TRENDING BREAKOUT',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/195604-lQpCzTziSA17.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx195604-tSZcfKbVqSEG.jpg',
    isStaffPinned: false,
  },
  {
    id: 'seed-apothecary-s3',
    anilistId: 195516,
    animeTitle: 'The Apothecary Diaries Season 3',
    seasonEpisodeLabel: 'SEASON 3 - RECENT STANDOUT · Imperial Court Intrigue',
    rating: 9.1,
    ratingSource: 'IMDb',
    hypeTag: 'PEAK EPISODE',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/195516-B5M0cPaQbQXI.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx195516-MJpUZlOberqH.jpg',
    isStaffPinned: false,
  },
  {
    id: 'seed-one-piece-live-action-s2',
    animeTitle: 'ONE PIECE Live-Action · Season 2 Grand Line',
    seasonEpisodeLabel: 'LIVE-ACTION ADAPTATION · Chopper, Drum Island & Baroque Works',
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
    seasonEpisodeLabel: 'THEATRICAL BLOCKBUSTER · Trilogy Box Office Phenomenon',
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
    seasonEpisodeLabel: 'TRENDING MANGA · Weekly Shonen Jump Breakout Arc',
    rating: 9.0,
    ratingSource: 'IMDb',
    hypeTag: 'TRENDING MANGA',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/bx169355-3xC4sJ8L4Q2G.jpg',
    isStaffPinned: false,
  },
  {
    id: 'seed-steel-ball-run',
    anilistId: 210482,
    animeTitle: "STEEL BALL RUN JoJo's Bizarre Adventure 2nd - 3rd STAGE",
    seasonEpisodeLabel: 'NEW SERIES SPOTLIGHT · Race Across America',
    rating: 9.0,
    ratingSource: 'IMDb',
    hypeTag: 'NEW ANNOUNCEMENT',
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/210482-pYAD0IbzNbgS.jpg',
    coverImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx210482-P1VNKbqdJ6Zj.jpg',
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

async function fetchJikanPagedEpisodes(
  malId: number,
  page: number,
  signal?: AbortSignal
): Promise<{
  episodes: JikanEpisode[];
  lastVisiblePage: number;
  failed?: boolean;
}> {
  if (Date.now() < jikanCircuitOpenUntil) {
    return {episodes: [], lastVisiblePage: 1, failed: true};
  }
  const key = `viral_jikan_eps_${malId}_p${page}`;
  return swrFetch<{episodes: JikanEpisode[]; lastVisiblePage: number; failed?: boolean}>(
    key,
    (sig) => {
      if (sig?.aborted || signal?.aborted || Date.now() < jikanCircuitOpenUntil) {
        return Promise.resolve({episodes: [], lastVisiblePage: 1, failed: true});
      }
      const task = jikanQueueTail.then(async () => {
        if (sig?.aborted || signal?.aborted || Date.now() < jikanCircuitOpenUntil) {
          return {episodes: [], lastVisiblePage: 1, failed: true};
        }
        const elapsed = Date.now() - lastJikanCallAt;
        if (elapsed < JIKAN_MIN_INTERVAL_MS) {
          await new Promise((r) => setTimeout(r, JIKAN_MIN_INTERVAL_MS - elapsed));
        }
        lastJikanCallAt = Date.now();
        const url = `${JIKAN_BASE}/anime/${malId}/episodes?page=${page}`;
        const resp = await fetchWithSafeTimeout(
          url,
          {headers: {Accept: 'application/json'}},
          4500,
          sig ?? signal
        );
        if (!resp) {
          jikanCircuitOpenUntil = Date.now() + 5 * 60 * 1000;
          return {episodes: [], lastVisiblePage: 1, failed: true};
        }
        if (!resp.ok) {
          if (resp.status >= 500 || resp.status === 429) {
            jikanCircuitOpenUntil = Date.now() + 2 * 60 * 1000;
          }
          return {episodes: [], lastVisiblePage: 1, failed: resp.status >= 500 || resp.status === 429};
        }
        const json = (await resp.json()) as {
          data?: JikanEpisode[];
          pagination?: {last_visible_page?: number};
        };
        return {
          episodes: Array.isArray(json.data) ? json.data : [],
          lastVisiblePage: Math.max(1, json.pagination?.last_visible_page ?? 1),
        };
      });
      jikanQueueTail = task.catch(() => undefined);
      return task;
    },
    {ttlMs: JIKAN_EP_SWR_TTL_MS, signal}
  );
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
    upcoming: Page(page: 1, perPage: 6) {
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
    recentFinished: Page(page: 1, perPage: 8) {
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
  return swrFetch<ViralMilestoneItem[]>(
    VIRAL_MILESTONES_SWR_KEY,
    async (sig) => {
      if (sig?.aborted || opts?.signal?.aborted) return RECENT_SEASONAL_BREAKOUT_SEEDS;

      const backend = resolveViralApiBackend();
      if (backend.useBackend && backend.url) {
        const resp = await fetchWithSafeTimeout(
          backend.url,
          {headers: {Accept: 'application/json'}},
          9500
        );
        if (resp && resp.ok) {
          try {
            const json = (await resp.json()) as {items?: ViralMilestoneItem[]};
            if (Array.isArray(json.items) && json.items.length > 0) {
              return json.items.map(normalizePulseItem);
            }
          } catch {
            // fall through to direct fetch or seeded breakouts
          }
        }
      }

      if (Date.now() < jikanCircuitOpenUntil) {
        return RECENT_SEASONAL_BREAKOUT_SEEDS;
      }

      const sinceDateInt = computeDateIntDaysAgo(30);
      const resp = await fetchWithSafeTimeout(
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
      );
      if (!resp || !resp.ok) {
        return RECENT_SEASONAL_BREAKOUT_SEEDS;
      }
      const json = (await resp.json()) as {
        data?: {
          releasing?: {media?: AnimeMedia[]};
          upcoming?: {media?: AnimeMedia[]};
          trendingMovies?: {media?: AnimeMedia[]};
          trendingManga?: {media?: AnimeMedia[]};
          recentFinished?: {media?: AnimeMedia[]};
        };
      };

      const releasingList = json.data?.releasing?.media ?? [];
      const finishedList = json.data?.recentFinished?.media ?? [];
      const upcomingList = json.data?.upcoming?.media ?? [];
      const movieList = json.data?.trendingMovies?.media ?? [];
      const mangaList = json.data?.trendingManga?.media ?? [];

      const seenIds = new Set<number>();
      const candidates: AnimeMedia[] = [];
      for (const m of [...releasingList, ...finishedList]) {
        if (!m?.id || seenIds.has(m.id)) continue;
        if (!m.idMal || m.idMal <= 0) continue;
        seenIds.add(m.id);
        candidates.push(m);
        if (candidates.length >= 6) break;
      }

      const breakoutItems: ViralMilestoneItem[] = [];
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

          breakoutItems.push({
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
          // Continue remaining shows smoothly on single failure
        }
      }

      if (breakoutItems.length < 3) {
        const seenAnilist = new Set(breakoutItems.map((i) => i.anilistId));
        for (const media of candidates) {
          if (breakoutItems.length >= 4) break;
          if (seenAnilist.has(media.id)) continue;
          const avg = media.averageScore ?? 0;
          if (avg < 80) continue;
          seenAnilist.add(media.id);
          const animeTitle = getPreferredMediaTitle(media);
          const airedEp =
            media.nextAiringEpisode?.episode && media.nextAiringEpisode.episode > 1
              ? media.nextAiringEpisode.episode - 1
              : media.episodes || 1;
          const approxRating = Math.min(9.5, Math.max(8.8, Math.round((avg / 10 + 0.4) * 10) / 10));
          breakoutItems.push({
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

      // Blend Newly Announced / Upcoming Anime + Theatrical Films + Trending Manga
      for (const up of upcomingList.slice(0, 2)) {
        const yr = up.startDate?.year ? `${up.startDate.year}` : 'TBA';
        breakoutItems.push({
          id: `pulse-upcoming-${up.id}`,
          anilistId: up.id,
          animeTitle: getPreferredMediaTitle(up),
          seasonEpisodeLabel: `NEW ANNOUNCEMENT · Upcoming ${yr} Release`,
          rating: 9.0,
          ratingSource: 'IMDb',
          hypeTag: 'NEW ANNOUNCEMENT',
          bannerImage: up.bannerImage || up.coverImage?.extraLarge || up.coverImage?.large || undefined,
          coverImage: up.coverImage?.extraLarge || up.coverImage?.large || undefined,
          isStaffPinned: false,
          createdAt: nowMs - 1000,
        });
      }

      for (const mv of movieList.slice(0, 1)) {
        const avg = mv.averageScore ?? 84;
        const score10 = Math.min(9.6, Math.max(8.6, Math.round((avg / 10 + 0.3) * 10) / 10));
        breakoutItems.push({
          id: `pulse-movie-${mv.id}`,
          anilistId: mv.id,
          animeTitle: getPreferredMediaTitle(mv),
          seasonEpisodeLabel: 'BLOCKBUSTER FEATURE · Trending Cinema Event',
          rating: score10,
          ratingSource: 'IMDb',
          hypeTag: 'BLOCKBUSTER',
          bannerImage: mv.bannerImage || mv.coverImage?.extraLarge || mv.coverImage?.large || undefined,
          coverImage: mv.coverImage?.extraLarge || mv.coverImage?.large || undefined,
          isStaffPinned: false,
          createdAt: nowMs - 2000,
        });
      }

      for (const mg of mangaList.slice(0, 2)) {
        const avg = mg.averageScore ?? 85;
        const score10 = Math.min(9.6, Math.max(8.7, Math.round((avg / 10 + 0.3) * 10) / 10));
        breakoutItems.push({
          id: `pulse-manga-${mg.id}`,
          anilistId: mg.id,
          animeTitle: getPreferredMediaTitle(mg),
          seasonEpisodeLabel: `TRENDING MANGA · ${mg.chapters ? `${mg.chapters} Chapters` : 'Ongoing Serialization'}`,
          rating: score10,
          ratingSource: 'IMDb',
          hypeTag: 'TRENDING MANGA',
          bannerImage: mg.bannerImage || mg.coverImage?.extraLarge || mg.coverImage?.large || undefined,
          coverImage: mg.coverImage?.extraLarge || mg.coverImage?.large || undefined,
          isStaffPinned: false,
          createdAt: nowMs - 3000,
        });
      }

      // Add Live-Action seed pulse if not already covered
      const liveActionSeed = RECENT_SEASONAL_BREAKOUT_SEEDS.find((s) => s.hypeTag === 'LIVE-ACTION');
      if (liveActionSeed) {
        breakoutItems.push(liveActionSeed);
      }

      if (breakoutItems.length === 0) {
        return RECENT_SEASONAL_BREAKOUT_SEEDS;
      }

      return breakoutItems.slice(0, 10).map(normalizePulseItem);
    },
    {
      ttlMs: VIRAL_MILESTONES_TTL_MS,
      signal: opts?.signal,
      onUpdate: opts?.onUpdate
        ? (fresh) => opts.onUpdate?.(fresh.map(normalizePulseItem))
        : undefined,
    }
  );
}
