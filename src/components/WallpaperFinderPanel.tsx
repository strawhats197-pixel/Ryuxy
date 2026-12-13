import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Monitor,
  Palette,
  RefreshCw,
  Smartphone,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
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

const FORMAT_CHIPS: {
  value: FormatFilter;
  label: string;
  icon: React.ComponentType<{className?: string}>;
}[] = [
  {value: 'all', label: 'All', icon: Layers},
  {value: 'pfp', label: 'PFP (1:1)', icon: UserCheck},
  {value: 'phone', label: 'Phone Wallpaper (9:16)', icon: Smartphone},
  {value: 'desktop', label: 'Desktop Wallpaper (16:9)', icon: Monitor},
];

function getAspectLabel(format: WallpaperFormat): string {
  if (format === 'pfp') return '1:1 PFP';
  if (format === 'phone') return '9:16 Phone';
  return '16:9 Desktop';
}

function getPreviewContainerClass(format: WallpaperFormat): string {
  if (format === 'pfp') return 'w-full max-w-[248px] aspect-square mx-auto';
  if (format === 'desktop') return 'w-full aspect-video';
  return 'w-full max-w-[196px] aspect-[9/16] mx-auto';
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

export const WallpaperFinderPanel: React.FC<WallpaperFinderPanelProps> = ({
  embeddedInModal = false,
}) => {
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

  // Full-screen preview modal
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
      }, 5500);
    },
    []
  );

  // Extract unique Recently Watched / Watching & Favorite anime titles for filter chips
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
      showToast(
        'Opening source gallery in a new tab so you can save the full resolution.',
        'info',
        targetUrl
      );
      return;
    }

    setDownloadingId(id);
    try {
      const response = await fetch(imageUrl, {mode: 'cors'});
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) {
        throw new Error('Non-image response');
      }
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
      if (fallback) {
        openUrlInNewTab(fallback);
      }
      showToast(
        'Direct download blocked by source host CORS — opened image in a new tab instead.',
        'info',
        fallback
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSetAvatar = async (imageUrl: string, label: string) => {
    if (!imageUrl) return;
    setSettingAvatarUrl(imageUrl);
    try {
      await setCustomAvatar(imageUrl);
      showToast(`Updated your Ryuxy avatar using "${label}".`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Saved avatar locally.',
        'info'
      );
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
        showToast(
          'Source image blocks canvas pixel extraction — try an AniList artwork option or custom hex in Profile.',
          'info'
        );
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
      showToast(`Synced Ryuxy accent theme (${hex.accentColor}) to "${title}"!`, 'success');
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
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setCopiedId(null);
        copiedTimerRef.current = null;
      }, 1600);
    } catch {
      showToast('Could not copy query to clipboard.', 'info');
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
          label: 'Preview Artwork',
          imageUrl: modalItem.previewImageUrl,
          sourceUrl: modalItem.anilistUrl || modalItem.wallhavenUrl,
        },
      ];
    }
    return [];
  }, [modalItem]);

  const activeModalArtwork = modalArtworkList[modalArtworkIdx] ?? modalArtworkList[0];

  return (
    <section
      className={
        embeddedInModal
          ? 'space-y-4'
          : 'rounded-2xl bg-[var(--rx-surface)]/85 border border-white/10 p-4 sm:p-5 space-y-5'
      }
    >
      {/* Header / Modal Toolbar Row */}
      {embeddedInModal ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.04] border border-white/10 px-3 py-1.5 text-xs font-medium text-[var(--rx-accent-text)]">
            <Palette className="w-3.5 h-3.5" />
            <span>Theme: {activeTheme.name}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadSuggestions()}
            disabled={loading}
            className="min-h-[38px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-2 shrink-0 whitespace-nowrap disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>{loading ? loadingStatus : 'Refresh Ideas'}</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-white">
                  Wallpapers &amp; PFPs
                </h3>
                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--rx-bg)] border border-white/10 px-2 py-0.5 text-[11px] font-medium text-[var(--rx-accent-text)]">
                  <Palette className="w-3 h-3" />
                  {activeTheme.name}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Curated PFP &amp; wallpaper concepts from your watching history, favorites, and active theme
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadSuggestions()}
            disabled={loading}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shrink-0 whitespace-nowrap disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>{loading ? loadingStatus : 'Refresh Ideas'}</span>
          </button>
        </div>
      )}

      {/* Format Filter Chips */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {FORMAT_CHIPS.map((chip) => {
            const Icon = chip.icon;
            const active = formatFilter === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => handleSelectFormatChip(chip.value)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--rx-accent)] text-white'
                    : 'bg-[var(--rx-bg)]/75 text-slate-300 border border-white/8 hover:border-white/25'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>

        {/* Anime Title Filter Chips */}
        {animeChips.length > 0 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => handleSelectAnimeChip('')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-medium shrink-0 transition-colors ${
                selectedAnimeTitle === ''
                  ? 'bg-white text-slate-950'
                  : 'bg-[var(--rx-bg)]/70 text-slate-300 border border-white/8 hover:border-white/25'
              }`}
            >
              All Your Anime
            </button>
            {animeChips.map((title) => {
              const active = selectedAnimeTitle === title;
              return (
                <button
                  key={title}
                  type="button"
                  onClick={() => handleSelectAnimeChip(title)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium shrink-0 max-w-[200px] truncate transition-colors ${
                    active
                      ? 'bg-[var(--rx-secondary)] text-white'
                      : 'bg-[var(--rx-bg)]/70 text-slate-300 border border-white/8 hover:border-white/25'
                  }`}
                >
                  {title}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!canRunAi && (
        <div className="rounded-xl bg-[var(--rx-bg)]/70 border border-white/8 p-3.5 text-xs text-slate-300">
          Add your Gemini API key in <span className="text-white font-semibold">Profile → AI &amp; Key</span> to generate personalized Wallpaper &amp; PFP concepts.
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-[var(--rx-secondary-soft)] border border-[var(--rx-secondary)]/35 p-3.5 text-xs text-[var(--rx-secondary-text)]">
          {error}
        </div>
      )}

      {/* Results Grid */}
      {loading && suggestions.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({length: 6}).map((_, idx) => (
            <div
              key={idx}
              className="h-80 rounded-2xl bg-white/5 animate-pulse border border-white/5"
            />
          ))}
        </div>
      ) : visibleSuggestions.length === 0 && !loading ? (
        <div className="rounded-2xl bg-[var(--rx-bg)]/60 border border-white/8 p-8 text-center space-y-3">
          <Sparkles className="w-7 h-7 text-[var(--rx-accent-bright)] mx-auto" />
          <div className="space-y-1">
            <h4 className="font-display text-sm font-semibold text-white">
              No ideas shown for this filter yet
            </h4>
            <p className="text-xs text-slate-400">
              Generate tailored PFP &amp; wallpaper concepts styled for {activeTheme.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadSuggestions()}
            className="min-h-[42px] px-5 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs font-semibold"
          >
            Generate Wallpaper Ideas
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleSuggestions.map((item) => {
            const previewUrl = item.previewImageUrl;
            const isAvatarActive = Boolean(previewUrl && activeAvatarUrl === previewUrl);
            const primarySourceUrl =
              item.artworkOptions?.[0]?.sourceUrl || item.anilistUrl || item.wallhavenUrl;

            return (
              <article
                key={item.id}
                className="rounded-2xl bg-[var(--rx-bg)]/80 border border-white/8 hover:border-[var(--rx-accent)]/50 p-4 flex flex-col justify-between gap-3.5 transition-colors"
              >
                <div className="space-y-3">
                  {/* Top Meta Row */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-semibold text-[var(--rx-accent-text)] bg-[var(--rx-accent-soft)] px-2 py-0.5 rounded-md">
                      {getAspectLabel(item.format)}
                    </span>
                    <span className="text-[11px] text-slate-400 truncate">
                      {item.colorMood}
                    </span>
                  </div>

                  {/* Artwork Preview Frame */}
                  <div className="relative rounded-xl overflow-hidden bg-[var(--rx-surface)] border border-white/10 p-2">
                    <button
                      type="button"
                      onClick={() => {
                        setModalItem(item);
                        setModalArtworkIdx(0);
                      }}
                      className={`relative block overflow-hidden rounded-lg group focus:outline-none ${getPreviewContainerClass(
                        item.format
                      )}`}
                    >
                      {previewUrl ? (
                        <img
                          src={previewUrl}
                          alt={item.conceptTitle}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex flex-col items-center justify-center p-4 text-center"
                          style={{
                            background:
                              'linear-gradient(135deg, var(--rx-accent-soft), var(--rx-secondary-soft))',
                          }}
                        >
                          <Sparkles className="w-6 h-6 text-white mb-1.5" />
                          <span className="text-xs font-semibold text-white line-clamp-2">
                            {item.conceptTitle}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity rounded-lg bg-black/75 px-2.5 py-1.5 text-[11px] font-semibold text-white inline-flex items-center gap-1">
                          <Maximize2 className="w-3.5 h-3.5" />
                          Preview
                        </span>
                      </div>
                    </button>
                  </div>

                  {/* Title & Concept */}
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[var(--rx-secondary-text)] truncate">
                      {item.animeTitle}
                    </div>
                    <h4 className="font-display text-sm sm:text-base font-bold text-white leading-snug line-clamp-2">
                      {item.conceptTitle}
                    </h4>
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                      {item.characterOrScene}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-2">
                      {item.reason}
                    </p>
                  </div>

                  {/* Vibe Tags */}
                  <div className="flex flex-wrap gap-1.5">
                    {item.vibeTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-white/5 border border-white/8 px-2 py-0.5 text-[11px] text-slate-300"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="space-y-2 pt-2 border-t border-white/8">
                  {/* Source Links: Pinterest, Wallhaven, AniList */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isSafeExternalUrl(item.pinterestUrl, false) && (
                      <a
                        href={item.pinterestUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <span>Pinterest</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {isSafeExternalUrl(item.wallhavenUrl, false) && (
                      <a
                        href={item.wallhavenUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <span>Wallhaven</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {isSafeExternalUrl(item.anilistUrl, false) && (
                      <a
                        href={item.anilistUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[36px] px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-medium flex items-center justify-center gap-1 whitespace-nowrap"
                      >
                        <span>AniList</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {/* Download + Preview + Set Avatar */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void handleDownloadArtwork(
                          item.id,
                          `${item.animeTitle}-${item.format}`,
                          previewUrl,
                          primarySourceUrl
                        )
                      }
                      disabled={downloadingId === item.id}
                      className="flex-1 min-h-[38px] px-3 rounded-xl bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/50 text-[var(--rx-accent-text)] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                    >
                      {downloadingId === item.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Download</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyQuery(item.id, item.pinterestQuery)}
                      aria-label="Copy Pinterest search query"
                      className="min-h-[38px] px-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-300 flex items-center justify-center gap-1"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>Query</span>
                    </button>

                    {item.format === 'pfp' && previewUrl && (
                      <button
                        type="button"
                        onClick={() => void handleSetAvatar(previewUrl, item.conceptTitle)}
                        disabled={settingAvatarUrl === previewUrl}
                        className={`w-full min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                          isAvatarActive
                            ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                            : 'bg-[var(--rx-secondary)] hover:bg-[var(--rx-secondary-hover)] text-white'
                        }`}
                      >
                        {settingAvatarUrl === previewUrl ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isAvatarActive ? 'Active Ryuxy Avatar' : 'Set as My Ryuxy Avatar'}
                        </span>
                      </button>
                    )}

                    {previewUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleMatchThemeToWallpaper(previewUrl, item.conceptTitle)
                        }
                        disabled={matchingThemeUrl === previewUrl}
                        className="w-full min-h-[36px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                      >
                        {matchingThemeUrl === previewUrl ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Palette className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                        )}
                        <span>Match App Theme to Wallpaper</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full-Screen Preview Modal */}
      {modalItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={modalItem.conceptTitle}
          >
          <div className="w-full max-w-3xl rounded-3xl bg-[var(--rx-surface)] border border-white/15 p-4 sm:p-6 space-y-4 my-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono font-semibold text-[var(--rx-accent-text)] bg-[var(--rx-accent-soft)] px-2 py-0.5 rounded-md">
                    {getAspectLabel(modalItem.format)}
                  </span>
                  <span className="text-xs font-semibold text-[var(--rx-secondary-text)]">
                    {modalItem.animeTitle}
                  </span>
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                  {modalItem.conceptTitle}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setModalItem(null)}
                aria-label="Close preview"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Artwork Switcher Tabs if multiple sources available */}
            {modalArtworkList.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {modalArtworkList.map((opt, idx) => (
                  <button
                    key={`${opt.label}-${idx}`}
                    type="button"
                    onClick={() => setModalArtworkIdx(idx)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium shrink-0 transition-colors ${
                      modalArtworkIdx === idx
                        ? 'bg-[var(--rx-accent)] text-white'
                        : 'bg-[var(--rx-bg)] text-slate-300 border border-white/10 hover:border-white/25'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {/* Large Preview Surface */}
            <div className="rounded-2xl bg-[var(--rx-bg)] border border-white/10 overflow-hidden flex items-center justify-center max-h-[55vh] p-2">
              {activeModalArtwork?.imageUrl ? (
                <img
                  src={activeModalArtwork.imageUrl}
                  alt={modalItem.conceptTitle}
                  referrerPolicy="no-referrer"
                  className="max-h-[50vh] w-auto max-w-full rounded-xl object-contain"
                />
              ) : (
                <div className="py-16 px-6 text-center space-y-2">
                  <Sparkles className="w-8 h-8 text-[var(--rx-accent-bright)] mx-auto" />
                  <p className="text-sm text-white font-semibold">{modalItem.characterOrScene}</p>
                  <p className="text-xs text-slate-400">
                    Launch Pinterest or Wallhaven below using the curated search query to save matching artwork.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2 text-xs text-slate-300">
              <p>{modalItem.characterOrScene}</p>
              <p className="text-slate-400">{modalItem.reason}</p>
              <div className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/8 px-3 py-2 flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-slate-300 truncate">
                  Query: {modalItem.pinterestQuery}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyQuery(modalItem.id, modalItem.pinterestQuery)}
                  className="text-xs font-medium text-[var(--rx-accent-text)] hover:underline shrink-0"
                >
                  {copiedId === modalItem.id ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/8">
              <button
                type="button"
                onClick={() =>
                  void handleDownloadArtwork(
                    `modal-${modalItem.id}`,
                    `${modalItem.animeTitle}-${modalItem.format}`,
                    activeModalArtwork?.imageUrl,
                    activeModalArtwork?.sourceUrl || modalItem.wallhavenUrl
                  )
                }
                disabled={downloadingId === `modal-${modalItem.id}`}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-accent)] hover:bg-[var(--rx-accent-hover)] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {downloadingId === `modal-${modalItem.id}` ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>Download</span>
              </button>

              {activeModalArtwork?.imageUrl && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      void handleSetAvatar(activeModalArtwork.imageUrl, modalItem.conceptTitle)
                    }
                    disabled={settingAvatarUrl === activeModalArtwork.imageUrl}
                    className="min-h-[44px] px-4 rounded-xl bg-[var(--rx-secondary)] hover:bg-[var(--rx-secondary-hover)] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {settingAvatarUrl === activeModalArtwork.imageUrl ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserCheck className="w-4 h-4" />
                    )}
                    <span>Set as My Ryuxy Avatar</span>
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
                    className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {matchingThemeUrl === activeModalArtwork.imageUrl ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Palette className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                    )}
                    <span>Match App Theme to Wallpaper</span>
                  </button>
                </>
              )}

              {isSafeExternalUrl(modalItem.pinterestUrl, false) && (
                <a
                  href={modalItem.pinterestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Pinterest</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {isSafeExternalUrl(modalItem.wallhavenUrl, false) && (
                <a
                  href={modalItem.wallhavenUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Wallhaven</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {isSafeExternalUrl(modalItem.anilistUrl, false) && (
                <a
                  href={modalItem.anilistUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
                >
                  <span>AniList</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Toast Notification */}
      {toast &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-[115] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-accent)]/60 p-3.5 shadow-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles
                className={`w-4 h-4 shrink-0 ${
                  toast.tone === 'success' ? 'text-emerald-400' : 'text-[var(--rx-secondary)]'
                }`}
              />
              <span className="text-xs text-slate-100 leading-snug">{toast.text}</span>
            </div>
            {toast.fallbackUrl && (
              <a
                href={toast.fallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[var(--rx-accent-text)] hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1"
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
