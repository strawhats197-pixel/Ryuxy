import type {
  AudioTrackOption,
  EpisodeJournalEntry,
  MediaFormat,
  MediaType,
  WatchStatus,
  WatchlistEntry,
  XpHighWaterLedger,
} from '../types/anime';
import {
  XP_MOVIE_COMPLETION,
  XP_PER_CHAPTER,
  XP_PER_EPISODE,
  XP_SERIES_COMPLETION,
} from './xpConstants';

export const COMPLETION_ROLLBACK_WINDOW_MS = 10 * 60 * 1000;

export function normalizeFormatBucket(
  format?: MediaFormat | string | null,
  mediaType?: MediaType | string | null
): 'MOVIE' | 'TV' | 'MANGA' | 'BOOK' | 'CINEMA_MOVIE' | 'CINEMA_TV' {
  const f = (format || '').toUpperCase();
  const mt = (mediaType || '').toUpperCase();
  if (mt === 'BOOK' || f === 'EPUB' || f === 'PDF' || f === 'BOOK') return 'BOOK';
  if (mt === 'MANGA' || f === 'MANGA' || f === 'NOVEL' || f === 'ONE_SHOT') return 'MANGA';
  if (mt === 'CINEMA') return f === 'MOVIE' ? 'CINEMA_MOVIE' : 'CINEMA_TV';
  if (f === 'MOVIE') return 'MOVIE';
  return 'TV';
}

export function normalizeWatchlistDedupeKey(
  title: string,
  format?: MediaFormat | string | null,
  mediaType?: MediaType | string | null
): string {
  const normTitle = (title || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const bucket = normalizeFormatBucket(format, mediaType);
  return `${bucket}:${normTitle}`;
}

export function findWatchlistDuplicateGroups(entries: WatchlistEntry[]): WatchlistEntry[][] {
  const buckets = new Map<string, WatchlistEntry[]>();
  for (const entry of entries) {
    const key = normalizeWatchlistDedupeKey(entry.title, entry.format, entry.mediaType);
    if (!key || key.endsWith(':')) continue;
    const yearSuffix =
      typeof entry.seasonYear === 'number' && entry.seasonYear > 1900 ? `:${entry.seasonYear}` : '';
    const fullKey = `${key}${yearSuffix}`;
    const list = buckets.get(fullKey) ?? [];
    list.push(entry);
    buckets.set(fullKey, list);
  }
  return Array.from(buckets.values()).filter((group) => group.length > 1);
}

const STATUS_PROGRESSION_PRIORITY: Record<WatchStatus, number> = {
  completed: 4,
  watching: 3,
  watch_later: 2,
  dropped: 1,
};

function scoreKeeperCandidate(entry: WatchlistEntry): number {
  let score = 0;
  if (entry.anilistId < 40_000_000) score += 500;
  if (entry.coverImage && /^https?:\/\//i.test(entry.coverImage)) score += 120;
  if (entry.tmdbId) score += 80;
  if (entry.malId) score += 60;
  if (entry.rating != null) score += 40;
  score += Math.min(200, entry.episodesWatched || 0);
  score += STATUS_PROGRESSION_PRIORITY[entry.status] * 10;
  return score;
}

export function mergeEpisodeJournals(
  lists: (EpisodeJournalEntry[] | undefined)[]
): EpisodeJournalEntry[] {
  const byKey = new Map<string, EpisodeJournalEntry>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (!item || typeof item.text !== 'string' || !item.text.trim()) continue;
      const epNum = Math.max(0, Math.round(Number(item.ep) || 0));
      const cleanText = item.text.trim().slice(0, 300);
      const updatedAt = Number(item.updatedAt) || Date.now();
      const key = `${epNum}:${cleanText.toLowerCase()}`;
      const existing = byKey.get(key);
      if (!existing || updatedAt > existing.updatedAt) {
        byKey.set(key, {ep: epNum, text: cleanText, updatedAt});
      }
    }
  }
  return Array.from(byKey.values())
    .sort((a, b) => a.ep - b.ep || b.updatedAt - a.updatedAt)
    .slice(0, 100);
}

