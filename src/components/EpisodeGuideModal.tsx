import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  Check,
  MessageSquare,
  Star,
} from 'lucide-react';
import {
  buildEpisodeKey,
  MediaComment,
  MediaRatingsDoc,
  UserMediaVoteDoc,
} from '../services/communityRatings';
import {
  EpisodeGuideRemoteEpisode,
  EpisodeGuideSeasonInfo,
  fetchEpisodeGuideMetadata,
  formatEpisodeAirDate,
  formatEpisodeRuntime,
  inferAnimeSeasonNumber,
  resolveBestEpisodeRating,
  ResolvedEpisodeRating,
} from '../services/episodeGuideMeta';
import type {
  AnimeEpisodeInfo,
  EpisodeKind,
  StaffRole,
  StoryArc,
} from '../types/anime';
import {CommunityCommentsSection} from './CommunityCommentsSection';
import {MiniSkeletonLoader} from './MiniSkeletonLoader';

export interface EpisodeGuideSeasonOption {
  seasonNumber: number;
  label: string;
  anilistId?: number;
  episodeCount?: number;
}

interface EpisodeGuideModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  altTitle?: string;
  year?: number | null;
  mediaKey: string;
  isCinema?: boolean;
  tmdbId?: number | null;
  imdbId?: string | null;
  malId?: number | null;
  posterImage?: string;
  bannerImage?: string;
  runtimeMinutes?: number | null;
  totalEpisodes: number;
  seasons: EpisodeGuideSeasonOption[];
  activeSeasonNumber: number;
  onSelectSeason?: (season: EpisodeGuideSeasonOption) => void;
  episodes: AnimeEpisodeInfo[];
  arcs: StoryArc[];
  episodesLoading?: boolean;
  watchedNumbers: number[];
  onToggleWatched: (epNumber: number) => void;
  onMarkArc?: (start: number, end: number) => void;
  aggregate: MediaRatingsDoc;
  userVote: UserMediaVoteDoc;
  localEpisodeRatings?: Record<string, number>;
  onRateEpisode: (epKey: string, rating: number | null) => Promise<void>;
  comments: MediaComment[];
  onCommentsChange: (next: MediaComment[]) => void;
  currentUid?: string | null;
  currentDisplayName: string;
  currentAvatarUrl?: string;
  currentRoleBadge?: StaffRole | '';
  isModerator?: boolean;
  onRequireSignIn?: () => void;
}

type GuideFilter = 'default' | 'highest_rated' | 'canon_only';

function getKindMeta(kind?: EpisodeKind, filler?: boolean): {
  label: string;
  cls: string;
} {
  const resolved: EpisodeKind = kind || (filler ? 'filler' : 'canon');
  if (resolved === 'filler') {
    return {
      label: 'Filler',
      cls: 'bg-rose-500/15 text-rose-300 border border-rose-400/25',
    };
  }
  if (resolved === 'mixed') {
    return {
      label: 'Mixed',
      cls: 'bg-amber-500/15 text-amber-300 border border-amber-400/25',
    };
  }
  if (resolved === 'anime_canon') {
    return {
      label: 'Anime Canon',
      cls: 'bg-sky-500/15 text-sky-300 border border-sky-400/25',
    };
  }
  return {
    label: 'Canon',
    cls: 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25',
  };
}

interface EpisodeRowThumbProps {
  stillUrl: string | null;
  fallbackUrl: string;
  alt: string;
  watched: boolean;
}

const EpisodeRowThumb: React.FC<EpisodeRowThumbProps> = ({
  stillUrl,
  fallbackUrl,
  alt,
  watched,
}) => {
  const [failed, setFailed] = useState(false);
  const usingStill = !failed && Boolean(stillUrl);
  const src = usingStill ? (stillUrl as string) : fallbackUrl;

  return (
    <div
      className={`relative shrink-0 rounded-md overflow-hidden bg-white/[0.05] ${
        usingStill ? 'w-[116px] aspect-video' : 'w-[80px] aspect-[3/4]'
      }`}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => {
            if (!failed && stillUrl) setFailed(true);
          }}
          className={`w-full h-full object-cover object-top transition-opacity ${
            watched ? 'opacity-70' : 'opacity-100'
          }`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[10px] font-mono text-zinc-500">
          No Art
        </div>
      )}
      {watched && (
        <div className="absolute inset-0 bg-black/25 pointer-events-none" />
      )}
    </div>
  );
};

