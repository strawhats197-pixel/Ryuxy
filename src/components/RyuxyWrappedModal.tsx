import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Loader2,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {isMangaMedia} from '../services/anilist';
import {
  computeLifetimeLevel,
  fetchWrappedPersona,
  getLevelTitle,
} from '../services/appMeta';
import {getSequenceByNumber} from '../services/xpConstants';
import {isBookMedia} from '../services/mediaUtils';
import type {
  WrappedSlideParams,
  WrappedTopGenreItem,
  WrappedTopTitleItem,
} from '../services/shareCard';
import {isCinemaMedia} from '../services/tmdb';
import {WatchlistEntry} from '../types/anime';
import {SovereignCrest} from './SovereignRoleBadge';

interface RyuxyWrappedModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: 'monthly' | 'yearly' | 'all_time';
}

const SLIDE_LABELS = ['Intro', '#1 Pass', 'Top 5', 'Archetype', 'Summary'] as const;

function resolveTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return value < 1_000_000_000_000 ? value * 1000 : value;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'object') {
    const obj = value as {
      toMillis?: () => number;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return Number.isFinite(ms) ? ms : 0;
    }
    const sec = typeof obj.seconds === 'number' ? obj.seconds : obj._seconds;
    if (typeof sec === 'number' && Number.isFinite(sec)) {
      return sec * 1000;
    }
  }
  return 0;
}

function getEntryActivityMs(entry: WatchlistEntry): number {
  const extra = entry as WatchlistEntry & {
    lastWatchedAt?: unknown;
    completedAt?: unknown;
  };
  return (
    resolveTimestampMs(extra.lastWatchedAt) ||
    resolveTimestampMs(extra.completedAt) ||
    resolveTimestampMs(entry.updatedAt)
  );
}

function computeExactMixPercentages(
  animeCount: number,
  mangaCount: number,
  cinemaCount: number
): {animePct: number; mangaPct: number; cinemaPct: number} {
  const total = animeCount + mangaCount + cinemaCount;
  if (total <= 0) {
    return {animePct: 0, mangaPct: 0, cinemaPct: 0};
  }
  const counts = [animeCount, mangaCount, cinemaCount];
  const exact = counts.map((c) => (c / total) * 100);
  const floors = exact.map((v) => Math.floor(v));
  let remainder = 100 - floors.reduce((sum, v) => sum + v, 0);
  const order = exact
    .map((v, idx) => ({idx, frac: v - floors[idx], count: counts[idx]}))
    .sort((a, b) => b.frac - a.frac || b.count - a.count);
  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    if (order[i].count > 0) {
      floors[order[i].idx] += 1;
      remainder -= 1;
    }
  }
  return {
    animePct: floors[0],
    mangaPct: floors[1],
    cinemaPct: floors[2],
  };
}

