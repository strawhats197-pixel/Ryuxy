import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {HoldToDeleteButton} from '../components/TactileControls';
import {
  ArrowLeft,
  Bell,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Flame,
  FolderHeart,
  Globe,
  Heart,
  Layers,
  Loader2,
  Lock,
  Minus,
  MoreHorizontal,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  RxCheckIcon as Check,
  RxCloseIcon as X,
  RxDownloadIcon as Download,
  RxFiltersIcon as SlidersHorizontal,
  RxPlusIcon as Plus,
} from '../components/icons/RyuxyIcons';
import {
  AudioAvailabilityBadges,
  AudioFilterPills,
} from '../components/AudioAvailabilityBadges';
import {MediaPosterImage} from '../components/MediaPosterImage';
import {MiniSkeletonLoader} from '../components/MiniSkeletonLoader';
import {ObsidianBottomSheet, ObsidianSortSelect} from '../components/ObsidianPopovers';
import {ScrollTopPill} from '../components/ScrollTopPill';
import {computeAvailableEpisodeCap, useVault} from '../context/VaultContext';
import {
  isProgressIncrementDisabled,
  resolveEffectiveTotalUnits,
  resolveProgressOnManualStatusChange,
  resolveWatchStatusOnProgressChange,
} from '../utils/watchProgress';
import {
  AudioFilterMode,
  fetchAnimeDubInfo,
  getCachedDubInfoById,
  getMediaAudioFlags,
  isEnglishOriginalCinemaMedia,
  matchesAudioFilter,
  useAnimeAudioCounts,
  useDubCacheVersion,
} from '../services/dubMetadata';
import {HAPTIC_INCREMENT_MS, triggerHaptic} from '../services/haptics';
import {useResolvedImdbRating} from '../hooks/useResolvedImdbRating';
import {getCachedResolvedMediaRating} from '../services/appMeta';
import {getOriginLabel, isMangaMedia} from '../services/anilist';
import {fetchMangaChapters, fetchMangaPages} from '../services/mangaReader';
import {getOfflineChaptersForManga, saveOfflineChapter} from '../services/offlineManga';
import {
  filterVisibleCustomTags,
  isWatchlistFavorite,
} from '../utils/favorites';
import {
  buildWatchlistFranchiseGroups,
  findWatchlistDuplicateGroups,
} from '../services/part3Logic';
import {isBookMedia, isStrictlyUnreleasedMedia} from '../services/mediaUtils';
import {isCinemaMedia} from '../services/tmdb';
import {AnimeMedia, DirectLink, WatchStatus, WatchlistEntry} from '../types/anime';

export interface MyListsTarget {
  kind: 'favorites' | 'status' | 'custom' | 'create';
  status?: WatchStatus;
  customListId?: string;
  seq: number;
}

interface MyListsViewProps {
  onSelectAnimeId: (id: number, options?: {scrollTo?: 'launcher'}) => void;
  onGoExplore: () => void;
  initialTarget?: MyListsTarget | null;
  onBackToHub?: () => void;
}

type MediaFilter = 'ALL' | 'ANIME' | 'MANGA' | 'CINEMA';

const QUICK_TAG_SUGGESTIONS = ['Peak Fiction', 'Rewatch', 'Hindi Dub Gems', 'Waiting for S2'];
const CUSTOM_LIST_EMOJIS = ['🔥', '✨', '⚔️', '💀', '🌙', '🎭', '🏆'];
const CUSTOM_LIST_COLORS = [
  '#E11D48',
  '#3B82F6',
  '#8B5CF6',
  '#F59E0B',
  '#10B981',
  '#EC4899',
];

function isEntryBook(entry: WatchlistEntry): boolean {
  return isBookMedia({type: entry.mediaType, format: entry.format});
}

function isEntryManga(entry: WatchlistEntry): boolean {
  return !isEntryBook(entry) && isMangaMedia({type: entry.mediaType, format: entry.format});
}

function isEntryCinema(entry: WatchlistEntry): boolean {
  return !isEntryBook(entry) && isCinemaMedia({id: entry.anilistId, type: entry.mediaType});
}

