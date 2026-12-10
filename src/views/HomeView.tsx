import React, {Suspense, useEffect, useMemo, useRef, useState} from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  CalendarDays,
  Captions,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Mic,
  Play,
  Quote,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {useAppUpdater} from '../context/AppUpdateContext';
import {PosterGridSkeleton} from '../components/MediaPosterImage';
import {useVault} from '../context/VaultContext';
import {ANIME_QUOTES, getDailyAnimeQuoteIndex} from '../data/animeQuotes';
import {useResolvedImdbRating} from '../hooks/useResolvedImdbRating';
import {
  fetchAiringToday,
  fetchMediaDetail,
  fetchTrendingAnime,
  fetchUpcomingAnime,
  fetchWeeklyAiringForIds,
  fetchWeeklyAllAiring,
  formatAniListDate,
  formatCountdown,
  getPreferredTitle,
  isMangaMedia,
  stripHtml,
} from '../services/anilist';
import {
  deriveLinkAudioTracks,
  isDeadOrStaleStreamSite,
  matchLinksForAnime,
  sanitizeActiveSearchTemplates,
} from '../services/sheets';
import {APP_VERSION, fetchServerVersionInfo} from '../services/appMeta';
import {openExternalReaderUrl} from '../services/mangaReader';
import {isBookMedia} from '../services/mediaUtils';
import {isCinemaMedia} from '../services/tmdb';
import {isTelegramUrl} from '../services/videoLauncher';
import {
  fetchRecentViralMilestones,
  formatPulseCategoryBadge,
  mergeViralMilestones,
  OFFLINE_HALL_OF_FAME_MILESTONES,
  readCachedViralMilestonesSync,
  RECENT_SEASONAL_BREAKOUT_SEEDS,
  resolveMilestoneBackdrop,
} from '../services/viralMilestones';
import {
  AiringScheduleItem,
  AnimeMedia,
  AudioTrackOption,
  ViralMilestoneItem,
  WatchlistEntry,
} from '../types/anime';

const PopularityHeatmap = React.lazy(() =>
  import('../components/PopularityHeatmap').then((m) => ({default: m.PopularityHeatmap}))
);

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const DISPLAY_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun

interface HomeViewProps {
  onSelectAnime: (anime: AnimeMedia) => void;
  onSelectAnimeId: (id: number, options?: {scrollTo?: 'launcher'}) => void;
  onOpenExploreUpcoming: () => void;
  onOpenWallpapers?: () => void;
}

const FALLBACK_HERO = '/src/assets/images/anivault_hero_backdrop_1795958439511.jpg';

const HOME_SWR_KEY = 'ryuxy_home_swr_v1';
const HOME_SWR_TTL_MS = 15 * 60 * 1000;

