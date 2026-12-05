import {useEffect, useMemo, useState} from 'react';
import {apiUrl} from './appMeta';
import {getPreferredTitle, isMangaMedia} from './anilist';
import {idbCacheGet, idbCacheSet} from './idbCache';
import {deriveLinkAudioTracks} from './sheets';
import {isCinemaMedia} from './tmdb';
import {AnimeMedia, DirectLink} from '../types/anime';

export interface DubLookupResult {
  hasEnglishDub: boolean;
  dubEpisodes: number;
  hasHindiDub: boolean;
  hindiEpisodes: number;
  cachedAt: number;
}

const CACHE_TTL_MS = 24 * 3600 * 1000;
const NEGATIVE_CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_KEY_PREFIX = 'v5';
const MAX_MEM_CACHE = 400;
const memCache = new Map<string, DubLookupResult>();
const inFlight = new Map<string, Promise<DubLookupResult | null>>();

// Simple concurrency limiter so visible card grids stay responsive without bursting upstreams
let activeRequests = 0;
const MAX_CONCURRENT = 4;
const waitQueue: (() => void)[] = [];

function acquireSlot(): Promise<void> {
  if (activeRequests < MAX_CONCURRENT) {
    activeRequests += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waitQueue.push(() => {
      activeRequests += 1;
      resolve();
    });
  });
}

function releaseSlot(): void {
  activeRequests = Math.max(0, activeRequests - 1);
  const next = waitQueue.shift();
  if (next) next();
}

const STRONG_ENGLISH_STREAMING_SITES = new Set([
  'funimation',
  'hidive',
  'netflix',
  'hulu',
  'disney plus',
  'disney+',
  'adult swim',
  'cartoon network',
  'tubi tv',
  'max',
  'gkids',
  'viz media',
]);

const ENGLISH_CAPABLE_STREAMING_SITES = new Set([
  'crunchyroll',
  'amazon',
  'amazon prime video',
  'apple tv',
  'youtube',
]);

const HINDI_STREAMING_SITES = new Set([
  'muse india',
  'ani-one india',
  'jiocinema',
  'sony yay!',
  'sony yay',
]);

// Client-side official Hindi Dub catalog mirror so badges appear reliably even when backend is offline/rate-limited
const HINDI_DUB_TITLE_FRAGMENTS = [
  'solo leveling',
  'ore dake level up na ken',
  'kaguya sama',
  'kaguya-sama',
  'your name',
  'kimi no na wa',
  'one piece',
  'suzume',
  'weathering with you',
  'tenki no ko',
  'a silent voice',
  'koe no katachi',
  'jujutsu kaisen',
  'demon slayer',
  'kimetsu no yaiba',
  'attack on titan',
  'shingeki no kyojin',
  'naruto',
  'boruto',
  'dragon ball',
  'spy x family',
  'chainsaw man',
  'my hero academia',
  'boku no hero academia',
  'death note',
  'blue lock',
  'kaiju no 8',
  'kaiju 8',
  'vinland saga',
  'frieren',
  'sousou no frieren',
  'mashle',
  'dan da dan',
  'dandadan',
  'tower of god',
  'kami no tou',
  'wind breaker',
  'shangri la frontier',
  'ranking of kings',
  'ousama ranking',
  'haikyu',
  'dr stone',
  'black clover',
  'bleach',
  'hunter x hunter',
  'fullmetal alchemist',
  'tokyo revengers',
  're zero',
  'rezero',
  'that time i got reincarnated as a slime',
  'tensei shitara slime',
  'apothecary diaries',
  'kusuriya no hitorigoto',
  'horimiya',
  'mushoku tensei',
  'fire force',
  'enen no shouboutai',
  'darling in the franxx',
  'rent a girlfriend',
  'kanojo okarishimasu',
  'my dress up darling',
  'sono bisque doll',
  'classroom of the elite',
  'youkoso jitsuryoku',
  'rising of the shield hero',
  'tate no yuusha',
  'overlord',
  'sword art online',
  'mob psycho 100',
  'one punch man',
  'code geass',
  'steins gate',
  'cowboy bebop',
  'cyberpunk edgerunners',
  'sakamoto days',
  'hell s paradise',
  'hells paradise',
  'jigokuraku',
  'oshi no ko',
  'lookism',
  'viral hit',
  'god of high school',
  'noblesse',
  'buddy daddies',
  'zom 100',
  'bungo stray dogs',
  'eighty six',
  'violet evergarden',
  'your lie in april',
  'shigatsu wa kimi no uso',
  'i want to eat your pancreas',
  'kimi no suizou wo tabetai',
  'spirited away',
  'sen to chihiro',
  'howl s moving castle',
  'howls moving castle',
  'princess mononoke',
  'mononoke hime',
  'my neighbor totoro',
  'tonari no totoro',
  'pokemon',
  'beyblade',
  'digimon',
  'yu gi oh',
  'fairy tail',
  'tomodachi game',
  'summer time rendering',
  'link click',
  'tomo chan is a girl',
  'alya sometimes hides her feelings',
  'tokidoki bosotto',
  'delicious in dungeon',
  'dungeon meshi',
  'ninja kamui',
  'konosuba',
  'kono subarashii',
  'date a live',
  'black butler',
  'kuroshitsuji',
  'trigun',
  'parasyte',
  'kiseijuu',
  'erased',
  'boku dake ga inai machi',
  'assassination classroom',
  'ansatsu kyoushitsu',
  'noragami',
  'akame ga kill',
  'toradora',
  'kakegurui',
  'devilman crybaby',
  'pluto',
  'record of ragnarok',
  'baki',
  'kengan ashura',
  'blue box',
  'ao no hako',
  'beastars',
  'seven deadly sins',
  'nanatsu no taizai',
  'jojo s bizarre adventure',
  'jojos bizarre adventure',
  'steel ball run',
  'neon genesis evangelion',
  'blue period',
  'komi can t communicate',
  'komi cant communicate',
  'heavenly delusion',
  'tsukimichi',
  'wistoria',
  'elusive samurai',
  'crayon shin chan',
  'shin chan',
  'doraemon',
  'gachiakuta',
];

