import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {AudioTrackOption} from '../types/anime';
import {apiUrl, hasConfiguredCloudBackend} from './appMeta';

export const DEFAULT_STREAM_RESOLVER_URL = 'https://api-consumet-org-ccd2.onrender.com';
export const STREAM_RESOLVER_STORAGE_KEY = 'ryuxy_stream_resolver_base_url_v1';

const STREAM_CACHE_TTL_MS = 20 * 60 * 1000;
const streamResolveCache = new Map<string, {ts: number; stream: ResolvedDirectVideoStream}>();

export interface ResolvedDirectVideoStream {
  url: string;
  referer?: string;
  userAgent?: string;
  quality?: string;
  provider: string;
  isM3U8: boolean;
}

export interface StreamResolverConnectionResult {
  online: boolean;
  status: number;
  latencyMs: number;
  message: string;
}

export function normalizeStreamResolverUrl(raw?: string | null): string {
  const cleaned = typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
  if (!cleaned || cleaned === 'https://api-consumet-org-coe2.onrender.com') {
    return DEFAULT_STREAM_RESOLVER_URL;
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return DEFAULT_STREAM_RESOLVER_URL;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return DEFAULT_STREAM_RESOLVER_URL;
  }
}

export function isValidStreamResolverInput(raw: string): boolean {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (cleaned.length < 8 || cleaned.length > 300) return false;
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getStoredStreamResolverUrl(): string {
  try {
    const raw = localStorage.getItem(STREAM_RESOLVER_STORAGE_KEY);
    return normalizeStreamResolverUrl(raw);
  } catch {
    return DEFAULT_STREAM_RESOLVER_URL;
  }
}

export function saveStoredStreamResolverUrl(raw?: string | null): string {
  const normalized = normalizeStreamResolverUrl(raw);
  try {
    localStorage.setItem(STREAM_RESOLVER_STORAGE_KEY, normalized);
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}

interface HttpJsonResponse {
  status: number;
  data: unknown;
}

async function nativeOrFetchJson(url: string, timeoutMs = 15000): Promise<HttpJsonResponse> {
  if (Capacitor.isNativePlatform()) {
    const resp = await CapacitorHttp.get({
      url,
      headers: {
        Accept: 'application/json, text/plain, */*',
      },
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
    });
    let parsedData: unknown = resp.data;
    if (typeof parsedData === 'string') {
      try {
        parsedData = JSON.parse(parsedData);
      } catch {
        // leave text as-is for root health checks
      }
    }
    return {status: resp.status, data: parsedData};
  }

  const resp = await fetch(url, {
    method: 'GET',
    headers: {Accept: 'application/json, text/plain, */*'},
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await resp.text();
  let parsedData: unknown = text;
  try {
    parsedData = JSON.parse(text);
  } catch {
    // leave text as-is
  }
  return {status: resp.status, data: parsedData};
}

function isColdStartStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504 || status === 429 || status === 0;
}

function isTransientNetworkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
  return (
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('socket') ||
    msg.includes('connection')
  );
}

export async function wakeStreamResolver(baseUrl?: string): Promise<boolean> {
  const base = normalizeStreamResolverUrl(baseUrl ?? getStoredStreamResolverUrl());
  try {
    if (!Capacitor.isNativePlatform() && hasConfiguredCloudBackend()) {
      const resp = await fetch(
        apiUrl(`/api/stream/health?baseUrl=${encodeURIComponent(base)}`),
        {signal: AbortSignal.timeout(12000)}
      );
      if (!resp.ok) return false;
      const json = (await resp.json()) as {online?: boolean};
      return Boolean(json.online);
    }
    const res = await nativeOrFetchJson(`${base}/`, 12000);
    return res.status >= 200 && res.status < 500;
  } catch {
    return false;
  }
}

export async function testStreamResolverConnection(
  baseUrl?: string
): Promise<StreamResolverConnectionResult> {
  const base = normalizeStreamResolverUrl(baseUrl ?? getStoredStreamResolverUrl());
  const start = Date.now();
  try {
    if (!Capacitor.isNativePlatform() && hasConfiguredCloudBackend()) {
      const resp = await fetch(
        apiUrl(`/api/stream/health?baseUrl=${encodeURIComponent(base)}`),
        {signal: AbortSignal.timeout(15000)}
      );
      const json = (await resp.json()) as {
        online?: boolean;
        status?: number;
        latencyMs?: number;
        message?: string;
      };
      const latency = typeof json.latencyMs === 'number' ? json.latencyMs : Date.now() - start;
      const online = Boolean(json.online);
      return {
        online,
        status: json.status || resp.status,
        latencyMs: latency,
        message:
          json.message ||
          (online
            ? `Stream server online (${latency}ms)`
            : `Stream server unavailable (HTTP ${json.status || resp.status})`),
      };
    }

    const res = await nativeOrFetchJson(`${base}/`, 15000);
    const latencyMs = Date.now() - start;
    const online = res.status >= 200 && res.status < 500;
    return {
      online,
      status: res.status,
      latencyMs,
      message: online
        ? `Stream server online (${latencyMs}ms)`
        : isColdStartStatus(res.status)
        ? `Stream server waking up or overloaded (HTTP ${res.status})`
        : `Stream server returned HTTP ${res.status}`,
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    return {
      online: false,
      status: 0,
      latencyMs,
      message: isTransientNetworkError(err)
        ? 'Request timed out — Render instance may still be waking up.'
        : err instanceof Error
        ? err.message
        : 'Unable to reach stream resolver.',
    };
  }
}

function normalizeMatchTitle(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\((?:tv|ova|ona|dub|sub|uncensored)\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreTitleCandidate(
  candidateTitle: string,
  candidateId: string,
  queries: string[],
  preferDub: boolean
): number {
  const normCandidate = normalizeMatchTitle(candidateTitle);
  const lowerCombined = `${candidateTitle} ${candidateId}`.toLowerCase();
  const looksDub = /\bdub\b|\(dub\)|-dub\b/.test(lowerCombined);
  let best = 0;

  for (const rawQ of queries) {
    const q = normalizeMatchTitle(rawQ);
    if (!q) continue;
    let score = 0;
    if (normCandidate === q) {
      score = 100;
    } else if (normCandidate.startsWith(q) || q.startsWith(normCandidate)) {
      score = 78;
    } else {
      const qTokens = q.split(' ').filter((t) => t.length > 1);
      const cTokens = new Set(normCandidate.split(' ').filter((t) => t.length > 1));
      if (qTokens.length > 0) {
        const hits = qTokens.filter((t) => cTokens.has(t)).length;
        score = Math.round((hits / qTokens.length) * 68);
      }
    }
    if (preferDub && looksDub) score += 22;
    if (!preferDub && looksDub) score -= 24;
    if (score > best) best = score;
  }
  return best;
}

interface RawConsumetSource {
  url?: string;
  quality?: string;
  isM3U8?: boolean;
}

interface RawConsumetWatchResponse {
  sources?: RawConsumetSource[];
  headers?: {
    Referer?: string;
    referer?: string;
    'User-Agent'?: string;
    'user-agent'?: string;
  };
}

interface RawConsumetEpisode {
  id?: string;
  number?: number;
  title?: string;
}

interface RawConsumetSearchItem {
  id?: string;
  title?: string;
  subOrDub?: string;
}

function isPlayableStreamUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/\.(html?|php|asp)(\?.*)?$/i.test(trimmed)) return false;
  return true;
}

function rankStreamSource(src: RawConsumetSource): number {
  const url = (src.url || '').trim();
  if (!isPlayableStreamUrl(url)) return -1;
  const lowerUrl = url.toLowerCase();
  const q = (src.quality || '').toLowerCase();
  let score = src.isM3U8 || lowerUrl.includes('.m3u8') ? 200 : lowerUrl.includes('.mp4') ? 140 : 80;
  if (q.includes('1080')) score += 45;
  else if (q.includes('720')) score += 35;
  else if (q.includes('default')) score += 32;
  else if (q.includes('auto')) score += 30;
  else if (q.includes('480')) score += 20;
  else if (q.includes('360')) score += 10;
  if (q.includes('backup')) score -= 12;
  return score;
}

function extractBestStream(
  watchJson: RawConsumetWatchResponse | null | undefined,
  provider: string
): ResolvedDirectVideoStream | null {
  const sources = Array.isArray(watchJson?.sources) ? watchJson.sources : [];
  if (sources.length === 0) return null;

  const ranked = sources
    .map((s, index) => ({s, index, score: rankStreamSource(s)}))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const fallbackFirst = sources.find((s) => s?.url && isPlayableStreamUrl(s.url));
  const winner = ranked[0]?.s || fallbackFirst;
  if (!winner?.url) return null;

  const cleanUrl = winner.url.trim();
  const referer = watchJson?.headers?.Referer || watchJson?.headers?.referer;
  const userAgent = watchJson?.headers?.['User-Agent'] || watchJson?.headers?.['user-agent'];
  return {
    url: cleanUrl,
    ...(referer ? {referer: referer.trim()} : {}),
    ...(userAgent ? {userAgent: userAgent.trim()} : {}),
    ...(winner.quality ? {quality: winner.quality} : {}),
    provider,
    isM3U8: Boolean(winner.isM3U8) || cleanUrl.toLowerCase().includes('.m3u8'),
  };
}

interface RawConsumetEpisodeWithMeta extends RawConsumetEpisode {
  isDub?: boolean;
  dub?: boolean;
}

function findMatchingEpisodeId(
  episodes: RawConsumetEpisodeWithMeta[],
  episodeNumber: number,
  preferDub: boolean
): string | null {
  if (!Array.isArray(episodes) || episodes.length === 0) return null;
  const exactMatches = episodes.filter((e) => Number(e.number) === episodeNumber && e.id);
  if (exactMatches.length === 0) {
    const loose = episodes.find(
      (e) =>
        e.id &&
        (Math.round(Number(e.number)) === episodeNumber ||
          new RegExp(`(?:-ep-|-episode-|\\$ep=|\\/)${episodeNumber}(?:\\D|$)`).test(String(e.id)))
    );
    return loose?.id || null;
  }
  if (exactMatches.length === 1) return exactMatches[0].id || null;
  if (preferDub) {
    const dubMatch = exactMatches.find(
      (e) =>
        Boolean(e.isDub) ||
        Boolean(e.dub) ||
        /\bdub\b|\$both|\$dub/.test(String(e.id || '').toLowerCase())
    );
    if (dubMatch?.id) return dubMatch.id;
  } else {
    const subMatch = exactMatches.find(
      (e) =>
        !e.isDub &&
        !e.dub &&
        !/\bdub\b|\$dub/.test(String(e.id || '').toLowerCase())
    );
    if (subMatch?.id) return subMatch.id;
  }
  return exactMatches[0].id || null;
}

type ConsumetProvider = 'hianime' | 'animepahe' | 'animekai';

const CONSUMET_TIMEOUT_MS = 25000;
const CONSUMET_PROVIDERS: ConsumetProvider[] = ['hianime', 'animepahe', 'animekai'];

function buildProviderWatchUrls(
  baseUrl: string,
  provider: ConsumetProvider,
  epId: string,
  preferDub: boolean,
  includeMetaWatch = false
): string[] {
  const encodedEp = encodeURIComponent(epId);
  const urls: string[] = [];

  if (includeMetaWatch) {
    urls.push(
      `${baseUrl}/meta/anilist/watch/${encodedEp}?provider=${provider}`,
      `${baseUrl}/meta/anilist/watch?episodeId=${encodedEp}&provider=${provider}`
    );
    if (provider === 'hianime') {
      const cat = preferDub ? 'dub' : 'sub';
      urls.push(
        `${baseUrl}/meta/anilist/watch/${encodedEp}?provider=${provider}&category=${cat}`
      );
    }
  }

  if (provider === 'hianime') {
    const cat = preferDub ? 'dub' : 'sub';
    urls.push(
      `${baseUrl}/anime/hianime/watch/${encodedEp}?category=${cat}`,
      `${baseUrl}/anime/hianime/watch/${encodedEp}?server=hd-1&category=${cat}`,
      `${baseUrl}/anime/hianime/watch?episodeId=${encodedEp}&category=${cat}`,
      `${baseUrl}/anime/hianime/watch/${encodedEp}`
    );
  } else if (provider === 'animepahe') {
    urls.push(
      `${baseUrl}/anime/animepahe/watch?episodeId=${encodedEp}`,
      `${baseUrl}/anime/animepahe/watch/${encodedEp}`
    );
  } else {
    urls.push(
      `${baseUrl}/anime/animekai/watch/${encodedEp}`,
      `${baseUrl}/anime/animekai/watch?episodeId=${encodedEp}`
    );
  }

  return Array.from(new Set(urls));
}

async function resolveStepAMetaAnilist(params: {
  baseUrl: string;
  provider: ConsumetProvider;
  anilistId: number;
  episodeNumber: number;
  preferDub: boolean;
  onColdStart: () => void;
}): Promise<ResolvedDirectVideoStream | null> {
  const {baseUrl, provider, anilistId, episodeNumber, preferDub, onColdStart} = params;

  const getJsonChecked = async (url: string) => {
    try {
      const res = await nativeOrFetchJson(url, CONSUMET_TIMEOUT_MS);
      if (isColdStartStatus(res.status)) {
        onColdStart();
        return null;
      }
      if (res.status < 200 || res.status >= 300) return null;
      return res.data;
    } catch (err) {
      if (isTransientNetworkError(err)) {
        onColdStart();
      }
      return null;
    }
  };

  const infoUrls = preferDub
    ? [
        `${baseUrl}/meta/anilist/info/${anilistId}?provider=${provider}&dub=true`,
        `${baseUrl}/meta/anilist/info/${anilistId}?provider=${provider}`,
      ]
    : [`${baseUrl}/meta/anilist/info/${anilistId}?provider=${provider}`];

  let matchedEpId: string | null = null;
  for (const infoUrl of infoUrls) {
    const metaData = (await getJsonChecked(infoUrl)) as {
      episodes?: RawConsumetEpisodeWithMeta[];
    } | null;
    const episodes = Array.isArray(metaData?.episodes) ? metaData.episodes : [];
    const candidateEpId = findMatchingEpisodeId(episodes, episodeNumber, preferDub);
    if (candidateEpId) {
      matchedEpId = candidateEpId;
      break;
    }
  }

  if (!matchedEpId) return null;

  const watchUrls = buildProviderWatchUrls(baseUrl, provider, matchedEpId, preferDub, true);
  for (const wUrl of watchUrls) {
    const watchJson = (await getJsonChecked(wUrl)) as RawConsumetWatchResponse | null;
    const extracted = extractBestStream(watchJson, provider);
    if (extracted) return extracted;
  }

  return null;
}

async function resolveStepBProviderSearch(params: {
  baseUrl: string;
  provider: ConsumetProvider;
  queries: string[];
  episodeNumber: number;
  preferDub: boolean;
  onColdStart: () => void;
}): Promise<ResolvedDirectVideoStream | null> {
  const {baseUrl, provider, queries, episodeNumber, preferDub, onColdStart} = params;

  const getJsonChecked = async (url: string) => {
    try {
      const res = await nativeOrFetchJson(url, CONSUMET_TIMEOUT_MS);
      if (isColdStartStatus(res.status)) {
        onColdStart();
        return null;
      }
      if (res.status < 200 || res.status >= 300) return null;
      return res.data;
    } catch (err) {
      if (isTransientNetworkError(err)) {
        onColdStart();
      }
      return null;
    }
  };

  const candidateIds: string[] = [];
  const seenIds = new Set<string>();

  for (const q of queries.slice(0, 2)) {
    const searchUrl = `${baseUrl}/anime/${provider}/${encodeURIComponent(q)}`;
    const searchJson = (await getJsonChecked(searchUrl)) as {
      results?: RawConsumetSearchItem[];
    } | null;
    const results = Array.isArray(searchJson?.results) ? searchJson.results : [];
    if (results.length === 0) continue;

    const sorted = results
      .filter((r) => r && r.id)
      .map((r) => ({
        id: String(r.id),
        score: scoreTitleCandidate(String(r.title || ''), String(r.id), queries, preferDub),
      }))
      .sort((a, b) => b.score - a.score);

    for (const item of sorted) {
      if (item.score >= 25 && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        candidateIds.push(item.id);
      }
    }
    if (candidateIds.length === 0 && sorted[0]?.id && !seenIds.has(sorted[0].id)) {
      seenIds.add(sorted[0].id);
      candidateIds.push(sorted[0].id);
    }
    if (candidateIds.length > 0) break;
  }

  for (const animeId of candidateIds.slice(0, 2)) {
    const infoUrls =
      provider === 'animepahe'
        ? [
            `${baseUrl}/anime/animepahe/info?id=${encodeURIComponent(animeId)}`,
            `${baseUrl}/anime/animepahe/info/${encodeURIComponent(animeId)}`,
          ]
        : [`${baseUrl}/anime/${provider}/info?id=${encodeURIComponent(animeId)}`];

    let episodes: RawConsumetEpisodeWithMeta[] = [];
    for (const infoUrl of infoUrls) {
      const infoJson = (await getJsonChecked(infoUrl)) as {
        episodes?: RawConsumetEpisodeWithMeta[];
      } | null;
      if (Array.isArray(infoJson?.episodes) && infoJson.episodes.length > 0) {
        episodes = infoJson.episodes;
        break;
      }
    }

    const epId = findMatchingEpisodeId(episodes, episodeNumber, preferDub);
    if (!epId) continue;

    const watchUrls = buildProviderWatchUrls(baseUrl, provider, epId, preferDub, false);
    for (const wUrl of watchUrls) {
      const watchJson = (await getJsonChecked(wUrl)) as RawConsumetWatchResponse | null;
      const extracted = extractBestStream(watchJson, provider);
      if (extracted) return extracted;
    }
  }

  return null;
}

export async function resolveEpisodeDirectStream(params: {
  baseUrl?: string;
  title: string;
  altTitles?: (string | null | undefined)[];
  malId?: number | null;
  anilistId?: number | null;
  episodeNumber: number;
  audioTrack: AudioTrackOption;
  onStatus?: (message: string) => void;
}): Promise<ResolvedDirectVideoStream> {
  const cleanBase = normalizeStreamResolverUrl(params.baseUrl ?? getStoredStreamResolverUrl());
  const preferDub = params.audioTrack === 'eng_dub' || params.audioTrack === 'hindi_dub';
  const queries = Array.from(
    new Set(
      [params.title, ...(params.altTitles || [])]
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean)
    )
  );
  if (queries.length === 0) {
    throw new Error('Title missing for stream resolution.');
  }

  const cacheKey = `${cleanBase}__${params.anilistId || 0}__${normalizeMatchTitle(queries[0])}__ep${params.episodeNumber}__${preferDub ? 'dub' : 'sub'}`;
  const cached = streamResolveCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < STREAM_CACHE_TTL_MS) {
    return cached.stream;
  }

  let backendHitColdStart = false;

  // On web browsers with the Express server available, use backend proxy first to bypass CORS & handle retries cleanly
  if (!Capacitor.isNativePlatform() && hasConfiguredCloudBackend()) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const res = await fetch(apiUrl('/api/stream/resolve'), {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            baseUrl: cleanBase,
            title: params.title,
            altTitles: queries,
            malId: params.malId ?? null,
            anilistId: params.anilistId ?? null,
            episodeNumber: params.episodeNumber,
            audioTrack: params.audioTrack,
          }),
          signal: AbortSignal.timeout(60000),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          waking?: boolean;
          stream?: ResolvedDirectVideoStream;
          error?: string;
        };
        if (res.ok && json.ok && json.stream?.url) {
          streamResolveCache.set(cacheKey, {ts: Date.now(), stream: json.stream});
          return json.stream;
        }
        if (isColdStartStatus(res.status) || json.waking) {
          backendHitColdStart = true;
          if (attempt === 1) {
            params.onStatus?.('Server waking up... retrying');
            await wakeStreamResolver(cleanBase);
            await new Promise((r) => setTimeout(r, 2500));
            continue;
          }
          throw new Error('Server waking up, tap Play again');
        }
        if (res.status === 404 && json.error) {
          throw new Error(json.error);
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('No stream found on ')) {
          throw err;
        }
        if (err instanceof Error && err.message === 'Server waking up, tap Play again') {
          throw err;
        }
        if (attempt === 1 && isTransientNetworkError(err)) {
          backendHitColdStart = true;
          params.onStatus?.('Server waking up... retrying');
          await wakeStreamResolver(cleanBase);
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }
        break;
      }
    }
  }

  let anyColdStartOrTimeout = backendHitColdStart;
  let coldStartNotified = false;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    let hitColdStartThisAttempt = false;
    const markColdStart = () => {
      hitColdStartThisAttempt = true;
      anyColdStartOrTimeout = true;
    };

    // Step A (Direct AniList Meta Lookup): /meta/anilist/info/{anilistId}?provider=hianime -> animepahe -> animekai
    if (params.anilistId && params.anilistId > 0) {
      for (const provider of CONSUMET_PROVIDERS) {
        const found = await resolveStepAMetaAnilist({
          baseUrl: cleanBase,
          provider,
          anilistId: params.anilistId,
          episodeNumber: params.episodeNumber,
          preferDub,
          onColdStart: markColdStart,
        });
        if (found) {
          streamResolveCache.set(cacheKey, {ts: Date.now(), stream: found});
          return found;
        }
      }
    }

    // Step B (Direct Provider Search Fallback): /anime/hianime -> animepahe -> animekai
    for (const provider of CONSUMET_PROVIDERS) {
      const found = await resolveStepBProviderSearch({
        baseUrl: cleanBase,
        provider,
        queries,
        episodeNumber: params.episodeNumber,
        preferDub,
        onColdStart: markColdStart,
      });
      if (found) {
        streamResolveCache.set(cacheKey, {ts: Date.now(), stream: found});
        return found;
      }
    }

    if (hitColdStartThisAttempt && attempt < 2) {
      if (!coldStartNotified) {
        coldStartNotified = true;
        params.onStatus?.('Server waking up... retrying');
      }
      await wakeStreamResolver(cleanBase);
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }
    break;
  }

  if (anyColdStartOrTimeout) {
    throw new Error('Server waking up, tap Play again');
  }

  throw new Error(
    `No stream found on HiAnime/AnimePahe for Ep ${params.episodeNumber} — check Telegram & Web Mirrors below`
  );
}
