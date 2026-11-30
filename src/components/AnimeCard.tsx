import React, {useState} from 'react';
import {BookmarkCheck, BookOpen, Film} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  formatAniListDate,
  getOriginLabel,
  getPreferredTitle,
  isMangaMedia,
} from '../services/anilist';
import {AnimeMedia} from '../types/anime';

interface AnimeCardProps {
  anime: AnimeMedia;
  onSelect: (anime: AnimeMedia) => void;
  subtitleOverride?: string;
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

export const AnimeCard: React.FC<AnimeCardProps> = ({anime, onSelect, subtitleOverride}) => {
  const {watchlist, preferences} = useVault();
  const [imgError, setImgError] = useState(false);

  const isManga = isMangaMedia(anime);
  const title = getPreferredTitle(anime.title);
  const coverUrl = preferences.dataSaver
    ? anime.coverImage?.large || anime.coverImage?.extraLarge || ''
    : anime.coverImage?.extraLarge || anime.coverImage?.large || '';
  const tracked = watchlist[anime.id];
  const scoreText = anime.averageScore ? `${(anime.averageScore / 10).toFixed(1)}★` : null;

  const formatText = isManga
    ? getOriginLabel(anime.countryOfOrigin, anime.format)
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
    ? 'Movie'
    : anime.episodes
    ? `${anime.episodes} Eps`
    : anime.status === 'NOT_YET_RELEASED'
    ? formatAniListDate(anime.startDate, anime.season, anime.seasonYear)
    : 'Ongoing';

  const statusText = tracked
    ? (isManga ? MANGA_STATUS_LABEL : ANIME_STATUS_LABEL)[tracked.status]
    : '';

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
          <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[var(--rx-surface)] to-[var(--rx-bg)] text-center">
            {isManga ? (
              <BookOpen className="w-7 h-7 text-[var(--rx-accent)] mb-2" />
            ) : (
              <Film className="w-7 h-7 text-[var(--rx-accent)] mb-2" />
            )}
            <span className="text-xs font-medium text-slate-300 line-clamp-2">{title}</span>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[var(--rx-bg)] via-[var(--rx-bg)]/60 to-transparent pointer-events-none" />

        {tracked && (
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-lg bg-[var(--rx-bg)]/90 border-t border-l border-white/25 border-b border-r border-[var(--rx-accent)]/50 px-2 py-1 text-[11px] font-medium text-[var(--rx-accent-text)] shadow-md">
            <BookmarkCheck className="w-3 h-3 text-[var(--rx-secondary)]" />
            <span>{statusText}</span>
          </div>
        )}

        {anime.nextAiringEpisode && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-200">
            <span>Ep {anime.nextAiringEpisode.episode}</span>
            <span className="text-[var(--rx-secondary)]">
              {Math.max(1, Math.floor(anime.nextAiringEpisode.timeUntilAiring / 3600))}h
            </span>
          </div>
        )}
      </div>

      <div className="pt-2.5 px-0.5 space-y-1">
        <h3 className="font-display text-sm font-semibold text-white leading-snug line-clamp-2 group-hover:text-[var(--rx-accent-text)] transition-colors">
          {title}
        </h3>
        <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate tabular-nums">
          <span>{formatText}</span>
          <span aria-hidden="true">·</span>
          <span>{subtitleOverride ?? countText}</span>
          {scoreText && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-300 font-mono">{scoreText}</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
};
