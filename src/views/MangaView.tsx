import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowDownUp,
  ArrowLeft,
  BookmarkCheck,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Filter,
  HardDrive,
  Loader2,
  Minus,
  Puzzle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {MangaExtensionsManager} from '../components/MangaExtensionsManager';
import {RecentSearchesDropdown} from '../components/RecentSearchesDropdown';
import {RyuxyLoader} from '../components/RyuxyLoader';
import {useVault} from '../context/VaultContext';
import {
  bookToAnimeMedia,
  fetchTrendingClassics,
  INSTANT_CLASSIC_SEEDS,
  isBookDirectlyReadable,
  offlineBookToCatalogItem,
  readTrendingClassicsSync,
  searchBooksCatalog,
} from '../services/booksCatalog';
import {
  dedupeMediaPreserveLibrary,
  isBookMedia,
  isMangaCtaReRead,
} from '../services/mediaUtils';
import {
  deleteOfflineBook,
  getAllOfflineBooks,
  saveOfflineBookFile,
} from '../services/offlineBooks';
import {addRecentSearch} from '../services/searchHistory';
import {isSafeExternalUrl} from '../services/urlSafety';

const LazyMangaReaderOverlay = React.lazy(() =>
  import('../components/MangaReaderOverlay').then((m) => ({default: m.MangaReaderOverlay}))
);
const LazyBookReaderModal = React.lazy(() =>
  import('../components/BookReaderModal').then((m) => ({default: m.BookReaderModal}))
);
import {
  ANILIST_GENRES,
  getOriginLabel,
  getPreferredTitle,
  isMangaMedia,
  searchManga,
} from '../services/anilist';
import {
  MangaFetchSourceMode,
  fetchMangaChapters,
  fetchMangaPages,
  formatExtensionSearchUrl,
  openExternalReaderUrl,
  probeMangaSourcesAvailability,
} from '../services/mangaReader';
import {
  deleteOfflineChapter,
  deleteOfflineManga,
  formatStorageBytes,
  getAllOfflineChapters,
  offlineRecordToMangaChapter,
  saveOfflineChapter,
} from '../services/offlineManga';
import {
  SuwayomiSourceInfo,
  fetchSuwayomiChaptersForSource,
  fetchSuwayomiSources,
} from '../services/suwayomi';
import {
  AnimeMedia,
  BookCatalogItem,
  CountryCode,
  MangaChapter,
  MangaExtension,
  MediaStatus,
  OfflineBookRecord,
  OfflineChapterRecord,
  WatchStatus,
  WatchlistEntry,
} from '../types/anime';

function toTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof ts === 'object' && ts !== null) {
    if ('toMillis' in ts && typeof (ts as {toMillis: () => number}).toMillis === 'function') {
      return (ts as {toMillis: () => number}).toMillis();
    }
    if ('seconds' in ts) {
      return Number((ts as {seconds: number}).seconds) * 1000;
    }
  }
  return 0;
}

interface MangaViewProps {
  onSelectMedia: (media: AnimeMedia) => void;
}

type MainSection = 'explore' | 'library' | 'books' | 'downloads';
type LibraryFilter = 'ALL' | WatchStatus;
type BookFilterKey = 'all' | 'reading' | 'saved' | 'imported' | 'completed';
type LibrarySort = 'recent' | 'title_asc' | 'progress_desc' | 'score_desc';
type BatchDownloadMode = 'next1' | 'next5' | 'all';

const BOOK_FILTER_PILLS: {id: BookFilterKey; label: string}[] = [
  {id: 'all', label: 'All Readable'},
  {id: 'reading', label: 'Currently Reading'},
  {id: 'saved', label: 'Saved'},
  {id: 'imported', label: 'Imported'},
  {id: 'completed', label: 'Completed'},
];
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

const LIBRARY_SORT_OPTIONS: {value: LibrarySort; label: string}[] = [
  {value: 'recent', label: 'Recently Updated'},
  {value: 'title_asc', label: 'Title A–Z'},
  {value: 'progress_desc', label: 'Most Chapters'},
  {value: 'score_desc', label: 'Highest Rated'},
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
    status: entry.mediaStatus ?? null,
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
  offlineCount: number;
  downloadProgress?: {done: number; total: number};
  activeExtensionLabel: string;
  onSelect: (media: AnimeMedia) => void;
  onOpenReaderSheet: (media: AnimeMedia) => void;
  onBatchDownload: (
    media: AnimeMedia,
    mode: BatchDownloadMode,
    chaptersRead: number
  ) => Promise<void>;
  onIncrementChapter: (media: AnimeMedia, tracked?: WatchlistEntry) => Promise<void>;
  onDecrementChapter: (media: AnimeMedia, tracked: WatchlistEntry) => Promise<void>;
  onSetChapterNumber: (media: AnimeMedia, chapterNumber: number) => Promise<void>;
  onToggleStatus: (
    media: AnimeMedia,
    nextStatus: WatchStatus,
    tracked?: WatchlistEntry
  ) => Promise<void>;
}

