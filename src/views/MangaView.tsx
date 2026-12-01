import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowDownUp,
  BookmarkCheck,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Loader2,
  Minus,
  Puzzle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {MangaExtensionsManager} from '../components/MangaExtensionsManager';
import {MangaReaderOverlay} from '../components/MangaReaderOverlay';
import {useVault} from '../context/VaultContext';
import {
  ANILIST_GENRES,
  getOriginLabel,
  getPreferredTitle,
  isMangaMedia,
  searchManga,
} from '../services/anilist';
import {
  fetchMangaChapters,
  formatExtensionSearchUrl,
  openExternalReaderUrl,
  probeMangaSourcesAvailability,
} from '../services/mangaReader';
import {
  AnimeMedia,
  CountryCode,
  MangaChapter,
  MangaExtension,
  MediaStatus,
  WatchStatus,
  WatchlistEntry,
} from '../types/anime';

interface MangaViewProps {
  onSelectMedia: (media: AnimeMedia) => void;
}

type MainSection = 'library' | 'explore';
type LibraryFilter = 'ALL' | WatchStatus;
type MangaCategoryKey =
  | 'all'
  | 'JP'
  | 'KR'
  | 'CN'
  | 'webtoon'
  | 'one_shot'
  | 'novel'
  | 'doujinshi';

