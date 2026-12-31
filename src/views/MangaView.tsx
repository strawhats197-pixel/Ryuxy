import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowDownUp,
  ArrowLeft,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  HardDrive,
  List,
  Loader2,
  Minus,
  Plus,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  RxCheckIcon as Check,
  RxCloseIcon as X,
  RxDownloadIcon as Download,
  RxExtensionsIcon as Puzzle,
  RxFiltersIcon as Filter,
  RxGridIcon as LayoutGrid,
  RxSearchIcon as Search,
} from '../components/icons/RyuxyIcons';
import {MangaExtensionsManager} from '../components/MangaExtensionsManager';
import {MediaPosterImage} from '../components/MediaPosterImage';
import {MiniSkeletonLoader} from '../components/MiniSkeletonLoader';
import {LiquidGlassLoader} from '../components/LiquidGlassLoader';
import {ObsidianBottomSheet, ObsidianSortSelect} from '../components/ObsidianPopovers';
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
  computeProgressBarPercent,
  isOngoingReleaseStatus,
  isProgressIncrementDisabled,
  resolveProgressOnManualStatusChange,
  resolveWatchStatusOnProgressChange,
} from '../utils/watchProgress';
import {
  deleteOfflineBook,
  getAllOfflineBooks,
  saveOfflineBookFile,
} from '../services/offlineBooks';
import {addRecentSearch} from '../services/searchHistory';
import {isSafeExternalUrl} from '../services/urlSafety';
import {
  READ_CATEGORY_OPTIONS,
  READ_LAYOUT_STORAGE_KEY,
  READ_SORT_OPTIONS,
  ReadLayoutMode,
  ReadSortValue,
  countActiveReadFilters,
  formatMangaListMetaLine,
  formatMangaPosterCountBadge,
  formatMangaPosterMeta,
  formatReadCategoryTriggerLabel,
  formatReadFiltersButtonLabel,
  resolveReadLayoutMode,
  selectContinueReadingEntries,
} from '../utils/readTab';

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

