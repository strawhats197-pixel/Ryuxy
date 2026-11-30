import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {getApp, getApps, initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {GoogleGenAI, Type} from '@google/genai';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';

function loadFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as {projectId?: string};
    return (parsed.projectId || '').trim();
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const adminApp =
  FIREBASE_PROJECT_ID && FIREBASE_PROJECT_ID !== 'remixed-project-id'
    ? getApps().length
      ? getApp()
      : initializeApp({projectId: FIREBASE_PROJECT_ID})
    : null;

interface AuthedRequest extends express.Request {
  uid?: string;
}

const aiRateBuckets = new Map<string, number[]>();
const AI_RATE_LIMIT_MAX = 20;
const AI_RATE_LIMIT_WINDOW_MS = 60_000;

function checkAiRateLimit(uid: string): boolean {
  const now = Date.now();
  const timestamps = (aiRateBuckets.get(uid) ?? []).filter(
    (ts) => now - ts < AI_RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= AI_RATE_LIMIT_MAX) {
    aiRateBuckets.set(uid, timestamps);
    return false;
  }
  timestamps.push(now);
  aiRateBuckets.set(uid, timestamps);
  return true;
}

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  if (!adminApp) {
    res.status(503).json({ok: false, error: 'Firebase auth verifier is not configured.'});
    return;
  }
  const authHeader = req.header('authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token) {
    res.status(401).json({ok: false, error: 'Sign in required to use Ryuxy AI features.'});
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    req.uid = decoded.uid;
    if (!checkAiRateLimit(decoded.uid)) {
      res.status(429).json({
        ok: false,
        error: 'Rate limit reached (20 AI requests/min). Please wait a moment.',
      });
      return;
    }
    next();
  } catch {
    res.status(401).json({ok: false, error: 'Invalid or expired sign-in session. Please sign in again.'});
  }
}

function isAllowedCorsOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  try {
    const u = new URL(origin);
    const host = u.hostname.toLowerCase();
    const appUrl = (process.env.APP_URL || '').trim();
    if (appUrl) {
      try {
        if (new URL(appUrl).origin === u.origin) return origin;
      } catch {
        // ignore invalid APP_URL
      }
    }
    if (
      origin === 'capacitor://localhost' ||
      origin === 'ionic://localhost' ||
      origin === 'https://localhost' ||
      origin === 'http://localhost' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.onrender.com') ||
      host.endsWith('.run.app') ||
      host.endsWith('.web.app') ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.google.com')
    ) {
      return origin;
    }
    return null;
  } catch {
    return null;
  }
}

function resolveApiKey(req: express.Request): string {
  const headerKey = req.header('x-gemini-api-key');
  const bodyKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
  const candidate = (headerKey || bodyKey || process.env.GEMINI_API_KEY || '').trim();
  return candidate;
}

function createGenAIClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '6mb'}));

  app.use('/api', (req, res, next) => {
    const allowedOrigin = isAllowedCorsOrigin(req.header('origin'));
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-gemini-api-key');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use('/api/ai', (req, res, next) => {
    void requireFirebaseAuth(req as AuthedRequest, res, next);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      ok: true,
      hasServerKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  app.post('/api/ai/test', async (req, res) => {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      res.status(400).json({
        ok: false,
        error: 'No Gemini API key configured. Enter your key or configure GEMINI_API_KEY on the server.',
      });
      return;
    }

    try {
      const ai = createGenAIClient(apiKey);
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: 'Reply with OK in 1 word.',
      });
      res.json({
        ok: true,
        model: GEMINI_MODEL,
        reply: (response.text || 'OK').trim(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini API test failed.';
      res.status(400).json({ok: false, error: msg});
    }
  });

  app.post('/api/ai/recommend', async (req, res) => {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      res.status(400).json({
        ok: false,
        error: 'No Gemini API key configured. Add your key in Profile → AI & Key.',
      });
      return;
    }

    const mood = typeof req.body?.mood === 'string' ? req.body.mood.trim().slice(0, 300) : '';
    const mediaType = req.body?.mediaType === 'MANGA' ? 'MANGA' : 'ANIME';
    const watchlistSummary = Array.isArray(req.body?.watchlistSummary)
      ? req.body.watchlistSummary.slice(0, 25)
      : [];

    const historyText =
      watchlistSummary.length > 0
        ? watchlistSummary
            .map(
              (item: {title?: string; format?: string; status?: string; rating?: number | null}) =>
                `- ${String(item.title || 'Title')} (${String(item.format || 'TV')}, status: ${String(
                  item.status || 'watching'
                )}${item.rating ? `, rated ${item.rating}/10` : ''})`
            )
            .join('\n')
        : 'No tracked titles yet.';

    const prompt = [
      `You are a knowledgeable ${mediaType === 'MANGA' ? 'manga, manhwa, and manhua' : 'anime'} curator for Ryuxy.`,
      `Recommend 5 ${mediaType === 'MANGA' ? 'manga / manhwa / manhua titles' : 'anime series or movies'} that match the user's request and taste.`,
      `Do NOT recommend titles already in their list if avoidable.`,
      `User preference / mood: ${mood || 'Hidden gems with strong pacing and unforgettable characters'}`,
      `User's current list:\n${historyText}`,
    ].join('\n\n');

    try {
      const ai = createGenAIClient(apiKey);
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

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText) as {
        recommendations?: {title: string; originOrFormat: string; matchScore: number; reason: string}[];
      };
      res.json({
        ok: true,
        recommendations: parsed.recommendations ?? [],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate recommendations.';
      res.status(500).json({ok: false, error: msg});
    }
  });

  interface AniListArtwork {
    siteUrl?: string;
    coverLarge?: string;
    bannerImage?: string;
    characters: {name: string; image: string}[];
  }

  async function lookupAniListArtwork(title: string): Promise<AniListArtwork | null> {
    try {
      const query = `
        query ($search: String) {
          Media(search: $search, type: ANIME, isAdult: false) {
            siteUrl
            coverImage {
              extraLarge
              large
            }
            bannerImage
            characters(sort: FAVOURITES_DESC, perPage: 3) {
              nodes {
                name {
                  full
                }
                image {
                  large
                }
              }
            }
          }
        }
      `;
      const resp = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({query, variables: {search: title}}),
        signal: AbortSignal.timeout(3500),
      });
      if (!resp.ok) return null;
      const json = (await resp.json()) as {
        data?: {
          Media?: {
            siteUrl?: string;
            coverImage?: {extraLarge?: string; large?: string};
            bannerImage?: string;
            characters?: {
              nodes?: {name?: {full?: string}; image?: {large?: string}}[];
            };
          };
        };
      };
      const media = json.data?.Media;
      if (!media) return null;
      return {
        siteUrl: media.siteUrl || undefined,
        coverLarge: media.coverImage?.extraLarge || media.coverImage?.large || undefined,
        bannerImage: media.bannerImage || undefined,
        characters: (media.characters?.nodes ?? [])
          .filter((c) => Boolean(c.image?.large))
          .map((c) => ({
            name: c.name?.full || 'Character',
            image: c.image!.large!,
          })),
      };
    } catch {
      return null;
    }
  }

  async function lookupWallhavenPreview(
    searchQuery: string,
    format: 'pfp' | 'phone' | 'desktop'
  ): Promise<{imageUrl: string; sourceUrl: string} | null> {
    try {
      const ratios =
        format === 'pfp' ? '1x1' : format === 'phone' ? '9x16,9x18,10x16' : '16x9,16x10,21x9';
      const url = `https://wallhaven.cc/api/v1/search?q=${encodeURIComponent(
        searchQuery
      )}&categories=010&purity=100&sorting=relevance&ratios=${encodeURIComponent(ratios)}`;
      const resp = await fetch(url, {
        headers: {Accept: 'application/json', 'User-Agent': 'Ryuxy/1.0'},
        signal: AbortSignal.timeout(3500),
      });
      if (!resp.ok) return null;
      const json = (await resp.json()) as {
        data?: {id?: string; url?: string; path?: string; thumbs?: {large?: string}}[];
      };
      const first = json.data?.[0];
      if (!first?.path) return null;
      return {
        imageUrl: first.path,
        sourceUrl: first.url || `https://wallhaven.cc/w/${first.id || ''}`,
      };
    } catch {
      return null;
    }
  }

  app.post('/api/ai/wallpapers', async (req, res) => {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      res.status(400).json({
        ok: false,
        error: 'No Gemini API key configured. Add your key in Profile → AI & Key.',
      });
      return;
    }

    const themeName =
      typeof req.body?.themeName === 'string' ? req.body.themeName.trim().slice(0, 80) : 'Crimson Red';
    const themeSubtitle =
      typeof req.body?.themeSubtitle === 'string'
        ? req.body.themeSubtitle.trim().slice(0, 120)
        : 'Dark obsidian & vivid crimson';
    const focusTitle =
      typeof req.body?.focusTitle === 'string' ? req.body.focusTitle.trim().slice(0, 140) : '';
    const formatFilter =
      req.body?.formatFilter === 'pfp' ||
      req.body?.formatFilter === 'phone' ||
      req.body?.formatFilter === 'desktop'
        ? req.body.formatFilter
        : 'all';

    const recentAnime = Array.isArray(req.body?.recentAnime)
      ? req.body.recentAnime.slice(0, 15)
      : [];
    const favoriteAnime = Array.isArray(req.body?.favoriteAnime)
      ? req.body.favoriteAnime.slice(0, 15)
      : [];

    const recentText =
      recentAnime.length > 0
        ? recentAnime
            .map(
              (a: {title?: string; status?: string}) =>
                `- ${String(a.title || 'Anime')} (${String(a.status || 'watching')})`
            )
            .join('\n')
        : 'None tracked yet — use iconic dark/neon modern anime like Jujutsu Kaisen, Cyberpunk: Edgerunners, Solo Leveling, Demon Slayer, Chainsaw Man, and Attack on Titan.';

    const favText =
      favoriteAnime.length > 0
        ? favoriteAnime
            .map(
              (a: {title?: string; rating?: number | null; mustWatch?: boolean}) =>
                `- ${String(a.title || 'Anime')}${a.rating ? ` (${a.rating}/10)` : ''}${
                  a.mustWatch ? ' [Must Watch]' : ''
                }`
            )
            .join('\n')
        : 'No favorites tagged yet.';

    const formatInstruction =
      formatFilter === 'all'
        ? 'Generate 6 suggestions evenly balanced across 1:1 PFP (format="pfp", aspectRatio="1:1"), 9:16 Phone Wallpaper (format="phone", aspectRatio="9:16"), and 16:9 Desktop Wallpaper (format="desktop", aspectRatio="16:9").'
        : formatFilter === 'pfp'
        ? 'Generate 6 tailored 1:1 PFP avatar suggestions (every item MUST have format="pfp" and aspectRatio="1:1").'
        : formatFilter === 'phone'
        ? 'Generate 6 tailored 9:16 Phone Wallpaper suggestions (every item MUST have format="phone" and aspectRatio="9:16").'
        : 'Generate 6 tailored 16:9 Desktop Wallpaper suggestions (every item MUST have format="desktop" and aspectRatio="16:9").';

    const prompt = [
      'You are an anime aesthetic curator for Ryuxy.',
      `Active UI Theme: "${themeName}" (${themeSubtitle}). Align color moods, lighting, and contrast with this palette.`,
      focusTitle
        ? `Focus strictly on this anime title: "${focusTitle}".`
        : 'Prioritize the user’s Recently Watched / Watching and Favorite anime below.',
      formatInstruction,
      `Recently Watched / Watching Anime:\n${recentText}`,
      `Favorite Anime:\n${favText}`,
      'For each suggestion:',
      '- Provide a vivid, specific character or scene concept.',
      '- Include 2 to 4 concise vibeTags (e.g., "Dark Aesthetic", "Minimalist", "Action/Aura", "Neon/Cyber").',
      '- Provide an optimized pinterestQuery (for Pinterest pins) and a clean English wallhavenQuery (2-4 concise keywords like "satoru gojo dark").',
    ].join('\n\n');

    try {
      const ai = createGenAIClient(apiKey);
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
                    vibeTags: {
                      type: Type.ARRAY,
                      items: {type: Type.STRING},
                    },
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

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText) as {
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

      const rawList = (parsed.suggestions ?? []).slice(0, 8);
      const uniqueTitles = Array.from(new Set(rawList.map((s) => s.animeTitle).filter(Boolean)));

      const artworkCache = new Map<string, AniListArtwork | null>();
      await Promise.allSettled(
        uniqueTitles.map(async (t) => {
          artworkCache.set(t, await lookupAniListArtwork(t));
        })
      );

      const enriched = await Promise.all(
        rawList.map(async (item, index) => {
          const normalizedFormat: 'pfp' | 'phone' | 'desktop' =
            item.format === 'pfp' || item.aspectRatio === '1:1'
              ? 'pfp'
              : item.format === 'desktop' || item.aspectRatio === '16:9'
              ? 'desktop'
              : 'phone';
          const aspectRatio: '1:1' | '9:16' | '16:9' =
            normalizedFormat === 'pfp' ? '1:1' : normalizedFormat === 'desktop' ? '16:9' : '9:16';

          const pinterestQuery = (item.pinterestQuery || `${item.animeTitle} ${normalizedFormat} aesthetic`).trim();
          const wallhavenQuery = (item.wallhavenQuery || item.animeTitle).trim();
          const pinterestUrl = `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(pinterestQuery)}`;
          const wallhavenUrl = `https://wallhaven.cc/search?q=${encodeURIComponent(
            wallhavenQuery
          )}&categories=010&purity=100`;

          const ani = artworkCache.get(item.animeTitle) ?? null;
          const wh = await lookupWallhavenPreview(wallhavenQuery, normalizedFormat);

          const artworkOptions: {label: string; imageUrl: string; sourceUrl: string}[] = [];
          if (wh) {
            artworkOptions.push({
              label: 'Wallhaven HD',
              imageUrl: wh.imageUrl,
              sourceUrl: wh.sourceUrl,
            });
          }
          if (ani?.characters?.length) {
            for (const ch of ani.characters.slice(0, 2)) {
              artworkOptions.push({
                label: `Character: ${ch.name}`,
                imageUrl: ch.image,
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

          let previewImageUrl: string | undefined = artworkOptions[0]?.imageUrl;
          if (normalizedFormat === 'pfp') {
            previewImageUrl = ani?.characters?.[0]?.image || wh?.imageUrl || ani?.coverLarge;
          } else if (normalizedFormat === 'desktop') {
            previewImageUrl = wh?.imageUrl || ani?.bannerImage || ani?.coverLarge;
          } else {
            previewImageUrl = wh?.imageUrl || ani?.coverLarge || ani?.characters?.[0]?.image;
          }

          return {
            id: `wp-${Date.now().toString(36)}-${index}`,
            animeTitle: item.animeTitle,
            conceptTitle: item.conceptTitle,
            characterOrScene: item.characterOrScene,
            format: normalizedFormat,
            aspectRatio,
            vibeTags: (item.vibeTags ?? []).slice(0, 4),
            colorMood: item.colorMood || themeName,
            pinterestQuery,
            wallhavenQuery,
            reason: item.reason,
            pinterestUrl,
            wallhavenUrl,
            anilistUrl: ani?.siteUrl,
            previewImageUrl,
            artworkOptions,
          };
        })
      );

      res.json({ok: true, suggestions: enriched});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate wallpaper ideas.';
      res.status(500).json({ok: false, error: msg});
    }
  });

  // Raphael AI Assistant (Discovery, Moods & Vision Screenshot Recognition)
  app.post('/api/ai/raphael', async (req, res) => {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      res.status(400).json({
        ok: false,
        error: 'No Gemini API key configured. Add your key in Profile → AI & Key.',
      });
      return;
    }

    const queryText = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 600) : '';
    const imageBase64 =
      typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim().slice(0, 5_000_000) : '';
    const imageMimeType =
      typeof req.body?.imageMimeType === 'string' &&
      /^image\/(png|jpeg|jpg|webp)$/i.test(req.body.imageMimeType.trim())
        ? req.body.imageMimeType.trim()
        : 'image/jpeg';
    const watchlistSummary = Array.isArray(req.body?.watchlistSummary)
      ? req.body.watchlistSummary.slice(0, 25)
      : [];

    if (!queryText && !imageBase64) {
      res.status(400).json({ok: false, error: 'Provide a prompt or screenshot image.'});
      return;
    }

    const historyText =
      watchlistSummary.length > 0
        ? watchlistSummary
            .map(
              (item: {title?: string; format?: string; status?: string; rating?: number | null}) =>
                `- ${String(item.title || 'Title')} (${String(item.format || 'TV')}, ${String(
                  item.status || 'watching'
                )}${item.rating ? `, ${item.rating}/10` : ''})`
            )
            .join('\n')
        : 'No tracked titles yet.';

    const promptText = [
      'You are Raphael, the concise, razor-sharp anime & manga strategist inside Ryuxy.',
      'Help the user with natural-language discovery, mood/era filtering, or identifying an anime/manga/character from an uploaded frame.',
      queryText ? `User prompt: ${queryText}` : 'Identify the anime/manga or character in the uploaded image and suggest similar titles.',
      `User watchlist snapshot:\n${historyText}`,
      'Return structured JSON with:',
      '- reply: concise, helpful explanation (2-4 sentences).',
      '- detectedTitle: exact canonical anime/manga title if an image was analyzed or a single title was clearly asked about (empty string otherwise).',
      '- suggestions: 3 to 5 specific anime/manga matches with title, mediaType ("ANIME" or "MANGA"), reason, and matchScore (1-100).',
    ].join('\n\n');

    try {
      const ai = createGenAIClient(apiKey);
      const parts: Array<{text: string} | {inlineData: {data: string; mimeType: string}}> = [
        {text: promptText},
      ];
      if (imageBase64) {
        const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
        parts.push({
          inlineData: {
            data: cleanBase64,
            mimeType: imageMimeType,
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

      const parsed = JSON.parse((response.text || '{}').trim()) as {
        reply?: string;
        detectedTitle?: string;
        suggestions?: {title: string; mediaType: string; reason: string; matchScore: number}[];
      };
      res.json({
        ok: true,
        reply: parsed.reply || 'Here is what I found for you.',
        detectedTitle: parsed.detectedTitle || '',
        suggestions: (parsed.suggestions ?? []).slice(0, 6).map((s) => ({
          title: s.title,
          mediaType: s.mediaType === 'MANGA' ? 'MANGA' : 'ANIME',
          reason: s.reason,
          matchScore: Math.min(100, Math.max(1, Number(s.matchScore) || 85)),
        })),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Raphael AI could not process the request.';
      res.status(500).json({ok: false, error: msg});
    }
  });

  // Spoiler-Free "Catch Me Up" Episode Recap
  app.post('/api/ai/catch-me-up', async (req, res) => {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      res.status(400).json({ok: false, error: 'No Gemini API key configured.'});
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : '';
    const episodeLimit = Math.max(0, Math.min(2000, Number(req.body?.episodeLimit) || 0));
    const mediaType = req.body?.mediaType === 'MANGA' ? 'MANGA' : 'ANIME';
    if (!title) {
      res.status(400).json({ok: false, error: 'Title is required.'});
      return;
    }

    const unit = mediaType === 'MANGA' ? 'chapter' : 'episode';
    const prompt = [
      `Summarize the story of "${title}" (${mediaType}) strictly up through ${unit} ${episodeLimit}.`,
      `CRITICAL SPOILER GUARDRAIL: Do NOT mention, hint at, or foreshadow ANY plot twist, character death, villain reveal, or arc that occurs AFTER ${unit} ${episodeLimit}.`,
      episodeLimit === 0
        ? `Since progress is 0, give a 100% spoiler-free premise setup only.`
        : `Focus on the key events, factions, and where the protagonist stands right at ${unit} ${episodeLimit}.`,
    ].join('\n\n');

    try {
      const ai = createGenAIClient(apiKey);
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {type: Type.STRING},
              keyPoints: {
                type: Type.ARRAY,
                items: {type: Type.STRING},
              },
              whereWeLeftOff: {type: Type.STRING},
            },
            required: ['summary', 'keyPoints', 'whereWeLeftOff'],
          },
        },
      });
      const parsed = JSON.parse((response.text || '{}').trim()) as {
        summary?: string;
        keyPoints?: string[];
        whereWeLeftOff?: string;
      };
      res.json({
        ok: true,
        episodeLimit,
        summary: parsed.summary || '',
        keyPoints: (parsed.keyPoints ?? []).slice(0, 6),
        whereWeLeftOff: parsed.whereWeLeftOff || '',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate recap.';
      res.status(500).json({ok: false, error: msg});
    }
  });

  // AI Watchlist Import Normalization (Text / XML / JSON / Screenshot)
  app.post('/api/ai/import-normalize', async (req, res) => {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      res.status(400).json({ok: false, error: 'No Gemini API key configured.'});
      return;
    }

    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim().slice(0, 25000) : '';
    const imageBase64 =
      typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim().slice(0, 5_000_000) : '';
    const imageMimeType =
      typeof req.body?.imageMimeType === 'string' &&
      /^image\/(png|jpeg|jpg|webp)$/i.test(req.body.imageMimeType.trim())
        ? req.body.imageMimeType.trim()
        : 'image/jpeg';

    if (!rawText && !imageBase64) {
      res.status(400).json({ok: false, error: 'Provide watchlist text or a screenshot.'});
      return;
    }

    const prompt = [
      'Extract every anime or manga entry from the provided watchlist data or screenshot.',
      'Normalize status strictly to one of: "watching", "watch_later", "completed", "dropped".',
      'Normalize mediaType strictly to "ANIME" or "MANGA".',
      'Normalize progress as an integer >= 0 and rating as null or integer 1..10.',
      rawText ? `Input data:\n${rawText}` : 'Read the watchlist screenshot carefully.',
    ].join('\n\n');

    try {
      const ai = createGenAIClient(apiKey);
      const parts: Array<{text: string} | {inlineData: {data: string; mimeType: string}}> = [
        {text: prompt},
      ];
      if (imageBase64) {
        parts.push({
          inlineData: {
            data: imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, ''),
            mimeType: imageMimeType,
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
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: {type: Type.STRING},
                    status: {type: Type.STRING},
                    progress: {type: Type.INTEGER},
                    rating: {type: Type.INTEGER, nullable: true},
                    mediaType: {type: Type.STRING},
                  },
                  required: ['title', 'status', 'progress', 'mediaType'],
                },
              },
            },
            required: ['items'],
          },
        },
      });
      const parsed = JSON.parse((response.text || '{}').trim()) as {
        items?: {
          title: string;
          status: string;
          progress: number;
          rating?: number | null;
          mediaType: string;
        }[];
      };
      const items = (parsed.items ?? []).slice(0, 150).map((it) => ({
        title: String(it.title || '').trim(),
        status: ['watching', 'watch_later', 'completed', 'dropped'].includes(it.status)
          ? it.status
          : 'watch_later',
        progress: Math.max(0, Math.round(Number(it.progress) || 0)),
        rating:
          typeof it.rating === 'number' && it.rating >= 1 && it.rating <= 10
            ? Math.round(it.rating)
            : null,
        mediaType: it.mediaType === 'MANGA' ? 'MANGA' : 'ANIME',
      }));
      res.json({ok: true, items: items.filter((i) => i.title.length > 0)});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse watchlist input.';
      res.status(500).json({ok: false, error: msg});
    }
  });

  // AI Filler Episode Ranges Fallback (for long-running series)
  app.post('/api/ai/filler-ranges', async (req, res) => {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      res.status(400).json({ok: false, error: 'No Gemini API key configured.'});
      return;
    }
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : '';
    const totalEpisodes = Math.max(1, Math.min(3000, Number(req.body?.totalEpisodes) || 24));
    if (!title) {
      res.status(400).json({ok: false, error: 'Anime title is required.'});
      return;
    }

    const prompt = [
      `For the anime "${title}" (up to episode ${totalEpisodes}), provide accurate episode type ranges: "canon", "filler", or "mixed".`,
      'If the series is purely manga-canon (no anime-original filler arcs), return a single range 1..totalEpisodes with type="canon".',
      'Be accurate for famous long-running series (Naruto, Shippuden, Bleach, One Piece, Detective Conan, Dragon Ball Z, Fairy Tail, Black Clover, Boruto).',
    ].join('\n\n');

    try {
      const ai = createGenAIClient(apiKey);
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ranges: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    start: {type: Type.INTEGER},
                    end: {type: Type.INTEGER},
                    type: {type: Type.STRING},
                  },
                  required: ['start', 'end', 'type'],
                },
              },
            },
            required: ['ranges'],
          },
        },
      });
      const parsed = JSON.parse((response.text || '{}').trim()) as {
        ranges?: {start: number; end: number; type: string}[];
      };
      const ranges = (parsed.ranges ?? []).map((r) => ({
        start: Math.max(1, Math.round(r.start)),
        end: Math.max(1, Math.round(r.end)),
        type: r.type === 'filler' || r.type === 'mixed' ? r.type : 'canon',
      }));
      res.json({ok: true, ranges});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch filler breakdown.';
      res.status(500).json({ok: false, error: msg});
    }
  });

  // AI Otaku Persona Title for Ryuxy Wrapped
  app.post('/api/ai/wrapped-persona', async (req, res) => {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      res.status(400).json({ok: false, error: 'No Gemini API key configured.'});
      return;
    }
    const stats = req.body?.stats ?? {};
    const prompt = [
      'Create a memorable, badass anime "Otaku Persona Title" (2-4 words, e.g. "Midnight Shonen Tactician", "Seinen Void Wanderer") and a punchy 1-sentence tagline based on these user stats:',
      JSON.stringify(stats).slice(0, 2000),
    ].join('\n\n');

    try {
      const ai = createGenAIClient(apiKey);
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              personaTitle: {type: Type.STRING},
              tagline: {type: Type.STRING},
            },
            required: ['personaTitle', 'tagline'],
          },
        },
      });
      const parsed = JSON.parse((response.text || '{}').trim()) as {
        personaTitle?: string;
        tagline?: string;
      };
      res.json({
        ok: true,
        personaTitle: parsed.personaTitle || 'Astral Anime Tactician',
        tagline: parsed.tagline || 'Turning late-night episodes into legendary streaks.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate Wrapped persona.';
      res.status(500).json({ok: false, error: msg});
    }
  });

  // CORS-safe MyAnimeList Public List Proxy
  app.get('/api/import/mal/:username', async (req, res) => {
    const username = String(req.params.username || '').trim();
    if (!/^[a-zA-Z0-9_-]{2,32}$/.test(username)) {
      res.status(400).json({ok: false, error: 'Enter a valid MyAnimeList username.'});
      return;
    }
    try {
      const items: {
        malId?: number;
        title: string;
        status: 'watching' | 'watch_later' | 'completed' | 'dropped';
        progress: number;
        rating: number | null;
        mediaType: 'ANIME' | 'MANGA';
        coverImage?: string;
      }[] = [];

      // Try MAL public load.json endpoint first (works for public lists without OAuth)
      const statusMap: Record<number, 'watching' | 'watch_later' | 'completed' | 'dropped'> = {
        1: 'watching',
        2: 'completed',
        3: 'watch_later',
        4: 'dropped',
        6: 'watch_later',
      };
      for (const offset of [0, 300]) {
        const resp = await fetch(
          `https://myanimelist.net/animelist/${encodeURIComponent(username)}/load.json?status=7&offset=${offset}`,
          {
            headers: {
              Accept: 'application/json',
              'User-Agent': 'Ryuxy/1.0',
            },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (!resp.ok) {
          if (offset === 0) {
            res.status(resp.status === 404 ? 404 : 403).json({
              ok: false,
              error:
                'Could not read that MAL list (make sure the MyAnimeList profile list is set to Public, or export XML/text).',
            });
            return;
          }
          break;
        }
        const batch = (await resp.json()) as {
          anime_id?: number;
          anime_title?: string;
          anime_image_path?: string;
          status?: number;
          num_watched_episodes?: number;
          score?: number;
        }[];
        if (!Array.isArray(batch) || batch.length === 0) break;
        for (const row of batch) {
          if (!row.anime_title) continue;
          items.push({
            malId: row.anime_id,
            title: String(row.anime_title),
            status: statusMap[row.status ?? 6] || 'watch_later',
            progress: Math.max(0, Number(row.num_watched_episodes) || 0),
            rating: row.score && row.score >= 1 && row.score <= 10 ? row.score : null,
            mediaType: 'ANIME',
            coverImage: row.anime_image_path || undefined,
          });
        }
        if (batch.length < 300) break;
      }

      res.json({ok: true, items});
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Unable to reach MyAnimeList right now. Try exporting MAL XML or pasting titles.',
      });
    }
  });

  // IMDb Rating Lookup (safe public suggestion + JSON-LD fetch, graceful fallback)
  app.get('/api/media/imdb', async (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 160) : '';
    const year = typeof req.query.year === 'string' ? req.query.year.trim().slice(0, 8) : '';
    if (!title) {
      res.status(400).json({ok: false, error: 'Title is required.'});
      return;
    }

    try {
      const cleanQuery = `${title}${year ? ` ${year}` : ''}`.trim();
      const firstChar = cleanQuery.toLowerCase().replace(/[^a-z0-9]/g, '').charAt(0) || 'a';
      const sgResp = await fetch(
        `https://v3.sg.media-imdb.com/suggestion/${encodeURIComponent(firstChar)}/${encodeURIComponent(
          cleanQuery
        )}.json`,
        {
          headers: {Accept: 'application/json', 'User-Agent': 'Ryuxy/1.0'},
          signal: AbortSignal.timeout(4500),
        }
      );
      if (!sgResp.ok) {
        res.json({ok: true, imdb: null});
        return;
      }
      const sgJson = (await sgResp.json()) as {
        d?: {id?: string; l?: string; qid?: string; y?: number}[];
      };
      const candidates = (sgJson.d ?? []).filter((d) => d.id && /^tt\d+$/.test(d.id));
      const match =
        candidates.find((c) => year && String(c.y || '') === year) || candidates[0];
      if (!match?.id) {
        res.json({ok: true, imdb: null});
        return;
      }

      const titleUrl = `https://www.imdb.com/title/${encodeURIComponent(match.id)}/`;
      const pageResp = await fetch(titleUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!pageResp.ok) {
        res.json({
          ok: true,
          imdb: {imdbId: match.id, rating: null, votes: null, url: titleUrl},
        });
        return;
      }
      const html = await pageResp.text();
      const ldMatch = html.match(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/i
      );
      if (ldMatch?.[1]) {
        try {
          const ld = JSON.parse(ldMatch[1]) as {
            aggregateRating?: {ratingValue?: number | string; ratingCount?: number};
          };
          const rating = Number(ld.aggregateRating?.ratingValue);
          const votes = Number(ld.aggregateRating?.ratingCount);
          if (Number.isFinite(rating) && rating > 0) {
            res.json({
              ok: true,
              imdb: {
                imdbId: match.id,
                rating: Math.round(rating * 10) / 10,
                votes: Number.isFinite(votes) ? votes : null,
                url: titleUrl,
              },
            });
            return;
          }
        } catch {
          // ignore JSON-LD parse failure
        }
      }
      res.json({
        ok: true,
        imdb: {imdbId: match.id, rating: null, votes: null, url: titleUrl},
      });
    } catch {
      res.json({ok: true, imdb: null});
    }
  });

  function isPublicHttpUrl(rawUrl: string): URL | null {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      const host = parsed.hostname.toLowerCase();
      if (
        !host ||
        host === 'localhost' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host === '::' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^0\./.test(host) ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
        /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host) ||
        /^fc00:/i.test(host) ||
        /^fd/i.test(host) ||
        /^fe80:/i.test(host)
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function decodeHtmlEntities(input: string): string {
    return input
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();
  }

  const BROWSER_UA =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

  type NormalizedServerChapter = {
    id: string;
    chapterNumber: string;
    label: string;
    url: string;
    pagesCount?: number;
    scanlationGroup?: string;
    publishedAt?: string;
    source: 'mangadex' | 'comick' | 'weebcentral' | 'mangapill' | 'extension';
  };

  function sortChaptersAsc(list: NormalizedServerChapter[]): NormalizedServerChapter[] {
    return [...list].sort((a, b) => {
      const na = parseFloat(a.chapterNumber);
      const nb = parseFloat(b.chapterNumber);
      if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
      return a.chapterNumber.localeCompare(b.chapterNumber);
    });
  }

  function buildSearchCandidateTitles(primaryTitle: string, rawAlts: unknown): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    const add = (val: unknown) => {
      if (typeof val !== 'string') return;
      const clean = val.trim().slice(0, 180);
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    };
    add(primaryTitle);
    if (Array.isArray(rawAlts)) {
      for (const alt of rawAlts.slice(0, 6)) {
        add(alt);
      }
    }
    const stripped = primaryTitle.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    add(stripped);
    return out.slice(0, 4);
  }

  const TITLE_STOPWORDS = new Set([
    'the', 'of', 'and', 'a', 'an', 'to', 'in', 'on', 'no', 'ga', 'wa', 'wo', 'ni', 'de', 'is', 'my',
  ]);

  function normalizeMatchText(raw: string): string {
    return raw
      .toLowerCase()
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function scoreTitleMatch(query: string, candidate: string): number {
    const q = normalizeMatchText(query);
    const c = normalizeMatchText(candidate);
    if (!q || !c) return 0;
    if (q === c) return 100;
    if (c.startsWith(`${q} `) || q.startsWith(`${c} `)) {
      const minLen = Math.min(q.length, c.length);
      if (minLen >= 4) return 88;
    }

    const qAll = q.split(' ').filter(Boolean);
    const cAll = c.split(' ').filter(Boolean);
    const qMeaningful = qAll.filter((t) => t.length >= 2 && !TITLE_STOPWORDS.has(t));
    const cMeaningful = cAll.filter((t) => t.length >= 2 && !TITLE_STOPWORDS.has(t));
    const qTokens = qMeaningful.length > 0 ? qMeaningful : qAll;
    const cTokens = new Set(cMeaningful.length > 0 ? cMeaningful : cAll);
    if (qTokens.length === 0 || cTokens.size === 0) return 0;

    const hits = qTokens.filter((t) => cTokens.has(t)).length;
    const qCoverage = hits / qTokens.length;
    const cCoverage = hits / cTokens.size;

    if (qTokens.length <= 2) {
      if (hits < qTokens.length) {
        return Math.round(qCoverage * 40);
      }
      return Math.round(68 + 25 * cCoverage);
    }

    if (qCoverage >= 0.75) {
      return Math.round(65 + 25 * cCoverage);
    }
    return Math.round(qCoverage * 55);
  }

  function getBestTitleMatchScore(queries: string[], candidates: (string | null | undefined)[]): number {
    let best = 0;
    for (const q of queries) {
      if (!q?.trim()) continue;
      for (const cand of candidates) {
        if (!cand?.trim()) continue;
        const s = scoreTitleMatch(q, cand);
        if (s > best) best = s;
      }
    }
    return best;
  }

  const STRICT_TITLE_MATCH_THRESHOLD = 65;

  async function tryMangaDexChapters(titles: string[]): Promise<{
    chapters: NormalizedServerChapter[];
    fallbackExternalUrl?: string;
  }> {
    type MangaDexFeedRow = {
      id: string;
      attributes?: {
        chapter?: string | null;
        title?: string | null;
        pages?: number;
        externalUrl?: string | null;
        publishAt?: string;
      };
      relationships?: {type: string; attributes?: {name?: string}}[];
    };

    const checkedIds = new Set<string>();
    let bestFallbackUrl: string | undefined;

    for (const qTitle of titles.slice(0, 3)) {
      try {
        const searchResp = await fetch(
          `https://api.mangadex.org/manga?title=${encodeURIComponent(
            qTitle
          )}&limit=8&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&order[relevance]=desc`,
          {
            headers: {Accept: 'application/json', 'User-Agent': 'Ryuxy/1.0'},
            signal: AbortSignal.timeout(6500),
          }
        );
        if (!searchResp.ok) continue;
        const searchJson = (await searchResp.json()) as {
          data?: {
            id: string;
            attributes?: {
              title?: Record<string, string>;
              altTitles?: Record<string, string>[];
            };
          }[];
        };
        const scoredCandidates = (searchJson.data ?? [])
          .map((manga) => {
            const candidateNames: string[] = [
              ...Object.values(manga.attributes?.title ?? {}),
              ...(manga.attributes?.altTitles ?? []).flatMap((m) => Object.values(m ?? {})),
            ];
            return {
              manga,
              score: getBestTitleMatchScore([qTitle, ...titles], candidateNames),
            };
          })
          .filter((item) => item.manga?.id && item.score >= STRICT_TITLE_MATCH_THRESHOLD)
          .sort((a, b) => b.score - a.score);

        for (const {manga} of scoredCandidates.slice(0, 4)) {
          if (!manga?.id || checkedIds.has(manga.id)) continue;
          checkedIds.add(manga.id);
          if (!bestFallbackUrl) bestFallbackUrl = `https://mangadex.org/title/${manga.id}`;

          const allFeedRows: MangaDexFeedRow[] = [];
          let offset = 0;
          const pageLimit = 100;
          let total = 100;

          while (offset < total && offset < 2500) {
            const feedResp = await fetch(
              `https://api.mangadex.org/manga/${encodeURIComponent(
                manga.id
              )}/feed?translatedLanguage[]=en&order[chapter]=asc&limit=${pageLimit}&offset=${offset}&includes[]=scanlation_group`,
              {
                headers: {Accept: 'application/json', 'User-Agent': 'Ryuxy/1.0'},
                signal: AbortSignal.timeout(7000),
              }
            );
            if (!feedResp.ok) break;
            const feedJson = (await feedResp.json()) as {
              data?: MangaDexFeedRow[];
              total?: number;
            };
            const batch = feedJson.data ?? [];
            allFeedRows.push(...batch);
            total = typeof feedJson.total === 'number' ? feedJson.total : offset + batch.length;
            if (batch.length < pageLimit) break;
            offset += pageLimit;
          }

          const seenChapters = new Set<string>();
          const playable = allFeedRows
            .filter((c) => (c.attributes?.pages ?? 0) > 0 && !c.attributes?.externalUrl)
            .filter((c) => {
              const key = c.attributes?.chapter || c.id;
              if (seenChapters.has(key)) return false;
              seenChapters.add(key);
              return true;
            })
            .map((c) => {
              const chNum = c.attributes?.chapter || 'Oneshot';
              const chTitle = c.attributes?.title ? ` — ${c.attributes.title}` : '';
              const group =
                c.relationships?.find((r) => r.type === 'scanlation_group')?.attributes?.name ||
                'MangaDex';
              return {
                id: c.id,
                chapterNumber: chNum,
                label: `Chapter ${chNum}${chTitle}`,
                url: `https://mangadex.org/chapter/${c.id}`,
                pagesCount: c.attributes?.pages ?? 0,
                scanlationGroup: group,
                publishedAt: c.attributes?.publishAt || '',
                source: 'mangadex' as const,
              };
            });

          if (playable.length > 0) {
            return {
              chapters: sortChaptersAsc(playable),
              fallbackExternalUrl: `https://mangadex.org/title/${manga.id}`,
            };
          }
        }
      } catch {
        // try next title candidate
      }
    }

    return {chapters: [], fallbackExternalUrl: bestFallbackUrl};
  }

  async function tryComicKChapters(titles: string[]): Promise<{
    chapters: NormalizedServerChapter[];
    fallbackExternalUrl?: string;
  }> {
    const hosts = ['https://api.comick.fun', 'https://api.comick.io'];
    for (const qTitle of titles.slice(0, 2)) {
      for (const host of hosts) {
        try {
          const sResp = await fetch(
            `${host}/v1.0/search?q=${encodeURIComponent(qTitle)}&limit=6&t=false`,
            {
              headers: {
                Accept: 'application/json',
                'User-Agent': BROWSER_UA,
                Referer: 'https://comick.io/',
              },
              signal: AbortSignal.timeout(5500),
            }
          );
          if (!sResp.ok) continue;
          const results = (await sResp.json()) as {
            hid?: string;
            slug?: string;
            title?: string;
            md_titles?: {title?: string}[];
          }[];
          if (!Array.isArray(results) || results.length === 0) continue;

          const ranked = [...results]
            .filter((r) => r?.hid)
            .map((r) => {
              const names = [r.title || '', ...(r.md_titles ?? []).map((t) => t.title || '')];
              return {comic: r, score: getBestTitleMatchScore([qTitle, ...titles], names)};
            })
            .filter((item) => item.score >= STRICT_TITLE_MATCH_THRESHOLD)
            .sort((a, b) => b.score - a.score);

          for (const {comic} of ranked.slice(0, 2)) {
            if (!comic?.hid) continue;
            const collected: NormalizedServerChapter[] = [];
            const seenChap = new Set<string>();
            for (let page = 1; page <= 4; page += 1) {
              const cResp = await fetch(
                `${host}/comic/${encodeURIComponent(comic.hid)}/chapters?lang=en&limit=300&page=${page}`,
                {
                  headers: {
                    Accept: 'application/json',
                    'User-Agent': BROWSER_UA,
                    Referer: 'https://comick.io/',
                  },
                  signal: AbortSignal.timeout(6000),
                }
              );
              if (!cResp.ok) break;
              const cJson = (await cResp.json()) as {
                chapters?: {
                  hid?: string;
                  chap?: string | null;
                  title?: string | null;
                  group_name?: string[] | null;
                  created_at?: string;
                }[];
              };
              const batch = cJson.chapters ?? [];
              if (batch.length === 0) break;
              for (const row of batch) {
                if (!row.hid) continue;
                const chNum = (row.chap ?? 'Oneshot').toString().trim() || 'Oneshot';
                if (seenChap.has(chNum)) continue;
                seenChap.add(chNum);
                const titleSuffix = row.title ? ` — ${row.title}` : '';
                const grp = Array.isArray(row.group_name) && row.group_name.length > 0
                  ? row.group_name.join(', ')
                  : 'ComicK';
                collected.push({
                  id: row.hid,
                  chapterNumber: chNum,
                  label: `Chapter ${chNum}${titleSuffix}`,
                  url: `https://comick.io/comic/${comic.slug || comic.hid}/${row.hid}-chapter-${chNum}-en`,
                  scanlationGroup: grp,
                  publishedAt: row.created_at || '',
                  source: 'comick',
                });
              }
              if (batch.length < 300) break;
            }
            if (collected.length > 0) {
              return {
                chapters: sortChaptersAsc(collected),
                fallbackExternalUrl: `https://comick.io/comic/${comic.slug || comic.hid}`,
              };
            }
          }
        } catch {
          // try next host/title
        }
      }
    }
    return {chapters: []};
  }

  async function tryWeebCentralChapters(titles: string[]): Promise<{
    chapters: NormalizedServerChapter[];
    fallbackExternalUrl?: string;
  }> {
    for (const qTitle of titles.slice(0, 2)) {
      try {
        const searchResp = await fetch(
          `https://weebcentral.com/search/data?text=${encodeURIComponent(
            qTitle
          )}&sort=Best+Match&order=Descending&official=Any&anime=Any&adult=Any&display_mode=Full+Display`,
          {
            headers: {
              'User-Agent': BROWSER_UA,
              Accept: 'text/html,application/xhtml+xml',
              Referer: 'https://weebcentral.com/',
            },
            signal: AbortSignal.timeout(6000),
          }
        );
        if (!searchResp.ok) continue;
        const html = await searchResp.text();
        const seriesRegex = /<a[^>]+href=["'](https?:\/\/weebcentral\.com\/series\/([A-Za-z0-9]+)\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
        const candidates: {url: string; id: string; score: number}[] = [];
        let m: RegExpExecArray | null;
        while ((m = seriesRegex.exec(html)) !== null) {
          const seriesUrl = decodeHtmlEntities(m[1]);
          const seriesId = m[2];
          const anchorText = decodeHtmlEntities(m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
          const slugText = seriesUrl.split('/').pop()?.replace(/[-_]+/g, ' ') || '';
          if (!seriesId || candidates.some((c) => c.id === seriesId)) continue;
          const score = getBestTitleMatchScore([qTitle, ...titles], [anchorText, slugText]);
          if (score < STRICT_TITLE_MATCH_THRESHOLD) continue;
          candidates.push({
            url: seriesUrl,
            id: seriesId,
            score,
          });
        }
        candidates.sort((a, b) => b.score - a.score);

        for (const cand of candidates.slice(0, 2)) {
          const listResp = await fetch(
            `https://weebcentral.com/series/${encodeURIComponent(cand.id)}/full-chapter-list`,
            {
              headers: {
                'User-Agent': BROWSER_UA,
                Accept: 'text/html,application/xhtml+xml',
                Referer: cand.url,
              },
              signal: AbortSignal.timeout(6500),
            }
          );
          if (!listResp.ok) continue;
          const listHtml = await listResp.text();
          const chRegex = /<a[^>]+href=["'](https?:\/\/weebcentral\.com\/chapters\/([A-Za-z0-9]+))["'][^>]*>([\s\S]*?)<\/a>/gi;
          const chapters: NormalizedServerChapter[] = [];
          const seenIds = new Set<string>();
          let cm: RegExpExecArray | null;
          while ((cm = chRegex.exec(listHtml)) !== null) {
            const chUrl = decodeHtmlEntities(cm[1]);
            const chId = cm[2];
            if (!chId || seenIds.has(chId)) continue;
            seenIds.add(chId);
            const rawLabel = decodeHtmlEntities(cm[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
            const numMatch = rawLabel.match(/(?:chapter|ch\.?|episode|ep\.?)\s*(\d+(?:\.\d+)?)/i) || rawLabel.match(/(\d+(?:\.\d+)?)/);
            const chNum = numMatch?.[1] || String(chapters.length + 1);
            chapters.push({
              id: chId,
              chapterNumber: chNum,
              label: rawLabel.slice(0, 120) || `Chapter ${chNum}`,
              url: chUrl,
              scanlationGroup: 'WeebCentral',
              source: 'weebcentral',
            });
          }
          if (chapters.length > 0) {
            return {
              chapters: sortChaptersAsc(chapters),
              fallbackExternalUrl: cand.url,
            };
          }
        }
      } catch {
        // try next title
      }
    }
    return {chapters: []};
  }

  async function tryMangaPillChapters(titles: string[]): Promise<{
    chapters: NormalizedServerChapter[];
    fallbackExternalUrl?: string;
  }> {
    for (const qTitle of titles.slice(0, 2)) {
      try {
        const searchResp = await fetch(
          `https://mangapill.com/search?q=${encodeURIComponent(qTitle)}`,
          {
            headers: {
              'User-Agent': BROWSER_UA,
              Accept: 'text/html,application/xhtml+xml',
              Referer: 'https://mangapill.com/',
            },
            signal: AbortSignal.timeout(6000),
          }
        );
        if (!searchResp.ok) continue;
        const html = await searchResp.text();
        const mangaRegex = /<a[^>]+href=["'](\/manga\/\d+\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        const candidates: {url: string; score: number}[] = [];
        let m: RegExpExecArray | null;
        while ((m = mangaRegex.exec(html)) !== null) {
          const fullUrl = `https://mangapill.com${decodeHtmlEntities(m[1])}`;
          const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
          const slugText = fullUrl.split('/').pop()?.replace(/[-_]+/g, ' ') || '';
          if (candidates.some((c) => c.url === fullUrl)) continue;
          const score = getBestTitleMatchScore([qTitle, ...titles], [text, slugText]);
          if (score < STRICT_TITLE_MATCH_THRESHOLD) continue;
          candidates.push({
            url: fullUrl,
            score,
          });
        }
        candidates.sort((a, b) => b.score - a.score);

        for (const cand of candidates.slice(0, 2)) {
          const seriesResp = await fetch(cand.url, {
            headers: {
              'User-Agent': BROWSER_UA,
              Accept: 'text/html,application/xhtml+xml',
              Referer: 'https://mangapill.com/',
            },
            signal: AbortSignal.timeout(6000),
          });
          if (!seriesResp.ok) continue;
          const seriesHtml = await seriesResp.text();
          const chRegex = /<a[^>]+href=["'](\/chapters\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
          const chapters: NormalizedServerChapter[] = [];
          const seenUrls = new Set<string>();
          let cm: RegExpExecArray | null;
          while ((cm = chRegex.exec(seriesHtml)) !== null) {
            const chUrl = `https://mangapill.com${decodeHtmlEntities(cm[1])}`;
            if (seenUrls.has(chUrl)) continue;
            seenUrls.add(chUrl);
            const rawLabel = decodeHtmlEntities(cm[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
            const numMatch =
              rawLabel.match(/(?:chapter|ch\.?)\s*(\d+(?:\.\d+)?)/i) ||
              chUrl.match(/chapter-(\d+(?:\.\d+)?)/i) ||
              rawLabel.match(/(\d+(?:\.\d+)?)/);
            const chNum = numMatch?.[1] || String(chapters.length + 1);
            chapters.push({
              id: chUrl,
              chapterNumber: chNum,
              label: rawLabel || `Chapter ${chNum}`,
              url: chUrl,
              scanlationGroup: 'MangaPill',
              source: 'mangapill',
            });
          }
          if (chapters.length > 0) {
            return {
              chapters: sortChaptersAsc(chapters),
              fallbackExternalUrl: cand.url,
            };
          }
        }
      } catch {
        // try next title
      }
    }
    return {chapters: []};
  }

  function extractImagesFromHtml(html: string, baseUrl: string): {index: number; imageUrl: string; rawUrl: string}[] {
    const seen = new Set<string>();
    const pages: {index: number; imageUrl: string; rawUrl: string}[] = [];
    const pushCandidate = (rawSrc: string) => {
      const cleaned = decodeHtmlEntities(rawSrc.replace(/\\\//g, '/').trim());
      if (!cleaned || cleaned.startsWith('data:') || /\.(svg|gif|ico)(\?|$)/i.test(cleaned)) return;
      if (/(logo|avatar|icon|banner|badge|discord|paypal|kofi|emoji|favicon|sprite|placeholder)/i.test(cleaned)) {
        return;
      }
      let resolved: string;
      try {
        resolved = new URL(cleaned, baseUrl).toString();
      } catch {
        return;
      }
      if (!isPublicHttpUrl(resolved) || seen.has(resolved)) return;
      seen.add(resolved);
      pages.push({index: pages.length + 1, imageUrl: resolved, rawUrl: resolved});
    };

    const imgRegex = /<img[^>]+?(?:data-src|data-lazy-src|data-original|data-cfsrc|src)=["']([^"']+)["'][^>]*>/gi;
    let match: RegExpExecArray | null;
    while ((match = imgRegex.exec(html)) !== null) {
      pushCandidate(match[1]);
    }

    if (pages.length < 3) {
      const scriptImgRegex = /["'](https?:\\?\/\\?\/[^"'\s<>]+\.(?:webp|jpg|jpeg|png|avif)(?:\?[^"'\s<>]*)?)["']/gi;
      let sm: RegExpExecArray | null;
      while ((sm = scriptImgRegex.exec(html)) !== null) {
        pushCandidate(sm[1]);
      }
    }
    return pages;
  }

  function detectImageMime(buffer: Buffer, headerType: string): string | null {
    const cleanHeader = headerType.split(';')[0].trim().toLowerCase();
    if (cleanHeader.startsWith('image/')) return cleanHeader;
    if (buffer.length < 12) return null;
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return 'image/png';
    }
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }
    if (buffer.subarray(0, 3).toString('ascii') === 'GIF') {
      return 'image/gif';
    }
    if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
      return 'image/avif';
    }
    return null;
  }

  app.post('/api/manga/chapters', async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : '';
    const searchUrl = typeof req.body?.searchUrl === 'string' ? req.body.searchUrl.trim() : '';
    const extensionName =
      typeof req.body?.extensionName === 'string' ? req.body.extensionName.trim().toLowerCase() : '';
    const sourceMode =
      typeof req.body?.sourceMode === 'string' ? req.body.sourceMode.trim().toLowerCase() : 'auto';
    const countryOfOrigin =
      typeof req.body?.countryOfOrigin === 'string' ? req.body.countryOfOrigin.trim().toUpperCase() : '';
    const mediaFormat =
      typeof req.body?.mediaFormat === 'string' ? req.body.mediaFormat.trim().toUpperCase() : '';
    const candidateTitles = buildSearchCandidateTitles(title, req.body?.altTitles);

    if (!title) {
      res.status(400).json({ok: false, error: 'Manga title is required.'});
      return;
    }

    const isJapaneseManga = countryOfOrigin === 'JP' || mediaFormat === 'ONE_SHOT';
    const isManhwaOnlySource = /(asura|reaper|flame|luminous|voidscans|rizzfables)/i.test(
      `${extensionName} ${searchUrl}`
    );

    const runMultiMangaCascade = async (fallbackUrl?: string) => {
      const mdResult = await tryMangaDexChapters(candidateTitles);
      if (mdResult.chapters.length > 0) {
        return {
          source: 'mangadex' as const,
          chapters: mdResult.chapters,
          fallbackExternalUrl:
            mdResult.fallbackExternalUrl ||
            fallbackUrl ||
            `https://mangadex.org/titles?q=${encodeURIComponent(title)}`,
        };
      }

      if (sourceMode === 'auto' || !extensionName.includes('mangadex_only')) {
        const comickResult = await tryComicKChapters(candidateTitles);
        if (comickResult.chapters.length > 0) {
          return {
            source: 'comick' as const,
            chapters: comickResult.chapters,
            fallbackExternalUrl: comickResult.fallbackExternalUrl || fallbackUrl || '',
          };
        }

        const wcResult = await tryWeebCentralChapters(candidateTitles);
        if (wcResult.chapters.length > 0) {
          return {
            source: 'weebcentral' as const,
            chapters: wcResult.chapters,
            fallbackExternalUrl: wcResult.fallbackExternalUrl || fallbackUrl || '',
          };
        }

        const mpResult = await tryMangaPillChapters(candidateTitles);
        if (mpResult.chapters.length > 0) {
          return {
            source: 'mangapill' as const,
            chapters: mpResult.chapters,
            fallbackExternalUrl: mpResult.fallbackExternalUrl || fallbackUrl || '',
          };
        }
      }

      return {
        source: 'mangadex' as const,
        chapters: [] as NormalizedServerChapter[],
        fallbackExternalUrl:
          mdResult.fallbackExternalUrl ||
          fallbackUrl ||
          `https://mangadex.org/titles?q=${encodeURIComponent(title)}`,
      };
    };

    const isAutoOrMangaDex =
      sourceMode === 'auto' ||
      !searchUrl ||
      extensionName.includes('mangadex') ||
      searchUrl.toLowerCase().includes('mangadex.org') ||
      (isJapaneseManga && isManhwaOnlySource);

    if (isAutoOrMangaDex) {
      const cascade = await runMultiMangaCascade(
        isJapaneseManga && isManhwaOnlySource ? undefined : searchUrl
      );
      res.json({
        ok: true,
        source: cascade.source,
        chapters: cascade.chapters,
        fallbackExternalUrl: cascade.fallbackExternalUrl,
      });
      return;
    }

    const parsedSearchUrl = isPublicHttpUrl(searchUrl);
    if (!parsedSearchUrl) {
      res.status(400).json({ok: false, error: 'Invalid extension URL.'});
      return;
    }

    // Specific built-in domain shortcuts for MangaPill / WeebCentral / ComicK extensions
    if (parsedSearchUrl.hostname.includes('mangapill.com')) {
      const mpResult = await tryMangaPillChapters(candidateTitles);
      if (mpResult.chapters.length > 0) {
        res.json({
          ok: true,
          source: 'mangapill',
          chapters: mpResult.chapters,
          fallbackExternalUrl: mpResult.fallbackExternalUrl || parsedSearchUrl.toString(),
        });
        return;
      }
    }
    if (parsedSearchUrl.hostname.includes('weebcentral.com')) {
      const wcResult = await tryWeebCentralChapters(candidateTitles);
      if (wcResult.chapters.length > 0) {
        res.json({
          ok: true,
          source: 'weebcentral',
          chapters: wcResult.chapters,
          fallbackExternalUrl: wcResult.fallbackExternalUrl || parsedSearchUrl.toString(),
        });
        return;
      }
    }
    if (parsedSearchUrl.hostname.includes('comick')) {
      const ckResult = await tryComicKChapters(candidateTitles);
      if (ckResult.chapters.length > 0) {
        res.json({
          ok: true,
          source: 'comick',
          chapters: ckResult.chapters,
          fallbackExternalUrl: ckResult.fallbackExternalUrl || parsedSearchUrl.toString(),
        });
        return;
      }
    }

    try {
      const resp = await fetch(parsedSearchUrl.toString(), {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'text/html,application/xhtml+xml',
          Referer: parsedSearchUrl.origin,
        },
        signal: AbortSignal.timeout(7000),
      });

      if (resp.ok) {
        const html = await resp.text();
        const anchorRegex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        const seriesCandidates: {url: string; score: number}[] = [];

        let match: RegExpExecArray | null;
        while ((match = anchorRegex.exec(html)) !== null) {
          const href = decodeHtmlEntities(match[1]);
          const text = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
          if (!href || href.startsWith('#') || href.startsWith('javascript:')) continue;

          let resolved: string;
          try {
            resolved = new URL(href, parsedSearchUrl.origin).toString();
          } catch {
            continue;
          }
          if (!isPublicHttpUrl(resolved)) continue;
          if (/\/(?:chapter|ch)[-_\/]?\d/i.test(resolved)) continue;
          if (!/(manga|series|title|comic|manhwa|read)/i.test(resolved)) continue;

          const slugText = resolved.split('/').filter(Boolean).pop()?.replace(/[-_]+/g, ' ') || '';
          const score = getBestTitleMatchScore(candidateTitles, [text, slugText]);
          if (score >= STRICT_TITLE_MATCH_THRESHOLD && !seriesCandidates.some((c) => c.url === resolved)) {
            seriesCandidates.push({url: resolved, score});
          }
        }
        seriesCandidates.sort((a, b) => b.score - a.score);

        for (const cand of seriesCandidates.slice(0, 2)) {
          const seriesResp = await fetch(cand.url, {
            headers: {
              'User-Agent': BROWSER_UA,
              Accept: 'text/html,application/xhtml+xml',
              Referer: parsedSearchUrl.origin,
            },
            signal: AbortSignal.timeout(7000),
          });
          if (!seriesResp.ok) continue;
          const seriesHtml = await seriesResp.text();

          const h1Match = seriesHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
          const titleTagMatch = seriesHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          const pageTitles = [
            h1Match ? decodeHtmlEntities(h1Match[1].replace(/<[^>]+>/g, ' ').trim()) : '',
            titleTagMatch ? decodeHtmlEntities(titleTagMatch[1].replace(/<[^>]+>/g, ' ').trim()) : '',
          ].filter(Boolean);
          if (
            pageTitles.length > 0 &&
            getBestTitleMatchScore(candidateTitles, pageTitles) < STRICT_TITLE_MATCH_THRESHOLD
          ) {
            continue;
          }

          const chapters: NormalizedServerChapter[] = [];
          let sMatch: RegExpExecArray | null;
          anchorRegex.lastIndex = 0;
          while ((sMatch = anchorRegex.exec(seriesHtml)) !== null) {
            const href = decodeHtmlEntities(sMatch[1]);
            const text = decodeHtmlEntities(sMatch[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
            let resolved: string;
            try {
              resolved = new URL(href, cand.url).toString();
            } catch {
              continue;
            }
            if (!isPublicHttpUrl(resolved)) continue;
            const chMatch =
              text.match(/\bch(?:apter)?\.?\s*(\d+(?:\.\d+)?)/i) ||
              resolved.match(/(?:chapter|ch)[-_\/]?(\d+(?:\.\d+)?)/i);
            if (chMatch) {
              chapters.push({
                id: resolved,
                chapterNumber: chMatch[1],
                label: text || `Chapter ${chMatch[1]}`,
                url: resolved,
                scanlationGroup: extensionName || 'Extension',
                source: 'extension',
              });
            }
          }

          const deduped = sortChaptersAsc(
            Array.from(new Map(chapters.map((c) => [c.url, c])).values())
          ).slice(0, 300);

          if (deduped.length > 0) {
            res.json({
              ok: true,
              source: 'extension',
              chapters: deduped,
              fallbackExternalUrl: cand.url,
            });
            return;
          }
        }
      }

      // If custom extension had no verified matching series/chapters, cascade cleanly across valid manga sources
      const cascade = await runMultiMangaCascade(parsedSearchUrl.toString());
      res.json({
        ok: true,
        source: cascade.source,
        chapters: cascade.chapters,
        fallbackExternalUrl: cascade.fallbackExternalUrl,
      });
    } catch {
      const cascade = await runMultiMangaCascade(parsedSearchUrl.toString());
      res.json({
        ok: true,
        source: cascade.source,
        chapters: cascade.chapters,
        fallbackExternalUrl: cascade.fallbackExternalUrl,
      });
    }
  });

  app.post('/api/manga/pages', async (req, res) => {
    const source = typeof req.body?.source === 'string' ? req.body.source : '';
    const chapterId = typeof req.body?.chapterId === 'string' ? req.body.chapterId.trim() : '';
    const chapterUrl = typeof req.body?.chapterUrl === 'string' ? req.body.chapterUrl.trim() : '';
    const dataSaver = Boolean(req.body?.dataSaver);

    if (source === 'mangadex' && chapterId) {
      try {
        const atHomeResp = await fetch(
          `https://api.mangadex.org/at-home/server/${encodeURIComponent(chapterId)}`,
          {
            headers: {Accept: 'application/json', 'User-Agent': 'Ryuxy/1.0'},
            signal: AbortSignal.timeout(7000),
          }
        );
        if (!atHomeResp.ok) {
          throw new Error(`MangaDex image server returned ${atHomeResp.status}`);
        }
        const atHomeJson = (await atHomeResp.json()) as {
          baseUrl?: string;
          chapter?: {hash?: string; data?: string[]; dataSaver?: string[]};
        };
        const baseUrl = atHomeJson.baseUrl || '';
        const hash = atHomeJson.chapter?.hash || '';
        const files = dataSaver
          ? atHomeJson.chapter?.dataSaver ?? atHomeJson.chapter?.data ?? []
          : atHomeJson.chapter?.data ?? [];
        const folder = dataSaver && atHomeJson.chapter?.dataSaver?.length ? 'data-saver' : 'data';

        const pages = files.map((file, idx) => ({
          index: idx + 1,
          imageUrl: `${baseUrl}/${folder}/${hash}/${file}`,
          rawUrl: `${baseUrl}/${folder}/${hash}/${file}`,
        }));

        res.json({
          ok: true,
          pages,
          referer: 'https://mangadex.org/',
          fallbackExternalUrl: `https://mangadex.org/chapter/${encodeURIComponent(chapterId)}`,
        });
        return;
      } catch (err) {
        res.json({
          ok: true,
          pages: [],
          fallbackExternalUrl: `https://mangadex.org/chapter/${encodeURIComponent(chapterId)}`,
          error: err instanceof Error ? err.message : 'Unable to load chapter pages.',
        });
        return;
      }
    }

    if (source === 'comick' && chapterId) {
      for (const host of ['https://api.comick.fun', 'https://api.comick.io']) {
        try {
          const chResp = await fetch(`${host}/chapter/${encodeURIComponent(chapterId)}`, {
            headers: {
              Accept: 'application/json',
              'User-Agent': BROWSER_UA,
              Referer: 'https://comick.io/',
            },
            signal: AbortSignal.timeout(7500),
          });
          if (!chResp.ok) continue;
          const chJson = (await chResp.json()) as {
            chapter?: {md_images?: {b2key?: string}[]};
          };
          const imgs = chJson.chapter?.md_images ?? [];
          const pages = imgs
            .filter((img) => typeof img.b2key === 'string' && img.b2key.trim().length > 0)
            .map((img, idx) => {
              const url = `https://meo.comick.pictures/${img.b2key}`;
              return {index: idx + 1, imageUrl: url, rawUrl: url};
            });
          if (pages.length > 0) {
            res.json({
              ok: true,
              pages,
              referer: 'https://comick.io/',
              fallbackExternalUrl: chapterUrl || `https://comick.io/`,
            });
            return;
          }
        } catch {
          // try next host
        }
      }
      res.json({
        ok: true,
        pages: [],
        fallbackExternalUrl: chapterUrl || 'https://comick.io/',
      });
      return;
    }

    if (source === 'weebcentral' && chapterId) {
      try {
        const imgResp = await fetch(
          `https://weebcentral.com/chapters/${encodeURIComponent(
            chapterId
          )}/images?is_prev=False&current_page=1&reading_style=vertical_strip`,
          {
            headers: {
              'User-Agent': BROWSER_UA,
              Accept: 'text/html,application/xhtml+xml',
              Referer: chapterUrl || 'https://weebcentral.com/',
            },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (imgResp.ok) {
          const html = await imgResp.text();
          const pages = extractImagesFromHtml(html, 'https://weebcentral.com/');
          res.json({
            ok: true,
            pages,
            referer: 'https://weebcentral.com/',
            fallbackExternalUrl: chapterUrl || `https://weebcentral.com/chapters/${chapterId}`,
          });
          return;
        }
      } catch {
        // fall through
      }
    }

    const parsedChapterUrl = isPublicHttpUrl(chapterUrl);
    if (!parsedChapterUrl) {
      res.status(400).json({ok: false, error: 'Valid chapterUrl is required.'});
      return;
    }

    try {
      const resp = await fetch(parsedChapterUrl.toString(), {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'text/html,application/xhtml+xml',
          Referer: parsedChapterUrl.origin,
        },
        signal: AbortSignal.timeout(8500),
      });
      if (!resp.ok) {
        res.json({
          ok: true,
          pages: [],
          fallbackExternalUrl: parsedChapterUrl.toString(),
        });
        return;
      }

      const html = await resp.text();
      const pages = extractImagesFromHtml(html, parsedChapterUrl.toString());

      res.json({
        ok: true,
        pages,
        referer: parsedChapterUrl.origin,
        fallbackExternalUrl: parsedChapterUrl.toString(),
      });
    } catch {
      res.json({
        ok: true,
        pages: [],
        fallbackExternalUrl: parsedChapterUrl.toString(),
      });
    }
  });

  app.get('/api/manga/image-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const rawReferer = typeof req.query.referer === 'string' ? req.query.referer : '';
    const targetUrl = isPublicHttpUrl(rawUrl);
    if (!targetUrl) {
      res.status(400).send('Invalid image URL');
      return;
    }

    const refererUrl = rawReferer ? isPublicHttpUrl(rawReferer) : null;
    try {
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          Referer: refererUrl ? refererUrl.origin : targetUrl.origin,
        },
        signal: AbortSignal.timeout(12000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).send('Failed to fetch upstream image');
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.length > 15 * 1024 * 1024) {
        res.status(413).send('Image exceeds size limit');
        return;
      }

      const rawContentType = upstream.headers.get('content-type') || '';
      const resolvedMime = detectImageMime(buffer, rawContentType);
      if (!resolvedMime) {
        res.status(415).send('Upstream response is not an image');
        return;
      }

      res.setHeader('Content-Type', resolvedMime);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buffer);
    } catch {
      res.status(502).send('Image proxy error');
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : {server: httpServer},
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Ryuxy server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
