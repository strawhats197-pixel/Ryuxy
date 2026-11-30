import React, {useEffect, useMemo, useState} from 'react';
import {
  Calendar,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {AIRecommenderPanel} from '../components/AIRecommenderPanel';
import {AnimeCard} from '../components/AnimeCard';
import {WallpaperFinderPanel} from '../components/WallpaperFinderPanel';
import {
  ANILIST_GENRES,
  fetchSeasonalAnime,
  getCurrentAndNextSeason,
  groupUnifiedFranchises,
  searchAnime,
} from '../services/anilist';
import {AnimeMedia, MediaFormat, MediaStatus} from '../types/anime';

interface ExploreViewProps {
  onSelectAnime: (anime: AnimeMedia) => void;
  initialStatusFilter?: MediaStatus | '';
  initialPanel?: 'picks' | 'wallpapers' | null;
}

const FORMAT_OPTIONS: {value: MediaFormat | ''; label: string}[] = [
  {value: '', label: 'All Formats'},
  {value: 'TV', label: 'TV'},
  {value: 'MOVIE', label: 'Movie'},
  {value: 'OVA', label: 'OVA'},
  {value: 'ONA', label: 'ONA'},
];

const STATUS_OPTIONS: {value: MediaStatus | ''; label: string}[] = [
  {value: '', label: 'All Statuses'},
  {value: 'RELEASING', label: 'Airing'},
  {value: 'NOT_YET_RELEASED', label: 'Upcoming'},
  {value: 'FINISHED', label: 'Finished'},
];

const SORT_OPTIONS: {
  value: 'POPULARITY_DESC' | 'TRENDING_DESC' | 'SCORE_DESC' | 'START_DATE_DESC';
  label: string;
}[] = [
  {value: 'TRENDING_DESC', label: 'Trending'},
  {value: 'POPULARITY_DESC', label: 'Most Popular'},
  {value: 'SCORE_DESC', label: 'Top Rated'},
  {value: 'START_DATE_DESC', label: 'Newest'},
];

export const ExploreView: React.FC<ExploreViewProps> = ({
  onSelectAnime,
  initialStatusFilter = '',
  initialPanel = null,
}) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [format, setFormat] = useState<MediaFormat | ''>('');
  const [status, setStatus] = useState<MediaStatus | ''>(initialStatusFilter);
  const [sort, setSort] = useState<
    'POPULARITY_DESC' | 'TRENDING_DESC' | 'SCORE_DESC' | 'START_DATE_DESC'
  >('TRENDING_DESC');
  const [page, setPage] = useState(1);
  const [showAi, setShowAi] = useState(initialPanel === 'picks');
  const [showWallpapers, setShowWallpapers] = useState(initialPanel === 'wallpapers');
  const [showSeasonal, setShowSeasonal] = useState(false);
  const [combineSeasons, setCombineSeasons] = useState(false);
  const [seasonMode, setSeasonMode] = useState<'current' | 'next'>('current');

  const seasonInfo = useMemo(() => getCurrentAndNextSeason(), []);

  const [results, setResults] = useState<AnimeMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setStatus(initialStatusFilter);
  }, [initialStatusFilter]);

  useEffect(() => {
    if (initialPanel === 'picks') {
      setShowAi(true);
      setShowWallpapers(false);
      setShowSeasonal(false);
    } else if (initialPanel === 'wallpapers') {
      setShowWallpapers(true);
      setShowAi(false);
      setShowSeasonal(false);
    }
  }, [initialPanel]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 320);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [genre, format, status, sort, showSeasonal, seasonMode]);

  useEffect(() => {
    let active = true;
    if (page === 1) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError('');

    const loader = showSeasonal
      ? fetchSeasonalAnime(
          seasonMode === 'current' ? seasonInfo.current.season : seasonInfo.next.season,
          seasonMode === 'current' ? seasonInfo.current.year : seasonInfo.next.year,
          page,
          24
        )
      : searchAnime({
          search: debouncedQuery,
          genre,
          format,
          status,
          sort,
          page,
          perPage: 24,
        });

    loader
      .then((items) => {
        if (!active) return;
        if (page === 1) {
          setResults(items);
        } else {
          setResults((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            return [...prev, ...items.filter((m) => !existingIds.has(m.id))];
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Search failed.');
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, genre, format, status, sort, page, showSeasonal, seasonMode, seasonInfo]);

  const clearFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setGenre('');
    setFormat('');
    setStatus('');
    setSort('TRENDING_DESC');
    setShowSeasonal(false);
    setPage(1);
  };

  return (
    <div className="space-y-5 pt-1 pb-8">
      {/* Search + Quick Mode Buttons */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (showSeasonal) setShowSeasonal(false);
              }}
              placeholder="Search anime, movies, studios..."
              className="w-full min-h-[46px] rounded-2xl bg-[var(--rx-surface)] border border-white/10 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-2xl bg-[var(--rx-surface)] border border-white/10 px-3.5 min-h-[46px] shrink-0">
            <SlidersHorizontal className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
              disabled={showSeasonal}
              aria-label="Sort anime"
              className="bg-transparent text-sm text-white focus:outline-none disabled:opacity-50"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[var(--rx-surface)]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Clean Wrapping Sub-Tab Bar with Adequate Vertical Spacing */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowWallpapers((v) => !v);
              setShowAi(false);
            }}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              showWallpapers
                ? 'bg-[var(--rx-secondary)] border-[var(--rx-secondary)] text-white'
                : 'bg-[var(--rx-surface)] border-white/10 hover:border-[var(--rx-secondary)]/60 text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4 text-[var(--rx-accent-bright)]" />
            <span>Wallpapers &amp; PFP</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAi((v) => !v);
              setShowWallpapers(false);
            }}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              showAi
                ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                : 'bg-[var(--rx-surface)] border-white/10 hover:border-[var(--rx-accent)]/60 text-white'
            }`}
          >
            <Sparkles className="w-4 h-4 text-[var(--rx-secondary)]" />
            <span>AI Picks</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSeasonal((v) => !v);
              setShowAi(false);
              setShowWallpapers(false);
            }}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              showSeasonal
                ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                : 'bg-[var(--rx-surface)] border-white/10 hover:border-[var(--rx-accent)]/60 text-white'
            }`}
          >
            <Calendar className="w-4 h-4 text-[var(--rx-secondary)]" />
            <span>Seasonal Chart</span>
          </button>

          <button
            type="button"
            onClick={() => setCombineSeasons((v) => !v)}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              combineSeasons
                ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                : 'bg-[var(--rx-surface)] border-white/10 hover:border-[var(--rx-accent)]/60 text-white'
            }`}
          >
            <Layers className="w-4 h-4 text-[var(--rx-secondary)]" />
            <span>Combine Seasons</span>
          </button>

          {(query || genre || format || status || showSeasonal || combineSeasons) && (
            <button
              onClick={() => {
                clearFilters();
                setCombineSeasons(false);
              }}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--rx-surface)] border border-white/10 hover:border-white/25 text-xs font-medium text-slate-300 flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {showWallpapers && <WallpaperFinderPanel />}
      {showAi && <AIRecommenderPanel onSelectMedia={onSelectAnime} />}

      {showSeasonal && (
        <div className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--rx-accent-bright)]" />
            <span className="font-display text-sm font-semibold text-white">
              Seasonal Anime Chart
            </span>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-bg)] border border-white/10">
            <button
              type="button"
              onClick={() => setSeasonMode('current')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                seasonMode === 'current'
                  ? 'bg-[var(--rx-accent)] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              This Season · {seasonInfo.current.label}
            </button>
            <button
              type="button"
              onClick={() => setSeasonMode('next')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                seasonMode === 'next'
                  ? 'bg-[var(--rx-secondary)] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Next Season · {seasonInfo.next.label}
            </button>
          </div>
        </div>
      )}

      {/* Format & Status Filter Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.label}
              onClick={() => setFormat(opt.value)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                format === opt.value
                  ? 'bg-[var(--rx-accent)] text-white'
                  : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <span className="text-white/15 hidden sm:inline">|</span>
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.label}
              onClick={() => setStatus(opt.value)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                status === opt.value
                  ? 'bg-[var(--rx-secondary)] text-white'
                  : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Genre Chips */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => setGenre('')}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium shrink-0 transition-colors ${
              genre === ''
                ? 'bg-white text-slate-950'
                : 'bg-[var(--rx-surface)]/80 text-slate-300 border border-white/8 hover:border-white/20'
            }`}
          >
            All Genres
          </button>
          {ANILIST_GENRES.map((g) => (
            <button
              key={g}
              onClick={() => setGenre(genre === g ? '' : g)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium shrink-0 transition-colors ${
                genre === g
                  ? 'bg-white text-slate-950'
                  : 'bg-[var(--rx-surface)]/80 text-slate-300 border border-white/8 hover:border-white/20'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {Array.from({length: 12}).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-[3/4] rounded-2xl bg-white/5 animate-pulse" />
              <div className="h-4 w-3/4 rounded bg-white/5 animate-pulse" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-[var(--rx-surface)] border border-white/10 p-6 text-center space-y-3">
          <p className="text-sm text-slate-300">{error}</p>
          <button
            onClick={() => setPage(1)}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--rx-accent)] text-sm font-medium text-white"
          >
            Retry Search
          </button>
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-2xl bg-[var(--rx-surface)]/70 border border-white/8 p-10 text-center space-y-2">
          <h3 className="font-display text-base font-semibold text-white">No matching anime found</h3>
          <p className="text-xs text-slate-400">
            Try clearing a genre or status filter to broaden your search.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {combineSeasons
              ? groupUnifiedFranchises(results).map((group) => (
                  <div key={group.primaryMedia.id} className="relative">
                    {group.seasonCount > 1 && (
                      <span className="pointer-events-none absolute top-2.5 right-2.5 z-20 px-2 py-0.5 rounded-full bg-black/80 border border-[var(--rx-accent)]/60 text-[10px] font-bold text-white shadow">
                        {group.seasonCount} Seasons
                      </span>
                    )}
                    <AnimeCard anime={group.primaryMedia} onSelect={onSelectAnime} />
                  </div>
                ))
              : results.map((anime) => (
                  <AnimeCard key={anime.id} anime={anime} onSelect={onSelectAnime} />
                ))}
          </div>

          {results.length >= 24 && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={loadingMore}
                className="min-h-[44px] px-6 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-white/12 text-sm font-medium text-white transition-colors disabled:opacity-50"
              >
                {loadingMore ? 'Loading more...' : 'Load More Anime'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
