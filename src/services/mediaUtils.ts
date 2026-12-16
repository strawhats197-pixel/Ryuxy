import type {AnimeMedia, FuzzyDate, MediaFormat, MediaStatus, MediaType, WatchStatus} from '../types/anime.ts';

export const BOOK_ID_OFFSET = 50_000_000;
export const BOOK_ID_RANGE_SIZE = 49_000_000;
export const TMDB_MOVIE_OFFSET = 100_000_000;

export function isFutureReleaseDate(
  startDate?: FuzzyDate | null,
  nowDate: Date = new Date()
): boolean {
  const year = startDate?.year;
  if (!year || !Number.isFinite(year)) return false;
  const curYear = nowDate.getFullYear();
  if (year > curYear) return true;
  if (year < curYear) return false;

  const month = startDate?.month;
  if (!month || !Number.isFinite(month)) return false;
  const curMonth = nowDate.getMonth() + 1;
  if (month > curMonth) return true;
  if (month < curMonth) return false;

  const day = startDate?.day;
  if (!day || !Number.isFinite(day)) return false;
  return day > nowDate.getDate();
}

export function isStrictlyUnreleasedMedia(
  media?: {
    status?: MediaStatus | null;
    startDate?: FuzzyDate | null;
  } | null,
  nowDate: Date = new Date()
): boolean {
  if (!media) return false;
  if (media.status === 'NOT_YET_RELEASED') return true;
  if (isFutureReleaseDate(media.startDate, nowDate)) return true;
  return false;
}

export function normalizeExternalStatus(
  rawStatus?: string | null,
  startDate?: FuzzyDate | null,
  nowDate: Date = new Date()
): MediaStatus {
  const s = (rawStatus || '').trim().toLowerCase();
  if (
    s === 'not_yet_released' ||
    s.includes('not yet') ||
    s.includes('upcoming') ||
    s.includes('planned') ||
    s.includes('rumored') ||
    s.includes('post production') ||
    s.includes('in production') ||
    isFutureReleaseDate(startDate, nowDate)
  ) {
    return 'NOT_YET_RELEASED';
  }
  if (
    s === 'releasing' ||
    s.includes('currently') ||
    s.includes('airing') ||
    s.includes('returning') ||
    s.includes('publishing')
  ) {
    return 'RELEASING';
  }
  if (s === 'hiatus' || s.includes('hiatus')) return 'HIATUS';
  if (s === 'cancelled' || s.includes('canceled')) return 'CANCELLED';
  return 'FINISHED';
}

export function isBookMedia(
  media?: {id?: number; type?: MediaType; format?: MediaFormat | null} | null
): boolean {
  if (!media) return false;
  if (media.type === 'BOOK') return true;
  if (media.format === 'EPUB' || media.format === 'PDF' || media.format === 'BOOK') return true;
  return (
    typeof media.id === 'number' &&
    media.id >= BOOK_ID_OFFSET &&
    media.id < BOOK_ID_OFFSET + BOOK_ID_RANGE_SIZE
  );
}

export function isCinemaMedia(media?: {id?: number; type?: MediaType} | null): boolean {
  if (!media) return false;
  if (media.type === 'BOOK' || media.type === 'ANIME' || media.type === 'MANGA') return false;
  if (media.type === 'CINEMA') return true;
  return typeof media.id === 'number' && media.id >= TMDB_MOVIE_OFFSET;
}

export function hashBookKeyToId(bookKey: string): number {
  const clean = bookKey.trim() || 'ryuxy-book';
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return BOOK_ID_OFFSET + (Math.abs(hash) % BOOK_ID_RANGE_SIZE);
}

export function stripCinemaTrailingYear(title: string): string {
  return title.replace(/\s*\((?:19|20)\d{2}\)\s*$/u, '').trim();
}

export function getConciseMediaStatusLabel(
  status?: MediaStatus | null,
  format?: MediaFormat | null,
  mediaType?: MediaType | null,
  startDate?: FuzzyDate | null
): string | null {
  if (isFutureReleaseDate(startDate)) return 'Upcoming';
  if (!status) return null;
  const isMovie = format === 'MOVIE' || (mediaType === 'CINEMA' && format !== 'TV');
  if (status === 'NOT_YET_RELEASED') return 'Upcoming';
  if (status === 'FINISHED') return isMovie ? 'Released' : 'Completed';
  if (status === 'RELEASING') return mediaType === 'MANGA' ? 'Publishing' : 'Airing';
  if (status === 'HIATUS') return 'Hiatus';
  if (status === 'CANCELLED') return 'Cancelled';
  return null;
}

function normalizeDedupeTitleKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function mediaRichnessScore(m: AnimeMedia): number {
  let score = 0;
  if (m.id < 40_000_000) score += 20; // native AniList
  if (m.bannerImage) score += 4;
  if (m.description) score += 3;
  if (m.coverImage?.extraLarge || m.coverImage?.large) score += 2;
  if (m.episodes || m.chapters) score += 2;
  if (m.averageScore) score += 1;
  return score;
}

function normalizeDedupeFormatBucket(format?: MediaFormat | string | null): string {
  if (format === 'TV' || format === 'TV_SHORT' || format === 'ONA') return 'SERIES';
  if (format === 'OVA' || format === 'SPECIAL') return 'SPECIAL';
  if (format === 'MOVIE') return 'MOVIE';
  return format || '';
}

function getEffectiveMalId(item: AnimeMedia): number | null {
  if (typeof item.idMal === 'number' && Number.isFinite(item.idMal) && item.idMal > 0) {
    return item.idMal;
  }
  if (item.id >= 40_000_000 && item.id < 45_000_000) {
    return item.id - 40_000_000;
  }
  return null;
}

function normalizeDedupeCoverSignature(
  coverImage?: AnimeMedia['coverImage'] | null
): string | null {
  const raw = (coverImage?.extraLarge || coverImage?.large || '').trim();
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  const stripped = raw
    .replace(/^https?:\/\//i, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '')
    .toLowerCase();
  if (
    !stripped ||
    stripped.startsWith('example.com/') ||
    stripped.includes('placeholder') ||
    stripped.includes('default.') ||
    stripped.includes('anivault_hero_backdrop_')
  ) {
    return null;
  }
  return stripped;
}

function getDedupeTitleKeys(title?: AnimeMedia['title'] | null): string[] {
  const keys = new Set<string>();
  const addVariant = (norm: string) => {
    if (!norm) return;
    keys.add(norm);
    const articleStripped = norm
      .replace(/\b(a|an|the)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (articleStripped.length >= 2 && articleStripped !== norm) {
      keys.add(articleStripped);
    }
  };

  const english = title?.english ? normalizeDedupeTitleKey(title.english) : '';
  const romaji = title?.romaji ? normalizeDedupeTitleKey(title.romaji) : '';
  if (english) addVariant(english);
  if (romaji) addVariant(romaji);
  if (keys.size === 0 && title?.native) {
    addVariant(normalizeDedupeTitleKey(title.native));
  }
  return Array.from(keys);
}

export function dedupeMediaPreserveLibrary(
  items: AnimeMedia[],
  watchlistMap?: Record<number, {anilistId: number}> | null
): AnimeMedia[] {
  const out: AnimeMedia[] = [];
  const seenIds = new Set<number>();
  const seenMalIds = new Map<number, number>();
  const seenSignatures = new Map<string, number>();

  for (const item of items) {
    if (!item || typeof item.id !== 'number') continue;
    if (seenIds.has(item.id)) continue;

    const effectiveMalId = getEffectiveMalId(item);
    const titleKeys = getDedupeTitleKeys(item.title);
    const fmtBucket = normalizeDedupeFormatBucket(item.format);
    const countPart = item.episodes ?? item.chapters ?? 0;
    const isSeriesOrSpecial = fmtBucket === 'SERIES' || fmtBucket === 'SPECIAL';

    const candidateKeys: string[] = [];
    for (const normTitle of titleKeys) {
      candidateKeys.push(`fmt:${normTitle}__${fmtBucket}`);
      if (countPart > 0 && isSeriesOrSpecial) {
        candidateKeys.push(`ep:${normTitle}__${countPart}`);
      }
    }
    const normCover = normalizeDedupeCoverSignature(item.coverImage);
    if (normCover && (countPart > 0 || fmtBucket === 'MOVIE')) {
      candidateKeys.push(`img:${normCover}__${fmtBucket}__${countPart}`);
    }

    let existingIdx: number | undefined =
      effectiveMalId !== null ? seenMalIds.get(effectiveMalId) : undefined;
    if (existingIdx === undefined) {
      for (const key of candidateKeys) {
        const hit = seenSignatures.get(key);
        if (hit !== undefined) {
          existingIdx = hit;
          break;
        }
      }
    }

    if (existingIdx !== undefined) {
      const existing = out[existingIdx];
      const itemInLib = Boolean(watchlistMap && watchlistMap[item.id]);
      const existingInLib = Boolean(watchlistMap && watchlistMap[existing.id]);
      const itemBetter =
        (itemInLib && !existingInLib) ||
        (itemInLib === existingInLib && mediaRichnessScore(item) > mediaRichnessScore(existing));
      if (itemBetter) {
        out[existingIdx] = item;
      }
      seenIds.add(item.id);
      if (effectiveMalId !== null) seenMalIds.set(effectiveMalId, existingIdx);
      for (const key of candidateKeys) {
        seenSignatures.set(key, existingIdx);
      }
      continue;
    }

    const nextIdx = out.length;
    out.push(item);
    seenIds.add(item.id);
    if (effectiveMalId !== null) seenMalIds.set(effectiveMalId, nextIdx);
    for (const key of candidateKeys) {
      seenSignatures.set(key, nextIdx);
    }
  }

  return out;
}

export function isMangaCtaReRead(
  chaptersRead: number,
  totalChapters?: number | null,
  status?: WatchStatus | null
): boolean {
  if (status === 'completed') return true;
  if (typeof totalChapters === 'number' && totalChapters > 0 && chaptersRead >= totalChapters) {
    return true;
  }
  return false;
}

const BOOK_PROXY_ALLOWED_HOSTS = new Set([
  'gutenberg.org',
  'www.gutenberg.org',
  'gutendex.com',
  'www.gutendex.com',
  'openlibrary.org',
  'www.openlibrary.org',
  'covers.openlibrary.org',
  'archive.org',
  'www.archive.org',
]);

export function isAllowlistedBookUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^(\d{1,3}\.){3}\d{1,3}$/.test(host) ||
      host.includes(':')
    ) {
      return null;
    }
    const allowed =
      BOOK_PROXY_ALLOWED_HOSTS.has(host) ||
      host.endsWith('.gutenberg.org') ||
      host.endsWith('.archive.org') ||
      host.endsWith('.openlibrary.org');
    return allowed ? parsed : null;
  } catch {
    return null;
  }
}

