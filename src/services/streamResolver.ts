import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {AudioTrackOption} from '../types/anime';
import {apiUrl, hasConfiguredCloudBackend} from './appMeta';

export const DEFAULT_STREAM_RESOLVER_URL = 'https://api-consumet-org-ccd2.onrender.com';
export const STREAM_RESOLVER_STORAGE_KEY = 'ryuxy_stream_resolver_base_url_v1';
export const DEFAULT_STREAM_PROVIDERS = ['anikoto', 'animeworld'] as const;
export const DEFAULT_STREAM_PROVIDERS_TEXT = DEFAULT_STREAM_PROVIDERS.join(', ');
export const STREAM_PROVIDERS_STORAGE_KEY = 'ryuxy_stream_providers_v1';
const LEGACY_DEFAULT_PROVIDER_KEY = 'anizone,animekai,kickassanime,allanime';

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

export function parseStreamProviders(raw?: string | readonly string[] | null): string[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',')
    : [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const slug = item.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (slug.length >= 2 && slug.length <= 40 && !seen.has(slug)) {
      seen.add(slug);
      cleaned.push(slug);
    }
  }
  if (cleaned.length === 0 || cleaned.join(',') === LEGACY_DEFAULT_PROVIDER_KEY) {
    return [...DEFAULT_STREAM_PROVIDERS];
  }
  return cleaned;
}

export function formatStreamProvidersInput(raw?: string | readonly string[] | null): string {
  return parseStreamProviders(raw).join(', ');
}

export function getStoredStreamProviders(): string[] {
  try {
    const raw = localStorage.getItem(STREAM_PROVIDERS_STORAGE_KEY);
    return parseStreamProviders(raw);
  } catch {
    return [...DEFAULT_STREAM_PROVIDERS];
  }
}

