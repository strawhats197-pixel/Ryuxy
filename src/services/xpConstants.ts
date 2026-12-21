import type {MediaType, WatchlistEntry} from '../types/anime';

export const XP_PER_EPISODE = 40;
export const XP_PER_CHAPTER = 35;
export const XP_SERIES_COMPLETION = 350;
export const XP_MOVIE_COMPLETION = 180;
export const XP_RATE_TITLE = 100;
export const XP_RATE_EPISODE = 25;
export const XP_TRIVIA_REGULAR = 15;
export const XP_TRIVIA_BOSS = 40;
export const XP_TRIVIA_DAILY_MAX = 100; // 4 regular (+15) + 1 boss (+40)
export const XP_APPROVED_LINK = 400;
export const XP_REFERRAL_REFERRER = 500;
export const XP_REFERRAL_INVITEE = 250;

export const XP_REBALANCE_VERSION = 'xp_rebalance_v2';

export interface XpRecalculationInput {
  currentLifetimeXp: number;
  watchlistEntries: Pick<
    WatchlistEntry,
    | 'mediaType'
    | 'format'
    | 'status'
    | 'episodesWatched'
    | 'rating'
    | 'episodeRatings'
    | 'completionXpAwarded'
  >[];
  ratedTitleCount?: number;
  ratedEpisodeCount?: number;
  existingBonusXp?: number;
}

/**
 * Rebalances a user's lifetime XP from their logged episodes, chapters,
 * completed series/movies, rated titles/episodes, and already-earned bonus XP.
 * Strictly monotonic: NEVER lowers an existing lifetimeXP balance.
 */
export function computeRebalancedLifetimeXp(input: XpRecalculationInput): number {
  const current = Math.max(0, Math.floor(input.currentLifetimeXp || 0));
  let mediaXp = 0;
  let inferredRatedTitles = 0;
  let inferredRatedEpisodes = 0;

  for (const item of input.watchlistEntries || []) {
    if (!item) continue;
    const mt = (item.mediaType || 'ANIME').toUpperCase() as MediaType;
    const format = (item.format || 'TV').toUpperCase();
    const isBook = mt === 'BOOK' || format === 'BOOK' || format === 'EPUB' || format === 'PDF';
    const isManga =
      !isBook && (mt === 'MANGA' || format === 'MANGA' || format === 'NOVEL' || format === 'ONE_SHOT');
    const isMovie = !isBook && !isManga && format === 'MOVIE';
    const progress = Math.max(0, Math.floor(item.episodesWatched || 0));
    const completed = Boolean(item.completionXpAwarded || item.status === 'completed');

    if (isMovie) {
      mediaXp += completed ? XP_MOVIE_COMPLETION : 0;
    } else if (isManga || isBook) {
      mediaXp += progress * XP_PER_CHAPTER + (completed ? XP_SERIES_COMPLETION : 0);
    } else {
      mediaXp += progress * XP_PER_EPISODE + (completed ? XP_SERIES_COMPLETION : 0);
    }

    if (typeof item.rating === 'number' && Number.isFinite(item.rating) && item.rating >= 1) {
      inferredRatedTitles += 1;
    }
    if (item.episodeRatings && typeof item.episodeRatings === 'object') {
      inferredRatedEpisodes += Object.values(item.episodeRatings).filter(
        (v) => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 10
      ).length;
    }
  }

  const ratedTitles = Math.max(inferredRatedTitles, Math.max(0, Math.floor(input.ratedTitleCount || 0)));
  const ratedEpisodes = Math.max(
    inferredRatedEpisodes,
    Math.max(0, Math.floor(input.ratedEpisodeCount || 0))
  );
  const bonusXp = Math.max(0, Math.floor(input.existingBonusXp || 0));

  const recalculated =
    mediaXp + ratedTitles * XP_RATE_TITLE + ratedEpisodes * XP_RATE_EPISODE + bonusXp;

  return Math.min(100_000_000, Math.max(current, Math.round(recalculated)));
}

/**
 * Pure anti-farm helper for one-time title rating XP.
 */
export function evaluateOneTimeRatingXp(
  alreadyRatedKeys: string[],
  targetKey: string,
  xpAmount: number
): {xpAwarded: number; nextKeys: string[]; isFirstTime: boolean} {
  const cleanKey = targetKey.trim();
  if (!cleanKey) {
    return {xpAwarded: 0, nextKeys: alreadyRatedKeys, isFirstTime: false};
  }
  const set = new Set(alreadyRatedKeys || []);
  if (set.has(cleanKey)) {
    return {xpAwarded: 0, nextKeys: Array.from(set), isFirstTime: false};
  }
  set.add(cleanKey);
  return {
    xpAwarded: Math.max(0, Math.round(xpAmount)),
    nextKeys: Array.from(set),
    isFirstTime: true,
  };
}
