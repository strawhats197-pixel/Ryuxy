export type ReadPrimaryTabKey = 'all' | 'JP' | 'KR' | 'CN';
export type ReadCategoryOptionKey =
  | 'all'
  | 'JP'
  | 'KR'
  | 'CN'
  | 'novel'
  | 'webtoon'
  | 'one_shot';
export type ReadLayoutMode = 'grid' | 'list';
export type ReadSortValue = 'POPULARITY_DESC' | 'TRENDING_DESC' | 'SCORE_DESC';

export const READ_LAYOUT_STORAGE_KEY = 'rx_read_layout_mode';

export const READ_PRIMARY_TABS: readonly {
  readonly key: ReadPrimaryTabKey;
  readonly label: string;
}[] = [
  {key: 'all', label: 'All'},
  {key: 'JP', label: 'Manga'},
  {key: 'KR', label: 'Manhwa'},
  {key: 'CN', label: 'Manhua'},
] as const;

export const READ_CATEGORY_OPTIONS: readonly {
  readonly key: ReadCategoryOptionKey;
  readonly label: string;
}[] = [
  {key: 'all', label: 'All'},
  {key: 'JP', label: 'Manga'},
  {key: 'KR', label: 'Manhwa'},
  {key: 'CN', label: 'Manhua'},
  {key: 'novel', label: 'Light Novels'},
  {key: 'webtoon', label: 'Webtoons'},
  {key: 'one_shot', label: 'One-Shot'},
] as const;

export function formatReadCategoryTriggerLabel(key: string): string {
  if (!key || key === 'all') return 'All Types';
  const match = READ_CATEGORY_OPTIONS.find((opt) => opt.key === key);
  return match ? match.label : 'All Types';
}

export const READ_SORT_OPTIONS: readonly {
  readonly value: ReadSortValue;
  readonly label: string;
}[] = [
  {value: 'POPULARITY_DESC', label: 'Most Popular'},
  {value: 'TRENDING_DESC', label: 'Trending'},
  {value: 'SCORE_DESC', label: 'Top Rated'},
] as const;

/**
 * Safely resolves the Read tab layout mode from persisted storage,
 * defaulting to the clean 3-column poster grid.
 */
export function resolveReadLayoutMode(raw: string | null | undefined): ReadLayoutMode {
  return raw === 'list' ? 'list' : 'grid';
}

/**
 * Formats the single compact metadata line rendered under a Read poster card,
 * e.g. "Manga · ★ 8.4" or "Manhwa · ★ 8.3" (omitting rating when unavailable).
 */
export function formatMangaPosterMeta(
  originLabel: string,
  averageScore: number | null | undefined
): string {
  const cleanOrigin = (originLabel || '').trim() || 'Manga';
  if (typeof averageScore === 'number' && Number.isFinite(averageScore) && averageScore > 0) {
    return `${cleanOrigin} · ★ ${(averageScore / 10).toFixed(1)}`;
  }
  return cleanOrigin;
}

export interface MangaUnitCountInput {
  format?: string | null;
  status?: string | null;
  chapters?: number | null;
  volumes?: number | null;
  progress?: number | null;
}

function formatReadableStatusLabel(status: string | null | undefined): string | null {
  switch (status) {
    case 'FINISHED':
      return 'Completed';
    case 'RELEASING':
      return 'Ongoing';
    case 'NOT_YET_RELEASED':
      return 'Upcoming';
    case 'HIATUS':
      return 'Hiatus';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return null;
  }
}

/**
 * Formats the compact bottom-left poster badge on Read Grid cards
 * matching Home/Explore's "13 ep" pill style (e.g. "200 Ch", "26 Vol", "Ongoing").
 */
export function formatMangaPosterCountBadge(input: MangaUnitCountInput): string | null {
  const isNovel = input.format === 'NOVEL';
  const isReleasing = input.status === 'RELEASING';
  const chapters =
    typeof input.chapters === 'number' && Number.isFinite(input.chapters) && input.chapters > 0
      ? Math.floor(input.chapters)
      : null;
  const volumes =
    typeof input.volumes === 'number' && Number.isFinite(input.volumes) && input.volumes > 0
      ? Math.floor(input.volumes)
      : null;
  const progress =
    typeof input.progress === 'number' && Number.isFinite(input.progress) && input.progress > 0
      ? Math.floor(input.progress)
      : null;

  if (isNovel) {
    if (volumes) return `${volumes}${isReleasing ? '+' : ''} Vol`;
    if (chapters) return `${chapters}${isReleasing ? '+' : ''} Ch`;
    if (isReleasing) return 'Ongoing';
    return null;
  }
  if (chapters) return `${chapters}${isReleasing ? '+' : ''} Ch`;
  if (volumes && input.status === 'FINISHED') return `${volumes} Vol`;
  if (isReleasing) return progress ? `${progress}+ Ch` : 'Ongoing';
  if (input.status === 'NOT_YET_RELEASED') return 'Upcoming';
  return null;
}

