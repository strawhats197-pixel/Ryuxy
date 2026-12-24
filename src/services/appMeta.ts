import {App as CapApp} from '@capacitor/app';
import {Capacitor, CapacitorHttp, PluginListenerHandle, registerPlugin} from '@capacitor/core';
import {getFirebaseIdToken} from '../lib/firebase';
import {idbCacheGet, idbCacheSet} from './idbCache';
import {
  DEFAULT_RENDER_BACKEND_URL,
  formatSeasonLabel,
  resolveInstalledSemver,
  resolveRenderBackendBaseUrl,
} from './part2Logic';
export {DEFAULT_RENDER_BACKEND_URL, formatSeasonLabel, resolveRenderBackendBaseUrl};
import {resolveCompleteAnimeEpisodes} from './fillerList';
import {fetchMalScore} from './jikan';
import {isBookMedia, isCinemaMedia} from './mediaUtils';
import {
  SEQUENCE_TIERS,
  XP_MOVIE_COMPLETION,
  XP_PER_CHAPTER,
  XP_PER_EPISODE,
  XP_SERIES_COMPLETION,
  computeProgressiveLevel,
  formatSequenceBadge,
  formatSequenceLabel,
  getCrossedSequences,
  getCumulativeXpForLevelCurve,
  getNextSequenceByXp,
  getSequenceByNumber,
  getSequenceByXp,
  getSequenceForLevel,
  getSequenceProgress,
  getStepXpForLevelCurve,
  xpForNextLevel,
} from './xpConstants';
import {
  AIProviderId,
  AnimeEpisodeInfo,
  AnimeMedia,
  BgMode,
  CatchMeUpResult,
  CustomThemeHex,
  DisplayScalePreset,
  FillerRange,
  FontPreset,
  GitHubReleaseAsset,
  GitHubReleaseInfo,
  ImdbRating,
  MediaType,
  RatingSource,
  StoryArc,
  ThemeId,
  WallpaperArtworkOption,
  WallpaperFormat,
  WallpaperSuggestion,
  WatchlistEntry,
  WatchStatus,
} from '../types/anime';

export const GITHUB_RELEASE_REPO = 'strawhats197-pixel/Ryuxy-Releases';
export const RYUXY_WEBSITE_URL = 'https://ryuxyapp.vercel.app/';
const RAW_APP_VERSION = (import.meta.env?.VITE_APP_VERSION || 'v3.3.3').trim();
const CLEAN_APP_VERSION = RAW_APP_VERSION.replace(/^v/i, '');
export const APP_VERSION = CLEAN_APP_VERSION ? `v${CLEAN_APP_VERSION}` : 'v3.3.3';
export const BUILD_DATE = (import.meta.env?.VITE_BUILD_DATE || '2026-12-09').trim();
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-2.5-flash-lite',
] as const;

