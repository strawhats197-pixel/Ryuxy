import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Award,
  BellRing,
  CalendarDays,
  Captions,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Flame,
  Megaphone,
  Mic,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  RxBellIcon as Bell,
  RxCheckIcon as Check,
  RxCloseIcon as X,
  RxDownloadIcon as Download,
  RxPlusIcon as Plus,
} from '../components/icons/RyuxyIcons';
import {useAppUpdater} from '../context/AppUpdateContext';
import {MonarchStagedBuildCard} from '../components/MonarchStagedBuildCard';
import {LiquidGlassRailSkeleton, LiquidGlassSkeleton} from '../components/LiquidGlassLoader';
import {buildGlidingLensTransform} from '../utils/motionPhysics';
import {useVault} from '../context/VaultContext';
import {useResolvedImdbRating} from '../hooks/useResolvedImdbRating';
import {usePullToRefresh} from '../hooks/usePullToRefresh';
import {
  fetchAiringToday,
  fetchMediaDetail,
  fetchTopRatedSeasonalAnime,
  fetchTrendingAnime,
  fetchUpcomingAnime,
  fetchWeeklyAiringForIds,
  fetchWeeklyAllAiring,
  formatAniListDate,
  formatCountdown,
  getCurrentAndNextSeason,
  getPreferredTitle,
  isMangaMedia,
  searchManga,
  stripHtml,
} from '../services/anilist';
import {deriveLinkAudioTracks} from '../services/sheets';
import {APP_VERSION, fetchServerVersionInfo} from '../services/appMeta';
import {
  buildContinueMediaItems,
  selectTopRatedSeasonalAnime,
} from '../services/homeSections';
import {isBookMedia} from '../services/mediaUtils';
import {dedupeUpcomingMedia} from '../services/part4Logic';
import {scheduleIdleWork} from '../services/idleSchedule';
import {fetchTrendingCinema, isCinemaMedia} from '../services/tmdb';
import {isTelegramUrl} from '../services/videoLauncher';
import {
  AiringScheduleItem,
  AnimeMedia,
} from '../types/anime';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const DISPLAY_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun

interface HomeViewProps {
  onSelectAnime: (anime: AnimeMedia) => void;
  onSelectAnimeId: (id: number, options?: {scrollTo?: 'launcher'}) => void;
  onOpenExploreUpcoming: () => void;
  onOpenWallpapers?: () => void;
}

import FALLBACK_HERO from '../assets/images/anivault_hero_backdrop_1795958439511.jpg';

const HOME_SWR_KEY = 'ryuxy_home_swr_v1';
const HOME_SWR_TTL_MS = 15 * 60 * 1000;

interface HomeSwrSnapshot {
  ts: number;
  trending: AnimeMedia[];
  trendingCinema?: AnimeMedia[];
  trendingManga?: AnimeMedia[];
  airingToday: AiringScheduleItem[];
  weeklyAllAiring: AiringScheduleItem[];
  upcoming: AnimeMedia[];
  topRatedSeasonal?: AnimeMedia[];
}