const MangaTrackerCard: React.FC<MangaTrackerCardProps> = React.memo(({
  media,
  tracked,
  dataSaver,
  busy,
  offlineCount,
  downloadProgress,
  activeExtensionLabel,
  onSelect,
  onOpenReaderSheet,
  onBatchDownload,
  onIncrementChapter,
  onDecrementChapter,
  onSetChapterNumber,
  onToggleStatus,
}) => {
  const [imgError, setImgError] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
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

  const isCompletedCta = isMangaCtaReRead(chaptersRead, totalChapters, tracked?.status);

  return (
    <article className="w-full max-w-full min-w-0 box-border py-3.5 px-1 flex flex-col justify-between gap-2.5 transition-colors hover:bg-white/[0.02] relative">
      <div className="flex gap-3 w-full max-w-full min-w-0 overflow-x-hidden">
        <button
          type="button"
          onClick={() => onSelect(media)}
          className="relative w-20 sm:w-22 aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-[var(--rx-border)] shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)]"
        >
          {!imgError && coverUrl ? (
            <img
              src={coverUrl}
              alt={title}
              loading="lazy"
              decoding="async"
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

        <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
          <div className="space-y-0.5">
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

          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
              <span className="text-[var(--rx-text-muted)]">Chapters</span>
              <span className="text-[var(--rx-text)] font-semibold flex items-center gap-1">
                {isAtMax && <Check className="w-3 h-3 text-emerald-400" />}
                <span>
                  {totalChapters
                    ? `${chaptersRead} / ${totalChapters}${media.status === 'RELEASING' ? '+' : ''} Ch`
                    : `${chaptersRead} Ch · Ongoing`}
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

      {/* Clean Action Row: Read + Download + Status */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onOpenReaderSheet(media)}
          className="rx-pill-cta flex-1 min-h-[38px] px-3 rounded-xl text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isCompletedCta
              ? 'Re-read Ch. 1'
              : chaptersRead > 0
              ? `Continue Ch. ${nextChapter}`
              : 'Read Ch. 1'}
          </span>
        </button>

        {/* Compact Offline Download Button & Popover */}
        <div className="relative shrink-0">
          <button
            type="button"
            disabled={Boolean(downloadProgress)}
            onClick={() => {
              setStatusMenuOpen(false);
              setDownloadMenuOpen((v) => !v);
            }}
            aria-label={`Download chapters for ${title}`}
            title={
              downloadProgress
                ? `Downloading ${downloadProgress.done}/${downloadProgress.total}`
                : offlineCount > 0
                ? `${offlineCount} chapter${offlineCount === 1 ? '' : 's'} cached offline`
                : 'Download chapters for offline reading'
            }
            className={`min-h-[40px] w-[40px] rounded-xl border flex items-center justify-center relative transition-colors ${
              downloadProgress
                ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)] text-[var(--rx-accent-bright)]'
                : offlineCount > 0
                ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] hover:border-[var(--rx-accent)]/50'
            }`}
          >
            {downloadProgress ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : offlineCount > 0 ? (
              <Check className="w-4 h-4" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            {(downloadProgress || offlineCount > 0) && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[16px] px-1 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[9px] font-mono font-bold text-[var(--rx-text)] flex items-center justify-center tabular-nums">
                {downloadProgress
                  ? `${downloadProgress.done}/${downloadProgress.total}`
                  : offlineCount}
              </span>
            )}
          </button>

          {downloadMenuOpen && (
            <div className="absolute right-0 bottom-full mb-2 w-48 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] shadow-2xl p-2 space-y-1 z-30">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--rx-text-muted)]">
                Offline Cache {offlineCount > 0 ? `(${offlineCount} saved)` : ''}
              </div>
              <button
                type="button"
                onClick={() => {
                  setDownloadMenuOpen(false);
                  void onBatchDownload(media, 'next1', chaptersRead);
                }}
                className="w-full min-h-[34px] px-2.5 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-accent-soft)] border border-[var(--rx-border)] text-left text-xs font-semibold text-[var(--rx-text)] flex items-center justify-between"
              >
                <span>Next 1 Chapter</span>
                <Download className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDownloadMenuOpen(false);
                  void onBatchDownload(media, 'next5', chaptersRead);
                }}
                className="w-full min-h-[34px] px-2.5 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-accent-soft)] border border-[var(--rx-border)] text-left text-xs font-semibold text-[var(--rx-text)] flex items-center justify-between"
              >
                <span>Next 5 Chapters</span>
                <Download className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDownloadMenuOpen(false);
                  void onBatchDownload(media, 'all', chaptersRead);
                }}
                className="w-full min-h-[34px] px-2.5 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-accent-soft)] border border-[var(--rx-border)] text-left text-xs font-semibold text-[var(--rx-text)] flex items-center justify-between"
              >
                <span>All Available</span>
                <HardDrive className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDownloadMenuOpen(false);
                  onOpenReaderSheet(media);
                }}
                className="w-full min-h-[32px] px-2.5 rounded-xl text-center text-[11px] font-medium text-[var(--rx-accent-text)] hover:bg-white/5"
              >
                Browse Chapter List
              </button>
            </div>
          )}
        </div>

        <div className="relative shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setDownloadMenuOpen(false);
              setStatusMenuOpen((v) => !v);
            }}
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
                  const lockedReleasing =
                    btn.value === 'completed' && media.status === 'RELEASING';
                  return (
                    <button
                      key={btn.value}
                      type="button"
                      disabled={lockedReleasing}
                      title={
                        lockedReleasing
                          ? 'Ongoing titles cannot be marked Completed until finished'
                          : undefined
                      }
                      onClick={() => {
                        if (lockedReleasing) return;
                        void onToggleStatus(media, btn.value, tracked);
                        setStatusMenuOpen(false);
                      }}
                      className={`min-h-[32px] px-2 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 ${
                        isActive
                          ? 'rx-pill-cta border-transparent text-white'
                          : lockedReleasing
                          ? 'bg-[var(--rx-bg)]/40 border-[var(--rx-border)] text-[var(--rx-text-muted)] opacity-50 cursor-not-allowed'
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
});

export const MangaView: React.FC<MangaViewProps> = ({onSelectMedia}) => {
  const {
    user,
    watchlist,
    watchlistArray,
    mangaExtensions,
    installedExtPkgs,
    preferences,
    requestSignIn,
    upsertWatchlist,
    incrementEpisode,
    trackMangaChapterCompletion,
    recordLastUsedSite,
    removeFromWatchlist,
  } = useVault();

  const mangaEntries = useMemo(
    () =>
      watchlistArray.filter(
        (entry) =>
          !isBookMedia({type: entry.mediaType, format: entry.format}) &&
          isMangaMedia({type: entry.mediaType, format: entry.format})
      ),
    [watchlistArray]
  );

  const [mainSection, setMainSection] = useState<MainSection>(() =>
    mangaEntries.length > 0 ? 'library' : 'explore'
  );
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('ALL');
  const [librarySort, setLibrarySort] = useState<LibrarySort>('recent');
  const [categoryKey, setCategoryKey] = useState<MangaCategoryKey>('all');
  const [status, setStatus] = useState<MediaStatus | ''>('');
  const [genre, setGenre] = useState('');
  const [sort, setSort] = useState<
    'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC' | 'START_DATE_DESC'
  >('POPULARITY_DESC');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [page, setPage] = useState(1);

  const [results, setResults] = useState<AnimeMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [error, setError] = useState('');
  const [showExtensions, setShowExtensions] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<number, boolean>>({});
  const [offlineRecords, setOfflineRecords] = useState<OfflineChapterRecord[]>([]);
  const [downloadingChapterIds, setDownloadingChapterIds] = useState<Record<string, boolean>>({});
  const [cardDownloadProgress, setCardDownloadProgress] = useState<
    Record<number, {done: number; total: number}>
  >({});

  // Books & Light Novels Vault state
  const [bookQuery, setBookQuery] = useState('');
  const [debouncedBookQuery, setDebouncedBookQuery] = useState('');
  const [bookFilter, setBookFilter] = useState<BookFilterKey>('all');
  const [bookCatalog, setBookCatalog] = useState<BookCatalogItem[]>([]);
  const [instantBooks, setInstantBooks] = useState<BookCatalogItem[]>(() => {
    const seeded = readTrendingClassicsSync();
    return seeded.length > 0 ? seeded : INSTANT_CLASSIC_SEEDS;
  });
  const [booksLoading, setBooksLoading] = useState(false);
  const [booksError, setBooksError] = useState('');
  const [brokenBookCovers, setBrokenBookCovers] = useState<Record<number, boolean>>({});
  const [offlineBooks, setOfflineBooks] = useState<OfflineBookRecord[]>([]);
  const [activeBookReader, setActiveBookReader] = useState<{
    book: BookCatalogItem;
    offline?: OfflineBookRecord | null;
  } | null>(null);
  const [activeBookPreview, setActiveBookPreview] = useState<{
    book: BookCatalogItem;
    embedUrl: string;
    externalUrl: string;
  } | null>(null);
  const bookImportInputRef = React.useRef<HTMLInputElement | null>(null);
  const bookAttachInputRef = React.useRef<HTMLInputElement | null>(null);
  const pendingAttachBookRef = React.useRef<BookCatalogItem | null>(null);

  // Chapter Picker & Reader Modal state
  const [readerPickerMedia, setReaderPickerMedia] = useState<AnimeMedia | null>(null);
  const [pickerSourceMode, setPickerSourceMode] = useState<MangaFetchSourceMode | 'suwayomi'>('auto');
  const [pickerExtension, setPickerExtension] = useState<MangaExtension | null>(null);
  const [pickerSuwayomiSource, setPickerSuwayomiSource] = useState<SuwayomiSourceInfo | null>(null);
  const [suwayomiSources, setSuwayomiSources] = useState<SuwayomiSourceInfo[]>([]);
  const [pickerChapters, setPickerChapters] = useState<MangaChapter[]>([]);
  const [pickerFallbackUrl, setPickerFallbackUrl] = useState('');
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerSortAsc, setPickerSortAsc] = useState(false);
  const [sourceAvailability, setSourceAvailability] = useState<Record<string, boolean> | null>(null);
  const [expandedBuckets, setExpandedBuckets] = useState<Record<number, boolean>>({0: true});
  const [activeReaderIdx, setActiveReaderIdx] = useState<number | null>(null);

  const reloadOfflineRecords = useCallback(() => {
    void getAllOfflineChapters()
      .then((list) => setOfflineRecords(list))
      .catch(() => undefined);
    void getAllOfflineBooks()
      .then((list) => setOfflineBooks(list))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    reloadOfflineRecords();
  }, [reloadOfflineRecords]);

  const pickerReqIdRef = useRef(0);
  const probeReqIdRef = useRef(0);
  const activePickerMediaIdRef = useRef<number | null>(null);

  useEffect(() => {
    activePickerMediaIdRef.current = readerPickerMedia?.id ?? null;
    if (!readerPickerMedia) {
      pickerReqIdRef.current += 1;
      probeReqIdRef.current += 1;
    }
  }, [readerPickerMedia]);

  useEffect(() => {
    const isReading = activeReaderIdx !== null || Boolean(activeBookReader);
    try {
      window.dispatchEvent(
        new CustomEvent('ryuxy:manga-reading', {detail: {active: isReading}})
      );
    } catch {
      // ignore
    }
    return () => {
      if (isReading) {
        try {
          window.dispatchEvent(
            new CustomEvent('ryuxy:manga-reading', {detail: {active: false}})
          );
        } catch {
          // ignore
        }
      }
    };
  }, [activeReaderIdx, activeBookReader]);

  useEffect(() => {
    const trimmed = bookQuery.trim();
    if (!trimmed) {
      setDebouncedBookQuery('');
      return;
    }
    if (trimmed.length < 3) return;
    const t = setTimeout(() => {
      setDebouncedBookQuery(trimmed);
    }, 200);
    return () => clearTimeout(t);
  }, [bookQuery]);

  useEffect(() => {
    if (mainSection !== 'books') return;
    let active = true;
    const controller = new AbortController();
    setBooksError('');

    if (debouncedBookQuery.trim()) {
      setBooksLoading(true);
      searchBooksCatalog(debouncedBookQuery, {
        signal: controller.signal,
        onUpdate: (fresh) => {
          if (active && !controller.signal.aborted && fresh.length > 0) {
            setBookCatalog(fresh);
          }
        },
      })
        .then((items) => {
          if (!active || controller.signal.aborted) return;
          setBookCatalog(items);
        })
        .catch((err) => {
          if (!active || controller.signal.aborted) return;
          setBooksError(err instanceof Error ? err.message : 'Unable to search Books catalog.');
        })
        .finally(() => {
          if (active && !controller.signal.aborted) {
            setBooksLoading(false);
          }
        });
    } else {
      setBooksLoading(false);
      fetchTrendingClassics(controller.signal, (fresh) => {
        if (active && !controller.signal.aborted && fresh.length > 0) {
          setInstantBooks(fresh);
        }
      })
        .then((books) => {
          if (!active || controller.signal.aborted || books.length === 0) return;
          setInstantBooks(books);
        })
        .catch(() => {
          // Pre-seeded 12 full-EPUB classics stay visible offline
        });
    }

    return () => {
      active = false;
      controller.abort();
    };
  }, [mainSection, debouncedBookQuery]);

  const handleImportBookFile = useCallback(
    async (file: File, targetBook?: BookCatalogItem | null) => {
      try {
        const rec = await saveOfflineBookFile({
          file,
          fileName: file.name,
          targetBook,
        });
        reloadOfflineRecords();
        const catalogItem = targetBook ?? offlineBookToCatalogItem(rec);
        if (user) {
          void upsertWatchlist(
            bookToAnimeMedia(catalogItem),
            {
              status: 'watching',
              episodesWatched: rec.lastPage || 1,
            },
            !watchlist[rec.id]
          ).catch(() => undefined);
        }
        setActiveBookReader({book: catalogItem, offline: rec});
      } catch (err) {
        setBooksError(err instanceof Error ? err.message : 'Failed to import book file.');
      }
    },
    [reloadOfflineRecords, user, upsertWatchlist, watchlist]
  );

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      setPage(1);
      return;
    }
    if (trimmed.length < 3) return;
    const t = setTimeout(() => {
      setDebouncedQuery(trimmed);
      setPage(1);
      addRecentSearch(trimmed);
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [categoryKey, status, genre, sort]);

  useEffect(() => {
    if (mainSection === 'downloads' || mainSection === 'books') return;
    let active = true;
    const controller = new AbortController();
    if (page === 1) {
      setHasMore(false);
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
      signal: controller.signal,
      onUpdate:
        page === 1
          ? (fresh) => {
              if (!active || controller.signal.aborted || fresh.length === 0) return;
              setResults(fresh);
              setHasMore(fresh.length >= 24);
            }
          : undefined,
    })
      .then((items) => {
        if (!active || controller.signal.aborted) return;
        setHasMore(items.length >= 24);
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
        if (!active || controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to load manga directory.');
      })
      .finally(() => {
        if (active && !controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [mainSection, debouncedQuery, categoryKey, genre, status, sort, page, retryTick]);

  const loadChaptersForPicker = useCallback(
    async (
      media: AnimeMedia,
      mode: MangaFetchSourceMode | 'suwayomi',
      ext: MangaExtension | null,
      suwayomiSrc?: SuwayomiSourceInfo | null
    ) => {
      const reqId = ++pickerReqIdRef.current;
      setPickerLoading(true);
      try {
        const title = getPreferredTitle(media.title);
        const altTitles = [
          media.title.romaji,
          media.title.english,
          media.title.native,
          ...(media.synonyms ?? []),
        ].filter((t): t is string => Boolean(t && t.trim()));

        if (mode === 'suwayomi' && suwayomiSrc) {
          const list = await fetchSuwayomiChaptersForSource(
            suwayomiSrc.id,
            suwayomiSrc.displayName,
            [title, ...altTitles]
          );
          if (reqId !== pickerReqIdRef.current || activePickerMediaIdRef.current !== media.id) {
            return;
          }
          setPickerChapters(list);
          setPickerFallbackUrl(`https://comick.io/search?q=${encodeURIComponent(title)}`);
          setExpandedBuckets({0: true});
          return;
        }

        const res = await fetchMangaChapters(title, mode === 'extension' ? ext : null, {
          altTitles,
          sourceMode: mode === 'suwayomi' ? 'auto' : mode,
          countryOfOrigin: media.countryOfOrigin ?? null,
          mediaFormat: media.format ?? null,
        });
        if (reqId !== pickerReqIdRef.current || activePickerMediaIdRef.current !== media.id) {
          return;
        }
        setPickerChapters(res.chapters);
        setPickerFallbackUrl(res.fallbackExternalUrl);
        setExpandedBuckets({0: true});
      } catch {
        if (reqId !== pickerReqIdRef.current || activePickerMediaIdRef.current !== media.id) {
          return;
        }
        const title = getPreferredTitle(media.title);
        setPickerChapters([]);
        setPickerFallbackUrl(`https://comick.io/search?q=${encodeURIComponent(title)}`);
      } finally {
        if (reqId === pickerReqIdRef.current) {
          setPickerLoading(false);
        }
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
      activePickerMediaIdRef.current = media.id;
      const probeReqId = ++probeReqIdRef.current;
      setReaderPickerMedia(media);
      setPickerSourceMode('auto');
      setPickerExtension(null);
      setPickerSuwayomiSource(null);
      setSuwayomiSources([]);
      setPickerChapters([]);
      setSourceAvailability(null);
      void loadChaptersForPicker(media, 'auto', null);

      const title = getPreferredTitle(media.title);
      const altTitles = [
        media.title.romaji,
        media.title.english,
        media.title.native,
        ...(media.synonyms ?? []),
      ].filter((t): t is string => Boolean(t && t.trim()));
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
          if (
            probeReqId === probeReqIdRef.current &&
            activePickerMediaIdRef.current === media.id
          ) {
            setSourceAvailability(avail);
          }
        })
        .catch(() => undefined);

      if (installedExtPkgs.length > 0) {
        void fetchSuwayomiSources(installedExtPkgs, {
          countryOfOrigin: media.countryOfOrigin ?? null,
          mediaFormat: media.format ?? null,
        })
          .then((list) => {
            if (
              probeReqId === probeReqIdRef.current &&
              activePickerMediaIdRef.current === media.id
            ) {
              setSuwayomiSources(list);
            }
          })
          .catch(() => undefined);
      }
    },
    [loadChaptersForPicker, enabledExtensions, installedExtPkgs]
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
      if (!Number.isFinite(chapterNum)) return;
      const isOngoing = media.status === 'RELEASING';
      const total = media.chapters ?? watchlist[media.id]?.totalEpisodes ?? null;
      const normalized = Math.max(0, Math.floor(chapterNum));
      const clamped =
        !isOngoing && total && total > 0
          ? Math.min(total, normalized)
          : Math.min(20000, normalized);
      const nextWatchedNums = Array.from(
        {length: Math.min(clamped, 2000)},
        (_, idx) => idx + 1
      );
      setCardBusy(media.id, true);
      try {
        await upsertWatchlist(media, {
          episodesWatched: clamped,
          watchedEpisodeNumbers: nextWatchedNums,
          status:
            !isOngoing && total && total > 0 && clamped >= total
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
      if (nextStatus === 'completed' && media.status === 'RELEASING') {
        return;
      }
      if (tracked?.status === nextStatus) {
        void removeFromWatchlist(media.id);
      } else {
        const fillChapters =
          nextStatus === 'completed' && (media.chapters || tracked?.totalEpisodes)
            ? media.chapters || tracked?.totalEpisodes || undefined
            : undefined;
        void upsertWatchlist(
          media,
          {
            status: nextStatus,
            ...(fillChapters ? {episodesWatched: fillChapters} : {}),
          },
          !tracked
        );
      }
    },
    [user, requestSignIn, removeFromWatchlist, upsertWatchlist]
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
    const filtered = mangaEntries.filter((entry) => {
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
    });

    const sorted = [...filtered].sort((a, b) => {
      if (librarySort === 'title_asc') {
        return a.title.localeCompare(b.title);
      }
      if (librarySort === 'progress_desc') {
        return (b.episodesWatched || 0) - (a.episodesWatched || 0);
      }
      if (librarySort === 'score_desc') {
        return (b.rating || 0) - (a.rating || 0);
      }
      return toTimestampMillis(b.updatedAt) - toTimestampMillis(a.updatedAt);
    });

    return sorted.map((entry) => ({
      entry,
      media: entryToAnimeMedia(entry),
    }));
  }, [libraryFilter, librarySort, mangaEntries, categoryKey, query]);

  const offlineGroups = useMemo(() => {
    const map = new Map<
      number,
      {
        anilistId: number;
        mangaTitle: string;
        coverImage?: string;
        totalBytes: number;
        chapters: OfflineChapterRecord[];
      }
    >();
    for (const rec of offlineRecords) {
      let group = map.get(rec.anilistId);
      if (!group) {
        group = {
          anilistId: rec.anilistId,
          mangaTitle: rec.mangaTitle,
          coverImage: rec.coverImage,
          totalBytes: 0,
          chapters: [],
        };
        map.set(rec.anilistId, group);
      }
      group.totalBytes += rec.sizeBytes || 0;
      group.chapters.push(rec);
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      chapters: g.chapters.sort(
        (a, b) => (parseFloat(a.chapterNumber) || 0) - (parseFloat(b.chapterNumber) || 0)
      ),
    }));
  }, [offlineRecords]);

  const offlineChapterIdSet = useMemo(() => {
    const set = new Set<string>();
    if (!readerPickerMedia) return set;
    for (const r of offlineRecords) {
      if (r.anilistId === readerPickerMedia.id) set.add(r.chapterId);
    }
    return set;
  }, [offlineRecords, readerPickerMedia]);

  const offlineCountMap = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const rec of offlineRecords) {
      counts[rec.anilistId] = (counts[rec.anilistId] ?? 0) + 1;
    }
    return counts;
  }, [offlineRecords]);

  const handleCardBatchDownload = useCallback(
    async (media: AnimeMedia, mode: BatchDownloadMode, chaptersRead: number) => {
      if (cardDownloadProgress[media.id]) return;
      setCardDownloadProgress((prev) => ({...prev, [media.id]: {done: 0, total: 1}}));
      try {
        const title = getPreferredTitle(media.title);
        const altTitles = [media.title.romaji, media.title.english, media.title.native].filter(
          (t): t is string => Boolean(t && t.trim())
        );
        const res = await fetchMangaChapters(title, null, {
          altTitles,
          sourceMode: 'auto',
          countryOfOrigin: media.countryOfOrigin ?? null,
          mediaFormat: media.format ?? null,
        });
        if (!res.chapters || res.chapters.length === 0) {
          handleOpenReaderSheet(media);
          return;
        }
        const ascending = [...res.chapters].sort(
          (a, b) => (a.numericChapter ?? 0) - (b.numericChapter ?? 0)
        );
        const cachedIds = new Set(
          offlineRecords.filter((r) => r.anilistId === media.id).map((r) => r.chapterId)
        );
        let targets: MangaChapter[];
        if (mode === 'all') {
          targets = ascending.filter((ch) => !cachedIds.has(ch.id));
        } else {
          const unread = ascending.filter(
            (ch) => (ch.numericChapter ?? 0) > chaptersRead && !cachedIds.has(ch.id)
          );
          const fallbackPool = unread.length > 0 ? unread : ascending.filter((ch) => !cachedIds.has(ch.id));
          targets = fallbackPool.slice(0, mode === 'next1' ? 1 : 5);
        }

        if (targets.length === 0) {
          reloadOfflineRecords();
          return;
        }

        setCardDownloadProgress((prev) => ({
          ...prev,
          [media.id]: {done: 0, total: targets.length},
        }));

        let completed = 0;
        for (const ch of targets) {
          try {
            const pageRes = await fetchMangaPages(ch, preferences.dataSaver, media.id);
            if (pageRes.pages.length > 0) {
              await saveOfflineChapter({
                anilistId: media.id,
                mangaTitle: title,
                coverImage: media.coverImage?.extraLarge || media.coverImage?.large || undefined,
                chapter: ch,
                pages: pageRes.pages,
              });
              pageRes.cleanup?.();
            }
          } catch {
            // continue remaining batch chapters
          } finally {
            completed += 1;
            setCardDownloadProgress((prev) => ({
              ...prev,
              [media.id]: {done: completed, total: targets.length},
            }));
          }
        }
        reloadOfflineRecords();
      } finally {
        setCardDownloadProgress((prev) => {
          const next = {...prev};
          delete next[media.id];
          return next;
        });
      }
    },
    [
      cardDownloadProgress,
      offlineRecords,
      preferences.dataSaver,
      reloadOfflineRecords,
      handleOpenReaderSheet,
    ]
  );

  const handleDownloadChapterInPicker = useCallback(
    async (media: AnimeMedia, ch: MangaChapter) => {
      if (downloadingChapterIds[ch.id]) return;
      setDownloadingChapterIds((prev) => ({...prev, [ch.id]: true}));
      try {
        const res = await fetchMangaPages(ch, preferences.dataSaver, media.id);
        if (res.pages.length > 0) {
          await saveOfflineChapter({
            anilistId: media.id,
            mangaTitle: getPreferredTitle(media.title),
            coverImage: media.coverImage?.extraLarge || media.coverImage?.large || undefined,
            chapter: ch,
            pages: res.pages,
          });
          res.cleanup?.();
          reloadOfflineRecords();
        }
      } catch {
        // ignore download failure
      } finally {
        setDownloadingChapterIds((prev) => {
          const next = {...prev};
          delete next[ch.id];
          return next;
        });
      }
    },
    [downloadingChapterIds, preferences.dataSaver, reloadOfflineRecords]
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

  const instantLocalMangaHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [] as AnimeMedia[];
    const hits: AnimeMedia[] = [];
    for (const entry of Object.values(watchlist)) {
      if (!isMangaMedia({type: entry.mediaType, format: entry.format})) continue;
      if (!entry.title.toLowerCase().includes(q)) continue;
      hits.push({
        id: entry.anilistId,
        idMal: entry.malId ?? null,
        type: 'MANGA',
        countryOfOrigin: entry.countryOfOrigin ?? null,
        title: {english: entry.title, romaji: entry.title, native: null},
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
        format: entry.format,
        episodes: null,
        chapters: entry.totalEpisodes ?? null,
        volumes: null,
        duration: null,
        status: entry.mediaStatus ?? null,
        startDate: null,
        endDate: null,
        season: null,
        seasonYear: null,
        nextAiringEpisode: null,
      });
    }
    return hits;
  }, [query, watchlist]);

  const dedupedExploreResults = useMemo(
    () => dedupeMediaPreserveLibrary([...instantLocalMangaHits, ...results], watchlist),
    [instantLocalMangaHits, results, watchlist]
  );

  const activeExtensionLabel =
    enabledExtensions.length > 0 ? `${enabledExtensions.length} sources ready` : 'MangaDex';

  const isExploreMode = mainSection === 'explore';

  const activeFilterCount = isExploreMode
    ? [status, genre].filter(Boolean).length
    : mainSection === 'library' && libraryFilter !== 'ALL'
    ? 1
    : 0;

  const totalOfflineCount = offlineGroups.length + offlineBooks.length;

  const visibleBooks = useMemo(() => {
    const offlineMap = new Map<number, OfflineBookRecord>();
    for (const rec of offlineBooks) {
      offlineMap.set(rec.id, rec);
    }

    const basePool: BookCatalogItem[] = [];
    const seenIds = new Set<number>();

    const offlineCatalog = offlineBooks.map(offlineBookToCatalogItem);
    const searchPool = debouncedBookQuery.trim()
      ? bookCatalog.filter((b) => isBookDirectlyReadable(b))
      : instantBooks.filter((b) => isBookDirectlyReadable(b));

    const combined =
      bookFilter === 'imported'
        ? offlineCatalog
        : [...offlineCatalog, ...searchPool];

    const qLower = debouncedBookQuery.trim().toLowerCase();

    for (const b of combined) {
      if (seenIds.has(b.id)) continue;
      const localRec = offlineMap.get(b.id) ?? null;
      if (!localRec && !isBookDirectlyReadable(b)) continue;
      if (
        qLower &&
        localRec &&
        !b.title.toLowerCase().includes(qLower) &&
        !b.authors.some((a) => a.toLowerCase().includes(qLower))
      ) {
        continue;
      }

      const tracked = watchlist[b.id];
      const savedPage = Math.max(tracked?.episodesWatched ?? 0, localRec?.lastPage ?? 0);

      if (bookFilter === 'reading') {
        if (tracked?.status !== 'watching' && savedPage <= 0) continue;
      } else if (bookFilter === 'saved') {
        if (!tracked) continue;
      } else if (bookFilter === 'imported') {
        if (!localRec) continue;
      } else if (bookFilter === 'completed') {
        if (tracked?.status !== 'completed') continue;
      }

      seenIds.add(b.id);
      basePool.push(b);
    }

    return basePool.slice(0, 36);
  }, [offlineBooks, debouncedBookQuery, bookCatalog, instantBooks, bookFilter, watchlist]);

  const renderBookCard = (book: BookCatalogItem) => {
    const tracked = watchlist[book.id];
    const localRec = offlineBooks.find((r) => r.id === book.id) ?? null;
    const savedPage = Math.max(tracked?.episodesWatched ?? 0, localRec?.lastPage ?? 0);
    const hasValidCover = Boolean(book.coverUrl && !brokenBookCovers[book.id]);
    const isCompleted = tracked?.status === 'completed';
    const readLabel =
      isCompleted
        ? 'Read Again'
        : savedPage > 0
        ? `Continue p.${savedPage}`
        : 'Read Now';

    return (
      <article
        key={book.id}
        className="py-3.5 px-1 flex gap-3 hover:bg-white/[0.02] transition-colors"
      >
        <button
          type="button"
          onClick={() => onSelectMedia(bookToAnimeMedia(book))}
          className="w-16 sm:w-20 aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] border border-[var(--rx-border)] shrink-0 relative"
        >
          {hasValidCover ? (
            <img
              src={book.coverUrl!}
              alt={book.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() =>
                setBrokenBookCovers((prev) => ({...prev, [book.id]: true}))
              }
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-1.5 text-center bg-gradient-to-br from-[#161c2e] via-[#101522] to-[#0a0d16]">
              <BookOpen className="w-5 h-5 text-[var(--rx-accent-bright)] mb-1 shrink-0" />
              <span className="text-[9px] font-semibold text-slate-300 line-clamp-2 leading-tight">
                {book.title}
              </span>
            </div>
          )}
        </button>

        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 min-w-0">
                <span className="px-1.5 py-0.5 rounded bg-[var(--rx-accent-soft)] text-[10px] font-bold text-[var(--rx-accent-text)]">
                  {localRec ? localRec.format : book.format}
                </span>
                {savedPage > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-[9.5px] font-mono font-semibold text-emerald-300 truncate">
                    p.{savedPage}
                  </span>
                )}
              </div>
              {book.pageCount && (
                <span className="text-[10px] font-mono text-[var(--rx-text-muted)] shrink-0">
                  {book.pageCount}p
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onSelectMedia(bookToAnimeMedia(book))}
              className="text-left block w-full"
            >
              <h3 className="font-display text-xs sm:text-sm font-semibold text-[var(--rx-text)] line-clamp-2 hover:text-[var(--rx-accent-text)]">
                {book.title}
              </h3>
            </button>
            <p className="text-[11px] text-[var(--rx-text-muted)] truncate">
              {book.authors.length > 0 ? book.authors.join(', ') : 'Public Library'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveBookReader({book, offline: localRec})}
              className="rx-pill-cta flex-1 min-h-[36px] px-3 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>{readLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!user) {
                  requestSignIn('Sign in to save books to your list.');
                  return;
                }
                if (tracked) {
                  void removeFromWatchlist(book.id);
                } else {
                  void upsertWatchlist(
                    bookToAnimeMedia(book),
                    {status: 'watch_later'},
                    true
                  );
                }
              }}
              className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap ${
                tracked
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                  : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
              }`}
            >
              {tracked ? 'Saved' : '+ Save'}
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="w-full max-w-full min-w-0 box-border space-y-2.5 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
      {/* Hidden inputs for Books import & per-card attach */}
      <input
        ref={bookImportInputRef}
        type="file"
        accept=".epub,.pdf,application/epub+zip,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImportBookFile(f);
        }}
      />
      <input
        ref={bookAttachInputRef}
        type="file"
        accept=".epub,.pdf,application/epub+zip,application/pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const target = pendingAttachBookRef.current;
          pendingAttachBookRef.current = null;
          e.target.value = '';
          if (f) void handleImportBookFile(f, target);
        }}
      />

      {/* Borderless Horizontal Underline Sub-Tab Bar: My Manga | Explore | Books + Downloads & Extensions */}
      <nav
        aria-label="Manga and Books sections"
        className="w-full max-w-full min-w-0 box-border flex items-center justify-between gap-2 border-b border-white/[0.07]"
      >
        <div
          role="tablist"
          className="rx-tab-scroll-fade flex items-center gap-5 sm:gap-6 min-w-0 flex-1 overflow-x-auto no-scrollbar pr-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mainSection === 'library'}
            onClick={() => setMainSection('library')}
            className={`relative min-h-[42px] py-2.5 text-xs sm:text-sm flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap cursor-pointer ${
              mainSection === 'library'
                ? 'text-white font-semibold'
                : 'text-zinc-400 hover:text-zinc-200 font-medium'
            }`}
          >
            <span>My Manga</span>
            {mangaEntries.length > 0 && (
              <span className="hidden sm:inline opacity-75 text-[11px]">({mangaEntries.length})</span>
            )}
            {mainSection === 'library' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--rx-accent)] rounded-full"
              />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mainSection === 'explore'}
            onClick={() => setMainSection('explore')}
            className={`relative min-h-[42px] py-2.5 text-xs sm:text-sm flex items-center shrink-0 transition-colors whitespace-nowrap cursor-pointer ${
              mainSection === 'explore'
                ? 'text-white font-semibold'
                : 'text-zinc-400 hover:text-zinc-200 font-medium'
            }`}
          >
            <span>Explore</span>
            {mainSection === 'explore' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--rx-accent)] rounded-full"
              />
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mainSection === 'books'}
            onClick={() => setMainSection('books')}
            className={`relative min-h-[42px] py-2.5 text-xs sm:text-sm flex items-center shrink-0 transition-colors whitespace-nowrap cursor-pointer ${
              mainSection === 'books'
                ? 'text-white font-semibold'
                : 'text-zinc-400 hover:text-zinc-200 font-medium'
            }`}
          >
            <span>Books</span>
            {mainSection === 'books' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--rx-accent)] rounded-full"
              />
            )}
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0 pb-1">
          <button
            type="button"
            onClick={() => setMainSection('downloads')}
            aria-label="Offline Downloads"
            title={totalOfflineCount > 0 ? `Offline Downloads (${totalOfflineCount})` : 'Offline Downloads'}
            className={`relative h-9 w-9 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
              mainSection === 'downloads'
                ? 'rx-pill-cta text-white'
                : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] hover:bg-white/[0.07]'
            }`}
          >
            <Download className="w-4 h-4" />
            {totalOfflineCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-[9px] font-mono font-bold text-slate-950 flex items-center justify-center tabular-nums shadow">
                {totalOfflineCount > 99 ? '99+' : totalOfflineCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowExtensions((v) => !v)}
            aria-label="Manga Extensions & Repositories"
            title={`Extensions (${enabledExtensions.length} active)`}
            className={`relative h-9 w-9 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
              showExtensions
                ? 'rx-pill-cta text-white'
                : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] hover:bg-white/[0.07]'
            }`}
          >
            <Puzzle className="w-4 h-4" />
            {enabledExtensions.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--rx-secondary)]" />
            )}
          </button>
        </div>
      </nav>

      {showExtensions &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Manga Extensions & Repositories"
            className="fixed inset-0 z-50 bg-[#09090d] text-white flex flex-col"
          >
            <header className="shrink-0 border-b border-white/10 bg-[#09090d] pt-[calc(env(safe-area-inset-top)+0.75rem)] px-4 pb-3">
              <div className="max-w-4xl mx-auto w-full flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowExtensions(false)}
                    aria-label="Back to Manga"
                    className="min-h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 shrink-0 transition"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <div className="flex items-center gap-2 min-w-0">
                    <Puzzle className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                    <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                      Manga Extensions &amp; Repositories
                    </h2>
                  </div>
                </div>
              </div>
            </header>
            <main className="flex-1 min-h-0 overflow-y-auto px-4 py-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
              <div className="max-w-4xl mx-auto w-full">
                <MangaExtensionsManager
                  onAskInSquadLounge={() => {
                    setShowExtensions(false);
                    window.dispatchEvent(new CustomEvent('ryuxy:open-squad-lounge'));
                  }}
                />
              </div>
            </main>
          </div>,
          document.body
        )}

      {mainSection === 'books' ? (
        <div className="w-full max-w-full min-w-0 box-border space-y-4">
          {/* Books Search Bar + Top Import CTA */}
          <div className="w-full max-w-full min-w-0 box-border flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative flex-1 min-w-0 w-full max-w-full box-border">
              <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={bookQuery}
                onChange={(e) => setBookQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && bookQuery.trim().length >= 2) {
                    setDebouncedBookQuery(bookQuery.trim());
                  }
                }}
                placeholder="Search books, light novels, classics (3+ chars)..."
                className="w-full min-h-[40px] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] pl-10 pr-10 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
              />
              {bookQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setBookQuery('');
                    setDebouncedBookQuery('');
                  }}
                  aria-label="Clear books search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => bookImportInputRef.current?.click()}
              className="rx-pill-cta min-h-[40px] px-3.5 rounded-2xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>+ Import Book (.epub / .pdf)</span>
            </button>
          </div>

          {/* Readable Books Filter Pills */}
          <div className="w-full max-w-full min-w-0 box-border flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap pb-0.5">
            {BOOK_FILTER_PILLS.map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setBookFilter(pill.id)}
                className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  bookFilter === pill.id
                    ? 'rx-pill-cta border-transparent text-white'
                    : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)] hover:border-[var(--rx-accent)]/50'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* My Imported & Offline Books Shelf */}
          {offlineBooks.length > 0 && bookFilter !== 'imported' && (
            <section className="space-y-2">
              <h2 className="font-display text-sm font-bold text-[var(--rx-text)] flex items-center gap-1.5">
                <HardDrive className="w-4 h-4 text-emerald-400" />
                <span>My Imported &amp; Offline Books ({offlineBooks.length})</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-white/[0.06] [&>*]:border-b [&>*]:border-white/[0.06]">
                {offlineBooks.map((rec) => {
                  const cat = offlineBookToCatalogItem(rec);
                  const trackedPage = Math.max(
                    watchlist[rec.id]?.episodesWatched ?? 0,
                    rec.lastPage ?? 0
                  );
                  return (
                    <div
                      key={rec.id}
                      className="py-3 px-1 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-[var(--rx-accent-soft)] text-[10px] font-bold text-[var(--rx-accent-text)]">
                            {rec.format}
                          </span>
                          <span className="text-[10px] font-mono text-[var(--rx-text-muted)] truncate">
                            {formatStorageBytes(rec.sizeBytes)}
                          </span>
                        </div>
                        <h3 className="font-display text-xs sm:text-sm font-semibold text-[var(--rx-text)] truncate">
                          {rec.title}
                        </h3>
                        <p className="text-[11px] font-mono text-emerald-400">
                          {rec.totalPages
                            ? `Page ${Math.max(1, trackedPage)} / ${rec.totalPages}`
                            : trackedPage > 0
                            ? `Continue p.${trackedPage}`
                            : 'Ready Offline'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveBookReader({book: cat, offline: rec})}
                          className="rx-pill-cta min-h-[34px] px-3 rounded-xl text-white text-xs font-semibold whitespace-nowrap"
                        >
                          {trackedPage > 0 ? `Continue p.${trackedPage}` : 'Read Now'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteOfflineBook(rec.id).then(reloadOfflineRecords)}
                          aria-label={`Remove ${rec.title}`}
                          className="min-h-[34px] w-[34px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-rose-400 flex items-center justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {debouncedBookQuery.trim()
                    ? `Readable Books matching "${debouncedBookQuery.trim()}"`
                    : BOOK_FILTER_PILLS.find((p) => p.id === bookFilter)?.label || 'Read Instantly (Free Full Books)'}
                </span>
              </h2>
              <span className="text-[11px] font-mono text-emerald-400 shrink-0">
                Full Books · 1-Tap Read
              </span>
            </div>

            {booksLoading && debouncedBookQuery.trim() ? (
              <div className="space-y-3.5">
                <div className="px-1">
                  <RyuxyLoader variant="compact" caption="Scanning book archives…" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5" aria-hidden="true">
                  {Array.from({length: 6}).map((_, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-white/[0.06] bg-[#0b0f1a]/90 p-3 flex items-center gap-3 animate-pulse"
                    >
                      <div className="w-16 aspect-[2/3] rounded-xl bg-gradient-to-br from-[#121726] via-[#1a2135] to-[#0a0d15] shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-3/4 rounded bg-white/12" />
                        <div className="h-2.5 w-1/2 rounded bg-white/8" />
                        <div className="h-6 w-24 rounded-lg bg-white/8 mt-2" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : booksError && debouncedBookQuery.trim() ? (
              <div className="py-8 px-4 text-center space-y-2">
                <p className="text-xs text-[var(--rx-text-muted)]">{booksError}</p>
              </div>
            ) : visibleBooks.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <p className="text-xs text-[var(--rx-text-muted)]">
                  No matching readable books in this filter yet. Try switching to All Readable or import a local .epub / .pdf file above.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-white/[0.06] [&>*]:border-b [&>*]:border-white/[0.06]">
                {visibleBooks.map((book) => renderBookCard(book))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <>
      {!user && (
        <div className="py-3.5 border-b border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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

      {/* Row 2: Search Bar */}
      <div className="relative w-full max-w-full min-w-0 box-border">
        <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && query.trim().length >= 2) {
              addRecentSearch(query);
              setDebouncedQuery(query.trim());
              setSearchFocused(false);
            }
          }}
          placeholder={
            isExploreMode
              ? 'Search manga, manhwa, manhua (3+ chars)...'
              : mainSection === 'downloads'
              ? 'Filter offline downloads...'
              : 'Filter your manga library...'
          }
          className="w-full min-h-[40px] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] pl-10 pr-10 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDebouncedQuery('');
            }}
            aria-label="Clear manga search"
            className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <RecentSearchesDropdown
          query={query}
          focused={searchFocused}
          onSelect={(term) => {
            setQuery(term);
            setDebouncedQuery(term);
            setPage(1);
            addRecentSearch(term);
            setSearchFocused(false);
          }}
        />
      </div>

      {/* Row 3: Merged Single Horizontal Scrollable Sort + Filters + Reset + Category Strip */}
      {mainSection !== 'downloads' && (
        <div className="w-full max-w-full min-w-0 box-border flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 flex-nowrap">
          <div className="flex items-center gap-1.5 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] px-2.5 min-h-[36px] shrink-0 whitespace-nowrap">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
            {isExploreMode ? (
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                aria-label="Sort manga"
                className="bg-transparent text-xs font-semibold text-[var(--rx-text)] focus:outline-none"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[var(--rx-surface)] text-[var(--rx-text)]">
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={librarySort}
                onChange={(e) => setLibrarySort(e.target.value as LibrarySort)}
                aria-label="Sort manga library"
                className="bg-transparent text-xs font-semibold text-[var(--rx-text)] focus:outline-none"
              >
                {LIBRARY_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[var(--rx-surface)] text-[var(--rx-text)]">
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeFilterCount > 0
                ? 'rx-pill-cta border-transparent text-white'
                : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)] hover:border-[var(--rx-accent)]/60'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>

          {(query ||
            categoryKey !== 'all' ||
            status ||
            genre ||
            libraryFilter !== 'ALL' ||
            librarySort !== 'recent' ||
            sort !== 'POPULARITY_DESC') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setDebouncedQuery('');
                setCategoryKey('all');
                setLibraryFilter('ALL');
                setLibrarySort('recent');
                setStatus('');
                setGenre('');
                setSort('POPULARITY_DESC');
                setPage(1);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] text-xs font-medium text-[var(--rx-text-muted)] flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}

          {MANGA_CATEGORY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCategoryKey(tab.key)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                categoryKey === tab.key
                  ? 'rx-pill-cta text-white'
                  : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Content Grid / Offline Downloads View */}
      {mainSection === 'downloads' ? (
        offlineGroups.length === 0 && offlineBooks.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2.5">
            <HardDrive className="w-8 h-8 text-[var(--rx-accent-bright)] mx-auto" />
            <h3 className="font-display text-base font-semibold text-[var(--rx-text)]">
              No Offline Manga or Books Saved
            </h3>
            <p className="text-xs text-[var(--rx-text-muted)]">
              Tap the Download button on any manga card or import an .epub / .pdf book to store titles locally for offline reading.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {offlineBooks
              .filter((b) => !query.trim() || b.title.toLowerCase().includes(query.trim().toLowerCase()))
              .length > 0 && (
              <div className="space-y-2">
                <h3 className="font-display text-xs sm:text-sm font-bold text-[var(--rx-text-muted)] uppercase tracking-wider">
                  Offline Books &amp; Light Novels
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-white/[0.06] [&>*]:border-b [&>*]:border-white/[0.06]">
                  {offlineBooks
                    .filter((b) => !query.trim() || b.title.toLowerCase().includes(query.trim().toLowerCase()))
                    .map((rec) => {
                      const cat = offlineBookToCatalogItem(rec);
                      const trackedPage = watchlist[rec.id]?.episodesWatched ?? rec.lastPage ?? 0;
                      return (
                        <div
                          key={rec.id}
                          className="py-3 px-1 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 rounded bg-[var(--rx-accent-soft)] text-[10px] font-bold text-[var(--rx-accent-text)]">
                                {rec.format}
                              </span>
                              <span className="text-[10px] font-mono text-[var(--rx-text-muted)] truncate">
                                {formatStorageBytes(rec.sizeBytes)}
                              </span>
                            </div>
                            <h4 className="font-display text-xs sm:text-sm font-semibold text-[var(--rx-text)] truncate">
                              {rec.title}
                            </h4>
                            <p className="text-[11px] font-mono text-emerald-400">
                              {rec.totalPages
                                ? `Page ${Math.max(1, trackedPage)} / ${rec.totalPages}`
                                : trackedPage > 0
                                ? `Page ${trackedPage}`
                                : 'Ready Offline'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setActiveBookReader({book: cat, offline: rec})}
                              className="rx-pill-cta min-h-[34px] px-3 rounded-xl text-white text-xs font-semibold whitespace-nowrap"
                            >
                              Read Now
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteOfflineBook(rec.id).then(reloadOfflineRecords)}
                              aria-label={`Remove ${rec.title}`}
                              className="min-h-[34px] w-[34px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-rose-400 flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
            {offlineGroups
              .filter((g) => !query.trim() || g.mangaTitle.toLowerCase().includes(query.trim().toLowerCase()))
              .map((group) => {
                const offlineMedia: AnimeMedia = {
                  id: group.anilistId,
                  idMal: null,
                  type: 'MANGA',
                  title: {english: group.mangaTitle, romaji: group.mangaTitle, native: null},
                  coverImage: {
                    large: group.coverImage || null,
                    extraLarge: group.coverImage || null,
                    color: null,
                  },
                  bannerImage: null,
                  description: null,
                  genres: [],
                  averageScore: null,
                  popularity: null,
                  format: 'MANGA',
                  episodes: null,
                  chapters: null,
                  duration: null,
                  status: null,
                  startDate: null,
                  endDate: null,
                  season: null,
                  seasonYear: null,
                  nextAiringEpisode: null,
                };
                const readProgress = watchlist[group.anilistId]?.episodesWatched ?? 0;
                const firstUnreadIdx = group.chapters.findIndex(
                  (rec) => (parseFloat(rec.chapterNumber) || 0) > readProgress
                );
                const resumeIdx = firstUnreadIdx >= 0 ? firstUnreadIdx : 0;

                return (
                  <div
                    key={group.anilistId}
                    className="py-4 border-t border-white/[0.06] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {group.coverImage && (
                          <img
                            src={group.coverImage}
                            alt={group.mangaTitle}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-12 h-16 rounded-xl object-cover shrink-0 border border-[var(--rx-border)]"
                          />
                        )}
                        <div className="min-w-0">
                          <h3 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)] truncate">
                            {group.mangaTitle}
                          </h3>
                          <p className="text-xs text-[var(--rx-text-muted)] font-mono">
                            {group.chapters.length} chapter{group.chapters.length === 1 ? '' : 's'} ·{' '}
                            {formatStorageBytes(group.totalBytes)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setReaderPickerMedia(offlineMedia);
                            setPickerChapters(group.chapters.map(offlineRecordToMangaChapter));
                            setPickerSourceMode('auto');
                            setPickerExtension(null);
                            setActiveReaderIdx(resumeIdx);
                          }}
                          className="rx-pill-cta min-h-[38px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Read Offline</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deleteOfflineManga(group.anilistId).then(reloadOfflineRecords);
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-400 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Download</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {group.chapters.map((rec, chIdx) => (
                        <div
                          key={rec.key}
                          className="rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setReaderPickerMedia(offlineMedia);
                              setPickerChapters(group.chapters.map(offlineRecordToMangaChapter));
                              setPickerSourceMode('auto');
                              setPickerExtension(null);
                              setActiveReaderIdx(chIdx);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="text-xs font-semibold text-[var(--rx-text)] truncate hover:text-[var(--rx-accent-text)]">
                              {rec.label}
                            </div>
                            <div className="text-[10px] font-mono text-[var(--rx-text-muted)]">
                              {rec.pages.length} pages · {formatStorageBytes(rec.sizeBytes)}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void deleteOfflineChapter(rec.anilistId, rec.chapterId).then(
                                reloadOfflineRecords
                              );
                            }}
                            aria-label={`Delete ${rec.label}`}
                            className="h-8 w-8 rounded-lg hover:bg-rose-500/15 text-[var(--rx-text-muted)] hover:text-rose-400 flex items-center justify-center shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        )
      ) : mainSection === 'library' ? (
        trackedShelfItems.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-3">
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
              onClick={() => {
                setMainSection('explore');
                setSort('POPULARITY_DESC');
              }}
              className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-white text-xs font-semibold"
            >
              Browse Manga Catalog
            </button>
          </div>
        ) : (
          <div className="w-full max-w-full min-w-0 box-border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-white/[0.06] [&>*]:border-b [&>*]:border-white/[0.06]">
            {trackedShelfItems.map(({entry, media}) => (
              <MangaTrackerCard
                key={entry.anilistId}
                media={media}
                tracked={entry}
                dataSaver={preferences.dataSaver}
                busy={Boolean(busyIds[entry.anilistId])}
                offlineCount={offlineCountMap[entry.anilistId] ?? 0}
                downloadProgress={cardDownloadProgress[entry.anilistId]}
                activeExtensionLabel={activeExtensionLabel}
                onSelect={onSelectMedia}
                onOpenReaderSheet={handleOpenReaderSheet}
                onBatchDownload={handleCardBatchDownload}
                onIncrementChapter={handleIncrementChapter}
                onDecrementChapter={handleDecrementChapter}
                onSetChapterNumber={handleSetChapterNumber}
                onToggleStatus={handleToggleStatus}
              />
            ))}
          </div>
        )
      ) : loading ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <RyuxyLoader
              variant="compact"
              caption={debouncedQuery.trim() ? 'Scanning archives…' : 'Loading manga directory…'}
            />
            {instantLocalMangaHits.length > 0 && (
              <span className="text-[11px] font-medium text-slate-400">
                {instantLocalMangaHits.length} in your vault
              </span>
            )}
          </div>
          {instantLocalMangaHits.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-white/[0.06] [&>*]:border-b [&>*]:border-white/[0.06]">
              {instantLocalMangaHits.map((item) => (
                <MangaTrackerCard
                  key={`local-manga-${item.id}`}
                  media={item}
                  tracked={watchlist[item.id]}
                  dataSaver={preferences.dataSaver}
                  busy={Boolean(busyIds[item.id])}
                  offlineCount={offlineCountMap[item.id] ?? 0}
                  downloadProgress={cardDownloadProgress[item.id]}
                  activeExtensionLabel={activeExtensionLabel}
                  onSelect={onSelectMedia}
                  onOpenReaderSheet={handleOpenReaderSheet}
                  onBatchDownload={handleCardBatchDownload}
                  onIncrementChapter={handleIncrementChapter}
                  onDecrementChapter={handleDecrementChapter}
                  onSetChapterNumber={handleSetChapterNumber}
                  onToggleStatus={handleToggleStatus}
                />
              ))}
            </div>
          )}
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3"
            aria-hidden="true"
          >
            {Array.from({length: instantLocalMangaHits.length > 0 ? 4 : 8}).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-white/[0.06] bg-[#0b0f1a]/90 p-3 flex items-center gap-3.5 animate-pulse"
              >
                <div className="w-20 aspect-[2/3] rounded-xl bg-gradient-to-br from-[#13192a] via-[#1c2235] to-[#0d111b] shrink-0" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-3 w-16 rounded bg-white/10" />
                  <div className="h-4 w-4/5 rounded bg-white/14" />
                  <div className="h-3 w-1/2 rounded bg-white/8" />
                  <div className="h-7 w-28 rounded-xl bg-white/8 mt-2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="py-10 px-4 text-center space-y-3">
          <p className="text-sm text-[var(--rx-text-muted)]">{error}</p>
          <button
            onClick={() => {
              setError('');
              setPage(1);
              setRetryTick((t) => t + 1);
            }}
            className="rx-pill-cta min-h-[44px] px-5 rounded-xl text-sm font-medium text-white"
          >
            Retry
          </button>
        </div>
      ) : results.length === 0 ? (
        <div className="py-12 px-4 text-center space-y-2">
          <h3 className="font-display text-base font-semibold text-[var(--rx-text)]">
            No matching titles
          </h3>
          <p className="text-xs text-[var(--rx-text-muted)]">
            Try switching between Manga, Manhwa, and Manhua or clearing a filter.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-white/[0.06] [&>*]:border-b [&>*]:border-white/[0.06]">
            {dedupedExploreResults.map((item) => (
              <MangaTrackerCard
                key={item.id}
                media={item}
                tracked={watchlist[item.id]}
                dataSaver={preferences.dataSaver}
                busy={Boolean(busyIds[item.id])}
                offlineCount={offlineCountMap[item.id] ?? 0}
                downloadProgress={cardDownloadProgress[item.id]}
                activeExtensionLabel={activeExtensionLabel}
                onSelect={onSelectMedia}
                onOpenReaderSheet={handleOpenReaderSheet}
                onBatchDownload={handleCardBatchDownload}
                onIncrementChapter={handleIncrementChapter}
                onDecrementChapter={handleDecrementChapter}
                onSetChapterNumber={handleSetChapterNumber}
                onToggleStatus={handleToggleStatus}
              />
            ))}
          </div>

          {hasMore && (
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

      {/* Filters Modal (Portal z-[100]) */}
      {filtersOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setFiltersOpen(false)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Manga filters"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-5 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <h2 className="font-display text-base font-bold text-[var(--rx-text)]">
                    {mainSection === 'library' ? 'Library Shelf Filter' : 'Manga Filters'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-[var(--rx-bg)] flex items-center justify-center text-[var(--rx-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {mainSection === 'library' ? (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--rx-text-muted)]">Shelf Status</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setLibraryFilter('ALL')}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border ${
                        libraryFilter === 'ALL'
                          ? 'rx-pill-cta border-transparent text-white'
                          : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                      }`}
                    >
                      All ({mangaEntries.length})
                    </button>
                    {MANGA_STATUS_BUTTONS.map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => setLibraryFilter(tab.value)}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border ${
                          libraryFilter === tab.value
                            ? 'rx-pill-cta border-transparent text-white'
                            : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                        }`}
                      >
                        {tab.label} ({shelfCounts[tab.value]})
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[var(--rx-text-muted)]">Status</div>
                    <div className="flex flex-wrap gap-2">
                      {STATUS_OPTIONS.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setStatus(opt.value)}
                          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border ${
                            status === opt.value
                              ? 'bg-[var(--rx-secondary)] border-transparent text-white'
                              : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[var(--rx-text-muted)]">Genre</div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setGenre('')}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-medium border ${
                          genre === ''
                            ? 'rx-pill-cta border-transparent text-white'
                            : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                        }`}
                      >
                        All Genres
                      </button>
                      {ANILIST_GENRES.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGenre(genre === g ? '' : g)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-medium border ${
                            genre === g
                              ? 'rx-pill-cta border-transparent text-white'
                              : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--rx-border)]">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-xs font-semibold text-white"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Extension Selector & Collapsible Chapter Picker Modal (Portal z-[100]) */}
      {readerPickerMedia &&
        activeReaderIdx === null &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setReaderPickerMedia(null)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Choose source and chapter"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md sm:max-w-lg max-h-[82dvh] flex flex-col rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] shadow-2xl overflow-hidden"
            >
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
                      setPickerSuwayomiSource(null);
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
                        setPickerSuwayomiSource(null);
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
                  {sourceAvailability?.comick !== false && (
                    <button
                      type="button"
                      onClick={() => {
                        setPickerSourceMode('comick_only');
                        setPickerExtension(null);
                        setPickerSuwayomiSource(null);
                        void loadChaptersForPicker(readerPickerMedia, 'comick_only', null);
                      }}
                      className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border ${
                        pickerSourceMode === 'comick_only'
                          ? 'rx-pill-cta border-transparent text-white'
                          : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)]'
                      }`}
                    >
                      ComicK
                    </button>
                  )}
                  {sourceAvailability?.weebcentral !== false && (
                    <button
                      type="button"
                      onClick={() => {
                        setPickerSourceMode('weebcentral_only');
                        setPickerExtension(null);
                        setPickerSuwayomiSource(null);
                        void loadChaptersForPicker(readerPickerMedia, 'weebcentral_only', null);
                      }}
                      className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border ${
                        pickerSourceMode === 'weebcentral_only'
                          ? 'rx-pill-cta border-transparent text-white'
                          : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)]'
                      }`}
                    >
                      WeebCentral
                    </button>
                  )}
                  {suwayomiSources.map((src) => (
                    <button
                      key={`suw-${src.id}`}
                      type="button"
                      onClick={() => {
                        setPickerSourceMode('suwayomi');
                        setPickerExtension(null);
                        setPickerSuwayomiSource(src);
                        void loadChaptersForPicker(readerPickerMedia, 'suwayomi', null, src);
                      }}
                      className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 border ${
                        pickerSourceMode === 'suwayomi' && pickerSuwayomiSource?.id === src.id
                          ? 'rx-pill-cta border-transparent text-white'
                          : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)]'
                      }`}
                    >
                      {src.displayName}
                    </button>
                  ))}
                  {compatibleExtensions
                    .filter((ext) => ext.id !== 'comick' && ext.id !== 'weebcentral')
                    .map((ext) => (
                      <button
                        key={ext.id}
                        type="button"
                        onClick={() => {
                          setPickerSourceMode('extension');
                          setPickerExtension(ext);
                          setPickerSuwayomiSource(null);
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
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 pb-6 space-y-2.5">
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
                              const isCachedOffline = offlineChapterIdSet.has(chapter.id);
                              const isDownloading = Boolean(downloadingChapterIds[chapter.id]);
                              return (
                                <div
                                  key={chapter.id}
                                  className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                                    isRead
                                      ? 'bg-emerald-500/10 border-emerald-500/30 text-[var(--rx-text-muted)]'
                                      : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)] hover:border-[var(--rx-accent)]'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void recordLastUsedSite(
                                        readerPickerMedia,
                                        pickerExtension?.name || chapter.scanlationGroup || 'MangaDex',
                                        chapter.url
                                      );
                                      setActiveReaderIdx(originalIdx >= 0 ? originalIdx : 0);
                                    }}
                                    className="min-w-0 flex-1 text-left"
                                  >
                                    <div className="text-xs font-semibold truncate">{chapter.label}</div>
                                    {chapter.scanlationGroup && (
                                      <div className="text-[10px] text-[var(--rx-text-muted)] truncate">
                                        {chapter.scanlationGroup}
                                      </div>
                                    )}
                                  </button>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {isRead && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                                    <button
                                      type="button"
                                      disabled={isDownloading || isCachedOffline}
                                      onClick={() =>
                                        void handleDownloadChapterInPicker(readerPickerMedia, chapter)
                                      }
                                      aria-label={`Download ${chapter.label}`}
                                      className={`h-7 w-7 rounded-lg flex items-center justify-center transition ${
                                        isCachedOffline
                                          ? 'bg-emerald-500/20 text-emerald-400'
                                          : 'bg-[var(--rx-bg)] hover:bg-white/15 text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                                      }`}
                                    >
                                      {isDownloading ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : isCachedOffline ? (
                                        <Check className="w-3.5 h-3.5" />
                                      ) : (
                                        <Download className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                </div>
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
          </div>,
          document.body
        )}

      {/* Built-in Manga Reader Overlay (Lazy-loaded) */}
      {readerPickerMedia && activeReaderIdx !== null && pickerChapters.length > 0 && (
        <React.Suspense
          fallback={
            <div className="fixed inset-0 z-[110] bg-[#07090f]/90 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Opening Manga Reader…" />
            </div>
          }
        >
          <LazyMangaReaderOverlay
            anilistId={readerPickerMedia.id}
            mangaTitle={getPreferredTitle(readerPickerMedia.title)}
            mangaCover={
              readerPickerMedia.coverImage?.extraLarge ||
              readerPickerMedia.coverImage?.large ||
              undefined
            }
            chapters={pickerChapters}
            initialChapterIndex={activeReaderIdx}
            dataSaver={preferences.dataSaver}
            origin={readerPickerMedia.countryOfOrigin ?? null}
            availableExtensions={compatibleExtensions}
            availableSuwayomiSources={suwayomiSources}
            sourceAvailability={sourceAvailability}
            activeSourceLabel={
              pickerSuwayomiSource?.displayName ||
              pickerExtension?.name ||
              (pickerSourceMode === 'mangadex_only'
                ? 'MangaDex'
                : pickerSourceMode === 'comick_only'
                ? 'ComicK'
                : pickerSourceMode === 'weebcentral_only'
                ? 'WeebCentral'
                : 'Auto')
            }
            onSwitchSource={(mode, ext, suwId) => {
              if (mode === 'suwayomi' && suwId) {
                const found = suwayomiSources.find((s) => s.id === suwId) ?? null;
                setPickerSourceMode('suwayomi');
                setPickerExtension(null);
                setPickerSuwayomiSource(found);
                void loadChaptersForPicker(readerPickerMedia, 'suwayomi', null, found);
                return;
              }
              setPickerSourceMode(mode);
              setPickerExtension(ext || null);
              setPickerSuwayomiSource(null);
              void loadChaptersForPicker(readerPickerMedia, mode, ext || null);
            }}
            onClose={() => {
              setActiveReaderIdx(null);
              reloadOfflineRecords();
            }}
            onAutoTrackChapter={(chNum) =>
              trackMangaChapterCompletion(readerPickerMedia, chNum)
            }
          />
        </React.Suspense>
      )}
        </>
      )}

      {/* Built-in Books EPUB/PDF Reader Modal (Lazy-loaded) */}
      {activeBookReader && (
        <React.Suspense
          fallback={
            <div className="fixed inset-0 z-[110] bg-[#07090f]/90 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Opening Book Reader…" />
            </div>
          }
        >
          <LazyBookReaderModal
            open={Boolean(activeBookReader)}
            book={activeBookReader.book}
            offlineRecord={activeBookReader.offline}
            initialPage={
              watchlist[activeBookReader.book.id]?.episodesWatched ??
              activeBookReader.offline?.lastPage ??
              1
            }
            onClose={() => {
              setActiveBookReader(null);
              reloadOfflineRecords();
            }}
            onAttachLocalFile={(f) => void handleImportBookFile(f, activeBookReader.book)}
            onSyncProgress={(pg, totalPg) => {
              if (!user) return;
              const target = activeBookReader.book;
              const syncedBook = totalPg > 1 ? {...target, pageCount: totalPg} : target;
              void upsertWatchlist(
                bookToAnimeMedia(syncedBook),
                {
                  status: totalPg > 1 && pg >= totalPg ? 'completed' : 'watching',
                  episodesWatched: pg,
                },
                !watchlist[target.id]
              ).catch(() => undefined);
            }}
          />
        </React.Suspense>
      )}
      {/* In-App Book Preview Modal (Google Books / Internet Archive Sample Viewer) */}
      {activeBookPreview &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Book preview: ${activeBookPreview.book.title}`}
            className="fixed inset-0 z-[105] bg-black/85 backdrop-blur-sm flex flex-col"
          >
            <header className="shrink-0 border-b border-white/10 bg-[#090d16]/95 px-4 py-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveBookPreview(null)}
                  aria-label="Close Book Preview"
                  className="min-h-[40px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
                >
                  <X className="w-4 h-4" />
                  <span>Close</span>
                </button>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold text-white truncate">
                    {activeBookPreview.book.title}
                  </h2>
                  <p className="text-[11px] text-slate-400 truncate">
                    {activeBookPreview.book.authors.join(', ') || 'Book Sample Preview'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    pendingAttachBookRef.current = activeBookPreview.book;
                    setActiveBookPreview(null);
                    bookAttachInputRef.current?.click();
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:bg-[var(--rx-accent)]/30 border border-[var(--rx-accent)]/40 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Attach .epub / .pdf</span>
                </button>
                {isSafeExternalUrl(activeBookPreview.externalUrl, false) && (
                  <a
                    href={activeBookPreview.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rx-pill-cta min-h-[40px] px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Open in Browser</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </header>
            <div className="flex-1 min-h-0 bg-white relative flex items-center justify-center">
              {isSafeExternalUrl(activeBookPreview.embedUrl, false) ? (
                <iframe
                  title={`Preview of ${activeBookPreview.book.title}`}
                  src={activeBookPreview.embedUrl}
                  className="w-full h-full border-0"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <p className="text-xs text-slate-600 px-6 text-center">
                  Embedded preview unavailable for this source URL.
                </p>
              )}
            </div>
            <footer className="shrink-0 border-t border-white/10 bg-[#090d16] px-4 py-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="truncate">
                If the publisher restricts embedded preview inside apps, tap &quot;Open in Browser&quot;.
              </span>
            </footer>
          </div>,
          document.body
        )}
    </div>
  );
};
