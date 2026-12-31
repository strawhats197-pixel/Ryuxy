import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Building2,
  Calendar,
  ChevronDown,
  Clapperboard,
  Dices,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Tv,
} from 'lucide-react';
import {
  RxCheckIcon as Check,
  RxCloseIcon as X,
  RxFiltersIcon as Filter,
  RxGridIcon as LayoutGrid,
  RxSearchIcon as Search,
} from '../components/icons/RyuxyIcons';
import {AIRecommenderPanel} from '../components/AIRecommenderPanel';
import {AnimeCard, CardBadgePrefs} from '../components/AnimeCard';
import {ObsidianBottomSheet, ObsidianSortSelect} from '../components/ObsidianPopovers';
import {MiniSkeletonLoader} from '../components/MiniSkeletonLoader';
import {LiquidGlassLoader} from '../components/LiquidGlassLoader';
import {RecentSearchesDropdown} from '../components/RecentSearchesDropdown';
import {ExploreGenreCard, ExploreGenresGrid} from '../components/ExploreGenresGrid';
import {RyuxyLoader} from '../components/RyuxyLoader';
import {ScrollTopPill} from '../components/ScrollTopPill';
import {WallpaperFinderPanel} from '../components/WallpaperFinderPanel';
import {useVault} from '../context/VaultContext';
import {useResolvedImdbRating} from '../hooks/useResolvedImdbRating';
import {
  ANILIST_GENRES,
  dedupeAnimeResults,
  fetchSeasonalAnime,
  getCurrentAndNextSeason,
  groupUnifiedFranchises,
  isMangaMedia,
  searchAnime,
  searchAnimeWithMeta,
  searchManga,
} from '../services/anilist';
import {addRecentSearch} from '../services/searchHistory';
import {
  CINEMA_LANGUAGE_OPTIONS,
  CinemaLanguageFilter,
  buildExploreSwrKey,
} from '../services/exploreHelpers';
import {AudioFilterPills} from '../components/AudioAvailabilityBadges';
import {
  AudioFilterMode,
  fetchAnimeDubInfo,
  getCachedDubInfoById,
  getMediaAudioFlags,
  matchesAudioFilter,
  useDubCacheVersion,
} from '../services/dubMetadata';
import {dedupeMediaPreserveLibrary, isStrictlyUnreleasedMedia} from '../services/mediaUtils';
import {SWR_DEFAULT_TTL_MS} from '../services/swrCache';
import {TMDB_GENRES, isCinemaMedia, searchCinema} from '../services/tmdb';
import {AnimeMedia, MediaFormat, MediaStatus} from '../types/anime';

interface ExploreViewProps {
  onSelectAnime: (anime: AnimeMedia) => void;
  initialStatusFilter?: MediaStatus | '';
  initialPanel?: 'picks' | 'wallpapers' | null;
  exploreMode?: ExploreMode;
  onExploreModeChange?: (mode: ExploreMode) => void;
}

type ExploreMode = 'anime' | 'cinema';
type CinemaKindFilter = 'all' | 'movie' | 'tv' | 'kdrama';
type CardDensity = '2col' | '3col' | 'detailed';

interface ExploreDisplayPrefs extends CardBadgePrefs {
  density: CardDensity;
  hideSaved: boolean;
}

const EXPLORE_PREFS_KEY = 'ryuxy_explore_display_prefs_v1';
const EXPLORE_SWR_KEY = 'ryuxy_explore_swr_v2';
const EXPLORE_SWR_TTL_MS = SWR_DEFAULT_TTL_MS; // 12 minutes

interface ExploreSwrEntry {
  ts: number;
  items: AnimeMedia[];
  matchedStudio?: string | null;
}

