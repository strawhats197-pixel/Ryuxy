import {GoogleGenAI, Type} from '@google/genai';
import {
  GitHubReleaseInfo,
  MediaType,
  ThemeId,
  WallpaperArtworkOption,
  WallpaperFormat,
  WallpaperSuggestion,
  WatchlistEntry,
} from '../types/anime';

export const APP_VERSION = 'v1.0.0';
export const BUILD_DATE = '2026-11-29';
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

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch(apiUrl(path), {
        ...init,
        signal: AbortSignal.timeout(18000),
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
  return THEME_OPTIONS.find((t) => t.id === id) ?? THEME_OPTIONS[0];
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
