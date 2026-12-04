import React, {useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  BookmarkCheck,
  BookOpen,
  Check,
  Clapperboard,
  Copy,
  Dices,
  Download,
  Film,
  Flame,
  FolderHeart,
  Globe,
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
import {useVault} from '../context/VaultContext';
import {getOriginLabel, isMangaMedia} from '../services/anilist';
import {fetchMangaChapters, fetchMangaPages} from '../services/mangaReader';
import {getOfflineChaptersForManga, saveOfflineChapter} from '../services/offlineManga';
import {isCinemaMedia} from '../services/tmdb';
import {AnimeMedia, WatchStatus, WatchlistEntry} from '../types/anime';

interface MyListsViewProps {
  onSelectAnimeId: (id: number) => void;
  onGoExplore: () => void;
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

function isEntryManga(entry: WatchlistEntry): boolean {
  return isMangaMedia({type: entry.mediaType, format: entry.format});
}

function isEntryCinema(entry: WatchlistEntry): boolean {
  return isCinemaMedia({id: entry.anilistId, type: entry.mediaType});
}

function entryToMedia(entry: WatchlistEntry): AnimeMedia {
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
    type: entry.mediaType || (isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME'),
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
    episodes: isManga ? null : entry.totalEpisodes ?? null,
    chapters: isManga ? entry.totalEpisodes ?? null : null,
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
    requestSignIn,
  } = useVault();

  const [activeTab, setActiveTab] = useState<WatchStatus>('watching');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'az' | 'rating'>('recent');
  const [searchQuery, setSearchQuery] = useState('');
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

  type DiceListFilter = 'ALL' | 'ANIME' | 'MANGA' | 'CINEMA' | 'SHORT';
  const [diceOpen, setDiceOpen] = useState(false);
  const [diceFilter, setDiceFilter] = useState<DiceListFilter>('ALL');
  const [dicePick, setDicePick] = useState<WatchlistEntry | null>(null);

  const rollMyListPick = (filter: DiceListFilter, previousId?: number) => {
    setDiceFilter(filter);
    const pool = watchlistArray.filter((entry) => {
      if (entry.status === 'dropped') return false;
      const manga = isEntryManga(entry);
      const cinema = isEntryCinema(entry);
      if (filter === 'MANGA') return manga;
      if (filter === 'CINEMA') return cinema;
      if (filter === 'ANIME') return !manga && !cinema;
      if (filter === 'SHORT') {
        return !manga && (entry.totalEpisodes ?? 0) > 0 && (entry.totalEpisodes ?? 0) <= 13;
      }
      return true;
    });
    if (pool.length === 0) {
      setDicePick(null);
      return;
    }
    const preferred = pool.filter((e) => e.status === 'watch_later' || e.status === 'watching');
    const source = preferred.length > 0 ? preferred : pool;
    const candidates =
      previousId && source.length > 1
        ? source.filter((e) => e.anilistId !== previousId)
        : source;
    setDicePick(candidates[Math.floor(Math.random() * candidates.length)] ?? null);
  };

  const selectedCustomList = useMemo(
    () => customLists.find((l) => l.id === selectedCustomListId) ?? null,
    [customLists, selectedCustomListId]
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

  const scopedList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return watchlistArray.filter((item) => {
      if (q && !item.title.toLowerCase().includes(q)) return false;
      if (mediaFilter === 'ALL') return true;
      if (mediaFilter === 'MANGA') return isEntryManga(item);
      if (mediaFilter === 'CINEMA') return isEntryCinema(item);
      return !isEntryManga(item) && !isEntryCinema(item);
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
        label: mediaFilter === 'MANGA' ? 'Reading' : mediaFilter === 'ALL' ? 'Active' : 'Watching',
      },
      {
        value: 'watch_later',
        label:
          mediaFilter === 'MANGA'
            ? 'Read Later'
            : mediaFilter === 'ALL'
            ? 'Watch / Read Later'
            : 'Watch Later',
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
        if (mediaFilter === 'MANGA' && !isEntryManga(item)) return false;
        if (mediaFilter === 'CINEMA' && !isEntryCinema(item)) return false;
        if (mediaFilter === 'ANIME' && (isEntryManga(item) || isEntryCinema(item))) return false;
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
    const nextWatched = (entry.watchedEpisodeNumbers ?? []).filter((n) => n <= nextCount);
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
    const clamped =
      entry.totalEpisodes && entry.totalEpisodes > 0 ? Math.min(entry.totalEpisodes, num) : num;
    await upsertWatchlist(entryToMedia(entry), {
      episodesWatched: clamped,
      status:
        entry.mediaStatus !== 'RELEASING' &&
        entry.totalEpisodes &&
        entry.totalEpisodes > 0 &&
        clamped >= entry.totalEpisodes
          ? 'completed'
          : clamped > 0 && (entry.status === 'watch_later' || (entry.mediaStatus === 'RELEASING' && entry.status === 'completed'))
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
    <div className="space-y-4 pb-28 lg:pb-8">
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

      {/* Compact Row 1: Category Filter (All | Anime | Manga | Cinema) + Tracked Count + Sort + Share */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)]">
          {(['ALL', 'ANIME', 'MANGA', 'CINEMA'] as MediaFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setMediaFilter(key)}
              className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                mediaFilter === key
                  ? 'rx-pill-cta text-white'
                  : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
              }`}
            >
              {key === 'ALL' ? 'All' : key === 'ANIME' ? 'Anime' : key === 'MANGA' ? 'Manga' : 'Cinema'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono text-[var(--rx-text-muted)] tabular-nums px-2 py-1 rounded-lg bg-[var(--rx-surface)] border border-[var(--rx-border)]">
            {scopedList.length} tracked
          </span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'recent' | 'az' | 'rating')}
            aria-label="Sort my list"
            className="min-h-[36px] rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] px-2.5 text-xs font-semibold text-[var(--rx-text)] focus:outline-none"
          >
            <option value="recent" className="bg-[var(--rx-surface)]">Recent</option>
            <option value="az" className="bg-[var(--rx-surface)]">A–Z</option>
            <option value="rating" className="bg-[var(--rx-surface)]">Rating</option>
          </select>
          <button
            type="button"
            onClick={() => {
              setDiceOpen(true);
              rollMyListPick(diceFilter);
            }}
            disabled={watchlistArray.filter((e) => e.status !== 'dropped').length === 0}
            aria-label="Random Pick from my lists"
            className="min-h-[36px] px-2.5 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center gap-1 disabled:opacity-45 shrink-0"
          >
            <Dices className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
            <span className="hidden sm:inline">Dice</span>
          </button>
          <button
            type="button"
            onClick={handleShareCurrentShelf}
            disabled={filtered.length === 0}
            aria-label="Share current shelf"
            className="min-h-[36px] px-2.5 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center gap-1 disabled:opacity-45 shrink-0"
          >
            <Share2 className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
            <span className="hidden sm:inline">Share</span>
          </button>
        </div>
      </div>

      {/* Compact Row 2: Single Horizontal Scrollable Shelf + Custom Lists Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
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
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors ${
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
                className="min-h-[36px] pl-3 pr-2 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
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
                className="min-h-[36px] px-2 text-[var(--rx-text-muted)] hover:text-rose-400 border-l border-[var(--rx-border)]"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setShowCreateList(true)}
          className="min-h-[36px] px-3 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-dashed border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-accent-text)] inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New List</span>
        </button>
      </div>

      {/* Inline Search + Optional Tags Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter inside your lists..."
            className="w-full min-h-[42px] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] pl-10 pr-9 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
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
        </div>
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
      {filtered.length === 0 ? (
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
            const isManga = isEntryManga(entry);
            const isCinema = isEntryCinema(entry);
            const isMovie = entry.format === 'MOVIE';
            const total = entry.totalEpisodes ?? (isMovie ? 1 : null);
            const pct = total
              ? Math.min(100, Math.round((entry.episodesWatched / total) * 100))
              : Math.min(100, entry.episodesWatched * 6);
            const isDone =
              entry.mediaStatus === 'RELEASING'
                ? false
                : total
                ? entry.episodesWatched >= total
                : false;
            const unit = isManga ? 'Ch' : isMovie ? 'Movie' : 'Eps';
            const tags = entry.customTags ?? [];
            const isEditingTag = editingTagEntryId === entry.anilistId;

            return (
              <div
                key={entry.anilistId}
                className="rx-glass-card rounded-2xl p-3.5 space-y-3 transition-colors hover:border-[var(--rx-accent)]/40"
              >
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => onSelectAnimeId(entry.anilistId)}
                    className="w-18 sm:w-20 aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0 border border-[var(--rx-border)]"
                  >
                    {entry.coverImage ? (
                      <img
                        src={entry.coverImage}
                        alt={entry.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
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
                  </button>

                  <div className="flex-1 min-w-0 space-y-2">
                    <button
                      onClick={() => onSelectAnimeId(entry.anilistId)}
                      className="text-left block w-full"
                    >
                      <h3 className="font-display text-sm sm:text-base font-semibold text-[var(--rx-text)] truncate hover:text-[var(--rx-accent-text)]">
                        {entry.title}
                      </h3>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--rx-text-muted)] tabular-nums">
                      <span>
                        {isManga
                          ? getOriginLabel(entry.countryOfOrigin, entry.format)
                          : isCinema
                          ? isMovie
                            ? 'Cinema Movie'
                            : 'Cinema Series'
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
                            max={total ?? 5000}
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
                            setEditingProgressId(entry.anilistId);
                            setProgressInput(String(entry.episodesWatched));
                          }}
                          title="Tap to edit progress"
                          className="font-mono text-[var(--rx-text)] hover:text-[var(--rx-accent-text)] underline decoration-dotted underline-offset-2"
                        >
                          {total
                            ? `${entry.episodesWatched} / ${total}${
                                entry.mediaStatus === 'RELEASING' ? '+' : ''
                              } ${unit}`
                            : `${entry.episodesWatched} ${unit} · Ongoing`}
                        </button>
                      )}

                      {typeof entry.imdbRating === 'number' && entry.imdbRating > 0 && (
                        <span className="text-amber-400 font-mono">
                          ★ {entry.imdbRating.toFixed(1)} IMDb
                        </span>
                      )}

                      {editingRatingId === entry.anilistId ? (
                        <div className="flex flex-wrap items-center gap-1">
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
                              className={`h-5 px-1.5 rounded text-[10px] font-mono border ${
                                entry.rating === val
                                  ? 'bg-amber-500 text-black border-amber-400 font-bold'
                                  : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                              }`}
                            >
                              {val}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setEditingRatingId(null)}
                            className="text-[10px] text-[var(--rx-text-muted)] ml-1"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditingRatingId(entry.anilistId)}
                          className={`inline-flex items-center gap-0.5 font-mono text-xs ${
                            entry.rating
                              ? 'text-amber-400'
                              : 'text-[var(--rx-text-muted)] hover:text-amber-400'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${entry.rating ? 'fill-current' : ''}`} />
                          <span>{entry.rating ?? 'Rate'}</span>
                        </button>
                      )}

                      {entry.mustWatch && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[var(--rx-secondary)]">
                            <Flame className="w-3 h-3" />
                            Must
                          </span>
                        </>
                      )}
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

                  <div className="flex items-center gap-1.5 shrink-0">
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
                        className={`min-h-[38px] min-w-[34px] px-2 rounded-xl border flex items-center justify-center transition-colors ${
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
                        className="min-h-[38px] min-w-[34px] px-2 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text)] flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {!isDone ? (
                      <button
                        type="button"
                        onClick={() => void incrementEpisode(entry)}
                        className="min-h-[38px] px-2.5 rounded-xl bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)] text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                      >
                        {isMovie ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Done</span>
                          </>
                        ) : (
                          <span>{isManga ? '+1 Ch' : '+1 Ep'}</span>
                        )}
                      </button>
                    ) : (
                      <div className="min-h-[38px] px-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-medium flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Done</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setMenuEntry(entry)}
                      aria-label={`Actions for ${entry.title}`}
                      className="min-h-[38px] min-w-[34px] rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] flex items-center justify-center"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Custom Personal Tags Row */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--rx-border)]">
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

                  {isEditingTag ? (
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
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTagEntryId(entry.anilistId);
                        setTagInput('');
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--rx-bg)] border border-[var(--rx-border)] text-[11px] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Tag</span>
                    </button>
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

      {/* Random Pick (Dice) Modal from My Lists (Portal z-[100]) */}
      {diceOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setDiceOpen(false)}
            className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Random Pick from My Lists"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[86dvh] overflow-y-auto rounded-3xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] flex items-center justify-center">
                    <Dices className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-[var(--rx-text)]">
                      Random Pick · My Lists
                    </h3>
                    <p className="text-[11px] text-[var(--rx-text-muted)]">
                      Spin from your tracked backlog &amp; active shelf
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDiceOpen(false)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-[var(--rx-bg)] flex items-center justify-center text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {(
                  [
                    {id: 'ALL', label: 'All'},
                    {id: 'ANIME', label: 'Anime'},
                    {id: 'MANGA', label: 'Manga'},
                    {id: 'CINEMA', label: 'Cinema'},
                    {id: 'SHORT', label: 'Short <= 13 Eps'},
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => rollMyListPick(chip.id)}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                      diceFilter === chip.id
                        ? 'rx-pill-cta border-transparent text-white'
                        : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {dicePick ? (
                <div className="rounded-2xl bg-[var(--rx-bg)] border border-[var(--rx-border)] p-3.5 flex gap-3.5">
                  <div className="w-24 aspect-[2/3] rounded-xl overflow-hidden bg-white/5 shrink-0 border border-white/10">
                    {dicePick.coverImage ? (
                      <img
                        src={dicePick.coverImage}
                        alt={dicePick.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Film className="w-5 h-5 text-[var(--rx-text-muted)]" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-[10px] font-bold uppercase">
                        {isEntryCinema(dicePick)
                          ? 'Cinema'
                          : isEntryManga(dicePick)
                          ? 'Manga'
                          : dicePick.format || 'Anime'}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--rx-text-muted)]">
                        {isEntryManga(dicePick) ? 'Ch' : 'Ep'} {dicePick.episodesWatched}
                        {dicePick.totalEpisodes ? ` / ${dicePick.totalEpisodes}` : ''}
                      </span>
                      {dicePick.rating ? (
                        <span className="text-[11px] font-semibold text-amber-300">
                          ★ {dicePick.rating}
                        </span>
                      ) : null}
                    </div>

                    <h4 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)] line-clamp-2">
                      {dicePick.title}
                    </h4>

                    {(dicePick.genres ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {(dicePick.genres ?? []).slice(0, 3).map((g) => (
                          <span
                            key={g}
                            className="px-2 py-0.5 rounded-md bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[10px] text-[var(--rx-text-muted)]"
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-[var(--rx-bg)] border border-[var(--rx-border)] p-6 text-center text-xs text-[var(--rx-text-muted)]">
                  No matching non-dropped titles found in this category.
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => rollMyListPick(diceFilter, dicePick?.anilistId)}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center justify-center gap-1.5"
                >
                  <Dices className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <span>Spin Again</span>
                </button>
                <button
                  type="button"
                  disabled={!dicePick}
                  onClick={() => {
                    if (!dicePick) return;
                    const chosen = dicePick;
                    if (chosen.status !== 'watching') {
                      void upsertWatchlist(entryToMedia(chosen), {status: 'watching'});
                    }
                    setDiceOpen(false);
                    onSelectAnimeId(chosen.anilistId);
                  }}
                  className="flex-1 rx-pill-cta min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Start Watching</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