export function getGeminiFallbackCandidates(preferred?: string): string[] {
  const clean = (preferred || '').replace(/^models\//, '').trim();
  const ordered = clean ? [clean, ...GEMINI_FALLBACK_MODELS] : [...GEMINI_FALLBACK_MODELS];
  return Array.from(new Set(ordered));
}

export interface AIKeyConfig {
  apiKey?: string;
  provider?: AIProviderId;
  model?: string;
  baseUrl?: string;
}

export interface AIProviderMeta {
  id: Exclude<AIProviderId, 'auto'>;
  label: string;
  placeholder: string;
  defaultModel: string;
  models: {id: string; label: string}[];
}

export const AI_PROVIDER_CONFIGS: Record<Exclude<AIProviderId, 'auto'>, AIProviderMeta> = {
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    placeholder: 'AIza...',
    defaultModel: 'gemini-3.5-flash-lite',
    models: [
      {id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Fast)'},
      {id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash'},
      {id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite'},
      {id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro'},
    ],
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    placeholder: 'sk-or-v1-...',
    defaultModel: 'openrouter/free',
    models: [
      {id: 'openrouter/free', label: 'OpenRouter Free Auto (Default)'},
      {id: 'google/gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite'},
      {id: 'google/gemini-3-flash-preview', label: 'Gemini 3 Flash Preview'},
      {id: 'deepseek/deepseek-chat-v3-0324:free', label: 'DeepSeek Chat V3 (Free)'},
      {id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (Free)'},
    ],
  },
  custom: {
    id: 'custom',
    label: 'OpenAI-Compatible',
    placeholder: 'sk-...',
    defaultModel: 'gpt-4o-mini',
    models: [
      {id: 'gpt-4o-mini', label: 'GPT-4o Mini'},
      {id: 'gpt-4o', label: 'GPT-4o'},
      {id: 'llama-3.3-70b-versatile', label: 'Groq Llama 3.3 70B'},
      {id: 'deepseek-chat', label: 'DeepSeek Chat'},
    ],
  },
};

export function detectAiProviderFromKey(
  apiKey?: string,
  explicit?: AIProviderId
): Exclude<AIProviderId, 'auto'> {
  if (explicit && explicit !== 'auto') return explicit;
  const trimmed = (apiKey || '').trim();
  if (trimmed.startsWith('sk-or-')) return 'openrouter';
  if (trimmed.startsWith('AIza')) return 'gemini';
  if (trimmed.startsWith('sk-')) return 'custom';
  return 'gemini';
}

export function resolveAiModelName(cfg?: AIKeyConfig): string {
  const provider = detectAiProviderFromKey(cfg?.apiKey, cfg?.provider);
  return cfg?.model?.trim() || AI_PROVIDER_CONFIGS[provider].defaultModel;
}

export function buildAiHeaders(cfg?: AIKeyConfig): Record<string, string> {
  const key = cfg?.apiKey?.trim() || '';
  const provider = detectAiProviderFromKey(key, cfg?.provider);
  const model = cfg?.model?.trim() || '';
  const baseUrl = cfg?.baseUrl?.trim() || '';
  const headers: Record<string, string> = {};
  if (key) {
    headers['x-ai-key'] = key;
    if (provider === 'gemini') {
      headers['x-gemini-api-key'] = key;
    }
  }
  if (cfg?.provider || key) {
    headers['x-ai-provider'] = provider;
  }
  if (model) {
    headers['x-ai-model'] = model;
  }
  if (baseUrl) {
    headers['x-ai-base-url'] = baseUrl;
  }
  return headers;
}

export interface FontOption {
  id: FontPreset;
  label: string;
  stack: string;
}

export const FONT_OPTIONS: FontOption[] = [
  {id: 'montserrat', label: 'Montserrat (Default)', stack: '"Montserrat", system-ui, sans-serif'},
  {id: 'plus_jakarta', label: 'Plus Jakarta Sans', stack: '"Plus Jakarta Sans", system-ui, sans-serif'},
  {id: 'outfit', label: 'Outfit', stack: '"Outfit", system-ui, sans-serif'},
  {id: 'space_grotesk', label: 'Space Grotesk', stack: '"Space Grotesk", system-ui, sans-serif'},
  {id: 'inter', label: 'Inter', stack: '"Inter", system-ui, sans-serif'},
  {id: 'poppins', label: 'Poppins', stack: '"Poppins", system-ui, sans-serif'},
];

export const DISPLAY_SCALE_STORAGE_KEY = 'ryuxy_display_scale_v1';

export interface DisplayScaleOption {
  id: DisplayScalePreset;
  label: string;
  percentLabel: string;
  fontSizePx: string;
  hint: string;
}

export const DISPLAY_SCALE_OPTIONS: DisplayScaleOption[] = [
  {id: 'compact', label: 'Compact', percentLabel: '85%', fontSizePx: '13.5px', hint: 'Denser view'},
  {id: 'cozy', label: 'Cozy', percentLabel: '92%', fontSizePx: '14.5px', hint: 'Mobile default'},
  {id: 'standard', label: 'Standard', percentLabel: '100%', fontSizePx: '16px', hint: 'Default'},
  {id: 'large', label: 'Large', percentLabel: '108%', fontSizePx: '17.2px', hint: 'Easier reading'},
];

export function getDefaultDisplayScale(): DisplayScalePreset {
  if (typeof window !== 'undefined' && window.innerWidth <= 640) {
    return 'cozy';
  }
  return 'standard';
}

export function normalizeDisplayScale(raw: unknown): DisplayScalePreset {
  if (typeof raw === 'string' && DISPLAY_SCALE_OPTIONS.some((o) => o.id === raw)) {
    return raw as DisplayScalePreset;
  }
  return getDefaultDisplayScale();
}

export function getStoredDisplayScale(): DisplayScalePreset {
  if (typeof window === 'undefined') return 'standard';
  try {
    const direct = localStorage.getItem(DISPLAY_SCALE_STORAGE_KEY);
    if (direct && DISPLAY_SCALE_OPTIONS.some((o) => o.id === direct)) {
      return direct as DisplayScalePreset;
    }
    const rawPrefs = localStorage.getItem('ryuxy_preferences_v1');
    if (rawPrefs) {
      const parsed = JSON.parse(rawPrefs) as {displayScale?: unknown};
      if (typeof parsed?.displayScale === 'string' && DISPLAY_SCALE_OPTIONS.some((o) => o.id === parsed.displayScale)) {
        return parsed.displayScale as DisplayScalePreset;
      }
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultDisplayScale();
}

export function applyDisplayScaleToDocument(scale?: DisplayScalePreset): DisplayScalePreset {
  const normalized = normalizeDisplayScale(scale);
  if (typeof document !== 'undefined') {
    const opt = DISPLAY_SCALE_OPTIONS.find((o) => o.id === normalized) ?? DISPLAY_SCALE_OPTIONS[2];
    document.documentElement.dataset.displayScale = opt.id;
    document.documentElement.style.fontSize = opt.fontSizePx;
  }
  return normalized;
}

export function applyStoredDisplayScaleOnBoot(): DisplayScalePreset {
  return applyDisplayScaleToDocument(getStoredDisplayScale());
}

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const isCapacitorNative =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
    );
  if (isCapacitorNative) {
    const resolvedBase = resolveRenderBackendBaseUrl(import.meta.env?.VITE_API_BASE_URL);
    return `${resolvedBase}${cleanPath}`;
  }
  return cleanPath;
}

export function hasConfiguredCloudBackend(): boolean {
  const isCapacitorNative =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
    );
  if (isCapacitorNative) {
    return Boolean((import.meta.env.VITE_API_BASE_URL || '').trim());
  }
  return true;
}

export async function wakeBackendServer(): Promise<boolean> {
  if (!hasConfiguredCloudBackend()) return false;
  try {
    const res = await fetch(apiUrl('/api/health'), {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return false;
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    return ctype.includes('application/json');
  } catch {
    return false;
  }
}

export function getRenderBackendBaseUrl(): string {
  return resolveRenderBackendBaseUrl(import.meta.env?.VITE_API_BASE_URL);
}

export function getBackendApiBaseUrl(): string {
  const isCapacitorNative =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
    );
  if (isCapacitorNative) {
    return getRenderBackendBaseUrl().replace(/\/+$/, '');
  }
  return '';
}

export function getRenderApkProxyUrl(): string {
  return `${getRenderBackendBaseUrl()}/api/releases/latest-apk`;
}

export function prewarmRenderBackend(): void {
  if (typeof fetch !== 'function') return;
  const healthUrl = `${getRenderBackendBaseUrl()}/api/health`;
  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(8000)
      : undefined;
  void fetch(healthUrl, {
    method: 'GET',
    ...(signal ? {signal} : {}),
  }).catch(() => undefined);
}

export interface ProgressiveWakeResult {
  online: boolean;
  localDeviceMode: boolean;
  statusText: string;
  elapsedSec: number;
}

export const LOCAL_DEVICE_MODE_MESSAGE =
  'Local Device Mode Active — all built-in manga sources work directly on-device without a cloud server';

export async function wakeServerProgressive(options?: {
  maxDurationMs?: number;
  intervalMs?: number;
  onProgress?: (elapsedSec: number, statusText: string) => void;
  signal?: AbortSignal;
}): Promise<ProgressiveWakeResult> {
  if (!hasConfiguredCloudBackend()) {
    options?.onProgress?.(0, LOCAL_DEVICE_MODE_MESSAGE);
    return {
      online: false,
      localDeviceMode: true,
      statusText: LOCAL_DEVICE_MODE_MESSAGE,
      elapsedSec: 0,
    };
  }

  const maxDurationMs = options?.maxDurationMs ?? 45_000;
  const intervalMs = options?.intervalMs ?? 3_000;
  const startedAt = Date.now();
  let tickTimer: ReturnType<typeof setInterval> | null = null;

  const reportProgress = () => {
    const sec = Math.min(Math.round(maxDurationMs / 1000), Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    options?.onProgress?.(sec, `Waking cloud server... (${sec}s)`);
  };

  reportProgress();
  if (typeof window !== 'undefined') {
    tickTimer = setInterval(reportProgress, 1000);
  }

  try {
    while (Date.now() - startedAt < maxDurationMs) {
      if (options?.signal?.aborted) break;
      const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);

      // Warm root / endpoint in background & probe /api/health and /health
      void fetch(apiUrl('/'), {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      }).catch(() => undefined);

      const endpoints = ['/api/health', '/health'];
      for (const ep of endpoints) {
        if (options?.signal?.aborted) break;
        try {
          const resp = await fetch(apiUrl(ep), {
            method: 'GET',
            signal: AbortSignal.timeout(5000),
          });
          if (resp.ok) {
            const ctype = (resp.headers.get('content-type') || '').toLowerCase();
            if (ctype.includes('application/json')) {
              const sec = Math.max(1, Math.floor((Date.now() - startedAt) / 1000));
              options?.onProgress?.(sec, 'Cloud server is online and ready.');
              return {
                online: true,
                localDeviceMode: false,
                statusText: 'Cloud server is online and ready.',
                elapsedSec: sec,
              };
            }
          }
        } catch {
          // Keep polling until maxDurationMs
        }
      }

      if (options?.signal?.aborted) break;

      if (Date.now() - startedAt + 500 >= maxDurationMs) {
        return {
          online: false,
          localDeviceMode: true,
          statusText: LOCAL_DEVICE_MODE_MESSAGE,
          elapsedSec,
        };
      }

      await new Promise<void>((resolve) => {
        let settled = false;
        let t: ReturnType<typeof setTimeout> | null = null;
        const onAbort = () => {
          if (settled) return;
          settled = true;
          if (t !== null) clearTimeout(t);
          resolve();
        };
        if (options?.signal?.aborted) {
          onAbort();
          return;
        }
        t = setTimeout(() => {
          if (settled) return;
          settled = true;
          options?.signal?.removeEventListener('abort', onAbort);
          resolve();
        }, intervalMs);
        options?.signal?.addEventListener('abort', onAbort, {once: true});
      });
    }
  } finally {
    if (tickTimer !== null) clearInterval(tickTimer);
  }

  const finalSec = Math.round((Date.now() - startedAt) / 1000);
  options?.onProgress?.(finalSec, LOCAL_DEVICE_MODE_MESSAGE);
  return {
    online: false,
    localDeviceMode: true,
    statusText: LOCAL_DEVICE_MODE_MESSAGE,
    elapsedSec: finalSec,
  };
}

async function fetchJsonWithWakeRetry<T>(
  path: string,
  init: RequestInit,
  onStatusChange?: (msg: string) => void
): Promise<T> {
  const maxAttempts = 2;
  let lastErr: unknown;
  const idToken = path.startsWith('/api/ai') ? await getFirebaseIdToken() : null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const headers = new Headers(init.headers);
      if (idToken && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${idToken}`);
      }
      const res = await fetch(apiUrl(path), {
        ...init,
        headers,
        signal: AbortSignal.timeout(22000),
      });
      const isColdStartStatus = res.status === 502 || res.status === 503 || res.status === 504;
      const text = await res.text();
      let json: (T & {ok?: boolean; error?: string}) | null = null;
      if (text.trim()) {
        try {
          json = JSON.parse(text) as T & {ok?: boolean; error?: string};
        } catch {
          if (isColdStartStatus || !res.ok) {
            throw new Error(
              `COLD_START_HTTP_${res.status}: ${text.slice(0, 80).replace(/\s+/g, ' ')}`
            );
          }
          throw new Error(`Invalid JSON response (${res.status})`);
        }
      }
      if (!res.ok) {
        const errMsg = json?.error || `Server returned ${res.status}`;
        throw new Error(isColdStartStatus ? `COLD_START_HTTP_${res.status}: ${errMsg}` : errMsg);
      }
      if (json === null) {
        throw new Error(`Empty response (${res.status})`);
      }
      return json;
    } catch (err) {
      lastErr = err;
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as {name?: unknown}).name || '')
          : '';
      const msg = err instanceof Error ? err.message : '';
      const msgLower = msg.toLowerCase();
      const isNetworkOrColdStart =
        msg.startsWith('COLD_START_HTTP_') ||
        errName === 'TimeoutError' ||
        errName === 'AbortError' ||
        msg.includes('Failed to fetch') ||
        msg.includes('NetworkError') ||
        msgLower.includes('signal timed out') ||
        msgLower.includes('timed out') ||
        msgLower.includes('aborted') ||
        msgLower.includes('timeout') ||
        err instanceof TypeError;

      if (attempt < maxAttempts && isNetworkOrColdStart) {
        onStatusChange?.('Waking up AI server...');
        await wakeBackendServer();
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Request failed.');
}

export interface ThemeModePalette {
  bgHex: string;
  sidebarHex: string;
  surfaceHex: string;
  surfaceHoverHex: string;
  borderHex: string;
  accentHex: string;
  accentHoverHex: string;
  secondaryHex: string;
  glowHex: string;
  headerGlow?: string;
  textHex: string;
  mutedTextHex: string;
  dockBg: string;
  softBgHex?: string;
}

export interface ThemeOption {
  id: ThemeId;
  name: string;
  subtitle: string;
  bgHex: string;
  sidebarHex: string;
  surfaceHex: string;
  surfaceHoverHex: string;
  accentHex: string;
  accentHoverHex: string;
  secondaryHex: string;
  glowHex: string;
  headerGlow?: string;
  textHex: string;
  swatchHexes?: [string, string, string];
  modePalettes?: Partial<Record<BgMode, ThemeModePalette>>;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'crimson',
    name: 'Ryuxy Crimson',
    subtitle: 'Velvet obsidian, ruby & rose-gold',
    bgHex: '#07080F',
    sidebarHex: '#0B0C15',
    surfaceHex: '#10121E',
    surfaceHoverHex: '#191C2E',
    accentHex: '#E11D48',
    accentHoverHex: '#BE123C',
    secondaryHex: '#FB7185',
    glowHex: '#FB7185',
    headerGlow: 'rgba(225, 29, 72, 0.16)',
    textHex: '#F8FAFC',
    swatchHexes: ['#07080F', '#E11D48', '#FB7185'],
    modePalettes: {
      slate: {
        bgHex: '#07080F',
        sidebarHex: '#0B0C15',
        surfaceHex: '#10121E',
        surfaceHoverHex: '#191C2E',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#E11D48',
        accentHoverHex: '#BE123C',
        secondaryHex: '#FB7185',
        glowHex: '#FB7185',
        headerGlow: 'rgba(225, 29, 72, 0.16)',
        textHex: '#F8FAFC',
        mutedTextHex: '#94A3B8',
        dockBg: 'rgba(11, 12, 21, 0.90)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#060408',
        surfaceHex: '#0B080D',
        surfaceHoverHex: '#16101B',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#E11D48',
        accentHoverHex: '#BE123C',
        secondaryHex: '#FB7185',
        glowHex: '#FB7185',
        headerGlow: 'rgba(225, 29, 72, 0.12)',
        textHex: '#F8FAFC',
        mutedTextHex: '#94A3B8',
        dockBg: 'rgba(6, 4, 8, 0.94)',
      },
      light: {
        bgHex: '#FFF8F9',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#FFE4E9',
        borderHex: '#FECDD6',
        accentHex: '#BE123C',
        accentHoverHex: '#9F1239',
        secondaryHex: '#E11D48',
        glowHex: '#FB7185',
        headerGlow: 'rgba(225, 29, 72, 0.08)',
        textHex: '#1E0B12',
        mutedTextHex: '#6E4653',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#FFE4E9',
      },
    },
  },
  {
    id: 'shadow_monarch',
    name: 'Shadow Monarch',
    subtitle: 'Abyssal midnight, electric sapphire & cyan',
    bgHex: '#040816',
    sidebarHex: '#070D21',
    surfaceHex: '#0B1430',
    surfaceHoverHex: '#132048',
    accentHex: '#3B82F6',
    accentHoverHex: '#2563EB',
    secondaryHex: '#38BDF8',
    glowHex: '#60A5FA',
    headerGlow: 'rgba(59, 130, 246, 0.19)',
    textHex: '#F1F5F9',
    swatchHexes: ['#040816', '#3B82F6', '#38BDF8'],
    modePalettes: {
      slate: {
        bgHex: '#040816',
        sidebarHex: '#070D21',
        surfaceHex: '#0B1430',
        surfaceHoverHex: '#132048',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#3B82F6',
        accentHoverHex: '#2563EB',
        secondaryHex: '#38BDF8',
        glowHex: '#60A5FA',
        headerGlow: 'rgba(59, 130, 246, 0.19)',
        textHex: '#F1F5F9',
        mutedTextHex: '#94A3B8',
        dockBg: 'rgba(7, 13, 33, 0.92)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#030714',
        surfaceHex: '#070E22',
        surfaceHoverHex: '#0E1A3D',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#3B82F6',
        accentHoverHex: '#2563EB',
        secondaryHex: '#38BDF8',
        glowHex: '#60A5FA',
        headerGlow: 'rgba(59, 130, 246, 0.14)',
        textHex: '#F1F5F9',
        mutedTextHex: '#94A3B8',
        dockBg: 'rgba(3, 7, 20, 0.94)',
      },
      light: {
        bgHex: '#F0F7FF',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#DBEAFE',
        borderHex: '#BFDBFE',
        accentHex: '#2563EB',
        accentHoverHex: '#1D4ED8',
        secondaryHex: '#0284C7',
        glowHex: '#3B82F6',
        headerGlow: 'rgba(37, 99, 235, 0.08)',
        textHex: '#0C1A3B',
        mutedTextHex: '#475D85',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#DBEAFE',
      },
    },
  },
  {
    id: 'hollow_purple',
    name: 'Hollow Purple',
    subtitle: 'Cursed plum, royal amethyst & orchid',
    bgHex: '#080512',
    sidebarHex: '#0D081B',
    surfaceHex: '#130C26',
    surfaceHoverHex: '#1D133A',
    accentHex: '#9333EA',
    accentHoverHex: '#7E22CE',
    secondaryHex: '#E879F9',
    glowHex: '#C084FC',
    headerGlow: 'rgba(147, 51, 234, 0.19)',
    textHex: '#F5F3FF',
    swatchHexes: ['#080512', '#9333EA', '#E879F9'],
    modePalettes: {
      slate: {
        bgHex: '#080512',
        sidebarHex: '#0D081B',
        surfaceHex: '#130C26',
        surfaceHoverHex: '#1D133A',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#9333EA',
        accentHoverHex: '#7E22CE',
        secondaryHex: '#E879F9',
        glowHex: '#C084FC',
        headerGlow: 'rgba(147, 51, 234, 0.19)',
        textHex: '#F5F3FF',
        mutedTextHex: '#B8A8D8',
        dockBg: 'rgba(13, 8, 27, 0.92)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#07040F',
        surfaceHex: '#0C0818',
        surfaceHoverHex: '#170F2D',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#9333EA',
        accentHoverHex: '#7E22CE',
        secondaryHex: '#E879F9',
        glowHex: '#C084FC',
        headerGlow: 'rgba(147, 51, 234, 0.14)',
        textHex: '#F5F3FF',
        mutedTextHex: '#B8A8D8',
        dockBg: 'rgba(7, 4, 15, 0.94)',
      },
      light: {
        bgHex: '#FAF5FF',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#F3E8FF',
        borderHex: '#E9D5FF',
        accentHex: '#7E22CE',
        accentHoverHex: '#6B21A8',
        secondaryHex: '#C026D3',
        glowHex: '#9333EA',
        headerGlow: 'rgba(147, 51, 234, 0.08)',
        textHex: '#240B3B',
        mutedTextHex: '#6B4C8C',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#F3E8FF',
      },
    },
  },
  {
    id: 'sun_breathing',
    name: 'Sun Breathing',
    subtitle: 'Volcanic obsidian, 24k gold & solar-amber',
    bgHex: '#0D0805',
    sidebarHex: '#120B07',
    surfaceHex: '#160F0A',
    surfaceHoverHex: '#21160F',
    accentHex: '#F59E0B',
    accentHoverHex: '#D97706',
    secondaryHex: '#FBBF24',
    glowHex: '#FBBF24',
    headerGlow: 'rgba(245, 158, 11, 0.17)',
    textHex: '#FEF9EE',
    swatchHexes: ['#0D0805', '#F59E0B', '#FBBF24'],
    modePalettes: {
      slate: {
        bgHex: '#0D0805',
        sidebarHex: '#120B07',
        surfaceHex: '#160F0A',
        surfaceHoverHex: '#21160F',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#F59E0B',
        accentHoverHex: '#D97706',
        secondaryHex: '#FBBF24',
        glowHex: '#FBBF24',
        headerGlow: 'rgba(245, 158, 11, 0.17)',
        textHex: '#FEF9EE',
        mutedTextHex: '#CBD5E1',
        dockBg: 'rgba(18, 11, 7, 0.92)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#070403',
        surfaceHex: '#0D0805',
        surfaceHoverHex: '#18100A',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#F59E0B',
        accentHoverHex: '#D97706',
        secondaryHex: '#FBBF24',
        glowHex: '#FBBF24',
        headerGlow: 'rgba(245, 158, 11, 0.13)',
        textHex: '#FEF9EE',
        mutedTextHex: '#CBD5E1',
        dockBg: 'rgba(7, 4, 3, 0.94)',
      },
      light: {
        bgHex: '#FFFBEB',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#FEF3C7',
        borderHex: '#FDE68A',
        accentHex: '#B45309',
        accentHoverHex: '#92400E',
        secondaryHex: '#D97706',
        glowHex: '#F59E0B',
        headerGlow: 'rgba(245, 158, 11, 0.09)',
        textHex: '#271406',
        mutedTextHex: '#78350F',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#FEF3C7',
      },
    },
  },
  {
    id: 'zoro_enma',
    name: 'Zoro Enma',
    subtitle: 'Cursed-jade obsidian, emerald & mint',
    bgHex: '#040B08',
    sidebarHex: '#07110D',
    surfaceHex: '#0B1812',
    surfaceHoverHex: '#11251C',
    accentHex: '#10B981',
    accentHoverHex: '#059669',
    secondaryHex: '#34D399',
    glowHex: '#34D399',
    headerGlow: 'rgba(16, 185, 129, 0.16)',
    textHex: '#ECFDF5',
    swatchHexes: ['#040B08', '#10B981', '#34D399'],
    modePalettes: {
      slate: {
        bgHex: '#040B08',
        sidebarHex: '#07110D',
        surfaceHex: '#0B1812',
        surfaceHoverHex: '#11251C',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#10B981',
        accentHoverHex: '#059669',
        secondaryHex: '#34D399',
        glowHex: '#34D399',
        headerGlow: 'rgba(16, 185, 129, 0.16)',
        textHex: '#ECFDF5',
        mutedTextHex: '#9BD7C1',
        dockBg: 'rgba(7, 17, 13, 0.92)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#040907',
        surfaceHex: '#070E0B',
        surfaceHoverHex: '#0E1C16',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#10B981',
        accentHoverHex: '#059669',
        secondaryHex: '#34D399',
        glowHex: '#34D399',
        headerGlow: 'rgba(16, 185, 129, 0.12)',
        textHex: '#ECFDF5',
        mutedTextHex: '#9BD7C1',
        dockBg: 'rgba(4, 9, 7, 0.94)',
      },
      light: {
        bgHex: '#ECFDF5',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#D1FAE5',
        borderHex: '#A7F3D0',
        accentHex: '#059669',
        accentHoverHex: '#047857',
        secondaryHex: '#10B981',
        glowHex: '#10B981',
        headerGlow: 'rgba(16, 185, 129, 0.08)',
        textHex: '#064E3B',
        mutedTextHex: '#047857',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#D1FAE5',
      },
    },
  },
  {
    id: 'gear_5_dawn',
    name: 'Gear 5 Dawn',
    subtitle: 'Storm-indigo, celestial sky & dawn lavender',
    bgHex: '#060A1A',
    sidebarHex: '#090F26',
    surfaceHex: '#0D1530',
    surfaceHoverHex: '#152048',
    accentHex: '#60A5FA',
    accentHoverHex: '#3B82F6',
    secondaryHex: '#C4B5FD',
    glowHex: '#818CF8',
    headerGlow: 'rgba(129, 140, 248, 0.18)',
    textHex: '#F8FAFC',
    swatchHexes: ['#060A1A', '#60A5FA', '#C4B5FD'],
    modePalettes: {
      slate: {
        bgHex: '#060A1A',
        sidebarHex: '#090F26',
        surfaceHex: '#0D1530',
        surfaceHoverHex: '#152048',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#60A5FA',
        accentHoverHex: '#3B82F6',
        secondaryHex: '#C4B5FD',
        glowHex: '#818CF8',
        headerGlow: 'rgba(129, 140, 248, 0.18)',
        textHex: '#F8FAFC',
        mutedTextHex: '#CBD5E1',
        dockBg: 'rgba(9, 15, 38, 0.92)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#040714',
        surfaceHex: '#080D1F',
        surfaceHoverHex: '#111A38',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#60A5FA',
        accentHoverHex: '#3B82F6',
        secondaryHex: '#C4B5FD',
        glowHex: '#818CF8',
        headerGlow: 'rgba(129, 140, 248, 0.13)',
        textHex: '#F8FAFC',
        mutedTextHex: '#CBD5E1',
        dockBg: 'rgba(4, 7, 20, 0.94)',
      },
      light: {
        bgHex: '#F3F6FF',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#E0E7FF',
        borderHex: '#CBD5E1',
        accentHex: '#2563EB',
        accentHoverHex: '#1D4ED8',
        secondaryHex: '#7C3AED',
        glowHex: '#60A5FA',
        headerGlow: 'rgba(96, 165, 250, 0.12)',
        textHex: '#070B18',
        mutedTextHex: '#475569',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#E0E7FF',
      },
    },
  },
  {
    id: 'sukuna_shrine',
    name: 'Sukuna Shrine',
    subtitle: 'Scorched basalt, vermilion & bone',
    bgHex: '#0B0504',
    sidebarHex: '#110806',
    surfaceHex: '#170B08',
    surfaceHoverHex: '#24120D',
    accentHex: '#EA580C',
    accentHoverHex: '#C2410C',
    secondaryHex: '#D6B89C',
    glowHex: '#FB923C',
    headerGlow: 'rgba(234, 88, 12, 0.18)',
    textHex: '#FFF7ED',
    swatchHexes: ['#0B0504', '#EA580C', '#D6B89C'],
    modePalettes: {
      slate: {
        bgHex: '#0B0504',
        sidebarHex: '#110806',
        surfaceHex: '#170B08',
        surfaceHoverHex: '#24120D',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#EA580C',
        accentHoverHex: '#C2410C',
        secondaryHex: '#D6B89C',
        glowHex: '#FB923C',
        headerGlow: 'rgba(234, 88, 12, 0.18)',
        textHex: '#FFF7ED',
        mutedTextHex: '#C9B8A8',
        dockBg: 'rgba(17, 8, 6, 0.92)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#070302',
        surfaceHex: '#0D0604',
        surfaceHoverHex: '#190C08',
        borderHex: 'rgba(255, 255, 255, 0.08)',
        accentHex: '#EA580C',
        accentHoverHex: '#C2410C',
        secondaryHex: '#D6B89C',
        glowHex: '#FB923C',
        headerGlow: 'rgba(234, 88, 12, 0.13)',
        textHex: '#FFF7ED',
        mutedTextHex: '#C9B8A8',
        dockBg: 'rgba(7, 3, 2, 0.94)',
      },
      light: {
        bgHex: '#FAF6F2',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#FFEDD5',
        borderHex: '#E7D5C5',
        accentHex: '#C2410C',
        accentHoverHex: '#9A3412',
        secondaryHex: '#785A44',
        glowHex: '#EA580C',
        headerGlow: 'rgba(234, 88, 12, 0.08)',
        textHex: '#2A1206',
        mutedTextHex: '#6E4E3A',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#FFEDD5',
      },
    },
  },
  {
    id: 'obsidian-noir',
    name: 'Primordial Noir',
    subtitle: 'Pure OLED black & cold platinum-silver',
    bgHex: '#000000',
    sidebarHex: '#040406',
    surfaceHex: '#08090C',
    surfaceHoverHex: '#111319',
    accentHex: '#F1F5F9',
    accentHoverHex: '#CBD5E1',
    secondaryHex: '#CBD5E1',
    glowHex: '#FFFFFF',
    headerGlow: 'rgba(241, 245, 249, 0.10)',
    textHex: '#F8FAFC',
    swatchHexes: ['#000000', '#F1F5F9', '#CBD5E1'],
    modePalettes: {
      slate: {
        bgHex: '#000000',
        sidebarHex: '#040406',
        surfaceHex: '#08090C',
        surfaceHoverHex: '#111319',
        borderHex: 'rgba(255, 255, 255, 0.09)',
        accentHex: '#F1F5F9',
        accentHoverHex: '#CBD5E1',
        secondaryHex: '#94A3B8',
        glowHex: '#FFFFFF',
        headerGlow: 'rgba(241, 245, 249, 0.10)',
        textHex: '#F8FAFC',
        mutedTextHex: '#94A3B8',
        dockBg: 'rgba(6, 7, 10, 0.95)',
        softBgHex: 'rgba(241, 245, 249, 0.12)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#020203',
        surfaceHex: '#06070A',
        surfaceHoverHex: '#0E1016',
        borderHex: 'rgba(255, 255, 255, 0.09)',
        accentHex: '#F1F5F9',
        accentHoverHex: '#CBD5E1',
        secondaryHex: '#CBD5E1',
        glowHex: '#FFFFFF',
        headerGlow: 'rgba(241, 245, 249, 0.08)',
        textHex: '#FFFFFF',
        mutedTextHex: '#94A3B8',
        dockBg: 'rgba(4, 5, 8, 0.96)',
        softBgHex: 'rgba(241, 245, 249, 0.12)',
      },
      light: {
        bgHex: '#F8FAFC',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#F1F5F9',
        borderHex: '#E2E8F0',
        accentHex: '#0F172A',
        accentHoverHex: '#1E293B',
        secondaryHex: '#475569',
        glowHex: '#334155',
        headerGlow: 'rgba(15, 23, 42, 0.06)',
        textHex: '#0F172A',
        mutedTextHex: '#475569',
        dockBg: 'rgba(255, 255, 255, 0.94)',
        softBgHex: 'rgba(15, 23, 42, 0.08)',
      },
    },
  },
];

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  neon_blue: 'shadow_monarch',
  violet: 'hollow_purple',
  cursed_sukuna: 'sun_breathing',
  midnight_fern: 'gear_5_dawn',
  emerald: 'zoro_enma',
  jade_pulse: 'zoro_enma',
  arctic_harbor: 'zoro_enma',
  aizen_eclipse: 'sukuna_shrine',
  astral_lavender: 'sukuna_shrine',
  lavender_fog: 'sukuna_shrine',
  gear_5: 'gear_5_dawn',
  gold: 'sun_breathing',
  sakura: 'obsidian-noir',
  obsidian_noir: 'obsidian-noir',
};

export function normalizeThemeId(id: string | undefined): ThemeId {
  if (!id) return 'crimson';
  if (id === 'custom') return 'custom';
  if (THEME_OPTIONS.some((t) => t.id === id)) return id as ThemeId;
  return LEGACY_THEME_MAP[id] || 'crimson';
}

export function getThemeMeta(id: ThemeId): ThemeOption {
  const normalized = normalizeThemeId(id);
  return THEME_OPTIONS.find((t) => t.id === normalized) ?? THEME_OPTIONS[0];
}

function parseHexChannels(hex: string): {r: number; g: number; b: number} {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return {
    r: Number.isFinite(r) ? r : 225,
    g: Number.isFinite(g) ? g : 29,
    b: Number.isFinite(b) ? b : 72,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const {r, g, b} = parseHexChannels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function hexToRgbTriplet(hex: string): string {
  const {r, g, b} = parseHexChannels(hex);
  return `${r}, ${g}, ${b}`;
}

export function applyThemeToDocument(
  themeId: ThemeId,
  bgMode: BgMode,
  customHex?: CustomThemeHex,
  fontFamily: FontPreset = 'montserrat'
): void {
  const root = document.documentElement;
  const normalized = normalizeThemeId(themeId);
  root.dataset.theme = normalized;
  root.dataset.bgMode = bgMode;

  if (bgMode === 'light') {
    root.classList.remove('dark');
  } else {
    root.classList.add('dark');
  }

  const fontMeta = FONT_OPTIONS.find((f) => f.id === fontFamily) ?? FONT_OPTIONS[0];
  root.style.setProperty('--font-sans', fontMeta.stack);
  root.style.setProperty('--font-display', fontMeta.stack);

  const preset = getThemeMeta(normalized);
  const modePalette = normalized !== 'custom' ? preset.modePalettes?.[bgMode] : undefined;

  const isLight = bgMode === 'light';
  const isAmoled = bgMode === 'amoled';

  const accent =
    normalized === 'custom' && customHex?.accentColor
      ? customHex.accentColor
      : modePalette?.accentHex ?? preset.accentHex;
  const accentHover =
    normalized === 'custom' && customHex?.accentColor
      ? customHex.accentColor
      : modePalette?.accentHoverHex ?? preset.accentHoverHex;
  const glow =
    normalized === 'custom' && customHex?.accentGlow
      ? customHex.accentGlow
      : modePalette?.glowHex ?? preset.glowHex;
  const secondary = modePalette?.secondaryHex ?? preset.secondaryHex;

  const baseBg =
    modePalette?.bgHex ??
    (isLight
      ? '#F8FAFC'
      : isAmoled
      ? '#000000'
      : normalized === 'custom' && customHex?.bgPrimary
      ? customHex.bgPrimary
      : '#07080E');
  const sidebar =
    modePalette?.sidebarHex ?? (isLight ? '#FFFFFF' : isAmoled ? '#050507' : '#0B0C14');
  const surface =
    modePalette?.surfaceHex ?? (isLight ? '#FFFFFF' : isAmoled ? '#0A0A0C' : '#0F111C');
  const surfaceHover =
    modePalette?.surfaceHoverHex ?? (isLight ? '#F1F5F9' : isAmoled ? '#14151B' : '#181B2C');
  const borderCol =
    modePalette?.borderHex ?? (isLight ? '#E2E8F0' : 'rgba(255, 255, 255, 0.1)');
  const textCol = modePalette?.textHex ?? (isLight ? '#0F172A' : preset.textHex);
  const mutedTextCol = modePalette?.mutedTextHex ?? (isLight ? '#475569' : '#94A3B8');
  const dockBg =
    modePalette?.dockBg ??
    (isLight
      ? 'rgba(255, 255, 255, 0.90)'
      : isAmoled
      ? 'rgba(8, 9, 12, 0.92)'
      : 'rgba(11, 12, 20, 0.90)');
  const accentSoft = modePalette?.softBgHex ?? hexToRgba(accent, isLight ? 0.12 : 0.18);
  const headerGlow =
    modePalette?.headerGlow ??
    (normalized === 'custom'
      ? hexToRgba(accent, isLight ? 0.08 : isAmoled ? 0.12 : 0.16)
      : preset.headerGlow ?? hexToRgba(accent, isLight ? 0.08 : isAmoled ? 0.12 : 0.16));

  root.style.setProperty('--bg-primary', baseBg);
  root.style.setProperty('--bg-base', baseBg);
  root.style.setProperty('--rx-bg', baseBg);
  root.style.setProperty('--rx-sidebar', sidebar);
  root.style.setProperty('--rx-surface', surface);
  root.style.setProperty('--rx-surface-hover', surfaceHover);
  root.style.setProperty('--rx-border', borderCol);
  root.style.setProperty('--rx-text', textCol);
  root.style.setProperty('--rx-text-muted', mutedTextCol);
  root.style.setProperty('--rx-dock-bg', dockBg);
  root.style.setProperty('--rx-header-glow', headerGlow);
  root.style.setProperty('--accent-color', accent);
  root.style.setProperty('--accent-rgb', hexToRgbTriplet(accent));
  root.style.setProperty('--rx-accent', accent);
  root.style.setProperty('--rx-accent-hover', accentHover);
  root.style.setProperty('--accent-glow', glow);
  root.style.setProperty('--rx-accent-bright', isLight ? accent : glow);
  root.style.setProperty('--rx-accent-text', isLight ? accent : glow);
  root.style.setProperty('--rx-accent-soft', accentSoft);
  root.style.setProperty('--rx-accent-glow', hexToRgba(accent, 0.4));
  root.style.setProperty('--rx-glow', hexToRgba(accent, 0.36));
  root.style.setProperty('--rx-secondary', secondary);
  root.style.setProperty('--rx-secondary-soft', hexToRgba(secondary, isLight ? 0.12 : 0.18));
  root.style.setProperty('--rx-secondary-text', isLight ? secondary : textCol);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', baseBg);
  }
}

export function extractDominantHexFromImage(imageUrl: string): Promise<CustomThemeHex | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 24;
          canvas.height = 24;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, 24, 24);
          const data = ctx.getImageData(0, 0, 24, 24).data;
          let bestR = 225;
          let bestG = 29;
          let bestB = 72;
          let bestSat = -1;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const lum = (max + min) / 2;
            const sat = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255) || 1);
            if (lum > 45 && lum < 220 && sat > bestSat) {
              bestSat = sat;
              bestR = r;
              bestG = g;
              bestB = b;
            }
          }
          const toHex = (n: number) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0');
          const accentColor = `#${toHex(bestR)}${toHex(bestG)}${toHex(bestB)}`;
          const accentGlow = `#${toHex(bestR + 38)}${toHex(bestG + 38)}${toHex(bestB + 38)}`;
          resolve({
            bgPrimary: '#0F1115',
            accentColor,
            accentGlow,
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = imageUrl;
    } catch {
      resolve(null);
    }
  });
}

// Pure 10-Sequence Milestones (Sequence 9 -> Sequence 0, 1,000,000 XP pinnacle)
export {
  xpForNextLevel,
  getSequenceForLevel,
  getSequenceByNumber,
  getSequenceByXp,
  getNextSequenceByXp,
  getSequenceProgress,
  getCrossedSequences,
  formatSequenceLabel,
  formatSequenceBadge,
  SEQUENCE_TIERS,
};

export interface LevelMilestoneTitleMeta {
  minLevel: number;
  minXp: number;
  title: string;
  materialName: string;
  color: string;
  secondaryColor: string;
  sequenceNumber: number;
  sequenceLabel: string;
  shortSequenceLabel: string;
  fullLabel: string;
  compactBadge: string;
  maxLevel: number | null;
}

export const LEVEL_MILESTONE_TITLES: readonly LevelMilestoneTitleMeta[] = SEQUENCE_TIERS.map(
  (seq) => ({
    minLevel: seq.minLevel,
    minXp: seq.minXp,
    maxLevel: seq.maxLevel,
    title: seq.title,
    materialName: seq.materialName,
    color: seq.color,
    secondaryColor: seq.secondaryColor,
    sequenceNumber: seq.sequenceNumber,
    sequenceLabel: seq.label,
    shortSequenceLabel: seq.shortLabel,
    fullLabel: seq.fullLabel,
    compactBadge: seq.compactBadge,
  })
);

export function getLevelTitle(rankIndex: number): LevelMilestoneTitleMeta {
  const safe = Number.isFinite(rankIndex) ? Math.max(1, Math.min(10, Math.floor(rankIndex))) : 1;
  return LEVEL_MILESTONE_TITLES[safe - 1] ?? LEVEL_MILESTONE_TITLES[0];
}

export function getNextLevelMilestoneTitle(rankIndex: number): LevelMilestoneTitleMeta | null {
  const safe = Number.isFinite(rankIndex) ? Math.max(1, Math.min(10, Math.floor(rankIndex))) : 1;
  return LEVEL_MILESTONE_TITLES[safe] ?? null;
}

export function getStepXpForLevel(level: number): number {
  return getStepXpForLevelCurve(level);
}

export function getCumulativeXpForLevel(level: number): number {
  return getCumulativeXpForLevelCurve(level);
}

export function computeLifetimeLevel(lifetimeXP: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  stepXp: number;
  progressPct: number;
  sequenceNumber: number;
  sequenceLabel: string;
} {
  const res = computeProgressiveLevel(lifetimeXP);
  return {
    level: res.level,
    currentLevelXp: res.currentLevelXp,
    nextLevelXp: res.nextLevelXp,
    stepXp: res.stepXp,
    progressPct: res.progressPct,
    sequenceNumber: res.sequenceNumber,
    sequenceLabel: res.sequenceLabel,
  };
}

export function computeStreakMilestoneXp(dailyStreak: number): number {
  const safe = Math.max(0, Math.floor(dailyStreak));
  if (safe >= 5 && safe % 5 === 0) {
    return Math.min(75 * (safe / 5), 450);
  }
  return 0;
}

export function getNextStreakMilestone(dailyStreak: number): {
  nextMilestoneDay: number;
  nextMilestoneXp: number;
  daysRemaining: number;
} {
  const safe = Math.max(0, Math.floor(dailyStreak));
  const nextMilestoneDay = Math.max(5, (Math.floor(safe / 5) + 1) * 5);
  return {
    nextMilestoneDay,
    nextMilestoneXp: computeStreakMilestoneXp(nextMilestoneDay),
    daysRemaining: nextMilestoneDay - safe,
  };
}

export interface EffectiveXpInput {
  lifetimeXP?: number | null;
  xp?: number | null;
  episodesWatched?: number | null;
  episodesCount?: number | null;
  chaptersRead?: number | null;
  chaptersCount?: number | null;
  moviesWatched?: number | null;
  cinemaCount?: number | null;
  booksCount?: number | null;
  completedCount?: number | null;
  arenaXp?: number | null;
  animeXp?: number | null;
  mangaXp?: number | null;
  booksXp?: number | null;
  cinemaXp?: number | null;
}

export interface EffectiveXpResult {
  lifetimeXp: number;
  fallbackXp: number;
  usedFallback: boolean;
}

export function computeEffectiveXp(input?: EffectiveXpInput | null): EffectiveXpResult {
  const eps = Math.max(0, Math.floor(input?.episodesWatched ?? input?.episodesCount ?? 0));
  const ch = Math.max(0, Math.floor(input?.chaptersRead ?? input?.chaptersCount ?? 0));
  const mov = Math.max(0, Math.floor(input?.moviesWatched ?? input?.cinemaCount ?? 0));
  const books = Math.max(0, Math.floor(input?.booksCount ?? 0));
  const comp = Math.max(0, Math.floor(input?.completedCount ?? 0));
  const arena = Math.max(0, Math.floor(input?.arenaXp ?? 0));

  const storedCatSum =
    Math.max(0, Math.floor(input?.animeXp ?? 0)) +
    Math.max(0, Math.floor(input?.mangaXp ?? 0)) +
    Math.max(0, Math.floor(input?.booksXp ?? 0)) +
    Math.max(0, Math.floor(input?.cinemaXp ?? 0)) +
    arena;

  const nonBookOrMovieCompleted = Math.max(0, comp - books - mov);
  const statsFallback =
    eps * XP_PER_EPISODE +
    ch * XP_PER_CHAPTER +
    mov * XP_MOVIE_COMPLETION +
    books * XP_SERIES_COMPLETION +
    nonBookOrMovieCompleted * XP_SERIES_COMPLETION +
    arena;
  const fallbackXp = Math.max(statsFallback, storedCatSum);

  const storedLifetime = Math.max(0, Math.floor(input?.lifetimeXP ?? input?.xp ?? 0));
  const lifetimeXp = storedLifetime > 0 ? storedLifetime : fallbackXp;
  const usedFallback = storedLifetime <= 0 && fallbackXp > 0;

  return {
    lifetimeXp,
    fallbackXp,
    usedFallback,
  };
}

export async function checkForSwUpdate(): Promise<{
  status: 'update_available' | 'latest' | 'error';
  message: string;
}> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return {
      status: 'latest',
      message: `You are on the latest version (${APP_VERSION})`,
    };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      return {
        status: 'latest',
        message: `You are on the latest version (${APP_VERSION})`,
      };
    }
    await reg.update();
    if (reg.waiting || reg.installing) {
      return {
        status: 'update_available',
        message: 'Update available! Tap to reload',
      };
    }
    return {
      status: 'latest',
      message: `You are on the latest version (${APP_VERSION})`,
    };
  } catch {
    return {
      status: 'error',
      message: 'Unable to check for updates right now',
    };
  }
}

export interface InstalledAppInfo {
  version: string;
  build: string;
  isNativeAndroid: boolean;
}

export function normalizeVersionLabel(version: string): string {
  const clean = version.trim().replace(/^v/i, '');
  return clean ? `v${clean}` : APP_VERSION;
}

export async function getInstalledAppInfo(): Promise<InstalledAppInfo> {
  const isNativeAndroid =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  const normalizedBundleVersion = normalizeVersionLabel(APP_VERSION);
  if (isNativeAndroid) {
    try {
      const info = await CapApp.getInfo();
      const rawVersion = (info.version || '').trim();
      return {
        version: resolveInstalledSemver(rawVersion, normalizedBundleVersion, normalizedBundleVersion),
        build: String(info.build || '1'),
        isNativeAndroid: true,
      };
    } catch {
      return {
        version: normalizedBundleVersion,
        build: '1',
        isNativeAndroid: true,
      };
    }
  }
  return {
    version: normalizedBundleVersion,
    build: 'web',
    isNativeAndroid: false,
  };
}

export function compareSemver(latestTag: string, currentTag: string): number {
  const parse = (raw: string) => {
    const cleaned = raw.trim().replace(/^v/i, '').split('+')[0];
    const dashIdx = cleaned.indexOf('-');
    const coreStr = dashIdx >= 0 ? cleaned.slice(0, dashIdx) : cleaned;
    const preStr = dashIdx >= 0 ? cleaned.slice(dashIdx + 1) : '';
    const core = coreStr.split('.').map((n) => {
      const parsed = parseInt(n, 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    });
    const pre = preStr
      ? preStr.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part.toLowerCase()))
      : [];
    return {core, pre};
  };

  const a = parse(latestTag);
  const b = parse(currentTag);
  const len = Math.max(a.core.length, b.core.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = a.core[i] ?? 0;
    const vb = b.core[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }

  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;

  const preLen = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < preLen; i += 1) {
    const pa = a.pre[i];
    const pb = b.pre[i];
    if (pa === undefined) return -1;
    if (pb === undefined) return 1;
    if (pa === pb) continue;
    if (typeof pa === 'number' && typeof pb === 'number') {
      return pa > pb ? 1 : -1;
    }
    if (typeof pa === 'number') return -1;
    if (typeof pb === 'number') return 1;
    return pa > pb ? 1 : -1;
  }
  return 0;
}

