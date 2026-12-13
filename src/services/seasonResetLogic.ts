import {getCurrentAndNextSeason} from './anilist';
import {
  computeLifetimeLevel,
  computeSeasonalRank,
  SEASONAL_RANK_TIERS,
} from './appMeta';
import type {SeasonalRankName, SeasonTrophy, StaffRole, XpStats} from '../types/anime';

export const SEASON_RESET_TIMINGS = {
  stage1EndMs: 1600,
  stage2EndMs: 3000,
  stage3EndMs: 4200,
} as const;

export type SeasonResetStage = 1 | 2 | 3 | 4;

export interface SeasonResetCeremonyPayload {
  previousSeasonKey: string;
  previousSeasonLabel: string;
  newSeasonKey: string;
  newSeasonLabel: string;
  previousRank: SeasonalRankName;
  previousSeasonalXp: number;
  preservedLifetimeXp: number;
  preservedLevel: number;
  preservedWatchlistCount: number;
  sovereignRole: StaffRole | null;
  isPreview?: boolean;
}

export function formatSeasonKeyDisplay(seasonKey?: string | null): string {
  const clean = (seasonKey || '').trim().toUpperCase();
  if (!clean) return getCurrentAndNextSeason().current.label;
  const parts = clean.replace('-', '_').split('_');
  if (parts.length === 2) {
    const [a, b] = parts;
    const isFirstYear = /^\d{4}$/.test(a);
    const seasonRaw = isFirstYear ? b : a;
    const yearRaw = isFirstYear ? a : b;
    const seasonTitle = seasonRaw.charAt(0) + seasonRaw.slice(1).toLowerCase();
    return `${seasonTitle} ${yearRaw}`;
  }
  return clean;
}

export function getPreviousSeasonKey(currentSeasonKey: string): string {
  const order = ['WINTER', 'SPRING', 'SUMMER', 'FALL'] as const;
  const parts = currentSeasonKey.trim().toUpperCase().replace('-', '_').split('_');
  if (parts.length === 2) {
    const isFirstYear = /^\d{4}$/.test(parts[0]);
    const season = (isFirstYear ? parts[1] : parts[0]) as (typeof order)[number];
    const year = Number(isFirstYear ? parts[0] : parts[1]);
    const idx = order.indexOf(season);
    if (idx >= 0 && Number.isFinite(year)) {
      if (idx === 0) return `FALL_${year - 1}`;
      return `${order[idx - 1]}_${year}`;
    }
  }
  return 'AUTUMN_PREV';
}

export function isLegacyDec2026FallbackTransition(
  fromSeasonKey: string,
  toSeasonKey: string
): boolean {
  return (
    toSeasonKey === 'WINTER_2026' &&
    (fromSeasonKey === 'FALL_2026' || fromSeasonKey === '2026-FALL')
  );
}

export function normalizeSeasonKey(seasonKey?: string | null): string {
  const clean = (seasonKey || '').trim().toUpperCase();
  if (!clean) return '';
  const parts = clean.replace(/-/g, '_').split('_').filter(Boolean);
  if (parts.length === 2) {
    const [a, b] = parts;
    const isFirstYear = /^\d{4}$/.test(a);
    const seasonRaw = isFirstYear ? b : a;
    const yearRaw = isFirstYear ? a : b;
    const canonicalSeason = seasonRaw === 'AUTUMN' ? 'FALL' : seasonRaw;
    if (/^\d{4}$/.test(yearRaw) && /^(WINTER|SPRING|SUMMER|FALL)$/.test(canonicalSeason)) {
      return `${canonicalSeason}_${yearRaw}`;
    }
  }
  return clean.replace(/-/g, '_');
}

/**
 * Strictly resets ONLY `seasonalXP` to 0 when a quarterly anime season changes,
 * banking the outgoing season's peak rank into `pastSeasonTrophies`.
 * NEVER modifies or reduces `lifetimeXP` or permanent Lifetime Level.
 */
