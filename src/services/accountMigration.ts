import {
  CountryCode,
  MediaFormat,
  MediaStatus,
  MediaType,
  MonthlyActivityEntry,
  SuwayomiExtensionRepo,
  TriviaDailyState,
  WatchStatus,
  WatchlistEntry,
  XpLedgerEntry,
} from '../types/anime';
import {isMangaMedia} from './anilist';
import {isBookMedia, isCinemaMedia} from './mediaUtils';
import {mergeEpisodeJournals, normalizeWatchlistDedupeKey} from './part3Logic';

const VALID_MEDIA_FORMATS = new Set<MediaFormat>([
  'TV',
  'TV_SHORT',
  'MOVIE',
  'SPECIAL',
  'OVA',
  'ONA',
  'MUSIC',
  'MANGA',
  'NOVEL',
  'ONE_SHOT',
  'EPUB',
  'PDF',
  'BOOK',
]);

const VALID_MEDIA_TYPES = new Set<MediaType>(['ANIME', 'MANGA', 'CINEMA', 'BOOK']);

const VALID_MEDIA_STATUSES = new Set<MediaStatus>([
  'FINISHED',
  'RELEASING',
  'NOT_YET_RELEASED',
  'CANCELLED',
  'HIATUS',
]);

const VALID_COUNTRY_CODES = new Set<CountryCode>(['JP', 'KR', 'CN', 'TW']);

const VALID_WATCH_STATUSES = new Set<WatchStatus>([
  'watching',
  'watch_later',
  'completed',
  'dropped',
]);

function clampInt(val: unknown, min: number, max: number, fallback = min): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function toSafeStringList(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, maxLen);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function mergeStringLists(
  a: unknown,
  b: unknown,
  maxItems: number,
  maxLen: number
): string[] {
  const listA = toSafeStringList(a, maxItems, maxLen);
  const listB = toSafeStringList(b, maxItems, maxLen);
  const seen = new Set<string>(listA);
  const out = [...listA];
  for (const item of listB) {
    if (seen.has(item)) continue;
    seen.add(item);
    out.push(item);
    if (out.length >= maxItems) break;
  }
  return out;
}

function mergeWatchedEpisodeNumbers(a: unknown, b: unknown): number[] {
  const set = new Set<number>();
  for (const src of [a, b]) {
    if (!Array.isArray(src)) continue;
    for (const val of src) {
      const num = typeof val === 'number' ? val : Number(val);
      if (!Number.isFinite(num) || num < 0 || num > 20000) continue;
      set.add(Math.round(num));
    }
  }
  return Array.from(set)
    .sort((x, y) => x - y)
    .slice(0, 2000);
}

function resolveValidFormat(raw: unknown, mediaType?: MediaType): MediaFormat {
  if (typeof raw === 'string' && VALID_MEDIA_FORMATS.has(raw as MediaFormat)) {
    return raw as MediaFormat;
  }
  if (mediaType === 'MANGA') return 'MANGA';
  if (mediaType === 'BOOK') return 'BOOK';
  if (mediaType === 'CINEMA') return 'MOVIE';
  return 'TV';
}

function resolveValidMediaType(
  raw: unknown,
  anilistId: number,
  format: MediaFormat
): MediaType {
  if (typeof raw === 'string' && VALID_MEDIA_TYPES.has(raw as MediaType)) {
    return raw as MediaType;
  }
  if (isBookMedia({id: anilistId, format})) return 'BOOK';
  if (isCinemaMedia({id: anilistId})) return 'CINEMA';
  if (isMangaMedia({format})) return 'MANGA';
  return 'ANIME';
}

function resolveValidWatchStatus(raw: unknown): WatchStatus {
  if (typeof raw === 'string' && VALID_WATCH_STATUSES.has(raw as WatchStatus)) {
    return raw as WatchStatus;
  }
  return 'watching';
}

function sanitizeHttpUrl(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  const clean = raw.trim().slice(0, maxLen);
  return /^https?:\/\/.+/.test(clean) ? clean : '';
}

