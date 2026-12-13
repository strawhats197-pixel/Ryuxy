import type {
  ArenaHighScore,
  CustomList,
  DirectLink,
  SeasonalRankName,
  StaffRole,
  UserPreferences,
  WatchlistEntry,
} from '../types/anime';

export const SEASONAL_RANK_ORDER: SeasonalRankName[] = [
  'Spark',
  'Ember',
  'Flame',
  'Nova',
  'Eclipse',
  'Celestial',
  'Transcendent',
];

export type LeaderboardCategory = 'all' | 'anime' | 'manga' | 'books' | 'cinema' | 'arena';
export type LeaderboardScope = 'friends' | 'global';
export type LeaderboardTimeframe = 'seasonal' | 'alltime';
export type GlobalBadgeCategory = 'overall' | 'anime' | 'manga' | 'books' | 'cinema' | 'arena';
export type CoatMode = 'rank' | 'role';
export type CanonicalUserRole = 'monarch' | 'sentinel' | 'member';

export interface EffectiveRoleOptions {
  isOwner?: boolean;
  isAdmin?: boolean;
  sentinelUids?: readonly string[] | null;
  staffSettings?: {
    sentinelUid?: string;
    sentinelUids?: readonly string[];
  } | null;
}

export function getEffectiveUserRole(
  uid?: string | null,
  rawRole?: StaffRole | string | null,
  options?: EffectiveRoleOptions
): CanonicalUserRole {
  const normalized = (rawRole || '').trim().toLowerCase();
  if (options?.isOwner === true || normalized === 'owner' || normalized === 'monarch') {
    return 'monarch';
  }
  if (
    options?.isAdmin === true ||
    normalized === 'admin' ||
    normalized === 'sentinel' ||
    (Boolean(uid) && Boolean(options?.sentinelUids?.includes(uid as string))) ||
    (Boolean(uid) && options?.staffSettings?.sentinelUid === uid) ||
    (Boolean(uid) && Boolean(options?.staffSettings?.sentinelUids?.includes(uid as string)))
  ) {
    return 'sentinel';
  }
  return 'member';
}

export interface GlobalPrestigeBadge {
  category: GlobalBadgeCategory;
  label: string;
  rank: 1 | 2 | 3 | 4 | 5;
}

export interface CategoryBreakdownStats {
  animeXp: number;
  mangaXp: number;
  booksXp: number;
  cinemaXp: number;
  arenaXp: number;
  episodesCount: number;
  chaptersCount: number;
  booksCount: number;
  cinemaCount: number;
  arenaWins: number;
  astralRank: SeasonalRankName;
}

export interface LeaderboardParticipantInput {
  uid: string;
  displayName: string;
  username?: string;
  avatar?: string;
  photoURL?: string;
  role?: StaffRole;
  seasonalXP?: number;
  lifetimeXP?: number;
  xp?: number;
  animeXp?: number;
  mangaXp?: number;
  booksXp?: number;
  cinemaXp?: number;
  arenaXp?: number;
  episodesWatched?: number;
  chaptersRead?: number;
  booksCount?: number;
  moviesWatched?: number;
  episodesCount?: number;
  chaptersCount?: number;
  cinemaCount?: number;
  completedCount?: number;
  arenaWins?: number;
  astralRank?: string;
  rankTitle?: string;
  level?: number;
  dailyStreak?: number;
  streak?: number;
  deleted?: boolean;
  isDeleted?: boolean;
  featuredTop5Categories?: string[];
  watchlistItems?: {
    mediaType?: string;
    format?: string;
    status?: string;
    episodesWatched?: number;
  }[];
}

export interface RankedLeaderboardEntry {
  uid: string;
  displayName: string;
  username?: string;
  avatar?: string;
  role: StaffRole;
  score: number;
  lifetimeXP: number;
  seasonalXP: number;
  animeXp: number;
  mangaXp: number;
  booksXp: number;
  cinemaXp: number;
  arenaXp: number;
  episodesCount: number;
  chaptersCount: number;
  booksCount: number;
  cinemaCount: number;
  completedCount: number;
  arenaWins: number;
  astralRank: SeasonalRankName;
  level: number;
  dailyStreak: number;
  rank: number;
}

export interface AppCoatingTokens {
  active: boolean;
  source: 'none' | 'monarch' | 'sentinel' | SeasonalRankName;
  primary: string;
  secondary: string;
  glow: string;
  surfaceTint: string;
}

export interface OnboardingEvalInput {
  isAuthResolved: boolean;
  isCloudProfileSynced: boolean;
  hasCompletedOnboarding: boolean;
  dismissedLocally: boolean;
  autostartBypass?: boolean;
}

export interface FullVaultBackupData {
  version: number;
  exportedAt: string;
  appVersion: string;
  watchlist: WatchlistEntry[];
  customLists: CustomList[];
  customLinks?: DirectLink[];
  hiddenSiteNames?: string[];
  bookProgress?: Record<
    string,
    {
      bookKey: string;
      title: string;
      lastCfi?: string;
      lastPage?: number;
      totalPages?: number;
      updatedAt: number;
    }
  >;
  preferences?: Partial<UserPreferences> & {
    appCoatEnabled?: boolean;
    coatMode?: CoatMode;
  };
  xpStats?: {
    lifetimeXP?: number;
    seasonalXP?: number;
    dailyStreak?: number;
    lastCelebratedRank?: SeasonalRankName;
    lastCelebratedMilestoneLevel?: number;
  };
  friendIds?: string[];
  mangaExtensions?: Array<{
    id?: string;
    name: string;
    urlTemplate: string;
    enabled?: boolean;
  }>;
}

export function isSafeBackupUrl(raw: unknown, allowTelegram = true): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    if (proto === 'http:' || proto === 'https:') return true;
    if (allowTelegram && proto === 'tg:') return true;
    return false;
  } catch {
    return false;
  }
}

export function sanitizeBackupUrl(raw: unknown, allowTelegram = true): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!isSafeBackupUrl(trimmed, allowTelegram)) return undefined;
  return trimmed;
}

export function normalizeVersionLabelPure(version: string, fallback = 'v3.3.3'): string {
  const clean = (version || '').trim().replace(/^v/i, '');
  if (!clean) return fallback;
  return `v${clean}`;
}

export function compareSemverPure(latestTag: string, currentTag: string): number {
  const parse = (raw: string) => {
    const cleaned = (raw || '').trim().replace(/^v/i, '').split('+')[0];
    const dashIdx = cleaned.indexOf('-');
    const coreStr = dashIdx >= 0 ? cleaned.slice(0, dashIdx) : cleaned;
    const preStr = dashIdx >= 0 ? cleaned.slice(dashIdx + 1) : '';
    const core = coreStr.split('.').map((n) => {
      const parsed = parseInt(n, 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    });
    const pre = preStr
      ? preStr.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part.toLowerCase()))
      : [];
    return {core, pre};
  };

  const a = parse(latestTag);
  const b = parse(currentTag);
  const len = Math.max(a.core.length, b.core.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = a.core[i] ?? 0;
    const vb = b.core[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }

  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;

  const preLen = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < preLen; i += 1) {
    const pa = a.pre[i];
    const pb = b.pre[i];
    if (pa === undefined) return -1;
    if (pb === undefined) return 1;
    if (pa === pb) continue;
    if (typeof pa === 'number' && typeof pb === 'number') {
      return pa > pb ? 1 : -1;
    }
    if (typeof pa === 'number') return -1;
    if (typeof pb === 'number') return 1;
    return pa > pb ? 1 : -1;
  }
  return 0;
}

