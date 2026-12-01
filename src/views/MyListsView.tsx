import React, {useMemo, useState} from 'react';
import {
  BookmarkCheck,
  BookOpen,
  Check,
  Clapperboard,
  Clock,
  Copy,
  Film,
  Flame,
  FolderHeart,
  Globe,
  Lock,
  Plus,
  Search,
  Share2,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {getOriginLabel, isMangaMedia} from '../services/anilist';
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
    status: null,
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
    currentUserProfile,
    watchlistArray,
    customLists,
    incrementEpisode,
    updateWatchlistTags,
    createCustomList,
    toggleItemInCustomList,
    deleteCustomList,
    requestSignIn,
  } = useVault();

  const [activeTab, setActiveTab] = useState<WatchStatus>('watching');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [selectedCustomListId, setSelectedCustomListId] = useState<string>('');
  const [editingTagEntryId, setEditingTagEntryId] = useState<number | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [shareUrlModal, setShareUrlModal] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  const [showCreateList, setShowCreateList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListEmoji, setNewListEmoji] = useState('🔥');
  const [newListColor, setNewListColor] = useState('#E11D48');
  const [newListVisibility, setNewListVisibility] = useState<'private' | 'friends'>('private');
  const [creatingList, setCreatingList] = useState(false);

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
    if (selectedCustomList) {
      const idSet = new Set(selectedCustomList.anilistIds);
      return watchlistArray.filter((item) => {
        if (!idSet.has(item.anilistId)) return false;
        if (q && !item.title.toLowerCase().includes(q)) return false;
        if (mediaFilter === 'MANGA' && !isEntryManga(item)) return false;
        if (mediaFilter === 'CINEMA' && !isEntryCinema(item)) return false;
        if (mediaFilter === 'ANIME' && (isEntryManga(item) || isEntryCinema(item))) return false;
        return true;
      });
    }
    return scopedList.filter((item) => {
      if (item.status !== activeTab) return false;
      if (selectedTag && !(item.customTags ?? []).includes(selectedTag)) return false;
      return true;
    });
  }, [selectedCustomList, watchlistArray, scopedList, activeTab, selectedTag, mediaFilter, searchQuery]);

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

  const isWatchLaterShortcutActive =
    !selectedCustomList && mediaFilter === 'ANIME' && activeTab === 'watch_later';
  const isReadLaterShortcutActive =
    !selectedCustomList && mediaFilter === 'MANGA' && activeTab === 'watch_later';

  return (
    <div className="space-y-5 pb-8">
      {!user && (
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

      {/* Search + Share Shelf Row */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search inside your lists..."
            className="w-full min-h-[44px] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] pl-10 pr-9 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleShareCurrentShelf}
          disabled={filtered.length === 0}
          className="min-h-[44px] px-4 rounded-2xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0"
        >
          <Share2 className="w-4 h-4 text-[var(--rx-accent-bright)]" />
          <span>Share ↗</span>
        </button>
      </div>

      {/* Category Filter Pills (All | Anime | Manga | Cinema) + Later Shortcuts */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)]">
          {(['ALL', 'ANIME', 'MANGA', 'CINEMA'] as MediaFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setMediaFilter(key)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                mediaFilter === key
                  ? 'rx-pill-cta text-white'
                  : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
              }`}
            >
              {key === 'ALL' ? 'All' : key === 'ANIME' ? 'Anime' : key === 'MANGA' ? 'Manga' : 'Cinema'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedCustomListId('');
              setMediaFilter('ANIME');
              setActiveTab('watch_later');
            }}
            className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              isWatchLaterShortcutActive
                ? 'bg-sky-500/20 border-sky-400/60 text-sky-400'
                : 'rx-glass-card text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-sky-400" />
            <span>Watch Later ({watchLaterAnimeCount})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedCustomListId('');
              setMediaFilter('MANGA');
              setActiveTab('watch_later');
            }}
            className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
              isReadLaterShortcutActive
                ? 'bg-violet-500/20 border-violet-400/60 text-violet-400'
                : 'rx-glass-card text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-violet-400" />
            <span>Read Later ({readLaterMangaCount})</span>
          </button>
          <span className="text-xs font-mono text-[var(--rx-text-muted)] tabular-nums pl-1">
            {scopedList.length} tracked
          </span>
        </div>
      </div>

      {/* Custom Lists Bar */}
      <section className="rx-glass-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--rx-text)]">
            <FolderHeart className="w-4 h-4 text-[var(--rx-accent-bright)]" />
            <span>Custom Lists ({customLists.length})</span>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateList((v) => !v)}
            className="min-h-[34px] px-3 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center gap-1.5"
          >
            {showCreateList ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showCreateList ? 'Close' : 'New List'}</span>
          </button>
        </div>

        {showCreateList && (
          <form
            onSubmit={(e) => void handleCreateCustomList(e)}
            className="rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] p-3 space-y-3"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="List name (e.g. Late Night Hype)"
                maxLength={40}
                required
                className="flex-1 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] px-3 text-xs text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
              />
              <div className="flex items-center gap-1.5">
                {(['private', 'friends'] as const).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setNewListVisibility(vis)}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1 ${
                      newListVisibility === vis
                        ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)] text-[var(--rx-accent-text)]'
                        : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text-muted)]'
                    }`}
                  >
                    {vis === 'private' ? (
                      <Lock className="w-3 h-3" />
                    ) : (
                      <Globe className="w-3 h-3" />
                    )}
                    <span className="capitalize">{vis}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {CUSTOM_LIST_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setNewListEmoji(em)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm border transition-colors ${
                      newListEmoji === em
                        ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]'
                        : 'bg-[var(--rx-surface)] border-[var(--rx-border)]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {CUSTOM_LIST_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    onClick={() => setNewListColor(c)}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      newListColor === c ? 'border-white scale-110' : 'border-white/25'
                    }`}
                    style={{backgroundColor: c}}
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={creatingList || !newListName.trim()}
                className="rx-pill-cta min-h-[36px] px-4 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
              >
                {creatingList ? 'Creating...' : 'Create List'}
              </button>
            </div>
          </form>
        )}

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedCustomListId('')}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
              !selectedCustomListId
                ? 'rx-pill-cta text-white'
                : 'bg-[var(--rx-bg)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
            }`}
          >
            Standard Shelves
          </button>

          {customLists.map((list) => {
            const isSelected = selectedCustomListId === list.id;
            return (
              <div
                key={list.id}
                className={`inline-flex items-center rounded-xl border shrink-0 overflow-hidden transition-colors ${
                  isSelected
                    ? 'bg-[var(--rx-accent-soft)] text-[var(--rx-text)]'
                    : 'bg-[var(--rx-bg)] text-[var(--rx-text-muted)] border-[var(--rx-border)]'
                }`}
                style={{
                  borderColor: isSelected ? list.accentColor : undefined,
                }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedCustomListId(isSelected ? '' : list.id)}
                  className="min-h-[36px] pl-3 pr-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>{list.emoji}</span>
                  <span>{list.name}</span>
                  <span className="font-mono text-[11px] opacity-75">
                    ({list.anilistIds.length})
                  </span>
                  {list.visibility === 'private' ? (
                    <Lock className="w-3 h-3 opacity-70" />
                  ) : (
                    <Globe className="w-3 h-3 text-sky-400" />
                  )}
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
        </div>
      </section>

      {/* Personal Tags Filter Bar */}
      {!selectedCustomList && availableTags.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--rx-text-muted)] shrink-0">
            <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
            <span>Tags:</span>
          </span>
          <button
            type="button"
            onClick={() => setSelectedTag('')}
            className={`min-h-[34px] px-3 rounded-xl text-xs font-medium shrink-0 transition-colors ${
              selectedTag === ''
                ? 'rx-pill-cta text-white'
                : 'bg-[var(--rx-surface)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
            }`}
          >
            All Tags
          </button>
          {availableTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-medium shrink-0 transition-colors ${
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

      {/* Status Tabs */}
      {!selectedCustomList && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {listTabs.map((tab) => {
            const isActive = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                onClick={() => setActiveTab(tab.value)}
                className={`min-h-[46px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between gap-2 transition-colors ${
                  isActive
                    ? 'rx-pill-cta text-white'
                    : 'rx-glass-card text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-white/90' : 'text-[var(--rx-text-muted)]'
                  }`}
                >
                  {counts[tab.value]}
                </span>
              </button>
            );
          })}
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
            const isDone = total ? entry.episodesWatched >= total : false;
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
                    className="w-18 sm:w-20 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0 border border-[var(--rx-border)]"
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
                      <span className="font-mono text-[var(--rx-text)]">
                        {entry.episodesWatched} / {total ?? '?'} {unit}
                      </span>
                      {typeof entry.imdbRating === 'number' && entry.imdbRating > 0 && (
                        <span className="text-amber-400 font-mono">
                          ★ {entry.imdbRating.toFixed(1)} IMDb
                        </span>
                      )}
                      {entry.rating && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-400 font-mono">
                            <Star className="w-3 h-3 fill-current" />
                            {entry.rating}
                          </span>
                        </>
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

                  {!isDone ? (
                    <button
                      onClick={() => void incrementEpisode(entry)}
                      className="min-h-[42px] px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)] text-xs font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap"
                    >
                      {isMovie ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Mark Watched</span>
                        </>
                      ) : (
                        <span>{isManga ? '+1 Ch' : '+1 Ep'}</span>
                      )}
                    </button>
                  ) : (
                    <div className="min-h-[42px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-medium flex items-center gap-1 shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      <span>Done</span>
                    </div>
                  )}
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

      {/* Shareable List URL Modal */}
      {shareUrlModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Share List Link"
        >
          <div className="w-full max-w-md rounded-3xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-5 space-y-4 shadow-2xl">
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
        </div>
      )}
    </div>
  );
};
