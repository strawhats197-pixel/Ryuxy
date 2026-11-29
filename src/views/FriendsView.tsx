import React, {useEffect, useState} from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  MessageSquarePlus,
  Search,
  Send,
  Star,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {getPreferredTitle, searchAnime} from '../services/anilist';
import {ActivityItem, AnimeMedia} from '../types/anime';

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

export const FriendsView: React.FC<FriendsViewProps> = ({onSelectAnimeId}) => {
  const {
    user,
    isAdmin,
    friendProfiles,
    activities,
    requests,
    preferences,
    requestSignIn,
    submitAnimeRequest,
    toggleRequestStatus,
    deleteAnimeRequest,
  } = useVault();

  const [section, setSection] = useState<'feed' | 'leaderboard' | 'requests'>('feed');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const [reqSearch, setReqSearch] = useState('');
  const [reqMatches, setReqMatches] = useState<AnimeMedia[]>([]);
  const [selectedAnime, setSelectedAnime] = useState<AnimeMedia | null>(null);
  const [reqNote, setReqNote] = useState('Need Telegram 1080p Dual / Hindi Dub link');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqSuccess, setReqSuccess] = useState('');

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

  if (!user) {
    return (
      <div className="rounded-3xl bg-[var(--rx-surface)]/85 border border-white/10 p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4 my-6">
        <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
          <Users className="w-7 h-7" />
        </div>
        <h2 className="font-display text-xl font-bold text-white">Join Your Friend Group</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Sign in with your Google account to see what friends are watching, climb the group episode leaderboard, and request Telegram uploads.
        </p>
        <button
          onClick={() =>
            requestSignIn('Sign in with Google to view the friend group feed, leaderboard, and request box.')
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
      <div className="grid grid-cols-3 gap-2 max-w-xl">
        <button
          onClick={() => setSection('feed')}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
            section === 'feed'
              ? 'bg-[var(--rx-accent)] text-white'
              : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
          }`}
        >
          <Flame className="w-4 h-4" />
          <span>Activity</span>
        </button>
        <button
          onClick={() => setSection('leaderboard')}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
            section === 'leaderboard'
              ? 'bg-[var(--rx-accent)] text-white'
              : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>Leaderboard</span>
        </button>
        <button
          onClick={() => setSection('requests')}
          className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
            section === 'requests'
              ? 'bg-[var(--rx-secondary)] text-white'
              : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
          }`}
        >
          <MessageSquarePlus className="w-4 h-4" />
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

      {/* Leaderboard */}
      {section === 'leaderboard' && (
        <div className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/8 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Group Leaderboard
              </h2>
              <p className="text-xs text-slate-400">
                Ranked by total episodes, chapters &amp; movies tracked
              </p>
            </div>
            <Trophy className="w-5 h-5 text-amber-300" />
          </div>

          {friendProfiles.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Watch episodes or mark movies complete to appear on the group leaderboard.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {friendProfiles.map((fp, idx) => (
                <div
                  key={fp.uid}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`font-mono text-sm font-bold w-6 text-center tabular-nums ${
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
                        className="w-9 h-9 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-sm font-bold flex items-center justify-center shrink-0">
                        {fp.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {fp.displayName}
                        {fp.uid === user.uid && (
                          <span className="ml-2 text-xs font-normal text-[var(--rx-accent-bright)]">
                            (You)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 tabular-nums">
                        {fp.completedCount} completed titles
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
                </div>
              ))}
            </div>
          )}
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
    </div>
  );
};
