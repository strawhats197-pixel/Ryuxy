import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  List,
  Loader2,
  Maximize2,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Settings,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  fetchMangaPages,
  loadReaderSettings,
  openExternalReaderUrl,
  prefetchMangaPages,
  resolveMangaImageWithReferer,
  saveReaderSettings,
} from '../services/mangaReader';
import {getOfflineChapter, saveOfflineChapter} from '../services/offlineManga';
import {SuwayomiSourceInfo} from '../services/suwayomi';
import {MorphProgressButton} from './MicroInteractions';
import {
  CountryCode,
  MangaChapter,
  MangaExtension,
  MangaFitMode,
  MangaPage,
  MangaReaderBg,
  MangaReaderSettings,
  MangaReadingMode,
} from '../types/anime';

interface MangaReaderOverlayProps {
  anilistId?: number;
  mangaTitle: string;
  mangaCover?: string;
  chapters: MangaChapter[];
  initialChapterIndex: number;
  dataSaver: boolean;
  origin?: CountryCode | null;
  availableExtensions?: MangaExtension[];
  availableSuwayomiSources?: SuwayomiSourceInfo[];
  sourceAvailability?: Record<string, boolean> | null;
  activeSourceLabel?: string;
  onSwitchSource?: (
    sourceMode:
      | 'auto'
      | 'mangadex_only'
      | 'comick_only'
      | 'weebcentral_only'
      | 'mangapill_only'
      | 'extension'
      | 'suwayomi',
    ext?: MangaExtension,
    suwayomiSourceId?: string
  ) => void;
  onClose: () => void;
  onAutoTrackChapter: (
    chapterNumber: number
  ) => Promise<{xpEarned?: number; completedSeries?: boolean} | void> | void;
}

const READING_MODES: {value: MangaReadingMode; label: string}[] = [
  {value: 'longstrip', label: 'Longstrip'},
  {value: 'vertical_paged', label: 'Vertical Paged'},
  {value: 'rtl', label: 'Right-to-Left'},
  {value: 'ltr', label: 'Left-to-Right'},
];

const FIT_MODES: {value: MangaFitMode; label: string}[] = [
  {value: 'fit_width', label: 'Fit Width'},
  {value: 'fit_height', label: 'Fit Height'},
  {value: 'original', label: 'Original'},
];

const BG_OPTIONS: {value: MangaReaderBg; label: string; textDark?: boolean}[] = [
  {value: '#050507', label: 'Obsidian'},
  {value: '#121216', label: 'Dark Gray'},
  {value: '#F4ECD8', label: 'Sepia Warm', textDark: true},
  {value: '#FFFFFF', label: 'White', textDark: true},
];

// Session-level memory cache for resolved proxy/referer image URLs.
const resolvedChapterPageCache = new Map<string, string>();

