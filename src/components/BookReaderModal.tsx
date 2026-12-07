import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import ePub, {Book as EpubBook, NavItem, Rendition} from 'epubjs';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Bookmark,
  BookmarkPlus,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  List,
  Loader2,
  Palette,
  Pause,
  Play,
  Sparkles,
  SunMedium,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import {apiUrl} from '../services/appMeta';
import {updateOfflineBookProgress} from '../services/offlineBooks';
import {BookCatalogItem, OfflineBookRecord} from '../types/anime';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface BookReaderModalProps {
  open: boolean;
  book: BookCatalogItem | null;
  offlineRecord?: OfflineBookRecord | null;
  initialPage?: number;
  onClose: () => void;
  onSyncProgress?: (page: number, totalPages: number) => void;
  onAttachLocalFile?: (file: File) => void;
}

export type BookReadingMode = 'longstrip' | 'paged' | 'auto_scroll';
type ReaderThemeId = 'obsidian' | 'sepia' | 'amoled' | 'daylight';
type ReaderFontFamily = 'serif' | 'sans' | 'mono';
type ReaderLineSpacing = 'compact' | 'balanced' | 'airy';
type ReaderMarginWidth = 'narrow' | 'medium' | 'wide';

interface ReaderThemeSpec {
  id: ReaderThemeId;
  label: string;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  swatch: string;
}

const READER_THEMES: ReaderThemeSpec[] = [
  {
    id: 'obsidian',
    label: 'Obsidian Dark',
    bg: '#090d16',
    surface: '#111827',
    text: '#e2e8f0',
    muted: '#94a3b8',
    border: 'rgba(255,255,255,0.12)',
    swatch: '#090d16',
  },
  {
    id: 'sepia',
    label: 'Sepia Paper',
    bg: '#f5ecd9',
    surface: '#ebe0c8',
    text: '#3b2e1e',
    muted: '#6e5840',
    border: 'rgba(59,46,30,0.18)',
    swatch: '#e8d8b7',
  },
  {
    id: 'amoled',
    label: 'Pure Black AMOLED',
    bg: '#000000',
    surface: '#0a0a0d',
    text: '#f1f5f9',
    muted: '#94a3b8',
    border: 'rgba(255,255,255,0.14)',
    swatch: '#000000',
  },
  {
    id: 'daylight',
    label: 'Daylight',
    bg: '#ffffff',
    surface: '#f3f4f6',
    text: '#111827',
    muted: '#4b5563',
    border: 'rgba(17,24,39,0.14)',
    swatch: '#ffffff',
  },
];

const LINE_SPACING_OPTIONS: {id: ReaderLineSpacing; label: string; value: number}[] = [
  {id: 'compact', label: 'Compact', value: 1.38},
  {id: 'balanced', label: 'Balanced', value: 1.68},
  {id: 'airy', label: 'Airy', value: 2.02},
];

const MARGIN_WIDTH_OPTIONS: {
  id: ReaderMarginWidth;
  label: string;
  paddingPx: number;
  containerClass: string;
}[] = [
  {id: 'narrow', label: 'Wide Text', paddingPx: 10, containerClass: 'max-w-4xl'},
  {id: 'medium', label: 'Balanced', paddingPx: 22, containerClass: 'max-w-3xl'},
  {id: 'wide', label: 'Cozy', paddingPx: 40, containerClass: 'max-w-xl'},
];

const READER_PREFS_KEY = 'ryuxy_book_reader_prefs_v2';
const BOOKMARKS_KEY_PREFIX = 'ryuxy_book_bookmarks_v1_';

interface ReaderPrefs {
  readingMode: BookReadingMode;
  autoScrollSpeed: number; // 1 .. 5
  theme: ReaderThemeId;
  fontFamily: ReaderFontFamily;
  fontSizePx: number;
  lineSpacing: ReaderLineSpacing;
  marginWidth: ReaderMarginWidth;
  brightnessPct: number; // 35 .. 100
  pdfScale: number;
}

const DEFAULT_READER_PREFS: ReaderPrefs = {
  readingMode: 'longstrip',
  autoScrollSpeed: 2,
  theme: 'obsidian',
  fontFamily: 'serif',
  fontSizePx: 18,
  lineSpacing: 'balanced',
  marginWidth: 'medium',
  brightnessPct: 100,
  pdfScale: 1.25,
};

function loadReaderPrefs(): ReaderPrefs {
  try {
    const raw = localStorage.getItem(READER_PREFS_KEY);
    if (!raw) return DEFAULT_READER_PREFS;
    return {...DEFAULT_READER_PREFS, ...(JSON.parse(raw) as Partial<ReaderPrefs>)};
  } catch {
    return DEFAULT_READER_PREFS;
  }
}

