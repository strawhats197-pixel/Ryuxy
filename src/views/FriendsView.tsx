import React, {useEffect, useMemo, useState} from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  HeartHandshake,
  MessageSquarePlus,
  Plus,
  Search,
  Send,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Users,
  Vote,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {getPreferredTitle, searchAnime} from '../services/anilist';
import {
  ActivityItem,
  AnimeMedia,
  FriendProfile,
  GroupWatchlistEntry,
  WatchPollOption,
} from '../types/anime';

interface FriendsViewProps {
  onSelectAnimeId: (id: number) => void;
}

const ACTION_TEXT: Record<ActivityItem['actionType'], string> = {
  started: 'started tracking',
  completed: 'completed',
  rated: 'rated',
  must_watch: 'tagged Must Watch',
  updated: 'updated',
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

export const FriendsView: React.FC<FriendsViewProps> = ({onSelectAnimeId}) => {
  const {
    user,
    isAdmin,
    watchlist,
    watchlistArray,
    groupWatchlist,
    friendProfiles,
    activities,
    requests,
    polls,
    pollVotes,
    preferences,
    requestSignIn,
    submitAnimeRequest,
    toggleRequestStatus,
    deleteAnimeRequest,
    createPoll,
    votePoll,
    deletePoll,
  } = useVault();

  const [section, setSection] = useState<'feed' | 'leaderboard' | 'polls' | 'requests'>('feed');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [selectedFriend, setSelectedFriend] = useState<FriendProfile | null>(null);

  // Requests state
  const [reqSearch, setReqSearch] = useState('');
  const [reqMatches, setReqMatches] = useState<AnimeMedia[]>([]);
  const [selectedAnime, setSelectedAnime] = useState<AnimeMedia | null>(null);
  const [reqNote, setReqNote] = useState('Need Telegram 1080p Dual / Hindi Dub link');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqSuccess, setReqSuccess] = useState('');

  // Polls creator state
  const [pollQuestion, setPollQuestion] = useState('What should we watch together this weekend?');
  const [pollSearch, setPollSearch] = useState('');
  const [pollSearchResults, setPollSearchResults] = useState<AnimeMedia[]>([]);
  const [pollOptions, setPollOptions] = useState<WatchPollOption[]>([]);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [pollError, setPollError] = useState('');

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

  if (!user) {
    return (
      <div className="rounded-3xl bg-[var(--rx-surface)]/85 border border-white/10 p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4 my-6">
        <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
          <Users className="w-7 h-7" />
        </div>
        <h2 className="font-display text-xl font-bold text-white">Join Your Friend Group</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Sign in with your Google account to see what friends are watching, compare Taste Match %, vote on Watch-Together Polls, and request Telegram uploads.
        </p>
        <button
          onClick={() =>
            requestSignIn('Sign in with Google to view the friend group feed, polls, and leaderboard.')
          }
          className="min-h-[48px] px-6 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white font-semibold text-sm inline-flex items-center justify-center transition-colors"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Sub-navigation tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-2xl">
        <button
          onClick={() => setSection('feed')}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            section === 'feed'
              ? 'bg-[var(--rx-accent)] text-white'
              : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
          }`}
        >
          <Flame className="w-4 h-4 shrink-0" />
          <span>Activity</span>
        </button>
        <button
          onClick={() => setSection('leaderboard')}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            section === 'leaderboard'
              ? 'bg-[var(--rx-accent)] text-white'
              : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
          }`}
        >
          <Trophy className="w-4 h-4 shrink-0" />
          <span>Squad &amp; Match</span>
        </button>
        <button
          onClick={() => setSection('polls')}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            section === 'polls'
              ? 'bg-[var(--rx-accent)] text-white'
              : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
          }`}
        >
          <Vote className="w-4 h-4 shrink-0" />
          <span>Polls ({polls.length})</span>
        </button>
        <button
          onClick={() => setSection('requests')}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            section === 'requests'
              ? 'bg-[var(--rx-secondary)] text-white'
              : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
          }`}
        >
          <MessageSquarePlus className="w-4 h-4 shrink-0" />
          <span>Requests ({requests.filter((r) => r.status === 'Pending').length})</span>
        </button>
      </div>

      {/* Activity Feed */}
      {section === 'feed' && (
        <div className="space-y-3">
          {activities.length === 0 ? (
            <div className="rounded-2xl bg-[var(--rx-surface)]/70 border border-white/8 p-8 text-center space-y-2">
              <h3 className="font-display text-base font-semibold text-white">No group activity yet</h3>
              <p className="text-xs text-slate-400">
                Open any anime or manga and click &ldquo;Save &amp; Share&rdquo; to post a rating or recommendation to your friends.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {activities.map((item) => {
                const key = item.id || `${item.uid}-${item.anilistId}`;
                const blurNote = preferences.spoilerProtection && !revealedIds[key];

                return (
                  <div
                    key={key}
                    className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-4 flex gap-3.5 items-start"
                  >
                    <button
                      onClick={() => onSelectAnimeId(item.anilistId)}
                      className="w-16 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0"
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
                          <span className="text-xs font-semibold text-white truncate">
                            {item.userName}
                          </span>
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

                      {(item.rating || item.mustWatch) && (
                        <div className="flex items-center gap-3 text-xs tabular-nums">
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

                      {item.note && (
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
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Squad Leaderboard & Taste Match */}
      {section === 'leaderboard' && (
        <div className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/8 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Squad Leaderboard &amp; Taste Match
              </h2>
              <p className="text-xs text-slate-400">
                Tap any friend to view their profile, mood, 3x3 favorites &amp; 9+ picks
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
                return (
                  <button
                    type="button"
                    key={fp.uid}
                    onClick={() => setSelectedFriend(fp)}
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
                          {fp.username && (
                            <span className="text-[11px] font-mono text-slate-400">
                              @{fp.username}
                            </span>
                          )}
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
                          {fp.mood && (
                            <span className="text-[11px] text-slate-300 truncate max-w-[180px]">
                              · {fp.mood}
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

      {/* Group Watch-Together Polls */}
      {section === 'polls' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleCreatePoll(e)}
            className="lg:col-span-5 rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-4 sm:p-5 space-y-4"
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
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pollSearch}
                    onChange={(e) => setPollSearch(e.target.value)}
                    placeholder="Search AniList to add option..."
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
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
              className="min-h-[44px] w-full rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <BarChart3 className="w-4 h-4" />
              <span>{creatingPoll ? 'Publishing...' : 'Publish Poll'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3.5">
            <h2 className="font-display text-base font-semibold text-white">Active Squad Polls</h2>
            {polls.length === 0 ? (
              <div className="rounded-2xl bg-[var(--rx-surface)]/65 border border-white/8 p-8 text-center text-xs text-slate-400">
                No polls yet. Pick 2–4 anime on the left to ask your squad what to watch!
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
                    className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-4 sm:p-5 space-y-3.5"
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
            className="lg:col-span-5 rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-4 sm:p-5 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-white">
                Request Telegram Upload
              </h2>
              <p className="text-xs text-slate-400">
                Search an anime to request a Telegram channel link or mirror.
              </p>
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
              <div className="rounded-2xl bg-[var(--rx-surface)]/65 border border-white/8 p-8 text-center text-xs text-slate-400">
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
                      className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          onClick={() => onSelectAnimeId(req.anilistId)}
                          className="w-12 aspect-[3/4] rounded-lg overflow-hidden bg-[var(--rx-bg)] shrink-0"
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
                            <span>by {req.userName}</span>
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

      {/* Friend Profile & Top 3x3 Favorites Modal */}
      {selectedFriend && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm p-4 flex items-center justify-center overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={selectedFriend.displayName}
        >
          <div className="w-full max-w-2xl rounded-3xl bg-[var(--rx-surface)] border border-white/15 p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto">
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
              {selectedFriend.topFavorites && selectedFriend.topFavorites.length > 0 ? (
                <div className="grid grid-cols-3 gap-2.5 max-w-md">
                  {selectedFriend.topFavorites.slice(0, 9).map((slot) => (
                    <button
                      type="button"
                      key={slot.anilistId}
                      onClick={() => {
                        setSelectedFriend(null);
                        onSelectAnimeId(slot.anilistId);
                      }}
                      className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-white/10 hover:border-[var(--rx-accent)] text-left"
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
        </div>
      )}
    </div>
  );
};
