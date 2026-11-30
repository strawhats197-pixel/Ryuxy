import {GoogleGenAI, Type} from '@google/genai';
import {getFirebaseIdToken} from '../lib/firebase';
import {
  BgMode,
  CatchMeUpResult,
  CustomThemeHex,
  FillerRange,
  GitHubReleaseInfo,
  ImdbRating,
  MediaType,
  SeasonalRankName,
  ThemeId,
  WallpaperArtworkOption,
  WallpaperFormat,
  WallpaperSuggestion,
  WatchlistEntry,
  WatchStatus,
} from '../types/anime';

export const APP_VERSION = 'v1.0.0';
export const BUILD_DATE = '2026-11-30';
const GEMINI_MODEL = 'gemini-4-hydrogen';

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
    id: 'cursed_sukuna',
    name: 'Cursed Sukuna',
    subtitle: 'Malevolent ruby & shrine amber',
    bgHex: '#11090C',
    sidebarHex: '#180C11',
    surfaceHex: '#1E1015',
    surfaceHoverHex: '#2C161E',
    accentHex: '#DC2626',
    accentHoverHex: '#B91C1C',
    secondaryHex: '#F59E0B',
    glowHex: '#F87171',
    textHex: '#F1F5F9',
  },
  {
    id: 'arctic_harbor',
    name: 'Arctic Harbor',
    subtitle: 'Deep fjord slate & frosted ice',
    bgHex: '#08131F',
    sidebarHex: '#0D1E30',
    surfaceHex: '#16314A',
    surfaceHoverHex: '#2E4F6B',
    accentHex: '#5F7F98',
    accentHoverHex: '#4B6A82',
    secondaryHex: '#A9BDC9',
    glowHex: '#A9BDC9',
    textHex: '#E8EFF3',
  },
  {
    id: 'midnight_fern',
    name: 'Midnight Fern',
    subtitle: 'Nocturnal moss & frosted sage glass',
    bgHex: '#0A1412',
    sidebarHex: '#10201D',
    surfaceHex: '#17322E',
    surfaceHoverHex: '#27524B',
    accentHex: '#4D7B73',
    accentHoverHex: '#3D665F',
    secondaryHex: '#8FB8AE',
    glowHex: '#8FB8AE',
    textHex: '#DCEBE6',
  },
  {
    id: 'lavender_fog',
    name: 'Lavender Fog',
    subtitle: 'Velvet plum & misty lilac glass',
    bgHex: '#1A161F',
    sidebarHex: '#221D28',
    surfaceHex: '#2F2936',
    surfaceHoverHex: '#584B63',
    accentHex: '#84758D',
    accentHoverHex: '#6E5F77',
    secondaryHex: '#B1A1B3',
    glowHex: '#B1A1B3',
    textHex: '#F4EEF1',
  },
];

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  neon_blue: 'shadow_monarch',
  violet: 'hollow_purple',
  emerald: 'shadow_monarch',
  gear_5: 'crimson',
  gold: 'crimson',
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

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 225;
  const g = parseInt(full.slice(2, 4), 16) || 29;
  const b = parseInt(full.slice(4, 6), 16) || 72;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyThemeToDocument(
  themeId: ThemeId,
  bgMode: BgMode,
  customHex?: CustomThemeHex
): void {
  const root = document.documentElement;
  const normalized = normalizeThemeId(themeId);
  root.dataset.theme = normalized;
  root.dataset.bgMode = bgMode;

  const preset = getThemeMeta(normalized);
  const accent =
    normalized === 'custom' && customHex?.accentColor ? customHex.accentColor : preset.accentHex;
  const accentHover =
    normalized === 'custom' && customHex?.accentColor ? customHex.accentColor : preset.accentHoverHex;
  const glow =
    normalized === 'custom' && customHex?.accentGlow ? customHex.accentGlow : preset.glowHex;
  const baseBg =
    bgMode === 'amoled'
      ? '#000000'
      : normalized === 'custom' && customHex?.bgPrimary
      ? customHex.bgPrimary
      : preset.bgHex;
  const sidebar = bgMode === 'amoled' ? '#050507' : preset.sidebarHex;
  const surface = bgMode === 'amoled' ? '#090A0F' : preset.surfaceHex;
  const surfaceHover = bgMode === 'amoled' ? '#131620' : preset.surfaceHoverHex;

  root.style.setProperty('--bg-primary', baseBg);
  root.style.setProperty('--rx-bg', baseBg);
  root.style.setProperty('--rx-sidebar', sidebar);
  root.style.setProperty('--rx-surface', surface);
  root.style.setProperty('--rx-surface-hover', surfaceHover);
  root.style.setProperty('--rx-text', preset.textHex);
  root.style.setProperty('--accent-color', accent);
  root.style.setProperty('--rx-accent', accent);
  root.style.setProperty('--rx-accent-hover', accentHover);
  root.style.setProperty('--accent-glow', glow);
  root.style.setProperty('--rx-accent-bright', glow);
  root.style.setProperty('--rx-accent-text', glow);
  root.style.setProperty('--rx-accent-soft', hexToRgba(accent, 0.18));
  root.style.setProperty('--rx-accent-glow', hexToRgba(accent, 0.45));
  root.style.setProperty('--rx-secondary', preset.secondaryHex);
  root.style.setProperty('--rx-secondary-soft', hexToRgba(preset.secondaryHex, 0.18));
  root.style.setProperty('--rx-secondary-text', preset.textHex);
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
  {name: 'Ember', minXp: 500, color: '#FB923C'},
  {name: 'Flame', minXp: 1300, color: '#F97316'},
  {name: 'Nova', minXp: 2500, color: '#E11D48'},
  {name: 'Eclipse', minXp: 4200, color: '#8B5CF6'},
  {name: 'Celestial', minXp: 6500, color: '#38BDF8'},
  {name: 'Transcendent', minXp: 9500, color: '#FACC15'},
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
    return 50 * Math.pow(2, safe / 5 - 1);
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

export function compareSemver(latestTag: string, currentTag: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const a = parse(latestTag);
  const b = parse(currentTag);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export async function fetchLatestGithubRelease(repo: string): Promise<GitHubReleaseInfo> {
  const cleanRepo = repo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, '');
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(cleanRepo)) {
    throw new Error('Enter a valid GitHub repository in owner/repo format.');
  }

  const res = await fetch(`https://api.github.com/repos/${cleanRepo}/releases/latest`, {
    headers: {Accept: 'application/vnd.github+json'},
  });
  if (res.status === 404) {
    throw new Error('No published releases found for that repository.');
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
  };
  const tagName = data.tag_name || 'v0.0.0';
  return {
    tagName,
    name: data.name || tagName,
    htmlUrl: data.html_url || `https://github.com/${cleanRepo}/releases`,
    publishedAt: data.published_at || '',
    body: data.body || '',
    hasUpdate: compareSemver(tagName, APP_VERSION) > 0,
  };
}

