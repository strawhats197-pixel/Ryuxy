import {Browser} from '@capacitor/browser';
import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {getFirebaseIdToken} from '../lib/firebase';
import {apiUrl, hasConfiguredCloudBackend} from './appMeta';
import {idbCacheGet, idbCacheSet} from './idbCache';
import {jikanFetchJson} from './jikan';
import {getOfflineChapter, offlineRecordToMangaPages} from './offlineManga';
import {fetchSuwayomiChapterPages} from './suwayomi';
import {
  CountryCode,
  MangaChapter,
  MangaExtension,
  MangaPage,
  MangaReaderSettings,
  MediaFormat,
} from '../types/anime';
import {isSafeExternalUrl} from './urlSafety';

const READER_SETTINGS_KEY = 'ryuxy_manga_reader_settings_v1';

export const DEFAULT_READER_SETTINGS: MangaReaderSettings = {
  readingMode: 'longstrip',
  fitMode: 'fit_width',
  backgroundColor: '#000000',
  pageGap: 0,
  showPageIndicator: true,
  keepScreenAwake: false,
  autoTrackProgress: true,
};

export function loadReaderSettings(): MangaReaderSettings {
  try {
    const raw = localStorage.getItem(READER_SETTINGS_KEY);
    if (!raw) return DEFAULT_READER_SETTINGS;
    return {...DEFAULT_READER_SETTINGS, ...(JSON.parse(raw) as Partial<MangaReaderSettings>)};
  } catch {
    return DEFAULT_READER_SETTINGS;
  }
}

