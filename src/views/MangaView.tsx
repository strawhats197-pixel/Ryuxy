import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  BookmarkCheck,
  BookOpen,
  Check,
  ExternalLink,
  Minus,
  Plus,
  Puzzle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {MangaExtensionsManager} from '../components/MangaExtensionsManager';
import {useVault} from '../context/VaultContext';
import {
  ANILIST_GENRES,
  getOriginLabel,
  getPreferredTitle,
  isMangaMedia,
  searchManga,
} from '../services/anilist';
import {openExternalReaderUrl} from '../services/mangaReader';
import {
  AnimeMedia,
  CountryCode,
  MediaStatus,
  WatchStatus,
  WatchlistEntry,
} from '../types/anime';

interface MangaViewProps {
  onSelectMedia: (media: AnimeMedia) => void;
}

type ShelfTab = 'discover' | WatchStatus;

const ORIGIN_TABS: {value: CountryCode | ''; label: string}[] = [
  {value: '', label: 'All'},
  {value: 'JP', label: 'Manga (JP)'},
  {value: 'KR', label: 'Manhwa (KR)'},
  {value: 'CN', label: 'Manhua (CN)'},
];

const STATUS_OPTIONS: {value: MediaStatus | ''; label: string}[] = [
  {value: '', label: 'All Status'},
  {value: 'RELEASING', label: 'Publishing'},
  {value: 'FINISHED', label: 'Completed'},
  {value: 'NOT_YET_RELEASED', label: 'Upcoming'},
];

const SORT_OPTIONS: {
  value: 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC';
  label: string;
}[] = [
  {value: 'TRENDING_DESC', label: 'Trending'},
  {value: 'POPULARITY_DESC', label: 'Most Popular'},
  {value: 'SCORE_DESC', label: 'Top Rated'},
  {value: 'START_DATE_DESC', label: 'Newest'},
];

const MANGA_STATUS_BUTTONS: {
  value: WatchStatus;
  label: string;
  activeClass: string;
}[] = [
  {
    value: 'watching',
    label: 'Reading',
    activeClass: 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white',
  },
  {
    value: 'watch_later',
    label: 'Read Later',
    activeClass: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
  },
  {
    value: 'completed',
    label: 'Completed',
    activeClass: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200',
  },
  {
    value: 'dropped',
    label: 'Dropped',
    activeClass: 'bg-rose-500/20 border-rose-400/60 text-rose-200',
  },
];

const MANGA_STATUS_LABELS: Record<WatchStatus, string> = {
  watching: 'Reading',
  watch_later: 'Read Later',
  completed: 'Completed',
  dropped: 'Dropped',
};

function entryToAnimeMedia(entry: WatchlistEntry): AnimeMedia {
  return {
    id: entry.anilistId,
    idMal: entry.malId ?? null,
    type: 'MANGA',
    countryOfOrigin: entry.countryOfOrigin ?? null,
    title: {
      romaji: entry.title,
      english: entry.title,
      native: null,
    },
    coverImage: {
      large: entry.coverImage ?? null,
      extraLarge: entry.coverImage ?? null,
      color: null,
    },
    bannerImage: null,
    description: null,
    genres: entry.genres ?? [],
    averageScore: null,
    popularity: null,
    format: entry.format ?? 'MANGA',
    episodes: null,
    chapters: entry.totalEpisodes ?? null,
    volumes: null,
    duration: null,
    status: null,
    startDate: null,
    endDate: null,
    season: null,
    seasonYear: null,
    nextAiringEpisode: null,
  };
}

interface MangaTrackerCardProps {
  media: AnimeMedia;
  tracked?: WatchlistEntry;
  dataSaver: boolean;
  busy: boolean;
  onSelect: (media: AnimeMedia) => void;
  onIncrementChapter: (media: AnimeMedia, tracked?: WatchlistEntry) => Promise<void>;
  onDecrementChapter: (media: AnimeMedia, tracked: WatchlistEntry) => Promise<void>;
  onToggleStatus: (
    media: AnimeMedia,
    nextStatus: WatchStatus,
    tracked?: WatchlistEntry
  ) => Promise<void>;
}

