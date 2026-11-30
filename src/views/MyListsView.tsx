import React, {useMemo, useState} from 'react';
import {
  BookmarkCheck,
  BookOpen,
  Check,
  Clock,
  Film,
  Flame,
  FolderHeart,
  Globe,
  Lock,
  Plus,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {getOriginLabel, isMangaMedia} from '../services/anilist';
import {AnimeMedia, WatchStatus, WatchlistEntry} from '../types/anime';

interface MyListsViewProps {
  onSelectAnimeId: (id: number) => void;
  onGoExplore: () => void;
}

type MediaFilter = 'ALL' | 'ANIME' | 'MANGA';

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

function entryToMedia(entry: WatchlistEntry): AnimeMedia {
  return {
    id: entry.anilistId,
    idMal: entry.malId ?? null,
    type: entry.mediaType || (isEntryManga(entry) ? 'MANGA' : 'ANIME'),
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
    episodes: isEntryManga(entry) ? null : entry.totalEpisodes ?? null,
    chapters: isEntryManga(entry) ? entry.totalEpisodes ?? null : null,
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

export const MyListsView: React.FC<MyListsViewProps> = ({onSelectAnimeId, onGoExplore}) => {
  const {
    user,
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
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [selectedCustomListId, setSelectedCustomListId] = useState<string>('');
  const [editingTagEntryId, setEditingTagEntryId] = useState<number | null>(null);
  const [tagInput, setTagInput] = useState('');

  // Custom List creation form state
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
      watchlistArray.filter((e) => e.status === 'watch_later' && !isEntryManga(e)).length,
    [watchlistArray]
  );

  const readLaterMangaCount = useMemo(
    () =>
      watchlistArray.filter((e) => e.status === 'watch_later' && isEntryManga(e)).length,
    [watchlistArray]
  );

  const scopedList = useMemo(() => {
    if (mediaFilter === 'ALL') return watchlistArray;
    return watchlistArray.filter((item) =>
      mediaFilter === 'MANGA' ? isEntryManga(item) : !isEntryManga(item)
    );
  }, [watchlistArray, mediaFilter]);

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
    if (selectedCustomList) {
      const idSet = new Set(selectedCustomList.anilistIds);
      return watchlistArray.filter((item) => {
        if (!idSet.has(item.anilistId)) return false;
        if (mediaFilter === 'MANGA' && !isEntryManga(item)) return false;
        if (mediaFilter === 'ANIME' && isEntryManga(item)) return false;
        return true;
      });
    }
    return scopedList.filter((item) => {
      if (item.status !== activeTab) return false;
      if (selectedTag && !(item.customTags ?? []).includes(selectedTag)) return false;
      return true;
    });
  }, [selectedCustomList, watchlistArray, scopedList, activeTab, selectedTag, mediaFilter]);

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
            <h2 className="font-display text-base font-semibold text-white">
              Sign in to back up your watchlist across devices
            </h2>
            <p className="text-xs text-slate-400">
              Your anime &amp; manga progress, Watch Later / Read Later shelves, and custom lists sync automatically to Cloud Firestore and cache offline.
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

      {/* Anime / Manga Scope Toggle + Watch Later / Read Later Shortcuts */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-surface)] border border-white/10">
          {(['ALL', 'ANIME', 'MANGA'] as MediaFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setMediaFilter(key)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                mediaFilter === key
                  ? 'rx-pill-cta text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {key === 'ALL' ? 'All Media' : key === 'ANIME' ? 'Anime' : 'Manga / Manhwa'}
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
                ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                : 'rx-glass-card text-slate-300 hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-sky-300" />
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
                ? 'bg-violet-500/20 border-violet-400/60 text-violet-200'
                : 'rx-glass-card text-slate-300 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-violet-300" />
            <span>Read Later ({readLaterMangaCount})</span>
          </button>
          <span className="text-xs font-mono text-slate-400 tabular-nums pl-1">
            {scopedList.length} tracked
          </span>
        </div>
      </div>

      {/* Custom Lists Bar */}
      <section className="rx-glass-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <FolderHeart className="w-4 h-4 text-[var(--rx-accent-bright)]" />
            <span>Custom Lists ({customLists.length})</span>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateList((v) => !v)}
            className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            {showCreateList ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            <span>{showCreateList ? 'Close' : '+ New List'}</span>
          </button>
        </div>

        {showCreateList && (
          <form
            onSubmit={(e) => void handleCreateCustomList(e)}
            className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 p-3 space-y-3"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="List name (e.g. Late Night Hype)"
                maxLength={40}
                required
                className="flex-1 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
              />
              <div className="flex items-center gap-1.5">
                {(['private', 'friends'] as const).map((vis) => (
                  <button
                    key={vis}
                    type="button"
                    onClick={() => setNewListVisibility(vis)}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1 ${
                      newListVisibility === vis
                        ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)] text-white'
                        : 'bg-[var(--rx-surface)] border-white/10 text-slate-300'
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
                        ? 'bg-white/15 border-white/50'
                        : 'bg-white/5 border-white/10 hover:bg-white/10'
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
                ? 'bg-white text-slate-950'
                : 'bg-[var(--rx-bg)]/70 text-slate-300 border border-white/10 hover:border-white/25'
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
                    ? 'bg-white/15 text-white'
                    : 'bg-[var(--rx-bg)]/70 text-slate-200 border-white/10 hover:border-white/25'
                }`}
                style={{
                  borderColor: isSelected ? list.accentColor : undefined,
                  boxShadow: isSelected ? `0 0 12px ${list.accentColor}40` : undefined,
                }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedCustomListId(isSelected ? '' : list.id)}
                  className="min-h-[36px] pl-3 pr-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>{list.emoji}</span>
                  <span>{list.name}</span>
                  <span className="font-mono text-[11px] text-slate-400">
                    ({list.anilistIds.length})
                  </span>
                  {list.visibility === 'private' ? (
                    <Lock className="w-3 h-3 text-slate-400" />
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
                  className="min-h-[36px] px-2 text-slate-400 hover:text-rose-400 border-l border-white/10"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Personal Tags / Mini-Lists Filter Bar */}
      {!selectedCustomList && availableTags.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 shrink-0">
            <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
            <span>Tags:</span>
          </span>
          <button
            type="button"
            onClick={() => setSelectedTag('')}
            className={`min-h-[34px] px-3 rounded-xl text-xs font-medium shrink-0 transition-colors ${
              selectedTag === ''
                ? 'bg-white text-slate-950'
                : 'bg-[var(--rx-surface)] text-slate-300 border border-white/10 hover:border-white/25'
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
                  : 'bg-[var(--rx-surface)] text-slate-300 border border-white/10 hover:border-white/25'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* Status Tabs (when not filtering by a Custom List) */}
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
                    : 'rx-glass-card text-slate-300 hover:border-white/20'
                }`}
              >
                <span className="truncate">{tab.label}</span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive ? 'text-white/90' : 'text-slate-400'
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
            <h3 className="font-display text-base font-semibold text-white">
              {selectedCustomList
                ? `Nothing in "${selectedCustomList.emoji} ${selectedCustomList.name}" yet`
                : `Nothing in ${listTabs.find((t) => t.value === activeTab)?.label}${
                    selectedTag ? ` tagged "${selectedTag}"` : ''
                  } yet`}
            </h3>
            <p className="text-xs text-slate-400">
              {selectedCustomList
                ? 'Open any anime or manga detail page and tap "+ Add to Custom List" to organize titles here.'
                : 'Open any anime, movie, or manga to track episodes, chapters, custom tags, and links.'}
            </p>
          </div>
          <button
            onClick={onGoExplore}
            className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-[var(--rx-secondary)]" />
            <span>Browse Directory</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((entry) => {
            const isManga = isEntryManga(entry);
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
                className="rx-glass-card rounded-2xl p-3.5 space-y-3 transition-colors hover:border-white/20"
              >
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => onSelectAnimeId(entry.anilistId)}
                    className="w-18 sm:w-20 aspect-[3/4] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0"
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
                      <h3 className="font-display text-sm sm:text-base font-semibold text-white truncate hover:text-[var(--rx-accent-text)]">
                        {entry.title}
                      </h3>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                      <span>
                        {isManga
                          ? getOriginLabel(entry.countryOfOrigin, entry.format)
                          : entry.format.replace('_', ' ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-200">
                        {entry.episodesWatched} / {total ?? '?'} {unit}
                      </span>
                      {entry.rating && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-300 font-mono">
                            <Star className="w-3 h-3 fill-current" />
                            {entry.rating}
                          </span>
                        </>
                      )}
                      {entry.mustWatch && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[var(--rx-secondary-text)]">
                            <Flame className="w-3 h-3" />
                            Must
                          </span>
                        </>
                      )}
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

                  {!isDone ? (
                    <button
                      onClick={() => void incrementEpisode(entry)}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)] text-xs font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isManga ? '1 Ch' : isMovie ? 'Done' : '1 Ep'}</span>
                    </button>
                  ) : (
                    <div className="min-h-[44px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium flex items-center gap-1 shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      <span>Done</span>
                    </div>
                  )}
                </div>

                {/* Custom Personal Tags Row + Remove from active custom list */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/6">
                  {selectedCustomList && (
                    <button
                      type="button"
                      onClick={() =>
                        void toggleItemInCustomList(selectedCustomList.id, entry.anilistId)
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-400/30 text-[11px] text-rose-200 hover:bg-rose-500/25"
                    >
                      <X className="w-3 h-3" />
                      <span>Remove from {selectedCustomList.name}</span>
                    </button>
                  )}

                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--rx-bg)] border border-white/10 text-[11px] text-slate-200"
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
                        className="text-slate-500 hover:text-rose-400"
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
                        className="flex-1 min-w-[140px] min-h-[32px] rounded-lg bg-[var(--rx-bg)] border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                      />
                      <button
                        type="submit"
                        className="min-h-[32px] px-2.5 rounded-lg bg-[var(--rx-accent)] text-white text-[11px] font-semibold"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTagEntryId(null);
                          setTagInput('');
                        }}
                        className="min-h-[32px] px-2 rounded-lg bg-white/5 text-slate-400 text-[11px]"
                      >
                        Cancel
                      </button>
                      <div className="flex flex-wrap gap-1 w-full">
                        {QUICK_TAG_SUGGESTIONS.filter((s) => !tags.includes(s)).map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => void handleAddTagToEntry(entry, sug)}
                            className="px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-[10px] text-slate-300"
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
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] text-slate-400 hover:text-white"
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
    </div>
  );
};
