import React, {Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Capacitor} from '@capacitor/core';
import {Share} from '@capacitor/share';
import {doc, getDoc} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {resolveCanonicalCinemaId} from '../services/tmdb';
import {
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Eye,
  Flame,
  Gift,
  Globe,
  Link2,
  ListPlus,
  Loader2,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Vote,
  X,
  XCircle,
} from 'lucide-react';
import {
  LevelTitlePill,
  SovereignCrest,
  StaffRoleBadge,
  Top5GlobalBadgePill,
} from '../components/SovereignRoleBadge';
import {usePullToRefresh} from '../hooks/usePullToRefresh';
import {
  AvatarEnergyWaveFrame,
  resolveUserWaveCoatKey,
} from '../components/NavEnergyWave';
import {SubmitLinkModal} from '../components/SubmitLinkModal';
import {RyuxyLoader} from '../components/RyuxyLoader';
import {deriveFriendCode, useVault} from '../context/VaultContext';

const TriviaArenaPanel = React.lazy(() =>
  import('../components/TriviaArenaPanel').then((m) => ({default: m.TriviaArenaPanel}))
);
import {getPreferredTitle, searchAnime, searchManga} from '../services/anilist';
import {buildSquadActivityItems} from '../services/homeSections';
import {getSafeDisplayInitial} from '../services/exploreHelpers';
import {
  computeEffectiveXp,
  computeLifetimeLevel,
  getLevelTitle,
  resolveSafeMemberAvatar,
} from '../services/appMeta';
import {
  computeCategoryBreakdown,
  computeGlobalTop5Badges,
  getEffectiveUserRole,
  GlobalPrestigeBadge,
  LeaderboardCategory,
  LeaderboardParticipantInput,
  LeaderboardScope,
  RankedLeaderboardEntry,
  resolveDisplayedTop5Badges,
  sortAndRankLeaderboard,
} from '../services/part2Logic';
import {
  AnimeMedia,
  FriendProfile,
  GroupWatchlistEntry,
  MediaFormat,
  StaffRole,
  WatchlistEntry,
  WatchPollOption,
} from '../types/anime';

interface FriendsViewProps {
  onSelectAnimeId: (id: number) => void;
  standaloneView?: 'friends' | 'leaderboard' | 'arena';
}

type FriendsSheet = 'leaderboard' | 'arena' | 'shared' | 'requests' | 'invite' | 'privacy';

function formatCompactXp(xp: number): string {
  const safe = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}m XP`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}k XP`;
  return `${Math.round(safe).toLocaleString()} XP`;
}

function formatEditorialMemberSubtitle(
  role: StaffRole | undefined,
  levelMeta: {shortSequenceLabel: string; title: string}
): string {
  if (role === 'owner' || role === 'monarch') {
    return `Monarch · ${levelMeta.shortSequenceLabel}`;
  }
  if (role === 'admin' || role === 'sentinel') {
    return `Sentinel · ${levelMeta.shortSequenceLabel}`;
  }
  return `${levelMeta.shortSequenceLabel} · ${levelMeta.title}`;
}

function formatRelativeTime(ts: unknown): string {
  if (!ts) return 'Just now';
  let ms = 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as {toMillis: () => number}).toMillis === 'function'
  ) {
    ms = (ts as {toMillis: () => number}).toMillis();
  } else if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    ms = Number((ts as {seconds: number}).seconds) * 1000;
  } else if (typeof ts === 'number') {
    ms = ts;
  }
  if (!ms) return 'Just now';
  const diffMin = Math.floor((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return `${Math.floor(diffHrs / 24)}d ago`;
}

const VIP_INVITE_IMAGE_PATH = '/ryuxy-invite-card.png';

let preloadedVipInviteBlob: Blob | null = null;
let vipInviteBlobPromise: Promise<Blob | null> | null = null;

function getOrPreloadVipInviteBlob(): Promise<Blob | null> {
  if (preloadedVipInviteBlob) return Promise.resolve(preloadedVipInviteBlob);
  if (vipInviteBlobPromise) return vipInviteBlobPromise;
  if (typeof fetch === 'undefined') return Promise.resolve(null);
  vipInviteBlobPromise = fetch(VIP_INVITE_IMAGE_PATH)
    .then(async (res) => {
      if (!res.ok) {
        vipInviteBlobPromise = null;
        return null;
      }
      const b = await res.blob();
      preloadedVipInviteBlob = b;
      return b;
    })
    .catch(() => {
      vipInviteBlobPromise = null;
      return null;
    });
  return vipInviteBlobPromise;
}

function formatShortReferralTime(ts: unknown): string {
  if (!ts) return 'Recent';
  let ms = 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as {toMillis: () => number}).toMillis === 'function'
  ) {
    ms = (ts as {toMillis: () => number}).toMillis();
  } else if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    ms = Number((ts as {seconds: number}).seconds) * 1000;
  } else if (typeof ts === 'number') {
    ms = ts;
  }
  if (!ms) return 'Recent';
  return new Date(ms).toLocaleDateString();
}

function computeTasteMatch(
  myMap: Map<number, {rating?: number | null; status: string; genres?: string[]}>,
  friendEntries: GroupWatchlistEntry[]
): number | null {
  if (myMap.size === 0 || friendEntries.length === 0) return null;

  let sharedCount = 0;
  let scoreSum = 0;
  const myGenres = new Set<string>();
  const friendGenres = new Set<string>();

  for (const [, val] of myMap.entries()) {
    for (const g of val.genres ?? []) myGenres.add(g);
  }
  for (const fe of friendEntries) {
    for (const g of fe.genres ?? []) friendGenres.add(g);
    const mine = myMap.get(fe.anilistId);
    if (mine) {
      sharedCount += 1;
      if (mine.rating && fe.rating) {
        const diff = Math.abs(mine.rating - fe.rating);
        scoreSum += Math.max(0.2, 1 - diff / 9);
      } else {
        scoreSum += 0.85;
      }
    }
  }

  let genreOverlap = 0;
  if (myGenres.size > 0 && friendGenres.size > 0) {
    let common = 0;
    for (const g of myGenres) {
      if (friendGenres.has(g)) common += 1;
    }
    genreOverlap = common / Math.max(1, Math.min(myGenres.size, friendGenres.size));
  }

  if (sharedCount === 0 && genreOverlap === 0) return null;
  const sharedPart = sharedCount > 0 ? (scoreSum / sharedCount) * 72 : 35;
  const depthBonus = Math.min(18, sharedCount * 3);
  const genrePart = genreOverlap * 18;
  return Math.max(12, Math.min(99, Math.round(sharedPart + depthBonus * 0.5 + genrePart * 0.6)));
}

const RoleBadge: React.FC<{role?: StaffRole}> = ({role}) => (
  <StaffRoleBadge
    role={role}
    isOwnerFlag={role === 'owner' || role === 'monarch'}
    isAdminFlag={role === 'admin' || role === 'sentinel'}
    size="xs"
  />
);

