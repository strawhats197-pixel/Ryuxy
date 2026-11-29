import {
  GitHubReleaseInfo,
  MediaType,
  ThemeId,
  WallpaperFormat,
  WallpaperSuggestion,
  WatchlistEntry,
} from '../types/anime';

export const APP_VERSION = 'v1.0.0';
export const BUILD_DATE = '2026-11-29';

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

export interface ThemeOption {
  id: ThemeId;
  name: string;
  subtitle: string;
  bgHex: string;
  surfaceHex: string;
  accentHex: string;
  secondaryHex: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'crimson',
    name: 'Crimson Red',
    subtitle: 'Dark obsidian & vivid crimson',
    bgHex: '#090A0F',
    surfaceHex: '#151722',
    accentHex: '#E11D48',
    secondaryHex: '#F97316',
  },
  {
    id: 'neon_blue',
    name: 'Neon Blue',
    subtitle: 'Midnight navy & electric cyan',
    bgHex: '#060B16',
    surfaceHex: '#0F172A',
    accentHex: '#0284C7',
    secondaryHex: '#06B6D4',
  },
  {
    id: 'violet',
    name: 'Violet Pulse',
    subtitle: 'Obsidian & electric violet',
    bgHex: '#0B0D14',
    surfaceHex: '#151926',
    accentHex: '#7C3AED',
    secondaryHex: '#EC4899',
  },
  {
    id: 'emerald',
    name: 'Emerald Cyber',
    subtitle: 'Dark charcoal & neon emerald',
    bgHex: '#070E0D',
    surfaceHex: '#101F1C',
    accentHex: '#059669',
    secondaryHex: '#14B8A6',
  },
  {
    id: 'gold',
    name: 'Royal Gold',
    subtitle: 'Pitch charcoal & warm amber',
    bgHex: '#0B0A08',
    surfaceHex: '#191611',
    accentHex: '#D97706',
    secondaryHex: '#EA580C',
  },
];

export function getThemeMeta(id: ThemeId): ThemeOption {
  return THEME_OPTIONS.find((t) => t.id === id) ?? THEME_OPTIONS[2];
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
  const res = await fetch(apiUrl('/api/ai/test'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey.trim() ? {'x-gemini-api-key': apiKey.trim()} : {}),
    },
    body: JSON.stringify({}),
  });
  return (await res.json()) as {ok: boolean; reply?: string; error?: string};
}

export async function fetchAiRecommendations(params: {
  mood: string;
  mediaType: MediaType;
  watchlist: WatchlistEntry[];
  apiKey?: string;
}): Promise<AIRecommendation[]> {
  const res = await fetch(apiUrl('/api/ai/recommend'), {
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
  });
  const data = (await res.json()) as {
    ok?: boolean;
    recommendations?: AIRecommendation[];
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'AI recommender failed.');
  }
  return data.recommendations ?? [];
}

export async function fetchAiWallpapers(params: {
  themeId: ThemeId;
  watchlist: WatchlistEntry[];
  focusTitle?: string;
  formatFilter?: 'all' | WallpaperFormat;
  apiKey?: string;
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

  const res = await fetch(apiUrl('/api/ai/wallpapers'), {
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
  });

  const data = (await res.json()) as {
    ok?: boolean;
    suggestions?: WallpaperSuggestion[];
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'AI Wallpaper & PFP Finder failed.');
  }
  return data.suggestions ?? [];
}
