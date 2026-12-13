import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {AnimeThemeTrack, AnimeThemesResult, JikanEpisode, JikanThemes} from '../types/anime';
import {idbCacheGet, idbCacheSet} from './idbCache';
import {SWR_DEFAULT_TTL_MS, readSwrSync, swrFetch, writeSwrCache} from './swrCache';

const JIKAN_BASE = 'https://api.jikan.moe/v4';
const ANIMETHEMES_BASE = 'https://api.animethemes.moe';
const JIKAN_TTL_MS = SWR_DEFAULT_TTL_MS; // 12 minutes
const ANIMETHEMES_TTL_MS = SWR_DEFAULT_TTL_MS; // 12 minutes
const SESSION_JIKAN_PREFIX = 'ryuxy_jikan_eps_v1_';
const JIKAN_MIN_INTERVAL_MS = 500; // Max 2 requests/sec
const JIKAN_TIMEOUT_MS = 6000; // 6-second timeout

export interface JikanEpisodesResult {
  episodes: JikanEpisode[];
  hasNextPage: boolean;
  lastVisiblePage: number;
}

const jikanEpisodeMemCache = new Map<string, {ts: number; data: JikanEpisodesResult}>();
const jikanEpisodeInFlight = new Map<string, Promise<JikanEpisodesResult>>();

function readSessionJikanEpisodes(cacheKey: string): JikanEpisodesResult | null {
  const mem = jikanEpisodeMemCache.get(cacheKey);
  if (mem && Date.now() - mem.ts < JIKAN_TTL_MS) {
    return mem.data;
  }
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${SESSION_JIKAN_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {ts?: number; data?: JikanEpisodesResult};
    if (
      parsed?.data &&
      Array.isArray(parsed.data.episodes) &&
      typeof parsed.ts === 'number' &&
      Date.now() - parsed.ts < JIKAN_TTL_MS
    ) {
      jikanEpisodeMemCache.set(cacheKey, {ts: parsed.ts, data: parsed.data});
      return parsed.data;
    }
  } catch {
    // ignore storage parse error
  }
  return null;
}

function writeSessionJikanEpisodes(cacheKey: string, data: JikanEpisodesResult): void {
  const ts = Date.now();
  jikanEpisodeMemCache.set(cacheKey, {ts, data});
  if (jikanEpisodeMemCache.size > 120) {
    const oldest = jikanEpisodeMemCache.keys().next().value;
    if (oldest !== undefined) jikanEpisodeMemCache.delete(oldest);
  }
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(`${SESSION_JIKAN_PREFIX}${cacheKey}`, JSON.stringify({ts, data}));
  } catch {
    // ignore quota errors
  }
}

export function getCachedAnimeEpisodesSync(
  malId?: number | null,
  page = 1
): JikanEpisodesResult | null {
  if (!malId || !Number.isFinite(malId) || malId <= 0) return null;
  return readSessionJikanEpisodes(`eps_${Math.round(malId)}_p${Math.max(1, Math.round(page))}`);
}

// Strict serial queue limited to max 2 requests/sec (500ms spacing) across all Jikan calls
let queueTail: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

export function enqueueJikan<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  const run = queueTail.then(async () => {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const elapsed = Date.now() - lastRequestAt;
    if (elapsed < JIKAN_MIN_INTERVAL_MS) {
      await new Promise((r) => setTimeout(r, JIKAN_MIN_INTERVAL_MS - elapsed));
    }
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    lastRequestAt = Date.now();
    return task();
  });
  queueTail = run.catch(() => undefined);
  return run;
}