export function saveStoredStreamProviders(raw?: string | readonly string[] | null): string[] {
  const parsed = parseStreamProviders(raw);
  try {
    localStorage.setItem(STREAM_PROVIDERS_STORAGE_KEY, parsed.join(','));
  } catch {
    // ignore storage quota errors
  }
  return parsed;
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
  const errName =
    err && typeof err === 'object' && 'name' in err
      ? String((err as {name?: unknown}).name || '')
      : '';
  if (errName === 'TimeoutError' || errName === 'AbortError') return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
  return (
    msg.includes('signal timed out') ||
    msg.includes('timed out') ||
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

function extractSeasonNumber(raw: string): number | null {
  const s = raw.toLowerCase();
  const explicit =
    s.match(/\b(?:season|part|cour)\s*(\d{1,2})\b/i) ||
    s.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+season\b/i) ||
    s.match(/\bs(\d{1,2})\b/i);
  if (explicit?.[1]) {
    const n = Number(explicit[1]);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const roman = s.match(/\b(ii|iii|iv|v|vi)\s*(?:\(|$)/i);
  if (roman?.[1]) {
    const map: Record<string, number> = {ii: 2, iii: 3, iv: 4, v: 5, vi: 6};
    return map[roman[1].toLowerCase()] ?? null;
  }
  return null;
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
  const looksMovieOrSpecial = /\b(?:movie|special|ova|ona|recap)\b/.test(lowerCombined);
  const candSeason = extractSeasonNumber(`${candidateTitle} ${candidateId}`);
  const targetSeason =
    queries.map((q) => extractSeasonNumber(q)).find((n): n is number => n !== null) ?? null;
  const queryMentionsSpecial = queries.some((q) => /\b(?:movie|special|ova|ona|recap)\b/i.test(q));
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
    if (targetSeason !== null) {
      if (candSeason === targetSeason) score += 35;
      else if (candSeason !== null && candSeason !== targetSeason) score -= 40;
    } else if (candSeason !== null && candSeason > 1) {
      score -= 30;
    }
    if (!queryMentionsSpecial && looksMovieOrSpecial) score -= 18;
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
  data?: {
    sources?: RawConsumetSource[];
  };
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
  const sources = Array.isArray(watchJson?.sources)
    ? watchJson.sources
    : Array.isArray(watchJson?.data?.sources)
    ? watchJson.data.sources
    : [];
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
  lang?: string;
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
        /\bdub\b|\$both|\$dub/.test(`${e.id || ''} ${e.lang || ''} ${e.title || ''}`.toLowerCase())
    );
    if (dubMatch?.id) return dubMatch.id;
  } else {
    const subMatch = exactMatches.find(
      (e) =>
        !e.isDub &&
        !e.dub &&
        !/\bdub\b|\$dub/.test(`${e.id || ''} ${e.lang || ''} ${e.title || ''}`.toLowerCase())
    );
    if (subMatch?.id) return subMatch.id;
  }
  return exactMatches[0].id || null;
}

const CONSUMET_TIMEOUT_MS = 25000;

function stripSeasonSuffix(raw: string): string {
  return raw
    .replace(/\s*[:\-–—]?\s*\b(?:season|part|cour)\s+\d+.*$/i, '')
    .replace(/\s+\b\d+(?:st|nd|rd|th)\s+season.*$/i, '')
    .replace(/\s+\bs\d+\b.*$/i, '')
    .replace(/\s+(?:II|III|IV|V)\s*$/i, '')
    .replace(/[:\-–—\s]+$/, '')
    .trim();
}

function buildResolverTitleQueries(
  title: string,
  altTitles?: (string | null | undefined)[]
): string[] {
  const rawList = [title, ...(altTitles || [])]
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (val: string) => {
    const cleaned = val.trim();
    const key = cleaned.toLowerCase();
    if (cleaned && !seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  };

  const latinList = rawList.filter((s) => /[a-zA-Z0-9]/.test(s));
  const nonLatinList = rawList.filter((s) => !/[a-zA-Z0-9]/.test(s));
  for (const item of latinList) pushUnique(item);
  for (const item of latinList) {
    const stripped = stripSeasonSuffix(item);
    if (stripped) pushUnique(stripped);
  }
  for (const item of nonLatinList) pushUnique(item);
  return out;
}

async function resolveProviderCascadeClient(params: {
  baseUrl: string;
  provider: string;
  queries: string[];
  anilistId?: number | null;
  episodeNumber: number;
  preferDub: boolean;
  onColdStart: () => void;
}): Promise<ResolvedDirectVideoStream | null> {
  const {baseUrl, provider, queries, episodeNumber, preferDub, onColdStart} = params;
  const encProvider = encodeURIComponent(provider);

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

  // Step 1 (Search): GET /anime/{provider}/{query}
  const candidateIds: string[] = [];
  const seenIds = new Set<string>();

  for (const q of queries.slice(0, 4)) {
    const searchUrl = `${baseUrl}/anime/${encProvider}/${encodeURIComponent(q)}`;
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

  // Step 2 (Info & Episode Match) & Step 3 (Watch — Path Parameter First, Query Fallback)
  for (const resultId of candidateIds.slice(0, 2)) {
    const infoUrl = `${baseUrl}/anime/${encProvider}/info?id=${encodeURIComponent(resultId)}`;
    const infoJson = (await getJsonChecked(infoUrl)) as {
      episodes?: RawConsumetEpisodeWithMeta[];
      dubEpisodes?: RawConsumetEpisodeWithMeta[];
    } | null;
    const baseEpisodes = Array.isArray(infoJson?.episodes) ? infoJson.episodes : [];
    const dubEpisodes = Array.isArray(infoJson?.dubEpisodes) ? infoJson.dubEpisodes : [];
    const epId =
      (preferDub && dubEpisodes.length > 0
        ? findMatchingEpisodeId(dubEpisodes, episodeNumber, true)
        : null) || findMatchingEpisodeId(baseEpisodes, episodeNumber, preferDub);
    if (!epId) continue;

    const cleanEpPath = epId.replace(/^\/+/, '');
    const watchUrls = [
      `${baseUrl}/anime/${encProvider}/watch/${encodeURIComponent(epId)}`,
      ...(cleanEpPath.includes('/') ? [`${baseUrl}/anime/${encProvider}/watch/${cleanEpPath}`] : []),
      `${baseUrl}/anime/${encProvider}/watch?episodeId=${encodeURIComponent(epId)}`,
    ];

    for (const watchUrl of watchUrls) {
      const watchJson = (await getJsonChecked(watchUrl)) as RawConsumetWatchResponse | null;
      const extracted = extractBestStream(watchJson, provider);
      if (extracted) return extracted;
    }
  }

  return null;
}

export async function resolveEpisodeDirectStream(params: {
  baseUrl?: string;
  providers?: string[] | string;
  title: string;
  altTitles?: (string | null | undefined)[];
  malId?: number | null;
  anilistId?: number | null;
  episodeNumber: number;
  audioTrack: AudioTrackOption;
  onStatus?: (message: string) => void;
}): Promise<ResolvedDirectVideoStream> {
  const cleanBase = normalizeStreamResolverUrl(params.baseUrl ?? getStoredStreamResolverUrl());
  const activeProviders = parseStreamProviders(params.providers ?? getStoredStreamProviders());
  const preferDub = params.audioTrack === 'eng_dub' || params.audioTrack === 'hindi_dub';
  const queries = buildResolverTitleQueries(params.title, params.altTitles);
  if (queries.length === 0) {
    throw new Error('Title missing for stream resolution.');
  }

  const cacheKey = `${cleanBase}__${activeProviders.join(',')}__${params.anilistId || 0}__${normalizeMatchTitle(queries[0])}__ep${params.episodeNumber}__${preferDub ? 'dub' : 'sub'}`;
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
            providers: activeProviders,
            title: params.title,
            altTitles: queries,
            malId: params.malId ?? null,
            anilistId: params.anilistId ?? null,
            episodeNumber: params.episodeNumber,
            audioTrack: params.audioTrack,
          }),
          signal: AbortSignal.timeout(65000),
        });
        if (isColdStartStatus(res.status)) {
          backendHitColdStart = true;
          if (attempt === 1) {
            params.onStatus?.('Server waking up... retrying');
            await wakeStreamResolver(cleanBase);
            await new Promise((r) => setTimeout(r, 2500));
            continue;
          }
          throw new Error('Server waking up, tap Play again');
        }
        const rawText = await res.text();
        let json: {
          ok?: boolean;
          waking?: boolean;
          stream?: ResolvedDirectVideoStream;
          error?: string;
        } = {};
        try {
          json = rawText ? (JSON.parse(rawText) as typeof json) : {};
        } catch {
          if (!res.ok) {
            throw new Error('Server waking up, tap Play again');
          }
          break;
        }
        if (res.ok && json.ok && json.stream?.url) {
          streamResolveCache.set(cacheKey, {ts: Date.now(), stream: json.stream});
          return json.stream;
        }
        if (json.waking) {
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

    for (const provider of activeProviders) {
      const found = await resolveProviderCascadeClient({
        baseUrl: cleanBase,
        provider,
        queries,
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

  const providersSummary = activeProviders.slice(0, 4).join(' / ');
  throw new Error(
    `No stream found on ${providersSummary} for Ep ${params.episodeNumber} — check Telegram & Web Mirrors below`
  );
}