const MANGA_CATEGORY_TABS: {
  key: MangaCategoryKey;
  label: string;
  country?: CountryCode;
  format?: 'MANGA' | 'NOVEL' | 'ONE_SHOT';
  tagIn?: string[];
}[] = [
  {key: 'all', label: 'All'},
  {key: 'JP', label: 'Manga (JP)', country: 'JP'},
  {key: 'KR', label: 'Manhwa (KR)', country: 'KR'},
  {key: 'CN', label: 'Manhua (CN)', country: 'CN'},
  {key: 'webtoon', label: 'Webtoon', tagIn: ['Full Color', 'Web Comic']},
  {key: 'one_shot', label: 'One-Shot', format: 'ONE_SHOT'},
  {key: 'novel', label: 'Light Novel', format: 'NOVEL'},
  {key: 'doujinshi', label: 'Doujinshi / Comics', tagIn: ['Doujinshi', '4-koma', 'Anthology']},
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
}[] = [
  {value: 'watching', label: 'Reading'},
  {value: 'watch_later', label: 'Read Later'},
  {value: 'completed', label: 'Completed'},
  {value: 'dropped', label: 'Dropped'},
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
    title: {romaji: entry.title, english: entry.title, native: null},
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
  activeExtensionLabel: string;
  onSelect: (media: AnimeMedia) => void;
  onOpenReaderSheet: (media: AnimeMedia) => void;
  onIncrementChapter: (media: AnimeMedia, tracked?: WatchlistEntry) => Promise<void>;
  onDecrementChapter: (media: AnimeMedia, tracked: WatchlistEntry) => Promise<void>;
  onSetChapterNumber: (media: AnimeMedia, chapterNumber: number) => Promise<void>;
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
  activeExtensionLabel,
  onSelect,
  onOpenReaderSheet,
  onIncrementChapter,
  onDecrementChapter,
  onSetChapterNumber,
  onToggleStatus,
}) => {
  const [imgError, setImgError] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [jumpInput, setJumpInput] = useState('');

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
  const formatBadge = `${originLabel}${media.countryOfOrigin ? ` • ${media.countryOfOrigin}` : ''}`;
  const scoreText = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const activeStatusLabel = tracked ? MANGA_STATUS_LABELS[tracked.status] : 'Status';
  const nextChapter = chaptersRead + 1;

  return (
    <article className="rx-glass-card rounded-2xl p-3.5 flex flex-col justify-between gap-3 transition-colors hover:border-[var(--rx-accent)]/45 relative">
      <div className="flex gap-3.5">
        <button
          type="button"
          onClick={() => onSelect(media)}
          className="relative w-20 sm:w-22 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-[var(--rx-border)] shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)]"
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
              <span className="text-[10px] text-[var(--rx-text-muted)] line-clamp-2">{title}</span>
            </div>
          )}
        </button>

        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-[var(--rx-accent-text)] bg-[var(--rx-accent-soft)] px-2 py-0.5 rounded-md truncate">
                {formatBadge}
              </span>
              {scoreText && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-mono text-amber-400 shrink-0">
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
              <h3 className="font-display text-sm sm:text-base font-semibold text-[var(--rx-text)] leading-snug line-clamp-2 hover:text-[var(--rx-accent-text)] transition-colors">
                {title}
              </h3>
            </button>

            <div className="text-[10px] text-[var(--rx-text-muted)] truncate flex items-center gap-1">
              <Puzzle className="w-3 h-3 text-[var(--rx-secondary)] shrink-0" />
              <span>{tracked?.lastUsedSiteName || activeExtensionLabel}</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span className="text-[var(--rx-text-muted)]">Chapters</span>
              <span className="text-[var(--rx-text)] font-semibold flex items-center gap-1">
                {isAtMax && <Check className="w-3 h-3 text-emerald-400" />}
                <span>
                  {chaptersRead} / {totalChapters ?? '?'} Ch
                </span>
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--rx-bg)] overflow-hidden">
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

      {/* Clean 2-Button Action Row */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onOpenReaderSheet(media)}
          className="rx-pill-cta flex-1 min-h-[40px] px-3 rounded-xl text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>{chaptersRead > 0 ? `Continue Ch. ${nextChapter}` : 'Read Ch. 1'}</span>
        </button>

        <div className="relative shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => setStatusMenuOpen((v) => !v)}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
              tracked
                ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)]'
                : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
            }`}
          >
            {tracked && <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />}
            <span>{activeStatusLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-80" />
          </button>

          {statusMenuOpen && (
            <div className="absolute right-0 bottom-full mb-2 w-56 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] shadow-2xl p-2.5 space-y-2 z-30">
              <div className="flex items-center justify-between gap-1.5">
                {tracked && chaptersRead > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onDecrementChapter(media, tracked)}
                    className="min-h-[34px] min-w-[34px] rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[var(--rx-text)] flex items-center justify-center"
                    aria-label="Decrease chapter"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || isAtMax}
                  onClick={() => void onIncrementChapter(media, tracked)}
                  className="rx-pill-cta flex-1 min-h-[34px] px-2.5 rounded-lg text-white text-xs font-semibold disabled:opacity-45"
                >
                  {isAtMax ? 'Completed' : '+1 Ch'}
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = parseInt(jumpInput, 10);
                  if (!Number.isFinite(num) || num < 0) return;
                  void onSetChapterNumber(media, num);
                  setJumpInput('');
                  setStatusMenuOpen(false);
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="number"
                  min={0}
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  placeholder="Jump to Ch #"
                  className="w-full min-h-[32px] rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] px-2 text-xs text-[var(--rx-text)]"
                />
                <button
                  type="submit"
                  className="min-h-[32px] px-2.5 rounded-lg bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-semibold"
                >
                  Go
                </button>
              </form>

              <div className="grid grid-cols-2 gap-1 pt-1 border-t border-[var(--rx-border)]">
                {MANGA_STATUS_BUTTONS.map((btn) => {
                  const isActive = tracked?.status === btn.value;
                  return (
                    <button
                      key={btn.value}
                      type="button"
                      onClick={() => {
                        void onToggleStatus(media, btn.value, tracked);
                        setStatusMenuOpen(false);
                      }}
                      className={`min-h-[32px] px-2 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 ${
                        isActive
                          ? 'rx-pill-cta border-transparent text-white'
                          : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                      }`}
                    >
                      {isActive && <Check className="w-3 h-3 shrink-0" />}
                      <span className="truncate">{btn.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setStatusMenuOpen(false);
                  onSelect(media);
                }}
                className="w-full min-h-[32px] rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[11px] font-semibold text-[var(--rx-text)]"
              >
                Open Full Info &amp; Notes
              </button>
            </div>
          )}
        </div>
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
    recordLastUsedSite,
    removeFromWatchlist,
  } = useVault();

  const mangaEntries = useMemo(
    () =>
      watchlistArray.filter((entry) =>
        isMangaMedia({type: entry.mediaType, format: entry.format})
      ),
    [watchlistArray]
  );

  const [mainSection, setMainSection] = useState<MainSection>(() =>
    mangaEntries.length > 0 ? 'library' : 'explore'
  );
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('ALL');
  const [categoryKey, setCategoryKey] = useState<MangaCategoryKey>('all');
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

  // Chapter Picker & Reader Modal state
  const [readerPickerMedia, setReaderPickerMedia] = useState<AnimeMedia | null>(null);
  const [pickerSourceMode, setPickerSourceMode] = useState<'auto' | 'mangadex_only' | 'extension'>('auto');
  const [pickerExtension, setPickerExtension] = useState<MangaExtension | null>(null);
  const [pickerChapters, setPickerChapters] = useState<MangaChapter[]>([]);
  const [pickerFallbackUrl, setPickerFallbackUrl] = useState('');
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerSortAsc, setPickerSortAsc] = useState(false);
  const [sourceAvailability, setSourceAvailability] = useState<Record<string, boolean> | null>(null);
  const [expandedBuckets, setExpandedBuckets] = useState<Record<number, boolean>>({0: true});
  const [activeReaderIdx, setActiveReaderIdx] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 320);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [categoryKey, status, genre, sort]);

  useEffect(() => {
    let active = true;
    if (page === 1) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError('');

    const activeCat =
      MANGA_CATEGORY_TABS.find((t) => t.key === categoryKey) ?? MANGA_CATEGORY_TABS[0];

    searchManga({
      search: debouncedQuery,
      countryOfOrigin: activeCat.country || '',
      format: activeCat.format || '',
      tagIn: activeCat.tagIn,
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
  }, [debouncedQuery, categoryKey, genre, status, sort, page]);

  const loadChaptersForPicker = useCallback(
    async (
      media: AnimeMedia,
      mode: 'auto' | 'mangadex_only' | 'extension',
      ext: MangaExtension | null
    ) => {
      setPickerLoading(true);
      try {
        const title = getPreferredTitle(media.title);
        const altTitles = [media.title.romaji, media.title.english, media.title.native].filter(
          (t): t is string => Boolean(t && t.trim())
        );
        const res = await fetchMangaChapters(title, mode === 'extension' ? ext : null, {
          altTitles,
          sourceMode: mode,
          countryOfOrigin: media.countryOfOrigin ?? null,
          mediaFormat: media.format ?? null,
        });
        setPickerChapters(res.chapters);
        setPickerFallbackUrl(res.fallbackExternalUrl);
        setExpandedBuckets({0: true});
      } finally {
        setPickerLoading(false);
      }
    },
    []
  );

  const enabledExtensions = useMemo(
    () => mangaExtensions.filter((e) => e.enabled),
    [mangaExtensions]
  );

  const handleOpenReaderSheet = useCallback(
    (media: AnimeMedia) => {
      setReaderPickerMedia(media);
      setPickerSourceMode('auto');
      setPickerExtension(null);
      setPickerChapters([]);
      setSourceAvailability(null);
      void loadChaptersForPicker(media, 'auto', null);

      const title = getPreferredTitle(media.title);
      const altTitles = [media.title.romaji, media.title.english, media.title.native].filter(
        (t): t is string => Boolean(t && t.trim())
      );
      const candidates = enabledExtensions.filter((ext) => {
        const o = media.countryOfOrigin;
        if (ext.origins && ext.origins.length > 0 && o) {
          return ext.origins.includes(o);
        }
        if (o === 'JP' && ext.id.includes('asura')) return false;
        return true;
      });
      void probeMangaSourcesAvailability(title, candidates, {
        altTitles,
        countryOfOrigin: media.countryOfOrigin ?? null,
        mediaFormat: media.format ?? null,
      })
        .then((avail) => {
          setSourceAvailability(avail);
        })
        .catch(() => undefined);
    },
    [loadChaptersForPicker, enabledExtensions]
  );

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
            {status: initialStatus, episodesWatched: 1, watchedEpisodeNumbers: [1]},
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
      const nextWatchedNums = (tracked.watchedEpisodeNumbers ?? []).filter((n) => n <= nextCount);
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

  const handleSetChapterNumber = useCallback(
    async (media: AnimeMedia, chapterNum: number) => {
      if (!user) {
        requestSignIn('Sign in with Google to update chapter progress.');
        return;
      }
      const total = media.chapters ?? watchlist[media.id]?.totalEpisodes ?? null;
      const clamped = total && total > 0 ? Math.min(total, Math.max(0, chapterNum)) : Math.max(0, chapterNum);
      setCardBusy(media.id, true);
      try {
        await upsertWatchlist(media, {
          episodesWatched: clamped,
          status:
            total && total > 0 && clamped >= total
              ? 'completed'
              : clamped > 0
              ? 'watching'
              : 'watch_later',
        });
      } finally {
        setCardBusy(media.id, false);
      }
    },
    [user, requestSignIn, watchlist, setCardBusy, upsertWatchlist]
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
    const q = query.trim().toLowerCase();
    return mangaEntries
      .filter((entry) => {
        if (libraryFilter !== 'ALL' && entry.status !== libraryFilter) return false;
        if (categoryKey === 'JP' || categoryKey === 'KR' || categoryKey === 'CN') {
          if (entry.countryOfOrigin !== categoryKey) return false;
        } else if (categoryKey === 'one_shot') {
          if (entry.format !== 'ONE_SHOT') return false;
        } else if (categoryKey === 'novel') {
          if (entry.format !== 'NOVEL') return false;
        } else if (categoryKey === 'webtoon') {
          if (entry.countryOfOrigin !== 'KR' && entry.countryOfOrigin !== 'CN') return false;
        }
        if (q && !entry.title.toLowerCase().includes(q)) return false;
        return true;
      })
      .map((entry) => ({
        entry,
        media: entryToAnimeMedia(entry),
      }));
  }, [libraryFilter, mangaEntries, categoryKey, query]);

  const continueReading = useMemo(
    () => mangaEntries.find((entry) => entry.status === 'watching') ?? null,
    [mangaEntries]
  );

  const compatibleExtensions = useMemo(() => {
    if (!readerPickerMedia) return enabledExtensions;
    const o = readerPickerMedia.countryOfOrigin;
    return enabledExtensions.filter((ext) => {
      if (ext.id === 'mangadex' || ext.name.toLowerCase().includes('mangadex')) {
        return false; // Standalone MangaDex tab handles MangaDex directly without duplicates
      }
      if (ext.origins && ext.origins.length > 0 && o) {
        if (!ext.origins.includes(o)) return false;
      }
      if (o === 'JP' && ext.id.includes('asura')) return false;
      if (sourceAvailability && sourceAvailability[ext.id] === false) return false;
      return true;
    });
  }, [enabledExtensions, readerPickerMedia, sourceAvailability]);

  const orderedPickerChapters = useMemo(() => {
    return pickerSortAsc ? pickerChapters : [...pickerChapters].reverse();
  }, [pickerChapters, pickerSortAsc]);

  const pickerBuckets = useMemo(() => {
    const SIZE = 50;
    const buckets: {index: number; label: string; items: {chapter: MangaChapter; originalIdx: number}[]}[] = [];
    for (let i = 0; i < orderedPickerChapters.length; i += SIZE) {
      const slice = orderedPickerChapters.slice(i, i + SIZE).map((ch) => ({
        chapter: ch,
        originalIdx: pickerChapters.findIndex((orig) => orig.id === ch.id),
      }));
      const firstLabel = slice[0]?.chapter.chapterNumber || `${i + 1}`;
      const lastLabel = slice[slice.length - 1]?.chapter.chapterNumber || `${i + slice.length}`;
      buckets.push({
        index: Math.floor(i / SIZE),
        label: `Chapters ${firstLabel} – ${lastLabel}`,
        items: slice,
      });
    }
    return buckets;
  }, [orderedPickerChapters, pickerChapters]);

  const activeExtensionLabel =
    enabledExtensions.length > 0 ? `${enabledExtensions.length} sources ready` : 'MangaDex';

  return (
    <div className="space-y-5 pb-8">
      {/* Continue Reading Quick-Resume Bar */}
      {continueReading && (
        <section className="rx-glass-card rounded-2xl border-[var(--rx-accent)]/40 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onSelectMedia(entryToAnimeMedia(continueReading))}
              className="w-12 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0 border border-[var(--rx-border)]"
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
                <h2 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)] truncate hover:text-[var(--rx-accent-text)]">
                  {continueReading.title}
                </h2>
              </button>
              <div className="text-xs font-mono text-[var(--rx-text-muted)] tabular-nums">
                Ch {continueReading.episodesWatched} / {continueReading.totalEpisodes ?? '?'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void incrementEpisode(continueReading)}
              className="rx-pill-cta min-h-[40px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>+1 Ch</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenReaderSheet(entryToAnimeMedia(continueReading))}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
              <span>Read Ch. {continueReading.episodesWatched + 1}</span>
            </button>
          </div>
        </section>
      )}

      {/* Header + Top Switch (My Library | Explore) + Extensions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] gap-1 self-start">
          <button
            type="button"
            onClick={() => setMainSection('library')}
            className={`min-h-[38px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
              mainSection === 'library'
                ? 'rx-pill-cta text-white'
                : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
            }`}
          >
            My Library ({mangaEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setMainSection('explore')}
            className={`min-h-[38px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
              mainSection === 'explore'
                ? 'rx-pill-cta text-white'
                : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
            }`}
          >
            Explore
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowExtensions((v) => !v)}
          className={`min-h-[40px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap self-start sm:self-auto ${
            showExtensions
              ? 'rx-pill-cta border-transparent text-white'
              : 'rx-glass-card text-[var(--rx-text)] hover:border-[var(--rx-accent)]/60'
          }`}
        >
          <Puzzle className="w-4 h-4" />
          <span>Extensions ({enabledExtensions.length} active)</span>
        </button>
      </div>

      {!user && (
        <div className="rx-glass-card rounded-2xl border-[var(--rx-accent)]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-display text-sm font-semibold text-[var(--rx-text)]">
              Sync chapters &amp; reading lists with Firestore
            </h2>
            <p className="text-xs text-[var(--rx-text-muted)]">
              Sign in to save +1 Ch progress and toggle Reading, Read Later, Completed, or Dropped across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={() => requestSignIn('Sign in to save manga progress to Firestore.')}
            className="rx-pill-cta min-h-[40px] px-4 rounded-xl text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Sign In
          </button>
        </div>
      )}

      {showExtensions && <MangaExtensionsManager />}

      {/* My Library Status Pills */}
      {mainSection === 'library' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLibraryFilter('ALL')}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
              libraryFilter === 'ALL'
                ? 'rx-pill-cta border-transparent text-white'
                : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text-muted)]'
            }`}
          >
            All ({mangaEntries.length})
          </button>
          {MANGA_STATUS_BUTTONS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setLibraryFilter(tab.value)}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                libraryFilter === tab.value
                  ? 'rx-pill-cta border-transparent text-white'
                  : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text-muted)]'
              }`}
            >
              {tab.label} ({shelfCounts[tab.value]})
            </button>
          ))}
        </div>
      )}

      {/* Search + Sort Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              mainSection === 'explore'
                ? 'Search manga, manhwa, manhua...'
                : 'Filter your manga library...'
            }
            className="w-full min-h-[46px] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] pl-10 pr-10 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Clear manga search"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {mainSection === 'explore' && (
            <div className="flex items-center gap-2 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] px-3.5 min-h-[46px]">
              <SlidersHorizontal className="w-4 h-4 text-[var(--rx-accent-bright)]" />
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                aria-label="Sort manga"
                className="bg-transparent text-sm text-[var(--rx-text)] focus:outline-none"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[var(--rx-surface)] text-[var(--rx-text)]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          {(query || categoryKey !== 'all' || status || genre) && (
            <button
              onClick={() => {
                setQuery('');
                setDebouncedQuery('');
                setCategoryKey('all');
                setStatus('');
                setGenre('');
                setSort('TRENDING_DESC');
                setPage(1);
              }}
              className="min-h-[46px] px-3.5 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] text-xs font-medium text-[var(--rx-text-muted)] flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Category/Format + Explore Status/Genre Filters */}
      <div className="space-y-3">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {MANGA_CATEGORY_TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setCategoryKey(tab.key)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                categoryKey === tab.key
                  ? 'rx-pill-cta text-white'
                  : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
          {mainSection === 'explore' &&
            STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                onClick={() => setStatus(opt.value)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                  status === opt.value
                    ? 'bg-[var(--rx-secondary)] text-white'
                    : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
        </div>

        {mainSection === 'explore' && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              onClick={() => setGenre('')}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium shrink-0 transition-colors ${
                genre === ''
                  ? 'rx-pill-cta text-white'
                  : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
              }`}
            >
              All Genres
            </button>
            {ANILIST_GENRES.map((g) => (
              <button
                key={g}
                onClick={() => setGenre(genre === g ? '' : g)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium shrink-0 transition-colors ${
                  genre === g
                    ? 'rx-pill-cta text-white'
                    : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Content Grid */}
      {mainSection === 'library' ? (
        trackedShelfItems.length === 0 ? (
          <div className="rx-glass-card rounded-2xl p-10 text-center space-y-3">
            <h3 className="font-display text-base font-semibold text-[var(--rx-text)]">
              {libraryFilter === 'ALL'
                ? 'Your Manga Library is empty'
                : `Nothing in ${MANGA_STATUS_LABELS[libraryFilter]} yet`}
            </h3>
            <p className="text-xs text-[var(--rx-text-muted)]">
              Explore Manga, Manhwa &amp; Manhua and tap Read or Status to build your library.
            </p>
            <button
              type="button"
              onClick={() => setMainSection('explore')}
              className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-white text-xs font-semibold"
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
                activeExtensionLabel={activeExtensionLabel}
                onSelect={onSelectMedia}
                onOpenReaderSheet={handleOpenReaderSheet}
                onIncrementChapter={handleIncrementChapter}
                onDecrementChapter={handleDecrementChapter}
                onSetChapterNumber={handleSetChapterNumber}
                onToggleStatus={handleToggleStatus}
              />
            ))}
          </div>
        )
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({length: 8}).map((_, idx) => (
            <div key={idx} className="h-52 rounded-2xl bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="rx-glass-card rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-[var(--rx-text-muted)]">{error}</p>
          <button
            onClick={() => setPage(1)}
            className="rx-pill-cta min-h-[44px] px-5 rounded-xl text-sm font-medium text-white"
          >
            Retry
          </button>
        </div>
      ) : results.length === 0 ? (
        <div className="rx-glass-card rounded-2xl p-10 text-center space-y-2">
          <h3 className="font-display text-base font-semibold text-[var(--rx-text)]">
            No matching titles
          </h3>
          <p className="text-xs text-[var(--rx-text-muted)]">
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
                activeExtensionLabel={activeExtensionLabel}
                onSelect={onSelectMedia}
                onOpenReaderSheet={handleOpenReaderSheet}
                onIncrementChapter={handleIncrementChapter}
                onDecrementChapter={handleDecrementChapter}
                onSetChapterNumber={handleSetChapterNumber}
                onToggleStatus={handleToggleStatus}
              />
            ))}
          </div>

          {results.length >= 24 && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={loadingMore}
                className="min-h-[44px] px-6 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-sm font-medium text-[var(--rx-text)] transition-colors disabled:opacity-50"
              >
                {loadingMore ? 'Loading more...' : 'Load More Titles'}
              </button>
            </div>
          )}
        </>
      )}

      {/* Extension Selector & Collapsible Chapter Picker Modal */}
      {readerPickerMedia && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 pb-[env(safe-area-inset-bottom)]"
          role="dialog"
          aria-modal="true"
          aria-label="Choose source and chapter"
        >
          <div className="w-full sm:max-w-xl max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--rx-surface)] border border-[var(--rx-border)] shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[var(--rx-border)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-[var(--rx-text)] truncate">
                  {getPreferredTitle(readerPickerMedia.title)}
                </h2>
                <p className="text-xs text-[var(--rx-text-muted)]">
                  Select Source &amp; Chapter
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReaderPickerMedia(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--rx-bg)] flex items-center justify-center text-[var(--rx-text)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Source / Extension Selector Pills */}
            <div className="p-3 border-b border-[var(--rx-border)] space-y-2 bg-[var(--rx-bg)]/50 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setPickerSourceMode('auto');
                    setPickerExtension(null);
                    void loadChaptersForPicker(readerPickerMedia, 'auto', null);
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border ${
                    pickerSourceMode === 'auto'
                      ? 'rx-pill-cta border-transparent text-white'
                      : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)]'
                  }`}
                >
                  Auto Cascade
                </button>
                {sourceAvailability?.mangadex !== false && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSourceMode('mangadex_only');
                      setPickerExtension(null);
                      void loadChaptersForPicker(readerPickerMedia, 'mangadex_only', null);
                    }}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border ${
                      pickerSourceMode === 'mangadex_only'
                        ? 'rx-pill-cta border-transparent text-white'
                        : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)]'
                    }`}
                  >
                    MangaDex
                  </button>
                )}
                {compatibleExtensions.map((ext) => (
                  <button
                    key={ext.id}
                    type="button"
                    onClick={() => {
                      setPickerSourceMode('extension');
                      setPickerExtension(ext);
                      void loadChaptersForPicker(readerPickerMedia, 'extension', ext);
                    }}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border ${
                      pickerSourceMode === 'extension' && pickerExtension?.id === ext.id
                        ? 'rx-pill-cta border-transparent text-white'
                        : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)]'
                    }`}
                  >
                    {ext.name}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setPickerSortAsc((v) => !v)}
                  className="inline-flex items-center gap-1 text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] font-medium"
                >
                  <ArrowDownUp className="w-3.5 h-3.5" />
                  <span>{pickerSortAsc ? 'Ascending (Ch. 1 → Latest)' : 'Latest First'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url =
                      pickerFallbackUrl ||
                      formatExtensionSearchUrl(
                        pickerExtension?.urlTemplate || 'https://mangadex.org/titles?q={query}',
                        getPreferredTitle(readerPickerMedia.title)
                      );
                    void recordLastUsedSite(
                      readerPickerMedia,
                      pickerExtension?.name || 'MangaDex',
                      url
                    );
                    void openExternalReaderUrl(url);
                  }}
                  className="inline-flex items-center gap-1 text-[var(--rx-accent-text)] font-semibold hover:underline"
                >
                  <span>Open in Browser</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Collapsible Chapters List */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 pb-8 space-y-2.5">
              {pickerLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--rx-accent)]" />
                  <span className="text-xs text-[var(--rx-text-muted)]">Indexing chapters...</span>
                </div>
              ) : pickerChapters.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-xs text-[var(--rx-text-muted)]">
                    No direct chapters matched on this extension. Switch extension above or open in browser.
                  </p>
                  {pickerFallbackUrl && (
                    <button
                      type="button"
                      onClick={() => void openExternalReaderUrl(pickerFallbackUrl)}
                      className="rx-pill-cta min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                    >
                      <span>Open in Browser</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                pickerBuckets.map((bucket) => {
                  const isOpen = expandedBuckets[bucket.index] ?? bucket.index === 0;
                  const readCount = watchlist[readerPickerMedia.id]?.episodesWatched ?? 0;
                  return (
                    <div
                      key={bucket.index}
                      className="rounded-2xl border border-[var(--rx-border)] bg-[var(--rx-bg)]/60 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBuckets((prev) => ({
                            ...prev,
                            [bucket.index]: !isOpen,
                          }))
                        }
                        className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-[var(--rx-text)] hover:bg-[var(--rx-surface-hover)]"
                      >
                        <span>{bucket.label}</span>
                        <span className="inline-flex items-center gap-1 text-[var(--rx-text-muted)]">
                          <span>{bucket.items.length}</span>
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="p-2 pt-0 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {bucket.items.map(({chapter, originalIdx}) => {
                            const isRead =
                              chapter.numericChapter !== null &&
                              chapter.numericChapter > 0 &&
                              chapter.numericChapter <= readCount;
                            return (
                              <button
                                key={chapter.id}
                                type="button"
                                onClick={() => {
                                  void recordLastUsedSite(
                                    readerPickerMedia,
                                    pickerExtension?.name || chapter.scanlationGroup || 'MangaDex',
                                    chapter.url
                                  );
                                  setActiveReaderIdx(originalIdx >= 0 ? originalIdx : 0);
                                }}
                                className={`min-h-[42px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                                  isRead
                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-[var(--rx-text-muted)]'
                                    : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)] hover:border-[var(--rx-accent)]'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold truncate">{chapter.label}</div>
                                  {chapter.scanlationGroup && (
                                    <div className="text-[10px] text-[var(--rx-text-muted)] truncate">
                                      {chapter.scanlationGroup}
                                    </div>
                                  )}
                                </div>
                                {isRead && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Built-in Manga Reader Overlay */}
      {readerPickerMedia && activeReaderIdx !== null && pickerChapters.length > 0 && (
        <MangaReaderOverlay
          mangaTitle={getPreferredTitle(readerPickerMedia.title)}
          chapters={pickerChapters}
          initialChapterIndex={activeReaderIdx}
          dataSaver={preferences.dataSaver}
          origin={readerPickerMedia.countryOfOrigin ?? null}
          availableExtensions={compatibleExtensions}
          sourceAvailability={sourceAvailability}
          activeSourceLabel={pickerExtension?.name || (pickerSourceMode === 'mangadex_only' ? 'MangaDex' : 'Auto')}
          onSwitchSource={(mode, ext) => {
            setPickerSourceMode(mode);
            setPickerExtension(ext || null);
            void loadChaptersForPicker(readerPickerMedia, mode, ext || null);
          }}
          onClose={() => setActiveReaderIdx(null)}
          onAutoTrackChapter={(chNum) => {
            if (user) {
              void handleSetChapterNumber(readerPickerMedia, chNum);
            }
          }}
        />
      )}
    </div>
  );
};