export interface AIRecommendation {
  title: string;
  originOrFormat: string;
  matchScore: number;
  reason: string;
}

export async function testAiApiKey(apiKey: string): Promise<{ok: boolean; reply?: string; error?: string}> {
  try {
    return await fetchJsonWithWakeRetry<{ok: boolean; reply?: string; error?: string}>('/api/ai/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey.trim() ? {'x-gemini-api-key': apiKey.trim()} : {}),
      },
      body: JSON.stringify({}),
    });
  } catch (err) {
    if (apiKey.trim()) {
      const ai = new GoogleGenAI({apiKey: apiKey.trim()});
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: 'Reply with OK in 1 word.',
      });
      return {ok: true, reply: (response.text || 'OK').trim()};
    }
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
  try {
    const data = await fetchJsonWithWakeRetry<{
      ok?: boolean;
      recommendations?: AIRecommendation[];
      error?: string;
    }>(
      '/api/ai/recommend',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(params.apiKey?.trim() ? {'x-gemini-api-key': params.apiKey.trim()} : {}),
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
      },
      params.onStatusChange
    );
    if (!data.ok) {
      throw new Error(data.error || 'AI recommender failed.');
    }
    return data.recommendations ?? [];
  } catch (err) {
    if (!params.apiKey?.trim()) throw err;

    params.onStatusChange?.('Using your direct Gemini key fallback...');
    const ai = new GoogleGenAI({apiKey: params.apiKey.trim()});
    const historyText = params.watchlist
      .slice(0, 15)
      .map((w) => `- ${w.title} (${w.format}, ${w.status}${w.rating ? `, ${w.rating}/10` : ''})`)
      .join('\n');
    const prompt = [
      `Recommend 5 ${params.mediaType === 'MANGA' ? 'manga / manhwa / manhua' : 'anime'} titles.`,
      `User mood/request: ${params.mood || 'Top hidden gems'}`,
      `User list:\n${historyText || 'None yet'}`,
    ].join('\n\n');

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: {type: Type.STRING},
                  originOrFormat: {type: Type.STRING},
                  matchScore: {type: Type.INTEGER},
                  reason: {type: Type.STRING},
                },
                required: ['title', 'originOrFormat', 'matchScore', 'reason'],
              },
            },
          },
          required: ['recommendations'],
        },
      },
    });
    const parsed = JSON.parse((response.text || '{}').trim()) as {
      recommendations?: AIRecommendation[];
    };
    return parsed.recommendations ?? [];
  }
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

export async function fetchImdbRating(title: string, year?: number | null): Promise<ImdbRating | null> {
  try {
    const qs = new URLSearchParams({title: title.trim()});
    if (year) qs.set('year', String(year));
    const res = await fetch(apiUrl(`/api/media/imdb?${qs.toString()}`), {
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {ok?: boolean; imdb?: ImdbRating | null};
    return json.imdb ?? null;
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
