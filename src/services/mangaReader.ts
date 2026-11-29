import {Browser} from '@capacitor/browser';
import {Capacitor} from '@capacitor/core';
import {apiUrl} from './appMeta';
import {
  MangaChapter,
  MangaExtension,
  MangaPage,
  MangaReaderSettings,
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

export async function fetchMangaChapters(
  title: string,
  extension?: MangaExtension | null
): Promise<{
  chapters: MangaChapter[];
  fallbackExternalUrl: string;
  source: 'mangadex' | 'extension';
}> {
  const extName = extension?.name || 'MangaDex';
  const searchUrl = extension
    ? formatExtensionSearchUrl(extension.urlTemplate, title)
    : `https://mangadex.org/titles?q=${encodeURIComponent(title)}`;

  try {
    const res = await fetch(apiUrl('/api/manga/chapters'), {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        title,
        searchUrl,
        extensionName: extName,
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        ok?: boolean;
        source?: 'mangadex' | 'extension';
        fallbackExternalUrl?: string;
        chapters?: {
          id: string;
          chapterNumber: string;
          label: string;
          url: string;
          pagesCount?: number;
          scanlationGroup?: string;
          publishedAt?: string;
          source?: 'mangadex' | 'extension';
        }[];
      };
      if (json.ok) {
        const chapters: MangaChapter[] = (json.chapters ?? []).map((c) => ({
          id: c.id,
          chapterNumber: c.chapterNumber,
          numericChapter: parseNumericChapter(c.chapterNumber),
          label: c.label,
          url: c.url,
          pagesCount: c.pagesCount,
          scanlationGroup: c.scanlationGroup,
          publishedAt: c.publishedAt,
          source: c.source || json.source || 'mangadex',
        }));
        return {
          chapters,
          fallbackExternalUrl: json.fallbackExternalUrl || searchUrl,
          source: json.source || 'mangadex',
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
    try {
      const sResp = await fetch(
        `https://api.mangadex.org/manga?title=${encodeURIComponent(
          title
        )}&limit=3&contentRating[]=safe&contentRating[]=suggestive&order[relevance]=desc`
      );
      if (sResp.ok) {
        const sJson = (await sResp.json()) as {data?: {id: string}[]};
        const firstId = sJson.data?.[0]?.id;
        if (firstId) {
          const fResp = await fetch(
            `https://api.mangadex.org/manga/${firstId}/feed?translatedLanguage[]=en&order[chapter]=asc&limit=120`
          );
          if (fResp.ok) {
            const fJson = (await fResp.json()) as {
              data?: {
                id: string;
                attributes?: {
                  chapter?: string | null;
                  title?: string | null;
                  pages?: number;
                  externalUrl?: string | null;
                  publishAt?: string;
                };
              }[];
            };
            const seen = new Set<string>();
            const chapters: MangaChapter[] = (fJson.data ?? [])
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
                  source: 'mangadex',
                };
              });
            return {
              chapters,
              fallbackExternalUrl: `https://mangadex.org/title/${firstId}`,
              source: 'mangadex',
            };
          }
        }
      }
    } catch {
      // ignore direct client fallback failure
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
      signal: AbortSignal.timeout(14000),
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
        const pages: MangaPage[] = (json.pages ?? []).map((p) => ({
          index: p.index,
          rawUrl: p.rawUrl || p.imageUrl,
          imageUrl:
            chapter.source === 'extension' && referer
              ? apiUrl(
                  `/api/manga/image-proxy?url=${encodeURIComponent(p.imageUrl)}&referer=${encodeURIComponent(
                    referer
                  )}`
                )
              : p.imageUrl,
        }));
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
          pages: files.map((file, idx) => ({
            index: idx + 1,
            imageUrl: `${base}/${folder}/${hash}/${file}`,
          })),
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