interface HomeSwrSnapshot {
  ts: number;
  trending: AnimeMedia[];
  airingToday: AiringScheduleItem[];
  weeklyAllAiring: AiringScheduleItem[];
  upcoming: AnimeMedia[];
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
  onOpenWallpapers,
}) => {
  const {
    user,
    watchlist,
    watchlistArray,
    announcement,
    upsertWatchlist,
    incrementEpisode,
    directLinks,
    searchTemplates,
    hiddenStreamSites,
    preferences,
    spotlightOverride,
    viralMilestones,
  } = useVault();
  const {
    hasUpdate,
    release,
    isCurrentReleaseSkipped,
    openModal: openUpdateModal,
  } = useAppUpdater();

  const initialSwr = useMemo(() => loadHomeSwr(), []);
  const [trending, setTrending] = useState<AnimeMedia[]>(() => initialSwr?.trending ?? []);
  const [spotlightMedia, setSpotlightMedia] = useState<AnimeMedia | null>(null);
  const [airingToday, setAiringToday] = useState<AiringScheduleItem[]>(() => initialSwr?.airingToday ?? []);
  const [weeklyAllAiring, setWeeklyAllAiring] = useState<AiringScheduleItem[]>(() => initialSwr?.weeklyAllAiring ?? []);
  const [weeklySchedule, setWeeklySchedule] = useState<AiringScheduleItem[]>([]);
  const [scheduleScope, setScheduleScope] = useState<'watching' | 'all'>('watching');
  const userToggledScheduleRef = useRef(false);
  const [selectedWeekday, setSelectedWeekday] = useState<number>(() => new Date().getDay());
  const [dismissedAnnouncementMsg, setDismissedAnnouncementMsg] = useState('');
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);
  const [dismissedQuoteBanner, setDismissedQuoteBanner] = useState(false);
  const [quoteOffset, setQuoteOffset] = useState(0);
  const [serverVersion, setServerVersion] = useState<string | null>(null);
  const [heatmapOpen, setHeatmapOpen] = useState(false);
  const [upcoming, setUpcoming] = useState<AnimeMedia[]>(() => initialSwr?.upcoming ?? []);
  const [loading, setLoading] = useState(() => !initialSwr);
  const [error, setError] = useState('');
  const [heroIdx, setHeroIdx] = useState(0);
  const [showAllTelegramDrops, setShowAllTelegramDrops] = useState(false);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [sharingMilestoneId, setSharingMilestoneId] = useState<string | null>(null);
  const [brokenMilestoneCovers, setBrokenMilestoneCovers] = useState<Record<string, boolean>>({});
  const [liveMilestones, setLiveMilestones] = useState<ViralMilestoneItem[]>(() => {
    const cached = readCachedViralMilestonesSync();
    return cached && cached.length > 0 ? cached : [];
  });
  const [pulseLoading, setPulseLoading] = useState<boolean>(() => {
    const cached = readCachedViralMilestonesSync();
    return !(cached && cached.length > 0);
  });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchRecentViralMilestones({
        signal: controller.signal,
        onUpdate: (fresh) => {
          if (active && !controller.signal.aborted && fresh.length > 0) {
            setLiveMilestones(fresh);
            setPulseLoading(false);
          }
        },
      })
        .then((items) => {
          if (active && !controller.signal.aborted) {
            if (items.length > 0) {
              setLiveMilestones(items);
            }
            setPulseLoading(false);
          }
        })
        .catch(() => {
          if (active) setPulseLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    fetchServerVersionInfo()
      .then((info) => {
        if (info?.version) setServerVersion(info.version);
      })
      .catch(() => undefined);
  }, []);

  const continueWatchingList = useMemo(
    () => watchlistArray.filter((entry) => entry.status === 'watching').slice(0, 12),
    [watchlistArray]
  );

  const resolveContinueAction = (entry: WatchlistEntry) => {
    const isBook = isBookMedia({id: entry.anilistId, type: entry.mediaType, format: entry.format});
    const isManga = !isBook && isMangaMedia({type: entry.mediaType, format: entry.format});
    const watched = Math.max(0, entry.episodesWatched || 0);
    const totalEps = entry.totalEpisodes || null;
    const nextEp = totalEps && watched >= totalEps ? Math.max(1, watched) : watched + 1;
    const incrementLabel = isBook
      ? '+1 Pg'
      : isManga
      ? '+1 Ch'
      : entry.format === 'MOVIE'
      ? 'Watched'
      : '+1 Ep';

    if (isBook) {
      return {
        kind: 'launcher' as const,
        label: watched > 0 ? `Read Pg ${watched}` : 'Read Book',
        nextEp,
        incrementLabel,
        isBook,
        isManga,
      };
    }

    if (isManga) {
      return {
        kind: 'launcher' as const,
        label: `Read Ch ${nextEp}`,
        nextEp,
        incrementLabel,
        isBook,
        isManga,
      };
    }

    const preferredTrack: AudioTrackOption =
      preferences.defaultAudio === 'eng_dub' || preferences.defaultAudio === 'hindi_dub'
        ? preferences.defaultAudio
        : 'sub';

    const matchedLinks = matchLinksForAnime(
      directLinks,
      entry.anilistId,
      [entry.title],
      entry.mediaType
    );
    const tgDrops = matchedLinks.filter((l) => l.platformType === 'telegram' && Boolean(l.url));
    const bestTgDrop =
      tgDrops.find((l) => deriveLinkAudioTracks(l).includes(preferredTrack)) || tgDrops[0];
    if (bestTgDrop) {
      return {
        kind: 'telegram' as const,
        label: bestTgDrop.buttonLabel || 'Telegram',
        url: bestTgDrop.url,
        nextEp,
        incrementLabel,
        isBook,
        isManga,
      };
    }

    const webDrops = matchedLinks.filter((l) => l.platformType === 'website' && Boolean(l.url));
    const bestWebDrop =
      webDrops.find((l) => deriveLinkAudioTracks(l).includes(preferredTrack)) || webDrops[0];
    if (bestWebDrop && !isDeadOrStaleStreamSite(bestWebDrop.buttonLabel, bestWebDrop.url)) {
      return {
        kind: 'mirror' as const,
        label: bestWebDrop.buttonLabel || 'Mirror',
        url: bestWebDrop.url,
        nextEp,
        incrementLabel,
        isBook,
        isManga,
      };
    }

    const hiddenSet = new Set((hiddenStreamSites || []).map((s) => s.toLowerCase()));
    const activeMirrors = sanitizeActiveSearchTemplates(searchTemplates).filter(
      (t) => !hiddenSet.has(t.id.toLowerCase()) && !hiddenSet.has(t.name.toLowerCase())
    );
    const lastUrl = entry.lastUsedSiteUrl?.trim();
    const lastName = entry.lastUsedSiteName?.trim();
    const hasValidLastSite =
      Boolean(lastUrl && /^https?:\/\//i.test(lastUrl)) &&
      !isDeadOrStaleStreamSite(lastName, lastUrl) &&
      !(lastName && hiddenSet.has(lastName.toLowerCase())) &&
      (activeMirrors.length === 0 ||
        activeMirrors.some(
          (m) =>
            (lastName && m.name.toLowerCase() === lastName.toLowerCase()) ||
            (lastUrl && lastUrl.toLowerCase().includes(m.id.toLowerCase()))
        ));
    if (hasValidLastSite && lastUrl) {
      return {
        kind: 'mirror' as const,
        label: lastName || activeMirrors[0]?.name || 'Mirror',
        url: lastUrl,
        nextEp,
        incrementLabel,
        isBook,
        isManga,
      };
    }

    return {
      kind: 'launcher' as const,
      label: entry.format === 'MOVIE' ? 'Watch Movie' : `Watch Ep ${nextEp}`,
      nextEp,
      incrementLabel,
      isBook,
      isManga,
    };
  };

  const displayMilestones = useMemo<ViralMilestoneItem[]>(() => {
    const merged = mergeViralMilestones(
      viralMilestones,
      liveMilestones,
      OFFLINE_HALL_OF_FAME_MILESTONES,
      !isOnline,
      10
    );
    if (merged.length > 0) return merged;
    if (pulseLoading && isOnline) return [];
    return RECENT_SEASONAL_BREAKOUT_SEEDS;
  }, [viralMilestones, liveMilestones, isOnline, pulseLoading]);

  const handleShareMilestone = async (item: ViralMilestoneItem) => {
    setSharingMilestoneId(item.id);
    try {
      const {generateViralMilestoneShareCardBlob, shareOrDownloadCardBlob} = await import(
        '../services/shareCard'
      );
      const blob = await generateViralMilestoneShareCardBlob({
        animeTitle: item.animeTitle,
        seasonEpisodeLabel: item.seasonEpisodeLabel,
        rating: item.rating,
        ratingSource: 'IMDb',
        hypeTag: item.hypeTag,
        coverImage: resolveMilestoneBackdrop(item) || undefined,
      });
      await shareOrDownloadCardBlob({
        blob,
        fileName: `ryuxy-pulse-${item.animeTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
        title: `${item.animeTitle} — ${item.rating.toFixed(1)} IMDb`,
        text: `${item.animeTitle} (${item.seasonEpisodeLabel}) scored ${item.rating.toFixed(1)} IMDb on Ryuxy!`,
      });
    } catch {
      // ignore cancelled share
    } finally {
      setSharingMilestoneId((curr) => (curr === item.id ? null : curr));
    }
  };

  useEffect(() => {
    let active = true;
    if (!initialSwr) {
      setLoading(true);
    }
    setError('');

    Promise.allSettled([
      fetchTrendingAnime(1, 14),
      fetchAiringToday(48),
      fetchUpcomingAnime(1, 12),
      fetchWeeklyAllAiring(),
    ])
      .then(([trendSettled, airingSettled, upSettled, weeklySettled]) => {
        if (!active) return;
        const trendRes = trendSettled.status === 'fulfilled' ? trendSettled.value : [];
        const airingRes = airingSettled.status === 'fulfilled' ? airingSettled.value : [];
        const upRes = upSettled.status === 'fulfilled' ? upSettled.value : [];
        const weeklyAllRes = weeklySettled.status === 'fulfilled' ? weeklySettled.value : [];

        if (
          trendSettled.status === 'rejected' &&
          airingSettled.status === 'rejected' &&
          upSettled.status === 'rejected' &&
          !initialSwr
        ) {
          setError('Unable to reach AniList.');
          return;
        }

        const seen = new Set<number>();
        const dedupAiring = airingRes
          .filter((item) => {
            if (seen.has(item.media.id)) return false;
            seen.add(item.media.id);
            return true;
          })
          .slice(0, 12);
        const nextWeekly = weeklyAllRes.length > 0 ? weeklyAllRes : airingRes;

        if (trendRes.length > 0) setTrending(trendRes);
        if (dedupAiring.length > 0) setAiringToday(dedupAiring);
        if (nextWeekly.length > 0) setWeeklyAllAiring(nextWeekly);
        if (upRes.length > 0) setUpcoming(upRes);

        try {
          const snapshot: HomeSwrSnapshot = {
            ts: Date.now(),
            trending: trendRes.length > 0 ? trendRes : initialSwr?.trending ?? [],
            airingToday: dedupAiring.length > 0 ? dedupAiring : initialSwr?.airingToday ?? [],
            weeklyAllAiring: nextWeekly.length > 0 ? nextWeekly : initialSwr?.weeklyAllAiring ?? [],
            upcoming: upRes.length > 0 ? upRes : initialSwr?.upcoming ?? [],
          };
          if (snapshot.trending.length > 0 || snapshot.airingToday.length > 0) {
            localStorage.setItem(HOME_SWR_KEY, JSON.stringify(snapshot));
          }
        } catch {
          // ignore quota errors
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialSwr]);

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
    const base = trending.slice(0, 5);
    if (!spotlightMedia) return base;
    return [spotlightMedia, ...base.filter((m) => m.id !== spotlightMedia.id)].slice(0, 5);
  }, [trending, spotlightMedia]);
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
      setTimeout(() => setCopiedLinkId((curr) => (curr === id ? null : curr)), 1800);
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
  const dailyQuote = ANIME_QUOTES[getDailyAnimeQuoteIndex(quoteOffset)];
  const showQuoteBanner = Boolean(
    !showUpdateBanner && !showAnnouncementBanner && !dismissedQuoteBanner && dailyQuote
  );

  return (
    <div className="space-y-4 pb-28 lg:pb-8">
      {/* Unified Slim Top Banner (APK Update takes priority over Broadcast Announcement) */}
      {showUpdateBanner && (
        <div className="rx-glass-card rounded-xl px-3 py-1.5 my-0.5 flex items-center justify-between gap-2.5 border border-emerald-400/40 bg-emerald-500/10">
          <div className="flex items-center gap-2 min-w-0">
            <Download className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
            <p className="text-xs font-medium text-[var(--rx-text)] truncate">
              Ryuxy {release?.tagName || release?.name || serverVersion || 'update'} available
              {serverVersion && serverVersion !== APP_VERSION ? ` (Server ${serverVersion})` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={openUpdateModal}
              className="rx-pill-cta min-h-[28px] px-2.5 rounded-lg text-white text-[11px] font-semibold whitespace-nowrap"
            >
              Update
            </button>
            <button
              type="button"
              onClick={() => setDismissedUpdateBanner(true)}
              aria-label="Dismiss update banner"
              className="h-7 w-7 rounded-lg hover:bg-white/10 flex items-center justify-center text-[var(--rx-text-muted)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {showAnnouncementBanner && announcement && (
        <div
          className={`rx-glass-card rounded-xl px-3 py-1.5 my-0.5 flex items-center justify-between gap-2.5 border ${
            announcement.tone === 'amber'
              ? 'border-amber-400/40 bg-amber-500/10 text-amber-300'
              : announcement.tone === 'violet'
              ? 'border-violet-400/40 bg-violet-500/10 text-violet-300'
              : 'border-[var(--rx-accent)]/45 bg-[var(--rx-accent-soft)] text-[var(--rx-text)]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Megaphone className="w-3.5 h-3.5 shrink-0 text-[var(--rx-accent-bright)]" />
            <p className="text-xs font-medium leading-snug line-clamp-2">{announcement.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setDismissedAnnouncementMsg(announcement.message)}
            aria-label="Dismiss announcement"
            className="h-7 w-7 rounded-lg hover:bg-white/10 flex items-center justify-center shrink-0 text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {showQuoteBanner && dailyQuote && (
        <div className="rx-glass-card rounded-xl px-3.5 py-2.5 my-0.5 flex items-start justify-between gap-2.5 border border-[var(--rx-accent)]/25 bg-[var(--rx-surface)]/80">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Quote className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--rx-accent-bright)]" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11px] sm:text-xs text-[var(--rx-text)] italic leading-relaxed">
                “{dailyQuote.quote}”
              </p>
              <p className="text-[10px] sm:text-[11px] text-[var(--rx-text-muted)] font-medium">
                — {dailyQuote.character}
                {dailyQuote.anime ? ` • ${dailyQuote.anime}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setQuoteOffset((n) => n + 1)}
              aria-label="Next anime quote"
              title="Another quote"
              className="h-6 w-6 rounded-lg hover:bg-white/10 flex items-center justify-center text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] transition"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setDismissedQuoteBanner(true)}
              aria-label="Dismiss daily quote"
              className="h-6 w-6 rounded-lg hover:bg-white/10 flex items-center justify-center text-[var(--rx-text-muted)] hover:text-[var(--rx-text)] transition"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Continue Watching Horizontal Swipeable Rail */}
      {continueWatchingList.length > 0 && (
        <section
          aria-label="Continue Watching"
          className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-0.5"
        >
          {continueWatchingList.map((cw) => {
            const action = resolveContinueAction(cw);
            const unitText = action.isBook
              ? cw.totalEpisodes
                ? `Pg ${cw.episodesWatched} / ${cw.totalEpisodes}`
                : `Pg ${cw.episodesWatched}`
              : action.isManga
              ? cw.totalEpisodes
                ? `Ch ${cw.episodesWatched} / ${cw.totalEpisodes}`
                : `Ch ${cw.episodesWatched}`
              : cw.format === 'MOVIE'
              ? cw.episodesWatched >= 1
                ? 'Watched'
                : 'Movie'
              : cw.totalEpisodes
              ? `Ep ${cw.episodesWatched} / ${cw.totalEpisodes}${
                  cw.mediaStatus === 'RELEASING' ? '+' : ''
                }`
              : `Ep ${cw.episodesWatched} · Ongoing`;

            return (
              <div
                key={`cw-${cw.anilistId}`}
                className={`rx-glass-card rounded-2xl px-2.5 py-2 sm:px-3 sm:py-2.5 flex items-center justify-between gap-2.5 border-[var(--rx-accent)]/40 snap-start shrink-0 ${
                  continueWatchingList.length === 1
                    ? 'w-full'
                    : 'w-[calc(100vw-2.25rem)] sm:w-[440px]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectAnimeId(cw.anilistId)}
                    className="w-10 aspect-[2/3] rounded-lg overflow-hidden bg-[var(--rx-bg)] shrink-0 border border-[var(--rx-border)]"
                  >
                    {cw.coverImage ? (
                      <img
                        src={cw.coverImage}
                        alt={cw.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--rx-accent-text)] leading-none">
                      {action.isBook || action.isManga ? 'Continue Reading' : 'Continue Watching'}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectAnimeId(cw.anilistId)}
                      className="text-left block w-full mt-0.5"
                    >
                      <h2 className="font-display text-xs sm:text-sm font-bold text-[var(--rx-text)] truncate hover:text-[var(--rx-accent-text)]">
                        {cw.title}
                      </h2>
                    </button>
                    <div className="text-[11px] font-mono text-[var(--rx-text-muted)] tabular-nums truncate">
                      {unitText}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void incrementEpisode(cw)}
                    className="rx-pill-cta min-h-[34px] px-2.5 rounded-xl text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>{action.incrementLabel}</span>
                  </button>
                  {action.kind === 'telegram' ? (
                    <button
                      type="button"
                      onClick={() => void openExternalReaderUrl(action.url)}
                      className="min-h-[34px] max-w-[116px] px-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Send className="w-3 h-3 text-sky-300 shrink-0" />
                      <span className="truncate">{action.label}</span>
                    </button>
                  ) : action.kind === 'mirror' ? (
                    <button
                      type="button"
                      onClick={() => void openExternalReaderUrl(action.url)}
                      className="min-h-[34px] max-w-[116px] px-2.5 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text)] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3 h-3 text-[var(--rx-secondary)] shrink-0" />
                      <span className="truncate">{action.label}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectAnimeId(cw.anilistId, {scrollTo: 'launcher'})}
                      className="min-h-[34px] max-w-[116px] px-2.5 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-accent)]/45 text-[var(--rx-text)] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 text-[var(--rx-accent-bright)] shrink-0" />
                      <span className="truncate">{action.label}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Hero Banner Carousel (Compact Above-the-Fold) */}
      <section
        onTouchStart={handleHeroTouchStart}
        onTouchMove={handleHeroTouchMove}
        onTouchEnd={handleHeroTouchEnd}
        className="relative rounded-3xl overflow-hidden bg-slate-950 border border-[var(--rx-border)] min-h-[245px] sm:min-h-[305px] flex items-end select-none"
      >
        {loading && !currentHero ? (
          <div className="w-full h-[245px] sm:h-[305px] bg-white/5 animate-pulse" />
        ) : currentHero ? (
          <>
            {!preferences.dataSaver ? (
              <img
                src={currentHero.bannerImage || currentHero.coverImage.extraLarge || FALLBACK_HERO}
                alt={getPreferredTitle(currentHero.title)}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = FALLBACK_HERO;
                }}
                className="absolute inset-0 w-full h-full object-cover opacity-75 transition-opacity duration-500"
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
            <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/55 to-black/15" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/40 to-transparent" />

            <div className="relative z-10 w-full px-4 sm:px-7 pt-4 pb-9 sm:pb-10 flex flex-col gap-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--rx-secondary)]">
                {isPinnedHeroSlide ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span className="px-2 py-0.5 rounded-md bg-[var(--rx-accent)] text-white text-[11px] font-bold">
                      Featured Spotlight
                    </span>
                    {spotlightOverride?.customTagline && (
                      <span className="text-amber-200 font-semibold truncate max-w-[240px]">
                        · {spotlightOverride.customTagline}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <Flame className="w-3.5 h-3.5" />
                    <span>Trending Spotlight #{safeHeroIdx + 1}</span>
                  </>
                )}
                {heroResolvedRating ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 font-mono text-amber-300 text-[11px] tabular-nums font-semibold">
                    ★ {heroResolvedRating.rating.toFixed(1)}
                    {heroResolvedRating.source === 'imdb'
                      ? ' IMDb'
                      : heroResolvedRating.source === 'tmdb'
                      ? ' TMDB'
                      : ''}
                  </span>
                ) : null}
                {typeof currentHero.seasonsCount === 'number' && currentHero.seasonsCount >= 2 && (
                  <span className="px-2 py-0.5 rounded-full bg-white/15 text-white text-[11px]">
                    {currentHero.seasonsCount} Seasons
                  </span>
                )}
              </div>

              <h1 className="font-display text-xl sm:text-3xl font-bold text-white leading-tight line-clamp-2 [text-wrap:balance]">
                {getPreferredTitle(currentHero.title)}
              </h1>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 tabular-nums">
                <span>{currentHero.format?.replace('_', ' ') || 'TV'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentHero.episodes ? `${currentHero.episodes} Episodes` : 'Ongoing'}
                </span>
                {currentHero.genres.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{currentHero.genres.slice(0, 3).join(' / ')}</span>
                  </>
                )}
                {heroAudioFlags.sub && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/15 text-white text-[10px]">
                    <Captions className="w-3 h-3" /> Sub
                  </span>
                )}
                {heroAudioFlags.eng && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/15 text-white text-[10px]">
                    <Mic className="w-3 h-3" /> Eng
                  </span>
                )}
                {heroAudioFlags.hindi && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400/25 text-amber-200 text-[10px] font-bold">
                    HI
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm text-slate-200 line-clamp-2 leading-relaxed">
                {stripHtml(currentHero.description)}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  onClick={() => onSelectAnime(currentHero)}
                  className="rx-pill-cta min-h-[42px] px-4 sm:px-5 rounded-xl text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>Watch &amp; Track</span>
                </button>
                <button
                  onClick={() =>
                    void upsertWatchlist(currentHero, {status: 'watch_later'})
                  }
                  className="min-h-[42px] px-3.5 sm:px-4 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white font-medium text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {watchlist[currentHero.id]?.status === 'watch_later' ? (
                    <BellRing className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
                  ) : (
                    <Bell className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {watchlist[currentHero.id]?.status === 'watch_later'
                      ? 'Saved Later'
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

      {onOpenWallpapers && (
        <button
          type="button"
          onClick={onOpenWallpapers}
          className="w-full rx-glass-card rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 hover:border-[var(--rx-accent)]/50 transition-colors text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0">
              <ImageIcon className="w-4 h-4" />
            </span>
            <span className="font-display text-xs sm:text-sm font-bold text-[var(--rx-text)] truncate">
              AI Wallpaper &amp; PFP Finder
            </span>
          </div>
          <span className="rx-pill-cta min-h-[34px] px-3 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Open</span>
          </span>
        </button>
      )}

      {/* Always-Visible Auto-Updated Ryuxy Pulse & News Board */}
      <section aria-label="Ryuxy Pulse & News Board" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)] truncate">
              Ryuxy Pulse &amp; News Board
            </h2>
          </div>
          <span className="text-[11px] font-mono text-amber-300/90 shrink-0">
            {!isOnline && liveMilestones.length === 0
              ? 'Hall of Fame (Offline)'
              : 'Live Anime • Cinema • Manga'}
          </span>
        </div>

        <div className="flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1.5">
          {displayMilestones.length === 0 && pulseLoading ? (
            Array.from({length: 4}).map((_, idx) => (
              <div
                key={`pulse-skel-${idx}`}
                className="w-[272px] shrink-0 snap-start rounded-2xl overflow-hidden border border-white/10 bg-[#0a0e1a] animate-pulse"
              >
                <div className="h-[138px] bg-white/[0.05]" />
                <div className="p-3.5 space-y-2.5">
                  <div className="h-5 w-36 rounded-md bg-white/[0.06]" />
                  <div className="h-4 w-full rounded bg-white/[0.07]" />
                  <div className="h-3.5 w-3/4 rounded bg-white/[0.05]" />
                  <div className="flex gap-2 pt-1">
                    <div className="h-9 flex-1 rounded-xl bg-white/[0.07]" />
                    <div className="h-9 w-20 rounded-xl bg-white/[0.06]" />
                  </div>
                </div>
              </div>
            ))
          ) : (
            displayMilestones.map((item) => {
              const safeSocialUrl =
                item.instagramUrl && /^https?:\/\//i.test(item.instagramUrl.trim())
                  ? item.instagramUrl.trim()
                  : null;
              const safeStoryUrl =
                item.storyUrl && /^https?:\/\//i.test(item.storyUrl.trim())
                  ? item.storyUrl.trim()
                  : safeSocialUrl;
              const isBroken = Boolean(brokenMilestoneCovers[item.id]);
              const isSharing = sharingMilestoneId === item.id;
              const backdropUrl = resolveMilestoneBackdrop(item);
              const categoryLabel = formatPulseCategoryBadge(item);
              const upperTag = (item.hypeTag || '').toUpperCase();
              const badgeTone =
                upperTag.includes('NEW') || upperTag.includes('ANNOUNC')
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : upperTag.includes('LIVE')
                  ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                  : upperTag.includes('MANGA')
                  ? 'bg-violet-500/15 border-violet-400/40 text-violet-200'
                  : 'bg-amber-500/15 border-amber-400/40 text-amber-200';

              return (
                <article
                  key={item.id}
                  className="w-[272px] shrink-0 snap-start rounded-2xl overflow-hidden border border-white/12 hover:border-amber-400/40 bg-[#0a0e1a]/95 flex flex-col shadow-xl group transition-colors"
                >
                  {/* Clean 16:9 Top Media Banner (zero text collision) */}
                  <div className="relative h-[138px] w-full overflow-hidden bg-[#06080f] shrink-0">
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(circle at 75% 25%, rgba(245,196,81,0.22), rgba(15,23,42,0.92) 65%, #06080f 100%)',
                      }}
                    />
                    {backdropUrl && !isBroken && (
                      <img
                        src={backdropUrl}
                        alt={item.animeTitle}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenMilestoneCovers((prev) => ({...prev, [item.id]: true}))
                        }
                        className="relative z-[1] w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#0a0e1a] via-[#0a0e1a]/50 to-transparent z-[2]" />
                    {item.isStaffPinned && (
                      <span className="absolute top-2.5 right-2.5 z-[3] px-2 py-0.5 rounded-md bg-[var(--rx-accent)] text-white text-[9.5px] font-bold uppercase tracking-wider shadow-md">
                        Pinned
                      </span>
                    )}
                  </div>

                  {/* Spacious Editorial Body */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold uppercase tracking-wide truncate ${badgeTone}`}
                        >
                          {categoryLabel}
                        </span>
                        {!categoryLabel.includes('IMDb') && item.rating > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/12 font-mono text-[10px] font-bold text-amber-300 tabular-nums shrink-0">
                            {item.rating.toFixed(1)} IMDb
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (item.anilistId) onSelectAnimeId(item.anilistId);
                        }}
                        disabled={!item.anilistId}
                        className="text-left block w-full disabled:cursor-default space-y-1"
                      >
                        <h3 className="font-display text-sm font-bold text-white line-clamp-2 leading-snug group-hover:text-amber-200 transition-colors">
                          {item.animeTitle}
                        </h3>
                        <p className="text-[11px] font-mono text-[var(--rx-accent-text)] truncate">
                          {item.seasonEpisodeLabel}
                        </p>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      {item.anilistId ? (
                        <button
                          type="button"
                          onClick={() => onSelectAnimeId(item.anilistId!)}
                          className="flex-1 min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-[11px] font-semibold text-white whitespace-nowrap transition-colors"
                        >
                          View Details
                        </button>
                      ) : safeStoryUrl ? (
                        <a
                          href={safeStoryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-[11px] font-semibold text-white inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                        >
                          <span>Read Full Story</span>
                          <span aria-hidden="true">↗</span>
                        </a>
                      ) : null}

                      {item.anilistId && safeSocialUrl && (
                        <a
                          href={safeSocialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Read story for ${item.animeTitle}`}
                          className="min-h-[38px] px-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-[11px] font-semibold text-rose-200 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                        >
                          <span>Story ↗</span>
                        </a>
                      )}

                      <button
                        type="button"
                        disabled={isSharing}
                        onClick={() => void handleShareMilestone(item)}
                        aria-label={`Share ${item.animeTitle} pulse card`}
                        className="min-h-[38px] px-3 rounded-xl bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/40 text-[11px] font-semibold text-amber-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60 transition-colors"
                      >
                        {isSharing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                        <span>Story</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* Airing Today / Next 48h */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--rx-secondary)]" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)]">
              New Episodes Airing Today
            </h2>
          </div>
          <span className="text-xs text-[var(--rx-text-muted)] font-mono tabular-nums">
            {airingToday.length} drops
          </span>
        </div>

        {loading ? (
          <PosterGridSkeleton
            count={6}
            density="3col"
            gridClass="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5"
          />
        ) : (
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {airingToday.map((slot) => {
              const m = slot.media;
              const title = getPreferredTitle(m.title);
              const cover = preferences.dataSaver
                ? m.coverImage.large || m.coverImage.extraLarge || ''
                : m.coverImage.extraLarge || m.coverImage.large || '';
              return (
                <button
                  key={slot.id}
                  onClick={() => onSelectAnime(m)}
                  className="rx-glass-card w-36 sm:w-44 shrink-0 text-left group rounded-2xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:border-[var(--rx-secondary)]/50"
                >
                  <div className="relative aspect-[2/3] bg-[var(--rx-bg)]">
                    {cover ? (
                      <img
                        src={cover}
                        alt={title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
                    <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-white font-semibold">Ep {slot.episode}</span>
                      <span className="text-[var(--rx-secondary)] font-semibold">
                        {formatCountdown(slot.airingAt)}
                      </span>
                    </div>
                  </div>
                  <div className="p-2">
                    <h3 className="font-display text-xs sm:text-sm font-semibold text-[var(--rx-text)] line-clamp-2 leading-snug group-hover:text-[var(--rx-accent-text)] transition-colors">
                      {title}
                    </h3>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Weekly Airing Schedule (Mon–Sun) */}
      <section className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[var(--rx-accent-bright)]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)]">
                Weekly Airing Schedule
              </h2>
              <p className="text-[11px] text-[var(--rx-text-muted)]">
                Local broadcast times · includes episodes that aired earlier today
              </p>
            </div>
          </div>

          <div
            className="inline-flex items-center rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] p-1 gap-1"
            role="tablist"
            aria-label="Weekly schedule filter"
          >
            <button
              type="button"
              role="tab"
              aria-selected={scheduleScope === 'watching'}
              onClick={() => {
                userToggledScheduleRef.current = true;
                setScheduleScope('watching');
              }}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition ${
                scheduleScope === 'watching'
                  ? 'rx-pill-cta text-white'
                  : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
              }`}
            >
              My Watching
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scheduleScope === 'all'}
              onClick={() => {
                userToggledScheduleRef.current = true;
                setScheduleScope('all');
              }}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold transition ${
                scheduleScope === 'all'
                  ? 'rx-pill-cta text-white'
                  : 'text-[var(--rx-text-muted)] hover:text-[var(--rx-text)]'
              }`}
            >
              All Airing
            </button>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {DISPLAY_WEEKDAYS.map((dayIdx) => {
            const count = weeklyByDay[dayIdx]?.length ?? 0;
            const active = selectedWeekday === dayIdx;
            const isToday = dayIdx === new Date().getDay();
            return (
              <button
                key={dayIdx}
                type="button"
                onClick={() => setSelectedWeekday(dayIdx)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition ${
                  active
                    ? 'rx-pill-cta text-white'
                    : 'bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] text-[var(--rx-text-muted)] border border-[var(--rx-border)]'
                }`}
              >
                <span>{isToday ? `${WEEKDAY_LABELS[dayIdx]} · Today` : WEEKDAY_LABELS[dayIdx]}</span>
                {count > 0 && (
                  <span className="font-mono text-[10px] opacity-80">({count})</span>
                )}
              </button>
            );
          })}
        </div>

        {(weeklyByDay[selectedWeekday]?.length ?? 0) === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 py-2">
            <p className="text-xs text-[var(--rx-text-muted)]">
              {scheduleScope === 'watching'
                ? `No shows from your Watching list air on ${WEEKDAY_LABELS[selectedWeekday]}.`
                : `No scheduled releases found for ${WEEKDAY_LABELS[selectedWeekday]}.`}
            </p>
            {scheduleScope === 'watching' && (
              <button
                type="button"
                onClick={() => {
                  userToggledScheduleRef.current = true;
                  setScheduleScope('all');
                }}
                className="text-xs font-semibold text-[var(--rx-accent-text)] hover:underline"
              >
                Switch to All Airing →
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {weeklyByDay[selectedWeekday].slice(0, scheduleScope === 'all' ? 12 : 9).map((slot) => {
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
                  onClick={() => onSelectAnime(slot.media)}
                  className="rounded-xl bg-[var(--rx-bg)] border border-[var(--rx-border)] hover:border-[var(--rx-accent)]/50 p-2.5 flex items-center gap-3 text-left transition"
                >
                  {slot.media.coverImage?.large && (
                    <img
                      src={slot.media.coverImage.large}
                      alt={getPreferredTitle(slot.media.title)}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-10 h-14 rounded-lg object-cover shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--rx-text)] truncate">
                      {getPreferredTitle(slot.media.title)}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--rx-accent-text)] mt-0.5 truncate">
                      Ep {slot.episode} · {localTime} ·{' '}
                      {hasAired ? 'Aired' : formatCountdown(slot.airingAt)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Friend Watchlist Popularity Heatmap (D3.js, Collapsible by default) */}
      <section className="space-y-2.5">
        <button
          type="button"
          onClick={() => setHeatmapOpen((v) => !v)}
          className="w-full rx-glass-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3 hover:border-[var(--rx-accent)]/45 transition-colors text-left"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BarChart3 className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
            <span className="font-display text-sm font-bold text-[var(--rx-text)] truncate">
              Friend Watchlist Popularity Heatmap
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--rx-accent-text)] shrink-0">
            <span>{heatmapOpen ? 'Hide' : 'Show'}</span>
            {heatmapOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>
        {heatmapOpen && (
          <Suspense fallback={null}>
            <PopularityHeatmap
              knownMedia={[...trending, ...upcoming, ...airingToday.map((a) => a.media)]}
              onSelectAnimeId={onSelectAnimeId}
            />
          </Suspense>
        )}
      </section>

      {/* Recently Added Telegram Links */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-sky-400" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--rx-text)]">
              Recently Added Telegram Drops
            </h2>
          </div>
          <span className="text-xs text-[var(--rx-text-muted)]">
            {user ? 'Live Firestore Sync' : 'Sign in to sync'}
          </span>
        </div>

        {telegramLinks.length === 0 ? (
          <div className="rx-glass-card rounded-2xl p-5 text-xs text-[var(--rx-text-muted)]">
            {user
              ? 'No Telegram drops have been added yet. Open any anime and tap "+ Add Link" (Staff) or submit a community link in Friends → Requests.'
              : 'Sign in with Google to view your friend group’s shared Telegram anime drops.'}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleTelegramLinks.map((link) => {
                const isCopied = copiedLinkId === link.id;
                return (
                  <div
                    key={link.id}
                    className="rx-glass-card rounded-2xl hover:border-sky-400/45 p-4 flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-sky-400 truncate">
                        {link.qualityTag || 'Telegram Drop'}
                      </div>
                      <h3 className="font-display text-sm font-semibold text-[var(--rx-text)] truncate">
                        {link.animeTitle}
                      </h3>
                      <p className="text-xs text-[var(--rx-text-muted)] line-clamp-1">{link.buttonLabel}</p>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[40px] rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Open</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyTelegramLink(link.id, link.url)}
                        aria-label={`Copy link for ${link.animeTitle}`}
                        className="min-h-[40px] min-w-[40px] rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-[var(--rx-text)] flex items-center justify-center transition-colors"
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {link.anilistId > 0 && (
                        <button
                          onClick={() => onSelectAnimeId(link.anilistId)}
                          className="min-h-[40px] px-3 rounded-xl bg-[var(--rx-bg)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-medium text-[var(--rx-text)] transition-colors"
                        >
                          Details
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {telegramLinks.length > 3 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllTelegramDrops((prev) => !prev)}
                  className="min-h-[36px] px-4 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-sky-400 inline-flex items-center gap-1.5 transition-colors"
                >
                  {showAllTelegramDrops ? (
                    <>
                      <span>Show Less</span>
                      <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      <span>Show More ({Math.min(12, telegramLinks.length) - 3})</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Upcoming / Coming Soon */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--rx-secondary)]" />
            <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--rx-text)]">
              Upcoming &amp; Coming Soon
            </h2>
          </div>
          <button
            onClick={onOpenExploreUpcoming}
            className="text-xs font-medium text-[var(--rx-accent-text)] hover:underline"
          >
            View all
          </button>
        </div>

        {loading ? (
          <PosterGridSkeleton
            count={3}
            density="detailed"
            gridClass="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {upcoming.slice(0, 6).map((anime) => {
              const title = getPreferredTitle(anime.title);
              const dateStr = formatAniListDate(anime.startDate, anime.season, anime.seasonYear);
              const reminded = watchlist[anime.id]?.status === 'watch_later';
              return (
                <div
                  key={anime.id}
                  className="rx-glass-card rounded-2xl p-3 flex items-center gap-3.5"
                >
                  <button
                    onClick={() => onSelectAnime(anime)}
                    className="w-16 aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0"
                  >
                    {anime.coverImage?.large && (
                      <img
                        src={anime.coverImage.large}
                        alt={title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </button>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <button
                      onClick={() => onSelectAnime(anime)}
                      className="text-left block w-full"
                    >
                      <h3 className="font-display text-sm font-semibold text-[var(--rx-text)] truncate hover:text-[var(--rx-accent-text)]">
                        {title}
                      </h3>
                    </button>
                    <div className="text-xs text-[var(--rx-text-muted)] truncate tabular-nums">
                      {anime.format || 'TV'} · Premiere: {dateStr}
                    </div>
                    <button
                      onClick={() => void upsertWatchlist(anime, {status: 'watch_later'})}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                        reminded
                          ? 'bg-[var(--rx-secondary-soft)] text-[var(--rx-secondary)] border border-[var(--rx-secondary)]/40'
                          : 'bg-[var(--rx-accent-soft)] hover:opacity-90 text-[var(--rx-accent-text)] border border-[var(--rx-accent)]/40'
                      }`}
                    >
                      {reminded ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                      <span>{reminded ? 'Watch Later Saved' : 'Remind Me'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
