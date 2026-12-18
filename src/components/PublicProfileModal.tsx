import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {doc, getDoc} from 'firebase/firestore';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Film,
  Flag,
  Flame,
  Heart,
  Loader2,
  Lock,
  RotateCcw,
  Send,
  Shuffle,
  Sparkles,
  Trophy,
  Tv,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {deriveFriendCode, useVault} from '../context/VaultContext';
import {db} from '../lib/firebase';
import {getPreferredTitle, searchAnime} from '../services/anilist';
import {
  computeEffectiveXp,
  computeLifetimeLevel,
  getLevelTitle,
  resolveSafeMemberAvatar,
} from '../services/appMeta';
import {
  computeCategoryBreakdown,
  computeGlobalTop5Badges,
  computeSharedHighRatedFavorites,
  getEffectiveUserRole,
  getWaveEvolutionProfile,
  pickUnseenFriendRecommendation,
  resolveDisplayedTop5Badges,
  UnseenRecommendationCandidate,
} from '../services/part2Logic';
import {isSafeExternalUrl} from '../services/urlSafety';
import {
  DEFAULT_PROFILE_BANNER_PRESET,
  getProfileBannerPreset,
} from '../services/profileBanners';
import {
  AnimeMedia,
  ContentMix,
  FriendProfile,
  GroupWatchlistEntry,
  PublicUserDoc,
  WatchlistEntry,
} from '../types/anime';
import {
  LevelTitlePill,
  StaffRoleBadge,
  Top5GlobalBadgePill,
} from './SovereignRoleBadge';
import {
  CollectorEmblemKey,
  getCollectorEmblemForLevel,
  getCollectorEmblemMeta,
  getLevelEmblemKeyForLevel,
} from '../services/collectorEmblems';
import {CollectorEmblem, CollectorEmblemAssemblyStage} from './CollectorEmblem';
import {CollectorAvatarMedallion} from './CollectorAvatarMedallion';
import {
  computeTopGenresByMedium,
  ContentMixDonut,
  DonutSourceEntry,
} from './ContentMixDonut';
import {NavPerimeterEnergyWave, resolveUserWaveCoatKey} from './NavEnergyWave';

const PUBLIC_USER_CACHE_TTL_MS = 5 * 60 * 1000;
const publicUserDocCache = new Map<string, {data: PublicUserDoc | null; fetchedAt: number}>();

interface PublicProfileModalProps {
  onSelectAnimeId?: (anilistId: number) => void;
}

function computeTasteMatchScore(
  myMap: Record<number, WatchlistEntry>,
  otherEntries: GroupWatchlistEntry[]
): number {
  const mine = Object.values(myMap);
  if (mine.length === 0 || otherEntries.length === 0) return 0;

  let shared = 0;
  let scoreSum = 0;
  for (const oe of otherEntries) {
    const me = myMap[oe.anilistId];
    if (!me) continue;
    shared += 1;
    if (typeof me.rating === 'number' && typeof oe.rating === 'number') {
      scoreSum += 1 - Math.abs(me.rating - oe.rating) / 10;
    } else {
      scoreSum += 0.8;
    }
  }
  const union = new Set([
    ...mine.map((e) => e.anilistId),
    ...otherEntries.map((e) => e.anilistId),
  ]).size;
  if (union === 0) return 0;

  if (shared === 0) {
    const myGenres = new Map<string, number>();
    mine.forEach((m) =>
      (m.genres ?? []).forEach((g) => myGenres.set(g, (myGenres.get(g) ?? 0) + 1))
    );
    const otherGenres = new Set<string>();
    otherEntries.forEach((o) => (o.genres ?? []).forEach((g) => otherGenres.add(g)));
    let overlap = 0;
    otherGenres.forEach((g) => {
      if (myGenres.has(g)) overlap += 1;
    });
    const denom = Math.max(myGenres.size, otherGenres.size, 1);
    return Math.min(68, Math.round((overlap / denom) * 65));
  }

  const jaccard = shared / Math.max(union, 1);
  const ratingCompat = scoreSum / shared;
  return Math.min(99, Math.max(25, Math.round((jaccard * 0.45 + ratingCompat * 0.55) * 100)));
}

function deriveContentMixFromGroup(entries: GroupWatchlistEntry[]): ContentMix {
  const total = entries.length;
  if (total === 0) {
    return {
      animePct: 0,
      mangaPct: 0,
      cinemaPct: 0,
      animeCount: 0,
      mangaCount: 0,
      cinemaCount: 0,
      moviePct: 0,
      seriesPct: 0,
      kdramaPct: 0,
      totalTracked: 0,
    };
  }
  let anime = 0;
  let manga = 0;
  let book = 0;
  let movie = 0;
  let series = 0;
  let kdrama = 0;
  for (const e of entries) {
    const isBook =
      e.mediaType === 'BOOK' ||
      e.format === 'BOOK' ||
      e.format === 'EPUB' ||
      e.format === 'PDF' ||
      (typeof e.anilistId === 'number' && e.anilistId >= 40_000_000 && e.anilistId < 100_000_000);
    const isCinema =
      !isBook &&
      (e.mediaType === 'CINEMA' ||
        Boolean(e.tmdbId) ||
        (typeof e.anilistId === 'number' && e.anilistId >= 100_000_000));
    const isManga =
      !isBook &&
      !isCinema &&
      (e.mediaType === 'MANGA' ||
        e.format === 'MANGA' ||
        e.format === 'NOVEL' ||
        e.format === 'ONE_SHOT');
    if (isBook) {
      book += 1;
    } else if (isManga) {
      manga += 1;
    } else if (isCinema) {
      const isKd = e.countryOfOrigin === 'KR';
      if (isKd) kdrama += 1;
      else if (e.format === 'MOVIE') movie += 1;
      else series += 1;
    } else {
      anime += 1;
    }
  }
  const cinema = movie + series + kdrama;
  return {
    animePct: Math.round((anime / total) * 100),
    mangaPct: Math.round((manga / total) * 100),
    cinemaPct: Math.round((cinema / total) * 100),
    bookPct: Math.round((book / total) * 100),
    animeCount: anime,
    mangaCount: manga,
    cinemaCount: cinema,
    bookCount: book,
    moviePct: Math.round((movie / total) * 100),
    seriesPct: Math.round((series / total) * 100),
    kdramaPct: Math.round((kdrama / total) * 100),
    totalTracked: total,
  };
}

