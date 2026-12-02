import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Award,
  BarChart3,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Eye,
  Film,
  Flame,
  HeartHandshake,
  Link2,
  ListPlus,
  MessageCircle,
  MessageSquarePlus,
  Plus,
  Reply,
  Search,
  Send,
  Share2,
  Shield,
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
} from 'lucide-react';
import {AstralRankBadge} from '../components/AstralRankBadge';
import {SubmitLinkModal} from '../components/SubmitLinkModal';
import {TriviaArenaPanel} from '../components/TriviaArenaPanel';
import {useVault} from '../context/VaultContext';
import {fetchMediaDetail, getPreferredTitle, searchAnime, searchManga} from '../services/anilist';
import {computeLifetimeLevel, computeSeasonalRank} from '../services/appMeta';
import {
  ActivityItem,
  ActivityReactionEmoji,
  AnimeMedia,
  CommunityMessage,
  FriendProfile,
  GroupWatchlistEntry,
  StaffRole,
  WatchPollOption,
} from '../types/anime';

interface FriendsViewProps {
  onSelectAnimeId: (id: number) => void;
}

type FriendsSection =
  | 'friends'
  | 'chat'
  | 'arena'
  | 'leaderboard'
  | 'shared'
  | 'polls'
  | 'requests'
  | 'feed';

const REACTION_EMOJIS: ActivityReactionEmoji[] = ['🔥', '❤️', '😱'];

const ACTION_TEXT: Record<ActivityItem['actionType'], string> = {
  started: 'started watching',
  completed: 'completed',
  rated: 'rated',
  must_watch: 'tagged Must Watch',
  updated: 'logged progress on',
};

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

const RoleBadge: React.FC<{role?: StaffRole}> = ({role}) => {
  if (role === 'owner' || role === 'monarch') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
        <Crown className="w-2.5 h-2.5" />
        Monarch
      </span>
    );
  }
  if (role === 'admin' || role === 'sentinel') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-bold">
        <Shield className="w-2.5 h-2.5" />
        Sentinel
      </span>
    );
  }
  return null;
};