type MainSection = 'explore' | 'library' | 'downloads';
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
  value: ReadSortValue;
  label: string;
}[] = [...READ_SORT_OPTIONS];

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
  const isOngoing = isOngoingReleaseStatus(media.status ?? tracked?.mediaStatus);
  const isAtMax = isProgressIncrementDisabled({
    mediaStatus: media.status ?? tracked?.mediaStatus,
    currentProgress: chaptersRead,
    totalUnits: totalChapters,
    format: media.format,
  });
  const pct = computeProgressBarPercent(chaptersRead, totalChapters, tracked?.status);

  const originLabel = getOriginLabel(media.countryOfOrigin, media.format);
  const metaLine = formatMangaListMetaLine(originLabel, {
    format: media.format,
    status: media.status ?? tracked?.mediaStatus,
    chapters: totalChapters,
    volumes: media.volumes ?? null,
    progress: chaptersRead,
  });
  const scoreText = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const activeStatusLabel = tracked ? MANGA_STATUS_LABELS[tracked.status] : 'Status';
  const nextChapter = chaptersRead + 1;

  const isCompletedCta = isMangaCtaReRead(chaptersRead, totalChapters, tracked?.status);
  void activeExtensionLabel;

  return (
    <article
      data-testid="read-list-card"
      className="w-full max-w-full min-w-0 box-border py-2.5 px-1 flex gap-3 items-start transition-colors hover:bg-[var(--rx-surface)]/50 relative"
    >
      <button
        type="button"
        onClick={() => onSelect(media)}
        className="relative w-[64px] h-[92px] rounded-lg overflow-hidden bg-[var(--rx-surface)] border border-[var(--rx-border)] shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)] cursor-pointer"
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
          <div className="w-full h-full flex flex-col items-center justify-center p-1.5 text-center">
            <BookOpen className="w-4 h-4 text-[var(--rx-accent)] mb-0.5" />
            <span className="text-[9px] text-[var(--rx-text-muted)] line-clamp-2">{title}</span>
          </div>
        )}
      </button>

      <div className="flex-1 min-w-0 flex flex-col justify-between min-h-[92px] gap-1.5">
        <div className="space-y-0.5 min-w-0">
          {/* Line 1: Bold title on left + crisp amber rating on right */}
          <div className="flex items-start justify-between gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onSelect(media)}
              className="text-left min-w-0 flex-1 focus:outline-none cursor-pointer"
            >
              <h3 className="font-display text-[13.5px] sm:text-[14px] font-bold text-[var(--rx-text)] leading-snug truncate hover:text-[var(--rx-accent-text)] transition-colors">
                {title}
              </h3>
            </button>
            {scoreText && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-amber-400 shrink-0 tabular-nums mt-0.5">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {scoreText}
              </span>
            )}
          </div>

          {/* Line 2: Clean compact Type · Total Chapters/Volumes · Status */}
          <p className="text-[11.5px] font-medium text-[var(--rx-text-muted)] truncate tabular-nums">
            {metaLine}
          </p>

          {chaptersRead > 0 && (
            <div className="flex items-center gap-2 pt-0.5">
              <div className="h-1 flex-1 rounded-full bg-[var(--rx-border)] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    tracked?.status === 'completed' ? 'bg-emerald-500' : ''
                  }`}
                  style={{
                    width: `${pct}%`,
                    ...(tracked?.status === 'completed'
                      ? {}
                      : {
                          background:
                            'linear-gradient(90deg, var(--rx-accent) 0%, var(--rx-secondary) 100%)',
                        }),
                  }}
                />
              </div>
              <span className="text-[10px] font-mono font-semibold text-[var(--rx-text-muted)] shrink-0 tabular-nums flex items-center gap-0.5">
                {isAtMax && <Check className="w-2.5 h-2.5 text-emerald-400" />}
                {totalChapters
                  ? `${chaptersRead}/${totalChapters}${media.status === 'RELEASING' ? '+' : ''}`
                  : `${chaptersRead} Ch`}
              </span>
            </div>
          )}
        </div>

        {/* Line 3: Compact inline action row tucked directly below metadata beside cover */}
        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => onOpenReaderSheet(media)}
            className="flex-1 min-w-0 h-[32px] px-2.5 rounded-full bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text)] font-semibold text-[11.5px] flex items-center justify-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
          >
            <BookOpen className="w-3 h-3 shrink-0 text-[var(--rx-accent-bright)]" />
            <span className="truncate">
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
              className={`liquid-glass-pill h-[32px] w-[32px] flex items-center justify-center relative cursor-pointer ${
                downloadProgress
                  ? 'is-active'
                  : offlineCount > 0
                  ? 'border-emerald-400/45 text-emerald-300'
                  : ''
              }`}
            >
              {downloadProgress ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : offlineCount > 0 ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              {(downloadProgress || offlineCount > 0) && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[14px] px-1 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[8.5px] font-mono font-bold text-[var(--rx-text)] flex items-center justify-center tabular-nums">
                  {downloadProgress
                    ? `${downloadProgress.done}/${downloadProgress.total}`
                    : offlineCount}
                </span>
              )}
            </button>

          {downloadMenuOpen && (
            <div className="liquid-glass-surface absolute right-0 bottom-full mb-2 w-48 rounded-2xl p-2 space-y-1 z-30">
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
            className={`liquid-glass-pill h-[32px] px-2.5 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
              tracked ? 'is-active' : ''
            }`}
          >
            {tracked && <BookmarkCheck className="w-3 h-3 shrink-0" />}
            <span>{activeStatusLabel}</span>
            <ChevronDown className="w-3 h-3 opacity-80" />
          </button>

          {statusMenuOpen && (
            <div className="liquid-glass-surface absolute right-0 bottom-full mb-2 w-56 rounded-2xl p-2.5 space-y-2 z-30">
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
                  className="rx-pill-cta flex-1 min-h-[34px] px-2.5 rounded-lg text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {isAtMax && !isOngoing ? 'Completed' : '+1 Ch'}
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
      </div>
    </article>
  );
});

interface MangaPosterCardProps {
  media: AnimeMedia;
  tracked?: WatchlistEntry;
  dataSaver: boolean;
  onSelect: (media: AnimeMedia) => void;
  onQuickToggle: (media: AnimeMedia, tracked?: WatchlistEntry) => void;
}

const MangaPosterCard: React.FC<MangaPosterCardProps> = React.memo(
  ({media, tracked, dataSaver, onSelect, onQuickToggle}) => {
    const title = getPreferredTitle(media.title);
    const coverUrl = dataSaver
      ? media.coverImage?.large || media.coverImage?.extraLarge || ''
      : media.coverImage?.extraLarge || media.coverImage?.large || '';
    const originLabel = getOriginLabel(media.countryOfOrigin, media.format);
    const metaText = formatMangaPosterMeta(originLabel, media.averageScore);
    const countBadge = formatMangaPosterCountBadge({
      format: media.format,
      status: media.status ?? tracked?.mediaStatus,
      chapters: media.chapters ?? tracked?.totalEpisodes ?? null,
      volumes: media.volumes ?? null,
      progress: tracked?.episodesWatched ?? null,
    });
    const isSaved = Boolean(tracked);

    return (
      <article className="rx-cv-card group flex flex-col gap-1.5 min-w-0">
        <div className="relative w-full aspect-[2/3] rounded-2xl overflow-hidden bg-[var(--rx-surface)] border border-[var(--rx-border)] transition-colors group-hover:border-[var(--rx-accent)]/50">
          <button
            type="button"
            onClick={() => onSelect(media)}
            aria-label={`Open ${title}`}
            className="absolute inset-0 block w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)] cursor-pointer"
          >
            <MediaPosterImage
              src={coverUrl}
              alt={title}
              mediaType="MANGA"
              isManga
              className="absolute inset-0"
              imgClassName="absolute inset-0 block w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </button>

          {countBadge && (
            <span
              data-testid="read-poster-count-badge"
              className="rx-keep-white pointer-events-none absolute bottom-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded-md bg-black/72 backdrop-blur-sm border border-white/15 text-[10px] font-semibold text-white leading-none tabular-nums"
            >
              {countBadge}
            </span>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickToggle(media, tracked);
            }}
            aria-label={isSaved ? `${title} saved in your list` : `Add ${title} to Read Later`}
            title={isSaved ? 'Saved — tap to remove' : 'Quick add to Read Later'}
            className={`rx-keep-white rx-press-spring absolute top-2 right-2 z-10 w-7 h-7 rounded-full border flex items-center justify-center shadow-sm transition-colors cursor-pointer touch-manipulation ${
              isSaved
                ? 'bg-black/78 border-white/25 text-[var(--rx-accent-bright)]'
                : 'bg-black/68 hover:bg-black/82 border-white/18 text-white'
            }`}
          >
            <span
              key={isSaved ? 'saved' : 'unsaved'}
              className="rx-icon-pop inline-flex items-center justify-center"
            >
              {isSaved ? (
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : (
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              )}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSelect(media)}
          className="text-left block w-full px-0.5 min-w-0 cursor-pointer space-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)] rounded"
        >
          <h3 className="font-display text-[12px] sm:text-[13px] font-semibold text-[var(--rx-text)] line-clamp-2 leading-snug group-hover:text-[var(--rx-accent-text)] transition-colors">
            {title}
          </h3>
          <p className="text-[11px] font-medium text-[var(--rx-text-muted)] truncate tabular-nums">
            {metaText}
          </p>
        </button>
      </article>
    );
  }
);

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

  const [mainSection, setMainSection] = useState<MainSection>('explore');
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('ALL');
  const [librarySort, setLibrarySort] = useState<LibrarySort>('recent');
  const [categoryKey, setCategoryKey] = useState<MangaCategoryKey>('all');
  const [layoutMode, setLayoutMode] = useState<ReadLayoutMode>(() => {
    try {
      return resolveReadLayoutMode(localStorage.getItem(READ_LAYOUT_STORAGE_KEY));
    } catch {
      return 'grid';
    }
  });
  const [status, setStatus] = useState<MediaStatus | ''>('');
  const [genre, setGenre] = useState('');
  const [sort, setSort] = useState<ReadSortValue>('POPULARITY_DESC');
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
  const mangaSearchSeqRef = useRef(0);
  const bookSearchSeqRef = useRef(0);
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
    if (trimmed.length < 2) return;
    const t = setTimeout(() => {
      setDebouncedBookQuery(trimmed);
    }, 220);
    return () => clearTimeout(t);
  }, [bookQuery]);

  useEffect(() => {
    if (!bookQuery.trim() && mainSection === 'explore') return;
    return;
    let active = true;
    const reqSeq = ++bookSearchSeqRef.current;
    const controller = new AbortController();
    const isStale = () => !active || controller.signal.aborted || bookSearchSeqRef.current !== reqSeq;
    setBooksError('');

    if (debouncedBookQuery.trim()) {
      setBooksLoading(true);
      searchBooksCatalog(debouncedBookQuery, {
        signal: controller.signal,
        onUpdate: (fresh) => {
          if (!isStale() && fresh.length > 0) {
            setBookCatalog(fresh);
          }
        },
      })
        .then((items) => {
          if (isStale()) return;
          setBookCatalog(items);
        })
        .catch((err) => {
          if (isStale()) return;
          setBooksError(err instanceof Error ? err.message : 'Unable to search Books catalog.');
        })
        .finally(() => {
          if (active && !controller.signal.aborted && bookSearchSeqRef.current === reqSeq) {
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
    if (trimmed.length < 2) return;
    const t = setTimeout(() => {
      setDebouncedQuery(trimmed);
      setPage(1);
      addRecentSearch(trimmed);
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [categoryKey, status, genre, sort]);

  useEffect(() => {
    if (mainSection === 'downloads') return;
    let active = true;
    const reqSeq = ++mangaSearchSeqRef.current;
    const controller = new AbortController();
    const isStale = () => !active || controller.signal.aborted || mangaSearchSeqRef.current !== reqSeq;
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
              if (isStale() || fresh.length === 0) return;
              setResults(fresh);
              setHasMore(fresh.length >= 24);
            }
          : undefined,
    })
      .then((items) => {
        if (isStale()) return;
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
        if (isStale()) return;
        setError(err instanceof Error ? err.message : 'Unable to load manga directory.');
      })
      .finally(() => {
        if (active && !controller.signal.aborted && mangaSearchSeqRef.current === reqSeq) {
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
          const initialStatus: WatchStatus = resolveWatchStatusOnProgressChange({
            currentStatus: 'watching',
            mediaStatus: media.status,
            nextProgress: 1,
            totalUnits: total,
            format: media.format,
            mediaType: media.type,
          });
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
      const nextStatus = resolveWatchStatusOnProgressChange({
        currentStatus: tracked.status,
        mediaStatus: media.status ?? tracked.mediaStatus,
        nextProgress: nextCount,
        totalUnits: media.chapters ?? tracked.totalEpisodes,
        format: media.format ?? tracked.format,
        mediaType: media.type ?? tracked.mediaType,
      });
      setCardBusy(media.id, true);
      try {
        await upsertWatchlist(media, {
          episodesWatched: nextCount,
          watchedEpisodeNumbers: nextWatchedNums,
          status: nextStatus,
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
      const isOngoing = isOngoingReleaseStatus(media.status ?? watchlist[media.id]?.mediaStatus);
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
      const nextStatus =
        clamped <= 0
          ? 'watch_later'
          : resolveWatchStatusOnProgressChange({
              currentStatus: watchlist[media.id]?.status ?? 'watching',
              mediaStatus: media.status ?? watchlist[media.id]?.mediaStatus,
              nextProgress: clamped,
              totalUnits: total,
              format: media.format,
              mediaType: media.type,
            });
      setCardBusy(media.id, true);
      try {
        await upsertWatchlist(media, {
          episodesWatched: clamped,
          watchedEpisodeNumbers: nextWatchedNums,
          status: nextStatus,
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
      if (nextStatus === 'completed' && isOngoingReleaseStatus(media.status ?? tracked?.mediaStatus)) {
        return;
      }
      if (tracked?.status === nextStatus) {
        void removeFromWatchlist(media.id);
      } else {
        const fillChapters =
          nextStatus === 'completed'
            ? resolveProgressOnManualStatusChange({
                nextStatus,
                mediaStatus: media.status ?? tracked?.mediaStatus,
                currentProgress: tracked?.episodesWatched ?? 0,
                totalUnits: media.chapters ?? tracked?.totalEpisodes,
                format: media.format,
              })
            : undefined;
        void upsertWatchlist(
          media,
          {
            status: nextStatus,
            ...(fillChapters && fillChapters > 0 ? {episodesWatched: fillChapters} : {}),
          },
          !tracked
        );
      }
    },
    [user, requestSignIn, removeFromWatchlist, upsertWatchlist]
  );

  const handleQuickTogglePoster = useCallback(
    (media: AnimeMedia, tracked?: WatchlistEntry) => {
      if (!user) {
        requestSignIn('Sign in with Google to save titles to your reading list.');
        return;
      }
      if (tracked) {
        void removeFromWatchlist(media.id);
      } else {
        void upsertWatchlist(media, {status: 'watch_later'}, true);
      }
    },
    [user, requestSignIn, removeFromWatchlist, upsertWatchlist]
  );

  const handleToggleLayoutMode = useCallback(() => {
    setLayoutMode((prev) => {
      const next: ReadLayoutMode = prev === 'grid' ? 'list' : 'grid';
      try {
        localStorage.setItem(READ_LAYOUT_STORAGE_KEY, next);
      } catch {
        // Ignore storage write errors in private contexts
      }
      return next;
    });
  }, []);

  const categoryTriggerLabel = formatReadCategoryTriggerLabel(categoryKey);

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
      return true;
    });
  }, [enabledExtensions, readerPickerMedia]);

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
    ? countActiveReadFilters({status, genre})
    : mainSection === 'library' && libraryFilter !== 'ALL'
    ? 1
    : 0;

  const filtersButtonLabel = formatReadFiltersButtonLabel(activeFilterCount);

  const continueReadingEntries = useMemo(
    () => selectContinueReadingEntries(mangaEntries, Boolean(user), 10),
    [mangaEntries, user]
  );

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
    <div className="w-full max-w-full min-w-0 box-border space-y-2 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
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

      {/* Manga Extensions Modal (opened from frosted Extensions icon button in search/filter row) */}

      {showExtensions &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Manga Extensions & Repositories"
            className="rx-detail-sheet-shell fixed inset-0 z-[60] bg-[var(--bg-base)] text-[var(--rx-text)] flex flex-col"
            style={{ backgroundColor: 'var(--bg-base)' }}
          >
            <header
              className="shrink-0 border-b border-[var(--rx-border)] pt-[calc(env(safe-area-inset-top)+0.75rem)] px-4 pb-3"
              style={{ backgroundColor: 'var(--bg-base)' }}
            >
              <div className="max-w-4xl mx-auto w-full flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowExtensions(false)}
                    aria-label="Back to Manga"
                    className="min-h-10 px-3 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <div className="flex items-center gap-2 min-w-0">
                    <Puzzle className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                    <h2 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)] truncate">
                      Manga Extensions &amp; Repositories
                    </h2>
                  </div>
                </div>
              </div>
            </header>
            <main className="flex-1 min-h-0 overflow-y-auto px-4 py-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
              <div className="max-w-4xl mx-auto w-full">
                <MangaExtensionsManager />
              </div>
            </main>
          </div>,
          document.body
        )}

      <>
      {/* Single clean horizontal toolbar row directly under "Read" */}
      <div
        data-testid="read-single-toolbar"
        className="w-full max-w-full min-w-0 box-border flex items-center justify-between gap-1.5 pb-1"
      >
        {mainSection === 'downloads' ? (
          <button
            type="button"
            onClick={() => setMainSection('explore')}
            className="liquid-glass-pill min-h-[34px] px-3 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back to Catalog</span>
          </button>
        ) : isExploreMode ? (
          <div className="flex items-center gap-1.5 min-w-0">
            <ObsidianSortSelect
              dataTestId="read-category-select"
              value={
                READ_CATEGORY_OPTIONS.some((o) => o.key === categoryKey)
                  ? categoryKey
                  : 'all'
              }
              triggerLabel={categoryTriggerLabel}
              options={READ_CATEGORY_OPTIONS.map((opt) => ({
                value: opt.key,
                label: opt.label,
              }))}
              ariaLabel="Filter by category"
              align="left"
              className="!min-h-[32px] sm:!min-h-[34px] !px-2.5 sm:!px-3 !text-[11.5px] sm:!text-xs"
              onChange={(val) => {
                setCategoryKey(val as MangaCategoryKey);
                setPage(1);
              }}
            />
            <ObsidianSortSelect
              dataTestId="read-sort-select"
              value={sort}
              options={SORT_OPTIONS.map((opt) => ({value: opt.value, label: opt.label}))}
              ariaLabel="Sort manga"
              align="left"
              className="!min-h-[32px] sm:!min-h-[34px] !px-2.5 sm:!px-3 !text-[11.5px] sm:!text-xs"
              onChange={(val) => {
                setSort(val as ReadSortValue);
                setPage(1);
              }}
            />
          </div>
        ) : (
          <ObsidianSortSelect
            value={librarySort}
            options={LIBRARY_SORT_OPTIONS.map((opt) => ({value: opt.value, label: opt.label}))}
            ariaLabel="Sort manga library"
            align="left"
            onChange={(val) => setLibrarySort(val as LibrarySort)}
          />
        )}

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="read-extensions-btn"
            onClick={() => setShowExtensions(true)}
            aria-label="Extensions & Repositories"
            title={
              enabledExtensions.length > 0
                ? `Extensions (${enabledExtensions.length} active)`
                : 'Extensions & Repositories'
            }
            className="liquid-glass-pill relative w-[32px] h-[32px] sm:w-[34px] sm:h-[34px] rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.95] transition-transform"
          >
            <Puzzle className="w-3.5 h-3.5 shrink-0" />
            {enabledExtensions.length > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--rx-accent)]"
              />
            )}
          </button>

          <button
            type="button"
            data-testid="read-filters-btn"
            onClick={() => setFiltersOpen(true)}
            aria-label={filtersButtonLabel}
            aria-pressed={activeFilterCount > 0}
            title={filtersButtonLabel}
            className={`liquid-glass-pill relative w-[32px] h-[32px] sm:w-auto sm:h-[34px] sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.95] transition-transform ${
              activeFilterCount > 0 ? 'is-active' : ''
            }`}
          >
            <Filter className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{filtersButtonLabel}</span>
            {activeFilterCount > 0 && (
              <span className="sm:hidden absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--rx-accent)] text-[9px] font-mono font-bold text-[var(--rx-accent-ink,#FFFFFF)] flex items-center justify-center tabular-nums shadow">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setMainSection((prev) => (prev === 'downloads' ? 'explore' : 'downloads'))
            }
            aria-label="Offline Downloads"
            aria-pressed={mainSection === 'downloads'}
            title={
              totalOfflineCount > 0
                ? `Offline Downloads (${totalOfflineCount})`
                : 'Offline Downloads'
            }
            className={`liquid-glass-pill relative w-[32px] h-[32px] sm:w-[34px] sm:h-[34px] rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.95] transition-transform ${
              mainSection === 'downloads' ? 'is-active' : ''
            }`}
          >
            <Download
              className={`w-3.5 h-3.5 ${
                mainSection === 'downloads' ? 'text-[var(--rx-accent-bright)]' : ''
              }`}
            />
            {totalOfflineCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#0B0D12]/95 border border-white/[0.2] text-[9px] font-mono font-bold text-[var(--rx-accent-bright)] flex items-center justify-center tabular-nums shadow">
                {totalOfflineCount > 99 ? '99+' : totalOfflineCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-testid="read-layout-toggle"
            onClick={handleToggleLayoutMode}
            aria-label={layoutMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
            aria-pressed={layoutMode === 'list'}
            title={layoutMode === 'grid' ? 'List view' : 'Grid view'}
            className="liquid-glass-pill w-[32px] h-[32px] sm:w-[34px] sm:h-[34px] rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.95] transition-transform"
          >
            {layoutMode === 'grid' ? (
              <List className="w-3.5 h-3.5" />
            ) : (
              <LayoutGrid className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Optional compact Continue Reading strip (hidden in Guest Mode or when empty) */}
      {isExploreMode && continueReadingEntries.length > 0 && (
        <section
          data-testid="read-continue-strip"
          aria-label="Continue Reading"
          className="w-full max-w-full min-w-0 space-y-2 pb-1"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rx-text-muted)]">
              Continue Reading
            </h2>
          </div>
          <div className="rx-momentum-x flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {continueReadingEntries.map((entry) => {
              const entryMedia = entryToAnimeMedia(entry);
              const total = entry.totalEpisodes ?? null;
              const pct = computeProgressBarPercent(
                entry.episodesWatched,
                total,
                entry.status
              );
              return (
                <button
                  key={`cont-${entry.anilistId}`}
                  type="button"
                  onClick={() => handleOpenReaderSheet(entryMedia)}
                  className="rx-press-spring w-[212px] shrink-0 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] hover:border-[var(--rx-accent)]/40 p-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                >
                  <div className="relative w-11 h-16 rounded-lg overflow-hidden bg-[var(--rx-bg)] shrink-0">
                    <MediaPosterImage
                      src={entry.coverImage}
                      alt={entry.title}
                      mediaType="MANGA"
                      isManga
                      compact
                      className="absolute inset-0"
                      imgClassName="absolute inset-0 block w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
                    <div className="font-display text-xs font-semibold text-[var(--rx-text)] line-clamp-2 leading-tight">
                      {entry.title}
                    </div>
                    <div className="space-y-1">
                      <div className="text-[10.5px] font-mono text-[var(--rx-text-muted)] truncate tabular-nums">
                        {total && total > 0
                          ? `Ch. ${entry.episodesWatched} / ${total}`
                          : `Ch. ${entry.episodesWatched}`}
                      </div>
                      <div className="h-1 w-full rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            background: 'var(--rx-accent)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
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

                    <div className="divide-y divide-white/[0.05] border-t border-white/[0.05]">
                      {group.chapters.map((rec, chIdx) => (
                        <div
                          key={rec.key}
                          className="py-3 px-1 flex items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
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
                            <div className="text-[13px] font-medium text-zinc-100 truncate hover:text-white transition-colors">
                              {rec.label}
                            </div>
                            <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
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
                            className="h-8 w-8 rounded-full hover:bg-rose-500/15 text-zinc-500 hover:text-rose-400 flex items-center justify-center shrink-0 transition-colors"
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
      ) : loading && !(debouncedQuery.trim() && results.length > 0) ? (
        <div className="space-y-4">
          {instantLocalMangaHits.length > 0 && (
            <>
              <div className="flex items-center justify-between gap-2 px-1">
                <RyuxyLoader variant="compact" caption="Scanning archives…" />
                <span className="text-[11px] font-medium text-slate-400">
                  {instantLocalMangaHits.length} in your vault
                </span>
              </div>
              {layoutMode === 'grid' ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3">
                  {instantLocalMangaHits.map((item) => (
                    <MangaPosterCard
                      key={`local-manga-${item.id}`}
                      media={item}
                      tracked={watchlist[item.id]}
                      dataSaver={preferences.dataSaver}
                      onSelect={onSelectMedia}
                      onQuickToggle={handleQuickTogglePoster}
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-[var(--rx-border)] [&>*]:border-b [&>*]:border-[var(--rx-border)]">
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
            </>
          )}
          <MiniSkeletonLoader
            label={debouncedQuery.trim() ? 'Scanning archives…' : 'Loading manga directory…'}
            size={92}
          />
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
          {layoutMode === 'grid' ? (
            <div
              data-testid="read-poster-grid"
              className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3"
            >
              {dedupedExploreResults.map((item) => (
                <MangaPosterCard
                  key={item.id}
                  media={item}
                  tracked={watchlist[item.id]}
                  dataSaver={preferences.dataSaver}
                  onSelect={onSelectMedia}
                  onQuickToggle={handleQuickTogglePoster}
                />
              ))}
            </div>
          ) : (
            <div
              data-testid="read-list-view"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-[var(--rx-border)] [&>*]:border-b [&>*]:border-[var(--rx-border)]"
            >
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
          )}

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

      {/* Filters Bottom Sheet (Unified Flush Obsidian Bottom Sheet) */}
      <ObsidianBottomSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={
          <>
            <Filter className="w-4 h-4 text-zinc-300 shrink-0" />
            <span>{mainSection === 'library' ? 'Library Shelf Filter' : 'Read Filters'}</span>
          </>
        }
        ariaLabel="Read filters"
        footer={
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (mainSection === 'library') {
                  setLibraryFilter('ALL');
                } else {
                  setStatus('');
                  setGenre('');
                  setPage(1);
                }
              }}
              className="min-h-[42px] px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.10] text-xs font-semibold text-zinc-300 cursor-pointer"
            >
              Clear All
            </button>
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              className="flex-1 min-h-[42px] px-5 rounded-full text-xs font-bold bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-[var(--rx-accent-ink,#FFFFFF)] transition-colors shadow-sm cursor-pointer active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--rx-accent)',
                color: 'var(--rx-accent-ink, #FFFFFF)',
              }}
            >
              Apply Filters
            </button>
          </div>
        }
      >
        {mainSection === 'library' ? (
          <div className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Shelf Status
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setLibraryFilter('ALL')}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors ${
                  libraryFilter === 'ALL'
                    ? 'rx-theme-active-pill'
                    : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                }`}
              >
                All ({mangaEntries.length})
              </button>
              {MANGA_STATUS_BUTTONS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setLibraryFilter(tab.value)}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors ${
                    libraryFilter === tab.value
                      ? 'rx-theme-active-pill'
                      : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                  }`}
                >
                  {tab.label} ({shelfCounts[tab.value]})
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>

            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Status
              </div>
              <div className="flex flex-wrap gap-2">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setStatus(opt.value)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      status === opt.value
                        ? 'rx-theme-active-pill'
                        : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Genre
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setGenre('')}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors ${
                    genre === ''
                      ? 'rx-theme-active-pill'
                      : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                  }`}
                >
                  All Genres
                </button>
                {ANILIST_GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenre(genre === g ? '' : g)}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors ${
                      genre === g
                        ? 'rx-theme-active-pill'
                        : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </ObsidianBottomSheet>

      {/* Select Source & Chapter (Unified Flush Obsidian Bottom Sheet) */}
      <ObsidianBottomSheet
        open={Boolean(readerPickerMedia && activeReaderIdx === null)}
        onClose={() => setReaderPickerMedia(null)}
        title={readerPickerMedia ? getPreferredTitle(readerPickerMedia.title) : 'Chapters'}
        subtitle="Select Source & Chapter"
        ariaLabel="Choose source and chapter"
        maxHeightClass="max-h-[86dvh]"
      >
        {readerPickerMedia && (
          <>
            {/* Source / Extension soft-tinted borderless chips */}
            <div className="space-y-3 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setPickerSourceMode('auto');
                    setPickerExtension(null);
                    setPickerSuwayomiSource(null);
                    void loadChaptersForPicker(readerPickerMedia, 'auto', null);
                  }}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors ${
                    pickerSourceMode === 'auto'
                      ? 'rx-theme-active-pill'
                      : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                  }`}
                >
                  Auto Cascade
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPickerSourceMode('mangadex_only');
                    setPickerExtension(null);
                    setPickerSuwayomiSource(null);
                    void loadChaptersForPicker(readerPickerMedia, 'mangadex_only', null);
                  }}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors inline-flex items-center gap-1.5 ${
                    pickerSourceMode === 'mangadex_only'
                      ? 'rx-theme-active-pill'
                      : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                  }`}
                >
                  <span>MangaDex</span>
                  {sourceAvailability?.mangadex === false && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400/70" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPickerSourceMode('comick_only');
                    setPickerExtension(null);
                    setPickerSuwayomiSource(null);
                    void loadChaptersForPicker(readerPickerMedia, 'comick_only', null);
                  }}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors inline-flex items-center gap-1.5 ${
                    pickerSourceMode === 'comick_only'
                      ? 'rx-theme-active-pill'
                      : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                  }`}
                >
                  <span>ComicK</span>
                  {sourceAvailability?.comick === false && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400/70" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPickerSourceMode('weebcentral_only');
                    setPickerExtension(null);
                    setPickerSuwayomiSource(null);
                    void loadChaptersForPicker(readerPickerMedia, 'weebcentral_only', null);
                  }}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors inline-flex items-center gap-1.5 ${
                    pickerSourceMode === 'weebcentral_only'
                      ? 'rx-theme-active-pill'
                      : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                  }`}
                >
                  <span>WeebCentral</span>
                  {sourceAvailability?.weebcentral === false && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400/70" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPickerSourceMode('mangapill_only');
                    setPickerExtension(null);
                    setPickerSuwayomiSource(null);
                    void loadChaptersForPicker(readerPickerMedia, 'mangapill_only', null);
                  }}
                  className={`min-h-[32px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors inline-flex items-center gap-1.5 ${
                    pickerSourceMode === 'mangapill_only'
                      ? 'rx-theme-active-pill'
                      : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                  }`}
                >
                  <span>MangaPill</span>
                  {sourceAvailability?.mangapill === false && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400/70" aria-hidden="true" />
                  )}
                </button>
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
                    className={`min-h-[32px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors ${
                      pickerSourceMode === 'suwayomi' && pickerSuwayomiSource?.id === src.id
                        ? 'rx-theme-active-pill'
                        : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                    }`}
                  >
                    {src.displayName}
                  </button>
                ))}
                {compatibleExtensions
                  .filter((ext) => ext.id !== 'comick' && ext.id !== 'weebcentral' && ext.id !== 'mangapill')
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
                      className={`min-h-[32px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors ${
                        pickerSourceMode === 'extension' && pickerExtension?.id === ext.id
                          ? 'rx-theme-active-pill'
                          : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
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
                  className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white font-medium"
                >
                  <ArrowDownUp className="w-3.5 h-3.5" />
                  <span>{pickerSortAsc ? 'Oldest First' : 'Latest First'}</span>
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
                  className="inline-flex items-center gap-1 text-zinc-300 hover:text-white font-medium"
                >
                  <span>Open in Browser</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Flat hairline chapter list */}
            {pickerLoading ? (
              <div className="py-12 flex items-center justify-center">
                <LiquidGlassLoader label="Indexing chapters…" variant="bar" />
              </div>
            ) : pickerChapters.length === 0 ? (
              <div className="py-8 text-center space-y-3">
                <p className="text-xs text-zinc-400">
                  No direct chapters matched on this source. Try another source above or open in browser.
                </p>
                {pickerFallbackUrl && (
                  <button
                    type="button"
                    onClick={() => void openExternalReaderUrl(pickerFallbackUrl)}
                    className="min-h-[40px] px-4 rounded-full rx-theme-active-pill text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <span>Open in Browser</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {pickerBuckets.map((bucket) => {
                  const isOpen = expandedBuckets[bucket.index] ?? bucket.index === 0;
                  const readCount = watchlist[readerPickerMedia.id]?.episodesWatched ?? 0;
                  return (
                    <div key={bucket.index} className="space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBuckets((prev) => ({
                            ...prev,
                            [bucket.index]: !isOpen,
                          }))
                        }
                        className="w-full py-2 flex items-center justify-between text-xs font-semibold text-zinc-300 hover:text-white"
                      >
                        <span>{bucket.label}</span>
                        <span className="inline-flex items-center gap-1.5 text-zinc-500 font-mono">
                          <span>{bucket.items.length}</span>
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="divide-y divide-white/[0.05] border-t border-white/[0.05]">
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
                                className="min-h-[52px] py-3 flex items-center justify-between gap-3"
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
                                  className="min-w-0 flex-1 text-left flex items-center gap-2.5"
                                >
                                  {isRead && (
                                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div
                                      className={`text-[13px] font-medium truncate ${
                                        isRead ? 'text-zinc-400' : 'text-white'
                                      }`}
                                    >
                                      {chapter.label}
                                    </div>
                                    {chapter.scanlationGroup && (
                                      <div className="text-[11px] text-zinc-500 truncate">
                                        {chapter.scanlationGroup}
                                      </div>
                                    )}
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  disabled={isDownloading || isCachedOffline}
                                  onClick={() =>
                                    void handleDownloadChapterInPicker(readerPickerMedia, chapter)
                                  }
                                  aria-label={`Download ${chapter.label}`}
                                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                                    isCachedOffline
                                      ? 'text-emerald-400'
                                      : 'hover:bg-white/[0.08] text-zinc-400 hover:text-white'
                                  }`}
                                >
                                  {isDownloading ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : isCachedOffline ? (
                                    <Check className="w-4 h-4" />
                                  ) : (
                                    <Download className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </ObsidianBottomSheet>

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
                : pickerSourceMode === 'mangapill_only'
                ? 'MangaPill'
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
