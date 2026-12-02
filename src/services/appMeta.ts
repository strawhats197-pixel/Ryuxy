import {App as CapApp} from '@capacitor/app';
import {Capacitor, PluginListenerHandle, registerPlugin} from '@capacitor/core';
import {GoogleGenAI, Type} from '@google/genai';
import {getFirebaseIdToken} from '../lib/firebase';
import {
  AnimeEpisodeInfo,
  BgMode,
  CatchMeUpResult,
  CustomThemeHex,
  FillerRange,
  FontPreset,
  GitHubReleaseAsset,
  GitHubReleaseInfo,
  ImdbRating,
  MediaType,
  SeasonalRankName,
  StoryArc,
  ThemeId,
  WallpaperArtworkOption,
  WallpaperFormat,
  WallpaperSuggestion,
  WatchlistEntry,
  WatchStatus,
} from '../types/anime';

export const GITHUB_RELEASE_REPO = 'strawhats197-pixel/Ryuxy';
export const APP_VERSION = (import.meta.env.VITE_APP_VERSION || 'v1.0.0').trim();
export const BUILD_DATE = '2026-12-01';
const GEMINI_MODEL = 'gemini-2.5-flash';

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

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const isCapacitorNative =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()
    );
  const configuredBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (isCapacitorNative && configuredBase) {
    return `${configuredBase}${cleanPath}`;
  }
  return cleanPath;
}

