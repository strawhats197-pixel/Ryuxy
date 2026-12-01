import React, {useMemo, useState} from 'react';
import {BookmarkCheck, BookOpen, Captions, Clapperboard, Film, Mic} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  formatAniListDate,
  getOriginLabel,
  getPreferredTitle,
  isMangaMedia,
} from '../services/anilist';
import {isCinemaMedia} from '../services/tmdb';
import {AnimeMedia} from '../types/anime';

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

const ANIME_STATUS_LABEL: Record<string, string> = {
  watching: 'Watching',
  watch_later: 'Watch Later',
  completed: 'Completed',
  dropped: 'Dropped',
};

const MANGA_STATUS_LABEL: Record<string, string> = {
  watching: 'Reading',
  watch_later: 'Read Later',
  completed: 'Completed',
  dropped: 'Dropped',
};

export const AnimeCard: React.FC<AnimeCardProps> = ({
  anime,
  onSelect,
  subtitleOverride,
  density = '2col',
  badgePrefs,
  seasonsCount,
}) => {
  const {watchlist, preferences, directLinks} = useVault();
  const [imgError, setImgError] = useState(false);

  const showImdb = badgePrefs?.showImdb !== false;
  const showSeasons = badgePrefs?.showSeasons !== false;
  const showAudio = badgePrefs?.showAudio !== false;

  const isManga = isMangaMedia(anime);
  const isCinema = isCinemaMedia(anime);
  const title = getPreferredTitle(anime.title);
  const coverUrl = preferences.dataSaver
    ? anime.coverImage?.large || anime.coverImage?.extraLarge || ''
    : anime.coverImage?.extraLarge || anime.coverImage?.large || '';
  const tracked = watchlist[anime.id];

  const effectiveSeasons = seasonsCount ?? anime.seasonsCount ?? 0;
  const imdbText =
    typeof anime.imdbRating === 'number' && anime.imdbRating > 0
      ? anime.imdbRating.toFixed(1)
      : null;
  const scoreText = imdbText
    ? `${imdbText} IMDb`
    : anime.averageScore
    ? `${(anime.averageScore / 10).toFixed(1)}★`
    : null;

  const audioFlags = useMemo(() => {
    if (!showAudio || isManga) return {sub: false, eng: false, hindi: false};
    const links = directLinks.filter((l) => l.anilistId === anime.id);
    let sub = false;
    let eng = false;
    let hindi = false;
    for (const l of links) {
      if (l.languageCategory === 'sub') sub = true;
      else if (l.languageCategory === 'eng_dub') eng = true;
      else if (l.languageCategory === 'hindi_dub') hindi = true;
      else if (l.languageCategory === 'multi') {
        sub = true;
        eng = true;
      }
    }
    return {sub, eng, hindi};
  }, [showAudio, isManga, directLinks, anime.id]);

  const formatText = isManga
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

  const countText = isManga
    ? anime.chapters
      ? `${anime.chapters} Ch`
      : anime.volumes
      ? `${anime.volumes} Vol`
      : anime.status === 'RELEASING'
      ? 'Publishing'
      : 'Ongoing'
    : anime.format === 'MOVIE'
    ? anime.runtimeMinutes
      ? `${anime.runtimeMinutes}m`
      : 'Movie'
    : effectiveSeasons >= 2
    ? `${effectiveSeasons} Seasons`
    : anime.episodes
    ? `${anime.episodes} Eps`
    : anime.status === 'NOT_YET_RELEASED'
    ? formatAniListDate(anime.startDate, anime.season, anime.seasonYear)
    : 'Ongoing';

  const statusText = tracked
    ? (isManga ? MANGA_STATUS_LABEL : ANIME_STATUS_LABEL)[tracked.status]
    : '';

  if (density === 'detailed') {
    return (
      <button
        type="button"
        onClick={() => onSelect(anime)}
        className="rx-glass-card group text-left w-full rounded-2xl p-3 flex items-center gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)] transition-all hover:-translate-y-0.5 hover:border-[var(--rx-accent)]/60"
      >
        <div className="relative w-20 sm:w-24 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0 border border-[var(--rx-border)]">
          {!imgError && coverUrl ? (
            <img
              src={coverUrl}
              alt={title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              {isManga ? (
                <BookOpen className="w-6 h-6 text-[var(--rx-accent)]" />
              ) : isCinema ? (
                <Clapperboard className="w-6 h-6 text-[var(--rx-accent)]" />
              ) : (
                <Film className="w-6 h-6 text-[var(--rx-accent)]" />
              )}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] text-[10px] font-semibold text-[var(--rx-accent-text)]">
              {formatText}
            </span>
            {showImdb && imdbText && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-[10px] font-bold text-amber-400 font-mono">
                ★ {imdbText} IMDb
              </span>
            )}
            {showSeasons && effectiveSeasons >= 2 && (
              <span className="px-1.5 py-0.5 rounded-md bg-[var(--rx-secondary-soft)] text-[10px] font-bold text-[var(--rx-secondary)]">
                {effectiveSeasons} Seasons
              </span>
            )}
            {tracked && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 text-[10px] font-semibold text-emerald-400">
                <BookmarkCheck className="w-3 h-3" />
                {statusText}
              </span>
            )}
          </div>

          <h3 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)] line-clamp-1 group-hover:text-[var(--rx-accent-text)]">
            {title}
          </h3>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--rx-text-muted)]">
            <span>{subtitleOverride ?? countText}</span>
            {anime.genres.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{anime.genres.slice(0, 3).join(', ')}</span>
              </>
            )}
          </div>

          {(audioFlags.sub || audioFlags.eng || audioFlags.hindi) && (
            <div className="flex items-center gap-1.5 text-[10px] font-semibold">
              {audioFlags.sub && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400">
                  <Captions className="w-3 h-3" /> Sub
                </span>
              )}
              {audioFlags.eng && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-400">
                  <Mic className="w-3 h-3" /> Eng
                </span>
              )}
              {audioFlags.hindi && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400">
                  HI
                </span>
              )}
            </div>
          )}
        </div>
      </button>
    );
  }

  const isCompact = density === '3col';

  return (
    <button
      type="button"
      onClick={() => onSelect(anime)}
      className="group text-left w-full flex flex-col focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)] rounded-2xl transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
    >
      <div className="rx-glass-card relative w-full aspect-[3/4] rounded-2xl overflow-hidden group-hover:border-[var(--rx-accent)]/60 transition-colors">
        {!imgError && coverUrl ? (
          <img
            src={coverUrl}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-3 bg-gradient-to-br from-[var(--rx-surface)] to-[var(--rx-bg)] text-center">
            {isManga ? (
              <BookOpen className="w-7 h-7 text-[var(--rx-accent)] mb-2" />
            ) : isCinema ? (
              <Clapperboard className="w-7 h-7 text-[var(--rx-accent)] mb-2" />
            ) : (
              <Film className="w-7 h-7 text-[var(--rx-accent)] mb-2" />
            )}
            <span className="text-xs font-medium text-[var(--rx-text-muted)] line-clamp-2">{title}</span>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent pointer-events-none" />

        {showImdb && imdbText && (
          <div className="absolute top-2 left-2 rounded-md bg-black/80 border border-amber-400/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 font-mono shadow">
            ★ {imdbText}
          </div>
        )}

        {!imdbText && showSeasons && effectiveSeasons >= 2 && (
          <div className="absolute top-2 left-2 rounded-md bg-black/80 border border-[var(--rx-accent)]/60 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">
            {effectiveSeasons}S
          </div>
        )}

        {tracked && (
          <div className="absolute top-2 right-2 flex items-center gap-1 rounded-lg bg-black/80 border border-[var(--rx-accent)]/50 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-md">
            <BookmarkCheck className="w-3 h-3 text-[var(--rx-secondary)] shrink-0" />
            {!isCompact && <span>{statusText}</span>}
          </div>
        )}

        {(audioFlags.sub || audioFlags.eng || audioFlags.hindi) && !anime.nextAiringEpisode && (
          <div className="absolute bottom-2 left-2 flex items-center gap-1 text-[9px] font-bold text-white">
            {audioFlags.sub && <span className="px-1.5 py-0.5 rounded bg-black/75 border border-white/15">CC</span>}
            {audioFlags.eng && <span className="px-1.5 py-0.5 rounded bg-black/75 border border-white/15">EN</span>}
            {audioFlags.hindi && <span className="px-1.5 py-0.5 rounded bg-amber-500/80 text-black">HI</span>}
          </div>
        )}

        {anime.nextAiringEpisode && (
          <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-200">
            <span>Ep {anime.nextAiringEpisode.episode}</span>
            <span className="text-[var(--rx-secondary)]">
              {Math.max(1, Math.floor(anime.nextAiringEpisode.timeUntilAiring / 3600))}h
            </span>
          </div>
        )}
      </div>

      <div className="pt-2 px-0.5 space-y-0.5">
        <h3
          className={`font-display font-semibold text-[var(--rx-text)] leading-snug line-clamp-2 group-hover:text-[var(--rx-accent-text)] transition-colors ${
            isCompact ? 'text-xs' : 'text-sm'
          }`}
        >
          {title}
        </h3>
        <div
          className={`flex items-center gap-1 text-[var(--rx-text-muted)] truncate tabular-nums ${
            isCompact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          <span>{formatText}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{subtitleOverride ?? countText}</span>
          {!isCompact && scoreText && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400 font-mono shrink-0">{scoreText}</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
};
