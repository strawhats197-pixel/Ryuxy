import {isMangaMedia} from './anilist';
import {isBookMedia} from './mediaUtils';
import {computeProgressBarPercent} from '../utils/watchProgress';
import {isCinemaMedia} from './tmdb';
import type {
  AnimeMedia,
  FriendProfile,
  GroupWatchlistEntry,
  MediaType,
  WatchlistEntry,
} from '../types/anime';

export type ContinueMediumKind = MediaType;

export interface ContinueWatchingItem {
  entry: WatchlistEntry;
  medium: ContinueMediumKind;
  mediumLabel: string;
  unitLabel: 'Ep' | 'Ch';
  progressPct: number;
  progressText: string;
  updatedAtMs: number;
}

export interface SquadActivityFeedItem {
  id: string;
  uid: string;
  displayName: string;
  avatarUrl?: string;
  anilistId: number;
  title: string;
  coverImage?: string;
  actionLabel: string;
  rating: number | null;
  mediaType?: MediaType;
  updatedAtMs: number;
}

export function extractTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof val === 'object') {
    const obj = val as {toMillis?: () => number; seconds?: number};
    if (typeof obj.toMillis === 'function') {
      try {
        const ms = obj.toMillis();
        return Number.isFinite(ms) ? ms : 0;
      } catch {
        return 0;
      }
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      return obj.seconds * 1000;
    }
  }
  return 0;
}

export function classifyWatchlistMedium(entry: Pick<
  WatchlistEntry,
  'anilistId' | 'mediaType' | 'format'
>): {
  medium: ContinueMediumKind;
  mediumLabel: string;
  unitLabel: 'Ep' | 'Ch';
} {
  if (isBookMedia({id: entry.anilistId, type: entry.mediaType, format: entry.format})) {
    return {medium: 'BOOK', mediumLabel: 'Book', unitLabel: 'Ch'};
  }
  if (isCinemaMedia({id: entry.anilistId, type: entry.mediaType})) {
    return {
      medium: 'CINEMA',
      mediumLabel: entry.format === 'MOVIE' ? 'Film' : 'Cinema',
      unitLabel: 'Ep',
    };
  }
  if (isMangaMedia({type: entry.mediaType, format: entry.format})) {
    return {medium: 'MANGA', mediumLabel: 'Manga', unitLabel: 'Ch'};
  }
  return {medium: 'ANIME', mediumLabel: 'Anime', unitLabel: 'Ep'};
}

export function buildContinueMediaItems(
  watchlistArray: WatchlistEntry[],
  limit = 10
): ContinueWatchingItem[] {
  const active = watchlistArray
    .filter((entry) => entry && entry.status === 'watching' && entry.anilistId > 0)
    .map((entry) => {
      const {medium, mediumLabel, unitLabel} = classifyWatchlistMedium(entry);
      const watched = Math.max(0, Math.floor(entry.episodesWatched || 0));
      const total =
        typeof entry.totalEpisodes === 'number' && entry.totalEpisodes > 0
          ? entry.totalEpisodes
          : null;
      const progressPct = total
        ? computeProgressBarPercent(watched, total, entry.status)
        : watched > 0
        ? 35
        : 8;
      const progressText = total
        ? `${unitLabel} ${watched} / ${total}`
        : `${unitLabel} ${watched}`;

      return {
        entry,
        medium,
        mediumLabel,
        unitLabel,
        progressPct,
        progressText,
        updatedAtMs: extractTimestampMs(entry.updatedAt),
      };
    });

  active.sort((a, b) => b.updatedAtMs - a.updatedAtMs || a.entry.anilistId - b.entry.anilistId);
  return active.slice(0, Math.max(1, limit));
}

