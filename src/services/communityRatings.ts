import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {db} from '../lib/firebase';
import type {MediaType, StaffRole} from '../types/anime';

export const MAX_COMMENT_LENGTH = 500;
export const COMMENT_COOLDOWN_SECONDS = 10;

export interface RatingAggregate {
  sum: number;
  count: number;
  avg: number;
}

export interface MediaRatingsDoc {
  titleSum: number;
  titleCount: number;
  titleAvg: number;
  episodes: Record<string, RatingAggregate>;
}

export interface UserMediaVoteDoc {
  titleRating: number | null;
  episodeRatings: Record<string, number>;
}

export interface MediaComment {
  id: string;
  uid: string;
  displayName: string;
  avatarUrl?: string;
  roleBadge?: StaffRole | '';
  text: string;
  episodeKey?: string | null;
  containsSpoilers: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtMs?: number;
}

export interface MediaCommunitySnapshot {
  aggregate: MediaRatingsDoc;
  userVote: UserMediaVoteDoc;
  comments: MediaComment[];
}

export function getMediaKey(input: {
  id: number;
  tmdbId?: number | null;
  cinemaKind?: 'movie' | 'tv' | null;
  mediaType?: MediaType | string | null;
  format?: string | null;
}): string {
  const mt = String(input.mediaType || 'ANIME').toUpperCase();
  const fmt = String(input.format || '').toUpperCase();
  if (mt === 'CINEMA' || input.tmdbId) {
    const kind = input.cinemaKind === 'movie' || fmt === 'MOVIE' ? 'movie' : 'tv';
    const numericId = input.tmdbId && input.tmdbId > 0 ? Math.abs(Math.floor(input.tmdbId)) : Math.abs(Math.floor(input.id));
    return `tmdb_${kind}_${numericId}`;
  }
  if (mt === 'MANGA' || fmt === 'MANGA' || fmt === 'NOVEL' || fmt === 'ONE_SHOT') {
    return `manga_${Math.abs(Math.floor(input.id))}`;
  }
  if (mt === 'BOOK' || fmt === 'BOOK' || fmt === 'EPUB' || fmt === 'PDF') {
    return `book_${Math.abs(Math.floor(input.id))}`;
  }
  return `anime_${Math.abs(Math.floor(input.id))}`;
}

export function buildEpisodeKey(seasonNumber: number | null | undefined, episodeNumber: number): string {
  const safeSeason = Math.max(1, Math.floor(seasonNumber || 1));
  const safeEp = Math.max(1, Math.floor(episodeNumber));
  return `s${safeSeason}_e${safeEp}`;
}

export function normalizeRating(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded < 1 || rounded > 10) return null;
  return rounded;
}

/**
 * Pure aggregate transition helper used by Firestore transactions & unit tests.
 * Adjusts sum & count accurately when creating, updating, or clearing a vote
 * without ever double-counting.
 */
export function computeRatingAggregateAfterVote(
  prevSum: number,
  prevCount: number,
  prevVote: number | null,
  nextVote: number | null
): RatingAggregate {
  let sum = Math.max(0, Number(prevSum) || 0);
  let count = Math.max(0, Math.floor(Number(prevCount) || 0));
  const cleanPrev = normalizeRating(prevVote);
  const cleanNext = normalizeRating(nextVote);

  if (cleanPrev !== null && cleanNext !== null) {
    sum = Math.max(0, sum - cleanPrev + cleanNext);
    if (count === 0) count = 1;
  } else if (cleanPrev === null && cleanNext !== null) {
    sum += cleanNext;
    count += 1;
  } else if (cleanPrev !== null && cleanNext === null) {
    sum = Math.max(0, sum - cleanPrev);
    count = Math.max(0, count - 1);
  }

  const avg = count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
  return {sum, count, avg};
}

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof (val as {toMillis?: () => number}).toMillis === 'function') {
    return (val as {toMillis: () => number}).toMillis();
  }
  if (typeof (val as {seconds?: number}).seconds === 'number') {
    return (val as {seconds: number}).seconds * 1000;
  }
  return 0;
}

