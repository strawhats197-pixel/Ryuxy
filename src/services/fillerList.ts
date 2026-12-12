import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {
  AnimeEpisodeInfo,
  EpisodeKind,
  FillerRange,
  JikanEpisode,
  StoryArc,
} from '../types/anime';
import {idbCacheGet, idbCacheSet} from './idbCache';
import {fetchAnimeEpisodes, fetchKitsuEpisodeTitleMap} from './jikan';
import {SWR_DEFAULT_TTL_MS, readSwrSync, writeSwrCache} from './swrCache';

const AFL_BASE = 'https://www.animefillerlist.com/shows';
const AFL_CACHE_NS = 'afl_v2';
const AFL_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

const memCache = new Map<string, {ts: number; episodes: AnimeEpisodeInfo[]; arcs: StoryArc[]}>();
const inFlightCache = new Map<string, Promise<{episodes: AnimeEpisodeInfo[]; arcs: StoryArc[]}>>();

const CURATED_STORY_ARCS: Record<string, StoryArc[]> = {
  'one piece': [
    {name: 'Romance Dawn & East Blue', start: 1, end: 53, type: 'manga_canon'},
    {name: 'Loguetown & Warship Island', start: 54, end: 61, type: 'mixed'},
    {name: 'Arabasta Saga', start: 62, end: 135, type: 'manga_canon'},
    {name: 'Skypiea & G-8', start: 136, end: 206, type: 'mixed'},
    {name: 'Water 7 & Enies Lobby', start: 207, end: 325, type: 'manga_canon'},
    {name: 'Thriller Bark', start: 337, end: 381, type: 'manga_canon'},
    {name: 'Summit War & Marineford', start: 385, end: 516, type: 'manga_canon'},
    {name: 'Fish-Man Island & Punk Hazard', start: 517, end: 628, type: 'manga_canon'},
    {name: 'Dressrosa', start: 629, end: 746, type: 'manga_canon'},
    {name: 'Zou & Whole Cake Island', start: 751, end: 877, type: 'manga_canon'},
    {name: 'Wano Country', start: 890, end: 1085, type: 'manga_canon'},
    {name: 'Egghead Island', start: 1086, end: 1300, type: 'manga_canon'},
  ],
  naruto: [
    {name: 'Land of Waves', start: 1, end: 19, type: 'manga_canon'},
    {name: 'Chunin Exams', start: 20, end: 67, type: 'manga_canon'},
    {name: 'Konoha Crush', start: 68, end: 80, type: 'manga_canon'},
    {name: 'Search for Tsunade', start: 81, end: 100, type: 'manga_canon'},
    {name: 'Sasuke Recovery Mission', start: 107, end: 135, type: 'manga_canon'},
    {name: 'Post-Valley Filler Saga', start: 136, end: 220, type: 'filler'},
  ],
  'naruto shippuden': [
    {name: 'Kazekage Rescue & Tenchi Bridge', start: 1, end: 53, type: 'manga_canon'},
    {name: 'Akatsuki Suppression & Itachi Pursuit', start: 72, end: 143, type: 'manga_canon'},
    {name: 'Pain Assault', start: 152, end: 175, type: 'manga_canon'},
    {name: 'Five Kage Summit', start: 197, end: 222, type: 'manga_canon'},
    {name: 'Fourth Shinobi World War', start: 261, end: 375, type: 'mixed'},
    {name: 'Kaguya & Final Valley', start: 414, end: 479, type: 'manga_canon'},
  ],
  bleach: [
    {name: 'Substitute Shinigami & Soul Society', start: 1, end: 63, type: 'manga_canon'},
    {name: 'Bount Arc (Filler)', start: 64, end: 109, type: 'filler'},
    {name: 'Arrancar & Hueco Mundo', start: 110, end: 229, type: 'mixed'},
    {name: 'Fake Karakura Town', start: 266, end: 310, type: 'manga_canon'},
    {name: 'The Lost Agent (Fullbring)', start: 343, end: 366, type: 'manga_canon'},
  ],
};