function entryToMedia(entry: WatchlistEntry): AnimeMedia {
  const isBook = isEntryBook(entry);
  const isManga = isEntryManga(entry);
  const isCinema = isEntryCinema(entry);
  return {
    id: entry.anilistId,
    idMal: entry.malId ?? null,
    tmdbId: entry.tmdbId ?? null,
    imdbId: entry.imdbId ?? null,
    imdbRating: entry.imdbRating ?? null,
    seasonsCount: entry.seasonsCount ?? null,
    runtimeMinutes: entry.runtimeMinutes ?? null,
    type: entry.mediaType || (isBook ? 'BOOK' : isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME'),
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
    format: entry.format,
    episodes: isManga || isBook ? null : entry.totalEpisodes ?? null,
    chapters: isManga || isBook ? entry.totalEpisodes ?? null : null,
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

function parsePositiveNumericRating(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function getWatchlistSortRating(entry: WatchlistEntry): number {
  const media = entryToMedia(entry);
  const cached = getCachedResolvedMediaRating(media);
  if (cached?.source === 'imdb') {
    const imdb = parsePositiveNumericRating(cached.rating);
    if (imdb !== null) return imdb;
  }
  const storedImdb = parsePositiveNumericRating(entry.imdbRating);
  if (storedImdb !== null) return storedImdb;
  const fallbackResolved = parsePositiveNumericRating(cached?.rating);
  if (fallbackResolved !== null) return fallbackResolved;
  return -1;
}

const WatchlistImdbScoreBadge: React.FC<{entry: WatchlistEntry}> = ({entry}) => {
  const isManga = isEntryManga(entry);
  const unreleased = entry.mediaStatus === 'NOT_YET_RELEASED';
  const media = useMemo(() => entryToMedia(entry), [entry]);
  const resolved = useResolvedImdbRating(media, !isManga && !unreleased);

  const fallbackStored = parsePositiveNumericRating(entry.imdbRating);
  const effectiveResolved = resolved && resolved.source !== 'tmdb' ? resolved : null;
  const rating = effectiveResolved?.rating ?? fallbackStored;
  if (rating === null) return null;

  const source = effectiveResolved?.source ?? (fallbackStored !== null ? 'imdb' : null);
  const label = source === 'imdb' ? ' IMDb' : '';

  return (
    <>
      <span aria-hidden="true">·</span>
      <span className="text-[11px] text-amber-400 font-mono whitespace-nowrap">
        ★ {rating.toFixed(1)}
        {label}
      </span>
    </>
  );
};

function encodeSharePayload(payload: unknown): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

interface WatchlistEntryCardProps {
  entry: WatchlistEntry;
  isFlashed: boolean;
  isEditingProgress: boolean;
  progressInput: string;
  selectedCustomList: {id: string; name: string} | null;
  directLinks: DirectLink[];
  onSelectAnime: (id: number) => void;
  onStartEditProgress: (entry: WatchlistEntry) => void;
  airedCap: number | null;
  onProgressInputChange: (val: string) => void;
  onSaveInlineProgress: (entry: WatchlistEntry) => void;
  onSelectTag: (tag: string) => void;
  onToggleCustomList: (listId: string, anilistId: number) => void;
  onIncrement: (entry: WatchlistEntry, isOngoing: boolean) => void;
  onStartWatching: (entry: WatchlistEntry) => void;
  onOpenMenu: (entry: WatchlistEntry) => void;
  onSwipeFlash: (id: number) => void;
  hapticsEnabled: boolean;
}

const WatchlistEntryCard: React.FC<WatchlistEntryCardProps> = React.memo(
  ({
    entry,
    isFlashed,
    isEditingProgress,
    progressInput,
    selectedCustomList,
    airedCap,
    onSelectAnime,
    onStartEditProgress,
    onProgressInputChange,
    onSaveInlineProgress,
    onIncrement,
    onStartWatching,
    onOpenMenu,
    onSwipeFlash,
    hapticsEnabled,
  }) => {
    const touchRef = useRef<{x: number; y: number; locked: 'h' | 'v' | null; buzzed: boolean} | null>(
      null
    );
    const [dragOffset, setDragOffset] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const isBook = isEntryBook(entry);
    const isManga = isEntryManga(entry);
    const isMovie = entry.format === 'MOVIE';
    const isWatchLater = entry.status === 'watch_later';
    const isOngoing = entry.mediaStatus === 'RELEASING';
    const isUnreleased = entry.mediaStatus === 'NOT_YET_RELEASED';
    const availableCap =
      computeAvailableEpisodeCap({
        type: entry.mediaType,
        mediaType: entry.mediaType,
        format: entry.format,
        totalEpisodes: entry.totalEpisodes,
        mediaStatus: entry.mediaStatus,
      }) ?? (isMovie ? 1 : null);
    const total =
      availableCap ??
      resolveEffectiveTotalUnits({
        format: entry.format,
        totalUnits: entry.totalEpisodes,
      });
    const isMultiPartMovie = isMovie && (total ?? 1) > 1;
    const watchedCount = isOngoing
      ? Math.max(0, entry.episodesWatched || 0)
      : total !== null && total > 0
      ? Math.min(Math.max(0, entry.episodesWatched || 0), total)
      : Math.max(0, entry.episodesWatched || 0);
    const isDone = isOngoing
      ? false
      : entry.status === 'completed' || (total ? watchedCount >= total : false);
    const remaining = total && total > 0 ? Math.max(0, total - watchedCount) : 0;
    const unitShort = isBook ? 'Pg' : isManga ? 'Ch' : isMultiPartMovie ? 'Pt' : 'Ep';
    const hasNewEp = isOngoing && airedCap !== null && airedCap > watchedCount;
    const canSwipeRight = entry.status === 'watching' && !isDone && !isUnreleased;
    const swipeBadgeLabel = isMovie && !isMultiPartMovie ? 'Done' : `+1 ${unitShort}`;
    const swipeReady = dragOffset >= 61;

    const metaLineText = isMovie && !isMultiPartMovie
      ? watchedCount >= 1 || entry.status === 'completed'
        ? 'Completed'
        : 'Unwatched'
      : isWatchLater
      ? total && total > 0
        ? `${total}${isOngoing ? '+' : ''} ${unitShort === 'Ep' ? 'eps' : unitShort === 'Ch' ? 'chs' : 'pgs'}`
        : isOngoing
        ? 'Ongoing'
        : 'Saved'
      : total && total > 0
      ? remaining > 0
        ? `${unitShort} ${watchedCount} / ${total}${isOngoing ? '+' : ''} · ${remaining} left`
        : `${unitShort} ${watchedCount} / ${total}`
      : `${unitShort} ${watchedCount}`;

    return (
      <div className="relative w-full max-w-full min-w-0 overflow-hidden box-border">
        {canSwipeRight && dragOffset > 4 && (
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none"
            style={{
              opacity: Math.min(1, dragOffset / 56),
            }}
          >
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-transform duration-150 ${
                swipeReady
                  ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200 scale-105'
                  : 'bg-emerald-500/12 border-emerald-400/30 text-emerald-300 scale-95'
              }`}
            >
              <Check className="w-3 h-3" />
              <span>{swipeBadgeLabel}</span>
            </span>
          </div>
        )}
        <div
          onTouchStart={(e) => {
            const t = e.touches[0];
            if (!t) return;
            touchRef.current = {x: t.clientX, y: t.clientY, locked: null, buzzed: false};
            setIsDragging(true);
          }}
          onTouchMove={(e) => {
            const start = touchRef.current;
            const t = e.touches[0];
            if (!start || !t) return;
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (start.locked === null) {
              if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
              start.locked = Math.abs(dy) > Math.abs(dx) ? 'v' : 'h';
            }
            if (start.locked === 'v') {
              if (dragOffset !== 0) setDragOffset(0);
              return;
            }
            if (canSwipeRight && dx > 0) {
              if (dx >= 72 && !start.buzzed) {
                start.buzzed = true;
                triggerHaptic(HAPTIC_INCREMENT_MS, hapticsEnabled);
              }
              setDragOffset(Math.min(112, Math.round(dx * 0.85)));
            } else if (dragOffset !== 0) {
              setDragOffset(0);
            }
          }}
          onTouchEnd={(e) => {
            const start = touchRef.current;
            touchRef.current = null;
            setIsDragging(false);
            setDragOffset(0);
            const t = e.changedTouches[0];
            if (!start || !t) return;
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (start.locked === 'v' || Math.abs(dy) > Math.abs(dx)) return;
            if (canSwipeRight && dx >= 72) {
              onSwipeFlash(entry.anilistId);
              onIncrement(entry, isOngoing);
            } else if (dx <= -64) {
              onOpenMenu(entry);
            }
          }}
          onTouchCancel={() => {
            touchRef.current = null;
            setIsDragging(false);
            setDragOffset(0);
          }}
          style={{
            touchAction: 'pan-y',
            transform: dragOffset > 0 ? `translate3d(${dragOffset}px, 0, 0)` : undefined,
          }}
          className={`relative w-full max-w-full min-w-0 overflow-x-hidden box-border py-2.5 px-1.5 rounded-2xl hover:bg-white/[0.03] ${
            isDragging ? '' : 'transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]'
          } ${isFlashed ? 'bg-emerald-500/10' : ''}`}
        >
          <div className="flex items-center gap-3 w-full max-w-full min-w-0">
            <button
              type="button"
              onClick={() => onSelectAnime(entry.anilistId)}
              className="w-[52px] h-[78px] rounded-[10px] overflow-hidden bg-[var(--rx-surface)] shrink-0 border border-[var(--rx-border)]"
            >
              <MediaPosterImage
                src={entry.coverImage}
                alt={entry.title}
                mediaType={entry.mediaType}
                format={entry.format}
                className="w-full h-full object-cover"
              />
            </button>

            <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
              {/* Line 1: Bold truncated title + tiny New Ep dot/pill only when new ep dropped */}
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectAnime(entry.anilistId)}
                  className="text-left min-w-0 flex-1"
                >
                  <h3 className="font-display text-[14px] font-semibold text-[var(--rx-text)] truncate leading-snug hover:text-[var(--rx-accent-text)] transition-colors">
                    {entry.title}
                  </h3>
                </button>
                {hasNewEp && (
                  <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-[9.5px] font-bold leading-none whitespace-nowrap">
                    <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--rx-accent)] shrink-0" />
                    New Ep
                  </span>
                )}
              </div>

              {/* Line 2: Clean muted tabular progress text */}
              <div className="flex items-center gap-1.5 text-[12px] text-[var(--rx-text-muted)] tabular-nums min-w-0">
                {isEditingProgress ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onSaveInlineProgress(entry);
                    }}
                    className="inline-flex items-center gap-1"
                  >
                    <input
                      type="number"
                      min={0}
                      max={isOngoing ? 20000 : availableCap ?? total ?? 5000}
                      value={progressInput}
                      onChange={(e) => onProgressInputChange(e.target.value)}
                      autoFocus
                      className="w-16 h-6 rounded-md bg-[var(--rx-bg)] border border-[var(--rx-accent)] px-1.5 text-[11.5px] font-mono text-[var(--rx-text)]"
                    />
                    <button
                      type="submit"
                      className="h-6 px-2 rounded-md bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)] text-[10.5px] font-bold"
                    >
                      Save
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (isMovie || isWatchLater) return;
                      onStartEditProgress(entry);
                    }}
                    title={isMovie || isWatchLater ? undefined : 'Tap to edit progress'}
                    className={`truncate font-mono text-[11.5px] text-[var(--rx-text-muted)] ${
                      isMovie || isWatchLater ? '' : 'hover:text-[var(--rx-text)] cursor-pointer'
                    }`}
                  >
                    {metaLineText}
                  </button>
                )}
              </div>
            </div>

            {/* Right Controls: snug active-theme +1 Ep / +1 Ch pill + subtle ... */}
            <div className="flex items-center gap-1 shrink-0">
              {isWatchLater ? (
                isUnreleased ? (
                  <span className="h-7 px-2.5 rounded-full bg-white/[0.06] text-[var(--rx-text-muted)] text-[11px] font-semibold flex items-center whitespace-nowrap">
                    Soon
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(HAPTIC_INCREMENT_MS, hapticsEnabled);
                      onStartWatching(entry);
                    }}
                    className="h-8 px-3 rounded-full bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-[var(--rx-accent-ink,#FFFFFF)] text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors active:scale-[0.97]"
                  >
                    <Play className="w-2.5 h-2.5 fill-current shrink-0" />
                    <span>Start</span>
                  </button>
                )
              ) : isUnreleased ? (
                <span className="h-7 px-2.5 rounded-full bg-white/[0.06] text-[var(--rx-text-muted)] text-[11px] font-semibold flex items-center whitespace-nowrap">
                  Soon
                </span>
              ) : !isDone ? (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(HAPTIC_INCREMENT_MS, hapticsEnabled);
                    onIncrement(entry, isOngoing);
                  }}
                  className="h-8 px-3 rounded-full bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-[var(--rx-accent-ink,#FFFFFF)] text-[11.5px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer transition-colors active:scale-[0.97]"
                >
                  {isMovie ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Done</span>
                    </>
                  ) : (
                    <span>+1 {unitShort}</span>
                  )}
                </button>
              ) : (
                <span className="h-8 px-2.5 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap">
                  <Check className="w-3 h-3" />
                  <span>Done</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => onOpenMenu(entry)}
                aria-label={`Actions for ${entry.title}${selectedCustomList ? ` in ${selectedCustomList.name}` : ''}`}
                className="h-8 w-8 rounded-full hover:bg-white/[0.08] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

export const MyListsView: React.FC<MyListsViewProps> = ({
  onSelectAnimeId,
  onGoExplore,
  initialTarget,
  onBackToHub,
}) => {
  const {
    user,
    authReady,
    currentUserProfile,
    watchlistArray,
    directLinks,
    airedEpisodeCaps,
    customLists,
    preferences,
    incrementEpisode,
    upsertWatchlist,
    removeFromWatchlist,
    restoreWatchlistEntry,
    updateWatchlistTags,
    createCustomList,
    toggleItemInCustomList,
    deleteCustomList,
    mergeWatchlistDuplicates,
    showToast,
    requestSignIn,
    acquireScope,
  } = useVault();

  useEffect(() => acquireScope('lists'), [acquireScope]);

  const [listViewMode, setListViewMode] = useState<'hub' | 'detail'>('hub');
  const [activeTab, setActiveTab] = useState<WatchStatus>('watching');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('ALL');
  const [audioFilter, setAudioFilter] = useState<AudioFilterMode>('all');
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);
  const [selectedGenreFilter, setSelectedGenreFilter] = useState('');
  const [releaseStatusFilter, setReleaseStatusFilter] = useState<string>('ALL');
  const dubCacheVersion = useDubCacheVersion();
  const [sortBy, setSortBy] = useState<'recent' | 'az' | 'rating'>('recent');

  const [franchiseView, setFranchiseView] = useState(false);
  const [expandedFranchises, setExpandedFranchises] = useState<Record<string, boolean>>({});
  const [mergingDuplicates, setMergingDuplicates] = useState(false);
  const [swipeFlashId, setSwipeFlashId] = useState<number | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(36);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const [newEpsOnly, setNewEpsOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [selectedCustomListId, setSelectedCustomListId] = useState<string>('');
  const [tagInput, setTagInput] = useState('');
  const [editingProgressId, setEditingProgressId] = useState<number | null>(null);
  const [progressInput, setProgressInput] = useState('');
  const progressInputRef = useRef(progressInput);
  progressInputRef.current = progressInput;
  const [menuEntry, setMenuEntry] = useState<WatchlistEntry | null>(null);
  const [undoRemovedEntry, setUndoRemovedEntry] = useState<WatchlistEntry | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const [shareUrlModal, setShareUrlModal] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const [showCreateList, setShowCreateList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListEmoji, setNewListEmoji] = useState('🔥');
  const [newListColor, setNewListColor] = useState('#E11D48');
  const [newListVisibility, setNewListVisibility] = useState<'private' | 'friends'>('private');
  const [creatingList, setCreatingList] = useState(false);
  const [downloadingMangaId, setDownloadingMangaId] = useState<number | null>(null);
  const [offlineDownloadedMap, setOfflineDownloadedMap] = useState<Record<number, string>>({});

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const selectedCustomList = useMemo(
    () => customLists.find((l) => l.id === selectedCustomListId) ?? null,
    [customLists, selectedCustomListId]
  );

  useEffect(() => {
    if (!initialTarget) return;
    setSelectedGenreFilter('');
    setReleaseStatusFilter('ALL');
    setAudioFilter('all');
    setNewEpsOnly(false);
    setSelectedTag('');
    if (initialTarget.kind === 'create') {
      setShowCreateList(true);
      setListViewMode('hub');
      return;
    }
    if (initialTarget.kind === 'favorites') {
      setFavoritesOnly(true);
      setSelectedCustomListId('');
      setListViewMode('detail');
      return;
    }
    if (initialTarget.kind === 'custom' && initialTarget.customListId) {
      setFavoritesOnly(false);
      setSelectedCustomListId(initialTarget.customListId);
      setListViewMode('detail');
      return;
    }
    if (initialTarget.kind === 'status' && initialTarget.status) {
      setFavoritesOnly(false);
      setSelectedCustomListId('');
      setActiveTab(initialTarget.status);
      setListViewMode('detail');
    }
  }, [initialTarget]);

  useEffect(() => {
    if (selectedCustomListId && !selectedCustomList) {
      setSelectedCustomListId('');
    }
  }, [selectedCustomListId, selectedCustomList]);

  const duplicateGroups = useMemo(
    () => findWatchlistDuplicateGroups(watchlistArray),
    [watchlistArray]
  );

  useEffect(() => {
    setVisibleLimit(36);
  }, [
    activeTab,
    mediaFilter,
    audioFilter,
    selectedGenreFilter,
    releaseStatusFilter,
    sortBy,
    selectedTag,
    selectedCustomListId,
    franchiseView,
    newEpsOnly,
  ]);

  const mediaTypeCounts = useMemo<Record<MediaFilter, number>>(() => {
    let anime = 0;
    let manga = 0;
    let cinema = 0;
    for (const item of watchlistArray) {
      if (isEntryBook(item)) continue;
      if (isEntryManga(item)) manga += 1;
      else if (isEntryCinema(item)) cinema += 1;
      else anime += 1;
    }
    return {
      ALL: anime + manga + cinema,
      ANIME: anime,
      MANGA: manga,
      CINEMA: cinema,
    };
  }, [watchlistArray]);

  const scopedList = useMemo(() => {
    return watchlistArray.filter((item) => {
      if (isEntryBook(item)) return false;
      if (mediaFilter === 'ALL') return true;
      if (mediaFilter === 'MANGA') return isEntryManga(item);
      if (mediaFilter === 'CINEMA') return isEntryCinema(item);
      return !isEntryManga(item) && !isEntryCinema(item);
    });
  }, [watchlistArray, mediaFilter]);

  const allNonBookEntries = useMemo(
    () => watchlistArray.filter((item) => !isEntryBook(item)),
    [watchlistArray]
  );

  const availableGenresInList = useMemo(() => {
    const genreSet = new Set<string>();
    const source = selectedCustomList
      ? allNonBookEntries.filter((it) => selectedCustomList.anilistIds.includes(it.anilistId))
      : scopedList.filter((it) => it.status === activeTab);
    for (const item of source) {
      for (const g of item.genres ?? []) {
        if (g && g.trim()) genreSet.add(g.trim());
      }
    }
    return Array.from(genreSet).sort((a, b) => a.localeCompare(b));
  }, [allNonBookEntries, scopedList, selectedCustomList, activeTab]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const item of scopedList) {
      for (const t of filterVisibleCustomTags(item.customTags)) {
        if (t.trim()) tagSet.add(t.trim());
      }
    }
    return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
  }, [scopedList]);

  const getKnownAiredCap = useCallback(
    (entry: WatchlistEntry): number | null => {
      if (entry.mediaStatus !== 'RELEASING' || entry.format === 'MOVIE') return null;
      const liveCap = airedEpisodeCaps[entry.anilistId];
      if (typeof liveCap === 'number' && liveCap > 0) return liveCap;
      const fallbackCap = computeAvailableEpisodeCap({
        type: entry.mediaType,
        mediaType: entry.mediaType,
        format: entry.format,
        totalEpisodes: entry.totalEpisodes,
        mediaStatus: entry.mediaStatus,
      });
      return typeof fallbackCap === 'number' && fallbackCap > 0 ? fallbackCap : null;
    },
    [airedEpisodeCaps]
  );

  const newEpsCount = useMemo(() => {
    let total = 0;
    for (const item of scopedList) {
      if (item.status !== 'watching') continue;
      if (selectedTag && !(item.customTags ?? []).includes(selectedTag)) continue;
      const cap = getKnownAiredCap(item);
      if (cap !== null && cap > (item.episodesWatched || 0)) {
        total += 1;
      }
    }
    return total;
  }, [scopedList, selectedTag, getKnownAiredCap]);

  useEffect(() => {
    if (newEpsOnly && (activeTab !== 'watching' || selectedCustomList || newEpsCount === 0)) {
      setNewEpsOnly(false);
    }
  }, [newEpsOnly, activeTab, selectedCustomList, newEpsCount]);

  const showAudioFilterStrip =
    mediaFilter === 'ALL' || mediaFilter === 'ANIME' || mediaFilter === 'CINEMA';
  const effectiveAudioFilter: AudioFilterMode = showAudioFilterStrip ? audioFilter : 'all';

  useEffect(() => {
    if (!showAudioFilterStrip || (audioFilter !== 'eng_dub' && audioFilter !== 'hindi_dub')) {
      return;
    }
    const candidates = scopedList
      .filter((item) => !isEntryBook(item) && !isEntryManga(item) && !isEntryCinema(item))
      .slice(0, 40);
    for (const item of candidates) {
      if (getCachedDubInfoById(item.anilistId)) continue;
      const media = entryToMedia(item);
      if (isStrictlyUnreleasedMedia(media)) continue;
      void fetchAnimeDubInfo(media);
    }
  }, [showAudioFilterStrip, audioFilter, scopedList]);

  const entryMatchesAudio = useCallback(
    (item: WatchlistEntry): boolean => {
      if (effectiveAudioFilter === 'all') return true;
      const flags = getMediaAudioFlags(entryToMedia(item), directLinks);
      return matchesAudioFilter(effectiveAudioFilter, flags);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveAudioFilter, directLinks, dubCacheVersion]
  );

  const counts = useMemo(() => {
    const map: Record<WatchStatus, number> = {
      watching: 0,
      watch_later: 0,
      completed: 0,
      dropped: 0,
    };
    for (const item of scopedList) {
      if (selectedTag && !(item.customTags ?? []).includes(selectedTag)) continue;
      if (!entryMatchesAudio(item)) continue;
      map[item.status] = (map[item.status] ?? 0) + 1;
    }
    return map;
  }, [scopedList, selectedTag, entryMatchesAudio]);

  const listTabs: {value: WatchStatus; label: string}[] = useMemo(
    () => [
      {
        value: 'watching',
        label:
          mediaFilter === 'MANGA'
            ? 'Reading'
            : mediaFilter === 'ALL'
            ? 'Active'
            : 'Watching',
      },
      {
        value: 'watch_later',
        label: mediaFilter === 'MANGA' ? 'Read Later' : 'Watch Later',
      },
      {value: 'completed', label: 'Completed'},
      {value: 'dropped', label: 'Dropped'},
    ],
    [mediaFilter]
  );

  const filtered = useMemo(() => {
    let list: WatchlistEntry[];
    if (favoritesOnly) {
      list = scopedList.filter((item) => {
        if (!isWatchlistFavorite(item)) return false;
        if (selectedTag && !(item.customTags ?? []).includes(selectedTag)) return false;
        if (selectedGenreFilter && !(item.genres ?? []).includes(selectedGenreFilter)) return false;
        if (releaseStatusFilter !== 'ALL' && item.mediaStatus !== releaseStatusFilter) return false;
        if (!entryMatchesAudio(item)) return false;
        return true;
      });
    } else if (selectedCustomList) {
      const idSet = new Set(selectedCustomList.anilistIds);
      list = watchlistArray.filter((item) => {
        if (isEntryBook(item)) return false;
        if (!idSet.has(item.anilistId)) return false;
        if (mediaFilter === 'MANGA' && !isEntryManga(item)) return false;
        if (mediaFilter === 'CINEMA' && !isEntryCinema(item)) return false;
        if (mediaFilter === 'ANIME' && (isEntryManga(item) || isEntryCinema(item))) {
          return false;
        }
        if (selectedGenreFilter && !(item.genres ?? []).includes(selectedGenreFilter)) return false;
        if (releaseStatusFilter !== 'ALL' && item.mediaStatus !== releaseStatusFilter) return false;
        if (!entryMatchesAudio(item)) return false;
        return true;
      });
    } else {
      list = scopedList.filter((item) => {
        if (item.status !== activeTab) return false;
        if (selectedTag && !(item.customTags ?? []).includes(selectedTag)) return false;
        if (selectedGenreFilter && !(item.genres ?? []).includes(selectedGenreFilter)) return false;
        if (releaseStatusFilter !== 'ALL' && item.mediaStatus !== releaseStatusFilter) return false;
        if (!entryMatchesAudio(item)) return false;
        if (newEpsOnly && activeTab === 'watching') {
          const cap = getKnownAiredCap(item);
          if (cap === null || cap <= (item.episodesWatched || 0)) return false;
        }
        return true;
      });
    }
    if (sortBy === 'az') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === 'rating') {
      return [...list].sort((a, b) => {
        const scoreA = getWatchlistSortRating(a);
        const scoreB = getWatchlistSortRating(b);
        const hasA = scoreA > 0;
        const hasB = scoreB > 0;
        if (hasA !== hasB) return hasA ? -1 : 1;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return a.title.localeCompare(b.title);
      });
    }
    return list;
  }, [
    favoritesOnly,
    selectedCustomList,
    watchlistArray,
    scopedList,
    activeTab,
    selectedTag,
    selectedGenreFilter,
    releaseStatusFilter,
    mediaFilter,
    sortBy,
    newEpsOnly,
    getKnownAiredCap,
    entryMatchesAudio,
  ]);

  const franchiseScopeEntries = useMemo(() => {
    if (selectedCustomList) {
      return filtered;
    }
    return scopedList.filter(
      (item) =>
        (!selectedTag || (item.customTags ?? []).includes(selectedTag)) &&
        entryMatchesAudio(item)
    );
  }, [selectedCustomList, filtered, scopedList, selectedTag, entryMatchesAudio]);

  const allScopedFranchises = useMemo(
    () => buildWatchlistFranchiseGroups(franchiseScopeEntries),
    [franchiseScopeEntries]
  );

  const getFranchiseDerivedStatus = useCallback((group: {items: WatchlistEntry[]}): WatchStatus => {
    if (group.items.some((it) => it.status === 'watching')) return 'watching';
    if (group.items.length > 0 && group.items.every((it) => it.status === 'completed')) {
      return 'completed';
    }
    if (group.items.some((it) => it.status === 'watch_later')) return 'watch_later';
    return 'dropped';
  }, []);

  const franchiseStatusCounts = useMemo(() => {
    const map: Record<WatchStatus, number> = {
      watching: 0,
      watch_later: 0,
      completed: 0,
      dropped: 0,
    };
    for (const group of allScopedFranchises) {
      const derived = getFranchiseDerivedStatus(group);
      map[derived] = (map[derived] ?? 0) + 1;
    }
    return map;
  }, [allScopedFranchises, getFranchiseDerivedStatus]);

  const franchiseGroups = useMemo(() => {
    if (!franchiseView) {
      return buildWatchlistFranchiseGroups(filtered);
    }
    if (selectedCustomList) {
      return allScopedFranchises;
    }
    return allScopedFranchises.filter((group) => getFranchiseDerivedStatus(group) === activeTab);
  }, [
    franchiseView,
    filtered,
    selectedCustomList,
    allScopedFranchises,
    getFranchiseDerivedStatus,
    activeTab,
  ]);

  const totalGroupedEntries = useMemo(
    () => franchiseGroups.reduce((sum, group) => sum + group.items.length, 0),
    [franchiseGroups]
  );

  const visibleFiltered = useMemo(
    () => filtered.slice(0, visibleLimit),
    [filtered, visibleLimit]
  );

  const visibleFranchiseGroups = useMemo(
    () => franchiseGroups.slice(0, visibleLimit),
    [franchiseGroups, visibleLimit]
  );

  const totalDisplayedCount = franchiseView ? franchiseGroups.length : filtered.length;
  const hasMoreItems = totalDisplayedCount > visibleLimit;

  useEffect(() => {
    if (!hasMoreItems) return;
    const node = loadMoreSentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleLimit((prev) => prev + 36);
        }
      },
      {rootMargin: '240px'}
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [hasMoreItems, visibleLimit]);

  const handleStartEditProgress = useCallback((entry: WatchlistEntry) => {
    setEditingProgressId(entry.anilistId);
    setProgressInput(String(entry.episodesWatched || 0));
  }, []);

  const handleIncrementCard = useCallback(
    (entry: WatchlistEntry, isOngoing: boolean) => {
      void incrementEpisode(entry, {isReleasing: isOngoing});
    },
    [incrementEpisode]
  );

  const handleStartWatchingCard = useCallback(
    (entry: WatchlistEntry) => {
      void upsertWatchlist(entryToMedia(entry), {status: 'watching'});
      showToast(`Moved ${entry.title} to Watching`, 'success');
    },
    [upsertWatchlist, showToast]
  );

  const handleSwipeFlashCard = useCallback((id: number) => {
    setSwipeFlashId(id);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setSwipeFlashId((cur) => (cur === id ? null : cur));
      flashTimerRef.current = null;
    }, 650);
  }, []);

  const handleOpenCardMenu = useCallback((entry: WatchlistEntry) => {
    setTagInput('');
    setMenuEntry(entry);
  }, []);

  const handleToggleCustomListCard = useCallback(
    (listId: string, anilistId: number) => {
      void toggleItemInCustomList(listId, anilistId);
    },
    [toggleItemInCustomList]
  );

  const handleShareCurrentShelf = () => {
    const listTitle = selectedCustomList
      ? selectedCustomList.name
      : `${listTabs.find((t) => t.value === activeTab)?.label || 'My List'} (${mediaFilter})`;
    const listEmoji = selectedCustomList?.emoji || '✨';
    const payload = {
      name: listTitle,
      emoji: listEmoji,
      ownerName: currentUserProfile.displayName || user?.displayName || 'Ryuxy Member',
      items: filtered.slice(0, 25).map((entry) => ({
        id: entry.anilistId,
        title: entry.title,
        cover: entry.coverImage || '',
        mediaType: entry.mediaType,
        format: entry.format,
      })),
    };
    const encoded = encodeSharePayload(payload);
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://ryuxy.app';
    const shareUrl = `${base}/?share=${encoded}`;
    setCopiedShare(false);
    setShareUrlModal(shareUrl);
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrlModal) return;
    try {
      await navigator.clipboard.writeText(shareUrlModal);
      setCopiedShare(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedShare(false);
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // ignore
    }
  };

  const handleAddTagToEntry = async (entry: WatchlistEntry, rawTag: string) => {
    const cleaned = rawTag.trim().slice(0, 32);
    if (!cleaned) return;
    const existing = entry.customTags ?? [];
    if (!existing.includes(cleaned)) {
      const nextTags = [...existing, cleaned];
      await updateWatchlistTags(entryToMedia(entry), nextTags);
      setMenuEntry((prev) =>
        prev && prev.anilistId === entry.anilistId ? {...prev, customTags: nextTags} : prev
      );
    }
    setTagInput('');
  };

  const handleRemoveTagFromEntry = async (entry: WatchlistEntry, tagToRemove: string) => {
    const next = (entry.customTags ?? []).filter((t) => t !== tagToRemove);
    await updateWatchlistTags(entryToMedia(entry), next);
    setMenuEntry((prev) =>
      prev && prev.anilistId === entry.anilistId ? {...prev, customTags: next} : prev
    );
    if (
      selectedTag === tagToRemove &&
      !scopedList.some(
        (e) => e.anilistId !== entry.anilistId && (e.customTags ?? []).includes(tagToRemove)
      )
    ) {
      setSelectedTag('');
    }
  };

  const handleCreateCustomList = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newListName.trim();
    if (!cleanName) return;
    if (!user) {
      requestSignIn('Sign in to create custom lists synced across devices.');
      return;
    }
    setCreatingList(true);
    try {
      const created = await createCustomList({
        name: cleanName,
        emoji: newListEmoji,
        accentColor: newListColor,
        visibility: newListVisibility,
      });
      if (created) {
        setNewListName('');
        setShowCreateList(false);
        setSelectedCustomListId(created.id);
      }
    } finally {
      setCreatingList(false);
    }
  };

  const handleRemoveWithUndo = async (entry: WatchlistEntry) => {
    setMenuEntry(null);
    const removed = await removeFromWatchlist(entry.anilistId);
    if (removed) {
      setUndoRemovedEntry(removed);
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      undoTimerRef.current = setTimeout(() => {
        setUndoRemovedEntry(null);
      }, 4200);
    }
  };

  const handleDecrementEntry = async (entry: WatchlistEntry) => {
    if (entry.mediaStatus === 'NOT_YET_RELEASED') return;
    if (entry.episodesWatched <= 0) return;
    const nextCount = Math.max(0, entry.episodesWatched - 1);
    const sortedWatched = [...(entry.watchedEpisodeNumbers ?? [])].sort((a, b) => a - b);
    const nextWatched = sortedWatched.slice(0, -1);
    const nextStatus = resolveWatchStatusOnProgressChange({
      currentStatus: entry.status,
      mediaStatus: entry.mediaStatus,
      nextProgress: nextCount,
      totalUnits: entry.totalEpisodes,
      format: entry.format,
      mediaType: entry.mediaType,
    });
    await upsertWatchlist(entryToMedia(entry), {
      episodesWatched: nextCount,
      watchedEpisodeNumbers: nextWatched,
      status: nextStatus,
    });
  };

  const handleSaveInlineProgress = useCallback(
    async (entry: WatchlistEntry) => {
      if (entry.mediaStatus === 'NOT_YET_RELEASED') {
        setEditingProgressId(null);
        return;
      }
      const num = parseInt(progressInputRef.current, 10);
      if (!Number.isFinite(num) || num < 0) {
        setEditingProgressId(null);
        return;
      }
      const isOngoing = entry.mediaStatus === 'RELEASING';
      const cap = computeAvailableEpisodeCap({
        type: entry.mediaType,
        mediaType: entry.mediaType,
        format: entry.format,
        totalEpisodes: entry.totalEpisodes,
        mediaStatus: entry.mediaStatus,
      });
      const clamped = isOngoing
        ? Math.min(20000, Math.max(0, num))
        : cap !== null && cap > 0
        ? Math.min(cap, num)
        : num;
      const nextStatus = resolveWatchStatusOnProgressChange({
        currentStatus: entry.status,
        mediaStatus: entry.mediaStatus,
        nextProgress: clamped,
        totalUnits: cap ?? entry.totalEpisodes,
        format: entry.format,
        mediaType: entry.mediaType,
      });
      await upsertWatchlist(entryToMedia(entry), {
        episodesWatched: clamped,
        status: nextStatus,
      });
      if (mountedRef.current) {
        setEditingProgressId(null);
      }
    },
    [upsertWatchlist]
  );

  const handleSaveInlineProgressCard = useCallback(
    (target: WatchlistEntry) => {
      void handleSaveInlineProgress(target);
    },
    [handleSaveInlineProgress]
  );

  const handleQuickOfflineDownload = async (entry: WatchlistEntry) => {
    if (downloadingMangaId === entry.anilistId) return;
    setDownloadingMangaId(entry.anilistId);
    try {
      const existing = await getOfflineChaptersForManga(entry.anilistId);
      if (!mountedRef.current) return;
      const cachedIds = new Set(existing.map((r) => r.chapterId));
      const res = await fetchMangaChapters(entry.title, null, {
        sourceMode: 'auto',
        countryOfOrigin: entry.countryOfOrigin ?? null,
        mediaFormat: entry.format ?? null,
      });
      if (!mountedRef.current) return;
      const ascending = [...(res.chapters ?? [])].sort(
        (a, b) => (a.numericChapter ?? 0) - (b.numericChapter ?? 0)
      );
      const nextTarget =
        ascending.find(
          (ch) => (ch.numericChapter ?? 0) > entry.episodesWatched && !cachedIds.has(ch.id)
        ) || ascending.find((ch) => !cachedIds.has(ch.id));
      if (!nextTarget) {
        setOfflineDownloadedMap((prev) => ({
          ...prev,
          [entry.anilistId]: existing.length > 0 ? `${existing.length} saved` : 'No feed',
        }));
        if (existing.length === 0) onSelectAnimeId(entry.anilistId);
        return;
      }
      const pageRes = await fetchMangaPages(nextTarget, preferences.dataSaver, entry.anilistId);
      if (!mountedRef.current) {
        pageRes.cleanup?.();
        return;
      }
      if (pageRes.pages.length > 0) {
        await saveOfflineChapter({
          anilistId: entry.anilistId,
          mangaTitle: entry.title,
          coverImage: entry.coverImage ?? undefined,
          chapter: nextTarget,
          pages: pageRes.pages,
        });
        pageRes.cleanup?.();
        if (!mountedRef.current) return;
        setOfflineDownloadedMap((prev) => ({
          ...prev,
          [entry.anilistId]: `Ch ${nextTarget.chapterNumber}`,
        }));
      } else {
        onSelectAnimeId(entry.anilistId);
      }
    } catch {
      if (mountedRef.current) {
        onSelectAnimeId(entry.anilistId);
      }
    } finally {
      if (mountedRef.current) {
        setDownloadingMangaId(null);
      }
    }
  };

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden box-border space-y-2 pb-[calc(9.5rem+env(safe-area-inset-bottom,0px))] lg:pb-12">
      {authReady && !user && (
        <div
          data-testid="mylists-guest-strip"
          className="w-full max-w-full min-w-0 box-border flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)]"
        >
          <p className="text-xs text-[var(--rx-text-muted)] truncate min-w-0">
            Sign in to sync your lists across devices
          </p>
          <button
            type="button"
            onClick={() =>
              requestSignIn('Sign in to access and sync your personal lists.')
            }
            className="rx-pill-cta h-[32px] px-3.5 rounded-full text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97]"
          >
            Sign In
          </button>
        </div>
      )}

      {listViewMode === 'hub' ? (
        /* ===== MY LISTS HUB (Stacked Single-Column Rows: Left Icon Orb + Right 3-Poster Collage) ===== */
        <div className="space-y-5 pt-1 rx-view-enter">
          <section className="space-y-2.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--rx-text-muted)] px-0.5">
              Smart Lists
            </h2>
            <div data-testid="mylists-smart-rows" className="flex flex-col gap-2.5">
              {(
                [
                  {
                    key: 'favorites' as const,
                    label: 'Favorites',
                    entries: allNonBookEntries.filter((e) => isWatchlistFavorite(e)),
                    onOpen: () => {
                      setSelectedCustomListId('');
                      setNewEpsOnly(false);
                      setFavoritesOnly(true);
                      setMediaFilter('ALL');
                      setSelectedGenreFilter('');
                      setReleaseStatusFilter('ALL');
                      setAudioFilter('all');
                      setListViewMode('detail');
                    },
                  },
                  {
                    key: 'watching' as const,
                    label: 'Active',
                    entries: allNonBookEntries.filter((e) => e.status === 'watching'),
                    onOpen: () => {
                      setSelectedCustomListId('');
                      setNewEpsOnly(false);
                      setFavoritesOnly(false);
                      setActiveTab('watching');
                      setMediaFilter('ALL');
                      setSelectedGenreFilter('');
                      setReleaseStatusFilter('ALL');
                      setAudioFilter('all');
                      setListViewMode('detail');
                    },
                  },
                  ...(allNonBookEntries.filter((e) => {
                    if (e.status !== 'watching') return false;
                    const cap = getKnownAiredCap(e);
                    return cap !== null && cap > (e.episodesWatched || 0);
                  }).length > 0
                    ? [
                        {
                          key: 'new_eps' as const,
                          label: 'New Episodes',
                          entries: allNonBookEntries.filter((e) => {
                            if (e.status !== 'watching') return false;
                            const cap = getKnownAiredCap(e);
                            return cap !== null && cap > (e.episodesWatched || 0);
                          }),
                          accent: true,
                          onOpen: () => {
                            setSelectedCustomListId('');
                            setFavoritesOnly(false);
                            setActiveTab('watching');
                            setNewEpsOnly(true);
                            setMediaFilter('ALL');
                            setSelectedGenreFilter('');
                            setReleaseStatusFilter('ALL');
                            setAudioFilter('all');
                            setListViewMode('detail');
                          },
                        },
                      ]
                    : []),
                  {
                    key: 'watch_later' as const,
                    label: 'Watch Later',
                    entries: allNonBookEntries.filter((e) => e.status === 'watch_later'),
                    onOpen: () => {
                      setSelectedCustomListId('');
                      setNewEpsOnly(false);
                      setFavoritesOnly(false);
                      setActiveTab('watch_later');
                      setMediaFilter('ALL');
                      setSelectedGenreFilter('');
                      setReleaseStatusFilter('ALL');
                      setAudioFilter('all');
                      setListViewMode('detail');
                    },
                  },
                  {
                    key: 'completed' as const,
                    label: 'Completed',
                    entries: allNonBookEntries.filter((e) => e.status === 'completed'),
                    onOpen: () => {
                      setSelectedCustomListId('');
                      setNewEpsOnly(false);
                      setFavoritesOnly(false);
                      setActiveTab('completed');
                      setMediaFilter('ALL');
                      setSelectedGenreFilter('');
                      setReleaseStatusFilter('ALL');
                      setAudioFilter('all');
                      setListViewMode('detail');
                    },
                  },
                  {
                    key: 'dropped' as const,
                    label: 'Dropped',
                    entries: allNonBookEntries.filter((e) => e.status === 'dropped'),
                    onOpen: () => {
                      setSelectedCustomListId('');
                      setNewEpsOnly(false);
                      setFavoritesOnly(false);
                      setActiveTab('dropped');
                      setMediaFilter('ALL');
                      setSelectedGenreFilter('');
                      setReleaseStatusFilter('ALL');
                      setAudioFilter('all');
                      setListViewMode('detail');
                    },
                  },
                ] as {
                  key: string;
                  label: string;
                  entries: WatchlistEntry[];
                  accent?: boolean;
                  onOpen: () => void;
                }[]
              ).map((card) => {
                const posters = card.entries
                  .map((e) => e.coverImage)
                  .filter((u): u is string => Boolean(u))
                  .slice(0, 3);
                const RowIcon =
                  card.key === 'favorites'
                    ? Heart
                    : card.key === 'watching'
                    ? Play
                    : card.key === 'new_eps'
                    ? Bell
                    : card.key === 'watch_later'
                    ? Clock
                    : card.key === 'completed'
                    ? Check
                    : Pause;
                const orbClass =
                  card.key === 'favorites'
                    ? 'bg-rose-500/12 text-rose-400 border-[var(--rx-border)]'
                    : card.key === 'watching' || card.key === 'new_eps'
                    ? 'bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] border-[var(--rx-border)]'
                    : card.key === 'completed'
                    ? 'bg-emerald-500/12 text-emerald-400 border-[var(--rx-border)]'
                    : card.key === 'watch_later'
                    ? 'bg-amber-500/12 text-amber-400 border-[var(--rx-border)]'
                    : 'bg-white/[0.06] text-[var(--rx-text-muted)] border-[var(--rx-border)]';
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={card.onOpen}
                    className="w-full flex items-center gap-3 p-3 rounded-[18px] bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-left transition-colors cursor-pointer active:scale-[0.985]"
                  >
                    <div
                      className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${orbClass}`}
                    >
                      <RowIcon
                        className={`w-4 h-4 ${
                          card.key === 'watching'
                            ? 'fill-current ml-0.5'
                            : card.key === 'favorites'
                            ? 'fill-current'
                            : ''
                        }`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {card.accent && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--rx-accent)] shrink-0" />
                        )}
                        <span className="font-display text-[15px] font-semibold text-[var(--rx-text)] truncate">
                          {card.label}
                        </span>
                      </div>
                      <span className="text-[12px] font-mono text-[var(--rx-text-muted)] tabular-nums">
                        {card.entries.length} {card.entries.length === 1 ? 'title' : 'titles'}
                      </span>
                    </div>
                    {posters.length > 0 && (
                      <div
                        className="relative h-[48px] shrink-0 flex items-center"
                        style={{width: `${34 + (posters.length - 1) * 14}px`}}
                      >
                        {posters.map((src, idx) => (
                          <img
                            key={`${card.key}-p-${idx}`}
                            src={src}
                            alt=""
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-[34px] h-[48px] rounded-[7px] object-cover border border-black/45 shadow-md absolute top-0"
                            style={{
                              right: `${(posters.length - 1 - idx) * 14}px`,
                              zIndex: 3 - idx,
                            }}
                          />
                        ))}
                      </div>
                    )}
                    <ChevronRight className="w-4 h-4 text-[var(--rx-text-muted)] shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--rx-text-muted)]">
                Your Collections
              </h2>
              {duplicateGroups.length > 0 && (
                <button
                  type="button"
                  disabled={mergingDuplicates}
                  onClick={() => {
                    setMergingDuplicates(true);
                    void mergeWatchlistDuplicates()
                      .then((removed) => {
                        if (removed > 0) {
                          showToast(
                            `Merged ${removed} duplicate watchlist ${removed === 1 ? 'entry' : 'entries'} cleanly.`,
                            'success'
                          );
                        }
                      })
                      .finally(() => setMergingDuplicates(false));
                  }}
                  className="text-[11px] font-semibold text-[var(--rx-accent-text)] inline-flex items-center gap-1 cursor-pointer"
                >
                  {mergingDuplicates ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Merge {duplicateGroups.length} Duplicates</span>
                </button>
              )}
            </div>

            <div data-testid="mylists-collection-rows" className="flex flex-col gap-2.5">
              {customLists.map((list) => {
                const listEntries = allNonBookEntries.filter((e) =>
                  list.anilistIds.includes(e.anilistId)
                );
                const posters = listEntries
                  .map((e) => e.coverImage)
                  .filter((u): u is string => Boolean(u))
                  .slice(0, 3);
                return (
                  <div
                    key={list.id}
                    className="flex items-center gap-2.5 p-3 rounded-[18px] bg-[var(--rx-surface)] border border-[var(--rx-border)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomListId(list.id);
                        setNewEpsOnly(false);
                        setMediaFilter('ALL');
                        setSelectedGenreFilter('');
                        setReleaseStatusFilter('ALL');
                        setAudioFilter('all');
                        setListViewMode('detail');
                      }}
                      className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer active:scale-[0.985]"
                    >
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center text-base border border-[var(--rx-border)] shrink-0"
                        style={{background: `${list.accentColor}22`}}
                      >
                        {list.emoji}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-[15px] font-semibold text-[var(--rx-text)] truncate">
                          {list.name}
                        </div>
                        <span className="text-[12px] font-mono text-[var(--rx-text-muted)] tabular-nums">
                          {list.anilistIds.length} {list.anilistIds.length === 1 ? 'title' : 'titles'}
                        </span>
                      </div>
                      {posters.length > 0 && (
                        <div
                          className="relative h-[48px] shrink-0 flex items-center"
                          style={{width: `${34 + (posters.length - 1) * 14}px`}}
                        >
                          {posters.map((src, idx) => (
                            <img
                              key={`${list.id}-p-${idx}`}
                              src={src}
                              alt=""
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-[34px] h-[48px] rounded-[7px] object-cover border border-black/45 shadow-md absolute top-0"
                              style={{
                                right: `${(posters.length - 1 - idx) * 14}px`,
                                zIndex: 3 - idx,
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </button>
                    <HoldToDeleteButton
                      title={`Hold to delete list ${list.name}`}
                      ariaLabel={`Hold to delete custom list ${list.name}`}
                      onConfirm={() => {
                        if (selectedCustomListId === list.id) setSelectedCustomListId('');
                        void deleteCustomList(list.id);
                      }}
                      className="h-8 w-8 rounded-full text-[var(--rx-text-muted)] hover:text-rose-400 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </HoldToDeleteButton>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setShowCreateList(true)}
                className="w-full min-h-[58px] flex items-center justify-center gap-2 p-3 rounded-[18px] border border-dashed border-[var(--rx-border)] hover:border-[var(--rx-accent)]/60 text-[var(--rx-accent-text)] font-semibold text-[13.5px] transition-colors cursor-pointer active:scale-[0.985]"
              >
                <Plus className="w-4 h-4" />
                <span>New List</span>
              </button>
            </div>
          </section>
        </div>
      ) : (
        /* ===== OPENED LIST DETAIL VIEW ===== */
        <div className="space-y-3 pt-1 rx-drill-enter">
          {/* Header: <- List Name + Share & Collections icon orbs */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setListViewMode('hub');
                  setNewEpsOnly(false);
                  setFavoritesOnly(false);
                  setSelectedCustomListId('');
                  setSelectedGenreFilter('');
                  setReleaseStatusFilter('ALL');
                  setAudioFilter('all');
                  onBackToHub?.();
                }}
                aria-label={onBackToHub ? 'Back to Profile & Lists' : 'Back to My Lists'}
                className="w-9 h-9 rounded-full bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text)] flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.96]"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h2 className="font-display text-[17px] font-bold text-[var(--rx-text)] truncate leading-tight">
                  {selectedCustomList
                    ? `${selectedCustomList.emoji} ${selectedCustomList.name}`
                    : favoritesOnly
                    ? 'Favorites'
                    : newEpsOnly
                    ? 'New Episodes'
                    : listTabs.find((t) => t.value === activeTab)?.label ?? 'My List'}
                </h2>
                <span className="text-[11px] font-mono text-[var(--rx-text-muted)] tabular-nums">
                  {filtered.length} {filtered.length === 1 ? 'title' : 'titles'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setFranchiseView((v) => !v)}
                title="Group seasons, movies & sequels by franchise"
                aria-label="Toggle Collections view"
                aria-pressed={franchiseView}
                className={`w-9 h-9 rounded-full border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  franchiseView
                    ? 'bg-[var(--rx-accent)] border-transparent text-[var(--rx-accent-ink,#FFFFFF)]'
                    : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleShareCurrentShelf}
                disabled={filtered.length === 0}
                aria-label="Share current shelf"
                title="Share current shelf"
                className="w-9 h-9 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] inline-flex items-center justify-center disabled:opacity-45 shrink-0 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Single Compact Control Row: All | Anime | Manga | Cinema + Filter sheet + Sort */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="rx-momentum-x flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(['ALL', 'ANIME', 'MANGA', 'CINEMA'] as MediaFilter[]).map((key) => {
                const isSelected = mediaFilter === key;
                const label =
                  key === 'ALL'
                    ? 'All'
                    : key === 'ANIME'
                    ? 'Anime'
                    : key === 'MANGA'
                    ? 'Manga'
                    : 'Cinema';
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setMediaFilter(key)}
                    className={`min-h-[32px] px-3 rounded-full text-[12px] font-semibold shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)]'
                        : 'bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setFiltersSheetOpen(true)}
                aria-label="Open list filters"
                className={`relative w-9 h-9 rounded-full border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  selectedGenreFilter || releaseStatusFilter !== 'ALL' || audioFilter !== 'all'
                    ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)]'
                    : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {(selectedGenreFilter || releaseStatusFilter !== 'ALL' || audioFilter !== 'all') && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--rx-accent)] absolute top-1.5 right-1.5" />
                )}
              </button>
              <ObsidianSortSelect
                value={sortBy}
                options={[
                  {value: 'recent', label: 'Recent'},
                  {value: 'az', label: 'A–Z'},
                  {value: 'rating', label: 'Rating'},
                ]}
                ariaLabel="Sort my list"
                align="right"
                className="min-h-[34px]"
                onChange={(val) => setSortBy(val)}
              />
            </div>
          </div>

          {!selectedCustomList && availableTags.length > 0 && (
            <div className="w-full max-w-full min-w-0 box-border flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
              <button
                type="button"
                onClick={() => setSelectedTag('')}
                className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold shrink-0 transition-colors cursor-pointer ${
                  selectedTag === ''
                    ? 'bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)]'
                    : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
                }`}
              >
                All
              </button>
              {availableTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}
                  className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold shrink-0 transition-colors cursor-pointer ${
                    selectedTag === tag
                      ? 'bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)]'
                      : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* List Items (only rendered in detail view) */}
      {listViewMode === 'hub' ? null : !authReady && watchlistArray.length === 0 ? (
        <MiniSkeletonLoader label="Syncing your vault…" size={92} />
      ) : franchiseView ? (
        franchiseGroups.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-[var(--rx-text)]">
                No franchises match your current filter
              </h3>
              <p className="text-xs text-[var(--rx-text-muted)]">
                Add anime, manga, books, or cinema titles to group sequels and films here.
              </p>
            </div>
          </div>
        ) : (
          <>
          <div className="px-1 pb-2 text-[11px] text-zinc-400 font-mono tabular-nums">
            {franchiseGroups.length} Franchises · {totalGroupedEntries} Entries
          </div>
          <div className="w-full max-w-full min-w-0 box-border grid grid-cols-1 md:grid-cols-2 md:gap-x-6 gap-y-1">
            {visibleFranchiseGroups.map((group) => {
              const expanded = Boolean(expandedFranchises[group.key]);
              const primary = group.primaryEntry;
              const pct =
                group.totalKnownEpisodes && group.totalKnownEpisodes > 0
                  ? Math.min(100, Math.round((group.totalWatched / group.totalKnownEpisodes) * 100))
                  : Math.min(100, group.totalWatched * 4);
              const nextCandidate =
                group.items.find((it) => it.status === 'watching') ||
                group.items.find((it) => it.status === 'watch_later') ||
                primary;
              return (
                <div
                  key={group.key}
                  className="w-full max-w-full min-w-0 overflow-x-hidden box-border py-3.5 px-1 space-y-2.5 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-start gap-3 w-full max-w-full min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectAnimeId(primary.anilistId)}
                      className="relative w-14 h-[84px] sm:w-16 sm:h-24 aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0 border border-[var(--rx-border)]"
                    >
                      <MediaPosterImage
                        src={primary.coverImage}
                        alt={group.title}
                        mediaType={primary.mediaType}
                        format={primary.format}
                        className="w-full h-full object-cover"
                      />
                      {group.hasExpandedSeries && (
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/85 border border-white/20 text-[10px] font-mono font-bold text-amber-300">
                          {group.items.length}x
                        </span>
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectAnimeId(primary.anilistId)}
                          className="text-left min-w-0 flex-1"
                        >
                          <h3 className="font-display text-sm font-semibold text-[var(--rx-text)] line-clamp-2 leading-snug hover:text-[var(--rx-accent-text)]">
                            {group.title}
                          </h3>
                        </button>
                        {group.hasExpandedSeries && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedFranchises((prev) => ({
                                ...prev,
                                [group.key]: !prev[group.key],
                              }))
                            }
                            className="min-h-[28px] px-2 rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[11px] font-semibold text-[var(--rx-accent-text)] inline-flex items-center gap-1 shrink-0"
                          >
                            <span>{expanded ? 'Hide' : `${group.items.length} Entries`}</span>
                            {expanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--rx-text-muted)] font-mono tabular-nums">
                        <span>
                          {group.totalKnownEpisodes
                            ? `${group.totalWatched} / ${group.totalKnownEpisodes} Units`
                            : `${group.totalWatched} Units`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {group.completedCount}/{group.items.length} Completed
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

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onSelectAnimeId(nextCandidate.anilistId)}
                          className="text-[11px] font-semibold text-[var(--rx-accent-text)] hover:underline inline-flex items-center gap-1 truncate max-w-full"
                        >
                          <span>
                            Continue: {nextCandidate.title}
                          </span>
                          <ChevronRight className="w-3 h-3 shrink-0" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {group.hasExpandedSeries && expanded && (
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                      {group.items.map((sub) => {
                        const subIsOngoing = sub.mediaStatus === 'RELEASING';
                        const subUnit = isEntryBook(sub)
                          ? 'Pg'
                          : isEntryManga(sub)
                          ? 'Ch'
                          : sub.format === 'MOVIE'
                          ? 'Movie'
                          : 'Ep';
                        return (
                          <div
                            key={sub.anilistId}
                            className="flex items-center justify-between gap-2 rounded-xl bg-[var(--rx-bg)]/80 border border-white/8 px-2.5 py-2"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectAnimeId(sub.anilistId)}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left"
                            >
                              <div className="w-7 h-10 rounded-md overflow-hidden shrink-0">
                                <MediaPosterImage
                                  src={sub.coverImage}
                                  alt={sub.title}
                                  mediaType={sub.mediaType}
                                  format={sub.format}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-white truncate">
                                  {sub.title}
                                </div>
                                <div className="text-[10.5px] font-mono text-slate-400 tabular-nums">
                                  {sub.episodesWatched}
                                  {sub.totalEpisodes
                                    ? `/${sub.totalEpisodes}${subIsOngoing ? '+' : ''}`
                                    : ''}{' '}
                                  {subUnit} · {sub.status.replace('_', ' ')}
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              disabled={isProgressIncrementDisabled({
                                mediaStatus: sub.mediaStatus,
                                currentProgress: sub.episodesWatched,
                                totalUnits: sub.totalEpisodes,
                                format: sub.format,
                              })}
                              onClick={() => {
                                triggerHaptic(HAPTIC_INCREMENT_MS, preferences.hapticsEnabled !== false);
                                void incrementEpisode(sub, {isReleasing: subIsOngoing});
                              }}
                              className="min-h-[28px] px-2 rounded-lg bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[11px] font-semibold text-[var(--rx-accent-text)] shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {isProgressIncrementDisabled({
                                mediaStatus: sub.mediaStatus,
                                currentProgress: sub.episodesWatched,
                                totalUnits: sub.totalEpisodes,
                                format: sub.format,
                              })
                                ? 'Done'
                                : `+1 ${subUnit}`}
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
          {hasMoreItems && (
            <div ref={loadMoreSentinelRef} className="pt-3 pb-2 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 36)}
                className="min-h-[34px] px-4 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[11.5px] font-semibold text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] transition-colors"
              >
                Load more ({totalDisplayedCount - visibleLimit} left)
              </button>
            </div>
          )}
          </>
        )
      ) : filtered.length === 0 ? (
        <div className="py-12 px-4 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
            <BookmarkCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-[var(--rx-text)]">
              {effectiveAudioFilter !== 'all'
                ? `No verified ${
                    effectiveAudioFilter === 'eng_dub'
                      ? 'Eng Dub'
                      : effectiveAudioFilter === 'hindi_dub'
                      ? 'Hindi Dub'
                      : 'Sub'
                  } titles here`
                : selectedCustomList
                ? `Nothing in "${selectedCustomList.emoji} ${selectedCustomList.name}" yet`
                : `Nothing in ${listTabs.find((t) => t.value === activeTab)?.label}${
                    selectedTag ? ` tagged "${selectedTag}"` : ''
                  } yet`}
            </h3>
            <p className="text-xs text-[var(--rx-text-muted)]">
              {effectiveAudioFilter !== 'all'
                ? 'Switch the audio filter to All or add verified links on a title to see it here.'
                : 'Open any anime, manga, or cinema title to track episodes, chapters, custom tags, and links.'}
            </p>
          </div>
          <button
            onClick={effectiveAudioFilter !== 'all' ? () => setAudioFilter('all') : onGoExplore}
            className="rx-pill-cta min-h-[44px] px-5 rounded-xl text-sm font-medium text-white inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>{effectiveAudioFilter !== 'all' ? 'Show All Audio' : 'Browse Directory'}</span>
          </button>
        </div>
      ) : (
        <>
          <div className="w-full max-w-full min-w-0 box-border grid grid-cols-1 md:grid-cols-2 gap-1 md:gap-x-5">
            {visibleFiltered.map((entry) => (
              <WatchlistEntryCard
                key={entry.anilistId}
                entry={entry}
                isFlashed={swipeFlashId === entry.anilistId}
                isEditingProgress={editingProgressId === entry.anilistId}
                progressInput={editingProgressId === entry.anilistId ? progressInput : ''}
                selectedCustomList={selectedCustomList}
                directLinks={directLinks}
                airedCap={getKnownAiredCap(entry)}
                onSelectAnime={onSelectAnimeId}
                onStartEditProgress={handleStartEditProgress}
                onProgressInputChange={setProgressInput}
                onSaveInlineProgress={handleSaveInlineProgressCard}
                onSelectTag={setSelectedTag}
                onToggleCustomList={handleToggleCustomListCard}
                onIncrement={handleIncrementCard}
                onStartWatching={handleStartWatchingCard}
                onOpenMenu={handleOpenCardMenu}
                onSwipeFlash={handleSwipeFlashCard}
                hapticsEnabled={preferences.hapticsEnabled !== false}
              />
            ))}
          </div>
          {hasMoreItems && (
            <div ref={loadMoreSentinelRef} className="pt-3 pb-2 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 36)}
                className="min-h-[34px] px-4 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[11.5px] font-semibold text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] transition-colors"
              >
                Load more ({totalDisplayedCount - visibleLimit} left)
              </button>
            </div>
          )}
        </>
      )}

      {/* Opaque Bottom Sheet Filters for Opened List */}
      <ObsidianBottomSheet
        open={filtersSheetOpen}
        title="Filter List"
        ariaLabel="Filter list options"
        onClose={() => setFiltersSheetOpen(false)}
      >
        <div className="space-y-5">
          {showAudioFilterStrip && (
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--rx-text-muted)]">
                Audio / Language
              </span>
              <AudioFilterPills
                value={audioFilter}
                onChange={(mode) => setAudioFilter(mode)}
                compact
                ariaLabel="Filter list by verified audio language"
              />
            </div>
          )}

          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--rx-text-muted)]">
              Release Status
            </span>
            <div className="flex flex-wrap gap-2">
              {[
                {value: 'ALL', label: 'All'},
                {value: 'RELEASING', label: 'Ongoing'},
                {value: 'FINISHED', label: 'Finished'},
                {value: 'NOT_YET_RELEASED', label: 'Upcoming'},
                {value: 'HIATUS', label: 'Hiatus'},
              ].map((st) => (
                <button
                  key={st.value}
                  type="button"
                  onClick={() => setReleaseStatusFilter(st.value)}
                  className={`min-h-[34px] px-3 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                    releaseStatusFilter === st.value
                      ? 'bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)]'
                      : 'bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text-muted)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {availableGenresInList.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--rx-text-muted)]">
                Genres in this List
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedGenreFilter('')}
                  className={`min-h-[32px] px-3 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                    selectedGenreFilter === ''
                      ? 'bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)]'
                      : 'bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text-muted)]'
                  }`}
                >
                  All Genres
                </button>
                {availableGenresInList.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSelectedGenreFilter(selectedGenreFilter === g ? '' : g)}
                    className={`min-h-[32px] px-3 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                      selectedGenreFilter === g
                        ? 'bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)]'
                        : 'bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text-muted)]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setAudioFilter('all');
                setReleaseStatusFilter('ALL');
                setSelectedGenreFilter('');
              }}
              className="flex-1 min-h-[42px] rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[13px] font-semibold text-[var(--rx-text)] cursor-pointer"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setFiltersSheetOpen(false)}
              className="flex-1 min-h-[42px] rounded-full bg-[var(--rx-accent)] text-[13px] font-semibold text-[var(--rx-accent-ink,#FFFFFF)] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </ObsidianBottomSheet>

      {/* Card Action Menu Sheet (Portal z-[100]) */}
      {menuEntry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-ryu-hide="true"
            onClick={() => setMenuEntry(null)}
            className="fixed inset-0 z-[100] bg-black/65 flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Manage ${menuEntry.title}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-t-[20px] sm:rounded-2xl bg-[var(--bg-base)] border border-[var(--rx-border)] px-5 pt-2.5 pb-[max(env(safe-area-inset-bottom),1.5rem)] space-y-4 shadow-2xl"
            >
              <div className="mx-auto h-1 w-9 rounded-full bg-[var(--rx-border)] sm:hidden" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-white truncate">
                    {menuEntry.title}
                  </h3>
                  <p className="text-xs text-zinc-400">Quick actions, rating, tags &amp; shelf</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuEntry(null)}
                  aria-label="Close menu"
                  className="min-h-[34px] min-w-[34px] rounded-full text-zinc-400 hover:text-white flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Consolidated Quick Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetId = menuEntry.anilistId;
                    setMenuEntry(null);
                    onSelectAnimeId(targetId, {scrollTo: 'launcher'});
                  }}
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-xs font-semibold text-[var(--rx-accent-text)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  {isEntryManga(menuEntry) || isEntryBook(menuEntry) ? (
                    <>
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Open Reader</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Watch / Details</span>
                    </>
                  )}
                </button>

                {isEntryManga(menuEntry) && (
                  <button
                    type="button"
                    disabled={downloadingMangaId === menuEntry.anilistId}
                    onClick={() => void handleQuickOfflineDownload(menuEntry)}
                    className="min-h-[38px] px-3 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                  >
                    {downloadingMangaId === menuEntry.anilistId ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : offlineDownloadedMap[menuEntry.anilistId] ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                    )}
                    <span>
                      {offlineDownloadedMap[menuEntry.anilistId]
                        ? offlineDownloadedMap[menuEntry.anilistId]
                        : 'Offline Ch'}
                    </span>
                  </button>
                )}

                {menuEntry.format !== 'MOVIE' &&
                  menuEntry.episodesWatched > 0 &&
                  menuEntry.mediaStatus !== 'NOT_YET_RELEASED' && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = menuEntry;
                      void handleDecrementEntry(target);
                      setMenuEntry((prev) =>
                        prev && prev.anilistId === target.anilistId
                          ? {...prev, episodesWatched: Math.max(0, prev.episodesWatched - 1)}
                          : prev
                      );
                    }}
                    className="min-h-[38px] px-3 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Minus className="w-3.5 h-3.5" />
                    <span>-1 Progress</span>
                  </button>
                )}
              </div>

              {/* Rating Selector (1-10) */}
              <div className="space-y-2 pt-2 border-t border-[var(--rx-border)]">
                <div className="text-xs font-semibold text-[var(--rx-text-muted)]">Your Rating</div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                    const isRated = menuEntry.rating === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          const nextRating = isRated ? null : val;
                          void upsertWatchlist(entryToMedia(menuEntry), {rating: nextRating});
                          setMenuEntry((prev) =>
                            prev && prev.anilistId === menuEntry.anilistId
                              ? {...prev, rating: nextRating}
                              : prev
                          );
                        }}
                        className={`h-8 rounded-lg text-xs font-mono border transition-colors ${
                          isRated
                            ? 'bg-amber-500 text-black border-amber-400 font-bold'
                            : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)] hover:border-amber-400/40'
                        }`}
                      >
                        ★ {val}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Personal Tags Manager */}
              <div className="space-y-2 pt-2 border-t border-[var(--rx-border)]">
                <div className="text-xs font-semibold text-[var(--rx-text-muted)]">Personal Tags</div>
                {filterVisibleCustomTags(menuEntry.customTags).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {filterVisibleCustomTags(menuEntry.customTags).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[11px] text-[var(--rx-text)]"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => void handleRemoveTagFromEntry(menuEntry, tag)}
                          aria-label={`Remove tag ${tag}`}
                          className="text-[var(--rx-text-muted)] hover:text-rose-400"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAddTagToEntry(menuEntry, tagInput);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    placeholder="Add tag (e.g. Peak Fiction)"
                    maxLength={32}
                    className="flex-1 min-w-0 min-h-[34px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] px-3 text-xs text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                  <button
                    type="submit"
                    className="rx-pill-cta min-h-[34px] px-3 rounded-xl text-white text-xs font-semibold"
                  >
                    Add
                  </button>
                </form>
                <div className="flex flex-wrap gap-1">
                  {QUICK_TAG_SUGGESTIONS.filter(
                    (s) => !(menuEntry.customTags ?? []).includes(s)
                  ).map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => void handleAddTagToEntry(menuEntry, sug)}
                      className="px-2 py-0.5 rounded-md bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[10px] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                    >
                      + {sug}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--rx-border)]">
                <div className="text-xs font-semibold text-[var(--rx-text-muted)]">Change Shelf</div>
                <div className="grid grid-cols-2 gap-2">
                  {listTabs.map((tab) => {
                    const active = menuEntry.status === tab.value;
                    const menuUnreleased = menuEntry.mediaStatus === 'NOT_YET_RELEASED';
                    const lockedUnreleased =
                      menuUnreleased &&
                      (tab.value === 'watching' || tab.value === 'completed' || tab.value === 'dropped');
                    const lockedReleasing =
                      tab.value === 'completed' && menuEntry.mediaStatus === 'RELEASING';
                    const lockedTab = lockedUnreleased || lockedReleasing;
                    return (
                      <button
                        key={tab.value}
                        type="button"
                        disabled={lockedTab}
                        title={
                          lockedUnreleased
                            ? 'Upcoming title — stays in Later until it premieres'
                            : lockedReleasing
                            ? 'Ongoing titles cannot be marked Completed until finished'
                            : undefined
                        }
                        onClick={() => {
                          if (lockedTab) return;
                          const fillCount =
                            tab.value === 'completed'
                              ? resolveProgressOnManualStatusChange({
                                  nextStatus: tab.value,
                                  mediaStatus: menuEntry.mediaStatus,
                                  currentProgress: menuEntry.episodesWatched,
                                  totalUnits: menuEntry.totalEpisodes,
                                  format: menuEntry.format,
                                })
                              : undefined;
                          void upsertWatchlist(entryToMedia(menuEntry), {
                            status: tab.value,
                            ...(fillCount && fillCount > 0 ? {episodesWatched: fillCount} : {}),
                          });
                          setMenuEntry(null);
                        }}
                        className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                          active
                            ? 'rx-pill-cta border-transparent text-white'
                            : lockedTab
                            ? 'bg-[var(--rx-bg)]/40 border-[var(--rx-border)] text-[var(--rx-text-muted)] opacity-50 cursor-not-allowed'
                            : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
                {menuEntry.mediaStatus === 'NOT_YET_RELEASED' && (
                  <p className="text-[11px] text-amber-300/90">
                    Upcoming title — stays in Later until it premieres.
                  </p>
                )}
                {menuEntry.mediaStatus === 'RELEASING' && (
                  <p className="text-[11px] text-amber-300/90">
                    Ongoing title — Completed stays locked until it finishes airing/publishing.
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-[var(--rx-border)]">
                {menuEntry.status === 'completed' && (() => {
                  const isMovieMenu =
                    menuEntry.format === 'MOVIE' ||
                    (isEntryCinema(menuEntry) && (menuEntry.totalEpisodes ?? 0) <= 1);
                  const isReading = isEntryManga(menuEntry) || isEntryBook(menuEntry);
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        const nextRewatch = Math.min(999, (menuEntry.rewatchCount ?? 0) + 1);
                        if (isMovieMenu) {
                          void upsertWatchlist(entryToMedia(menuEntry), {
                            rewatchCount: nextRewatch,
                          });
                          showToast(
                            `Marked ${menuEntry.title} rewatched (×${nextRewatch})`,
                            'info'
                          );
                        } else {
                          void upsertWatchlist(entryToMedia(menuEntry), {
                            rewatchCount: nextRewatch,
                            episodesWatched: 0,
                            watchedEpisodeNumbers: [],
                            status: 'watching',
                          });
                          showToast(
                            `Started ${isReading ? 'Reread' : 'Rewatch'} #${nextRewatch} of ${menuEntry.title}`,
                            'info'
                          );
                        }
                        setMenuEntry(null);
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-xs font-semibold text-amber-200 flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4 text-amber-300" />
                      <span>
                        {isMovieMenu
                          ? 'Mark Rewatched (+1)'
                          : isReading
                          ? 'Start Reread'
                          : 'Start Rewatch'}
                      </span>
                    </button>
                  );
                })()}

                <button
                  type="button"
                  disabled={menuEntry.mediaStatus === 'NOT_YET_RELEASED'}
                  onClick={() => {
                    if (menuEntry.mediaStatus === 'NOT_YET_RELEASED') return;
                    void upsertWatchlist(entryToMedia(menuEntry), {
                      episodesWatched: 0,
                      watchedEpisodeNumbers: [],
                      status: menuEntry.status === 'completed' ? 'watching' : menuEntry.status,
                    });
                    setMenuEntry(null);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <span>Reset Progress to 0</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleRemoveWithUndo(menuEntry)}
                  className="min-h-[42px] px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-semibold text-rose-400 flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Remove from My Lists</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Create Custom List Modal (Portal z-[100]) */}
      {showCreateList &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setShowCreateList(false)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Create custom list"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleCreateCustomList(e)}
              className="w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FolderHeart className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <h3 className="font-display text-base font-bold text-[var(--rx-text)]">
                    Create Custom List
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateList(false)}
                  className="min-h-[34px] min-w-[34px] rounded-xl bg-[var(--rx-bg)] flex items-center justify-center text-[var(--rx-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <input
                  type="text"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="List name (e.g. Late Night Hype)"
                  maxLength={40}
                  required
                  autoFocus
                  className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] px-3 text-sm text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
                />

                <div className="flex items-center gap-2">
                  {(['private', 'friends'] as const).map((vis) => (
                    <button
                      key={vis}
                      type="button"
                      onClick={() => setNewListVisibility(vis)}
                      className={`flex-1 min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                        newListVisibility === vis
                          ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)] text-[var(--rx-accent-text)]'
                          : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text-muted)]'
                      }`}
                    >
                      {vis === 'private' ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                      <span className="capitalize">{vis}</span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {CUSTOM_LIST_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setNewListEmoji(em)}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center text-base border transition-colors ${
                        newListEmoji === em
                          ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]'
                          : 'bg-[var(--rx-bg)] border-[var(--rx-border)]'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {CUSTOM_LIST_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Color ${c}`}
                      onClick={() => setNewListColor(c)}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${
                        newListColor === c ? 'border-white scale-110' : 'border-white/25'
                      }`}
                      style={{backgroundColor: c}}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--rx-border)]">
                <button
                  type="button"
                  onClick={() => setShowCreateList(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingList || !newListName.trim()}
                  className="rx-pill-cta min-h-[40px] px-5 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
                >
                  {creatingList ? 'Creating...' : 'Create List'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Shareable List URL Modal (Portal z-[100]) */}
      {shareUrlModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setShareUrlModal(null)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Share List Link"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <h3 className="font-display text-base font-bold text-[var(--rx-text)]">
                    Shareable List Link
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShareUrlModal(null)}
                  className="min-h-[34px] min-w-[34px] rounded-xl bg-[var(--rx-bg)] flex items-center justify-center text-[var(--rx-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-[var(--rx-text-muted)]">
                Anyone with this Ryuxy link can preview up to 25 titles from this shelf and add them directly to their watchlist.
              </p>

              <div className="rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] p-2.5 text-[11px] font-mono text-[var(--rx-text)] break-all max-h-24 overflow-y-auto">
                {shareUrlModal}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyShareUrl()}
                  className={`rx-pill-cta min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 ${
                    copiedShare ? 'rx-liquid-copy-sheen' : ''
                  }`}
                >
                  {copiedShare ? (
                    <span className="rx-icon-pop inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied!</span>
                    </span>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Share Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 4s Undo Remove Snackbar */}
      {undoRemovedEntry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-accent)]/50 shadow-2xl text-xs text-[var(--rx-text)] whitespace-nowrap">
            <span>Removed “{undoRemovedEntry.title}”</span>
            <button
              type="button"
              onClick={() => {
                const entryToRestore = undoRemovedEntry;
                setUndoRemovedEntry(null);
                if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                void restoreWatchlistEntry(entryToRestore);
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--rx-accent)] text-white font-bold inline-flex items-center gap-1"
            >
              <Undo2 className="w-3 h-3" />
              <span>Undo</span>
            </button>
          </div>,
          document.body
        )}
      <ScrollTopPill
        visible={showScrollTop}
        onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}
      />
    </div>
  );
};