function buildTimedSignal(externalSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const timeoutSig = AbortSignal.timeout(JIKAN_TIMEOUT_MS);
  if (!externalSignal) return {signal: timeoutSig, cleanup: () => {}};
  if (typeof AbortSignal.any === 'function') {
    return {signal: AbortSignal.any([externalSignal, timeoutSig]), cleanup: () => {}};
  }
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const onExternalAbort = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    ctrl.abort(externalSignal.reason);
  };
  if (externalSignal.aborted) {
    onExternalAbort();
  } else {
    externalSignal.addEventListener('abort', onExternalAbort, {once: true});
    timer = setTimeout(() => {
      timer = null;
      externalSignal.removeEventListener('abort', onExternalAbort);
      ctrl.abort(new DOMException('The operation timed out.', 'TimeoutError'));
    }, JIKAN_TIMEOUT_MS);
  }
  return {
    signal: ctrl.signal,
    cleanup: () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      externalSignal.removeEventListener('abort', onExternalAbort);
    },
  };
}

/**
 * Unified Jikan JSON fetcher:
 * - Enqueued via single global 2 req/s serial queue (500ms min spacing)
 * - 6-second timeout + AbortSignal cancellation
 * - Fails fast on 429/5xx with ZERO retry loops
 * - Optional 12-min SWR cache when cacheKey is supplied
 */
export async function jikanFetchJson<T>(
  pathOrUrl: string,
  opts?: {signal?: AbortSignal; cacheKey?: string}
): Promise<T | null> {
  const url = pathOrUrl.startsWith('http') ? pathOrUrl : `${JIKAN_BASE}${pathOrUrl}`;
  const swrKey = opts?.cacheKey ? `jikan:${opts.cacheKey}` : null;

  const exec = async (sig?: AbortSignal, throwOnFailure = false): Promise<T | null> =>
    enqueueJikan(async () => {
      const timed = buildTimedSignal(sig);
      try {
        if (sig?.aborted) {
          throw new DOMException('Request aborted', 'AbortError');
        }
        const res = await fetch(url, {
          headers: {Accept: 'application/json'},
          signal: timed.signal,
        });
        if (!res.ok) {
          if (throwOnFailure) {
            throw new Error(`Jikan returned ${res.status}`);
          }
          // No slow retry loops on 429 or 5xx
          return null;
        }
        return (await res.json()) as T;
      } catch (err) {
        if (throwOnFailure) throw err;
        return null;
      } finally {
        timed.cleanup();
      }
    }, sig);

  if (swrKey) {
    try {
      return await swrFetch<T | null>(swrKey, (sig) => exec(sig, true), {
        signal: opts?.signal,
        ttlMs: JIKAN_TTL_MS,
      });
    } catch {
      return null;
    }
  }

  return exec(opts?.signal, false);
}

function isGenericEpisodeTitle(title: string | null | undefined, epNum: number): boolean {
  const clean = (title || '').trim();
  if (!clean) return true;
  if (/^(episode|ep\.?)\s*0*\d+$/i.test(clean)) return true;
  return clean.toLowerCase() === `episode ${epNum}`;
}