/**
 * Native CapApp.getInfo().version ALWAYS takes precedence over baked bundleVersion
 * whenever it is a valid non-placeholder SemVer tag (not 1.0 / 1.0.0).
 */
export function resolveInstalledSemver(
  nativeVersion: string | null | undefined,
  bundleVersion: string,
  fallback = 'v3.3.3'
): string {
  const normalizedBundle = normalizeVersionLabelPure(bundleVersion, fallback);
  const rawNative = (nativeVersion || '').trim();
  if (!rawNative) return normalizedBundle;
  const cleanCore = rawNative.replace(/^v/i, '').split('+')[0].trim();
  const isPlaceholder =
    cleanCore === '1.0' ||
    cleanCore === '1.0.0' ||
    cleanCore === '0.0.0' ||
    !/^\d+\.\d+\.\d+(?:[-][0-9A-Za-z.-]+)?$/.test(cleanCore);
  if (isPlaceholder) {
    return normalizedBundle;
  }
  return `v${cleanCore}`;
}

export function isRemoteReleaseNewer(remoteTag: string, installedVersion: string): boolean {
  if (!remoteTag || !installedVersion) return false;
  return compareSemverPure(remoteTag, installedVersion) > 0;
}

export function getSeasonalRankIndex(rank: string | null | undefined): number {
  if (!rank) return -1;
  const normalized = rank.trim().toLowerCase();
  return SEASONAL_RANK_ORDER.findIndex((tier) => tier.toLowerCase() === normalized);
}

export function normalizeSeasonalRankName(rank: string | null | undefined): SeasonalRankName {
  const idx = getSeasonalRankIndex(rank);
  return idx >= 0 ? SEASONAL_RANK_ORDER[idx] : 'Spark';
}

export function computeRankFromSeasonalXpPure(seasonalXP: number): SeasonalRankName {
  const xp = Math.max(0, Math.floor(seasonalXP ?? 0));
  if (xp >= 15000) return 'Transcendent';
  if (xp >= 11200) return 'Celestial';
  if (xp >= 7800) return 'Eclipse';
  if (xp >= 4800) return 'Nova';
  if (xp >= 2500) return 'Flame';
  if (xp >= 1000) return 'Ember';
  return 'Spark';
}

const PURE_LIFETIME_THRESHOLDS = [
  0, 150, 400, 750, 1200, 1750, 2400, 3150, 4000, 4950, 6000, 7150, 8400, 9750, 11250,
] as const;

export function computePureLifetimeLevel(lifetimeXP: number): number {
  const xp = Math.max(0, Math.floor(lifetimeXP || 0));
  if (xp < 11250) {
    let level = 1;
    for (let i = PURE_LIFETIME_THRESHOLDS.length - 1; i >= 0; i -= 1) {
      if (xp >= PURE_LIFETIME_THRESHOLDS[i]) {
        level = i + 1;
        break;
      }
    }
    return level;
  }
  let level = 15;
  const cumulative = (lvl: number) => {
    if (lvl <= 15) return PURE_LIFETIME_THRESHOLDS[lvl - 1];
    const k = lvl - 15;
    return 11250 + 1500 * k + 100 * k * (k + 1);
  };
  while (cumulative(level + 1) <= xp && level < 10000) {
    level += 1;
  }
  return level;
}

export function resolveInitialCelebratedRank(
  persistedRank: string | null | undefined,
  _currentRank?: SeasonalRankName
): SeasonalRankName {
  const idx = getSeasonalRankIndex(persistedRank);
  if (idx >= 0) return SEASONAL_RANK_ORDER[idx];
  return 'Spark';
}

export function resolveEffectiveCelebratedRank(
  localStorageRank: string | null | undefined,
  cloudRank: string | null | undefined
): SeasonalRankName {
  const localIdx = getSeasonalRankIndex(localStorageRank);
  if (localIdx >= 0) return SEASONAL_RANK_ORDER[localIdx];
  const cloudIdx = getSeasonalRankIndex(cloudRank);
  if (cloudIdx >= 0) return SEASONAL_RANK_ORDER[cloudIdx];
  return 'Spark';
}

export function shouldTriggerRankCeremony(
  prevCelebratedRank: string | null | undefined,
  currentRank: SeasonalRankName
): boolean {
  const prevIdx = getSeasonalRankIndex(prevCelebratedRank ?? 'Spark');
  const currIdx = getSeasonalRankIndex(currentRank);
  if (prevIdx < 0 || currIdx <= 0) return false;
  return currIdx > prevIdx;
}

export function normalizeDecadeFloor(level: number | null | undefined): number {
  if (typeof level !== 'number' || !Number.isFinite(level) || level < 10) return 0;
  return Math.floor(level / 10) * 10;
}

export function resolveInitialCelebratedMilestoneLevel(
  persistedLevel: number | null | undefined,
  currentLevel: number
): number {
  if (typeof persistedLevel === 'number' && Number.isFinite(persistedLevel) && persistedLevel >= 0) {
    return normalizeDecadeFloor(persistedLevel);
  }
  return normalizeDecadeFloor(currentLevel);
}

/**
 * Triggers exclusively when lifetime level crosses into a new multiple of 10
 * (10, 20, 30, 40, ...) that has not yet been celebrated.
 * Never fires for intermediate levels (1-9, 11-19, 21-29, 31-39, ...).
 */
export function shouldTriggerDecadeMilestone(
  prevCelebratedMilestone: number | null | undefined,
  currentLevel: number
): number | null {
  if (typeof prevCelebratedMilestone !== 'number' || !Number.isFinite(prevCelebratedMilestone) || prevCelebratedMilestone < 0) {
    return null;
  }
  const currentDecade = normalizeDecadeFloor(currentLevel);
  const prevDecade = normalizeDecadeFloor(prevCelebratedMilestone);
  if (currentDecade < 10) return null;
  return currentDecade > prevDecade ? currentDecade : null;
}