export async function fetchMediaCommunityData(
  mediaKey: string,
  currentUid?: string | null
): Promise<MediaCommunitySnapshot> {
  const safeKey = mediaKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const empty: MediaCommunitySnapshot = {
    aggregate: {titleSum: 0, titleCount: 0, titleAvg: 0, episodes: {}},
    userVote: {titleRating: null, episodeRatings: {}},
    comments: [],
  };
  if (!safeKey) return empty;

  try {
    const aggRef = doc(db, 'mediaRatings', safeKey);
    const voteRef = currentUid ? doc(db, 'mediaRatings', safeKey, 'userVotes', currentUid) : null;
    const commentsQuery = query(
      collection(db, 'mediaRatings', safeKey, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const [aggSnap, voteSnap, commentsSnap] = await Promise.all([
      getDoc(aggRef).catch(() => null),
      voteRef ? getDoc(voteRef).catch(() => null) : Promise.resolve(null),
      getDocs(commentsQuery).catch(() => null),
    ]);

    const rawAgg = aggSnap && aggSnap.exists() ? (aggSnap.data() as Record<string, unknown>) : {};
    const episodesRaw =
      rawAgg.episodes && typeof rawAgg.episodes === 'object'
        ? (rawAgg.episodes as Record<string, Record<string, unknown>>)
        : {};
    const episodes: Record<string, RatingAggregate> = {};
    for (const [k, v] of Object.entries(episodesRaw)) {
      if (v && typeof v === 'object') {
        const sum = Math.max(0, Number(v.sum) || 0);
        const count = Math.max(0, Math.floor(Number(v.count) || 0));
        const avg = count > 0 ? Math.round((Number(v.avg) || sum / count) * 10) / 10 : 0;
        episodes[k] = {sum, count, avg};
      }
    }

    const titleSum = Math.max(0, Number(rawAgg.titleSum) || 0);
    const titleCount = Math.max(0, Math.floor(Number(rawAgg.titleCount) || 0));
    const titleAvg =
      titleCount > 0 ? Math.round((Number(rawAgg.titleAvg) || titleSum / titleCount) * 10) / 10 : 0;

    const rawVote =
      voteSnap && voteSnap.exists() ? (voteSnap.data() as Record<string, unknown>) : {};
    const epVotesRaw =
      rawVote.episodeRatings && typeof rawVote.episodeRatings === 'object'
        ? (rawVote.episodeRatings as Record<string, unknown>)
        : {};
    const episodeRatings: Record<string, number> = {};
    for (const [k, v] of Object.entries(epVotesRaw)) {
      const normalized = normalizeRating(v);
      if (normalized !== null) episodeRatings[k] = normalized;
    }

    const comments: MediaComment[] = [];
    if (commentsSnap) {
      commentsSnap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        comments.push({
          id: docSnap.id,
          uid: String(d.uid || ''),
          displayName: String(d.displayName || 'Collector'),
          avatarUrl: typeof d.avatarUrl === 'string' ? d.avatarUrl : '',
          roleBadge: (typeof d.roleBadge === 'string' ? d.roleBadge : '') as StaffRole | '',
          text: String(d.text || ''),
          episodeKey: typeof d.episodeKey === 'string' ? d.episodeKey : null,
          containsSpoilers: Boolean(d.containsSpoilers),
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
          createdAtMs: toTimestampMs(d.createdAt),
        });
      });
    }

    return {
      aggregate: {titleSum, titleCount, titleAvg, episodes},
      userVote: {
        titleRating: normalizeRating(rawVote.titleRating),
        episodeRatings,
      },
      comments,
    };
  } catch {
    return empty;
  }
}

export async function submitTitleVote(
  mediaKey: string,
  uid: string,
  rating: number | null
): Promise<{aggregate: MediaRatingsDoc; userVote: UserMediaVoteDoc; isFirstVote: boolean}> {
  const safeKey = mediaKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const cleanRating = normalizeRating(rating);
  const aggRef = doc(db, 'mediaRatings', safeKey);
  const voteRef = doc(db, 'mediaRatings', safeKey, 'userVotes', uid);

  return runTransaction(db, async (tx) => {
    const [aggSnap, voteSnap] = await Promise.all([tx.get(aggRef), tx.get(voteRef)]);
    const aggData = aggSnap.exists() ? (aggSnap.data() as Record<string, unknown>) : {};
    const voteData = voteSnap.exists() ? (voteSnap.data() as Record<string, unknown>) : {};

    const prevVote = normalizeRating(voteData.titleRating);
    const prevSum = Number(aggData.titleSum) || 0;
    const prevCount = Number(aggData.titleCount) || 0;
    const nextTitleAgg = computeRatingAggregateAfterVote(prevSum, prevCount, prevVote, cleanRating);

    const existingEpisodes =
      aggData.episodes && typeof aggData.episodes === 'object'
        ? (aggData.episodes as Record<string, RatingAggregate>)
        : {};
    const existingEpVotes =
      voteData.episodeRatings && typeof voteData.episodeRatings === 'object'
        ? (voteData.episodeRatings as Record<string, number>)
        : {};

    const nextAgg: MediaRatingsDoc = {
      titleSum: nextTitleAgg.sum,
      titleCount: nextTitleAgg.count,
      titleAvg: nextTitleAgg.avg,
      episodes: existingEpisodes,
    };
    const nextVote: UserMediaVoteDoc = {
      titleRating: cleanRating,
      episodeRatings: existingEpVotes,
    };

    tx.set(
      aggRef,
      {
        ...nextAgg,
        updatedAt: serverTimestamp(),
      },
      {merge: true}
    );
    tx.set(
      voteRef,
      {
        uid,
        ...nextVote,
        updatedAt: serverTimestamp(),
      },
      {merge: true}
    );

    return {
      aggregate: nextAgg,
      userVote: nextVote,
      isFirstVote: prevVote === null && cleanRating !== null,
    };
  });
}