export function saveReaderSettings(settings: MangaReaderSettings): void {
  try {
    localStorage.setItem(READER_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function formatExtensionSearchUrl(template: string, query: string): string {
  const cleanTemplate = (template || '').trim();
  if (!isSafeExternalUrl(cleanTemplate, false)) return '';
  const encoded = encodeURIComponent(query.trim());
  const built = cleanTemplate.includes('{query}')
    ? cleanTemplate.replace(/\{query\}/g, encoded)
    : `${cleanTemplate}${cleanTemplate.includes('?') ? '&' : '?'}q=${encoded}`;
  return isSafeExternalUrl(built, false) ? built : '';
}

export async function openExternalReaderUrl(url: string): Promise<void> {
  const cleanUrl = (url || '').trim();
  const allowTg = /^tg:\/\//i.test(cleanUrl);
  if (!isSafeExternalUrl(cleanUrl, allowTg)) {
    return;
  }
  if (Capacitor.isNativePlatform()) {
    await Browser.open({
      url: cleanUrl,
      toolbarColor: '#090A0F',
      presentationStyle: 'fullscreen',
    });
    return;
  }
  const a = document.createElement('a');
  a.href = cleanUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function parseNumericChapter(raw: string): number | null {
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : null;
}

const CLIENT_TITLE_STOPWORDS = new Set([
  'the', 'of', 'and', 'a', 'an', 'to', 'in', 'on', 'no', 'ga', 'wa', 'wo', 'ni', 'de', 'is', 'my',
]);

export function normalizeMangaMatchTitle(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]s\b/gi, '')
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const KNOWN_MANGA_SYNONYMS: Record<string, string[]> = {
  'omniscient reader': ["Omniscient Reader's Viewpoint", 'Jeonjijeok Dokja Sijeom', 'ORV'],
  'omniscient readers viewpoint': ['Omniscient Reader', 'Jeonjijeok Dokja Sijeom'],
  'jeonjijeok dokja sijeom': ["Omniscient Reader's Viewpoint", 'Omniscient Reader'],
  'solo leveling': ['Na Honjaman Level Up', 'Only I Level Up'],
  'na honjaman level up': ['Solo Leveling', 'Only I Level Up'],
  'tower of god': ['Sinui Tap', 'Kami no Tou'],
  'sinui tap': ['Tower of God', 'Kami no Tou'],
  'sss class suicide hunter': ['SSS-Class Revival Hunter', 'SSS-Geup Jugeoya Saneun Hunter'],
  'sss class revival hunter': ['SSS-Class Suicide Hunter', 'SSS-Geup Jugeoya Saneun Hunter'],
  'return of the mount hua sect': ['Return of the Blossoming Blade', 'Hwasangwihwan'],
  'return of the blossoming blade': ['Return of the Mount Hua Sect', 'Hwasangwihwan'],
  'the beginning after the end': ['TBATE'],
  'greatest estate developer': ['The Greatest Estate Developer', 'Yeokdaegeup Yeongji Seolgyesa'],
  'the greatest estate developer': ['Greatest Estate Developer', 'Yeokdaegeup Yeongji Seolgyesa'],
  'lookism': ['Oemojisangjuui'],
  'wind breaker': ['Wind Breaker'],
  'one piece': ['One Piece'],
};

/**
 * Expand primary + alt titles into clean, deduplicated search candidates by
 * stripping subtitles/parentheticals, trimming possessive suffixes, and adding
 * known romanization/short-title synonyms.
 */
export function expandMangaTitleCandidates(titles: (string | null | undefined)[]): string[] {
  const seenNorm = new Set<string>();
  const out: string[] = [];
  const push = (raw: string | null | undefined) => {
    const clean = (raw || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 2) return;
    const norm = normalizeMangaMatchTitle(clean);
    if (!norm || seenNorm.has(norm)) return;
    seenNorm.add(norm);
    out.push(clean);
  };

  for (const raw of titles) {
    const clean = (raw || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    push(clean);

    // Strip parentheticals e.g. "(Manhwa)", "(Official)"
    const noParens = clean.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s*\[[^\]]*\]\s*/g, ' ').trim();
    if (noParens && noParens !== clean) push(noParens);

    // Strip subtitle after ':', ' - ', ' — ', ' – '
    const colonStem = noParens.split(/\s*[:—–]\s*|\s+-\s+/)[0]?.trim();
    if (colonStem && colonStem.length >= 4 && colonStem !== noParens) {
      push(colonStem);
    }

    // Handle possessive viewpoint-style short titles (e.g., "Omniscient Reader's Viewpoint" -> "Omniscient Reader")
    const strippedPossessive = noParens.replace(/['’`]s\s+\w+$/i, '').trim();
    if (strippedPossessive && strippedPossessive.length >= 6 && strippedPossessive !== noParens) {
      push(strippedPossessive);
    }

    // Known romanization / short-title synonyms
    const normKey = normalizeMangaMatchTitle(noParens);
    const synList = KNOWN_MANGA_SYNONYMS[normKey] || KNOWN_MANGA_SYNONYMS[normalizeMangaMatchTitle(colonStem || '')];
    if (synList) {
      for (const s of synList) push(s);
    }
  }

  return out.slice(0, 7);
}

export function scoreMangaTitleMatch(queries: string[], candidates: string[]): number {
  let best = 0;

  for (const rawQ of queries) {
    const q = normalizeMangaMatchTitle(rawQ);
    if (!q) continue;
    const qAll = q.split(' ').filter(Boolean);
    const qMeaning = qAll.filter((t) => t.length >= 2 && !CLIENT_TITLE_STOPWORDS.has(t));
    const qTokens = qMeaning.length > 0 ? qMeaning : qAll;

    for (const rawC of candidates) {
      const c = normalizeMangaMatchTitle(rawC);
      if (!c) continue;
      if (q === c) return 1.0;

      if (q.length >= 4 && c.startsWith(`${q} `)) {
        best = Math.max(best, 0.94);
        continue;
      }
      if (c.length >= 4 && q.startsWith(`${c} `)) {
        best = Math.max(best, 0.92);
        continue;
      }

      const cAll = c.split(' ').filter(Boolean);
      const cMeaning = cAll.filter((t) => t.length >= 2 && !CLIENT_TITLE_STOPWORDS.has(t));
      const cTokens = cMeaning.length > 0 ? cMeaning : cAll;
      const cSet = new Set(cTokens);
      const qSet = new Set(qTokens);

      const hitsQ = qTokens.filter((t) => cSet.has(t)).length;
      const hitsC = cTokens.filter((t) => qSet.has(t)).length;
      const recallQ = qTokens.length > 0 ? hitsQ / qTokens.length : 0;
      const recallC = cTokens.length > 0 ? hitsC / cTokens.length : 0;
      const jaccard = (hitsQ + hitsC) / Math.max(1, qTokens.length + cTokens.length);

      if (qTokens.length <= 2) {
        if (hitsQ === qTokens.length) {
          best = Math.max(best, 0.8 + jaccard * 0.14);
        }
      } else if (recallQ >= 0.7 || recallC >= 0.78) {
        best = Math.max(best, Math.max(recallQ, recallC) * 0.8 + jaccard * 0.15);
      } else if (hitsQ >= 2 && hitsC >= 2 && jaccard >= 0.55) {
        best = Math.max(best, 0.74 + jaccard * 0.12);
      }
    }
  }
  return best;
}

export function decodeClientHtmlEntities(raw: string): string {
  return raw
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&#x0*27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_, d) => {
      const code = parseInt(d, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&amp;/gi, '&');
}

function sortChaptersAsc(chapters: MangaChapter[]): MangaChapter[] {
  return [...chapters].sort((a, b) => {
    if (a.numericChapter !== null && b.numericChapter !== null) {
      return a.numericChapter - b.numericChapter;
    }
    return a.chapterNumber.localeCompare(b.chapterNumber);
  });
}

async function clientHttpGetJson<T>(
  url: string,
  options?: {headers?: Record<string, string>; timeoutMs?: number; preferNative?: boolean}
): Promise<T | null> {
  const timeoutMs = options?.timeoutMs ?? 6000;
  const headers = {
    Accept: 'application/json',
    ...(options?.headers ?? {}),
  };

  if (Capacitor.isNativePlatform()) {
    try {
      const resp = await CapacitorHttp.get({
        url,
        headers,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
      });
      if (resp.status >= 200 && resp.status < 300) {
        if (typeof resp.data === 'string') {
          return JSON.parse(resp.data) as T;
        }
        return (resp.data ?? null) as T | null;
      }
    } catch {
      // fall back to browser fetch
    }
  }

  try {
    const resp = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

async function clientHttpGetText(
  url: string,
  options?: {headers?: Record<string, string>; timeoutMs?: number}
): Promise<string | null> {
  const timeoutMs = options?.timeoutMs ?? 6500;
  const headers = {
    Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
    ...(options?.headers ?? {}),
  };

  if (Capacitor.isNativePlatform()) {
    try {
      const resp = await CapacitorHttp.get({
        url,
        headers,
        connectTimeout: timeoutMs,
        readTimeout: timeoutMs,
        responseType: 'text',
      });
      if (resp.status >= 200 && resp.status < 300) {
        return typeof resp.data === 'string'
          ? resp.data
          : resp.data
          ? JSON.stringify(resp.data)
          : null;
      }
    } catch {
      return null;
    }
  }

  try {
    const resp = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!resp.ok) return null;
    return await resp.text();
  } catch {
    return null;
  }
}

export type MangaChapterSource =
  | 'mangadex'
  | 'comick'
  | 'weebcentral'
  | 'mangapill'
  | 'suwayomi'
  | 'offline'
  | 'extension';

const availabilityCache = new Map<string, Record<string, boolean>>();

interface ChapterCacheEntry {
  ts: number;
  chapters: MangaChapter[];
  fallbackExternalUrl: string;
  source: MangaChapterSource;
}

const CHAPTER_CACHE_TTL_MS = 30 * 60 * 1000;
const SOURCE_MAP_STORAGE_KEY = 'ryuxy_manga_source_map_v1';
const SOURCE_MAP_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_CHAPTER_MEM_ENTRIES = 60;
const chaptersMemCache = new Map<string, ChapterCacheEntry>();
const pagesMemCache = new Map<string, {ts: number; pages: MangaPage[]; fallbackExternalUrl: string}>();

interface SourceMappingRecord {
  source: MangaChapterSource;
  fallbackExternalUrl: string;
  chapterCount: number;
  ts: number;
}

function readLocalSourceMap(): Record<string, SourceMappingRecord> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(SOURCE_MAP_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SourceMappingRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalSourceMapping(titleKey: string, rec: SourceMappingRecord): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const map = readLocalSourceMap();
    map[titleKey] = rec;
    const entries = Object.entries(map)
      .filter(([, v]) => v && Date.now() - v.ts < SOURCE_MAP_TTL_MS)
      .sort((a, b) => b[1].ts - a[1].ts)
      .slice(0, 120);
    localStorage.setItem(SOURCE_MAP_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore storage quota errors
  }
}

function getPreferredMappedSource(title: string): MangaChapterSource | null {
  const key = normalizeMangaMatchTitle(title);
  if (!key) return null;
  const rec = readLocalSourceMap()[key];
  if (!rec || Date.now() - rec.ts > SOURCE_MAP_TTL_MS) return null;
  return rec.source;
}

function setChaptersMemCache(key: string, entry: ChapterCacheEntry): void {
  if (chaptersMemCache.has(key)) chaptersMemCache.delete(key);
  chaptersMemCache.set(key, entry);
  if (chaptersMemCache.size > MAX_CHAPTER_MEM_ENTRIES) {
    const oldest = chaptersMemCache.keys().next().value;
    if (oldest !== undefined) chaptersMemCache.delete(oldest);
  }
}

function normalizeClientChapterKey(
  rawChap: string | null | undefined,
  uniqueFallbackId: string
): string {
  const trimmed = (rawChap ?? '').toString().trim();
  if (!trimmed) return `extra:${uniqueFallbackId}`;
  const num = parseFloat(trimmed);
  if (Number.isFinite(num) && /^\d+(?:\.\d+)?$/.test(trimmed)) {
    return `num:${Number(num.toFixed(4))}`;
  }
  return `raw:${trimmed.toLowerCase()}:${uniqueFallbackId}`;
}

function scoreClientChapterQuality(ch: MangaChapter): number {
  let score = 0;
  const grp = (ch.scanlationGroup || '').toLowerCase();
  if (grp && grp !== 'mangadex' && grp !== 'comick' && grp !== 'unknown' && grp !== 'no group') {
    score += 40;
  }
  if (ch.label.includes('—') || ch.label.includes('-')) score += 20;
  score += Math.min(30, ch.pagesCount ?? 0);
  if (ch.publishedAt) score += 5;
  return score;
}

function upsertBestClientChapter(
  map: Map<string, MangaChapter>,
  key: string,
  candidate: MangaChapter
): void {
  const existing = map.get(key);
  if (!existing || scoreClientChapterQuality(candidate) > scoreClientChapterQuality(existing)) {
    map.set(key, candidate);
  }
}

function makeChapterCacheKey(title: string, sourceMode: string, extId?: string): string {
  return `v3_${title.trim().toLowerCase()}__${sourceMode}__${extId || ''}`.slice(0, 180);
}

async function readCachedChapters(key: string): Promise<ChapterCacheEntry | null> {
  const mem = chaptersMemCache.get(key);
  if (mem && (!navigator.onLine || Date.now() - mem.ts < CHAPTER_CACHE_TTL_MS) && mem.chapters.length > 0) {
    return mem;
  }
  const stored = await idbCacheGet<ChapterCacheEntry>('manga_chapters', key, {
    ttlMs: CHAPTER_CACHE_TTL_MS,
    allowExpired: !navigator.onLine,
  });
  if (stored && Array.isArray(stored.chapters) && stored.chapters.length > 0) {
    setChaptersMemCache(key, stored);
    return stored;
  }
  return null;
}

function writeCachedChapters(key: string, entry: ChapterCacheEntry, titleForMap?: string): void {
  if (entry.chapters.length === 0) return;
  setChaptersMemCache(key, entry);
  void idbCacheSet('manga_chapters', key, entry, {
    maxBytes: 950_000,
    maxEntries: 80,
  });
  if (titleForMap) {
    const mapKey = normalizeMangaMatchTitle(titleForMap);
    if (mapKey) {
      writeLocalSourceMapping(mapKey, {
        source: entry.source,
        fallbackExternalUrl: entry.fallbackExternalUrl,
        chapterCount: entry.chapters.length,
        ts: Date.now(),
      });
    }
  }
}

function withClientTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

/**
 * Race parallel source tasks: resolve as soon as the first source finds >= 1 chapter,
 * waiting at most `graceMs` for any faster/richer sibling to beat it.
 */
async function raceMangaSources<T extends {chapters: MangaChapter[]}>(
  tasks: Promise<T | null>[],
  graceMs = 450
): Promise<T[]> {
  if (tasks.length === 0) return [];
  return new Promise((resolve) => {
    const results: T[] = [];
    let settled = 0;
    let resolved = false;
    let graceTimer: ReturnType<typeof setTimeout> | null = null;

    const finish = () => {
      if (resolved) return;
      resolved = true;
      if (graceTimer) clearTimeout(graceTimer);
      resolve(results);
    };

    tasks.forEach((task) => {
      task
        .then((res) => {
          if (res && res.chapters.length > 0) {
            results.push(res);
            if (!graceTimer && !resolved) {
              graceTimer = setTimeout(finish, graceMs);
            }
          }
        })
        .catch(() => undefined)
        .finally(() => {
          settled += 1;
          if (settled >= tasks.length) finish();
        });
    });
  });
}

async function tryClientMangaDexChapters(
  candidates: string[]
): Promise<{chapters: MangaChapter[]; fallbackExternalUrl: string}> {
  const deadline = Date.now() + 5800;
  const uniqueCandidates = expandMangaTitleCandidates(candidates).slice(0, 4);
  let bestResult: {chapters: MangaChapter[]; fallbackExternalUrl: string} | null = null;

  for (const candidateTitle of uniqueCandidates) {
    if (Date.now() >= deadline - 600) break;
    const sJson = await clientHttpGetJson<{
      data?: {
        id: string;
        attributes?: {
          title?: Record<string, string>;
          altTitles?: Record<string, string>[];
          lastChapter?: string | null;
        };
      }[];
    }>(
      `https://api.mangadex.org/manga?title=${encodeURIComponent(
        candidateTitle
      )}&limit=12&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&order[relevance]=desc`,
      {timeoutMs: Math.min(5500, Math.max(1500, deadline - Date.now()))}
    );

    const scoredEntries = (sJson?.data ?? [])
      .map((entry) => {
        const names = [
          ...Object.values(entry.attributes?.title ?? {}),
          ...(entry.attributes?.altTitles ?? []).flatMap((m) => Object.values(m ?? {})),
        ];
        const score = scoreMangaTitleMatch([candidateTitle, ...uniqueCandidates], names);
        const lastChHint = parseFloat(entry.attributes?.lastChapter || '0');
        const chapBonus = Number.isFinite(lastChHint) ? Math.min(999, Math.max(0, lastChHint)) : 0;
        return {entry, score, rankScore: score * 1000 + chapBonus};
      })
      .filter((x) => x.score >= 0.72)
      .sort((a, b) => b.rankScore - a.rankScore);

    for (const {entry, score} of scoredEntries.slice(0, 3)) {
      const firstId = entry?.id;
      if (!firstId || Date.now() >= deadline - 600) continue;

      type RawFeedItem = {
        id: string;
        attributes?: {
          chapter?: string | null;
          volume?: string | null;
          title?: string | null;
          pages?: number;
          externalUrl?: string | null;
          publishAt?: string;
        };
        relationships?: {type: string; attributes?: {name?: string}}[];
      };
      const pageLimit = 500;
      const firstJson = await clientHttpGetJson<{data?: RawFeedItem[]; total?: number}>(
        `https://api.mangadex.org/manga/${firstId}/feed?translatedLanguage[]=en&limit=${pageLimit}&order[chapter]=asc&offset=0&includes[]=scanlation_group`,
        {timeoutMs: Math.min(6000, Math.max(1500, deadline - Date.now()))}
      );
      if (!firstJson) continue;
      const allItems: RawFeedItem[] = [...(firstJson.data ?? [])];
      const total = Math.min(
        10000,
        typeof firstJson.total === 'number' ? firstJson.total : allItems.length
      );

      const extraOffsets: number[] = [];
      for (let off = pageLimit; off < total; off += pageLimit) {
        extraOffsets.push(off);
      }
      if (extraOffsets.length > 0 && Date.now() < deadline - 600) {
        for (let i = 0; i < extraOffsets.length; i += 4) {
          if (Date.now() >= deadline - 500) break;
          const batch = extraOffsets.slice(i, i + 4);
          const batchResults = await Promise.allSettled(
            batch.map(async (off) => {
              const j = await clientHttpGetJson<{data?: RawFeedItem[]}>(
                `https://api.mangadex.org/manga/${firstId}/feed?translatedLanguage[]=en&limit=${pageLimit}&order[chapter]=asc&offset=${off}&includes[]=scanlation_group`,
                {timeoutMs: Math.min(6000, Math.max(1200, deadline - Date.now()))}
              );
              return j?.data ?? [];
            })
          );
          for (const res of batchResults) {
            if (res.status === 'fulfilled') allItems.push(...res.value);
          }
        }
      }

      const dedupedMap = new Map<string, MangaChapter>();
      for (const c of allItems) {
        if ((c.attributes?.pages ?? 0) <= 0 || c.attributes?.externalUrl) continue;
        const rawCh = (c.attributes?.chapter ?? '').toString().trim();
        const chNum = rawCh || 'Oneshot';
        const key = normalizeClientChapterKey(rawCh, c.id);
        const chTitle = c.attributes?.title ? ` — ${c.attributes.title}` : '';
        const group =
          c.relationships?.find((r) => r.type === 'scanlation_group')?.attributes?.name ||
          'MangaDex';
        upsertBestClientChapter(dedupedMap, key, {
          id: c.id,
          chapterNumber: chNum,
          numericChapter: parseNumericChapter(chNum),
          volume: c.attributes?.volume || undefined,
          label: `Chapter ${chNum}${chTitle}`,
          url: `https://mangadex.org/chapter/${c.id}`,
          pagesCount: c.attributes?.pages ?? 0,
          scanlationGroup: group,
          publishedAt: c.attributes?.publishAt,
          source: 'mangadex',
        });
      }

      const chapters = sortChaptersAsc(Array.from(dedupedMap.values()));
      if (chapters.length > 0 && (!bestResult || chapters.length > bestResult.chapters.length)) {
        bestResult = {
          chapters,
          fallbackExternalUrl: `https://mangadex.org/title/${firstId}`,
        };
      }
      if (bestResult && bestResult.chapters.length >= 25 && score >= 0.88) {
        return bestResult;
      }
    }
    if (bestResult && bestResult.chapters.length >= 15) {
      return bestResult;
    }
  }
  return bestResult || {chapters: [], fallbackExternalUrl: ''};
}

async function tryClientComicKChapters(
  candidates: string[]
): Promise<{chapters: MangaChapter[]; fallbackExternalUrl: string}> {
  const deadline = Date.now() + 5800;
  const hosts = ['https://api.comick.fun', 'https://api.comick.io'];
  const uniqueCandidates = expandMangaTitleCandidates(candidates).slice(0, 4);
  let bestResult: {chapters: MangaChapter[]; fallbackExternalUrl: string} | null = null;

  for (const qTitle of uniqueCandidates) {
    for (const host of hosts) {
      if (Date.now() >= deadline - 600) break;
      const rows = await clientHttpGetJson<
        {
          hid?: string;
          slug?: string;
          title?: string;
          last_chapter?: number | null;
          chapter_count?: number | null;
          md_titles?: {title?: string}[];
        }[]
      >(`${host}/v1.0/search?q=${encodeURIComponent(qTitle)}&limit=10&t=false`, {
        timeoutMs: Math.min(5500, Math.max(1500, deadline - Date.now())),
      });
      if (!Array.isArray(rows) || rows.length === 0) continue;

      const matched = rows
        .filter((r) => Boolean(r.hid))
        .map((r) => {
          const names = [r.title || '', ...(r.md_titles ?? []).map((t) => t.title || '')];
          const score = scoreMangaTitleMatch([qTitle, ...uniqueCandidates], names);
          const chHint = Math.max(Number(r.last_chapter || 0), Number(r.chapter_count || 0));
          const chapBonus = Number.isFinite(chHint) ? Math.min(999, Math.max(0, Math.round(chHint))) : 0;
          return {comic: r, score, rankScore: score * 1000 + chapBonus};
        })
        .filter((x) => x.score >= 0.72)
        .sort((a, b) => b.rankScore - a.rankScore);

      for (const {comic, score} of matched.slice(0, 3)) {
        if (!comic.hid || Date.now() >= deadline - 600) continue;
        type CkRow = {
          hid?: string;
          chap?: string | null;
          vol?: string | null;
          title?: string | null;
          group_name?: string[] | null;
          created_at?: string;
        };
        const firstJson = await clientHttpGetJson<{chapters?: CkRow[]}>(
          `${host}/comic/${encodeURIComponent(comic.hid)}/chapters?lang=en&limit=300&page=1`,
          {timeoutMs: Math.min(6000, Math.max(1500, deadline - Date.now()))}
        );
        if (!firstJson) continue;
        const firstRows = firstJson.chapters ?? [];
        const allRows: CkRow[] = [...firstRows];

        if (firstRows.length >= 300) {
          let page = 2;
          const maxPage = 32;
          while (page <= maxPage && Date.now() < deadline - 600) {
            const batchPages = [page, page + 1, page + 2, page + 3].filter((p) => p <= maxPage);
            const extraResults = await Promise.allSettled(
              batchPages.map(async (pg) => {
                const j = await clientHttpGetJson<{chapters?: CkRow[]}>(
                  `${host}/comic/${encodeURIComponent(comic.hid!)}/chapters?lang=en&limit=300&page=${pg}`,
                  {timeoutMs: Math.min(5500, Math.max(1200, deadline - Date.now()))}
                );
                return j?.chapters ?? [];
              })
            );
            let hitEnd = false;
            for (const res of extraResults) {
              if (res.status === 'fulfilled') {
                allRows.push(...res.value);
                if (res.value.length < 300) hitEnd = true;
              } else {
                hitEnd = true;
              }
            }
            if (hitEnd) break;
            page += batchPages.length;
          }
        }

        const dedupedMap = new Map<string, MangaChapter>();
        for (const row of allRows) {
          if (!row.hid) continue;
          const rawCh = (row.chap ?? '').toString().trim();
          const chNum = rawCh || 'Oneshot';
          const key = normalizeClientChapterKey(rawCh, row.hid);
          const titleSuffix = row.title ? ` — ${row.title}` : '';
          upsertBestClientChapter(dedupedMap, key, {
            id: row.hid,
            chapterNumber: chNum,
            numericChapter: parseNumericChapter(chNum),
            volume: row.vol || undefined,
            label: `Chapter ${chNum}${titleSuffix}`,
            url: `https://comick.io/comic/${comic.slug || comic.hid}/${row.hid}-chapter-${chNum}-en`,
            scanlationGroup:
              Array.isArray(row.group_name) && row.group_name.length > 0
                ? row.group_name.join(', ')
                : 'ComicK',
            publishedAt: row.created_at,
            source: 'comick',
          });
        }

        const chapters = sortChaptersAsc(Array.from(dedupedMap.values()));
        if (chapters.length > 0 && (!bestResult || chapters.length > bestResult.chapters.length)) {
          bestResult = {
            chapters,
            fallbackExternalUrl: `https://comick.io/comic/${comic.slug || comic.hid}`,
          };
        }
        if (bestResult && bestResult.chapters.length >= 25 && score >= 0.88) {
          return bestResult;
        }
      }
      if (bestResult && bestResult.chapters.length >= 15) {
        return bestResult;
      }
    }
  }
  return bestResult || {chapters: [], fallbackExternalUrl: ''};
}

async function tryClientWeebCentralChapters(
  candidates: string[]
): Promise<{chapters: MangaChapter[]; fallbackExternalUrl: string}> {
  const deadline = Date.now() + 5500;
  const uniqueCandidates = expandMangaTitleCandidates(candidates).slice(0, 3);
  let bestResult: {chapters: MangaChapter[]; fallbackExternalUrl: string} | null = null;

  for (const qTitle of uniqueCandidates) {
    if (Date.now() >= deadline - 500) break;
    const html = await clientHttpGetText(
      `https://weebcentral.com/search/data?text=${encodeURIComponent(
        qTitle
      )}&sort=Best+Match&order=Descending&official=Any&anime=Any&adult=Any&display_mode=Full+Display`,
      {
        headers: {Referer: 'https://weebcentral.com/'},
        timeoutMs: Math.min(5000, Math.max(1500, deadline - Date.now())),
      }
    );
    if (!html) continue;

    const seriesRegex =
      /<a[^>]+href=["'](https?:\/\/weebcentral\.com\/series\/([A-Za-z0-9]+)\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const matches: {url: string; id: string; score: number}[] = [];
    let m: RegExpExecArray | null;
    while ((m = seriesRegex.exec(html)) !== null) {
      const seriesUrl = decodeClientHtmlEntities(m[1]);
      const seriesId = m[2];
      const anchorText = decodeClientHtmlEntities(
        m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
      );
      const slugText = seriesUrl.split('/').pop()?.replace(/[-_]+/g, ' ') || '';
      if (!seriesId || matches.some((c) => c.id === seriesId)) continue;
      const score = scoreMangaTitleMatch([qTitle, ...uniqueCandidates], [anchorText, slugText]);
      if (score < 0.72) continue;
      matches.push({url: seriesUrl, id: seriesId, score});
    }
    matches.sort((a, b) => b.score - a.score);

    for (const cand of matches.slice(0, 2)) {
      if (Date.now() >= deadline - 500) break;
      const listHtml = await clientHttpGetText(
        `https://weebcentral.com/series/${encodeURIComponent(cand.id)}/full-chapter-list`,
        {
          headers: {Referer: cand.url},
          timeoutMs: Math.min(6000, Math.max(1500, deadline - Date.now())),
        }
      );
      if (!listHtml) continue;
      const chRegex =
        /<a[^>]+href=["'](https?:\/\/weebcentral\.com\/chapters\/([A-Za-z0-9]+))["'][^>]*>([\s\S]*?)<\/a>/gi;
      const dedupedMap = new Map<string, MangaChapter>();
      let cm: RegExpExecArray | null;
      let fallbackIdx = 0;
      while ((cm = chRegex.exec(listHtml)) !== null) {
        const chUrl = decodeClientHtmlEntities(cm[1]);
        const chId = cm[2];
        if (!chId) continue;
        fallbackIdx += 1;
        const rawLabel = decodeClientHtmlEntities(
          cm[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        );
        const numMatch =
          rawLabel.match(/(?:chapter|ch\.?|episode|ep\.?)\s*(\d+(?:\.\d+)?)/i) ||
          rawLabel.match(/(\d+(?:\.\d+)?)/);
        const chNum = numMatch?.[1] || String(fallbackIdx);
        const key = normalizeClientChapterKey(chNum, chId);
        upsertBestClientChapter(dedupedMap, key, {
          id: chId,
          chapterNumber: chNum,
          numericChapter: parseNumericChapter(chNum),
          label: rawLabel.slice(0, 120) || `Chapter ${chNum}`,
          url: chUrl,
          scanlationGroup: 'WeebCentral',
          source: 'weebcentral',
        });
      }
      const chapters = sortChaptersAsc(Array.from(dedupedMap.values()));
      if (chapters.length > 0 && (!bestResult || chapters.length > bestResult.chapters.length)) {
        bestResult = {
          chapters,
          fallbackExternalUrl: cand.url,
        };
      }
      if (bestResult && bestResult.chapters.length >= 20 && cand.score >= 0.88) {
        return bestResult;
      }
    }
    if (bestResult && bestResult.chapters.length >= 15) return bestResult;
  }
  return bestResult || {chapters: [], fallbackExternalUrl: ''};
}

async function tryClientMangaPillChapters(
  candidates: string[]
): Promise<{chapters: MangaChapter[]; fallbackExternalUrl: string}> {
  const deadline = Date.now() + 5500;
  const uniqueCandidates = expandMangaTitleCandidates(candidates).slice(0, 3);
  let bestResult: {chapters: MangaChapter[]; fallbackExternalUrl: string} | null = null;

  for (const qTitle of uniqueCandidates) {
    if (Date.now() >= deadline - 500) break;
    const html = await clientHttpGetText(
      `https://mangapill.com/search?q=${encodeURIComponent(qTitle)}`,
      {
        headers: {Referer: 'https://mangapill.com/'},
        timeoutMs: Math.min(5000, Math.max(1500, deadline - Date.now())),
      }
    );
    if (!html) continue;

    const mangaRegex = /<a[^>]+href=["'](\/manga\/\d+\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const matches: {url: string; score: number}[] = [];
    let m: RegExpExecArray | null;
    while ((m = mangaRegex.exec(html)) !== null) {
      const fullUrl = `https://mangapill.com${decodeClientHtmlEntities(m[1])}`;
      const text = decodeClientHtmlEntities(
        m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
      );
      const slugText = fullUrl.split('/').pop()?.replace(/[-_]+/g, ' ') || '';
      if (matches.some((c) => c.url === fullUrl)) continue;
      const score = scoreMangaTitleMatch([qTitle, ...uniqueCandidates], [text, slugText]);
      if (score < 0.72) continue;
      matches.push({url: fullUrl, score});
    }
    matches.sort((a, b) => b.score - a.score);

    for (const cand of matches.slice(0, 2)) {
      if (Date.now() >= deadline - 500) break;
      const seriesHtml = await clientHttpGetText(cand.url, {
        headers: {Referer: 'https://mangapill.com/'},
        timeoutMs: Math.min(6000, Math.max(1500, deadline - Date.now())),
      });
      if (!seriesHtml) continue;
      const chRegex = /<a[^>]+href=["'](\/chapters\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      const dedupedMap = new Map<string, MangaChapter>();
      let cm: RegExpExecArray | null;
      let fallbackIdx = 0;
      while ((cm = chRegex.exec(seriesHtml)) !== null) {
        const chUrl = `https://mangapill.com${decodeClientHtmlEntities(cm[1])}`;
        fallbackIdx += 1;
        const rawLabel = decodeClientHtmlEntities(
          cm[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        );
        const numMatch =
          rawLabel.match(/(?:chapter|ch\.?)\s*(\d+(?:\.\d+)?)/i) ||
          chUrl.match(/chapter-(\d+(?:\.\d+)?)/i) ||
          rawLabel.match(/(\d+(?:\.\d+)?)/);
        const chNum = numMatch?.[1] || String(fallbackIdx);
        const key = normalizeClientChapterKey(chNum, chUrl);
        upsertBestClientChapter(dedupedMap, key, {
          id: chUrl,
          chapterNumber: chNum,
          numericChapter: parseNumericChapter(chNum),
          label: rawLabel || `Chapter ${chNum}`,
          url: chUrl,
          scanlationGroup: 'MangaPill',
          source: 'mangapill',
        });
      }
      const chapters = sortChaptersAsc(Array.from(dedupedMap.values()));
      if (chapters.length > 0 && (!bestResult || chapters.length > bestResult.chapters.length)) {
        bestResult = {
          chapters,
          fallbackExternalUrl: cand.url,
        };
      }
      if (bestResult && bestResult.chapters.length >= 20 && cand.score >= 0.88) {
        return bestResult;
      }
    }
    if (bestResult && bestResult.chapters.length >= 15) return bestResult;
  }
  return bestResult || {chapters: [], fallbackExternalUrl: ''};
}

async function tryClientAsuraChapters(
  candidates: string[]
): Promise<{chapters: MangaChapter[]; fallbackExternalUrl: string}> {
  if (!Capacitor.isNativePlatform()) {
    return {chapters: [], fallbackExternalUrl: ''};
  }
  const deadline = Date.now() + 5500;
  const uniqueCandidates = expandMangaTitleCandidates(candidates).slice(0, 3);

  for (const qTitle of uniqueCandidates) {
    if (Date.now() >= deadline - 500) break;
    const html = await clientHttpGetText(
      `https://asuracomic.net/series?name=${encodeURIComponent(qTitle)}`,
      {
        headers: {Referer: 'https://asuracomic.net/'},
        timeoutMs: Math.min(5000, Math.max(1500, deadline - Date.now())),
      }
    );
    if (!html) continue;

    const seriesRegex =
      /<a[^>]+href=["']((?:https?:\/\/asuracomic\.net)?\/series\/[^"'?#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const matches: {url: string; score: number}[] = [];
    let m: RegExpExecArray | null;
    while ((m = seriesRegex.exec(html)) !== null) {
      const rawHref = decodeClientHtmlEntities(m[1]);
      if (rawHref.includes('/chapter/')) continue;
      const fullUrl = rawHref.startsWith('http')
        ? rawHref
        : `https://asuracomic.net${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;
      const text = decodeClientHtmlEntities(
        m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
      );
      const slugText = fullUrl.split('/').pop()?.replace(/[-_]+/g, ' ') || '';
      if (matches.some((c) => c.url === fullUrl)) continue;
      const score = scoreMangaTitleMatch([qTitle, ...uniqueCandidates], [text, slugText]);
      if (score < 0.72) continue;
      matches.push({url: fullUrl, score});
    }
    matches.sort((a, b) => b.score - a.score);

    for (const cand of matches.slice(0, 2)) {
      if (Date.now() >= deadline - 500) break;
      const seriesHtml = await clientHttpGetText(cand.url, {
        headers: {Referer: 'https://asuracomic.net/'},
        timeoutMs: Math.min(6000, Math.max(1500, deadline - Date.now())),
      });
      if (!seriesHtml) continue;
      const chRegex =
        /<a[^>]+href=["']((?:https?:\/\/asuracomic\.net)?\/series\/[^"']*\/chapter\/([^"'/?#]+))["'][^>]*>([\s\S]*?)<\/a>/gi;
      const dedupedMap = new Map<string, MangaChapter>();
      let cm: RegExpExecArray | null;
      let fallbackIdx = 0;
      while ((cm = chRegex.exec(seriesHtml)) !== null) {
        const rawHref = decodeClientHtmlEntities(cm[1]);
        const chUrl = rawHref.startsWith('http')
          ? rawHref
          : `https://asuracomic.net${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;
        fallbackIdx += 1;
        const chSlug = cm[2] || '';
        const rawLabel = decodeClientHtmlEntities(
          cm[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        );
        const numMatch =
          chSlug.match(/(\d+(?:\.\d+)?)/) ||
          rawLabel.match(/(?:chapter|ch\.?)\s*(\d+(?:\.\d+)?)/i) ||
          rawLabel.match(/(\d+(?:\.\d+)?)/);
        const chNum = numMatch?.[1] || String(fallbackIdx);
        const key = normalizeClientChapterKey(chNum, chUrl);
        upsertBestClientChapter(dedupedMap, key, {
          id: chUrl,
          chapterNumber: chNum,
          numericChapter: parseNumericChapter(chNum),
          label: rawLabel ? rawLabel.slice(0, 120) : `Chapter ${chNum}`,
          url: chUrl,
          scanlationGroup: 'Asura Scans',
          source: 'extension',
        });
      }
      const chapters = sortChaptersAsc(Array.from(dedupedMap.values()));
      if (chapters.length > 0) {
        return {
          chapters,
          fallbackExternalUrl: cand.url,
        };
      }
    }
  }
  return {chapters: [], fallbackExternalUrl: ''};
}

function extractClientImagesFromHtml(html: string, baseUrl: string): MangaPage[] {
  const seen = new Set<string>();
  const pages: MangaPage[] = [];
  const pushCandidate = (rawSrc: string) => {
    const cleaned = decodeClientHtmlEntities(rawSrc.replace(/\\\//g, '/').trim());
    if (!cleaned || cleaned.startsWith('data:') || /\.(svg|gif|ico)(\?|$)/i.test(cleaned)) return;
    if (
      /(logo|avatar|icon|banner|badge|discord|paypal|kofi|emoji|favicon|sprite|placeholder)/i.test(
        cleaned
      )
    ) {
      return;
    }
    let resolved: string;
    try {
      resolved = new URL(cleaned, baseUrl).toString();
    } catch {
      return;
    }
    if (!/^https?:\/\//i.test(resolved) || seen.has(resolved)) return;
    seen.add(resolved);
    pages.push({index: pages.length + 1, imageUrl: resolved, rawUrl: resolved});
  };

  const imgRegex =
    /<img[^>]+?(?:data-src|data-lazy-src|data-original|data-cfsrc|src)=["']([^"']+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = imgRegex.exec(html)) !== null) {
    pushCandidate(match[1]);
  }

  if (pages.length < 3) {
    const scriptImgRegex =
      /["'](https?:\\?\/\\?\/[^"'\s<>]+\.(?:webp|jpg|jpeg|png|avif)(?:\?[^"'\s<>]*)?)["']/gi;
    let sm: RegExpExecArray | null;
    while ((sm = scriptImgRegex.exec(html)) !== null) {
      pushCandidate(sm[1]);
    }
  }
  return pages;
}

export async function probeMangaSourcesAvailability(
  title: string,
  extensions: MangaExtension[],
  options?: {
    altTitles?: string[];
    countryOfOrigin?: CountryCode | null;
    mediaFormat?: MediaFormat | null;
  }
): Promise<Record<string, boolean>> {
  const cleanTitle = title.trim();
  if (!cleanTitle) return {};
  const cacheKey = `${cleanTitle.toLowerCase()}__${options?.countryOfOrigin || ''}__${options?.mediaFormat || ''}`;
  const cached = availabilityCache.get(cacheKey);
  if (cached) return cached;

  const candidates = Array.from(
    new Set([cleanTitle, ...(options?.altTitles ?? [])].map((t) => t.trim()).filter(Boolean))
  ).slice(0, 4);

  const [serverAvail, mdRes, ckRes] = await Promise.all([
    fetch(apiUrl('/api/manga/sources-check'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        title: cleanTitle,
        altTitles: options?.altTitles ?? [],
        countryOfOrigin: options?.countryOfOrigin ?? '',
        mediaFormat: options?.mediaFormat ?? '',
        extensions: extensions.map((e) => ({
          id: e.id,
          name: e.name,
          urlTemplate: e.urlTemplate,
        })),
      }),
      signal: AbortSignal.timeout(4500),
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ok?: boolean; availability?: Record<string, boolean>}>) : null))
      .then((j) => (j?.ok && j.availability ? j.availability : null))
      .catch(() => null),
    withClientTimeout(tryClientMangaDexChapters(candidates).catch(() => ({chapters: []})), 5000, {chapters: []}),
    withClientTimeout(tryClientComicKChapters(candidates).catch(() => ({chapters: []})), 5000, {chapters: []}),
  ]);

  const combined: Record<string, boolean> = {
    ...(serverAvail ?? {}),
    mangadex: mdRes.chapters.length > 0 || Boolean(serverAvail?.mangadex),
    comick: ckRes.chapters.length > 0 || Boolean(serverAvail?.comick),
    weebcentral: serverAvail?.weebcentral ?? true,
  };
  for (const ext of extensions) {
    const idLower = `${ext.id} ${ext.name} ${ext.urlTemplate}`.toLowerCase();
    if (idLower.includes('mangadex')) combined[ext.id] = combined.mangadex;
    else if (idLower.includes('comick')) combined[ext.id] = combined.comick;
    else if (combined[ext.id] === undefined) combined[ext.id] = true;
  }
  availabilityCache.set(cacheKey, combined);
  return combined;
}

export type MangaFetchSourceMode =
  | 'auto'
  | 'mangadex_only'
  | 'comick_only'
  | 'weebcentral_only'
  | 'mangapill_only'
  | 'extension';

export async function fetchMangaChapters(
  title: string,
  extension?: MangaExtension | null,
  options?: {
    altTitles?: string[];
    sourceMode?: MangaFetchSourceMode;
    countryOfOrigin?: CountryCode | null;
    mediaFormat?: MediaFormat | null;
    bypassCache?: boolean;
  }
): Promise<{
  chapters: MangaChapter[];
  fallbackExternalUrl: string;
  source: MangaChapterSource;
}> {
  const extName = extension?.name || 'MangaDex';
  const sourceMode = options?.sourceMode || (extension ? 'extension' : 'auto');
  const cacheKey = makeChapterCacheKey(title, sourceMode, extension?.id);
  if (!options?.bypassCache) {
    const cached = await readCachedChapters(cacheKey);
    if (cached) {
      return {
        chapters: cached.chapters,
        fallbackExternalUrl: cached.fallbackExternalUrl,
        source: cached.source,
      };
    }
  }

  const searchUrl = extension
    ? formatExtensionSearchUrl(extension.urlTemplate, title)
    : `https://mangadex.org/titles?q=${encodeURIComponent(title)}`;

  const candidates = expandMangaTitleCandidates([title, ...(options?.altTitles ?? [])]);
  const preferredSource = getPreferredMappedSource(title);

  const extHint = `${extName} ${searchUrl}`.toLowerCase();
  const isMangaDex =
    sourceMode === 'mangadex_only' ||
    (!extension && sourceMode === 'auto') ||
    extHint.includes('mangadex');
  const isComicK = sourceMode === 'comick_only' || (Boolean(extension) && extHint.includes('comick'));
  const isWeebCentral =
    sourceMode === 'weebcentral_only' || (Boolean(extension) && extHint.includes('weebcentral'));
  const isMangaPill =
    sourceMode === 'mangapill_only' || (Boolean(extension) && extHint.includes('mangapill'));
  const isAsura = Boolean(extension) && extHint.includes('asura');

  const fetchBackendChapters = async (): Promise<{
    chapters: MangaChapter[];
    fallbackExternalUrl: string;
    source: MangaChapterSource;
  } | null> => {
    try {
      const res = await fetch(apiUrl('/api/manga/chapters'), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          title,
          altTitles: candidates,
          searchUrl,
          extensionName: sourceMode === 'mangadex_only' ? 'mangadex_only' : extName,
          sourceMode,
          countryOfOrigin: options?.countryOfOrigin ?? '',
          mediaFormat: options?.mediaFormat ?? '',
        }),
        signal: AbortSignal.timeout(5800),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        ok?: boolean;
        source?: MangaChapterSource;
        fallbackExternalUrl?: string;
        chapters?: {
          id: string;
          chapterNumber: string;
          volume?: string;
          label: string;
          url: string;
          pagesCount?: number;
          scanlationGroup?: string;
          publishedAt?: string;
          source?: MangaChapterSource;
        }[];
      };
      if (!json.ok || !Array.isArray(json.chapters) || json.chapters.length === 0) return null;
      const resolvedSource = json.source || 'mangadex';
      return {
        chapters: json.chapters.map((c) => ({
          id: c.id,
          chapterNumber: c.chapterNumber,
          numericChapter: parseNumericChapter(c.chapterNumber),
          volume: c.volume,
          label: c.label,
          url: c.url,
          pagesCount: c.pagesCount,
          scanlationGroup: c.scanlationGroup,
          publishedAt: c.publishedAt,
          source: c.source || resolvedSource,
        })),
        fallbackExternalUrl: json.fallbackExternalUrl || searchUrl,
        source: resolvedSource,
      };
    } catch {
      return null;
    }
  };

  type ResolvedSourceResult = {
    source: MangaChapterSource;
    chapters: MangaChapter[];
    fallbackExternalUrl: string;
  };
  const emptyRes = {chapters: [] as MangaChapter[], fallbackExternalUrl: ''};

  const pickBest = (valid: ResolvedSourceResult[]): ResolvedSourceResult => {
    valid.sort((a, b) => {
      const aComplete = a.chapters.length >= 10 ? 1 : 0;
      const bComplete = b.chapters.length >= 10 ? 1 : 0;
      if (aComplete !== bComplete) return bComplete - aComplete;
      if (preferredSource && a.source === preferredSource && b.source !== preferredSource && a.chapters.length >= b.chapters.length * 0.85) return -1;
      if (preferredSource && b.source === preferredSource && a.source !== preferredSource && b.chapters.length >= a.chapters.length * 0.85) return 1;
      if (b.chapters.length !== a.chapters.length) return b.chapters.length - a.chapters.length;
      const maxA = a.chapters[a.chapters.length - 1]?.numericChapter ?? 0;
      const maxB = b.chapters[b.chapters.length - 1]?.numericChapter ?? 0;
      return maxB - maxA;
    });
    return valid[0];
  };

  if (sourceMode === 'auto') {
    const tasks: Promise<ResolvedSourceResult | null>[] = [
      withClientTimeout(tryClientComicKChapters(candidates).catch(() => emptyRes), 6000, emptyRes).then(
        (r) => (r.chapters.length > 0 ? {source: 'comick', ...r} : null)
      ),
      withClientTimeout(tryClientMangaDexChapters(candidates).catch(() => emptyRes), 6000, emptyRes).then(
        (r) => (r.chapters.length > 0 ? {source: 'mangadex', ...r} : null)
      ),
      withClientTimeout(fetchBackendChapters(), 6000, null),
    ];

    if (Capacitor.isNativePlatform()) {
      tasks.push(
        withClientTimeout(
          tryClientAsuraChapters(candidates).catch(() => emptyRes),
          5800,
          emptyRes
        ).then((r) => (r.chapters.length > 0 ? {source: 'extension', ...r} : null)),
        withClientTimeout(
          tryClientWeebCentralChapters(candidates).catch(() => emptyRes),
          5800,
          emptyRes
        ).then((r) => (r.chapters.length > 0 ? {source: 'weebcentral', ...r} : null)),
        withClientTimeout(
          tryClientMangaPillChapters(candidates).catch(() => emptyRes),
          5800,
          emptyRes
        ).then((r) => (r.chapters.length > 0 ? {source: 'mangapill', ...r} : null))
      );
    }

    const valid = await raceMangaSources(tasks, 450);
    if (valid.length > 0) {
      const winner = pickBest(valid);
      const result = {
        chapters: winner.chapters,
        fallbackExternalUrl: winner.fallbackExternalUrl || searchUrl,
        source: winner.source,
      };
      writeCachedChapters(cacheKey, {ts: Date.now(), ...result}, title);
      return result;
    }
  } else if (isMangaDex) {
    const valid = await raceMangaSources<ResolvedSourceResult>(
      [
        tryClientMangaDexChapters(candidates)
          .catch(() => emptyRes)
          .then((md) =>
            md.chapters.length > 0
              ? {chapters: md.chapters, fallbackExternalUrl: md.fallbackExternalUrl || searchUrl, source: 'mangadex' as const}
              : null
          ),
        fetchBackendChapters(),
      ],
      350
    );
    if (valid.length > 0) {
      const winner = pickBest(valid);
      writeCachedChapters(cacheKey, {ts: Date.now(), ...winner}, title);
      return winner;
    }
  } else if (isComicK) {
    const valid = await raceMangaSources<ResolvedSourceResult>(
      [
        tryClientComicKChapters(candidates)
          .catch(() => emptyRes)
          .then((ck) =>
            ck.chapters.length > 0
              ? {chapters: ck.chapters, fallbackExternalUrl: ck.fallbackExternalUrl || searchUrl, source: 'comick' as const}
              : null
          ),
        fetchBackendChapters(),
      ],
      350
    );
    if (valid.length > 0) {
      const winner = pickBest(valid);
      writeCachedChapters(cacheKey, {ts: Date.now(), ...winner}, title);
      return winner;
    }
  } else if (isWeebCentral) {
    const valid = await raceMangaSources<ResolvedSourceResult>(
      [
        tryClientWeebCentralChapters(candidates)
          .catch(() => emptyRes)
          .then((wc) =>
            wc.chapters.length > 0
              ? {chapters: wc.chapters, fallbackExternalUrl: wc.fallbackExternalUrl || searchUrl, source: 'weebcentral' as const}
              : null
          ),
        fetchBackendChapters(),
      ],
      350
    );
    if (valid.length > 0) {
      const winner = pickBest(valid);
      writeCachedChapters(cacheKey, {ts: Date.now(), ...winner}, title);
      return winner;
    }
  } else if (isMangaPill) {
    const valid = await raceMangaSources<ResolvedSourceResult>(
      [
        tryClientMangaPillChapters(candidates)
          .catch(() => emptyRes)
          .then((mp) =>
            mp.chapters.length > 0
              ? {chapters: mp.chapters, fallbackExternalUrl: mp.fallbackExternalUrl || searchUrl, source: 'mangapill' as const}
              : null
          ),
        fetchBackendChapters(),
      ],
      350
    );
    if (valid.length > 0) {
      const winner = pickBest(valid);
      writeCachedChapters(cacheKey, {ts: Date.now(), ...winner}, title);
      return winner;
    }
  } else {
    const valid = await raceMangaSources<ResolvedSourceResult>(
      [
        (isAsura ? tryClientAsuraChapters(candidates).catch(() => emptyRes) : Promise.resolve(emptyRes)).then(
          (r) => (r.chapters.length > 0 ? {chapters: r.chapters, fallbackExternalUrl: r.fallbackExternalUrl || searchUrl, source: 'extension' as const} : null)
        ),
        fetchBackendChapters(),
        tryClientMangaDexChapters(candidates)
          .catch(() => emptyRes)
          .then((r) => (r.chapters.length > 0 ? {chapters: r.chapters, fallbackExternalUrl: r.fallbackExternalUrl || searchUrl, source: 'mangadex' as const} : null)),
        tryClientComicKChapters(candidates)
          .catch(() => emptyRes)
          .then((r) => (r.chapters.length > 0 ? {chapters: r.chapters, fallbackExternalUrl: r.fallbackExternalUrl || searchUrl, source: 'comick' as const} : null)),
      ],
      450
    );
    if (valid.length > 0) {
      const winner = pickBest(valid);
      writeCachedChapters(cacheKey, {ts: Date.now(), ...winner}, title);
      return winner;
    }
  }

  return {
    chapters: [],
    fallbackExternalUrl:
      sourceMode === 'comick_only'
        ? `https://comick.io/search?q=${encodeURIComponent(title)}`
        : sourceMode === 'weebcentral_only'
        ? `https://weebcentral.com/search?text=${encodeURIComponent(title)}`
        : sourceMode === 'mangapill_only'
        ? `https://mangapill.com/search?q=${encodeURIComponent(title)}`
        : searchUrl,
    source: isMangaDex ? 'mangadex' : isComicK ? 'comick' : isWeebCentral ? 'weebcentral' : isMangaPill ? 'mangapill' : 'extension',
  };
}

export async function fetchMangaPages(
  chapter: MangaChapter,
  dataSaver: boolean,
  anilistId?: number
): Promise<{
  pages: MangaPage[];
  fallbackExternalUrl: string;
  cleanup?: () => void;
}> {
  if (anilistId) {
    const offlineRec = await getOfflineChapter(anilistId, chapter.id);
    if (offlineRec && offlineRec.pages.length > 0) {
      const converted = offlineRecordToMangaPages(offlineRec);
      return {
        pages: converted.pages,
        fallbackExternalUrl: chapter.url,
        cleanup: converted.cleanup,
      };
    }
  }

  if (chapter.source === 'offline') {
    return {
      pages: [],
      fallbackExternalUrl: chapter.url,
    };
  }

  const pageCacheKey = `${chapter.source}__${chapter.id}__${dataSaver ? 'ds' : 'hd'}`;
  const memPages = pagesMemCache.get(pageCacheKey);
  if (memPages && Date.now() - memPages.ts < CHAPTER_CACHE_TTL_MS && memPages.pages.length > 0) {
    return {
      pages: memPages.pages,
      fallbackExternalUrl: memPages.fallbackExternalUrl,
    };
  }

  if (chapter.source === 'suwayomi' && chapter.suwayomiChapterId) {
    try {
      const pages = await fetchSuwayomiChapterPages(chapter.suwayomiChapterId);
      if (pages.length > 0) {
        pagesMemCache.set(pageCacheKey, {ts: Date.now(), pages, fallbackExternalUrl: chapter.url});
        return {pages, fallbackExternalUrl: chapter.url};
      }
    } catch {
      // fall through
    }
  }

  // Client-direct FIRST for MangaDex (no waiting on offline backend!)
  if (chapter.source === 'mangadex') {
    const json = await clientHttpGetJson<{
      baseUrl?: string;
      chapter?: {hash?: string; data?: string[]; dataSaver?: string[]};
    }>(`https://api.mangadex.org/at-home/server/${chapter.id}`, {timeoutMs: 9000});

    const base = json?.baseUrl || '';
    const hash = json?.chapter?.hash || '';
    const files = dataSaver
      ? json?.chapter?.dataSaver ?? json?.chapter?.data ?? []
      : json?.chapter?.data ?? [];
    const folder = dataSaver && json?.chapter?.dataSaver?.length ? 'data-saver' : 'data';
    const pages = files.map((file, idx) => {
      const url = `${base}/${folder}/${hash}/${file}`;
      return {
        index: idx + 1,
        imageUrl: url,
        rawUrl: url,
      };
    });
    if (pages.length > 0) {
      pagesMemCache.set(pageCacheKey, {ts: Date.now(), pages, fallbackExternalUrl: chapter.url});
      return {
        pages,
        fallbackExternalUrl: chapter.url,
      };
    }
  }

  // Client-direct FIRST for ComicK
  if (chapter.source === 'comick' && chapter.id) {
    for (const host of ['https://api.comick.fun', 'https://api.comick.io']) {
      const ckJson = await clientHttpGetJson<{
        chapter?: {md_images?: {b2key?: string}[]};
      }>(`${host}/chapter/${encodeURIComponent(chapter.id)}`, {timeoutMs: 8000});
      const imgs = (ckJson?.chapter?.md_images ?? [])
        .filter((img) => Boolean(img.b2key))
        .map((img, idx) => {
          const url = `https://meo.comick.pictures/${img.b2key}`;
          return {
            index: idx + 1,
            imageUrl: url,
            rawUrl: url,
          };
        });
      if (imgs.length > 0) {
        pagesMemCache.set(pageCacheKey, {ts: Date.now(), pages: imgs, fallbackExternalUrl: chapter.url});
        return {
          pages: imgs,
          fallbackExternalUrl: chapter.url,
        };
      }
    }
  }

  // Native Android CapacitorHttp direct HTML page extraction for WeebCentral, MangaPill & Asura/third-party sites
  if (
    Capacitor.isNativePlatform() &&
    /^https?:\/\//i.test(chapter.url) &&
    (chapter.source === 'weebcentral' ||
      chapter.source === 'mangapill' ||
      chapter.source === 'extension')
  ) {
    let referer = '';
    try {
      referer = `${new URL(chapter.url).origin}/`;
    } catch {
      referer = '';
    }
    const targetUrl =
      chapter.source === 'weebcentral'
        ? `${chapter.url.replace(/\/+$/, '')}/images?is_prev=False&current_page=1&reading_style=long_strip`
        : chapter.url;
    const html = await clientHttpGetText(targetUrl, {
      headers: referer ? {Referer: referer} : undefined,
      timeoutMs: 8500,
    });
    if (html) {
      const nativePages = extractClientImagesFromHtml(html, chapter.url);
      if (nativePages.length > 0) {
        pagesMemCache.set(pageCacheKey, {
          ts: Date.now(),
          pages: nativePages,
          fallbackExternalUrl: chapter.url,
        });
        return {
          pages: nativePages,
          fallbackExternalUrl: chapter.url,
        };
      }
    }
  }

  // Backend proxy fallback (for browser CORS on HTML scrapers when server is online)
  try {
    const res = await fetch(apiUrl('/api/manga/pages'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        source: chapter.source,
        chapterId: chapter.id,
        chapterUrl: chapter.url,
        dataSaver,
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        ok?: boolean;
        pages?: {index: number; imageUrl: string; rawUrl?: string}[];
        referer?: string;
        fallbackExternalUrl?: string;
      };
      if (json.ok && (json.pages?.length ?? 0) > 0) {
        const referer = json.referer || '';
        const shouldProxy = chapter.source !== 'mangadex';
        const pages: MangaPage[] = (json.pages ?? []).map((p) => {
          const raw = p.rawUrl || p.imageUrl;
          const proxied = apiUrl(
            `/api/manga/image-proxy?url=${encodeURIComponent(raw)}${
              referer ? `&referer=${encodeURIComponent(referer)}` : ''
            }`
          );
          return {
            index: p.index,
            rawUrl: raw,
            imageUrl: shouldProxy ? proxied : p.imageUrl,
          };
        });
        const fbUrl = json.fallbackExternalUrl || chapter.url;
        pagesMemCache.set(pageCacheKey, {ts: Date.now(), pages, fallbackExternalUrl: fbUrl});
        return {
          pages,
          fallbackExternalUrl: fbUrl,
        };
      }
    }
  } catch {
    // ignore backend error
  }

  return {
    pages: [],
    fallbackExternalUrl: chapter.url,
  };
}

function guessImageMimeFromUrl(url: string, headerType?: string): string {
  const cleanHeader = (headerType || '').split(';')[0].trim().toLowerCase();
  if (cleanHeader.startsWith('image/')) return cleanHeader;
  const lower = url.toLowerCase();
  if (lower.includes('.webp')) return 'image/webp';
  if (lower.includes('.png')) return 'image/png';
  if (lower.includes('.avif')) return 'image/avif';
  if (lower.includes('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function blobToDataUri(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(typeof reader.result === 'string' ? reader.result : null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    } catch {
      resolve(null);
    }
  });
}

export async function resolveMangaImageWithReferer(
  rawUrl: string,
  chapterUrl?: string
): Promise<string | null> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  const isProxyOrSuwayomiRelative =
    trimmed.startsWith('/') ||
    trimmed.includes('/api/manga/image-proxy') ||
    trimmed.includes('/api/suwayomi/image');

  if (!isProxyOrSuwayomiRelative && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  let refererOrigin = '';
  try {
    refererOrigin = chapterUrl && /^https?:\/\//i.test(chapterUrl)
      ? `${new URL(chapterUrl).origin}/`
      : /^https?:\/\//i.test(trimmed)
      ? `${new URL(trimmed).origin}/`
      : '';
  } catch {
    refererOrigin = '';
  }

  if (Capacitor.isNativePlatform() && /^https?:\/\//i.test(trimmed) && !trimmed.includes('/api/')) {
    try {
      const resp = await CapacitorHttp.get({
        url: trimmed,
        headers: {
          ...(refererOrigin ? {Referer: refererOrigin} : {}),
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        responseType: 'blob',
        connectTimeout: 10000,
        readTimeout: 10000,
      });
      if (resp.status >= 200 && resp.status < 300 && typeof resp.data === 'string' && resp.data.length > 0) {
        if (resp.data.startsWith('data:')) return resp.data;
        const headerType =
          resp.headers?.['Content-Type'] || resp.headers?.['content-type'] || '';
        const mime = guessImageMimeFromUrl(trimmed, headerType);
        return `data:${mime};base64,${resp.data}`;
      }
    } catch {
      // Fall through to proxy check below if configured
    }
  }

  if (hasConfiguredCloudBackend()) {
    const baseOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://ryuxy.app';
    let apiOrigin = baseOrigin;
    try {
      apiOrigin = new URL(apiUrl('/api/health'), baseOrigin).origin;
    } catch {
      apiOrigin = baseOrigin;
    }

    let proxyUrl = '';
    if (trimmed.startsWith('/api/manga/image-proxy') || trimmed.startsWith('/api/suwayomi/image')) {
      proxyUrl = apiUrl(trimmed);
    } else if (/^https?:\/\//i.test(trimmed)) {
      let parsedInputOrigin = '';
      try {
        parsedInputOrigin = new URL(trimmed).origin;
      } catch {
        parsedInputOrigin = '';
      }
      if (
        parsedInputOrigin === apiOrigin &&
        (trimmed.includes('/api/manga/image-proxy') || trimmed.includes('/api/suwayomi/image'))
      ) {
        proxyUrl = trimmed;
      } else {
        proxyUrl = apiUrl(
          `/api/manga/image-proxy?url=${encodeURIComponent(trimmed)}${
            refererOrigin ? `&referer=${encodeURIComponent(refererOrigin)}` : ''
          }`
        );
      }
    } else if (trimmed.startsWith('/')) {
      proxyUrl = apiUrl(`/api/suwayomi/image?path=${encodeURIComponent(trimmed)}`);
    }

    if (proxyUrl) {
      try {
        let isVerifiedApiOrigin = false;
        try {
          isVerifiedApiOrigin = new URL(proxyUrl, baseOrigin).origin === apiOrigin;
        } catch {
          isVerifiedApiOrigin = false;
        }
        const token = isVerifiedApiOrigin ? await getFirebaseIdToken() : null;
        const res = await fetch(proxyUrl, {
          headers: token ? {Authorization: `Bearer ${token}`} : undefined,
          signal: AbortSignal.timeout(12000),
        });
        if (res.ok) {
          const blob = await res.blob();
          const dataUri = await blobToDataUri(blob);
          if (dataUri) return dataUri;
        }
      } catch {
        // ignore proxy fetch error
      }
    }
  }

  return null;
}

export function prefetchMangaPages(
  chapter: MangaChapter | undefined,
  dataSaver: boolean,
  anilistId?: number
): void {
  if (!chapter) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  void fetchMangaPages(chapter, dataSaver, anilistId)
    .then((res) => {
      if (dataSaver || res.pages.length === 0 || typeof Image === 'undefined') {
        res.cleanup?.();
        return;
      }
      const targets = res.pages.slice(0, 3);
      let settledCount = 0;
      let cleanedUp = false;
      const runCleanup = () => {
        if (cleanedUp) return;
        cleanedUp = true;
        res.cleanup?.();
      };
      const safetyTimer = setTimeout(runCleanup, 15000);
      const onDone = () => {
        settledCount += 1;
        if (settledCount >= targets.length) {
          clearTimeout(safetyTimer);
          runCleanup();
        }
      };
      targets.forEach((p) => {
        const img = new Image();
        img.onload = onDone;
        img.onerror = onDone;
        img.src = p.imageUrl;
      });
    })
    .catch(() => {
      // silent prefetch failure
    });
}

const liveChapterCountMemCache = new Map<string, {ts: number; count: number}>();
const LIVE_CHAPTER_CACHE_TTL_MS = 1000 * 60 * 15;

export async function fetchLiveReleasedChapterCount(
  titles: (string | null | undefined)[],
  malId?: number | null,
  signal?: AbortSignal
): Promise<number | null> {
  const cleanTitles = Array.from(
    new Set(titles.map((t) => (t || '').trim()).filter((t) => t.length >= 2))
  ).slice(0, 3);
  if (cleanTitles.length === 0 && !malId) return null;

  const cacheKey = `${malId ?? 0}::${cleanTitles[0]?.toLowerCase() ?? ''}`;
  const cached = liveChapterCountMemCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < LIVE_CHAPTER_CACHE_TTL_MS) {
    return cached.count;
  }

  let bestCount = 0;
  const acceptCount = (n?: number | string | null) => {
    const parsed = typeof n === 'number' ? n : typeof n === 'string' ? parseFloat(n) : NaN;
    if (Number.isFinite(parsed) && parsed > bestCount && parsed < 20000) {
      bestCount = Math.floor(parsed);
    }
  };

  const jikanPromise =
    typeof malId === 'number' && malId > 0
      ? jikanFetchJson<{data?: {chapters?: number | null}}>(`/manga/${malId}`, {
          signal,
          cacheKey: `manga_count_${malId}`,
        })
          .then((res) => {
            acceptCount(res?.data?.chapters);
          })
          .catch(() => undefined)
      : Promise.resolve();

  const mdPromise = (async () => {
    for (const candidateTitle of cleanTitles.slice(0, 2)) {
      if (signal?.aborted) return;
      const sJson = await clientHttpGetJson<{
        data?: {
          id: string;
          attributes?: {
            title?: Record<string, string>;
            altTitles?: Record<string, string>[];
            lastChapter?: string | null;
          };
        }[];
      }>(
        `https://api.mangadex.org/manga?title=${encodeURIComponent(
          candidateTitle
        )}&limit=6&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&order[relevance]=desc`,
        {timeoutMs: 4500}
      );
      const ranked = (sJson?.data ?? [])
        .map((entry) => {
          const names = [
            ...Object.values(entry.attributes?.title ?? {}),
            ...(entry.attributes?.altTitles ?? []).flatMap((m) => Object.values(m ?? {})),
          ];
          return {
            entry,
            score: scoreMangaTitleMatch(cleanTitles, names),
          };
        })
        .filter((x) => x.score >= 0.72)
        .sort((a, b) => b.score - a.score);

      const top = ranked[0]?.entry;
      if (!top?.id) continue;
      acceptCount(top.attributes?.lastChapter);

      const latestFeed = await clientHttpGetJson<{
        data?: {attributes?: {chapter?: string | null}}[];
      }>(
        `https://api.mangadex.org/manga/${top.id}/feed?translatedLanguage[]=en&limit=1&order[chapter]=desc`,
        {timeoutMs: 4500}
      );
      acceptCount(latestFeed?.data?.[0]?.attributes?.chapter);
      if (bestCount > 0) break;
    }
  })().catch(() => undefined);

  await Promise.all([jikanPromise, mdPromise]);

  if (bestCount > 0) {
    liveChapterCountMemCache.set(cacheKey, {ts: Date.now(), count: bestCount});
    return bestCount;
  }
  return null;
}

