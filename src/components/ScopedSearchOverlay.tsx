import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Clock, Film, Loader2, Search, Tv, X } from 'lucide-react';
import { searchAnime, searchManga } from '../services/anilist';
import { searchCinema } from '../services/tmdb';
import { isBookMedia, isCinemaMedia } from '../services/mediaUtils';
import { AnimeMedia, WatchlistEntry } from '../types/anime';
import { useVault } from '../context/VaultContext';
import { MediaPosterImage } from './MediaPosterImage';

export type SearchScope = 'all' | 'watch' | 'manga' | 'lists';

export interface ScopedSearchOverlayProps {
  open: boolean;
  initialScope: SearchScope;
  onClose: () => void;
  onSelectMedia: (media: AnimeMedia) => void;
  onSelectMediaId: (id: number) => void;
}

const SCOPE_PILLS: { id: SearchScope; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'watch', label: 'Explore' },
  { id: 'manga', label: 'Read' },
  { id: 'lists', label: 'My Lists' },
];

const RECENT_KEY = 'ryuxy_recent_searches_v1';

function readRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearch(q: string) {
  const clean = q.trim();
  if (clean.length < 2) return;
  try {
    const prev = readRecentSearches().filter((x) => x.toLowerCase() !== clean.toLowerCase());
    localStorage.setItem(RECENT_KEY, JSON.stringify([clean, ...prev].slice(0, 8)));
  } catch {
    // ignore
  }
}

