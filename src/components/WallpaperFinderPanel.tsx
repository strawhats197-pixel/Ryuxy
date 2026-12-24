import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Palette,
  RefreshCw,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {MorphProgressButton} from './MicroInteractions';
import {isMangaMedia} from '../services/anilist';
import {
  extractDominantHexFromImage,
  fetchAiWallpapers,
  getThemeMeta,
} from '../services/appMeta';
import {isSafeExternalUrl} from '../services/urlSafety';
import {
  WallpaperArtworkOption,
  WallpaperFormat,
  WallpaperSuggestion,
} from '../types/anime';

type FormatFilter = 'all' | WallpaperFormat;

interface ToastState {
  id: number;
  text: string;
  tone: 'success' | 'info';
  fallbackUrl?: string;
}

const FORMAT_CHIPS: {value: FormatFilter; label: string}[] = [
  {value: 'all', label: 'All'},
  {value: 'phone', label: '9:16'},
  {value: 'desktop', label: '16:9'},
  {value: 'pfp', label: '1:1'},
];

function getCompactAspect(format: WallpaperFormat): string {
  if (format === 'pfp') return '1:1';
  if (format === 'phone') return '9:16';
  return '16:9';
}

function sanitizeFilename(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'ryuxy-artwork'
  );
}

interface WallpaperFinderPanelProps {
  embeddedInModal?: boolean;
}

