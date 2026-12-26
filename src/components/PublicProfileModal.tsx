import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {doc, getDoc} from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Film,
  Flag,
  Flame,
  Heart,
  Loader2,
  Lock,
  MoreHorizontal,
  RotateCcw,
  Search,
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
import {resolveCanonicalCinemaId} from '../services/tmdb';
import {
  computeEffectiveXp,
  computeLifetimeLevel,
  getLevelTitle,
  resolveSafeMemberAvatar,
} from '../services/appMeta';
import {getSequenceByNumber, getSequenceProgress} from '../services/xpConstants';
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
  const [shelfFilter, setShelfFilter] = useState<'all' | 'watching' | 'completed' | 'watch_later'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'ANIME' | 'MANGA' | 'CINEMA'>('all');
  const [listSearchQuery, setListSearchQuery] = useState('');
  const [listSortBy, setListSortBy] = useState<'recent' | 'rating' | 'title'>('recent');
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [visibleListsCap, setVisibleListsCap] = useState(40);
  const [userProfileDoc, setUserProfileDoc] = useState<PublicUserDoc | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportMsg, setReportMsg] = useState<string | null>(null);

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
  const headerMenuRef = useRef<HTMLDivElement | null>(null);
  activeUidRef.current = publicProfileUid;

  useEffect(() => {
    setPreviewEmblemKey(null);
    setHeaderMenuOpen(false);
  }, [publicProfileUid]);

  useEffect(() => {
    if (!headerMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setHeaderMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setHeaderMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [headerMenuOpen]);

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
    setCategoryFilter('all');
    setListSearchQuery('');
    setVisibleListsCap(40);
    setReportOpen(false);
    setReportReason('');
    setReportMsg(null);
    setUnseenPick(null);
    setUnseenExcludeIds([]);
    setUnseenError(null);
    setPickingUnseen(false);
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
        totalEpisodes: item.totalEpisodes ?? null,
        seasonYear: item.seasonYear ?? null,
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
          totalEpisodes: item.totalEpisodes ?? null,
          seasonYear: item.seasonYear ?? null,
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
          totalEpisodes: entry.totalEpisodes ?? existing.totalEpisodes ?? null,
          seasonYear: entry.seasonYear ?? existing.seasonYear ?? null,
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

  const categoryCounts = useMemo(() => {
    const counts = {all: userEntries.length, ANIME: 0, MANGA: 0, CINEMA: 0};
    for (const e of userEntries) {
      const mt = (e.mediaType || 'ANIME').toUpperCase();
      if (mt === 'CINEMA' || mt === 'MOVIE' || e.format === 'MOVIE') counts.CINEMA += 1;
      else if (mt === 'MANGA') counts.MANGA += 1;
      else if (mt === 'ANIME') counts.ANIME += 1;
    }
    return counts;
  }, [userEntries]);

  const filteredEntries = useMemo(() => {
    const q = listSearchQuery.trim().toLowerCase();
    const filtered = userEntries.filter((e) => {
      if (shelfFilter !== 'all' && e.status !== shelfFilter) return false;
      if (categoryFilter !== 'all') {
        const mt = (e.mediaType || 'ANIME').toUpperCase();
        if (categoryFilter === 'CINEMA') {
          if (mt !== 'CINEMA' && mt !== 'MOVIE' && e.format !== 'MOVIE') return false;
        } else if (mt !== categoryFilter) {
          return false;
        }
      }
      if (q && !(e.title || '').toLowerCase().includes(q)) return false;
      return true;
    });
    if (listSortBy === 'rating') {
      return [...filtered].sort((a, b) => {
        const ra = typeof a.rating === 'number' && a.rating > 0 ? a.rating : -1;
        const rb = typeof b.rating === 'number' && b.rating > 0 ? b.rating : -1;
        if (rb !== ra) return rb - ra;
        return (a.title || '').localeCompare(b.title || '');
      });
    }
    if (listSortBy === 'title') {
      return [...filtered].sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    }
    return filtered;
  }, [userEntries, shelfFilter, categoryFilter, listSearchQuery, listSortBy]);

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
            role="dialog"
            aria-modal="true"
            aria-label="Account Unavailable"
            className="fixed inset-0 z-[96] rx-pp-canvas flex flex-col"
          >
            <header className="sticky top-0 z-30 rx-pp-topbar px-3 sm:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={closePublicProfile}
                aria-label="Go back"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 -ml-1 rounded-xl text-sm font-medium text-slate-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back</span>
              </button>
            </header>
            <div className="flex-1 flex items-center justify-center p-6">
              <div className="rx-ob-card w-full max-w-sm rounded-2xl p-6 text-center space-y-4">
                <p className="text-sm font-semibold text-white">
                  This account has been deleted or is no longer available.
                </p>
                <button
                  type="button"
                  onClick={closePublicProfile}
                  className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
                >
                  Return
                </button>
              </div>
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
  const seqProgress = getSequenceProgress(effectiveXp.lifetimeXp);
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
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName} profile`}
      data-testid="public-profile-page"
      className="fixed inset-0 z-[96] rx-pp-canvas overflow-y-auto overflow-x-clip"
    >
      {/* Sticky Full-Screen Top Navigation Bar */}
      <header className="sticky top-0 z-30 rx-pp-topbar">
        <div className="w-full max-w-2xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={closePublicProfile}
              aria-label="Back from profile"
              className="inline-flex items-center justify-center w-9 h-9 -ml-1 rounded-full hover:bg-white/[0.08] text-slate-200 transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0 leading-tight">
              <div className="font-display text-sm font-bold text-white truncate">
                {displayName}
              </div>
              {usernameHandle && (
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  @{usernameHandle}
                </div>
              )}
            </div>
          </div>
          {!isSelf ? (
            <div ref={headerMenuRef} className="relative shrink-0">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={headerMenuOpen}
                aria-label="Profile options"
                data-testid="public-profile-overflow-btn"
                onClick={() => setHeaderMenuOpen((v) => !v)}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-white/[0.08] text-slate-200 transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>
              {headerMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-48 rounded-2xl bg-[#111218] border border-white/[0.12] p-1.5 shadow-2xl z-40 space-y-0.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      void handleCopyCode();
                    }}
                    className="w-full min-h-[38px] px-3 rounded-xl text-xs font-medium text-slate-200 hover:bg-white/[0.07] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>Copy Friend Code</span>
                  </button>
                  {effectiveRole !== 'monarch' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setReportOpen(true);
                        setReportMsg(null);
                      }}
                      className="w-full min-h-[38px] px-3 rounded-xl text-xs font-medium text-rose-300 hover:bg-rose-500/12 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5 shrink-0" />
                      <span>Report</span>
                    </button>
                  )}
                  {isFriend && friendTarget && (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={busyAction}
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        void handleFriendAction();
                      }}
                      className="w-full min-h-[38px] px-3 rounded-xl text-xs font-medium text-rose-300 hover:bg-rose-500/12 flex items-center gap-2.5 text-left transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <UserMinus className="w-3.5 h-3.5 shrink-0" />
                      <span>Remove Friend</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              aria-label={`Copy friend code ${friendCodeLabel}`}
              className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-full rx-ob-card rx-ob-card-hover text-[11px] font-mono text-slate-300 transition-colors shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">{friendCodeLabel}</span>
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </button>
          )}
        </div>
      </header>

      <div className="w-full max-w-2xl mx-auto pb-16 sm:pb-20">
        {/* Cinematic Cover Banner + Overlapping Circular Avatar */}
        <div className="relative">
          <div className="rx-keep-white relative h-36 sm:h-48 overflow-hidden bg-[#060911]">
            {hasExternalBanner && rawBanner ? (
              <img
                src={rawBanner}
                alt={`${displayName} cover`}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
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
            <div className="rx-ob-hero-fade absolute inset-0 pointer-events-none" />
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
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewEmblemKey(roleEmblemKey);
                        setPreviewReplayKey((k) => k + 1);
                      }}
                      title={`Inspect ${isMonarchProfile ? 'Monarch' : 'Sentinel'} emblem`}
                      className="inline-flex items-center shrink-0 cursor-pointer transition-transform hover:scale-105 active:scale-95"
                    >
                      <StaffRoleBadge
                        role={effectiveRole}
                        isOwnerFlag={isMonarchProfile}
                        isAdminFlag={isSentinelProfile}
                        size="xs"
                      />
                    </button>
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
                <span
                  key={`${badge.category}-${badge.rank}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.10] text-[10px] font-bold text-slate-200 tabular-nums"
                >
                  <Trophy className="w-2.5 h-2.5 text-amber-300/80 shrink-0" />
                  <span>
                    #{badge.rank} {badge.label}
                  </span>
                </span>
              ))}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.10] text-[10px] font-bold text-orange-200 tabular-nums">
                <Flame className="w-3 h-3 text-orange-300/85" />
                {streakCount}d streak
              </span>
              {tasteMatch !== null && tasteMatch > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.10] text-[10px] font-bold text-emerald-300 tabular-nums">
                  <Heart className="w-3 h-3 text-emerald-400/85" />
                  {tasteMatch}% Match
                </span>
              )}
            </div>

            {(bioMood.trim() || favCharacter) && (
              <div className="space-y-1">
                {bioMood.trim() && (
                  <p className="text-xs leading-relaxed text-slate-200 italic">
                    “{bioMood.trim()}”
                  </p>
                )}
                {favCharacter && (
                  <p className="text-[11px] text-slate-400 truncate">
                    Favorite Character:{' '}
                    <span className="text-[var(--rx-accent-text)] font-semibold">
                      {favCharacter}
                    </span>
                  </p>
                )}
              </div>
            )}

            {/* Dynamic Named-Level Tinted Level & XP Card (tap to inspect emblem & aura) */}
            {(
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
                        {seqProgress.sequence.title}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded-md font-mono text-[9.5px] font-bold shrink-0 tabular-nums"
                        style={{
                          backgroundColor: levelEmblemMeta.surfaceTintRgba,
                          color: levelEmblemMeta.lightHex,
                        }}
                      >
                        {seqProgress.sequence.shortLabel}
                      </span>
                    </div>
                    <div className="font-mono text-[10.5px] text-slate-400 tabular-nums truncate">
                      {effectiveXp.lifetimeXp.toLocaleString()} XP
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-slate-200 tabular-nums shrink-0">
                  {seqProgress.progressPct}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(4, seqProgress.progressPct)}%`,
                    background: `linear-gradient(90deg, ${levelEmblemMeta.deepHex}, ${levelEmblemMeta.midHex}, ${levelEmblemMeta.lightHex})`,
                    boxShadow: `0 0 10px ${levelEmblemMeta.glowRgba}`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono text-slate-400 tabular-nums">
                <span>
                  {seqProgress.nextSequence
                    ? `${seqProgress.xpToNext.toLocaleString()} XP to ${seqProgress.nextSequence.label}`
                    : 'Sequence 0 · Pinnacle'}
                </span>
                <span className="text-slate-500 group-hover:text-slate-300 transition-colors">
                  Tap to inspect
                </span>
              </div>
            </button>
            )}

            <div>

              {!isSelf && friendTarget && (
                <div className="pt-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyAction || Boolean(outgoingReq)}
                      onClick={() => {
                        if (isFriend) {
                          setHeaderMenuOpen(true);
                          return;
                        }
                        void handleFriendAction();
                      }}
                      className={`min-h-[34px] px-3 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-65 cursor-pointer ${
                        isFriend
                          ? 'bg-emerald-500/12 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/18'
                          : incomingReq
                          ? 'rx-pill-cta text-white'
                          : outgoingReq
                          ? 'bg-white/10 border border-white/15 text-slate-300'
                          : 'rx-pill-cta text-white'
                      }`}
                    >
                      {isFriend ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Friends ✓</span>
                        </>
                      ) : incomingReq ? (
                        <>
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Accept</span>
                        </>
                      ) : outgoingReq ? (
                        <>
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Pending</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5 shrink-0" />
                          <span>Add Friend</span>
                        </>
                      )}
                    </button>
                  </div>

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
                  const isSharedMovie =
                    friendEntry.format === 'MOVIE' ||
                    (friendEntry.mediaType === 'CINEMA' &&
                      ((friendEntry as {totalEpisodes?: number | null}).totalEpisodes ?? 0) <= 1);
                  const unit = friendEntry.mediaType === 'MANGA' ? 'Ch' : 'Ep';
                  const myLabel = isSharedMovie
                    ? myEntry.episodesWatched >= 1 || myEntry.status === 'completed'
                      ? 'Watched'
                      : 'Unwatched'
                    : `${unit} ${myEntry.episodesWatched}`;
                  const friendLabel = isSharedMovie
                    ? friendEntry.episodesWatched >= 1 || friendEntry.status === 'completed'
                      ? 'Watched'
                      : 'Unwatched'
                    : `${unit} ${friendEntry.episodesWatched}`;
                  return (
                    <button
                      key={`shared-${friendEntry.anilistId}`}
                      type="button"
                      onClick={() => {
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
                            {myLabel}
                            {typeof myEntry.rating === 'number' ? ` · ★${myEntry.rating}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 truncate text-[var(--rx-accent-text)]">
                          <span className="text-slate-400">Them:</span>
                          <span>
                            {friendLabel}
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

          {/* Friend Compatibility Strip: Mutual 8.5+ Shared Favorites & 1-Tap Unseen Picker */}
          {!isSelf && isListPublic && (
            <div className="rounded-xl bg-white/[0.03] px-3 py-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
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
                  className="rx-ob-card rx-ob-card-hover min-h-[32px] px-3 rounded-full text-[11px] font-semibold text-slate-100 inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors cursor-pointer"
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
                          onSelectAnimeId?.(unseenPick.id);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/18 text-[10.5px] font-semibold text-white"
                      >
                        Open Details
                      </button>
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

          {/* Spacious Always-Visible Public Tracked Lists OR Privacy Notice */}
          <section
            aria-label="Tracked Lists"
            data-testid="public-profile-tracked-lists"
            className="space-y-2.5 pt-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Tv className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                  Tracked Lists
                </h3>
                {isListPublic && (
                  <span className="px-2 py-0.5 rounded-full rx-ob-card text-[10.5px] font-mono font-semibold text-slate-300 tabular-nums shrink-0">
                    {filteredEntries.length}
                    {filteredEntries.length !== userEntries.length ? ` / ${userEntries.length}` : ''}
                  </span>
                )}
              </div>
              {isListPublic && userEntries.length > 1 && (
                <button
                  type="button"
                  data-testid="public-profile-sort-btn"
                  onClick={() =>
                    setListSortBy((prev) =>
                      prev === 'recent' ? 'rating' : prev === 'rating' ? 'title' : 'recent'
                    )
                  }
                  className="rx-ob-card rx-ob-card-hover inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold text-slate-300 hover:text-white shrink-0 transition-colors cursor-pointer"
                  aria-label="Cycle sort order"
                >
                  <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />
                  <span>
                    {listSortBy === 'recent'
                      ? 'Recent'
                      : listSortBy === 'rating'
                      ? 'Rating'
                      : 'A–Z'}
                  </span>
                </button>
              )}
            </div>

            {!isListPublic ? (
              <div className="rx-ob-card rounded-2xl p-6 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-white/[0.05] border border-white/[0.08] flex items-center justify-center mx-auto text-amber-300">
                  <Lock className="w-4 h-4" />
                </div>
                <p className="text-xs sm:text-sm font-semibold text-slate-200">
                  This user&apos;s watchlist is set to private
                </p>
                <p className="text-[11.5px] text-slate-400">
                  Their rank, stats, and content mix breakdown remain visible.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {/* Lightweight Search Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={listSearchQuery}
                    onChange={(e) => {
                      setListSearchQuery(e.target.value);
                      setVisibleListsCap(40);
                    }}
                    placeholder="Search tracked titles..."
                    aria-label="Search tracked titles"
                    className="rx-ob-input w-full min-h-[36px] rounded-xl pl-9 pr-8 text-xs placeholder:text-slate-500"
                  />
                  {listSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setListSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Category Filter Pills (empty categories hidden, counts appended) */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(
                    [
                      {key: 'all', label: 'All', count: categoryCounts.all},
                      {key: 'ANIME', label: 'Anime', count: categoryCounts.ANIME},
                      {key: 'MANGA', label: 'Manga', count: categoryCounts.MANGA},
                      {key: 'CINEMA', label: 'Cinema', count: categoryCounts.CINEMA},
                    ] as const
                  )
                    .filter((cat) => cat.key === 'all' || cat.count > 0)
                    .map((cat) => {
                      const active = categoryFilter === cat.key;
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => {
                            setCategoryFilter(cat.key);
                            setVisibleListsCap(40);
                          }}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'rx-ob-seg-active'
                              : 'rx-ob-card text-slate-400 hover:text-white'
                          }`}
                        >
                          {cat.label}
                          {cat.key !== 'all' ? (
                            <span className="ml-1 font-mono text-[10px] opacity-75">
                              {cat.count}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                </div>

                {/* Status Filter Pills: All · Active · Completed · Watch Later */}
                <div className="rx-ob-seg-track grid grid-cols-4 p-0.5 rounded-xl gap-0.5">
                  {(
                    [
                      {key: 'all', label: 'All'},
                      {key: 'watching', label: 'Active'},
                      {key: 'completed', label: 'Completed'},
                      {key: 'watch_later', label: 'Watch Later'},
                    ] as const
                  ).map((tab) => {
                    const active = shelfFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setShelfFilter(tab.key);
                          setVisibleListsCap(40);
                        }}
                        className={`min-h-[30px] px-1.5 rounded-lg text-[10.5px] sm:text-[11px] font-semibold whitespace-nowrap truncate transition-colors cursor-pointer ${
                          active ? 'rx-ob-seg-active' : 'rx-ob-seg-idle'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {filteredEntries.length === 0 ? (
                  <div className="rx-ob-card rounded-2xl p-6 text-center text-xs text-slate-400">
                    {userEntries.length === 0
                      ? 'No tracked entries shared yet.'
                      : 'No titles match your current filters.'}
                  </div>
                ) : (
                  <div className="pt-0.5">
                    {filteredEntries.slice(0, visibleListsCap).map((item) => {
                      const statusLabel =
                        item.status === 'watching'
                          ? 'Active'
                          : item.status === 'watch_later'
                          ? 'Watch Later'
                          : item.status === 'completed'
                          ? 'Completed'
                          : 'Dropped';
                      const isMovieItem =
                        item.format === 'MOVIE' &&
                        !(
                          item.mediaType === 'CINEMA' &&
                          typeof item.totalEpisodes === 'number' &&
                          item.totalEpisodes > 1
                        );
                      const totalEp =
                        typeof item.totalEpisodes === 'number' && item.totalEpisodes > 0
                          ? item.totalEpisodes
                          : null;
                      const yearText =
                        typeof item.seasonYear === 'number' && item.seasonYear >= 1900
                          ? String(item.seasonYear)
                          : null;
                      const isMangaItem =
                        item.mediaType === 'MANGA' ||
                        item.format === 'MANGA' ||
                        item.format === 'NOVEL' ||
                        item.format === 'ONE_SHOT';
                      const progressText = isMovieItem
                        ? yearText
                          ? `Movie · ${yearText}`
                          : 'Movie'
                        : isMangaItem
                        ? totalEp
                          ? `Ch ${item.episodesWatched}/${totalEp}`
                          : `Ch ${item.episodesWatched}`
                        : totalEp
                        ? `Ep ${item.episodesWatched}/${totalEp}`
                        : `Ep ${item.episodesWatched}`;
                      const hasRating = typeof item.rating === 'number' && item.rating > 0;
                      const mediaKindTag = isMovieItem
                        ? 'Movie'
                        : isMangaItem
                        ? 'Manga'
                        : item.mediaType === 'CINEMA'
                        ? 'Series'
                        : item.mediaType === 'BOOK'
                        ? 'Book'
                        : 'Anime';
                      const statusTextColor =
                        item.status === 'completed'
                          ? 'text-emerald-300'
                          : item.status === 'watching'
                          ? 'text-sky-300'
                          : item.status === 'watch_later'
                          ? 'text-amber-300'
                          : 'text-rose-300';

                      return (
                        <button
                          key={`${item.anilistId}_${item.status}`}
                          type="button"
                          onClick={() => {
                            onSelectAnimeId?.(
                              resolveCanonicalCinemaId(item.anilistId, {
                                mediaType: item.mediaType,
                                format: isMovieItem ? 'MOVIE' : item.mediaType === 'CINEMA' ? 'TV' : item.format,
                                tmdbId: item.tmdbId,
                                totalEpisodes: item.totalEpisodes,
                              })
                            );
                          }}
                          className="w-full min-h-[60px] py-2 px-1 flex items-center gap-3 text-left border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.03] transition-colors cursor-pointer"
                        >
                          {item.coverImage ? (
                            <img
                              src={item.coverImage}
                              alt={item.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-9 h-[52px] rounded-md object-cover shrink-0 bg-white/5"
                            />
                          ) : (
                            <div className="w-9 h-[52px] rounded-md bg-white/[0.06] shrink-0" />
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="text-[13px] font-semibold text-white truncate leading-tight">
                              {item.title}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] leading-tight truncate">
                              <span className={`font-semibold ${statusTextColor}`}>
                                {statusLabel}
                              </span>
                              <span className="text-zinc-600">·</span>
                              <span className="text-zinc-400">{mediaKindTag}</span>
                              {!isMovieItem && (
                                <>
                                  <span className="text-zinc-600">·</span>
                                  <span className="font-mono text-zinc-300 tabular-nums">
                                    {progressText}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="shrink-0 flex items-center gap-1.5 pl-1">
                            {hasRating ? (
                              <span className="font-mono text-[11px] font-bold text-amber-300 tabular-nums">
                                ★ {item.rating}
                              </span>
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                            )}
                          </div>
                        </button>
                      );
                    })}

                    {filteredEntries.length > visibleListsCap && (
                      <button
                        type="button"
                        onClick={() => setVisibleListsCap((c) => c + 40)}
                        className="rx-ob-card rx-ob-card-hover w-full min-h-[42px] rounded-xl text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                      >
                        Show more ({filteredEntries.length - visibleListsCap} remaining)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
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
                  : `${getSequenceByNumber(10 - Math.max(1, Math.min(10, previewMeta.minLevel ?? 1))).fullLabel} Emblem & Aura`}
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
                    {previewMeta.materialName.toLowerCase().includes('obsidian')
                      ? `Synced ${previewMeta.materialName.toLowerCase()} electric aura around avatar & navigation bar.`
                      : `Synced obsidian & ${previewMeta.materialName.toLowerCase()} electric aura around avatar & navigation bar.`}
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