export async function fetchKitsuEpisodeTitleMap(
  malId?: number | null,
  titleHint?: string
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  if (!malId && !titleHint?.trim()) return result;

  const cacheKey = `kitsu_eps_${malId || titleHint?.trim().toLowerCase()}`;
  const cached = await idbCacheGet<Array<[number, string]>>('jikan', cacheKey, {
    ttlMs: JIKAN_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (Array.isArray(cached) && cached.length > 0) {
    return new Map(cached);
  }

  try {
    let kitsuId = '';
    if (malId && malId > 0) {
      const mResp = await fetch(
        `https://kitsu.io/api/edge/mappings?filter[externalSite]=myanimelist/anime&filter[externalId]=${malId}&include=item`,
        {headers: {Accept: 'application/vnd.api+json'}, signal: AbortSignal.timeout(5000)}
      );
      if (mResp.ok) {
        const mJson = (await mResp.json()) as {
          included?: Array<{id?: string; type?: string}>;
        };
        const item = mJson.included?.find((i) => i.type === 'anime');
        if (item?.id) kitsuId = item.id;
      }
    }
    if (!kitsuId && titleHint?.trim()) {
      const sResp = await fetch(
        `https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(titleHint.trim())}&page[limit]=1`,
        {headers: {Accept: 'application/vnd.api+json'}, signal: AbortSignal.timeout(5000)}
      );
      if (sResp.ok) {
        const sJson = (await sResp.json()) as {data?: Array<{id?: string}>};
        if (sJson.data?.[0]?.id) kitsuId = sJson.data[0].id;
      }
    }
    if (!kitsuId) return result;

    let offset = 0;
    const limit = 20;
    for (let page = 0; page < 12; page += 1) {
      const eResp = await fetch(
        `https://kitsu.io/api/edge/episodes?filter[mediaId]=${encodeURIComponent(
          kitsuId
        )}&page[limit]=${limit}&page[offset]=${offset}&sort=number`,
        {headers: {Accept: 'application/vnd.api+json'}, signal: AbortSignal.timeout(5000)}
      );
      if (!eResp.ok) break;
      const eJson = (await eResp.json()) as {
        data?: Array<{
          attributes?: {
            number?: number;
            canonicalTitle?: string | null;
            titles?: {en_us?: string | null; en?: string | null; en_jp?: string | null};
          };
        }>;
      };
      const rows = eJson.data ?? [];
      for (const r of rows) {
        const num = Number(r.attributes?.number);
        const epTitle = (
          r.attributes?.titles?.en_us ||
          r.attributes?.titles?.en ||
          r.attributes?.canonicalTitle ||
          r.attributes?.titles?.en_jp ||
          ''
        ).trim();
        if (Number.isFinite(num) && num > 0 && epTitle && !isGenericEpisodeTitle(epTitle, num)) {
          result.set(num, epTitle);
        }
      }
      if (rows.length < limit) break;
      offset += limit;
    }

    if (result.size > 0) {
      void idbCacheSet('jikan', cacheKey, Array.from(result.entries()), {maxBytes: 250_000});
    }
  } catch {
    // ignore Kitsu fallback failure
  }
  return result;
}

export async function fetchAnimeEpisodes(malId: number, page = 1): Promise<JikanEpisodesResult> {
  const safeMalId = Math.round(malId);
  const safePage = Math.max(1, Math.round(page));
  const cacheKey = `eps_${safeMalId}_p${safePage}`;

  const syncCached = readSessionJikanEpisodes(cacheKey);
  if (syncCached && syncCached.episodes.length > 0) {
    return syncCached;
  }

  const cached = await idbCacheGet<JikanEpisodesResult>('jikan', cacheKey, {
    ttlMs: JIKAN_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached && cached.episodes.length > 0) {
    writeSessionJikanEpisodes(cacheKey, cached);
    return cached;
  }

  const existing = jikanEpisodeInFlight.get(cacheKey);
  if (existing) return existing;

  const task = enqueueJikan(async () => {
    const url = `${JIKAN_BASE}/anime/${safeMalId}/episodes?page=${safePage}`;
    interface JikanEpisodesApiPayload {
      data?: JikanEpisode[];
      pagination?: {has_next_page?: boolean; last_visible_page?: number};
    }
    let status = 0;
    let json: JikanEpisodesApiPayload | null = null;

    if (Capacitor.isNativePlatform()) {
      try {
        const nativeRes = await CapacitorHttp.get({
          url,
          headers: {Accept: 'application/json'},
          connectTimeout: JIKAN_TIMEOUT_MS,
          readTimeout: JIKAN_TIMEOUT_MS,
        });
        status = nativeRes.status;
        if (status >= 200 && status < 300) {
          json =
            typeof nativeRes.data === 'string'
              ? (JSON.parse(nativeRes.data) as JikanEpisodesApiPayload)
              : (nativeRes.data as JikanEpisodesApiPayload);
        }
      } catch {
        status = 0;
        json = null;
      }
    }

    if (!status && !json) {
      const res = await fetch(url, {
        headers: {Accept: 'application/json'},
        signal: AbortSignal.timeout(JIKAN_TIMEOUT_MS),
      });
      status = res.status;
      if (res.ok) {
        json = (await res.json()) as JikanEpisodesApiPayload;
      }
    }

    // Fail fast on 429 / 5xx — no slow retry loops
    if (status < 200 || status >= 300 || !json) {
      throw new Error(`Jikan API returned ${status || 'network'}`);
    }

    const normalized = (json.data ?? []).map((ep) => {
      const cleanTitle = (ep.title || '').trim();
      const cleanRomaji = (ep.title_romanji || '').trim();
      const resolved =
        cleanTitle && !isGenericEpisodeTitle(cleanTitle, ep.mal_id)
          ? cleanTitle
          : cleanRomaji && !isGenericEpisodeTitle(cleanRomaji, ep.mal_id)
          ? cleanRomaji
          : cleanTitle || cleanRomaji || `Episode ${ep.mal_id}`;
      return {
        ...ep,
        title: resolved,
        filler: Boolean(ep.filler),
        recap: Boolean(ep.recap),
      };
    });
    const result: JikanEpisodesResult = {
      episodes: normalized,
      hasNextPage: Boolean(json.pagination?.has_next_page),
      lastVisiblePage: json.pagination?.last_visible_page ?? 1,
    };
    if (normalized.length > 0) {
      writeSessionJikanEpisodes(cacheKey, result);
      void idbCacheSet('jikan', cacheKey, result, {maxBytes: 400_000});
    }
    return result;
  }).finally(() => {
    jikanEpisodeInFlight.delete(cacheKey);
  });

  jikanEpisodeInFlight.set(cacheKey, task);
  return task;
}

export async function resolveMalIdByTitle(title: string): Promise<number | null> {
  const clean = title.trim();
  if (!clean) return null;
  const cacheKey = `mal_lookup_${clean.toLowerCase()}`;
  const swrHit = readSwrSync<{malId: number | null}>(`jikan:${cacheKey}`, {
    ttlMs: JIKAN_TTL_MS,
    allowStale: false,
  });
  if (swrHit) {
    return typeof swrHit.data.malId === 'number' && swrHit.data.malId > 0
      ? swrHit.data.malId
      : null;
  }

  const cached = await idbCacheGet<{malId: number | null}>('jikan', cacheKey, {
    ttlMs: ANIMETHEMES_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached !== null) {
    writeSwrCache(`jikan:${cacheKey}`, cached);
    return typeof cached.malId === 'number' && cached.malId > 0 ? cached.malId : null;
  }

  try {
    const json = await jikanFetchJson<{data?: Array<{mal_id?: number}>}>(
      `/anime?q=${encodeURIComponent(clean)}&limit=1`
    );
    const found = json?.data?.[0]?.mal_id;
    const malId = typeof found === 'number' && Number.isFinite(found) && found > 0 ? found : null;
    writeSwrCache(`jikan:${cacheKey}`, {malId});
    void idbCacheSet('jikan', cacheKey, {malId}, {maxBytes: 1024});
    return malId;
  } catch {
    return null;
  }
}

export async function fetchAnimeThemes(malId: number): Promise<JikanThemes> {
  const cacheKey = `themes_${malId}`;
  const swrHit = readSwrSync<JikanThemes>(`jikan:${cacheKey}`, {
    ttlMs: JIKAN_TTL_MS,
    allowStale: false,
  });
  if (swrHit) return swrHit.data;

  const cached = await idbCacheGet<JikanThemes>('jikan', cacheKey, {
    ttlMs: JIKAN_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached) {
    writeSwrCache(`jikan:${cacheKey}`, cached);
    return cached;
  }

  const json = await jikanFetchJson<{data?: {openings?: string[]; endings?: string[]}}>(
    `/anime/${malId}/themes`
  );
  if (!json) {
    throw new Error('Jikan themes unavailable');
  }
  const result: JikanThemes = {
    openings: (json.data?.openings ?? []).filter(Boolean),
    endings: (json.data?.endings ?? []).filter(Boolean),
  };
  writeSwrCache(`jikan:${cacheKey}`, result);
  void idbCacheSet('jikan', cacheKey, result, {maxBytes: 100_000});
  return result;
}

interface RawAnimeThemeNode {
  id?: number;
  type?: string;
  sequence?: number | null;
  slug?: string;
  song?: {
    title?: string | null;
    artists?: Array<{name?: string | null}>;
  } | null;
  animethemeentries?: Array<{
    spoiler?: boolean;
    videos?: Array<{
      link?: string | null;
      audio?: {
        link?: string | null;
      } | null;
    }>;
  }>;
}

function parseAnimeThemesNodes(rawThemes: RawAnimeThemeNode[]): AnimeThemesResult {
  const openings: AnimeThemeTrack[] = [];
  const endings: AnimeThemeTrack[] = [];
  let opCounter = 0;
  let edCounter = 0;

  for (const node of rawThemes) {
    const upperType = (node.type || '').toUpperCase();
    if (upperType !== 'OP' && upperType !== 'ED') continue;
    const kind: 'OP' | 'ED' = upperType;
    if (kind === 'OP') opCounter += 1;
    else edCounter += 1;

    const seq =
      typeof node.sequence === 'number' && node.sequence > 0
        ? node.sequence
        : kind === 'OP'
        ? opCounter
        : edCounter;
    const badge = `${kind} ${seq}`;
    const title = node.song?.title?.trim() || `${node.slug || badge} Theme`;
    const artist =
      (node.song?.artists ?? [])
        .map((a) => a?.name?.trim())
        .filter((name): name is string => Boolean(name))
        .join(', ') || 'Unknown Artist';

    const entries = node.animethemeentries ?? [];
    const sortedEntries = [...entries].sort(
      (a, b) => Number(Boolean(a?.spoiler)) - Number(Boolean(b?.spoiler))
    );
    let audioUrl = '';
    for (const entry of sortedEntries) {
      const vid = (entry?.videos ?? []).find((v) => v?.audio?.link);
      if (vid?.audio?.link) {
        audioUrl = vid.audio.link.trim().replace(/^http:\/\//i, 'https://');
        break;
      }
    }

    const track: AnimeThemeTrack = {
      id: `at-${node.id ?? `${kind}-${seq}-${opCounter + edCounter}`}`,
      type: kind,
      badge,
      sequence: seq,
      title,
      artist,
      ...(audioUrl ? {audioUrl} : {}),
    };

    if (kind === 'OP') openings.push(track);
    else endings.push(track);
  }

  openings.sort((a, b) => a.sequence - b.sequence);
  endings.sort((a, b) => a.sequence - b.sequence);
  return {openings, endings};
}

async function fetchAnimeThemesEndpoint(url: string): Promise<AnimeThemesResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {signal: controller.signal});
    if (!res.ok) return {openings: [], endings: []};
    const json = (await res.json()) as {
      anime?: Array<{animethemes?: RawAnimeThemeNode[]}>;
    };
    return parseAnimeThemesNodes(json.anime?.[0]?.animethemes ?? []);
  } catch {
    return {openings: [], endings: []};
  } finally {
    clearTimeout(timer);
  }
}

function parseJikanThemeLine(raw: string, type: 'OP' | 'ED', idx: number): AnimeThemeTrack {
  let seq = idx + 1;
  let working = raw.trim();
  const seqMatch = working.match(/^#?(\d+)\s*:\s*/);
  if (seqMatch) {
    const parsedSeq = Number(seqMatch[1]);
    if (Number.isFinite(parsedSeq) && parsedSeq > 0) seq = parsedSeq;
    working = working.slice(seqMatch[0].length).trim();
  }
  working = working
    .replace(/\s*\((?:eps?|episodes?)\s*[^)]*\)\s*$/i, '')
    .replace(/\s*\[(?:eps?|episodes?)\s*[^\]]*\]\s*$/i, '')
    .trim();

  let title = working;
  let artist = '';
  const quotedBy = working.match(/^["“'](.+?)["”']\s+by\s+(.+)$/i);
  if (quotedBy) {
    title = quotedBy[1].trim();
    artist = quotedBy[2].trim();
  } else {
    const plainBy = working.match(/^(.+?)\s+by\s+(.+)$/i);
    if (plainBy) {
      title = plainBy[1].replace(/^["“']|["”']$/g, '').trim();
      artist = plainBy[2].trim();
    } else {
      title = working.replace(/^["“']|["”']$/g, '').trim();
    }
  }
  artist = artist.replace(/\s*\((?:eps?|episodes?)[^)]*\)\s*$/i, '').trim();

  return {
    id: `jikan-${type}-${seq}-${idx}`,
    type,
    badge: `${type} ${seq}`,
    sequence: seq,
    title: title || `${type} ${seq} Theme`,
    artist: artist || 'Unknown Artist',
  };
}

function stripSplitCourSuffix(rawTitle: string): string {
  return rawTitle
    .replace(/\b(?:1st|2nd|3rd|4th|first|second|third|fourth|final)\s+stage\b/gi, '')
    .replace(/\b(?:season|part|cour|stage)\s+\d+\b/gi, '')
    .replace(/\s*\(\s*(?:part|cour|season|stage)\s*\d*\s*\)/gi, '')
    .replace(/\s*[:\-–—]\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export async function fetchUnifiedAnimeThemes(
  anilistId: number,
  malId?: number | null,
  animeTitle?: string,
  altTitles?: string[]
): Promise<AnimeThemesResult> {
  const safeAniListId = Math.round(anilistId || 0);
  const candidateTitles = Array.from(
    new Set([animeTitle, ...(altTitles ?? [])].map((t) => (t || '').trim()).filter(Boolean))
  );
  let safeMalId = malId && Number.isFinite(malId) && malId > 0 ? Math.round(malId) : 0;
  if (!safeMalId) {
    for (const ct of candidateTitles.slice(0, 2)) {
      const found = await resolveMalIdByTitle(ct);
      if (found) {
        safeMalId = found;
        break;
      }
    }
  }

  const cacheKey = `animethemes_al_${safeAniListId}_mal_${safeMalId}`;
  const cached = await idbCacheGet<AnimeThemesResult>('jikan', cacheKey, {
    ttlMs: ANIMETHEMES_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached && (cached.openings.length > 0 || cached.endings.length > 0)) {
    return cached;
  }

  const atInclude = 'include=animethemes.animethemeentries.videos.audio,animethemes.song.artists';

  const loadForPair = async (
    queryAniId: number,
    queryMalId: number,
    searchTitle?: string
  ): Promise<AnimeThemesResult> => {
    const [atAniList, atMal, atTitle, jikanRaw] = await Promise.all([
      queryAniId > 0
        ? fetchAnimeThemesEndpoint(
            `${ANIMETHEMES_BASE}/anime?filter[has]=resources&filter[site]=AniList&filter[external_id]=${queryAniId}&${atInclude}`
          )
        : Promise.resolve({openings: [], endings: []}),
      queryMalId > 0
        ? fetchAnimeThemesEndpoint(
            `${ANIMETHEMES_BASE}/anime?filter[has]=resources&filter[site]=MyAnimeList&filter[external_id]=${queryMalId}&${atInclude}`
          )
        : Promise.resolve({openings: [], endings: []}),
      searchTitle
        ? fetchAnimeThemesEndpoint(
            `${ANIMETHEMES_BASE}/anime?q=${encodeURIComponent(searchTitle)}&${atInclude}`
          )
        : Promise.resolve({openings: [], endings: []}),
      queryMalId > 0
        ? fetchAnimeThemes(queryMalId).catch(() => null)
        : Promise.resolve(null),
    ]);

    const atCandidates = [atMal, atAniList, atTitle];
    const atMerged = atCandidates.reduce((best, cur) =>
      cur.openings.length + cur.endings.length > best.openings.length + best.endings.length
        ? cur
        : best
    );

    const jikanOps = (jikanRaw?.openings ?? []).map((raw, idx) =>
      parseJikanThemeLine(raw, 'OP', idx)
    );
    const jikanEds = (jikanRaw?.endings ?? []).map((raw, idx) =>
      parseJikanThemeLine(raw, 'ED', idx)
    );

    const mergeLists = (primary: AnimeThemeTrack[], secondary: AnimeThemeTrack[]) => {
      if (primary.length === 0) return secondary;
      if (secondary.length === 0) return primary;
      return primary.map((item) => {
        if (item.audioUrl) return item;
        const matched = secondary.find(
          (s) =>
            s.audioUrl &&
            (s.sequence === item.sequence ||
              s.title.toLowerCase() === item.title.toLowerCase())
        );
        return matched?.audioUrl ? {...item, audioUrl: matched.audioUrl} : item;
      });
    };

    return {
      openings:
        atMerged.openings.length >= jikanOps.length
          ? mergeLists(atMerged.openings, jikanOps)
          : mergeLists(jikanOps, atMerged.openings),
      endings:
        atMerged.endings.length >= jikanEds.length
          ? mergeLists(atMerged.endings, jikanEds)
          : mergeLists(jikanEds, atMerged.endings),
    };
  };

  let result = await loadForPair(safeAniListId, safeMalId, candidateTitles[0]);

  // Try alternate romaji/english titles before stripping split-cour suffix
  if (result.openings.length === 0 && result.endings.length === 0) {
    for (const alt of candidateTitles.slice(1, 3)) {
      const altMalId = safeMalId || (await resolveMalIdByTitle(alt)) || 0;
      const altRes = await loadForPair(0, altMalId, alt);
      if (altRes.openings.length > 0 || altRes.endings.length > 0) {
        result = altRes;
        break;
      }
    }
  }

  // Split-cour / Stage / Part fallback: retry with stripped base franchise title when 0 themes matched
  if (result.openings.length === 0 && result.endings.length === 0 && candidateTitles[0]) {
    const baseTitle = stripSplitCourSuffix(candidateTitles[0]);
    if (baseTitle && baseTitle.toLowerCase() !== candidateTitles[0].toLowerCase()) {
      const baseMalId = (await resolveMalIdByTitle(baseTitle)) ?? 0;
      result = await loadForPair(0, baseMalId, baseTitle);
    }
  }

  if (result.openings.length > 0 || result.endings.length > 0) {
    void idbCacheSet('jikan', cacheKey, result, {maxBytes: 150_000});
  }
  return result;
}

const MAL_SCORE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export async function fetchMalScore(malId?: number | null): Promise<number | null> {
  if (!malId || !Number.isFinite(malId) || malId <= 0) return null;
  const cacheKey = `score_${malId}`;
  const swrHit = readSwrSync<{score: number | null}>(`jikan:${cacheKey}`, {
    ttlMs: JIKAN_TTL_MS,
    allowStale: false,
  });
  if (swrHit) {
    return typeof swrHit.data.score === 'number' && swrHit.data.score > 0
      ? swrHit.data.score
      : null;
  }

  const cached = await idbCacheGet<{score: number | null}>('jikan', cacheKey, {
    ttlMs: MAL_SCORE_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (cached !== null) {
    writeSwrCache(`jikan:${cacheKey}`, cached);
    return typeof cached.score === 'number' && cached.score > 0 ? cached.score : null;
  }

  try {
    const json = await jikanFetchJson<{data?: {score?: number | null}}>(
      `/anime/${Math.round(malId)}`
    );
    if (!json) return null;
    const rawScore = json.data?.score;
    const score =
      typeof rawScore === 'number' && Number.isFinite(rawScore) && rawScore > 0
        ? Math.round(rawScore * 10) / 10
        : null;
    writeSwrCache(`jikan:${cacheKey}`, {score});
    void idbCacheSet('jikan', cacheKey, {score}, {maxBytes: 2048});
    return score;
  } catch {
    return null;
  }
}
