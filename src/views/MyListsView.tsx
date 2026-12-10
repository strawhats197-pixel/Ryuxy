import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowUp,
  BookmarkCheck,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Flame,
  FolderHeart,
  Globe,
  Layers,
  Loader2,
  Lock,
  Minus,
  MoreVertical,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {MediaPosterImage, PosterGridSkeleton} from '../components/MediaPosterImage';
import {RecentSearchesDropdown} from '../components/RecentSearchesDropdown';
import {computeAvailableEpisodeCap, useVault} from '../context/VaultContext';
import {useResolvedImdbRating} from '../hooks/useResolvedImdbRating';
import {getOriginLabel, isMangaMedia} from '../services/anilist';
import {fetchMangaChapters, fetchMangaPages} from '../services/mangaReader';
import {getOfflineChaptersForManga, saveOfflineChapter} from '../services/offlineManga';
import {
  buildWatchlistFranchiseGroups,
  findWatchlistDuplicateGroups,
} from '../services/part3Logic';
import {addRecentSearch} from '../services/searchHistory';
import {isBookMedia} from '../services/mediaUtils';
import {isCinemaMedia} from '../services/tmdb';
import {AnimeMedia, WatchStatus, WatchlistEntry} from '../types/anime';

interface MyListsViewProps {
  onSelectAnimeId: (id: number, options?: {scrollTo?: 'launcher'}) => void;
  onGoExplore: () => void;
}

type MediaFilter = 'ALL' | 'ANIME' | 'MANGA' | 'BOOK' | 'CINEMA';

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