function isGenericTitle(title: string | null | undefined, epNum: number): boolean {
  const clean = (title || '').trim();
  if (!clean) return true;
  if (/^(episode|ep\.?)\s*0*\d+$/i.test(clean)) return true;
  return clean.toLowerCase() === `episode ${epNum}`;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&#x0*27;/gi, "'")
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeEpisodeKind(
  rawTypeOrClass?: string | null,
  fallbackFiller?: boolean,
  fallbackRecap?: boolean
): EpisodeKind {
  const s = (rawTypeOrClass || '').toLowerCase().trim();
  if (s) {
    if (s.includes('mixed')) return 'mixed';
    if (s.includes('anime_canon') || s.includes('anime canon')) return 'anime_canon';
    if (s.includes('filler')) return 'filler';
    if (s.includes('manga_canon') || s.includes('manga canon')) return 'manga_canon';
    if (s === 'canon') return 'manga_canon';
  }
  if (fallbackFiller) return 'filler';
  if (fallbackRecap) return 'mixed';
  return 'canon';
}

export function getEpisodeKindLabel(kind?: EpisodeKind | null, recap?: boolean): string {
  switch (kind) {
    case 'manga_canon':
      return 'Manga Canon';
    case 'anime_canon':
      return 'Anime Canon';
    case 'mixed':
      return recap ? 'Recap' : 'Mixed';
    case 'filler':
      return 'Filler';
    case 'canon':
      return recap ? 'Recap' : 'Canon';
    default:
      return recap ? 'Recap' : 'Canon';
  }
}

export function isFillerKind(kind?: EpisodeKind | null): boolean {
  return kind === 'filler';
}

export function isMangaCanonKind(kind?: EpisodeKind | null): boolean {
  return kind === 'manga_canon' || kind === 'canon';
}

function toAflSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u00d7/g, ' x ')
    .replace(/['’`]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function hasExplicitSequelSeason(rawTitle: string): boolean {
  return /\b(?:season\s*[2-9]|(?:2nd|3rd|4th|5th|6th|7th)\s+season|part\s*[2-9]|cour\s*[2-9]|2nd\s+cour|3rd\s+cour)\b/i.test(
    rawTitle
  );
}

export function buildAnimeFillerListSlugs(params: {
  title?: string;
  englishTitle?: string | null;
  romajiTitle?: string | null;
  synonyms?: string[] | null;
}): string[] {
  const orderedTitles = [
    params.englishTitle,
    params.title,
    params.romajiTitle,
    ...(params.synonyms ?? []),
  ]
    .map((t) => (t || '').trim())
    .filter((t) => Boolean(t) && /[a-zA-Z0-9]/.test(t));

  const seen = new Set<string>();
  const candidates: string[] = [];
  const push = (slug: string) => {
    const clean = slug.replace(/^-+|-+$/g, '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      candidates.push(clean);
    }
  };

  for (const raw of orderedTitles) {
    const base = toAflSlug(raw);
    if (!base) continue;
    push(base);

    // Handle double-'u' Romaji spellings like "Naruto: Shippuuden" -> "naruto-shippuden"
    if (base.includes('shippuuden')) {
      push(base.replace(/shippuuden/g, 'shippuden'));
    }

    // Handle "(2011)" year suffixes like "Hunter x Hunter (2011)" -> "hunter-x-hunter"
    const withoutYear = base.replace(/-(?:19|20)\d{2}$/, '');
    if (withoutYear !== base) {
      push(withoutYear);
    }

    // Strip "-the-animation" if not a sequel season
    const withoutAnim = withoutYear.replace(/-the-animation$/, '');
    if (withoutAnim !== withoutYear) {
      push(withoutAnim);
    }

    // Only strip "-tv" suffix when harmless
    const withoutTv = withoutYear.replace(/-tv$/, '');
    if (withoutTv !== withoutYear && !hasExplicitSequelSeason(raw)) {
      push(withoutTv);
    }
  }

  return candidates.slice(0, 6);
}

export function parseAnimeFillerListHtml(html: string): AnimeEpisodeInfo[] {
  if (!html || !html.includes('EpisodeList')) return [];

  const parsedMap = new Map<number, AnimeEpisodeInfo>();

  // 1. Prefer DOMParser in browser / Android WebView for rock-solid table cell parsing
  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const rows = doc.querySelectorAll('table.EpisodeList tbody tr, table.EpisodeList tr');
      rows.forEach((tr) => {
        const numText = tr.querySelector('td.Number')?.textContent?.trim() || '';
        const epNum = parseInt(numText, 10);
        if (!Number.isFinite(epNum) || epNum <= 0) return;

        const titleEl = tr.querySelector('td.Title a') || tr.querySelector('td.Title');
        const rawTitle = (titleEl?.textContent || '').replace(/\s+/g, ' ').trim();
        const typeEl = tr.querySelector('td.Type');
        const rawTypeText = (typeEl?.textContent || '').replace(/\s+/g, ' ').trim();
        const typeSpanClass = typeEl?.querySelector('span')?.className || '';
        const trClass = tr.className || '';
        const kind = normalizeEpisodeKind(`${rawTypeText} ${typeSpanClass} ${trClass}`);
        const airedText = tr.querySelector('td.Date')?.textContent?.trim() || null;

        parsedMap.set(epNum, {
          number: epNum,
          title: !isGenericTitle(rawTitle, epNum) ? rawTitle : `Episode ${epNum}`,
          filler: kind === 'filler',
          recap: false,
          kind,
          rawType: getEpisodeKindLabel(kind),
          aired: airedText || null,
          source: 'animefillerlist',
        });
      });
    } catch {
      // fall through to regex parser
    }
  }

  // 2. Regex fallback if DOMParser isn't available or matched 0 rows
  if (parsedMap.size === 0) {
    const tableMatch = html.match(/<table[^>]*class=["'][^"']*EpisodeList[^"']*["'][^>]*>([\s\S]*?)<\/table>/i);
    const scope = tableMatch ? tableMatch[1] : html;
    const trRegex = /<tr([^>]*)>([\s\S]*?)<\/tr>/gi;
    let m: RegExpExecArray | null;
    while ((m = trRegex.exec(scope)) !== null) {
      const trAttrs = m[1] || '';
      const rowHtml = m[2] || '';
      const numMatch = rowHtml.match(/<td[^>]*class=["'][^"']*Number[^"']*["'][^>]*>([\s\S]*?)<\/td>/i);
      if (!numMatch) continue;
      const epNum = parseInt(decodeHtmlEntities(numMatch[1].replace(/<[^>]+>/g, '')), 10);
      if (!Number.isFinite(epNum) || epNum <= 0) continue;

      const titleMatch = rowHtml.match(/<td[^>]*class=["'][^"']*Title[^"']*["'][^>]*>([\s\S]*?)<\/td>/i);
      const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ' ')) : '';

      const typeMatch = rowHtml.match(/<td[^>]*class=["'][^"']*Type[^"']*["'][^>]*>([\s\S]*?)<\/td>/i);
      const rawTypeHtml = typeMatch ? typeMatch[1] : '';
      const rawTypeText = decodeHtmlEntities(rawTypeHtml.replace(/<[^>]+>/g, ' '));
      const classMatch = trAttrs.match(/class=["']([^"']+)["']/i);
      const kind = normalizeEpisodeKind(`${rawTypeText} ${rawTypeHtml} ${classMatch?.[1] || ''}`);

      const dateMatch = rowHtml.match(/<td[^>]*class=["'][^"']*Date[^"']*["'][^>]*>([\s\S]*?)<\/td>/i);
      const airedText = dateMatch ? decodeHtmlEntities(dateMatch[1].replace(/<[^>]+>/g, '')) : null;

      parsedMap.set(epNum, {
        number: epNum,
        title: !isGenericTitle(rawTitle, epNum) ? rawTitle : `Episode ${epNum}`,
        filler: kind === 'filler',
        recap: false,
        kind,
        rawType: getEpisodeKindLabel(kind),
        aired: airedText || null,
        source: 'animefillerlist',
      });
    }
  }

  return Array.from(parsedMap.values()).sort((a, b) => a.number - b.number);
}

function getBackendBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (Capacitor.isNativePlatform()) {
    return configured;
  }
  return '';
}

async function fetchAflHtmlForSlug(slug: string): Promise<{html: string; episodes?: AnimeEpisodeInfo[]} | null> {
  const targetUrl = `${AFL_BASE}/${encodeURIComponent(slug)}`;

  // 1. Native Android: direct CapacitorHttp.get (zero CORS restrictions, works offline from Render)
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await CapacitorHttp.get({
        url: targetUrl,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        connectTimeout: 8000,
        readTimeout: 8000,
      });
      if (res.status >= 200 && res.status < 300 && typeof res.data === 'string' && res.data.includes('EpisodeList')) {
        return {html: res.data};
      }
      if (res.status === 404) {
        return null;
      }
    } catch {
      // Fall through to backend/CORS proxy fallback
    }
  }

  // 2. App Backend proxy (/api/anime/filler-list?slug=...) when running on web or configured native base
  const backendBase = getBackendBaseUrl();
  if (!Capacitor.isNativePlatform() || backendBase) {
    try {
      const resp = await fetch(
        `${backendBase}/api/anime/filler-list?slug=${encodeURIComponent(slug)}`,
        {signal: AbortSignal.timeout(6500)}
      );
      if (resp.ok) {
        const json = (await resp.json()) as {
          ok?: boolean;
          episodes?: AnimeEpisodeInfo[];
        };
        if (Array.isArray(json.episodes) && json.episodes.length > 0) {
          return {html: '', episodes: json.episodes};
        }
        return null;
      }
    } catch {
      // Backend might be sleeping or static preview — continue to CORS proxies
    }
  }

  // 3. Public CORS proxy fallbacks for static Web / offline Render
  const proxyUrls = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(targetUrl)}`,
  ];
  for (const proxyUrl of proxyUrls) {
    try {
      const res = await fetch(proxyUrl, {signal: AbortSignal.timeout(6500)});
      if (!res.ok) continue;
      const html = await res.text();
      if (html && html.includes('EpisodeList')) {
        return {html};
      }
    } catch {
      // Try next proxy
    }
  }

  return null;
}

export async function fetchAnimeFillerListFromSite(params: {
  anilistId: number;
  title?: string;
  englishTitle?: string | null;
  romajiTitle?: string | null;
  synonyms?: string[] | null;
  totalEpisodes?: number | null;
}): Promise<AnimeEpisodeInfo[]> {
  const cacheKey = `afl_${params.anilistId}`;
  const swrHit = readSwrSync<AnimeEpisodeInfo[]>(`afl:${cacheKey}`, {
    ttlMs: SWR_DEFAULT_TTL_MS,
    allowStale: false,
  });
  if (swrHit && Array.isArray(swrHit.data) && swrHit.data.length > 0) {
    return swrHit.data;
  }

  const cached = await idbCacheGet<AnimeEpisodeInfo[]>(AFL_CACHE_NS, cacheKey, {
    ttlMs: AFL_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (Array.isArray(cached) && cached.length > 0) {
    writeSwrCache(`afl:${cacheKey}`, cached);
    return cached;
  }

  const slugs = buildAnimeFillerListSlugs(params);
  if (slugs.length === 0) return [];

  for (let i = 0; i < slugs.length; i += 1) {
    const slug = slugs[i];
    const fetched = await fetchAflHtmlForSlug(slug);
    if (!fetched) continue;

    const episodes =
      fetched.episodes && fetched.episodes.length > 0
        ? fetched.episodes.map((ep) => ({
            ...ep,
            kind: normalizeEpisodeKind(ep.rawType || ep.kind, ep.filler, ep.recap),
            rawType: getEpisodeKindLabel(normalizeEpisodeKind(ep.rawType || ep.kind, ep.filler, ep.recap), ep.recap),
            source: 'animefillerlist' as const,
          }))
        : parseAnimeFillerListHtml(fetched.html);

    if (episodes.length === 0) continue;

    // Safeguard: don't match a 12-26 ep sequel season onto a 100+ ep cumulative Season 1 AFL list
    const knownTotal = params.totalEpisodes ?? 0;
    const maxAflEp = episodes[episodes.length - 1]?.number ?? episodes.length;
    if (
      knownTotal > 0 &&
      knownTotal <= 40 &&
      maxAflEp > knownTotal * 1.6 &&
      i > 0
    ) {
      continue;
    }

    writeSwrCache(`afl:${cacheKey}`, episodes);
    void idbCacheSet(AFL_CACHE_NS, cacheKey, episodes, {maxBytes: 420_000});
    return episodes;
  }

  return [];
}

function buildStoryArcsForTitle(
  titles: string[],
  episodes: AnimeEpisodeInfo[],
  maxEp: number
): StoryArc[] {
  const lowerCombined = titles.join(' ').toLowerCase();
  const matchedKey = Object.keys(CURATED_STORY_ARCS).find((k) => {
    if (k === 'naruto') {
      return /\bnaruto\b/.test(lowerCombined) && !lowerCombined.includes('shippuden') && !lowerCombined.includes('shippuuden') && !lowerCombined.includes('boruto');
    }
    return lowerCombined.includes(k);
  });

  if (matchedKey) {
    const epMap = new Map<number, AnimeEpisodeInfo>();
    for (const ep of episodes) epMap.set(ep.number, ep);

    return CURATED_STORY_ARCS[matchedKey]
      .filter((a) => maxEp === 0 || a.start <= maxEp)
      .map((a) => {
        const end = maxEp > 0 ? Math.min(a.end, maxEp) : a.end;
        const slice = episodes.filter((e) => e.number >= a.start && e.number <= end);
        if (slice.length === 0) return {...a, end};

        const fillerCount = slice.filter((e) => e.kind === 'filler' || e.filler).length;
        const mixedCount = slice.filter((e) => e.kind === 'mixed').length;
        const animeCanonCount = slice.filter((e) => e.kind === 'anime_canon').length;
        const mangaCanonCount = slice.filter((e) => e.kind === 'manga_canon' || e.kind === 'canon').length;

        const derivedType: EpisodeKind =
          fillerCount === slice.length
            ? 'filler'
            : animeCanonCount === slice.length
            ? 'anime_canon'
            : mangaCanonCount === slice.length
            ? 'manga_canon'
            : fillerCount > 0 || mixedCount > 0 || (animeCanonCount > 0 && mangaCanonCount > 0)
            ? 'mixed'
            : a.type;

        return {...a, end, type: derivedType};
      });
  }

  if (maxEp <= 0) return [];

  const chunkSize = maxEp > 100 ? 25 : maxEp > 40 ? 12 : maxEp;
  const arcs: StoryArc[] = [];
  for (let start = 1; start <= maxEp; start += chunkSize) {
    const end = Math.min(maxEp, start + chunkSize - 1);
    const slice = episodes.filter((e) => e.number >= start && e.number <= end);
    const fillerCount = slice.filter((e) => e.kind === 'filler' || e.filler).length;
    const mixedCount = slice.filter((e) => e.kind === 'mixed').length;
    const animeCanonCount = slice.filter((e) => e.kind === 'anime_canon').length;
    const mangaCanonCount = slice.filter((e) => e.kind === 'manga_canon' || e.kind === 'canon').length;

    let arcType: EpisodeKind = 'canon';
    if (slice.length > 0) {
      if (fillerCount === slice.length) arcType = 'filler';
      else if (animeCanonCount === slice.length) arcType = 'anime_canon';
      else if (mangaCanonCount === slice.length) arcType = 'manga_canon';
      else if (fillerCount > 0 || mixedCount > 0 || (animeCanonCount > 0 && mangaCanonCount > 0)) {
        arcType = 'mixed';
      }
    }
    arcs.push({
      name:
        maxEp <= 26 && start === 1 && end === maxEp
          ? 'Main Story'
          : `Part ${arcs.length + 1} (Ep ${start}–${end})`,
      start,
      end,
      type: arcType,
    });
  }
  return arcs;
}

export async function resolveCompleteAnimeEpisodes(params: {
  anilistId: number;
  malId?: number | null;
  title: string;
  englishTitle?: string | null;
  romajiTitle?: string | null;
  synonyms?: string[] | null;
  totalEpisodes?: number | null;
}): Promise<{episodes: AnimeEpisodeInfo[]; arcs: StoryArc[]}> {
  const cacheKey = `merged_${params.anilistId}_${params.malId || 0}`;
  const swrHit = readSwrSync<{episodes: AnimeEpisodeInfo[]; arcs: StoryArc[]}>(`afl:${cacheKey}`, {
    ttlMs: SWR_DEFAULT_TTL_MS,
    allowStale: false,
  });
  if (swrHit && Array.isArray(swrHit.data.episodes) && swrHit.data.episodes.length > 0) {
    return swrHit.data;
  }

  const mem = memCache.get(cacheKey);
  if (mem && Date.now() - mem.ts < AFL_TTL_MS) {
    return {episodes: mem.episodes, arcs: mem.arcs};
  }

  const existing = inFlightCache.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    const idbCached = await idbCacheGet<{
      ts: number;
      episodes: AnimeEpisodeInfo[];
      arcs: StoryArc[];
    }>(AFL_CACHE_NS, cacheKey, {
      ttlMs: AFL_TTL_MS,
      allowExpired: !navigator.onLine,
    });
    if (idbCached && Array.isArray(idbCached.episodes) && idbCached.episodes.length > 0) {
      memCache.set(cacheKey, idbCached);
      writeSwrCache(`afl:${cacheKey}`, {episodes: idbCached.episodes, arcs: idbCached.arcs ?? []});
      return {episodes: idbCached.episodes, arcs: idbCached.arcs ?? []};
    }

    const aflPromise = fetchAnimeFillerListFromSite({
      anilistId: params.anilistId,
      title: params.title,
      englishTitle: params.englishTitle,
      romajiTitle: params.romajiTitle,
      synonyms: params.synonyms,
      totalEpisodes: params.totalEpisodes,
    }).catch(() => [] as AnimeEpisodeInfo[]);

    const fetchJikanAllPages = async (
      firstPage: Awaited<ReturnType<typeof fetchAnimeEpisodes>>
    ): Promise<JikanEpisode[]> => {
      if (!params.malId || params.malId <= 0) return [];
      try {
        const all = [...firstPage.episodes];
        const totalPages = Math.min(12, Math.max(1, firstPage.lastVisiblePage || 1));
        for (let p = 2; p <= totalPages; p += 1) {
          try {
            const pageRes = await fetchAnimeEpisodes(params.malId, p);
            all.push(...pageRes.episodes);
          } catch {
            break;
          }
        }
        return all;
      } catch {
        return [...firstPage.episodes];
      }
    };

    // Wait for AFL first; fetch Jikan page 1 (or remaining pages if short/AFL missed)
    const [aflList, jikanFirstPage] = await Promise.all([
      aflPromise,
      params.malId && params.malId > 0
        ? fetchAnimeEpisodes(params.malId, 1).catch(() => null)
        : Promise.resolve(null),
    ]);

    let jikanEpisodes: JikanEpisode[] = jikanFirstPage?.episodes ?? [];
    if (
      params.malId &&
      params.malId > 0 &&
      jikanFirstPage &&
      jikanFirstPage.hasNextPage &&
      (aflList.length === 0 || (jikanFirstPage.lastVisiblePage || 1) <= 6)
    ) {
      const fullJikan = await fetchJikanAllPages(jikanFirstPage);
      if (fullJikan.length > jikanEpisodes.length) {
        jikanEpisodes = fullJikan;
      }
    }

    const aflMap = new Map<number, AnimeEpisodeInfo>();
    for (const row of aflList) {
      aflMap.set(row.number, row);
    }

    const jikanMap = new Map<number, JikanEpisode>();
    for (const row of jikanEpisodes) {
      if (row.mal_id > 0) jikanMap.set(row.mal_id, row);
    }

    const maxEp = Math.max(
      params.totalEpisodes || 0,
      aflList.length > 0 ? aflList[aflList.length - 1].number : 0,
      jikanEpisodes.length > 0 ? jikanEpisodes[jikanEpisodes.length - 1].mal_id : 0
    );

    const genericCount = Array.from(jikanMap.values()).filter((e) =>
      isGenericTitle(e.title, e.mal_id)
    ).length;
    const kitsuMap =
      aflList.length === 0 && (jikanEpisodes.length === 0 || genericCount > Math.floor(jikanEpisodes.length * 0.3))
        ? await fetchKitsuEpisodeTitleMap(params.malId, params.englishTitle || params.title).catch(
            () => new Map<number, string>()
          )
        : new Map<number, string>();

    const merged: AnimeEpisodeInfo[] = [];
    for (let epNum = 1; epNum <= maxEp; epNum += 1) {
      const afl = aflMap.get(epNum);
      const jikan = jikanMap.get(epNum);

      const jikanTitle = (jikan?.title || '').trim();
      const jikanRomaji = (jikan?.title_romanji || '').trim();
      const aflTitle = (afl?.title || '').trim();
      const kitsuTitle = (kitsuMap.get(epNum) || '').trim();

      const resolvedTitle = !isGenericTitle(jikanTitle, epNum)
        ? jikanTitle
        : !isGenericTitle(aflTitle, epNum)
        ? aflTitle
        : !isGenericTitle(jikanRomaji, epNum)
        ? jikanRomaji
        : !isGenericTitle(kitsuTitle, epNum)
        ? kitsuTitle
        : `Episode ${epNum}`;

      // AnimeFillerList classification takes precedence when present (gives true 4-type tags).
      // Otherwise fall back cleanly to Jikan's ep.filler / ep.recap flags.
      let kind: EpisodeKind = 'canon';
      let rawType: string | undefined;
      if (afl?.kind) {
        kind = afl.kind;
        rawType = afl.rawType || getEpisodeKindLabel(kind);
      } else if (jikan?.filler) {
        kind = 'filler';
        rawType = 'Filler';
      } else if (jikan?.recap) {
        kind = 'mixed';
        rawType = 'Recap';
      } else {
        kind = 'canon';
        rawType = 'Canon';
      }

      merged.push({
        number: epNum,
        title: resolvedTitle,
        filler: kind === 'filler',
        recap: Boolean(jikan?.recap) && !afl?.kind,
        kind,
        rawType,
        aired: jikan?.aired || afl?.aired || null,
        source: afl && jikan ? 'merged' : afl ? 'animefillerlist' : 'jikan',
      });
    }

    const titleVariants = [params.englishTitle || '', params.title, params.romajiTitle || ''].filter(Boolean);
    const arcs = buildStoryArcsForTitle(titleVariants, merged, maxEp);
    const result = {ts: Date.now(), episodes: merged, arcs};

    if (merged.length > 0 && (aflList.length > 0 || jikanEpisodes.length > 0)) {
      memCache.set(cacheKey, result);
      writeSwrCache(`afl:${cacheKey}`, {episodes: merged, arcs});
      void idbCacheSet(AFL_CACHE_NS, cacheKey, result, {maxBytes: 440_000});
    }

    return {episodes: merged, arcs};
  })().finally(() => {
    inFlightCache.delete(cacheKey);
  });

  inFlightCache.set(cacheKey, task);
  return task;
}

export function buildFillerRangesFromEpisodes(episodes: AnimeEpisodeInfo[]): FillerRange[] {
  if (episodes.length === 0) return [];
  const sorted = [...episodes].sort((a, b) => a.number - b.number);
  const ranges: FillerRange[] = [];
  for (const ep of sorted) {
    const kind = normalizeEpisodeKind(ep.rawType || ep.kind, ep.filler, ep.recap);
    const prev = ranges[ranges.length - 1];
    if (prev && prev.type === kind && prev.end === ep.number - 1) {
      prev.end = ep.number;
    } else {
      ranges.push({start: ep.number, end: ep.number, type: kind});
    }
  }
  return ranges;
}