export const RyuxyWrappedModal: React.FC<RyuxyWrappedModalProps> = ({
  open,
  onClose,
  initialMode = 'monthly',
}) => {
  const {
    userRole,
    watchlistArray,
    currentUserProfile,
    activeAvatarUrl,
    xpStats,
    preferences,
    monthlyWrappedStats,
    yearlyWrappedStats,
    allTimeWrappedStats,
  } = useVault();

  const [mode, setMode] = useState<'monthly' | 'yearly' | 'all_time'>(initialMode);
  const [slideIndex, setSlideIndex] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [personaTitle, setPersonaTitle] = useState('Vault Tactician');
  const [previewUrls, setPreviewUrls] = useState<Partial<Record<number, string>>>({});
  const [slideBlobs, setSlideBlobs] = useState<Partial<Record<number, Blob>>>({});
  const [renderingSlide, setRenderingSlide] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const previewUrlsRef = useRef<Partial<Record<number, string>>>({});
  previewUrlsRef.current = previewUrls;
  const slideBlobsRef = useRef<Partial<Record<number, Blob>>>({});
  slideBlobsRef.current = slideBlobs;
  const mountedRef = useRef(true);
  const activeSessionRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeSessionRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      activeSessionRef.current += 1;
      setExportingVideo(false);
      setSharing(false);
      setSaving(false);
      setVideoProgress(0);
      return;
    }
    setMode(initialMode);
    setSlideIndex(0);
    setFeedback(null);
    setVideoNotice(null);
    setVideoProgress(0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, initialMode, onClose]);

  const activeWrapped =
    mode === 'all_time'
      ? allTimeWrappedStats
      : mode === 'yearly'
      ? yearlyWrappedStats
      : monthlyWrappedStats;
  const {level} = computeLifetimeLevel(xpStats.lifetimeXP);
  const levelTitle = getLevelTitle(level).title;

  const periodSummary = useMemo(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    // Strictly filter watchlist entries by active calendar timeframe (zero all-time padding for Monthly/Yearly)
    const filteredEntries =
      mode === 'all_time'
        ? watchlistArray
        : watchlistArray.filter((item) => {
            const ms = getEntryActivityMs(item);
            if (!ms) return false;
            const d = new Date(ms);
            if (mode === 'monthly') {
              return d.getFullYear() === curYear && d.getMonth() === curMonth;
            }
            return d.getFullYear() === curYear;
          });

    let ratedSum = 0;
    let ratedCount = 0;
    let animeCount = 0;
    let mangaCount = 0;
    let cinemaCount = 0;
    let booksLogged = 0;
    let episodesLogged = 0;
    let chaptersLogged = 0;
    let pagesLogged = 0;
    let moviesLogged = 0;
    let titlesCompleted = 0;
    let totalMinutes = 0;
    const genreCounts = new Map<string, number>();

    for (const item of filteredEntries) {
      const isBook = isBookMedia({type: item.mediaType, format: item.format});
      const isCinema = !isBook && isCinemaMedia({id: item.anilistId, type: item.mediaType});
      const isManga = !isBook && !isCinema && isMangaMedia({type: item.mediaType, format: item.format});
      const isMovie = item.format === 'MOVIE';

      if (isBook) booksLogged += 1;
      else if (isCinema) cinemaCount += 1;
      else if (isManga) mangaCount += 1;
      else animeCount += 1;

      if (item.status === 'completed') {
        titlesCompleted += 1;
      }

      const rawUnits = Math.max(0, Math.round(item.episodesWatched ?? 0));
      const extraDuration = (item as WatchlistEntry & {duration?: number | null}).duration;
      const unitDuration =
        typeof item.runtimeMinutes === 'number' && item.runtimeMinutes > 0
          ? item.runtimeMinutes
          : typeof extraDuration === 'number' && extraDuration > 0
          ? extraDuration
          : 24;

      if (isBook) {
        pagesLogged += rawUnits;
        totalMinutes += rawUnits * 3;
      } else if (isManga) {
        chaptersLogged += rawUnits;
        totalMinutes += rawUnits * 6;
      } else {
        const effectiveUnits =
          isMovie && item.status === 'completed' && rawUnits === 0 ? 1 : rawUnits;
        if (isMovie) {
          if (item.status === 'completed' || effectiveUnits >= 1) {
            moviesLogged += 1;
          }
        } else {
          episodesLogged += effectiveUnits;
        }
        totalMinutes += effectiveUnits * unitDuration;
      }

      if (typeof item.rating === 'number' && item.rating > 0) {
        ratedSum += item.rating;
        ratedCount += 1;
      }

      for (const rawGenre of item.genres || []) {
        const g = rawGenre.trim();
        if (g) {
          genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
        }
      }
    }

    // Rank strictly by personal rating desc -> units/engagement consumed desc -> recent activity desc
    const getEngagementScore = (entry: WatchlistEntry): number => {
      const units = Math.max(0, Math.round(entry.episodesWatched ?? 0));
      const isMovie = entry.format === 'MOVIE';
      if (isMovie) {
        const runtime =
          typeof entry.runtimeMinutes === 'number' && entry.runtimeMinutes > 0
            ? entry.runtimeMinutes
            : 110;
        const effectiveFilms = entry.status === 'completed' && units === 0 ? 1 : units;
        return effectiveFilms * Math.max(1, Math.round(runtime / 24));
      }
      return units;
    };

    const sortedEntries = [...filteredEntries].sort((a, b) => {
      const ratingA = typeof a.rating === 'number' && a.rating > 0 ? a.rating : 0;
      const ratingB = typeof b.rating === 'number' && b.rating > 0 ? b.rating : 0;
      if (ratingB !== ratingA) return ratingB - ratingA;

      const engA = getEngagementScore(a);
      const engB = getEngagementScore(b);
      if (engB !== engA) return engB - engA;

      const compA = a.status === 'completed' ? 1 : 0;
      const compB = b.status === 'completed' ? 1 : 0;
      if (compB !== compA) return compB - compA;

      return getEntryActivityMs(b) - getEntryActivityMs(a);
    });

    const toWrappedItem = (entry: WatchlistEntry, idx: number): WrappedTopTitleItem => {
      const isBook = isBookMedia({type: entry.mediaType, format: entry.format});
      const isCinema = !isBook && isCinemaMedia({id: entry.anilistId, type: entry.mediaType});
      const isManga = !isBook && !isCinema && isMangaMedia({type: entry.mediaType, format: entry.format});
      const isMovie = !isBook && !isManga && entry.format === 'MOVIE';
      const rawUnits = Math.max(0, Math.round(entry.episodesWatched ?? 0));
      const units = isMovie && entry.status === 'completed' && rawUnits === 0 ? 1 : rawUnits;
      const unit = isBook ? 'PG' : isManga ? 'CH' : isMovie ? (units === 1 ? 'FILM' : 'FILMS') : 'EPS';
      const ratingLabel =
        typeof entry.rating === 'number' && entry.rating > 0
          ? ` • ★ ${entry.rating}/10`
          : '';
      return {
        rank: idx + 1,
        title: entry.title,
        subtitle: `${units.toLocaleString()} ${unit}${ratingLabel}`,
        coverImage: entry.coverImage || null,
        mediaType: isCinema ? 'CINEMA' : isManga || isBook ? 'MANGA' : 'ANIME',
      };
    };

    const topTitles = sortedEntries.slice(0, 5).map(toWrappedItem);
    const topAnimeTitles = sortedEntries
      .filter((e) => {
        const isBook = isBookMedia({type: e.mediaType, format: e.format});
        const isCinema = isCinemaMedia({id: e.anilistId, type: e.mediaType});
        return !isBook && !isCinema && !isMangaMedia({type: e.mediaType, format: e.format});
      })
      .slice(0, 5)
      .map(toWrappedItem);
    const topMangaCinemaTitles = sortedEntries
      .filter(
        (e) =>
          isBookMedia({type: e.mediaType, format: e.format}) ||
          isCinemaMedia({id: e.anilistId, type: e.mediaType}) ||
          isMangaMedia({type: e.mediaType, format: e.format})
      )
      .slice(0, 5)
      .map(toWrappedItem);

    const topGenresList: WrappedTopGenreItem[] = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5)
      .map(([name, count]) => ({name, count}));

    const mix = computeExactMixPercentages(animeCount, mangaCount + booksLogged, cinemaCount);

    const rawHours = totalMinutes / 60;
    const estimatedHours =
      rawHours <= 0
        ? 0
        : rawHours < 10
        ? Math.round(rawHours * 10) / 10
        : Math.round(rawHours);

    const journalHighlights = filteredEntries
      .flatMap((item) =>
        (item.episodeJournal ?? []).map((j) => ({
          title: item.title,
          ep: j.ep,
          text: j.text,
          updatedAt: j.updatedAt || 0,
          isManga: isMangaMedia({type: item.mediaType, format: item.format}),
        }))
      )
      .filter((j) => Boolean(j.text && j.text.trim()))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 3);

    return {
      totalTitles: filteredEntries.length,
      titlesCompleted,
      episodesLogged,
      chaptersLogged,
      booksLogged,
      pagesLogged,
      moviesLogged,
      avgRating: ratedCount > 0 ? (ratedSum / ratedCount).toFixed(1) : '—',
      topGenresList,
      topGenres: topGenresList.map((g) => g.name),
      topGenre: topGenresList[0]?.name || 'None Yet',
      backdropImageUrl: topTitles[0]?.coverImage || null,
      topTitles,
      topAnimeTitles,
      topMangaCinemaTitles,
      estimatedHours,
      animePct: mix.animePct,
      mangaPct: mix.mangaPct,
      cinemaPct: mix.cinemaPct,
      journalHighlights,
    };
  }, [watchlistArray, mode]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    if (periodSummary.totalTitles === 0) {
      setPersonaTitle('Unwritten Archive');
      return;
    }
    void fetchWrappedPersona({
      stats: {
        totalTitles: periodSummary.totalTitles,
        totalEpisodes: periodSummary.episodesLogged,
        totalChapters: periodSummary.chaptersLogged,
        completedCount: periodSummary.titlesCompleted,
        avgRating: periodSummary.avgRating,
        topGenres: periodSummary.topGenres,
        levelTitle,
        level,
      },
      apiKey: preferences.aiApiKey,
      aiProvider: preferences.aiProvider,
      aiModel: preferences.aiModel,
      aiBaseUrl: preferences.aiBaseUrl,
    }).then((res) => {
      if (!cancelled && res.personaTitle) {
        setPersonaTitle(res.personaTitle);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    open,
    periodSummary.totalTitles,
    periodSummary.episodesLogged,
    periodSummary.chaptersLogged,
    periodSummary.titlesCompleted,
    periodSummary.avgRating,
    periodSummary.topGenres,
    levelTitle,
    level,
    preferences.aiApiKey,
    preferences.aiProvider,
    preferences.aiModel,
    preferences.aiBaseUrl,
  ]);

  const baseParams = useMemo<WrappedSlideParams>(
    () => ({
      displayName: currentUserProfile.displayName || 'Ryuxy Explorer',
      mode,
      periodLabel: activeWrapped.monthLabel,
      yearNumber: String(new Date().getFullYear()),
      avatarUrl: activeAvatarUrl || currentUserProfile.photoURL,
      backdropImageUrl: periodSummary.backdropImageUrl,
      userRole,
      lifetimeLevel: level,
      titlesCompleted: periodSummary.titlesCompleted,
      episodesLogged: periodSummary.episodesLogged,
      chaptersLogged: periodSummary.chaptersLogged,
      moviesLogged: periodSummary.moviesLogged,
      estimatedHours: periodSummary.estimatedHours,
      topGenre: periodSummary.topGenre,
      streak: xpStats.dailyStreak || 0,
      animePct: periodSummary.animePct,
      mangaPct: periodSummary.mangaPct,
      cinemaPct: periodSummary.cinemaPct,
      personaTitle,
      topTitles: periodSummary.topTitles,
      topGenres: periodSummary.topGenresList,
      topAnimeTitles: periodSummary.topAnimeTitles,
      topMangaCinemaTitles: periodSummary.topMangaCinemaTitles,
      journalHighlights: periodSummary.journalHighlights,
    }),
    [
      currentUserProfile.displayName,
      currentUserProfile.photoURL,
      activeAvatarUrl,
      mode,
      activeWrapped.monthLabel,
      periodSummary,
      userRole,
      level,
      xpStats.dailyStreak,
      personaTitle,
    ]
  );

  // Clear cached slides & video whenever underlying stats/mode/persona change
  useEffect(() => {
    activeSessionRef.current += 1;
    Object.values(previewUrlsRef.current).forEach((u) => {
      if (u) URL.revokeObjectURL(u);
    });
    previewUrlsRef.current = {};
    slideBlobsRef.current = {};
    setSlideBlobs({});
    setVideoBlob(null);
    setPreviewUrls({});
    setExportingVideo(false);
    setVideoProgress(0);
  }, [baseParams]);

  // Render active slide (and pre-render next slide quietly)
  useEffect(() => {
    if (!open) return;
    if (previewUrlsRef.current[slideIndex] && slideBlobsRef.current[slideIndex]) return;

    let cancelled = false;
    setRenderingSlide(true);

    void import('../services/shareCard')
      .then(({generateWrappedSlideBlob}) =>
        generateWrappedSlideBlob({...baseParams, slideIndex}).then((blob) => ({
          blob,
          generateWrappedSlideBlob,
        }))
      )
      .then(({blob, generateWrappedSlideBlob}) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        const old = previewUrlsRef.current[slideIndex];
        if (old && old !== url) URL.revokeObjectURL(old);
        previewUrlsRef.current = {...previewUrlsRef.current, [slideIndex]: url};
        slideBlobsRef.current = {...slideBlobsRef.current, [slideIndex]: blob};
        setSlideBlobs((prev) => ({...prev, [slideIndex]: blob}));
        setPreviewUrls((prev) => ({...prev, [slideIndex]: url}));

        // Pre-warm next slide in background
        const nextIdx = (slideIndex + 1) as 0 | 1 | 2 | 3 | 4;
        if (nextIdx <= 4 && !previewUrlsRef.current[nextIdx]) {
          void generateWrappedSlideBlob({...baseParams, slideIndex: nextIdx})
            .then((nextBlob) => {
              if (cancelled || previewUrlsRef.current[nextIdx]) return;
              const nextUrl = URL.createObjectURL(nextBlob);
              previewUrlsRef.current = {...previewUrlsRef.current, [nextIdx]: nextUrl};
              slideBlobsRef.current = {...slideBlobsRef.current, [nextIdx]: nextBlob};
              setSlideBlobs((p) => ({...p, [nextIdx]: nextBlob}));
              setPreviewUrls((p) => (p[nextIdx] ? p : {...p, [nextIdx]: nextUrl}));
            })
            .catch(() => undefined);
        }
      })
      .catch(() => {
        if (!cancelled) setFeedback('Could not render 9:16 story slide.');
      })
      .finally(() => {
        if (!cancelled) setRenderingSlide(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, slideIndex, baseParams]);

  useEffect(() => {
    return () => {
      Object.values(previewUrlsRef.current).forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
    };
  }, []);

  const goPrevSlide = useCallback(() => {
    setFeedback(null);
    setSlideIndex((prev) => (prev > 0 ? ((prev - 1) as 0 | 1 | 2 | 3 | 4) : 0));
  }, []);

  const goNextSlide = useCallback(() => {
    setFeedback(null);
    setSlideIndex((prev) => (prev < 4 ? ((prev + 1) as 0 | 1 | 2 | 3 | 4) : 4));
  }, []);

  if (!open) return null;

  const ensureCurrentBlob = async (): Promise<Blob> => {
    const cached = slideBlobs[slideIndex];
    if (cached) return cached;
    const {generateWrappedSlideBlob} = await import('../services/shareCard');
    return generateWrappedSlideBlob({...baseParams, slideIndex});
  };

  const handleShare = async () => {
    const session = activeSessionRef.current;
    setSharing(true);
    setFeedback(null);
    try {
      const [blob, {shareOrDownloadCardBlob}] = await Promise.all([
        ensureCurrentBlob(),
        import('../services/shareCard'),
      ]);
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      const res = await shareOrDownloadCardBlob({
        blob,
        fileName: `ryuxy-${mode}-wrapped-${activeWrapped.monthKey}-slide-${slideIndex + 1}.png`,
        title: `Ryuxy ${activeWrapped.monthLabel} Wrapped (${SLIDE_LABELS[slideIndex]})`,
        text: `${currentUserProfile.displayName}'s ${activeWrapped.monthLabel} Wrapped on Ryuxy`,
      });
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      setFeedback(res === 'shared' ? 'Story slide ready to share!' : 'Saved 9:16 story PNG!');
    } catch {
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      setFeedback('Could not share right now — try Save Image instead.');
    } finally {
      if (mountedRef.current && activeSessionRef.current === session) {
        setSharing(false);
      }
    }
  };

  const handleDownload = async () => {
    const session = activeSessionRef.current;
    setSaving(true);
    setFeedback(null);
    try {
      const [blob, {saveCardBlobToDevice}] = await Promise.all([
        ensureCurrentBlob(),
        import('../services/shareCard'),
      ]);
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      const saveRes = await saveCardBlobToDevice({
        blob,
        fileName: `ryuxy-${mode}-wrapped-${activeWrapped.monthKey}-slide-${slideIndex + 1}.png`,
      });
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      if (saveRes.status === 'pictures') {
        setFeedback('Saved to Pictures/Ryuxy!');
      } else if (saveRes.status === 'documents') {
        setFeedback('Saved to Documents/Ryuxy!');
      } else {
        setFeedback('Saved 1080×1920 Story PNG!');
      }
    } catch {
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      setFeedback('Could not save PNG image.');
    } finally {
      if (mountedRef.current && activeSessionRef.current === session) {
        setSaving(false);
      }
    }
  };

  const ensureRenderedVideoBlob = async (session: number): Promise<Blob> => {
    if (videoBlob) return videoBlob;
    const {generateWrappedStoryVideoBlob} = await import('../services/shareCard');
    const blob = await generateWrappedStoryVideoBlob({
      ...baseParams,
      slideIndex,
      onProgress: (pct) => {
        if (mountedRef.current && activeSessionRef.current === session) {
          setVideoProgress(Math.max(0, Math.min(100, Math.round(pct))));
        }
      },
    });
    if (mountedRef.current && activeSessionRef.current === session) {
      setVideoBlob(blob);
    }
    return blob;
  };

  const handleExportStoryVideo = async (action: 'share' | 'download') => {
    if (exportingVideo) return;
    const session = activeSessionRef.current;
    setExportingVideo(true);
    if (!videoBlob) setVideoProgress(0);
    setVideoNotice(null);
    setFeedback(null);
    try {
      const [blob, {saveCardBlobToDevice, shareOrDownloadCardBlob}] = await Promise.all([
        ensureRenderedVideoBlob(session),
        import('../services/shareCard'),
      ]);
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const fileName = `ryuxy-${mode}-wrapped-${activeWrapped.monthKey}-story.${ext}`;
      if (action === 'download') {
        const saveRes = await saveCardBlobToDevice({blob, fileName});
        if (!mountedRef.current || activeSessionRef.current !== session) return;
        setFeedback(
          saveRes.status === 'downloaded'
            ? `Saved 9:16 story video (${ext.toUpperCase()})!`
            : `Saved ${ext.toUpperCase()} story to ${saveRes.pathLabel}!`
        );
      } else {
        const res = await shareOrDownloadCardBlob({
          blob,
          fileName,
          title: `Ryuxy ${activeWrapped.monthLabel} Animated Story`,
          text: `${currentUserProfile.displayName}'s ${activeWrapped.monthLabel} Animated Wrapped Story on Ryuxy`,
        });
        if (!mountedRef.current || activeSessionRef.current !== session) return;
        setFeedback(
          res === 'shared'
            ? `Story video (${ext.toUpperCase()}) ready to share!`
            : `Saved 9:16 animated story (${ext.toUpperCase()})!`
        );
      }
    } catch (err) {
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Story video capture is unsupported in this browser — use Download Card (9:16 PNG) below.';
      setVideoNotice(msg);
    } finally {
      if (mountedRef.current && activeSessionRef.current === session) {
        setExportingVideo(false);
      }
    }
  };

  const handleDownloadFullStoryPng = async () => {
    const session = activeSessionRef.current;
    setSaving(true);
    setFeedback(null);
    try {
      const {generateWrappedSlideBlob, saveCardBlobToDevice} = await import('../services/shareCard');
      const summaryBlob =
        slideBlobs[4] || (await generateWrappedSlideBlob({...baseParams, slideIndex: 4}));
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      const saveRes = await saveCardBlobToDevice({
        blob: summaryBlob,
        fileName: `ryuxy-${mode}-wrapped-${activeWrapped.monthKey}-9x16-card.png`,
      });
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      setFeedback(
        saveRes.status === 'downloaded'
          ? 'Downloaded 9:16 Luxury Story Card PNG!'
          : `Saved 9:16 Luxury Story Card to ${saveRes.pathLabel}!`
      );
    } catch {
      if (!mountedRef.current || activeSessionRef.current !== session) return;
      setFeedback('Could not save 9:16 Story PNG.');
    } finally {
      if (mountedRef.current && activeSessionRef.current === session) {
        setSaving(false);
      }
    }
  };

  const currentPreviewUrl = previewUrls[slideIndex];

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ryuxy Wrapped"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/92 backdrop-blur-md p-3 sm:p-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] overflow-y-auto"
    >
      <div className="w-full max-w-md space-y-2.5 my-auto">
        {/* Top Segmented Story Progress Bars (5 slides) */}
        <div className="grid grid-cols-5 gap-1.5 px-1" role="tablist" aria-label="Wrapped Story Slides">
          {SLIDE_LABELS.map((label, idx) => {
            const filled = idx <= slideIndex;
            const active = idx === slideIndex;
            return (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Slide ${idx + 1}: ${label}`}
                onClick={() => {
                  setFeedback(null);
                  setSlideIndex(idx as 0 | 1 | 2 | 3 | 4);
                }}
                className="group py-1 text-left"
              >
                <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      filled
                        ? active
                          ? 'bg-gradient-to-r from-[#A855F7] via-[#F43F5E] to-[#D4AF37] w-full'
                          : 'bg-white/85 w-full'
                        : 'w-0'
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2 min-w-0">
            {userRole === 'owner' ||
            userRole === 'monarch' ||
            userRole === 'admin' ||
            userRole === 'sentinel' ? (
              <SovereignCrest
                role={userRole === 'owner' || userRole === 'monarch' ? 'monarch' : 'sentinel'}
                sizeVariant="micro"
                className="w-6 h-6 shrink-0"
                animated={false}
              />
            ) : (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/40 text-[10px] font-mono font-extrabold text-amber-200 shrink-0 tabular-nums">
                {getSequenceByNumber(10 - Math.max(1, Math.min(10, level))).shortLabel}
              </span>
            )}
            <span className="truncate">Wrapped · {slideIndex + 1}/5</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="grid grid-cols-3 rounded-xl bg-white/10 p-0.5 border border-white/10 text-[10.5px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode('monthly');
                  setSlideIndex(0);
                }}
                className={`px-2 py-1 rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'monthly'
                    ? 'bg-[var(--rx-accent)] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('yearly');
                  setSlideIndex(0);
                }}
                className={`px-2 py-1 rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'yearly'
                    ? 'bg-[var(--rx-accent)] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Yearly
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('all_time');
                  setSlideIndex(0);
                }}
                className={`px-2 py-1 rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'all_time'
                    ? 'bg-[var(--rx-accent)] text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                All-Time
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Wrapped"
              className="h-8 w-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive 9:16 Full-Bleed Story Stage (Tap Left/Right + Swipe) */}
        <div
          onTouchStart={(e) => {
            touchStartXRef.current = e.changedTouches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const delta = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (delta > 40) goPrevSlide();
            else if (delta < -40) goNextSlide();
          }}
          className="relative mx-auto w-full max-w-[300px] aspect-[9/16] max-h-[66dvh] rounded-3xl overflow-hidden bg-[#06060A] border border-amber-400/35 shadow-[0_24px_70px_rgba(168,85,247,0.34)] flex items-center justify-center select-none"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 opacity-45"
            style={{
              background:
                'linear-gradient(125deg, transparent 22%, rgba(254,240,138,0.16) 44%, rgba(255,255,255,0.22) 50%, rgba(168,85,247,0.12) 56%, transparent 78%)',
            }}
          />
          {currentPreviewUrl ? (
            <img
              src={currentPreviewUrl}
              alt={`${activeWrapped.monthLabel} Slide ${slideIndex + 1}: ${SLIDE_LABELS[slideIndex]}`}
              className="w-full h-full object-cover pointer-events-none"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-xs text-slate-300">
              <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
              <span>Rendering {SLIDE_LABELS[slideIndex]} Slide...</span>
            </div>
          )}

          {renderingSlide && currentPreviewUrl && (
            <div className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-black/70 text-[10px] text-white inline-flex items-center gap-1 pointer-events-none">
              <Loader2 className="w-3 h-3 animate-spin" />
              Updating...
            </div>
          )}

          {/* Tap Left (32%) / Tap Right (68%) Story Zones */}
          <button
            type="button"
            onClick={goPrevSlide}
            aria-label="Previous story slide"
            className="absolute inset-y-0 left-0 w-[32%] cursor-pointer focus:outline-none group flex items-center justify-start pl-2"
          >
            {slideIndex > 0 && (
              <span className="w-7 h-7 rounded-full bg-black/45 text-white/80 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                <ChevronLeft className="w-4 h-4" />
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={goNextSlide}
            aria-label="Next story slide"
            className="absolute inset-y-0 right-0 w-[68%] cursor-pointer focus:outline-none group flex items-center justify-end pr-2"
          >
            {slideIndex < 4 && (
              <span className="w-7 h-7 rounded-full bg-black/45 text-white/80 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                <ChevronRight className="w-4 h-4" />
              </span>
            )}
          </button>
        </div>

        {periodSummary.booksLogged > 0 && (
          <div className="text-center text-[11px] font-mono text-emerald-300/90">
            Includes {periodSummary.booksLogged} {periodSummary.booksLogged === 1 ? 'book' : 'books'} ({periodSummary.pagesLogged.toLocaleString()} pages)
          </div>
        )}

        {periodSummary.journalHighlights.length > 0 && (
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-2.5 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37]">
              Episode Journal Highlights
            </div>
            <div className="space-y-1">
              {periodSummary.journalHighlights.map((jh, idx) => (
                <div
                  key={`${jh.title}-${jh.ep}-${idx}`}
                  className="text-[11px] text-slate-200 leading-snug line-clamp-2"
                >
                  <span className="font-semibold text-white">
                    {jh.title} ({jh.isManga ? 'Ch' : 'Ep'} {jh.ep}):
                  </span>{' '}
                  <span className="text-slate-300 italic">“{jh.text}”</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {feedback && (
          <div className="text-center text-xs font-semibold text-emerald-300">{feedback}</div>
        )}

        {/* Quick Slide Stepper + Share / Save */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 px-1">
          <button
            type="button"
            disabled={slideIndex === 0}
            onClick={goPrevSlide}
            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 disabled:opacity-35 inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <span className="font-semibold text-slate-300">{SLIDE_LABELS[slideIndex]}</span>
          <button
            type="button"
            disabled={slideIndex === 4}
            onClick={goNextSlide}
            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 disabled:opacity-35 inline-flex items-center gap-1"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {exportingVideo && (
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-200">
              <span>Rendering Story Video</span>
              <span className="font-mono text-[#D4AF37]">{videoProgress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#A855F7] via-[#F43F5E] to-[#D4AF37] transition-all duration-150"
                style={{width: `${Math.max(6, videoProgress)}%`}}
              />
            </div>
          </div>
        )}

        {videoNotice && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-400/35 px-3 py-2 text-[11px] text-amber-200 text-center">
            {videoNotice}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={saving || renderingSlide || exportingVideo}
            onClick={() => void handleDownload()}
            className="min-h-11 px-3 rounded-2xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4 text-[#D4AF37]" />
            )}
            <span>Download Card</span>
          </button>

          <button
            type="button"
            disabled={sharing || renderingSlide || exportingVideo}
            onClick={() => void handleShare()}
            className="rx-pill-cta min-h-11 px-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {sharing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Share2 className="w-4 h-4" />
            )}
            <span>Share Slide</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={exportingVideo || sharing || saving}
            onClick={() => void handleExportStoryVideo('download')}
            className="min-h-11 px-3 rounded-2xl bg-gradient-to-r from-[#D4AF37]/20 to-[#A855F7]/20 hover:from-[#D4AF37]/30 hover:to-[#A855F7]/30 border border-[#D4AF37]/40 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition disabled:opacity-60"
          >
            {exportingVideo ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
            ) : (
              <Download className="w-4 h-4 text-[#D4AF37]" />
            )}
            <span>
              {exportingVideo ? `${videoProgress}%` : videoBlob ? 'Download Video' : 'Save Story Video'}
            </span>
          </button>

          <button
            type="button"
            disabled={exportingVideo || sharing || saving}
            onClick={() => void handleExportStoryVideo('share')}
            className="min-h-11 px-3 rounded-2xl bg-gradient-to-r from-[#A855F7]/25 via-[#F43F5E]/20 to-[#D4AF37]/25 hover:from-[#A855F7]/35 hover:via-[#F43F5E]/30 hover:to-[#D4AF37]/35 border border-[#D4AF37]/40 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition disabled:opacity-60"
          >
            {exportingVideo ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
            ) : (
              <Film className="w-4 h-4 text-[#D4AF37]" />
            )}
            <span>{exportingVideo ? `Rendering ${videoProgress}%` : 'Share Story Video'}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={saving || exportingVideo}
          onClick={() => void handleDownloadFullStoryPng()}
          className="w-full min-h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] font-semibold text-slate-300 hover:text-white flex items-center justify-center gap-1.5 transition disabled:opacity-50"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Download 9:16 Luxury Summary Card (PNG)</span>
        </button>
      </div>
    </div>,
    document.body
  );
};