export function mergeDuplicateWatchlistGroup(entries: WatchlistEntry[]): {
  keeper: WatchlistEntry;
  duplicateIds: number[];
} {
  if (entries.length === 0) {
    throw new Error('Cannot merge empty group');
  }
  const sorted = [...entries].sort((a, b) => scoreKeeperCandidate(b) - scoreKeeperCandidate(a));
  const primary = sorted[0];

  const maxWatched = entries.reduce(
    (max, item) => Math.max(max, Math.max(0, Math.round(item.episodesWatched || 0))),
    0
  );
  const maxTotal = entries.reduce<number | null>((best, item) => {
    const val = typeof item.totalEpisodes === 'number' && item.totalEpisodes > 0 ? item.totalEpisodes : null;
    if (val === null) return best;
    return best === null ? val : Math.max(best, val);
  }, null);

  const bestStatus = entries.reduce<WatchStatus>((best, item) => {
    return STATUS_PROGRESSION_PRIORITY[item.status] > STATUS_PROGRESSION_PRIORITY[best]
      ? item.status
      : best;
  }, primary.status);

  const watchedNums = Array.from(
    new Set(
      entries.flatMap((e) =>
        Array.isArray(e.watchedEpisodeNumbers) ? e.watchedEpisodeNumbers.filter((n) => n > 0) : []
      )
    )
  ).sort((a, b) => a - b);

  const customTags = Array.from(
    new Set(
      entries.flatMap((e) => (Array.isArray(e.customTags) ? e.customTags.filter(Boolean) : []))
    )
  ).slice(0, 15);

  const genres = Array.from(
    new Set(entries.flatMap((e) => (Array.isArray(e.genres) ? e.genres.filter(Boolean) : [])))
  ).slice(0, 10);

  const bestRating = entries.reduce<number | null>((best, item) => {
    if (typeof item.rating !== 'number' || item.rating <= 0) return best;
    return best === null ? item.rating : Math.max(best, item.rating);
  }, null);

  const notes =
    entries
      .map((e) => (e.notes || '').trim())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)[0] || undefined;

  const episodeJournal = mergeEpisodeJournals(entries.map((e) => e.episodeJournal));

  const coverImage =
    entries.find((e) => e.coverImage && /^https?:\/\//i.test(e.coverImage))?.coverImage ||
    primary.coverImage;

  const keeper: WatchlistEntry = {
    ...primary,
    coverImage,
    malId: primary.malId ?? entries.find((e) => e.malId)?.malId ?? null,
    tmdbId: primary.tmdbId ?? entries.find((e) => e.tmdbId)?.tmdbId ?? null,
    imdbId: primary.imdbId ?? entries.find((e) => e.imdbId)?.imdbId ?? null,
    imdbRating: primary.imdbRating ?? entries.find((e) => e.imdbRating != null)?.imdbRating ?? null,
    seasonsCount: primary.seasonsCount ?? entries.find((e) => e.seasonsCount)?.seasonsCount ?? null,
    runtimeMinutes:
      primary.runtimeMinutes ?? entries.find((e) => e.runtimeMinutes)?.runtimeMinutes ?? null,
    totalEpisodes: maxTotal,
    status: bestStatus,
    episodesWatched: Math.max(maxWatched, watchedNums.length),
    watchedEpisodeNumbers: watchedNums.length > 0 ? watchedNums : primary.watchedEpisodeNumbers,
    rating: bestRating,
    mustWatch: entries.some((e) => e.mustWatch),
    completionXpAwarded: entries.some((e) => e.completionXpAwarded),
    genres: genres.length > 0 ? genres : primary.genres,
    customTags: customTags.length > 0 ? customTags : primary.customTags,
    lastUsedSiteName:
      primary.lastUsedSiteName || entries.find((e) => e.lastUsedSiteName)?.lastUsedSiteName,
    lastUsedSiteUrl:
      primary.lastUsedSiteUrl || entries.find((e) => e.lastUsedSiteUrl)?.lastUsedSiteUrl,
    notes,
    normalizedKey: normalizeWatchlistDedupeKey(primary.title, primary.format, primary.mediaType),
    episodeJournal: episodeJournal.length > 0 ? episodeJournal : primary.episodeJournal,
  };

  return {
    keeper,
    duplicateIds: sorted.slice(1).map((d) => d.anilistId),
  };
}