export async function submitEpisodeVote(
  mediaKey: string,
  uid: string,
  episodeKey: string,
  rating: number | null
): Promise<{aggregate: MediaRatingsDoc; userVote: UserMediaVoteDoc; isFirstVote: boolean}> {
  const safeKey = mediaKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const safeEpKey = episodeKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const cleanRating = normalizeRating(rating);
  const aggRef = doc(db, 'mediaRatings', safeKey);
  const voteRef = doc(db, 'mediaRatings', safeKey, 'userVotes', uid);

  return runTransaction(db, async (tx) => {
    const [aggSnap, voteSnap] = await Promise.all([tx.get(aggRef), tx.get(voteRef)]);
    const aggData = aggSnap.exists() ? (aggSnap.data() as Record<string, unknown>) : {};
    const voteData = voteSnap.exists() ? (voteSnap.data() as Record<string, unknown>) : {};

    const existingEpisodes =
      aggData.episodes && typeof aggData.episodes === 'object'
        ? {...(aggData.episodes as Record<string, RatingAggregate>)}
        : {};
    const existingEpVotes =
      voteData.episodeRatings && typeof voteData.episodeRatings === 'object'
        ? {...(voteData.episodeRatings as Record<string, number>)}
        : {};

    const prevVote = normalizeRating(existingEpVotes[safeEpKey]);
    const prevEpAgg = existingEpisodes[safeEpKey] || {sum: 0, count: 0, avg: 0};
    const nextEpAgg = computeRatingAggregateAfterVote(
      prevEpAgg.sum,
      prevEpAgg.count,
      prevVote,
      cleanRating
    );

    if (nextEpAgg.count > 0) {
      existingEpisodes[safeEpKey] = nextEpAgg;
    } else {
      delete existingEpisodes[safeEpKey];
    }

    if (cleanRating !== null) {
      existingEpVotes[safeEpKey] = cleanRating;
    } else {
      delete existingEpVotes[safeEpKey];
    }

    const nextAgg: MediaRatingsDoc = {
      titleSum: Math.max(0, Number(aggData.titleSum) || 0),
      titleCount: Math.max(0, Math.floor(Number(aggData.titleCount) || 0)),
      titleAvg: Math.max(0, Number(aggData.titleAvg) || 0),
      episodes: existingEpisodes,
    };
    const nextVote: UserMediaVoteDoc = {
      titleRating: normalizeRating(voteData.titleRating),
      episodeRatings: existingEpVotes,
    };

    tx.set(
      aggRef,
      {
        ...nextAgg,
        updatedAt: serverTimestamp(),
      },
      {merge: true}
    );
    tx.set(
      voteRef,
      {
        uid,
        ...nextVote,
        updatedAt: serverTimestamp(),
      },
      {merge: true}
    );

    return {
      aggregate: nextAgg,
      userVote: nextVote,
      isFirstVote: prevVote === null && cleanRating !== null,
    };
  });
}

export async function postMediaComment(params: {
  mediaKey: string;
  uid: string;
  displayName: string;
  avatarUrl?: string;
  roleBadge?: StaffRole | '';
  text: string;
  episodeKey?: string | null;
  containsSpoilers: boolean;
}): Promise<MediaComment> {
  const safeKey = params.mediaKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const cleanText = params.text.trim().slice(0, MAX_COMMENT_LENGTH);
  if (!cleanText) {
    throw new Error('Comment cannot be empty.');
  }

  const cleanEpKey = params.episodeKey
    ? params.episodeKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
    : null;

  const payload = {
    uid: params.uid,
    displayName: (params.displayName || 'Collector').trim().slice(0, 60),
    avatarUrl: (params.avatarUrl || '').trim().slice(0, 1500),
    roleBadge: (params.roleBadge || '') as StaffRole | '',
    text: cleanText,
    episodeKey: cleanEpKey,
    containsSpoilers: Boolean(params.containsSpoilers),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, 'mediaRatings', safeKey, 'comments'), payload);
  return {
    id: ref.id,
    ...payload,
    createdAtMs: Date.now(),
  };
}

export async function updateMediaComment(params: {
  mediaKey: string;
  commentId: string;
  text: string;
  containsSpoilers: boolean;
}): Promise<void> {
  const safeKey = params.mediaKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const cleanText = params.text.trim().slice(0, MAX_COMMENT_LENGTH);
  if (!cleanText) {
    throw new Error('Comment cannot be empty.');
  }
  const ref = doc(db, 'mediaRatings', safeKey, 'comments', params.commentId);
  await updateDoc(ref, {
    text: cleanText,
    containsSpoilers: Boolean(params.containsSpoilers),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteMediaComment(mediaKey: string, commentId: string): Promise<void> {
  const safeKey = mediaKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const ref = doc(db, 'mediaRatings', safeKey, 'comments', commentId);
  await deleteDoc(ref);
}
