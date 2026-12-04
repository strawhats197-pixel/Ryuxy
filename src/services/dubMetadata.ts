import {useEffect, useMemo, useState} from 'react';
import {apiUrl} from './appMeta';
import {getPreferredTitle, isMangaMedia} from './anilist';
import {idbCacheGet, idbCacheSet} from './idbCache';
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
const MAX_MEM_CACHE = 400;
const memCache = new Map<string, DubLookupResult>();
const inFlight = new Map<string, Promise<DubLookupResult | null>>();

// Simple concurrency limiter so visible card grids stay responsive without bursting upstreams
let activeRequests = 0;
const MAX_CONCURRENT = 6;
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
  if (mem && Date.now() - mem.cachedAt < CACHE_TTL_MS) {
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
  if (stored && Date.now() - (stored.cachedAt || 0) < CACHE_TTL_MS) {
    setDubMemCache(key, stored);
    return stored;
  }
  return null;
}

function writeDubCache(key: string, val: DubLookupResult): void {
  setDubMemCache(key, val);
  void idbCacheSet('dub_info', key, val, {maxBytes: 4_000, maxEntries: 400});
}

export async function fetchAnimeDubInfo(anime: AnimeMedia): Promise<DubLookupResult | null> {
  if (isMangaMedia(anime) || isCinemaMedia(anime) || anime.status === 'NOT_YET_RELEASED') {
    return null;
  }
  const airedEps = getReleasedSubEpisodeCount(anime);
  const key = `v3_${anime.id}_${airedEps}_${anime.status || ''}`;
  const cached = await readDubCache(key);
  if (cached) return cached;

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
      if (!resp.ok) return null;
      const json = (await resp.json()) as {
        ok?: boolean;
        hasEnglishDub?: boolean;
        dubEpisodes?: number;
        hasHindiDub?: boolean;
        hindiEpisodes?: number;
      };
      if (!json.ok) return null;
      const res: DubLookupResult = {
        hasEnglishDub: Boolean(json.hasEnglishDub),
        dubEpisodes: Math.max(0, Math.round(Number(json.dubEpisodes) || 0)),
        hasHindiDub: Boolean(json.hasHindiDub),
        hindiEpisodes: Math.max(0, Math.round(Number(json.hindiEpisodes) || 0)),
        cachedAt: Date.now(),
      };
      writeDubCache(key, res);
      return res;
    } catch {
      return null;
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
  const [dubResult, setDubResult] = useState<DubLookupResult | null>(() => {
    if (!enabled || isManga || isCinema || anime.status === 'NOT_YET_RELEASED') return null;
    const key = `v3_${anime.id}_${airedSubCount}_${anime.status || ''}`;
    return readDubMemCache(key);
  });

  useEffect(() => {
    if (!enabled || isManga || isCinema || anime.status === 'NOT_YET_RELEASED') {
      setDubResult(null);
      return;
    }
    const key = `v3_${anime.id}_${airedSubCount}_${anime.status || ''}`;
    const hit = readDubMemCache(key);
    if (hit) {
      setDubResult(hit);
      return;
    }
    let active = true;
    void fetchAnimeDubInfo(anime).then((res) => {
      if (active && res) setDubResult(res);
    });
    return () => {
      active = false;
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
      if (l.languageCategory === 'sub') linkSub += 1;
      else if (l.languageCategory === 'eng_dub') linkEng += 1;
      else if (l.languageCategory === 'hindi_dub') linkHindi += 1;
      else if (l.languageCategory === 'multi') {
        linkSub += 1;
        linkEng += 1;
      }
    }

    if (isCinema) {
      return {sub: linkSub, eng: linkEng, hasHindi: linkHindi > 0, hindi: 0};
    }

    const sub = airedSubCount > 0 ? airedSubCount : linkSub;
    const eng = Math.max(
      dubResult?.hasEnglishDub && dubResult.dubEpisodes > 0 ? dubResult.dubEpisodes : 0,
      linkEng > 0 ? (airedSubCount > 0 ? airedSubCount : linkEng) : 0
    );
    const hasHindi = Boolean(dubResult?.hasHindiDub) || linkHindi > 0;
    const hindi =
      dubResult?.hasHindiDub && dubResult.hindiEpisodes > 0 ? dubResult.hindiEpisodes : 0;

    return {sub, eng, hasHindi, hindi};
  }, [enabled, isManga, isCinema, directLinks, anime.id, airedSubCount, dubResult]);
}