function loadHomeSwr(): HomeSwrSnapshot | null {
  try {
    const raw = localStorage.getItem(HOME_SWR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HomeSwrSnapshot;
    if (!parsed || Date.now() - parsed.ts > HOME_SWR_TTL_MS || !Array.isArray(parsed.trending)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const HomeView: React.FC<HomeViewProps> = ({
  onSelectAnime,
  onSelectAnimeId,
  onOpenExploreUpcoming,
}) => {
  const {
    user,
    watchlist,
    watchlistArray,
    announcement,
    upsertWatchlist,
    incrementEpisode,
    removeFromWatchlist,
    directLinks,
    preferences,
    spotlightOverride,
    refreshSocialDirectory,
  } = useVault();
  const {
    hasUpdate,
    release,
    mandatoryStatus,
    isCurrentReleaseSkipped,
    openModal: openUpdateModal,
  } = useAppUpdater();

  const initialSwr = useMemo(() => loadHomeSwr(), []);
  const [trending, setTrending] = useState<AnimeMedia[]>(() => initialSwr?.trending ?? []);
  const [trendingCinema, setTrendingCinema] = useState<AnimeMedia[]>(
    () => initialSwr?.trendingCinema ?? []
  );
  const [trendingManga, setTrendingManga] = useState<AnimeMedia[]>(
    () => initialSwr?.trendingManga ?? []
  );
  const [spotlightMedia, setSpotlightMedia] = useState<AnimeMedia | null>(null);
  const [airingToday, setAiringToday] = useState<AiringScheduleItem[]>(() => initialSwr?.airingToday ?? []);
  const [weeklyAllAiring, setWeeklyAllAiring] = useState<AiringScheduleItem[]>(() => initialSwr?.weeklyAllAiring ?? []);
  const [weeklySchedule, setWeeklySchedule] = useState<AiringScheduleItem[]>([]);
  const [scheduleScope, setScheduleScope] = useState<'watching' | 'all'>('watching');
  const [scheduleStretching, setScheduleStretching] = useState(false);
  const prevScheduleScopeRef = useRef<'watching' | 'all'>('watching');
  const userToggledScheduleRef = useRef(false);
  const [selectedWeekday, setSelectedWeekday] = useState<number>(() => new Date().getDay());

  useEffect(() => {
    if (prevScheduleScopeRef.current !== scheduleScope) {
      prevScheduleScopeRef.current = scheduleScope;
      setScheduleStretching(true);
      const t = window.setTimeout(() => setScheduleStretching(false), 185);
      return () => window.clearTimeout(t);
    }
  }, [scheduleScope]);
  const [dismissedAnnouncementMsg, setDismissedAnnouncementMsg] = useState('');
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);
  const [serverVersion, setServerVersion] = useState<string | null>(null);
  const currentSeasonMeta = useMemo(() => getCurrentAndNextSeason().current, []);
  const [upcoming, setUpcoming] = useState<AnimeMedia[]>(() => initialSwr?.upcoming ?? []);
  const [topRatedSeasonalRaw, setTopRatedSeasonalRaw] = useState<AnimeMedia[]>(
    () => initialSwr?.topRatedSeasonal ?? []
  );
  const [loading, setLoading] = useState(() => !initialSwr);
  const [error, setError] = useState('');
  const [heroIdx, setHeroIdx] = useState(0);
  const [showAllTelegramDrops, setShowAllTelegramDrops] = useState(false);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [incrementingId, setIncrementingId] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchServerVersionInfo()
      .then((info) => {
        if (active && info?.version) setServerVersion(info.version);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const continueItems = useMemo(
    () => buildContinueMediaItems(watchlistArray, 10),
    [watchlistArray]
  );

  const topRatedSeasonal = useMemo(
    () => selectTopRatedSeasonalAnime(topRatedSeasonalRaw, 10000, 12),
    [topRatedSeasonalRaw]
  );

  const handleQuickIncrement = useCallback(
    async (itemEntry: (typeof continueItems)[number]['entry']) => {
      setIncrementingId(itemEntry.anilistId);
      try {
        await incrementEpisode(itemEntry);
      } finally {
        setIncrementingId((curr) => (curr === itemEntry.anilistId ? null : curr));
      }
    },
    [incrementEpisode]
  );

  const handleToggleWatchLater = useCallback(
    (media: AnimeMedia) => {
      const existing = watchlist[media.id];
      if (existing?.status === 'watch_later') {
        void removeFromWatchlist(media.id);
        return;
      }
      if (existing && (existing.status === 'watching' || existing.status === 'completed')) {
        onSelectAnime(media);
        return;
      }
      void upsertWatchlist(media, {status: 'watch_later'});
    },
    [watchlist, removeFromWatchlist, upsertWatchlist, onSelectAnime]
  );

  const loadHomeFeeds = useCallback(
    async (options?: {isPullRefresh?: boolean; isActive?: () => boolean}) => {
      const checkActive = options?.isActive ?? (() => true);
      if (!options?.isPullRefresh && !initialSwr) {
        setLoading(true);
      }
      if (!options?.isPullRefresh) {
        setError('');
      }

      try {
        // Fetch primary hero/trending + seasonal feeds first for fast initial paint
        const [trendSettled, seasonalSettled] = await Promise.allSettled([
          fetchTrendingAnime(1, 14),
          fetchTopRatedSeasonalAnime(currentSeasonMeta.season, currentSeasonMeta.year, 1, 24),
        ]);
        if (!checkActive()) return;

        const trendRes = trendSettled.status === 'fulfilled' ? trendSettled.value : [];
        const seasonalRes = seasonalSettled.status === 'fulfilled' ? seasonalSettled.value : [];

        if (
          trendSettled.status === 'rejected' &&
          seasonalSettled.status === 'rejected' &&
          !initialSwr &&
          !options?.isPullRefresh
        ) {
          setError('Unable to reach AniList.');
          return;
        }

        if (trendRes.length > 0) setTrending(trendRes);
        if (seasonalRes.length > 0) setTopRatedSeasonalRaw(seasonalRes);
        if (checkActive() && !options?.isPullRefresh) {
          setLoading(false);
        }

        // Defer secondary airing, upcoming, cinema & manga feeds until idle when pulling initial cold load
        const loadSecondary = async () => {
          if (!checkActive()) return;
          const [airingSettled, upSettled, weeklySettled, cinemaSettled, mangaSettled] =
            await Promise.allSettled([
              fetchAiringToday(48),
              fetchUpcomingAnime(1, 12),
              fetchWeeklyAllAiring(),
              fetchTrendingCinema('all', 1),
              searchManga({sort: 'TRENDING_DESC', page: 1, perPage: 12}),
            ]);
          if (!checkActive()) return;
          const airingRes = airingSettled.status === 'fulfilled' ? airingSettled.value : [];
          const upRes = upSettled.status === 'fulfilled' ? upSettled.value : [];
          const weeklyAllRes = weeklySettled.status === 'fulfilled' ? weeklySettled.value : [];
          const cinemaRes =
            cinemaSettled.status === 'fulfilled' ? cinemaSettled.value.items || [] : [];
          const mangaRes = mangaSettled.status === 'fulfilled' ? mangaSettled.value : [];

          const seen = new Set<number>();
          const dedupAiring = airingRes
            .filter((item) => {
              if (seen.has(item.media.id)) return false;
              seen.add(item.media.id);
              return true;
            })
            .slice(0, 12);
          const nextWeekly = weeklyAllRes.length > 0 ? weeklyAllRes : airingRes;

          if (dedupAiring.length > 0) setAiringToday(dedupAiring);
          if (nextWeekly.length > 0) setWeeklyAllAiring(nextWeekly);
          if (upRes.length > 0) setUpcoming(upRes);
          if (cinemaRes.length > 0) setTrendingCinema(cinemaRes);
          if (mangaRes.length > 0) setTrendingManga(mangaRes);

          try {
            const snapshot: HomeSwrSnapshot = {
              ts: Date.now(),
              trending: trendRes.length > 0 ? trendRes : initialSwr?.trending ?? [],
              trendingCinema:
                cinemaRes.length > 0 ? cinemaRes : initialSwr?.trendingCinema ?? [],
              trendingManga:
                mangaRes.length > 0 ? mangaRes : initialSwr?.trendingManga ?? [],
              airingToday: dedupAiring.length > 0 ? dedupAiring : initialSwr?.airingToday ?? [],
              weeklyAllAiring: nextWeekly.length > 0 ? nextWeekly : initialSwr?.weeklyAllAiring ?? [],
              upcoming: upRes.length > 0 ? upRes : initialSwr?.upcoming ?? [],
              topRatedSeasonal:
                seasonalRes.length > 0 ? seasonalRes : initialSwr?.topRatedSeasonal ?? [],
            };
            if (snapshot.trending.length > 0 || snapshot.airingToday.length > 0) {
              localStorage.setItem(HOME_SWR_KEY, JSON.stringify(snapshot));
            }
          } catch {
            // ignore quota errors
          }
        };

        if (options?.isPullRefresh || !initialSwr) {
          await loadSecondary();
        } else {
          scheduleIdleWork(() => {
            void loadSecondary();
          }, 900);
        }
      } finally {
        if (checkActive() && !options?.isPullRefresh) {
          setLoading(false);
        }
      }
    },
    [initialSwr, currentSeasonMeta.season, currentSeasonMeta.year]
  );

  useEffect(() => {
    let active = true;
    void loadHomeFeeds({isActive: () => active});
    return () => {
      active = false;
    };
  }, [loadHomeFeeds]);

  const watchingIdsKey = useMemo(
    () =>
      watchlistArray
        .filter(
          (w) =>
            w.status === 'watching' &&
            w.anilistId > 0 &&
            w.anilistId < 40_000_000 &&
            !isMangaMedia({type: w.mediaType, format: w.format}) &&
            !isBookMedia({id: w.anilistId, type: w.mediaType, format: w.format}) &&
            !isCinemaMedia({id: w.anilistId, type: w.mediaType})
        )
        .map((w) => w.anilistId)
        .sort((a, b) => a - b)
        .join(','),
    [watchlistArray]
  );

  useEffect(() => {
    if (!userToggledScheduleRef.current) {
      setScheduleScope(watchingIdsKey ? 'watching' : 'all');
    }
  }, [watchingIdsKey]);

  useEffect(() => {
    const ids = watchingIdsKey ? watchingIdsKey.split(',').map(Number).filter(Boolean) : [];
    if (ids.length === 0) {
      setWeeklySchedule([]);
      return;
    }
    let active = true;
    fetchWeeklyAiringForIds(ids)
      .then((items) => {
        if (active) setWeeklySchedule(items);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [watchingIdsKey]);

  const weeklyByDay = useMemo(() => {
    const map: Record<number, AiringScheduleItem[]> = {0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: []};
    const source = scheduleScope === 'watching' ? weeklySchedule : weeklyAllAiring;
    for (const item of source) {
      const d = new Date(item.airingAt * 1000).getDay();
      map[d].push(item);
    }
    for (const dayIdx of Object.keys(map)) {
      map[Number(dayIdx)].sort((a, b) => a.airingAt - b.airingAt);
    }
    return map;
  }, [scheduleScope, weeklySchedule, weeklyAllAiring]);

  // If "My Watching" has 0 shows on the selected weekday and user didn't manually lock it, show "All Airing"
  useEffect(() => {
    if (userToggledScheduleRef.current || scheduleScope !== 'watching') return;
    if (weeklySchedule.length === 0 && weeklyAllAiring.length > 0) {
      setScheduleScope('all');
      return;
    }
    const watchingOnDay = weeklySchedule.some(
      (item) => new Date(item.airingAt * 1000).getDay() === selectedWeekday
    );
    if (!watchingOnDay && weeklyAllAiring.some((item) => new Date(item.airingAt * 1000).getDay() === selectedWeekday)) {
      setScheduleScope('all');
    }
  }, [scheduleScope, selectedWeekday, weeklySchedule, weeklyAllAiring]);

  useEffect(() => {
    if (!spotlightOverride?.anilistId) {
      setSpotlightMedia(null);
      return;
    }
    let active = true;
    setHeroIdx(0);
    const fallbackMedia: AnimeMedia = {
      id: spotlightOverride.anilistId,
      idMal: null,
      type: spotlightOverride.mediaType || 'ANIME',
      title: {
        english: spotlightOverride.title,
        romaji: spotlightOverride.title,
        native: null,
      },
      coverImage: {
        large: spotlightOverride.coverImage || null,
        extraLarge: spotlightOverride.coverImage || null,
        color: null,
      },
      bannerImage: spotlightOverride.bannerImage || spotlightOverride.coverImage || null,
      description: spotlightOverride.customTagline || null,
      genres: [],
      averageScore: null,
      popularity: null,
      format: spotlightOverride.mediaType === 'MANGA' ? 'MANGA' : 'TV',
      episodes: null,
      chapters: null,
      volumes: null,
      duration: null,
      status: null,
      startDate: null,
      endDate: null,
      season: null,
      seasonYear: null,
      nextAiringEpisode: null,
    };
    setSpotlightMedia(fallbackMedia);
    fetchMediaDetail(spotlightOverride.anilistId)
      .then((detail) => {
        if (!active || !detail) return;
        setSpotlightMedia({
          ...detail,
          bannerImage:
            spotlightOverride.bannerImage || detail.bannerImage || spotlightOverride.coverImage || null,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [spotlightOverride]);

  const heroSlides = useMemo(() => {
    const interleaved: AnimeMedia[] = [];
    const seen = new Set<number>();
    const pushUnique = (item?: AnimeMedia) => {
      if (!item || seen.has(item.id)) return;
      seen.add(item.id);
      interleaved.push(item);
    };
    if (spotlightMedia) pushUnique(spotlightMedia);
    // Rotate Spotlight across Anime, Cinema (Movies/TV/K-Dramas), and Manga
    pushUnique(trending[0]);
    pushUnique(trendingCinema[0]);
    pushUnique(trendingManga[0]);
    pushUnique(trending[1]);
    pushUnique(trendingCinema[1]);
    pushUnique(trendingManga[1]);
    for (const a of trending) {
      if (interleaved.length >= 6) break;
      pushUnique(a);
    }
    return interleaved.slice(0, 6);
  }, [trending, trendingCinema, trendingManga, spotlightMedia]);
  const safeHeroIdx = heroSlides.length > 0 ? heroIdx % heroSlides.length : 0;
  const currentHero = heroSlides[safeHeroIdx] ?? null;
  const isPinnedHeroSlide = Boolean(spotlightMedia && currentHero?.id === spotlightMedia.id);
  const heroResolvedRating = useResolvedImdbRating(
    currentHero,
    Boolean(currentHero) && !isMangaMedia(currentHero)
  );

  const heroAudioFlags = useMemo(() => {
    if (!currentHero) return {sub: false, eng: false, hindi: false};
    const links = directLinks.filter((l) =>
      l.exactSeasonOnly === true
        ? (l.targetAnilistId || l.anilistId) === currentHero.id
        : l.anilistId === currentHero.id
    );
    return {
      sub: links.some((l) => deriveLinkAudioTracks(l).includes('sub')),
      eng: links.some((l) => deriveLinkAudioTracks(l).includes('eng_dub')),
      hindi: links.some((l) => deriveLinkAudioTracks(l).includes('hindi_dub')),
    };
  }, [currentHero, directLinks]);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIdx((i) => (i + 1) % heroSlides.length);
    }, 7500);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const telegramLinks = useMemo(
    () =>
      directLinks.filter(
        (l) =>
          l.platformType === 'telegram' &&
          Boolean(l.url) &&
          isTelegramUrl(l.url)
      ),
    [directLinks]
  );
  const visibleTelegramLinks = showAllTelegramDrops
    ? telegramLinks.slice(0, 12)
    : telegramLinks.slice(0, 3);

  const handleCopyTelegramLink = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLinkId(id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLinkId((curr) => (curr === id ? null : curr));
        copyTimerRef.current = null;
      }, 1800);
    } catch {
      // ignore
    }
  };

  const handleHeroTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchDeltaX.current = 0;
  };

  const handleHeroTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || !e.touches[0]) return;
    touchDeltaX.current = e.touches[0].clientX - touchStartX.current;
  };

  const handleHeroTouchEnd = () => {
    if (heroSlides.length > 1 && Math.abs(touchDeltaX.current) > 45) {
      if (touchDeltaX.current < 0) {
        setHeroIdx((i) => (i + 1) % heroSlides.length);
      } else {
        setHeroIdx((i) => (i - 1 + heroSlides.length) % heroSlides.length);
      }
    }
    touchStartX.current = null;
    touchDeltaX.current = 0;
  };

  const showUpdateBanner = Boolean(
    hasUpdate && !dismissedUpdateBanner && !isCurrentReleaseSkipped
  );
  const showAnnouncementBanner = Boolean(
    !showUpdateBanner &&
      announcement?.active &&
      announcement.message.trim() &&
      dismissedAnnouncementMsg !== announcement.message
  );

  const handlePullRefresh = useCallback(async () => {
    const ids = watchingIdsKey ? watchingIdsKey.split(',').map(Number).filter(Boolean) : [];
    const tasks: Array<Promise<unknown>> = [
      loadHomeFeeds({isPullRefresh: true}),
      refreshSocialDirectory(true),
    ];
    if (ids.length > 0) {
      tasks.push(
        fetchWeeklyAiringForIds(ids)
          .then((items) => setWeeklySchedule(items))
          .catch(() => undefined)
      );
    }
    await Promise.allSettled(tasks);
  }, [loadHomeFeeds, refreshSocialDirectory, watchingIdsKey]);

  const {
    pullOffset,
    isPulling,
    isReady: isPullReady,
    isRefreshing: isPullRefreshing,
    handlers: pullHandlers,
  } = usePullToRefresh(handlePullRefresh);

  return (
    <div
      {...pullHandlers}
      className="w-full max-w-full min-w-0 box-border space-y-5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] lg:pb-12"
    >
      {(isPulling || isPullRefreshing) && (
        <div
          role="status"
          aria-live="polite"
          className="flex justify-center overflow-hidden transition-[height,opacity] duration-150"
          style={{height: isPullRefreshing ? 40 : Math.min(48, Math.max(24, pullOffset))}}
        >
          <div className="inline-flex items-center gap-1.5 self-center rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] px-3 py-1 text-[11px] font-semibold text-[var(--rx-text-muted)] shadow-lg">
            <RefreshCw
              className={`w-3.5 h-3.5 text-[var(--rx-accent-bright)] ${
                isPullRefreshing ? 'animate-spin' : ''
              }`}
              style={
                !isPullRefreshing
                  ? {transform: `rotate(${Math.min(180, pullOffset * 2.6)}deg)`}
                  : undefined
              }
            />
            <span>
              {isPullRefreshing
                ? 'Refreshing…'
                : isPullReady
                ? 'Release to refresh'
                : 'Pull to refresh'}
            </span>
          </div>
        </div>
      )}
      {/* Hero Banner Carousel (Full-bleed under floating transparent header on mobile) */}
      <section
        onTouchStart={handleHeroTouchStart}
        onTouchMove={handleHeroTouchMove}
        onTouchEnd={handleHeroTouchEnd}
        className="rx-hero-depth rx-keep-white relative -mx-3 sm:mx-0 w-[calc(100%+1.5rem)] sm:w-full max-w-none sm:max-w-full min-w-0 box-border rounded-none overflow-hidden bg-[#06070B] border-b border-white/[0.08] sm:border min-h-[348px] sm:min-h-[360px] flex items-end select-none"
      >
        {loading && !currentHero ? (
          <LiquidGlassSkeleton className="w-full h-[348px] sm:h-[360px]" rounded="rounded-none" />
        ) : currentHero ? (
          <>
            {!preferences.dataSaver ? (
              <img
                src={
                  currentHero.bannerImage ||
                  currentHero.coverImage?.extraLarge ||
                  currentHero.coverImage?.large ||
                  FALLBACK_HERO
                }
                alt={getPreferredTitle(currentHero.title)}
                referrerPolicy="no-referrer"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = FALLBACK_HERO;
                }}
                className="absolute inset-0 w-full h-full object-cover opacity-88 transition-opacity duration-500"
              />
            ) : (
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at top right, var(--rx-accent-soft), transparent 65%)',
                }}
              />
            )}
            <div className="rx-hero-top-vignette absolute inset-0 bg-gradient-to-b from-[#06070B]/60 via-transparent to-transparent h-28 pointer-events-none" />
            <div className="rx-hero-bottom-scrim absolute inset-0 bg-gradient-to-t from-[#06070B] via-[#06070B]/65 to-transparent" />
            <div className="rx-hero-side-vignette absolute inset-0 bg-gradient-to-r from-[#06070B]/92 via-[#06070B]/50 to-transparent" />

            <div className="relative z-10 w-full max-w-2xl min-w-0 box-border px-5 sm:px-8 pt-20 pb-9 sm:pb-11 flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium tracking-[0.1em] uppercase text-zinc-300/90">
                {isPinnedHeroSlide ? (
                  <>
                    <span className="text-amber-300/95 font-semibold">Featured</span>
                    {spotlightOverride?.customTagline && (
                      <>
                        <span aria-hidden="true" className="text-white/25">·</span>
                        <span className="normal-case tracking-normal text-zinc-200 truncate max-w-[220px]">
                          {spotlightOverride.customTagline}
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <span>
                    {isCinemaMedia(currentHero)
                      ? 'Cinema Spotlight'
                      : isMangaMedia(currentHero)
                      ? 'Manga Spotlight'
                      : 'Anime Spotlight'}
                  </span>
                )}
                {heroResolvedRating && heroResolvedRating.source !== 'tmdb' ? (
                  <>
                    <span aria-hidden="true" className="text-white/25">·</span>
                    <span className="font-mono text-amber-300/95 tabular-nums font-semibold tracking-normal">
                      ★ {heroResolvedRating.rating.toFixed(1)}
                      {heroResolvedRating.source === 'imdb' ? ' IMDb' : ''}
                    </span>
                  </>
                ) : null}
                {typeof currentHero.seasonsCount === 'number' && currentHero.seasonsCount >= 2 && (
                  <>
                    <span aria-hidden="true" className="text-white/25">·</span>
                    <span className="normal-case tracking-normal text-zinc-300">
                      {currentHero.seasonsCount} Seasons
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-[34px] font-semibold tracking-tight text-white leading-[1.12] line-clamp-2 break-words [text-wrap:balance]">
                {getPreferredTitle(currentHero.title)}
              </h1>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-300/85 tabular-nums">
                <span>{currentHero.format?.replace('_', ' ') || 'TV'}</span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span>
                  {isMangaMedia(currentHero)
                    ? currentHero.chapters
                      ? `${currentHero.chapters} Chapters`
                      : 'Ongoing'
                    : currentHero.format === 'MOVIE'
                    ? currentHero.seasonYear || currentHero.startDate?.year || 'Movie'
                    : currentHero.episodes
                    ? `${currentHero.episodes} Episodes`
                    : 'Ongoing'}
                </span>
                {currentHero.genres.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-white/25">·</span>
                    <span>{currentHero.genres.slice(0, 2).join(' · ')}</span>
                  </>
                )}
                {(heroAudioFlags.sub || heroAudioFlags.eng || heroAudioFlags.hindi) && (
                  <>
                    <span aria-hidden="true" className="text-white/25">·</span>
                    <span className="text-zinc-200 font-medium">
                      {[
                        heroAudioFlags.sub ? 'Sub' : '',
                        heroAudioFlags.eng ? 'Eng' : '',
                        heroAudioFlags.hindi ? 'HI' : '',
                      ]
                        .filter(Boolean)
                        .join(' / ')}
                    </span>
                  </>
                )}
              </div>

              <p className="text-xs sm:text-[13.5px] text-zinc-300/85 line-clamp-2 break-words leading-relaxed max-w-xl">
                {stripHtml(currentHero.description)}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                <button
                  onClick={() => onSelectAnime(currentHero)}
                  className="liquid-glass-cta min-h-[40px] px-5 rounded-full font-semibold text-xs sm:text-[13px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>Watch &amp; Track</span>
                </button>
                <button
                  onClick={() => handleToggleWatchLater(currentHero)}
                  className="liquid-glass-pill min-h-[40px] px-4 font-medium text-xs sm:text-[13px] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {watchlist[currentHero.id]?.status === 'watch_later' ? (
                    <BellRing className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  ) : (
                    <Bell className="w-3.5 h-3.5 text-zinc-200 shrink-0" />
                  )}
                  <span>
                    {watchlist[currentHero.id]?.status === 'watch_later'
                      ? 'Saved Later'
                      : watchlist[currentHero.id]?.status === 'completed'
                      ? 'Completed'
                      : watchlist[currentHero.id]?.status === 'watching'
                      ? 'Watching'
                      : 'Later'}
                  </span>
                </button>
              </div>
            </div>

            {heroSlides.length > 1 && (
              <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5">
                {heroSlides.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setHeroIdx(idx)}
                    aria-label={`Spotlight slide ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === safeHeroIdx
                        ? 'w-6 bg-[var(--rx-accent-bright)]'
                        : 'w-2 bg-white/30 hover:bg-white/50'
                    }`}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="p-6 text-sm text-slate-300">
            {error || 'Unable to load spotlight anime right now.'}
          </div>
        )}
      </section>

      <MonarchStagedBuildCard />
      {/* Unified Smart Priority Banner (1. App Update → 2. Monarch/Sentinel Broadcast) */}
      {showUpdateBanner ? (
        <section
          aria-label="App Update Notice"
          className="liquid-glass-surface rounded-[22px] px-3.5 py-2.5 flex items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Download className="w-4 h-4 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider font-bold text-emerald-300">
                App Update
              </div>
              <p className="text-xs font-medium text-[var(--rx-text)] truncate">
                {mandatoryStatus?.showCountdown
                  ? `Update available · Required in ${mandatoryStatus.daysRemaining} ${
                      mandatoryStatus.daysRemaining === 1 ? 'day' : 'days'
                    }`
                  : `Ryuxy ${release?.tagName || release?.name || serverVersion || 'update'} available${
                      serverVersion && serverVersion !== APP_VERSION ? ` (Server ${serverVersion})` : ''
                    }`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openUpdateModal}
              className="liquid-glass-cta min-h-[30px] px-3.5 rounded-full text-[11px] font-semibold whitespace-nowrap"
            >
              Update
            </button>
            <button
              type="button"
              onClick={() => setDismissedUpdateBanner(true)}
              aria-label="Dismiss update banner"
              className="liquid-glass-close-orb h-7 w-7 flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      ) : showAnnouncementBanner && announcement ? (
        <section
          aria-label="Broadcast Announcement"
          className={`rx-glass-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 border ${
            announcement.tone === 'amber'
              ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
              : announcement.tone === 'violet'
              ? 'border-violet-400/40 bg-violet-500/10 text-violet-200'
              : 'border-[var(--rx-accent)]/45 bg-[var(--rx-accent-soft)] text-[var(--rx-text)]'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            <Megaphone className="w-4 h-4 shrink-0 mt-0.5 text-[var(--rx-accent-bright)]" />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider font-bold text-[var(--rx-accent-text)]">
                Broadcast
              </div>
              <p className="text-xs font-medium leading-snug line-clamp-2">{announcement.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDismissedAnnouncementMsg(announcement.message)}
            aria-label="Dismiss announcement"
            className="h-7 w-7 rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0 text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </section>
      ) : null}

      {/* 2. Continue Watching & Reading */}
      <section aria-label="Continue Watching and Reading" className="w-full max-w-full min-w-0 box-border space-y-2.5">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <h2 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-white truncate">
              Continue Watching &amp; Reading
            </h2>
          </div>
          {continueItems.length > 0 && (
            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.09] text-[10.5px] text-zinc-300 font-mono font-medium tabular-nums shrink-0">
              {continueItems.length} active
            </span>
          )}
        </div>

        {continueItems.length === 0 ? (
          <div className="rounded-2xl bg-[#0D101B] ring-1 ring-inset ring-white/[0.08] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-400">
              Nothing in your active watching or reading queue yet.
            </p>
            <button
              type="button"
              onClick={onOpenExploreUpcoming}
              className="liquid-glass-pill is-active min-h-[34px] px-3.5 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>Browse Explore</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="rx-momentum-x w-full max-w-full min-w-0 box-border flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
            {continueItems.map((item) => {
              const isBusy = incrementingId === item.entry.anilistId;
              const watchedNum = Math.max(0, Math.floor(item.entry.episodesWatched || 0));
              const totalNum =
                typeof item.entry.totalEpisodes === 'number' && item.entry.totalEpisodes > 0
                  ? item.entry.totalEpisodes
                  : null;
              const leftNum = totalNum !== null && totalNum > watchedNum ? totalNum - watchedNum : null;
              const compactProgressText = totalNum
                ? `${item.unitLabel} ${watchedNum}/${totalNum}`
                : `${item.unitLabel} ${watchedNum}`;
              return (
                <article
                  key={`continue-${item.entry.anilistId}`}
                  className="w-[272px] sm:w-[290px] shrink-0 snap-start rounded-2xl bg-[#0D101B] ring-1 ring-inset ring-white/[0.08] p-2.5 flex items-center gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onSelectAnimeId(item.entry.anilistId)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                  >
                    <div className="w-[50px] h-[74px] rounded-xl overflow-hidden bg-[#070911] ring-1 ring-inset ring-white/[0.08] shrink-0">
                      {item.entry.coverImage ? (
                        <img
                          src={item.entry.coverImage}
                          alt={item.entry.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-1.5 min-w-0">
                        <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--rx-accent-text)] font-bold truncate">
                          {item.medium}
                        </span>
                        {leftNum !== null && (
                          <span className="text-[10px] font-mono tabular-nums text-zinc-400 shrink-0 whitespace-nowrap">
                            {leftNum} left
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-[13px] font-semibold text-white line-clamp-1 group-hover:text-[var(--rx-accent-text)] transition-colors">
                        {item.entry.title}
                      </h3>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-300">
                          <span className="whitespace-nowrap">{compactProgressText}</span>
                        </div>
                        <div className="h-[3px] w-full rounded-full bg-white/[0.1] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--rx-accent)] transition-all duration-200"
                            style={{width: `${item.progressPct}%`}}
                          />
                        </div>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleQuickIncrement(item.entry)}
                    aria-label={`Increment progress for ${item.entry.title} by 1 ${item.unitLabel}`}
                    className="self-center min-h-[34px] px-3 rounded-full bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-[var(--rx-accent-ink,#FFFFFF)] text-[11px] font-semibold shrink-0 whitespace-nowrap disabled:opacity-60 transition-colors cursor-pointer active:scale-[0.97]"
                  >
                    +1 {item.unitLabel}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Top Rated This Season (Unified poster cards with corner + / ✓ quick-action badge) */}
      <section aria-label="Top Rated This Season" className="w-full max-w-full min-w-0 box-border space-y-2.5">
        <div className="flex items-center justify-between gap-4 min-w-0">
          <h2 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-white truncate">
            Top Rated This Season
          </h2>
          <span className="text-[11px] text-zinc-500 font-mono shrink-0">
            {currentSeasonMeta.label}
          </span>
        </div>

        {loading && topRatedSeasonal.length === 0 ? (
          <LiquidGlassRailSkeleton count={5} />
        ) : topRatedSeasonal.length === 0 ? (
          <div className="rounded-2xl bg-[#0D101B] ring-1 ring-inset ring-white/[0.08] px-4 py-3">
            <p className="text-xs text-slate-400">
              Seasonal scores for {currentSeasonMeta.label} are still accumulating.
            </p>
          </div>
        ) : (
          <div className="rx-momentum-x w-full max-w-full min-w-0 box-border flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {topRatedSeasonal.map((anime) => {
              const title = getPreferredTitle(anime.title);
              const entryStatus = watchlist[anime.id]?.status;
              const isSaved =
                entryStatus === 'watch_later' ||
                entryStatus === 'watching' ||
                entryStatus === 'completed';
              const scoreText =
                typeof anime.averageScore === 'number' && anime.averageScore > 0
                  ? `★ ${(anime.averageScore / 10).toFixed(1)}`
                  : 'Top Pick';
              const epText = anime.episodes ? `${anime.episodes} ep` : 'Airing';
              const coverSrc = preferences.dataSaver
                ? anime.coverImage?.large || anime.coverImage?.extraLarge || ''
                : anime.coverImage?.extraLarge || anime.coverImage?.large || '';
              return (
                <article
                  key={`top-season-${anime.id}`}
                  className="w-36 sm:w-40 shrink-0 flex flex-col gap-2"
                >
                  <div className="rx-keep-white relative aspect-[2/3] w-full rounded-xl bg-[var(--rx-surface)] ring-1 ring-inset ring-white/[0.08] overflow-hidden group">
                    <button
                      type="button"
                      onClick={() => onSelectAnime(anime)}
                      className="block w-full h-full text-left active:scale-[0.98] transition-transform duration-150"
                    >
                      {coverSrc && (
                        <img
                          src={coverSrc}
                          alt={title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/35 to-transparent pointer-events-none" />
                      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1 text-[10.5px] font-mono tabular-nums min-w-0">
                        <span className="text-amber-300 font-bold drop-shadow-sm shrink-0">
                          {scoreText}
                        </span>
                        <span className="text-slate-200 font-medium drop-shadow-sm truncate">
                          {epText}
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleWatchLater(anime)}
                      aria-label={isSaved ? `${title} saved` : `Add ${title} to Watch Later`}
                      title={isSaved ? 'Saved in your list' : 'Quick add to Watch Later'}
                      className={`rx-press-spring absolute top-2 right-2 w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                        isSaved
                          ? 'bg-[#0B0D12]/90 border-white/[0.18] text-[var(--rx-accent-bright)]'
                          : 'bg-black/80 hover:bg-white/[0.14] border-white/20 text-white'
                      }`}
                    >
                      <span key={isSaved ? 'saved' : 'unsaved'} className="rx-icon-pop">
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
                    onClick={() => onSelectAnime(anime)}
                    className="text-left block w-full px-0.5"
                  >
                    <h3 className="font-display text-xs sm:text-[13px] font-semibold text-white line-clamp-2 leading-snug hover:text-[var(--rx-accent-text)] transition-colors">
                      {title}
                    </h3>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Trending Movies, TV & K-Dramas */}
      {(loading || trendingCinema.length > 0) && (
        <section
          aria-label="Trending Movies, TV and K-Dramas"
          className="w-full max-w-full min-w-0 box-border space-y-2.5"
        >
          <div className="flex items-center justify-between gap-4 min-w-0">
            <h2 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-white truncate">
              Trending Movies, TV &amp; K-Dramas
            </h2>
            <span className="text-[11px] text-zinc-500 font-mono shrink-0">Cinema</span>
          </div>

          {loading && trendingCinema.length === 0 ? (
            <LiquidGlassRailSkeleton count={5} />
          ) : (
            <div className="rx-momentum-x w-full max-w-full min-w-0 box-border flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {trendingCinema.slice(0, 12).map((item) => {
                const title = getPreferredTitle(item.title);
                const coverSrc = preferences.dataSaver
                  ? item.coverImage?.large || item.coverImage?.extraLarge || ''
                  : item.coverImage?.extraLarge || item.coverImage?.large || '';
                const entryStatus = watchlist[item.id]?.status;
                const isSaved =
                  entryStatus === 'watch_later' ||
                  entryStatus === 'watching' ||
                  entryStatus === 'completed';
                const year = item.seasonYear || item.startDate?.year;
                const kindLabel = item.format === 'MOVIE' ? 'Movie' : 'Series';
                return (
                  <article
                    key={`trend-cinema-${item.id}`}
                    className="w-36 sm:w-40 shrink-0 flex flex-col gap-2"
                  >
                    <div className="rx-keep-white relative aspect-[2/3] w-full rounded-xl bg-[var(--rx-surface)] ring-1 ring-inset ring-white/[0.08] overflow-hidden group">
                      <button
                        type="button"
                        onClick={() => onSelectAnime(item)}
                        className="block w-full h-full text-left active:scale-[0.98] transition-transform duration-150"
                      >
                        {coverSrc && (
                          <img
                            src={coverSrc}
                            alt={title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        )}
                        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/35 to-transparent pointer-events-none" />
                        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1 text-[10.5px] font-mono tabular-nums min-w-0">
                          <span className="text-sky-300 font-semibold drop-shadow-sm shrink-0">
                            {kindLabel}
                          </span>
                          <span className="text-slate-200 font-medium drop-shadow-sm truncate">
                            {year || 'New'}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleWatchLater(item)}
                        aria-label={isSaved ? `${title} saved` : `Add ${title} to Watch Later`}
                        className={`rx-press-spring absolute top-2 right-2 w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                          isSaved
                            ? 'bg-[#0B0D12]/90 border-white/[0.18] text-[var(--rx-accent-bright)]'
                            : 'bg-black/80 hover:bg-white/[0.14] border-white/20 text-white'
                        }`}
                      >
                        <span key={isSaved ? 'saved' : 'unsaved'} className="rx-icon-pop">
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
                      onClick={() => onSelectAnime(item)}
                      className="text-left block w-full px-0.5"
                    >
                      <h3 className="font-display text-xs sm:text-[13px] font-semibold text-white line-clamp-2 leading-snug hover:text-[var(--rx-accent-text)] transition-colors">
                        {title}
                      </h3>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4b. Trending Manga & Manhwa */}
      {(loading || trendingManga.length > 0) && (
        <section
          aria-label="Trending Manga and Manhwa"
          className="w-full max-w-full min-w-0 box-border space-y-2.5"
        >
          <div className="flex items-center justify-between gap-4 min-w-0">
            <h2 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-white truncate">
              Trending Manga &amp; Manhwa
            </h2>
            <span className="text-[11px] text-zinc-500 font-mono shrink-0">Reading</span>
          </div>

          {loading && trendingManga.length === 0 ? (
            <LiquidGlassRailSkeleton count={5} />
          ) : (
            <div className="rx-momentum-x w-full max-w-full min-w-0 box-border flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {trendingManga.slice(0, 12).map((item) => {
                const title = getPreferredTitle(item.title);
                const coverSrc = preferences.dataSaver
                  ? item.coverImage?.large || item.coverImage?.extraLarge || ''
                  : item.coverImage?.extraLarge || item.coverImage?.large || '';
                const entryStatus = watchlist[item.id]?.status;
                const isSaved =
                  entryStatus === 'watch_later' ||
                  entryStatus === 'watching' ||
                  entryStatus === 'completed';
                const chText = item.chapters ? `${item.chapters} ch` : 'Ongoing';
                const scoreText =
                  typeof item.averageScore === 'number' && item.averageScore > 0
                    ? `★ ${(item.averageScore / 10).toFixed(1)}`
                    : item.countryOfOrigin === 'KR'
                    ? 'Manhwa'
                    : 'Manga';
                return (
                  <article
                    key={`trend-manga-${item.id}`}
                    className="w-36 sm:w-40 shrink-0 flex flex-col gap-2"
                  >
                    <div className="rx-keep-white relative aspect-[2/3] w-full rounded-xl bg-[var(--rx-surface)] ring-1 ring-inset ring-white/[0.08] overflow-hidden group">
                      <button
                        type="button"
                        onClick={() => onSelectAnime(item)}
                        className="block w-full h-full text-left active:scale-[0.98] transition-transform duration-150"
                      >
                        {coverSrc && (
                          <img
                            src={coverSrc}
                            alt={title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        )}
                        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/35 to-transparent pointer-events-none" />
                        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between gap-1 text-[10.5px] font-mono tabular-nums min-w-0">
                          <span className="text-amber-300 font-bold drop-shadow-sm shrink-0">
                            {scoreText}
                          </span>
                          <span className="text-slate-200 font-medium drop-shadow-sm truncate">
                            {chText}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleWatchLater(item)}
                        aria-label={isSaved ? `${title} saved` : `Add ${title} to Read Later`}
                        className={`rx-press-spring absolute top-2 right-2 w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                          isSaved
                            ? 'bg-[#0B0D12]/90 border-white/[0.18] text-[var(--rx-accent-bright)]'
                            : 'bg-black/80 hover:bg-white/[0.14] border-white/20 text-white'
                        }`}
                      >
                        <span key={isSaved ? 'saved' : 'unsaved'} className="rx-icon-pop">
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
                      onClick={() => onSelectAnime(item)}
                      className="text-left block w-full px-0.5"
                    >
                      <h3 className="font-display text-xs sm:text-[13px] font-semibold text-white line-clamp-2 leading-snug hover:text-[var(--rx-accent-text)] transition-colors">
                        {title}
                      </h3>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 5. Streamlined Airing Schedule (single clean poster strip, no duplicate stacked list) */}
      <section aria-label="Airing Schedule" className="w-full max-w-full min-w-0 box-border pt-1 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-white">
            Airing Schedule
          </h2>

          <div
            className="liquid-glass-surface relative inline-grid grid-cols-2 items-center rounded-full p-0.5 shrink-0"
            role="tablist"
            aria-label="Weekly schedule filter"
          >
            <div
              aria-hidden="true"
              className="liquid-glass-active-lens absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/2)]"
              style={{
                transform: buildGlidingLensTransform(
                  scheduleScope === 'all' ? 1 : 0,
                  scheduleStretching
                ),
              }}
            />
            <button
              type="button"
              role="tab"
              aria-selected={scheduleScope === 'watching'}
              onClick={() => {
                userToggledScheduleRef.current = true;
                setScheduleScope('watching');
              }}
              className={`rx-press-spring relative z-10 min-h-[30px] px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                scheduleScope === 'watching'
                  ? 'rx-segmented-tab-active text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {scheduleScope === 'watching' && (
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--rx-accent-bright)] shrink-0" />
              )}
              <span>My Watching</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scheduleScope === 'all'}
              onClick={() => {
                userToggledScheduleRef.current = true;
                setScheduleScope('all');
              }}
              className={`rx-press-spring relative z-10 min-h-[30px] px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                scheduleScope === 'all'
                  ? 'rx-segmented-tab-active text-white'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {scheduleScope === 'all' && (
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[var(--rx-accent-bright)] shrink-0" />
              )}
              <span>All Airing</span>
            </button>
          </div>
        </div>

        {/* Compact single-line day strip */}
        <div className="rx-momentum-x w-full max-w-full min-w-0 box-border flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {DISPLAY_WEEKDAYS.map((dayIdx) => {
            const active = selectedWeekday === dayIdx;
            const isToday = dayIdx === new Date().getDay();
            return (
              <button
                key={dayIdx}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedWeekday(dayIdx)}
                className={`liquid-glass-pill min-h-[32px] px-3.5 text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
                  active ? 'is-active rx-toggle-squash' : ''
                }`}
              >
                <span>{WEEKDAY_LABELS[dayIdx]}</span>
                {isToday && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      active ? 'bg-current opacity-85' : 'bg-[var(--rx-accent-bright)]'
                    }`}
                    aria-label="Today"
                  />
                )}
              </button>
            );
          })}
        </div>

        {loading && (weeklyByDay[selectedWeekday]?.length ?? 0) === 0 ? (
          <LiquidGlassRailSkeleton count={5} cardWidthClass="w-[126px] sm:w-[138px]" />
        ) : (weeklyByDay[selectedWeekday]?.length ?? 0) === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <p className="text-xs text-zinc-400">
              {scheduleScope === 'watching'
                ? `Nothing on your Watching list airs ${WEEKDAY_LABELS[selectedWeekday]}.`
                : `No scheduled releases for ${WEEKDAY_LABELS[selectedWeekday]}.`}
            </p>
            {scheduleScope === 'watching' && (
              <button
                type="button"
                onClick={() => {
                  userToggledScheduleRef.current = true;
                  setScheduleScope('all');
                }}
                className="text-xs font-semibold text-zinc-200 hover:text-white underline underline-offset-4"
              >
                Show All Airing
              </button>
            )}
          </div>
        ) : (
          <div className="rx-momentum-x w-full max-w-full min-w-0 box-border flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {weeklyByDay[selectedWeekday].slice(0, 14).map((slot) => {
              const m = slot.media;
              const title = getPreferredTitle(m.title);
              const cover = preferences.dataSaver
                ? m.coverImage?.large || m.coverImage?.extraLarge || ''
                : m.coverImage?.extraLarge || m.coverImage?.large || '';
              const airDate = new Date(slot.airingAt * 1000);
              const localTime = airDate.toLocaleTimeString([], {
                hour: 'numeric',
                minute: '2-digit',
              });
              const hasAired = slot.airingAt * 1000 <= Date.now();
              return (
                <button
                  key={`wk-${slot.id}`}
                  type="button"
                  onClick={() => onSelectAnime(m)}
                  className="w-[126px] sm:w-[138px] shrink-0 text-left group active:scale-[0.98] transition-transform duration-150"
                >
                  <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#0D0E12]">
                    {cover ? (
                      <img
                        src={cover}
                        alt={title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : null}
                  </div>
                  <h3 className="pt-2 font-display text-[12px] font-semibold text-zinc-100 line-clamp-1 leading-snug group-hover:text-white">
                    {title}
                  </h3>
                  <p className="text-[11px] font-mono tabular-nums text-zinc-400 truncate mt-0.5">
                    Ep {slot.episode} · {hasAired ? localTime : formatCountdown(slot.airingAt)}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Recently Added Telegram Drops (flat #0B0C10 container with hairline dividers) */}
      <section className="w-full max-w-full min-w-0 box-border space-y-2.5">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <h2 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-white truncate">
            Recently Added Telegram Drops
          </h2>
          <span className="text-[11px] text-zinc-500 font-mono shrink-0">
            {user ? 'Live' : 'Sign in'}
          </span>
        </div>

        {telegramLinks.length === 0 ? (
          <p className="py-2 text-xs text-zinc-400">
            {user
              ? 'No Telegram drops have been added yet.'
              : 'Sign in with Google to view your friend group’s shared Telegram anime drops.'}
          </p>
        ) : (
          <div className="rounded-2xl bg-[#0D0E12] overflow-hidden divide-y divide-white/[0.08]">
            {visibleTelegramLinks.map((link) => {
              const isCopied = copiedLinkId === link.id;
              const metaLabel = link.qualityTag || link.buttonLabel || 'TG';
              return (
                <div
                  key={link.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 min-w-0 hover:bg-white/[0.025] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => link.anilistId > 0 && onSelectAnimeId(link.anilistId)}
                    disabled={link.anilistId <= 0}
                    className="min-w-0 flex-1 text-left disabled:cursor-default"
                  >
                    <div className="font-display text-[13.5px] font-semibold text-white truncate">
                      {link.animeTitle}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-400 truncate mt-0.5">
                      {metaLabel}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open Telegram drop for ${link.animeTitle}`}
                      className="w-9 h-9 rounded-full hover:bg-white/[0.08] text-sky-400 flex items-center justify-center transition-colors"
                    >
                      <Send className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyTelegramLink(link.id, link.url)}
                      aria-label={`Copy link for ${link.animeTitle}`}
                      className="w-9 h-9 rounded-full hover:bg-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center transition-colors"
                    >
                      {isCopied ? (
                        <Check className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
            {telegramLinks.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllTelegramDrops((prev) => !prev)}
                className="w-full min-h-[42px] px-4 text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/[0.03] inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                {showAllTelegramDrops ? (
                  <>
                    <span>Show Less</span>
                    <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    <span>Show {Math.min(12, telegramLinks.length) - 3} More</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </section>

      {/* 7. Upcoming & Coming Soon */}
      <section className="w-full max-w-full min-w-0 box-border space-y-2.5">
        <div className="flex items-center justify-between gap-4 min-w-0">
          <h2 className="font-display text-[15px] sm:text-base font-semibold tracking-tight text-white truncate">
            Upcoming &amp; Coming Soon
          </h2>
          <button
            onClick={onOpenExploreUpcoming}
            className="text-xs font-medium text-zinc-400 hover:text-white transition-colors shrink-0"
          >
            View all
          </button>
        </div>

        {loading ? (
          <LiquidGlassRailSkeleton count={5} cardWidthClass="w-36 sm:w-44" />
        ) : (
          <div className="rx-momentum-x w-full max-w-full min-w-0 box-border flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {dedupeUpcomingMedia(upcoming).slice(0, 12).map((anime) => {
              const title = getPreferredTitle(anime.title);
              const dateStr = formatAniListDate(anime.startDate, anime.season, anime.seasonYear);
              const entryStatus = watchlist[anime.id]?.status;
              const reminded = entryStatus === 'watch_later';
              const coverSrc = anime.coverImage?.large || anime.coverImage?.extraLarge || '';
              return (
                <article
                  key={anime.id}
                  className="w-36 sm:w-44 shrink-0 flex flex-col gap-1.5"
                >
                  <div className="rx-keep-white relative aspect-[2/3] w-full rounded-xl bg-[#0D0E12] overflow-hidden group">
                    <button
                      type="button"
                      onClick={() => onSelectAnime(anime)}
                      className="block w-full h-full text-left active:scale-[0.98] transition-transform duration-150"
                    >
                      {coverSrc && (
                        <img
                          src={coverSrc}
                          alt={title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleWatchLater(anime)}
                      aria-label={
                        reminded
                          ? `Remove reminder for ${title}`
                          : `Remind me when ${title} airs`
                      }
                      className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                        reminded
                          ? 'rx-theme-active-pill'
                          : 'bg-black/75 hover:bg-black/90 text-white'
                      }`}
                    >
                      {reminded ? (
                        <BellRing className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                      ) : (
                        <Bell className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectAnime(anime)}
                    className="px-0.5 text-left block w-full"
                  >
                    <h3 className="font-display text-xs sm:text-[13px] font-semibold text-white line-clamp-2 leading-snug hover:text-zinc-200">
                      {title}
                    </h3>
                    <p className="text-[11px] font-mono tabular-nums text-zinc-400 truncate mt-0.5">
                      {dateStr}
                    </p>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
