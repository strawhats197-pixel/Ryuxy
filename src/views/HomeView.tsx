import React, {memo, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Bell,
  BellRing,
  CalendarDays,
  Captions,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Loader2,
  Megaphone,
  Mic,
  Play,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {useAppUpdater} from '../context/AppUpdateContext';
import {PosterGridSkeleton} from '../components/MediaPosterImage';
import {RyuxyLoader} from '../components/RyuxyLoader';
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
import {deriveLinkAudioTracks} from '../services/sheets';
import {APP_VERSION, fetchServerVersionInfo} from '../services/appMeta';
import {isBookMedia} from '../services/mediaUtils';
import {dedupeUpcomingMedia} from '../services/part4Logic';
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
  ViralMilestoneItem,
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

interface PulseEditorialCardProps {
  item: ViralMilestoneItem;
  isBroken: boolean;
  isSharing: boolean;
  onMarkBroken: (id: string) => void;
  onSelectAnimeId: (id: number) => void;
  onShare: (item: ViralMilestoneItem) => void;
}

const PulseEditorialCard = memo<PulseEditorialCardProps>(({
  item,
  isBroken,
  isSharing,
  onMarkBroken,
  onSelectAnimeId,
  onShare,
}) => {
  const safeSocialUrl =
    item.instagramUrl && /^https?:\/\//i.test(item.instagramUrl.trim())
      ? item.instagramUrl.trim()
      : null;
  const safeStoryUrl =
    item.storyUrl && /^https?:\/\//i.test(item.storyUrl.trim())
      ? item.storyUrl.trim()
      : safeSocialUrl;
  const backdropUrl = resolveMilestoneBackdrop(item);
  const categoryLabel = formatPulseCategoryBadge(item);
  const upperTag = (item.hypeTag || '').toUpperCase();
  const badgeTone =
    upperTag.includes('NEW') || upperTag.includes('ANNOUNC')
      ? 'text-emerald-300'
      : upperTag.includes('LIVE')
      ? 'text-rose-300'
      : upperTag.includes('MANGA')
      ? 'text-violet-300'
      : 'text-amber-300';

  return (
    <article className="w-[264px] shrink-0 snap-start rounded-2xl overflow-hidden bg-[#0D101B] ring-1 ring-inset ring-white/[0.08] flex flex-col group transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]">
      <div className="relative h-[138px] w-full overflow-hidden bg-[#06080f] shrink-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 75% 25%, rgba(245,196,81,0.18), rgba(15,23,42,0.92) 65%, #06080f 100%)',
          }}
        />
        {backdropUrl && !isBroken && (
          <img
            src={backdropUrl}
            alt={item.animeTitle}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => onMarkBroken(item.id)}
            className="relative z-[1] w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        )}
        <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#0D101B] via-[#0D101B]/55 to-transparent z-[2]" />
        {item.isStaffPinned && (
          <span className="absolute top-2.5 left-2.5 z-[3] px-2 py-0.5 rounded-md bg-[var(--rx-accent)] text-white text-[9.5px] font-bold uppercase tracking-wider">
            Pinned
          </span>
        )}
        <button
          type="button"
          disabled={isSharing}
          onClick={(e) => {
            e.stopPropagation();
            onShare(item);
          }}
          aria-label={`Share ${item.animeTitle} pulse card`}
          title="Share story card"
          className="absolute top-2.5 right-2.5 z-[3] w-8 h-8 rounded-full bg-black/75 hover:bg-black/95 border border-white/15 text-amber-200 flex items-center justify-center disabled:opacity-60 transition-colors cursor-pointer"
        >
          {isSharing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Share2 className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      <div className="p-3.5 pt-2 flex-1 flex flex-col justify-between gap-2.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider">
            <span className={`font-bold truncate ${badgeTone}`}>{categoryLabel}</span>
            {!categoryLabel.includes('IMDb') && item.rating > 0 && (
              <span className="font-bold text-amber-300 tabular-nums shrink-0">
                ★ {item.rating.toFixed(1)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (item.anilistId) onSelectAnimeId(item.anilistId);
            }}
            disabled={!item.anilistId}
            className="text-left block w-full disabled:cursor-default space-y-0.5"
          >
            <h3 className="font-display text-sm font-bold text-white line-clamp-2 leading-snug group-hover:text-amber-200 transition-colors">
              {item.animeTitle}
            </h3>
            <p className="text-[11px] font-mono text-slate-400 truncate">
              {item.seasonEpisodeLabel}
            </p>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          {item.anilistId ? (
            <button
              type="button"
              onClick={() => onSelectAnimeId(item.anilistId!)}
              className="text-[11px] font-semibold text-[var(--rx-accent-text)] hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <span>Open Details</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : safeStoryUrl ? (
            <a
              href={safeStoryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[var(--rx-accent-text)] hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <span>Read Story</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <span />
          )}

          {item.anilistId && safeSocialUrl && (
            <a
              href={safeSocialUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Read story for ${item.animeTitle}`}
              className="text-[11px] font-semibold text-rose-300 hover:text-rose-200 inline-flex items-center gap-0.5 whitespace-nowrap"
            >
              <span>Story ↗</span>
            </a>
          )}
        </div>
      </div>
    </article>
  );
});
PulseEditorialCard.displayName = 'PulseEditorialCard';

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
    removeFromWatchlist,
    directLinks,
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
  const [quoteOffset, setQuoteOffset] = useState(0);
  const [quoteExpanded, setQuoteExpanded] = useState(false);
  const [quoteSpinAngle, setQuoteSpinAngle] = useState(0);
  const [serverVersion, setServerVersion] = useState<string | null>(null);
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

  const handleMarkMilestoneBroken = useCallback((id: string) => {
    setBrokenMilestoneCovers((prev) => ({...prev, [id]: true}));
  }, []);

  const handleSelectMilestoneAnime = useCallback(
    (id: number) => {
      onSelectAnimeId(id);
    },
    [onSelectAnimeId]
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

  const handleShareMilestone = useCallback(async (item: ViralMilestoneItem) => {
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
  }, []);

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
  const dailyQuote = ANIME_QUOTES[getDailyAnimeQuoteIndex(quoteOffset)];

  return (
    <div className="w-full max-w-full min-w-0 box-border space-y-4 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
      {/* Unified Smart Priority Top Banner (1. App Update → 2. Monarch/Sentinel Broadcast → 3. Daily Anime Quote) */}
      {showUpdateBanner ? (
        <section
          aria-label="App Update Notice"
          className="rx-glass-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5 border border-emerald-400/40 bg-emerald-500/10"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Download className="w-4 h-4 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider font-bold text-emerald-300">
                App Update
              </div>
              <p className="text-xs font-medium text-[var(--rx-text)] truncate">
                Ryuxy {release?.tagName || release?.name || serverVersion || 'update'} available
                {serverVersion && serverVersion !== APP_VERSION ? ` (Server ${serverVersion})` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openUpdateModal}
              className="rx-pill-cta min-h-[30px] px-3 rounded-lg text-white text-[11px] font-semibold whitespace-nowrap"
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
      ) : dailyQuote ? (
        <section
          aria-label="Daily Anime Quote"
          className="flex items-center gap-2.5 rounded-xl bg-white/[0.035] py-2 px-3 min-w-0"
        >
          <span
            aria-hidden="true"
            className="w-[2.5px] self-stretch rounded-full bg-[var(--rx-accent)]/75 shrink-0"
          />
          <button
            type="button"
            onClick={() => setQuoteExpanded((prev) => !prev)}
            aria-expanded={quoteExpanded}
            className="min-w-0 flex-1 text-left cursor-pointer focus:outline-none group"
          >
            <blockquote
              className={`text-[12px] sm:text-[13px] italic leading-snug text-slate-100/95 transition-colors group-hover:text-white ${
                quoteExpanded ? '' : 'line-clamp-2'
              }`}
            >
              “{dailyQuote.quote}”
            </blockquote>
            <div className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-400 min-w-0">
              <span className="font-medium text-[var(--rx-accent-text)]/90 truncate">
                — {dailyQuote.character}
              </span>
              {dailyQuote.anime && (
                <>
                  <span aria-hidden="true" className="opacity-50 shrink-0">
                    ·
                  </span>
                  <span className="truncate">{dailyQuote.anime}</span>
                </>
              )}
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              setQuoteOffset((n) => n + 1);
              setQuoteExpanded(false);
              setQuoteSpinAngle((deg) => deg + 360);
            }}
            aria-label="Another quote"
            title="Another quote"
            className="h-7 w-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] active:scale-95 text-[var(--rx-accent-bright)] flex items-center justify-center shrink-0 transition-all cursor-pointer"
          >
            <RefreshCw
              className="w-3.5 h-3.5 transition-transform duration-300 ease-out"
              style={{transform: `rotate(${quoteSpinAngle}deg)`}}
            />
          </button>
        </section>
      ) : null}

      {/* Hero Banner Carousel (Compact Above-the-Fold) */}
      <section
        onTouchStart={handleHeroTouchStart}
        onTouchMove={handleHeroTouchMove}
        onTouchEnd={handleHeroTouchEnd}
        className="relative w-full max-w-full min-w-0 box-border rounded-3xl overflow-hidden bg-slate-950 border border-[var(--rx-border)] min-h-[245px] sm:min-h-[305px] flex items-end select-none"
      >
        {loading && !currentHero ? (
          <div className="w-full h-[245px] sm:h-[305px] bg-white/5 animate-pulse" />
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
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = FALLBACK_HERO;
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

            <div className="relative z-10 w-full max-w-2xl min-w-0 box-border px-4 sm:px-7 pt-4 pb-9 sm:pb-10 flex flex-col gap-2">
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

              <h1 className="font-display text-xl sm:text-3xl font-bold text-white leading-tight line-clamp-2 break-words [text-wrap:balance]">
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

              <p className="text-xs sm:text-sm text-slate-200 line-clamp-2 break-words leading-relaxed">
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
                  onClick={() => handleToggleWatchLater(currentHero)}
                  className="min-h-[42px] px-3.5 sm:px-4 rounded-xl bg-black/70 hover:bg-black/85 border border-white/15 text-white font-medium text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {watchlist[currentHero.id]?.status === 'watch_later' ? (
                    <BellRing className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
                  ) : (
                    <Bell className="w-4 h-4 shrink-0" />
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

      {onOpenWallpapers && (() => {
        const previewPrimary =
          heroSlides[0]?.coverImage?.large ||
          trending[0]?.coverImage?.large ||
          FALLBACK_HERO;
        const previewSecondary =
          heroSlides[1]?.coverImage?.large ||
          trending[1]?.coverImage?.large ||
          previewPrimary;
        return (
          <button
            type="button"
            onClick={onOpenWallpapers}
            className="w-full max-w-full min-w-0 box-border overflow-hidden rounded-2xl bg-[#0B0E18] hover:bg-[#101524] border border-white/12 hover:border-[var(--rx-accent)]/50 px-3.5 py-3 flex items-center justify-between gap-3 transition-all duration-150 active:scale-[0.98] text-left group"
          >
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              {/* Overlapping 9:16 Wallpaper + 1:1 PFP Thumbnails */}
              <div className="relative w-14 h-12 shrink-0">
                <div className="absolute left-0 top-0 w-8 h-12 rounded-lg overflow-hidden ring-1 ring-inset ring-white/[0.08] border border-slate-300/45 bg-[#121624] -rotate-3">
                  <img
                    src={previewPrimary}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      if (FALLBACK_HERO) {
                        e.currentTarget.src = FALLBACK_HERO;
                      } else {
                        e.currentTarget.style.display = 'none';
                      }
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="absolute right-0 bottom-0 w-8 h-8 rounded-full overflow-hidden border-2 border-amber-300/75 bg-[#121624] shadow-md">
                  <img
                    src={previewSecondary}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      if (FALLBACK_HERO) {
                        e.currentTarget.src = FALLBACK_HERO;
                      } else {
                        e.currentTarget.style.display = 'none';
                      }
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="font-display text-sm sm:text-base font-bold text-white truncate group-hover:text-[var(--rx-accent-text)] transition-colors">
                  Wallpapers &amp; PFPs
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  4K Wallpapers • Character PFPs • Community Vault
                </div>
              </div>
            </div>

            <span className="rx-pill-cta min-h-[34px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
              <span>Explore</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </button>
        );
      })()}

      {/* Always-Visible Auto-Updated Ryuxy Pulse & News Board */}
      <section aria-label="Ryuxy Pulse & News Board" className="w-full max-w-full min-w-0 box-border space-y-3">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Flame className="w-4 h-4 text-amber-400 shrink-0" />
            <h2 className="font-display text-[15px] sm:text-lg font-bold text-[var(--rx-text)] truncate">
              Ryuxy Pulse &amp; News Board
            </h2>
          </div>
          <span className="text-[11px] font-mono text-amber-300/90 shrink-0">
            <span className="sm:hidden">
              {!isOnline && liveMilestones.length === 0 ? 'Offline' : 'Live Feed'}
            </span>
            <span className="hidden sm:inline">
              {!isOnline && liveMilestones.length === 0
                ? 'Hall of Fame (Offline)'
                : 'Live Anime • Cinema • Manga'}
            </span>
          </span>
        </div>

        <div className="w-full max-w-full min-w-0 box-border flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1.5">
          {displayMilestones.length === 0 && pulseLoading ? (
            Array.from({length: 4}).map((_, idx) => (
              <div
                key={`pulse-skel-${idx}`}
                className="w-[264px] shrink-0 snap-start rounded-2xl overflow-hidden bg-[#0D101B] animate-pulse"
              >
                <div className="h-[138px] bg-white/[0.05]" />
                <div className="p-3.5 space-y-2.5">
                  <div className="h-4 w-28 rounded-md bg-white/[0.06]" />
                  <div className="h-4 w-full rounded bg-white/[0.07]" />
                  <div className="h-3.5 w-3/4 rounded bg-white/[0.05]" />
                </div>
              </div>
            ))
          ) : (
            displayMilestones.map((item) => (
              <PulseEditorialCard
                key={item.id}
                item={item}
                isBroken={Boolean(brokenMilestoneCovers[item.id])}
                isSharing={sharingMilestoneId === item.id}
                onMarkBroken={handleMarkMilestoneBroken}
                onSelectAnimeId={handleSelectMilestoneAnime}
                onShare={handleShareMilestone}
              />
            ))
          )}
        </div>
      </section>

      {/* Airing Today / Next 48h */}
      <section className="w-full max-w-full min-w-0 box-border space-y-3">
        <div className="flex items-center justify-between gap-4 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)] truncate">
              New Episodes Airing Today
            </h2>
          </div>
          <span className="text-xs text-[var(--rx-text-muted)] font-mono tabular-nums shrink-0">
            {airingToday.length} drops
          </span>
        </div>

        {loading ? (
          <div className="space-y-3">
            <RyuxyLoader variant="compact" caption="Syncing today's drops…" />
            <PosterGridSkeleton
              count={6}
              density="3col"
              gridClass="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5"
            />
          </div>
        ) : (
          <div className="w-full max-w-full min-w-0 box-border flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {airingToday.map((slot) => {
              const m = slot.media;
              const title = getPreferredTitle(m.title);
              const cover = preferences.dataSaver
                ? m.coverImage?.large || m.coverImage?.extraLarge || ''
                : m.coverImage?.extraLarge || m.coverImage?.large || '';
              return (
                <button
                  key={slot.id}
                  onClick={() => onSelectAnime(m)}
                  className="w-36 sm:w-44 shrink-0 text-left group transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
                >
                  <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-surface)] ring-1 ring-inset ring-white/[0.08]">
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
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none" />
                    <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center gap-1 text-[10.5px] sm:text-[11px] font-mono tabular-nums min-w-0">
                      <span className="text-white font-semibold drop-shadow-sm shrink-0">
                        Ep {slot.episode}
                      </span>
                      <span aria-hidden="true" className="text-white/55 shrink-0">
                        ·
                      </span>
                      <span className="text-[var(--rx-secondary)] font-semibold drop-shadow-sm truncate">
                        {formatCountdown(slot.airingAt)}
                      </span>
                    </div>
                  </div>
                  <div className="pt-2 px-0.5">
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
      <section className="w-full max-w-full min-w-0 box-border border-t border-white/[0.06] pt-5 space-y-4">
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
            className="inline-flex items-center rounded-xl bg-white/[0.04] p-1 gap-1"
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

        <div className="w-full max-w-full min-w-0 box-border flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {DISPLAY_WEEKDAYS.map((dayIdx) => {
            const count = weeklyByDay[dayIdx]?.length ?? 0;
            const active = selectedWeekday === dayIdx;
            const isToday = dayIdx === new Date().getDay();
            return (
              <button
                key={dayIdx}
                type="button"
                onClick={() => setSelectedWeekday(dayIdx)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition ${
                  active
                    ? 'rx-pill-cta text-white'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] text-[var(--rx-text-muted)]'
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-6 border-t border-white/[0.06] [&>*]:border-b [&>*]:border-white/[0.06]">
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
                  className="py-3 flex items-center gap-3.5 text-left hover:bg-white/[0.025] active:scale-[0.98] transition-all duration-150"
                >
                  {(slot.media.coverImage?.large || slot.media.coverImage?.extraLarge) && (
                    <img
                      src={slot.media.coverImage?.large || slot.media.coverImage?.extraLarge || ''}
                      alt={getPreferredTitle(slot.media.title)}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-11 h-[60px] rounded-lg object-cover shrink-0 bg-[var(--rx-surface)] ring-1 ring-inset ring-white/[0.08]"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-[13px] font-semibold text-[var(--rx-text)] truncate">
                      {getPreferredTitle(slot.media.title)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[var(--rx-accent-text)] mt-0.5 truncate">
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

      {/* Recently Added Telegram Drops (Compact Single-Row Layout) */}
      <section className="w-full max-w-full min-w-0 box-border space-y-3">
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Send className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)] truncate">
              Recently Added Telegram Drops
            </h2>
          </div>
          <span className="text-[11px] text-[var(--rx-text-muted)] font-mono shrink-0">
            {user ? 'Live Sync' : 'Sign in to sync'}
          </span>
        </div>

        {telegramLinks.length === 0 ? (
          <p className="py-2 text-xs text-[var(--rx-text-muted)]">
            {user
              ? 'No Telegram drops have been added yet.'
              : 'Sign in with Google to view your friend group’s shared Telegram anime drops.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
              {visibleTelegramLinks.map((link) => {
                const isCopied = copiedLinkId === link.id;
                return (
                  <div
                    key={link.id}
                    className="rounded-xl bg-[#0D101B] hover:border-sky-400/40 border border-white/10 px-3 py-2 flex items-center justify-between gap-2.5 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => link.anilistId > 0 && onSelectAnimeId(link.anilistId)}
                      disabled={link.anilistId <= 0}
                      className="min-w-0 flex-1 text-left flex items-center gap-2 disabled:cursor-default"
                    >
                      <span className="font-display text-xs sm:text-sm font-semibold text-white truncate">
                        {link.animeTitle}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-[10px] font-mono text-sky-300 shrink-0 whitespace-nowrap">
                        {link.qualityTag || link.buttonLabel || 'TG'}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[32px] px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <Send className="w-3 h-3" />
                        <span>Open</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyTelegramLink(link.id, link.url)}
                        aria-label={`Copy link for ${link.animeTitle}`}
                        className="min-h-[32px] min-w-[32px] rounded-lg bg-black/50 hover:bg-white/10 border border-white/10 text-[var(--rx-text)] flex items-center justify-center transition-colors"
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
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
                  className="min-h-[34px] px-3.5 rounded-xl bg-[#0D101B] hover:bg-[#141A2B] border border-white/10 text-xs font-semibold text-sky-400 inline-flex items-center gap-1.5 transition-colors"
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

      {/* Upcoming / Coming Soon (Horizontal 2:3 Poster Shelf, Deduplicated) */}
      <section className="w-full max-w-full min-w-0 box-border space-y-3">
        <div className="flex items-center justify-between gap-4 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--rx-text)] truncate">
              Upcoming &amp; Coming Soon
            </h2>
          </div>
          <button
            onClick={onOpenExploreUpcoming}
            className="text-xs font-medium text-[var(--rx-accent-text)] hover:underline shrink-0"
          >
            View all
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            <RyuxyLoader variant="compact" caption="Scanning upcoming…" />
            <PosterGridSkeleton
              count={5}
              density="3col"
              gridClass="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
            />
          </div>
        ) : (
          <div className="w-full max-w-full min-w-0 box-border flex gap-3 overflow-x-auto no-scrollbar pb-1">
            {dedupeUpcomingMedia(upcoming).slice(0, 12).map((anime) => {
              const title = getPreferredTitle(anime.title);
              const dateStr = formatAniListDate(anime.startDate, anime.season, anime.seasonYear);
              const entryStatus = watchlist[anime.id]?.status;
              const reminded = entryStatus === 'watch_later';
              const coverSrc = anime.coverImage?.large || anime.coverImage?.extraLarge || '';
              return (
                <article
                  key={anime.id}
                  className="w-36 sm:w-44 shrink-0 flex flex-col justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onSelectAnime(anime)}
                    className="relative aspect-[2/3] w-full rounded-xl bg-[var(--rx-surface)] ring-1 ring-inset ring-white/[0.08] overflow-hidden group text-left active:scale-[0.98] transition-transform duration-150"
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
                    <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none" />
                    <span className="absolute bottom-2 left-2 right-2 px-2 py-0.5 rounded-md bg-black/75 border border-white/15 text-[10px] font-mono tabular-nums text-slate-100 truncate">
                      {dateStr}
                    </span>
                  </button>

                  <div className="px-0.5 space-y-2">
                    <button
                      type="button"
                      onClick={() => onSelectAnime(anime)}
                      className="text-left block w-full"
                    >
                      <h3 className="font-display text-xs sm:text-sm font-semibold text-white line-clamp-1 hover:text-[var(--rx-accent-text)]">
                        {title}
                      </h3>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleWatchLater(anime)}
                      className={`w-full min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                        reminded
                          ? 'bg-[var(--rx-secondary-soft)] text-[var(--rx-secondary)] border border-[var(--rx-secondary)]/40'
                          : 'bg-[var(--rx-accent-soft)] hover:opacity-90 text-[var(--rx-accent-text)] border border-[var(--rx-accent)]/40'
                      }`}
                    >
                      {reminded ? (
                        <BellRing className="w-3 h-3 shrink-0" />
                      ) : (
                        <Bell className="w-3 h-3 shrink-0" />
                      )}
                      <span>
                        {reminded
                          ? 'Reminded'
                          : entryStatus === 'completed'
                          ? 'Completed'
                          : entryStatus === 'watching'
                          ? 'Watching'
                          : 'Remind Me'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