function mergeSingleEntry(
  existing: WatchlistEntry | undefined,
  source: WatchlistEntry,
  targetUid: string
): WatchlistEntry {
  const anilistId = Math.round(Number(existing?.anilistId ?? source.anilistId));
  const rawFormat = existing?.format ?? source.format;
  const rawMediaType = existing?.mediaType ?? source.mediaType;
  const preliminaryMediaType =
    typeof rawMediaType === 'string' && VALID_MEDIA_TYPES.has(rawMediaType)
      ? rawMediaType
      : undefined;
  const format = resolveValidFormat(rawFormat, preliminaryMediaType);
  const mediaType = resolveValidMediaType(rawMediaType, anilistId, format);

  const rawMediaStatus = existing?.mediaStatus ?? source.mediaStatus ?? null;
  const mediaStatus =
    typeof rawMediaStatus === 'string' && VALID_MEDIA_STATUSES.has(rawMediaStatus as MediaStatus)
      ? (rawMediaStatus as MediaStatus)
      : null;
  const isReleasing = mediaStatus === 'RELEASING';

  const existingTotal =
    typeof existing?.totalEpisodes === 'number' && Number.isFinite(existing.totalEpisodes)
      ? clampInt(existing.totalEpisodes, 0, 20000)
      : null;
  const sourceTotal =
    typeof source.totalEpisodes === 'number' && Number.isFinite(source.totalEpisodes)
      ? clampInt(source.totalEpisodes, 0, 20000)
      : null;
  const totalEpisodes =
    existingTotal !== null && sourceTotal !== null
      ? Math.max(existingTotal, sourceTotal)
      : existingTotal ?? sourceTotal;

  const existingStatus = existing ? resolveValidWatchStatus(existing.status) : null;
  const sourceStatus = resolveValidWatchStatus(source.status);

  let status: WatchStatus;
  if (!isReleasing && (existingStatus === 'completed' || sourceStatus === 'completed')) {
    status = 'completed';
  } else if (existingStatus === 'watching' || sourceStatus === 'watching') {
    status = 'watching';
  } else if (existingStatus === 'watch_later' || sourceStatus === 'watch_later') {
    status = 'watch_later';
  } else {
    status = existingStatus ?? sourceStatus;
  }
  if (isReleasing && status === 'completed') {
    status = 'watching';
  }

  let episodesWatched = Math.max(
    clampInt(existing?.episodesWatched ?? 0, 0, 20000),
    clampInt(source.episodesWatched ?? 0, 0, 20000)
  );
  if (status === 'completed' && totalEpisodes && totalEpisodes > 0 && !isReleasing) {
    episodesWatched = Math.max(episodesWatched, totalEpisodes);
  }
  episodesWatched = clampInt(episodesWatched, 0, 20000);

  const watchedEpisodeNumbers = mergeWatchedEpisodeNumbers(
    existing?.watchedEpisodeNumbers,
    source.watchedEpisodeNumbers
  );

  const rawRating = existing?.rating ?? source.rating ?? null;
  const rating =
    typeof rawRating === 'number' && Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 10
      ? clampInt(rawRating, 1, 10)
      : null;

  const title = (
    (existing?.title || '').trim() ||
    (source.title || '').trim() ||
    `Title #${anilistId}`
  ).slice(0, 240);

  const coverImage = (
    (existing?.coverImage || '').trim() ||
    (source.coverImage || '').trim()
  ).slice(0, 500);

  const rawOrigin = existing?.countryOfOrigin ?? source.countryOfOrigin;
  const countryOfOrigin =
    typeof rawOrigin === 'string' && VALID_COUNTRY_CODES.has(rawOrigin as CountryCode)
      ? (rawOrigin as CountryCode)
      : undefined;

  const genres = mergeStringLists(existing?.genres, source.genres, 10, 40);
  const customTags = mergeStringLists(existing?.customTags, source.customTags, 15, 32);
  const episodeJournal = mergeEpisodeJournals([
    existing?.episodeJournal,
    source.episodeJournal,
  ]).slice(0, 100);

  const notes = (
    (existing?.notes || '').trim() ||
    (source.notes || '').trim()
  ).slice(0, 500);

  const lastUsedSiteName = (
    (existing?.lastUsedSiteName || '').trim() ||
    (source.lastUsedSiteName || '').trim()
  ).slice(0, 100);

  const lastUsedSiteUrl =
    sanitizeHttpUrl(existing?.lastUsedSiteUrl, 1000) ||
    sanitizeHttpUrl(source.lastUsedSiteUrl, 1000);

  const normalizedKey = (
    existing?.normalizedKey ||
    source.normalizedKey ||
    normalizeWatchlistDedupeKey(title, format, mediaType)
  ).slice(0, 240);

  const malId = existing?.malId ?? source.malId ?? null;
  const tmdbId = existing?.tmdbId ?? source.tmdbId ?? null;
  const imdbId = existing?.imdbId ?? source.imdbId ?? null;
  const imdbRating = existing?.imdbRating ?? source.imdbRating ?? null;
  const seasonsCount = existing?.seasonsCount ?? source.seasonsCount ?? null;
  const runtimeMinutes = existing?.runtimeMinutes ?? source.runtimeMinutes ?? null;

  return {
    uid: targetUid,
    anilistId,
    ...(typeof malId === 'number' && Number.isFinite(malId) && malId > 0
      ? {malId: Math.round(malId)}
      : {}),
    ...(typeof tmdbId === 'number' && Number.isFinite(tmdbId) && tmdbId > 0
      ? {tmdbId: Math.round(tmdbId)}
      : {}),
    ...(typeof imdbId === 'string' && imdbId.trim() ? {imdbId: imdbId.trim().slice(0, 24)} : {}),
    ...(typeof imdbRating === 'number' &&
    Number.isFinite(imdbRating) &&
    imdbRating >= 0 &&
    imdbRating <= 10
      ? {imdbRating: Math.round(imdbRating * 10) / 10}
      : {}),
    ...(typeof seasonsCount === 'number' && Number.isFinite(seasonsCount) && seasonsCount >= 0
      ? {seasonsCount: clampInt(seasonsCount, 0, 200)}
      : {}),
    ...(typeof runtimeMinutes === 'number' && Number.isFinite(runtimeMinutes) && runtimeMinutes >= 0
      ? {runtimeMinutes: clampInt(runtimeMinutes, 0, 2000)}
      : {}),
    title,
    ...(coverImage ? {coverImage} : {}),
    format,
    mediaType,
    ...(mediaStatus ? {mediaStatus} : {}),
    ...(countryOfOrigin ? {countryOfOrigin} : {}),
    ...(totalEpisodes !== null ? {totalEpisodes} : {}),
    status,
    episodesWatched,
    watchedEpisodeNumbers,
    ...(rating !== null ? {rating} : {}),
    mustWatch: Boolean(existing?.mustWatch || source.mustWatch),
    ...(existing?.completionXpAwarded || source.completionXpAwarded || status === 'completed'
      ? {completionXpAwarded: true}
      : {}),
    genres,
    customTags,
    ...(lastUsedSiteName ? {lastUsedSiteName} : {}),
    ...(lastUsedSiteUrl ? {lastUsedSiteUrl} : {}),
    ...(notes ? {notes} : {}),
    ...(normalizedKey ? {normalizedKey} : {}),
    ...(episodeJournal.length > 0 ? {episodeJournal} : {}),
    updatedAt: Date.now(),
  };
}