const MangaTrackerCard: React.FC<MangaTrackerCardProps> = ({
  media,
  tracked,
  dataSaver,
  busy,
  onSelect,
  onIncrementChapter,
  onDecrementChapter,
  onToggleStatus,
}) => {
  const [imgError, setImgError] = useState(false);

  const title = getPreferredTitle(media.title);
  const coverUrl = dataSaver
    ? media.coverImage?.large || media.coverImage?.extraLarge || ''
    : media.coverImage?.extraLarge || media.coverImage?.large || '';

  const chaptersRead = tracked?.episodesWatched ?? 0;
  const totalChapters = media.chapters ?? tracked?.totalEpisodes ?? null;
  const isAtMax = totalChapters !== null && totalChapters > 0 && chaptersRead >= totalChapters;
  const pct = totalChapters
    ? Math.min(100, Math.round((chaptersRead / totalChapters) * 100))
    : Math.min(100, chaptersRead * 4);

  const originLabel = getOriginLabel(media.countryOfOrigin, media.format);
  const scoreText = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const activeStatusLabel = tracked ? MANGA_STATUS_LABELS[tracked.status] : null;

  return (
    <article className="rounded-2xl bg-[var(--rx-surface)]/85 border border-white/8 hover:border-[var(--rx-accent)]/45 p-3.5 flex flex-col justify-between gap-3.5 transition-colors">
      {/* Top clickable media summary */}
      <div className="flex gap-3.5">
        <button
          type="button"
          onClick={() => onSelect(media)}
          className="relative w-22 sm:w-24 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-white/10 shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)]"
        >
          {!imgError && coverUrl ? (
            <img
              src={coverUrl}
              alt={title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center">
              <BookOpen className="w-6 h-6 text-[var(--rx-accent)] mb-1" />
              <span className="text-[10px] text-slate-300 line-clamp-2">{title}</span>
            </div>
          )}
        </button>

        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--rx-accent-text)] bg-[var(--rx-accent-soft)] px-2 py-0.5 rounded-md truncate">
                {originLabel}
              </span>
              {scoreText && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-amber-300 shrink-0">
                  <Star className="w-3 h-3 fill-current" />
                  {scoreText}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => onSelect(media)}
              className="text-left block w-full focus:outline-none"
            >
              <h3 className="font-display text-sm sm:text-base font-semibold text-white leading-snug line-clamp-2 hover:text-[var(--rx-accent-text)] transition-colors">
                {title}
              </h3>
            </button>

            {activeStatusLabel && (
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-200">
                <BookmarkCheck className="w-3.5 h-3.5 text-[var(--rx-secondary)] shrink-0" />
                <span>{activeStatusLabel}</span>
              </div>
            )}
          </div>

          {/* Chapter Progress Bar + Count */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span className="text-slate-400">Chapters</span>
              <span className="text-white font-semibold flex items-center gap-1">
                {isAtMax && <Check className="w-3 h-3 text-emerald-400" />}
                <span>
                  {chaptersRead} / {totalChapters ?? '?'} Ch
                </span>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${pct}%`,
                  background:
                    'linear-gradient(90deg, var(--rx-accent) 0%, var(--rx-secondary) 100%)',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Chapter Progress Controls (+1 Ch / -1) */}
      <div className="flex items-center gap-2">
        {tracked && chaptersRead > 0 && (
          <button
            type="button"
            onClick={() => void onDecrementChapter(media, tracked)}
            disabled={busy}
            aria-label={`Decrease chapter count for ${title}`}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--rx-bg)] hover:bg-white/10 border border-white/10 text-slate-200 flex items-center justify-center transition-colors disabled:opacity-50"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => void onIncrementChapter(media, tracked)}
          disabled={busy || isAtMax}
          className="flex-1 min-h-[38px] px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isAtMax ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-300" />
              <span className="text-emerald-200">Completed</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>+1 Ch</span>
            </>
          )}
        </button>
      </div>

      {/* 4-Status Toggle Buttons */}
      <div className="grid grid-cols-2 gap-1.5">
        {MANGA_STATUS_BUTTONS.map((btn) => {
          const isActive = tracked?.status === btn.value;
          return (
            <button
              key={btn.value}
              type="button"
              onClick={() => void onToggleStatus(media, btn.value, tracked)}
              disabled={busy}
              aria-pressed={isActive}
              title={
                isActive
                  ? `Currently ${btn.label} — click to remove from list`
                  : `Set status to ${btn.label}`
              }
              className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors disabled:opacity-50 ${
                isActive
                  ? btn.activeClass
                  : 'bg-[var(--rx-bg)]/75 border-white/8 text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              {isActive && <Check className="w-3 h-3 shrink-0" />}
              <span className="truncate">{btn.label}</span>
            </button>
          );
        })}
      </div>
    </article>
  );
};

export const MangaView: React.FC<MangaViewProps> = ({onSelectMedia}) => {
  const {
    user,
    watchlist,
    watchlistArray,
    mangaExtensions,
    preferences,
    requestSignIn,
    upsertWatchlist,
    incrementEpisode,
    removeFromWatchlist,
  } = useVault();

  const [shelfTab, setShelfTab] = useState<ShelfTab>('discover');
  const [origin, setOrigin] = useState<CountryCode | ''>('');
  const [status, setStatus] = useState<MediaStatus | ''>('');
  const [genre, setGenre] = useState('');
  const [sort, setSort] = useState<
    'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC'
  >('TRENDING_DESC');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(1);

  const [results, setResults] = useState<AnimeMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [showExtensions, setShowExtensions] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 320);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [origin, status, genre, sort]);

  useEffect(() => {
    let active = true;
    if (page === 1) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError('');

    searchManga({
      search: debouncedQuery,
      countryOfOrigin: origin,
      genre,
      status,
      sort,
      page,
      perPage: 24,
    })
      .then((items) => {
        if (!active) return;
        if (page === 1) {
          setResults(items);
        } else {
          setResults((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            return [...prev, ...items.filter((m) => !seen.has(m.id))];
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load manga directory.');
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
  }, [debouncedQuery, origin, genre, status, sort, page]);

  const setCardBusy = useCallback((id: number, isBusy: boolean) => {
    setBusyIds((prev) => {
      if (isBusy) return {...prev, [id]: true};
      const next = {...prev};
      delete next[id];
      return next;
    });
  }, []);

  const handleIncrementChapter = useCallback(
    async (media: AnimeMedia, tracked?: WatchlistEntry) => {
      if (!user) {
        requestSignIn('Sign in with Google to track chapters in Firestore.');
        return;
      }
      setCardBusy(media.id, true);
      try {
        if (tracked) {
          await incrementEpisode(tracked);
        } else {
          const total = media.chapters ?? null;
          const initialStatus: WatchStatus =
            total && total > 0 && 1 >= total ? 'completed' : 'watching';
          await upsertWatchlist(
            media,
            {
              status: initialStatus,
              episodesWatched: 1,
              watchedEpisodeNumbers: [1],
            },
            true
          );
        }
      } finally {
        setCardBusy(media.id, false);
      }
    },
    [user, requestSignIn, setCardBusy, incrementEpisode, upsertWatchlist]
  );

  const handleDecrementChapter = useCallback(
    async (media: AnimeMedia, tracked: WatchlistEntry) => {
      if (!user) {
        requestSignIn('Sign in with Google to update chapters in Firestore.');
        return;
      }
      const nextCount = Math.max(0, tracked.episodesWatched - 1);
      const nextWatchedNums = (tracked.watchedEpisodeNumbers ?? []).filter(
        (n) => n <= nextCount
      );
      setCardBusy(media.id, true);
      try {
        await upsertWatchlist(media, {
          episodesWatched: nextCount,
          watchedEpisodeNumbers: nextWatchedNums,
          status:
            tracked.status === 'completed' &&
            tracked.totalEpisodes &&
            nextCount < tracked.totalEpisodes
              ? 'watching'
              : tracked.status,
        });
      } finally {
        setCardBusy(media.id, false);
      }
    },
    [user, requestSignIn, setCardBusy, upsertWatchlist]
  );

  const handleToggleStatus = useCallback(
    async (media: AnimeMedia, nextStatus: WatchStatus, tracked?: WatchlistEntry) => {
      if (!user) {
        requestSignIn('Sign in with Google to save manga statuses to Firestore.');
        return;
      }
      setCardBusy(media.id, true);
      try {
        if (tracked?.status === nextStatus) {
          await removeFromWatchlist(media.id);
        } else {
          await upsertWatchlist(media, {status: nextStatus}, !tracked);
        }
      } finally {
        setCardBusy(media.id, false);
      }
    },
    [user, requestSignIn, setCardBusy, removeFromWatchlist, upsertWatchlist]
  );

  const mangaEntries = useMemo(
    () =>
      watchlistArray.filter((entry) =>
        isMangaMedia({type: entry.mediaType, format: entry.format})
      ),
    [watchlistArray]
  );

  const shelfCounts = useMemo(() => {
    const counts: Record<WatchStatus, number> = {
      watching: 0,
      watch_later: 0,
      completed: 0,
      dropped: 0,
    };
    for (const entry of mangaEntries) {
      counts[entry.status] = (counts[entry.status] ?? 0) + 1;
    }
    return counts;
  }, [mangaEntries]);

  const trackedShelfItems = useMemo(() => {
    if (shelfTab === 'discover') return [];
    const q = query.trim().toLowerCase();
    return mangaEntries
      .filter((entry) => {
        if (entry.status !== shelfTab) return false;
        if (origin && entry.countryOfOrigin !== origin) return false;
        if (q && !entry.title.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((entry) => ({
        entry,
        media: entryToAnimeMedia(entry),
      }));
  }, [shelfTab, mangaEntries, origin, query]);

  const continueReading = useMemo(
    () => mangaEntries.find((entry) => entry.status === 'watching') ?? null,
    [mangaEntries]
  );

  const enabledCount = mangaExtensions.filter((e) => e.enabled).length;

  return (
    <div className="space-y-6 pb-8">
      {/* Continue Reading Quick-Resume Bar */}
      {continueReading && (
        <section className="rounded-2xl bg-[var(--rx-surface)]/95 border border-[var(--rx-accent)]/40 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onSelectMedia(entryToAnimeMedia(continueReading))}
              className="w-12 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0 border border-white/10"
            >
              {continueReading.coverImage ? (
                <img
                  src={continueReading.coverImage}
                  alt={continueReading.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <BookOpen className="w-5 h-5 text-[var(--rx-accent)]" />
                </div>
              )}
            </button>
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rx-accent-text)]">
                Continue Reading
              </div>
              <button
                type="button"
                onClick={() => onSelectMedia(entryToAnimeMedia(continueReading))}
                className="text-left block w-full"
              >
                <h2 className="font-display text-sm sm:text-base font-bold text-white truncate hover:text-[var(--rx-accent-text)]">
                  {continueReading.title}
                </h2>
              </button>
              <div className="text-xs font-mono text-slate-300 tabular-nums">
                Ch {continueReading.episodesWatched} / {continueReading.totalEpisodes ?? '?'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void incrementEpisode(continueReading)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+1 Ch</span>
            </button>
            {continueReading.lastUsedSiteUrl ? (
              <button
                type="button"
                onClick={() => void openExternalReaderUrl(continueReading.lastUsedSiteUrl!)}
                className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                <span>Open {continueReading.lastUsedSiteName || 'Last Site'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectMedia(entryToAnimeMedia(continueReading))}
                className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Read</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Header + Extensions Drawer Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 flex items-center justify-center text-[var(--rx-accent-bright)]">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              Manga, Manhwa &amp; Manhua
            </h1>
            <p className="text-xs text-slate-400">
              Track +1 Ch progress, toggle reading lists, and read inside app or extensions
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowExtensions((v) => !v)}
          className={`min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            showExtensions
              ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
              : 'bg-[var(--rx-surface)] border-white/10 hover:border-[var(--rx-accent)]/60 text-white'
          }`}
        >
          <Puzzle className="w-4 h-4" />
          <span>Extensions ({enabledCount} active)</span>
        </button>
      </div>

      {!user && (
        <div className="rounded-2xl bg-[var(--rx-surface)]/90 border border-[var(--rx-accent)]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-display text-sm font-semibold text-white">
              Sync chapters &amp; reading lists with Firestore
            </h2>
            <p className="text-xs text-slate-400">
              Sign in with Google to save +1 Ch progress and toggle Reading, Read Later, Completed, or Dropped across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              requestSignIn('Sign in with Google to save manga progress to Firestore.')
            }
            className="min-h-[40px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        </div>
      )}

      {/* Inline Manga Extensions Manager */}
      {showExtensions && <MangaExtensionsManager />}

      {/* Discover vs Tracked Shelf Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setShelfTab('discover')}
          className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
            shelfTab === 'discover'
              ? 'bg-[var(--rx-accent)] text-white'
              : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
          }`}
        >
          Discover Catalog
        </button>
        {MANGA_STATUS_BUTTONS.map((tab) => {
          const isActive = shelfTab === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => setShelfTab(tab.value)}
              className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors ${
                isActive
                  ? 'bg-[var(--rx-secondary)] text-white'
                  : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  isActive ? 'text-white/90' : 'text-slate-400'
                }`}
              >
                {shelfCounts[tab.value]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search + Sort Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              shelfTab === 'discover'
                ? 'Search manga, manhwa, manhua...'
                : `Filter your ${MANGA_STATUS_LABELS[shelfTab]} list...`
            }
            className="w-full min-h-[48px] rounded-2xl bg-[var(--rx-surface)] border border-white/10 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Clear manga search"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {shelfTab === 'discover' && (
            <div className="flex items-center gap-2 rounded-2xl bg-[var(--rx-surface)] border border-white/10 px-3.5 min-h-[48px]">
              <SlidersHorizontal className="w-4 h-4 text-[var(--rx-accent-bright)]" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                aria-label="Sort manga"
                className="bg-transparent text-sm text-white focus:outline-none"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[var(--rx-surface)]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          {(query || origin || status || genre) && (
            <button
              onClick={() => {
                setQuery('');
                setDebouncedQuery('');
                setOrigin('');
                setStatus('');
                setGenre('');
                setSort('TRENDING_DESC');
                setPage(1);
              }}
              className="min-h-[48px] px-3.5 rounded-2xl bg-[var(--rx-surface)] border border-white/10 hover:border-white/25 text-xs font-medium text-slate-300 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Origin (Manga JP / Manhwa KR / Manhua CN) + Status/Genre Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {ORIGIN_TABS.map((tab) => (
            <button
              key={tab.label}
              onClick={() => setOrigin(tab.value)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                origin === tab.value
                  ? 'bg-[var(--rx-accent)] text-white'
                  : 'bg-[var(--rx-surface)] text-slate-300 border border-white/8 hover:border-white/20'
              }`}
            >
              {tab.label}
            </button>
          ))}
          {shelfTab === 'discover' && (
            <>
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
            </>
          )}
        </div>

        {/* Genre Chips in Discover */}
        {shelfTab === 'discover' && (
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
        )}
      </div>

      {/* Results / Tracked Shelf Grid */}
      {shelfTab !== 'discover' ? (
        trackedShelfItems.length === 0 ? (
          <div className="rounded-2xl bg-[var(--rx-surface)]/70 border border-white/8 p-10 text-center space-y-3">
            <h3 className="font-display text-base font-semibold text-white">
              Nothing in {MANGA_STATUS_LABELS[shelfTab]} yet
            </h3>
            <p className="text-xs text-slate-400">
              Tap Reading, Read Later, Completed, Dropped, or +1 Ch on any title in Discover to sync it to Firestore.
            </p>
            <button
              type="button"
              onClick={() => setShelfTab('discover')}
              className="min-h-[42px] px-5 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold"
            >
              Browse Manga Catalog
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {trackedShelfItems.map(({entry, media}) => (
              <MangaTrackerCard
                key={entry.anilistId}
                media={media}
                tracked={entry}
                dataSaver={preferences.dataSaver}
                busy={Boolean(busyIds[entry.anilistId])}
                onSelect={onSelectMedia}
                onIncrementChapter={handleIncrementChapter}
                onDecrementChapter={handleDecrementChapter}
                onToggleStatus={handleToggleStatus}
              />
            ))}
          </div>
        )
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({length: 8}).map((_, idx) => (
            <div
              key={idx}
              className="h-56 rounded-2xl bg-white/5 animate-pulse border border-white/5"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-[var(--rx-surface)] border border-white/10 p-6 text-center space-y-3">
          <p className="text-sm text-slate-300">{error}</p>
          <button
            onClick={() => setPage(1)}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--rx-accent)] text-sm font-medium text-white"
          >
            Retry
          </button>
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-2xl bg-[var(--rx-surface)]/70 border border-white/8 p-10 text-center space-y-2">
          <h3 className="font-display text-base font-semibold text-white">No matching titles</h3>
          <p className="text-xs text-slate-400">
            Try switching between Manga, Manhwa, and Manhua or clearing a filter.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {results.map((item) => (
              <MangaTrackerCard
                key={item.id}
                media={item}
                tracked={watchlist[item.id]}
                dataSaver={preferences.dataSaver}
                busy={Boolean(busyIds[item.id])}
                onSelect={onSelectMedia}
                onIncrementChapter={handleIncrementChapter}
                onDecrementChapter={handleDecrementChapter}
                onToggleStatus={handleToggleStatus}
              />
            ))}
          </div>

          {results.length >= 24 && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={loadingMore}
                className="min-h-[44px] px-6 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-white/12 text-sm font-medium text-white transition-colors disabled:opacity-50"
              >
                {loadingMore ? 'Loading more...' : 'Load More Titles'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
