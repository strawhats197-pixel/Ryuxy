import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  BookmarkCheck,
  Check,
  ChevronDown,
  Globe,
  Headphones,
  Plus,
  Subtitles,
  Trash2,
} from 'lucide-react';
import {MediaPosterImage} from './MediaPosterImage';
import {findWatchlistEntryForMedia, useVault} from '../context/VaultContext';
import {
  formatAniListDate,
  getOriginLabel,
  getPreferredTitle,
  isMangaMedia,
  resolveKnownEpisodeCount,
} from '../services/anilist';
import {useResolvedImdbRating} from '../hooks/useResolvedImdbRating';
import {useAnimeAudioCounts} from '../services/dubMetadata';
import {
  getConciseMediaStatusLabel,
  isBookMedia,
  isStrictlyUnreleasedMedia,
  stripCinemaTrailingYear,
} from '../services/mediaUtils';
import {deriveLinkAudioTracks} from '../services/sheets';
import {isCinemaMedia} from '../services/tmdb';
import {AnimeMedia, WatchStatus} from '../types/anime';

export interface CardBadgePrefs {
  showImdb?: boolean;
  showSeasons?: boolean;
  showAudio?: boolean;
}

interface AnimeCardProps {
  anime: AnimeMedia;
  onSelect: (anime: AnimeMedia) => void;
  subtitleOverride?: string;
  density?: '2col' | '3col' | 'detailed';
  badgePrefs?: CardBadgePrefs;
  seasonsCount?: number;
}

const ANIME_STATUS_LABEL: Record<WatchStatus, string> = {
  watching: 'Watching',
  watch_later: 'Watch Later',
  completed: 'Completed',
  dropped: 'Dropped',
};

const MANGA_STATUS_LABEL: Record<WatchStatus, string> = {
  watching: 'Reading',
  watch_later: 'Read Later',
  completed: 'Completed',
  dropped: 'Dropped',
};

const STATUS_PILL_STYLE: Record<WatchStatus, string> = {
  watching: 'bg-sky-500/80 border-sky-300/60 text-white',
  watch_later: 'bg-amber-500/85 border-amber-300/60 text-black',
  completed: 'bg-emerald-500/80 border-emerald-300/60 text-white',
  dropped: 'bg-rose-500/80 border-rose-300/60 text-white',
};

const STATUS_ORDER: WatchStatus[] = ['watching', 'watch_later', 'completed', 'dropped'];

type AudioTrackKind = 'sub' | 'eng' | 'hindi';

interface GroupedAudioBadge {
  count: number | null;
  tracks: AudioTrackKind[];
}

function buildGroupedAudioPills(counts: {
  sub: number;
  hasEng?: boolean;
  eng: number;
  hasHindi: boolean;
  hindi: number;
}): GroupedAudioBadge[] {
  const entries: {kind: AudioTrackKind; count: number}[] = [];
  if (counts.sub > 0) entries.push({kind: 'sub', count: counts.sub});
  if (counts.eng > 0) entries.push({kind: 'eng', count: counts.eng});
  if (counts.hasHindi && counts.hindi > 0) entries.push({kind: 'hindi', count: counts.hindi});

  const groups: GroupedAudioBadge[] = [];
  for (const entry of entries) {
    const existing = groups.find((g) => g.count === entry.count);
    if (existing) {
      existing.tracks.push(entry.kind);
    } else {
      groups.push({count: entry.count, tracks: [entry.kind]});
    }
  }
  if (counts.hasEng && counts.eng <= 0) {
    groups.push({count: null, tracks: ['eng']});
  }
  if (counts.hasHindi && counts.hindi <= 0) {
    groups.push({count: null, tracks: ['hindi']});
  }
  return groups;
}