function normalizeDubTitle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function inferLocalDubMetadata(anime: AnimeMedia, airedEps: number): DubLookupResult {
  if (isMangaMedia(anime) || isCinemaMedia(anime) || anime.status === 'NOT_YET_RELEASED') {
    return {
      hasEnglishDub: false,
      dubEpisodes: 0,
      hasHindiDub: false,
      hindiEpisodes: 0,
      cachedAt: Date.now(),
    };
  }

  let hasEnglishDub = false;
  let hasHindiDub = false;

  const titles = [
    anime.title.english,
    anime.title.romaji,
    anime.title.native,
    ...(anime.synonyms ?? []),
  ].filter((t): t is string => Boolean(t && t.trim()));

  for (const raw of titles) {
    const norm = normalizeDubTitle(raw);
    if (!norm) continue;
    for (const frag of HINDI_DUB_TITLE_FRAGMENTS) {
      if (norm === frag || norm.includes(frag)) {
        hasHindiDub = true;
        break;
      }
    }
    if (hasHindiDub) break;
  }

  const extAnime = anime as AnimeMedia & {
    isAdult?: boolean | null;
    externalLinks?: {site?: string | null; url?: string | null; language?: string | null}[] | null;
  };
  const popularity = Number(anime.popularity || 0);
  const format = String(anime.format || '').toUpperCase();
  const isAdult = Boolean(extAnime.isAdult);
  const links = Array.isArray(extAnime.externalLinks) ? extAnime.externalLinks : [];

  for (const link of links) {
    const site = String(link?.site || '').trim().toLowerCase();
    const lang = String(link?.language || '').trim().toLowerCase();
    const url = String(link?.url || '').trim().toLowerCase();

    if (lang === 'hindi' || HINDI_STREAMING_SITES.has(site) || /hindi|\bhi-dub\b/.test(url)) {
      hasHindiDub = true;
    }
    if (!isAdult) {
      if (
        lang === 'english' ||
        STRONG_ENGLISH_STREAMING_SITES.has(site) ||
        (ENGLISH_CAPABLE_STREAMING_SITES.has(site) && (popularity >= 15000 || format === 'MOVIE'))
      ) {
        hasEnglishDub = true;
      }
    }
  }

  if (hasHindiDub && !hasEnglishDub) {
    hasEnglishDub = true;
  }

  let dubEpisodes = 0;
  if (hasEnglishDub) {
    if (airedEps > 0) {
      dubEpisodes =
        anime.status === 'RELEASING' && airedEps > 100 ? Math.max(1, airedEps - 2) : airedEps;
    } else {
      dubEpisodes = 1;
    }
  }

  let hindiEpisodes = 0;
  if (hasHindiDub && airedEps > 0 && airedEps <= 100) {
    hindiEpisodes = dubEpisodes > 0 ? dubEpisodes : airedEps;
  }

  return {
    hasEnglishDub,
    dubEpisodes,
    hasHindiDub,
    hindiEpisodes,
    cachedAt: Date.now(),
  };
}

export function getReleasedSubEpisodeCount(anime: AnimeMedia): number {
  if (isMangaMedia(anime) || isCinemaMedia(anime)) return 0;
  if (anime.status === 'NOT_YET_RELEASED') return 0;
  if (anime.nextAiringEpisode?.episode && anime.nextAiringEpisode.episode > 1) {
    return anime.nextAiringEpisode.episode - 1;
  }
  if (anime.episodes && anime.episodes > 0) {
    return anime.episodes;
  }
  return 0;
}

