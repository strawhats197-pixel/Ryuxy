import {useEffect, useMemo, useState} from 'react';
import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {apiUrl, hasConfiguredCloudBackend} from './appMeta';
import {getPreferredTitle, isMangaMedia} from './anilist';
import {idbCacheGet, idbCacheSet} from './idbCache';
import {deriveLinkAudioTracks} from './sheets';
import {isStrictlyUnreleasedMedia} from './mediaUtils';
import {isCinemaMedia} from './tmdb';
import {AnimeMedia, DirectLink} from '../types/anime';

const DUB_METADATA_FALLBACK_URL = 'https://api-consumet-org-ccd2.onrender.com';

export interface DubLookupResult {
  hasEnglishDub: boolean;
  dubEpisodes: number;
  hasHindiDub: boolean;
  hindiEpisodes: number;
  cachedAt: number;
}

const CACHE_TTL_MS = 24 * 3600 * 1000;
const NEGATIVE_CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_KEY_PREFIX = 'v9_audio_flags';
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
  'crunchyroll india',
]);

const VERIFIED_ENGLISH_DUB_SITES = new Set([
  'adult swim',
  'cartoon network',
  'toonami',
  'funimation',
  'hoopla',
  'disney+',
  'disney plus',
  'max',
  'hidive',
  'netflix',
  'hulu',
  'sentai filmworks',
  'tubi tv',
]);

/**
 * Inspect explicit external links from AniList without guessing from popularity, status, or title fragments.
 */