interface RawGithubAsset {
  name?: string;
  browser_download_url?: string;
  content_type?: string;
  size?: number;
  state?: string;
}

export function selectApkAssetFromRelease(
  assets: RawGithubAsset[] | undefined
): GitHubReleaseAsset | null {
  if (!Array.isArray(assets) || assets.length === 0) return null;

  const candidates = assets
    .filter((asset) => {
      const url = (asset.browser_download_url || '').trim();
      const name = (asset.name || '').trim();
      const lowerName = name.toLowerCase();
      const lowerUrl = url.toLowerCase();
      const lowerType = (asset.content_type || '').toLowerCase();
      if (!url.startsWith('https://')) return false;
      if (asset.state && asset.state !== 'uploaded') return false;
      // Never pick ZIP archives or GitHub Actions run artifact links
      if (
        lowerName.endsWith('.zip') ||
        lowerName.endsWith('.tar.gz') ||
        lowerUrl.includes('/actions/runs/') ||
        lowerUrl.includes('/artifacts/')
      ) {
        return false;
      }
      return (
        lowerName.endsWith('.apk') ||
        lowerType === 'application/vnd.android.package-archive'
      );
    })
    .map((asset) => ({
      name: (asset.name || 'Ryuxy.apk').trim(),
      downloadUrl: (asset.browser_download_url || '').trim(),
      sizeBytes: typeof asset.size === 'number' ? asset.size : 0,
      contentType: asset.content_type || 'application/vnd.android.package-archive',
    }));

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const score = (item: GitHubReleaseAsset) => {
      const lower = item.name.toLowerCase();
      let s = 0;
      if (lower.includes('ryuxy')) s += 4;
      if (lower.includes('release')) s += 10;
      if (!lower.includes('debug')) s += 8;
      if (lower.includes('debug')) s -= 6;
      if (lower.includes('universal') || lower.includes('arm64')) s += 1;
      return s;
    };
    return score(b) - score(a);
  });

  return candidates[0];
}

const RELEASE_NOTES_FALLBACK =
  'Astral Emblem Showcase overhaul, per-rank & seasonal Android launcher icons, engraved prestige plaques, and faster watchlist sync.';

export function isCustomBase64Avatar(url?: string | null): boolean {
  return typeof url === 'string' && url.trim().toLowerCase().startsWith('data:image/');
}

export function resolveSafeMemberAvatar(
  memberUid: string | undefined | null,
  memberPhoto: string | undefined | null,
  currentUserUid: string | undefined | null,
  currentUserAvatar: string | undefined | null
): string {
  const cleanMemberPhoto = typeof memberPhoto === 'string' ? memberPhoto.trim() : '';
  const cleanCurrentAvatar =
    typeof currentUserAvatar === 'string' ? currentUserAvatar.trim() : '';
  if (memberUid && currentUserUid && memberUid === currentUserUid) {
    return cleanCurrentAvatar || cleanMemberPhoto;
  }
  if (!cleanMemberPhoto) return '';
  if (
    memberUid &&
    currentUserUid &&
    memberUid !== currentUserUid &&
    isCustomBase64Avatar(cleanCurrentAvatar) &&
    cleanMemberPhoto === cleanCurrentAvatar
  ) {
    return '';
  }
  return cleanMemberPhoto;
}

export function computeMinimumEarnedXpFromWatchlist(entries: WatchlistEntry[]): number {
  if (!Array.isArray(entries) || entries.length === 0) return 0;
  let total = 0;
  for (const entry of entries) {
    if (!entry) continue;
    const isBook = isBookMedia({id: entry.anilistId, type: entry.mediaType, format: entry.format});
    const isCinema =
      !isBook &&
      (isCinemaMedia({id: entry.anilistId, type: entry.mediaType}) || Boolean(entry.tmdbId));
    const isManga =
      !isBook &&
      !isCinema &&
      (entry.mediaType === 'MANGA' ||
        entry.format === 'MANGA' ||
        entry.format === 'NOVEL' ||
        entry.format === 'ONE_SHOT');
    const isMovie = entry.format === 'MOVIE';
    const eps = Math.max(0, Math.round(entry.episodesWatched || 0));
    const progressXp = isMovie ? 0 : eps * (isManga || isBook ? 35 : 40);
    const completed = Boolean(entry.completionXpAwarded || entry.status === 'completed');
    const completionXp = completed ? (isMovie ? 180 : 350) : 0;
    total += progressXp + completionXp;
  }
  return Math.min(100_000_000, Math.max(0, Math.round(total)));
}

const CODENAME_PREFIXES = [
  'Astral', 'Eclipse', 'Phantom', 'Zenith', 'Obsidian', 'Valkyrie',
  'Sovereign', 'Aether', 'Tempest', 'Void', 'Requiem', 'Luminous',
  'Domain', 'Nova', 'Solaris', 'Mirage', 'Titan', 'Crimson',
  'Celestial', 'Shadow', 'Monarch', 'Chrono', 'Vortex', 'Seraph',
  'Hollow', 'Abyssal', 'Kagura', 'Infinite', 'Azure', 'Arcane',
  'Ragnarok', 'Apex',
];

const CODENAME_SUFFIXES = [
  'Gate', 'Awakening', 'Ascension', 'Resonance', 'Overdrive', 'Sanctuary',
  'Synthesis', 'Vanguard', 'Nexus', 'Paradox', 'Singularity', 'Catalyst',
  'Dominion', 'Archive', 'Odyssey', 'Spire', 'Horizon', 'Pulse',
  'Chronicle', 'Bastion', 'Surge', 'Crest', 'Reverie', 'Convergence',
  'Covenant', 'Frontier', 'Genesis', 'Cataclysm', 'Aegis', 'Protocol',
  'Expanse', 'Oath',
];

export function getAnimeReleaseCodename(tagName?: string): string {
  const clean = normalizeVersionLabel(tagName || APP_VERSION).replace(/^v/i, '');
  const parts = clean
    .split(/[.\-_]/)
    .map((n) => parseInt(n, 10))
    .filter((n) => Number.isFinite(n) && n >= 0);
  const runIdx =
    parts.length > 0
      ? parts[parts.length - 1]
      : clean.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const prefix = CODENAME_PREFIXES[(runIdx * 7) % CODENAME_PREFIXES.length];
  const suffix =
    CODENAME_SUFFIXES[(runIdx * 13 + Math.floor(runIdx / CODENAME_PREFIXES.length)) % CODENAME_SUFFIXES.length];
  return `${prefix} ${suffix}`;
}

export interface StructuredReleaseNotes {
  codename: string;
  publishedLabel: string;
  whatsNew: string[];
  improvements: string[];
  bugFixes: string[];
  importantNotes: string[];
  rawClean: string;
}

export function sanitizeUpdateErrorMessage(
  rawMessage?: string,
  fallback: string = 'Unable to complete the update request right now.'
): string {
  if (!rawMessage || typeof rawMessage !== 'string') return fallback;
  const cleaned = rawMessage
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '')
    .replace(/https?:\/\/[^\s)\]]+/gi, '')
    .replace(/\bstrawhats197(?:-pixel)?\b/gi, '')
    .replace(/@[A-Za-z0-9_-]+/g, '')
    .replace(/\s+\b(?:from|for|at|to|in|on|by)\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[:\-–—\s]+$/, '')
    .trim();
  return cleaned || fallback;
}

const CONVENTIONAL_COMMIT_PREFIX_RE =
  /^(feat|fix|chore|refactor|docs|style|perf|ci|build|test|revert)(?:\([^)]+\))?(!)?:\s*/i;

