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
  else if (q.includes('auto') || q.includes('default')) score += 30;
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
    .map((s) => ({s, score: rankStreamSource(s)}))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score);

  const winner = ranked[0]?.s;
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

function findMatchingEpisodeId(
  episodes: RawConsumetEpisode[],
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
  const dubMatch = exactMatches.find((e) =>
    /\bdub\b|\$both|\$dub/.test(String(e.id || '').toLowerCase())
  );
  if (preferDub && dubMatch?.id) return dubMatch.id;
  return exactMatches[0].id || null;
}

async function resolveProviderDirectClient(params: {
  baseUrl: string;
  provider: 'hianime' | 'zoro' | 'gogoanime' | 'animepahe' | 'allanime';
  queries: string[];
  anilistId?: number | null;
  episodeNumber: number;
  preferDub: boolean;
  onColdStart: () => void;
}): Promise<ResolvedDirectVideoStream | null> {
  const {baseUrl, provider, queries, anilistId, episodeNumber, preferDub, onColdStart} = params;

  const getJsonChecked = async (url: string, timeoutMs = 13000) => {
    const res = await nativeOrFetchJson(url, timeoutMs);
    if (isColdStartStatus(res.status)) {
      onColdStart();
      throw new Error(`COLD_START_${res.status}`);
    }
    if (res.status < 200 || res.status >= 300) return null;
    return res.data;
  };

  let episodes: RawConsumetEpisode[] = [];

  // 1) Try AniList meta lookup first on providers that support it (most accurate mapping)
  if (anilistId && anilistId > 0 && (provider === 'hianime' || provider === 'zoro' || provider === 'gogoanime')) {
    const metaProvider = provider === 'hianime' ? 'zoro' : provider;
    try {
      const metaUrl = `${baseUrl}/meta/anilist/info/${anilistId}?provider=${metaProvider}${
        preferDub ? '&dub=true' : ''
      }`;
      const metaData = (await getJsonChecked(metaUrl, 12000)) as {
        episodes?: RawConsumetEpisode[];
      } | null;
      if (Array.isArray(metaData?.episodes) && metaData.episodes.length > 0) {
        episodes = metaData.episodes;
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('COLD_START_')) throw err;
    }
  }

  // 2) Search provider by anime title if episodes not already fetched via AniList ID
  if (episodes.length === 0) {
    let bestAnimeId = '';
    for (const q of queries.slice(0, 2)) {
      const searchQuery =
        provider === 'gogoanime' && preferDub && !/\bdub\b/i.test(q) ? `${q} dub` : q;
      const searchUrl = `${baseUrl}/anime/${provider}/${encodeURIComponent(searchQuery)}`;
      let searchJson: {results?: RawConsumetSearchItem[]} | null = null;
      try {
        searchJson = (await getJsonChecked(searchUrl, 12000)) as {
          results?: RawConsumetSearchItem[];
        } | null;
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('COLD_START_')) throw err;
        continue;
      }
      const results = Array.isArray(searchJson?.results) ? searchJson.results : [];
      if (results.length === 0) continue;

      const sorted = results
        .filter((r) => r && r.id)
        .map((r) => ({
          id: String(r.id),
          score: scoreTitleCandidate(String(r.title || ''), String(r.id), queries, preferDub),
        }))
        .sort((a, b) => b.score - a.score);

      if (sorted[0] && sorted[0].score >= 28) {
        bestAnimeId = sorted[0].id;
        break;
      }
    }

    if (!bestAnimeId) return null;

    const infoUrl =
      provider === 'gogoanime' || provider === 'animepahe'
        ? `${baseUrl}/anime/${provider}/info/${encodeURIComponent(bestAnimeId)}`
        : `${baseUrl}/anime/${provider}/info?id=${encodeURIComponent(bestAnimeId)}`;
    const infoJson = (await getJsonChecked(infoUrl, 13000)) as {
      episodes?: RawConsumetEpisode[];
    } | null;
    episodes = Array.isArray(infoJson?.episodes) ? infoJson.episodes : [];
  }

  const epId = findMatchingEpisodeId(episodes, episodeNumber, preferDub);
  if (!epId) return null;

  const watchUrls: string[] = [];
  if (provider === 'hianime' || provider === 'zoro') {
    const cat = preferDub ? 'dub' : 'sub';
    watchUrls.push(
      `${baseUrl}/anime/${provider}/watch/${encodeURIComponent(epId)}?server=hd-1&category=${cat}`,
      `${baseUrl}/anime/${provider}/watch?episodeId=${encodeURIComponent(epId)}&server=hd-1&category=${cat}`,
      `${baseUrl}/anime/${provider}/watch/${encodeURIComponent(epId)}?category=${cat}`
    );
  } else if (provider === 'animepahe') {
    watchUrls.push(`${baseUrl}/anime/animepahe/watch?episodeId=${encodeURIComponent(epId)}`);
  } else {
    watchUrls.push(
      `${baseUrl}/anime/${provider}/watch/${encodeURIComponent(epId)}`,
      `${baseUrl}/anime/${provider}/watch?episodeId=${encodeURIComponent(epId)}`
    );
  }

  for (const wUrl of watchUrls) {
    try {
      const watchJson = (await getJsonChecked(wUrl, 15000)) as RawConsumetWatchResponse | null;
      const extracted = extractBestStream(watchJson, provider);
      if (extracted) return extracted;
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('COLD_START_')) throw err;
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
          signal: AbortSignal.timeout(38000),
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
        if ((isColdStartStatus(res.status) || json.waking) && attempt === 1) {
          params.onStatus?.('Waking stream server... retrying');
          await wakeStreamResolver(cleanBase);
          await new Promise((r) => setTimeout(r, 2200));
          continue;
        }
        if (json.error) {
          throw new Error(json.error);
        }
      } catch (err) {
        if (attempt === 1 && isTransientNetworkError(err)) {
          params.onStatus?.('Waking stream server... retrying');
          await wakeStreamResolver(cleanBase);
          await new Promise((r) => setTimeout(r, 2200));
          continue;
        }
        break;
      }
    }
  }

  // Native CapacitorHttp / direct browser fallback resolution across Consumet providers
  const providers: Array<'hianime' | 'zoro' | 'gogoanime' | 'animepahe' | 'allanime'> = [
    'hianime',
    'zoro',
    'gogoanime',
    'animepahe',
    'allanime',
  ];

  let coldStartNotified = false;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let hitColdStart = false;

    for (const provider of providers) {
      try {
        const found = await resolveProviderDirectClient({
          baseUrl: cleanBase,
          provider,
          queries,
          anilistId: params.anilistId,
          episodeNumber: params.episodeNumber,
          preferDub,
          onColdStart: () => {
            hitColdStart = true;
          },
        });
        if (found) {
          streamResolveCache.set(cacheKey, {ts: Date.now(), stream: found});
          return found;
        }
      } catch (err) {
        if (
          (err instanceof Error && err.message.startsWith('COLD_START_')) ||
          isTransientNetworkError(err)
        ) {
          hitColdStart = true;
          break;
        }
      }
    }

    if (hitColdStart && attempt < 3) {
      if (!coldStartNotified) {
        coldStartNotified = true;
        params.onStatus?.('Waking stream server... retrying');
      }
      await wakeStreamResolver(cleanBase);
      await new Promise((r) => setTimeout(r, attempt === 1 ? 2500 : 4000));
      continue;
    }
    break;
  }

  throw new Error(
    `No direct video stream found for Episode ${params.episodeNumber}. Try another mirror or switch player to In-App / Browser.`
  );
}