export function buildSquadActivityItems(opts: {
  currentUid?: string | null;
  friendProfiles: FriendProfile[];
  groupWatchlist: GroupWatchlistEntry[];
  limit?: number;
}): SquadActivityFeedItem[] {
  const limit = Math.max(1, opts.limit ?? 12);
  const profileByUid = new Map<string, FriendProfile>();
  const deletedUids = new Set<string>();
  for (const fp of opts.friendProfiles || []) {
    if (!fp?.uid) continue;
    if (fp.deleted || fp.isDeleted) {
      deletedUids.add(fp.uid);
      continue;
    }
    if (opts.currentUid && fp.uid === opts.currentUid) continue;
    profileByUid.set(fp.uid, fp);
  }

  const deduped = new Map<string, SquadActivityFeedItem>();

  for (const gw of opts.groupWatchlist || []) {
    if (!gw || !gw.uid || !gw.anilistId) continue;
    if (opts.currentUid && gw.uid === opts.currentUid) continue;
    if (deletedUids.has(gw.uid)) continue;
    const friend = profileByUid.get(gw.uid);

    const rating =
      typeof gw.rating === 'number' && Number.isFinite(gw.rating) && gw.rating > 0
        ? gw.rating
        : null;
    const isCompleted = gw.status === 'completed';
    if (!isCompleted && rating === null) continue;

    const displayName =
      friend?.displayName?.trim() ||
      gw.userName?.trim() ||
      'Friend';
    const avatarUrl = friend?.photoURL || friend?.avatar || undefined;
    const updatedAtMs = extractTimestampMs(gw.updatedAt);
    const key = `${gw.uid}_${gw.anilistId}`;

    const actionLabel = isCompleted
      ? rating !== null
        ? `Completed · ★ ${rating}`
        : 'Completed'
      : `Rated ★ ${rating}`;

    const candidate: SquadActivityFeedItem = {
      id: key,
      uid: gw.uid,
      displayName,
      avatarUrl,
      anilistId: gw.anilistId,
      title: gw.title,
      coverImage: gw.coverImage,
      actionLabel,
      rating,
      mediaType: gw.mediaType,
      updatedAtMs,
    };

    const existing = deduped.get(key);
    if (!existing || candidate.updatedAtMs > existing.updatedAtMs) {
      deduped.set(key, candidate);
    }
  }

  // Enrich from public summary items on already-loaded friendProfiles if groupWatchlist doesn't already cover them
  for (const friend of profileByUid.values()) {
    const summaryItems = friend.watchlistItems ?? [];
    const friendUpdatedMs = extractTimestampMs(friend.updatedAt);
    for (const item of summaryItems) {
      if (!item?.anilistId || !item.title) continue;
      const rating =
        typeof item.rating === 'number' && Number.isFinite(item.rating) && item.rating > 0
          ? item.rating
          : null;
      const isCompleted = item.status === 'completed';
      if (!isCompleted && rating === null) continue;
      const key = `${friend.uid}_${item.anilistId}`;
      if (deduped.has(key)) continue;

      const actionLabel = isCompleted
        ? rating !== null
          ? `Completed · ★ ${rating}`
          : 'Completed'
        : `Rated ★ ${rating}`;

      deduped.set(key, {
        id: key,
        uid: friend.uid,
        displayName: friend.displayName || 'Friend',
        avatarUrl: friend.photoURL || friend.avatar || undefined,
        anilistId: item.anilistId,
        title: item.title,
        coverImage: item.coverImage,
        actionLabel,
        rating,
        mediaType: item.mediaType,
        updatedAtMs: friendUpdatedMs,
      });
    }
  }

  return Array.from(deduped.values())
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs || (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, limit);
}

export function selectTopRatedSeasonalAnime(
  items: AnimeMedia[],
  minPopularity = 10000,
  limit = 12
): AnimeMedia[] {
  const seenIds = new Set<number>();
  const seenMalIds = new Set<number>();
  const scored: AnimeMedia[] = [];

  for (const item of items || []) {
    if (!item || typeof item.id !== 'number') continue;
    if (seenIds.has(item.id)) continue;
    if (typeof item.idMal === 'number' && item.idMal > 0 && seenMalIds.has(item.idMal)) continue;
    if (typeof item.averageScore !== 'number' || item.averageScore <= 0) continue;

    seenIds.add(item.id);
    if (typeof item.idMal === 'number' && item.idMal > 0) seenMalIds.add(item.idMal);
    scored.push(item);
  }

  const popular = scored.filter((item) => (item.popularity ?? 0) >= minPopularity);
  const pool = popular.length >= Math.min(4, scored.length) ? popular : scored;

  pool.sort(
    (a, b) =>
      (b.averageScore ?? 0) - (a.averageScore ?? 0) ||
      (b.popularity ?? 0) - (a.popularity ?? 0)
  );

  return pool.slice(0, Math.max(1, limit));
}