function stripConventionalCommitPrefix(rawText: string): {
  clean: string;
  commitBucket: 'whatsNew' | 'bugFixes' | 'improvements' | null;
} {
  const trimmed = rawText.trim();
  const match = trimmed.match(CONVENTIONAL_COMMIT_PREFIX_RE);
  if (!match) {
    const capitalized = trimmed.replace(/^[a-z]/, (c) => c.toUpperCase());
    return {clean: capitalized, commitBucket: null};
  }

  const kind = match[1].toLowerCase();
  const commitBucket: 'whatsNew' | 'bugFixes' | 'improvements' =
    kind === 'feat'
      ? 'whatsNew'
      : kind === 'fix' || kind === 'revert'
      ? 'bugFixes'
      : 'improvements';

  const rest = trimmed
    .slice(match[0].length)
    .replace(/\s*\(#\d+\)\s*$/g, '')
    .replace(/\s*\[[0-9a-f]{7,40}\]\s*$/gi, '')
    .trim();

  const capitalized = rest.replace(/^[a-z]/, (c) => c.toUpperCase());
  return {clean: capitalized, commitBucket};
}

const INTERNAL_GOVERNANCE_NOTE_RE =
  /\b(?:system\s+console|staff\s+governance|sentinel\s+(?:admin|slot|assign|revoke)|monarch\s+(?:only|hierarchy|controls?|telemetry|admin)|display\s+name\s+reset|name\s+reset|account\s+deletion|role-gated|internal\s+role|moderation\s+(?:queue|panel|tool|action|console))\b/i;

export function sanitizeGithubReleaseNotes(rawBody?: string): string {
  if (!rawBody || typeof rawBody !== 'string') return '';

  const normalized = rawBody.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');

  const filteredLines: string[] = [];
  let skippingNewContributors = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    // Skip "New Contributors" section (always contains @username and PR URLs)
    if (/^#{1,6}\s*new contributors\b/i.test(trimmed)) {
      skippingNewContributors = true;
      continue;
    }
    if (skippingNewContributors) {
      if (/^#{1,6}\s+\S/.test(trimmed)) {
        skippingNewContributors = false;
      } else {
        continue;
      }
    }

    // Remove auto-generated Full Changelog / Compare lines
    if (
      /^\s*(?:[-*•]\s*)?(?:\*\*|__)?\s*full\s+changelog\s*(?:\*\*|__)?\s*:?/i.test(trimmed) ||
      /github\.com\/[^\s]+\/compare\//i.test(trimmed)
    ) {
      continue;
    }

    // Skip contributor intro bullets or internal governance/admin tooling references
    if (/made their first contribution/i.test(trimmed) || INTERNAL_GOVERNANCE_NOTE_RE.test(trimmed)) {
      continue;
    }

    let line = rawLine;

    // Strip markdown links: keep readable non-URL labels unless they expose PR/commit/user identifiers
    line = line.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/gi, (_match, label: string, url: string) => {
      const cleanLabel = label.trim();
      const lowerLabel = cleanLabel.toLowerCase();
      if (
        !cleanLabel ||
        /^https?:\/\//i.test(cleanLabel) ||
        /^#\d+$/.test(cleanLabel) ||
        /^[0-9a-f]{7,40}$/i.test(cleanLabel) ||
        lowerLabel.includes('github.com') ||
        lowerLabel.includes('strawhats197') ||
        url.toLowerCase().includes('/compare/')
      ) {
        return '';
      }
      return cleanLabel;
    });

    // Remove email addresses and personal GitHub handles/usernames
    line = line.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '');
    line = line.replace(/\s+by\s+@[\w.-]+(?:\s+in\s+https?:\/\/\S+)?/gi, '');
    line = line.replace(/\s+in\s+https?:\/\/(?:www\.)?github\.com\/\S+/gi, '');
    line = line.replace(/https?:\/\/(?:www\.|api\.)?(?:github\.com|githubusercontent\.com|github\.io)\S*/gi, '');
    line = line.replace(/https?:\/\/[^\s)\]]*strawhats197[^\s)\]]*/gi, '');
    line = line.replace(/@[A-Za-z0-9_-]+/g, '');
    line = line.replace(/\bstrawhats197(?:-pixel)?\b/gi, '');
    line = line.replace(/\(\s*(?:#\d+)?\s*\)/g, '');

    // Clean markdown formatting for crisp, readable text
    const isHeading = /^#{1,6}\s+/.test(line.trim());
    if (isHeading) {
      line = line.trim().replace(/^#{1,6}\s+/, '').replace(/\*\*|__/g, '').trim();
      if (!line || /^full\s+changelog$/i.test(line) || /^new\s+contributors$/i.test(line)) {
        continue;
      }
      filteredLines.push(`## ${line}`);
      continue;
    }

    const isBullet = /^\s*[-*•]\s+/.test(line);
    if (isBullet) {
      line = line.replace(/^\s*[-*•]\s+/, '').trim();
    } else {
      line = line.trim();
    }

    line = line
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\s*\(#\d+\)\s*$/g, '')
      .replace(/\s*\[[0-9a-f]{7,40}\]\s*$/gi, '')
      .replace(/\s+\b(?:in|by)\s*$/i, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,.;:!])/g, '$1')
      .trim();

    line = stripConventionalCommitPrefix(line).clean;

    if (!line || /^[:\-–—•*]+$/.test(line)) {
      if (!isBullet && filteredLines.length > 0 && filteredLines[filteredLines.length - 1] !== '') {
        filteredLines.push('');
      }
      continue;
    }

    filteredLines.push(isBullet ? `• ${line}` : line);
  }

  // Drop headings that ended up with no content underneath them
  const resultLines: string[] = [];
  for (let i = 0; i < filteredLines.length; i += 1) {
    const current = filteredLines[i];
    if (current.startsWith('## ')) {
      const hasContentAfter = filteredLines.slice(i + 1).some((next) => next.trim().length > 0 && !next.startsWith('## '));
      if (!hasContentAfter) continue;
    }
    resultLines.push(current);
  }

  return resultLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const CURATED_RELEASE_HIGHLIGHTS: Array<{
  bucket: 'whatsNew' | 'improvements' | 'bugFixes';
  text: string;
  keywords: string[];
}> = [
  {
    bucket: 'whatsNew',
    text: '9-Emblem Astral Rank Showcase & Interactive 3D Coverflow Gallery',
    keywords: ['coverflow', 'emblem', 'crest', 'rank showcase'],
  },
  {
    bucket: 'whatsNew',
    text: 'Engraved Cosmic Glass Prestige Plaques & Animated Crest Ceremonies',
    keywords: ['prestige plaque', 'assembly', 'ceremony', 'engraved'],
  },
  {
    bucket: 'whatsNew',
    text: 'Per-Rank & Seasonal Dynamic Android Launcher Icons',
    keywords: ['app icon', 'launcher icon', 'winter solstice', 'obsidian noir'],
  },
  {
    bucket: 'improvements',
    text: 'Multi-Source Cinema & Anime Artwork + Faster Watchlist Sync',
    keywords: ['artwork', 'poster', 'backdrop', 'watchlist sync', 'astral xp'],
  },
];

export function parseStructuredReleaseNotes(
  rawBody?: string,
  tagName?: string,
  publishedAt?: string
): StructuredReleaseNotes {
  const codename = getAnimeReleaseCodename(tagName);
  let publishedLabel = '';
  if (publishedAt) {
    const dt = new Date(publishedAt);
    if (!Number.isNaN(dt.getTime())) {
      publishedLabel = dt.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }

  // Preserve conventional commit type hints before prefix stripping
  const commitHintMap = new Map<string, 'whatsNew' | 'bugFixes' | 'improvements'>();
  if (rawBody && typeof rawBody === 'string') {
    for (const rawLine of rawBody.replace(/\r\n?/g, '\n').split('\n')) {
      const candidate = rawLine.trim().replace(/^[-*•]\s+/, '').trim();
      const {clean, commitBucket} = stripConventionalCommitPrefix(candidate);
      if (commitBucket && clean) {
        const sanitizedKey = sanitizeGithubReleaseNotes(clean)
          .replace(/^•\s*/, '')
          .trim()
          .toLowerCase();
        if (sanitizedKey) {
          commitHintMap.set(sanitizedKey, commitBucket);
        }
      }
    }
  }

  const sanitized = sanitizeGithubReleaseNotes(rawBody);
  const whatsNew: string[] = [];
  const improvements: string[] = [];
  const bugFixes: string[] = [];
  const importantNotes: string[] = [];

  type BucketKey = 'whatsNew' | 'improvements' | 'bugFixes' | 'importantNotes' | 'auto';
  let activeBucket: BucketKey = 'auto';

  const classifyLine = (text: string, bucket: BucketKey) => {
    const {clean, commitBucket} = stripConventionalCommitPrefix(text.replace(/^•\s*/, ''));
    if (!clean) return;
    if (/^(?:what['’]s new in ryuxy|release notes|codename\s*:)/i.test(clean)) return;

    if (bucket === 'whatsNew') {
      whatsNew.push(clean);
      return;
    }
    if (bucket === 'improvements') {
      improvements.push(clean);
      return;
    }
    if (bucket === 'bugFixes') {
      bugFixes.push(clean);
      return;
    }
    if (bucket === 'importantNotes') {
      importantNotes.push(clean);
      return;
    }

    const hintedBucket = commitBucket ?? commitHintMap.get(clean.toLowerCase()) ?? null;
    if (hintedBucket === 'whatsNew') {
      whatsNew.push(clean);
      return;
    }
    if (hintedBucket === 'bugFixes') {
      bugFixes.push(clean);
      return;
    }
    if (hintedBucket === 'improvements') {
      improvements.push(clean);
      return;
    }

    const lower = clean.toLowerCase();
    if (/\b(fix|fixed|bug|crash|error|permission|prevent|resolve|resolved|repair|dedup|duplicate)\b/.test(lower)) {
      bugFixes.push(clean);
    } else if (/\b(note|important|breaking|require|backup|security|privacy)\b/.test(lower)) {
      importantNotes.push(clean);
    } else if (/\b(add|added|new|introduce|upgrade|wrapped|card|feature|support|structured|player|launcher)\b/.test(lower)) {
      whatsNew.push(clean);
    } else {
      improvements.push(clean);
    }
  };

  for (const rawLine of sanitized.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('## ')) {
      const heading = line.slice(3).trim().toLowerCase();
      if (heading.includes('new') || heading.includes('feature')) activeBucket = 'whatsNew';
      else if (heading.includes('fix') || heading.includes('bug')) activeBucket = 'bugFixes';
      else if (heading.includes('note') || heading.includes('important') || heading.includes('notice'))
        activeBucket = 'importantNotes';
      else if (heading.includes('improve') || heading.includes('polish') || heading.includes('change'))
        activeBucket = 'improvements';
      else activeBucket = 'auto';
      continue;
    }
    classifyLine(line, activeBucket);
  }

  const dedupe = (arr: string[]) => Array.from(new Set(arr)).slice(0, 8);
  const finalNew = dedupe(whatsNew);
  const finalImp = dedupe(improvements);
  const finalFix = dedupe(bugFixes);
  const finalNotes = dedupe(importantNotes);

  const meaningfulCount = finalNew.length + finalImp.length + finalFix.length + finalNotes.length;
  const plainSanitizedLength = sanitized.replace(/^##\s+/gm, '').trim().length;
  const isMinimalReleaseBody =
    meaningfulCount <= 1 || (meaningfulCount === 2 && plainSanitizedLength < 70);

  if (isMinimalReleaseBody) {
    const existingLower = [...finalNew, ...finalImp, ...finalFix, ...finalNotes].map((line) =>
      line.toLowerCase()
    );
    for (const highlight of CURATED_RELEASE_HIGHLIGHTS) {
      const alreadyCovered = existingLower.some(
        (existing) =>
          existing === highlight.text.toLowerCase() ||
          highlight.keywords.some((kw) => existing.includes(kw))
      );
      if (alreadyCovered) continue;
      if (highlight.bucket === 'whatsNew') {
        finalNew.push(highlight.text);
      } else if (highlight.bucket === 'bugFixes') {
        finalFix.push(highlight.text);
      } else {
        finalImp.push(highlight.text);
      }
      existingLower.push(highlight.text.toLowerCase());
    }
  }

  return {
    codename,
    publishedLabel,
    whatsNew: dedupe(finalNew),
    improvements: dedupe(finalImp),
    bugFixes: dedupe(finalFix),
    importantNotes: dedupe(finalNotes),
    rawClean: sanitized.replace(/^##\s+/gm, '') || RELEASE_NOTES_FALLBACK,
  };
}

export function getReadableReleaseNotes(rawBody?: string): string {
  const sanitized = sanitizeGithubReleaseNotes(rawBody).replace(/^##\s+/gm, '').trim();
  return sanitized || RELEASE_NOTES_FALLBACK;
}

interface RawGithubRelease {
  tag_name?: string;
  name?: string;
  html_url?: string;
  published_at?: string;
  created_at?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: RawGithubAsset[];
}

interface RawLatestManifest {
  version?: string;
  tag_name?: string;
  name?: string;
  notes?: string;
  body?: string;
  publishedAt?: string;
  published_at?: string;
  apkUrl?: string;
  sizeBytes?: number;
  sha256?: string;
}

async function fetchLatestManifestFromCdn(
  cleanRepo: string,
  installedVersion: string
): Promise<GitHubReleaseInfo | null> {
  const cdnUrl = `https://raw.githubusercontent.com/${cleanRepo}/main/latest.json?_=${Date.now()}`;
  let manifestPayload: unknown = null;

  if (Capacitor.isNativePlatform()) {
    try {
      const nativeRes = await CapacitorHttp.get({
        url: cdnUrl,
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
        },
        connectTimeout: 10000,
        readTimeout: 10000,
      });
      if (nativeRes.status >= 200 && nativeRes.status < 300) {
        if (typeof nativeRes.data === 'string') {
          manifestPayload = JSON.parse(nativeRes.data);
        } else {
          manifestPayload = nativeRes.data;
        }
      }
    } catch {
      manifestPayload = null;
    }
  }

  if (!manifestPayload || typeof manifestPayload !== 'object') {
    try {
      const res = await fetch(cdnUrl, {
        cache: 'no-store',
        headers: {Accept: 'application/json'},
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        manifestPayload = await res.json();
      }
    } catch {
      manifestPayload = null;
    }
  }

  if (!manifestPayload || typeof manifestPayload !== 'object' || Array.isArray(manifestPayload)) {
    return null;
  }

  const raw = manifestPayload as RawLatestManifest;
  const rawVer = (raw.version || raw.tag_name || '').trim();
  if (!rawVer) return null;

  const tagName = normalizeVersionLabel(rawVer);
  const rawApkUrl = (raw.apkUrl || '').trim();
  const rawSha256 = typeof raw.sha256 === 'string' ? raw.sha256.trim().toLowerCase() : '';
  const validSha256 = /^[0-9a-f]{64}$/.test(rawSha256) ? rawSha256 : undefined;
  const apkAsset: GitHubReleaseAsset | null =
    rawApkUrl.startsWith('https://') && !rawApkUrl.toLowerCase().endsWith('.zip')
      ? {
          name: rawApkUrl.split('/').pop()?.split('?')[0] || 'Ryuxy-debug.apk',
          downloadUrl: rawApkUrl,
          sizeBytes: typeof raw.sizeBytes === 'number' && raw.sizeBytes > 0 ? raw.sizeBytes : 0,
          contentType: 'application/vnd.android.package-archive',
          ...(validSha256 ? {sha256: validSha256} : {}),
        }
      : null;

  const cleanName = sanitizeUpdateErrorMessage(raw.name || tagName, tagName);
  const cleanBody = sanitizeGithubReleaseNotes(raw.notes ?? raw.body);

  return {
    tagName,
    name: cleanName,
    htmlUrl: RYUXY_WEBSITE_URL,
    publishedAt: raw.publishedAt || raw.published_at || '',
    body: cleanBody,
    hasUpdate: compareSemver(tagName, installedVersion) > 0,
    installedVersion,
    apkAsset,
    noPublishedRelease: false,
  };
}

export async function fetchLatestGithubRelease(
  repo: string = GITHUB_RELEASE_REPO,
  installedVersionOverride?: string
): Promise<GitHubReleaseInfo> {
  const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(cleanRepo)) {
    throw new Error('Release repository configuration is invalid.');
  }

  const installedVersion =
    installedVersionOverride?.trim() || (await getInstalledAppInfo()).version;

  // 1. Primary path: GitHub CDN raw latest.json (zero API rate-limit or 403 User-Agent blocks)
  const cdnRelease = await fetchLatestManifestFromCdn(cleanRepo, installedVersion);
  if (cdnRelease) {
    return cdnRelease;
  }

  // 2. Fallback: GitHub REST API with explicit Accept + User-Agent headers
  const url = `https://api.github.com/repos/${cleanRepo}/releases?per_page=5&_=${Date.now()}`;
  const githubApiHeaders = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Ryuxy-Android-App',
  };
  let status = 0;
  let payload: unknown = null;

  if (Capacitor.isNativePlatform()) {
    try {
      const nativeRes = await CapacitorHttp.get({
        url,
        headers: {
          ...githubApiHeaders,
          'Cache-Control': 'no-cache',
        },
        connectTimeout: 12000,
        readTimeout: 12000,
      });
      status = nativeRes.status;
      if (typeof nativeRes.data === 'string') {
        try {
          payload = JSON.parse(nativeRes.data);
        } catch {
          payload = null;
        }
      } else {
        payload = nativeRes.data;
      }
    } catch {
      status = 0;
      payload = null;
    }
  }

  if (!status || status >= 500 || (status >= 200 && status < 300 && !payload)) {
    const res = await fetch(url, {
      cache: 'no-store',
      headers: githubApiHeaders,
      signal: AbortSignal.timeout(12000),
    });
    status = res.status;
    if (res.ok) {
      payload = await res.json();
    }
  }

  if (status === 404) {
    return {
      tagName: installedVersion,
      name: installedVersion,
      htmlUrl: RYUXY_WEBSITE_URL,
      publishedAt: '',
      body: '',
      hasUpdate: false,
      installedVersion,
      apkAsset: null,
      noPublishedRelease: true,
    };
  }
  if (status === 403 || status === 429) {
    // 3. Emergency fallback when latest.json isn't pushed yet & api.github.com is rate-limited:
    // Read github.com/{repo}/releases.atom (exempt from REST API 60/hr limit)
    const atomUrl = `https://github.com/${cleanRepo}/releases.atom?_=${Date.now()}`;
    let atomXml = '';
    if (Capacitor.isNativePlatform()) {
      try {
        const atomNative = await CapacitorHttp.get({
          url: atomUrl,
          headers: {Accept: 'application/atom+xml,application/xml,text/xml'},
          connectTimeout: 10000,
          readTimeout: 10000,
        });
        if (atomNative.status >= 200 && atomNative.status < 300 && typeof atomNative.data === 'string') {
          atomXml = atomNative.data;
        }
      } catch {
        atomXml = '';
      }
    }
    if (!atomXml) {
      try {
        const atomRes = await fetch(atomUrl, {
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        if (atomRes.ok) atomXml = await atomRes.text();
      } catch {
        atomXml = '';
      }
    }
    if (atomXml && atomXml.includes('<entry>')) {
      const entryMatch = atomXml.match(/<entry>([\s\S]*?)<\/entry>/i);
      const entryXml = entryMatch ? entryMatch[1] : '';
      const idMatch = entryXml.match(/<id>[^<]*\/([^/<]+)<\/id>/i);
      const titleMatch = entryXml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const updatedMatch = entryXml.match(/<updated>([\s\S]*?)<\/updated>/i);
      const tagRaw = (idMatch?.[1] || '').trim();
      if (tagRaw) {
        const tagName = normalizeVersionLabel(tagRaw);
        const cleanTitle = (titleMatch?.[1] || tagName)
          .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
          .replace(/<[^>]+>/g, '')
          .trim();
        return {
          tagName,
          name: sanitizeUpdateErrorMessage(cleanTitle || tagName, tagName),
          htmlUrl: RYUXY_WEBSITE_URL,
          publishedAt: (updatedMatch?.[1] || '').trim(),
          body: '',
          hasUpdate: compareSemver(tagName, installedVersion) > 0,
          installedVersion,
          apkAsset: {
            name: 'Ryuxy-debug.apk',
            downloadUrl: `https://github.com/${cleanRepo}/releases/download/${encodeURIComponent(tagName)}/Ryuxy-debug.apk`,
            sizeBytes: 0,
            contentType: 'application/vnd.android.package-archive',
          },
          noPublishedRelease: false,
        };
      }
    }
  }
  if (status < 200 || status >= 300) {
    throw new Error(`Update check failed (${status || 'network'}).`);
  }

  const rawList: RawGithubRelease[] = Array.isArray(payload)
    ? (payload as RawGithubRelease[])
    : payload && typeof payload === 'object'
    ? [payload as RawGithubRelease]
    : [];

  const nonDraftReleases = rawList.filter((item) => Boolean(item) && !item.draft);
  if (nonDraftReleases.length === 0) {
    return {
      tagName: installedVersion,
      name: installedVersion,
      htmlUrl: RYUXY_WEBSITE_URL,
      publishedAt: '',
      body: '',
      hasUpdate: false,
      installedVersion,
      apkAsset: null,
      noPublishedRelease: true,
    };
  }

  nonDraftReleases.sort((a, b) => {
    const verDiff = compareSemver(
      normalizeVersionLabel(b.tag_name || b.name || '0.0.0'),
      normalizeVersionLabel(a.tag_name || a.name || '0.0.0')
    );
    if (verDiff !== 0) return verDiff;
    const dateB = Date.parse(b.published_at || b.created_at || '') || 0;
    const dateA = Date.parse(a.published_at || a.created_at || '') || 0;
    return dateB - dateA;
  });

  const data = nonDraftReleases[0];
  const tagName = normalizeVersionLabel(data.tag_name || data.name || '0.0.0');
  const apkAsset = selectApkAssetFromRelease(data.assets);
  const cleanName = sanitizeUpdateErrorMessage(data.name || tagName, tagName);
  const cleanBody = sanitizeGithubReleaseNotes(data.body);

  return {
    tagName,
    name: cleanName,
    htmlUrl: RYUXY_WEBSITE_URL,
    publishedAt: data.published_at || data.created_at || '',
    body: cleanBody,
    hasUpdate: compareSemver(tagName, installedVersion) > 0,
    installedVersion,
    apkAsset,
    noPublishedRelease: false,
  };
}

const DISMISSED_UPDATE_TAG_KEY = 'ryuxy_dismissed_update_tag';
export const SKIPPED_VERSION_KEY = 'ryuxy_skipped_version';

export function isReleaseDismissed(tagName: string): boolean {
  try {
    const saved = localStorage.getItem(DISMISSED_UPDATE_TAG_KEY);
    return Boolean(saved && normalizeVersionLabel(saved) === normalizeVersionLabel(tagName));
  } catch {
    return false;
  }
}

export function dismissReleaseTag(tagName: string): void {
  try {
    localStorage.setItem(DISMISSED_UPDATE_TAG_KEY, normalizeVersionLabel(tagName));
  } catch {
    // ignore storage errors
  }
}

export function clearDismissedReleaseTag(): void {
  try {
    localStorage.removeItem(DISMISSED_UPDATE_TAG_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getSkippedVersionTag(): string {
  try {
    return localStorage.getItem(SKIPPED_VERSION_KEY) || '';
  } catch {
    return '';
  }
}

export function isVersionSkipped(tagName: string): boolean {
  try {
    const saved = localStorage.getItem(SKIPPED_VERSION_KEY);
    return Boolean(saved && normalizeVersionLabel(saved) === normalizeVersionLabel(tagName));
  } catch {
    return false;
  }
}

export function skipVersionTag(tagName: string): void {
  try {
    localStorage.setItem(SKIPPED_VERSION_KEY, normalizeVersionLabel(tagName));
  } catch {
    // ignore storage errors
  }
}

export function clearSkippedVersionTag(): void {
  try {
    localStorage.removeItem(SKIPPED_VERSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export interface ApkDownloadProgressEvent {
  percent: number;
  bytesDownloaded: number;
  totalBytes: number;
}

export interface ApkDownloadResult {
  filePath: string;
  fileName: string;
  bytesDownloaded: number;
}

export interface RyuxyUpdaterPluginInterface {
  downloadApk(options: {
    url: string;
    fallbackUrl?: string;
    fileName: string;
    expectedSize?: number;
    expectedSha256?: string;
  }): Promise<ApkDownloadResult>;
  canRequestPackageInstalls(): Promise<{granted: boolean}>;
  openInstallPermissionSettings(): Promise<{granted: boolean}>;
  installApk(options: {filePath: string}): Promise<{
    started: boolean;
    needsPermission: boolean;
  }>;
  refreshWidgets(): Promise<{refreshed: boolean}>;
  launchVideoIntent(options: {
    url: string;
    mimeType?: string;
    packageName?: string;
    fallbackPackageName?: string;
    title?: string;
    referer?: string;
    userAgent?: string;
  }): Promise<{launched: boolean; packageUsed?: string}>;
  addListener(
    eventName: 'apkDownloadProgress',
    listenerFunc: (event: ApkDownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

export const RyuxyUpdater = registerPlugin<RyuxyUpdaterPluginInterface>('RyuxyUpdater');

export function isNativeAndroidUpdaterAvailable(): boolean {
  return (
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === 'android' &&
    Capacitor.isPluginAvailable('RyuxyUpdater')
  );
}

export interface AIRecommendation {
  title: string;
  originOrFormat: string;
  matchScore: number;
  reason: string;
}

function parseJsonFromAiText<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned || '{}') as T;
}

function resolveOpenAiEndpoint(provider: 'openrouter' | 'custom', baseUrl?: string): string {
  if (provider === 'openrouter') {
    return 'https://openrouter.ai/api/v1/chat/completions';
  }
  const clean = (baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(clean)) {
    throw new Error('Custom AI Base URL must start with https:// or http://');
  }
  return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
}

export interface RaphaelHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

function shouldRetryDirectGeminiFallback(status: number, message?: string): boolean {
  if (status === 401 || status === 403 || status === 429) return false;
  const msg = (message || '').toLowerCase();
  if (msg.includes('api key') || msg.includes('quota') || msg.includes('permission')) return false;
  return status === 404 || status === 400 || msg.includes('not found') || msg.includes('not supported') || msg.includes('model');
}

async function callDirectGeminiJson<T>(
  apiKey: string,
  prompt: string,
  timeoutMs = 15000,
  model = GEMINI_MODEL,
  history?: RaphaelHistoryTurn[]
): Promise<T> {
  const historyContents = (history ?? []).slice(-12).map((h) => ({
    role: h.role,
    parts: [{text: h.text.slice(0, 1200)}],
  }));
  const candidates = getGeminiFallbackCandidates(model);
  let lastMsg = '';
  for (let i = 0; i < candidates.length; i++) {
    const cleanModel = candidates[i];
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cleanModel
    )}:generateContent`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify({
        contents: [...historyContents, {role: 'user', parts: [{text: prompt}]}],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.7,
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const json = (await res.json()) as {
      candidates?: {content?: {parts?: {text?: string}[]}}[];
      error?: {message?: string};
    };
    if (res.ok) {
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      return parseJsonFromAiText<T>(rawText);
    }
    lastMsg = json.error?.message || `Gemini API returned ${res.status}`;
    if (i === candidates.length - 1 || !shouldRetryDirectGeminiFallback(res.status, lastMsg)) {
      throw new Error(lastMsg);
    }
  }
  throw new Error(lastMsg || 'Gemini API request failed');
}

async function callDirectAiJson<T>(
  cfg: AIKeyConfig,
  prompt: string,
  timeoutMs = 18000,
  imageBase64?: string,
  imageMimeType = 'image/jpeg',
  history?: RaphaelHistoryTurn[]
): Promise<T> {
  const apiKey = (cfg.apiKey || '').trim();
  const provider = detectAiProviderFromKey(apiKey, cfg.provider);
  const model = resolveAiModelName(cfg);

  if (provider === 'gemini' && !imageBase64) {
    return callDirectGeminiJson<T>(apiKey, prompt, timeoutMs, model, history);
  }

  if (provider === 'gemini') {
    const historyContents = (history ?? []).slice(-12).map((h) => ({
      role: h.role,
      parts: [{text: h.text.slice(0, 1200)}],
    }));
    const candidates = getGeminiFallbackCandidates(model);
    let lastMsg = '';
    for (let i = 0; i < candidates.length; i++) {
      const cleanModel = candidates[i];
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cleanModel
      )}:generateContent`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey.trim(),
        },
        body: JSON.stringify({
          contents: [
            ...historyContents,
            {
              role: 'user',
              parts: [
                {text: prompt},
                {
                  inlineData: {
                    data: (imageBase64 || '').replace(/^data:image\/[a-zA-Z+]+;base64,/, ''),
                    mimeType: imageMimeType,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.65,
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const json = (await res.json()) as {
        candidates?: {content?: {parts?: {text?: string}[]}}[];
        error?: {message?: string};
      };
      if (res.ok) {
        return parseJsonFromAiText<T>(json.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
      }
      lastMsg = json.error?.message || `Gemini API returned ${res.status}`;
      if (i === candidates.length - 1 || !shouldRetryDirectGeminiFallback(res.status, lastMsg)) {
        throw new Error(lastMsg);
      }
    }
    throw new Error(lastMsg || 'Gemini API request failed');
  }

  const endpoint = resolveOpenAiEndpoint(provider, cfg.baseUrl);
  const userContent: unknown = imageBase64
    ? [
        {type: 'text', text: prompt},
        {
          type: 'image_url',
          image_url: {
            url: imageBase64.startsWith('data:')
              ? imageBase64
              : `data:${imageMimeType};base64,${imageBase64}`,
          },
        },
      ]
    : prompt;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = typeof window !== 'undefined' ? window.location.origin : 'https://ryuxy.app';
    headers['X-Title'] = 'Ryuxy';
  }

  const historyMessages = (history ?? []).slice(-12).map((h) => ({
    role: h.role === 'model' ? 'assistant' : 'user',
    content: h.text.slice(0, 1200),
  }));

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: 'You always respond with valid strict JSON matching the requested schema. No markdown fences.',
        },
        ...historyMessages,
        {role: 'user', content: userContent},
      ],
      temperature: 0.65,
      response_format: {type: 'json_object'},
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = (await res.json()) as {
    choices?: {message?: {content?: string}}[];
    error?: {message?: string};
  };
  if (!res.ok) {
    throw new Error(json.error?.message || `${AI_PROVIDER_CONFIGS[provider].label} returned ${res.status}`);
  }
  const content = json.choices?.[0]?.message?.content || '{}';
  return parseJsonFromAiText<T>(content);
}

export async function testAiApiKey(
  input: string | AIKeyConfig
): Promise<{ok: boolean; reply?: string; error?: string; provider?: Exclude<AIProviderId, 'auto'>}> {
  const cfg: AIKeyConfig = typeof input === 'string' ? {apiKey: input} : input;
  const trimmed = (cfg.apiKey || '').trim();
  const provider = detectAiProviderFromKey(trimmed, cfg.provider);
  const model = resolveAiModelName(cfg);

  if (trimmed) {
    try {
      if (provider === 'gemini') {
        const candidates = getGeminiFallbackCandidates(model);
        let lastErrMsg = '';
        for (let i = 0; i < candidates.length; i++) {
          const cleanModel = candidates[i];
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            cleanModel
          )}:generateContent`;
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': trimmed,
            },
            body: JSON.stringify({contents: [{parts: [{text: 'Reply with OK in 1 word.'}]}]}),
            signal: AbortSignal.timeout(12000),
          });
          const json = (await res.json()) as {
            candidates?: {content?: {parts?: {text?: string}[]}}[];
            error?: {message?: string};
          };
          if (res.ok) {
            const reply = (json.candidates?.[0]?.content?.parts?.[0]?.text || 'OK').trim();
            return {ok: true, reply, provider};
          }
          lastErrMsg = json.error?.message || `Gemini returned ${res.status}`;
          if (i === candidates.length - 1 || !shouldRetryDirectGeminiFallback(res.status, lastErrMsg)) {
            return {ok: false, error: lastErrMsg, provider};
          }
        }
        return {ok: false, error: lastErrMsg || 'Gemini test failed', provider};
      }

      const endpoint = resolveOpenAiEndpoint(provider, cfg.baseUrl);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmed}`,
      };
      if (provider === 'openrouter') {
        headers['HTTP-Referer'] = typeof window !== 'undefined' ? window.location.origin : 'https://ryuxy.app';
        headers['X-Title'] = 'Ryuxy';
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: [{role: 'user', content: 'Reply with OK in 1 word.'}],
          max_tokens: 16,
        }),
        signal: AbortSignal.timeout(12000),
      });
      const json = (await res.json()) as {
        choices?: {message?: {content?: string}}[];
        error?: {message?: string};
      };
      if (!res.ok) {
        return {
          ok: false,
          error: json.error?.message || `${AI_PROVIDER_CONFIGS[provider].label} returned ${res.status}`,
          provider,
        };
      }
      const reply = (json.choices?.[0]?.message?.content || 'OK').trim();
      return {ok: true, reply, provider};
    } catch (err) {
      return {
        ok: false,
        provider,
        error:
          err instanceof Error
            ? err.message
            : `Unable to reach ${AI_PROVIDER_CONFIGS[provider].label}.`,
      };
    }
  }

  try {
    return await fetchJsonWithWakeRetry<{ok: boolean; reply?: string; error?: string}>('/api/ai/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildAiHeaders(cfg),
      },
      body: JSON.stringify({}),
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach AI server.',
    };
  }
}

export async function fetchAiRecommendations(params: {
  mood: string;
  mediaType: MediaType;
  watchlist: WatchlistEntry[];
  apiKey?: string;
  aiProvider?: AIProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
  onStatusChange?: (msg: string) => void;
}): Promise<AIRecommendation[]> {
  const aiCfg: AIKeyConfig = {
    apiKey: params.apiKey,
    provider: params.aiProvider,
    model: params.aiModel,
    baseUrl: params.aiBaseUrl,
  };
  const localKey = params.apiKey?.trim() || '';
  const provider = detectAiProviderFromKey(localKey, params.aiProvider);
  const historyText = params.watchlist
    .slice(0, 15)
    .map((w) => `- ${w.title} (${w.format}, ${w.status}${w.rating ? `, ${w.rating}/10` : ''})`)
    .join('\n');

  const categoryLabel =
    params.mediaType === 'MANGA'
      ? 'manga, manhwa, and manhua'
      : params.mediaType === 'CINEMA'
      ? 'movies, TV series, web series, and K-dramas'
      : 'anime series or movies';

  // Fast direct client execution whenever user provides their own AI key
  if (localKey) {
    params.onStatusChange?.(`Generating tailored picks with ${AI_PROVIDER_CONFIGS[provider].label}...`);
    const prompt = [
      `Recommend 5 ${categoryLabel} titles as strict JSON.`,
      `Schema: { "recommendations": [{ "title": string, "originOrFormat": string, "matchScore": integer (70-99), "reason": string }] }`,
      `Do NOT recommend titles already in the user's list if avoidable.`,
      `User mood/request: ${params.mood || 'Top hidden gems with unforgettable pacing'}`,
      `User list:\n${historyText || 'None yet'}`,
    ].join('\n\n');

    const parsed = await callDirectAiJson<{recommendations?: AIRecommendation[]}>(aiCfg, prompt, 18000);
    return (parsed.recommendations ?? []).slice(0, 5);
  }

  params.onStatusChange?.('Asking Ryuxy AI...');
  const idToken = await getFirebaseIdToken();
  const res = await fetch(apiUrl('/api/ai/recommend'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAiHeaders(aiCfg),
      ...(idToken ? {Authorization: `Bearer ${idToken}`} : {}),
    },
    body: JSON.stringify({
      mood: params.mood,
      mediaType: params.mediaType,
      watchlistSummary: params.watchlist.slice(0, 20).map((w) => ({
        title: w.title,
        format: w.format,
        status: w.status,
        rating: w.rating ?? null,
      })),
    }),
    signal: AbortSignal.timeout(15000),
  });
  const raw = await res.text();
  let data: {
    ok?: boolean;
    recommendations?: AIRecommendation[];
    error?: string;
  } | null = null;
  if (raw.trim()) {
    try {
      data = JSON.parse(raw) as {
        ok?: boolean;
        recommendations?: AIRecommendation[];
        error?: string;
      };
    } catch {
      data = null;
    }
  }
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `AI recommender failed (${res.status}).`);
  }
  return data.recommendations ?? [];
}

export interface RaphaelSuggestion {
  title: string;
  mediaType: MediaType;
  reason: string;
  matchScore: number;
}

export interface RaphaelListAction {
  title: string;
  status: 'COMPLETED' | 'WATCHING' | 'DROPPED' | 'PLANNING';
  mediaType?: MediaType;
}

export interface RaphaelResponse {
  reply: string;
  detectedTitle: string;
  suggestions: RaphaelSuggestion[];
  listActions?: RaphaelListAction[];
}

export async function askRaphaelAi(params: {
  query: string;
  imageBase64?: string;
  imageMimeType?: string;
  watchlist: WatchlistEntry[];
  history?: RaphaelHistoryTurn[];
  apiKey?: string;
  aiProvider?: AIProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
  onStatusChange?: (msg: string) => void;
}): Promise<RaphaelResponse> {
  const aiCfg: AIKeyConfig = {
    apiKey: params.apiKey,
    provider: params.aiProvider,
    model: params.aiModel,
    baseUrl: params.aiBaseUrl,
  };
  const recentHistory = (params.history ?? []).slice(-12);
  try {
    const data = await fetchJsonWithWakeRetry<{
      ok?: boolean;
      reply?: string;
      detectedTitle?: string;
      suggestions?: RaphaelSuggestion[];
      listActions?: RaphaelListAction[];
      error?: string;
    }>(
      '/api/ai/raphael',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAiHeaders(aiCfg),
        },
        body: JSON.stringify({
          query: params.query,
          imageBase64: params.imageBase64 || '',
          imageMimeType: params.imageMimeType || 'image/jpeg',
          history: recentHistory,
          watchlistSummary: params.watchlist.slice(0, 20).map((w) => ({
            title: w.title,
            format: w.format,
            status: w.status,
            rating: w.rating ?? null,
          })),
        }),
      },
      params.onStatusChange
    );
    if (!data.ok) throw new Error(data.error || 'Raphael could not process that request.');
    return {
      reply: data.reply || 'Here is what I found.',
      detectedTitle: data.detectedTitle || '',
      suggestions: data.suggestions ?? [],
      listActions: data.listActions ?? [],
    };
  } catch (err) {
    if (!params.apiKey?.trim()) throw err;
    const provider = detectAiProviderFromKey(params.apiKey, params.aiProvider);
    params.onStatusChange?.(`Using your direct ${AI_PROVIDER_CONFIGS[provider].label} key...`);
    const prompt = [
      `You are Raphael, Ryuxy's concise anime, manga & cinema assistant.`,
      `Use prior conversation turns to resolve follow-ups like "add those", "the second one", or "it".`,
      `Request: "${
        params.query || 'Identify the anime/manga from this screenshot and suggest similar ones'
      }".`,
      `Strict status mapping for listActions: "watched"/"finished"/"completed"/"done"/"seen" -> "COMPLETED"; "watching"/"currently watching"/"reading" -> "WATCHING"; "dropped" -> "DROPPED"; "PLANNING" ONLY for "watch later"/"plan to watch"/"want to watch" or unspecified.`,
      `Return strict JSON with schema: { "reply": string, "detectedTitle": string, "suggestions": [{ "title": string, "mediaType": "ANIME" | "MANGA" | "CINEMA", "reason": string, "matchScore": integer }], "listActions": [{ "title": string, "status": "COMPLETED" | "WATCHING" | "DROPPED" | "PLANNING", "mediaType": "ANIME" | "MANGA" | "CINEMA" }] }`,
    ].join('\n');
    const parsed = await callDirectAiJson<Partial<RaphaelResponse>>(
      aiCfg,
      prompt,
      20000,
      params.imageBase64,
      params.imageMimeType || 'image/jpeg',
      recentHistory
    );
    return {
      reply: parsed.reply || 'Here is what I found.',
      detectedTitle: parsed.detectedTitle || '',
      suggestions: (parsed.suggestions ?? []).map((s) => ({
        title: s.title,
        mediaType: s.mediaType === 'MANGA' ? 'MANGA' : s.mediaType === 'CINEMA' ? 'CINEMA' : 'ANIME',
        reason: s.reason,
        matchScore: Number(s.matchScore) || 88,
      })),
      listActions: parsed.listActions ?? [],
    };
  }
}

export async function streamRaphaelAi(params: {
  query: string;
  imageBase64?: string;
  imageMimeType?: string;
  watchlist: WatchlistEntry[];
  history?: RaphaelHistoryTurn[];
  apiKey?: string;
  aiProvider?: AIProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
  onDelta: (fullReplySoFar: string) => void;
  onStatusChange?: (msg: string) => void;
  signal?: AbortSignal;
}): Promise<RaphaelResponse> {
  const aiCfg: AIKeyConfig = {
    apiKey: params.apiKey,
    provider: params.aiProvider,
    model: params.aiModel,
    baseUrl: params.aiBaseUrl,
  };
  const recentHistory = (params.history ?? []).slice(-12);

  class RaphaelStreamError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'RaphaelStreamError';
    }
  }

  try {
    const token = await getFirebaseIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...buildAiHeaders(aiCfg),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const needsListContext = /\b(my list|watchlist|my library|my stats|my taste|recommend|suggestion|suggest|what should i|similar to what|like death note|watch next|read next|favorite|add|mark|completed|watching|dropped|plan to|watch later)\b/i.test(
      params.query
    );
    const compactWatchlist = needsListContext
      ? params.watchlist.slice(0, 15).map((w) => ({
          title: w.title,
          format: w.format,
          status: w.status,
          rating: w.rating ?? null,
        }))
      : [];

    const firstByteAbort = new AbortController();
    const firstByteTimer = setTimeout(() => firstByteAbort.abort(new Error('timeout')), 8500);
    const onParentAbort = () => firstByteAbort.abort(params.signal?.reason);
    params.signal?.addEventListener('abort', onParentAbort, {once: true});

    let res: Response;
    try {
      res = await fetch(apiUrl('/api/ai/raphael/stream'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: params.query,
          imageBase64: params.imageBase64 || '',
          imageMimeType: params.imageMimeType || 'image/jpeg',
          history: recentHistory,
          watchlistSummary: compactWatchlist,
        }),
        signal: firstByteAbort.signal,
      });
    } finally {
      clearTimeout(firstByteTimer);
      params.signal?.removeEventListener('abort', onParentAbort);
    }

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !res.body || !contentType.includes('text/event-stream')) {
      const errJson = (await res.json().catch(() => null)) as {error?: string} | null;
      throw new Error(errJson?.error || `Stream unavailable (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulatedReply = '';
    let finalResponse: RaphaelResponse | null = null;

    const processSseLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      let ev: {
        type?: 'delta' | 'done' | 'error';
        text?: string;
        reply?: string;
        detectedTitle?: string;
        suggestions?: RaphaelSuggestion[];
        listActions?: RaphaelListAction[];
        error?: string;
      };
      try {
        ev = JSON.parse(payload);
      } catch {
        return;
      }
      if (ev.type === 'delta' && ev.text) {
        accumulatedReply += ev.text;
        params.onDelta(accumulatedReply);
      } else if (ev.type === 'done') {
        finalResponse = {
          reply: ev.reply || accumulatedReply || 'Here is what I found.',
          detectedTitle: ev.detectedTitle || '',
          suggestions: ev.suggestions ?? [],
          listActions: ev.listActions ?? [],
        };
      } else if (ev.type === 'error') {
        throw new RaphaelStreamError(ev.error || 'Raphael streaming interrupted.');
      }
    };

    try {
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, {stream: true});
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          processSseLine(rawLine);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const tailLine of buffer.split('\n')) {
          processSseLine(tailLine);
        }
        buffer = '';
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      try {
        reader.releaseLock();
      } catch {
        // Ignore if already released
      }
    }

    if (finalResponse) {
      return finalResponse;
    }
    if (accumulatedReply.trim()) {
      return {
        reply: accumulatedReply.trim(),
        detectedTitle: '',
        suggestions: [],
      };
    }
  } catch (err) {
    if (params.signal?.aborted || err instanceof RaphaelStreamError) {
      throw err;
    }
    const fallback = await askRaphaelAi({
      query: params.query,
      imageBase64: params.imageBase64,
      imageMimeType: params.imageMimeType,
      watchlist: params.watchlist,
      history: recentHistory,
      apiKey: params.apiKey,
      aiProvider: params.aiProvider,
      aiModel: params.aiModel,
      aiBaseUrl: params.aiBaseUrl,
      onStatusChange: params.onStatusChange,
    });
    params.onDelta(fallback.reply);
    return fallback;
  }

  const fallback = await askRaphaelAi({
    query: params.query,
    imageBase64: params.imageBase64,
    imageMimeType: params.imageMimeType,
    watchlist: params.watchlist,
    history: recentHistory,
    apiKey: params.apiKey,
    aiProvider: params.aiProvider,
    aiModel: params.aiModel,
    aiBaseUrl: params.aiBaseUrl,
    onStatusChange: params.onStatusChange,
  });
  params.onDelta(fallback.reply);
  return fallback;
}

export interface AdminServerHealth {
  render: {online: boolean; uptimeSeconds: number; version: string};
  anilist: {online: boolean; latencyMs: number};
  suwayomi: {online: boolean; status: number; latencyMs: number; wakingUp?: boolean};
}

export async function fetchAdminServerHealth(): Promise<AdminServerHealth> {
  const token = await getFirebaseIdToken();
  const res = await fetch(apiUrl('/api/admin/health'), {
    headers: token ? {Authorization: `Bearer ${token}`} : undefined,
    signal: AbortSignal.timeout(9000),
  });
  const raw = await res.text();
  let json: (AdminServerHealth & {ok?: boolean; error?: string}) | null = null;
  if (raw.trim()) {
    try {
      json = JSON.parse(raw) as AdminServerHealth & {ok?: boolean; error?: string};
    } catch {
      json = null;
    }
  }
  if (!res.ok || !json?.ok) {
    throw new Error(json?.error || `Health check returned ${res.status}`);
  }
  return {
    render: json.render,
    anilist: json.anilist,
    suwayomi: json.suwayomi,
  };
}

export async function wakeAdminServers(): Promise<AdminServerHealth> {
  const token = await getFirebaseIdToken();
  const res = await fetch(apiUrl('/api/admin/wake'), {
    method: 'POST',
    headers: {
      ...(token ? {Authorization: `Bearer ${token}`} : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
    signal: AbortSignal.timeout(15000),
  });
  const raw = await res.text();
  let json: (AdminServerHealth & {ok?: boolean; error?: string}) | null = null;
  if (raw.trim()) {
    try {
      json = JSON.parse(raw) as AdminServerHealth & {ok?: boolean; error?: string};
    } catch {
      json = null;
    }
  }
  if (!res.ok || !json?.ok) {
    throw new Error(json?.error || `Wake ping returned ${res.status}`);
  }
  return {
    render: json.render,
    anilist: json.anilist,
    suwayomi: json.suwayomi,
  };
}

export async function fetchCatchMeUp(params: {
  anilistId: number;
  title: string;
  episodeLimit: number;
  mediaType: MediaType;
  apiKey?: string;
  aiProvider?: AIProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
}): Promise<CatchMeUpResult> {
  const cacheKey = `${params.anilistId}_${params.episodeLimit}`;
  const cached = await idbCacheGet<CatchMeUpResult>('catch_up', cacheKey);
  if (cached?.summary) {
    return cached;
  }

  const aiCfg: AIKeyConfig = {
    apiKey: params.apiKey,
    provider: params.aiProvider,
    model: params.aiModel,
    baseUrl: params.aiBaseUrl,
  };

  let result: CatchMeUpResult;
  try {
    const data = await fetchJsonWithWakeRetry<CatchMeUpResult & {ok?: boolean; error?: string}>(
      '/api/ai/catch-me-up',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAiHeaders(aiCfg),
        },
        body: JSON.stringify({
          title: params.title,
          episodeLimit: params.episodeLimit,
          mediaType: params.mediaType,
        }),
      }
    );
    if (!data.ok) throw new Error(data.error || 'Recap unavailable.');
    result = {
      episodeLimit: data.episodeLimit,
      summary: data.summary,
      keyPoints: data.keyPoints ?? [],
      whereWeLeftOff: data.whereWeLeftOff || '',
      cachedAt: Date.now(),
    };
  } catch (err) {
    if (!params.apiKey?.trim()) throw err;
    const unit = params.mediaType === 'MANGA' ? 'chapter' : 'episode';
    const prompt = [
      `Summarize "${params.title}" strictly up to ${unit} ${params.episodeLimit} with ZERO spoilers beyond ${unit} ${params.episodeLimit}.`,
      `Return strict JSON: { "summary": string, "keyPoints": string[], "whereWeLeftOff": string }`,
    ].join('\n');
    const parsed = await callDirectAiJson<Partial<CatchMeUpResult>>(aiCfg, prompt, 18000);
    result = {
      episodeLimit: params.episodeLimit,
      summary: parsed.summary || '',
      keyPoints: parsed.keyPoints ?? [],
      whereWeLeftOff: parsed.whereWeLeftOff || '',
      cachedAt: Date.now(),
    };
  }

  void idbCacheSet('catch_up', cacheKey, result, {maxBytes: 120_000});
  return result;
}

export interface NormalizedImportCandidate {
  title: string;
  status: WatchStatus;
  progress: number;
  rating: number | null;
  mediaType: MediaType;
}

export async function normalizeImportedWatchlist(params: {
  rawText?: string;
  imageBase64?: string;
  imageMimeType?: string;
  apiKey?: string;
  aiProvider?: AIProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
}): Promise<NormalizedImportCandidate[]> {
  const aiCfg: AIKeyConfig = {
    apiKey: params.apiKey,
    provider: params.aiProvider,
    model: params.aiModel,
    baseUrl: params.aiBaseUrl,
  };
  const data = await fetchJsonWithWakeRetry<{
    ok?: boolean;
    items?: NormalizedImportCandidate[];
    error?: string;
  }>('/api/ai/import-normalize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAiHeaders(aiCfg),
    },
    body: JSON.stringify({
      rawText: params.rawText || '',
      imageBase64: params.imageBase64 || '',
      imageMimeType: params.imageMimeType || 'image/jpeg',
    }),
  });
  if (!data.ok) throw new Error(data.error || 'Could not parse watchlist.');
  return data.items ?? [];
}

export async function fetchMalImport(username: string): Promise<NormalizedImportCandidate[]> {
  const res = await fetchJsonWithWakeRetry<{
    ok?: boolean;
    items?: NormalizedImportCandidate[];
    error?: string;
  }>(`/api/import/mal/${encodeURIComponent(username.trim())}`, {
    method: 'GET',
  });
  if (!res.ok) throw new Error(res.error || 'MAL import failed.');
  return res.items ?? [];
}

export async function fetchFillerRanges(params: {
  anilistId: number;
  title: string;
  totalEpisodes: number;
  apiKey?: string;
  aiProvider?: AIProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
}): Promise<FillerRange[]> {
  const cacheKey = `${params.anilistId}_${params.totalEpisodes}`;
  const cached = await idbCacheGet<FillerRange[]>('filler_ranges', cacheKey);
  if (Array.isArray(cached) && cached.length > 0) {
    return cached;
  }
  const aiCfg: AIKeyConfig = {
    apiKey: params.apiKey,
    provider: params.aiProvider,
    model: params.aiModel,
    baseUrl: params.aiBaseUrl,
  };
  try {
    const data = await fetchJsonWithWakeRetry<{ok?: boolean; ranges?: FillerRange[]}>(
      '/api/ai/filler-ranges',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAiHeaders(aiCfg),
        },
        body: JSON.stringify({
          title: params.title,
          totalEpisodes: params.totalEpisodes,
        }),
      }
    );
    const ranges = data.ranges ?? [];
    if (ranges.length > 0) {
      void idbCacheSet('filler_ranges', cacheKey, ranges, {maxBytes: 100_000});
    }
    return ranges;
  } catch {
    return [];
  }
}

export async function fetchWrappedPersona(params: {
  stats: Record<string, unknown>;
  apiKey?: string;
  aiProvider?: AIProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
}): Promise<{personaTitle: string; tagline: string}> {
  const aiCfg: AIKeyConfig = {
    apiKey: params.apiKey,
    provider: params.aiProvider,
    model: params.aiModel,
    baseUrl: params.aiBaseUrl,
  };
  try {
    const data = await fetchJsonWithWakeRetry<{
      ok?: boolean;
      personaTitle?: string;
      tagline?: string;
    }>('/api/ai/wrapped-persona', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildAiHeaders(aiCfg),
      },
      body: JSON.stringify({stats: params.stats}),
    });
    return {
      personaTitle: data.personaTitle || 'Astral Anime Tactician',
      tagline: data.tagline || 'Chasing unforgettable arcs one episode at a time.',
    };
  } catch {
    return {
      personaTitle: 'Crimson Vault Tactician',
      tagline: 'Every season conquered leaves a sharper legend behind.',
    };
  }
}

const CINEMA_KEYS_STORAGE = 'ryuxy_cinema_keys_v1';

export interface OptionalCinemaKeys {
  tmdbKey: string;
  omdbKey: string;
}

export function getStoredCinemaKeys(): OptionalCinemaKeys {
  try {
    const raw = localStorage.getItem(CINEMA_KEYS_STORAGE);
    if (!raw) return {tmdbKey: '', omdbKey: ''};
    const parsed = JSON.parse(raw) as Partial<OptionalCinemaKeys>;
    return {
      tmdbKey: String(parsed.tmdbKey || '').trim(),
      omdbKey: String(parsed.omdbKey || '').trim(),
    };
  } catch {
    return {tmdbKey: '', omdbKey: ''};
  }
}

export function saveStoredCinemaKeys(keys: Partial<OptionalCinemaKeys>): OptionalCinemaKeys {
  const current = getStoredCinemaKeys();
  const next: OptionalCinemaKeys = {
    tmdbKey: keys.tmdbKey !== undefined ? keys.tmdbKey.trim() : current.tmdbKey,
    omdbKey: keys.omdbKey !== undefined ? keys.omdbKey.trim() : current.omdbKey,
  };
  try {
    localStorage.setItem(CINEMA_KEYS_STORAGE, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export async function testCinemaApiKeys(keys: Partial<OptionalCinemaKeys>): Promise<{
  ok: boolean;
  tmdbValid?: boolean | null;
  omdbValid?: boolean | null;
  error?: string;
}> {
  try {
    const res = await fetch(apiUrl('/api/cinema/test-keys'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        tmdbKey: (keys.tmdbKey || '').trim(),
        omdbKey: (keys.omdbKey || '').trim(),
      }),
      signal: AbortSignal.timeout(10000),
    });
    return (await res.json()) as {
      ok: boolean;
      tmdbValid?: boolean | null;
      omdbValid?: boolean | null;
      error?: string;
    };
  } catch (err) {
    return {ok: false, error: err instanceof Error ? err.message : 'Unable to test Cinema keys.'};
  }
}

export async function fetchImdbRating(
  title: string,
  year?: number | null,
  imdbId?: string | null,
  mediaType: 'anime' | 'movie' | 'tv' = 'anime',
  extras?: {altTitle?: string | null; malId?: number | null; anilistId?: number | null}
): Promise<ImdbRating | null> {
  try {
    const qs = new URLSearchParams();
    if (title.trim()) qs.set('title', title.trim());
    if (extras?.altTitle?.trim()) qs.set('altTitle', extras.altTitle.trim());
    if (year) qs.set('year', String(year));
    if (extras?.malId) qs.set('malId', String(extras.malId));
    if (extras?.anilistId) qs.set('anilistId', String(extras.anilistId));
    qs.set('mediaType', mediaType);
    if (imdbId?.trim()) qs.set('imdbId', imdbId.trim());
    const keys = getStoredCinemaKeys();
    const headers: Record<string, string> = {};
    if (keys.omdbKey) headers['x-omdb-api-key'] = keys.omdbKey;
    if (keys.tmdbKey) headers['x-tmdb-api-key'] = keys.tmdbKey;
    const res = await fetch(apiUrl(`/api/ratings/imdb?${qs.toString()}`), {
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      signal: AbortSignal.timeout(7500),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      ok?: boolean;
      imdbId?: string | null;
      rating?: number | null;
      votes?: number | null;
      url?: string | null;
      source?: RatingSource | null;
      tmdbVote?: number | null;
    };
    if (!json.ok) return null;
    if (typeof json.rating !== 'number' && !json.imdbId) return null;
    return {
      imdbId: json.imdbId || '',
      rating: typeof json.rating === 'number' && json.rating > 0 ? json.rating : null,
      votes: typeof json.votes === 'number' ? json.votes : null,
      url:
        json.url ||
        (json.imdbId ? `https://www.imdb.com/title/${encodeURIComponent(json.imdbId)}/` : ''),
      source: json.source ?? null,
      tmdbVote: typeof json.tmdbVote === 'number' ? json.tmdbVote : null,
    };
  } catch {
    return null;
  }
}

export interface ResolvedMediaRating {
  rating: number;
  source: RatingSource;
  imdbId?: string | null;
  votes?: number | null;
  url?: string | null;
}

interface StoredRatingEntry {
  ts: number;
  value: ResolvedMediaRating | null;
}

const RESOLVED_RATINGS_LS_KEY = 'ryuxy_imdb_cache_v4';
const CLIENT_RATING_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CLIENT_RATING_FALLBACK_TTL_MS = 30 * 60 * 1000;
const clientRatingMemCache = new Map<string, StoredRatingEntry>();
const clientRatingInFlight = new Map<string, Promise<ResolvedMediaRating | null>>();
let ratingStorageHydrated = false;
let ratingPersistTimer: ReturnType<typeof setTimeout> | null = null;

const MAX_CONCURRENT_RATINGS = 4;
let activeRatingFetches = 0;
const ratingWaitQueue: Array<() => void> = [];

let wikidataCooldownUntil = 0;
let wikidataQueueTail: Promise<void> = Promise.resolve();

export function isUnreleasedMedia(media?: AnimeMedia | null): boolean {
  if (!media) return false;
  if (media.status === 'NOT_YET_RELEASED') return true;
  const sd = media.startDate;
  if (sd?.year) {
    const now = new Date();
    const nowYear = now.getFullYear();
    const nowMonth = now.getMonth() + 1;
    const nowDay = now.getDate();
    if (sd.year > nowYear) return true;
    if (sd.year === nowYear && sd.month) {
      if (sd.month > nowMonth) return true;
      if (sd.month === nowMonth && sd.day && sd.day > nowDay) return true;
    }
  }
  return false;
}

function stripAnimeSeasonForImdb(raw: string): string {
  return raw
    .replace(/\s*[:\-–]\s*(season|part|cour)\s*\d+.*$/i, '')
    .replace(/\s+\d+(st|nd|rd|th)\s+season.*$/i, '')
    .replace(/\s+season\s+\d+.*$/i, '')
    .replace(/\s+(final\s+season|the\s+final\s+chapters).*$/i, '')
    .replace(/\s*\(tv\)\s*$/i, '')
    .trim();
}

function buildAnimeSearchCandidates(media: AnimeMedia): {title: string; isStripped: boolean}[] {
  const seen = new Set<string>();
  const out: {title: string; isStripped: boolean}[] = [];
  const push = (raw: string | null | undefined, isStripped: boolean) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({title: clean, isStripped});
  };
  const en = media.title?.english;
  const ro = media.title?.romaji;
  const na = media.title?.native;
  push(en, false);
  push(ro, false);
  if (en) push(stripAnimeSeasonForImdb(en), true);
  if (ro) push(stripAnimeSeasonForImdb(ro), true);
  if (en && en.includes(':')) push(en.split(':')[0], true);
  if (ro && ro.includes(':')) push(ro.split(':')[0], true);
  push(na, false);
  return out;
}

function normalizeRatingTitleMatch(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface CinemetaMetaResult {
  rating: number | null;
  genres: string[];
  year: string;
}

async function fetchCinemetaMetaDetail(
  imdbId: string,
  mediaType: 'anime' | 'movie' | 'tv'
): Promise<CinemetaMetaResult | null> {
  const cleanId = imdbId.trim();
  if (!/^tt\d{5,12}$/i.test(cleanId)) return null;
  const kindOrder: Array<'movie' | 'series'> =
    mediaType === 'movie' ? ['movie', 'series'] : ['series', 'movie'];
  for (const kind of kindOrder) {
    try {
      const resp = await fetch(
        `https://v3-cinemeta.strem.io/meta/${kind}/${encodeURIComponent(cleanId)}.json`,
        {headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(4500)}
      );
      if (!resp.ok) continue;
      const json = (await resp.json()) as {
        meta?: {imdbRating?: string | number | null; genres?: string[]; year?: string};
      };
      if (!json?.meta) continue;
      const num = Number(json.meta.imdbRating);
      return {
        rating: Number.isFinite(num) && num > 0 && num <= 10 ? Math.round(num * 10) / 10 : null,
        genres: Array.isArray(json.meta.genres) ? json.meta.genres : [],
        year: String(json.meta.year || ''),
      };
    } catch {
      // try next kind or fallback
    }
  }
  return null;
}

async function fetchCinemetaImdbRating(
  imdbId: string,
  mediaType: 'anime' | 'movie' | 'tv'
): Promise<number | null> {
  const meta = await fetchCinemetaMetaDetail(imdbId, mediaType);
  return meta?.rating ?? null;
}

function runWikidataSerialized<T>(task: () => Promise<T>): Promise<T> {
  const run = wikidataQueueTail.then(async () => {
    await new Promise((r) => setTimeout(r, 120));
    return task();
  });
  wikidataQueueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function lookupClientImdbIdViaWikidata(
  media: AnimeMedia,
  candidates: {title: string; isStripped: boolean}[],
  year: number | null,
  mediaType: 'anime' | 'movie' | 'tv'
): Promise<string | null> {
  if (Date.now() < wikidataCooldownUntil) return null;
  const isAnimeMovie = mediaType === 'anime' && media.format === 'MOVIE';
  const queries = candidates.slice(0, 2);

  for (const cand of queries) {
    const found = await runWikidataSerialized(async (): Promise<string | null> => {
      if (Date.now() < wikidataCooldownUntil) return null;
      try {
        const searchResp = await fetch(
          `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
            cand.title
          )}&language=en&format=json&origin=*&limit=6`,
          {headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(4500)}
        );
        if (searchResp.status === 429) {
          wikidataCooldownUntil = Date.now() + 30_000;
          return null;
        }
        if (!searchResp.ok) return null;
        const searchJson = (await searchResp.json()) as {
          search?: Array<{id?: string; label?: string; description?: string}>;
        };
        const ids = (searchJson.search ?? [])
          .map((item) => item.id)
          .filter((id): id is string => Boolean(id))
          .slice(0, 6);
        if (ids.length === 0) return null;

        const entResp = await fetch(
          `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
            ids.join('|')
          )}&props=claims|labels|descriptions&languages=en&format=json&origin=*`,
          {headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(4500)}
        );
        if (entResp.status === 429) {
          wikidataCooldownUntil = Date.now() + 30_000;
          return null;
        }
        if (!entResp.ok) return null;
        const entJson = (await entResp.json()) as {
          entities?: Record<
            string,
            {
              labels?: {en?: {value?: string}};
              descriptions?: {en?: {value?: string}};
              claims?: Record<
                string,
                Array<{mainsnak?: {datavalue?: {value?: string | {time?: string}}}}>
              >;
            }
          >;
        };

        const normTargets = candidates.map((c) => normalizeRatingTitleMatch(c.title));
        let best: {imdbId: string; score: number} | null = null;

        for (const ent of Object.values(entJson.entities || {})) {
          const p345Raw = ent.claims?.P345?.[0]?.mainsnak?.datavalue?.value;
          const p345 = typeof p345Raw === 'string' ? p345Raw.trim() : '';
          if (!/^tt\d{5,12}$/i.test(p345)) continue;

          const p4086 = ent.claims?.P4086?.[0]?.mainsnak?.datavalue?.value;
          const p8729 = ent.claims?.P8729?.[0]?.mainsnak?.datavalue?.value;
          const desc = (ent.descriptions?.en?.value || '').toLowerCase();
          const label = normalizeRatingTitleMatch(ent.labels?.en?.value || '');

          let score = 0;
          if (media.id && typeof p8729 === 'string' && p8729 === String(media.id)) score += 200;
          if (media.idMal && typeof p4086 === 'string' && p4086 === String(media.idMal)) {
            score += 200;
          }

          if (normTargets.includes(label)) score += 45;
          else if (normTargets.some((t) => label.startsWith(t) || t.startsWith(label))) score += 24;
          else if (normTargets.some((t) => label.includes(t) || t.includes(label))) score += 12;

          if (mediaType === 'anime') {
            if (desc.includes('anime')) score += 60;
            else if (desc.includes('animated') || desc.includes('animation')) score += 35;
            if (
              desc.includes('video game') ||
              desc.includes('soundtrack') ||
              desc.includes('song') ||
              desc.includes('live-action') ||
              desc.includes('live action') ||
              desc.includes('korean') ||
              desc.includes('drama')
            ) {
              score -= 90;
            }
            if (desc.includes('manga') && !desc.includes('anime')) score -= 45;
            if (isAnimeMovie) {
              if (desc.includes('film') || desc.includes('movie')) score += 25;
            } else if (desc.includes('television series') || desc.includes('tv series')) {
              score += 25;
            }
          } else if (mediaType === 'movie') {
            if (desc.includes('film') || desc.includes('movie')) score += 30;
          } else {
            if (desc.includes('television series') || desc.includes('tv series')) score += 30;
          }

          if (year) {
            const p577Val = ent.claims?.P577?.[0]?.mainsnak?.datavalue?.value;
            const timeStr =
              typeof p577Val === 'object' && p577Val?.time ? p577Val.time : '';
            const yrMatch = timeStr.match(/\+?(\d{4})-/);
            const entYear = yrMatch ? Number(yrMatch[1]) : null;
            if (entYear) {
              const diff = Math.abs(year - entYear);
              if (diff === 0) score += 22;
              else if (diff === 1) score += 10;
              else if (!cand.isStripped && diff >= 4) score -= 20;
            }
          }

          if (!best || score > best.score) {
            best = {imdbId: p345, score};
          }
        }

        return best && best.score >= 45 ? best.imdbId : null;
      } catch {
        return null;
      }
    });
    if (found) return found;
  }
  return null;
}

async function lookupClientImdbViaCinemetaSearch(
  candidates: {title: string; isStripped: boolean}[],
  year: number | null,
  mediaType: 'anime' | 'movie' | 'tv',
  isAnimeMovie = false
): Promise<{imdbId: string; rating: number} | null> {
  const kind: 'movie' | 'series' =
    mediaType === 'movie' || isAnimeMovie ? 'movie' : 'series';

  for (const cand of candidates.slice(0, 3)) {
    try {
      const resp = await fetch(
        `https://v3-cinemeta.strem.io/catalog/${kind}/top/search=${encodeURIComponent(
          cand.title
        )}.json`,
        {headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(4500)}
      );
      if (!resp.ok) continue;
      const json = (await resp.json()) as {
        metas?: Array<{
          id?: string;
          imdb_id?: string;
          name?: string;
          releaseInfo?: string;
        }>;
      };
      const metas = (json.metas ?? []).filter((m) =>
        /^tt\d{5,12}$/i.test(String(m.imdb_id || m.id || '').trim())
      );
      if (metas.length === 0) continue;

      const normTarget = normalizeRatingTitleMatch(cand.title);
      const scored = metas
        .map((m) => {
          const id = String(m.imdb_id || m.id || '').trim();
          const rowName = normalizeRatingTitleMatch(m.name || '');
          let score = 0;
          if (rowName === normTarget) score += 60;
          else if (rowName.startsWith(normTarget) || normTarget.startsWith(rowName)) score += 32;
          else if (rowName.includes(normTarget) || normTarget.includes(rowName)) score += 14;

          const yrMatch = String(m.releaseInfo || '').match(/\d{4}/);
          const mYear = yrMatch ? Number(yrMatch[0]) : null;
          if (year && mYear) {
            const diff = Math.abs(year - mYear);
            if (diff === 0) score += 30;
            else if (diff === 1) score += 15;
            else if (cand.isStripped && mYear <= year) score += 10;
            else if (diff >= 5) score -= 25;
          }
          return {id, mYear, score};
        })
        .filter((s) => s.score >= 30)
        .sort((a, b) => b.score - a.score);

      for (const hit of scored.slice(0, 2)) {
        const meta = await fetchCinemetaMetaDetail(hit.id, isAnimeMovie ? 'movie' : mediaType);
        if (!meta?.rating) continue;
        if (mediaType === 'anime' && !year && meta.genres.length > 0) {
          const isAnimation = meta.genres.some((g) => /animation|anime/i.test(g));
          if (!isAnimation && scored.length > 1) {
            continue;
          }
        }
        return {imdbId: hit.id, rating: meta.rating};
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

async function lookupClientImdbIdViaSuggestion(
  title: string,
  year: number | null,
  mediaType: 'anime' | 'movie' | 'tv',
  isAnimeMovie = false
): Promise<string | null> {
  // v3.sg.media-imdb.com lacks CORS headers on Web; only call directly from native Capacitor Android
  if (!Capacitor.isNativePlatform()) return null;
  const cleanTitle =
    mediaType === 'anime' ? stripAnimeSeasonForImdb(title) || title : title;
  const slug = cleanTitle
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .slice(0, 80);
  if (!slug) return null;

  try {
    const resp = await CapacitorHttp.get({
      url: `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(slug)}.json`,
      headers: {Accept: 'application/json'},
      connectTimeout: 4500,
      readTimeout: 4500,
    });
    if (resp.status < 200 || resp.status >= 300) return null;
    const json = (typeof resp.data === 'string' ? JSON.parse(resp.data) : resp.data) as {
      d?: Array<{id?: string; l?: string; qid?: string; y?: number}>;
    };
    const rows = (json?.d ?? []).filter(
      (item) => typeof item.id === 'string' && /^tt\d{5,12}$/i.test(item.id)
    );
    if (rows.length === 0) return null;

    const normTarget = normalizeRatingTitleMatch(cleanTitle);
    let best: {id: string; score: number} | null = null;
    for (const row of rows) {
      const qid = (row.qid || '').toLowerCase();
      if (
        qid &&
        qid !== 'movie' &&
        qid !== 'tvmovie' &&
        qid !== 'tvseries' &&
        qid !== 'tvminiseries' &&
        qid !== 'tvspecial'
      ) {
        continue;
      }
      let score = 0;
      const rowTitle = normalizeRatingTitleMatch(row.l || '');
      if (rowTitle === normTarget) score += 60;
      else if (rowTitle.startsWith(normTarget) || normTarget.startsWith(rowTitle)) score += 32;
      else if (rowTitle.includes(normTarget) || normTarget.includes(rowTitle)) score += 16;

      if (mediaType === 'movie' || isAnimeMovie) {
        if (qid === 'movie' || qid === 'tvmovie') score += 20;
        else if (qid === 'tvseries' || qid === 'tvminiseries') score -= 12;
      } else {
        if (qid === 'tvseries' || qid === 'tvminiseries') score += 20;
        else if (qid === 'movie' || qid === 'tvmovie') score -= 10;
      }

      if (year && typeof row.y === 'number') {
        const diff = Math.abs(year - row.y);
        if (diff === 0) score += 20;
        else if (diff === 1) score += 10;
        else if (diff >= 6) score -= 12;
      }

      if (!best || score > best.score) {
        best = {id: row.id!, score};
      }
    }
    return best && best.score >= 25 ? best.id : null;
  } catch {
    return null;
  }
}

async function fetchClientOmdbRating(
  imdbId: string | null,
  title: string,
  year: number | null,
  mediaType: 'anime' | 'movie' | 'tv',
  isAnimeMovie = false
): Promise<{rating: number; imdbId: string | null; votes?: number | null} | null> {
  const {omdbKey} = getStoredCinemaKeys();
  if (!omdbKey) return null;
  try {
    const oType = mediaType === 'movie' || isAnimeMovie ? 'movie' : 'series';
    const url = imdbId
      ? `https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&apikey=${encodeURIComponent(omdbKey)}`
      : `https://www.omdbapi.com/?t=${encodeURIComponent(title)}${
          year ? `&y=${encodeURIComponent(year)}` : ''
        }&type=${oType}&apikey=${encodeURIComponent(omdbKey)}`;
    const resp = await fetch(url, {
      headers: {Accept: 'application/json'},
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      Response?: string;
      imdbID?: string;
      imdbRating?: string;
      imdbVotes?: string;
    };
    if (json.Response !== 'True') return null;
    const num = Number(json.imdbRating);
    if (!Number.isFinite(num) || num <= 0 || num > 10) return null;
    const votesNum = Number(String(json.imdbVotes || '').replace(/,/g, ''));
    const validId =
      json.imdbID && /^tt\d{5,12}$/i.test(json.imdbID) ? json.imdbID : imdbId;
    return {
      rating: Math.round(num * 10) / 10,
      imdbId: validId || null,
      votes: Number.isFinite(votesNum) && votesNum > 0 ? votesNum : null,
    };
  } catch {
    return null;
  }
}

async function lookupClientTmdbExternalImdbId(
  tmdbId: number,
  mediaType: 'movie' | 'tv'
): Promise<string | null> {
  const keys = getStoredCinemaKeys();
  if (keys.tmdbKey) {
    try {
      const resp = await fetch(
        `https://api.themoviedb.org/3/${mediaType}/${Math.round(tmdbId)}/external_ids?api_key=${encodeURIComponent(keys.tmdbKey)}`,
        {headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(4000)}
      );
      if (resp.ok) {
        const json = (await resp.json()) as {imdb_id?: string | null};
        if (json.imdb_id && /^tt\d{5,12}$/i.test(json.imdb_id.trim())) {
          return json.imdb_id.trim();
        }
      }
    } catch {
      // fall through
    }
  }
  try {
    const resp = await fetch(
      apiUrl(`/api/tmdb/detail/${mediaType}/${Math.round(tmdbId)}?source=tmdb`),
      {
        headers: keys.tmdbKey ? {'x-tmdb-api-key': keys.tmdbKey} : undefined,
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      detail?: {imdb_id?: string | null; external_ids?: {imdb_id?: string | null}};
    };
    const ext = json.detail?.external_ids?.imdb_id || json.detail?.imdb_id || '';
    return /^tt\d{5,12}$/i.test(ext.trim()) ? ext.trim() : null;
  } catch {
    return null;
  }
}

function runLimitedRatingTask<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activeRatingFetches += 1;
      fn()
        .then(resolve, reject)
        .finally(() => {
          activeRatingFetches = Math.max(0, activeRatingFetches - 1);
          const next = ratingWaitQueue.shift();
          if (next) next();
        });
    };
    if (activeRatingFetches < MAX_CONCURRENT_RATINGS) {
      start();
    } else {
      ratingWaitQueue.push(start);
    }
  });
}

function hydrateClientRatingsCache() {
  if (ratingStorageHydrated) return;
  ratingStorageHydrated = true;
  try {
    const raw = localStorage.getItem(RESOLVED_RATINGS_LS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, StoredRatingEntry>;
    const now = Date.now();
    for (const [k, v] of Object.entries(parsed || {})) {
      if (!v || typeof v.ts !== 'number') continue;
      const ttl = v.value?.source === 'imdb' ? CLIENT_RATING_TTL_MS : CLIENT_RATING_FALLBACK_TTL_MS;
      if (now - v.ts < ttl) {
        clientRatingMemCache.set(k, v);
      }
    }
  } catch {
    // ignore corrupt cache
  }
}

function schedulePersistClientRatings() {
  if (ratingPersistTimer) return;
  ratingPersistTimer = setTimeout(() => {
    ratingPersistTimer = null;
    try {
      const entries = Array.from(clientRatingMemCache.entries())
        .sort((a, b) => b[1].ts - a[1].ts)
        .slice(0, 500);
      const out: Record<string, StoredRatingEntry> = {};
      for (const [k, v] of entries) out[k] = v;
      localStorage.setItem(RESOLVED_RATINGS_LS_KEY, JSON.stringify(out));
    } catch {
      // ignore quota errors
    }
  }, 600);
}

function getRatingResolverMeta(media: AnimeMedia): {
  skip: boolean;
  unreleased: boolean;
  mediaType: 'anime' | 'movie' | 'tv';
  title: string;
  altTitle: string | null;
  year: number | null;
  cacheKey: string;
} {
  const isManga =
    media.type === 'MANGA' ||
    media.format === 'MANGA' ||
    media.format === 'NOVEL' ||
    media.format === 'ONE_SHOT';
  const unreleased = isUnreleasedMedia(media);
  const isCinema = media.type === 'CINEMA' || media.id >= 100_000_000;
  const mediaType: 'anime' | 'movie' | 'tv' = isCinema
    ? media.cinemaKind === 'movie' || media.format === 'MOVIE'
      ? 'movie'
      : 'tv'
    : 'anime';
  const en = (media.title?.english || '').trim();
  const ro = (media.title?.romaji || '').trim();
  const na = (media.title?.native || '').trim();
  const title = (en || ro || na).trim();
  const altTitle = ro && en && ro.toLowerCase() !== en.toLowerCase() ? ro : null;
  const year = media.seasonYear || media.startDate?.year || null;
  const cacheKey = `${mediaType}::${title.toLowerCase()}::${year || ''}`;
  return {
    skip: isManga || unreleased || !title || title === 'Untitled',
    unreleased,
    mediaType,
    title,
    altTitle,
    year,
    cacheKey,
  };
}

export function getCachedResolvedMediaRating(
  media?: AnimeMedia | null
): ResolvedMediaRating | null {
  if (!media) return null;
  const meta = getRatingResolverMeta(media);
  if (meta.skip) {
    if (
      meta.unreleased &&
      media.type !== 'MANGA' &&
      typeof media.averageScore === 'number' &&
      media.averageScore > 0
    ) {
      return {
        rating: Math.round((media.averageScore / 10) * 10) / 10,
        source: 'mal',
        imdbId: media.imdbId ?? null,
      };
    }
    return null;
  }

  if (
    typeof media.imdbRating === 'number' &&
    media.imdbRating > 0 &&
    media.ratingSource !== 'tmdb' &&
    media.ratingSource !== 'mal'
  ) {
    return {
      rating: media.imdbRating,
      source: 'imdb',
      imdbId: media.imdbId ?? null,
      url: media.imdbId ? `https://www.imdb.com/title/${encodeURIComponent(media.imdbId)}/` : null,
    };
  }

  hydrateClientRatingsCache();
  const entry = clientRatingMemCache.get(meta.cacheKey);
  if (entry) {
    const ttl = entry.value?.source === 'imdb' ? CLIENT_RATING_TTL_MS : CLIENT_RATING_FALLBACK_TTL_MS;
    if (Date.now() - entry.ts < ttl) {
      if (entry.value) return entry.value;
    } else {
      clientRatingMemCache.delete(meta.cacheKey);
    }
  }

  if (meta.mediaType !== 'anime' && typeof media.tmdbRating === 'number' && media.tmdbRating > 0) {
    return {rating: media.tmdbRating, source: 'tmdb', imdbId: media.imdbId ?? null};
  }
  return null;
}

export async function fetchResolvedMediaRating(
  media?: AnimeMedia | null
): Promise<ResolvedMediaRating | null> {
  if (!media) return null;
  const meta = getRatingResolverMeta(media);
  if (meta.skip) {
    if (
      meta.unreleased &&
      media.type !== 'MANGA' &&
      typeof media.averageScore === 'number' &&
      media.averageScore > 0
    ) {
      return {
        rating: Math.round((media.averageScore / 10) * 10) / 10,
        source: 'mal',
        imdbId: media.imdbId ?? null,
      };
    }
    return null;
  }

  if (
    typeof media.imdbRating === 'number' &&
    media.imdbRating > 0 &&
    media.ratingSource !== 'tmdb' &&
    media.ratingSource !== 'mal'
  ) {
    return {
      rating: media.imdbRating,
      source: 'imdb',
      imdbId: media.imdbId ?? null,
      url: media.imdbId ? `https://www.imdb.com/title/${encodeURIComponent(media.imdbId)}/` : null,
    };
  }

  hydrateClientRatingsCache();
  const cached = clientRatingMemCache.get(meta.cacheKey);
  if (cached) {
    const ttl = cached.value?.source === 'imdb' ? CLIENT_RATING_TTL_MS : CLIENT_RATING_FALLBACK_TTL_MS;
    if (Date.now() - cached.ts < ttl && cached.value?.source === 'imdb') {
      return cached.value;
    }
  }

  const existing = clientRatingInFlight.get(meta.cacheKey);
  if (existing) return existing;

  const task = runLimitedRatingTask(async (): Promise<ResolvedMediaRating | null> => {
    const isAnimeMovie = meta.mediaType === 'anime' && media.format === 'MOVIE';
    const candidates =
      meta.mediaType === 'anime'
        ? buildAnimeSearchCandidates(media)
        : [{title: meta.title, isStripped: false}];

    let resolvedImdbId = media.imdbId || null;

    // 1. If Cinema has TMDB ID, pull exact imdb_id from TMDB external_ids
    if (!resolvedImdbId && meta.mediaType !== 'anime' && media.tmdbId) {
      resolvedImdbId = await lookupClientTmdbExternalImdbId(media.tmdbId, meta.mediaType);
    }

    // 2. If imdb_id is already known, fetch official score from Cinemeta or user's OMDb key
    if (resolvedImdbId) {
      const cinemetaScore = await fetchCinemetaImdbRating(
        resolvedImdbId,
        isAnimeMovie ? 'movie' : meta.mediaType
      );
      if (typeof cinemetaScore === 'number' && cinemetaScore > 0) {
        const resolved: ResolvedMediaRating = {
          rating: cinemetaScore,
          source: 'imdb',
          imdbId: resolvedImdbId,
          url: `https://www.imdb.com/title/${encodeURIComponent(resolvedImdbId)}/`,
        };
        clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: resolved});
        schedulePersistClientRatings();
        return resolved;
      }
      const omdbDirect = await fetchClientOmdbRating(
        resolvedImdbId,
        meta.title,
        meta.year,
        meta.mediaType,
        isAnimeMovie
      );
      if (omdbDirect) {
        const resolved: ResolvedMediaRating = {
          rating: omdbDirect.rating,
          source: 'imdb',
          imdbId: omdbDirect.imdbId || resolvedImdbId,
          votes: omdbDirect.votes,
          url: `https://www.imdb.com/title/${encodeURIComponent(omdbDirect.imdbId || resolvedImdbId)}/`,
        };
        clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: resolved});
        schedulePersistClientRatings();
        return resolved;
      }
    }

    // 3. Zero-key CORS-safe client lookup: Wikidata P345 + Cinemeta Catalog Search
    const wikidataId = !resolvedImdbId
      ? await lookupClientImdbIdViaWikidata(media, candidates, meta.year, meta.mediaType)
      : null;
    if (wikidataId) {
      resolvedImdbId = wikidataId;
      const cmScore = await fetchCinemetaImdbRating(
        wikidataId,
        isAnimeMovie ? 'movie' : meta.mediaType
      );
      if (typeof cmScore === 'number' && cmScore > 0) {
        const resolved: ResolvedMediaRating = {
          rating: cmScore,
          source: 'imdb',
          imdbId: wikidataId,
          url: `https://www.imdb.com/title/${encodeURIComponent(wikidataId)}/`,
        };
        clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: resolved});
        schedulePersistClientRatings();
        return resolved;
      }
    }

    const cinemetaHit = await lookupClientImdbViaCinemetaSearch(
      candidates,
      meta.year,
      meta.mediaType,
      isAnimeMovie
    );
    if (cinemetaHit && cinemetaHit.rating > 0) {
      const resolved: ResolvedMediaRating = {
        rating: cinemetaHit.rating,
        source: 'imdb',
        imdbId: cinemetaHit.imdbId,
        url: `https://www.imdb.com/title/${encodeURIComponent(cinemetaHit.imdbId)}/`,
      };
      clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: resolved});
      schedulePersistClientRatings();
      return resolved;
    }

    // 4. Native Android IMDb Suggestion fallback + Client OMDb key fallback
    if (!resolvedImdbId) {
      for (const cand of candidates.slice(0, 2)) {
        const nativeSugId = await lookupClientImdbIdViaSuggestion(
          cand.title,
          cand.isStripped ? null : meta.year,
          meta.mediaType,
          isAnimeMovie
        );
        if (nativeSugId) {
          resolvedImdbId = nativeSugId;
          const cmScore = await fetchCinemetaImdbRating(
            nativeSugId,
            isAnimeMovie ? 'movie' : meta.mediaType
          );
          if (typeof cmScore === 'number' && cmScore > 0) {
            const resolved: ResolvedMediaRating = {
              rating: cmScore,
              source: 'imdb',
              imdbId: nativeSugId,
              url: `https://www.imdb.com/title/${encodeURIComponent(nativeSugId)}/`,
            };
            clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: resolved});
            schedulePersistClientRatings();
            return resolved;
          }
          break;
        }
      }
    }

    const clientOmdb = await fetchClientOmdbRating(
      resolvedImdbId,
      meta.title,
      meta.year,
      meta.mediaType,
      isAnimeMovie
    );
    if (clientOmdb) {
      const finalId = clientOmdb.imdbId || resolvedImdbId || null;
      const resolved: ResolvedMediaRating = {
        rating: clientOmdb.rating,
        source: 'imdb',
        imdbId: finalId,
        votes: clientOmdb.votes,
        url: finalId ? `https://www.imdb.com/title/${encodeURIComponent(finalId)}/` : null,
      };
      clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: resolved});
      schedulePersistClientRatings();
      return resolved;
    }

    // 5. Backend /api/ratings/imdb (checks TMDB external_ids, OMDb, Wikidata P345, Cinemeta, and IMDb JSON-LD)
    const serverRes = await fetchImdbRating(
      meta.title,
      meta.year,
      resolvedImdbId || media.imdbId,
      meta.mediaType,
      {altTitle: meta.altTitle, malId: media.idMal, anilistId: media.id}
    );

    if (
      serverRes &&
      typeof serverRes.rating === 'number' &&
      serverRes.rating > 0 &&
      serverRes.source !== 'tmdb'
    ) {
      const resolved: ResolvedMediaRating = {
        rating: serverRes.rating,
        source: 'imdb',
        imdbId: serverRes.imdbId || resolvedImdbId || media.imdbId || null,
        votes: serverRes.votes,
        url: serverRes.url || null,
      };
      clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: resolved});
      schedulePersistClientRatings();
      return resolved;
    }

    // 6. Strict Fallback Rule when no IMDb score exists yet:
    //    - Anime: plain numeric fallback from MAL / AniList (UI omits 'MAL' label)
    //    - Movies & Series: TMDB score
    if (meta.mediaType === 'anime') {
      const malScore = media.idMal ? await fetchMalScore(media.idMal) : null;
      if (typeof malScore === 'number' && malScore > 0) {
        const fallbackMal: ResolvedMediaRating = {
          rating: malScore,
          source: 'mal',
          imdbId: serverRes?.imdbId || resolvedImdbId || media.imdbId || null,
        };
        clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: fallbackMal});
        schedulePersistClientRatings();
        return fallbackMal;
      }
      if (typeof media.averageScore === 'number' && media.averageScore > 0) {
        const scaledMal: ResolvedMediaRating = {
          rating: Math.round((media.averageScore / 10) * 10) / 10,
          source: 'mal',
          imdbId: serverRes?.imdbId || resolvedImdbId || media.imdbId || null,
        };
        clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: scaledMal});
        schedulePersistClientRatings();
        return scaledMal;
      }
    } else {
      const tmdbFallbackScore =
        (typeof media.tmdbRating === 'number' && media.tmdbRating > 0
          ? media.tmdbRating
          : null) ??
        (serverRes && typeof serverRes.rating === 'number' && serverRes.rating > 0
          ? serverRes.rating
          : null);
      if (tmdbFallbackScore !== null) {
        const fallbackTmdb: ResolvedMediaRating = {
          rating: Math.round(tmdbFallbackScore * 10) / 10,
          source: 'tmdb',
          imdbId: serverRes?.imdbId || resolvedImdbId || media.imdbId || null,
        };
        clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: fallbackTmdb});
        schedulePersistClientRatings();
        return fallbackTmdb;
      }
    }

    clientRatingMemCache.set(meta.cacheKey, {ts: Date.now(), value: null});
    schedulePersistClientRatings();
    return null;
  }).finally(() => {
    clientRatingInFlight.delete(meta.cacheKey);
  });

  clientRatingInFlight.set(meta.cacheKey, task);
  return task;
}