export async function wakeBackendServer(): Promise<boolean> {
  try {
    const res = await fetch(apiUrl('/api/health'), {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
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
      const json = (await res.json()) as T & {ok?: boolean; error?: string};
      if (!res.ok) {
        throw new Error(json.error || `Server returned ${res.status}`);
      }
      return json;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : '';
      const isNetworkOrColdStart =
        msg.includes('Failed to fetch') ||
        msg.includes('NetworkError') ||
        msg.includes('aborted') ||
        msg.includes('timeout') ||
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
  textHex: string;
  swatchHexes?: [string, string, string];
  modePalettes?: Partial<Record<BgMode, ThemeModePalette>>;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'crimson',
    name: 'Ryuxy Crimson',
    subtitle: 'Obsidian slate & vivid crimson',
    bgHex: '#0F1115',
    sidebarHex: '#13161D',
    surfaceHex: '#171A23',
    surfaceHoverHex: '#212533',
    accentHex: '#E11D48',
    accentHoverHex: '#BE123C',
    secondaryHex: '#F97316',
    glowHex: '#FB7185',
    textHex: '#F1F5F9',
  },
  {
    id: 'shadow_monarch',
    name: 'Shadow Monarch',
    subtitle: 'Arise indigo & neon electric cyan',
    bgHex: '#090D16',
    sidebarHex: '#0D1320',
    surfaceHex: '#111829',
    surfaceHoverHex: '#19233B',
    accentHex: '#3B82F6',
    accentHoverHex: '#2563EB',
    secondaryHex: '#06B6D4',
    glowHex: '#60A5FA',
    textHex: '#F1F5F9',
  },
  {
    id: 'hollow_purple',
    name: 'Hollow Purple',
    subtitle: 'Limitless violet & magenta surge',
    bgHex: '#0F0B17',
    sidebarHex: '#140E21',
    surfaceHex: '#181227',
    surfaceHoverHex: '#241A3B',
    accentHex: '#8B5CF6',
    accentHoverHex: '#7C3AED',
    secondaryHex: '#EC4899',
    glowHex: '#C084FC',
    textHex: '#F1F5F9',
  },
  {
    id: 'sun_breathing',
    name: 'Sun Breathing',
    subtitle: 'Solar gold & vermilion flame',
    bgHex: '#140E0A',
    sidebarHex: '#1B120C',
    surfaceHex: '#211710',
    surfaceHoverHex: '#302117',
    accentHex: '#F97316',
    accentHoverHex: '#EA580C',
    secondaryHex: '#FACC15',
    glowHex: '#FACC15',
    textHex: '#FEF9EE',
    swatchHexes: ['#140E0A', '#F97316', '#FACC15'],
    modePalettes: {
      slate: {
        bgHex: '#140E0A',
        sidebarHex: '#1B120C',
        surfaceHex: '#211710',
        surfaceHoverHex: '#302117',
        borderHex: 'rgba(250, 204, 21, 0.16)',
        accentHex: '#F97316',
        accentHoverHex: '#EA580C',
        secondaryHex: '#FACC15',
        glowHex: '#FACC15',
        textHex: '#FEF9EE',
        mutedTextHex: '#D6B998',
        dockBg: 'rgba(33, 23, 16, 0.88)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#0A0603',
        surfaceHex: '#140E0A',
        surfaceHoverHex: '#241810',
        borderHex: 'rgba(249, 115, 22, 0.18)',
        accentHex: '#F97316',
        accentHoverHex: '#EA580C',
        secondaryHex: '#FACC15',
        glowHex: '#FACC15',
        textHex: '#FEF9EE',
        mutedTextHex: '#D6B998',
        dockBg: 'rgba(20, 14, 10, 0.90)',
      },
      light: {
        bgHex: '#FFFBEB',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#FEF3C7',
        borderHex: '#FDE68A',
        accentHex: '#EA580C',
        accentHoverHex: '#C2410C',
        secondaryHex: '#F59E0B',
        glowHex: '#F59E0B',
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
    subtitle: 'Deep emerald obsidian & fresh mint',
    bgHex: '#0B1D17',
    sidebarHex: '#0D261E',
    surfaceHex: '#0F3D36',
    surfaceHoverHex: '#155148',
    accentHex: '#1CA88A',
    accentHoverHex: '#158970',
    secondaryHex: '#7FE0C7',
    glowHex: '#7FE0C7',
    textHex: '#F0FDF9',
    swatchHexes: ['#0B1D17', '#1CA88A', '#7FE0C7'],
    modePalettes: {
      slate: {
        bgHex: '#0B1D17',
        sidebarHex: '#0D261E',
        surfaceHex: '#0F3D36',
        surfaceHoverHex: '#155148',
        borderHex: 'rgba(127, 224, 199, 0.16)',
        accentHex: '#1CA88A',
        accentHoverHex: '#158970',
        secondaryHex: '#7FE0C7',
        glowHex: '#7FE0C7',
        textHex: '#F0FDF9',
        mutedTextHex: '#9FD9CA',
        dockBg: 'rgba(15, 61, 54, 0.88)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#050E0B',
        surfaceHex: '#0B1D17',
        surfaceHoverHex: '#112D24',
        borderHex: 'rgba(127, 224, 199, 0.14)',
        accentHex: '#1CA88A',
        accentHoverHex: '#158970',
        secondaryHex: '#7FE0C7',
        glowHex: '#7FE0C7',
        textHex: '#F0FDF9',
        mutedTextHex: '#93CEC0',
        dockBg: 'rgba(11, 29, 23, 0.90)',
      },
      light: {
        bgHex: '#F3FCF9',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#E6F9F3',
        borderHex: '#CFF5EA',
        accentHex: '#0F6B5B',
        accentHoverHex: '#0B5447',
        secondaryHex: '#1CA88A',
        glowHex: '#1CA88A',
        textHex: '#0B1D17',
        mutedTextHex: '#35665B',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#CFF5EA',
      },
    },
  },
  {
    id: 'gear_5_dawn',
    name: 'Gear 5 Dawn',
    subtitle: 'Celestial sky blue & liberation gold',
    bgHex: '#0A121E',
    sidebarHex: '#0E192A',
    surfaceHex: '#121F33',
    surfaceHoverHex: '#1A2D4A',
    accentHex: '#38BDF8',
    accentHoverHex: '#0284C7',
    secondaryHex: '#FDE047',
    glowHex: '#FDE047',
    textHex: '#F0F9FF',
    swatchHexes: ['#0A121E', '#38BDF8', '#FDE047'],
    modePalettes: {
      slate: {
        bgHex: '#0A121E',
        sidebarHex: '#0E192A',
        surfaceHex: '#121F33',
        surfaceHoverHex: '#1A2D4A',
        borderHex: 'rgba(56, 189, 248, 0.16)',
        accentHex: '#38BDF8',
        accentHoverHex: '#0284C7',
        secondaryHex: '#FDE047',
        glowHex: '#FDE047',
        textHex: '#F0F9FF',
        mutedTextHex: '#93C5FD',
        dockBg: 'rgba(18, 31, 51, 0.88)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#050A12',
        surfaceHex: '#0A121E',
        surfaceHoverHex: '#122036',
        borderHex: 'rgba(56, 189, 248, 0.16)',
        accentHex: '#38BDF8',
        accentHoverHex: '#0284C7',
        secondaryHex: '#FDE047',
        glowHex: '#FDE047',
        textHex: '#F0F9FF',
        mutedTextHex: '#93C5FD',
        dockBg: 'rgba(10, 18, 30, 0.90)',
      },
      light: {
        bgHex: '#F0F9FF',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#E0F2FE',
        borderHex: '#BAE6FD',
        accentHex: '#0284C7',
        accentHoverHex: '#0369A1',
        secondaryHex: '#EAB308',
        glowHex: '#38BDF8',
        textHex: '#082F49',
        mutedTextHex: '#075985',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#E0F2FE',
      },
    },
  },
  {
    id: 'aizen_eclipse',
    name: 'Aizen Eclipse',
    subtitle: 'Luminous royal iris & electric orchid',
    bgHex: '#120C24',
    sidebarHex: '#17102E',
    surfaceHex: '#1E1538',
    surfaceHoverHex: '#2A1E4D',
    accentHex: '#A855F7',
    accentHoverHex: '#9333EA',
    secondaryHex: '#E879F9',
    glowHex: '#E879F9',
    textHex: '#FAF5FF',
    swatchHexes: ['#1E1538', '#A855F7', '#E879F9'],
    modePalettes: {
      slate: {
        bgHex: '#120C24',
        sidebarHex: '#17102E',
        surfaceHex: '#1E1538',
        surfaceHoverHex: '#2A1E4D',
        borderHex: 'rgba(232, 121, 249, 0.18)',
        accentHex: '#A855F7',
        accentHoverHex: '#9333EA',
        secondaryHex: '#E879F9',
        glowHex: '#E879F9',
        textHex: '#FAF5FF',
        mutedTextHex: '#C4B5FD',
        dockBg: 'rgba(30, 21, 56, 0.88)',
      },
      amoled: {
        bgHex: '#000000',
        sidebarHex: '#0A0614',
        surfaceHex: '#140E26',
        surfaceHoverHex: '#20173B',
        borderHex: 'rgba(192, 132, 252, 0.16)',
        accentHex: '#C084FC',
        accentHoverHex: '#A855F7',
        secondaryHex: '#E879F9',
        glowHex: '#E879F9',
        textHex: '#FAF5FF',
        mutedTextHex: '#C4B5FD',
        dockBg: 'rgba(20, 14, 38, 0.90)',
      },
      light: {
        bgHex: '#FAF5FF',
        sidebarHex: '#FFFFFF',
        surfaceHex: '#FFFFFF',
        surfaceHoverHex: '#F3E8FF',
        borderHex: '#F3E8FF',
        accentHex: '#9333EA',
        accentHoverHex: '#7E22CE',
        secondaryHex: '#C084FC',
        glowHex: '#C084FC',
        textHex: '#1E1035',
        mutedTextHex: '#5B3E80',
        dockBg: 'rgba(255, 255, 255, 0.92)',
        softBgHex: '#F3E8FF',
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
  astral_lavender: 'aizen_eclipse',
  lavender_fog: 'aizen_eclipse',
  gear_5: 'gear_5_dawn',
  gold: 'sun_breathing',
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
      : '#0B0F19');
  const sidebar =
    modePalette?.sidebarHex ?? (isLight ? '#FFFFFF' : isAmoled ? '#050507' : '#0F1524');
  const surface =
    modePalette?.surfaceHex ?? (isLight ? '#FFFFFF' : isAmoled ? '#0A0A0C' : '#111827');
  const surfaceHover =
    modePalette?.surfaceHoverHex ?? (isLight ? '#F1F5F9' : isAmoled ? '#14151B' : '#1D273B');
  const borderCol =
    modePalette?.borderHex ?? (isLight ? '#E2E8F0' : 'rgba(255, 255, 255, 0.1)');
  const textCol = modePalette?.textHex ?? (isLight ? '#0F172A' : preset.textHex);
  const mutedTextCol = modePalette?.mutedTextHex ?? (isLight ? '#475569' : '#94A3B8');
  const dockBg =
    modePalette?.dockBg ??
    (isLight
      ? 'rgba(255, 255, 255, 0.88)'
      : isAmoled
      ? 'rgba(10, 10, 12, 0.88)'
      : 'rgba(17, 24, 39, 0.84)');
  const accentSoft = modePalette?.softBgHex ?? hexToRgba(accent, isLight ? 0.12 : 0.18);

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
  root.style.setProperty('--accent-color', accent);
  root.style.setProperty('--accent-rgb', hexToRgbTriplet(accent));
  root.style.setProperty('--rx-accent', accent);
  root.style.setProperty('--rx-accent-hover', accentHover);
  root.style.setProperty('--accent-glow', glow);
  root.style.setProperty('--rx-accent-bright', isLight ? accent : glow);
  root.style.setProperty('--rx-accent-text', isLight ? accent : glow);
  root.style.setProperty('--rx-accent-soft', accentSoft);
  root.style.setProperty('--rx-accent-glow', hexToRgba(accent, 0.4));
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

// Astral Rank & Lifetime Level Engine
export const SEASONAL_RANK_TIERS: {name: SeasonalRankName; minXp: number; color: string}[] = [
  {name: 'Spark', minXp: 0, color: '#94A3B8'},
  {name: 'Ember', minXp: 1000, color: '#FB923C'},
  {name: 'Flame', minXp: 2500, color: '#F97316'},
  {name: 'Nova', minXp: 4800, color: '#E11D48'},
  {name: 'Eclipse', minXp: 7800, color: '#8B5CF6'},
  {name: 'Celestial', minXp: 11200, color: '#38BDF8'},
  {name: 'Transcendent', minXp: 15000, color: '#FACC15'},
];

export const LIFETIME_LEVEL_STEPS_1_TO_15 = [
  0, // L1
  150, // L2
  250, // L3
  350, // L4
  450, // L5
  550, // L6
  650, // L7
  750, // L8
  850, // L9
  950, // L10
  1050, // L11
  1150, // L12
  1250, // L13
  1350, // L14
  1500, // L15
] as const;

export const LIFETIME_LEVEL_THRESHOLDS = [
  0, 150, 400, 750, 1200, 1750, 2400, 3150, 4000, 4950, 6000, 7150, 8400, 9750, 11250,
] as const;

export function getStepXpForLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  if (safe === 1) return 0;
  if (safe <= 15) return LIFETIME_LEVEL_STEPS_1_TO_15[safe - 1];
  return 1500 + 200 * (safe - 15);
}

export function getCumulativeXpForLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  if (safe <= 15) return LIFETIME_LEVEL_THRESHOLDS[safe - 1];
  const k = safe - 15;
  return 11250 + 1500 * k + 100 * k * (k + 1);
}

export function computeLifetimeLevel(lifetimeXP: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  stepXp: number;
  progressPct: number;
} {
  const xp = Math.max(0, Math.floor(lifetimeXP));
  let level = 1;
  if (xp < 11250) {
    for (let i = LIFETIME_LEVEL_THRESHOLDS.length - 1; i >= 0; i -= 1) {
      if (xp >= LIFETIME_LEVEL_THRESHOLDS[i]) {
        level = i + 1;
        break;
      }
    }
  } else {
    level = 15;
    while (getCumulativeXpForLevel(level + 1) <= xp && level < 10000) {
      level += 1;
    }
  }
  const currentFloor = getCumulativeXpForLevel(level);
  const nextCeil = getCumulativeXpForLevel(level + 1);
  const stepXp = Math.max(1, nextCeil - currentFloor);
  const progressPct = Math.min(100, Math.max(0, Math.round(((xp - currentFloor) / stepXp) * 100)));
  return {level, currentLevelXp: currentFloor, nextLevelXp: nextCeil, stepXp, progressPct};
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

export function computeSeasonalRank(seasonalXP: number): {
  rank: SeasonalRankName;
  color: string;
  nextRank: SeasonalRankName | null;
  nextThreshold: number | null;
  progressPct: number;
} {
  const xp = Math.max(0, Math.floor(seasonalXP));
  let idx = 0;
  for (let i = SEASONAL_RANK_TIERS.length - 1; i >= 0; i -= 1) {
    if (xp >= SEASONAL_RANK_TIERS[i].minXp) {
      idx = i;
      break;
    }
  }
  const current = SEASONAL_RANK_TIERS[idx];
  const next = SEASONAL_RANK_TIERS[idx + 1] ?? null;
  const progressPct = next
    ? Math.min(100, Math.max(0, Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100)))
    : 100;
  return {
    rank: current.name,
    color: current.color,
    nextRank: next?.name ?? null,
    nextThreshold: next?.minXp ?? null,
    progressPct,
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
  if (isNativeAndroid) {
    try {
      const info = await CapApp.getInfo();
      const rawVersion = (info.version || '').trim();
      return {
        version: rawVersion ? normalizeVersionLabel(rawVersion) : APP_VERSION,
        build: String(info.build || '1'),
        isNativeAndroid: true,
      };
    } catch {
      return {
        version: APP_VERSION,
        build: '1',
        isNativeAndroid: true,
      };
    }
  }
  return {
    version: normalizeVersionLabel(APP_VERSION),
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
      if (lower.includes('release')) s += 2;
      if (lower.includes('universal') || lower.includes('arm64')) s += 1;
      return s;
    };
    return score(b) - score(a);
  });

  return candidates[0];
}

export async function fetchLatestGithubRelease(
  repo: string = GITHUB_RELEASE_REPO,
  installedVersionOverride?: string
): Promise<GitHubReleaseInfo> {
  const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(cleanRepo)) {
    throw new Error('Enter a valid GitHub repository in owner/repo format.');
  }

  const installedVersion =
    installedVersionOverride?.trim() || (await getInstalledAppInfo()).version;

  const res = await fetch(`https://api.github.com/repos/${cleanRepo}/releases/latest`, {
    headers: {Accept: 'application/vnd.github+json'},
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });

  if (res.status === 404) {
    return {
      tagName: installedVersion,
      name: installedVersion,
      htmlUrl: `https://github.com/${cleanRepo}/releases`,
      publishedAt: '',
      body: '',
      hasUpdate: false,
      installedVersion,
      apkAsset: null,
      noPublishedRelease: true,
    };
  }
  if (!res.ok) {
    throw new Error(`GitHub check failed (${res.status}).`);
  }

  const data = (await res.json()) as {
    tag_name?: string;
    name?: string;
    html_url?: string;
    published_at?: string;
    body?: string;
    draft?: boolean;
    prerelease?: boolean;
    assets?: RawGithubAsset[];
  };

  if (data.draft || data.prerelease) {
    return {
      tagName: installedVersion,
      name: installedVersion,
      htmlUrl: `https://github.com/${cleanRepo}/releases`,
      publishedAt: '',
      body: '',
      hasUpdate: false,
      installedVersion,
      apkAsset: null,
      noPublishedRelease: true,
    };
  }

  const tagName = normalizeVersionLabel(data.tag_name || data.name || '0.0.0');
  const apkAsset = selectApkAssetFromRelease(data.assets);

  return {
    tagName,
    name: (data.name || tagName).trim(),
    htmlUrl: data.html_url || `https://github.com/${cleanRepo}/releases`,
    publishedAt: data.published_at || '',
    body: data.body || '',
    hasUpdate: compareSemver(tagName, installedVersion) > 0,
    installedVersion,
    apkAsset,
    noPublishedRelease: false,
  };
}

const DISMISSED_UPDATE_TAG_KEY = 'ryuxy_dismissed_update_tag';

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
    fileName: string;
    expectedSize?: number;
  }): Promise<ApkDownloadResult>;
  canRequestPackageInstalls(): Promise<{granted: boolean}>;
  openInstallPermissionSettings(): Promise<{granted: boolean}>;
  installApk(options: {filePath: string}): Promise<{
    started: boolean;
    needsPermission: boolean;
  }>;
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

async function callDirectGeminiJson<T>(apiKey: string, prompt: string, timeoutMs = 15000): Promise<T> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
    apiKey.trim()
  )}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      contents: [{parts: [{text: prompt}]}],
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
  if (!res.ok) {
    throw new Error(json.error?.message || `Gemini API returned ${res.status}`);
  }
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return JSON.parse(rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()) as T;
}

