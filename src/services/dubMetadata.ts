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
const CACHE_KEY_PREFIX = 'v6_true';
const MAX_MEM_CACHE = 400;
const memCache = new Map<string, DubLookupResult>();
const inFlight = new Map<string, Promise<DubLookupResult | null>>();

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

const VERIFIED_HINDI_STREAMING_SITES = new Set([
  'muse india',
  'ani-one india',
  'jiocinema',
  'sony yay!',
  'sony yay',
]);

/**
 * Strictly inspect explicit external links from AniList without guessing from popularity, status, or title fragments.
 */
export function inferLocalDubMetadata(anime: AnimeMedia, _airedEps: number): DubLookupResult {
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

  const extAnime = anime as AnimeMedia & {
    externalLinks?: {site?: string | null; url?: string | null; language?: string | null}[] | null;
  };
  const links = Array.isArray(extAnime.externalLinks) ? extAnime.externalLinks : [];

  for (const link of links) {
    const site = String(link?.site || '').trim().toLowerCase();
    const lang = String(link?.language || '').trim().toLowerCase();
    const url = String(link?.url || '').trim().toLowerCase();

    if (lang === 'hindi' || VERIFIED_HINDI_STREAMING_SITES.has(site) || /\bhindi-dub\b|\bhi-dub\b/.test(url)) {
      hasHindiDub = true;
    }
    if (/\benglish-dub\b|\beng-dub\b|\/dub\b|\(dub\)/i.test(url)) {
      hasEnglishDub = true;
    }
  }

  return {
    hasEnglishDub,
    dubEpisodes: 0,
    hasHindiDub,
    hindiEpisodes: 0,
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
  const hasEnglishDub = base.hasEnglishDub || local.hasEnglishDub;
  const dubEpisodes = hasEnglishDub ? Math.max(base.dubEpisodes, local.dubEpisodes) : 0;
  const hindiEpisodes = hasHindiDub ? Math.max(base.hindiEpisodes, local.hindiEpisodes) : 0;
  return {
    hasEnglishDub,
    dubEpisodes,
    hasHindiDub,
    hindiEpisodes,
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
): {sub: number; hasEng: boolean; eng: number; hasHindi: boolean; hindi: number} {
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
      return {sub: 0, hasEng: false, eng: 0, hasHindi: false, hindi: 0};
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
      return {
        sub: linkSub,
        hasEng: linkEng > 0,
        eng: linkEng,
        hasHindi: linkHindi > 0,
        hindi: 0,
      };
    }

    const hasEng =
      Boolean(dubResult?.hasEnglishDub) || Boolean(localFallback?.hasEnglishDub) || linkEng > 0;
    const hasHindi =
      Boolean(dubResult?.hasHindiDub) || Boolean(localFallback?.hasHindiDub) || linkHindi > 0;

    // Strict verified episode counts only — never fabricate dub/Hindi episode numbers
    const sub = airedSubCount > 0 ? airedSubCount : linkSub > 0 ? linkSub : 0;
    const eng = hasEng ? Math.max(dubResult?.dubEpisodes ?? 0, localFallback?.dubEpisodes ?? 0) : 0;
    const hindi = hasHindi
      ? Math.max(dubResult?.hindiEpisodes ?? 0, localFallback?.hindiEpisodes ?? 0)
      : 0;

    return {sub, hasEng, eng, hasHindi, hindi};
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