function setDubMemCache(key: string, val: DubLookupResult): void {
  if (memCache.has(key)) memCache.delete(key);
  memCache.set(key, val);
  if (memCache.size > MAX_MEM_CACHE) {
    const oldest = memCache.keys().next().value;
    if (oldest !== undefined) memCache.delete(oldest);
  }
}

function readDubMemCache(key: string): DubLookupResult | null {
  const mem = memCache.get(key);
  if (!mem) return null;
  const ttl = mem.hasEnglishDub || mem.hasHindiDub ? CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS;
  if (Date.now() - mem.cachedAt < ttl) {
    return mem;
  }
  return null;
}

async function readDubCache(key: string): Promise<DubLookupResult | null> {
  const mem = readDubMemCache(key);
  if (mem) return mem;
  const stored = await idbCacheGet<DubLookupResult>('dub_info', key, {
    ttlMs: CACHE_TTL_MS,
  });
  if (stored) {
    const ttl =
      stored.hasEnglishDub || stored.hasHindiDub ? CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS;
    if (Date.now() - (stored.cachedAt || 0) < ttl) {
      setDubMemCache(key, stored);
      return stored;
    }
  }
  return null;
}

function writeDubCache(key: string, val: DubLookupResult): void {
  setDubMemCache(key, val);
  if (val.hasEnglishDub || val.hasHindiDub) {
    void idbCacheSet('dub_info', key, val, {maxBytes: 4_000, maxEntries: 400});
  }
}

function mergeDubResults(base: DubLookupResult, local: DubLookupResult): DubLookupResult {
  const hasHindiDub = base.hasHindiDub || local.hasHindiDub;
  const hasEnglishDub = base.hasEnglishDub || local.hasEnglishDub || hasHindiDub;
  const dubEpisodes = hasEnglishDub
    ? Math.max(base.dubEpisodes, local.dubEpisodes)
    : 0;
  return {
    hasEnglishDub,
    dubEpisodes,
    hasHindiDub,
    hindiEpisodes: Math.max(base.hindiEpisodes, local.hindiEpisodes),
    cachedAt: base.cachedAt || Date.now(),
  };
}