export async function testAiApiKey(apiKey: string): Promise<{ok: boolean; reply?: string; error?: string}> {
  const trimmed = apiKey.trim();
  if (trimmed) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
        trimmed
      )}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({contents: [{parts: [{text: 'Reply with OK in 1 word.'}]}]}),
        signal: AbortSignal.timeout(12000),
      });
      const json = (await res.json()) as {
        candidates?: {content?: {parts?: {text?: string}[]}}[];
        error?: {message?: string};
      };
      if (!res.ok) {
        return {ok: false, error: json.error?.message || `Gemini returned ${res.status}`};
      }
      const reply = (json.candidates?.[0]?.content?.parts?.[0]?.text || 'OK').trim();
      return {ok: true, reply};
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach Gemini API.',
      };
    }
  }

  try {
    return await fetchJsonWithWakeRetry<{ok: boolean; reply?: string; error?: string}>('/api/ai/test', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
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
  onStatusChange?: (msg: string) => void;
}): Promise<AIRecommendation[]> {
  const localKey = params.apiKey?.trim() || '';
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

  // Fast direct client execution whenever user provides their own Gemini API key (bypasses cold-start waits)
  if (localKey) {
    params.onStatusChange?.('Generating tailored picks with Gemini 2.5 Flash...');
    const prompt = [
      `Recommend 5 ${categoryLabel} titles as strict JSON.`,
      `Schema: { "recommendations": [{ "title": string, "originOrFormat": string, "matchScore": integer (70-99), "reason": string }] }`,
      `Do NOT recommend titles already in the user's list if avoidable.`,
      `User mood/request: ${params.mood || 'Top hidden gems with unforgettable pacing'}`,
      `User list:\n${historyText || 'None yet'}`,
    ].join('\n\n');

    const parsed = await callDirectGeminiJson<{recommendations?: AIRecommendation[]}>(
      localKey,
      prompt,
      15000
    );
    return (parsed.recommendations ?? []).slice(0, 5);
  }

  params.onStatusChange?.('Asking Ryuxy AI...');
  const idToken = await getFirebaseIdToken();
  const res = await fetch(apiUrl('/api/ai/recommend'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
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
  const data = (await res.json()) as {
    ok?: boolean;
    recommendations?: AIRecommendation[];
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `AI recommender failed (${res.status}).`);
  }
  return data.recommendations ?? [];
}

export interface RaphaelSuggestion {
  title: string;
  mediaType: MediaType;
  reason: string;
  matchScore: number;
}

export interface RaphaelResponse {
  reply: string;
  detectedTitle: string;
  suggestions: RaphaelSuggestion[];
}

export async function askRaphaelAi(params: {
  query: string;
  imageBase64?: string;
  imageMimeType?: string;
  watchlist: WatchlistEntry[];
  apiKey?: string;
  onStatusChange?: (msg: string) => void;
}): Promise<RaphaelResponse> {
  try {
    const data = await fetchJsonWithWakeRetry<{
      ok?: boolean;
      reply?: string;
      detectedTitle?: string;
      suggestions?: RaphaelSuggestion[];
      error?: string;
    }>(
      '/api/ai/raphael',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(params.apiKey?.trim() ? {'x-gemini-api-key': params.apiKey.trim()} : {}),
        },
        body: JSON.stringify({
          query: params.query,
          imageBase64: params.imageBase64 || '',
          imageMimeType: params.imageMimeType || 'image/jpeg',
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
    if (!data.ok) throw new Error(data.error || 'Raphael AI failed.');
    return {
      reply: data.reply || 'Here is what I found.',
      detectedTitle: data.detectedTitle || '',
      suggestions: data.suggestions ?? [],
    };
  } catch (err) {
    if (!params.apiKey?.trim()) throw err;
    params.onStatusChange?.('Using your direct Gemini key fallback...');
    const ai = new GoogleGenAI({apiKey: params.apiKey.trim()});
    const parts: Array<{text: string} | {inlineData: {data: string; mimeType: string}}> = [
      {
        text: `You are Raphael, Ryuxy's concise anime & manga assistant. Request: "${
          params.query || 'Identify the anime/manga from this screenshot and suggest similar ones'
        }".`,
      },
    ];
    if (params.imageBase64) {
      parts.push({
        inlineData: {
          data: params.imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, ''),
          mimeType: params.imageMimeType || 'image/jpeg',
        },
      });
    }
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{role: 'user', parts}],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {type: Type.STRING},
            detectedTitle: {type: Type.STRING},
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: {type: Type.STRING},
                  mediaType: {type: Type.STRING},
                  reason: {type: Type.STRING},
                  matchScore: {type: Type.INTEGER},
                },
                required: ['title', 'mediaType', 'reason', 'matchScore'],
              },
            },
          },
          required: ['reply', 'detectedTitle', 'suggestions'],
        },
      },
    });
    const parsed = JSON.parse((response.text || '{}').trim()) as Partial<RaphaelResponse>;
    return {
      reply: parsed.reply || 'Here is what I found.',
      detectedTitle: parsed.detectedTitle || '',
      suggestions: (parsed.suggestions ?? []).map((s) => ({
        title: s.title,
        mediaType: s.mediaType === 'MANGA' ? 'MANGA' : 'ANIME',
        reason: s.reason,
        matchScore: Number(s.matchScore) || 88,
      })),
    };
  }
}