export function computeCategoryBreakdown(
  watchlistEntries: Pick<
    WatchlistEntry,
    'mediaType' | 'format' | 'status' | 'episodesWatched' | 'seasonsCount' | 'completionXpAwarded'
  >[],
  arenaScores: Pick<ArenaHighScore, 'score' | 'xpEarned' | 'correctCount' | 'totalQuestions'>[] = [],
  options?: {seasonalXP?: number; existingArenaXp?: number; existingArenaWins?: number}
): CategoryBreakdownStats {
  let animeXp = 0;
  let mangaXp = 0;
  let booksXp = 0;
  let cinemaXp = 0;
  let episodesCount = 0;
  let chaptersCount = 0;
  let booksCount = 0;
  let cinemaCount = 0;

  for (const item of watchlistEntries) {
    const format = item.format;
    const mediaType = item.mediaType;
    const progress = Math.max(0, Math.floor(item.episodesWatched || 0));
    const completed = item.status === 'completed';

    if (mediaType === 'BOOK' || format === 'BOOK' || format === 'EPUB' || format === 'PDF') {
      if (completed || progress > 0) booksCount += completed ? 1 : 0;
      booksXp += progress * 20 + (completed ? 100 : 0);
    } else if (mediaType === 'MANGA' || format === 'MANGA' || format === 'NOVEL' || format === 'ONE_SHOT') {
      chaptersCount += progress;
      mangaXp += progress * 20 + (completed ? 100 : 0);
    } else if (mediaType === 'CINEMA') {
      cinemaCount += completed ? 1 : progress > 0 ? 1 : 0;
      const isMovie = format === 'MOVIE';
      cinemaXp += isMovie ? (completed ? 40 : 0) : progress * 15 + (completed ? 100 : 0);
    } else {
      const isMovie = format === 'MOVIE';
      if (isMovie) {
        animeXp += completed ? 40 : 0;
      } else {
        episodesCount += progress;
        animeXp += progress * 15 + (completed ? 100 : 0);
      }
    }
  }

  let arenaXpFromScores = 0;
  let arenaWinsFromScores = 0;
  for (const s of arenaScores) {
    arenaXpFromScores += Math.max(0, Math.round(s.xpEarned ?? (s.score || 0) / 10));
    if ((s.correctCount || 0) > 0 && (s.totalQuestions || 0) > 0 && s.correctCount >= Math.ceil(s.totalQuestions * 0.6)) {
      arenaWinsFromScores += 1;
    }
  }

  const arenaXp = Math.max(arenaXpFromScores, Math.max(0, Math.round(options?.existingArenaXp || 0)));
  const arenaWins = Math.max(arenaWinsFromScores, Math.max(0, Math.round(options?.existingArenaWins || 0)));
  const totalSeasonal =
    typeof options?.seasonalXP === 'number'
      ? Math.max(0, options.seasonalXP)
      : animeXp + mangaXp + booksXp + cinemaXp + arenaXp;

  return {
    animeXp,
    mangaXp,
    booksXp,
    cinemaXp,
    arenaXp,
    episodesCount,
    chaptersCount,
    booksCount,
    cinemaCount,
    arenaWins,
    astralRank: computeRankFromSeasonalXpPure(totalSeasonal),
  };
}

export function deriveParticipantCategoryStats(entry: LeaderboardParticipantInput): {
  animeXp: number;
  mangaXp: number;
  booksXp: number;
  cinemaXp: number;
  arenaXp: number;
  episodesCount: number;
  chaptersCount: number;
  booksCount: number;
  cinemaCount: number;
  completedCount: number;
  arenaWins: number;
  lifetimeXP: number;
  seasonalXP: number;
} {
  let episodesCount = Math.max(0, entry.episodesCount ?? entry.episodesWatched ?? 0);
  let chaptersCount = Math.max(0, entry.chaptersCount ?? entry.chaptersRead ?? 0);
  let cinemaCount = Math.max(0, entry.cinemaCount ?? entry.moviesWatched ?? 0);
  let booksCount = Math.max(0, entry.booksCount ?? 0);
  let completedCount = Math.max(0, entry.completedCount ?? 0);
  let fallbackAnimeXp = episodesCount * 15;
  let fallbackMangaXp = chaptersCount * 20;
  let fallbackBooksXp = booksCount * 100;
  let fallbackCinemaXp = cinemaCount * 40;

  if (Array.isArray(entry.watchlistItems) && entry.watchlistItems.length > 0) {
    const computed = computeCategoryBreakdown(
      entry.watchlistItems.map((w) => ({
        mediaType: (w.mediaType as WatchlistEntry['mediaType']) || 'ANIME',
        format: (w.format as WatchlistEntry['format']) || 'TV',
        status: (w.status as WatchlistEntry['status']) || 'watching',
        episodesWatched: w.episodesWatched || 0,
      }))
    );
    fallbackAnimeXp = Math.max(fallbackAnimeXp, computed.animeXp);
    fallbackMangaXp = Math.max(fallbackMangaXp, computed.mangaXp);
    fallbackBooksXp = Math.max(fallbackBooksXp, computed.booksXp);
    fallbackCinemaXp = Math.max(fallbackCinemaXp, computed.cinemaXp);
    episodesCount = Math.max(episodesCount, computed.episodesCount);
    chaptersCount = Math.max(chaptersCount, computed.chaptersCount);
    booksCount = Math.max(booksCount, computed.booksCount);
    cinemaCount = Math.max(cinemaCount, computed.cinemaCount);
    completedCount = Math.max(
      completedCount,
      entry.watchlistItems.filter((w) => w.status === 'completed').length
    );
  }

  const animeXp = (entry.animeXp ?? 0) > 0 ? (entry.animeXp as number) : fallbackAnimeXp;
  const mangaXp = (entry.mangaXp ?? 0) > 0 ? (entry.mangaXp as number) : fallbackMangaXp;
  const booksXp = (entry.booksXp ?? 0) > 0 ? (entry.booksXp as number) : fallbackBooksXp;
  const cinemaXp = (entry.cinemaXp ?? 0) > 0 ? (entry.cinemaXp as number) : fallbackCinemaXp;
  const arenaXp = Math.max(0, entry.arenaXp ?? 0);
  const arenaWins = Math.max(0, entry.arenaWins ?? 0);

  const nonBookOrMovieCompleted = Math.max(0, completedCount - booksCount - cinemaCount);
  const statsFallback =
    episodesCount * 15 +
    chaptersCount * 20 +
    cinemaCount * 40 +
    booksCount * 100 +
    nonBookOrMovieCompleted * 100 +
    arenaXp;
  const combinedCategories = Math.max(
    animeXp + mangaXp + booksXp + cinemaXp + arenaXp,
    statsFallback
  );
  const storedLifetime = Math.max(0, Math.floor(entry.lifetimeXP ?? entry.xp ?? 0));
  const hasExplicitSeasonal =
    typeof entry.seasonalXP === 'number' &&
    Number.isFinite(entry.seasonalXP) &&
    entry.seasonalXP >= 0;
  const storedSeasonal = hasExplicitSeasonal ? Math.floor(entry.seasonalXP as number) : 0;
  const lifetimeXP = storedLifetime > 0 ? storedLifetime : combinedCategories;
  const seasonalXP = storedSeasonal;

  return {
    animeXp,
    mangaXp,
    booksXp,
    cinemaXp,
    arenaXp,
    episodesCount,
    chaptersCount,
    booksCount,
    cinemaCount,
    completedCount,
    arenaWins,
    lifetimeXP,
    seasonalXP,
  };
}

