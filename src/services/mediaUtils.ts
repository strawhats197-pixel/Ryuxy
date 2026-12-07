import {AnimeMedia, MediaFormat, MediaStatus, MediaType, WatchStatus} from '../types/anime';

export const BOOK_ID_OFFSET = 50_000_000;
export const BOOK_ID_RANGE_SIZE = 49_000_000;
export const TMDB_MOVIE_OFFSET = 100_000_000;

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
  mediaType?: MediaType | null
): string | null {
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

export function dedupeMediaPreserveLibrary(
  items: AnimeMedia[],
  watchlistMap?: Record<number, {anilistId: number}> | null
): AnimeMedia[] {
  const out: AnimeMedia[] = [];
  const seenIds = new Set<number>();
  const seenMalIds = new Set<number>();
  const seenSignatures = new Map<string, number>();

  for (const item of items) {
    if (!item || typeof item.id !== 'number') continue;
    if (seenIds.has(item.id)) continue;
    if (typeof item.idMal === 'number' && item.idMal > 0 && seenMalIds.has(item.idMal)) {
      continue;
    }

    const prefTitle = item.title?.english || item.title?.romaji || item.title?.native || '';
    const normTitle = normalizeDedupeTitleKey(prefTitle);
    const countPart = item.episodes ?? item.chapters ?? 0;
    const sigKey = normTitle ? `${normTitle}__${item.format || ''}__${countPart}` : '';

    if (sigKey && seenSignatures.has(sigKey)) {
      const existingIdx = seenSignatures.get(sigKey)!;
      const existing = out[existingIdx];
      const itemInLib = Boolean(watchlistMap && watchlistMap[item.id]);
      const existingInLib = Boolean(watchlistMap && watchlistMap[existing.id]);
      const itemBetter =
        (itemInLib && !existingInLib) ||
        (itemInLib === existingInLib && mediaRichnessScore(item) > mediaRichnessScore(existing));
      if (itemBetter) {
        out[existingIdx] = item;
        seenIds.add(item.id);
        if (typeof item.idMal === 'number' && item.idMal > 0) seenMalIds.add(item.idMal);
      }
      continue;
    }

    const nextIdx = out.length;
    out.push(item);
    seenIds.add(item.id);
    if (typeof item.idMal === 'number' && item.idMal > 0) seenMalIds.add(item.idMal);
    if (sigKey) seenSignatures.set(sigKey, nextIdx);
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