export async function fetchCatchMeUp(params: {
  anilistId: number;
  title: string;
  episodeLimit: number;
  mediaType: MediaType;
  apiKey?: string;
}): Promise<CatchMeUpResult> {
  const cacheKey = `ryuxy_catch_up_${params.anilistId}_${params.episodeLimit}`;
  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw) as CatchMeUpResult;
      if (parsed.summary) return parsed;
    }
  } catch {
    // ignore cache miss
  }

  let result: CatchMeUpResult;
  try {
    const data = await fetchJsonWithWakeRetry<CatchMeUpResult & {ok?: boolean; error?: string}>(
      '/api/ai/catch-me-up',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(params.apiKey?.trim() ? {'x-gemini-api-key': params.apiKey.trim()} : {}),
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
    const ai = new GoogleGenAI({apiKey: params.apiKey.trim()});
    const unit = params.mediaType === 'MANGA' ? 'chapter' : 'episode';
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Summarize "${params.title}" strictly up to ${unit} ${params.episodeLimit} with ZERO spoilers beyond ${unit} ${params.episodeLimit}.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {type: Type.STRING},
            keyPoints: {type: Type.ARRAY, items: {type: Type.STRING}},
            whereWeLeftOff: {type: Type.STRING},
          },
          required: ['summary', 'keyPoints', 'whereWeLeftOff'],
        },
      },
    });
    const parsed = JSON.parse((response.text || '{}').trim()) as Partial<CatchMeUpResult>;
    result = {
      episodeLimit: params.episodeLimit,
      summary: parsed.summary || '',
      keyPoints: parsed.keyPoints ?? [],
      whereWeLeftOff: parsed.whereWeLeftOff || '',
      cachedAt: Date.now(),
    };
  }

  try {
    localStorage.setItem(cacheKey, JSON.stringify(result));
  } catch {
    // ignore storage errors
  }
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
}): Promise<NormalizedImportCandidate[]> {
  const data = await fetchJsonWithWakeRetry<{
    ok?: boolean;
    items?: NormalizedImportCandidate[];
    error?: string;
  }>('/api/ai/import-normalize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(params.apiKey?.trim() ? {'x-gemini-api-key': params.apiKey.trim()} : {}),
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
}): Promise<FillerRange[]> {
  const cacheKey = `ryuxy_filler_${params.anilistId}_${params.totalEpisodes}`;
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as FillerRange[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  try {
    const data = await fetchJsonWithWakeRetry<{ok?: boolean; ranges?: FillerRange[]}>(
      '/api/ai/filler-ranges',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(params.apiKey?.trim() ? {'x-gemini-api-key': params.apiKey.trim()} : {}),
        },
        body: JSON.stringify({
          title: params.title,
          totalEpisodes: params.totalEpisodes,
        }),
      }
    );
    const ranges = data.ranges ?? [];
    if (ranges.length > 0) {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(ranges));
      } catch {
        // ignore
      }
    }
    return ranges;
  } catch {
    return [];
  }
}