const WatchlistImdbScoreBadge: React.FC<{entry: WatchlistEntry}> = ({entry}) => {
  const isManga = isEntryManga(entry);
  const unreleased = entry.mediaStatus === 'NOT_YET_RELEASED';
  const media = useMemo(() => entryToMedia(entry), [entry]);
  const resolved = useResolvedImdbRating(media, !isManga && !unreleased);

  const fallbackStored =
    typeof entry.imdbRating === 'number' && entry.imdbRating > 0 ? entry.imdbRating : null;
  const rating = resolved?.rating ?? fallbackStored;
  if (rating === null) return null;

  const source = resolved?.source ?? (fallbackStored !== null ? 'imdb' : null);
  const label = source === 'imdb' ? ' IMDb' : source === 'tmdb' ? ' TMDB' : '';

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

export const MyListsView: React.FC<MyListsViewProps> = ({onSelectAnimeId, onGoExplore}) => {
  const {
    user,
    authReady,
    currentUserProfile,
    watchlistArray,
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
  } = useVault();

  const [activeTab, setActiveTab] = useState<WatchStatus>('watching');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'az' | 'rating'>('recent');
  const [franchiseView, setFranchiseView] = useState(false);
  const [expandedFranchises, setExpandedFranchises] = useState<Record<string, boolean>>({});
  const [mergingDuplicates, setMergingDuplicates] = useState(false);
  const [swipeFlashId, setSwipeFlashId] = useState<number | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const swipeTouchRef = useRef<{id: number; x: number; y: number} | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [selectedCustomListId, setSelectedCustomListId] = useState<string>('');
  const [editingTagEntryId, setEditingTagEntryId] = useState<number | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [editingProgressId, setEditingProgressId] = useState<number | null>(null);
  const [progressInput, setProgressInput] = useState('');
  const [editingRatingId, setEditingRatingId] = useState<number | null>(null);
  const [menuEntry, setMenuEntry] = useState<WatchlistEntry | null>(null);
  const [undoRemovedEntry, setUndoRemovedEntry] = useState<WatchlistEntry | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
    const onScroll = () => setShowScrollTop(window.scrollY > 360);
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const selectedCustomList = useMemo(
    () => customLists.find((l) => l.id === selectedCustomListId) ?? null,
    [customLists, selectedCustomListId]
  );

  const duplicateGroups = useMemo(
    () => findWatchlistDuplicateGroups(watchlistArray),
    [watchlistArray]
  );

  const allFranchiseCount = useMemo(
    () => buildWatchlistFranchiseGroups(watchlistArray).length,
    [watchlistArray]
  );

  const watchLaterAnimeCount = useMemo(
    () =>
      watchlistArray.filter(
        (e) => e.status === 'watch_later' && !isEntryManga(e) && !isEntryCinema(e)
      ).length,
    [watchlistArray]
  );

  const readLaterMangaCount = useMemo(
    () =>
      watchlistArray.filter((e) => e.status === 'watch_later' && isEntryManga(e)).length,
    [watchlistArray]
  );

  const mediaTypeCounts = useMemo<Record<MediaFilter, number>>(() => {
    let anime = 0;
    let manga = 0;
    let book = 0;
    let cinema = 0;
    for (const item of watchlistArray) {
      if (isEntryBook(item)) book += 1;
      else if (isEntryManga(item)) manga += 1;
      else if (isEntryCinema(item)) cinema += 1;
      else anime += 1;
    }
    return {
      ALL: watchlistArray.length,
      ANIME: anime,
      MANGA: manga,
      BOOK: book,
      CINEMA: cinema,
    };
  }, [watchlistArray]);

  const scopedList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return watchlistArray.filter((item) => {
      if (q && !item.title.toLowerCase().includes(q)) return false;
      if (mediaFilter === 'ALL') return true;
      if (mediaFilter === 'BOOK') return isEntryBook(item);
      if (mediaFilter === 'MANGA') return isEntryManga(item);
      if (mediaFilter === 'CINEMA') return isEntryCinema(item);
      return !isEntryBook(item) && !isEntryManga(item) && !isEntryCinema(item);
    });
  }, [watchlistArray, mediaFilter, searchQuery]);

  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const item of scopedList) {
      for (const t of item.customTags ?? []) {
        if (t.trim()) tagSet.add(t.trim());
      }
    }
    return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
  }, [scopedList]);

  const counts = useMemo(() => {
    const map: Record<WatchStatus, number> = {
      watching: 0,
      watch_later: 0,
      completed: 0,
      dropped: 0,
    };
    for (const item of scopedList) {
      if (selectedTag && !(item.customTags ?? []).includes(selectedTag)) continue;
      map[item.status] = (map[item.status] ?? 0) + 1;
    }
    return map;
  }, [scopedList, selectedTag]);

  const listTabs: {value: WatchStatus; label: string}[] = useMemo(
    () => [
      {
        value: 'watching',
        label:
          mediaFilter === 'MANGA' || mediaFilter === 'BOOK'
            ? 'Reading'
            : mediaFilter === 'ALL'
            ? 'Active'
            : 'Watching',
      },
      {
        value: 'watch_later',
        label: mediaFilter === 'MANGA' || mediaFilter === 'BOOK' ? 'Read Later' : 'Watch Later',
      },
      {value: 'completed', label: 'Completed'},
      {value: 'dropped', label: 'Dropped'},
    ],
    [mediaFilter]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list: WatchlistEntry[];
    if (selectedCustomList) {
      const idSet = new Set(selectedCustomList.anilistIds);
      list = watchlistArray.filter((item) => {
        if (!idSet.has(item.anilistId)) return false;
        if (q && !item.title.toLowerCase().includes(q)) return false;
        if (mediaFilter === 'BOOK' && !isEntryBook(item)) return false;
        if (mediaFilter === 'MANGA' && !isEntryManga(item)) return false;
        if (mediaFilter === 'CINEMA' && !isEntryCinema(item)) return false;
        if (mediaFilter === 'ANIME' && (isEntryBook(item) || isEntryManga(item) || isEntryCinema(item))) {
          return false;
        }
        return true;
      });
    } else {
      list = scopedList.filter((item) => {
        if (item.status !== activeTab) return false;
        if (selectedTag && !(item.customTags ?? []).includes(selectedTag)) return false;
        return true;
      });
    }
    if (sortBy === 'az') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === 'rating') {
      return [...list].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    }
    return list;
  }, [
    selectedCustomList,
    watchlistArray,
    scopedList,
    activeTab,
    selectedTag,
    mediaFilter,
    searchQuery,
    sortBy,
  ]);

  const franchiseGroups = useMemo(() => {
    const baseEntries = franchiseView ? scopedList : filtered;
    return buildWatchlistFranchiseGroups(baseEntries);
  }, [franchiseView, scopedList, filtered]);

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
      setTimeout(() => setCopiedShare(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleAddTagToEntry = async (entry: WatchlistEntry, rawTag: string) => {
    const cleaned = rawTag.trim().slice(0, 32);
    if (!cleaned) return;
    const existing = entry.customTags ?? [];
    if (!existing.includes(cleaned)) {
      await updateWatchlistTags(entryToMedia(entry), [...existing, cleaned]);
    }
    setTagInput('');
    setEditingTagEntryId(null);
  };

  const handleRemoveTagFromEntry = async (entry: WatchlistEntry, tagToRemove: string) => {
    const next = (entry.customTags ?? []).filter((t) => t !== tagToRemove);
    await updateWatchlistTags(entryToMedia(entry), next);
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
    if (entry.episodesWatched <= 0) return;
    const nextCount = Math.max(0, entry.episodesWatched - 1);
    const sortedWatched = [...(entry.watchedEpisodeNumbers ?? [])].sort((a, b) => a - b);
    const nextWatched = sortedWatched.slice(0, -1);
    await upsertWatchlist(entryToMedia(entry), {
      episodesWatched: nextCount,
      watchedEpisodeNumbers: nextWatched,
      status:
        entry.status === 'completed' && entry.totalEpisodes && nextCount < entry.totalEpisodes
          ? 'watching'
          : entry.status,
    });
  };

  const handleSaveInlineProgress = async (entry: WatchlistEntry) => {
    const num = parseInt(progressInput, 10);
    if (!Number.isFinite(num) || num < 0) {
      setEditingProgressId(null);
      return;
    }
    const isMovie = entry.format === 'MOVIE';
    const isOngoing = entry.mediaStatus === 'RELEASING';
    const cap =
      computeAvailableEpisodeCap({
        type: entry.mediaType,
        mediaType: entry.mediaType,
        format: entry.format,
        totalEpisodes: entry.totalEpisodes,
        mediaStatus: entry.mediaStatus,
      }) ?? (isMovie ? 1 : null);
    const clamped = isOngoing
      ? Math.min(20000, Math.max(0, num))
      : cap !== null && cap > 0
      ? Math.min(cap, num)
      : num;
    await upsertWatchlist(entryToMedia(entry), {
      episodesWatched: clamped,
      status:
        !isOngoing && cap && cap > 0 && clamped >= cap
          ? 'completed'
          : clamped > 0 && (entry.status === 'watch_later' || (isOngoing && entry.status === 'completed'))
          ? 'watching'
          : entry.status,
    });
    setEditingProgressId(null);
  };

  const handleQuickOfflineDownload = async (entry: WatchlistEntry) => {
    if (downloadingMangaId === entry.anilistId) return;
    setDownloadingMangaId(entry.anilistId);
    try {
      const existing = await getOfflineChaptersForManga(entry.anilistId);
      const cachedIds = new Set(existing.map((r) => r.chapterId));
      const res = await fetchMangaChapters(entry.title, null, {
        sourceMode: 'auto',
        countryOfOrigin: entry.countryOfOrigin ?? null,
        mediaFormat: entry.format ?? null,
      });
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
      if (pageRes.pages.length > 0) {
        await saveOfflineChapter({
          anilistId: entry.anilistId,
          mangaTitle: entry.title,
          coverImage: entry.coverImage ?? undefined,
          chapter: nextTarget,
          pages: pageRes.pages,
        });
        pageRes.cleanup?.();
        setOfflineDownloadedMap((prev) => ({
          ...prev,
          [entry.anilistId]: `Ch ${nextTarget.chapterNumber}`,
        }));
      } else {
        onSelectAnimeId(entry.anilistId);
      }
    } catch {
      onSelectAnimeId(entry.anilistId);
    } finally {
      setDownloadingMangaId(null);
    }
  };

  return (
    <div className="space-y-2.5 pb-28 lg:pb-8">
      {authReady && !user && (
        <div className="rx-glass-card rounded-2xl border-[var(--rx-accent)]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-[var(--rx-text)]">
              Sign in to back up your watchlist across devices
            </h2>
            <p className="text-xs text-[var(--rx-text-muted)]">
              Your anime, manga &amp; cinema progress, shelves, and custom lists sync automatically to Cloud Firestore and cache offline.
            </p>
          </div>
          <button
            onClick={() =>
              requestSignIn('Sign in to access and sync your personal lists.')
            }
            className="rx-pill-cta min-h-[44px] px-5 rounded-xl text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            Sign In
          </button>
        </div>
      )}

      {/* Row 1: Category Filter (All | Anime | Manga | Books | Cinema) + Icon-Only Share */}
      <div className="flex items-center justify-between flex-nowrap gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] overflow-x-auto no-scrollbar min-w-0">
          {(['ALL', 'ANIME', 'MANGA', 'BOOK', 'CINEMA'] as MediaFilter[]).map((key) => {
            const isSelected = mediaFilter === key;
            const label =
              key === 'ALL'
                ? 'All'
                : key === 'ANIME'
                ? 'Anime'
                : key === 'MANGA'
                ? 'Manga'
                : key === 'BOOK'
                ? 'Books'
                : 'Cinema';
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMediaFilter(key)}
                className={`px-3 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'rx-pill-cta text-white'
                    : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                }`}
              >
                <span>{label}</span>
                {isSelected && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-white/20 text-white tabular-nums">
                    {mediaTypeCounts[key]}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setFranchiseView((v) => !v)}
            title="Group seasons, movies & sequels by franchise"
            className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              franchiseView
                ? 'rx-pill-cta border-transparent text-white'
                : 'bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border-[var(--rx-border)] text-[var(--rx-text)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>Franchise View</span>
          </button>

          <button
            type="button"
            onClick={handleShareCurrentShelf}
            disabled={filtered.length === 0}
            aria-label="Share current shelf"
            title="Share current shelf"
            className="w-9 h-9 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text)] inline-flex items-center justify-center disabled:opacity-45 shrink-0"
          >
            <Share2 className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
          </button>
        </div>
      </div>

      {/* Deduplicated Summary Pill + Duplicate Cleanup CTA */}
      {watchlistArray.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[11px] font-medium text-[var(--rx-text-muted)] tabular-nums">
            <Layers className="w-3 h-3 text-[var(--rx-accent-bright)]" />
            <span>
              {watchlistArray.length} Titles · {allFranchiseCount} Franchises
            </span>
          </span>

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
              className="min-h-[30px] px-2.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-[11px] font-semibold text-amber-200 inline-flex items-center gap-1.5 disabled:opacity-60 transition"
            >
              {mergingDuplicates ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3 text-amber-300" />
              )}
              <span>Merge Duplicates ({duplicateGroups.length})</span>
            </button>
          )}
        </div>
      )}

      {/* Compact Row 2: Single Horizontal Scrollable Shelf + Custom Lists Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {listTabs.map((tab) => {
          const isActive = !selectedCustomList && activeTab === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setSelectedCustomListId('');
                setActiveTab(tab.value);
              }}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors ${
                isActive
                  ? 'rx-pill-cta text-white'
                  : 'bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-[11px] opacity-80">{counts[tab.value]}</span>
            </button>
          );
        })}

        {customLists.map((list) => {
          const isSelected = selectedCustomListId === list.id;
          return (
            <div
              key={list.id}
              className={`inline-flex items-center rounded-xl border shrink-0 overflow-hidden transition-colors ${
                isSelected
                  ? 'bg-[var(--rx-accent-soft)] text-[var(--rx-text)]'
                  : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border-[var(--rx-border)]'
              }`}
              style={{
                borderColor: isSelected ? list.accentColor : undefined,
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedCustomListId(isSelected ? '' : list.id)}
                className="min-h-[34px] pl-3 pr-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>{list.emoji}</span>
                <span>{list.name}</span>
                <span className="font-mono text-[11px] opacity-75">({list.anilistIds.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (selectedCustomListId === list.id) setSelectedCustomListId('');
                  void deleteCustomList(list.id);
                }}
                aria-label={`Delete custom list ${list.name}`}
                className="min-h-[34px] px-2 text-[var(--rx-text-muted)] hover:text-rose-400 border-l border-[var(--rx-border)]"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setShowCreateList(true)}
          className="min-h-[34px] px-3 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-dashed border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-accent-text)] inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New List</span>
        </button>
      </div>

      {/* Row 3: Search Input + Sort Dropdown Side-by-Side */}
      <div className="flex flex-row items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => {
              if (searchQuery.trim().length >= 2) {
                addRecentSearch(searchQuery);
              }
              setTimeout(() => setSearchFocused(false), 120);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim().length >= 2) {
                addRecentSearch(searchQuery);
                setSearchFocused(false);
              }
            }}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter inside your lists..."
            className="w-full min-h-[40px] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] pl-10 pr-9 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <RecentSearchesDropdown
            query={searchQuery}
            focused={searchFocused}
            onSelect={(term) => {
              setSearchQuery(term);
              addRecentSearch(term);
              setSearchFocused(false);
            }}
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'recent' | 'az' | 'rating')}
          aria-label="Sort my list"
          className="min-h-[40px] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] px-3 text-xs font-semibold text-[var(--rx-text)] focus:outline-none shrink-0"
        >
          <option value="recent" className="bg-[var(--rx-surface)]">Recent</option>
          <option value="az" className="bg-[var(--rx-surface)]">A–Z</option>
          <option value="rating" className="bg-[var(--rx-surface)]">Rating</option>
        </select>
      </div>

      {!selectedCustomList && availableTags.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--rx-text-muted)] shrink-0">
            <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
            <span>Tags:</span>
          </span>
          <button
            type="button"
            onClick={() => setSelectedTag('')}
            className={`min-h-[32px] px-2.5 rounded-xl text-xs font-medium shrink-0 transition-colors ${
              selectedTag === ''
                ? 'rx-pill-cta text-white'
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
              className={`min-h-[32px] px-2.5 rounded-xl text-xs font-medium shrink-0 transition-colors ${
                selectedTag === tag
                  ? 'bg-[var(--rx-secondary)] text-white'
                  : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* List Items */}
      {!authReady && watchlistArray.length === 0 ? (
        <PosterGridSkeleton
          count={6}
          density="detailed"
          gridClass="grid grid-cols-1 md:grid-cols-2 gap-3.5"
        />
      ) : franchiseView ? (
        franchiseGroups.length === 0 ? (
          <div className="rx-glass-card rounded-2xl p-10 text-center space-y-4">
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {franchiseGroups.map((group) => {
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
                  className="rx-glass-card rounded-2xl p-3 space-y-2.5 border border-[var(--rx-border)] hover:border-[var(--rx-accent)]/40 transition-colors"
                >
                  <div className="flex items-start gap-3">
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
                              onClick={() =>
                                void incrementEpisode(sub, {isReleasing: subIsOngoing})
                              }
                              className="min-h-[28px] px-2 rounded-lg bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[11px] font-semibold text-[var(--rx-accent-text)] shrink-0"
                            >
                              +1 {subUnit}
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
        )
      ) : filtered.length === 0 ? (
        <div className="rx-glass-card rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
            <BookmarkCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-[var(--rx-text)]">
              {selectedCustomList
                ? `Nothing in "${selectedCustomList.emoji} ${selectedCustomList.name}" yet`
                : `Nothing in ${listTabs.find((t) => t.value === activeTab)?.label}${
                    selectedTag ? ` tagged "${selectedTag}"` : ''
                  } yet`}
            </h3>
            <p className="text-xs text-[var(--rx-text-muted)]">
              Open any anime, manga, or cinema title to track episodes, chapters, custom tags, and links.
            </p>
          </div>
          <button
            onClick={onGoExplore}
            className="rx-pill-cta min-h-[44px] px-5 rounded-xl text-sm font-medium text-white inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>Browse Directory</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((entry) => {
            const isBook = isEntryBook(entry);
            const isManga = isEntryManga(entry);
            const isCinema = isEntryCinema(entry);
            const isMovie = entry.format === 'MOVIE';
            const isOngoing = entry.mediaStatus === 'RELEASING';
            const availableCap =
              computeAvailableEpisodeCap({
                type: entry.mediaType,
                mediaType: entry.mediaType,
                format: entry.format,
                totalEpisodes: entry.totalEpisodes,
                mediaStatus: entry.mediaStatus,
              }) ?? (isMovie ? 1 : null);
            const total = availableCap ?? entry.totalEpisodes ?? (isMovie ? 1 : null);
            const watchedCount = isOngoing
              ? Math.max(0, entry.episodesWatched || 0)
              : total !== null && total > 0
              ? Math.min(Math.max(0, entry.episodesWatched || 0), total)
              : Math.max(0, entry.episodesWatched || 0);
            const pct = total
              ? Math.min(100, Math.round((watchedCount / total) * 100))
              : Math.min(100, watchedCount * 6);
            const isDone = isOngoing
              ? false
              : total
              ? watchedCount >= total
              : false;
            const remaining = total && total > 0 ? Math.max(0, total - watchedCount) : 0;
            const unit = isBook ? 'Pg' : isManga ? 'Ch' : isMovie ? 'Movie' : 'Eps';
            const tags = entry.customTags ?? [];
            const isEditingTag = editingTagEntryId === entry.anilistId;

            const statusMeta =
              entry.mediaStatus === 'RELEASING'
                ? {
                    label: 'Ongoing',
                    classes: 'bg-sky-500/12 border-sky-500/25 text-sky-400',
                  }
                : entry.mediaStatus === 'FINISHED'
                ? {
                    label: 'Finished',
                    classes: 'bg-emerald-500/12 border-emerald-500/25 text-emerald-400',
                  }
                : entry.mediaStatus === 'HIATUS'
                ? {
                    label: 'Hiatus',
                    classes: 'bg-amber-500/12 border-amber-500/25 text-amber-400',
                  }
                : entry.mediaStatus === 'CANCELLED'
                ? {
                    label: 'Cancelled',
                    classes: 'bg-rose-500/12 border-rose-500/25 text-rose-400',
                  }
                : entry.mediaStatus === 'NOT_YET_RELEASED'
                ? {
                    label: 'Upcoming',
                    classes: 'bg-violet-500/12 border-violet-500/25 text-violet-400',
                  }
                : !total && !isMovie
                ? {
                    label: 'Ongoing',
                    classes: 'bg-sky-500/12 border-sky-500/25 text-sky-400',
                  }
                : null;

            const primaryGenre = entry.genres?.[0]?.trim() || null;
            const progressLabel = isMovie
              ? watchedCount >= 1 || entry.status === 'completed'
                ? 'Watched'
                : 'Unwatched'
              : total && total > 0
              ? remaining > 0
                ? `${pct}% · ${remaining} left`
                : `${pct}%`
              : watchedCount > 0
              ? `${watchedCount} ${unit}`
              : '0%';

            return (
              <div
                key={entry.anilistId}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  if (t) swipeTouchRef.current = {id: entry.anilistId, x: t.clientX, y: t.clientY};
                }}
                onTouchEnd={(e) => {
                  const start = swipeTouchRef.current;
                  swipeTouchRef.current = null;
                  const t = e.changedTouches[0];
                  if (!start || !t || start.id !== entry.anilistId) return;
                  const dx = t.clientX - start.x;
                  const dy = t.clientY - start.y;
                  if (Math.abs(dy) > 48 || Math.abs(dx) < 64) return;
                  if (dx > 0) {
                    setSwipeFlashId(entry.anilistId);
                    window.setTimeout(() => {
                      setSwipeFlashId((cur) => (cur === entry.anilistId ? null : cur));
                    }, 650);
                    void incrementEpisode(entry, {isReleasing: isOngoing});
                  } else {
                    setMenuEntry(entry);
                  }
                }}
                className={`rx-glass-card rounded-2xl p-2.5 sm:p-3 transition-all hover:border-[var(--rx-accent)]/40 ${
                  swipeFlashId === entry.anilistId
                    ? 'ring-2 ring-emerald-400/75 bg-emerald-500/10'
                    : ''
                }`}
              >
                <div className="flex items-start gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectAnimeId(entry.anilistId)}
                    className="w-14 h-[84px] sm:w-16 sm:h-24 aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0 border border-[var(--rx-border)]"
                  >
                    <MediaPosterImage
                      src={entry.coverImage}
                      alt={entry.title}
                      mediaType={entry.mediaType}
                      format={entry.format}
                      className="w-full h-full object-cover"
                    />
                  </button>

                  <div className="flex-1 min-w-0 min-h-[84px] sm:min-h-24 flex flex-col justify-between gap-1">
                    {/* Row 1: Title + Top-Right Rating Pill */}
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectAnimeId(entry.anilistId)}
                        className="text-left min-w-0 flex-1"
                      >
                        <h3 className="font-display text-sm font-semibold text-[var(--rx-text)] line-clamp-2 leading-snug hover:text-[var(--rx-accent-text)] transition-colors">
                          {entry.title}
                        </h3>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingRatingId(
                            editingRatingId === entry.anilistId ? null : entry.anilistId
                          )
                        }
                        aria-label={
                          entry.rating
                            ? `Rated ${entry.rating} out of 10, edit rating`
                            : `Rate ${entry.title}`
                        }
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold border transition-colors whitespace-nowrap ${
                          entry.rating
                            ? 'bg-amber-500/15 border-amber-400/40 text-amber-400 hover:bg-amber-500/25'
                            : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-amber-400 hover:border-amber-400/40'
                        }`}
                      >
                        <Star className={`w-3 h-3 ${entry.rating ? 'fill-current' : ''}`} />
                        <span>{entry.rating ?? 'Rate'}</span>
                      </button>
                    </div>

                    {editingRatingId === entry.anilistId && (
                      <div className="flex flex-wrap items-center gap-1 py-0.5">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => {
                              void upsertWatchlist(entryToMedia(entry), {
                                rating: entry.rating === val ? null : val,
                              });
                              setEditingRatingId(null);
                            }}
                            className={`h-5 px-1.5 rounded text-[10px] font-mono border transition-colors ${
                              entry.rating === val
                                ? 'bg-amber-500 text-black border-amber-400 font-bold'
                                : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)] hover:border-amber-400/40'
                            }`}
                          >
                            {val}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setEditingRatingId(null)}
                          aria-label="Close rating selector"
                          className="h-5 px-1.5 rounded text-[10px] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                        >
                          ✕
                        </button>
                      </div>
                    )}

                    {/* Row 2: Progress Fraction & Status Chip + Genre / Badges */}
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-[var(--rx-text-muted)] tabular-nums">
                      <span className="whitespace-nowrap">
                        {isBook
                          ? entry.format === 'PDF'
                            ? 'PDF'
                            : entry.format === 'EPUB'
                            ? 'EPUB'
                            : 'Book'
                          : isManga
                          ? getOriginLabel(entry.countryOfOrigin, entry.format)
                          : isCinema
                          ? isMovie
                            ? 'Movie'
                            : 'Series'
                          : entry.format.replace('_', ' ')}
                      </span>
                      <span aria-hidden="true">·</span>

                      {editingProgressId === entry.anilistId ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveInlineProgress(entry);
                          }}
                          className="inline-flex items-center gap-1"
                        >
                          <input
                            type="number"
                            min={0}
                            max={isOngoing ? 20000 : availableCap ?? total ?? 5000}
                            value={progressInput}
                            onChange={(e) => setProgressInput(e.target.value)}
                            autoFocus
                            className="w-16 h-6 rounded-md bg-[var(--rx-bg)] border border-[var(--rx-accent)] px-1.5 text-xs font-mono text-[var(--rx-text)]"
                          />
                          <button
                            type="submit"
                            className="h-6 px-1.5 rounded-md bg-[var(--rx-accent)] text-white text-[10px] font-bold"
                          >
                            OK
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (isMovie) return;
                            setEditingProgressId(entry.anilistId);
                            setProgressInput(String(watchedCount));
                          }}
                          title={isMovie ? undefined : 'Tap to edit progress'}
                          className={`font-mono font-medium text-[var(--rx-text)] transition-colors whitespace-nowrap ${
                            isMovie ? '' : 'hover:text-[var(--rx-accent-text)]'
                          }`}
                        >
                          {isMovie
                            ? watchedCount >= 1 || entry.status === 'completed'
                              ? 'Completed · Movie'
                              : 'Unwatched · Movie'
                            : total
                            ? `${watchedCount} / ${total}${
                                entry.mediaStatus === 'RELEASING' ? '+' : ''
                              } ${unit}`
                            : `${watchedCount} ${unit}`}
                        </button>
                      )}

                      {statusMeta && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-semibold leading-none whitespace-nowrap ${statusMeta.classes}`}
                        >
                          {statusMeta.label}
                        </span>
                      )}

                      {primaryGenre && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[11px] text-[var(--rx-text-muted)] truncate max-w-[110px]">
                            {primaryGenre}
                          </span>
                        </>
                      )}

                      <WatchlistImdbScoreBadge entry={entry} />

                      {entry.mustWatch && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-[var(--rx-secondary)] whitespace-nowrap">
                            <Flame className="w-3 h-3" />
                            <span>Must</span>
                          </span>
                        </>
                      )}
                    </div>

                    {/* Row 3: Sleek Progress Bar OR Clean Ongoing Badge */}
                    {!isMovie && (!total || total <= 0) ? (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/30 text-[10px] font-semibold font-mono text-[var(--rx-accent-text)]">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          <span>
                            {isBook
                              ? `Page ${watchedCount}`
                              : isManga
                              ? `Ch ${watchedCount} · Ongoing`
                              : `Ep ${watchedCount} · Ongoing`}
                          </span>
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5">
                        <div className="h-1.5 flex-1 rounded-full bg-[var(--rx-bg)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-200"
                            style={{
                              width: `${pct}%`,
                              background:
                                'linear-gradient(90deg, var(--rx-accent) 0%, var(--rx-secondary) 100%)',
                            }}
                          />
                        </div>
                        <span className="text-[11px] font-mono text-[var(--rx-text-muted)] tabular-nums shrink-0 whitespace-nowrap">
                          {progressLabel}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Compact Bottom Action Bar: Tags left + Quick-Launch / Progress / Actions right */}
                <div className="pt-1.5 mt-1.5 border-t border-[var(--rx-border)] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                      {selectedCustomList && (
                        <button
                          type="button"
                          onClick={() =>
                            void toggleItemInCustomList(selectedCustomList.id, entry.anilistId)
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-400/30 text-[11px] text-rose-400 hover:bg-rose-500/25"
                        >
                          <X className="w-3 h-3" />
                          <span>Remove from {selectedCustomList.name}</span>
                        </button>
                      )}

                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[11px] text-[var(--rx-text)]"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedTag(tag)}
                            className="hover:text-[var(--rx-accent-text)]"
                          >
                            {tag}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveTagFromEntry(entry, tag)}
                            aria-label={`Remove tag ${tag}`}
                            className="text-[var(--rx-text-muted)] hover:text-rose-400"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}

                      {!isEditingTag && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTagEntryId(entry.anilistId);
                            setTagInput('');
                          }}
                          className="h-7 inline-flex items-center gap-1 px-2 rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[11px] font-medium text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tag</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectAnimeId(entry.anilistId, {scrollTo: 'launcher'})
                        }
                        title={
                          isManga || isBook
                            ? `Open reader for ${entry.title}`
                            : `Watch ${entry.title}`
                        }
                        aria-label={
                          isManga || isBook
                            ? `Open reader for ${entry.title}`
                            : `Watch ${entry.title}`
                        }
                        className="h-8 w-8 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-accent-bright)] hover:border-[var(--rx-accent)]/50 flex items-center justify-center transition-colors"
                      >
                        {isManga || isBook ? (
                          <BookOpen className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </button>

                      {isManga && (
                        <button
                          type="button"
                          disabled={downloadingMangaId === entry.anilistId}
                          onClick={() => void handleQuickOfflineDownload(entry)}
                          title={
                            offlineDownloadedMap[entry.anilistId]
                              ? `Saved ${offlineDownloadedMap[entry.anilistId]} offline`
                              : `Download next chapter of ${entry.title} offline`
                          }
                          aria-label={`Download next chapter for ${entry.title}`}
                          className={`h-8 w-8 rounded-xl border flex items-center justify-center transition-colors ${
                            offlineDownloadedMap[entry.anilistId]
                              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                              : 'bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                          }`}
                        >
                          {downloadingMangaId === entry.anilistId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : offlineDownloadedMap[entry.anilistId] ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}

                      {!isMovie && entry.episodesWatched > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleDecrementEntry(entry)}
                          aria-label={`Decrease progress for ${entry.title}`}
                          className="h-8 w-8 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text)] flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {!isDone ? (
                        <button
                          type="button"
                          onClick={() => void incrementEpisode(entry, {isReleasing: isOngoing})}
                          className="h-8 px-2.5 rounded-xl bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)] text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                        >
                          {isMovie ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Done</span>
                            </>
                          ) : (
                            <span>{isBook ? '+1 Pg' : isManga ? '+1 Ch' : '+1 Ep'}</span>
                          )}
                        </button>
                      ) : (
                        <div className="h-8 px-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-medium flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>Done</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setMenuEntry(entry)}
                        aria-label={`Actions for ${entry.title}`}
                        className="h-8 w-8 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] flex items-center justify-center"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isEditingTag && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleAddTagToEntry(entry, tagInput);
                      }}
                      className="flex flex-wrap items-center gap-1.5 w-full pt-1"
                    >
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        placeholder="Tag name (e.g. Peak Fiction)"
                        maxLength={32}
                        autoFocus
                        className="flex-1 min-w-[140px] min-h-[32px] rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] px-2.5 text-xs text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
                      />
                      <button
                        type="submit"
                        className="rx-pill-cta min-h-[32px] px-2.5 rounded-lg text-white text-[11px] font-semibold"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTagEntryId(null);
                          setTagInput('');
                        }}
                        className="min-h-[32px] px-2 rounded-lg bg-[var(--rx-bg)] text-[var(--rx-text-muted)] text-[11px]"
                      >
                        Cancel
                      </button>
                      <div className="flex flex-wrap gap-1 w-full">
                        {QUICK_TAG_SUGGESTIONS.filter((s) => !tags.includes(s)).map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => void handleAddTagToEntry(entry, sug)}
                            className="px-2 py-0.5 rounded-md bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[10px] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                          >
                            + {sug}
                          </button>
                        ))}
                      </div>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Card Action Menu Sheet (Portal z-[100]) */}
      {menuEntry &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setMenuEntry(null)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Manage ${menuEntry.title}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-[var(--rx-text)] truncate">
                    {menuEntry.title}
                  </h3>
                  <p className="text-xs text-[var(--rx-text-muted)]">Change shelf or manage entry</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuEntry(null)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-[var(--rx-bg)] flex items-center justify-center text-[var(--rx-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-[var(--rx-text-muted)]">Change Shelf</div>
                <div className="grid grid-cols-2 gap-2">
                  {listTabs.map((tab) => {
                    const active = menuEntry.status === tab.value;
                    const lockedReleasing =
                      tab.value === 'completed' && menuEntry.mediaStatus === 'RELEASING';
                    return (
                      <button
                        key={tab.value}
                        type="button"
                        disabled={lockedReleasing}
                        title={
                          lockedReleasing
                            ? 'Ongoing titles cannot be marked Completed until finished'
                            : undefined
                        }
                        onClick={() => {
                          if (lockedReleasing) return;
                          const fillCount =
                            tab.value === 'completed' &&
                            menuEntry.totalEpisodes &&
                            menuEntry.totalEpisodes > 0
                              ? menuEntry.totalEpisodes
                              : menuEntry.format === 'MOVIE' && tab.value === 'completed'
                              ? 1
                              : undefined;
                          void upsertWatchlist(entryToMedia(menuEntry), {
                            status: tab.value,
                            ...(fillCount !== undefined ? {episodesWatched: fillCount} : {}),
                          });
                          setMenuEntry(null);
                        }}
                        className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 ${
                          active
                            ? 'rx-pill-cta border-transparent text-white'
                            : lockedReleasing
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
                {menuEntry.mediaStatus === 'RELEASING' && (
                  <p className="text-[11px] text-amber-300/90">
                    Ongoing title — Completed stays locked until it finishes airing/publishing.
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-[var(--rx-border)]">
                <button
                  type="button"
                  onClick={() => {
                    void upsertWatchlist(entryToMedia(menuEntry), {
                      episodesWatched: 0,
                      watchedEpisodeNumbers: [],
                      status: menuEntry.status === 'completed' ? 'watching' : menuEntry.status,
                    });
                    setMenuEntry(null);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] flex items-center justify-center gap-2"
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
                  className="rx-pill-cta min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  {copiedShare ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedShare ? 'Copied!' : 'Copy Share Link'}</span>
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
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}
          aria-label="Scroll back to top"
          className="fixed bottom-20 lg:bottom-6 right-4 z-30 min-h-[36px] px-3.5 rounded-full bg-[#0d111a]/85 backdrop-blur-md border border-amber-400/35 text-xs font-semibold text-amber-200 shadow-lg hover:bg-[#141a26] inline-flex items-center gap-1.5 transition"
        >
          <ArrowUp className="w-3.5 h-3.5 text-amber-300" />
          <span>Top</span>
        </button>
      )}
    </div>
  );
};