function appendCacheBust(url: string, attempt: number): string {
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_ryx_r=${attempt}`;
}

interface ReaderPageImageProps {
  chapterId?: string;
  chapterUrl?: string;
  page: MangaPage;
  pageArrayIdx: number;
  resolvedUrl?: string;
  onResolvedUrl: (pageIndex: number, url: string) => void;
  className: string;
  zoomScale: number;
  isPriority: boolean;
  isLightBg: boolean;
  minSkeletonHeight?: number;
}

const ReaderPageImage: React.FC<ReaderPageImageProps> = ({
  chapterId,
  chapterUrl,
  page,
  pageArrayIdx,
  resolvedUrl,
  onResolvedUrl,
  className,
  zoomScale,
  isPriority,
  isLightBg,
  minSkeletonHeight = 360,
}) => {
  const cacheKey = `${chapterId || ''}_${page.index}`;
  const cachedInitial = resolvedUrl || resolvedChapterPageCache.get(cacheKey);
  const [activeSrc, setActiveSrc] = useState<string>(cachedInitial || page.imageUrl);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [retryCount, setRetryCount] = useState(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const nextUrl = resolvedUrl || resolvedChapterPageCache.get(cacheKey) || page.imageUrl;
    setActiveSrc(nextUrl);
    setStatus('loading');
    setRetryCount(0);
  }, [cacheKey, page.imageUrl, resolvedUrl]);

  const handleLoad = () => {
    if (!mountedRef.current) return;
    setStatus('loaded');
    if (activeSrc && !activeSrc.includes('_ryx_r=')) {
      resolvedChapterPageCache.set(cacheKey, activeSrc);
    }
  };

  const handleError = () => {
    if (!mountedRef.current) return;
    const raw = page.rawUrl || page.imageUrl;

    // Attempt 1: referer/proxy resolution
    if (retryCount === 0 && raw && !activeSrc.startsWith('data:')) {
      setRetryCount(1);
      setStatus('loading');
      void resolveMangaImageWithReferer(raw, chapterUrl).then((resolved) => {
        if (!mountedRef.current) return;
        if (resolved) {
          resolvedChapterPageCache.set(cacheKey, resolved);
          onResolvedUrl(page.index, resolved);
          setActiveSrc(resolved);
          return;
        }
        // If proxy returned nothing, fall through to cache-busted retry.
        setRetryCount(2);
        setActiveSrc(appendCacheBust(page.imageUrl, 1));
      });
      return;
    }

    // Attempt 2: cache-bust direct URL
    if (retryCount === 1 && !activeSrc.startsWith('data:')) {
      setRetryCount(2);
      setStatus('loading');
      setActiveSrc(appendCacheBust(raw || page.imageUrl, 2));
      return;
    }

    // All automatic retries exhausted — show clean retry card (never a broken icon)
    setStatus('error');
  };

  const handleManualRetry = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const raw = page.rawUrl || page.imageUrl;
    setRetryCount(0);
    setStatus('loading');
    if (raw && !raw.startsWith('data:')) {
      void resolveMangaImageWithReferer(raw, chapterUrl).then((resolved) => {
        if (!mountedRef.current) return;
        if (resolved) {
          resolvedChapterPageCache.set(cacheKey, resolved);
          onResolvedUrl(page.index, resolved);
          setActiveSrc(resolved);
        } else {
          setActiveSrc(appendCacheBust(raw, Date.now() % 10000));
        }
      });
    } else {
      setActiveSrc(appendCacheBust(page.imageUrl, Date.now() % 10000));
    }
  };

  if (status === 'error') {
    return (
      <div
        data-page-idx={pageArrayIdx}
        className="w-full max-w-2xl mx-auto px-4 py-10 flex items-center justify-center"
        style={{minHeight: minSkeletonHeight}}
      >
        <button
          type="button"
          onClick={handleManualRetry}
          className={`w-full max-w-xs rounded-2xl px-5 py-6 flex flex-col items-center justify-center gap-2.5 text-center transition-colors ${
            isLightBg
              ? 'bg-black/[0.06] hover:bg-black/[0.1] text-slate-900'
              : 'bg-[#0D0E12] hover:bg-[#14161D] text-white'
          }`}
        >
          <RefreshCw className={`w-5 h-5 ${isLightBg ? 'text-slate-700' : 'text-zinc-300'}`} />
          <div className="space-y-0.5">
            <div className="text-xs font-semibold">Page {page.index} failed to load</div>
            <div className={`text-[11px] ${isLightBg ? 'text-slate-600' : 'text-zinc-400'}`}>
              Tap to retry page
            </div>
          </div>
        </button>
      </div>
    );
  }

  return (
    <div
      data-page-idx={pageArrayIdx}
      className="relative w-full flex items-center justify-center"
      style={
        status === 'loading'
          ? {minHeight: minSkeletonHeight}
          : undefined
      }
    >
      {status === 'loading' && (
        <div
          className={`absolute inset-0 mx-auto max-w-3xl rounded-xl animate-pulse ${
            isLightBg ? 'bg-black/[0.08]' : 'bg-[#0E0E13]'
          }`}
        />
      )}
      <img
        src={activeSrc}
        alt={`Page ${page.index}`}
        loading={isPriority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={isPriority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onLoad={handleLoad}
        onError={handleError}
        style={
          zoomScale > 1
            ? {width: '100%', maxWidth: 'none', maxHeight: 'none', height: 'auto'}
            : undefined
        }
        className={`${className} transition-opacity duration-200 ${
          status === 'loaded' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};

export const MangaReaderOverlay: React.FC<MangaReaderOverlayProps> = ({
  anilistId,
  mangaTitle,
  mangaCover,
  chapters,
  initialChapterIndex,
  dataSaver,
  origin,
  availableExtensions,
  availableSuwayomiSources,
  sourceAvailability,
  activeSourceLabel,
  onSwitchSource,
  onClose,
  onAutoTrackChapter,
}) => {
  const [chapterIndex, setChapterIndex] = useState(initialChapterIndex);
  const [pages, setPages] = useState<MangaPage[]>([]);
  const [fallbackUrl, setFallbackUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [showHud, setShowHud] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showChapterDrawer, setShowChapterDrawer] = useState(false);
  const [showSourceDrawer, setShowSourceDrawer] = useState(false);
  const [chapterPage, setChapterPage] = useState(() => Math.floor(initialChapterIndex / 50));
  const [zoomScale, setZoomScale] = useState(1);
  const [proxiedPages, setProxiedPages] = useState<Record<number, string>>({});
  const [isOfflineCached, setIsOfflineCached] = useState(false);
  const [downloadingChapterId, setDownloadingChapterId] = useState<string | null>(null);
  const [downloadMsgByChapter, setDownloadMsgByChapter] = useState<Record<string, string>>({});
  const [downloadPctByChapter, setDownloadPctByChapter] = useState<Record<string, number>>({});
  const [chapterToast, setChapterToast] = useState('');
  const [settings, setSettings] = useState<MangaReaderSettings>(() => {
    const saved = loadReaderSettings();
    const isWebtoonOrigin = origin === 'KR' || origin === 'CN' || origin === 'TW';
    return isWebtoonOrigin ? {...saved, readingMode: 'longstrip'} : saved;
  });

  const mountedRef = useRef(true);
  const trackedChaptersRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const preloadedUrlsRef = useRef<Set<string>>(new Set());
  const touchStartRef = useRef<{x: number; y: number; dist: number | null}>({
    x: 0,
    y: 0,
    dist: null,
  });
  const lastTapRef = useRef<number>(0);

  const chaptersRef = useRef(chapters);
  chaptersRef.current = chapters;
  const chapterIndexRef = useRef(chapterIndex);
  chapterIndexRef.current = chapterIndex;
  const isPinchingRef = useRef(false);

  useEffect(() => {
    const maxIdx = Math.max(0, chaptersRef.current.length - 1);
    setChapterIndex(Math.max(0, Math.min(maxIdx, initialChapterIndex)));
  }, [initialChapterIndex]);

  useEffect(() => {
    const maxIdx = Math.max(0, chapters.length - 1);
    setChapterIndex((prev) => Math.max(0, Math.min(maxIdx, prev)));
  }, [chapters.length]);

  const currentChapter = chapters[chapterIndex];
  const activeChapterIdRef = useRef<string | undefined>(currentChapter?.id);
  activeChapterIdRef.current = currentChapter?.id;
  const currentChapterRef = useRef(currentChapter);
  currentChapterRef.current = currentChapter;
  const CHAPTERS_PER_PAGE = 50;
  const totalChapterPages = Math.max(1, Math.ceil(chapters.length / CHAPTERS_PER_PAGE));
  const isLightBg = settings.backgroundColor === '#F4ECD8' || settings.backgroundColor === '#FFFFFF';

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const updateSettings = useCallback((patch: Partial<MangaReaderSettings>) => {
    const next = {...settingsRef.current, ...patch};
    saveReaderSettings(next);
    setSettings(next);
  }, []);

  const handleResolvedPageUrl = useCallback((pageIndex: number, url: string) => {
    const chId = activeChapterIdRef.current;
    if (chId) {
      resolvedChapterPageCache.set(`${chId}_${pageIndex}`, url);
    }
    setProxiedPages((prev) => (prev[pageIndex] === url ? prev : {...prev, [pageIndex]: url}));
  }, []);

  // Preload next 5 pages in parallel ahead of scroll position.
  useEffect(() => {
    if (pages.length === 0 || typeof Image === 'undefined') return;
    const chId = currentChapter?.id || '';
    const start = Math.max(0, currentPageIdx);
    const end = Math.min(pages.length, currentPageIdx + 6);
    for (let i = start; i < end; i += 1) {
      const p = pages[i];
      if (!p) continue;
      const cacheKey = `${chId}_${p.index}`;
      const src = proxiedPages[p.index] || resolvedChapterPageCache.get(cacheKey) || p.imageUrl;
      if (!src || preloadedUrlsRef.current.has(src)) continue;
      preloadedUrlsRef.current.add(src);
      const img = new Image();
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = src;
    }
  }, [currentPageIdx, pages, proxiedPages, currentChapter?.id]);

  useEffect(() => {
    if (!settings.keepScreenAwake) return;
    let disposed = false;
    let sentinel: {release: () => Promise<void>} | null = null;
    const nav = navigator as unknown as {
      wakeLock?: {request: (type: 'screen') => Promise<{release: () => Promise<void>}>};
    };
    nav.wakeLock
      ?.request('screen')
      .then((s) => {
        if (disposed) {
          void s.release().catch(() => undefined);
          return;
        }
        sentinel = s;
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      void sentinel?.release().catch(() => undefined);
    };
  }, [settings.keepScreenAwake]);

  useEffect(() => {
    const ch = currentChapterRef.current;
    if (!ch) return;
    let active = true;
    let cleanupFn: (() => void) | undefined;
    setLoading(true);
    setPages([]);
    setProxiedPages({});
    setCurrentPageIdx(0);
    setZoomScale(1);
    setIsOfflineCached(false);
    setFallbackUrl(ch.url);

    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    if (anilistId) {
      void getOfflineChapter(anilistId, ch.id)
        .then((rec) => {
          if (active) setIsOfflineCached(Boolean(rec && rec.pages.length > 0));
        })
        .catch(() => undefined);
    }

    fetchMangaPages(ch, dataSaver, anilistId)
      .then((res) => {
        if (!active) {
          res.cleanup?.();
          return;
        }
        cleanupFn = res.cleanup;
        setPages(res.pages);
        setFallbackUrl(res.fallbackExternalUrl);
        // Prime memory cache map with any previously resolved URLs for this chapter
        const hydrated: Record<number, string> = {};
        for (const p of res.pages) {
          const cached = resolvedChapterPageCache.get(`${ch.id}_${p.index}`);
          if (cached) hydrated[p.index] = cached;
        }
        if (Object.keys(hydrated).length > 0) {
          setProxiedPages(hydrated);
        }
        const nextChapter = chaptersRef.current[chapterIndexRef.current + 1];
        if (res.pages.length > 0 && nextChapter) {
          prefetchMangaPages(nextChapter, dataSaver, anilistId);
        }
      })
      .catch(() => {
        if (active) {
          setPages([]);
          setFallbackUrl(ch.url);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      cleanupFn?.();
    };
  }, [currentChapter?.id, dataSaver, anilistId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const isDownloadingCurrent = Boolean(
    currentChapter && downloadingChapterId === currentChapter.id
  );
  const currentDownloadMsg = currentChapter
    ? downloadMsgByChapter[currentChapter.id] || ''
    : '';
  const currentDownloadPct = currentChapter
    ? downloadPctByChapter[currentChapter.id] ?? 0
    : 0;

  const handleDownloadCurrentChapter = useCallback(async () => {
    if (!anilistId || !currentChapter || pages.length === 0) return;
    const targetChapter = currentChapter;
    const targetChapterId = targetChapter.id;
    if (downloadingChapterId === targetChapterId) return;
    setDownloadingChapterId(targetChapterId);
    setDownloadMsgByChapter((prev) => ({...prev, [targetChapterId]: ''}));
    try {
      const resolvedPages = pages.map((p) => ({
        ...p,
        imageUrl:
          proxiedPages[p.index] ||
          resolvedChapterPageCache.get(`${targetChapterId}_${p.index}`) ||
          p.imageUrl,
      }));
      await saveOfflineChapter({
        anilistId,
        mangaTitle,
        coverImage: mangaCover,
        chapter: targetChapter,
        pages: resolvedPages,
        onProgress: (done, total) => {
          if (mountedRef.current) {
            setDownloadMsgByChapter((prev) => ({
              ...prev,
              [targetChapterId]: `${done}/${total}`,
            }));
            setDownloadPctByChapter((prev) => ({
              ...prev,
              [targetChapterId]: total > 0 ? Math.round((done / total) * 100) : 0,
            }));
          }
        },
      });
      if (!mountedRef.current) return;
      if (activeChapterIdRef.current === targetChapterId) {
        setIsOfflineCached(true);
      }
      setDownloadMsgByChapter((prev) => ({...prev, [targetChapterId]: 'Saved'}));
    } catch {
      if (mountedRef.current) {
        setDownloadMsgByChapter((prev) => ({...prev, [targetChapterId]: 'Failed'}));
      }
    } finally {
      if (mountedRef.current) {
        setDownloadingChapterId((prev) => (prev === targetChapterId ? null : prev));
      }
    }
  }, [anilistId, currentChapter, pages, proxiedPages, mangaTitle, mangaCover, downloadingChapterId]);

  const markChapterCompleted = useCallback(() => {
    if (!settings.autoTrackProgress || !currentChapter) return;
    if (trackedChaptersRef.current.has(currentChapter.id)) return;
    const num = currentChapter.numericChapter;
    if (num !== null && Number.isFinite(num)) {
      const chInt = Math.floor(num);
      if (chInt >= 1) {
        const chapterId = currentChapter.id;
        trackedChaptersRef.current.add(chapterId);
        void Promise.resolve(onAutoTrackChapter(chInt))
          .then((res) => {
            if (!mountedRef.current) return;
            const xp = res && typeof res.xpEarned === 'number' ? res.xpEarned : 0;
            const completed = Boolean(res && res.completedSeries);
            const msg = completed
              ? `Chapter ${chInt} · Series Completed${xp > 0 ? ` +${xp} XP` : ''}`
              : `Chapter ${chInt} Marked Read${xp > 0 ? ` +${xp} XP` : ''}`;
            setChapterToast(msg);
            if (toastTimerRef.current) {
              clearTimeout(toastTimerRef.current);
              toastTimerRef.current = null;
            }
            toastTimerRef.current = setTimeout(() => {
              toastTimerRef.current = null;
              if (mountedRef.current) setChapterToast('');
            }, 3200);
          })
          .catch(() => {
            trackedChaptersRef.current.delete(chapterId);
          });
      }
    }
  }, [settings.autoTrackProgress, currentChapter, onAutoTrackChapter]);

  useEffect(() => {
    if (pages.length > 0 && currentPageIdx >= pages.length - 1) {
      markChapterCompleted();
    }
  }, [currentPageIdx, pages.length, markChapterCompleted]);

  const isHorizontal = settings.readingMode === 'rtl' || settings.readingMode === 'ltr';

  const goNextPage = useCallback(() => {
    if (pages.length === 0) return;
    if (currentPageIdx < pages.length - 1) {
      setCurrentPageIdx((prev) => (prev < pages.length - 1 ? prev + 1 : prev));
      return;
    }
    if (chapterIndex < chapters.length - 1) {
      markChapterCompleted();
      setCurrentPageIdx(0);
      setChapterIndex((c) => (c < chapters.length - 1 ? c + 1 : c));
    }
  }, [pages.length, currentPageIdx, chapterIndex, chapters.length, markChapterCompleted]);

  const goPrevPage = useCallback(() => {
    if (pages.length === 0) return;
    if (currentPageIdx > 0) {
      setCurrentPageIdx((prev) => (prev > 0 ? prev - 1 : prev));
      return;
    }
    if (chapterIndex > 0) {
      setCurrentPageIdx(0);
      setChapterIndex((c) => (c > 0 ? c - 1 : c));
    }
  }, [pages.length, currentPageIdx, chapterIndex]);

  const handleViewportClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      setZoomScale((z) => (z > 1.1 ? 1 : 1.75));
      lastTapRef.current = 0;
      return;
    }
    lastTapRef.current = now;

    if (showSettings || showChapterDrawer || showSourceDrawer) {
      setShowSettings(false);
      setShowChapterDrawer(false);
      setShowSourceDrawer(false);
      return;
    }

    if (!isHorizontal) {
      setShowHud((v) => !v);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.28) {
      if (settings.readingMode === 'rtl') goNextPage();
      else goPrevPage();
    } else if (relX > 0.72) {
      if (settings.readingMode === 'rtl') goPrevPage();
      else goNextPage();
    } else {
      setShowHud((v) => !v);
    }
  };

  const handleScrollVertical = (e: React.UIEvent<HTMLDivElement>) => {
    if (isHorizontal || pages.length === 0) return;
    const el = e.currentTarget;
    const mid = el.scrollTop + el.clientHeight * 0.45;
    const pageEls = el.querySelectorAll('[data-page-idx]');
    let matchedIdx = -1;
    for (let i = 0; i < pageEls.length; i += 1) {
      const pageEl = pageEls[i] as HTMLElement;
      if (pageEl.offsetTop + pageEl.offsetHeight >= mid) {
        const parsed = Number(pageEl.dataset.pageIdx);
        if (Number.isFinite(parsed)) matchedIdx = parsed;
        break;
      }
    }
    if (matchedIdx < 0 && pageEls.length > 0) {
      const lastParsed = Number((pageEls[pageEls.length - 1] as HTMLElement).dataset.pageIdx);
      if (Number.isFinite(lastParsed)) matchedIdx = lastParsed;
    }
    if (matchedIdx >= 0) {
      setCurrentPageIdx(Math.min(pages.length - 1, Math.max(0, matchedIdx)));
    }
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 160) {
      markChapterCompleted();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length >= 2) {
      isPinchingRef.current = true;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      touchStartRef.current.dist = Math.hypot(dx, dy);
    } else if (e.touches.length === 1 && !isPinchingRef.current) {
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        dist: null,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length >= 2) {
      isPinchingRef.current = true;
      if (touchStartRef.current.dist) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const newDist = Math.hypot(dx, dy);
        const delta = newDist / touchStartRef.current.dist;
        if (Math.abs(delta - 1) > 0.04) {
          setZoomScale((prev) => Math.min(2.6, Math.max(1, Number((prev * delta).toFixed(2)))));
          touchStartRef.current.dist = newDist;
        }
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isPinchingRef.current) {
      if (e.touches.length === 0) {
        isPinchingRef.current = false;
        touchStartRef.current.dist = null;
      }
      return;
    }
    if (!isHorizontal || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4 && zoomScale <= 1.05) {
      if (dx < 0) {
        if (settings.readingMode === 'ltr') goNextPage();
        else goPrevPage();
      } else {
        if (settings.readingMode === 'ltr') goPrevPage();
        else goNextPage();
      }
    }
  };

  const handleTouchCancel = () => {
    isPinchingRef.current = false;
    touchStartRef.current.dist = null;
  };

  const imageFitClass = useMemo(() => {
    if (settings.fitMode === 'fit_height') return 'max-h-[92vh] w-auto mx-auto object-contain';
    if (settings.fitMode === 'original') return 'w-auto max-w-none mx-auto';
    return 'w-full max-w-3xl mx-auto h-auto object-contain';
  }, [settings.fitMode]);

  const activePage = pages[currentPageIdx] ?? pages[0];
  const hasPrevChapter = chapterIndex > 0;
  const hasNextChapter = chapterIndex < chapters.length - 1;
  const anyDrawerOpen = showSourceDrawer || showSettings || showChapterDrawer;

  const overlayContent = (
    <div
      data-testid="manga-reader-overlay"
      data-ryu-hide="true"
      className="fixed inset-0 z-[100] flex flex-col select-none"
      style={{backgroundColor: settings.backgroundColor}}
      role="dialog"
      aria-modal="true"
      aria-label={`Reading ${mangaTitle}`}
    >
      {showHud && (
        <header className="fixed top-0 left-0 right-0 z-20 pt-[max(env(safe-area-inset-top),0.75rem)] bg-[#050507]/80 backdrop-blur-md border-b border-white/[0.06] px-2.5 py-2 flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Exit manga reader"
              className="min-h-[38px] min-w-[38px] rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 text-white"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold truncate leading-tight">{mangaTitle}</div>
              <div className="text-[11px] text-zinc-400 truncate leading-tight">
                {currentChapter?.label || 'Chapter'}
                {activeSourceLabel ? ` · ${activeSourceLabel}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {onSwitchSource && (
              <button
                type="button"
                onClick={() => {
                  setShowSettings(false);
                  setShowChapterDrawer(false);
                  setShowSourceDrawer((v) => !v);
                }}
                aria-label="Switch Extension Source"
                className={`min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center transition-colors ${
                  showSourceDrawer ? 'bg-white text-[#08080A]' : 'text-zinc-200 hover:bg-white/10'
                }`}
              >
                <Puzzle className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowSettings(false);
                setShowSourceDrawer(false);
                setShowChapterDrawer((v) => !v);
              }}
              aria-label="Chapter list"
              className={`min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center transition-colors ${
                showChapterDrawer ? 'bg-white text-[#08080A]' : 'text-zinc-200 hover:bg-white/10'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            {anilistId && pages.length > 0 && (
              <MorphProgressButton
                status={
                  isDownloadingCurrent
                    ? 'loading'
                    : isOfflineCached
                    ? 'done'
                    : 'idle'
                }
                progressPct={currentDownloadPct}
                onClick={() => {
                  void handleDownloadCurrentChapter();
                }}
                disabled={isOfflineCached}
                idleLabel={<Download className="w-4 h-4" />}
                loadingLabel={currentDownloadMsg || 'Saving'}
                doneLabel="Saved"
                className={`min-h-[34px] px-2.5 rounded-full text-[11px] font-semibold flex items-center justify-center ${
                  isOfflineCached
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-white/[0.08] hover:bg-white/[0.14] text-zinc-200'
                }`}
              />
            )}
            <button
              type="button"
              onClick={() => {
                setShowChapterDrawer(false);
                setShowSourceDrawer(false);
                setShowSettings((v) => !v);
              }}
              aria-label="Reader settings"
              className={`min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center transition-colors ${
                showSettings ? 'bg-white text-[#08080A]' : 'text-zinc-200 hover:bg-white/10'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      <div
        ref={scrollContainerRef}
        onClick={handleViewportClick}
        onScroll={handleScrollVertical}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        className={`flex-1 overflow-auto transition-[padding] duration-200 ${
          isHorizontal
            ? showHud
              ? 'flex items-center justify-center p-2 pt-16 pb-24'
              : 'flex items-center justify-center p-1 pb-6'
            : showHud
            ? 'pt-14 pb-28'
            : 'pt-0 pb-8'
        }`}
      >
        {loading ? (
          <div className="w-full max-w-3xl mx-auto px-3 pt-4 space-y-3">
            {[420, 520].map((h, i) => (
              <div
                key={i}
                style={{height: h}}
                className={`w-full rounded-xl animate-pulse ${
                  isLightBg ? 'bg-black/[0.08]' : 'bg-[#0E0E13]'
                }`}
              />
            ))}
          </div>
        ) : pages.length === 0 ? (
          <div className="h-full min-h-[60vh] flex flex-col items-center justify-center gap-4 px-6 text-center max-w-md mx-auto">
            <Maximize2 className="w-9 h-9 text-[var(--rx-accent)]" />
            <div className="space-y-1.5">
              <h3 className={`font-display text-base font-bold ${isLightBg ? 'text-slate-900' : 'text-white'}`}>
                Pages Protected on This Source
              </h3>
              <p className={`text-xs leading-relaxed ${isLightBg ? 'text-slate-700' : 'text-zinc-400'}`}>
                Switch extensions in-reader or open this chapter cleanly in the in-app browser without leaving Ryuxy.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {onSwitchSource && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowSourceDrawer(true);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-white/[0.08] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Puzzle className="w-4 h-4" />
                  <span>Switch Source</span>
                </button>
              )}
              {fallbackUrl && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void openExternalReaderUrl(fallbackUrl);
                  }}
                  className="min-h-[42px] px-5 rounded-xl bg-white text-[#08080A] text-xs font-semibold inline-flex items-center gap-2"
                >
                  <span>Open In-App Browser</span>
                  <ExternalLink className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : isHorizontal && activePage ? (
          <div
            className="min-w-full flex items-center justify-center shrink-0"
            style={{width: zoomScale > 1 ? `${Math.round(zoomScale * 100)}%` : '100%'}}
          >
            <ReaderPageImage
              chapterId={currentChapter?.id}
              chapterUrl={currentChapter?.url}
              page={activePage}
              pageArrayIdx={currentPageIdx}
              resolvedUrl={proxiedPages[activePage.index]}
              onResolvedUrl={handleResolvedPageUrl}
              className={imageFitClass}
              zoomScale={zoomScale}
              isPriority
              isLightBg={isLightBg}
              minSkeletonHeight={460}
            />
          </div>
        ) : (
          <div
            className="flex flex-col items-center mx-auto"
            style={{
              width: zoomScale > 1 ? `${Math.round(zoomScale * 100)}%` : '100%',
              gap: `${settings.readingMode === 'longstrip' ? settings.pageGap : Math.max(8, settings.pageGap)}px`,
            }}
          >
            {pages.map((page, pageArrayIdx) => (
              <ReaderPageImage
                key={`${currentChapter?.id || 'ch'}-${page.index}`}
                chapterId={currentChapter?.id}
                chapterUrl={currentChapter?.url}
                page={page}
                pageArrayIdx={pageArrayIdx}
                resolvedUrl={proxiedPages[page.index]}
                onResolvedUrl={handleResolvedPageUrl}
                className={imageFitClass}
                zoomScale={zoomScale}
                isPriority={Math.abs(pageArrayIdx - currentPageIdx) <= 2}
                isLightBg={isLightBg}
                minSkeletonHeight={320}
              />
            ))}
          </div>
        )}
      </div>

      {chapterToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[max(calc(env(safe-area-inset-top)+4rem),4.75rem)] left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-emerald-500/95 text-white text-xs font-bold shadow-xl flex items-center gap-1.5 whitespace-nowrap pointer-events-none"
        >
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{chapterToast}</span>
        </div>
      )}

      {settings.showPageIndicator && pages.length > 0 && !anyDrawerOpen && showHud && (
        <div
          data-testid="manga-page-indicator"
          className="fixed right-3 z-20 rounded-lg bg-[#0E0E13]/85 backdrop-blur-md px-2.5 py-1 text-[11px] font-mono text-white pointer-events-none transition-all duration-200 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]"
        >
          {currentPageIdx + 1} / {pages.length}
        </div>
      )}

      {/* Whisper-thin unobtrusive bottom progress/scrub bar during active reading */}
      {!showHud && !anyDrawerOpen && pages.length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          data-testid="manga-scrub-bar"
          className="fixed inset-x-0 bottom-0 z-20 px-4 pt-2 pb-[max(env(safe-area-inset-bottom),0.55rem)] flex items-center gap-3 pointer-events-none"
        >
          <div className="pointer-events-auto relative flex-1 h-4 flex items-center">
            <div className="w-full h-[2px] rounded-full bg-white/15 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  isLightBg ? 'bg-slate-900/70' : 'bg-white/80'
                }`}
                style={{
                  width: `${
                    pages.length > 1
                      ? Math.round((currentPageIdx / (pages.length - 1)) * 100)
                      : 100
                  }%`,
                }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(0, pages.length - 1)}
              value={currentPageIdx}
              onChange={(e) => {
                const nextIdx = Number(e.target.value);
                setCurrentPageIdx(nextIdx);
                if (!isHorizontal && scrollContainerRef.current) {
                  const targetEl = scrollContainerRef.current.querySelector(
                    `[data-page-idx="${nextIdx}"]`
                  ) as HTMLElement | null;
                  targetEl?.scrollIntoView({block: 'start', behavior: 'auto'});
                }
              }}
              aria-label="Reading progress scrub bar"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>
          {settings.showPageIndicator && (
            <span
              className={`text-[10px] font-mono tabular-nums shrink-0 drop-shadow-sm ${
                isLightBg ? 'text-slate-900/65' : 'text-white/55'
              }`}
            >
              {currentPageIdx + 1}/{pages.length}
            </span>
          )}
        </div>
      )}

      {showHud && (
        <footer className="fixed bottom-0 left-0 right-0 z-20 pb-[max(env(safe-area-inset-bottom),0.5rem)] bg-[#050507]/85 backdrop-blur-md border-t border-white/[0.06] px-3 pt-2 flex items-center justify-between gap-2 text-white">
          <button
            type="button"
            disabled={!hasPrevChapter}
            onClick={() => setChapterIndex((i) => Math.max(0, i - 1))}
            className="min-h-[38px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold flex items-center gap-1 disabled:opacity-35"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev Ch</span>
          </button>

          {pages.length > 0 && isHorizontal ? (
            <input
              type="range"
              min={0}
              max={pages.length - 1}
              value={currentPageIdx}
              onChange={(e) => setCurrentPageIdx(Number(e.target.value))}
              className="flex-1 accent-white"
              aria-label="Page slider"
            />
          ) : (
            <span className="text-[11px] font-mono text-zinc-400 truncate">
              {currentChapter?.label || ''}
            </span>
          )}

          <button
            type="button"
            disabled={!hasNextChapter}
            onClick={() => {
              markChapterCompleted();
              setChapterIndex((i) => Math.min(chapters.length - 1, i + 1));
            }}
            className="min-h-[38px] px-3 rounded-xl bg-white text-[#08080A] text-xs font-semibold flex items-center gap-1 disabled:opacity-35"
          >
            <span>Next Ch</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </footer>
      )}

      {anyDrawerOpen && (
        <div
          className="fixed inset-0 z-[25] bg-black/60"
          onClick={() => {
            setShowSourceDrawer(false);
            setShowSettings(false);
            setShowChapterDrawer(false);
          }}
        />
      )}

      {showSourceDrawer && onSwitchSource && (
        <div
          data-ryu-hide="true"
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-0 bottom-0 z-30 max-h-[82vh] overflow-y-auto rounded-t-[20px] bg-[#0E0E13] px-5 pt-2.5 pb-[max(env(safe-area-inset-bottom),1.5rem)] space-y-4 text-white"
        >
          <div className="mx-auto h-1 w-9 rounded-full bg-white/20" />
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">Switch Source</h3>
            <button
              type="button"
              onClick={() => setShowSourceDrawer(false)}
              aria-label="Close source sheet"
              className="min-h-[34px] min-w-[34px] rounded-full text-zinc-400 hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-white/[0.08]">
            <button
              type="button"
              onClick={() => {
                onSwitchSource('auto');
                setShowSourceDrawer(false);
              }}
              className="w-full py-3 text-left text-[13px] font-medium flex items-center justify-between hover:bg-white/[0.03] px-1"
            >
              <span>Auto Cascade</span>
              <span className="text-[11px] text-emerald-400">Recommended</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSwitchSource('mangadex_only');
                setShowSourceDrawer(false);
              }}
              className="w-full py-3 text-left text-[13px] font-medium text-zinc-200 hover:bg-white/[0.03] px-1 flex items-center justify-between"
            >
              <span>MangaDex</span>
              {sourceAvailability?.mangadex === false && (
                <span className="text-[10px] text-amber-400/80">Retry</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onSwitchSource('comick_only');
                setShowSourceDrawer(false);
              }}
              className="w-full py-3 text-left text-[13px] font-medium text-zinc-200 hover:bg-white/[0.03] px-1 flex items-center justify-between"
            >
              <span>ComicK</span>
              {sourceAvailability?.comick === false && (
                <span className="text-[10px] text-amber-400/80">Retry</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onSwitchSource('weebcentral_only');
                setShowSourceDrawer(false);
              }}
              className="w-full py-3 text-left text-[13px] font-medium text-zinc-200 hover:bg-white/[0.03] px-1 flex items-center justify-between"
            >
              <span>WeebCentral</span>
              {sourceAvailability?.weebcentral === false && (
                <span className="text-[10px] text-amber-400/80">Retry</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                onSwitchSource('mangapill_only');
                setShowSourceDrawer(false);
              }}
              className="w-full py-3 text-left text-[13px] font-medium text-zinc-200 hover:bg-white/[0.03] px-1 flex items-center justify-between"
            >
              <span>MangaPill</span>
              {sourceAvailability?.mangapill === false && (
                <span className="text-[10px] text-amber-400/80">Retry</span>
              )}
            </button>
            {(availableSuwayomiSources ?? []).map((src) => (
              <button
                key={`suw-${src.id}`}
                type="button"
                onClick={() => {
                  onSwitchSource('suwayomi', undefined, src.id);
                  setShowSourceDrawer(false);
                }}
                className="w-full py-3 text-left text-[13px] font-medium text-zinc-200 hover:bg-white/[0.03] px-1 flex items-center justify-between"
              >
                <span>{src.displayName}</span>
                <span className="text-[11px] text-zinc-500">Extension</span>
              </button>
            ))}
            {(availableExtensions ?? [])
              .filter(
                (e) =>
                  e.enabled &&
                  e.id !== 'mangadex' &&
                  e.id !== 'comick' &&
                  e.id !== 'weebcentral' &&
                  e.id !== 'mangapill' &&
                  !e.name.toLowerCase().includes('mangadex')
              )
              .map((ext) => (
                <button
                  key={ext.id}
                  type="button"
                  onClick={() => {
                    onSwitchSource('extension', ext);
                    setShowSourceDrawer(false);
                  }}
                  className="w-full py-3 text-left text-[13px] font-medium text-zinc-200 hover:bg-white/[0.03] px-1"
                >
                  {ext.name}
                </button>
              ))}
          </div>
        </div>
      )}

      {showSettings && (
        <div
          data-ryu-hide="true"
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-0 bottom-0 z-30 max-h-[82vh] overflow-y-auto rounded-t-[20px] bg-[#0E0E13] px-5 pt-2.5 pb-[max(env(safe-area-inset-bottom),1.5rem)] space-y-5 text-white"
        >
          <div className="mx-auto h-1 w-9 rounded-full bg-white/20" />
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">Reader Settings</h3>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              aria-label="Close reader settings"
              className="min-h-[34px] min-w-[34px] rounded-full text-zinc-400 hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-400">Zoom</span>
              <span className="text-[11px] font-mono text-zinc-400">{Math.round(zoomScale * 100)}%</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                className="min-h-[38px] rounded-xl bg-white/[0.06] text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5"
              >
                <ZoomOut className="w-3.5 h-3.5" />
                <span>Out</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomScale(1)}
                className="min-h-[38px] rounded-xl bg-white/[0.06] text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                className="min-h-[38px] rounded-xl bg-white/[0.06] text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>In</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-400">Reading Mode</div>
            <div className="grid grid-cols-2 gap-2">
              {READING_MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => updateSettings({readingMode: m.value})}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-medium text-left transition-colors ${
                    settings.readingMode === m.value
                      ? 'bg-white text-[#08080A] font-semibold'
                      : 'bg-white/[0.06] text-zinc-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-400">Image Fit</div>
            <div className="grid grid-cols-3 gap-2">
              {FIT_MODES.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => updateSettings({fitMode: f.value})}
                  className={`min-h-[38px] px-2.5 rounded-xl text-xs font-medium transition-colors ${
                    settings.fitMode === f.value
                      ? 'bg-white text-[#08080A] font-semibold'
                      : 'bg-white/[0.06] text-zinc-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-400">Background</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {BG_OPTIONS.map((bg) => {
                const active = settings.backgroundColor === bg.value;
                return (
                  <button
                    key={bg.value}
                    type="button"
                    onClick={() => updateSettings({backgroundColor: bg.value})}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-medium flex items-center justify-between gap-2 ${
                      active ? 'ring-2 ring-white' : 'ring-1 ring-white/[0.08]'
                    }`}
                    style={{
                      backgroundColor: bg.value,
                      color: bg.textDark ? '#111827' : '#F8FAFC',
                    }}
                  >
                    <span className="truncate">{bg.label}</span>
                    {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {!isHorizontal && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="font-medium">Page Gap</span>
                <span className="font-mono">{settings.pageGap}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={32}
                step={2}
                value={settings.pageGap}
                onChange={(e) => updateSettings({pageGap: Number(e.target.value)})}
                className="w-full accent-white"
              />
            </div>
          )}

          <div className="divide-y divide-white/[0.08]">
            {[
              {key: 'showPageIndicator' as const, label: 'Show page indicator', val: settings.showPageIndicator},
              {key: 'keepScreenAwake' as const, label: 'Keep screen awake', val: settings.keepScreenAwake},
              {key: 'autoTrackProgress' as const, label: 'Auto-track chapter progress', val: settings.autoTrackProgress},
            ].map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-3 py-3">
                <span className="text-[13px] text-zinc-200">{row.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={row.val}
                  onClick={() => updateSettings({[row.key]: !row.val})}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    row.val ? 'bg-white' : 'bg-white/20'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full transition-transform ${
                      row.val ? 'translate-x-4 bg-[#08080A]' : 'translate-x-0 bg-white'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {showChapterDrawer && (
        <div
          data-ryu-hide="true"
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-0 bottom-0 z-30 max-h-[82vh] flex flex-col rounded-t-[20px] bg-[#0E0E13] px-5 pt-2.5 pb-[max(env(safe-area-inset-bottom),1.5rem)] text-white space-y-3"
        >
          <div className="mx-auto h-1 w-9 rounded-full bg-white/20 shrink-0" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold">Jump to Chapter</h3>
              <p className="text-[11px] text-zinc-400">{chapters.length} chapters</p>
            </div>
            <button
              type="button"
              onClick={() => setShowChapterDrawer(false)}
              aria-label="Close chapter list"
              className="min-h-[34px] min-w-[34px] rounded-full text-zinc-400 hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {totalChapterPages > 1 && (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 shrink-0">
              {Array.from({length: totalChapterPages}).map((_, pIdx) => {
                const start = pIdx * CHAPTERS_PER_PAGE + 1;
                const end = Math.min(chapters.length, (pIdx + 1) * CHAPTERS_PER_PAGE);
                return (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => setChapterPage(pIdx)}
                    className={`min-h-[32px] px-3 rounded-xl text-xs font-mono shrink-0 transition-colors ${
                      chapterPage === pIdx
                        ? 'bg-white text-[#08080A] font-semibold'
                        : 'bg-white/[0.06] text-zinc-300'
                    }`}
                  >
                    #{start}–{end}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.08] pr-1">
            {chapters
              .slice(chapterPage * CHAPTERS_PER_PAGE, (chapterPage + 1) * CHAPTERS_PER_PAGE)
              .map((ch, localIdx) => {
                const absIdx = chapterPage * CHAPTERS_PER_PAGE + localIdx;
                const active = absIdx === chapterIndex;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setChapterIndex(absIdx);
                      setShowChapterDrawer(false);
                    }}
                    className={`w-full py-2.5 px-1 text-left text-[13px] flex items-center justify-between gap-2 transition-colors ${
                      active ? 'text-white font-semibold' : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{ch.label}</div>
                      {ch.scanlationGroup && (
                        <div className="text-[11px] text-zinc-500 truncate">{ch.scanlationGroup}</div>
                      )}
                    </div>
                    {active && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );

  if (typeof document === 'undefined') return overlayContent;
  return createPortal(overlayContent, document.body);
};