export async function fetchAnimeDubInfo(anime: AnimeMedia): Promise<DubLookupResult | null> {
  if (isMangaMedia(anime) || isCinemaMedia(anime) || anime.status === 'NOT_YET_RELEASED') {
    return null;
  }
  const airedEps = getReleasedSubEpisodeCount(anime);
  const local = inferLocalDubMetadata(anime, airedEps);
  const key = `${CACHE_KEY_PREFIX}_${anime.id}_${airedEps}_${anime.status || ''}`;
  const cached = await readDubCache(key);
  if (cached) return mergeDubResults(cached, local);

  const existing = inFlight.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<DubLookupResult | null> => {
    await acquireSlot();
    try {
      const preferredTitle = getPreferredTitle(anime.title);
      const params = new URLSearchParams({
        anilistId: String(anime.id),
        ...(anime.idMal ? {malId: String(anime.idMal)} : {}),
        airedEps: String(airedEps),
        ...(anime.status ? {status: anime.status} : {}),
        ...(preferredTitle ? {title: preferredTitle} : {}),
        ...(anime.format ? {format: anime.format} : {}),
      });
      const resp = await fetch(apiUrl(`/api/anime/dub-info?${params.toString()}`), {
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) {
        return local.hasEnglishDub || local.hasHindiDub ? local : null;
      }
      const json = (await resp.json()) as {
        ok?: boolean;
        hasEnglishDub?: boolean;
        dubEpisodes?: number;
        hasHindiDub?: boolean;
        hindiEpisodes?: number;
      };
      if (!json.ok) {
        return local.hasEnglishDub || local.hasHindiDub ? local : null;
      }
      const serverRes: DubLookupResult = {
        hasEnglishDub: Boolean(json.hasEnglishDub),
        dubEpisodes: Math.max(0, Math.round(Number(json.dubEpisodes) || 0)),
        hasHindiDub: Boolean(json.hasHindiDub),
        hindiEpisodes: Math.max(0, Math.round(Number(json.hindiEpisodes) || 0)),
        cachedAt: Date.now(),
      };
      const merged = mergeDubResults(serverRes, local);
      writeDubCache(key, merged);
      return merged;
    } catch {
      return local.hasEnglishDub || local.hasHindiDub ? local : null;
    } finally {
      releaseSlot();
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, promise);
  return promise;
}

export function useAnimeAudioCounts(
  anime: AnimeMedia,
  directLinks: DirectLink[],
  enabled: boolean
): {sub: number; eng: number; hasHindi: boolean; hindi: number} {
  const isManga = isMangaMedia(anime);
  const isCinema = isCinemaMedia(anime);
  const airedSubCount = useMemo(() => getReleasedSubEpisodeCount(anime), [anime]);
  const localFallback = useMemo(
    () =>
      enabled && !isManga && !isCinema && anime.status !== 'NOT_YET_RELEASED'
        ? inferLocalDubMetadata(anime, airedSubCount)
        : null,
    [enabled, isManga, isCinema, anime, airedSubCount]
  );

  const [dubResult, setDubResult] = useState<DubLookupResult | null>(() => {
    if (!enabled || isManga || isCinema || anime.status === 'NOT_YET_RELEASED') return null;
    const key = `${CACHE_KEY_PREFIX}_${anime.id}_${airedSubCount}_${anime.status || ''}`;
    return readDubMemCache(key);
  });

  useEffect(() => {
    if (!enabled || isManga || isCinema || anime.status === 'NOT_YET_RELEASED') {
      setDubResult(null);
      return;
    }
    const key = `${CACHE_KEY_PREFIX}_${anime.id}_${airedSubCount}_${anime.status || ''}`;
    const hit = readDubMemCache(key);
    if (hit) {
      setDubResult(hit);
      return;
    }
    let active = true;
    const delayMs = 80 + ((anime.id % 8) * 35);
    const timer = window.setTimeout(() => {
      if (!active) return;
      void fetchAnimeDubInfo(anime).then((res) => {
        if (active && res) setDubResult(res);
      });
    }, delayMs);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [enabled, isManga, isCinema, anime, airedSubCount]);

  return useMemo(() => {
    if (!enabled || isManga || anime.status === 'NOT_YET_RELEASED') {
      return {sub: 0, eng: 0, hasHindi: false, hindi: 0};
    }

    const links = directLinks.filter((l) => l.anilistId === anime.id);
    let linkSub = 0;
    let linkEng = 0;
    let linkHindi = 0;
    for (const l of links) {
      if (l.platformType === 'website') continue;
      const tracks = deriveLinkAudioTracks(l);
      if (tracks.includes('sub')) linkSub += 1;
      if (tracks.includes('eng_dub')) linkEng += 1;
      if (tracks.includes('hindi_dub')) linkHindi += 1;
    }

    if (isCinema) {
      return {sub: linkSub, eng: linkEng, hasHindi: linkHindi > 0, hindi: 0};
    }

    const effectiveHasHindi =
      Boolean(dubResult?.hasHindiDub) || Boolean(localFallback?.hasHindiDub) || linkHindi > 0;
    const effectiveHasEng =
      Boolean(dubResult?.hasEnglishDub) ||
      Boolean(localFallback?.hasEnglishDub) ||
      linkEng > 0 ||
      effectiveHasHindi;

    const sub = airedSubCount > 0 ? airedSubCount : linkSub;
    const engFromRemote =
      dubResult?.hasEnglishDub && dubResult.dubEpisodes > 0 ? dubResult.dubEpisodes : 0;
    const engFromLocal =
      localFallback?.hasEnglishDub && localFallback.dubEpisodes > 0
        ? localFallback.dubEpisodes
        : 0;
    const engFromLinks = linkEng > 0 ? (airedSubCount > 0 ? airedSubCount : linkEng) : 0;
    const fallbackCountIfReleasing =
      effectiveHasEng && airedSubCount > 0
        ? anime.status === 'RELEASING' && airedSubCount > 100
          ? Math.max(1, airedSubCount - 2)
          : airedSubCount
        : 0;

    const eng = Math.max(engFromRemote, engFromLocal, engFromLinks, fallbackCountIfReleasing);
    const hindiFromRemote =
      dubResult?.hasHindiDub && dubResult.hindiEpisodes > 0 ? dubResult.hindiEpisodes : 0;
    const hindiFromLocal =
      localFallback?.hasHindiDub && localFallback.hindiEpisodes > 0
        ? localFallback.hindiEpisodes
        : 0;
    const hindi = !effectiveHasHindi
      ? 0
      : hindiFromRemote > 0
      ? airedSubCount > 100 && dubResult?.hindiEpisodes === 0
        ? 0
        : hindiFromRemote
      : airedSubCount > 0 && airedSubCount <= 100
      ? Math.max(hindiFromLocal, eng > 0 ? eng : airedSubCount)
      : 0;

    return {sub, eng, hasHindi: effectiveHasHindi, hindi};
  }, [
    enabled,
    isManga,
    isCinema,
    directLinks,
    anime.id,
    anime.status,
    airedSubCount,
    dubResult,
    localFallback,
  ]);
}