export function getLeaderboardCategoryScore(
  entry: LeaderboardParticipantInput,
  category: LeaderboardCategory,
  timeframe: LeaderboardTimeframe
): number {
  const stats = deriveParticipantCategoryStats(entry);
  if (category === 'all') {
    return timeframe === 'seasonal' ? stats.seasonalXP : stats.lifetimeXP;
  }

  const baseScore =
    category === 'anime'
      ? stats.animeXp
      : category === 'manga'
      ? stats.mangaXp
      : category === 'books'
      ? stats.booksXp
      : category === 'cinema'
      ? stats.cinemaXp
      : stats.arenaXp;

  if (timeframe === 'alltime') {
    return baseScore;
  }

  if (stats.seasonalXP <= 0) return 0;
  if (stats.lifetimeXP <= 0 || stats.seasonalXP >= stats.lifetimeXP) {
    return baseScore;
  }
  const seasonalRatio = Math.min(1, Math.max(0.05, stats.seasonalXP / stats.lifetimeXP));
  return Math.round(baseScore * seasonalRatio);
}

export function sortAndRankLeaderboard(
  entries: LeaderboardParticipantInput[],
  options: {
    scope: LeaderboardScope;
    myFriendUids: string[];
    currentUid: string;
    timeframe: LeaderboardTimeframe;
    category: LeaderboardCategory;
    limit?: number;
    sentinelUids?: readonly string[] | null;
    staffSettings?: {
      sentinelUid?: string;
      sentinelUids?: readonly string[];
    } | null;
  }
): {
  topList: RankedLeaderboardEntry[];
  currentUserEntry: RankedLeaderboardEntry | null;
  totalParticipants: number;
} {
  const friendSet = new Set(options.myFriendUids);
  if (options.currentUid) friendSet.add(options.currentUid);

  const seenUids = new Set<string>();
  const filtered = entries.filter((entry) => {
    if (!entry.uid || entry.deleted || entry.isDeleted) return false;
    if (seenUids.has(entry.uid)) return false;
    seenUids.add(entry.uid);
    if (options.scope === 'friends' && !friendSet.has(entry.uid)) return false;
    return true;
  });

  const rankedAll = filtered
    .map((entry) => {
      const stats = deriveParticipantCategoryStats(entry);
      const score = getLeaderboardCategoryScore(entry, options.category, options.timeframe);
      const computedLevel = computePureLifetimeLevel(stats.lifetimeXP);
      const resolvedLevel =
        (entry.lifetimeXP ?? entry.xp ?? 0) > 0 && (entry.level ?? 0) > 1
          ? Math.max(1, entry.level ?? 1)
          : computedLevel;
      const effectiveRole = getEffectiveUserRole(entry.uid, entry.role, {
        sentinelUids: options.sentinelUids,
        staffSettings: options.staffSettings,
      });
      return {
        uid: entry.uid,
        displayName: entry.displayName || 'Ryuxy Hunter',
        username: entry.username,
        avatar: entry.photoURL || entry.avatar,
        role: effectiveRole,
        score,
        lifetimeXP: stats.lifetimeXP,
        seasonalXP: stats.seasonalXP,
        animeXp: stats.animeXp,
        mangaXp: stats.mangaXp,
        booksXp: stats.booksXp,
        cinemaXp: stats.cinemaXp,
        arenaXp: stats.arenaXp,
        episodesCount: stats.episodesCount,
        chaptersCount: stats.chaptersCount,
        booksCount: stats.booksCount,
        cinemaCount: stats.cinemaCount,
        completedCount: stats.completedCount,
        arenaWins: stats.arenaWins,
        astralRank: computeRankFromSeasonalXpPure(stats.seasonalXP),
        level: resolvedLevel,
        dailyStreak: Math.max(0, entry.dailyStreak ?? entry.streak ?? 0),
        rank: 0,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.lifetimeXP !== a.lifetimeXP) return b.lifetimeXP - a.lifetimeXP;
      return a.uid.localeCompare(b.uid);
    })
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));

  const maxLimit = options.limit ?? 50;
  const currentUserEntry = rankedAll.find((item) => item.uid === options.currentUid) ?? null;

  return {
    topList: rankedAll.slice(0, maxLimit),
    currentUserEntry,
    totalParticipants: rankedAll.length,
  };
}

export const VALID_TOP5_BADGE_CATEGORIES: readonly GlobalBadgeCategory[] = [
  'overall',
  'anime',
  'manga',
  'cinema',
  'arena',
];

const BADGE_CATEGORY_META: {
  key: GlobalBadgeCategory;
  lbCategory: LeaderboardCategory;
  label: string;
}[] = [
  {key: 'overall', lbCategory: 'all', label: 'Global'},
  {key: 'anime', lbCategory: 'anime', label: 'Anime'},
  {key: 'manga', lbCategory: 'manga', label: 'Manga'},
  {key: 'cinema', lbCategory: 'cinema', label: 'Cinema'},
  {key: 'arena', lbCategory: 'arena', label: 'Arena'},
];

export function computeGlobalTop5Badges(
  allProfiles: LeaderboardParticipantInput[],
  targetUid: string
): GlobalPrestigeBadge[] {
  if (!targetUid) return [];
  const badges: GlobalPrestigeBadge[] = [];

  for (const meta of BADGE_CATEGORY_META) {
    const {topList} = sortAndRankLeaderboard(allProfiles, {
      scope: 'global',
      myFriendUids: [],
      currentUid: targetUid,
      timeframe: 'alltime',
      category: meta.lbCategory,
      limit: 5,
    });
    const match = topList.find((item) => item.uid === targetUid && item.score > 0 && item.rank <= 5);
    if (match && match.rank >= 1 && match.rank <= 5) {
      badges.push({
        category: meta.key,
        label: meta.label,
        rank: match.rank as 1 | 2 | 3 | 4 | 5,
      });
    }
  }

  return badges.sort((a, b) => a.rank - b.rank);
}

export function resolveDisplayedTop5Badges(
  earnedBadges: readonly GlobalPrestigeBadge[] | null | undefined,
  preferredCategories?: readonly string[] | null,
  maxCount = 2
): GlobalPrestigeBadge[] {
  if (!Array.isArray(earnedBadges) || earnedBadges.length === 0 || maxCount <= 0) {
    return [];
  }

  const dedupedByCat = new Map<GlobalBadgeCategory, GlobalPrestigeBadge>();
  for (const badge of earnedBadges) {
    if (!badge || !VALID_TOP5_BADGE_CATEGORIES.includes(badge.category)) continue;
    const prev = dedupedByCat.get(badge.category);
    if (!prev || badge.rank < prev.rank) {
      dedupedByCat.set(badge.category, badge);
    }
  }

  const sortedEarned = Array.from(dedupedByCat.values()).sort((a, b) => a.rank - b.rank);
  const picked: GlobalPrestigeBadge[] = [];
  const pickedCats = new Set<GlobalBadgeCategory>();

  if (Array.isArray(preferredCategories)) {
    for (const rawCat of preferredCategories) {
      if (picked.length >= maxCount) break;
      const cat = rawCat as GlobalBadgeCategory;
      const match = dedupedByCat.get(cat);
      if (match && !pickedCats.has(cat)) {
        picked.push(match);
        pickedCats.add(cat);
      }
    }
  }

  for (const badge of sortedEarned) {
    if (picked.length >= maxCount) break;
    if (!pickedCats.has(badge.category)) {
      picked.push(badge);
      pickedCats.add(badge.category);
    }
  }

  return picked.slice(0, maxCount);
}