export async function fetchWrappedPersona(params: {
  stats: Record<string, unknown>;
  apiKey?: string;
}): Promise<{personaTitle: string; tagline: string}> {
  try {
    const data = await fetchJsonWithWakeRetry<{
      ok?: boolean;
      personaTitle?: string;
      tagline?: string;
    }>('/api/ai/wrapped-persona', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.apiKey?.trim() ? {'x-gemini-api-key': params.apiKey.trim()} : {}),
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
  imdbId?: string | null
): Promise<ImdbRating | null> {
  try {
    const qs = new URLSearchParams();
    if (title.trim()) qs.set('title', title.trim());
    if (year) qs.set('year', String(year));
    if (imdbId?.trim()) qs.set('imdbId', imdbId.trim());
    const keys = getStoredCinemaKeys();
    const res = await fetch(apiUrl(`/api/media/imdb?${qs.toString()}`), {
      headers: keys.omdbKey ? {'x-omdb-api-key': keys.omdbKey} : undefined,
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {ok?: boolean; imdb?: ImdbRating | null};
    return json.imdb ?? null;
  } catch {
    return null;
  }
}

export async function fetchAnimeEpisodesAndArcs(params: {
  anilistId: number;
  malId?: number | null;
  title: string;
  totalEpisodes?: number | null;
}): Promise<{episodes: AnimeEpisodeInfo[]; arcs: StoryArc[]}> {
  const cacheKey = `ryuxy_anime_episodes_v1_${params.anilistId}`;
  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        ts: number;
        episodes: AnimeEpisodeInfo[];
        arcs: StoryArc[];
      };
      if (parsed && Date.now() - parsed.ts < 7 * 24 * 60 * 60 * 1000) {
        return {episodes: parsed.episodes ?? [], arcs: parsed.arcs ?? []};
      }
    }
  } catch {
    // ignore cache miss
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
    const episodes = json.episodes ?? [];
    const arcs = json.arcs ?? [];
    try {
      localStorage.setItem(cacheKey, JSON.stringify({ts: Date.now(), episodes, arcs}));
    } catch {
      // ignore storage quota
    }
    return {episodes, arcs};
  } catch {
    return {episodes: [], arcs: []};
  }
}