export async function fetchAnimeEpisodesAndArcs(params: {
  anilistId: number;
  malId?: number | null;
  title: string;
  englishTitle?: string | null;
  romajiTitle?: string | null;
  synonyms?: string[] | null;
  totalEpisodes?: number | null;
}): Promise<{episodes: AnimeEpisodeInfo[]; arcs: StoryArc[]}> {
  try {
    const resolved = await resolveCompleteAnimeEpisodes({
      anilistId: params.anilistId,
      malId: params.malId,
      title: params.title,
      englishTitle: params.englishTitle,
      romajiTitle: params.romajiTitle,
      synonyms: params.synonyms,
      totalEpisodes: params.totalEpisodes,
    });
    if (resolved.episodes.length > 0) {
      return resolved;
    }
  } catch {
    // Fall through to backend endpoint fallback
  }

  if (!params.malId) {
    return {episodes: [], arcs: []};
  }

  try {
    const qs = new URLSearchParams();
    if (params.totalEpisodes) qs.set('total', String(params.totalEpisodes));
    if (params.title) qs.set('title', params.title);
    const res = await fetch(
      apiUrl(`/api/anime/${params.malId}/episodes?${qs.toString()}`),
      {signal: AbortSignal.timeout(12000)}
    );
    if (!res.ok) return {episodes: [], arcs: []};
    const json = (await res.json()) as {
      ok?: boolean;
      episodes?: AnimeEpisodeInfo[];
      arcs?: StoryArc[];
    };
    return {episodes: json.episodes ?? [], arcs: json.arcs ?? []};
  } catch {
    return {episodes: [], arcs: []};
  }
}

