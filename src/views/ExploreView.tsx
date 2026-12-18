import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowUp,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  Clapperboard,
  Dices,
  EyeOff,
  Filter,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Loader2,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import {AIRecommenderPanel} from '../components/AIRecommenderPanel';
import {AnimeCard, CardBadgePrefs} from '../components/AnimeCard';
import {PosterGridSkeleton} from '../components/MediaPosterImage';
import {RecentSearchesDropdown} from '../components/RecentSearchesDropdown';
import {RyuxyLoader} from '../components/RyuxyLoader';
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
import {buildExploreSwrKey} from '../services/exploreHelpers';
import {inferLocalDubMetadata} from '../services/dubMetadata';
import {dedupeMediaPreserveLibrary} from '../services/mediaUtils';
import {deriveLinkAudioTracks} from '../services/sheets';
import {SWR_DEFAULT_TTL_MS} from '../services/swrCache';
import {TMDB_GENRES, isCinemaMedia, searchCinema} from '../services/tmdb';
import {AnimeMedia, MediaFormat, MediaStatus} from '../types/anime';

interface ExploreViewProps {
  onSelectAnime: (anime: AnimeMedia) => void;
  initialStatusFilter?: MediaStatus | '';
  initialPanel?: 'picks' | 'wallpapers' | null;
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
}) => {
  const {user, watchlist, directLinks, upsertWatchlist} = useVault();
  const [exploreMode, setExploreMode] = useState<ExploreMode>('anime');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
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
  const [cinemaSort, setCinemaSort] = useState<'trending' | 'popular' | 'top_rated' | 'newest'>(
    'trending'
  );

  // Shared pagination & panels
  const [page, setPage] = useState(1);
  const [hindiDubOnly, setHindiDubOnly] = useState(false);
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
    if (trimmed.length < 3) {
      // Require 3+ chars for live search; keep existing results rendered without jitter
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
    }, 200);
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
      }),
    [
      exploreMode,
      debouncedQuery,
      cinemaKind,
      cinemaGenreId,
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
    const controller = new AbortController();
    const isSearching = Boolean(debouncedQuery.trim());
    const animePageSize = showSeasonal ? 24 : isSearching ? 20 : 24;
    const expectedPageSize = exploreMode === 'cinema' ? 20 : animePageSize;
    const cachedPage1 = page === 1 ? loadExploreSwr(exploreCacheKey) : null;
    const hasCachedPage1 = Boolean(cachedPage1?.items && cachedPage1.items.length > 0);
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
        sort: cinemaSort,
        page,
        signal: controller.signal,
        onUpdate:
          page === 1
            ? (fresh) => {
                if (!active || controller.signal.aborted || fresh.items.length === 0) return;
                setResults(fresh.items);
                setMatchedStudio(fresh.matchedStudio ?? null);
                setHasMore(fresh.items.length >= 20);
                saveExploreSwr(exploreCacheKey, fresh.items, fresh.matchedStudio ?? null);
              }
            : undefined,
      })
        .then((res) => {
          if (!active || controller.signal.aborted) return;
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
        if (!active || controller.signal.aborted || page !== 1 || freshItems.length === 0) return;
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
          if (!active || controller.signal.aborted) return;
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
    cinemaSort,
    page,
    showSeasonal,
    seasonMode,
    seasonInfo,
    retryTick,
  ]);

  const activeFilterCount =
    exploreMode === 'anime'
      ? [genre, format, status].filter(Boolean).length
      : [cinemaKind !== 'all' ? cinemaKind : '', cinemaGenreId].filter(Boolean).length;

  const clearFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setGenre('');
    setFormat('');
    setStatus('');
    setAnimeSort('TRENDING_DESC');
    setCinemaKind('all');
    setCinemaGenreId('');
    setCinemaSort('trending');
    setHindiDubOnly(false);
    setShowSeasonal(false);
    setCombineSeasons(false);
    setMatchedStudio(null);
    setPage(1);
  };

  const hindiTitleIdSet = useMemo(() => {
    const set = new Set<number>();
    for (const l of directLinks) {
      if (l.platformType === 'website') continue;
      const tracks = deriveLinkAudioTracks(l);
      if (l.languageCategory === 'hindi_dub' || tracks.includes('hindi_dub')) {
        if (l.targetAnilistId) set.add(l.targetAnilistId);
        if (l.anilistId) set.add(l.anilistId);
      }
    }
    return set;
  }, [directLinks]);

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

  const visibleResults = useMemo(() => {
    const mergedInput = results.length > 0 ? [...results, ...instantLocalHits] : instantLocalHits;
    const merged = dedupeMediaPreserveLibrary(mergedInput, watchlist);
    return merged.filter((m) => {
      if (displayPrefs.hideSaved && watchlist[m.id]) return false;
      if (hindiDubOnly) {
        if (hindiTitleIdSet.has(m.id)) return true;
        if (!isCinemaMedia(m) && inferLocalDubMetadata(m, m.episodes ?? 0).hasHindiDub) {
          return true;
        }
        return false;
      }
      return true;
    });
  }, [results, instantLocalHits, displayPrefs.hideSaved, watchlist, hindiDubOnly, hindiTitleIdSet]);

  const gridClass =
    displayPrefs.density === 'detailed'
      ? 'grid grid-cols-1 md:grid-cols-2 gap-2.5'
      : displayPrefs.density === '3col'
      ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3'
      : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3';

  const isActiveSearch = debouncedQuery.trim().length >= 3;

  const hasAnyActiveFilter = Boolean(
    query.trim() ||
      activeFilterCount > 0 ||
      hindiDubOnly ||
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
      setShowScrollTop(window.scrollY > 360);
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

  return (
    <div className="w-full max-w-full min-w-0 box-border space-y-2.5 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
      {/* Sticky Top Mode Switcher: Anime | Cinema + Customize (flush opaque surface, zero bleed-through) */}
      <div className="sticky top-[calc(3rem+max(env(safe-area-inset-top,2.25rem),2.25rem))] lg:top-0 z-30 -mx-3 px-3 sm:-mx-6 sm:px-6 -mt-3 pt-1.5 pb-1.5 max-w-[100vw] min-w-0 box-border bg-[var(--rx-bg)] border-b border-[var(--rx-border)] shadow-sm flex flex-wrap items-center justify-between gap-2">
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
              setHindiDubOnly(false);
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
            className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              customizeOpen || displayPrefs.hideSaved
                ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)] text-[var(--rx-accent-text)]'
                : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Customize</span>
          </button>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative w-full max-w-full min-w-0 box-border">
        <Search className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (showSeasonal) setShowSeasonal(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              if (query.trim().length >= 2) {
                addRecentSearch(query);
                setDebouncedQuery(query.trim());
                setPage(1);
              }
              setSearchFocused(false);
              searchInputRef.current?.blur();
            }
          }}
          placeholder={
            exploreMode === 'cinema'
              ? 'Search movies, TV series, K-dramas, Marvel, A24...'
              : 'Search anime, movies, studios (MAPPA, ufotable)...'
          }
          className="w-full min-h-[40px] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] pl-10 pr-10 text-sm text-[var(--rx-text)] placeholder:text-[var(--rx-text-muted)] focus:outline-none focus:border-[var(--rx-accent)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDebouncedQuery('');
              setMatchedStudio(null);
              setPage(1);
            }}
            aria-label="Clear search"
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
            searchInputRef.current?.blur();
          }}
        />
      </div>

      {/* Compact Ergonomic Filter Bar */}
      <div className="w-full max-w-full min-w-0 box-border flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap pb-0.5">
        <div className="relative inline-flex items-center rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] px-2.5 py-1.5 min-h-[34px] shrink-0">
          {exploreMode === 'anime' ? (
            <select
              value={
                showSeasonal
                  ? 'SEASONAL'
                  : status === 'NOT_YET_RELEASED' && animeSort === 'POPULARITY_DESC'
                  ? 'UPCOMING'
                  : animeSort
              }
              onChange={(e) => {
                const val = e.target.value;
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
              aria-label="Sort anime"
              className="appearance-none bg-transparent pr-4 text-xs font-semibold text-[var(--rx-text)] focus:outline-none cursor-pointer"
            >
              {ANIME_MODE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[var(--rx-surface)] text-[var(--rx-text)]">
                  {opt.label}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={cinemaSort}
              onChange={(e) => setCinemaSort(e.target.value as typeof cinemaSort)}
              aria-label="Sort cinema"
              className="appearance-none bg-transparent pr-4 text-xs font-semibold text-[var(--rx-text)] focus:outline-none cursor-pointer"
            >
              {CINEMA_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[var(--rx-surface)] text-[var(--rx-text)]">
                  {opt.label}
                </option>
              ))}
            </select>
          )}
          <ChevronDown className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
        </div>

        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          className={`min-h-[34px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
            activeFilterCount > 0
              ? 'rx-pill-cta border-transparent text-white'
              : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)] hover:border-[var(--rx-accent)]/60'
          }`}
        >
          <Filter className="w-3 h-3" />
          <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
        </button>

        {exploreMode === 'anime' ? (
          <>
            {!isActiveSearch && (
              <button
                type="button"
                onClick={() => setCombineSeasons((v) => !v)}
                className={`min-h-[34px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  combineSeasons
                    ? 'rx-pill-cta border-transparent text-white'
                    : 'bg-[var(--rx-surface)] border-[var(--rx-border)] hover:border-[var(--rx-accent)]/60 text-[var(--rx-text)]'
                }`}
              >
                <Layers className="w-3 h-3 text-[var(--rx-secondary)]" />
                <span>Combine</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setHindiDubOnly((v) => !v)}
              className={`min-h-[34px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                hindiDubOnly
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                  : 'bg-[var(--rx-surface)] border-[var(--rx-border)] hover:border-amber-400/50 text-[var(--rx-text)]'
              }`}
            >
              <span className="text-[10px] font-extrabold text-amber-400">HI</span>
              <span>Dub</span>
            </button>

            {!isActiveSearch && (
              <button
                ref={discoverBtnRef}
                type="button"
                aria-expanded={discoverOpen}
                aria-haspopup="menu"
                onClick={() => {
                  if (discoverBtnRef.current && typeof window !== 'undefined') {
                    const rect = discoverBtnRef.current.getBoundingClientRect();
                    setDiscoverMenuPos({
                      top: Math.min(rect.bottom + 6, window.innerHeight - 160),
                      right: Math.max(12, window.innerWidth - rect.right),
                    });
                  }
                  setDiscoverOpen((v) => !v);
                }}
                className={`min-h-[34px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                  showAi || discoverOpen
                    ? 'rx-pill-cta border-transparent text-white'
                    : 'bg-[var(--rx-surface)] border-[var(--rx-border)] hover:border-[var(--rx-accent)]/60 text-[var(--rx-text)]'
                }`}
              >
                <Sparkles className="w-3 h-3 text-[var(--rx-secondary)]" />
                <span>Discover</span>
              </button>
            )}
          </>
        ) : (
          CINEMA_KIND_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setCinemaKind(opt.value)}
              className={`min-h-[34px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                cinemaKind === opt.value
                  ? 'rx-pill-cta border-transparent text-white'
                  : 'bg-[var(--rx-surface)] border-[var(--rx-border)] text-[var(--rx-text)]'
              }`}
            >
              {opt.shortLabel}
            </button>
          ))
        )}

        {hasAnyActiveFilter && (
          <button
            type="button"
            onClick={clearFilters}
            className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] hover:border-[var(--rx-accent)]/60 text-xs font-semibold text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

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
        <div className="w-full max-w-full min-w-0 box-border flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-accent)]/35">
          <div className="inline-flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-xs font-semibold text-[var(--rx-accent-text)] shrink-0">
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

      {/* Results Grid */}
      {loading ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <RyuxyLoader
              variant="compact"
              caption={debouncedQuery.trim() ? 'Scanning archives…' : 'Loading catalog…'}
            />
            {instantLocalHits.length > 0 && (
              <span className="text-[11px] font-medium text-slate-400">
                {instantLocalHits.length} in your vault
              </span>
            )}
          </div>
          {instantLocalHits.length > 0 && (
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
          )}
          <PosterGridSkeleton
            count={instantLocalHits.length > 0 ? 6 : 12}
            density={displayPrefs.density}
            gridClass={gridClass}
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
            No matching {exploreMode === 'cinema' ? 'cinema titles' : 'anime'} found
          </h3>
          <p className="text-xs text-[var(--rx-text-muted)]">
            Try clearing filters or turning off “Hide Titles Already in My List”.
          </p>
        </div>
      ) : (
        <>
          <div
            className={gridClass}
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

      {/* Customize Display Sheet (Portal z-[100]) */}
      {customizeOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setCustomizeOpen(false)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Customize Explore display"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-bold text-[var(--rx-text)]">
                  Display &amp; Badges
                </span>
                <button
                  type="button"
                  onClick={() => setCustomizeOpen(false)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-[var(--rx-bg)] flex items-center justify-center text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[var(--rx-text-muted)]">Layout</div>
                <div className="grid grid-cols-3 gap-1.5">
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
                      className={`min-h-[36px] rounded-xl text-xs font-semibold border ${
                        displayPrefs.density === opt.id
                          ? 'rx-pill-cta border-transparent text-white'
                          : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text-muted)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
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
                      onClick={() => updateDisplayPrefs({[item.key]: !checked})}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] text-left"
                    >
                      <span className="text-xs font-medium text-[var(--rx-text)] flex items-center gap-1.5">
                        {item.key === 'hideSaved' && (
                          <EyeOff className="w-3.5 h-3.5 text-[var(--rx-accent-text)]" />
                        )}
                        {item.label}
                      </span>
                      <span
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                          checked ? 'bg-[var(--rx-accent)]' : 'bg-slate-600'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                            checked ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Studio & Discovery Utilities moved from main filter bar */}
              <div className="pt-3 border-t border-[var(--rx-border)] space-y-2">
                <div className="text-xs font-medium text-[var(--rx-text-muted)]">
                  Explore Tools
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomizeOpen(false);
                      setShowAi((v) => !v);
                      setShowWallpapers(false);
                    }}
                    className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                      showAi
                        ? 'rx-pill-cta border-transparent text-white'
                        : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--rx-secondary)] shrink-0" />
                    <span className="truncate">AI Picks</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomizeOpen(false);
                      setDiceOpen(true);
                      void rollRandomPick(diceFilter);
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center justify-center gap-1.5"
                  >
                    <Dices className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                    <span className="truncate">Random</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomizeOpen(false);
                      window.dispatchEvent(new CustomEvent('ryuxy:open-wallpaper-modal'));
                    }}
                    className="min-h-[36px] px-2.5 rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] inline-flex items-center justify-center gap-1.5"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                    <span className="truncate">Wallpapers</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Filters Bottom Sheet / Modal (Portal z-[100]) */}
      {filtersOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setFiltersOpen(false)}
            className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Explore filters"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] p-5 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <h2 className="font-display text-base font-bold text-[var(--rx-text)]">
                    {exploreMode === 'cinema' ? 'Cinema Filters' : 'Anime Filters'}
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

              {exploreMode === 'anime' ? (
                <>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[var(--rx-text-muted)]">Format</div>
                    <div className="flex flex-wrap gap-2">
                      {FORMAT_OPTIONS.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setFormat(opt.value)}
                          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border ${
                            format === opt.value
                              ? 'rx-pill-cta border-transparent text-white'
                              : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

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
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[var(--rx-text-muted)]">Category</div>
                    <div className="flex flex-wrap gap-2">
                      {CINEMA_KIND_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setCinemaKind(opt.value)}
                          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border ${
                            cinemaKind === opt.value
                              ? 'rx-pill-cta border-transparent text-white'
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
                        onClick={() => setCinemaGenreId('')}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-medium border ${
                          cinemaGenreId === ''
                            ? 'rx-pill-cta border-transparent text-white'
                            : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                        }`}
                      >
                        All Genres
                      </button>
                      {TMDB_GENRES.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setCinemaGenreId(cinemaGenreId === g.id ? '' : g.id)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-medium border ${
                            cinemaGenreId === g.id
                              ? 'rx-pill-cta border-transparent text-white'
                              : 'bg-[var(--rx-bg)] border-[var(--rx-border)] text-[var(--rx-text)]'
                          }`}
                        >
                          {g.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--rx-border)]">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-[42px] px-4 rounded-xl border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text-muted)]"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-xs font-semibold text-white"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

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
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-[var(--rx-text-muted)]">
                  <Loader2 className="w-7 h-7 animate-spin text-[var(--rx-accent-bright)]" />
                  <span className="text-xs font-medium">Rolling the Ryuxy dice...</span>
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
                      {diceResolvedRating ? (
                        <span className="text-[11px] font-semibold font-mono tabular-nums text-amber-300">
                          ★ {diceResolvedRating.rating.toFixed(1)}
                          {diceResolvedRating.source === 'imdb'
                            ? ' IMDb'
                            : diceResolvedRating.source === 'tmdb'
                            ? ' TMDB'
                            : ''}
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
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}
          aria-label="Scroll back to top"
          className="fixed bottom-[calc(12.25rem+env(safe-area-inset-bottom,0px))] lg:bottom-[7.5rem] right-4 z-40 min-h-[36px] px-3.5 rounded-full bg-[#0d111a]/95 border border-amber-400/35 text-xs font-semibold text-amber-200 shadow-lg hover:bg-[#141a26] inline-flex items-center gap-1.5 transition"
        >
          <ArrowUp className="w-3.5 h-3.5 text-amber-300" />
          <span>Top</span>
        </button>
      )}
    </div>
  );
};
