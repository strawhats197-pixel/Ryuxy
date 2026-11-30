import {
  CountryCode,
  DirectLink,
  LanguageCategory,
  MangaExtension,
  MediaFormat,
  SearchSiteTemplate,
} from '../types/anime';

export const LANGUAGE_CATEGORY_ORDER: LanguageCategory[] = [
  'hindi_dub',
  'eng_dub',
  'sub',
  'multi',
];

export const LANGUAGE_CATEGORY_LABEL: Record<LanguageCategory, string> = {
  hindi_dub: 'Hindi Dub',
  eng_dub: 'English Dub',
  sub: 'Sub',
  multi: 'Dual / Multi-Audio',
};

export const DEFAULT_SEARCH_TEMPLATES: SearchSiteTemplate[] = [
  {
    id: 'hianime',
    name: 'HiAnime',
    urlTemplate: 'https://hianime.to/search?keyword={query}',
    accentColor: '#7C3AED',
    languageCategory: 'sub',
  },
  {
    id: 'animepahe',
    name: 'AnimePahe',
    urlTemplate: 'https://animepahe.ru/anime?q={query}',
    accentColor: '#EC4899',
    languageCategory: 'sub',
  },
  {
    id: 'miruro',
    name: 'Miruro',
    urlTemplate: 'https://www.miruro.tv/search?query={query}',
    accentColor: '#38BDF8',
    languageCategory: 'multi',
  },
  {
    id: 'gogoanime',
    name: 'Gogoanime',
    urlTemplate: 'https://anitaku.pe/search.html?keyword={query}',
    accentColor: '#F59E0B',
    languageCategory: 'eng_dub',
  },
  {
    id: 'toonstream',
    name: 'ToonStream',
    urlTemplate: 'https://toonstream.love/?s={query}',
    accentColor: '#EF4444',
    languageCategory: 'hindi_dub',
  },
  {
    id: 'aniwatch',
    name: 'AniWatch',
    urlTemplate: 'https://aniwatchtv.to/search?keyword={query}',
    accentColor: '#FACC15',
    languageCategory: 'eng_dub',
  },
];

export const DEFAULT_MANGA_EXTENSIONS: MangaExtension[] = [
  {
    id: 'mangadex',
    name: 'MangaDex',
    urlTemplate: 'https://mangadex.org/titles?q={query}',
    enabled: true,
  },
  {
    id: 'comick',
    name: 'Comick',
    urlTemplate: 'https://comick.io/search?q={query}',
    enabled: true,
  },
  {
    id: 'asurascans',
    name: 'Asura Scans',
    urlTemplate: 'https://asuracomic.net/?s={query}',
    enabled: true,
    origins: ['KR'],
  },
];

const MANHWA_ONLY_EXTENSION_PATTERN = /(asura|reaper|flame|luminous|voidscans|rizzfables|hiveworks)/i;

export function isExtensionCompatibleWithMedia(
  ext: MangaExtension,
  countryOfOrigin?: CountryCode | null,
  format?: MediaFormat | null
): boolean {
  const isJapaneseManga = countryOfOrigin === 'JP' || format === 'ONE_SHOT';
  const combined = `${ext.id} ${ext.name} ${ext.urlTemplate}`;

  if (isJapaneseManga) {
    if (ext.origins && ext.origins.length > 0 && !ext.origins.includes('JP')) {
      return false;
    }
    if (MANHWA_ONLY_EXTENSION_PATTERN.test(combined)) {
      return false;
    }
  } else if (countryOfOrigin && ext.origins && ext.origins.length > 0) {
    return ext.origins.includes(countryOfOrigin);
  }

  return true;
}

export function normalizeLanguageCategory(
  raw?: string | null,
  fallbackText?: string
): LanguageCategory {
  const val = `${raw || ''} ${fallbackText || ''}`.toLowerCase();
  if (val.includes('hindi')) return 'hindi_dub';
  if (val.includes('multi') || val.includes('dual')) return 'multi';
  if (
    val.includes('eng_dub') ||
    val.includes('english dub') ||
    val.includes('eng dub') ||
    /\bdub\b/.test(val)
  ) {
    return 'eng_dub';
  }
  return 'sub';
}

function normalizeTitle(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function matchLinksForAnime(
  links: DirectLink[],
  anilistId: number,
  candidateTitles: (string | null | undefined)[]
): DirectLink[] {
  const normalizedCandidates = candidateTitles
    .filter((t): t is string => Boolean(t && t.trim()))
    .map(normalizeTitle);

  return links.filter((link) => {
    if (link.anilistId && link.anilistId === anilistId) return true;
    const normLinkTitle = normalizeTitle(link.animeTitle);
    if (!normLinkTitle) return false;
    return normalizedCandidates.some(
      (cand) =>
        cand === normLinkTitle ||
        (cand.length > 4 && normLinkTitle.includes(cand)) ||
        (normLinkTitle.length > 4 && cand.includes(normLinkTitle))
    );
  });
}

export function buildSearchUrl(template: string, title: string): string {
  const encoded = encodeURIComponent(title.trim());
  if (template.includes('{query}')) {
    return template.replace(/\{query\}/g, encoded);
  }
  return `${template}${encoded}`;
}