export const PublicProfileModal: React.FC<PublicProfileModalProps> = ({onSelectAnimeId}) => {
  const {
    user,
    publicProfileUid,
    closePublicProfile,
    friendProfiles,
    groupWatchlist,
    watchlist,
    watchlistArray,
    myFriendUids,
    incomingFriendRequests,
    outgoingFriendRequests,
    sendFriendRequest,
    acceptFriendRequest,
    removeFriend,
    requestSignIn,
    reportUserProfile,
    sendCommunityMessage,
    deletedUids,
    staffSettings,
    sentinelUids,
    preferences,
    activeAvatarUrl,
    currentUserProfile,
    xpStats,
    contentMix: liveContentMix,
    friendCode: myFriendCode,
    arenaScores,
    userRole,
    isOwner,
    isAdmin,
    isListPublic: myIsListPublic,
    acquireScope,
  } = useVault();

  const isSelf = Boolean(user && publicProfileUid && user.uid === publicProfileUid);

  const [busyAction, setBusyAction] = useState(false);
  const [forceRefreshVersion, setForceRefreshVersion] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [shelfFilter, setShelfFilter] = useState<'all' | 'watching' | 'completed'>('all');
  const [userProfileDoc, setUserProfileDoc] = useState<PublicUserDoc | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  const [recommendOpen, setRecommendOpen] = useState(false);
  const [recommendQuery, setRecommendQuery] = useState('');
  const [recommendResults, setRecommendResults] = useState<AnimeMedia[]>([]);
  const [searchingRecommend, setSearchingRecommend] = useState(false);
  const [sendingRecommend, setSendingRecommend] = useState(false);
  const [recommendFeedback, setRecommendFeedback] = useState<string | null>(null);

  const [unseenPool, setUnseenPool] = useState<UnseenRecommendationCandidate[]>([]);
  const [pickingUnseen, setPickingUnseen] = useState(false);
  const [unseenPick, setUnseenPick] = useState<UnseenRecommendationCandidate | null>(null);
  const [unseenExcludeIds, setUnseenExcludeIds] = useState<number[]>([]);
  const [unseenError, setUnseenError] = useState<string | null>(null);
  const [previewEmblemKey, setPreviewEmblemKey] = useState<CollectorEmblemKey | null>(null);
  const [previewReplayKey, setPreviewReplayKey] = useState(0);
  const mountedRef = useRef(true);
  const activeUidRef = useRef(publicProfileUid);
  const friendActionReqIdRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  activeUidRef.current = publicProfileUid;

  useEffect(() => {
    setPreviewEmblemKey(null);
  }, [publicProfileUid]);

  useEffect(() => {
    if (!previewEmblemKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPreviewEmblemKey(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [previewEmblemKey]);

  useEffect(
    () => (publicProfileUid ? acquireScope('social') : undefined),
    [publicProfileUid, acquireScope]
  );

  useEffect(() => {
    const onForceSynced = () => {
      publicUserDocCache.clear();
      setForceRefreshVersion((v) => v + 1);
    };
    window.addEventListener('ryuxy:profile-force-synced', onForceSynced);
    return () => window.removeEventListener('ryuxy:profile-force-synced', onForceSynced);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    friendActionReqIdRef.current += 1;
    setBusyAction(false);
    setCopiedCode(false);
    setShelfFilter('all');
    setReportOpen(false);
    setReportReason('');
    setReportMsg(null);
    setRecommendOpen(false);
    setRecommendQuery('');
    setRecommendResults([]);
    setRecommendFeedback(null);
    setUnseenPick(null);
    setUnseenExcludeIds([]);
    setUnseenError(null);
    setPickingUnseen(false);
    setSendingRecommend(false);
    setSubmittingReport(false);
    if (!publicProfileUid) {
      setUserProfileDoc(null);
      return;
    }
    const cached = publicUserDocCache.get(publicProfileUid);
    if (cached && Date.now() - cached.fetchedAt < PUBLIC_USER_CACHE_TTL_MS) {
      setUserProfileDoc(cached.data);
      return;
    }
    let cancelled = false;
    void getDoc(doc(db, 'users', publicProfileUid))
      .then((snap) => {
        if (cancelled) return;
        const data = snap.exists() ? (snap.data() as PublicUserDoc) : null;
        publicUserDocCache.set(publicProfileUid, {data, fetchedAt: Date.now()});
        setUserProfileDoc(data);
      })
      .catch(() => {
        // Non-blocking fallback when user doc is not readable, quota-limited, or offline
      });
    return () => {
      cancelled = true;
    };
  }, [publicProfileUid, forceRefreshVersion]);

  useEffect(() => {
    if (!recommendOpen) return;
    const q = recommendQuery.trim();
    if (q.length < 2) {
      setRecommendResults([]);
      setSearchingRecommend(false);
      return;
    }
    let active = true;
    setSearchingRecommend(true);
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 5, sort: 'POPULARITY_DESC'})
        .then((res) => {
          if (active) setRecommendResults(res);
        })
        .catch(() => {
          if (active) setRecommendResults([]);
        })
        .finally(() => {
          if (active) setSearchingRecommend(false);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [recommendOpen, recommendQuery]);

  const profile = useMemo(
    () =>
      publicProfileUid ? friendProfiles.find((p) => p.uid === publicProfileUid) ?? null : null,
    [friendProfiles, publicProfileUid]
  );

  const isListPublic = useMemo(() => {
    if (isSelf) return myIsListPublic;
    if (typeof userProfileDoc?.isListPublic === 'boolean') return userProfileDoc.isListPublic;
    if (typeof profile?.isListPublic === 'boolean') return profile.isListPublic;
    return true;
  }, [isSelf, myIsListPublic, userProfileDoc?.isListPublic, profile?.isListPublic]);

  const userEntries = useMemo(() => {
    if (!publicProfileUid || !isListPublic) return [];
    if (isSelf) {
      const selfDisplayName =
        currentUserProfile.displayName || user?.displayName || 'Ryuxy Member';
      return watchlistArray.map((item) => ({
        uid: publicProfileUid,
        userName: selfDisplayName,
        anilistId: item.anilistId,
        tmdbId: item.tmdbId ?? null,
        title: item.title,
        coverImage: item.coverImage,
        format: item.format,
        mediaType: item.mediaType,
        countryOfOrigin: item.countryOfOrigin,
        status: item.status,
        episodesWatched: item.episodesWatched,
        rating: item.rating ?? null,
        mustWatch: item.mustWatch ?? false,
        genres: Array.isArray(item.genres) ? item.genres : [],
        visibility: 'friends' as const,
      }));
    }
    const byId = new Map<number, GroupWatchlistEntry>();
    const displayName =
      userProfileDoc?.displayName || profile?.displayName || 'Ryuxy Member';

    // First populate from users/{uid}.watchlistItems if synced
    if (Array.isArray(userProfileDoc?.watchlistItems)) {
      for (const item of userProfileDoc.watchlistItems) {
        if (!item || typeof item.anilistId !== 'number') continue;
        byId.set(item.anilistId, {
          uid: publicProfileUid,
          userName: displayName,
          anilistId: item.anilistId,
          tmdbId: item.tmdbId ?? null,
          title: item.title,
          coverImage: item.coverImage,
          format: item.format,
          mediaType: item.mediaType,
          countryOfOrigin: item.countryOfOrigin,
          status: item.status,
          episodesWatched: item.episodesWatched,
          rating: item.rating ?? null,
          mustWatch: false,
          genres: Array.isArray(item.genres) ? item.genres : [],
          visibility: 'friends',
        });
      }
    }

    // Merge friend-group shared entries (preserves live activity updates & richer ratings)
    for (const entry of groupWatchlist) {
      if (entry.uid !== publicProfileUid) continue;
      const existing = byId.get(entry.anilistId);
      if (!existing) {
        byId.set(entry.anilistId, entry);
      } else {
        byId.set(entry.anilistId, {
          ...existing,
          ...entry,
          genres:
            entry.genres && entry.genres.length > 0 ? entry.genres : existing.genres,
        });
      }
    }

    return Array.from(byId.values());
  }, [
    publicProfileUid,
    isSelf,
    isListPublic,
    watchlistArray,
    currentUserProfile.displayName,
    user?.displayName,
    userProfileDoc?.displayName,
    userProfileDoc?.watchlistItems,
    profile?.displayName,
    groupWatchlist,
  ]);

  const filteredEntries = useMemo(() => {
    if (shelfFilter === 'all') return userEntries;
    return userEntries.filter((e) => e.status === shelfFilter);
  }, [userEntries, shelfFilter]);

  const tasteMatch = useMemo(() => {
    if (!publicProfileUid || publicProfileUid === user?.uid || !isListPublic) return null;
    return computeTasteMatchScore(watchlist, userEntries);
  }, [publicProfileUid, user?.uid, isListPublic, watchlist, userEntries]);

  const contentMix = useMemo<ContentMix>(() => {
    if (isSelf) return liveContentMix;
    const derived = isListPublic && userEntries.length > 0 ? deriveContentMixFromGroup(userEntries) : null;
    const stored =
      userProfileDoc?.contentMix && userProfileDoc.contentMix.totalTracked > 0
        ? userProfileDoc.contentMix
        : profile?.contentMix && profile.contentMix.totalTracked > 0
        ? profile.contentMix
        : null;
    if (stored && derived) {
      if (
        derived.totalTracked > stored.totalTracked ||
        ((derived.mangaCount ?? 0) > 0 && (stored.mangaCount ?? 0) === 0)
      ) {
        return derived;
      }
      return stored;
    }
    if (stored) return stored;
    if (derived) return derived;
    return {
      animePct: 0,
      mangaPct: 0,
      cinemaPct: 0,
      animeCount: 0,
      mangaCount: 0,
      cinemaCount: 0,
      totalTracked: 0,
    };
  }, [isSelf, liveContentMix, userProfileDoc?.contentMix, profile?.contentMix, isListPublic, userEntries]);

  const mergedTopGenres = useMemo(
    () =>
      isSelf
        ? computeTopGenresByMedium(watchlistArray)
        : userProfileDoc?.topGenres ?? profile?.topGenres,
    [isSelf, watchlistArray, userProfileDoc?.topGenres, profile?.topGenres]
  );

  const donutEntries = useMemo<DonutSourceEntry[] | undefined>(() => {
    if (!isListPublic) return undefined;
    return userEntries;
  }, [isListPublic, userEntries]);

  const sharedTitles = useMemo(() => {
    if (!publicProfileUid || publicProfileUid === user?.uid || !isListPublic) return [];
    return userEntries
      .map((friendEntry) => {
        const mine = watchlist[friendEntry.anilistId];
        if (!mine) return null;
        return {friendEntry, myEntry: mine};
      })
      .filter((pair): pair is {friendEntry: GroupWatchlistEntry; myEntry: WatchlistEntry} => pair !== null)
      .slice(0, 20);
  }, [publicProfileUid, user?.uid, isListPublic, userEntries, watchlist]);

  const topRatedEntries = useMemo(() => {
    if (!isListPublic) return [];
    return userEntries
      .filter((e) => typeof e.rating === 'number' && e.rating >= 8)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
      .slice(0, 10);
  }, [isListPublic, userEntries]);

  const myQuickRecommendPicks = useMemo(
    () =>
      [...watchlistArray]
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.episodesWatched - a.episodesWatched)
        .slice(0, 5),
    [watchlistArray]
  );

  const userGroupRawEntries = useMemo(
    () =>
      publicProfileUid
        ? groupWatchlist.filter((w) => w.uid === publicProfileUid)
        : [],
    [groupWatchlist, publicProfileUid]
  );

  const sharedHighRatedFavorites = useMemo(() => {
    if (!publicProfileUid || publicProfileUid === user?.uid || !isListPublic) return [];
    const friendCandidateSource = userEntries.length > 0 ? userEntries : userGroupRawEntries;
    return computeSharedHighRatedFavorites(watchlistArray, friendCandidateSource, 8.5, 10);
  }, [publicProfileUid, user?.uid, isListPublic, watchlistArray, userEntries, userGroupRawEntries]);

  const publicTop5Badges = useMemo(() => {
    if (!publicProfileUid) return [];
    const byUid = new Map<string, GroupWatchlistEntry[]>();
    for (const item of groupWatchlist) {
      if (!item?.uid) continue;
      const list = byUid.get(item.uid) ?? [];
      list.push(item);
      byUid.set(item.uid, list);
    }
    const selfUid = user?.uid ?? null;
    const buildLiveSelfParticipant = (base?: FriendProfile) => {
      if (!selfUid) return null;
      const myArenaScores = arenaScores.filter((s) => s.uid === selfUid);
      const liveSelf = computeCategoryBreakdown(watchlistArray, myArenaScores);
      const myCompletedCount = watchlistArray.filter((item) => item.status === 'completed').length;
      const selfEff = computeEffectiveXp({
        lifetimeXP: xpStats.lifetimeXP,
        episodesCount: liveSelf.episodesCount,
        chaptersCount: liveSelf.chaptersCount,
        booksCount: liveSelf.booksCount,
        cinemaCount: liveSelf.cinemaCount,
        completedCount: myCompletedCount,
        animeXp: liveSelf.animeXp,
        mangaXp: liveSelf.mangaXp,
        booksXp: liveSelf.booksXp,
        cinemaXp: liveSelf.cinemaXp,
        arenaXp: liveSelf.arenaXp,
      });
      return {
        ...(base ?? {
          uid: selfUid,
          displayName: currentUserProfile.displayName || user?.displayName || 'Ryuxy Member',
          episodesWatched: liveSelf.episodesCount,
          chaptersRead: liveSelf.chaptersCount,
          moviesWatched: liveSelf.cinemaCount,
          completedCount: myCompletedCount,
          visibility: 'friends' as const,
        }),
        uid: selfUid,
        displayName:
          currentUserProfile.displayName ||
          user?.displayName ||
          base?.displayName ||
          'Ryuxy Member',
        username: currentUserProfile.username || base?.username,
        role: getEffectiveUserRole(selfUid, userRole, {
          isOwner,
          isAdmin,
          sentinelUids,
          staffSettings,
        }),
        lifetimeXP: selfEff.lifetimeXp,
        episodesCount: liveSelf.episodesCount,
        chaptersCount: liveSelf.chaptersCount,
        booksCount: liveSelf.booksCount,
        cinemaCount: liveSelf.cinemaCount,
        completedCount: myCompletedCount,
        animeXp: liveSelf.animeXp,
        mangaXp: liveSelf.mangaXp,
        booksXp: liveSelf.booksXp,
        cinemaXp: liveSelf.cinemaXp,
        arenaXp: liveSelf.arenaXp,
        arenaWins: liveSelf.arenaWins,
        episodesWatched: liveSelf.episodesCount,
        chaptersRead: liveSelf.chaptersCount,
        moviesWatched: liveSelf.cinemaCount,
        featuredTop5Categories: currentUserProfile.featuredTop5Categories,
      };
    };

    const participants = friendProfiles.map((fp) => {
      if (isSelf && selfUid && fp.uid === selfUid) {
        return buildLiveSelfParticipant(fp)!;
      }
      const fpGroup = byUid.get(fp.uid) ?? [];
      const docMatch = fp.uid === publicProfileUid ? userProfileDoc : null;
      const watchlistItems =
        Array.isArray(docMatch?.watchlistItems) && docMatch.watchlistItems.length > 0
          ? docMatch.watchlistItems
          : fpGroup.length > 0
          ? fpGroup
          : fp.watchlistItems;
      const breakdown =
        Array.isArray(watchlistItems) && watchlistItems.length > 0
          ? computeCategoryBreakdown(
              watchlistItems.map((w) => ({
                mediaType: (w.mediaType as WatchlistEntry['mediaType']) || 'ANIME',
                format: (w.format as WatchlistEntry['format']) || 'TV',
                status: (w.status as WatchlistEntry['status']) || 'watching',
                episodesWatched: w.episodesWatched || 0,
              }))
            )
          : null;
      return {
        ...fp,
        role: getEffectiveUserRole(fp.uid, docMatch?.role || fp.role, {
          isOwner: docMatch?.isOwner === true,
          sentinelUids,
          staffSettings,
        }),
        lifetimeXP: Math.max(docMatch?.lifetimeXP ?? 0, docMatch?.xp ?? 0, fp.lifetimeXP ?? 0, fp.xp ?? 0),
        episodesCount: Math.max(fp.episodesWatched ?? 0, breakdown?.episodesCount ?? 0),
        chaptersCount: Math.max(fp.chaptersRead ?? 0, breakdown?.chaptersCount ?? 0),
        booksCount: Math.max(fp.booksCount ?? 0, breakdown?.booksCount ?? 0),
        cinemaCount: Math.max(fp.moviesWatched ?? 0, fp.cinemaCount ?? 0, breakdown?.cinemaCount ?? 0),
        animeXp: Math.max(fp.animeXp ?? 0, breakdown?.animeXp ?? 0),
        mangaXp: Math.max(fp.mangaXp ?? 0, breakdown?.mangaXp ?? 0),
        booksXp: Math.max(fp.booksXp ?? 0, breakdown?.booksXp ?? 0),
        cinemaXp: Math.max(fp.cinemaXp ?? 0, breakdown?.cinemaXp ?? 0),
        watchlistItems,
      };
    });
    if (isSelf && selfUid && !participants.some((p) => p.uid === selfUid)) {
      const liveSelfParticipant = buildLiveSelfParticipant();
      if (liveSelfParticipant) participants.push(liveSelfParticipant);
    }
    return computeGlobalTop5Badges(participants, publicProfileUid);
  }, [
    friendProfiles,
    groupWatchlist,
    publicProfileUid,
    userProfileDoc,
    sentinelUids,
    staffSettings,
    isSelf,
    user?.uid,
    user?.displayName,
    watchlistArray,
    arenaScores,
    xpStats.lifetimeXP,
    currentUserProfile.displayName,
    currentUserProfile.username,
    currentUserProfile.featuredTop5Categories,
    userRole,
    isOwner,
    isAdmin,
  ]);

  const displayedPublicTop5Badges = useMemo(() => {
    const preferred =
      publicProfileUid === user?.uid
        ? currentUserProfile.featuredTop5Categories
        : userProfileDoc?.featuredTop5Categories ?? profile?.featuredTop5Categories;
    return resolveDisplayedTop5Badges(publicTop5Badges, preferred, 2);
  }, [
    publicTop5Badges,
    publicProfileUid,
    user?.uid,
    currentUserProfile.featuredTop5Categories,
    userProfileDoc?.featuredTop5Categories,
    profile?.featuredTop5Categories,
  ]);

  if (!publicProfileUid) return null;

  const isAccountRemoved =
    deletedUids.includes(publicProfileUid) ||
    (staffSettings.bannedUids ?? []).includes(publicProfileUid) ||
    profile?.deleted === true ||
    profile?.isDeleted === true ||
    userProfileDoc?.deleted === true ||
    userProfileDoc?.isDeleted === true;

  if (isAccountRemoved) {
    return typeof document !== 'undefined'
      ? createPortal(
          <div
            onClick={closePublicProfile}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label="Account Unavailable"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="rx-glass-panel w-full max-w-sm rounded-2xl border border-white/15 p-6 text-center space-y-4"
            >
              <p className="text-sm font-semibold text-white">
                This account has been deleted or is no longer available.
              </p>
              <button
                type="button"
                onClick={closePublicProfile}
                className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
              >
                Close
              </button>
            </div>
          </div>,
          document.body
        )
      : null;
  }

  const isFriend = myFriendUids.includes(publicProfileUid);
  const incomingReq = incomingFriendRequests.find((r) => r.fromUid === publicProfileUid) ?? null;
  const outgoingReq = outgoingFriendRequests.find((r) => r.toUid === publicProfileUid) ?? null;

  const myArenaScores = isSelf && user ? arenaScores.filter((s) => s.uid === user.uid) : [];
  const liveSelfBreakdown = isSelf ? computeCategoryBreakdown(watchlistArray, myArenaScores) : null;

  const mergedEntriesForStats = userEntries.length > 0 ? userEntries : userGroupRawEntries;
  const entriesBreakdown =
    !isSelf && mergedEntriesForStats.length > 0
      ? computeCategoryBreakdown(
          mergedEntriesForStats.map((w) => ({
            mediaType: (w.mediaType as WatchlistEntry['mediaType']) || 'ANIME',
            format: (w.format as WatchlistEntry['format']) || 'TV',
            status: (w.status as WatchlistEntry['status']) || 'watching',
            episodesWatched: w.episodesWatched || 0,
          }))
        )
      : null;

  const episodesCount =
    isSelf && liveSelfBreakdown
      ? liveSelfBreakdown.episodesCount
      : Math.max(
          userProfileDoc?.episodesWatched ?? 0,
          userProfileDoc?.episodesCount ?? 0,
          profile?.episodesWatched ?? 0,
          profile?.episodesCount ?? 0,
          entriesBreakdown?.episodesCount ?? 0
        );
  const chaptersCount =
    isSelf && liveSelfBreakdown
      ? liveSelfBreakdown.chaptersCount
      : Math.max(
          userProfileDoc?.chaptersRead ?? 0,
          userProfileDoc?.chaptersCount ?? 0,
          profile?.chaptersRead ?? 0,
          profile?.chaptersCount ?? 0,
          entriesBreakdown?.chaptersCount ?? 0
        );
  const moviesCount =
    isSelf && liveSelfBreakdown
      ? liveSelfBreakdown.cinemaCount
      : Math.max(
          userProfileDoc?.moviesWatched ?? 0,
          userProfileDoc?.cinemaCount ?? 0,
          profile?.moviesWatched ?? 0,
          profile?.cinemaCount ?? 0,
          entriesBreakdown?.cinemaCount ?? 0
        );
  const booksCount =
    isSelf && liveSelfBreakdown
      ? liveSelfBreakdown.booksCount
      : Math.max(profile?.booksCount ?? 0, entriesBreakdown?.booksCount ?? 0);
  const completedCount = isSelf
    ? watchlistArray.filter((w) => w.status === 'completed').length
    : Math.max(
        userProfileDoc?.completedCount ?? 0,
        profile?.completedCount ?? 0,
        mergedEntriesForStats.filter((w) => w.status === 'completed').length
      );

  const xpInput =
    isSelf && liveSelfBreakdown
      ? {
          lifetimeXP: xpStats.lifetimeXP,
          episodesWatched: episodesCount,
          chaptersRead: chaptersCount,
          moviesWatched: moviesCount,
          booksCount,
          completedCount,
          animeXp: liveSelfBreakdown.animeXp,
          mangaXp: liveSelfBreakdown.mangaXp,
          booksXp: liveSelfBreakdown.booksXp,
          cinemaXp: liveSelfBreakdown.cinemaXp,
          arenaXp: liveSelfBreakdown.arenaXp,
        }
      : {
          lifetimeXP: Math.max(
            userProfileDoc?.lifetimeXP ?? 0,
            userProfileDoc?.xp ?? 0,
            profile?.lifetimeXP ?? 0,
            profile?.xp ?? 0
          ),
          episodesWatched: episodesCount,
          chaptersRead: chaptersCount,
          moviesWatched: moviesCount,
          booksCount,
          completedCount,
          animeXp: Math.max(profile?.animeXp ?? 0, entriesBreakdown?.animeXp ?? 0),
          mangaXp: Math.max(profile?.mangaXp ?? 0, entriesBreakdown?.mangaXp ?? 0),
          booksXp: Math.max(profile?.booksXp ?? 0, entriesBreakdown?.booksXp ?? 0),
          cinemaXp: Math.max(profile?.cinemaXp ?? 0, entriesBreakdown?.cinemaXp ?? 0),
          arenaXp: Math.max(userProfileDoc?.arenaXp ?? 0, profile?.arenaXp ?? 0),
        };
  const effectiveXp = computeEffectiveXp(xpInput);
  const lifetimeInfo = computeLifetimeLevel(effectiveXp.lifetimeXp);
  const levelNumber = lifetimeInfo.level;
  const levelTitleMeta = getLevelTitle(levelNumber);
  const streakCount = isSelf
    ? xpStats.dailyStreak
    : userProfileDoc?.streak ??
      userProfileDoc?.dailyStreak ??
      profile?.streak ??
      profile?.dailyStreak ??
      0;
  const topFavs = isSelf
    ? Array.isArray(currentUserProfile.topFavorites)
      ? currentUserProfile.topFavorites.slice(0, 5)
      : []
    : Array.isArray(profile?.topFavorites) && profile!.topFavorites.length > 0
    ? profile!.topFavorites.slice(0, 5)
    : Array.isArray(userProfileDoc?.topFavorites)
    ? userProfileDoc!.topFavorites.slice(0, 5)
    : Array.isArray(profile?.top3x3)
    ? profile!.top3x3.slice(0, 5)
    : [];

  const displayName =
    (isSelf ? currentUserProfile.displayName || user?.displayName : '') ||
    userProfileDoc?.displayName ||
    userProfileDoc?.name ||
    profile?.displayName ||
    userEntries[0]?.userName ||
    'Ryuxy Member';
  const usernameHandle = isSelf
    ? currentUserProfile.username || undefined
    : profile?.username || userProfileDoc?.username;
  const avatarPhoto =
    resolveSafeMemberAvatar(
      publicProfileUid,
      profile?.avatar || profile?.photoURL || userProfileDoc?.avatar || userProfileDoc?.photoURL,
      user?.uid,
      activeAvatarUrl
    ) || undefined;
  const bioMood = isSelf
    ? currentUserProfile.mood || ''
    : profile?.mood || profile?.bio || userProfileDoc?.mood || userProfileDoc?.bio || '';
  const favCharacter = isSelf
    ? currentUserProfile.favoriteCharacter || ''
    : profile?.favoriteCharacter || userProfileDoc?.favoriteCharacter || '';
  const resolvedRole = isSelf ? userRole : profile?.role || userProfileDoc?.role;
  const effectiveRole = getEffectiveUserRole(publicProfileUid, resolvedRole, {
    isOwner: isSelf
      ? isOwner
      : userProfileDoc?.isOwner === true ||
        Boolean((profile as {isOwner?: boolean} | null)?.isOwner),
    isAdmin: isSelf
      ? isAdmin
      : resolvedRole === 'admin' || resolvedRole === 'sentinel',
    sentinelUids,
    staffSettings,
  });
  const isMonarchProfile = effectiveRole === 'monarch';
  const isSentinelProfile = effectiveRole === 'sentinel';
  const friendCodeLabel =
    (isSelf ? myFriendCode : profile?.friendCode || userProfileDoc?.friendCode) ||
    deriveFriendCode(publicProfileUid);

  const friendTarget: FriendProfile | null =
    profile ||
    (userProfileDoc
      ? {
          uid: publicProfileUid,
          displayName,
          username: usernameHandle,
          photoURL: avatarPhoto,
          episodesWatched: episodesCount,
          chaptersRead: chaptersCount,
          moviesWatched: moviesCount,
          completedCount,
          visibility: 'friends',
        }
      : null);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(friendCodeLabel);
      if (!mountedRef.current) return;
      setCopiedCode(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setCopiedCode(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleFriendAction = async () => {
    if (!user) {
      requestSignIn('Sign in to add friends in Ryuxy.');
      return;
    }
    if (!friendTarget || isSelf) return;
    const targetUid = publicProfileUid;
    const reqId = ++friendActionReqIdRef.current;
    setBusyAction(true);
    try {
      if (isFriend) {
        await removeFriend(friendTarget.uid);
      } else if (incomingReq) {
        await acceptFriendRequest(incomingReq);
      } else if (!outgoingReq) {
        await sendFriendRequest(friendTarget);
      }
    } finally {
      if (
        mountedRef.current &&
        activeUidRef.current === targetUid &&
        friendActionReqIdRef.current === reqId
      ) {
        setBusyAction(false);
      }
    }
  };

  const energyWaveEnabled = preferences.navCoatEnabled !== false;
  const friendWaveCoatKey = resolveUserWaveCoatKey({
    uid: publicProfileUid,
    role: effectiveRole,
    isOwner: isMonarchProfile,
    isAdmin: isMonarchProfile || isSentinelProfile,
    sentinelUids,
    staffSettings,
    lifetimeLevel: levelNumber,
    waveStyle:
      publicProfileUid && user?.uid && publicProfileUid === user.uid
        ? preferences.navWaveStyle === 'level'
          ? 'level'
          : 'role'
        : 'role',
  });

  const levelEmblemKey = getLevelEmblemKeyForLevel(levelNumber);
  const levelEmblemMeta = getCollectorEmblemForLevel(levelNumber);
  const isSovereignRoleProfile = isMonarchProfile || isSentinelProfile;
  const roleEmblemKey = isMonarchProfile ? 'monarch' : 'sentinel';
  const roleEmblemMeta = isSovereignRoleProfile ? getCollectorEmblemMeta(roleEmblemKey) : null;
  const previewMeta = previewEmblemKey ? getCollectorEmblemMeta(previewEmblemKey) : null;
  const previewWaveProfile = previewEmblemKey
    ? getWaveEvolutionProfile(previewEmblemKey)
    : null;

  const heroAccentColor = isMonarchProfile
    ? '#dda698'
    : isSentinelProfile
    ? '#38bdf8'
    : levelEmblemMeta.midHex;

  const rawBanner = isSelf
    ? currentUserProfile.bannerUrl
    : profile?.bannerUrl || userProfileDoc?.bannerUrl;
  const presetBanner = getProfileBannerPreset(rawBanner);
  const hasExternalBanner = !presetBanner && isSafeExternalUrl(rawBanner, false);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePublicProfile();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${displayName} profile`}
        className={`w-full max-w-md sm:max-w-lg rounded-2xl bg-[#090d16] max-h-[86dvh] overflow-y-auto no-scrollbar ${
          isMonarchProfile
            ? 'border border-[#dda698]/50 shadow-[0_0_52px_-12px_rgba(221,166,152,0.34),0_0_28px_-10px_rgba(225,29,72,0.28)]'
            : isSentinelProfile
            ? 'border border-sky-400/45 shadow-[0_0_48px_-12px_rgba(56,189,248,0.35)]'
            : 'border border-white/15 shadow-2xl'
        }`}
      >
        {/* Cinematic Cover Banner + Overlapping Circular Avatar */}
        <div className="relative">
          <div className="relative h-28 sm:h-32 overflow-hidden rounded-t-2xl bg-[#060911]">
            {hasExternalBanner && rawBanner ? (
              <img
                src={rawBanner}
                alt={`${displayName} cover`}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center opacity-80"
              />
            ) : presetBanner ? (
              <>
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{background: presetBanner.backgroundCss}}
                />
                {presetBanner.overlayCss && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{background: presetBanner.overlayCss}}
                  />
                )}
              </>
            ) : (
              <>
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: isMonarchProfile
                      ? 'radial-gradient(ellipse 92% 105% at 80% 15%, rgba(221,166,152,0.34) 0%, transparent 62%), radial-gradient(ellipse 75% 95% at 15% 25%, rgba(225,29,72,0.28) 0%, transparent 62%), #090c14'
                      : isSentinelProfile
                      ? 'radial-gradient(ellipse 92% 105% at 80% 15%, rgba(56,189,248,0.38) 0%, transparent 62%), radial-gradient(ellipse 75% 95% at 15% 25%, rgba(99,102,241,0.26) 0%, transparent 62%), #070b14'
                      : DEFAULT_PROFILE_BANNER_PRESET.backgroundCss,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background: `radial-gradient(ellipse 75% 80% at 24% 0%, ${heroAccentColor}26 0%, transparent 68%)`,
                  }}
                />
              </>
            )}
            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#090d16] via-[#090d16]/75 to-transparent pointer-events-none" />

            <button
              type="button"
              onClick={closePublicProfile}
              aria-label="Close profile modal"
              className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-slate-200 flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Overlapping Avatar + Identity */}
          <div className="px-4 sm:px-5 -mt-10 relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="pl-1 shrink-0 overflow-visible">
                <CollectorAvatarMedallion
                  avatarUrl={avatarPhoto}
                  displayName={displayName}
                  sizeClass="w-20 h-20"
                  role={effectiveRole}
                  isOwner={isMonarchProfile}
                  isAdmin={isSentinelProfile}
                  lifetimeLevel={levelNumber}
                  isSignedIn={true}
                  coatKey={friendWaveCoatKey}
                  energyWaveEnabled={energyWaveEnabled}
                  waveSize="lg"
                  showEmblemBadge={false}
                  className="overflow-visible"
                />
              </div>

              <div className="min-w-0 pt-2 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <h2
                    className={`font-display text-lg font-bold truncate leading-tight ${
                      isMonarchProfile
                        ? 'bg-gradient-to-r from-[#fff7f5] via-[#f2c9bc] to-[#fb7185] bg-clip-text text-transparent'
                        : isSentinelProfile
                        ? 'bg-gradient-to-r from-[#e0f2fe] via-[#7dd3fc] to-[#38bdf8] bg-clip-text text-transparent'
                        : 'text-white'
                    }`}
                  >
                    {displayName}
                  </h2>
                  {(isMonarchProfile || isSentinelProfile) && (
                    <span className="inline-flex items-center shrink-0">
                      <StaffRoleBadge
                        role={effectiveRole}
                        isOwnerFlag={isMonarchProfile}
                        isAdminFlag={isSentinelProfile}
                        size="xs"
                      />
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  {usernameHandle && (
                    <span
                      className={`font-mono truncate ${
                        isMonarchProfile
                          ? 'text-[#f2c9bc]'
                          : isSentinelProfile
                          ? 'text-sky-300'
                          : 'text-[var(--rx-accent-text)]'
                      }`}
                    >
                      @{usernameHandle}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-300 hover:text-white cursor-pointer"
                  >
                    <span>{friendCodeLabel}</span>
                    {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Non-Redundant Prestige Badges & Streak Row */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {displayedPublicTop5Badges.map((badge) => (
                <Top5GlobalBadgePill
                  key={`${badge.category}-${badge.rank}`}
                  rank={badge.rank}
                  label={badge.label}
                  size="xs"
                />
              ))}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-500/15 border border-orange-400/30 text-[10px] font-bold text-orange-200 tabular-nums">
                <Flame className="w-3 h-3" />
                {streakCount}d streak
              </span>
              {tasteMatch !== null && tasteMatch > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-200 tabular-nums">
                  <Heart className="w-3 h-3" />
                  {tasteMatch}% Match
                </span>
              )}
            </div>

            <div className="space-y-1">
              <p
                className={`text-xs leading-relaxed ${
                  bioMood.trim()
                    ? 'text-slate-200 italic'
                    : 'text-slate-500 italic'
                }`}
              >
                {bioMood.trim() ? `“${bioMood.trim()}”` : 'No bio added yet'}
              </p>
              {favCharacter && (
                <p className="text-[11px] text-slate-400 truncate">
                  Favorite Character:{' '}
                  <span className="text-[var(--rx-accent-text)] font-semibold">
                    {favCharacter}
                  </span>
                </p>
              )}
            </div>

            {/* Dedicated Sovereign Role Card for Monarch & Sentinel profiles (tap to inspect emblem & aura) */}
            {isSovereignRoleProfile && roleEmblemMeta && (
              <button
                type="button"
                data-testid="public-profile-sovereign-role-card"
                onClick={() => {
                  setPreviewEmblemKey(roleEmblemKey);
                  setPreviewReplayKey((k) => k + 1);
                }}
                className="w-full text-left relative rounded-2xl p-3.5 overflow-visible transition-transform duration-150 hover:scale-[1.01] active:scale-[0.99] cursor-pointer group"
                style={{
                  background: `radial-gradient(ellipse 85% 120% at 14% 20%, ${roleEmblemMeta.surfaceTintRgba} 0%, rgba(11, 15, 26, 0.94) 72%)`,
                  border: `1px solid ${roleEmblemMeta.rimRgba}`,
                  boxShadow: `0 12px 30px -18px ${roleEmblemMeta.glowRgba}`,
                }}
              >
                <div className="flex items-center gap-3 min-w-0 overflow-visible">
                  <div className="p-0.5 shrink-0 overflow-visible">
                    <CollectorEmblem
                      emblemKey={roleEmblemKey}
                      sizePx={42}
                      showAmbientGlow
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`font-display text-xs sm:text-[13px] font-extrabold uppercase tracking-wider bg-clip-text text-transparent ${
                            isMonarchProfile
                              ? 'bg-gradient-to-r from-[#fff7f5] via-[#f2c9bc] to-[#fb7185]'
                              : 'bg-gradient-to-r from-[#e0f2fe] via-[#7dd3fc] to-[#38bdf8]'
                          }`}
                        >
                          {isMonarchProfile ? 'MONARCH' : 'SENTINEL'}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[9.5px] font-mono uppercase tracking-[0.12em] shrink-0"
                          style={{
                            backgroundColor: roleEmblemMeta.surfaceTintRgba,
                            border: `1px solid ${roleEmblemMeta.rimRgba}`,
                            color: roleEmblemMeta.lightHex,
                          }}
                        >
                          {isMonarchProfile ? 'SUPREME ARCHITECT' : 'SOVEREIGN GUARDIAN'}
                        </span>
                      </div>
                      <span className="text-[9.5px] font-mono uppercase tracking-wider text-slate-400 group-hover:text-slate-200 transition-colors shrink-0">
                        Inspect
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300/90 leading-snug">
                      {isMonarchProfile
                        ? 'Founder & supreme steward of the Ryuxy sanctuary.'
                        : 'Appointed guardian curating drops & safeguarding vault harmony.'}
                    </p>
                  </div>
                </div>
              </button>
            )}

            {/* Dynamic Named-Level Tinted Level & XP Card (tap to inspect emblem & aura) */}
            <button
              type="button"
              data-testid="public-profile-level-card"
              onClick={() => {
                setPreviewEmblemKey(levelEmblemKey);
                setPreviewReplayKey((k) => k + 1);
              }}
              className="w-full text-left relative rounded-2xl p-3.5 space-y-2.5 overflow-visible transition-transform duration-150 hover:scale-[1.01] active:scale-[0.99] cursor-pointer group"
              style={{
                background: `radial-gradient(ellipse 85% 120% at 14% 20%, ${levelEmblemMeta.surfaceTintRgba} 0%, rgba(11, 15, 26, 0.92) 72%)`,
                border: `1px solid ${levelEmblemMeta.rimRgba}`,
                boxShadow: `0 12px 30px -18px ${levelEmblemMeta.glowRgba}`,
              }}
            >
              <div className="flex items-center justify-between gap-2.5 text-xs overflow-visible">
                <div className="flex items-center gap-2.5 min-w-0 overflow-visible">
                  <div className="p-0.5 shrink-0 overflow-visible">
                    <CollectorEmblem
                      emblemKey={levelEmblemKey}
                      sizePx={38}
                      showAmbientGlow
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`font-display text-xs sm:text-[13px] font-extrabold uppercase tracking-wider truncate bg-gradient-to-r ${levelEmblemMeta.titleGradientClass} bg-clip-text text-transparent`}
                      >
                        {levelTitleMeta.title}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded-md font-mono text-[9.5px] font-bold shrink-0 tabular-nums"
                        style={{
                          backgroundColor: levelEmblemMeta.surfaceTintRgba,
                          color: levelEmblemMeta.lightHex,
                        }}
                      >
                        LV. {levelNumber}
                      </span>
                    </div>
                    <div className="font-mono text-[10.5px] text-slate-400 tabular-nums truncate">
                      {effectiveXp.lifetimeXp.toLocaleString()} XP · {levelEmblemMeta.materialName}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums shrink-0">
                  {lifetimeInfo.progressPct}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(4, lifetimeInfo.progressPct)}%`,
                    background: `linear-gradient(90deg, ${levelEmblemMeta.deepHex}, ${levelEmblemMeta.midHex}, ${levelEmblemMeta.lightHex})`,
                    boxShadow: `0 0 10px ${levelEmblemMeta.glowRgba}`,
                  }}
                />
              </div>
            </button>

            <div>

              {!isSelf && friendTarget && (
                <div className="pt-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyAction || Boolean(outgoingReq)}
                      onClick={() => void handleFriendAction()}
                      className={`min-h-[34px] px-3 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-65 ${
                        isFriend
                          ? 'bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 hover:bg-rose-500/20 hover:border-rose-400/40 hover:text-rose-200'
                          : incomingReq
                          ? 'rx-pill-cta text-white'
                          : outgoingReq
                          ? 'bg-white/10 border border-white/15 text-slate-300'
                          : 'rx-pill-cta text-white'
                      }`}
                    >
                      {isFriend ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Friends ✓</span>
                          <UserMinus className="w-3 h-3 opacity-75" />
                        </>
                      ) : incomingReq ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept</span>
                        </>
                      ) : outgoingReq ? (
                        <>
                          <Clock className="w-3.5 h-3.5" />
                          <span>Pending</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Add Friend</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!user) {
                          requestSignIn('Sign in to recommend titles in Ryuxy.');
                          return;
                        }
                        setRecommendOpen((v) => !v);
                        setReportOpen(false);
                        setRecommendFeedback(null);
                      }}
                      className={`min-h-[34px] px-3 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                        recommendOpen
                          ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                          : 'bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border-[var(--rx-accent)]/35 text-white'
                      }`}
                    >
                      <Send className="w-3 h-3" />
                      <span>Recommend Title</span>
                    </button>

                    {effectiveRole !== 'monarch' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReportOpen((v) => !v);
                          setRecommendOpen(false);
                          setReportMsg(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-xl bg-white/6 hover:bg-rose-500/15 border border-white/10 hover:border-rose-400/35 text-[11px] font-semibold text-slate-300 hover:text-rose-200 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        title="Report Name or Bio"
                      >
                        <Flag className="w-3 h-3" />
                        <span>Report</span>
                      </button>
                    )}
                  </div>

                  {recommendOpen && (
                    <div className="rounded-xl bg-[var(--rx-bg)]/85 border border-[var(--rx-accent)]/30 p-2.5 space-y-2">
                      <input
                        type="text"
                        value={recommendQuery}
                        onChange={(e) => setRecommendQuery(e.target.value)}
                        placeholder={`Search anime to recommend to ${displayName}...`}
                        className="w-full min-h-[34px] rounded-lg bg-[var(--rx-surface)] border border-white/12 px-2.5 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                      />
                      <div className="space-y-1 max-h-40 overflow-y-auto">
                        {searchingRecommend ? (
                          <div className="text-[11px] text-slate-400 px-1 py-2">Searching titles...</div>
                        ) : recommendQuery.trim().length >= 2 ? (
                          recommendResults.length === 0 ? (
                            <div className="text-[11px] text-slate-400 px-1 py-2">No matching titles found.</div>
                          ) : (
                            recommendResults.map((media) => {
                              const mediaTitle = getPreferredTitle(media.title);
                              const cover = media.coverImage?.large || media.coverImage?.extraLarge || '';
                              return (
                                <button
                                  key={media.id}
                                  type="button"
                                  disabled={sendingRecommend}
                                  onClick={async () => {
                                    const targetUid = publicProfileUid;
                                    setSendingRecommend(true);
                                    try {
                                      const handle = usernameHandle ? `@${usernameHandle}` : displayName;
                                      const ok = await sendCommunityMessage({
                                        text: `Recommended ${mediaTitle} for ${handle}`,
                                        attachedMedia: {
                                          anilistId: media.id,
                                          title: mediaTitle,
                                          coverImage: cover || undefined,
                                          mediaType: media.type || 'ANIME',
                                          format: media.format || undefined,
                                          averageScore:
                                            typeof media.averageScore === 'number'
                                              ? media.averageScore
                                              : undefined,
                                        },
                                      });
                                      if (!mountedRef.current || activeUidRef.current !== targetUid) return;
                                      if (ok) {
                                        setRecommendOpen(false);
                                        setRecommendQuery('');
                                        setRecommendFeedback(`Recommended "${mediaTitle}" to ${displayName}!`);
                                      }
                                    } catch (err) {
                                      if (!mountedRef.current || activeUidRef.current !== targetUid) return;
                                      setRecommendFeedback(
                                        err instanceof Error && err.message
                                          ? err.message
                                          : 'Could not send recommendation right now.'
                                      );
                                    } finally {
                                      if (mountedRef.current && activeUidRef.current === targetUid) {
                                        setSendingRecommend(false);
                                      }
                                    }
                                  }}
                                  className="w-full rounded-lg bg-white/5 hover:bg-white/12 px-2.5 py-1.5 flex items-center gap-2 text-left disabled:opacity-50"
                                >
                                  {cover ? (
                                    <img
                                      src={cover}
                                      alt={mediaTitle}
                                      className="w-7 h-10 rounded object-cover shrink-0"
                                    />
                                  ) : (
                                    <div className="w-7 h-10 rounded bg-white/10 shrink-0" />
                                  )}
                                  <span className="text-xs font-medium text-white truncate flex-1">
                                    {mediaTitle}
                                  </span>
                                  <span className="text-[10px] font-semibold text-[var(--rx-accent-text)] shrink-0">
                                    Send
                                  </span>
                                </button>
                              );
                            })
                          )
                        ) : myQuickRecommendPicks.length > 0 ? (
                          <>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1 pt-0.5">
                              Quick pick from your list
                            </div>
                            {myQuickRecommendPicks.map((item) => (
                              <button
                                key={item.anilistId}
                                type="button"
                                disabled={sendingRecommend}
                                onClick={async () => {
                                  const targetUid = publicProfileUid;
                                  setSendingRecommend(true);
                                  try {
                                    const handle = usernameHandle ? `@${usernameHandle}` : displayName;
                                    const ok = await sendCommunityMessage({
                                      text: `Recommended ${item.title} for ${handle}`,
                                      attachedMedia: {
                                        anilistId: item.anilistId,
                                        title: item.title,
                                        coverImage: item.coverImage || undefined,
                                        mediaType: item.mediaType,
                                        format: item.format || undefined,
                                        averageScore:
                                          typeof item.rating === 'number' && item.rating > 0
                                            ? Math.round(item.rating * 10)
                                            : undefined,
                                      },
                                    });
                                    if (!mountedRef.current || activeUidRef.current !== targetUid) return;
                                    if (ok) {
                                      setRecommendOpen(false);
                                      setRecommendFeedback(`Recommended "${item.title}" to ${displayName}!`);
                                    }
                                  } catch (err) {
                                    if (!mountedRef.current || activeUidRef.current !== targetUid) return;
                                    setRecommendFeedback(
                                      err instanceof Error && err.message
                                        ? err.message
                                        : 'Could not send recommendation right now.'
                                    );
                                  } finally {
                                    if (mountedRef.current && activeUidRef.current === targetUid) {
                                      setSendingRecommend(false);
                                    }
                                  }
                                }}
                                className="w-full rounded-lg bg-white/5 hover:bg-white/12 px-2.5 py-1.5 flex items-center gap-2 text-left disabled:opacity-50"
                              >
                                {item.coverImage ? (
                                  <img
                                    src={item.coverImage}
                                    alt={item.title}
                                    className="w-7 h-10 rounded object-cover shrink-0"
                                  />
                                ) : (
                                  <div className="w-7 h-10 rounded bg-white/10 shrink-0" />
                                )}
                                <span className="text-xs font-medium text-white truncate flex-1">
                                  {item.title}
                                </span>
                                <span className="text-[10px] font-semibold text-[var(--rx-accent-text)] shrink-0">
                                  Send
                                </span>
                              </button>
                            ))}
                          </>
                        ) : (
                          <div className="text-[11px] text-slate-400 px-1 py-1">
                            Type 2+ characters above to search anime to recommend.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {recommendFeedback && (
                    <p className="text-[11px] text-emerald-300">{recommendFeedback}</p>
                  )}

                  {reportOpen && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!publicProfileUid) return;
                        const targetUid = publicProfileUid;
                        setSubmittingReport(true);
                        setReportMsg(null);
                        try {
                          const ok = await reportUserProfile(
                            {
                              uid: targetUid,
                              displayName,
                              mood: profile?.mood,
                            },
                            reportReason || 'Inappropriate display name or bio'
                          );
                          if (!mountedRef.current || activeUidRef.current !== targetUid) return;
                          if (ok) {
                            setReportOpen(false);
                            setReportReason('');
                            setReportMsg('Profile reported to moderation team.');
                          }
                        } catch {
                          if (!mountedRef.current || activeUidRef.current !== targetUid) return;
                          setReportMsg('Could not submit report right now.');
                        } finally {
                          if (mountedRef.current && activeUidRef.current === targetUid) {
                            setSubmittingReport(false);
                          }
                        }
                      }}
                      className="rounded-xl bg-[var(--rx-bg)]/85 border border-rose-400/25 p-2.5 space-y-2"
                    >
                      <input
                        type="text"
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        placeholder="Reason (e.g., offensive name or bio)..."
                        maxLength={200}
                        className="w-full min-h-[34px] rounded-lg bg-[var(--rx-surface)] border border-white/12 px-2.5 text-xs text-white focus:outline-none focus:border-rose-400"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReportOpen(false)}
                          className="min-h-[30px] px-2.5 rounded-lg bg-white/8 text-[11px] text-slate-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={submittingReport}
                          className="min-h-[30px] px-3 rounded-lg bg-rose-600/85 hover:bg-rose-600 text-[11px] font-semibold text-white disabled:opacity-60"
                        >
                          {submittingReport ? 'Sending...' : 'Submit Report'}
                        </button>
                      </div>
                    </form>
                  )}

                  {reportMsg && (
                    <p className="text-[11px] text-emerald-300">{reportMsg}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Borderless 4-Column Typographic Stat Strip */}
          <div className="grid grid-cols-4 divide-x divide-white/[0.08] py-1">
            <div className="px-2 first:pl-0 text-center space-y-0.5">
              <div className="font-mono text-base sm:text-lg font-bold text-white tabular-nums leading-tight">
                {episodesCount.toLocaleString()}
              </div>
              <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] text-slate-400">
                <Tv className="w-3 h-3 text-rose-400 shrink-0" />
                <span className="truncate">Episodes</span>
              </div>
            </div>
            <div className="px-2 text-center space-y-0.5">
              <div className="font-mono text-base sm:text-lg font-bold text-[var(--rx-accent-text)] tabular-nums leading-tight">
                {chaptersCount.toLocaleString()}
              </div>
              <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] text-slate-400">
                <BookOpen className="w-3 h-3 text-violet-400 shrink-0" />
                <span className="truncate">Chapters</span>
              </div>
            </div>
            <div className="px-2 text-center space-y-0.5">
              <div className="font-mono text-base sm:text-lg font-bold text-white tabular-nums leading-tight">
                {moviesCount.toLocaleString()}
              </div>
              <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] text-slate-400">
                <Film className="w-3 h-3 text-sky-400 shrink-0" />
                <span className="truncate">Movies</span>
              </div>
            </div>
            <div className="px-2 last:pr-0 text-center space-y-0.5">
              <div className="font-mono text-base sm:text-lg font-bold text-emerald-300 tabular-nums leading-tight">
                {completedCount.toLocaleString()}
              </div>
              <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] text-slate-400">
                <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="truncate">Completed</span>
              </div>
            </div>
          </div>

          {/* Interactive Circular Content Mix Donut Chart (Borderless directly on modal canvas) */}
          <ContentMixDonut
            contentMix={contentMix}
            entries={donutEntries}
            topGenres={mergedTopGenres}
            compact
            borderless
          />

          {/* Top 5 Hall of Fame */}
          {topFavs.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Top 5 Hall of Fame</span>
                </div>
                <span className="font-mono text-[10px] text-slate-500">
                  {topFavs.length}/5
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {topFavs.map((fav, idx) => (
                  <button
                    key={fav.anilistId}
                    type="button"
                    onClick={() => {
                      closePublicProfile();
                      onSelectAnimeId?.(fav.anilistId);
                    }}
                    className="group relative aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-white/15 hover:border-amber-300/60 text-left transition"
                  >
                    {fav.coverImage ? (
                      <img
                        src={fav.coverImage}
                        alt={fav.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="p-1.5 text-[10px] text-slate-300">{fav.title}</div>
                    )}
                    <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-black/75 border border-white/15 font-mono text-[8.5px] font-bold text-amber-200">
                      #{idx + 1}
                    </span>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent p-1">
                      <div className="text-[9px] font-semibold text-white line-clamp-1">
                        {fav.title}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Friend Compatibility Strip: Mutual 8.5+ Shared Favorites & 1-Tap Unseen Picker */}
          {!isSelf && isListPublic && (
            <div className="rounded-2xl bg-[var(--rx-bg)]/80 border border-white/10 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  <Heart className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Compatibility &amp; Dual Watch</span>
                </div>
                <button
                  type="button"
                  disabled={pickingUnseen}
                  onClick={async () => {
                    const targetUid = publicProfileUid;
                    setPickingUnseen(true);
                    setUnseenError(null);
                    try {
                      let candidates = unseenPool;
                      if (candidates.length === 0) {
                        const remote = await searchAnime({
                          perPage: 30,
                          sort: 'SCORE_DESC',
                        }).catch(() => [] as AnimeMedia[]);
                        if (!mountedRef.current || activeUidRef.current !== targetUid) return;
                        const mappedRemote: UnseenRecommendationCandidate[] = remote.map((m) => ({
                          id: m.id,
                          title: getPreferredTitle(m.title),
                          coverImage: m.coverImage?.large || m.coverImage?.extraLarge || undefined,
                          averageScore: m.averageScore ?? undefined,
                          genres: m.genres ?? [],
                          format: m.format ?? undefined,
                          mediaType: m.type || 'ANIME',
                        }));
                        const groupFallbacks: UnseenRecommendationCandidate[] = groupWatchlist
                          .filter((g) => (g.rating ?? 0) >= 8)
                          .map((g) => ({
                            id: g.anilistId,
                            title: g.title,
                            coverImage: g.coverImage,
                            averageScore: typeof g.rating === 'number' ? Math.round(g.rating * 10) : 82,
                            genres: g.genres ?? [],
                            format: g.format,
                            mediaType: g.mediaType || 'ANIME',
                          }));
                        candidates = [...mappedRemote, ...groupFallbacks];
                        setUnseenPool(candidates);
                      }

                      const nextExclude = unseenPick
                        ? Array.from(new Set([...unseenExcludeIds, unseenPick.id]))
                        : unseenExcludeIds;
                      const picked = pickUnseenFriendRecommendation({
                        myTrackedIds: watchlistArray.map((w) => w.anilistId),
                        friendTrackedIds: mergedEntriesForStats.map((w) => w.anilistId),
                        candidates,
                        excludeIds: nextExclude,
                      });
                      if (!picked) {
                        setUnseenError('No unseen top-rated titles available right now.');
                      } else {
                        setUnseenPick(picked);
                        setUnseenExcludeIds(
                          picked.id && nextExclude.includes(picked.id)
                            ? [picked.id]
                            : [...nextExclude, picked.id]
                        );
                      }
                    } finally {
                      if (mountedRef.current && activeUidRef.current === targetUid) {
                        setPickingUnseen(false);
                      }
                    }
                  }}
                  className="rx-pill-cta min-h-[32px] px-3 rounded-xl text-[11px] font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {pickingUnseen ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Shuffle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {unseenPick ? 'Pick Another' : "Pick Something We Haven't Seen"}
                  </span>
                </button>
              </div>

              {unseenPick && (
                <div className="rounded-xl bg-white/[0.04] border border-emerald-400/30 p-2.5 flex items-center gap-3">
                  {unseenPick.coverImage ? (
                    <img
                      src={unseenPick.coverImage}
                      alt={unseenPick.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-16 rounded-lg object-cover shrink-0 border border-white/15"
                    />
                  ) : (
                    <div className="w-12 h-16 rounded-lg bg-white/5 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-[9.5px] font-mono font-bold text-emerald-200 uppercase">
                        Unseen By Both
                      </span>
                      {typeof unseenPick.averageScore === 'number' && (
                        <span className="text-[10px] font-mono font-bold text-amber-300">
                          ★ {unseenPick.averageScore}%
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-white truncate">
                      {unseenPick.title}
                    </div>
                    {unseenPick.genres && unseenPick.genres.length > 0 && (
                      <div className="text-[10px] text-slate-400 truncate">
                        {unseenPick.genres.slice(0, 3).join(' · ')}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          closePublicProfile();
                          onSelectAnimeId?.(unseenPick.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/18 text-[10.5px] font-semibold text-white"
                      >
                        Open Details
                      </button>
                      {user && (
                        <button
                          type="button"
                          disabled={sendingRecommend}
                          onClick={async () => {
                            const targetUid = publicProfileUid;
                            setSendingRecommend(true);
                            try {
                              const handle = usernameHandle ? `@${usernameHandle}` : displayName;
                              const ok = await sendCommunityMessage({
                                text: `Dual-watch pick for ${handle}: ${unseenPick.title}`,
                                attachedMedia: {
                                  anilistId: unseenPick.id,
                                  title: unseenPick.title,
                                  coverImage: unseenPick.coverImage,
                                  mediaType: (unseenPick.mediaType as AnimeMedia['type']) || 'ANIME',
                                  format: (unseenPick.format as AnimeMedia['format']) || undefined,
                                  averageScore: unseenPick.averageScore,
                                },
                              });
                              if (!mountedRef.current || activeUidRef.current !== targetUid) return;
                              if (ok) {
                                setRecommendFeedback(
                                  `Sent "${unseenPick.title}" dual-watch recommendation!`
                                );
                              }
                            } finally {
                              if (mountedRef.current && activeUidRef.current === targetUid) {
                                setSendingRecommend(false);
                              }
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border border-[var(--rx-accent)]/35 text-[10.5px] font-semibold text-white"
                        >
                          Send Pick
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {unseenError && (
                <p className="text-[11px] text-slate-400">{unseenError}</p>
              )}

              {sharedHighRatedFavorites.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Shared Favorites (Both Rated 8.5+)</span>
                    <span className="font-mono text-emerald-300">
                      {sharedHighRatedFavorites.length} mutual
                    </span>
                  </div>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {sharedHighRatedFavorites.map((item) => (
                      <button
                        key={`shared-fav-${item.anilistId}`}
                        type="button"
                        onClick={() => {
                          closePublicProfile();
                          onSelectAnimeId?.(item.anilistId);
                        }}
                        className="w-24 shrink-0 rounded-xl overflow-hidden bg-[#0a0e18] border border-white/12 hover:border-emerald-400/50 text-left transition"
                      >
                        <div className="relative aspect-[3/4] w-full bg-white/5">
                          {item.coverImage ? (
                            <img
                              src={item.coverImage}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="p-1.5 text-[9.5px] text-slate-400">{item.title}</div>
                          )}
                          <span className="absolute top-1 right-1 px-1 py-0.5 rounded bg-black/80 font-mono text-[9px] font-bold text-amber-300">
                            ★{item.myRating}/{item.friendRating}
                          </span>
                        </div>
                        <div className="p-1.5">
                          <div className="text-[10px] font-semibold text-white line-clamp-1">
                            {item.title}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Top Rated / Favorites Horizontal Strip */}
          {isListPublic && topRatedEntries.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Top Rated / Favorites ({topRatedEntries.length})</span>
                </span>
                <span className="text-[10px] text-slate-500">Scored 8+</span>
              </div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {topRatedEntries.map((item) => (
                  <button
                    key={`top-rated-${item.anilistId}`}
                    type="button"
                    onClick={() => {
                      closePublicProfile();
                      onSelectAnimeId?.(item.anilistId);
                    }}
                    className="w-24 shrink-0 rounded-xl overflow-hidden bg-[var(--rx-bg)]/80 hover:bg-white/10 border border-white/10 text-left transition-colors"
                  >
                    <div className="relative aspect-[3/4] w-full bg-white/5">
                      {item.coverImage ? (
                        <img
                          src={item.coverImage}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center p-1.5 text-[10px] text-slate-400">
                          {item.title}
                        </div>
                      )}
                      {typeof item.rating === 'number' && (
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-amber-300 font-mono text-[10px] font-bold">
                          ★ {item.rating}
                        </span>
                      )}
                    </div>
                    <div className="p-1.5">
                      <div className="text-[11px] font-semibold text-white line-clamp-1">
                        {item.title}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Shared Titles Strip (Overlapping entries when friend's list is public) */}
          {!isSelf && isListPublic && sharedTitles.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Heart className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Shared With You ({sharedTitles.length} in common)</span>
                </span>
                <span className="text-[10px] text-slate-500">You vs {displayName.split(' ')[0]}</span>
              </div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {sharedTitles.map(({friendEntry, myEntry}) => {
                  const unit = friendEntry.mediaType === 'MANGA' ? 'Ch' : 'Ep';
                  return (
                    <button
                      key={`shared-${friendEntry.anilistId}`}
                      type="button"
                      onClick={() => {
                        closePublicProfile();
                        onSelectAnimeId?.(friendEntry.anilistId);
                      }}
                      className="w-40 shrink-0 rounded-xl bg-[var(--rx-bg)]/80 hover:bg-white/8 border border-white/10 p-2 text-left space-y-1.5 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        {friendEntry.coverImage ? (
                          <img
                            src={friendEntry.coverImage}
                            alt={friendEntry.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-14 rounded-lg object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-14 rounded-lg bg-white/5 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-[11px] font-semibold text-white line-clamp-2 leading-tight">
                            {friendEntry.title}
                          </div>
                        </div>
                      </div>
                      <div className="text-[10px] font-mono text-slate-300 space-y-0.5 pt-0.5 border-t border-white/8">
                        <div className="flex items-center justify-between gap-1 truncate">
                          <span className="text-slate-400">You:</span>
                          <span>
                            {unit} {myEntry.episodesWatched}
                            {typeof myEntry.rating === 'number' ? ` · ★${myEntry.rating}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 truncate text-[var(--rx-accent-text)]">
                          <span className="text-slate-400">Them:</span>
                          <span>
                            {unit} {friendEntry.episodesWatched}
                            {typeof friendEntry.rating === 'number' ? ` · ★${friendEntry.rating}` : ''}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Public Watchlist / Progress OR Privacy Notice */}
          <div className="space-y-2.5">
            {!isListPublic ? (
              <div className="rounded-xl bg-[var(--rx-bg)]/75 border border-white/10 p-5 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mx-auto text-amber-300">
                  <Lock className="w-4 h-4" />
                </div>
                <p className="text-xs font-semibold text-slate-200">
                  This user&apos;s watchlist is set to private
                </p>
                <p className="text-[11px] text-slate-400">
                  Their rank, stats, and content mix breakdown remain visible.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    Tracked Lists ({userEntries.length})
                  </span>
                  <div className="flex items-center gap-1">
                    {(['all', 'watching', 'completed'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setShelfFilter(tab)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold capitalize ${
                          shelfFilter === tab
                            ? 'bg-[var(--rx-accent)] text-white'
                            : 'bg-white/5 text-slate-400 hover:text-white'
                        }`}
                      >
                        {tab === 'watching' ? 'Active' : tab}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredEntries.length === 0 ? (
                  <div className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/8 p-4 text-center text-xs text-slate-400">
                    No public entries in this shelf yet.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                    {filteredEntries.slice(0, 50).map((item) => (
                      <button
                        key={`${item.anilistId}_${item.status}`}
                        type="button"
                        onClick={() => {
                          closePublicProfile();
                          onSelectAnimeId?.(item.anilistId);
                        }}
                        className="w-full rounded-xl bg-[var(--rx-bg)]/75 hover:bg-white/8 border border-white/8 p-2 flex items-center gap-2.5 text-left transition-colors"
                      >
                        {item.coverImage ? (
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-9 h-12 rounded-lg object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-12 rounded-lg bg-white/5 shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5">
                            <span className="capitalize">{item.status.replace('_', ' ')}</span>
                            <span>·</span>
                            <span className="font-mono">
                              {item.mediaType === 'MANGA'
                                ? `Ch ${item.episodesWatched}`
                                : `Ep ${item.episodesWatched}`}
                            </span>
                            {typeof item.rating === 'number' && (
                              <>
                                <span>·</span>
                                <span className="text-amber-300 font-semibold">
                                  ★ {item.rating}/10
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {previewEmblemKey && previewMeta && previewWaveProfile && (
        <div
          onClick={() => setPreviewEmblemKey(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`${previewMeta.title} Emblem Preview`}
          data-testid="public-profile-emblem-preview"
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <section
            onClick={(e) => e.stopPropagation()}
            className="relative overflow-y-auto overflow-x-hidden rounded-2xl bg-[#080B14] p-4 sm:p-5 w-full max-w-lg min-w-0 box-border shadow-2xl max-h-full"
            style={{
              border: `1px solid ${previewMeta.rimRgba}`,
              boxShadow: `0 24px 60px -16px ${previewMeta.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.08)`,
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(ellipse 75% 55% at 50% 8%, ${previewMeta.midHex}22 0%, ${previewMeta.deepHex}0d 45%, transparent 74%)`,
              }}
            />
            <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
              <button
                type="button"
                onClick={() => setPreviewEmblemKey(null)}
                className="min-h-[34px] px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Back to Profile</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewEmblemKey(null)}
                aria-label="Close Emblem Preview"
                className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/15 border border-white/15 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative z-10 mb-3">
              <div className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-slate-400">
                {previewMeta.kind === 'role'
                  ? 'Sovereign Role Emblem & Aura'
                  : `Lv. ${previewMeta.minLevel}+ Milestone Emblem & Aura`}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <h3
                  className={`font-display text-lg sm:text-xl font-black uppercase tracking-wider bg-gradient-to-r ${previewMeta.titleGradientClass} bg-clip-text text-transparent`}
                >
                  {previewMeta.title}
                </h3>
                <span
                  className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border"
                  style={{
                    backgroundColor: previewMeta.surfaceTintRgba,
                    borderColor: previewMeta.rimRgba,
                    color: previewMeta.lightHex,
                  }}
                >
                  {previewMeta.materialName}
                </span>
              </div>
            </div>

            <div className="relative z-10 rounded-2xl bg-[#05070D]/90 border border-white/[0.07] pt-5 pb-4 px-4 flex flex-col items-center text-center gap-2.5 overflow-visible">
              <div className="flex items-center justify-center overflow-visible py-1">
                <CollectorEmblemAssemblyStage
                  emblemKey={previewEmblemKey}
                  sizePx={124}
                  playKey={previewReplayKey}
                  reducedMotion={preferences.dataSaver}
                />
              </div>
              <div className="space-y-1 max-w-sm">
                <div className="text-[11px] font-semibold text-slate-200">
                  {previewMeta.insigniaLabel}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {previewMeta.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReplayKey((prev) => prev + 1)}
                className="mt-0.5 min-h-[34px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[11px] font-semibold text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Assembly</span>
              </button>
            </div>

            <div className="relative z-10 mt-3.5 rounded-2xl bg-[#0A0E19]/90 border border-white/[0.07] p-3.5 space-y-3 overflow-visible">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-slate-400">
                  Live PFP Aura &amp; Navigation Wave
                </span>
                <span
                  className="text-[10px] font-mono tabular-nums text-right"
                  style={{color: previewMeta.lightHex}}
                >
                  {previewWaveProfile.strands}{' '}
                  {previewWaveProfile.strands === 1 ? 'strand' : 'strands'}
                  {previewWaveProfile.tabStrands < previewWaveProfile.strands
                    ? ` · ${previewWaveProfile.tabStrands} tab`
                    : ''}
                  {previewWaveProfile.effectLabel ? ` · ${previewWaveProfile.effectLabel}` : ''}
                </span>
              </div>

              <div className="flex items-center gap-4 min-w-0 overflow-visible">
                <div className="relative shrink-0 overflow-visible p-3">
                  <CollectorAvatarMedallion
                    avatarUrl={avatarPhoto}
                    displayName={displayName}
                    sizeClass="w-16 h-16"
                    role={
                      previewEmblemKey === 'monarch'
                        ? 'monarch'
                        : previewEmblemKey === 'sentinel'
                        ? 'sentinel'
                        : 'member'
                    }
                    isOwner={previewEmblemKey === 'monarch'}
                    isAdmin={previewEmblemKey === 'sentinel'}
                    lifetimeLevel={previewMeta.minLevel ?? levelNumber}
                    isSignedIn
                    coatKey={previewEmblemKey}
                    energyWaveEnabled
                    waveSize="lg"
                    showEmblemBadge={false}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-white truncate">{displayName}</span>
                    {previewEmblemKey === 'monarch' || previewEmblemKey === 'sentinel' ? (
                      <StaffRoleBadge
                        role={previewEmblemKey}
                        isOwnerFlag={previewEmblemKey === 'monarch'}
                        isAdminFlag={previewEmblemKey === 'sentinel'}
                        size="xs"
                      />
                    ) : (
                      <LevelTitlePill
                        level={previewMeta.minLevel ?? levelNumber}
                        title={previewMeta.title}
                        color={previewMeta.midHex}
                        size="xs"
                      />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    Synced obsidian &amp; {previewMeta.materialName.toLowerCase()} electric aura around avatar &amp; navigation bar.
                  </p>
                </div>
              </div>

              <div className="relative mt-2 h-11 rounded-full overflow-visible bg-[#060911]/95 border border-white/[0.06]">
                <NavPerimeterEnergyWave coatKey={previewEmblemKey} enabled />
                <div className="relative z-20 h-full flex items-center justify-center text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-white/95 px-3 text-center">
                  {previewMeta.title} Navigation Energy Wave
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>,
    document.body
  );
};