function loadExploreSwr(cacheKey: string): ExploreSwrEntry | null {
  try {
    const raw = localStorage.getItem(EXPLORE_SWR_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, ExploreSwrEntry>;
    const hit = map?.[cacheKey];
    if (!hit || !Array.isArray(hit.items) || Date.now() - hit.ts > EXPLORE_SWR_TTL_MS) {
      return null;
    }
    return hit;
  } catch {
    return null;
  }
}

function saveExploreSwr(
  cacheKey: string,
  items: AnimeMedia[],
  matchedStudio?: string | null
): void {
  if (!Array.isArray(items) || items.length === 0) return;
  try {
    const raw = localStorage.getItem(EXPLORE_SWR_KEY);
    const map: Record<string, ExploreSwrEntry> = raw ? (JSON.parse(raw) as Record<string, ExploreSwrEntry>) : {};
    map[cacheKey] = {
      ts: Date.now(),
      items: items.slice(0, 36),
      matchedStudio: matchedStudio ?? null,
    };
    const entries = Object.entries(map)
      .sort((a, b) => b[1].ts - a[1].ts)
      .slice(0, 12);
    localStorage.setItem(EXPLORE_SWR_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota errors
  }
}

const DEFAULT_DISPLAY_PREFS: ExploreDisplayPrefs = {
  density: '2col',
  showImdb: true,
  showSeasons: true,
  showAudio: true,
  hideSaved: false,
};

function loadDisplayPrefs(): ExploreDisplayPrefs {
  try {
    const raw = localStorage.getItem(EXPLORE_PREFS_KEY);
    if (!raw) return DEFAULT_DISPLAY_PREFS;
    return {...DEFAULT_DISPLAY_PREFS, ...(JSON.parse(raw) as Partial<ExploreDisplayPrefs>)};
  } catch {
    return DEFAULT_DISPLAY_PREFS;
  }
}

const FORMAT_OPTIONS: {value: MediaFormat | ''; label: string}[] = [
  {value: '', label: 'All Formats'},
  {value: 'TV', label: 'TV'},
  {value: 'MOVIE', label: 'Movie'},
  {value: 'OVA', label: 'OVA'},
  {value: 'ONA', label: 'ONA'},
];

const STATUS_OPTIONS: {value: MediaStatus | ''; label: string}[] = [
  {value: '', label: 'All Statuses'},
  {value: 'RELEASING', label: 'Airing'},
  {value: 'NOT_YET_RELEASED', label: 'Upcoming'},
  {value: 'FINISHED', label: 'Finished'},
];

const ANIME_MODE_OPTIONS: {
  value: 'TRENDING_DESC' | 'SEASONAL' | 'SCORE_DESC' | 'UPCOMING' | 'POPULARITY_DESC' | 'START_DATE_DESC';
  label: string;
}[] = [
  {value: 'TRENDING_DESC', label: 'Trending'},
  {value: 'SEASONAL', label: 'Seasonal Chart'},
  {value: 'SCORE_DESC', label: 'Top Rated'},
  {value: 'UPCOMING', label: 'Upcoming'},
  {value: 'POPULARITY_DESC', label: 'Most Popular'},
  {value: 'START_DATE_DESC', label: 'Newest'},
];

const CINEMA_SORT_OPTIONS: {
  value: 'trending' | 'popular' | 'top_rated' | 'newest';
  label: string;
}[] = [
  {value: 'trending', label: 'Trending'},
  {value: 'popular', label: 'Most Popular'},
  {value: 'top_rated', label: 'Top Rated'},
  {value: 'newest', label: 'Newest'},
];

const CINEMA_KIND_OPTIONS: {value: CinemaKindFilter; label: string; shortLabel: string}[] = [
  {value: 'all', label: 'All Cinema', shortLabel: 'All'},
  {value: 'movie', label: 'Movies', shortLabel: 'Movies'},
  {value: 'tv', label: 'TV & Web Series', shortLabel: 'TV'},
  {value: 'kdrama', label: 'K-Dramas', shortLabel: 'K-Dramas'},
];

export const ExploreView: React.FC<ExploreViewProps> = ({
  onSelectAnime,
  initialStatusFilter = '',
  initialPanel = null,
  exploreMode: controlledExploreMode,
  onExploreModeChange,
}) => {
  const {user, watchlist, directLinks, upsertWatchlist} = useVault();
  const [internalExploreMode, setInternalExploreMode] = useState<ExploreMode>('anime');
  const exploreMode: ExploreMode = controlledExploreMode ?? internalExploreMode;
  const setExploreMode = useCallback(
    (mode: ExploreMode) => {
      setInternalExploreMode(mode);
      onExploreModeChange?.(mode);
    },
    [onExploreModeChange]
  );
  const prevExploreModeRef = useRef<ExploreMode>(exploreMode);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const searchSeqRef = useRef(0);
  const [searchFocused, setSearchFocused] = useState(false);

  // Anime filters
  const [genre, setGenre] = useState('');
  const [format, setFormat] = useState<MediaFormat | ''>('');
  const [status, setStatus] = useState<MediaStatus | ''>(initialStatusFilter);
  const [animeSort, setAnimeSort] = useState<
    'POPULARITY_DESC' | 'TRENDING_DESC' | 'SCORE_DESC' | 'START_DATE_DESC'
  >('TRENDING_DESC');

  // Cinema filters
  const [cinemaKind, setCinemaKind] = useState<CinemaKindFilter>('all');
  const [cinemaGenreId, setCinemaGenreId] = useState<number | ''>('');
  const [cinemaLanguage, setCinemaLanguage] = useState<CinemaLanguageFilter>('');
  const [cinemaSort, setCinemaSort] = useState<'trending' | 'popular' | 'top_rated' | 'newest'>(
    'trending'
  );
  const [exploreSubTab, setExploreSubTab] = useState<'catalog' | 'genres'>('catalog');
  const segPillRef = useRef<HTMLSpanElement | null>(null);
  const segMountedRef = useRef(false);
  useEffect(() => {
    if (!segMountedRef.current) {
      segMountedRef.current = true;
      return;
    }
    const el = segPillRef.current;
    if (!el) return;
    el.classList.remove('rx-tab-glide-stretch');
    void el.offsetWidth;
    el.classList.add('rx-tab-glide-stretch');
    const t = window.setTimeout(() => el.classList.remove('rx-tab-glide-stretch'), 260);
    return () => window.clearTimeout(t);
  }, [exploreSubTab]);
  const [unifiedScope, setUnifiedScope] = useState<'all' | 'anime' | 'movie' | 'tv' | 'kdrama'>('all');

  // Shared pagination & panels
  const [page, setPage] = useState(1);
  const [audioFilter, setAudioFilter] = useState<AudioFilterMode>('all');
  const dubCacheVersion = useDubCacheVersion();
  const [showAi, setShowAi] = useState(initialPanel === 'picks');
  const [showWallpapers, setShowWallpapers] = useState(initialPanel === 'wallpapers');
  const [showSeasonal, setShowSeasonal] = useState(false);
  const [combineSeasons, setCombineSeasons] = useState(false);
  const [seasonMode, setSeasonMode] = useState<'current' | 'next'>('current');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [discoverMenuPos, setDiscoverMenuPos] = useState<{top: number; right: number}>({
    top: 0,
    right: 12,
  });
  const discoverBtnRef = React.useRef<HTMLButtonElement | null>(null);
  const scopeTabsRowRef = React.useRef<HTMLDivElement | null>(null);
  const scopeTabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const [scopeUnderline, setScopeUnderline] = useState<{left: number; width: number; ready: boolean}>({
    left: 0,
    width: 0,
    ready: false,
  });
  const [displayPrefs, setDisplayPrefs] = useState<ExploreDisplayPrefs>(loadDisplayPrefs);

  type DiceFilter = 'ALL' | 'ANIME' | 'MANGA' | 'CINEMA' | 'SHORT';
  const [diceOpen, setDiceOpen] = useState(false);
  const [diceFilter, setDiceFilter] = useState<DiceFilter>('ALL');
  const [diceLoading, setDiceLoading] = useState(false);
  const [dicePick, setDicePick] = useState<AnimeMedia | null>(null);
  const [diceError, setDiceError] = useState('');
  const diceCacheRef = React.useRef<Partial<Record<DiceFilter, AnimeMedia[]>>>({});
  const diceResolvedRating = useResolvedImdbRating(
    dicePick,
    diceOpen && Boolean(dicePick) && !isMangaMedia(dicePick)
  );

  const seasonInfo = useMemo(() => getCurrentAndNextSeason(), []);

  const defaultSwrKey = buildExploreSwrKey({
    exploreMode: 'anime',
    query: '',
    status: initialStatusFilter,
    genre: '',
    format: '',
    animeSort: 'TRENDING_DESC',
    showSeasonal: false,
    seasonMode: 'current',
    cinemaKind: 'all',
    cinemaGenreId: '',
    cinemaSort: 'trending',
  });
  const [results, setResults] = useState<AnimeMedia[]>(
    () => loadExploreSwr(defaultSwrKey)?.items ?? []
  );
  const [matchedStudio, setMatchedStudio] = useState<string | null>(
    () => loadExploreSwr(defaultSwrKey)?.matchedStudio ?? null
  );
  const [loading, setLoading] = useState(() => !loadExploreSwr(defaultSwrKey)?.items?.length);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(() => (loadExploreSwr(defaultSwrKey)?.items?.length ?? 0) >= 24);
  const [retryTick, setRetryTick] = useState(0);
  const [error, setError] = useState('');
  const diceReqIdRef = React.useRef(0);

  const rollRandomPick = async (cat: DiceFilter, previousId?: number) => {
    const reqId = ++diceReqIdRef.current;
    setDiceFilter(cat);
    setDiceLoading(true);
    setDiceError('');
    try {
      let pool = diceCacheRef.current[cat];
      if (!pool || pool.length === 0) {
        if (cat === 'ANIME') {
          pool = await searchAnime({sort: 'POPULARITY_DESC', page: 1, perPage: 32});
        } else if (cat === 'MANGA') {
          pool = await searchManga({sort: 'POPULARITY_DESC', page: 1, perPage: 32});
        } else if (cat === 'CINEMA') {
          const res = await searchCinema({kind: 'all', sort: 'popular', page: 1});
          pool = res.items;
        } else if (cat === 'SHORT') {
          const animeList = await searchAnime({sort: 'POPULARITY_DESC', page: 1, perPage: 45});
          pool = animeList.filter((m) => (m.episodes ?? 0) > 0 && (m.episodes ?? 0) <= 13);
        } else {
          const [aRes, mRes, cRes] = await Promise.allSettled([
            searchAnime({sort: 'TRENDING_DESC', page: 1, perPage: 20}),
            searchManga({sort: 'TRENDING_DESC', page: 1, perPage: 20}),
            searchCinema({kind: 'all', sort: 'trending', page: 1}),
          ]);
          const combined: AnimeMedia[] = [
            ...results,
            ...(aRes.status === 'fulfilled' ? aRes.value : []),
            ...(mRes.status === 'fulfilled' ? mRes.value : []),
            ...(cRes.status === 'fulfilled' ? cRes.value.items : []),
          ];
          const seen = new Set<number>();
          pool = combined.filter((item) => {
            if (seen.has(item.id)) return false;
            seen.add(item.id);
            return true;
          });
        }
        if (reqId !== diceReqIdRef.current) return;
        diceCacheRef.current[cat] = pool;
      }

      if (reqId !== diceReqIdRef.current) return;
      const filteredPool = (pool ?? []).filter((item) =>
        displayPrefs.hideSaved ? !watchlist[item.id] : true
      );
      const candidates = filteredPool.length > 0 ? filteredPool : pool ?? [];
      if (candidates.length === 0) {
        setDicePick(null);
        setDiceError('No matching titles found for this category yet.');
        return;
      }
      const nonRepeat =
        previousId && candidates.length > 1
          ? candidates.filter((c) => c.id !== previousId)
          : candidates;
      const chosen = nonRepeat[Math.floor(Math.random() * nonRepeat.length)];
      setDicePick(chosen ?? null);
    } catch (err) {
      if (reqId !== diceReqIdRef.current) return;
      setDiceError(err instanceof Error ? err.message : 'Unable to roll random pick.');
    } finally {
      if (reqId === diceReqIdRef.current) {
        setDiceLoading(false);
      }
    }
  };

  const updateDisplayPrefs = (patch: Partial<ExploreDisplayPrefs>) => {
    setDisplayPrefs((prev) => {
      const next = {...prev, ...patch};
      try {
        localStorage.setItem(EXPLORE_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    const measure = () => {
      const row = scopeTabsRowRef.current;
      const activeBtn = scopeTabRefs.current[unifiedScope];
      if (!row || !activeBtn) return;
      const left = activeBtn.offsetLeft;
      const width = activeBtn.offsetWidth;
      setScopeUnderline((prev) =>
        prev.left === left && prev.width === width && prev.ready
          ? prev
          : {left, width, ready: true}
      );
    };
    measure();
    const row = scopeTabsRowRef.current;
    const ro = typeof ResizeObserver !== 'undefined' && row ? new ResizeObserver(measure) : null;
    if (ro && row) ro.observe(row);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [unifiedScope]);

  useEffect(() => {
    setStatus(initialStatusFilter);
  }, [initialStatusFilter]);

  useEffect(() => {
    if (initialPanel === 'picks') {
      setShowAi(true);
      setShowWallpapers(false);
      setShowSeasonal(false);
    } else if (initialPanel === 'wallpapers') {
      setShowWallpapers(true);
      setShowAi(false);
      setShowSeasonal(false);
    }
  }, [initialPanel]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      setPage(1);
      return;
    }
    if (trimmed.length < 2) {
      // Require 2+ chars for live search; keep existing results rendered without jitter
      return;
    }
    const t = setTimeout(() => {
      setDebouncedQuery(trimmed);
      setPage(1);
      addRecentSearch(trimmed);
      try {
        window.dispatchEvent(
          new CustomEvent('ryuxy:search-active', {detail: {active: true}})
        );
      } catch {
        // ignore
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [
    exploreMode,
    genre,
    format,
    status,
    animeSort,
    cinemaKind,
    cinemaGenreId,
    cinemaLanguage,
    cinemaSort,
    showSeasonal,
    seasonMode,
  ]);

  const exploreCacheKey = useMemo(
    () =>
      buildExploreSwrKey({
        exploreMode,
        query: debouncedQuery,
        status,
        genre,
        format,
        animeSort,
        showSeasonal,
        seasonMode,
        cinemaKind,
        cinemaGenreId,
        cinemaSort,
        cinemaLanguage,
      }),
    [
      exploreMode,
      debouncedQuery,
      cinemaKind,
      cinemaGenreId,
      cinemaLanguage,
      cinemaSort,
      status,
      genre,
      format,
      animeSort,
      showSeasonal,
      seasonMode,
    ]
  );

  useEffect(() => {
    let active = true;
    const reqSeq = ++searchSeqRef.current;
    const controller = new AbortController();
    const isSearching = Boolean(debouncedQuery.trim());
    const animePageSize = showSeasonal ? 24 : isSearching ? 20 : 24;
    const expectedPageSize = exploreMode === 'cinema' ? 20 : animePageSize;
    const cachedPage1 = page === 1 ? loadExploreSwr(exploreCacheKey) : null;
    const hasCachedPage1 = Boolean(cachedPage1?.items && cachedPage1.items.length > 0);
    const isStale = () => !active || controller.signal.aborted || searchSeqRef.current !== reqSeq;
    if (page === 1) {
      if (hasCachedPage1 && cachedPage1) {
        const deduped = dedupeAnimeResults(cachedPage1.items);
        setResults(deduped);
        setMatchedStudio(cachedPage1.matchedStudio ?? null);
        setHasMore(cachedPage1.items.length >= expectedPageSize);
        setLoading(false);
      } else {
        setMatchedStudio(null);
        setHasMore(false);
        setLoading(true);
      }
    } else {
      setLoadingMore(true);
    }
    setError('');

    if (exploreMode === 'cinema') {
      searchCinema({
        query: debouncedQuery,
        kind: cinemaKind,
        genreId: cinemaGenreId,
        language: cinemaLanguage,
        sort: cinemaSort,
        page,
        signal: controller.signal,
        onUpdate:
          page === 1
            ? (fresh) => {
                if (isStale() || fresh.items.length === 0) return;
                setResults(fresh.items);
                setMatchedStudio(fresh.matchedStudio ?? null);
                setHasMore(fresh.items.length >= 20);
                saveExploreSwr(exploreCacheKey, fresh.items, fresh.matchedStudio ?? null);
              }
            : undefined,
      })
        .then((res) => {
          if (isStale()) return;
          if (
            res.error &&
            !/signal is aborted|request cancelled/i.test(res.error) &&
            !hasCachedPage1
          ) {
            setError(res.error);
          }
          if (page === 1) {
            setMatchedStudio(res.matchedStudio ?? null);
            if (res.items.length > 0 || !hasCachedPage1) {
              setResults(res.items);
              setHasMore(res.items.length >= 20);
              if (res.items.length > 0) {
                saveExploreSwr(exploreCacheKey, res.items, res.matchedStudio ?? null);
              }
            }
          } else {
            setHasMore(res.items.length >= 20);
            setResults((prev) => {
              const seen = new Set(prev.map((m) => m.id));
              return [...prev, ...res.items.filter((m) => !seen.has(m.id))];
            });
          }
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : '';
          const name = err && typeof err === 'object' && 'name' in err ? String((err as {name?: unknown}).name || '') : '';
          if (
            !active ||
            controller.signal.aborted ||
            name === 'AbortError' ||
            /signal is aborted|the user aborted a request|request cancelled/i.test(msg)
          ) {
            return;
          }
          if (!hasCachedPage1) {
            setError(msg || 'Unable to load Cinema.');
          }
        })
        .finally(() => {
          if (active) {
            setLoading(false);
            setLoadingMore(false);
          }
        });
    } else {
      const perPage = isSearching ? 20 : 24;
      const handleFreshPage1 = (freshItems: AnimeMedia[], freshStudio?: string | null) => {
        if (isStale() || page !== 1 || freshItems.length === 0) return;
        const deduped = dedupeAnimeResults(freshItems);
        setResults(deduped);
        setHasMore(freshItems.length >= animePageSize);
        if (freshStudio !== undefined) {
          setMatchedStudio(freshStudio ?? null);
        }
        saveExploreSwr(exploreCacheKey, deduped, freshStudio ?? null);
      };

      const loader = showSeasonal
        ? fetchSeasonalAnime(
            seasonMode === 'current' ? seasonInfo.current.season : seasonInfo.next.season,
            seasonMode === 'current' ? seasonInfo.current.year : seasonInfo.next.year,
            page,
            24,
            controller.signal,
            page === 1 ? (fresh) => handleFreshPage1(fresh, null) : undefined
          ).then((items) => ({items, matchedStudio: null as string | null}))
        : searchAnimeWithMeta({
            search: debouncedQuery,
            genre,
            format,
            status,
            sort: animeSort,
            page,
            perPage,
            signal: controller.signal,
            onUpdate:
              page === 1
                ? (freshItems) => handleFreshPage1(freshItems, null)
                : undefined,
          });

      loader
        .then((res) => {
          if (isStale()) return;
          const items = dedupeAnimeResults(res.items);
          if (page === 1) {
            setMatchedStudio(res.matchedStudio ?? null);
            if (items.length > 0 || !hasCachedPage1) {
              setResults(items);
              setHasMore(res.items.length >= animePageSize);
              if (items.length > 0) {
                saveExploreSwr(exploreCacheKey, items, res.matchedStudio ?? null);
              }
            }
          } else {
            setHasMore(res.items.length >= animePageSize);
            setResults((prev) => dedupeAnimeResults([...prev, ...items]));
          }
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : '';
          const name = err && typeof err === 'object' && 'name' in err ? String((err as {name?: unknown}).name || '') : '';
          if (
            !active ||
            controller.signal.aborted ||
            name === 'AbortError' ||
            /signal is aborted|the user aborted a request|request cancelled/i.test(msg)
          ) {
            return;
          }
          if (!hasCachedPage1) {
            setError(msg || 'Unable to load Anime.');
          }
        })
        .finally(() => {
          if (active) {
            setLoading(false);
            setLoadingMore(false);
          }
        });
    }

    return () => {
      active = false;
      controller.abort(new DOMException('Explore query superseded', 'AbortError'));
    };
  }, [
    exploreCacheKey,
    exploreMode,
    debouncedQuery,
    genre,
    format,
    status,
    animeSort,
    cinemaKind,
    cinemaGenreId,
    cinemaLanguage,
    cinemaSort,
    page,
    showSeasonal,
    seasonMode,
    seasonInfo,
    retryTick,
  ]);

  const activeFilterCount =
    exploreMode === 'anime'
      ? [genre, format, status].filter(Boolean).length + (audioFilter !== 'all' ? 1 : 0)
      : [cinemaKind !== 'all' ? cinemaKind : '', cinemaGenreId, cinemaLanguage].filter(Boolean).length;

  const clearFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setGenre('');
    setFormat('');
    setStatus('');
    setAnimeSort('TRENDING_DESC');
    setCinemaKind('all');
    setCinemaGenreId('');
    setCinemaLanguage('');
    setCinemaSort('trending');
    setAudioFilter('all');
    setShowSeasonal(false);
    setCombineSeasons(false);
    setMatchedStudio(null);
    setPage(1);
  };

  const instantLocalHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [] as AnimeMedia[];
    const hits: AnimeMedia[] = [];
    for (const entry of Object.values(watchlist)) {
      const entryIsCinema = isCinemaMedia({id: entry.anilistId, type: entry.mediaType});
      const entryIsManga = isMangaMedia({type: entry.mediaType, format: entry.format});
      if (exploreMode === 'cinema' && !entryIsCinema) continue;
      if (exploreMode === 'anime' && (entryIsCinema || entryIsManga)) continue;
      if (!entry.title.toLowerCase().includes(q)) continue;
      if (displayPrefs.hideSaved) continue;
      hits.push({
        id: entry.anilistId,
        idMal: entry.malId ?? null,
        type: entry.mediaType || (exploreMode === 'cinema' ? 'CINEMA' : 'ANIME'),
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
        episodes: entry.totalEpisodes ?? null,
        chapters: null,
        volumes: null,
        duration: entry.runtimeMinutes ?? null,
        status: entry.mediaStatus ?? null,
        startDate: null,
        endDate: null,
        season: null,
        seasonYear: null,
        nextAiringEpisode: null,
      });
    }
    return hits;
  }, [query, watchlist, exploreMode, displayPrefs.hideSaved]);

  useEffect(() => {
    if (exploreMode !== 'anime' || (audioFilter !== 'eng_dub' && audioFilter !== 'hindi_dub')) {
      return;
    }
    for (const item of results.slice(0, 40)) {
      if (isCinemaMedia(item) || isMangaMedia(item) || isStrictlyUnreleasedMedia(item)) continue;
      if (getCachedDubInfoById(item.id)) continue;
      void fetchAnimeDubInfo(item);
    }
  }, [exploreMode, audioFilter, results]);

  const visibleResults = useMemo(() => {
    const mergedInput = results.length > 0 ? [...results, ...instantLocalHits] : instantLocalHits;
    const merged = dedupeMediaPreserveLibrary(mergedInput, watchlist);
    return merged.filter((m) => {
      if (displayPrefs.hideSaved && watchlist[m.id]) return false;
      if (exploreMode === 'anime' && audioFilter !== 'all') {
        const flags = getMediaAudioFlags(m, directLinks);
        if (!matchesAudioFilter(audioFilter, flags)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, instantLocalHits, displayPrefs.hideSaved, watchlist, exploreMode, audioFilter, directLinks, dubCacheVersion]);

  const gridClass =
    displayPrefs.density === 'detailed'
      ? 'grid grid-cols-1 md:grid-cols-2 md:gap-x-6'
      : displayPrefs.density === '3col'
      ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3'
      : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3';

  const isActiveSearch = debouncedQuery.trim().length >= 2;

  const hasAnyActiveFilter = Boolean(
    query.trim() ||
      activeFilterCount > 0 ||
      (exploreMode === 'anime' && audioFilter !== 'all') ||
      (exploreMode === 'cinema' && Boolean(cinemaLanguage)) ||
      showSeasonal ||
      combineSeasons ||
      (exploreMode === 'anime' ? animeSort !== 'TRENDING_DESC' : cinemaSort !== 'trending')
  );

  const searchInputRef = useRef<HTMLInputElement>(null);
  const blurSearchInput = useCallback(() => {
    searchInputRef.current?.blur();
  }, []);

  const [showScrollTop, setShowScrollTop] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 600);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!discoverOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDiscoverOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [discoverOpen]);

  useEffect(() => {
    if (prevExploreModeRef.current === exploreMode) return;
    prevExploreModeRef.current = exploreMode;
    setDiscoverOpen(false);
    setShowWallpapers(false);
    setMatchedStudio(null);
    if (exploreMode === 'cinema') {
      setShowSeasonal(false);
      setAudioFilter('all');
    }
  }, [exploreMode]);

  return (
    <div className="w-full max-w-full min-w-0 box-border space-y-2.5 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
      {/* Desktop Mode Switcher (mobile uses Pill 2 Explore dock: Anime · Manga · Cinema) */}
      <div className="hidden lg:flex items-center justify-between gap-2 pb-1">
        <div className="inline-flex items-center p-1 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] gap-1 max-w-full min-w-0">
          <button
            type="button"
            onClick={() => {
              setExploreMode('anime');
              setDiscoverOpen(false);
              setShowWallpapers(false);
              setMatchedStudio(null);
            }}
            className={`min-h-[34px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              exploreMode === 'anime'
                ? 'rx-pill-cta text-white'
                : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
            }`}
          >
            <Tv className="w-3.5 h-3.5" />
            <span>Anime</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setExploreMode('cinema');
              setDiscoverOpen(false);
              setShowSeasonal(false);
              setShowWallpapers(false);
              setAudioFilter('all');
              setMatchedStudio(null);
            }}
            className={`min-h-[34px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              exploreMode === 'cinema'
                ? 'rx-pill-cta text-white'
                : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
            }`}
          >
            <Clapperboard className="w-3.5 h-3.5" />
            <span>Cinema</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Customize Grid / Badges Sheet Trigger */}
          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            aria-pressed={customizeOpen || displayPrefs.hideSaved}
            className={`liquid-glass-pill min-h-[36px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              customizeOpen || displayPrefs.hideSaved ? 'is-active' : ''
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Customize</span>
          </button>
        </div>
      </div>

      {/* Row 1: Minimal Plain Text Tabs with GPU-Composited Sliding Underline */}
      <div className="w-full max-w-full min-w-0 box-border flex flex-col gap-3">
        <div
          className="relative border-b border-[var(--rx-border)]"
        >
          <div
            ref={scopeTabsRowRef}
            role="tablist"
            aria-label="Explore category"
            className="rx-momentum-x relative w-full max-w-full min-w-0 flex items-center gap-5 overflow-x-auto no-scrollbar flex-nowrap"
          >
            {(
              [
                {id: 'all', label: 'All'},
                {id: 'anime', label: 'Anime'},
                {id: 'movie', label: 'Movies'},
                {id: 'tv', label: 'TV'},
                {id: 'kdrama', label: 'K-Drama'},
              ] as const
            ).map((chip) => {
              const active = unifiedScope === chip.id;
              return (
                <button
                  key={chip.id}
                  ref={(el) => {
                    scopeTabRefs.current[chip.id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setUnifiedScope(chip.id);
                    setShowSeasonal(false);
                    setShowWallpapers(false);
                    setMatchedStudio(null);
                    if (chip.id === 'all' || chip.id === 'anime') {
                      setExploreMode('anime');
                      setCinemaKind('all');
                    } else {
                      setExploreMode('cinema');
                      setCinemaKind(chip.id);
                      if (genre === 'Mecha' || genre === 'Slice of Life') {
                        setGenre('');
                        setCinemaGenreId('');
                      }
                    }
                    setExploreSubTab('catalog');
                  }}
                  className={`relative pb-2.5 pt-1 text-[14px] whitespace-nowrap shrink-0 transition-colors cursor-pointer bg-transparent border-0 ${
                    active
                      ? 'font-bold text-[var(--rx-text)]'
                      : 'font-medium text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-[2.5px] rounded-full bg-[var(--rx-accent)]"
              style={{
                width: `${scopeUnderline.width}px`,
                transform: `translate3d(${scopeUnderline.left}px, 0, 0)`,
                opacity: scopeUnderline.ready ? 1 : 0,
                transition: scopeUnderline.ready
                  ? 'transform 280ms cubic-bezier(0.34, 1.32, 0.64, 1), width 260ms cubic-bezier(0.34, 1.32, 0.64, 1), opacity 160ms ease'
                  : 'none',
                willChange: 'transform, width',
              }}
            />
          </div>
        </div>

        {/* Row 2: Muted Frosted Catalog | Genres toggle (left) + EXACTLY 3 calm controls on Catalog ONLY */}
        <div className="w-full max-w-full min-w-0 box-border flex items-center justify-between gap-2 pb-1">
          <div className="relative inline-flex p-0.5 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] shrink-0">
            <span
              ref={segPillRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-[var(--glass-active-lens-bg)] border border-[var(--rx-border)] shadow-sm transition-transform duration-[260ms] ease-[cubic-bezier(0.34,1.32,0.64,1)]"
              style={{
                transform:
                  exploreSubTab === 'genres'
                    ? 'translate3d(100%, 0, 0)'
                    : 'translate3d(0%, 0, 0)',
              }}
            />
            {(
              [
                {id: 'catalog', label: 'Catalog'},
                {id: 'genres', label: 'Genres'},
              ] as const
            ).map((tab) => {
              const active = exploreSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setExploreSubTab(tab.id)}
                  className={`relative z-10 min-w-[68px] min-h-[30px] px-3.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--rx-text)]'
                      : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {exploreSubTab === 'catalog' && (
            <div className="flex items-center gap-1.5 shrink-0">
              {exploreMode === 'anime' ? (
                <ObsidianSortSelect
                  value={
                    showSeasonal
                      ? 'SEASONAL'
                      : status === 'NOT_YET_RELEASED' && animeSort === 'POPULARITY_DESC'
                      ? 'UPCOMING'
                      : animeSort
                  }
                  options={ANIME_MODE_OPTIONS.map((opt) => ({value: opt.value, label: opt.label}))}
                  ariaLabel="Sort anime"
                  align="right"
                  onChange={(val) => {
                    if (val === 'SEASONAL') {
                      setShowSeasonal(true);
                      setShowAi(false);
                      setShowWallpapers(false);
                      return;
                    }
                    setShowSeasonal(false);
                    if (val === 'UPCOMING') {
                      setStatus('NOT_YET_RELEASED');
                      setAnimeSort('POPULARITY_DESC');
                      return;
                    }
                    if (status === 'NOT_YET_RELEASED') {
                      setStatus('');
                    }
                    setAnimeSort(val as typeof animeSort);
                  }}
                />
              ) : (
                <ObsidianSortSelect
                  value={cinemaSort}
                  options={CINEMA_SORT_OPTIONS.map((opt) => ({value: opt.value, label: opt.label}))}
                  ariaLabel="Sort cinema"
                  align="right"
                  onChange={(val) => setCinemaSort(val as typeof cinemaSort)}
                />
              )}

              <button
                type="button"
                onClick={() => setFiltersOpen(true)}
                aria-label="Filters"
                aria-pressed={activeFilterCount > 0}
                className={`liquid-glass-pill relative w-[34px] h-[34px] rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.95] transition-transform ${
                  activeFilterCount > 0 ? 'is-active' : ''
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                {activeFilterCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-[var(--rx-accent)] absolute top-1 right-1 ring-2 ring-[var(--bg-base)]"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => setCustomizeOpen(true)}
                aria-label="Customize Display & Badges"
                aria-pressed={customizeOpen || displayPrefs.hideSaved}
                className={`liquid-glass-pill w-[34px] h-[34px] rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.95] transition-transform ${
                  customizeOpen || displayPrefs.hideSaved ? 'is-active' : ''
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Slim Inline Active Genre Chip (← Mystery ×) */}
      {exploreSubTab === 'catalog' && (genre || cinemaGenreId !== '') && (
        <div className="flex items-center gap-2 pt-0.5">
          <div className="inline-flex items-center gap-1 h-[30px] pl-2.5 pr-1 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text)] text-xs font-semibold">
            <button
              type="button"
              onClick={() => setExploreSubTab('genres')}
              className="inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
              aria-label="Back to all genres"
            >
              <span>&larr;</span>
              <span className="truncate max-w-[160px]">
                {exploreMode === 'cinema'
                  ? genre || TMDB_GENRES.find((g) => g.id === cinemaGenreId)?.name || 'Genre'
                  : genre}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setGenre('');
                setCinemaGenreId('');
              }}
              aria-label="Clear genre filter"
              className="w-5 h-5 rounded-full inline-flex items-center justify-center hover:bg-black/15 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}


      {/* Discover Popover (AI Picks vs Random Pick) */}
      {discoverOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[95]"
              aria-hidden="true"
              onClick={() => setDiscoverOpen(false)}
            />
            <div
              role="menu"
              aria-label="Discovery tools"
              style={{top: discoverMenuPos.top, right: discoverMenuPos.right}}
              className="fixed z-[96] w-60 rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-1.5 shadow-2xl space-y-1"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setShowAi((v) => !v);
                  setShowWallpapers(false);
                  setDiscoverOpen(false);
                }}
                className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors ${
                  showAi
                    ? 'bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)]'
                    : 'hover:bg-[var(--rx-bg)] text-[var(--rx-text)]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--rx-secondary)] shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold">AI Picks</span>
                    <span className="block text-[10px] text-[var(--rx-text-muted)]">
                      Tailored gems from your vault
                    </span>
                  </span>
                </span>
                {showAi && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDiscoverOpen(false);
                  setDiceOpen(true);
                  void rollRandomPick(diceFilter);
                }}
                className="w-full px-3 py-2 rounded-xl text-left flex items-center gap-2 hover:bg-[var(--rx-bg)] text-[var(--rx-text)] transition-colors"
              >
                <Dices className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold">Random Pick</span>
                  <span className="block text-[10px] text-[var(--rx-text-muted)]">
                    Roll the dice for a surprise
                  </span>
                </span>
              </button>
            </div>
          </>,
          document.body
        )}

      {showWallpapers && <WallpaperFinderPanel />}
      {showAi && <AIRecommenderPanel onSelectMedia={onSelectAnime} />}

      {exploreMode === 'anime' && showSeasonal && (
        <div className="rx-glass-card w-full max-w-full min-w-0 box-border rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Calendar className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
            <span className="font-display text-sm font-semibold text-[var(--rx-text)] truncate">
              Seasonal Anime Chart
            </span>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] max-w-full min-w-0 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSeasonMode('current')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                seasonMode === 'current'
                  ? 'rx-pill-cta text-white'
                  : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
              }`}
            >
              This Season · {seasonInfo.current.label}
            </button>
            <button
              type="button"
              onClick={() => setSeasonMode('next')}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                seasonMode === 'next'
                  ? 'bg-[var(--rx-secondary)] text-white'
                  : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
              }`}
            >
              Next Season · {seasonInfo.next.label}
            </button>
          </div>
        </div>
      )}

      {matchedStudio && !loading && (
        <div className="w-full max-w-full min-w-0 box-border flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)]">
          <div className="inline-flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] shrink-0">
              <Building2 className="w-3.5 h-3.5" />
              <span>Studio: {matchedStudio}</span>
            </span>
            <span className="text-xs text-[var(--rx-text-muted)] truncate">
              Showing studio catalog releases &amp; productions
            </span>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="text-[11px] font-semibold text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] shrink-0"
          >
            Clear
          </button>
        </div>
      )}

      {/* Genres Visual Grid OR Results Grid */}
      {exploreSubTab === 'genres' ? (
        <ExploreGenresGrid
          mediaScope={unifiedScope}
          onSelectGenre={(card: ExploreGenreCard) => {
            setGenre(card.name);
            setCinemaGenreId(card.tmdbId);
            setPage(1);
            setExploreSubTab('catalog');
          }}
        />
      ) : loading && !(debouncedQuery.trim() && results.length > 0) ? (
        <div className="space-y-4">
          {instantLocalHits.length > 0 && (
            <>
              <div className="flex items-center justify-between gap-2 px-1">
                <RyuxyLoader variant="compact" caption="Scanning archives…" />
                <span className="text-[11px] font-medium text-slate-400">
                  {instantLocalHits.length} in your vault
                </span>
              </div>
              <div
                className={gridClass}
                onTouchStart={blurSearchInput}
                onScroll={blurSearchInput}
              >
                {instantLocalHits.map((media) => (
                  <AnimeCard
                    key={`local-${media.id}`}
                    anime={media}
                    onSelect={onSelectAnime}
                    density={displayPrefs.density}
                    badgePrefs={displayPrefs}
                  />
                ))}
              </div>
            </>
          )}
          <MiniSkeletonLoader
            label={debouncedQuery.trim() ? 'Scanning archives…' : 'Loading catalog…'}
            size={92}
          />
        </div>
      ) : error ? (
        <div className="rx-glass-card rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm text-[var(--rx-text-muted)]">{error}</p>
          <button
            onClick={() => {
              setError('');
              setPage(1);
              setRetryTick((t) => t + 1);
            }}
            className="rx-pill-cta min-h-[44px] px-5 rounded-xl text-sm font-medium text-white"
          >
            Retry Search
          </button>
        </div>
      ) : visibleResults.length === 0 ? (
        <div className="rx-glass-card rounded-2xl p-10 text-center space-y-2">
          <h3 className="font-display text-base font-semibold text-[var(--rx-text)]">
            {exploreMode === 'anime' && audioFilter !== 'all'
              ? `No verified ${
                  audioFilter === 'eng_dub'
                    ? 'Eng Dub'
                    : audioFilter === 'hindi_dub'
                    ? 'Hindi Dub'
                    : 'Sub'
                } anime in current results`
              : exploreMode === 'cinema' && cinemaLanguage
              ? `No ${
                  CINEMA_LANGUAGE_OPTIONS.find((o) => o.value === cinemaLanguage)?.label || cinemaLanguage
                } cinema titles found`
              : `No matching ${exploreMode === 'cinema' ? 'cinema titles' : 'anime'} found`}
          </h3>
          <p className="text-xs text-[var(--rx-text-muted)]">
            {exploreMode === 'anime' && audioFilter !== 'all'
              ? 'Try switching audio back to All or refine your search.'
              : exploreMode === 'cinema' && cinemaLanguage
              ? 'Try switching language back to All or clearing filters.'
              : 'Try clearing filters or turning off “Hide Titles Already in My List”.'}
          </p>
        </div>
      ) : (
        <>
          <div
            key={`${unifiedScope}-${exploreSubTab}-${debouncedQuery}`}
            className={`${gridClass} rx-poster-grid-in`}
            onTouchStart={blurSearchInput}
            onScroll={blurSearchInput}
          >
            {exploreMode === 'anime' && combineSeasons && !debouncedQuery.trim()
              ? groupUnifiedFranchises(visibleResults).map((group) => (
                  <AnimeCard
                    key={group.primaryMedia.id}
                    anime={group.primaryMedia}
                    onSelect={onSelectAnime}
                    density={displayPrefs.density}
                    badgePrefs={displayPrefs}
                    seasonsCount={group.seasonCount}
                  />
                ))
              : visibleResults.map((media) => (
                  <AnimeCard
                    key={media.id}
                    anime={media}
                    onSelect={onSelectAnime}
                    density={displayPrefs.density}
                    badgePrefs={displayPrefs}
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
                {loadingMore ? 'Loading more...' : 'Load More'}
              </button>
            </div>
          )}
        </>
      )}

      {/* Customize Display Sheet (Unified Flush Obsidian Bottom Sheet) */}
      <ObsidianBottomSheet
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Display & Badges"
        ariaLabel="Customize Explore display"
      >
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Layout
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {id: '2col', label: '2-Col'},
                {id: '3col', label: '3-Col'},
                {id: 'detailed', label: 'Detail'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateDisplayPrefs({density: opt.id})}
                className={`min-h-[38px] rounded-full text-xs font-semibold transition-colors ${
                  displayPrefs.density === opt.id
                    ? 'rx-theme-active-pill'
                    : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
          {(
            [
              {key: 'showImdb', label: 'IMDb Rating Badges'},
              {key: 'showSeasons', label: 'Seasons Count Pill'},
              {key: 'showAudio', label: 'Audio (Sub / Eng / Hindi)'},
              {key: 'hideSaved', label: 'Hide Titles Already in My List'},
            ] as const
          ).map((item) => {
            const checked = Boolean(displayPrefs[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={checked}
                onClick={() => updateDisplayPrefs({[item.key]: !checked})}
                className="w-full flex items-center justify-between gap-3 py-3.5 text-left"
              >
                <span className="text-[13.5px] font-medium text-zinc-100 flex items-center gap-2">
                  {item.key === 'hideSaved' && (
                    <EyeOff className="w-4 h-4 text-zinc-400 shrink-0" />
                  )}
                  {item.label}
                </span>
                <span
                  className="rx-switch-track relative box-border w-[42px] h-[24px] rounded-full p-[2px] transition-colors shrink-0 border"
                  style={{
                    backgroundColor: checked ? 'var(--rx-accent)' : 'rgba(148,163,184,0.32)',
                    borderColor: checked ? 'var(--rx-accent)' : 'rgba(148,163,184,0.45)',
                  }}
                >
                  <span
                    className={`rx-switch-knob block w-[18px] h-[18px] rounded-full bg-white shadow-sm ${
                      checked ? 'rx-switch-knob-on' : 'rx-switch-knob-off'
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Explore Tools
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setCustomizeOpen(false);
                setShowAi((v) => !v);
                setShowWallpapers(false);
              }}
              className={`min-h-[38px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                showAi
                  ? 'rx-theme-active-pill'
                  : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">AI Picks</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomizeOpen(false);
                setDiceOpen(true);
                void rollRandomPick(diceFilter);
              }}
              className="min-h-[38px] px-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.10] text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Dices className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Random</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomizeOpen(false);
                window.dispatchEvent(new CustomEvent('ryuxy:open-wallpaper-modal'));
              }}
              className="min-h-[38px] px-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.10] text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Wallpapers</span>
            </button>
          </div>
        </div>
      </ObsidianBottomSheet>

      {/* Filters Bottom Sheet (Unified Flush Obsidian Bottom Sheet) */}
      <ObsidianBottomSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={
          <>
            <Filter className="w-4 h-4 text-zinc-300 shrink-0" />
            <span>{exploreMode === 'cinema' ? 'Cinema Filters' : 'Anime Filters'}</span>
          </>
        }
        ariaLabel="Explore filters"
        footer={
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-[42px] px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.10] text-xs font-semibold text-zinc-300"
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
        {exploreMode === 'anime' ? (
          <>
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Format
              </div>
              <div className="flex flex-wrap gap-2">
                {FORMAT_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setFormat(opt.value)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors ${
                      format === opt.value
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
                Status
              </div>
              <div className="flex flex-wrap gap-2">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setStatus(opt.value)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors ${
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

            <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Audio / Language
              </div>
              <AudioFilterPills
                value={audioFilter}
                onChange={setAudioFilter}
                compact
                ariaLabel="Filter anime by verified audio language"
              />
            </div>
          </>
        ) : (
          <>
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Category
              </div>
              <div className="flex flex-wrap gap-2">
                {CINEMA_KIND_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCinemaKind(opt.value)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors ${
                      cinemaKind === opt.value
                        ? 'rx-theme-active-pill'
                        : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Language
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter cinema by original language">
                {CINEMA_LANGUAGE_OPTIONS.map((opt) => {
                  const active = cinemaLanguage === opt.value;
                  return (
                    <button
                      key={opt.value || 'all'}
                      type="button"
                      onClick={() => setCinemaLanguage(opt.value)}
                      className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors ${
                        active
                          ? 'rx-theme-active-pill'
                          : 'bg-white/[0.06] hover:bg-white/[0.10] text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </ObsidianBottomSheet>

      {/* Random Pick (Dice) Modal (Portal z-[100]) */}
      {diceOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setDiceOpen(false)}
            className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Random Pick"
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
                      Random Pick
                    </h3>
                    <p className="text-[11px] text-[var(--rx-text-muted)]">
                      Let fate choose your next binge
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

              <div className="w-full max-w-full min-w-0 box-border flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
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
                    onClick={() => void rollRandomPick(chip.id)}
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

              {diceLoading ? (
                <div className="py-12 flex items-center justify-center">
                  <LiquidGlassLoader label="Rolling the Ryuxy dice…" variant="bar" />
                </div>
              ) : diceError ? (
                <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-center space-y-2">
                  <p className="text-xs text-rose-300">{diceError}</p>
                </div>
              ) : dicePick ? (
                <div className="rounded-2xl bg-[var(--rx-bg)] border border-[var(--rx-border)] p-3.5 flex gap-3.5">
                  <div className="w-24 aspect-[2/3] rounded-xl overflow-hidden bg-white/5 shrink-0 border border-white/10 ring-1 ring-inset ring-white/[0.08]">
                    {(dicePick.coverImage?.extraLarge || dicePick.coverImage?.large) && (
                      <img
                        src={dicePick.coverImage?.extraLarge || dicePick.coverImage?.large || ''}
                        alt={dicePick.title?.english || dicePick.title?.romaji || 'Cover'}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-[10px] font-bold uppercase">
                        {isCinemaMedia(dicePick)
                          ? 'Cinema'
                          : isMangaMedia(dicePick)
                          ? 'Manga'
                          : dicePick.format || 'Anime'}
                      </span>
                      {dicePick.episodes ? (
                        <span className="text-[11px] font-mono tabular-nums text-[var(--rx-text-muted)]">
                          {dicePick.episodes} eps
                        </span>
                      ) : dicePick.chapters ? (
                        <span className="text-[11px] font-mono tabular-nums text-[var(--rx-text-muted)]">
                          {dicePick.chapters} ch
                        </span>
                      ) : null}
                      {diceResolvedRating && diceResolvedRating.source !== 'tmdb' ? (
                        <span className="text-[11px] font-semibold font-mono tabular-nums text-amber-300">
                          ★ {diceResolvedRating.rating.toFixed(1)}
                          {diceResolvedRating.source === 'imdb' ? ' IMDb' : ''}
                        </span>
                      ) : isMangaMedia(dicePick) && dicePick.averageScore ? (
                        <span className="text-[11px] font-semibold text-amber-300">
                          ★ {(dicePick.averageScore / 10).toFixed(1)}
                        </span>
                      ) : null}
                    </div>

                    <h4 className="font-display text-sm sm:text-base font-bold text-[var(--rx-text)] line-clamp-2">
                      {dicePick.title?.english || dicePick.title?.romaji || 'Untitled'}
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
              ) : null}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={diceLoading}
                  onClick={() => void rollRandomPick(diceFilter, dicePick?.id)}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Dices className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <span>Spin Again</span>
                </button>
                <button
                  type="button"
                  disabled={!dicePick || diceLoading}
                  onClick={() => {
                    if (!dicePick) return;
                    const chosen = dicePick;
                    if (user) {
                      void upsertWatchlist(chosen, {status: 'watching'});
                    }
                    setDiceOpen(false);
                    onSelectAnime(chosen);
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
      <ScrollTopPill
        visible={showScrollTop}
        onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}
      />
    </div>
  );
};