const KNOWN_FRANCHISE_PATTERNS: {pattern: RegExp; stem: string}[] = [
  {pattern: /\b(naruto|shippuden|boruto)\b/i, stem: 'Naruto'},
  {pattern: /\bone piece\b/i, stem: 'One Piece'},
  {pattern: /\bdragon ball\b/i, stem: 'Dragon Ball'},
  {pattern: /\bbleach\b/i, stem: 'Bleach'},
  {pattern: /\battack on titan|shingeki no kyojin\b/i, stem: 'Attack on Titan'},
  {pattern: /\bdemon slayer|kimetsu no yaiba\b/i, stem: 'Demon Slayer'},
  {pattern: /\bjujutsu kaisen\b/i, stem: 'Jujutsu Kaisen'},
  {pattern: /\bmy hero academia|boku no hero academia\b/i, stem: 'My Hero Academia'},
  {pattern: /\bhunter x hunter\b/i, stem: 'Hunter x Hunter'},
  {pattern: /\bsolo leveling\b/i, stem: 'Solo Leveling'},
  {pattern: /\bfullmetal alchemist\b/i, stem: 'Fullmetal Alchemist'},
  {pattern: /\bchainsaw man\b/i, stem: 'Chainsaw Man'},
  {pattern: /\bspy\s*[x×]\s*family\b/i, stem: 'SPY x FAMILY'},
  {pattern: /\bfrieren\b/i, stem: 'Frieren: Beyond Journey\'s End'},
  {pattern: /\bsteins;?\s*gate\b/i, stem: 'Steins;Gate'},
  {pattern: /\bcode geass\b/i, stem: 'Code Geass'},
  {pattern: /\bfate\//i, stem: 'Fate'},
  {pattern: /\bmonogatari\b/i, stem: 'Monogatari'},
  {pattern: /\bmob psycho\b/i, stem: 'Mob Psycho 100'},
  {pattern: /\bhaikyu+!*/i, stem: 'Haikyuu!!'},
  {pattern: /\bhigh school dxd\b/i, stem: 'High School DxD'},
  {pattern: /\beminence in shadow\b/i, stem: 'The Eminence in Shadow'},
  {pattern: /\bspider-?\s*man\b/i, stem: 'Spider-Man'},
  {pattern: /\bavengers\b/i, stem: 'The Avengers'},
  {pattern: /\bloki\b/i, stem: 'Loki'},
  {pattern: /\bbatman|the dark knight\b/i, stem: 'Batman'},
];

export function extractFranchiseStem(title: string): string {
  const clean = (title || '').trim();
  if (!clean) return 'Untitled';

  for (const rule of KNOWN_FRANCHISE_PATTERNS) {
    if (rule.pattern.test(clean)) return rule.stem;
  }

  let stem = clean
    .replace(/\s*\((?:tv|ova|ona|special|film|movie|uk|us|\d{4})\)\s*$/i, '')
    .replace(/\s*[-:]?\s*(?:season|part|cour|series|vol\.?|volume)\s*(?:\d+|[ivx]+).*$/i, '')
    .replace(/\s+(?:the\s+final\s+season|final\s+season|the\s+movie|film).*$/i, '')
    .replace(/\s+(?:ii|iii|iv|v|vi|2nd|3rd|4th)\s*$/i, '')
    .replace(/:\s*(?:brotherhood|shippuden|after story|arclight|re:?|next generations).*$/i, '')
    .trim();

  // Strip generic subtitle after ":" only if prefix has >= 2 words or >= 6 chars
  const colonIdx = stem.indexOf(':');
  if (colonIdx > 0) {
    const prefix = stem.slice(0, colonIdx).trim();
    if (prefix.length >= 6 && (prefix.includes(' ') || prefix.length >= 10)) {
      stem = prefix;
    }
  }

  return stem || clean;
}

export interface WatchlistFranchiseGroup {
  key: string;
  title: string;
  items: WatchlistEntry[];
  primaryEntry: WatchlistEntry;
  totalWatched: number;
  totalKnownEpisodes: number | null;
  completedCount: number;
  hasExpandedSeries: boolean;
}

export function buildWatchlistFranchiseGroups(
  entries: WatchlistEntry[]
): WatchlistFranchiseGroup[] {
  const buckets = new Map<string, {title: string; items: WatchlistEntry[]}>();

  for (const entry of entries) {
    const stemTitle = extractFranchiseStem(entry.title);
    const normKey = stemTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    const bucketKey = `${entry.mediaType === 'BOOK' ? 'BOOK' : 'MEDIA'}:${normKey || entry.anilistId}`;
    const existing = buckets.get(bucketKey);
    if (existing) {
      existing.items.push(entry);
      if (stemTitle.length < existing.title.length) {
        existing.title = stemTitle;
      }
    } else {
      buckets.set(bucketKey, {title: stemTitle, items: [entry]});
    }
  }

  const groups: WatchlistFranchiseGroup[] = [];
  for (const [key, group] of buckets.entries()) {
    const sortedItems = [...group.items].sort((a, b) => {
      if (a.status === 'watching' && b.status !== 'watching') return -1;
      if (b.status === 'watching' && a.status !== 'watching') return 1;
      const aIsMovie = a.format === 'MOVIE' || a.format === 'OVA' || a.format === 'SPECIAL';
      const bIsMovie = b.format === 'MOVIE' || b.format === 'OVA' || b.format === 'SPECIAL';
      if (aIsMovie !== bIsMovie) return aIsMovie ? 1 : -1;
      return a.title.localeCompare(b.title);
    });

    const primaryEntry = sortedItems[0];
    const totalWatched = sortedItems.reduce((sum, item) => sum + (item.episodesWatched || 0), 0);
    const hasAllTotals = sortedItems.every(
      (item) => typeof item.totalEpisodes === 'number' && item.totalEpisodes > 0
    );
    const sumTotals = sortedItems.reduce(
      (sum, item) =>
        sum + (typeof item.totalEpisodes === 'number' && item.totalEpisodes > 0 ? item.totalEpisodes : 0),
      0
    );
    const completedCount = sortedItems.filter((i) => i.status === 'completed').length;

    groups.push({
      key,
      title: sortedItems.length === 1 ? primaryEntry.title : group.title,
      items: sortedItems,
      primaryEntry,
      totalWatched,
      totalKnownEpisodes:
        sumTotals > 0
          ? hasAllTotals
            ? sumTotals
            : Math.max(sumTotals, totalWatched)
          : null,
      completedCount,
      hasExpandedSeries: sortedItems.length > 1,
    });
  }

  return groups;
}

export function computeSyncedEpisodeTotal(params: {
  cachedEpisodes?: number | null;
  nextAiringEpisode?: number | null;
  subEps?: number | null;
  dubEps?: number | null;
  isReleasing?: boolean;
}): number | null {
  const {cachedEpisodes, nextAiringEpisode, subEps, dubEps, isReleasing} = params;
  const releasedFromAiring =
    typeof nextAiringEpisode === 'number' && nextAiringEpisode > 1
      ? nextAiringEpisode - 1
      : 0;
  const maxVal = Math.max(
    typeof cachedEpisodes === 'number' && cachedEpisodes > 0 ? cachedEpisodes : 0,
    releasedFromAiring,
    typeof subEps === 'number' && subEps > 0 ? subEps : 0,
    typeof dubEps === 'number' && dubEps > 0 ? dubEps : 0
  );
  if (maxVal > 0) return maxVal;
  return isReleasing ? null : cachedEpisodes ?? null;
}

export const CINEMA_AUDIO_TAB_ORDER: {id: AudioTrackOption; label: string}[] = [
  {id: 'eng_dub', label: 'English'},
  {id: 'sub', label: 'Eng Sub'},
  {id: 'hindi_dub', label: 'Hindi'},
];

export function getOrderedCinemaAudioTabs(): {id: AudioTrackOption; label: string}[] {
  return CINEMA_AUDIO_TAB_ORDER;
}

export function normalizeXpTitleKey(
  title: string,
  mediaType?: MediaType | string | null,
  fallbackId?: number
): string {
  const typePrefix = (mediaType || 'ANIME').toUpperCase();
  const slug = (title || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (slug) return `${typePrefix}:${slug}`;
  return `${typePrefix}:id_${fallbackId ?? 0}`;
}

export function getXpPerUnit(mediaType?: MediaType | string | null, isMovieFormat?: boolean): number {
  const mt = (mediaType || 'ANIME').toUpperCase();
  if (isMovieFormat) return 0;
  if (mt === 'MANGA' || mt === 'BOOK') return XP_PER_CHAPTER;
  return XP_PER_EPISODE;
}

export function getCompletionBonusXp(
  mediaType?: MediaType | string | null,
  isMovieFormat?: boolean
): number {
  if (isMovieFormat) return XP_MOVIE_COMPLETION;
  return XP_SERIES_COMPLETION;
}

export function evaluateXpLedgerMutation(params: {
  ledger: XpHighWaterLedger;
  title: string;
  mediaType?: MediaType | string | null;
  anilistId: number;
  isMovieFormat?: boolean;
  nextProgress: number;
  prevStatus?: WatchStatus | null;
  nextStatus: WatchStatus;
  nowMs?: number;
}): {
  xpDelta: number;
  nextLedger: XpHighWaterLedger;
  rolledBackCompletion: boolean;
  titleKey: string;
} {
  const {
    ledger,
    title,
    mediaType,
    anilistId,
    isMovieFormat = false,
    nextProgress,
    prevStatus = null,
    nextStatus,
    nowMs = Date.now(),
  } = params;

  const titleKey = normalizeXpTitleKey(title, mediaType, anilistId);
  const highestMap = {...(ledger.highestRewardedProgress || {})};
  const awardedSet = new Set(ledger.awardedTitleKeys || []);
  const completedSet = new Set(ledger.completedRewardedKeys || []);
  const tsMap = {...(ledger.completionTimestamps || {})};

  let xpDelta = 0;
  let rolledBackCompletion = false;

  const safeNextProgress = Math.max(0, Math.round(nextProgress || 0));
  const prevHigh = Math.max(0, Math.round(highestMap[titleKey] || 0));

  if (safeNextProgress > prevHigh) {
    const unitXp = getXpPerUnit(mediaType, isMovieFormat);
    const deltaUnits = safeNextProgress - prevHigh;
    xpDelta += deltaUnits * unitXp;
    highestMap[titleKey] = safeNextProgress;
    awardedSet.add(titleKey);
  }

  const completionBonus = getCompletionBonusXp(mediaType, isMovieFormat);
  const completedBefore = completedSet.has(titleKey);

  if (nextStatus === 'completed' && !completedBefore) {
    xpDelta += completionBonus;
    completedSet.add(titleKey);
    tsMap[titleKey] = nowMs;
    awardedSet.add(titleKey);
  } else if (prevStatus === 'completed' && nextStatus !== 'completed' && completedBefore) {
    const completedAt = Number(tsMap[titleKey] || 0);
    if (completedAt > 0 && nowMs - completedAt <= COMPLETION_ROLLBACK_WINDOW_MS) {
      xpDelta -= completionBonus;
      completedSet.delete(titleKey);
      delete tsMap[titleKey];
      rolledBackCompletion = true;
    }
  }

  return {
    xpDelta,
    rolledBackCompletion,
    titleKey,
    nextLedger: {
      awardedTitleKeys: Array.from(awardedSet),
      highestRewardedProgress: highestMap,
      completedRewardedKeys: Array.from(completedSet),
      completionTimestamps: tsMap,
    },
  };
}
