import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {doc, onSnapshot} from 'firebase/firestore';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Film,
  Flag,
  Flame,
  Heart,
  Lock,
  Send,
  Sparkles,
  Trophy,
  Tv,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {db} from '../lib/firebase';
import {getPreferredTitle, searchAnime} from '../services/anilist';
import {
  computeEffectiveSeasonalRank,
  computeEffectiveXp,
  computeLifetimeLevel,
  resolveSafeMemberAvatar,
} from '../services/appMeta';
import {
  computeCategoryBreakdown,
  computeGlobalTop5Badges,
  getEffectiveUserRole,
} from '../services/part2Logic';
import {
  AnimeMedia,
  ContentMix,
  FriendProfile,
  GroupWatchlistEntry,
  PublicUserDoc,
  WatchlistEntry,
} from '../types/anime';
import {
  AstralRankBadge,
  AstralRankPill,
  StaffRoleBadge,
  Top5GlobalBadgePill,
} from './AstralRankBadge';
import {ContentMixDonut, DonutSourceEntry} from './ContentMixDonut';
import {AvatarEnergyWaveFrame, resolveUserWaveCoatKey} from './NavEnergyWave';
import {RankCrest, normalizeRankCrestKey} from './RankCrest';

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
  let movie = 0;
  let series = 0;
  let kdrama = 0;
  for (const e of entries) {
    const isManga =
      e.mediaType === 'MANGA' ||
      e.format === 'MANGA' ||
      e.format === 'NOVEL' ||
      e.format === 'ONE_SHOT';
    const isCinema = e.mediaType === 'CINEMA' || Boolean(e.tmdbId);
    if (isManga) {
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
    animeCount: anime,
    mangaCount: manga,
    cinemaCount: cinema,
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
  } = useVault();

  const [busyAction, setBusyAction] = useState(false);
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

  useEffect(() => {
    setShelfFilter('all');
    setReportOpen(false);
    setReportReason('');
    setReportMsg(null);
    setRecommendOpen(false);
    setRecommendQuery('');
    setRecommendResults([]);
    setRecommendFeedback(null);
    if (!publicProfileUid) {
      setUserProfileDoc(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'users', publicProfileUid),
      (snap) => {
        if (snap.exists()) {
          setUserProfileDoc(snap.data() as PublicUserDoc);
        } else {
          setUserProfileDoc(null);
        }
      },
      () => {
        // Non-blocking fallback when user doc is not readable or offline
      }
    );
    return () => unsub();
  }, [publicProfileUid]);

  useEffect(() => {
    if (!recommendOpen) return;
    const q = recommendQuery.trim();
    if (q.length < 2) {
      setRecommendResults([]);
      setSearchingRecommend(false);
      return;
    }
    setSearchingRecommend(true);
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 5, sort: 'POPULARITY_DESC'})
        .then(setRecommendResults)
        .catch(() => setRecommendResults([]))
        .finally(() => setSearchingRecommend(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [recommendOpen, recommendQuery]);

  const profile = useMemo(
    () =>
      publicProfileUid ? friendProfiles.find((p) => p.uid === publicProfileUid) ?? null : null,
    [friendProfiles, publicProfileUid]
  );

  const isListPublic = useMemo(() => {
    if (typeof userProfileDoc?.isListPublic === 'boolean') return userProfileDoc.isListPublic;
    if (typeof profile?.isListPublic === 'boolean') return profile.isListPublic;
    return true;
  }, [userProfileDoc?.isListPublic, profile?.isListPublic]);

  const userEntries = useMemo(() => {
    if (!publicProfileUid || !isListPublic) return [];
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
    isListPublic,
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
    if (userProfileDoc?.contentMix && userProfileDoc.contentMix.totalTracked > 0) {
      return userProfileDoc.contentMix;
    }
    if (profile?.contentMix && profile.contentMix.totalTracked > 0) {
      return profile.contentMix;
    }
    if (isListPublic) {
      return deriveContentMixFromGroup(userEntries);
    }
    return {
      animePct: 0,
      mangaPct: 0,
      cinemaPct: 0,
      animeCount: 0,
      mangaCount: 0,
      cinemaCount: 0,
      totalTracked: 0,
    };
  }, [userProfileDoc?.contentMix, profile?.contentMix, isListPublic, userEntries]);

  const mergedTopGenres = useMemo(
    () => userProfileDoc?.topGenres ?? profile?.topGenres,
    [userProfileDoc?.topGenres, profile?.topGenres]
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

  const publicTop5Badges = useMemo(() => {
    if (!publicProfileUid) return [];
    const byUid = new Map<string, GroupWatchlistEntry[]>();
    for (const item of groupWatchlist) {
      if (!item?.uid) continue;
      const list = byUid.get(item.uid) ?? [];
      list.push(item);
      byUid.set(item.uid, list);
    }
    const participants = friendProfiles.map((fp) => {
      const fpGroup = byUid.get(fp.uid) ?? [];
      const docMatch = fp.uid === publicProfileUid ? userProfileDoc : null;
      const watchlistItems =
        Array.isArray(docMatch?.watchlistItems) && docMatch.watchlistItems.length > 0
          ? docMatch.watchlistItems
          : fpGroup.length > 0
          ? fpGroup
          : fp.watchlistItems;
      return {
        ...fp,
        role: getEffectiveUserRole(fp.uid, docMatch?.role || fp.role, {
          isOwner: docMatch?.isOwner === true,
          sentinelUids,
          staffSettings,
        }),
        seasonalXP: Math.max(docMatch?.seasonalXP ?? 0, fp.seasonalXP ?? 0),
        lifetimeXP: Math.max(docMatch?.lifetimeXP ?? 0, docMatch?.xp ?? 0, fp.lifetimeXP ?? 0, fp.xp ?? 0),
        watchlistItems,
      };
    });
    return computeGlobalTop5Badges(participants, publicProfileUid);
  }, [friendProfiles, groupWatchlist, publicProfileUid, userProfileDoc, sentinelUids, staffSettings]);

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

  const isSelf = user?.uid === publicProfileUid;
  const isFriend = myFriendUids.includes(publicProfileUid);
  const incomingReq = incomingFriendRequests.find((r) => r.fromUid === publicProfileUid) ?? null;
  const outgoingReq = outgoingFriendRequests.find((r) => r.toUid === publicProfileUid) ?? null;

  const userGroupRawEntries = useMemo(
    () =>
      publicProfileUid
        ? groupWatchlist.filter((w) => w.uid === publicProfileUid)
        : [],
    [groupWatchlist, publicProfileUid]
  );

  const mergedEntriesForStats = userEntries.length > 0 ? userEntries : userGroupRawEntries;
  const entriesBreakdown =
    mergedEntriesForStats.length > 0
      ? computeCategoryBreakdown(
          mergedEntriesForStats.map((w) => ({
            mediaType: (w.mediaType as WatchlistEntry['mediaType']) || 'ANIME',
            format: (w.format as WatchlistEntry['format']) || 'TV',
            status: (w.status as WatchlistEntry['status']) || 'watching',
            episodesWatched: w.episodesWatched || 0,
          }))
        )
      : null;

  const episodesCount = Math.max(
    userProfileDoc?.episodesWatched ?? 0,
    userProfileDoc?.episodesCount ?? 0,
    profile?.episodesWatched ?? 0,
    profile?.episodesCount ?? 0,
    entriesBreakdown?.episodesCount ?? 0
  );
  const chaptersCount = Math.max(
    userProfileDoc?.chaptersRead ?? 0,
    userProfileDoc?.chaptersCount ?? 0,
    profile?.chaptersRead ?? 0,
    profile?.chaptersCount ?? 0,
    entriesBreakdown?.chaptersCount ?? 0
  );
  const moviesCount = Math.max(
    userProfileDoc?.moviesWatched ?? 0,
    userProfileDoc?.cinemaCount ?? 0,
    profile?.moviesWatched ?? 0,
    profile?.cinemaCount ?? 0,
    entriesBreakdown?.cinemaCount ?? 0
  );
  const booksCount = Math.max(
    profile?.booksCount ?? 0,
    entriesBreakdown?.booksCount ?? 0
  );
  const completedCount = Math.max(
    userProfileDoc?.completedCount ?? 0,
    profile?.completedCount ?? 0,
    mergedEntriesForStats.filter((w) => w.status === 'completed').length
  );

  const xpInput = {
    seasonalXP: Math.max(userProfileDoc?.seasonalXP ?? 0, profile?.seasonalXP ?? 0),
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
  const seasonalRank = computeEffectiveSeasonalRank(xpInput);
  const lifetimeInfo = computeLifetimeLevel(effectiveXp.lifetimeXp);

  const levelNumber = lifetimeInfo.level;
  const streakCount =
    userProfileDoc?.streak ??
    userProfileDoc?.dailyStreak ??
    profile?.streak ??
    profile?.dailyStreak ??
    0;

  const trophies = Array.isArray(profile?.pastSeasonTrophies)
    ? profile!.pastSeasonTrophies.slice(-6)
    : [];
  const topFavs = Array.isArray(profile?.topFavorites) && profile!.topFavorites.length > 0
    ? profile!.topFavorites.slice(0, 9)
    : Array.isArray(userProfileDoc?.topFavorites)
    ? userProfileDoc!.topFavorites.slice(0, 9)
    : Array.isArray(profile?.top3x3)
    ? profile!.top3x3.slice(0, 9)
    : [];

  const displayName =
    (isSelf ? currentUserProfile.displayName : '') ||
    userProfileDoc?.displayName ||
    userProfileDoc?.name ||
    profile?.displayName ||
    userEntries[0]?.userName ||
    'Ryuxy Member';
  const usernameHandle = profile?.username || userProfileDoc?.username;
  const avatarPhoto =
    resolveSafeMemberAvatar(
      publicProfileUid,
      profile?.avatar || profile?.photoURL || userProfileDoc?.avatar || userProfileDoc?.photoURL,
      user?.uid,
      activeAvatarUrl
    ) || undefined;
  const bioMood = profile?.mood || profile?.bio || userProfileDoc?.mood || userProfileDoc?.bio || '';
  const favCharacter =
    profile?.favoriteCharacter || userProfileDoc?.favoriteCharacter || '';
  const resolvedRole = profile?.role || userProfileDoc?.role;
  const effectiveRole = getEffectiveUserRole(publicProfileUid, resolvedRole, {
    isOwner: userProfileDoc?.isOwner === true,
    sentinelUids,
    staffSettings,
  });
  const isMonarchProfile = effectiveRole === 'monarch';
  const isSentinelProfile = effectiveRole === 'sentinel';
  const friendCodeLabel =
    profile?.friendCode || `RYX-${publicProfileUid.slice(0, 4).toUpperCase()}`;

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
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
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
      setBusyAction(false);
    }
  };

  const energyWaveEnabled = preferences.navCoatEnabled !== false;
  const friendWaveCoatKey = energyWaveEnabled
    ? resolveUserWaveCoatKey({
        rank: seasonalRank.rank,
        coatMode: isSelf ? preferences.navCoatMode || 'role' : 'role',
        uid: publicProfileUid,
        role: effectiveRole,
        isOwner: isMonarchProfile,
        isAdmin: isMonarchProfile || isSentinelProfile,
        sentinelUids,
        staffSettings,
      })
    : null;

  const heroAccentColor = isMonarchProfile
    ? '#FBBF24'
    : isSentinelProfile
    ? '#38BDF8'
    : seasonalRank.color;
  const heroCrestKey = isMonarchProfile
    ? 'monarch'
    : isSentinelProfile
    ? 'sentinel'
    : normalizeRankCrestKey(seasonalRank.rank);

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
        className="w-full max-w-md sm:max-w-lg rounded-2xl bg-[#090d16] border border-white/15 shadow-2xl max-h-[86dvh] overflow-y-auto no-scrollbar"
      >
        {/* Cinematic Cover Banner + Overlapping Circular Avatar */}
        <div className="relative">
          <div className="relative h-28 sm:h-32 overflow-hidden rounded-t-2xl bg-[#060911]">
            {(profile?.bannerUrl || userProfileDoc?.bannerUrl) && (
              <img
                src={profile?.bannerUrl || userProfileDoc?.bannerUrl}
                alt={`${displayName} cover`}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center opacity-75"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(ellipse 90% 100% at 80% 15%, ${heroAccentColor}36 0%, transparent 62%), radial-gradient(ellipse 70% 90% at 15% 25%, rgba(225,29,72,0.16) 0%, transparent 60%)`,
              }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-30 pointer-events-none"
              style={{
                background:
                  'linear-gradient(122deg, transparent 22%, rgba(255,255,255,0.09) 34%, transparent 48%, rgba(255,255,255,0.05) 64%, transparent 78%)',
              }}
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 400 140"
              className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
            >
              <circle cx="315" cy="48" r="68" fill="none" stroke={heroAccentColor} strokeWidth="0.8" strokeDasharray="3 7" />
              <circle cx="315" cy="48" r="46" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="0.7" />
              <line x1="230" y1="48" x2="395" y2="48" stroke="rgba(255,255,255,0.2)" strokeWidth="0.6" />
            </svg>
            <div
              aria-hidden="true"
              className="absolute right-4 top-2.5 opacity-25 pointer-events-none"
            >
              <RankCrest rank={heroCrestKey} className="w-14 h-14" animated={false} />
            </div>
            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#090d16] via-[#090d16]/75 to-transparent" />

            <button
              type="button"
              onClick={closePublicProfile}
              aria-label="Close profile modal"
              className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-slate-200 flex items-center justify-center backdrop-blur-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Overlapping Avatar + Identity */}
          <div className="px-4 sm:px-5 -mt-10 relative z-10 flex items-end justify-between gap-3">
            <div className="flex items-end gap-3.5 min-w-0">
              <AvatarEnergyWaveFrame
                coatKey={friendWaveCoatKey}
                enabled={energyWaveEnabled}
                size="lg"
              >
                {avatarPhoto ? (
                  <img
                    src={avatarPhoto}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-full object-cover border-2 border-[#090d16] bg-[var(--rx-bg)] shadow-xl"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-[var(--rx-accent-soft)] border-2 border-[#090d16] flex items-center justify-center text-2xl font-bold text-white shadow-xl">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}
              </AvatarEnergyWaveFrame>

              <div className="min-w-0 pb-1 space-y-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="font-display text-lg font-bold text-white truncate">
                    {displayName}
                  </h2>
                  <AstralRankBadge rank={seasonalRank.rank} color={seasonalRank.color} size="xs" />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  {usernameHandle && (
                    <span className="font-mono text-[var(--rx-accent-text)] truncate">
                      @{usernameHandle}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-300 hover:text-white"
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
          {/* Prestige Crest & Global Badges Row */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <StaffRoleBadge
                role={effectiveRole}
                isOwnerFlag={isMonarchProfile}
                size="xs"
              />
              <AstralRankPill
                rank={seasonalRank.rank}
                color={seasonalRank.color}
                suffix={`Lv.${levelNumber}`}
                size="xs"
              />
              {publicTop5Badges.slice(0, 1).map((badge) => (
                <Top5GlobalBadgePill
                  key={`${badge.category}-${badge.rank}`}
                  rank={badge.rank}
                  label={badge.label}
                  size="xs"
                />
              ))}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-500/15 border border-orange-400/30 text-[10px] font-bold text-orange-200">
                <Flame className="w-3 h-3" />
                {streakCount}d streak
              </span>
              {tasteMatch !== null && tasteMatch > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-200">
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

            {/* Glowing Level & XP Progress Bar */}
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">
                  {effectiveXp.seasonalXp.toLocaleString()} XP · Level {levelNumber} · {seasonalRank.rank}
                </span>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                  {seasonalRank.nextThreshold
                    ? `${seasonalRank.progressPct}%`
                    : 'MAX'}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(4, seasonalRank.progressPct)}%`,
                    background: `linear-gradient(90deg, ${seasonalRank.color}, var(--rx-accent))`,
                    boxShadow: `0 0 12px ${seasonalRank.color}88`,
                  }}
                />
              </div>
            </div>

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
                                      if (ok) {
                                        setRecommendOpen(false);
                                        setRecommendQuery('');
                                        setRecommendFeedback(`Recommended "${mediaTitle}" to ${displayName}!`);
                                      }
                                    } catch (err) {
                                      setRecommendFeedback(
                                        err instanceof Error && err.message
                                          ? err.message
                                          : 'Could not send recommendation right now.'
                                      );
                                    } finally {
                                      setSendingRecommend(false);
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
                                    if (ok) {
                                      setRecommendOpen(false);
                                      setRecommendFeedback(`Recommended "${item.title}" to ${displayName}!`);
                                    }
                                  } catch (err) {
                                    setRecommendFeedback(
                                      err instanceof Error && err.message
                                        ? err.message
                                        : 'Could not send recommendation right now.'
                                    );
                                  } finally {
                                    setSendingRecommend(false);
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
                        setSubmittingReport(true);
                        setReportMsg(null);
                        try {
                          const ok = await reportUserProfile(
                            {
                              uid: publicProfileUid,
                              displayName,
                              mood: profile?.mood,
                            },
                            reportReason || 'Inappropriate display name or bio'
                          );
                          if (ok) {
                            setReportOpen(false);
                            setReportReason('');
                            setReportMsg('Profile reported to moderation team.');
                          }
                        } catch {
                          setReportMsg('Could not submit report right now.');
                        } finally {
                          setSubmittingReport(false);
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

          {/* 4 Elevated Collector Vault Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Tv className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>Episodes</span>
              </div>
              <div className="font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                {episodesCount.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <BookOpen className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                <span>Chapters</span>
              </div>
              <div className="font-mono text-base sm:text-lg font-bold text-[var(--rx-accent-text)] tabular-nums">
                {chaptersCount.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Film className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Movies</span>
              </div>
              <div className="font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                {moviesCount.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Completed</span>
              </div>
              <div className="font-mono text-base sm:text-lg font-bold text-emerald-300 tabular-nums">
                {completedCount.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Past 6 Seasons Trophies */}
          {trophies.length > 0 && (
            <div className="rounded-xl bg-[var(--rx-bg)]/75 border border-white/8 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>Past 6 Seasons</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {trophies.map((t) => (
                  <span
                    key={t.seasonKey}
                    className="px-2 py-1 rounded-lg bg-amber-500/12 border border-amber-400/30 text-[11px] font-semibold text-amber-200"
                  >
                    {t.seasonKey}: {t.rankName} ({t.xp} XP)
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Interactive Circular Content Mix Donut Chart (Always visible) */}
          <ContentMixDonut
            contentMix={contentMix}
            entries={donutEntries}
            topGenres={mergedTopGenres}
            compact
          />

          {/* Top Favorites 3x3 */}
          {topFavs.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Sparkles className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                <span>Top Favorites</span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {topFavs.map((fav) => (
                  <button
                    key={fav.anilistId}
                    type="button"
                    onClick={() => {
                      closePublicProfile();
                      onSelectAnimeId?.(fav.anilistId);
                    }}
                    className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-white/10 text-left"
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
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-1.5">
                      <div className="text-[10px] font-semibold text-white line-clamp-1">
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
    </div>,
    document.body
  );
};