const streamSearchProbeCache = new Map<
  string,
  {ts: number; results: Record<string, {available: boolean; status?: number}>}
>();

export async function checkStreamLinksAvailability(
  links: {id: string; url: string; mode?: 'direct' | 'search'; title?: string}[],
  options?: {mode?: 'direct' | 'search'; title?: string; altTitle?: string}
): Promise<Record<string, {available: boolean; status?: number}>> {
  if (links.length === 0) return {};
  const mode = options?.mode ?? 'direct';
  const slice = links.slice(0, 24);
  const cacheKey =
    mode === 'search'
      ? `${options?.title || ''}:${slice.map((l) => `${l.id}=${l.url}`).join('|')}`
      : '';
  if (cacheKey) {
    const cached = streamSearchProbeCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 15 * 60 * 1000) {
      return cached.results;
    }
  }
  try {
    const token = await getFirebaseIdToken();
    const res = await fetch(apiUrl('/api/stream/check-availability'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? {Authorization: `Bearer ${token}`} : {}),
      },
      body: JSON.stringify({
        links: slice,
        mode,
        ...(options?.title ? {title: options.title} : {}),
        ...(options?.altTitle ? {altTitle: options.altTitle} : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return {};
    const json = (await res.json()) as {
      ok?: boolean;
      results?: Record<string, {available: boolean; status?: number}>;
    };
    const results = json.results ?? {};
    if (cacheKey && Object.keys(results).length > 0) {
      if (streamSearchProbeCache.size > 150) {
        const oldest = streamSearchProbeCache.keys().next().value;
        if (oldest !== undefined) streamSearchProbeCache.delete(oldest);
      }
      streamSearchProbeCache.set(cacheKey, {ts: Date.now(), results});
    }
    return results;
  } catch {
    return {};
  }
}

export async function fetchServerVersionInfo(): Promise<{version: string} | null> {
  try {
    const res = await fetch(apiUrl('/api/version'), {signal: AbortSignal.timeout(5000)});
    if (!res.ok) return null;
    const json = (await res.json()) as {ok?: boolean; version?: string};
    return json.version ? {version: normalizeVersionLabel(json.version)} : null;
  } catch {
    return null;
  }
}

async function lookupClientAniListArt(title: string): Promise<{
  siteUrl?: string;
  coverLarge?: string;
  bannerImage?: string;
  characters: {name: string; image: string}[];
} | null> {
  try {
    const query = `
      query ($search: String) {
        Media(search: $search, type: ANIME, isAdult: false) {
          siteUrl
          coverImage { extraLarge large }
          bannerImage
          characters(sort: FAVOURITES_DESC, perPage: 2) {
            nodes {
              name { full }
              image { large }
            }
          }
        }
      }
    `;
    const endpoint = hasConfiguredCloudBackend() ? apiUrl('/api/anilist') : 'https://graphql.anilist.co';
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify({query, variables: {search: title}}),
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      data?: {
        Media?: {
          siteUrl?: string;
          coverImage?: {extraLarge?: string; large?: string};
          bannerImage?: string;
          characters?: {nodes?: {name?: {full?: string}; image?: {large?: string}}[]};
        };
      };
    };
    const m = json.data?.Media;
    if (!m) return null;
    return {
      siteUrl: m.siteUrl,
      coverLarge: m.coverImage?.extraLarge || m.coverImage?.large,
      bannerImage: m.bannerImage,
      characters: (m.characters?.nodes ?? [])
        .filter((c) => Boolean(c.image?.large))
        .map((c) => ({name: c.name?.full || 'Character', image: c.image!.large!})),
    };
  } catch {
    return null;
  }
}

async function generateWallpapersClientFallback(params: {
  theme: ThemeOption;
  recentAnime: {title: string; status: string}[];
  favoriteAnime: {title: string; rating: number | null; mustWatch: boolean}[];
  focusTitle: string;
  formatFilter: 'all' | WallpaperFormat;
  aiConfig: AIKeyConfig;
}): Promise<WallpaperSuggestion[]> {
  const recentText =
    params.recentAnime.length > 0
      ? params.recentAnime.map((a) => `- ${a.title} (${a.status})`).join('\n')
      : '- Jujutsu Kaisen\n- Solo Leveling\n- Cyberpunk: Edgerunners\n- Chainsaw Man';
  const favText =
    params.favoriteAnime.length > 0
      ? params.favoriteAnime.map((a) => `- ${a.title}${a.rating ? ` (${a.rating}/10)` : ''}`).join('\n')
      : 'None tagged yet.';

  const formatInstruction =
    params.formatFilter === 'all'
      ? 'Generate 6 suggestions balanced across format="pfp" (1:1), format="phone" (9:16), and format="desktop" (16:9).'
      : `Generate 6 suggestions strictly using format="${params.formatFilter}".`;

  const prompt = [
    `Active Ryuxy Theme: "${params.theme.name}" (${params.theme.subtitle}).`,
    params.focusTitle ? `Focus strictly on: "${params.focusTitle}".` : 'Use the user anime lists below.',
    formatInstruction,
    `Return strict JSON: { "suggestions": [{ "animeTitle": string, "conceptTitle": string, "characterOrScene": string, "format": "pfp"|"phone"|"desktop", "aspectRatio": "1:1"|"9:16"|"16:9", "vibeTags": string[], "colorMood": string, "pinterestQuery": string, "wallhavenQuery": string, "reason": string }] }`,
    `Recently Watched:\n${recentText}`,
    `Favorites:\n${favText}`,
  ].join('\n\n');

  const parsed = await callDirectAiJson<{
    suggestions?: {
      animeTitle: string;
      conceptTitle: string;
      characterOrScene: string;
      format: string;
      aspectRatio: string;
      vibeTags: string[];
      colorMood: string;
      pinterestQuery: string;
      wallhavenQuery: string;
      reason: string;
    }[];
  }>(params.aiConfig, prompt, 20000);

  const rawList = (parsed.suggestions ?? []).slice(0, 6);
  const titleCache = new Map<string, Awaited<ReturnType<typeof lookupClientAniListArt>>>();
  await Promise.allSettled(
    Array.from(new Set(rawList.map((s) => s.animeTitle))).map(async (t) => {
      titleCache.set(t, await lookupClientAniListArt(t));
    })
  );

  return rawList.map((item, idx) => {
    const normalizedFormat: WallpaperFormat =
      item.format === 'pfp' || item.aspectRatio === '1:1'
        ? 'pfp'
        : item.format === 'desktop' || item.aspectRatio === '16:9'
        ? 'desktop'
        : 'phone';
    const aspectRatio =
      normalizedFormat === 'pfp' ? '1:1' : normalizedFormat === 'desktop' ? '16:9' : '9:16';
    const pinterestQuery = (item.pinterestQuery || `${item.animeTitle} ${normalizedFormat} aesthetic`).trim();
    const wallhavenQuery = (item.wallhavenQuery || item.animeTitle).trim();
    const pinterestUrl = `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(pinterestQuery)}`;
    const wallhavenUrl = `https://wallhaven.cc/search?q=${encodeURIComponent(wallhavenQuery)}&categories=010&purity=100`;

    const ani = titleCache.get(item.animeTitle) ?? null;
    const artworkOptions: WallpaperArtworkOption[] = [];
    if (ani?.characters?.length) {
      for (const c of ani.characters) {
        artworkOptions.push({
          label: `Character: ${c.name}`,
          imageUrl: c.image,
          sourceUrl: ani.siteUrl || pinterestUrl,
        });
      }
    }
    if (ani?.bannerImage) {
      artworkOptions.push({
        label: 'AniList Banner',
        imageUrl: ani.bannerImage,
        sourceUrl: ani.siteUrl || pinterestUrl,
      });
    }
    if (ani?.coverLarge) {
      artworkOptions.push({
        label: 'AniList Cover',
        imageUrl: ani.coverLarge,
        sourceUrl: ani.siteUrl || pinterestUrl,
      });
    }

    const previewImageUrl =
      normalizedFormat === 'pfp'
        ? ani?.characters?.[0]?.image || ani?.coverLarge
        : normalizedFormat === 'desktop'
        ? ani?.bannerImage || ani?.coverLarge
        : ani?.coverLarge || ani?.characters?.[0]?.image;

    return {
      id: `wp-local-${Date.now().toString(36)}-${idx}`,
      animeTitle: item.animeTitle,
      conceptTitle: item.conceptTitle,
      characterOrScene: item.characterOrScene,
      format: normalizedFormat,
      aspectRatio,
      vibeTags: (item.vibeTags ?? []).slice(0, 4),
      colorMood: item.colorMood || params.theme.name,
      pinterestQuery,
      wallhavenQuery,
      reason: item.reason,
      pinterestUrl,
      wallhavenUrl,
      anilistUrl: ani?.siteUrl,
      previewImageUrl,
      artworkOptions,
    };
  });
}

export async function fetchAiWallpapers(params: {
  themeId: ThemeId;
  watchlist: WatchlistEntry[];
  focusTitle?: string;
  formatFilter?: 'all' | WallpaperFormat;
  apiKey?: string;
  aiProvider?: AIProviderId;
  aiModel?: string;
  aiBaseUrl?: string;
  onStatusChange?: (msg: string) => void;
}): Promise<WallpaperSuggestion[]> {
  const theme = getThemeMeta(params.themeId);
  const animeOnly = params.watchlist.filter(
    (w) => w.mediaType !== 'MANGA' && w.format !== 'MANGA' && w.format !== 'NOVEL' && w.format !== 'ONE_SHOT'
  );
  const recentAnime = animeOnly
    .filter((w) => w.status === 'watching' || w.status === 'completed')
    .slice(0, 12)
    .map((w) => ({title: w.title, status: w.status}));

  const favoriteAnime = animeOnly
    .filter((w) => w.mustWatch || (typeof w.rating === 'number' && w.rating >= 8))
    .slice(0, 12)
    .map((w) => ({
      title: w.title,
      rating: w.rating ?? null,
      mustWatch: Boolean(w.mustWatch),
    }));

  const aiCfg: AIKeyConfig = {
    apiKey: params.apiKey,
    provider: params.aiProvider,
    model: params.aiModel,
    baseUrl: params.aiBaseUrl,
  };

  try {
    const data = await fetchJsonWithWakeRetry<{
      ok?: boolean;
      suggestions?: WallpaperSuggestion[];
      error?: string;
    }>(
      '/api/ai/wallpapers',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAiHeaders(aiCfg),
        },
        body: JSON.stringify({
          themeName: theme.name,
          themeSubtitle: theme.subtitle,
          focusTitle: params.focusTitle?.trim() || '',
          formatFilter: params.formatFilter ?? 'all',
          recentAnime,
          favoriteAnime,
        }),
      },
      params.onStatusChange
    );

    if (!data.ok) {
      throw new Error(data.error || 'Wallpaper & PFP Studio failed.');
    }
    return data.suggestions ?? [];
  } catch (err) {
    if (params.apiKey?.trim()) {
      const provider = detectAiProviderFromKey(params.apiKey, params.aiProvider);
      params.onStatusChange?.(
        `Backend sleeping — generating directly with your ${AI_PROVIDER_CONFIGS[provider].label} key...`
      );
      return generateWallpapersClientFallback({
        theme,
        recentAnime,
        favoriteAnime,
        focusTitle: params.focusTitle?.trim() || '',
        formatFilter: params.formatFilter ?? 'all',
        aiConfig: aiCfg,
      });
    }
    throw new Error(
      err instanceof Error
        ? `${err.message} (Tip: add your AI API key in Profile → AI & Key for instant direct fallback.)`
        : 'AI server unreachable right now.'
    );
  }
}