/**
 * Formats Line 2 of compact Read List View cards:
 * e.g. "Manga · 200 Chs · Completed", "Manga · 1130+ Chs · Ongoing",
 * or "Light Novel · 26 Vols · Completed".
 */
export function formatMangaListMetaLine(
  originLabel: string,
  input: MangaUnitCountInput
): string {
  const parts: string[] = [(originLabel || '').trim() || 'Manga'];
  const isNovel = input.format === 'NOVEL';
  const isReleasing = input.status === 'RELEASING';
  const chapters =
    typeof input.chapters === 'number' && Number.isFinite(input.chapters) && input.chapters > 0
      ? Math.floor(input.chapters)
      : null;
  const volumes =
    typeof input.volumes === 'number' && Number.isFinite(input.volumes) && input.volumes > 0
      ? Math.floor(input.volumes)
      : null;
  const progress =
    typeof input.progress === 'number' && Number.isFinite(input.progress) && input.progress > 0
      ? Math.floor(input.progress)
      : null;

  if (isNovel && volumes) {
    parts.push(`${volumes}${isReleasing ? '+' : ''} ${volumes === 1 && !isReleasing ? 'Vol' : 'Vols'}`);
  } else if (chapters) {
    parts.push(`${chapters}${isReleasing ? '+' : ''} ${chapters === 1 && !isReleasing ? 'Ch' : 'Chs'}`);
  } else if (volumes) {
    parts.push(`${volumes}${isReleasing ? '+' : ''} ${volumes === 1 && !isReleasing ? 'Vol' : 'Vols'}`);
  } else if (isReleasing && progress) {
    parts.push(`${progress}+ Chs`);
  }

  const statusLabel = formatReadableStatusLabel(input.status);
  if (statusLabel) {
    parts.push(statusLabel);
  }
  return parts.join(' · ');
}

export interface ReadFilterState {
  categoryKey?: string;
  status: string;
  genre: string;
}

/**
 * Counts active catalog filters inside the Read Filters sheet (Status & Genre only;
 * Category lives in its own dedicated toolbar dropdown).
 */
export function countActiveReadFilters(state: ReadFilterState): number {
  let count = 0;
  if (state.status && state.status.trim() !== '') count += 1;
  if (state.genre && state.genre.trim() !== '') count += 1;
  return count;
}

/**
 * Formats the compact Filters button text shown in the single Read toolbar row.
 */
export function formatReadFiltersButtonLabel(activeCount: number): string {
  if (!Number.isFinite(activeCount) || activeCount <= 0) return 'Filters';
  return `Filters (${Math.floor(activeCount)})`;
}

export interface ContinueReadingCandidate {
  anilistId: number;
  status: string;
  episodesWatched?: number | null;
  updatedAt?: unknown;
}

function entryUpdatedMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof ts === 'object' && ts !== null) {
    if ('toMillis' in ts && typeof (ts as {toMillis: () => number}).toMillis === 'function') {
      return (ts as {toMillis: () => number}).toMillis();
    }
    if ('seconds' in ts) {
      return Number((ts as {seconds: number}).seconds) * 1000;
    }
  }
  return 0;
}

/**
 * Returns active in-progress manga/manhwa entries for the compact horizontal
 * "Continue Reading" strip. Always returns an empty array in Guest Mode or
 * when the user has no active chapters in progress.
 */
export function selectContinueReadingEntries<T extends ContinueReadingCandidate>(
  entries: readonly T[],
  isAuthenticated: boolean,
  limit = 10
): T[] {
  if (!isAuthenticated || !Array.isArray(entries) || entries.length === 0) {
    return [];
  }
  const active = entries.filter(
    (entry) => entry.status === 'watching' && (entry.episodesWatched ?? 0) > 0
  );
  if (active.length === 0) return [];
  return [...active]
    .sort((a, b) => entryUpdatedMillis(b.updatedAt) - entryUpdatedMillis(a.updatedAt))
    .slice(0, Math.max(1, limit));
}