export interface WatchlistMigrationMergeResult {
  mergedMap: Record<number, WatchlistEntry>;
  entriesToWrite: WatchlistEntry[];
  importedTitles: number;
  importedManga: number;
}

export function mergeMigratedWatchlistEntries(params: {
  targetUid: string;
  existingMap: Record<number, WatchlistEntry>;
  sourceEntries: WatchlistEntry[];
}): WatchlistMigrationMergeResult {
  const {targetUid, existingMap, sourceEntries} = params;
  const mergedMap: Record<number, WatchlistEntry> = {...existingMap};
  const entriesToWriteMap = new Map<number, WatchlistEntry>();
  const countedIds = new Set<number>();
  let importedManga = 0;

  for (const rawSource of sourceEntries) {
    if (!rawSource || typeof rawSource !== 'object') continue;
    const rawId = Number(rawSource.anilistId);
    if (!Number.isFinite(rawId) || rawId <= 0) continue;
    const anilistId = Math.round(rawId);

    const existing = mergedMap[anilistId];
    const merged = mergeSingleEntry(existing, {...rawSource, anilistId}, targetUid);
    mergedMap[anilistId] = merged;
    entriesToWriteMap.set(anilistId, merged);

    if (!countedIds.has(anilistId)) {
      countedIds.add(anilistId);
      const isBook = isBookMedia({
        id: anilistId,
        type: merged.mediaType,
        format: merged.format,
      });
      const isManga =
        !isBook && isMangaMedia({type: merged.mediaType, format: merged.format});
      if (isManga) {
        importedManga += 1;
      }
    }
  }

  return {
    mergedMap,
    entriesToWrite: Array.from(entriesToWriteMap.values()),
    importedTitles: countedIds.size,
    importedManga,
  };
}

