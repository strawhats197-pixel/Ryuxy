import type {MediaFormat, MediaStatus, MediaType, WatchStatus} from '../types/anime.ts';

/**
 * Returns true when a title's release/publication status is definitively finished
 * (i.e. not ongoing/airing/publishing, not upcoming, not hiatus/cancelled).
 */
export function isFinishedReleaseStatus(
  status?: MediaStatus | string | null
): boolean {
  if (!status) return false;
  const s = String(status).trim().toUpperCase();
  return s === 'FINISHED' || s === 'COMPLETED' || s === 'RELEASED';
}

/**
 * Returns true when a title is actively airing/publishing/ongoing.
 */
export function isOngoingReleaseStatus(
  status?: MediaStatus | string | null
): boolean {
  if (!status) return false;
  const s = String(status).trim().toUpperCase();
  return (
    s === 'RELEASING' ||
    s === 'AIRING' ||
    s === 'ONGOING' ||
    s === 'PUBLISHING' ||
    s === 'RETURNING SERIES'
  );
}

/**
 * Computes the effective total unit count for progress capping and completion.
 * Preserves multi-part movie totals (e.g. 5 Centimeters per Second = 3 parts)
 * instead of collapsing them down to 1.
 */
export function resolveEffectiveTotalUnits(params: {
  format?: MediaFormat | null;
  totalUnits?: number | null;
  fallbackUnits?: number | null;
}): number | null {
  const clean = (v?: number | null): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v > 0
      ? Math.min(20000, Math.round(v))
      : null;
  const primary = clean(params.totalUnits);
  if (primary !== null) return primary;
  const fallback = clean(params.fallbackUnits);
  if (fallback !== null) return fallback;
  if (params.format === 'MOVIE') return 1;
  return null;
}

/**
 * Resolves the updated WatchStatus after a progress change (+1, -1, inline edit, or manual set).
 * Rules:
 * - Ongoing/airing/publishing titles NEVER auto-complete when catching up to the latest episode/chapter.
 * - Finished titles with a known positive total auto-complete when nextProgress >= total.
 * - Decrementing a Completed item below its total automatically reverts it to 'watching' (Reading/Watching).
 * - Moving a Plan-to-Watch / Dropped item to positive progress (< total) switches it to 'watching'.
 */
export function resolveWatchStatusOnProgressChange(params: {
  currentStatus?: WatchStatus | null;
  mediaStatus?: MediaStatus | string | null;
  nextProgress: number;
  totalUnits?: number | null;
  format?: MediaFormat | null;
  mediaType?: MediaType | null;
}): WatchStatus {
  const current: WatchStatus = params.currentStatus ?? 'watching';
  const progress = Math.max(0, Math.round(params.nextProgress || 0));
  const isOngoing = isOngoingReleaseStatus(params.mediaStatus);
  const effectiveTotal = resolveEffectiveTotalUnits({
    format: params.format,
    totalUnits: params.totalUnits,
  });

  // Ongoing titles never auto-complete on progress catch-up.
  if (isOngoing) {
    if (
      current === 'completed' ||
      (progress > 0 && (current === 'watch_later' || current === 'dropped'))
    ) {
      return 'watching';
    }
    return current;
  }

  // If the release status is explicitly unknown (null/undefined), treat known positive total
  // conservatively: allow auto-complete only for finished status or single-part movies.
  const isMovie = params.format === 'MOVIE';
  const canAutoComplete =
    isFinishedReleaseStatus(params.mediaStatus) ||
    (!params.mediaStatus && effectiveTotal !== null && effectiveTotal > 0) ||
    (isMovie && !isOngoing);

  if (canAutoComplete && effectiveTotal !== null && effectiveTotal > 0) {
    if (progress >= effectiveTotal) {
      return 'completed';
    }
    // Step-back undo: dropping below total on a completed title reverts to watching/reading.
    if (current === 'completed' && progress < effectiveTotal) {
      return 'watching';
    }
  }

  if (progress > 0 && (current === 'watch_later' || current === 'dropped')) {
    return 'watching';
  }
  return current;
}

/**
 * Returns the progress count to save when a user manually selects a WatchStatus.
 * When marking a finished title (or movie) as 'completed', fills progress to the full total
 * (respecting multi-part movies with total > 1).
 */
export function resolveProgressOnManualStatusChange(params: {
  nextStatus: WatchStatus;
  mediaStatus?: MediaStatus | string | null;
  currentProgress: number;
  totalUnits?: number | null;
  format?: MediaFormat | null;
}): number {
  const cur = Math.max(0, Math.round(params.currentProgress || 0));
  if (params.nextStatus !== 'completed') return cur;
  if (isOngoingReleaseStatus(params.mediaStatus)) return cur;
  const effectiveTotal = resolveEffectiveTotalUnits({
    format: params.format,
    totalUnits: params.totalUnits,
  });
  if (effectiveTotal !== null && effectiveTotal > 0) {
    return Math.max(cur, effectiveTotal);
  }
  return cur;
}

/**
 * Returns true when the +1 Ep / +1 Ch button should be disabled because the user
 * has finished all episodes/chapters of a completed (non-ongoing) title.
 */
export function isProgressIncrementDisabled(params: {
  mediaStatus?: MediaStatus | string | null;
  currentProgress: number;
  totalUnits?: number | null;
  availableCap?: number | null;
  format?: MediaFormat | null;
}): boolean {
  if (params.mediaStatus === 'NOT_YET_RELEASED') return true;
  if (isOngoingReleaseStatus(params.mediaStatus)) {
    return false;
  }
  const effectiveCap =
    typeof params.availableCap === 'number' && params.availableCap > 0
      ? params.availableCap
      : resolveEffectiveTotalUnits({
          format: params.format,
          totalUnits: params.totalUnits,
        });
  if (effectiveCap === null || effectiveCap <= 0) return false;
  return Math.max(0, Math.round(params.currentProgress || 0)) >= effectiveCap;
}

/**
 * Computes the visual progress bar width percentage (0..100).
 * Always returns 100 when user status is 'completed' so finished multi-part movies,
 * series, and manga never render a partial bar.
 */
export function computeProgressBarPercent(
  progress: number,
  totalUnits?: number | null,
  watchStatus?: WatchStatus | null
): number {
  if (watchStatus === 'completed') return 100;
  const safeProgress = Math.max(0, Number(progress) || 0);
  if (typeof totalUnits === 'number' && Number.isFinite(totalUnits) && totalUnits > 0) {
    return Math.min(100, Math.max(0, Math.round((safeProgress / totalUnits) * 100)));
  }
  if (safeProgress <= 0) return 0;
  return Math.min(100, Math.round(safeProgress * 6));
}
