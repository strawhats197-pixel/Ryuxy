import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, Type} from '@google/genai';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';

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
  app.use(express.json({limit: '1mb'}));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-gemini-api-key');
    if (_req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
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
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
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
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .trim();
  }

  app.post('/api/manga/chapters', async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : '';
    const searchUrl = typeof req.body?.searchUrl === 'string' ? req.body.searchUrl.trim() : '';
    const extensionName =
      typeof req.body?.extensionName === 'string' ? req.body.extensionName.trim().toLowerCase() : '';

    if (!title) {
      res.status(400).json({ok: false, error: 'Manga title is required.'});
      return;
    }

    const isMangaDex =
      extensionName.includes('mangadex') || searchUrl.toLowerCase().includes('mangadex.org');

    if (isMangaDex || !searchUrl) {
      try {
        const searchResp = await fetch(
          `https://api.mangadex.org/manga?title=${encodeURIComponent(
            title
          )}&limit=5&contentRating[]=safe&contentRating[]=suggestive&order[relevance]=desc`,
          {
            headers: {Accept: 'application/json', 'User-Agent': 'Ryuxy/1.0'},
            signal: AbortSignal.timeout(7000),
          }
        );
        if (!searchResp.ok) {
          throw new Error(`MangaDex search returned ${searchResp.status}`);
        }
        const searchJson = (await searchResp.json()) as {
          data?: {id: string; attributes?: {title?: Record<string, string>}}[];
        };
        const firstManga = searchJson.data?.[0];
        if (!firstManga?.id) {
          res.json({
            ok: true,
            source: 'mangadex',
            chapters: [],
            fallbackExternalUrl: searchUrl || `https://mangadex.org/titles?q=${encodeURIComponent(title)}`,
          });
          return;
        }

        const feedResp = await fetch(
          `https://api.mangadex.org/manga/${encodeURIComponent(
            firstManga.id
          )}/feed?translatedLanguage[]=en&order[chapter]=asc&limit=150&includes[]=scanlation_group`,
          {
            headers: {Accept: 'application/json', 'User-Agent': 'Ryuxy/1.0'},
            signal: AbortSignal.timeout(8000),
          }
        );
        if (!feedResp.ok) {
          throw new Error(`MangaDex feed returned ${feedResp.status}`);
        }
        const feedJson = (await feedResp.json()) as {
          data?: {
            id: string;
            attributes?: {
              chapter?: string | null;
              title?: string | null;
              pages?: number;
              externalUrl?: string | null;
              publishAt?: string;
            };
            relationships?: {type: string; attributes?: {name?: string}}[];
          }[];
        };

        const seenChapters = new Set<string>();
        const chapters = (feedJson.data ?? [])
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
              source: 'mangadex',
            };
          });

        res.json({
          ok: true,
          source: 'mangadex',
          mangaId: firstManga.id,
          chapters,
          fallbackExternalUrl: `https://mangadex.org/title/${firstManga.id}`,
        });
        return;
      } catch (err) {
        res.json({
          ok: true,
          source: 'mangadex',
          chapters: [],
          fallbackExternalUrl: searchUrl || `https://mangadex.org/titles?q=${encodeURIComponent(title)}`,
          note: err instanceof Error ? err.message : 'Unable to fetch MangaDex chapters.',
        });
        return;
      }
    }

    const parsedSearchUrl = isPublicHttpUrl(searchUrl);
    if (!parsedSearchUrl) {
      res.status(400).json({ok: false, error: 'Invalid extension URL.'});
      return;
    }

    try {
      const resp = await fetch(parsedSearchUrl.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) {
        res.json({
          ok: true,
          source: 'extension',
          chapters: [],
          fallbackExternalUrl: parsedSearchUrl.toString(),
        });
        return;
      }

      const html = await resp.text();
      const anchorRegex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      const tokens = title
        .toLowerCase()
        .split(/\s+/)
        .filter((w: string) => w.length >= 3);

      let candidateSeriesUrl: string | null = null;
      const directChapterLinks: {id: string; chapterNumber: string; label: string; url: string; source: string}[] = [];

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

        const chMatch =
          text.match(/\bch(?:apter)?\.?\s*(\d+(?:\.\d+)?)/i) ||
          resolved.match(/(?:chapter|ch)[-_\/]?(\d+(?:\.\d+)?)/i);
        if (chMatch) {
          directChapterLinks.push({
            id: resolved,
            chapterNumber: chMatch[1],
            label: text || `Chapter ${chMatch[1]}`,
            url: resolved,
            source: 'extension',
          });
          continue;
        }

        if (!candidateSeriesUrl && tokens.length > 0) {
          const hay = `${text} ${resolved}`.toLowerCase();
          const hits = tokens.filter((t: string) => hay.includes(t)).length;
          if (hits >= Math.min(2, tokens.length) && /(manga|series|title|comic|manhwa)/i.test(resolved)) {
            candidateSeriesUrl = resolved;
          }
        }
      }

      let chapters = directChapterLinks;
      if (chapters.length === 0 && candidateSeriesUrl) {
        const seriesResp = await fetch(candidateSeriesUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
            Accept: 'text/html,application/xhtml+xml',
            Referer: parsedSearchUrl.origin,
          },
          signal: AbortSignal.timeout(7000),
        });
        if (seriesResp.ok) {
          const seriesHtml = await seriesResp.text();
          let sMatch: RegExpExecArray | null;
          anchorRegex.lastIndex = 0;
          while ((sMatch = anchorRegex.exec(seriesHtml)) !== null) {
            const href = decodeHtmlEntities(sMatch[1]);
            const text = decodeHtmlEntities(sMatch[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
            let resolved: string;
            try {
              resolved = new URL(href, candidateSeriesUrl).toString();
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
                source: 'extension',
              });
            }
          }
        }
      }

      const deduped = Array.from(new Map(chapters.map((c) => [c.url, c])).values()).slice(0, 120);
      res.json({
        ok: true,
        source: 'extension',
        chapters: deduped,
        fallbackExternalUrl: candidateSeriesUrl || parsedSearchUrl.toString(),
      });
    } catch {
      res.json({
        ok: true,
        source: 'extension',
        chapters: [],
        fallbackExternalUrl: parsedSearchUrl.toString(),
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
        }));

        res.json({
          ok: true,
          pages,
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

    const parsedChapterUrl = isPublicHttpUrl(chapterUrl);
    if (!parsedChapterUrl) {
      res.status(400).json({ok: false, error: 'Valid chapterUrl is required.'});
      return;
    }

    try {
      const resp = await fetch(parsedChapterUrl.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
          Referer: parsedChapterUrl.origin,
        },
        signal: AbortSignal.timeout(8000),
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
      const imgRegex = /<img[^>]+?(?:data-src|data-lazy-src|data-original|src)=["']([^"']+)["'][^>]*>/gi;
      const seen = new Set<string>();
      const pages: {index: number; imageUrl: string; rawUrl: string}[] = [];

      let match: RegExpExecArray | null;
      while ((match = imgRegex.exec(html)) !== null) {
        const rawSrc = decodeHtmlEntities(match[1]);
        if (!rawSrc || rawSrc.startsWith('data:') || /\.(svg|gif|ico)(\?|$)/i.test(rawSrc)) continue;
        if (/(logo|avatar|icon|banner|badge|discord|paypal|kofi|emoji)/i.test(rawSrc)) continue;

        let resolved: string;
        try {
          resolved = new URL(rawSrc, parsedChapterUrl.toString()).toString();
        } catch {
          continue;
        }
        if (!isPublicHttpUrl(resolved) || seen.has(resolved)) continue;
        seen.add(resolved);
        pages.push({
          index: pages.length + 1,
          imageUrl: resolved,
          rawUrl: resolved,
        });
      }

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
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          Referer: refererUrl ? refererUrl.origin : targetUrl.origin,
        },
        signal: AbortSignal.timeout(10000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).send('Failed to fetch upstream image');
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(415).send('Upstream response is not an image');
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.length > 15 * 1024 * 1024) {
        res.status(413).send('Image exceeds size limit');
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buffer);
    } catch {
      res.status(502).send('Image proxy error');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ryuxy server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