/**
 * Produces a strictly rule-compliant WatchlistEntry payload matching `isValidWatchlistEntry` in `firestore.rules`.
 */
export function buildFirestoreWatchlistDocPayload(
  entry: WatchlistEntry,
  targetUid: string,
  updatedAtValue: unknown
): Record<string, unknown> {
  const anilistId = Math.max(1, Math.round(Number(entry.anilistId) || 1));
  const format = resolveValidFormat(entry.format, entry.mediaType);
  const mediaType = resolveValidMediaType(entry.mediaType, anilistId, format);
  const status = resolveValidWatchStatus(entry.status);
  const title = (String(entry.title || '').trim() || `Title #${anilistId}`).slice(0, 240);
  const episodesWatched = clampInt(entry.episodesWatched, 0, 20000);

  const payload: Record<string, unknown> = {
    uid: targetUid,
    anilistId,
    title,
    format,
    mediaType,
    status,
    episodesWatched,
    mustWatch: Boolean(entry.mustWatch),
    updatedAt: updatedAtValue,
  };

  if (typeof entry.malId === 'number' && Number.isFinite(entry.malId) && entry.malId > 0) {
    payload.malId = Math.round(entry.malId);
  }
  if (typeof entry.tmdbId === 'number' && Number.isFinite(entry.tmdbId) && entry.tmdbId > 0) {
    payload.tmdbId = Math.round(entry.tmdbId);
  }
  if (typeof entry.imdbId === 'string' && entry.imdbId.trim()) {
    payload.imdbId = entry.imdbId.trim().slice(0, 24);
  }
  if (
    typeof entry.imdbRating === 'number' &&
    Number.isFinite(entry.imdbRating) &&
    entry.imdbRating >= 0 &&
    entry.imdbRating <= 10
  ) {
    payload.imdbRating = Math.round(entry.imdbRating * 10) / 10;
  }
  if (
    typeof entry.seasonsCount === 'number' &&
    Number.isFinite(entry.seasonsCount) &&
    entry.seasonsCount >= 0
  ) {
    payload.seasonsCount = clampInt(entry.seasonsCount, 0, 200);
  }
  if (
    typeof entry.runtimeMinutes === 'number' &&
    Number.isFinite(entry.runtimeMinutes) &&
    entry.runtimeMinutes >= 0
  ) {
    payload.runtimeMinutes = clampInt(entry.runtimeMinutes, 0, 2000);
  }
  if (typeof entry.coverImage === 'string' && entry.coverImage.trim()) {
    payload.coverImage = entry.coverImage.trim().slice(0, 500);
  }
  if (
    typeof entry.mediaStatus === 'string' &&
    VALID_MEDIA_STATUSES.has(entry.mediaStatus as MediaStatus)
  ) {
    payload.mediaStatus = entry.mediaStatus;
  }
  if (
    typeof entry.countryOfOrigin === 'string' &&
    VALID_COUNTRY_CODES.has(entry.countryOfOrigin as CountryCode)
  ) {
    payload.countryOfOrigin = entry.countryOfOrigin;
  }
  if (
    typeof entry.totalEpisodes === 'number' &&
    Number.isFinite(entry.totalEpisodes) &&
    entry.totalEpisodes >= 0
  ) {
    payload.totalEpisodes = clampInt(entry.totalEpisodes, 0, 20000);
  }
  if (Array.isArray(entry.watchedEpisodeNumbers)) {
    const cleanNums = mergeWatchedEpisodeNumbers(entry.watchedEpisodeNumbers, []);
    if (cleanNums.length > 0) {
      payload.watchedEpisodeNumbers = cleanNums;
    }
  }
  if (
    typeof entry.rating === 'number' &&
    Number.isFinite(entry.rating) &&
    entry.rating >= 1 &&
    entry.rating <= 10
  ) {
    payload.rating = clampInt(entry.rating, 1, 10);
  }
  if (entry.completionXpAwarded === true) {
    payload.completionXpAwarded = true;
  }
  const genres = toSafeStringList(entry.genres, 10, 40);
  if (genres.length > 0) {
    payload.genres = genres;
  }
  const customTags = toSafeStringList(entry.customTags, 15, 32);
  if (customTags.length > 0) {
    payload.customTags = customTags;
  }
  if (typeof entry.lastUsedSiteName === 'string' && entry.lastUsedSiteName.trim()) {
    payload.lastUsedSiteName = entry.lastUsedSiteName.trim().slice(0, 100);
  }
  const safeSiteUrl = sanitizeHttpUrl(entry.lastUsedSiteUrl, 1000);
  if (safeSiteUrl) {
    payload.lastUsedSiteUrl = safeSiteUrl;
  }
  if (typeof entry.notes === 'string' && entry.notes.trim()) {
    payload.notes = entry.notes.trim().slice(0, 500);
  }
  if (typeof entry.normalizedKey === 'string' && entry.normalizedKey.trim()) {
    payload.normalizedKey = entry.normalizedKey.trim().slice(0, 240);
  }
  if (Array.isArray(entry.episodeJournal) && entry.episodeJournal.length > 0) {
    const journal = mergeEpisodeJournals([entry.episodeJournal])
      .slice(0, 100)
      .map((j) => ({
        ep: Number(j.ep),
        text: String(j.text || '').slice(0, 300),
        updatedAt: Number(j.updatedAt || Date.now()),
      }));
    if (journal.length > 0) {
      payload.episodeJournal = journal;
    }
  }

  return payload;
}