const SocialHubSheet: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  inline?: boolean;
  children: React.ReactNode;
}> = ({open, title, subtitle, onClose, inline = false, children}) => {
  if (!open) return null;
  if (inline) {
    return (
      <div
        data-testid={`standalone-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        className="w-full max-w-full min-w-0 space-y-4 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-8 pt-2"
      >
        {children}
      </div>
    );
  }
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="rx-social-sheet-backdrop fixed inset-0 z-[92] flex flex-col sm:items-center sm:justify-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="rx-social-sheet-panel rx-detail-card-bloom flex flex-col w-full h-full sm:h-auto sm:max-h-[88dvh] sm:max-w-3xl sm:rounded-3xl overflow-hidden"
      >
        <header className="rx-social-sheet-header sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-5 pt-[max(12px,env(safe-area-inset-top,0px))] pb-3 sm:py-3.5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] text-zinc-200 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-[16px] font-semibold tracking-tight text-white truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[11px] text-zinc-400 truncate">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Dismiss ${title}`}
            className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] space-y-4">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

export const FriendsView: React.FC<FriendsViewProps> = ({
  onSelectAnimeId,
  standaloneView = 'friends',
}) => {
  const {
    user,
    authReady,
    isAdmin,
    userRole,
    watchlist,
    watchlistArray,
    arenaScores,
    groupWatchlist,
    friendProfiles,
    requests,
    polls,
    pollVotes,
    sharedWatchlists,
    preferences,
    updatePreferences,
    requestSignIn,
    submitAnimeRequest,
    toggleRequestStatus,
    deleteAnimeRequest,
    createPoll,
    votePoll,
    deletePoll,
    createSharedWatchlist,
    addToSharedWatchlist,
    removeFromSharedWatchlist,
    deleteSharedWatchlist,
    friendCode,
    referrals,
    redeemedReferralCode,
    referralCount,
    referralXpEarned,
    redeemReferralCode,
    myFriendUids,
    incomingFriendRequests,
    outgoingFriendRequests,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    cancelFriendRequest,
    removeFriend,
    openPublicProfile,
    staffSettings,
    sentinelUids,
    deletedUids,
    xpStats,
    activeAvatarUrl,
    currentUserProfile,
    isOwner,
    acquireScope,
    refreshSocialDirectory,
    refreshReferrals,
  } = useVault();

  useEffect(() => acquireScope('social'), [acquireScope]);

  const isStandaloneLeaderboard = standaloneView === 'leaderboard';
  const isStandaloneArena = standaloneView === 'arena';
  const isStandaloneSubView = isStandaloneLeaderboard || isStandaloneArena;
  const [activeSheet, setActiveSheet] = useState<FriendsSheet | null>(() =>
    isStandaloneLeaderboard ? 'leaderboard' : isStandaloneArena ? 'arena' : null
  );
  const [arenaSubMode, setArenaSubMode] = useState<'trivia' | 'polls'>('trivia');
  const [selectedFriend, setSelectedFriend] = useState<FriendProfile | null>(null);
  const effectiveSheet: FriendsSheet | null = isStandaloneLeaderboard
    ? 'leaderboard'
    : isStandaloneArena
    ? 'arena'
    : activeSheet;

  useEffect(() => {
    if (isStandaloneSubView) return;
    const applySheet = (sheet?: 'none' | 'leaderboard' | 'arena') => {
      if (!sheet || sheet === 'none') {
        setActiveSheet(null);
      } else if (sheet === 'leaderboard') {
        setActiveSheet('leaderboard');
      } else if (sheet === 'arena') {
        setArenaSubMode('trivia');
        setActiveSheet('arena');
      }
    };
    const pending = (window as unknown as Record<string, unknown>).__ryuxyPendingFriendsSheet as
      | 'none'
      | 'leaderboard'
      | 'arena'
      | undefined;
    if (pending) {
      delete (window as unknown as Record<string, unknown>).__ryuxyPendingFriendsSheet;
      applySheet(pending);
    }
    const onFriendsSheet = (ev: Event) => {
      const detail = (ev as CustomEvent<{sheet?: 'none' | 'leaderboard' | 'arena'}>).detail;
      delete (window as unknown as Record<string, unknown>).__ryuxyPendingFriendsSheet;
      applySheet(detail?.sheet);
    };
    window.addEventListener('ryuxy:friends-sheet', onFriendsSheet);
    return () => window.removeEventListener('ryuxy:friends-sheet', onFriendsSheet);
  }, [isStandaloneSubView]);

  useEffect(() => {
    void getOrPreloadVipInviteBlob();
  }, []);
  const [lbScope, setLbScope] = useState<LeaderboardScope>('global');
  const [lbCategory, setLbCategory] = useState<LeaderboardCategory>('all');

  // My Friends tab state
  const [friendSearch, setFriendSearch] = useState('');
  const [copiedFriendCode, setCopiedFriendCode] = useState(false);
  const [friendShakeSeq, setFriendShakeSeq] = useState(0);
  const [friendBusyUid, setFriendBusyUid] = useState<string | null>(null);
  const [friendMsg, setFriendMsg] = useState<{ok: boolean; text: string} | null>(null);

  // Referral Hub state
  const [referralCodeDraft, setReferralCodeDraft] = useState('');
  const [applyingReferral, setApplyingReferral] = useState(false);
  const [referralMsg, setReferralMsg] = useState<{ok: boolean; text: string} | null>(null);

  // Requests & Community Link Submission state
  const [reqSearch, setReqSearch] = useState('');
  const [reqMatches, setReqMatches] = useState<AnimeMedia[]>([]);
  const [selectedAnime, setSelectedAnime] = useState<AnimeMedia | null>(null);
  const [reqNote, setReqNote] = useState('Need Telegram 1080p Dual / Hindi Dub link');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqSuccess, setReqSuccess] = useState('');
  const [submitLinkOpen, setSubmitLinkOpen] = useState(false);

  useEffect(() => {
    if (!activeSheet || isStandaloneSubView) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !selectedFriend && !submitLinkOpen) {
        setActiveSheet(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeSheet, selectedFriend, submitLinkOpen]);

  // Polls creator state
  const [pollQuestion, setPollQuestion] = useState('What should we watch together this weekend?');
  const [pollSearch, setPollSearch] = useState('');
  const [pollSearchResults, setPollSearchResults] = useState<AnimeMedia[]>([]);
  const [pollOptions, setPollOptions] = useState<WatchPollOption[]>([]);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollError, setPollError] = useState('');
  const pollSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Shared watchlists state
  const [sharedTitle, setSharedTitle] = useState('');
  const [sharedDesc, setSharedDesc] = useState('');
  const [creatingShared, setCreatingShared] = useState(false);
  const [activeSharedSearchId, setActiveSharedSearchId] = useState<string | null>(null);
  const [sharedItemQuery, setSharedItemQuery] = useState('');
  const [sharedItemMatches, setSharedItemMatches] = useState<AnimeMedia[]>([]);
  const sharedTitleInputRef = useRef<HTMLInputElement | null>(null);

  const [confirmRemoveFriendUid, setConfirmRemoveFriendUid] = useState<string | null>(null);
  const [confirmDeleteSharedId, setConfirmDeleteSharedId] = useState<string | null>(null);
  const [confirmDeletePollId, setConfirmDeletePollId] = useState<string | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const reqSuccessTimerRef = useRef<number | null>(null);
  const copyCodeTimerRef = useRef<number | null>(null);
  const confirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (reqSuccessTimerRef.current !== null) window.clearTimeout(reqSuccessTimerRef.current);
      if (copyCodeTimerRef.current !== null) window.clearTimeout(copyCodeTimerRef.current);
      if (confirmTimerRef.current !== null) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const scheduleConfirmReset = (clearFn: () => void) => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
    }
    confirmTimerRef.current = window.setTimeout(() => {
      clearFn();
      confirmTimerRef.current = null;
    }, 3500);
  };

  useEffect(() => {
    const q = reqSearch.trim();
    if (q.length < 2) {
      setReqMatches([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 6, sort: 'POPULARITY_DESC'})
        .then((res) => {
          if (active) setReqMatches(res);
        })
        .catch(() => {
          if (active) setReqMatches([]);
        });
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [reqSearch]);

  useEffect(() => {
    const q = pollSearch.trim();
    if (q.length < 2) {
      setPollSearchResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 6, sort: 'POPULARITY_DESC'})
        .then((res) => {
          if (active) setPollSearchResults(res);
        })
        .catch(() => {
          if (active) setPollSearchResults([]);
        });
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [pollSearch]);

  useEffect(() => {
    const q = sharedItemQuery.trim();
    if (!activeSharedSearchId || q.length < 2) {
      setSharedItemMatches([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      Promise.all([
        searchAnime({search: q, perPage: 4, sort: 'POPULARITY_DESC'}),
        searchManga({search: q, perPage: 2, sort: 'POPULARITY_DESC'}),
      ])
        .then(([a, m]) => {
          if (active) setSharedItemMatches([...a, ...m].slice(0, 6));
        })
        .catch(() => {
          if (active) setSharedItemMatches([]);
        });
    }, 320);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [sharedItemQuery, activeSharedSearchId]);

  const myWatchlistMap = useMemo(() => {
    const map = new Map<number, {rating?: number | null; status: string; genres?: string[]}>();
    for (const item of watchlistArray) {
      map.set(item.anilistId, {
        rating: item.rating,
        status: item.status,
        genres: item.genres,
      });
    }
    return map;
  }, [watchlistArray]);

  const friendGroupEntriesByUid = useMemo(() => {
    const map = new Map<string, GroupWatchlistEntry[]>();
    for (const item of groupWatchlist) {
      const list = map.get(item.uid) ?? [];
      list.push(item);
      map.set(item.uid, list);
    }
    return map;
  }, [groupWatchlist]);

  const friendMatchScores = useMemo(() => {
    const scores = new Map<string, number | null>();
    for (const fp of friendProfiles) {
      if (user && fp.uid === user.uid) {
        scores.set(fp.uid, 100);
      } else {
        const entries = friendGroupEntriesByUid.get(fp.uid) ?? [];
        scores.set(fp.uid, computeTasteMatch(myWatchlistMap, entries));
      }
    }
    return scores;
  }, [friendProfiles, friendGroupEntriesByUid, myWatchlistMap, user]);

  const selectedFriendInsights = useMemo(() => {
    if (!selectedFriend) return {bothLoved: [], recommendedNinePlus: []};
    const entries = friendGroupEntriesByUid.get(selectedFriend.uid) ?? [];

    const bothLoved: GroupWatchlistEntry[] = [];
    const recommendedNinePlus: GroupWatchlistEntry[] = [];

    for (const fe of entries) {
      const mine = watchlist[fe.anilistId];
      if (mine) {
        const myHigh = (mine.rating ?? 0) >= 8 || mine.mustWatch || mine.status === 'completed';
        const friendHigh = (fe.rating ?? 0) >= 8 || fe.mustWatch || fe.status === 'completed';
        if (myHigh && friendHigh) {
          bothLoved.push(fe);
        }
      } else if ((fe.rating ?? 0) >= 9) {
        recommendedNinePlus.push(fe);
      }
    }

    bothLoved.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    recommendedNinePlus.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

    return {
      bothLoved: bothLoved.slice(0, 6),
      recommendedNinePlus: recommendedNinePlus.slice(0, 6),
    };
  }, [selectedFriend, friendGroupEntriesByUid, watchlist]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAnime) return;
    setSubmittingReq(true);
    setReqSuccess('');
    try {
      const ok = await submitAnimeRequest(selectedAnime, reqNote);
      if (ok) {
        setSelectedAnime(null);
        setReqSearch('');
        setReqMatches([]);
        setReqNote('Need Telegram 1080p Dual / Hindi Dub link');
        setReqSuccess('Request posted to your group queue.');
        if (reqSuccessTimerRef.current !== null) {
          window.clearTimeout(reqSuccessTimerRef.current);
        }
        reqSuccessTimerRef.current = window.setTimeout(() => {
          setReqSuccess('');
          reqSuccessTimerRef.current = null;
        }, 3000);
      }
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleAddPollOption = (anime: AnimeMedia) => {
    if (pollOptions.length >= 4) return;
    if (pollOptions.some((o) => o.anilistId === anime.id)) return;
    setPollOptions((prev) => [
      ...prev,
      {
        id: `opt_${anime.id}`,
        anilistId: anime.id,
        title: getPreferredTitle(anime.title),
        coverImage: anime.coverImage?.large || anime.coverImage?.extraLarge || undefined,
      },
    ]);
    setPollSearch('');
    setPollSearchResults([]);
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    setPollError('');
    if (pollOptions.length < 2) {
      setPollError('Add at least 2 anime options to start a group poll.');
      return;
    }
    setCreatingPoll(true);
    try {
      const ok = await createPoll(pollQuestion, pollOptions);
      if (ok) {
        setPollQuestion('What should we watch together this weekend?');
        setPollOptions([]);
      }
    } catch (err) {
      setPollError(err instanceof Error ? err.message : 'Unable to create poll.');
    } finally {
      setCreatingPoll(false);
    }
  };

  const handleCreateSharedList = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sharedTitle.trim();
    if (!clean) return;
    setCreatingShared(true);
    try {
      await createSharedWatchlist({title: clean, description: sharedDesc.trim()});
      setSharedTitle('');
      setSharedDesc('');
    } finally {
      setCreatingShared(false);
    }
  };

  const pendingReqCount = requests.filter((r) => r.status === 'Pending').length;

  const bannedUidSet = useMemo(
    () => new Set(staffSettings.bannedUids ?? []),
    [staffSettings.bannedUids]
  );

  const deletedUidSet = useMemo(() => new Set(deletedUids ?? []), [deletedUids]);

  const isActiveMemberProfile = (fp: FriendProfile): boolean => {
    if (!fp || !fp.uid) return false;
    if (bannedUidSet.has(fp.uid) || deletedUidSet.has(fp.uid)) return false;
    if (!fp.displayName || !fp.displayName.trim()) return false;
    if (fp.deleted === true || fp.isDeleted === true) return false;
    return true;
  };

  const AVATAR_CACHE_KEY = 'ryuxy_friend_avatar_cache_v1';
  const AVATAR_CACHE_TTL_MS = 15 * 60 * 1000;
  const [hydratedAvatars, setHydratedAvatars] = useState<Record<string, string>>(() => {
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(AVATAR_CACHE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, {url: string; ts: number}>;
      const now = Date.now();
      const out: Record<string, string> = {};
      for (const [uid, rec] of Object.entries(parsed || {})) {
        if (rec && typeof rec.url === 'string' && rec.url.trim() && now - (rec.ts || 0) < AVATAR_CACHE_TTL_MS) {
          out[uid] = rec.url;
        }
      }
      return out;
    } catch {
      return {};
    }
  });
  const attemptedAvatarHydrationRef = useRef<Set<string>>(new Set());

  const extractProfileAvatar = (raw: FriendProfile): string => {
    const ext = raw as FriendProfile & {avatarUrl?: string; pfp?: string};
    return (
      ext.photoURL ||
      ext.avatarUrl ||
      ext.avatar ||
      ext.pfp ||
      hydratedAvatars[raw.uid] ||
      ''
    ).trim();
  };

  useEffect(() => {
    if (!myFriendUids.length) return;
    const missing = myFriendUids.filter((uid) => {
      if (!uid || bannedUidSet.has(uid) || deletedUidSet.has(uid)) return false;
      if (attemptedAvatarHydrationRef.current.has(uid)) return false;
      if (hydratedAvatars[uid]) return false;
      const fp = friendProfiles.find((p) => p.uid === uid) as
        | (FriendProfile & {avatarUrl?: string; pfp?: string})
        | undefined;
      if (fp && (fp.photoURL || fp.avatarUrl || fp.avatar || fp.pfp)) return false;
      return true;
    });
    if (missing.length === 0) return;
    missing.forEach((uid) => attemptedAvatarHydrationRef.current.add(uid));

    let cancelled = false;
    void Promise.allSettled(
      missing.slice(0, 20).map(async (uid) => {
        const snap = await getDoc(doc(db, 'users', uid));
        if (!snap.exists()) return null;
        const data = snap.data() as {
          photoURL?: string;
          avatarUrl?: string;
          avatar?: string;
          pfp?: string;
        };
        const url = (data.photoURL || data.avatarUrl || data.avatar || data.pfp || '').trim();
        return url ? {uid, url} : null;
      })
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<string, string> = {};
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) {
          updates[r.value.uid] = r.value.url;
        }
      }
      if (Object.keys(updates).length === 0) return;
      setHydratedAvatars((prev) => {
        const next = {...prev, ...updates};
        try {
          const now = Date.now();
          const serialized: Record<string, {url: string; ts: number}> = {};
          for (const [k, v] of Object.entries(next)) {
            serialized[k] = {url: v, ts: now};
          }
          localStorage.setItem(AVATAR_CACHE_KEY, JSON.stringify(serialized));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [myFriendUids, friendProfiles, hydratedAvatars, bannedUidSet, deletedUidSet]);

  const withSafeAvatar = (fp: FriendProfile): FriendProfile => ({
    ...fp,
    photoURL:
      resolveSafeMemberAvatar(
        fp.uid,
        extractProfileAvatar(fp),
        user?.uid,
        activeAvatarUrl
      ) || undefined,
  });

  const activeIncomingRequests = useMemo(
    () =>
      incomingFriendRequests
        .filter((r) => !bannedUidSet.has(r.fromUid) && !deletedUidSet.has(r.fromUid))
        .map((r) => ({
          ...r,
          fromPhoto:
            resolveSafeMemberAvatar(r.fromUid, r.fromPhoto, user?.uid, activeAvatarUrl) ||
            undefined,
        })),
    [incomingFriendRequests, bannedUidSet, deletedUidSet, user?.uid, activeAvatarUrl]
  );

  const activeOutgoingRequests = useMemo(
    () =>
      outgoingFriendRequests
        .filter((r) => !bannedUidSet.has(r.toUid) && !deletedUidSet.has(r.toUid))
        .map((r) => ({
          ...r,
          toPhoto:
            resolveSafeMemberAvatar(r.toUid, r.toPhoto, user?.uid, activeAvatarUrl) || undefined,
        })),
    [outgoingFriendRequests, bannedUidSet, deletedUidSet, user?.uid, activeAvatarUrl]
  );

  const cachedFriendsByUidRef = useRef<Map<string, FriendProfile>>(new Map());

  useEffect(() => {
    cachedFriendsByUidRef.current.clear();
  }, [user?.uid]);

  const myFriendsList = useMemo(() => {
    const allowedUids = new Set(myFriendUids);
    for (const cachedUid of cachedFriendsByUidRef.current.keys()) {
      if (!allowedUids.has(cachedUid) || bannedUidSet.has(cachedUid) || deletedUidSet.has(cachedUid)) {
        cachedFriendsByUidRef.current.delete(cachedUid);
      }
    }
    const profileMap = new Map(
      friendProfiles.filter(isActiveMemberProfile).map((fp) => [fp.uid, withSafeAvatar(fp)])
    );
    const resolved: FriendProfile[] = [];
    for (const uid of myFriendUids) {
      if (bannedUidSet.has(uid) || deletedUidSet.has(uid)) {
        cachedFriendsByUidRef.current.delete(uid);
        continue;
      }
      const live = profileMap.get(uid);
      if (live) {
        cachedFriendsByUidRef.current.set(uid, live);
        resolved.push(live);
      } else {
        const cached = cachedFriendsByUidRef.current.get(uid);
        if (cached) {
          resolved.push(cached);
        }
      }
    }
    return resolved;
  }, [friendProfiles, myFriendUids, bannedUidSet, deletedUidSet, user?.uid, activeAvatarUrl, hydratedAvatars]);

  const friendSearchMatches = useMemo(() => {
    const q = friendSearch.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return [];
    return friendProfiles
      .filter((fp) => {
        if (!isActiveMemberProfile(fp)) return false;
        if (user && fp.uid === user.uid) return false;
        const code = (fp.friendCode || deriveFriendCode(fp.uid)).toLowerCase();
        const uname = (fp.username || '').toLowerCase();
        const dname = (fp.displayName || '').toLowerCase();
        return code.includes(q) || uname.includes(q) || dname.includes(q);
      })
      .map(withSafeAvatar)
      .slice(0, 12);
  }, [friendSearch, friendProfiles, user, bannedUidSet, deletedUidSet, activeAvatarUrl]);

  const leaderboardParticipants = useMemo<LeaderboardParticipantInput[]>(() => {
    const myArenaScores = user ? arenaScores.filter((s) => s.uid === user.uid) : [];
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
    const selfLevel = computeLifetimeLevel(selfEff.lifetimeXp).level;

    const mapped: LeaderboardParticipantInput[] = friendProfiles
      .filter(isActiveMemberProfile)
      .map((fp) => {
        if (user && fp.uid === user.uid) {
          return {
            ...fp,
            displayName: currentUserProfile.displayName || user.displayName || fp.displayName,
            username: currentUserProfile.username || fp.username,
            photoURL: activeAvatarUrl || undefined,
            role: getEffectiveUserRole(user.uid, userRole, {
              isOwner,
              isAdmin,
              sentinelUids,
              staffSettings,
            }),
            lifetimeXP: selfEff.lifetimeXp,
            dailyStreak: xpStats.dailyStreak,
            animeXp: liveSelf.animeXp,
            mangaXp: liveSelf.mangaXp,
            booksXp: liveSelf.booksXp,
            cinemaXp: liveSelf.cinemaXp,
            arenaXp: liveSelf.arenaXp,
            episodesCount: liveSelf.episodesCount,
            chaptersCount: liveSelf.chaptersCount,
            booksCount: liveSelf.booksCount,
            cinemaCount: liveSelf.cinemaCount,
            completedCount: myCompletedCount,
            arenaWins: liveSelf.arenaWins,
            episodesWatched: liveSelf.episodesCount,
            chaptersRead: liveSelf.chaptersCount,
            moviesWatched: liveSelf.cinemaCount,
            featuredTop5Categories: currentUserProfile.featuredTop5Categories,
            rankTitle: getLevelTitle(selfLevel).title,
            level: selfLevel,
          };
        }
        const safe = withSafeAvatar(fp);
        const fpRole = getEffectiveUserRole(fp.uid, fp.role, {
          sentinelUids,
          staffSettings,
        });
        const fpGroupItems = friendGroupEntriesByUid.get(fp.uid) ?? [];
        const fpGroupBreakdown =
          fpGroupItems.length > 0
            ? computeCategoryBreakdown(
                fpGroupItems.map((w) => ({
                  mediaType: (w.mediaType as WatchlistEntry['mediaType']) || 'ANIME',
                  format: (w.format as WatchlistEntry['format']) || 'TV',
                  status: (w.status as WatchlistEntry['status']) || 'watching',
                  episodesWatched: w.episodesWatched || 0,
                }))
              )
            : null;
        const fpGroupCompleted = fpGroupItems.filter((w) => w.status === 'completed').length;
        const mergedEpisodes = Math.max(fp.episodesWatched ?? 0, fpGroupBreakdown?.episodesCount ?? 0);
        const mergedChapters = Math.max(fp.chaptersRead ?? 0, fpGroupBreakdown?.chaptersCount ?? 0);
        const mergedMovies = Math.max(fp.moviesWatched ?? 0, fpGroupBreakdown?.cinemaCount ?? 0);
        const mergedCompleted = Math.max(fp.completedCount ?? 0, fpGroupCompleted);
        const mergedBooks = fpGroupBreakdown?.booksCount ?? 0;

        const fpEff = computeEffectiveXp({
          ...fp,
          episodesWatched: mergedEpisodes,
          chaptersRead: mergedChapters,
          moviesWatched: mergedMovies,
          booksCount: mergedBooks,
          completedCount: mergedCompleted,
          animeXp: fpGroupBreakdown?.animeXp,
          mangaXp: fpGroupBreakdown?.mangaXp,
          booksXp: fpGroupBreakdown?.booksXp,
          cinemaXp: fpGroupBreakdown?.cinemaXp,
        });
        const fpLevel = computeLifetimeLevel(fpEff.lifetimeXp).level;
        return {
          ...safe,
          role: fpRole,
          lifetimeXP: fpEff.lifetimeXp,
          episodesCount: mergedEpisodes,
          chaptersCount: mergedChapters,
          cinemaCount: mergedMovies,
          booksCount: mergedBooks,
          completedCount: mergedCompleted,
          episodesWatched: mergedEpisodes,
          chaptersRead: mergedChapters,
          moviesWatched: mergedMovies,
          animeXp: fpGroupBreakdown?.animeXp,
          mangaXp: fpGroupBreakdown?.mangaXp,
          booksXp: fpGroupBreakdown?.booksXp,
          cinemaXp: fpGroupBreakdown?.cinemaXp,
          watchlistItems: fpGroupItems,
          rankTitle: getLevelTitle(fpLevel).title,
          level: fpLevel,
        };
      });

    if (
      user &&
      !bannedUidSet.has(user.uid) &&
      !deletedUidSet.has(user.uid) &&
      !mapped.some((p) => p.uid === user.uid)
    ) {
      mapped.push({
        uid: user.uid,
        displayName: currentUserProfile.displayName || user.displayName || 'Ryuxy Member',
        username: currentUserProfile.username || undefined,
        photoURL: activeAvatarUrl || undefined,
        role: getEffectiveUserRole(user.uid, userRole, {
          isOwner,
          isAdmin,
          sentinelUids,
          staffSettings,
        }),
        lifetimeXP: selfEff.lifetimeXp,
        dailyStreak: xpStats.dailyStreak,
        animeXp: liveSelf.animeXp,
        mangaXp: liveSelf.mangaXp,
        booksXp: liveSelf.booksXp,
        cinemaXp: liveSelf.cinemaXp,
        arenaXp: liveSelf.arenaXp,
        episodesCount: liveSelf.episodesCount,
        chaptersCount: liveSelf.chaptersCount,
        booksCount: liveSelf.booksCount,
        cinemaCount: liveSelf.cinemaCount,
        completedCount: myCompletedCount,
        arenaWins: liveSelf.arenaWins,
        episodesWatched: liveSelf.episodesCount,
        chaptersRead: liveSelf.chaptersCount,
        moviesWatched: liveSelf.cinemaCount,
        rankTitle: getLevelTitle(selfLevel).title,
        level: selfLevel,
      });
    }

    return mapped;
  }, [
    friendProfiles,
    friendGroupEntriesByUid,
    user,
    userRole,
    sentinelUids,
    staffSettings,
    arenaScores,
    watchlistArray,
    bannedUidSet,
    deletedUidSet,
    currentUserProfile.displayName,
    currentUserProfile.username,
    currentUserProfile.featuredTop5Categories,
    activeAvatarUrl,
    xpStats.lifetimeXP,
    xpStats.dailyStreak,
  ]);

  const liveMemberByUid = useMemo(() => {
    const map = new Map<
      string,
      {
        role?: StaffRole;
        level: number;
        displayName: string;
        photoURL?: string;
      }
    >();
    for (const p of leaderboardParticipants) {
      const eff = computeEffectiveXp(p);
      const lvl = computeLifetimeLevel(eff.lifetimeXp).level;
      map.set(p.uid, {
        role: getEffectiveUserRole(p.uid, p.role, {
          sentinelUids,
          staffSettings,
        }),
        level: lvl,
        displayName: p.displayName,
        photoURL: p.photoURL || p.avatar,
      });
    }
    return map;
  }, [leaderboardParticipants, sentinelUids, staffSettings]);

  const rankedLeaderboard = useMemo(
    () =>
      sortAndRankLeaderboard(leaderboardParticipants, {
        scope: lbScope,
        myFriendUids,
        currentUid: user?.uid ?? '',
        category: lbCategory,
        limit: lbScope === 'global' ? 50 : 100,
        sentinelUids,
        staffSettings,
      }),
    [
      leaderboardParticipants,
      lbScope,
      myFriendUids,
      user?.uid,
      lbCategory,
      sentinelUids,
      staffSettings,
    ]
  );

  const globalTop5ByUid = useMemo(() => {
    const map = new Map<string, GlobalPrestigeBadge[]>();
    const participantMap = new Map(leaderboardParticipants.map((p) => [p.uid, p]));
    for (const entry of rankedLeaderboard.topList.slice(0, 25)) {
      const earned = computeGlobalTop5Badges(leaderboardParticipants, entry.uid);
      const preferred = participantMap.get(entry.uid)?.featuredTop5Categories;
      map.set(entry.uid, resolveDisplayedTop5Badges(earned, preferred, 2));
    }
    if (rankedLeaderboard.currentUserEntry && !map.has(rankedLeaderboard.currentUserEntry.uid)) {
      const selfUid = rankedLeaderboard.currentUserEntry.uid;
      const earned = computeGlobalTop5Badges(leaderboardParticipants, selfUid);
      const preferred = participantMap.get(selfUid)?.featuredTop5Categories;
      map.set(selfUid, resolveDisplayedTop5Badges(earned, preferred, 2));
    }
    return map;
  }, [leaderboardParticipants, rankedLeaderboard]);

  const formatEntryMetric = (entry: RankedLeaderboardEntry) => {
    if (lbCategory === 'anime') return `${entry.episodesCount.toLocaleString()} eps`;
    if (lbCategory === 'manga') return `${entry.chaptersCount.toLocaleString()} ch`;
    if (lbCategory === 'books') return `${entry.booksCount.toLocaleString()} books`;
    if (lbCategory === 'cinema') return `${entry.cinemaCount.toLocaleString()} watched`;
    if (lbCategory === 'arena') return `${entry.arenaWins.toLocaleString()} wins`;
    return `${entry.episodesCount + entry.chaptersCount} eps/ch`;
  };

  if (!user) {
    if (!authReady) {
      return (
        <div className="py-16 px-4 flex items-center justify-center max-w-md mx-auto my-4">
          <RyuxyLoader variant="section" caption="Restoring your session…" />
        </div>
      );
    }
    if (effectiveSheet === 'leaderboard' || effectiveSheet === 'arena') {
      const isLb = effectiveSheet === 'leaderboard';
      const sheetTitle = isLb ? 'Leaderboard' : 'Daily Trivia Arena';
      const SheetIcon = isLb ? Trophy : Swords;
      return (
        <div
          data-testid={`guest-${effectiveSheet}-gate`}
          className={
            isStandaloneSubView
              ? 'w-full max-w-full min-w-0 flex items-center justify-center py-12 px-4 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-8'
              : 'fixed inset-0 z-[92] bg-[var(--bg-base)] text-[var(--rx-text)] flex flex-col rx-drill-enter'
          }
        >
          {!isStandaloneSubView && (
            <div
              className="shrink-0 px-3.5 pb-3 border-b border-[var(--rx-border)] bg-[var(--bg-base)] flex items-center gap-3"
              style={{paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))'}}
            >
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                aria-label={`Back from ${sheetTitle}`}
                className="w-9 h-9 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text)] inline-flex items-center justify-center shrink-0 active:scale-[0.94] transition-transform cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <h1 className="font-display text-[17px] font-bold text-[var(--rx-text)] truncate">
                {sheetTitle}
              </h1>
            </div>
          )}
          <div className={isStandaloneSubView ? 'w-full flex items-center justify-center' : 'flex-1 flex items-center justify-center p-5'}>
            <div className="w-full max-w-sm rounded-3xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-6 text-center space-y-4 shadow-xl">
              <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/25 text-[var(--rx-accent-text)] flex items-center justify-center mx-auto">
                <SheetIcon className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-bold text-[var(--rx-text)]">
                  Sign In Required
                </h2>
                <p className="text-xs sm:text-sm text-[var(--rx-text-muted)] leading-relaxed">
                  {isLb
                    ? 'Sign in to compare your XP, episode milestones, and global rankings with the Ryuxy community.'
                    : 'Sign in to play the Daily Trivia Arena, keep your winning streak alive, and earn bonus XP.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  requestSignIn(
                    isLb
                      ? 'Sign in to view global and category leaderboards.'
                      : 'Sign in to enter the Daily Trivia Arena and earn XP.'
                  )
                }
                className="w-full rx-pill-cta min-h-[44px] px-6 rounded-full text-white font-semibold text-sm inline-flex items-center justify-center cursor-pointer active:scale-[0.98] transition-transform"
              >
                Sign In
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="py-16 px-4 text-center max-w-md mx-auto space-y-4 my-4">
        <div className="w-12 h-12 rounded-2xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
          <Users className="w-6 h-6" />
        </div>
        <h2 className="font-display text-xl font-bold text-[var(--rx-text)]">Join the Ryuxy Community</h2>
        <p className="text-sm text-[var(--rx-text-muted)] leading-relaxed">
          Sign in to react to friend updates, compare Taste Match %, collaborate on Shared Watchlists, vote on Polls, and climb Leaderboards.
        </p>
        <button
          onClick={() =>
            requestSignIn('Sign in to access the Community Hub, shared lists, leaderboards, and polls.')
          }
          className="rx-pill-cta min-h-[46px] px-6 rounded-xl text-white font-semibold text-sm inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleCopyFriendCode = async () => {
    const code = friendCode || (user ? deriveFriendCode(user.uid) : '');
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedFriendCode(true);
      if (copyCodeTimerRef.current !== null) {
        window.clearTimeout(copyCodeTimerRef.current);
      }
      copyCodeTimerRef.current = window.setTimeout(() => {
        setCopiedFriendCode(false);
        copyCodeTimerRef.current = null;
      }, 1800);
    } catch {
      // ignore
    }
  };

  const handleShareFriendCode = async () => {
    const code = friendCode || (user ? deriveFriendCode(user.uid) : '');
    if (!code) return;
    const text = `Add me on Ryuxy! Friend ID: ${code}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({title: 'Add me on Ryuxy', text, url: 'https://ryuxyapp.vercel.app/'});
      } else {
        await navigator.clipboard.writeText(text);
        setCopiedFriendCode(true);
        if (copyCodeTimerRef.current !== null) {
          window.clearTimeout(copyCodeTimerRef.current);
        }
        copyCodeTimerRef.current = window.setTimeout(() => {
          setCopiedFriendCode(false);
          copyCodeTimerRef.current = null;
        }, 1800);
      }
    } catch {
      // ignore cancelled share
    }
  };

  const handleShareReferralInvite = async () => {
    const code = friendCode || (user ? deriveFriendCode(user.uid) : '');
    if (!code) return;
    const shareUrl = 'https://ryuxyapp.vercel.app/';
    const shareText = `Join me on Ryuxy to track anime, manga & movies! Use my referral code ${code} to claim +250 XP welcome bonus: ${shareUrl}`;
    try {
      const inviteBlob = preloadedVipInviteBlob ?? (await getOrPreloadVipInviteBlob());
      if (inviteBlob) {
        const {shareOrDownloadCardBlob} = await import('../services/shareCard');
        const outcome = await shareOrDownloadCardBlob({
          blob: inviteBlob,
          fileName: `ryuxy-vip-invite-${code.toLowerCase()}.png`,
          title: 'Join me on Ryuxy (+250 XP Bonus)',
          text: shareText,
          url: shareUrl,
        });
        if (outcome === 'shared') return;
        await navigator.clipboard.writeText(shareText).catch(() => undefined);
        setReferralMsg({
          ok: true,
          text: 'VIP Invite card saved & referral message copied!',
        });
        return;
      }
      if (Capacitor.isNativePlatform()) {
        await Share.share({
          title: 'Join me on Ryuxy (+250 XP Bonus)',
          text: shareText,
          url: shareUrl,
          dialogTitle: 'Invite a Friend to Ryuxy',
        });
        return;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Join me on Ryuxy (+250 XP Bonus)',
          text: shareText,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // fall through to clipboard copy if share canceled or unsupported
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setReferralMsg({ok: true, text: 'Invite message & code copied to clipboard!'});
    } catch {
      setReferralMsg({ok: false, text: 'Copy failed — share your Friend ID manually above.'});
    }
  };

  const handleRedeemReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = referralCodeDraft.trim().toUpperCase();
    if (!clean) return;
    setApplyingReferral(true);
    setReferralMsg(null);
    try {
      const res = await redeemReferralCode(clean);
      setReferralCodeDraft('');
      setReferralMsg({
        ok: true,
        text: `Applied! +250 XP welcome bonus unlocked (${res.referrerName} earned +500 XP).`,
      });
    } catch (err) {
      setReferralMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to apply referral code.',
      });
    } finally {
      setApplyingReferral(false);
    }
  };

  const myFriendCode = friendCode || deriveFriendCode(user.uid);

  const squadActivityItems = useMemo(
    () =>
      buildSquadActivityItems({
        currentUid: user?.uid ?? null,
        friendProfiles,
        groupWatchlist,
        limit: 12,
      }),
    [user?.uid, friendProfiles, groupWatchlist]
  );

  const handlePullRefresh = useCallback(async () => {
    await Promise.allSettled([refreshSocialDirectory(true), refreshReferrals()]);
  }, [refreshSocialDirectory, refreshReferrals]);

  const {
    pullOffset,
    isPulling,
    isReady: isPullReady,
    isRefreshing: isPullRefreshing,
    handlers: pullHandlers,
  } = usePullToRefresh(handlePullRefresh);

  return (
    <div
      {...(isStandaloneSubView ? {} : pullHandlers)}
      className={
        isStandaloneSubView
          ? 'w-full max-w-full min-w-0 box-border'
          : 'w-full max-w-full min-w-0 box-border space-y-6 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-8'
      }
    >
      {!isStandaloneSubView && (isPulling || isPullRefreshing) && (
        <div
          role="status"
          aria-live="polite"
          className="flex justify-center overflow-hidden transition-[height,opacity] duration-150 -mb-2"
          style={{height: isPullRefreshing ? 40 : Math.min(48, Math.max(24, pullOffset))}}
        >
          <div className="inline-flex items-center gap-1.5 self-center rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] px-3 py-1 text-[11px] font-semibold text-[var(--rx-text-muted)] shadow-lg">
            <RefreshCw
              className={`w-3.5 h-3.5 text-[var(--rx-accent-bright)] ${
                isPullRefreshing ? 'animate-spin' : ''
              }`}
              style={
                !isPullRefreshing
                  ? {transform: `rotate(${Math.min(180, pullOffset * 2.6)}deg)`}
                  : undefined
              }
            />
            <span>
              {isPullRefreshing
                ? 'Refreshing…'
                : isPullReady
                ? 'Release to refresh'
                : 'Pull to refresh'}
            </span>
          </div>
        </div>
      )}
      {/* Unified Editorial Social Flow (Option 1) */}
      {!isStandaloneSubView && (() => {
        const totalPendingCount = activeIncomingRequests.length + activeOutgoingRequests.length;
        const selfEntry = rankedLeaderboard.currentUserEntry;
        const openPolls = polls.slice(0, 3);
        const openSharedLists = sharedWatchlists.slice(0, 4);
        const openRequests = requests.slice(0, 4);

        return (
          <div className="space-y-6 pb-4 w-full max-w-full min-w-0">
            {/* 1. Crisp Top Action Strip: + Add Friend · Leaderboard · #N · Social Privacy */}
            <div className="space-y-2 w-full max-w-full min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveSheet('invite')}
                  aria-label="Add friend, search members, invite code, and pending requests"
                  className="liquid-glass-pill is-active min-h-[42px] px-4 text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 shrink-0" />
                  <span>+ Add Friend</span>
                  {totalPendingCount > 0 && (
                    <span
                      aria-label={`${totalPendingCount} pending`}
                      className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--rx-accent)] text-white text-[10px] font-mono font-bold tabular-nums inline-flex items-center justify-center shrink-0"
                    >
                      {totalPendingCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSheet('leaderboard')}
                  aria-label="Open Leaderboard"
                  className="liquid-glass-pill flex-1 min-w-0 min-h-[42px] px-3.5 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="truncate">
                    Leaderboard · #{selfEntry?.rank ?? '—'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSheet('privacy')}
                  aria-label="Social privacy settings"
                  title="Social privacy"
                  className="liquid-glass-pill w-[42px] h-[42px] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 shrink-0" />
                </button>
              </div>

              {friendMsg && (
                <p
                  className={`text-xs flex items-center gap-1.5 px-1 ${
                    friendMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="min-w-0 break-words">{friendMsg.text}</span>
                </p>
              )}
            </div>

            {/* 2. Friends Activity — Clean Visual Horizontal Poster Rail */}
            {squadActivityItems.length > 0 && (
              <section aria-label="Friends Activity" className="w-full max-w-full min-w-0 space-y-2.5">
                <div className="flex items-center justify-between gap-3 px-0.5 min-w-0">
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400 truncate">
                    Friends Activity
                  </h2>
                  <span className="text-[10.5px] text-zinc-500 font-mono tabular-nums shrink-0">
                    {squadActivityItems.length} recent
                  </span>
                </div>
                <div className="rx-momentum-x rx-edge-fade-r w-full max-w-full min-w-0 flex gap-2.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
                  {squadActivityItems.map((act) => (
                    <article
                      key={act.id}
                      className="group relative w-[114px] sm:w-[126px] shrink-0 snap-start space-y-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectAnimeId(act.anilistId)}
                        aria-label={`${act.displayName}: ${act.title}`}
                        className="rx-keep-white relative block w-full aspect-[2/3] rounded-2xl overflow-hidden bg-white/[0.04] ring-1 ring-inset ring-white/[0.08] transition-transform duration-200 active:scale-[0.97] cursor-pointer text-left"
                      >
                        {act.coverImage ? (
                          <img
                            src={act.coverImage}
                            alt={act.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-white/[0.04]" />
                        )}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
                        <div className="absolute inset-x-2 bottom-2 space-y-0.5">
                          <div className="font-display text-[11px] font-semibold text-white line-clamp-2 leading-tight drop-shadow">
                            {act.title}
                          </div>
                          <div className="text-[9.5px] font-mono text-zinc-300/90 tabular-nums truncate">
                            {formatRelativeTime(act.updatedAtMs)}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openPublicProfile(act.uid);
                        }}
                        aria-label={`View ${act.displayName}'s profile`}
                        title={`${act.displayName} · ${act.actionLabel}`}
                        className="rx-keep-white absolute top-1.5 left-1.5 z-10 w-7 h-7 rounded-full overflow-hidden ring-2 ring-black/80 bg-[#121624] shadow-md cursor-pointer transition-transform active:scale-95"
                      >
                        {act.avatarUrl ? (
                          <img
                            src={act.avatarUrl}
                            alt={act.displayName}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="w-full h-full flex items-center justify-center text-[10px] font-bold text-white bg-white/[0.14]">
                            {getSafeDisplayInitial(act.displayName)}
                          </span>
                        )}
                      </button>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* 3. Connected Friends (YOUR CIRCLE) — Spacious Editorial List */}
            <section aria-label="Your Circle" className="space-y-2.5 w-full max-w-full min-w-0">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                  Your Circle
                </h2>
                <span className="text-[10.5px] font-mono text-zinc-500 tabular-nums">
                  {myFriendsList.length} connected
                </span>
              </div>

              {myFriendsList.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-7 text-center space-y-1.5">
                  <p className="text-[13.5px] text-zinc-200 font-medium">No friends connected yet</p>
                  <p className="text-xs text-zinc-500">
                    Tap <span className="text-zinc-300 font-medium">+ Add Friend</span> above to search members or share your code.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] divide-y divide-white/[0.06] overflow-hidden w-full max-w-full min-w-0">
                  {myFriendsList.map((fp) => {
                    const matchPct = friendMatchScores.get(fp.uid) ?? null;
                    const fpEff = computeEffectiveXp(fp);
                    const {level} = computeLifetimeLevel(fpEff.lifetimeXp);
                    const fpLevelMeta = getLevelTitle(level);
                    const resolvedFpRole = getEffectiveUserRole(fp.uid, fp.role, {
                      sentinelUids,
                      staffSettings,
                    });
                    return (
                      <div
                        key={fp.uid}
                        className="px-3.5 py-3.5 flex items-center justify-between gap-2.5 w-full max-w-full min-w-0 hover:bg-white/[0.02] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => openPublicProfile(fp.uid)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <AvatarEnergyWaveFrame
                            coatKey={resolveUserWaveCoatKey({
                              role: resolvedFpRole,
                              sentinelUids,
                              staffSettings,
                              lifetimeLevel: level,
                            })}
                            enabled={preferences?.navCoatEnabled !== false}
                            size="sm"
                            className="shrink-0"
                          >
                            {fp.photoURL ? (
                              <img
                                src={fp.photoURL}
                                alt={fp.displayName}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded-full object-cover bg-[var(--rx-bg)]"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-white/[0.08] text-white text-xs font-semibold flex items-center justify-center">
                                {getSafeDisplayInitial(fp.displayName)}
                              </div>
                            )}
                          </AvatarEnergyWaveFrame>

                          <div className="min-w-0 flex-1">
                            <div className="text-[13.5px] font-semibold text-white truncate">
                              {fp.displayName}
                            </div>
                            <div className="text-[11.5px] text-zinc-400 tabular-nums truncate mt-0.5">
                              {formatEditorialMemberSubtitle(resolvedFpRole, fpLevelMeta)}
                              {matchPct !== null ? ` · ${matchPct}% match` : ''}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="hidden sm:inline font-mono text-[11px] font-medium text-zinc-400 tabular-nums mr-1">
                            {formatCompactXp(fpEff.lifetimeXp)}
                          </span>
                          <button
                            type="button"
                            onClick={() => openPublicProfile(fp.uid)}
                            aria-label={`View ${fp.displayName}'s lists`}
                            className="h-7.5 px-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-[11px] font-medium text-zinc-200 hover:text-white inline-flex items-center shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                          >
                            Lists
                          </button>
                          <button
                            type="button"
                            disabled={friendBusyUid === fp.uid}
                            onClick={async () => {
                              if (confirmRemoveFriendUid !== fp.uid) {
                                setConfirmRemoveFriendUid(fp.uid);
                                scheduleConfirmReset(() =>
                                  setConfirmRemoveFriendUid((curr) =>
                                    curr === fp.uid ? null : curr
                                  )
                                );
                                return;
                              }
                              setConfirmRemoveFriendUid(null);
                              setFriendBusyUid(fp.uid);
                              setFriendMsg(null);
                              try {
                                await removeFriend(fp.uid);
                                setFriendMsg({
                                  ok: true,
                                  text: `Removed ${fp.displayName} from friends.`,
                                });
                              } catch (err) {
                                setFriendMsg({
                                  ok: false,
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to remove friend.',
                                });
                              } finally {
                                setFriendBusyUid(null);
                              }
                            }}
                            aria-label={
                              confirmRemoveFriendUid === fp.uid
                                ? `Confirm removing ${fp.displayName}`
                                : `Remove ${fp.displayName} from friends`
                            }
                            title={
                              confirmRemoveFriendUid === fp.uid
                                ? 'Tap again to confirm removal'
                                : 'Remove friend'
                            }
                            className={`h-7.5 rounded-full flex items-center justify-center shrink-0 text-[10.5px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                              confirmRemoveFriendUid === fp.uid
                                ? 'px-2 bg-rose-600 text-white'
                                : 'w-7 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300'
                            }`}
                          >
                            {confirmRemoveFriendUid === fp.uid ? (
                              <span>Remove?</span>
                            ) : (
                              <UserMinus className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 4. Open Arena & Squad Polls */}
            <section aria-label="Arena and Squad Polls" className="space-y-2.5 w-full max-w-full min-w-0">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                  Arena &amp; Squad Polls
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setArenaSubMode('polls');
                    setActiveSheet('arena');
                  }}
                  className="liquid-glass-pill min-h-[28px] px-3 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3 shrink-0" />
                  <span>New Poll</span>
                </button>
              </div>

              {/* Daily Trivia Arena Launch Row */}
              <button
                type="button"
                onClick={() => {
                  setArenaSubMode('trivia');
                  setActiveSheet('arena');
                }}
                className="w-full rounded-2xl border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-all active:scale-[0.985] cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/25 flex items-center justify-center shrink-0">
                    <Swords className="w-4.5 h-4.5 text-[var(--rx-accent-bright)]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold text-white truncate">
                      Daily Trivia Arena
                    </div>
                    <div className="text-[11.5px] text-zinc-400 truncate">
                      Play today&apos;s quiz and earn XP for the leaderboard
                    </div>
                  </div>
                </div>
                <span className="liquid-glass-pill is-active min-h-[30px] px-3 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0">
                  <span>Play</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </span>
              </button>

              {/* Live Open Squad Polls */}
              {openPolls.length > 0 ? (
                <div className="space-y-2.5">
                  {openPolls.map((poll) => {
                    const votes = pollVotes[poll.id] ?? [];
                    const totalVotes = votes.length;
                    const myVote = votes.find((v) => v.uid === user.uid);
                    return (
                      <div
                        key={`open-poll-${poll.id}`}
                        className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-display text-[13.5px] font-semibold text-white leading-snug">
                              {poll.question}
                            </h3>
                            <p className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                              by {poll.userName} · {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
                            </p>
                          </div>
                          <Vote className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                        </div>
                        <div className="space-y-1.5">
                          {poll.options.slice(0, 4).map((opt) => {
                            const count = votes.filter((v) => v.optionId === opt.id).length;
                            const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                            const isMine = myVote?.optionId === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => void votePoll(poll.id, opt.id)}
                                className={`relative w-full rounded-xl border overflow-hidden text-left transition-colors cursor-pointer ${
                                  isMine
                                    ? 'border-[var(--rx-accent)] bg-white/[0.04]'
                                    : 'border-white/[0.08] bg-white/[0.02] hover:border-white/[0.18]'
                                }`}
                              >
                                <div
                                  className="absolute inset-y-0 left-0 bg-[var(--rx-accent-soft)] transition-all duration-300 pointer-events-none"
                                  style={{width: `${pct}%`}}
                                />
                                <div className="relative z-10 px-3 py-2 flex items-center justify-between gap-2">
                                  <span className="text-[12px] font-medium text-white truncate flex items-center gap-1.5">
                                    <span className="truncate">{opt.title}</span>
                                    {isMine && (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                                    )}
                                  </span>
                                  <span className="font-mono text-[11px] font-semibold text-zinc-300 tabular-nums shrink-0">
                                    {pct}%
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {polls.length > 3 && (
                    <button
                      type="button"
                      onClick={() => {
                        setArenaSubMode('polls');
                        setActiveSheet('arena');
                      }}
                      className="w-full py-2 text-xs font-semibold text-zinc-300 hover:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>View all {polls.length} polls</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-4 flex items-center justify-between gap-3">
                  <p className="text-xs text-zinc-400">
                    No active squad polls yet. Start a vote for watch night.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setArenaSubMode('polls');
                      setActiveSheet('arena');
                    }}
                    className="text-xs font-semibold text-[var(--rx-accent-text)] hover:underline shrink-0 cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              )}
            </section>

            {/* 5. Open Shared Lists */}
            <section aria-label="Shared Lists" className="space-y-2.5 w-full max-w-full min-w-0">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                  Shared Lists
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveSheet('shared')}
                  className="liquid-glass-pill min-h-[28px] px-3 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3 shrink-0" />
                  <span>New</span>
                </button>
              </div>

              {openSharedLists.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-4 flex items-center justify-between gap-3">
                  <p className="text-xs text-zinc-400">
                    Build collaborative watchlists together with your circle.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveSheet('shared')}
                    className="text-xs font-semibold text-[var(--rx-accent-text)] hover:underline shrink-0 cursor-pointer"
                  >
                    Start one
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] divide-y divide-white/[0.06] overflow-hidden">
                  {openSharedLists.map((list) => (
                    <button
                      key={`open-shared-${list.id}`}
                      type="button"
                      onClick={() => setActiveSheet('shared')}
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.025] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/[0.08] flex items-center justify-center shrink-0">
                          <ListPlus className="w-4 h-4 text-zinc-300" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-white truncate">
                            {list.title}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate tabular-nums">
                            {list.userName} · {list.entries.length} titles
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
                    </button>
                  ))}
                  {sharedWatchlists.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setActiveSheet('shared')}
                      className="w-full py-2.5 text-xs font-semibold text-zinc-300 hover:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>View all {sharedWatchlists.length} lists</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* 6. Open Upload Requests */}
            <section aria-label="Upload Requests" className="space-y-2.5 w-full max-w-full min-w-0">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400 truncate">
                    Upload Requests
                  </h2>
                  {pendingReqCount > 0 && (
                    <span className="text-[10.5px] font-mono text-[var(--rx-accent-text)] tabular-nums shrink-0">
                      {pendingReqCount} pending
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSheet('requests')}
                  className="liquid-glass-pill min-h-[28px] px-3 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3 shrink-0" />
                  <span>Request</span>
                </button>
              </div>

              {openRequests.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-4 flex items-center justify-between gap-3">
                  <p className="text-xs text-zinc-400">
                    No upload requests yet. Request missing anime or episode drops.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveSheet('requests')}
                    className="text-xs font-semibold text-[var(--rx-accent-text)] hover:underline shrink-0 cursor-pointer"
                  >
                    Open
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] divide-y divide-white/[0.06] overflow-hidden">
                  {openRequests.map((req) => {
                    const isAdded = req.status === 'Added';
                    return (
                      <button
                        key={`open-req-${req.id}`}
                        type="button"
                        onClick={() => setActiveSheet('requests')}
                        className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.025] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-12 rounded-lg overflow-hidden bg-white/[0.06] shrink-0">
                            {req.coverImage ? (
                              <img
                                src={req.coverImage}
                                alt={req.animeTitle}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-white truncate">
                              {req.animeTitle}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                              {req.requestNote || `Requested by ${req.userName}`}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[10.5px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                            isAdded
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {isAdded ? 'Added' : 'Pending'}
                        </span>
                      </button>
                    );
                  })}
                  {requests.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setActiveSheet('requests')}
                      className="w-full py-2.5 text-xs font-semibold text-zinc-300 hover:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span>View all {requests.length} requests</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
        );
      })()}

      {/* Liquid-Glass Sheet: Add Friend, Search, Invite, Referrals & Pending Requests */}
      <SocialHubSheet
        open={activeSheet === 'invite'}
        title="Add Friend & Invite"
        subtitle="Find by RYX-XXXX or @handle, share your code for +500 XP & manage requests"
        onClose={() => setActiveSheet(null)}
      >
        <div className="space-y-4">
          {/* Find Friend Search Bar + Live Results inside modal */}
          <div className="space-y-2.5">
            <div
              key={`friend-search-${friendShakeSeq}`}
              className={`relative w-full ${friendShakeSeq > 0 ? 'rx-error-shake' : ''}`}
            >
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const q = friendSearch.trim();
                    if (!q || friendSearchMatches.length === 0) {
                      setFriendShakeSeq((n) => n + 1);
                    }
                  }
                }}
                placeholder="Find by RYX-XXXX, @handle, or name…"
                className="liquid-glass-input w-full h-[42px] rounded-full pl-10 pr-9 text-[13px] focus:outline-none"
              />
              {friendSearch.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFriendSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {friendSearch.trim().length > 0 && (
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.035] divide-y divide-white/[0.06] max-h-64 overflow-y-auto w-full max-w-full min-w-0">
                {friendSearchMatches.length === 0 ? (
                  <div className="p-4 text-xs text-zinc-400 text-center">
                    No matching Ryuxy members found for &ldquo;{friendSearch.trim()}&rdquo;.
                  </div>
                ) : (
                  friendSearchMatches.map((fp) => {
                    const isFriend = myFriendUids.includes(fp.uid);
                    const incoming = incomingFriendRequests.find((r) => r.fromUid === fp.uid);
                    const outgoing = outgoingFriendRequests.find((r) => r.toUid === fp.uid);
                    const matchPct = friendMatchScores.get(fp.uid) ?? null;
                    const busy = friendBusyUid === fp.uid;
                    const resolvedFpRole = getEffectiveUserRole(fp.uid, fp.role, {
                      sentinelUids,
                      staffSettings,
                    });
                    const fpLevel = computeLifetimeLevel(computeEffectiveXp(fp).lifetimeXp).level;
                    const fpLevelMeta = getLevelTitle(fpLevel);
                    return (
                      <div
                        key={fp.uid}
                        className="px-3.5 py-3 flex items-center justify-between gap-2.5 w-full max-w-full min-w-0"
                      >
                        <button
                          type="button"
                          onClick={() => openPublicProfile(fp.uid)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <AvatarEnergyWaveFrame
                            coatKey={resolveUserWaveCoatKey({
                              role: resolvedFpRole,
                              sentinelUids,
                              staffSettings,
                              lifetimeLevel: fpLevel,
                            })}
                            enabled={preferences?.navCoatEnabled !== false}
                            size="sm"
                            className="shrink-0"
                          >
                            {fp.photoURL ? (
                              <img
                                src={fp.photoURL}
                                alt={fp.displayName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover bg-[var(--rx-bg)]"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-white/[0.08] text-white text-xs font-bold flex items-center justify-center">
                                {getSafeDisplayInitial(fp.displayName)}
                              </div>
                            )}
                          </AvatarEnergyWaveFrame>
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-white truncate">
                              {fp.displayName}
                              {fp.username && (
                                <span className="ml-1.5 text-[11px] font-mono font-normal text-zinc-500">
                                  @{fp.username}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5 tabular-nums">
                              {formatEditorialMemberSubtitle(resolvedFpRole, fpLevelMeta)}
                              {matchPct !== null ? ` · ${matchPct}% match` : ''}
                            </div>
                          </div>
                        </button>

                        {isFriend ? (
                          <span className="min-h-[32px] px-3 rounded-full bg-white/[0.06] text-emerald-400 text-xs font-medium inline-flex items-center gap-1 shrink-0">
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Friends</span>
                          </span>
                        ) : incoming ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setFriendBusyUid(fp.uid);
                              try {
                                await acceptFriendRequest(incoming);
                                setFriendMsg({ok: true, text: `Accepted ${fp.displayName}!`});
                              } catch (err) {
                                setFriendMsg({
                                  ok: false,
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Unable to accept request.',
                                });
                              } finally {
                                setFriendBusyUid(null);
                              }
                            }}
                            className="liquid-glass-pill is-active min-h-[32px] px-3 text-xs font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-50 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                        ) : outgoing ? (
                          <span className="min-h-[32px] px-3 rounded-full bg-white/[0.06] text-xs font-medium text-zinc-300 inline-flex items-center gap-1 shrink-0">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Requested</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setFriendBusyUid(fp.uid);
                              try {
                                await sendFriendRequest(fp);
                                setFriendMsg({
                                  ok: true,
                                  text: `Friend request sent to ${fp.displayName}.`,
                                });
                              } catch (err) {
                                setFriendMsg({
                                  ok: false,
                                  text:
                                    err instanceof Error ? err.message : 'Unable to send request.',
                                });
                              } finally {
                                setFriendBusyUid(null);
                              }
                            }}
                            className="liquid-glass-pill is-active min-h-[32px] px-3 text-xs font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-50 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Friend Code Liquid Copy Card + Share */}
          <div className="rounded-2xl border border-white/[0.09] bg-white/[0.035] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-[10.5px] uppercase tracking-[0.14em] font-semibold text-zinc-500">
                  Your Friend &amp; Referral Code
                </div>
                <div className="font-mono text-xl font-bold tracking-wider text-white">
                  {myFriendCode}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.1] text-[10.5px] font-semibold text-zinc-200 inline-flex items-center gap-1 shrink-0">
                <Gift className="w-3 h-3 text-[var(--rx-accent-bright)]" />
                <span>+500 XP</span>
              </span>
            </div>

            <p className="text-[12px] text-zinc-400 leading-relaxed">
              Friends claim +250 XP when joining with your code, and you earn +500 XP per invite.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => void handleCopyFriendCode()}
                className={`flex-1 min-h-[38px] px-3.5 rounded-full border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  copiedFriendCode
                    ? 'rx-liquid-copy-sheen bg-emerald-500/12 border-emerald-400/35 text-emerald-300'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.1] text-white'
                }`}
              >
                {copiedFriendCode ? (
                  <span className="rx-icon-pop inline-flex items-center gap-1.5 text-emerald-300">
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied</span>
                  </span>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleShareReferralInvite()}
                className="flex-1 min-h-[38px] px-3.5 rounded-full bg-white/[0.14] hover:bg-white/[0.2] border border-white/[0.2] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share · +500 XP</span>
              </button>
            </div>
          </div>

          {/* Referral Stats */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5">
              <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-zinc-300" />
                <span>Friends Invited</span>
              </div>
              <div className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">
                {referralCount}
              </div>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5">
              <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                <span>Referral XP</span>
              </div>
              <div className="font-mono text-lg font-bold text-emerald-300 tabular-nums mt-0.5">
                +{referralXpEarned.toLocaleString()} XP
              </div>
            </div>
          </div>

          {referrals.length > 0 && (
            <div className="rounded-2xl bg-white/[0.025] border border-white/[0.07] p-3.5 space-y-2">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                Recent Invited Friends
              </div>
              <div className="divide-y divide-white/[0.05]">
                {referrals.slice(0, 5).map((rec) => (
                  <div
                    key={rec.inviteeUid}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-zinc-200 font-medium truncate">
                      {rec.inviteeName || 'Ryuxy Member'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-zinc-500">
                        {formatShortReferralTime(rec.createdAt)}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-emerald-400">
                        +{rec.referrerBonusXp || 500} XP
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Redeem Referral Code */}
          {redeemedReferralCode ? (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/20 px-3.5 py-2.5 flex items-center gap-2 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Referral code <strong className="font-mono">{redeemedReferralCode}</strong> applied
                (+250 XP welcome bonus unlocked).
              </span>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleRedeemReferral(e)}
              className="rounded-2xl bg-white/[0.025] border border-white/[0.07] p-3.5 space-y-2.5"
            >
              <label
                htmlFor="friends-referral-code-input"
                className="text-xs font-semibold text-white block"
              >
                Have a Referral Code?
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="friends-referral-code-input"
                  type="text"
                  value={referralCodeDraft}
                  onChange={(e) => setReferralCodeDraft(e.target.value.toUpperCase())}
                  placeholder="Enter friend code (e.g., RYX-4A92)"
                  maxLength={16}
                  className="flex-1 min-h-[38px] rounded-full bg-black/45 border border-white/[0.08] px-4 text-xs font-mono text-white uppercase tracking-wider placeholder:text-zinc-500 focus:outline-none focus:border-white/[0.22]"
                />
                <button
                  type="submit"
                  disabled={applyingReferral || !referralCodeDraft.trim()}
                  className="min-h-[38px] px-4 rounded-full bg-white/[0.14] hover:bg-white/[0.2] border border-white/[0.18] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 transition-colors cursor-pointer"
                >
                  {applyingReferral ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Gift className="w-3.5 h-3.5" />
                  )}
                  <span>{applyingReferral ? 'Applying…' : 'Claim +250 XP'}</span>
                </button>
              </div>
            </form>
          )}

          {referralMsg && (
            <p
              className={`text-xs flex items-center gap-1.5 px-1 ${
                referralMsg.ok ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {referralMsg.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{referralMsg.text}</span>
            </p>
          )}

          {/* Pending Requests (Incoming + Sent) */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                Pending ({activeIncomingRequests.length + activeOutgoingRequests.length})
              </h3>
            </div>

            {activeIncomingRequests.length === 0 && activeOutgoingRequests.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-5 text-center text-xs text-zinc-500">
                No pending friend requests right now.
              </div>
            ) : (
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] divide-y divide-white/[0.06] overflow-hidden">
                {activeIncomingRequests.length > 0 && (
                  <div className="p-3.5 space-y-2.5">
                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--rx-accent-text)]">
                      Incoming ({activeIncomingRequests.length})
                    </div>
                    <div className="divide-y divide-white/[0.05]">
                      {activeIncomingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 w-full max-w-full min-w-0"
                        >
                          <button
                            type="button"
                            onClick={() => openPublicProfile(req.fromUid)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            {req.fromPhoto ? (
                              <img
                                src={req.fromPhoto}
                                alt={req.fromName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover shrink-0 bg-white/[0.06]"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-white/[0.08] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                                {getSafeDisplayInitial(req.fromName)}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-medium text-white truncate">
                                {req.fromName}
                              </div>
                              <div className="text-[11px] text-zinc-500 truncate">
                                {req.fromUsername ? `@${req.fromUsername} · ` : ''}Sent request
                              </div>
                            </div>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={friendBusyUid === req.id}
                              onClick={async () => {
                                setFriendBusyUid(req.id);
                                setFriendMsg(null);
                                try {
                                  await acceptFriendRequest(req);
                                  setFriendMsg({ok: true, text: `Connected with ${req.fromName}!`});
                                } catch (err) {
                                  setFriendMsg({
                                    ok: false,
                                    text:
                                      err instanceof Error
                                        ? err.message
                                        : 'Unable to accept request.',
                                  });
                                } finally {
                                  setFriendBusyUid(null);
                                }
                              }}
                              className="min-h-[32px] px-3 rounded-full bg-white/[0.14] hover:bg-white/[0.2] border border-white/[0.18] text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={friendBusyUid === req.id}
                              onClick={async () => {
                                setFriendBusyUid(req.id);
                                setFriendMsg(null);
                                try {
                                  await declineFriendRequest(req.id);
                                } catch (err) {
                                  setFriendMsg({
                                    ok: false,
                                    text:
                                      err instanceof Error
                                        ? err.message
                                        : 'Unable to decline request.',
                                  });
                                } finally {
                                  setFriendBusyUid(null);
                                }
                              }}
                              className="min-h-[32px] px-2.5 rounded-full bg-white/[0.05] hover:bg-rose-500/20 text-xs font-medium text-zinc-300 hover:text-rose-200 disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeOutgoingRequests.length > 0 && (
                  <div className="p-3.5 space-y-2.5">
                    <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-zinc-400 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Sent ({activeOutgoingRequests.length})</span>
                    </div>
                    <div className="divide-y divide-white/[0.05]">
                      {activeOutgoingRequests.map((req) => (
                        <div
                          key={req.id}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 w-full max-w-full min-w-0"
                        >
                          <button
                            type="button"
                            onClick={() => openPublicProfile(req.toUid)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            {req.toPhoto ? (
                              <img
                                src={req.toPhoto}
                                alt={req.toName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover shrink-0 bg-white/[0.06]"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-white/[0.08] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                                {getSafeDisplayInitial(req.toName)}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-medium text-white truncate">
                                {req.toName}
                              </div>
                              <div className="text-[11px] text-zinc-500">Request pending</div>
                            </div>
                          </button>
                          <button
                            type="button"
                            disabled={friendBusyUid === req.id}
                            onClick={async () => {
                              setFriendBusyUid(req.id);
                              setFriendMsg(null);
                              try {
                                await cancelFriendRequest(req.id);
                                setFriendMsg({ok: true, text: 'Friend request canceled.'});
                              } catch (err) {
                                setFriendMsg({
                                  ok: false,
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Could not cancel friend request right now.',
                                });
                              } finally {
                                setFriendBusyUid(null);
                              }
                            }}
                            className="min-h-[30px] px-2.5 rounded-full bg-white/[0.06] hover:bg-rose-500/20 text-[11px] font-medium text-zinc-300 hover:text-rose-200 shrink-0 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            {friendBusyUid === req.id ? 'Canceling…' : 'Cancel'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </SocialHubSheet>

      {/* Obsidian Liquid-Glass Sheet: Arena (Trivia Mode) */}
      <SocialHubSheet
        open={effectiveSheet === 'arena' && arenaSubMode === 'trivia'}
        inline={isStandaloneArena}
        title="Arena & Taste Battles"
        subtitle="Daily trivia duels & squad watch-together polls"
        onClose={() => setActiveSheet(null)}
      >
        <div className="liquid-glass-surface relative inline-grid grid-cols-2 items-center p-1 rounded-full">
          <div
            aria-hidden="true"
            className="liquid-glass-active-lens absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/2)]"
            style={{transform: 'translate3d(0%, 0, 0)'}}
          />
          <button
            type="button"
            onClick={() => setArenaSubMode('trivia')}
            className="rx-press-spring relative z-10 min-h-[34px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap text-white cursor-pointer"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Trivia Arena</span>
          </button>
          <button
            type="button"
            onClick={() => setArenaSubMode('polls')}
            className="rx-press-spring relative z-10 min-h-[34px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap text-zinc-400 hover:text-zinc-200 cursor-pointer"
          >
            <Vote className="w-3.5 h-3.5" />
            <span>Squad Polls{polls.length > 0 ? ` (${polls.length})` : ''}</span>
          </button>
        </div>
        <Suspense fallback={<RyuxyLoader variant="section" caption="Entering Trivia Arena…" />}>
          <TriviaArenaPanel />
        </Suspense>
      </SocialHubSheet>

      {/* Obsidian Liquid-Glass Sheet: Full Multi-Scope Leaderboard */}
      <SocialHubSheet
        open={effectiveSheet === 'leaderboard'}
        inline={isStandaloneLeaderboard}
        title="Leaderboard"
        subtitle="Tap any member to inspect their Sequence, badges & favorites"
        onClose={() => setActiveSheet(null)}
      >
        <div className="w-full max-w-full min-w-0 space-y-4">
          <div className="pb-4 border-b border-white/[0.06] space-y-3">
            <div className="space-y-3">
              <div>
                <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
                  {lbScope === 'global' ? (
                    <Globe className="w-4 h-4 text-sky-300 shrink-0" />
                  ) : (
                    <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                  )}
                  <span className="truncate">
                    {lbScope === 'global'
                      ? 'Global Vault Leaderboard (Top 50)'
                      : 'Squad Leaderboard & Taste Match'}
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  Tap any member to inspect their Sequence, Global badge &amp; favorites
                </p>
              </div>

              {/* Single-layer Segmented Scope Bar */}
              <div className="grid grid-cols-2 items-center p-1 rounded-xl bg-white/[0.04] gap-1">
                <button
                  type="button"
                  onClick={() => setLbScope('friends')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold leading-tight flex items-center justify-center text-center transition-all ${
                    lbScope === 'friends'
                      ? 'rx-pill-cta text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Friends Squad
                </button>
                <button
                  type="button"
                  onClick={() => setLbScope('global')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold leading-tight flex items-center justify-center text-center transition-all ${
                    lbScope === 'global'
                      ? 'rx-pill-cta text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Global Vault
                </button>
              </div>
            </div>

            {/* Category Filter Pills (Horizontally scrollable with right-edge clearance) */}
            <div className="w-full max-w-full min-w-0 box-border flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-5">
              {(
                [
                  {key: 'all', label: 'All'},
                  {key: 'anime', label: 'Anime'},
                  {key: 'manga', label: 'Manga'},
                  {key: 'cinema', label: 'Cinema'},
                  {key: 'arena', label: 'Arena'},
                ] as {key: LeaderboardCategory; label: string}[]
              ).map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setLbCategory(cat.key)}
                  className={`min-h-[30px] px-3 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    lbCategory === cat.key
                      ? 'rx-pill-cta text-white shadow-sm'
                      : 'bg-white/[0.05] text-slate-300 hover:text-white hover:bg-white/[0.09]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {rankedLeaderboard.topList.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-400">
              Watch episodes, read chapters, or play Daily Trivia Arena to rank here.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Elevated Top-3 Olympic Podium Stage (#2 Left, #1 Elevated Center, #3 Right) */}
              {(() => {
                const podiumTop3 = rankedLeaderboard.topList.slice(0, 3);
                const first = podiumTop3[0];
                const second = podiumTop3[1];
                const third = podiumTop3[2];
                const podiumOrdered: {entry: RankedLeaderboardEntry; spot: 1 | 2 | 3}[] = [];
                if (second) podiumOrdered.push({entry: second, spot: 2});
                if (first) podiumOrdered.push({entry: first, spot: 1});
                if (third) podiumOrdered.push({entry: third, spot: 3});

                const gridColsClass =
                  podiumTop3.length >= 3
                    ? 'grid-cols-3 gap-2 sm:gap-3.5 items-end'
                    : podiumTop3.length === 2
                    ? 'grid-cols-2 gap-2.5 max-w-md mx-auto items-end'
                    : 'grid-cols-1 max-w-[240px] mx-auto items-end';

                return (
                  <div className={`grid ${gridColsClass} pt-1`}>
                    {podiumOrdered.map(({entry, spot}) => {
                      const levelMeta = getLevelTitle(entry.level);
                      const resolvedRole = getEffectiveUserRole(entry.uid, entry.role, {
                        sentinelUids,
                        staffSettings,
                      });
                      const isMonarch = resolvedRole === 'monarch';
                      const isSentinel = resolvedRole === 'sentinel';
                      const globalBadges = globalTop5ByUid.get(entry.uid) ?? [];
                      const isFirst = spot === 1;
                      const isSecond = spot === 2;
                      const isCurrentUser = entry.uid === user.uid;

                      const podiumCardClass = isFirst
                        ? 'rx-keep-white force-dark-surface relative rounded-2xl border border-[#FBBF24]/85 bg-gradient-to-b from-[#2f180b]/96 via-[#1c0c15]/98 to-[#070a12] px-2.5 py-3.5 sm:px-4 sm:py-4 flex flex-col items-center text-center shadow-[0_14px_34px_rgba(251,191,36,0.24),0_0_24px_rgba(225,29,72,0.16)] hover:brightness-110 transition overflow-hidden min-h-[200px] sm:min-h-[220px]'
                        : isSecond
                        ? 'rx-keep-white force-dark-surface relative rounded-2xl border border-cyan-300/60 bg-gradient-to-b from-[#0d2233]/96 via-[#0e1627]/98 to-[#070a12] px-2 py-3 sm:px-3.5 sm:py-3.5 flex flex-col items-center text-center shadow-[0_10px_26px_rgba(56,189,248,0.18)] hover:brightness-110 transition overflow-hidden min-h-[178px] sm:min-h-[196px]'
                        : 'rx-keep-white force-dark-surface relative rounded-2xl border border-amber-500/60 bg-gradient-to-b from-[#2b150b]/96 via-[#171014]/98 to-[#070a12] px-2 py-3 sm:px-3.5 sm:py-3.5 flex flex-col items-center text-center shadow-[0_10px_26px_rgba(217,119,6,0.18)] hover:brightness-110 transition overflow-hidden min-h-[168px] sm:min-h-[184px]';

                      const rankBadgeClass = isFirst
                        ? 'bg-gradient-to-r from-amber-300/25 via-amber-500/25 to-rose-500/25 border-amber-300/75 text-[#FEF08A]'
                        : isSecond
                        ? 'bg-cyan-300/15 border-cyan-300/60 text-cyan-100'
                        : 'bg-amber-600/20 border-amber-500/55 text-amber-200';

                      const xpColorClass = isFirst
                        ? 'text-[#FDE047]'
                        : isSecond
                        ? 'text-cyan-100'
                        : 'text-amber-300';

                      return (
                        <button
                          type="button"
                          key={entry.uid}
                          onClick={() => openPublicProfile(entry.uid)}
                          className={podiumCardClass}
                        >
                          <div
                            aria-hidden="true"
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              background: isFirst
                                ? 'radial-gradient(circle at 50% 6%, rgba(251,191,36,0.28) 0%, rgba(225,29,72,0.14) 38%, transparent 72%)'
                                : isSecond
                                ? 'radial-gradient(circle at 50% 6%, rgba(103,232,249,0.22) 0%, rgba(226,232,240,0.08) 40%, transparent 70%)'
                                : 'radial-gradient(circle at 50% 6%, rgba(245,158,11,0.22) 0%, transparent 66%)',
                            }}
                          />
                          {isCurrentUser && (
                            <span className="absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded-md bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/50 text-[9px] font-bold uppercase tracking-wider text-[var(--rx-accent-bright)]">
                              You
                            </span>
                          )}
                          <div className="relative z-10 flex flex-col items-center gap-1.5 w-full min-w-0">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[10px] sm:text-[11px] font-extrabold tabular-nums ${rankBadgeClass}`}
                            >
                              {isFirst && <Crown className="w-3 h-3 text-[#FBBF24] shrink-0" />}
                              <span>#{entry.rank}</span>
                            </span>

                            <AvatarEnergyWaveFrame
                              coatKey={resolveUserWaveCoatKey({
                                lifetimeLevel: entry.level,
                              })}
                              enabled={preferences?.navCoatEnabled !== false}
                              size="lg"
                              className="shrink-0 my-0.5"
                            >
                              {entry.avatar ? (
                                <img
                                  src={entry.avatar}
                                  alt={entry.displayName}
                                  referrerPolicy="no-referrer"
                                  className={`${
                                    isFirst ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-10 h-10 sm:w-12 sm:h-12'
                                  } rounded-full object-cover border border-white/25 bg-[var(--rx-bg)]`}
                                />
                              ) : (
                                <div
                                  className={`${
                                    isFirst
                                      ? 'w-12 h-12 sm:w-14 sm:h-14 text-base'
                                      : 'w-10 h-10 sm:w-12 sm:h-12 text-sm'
                                  } rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] font-bold flex items-center justify-center`}
                                >
                                  {getSafeDisplayInitial(entry.displayName)}
                                </div>
                              )}
                            </AvatarEnergyWaveFrame>

                            {/* User title paired with Sovereign Crest when applicable */}
                            <div className="w-full min-w-0 flex items-center justify-center gap-1 px-0.5">
                              {(isMonarch || isSentinel) && (
                                <SovereignCrest
                                  role={isMonarch ? 'monarch' : 'sentinel'}
                                  sizeVariant="micro"
                                  animated={false}
                                  className={isFirst ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-4 h-4'}
                                />
                              )}
                              <span className="text-[11.5px] sm:text-sm font-bold text-white leading-tight truncate">
                                {entry.displayName}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-center gap-1 max-w-full">
                              {isMonarch || isSentinel ? (
                                <RoleBadge role={resolvedRole} />
                              ) : (
                                <LevelTitlePill
                                  level={entry.level}
                                  title={levelMeta.title}
                                  color={levelMeta.color}
                                  size="xs"
                                />
                              )}
                              {globalBadges.slice(0, 1).map((gb) => (
                                <Top5GlobalBadgePill
                                  key={`${entry.uid}-${gb.category}-${gb.rank}`}
                                  rank={gb.rank}
                                  label={gb.label}
                                  size="xs"
                                />
                              ))}
                            </div>

                            <div className="pt-0.5 tabular-nums space-y-0.5">
                              <div className={`font-mono text-[11px] sm:text-sm font-extrabold ${xpColorClass}`}>
                                {entry.score.toLocaleString()} XP
                              </div>
                              <div className="text-[10px] text-slate-300/80 leading-tight truncate">
                                {formatEntryMetric(entry)}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Clean Hairline-Divided #4+ Ranked Rows */}
              {rankedLeaderboard.topList.length > 3 && (
                <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                  {rankedLeaderboard.topList.slice(3).map((entry) => {
                    const matchPct =
                      entry.uid !== user.uid ? (friendMatchScores.get(entry.uid) ?? null) : null;
                    const levelMeta = getLevelTitle(entry.level);
                    const resolvedRole = getEffectiveUserRole(entry.uid, entry.role, {
                      sentinelUids,
                      staffSettings,
                    });
                    const isMonarch = resolvedRole === 'monarch';
                    const isSentinel = resolvedRole === 'sentinel';
                    const isCurrentUser = entry.uid === user.uid;

                    return (
                      <button
                        type="button"
                        key={entry.uid}
                        onClick={() => openPublicProfile(entry.uid)}
                        className={`w-full max-w-full min-w-0 py-3 text-left flex flex-col gap-1 transition-colors ${
                          isCurrentUser
                            ? 'bg-amber-500/[0.07] hover:bg-amber-500/[0.11] px-2.5 sm:px-3'
                            : 'hover:bg-white/[0.03] px-1 sm:px-2'
                        }`}
                      >
                        {/* Line 1: #Rank + 36px Avatar + Name + single primary badge + right-aligned bold XP */}
                        <div className="flex items-center justify-between gap-2 min-w-0 w-full">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span className="font-mono text-xs font-bold text-slate-400 tabular-nums w-7 text-left shrink-0">
                              #{entry.rank}
                            </span>

                            <AvatarEnergyWaveFrame
                              coatKey={resolveUserWaveCoatKey({
                                lifetimeLevel: entry.level,
                              })}
                              enabled={preferences?.navCoatEnabled !== false}
                              size="sm"
                              className="shrink-0"
                            >
                              {entry.avatar ? (
                                <img
                                  src={entry.avatar}
                                  alt={entry.displayName}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-9 rounded-full object-cover border border-white/15 bg-[var(--rx-bg)]"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center">
                                  {getSafeDisplayInitial(entry.displayName)}
                                </div>
                              )}
                            </AvatarEnergyWaveFrame>

                            <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                              <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[130px] sm:max-w-[200px]">
                                {entry.displayName}
                              </span>
                              {isCurrentUser && (
                                <span className="px-1.5 py-0.5 rounded-md bg-amber-400/15 text-[9.5px] font-bold uppercase tracking-wider text-amber-200 shrink-0">
                                  You
                                </span>
                              )}
                              {isMonarch || isSentinel ? (
                                <RoleBadge role={resolvedRole} />
                              ) : (
                                <LevelTitlePill
                                  level={entry.level}
                                  title={levelMeta.title}
                                  color={levelMeta.color}
                                  size="xs"
                                />
                              )}
                            </div>
                          </div>

                          <span className="font-mono text-xs sm:text-sm font-extrabold text-white tabular-nums shrink-0">
                            {entry.score.toLocaleString()} XP
                          </span>
                        </div>

                        {/* Line 2: Compact inline metadata consistent across all #4+ rows */}
                        <div className="flex items-center justify-between gap-2 pl-[38px] text-[11px] text-slate-400 tabular-nums">
                          <div className="flex items-center gap-1.5 min-w-0 truncate">
                            <span>{formatEntryMetric(entry)}</span>
                            {!isCurrentUser && matchPct !== null && (
                              <>
                                <span aria-hidden="true">•</span>
                                <span className="text-[var(--rx-accent-text)] font-medium">
                                  Match {matchPct}%
                                </span>
                              </>
                            )}
                            {entry.dailyStreak > 0 && (
                              <>
                                <span aria-hidden="true">•</span>
                                <span className="inline-flex items-center gap-0.5 text-orange-300 font-semibold">
                                  <Flame className="w-3 h-3 text-orange-400 shrink-0" />
                                  <span>{entry.dailyStreak}d</span>
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Sticky Your Position Summary Bar inside Leaderboard sheet */}
              {rankedLeaderboard.currentUserEntry && (
                <div className="rx-keep-white sticky bottom-1 z-20 rounded-2xl bg-[#0c111e]/95 backdrop-blur-md border border-white/[0.14] shadow-[0_12px_28px_rgba(0,0,0,0.72)] px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-lg bg-white/[0.1] border border-white/[0.14] font-mono text-xs font-extrabold text-white shrink-0 tabular-nums">
                      #{rankedLeaderboard.currentUserEntry.rank} / {rankedLeaderboard.totalParticipants}
                    </span>
                    <span className="text-xs font-semibold text-white truncate">
                      Your Position ({rankedLeaderboard.currentUserEntry.displayName})
                    </span>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <span className="text-xs font-bold text-[#D4AF37]">
                      {rankedLeaderboard.currentUserEntry.score.toLocaleString()} XP
                    </span>
                    <span className="text-[10px] text-slate-400 ml-2 hidden sm:inline">
                      · {formatEntryMetric(rankedLeaderboard.currentUserEntry)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </SocialHubSheet>

      {/* Obsidian Liquid-Glass Sheet: Collaborative Shared Watchlists */}
      <SocialHubSheet
        open={activeSheet === 'shared'}
        title="Shared Lists"
        subtitle="Build collaborative watch queues with your squad"
        onClose={() => setActiveSheet(null)}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreateSharedList(e)}
            className="lg:col-span-5 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-white">
                Create Shared Squad List
              </h2>
              <p className="text-xs text-slate-400">
                Build a collaborative watch queue that anyone in the squad can add or curate titles into.
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--rx-text-muted)]">List Title</label>
              <input
                ref={sharedTitleInputRef}
                type="text"
                value={sharedTitle}
                onChange={(e) => setSharedTitle(e.target.value)}
                placeholder="e.g., Friday Night Anime Marathon"
                maxLength={60}
                required
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] px-3.5 text-sm text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--rx-text-muted)]">Description (Optional)</label>
              <input
                type="text"
                value={sharedDesc}
                onChange={(e) => setSharedDesc(e.target.value)}
                placeholder="Peak fights, subbed or Hindi dub"
                maxLength={140}
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] px-3.5 text-xs text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>
            <button
              type="submit"
              disabled={creatingShared || !sharedTitle.trim()}
              className="rx-pill-cta min-h-[44px] w-full rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <ListPlus className="w-4 h-4" />
              <span>{creatingShared ? 'Creating...' : 'Create Shared List'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3.5">
            <h2 className="font-display text-base font-semibold text-[var(--rx-text)]">
              Collaborative Squad Lists
            </h2>
            {sharedWatchlists.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-[var(--rx-text-muted)]">
                <p>No shared watchlists yet. Create one above to build a group binge queue!</p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {sharedWatchlists.map((list) => {
                const canDelete = isAdmin || list.uid === user.uid;
                const isSearching = activeSharedSearchId === list.id;
                return (
                  <div
                    key={list.id}
                    className="py-4 sm:py-5 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <h3 className="font-display text-base font-bold text-white truncate">
                          {list.title}
                        </h3>
                        {list.description && (
                          <p className="text-xs text-slate-300">{list.description}</p>
                        )}
                        <div className="text-[11px] text-slate-400">
                          Created by {list.userName} · {list.entries.length} titles
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSearching) {
                              setActiveSharedSearchId(null);
                              setSharedItemQuery('');
                            } else {
                              setActiveSharedSearchId(list.id);
                              setSharedItemQuery('');
                            }
                          }}
                          className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isSearching ? 'Close' : 'Add Title'}</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={busyActionId === list.id}
                            onClick={async () => {
                              if (confirmDeleteSharedId !== list.id) {
                                setConfirmDeleteSharedId(list.id);
                                scheduleConfirmReset(() =>
                                  setConfirmDeleteSharedId((curr) => (curr === list.id ? null : curr))
                                );
                                return;
                              }
                              setConfirmDeleteSharedId(null);
                              setBusyActionId(list.id);
                              try {
                                await deleteSharedWatchlist(list.id);
                              } finally {
                                setBusyActionId((curr) => (curr === list.id ? null : curr));
                              }
                            }}
                            aria-label={
                              confirmDeleteSharedId === list.id
                                ? `Confirm deleting shared list ${list.title}`
                                : `Delete shared list ${list.title}`
                            }
                            className={`min-h-[34px] px-2 rounded-xl flex items-center justify-center text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                              confirmDeleteSharedId === list.id
                                ? 'bg-rose-600 text-white'
                                : 'min-w-[34px] bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300'
                            }`}
                          >
                            {confirmDeleteSharedId === list.id ? (
                              <span>Delete?</span>
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {isSearching && (
                      <div className="rounded-xl bg-[var(--rx-bg)]/85 border border-white/10 p-3 space-y-2">
                        <div className="relative">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={sharedItemQuery}
                            onChange={(e) => setSharedItemQuery(e.target.value)}
                            placeholder="Search anime or manga to add..."
                            autoFocus
                            className="w-full min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 pl-9 pr-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                          />
                        </div>
                        {sharedItemMatches.length > 0 && (
                          <div className="divide-y divide-white/8 max-h-48 overflow-y-auto rounded-xl border border-white/10">
                            {sharedItemMatches.map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  void addToSharedWatchlist(list.id, {
                                    anilistId: m.id,
                                    title: getPreferredTitle(m.title),
                                    coverImage:
                                      m.coverImage?.large || m.coverImage?.extraLarge || undefined,
                                    mediaType: m.type === 'MANGA' ? 'MANGA' : 'ANIME',
                                  });
                                  setSharedItemQuery('');
                                  setSharedItemMatches([]);
                                }}
                                className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-white/5"
                              >
                                {m.coverImage?.large && (
                                  <img
                                    src={m.coverImage.large}
                                    alt={getPreferredTitle(m.title)}
                                    referrerPolicy="no-referrer"
                                    className="w-7 h-10 rounded object-cover shrink-0"
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold text-white truncate">
                                    {getPreferredTitle(m.title)}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {m.type || 'ANIME'} · {m.format || 'TV'}
                                  </div>
                                </div>
                                <Plus className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {list.entries.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {list.entries.map((entry) => (
                          <div
                            key={entry.anilistId}
                            className="rounded-xl bg-[var(--rx-bg)]/75 border border-white/10 p-2 flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onSelectAnimeId(
                                  resolveCanonicalCinemaId(entry.anilistId, {
                                    mediaType: entry.mediaType,
                                  })
                                )
                              }
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                            >
                              {entry.coverImage && (
                                <img
                                  src={entry.coverImage}
                                  alt={entry.title}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-12 rounded-lg object-cover shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                                  {entry.title}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  Added by {entry.addedByName}
                                </div>
                              </div>
                            </button>
                            {(isAdmin || list.uid === user.uid || entry.addedByUid === user.uid) && (
                              <button
                                type="button"
                                onClick={() =>
                                  void removeFromSharedWatchlist(list.id, entry.anilistId)
                                }
                                aria-label={`Remove ${entry.title}`}
                                className="p-1.5 text-slate-400 hover:text-rose-400 shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              </div>
            )}
          </div>
        </div>
      </SocialHubSheet>

      {/* Obsidian Liquid-Glass Sheet: Arena (Squad Polls Mode) */}
      <SocialHubSheet
        open={effectiveSheet === 'arena' && arenaSubMode === 'polls'}
        inline={isStandaloneArena}
        title="Arena & Taste Battles"
        subtitle="Daily trivia duels & squad watch-together polls"
        onClose={() => setActiveSheet(null)}
      >
        <div className="liquid-glass-surface relative inline-grid grid-cols-2 items-center p-1 rounded-full">
          <div
            aria-hidden="true"
            className="liquid-glass-active-lens absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/2)]"
            style={{transform: 'translate3d(100%, 0, 0)'}}
          />
          <button
            type="button"
            onClick={() => setArenaSubMode('trivia')}
            className="rx-press-spring relative z-10 min-h-[34px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap text-zinc-400 hover:text-zinc-200 cursor-pointer"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Trivia Arena</span>
          </button>
          <button
            type="button"
            onClick={() => setArenaSubMode('polls')}
            className="rx-press-spring relative z-10 min-h-[34px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap text-white cursor-pointer"
          >
            <Vote className="w-3.5 h-3.5" />
            <span>Squad Polls{polls.length > 0 ? ` (${polls.length})` : ''}</span>
          </button>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreatePoll(e)}
            className="lg:col-span-5 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-white">
                Start a Watch-Together Poll
              </h2>
              <p className="text-xs text-slate-400">
                Let the squad vote on which anime or movie to binge next.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Poll Question</label>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                maxLength={160}
                required
                className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300">
                Add Up to 4 Anime Options ({pollOptions.length}/4)
              </label>
              {pollOptions.length < 4 && (
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={pollSearchInputRef}
                    type="text"
                    value={pollSearch}
                    onChange={(e) => setPollSearch(e.target.value)}
                    placeholder="Search AniList to add option..."
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] pl-9 pr-3 text-xs text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
              )}

              {pollSearchResults.length > 0 && (
                <div className="rounded-xl bg-[var(--rx-bg)] border border-white/10 divide-y divide-white/8 overflow-hidden max-h-52 overflow-y-auto">
                  {pollSearchResults.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => handleAddPollOption(m)}
                      className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-white/5"
                    >
                      {m.coverImage?.large && (
                        <img
                          src={m.coverImage.large}
                          alt={getPreferredTitle(m.title)}
                          referrerPolicy="no-referrer"
                          className="w-7 h-10 rounded object-cover shrink-0"
                        />
                      )}
                      <span className="text-xs font-medium text-white truncate flex-1">
                        {getPreferredTitle(m.title)}
                      </span>
                      <Plus className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {pollOptions.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {pollOptions.map((opt) => (
                    <div
                      key={opt.id}
                      className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {opt.coverImage && (
                          <img
                            src={opt.coverImage}
                            alt={opt.title}
                            referrerPolicy="no-referrer"
                            className="w-6 h-8 rounded object-cover shrink-0"
                          />
                        )}
                        <span className="text-xs font-medium text-white truncate">{opt.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPollOptions((prev) => prev.filter((o) => o.id !== opt.id))
                        }
                        aria-label={`Remove ${opt.title}`}
                        className="text-slate-400 hover:text-rose-400 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {pollError && <p className="text-xs text-rose-400">{pollError}</p>}

            <button
              type="submit"
              disabled={creatingPoll || pollOptions.length < 2}
              className="rx-pill-cta min-h-[44px] w-full rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <BarChart3 className="w-4 h-4" />
              <span>{creatingPoll ? 'Publishing...' : 'Publish Poll'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3.5">
            <h2 className="font-display text-base font-semibold text-[var(--rx-text)]">
              Active Squad Polls
            </h2>
            {polls.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-[var(--rx-text-muted)] space-y-3">
                <p>No polls yet. Pick 2–4 titles above to ask your squad what to watch!</p>
                <button
                  type="button"
                  onClick={() => {
                    pollSearchInputRef.current?.focus();
                    pollSearchInputRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
                  }}
                  className="rx-pill-cta min-h-[36px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Pick 2–4 titles above</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {polls.map((poll) => {
                const votes = pollVotes[poll.id] ?? [];
                const totalVotes = votes.length;
                const myVote = votes.find((v) => v.uid === user.uid);
                const canDelete = isAdmin || poll.uid === user.uid;

                return (
                  <div
                    key={poll.id}
                    className="py-4 sm:py-5 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <h3 className="font-display text-base font-bold text-white">
                          {poll.question}
                        </h3>
                        <div className="text-[11px] text-slate-400">
                          Started by {poll.userName} · {totalVotes}{' '}
                          {totalVotes === 1 ? 'vote' : 'votes'}
                        </div>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          disabled={busyActionId === poll.id}
                          onClick={async () => {
                            if (confirmDeletePollId !== poll.id) {
                              setConfirmDeletePollId(poll.id);
                              scheduleConfirmReset(() =>
                                setConfirmDeletePollId((curr) => (curr === poll.id ? null : curr))
                              );
                              return;
                            }
                            setConfirmDeletePollId(null);
                            setBusyActionId(poll.id);
                            setPollError('');
                            try {
                              await deletePoll(poll.id);
                            } catch (err) {
                              setPollError(
                                err instanceof Error ? err.message : 'Unable to delete poll.'
                              );
                            } finally {
                              setBusyActionId((curr) => (curr === poll.id ? null : curr));
                            }
                          }}
                          aria-label={
                            confirmDeletePollId === poll.id ? 'Confirm delete poll' : 'Delete poll'
                          }
                          className={`min-h-[34px] px-2 rounded-lg flex items-center justify-center shrink-0 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                            confirmDeletePollId === poll.id
                              ? 'bg-rose-600 text-white'
                              : 'min-w-[34px] bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)]'
                          }`}
                        >
                          {confirmDeletePollId === poll.id ? (
                            <span>Delete?</span>
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      {poll.options.map((opt) => {
                        const count = votes.filter((v) => v.optionId === opt.id).length;
                        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                        const isMine = myVote?.optionId === opt.id;

                        return (
                          <div
                            key={opt.id}
                            className={`relative rounded-xl border overflow-hidden transition-colors ${
                              isMine
                                ? 'border-[var(--rx-accent)] bg-[var(--rx-bg)]'
                                : 'border-white/10 bg-[var(--rx-bg)]/75 hover:border-white/25'
                            }`}
                          >
                            <div
                              className="absolute inset-y-0 left-0 bg-[var(--rx-accent-soft)] transition-all duration-300 pointer-events-none"
                              style={{width: `${pct}%`}}
                            />
                            <div className="relative z-10 px-3 py-2.5 flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => void votePoll(poll.id, opt.id)}
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                              >
                                {opt.coverImage && (
                                  <img
                                    src={opt.coverImage}
                                    alt={opt.title}
                                    referrerPolicy="no-referrer"
                                    className="w-8 h-11 rounded object-cover shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="text-xs sm:text-sm font-semibold text-white truncate flex items-center gap-1.5">
                                    <span>{opt.title}</span>
                                    {isMine && (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                                    )}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                                    {count} {count === 1 ? 'vote' : 'votes'} ({pct}%)
                                  </div>
                                </div>
                              </button>

                              {opt.anilistId > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onSelectAnimeId(opt.anilistId)}
                                  className="min-h-[32px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium text-slate-200 shrink-0"
                                >
                                  Info
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              </div>
            )}
          </div>
        </div>
      </SocialHubSheet>

      {/* Obsidian Liquid-Glass Sheet: Upload Requests */}
      <SocialHubSheet
        open={activeSheet === 'requests'}
        title="Upload Requests"
        subtitle="Request a Telegram link or submit a working link for +400 XP"
        onClose={() => setActiveSheet(null)}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSubmitRequest(e)}
            className="lg:col-span-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-white">
                  Request Telegram Upload
                </h2>
                <p className="text-xs text-slate-400">
                  Search an anime to request a link, or share a working link to earn +400 XP.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubmitLinkOpen(true)}
                className="rx-pill-cta min-h-[36px] px-3.5 rounded-xl text-[11px] font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Submit Link (+400 XP)</span>
              </button>
            </div>

            {!selectedAnime ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                    placeholder="Type anime title..."
                    className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-secondary)]"
                  />
                </div>
                {reqMatches.length > 0 && (
                  <div className="rounded-xl bg-[var(--rx-bg)] border border-white/10 divide-y divide-white/8 overflow-hidden">
                    {reqMatches.map((m) => (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => setSelectedAnime(m)}
                        className="w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-white/5"
                      >
                        {m.coverImage?.large && (
                          <img
                            src={m.coverImage.large}
                            alt={getPreferredTitle(m.title)}
                            referrerPolicy="no-referrer"
                            className="w-8 h-11 rounded object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {getPreferredTitle(m.title)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {m.format || 'TV'} · {m.seasonYear || 'TBA'}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-accent)]/40 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedAnime.coverImage?.large && (
                    <img
                      src={selectedAnime.coverImage.large}
                      alt={getPreferredTitle(selectedAnime.title)}
                      referrerPolicy="no-referrer"
                      className="w-10 h-14 rounded-lg object-cover shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {getPreferredTitle(selectedAnime.title)}
                    </div>
                    <div className="text-xs text-slate-400">
                      AniList #{selectedAnime.id}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAnime(null)}
                  className="text-xs text-[var(--rx-secondary)] hover:underline shrink-0"
                >
                  Change
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Request Details</label>
              <input
                type="text"
                value={reqNote}
                onChange={(e) => setReqNote(e.target.value)}
                maxLength={300}
                required
                placeholder="e.g., Need Telegram 1080p Dual Audio link"
                className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white focus:outline-none focus:border-[var(--rx-secondary)]"
              />
            </div>

            <button
              type="submit"
              disabled={!selectedAnime || submittingReq}
              className="rx-pill-cta min-h-[46px] w-full rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{submittingReq ? 'Submitting...' : 'Submit Request'}</span>
            </button>

            {reqSuccess && (
              <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{reqSuccess}</span>
              </p>
            )}
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Group Request Queue
            </h2>
            {requests.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-400">
                No upload requests yet. Search an anime above to request a link!
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                {requests.map((req) => {
                  const isAdded = req.status === 'Added';
                  const canDelete = isAdmin || req.uid === user.uid;
                  return (
                    <div
                      key={req.id}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          onClick={() => onSelectAnimeId(req.anilistId)}
                          className="w-12 aspect-[2/3] rounded-lg overflow-hidden bg-[var(--rx-bg)] shrink-0"
                        >
                          {req.coverImage && (
                            <img
                              src={req.coverImage}
                              alt={req.animeTitle}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </button>
                        <div className="min-w-0 space-y-1">
                          <button
                            onClick={() => onSelectAnimeId(req.anilistId)}
                            className="text-left block w-full"
                          >
                            <h3 className="font-display text-sm font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                              {req.animeTitle}
                            </h3>
                          </button>
                          <p className="text-xs text-slate-300 truncate">{req.requestNote}</p>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <button
                              type="button"
                              onClick={() => openPublicProfile(req.uid)}
                              className="hover:text-[var(--rx-accent-text)] hover:underline"
                            >
                              by {req.userName}
                            </button>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`inline-flex items-center gap-1 font-medium ${
                                isAdded ? 'text-emerald-400' : 'text-amber-300'
                              }`}
                            >
                              {isAdded ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <Clock className="w-3 h-3" />
                              )}
                              {req.status}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isAdmin && (
                          <button
                            onClick={() => void toggleRequestStatus(req)}
                            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                              isAdded
                                ? 'bg-white/10 text-slate-200 hover:bg-white/15'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                            }`}
                          >
                            {isAdded ? 'Reopen' : 'Mark Added'}
                          </button>
                        )}
                        {canDelete && req.id && (
                          <button
                            onClick={() => void deleteAnimeRequest(req.id!)}
                            aria-label="Delete request"
                            className="min-h-[38px] min-w-[38px] rounded-lg bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)] flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </SocialHubSheet>

      {/* Friend Profile & Top 3x3 Favorites Modal (Portal z-[100]) */}
      {selectedFriend &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setSelectedFriend(null)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={selectedFriend.displayName}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="rx-glass-panel w-full max-w-md sm:max-w-lg rounded-2xl border border-white/15 p-5 sm:p-6 space-y-5 max-h-[82dvh] overflow-y-auto"
            >
            <div className="flex items-start justify-between gap-3">
              {(() => {
                const sfEff = computeEffectiveXp(selectedFriend);
                const sfLevel = computeLifetimeLevel(sfEff.lifetimeXp).level;
                const sfLevelMeta = getLevelTitle(sfLevel);
                const sfRole = getEffectiveUserRole(selectedFriend.uid, selectedFriend.role, {
                  sentinelUids,
                  staffSettings,
                });
                const sfAvatar = resolveSafeMemberAvatar(
                  selectedFriend.uid,
                  selectedFriend.avatar || selectedFriend.photoURL,
                  user.uid,
                  activeAvatarUrl
                );
                return (
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AvatarEnergyWaveFrame
                      coatKey={resolveUserWaveCoatKey({
                        role: sfRole,
                        sentinelUids,
                        staffSettings,
                        lifetimeLevel: sfLevel,
                      })}
                      enabled={preferences?.navCoatEnabled !== false}
                      size="lg"
                      className="shrink-0"
                    >
                      {sfAvatar ? (
                        <img
                          src={sfAvatar}
                          alt={selectedFriend.displayName}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-full object-cover border border-white/15 bg-[var(--rx-bg)]"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] font-display text-xl font-bold flex items-center justify-center">
                          {getSafeDisplayInitial(selectedFriend.displayName)}
                        </div>
                      )}
                    </AvatarEnergyWaveFrame>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-display text-lg font-bold text-white truncate">
                          {selectedFriend.displayName}
                        </h3>
                        <RoleBadge role={sfRole} />
                        <LevelTitlePill
                          level={sfLevel}
                          title={sfLevelMeta.title}
                          color={sfLevelMeta.color}
                          size="xs"
                        />
                        {selectedFriend.username && (
                          <span className="text-xs font-mono text-[var(--rx-accent-text)]">
                            @{selectedFriend.username}
                          </span>
                        )}
                      </div>
                  {selectedFriend.mood && (
                    <p className="text-xs text-slate-300">{selectedFriend.mood}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    {selectedFriend.favoriteCharacter && (
                      <span>Fav Character: {selectedFriend.favoriteCharacter}</span>
                    )}
                    {selectedFriend.uid !== user.uid &&
                      (friendMatchScores.get(selectedFriend.uid) ?? null) !== null && (
                        <span className="text-[var(--rx-secondary-text)] font-semibold">
                          · Taste Match: {friendMatchScores.get(selectedFriend.uid)}%
                        </span>
                      )}
                  </div>
                </div>
              </div>
              );
              })()}

              <button
                type="button"
                onClick={() => setSelectedFriend(null)}
                aria-label="Close friend profile"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Top 5 Hall of Fame (shown only when friend has pinned favorites) */}
            {Array.isArray(selectedFriend.topFavorites) && selectedFriend.topFavorites.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Top 5 Hall of Fame</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {Math.min(5, selectedFriend.topFavorites.length)}/5
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {selectedFriend.topFavorites.slice(0, 5).map((slot, idx) => (
                    <button
                      type="button"
                      key={slot.anilistId}
                      onClick={() => {
                        setSelectedFriend(null);
                        onSelectAnimeId(slot.anilistId);
                      }}
                      className="group relative aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-white/15 hover:border-amber-300/60 text-left transition"
                    >
                      {slot.coverImage ? (
                        <img
                          src={slot.coverImage}
                          alt={slot.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : null}
                      <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-black/75 border border-white/15 font-mono text-[8.5px] font-bold text-amber-200">
                        #{idx + 1}
                      </span>
                      <div className="absolute inset-x-0 bottom-0 p-1 bg-gradient-to-t from-black/95 via-black/60 to-transparent">
                        <div className="text-[9px] font-semibold text-white line-clamp-1">
                          {slot.title}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Shows You Both Loved */}
            {selectedFriend.uid !== user.uid && selectedFriendInsights.bothLoved.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-white">Shows You Both Loved</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedFriendInsights.bothLoved.map((item) => (
                    <button
                      type="button"
                      key={item.anilistId}
                      onClick={() => {
                        setSelectedFriend(null);
                        onSelectAnimeId(item.anilistId);
                      }}
                      className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 hover:border-[var(--rx-accent)]/50 p-2.5 flex items-center gap-2.5 text-left"
                    >
                      {item.coverImage && (
                        <img
                          src={item.coverImage}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-9 h-12 rounded object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] font-mono text-amber-300">
                          {item.rating ? `${item.rating}/10` : 'Loved'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Unwatched by You, Rated 9+ by Friend */}
            {selectedFriend.uid !== user.uid &&
              selectedFriendInsights.recommendedNinePlus.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--rx-secondary-text)]">
                    Unwatched by You · Rated 9+ by {selectedFriend.displayName}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedFriendInsights.recommendedNinePlus.map((item) => (
                      <button
                        type="button"
                        key={item.anilistId}
                        onClick={() => {
                          setSelectedFriend(null);
                          onSelectAnimeId(item.anilistId);
                        }}
                        className="rounded-xl bg-[var(--rx-bg)]/80 border border-[var(--rx-secondary)]/30 hover:border-[var(--rx-secondary)] p-2.5 flex items-center gap-2.5 text-left"
                      >
                        {item.coverImage && (
                          <img
                            src={item.coverImage}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-9 h-12 rounded object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] font-mono text-amber-300">
                            ★ {item.rating}/10
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* Liquid-Glass Sheet: Social Privacy Preferences */}
      <SocialHubSheet
        open={activeSheet === 'privacy'}
        title="Social Privacy"
        subtitle="Control what your circle and other members can see"
        onClose={() => setActiveSheet(null)}
      >
        <div className="space-y-3">
          {/* Activity Visibility */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-white">
                Activity Visibility
              </div>
              <p className="text-[11.5px] text-zinc-400 mt-0.5">
                Show your recent watches, reads, and ratings in Friends Activity
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Activity Visibility"
              aria-checked={preferences.socialActivityVisible !== false}
              onClick={() =>
                updatePreferences({
                  socialActivityVisible: preferences.socialActivityVisible === false,
                })
              }
              className="w-11 h-6 rounded-full p-[3px] shrink-0 transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  preferences.socialActivityVisible !== false
                    ? 'var(--rx-accent)'
                    : 'var(--glass-border)',
              }}
            >
              <span
                className={`block w-[18px] h-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  preferences.socialActivityVisible !== false
                    ? 'translate-x-5'
                    : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Currently Watching Status */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-white">
                Currently Watching Status
              </div>
              <p className="text-[11.5px] text-zinc-400 mt-0.5">
                Display active anime or manga status on your public card
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Currently Watching Status"
              aria-checked={preferences.socialWatchingStatusVisible !== false}
              onClick={() =>
                updatePreferences({
                  socialWatchingStatusVisible:
                    preferences.socialWatchingStatusVisible === false,
                })
              }
              className="w-11 h-6 rounded-full p-[3px] shrink-0 transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  preferences.socialWatchingStatusVisible !== false
                    ? 'var(--rx-accent)'
                    : 'var(--glass-border)',
              }}
            >
              <span
                className={`block w-[18px] h-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  preferences.socialWatchingStatusVisible !== false
                    ? 'translate-x-5'
                    : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Friend Request Privacy */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5 space-y-2.5">
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-white">
                Friend Request Privacy
              </div>
              <p className="text-[11.5px] text-zinc-400 mt-0.5">
                Choose who can send you friend requests
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="Friend Request Privacy"
              className="bg-[var(--glass-pill-bg)] border border-[var(--glass-border)] rounded-xl p-1 flex items-center gap-1"
            >
              {(
                [
                  {id: 'handle_and_code', label: '@handle & Code'},
                  {id: 'code_only', label: 'Friend Code only'},
                ] as const
              ).map((opt) => {
                const active =
                  (preferences.socialRequestPrivacy || 'handle_and_code') === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() =>
                      updatePreferences({socialRequestPrivacy: opt.id})
                    }
                    className={`flex-1 min-h-[34px] px-3 rounded-lg text-[12px] transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[var(--glass-active-lens-bg)] text-[var(--glass-text)] border border-[var(--glass-active-lens-border)] shadow-sm font-semibold'
                        : 'text-[var(--glass-text-muted)] font-medium hover:text-[var(--glass-text)] border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </SocialHubSheet>

      <SubmitLinkModal
        open={submitLinkOpen}
        onClose={() => setSubmitLinkOpen(false)}
      />
    </div>
  );
};