export function inferLocalDubMetadata(anime: AnimeMedia, _airedEps: number): DubLookupResult {
  if (isMangaMedia(anime) || isCinemaMedia(anime) || isStrictlyUnreleasedMedia(anime)) {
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

    if (
      lang === 'hindi' ||
      VERIFIED_HINDI_STREAMING_SITES.has(site) ||
      /\bhindi\b|\bhi-dub\b|\bhindi-dub\b/.test(url) ||
      /\bhindi\b/.test(site)
    ) {
      hasHindiDub = true;
    }
    if (
      VERIFIED_ENGLISH_DUB_SITES.has(site) ||
      /\benglish-dub\b|\beng-dub\b|\/dub\b|\(dub\)|\[dub\]|\bdubbed\b/i.test(url)
    ) {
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

export type AudioTrackKind = 'sub' | 'eng' | 'hindi';

export interface GroupedAudioBadge {
  count: number | null;
  tracks: AudioTrackKind[];
}

export interface AudioCounts {
  sub: number;
  hasEng: boolean;
  eng: number;
  hasHindi: boolean;
  hindi: number;
}

/**
 * Resolves display counts for Sub, English Dub, and Hindi Dub.
 * For completed shows (status === 'FINISHED') confirmed dubbed in full with no separate counter,
 * falls back to total released episodes; airing shows omit unknown dub counts.
 */
export function resolveDisplayAudioCounts(params: {
  status?: string | null;
  airedSubCount: number;
  linkSub: number;
  hasEng: boolean;
  dubEpisodes: number;
  hasHindi: boolean;
  hindiEpisodes: number;
}): AudioCounts {
  const isFinished = String(params.status || '').toUpperCase() === 'FINISHED';
  const airedSub = Math.max(0, Math.round(Number(params.airedSubCount) || 0));
  const linkSub = Math.max(0, Math.round(Number(params.linkSub) || 0));
  const sub = airedSub > 0 ? airedSub : linkSub > 0 ? linkSub : 0;

  const rawEng = Math.max(0, Math.round(Number(params.dubEpisodes) || 0));
  const rawHindi = Math.max(0, Math.round(Number(params.hindiEpisodes) || 0));

  const eng = params.hasEng
    ? rawEng > 0
      ? rawEng
      : isFinished && airedSub > 0
      ? airedSub
      : 0
    : 0;
  const hindi = params.hasHindi
    ? rawHindi > 0
      ? rawHindi
      : isFinished && airedSub > 0
      ? airedSub
      : 0
    : 0;

  return {
    sub,
    hasEng: Boolean(params.hasEng),
    eng,
    hasHindi: Boolean(params.hasHindi),
    hindi,
  };
}

/**
 * Merges Sub / English Dub / Hindi Dub icons into one compact pill whenever their verified
 * episode counts match (> 0), keeping differing or unknown counts separate.
 */
export function buildGroupedAudioPills(counts: {
  sub: number;
  hasEng?: boolean;
  eng: number;
  hasHindi: boolean;
  hindi: number;
}): GroupedAudioBadge[] {
  const entries: {kind: AudioTrackKind; count: number}[] = [];
  if (counts.sub > 0) entries.push({kind: 'sub', count: counts.sub});
  if (counts.eng > 0) entries.push({kind: 'eng', count: counts.eng});
  if (counts.hasHindi && counts.hindi > 0) entries.push({kind: 'hindi', count: counts.hindi});

  const groups: GroupedAudioBadge[] = [];
  for (const entry of entries) {
    const existing = groups.find((g) => g.count === entry.count);
    if (existing) {
      existing.tracks.push(entry.kind);
    } else {
      groups.push({count: entry.count, tracks: [entry.kind]});
    }
  }
  if (counts.hasEng && counts.eng <= 0) {
    groups.push({count: null, tracks: ['eng']});
  }
  if (counts.hasHindi && counts.hindi <= 0) {
    groups.push({count: null, tracks: ['hindi']});
  }
  return groups;
}

/**
 * Normalizes audio badge groups for unified single-pill rendering.
 * When counts are hidden (e.g. movies), deduplicates tracks into a single segment with count=null.
 * Otherwise preserves grouped track+count order so all tracks render inside ONE pill container
 * with tight internal spacing and zero split pills or gaps.
 */
export function buildUnifiedAudioSegments(
  groups: GroupedAudioBadge[],
  hideCounts = false
): {
  segments: GroupedAudioBadge[];
  title: string;
} {
  if (groups.length === 0) {
    return {segments: [], title: ''};
  }
  const labelFor = (t: AudioTrackKind) =>
    t === 'sub' ? 'Sub' : t === 'eng' ? 'English Dub' : 'Hindi Dub';

  if (hideCounts) {
    const seen = new Set<AudioTrackKind>();
    const tracks: AudioTrackKind[] = [];
    for (const g of groups) {
      for (const t of g.tracks) {
        if (!seen.has(t)) {
          seen.add(t);
          tracks.push(t);
        }
      }
    }
    return {
      segments: tracks.length > 0 ? [{count: null, tracks}] : [],
      title: tracks.map(labelFor).join(' · '),
    };
  }

  const title = groups
    .map((g) => {
      const names = g.tracks.map(labelFor).join(' · ');
      return g.count !== null ? `${names} (${g.count})` : names;
    })
    .join(' · ');

  return {segments: groups, title};
}

export function getReleasedSubEpisodeCount(anime: AnimeMedia): number {
  if (isMangaMedia(anime) || isCinemaMedia(anime)) return 0;
  if (isStrictlyUnreleasedMedia(anime)) return 0;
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

async function fetchDirectJson(url: string, timeoutMs = 3800): Promise<Record<string, unknown> | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await CapacitorHttp.get({
        url,
        headers: {Accept: 'application/json'},
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });
      if (res.status < 200 || res.status >= 300) return null;
      const parsed = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    }
    const resp = await fetch(url, {
      headers: {Accept: 'application/json'},
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function normalizeDubMatch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function verifyNativeConsumetDubCount(
  anime: AnimeMedia,
  airedEps: number,
  resolverUrl: string
): Promise<number> {
  const cleanTitle = getPreferredTitle(anime.title).trim();
  const base = resolverUrl.replace(/\/+$/, '');
  if (!base) return 0;

  const capCount = (rawCount: number): number => {
    if (!Number.isFinite(rawCount) || rawCount <= 0) return 0;
    const rounded = Math.round(rawCount);
    if (airedEps > 0) {
      if (rounded > airedEps + 2) return 0;
      return Math.min(rounded, airedEps);
    }
    return rounded;
  };

  const [hiSearch, metaDub] = await Promise.all([
    cleanTitle
      ? fetchDirectJson(`${base}/anime/animekai/${encodeURIComponent(cleanTitle)}`, 3500)
      : Promise.resolve(null),
    fetchDirectJson(`${base}/meta/anilist/info/${anime.id}?provider=allanime&dub=true`, 3500),
  ]);

  let bestDub = 0;

  const hiResults = Array.isArray(hiSearch?.results) ? hiSearch.results : [];
  const normQueries = [
    anime.title.english,
    anime.title.romaji,
    cleanTitle,
  ]
    .filter((v): v is string => Boolean(v && v.trim()))
    .map(normalizeDubMatch);

  for (const item of hiResults.slice(0, 5)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const cand = normalizeDubMatch(String(rec.title || rec.name || ''));
    const matched = normQueries.some(
      (q) => cand === q || (q.length >= 4 && (cand.includes(q) || q.includes(cand)))
    );
    if (!matched) continue;
    const rawDub =
      typeof rec.dub === 'number'
        ? rec.dub
        : typeof rec.episodes === 'object' && rec.episodes
        ? Number((rec.episodes as Record<string, unknown>).dub) || 0
        : 0;
    const capped = capCount(rawDub);
    if (capped > bestDub) bestDub = capped;
  }

  if (bestDub === 0 && metaDub) {
    const epsArr = Array.isArray(metaDub.episodes) ? metaDub.episodes : [];
    const capped = capCount(epsArr.length > 0 ? epsArr.length : Number(metaDub.totalEpisodes) || 0);
    if (capped > bestDub) bestDub = capped;
  }

  return bestDub;
}

export async function fetchAnimeDubInfo(anime: AnimeMedia): Promise<DubLookupResult | null> {
  if (isMangaMedia(anime) || isCinemaMedia(anime) || isStrictlyUnreleasedMedia(anime)) {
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
      if (hasConfiguredCloudBackend()) {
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
          signal: AbortSignal.timeout(6500),
        }).catch(() => null);
        if (resp?.ok) {
          const json = (await resp.json()) as {
            ok?: boolean;
            hasEnglishDub?: boolean;
            dubEpisodes?: number;
            hasHindiDub?: boolean;
            hindiEpisodes?: number;
          };
          if (json.ok) {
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
          }
        }
      }

      // Direct dub episode count fallback for standalone native APK builds (or if backend proxy timed out)
      const directDubCount = await verifyNativeConsumetDubCount(
        anime,
        airedEps,
        DUB_METADATA_FALLBACK_URL
      );
      if (directDubCount > 0 || local.hasEnglishDub || local.hasHindiDub) {
        const directRes: DubLookupResult = {
          hasEnglishDub: directDubCount > 0 || local.hasEnglishDub,
          dubEpisodes: directDubCount,
          hasHindiDub: local.hasHindiDub,
          hindiEpisodes: local.hindiEpisodes,
          cachedAt: Date.now(),
        };
        writeDubCache(key, directRes);
        return directRes;
      }
      return null;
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
  const isUnreleased = isStrictlyUnreleasedMedia(anime);
  const localFallback = useMemo(
    () =>
      enabled && !isManga && !isCinema && !isUnreleased
        ? inferLocalDubMetadata(anime, airedSubCount)
        : null,
    [enabled, isManga, isCinema, isUnreleased, anime, airedSubCount]
  );

  const [dubResult, setDubResult] = useState<DubLookupResult | null>(() => {
    if (!enabled || isManga || isCinema || isUnreleased) return null;
    const key = `${CACHE_KEY_PREFIX}_${anime.id}_${airedSubCount}_${anime.status || ''}`;
    return readDubMemCache(key);
  });

  useEffect(() => {
    if (!enabled || isManga || isCinema || isUnreleased) {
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
  }, [enabled, isManga, isCinema, isUnreleased, anime, airedSubCount]);

  return useMemo(() => {
    if (!enabled || isManga || isUnreleased) {
      return {sub: 0, hasEng: false, eng: 0, hasHindi: false, hindi: 0};
    }

    const links = directLinks.filter((l) =>
      l.exactSeasonOnly === true
        ? (l.targetAnilistId || l.anilistId) === anime.id
        : l.anilistId === anime.id || l.targetAnilistId === anime.id
    );
    let linkSub = 0;
    let linkEng = 0;
    let linkHindi = 0;
    for (const l of links) {
      if (l.platformType === 'website') continue;
      const tracks = deriveLinkAudioTracks(l);
      if (tracks.includes('sub') || l.languageCategory === 'sub') linkSub += 1;
      if (tracks.includes('eng_dub') || l.languageCategory === 'eng_dub') linkEng += 1;
      if (tracks.includes('hindi_dub') || l.languageCategory === 'hindi_dub') linkHindi += 1;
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

    return resolveDisplayAudioCounts({
      status: anime.status,
      airedSubCount,
      linkSub,
      hasEng,
      dubEpisodes: Math.max(dubResult?.dubEpisodes ?? 0, localFallback?.dubEpisodes ?? 0),
      hasHindi,
      hindiEpisodes: Math.max(dubResult?.hindiEpisodes ?? 0, localFallback?.hindiEpisodes ?? 0),
    });
  }, [
    enabled,
    isManga,
    isCinema,
    isUnreleased,
    directLinks,
    anime.id,
    anime.status,
    airedSubCount,
    dubResult,
    localFallback,
  ]);
}