export function mergeMigratedMonthlyActivity(
  currentMap: Record<string, MonthlyActivityEntry> | undefined,
  sourceMap: unknown
): Record<string, MonthlyActivityEntry> {
  const combined: Record<string, MonthlyActivityEntry> = {};

  const ingest = (raw: unknown) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    for (const [monthKey, val] of Object.entries(raw as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}$/.test(monthKey) || !val || typeof val !== 'object') continue;
      const item = val as Partial<MonthlyActivityEntry>;
      const prev = combined[monthKey] || {
        episodes: 0,
        chapters: 0,
        movies: 0,
        completedIds: [],
      };
      const completedSet = new Set<number>(prev.completedIds);
      if (Array.isArray(item.completedIds)) {
        for (const id of item.completedIds) {
          const n = Number(id);
          if (Number.isFinite(n) && n > 0) completedSet.add(Math.round(n));
        }
      }
      combined[monthKey] = {
        episodes: Math.max(0, prev.episodes + clampInt(item.episodes ?? 0, 0, 100000)),
        chapters: Math.max(0, prev.chapters + clampInt(item.chapters ?? 0, 0, 100000)),
        movies: Math.max(0, prev.movies + clampInt(item.movies ?? 0, 0, 100000)),
        completedIds: Array.from(completedSet).slice(-250),
      };
    }
  };

  ingest(currentMap);
  ingest(sourceMap);

  const sortedKeys = Object.keys(combined).sort().slice(-6);
  const pruned: Record<string, MonthlyActivityEntry> = {};
  for (const key of sortedKeys) {
    pruned[key] = combined[key];
  }
  return pruned;
}

function parseHiddenSites(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return toSafeStringList(raw, 200, 120);
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([site]) => site.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 200);
  }
  return [];
}

export interface MigratableAppSettingsShape {
  extensionRepos: SuwayomiExtensionRepo[];
  installedExtPkgs: string[];
  optionalTmdbKey: string;
  optionalOmdbKey: string;
  xpLedger: Record<string, XpLedgerEntry>;
  triviaDaily: TriviaDailyState;
  monthlyActivity: Record<string, MonthlyActivityEntry>;
  hiddenStreamSites: string[];
  onboardingDone: boolean;
  awardedTitleKeys: string[];
  highestRewardedProgress: Record<string, number>;
  completedRewardedKeys: string[];
  completionTimestamps: Record<string, number>;
}