const AnimeCardInner: React.FC<AnimeCardProps> = ({
  anime,
  onSelect,
  subtitleOverride,
  density = '2col',
  badgePrefs,
  seasonsCount,
}) => {
  const {watchlist, preferences, directLinks, upsertWatchlist, removeFromWatchlist} = useVault();
  const [optimisticAdded, setOptimisticAdded] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const showImdb = badgePrefs?.showImdb !== false;
  const showSeasons = badgePrefs?.showSeasons !== false;
  const showAudio = badgePrefs?.showAudio !== false;

  const isBook = isBookMedia(anime);
  const isManga = !isBook && isMangaMedia(anime);
  const isCinema = !isBook && isCinemaMedia(anime);
  const rawTitle = getPreferredTitle(anime.title);
  const title = isCinema ? stripCinemaTrailingYear(rawTitle) : rawTitle;
  // Prefer medium-sized card thumbnails for fast grid rendering & low memory use
  const coverUrl = preferences.dataSaver
    ? anime.coverImage?.large || anime.coverImage?.extraLarge || ''
    : anime.coverImage?.extraLarge || anime.coverImage?.large || '';
  const tracked = useMemo(() => findWatchlistEntryForMedia(watchlist, anime), [watchlist, anime]);

  const hasSavedHindiLink = Boolean(
    directLinks?.some((l) => {
      const matchesTitle =
        l.exactSeasonOnly === true
          ? (l.targetAnilistId || l.anilistId) === anime.id
          : l.anilistId === anime.id || l.targetAnilistId === anime.id;
      if (!matchesTitle) return false;
      const tracks = deriveLinkAudioTracks(l);
      return l.languageCategory === 'hindi_dub' || tracks.includes('hindi_dub');
    })
  );

  const unreleased = isStrictlyUnreleasedMedia(anime);
  const effectiveSeasons = seasonsCount ?? anime.seasonsCount ?? 0;
  const resolvedRating = useResolvedImdbRating(
    anime,
    showImdb && !isManga && !isBook && !unreleased
  );
  const unreleasedFallbackScore =
    unreleased && typeof anime.averageScore === 'number' && anime.averageScore > 0
      ? Math.round((anime.averageScore / 10) * 10) / 10
      : null;
  const displayScoreNum = unreleased
    ? unreleasedFallbackScore
    : resolvedRating?.rating ??
      (typeof anime.imdbRating === 'number' && anime.imdbRating > 0 && anime.ratingSource !== 'tmdb'
        ? anime.imdbRating
        : isCinema && typeof anime.tmdbRating === 'number' && anime.tmdbRating > 0
        ? anime.tmdbRating
        : null);
  const displaySource = unreleased
    ? unreleasedFallbackScore !== null
      ? 'mal'
      : null
    : resolvedRating?.source ??
      (typeof anime.imdbRating === 'number' && anime.imdbRating > 0 && anime.ratingSource !== 'tmdb'
        ? 'imdb'
        : isCinema && typeof anime.tmdbRating === 'number' && anime.tmdbRating > 0
        ? 'tmdb'
        : null);
  const ratingBadgeLabel =
    displayScoreNum !== null
      ? displaySource === 'imdb'
        ? `★ ${displayScoreNum.toFixed(1)} IMDb`
        : displaySource === 'tmdb'
        ? `★ ${displayScoreNum.toFixed(1)} TMDB`
        : `★ ${displayScoreNum.toFixed(1)}`
      : null;
  const scoreText = isBook
    ? null
    : isManga
    ? !unreleased && anime.averageScore
      ? `★ ${(anime.averageScore / 10).toFixed(1)}`
      : null
    : ratingBadgeLabel;

  const audioCounts = useAnimeAudioCounts(anime, directLinks, showAudio && !isBook && !unreleased);

  useEffect(() => {
    if (!statusMenuOpen) return;
    const handleDocPointer = (ev: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setStatusMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleDocPointer);
    return () => document.removeEventListener('pointerdown', handleDocPointer);
  }, [statusMenuOpen]);

  useEffect(() => {
    if (tracked && optimisticAdded) {
      setOptimisticAdded(false);
    }
  }, [tracked, optimisticAdded]);

  const blurActiveSearchInput = () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLInputElement) {
      document.activeElement.blur();
    }
  };

  const stopBubble = (e: React.SyntheticEvent) => {
    blurActiveSearchInput();
    e.preventDefault();
    e.stopPropagation();
  };

  const handleQuickAdd = (e: React.MouseEvent | React.PointerEvent) => {
    blurActiveSearchInput();
    e.preventDefault();
    e.stopPropagation();
    if (tracked || optimisticAdded) {
      setStatusMenuOpen((v) => !v);
      return;
    }
    // Immediate 0ms optimistic update; VaultContext syncs in background & rolls back on error
    setOptimisticAdded(true);
    void upsertWatchlist(anime, {status: 'watch_later'}, true)
      .then((ok) => {
        if (!ok) setOptimisticAdded(false);
      })
      .catch(() => {
        setOptimisticAdded(false);
      });
  };

  const isReleasing = anime.status === 'RELEASING' || tracked?.mediaStatus === 'RELEASING';
  const groupedAudioPills = buildGroupedAudioPills(audioCounts);

  const handleSelectShelf = (e: React.MouseEvent, nextStatus: WatchStatus) => {
    blurActiveSearchInput();
    e.preventDefault();
    e.stopPropagation();
    if (unreleased && (nextStatus === 'watching' || nextStatus === 'completed' || nextStatus === 'dropped')) {
      return;
    }
    if (nextStatus === 'completed' && isReleasing) return;
    setStatusMenuOpen(false);
    void upsertWatchlist(
      tracked ? {...anime, id: tracked.anilistId} : anime,
      {status: nextStatus},
      !tracked
    ).catch(() => undefined);
  };

  const handleRemoveFromShelf = (e: React.MouseEvent) => {
    blurActiveSearchInput();
    e.preventDefault();
    e.stopPropagation();
    setStatusMenuOpen(false);
    if (!tracked) return;
    setOptimisticAdded(false);
    void removeFromWatchlist(tracked.anilistId).catch(() => undefined);
  };

  const formatText = isBook
    ? anime.format === 'PDF'
      ? 'PDF'
      : anime.format === 'EPUB'
      ? 'EPUB'
      : 'Book'
    : isManga
    ? getOriginLabel(anime.countryOfOrigin, anime.format)
    : isCinema
    ? anime.cinemaKind === 'movie' || anime.format === 'MOVIE'
      ? anime.countryOfOrigin === 'KR'
        ? 'K-Movie'
        : 'Movie'
      : anime.countryOfOrigin === 'KR'
      ? 'K-Drama'
      : 'Series'
    : anime.format?.replace('_', ' ') || 'ANIME';

  const yearNum = anime.seasonYear ?? anime.startDate?.year ?? null;
  const knownAnimeEpisodes = !isManga && !isBook && !isCinema ? resolveKnownEpisodeCount(anime) : null;
  const countText = isBook
    ? anime.chapters
      ? `${anime.chapters} Pages`
      : 'Book'
    : unreleased
    ? yearNum
      ? `Upcoming · ${yearNum}`
      : 'Upcoming'
    : isManga
    ? anime.chapters
      ? `${anime.chapters} Ch`
      : anime.volumes
      ? `${anime.volumes} Vol`
      : anime.status === 'RELEASING'
      ? 'Publishing'
      : 'Ongoing'
    : isCinema
    ? anime.cinemaKind === 'movie' || anime.format === 'MOVIE'
      ? yearNum
        ? String(yearNum)
        : anime.runtimeMinutes
        ? `${anime.runtimeMinutes}m`
        : 'Film'
      : yearNum
      ? String(yearNum)
      : effectiveSeasons >= 2
      ? `${effectiveSeasons} Seasons`
      : 'Series'
    : anime.format === 'MOVIE'
    ? anime.runtimeMinutes
      ? `${anime.runtimeMinutes}m`
      : yearNum
      ? String(yearNum)
      : 'Film'
    : effectiveSeasons >= 2
    ? `${effectiveSeasons} Seasons`
    : anime.episodes
    ? `${anime.episodes} Eps`
    : knownAnimeEpisodes
    ? `${knownAnimeEpisodes}+ Eps`
    : 'Ongoing';

  const statusLabels = isManga || isBook ? MANGA_STATUS_LABEL : ANIME_STATUS_LABEL;
  const statusText = tracked ? statusLabels[tracked.status] : '';
  const watchedProgress = tracked?.episodesWatched ?? 0;

  if (density === 'detailed') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(anime)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onSelect(anime);
          }
        }}
        className="rx-glass-card rx-cv-row group cursor-pointer text-left w-full rounded-2xl p-3 flex items-center gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)] transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] hover:border-[var(--rx-accent)]/60"
      >
        <div className="relative w-20 sm:w-24 aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0 border border-[var(--rx-border)] ring-1 ring-inset ring-white/[0.08]">
          <MediaPosterImage
            src={coverUrl}
            alt={title}
            mediaType={anime.type}
            isManga={isManga}
            isBook={isBook}
            isCinema={isCinema}
            compact
            imgClassName="w-full h-full object-cover"
          />
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] text-[10px] font-semibold text-[var(--rx-accent-text)]">
                {formatText}
              </span>
              {showImdb && ratingBadgeLabel && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-400 font-mono">
                  {ratingBadgeLabel}
                </span>
              )}
              {showSeasons && effectiveSeasons >= 2 && (
                <span className="px-1.5 py-0.5 rounded-md bg-[var(--rx-secondary-soft)] text-[10px] font-bold text-[var(--rx-secondary)]">
                  {effectiveSeasons} Seasons
                </span>
              )}
            </div>

            <div
              ref={menuRef}
              onPointerDown={stopBubble}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={stopBubble}
              className="relative shrink-0"
            >
              {tracked ? (
                <button
                  type="button"
                  onPointerDown={stopBubble}
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => handleQuickAdd(e)}
                  onKeyDown={(e) => e.stopPropagation()}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${STATUS_PILL_STYLE[tracked.status]}`}
                >
                  <BookmarkCheck className="w-3 h-3" />
                  <span>{statusText}</span>
                  <ChevronDown className="w-2.5 h-2.5 opacity-85" />
                </button>
              ) : optimisticAdded ? (
                <button
                  type="button"
                  onPointerDown={stopBubble}
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => handleQuickAdd(e)}
                  onKeyDown={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/80 border border-emerald-300/60 text-[10px] font-bold text-white transition"
                >
                  <Check className="w-3 h-3" />
                  <span>{isManga || isBook ? 'Read Later' : 'Watch Later'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onPointerDown={stopBubble}
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => handleQuickAdd(e)}
                  onKeyDown={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 hover:bg-[var(--rx-accent)] border border-white/20 text-[10px] font-semibold text-white transition"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add</span>
                </button>
              )}

              {statusMenuOpen && tracked && (
                <div
                  onPointerDown={stopBubble}
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-1.5 w-40 rounded-xl bg-[#0D101B] border border-white/15 shadow-2xl p-1.5 space-y-1 z-30"
                >
                  {STATUS_ORDER.map((st) => {
                    const active = tracked.status === st;
                    const lockedUnreleased =
                      unreleased && (st === 'watching' || st === 'completed' || st === 'dropped');
                    const lockedOngoing = st === 'completed' && isReleasing;
                    const lockedOption = lockedUnreleased || lockedOngoing;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={lockedOption}
                        title={
                          lockedUnreleased
                            ? 'Upcoming title — stays in Later until it premieres'
                            : lockedOngoing
                            ? 'Ongoing titles cannot be marked Completed'
                            : undefined
                        }
                        onClick={(e) => void handleSelectShelf(e, st)}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-between gap-1.5 transition-colors ${
                          lockedOption
                            ? 'text-slate-500 opacity-50 cursor-not-allowed'
                            : active
                            ? 'bg-[var(--rx-accent)] text-white'
                            : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <span className="truncate">
                          {statusLabels[st]}
                          {lockedUnreleased ? ' (Upcoming)' : lockedOngoing ? ' (Ongoing)' : ''}
                        </span>
                        {active && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={(e) => void handleRemoveFromShelf(e)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 flex items-center gap-1.5 border-t border-white/10 mt-1 pt-1.5"
                  >
                    <Trash2 className="w-3 h-3 shrink-0" />
                    <span>Remove</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <h3 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)] line-clamp-1 group-hover:text-[var(--rx-accent-text)]">
            {title}
          </h3>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--rx-text-muted)]">
            <span>{subtitleOverride ?? countText}</span>
            {watchedProgress > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] font-semibold text-emerald-400">
                  {isCinema && anime.format === 'MOVIE'
                    ? 'Watched'
                    : isBook
                    ? `Pg ${watchedProgress}`
                    : isManga
                    ? `Ch ${watchedProgress}`
                    : `Ep ${watchedProgress}`}
                </span>
              </>
            )}
            {anime.genres.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{anime.genres.slice(0, 3).join(', ')}</span>
              </>
            )}
          </div>

          {groupedAudioPills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {groupedAudioPills.map((group) => (
                <span
                  key={`${group.tracks.join('-')}-${group.count ?? 'na'}`}
                  className="inline-flex items-center gap-1 px-1.5 py-[3px] rounded-md text-[9.5px] leading-none font-bold tracking-wider bg-[#0b0f18]/90 backdrop-blur-sm border border-white/[0.12] whitespace-nowrap"
                >
                  {group.tracks.map((track) =>
                    track === 'sub' ? (
                      <span
                        key={track}
                        aria-label="Subbed"
                        className="inline-flex items-center gap-0.5 text-emerald-300"
                      >
                        <Subtitles className="w-2.5 h-2.5 stroke-[2.2] shrink-0" />
                        <span>SUB</span>
                      </span>
                    ) : track === 'eng' ? (
                      <span
                        key={track}
                        aria-label="English Dub"
                        className="inline-flex items-center gap-0.5 text-sky-300"
                      >
                        <Headphones className="w-2.5 h-2.5 stroke-[2.2] shrink-0" />
                        <span>ENG</span>
                      </span>
                    ) : (
                      <span
                        key={track}
                        aria-label="Hindi Dub"
                        title={hasSavedHindiLink ? 'Hindi link saved in Ryuxy' : 'Hindi Dub'}
                        className="inline-flex items-center gap-0.5 text-amber-300"
                      >
                        <Globe className="w-2.5 h-2.5 stroke-[2.2] shrink-0" />
                        <span>HIN</span>
                        {hasSavedHindiLink && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.95)] ml-0.5 shrink-0" />
                        )}
                      </span>
                    )
                  )}
                  {group.count !== null && (
                    <span className="text-white/80 font-mono tabular-nums leading-none tracking-normal">
                      {group.count}
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const isCompact = density === '3col';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(anime)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelect(anime);
        }
      }}
      className="rx-cv-card group cursor-pointer text-left w-full flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)] rounded-2xl transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
    >
      <div className="rx-glass-card relative w-full aspect-[2/3] rounded-2xl overflow-hidden ring-1 ring-inset ring-white/[0.08] group-hover:border-[var(--rx-accent)]/60 transition-colors">
        <MediaPosterImage
          src={coverUrl}
          alt={title}
          mediaType={anime.type}
          isManga={isManga}
          isBook={isBook}
          isCinema={isCinema}
          className="absolute inset-0"
          imgClassName="absolute inset-0 block w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />

        {(groupedAudioPills.length > 0 || watchedProgress > 0) && (
          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />
        )}

        {showSeasons && effectiveSeasons >= 2 && (
          <div className="absolute top-2 left-2 rounded-md bg-black/80 border border-[var(--rx-accent)]/60 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
            {effectiveSeasons}S
          </div>
        )}

        {/* Top-Right Status Pill (when tracked) or + Add Pill (when untracked) */}
        <div
          ref={menuRef}
          onPointerDown={stopBubble}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={stopBubble}
          className="absolute top-2 right-2 z-20"
        >
          <button
            type="button"
            onPointerDown={stopBubble}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => handleQuickAdd(e)}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label={
              tracked
                ? `${title} saved as ${statusText}`
                : optimisticAdded
                ? `${title} added`
                : `Quick add ${title}`
            }
            title={tracked ? `Change shelf (${statusText})` : 'Quick add to Watch Later'}
            className={`px-2 py-1 rounded-lg border flex items-center gap-1 shadow-sm text-[10px] font-bold leading-none transition touch-manipulation ${
              tracked
                ? STATUS_PILL_STYLE[tracked.status]
                : optimisticAdded
                ? 'bg-amber-500/90 border-amber-300/60 text-black'
                : 'bg-black/85 hover:bg-[var(--rx-accent)] border-white/25 text-white'
            }`}
          >
            {tracked ? (
              <>
                <span className="max-w-[74px] truncate">{statusText}</span>
                <ChevronDown className="w-2.5 h-2.5 shrink-0 opacity-90" />
              </>
            ) : optimisticAdded ? (
              <>
                <Check className="w-3 h-3 shrink-0" />
                <span>{isManga || isBook ? 'Read Later' : 'Watch Later'}</span>
              </>
            ) : (
              <>
                <Plus className="w-3 h-3 shrink-0" />
                <span>Add</span>
              </>
            )}
          </button>

          {statusMenuOpen && tracked && (
            <div
              onPointerDown={stopBubble}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-full mt-1.5 w-36 rounded-xl bg-[#0D101B] border border-white/15 shadow-2xl p-1.5 space-y-1 z-30"
            >
              {STATUS_ORDER.map((st) => {
                const active = tracked.status === st;
                const lockedUnreleased =
                  unreleased && (st === 'watching' || st === 'completed' || st === 'dropped');
                const lockedOngoing = st === 'completed' && isReleasing;
                const lockedOption = lockedUnreleased || lockedOngoing;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={lockedOption}
                    title={
                      lockedUnreleased
                        ? 'Upcoming title — stays in Later until it premieres'
                        : lockedOngoing
                        ? 'Ongoing titles cannot be marked Completed'
                        : undefined
                    }
                    onClick={(e) => void handleSelectShelf(e, st)}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-between gap-1.5 transition-colors ${
                      lockedOption
                        ? 'text-slate-500 opacity-50 cursor-not-allowed'
                        : active
                        ? 'bg-[var(--rx-accent)] text-white'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">
                      {statusLabels[st]}
                      {lockedUnreleased ? ' (Upcoming)' : lockedOngoing ? ' (Ongoing)' : ''}
                    </span>
                    {active && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={(e) => void handleRemoveFromShelf(e)}
                className="w-full px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 flex items-center gap-1.5 border-t border-white/10 mt-1 pt-1.5"
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span>Remove</span>
              </button>
            </div>
          )}
        </div>

        {/* Single Bottom Row: Flush-left tight audio cluster + bottom-right user progress */}
        {(groupedAudioPills.length > 0 || watchedProgress > 0) && (
          <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none">
            {groupedAudioPills.length > 0 ? (
              <div className="flex items-center gap-[3px] flex-nowrap min-w-0 overflow-hidden">
                {groupedAudioPills.map((group) => (
                  <span
                    key={`${group.tracks.join('-')}-${group.count ?? 'na'}`}
                    className="inline-flex items-center gap-[3px] px-1.5 py-[2.5px] rounded-md text-[8px] leading-none font-bold tracking-wider bg-[#0b0f18]/88 backdrop-blur-sm border border-white/[0.12] whitespace-nowrap shrink-0"
                  >
                    {group.tracks.map((track) =>
                      track === 'sub' ? (
                        <span
                          key={track}
                          aria-label="Subbed"
                          className="inline-flex items-center gap-[2px] text-emerald-300"
                        >
                          <Subtitles className="w-2.5 h-2.5 stroke-[2.1] shrink-0" />
                          <span>SUB</span>
                        </span>
                      ) : track === 'eng' ? (
                        <span
                          key={track}
                          aria-label="English Dub"
                          className="inline-flex items-center gap-[2px] text-sky-300"
                        >
                          <Headphones className="w-2.5 h-2.5 stroke-[2.1] shrink-0" />
                          <span>ENG</span>
                        </span>
                      ) : (
                        <span
                          key={track}
                          aria-label="Hindi Dub"
                          title={hasSavedHindiLink ? 'Hindi link saved in Ryuxy' : 'Hindi Dub'}
                          className="inline-flex items-center gap-[2px] text-amber-300"
                        >
                          <Globe className="w-2.5 h-2.5 stroke-[2.1] shrink-0" />
                          <span>HIN</span>
                          {hasSavedHindiLink && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.95)] ml-[1px] shrink-0" />
                          )}
                        </span>
                      )
                    )}
                    {anime.format !== 'MOVIE' && group.count !== null && (
                      <span className="text-white/80 font-mono tabular-nums leading-none tracking-normal">
                        {group.count}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            ) : (
              <span />
            )}

            {/* Bottom-Right User Progress Badge (strictly only when user watched > 0) */}
            {watchedProgress > 0 && (
              <div className="shrink-0 px-1 py-[2px] rounded bg-black/85 border border-emerald-400/40 text-[8.5px] leading-none font-mono font-semibold tabular-nums text-emerald-300 whitespace-nowrap">
                {isCinema && anime.format === 'MOVIE'
                  ? 'Watched'
                  : isBook
                  ? `Pg ${watchedProgress}`
                  : isManga
                  ? `Ch ${watchedProgress}`
                  : `Ep ${watchedProgress}`}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="pt-2 px-0.5 space-y-0.5 min-w-0">
        <h3
          className={`font-display font-semibold text-[var(--rx-text)] leading-snug line-clamp-2 group-hover:text-[var(--rx-accent-text)] transition-colors ${
            isCompact ? 'text-xs' : 'text-sm'
          }`}
        >
          {title}
        </h3>
        <div
          className={`flex items-center gap-1 text-[var(--rx-text-muted)] min-w-0 overflow-hidden tabular-nums ${
            isCompact ? 'text-[10.5px]' : 'text-[11px]'
          }`}
        >
          <span className="shrink-0">{formatText}</span>
          <span aria-hidden="true" className="shrink-0">·</span>
          <span className="truncate min-w-0">{subtitleOverride ?? countText}</span>
          {scoreText && (
            <>
              <span aria-hidden="true" className="shrink-0">·</span>
              <span className="text-amber-400 font-mono font-semibold shrink-0 whitespace-nowrap">
                {scoreText}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const AnimeCard = React.memo(AnimeCardInner);