export const EpisodeGuideModal: React.FC<EpisodeGuideModalProps> = ({
  open,
  onClose,
  title,
  altTitle = '',
  year = null,
  mediaKey,
  isCinema = false,
  tmdbId,
  imdbId = null,
  malId = null,
  posterImage = '',
  bannerImage = '',
  runtimeMinutes = null,
  totalEpisodes,
  seasons,
  activeSeasonNumber,
  onSelectSeason,
  episodes,
  arcs,
  episodesLoading = false,
  watchedNumbers,
  onToggleWatched,
  onMarkArc,
  aggregate,
  userVote,
  localEpisodeRatings,
  onRateEpisode,
  comments,
  onCommentsChange,
  currentUid,
  currentDisplayName,
  currentAvatarUrl,
  currentRoleBadge = '',
  isModerator = false,
  onRequireSignIn,
}) => {
  const inferredSeason = useMemo(
    () => (isCinema ? activeSeasonNumber || 1 : Math.max(activeSeasonNumber || 1, inferAnimeSeasonNumber(title, altTitle))),
    [isCinema, activeSeasonNumber, title, altTitle]
  );
  const [filter, setFilter] = useState<GuideFilter>('default');
  const [selectedSeason, setSelectedSeason] = useState<number>(inferredSeason);
  const [remoteMetaMap, setRemoteMetaMap] = useState<Record<number, EpisodeGuideRemoteEpisode>>({});
  const [discoveredSeasons, setDiscoveredSeasons] = useState<EpisodeGuideSeasonInfo[]>([]);
  const [metaLoading, setMetaLoading] = useState(false);
  const [ratingEpKey, setRatingEpKey] = useState<string | null>(null);
  const [savingEpKey, setSavingEpKey] = useState<string | null>(null);
  const [commentEpKey, setCommentEpKey] = useState<string | null>(null);

  useEffect(() => {
    setSelectedSeason(inferredSeason);
    setRemoteMetaMap({});
  }, [inferredSeason, open, mediaKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Fetch cached multi-source episode metadata (TMDB + IMDb/OMDb + Kitsu fallback)
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setMetaLoading(true);
    fetchEpisodeGuideMetadata({
      title,
      altTitle,
      year,
      kind: isCinema ? 'tv' : 'anime',
      tmdbId,
      imdbId,
      malId,
      season: selectedSeason,
      totalEpisodes,
    })
      .then((payload) => {
        if (cancelled || !payload) return;
        const map: Record<number, EpisodeGuideRemoteEpisode> = {};
        for (const ep of payload.episodes || []) {
          if (ep && typeof ep.number === 'number' && ep.number > 0) {
            map[ep.number] = ep;
          }
        }
        setRemoteMetaMap(map);
        if (payload.seasons && payload.seasons.length > 1) {
          setDiscoveredSeasons(payload.seasons);
        }
      })
      .catch(() => {
        if (!cancelled) setRemoteMetaMap({});
      })
      .finally(() => {
        if (!cancelled) setMetaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, title, altTitle, year, isCinema, tmdbId, imdbId, malId, selectedSeason, totalEpisodes]);

  const effectiveSeasons = useMemo<EpisodeGuideSeasonOption[]>(() => {
    if (seasons.length > 1) return seasons;
    if (isCinema && discoveredSeasons.length > 1) {
      return discoveredSeasons.map((s) => ({
        seasonNumber: s.seasonNumber,
        label: s.label,
        episodeCount: s.episodeCount,
      }));
    }
    return seasons.length > 0 ? seasons : [{seasonNumber: 1, label: 'Season 1'}];
  }, [seasons, discoveredSeasons, isCinema]);

  const watchedSet = useMemo(() => new Set(watchedNumbers), [watchedNumbers]);
  const fallbackThumb = posterImage || bannerImage || '';

  const mergedEpisodes = useMemo(() => {
    const remoteNums = Object.keys(remoteMetaMap).map(Number);
    const maxRemote = remoteNums.length > 0 ? Math.max(...remoteNums) : 0;
    const isSequelAnime = !isCinema && (selectedSeason > 1 || inferredSeason > 1);
    // Filter out stale Season 1 local episodes when air year clearly mismatches a sequel's year
    const validLocalEpisodes = episodes.filter((ep) => {
      if (!year || !ep.aired) return true;
      const m = /(\d{4})/.exec(ep.aired);
      if (!m) return true;
      const epYr = Number(m[1]);
      if (isSequelAnime && epYr < year - 1) return false;
      return true;
    });
    const maxLocal =
      validLocalEpisodes.length > 0 ? Math.max(...validLocalEpisodes.map((e) => e.number)) : 0;
    const selectedSeasonObj = effectiveSeasons.find((s) => s.seasonNumber === selectedSeason);
    const seasonTotal =
      isCinema && selectedSeasonObj?.episodeCount
        ? selectedSeasonObj.episodeCount
        : totalEpisodes && totalEpisodes > 0
        ? totalEpisodes
        : maxRemote || selectedSeasonObj?.episodeCount || 0;

    const baseCount =
      isSequelAnime && seasonTotal > 0
        ? Math.max(seasonTotal, maxRemote > 0 && maxRemote <= seasonTotal + 2 ? maxRemote : 0)
        : Math.max(
            selectedSeason === activeSeasonNumber || !isCinema ? maxLocal : 0,
            seasonTotal,
            maxRemote
          );

    const infoByNum = new Map<number, AnimeEpisodeInfo>();
    if (!isCinema || selectedSeason === activeSeasonNumber) {
      for (const ep of validLocalEpisodes) infoByNum.set(ep.number, ep);
    }

    const out: {
      number: number;
      epKey: string;
      title: string;
      overview: string;
      airedLabel: string | null;
      runtimeLabel: string | null;
      stillUrl: string | null;
      kind: EpisodeKind;
      filler: boolean;
      bestRating: ResolvedEpisodeRating | null;
      communityAvg: number;
      communityCount: number;
      userRating: number | null;
      watched: boolean;
      commentCount: number;
    }[] = [];

    for (let n = 1; n <= Math.min(baseCount, 2000); n += 1) {
      const info = infoByNum.get(n);
      const remote = remoteMetaMap[n];
      const epKey = buildEpisodeKey(selectedSeason, n);
      const comm = aggregate.episodes?.[epKey];
      const myScore =
        userVote.episodeRatings?.[epKey] ?? localEpisodeRatings?.[epKey] ?? null;
      const resolvedKind: EpisodeKind =
        info?.kind || (info?.filler ? 'filler' : 'canon');
      const bestRating = resolveBestEpisodeRating({
        imdbRating: remote?.imdbRating ?? null,
        tmdbRating: remote?.tmdbRating ?? null,
        jikanScore: typeof info?.score === 'number' ? info.score : null,
        tvmazeRating: remote?.tvmazeRating ?? null,
      });
      const commentCount = comments.filter((c) => c.episodeKey === epKey).length;
      const runtimeVal = remote?.runtime ?? runtimeMinutes ?? null;

      out.push({
        number: n,
        epKey,
        title: remote?.name || info?.title || `Episode ${n}`,
        overview: (remote?.overview || info?.overview || '').trim(),
        airedLabel: formatEpisodeAirDate(remote?.airDate || info?.aired || null),
        runtimeLabel: formatEpisodeRuntime(runtimeVal),
        stillUrl: remote?.stillUrl || null,
        kind: resolvedKind,
        filler: Boolean(info?.filler || resolvedKind === 'filler'),
        bestRating,
        communityAvg: comm?.avg || 0,
        communityCount: comm?.count || 0,
        userRating: typeof myScore === 'number' ? myScore : null,
        watched: watchedSet.has(n),
        commentCount,
      });
    }
    return out;
  }, [
    episodes,
    remoteMetaMap,
    effectiveSeasons,
    selectedSeason,
    inferredSeason,
    activeSeasonNumber,
    isCinema,
    year,
    totalEpisodes,
    runtimeMinutes,
    aggregate,
    userVote,
    localEpisodeRatings,
    watchedSet,
    comments,
  ]);

  const canonLeftCount = useMemo(() => {
    return mergedEpisodes.filter((ep) => !ep.filler && !ep.watched).length;
  }, [mergedEpisodes]);

  const allCanon = useMemo(() => {
    return (
      !isCinema &&
      mergedEpisodes.length > 0 &&
      mergedEpisodes.every((ep) => !ep.filler && ep.kind === 'canon')
    );
  }, [isCinema, mergedEpisodes]);

  const mainArc = useMemo(() => {
    if (isCinema || !arcs.length) return null;
    return arcs.find((a) => /main|canon/i.test(a.name)) ?? arcs[0];
  }, [isCinema, arcs]);

  const displayedEpisodes = useMemo(() => {
    let list = mergedEpisodes;
    if (filter === 'canon_only') {
      list = list.filter((ep) => !ep.filler);
    }
    if (filter === 'highest_rated') {
      return [...list].sort((a, b) => {
        const scoreA =
          a.bestRating?.score ?? (a.communityCount > 0 ? a.communityAvg : -1);
        const scoreB =
          b.bestRating?.score ?? (b.communityCount > 0 ? b.communityAvg : -1);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return a.number - b.number;
      });
    }
    return list;
  }, [mergedEpisodes, filter]);

  if (!open) return null;

  const handleSelectRating = async (epKey: string, score: number | null) => {
    if (!currentUid) {
      onRequireSignIn?.();
      return;
    }
    setSavingEpKey(epKey);
    try {
      await onRateEpisode(epKey, score);
      setRatingEpKey(null);
    } finally {
      setSavingEpKey(null);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} Episode Guide`}
      className="fixed inset-0 z-[140] rx-opaque-page flex flex-col overflow-hidden"
    >
      {/* Top sticky IMDb-style header */}
      <header className="shrink-0 bg-[var(--bg-base)] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="max-w-4xl mx-auto px-4 pb-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Episode Guide"
              className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-white shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[var(--rx-accent-text)]">
                Episode Guide
              </div>
              <h2 className="font-display text-base font-bold text-white truncate">
                {title}
              </h2>
            </div>
          </div>

          {mainArc && onMarkArc && (
            <button
              type="button"
              onClick={() => onMarkArc(mainArc.start, mainArc.end)}
              className="min-h-[32px] px-3 rounded-full bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)] text-[11px] font-semibold whitespace-nowrap shrink-0 active:scale-[0.97] transition-transform cursor-pointer"
            >
              Mark Main
            </button>
          )}
        </div>

        {/* Underline Season Tabs (hidden automatically when only 1 season) */}
        {effectiveSeasons.length > 1 && (
          <div className="border-b border-white/10">
            <div className="max-w-4xl mx-auto px-4 flex items-center gap-5 overflow-x-auto no-scrollbar">
              {effectiveSeasons.map((season) => {
                const active = season.seasonNumber === selectedSeason;
                return (
                  <button
                    key={`${season.seasonNumber}-${season.anilistId || season.label}`}
                    type="button"
                    onClick={() => {
                      setSelectedSeason(season.seasonNumber);
                      setCommentEpKey(null);
                      setRatingEpKey(null);
                      onSelectSeason?.(season);
                    }}
                    className={`relative py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {season.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--rx-accent)]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Single compact horizontally scrollable control row: Filters · All Canon / Canon Left · Extra Arcs */}
        <div className="border-b border-white/10 bg-[var(--bg-base)]">
          <div className="max-w-4xl mx-auto px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                {id: 'default', label: 'Default'},
                {id: 'highest_rated', label: 'Highest Rated'},
                ...(!isCinema && !allCanon ? [{id: 'canon_only', label: 'Canon Only'}] : []),
              ] as {id: GuideFilter; label: string}[]
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-white text-[#0A0A0F]'
                      : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
            {allCanon ? (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 text-[10px] font-semibold text-emerald-300 whitespace-nowrap shrink-0">
                All Canon
              </span>
            ) : (
              !isCinema &&
              canonLeftCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 text-[10px] font-semibold text-emerald-300 whitespace-nowrap shrink-0 tabular-nums">
                  {canonLeftCount} Canon Left
                </span>
              )
            )}
            {isCinema && (
              <span className="px-2 py-0.5 text-[11px] font-mono text-zinc-500 whitespace-nowrap shrink-0 tabular-nums">
                {displayedEpisodes.length} eps
              </span>
            )}
            {!isCinema && arcs.length > 1 && onMarkArc && (
              <>
                <span aria-hidden="true" className="h-3.5 w-px bg-white/12 mx-0.5 shrink-0" />
                {arcs
                  .filter((arc) => arc !== mainArc)
                  .map((arc) => (
                    <button
                      key={`${arc.name}-${arc.start}-${arc.end}`}
                      type="button"
                      onClick={() => onMarkArc(arc.start, arc.end)}
                      className="min-h-[28px] px-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] font-medium text-zinc-300 hover:text-white whitespace-nowrap shrink-0 transition-colors"
                    >
                      Mark {arc.name.includes(`${arc.start}`) ? arc.name : `${arc.name} (${arc.start}–${arc.end})`}
                    </button>
                  ))}
              </>
            )}
          </div>
        </div>
      </header>

      {/* Flush IMDb-style full-width episode rows separated only by 1px bottom dividers */}
      <main className="flex-1 overflow-y-auto pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="max-w-4xl mx-auto">
          {(episodesLoading || metaLoading) && displayedEpisodes.length === 0 ? (
            <div className="py-12">
              <MiniSkeletonLoader label="Loading episodes…" size={94} />
            </div>
          ) : displayedEpisodes.length === 0 ? (
            <div className="px-4 py-16 text-center text-xs text-zinc-400">
              No episodes match this filter yet.
            </div>
          ) : (
            displayedEpisodes.map((ep) => {
              const badge = getKindMeta(ep.kind, ep.filler);
              const isRatingOpen = ratingEpKey === ep.epKey;
              const isCommentsOpen = commentEpKey === ep.epKey;

              return (
                <article
                  key={ep.epKey}
                  className="px-4 py-3.5 border-b border-white/10"
                >
                  <div className="flex items-start gap-3">
                    {/* LEFT: Episode thumbnail (~92px wide, aspect-[3/4], rounded-md) */}
                    <EpisodeRowThumb
                      stillUrl={ep.stillUrl}
                      fallbackUrl={fallbackThumb}
                      alt={`${title} Episode ${ep.number}`}
                      watched={ep.watched}
                    />

                    {/* RIGHT: Title, compact inline metadata line, clean 2-3 line synopsis, inline actions */}
                    <div className="min-w-0 flex-1 space-y-1">
                      {/* Top line: 1. Episode Title + watched circle far right */}
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[14px] font-bold text-white leading-snug min-w-0 flex-1">
                          <span className="tabular-nums">{ep.number}. </span>
                          <span>{ep.title}</span>
                        </h3>

                        <button
                          type="button"
                          onClick={() => onToggleWatched(ep.number)}
                          aria-label={
                            ep.watched
                              ? `Mark episode ${ep.number} unwatched`
                              : `Mark episode ${ep.number} watched`
                          }
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            ep.watched
                              ? 'bg-emerald-500 text-black'
                              : 'border border-white/30 text-transparent hover:border-white/60 hover:text-zinc-400'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                        </button>
                      </div>

                      {/* Inline metadata line: only non-empty rating, non-standard episode badges, date & runtime */}
                      <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[10.5px] text-zinc-400 leading-tight empty:hidden">
                        {ep.bestRating && (
                          <span
                            className="inline-flex items-center gap-0.5 text-amber-400 font-semibold tabular-nums whitespace-nowrap"
                            title={`${ep.bestRating.label} rating`}
                          >
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                            <span>{ep.bestRating.score.toFixed(1)}</span>
                            <span className="hidden sm:inline text-[9.5px] font-normal text-zinc-500 ml-0.5">
                              {ep.bestRating.label}
                            </span>
                          </span>
                        )}

                        {!isCinema && !allCanon && (ep.filler || ep.kind !== 'canon') && (
                          <span
                            className={`inline-flex items-center px-1.5 py-[1px] rounded text-[9.5px] font-semibold leading-tight whitespace-nowrap ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        )}

                        {ep.communityCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-sky-300 font-semibold tabular-nums whitespace-nowrap">
                            <Star className="w-2.5 h-2.5 fill-sky-300 text-sky-300 shrink-0" />
                            <span>{ep.communityAvg.toFixed(1)}</span>
                            <span className="hidden sm:inline text-[9.5px] font-normal text-sky-300/70 ml-0.5">
                              Ryuxy
                            </span>
                          </span>
                        )}

                        {ep.airedLabel && (
                          <span className="whitespace-nowrap">{ep.airedLabel}</span>
                        )}

                        {ep.runtimeLabel && (
                          <span className="whitespace-nowrap">{ep.runtimeLabel}</span>
                        )}
                      </div>

                      {/* Clean 2-3 line description directly visible (no spoiler blur inside Episode Guide) */}
                      {ep.overview ? (
                        <p className="text-[12px] text-zinc-300 leading-relaxed line-clamp-3 pt-0.5">
                          {ep.overview}
                        </p>
                      ) : metaLoading ? (
                        <div className="space-y-1.5 pt-1" aria-hidden="true">
                          <div className="h-2.5 w-full rounded rx-skeleton" />
                          <div className="h-2.5 w-4/5 rounded rx-skeleton" />
                        </div>
                      ) : (
                        <p className="text-[11px] text-zinc-500 italic pt-0.5">
                          No episode synopsis available.
                        </p>
                      )}

                      {/* Bottom line: subtle inline Rate & Discuss + Your Rating indicator */}
                      <div className="flex items-center flex-wrap gap-x-3 gap-y-1 pt-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setRatingEpKey((prev) => (prev === ep.epKey ? null : ep.epKey))
                          }
                          className={`inline-flex items-center gap-1 text-[11.5px] font-semibold transition-colors ${
                            ep.userRating !== null
                              ? 'text-emerald-300 hover:text-emerald-200'
                              : 'text-zinc-300 hover:text-white'
                          }`}
                        >
                          {ep.userRating !== null ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Your Rating: {ep.userRating}/10</span>
                            </>
                          ) : (
                            <>
                              <Star className="w-3 h-3" />
                              <span>Rate</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setCommentEpKey((prev) => (prev === ep.epKey ? null : ep.epKey))
                          }
                          className={`inline-flex items-center gap-1 text-[11.5px] font-semibold transition-colors ${
                            isCommentsOpen
                              ? 'text-[var(--rx-accent-text)]'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>{ep.commentCount > 0 ? ep.commentCount : 'Discuss'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Inline 1-10 episode rating selector */}
                  {isRatingOpen && (
                    <div className="mt-3 pt-2.5 border-t border-white/[0.07] space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-zinc-400">
                        <span>Rate Episode {ep.number} (1–10)</span>
                        {ep.userRating === null && (
                          <span className="text-emerald-300 font-semibold">+25 XP first time</span>
                        )}
                      </div>
                      <div className="grid grid-cols-10 gap-1">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                          const selected = ep.userRating === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              disabled={savingEpKey === ep.epKey}
                              onClick={() => void handleSelectRating(ep.epKey, val)}
                              className={`min-h-[32px] rounded-md text-xs font-mono font-bold transition-colors ${
                                selected
                                  ? 'bg-[var(--rx-accent)] text-white'
                                  : 'bg-white/[0.07] text-zinc-200 hover:bg-white/[0.15]'
                              }`}
                            >
                              {val}
                            </button>
                          );
                        })}
                      </div>
                      {ep.userRating !== null && (
                        <button
                          type="button"
                          disabled={savingEpKey === ep.epKey}
                          onClick={() => void handleSelectRating(ep.epKey, null)}
                          className="text-[10.5px] text-zinc-400 hover:text-rose-300"
                        >
                          Clear rating
                        </button>
                      )}
                    </div>
                  )}

                  {/* Inline per-episode comments */}
                  {isCommentsOpen && (
                    <div className="mt-3 pt-2.5 border-t border-white/[0.07]">
                      <CommunityCommentsSection
                        mediaKey={mediaKey}
                        comments={comments}
                        onCommentsChange={onCommentsChange}
                        currentUid={currentUid}
                        currentDisplayName={currentDisplayName}
                        currentAvatarUrl={currentAvatarUrl}
                        currentRoleBadge={currentRoleBadge}
                        isModerator={isModerator}
                        episodeKeyFilter={ep.epKey}
                        episodeLabel={`Ep ${ep.number}`}
                        onRequireSignIn={onRequireSignIn}
                        compact
                      />
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </main>
    </div>,
    document.body
  );
};