export function mergeMigratedAppSettings<T extends MigratableAppSettingsShape>(
  current: T,
  sourceRaw: Record<string, unknown> | null | undefined
): T {
  if (!sourceRaw || typeof sourceRaw !== 'object') {
    return current;
  }

  // Merge extension repos deduplicated by normalized URL
  const repoMap = new Map<string, SuwayomiExtensionRepo>();
  for (const r of current.extensionRepos || []) {
    if (r?.url) repoMap.set(r.url, r);
  }
  if (Array.isArray(sourceRaw.extensionRepos)) {
    for (const rawRepo of sourceRaw.extensionRepos) {
      if (!rawRepo || typeof rawRepo !== 'object') continue;
      const r = rawRepo as Partial<SuwayomiExtensionRepo>;
      const url = sanitizeHttpUrl(r.url, 300);
      if (!url || repoMap.has(url)) continue;
      repoMap.set(url, {
        id: typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 60) : `repo-${repoMap.size}`,
        name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 60) : 'Imported Repo',
        url,
        ...(r.isDefault ? {isDefault: true} : {}),
      });
    }
  }
  const extensionRepos = Array.from(repoMap.values()).slice(0, 25);

  const installedExtPkgs = mergeStringLists(
    current.installedExtPkgs,
    sourceRaw.installedExtPkgs,
    200,
    200
  );

  const hiddenStreamSites = mergeStringLists(
    current.hiddenStreamSites,
    parseHiddenSites(sourceRaw.hiddenStreamSites),
    200,
    120
  );

  const monthlyActivity = mergeMigratedMonthlyActivity(
    current.monthlyActivity,
    sourceRaw.monthlyActivity
  );

  const awardedTitleKeys = mergeStringLists(
    current.awardedTitleKeys,
    sourceRaw.awardedTitleKeys,
    5000,
    240
  );

  const completedRewardedKeys = mergeStringLists(
    current.completedRewardedKeys,
    sourceRaw.completedRewardedKeys,
    5000,
    240
  );

  const highestRewardedProgress: Record<string, number> = {
    ...(current.highestRewardedProgress || {}),
  };
  if (sourceRaw.highestRewardedProgress && typeof sourceRaw.highestRewardedProgress === 'object') {
    for (const [k, v] of Object.entries(sourceRaw.highestRewardedProgress as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const num = Number(v);
      if (!Number.isFinite(num) || num < 0) continue;
      highestRewardedProgress[k] = Math.max(highestRewardedProgress[k] || 0, Math.round(num));
    }
  }

  const completionTimestamps: Record<string, number> = {
    ...(current.completionTimestamps || {}),
  };
  if (sourceRaw.completionTimestamps && typeof sourceRaw.completionTimestamps === 'object') {
    for (const [k, v] of Object.entries(sourceRaw.completionTimestamps as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const num = Number(v);
      if (!Number.isFinite(num) || num <= 0) continue;
      completionTimestamps[k] = completionTimestamps[k]
        ? Math.min(completionTimestamps[k], Math.round(num))
        : Math.round(num);
    }
  }

  let triviaDaily = current.triviaDaily || {dateKey: '', completedRuns: 0, xpEarnedToday: 0};
  if (sourceRaw.triviaDaily && typeof sourceRaw.triviaDaily === 'object') {
    const srcTrivia = sourceRaw.triviaDaily as Partial<TriviaDailyState>;
    const srcDate = typeof srcTrivia.dateKey === 'string' ? srcTrivia.dateKey : '';
    if (srcDate && srcDate === triviaDaily.dateKey) {
      triviaDaily = {
        dateKey: triviaDaily.dateKey,
        completedRuns: Math.max(
          triviaDaily.completedRuns || 0,
          clampInt(srcTrivia.completedRuns ?? 0, 0, 50)
        ),
        xpEarnedToday: Math.max(
          triviaDaily.xpEarnedToday || 0,
          clampInt(srcTrivia.xpEarnedToday ?? 0, 0, 500)
        ),
      };
    } else if (srcDate && (!triviaDaily.dateKey || srcDate > triviaDaily.dateKey)) {
      triviaDaily = {
        dateKey: srcDate,
        completedRuns: clampInt(srcTrivia.completedRuns ?? 0, 0, 50),
        xpEarnedToday: clampInt(srcTrivia.xpEarnedToday ?? 0, 0, 500),
      };
    }
  }

  return {
    ...current,
    extensionRepos,
    installedExtPkgs,
    hiddenStreamSites,
    monthlyActivity,
    awardedTitleKeys,
    highestRewardedProgress,
    completedRewardedKeys,
    completionTimestamps,
    triviaDaily,
    optionalTmdbKey:
      current.optionalTmdbKey ||
      (typeof sourceRaw.optionalTmdbKey === 'string' ? sourceRaw.optionalTmdbKey.slice(0, 256) : ''),
    optionalOmdbKey:
      current.optionalOmdbKey ||
      (typeof sourceRaw.optionalOmdbKey === 'string' ? sourceRaw.optionalOmdbKey.slice(0, 128) : ''),
    onboardingDone: Boolean(current.onboardingDone || sourceRaw.onboardingDone),
  };
}
