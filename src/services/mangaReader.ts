import {Browser} from '@capacitor/browser';
import {Capacitor} from '@capacitor/core';
import {apiUrl} from './appMeta';
import {idbCacheGet, idbCacheSet} from './idbCache';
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
  const encoded = encodeURIComponent(query.trim());
  if (template.includes('{query}')) {
    return template.replace(/\{query\}/g, encoded);
  }
  return `${template}${template.includes('?') ? '&' : '?'}q=${encoded}`;
}

export async function openExternalReaderUrl(url: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Browser.open({
      url,
      toolbarColor: '#090A0F',
      presentationStyle: 'fullscreen',
    });
    return;
  }
  const a = document.createElement('a');
  a.href = url;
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

function matchesStrictMangaTitle(queries: string[], candidates: string[]): boolean {
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  for (const rawQ of queries) {
    const q = norm(rawQ);
    if (!q) continue;
    const qAll = q.split(' ').filter(Boolean);
    const qMeaning = qAll.filter((t) => t.length >= 2 && !CLIENT_TITLE_STOPWORDS.has(t));
    const qTokens = qMeaning.length > 0 ? qMeaning : qAll;

    for (const rawC of candidates) {
      const c = norm(rawC);
      if (!c) continue;
      if (q === c || (q.length >= 4 && c.startsWith(`${q} `))) return true;
      const cAll = c.split(' ').filter(Boolean);
      const cMeaning = cAll.filter((t) => t.length >= 2 && !CLIENT_TITLE_STOPWORDS.has(t));
      const cSet = new Set(cMeaning.length > 0 ? cMeaning : cAll);
      const hits = qTokens.filter((t) => cSet.has(t)).length;
      if (qTokens.length <= 2 ? hits === qTokens.length : hits / qTokens.length >= 0.75) {
        return true;
      }
    }
  }
  return false;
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
const MAX_CHAPTER_MEM_ENTRIES = 40;
const chaptersMemCache = new Map<string, ChapterCacheEntry>();
const pagesMemCache = new Map<string, {ts: number; pages: MangaPage[]; fallbackExternalUrl: string}>();

function setChaptersMemCache(key: string, entry: ChapterCacheEntry): void {
  if (chaptersMemCache.has(key)) chaptersMemCache.delete(key);
  chaptersMemCache.set(key, entry);
  if (chaptersMemCache.size > MAX_CHAPTER_MEM_ENTRIES) {
    const oldest = chaptersMemCache.keys().next().value;
    if (oldest !== undefined) chaptersMemCache.delete(oldest);
  }
}

function makeChapterCacheKey(title: string, sourceMode: string, extId?: string): string {
  return `${title.trim().toLowerCase()}__${sourceMode}__${extId || ''}`.slice(0, 180);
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

function writeCachedChapters(key: string, entry: ChapterCacheEntry): void {
  if (entry.chapters.length === 0) return;
  setChaptersMemCache(key, entry);
  void idbCacheSet('manga_chapters', key, entry, {
    maxBytes: 450_000,
    maxEntries: 80,
  });
}

function withClientTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

async function tryClientMangaDexChapters(
  candidates: string[]
): Promise<{chapters: MangaChapter[]; fallbackExternalUrl: string}> {
  const deadline = Date.now() + 4000;
  const sig = () => AbortSignal.timeout(Math.max(400, deadline - Date.now()));

  for (const candidateTitle of candidates.slice(0, 2)) {
    if (Date.now() >= deadline - 300) break;
    try {
      const sResp = await fetch(
        `https://api.mangadex.org/manga?title=${encodeURIComponent(
          candidateTitle
        )}&limit=6&contentRating[]=safe&contentRating[]=suggestive&order[relevance]=desc`,
        {signal: sig()}
      );
      if (!sResp.ok) continue;
      const sJson = (await sResp.json()) as {
        data?: {
          id: string;
          attributes?: {
            title?: Record<string, string>;
            altTitles?: Record<string, string>[];
          };
        }[];
      };
      const matchedEntries = (sJson.data ?? []).filter((entry) => {
        const names = [
          ...Object.values(entry.attributes?.title ?? {}),
          ...(entry.attributes?.altTitles ?? []).flatMap((m) => Object.values(m ?? {})),
        ];
        return matchesStrictMangaTitle([candidateTitle, ...candidates], names);
      });

      for (const entry of matchedEntries.slice(0, 2)) {
        const firstId = entry?.id;
        if (!firstId || Date.now() >= deadline - 300) continue;

        type RawFeedItem = {
          id: string;
          attributes?: {
            chapter?: string | null;
            title?: string | null;
            pages?: number;
            externalUrl?: string | null;
            publishAt?: string;
          };
        };
        const pageLimit = 100;
        const firstResp = await fetch(
          `https://api.mangadex.org/manga/${firstId}/feed?translatedLanguage[]=en&order[chapter]=asc&limit=${pageLimit}&offset=0`,
          {signal: sig()}
        );
        if (!firstResp.ok) continue;
        const firstJson = (await firstResp.json()) as {data?: RawFeedItem[]; total?: number};
        const allItems: RawFeedItem[] = [...(firstJson.data ?? [])];
        const total = Math.min(2000, typeof firstJson.total === 'number' ? firstJson.total : allItems.length);

        const extraOffsets: number[] = [];
        for (let off = pageLimit; off < total; off += pageLimit) {
          extraOffsets.push(off);
        }
        if (extraOffsets.length > 0 && Date.now() < deadline - 400) {
          const batchResults = await Promise.allSettled(
            extraOffsets.map(async (off) => {
              const r = await fetch(
                `https://api.mangadex.org/manga/${firstId}/feed?translatedLanguage[]=en&order[chapter]=asc&limit=${pageLimit}&offset=${off}`,
                {signal: sig()}
              );
              if (!r.ok) return [] as RawFeedItem[];
              const j = (await r.json()) as {data?: RawFeedItem[]};
              return j.data ?? [];
            })
          );
          for (const res of batchResults) {
            if (res.status === 'fulfilled') allItems.push(...res.value);
          }
        }

        const seen = new Set<string>();
        const chapters: MangaChapter[] = allItems
          .filter((c) => (c.attributes?.pages ?? 0) > 0 && !c.attributes?.externalUrl)
          .filter((c) => {
            const key = c.attributes?.chapter || c.id;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .map((c) => {
            const chNum = c.attributes?.chapter || 'Oneshot';
            const chTitle = c.attributes?.title ? ` — ${c.attributes.title}` : '';
            return {
              id: c.id,
              chapterNumber: chNum,
              numericChapter: parseNumericChapter(chNum),
              label: `Chapter ${chNum}${chTitle}`,
              url: `https://mangadex.org/chapter/${c.id}`,
              pagesCount: c.attributes?.pages ?? 0,
              scanlationGroup: 'MangaDex',
              publishedAt: c.attributes?.publishAt,
              source: 'mangadex' as const,
            };
          })
          .sort((a, b) => {
            if (a.numericChapter !== null && b.numericChapter !== null) {
              return a.numericChapter - b.numericChapter;
            }
            return a.chapterNumber.localeCompare(b.chapterNumber);
          });

        if (chapters.length > 0) {
          return {
            chapters,
            fallbackExternalUrl: `https://mangadex.org/title/${firstId}`,
          };
        }
      }
    } catch {
      // try next candidate
    }
  }
  return {chapters: [], fallbackExternalUrl: ''};
}

async function tryClientComicKChapters(
  candidates: string[]
): Promise<{chapters: MangaChapter[]; fallbackExternalUrl: string}> {
  const deadline = Date.now() + 4000;
  const sig = () => AbortSignal.timeout(Math.max(400, deadline - Date.now()));
  const hosts = ['https://api.comick.fun', 'https://api.comick.io'];
  for (const qTitle of candidates.slice(0, 2)) {
    for (const host of hosts) {
      if (Date.now() >= deadline - 300) break;
      try {
        const sResp = await fetch(
          `${host}/v1.0/search?q=${encodeURIComponent(qTitle)}&limit=6&t=false`,
          {signal: sig()}
        );
        if (!sResp.ok) continue;
        const rows = (await sResp.json()) as {
          hid?: string;
          slug?: string;
          title?: string;
          md_titles?: {title?: string}[];
        }[];
        const matched = (Array.isArray(rows) ? rows : []).filter((r) => {
          if (!r.hid) return false;
          const names = [r.title || '', ...(r.md_titles ?? []).map((t) => t.title || '')];
          return matchesStrictMangaTitle([qTitle, ...candidates], names);
        });

        for (const comic of matched.slice(0, 2)) {
          if (!comic.hid || Date.now() >= deadline - 300) continue;
          type CkRow = {
            hid?: string;
            chap?: string | null;
            title?: string | null;
            group_name?: string[] | null;
            created_at?: string;
          };
          const firstResp = await fetch(
            `${host}/comic/${encodeURIComponent(comic.hid)}/chapters?lang=en&limit=300&page=1`,
            {signal: sig()}
          );
          if (!firstResp.ok) continue;
          const firstJson = (await firstResp.json()) as {chapters?: CkRow[]};
          const allRows: CkRow[] = [...(firstJson.chapters ?? [])];
          if ((firstJson.chapters ?? []).length >= 300 && Date.now() < deadline - 400) {
            const extraPages = await Promise.allSettled(
              [2, 3, 4, 5, 6].map(async (pg) => {
                const r = await fetch(
                  `${host}/comic/${encodeURIComponent(comic.hid!)}/chapters?lang=en&limit=300&page=${pg}`,
                  {signal: sig()}
                );
                if (!r.ok) return [] as CkRow[];
                const j = (await r.json()) as {chapters?: CkRow[]};
                return j.chapters ?? [];
              })
            );
            for (const res of extraPages) {
              if (res.status === 'fulfilled') allRows.push(...res.value);
            }
          }

          const collected: MangaChapter[] = [];
          const seenChap = new Set<string>();
          for (const row of allRows) {
            if (!row.hid) continue;
            const chNum = (row.chap ?? 'Oneshot').toString().trim() || 'Oneshot';
            if (seenChap.has(chNum)) continue;
            seenChap.add(chNum);
            const titleSuffix = row.title ? ` — ${row.title}` : '';
            collected.push({
              id: row.hid,
              chapterNumber: chNum,
              numericChapter: parseNumericChapter(chNum),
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

          if (collected.length > 0) {
            collected.sort((a, b) => {
              if (a.numericChapter !== null && b.numericChapter !== null) {
                return a.numericChapter - b.numericChapter;
              }
              return a.chapterNumber.localeCompare(b.chapterNumber);
            });
            return {
              chapters: collected,
              fallbackExternalUrl: `https://comick.io/comic/${comic.slug || comic.hid}`,
            };
          }
        }
      } catch {
        // try next host
      }
    }
  }
  return {chapters: [], fallbackExternalUrl: ''};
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

  try {
    const res = await fetch(apiUrl('/api/manga/sources-check'), {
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
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const json = (await res.json()) as {ok?: boolean; availability?: Record<string, boolean>};
      if (json.ok && json.availability) {
        availabilityCache.set(cacheKey, json.availability);
        return json.availability;
      }
    }
  } catch {
    // Fallback client-side probe for MangaDex & ComicK
  }

  const candidates = Array.from(
    new Set([cleanTitle, ...(options?.altTitles ?? [])].map((t) => t.trim()).filter(Boolean))
  ).slice(0, 2);

  const [mdRes, ckRes] = await Promise.all([
    tryClientMangaDexChapters(candidates).catch(() => ({chapters: []})),
    tryClientComicKChapters(candidates).catch(() => ({chapters: []})),
  ]);

  const fallbackMap: Record<string, boolean> = {
    mangadex: mdRes.chapters.length > 0,
    comick: ckRes.chapters.length > 0,
    weebcentral: true,
  };
  for (const ext of extensions) {
    const idLower = `${ext.id} ${ext.name} ${ext.urlTemplate}`.toLowerCase();
    if (idLower.includes('mangadex')) fallbackMap[ext.id] = mdRes.chapters.length > 0;
    else if (idLower.includes('comick')) fallbackMap[ext.id] = ckRes.chapters.length > 0;
    else fallbackMap[ext.id] = true;
  }
  availabilityCache.set(cacheKey, fallbackMap);
  return fallbackMap;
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

  try {
    const res = await fetch(apiUrl('/api/manga/chapters'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        title,
        altTitles: options?.altTitles ?? [],
        searchUrl,
        extensionName: sourceMode === 'mangadex_only' ? 'mangadex_only' : extName,
        sourceMode,
        countryOfOrigin: options?.countryOfOrigin ?? '',
        mediaFormat: options?.mediaFormat ?? '',
      }),
      signal: AbortSignal.timeout(6500),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        ok?: boolean;
        source?: MangaChapterSource;
        fallbackExternalUrl?: string;
        chapters?: {
          id: string;
          chapterNumber: string;
          label: string;
          url: string;
          pagesCount?: number;
          scanlationGroup?: string;
          publishedAt?: string;
          source?: MangaChapterSource;
        }[];
      };
      if (json.ok) {
        const resolvedSource = json.source || 'mangadex';
        const chapters: MangaChapter[] = (json.chapters ?? []).map((c) => ({
          id: c.id,
          chapterNumber: c.chapterNumber,
          numericChapter: parseNumericChapter(c.chapterNumber),
          label: c.label,
          url: c.url,
          pagesCount: c.pagesCount,
          scanlationGroup: c.scanlationGroup,
          publishedAt: c.publishedAt,
          source: c.source || resolvedSource,
        }));
        if (chapters.length > 0 || sourceMode === 'extension') {
          const result = {
            chapters,
            fallbackExternalUrl: json.fallbackExternalUrl || searchUrl,
            source: resolvedSource,
          };
          writeCachedChapters(cacheKey, {ts: Date.now(), ...result});
          return result;
        }
      }
    }
  } catch {
    // Fall back to direct MangaDex & ComicK public APIs below
  }

  const candidates = Array.from(
    new Set([title, ...(options?.altTitles ?? [])].map((t) => t.trim()).filter(Boolean))
  ).slice(0, 3);

  const isMangaDex =
    sourceMode === 'mangadex_only' ||
    (!extension && sourceMode === 'auto') ||
    extName.toLowerCase().includes('mangadex') ||
    searchUrl.toLowerCase().includes('mangadex.org');
  const isComicK =
    sourceMode === 'comick_only' ||
    (Boolean(extension) &&
      (extName.toLowerCase().includes('comick') || searchUrl.toLowerCase().includes('comick.')));

  if (sourceMode === 'auto') {
    const emptyRes = {chapters: [] as MangaChapter[], fallbackExternalUrl: ''};
    const [mdRes, ckRes] = await Promise.all([
      withClientTimeout(tryClientMangaDexChapters(candidates).catch(() => emptyRes), 4000, emptyRes),
      withClientTimeout(tryClientComicKChapters(candidates).catch(() => emptyRes), 4000, emptyRes),
    ]);
    const valid: {source: 'mangadex' | 'comick'; chapters: MangaChapter[]; fallbackExternalUrl: string}[] = [];
    if (mdRes.chapters.length > 0) {
      valid.push({source: 'mangadex', ...mdRes});
    }
    if (ckRes.chapters.length > 0) {
      valid.push({source: 'comick', ...ckRes});
    }
    if (valid.length > 0) {
      valid.sort((a, b) => b.chapters.length - a.chapters.length);
      const winner = valid[0];
      const result = {
        chapters: winner.chapters,
        fallbackExternalUrl: winner.fallbackExternalUrl || searchUrl,
        source: winner.source,
      };
      writeCachedChapters(cacheKey, {ts: Date.now(), ...result});
      return result;
    }
  } else if (isMangaDex) {
    const md = await tryClientMangaDexChapters(candidates);
    if (md.chapters.length > 0) {
      const result = {
        chapters: md.chapters,
        fallbackExternalUrl: md.fallbackExternalUrl || searchUrl,
        source: 'mangadex' as const,
      };
      writeCachedChapters(cacheKey, {ts: Date.now(), ...result});
      return result;
    }
  } else if (isComicK) {
    const ck = await tryClientComicKChapters(candidates);
    if (ck.chapters.length > 0) {
      const result = {
        chapters: ck.chapters,
        fallbackExternalUrl: ck.fallbackExternalUrl || searchUrl,
        source: 'comick' as const,
      };
      writeCachedChapters(cacheKey, {ts: Date.now(), ...result});
      return result;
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
    source: isMangaDex ? 'mangadex' : isComicK ? 'comick' : 'extension',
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
      signal: AbortSignal.timeout(8000),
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
    // Fallback to direct MangaDex / ComicK public endpoints below
  }

  if (chapter.source === 'mangadex') {
    try {
      const atHome = await fetch(`https://api.mangadex.org/at-home/server/${chapter.id}`, {
        signal: AbortSignal.timeout(9000),
      });
      if (atHome.ok) {
        const json = (await atHome.json()) as {
          baseUrl?: string;
          chapter?: {hash?: string; data?: string[]; dataSaver?: string[]};
        };
        const base = json.baseUrl || '';
        const hash = json.chapter?.hash || '';
        const files = dataSaver
          ? json.chapter?.dataSaver ?? json.chapter?.data ?? []
          : json.chapter?.data ?? [];
        const folder = dataSaver && json.chapter?.dataSaver?.length ? 'data-saver' : 'data';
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
        }
        return {
          pages,
          fallbackExternalUrl: chapter.url,
        };
      }
    } catch {
      // ignore
    }
  }

  if (chapter.source === 'comick' && chapter.id) {
    for (const host of ['https://api.comick.fun', 'https://api.comick.io']) {
      try {
        const ckResp = await fetch(`${host}/chapter/${encodeURIComponent(chapter.id)}`, {
          signal: AbortSignal.timeout(8000),
        });
        if (!ckResp.ok) continue;
        const ckJson = (await ckResp.json()) as {
          chapter?: {md_images?: {b2key?: string}[]};
        };
        const imgs = (ckJson.chapter?.md_images ?? [])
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
      } catch {
        // try next host
      }
    }
  }

  return {
    pages: [],
    fallbackExternalUrl: chapter.url,
  };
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
      if (dataSaver || res.pages.length === 0 || typeof Image === 'undefined') return;
      res.pages.slice(0, 3).forEach((p) => {
        const img = new Image();
        img.src = p.imageUrl;
      });
    })
    .catch(() => {
      // silent prefetch failure
    });
}