export const ScopedSearchOverlay: React.FC<ScopedSearchOverlayProps> = ({
  open,
  initialScope,
  onClose,
  onSelectMedia,
  onSelectMediaId,
}) => {
  const { watchlist } = useVault();
  const [scope, setScope] = useState<SearchScope>(initialScope);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [animeHits, setAnimeHits] = useState<AnimeMedia[]>([]);
  const [cinemaHits, setCinemaHits] = useState<AnimeMedia[]>([]);
  const [mangaHits, setMangaHits] = useState<AnimeMedia[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [rendered, setRendered] = useState<boolean>(open);
  const [closing, setClosing] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    const t = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, 185);
    return () => window.clearTimeout(t);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    setScope(initialScope);
    setRecent(readRecentSearches());
    const t = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
  }, [open, initialScope]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const listHits = useMemo<WatchlistEntry[]>(() => {
    const q = query.trim().toLowerCase();
    const all = Object.values(watchlist || {});
    if (!q) return all.slice(0, 12);
    return all
      .filter((item) => {
        const title = `${item.title || ''}`.toLowerCase();
        return title.includes(q);
      })
      .slice(0, 24);
  }, [watchlist, query]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (scope === 'lists' || trimmed.length < 2) {
      setLoading(false);
      if (trimmed.length < 2) {
        setAnimeHits([]);
        setCinemaHits([]);
        setMangaHits([]);
      }
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const tasks: Promise<void>[] = [];
        if (scope === 'all' || scope === 'watch') {
          tasks.push(
            searchAnime({ search: trimmed, perPage: 12, signal: controller.signal })
              .then((res) => {
                if (!controller.signal.aborted) setAnimeHits(res || []);
              })
              .catch(() => {
                if (!controller.signal.aborted) setAnimeHits([]);
              })
          );
          tasks.push(
            searchCinema({ query: trimmed, kind: 'all', page: 1, signal: controller.signal })
              .then((res) => {
                if (!controller.signal.aborted) setCinemaHits((res?.items || []).slice(0, 12));
              })
              .catch(() => {
                if (!controller.signal.aborted) setCinemaHits([]);
              })
          );
        } else {
          setAnimeHits([]);
          setCinemaHits([]);
        }
        if (scope === 'all' || scope === 'manga') {
          tasks.push(
            searchManga({ search: trimmed, perPage: 12, signal: controller.signal })
              .then((res) => {
                if (!controller.signal.aborted) setMangaHits(res || []);
              })
              .catch(() => {
                if (!controller.signal.aborted) setMangaHits([]);
              })
          );
        } else {
          setMangaHits([]);
        }
        await Promise.allSettled(tasks);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, scope]);

  if (!rendered || typeof document === 'undefined') return null;

  const trimmed = query.trim();
  const showEmptyPrompt = scope !== 'lists' && trimmed.length < 2;

  const combinedRemote = (() => {
    const out: { media: AnimeMedia; badge: string }[] = [];
    if (scope === 'all' || scope === 'watch') {
      for (const m of animeHits) out.push({ media: m, badge: 'Anime' });
      for (const m of cinemaHits) out.push({ media: m, badge: 'Cinema' });
    }
    if (scope === 'all' || scope === 'manga') {
      for (const m of mangaHits) out.push({ media: m, badge: 'Read' });
    }
    return out;
  })();

  const handleOpenMedia = (m: AnimeMedia) => {
    saveRecentSearch(trimmed || m.title.english || m.title.romaji || '');
    onClose();
    onSelectMedia(m);
  };

  const handleOpenListEntry = (entry: WatchlistEntry) => {
    saveRecentSearch(trimmed || entry.title || '');
    onClose();
    onSelectMediaId(entry.anilistId);
  };

  const activeScopeLabel = SCOPE_PILLS.find((p) => p.id === scope)?.label ?? 'All';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search Ryuxy"
      data-testid="inline-header-search"
      className="fixed inset-0 z-[120] flex flex-col pointer-events-none"
    >
      {/* Inline Expanding 46px Top Header Search Bar (matches exact mobile header height) */}
      <div
        className="pointer-events-auto shrink-0 w-full px-3 flex items-center gap-2 bg-[var(--bg-base)] border-b border-[var(--rx-border)]"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          height: 'calc(46px + env(safe-area-inset-top, 0px))',
          transformOrigin: 'right center',
          animation: closing
            ? 'rx-inline-search-collapse 175ms cubic-bezier(0.4, 0, 1, 1) forwards'
            : 'rx-inline-search-expand 220ms cubic-bezier(0.34, 1.24, 0.64, 1) both',
        }}
      >
        <div className="relative flex-1 min-w-0 flex items-center h-[34px] rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] focus-within:border-[var(--rx-accent)] px-2.5 gap-2">
          <Search className="w-3.5 h-3.5 text-[var(--rx-text-muted)] shrink-0 pointer-events-none" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && trimmed.length >= 2) saveRecentSearch(trimmed);
            }}
            placeholder={
              scope === 'lists'
                ? 'Search My Lists…'
                : scope === 'manga'
                ? 'Search Read…'
                : scope === 'watch'
                ? 'Search Explore…'
                : 'Search Ryuxy…'
            }
            className="flex-1 min-w-0 h-full bg-transparent focus:outline-none text-[13.5px] text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)]"
          />
          <button
            type="button"
            onClick={() => {
              const idx = SCOPE_PILLS.findIndex((p) => p.id === scope);
              const next = SCOPE_PILLS[(idx + 1) % SCOPE_PILLS.length];
              setScope(next.id);
            }}
            title="Tap to cycle search scope"
            className="h-[22px] px-2 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-[10px] font-bold uppercase tracking-wide whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.95]"
          >
            {activeScopeLabel}
          </button>
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="w-5 h-5 rounded-full bg-white/[0.08] flex items-center justify-center text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] shrink-0 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="w-[34px] h-[34px] rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] flex items-center justify-center text-[var(--rx-text)] shrink-0 cursor-pointer active:scale-[0.93]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 100% Opaque Results Sheet Directly Below Header (Zero Bleed-Through) */}
      <div
        data-testid="inline-search-results"
        className="pointer-events-auto flex-1 flex flex-col bg-[var(--bg-base)] text-[var(--rx-text)] overflow-hidden"
        style={{
          animation: closing
            ? 'rx-search-sheet-out 165ms cubic-bezier(0.4, 0, 1, 1) forwards'
            : 'rx-search-sheet-in 210ms cubic-bezier(0.22, 1, 0.36, 1) both',
        }}
      >
        {/* Quick Scope Switcher Strip */}
        <div className="shrink-0 px-3.5 py-2 border-b border-[var(--rx-border)] flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-[var(--bg-base)]">
          {SCOPE_PILLS.map((pill) => {
            const active = scope === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setScope(pill.id)}
                className={`h-[28px] px-3 rounded-full text-[11.5px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-[0.97] ${
                  active
                    ? 'bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)]'
                    : 'bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* Results Body */}
        <div
          className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4 bg-[var(--bg-base)]"
          style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))' }}
        >
        {showEmptyPrompt && recent.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--rx-text-muted)]">
                Recent
              </span>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem(RECENT_KEY);
                  setRecent([]);
                }}
                className="text-[11px] font-medium text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recent.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setQuery(item)}
                  className="inline-flex items-center gap-1.5 h-[32px] px-3 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-xs text-[var(--rx-text)] cursor-pointer active:scale-[0.98]"
                >
                  <Clock className="w-3 h-3 text-[var(--rx-text-muted)]" />
                  <span>{item}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {showEmptyPrompt && recent.length === 0 && (
          <div className="py-14 text-center space-y-2 text-[var(--rx-text-muted)]">
            <Search className="w-7 h-7 mx-auto opacity-45" />
            <p className="text-sm font-medium text-[var(--rx-text)]">
              Type at least 2 characters to search
            </p>
            <p className="text-xs">
              Scoped to <strong className="text-[var(--rx-accent-text)]">{SCOPE_PILLS.find((p) => p.id === scope)?.label}</strong> — switch anytime above.
            </p>
          </div>
        )}

        {loading && (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--rx-text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--rx-accent)]" />
            <span>Searching…</span>
          </div>
        )}

        {/* My Lists results */}
        {(scope === 'lists' || (scope === 'all' && trimmed.length >= 2)) && listHits.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--rx-text-muted)]">
              From My Lists ({listHits.length})
            </div>
            <div className="space-y-1.5">
              {listHits.map((entry) => {
                const title = entry.title;
                const typeLabel =
                  entry.mediaType === 'MANGA' || entry.mediaType === 'BOOK' || isBookMedia(entry)
                    ? 'Read'
                    : isCinemaMedia({id: entry.anilistId, type: entry.mediaType})
                    ? 'Cinema'
                    : 'Anime';
                return (
                  <button
                    key={entry.anilistId}
                    type="button"
                    onClick={() => handleOpenListEntry(entry)}
                    className="w-full flex items-center gap-3 p-2 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] text-left active:scale-[0.98] cursor-pointer"
                  >
                    <div className="w-10 h-[60px] rounded-lg overflow-hidden shrink-0 bg-black/20">
                      <MediaPosterImage
                        src={entry.coverImage}
                        alt={title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[var(--rx-text)] truncate">
                        {title}
                      </div>
                      <div className="text-xs text-[var(--rx-text-muted)] mt-0.5 tabular-nums">
                        {typeLabel} · {entry.status} · {isBookMedia(entry) ? `Ch ${entry.episodesWatched}` : `Ep ${entry.episodesWatched}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Remote Catalog results */}
        {!loading && scope !== 'lists' && trimmed.length >= 2 && combinedRemote.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--rx-text-muted)]">
              Catalog Results ({combinedRemote.length})
            </div>
            <div className="space-y-1.5">
              {combinedRemote.map(({ media, badge }) => {
                const title = media.title.english || media.title.romaji || 'Untitled';
                const BadgeIcon =
                  badge === 'Read' || badge === 'Manga'
                    ? BookOpen
                    : badge === 'Cinema'
                    ? Film
                    : Tv;
                return (
                  <button
                    key={`${badge}-${media.id}`}
                    type="button"
                    onClick={() => handleOpenMedia(media)}
                    className="w-full flex items-center gap-3 p-2 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] text-left active:scale-[0.98] cursor-pointer"
                  >
                    <div className="w-10 h-[60px] rounded-lg overflow-hidden shrink-0 bg-black/20">
                      <MediaPosterImage
                        src={media.coverImage?.large || media.coverImage?.extraLarge || ''}
                        alt={title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[var(--rx-text)] truncate">
                        {title}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-[var(--rx-text-muted)] mt-0.5">
                        <BadgeIcon className="w-3 h-3 shrink-0 text-[var(--rx-accent-text)]" />
                        <span>{badge}</span>
                        {media.seasonYear ? <span>· {media.seasonYear}</span> : null}
                        {media.averageScore ? <span>· {(media.averageScore / 10).toFixed(1)}</span> : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!loading &&
          trimmed.length >= 2 &&
          ((scope === 'lists' && listHits.length === 0) ||
            (scope !== 'lists' && combinedRemote.length === 0 && (scope !== 'all' || listHits.length === 0))) && (
            <div className="py-12 text-center text-sm text-[var(--rx-text-muted)]">
              No matches found for &ldquo;{trimmed}&rdquo;
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