export async function checkStreamLinksAvailability(
  links: {id: string; url: string}[]
): Promise<Record<string, {available: boolean; status?: number}>> {
  if (links.length === 0) return {};
  try {
    const res = await fetch(apiUrl('/api/stream/check-availability'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({links: links.slice(0, 15)}),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return {};
    const json = (await res.json()) as {
      ok?: boolean;
      results?: Record<string, {available: boolean; status?: number}>;
    };
    return json.results ?? {};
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
    const resp = await fetch('https://graphql.anilist.co', {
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
  apiKey: string;
}): Promise<WallpaperSuggestion[]> {
  const ai = new GoogleGenAI({apiKey: params.apiKey.trim()});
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
    `Recently Watched:\n${recentText}`,
    `Favorites:\n${favText}`,
  ].join('\n\n');

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          suggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                animeTitle: {type: Type.STRING},
                conceptTitle: {type: Type.STRING},
                characterOrScene: {type: Type.STRING},
                format: {type: Type.STRING},
                aspectRatio: {type: Type.STRING},
                vibeTags: {type: Type.ARRAY, items: {type: Type.STRING}},
                colorMood: {type: Type.STRING},
                pinterestQuery: {type: Type.STRING},
                wallhavenQuery: {type: Type.STRING},
                reason: {type: Type.STRING},
              },
              required: [
                'animeTitle',
                'conceptTitle',
                'characterOrScene',
                'format',
                'aspectRatio',
                'vibeTags',
                'colorMood',
                'pinterestQuery',
                'wallhavenQuery',
                'reason',
              ],
            },
          },
        },
        required: ['suggestions'],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{}').trim()) as {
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
  };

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
          ...(params.apiKey?.trim() ? {'x-gemini-api-key': params.apiKey.trim()} : {}),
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
      throw new Error(data.error || 'AI Wallpaper & PFP Finder failed.');
    }
    return data.suggestions ?? [];
  } catch (err) {
    if (params.apiKey?.trim()) {
      params.onStatusChange?.('Backend sleeping — generating directly with your Gemini key...');
      return generateWallpapersClientFallback({
        theme,
        recentAnime,
        favoriteAnime,
        focusTitle: params.focusTitle?.trim() || '',
        formatFilter: params.formatFilter ?? 'all',
        apiKey: params.apiKey,
      });
    }
    throw new Error(
      err instanceof Error
        ? `${err.message} (Tip: add your Gemini API key in Profile → AI & Key for instant offline/direct fallback.)`
        : 'AI server unreachable right now.'
    );
  }
}