const KNOWN_ANIME_STUDIO_ALIASES: Record<string, string> = {
  mappa: 'MAPPA',
  ufotable: 'ufotable',
  kyoani: 'Kyoto Animation',
  'kyoto animation': 'Kyoto Animation',
  madhouse: 'Madhouse',
  'a 1': 'A-1 Pictures',
  'a 1 pictures': 'A-1 Pictures',
  a1: 'A-1 Pictures',
  cloverworks: 'CloverWorks',
  bones: 'bones',
  wit: 'Wit Studio',
  'wit studio': 'Wit Studio',
  toei: 'Toei Animation',
  'toei animation': 'Toei Animation',
  sunrise: 'Sunrise',
  trigger: 'Trigger',
  'studio trigger': 'Trigger',
  ghibli: 'Studio Ghibli',
  'studio ghibli': 'Studio Ghibli',
  pierrot: 'Pierrot',
  'studio pierrot': 'Pierrot',
  shaft: 'Shaft',
  'science saru': 'Science SARU',
  'david production': 'david production',
  'production i g': 'Production I.G',
  'production ig': 'Production I.G',
  'kinema citrus': 'Kinema Citrus',
  'doga kobo': 'Doga Kobo',
  'p a works': 'P.A. Works',
  'pa works': 'P.A. Works',
  'white fox': 'White Fox',
  'j c staff': 'J.C.Staff',
  jcstaff: 'J.C.Staff',
  'studio bind': 'Studio Bind',
  bind: 'Studio Bind',
  'studio deen': 'Studio Deen',
  'comix wave': 'CoMix Wave Films',
  'comix wave films': 'CoMix Wave Films',
};