function saveReaderPrefs(prefs: ReaderPrefs): void {
  try {
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

interface BookBookmark {
  id: string;
  label: string;
  chapterTitle: string;
  page: number;
  pct: number;
  cfi?: string;
  createdAt: number;
}

function loadBookBookmarks(bookId: number): BookBookmark[] {
  try {
    const raw = localStorage.getItem(`${BOOKMARKS_KEY_PREFIX}${bookId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BookBookmark[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBookBookmarks(bookId: number, items: BookBookmark[]): void {
  try {
    localStorage.setItem(`${BOOKMARKS_KEY_PREFIX}${bookId}`, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore
  }
}

function fontFamilyCss(kind: ReaderFontFamily): string {
  if (kind === 'mono') {
    return 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  }
  if (kind === 'sans') {
    return 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  }
  return 'Georgia, Cambria, "Times New Roman", Times, serif';
}

interface FlatTocItem {
  id: string;
  label: string;
  href?: string;
  pageNumber?: number;
  depth: number;
}

function flattenEpubNav(items: NavItem[], depth = 0): FlatTocItem[] {
  const out: FlatTocItem[] = [];
  for (const item of items) {
    const label = (item.label || '').trim() || 'Section';
    out.push({
      id: item.id || `${label}-${depth}-${out.length}`,
      label,
      href: item.href,
      depth,
    });
    if (Array.isArray(item.subitems) && item.subitems.length > 0) {
      out.push(...flattenEpubNav(item.subitems, Math.min(depth + 1, 3)));
    }
  }
  return out;
}

interface PdfStripCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  active: boolean;
  onVisiblePage?: (pageNum: number) => void;
  onToggleBars: () => void;
}

const PdfStripCanvas: React.FC<PdfStripCanvasProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  active,
  onToggleBars,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active || !canvasRef.current) return;
    let cancelled = false;
    let task: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const page = await pdfDoc.getPage(pageNumber);
      if (cancelled) return;
      const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
      const viewport = page.getViewport({scale});
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      task = page.render({
        canvasContext: ctx,
        canvas,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });
      await task.promise.catch(() => undefined);
    };

    void renderPage();
    return () => {
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // ignore
      }
    };
  }, [active, pdfDoc, pageNumber, scale]);

  return (
    <div
      data-pdf-page={pageNumber}
      className="w-full flex flex-col items-center justify-center py-2"
    >
      {active ? (
        <canvas
          ref={canvasRef}
          onClick={onToggleBars}
          className="rounded-lg shadow-2xl max-w-full"
        />
      ) : (
        <div
          onClick={onToggleBars}
          className="w-full max-w-2xl h-[540px] rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xs font-mono opacity-50"
        >
          Page {pageNumber}
        </div>
      )}
    </div>
  );
};

export const BookReaderModal: React.FC<BookReaderModalProps> = ({
  open,
  book,
  offlineRecord,
  initialPage = 1,
  onClose,
  onSyncProgress,
  onAttachLocalFile,
}) => {
  const [prefs, setPrefs] = useState<ReaderPrefs>(loadReaderPrefs);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [currentPage, setCurrentPage] = useState(Math.max(1, initialPage || 1));
  const [totalPages, setTotalPages] = useState(Math.max(1, book?.pageCount || 1));
  const [tocOpen, setTocOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chapters' | 'bookmarks'>('chapters');
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [tocItems, setTocItems] = useState<FlatTocItem[]>([]);
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [activeChapterLabel, setActiveChapterLabel] = useState('');
  const [bookmarks, setBookmarks] = useState<BookBookmark[]>([]);
  const [barsVisible, setBarsVisible] = useState(true);
  const [autoScrollPlaying, setAutoScrollPlaying] = useState(true);
  const [xpToast, setXpToast] = useState<string | null>(null);
  const [pdfDocState, setPdfDocState] = useState<pdfjsLib.PDFDocumentProxy | null>(null);

  const epubMountRef = useRef<HTMLDivElement | null>(null);
  const epubBookRef = useRef<EpubBook | null>(null);
  const epubRenditionRef = useRef<Rendition | null>(null);
  const lastCfiRef = useRef<string | undefined>(offlineRecord?.lastCfi);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pdfRenderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const xpToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxSyncedPageRef = useRef<number>(Math.max(1, initialPage || 1));
  const onSyncProgressRef = useRef(onSyncProgress);
  onSyncProgressRef.current = onSyncProgress;

  const activeTheme = useMemo(
    () => READER_THEMES.find((t) => t.id === prefs.theme) ?? READER_THEMES[0],
    [prefs.theme]
  );

  const activeLineHeight = useMemo(
    () => LINE_SPACING_OPTIONS.find((l) => l.id === prefs.lineSpacing)?.value ?? 1.68,
    [prefs.lineSpacing]
  );

  const activeMarginSpec = useMemo(
    () => MARGIN_WIDTH_OPTIONS.find((m) => m.id === prefs.marginWidth) ?? MARGIN_WIDTH_OPTIONS[1],
    [prefs.marginWidth]
  );

  const isContinuousMode = prefs.readingMode !== 'paged';

  const isPdfMode = useMemo(() => {
    if (offlineRecord?.format === 'PDF') return true;
    if (book?.format === 'PDF') return true;
    if (!offlineRecord && book?.pdfUrl && !book?.epubUrl) return true;
    return false;
  }, [offlineRecord, book]);

  const hasReadableSource = useMemo(() => {
    if (offlineRecord?.blob) return true;
    if (book?.epubUrl || book?.pdfUrl) return true;
    return false;
  }, [offlineRecord, book]);

  useEffect(() => {
    if (!book?.id) {
      setBookmarks([]);
      return;
    }
    setBookmarks(loadBookBookmarks(book.id));
  }, [book?.id]);

  useEffect(() => {
    lastCfiRef.current = offlineRecord?.lastCfi;
    maxSyncedPageRef.current = Math.max(1, offlineRecord?.lastPage || initialPage || 1);
  }, [book?.id, offlineRecord?.id, offlineRecord?.lastCfi, offlineRecord?.lastPage, initialPage]);

  const updatePrefs = useCallback((patch: Partial<ReaderPrefs>) => {
    setPrefs((prev) => {
      const next = {...prev, ...patch};
      saveReaderPrefs(next);
      return next;
    });
  }, []);

  const scheduleProgressSync = useCallback(
    (page: number, total: number, cfi?: string) => {
      const safeTotal = Math.max(1, total);
      const safePage = Math.max(1, Math.min(safeTotal, page));
      if (cfi) lastCfiRef.current = cfi;

      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = setTimeout(() => {
        if (safePage > maxSyncedPageRef.current) {
          const gainedPages = Math.min(10, safePage - maxSyncedPageRef.current);
          maxSyncedPageRef.current = safePage;
          if (onSyncProgressRef.current) {
            onSyncProgressRef.current(safePage, safeTotal);
            setXpToast(`+${gainedPages * 15} XP`);
            if (xpToastTimerRef.current) clearTimeout(xpToastTimerRef.current);
            xpToastTimerRef.current = setTimeout(() => setXpToast(null), 2200);
          }
        } else {
          onSyncProgressRef.current?.(Math.max(safePage, maxSyncedPageRef.current), safeTotal);
        }

        if (offlineRecord?.id) {
          void updateOfflineBookProgress(offlineRecord.id, {
            lastPage: safePage,
            totalPages: safeTotal,
            ...(cfi ? {lastCfi: cfi} : {}),
          });
        }
      }, 650);
    },
    [offlineRecord?.id]
  );

  useEffect(() => {
    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      if (xpToastTimerRef.current) clearTimeout(xpToastTimerRef.current);
    };
  }, []);

  const applyEpubTheme = useCallback(
    (
      rendition: Rendition,
      themeSpec: ReaderThemeSpec,
      fontFam: ReaderFontFamily,
      sizePx: number,
      lineHeight: number,
      marginPaddingPx: number
    ) => {
      const fontStack = fontFamilyCss(fontFam);
      rendition.themes.register(themeSpec.id, {
        body: {
          background: `${themeSpec.bg} !important`,
          color: `${themeSpec.text} !important`,
          'font-family': `${fontStack} !important`,
          'font-size': `${sizePx}px !important`,
          'line-height': `${lineHeight} !important`,
          margin: '0 auto !important',
          padding: `16px ${marginPaddingPx}px !important`,
        },
        'p, div, span, li, blockquote, h1, h2, h3, h4': {
          color: `${themeSpec.text} !important`,
          'font-family': `${fontStack} !important`,
          'line-height': `${lineHeight} !important`,
        },
        a: {
          color: themeSpec.id === 'sepia' || themeSpec.id === 'daylight' ? '#7c3aed' : '#a78bfa',
        },
      });
      rendition.themes.select(themeSpec.id);
      rendition.themes.fontSize(`${sizePx}px`);
    },
    []
  );

  // Sync theme/font/lineHeight/margins live on open EPUB rendition
  useEffect(() => {
    if (!open || isPdfMode) return;
    const rendition = epubRenditionRef.current;
    if (!rendition) return;
    applyEpubTheme(
      rendition,
      activeTheme,
      prefs.fontFamily,
      prefs.fontSizePx,
      activeLineHeight,
      activeMarginSpec.paddingPx
    );
  }, [
    open,
    isPdfMode,
    activeTheme,
    prefs.fontFamily,
    prefs.fontSizePx,
    activeLineHeight,
    activeMarginSpec.paddingPx,
    applyEpubTheme,
  ]);

  // Load Book (EPUB or PDF) on open / source / paged-vs-continuous flow change
  useEffect(() => {
    if (!open || !book) return;

    let cancelled = false;
    setError('');
    setTocItems([]);
    setPdfDocState(null);

    const startPage = Math.max(1, offlineRecord?.lastPage || initialPage || 1);
    setCurrentPage(startPage);
    setTotalPages(Math.max(1, offlineRecord?.totalPages || book.pageCount || 1));

    const cleanupInstances = () => {
      if (pdfRenderTaskRef.current) {
        try {
          pdfRenderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        pdfRenderTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        try {
          const doc = pdfDocRef.current as unknown as {
            destroy?: () => Promise<void>;
            cleanup?: () => Promise<void>;
          };
          if (typeof doc.destroy === 'function') {
            void doc.destroy();
          } else {
            void pdfDocRef.current.cleanup();
          }
        } catch {
          // ignore
        }
        pdfDocRef.current = null;
      }
      if (epubBookRef.current) {
        try {
          epubBookRef.current.destroy();
        } catch {
          // ignore
        }
        epubBookRef.current = null;
        epubRenditionRef.current = null;
      }
      if (epubMountRef.current) {
        epubMountRef.current.innerHTML = '';
      }
    };

    cleanupInstances();

    if (!hasReadableSource) {
      setLoading(false);
      return () => {
        cancelled = true;
        cleanupInstances();
      };
    }

    const loadSourceBuffer = async (): Promise<ArrayBuffer> => {
      if (offlineRecord?.blob) {
        return offlineRecord.blob.arrayBuffer();
      }
      const remoteUrl = isPdfMode ? book.pdfUrl || book.epubUrl : book.epubUrl || book.pdfUrl;
      if (!remoteUrl) {
        throw new Error('No readable EPUB or PDF file is linked to this edition.');
      }
      const proxied = apiUrl(`/api/books/proxy?url=${encodeURIComponent(remoteUrl)}`);
      const resp = await fetch(proxied, {signal: AbortSignal.timeout(45000)});
      if (!resp.ok) {
        let detail = `Unable to load book (${resp.status}).`;
        try {
          const json = (await resp.json()) as {error?: string};
          if (json?.error) detail = json.error;
        } catch {
          // ignore
        }
        throw new Error(detail);
      }
      return resp.arrayBuffer();
    };

    const boot = async () => {
      setLoading(true);
      try {
        const buffer = await loadSourceBuffer();
        if (cancelled) return;

        if (isPdfMode) {
          const loadingTask = pdfjsLib.getDocument({data: new Uint8Array(buffer)});
          const pdfDoc = await loadingTask.promise;
          if (cancelled) {
            void pdfDoc.cleanup();
            return;
          }
          pdfDocRef.current = pdfDoc;
          setPdfDocState(pdfDoc);
          const numPages = Math.max(1, pdfDoc.numPages || 1);
          setTotalPages(numPages);
          const clampedStart = Math.min(numPages, Math.max(1, startPage));
          setCurrentPage(clampedStart);
          setActiveChapterIdx(clampedStart - 1);
          setActiveChapterLabel(`Page ${clampedStart}`);
          setTocItems(
            Array.from({length: Math.min(numPages, 300)}, (_, idx) => ({
              id: `pdf-page-${idx + 1}`,
              label: `Page ${idx + 1}`,
              pageNumber: idx + 1,
              depth: 0,
            }))
          );
          setLoading(false);
          return;
        }

        const mountEl = epubMountRef.current;
        if (!mountEl) {
          throw new Error('Reader viewport failed to initialize.');
        }

        const epubInstance = ePub(buffer);
        epubBookRef.current = epubInstance;

        const rendition = epubInstance.renderTo(
          mountEl,
          isContinuousMode
            ? {
                width: '100%',
                height: '100%',
                manager: 'continuous',
                flow: 'scrolled',
              }
            : {
                width: '100%',
                height: '100%',
                spread: 'none',
                flow: 'paginated',
              }
        );
        epubRenditionRef.current = rendition;
        applyEpubTheme(
          rendition,
          activeTheme,
          prefs.fontFamily,
          prefs.fontSizePx,
          activeLineHeight,
          activeMarginSpec.paddingPx
        );

        await epubInstance.ready;
        if (cancelled) return;

        const nav = await epubInstance.loaded.navigation;
        const flatNav = nav?.toc ? flattenEpubNav(nav.toc) : [];
        if (!cancelled) {
          setTocItems(flatNav);
        }

        let knownTotal = Math.max(1, book.pageCount || offlineRecord?.totalPages || 1);
        void epubInstance.locations
          .generate(1150)
          .then((locations) => {
            if (cancelled) return;
            const totalLoc = Math.max(1, Array.isArray(locations) ? locations.length : 1);
            knownTotal = totalLoc;
            setTotalPages(totalLoc);
          })
          .catch(() => undefined);

        rendition.on(
          'relocated',
          (location: {start?: {cfi?: string; href?: string; percentage?: number}}) => {
            if (cancelled) return;
            const cfi = location?.start?.cfi;
            const href = (location?.start?.href || '').split('#')[0];
            const pct =
              typeof location?.start?.percentage === 'number' ? location.start.percentage : null;

            if (href && flatNav.length > 0) {
              const matchedIdx = flatNav.findIndex((item) => {
                const cleanItemHref = (item.href || '').split('#')[0];
                return cleanItemHref && (href.endsWith(cleanItemHref) || cleanItemHref.endsWith(href));
              });
              if (matchedIdx >= 0) {
                setActiveChapterIdx(matchedIdx);
                setActiveChapterLabel(flatNav[matchedIdx].label);
              }
            }

            let resolvedPage = currentPage;
            if (cfi && epubInstance.locations.length() > 0) {
              const locIdx = epubInstance.locations.locationFromCfi(cfi);
              if (typeof locIdx === 'number' && Number.isFinite(locIdx) && locIdx >= 0) {
                resolvedPage = Math.max(1, locIdx + 1);
                knownTotal = Math.max(1, epubInstance.locations.length());
                setTotalPages(knownTotal);
              }
            } else if (pct !== null && knownTotal > 1) {
              resolvedPage = Math.max(1, Math.min(knownTotal, Math.round(pct * knownTotal) || 1));
            }
            setCurrentPage(resolvedPage);
            scheduleProgressSync(resolvedPage, knownTotal, cfi);
          }
        );

        const targetCfi = lastCfiRef.current || offlineRecord?.lastCfi;
        if (targetCfi) {
          await rendition.display(targetCfi);
        } else {
          await rendition.display();
        }
        if (!cancelled) setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'Unable to open this book file right now.'
        );
        setLoading(false);
      }
    };

    void boot();

    return () => {
      cancelled = true;
      cleanupInstances();
    };
    // Intentionally exclude appearance preferences other than paged/continuous flow so styling updates instantaneously
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, book?.id, offlineRecord?.id, offlineRecord?.sizeBytes, isPdfMode, hasReadableSource, isContinuousMode]);

  // Render active single PDF page in Paged mode
  useEffect(() => {
    if (!open || !isPdfMode || isContinuousMode || loading || !pdfDocRef.current || !pdfCanvasRef.current) {
      return;
    }
    let cancelled = false;

    const renderPdfPage = async () => {
      const pdfDoc = pdfDocRef.current;
      const canvas = pdfCanvasRef.current;
      if (!pdfDoc || !canvas) return;
      if (pdfRenderTaskRef.current) {
        try {
          pdfRenderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        pdfRenderTaskRef.current = null;
      }
      const safePage = Math.max(1, Math.min(pdfDoc.numPages, currentPage));
      const page = await pdfDoc.getPage(safePage);
      if (cancelled) return;

      const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
      const viewport = page.getViewport({scale: prefs.pdfScale});
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const task = page.render({
        canvasContext: ctx,
        canvas,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });
      pdfRenderTaskRef.current = task;
      try {
        await task.promise;
        if (!cancelled) {
          setActiveChapterIdx(safePage - 1);
          setActiveChapterLabel(`Page ${safePage}`);
          scheduleProgressSync(safePage, pdfDoc.numPages);
        }
      } catch (err) {
        const name = (err as {name?: string})?.name;
        if (name !== 'RenderingCancelledException' && !cancelled) {
          setError('Unable to render this PDF page.');
        }
      }
    };

    void renderPdfPage();

    return () => {
      cancelled = true;
    };
  }, [open, isPdfMode, isContinuousMode, loading, currentPage, prefs.pdfScale, scheduleProgressSync]);

  // Hands-free Auto-Scroll RAF loop (for EPUB continuous or PDF long strip)
  useEffect(() => {
    if (
      !open ||
      loading ||
      error ||
      !hasReadableSource ||
      prefs.readingMode !== 'auto_scroll' ||
      !autoScrollPlaying
    ) {
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const pxDelta = Math.max(14, prefs.autoScrollSpeed * 44) * dtSec;

      if (isPdfMode) {
        const container = pdfScrollContainerRef.current;
        if (container) {
          container.scrollTop += pxDelta;
        }
      } else {
        const mount = epubMountRef.current;
        const scroller =
          (mount?.querySelector('.epub-container') as HTMLElement | null) || mount;
        if (scroller && scroller.scrollHeight > scroller.clientHeight + 2) {
          scroller.scrollTop += pxDelta;
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [
    open,
    loading,
    error,
    hasReadableSource,
    prefs.readingMode,
    prefs.autoScrollSpeed,
    autoScrollPlaying,
    isPdfMode,
  ]);

  const goPrev = useCallback(() => {
    if (isPdfMode) {
      setCurrentPage((p) => {
        const next = Math.max(1, p - 1);
        if (isContinuousMode && pdfScrollContainerRef.current) {
          const el = pdfScrollContainerRef.current.querySelector(`[data-pdf-page="${next}"]`);
          el?.scrollIntoView({behavior: 'smooth', block: 'start'});
        }
        return next;
      });
      return;
    }
    const rendition = epubRenditionRef.current;
    if (rendition) {
      void rendition.prev();
    }
  }, [isPdfMode, isContinuousMode]);

  const goNext = useCallback(() => {
    if (isPdfMode) {
      setCurrentPage((p) => {
        const next = Math.min(totalPages, p + 1);
        if (isContinuousMode && pdfScrollContainerRef.current) {
          const el = pdfScrollContainerRef.current.querySelector(`[data-pdf-page="${next}"]`);
          el?.scrollIntoView({behavior: 'smooth', block: 'start'});
        }
        return next;
      });
      return;
    }
    const rendition = epubRenditionRef.current;
    if (rendition) {
      void rendition.next();
    }
  }, [isPdfMode, isContinuousMode, totalPages]);

  const handleTocSelect = useCallback(
    (item: FlatTocItem, idx: number) => {
      setTocOpen(false);
      setActiveChapterIdx(idx);
      setActiveChapterLabel(item.label);
      if (isPdfMode && item.pageNumber) {
        const next = Math.max(1, Math.min(totalPages, item.pageNumber));
        setCurrentPage(next);
        if (isContinuousMode && pdfScrollContainerRef.current) {
          const el = pdfScrollContainerRef.current.querySelector(`[data-pdf-page="${next}"]`);
          el?.scrollIntoView({behavior: 'smooth', block: 'start'});
        }
        return;
      }
      if (!isPdfMode && item.href && epubRenditionRef.current) {
        void epubRenditionRef.current.display(item.href);
      }
    },
    [isPdfMode, isContinuousMode, totalPages]
  );

  const handleAddBookmark = useCallback(() => {
    if (!book?.id) return;
    const pctNow = totalPages > 0 ? Math.min(100, Math.round((currentPage / totalPages) * 100)) : 0;
    const chapterText =
      activeChapterLabel ||
      tocItems[activeChapterIdx]?.label ||
      (isPdfMode ? `Page ${currentPage}` : `Chapter ${activeChapterIdx + 1}`);
    const entry: BookBookmark = {
      id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `${chapterText} · ${pctNow}%`,
      chapterTitle: chapterText,
      page: currentPage,
      pct: pctNow,
      cfi: lastCfiRef.current,
      createdAt: Date.now(),
    };
    setBookmarks((prev) => {
      const next = [entry, ...prev];
      saveBookBookmarks(book.id, next);
      return next;
    });
    setDrawerTab('bookmarks');
    setTocOpen(true);
  }, [book?.id, totalPages, currentPage, activeChapterLabel, tocItems, activeChapterIdx, isPdfMode]);

  const handleJumpBookmark = useCallback(
    (bm: BookBookmark) => {
      setTocOpen(false);
      if (isPdfMode) {
        setCurrentPage(Math.max(1, Math.min(totalPages, bm.page)));
        if (isContinuousMode && pdfScrollContainerRef.current) {
          const el = pdfScrollContainerRef.current.querySelector(`[data-pdf-page="${bm.page}"]`);
          el?.scrollIntoView({behavior: 'smooth', block: 'start'});
        }
        return;
      }
      if (bm.cfi && epubRenditionRef.current) {
        void epubRenditionRef.current.display(bm.cfi);
      }
    },
    [isPdfMode, isContinuousMode, totalPages]
  );

  const handleRemoveBookmark = useCallback(
    (bmId: string) => {
      if (!book?.id) return;
      setBookmarks((prev) => {
        const next = prev.filter((b) => b.id !== bmId);
        saveBookBookmarks(book.id, next);
        return next;
      });
    },
    [book?.id]
  );

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (tocOpen) setTocOpen(false);
        else if (appearanceOpen) setAppearanceOpen(false);
        else onClose();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === ' ' && prefs.readingMode === 'auto_scroll') {
        e.preventDefault();
        setAutoScrollPlaying((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, tocOpen, appearanceOpen, onClose, goPrev, goNext, prefs.readingMode]);

  if (!open || !book || typeof document === 'undefined') return null;

  const pct = totalPages > 0 ? Math.min(100, Math.round((currentPage / totalPages) * 100)) : 0;
  const chapterStatusPrefix =
    tocItems.length > 0 && !isPdfMode
      ? `Ch. ${activeChapterIdx + 1}`
      : `Page ${currentPage} / ${totalPages}`;
  const brightnessDimOpacity = Math.max(0, Math.min(0.68, ((100 - prefs.brightnessPct) / 100) * 0.72));

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Reading ${book.title}`}
      className="fixed inset-0 z-[120] flex flex-col select-none"
      style={{backgroundColor: activeTheme.bg, color: activeTheme.text}}
    >
      {/* Top Reader Chrome */}
      {barsVisible && (
        <header
          className="shrink-0 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2 border-b backdrop-blur-xl z-20"
          style={{
            backgroundColor: activeTheme.surface,
            borderColor: activeTheme.border,
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close book reader"
              className="w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 hover:opacity-80"
              style={{borderColor: activeTheme.border}}
            >
              <X className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-xs sm:text-sm font-bold truncate">
                {book.title}
              </h2>
              <p className="text-[10.5px] truncate" style={{color: activeTheme.muted}}>
                {activeChapterLabel
                  ? `${activeChapterLabel} · ${pct}%`
                  : book.authors.length > 0
                  ? book.authors.join(', ')
                  : book.format}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {prefs.readingMode === 'auto_scroll' && hasReadableSource && (
              <button
                type="button"
                onClick={() => setAutoScrollPlaying((v) => !v)}
                aria-label={autoScrollPlaying ? 'Pause auto-scroll' : 'Resume auto-scroll'}
                className="h-9 px-2.5 rounded-xl rx-pill-cta text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                {autoScrollPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{prefs.autoScrollSpeed}x</span>
              </button>
            )}

            {hasReadableSource && (
              <button
                type="button"
                onClick={handleAddBookmark}
                aria-label="Bookmark current page"
                title="Save bookmark"
                className="w-9 h-9 rounded-xl border flex items-center justify-center hover:opacity-80"
                style={{borderColor: activeTheme.border}}
              >
                <BookmarkPlus className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setAppearanceOpen(false);
                setTocOpen((v) => !v);
              }}
              aria-label="Chapters and bookmarks"
              className="h-9 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5"
              style={{borderColor: activeTheme.border}}
            >
              <List className="w-4 h-4" />
              <span className="hidden sm:inline">Chapters</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTocOpen(false);
                setAppearanceOpen((v) => !v);
              }}
              aria-label="Reader mode and typography settings"
              className="h-9 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5"
              style={{borderColor: activeTheme.border}}
            >
              <Type className="w-4 h-4" />
              <span className="hidden sm:inline">Reader &amp; Aa</span>
            </button>

            {onAttachLocalFile && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".epub,.pdf,application/epub+zip,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) onAttachLocalFile(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach or switch local .epub / .pdf file"
                  aria-label="Attach local file"
                  className="h-9 px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{borderColor: activeTheme.border}}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Local File</span>
                </button>
              </>
            )}
          </div>
        </header>
      )}

      {/* Main Reader Viewport */}
      <main
        className="relative flex-1 min-h-0 overflow-hidden flex items-center justify-center"
        onTouchStart={(e) => {
          if (prefs.readingMode !== 'paged') return;
          touchStartXRef.current = e.changedTouches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (prefs.readingMode !== 'paged' || touchStartXRef.current === null) return;
          const delta =
            (e.changedTouches[0]?.clientX ?? touchStartXRef.current) - touchStartXRef.current;
          touchStartXRef.current = null;
          if (delta > 45) goPrev();
          else if (delta < -45) goNext();
        }}
      >
        {!hasReadableSource ? (
          <div className="max-w-md mx-auto p-6 text-center space-y-4">
            <div
              className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center border"
              style={{backgroundColor: activeTheme.surface, borderColor: activeTheme.border}}
            >
              <BookOpen className="w-7 h-7 text-[var(--rx-accent)]" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-base font-bold">Attach Your Edition (.epub / .pdf)</h3>
              <p className="text-xs leading-relaxed" style={{color: activeTheme.muted}}>
                Load your personal DRM-free <span className="font-mono">.epub</span> or{' '}
                <span className="font-mono">.pdf</span> file (from Telegram or device storage) to read
                with Long Strip, Auto-Scroll, bookmarks, and XP tracking.
              </p>
            </div>
            {onAttachLocalFile && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Attach .epub / .pdf</span>
              </button>
            )}
          </div>
        ) : error ? (
          <div className="max-w-md mx-auto p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-400">{error}</p>
            {onAttachLocalFile && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rx-pill-cta min-h-[40px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Attach Local .epub / .pdf</span>
              </button>
            )}
          </div>
        ) : isPdfMode ? (
          isContinuousMode && pdfDocState ? (
            <div
              ref={pdfScrollContainerRef}
              onScroll={(e) => {
                const container = e.currentTarget;
                const mid = container.scrollTop + container.clientHeight * 0.4;
                const nodes = container.querySelectorAll('[data-pdf-page]');
                for (let i = 0; i < nodes.length; i += 1) {
                  const el = nodes[i] as HTMLElement;
                  if (el.offsetTop + el.offsetHeight >= mid) {
                    const pNum = Number(el.dataset.pdfPage || 1);
                    if (pNum !== currentPage) {
                      setCurrentPage(pNum);
                      setActiveChapterIdx(pNum - 1);
                      setActiveChapterLabel(`Page ${pNum}`);
                      scheduleProgressSync(pNum, pdfDocState.numPages);
                    }
                    break;
                  }
                }
              }}
              className="w-full h-full overflow-y-auto px-3 sm:px-6 py-3 space-y-3"
            >
              {Array.from({length: pdfDocState.numPages}, (_, idx) => {
                const pageNum = idx + 1;
                const inRenderWindow = Math.abs(pageNum - currentPage) <= 3;
                return (
                  <PdfStripCanvas
                    key={pageNum}
                    pdfDoc={pdfDocState}
                    pageNumber={pageNum}
                    scale={prefs.pdfScale}
                    active={inRenderWindow}
                    onToggleBars={() => setBarsVisible((v) => !v)}
                  />
                );
              })}
            </div>
          ) : (
            <div className="w-full h-full overflow-auto flex items-start justify-center p-4">
              <canvas
                ref={pdfCanvasRef}
                onClick={() => setBarsVisible((v) => !v)}
                className="rounded-lg shadow-2xl max-w-full"
              />
            </div>
          )
        ) : (
          <div
            ref={epubMountRef}
            onClick={() => setBarsVisible((v) => !v)}
            className={`w-full h-full ${activeMarginSpec.containerClass} mx-auto px-1 sm:px-4 py-2 overflow-y-auto`}
          />
        )}

        {/* Night Brightness Dimmer Layer */}
        {brightnessDimOpacity > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 bg-black transition-opacity duration-150"
            style={{opacity: brightnessDimOpacity}}
          />
        )}

        {/* XP Progress Toast */}
        {xpToast && (
          <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full bg-emerald-500/90 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-lg">
            <Sparkles className="w-3 h-3" />
            <span>{xpToast}</span>
          </div>
        )}

        {loading && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 z-10"
            style={{backgroundColor: activeTheme.bg}}
          >
            <Loader2 className="w-7 h-7 animate-spin text-[var(--rx-accent)]" />
            <span className="text-xs font-medium" style={{color: activeTheme.muted}}>
              Opening {isPdfMode ? 'PDF' : 'EPUB'} ({prefs.readingMode === 'paged' ? 'Paged' : 'Long Strip'})...
            </span>
          </div>
        )}

        {/* Left / Right Tap Page Zones in Paged Mode */}
        {hasReadableSource && !loading && !error && prefs.readingMode === 'paged' && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous page"
              className="absolute inset-y-12 left-0 w-12 sm:w-20 flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity focus:outline-none z-20"
            >
              <span
                className="w-9 h-9 rounded-full border flex items-center justify-center backdrop-blur-md"
                style={{backgroundColor: activeTheme.surface, borderColor: activeTheme.border}}
              >
                <ChevronLeft className="w-4 h-4" />
              </span>
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next page"
              className="absolute inset-y-12 right-0 w-12 sm:w-20 flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity focus:outline-none z-20"
            >
              <span
                className="w-9 h-9 rounded-full border flex items-center justify-center backdrop-blur-md"
                style={{backgroundColor: activeTheme.surface, borderColor: activeTheme.border}}
              >
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          </>
        )}

        {/* Manga-Style Mode, Typography & Display Controls Popover */}
        {appearanceOpen && (
          <div
            className="absolute top-2 right-3 w-[min(22rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-2xl border p-4 shadow-2xl space-y-3.5 z-30"
            style={{backgroundColor: activeTheme.surface, borderColor: activeTheme.border}}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[var(--rx-accent)]" />
                Reader Mode &amp; Display
              </span>
              <button
                type="button"
                onClick={() => setAppearanceOpen(false)}
                aria-label="Close reader settings"
                className="p-1 rounded-lg hover:opacity-75"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Reading Mode Switcher */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold" style={{color: activeTheme.muted}}>
                Reading Mode
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {id: 'longstrip', label: 'Long Strip'},
                    {id: 'paged', label: 'Paged'},
                    {id: 'auto_scroll', label: 'Auto-Scroll'},
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      updatePrefs({readingMode: mode.id});
                      if (mode.id === 'auto_scroll') setAutoScrollPlaying(true);
                    }}
                    className={`h-8 px-1.5 rounded-xl border text-[11px] font-semibold truncate ${
                      prefs.readingMode === mode.id
                        ? 'rx-pill-cta border-transparent text-white'
                        : ''
                    }`}
                    style={
                      prefs.readingMode === mode.id ? undefined : {borderColor: activeTheme.border}
                    }
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {prefs.readingMode === 'auto_scroll' && (
                <div
                  className="mt-2 p-2.5 rounded-xl border space-y-2"
                  style={{borderColor: activeTheme.border}}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold">
                      Scroll Speed · {prefs.autoScrollSpeed}x
                    </span>
                    <button
                      type="button"
                      onClick={() => setAutoScrollPlaying((v) => !v)}
                      className="px-2.5 py-1 rounded-lg rx-pill-cta text-white text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      {autoScrollPlaying ? (
                        <>
                          <Pause className="w-3 h-3" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>Play</span>
                        </>
                      )}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={0.5}
                    value={prefs.autoScrollSpeed}
                    aria-label="Auto-scroll speed"
                    onChange={(e) => updatePrefs({autoScrollSpeed: Number(e.target.value)})}
                    className="w-full accent-[var(--rx-accent)] cursor-pointer"
                  />
                </div>
              )}
            </div>

            {/* Font Size / PDF Zoom */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold" style={{color: activeTheme.muted}}>
                {isPdfMode ? 'Zoom Scale' : 'Font Size'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    isPdfMode
                      ? updatePrefs({
                          pdfScale: Math.max(0.75, Math.round((prefs.pdfScale - 0.15) * 100) / 100),
                        })
                      : updatePrefs({fontSizePx: Math.max(13, prefs.fontSizePx - 1)})
                  }
                  className="flex-1 h-8 rounded-xl border text-xs font-bold"
                  style={{borderColor: activeTheme.border}}
                >
                  A-
                </button>
                <span className="text-xs font-mono font-semibold w-14 text-center">
                  {isPdfMode ? `${Math.round(prefs.pdfScale * 100)}%` : `${prefs.fontSizePx}px`}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    isPdfMode
                      ? updatePrefs({
                          pdfScale: Math.min(2.4, Math.round((prefs.pdfScale + 0.15) * 100) / 100),
                        })
                      : updatePrefs({fontSizePx: Math.min(28, prefs.fontSizePx + 1)})
                  }
                  className="flex-1 h-8 rounded-xl border text-xs font-bold"
                  style={{borderColor: activeTheme.border}}
                >
                  A+
                </button>
              </div>
            </div>

            {!isPdfMode && (
              <>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold" style={{color: activeTheme.muted}}>
                    Font Family
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        {id: 'serif', label: 'Serif'},
                        {id: 'sans', label: 'Sans'},
                        {id: 'mono', label: 'Mono'},
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => updatePrefs({fontFamily: f.id})}
                        className={`h-8 rounded-xl border text-xs font-semibold ${
                          prefs.fontFamily === f.id
                            ? 'rx-pill-cta border-transparent text-white'
                            : ''
                        }`}
                        style={
                          prefs.fontFamily === f.id ? undefined : {borderColor: activeTheme.border}
                        }
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold" style={{color: activeTheme.muted}}>
                    Line Spacing
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {LINE_SPACING_OPTIONS.map((ls) => (
                      <button
                        key={ls.id}
                        type="button"
                        onClick={() => updatePrefs({lineSpacing: ls.id})}
                        className={`h-8 rounded-xl border text-[11px] font-semibold ${
                          prefs.lineSpacing === ls.id
                            ? 'rx-pill-cta border-transparent text-white'
                            : ''
                        }`}
                        style={
                          prefs.lineSpacing === ls.id
                            ? undefined
                            : {borderColor: activeTheme.border}
                        }
                      >
                        {ls.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold" style={{color: activeTheme.muted}}>
                    Page Margin Width
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {MARGIN_WIDTH_OPTIONS.map((mw) => (
                      <button
                        key={mw.id}
                        type="button"
                        onClick={() => updatePrefs({marginWidth: mw.id})}
                        className={`h-8 rounded-xl border text-[11px] font-semibold ${
                          prefs.marginWidth === mw.id
                            ? 'rx-pill-cta border-transparent text-white'
                            : ''
                        }`}
                        style={
                          prefs.marginWidth === mw.id
                            ? undefined
                            : {borderColor: activeTheme.border}
                        }
                      >
                        {mw.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Screen Brightness Dimmer Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1" style={{color: activeTheme.muted}}>
                  <SunMedium className="w-3.5 h-3.5" />
                  Brightness
                </span>
                <span className="font-mono">{prefs.brightnessPct}%</span>
              </div>
              <input
                type="range"
                min={35}
                max={100}
                step={5}
                value={prefs.brightnessPct}
                aria-label="Reader screen brightness"
                onChange={(e) => updatePrefs({brightnessPct: Number(e.target.value)})}
                className="w-full accent-[var(--rx-accent)] cursor-pointer"
              />
            </div>

            {/* 4 Reader Themes */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold" style={{color: activeTheme.muted}}>
                Reading Theme
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {READER_THEMES.map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => updatePrefs({theme: theme.id})}
                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-semibold flex items-center gap-2 text-left ${
                      prefs.theme === theme.id ? 'ring-2 ring-[var(--rx-accent)]' : ''
                    }`}
                    style={{borderColor: activeTheme.border}}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                      style={{backgroundColor: theme.swatch}}
                    />
                    <span className="truncate">{theme.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Chapter & Bookmark Drawer */}
        {tocOpen && (
          <aside
            className="absolute inset-y-0 left-0 w-76 max-w-[88vw] border-r shadow-2xl flex flex-col z-30"
            style={{backgroundColor: activeTheme.surface, borderColor: activeTheme.border}}
          >
            <div
              className="px-3.5 py-3 border-b flex items-center justify-between gap-2"
              style={{borderColor: activeTheme.border}}
            >
              <div className="inline-flex items-center gap-1 p-0.5 rounded-xl border" style={{borderColor: activeTheme.border}}>
                <button
                  type="button"
                  onClick={() => setDrawerTab('chapters')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    drawerTab === 'chapters' ? 'rx-pill-cta text-white' : ''
                  }`}
                >
                  Chapters ({tocItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('bookmarks')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    drawerTab === 'bookmarks' ? 'rx-pill-cta text-white' : ''
                  }`}
                >
                  Bookmarks ({bookmarks.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setTocOpen(false)}
                aria-label="Close chapters drawer"
                className="p-1 rounded-lg hover:opacity-75"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawerTab === 'bookmarks' ? (
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
                <button
                  type="button"
                  onClick={handleAddBookmark}
                  className="w-full min-h-[36px] px-3 rounded-xl rx-pill-cta text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Bookmark Here ({chapterStatusPrefix} · {pct}%)</span>
                </button>
                {bookmarks.length === 0 ? (
                  <p className="text-xs text-center py-8 px-3" style={{color: activeTheme.muted}}>
                    No bookmarks yet. Tap the bookmark button while reading to save your exact spot.
                  </p>
                ) : (
                  bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2"
                      style={{borderColor: activeTheme.border}}
                    >
                      <button
                        type="button"
                        onClick={() => handleJumpBookmark(bm)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-xs font-semibold truncate">{bm.chapterTitle}</div>
                        <div className="text-[10.5px] font-mono" style={{color: activeTheme.muted}}>
                          Page {bm.page} • {bm.pct}%
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveBookmark(bm.id)}
                        aria-label={`Delete bookmark ${bm.label}`}
                        className="p-1.5 rounded-lg hover:text-rose-400 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {tocItems.length === 0 ? (
                  <p className="text-xs text-center py-8 px-3" style={{color: activeTheme.muted}}>
                    No chapter index embedded in this edition. Use bookmarks or page controls to navigate.
                  </p>
                ) : (
                  tocItems.map((item, idx) => {
                    const isActive = idx === activeChapterIdx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleTocSelect(item, idx)}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors truncate flex items-center gap-2 ${
                          isActive
                            ? 'rx-pill-cta text-white font-semibold'
                            : 'hover:bg-white/10'
                        }`}
                        style={{paddingLeft: `${12 + item.depth * 12}px`}}
                      >
                        {isActive && <Bookmark className="w-3 h-3 shrink-0" />}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </aside>
        )}
      </main>

      {/* Bottom Progress & Mode Controls Bar */}
      {barsVisible && hasReadableSource && (
        <footer
          className="shrink-0 px-3 sm:px-4 py-2.5 border-t flex items-center justify-between gap-2.5 z-20"
          style={{
            backgroundColor: activeTheme.surface,
            borderColor: activeTheme.border,
          }}
        >
          <button
            type="button"
            onClick={goPrev}
            className="h-8 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 shrink-0"
            style={{borderColor: activeTheme.border}}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>

          <div className="flex-1 max-w-sm space-y-1 text-center min-w-0">
            <div className="text-[11px] font-mono font-semibold tabular-nums truncate">
              {chapterStatusPrefix} • {pct}%
            </div>
            <div className="h-1.5 w-full rounded-full bg-black/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--rx-accent)] transition-all duration-200"
                style={{width: `${pct}%`}}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={goNext}
            className="h-8 px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 shrink-0"
            style={{borderColor: activeTheme.border}}
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </footer>
      )}
    </div>,
    document.body
  );
};