const RANK_COAT_PALETTES: Record<
  SeasonalRankName,
  {primary: string; secondary: string; glow: string; darkTint: string; lightTint: string}
> = {
  Spark: {
    primary: '#94A3B8',
    secondary: '#CBD5E1',
    glow: 'rgba(148, 163, 184, 0.24)',
    darkTint: 'rgba(148, 163, 184, 0.08)',
    lightTint: 'rgba(100, 116, 139, 0.05)',
  },
  Ember: {
    primary: '#FB923C',
    secondary: '#FDBA74',
    glow: 'rgba(251, 146, 60, 0.28)',
    darkTint: 'rgba(251, 146, 60, 0.10)',
    lightTint: 'rgba(234, 88, 12, 0.06)',
  },
  Flame: {
    primary: '#F97316',
    secondary: '#FACC15',
    glow: 'rgba(249, 115, 22, 0.30)',
    darkTint: 'rgba(249, 115, 22, 0.11)',
    lightTint: 'rgba(234, 88, 12, 0.06)',
  },
  Nova: {
    primary: '#E11D48',
    secondary: '#FB7185',
    glow: 'rgba(225, 29, 72, 0.32)',
    darkTint: 'rgba(225, 29, 72, 0.12)',
    lightTint: 'rgba(225, 29, 72, 0.05)',
  },
  Eclipse: {
    primary: '#8B5CF6',
    secondary: '#C084FC',
    glow: 'rgba(139, 92, 246, 0.32)',
    darkTint: 'rgba(139, 92, 246, 0.12)',
    lightTint: 'rgba(124, 58, 237, 0.05)',
  },
  Celestial: {
    primary: '#38BDF8',
    secondary: '#E0F2FE',
    glow: 'rgba(56, 189, 248, 0.34)',
    darkTint: 'rgba(2, 132, 199, 0.13)',
    lightTint: 'rgba(2, 132, 199, 0.05)',
  },
  Transcendent: {
    primary: '#FBBF24',
    secondary: '#34D399',
    glow: 'rgba(251, 191, 36, 0.34)',
    darkTint: 'rgba(251, 191, 36, 0.11)',
    lightTint: 'rgba(217, 119, 6, 0.06)',
  },
};

export function resolveAppCoatingTokens(params: {
  enabled: boolean;
  coatMode: CoatMode;
  role: StaffRole;
  seasonalRank: SeasonalRankName;
  isLightMode?: boolean;
}): AppCoatingTokens {
  if (!params.enabled) {
    return {
      active: false,
      source: 'none',
      primary: '',
      secondary: '',
      glow: '',
      surfaceTint: 'transparent',
    };
  }

  const isLight = Boolean(params.isLightMode);
  const isMonarch = params.role === 'owner' || params.role === 'monarch';
  const isSentinel = params.role === 'admin' || params.role === 'sentinel';

  if (params.coatMode === 'role' && isMonarch) {
    return {
      active: true,
      source: 'monarch',
      primary: '#FBBF24',
      secondary: '#F43F5E',
      glow: 'rgba(244, 63, 94, 0.34)',
      surfaceTint: isLight ? 'rgba(225, 29, 72, 0.05)' : 'rgba(136, 19, 55, 0.16)',
    };
  }

  if (params.coatMode === 'role' && isSentinel) {
    return {
      active: true,
      source: 'sentinel',
      primary: '#14B8A6',
      secondary: '#8B5CF6',
      glow: 'rgba(20, 184, 166, 0.34)',
      surfaceTint: isLight ? 'rgba(13, 148, 136, 0.05)' : 'rgba(15, 118, 110, 0.16)',
    };
  }

  const rankPalette = RANK_COAT_PALETTES[params.seasonalRank] ?? RANK_COAT_PALETTES.Spark;
  return {
    active: true,
    source: params.seasonalRank,
    primary: rankPalette.primary,
    secondary: rankPalette.secondary,
    glow: rankPalette.glow,
    surfaceTint: isLight ? rankPalette.lightTint : rankPalette.darkTint,
  };
}

export type WaveTierKey =
  | 'spark'
  | 'ember'
  | 'flame'
  | 'nova'
  | 'eclipse'
  | 'celestial'
  | 'transcendent'
  | 'sentinel'
  | 'monarch';

export type WaveAccentMotif =
  | 'none'
  | 'ember_sparks'
  | 'copper_braid'
  | 'star_flares'
  | 'eclipse_orbit'
  | 'diamond_glints'
  | 'star_motes'
  | 'wing_fins'
  | 'crown_crest';

export interface WaveEvolutionProfile {
  tierKey: WaveTierKey;
  strands: 1 | 2 | 3 | 4 | 5;
  strokeWidth: number;
  counterFlow: boolean;
  accentMotif: WaveAccentMotif;
  accentCount: number;
}

const WAVE_EVOLUTION_PROFILES: Record<WaveTierKey, WaveEvolutionProfile> = {
  spark: {
    tierKey: 'spark',
    strands: 1,
    strokeWidth: 0.9,
    counterFlow: false,
    accentMotif: 'none',
    accentCount: 0,
  },
  ember: {
    tierKey: 'ember',
    strands: 1,
    strokeWidth: 1.1,
    counterFlow: false,
    accentMotif: 'ember_sparks',
    accentCount: 2,
  },
  flame: {
    tierKey: 'flame',
    strands: 2,
    strokeWidth: 1.05,
    counterFlow: true,
    accentMotif: 'copper_braid',
    accentCount: 0,
  },
  nova: {
    tierKey: 'nova',
    strands: 2,
    strokeWidth: 1.05,
    counterFlow: true,
    accentMotif: 'star_flares',
    accentCount: 4,
  },
  eclipse: {
    tierKey: 'eclipse',
    strands: 3,
    strokeWidth: 0.95,
    counterFlow: true,
    accentMotif: 'eclipse_orbit',
    accentCount: 0,
  },
  celestial: {
    tierKey: 'celestial',
    strands: 3,
    strokeWidth: 0.95,
    counterFlow: true,
    accentMotif: 'diamond_glints',
    accentCount: 5,
  },
  transcendent: {
    tierKey: 'transcendent',
    strands: 4,
    strokeWidth: 0.9,
    counterFlow: true,
    accentMotif: 'star_motes',
    accentCount: 6,
  },
  sentinel: {
    tierKey: 'sentinel',
    strands: 4,
    strokeWidth: 0.85,
    counterFlow: true,
    accentMotif: 'wing_fins',
    accentCount: 2,
  },
  monarch: {
    tierKey: 'monarch',
    strands: 5,
    strokeWidth: 0.8,
    counterFlow: true,
    accentMotif: 'crown_crest',
    accentCount: 3,
  },
};

export function getWaveEvolutionProfile(coatKey?: WaveTierKey | null): WaveEvolutionProfile {
  if (!coatKey) return WAVE_EVOLUTION_PROFILES.spark;
  return WAVE_EVOLUTION_PROFILES[coatKey] ?? WAVE_EVOLUTION_PROFILES.spark;
}