const SpoilerAwareMessageText: React.FC<{text: string}> = ({text}) => {
  const [revealedParts, setRevealedParts] = useState<Record<number, boolean>>({});
  const parts = useMemo(() => text.split(/(\|\|[^|]+\|\|)/g), [text]);

  return (
    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed break-words whitespace-pre-wrap">
      {parts.map((part, idx) => {
        if (part.startsWith('||') && part.endsWith('||') && part.length > 4) {
          const inner = part.slice(2, -2);
          const isOpen = Boolean(revealedParts[idx]);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setRevealedParts((prev) => ({...prev, [idx]: !prev[idx]}))}
              title={isOpen ? 'Hide spoiler' : 'Tap to reveal spoiler'}
              className={`inline rounded px-1.5 py-0.5 mx-0.5 text-left transition-colors ${
                isOpen
                  ? 'bg-white/10 text-amber-200 border border-amber-400/30'
                  : 'bg-slate-800 text-transparent select-none border border-white/15 hover:border-white/30'
              }`}
            >
              {isOpen ? inner : 'SPOILER'}
            </button>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </p>
  );
};

export const FriendsView: React.FC<FriendsViewProps> = ({onSelectAnimeId}) => {
  const {
    user,
    isAdmin,
    isStaff,
    watchlist,
    watchlistArray,
    groupWatchlist,
    friendProfiles,
    activities,
    activityReactions,
    requests,
    polls,
    pollVotes,
    sharedWatchlists,
    communityMessages,
    hasMoreChatMessages,
    preferences,
    requestSignIn,
    toggleActivityReaction,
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
    upsertWatchlist,
    sendCommunityMessage,
    deleteCommunityMessage,
    loadOlderChatMessages,
    friendCode,
    myFriendUids,
    incomingFriendRequests,
    outgoingFriendRequests,
    sendFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    removeFriend,
    openPublicProfile,
  } = useVault();

  const [section, setSection] = useState<FriendsSection>('friends');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [addingActivityId, setAddingActivityId] = useState<number | null>(null);
  const [selectedFriend, setSelectedFriend] = useState<FriendProfile | null>(null);

  // My Friends tab state
  const [friendSearch, setFriendSearch] = useState('');
  const [copiedFriendCode, setCopiedFriendCode] = useState(false);
  const [friendBusyUid, setFriendBusyUid] = useState<string | null>(null);
  const [friendMsg, setFriendMsg] = useState<{ok: boolean; text: string} | null>(null);

  // Requests & Community Link Submission state
  const [reqSearch, setReqSearch] = useState('');
  const [reqMatches, setReqMatches] = useState<AnimeMedia[]>([]);
  const [selectedAnime, setSelectedAnime] = useState<AnimeMedia | null>(null);
  const [reqNote, setReqNote] = useState('Need Telegram 1080p Dual / Hindi Dub link');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqSuccess, setReqSuccess] = useState('');
  const [submitLinkOpen, setSubmitLinkOpen] = useState(false);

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

  // Community chat state
  const [chatText, setChatText] = useState('');
  const [chatReplyTo, setChatReplyTo] = useState<CommunityMessage | null>(null);
  const [chatShowMediaPicker, setChatShowMediaPicker] = useState(false);
  const [chatMediaQuery, setChatMediaQuery] = useState('');
  const [chatMediaMatches, setChatMediaMatches] = useState<AnimeMedia[]>([]);
  const [chatAttachedMedia, setChatAttachedMedia] =
    useState<CommunityMessage['attachedMedia']>(undefined);
  const [sendingChat, setSendingChat] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const q = reqSearch.trim();
    if (q.length < 2) {
      setReqMatches([]);
      return;
    }
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 6, sort: 'POPULARITY_DESC'})
        .then(setReqMatches)
        .catch(() => setReqMatches([]));
    }, 320);
    return () => clearTimeout(timer);
  }, [reqSearch]);

  useEffect(() => {
    const q = pollSearch.trim();
    if (q.length < 2) {
      setPollSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 6, sort: 'POPULARITY_DESC'})
        .then(setPollSearchResults)
        .catch(() => setPollSearchResults([]));
    }, 320);
    return () => clearTimeout(timer);
  }, [pollSearch]);

  useEffect(() => {
    const q = sharedItemQuery.trim();
    if (!activeSharedSearchId || q.length < 2) {
      setSharedItemMatches([]);
      return;
    }
    const timer = setTimeout(() => {
      Promise.all([
        searchAnime({search: q, perPage: 4, sort: 'POPULARITY_DESC'}),
        searchManga({search: q, perPage: 2, sort: 'POPULARITY_DESC'}),
      ])
        .then(([a, m]) => setSharedItemMatches([...a, ...m].slice(0, 6)))
        .catch(() => setSharedItemMatches([]));
    }, 320);
    return () => clearTimeout(timer);
  }, [sharedItemQuery, activeSharedSearchId]);

  useEffect(() => {
    const q = chatMediaQuery.trim();
    if (!chatShowMediaPicker || q.length < 2) {
      setChatMediaMatches([]);
      return;
    }
    const timer = setTimeout(() => {
      Promise.all([
        searchAnime({search: q, perPage: 4, sort: 'POPULARITY_DESC'}),
        searchManga({search: q, perPage: 2, sort: 'POPULARITY_DESC'}),
      ])
        .then(([a, m]) => setChatMediaMatches([...a, ...m].slice(0, 6)))
        .catch(() => setChatMediaMatches([]));
    }, 320);
    return () => clearTimeout(timer);
  }, [chatMediaQuery, chatShowMediaPicker]);

  const orderedChatMessages = useMemo(
    () => [...communityMessages].reverse(),
    [communityMessages]
  );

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
        setTimeout(() => setReqSuccess(''), 3000);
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

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() && !chatAttachedMedia) return;
    setSendingChat(true);
    try {
      const ok = await sendCommunityMessage({
        text: chatText.trim() || (chatAttachedMedia ? `Check out ${chatAttachedMedia.title}` : ''),
        replyTo: chatReplyTo,
        attachedMedia: chatAttachedMedia,
      });
      if (ok) {
        setChatText('');
        setChatReplyTo(null);
        setChatAttachedMedia(undefined);
        setChatShowMediaPicker(false);
        setTimeout(() => chatBottomRef.current?.scrollIntoView({behavior: 'smooth'}), 120);
      }
    } finally {
      setSendingChat(false);
    }
  };

  if (!user) {
    return (
      <div className="rx-glass-card rounded-3xl p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4 my-6">
        <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
          <Users className="w-7 h-7" />
        </div>
        <h2 className="font-display text-xl font-bold text-white">Join the Ryuxy Community</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Sign in to react to friend updates, compare Taste Match %, collaborate on Shared Watchlists, vote on Polls, and chat in real time.
        </p>
        <button
          onClick={() =>
            requestSignIn('Sign in to access the Community Hub, shared lists, polls, and live chat.')
          }
          className="rx-pill-cta min-h-[48px] px-6 rounded-xl text-white font-semibold text-sm inline-flex items-center justify-center transition-colors"
        >
          Sign In
        </button>
      </div>
    );
  }

  const pendingReqCount = requests.filter((r) => r.status === 'Pending').length;

  const handleAddActivityTitleToList = async (item: ActivityItem) => {
    if (watchlist[item.anilistId] || addingActivityId === item.anilistId) return;
    setAddingActivityId(item.anilistId);
    try {
      const fallback: AnimeMedia = {
        id: item.anilistId,
        idMal: null,
        title: {english: item.animeTitle, romaji: item.animeTitle, native: null},
        coverImage: {
          large: item.coverImage ?? null,
          extraLarge: item.coverImage ?? null,
          color: null,
        },
        bannerImage: null,
        description: null,
        genres: [],
        averageScore: null,
        popularity: null,
        format: null,
        episodes: null,
        duration: null,
        status: null,
        startDate: null,
        endDate: null,
        season: null,
        seasonYear: null,
        nextAiringEpisode: null,
      };
      const resolved = await fetchMediaDetail(item.anilistId).catch(() => fallback);
      await upsertWatchlist(resolved, {status: 'watch_later'}, false);
    } finally {
      setAddingActivityId(null);
    }
  };

  const myFriendsList = useMemo(() => {
    const profileMap = new Map(friendProfiles.map((fp) => [fp.uid, fp]));
    return myFriendUids
      .map((uid) => profileMap.get(uid))
      .filter((fp): fp is FriendProfile => Boolean(fp));
  }, [friendProfiles, myFriendUids]);

  const friendSearchMatches = useMemo(() => {
    const q = friendSearch.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return [];
    return friendProfiles
      .filter((fp) => {
        if (user && fp.uid === user.uid) return false;
        const code = (fp.friendCode || `RYX-${fp.uid.slice(0, 4).toUpperCase()}`).toLowerCase();
        const uname = (fp.username || '').toLowerCase();
        const dname = (fp.displayName || '').toLowerCase();
        return code.includes(q) || uname.includes(q) || dname.includes(q);
      })
      .slice(0, 12);
  }, [friendSearch, friendProfiles, user]);

  const handleCopyFriendCode = async () => {
    const code = friendCode || (user ? `RYX-${user.uid.slice(0, 4).toUpperCase()}` : '');
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedFriendCode(true);
      setTimeout(() => setCopiedFriendCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleShareFriendCode = async () => {
    const code = friendCode || (user ? `RYX-${user.uid.slice(0, 4).toUpperCase()}` : '');
    if (!code) return;
    const text = `Add me on Ryuxy! Friend ID: ${code}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({title: 'Add me on Ryuxy', text, url: window.location.origin});
      } else {
        await navigator.clipboard.writeText(text);
        setCopiedFriendCode(true);
        setTimeout(() => setCopiedFriendCode(false), 1800);
      }
    } catch {
      // ignore cancelled share
    }
  };

  const handleRecommendFriend = (fp: FriendProfile) => {
    const handle = fp.username ? `@${fp.username}` : fp.displayName;
    setChatText(`Hey ${handle}, check out this pick: `);
    setChatShowMediaPicker(true);
    setSection('chat');
  };

  const myFriendCode = friendCode || `RYX-${user.uid.slice(0, 4).toUpperCase()}`;

  return (
    <div className={section === 'chat' ? 'space-y-4 pb-1' : 'space-y-6 pb-8'}>
      {/* Sub-navigation tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSection('friends')}
          className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'friends'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>My Friends</span>
          {incomingFriendRequests.length > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[var(--rx-secondary)] text-white text-[10px] font-bold tabular-nums">
              {incomingFriendRequests.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSection('chat')}
          className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'chat'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>Community</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('arena')}
          className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'arena'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <Swords className="w-4 h-4 shrink-0" />
          <span>Arena</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('leaderboard')}
          className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'leaderboard'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <Trophy className="w-4 h-4 shrink-0" />
          <span>Squad &amp; Match</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('shared')}
          className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'shared'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <ListPlus className="w-4 h-4 shrink-0" />
          <span>Shared Lists ({sharedWatchlists.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('polls')}
          className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'polls'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <Vote className="w-4 h-4 shrink-0" />
          <span>Polls ({polls.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('requests')}
          className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'requests'
              ? 'bg-[var(--rx-secondary)] text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <MessageSquarePlus className="w-4 h-4 shrink-0" />
          <span>Requests ({pendingReqCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setSection('feed')}
          className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
            section === 'feed'
              ? 'rx-pill-cta text-white'
              : 'rx-glass-card text-[var(--rx-text-muted)] hover:border-[var(--rx-accent)]/40'
          }`}
        >
          <Flame className="w-4 h-4 shrink-0" />
          <span>Activity</span>
        </button>
      </div>

      {/* My Friends Tab: Friend ID, Search, Requests & Friends List */}
      {section === 'friends' && (
        <div className="space-y-5">
          {/* My Friend ID & Search */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Your Friend ID
                  </div>
                  <div className="font-mono text-xl font-bold text-white tracking-wider mt-0.5">
                    {myFriendCode}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyFriendCode()}
                    className="min-h-[38px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    {copiedFriendCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedFriendCode ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareFriendCode()}
                    aria-label="Share Friend ID"
                    className="rx-pill-cta min-h-[38px] px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Share your <span className="font-mono text-slate-200">{myFriendCode}</span> ID with friends so they can add you, compare Taste Match %, and browse your lists.
              </p>
            </div>

            <div className="lg:col-span-7 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                  Find Friends
                </h2>
                <span className="text-[11px] text-slate-400">
                  Search by RYX-XXXX, @username, or name
                </span>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={friendSearch}
                  onChange={(e) => setFriendSearch(e.target.value)}
                  placeholder="Enter RYX-XXXX, @handle, or display name..."
                  className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />
              </div>

              {friendMsg && (
                <p
                  className={`text-xs flex items-center gap-1.5 ${
                    friendMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{friendMsg.text}</span>
                </p>
              )}

              {friendSearch.trim().length > 0 && (
                <div className="rounded-xl bg-[var(--rx-bg)]/85 border border-white/10 divide-y divide-white/8 max-h-60 overflow-y-auto">
                  {friendSearchMatches.length === 0 ? (
                    <div className="p-3.5 text-xs text-slate-400 text-center">
                      No matching Ryuxy members found for &ldquo;{friendSearch.trim()}&rdquo;.
                    </div>
                  ) : (
                    friendSearchMatches.map((fp) => {
                      const isFriend = myFriendUids.includes(fp.uid);
                      const incoming = incomingFriendRequests.find((r) => r.fromUid === fp.uid);
                      const outgoing = outgoingFriendRequests.find((r) => r.toUid === fp.uid);
                      const matchPct = friendMatchScores.get(fp.uid) ?? null;
                      const busy = friendBusyUid === fp.uid;
                      return (
                        <div
                          key={fp.uid}
                          className="p-3 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => openPublicProfile(fp.uid)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                          >
                            {fp.photoURL ? (
                              <img
                                src={fp.photoURL}
                                alt={fp.displayName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover shrink-0 border border-white/10"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center shrink-0">
                                {fp.displayName.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                                  {fp.displayName}
                                </span>
                                {fp.username && (
                                  <span className="text-[11px] font-mono text-slate-400">
                                    @{fp.username}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                                <span className="font-mono">
                                  {fp.friendCode || `RYX-${fp.uid.slice(0, 4).toUpperCase()}`}
                                </span>
                                {matchPct !== null && (
                                  <span className="text-[var(--rx-accent-text)] font-semibold">
                                    · {matchPct}% Match
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {isFriend ? (
                            <span className="min-h-[34px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1 shrink-0">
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
                                    text: err instanceof Error ? err.message : 'Unable to accept request.',
                                  });
                                } finally {
                                  setFriendBusyUid(null);
                                }
                              }}
                              className="rx-pill-cta min-h-[34px] px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Accept</span>
                            </button>
                          ) : outgoing ? (
                            <span className="min-h-[34px] px-3 rounded-xl bg-white/8 border border-white/10 text-xs font-semibold text-slate-300 inline-flex items-center gap-1 shrink-0">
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
                                    text: err instanceof Error ? err.message : 'Unable to send request.',
                                  });
                                } finally {
                                  setFriendBusyUid(null);
                                }
                              }}
                              className="rx-pill-cta min-h-[34px] px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Add Friend</span>
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Incoming & Outgoing Friend Requests */}
          {(incomingFriendRequests.length > 0 || outgoingFriendRequests.length > 0) && (
            <div className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3">
              <h2 className="font-display text-sm sm:text-base font-semibold text-white">
                Friend Requests ({incomingFriendRequests.length} incoming
                {outgoingFriendRequests.length > 0
                  ? ` · ${outgoingFriendRequests.length} sent`
                  : ''}
                )
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {incomingFriendRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl bg-[var(--rx-bg)]/80 border border-[var(--rx-accent)]/35 p-3 flex items-center justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => openPublicProfile(req.fromUid)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      {req.fromPhoto ? (
                        <img
                          src={req.fromPhoto}
                          alt={req.fromName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center shrink-0">
                          {req.fromName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                          {req.fromName}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {req.fromUsername ? `@${req.fromUsername} · ` : ''}Wants to connect
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={friendBusyUid === req.id}
                        onClick={async () => {
                          setFriendBusyUid(req.id);
                          try {
                            await acceptFriendRequest(req);
                          } finally {
                            setFriendBusyUid(null);
                          }
                        }}
                        className="rx-pill-cta min-h-[34px] px-3 rounded-lg text-xs font-semibold text-white"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={friendBusyUid === req.id}
                        onClick={async () => {
                          setFriendBusyUid(req.id);
                          try {
                            await declineFriendRequest(req.id);
                          } finally {
                            setFriendBusyUid(null);
                          }
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-white/8 hover:bg-rose-500/20 text-xs font-semibold text-slate-300 hover:text-rose-200"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}

                {outgoingFriendRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl bg-[var(--rx-bg)]/60 border border-white/10 p-3 flex items-center justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => openPublicProfile(req.toUid)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      {req.toPhoto ? (
                        <img
                          src={req.toPhoto}
                          alt={req.toName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-white/10 text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {req.toName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {req.toName}
                        </div>
                        <div className="text-[11px] text-slate-400">Request pending</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void declineFriendRequest(req.id)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-[11px] font-medium text-slate-300 shrink-0"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Friends List */}
          <div className="rx-glass-card rounded-2xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-white/8 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Connected Friends ({myFriendsList.length})
                </h2>
                <p className="text-xs text-slate-400">
                  Tap any friend to open their Public Profile, Taste Match %, and tracked lists
                </p>
              </div>
              <Users className="w-5 h-5 text-[var(--rx-accent-bright)] shrink-0" />
            </div>

            {myFriendsList.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs sm:text-sm text-slate-300 font-medium">
                  No friends connected yet
                </p>
                <p className="text-xs text-slate-400">
                  Search above using a friend&apos;s <span className="font-mono">RYX-XXXX</span> code or @username to send an invite.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/8">
                {myFriendsList.map((fp) => {
                  const matchPct = friendMatchScores.get(fp.uid) ?? null;
                  const seasonal = computeSeasonalRank(fp.seasonalXP ?? 0);
                  const {level} = computeLifetimeLevel(fp.lifetimeXP ?? 0);
                  return (
                    <div
                      key={fp.uid}
                      className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                    >
                      <button
                        type="button"
                        onClick={() => openPublicProfile(fp.uid)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        {fp.photoURL ? (
                          <img
                            src={fp.photoURL}
                            alt={fp.displayName}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full object-cover shrink-0 border border-white/15"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-sm font-bold flex items-center justify-center shrink-0">
                            {fp.displayName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                              {fp.displayName}
                            </span>
                            {fp.username && (
                              <span className="text-[11px] font-mono text-slate-400">
                                @{fp.username}
                              </span>
                            )}
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border border-white/15 bg-white/5"
                              style={{color: seasonal.color}}
                            >
                              <AstralRankBadge
                                rank={seasonal.rank}
                                color={seasonal.color}
                                size="xs"
                                variant="icon"
                              />
                              <span>
                                {seasonal.rank} · Lv.{level}
                              </span>
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                            {matchPct !== null && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] font-mono text-[11px] font-semibold">
                                <HeartHandshake className="w-3 h-3" />
                                Taste Match: {matchPct}%
                              </span>
                            )}
                            <span>{fp.completedCount} completed</span>
                            <span>· {fp.episodesWatched} Eps/Ch</span>
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => openPublicProfile(fp.uid)}
                          className="min-h-[34px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                          <span>View Lists</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRecommendFriend(fp)}
                          className="min-h-[34px] px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)] border border-[var(--rx-accent)]/35 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Recommend</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeFriend(fp.uid)}
                          aria-label={`Remove ${fp.displayName} from friends`}
                          title="Remove friend"
                          className="min-h-[34px] min-w-[34px] rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Daily Trivia Arena */}
      {section === 'arena' && <TriviaArenaPanel />}

      {/* Activity Feed + Emoji Reactions */}
      {section === 'feed' && (
        <div className="space-y-3">
          {activities.length === 0 ? (
            <div className="rx-glass-card rounded-2xl p-8 text-center space-y-2">
              <h3 className="font-display text-base font-semibold text-white">No group activity yet</h3>
              <p className="text-xs text-slate-400">
                Open any anime or manga and click &ldquo;Save &amp; Share&rdquo; to post a rating or recommendation to your friends.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {activities.map((item) => {
                const key = item.id || `${item.uid}-${item.anilistId}`;
                const isProgressLabel = /^(Watched Ep|Read Ch)\s+\d+/i.test(item.note || '');
                const blurNote =
                  preferences.spoilerProtection && !isProgressLabel && !revealedIds[key];
                const reactions = activityReactions[key] ?? [];
                const inMyList = Boolean(watchlist[item.anilistId]);
                const isAddingThis = addingActivityId === item.anilistId;

                return (
                  <div
                    key={key}
                    className="rx-glass-card rounded-2xl p-4 flex gap-3.5 items-start"
                  >
                    <button
                      onClick={() => onSelectAnimeId(item.anilistId)}
                      className="w-16 aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0"
                    >
                      {item.coverImage && (
                        <img
                          src={item.coverImage}
                          alt={item.animeTitle}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => openPublicProfile(item.uid)}
                            className="flex items-center gap-2 min-w-0 hover:text-[var(--rx-accent-text)] text-left"
                          >
                            {item.userPhoto ? (
                              <img
                                src={item.userPhoto}
                                alt={item.userName}
                                referrerPolicy="no-referrer"
                                className="w-6 h-6 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-6 h-6 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center shrink-0">
                                {item.userName.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <span className="text-xs font-semibold text-white truncate hover:underline">
                              {item.userName}
                            </span>
                          </button>
                          <span className="text-xs text-slate-400 truncate">
                            {ACTION_TEXT[item.actionType]}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>

                      <button
                        onClick={() => onSelectAnimeId(item.anilistId)}
                        className="text-left block w-full"
                      >
                        <h3 className="font-display text-sm sm:text-base font-semibold text-[var(--rx-accent-text)] hover:text-white truncate">
                          {item.animeTitle}
                        </h3>
                      </button>

                      {(item.rating || item.mustWatch || isProgressLabel) && (
                        <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
                          {isProgressLabel && item.note && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/30 text-[11px] font-mono font-semibold text-[var(--rx-accent-text)]">
                              {item.note}
                            </span>
                          )}
                          {item.rating && (
                            <span className="inline-flex items-center gap-1 text-amber-300 font-mono font-semibold">
                              <Star className="w-3.5 h-3.5 fill-current" />
                              {item.rating} / 10
                            </span>
                          )}
                          {item.mustWatch && (
                            <span className="inline-flex items-center gap-1 text-[var(--rx-secondary-text)] font-medium">
                              <Flame className="w-3.5 h-3.5" />
                              Must Watch
                            </span>
                          )}
                        </div>
                      )}

                      {item.note && !isProgressLabel && (
                        <div>
                          <p
                            onClick={() => {
                              if (blurNote) setRevealedIds((p) => ({...p, [key]: true}));
                            }}
                            className={`text-xs sm:text-sm text-slate-300 leading-relaxed ${
                              blurNote ? 'blur-sm select-none cursor-pointer' : ''
                            }`}
                          >
                            &ldquo;{item.note}&rdquo;
                          </p>
                          {blurNote && (
                            <button
                              type="button"
                              onClick={() => setRevealedIds((p) => ({...p, [key]: true}))}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--rx-secondary-text)] hover:underline"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Reveal note</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Activity Emoji Reactions + 1-Tap Add to My List */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {item.id ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {REACTION_EMOJIS.map((emoji) => {
                              const count = reactions.filter((r) => r.emoji === emoji).length;
                              const isMine = reactions.some(
                                (r) => r.uid === user.uid && r.emoji === emoji
                              );
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => void toggleActivityReaction(item.id!, emoji)}
                                  className={`min-h-[28px] px-2.5 rounded-lg border text-xs inline-flex items-center gap-1 transition-colors ${
                                    isMine
                                      ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)] text-white'
                                      : 'bg-[var(--rx-bg)]/70 border-white/10 text-slate-300 hover:border-white/25'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  {count > 0 && (
                                    <span className="font-mono text-[11px] tabular-nums">{count}</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div />
                        )}

                        <button
                          type="button"
                          disabled={inMyList || isAddingThis}
                          onClick={() => void handleAddActivityTitleToList(item)}
                          className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                            inMyList
                              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                              : 'bg-[var(--rx-bg)]/80 hover:bg-[var(--rx-accent-soft)] border-white/15 hover:border-[var(--rx-accent)] text-slate-200'
                          }`}
                        >
                          {inMyList ? (
                            <>
                              <BookmarkCheck className="w-3 h-3" />
                              <span>In List ✓</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              <span>{isAddingThis ? 'Adding...' : 'Add to My List'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Squad Leaderboard, Astral Ranks & Taste Match */}
      {section === 'leaderboard' && (
        <div className="rx-glass-card rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/8 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Squad Leaderboard &amp; Taste Match
              </h2>
              <p className="text-xs text-slate-400">
                Tap any member to inspect their Astral Rank, 3x3 favorites &amp; 9+ picks
              </p>
            </div>
            <Trophy className="w-5 h-5 text-amber-300 shrink-0" />
          </div>

          {friendProfiles.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Watch episodes or mark movies complete to appear on the group leaderboard.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {friendProfiles.map((fp, idx) => {
                const matchPct = friendMatchScores.get(fp.uid) ?? null;
                const seasonal = computeSeasonalRank(fp.seasonalXP ?? 0);
                const {level} = computeLifetimeLevel(fp.lifetimeXP ?? 0);
                return (
                  <button
                    type="button"
                    key={fp.uid}
                    onClick={() => openPublicProfile(fp.uid)}
                    className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono text-sm font-bold w-6 text-center tabular-nums shrink-0 ${
                          idx === 0
                            ? 'text-amber-300'
                            : idx === 1
                            ? 'text-slate-200'
                            : idx === 2
                            ? 'text-amber-600'
                            : 'text-slate-500'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      {fp.photoURL ? (
                        <img
                          src={fp.photoURL}
                          alt={fp.displayName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover shrink-0 border border-white/10"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-sm font-bold flex items-center justify-center shrink-0">
                          {fp.displayName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-white truncate">
                            {fp.displayName}
                          </span>
                          <RoleBadge role={fp.role} />
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border border-white/15 bg-white/5"
                            style={{color: seasonal.color}}
                          >
                            <AstralRankBadge
                              rank={seasonal.rank}
                              color={seasonal.color}
                              size="xs"
                              variant="icon"
                            />
                            <span>{seasonal.rank} · Lv.{level}</span>
                          </span>
                          {fp.uid === user.uid && (
                            <span className="text-xs font-normal text-[var(--rx-accent-bright)]">
                              (You)
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                          <span>{fp.completedCount} completed</span>
                          {fp.uid !== user.uid && matchPct !== null && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] font-mono text-[11px] font-semibold">
                              <HeartHandshake className="w-3 h-3" />
                              Taste Match: {matchPct}%
                            </span>
                          )}
                          {(fp.dailyStreak ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-orange-300 text-[11px]">
                              <Flame className="w-3 h-3" />
                              {fp.dailyStreak}d
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-mono text-sm font-bold text-white">
                        {fp.episodesWatched} Eps/Ch
                      </div>
                      <div className="font-mono text-xs text-slate-400">
                        {fp.moviesWatched} Movies
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Collaborative Shared Watchlists */}
      {section === 'shared' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreateSharedList(e)}
            className="lg:col-span-5 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4"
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
              <div className="rx-glass-card rounded-2xl p-8 text-center text-xs text-[var(--rx-text-muted)] space-y-3">
                <p>No shared watchlists yet. Create one above to build a group binge queue!</p>
                <button
                  type="button"
                  onClick={() => {
                    sharedTitleInputRef.current?.focus();
                    sharedTitleInputRef.current?.scrollIntoView({behavior: 'smooth', block: 'center'});
                  }}
                  className="rx-pill-cta min-h-[36px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create one above</span>
                </button>
              </div>
            ) : (
              sharedWatchlists.map((list) => {
                const canDelete = isAdmin || list.uid === user.uid;
                const isSearching = activeSharedSearchId === list.id;
                return (
                  <div
                    key={list.id}
                    className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3.5"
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
                            onClick={() => void deleteSharedWatchlist(list.id)}
                            aria-label={`Delete shared list ${list.title}`}
                            className="min-h-[34px] min-w-[34px] rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 flex items-center justify-center"
                          >
                            <Trash2 className="w-4 h-4" />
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
                              onClick={() => onSelectAnimeId(entry.anilistId)}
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
              })
            )}
          </div>
        </div>
      )}

      {/* Group Watch-Together Polls */}
      {section === 'polls' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreatePoll(e)}
            className="lg:col-span-5 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4"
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
              <div className="rx-glass-card rounded-2xl p-8 text-center text-xs text-[var(--rx-text-muted)] space-y-3">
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
              polls.map((poll) => {
                const votes = pollVotes[poll.id] ?? [];
                const totalVotes = votes.length;
                const myVote = votes.find((v) => v.uid === user.uid);
                const canDelete = isAdmin || poll.uid === user.uid;

                return (
                  <div
                    key={poll.id}
                    className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-3.5"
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
                          onClick={() => void deletePoll(poll.id)}
                          aria-label="Delete poll"
                          className="min-h-[34px] min-w-[34px] rounded-lg bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)] flex items-center justify-center shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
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
              })
            )}
          </div>
        </div>
      )}

      {/* Anime Request Box */}
      {section === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSubmitRequest(e)}
            className="lg:col-span-5 rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-white">
                  Request Telegram Upload
                </h2>
                <p className="text-xs text-slate-400">
                  Search an anime to request a link, or share a working link to earn +150 XP.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubmitLinkOpen(true)}
                className="rx-pill-cta min-h-[36px] px-3.5 rounded-xl text-[11px] font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Submit Link (+150 XP)</span>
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
              className="min-h-[46px] w-full rounded-xl bg-[var(--rx-secondary)] hover:bg-[var(--rx-secondary-hover)] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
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
              <div className="rx-glass-card rounded-2xl p-8 text-center text-xs text-slate-400">
                No upload requests yet. Search an anime on the left to request a link!
              </div>
            ) : (
              <div className="space-y-2.5">
                {requests.map((req) => {
                  const isAdded = req.status === 'Added';
                  const canDelete = isAdmin || req.uid === user.uid;
                  return (
                    <div
                      key={req.id}
                      className="rx-glass-card rounded-2xl p-3.5 flex items-center justify-between gap-3"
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
      )}

      {/* Community Chat */}
      {section === 'chat' && (
        <div className="rx-glass-card rounded-2xl overflow-hidden flex flex-col max-w-4xl h-[calc(100dvh-205px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-135px)] min-h-[380px]">
          <div className="p-3.5 sm:p-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5">
              <MessageCircle className="w-5 h-5 text-[var(--rx-accent-bright)]" />
              <div>
                <h2 className="font-display text-base font-bold text-white">Community Chat</h2>
                <p className="text-[11px] text-slate-400">
                  Wrap spoilers in <code className="text-slate-200">||spoiler||</code> for tap-to-reveal protection
                </p>
              </div>
            </div>
            {hasMoreChatMessages && (
              <button
                type="button"
                onClick={loadOlderChatMessages}
                className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Load older</span>
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3">
            {orderedChatMessages.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-400">
                No messages yet. Say hello or attach an anime pick below!
              </div>
            ) : (
              orderedChatMessages.map((msg) => {
                const isOwn = msg.uid === user.uid;
                const canDelete = isStaff || isOwn;
                return (
                  <div
                    key={msg.id}
                    className={`rounded-2xl p-3 border space-y-2 ${
                      isOwn
                        ? 'bg-[var(--rx-accent-soft)]/40 border-[var(--rx-accent)]/35 ml-4 sm:ml-10'
                        : 'bg-[var(--rx-bg)]/70 border-white/10 mr-4 sm:mr-10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openPublicProfile(msg.uid)}
                          className="flex items-center gap-2 min-w-0 hover:underline text-left"
                        >
                          {msg.userPhoto ? (
                            <img
                              src={msg.userPhoto}
                              alt={msg.userName}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-6 h-6 rounded-full bg-white/10 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                              {msg.userName.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <span className="text-xs font-bold text-white">{msg.userName}</span>
                        </button>
                        <RoleBadge role={msg.userRole} />
                        {msg.seasonalRank && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/8 border border-white/10 text-[10px] font-semibold text-slate-200">
                            <Award className="w-2.5 h-2.5 text-amber-300" />
                            {msg.seasonalRank}
                            {msg.lifetimeLevel ? ` · Lv.${msg.lifetimeLevel}` : ''}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400">
                          {formatRelativeTime(msg.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setChatReplyTo(msg)}
                          aria-label="Reply to message"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void deleteCommunityMessage(msg.id)}
                            aria-label="Delete message"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {msg.replyPreview && (
                      <div className="rounded-lg bg-black/25 border-l-2 border-[var(--rx-accent)] px-2.5 py-1 text-[11px] text-slate-300 truncate">
                        Replying to: {msg.replyPreview}
                      </div>
                    )}

                    <SpoilerAwareMessageText text={msg.text} />

                    {msg.attachedMedia && (
                      <button
                        type="button"
                        onClick={() => onSelectAnimeId(msg.attachedMedia!.anilistId)}
                        className="w-full sm:w-auto max-w-xs rounded-xl bg-[var(--rx-bg)]/90 border border-white/15 hover:border-[var(--rx-accent)] p-2 flex items-center gap-2.5 text-left"
                      >
                        {msg.attachedMedia.coverImage && (
                          <img
                            src={msg.attachedMedia.coverImage}
                            alt={msg.attachedMedia.title}
                            referrerPolicy="no-referrer"
                            className="w-9 h-12 rounded object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {msg.attachedMedia.title}
                          </div>
                          <div className="text-[10px] text-[var(--rx-accent-text)]">
                            Tap to open {msg.attachedMedia.mediaType === 'MANGA' ? 'Manga' : 'Anime'}
                          </div>
                        </div>
                      </button>
                    )}
                  </div>
                );
              })
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Chat Composer */}
          <form
            onSubmit={(e) => void handleSendChat(e)}
            className="p-3 sm:p-3.5 border-t border-white/10 bg-black/25 space-y-2.5 shrink-0"
          >
            {chatReplyTo && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs text-slate-300">
                <span className="truncate">
                  Replying to <strong className="text-white">{chatReplyTo.userName}</strong>:{' '}
                  {chatReplyTo.text}
                </span>
                <button
                  type="button"
                  onClick={() => setChatReplyTo(null)}
                  className="text-slate-400 hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {chatAttachedMedia && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--rx-accent-soft)]/50 border border-[var(--rx-accent)]/40 px-3 py-1.5 text-xs text-white">
                <span className="truncate font-medium">
                  Attached: {chatAttachedMedia.title}
                </span>
                <button
                  type="button"
                  onClick={() => setChatAttachedMedia(undefined)}
                  className="text-slate-200 hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {chatShowMediaPicker && (
              <div className="rounded-xl bg-[var(--rx-bg)] border border-white/12 p-2.5 space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={chatMediaQuery}
                    onChange={(e) => setChatMediaQuery(e.target.value)}
                    placeholder="Search anime or manga to attach..."
                    className="w-full min-h-[36px] rounded-lg bg-[var(--rx-surface)] border border-white/10 pl-8 pr-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
                {chatMediaMatches.length > 0 && (
                  <div className="divide-y divide-white/8 max-h-40 overflow-y-auto rounded-lg border border-white/10">
                    {chatMediaMatches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setChatAttachedMedia({
                            anilistId: m.id,
                            title: getPreferredTitle(m.title),
                            coverImage:
                              m.coverImage?.large || m.coverImage?.extraLarge || undefined,
                            mediaType: m.type === 'MANGA' ? 'MANGA' : 'ANIME',
                          });
                          setChatShowMediaPicker(false);
                          setChatMediaQuery('');
                          setChatMediaMatches([]);
                        }}
                        className="w-full px-2.5 py-1.5 flex items-center gap-2 text-left hover:bg-white/5"
                      >
                        {m.coverImage?.large && (
                          <img
                            src={m.coverImage.large}
                            alt={getPreferredTitle(m.title)}
                            referrerPolicy="no-referrer"
                            className="w-6 h-8 rounded object-cover shrink-0"
                          />
                        )}
                        <span className="text-xs text-white truncate flex-1">
                          {getPreferredTitle(m.title)}
                        </span>
                        <span className="text-[10px] text-slate-400">{m.type || 'ANIME'}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setChatShowMediaPicker((v) => !v)}
                aria-label="Attach anime or manga card"
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                  chatShowMediaPicker || chatAttachedMedia
                    ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)] text-white'
                    : 'bg-[var(--rx-bg)] border-white/12 text-slate-300 hover:text-white'
                }`}
              >
                <Film className="w-4 h-4" />
                <span className="hidden sm:inline">Attach</span>
              </button>
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Write a message... (use ||text|| for spoilers)"
                maxLength={600}
                className="flex-1 min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
              />
              <button
                type="submit"
                disabled={sendingChat || (!chatText.trim() && !chatAttachedMedia)}
                aria-label="Send message"
                className="rx-pill-cta min-h-[42px] px-4 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </div>
      )}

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
              <div className="flex items-center gap-3.5 min-w-0">
                {selectedFriend.photoURL ? (
                  <img
                    src={selectedFriend.photoURL}
                    alt={selectedFriend.displayName}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-2xl object-cover border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] font-display text-xl font-bold flex items-center justify-center shrink-0">
                    {selectedFriend.displayName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-white truncate">
                      {selectedFriend.displayName}
                    </h3>
                    <RoleBadge role={selectedFriend.role} />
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

              <button
                type="button"
                onClick={() => setSelectedFriend(null)}
                aria-label="Close friend profile"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Top 3x3 Favorites */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Sparkles className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                <span>Top 3x3 Favorites</span>
              </div>
              {Array.isArray(selectedFriend.topFavorites) && selectedFriend.topFavorites.length > 0 ? (
                <div className="grid grid-cols-3 gap-2.5 max-w-md">
                  {selectedFriend.topFavorites.slice(0, 9).map((slot) => (
                    <button
                      type="button"
                      key={slot.anilistId}
                      onClick={() => {
                        setSelectedFriend(null);
                        onSelectAnimeId(slot.anilistId);
                      }}
                      className="group relative aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-white/10 hover:border-[var(--rx-accent)] text-left"
                    >
                      {slot.coverImage ? (
                        <img
                          src={slot.coverImage}
                          alt={slot.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : null}
                      <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent">
                        <div className="text-[10px] font-semibold text-white line-clamp-2">
                          {slot.title}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  {selectedFriend.displayName} hasn&apos;t pinned a Top 3x3 Favorites grid yet.
                </p>
              )}
            </div>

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

      <SubmitLinkModal
        open={submitLinkOpen}
        onClose={() => setSubmitLinkOpen(false)}
      />
    </div>
  );
};