export function applySafeSeasonRollover(
  stats: XpStats,
  currentSeasonKey: string,
  context?: {
    watchlistCount?: number;
    sovereignRole?: StaffRole | null;
  }
): {
  nextStats: XpStats;
  didRollover: boolean;
  ceremonyPayload: SeasonResetCeremonyPayload | null;
} {
  const safeLifetimeXp = Math.max(0, Math.floor(stats.lifetimeXP ?? 0));
  const safeSeasonalXp = Math.max(0, Math.floor(stats.seasonalXP ?? 0));
  const prevSeasonKey = (stats.activeSeasonKey || '').trim() || currentSeasonKey;
  const normalizedPrev = normalizeSeasonKey(prevSeasonKey);
  const normalizedCurrent = normalizeSeasonKey(currentSeasonKey);
  const existingTrophies = Array.isArray(stats.pastSeasonTrophies)
    ? [...stats.pastSeasonTrophies]
    : [];

  if (normalizedPrev === normalizedCurrent) {
    return {
      nextStats: {
        ...stats,
        lifetimeXP: safeLifetimeXp,
        seasonalXP: safeSeasonalXp,
        activeSeasonKey: currentSeasonKey,
        pastSeasonTrophies: existingTrophies.slice(0, 6),
      },
      didRollover: false,
      ceremonyPayload: null,
    };
  }

  const prevRank = computeSeasonalRank(safeSeasonalXp).rank;
  const nextTrophies: SeasonTrophy[] = [...existingTrophies];
  if (
    safeSeasonalXp > 0 &&
    !nextTrophies.some((t) => normalizeSeasonKey(t.seasonKey) === normalizedPrev)
  ) {
    nextTrophies.unshift({
      seasonKey: prevSeasonKey,
      rankName: prevRank,
      xp: safeSeasonalXp,
    });
  }

  const preservedLevel = computeLifetimeLevel(safeLifetimeXp).level;
  const nextStats: XpStats = {
    ...stats,
    lifetimeXP: safeLifetimeXp,
    seasonalXP: 0,
    activeSeasonKey: currentSeasonKey,
    pastSeasonTrophies: nextTrophies.slice(0, 6),
  };

  const ceremonyPayload: SeasonResetCeremonyPayload = {
    previousSeasonKey: prevSeasonKey,
    previousSeasonLabel: formatSeasonKeyDisplay(prevSeasonKey),
    newSeasonKey: currentSeasonKey,
    newSeasonLabel: formatSeasonKeyDisplay(currentSeasonKey),
    previousRank: prevRank,
    previousSeasonalXp: safeSeasonalXp,
    preservedLifetimeXp: safeLifetimeXp,
    preservedLevel,
    preservedWatchlistCount: Math.max(0, Math.floor(context?.watchlistCount ?? 0)),
    sovereignRole: context?.sovereignRole ?? null,
    isPreview: false,
  };

  return {
    nextStats,
    didRollover: true,
    ceremonyPayload,
  };
}

/**
 * Builds a strictly non-destructive visual preview payload for the Season Reset Ceremony.
 * Uses the user's real Lifetime Level, Watchlist count, and Sovereign Role.
 * If the user currently has 0 seasonal XP, showcases an illustrative outgoing peak rank
 * (Celestial · 11,450 Seasonal XP) so the countdown & trophy crystallization are vivid.
 */
export function buildSeasonResetPreviewPayload(input: {
  seasonalXP: number;
  lifetimeXP: number;
  activeSeasonKey?: string;
  watchlistCount?: number;
  sovereignRole?: StaffRole | null;
}): SeasonResetCeremonyPayload {
  const current = getCurrentAndNextSeason().current;
  const liveSeasonKey = (input.activeSeasonKey || current.key).trim() || current.key;
  const prevKey = getPreviousSeasonKey(liveSeasonKey);

  const safeLifetimeXp = Math.max(0, Math.floor(input.lifetimeXP ?? 0));
  const safeSeasonalXp = Math.max(0, Math.floor(input.seasonalXP ?? 0));
  const showcaseSeasonalXp = safeSeasonalXp > 0 ? safeSeasonalXp : 11450;
  const showcaseRank = computeSeasonalRank(showcaseSeasonalXp).rank;
  const preservedLevel = computeLifetimeLevel(safeLifetimeXp).level;

  return {
    previousSeasonKey: prevKey,
    previousSeasonLabel: formatSeasonKeyDisplay(prevKey),
    newSeasonKey: liveSeasonKey,
    newSeasonLabel: formatSeasonKeyDisplay(liveSeasonKey),
    previousRank: showcaseRank,
    previousSeasonalXp: showcaseSeasonalXp,
    preservedLifetimeXp: safeLifetimeXp,
    preservedLevel,
    preservedWatchlistCount: Math.max(0, Math.floor(input.watchlistCount ?? 0)),
    sovereignRole: input.sovereignRole ?? null,
    isPreview: true,
  };
}

export function resolveSeasonResetStage(elapsedMs: number): SeasonResetStage {
  const t = Math.max(0, elapsedMs);
  if (t < SEASON_RESET_TIMINGS.stage1EndMs) return 1;
  if (t < SEASON_RESET_TIMINGS.stage2EndMs) return 2;
  if (t < SEASON_RESET_TIMINGS.stage3EndMs) return 3;
  return 4;
}

/**
 * Smooth ease-out cubic countdown from `startXp` down to `0` across Stage 2 (1.6s → 3.0s).
 */
export function computeCountdownSeasonalXp(startXp: number, elapsedMs: number): number {
  const safeStart = Math.max(0, Math.floor(startXp ?? 0));
  if (elapsedMs <= SEASON_RESET_TIMINGS.stage1EndMs) return safeStart;
  if (elapsedMs >= SEASON_RESET_TIMINGS.stage2EndMs) return 0;

  const span = SEASON_RESET_TIMINGS.stage2EndMs - SEASON_RESET_TIMINGS.stage1EndMs;
  const progress = Math.min(1, Math.max(0, (elapsedMs - SEASON_RESET_TIMINGS.stage1EndMs) / span));
  const eased = 1 - Math.pow(1 - progress, 3);
  return Math.max(0, Math.round(safeStart * (1 - eased)));
}

export function getSeasonalRankTierMeta(rank: SeasonalRankName) {
  return SEASONAL_RANK_TIERS.find((t) => t.name === rank) ?? SEASONAL_RANK_TIERS[0];
}