export function resolveKnownAnimeStudioAlias(rawQuery: string): string | null {
  const clean = normalizeDedupeTitleKey(rawQuery);
  if (!clean) return null;
  if (KNOWN_ANIME_STUDIO_ALIASES[clean]) {
    return KNOWN_ANIME_STUDIO_ALIASES[clean];
  }
  return null;
}

const CINEMA_TITLE_STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'of',
  'and',
  'in',
  'on',
  'at',
  'to',
  'for',
  'with',
  'from',
  'by',
]);

export function stripCinemaTitleParentheticals(raw: string): string {
  return raw
    .replace(/\s*\([^)]*(?:film|movie|tv|series|miniseries|season|19\d{2}|20\d{2})[^)]*\)\s*/gi, ' ')
    .replace(/\s*\((?:19|20)\d{2}\)\s*$/u, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeCinemaTitle(raw: string): string[] {
  const norm = normalizeDedupeTitleKey(stripCinemaTitleParentheticals(raw));
  if (!norm) return [];
  const allTokens = norm.split(/\s+/).filter(Boolean);
  const core = allTokens.filter((t) => !CINEMA_TITLE_STOPWORDS.has(t));
  return core.length > 0 ? core : allTokens;
}

/**
 * Guards fallback Cinema providers (iTunes, IMDb suggestion, Wikipedia) against unrelated
 * franchise/keyword matches (e.g. X-Men appearing when searching "Heart of the Beast").
 */
export function isCinemaTitleRelevant(queryTitle: string, candidateTitle: string): boolean {
  const cleanQuery = stripCinemaTitleParentheticals(queryTitle);
  const cleanCandidate = stripCinemaTitleParentheticals(candidateTitle);
  const normQuery = normalizeDedupeTitleKey(cleanQuery);
  const normCand = normalizeDedupeTitleKey(cleanCandidate);
  if (!normQuery || !normCand) return false;

  const stripLeadArticle = (s: string) => s.replace(/^(?:the|a|an)\s+/i, '').trim();
  const baseQuery = stripLeadArticle(normQuery);
  const baseCand = stripLeadArticle(normCand);

  if (normQuery === normCand || (baseQuery && baseQuery === baseCand)) {
    return true;
  }

  // Exact prefix or full-phrase containment when multi-word or substantial query
  if (normQuery.length >= 5 && (normCand.startsWith(`${normQuery} `) || normCand.includes(` ${normQuery} `) || normCand.endsWith(` ${normQuery}`))) {
    return true;
  }

  const qTokens = tokenizeCinemaTitle(cleanQuery);
  const cTokens = tokenizeCinemaTitle(cleanCandidate);
  if (qTokens.length === 0 || cTokens.length === 0) return false;

  const cSet = new Set(cTokens);
  const matched = qTokens.filter((t) => cSet.has(t)).length;

  if (qTokens.length === 1) {
    // Single-core-token query (e.g. "The Odyssey"): reject bloated unrelated titles like "2001 A Space Odyssey"
    if (matched !== 1) return false;
    return cTokens.length <= 2 || baseCand.startsWith(baseQuery);
  }

  if (qTokens.length === 2) {
    // 2 core words (e.g. "Heart of the Beast" -> ["heart", "beast"]): BOTH must match
    return matched === 2;
  }

  const coverage = matched / qTokens.length;
  return coverage >= 0.75;
}

export function upgradeItunesArtworkUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  if (/\.svg(\?|$)/i.test(trimmed)) return null;
  return trimmed.replace(/\d+x\d+bb\./i, '600x900bb.');
}

export function isGenuineLandscapeBanner(
  bannerUrl?: string | null,
  coverUrl?: string | null
): boolean {
  const banner = (bannerUrl || '').trim();
  const cover = (coverUrl || '').trim();
  if (!banner) return false;
  if (cover && banner === cover) return false;
  if (/anivault_hero_backdrop_/i.test(banner)) return false;
  if (/600x900bb|500x750|\/t\/p\/w(?:185|342|500)\/|_V1_SX\d+|static\.tvmaze\.com\/uploads\/images/i.test(banner)) {
    return false;
  }
  return true;
}

