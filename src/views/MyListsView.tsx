import React, {useMemo, useState} from 'react';
import {BookmarkCheck, BookOpen, Check, Film, Flame, Plus, Sparkles, Star} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {getOriginLabel, isMangaMedia} from '../services/anilist';
import {WatchStatus, WatchlistEntry} from '../types/anime';

interface MyListsViewProps {
  onSelectAnimeId: (id: number) => void;
  onGoExplore: () => void;
}

type MediaFilter = 'ALL' | 'ANIME' | 'MANGA';

function isEntryManga(entry: WatchlistEntry): boolean {
  return isMangaMedia({type: entry.mediaType, format: entry.format});
}

export const MyListsView: React.FC<MyListsViewProps> = ({onSelectAnimeId, onGoExplore}) => {
  const {user, watchlistArray, incrementEpisode, requestSignIn} = useVault();
  const [activeTab, setActiveTab] = useState<WatchStatus>('watching');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('ALL');

  const scopedList = useMemo(() => {
    if (mediaFilter === 'ALL') return watchlistArray;
    return watchlistArray.filter((item) =>
      mediaFilter === 'MANGA' ? isEntryManga(item) : !isEntryManga(item)
    );
  }, [watchlistArray, mediaFilter]);

  const counts = useMemo(() => {
    const map: Record<WatchStatus, number> = {
      watching: 0,
      watch_later: 0,
      completed: 0,
      dropped: 0,
    };
    for (const item of scopedList) {
      map[item.status] = (map[item.status] ?? 0) + 1;
    }
    return map;
  }, [scopedList]);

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
            ? 'Planned'
            : 'Watch Later',
      },
      {value: 'completed', label: 'Completed'},
      {value: 'dropped', label: 'Dropped'},
    ],
    [mediaFilter]
  );

  const filtered = useMemo(
    () => scopedList.filter((item) => item.status === activeTab),
    [scopedList, activeTab]
  );

  return (
    <div className="space-y-6 pb-8">
      {!user && (
        <div className="rounded-2xl bg-[var(--rx-surface)]/90 border border-[var(--rx-accent)]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-white">
              Sign in to back up your watchlist across devices
            </h2>
            <p className="text-xs text-slate-400">
              Your anime &amp; manga progress syncs automatically to Google Cloud Firestore and caches offline.
            </p>
          </div>
          <button
            onClick={() =>
              requestSignIn('Sign in with Google to access and sync your personal lists.')
            }
            className="min-h-[44px] px-5 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        </div>
      )}

      {/* Anime / Manga Scope Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-surface)] border border-white/8">
          {(['ALL', 'ANIME', 'MANGA'] as MediaFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setMediaFilter(key)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                mediaFilter === key
                  ? 'bg-[var(--rx-accent)] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {key === 'ALL' ? 'All Media' : key === 'ANIME' ? 'Anime' : 'Manga / Manhwa'}
            </button>
          ))}
        </div>
        <span className="text-xs font-mono text-slate-400 tabular-nums">
          {scopedList.length} tracked
        </span>
      </div>

      {/* Status Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {listTabs.map((tab) => {
          const isActive = activeTab === tab.value;
          return (
            <button
              key={tab.value}
              onClick={() => setActiveTab(tab.value)}
              className={`min-h-[46px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between gap-2 transition-colors ${
                isActive
                  ? 'bg-[var(--rx-accent)] text-white'
                  : 'bg-[var(--rx-surface)]/80 text-slate-300 border border-white/8 hover:border-white/20'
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

      {/* List Items */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[var(--rx-surface)]/65 border border-white/8 p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--rx-accent-soft)] text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
            <BookmarkCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-white">
              Nothing in {listTabs.find((t) => t.value === activeTab)?.label} yet
            </h3>
            <p className="text-xs text-slate-400">
              Open any anime, movie, or manga to track episodes, chapters, ratings, and links.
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

            return (
              <div
                key={entry.anilistId}
                className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/8 hover:border-white/15 p-3.5 flex items-center gap-4 transition-colors"
              >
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

                  <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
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
            );
          })}
        </div>
      )}
    </div>
  );
};