export function canEvaluateOnboarding(input: OnboardingEvalInput): boolean {
  if (input.autostartBypass) return true;
  if (!input.isAuthResolved || !input.isCloudProfileSynced) return false;
  if (input.hasCompletedOnboarding || input.dismissedLocally) return false;
  return true;
}

export function serializeFullVaultBackup(data: FullVaultBackupData): string {
  const payload: FullVaultBackupData = {
    version: 2,
    exportedAt: data.exportedAt || new Date().toISOString(),
    appVersion: data.appVersion || 'v3.3.3',
    watchlist: Array.isArray(data.watchlist) ? data.watchlist : [],
    customLists: Array.isArray(data.customLists) ? data.customLists : [],
    customLinks: Array.isArray(data.customLinks) ? data.customLinks : [],
    hiddenSiteNames: Array.isArray(data.hiddenSiteNames) ? data.hiddenSiteNames : [],
    bookProgress: data.bookProgress && typeof data.bookProgress === 'object' ? data.bookProgress : {},
    preferences: data.preferences && typeof data.preferences === 'object' ? data.preferences : undefined,
    xpStats: data.xpStats && typeof data.xpStats === 'object' ? data.xpStats : undefined,
    friendIds: Array.isArray(data.friendIds) ? data.friendIds : [],
    ...(Array.isArray(data.mangaExtensions) ? {mangaExtensions: data.mangaExtensions} : {}),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateVaultBackup(
  rawJson: string
): {ok: true; data: FullVaultBackupData} | {ok: false; error: string} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {ok: false, error: 'Invalid JSON file format.'};
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {ok: false, error: 'Backup root must be a JSON object.'};
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.watchlist)) {
    return {ok: false, error: 'Backup is missing a valid watchlist array.'};
  }

  const validWatchlist = obj.watchlist
    .filter((item): item is WatchlistEntry => {
      if (!item || typeof item !== 'object') return false;
      const rec = item as Record<string, unknown>;
      return typeof rec.anilistId === 'number' && typeof rec.title === 'string';
    })
    .map((item) => {
      const safeCover = sanitizeBackupUrl(item.coverImage, false);
      const safeLastUsedSiteUrl = sanitizeBackupUrl(item.lastUsedSiteUrl, false);
      const copy: WatchlistEntry = {...item};
      if (safeCover) {
        copy.coverImage = safeCover;
      } else {
        delete copy.coverImage;
      }
      if (safeLastUsedSiteUrl) {
        copy.lastUsedSiteUrl = safeLastUsedSiteUrl;
      } else {
        delete copy.lastUsedSiteUrl;
      }
      return copy;
    });

  if (obj.watchlist.length > 0 && validWatchlist.length === 0) {
    return {ok: false, error: 'Watchlist entries inside backup are malformed.'};
  }

  const customLists = Array.isArray(obj.customLists)
    ? obj.customLists.filter(
        (list): list is CustomList =>
          Boolean(list && typeof list === 'object' && typeof (list as CustomList).name === 'string')
      )
    : [];

  const customLinks = Array.isArray(obj.customLinks)
    ? obj.customLinks
        .filter(
          (link): link is DirectLink =>
            Boolean(
              link &&
                typeof link === 'object' &&
                isSafeBackupUrl((link as DirectLink).url, true)
            )
        )
        .map((link) => {
          const safeCover = sanitizeBackupUrl(link.coverImage, false);
          const copy: DirectLink = {
            ...link,
            url: String(link.url).trim(),
          };
          if (safeCover) {
            copy.coverImage = safeCover;
          } else {
            delete copy.coverImage;
          }
          return copy;
        })
    : [];

  const mangaExtensions = Array.isArray(obj.mangaExtensions)
    ? obj.mangaExtensions
        .filter(
          (ext): ext is {id?: string; name: string; urlTemplate: string; enabled?: boolean} =>
            Boolean(
              ext &&
                typeof ext === 'object' &&
                typeof (ext as {name?: unknown}).name === 'string' &&
                isSafeBackupUrl((ext as {urlTemplate?: unknown}).urlTemplate, false)
            )
        )
        .slice(0, 25)
        .map((ext) => ({
          id: String(ext.id || `ext-${Date.now()}`).slice(0, 40),
          name: ext.name.slice(0, 60),
          urlTemplate: ext.urlTemplate.trim().slice(0, 300),
          enabled: Boolean(ext.enabled),
        }))
    : undefined;

  const hiddenSiteNames = Array.isArray(obj.hiddenSiteNames)
    ? obj.hiddenSiteNames.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];

  const bookProgress: NonNullable<FullVaultBackupData['bookProgress']> = {};
  if (obj.bookProgress && typeof obj.bookProgress === 'object' && !Array.isArray(obj.bookProgress)) {
    for (const [key, rawEntry] of Object.entries(obj.bookProgress as Record<string, unknown>)) {
      if (
        !key ||
        key === '__proto__' ||
        key === 'constructor' ||
        key === 'prototype' ||
        key.length > 200
      ) {
        continue;
      }
      if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) continue;
      const rec = rawEntry as Record<string, unknown>;
      if (typeof rec.bookKey !== 'string' || typeof rec.title !== 'string') continue;
      if (typeof rec.updatedAt !== 'number' || !Number.isFinite(rec.updatedAt) || rec.updatedAt < 0) {
        continue;
      }
      const cleanEntry: NonNullable<FullVaultBackupData['bookProgress']>[string] = {
        bookKey: rec.bookKey,
        title: rec.title,
        updatedAt: Math.round(rec.updatedAt),
      };
      if (typeof rec.lastCfi === 'string') cleanEntry.lastCfi = rec.lastCfi;
      if (typeof rec.lastPage === 'number' && Number.isFinite(rec.lastPage) && rec.lastPage >= 0) {
        cleanEntry.lastPage = Math.floor(rec.lastPage);
      }
      if (
        typeof rec.totalPages === 'number' &&
        Number.isFinite(rec.totalPages) &&
        rec.totalPages >= 0
      ) {
        cleanEntry.totalPages = Math.floor(rec.totalPages);
      }
      Object.defineProperty(bookProgress, key, {
        value: cleanEntry,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }

  let preferences: FullVaultBackupData['preferences'] = undefined;
  if (obj.preferences && typeof obj.preferences === 'object' && !Array.isArray(obj.preferences)) {
    const rawPrefs = obj.preferences as Record<string, unknown>;
    const sanitizedPrefs: NonNullable<FullVaultBackupData['preferences']> = {};
    const sanitizeStrictHttpsUrl = (rawUrl: unknown): string | undefined => {
      if (typeof rawUrl !== 'string') return undefined;
      const trimmed = rawUrl.trim();
      if (!trimmed || trimmed.length > 1000) return undefined;
      try {
        const parsed = new URL(trimmed);
        return parsed.protocol.toLowerCase() === 'https:' ? trimmed : undefined;
      } catch {
        return undefined;
      }
    };
    const safeToken = (val: unknown, maxLen = 40): string | undefined => {
      if (typeof val !== 'string') return undefined;
      const trimmed = val.trim();
      return trimmed && trimmed.length <= maxLen ? trimmed : undefined;
    };

    const theme = safeToken(rawPrefs.theme, 40);
    if (theme) sanitizedPrefs.theme = theme as UserPreferences['theme'];
    if (
      rawPrefs.bgMode === 'amoled' ||
      rawPrefs.bgMode === 'slate' ||
      rawPrefs.bgMode === 'midnight' ||
      rawPrefs.bgMode === 'obsidian' ||
      rawPrefs.bgMode === 'light'
    ) {
      sanitizedPrefs.bgMode = rawPrefs.bgMode as UserPreferences['bgMode'];
    }
    const fontFamily = safeToken(rawPrefs.fontFamily, 40);
    if (fontFamily) sanitizedPrefs.fontFamily = fontFamily as UserPreferences['fontFamily'];
    if (rawPrefs.customHex && typeof rawPrefs.customHex === 'object' && !Array.isArray(rawPrefs.customHex)) {
      const hex = rawPrefs.customHex as Record<string, unknown>;
      const hexRe = /^#[0-9a-fA-F]{3,8}$/;
      if (
        typeof hex.bgPrimary === 'string' &&
        hexRe.test(hex.bgPrimary.trim()) &&
        typeof hex.accentColor === 'string' &&
        hexRe.test(hex.accentColor.trim()) &&
        typeof hex.accentGlow === 'string' &&
        hexRe.test(hex.accentGlow.trim())
      ) {
        sanitizedPrefs.customHex = {
          bgPrimary: hex.bgPrimary.trim(),
          accentColor: hex.accentColor.trim(),
          accentGlow: hex.accentGlow.trim(),
        };
      }
    }
    if (
      rawPrefs.defaultAudio === 'sub' ||
      rawPrefs.defaultAudio === 'eng_dub' ||
      rawPrefs.defaultAudio === 'hindi_dub'
    ) {
      sanitizedPrefs.defaultAudio = rawPrefs.defaultAudio;
    }
    const preferredMusicApp = safeToken(rawPrefs.preferredMusicApp, 40);
    if (preferredMusicApp) {
      sanitizedPrefs.preferredMusicApp = preferredMusicApp as UserPreferences['preferredMusicApp'];
    }
    if (typeof rawPrefs.spoilerProtection === 'boolean') {
      sanitizedPrefs.spoilerProtection = rawPrefs.spoilerProtection;
    }
    if (typeof rawPrefs.dataSaver === 'boolean') {
      sanitizedPrefs.dataSaver = rawPrefs.dataSaver;
    }
    if (
      rawPrefs.aiProvider === 'auto' ||
      rawPrefs.aiProvider === 'gemini' ||
      rawPrefs.aiProvider === 'openrouter' ||
      rawPrefs.aiProvider === 'custom'
    ) {
      sanitizedPrefs.aiProvider = rawPrefs.aiProvider;
    }
    const aiModel = safeToken(rawPrefs.aiModel, 80);
    if (aiModel) sanitizedPrefs.aiModel = aiModel;
    if (typeof rawPrefs.githubRepo === 'string') {
      const repoTrimmed = rawPrefs.githubRepo.trim();
      if (/^[A-Za-z0-9_.-]{1,60}\/[A-Za-z0-9_.-]{1,100}$/.test(repoTrimmed)) {
        sanitizedPrefs.githubRepo = repoTrimmed;
      } else {
        const safeRepoUrl = sanitizeStrictHttpsUrl(repoTrimmed);
        if (safeRepoUrl) sanitizedPrefs.githubRepo = safeRepoUrl;
      }
    }
    const safeAvatarUrl = sanitizeStrictHttpsUrl(rawPrefs.customAvatarUrl);
    if (safeAvatarUrl) sanitizedPrefs.customAvatarUrl = safeAvatarUrl;
    if (typeof rawPrefs.airingAlertsEnabled === 'boolean') {
      sanitizedPrefs.airingAlertsEnabled = rawPrefs.airingAlertsEnabled;
    }
    if (typeof rawPrefs.launchCrestEnabled === 'boolean') {
      sanitizedPrefs.launchCrestEnabled = rawPrefs.launchCrestEnabled;
    }
    if (typeof rawPrefs.appCoatEnabled === 'boolean') {
      sanitizedPrefs.appCoatEnabled = rawPrefs.appCoatEnabled;
    }
    if (rawPrefs.coatMode === 'rank' || rawPrefs.coatMode === 'role') {
      sanitizedPrefs.coatMode = rawPrefs.coatMode;
    }
    if (typeof rawPrefs.navCoatEnabled === 'boolean') {
      sanitizedPrefs.navCoatEnabled = rawPrefs.navCoatEnabled;
    }
    if (rawPrefs.navCoatMode === 'rank' || rawPrefs.navCoatMode === 'role') {
      sanitizedPrefs.navCoatMode = rawPrefs.navCoatMode;
    }
    const androidAppIcon = safeToken(rawPrefs.androidAppIcon, 40);
    if (androidAppIcon) {
      sanitizedPrefs.androidAppIcon = androidAppIcon as UserPreferences['androidAppIcon'];
    }
    if (typeof rawPrefs.ryuCompanionEnabled === 'boolean') {
      sanitizedPrefs.ryuCompanionEnabled = rawPrefs.ryuCompanionEnabled;
    }
    const ryuCompanionName = safeToken(rawPrefs.ryuCompanionName, 40);
    if (ryuCompanionName) sanitizedPrefs.ryuCompanionName = ryuCompanionName;
    if (rawPrefs.ryuFlightMode === 'roam' || rawPrefs.ryuFlightMode === 'perch') {
      sanitizedPrefs.ryuFlightMode = rawPrefs.ryuFlightMode;
    }
    if (typeof rawPrefs.ryuAnticsEnabled === 'boolean') {
      sanitizedPrefs.ryuAnticsEnabled = rawPrefs.ryuAnticsEnabled;
    }
    if (
      rawPrefs.ryuAuraTheme === 'rank' ||
      rawPrefs.ryuAuraTheme === 'monarch' ||
      rawPrefs.ryuAuraTheme === 'cyan' ||
      rawPrefs.ryuAuraTheme === 'violet'
    ) {
      sanitizedPrefs.ryuAuraTheme = rawPrefs.ryuAuraTheme;
    }

    if (Object.keys(sanitizedPrefs).length > 0) {
      preferences = sanitizedPrefs;
    }
  }

  let xpStats: FullVaultBackupData['xpStats'] = undefined;
  if (obj.xpStats && typeof obj.xpStats === 'object' && !Array.isArray(obj.xpStats)) {
    const rawXp = obj.xpStats as Record<string, unknown>;
    const sanitizedXp: NonNullable<FullVaultBackupData['xpStats']> = {};
    if (
      typeof rawXp.lifetimeXP === 'number' &&
      Number.isFinite(rawXp.lifetimeXP) &&
      rawXp.lifetimeXP >= 0
    ) {
      sanitizedXp.lifetimeXP = Math.floor(rawXp.lifetimeXP);
    }
    if (
      typeof rawXp.seasonalXP === 'number' &&
      Number.isFinite(rawXp.seasonalXP) &&
      rawXp.seasonalXP >= 0
    ) {
      sanitizedXp.seasonalXP = Math.floor(rawXp.seasonalXP);
    }
    if (
      typeof rawXp.dailyStreak === 'number' &&
      Number.isFinite(rawXp.dailyStreak) &&
      rawXp.dailyStreak >= 0
    ) {
      sanitizedXp.dailyStreak = Math.floor(rawXp.dailyStreak);
    }
    if (
      typeof rawXp.lastCelebratedMilestoneLevel === 'number' &&
      Number.isFinite(rawXp.lastCelebratedMilestoneLevel) &&
      rawXp.lastCelebratedMilestoneLevel >= 0
    ) {
      sanitizedXp.lastCelebratedMilestoneLevel = Math.floor(rawXp.lastCelebratedMilestoneLevel);
    }
    if (
      typeof rawXp.lastCelebratedRank === 'string' &&
      SEASONAL_RANK_ORDER.includes(rawXp.lastCelebratedRank as SeasonalRankName)
    ) {
      sanitizedXp.lastCelebratedRank = rawXp.lastCelebratedRank as SeasonalRankName;
    }
    xpStats = sanitizedXp;
  }

  const friendIds = Array.isArray(obj.friendIds)
    ? obj.friendIds.filter((s): s is string => typeof s === 'string')
    : [];

  return {
    ok: true,
    data: {
      version: typeof obj.version === 'number' ? obj.version : 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      appVersion: typeof obj.appVersion === 'string' ? obj.appVersion : 'v3.3.3',
      watchlist: validWatchlist,
      customLists,
      customLinks,
      hiddenSiteNames,
      bookProgress,
      preferences,
      xpStats,
      friendIds,
      ...(mangaExtensions ? {mangaExtensions} : {}),
    },
  };
}

export interface SharedFavoriteCandidateInput {
  anilistId: number;
  title: string;
  coverImage?: string;
  mediaType?: string;
  rating?: number | null;
}

export interface SharedFavoriteItem {
  anilistId: number;
  title: string;
  coverImage?: string;
  mediaType?: string;
  myRating: number;
  friendRating: number;
  combinedScore: number;
}

export function computeSharedHighRatedFavorites(
  myEntries: readonly SharedFavoriteCandidateInput[],
  friendEntries: readonly SharedFavoriteCandidateInput[],
  minRating = 8.5,
  limit = 12
): SharedFavoriteItem[] {
  if (!Array.isArray(myEntries) || !Array.isArray(friendEntries) || limit <= 0) {
    return [];
  }
  const myRatedMap = new Map<number, SharedFavoriteCandidateInput & {score: number}>();
  for (const item of myEntries) {
    if (!item || typeof item.anilistId !== 'number') continue;
    const score = typeof item.rating === 'number' && Number.isFinite(item.rating) ? item.rating : 0;
    if (score >= minRating) {
      myRatedMap.set(item.anilistId, {...item, score});
    }
  }
  if (myRatedMap.size === 0) return [];

  const matches: SharedFavoriteItem[] = [];
  const seen = new Set<number>();
  for (const item of friendEntries) {
    if (!item || typeof item.anilistId !== 'number' || seen.has(item.anilistId)) continue;
    const score = typeof item.rating === 'number' && Number.isFinite(item.rating) ? item.rating : 0;
    if (score < minRating) continue;
    const mine = myRatedMap.get(item.anilistId);
    if (!mine) continue;
    seen.add(item.anilistId);
    matches.push({
      anilistId: item.anilistId,
      title: mine.title || item.title,
      coverImage: mine.coverImage || item.coverImage,
      mediaType: mine.mediaType || item.mediaType,
      myRating: mine.score,
      friendRating: score,
      combinedScore: Math.round((mine.score + score) * 10) / 10,
    });
  }

  return matches
    .sort((a, b) => {
      if (b.combinedScore !== a.combinedScore) return b.combinedScore - a.combinedScore;
      return a.anilistId - b.anilistId;
    })
    .slice(0, limit);
}

export interface UnseenRecommendationCandidate {
  id: number;
  title: string;
  coverImage?: string;
  averageScore?: number;
  genres?: string[];
  format?: string;
  mediaType?: string;
}

export function pickUnseenFriendRecommendation(params: {
  myTrackedIds: Iterable<number>;
  friendTrackedIds: Iterable<number>;
  candidates: readonly UnseenRecommendationCandidate[];
  excludeIds?: Iterable<number>;
}): UnseenRecommendationCandidate | null {
  const seenByEither = new Set<number>();
  for (const id of params.myTrackedIds) {
    if (typeof id === 'number' && Number.isFinite(id)) seenByEither.add(id);
  }
  for (const id of params.friendTrackedIds) {
    if (typeof id === 'number' && Number.isFinite(id)) seenByEither.add(id);
  }
  const excluded = new Set<number>(params.excludeIds || []);

  const dedupedPool: UnseenRecommendationCandidate[] = [];
  const poolIds = new Set<number>();
  for (const item of params.candidates) {
    if (!item || typeof item.id !== 'number' || item.id <= 0 || poolIds.has(item.id)) continue;
    if (seenByEither.has(item.id)) continue;
    poolIds.add(item.id);
    dedupedPool.push(item);
  }

  if (dedupedPool.length === 0) return null;

  const sorted = dedupedPool.sort((a, b) => {
    const sa = typeof a.averageScore === 'number' ? a.averageScore : 0;
    const sb = typeof b.averageScore === 'number' ? b.averageScore : 0;
    if (sb !== sa) return sb - sa;
    return a.id - b.id;
  });

  const fresh = sorted.filter((item) => !excluded.has(item.id));
  return fresh[0] ?? sorted[0] ?? null;
}

export function formatSeasonLabel(seasonKey?: string | null): string {
  const raw = (seasonKey ?? '').trim();
  if (!raw) return 'Seasonal Archive';

  const parts = raw
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Seasonal Archive';

  const seasons = new Set(['WINTER', 'SPRING', 'SUMMER', 'FALL', 'AUTUMN']);
  let seasonWord = '';
  let yearWord = '';

  for (const part of parts) {
    const upper = part.toUpperCase();
    if (seasons.has(upper)) {
      seasonWord = upper.charAt(0) + upper.slice(1).toLowerCase();
    } else if (/^\d{4}$/.test(part)) {
      yearWord = part;
    }
  }

  if (seasonWord && yearWord) {
    return `${seasonWord} ${yearWord} Season`;
  }
  if (seasonWord) {
    return `${seasonWord} Season`;
  }
  return raw;
}

export const DEFAULT_RENDER_BACKEND_URL = 'https://ryuxy.onrender.com';

export function resolveRenderBackendBaseUrl(rawEnvUrl?: string | null): string {
  const trimmed = String(rawEnvUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_RENDER_BACKEND_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_RENDER_BACKEND_URL;
    }
    const host = parsed.hostname.toLowerCase();
    // CI default sets bare 'https://onrender.com' when VITE_API_BASE_URL secret/var is absent
    if (!host || host === 'onrender.com') {
      return DEFAULT_RENDER_BACKEND_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_RENDER_BACKEND_URL;
  }
}

