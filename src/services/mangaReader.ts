import {Browser} from '@capacitor/browser';
import {Capacitor} from '@capacitor/core';
import {apiUrl} from './appMeta';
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
      .toLowerCase()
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

export type MangaChapterSource = 'mangadex' | 'comick' | 'weebcentral' | 'mangapill' | 'extension';

export async function fetchMangaChapters(
  title: string,
  extension?: MangaExtension | null,
  options?: {
    altTitles?: string[];
    sourceMode?: 'auto' | 'mangadex_only' | 'extension';
    countryOfOrigin?: CountryCode | null;
    mediaFormat?: MediaFormat | null;
  }
): Promise<{
  chapters: MangaChapter[];
  fallbackExternalUrl: string;
  source: MangaChapterSource;
}> {
  const extName = extension?.name || 'MangaDex';
  const sourceMode = options?.sourceMode || (extension ? 'extension' : 'auto');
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
      signal: AbortSignal.timeout(20000),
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
        return {
          chapters,
          fallbackExternalUrl: json.fallbackExternalUrl || searchUrl,
          source: resolvedSource,
        };
      }
    }
  } catch {
    // Fall back to direct MangaDex public API below if applicable
  }

  const isMangaDex =
    !extension ||
    extName.toLowerCase().includes('mangadex') ||
    searchUrl.toLowerCase().includes('mangadex.org');

  if (isMangaDex) {
    const candidates = Array.from(
      new Set([title, ...(options?.altTitles ?? [])].map((t) => t.trim()).filter(Boolean))
    ).slice(0, 3);

    for (const candidateTitle of candidates) {
      try {
        const sResp = await fetch(
          `https://api.mangadex.org/manga?title=${encodeURIComponent(
            candidateTitle
          )}&limit=6&contentRating[]=safe&contentRating[]=suggestive&order[relevance]=desc`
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

        for (const entry of matchedEntries.slice(0, 3)) {
          const firstId = entry?.id;
          if (!firstId) continue;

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
          const allItems: RawFeedItem[] = [];
          let offset = 0;
          const pageLimit = 100;
          let total = 100;

          while (offset < total && offset < 2500) {
            const fResp = await fetch(
              `https://api.mangadex.org/manga/${firstId}/feed?translatedLanguage[]=en&order[chapter]=asc&limit=${pageLimit}&offset=${offset}`
            );
            if (!fResp.ok) break;
            const fJson = (await fResp.json()) as {data?: RawFeedItem[]; total?: number};
            const batch = fJson.data ?? [];
            allItems.push(...batch);
            total = typeof fJson.total === 'number' ? fJson.total : offset + batch.length;
            if (batch.length < pageLimit) break;
            offset += pageLimit;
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
              source: 'mangadex',
            };
          }
        }
      } catch {
        // try next title
      }
    }
  }

  return {
    chapters: [],
    fallbackExternalUrl: searchUrl,
    source: isMangaDex ? 'mangadex' : 'extension',
  };
}

export async function fetchMangaPages(
  chapter: MangaChapter,
  dataSaver: boolean
): Promise<{
  pages: MangaPage[];
  fallbackExternalUrl: string;
}> {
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
      signal: AbortSignal.timeout(16000),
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
        return {
          pages,
          fallbackExternalUrl: json.fallbackExternalUrl || chapter.url,
        };
      }
    }
  } catch {
    // Fallback to direct MangaDex at-home call below
  }

  if (chapter.source === 'mangadex') {
    try {
      const atHome = await fetch(`https://api.mangadex.org/at-home/server/${chapter.id}`);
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
        return {
          pages: files.map((file, idx) => {
            const url = `${base}/${folder}/${hash}/${file}`;
            return {
              index: idx + 1,
              imageUrl: url,
              rawUrl: url,
            };
          }),
          fallbackExternalUrl: chapter.url,
        };
      }
    } catch {
      // ignore
    }
  }

  return {
    pages: [],
    fallbackExternalUrl: chapter.url,
  };
}
