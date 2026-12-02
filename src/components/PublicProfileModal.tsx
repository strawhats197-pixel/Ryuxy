import React, {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Check,
  Clock,
  Copy,
  Flame,
  Heart,
  Sparkles,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {computeLifetimeLevel, computeSeasonalRank} from '../services/appMeta';
import {ContentMix, GroupWatchlistEntry, WatchlistEntry} from '../types/anime';
import {AstralRankBadge} from './AstralRankBadge';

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
    myFriendUids,
    incomingFriendRequests,
    outgoingFriendRequests,
    sendFriendRequest,
    acceptFriendRequest,
    removeFriend,
    requestSignIn,
  } = useVault();

  const [busyAction, setBusyAction] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [shelfFilter, setShelfFilter] = useState<'all' | 'watching' | 'completed'>('all');

  const profile = useMemo(
    () =>
      publicProfileUid ? friendProfiles.find((p) => p.uid === publicProfileUid) ?? null : null,
    [friendProfiles, publicProfileUid]
  );

  const userEntries = useMemo(() => {
    if (!publicProfileUid) return [];
    return groupWatchlist.filter((e) => e.uid === publicProfileUid);
  }, [groupWatchlist, publicProfileUid]);

  const filteredEntries = useMemo(() => {
    if (shelfFilter === 'all') return userEntries;
    return userEntries.filter((e) => e.status === shelfFilter);
  }, [userEntries, shelfFilter]);

  const tasteMatch = useMemo(() => {
    if (!publicProfileUid || publicProfileUid === user?.uid) return null;
    return computeTasteMatchScore(watchlist, userEntries);
  }, [publicProfileUid, user?.uid, watchlist, userEntries]);

  const contentMix = useMemo<ContentMix>(() => {
    if (profile?.contentMix && profile.contentMix.totalTracked > 0) {
      return profile.contentMix;
    }
    return deriveContentMixFromGroup(userEntries);
  }, [profile?.contentMix, userEntries]);

  if (!publicProfileUid) return null;

  const isSelf = user?.uid === publicProfileUid;
  const isFriend = myFriendUids.includes(publicProfileUid);
  const incomingReq = incomingFriendRequests.find((r) => r.fromUid === publicProfileUid) ?? null;
  const outgoingReq = outgoingFriendRequests.find((r) => r.toUid === publicProfileUid) ?? null;

  const seasonalRank = computeSeasonalRank(profile?.seasonalXP ?? 0);
  const lifetimeInfo = computeLifetimeLevel(profile?.lifetimeXP ?? 0);
  const trophies = Array.isArray(profile?.pastSeasonTrophies)
    ? profile!.pastSeasonTrophies.slice(-6)
    : [];
  const topFavs = Array.isArray(profile?.topFavorites) ? profile!.topFavorites.slice(0, 9) : [];
  const chaptersCount = userEntries
    .filter((e) => e.mediaType === 'MANGA' || e.format === 'MANGA' || e.format === 'NOVEL' || e.format === 'ONE_SHOT')
    .reduce((sum, e) => sum + (e.episodesWatched || 0), 0);

  const displayName = profile?.displayName || userEntries[0]?.userName || 'Ryuxy Member';
  const friendCodeLabel = profile?.friendCode || `RYX-${publicProfileUid.slice(0, 4).toUpperCase()}`;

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
    if (!profile || isSelf) return;
    setBusyAction(true);
    try {
      if (isFriend) {
        await removeFriend(profile.uid);
      } else if (incomingReq) {
        await acceptFriendRequest(incomingReq);
      } else if (!outgoingReq) {
        await sendFriendRequest(profile);
      }
    } finally {
      setBusyAction(false);
    }
  };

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
        className="w-full max-w-md sm:max-w-lg rounded-2xl bg-[var(--rx-surface)] border border-white/15 shadow-2xl max-h-[82dvh] overflow-y-auto no-scrollbar"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-3.5 bg-[var(--rx-surface)]/95 backdrop-blur-md border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <AstralRankBadge rank={seasonalRank.rank} color={seasonalRank.color} size="sm" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                {displayName}
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-slate-400">
                {profile?.username && <span className="truncate">@{profile.username}</span>}
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="inline-flex items-center gap-1 font-mono text-[var(--rx-accent-text)] hover:underline"
                >
                  <span>{friendCodeLabel}</span>
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={closePublicProfile}
            aria-label="Close profile modal"
            className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Identity & Actions */}
          <div className="flex items-start gap-3.5">
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-2xl object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 flex items-center justify-center text-xl font-bold text-white shrink-0">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="px-2 py-0.5 rounded-lg text-[10px] font-bold border border-white/10 bg-white/5"
                  style={{color: seasonalRank.color}}
                >
                  {seasonalRank.rank} · Lv.{lifetimeInfo.level}
                </span>
                {(profile?.dailyStreak ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-500/15 border border-orange-400/30 text-[10px] font-bold text-orange-200">
                    <Flame className="w-3 h-3" />
                    {profile!.dailyStreak}d
                  </span>
                )}
                {tasteMatch !== null && tasteMatch > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-200">
                    <Heart className="w-3 h-3" />
                    {tasteMatch}% Match
                  </span>
                )}
              </div>

              {profile?.mood && (
                <p className="text-xs text-slate-300 italic truncate">“{profile.mood}”</p>
              )}
              {profile?.favoriteCharacter && (
                <p className="text-[11px] text-slate-400 truncate">
                  Fav Character: <span className="text-slate-200 font-medium">{profile.favoriteCharacter}</span>
                </p>
              )}

              {!isSelf && profile && (
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={busyAction || Boolean(outgoingReq)}
                    onClick={() => void handleFriendAction()}
                    className={`min-h-[34px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-65 ${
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
                        <span>Accept Request</span>
                      </>
                    ) : outgoingReq ? (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>Request Pending</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Add Friend</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-4 gap-2">
            <div className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/8 p-2.5 text-center">
              <div className="font-mono text-sm sm:text-base font-bold text-white tabular-nums">
                {profile?.episodesWatched ?? 0}
              </div>
              <div className="text-[10px] text-slate-400">Episodes</div>
            </div>
            <div className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/8 p-2.5 text-center">
              <div className="font-mono text-sm sm:text-base font-bold text-[var(--rx-accent-text)] tabular-nums">
                {chaptersCount}
              </div>
              <div className="text-[10px] text-slate-400">Chapters</div>
            </div>
            <div className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/8 p-2.5 text-center">
              <div className="font-mono text-sm sm:text-base font-bold text-white tabular-nums">
                {profile?.moviesWatched ?? 0}
              </div>
              <div className="text-[10px] text-slate-400">Movies</div>
            </div>
            <div className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/8 p-2.5 text-center">
              <div className="font-mono text-sm sm:text-base font-bold text-emerald-300 tabular-nums">
                {profile?.completedCount ?? 0}
              </div>
              <div className="text-[10px] text-slate-400">Completed</div>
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

          {/* Content Mix Breakdown */}
          {contentMix.totalTracked > 0 &&
            (() => {
              const total = contentMix.totalTracked;
              const cinemaPct =
                typeof contentMix.cinemaPct === 'number'
                  ? contentMix.cinemaPct
                  : Math.min(
                      100,
                      (contentMix.moviePct ?? 0) +
                        (contentMix.seriesPct ?? 0) +
                        (contentMix.kdramaPct ?? 0)
                    );
              const animeCount =
                contentMix.animeCount ?? Math.round((contentMix.animePct / 100) * total);
              const mangaCount =
                contentMix.mangaCount ?? Math.round((contentMix.mangaPct / 100) * total);
              const cinemaCount =
                contentMix.cinemaCount ?? Math.round((cinemaPct / 100) * total);
              const segments = [
                {
                  key: 'anime',
                  label: 'Anime',
                  pct: contentMix.animePct,
                  count: animeCount,
                  colorClass: 'bg-rose-500',
                },
                {
                  key: 'manga',
                  label: 'Manga',
                  pct: contentMix.mangaPct,
                  count: mangaCount,
                  colorClass: 'bg-violet-500',
                },
                {
                  key: 'cinema',
                  label: 'Cinema',
                  pct: cinemaPct,
                  count: cinemaCount,
                  colorClass: 'bg-cyan-400',
                },
              ].filter((s) => s.pct > 0 || s.count > 0);

              return (
                <div className="rounded-xl bg-[var(--rx-bg)]/75 border border-white/8 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold uppercase tracking-wider text-slate-400">
                      Content Mix Breakdown
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {contentMix.totalTracked} tracked
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 h-2.5 w-full">
                    {segments.map((seg) => (
                      <div
                        key={seg.key}
                        style={{width: `${Math.max(seg.pct, 4)}%`}}
                        className={`h-full rounded-full transition-all duration-300 ${seg.colorClass}`}
                        title={`${seg.label} ${seg.pct}% (${seg.count})`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-medium text-slate-200 tabular-nums">
                    {segments.map((seg) => (
                      <span
                        key={seg.key}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10"
                      >
                        <span className={`w-2 h-2 rounded-full ${seg.colorClass}`} />
                        <span>
                          {seg.label} {seg.pct}% • {seg.count}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}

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

          {/* Public Watchlist / Progress */}
          <div className="space-y-2.5">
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
                {filteredEntries.slice(0, 35).map((item) => (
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
                      <div className="text-xs font-semibold text-white truncate">{item.title}</div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-2 mt-0.5">
                        <span className="capitalize">{item.status.replace('_', ' ')}</span>
                        <span>·</span>
                        <span className="font-mono">
                          {item.mediaType === 'MANGA' ? `Ch ${item.episodesWatched}` : `Ep ${item.episodesWatched}`}
                        </span>
                        {typeof item.rating === 'number' && (
                          <>
                            <span>·</span>
                            <span className="text-amber-300 font-semibold">★ {item.rating}/10</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