export const WallpaperFinderPanel: React.FC<WallpaperFinderPanelProps> = () => {
  const {
    watchlistArray,
    preferences,
    activeAvatarUrl,
    hasServerAiKey,
    setCustomAvatar,
    updatePreferences,
  } = useVault();

  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [selectedAnimeTitle, setSelectedAnimeTitle] = useState<string>('');
  const [suggestions, setSuggestions] = useState<WallpaperSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('Generating...');
  const [error, setError] = useState('');
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  // Full-screen lightbox state
  const [modalItem, setModalItem] = useState<WallpaperSuggestion | null>(null);
  const [modalArtworkIdx, setModalArtworkIdx] = useState(0);

  // Action states
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [settingAvatarUrl, setSettingAvatarUrl] = useState<string | null>(null);
  const [matchingThemeUrl, setMatchingThemeUrl] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const mountedRef = useRef(true);
  const reqIdRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      reqIdRef.current += 1;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

  const canRunAi = Boolean(preferences.aiApiKey.trim() || hasServerAiKey);
  const activeTheme = getThemeMeta(preferences.theme);

  const showToast = useCallback(
    (text: string, tone: 'success' | 'info' = 'info', fallbackUrl?: string) => {
      if (!mountedRef.current) return;
      const id = Date.now();
      const safeFallback =
        fallbackUrl && isSafeExternalUrl(fallbackUrl, false) ? fallbackUrl : undefined;
      setToast({id, text, tone, fallbackUrl: safeFallback});
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setToast((prev) => (prev?.id === id ? null : prev));
        }
        toastTimerRef.current = null;
      }, 4500);
    },
    []
  );

  const animeChips = useMemo(() => {
    const animeOnly = watchlistArray.filter(
      (entry) => !isMangaMedia({type: entry.mediaType, format: entry.format})
    );
    const prioritized = [
      ...animeOnly.filter((e) => e.status === 'watching'),
      ...animeOnly.filter((e) => e.mustWatch || (e.rating ?? 0) >= 8),
      ...animeOnly,
    ];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of prioritized) {
      if (!seen.has(item.title)) {
        seen.add(item.title);
        list.push(item.title);
      }
      if (list.length >= 8) break;
    }
    return list;
  }, [watchlistArray]);

  const loadSuggestions = useCallback(
    async (opts?: {focusTitle?: string; format?: FormatFilter}) => {
      const reqId = ++reqIdRef.current;
      setLoading(true);
      setLoadingStatus('Generating...');
      setError('');
      try {
        const list = await fetchAiWallpapers({
          themeId: preferences.theme,
          watchlist: watchlistArray,
          focusTitle: opts?.focusTitle ?? selectedAnimeTitle,
          formatFilter: opts?.format ?? formatFilter,
          apiKey: preferences.aiApiKey,
          aiProvider: preferences.aiProvider,
          aiModel: preferences.aiModel,
          aiBaseUrl: preferences.aiBaseUrl,
          onStatusChange: (msg) => {
            if (mountedRef.current && reqIdRef.current === reqId) {
              setLoadingStatus(msg);
            }
          },
        });
        if (!mountedRef.current || reqIdRef.current !== reqId) return;
        setSuggestions(list);
      } catch (err) {
        if (!mountedRef.current || reqIdRef.current !== reqId) return;
        setError(err instanceof Error ? err.message : 'Unable to generate wallpaper ideas.');
      } finally {
        if (mountedRef.current && reqIdRef.current === reqId) {
          setHasLoadedOnce(true);
          setLoading(false);
        }
      }
    },
    [
      preferences.theme,
      preferences.aiApiKey,
      preferences.aiProvider,
      preferences.aiModel,
      preferences.aiBaseUrl,
      watchlistArray,
      selectedAnimeTitle,
      formatFilter,
    ]
  );

  useEffect(() => {
    if (canRunAi && !hasLoadedOnce && !loading) {
      void loadSuggestions();
    }
  }, [canRunAi, hasLoadedOnce, loading, loadSuggestions]);

  const visibleSuggestions = useMemo(() => {
    return suggestions.filter((item) => {
      if (formatFilter !== 'all' && item.format !== formatFilter) return false;
      if (
        selectedAnimeTitle &&
        !item.animeTitle.toLowerCase().includes(selectedAnimeTitle.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [suggestions, formatFilter, selectedAnimeTitle]);

  const openUrlInNewTab = (url: string) => {
    if (!isSafeExternalUrl(url, false)) return;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadArtwork = async (
    id: string,
    title: string,
    imageUrl?: string,
    fallbackSourceUrl?: string
  ) => {
    const targetUrl = imageUrl || fallbackSourceUrl;
    if (!targetUrl) return;
    if (!imageUrl) {
      openUrlInNewTab(targetUrl);
      showToast('Opened source gallery to save full resolution.', 'info', targetUrl);
      return;
    }
    setDownloadingId(id);
    try {
      const response = await fetch(imageUrl, {mode: 'cors'});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) throw new Error('Non-image response');
      const ext = blob.type.includes('png')
        ? 'png'
        : blob.type.includes('webp')
        ? 'webp'
        : 'jpg';
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${sanitizeFilename(title)}.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
      showToast(`Downloaded "${title}".`, 'success');
    } catch {
      const fallback = imageUrl || fallbackSourceUrl || '';
      if (fallback) openUrlInNewTab(fallback);
      showToast('Opened image in a new tab.', 'info', fallback);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSetAvatar = async (imageUrl: string, label: string) => {
    if (!imageUrl) return;
    setSettingAvatarUrl(imageUrl);
    try {
      await setCustomAvatar(imageUrl);
      showToast(`Updated avatar to "${label}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Saved avatar locally.', 'info');
    } finally {
      setSettingAvatarUrl(null);
    }
  };

  const handleMatchThemeToWallpaper = async (imageUrl: string, title: string) => {
    if (!imageUrl) return;
    setMatchingThemeUrl(imageUrl);
    try {
      const hex = await extractDominantHexFromImage(imageUrl);
      if (!hex) {
        showToast('Source blocks color extraction — try another artwork.', 'info');
        return;
      }
      updatePreferences({
        theme: 'custom',
        customHex: {
          bgPrimary: preferences.bgMode === 'amoled' ? '#000000' : hex.bgPrimary,
          accentColor: hex.accentColor,
          accentGlow: hex.accentGlow,
        },
      });
      showToast(`Synced accent theme (${hex.accentColor}) to "${title}".`, 'success');
    } finally {
      setMatchingThemeUrl(null);
    }
  };

  const handleCopyQuery = async (id: string, queryText: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(queryText);
      }
      if (!mountedRef.current) return;
      setCopiedId(id);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setCopiedId(null);
        copiedTimerRef.current = null;
      }, 1600);
    } catch {
      showToast('Could not copy query.', 'info');
    }
  };

  const handleSelectFormatChip = (nextFormat: FormatFilter) => {
    setFormatFilter(nextFormat);
    const matchesExisting = suggestions.some(
      (s) => nextFormat === 'all' || s.format === nextFormat
    );
    if (!matchesExisting && canRunAi) {
      void loadSuggestions({format: nextFormat});
    }
  };

  const handleSelectAnimeChip = (title: string) => {
    const nextTitle = selectedAnimeTitle === title ? '' : title;
    setSelectedAnimeTitle(nextTitle);
    const hasMatches = suggestions.some(
      (s) => !nextTitle || s.animeTitle.toLowerCase().includes(nextTitle.toLowerCase())
    );
    if (!hasMatches && canRunAi) {
      void loadSuggestions({focusTitle: nextTitle});
    }
  };

  const modalArtworkList: WallpaperArtworkOption[] = useMemo(() => {
    if (!modalItem) return [];
    if (modalItem.artworkOptions && modalItem.artworkOptions.length > 0) {
      return modalItem.artworkOptions;
    }
    if (modalItem.previewImageUrl) {
      return [
        {
          label: 'Preview',
          imageUrl: modalItem.previewImageUrl,
          sourceUrl: modalItem.anilistUrl || modalItem.wallhavenUrl,
        },
      ];
    }
    return [];
  }, [modalItem]);

  const activeModalArtwork = modalArtworkList[modalArtworkIdx] ?? modalArtworkList[0];

  return (
    <section className="space-y-3.5">
      {/* Sleek Single-Line Theme + Generate Bar */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="inline-flex items-center gap-1.5 text-xs text-zinc-400 min-w-0 truncate">
          <Palette className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span className="truncate">Theme: {activeTheme.name}</span>
        </div>
        <button
          type="button"
          onClick={() => void loadSuggestions()}
          disabled={loading}
          className="min-h-[34px] px-3.5 rounded-full bg-white text-[#08080A] hover:bg-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap disabled:opacity-55 transition-colors"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>{loading ? loadingStatus : 'Generate'}</span>
        </button>
      </div>

      {/* Single-Line Compact Format Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {FORMAT_CHIPS.map((chip) => {
          const active = formatFilter === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              onClick={() => handleSelectFormatChip(chip.value)}
              className={`min-h-[32px] px-3.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-[#08080A] font-semibold'
                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.1]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Borderless Anime Selector Pills */}
      {animeChips.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => handleSelectAnimeChip('')}
            className={`min-h-[30px] px-3 rounded-full text-xs font-medium shrink-0 transition-colors ${
              selectedAnimeTitle === ''
                ? 'bg-white/[0.16] text-white'
                : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All Series
          </button>
          {animeChips.map((title) => {
            const active = selectedAnimeTitle === title;
            return (
              <button
                key={title}
                type="button"
                onClick={() => handleSelectAnimeChip(title)}
                className={`min-h-[30px] px-3 rounded-full text-xs font-medium shrink-0 max-w-[180px] truncate transition-colors ${
                  active
                    ? 'bg-white/[0.16] text-white'
                    : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {title}
              </button>
            );
          })}
        </div>
      )}

      {!canRunAi && (
        <div className="rounded-xl bg-[#0D0E12] px-3.5 py-3 text-xs text-zinc-400 leading-relaxed">
          Add your Gemini API key in <span className="text-white font-semibold">Profile → AI &amp; Key</span> to generate personalized Wallpaper &amp; PFP concepts.
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 px-3.5 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Results Grid — 2-col shimmer skeletons while generating, borderless artwork-first cards when loaded */}
      {loading && suggestions.length === 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
          {Array.from({length: 6}).map((_, idx) => (
            <div key={idx} className="space-y-2 animate-pulse">
              <div className="aspect-[3/4] w-full rounded-2xl bg-[#0E0E13]" />
              <div className="h-3 w-3/4 rounded bg-[#0E0E13]" />
              <div className="h-2.5 w-1/2 rounded bg-[#0E0E13]" />
            </div>
          ))}
        </div>
      ) : visibleSuggestions.length === 0 && !loading ? (
        <div className="py-12 px-4 text-center space-y-3">
          <Sparkles className="w-7 h-7 text-zinc-400 mx-auto" />
          <div className="space-y-1">
            <h4 className="font-display text-sm font-semibold text-white">
              No ideas shown for this filter yet
            </h4>
            <p className="text-xs text-zinc-400">
              Generate tailored PFP &amp; wallpaper concepts styled for {activeTheme.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSuggestions()}
            className="min-h-[38px] px-5 rounded-full bg-white text-[#08080A] text-xs font-semibold"
          >
            Generate Ideas
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
          {visibleSuggestions.map((item) => {
            const previewUrl = item.previewImageUrl;
            const isAvatarActive = Boolean(previewUrl && activeAvatarUrl === previewUrl);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setModalItem(item);
                  setModalArtworkIdx(0);
                }}
                className="relative block w-full aspect-[3/4] rounded-2xl overflow-hidden bg-[#0D0E12] text-left group active:scale-[0.98] transition-transform"
              >
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={item.conceptTitle}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${
                      item.format === 'pfp' || item.format === 'phone'
                        ? 'object-top'
                        : 'object-center'
                    }`}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#14141B] to-[#0D0E12]">
                    <Sparkles className="w-6 h-6 text-zinc-400 mb-1.5" />
                    <span className="text-xs font-semibold text-white line-clamp-2">
                      {item.conceptTitle}
                    </span>
                  </div>
                )}

                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

                <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2.5 space-y-0.5">
                  <div className="font-display text-xs font-semibold text-white line-clamp-1">
                    {item.conceptTitle}
                  </div>
                  <div className="text-[10.5px] text-zinc-300/80 truncate">
                    {getCompactAspect(item.format)} · {item.animeTitle}
                    {isAvatarActive ? ' · Active PFP' : ''}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Full-Screen Edge-to-Edge Lightbox */}
      {modalItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid="wallpaper-lightbox"
            data-ryu-hide="true"
            className="fixed inset-0 z-[120] bg-[#050507] flex flex-col overflow-hidden text-white"
            role="dialog"
            aria-modal="true"
            aria-label={modalItem.conceptTitle}
          >
            <header className="shrink-0 flex items-center justify-between gap-2 px-2.5 sm:px-6 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2 bg-[#050507]/85 backdrop-blur-md">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setModalItem(null)}
                  aria-label="Close preview"
                  className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 text-white"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h3 className="font-display text-[14px] font-semibold text-white truncate">
                    {modalItem.conceptTitle}
                  </h3>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {modalItem.animeTitle} · {getCompactAspect(modalItem.format)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyQuery(modalItem.id, modalItem.pinterestQuery)}
                className="min-h-[32px] px-3 rounded-full bg-white/[0.08] text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 shrink-0"
              >
                {copiedId === modalItem.id ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === modalItem.id ? 'Copied' : 'Query'}</span>
              </button>
            </header>

            {modalArtworkList.length > 1 && (
              <div className="shrink-0 px-4 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                {modalArtworkList.map((opt, idx) => (
                  <button
                    key={`${opt.label}-${idx}`}
                    type="button"
                    onClick={() => setModalArtworkIdx(idx)}
                    className={`min-h-[30px] px-3 rounded-full text-xs font-medium shrink-0 transition-colors ${
                      modalArtworkIdx === idx
                        ? 'bg-white text-[#08080A] font-semibold'
                        : 'bg-white/[0.07] text-zinc-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 min-h-0 flex items-center justify-center p-2">
              {activeModalArtwork?.imageUrl ? (
                <img
                  src={activeModalArtwork.imageUrl}
                  alt={modalItem.conceptTitle}
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full w-auto h-auto object-contain rounded-xl"
                />
              ) : (
                <div className="py-16 px-6 text-center space-y-2 max-w-md">
                  <Sparkles className="w-8 h-8 text-zinc-400 mx-auto" />
                  <p className="text-sm text-white font-semibold">{modalItem.characterOrScene}</p>
                  <p className="text-xs text-zinc-400">
                    Open Pinterest or Wallhaven below using this curated concept query.
                  </p>
                </div>
              )}
            </div>

            <footer className="shrink-0 px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),1rem)] bg-[#0E0E13]/90 backdrop-blur-md border-t border-white/[0.06] space-y-2">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <MorphProgressButton
                  status={downloadingId === `modal-${modalItem.id}` ? 'loading' : 'idle'}
                  onClick={() =>
                    void handleDownloadArtwork(
                      `modal-${modalItem.id}`,
                      `${modalItem.animeTitle}-${modalItem.format}`,
                      activeModalArtwork?.imageUrl,
                      activeModalArtwork?.sourceUrl || modalItem.wallhavenUrl
                    )
                  }
                  idleLabel={
                    <>
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>Download to Gallery</span>
                    </>
                  }
                  loadingLabel="Saving HD…"
                  doneLabel="Saved"
                  className="min-h-[40px] px-4 rounded-xl bg-white text-[#08080A] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                />

                {activeModalArtwork?.imageUrl && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void handleSetAvatar(activeModalArtwork.imageUrl, modalItem.conceptTitle)
                      }
                      disabled={settingAvatarUrl === activeModalArtwork.imageUrl}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                    >
                      {settingAvatarUrl === activeModalArtwork.imageUrl ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserCheck className="w-3.5 h-3.5" />
                      )}
                      <span>Set PFP</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleMatchThemeToWallpaper(
                          activeModalArtwork.imageUrl,
                          modalItem.conceptTitle
                        )
                      }
                      disabled={matchingThemeUrl === activeModalArtwork.imageUrl}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                    >
                      {matchingThemeUrl === activeModalArtwork.imageUrl ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Palette className="w-3.5 h-3.5" />
                      )}
                      <span>Match Theme</span>
                    </button>
                  </>
                )}

                {isSafeExternalUrl(modalItem.pinterestUrl, false) && (
                  <a
                    href={modalItem.pinterestUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] text-zinc-200 text-xs font-medium inline-flex items-center gap-1 shrink-0"
                  >
                    <span>Pinterest</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {isSafeExternalUrl(modalItem.wallhavenUrl, false) && (
                  <a
                    href={modalItem.wallhavenUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.08] text-zinc-200 text-xs font-medium inline-flex items-center gap-1 shrink-0"
                  >
                    <span>Wallhaven</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </footer>
          </div>,
          document.body
        )}

      {/* Toast */}
      {toast &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-[130] rounded-xl bg-[#14141B] border border-white/[0.12] p-3 shadow-2xl flex items-center justify-between gap-3">
            <span className="text-xs text-white leading-snug">{toast.text}</span>
            {toast.fallbackUrl && (
              <a
                href={toast.fallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-white hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1"
              >
                <span>Open</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>,
          document.body
        )}
    </section>
  );
};
