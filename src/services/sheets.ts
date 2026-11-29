import {
  LanguageCategory,
  MangaExtension,
  SearchSiteTemplate,
  SheetDirectLink,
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
  },
];

export function normalizeLanguageCategory(
  raw?: string | null,
  fallbackText?: string
): LanguageCategory {
  const val = `${raw || ''} ${fallbackText || ''}`.toLowerCase();
  if (val.includes('hindi')) return 'hindi_dub';
  if (val.includes('multi') || val.includes('dual')) return 'multi';
  if (val.includes('eng_dub') || val.includes('english dub') || val.includes('eng dub') || /\bdub\b/.test(val)) {
    return 'eng_dub';
  }
  return 'sub';
}

// Out-of-the-box sample curated Telegram & direct links matching Google Sheet CSV schema:
// anilist_id, anime_title, button_label, platform_type, url, quality_tag, language_category, notes
export const DEFAULT_SHEET_LINKS: SheetDirectLink[] = [
  {
    id: 'sample-151807',
    anilistId: 151807,
    animeTitle: 'Solo Leveling',
    buttonLabel: 'Ryuxy Archive S1 + S2 (Dual)',
    platformType: 'telegram',
    url: 'https://t.me/s/ryuxy_sololeveling',
    qualityTag: '1080p Dual Audio',
    languageCategory: 'multi',
    notes: 'MKV HEVC · Eng Sub + Dub muxed',
  },
  {
    id: 'sample-151807-hi',
    anilistId: 151807,
    animeTitle: 'Solo Leveling',
    buttonLabel: 'Solo Leveling Hindi Official Dub',
    platformType: 'telegram',
    url: 'https://t.me/s/ryuxy_sololeveling_hi',
    qualityTag: '1080p Hindi Dub',
    languageCategory: 'hindi_dub',
    notes: 'Clean Hindi audio track',
  },
  {
    id: 'sample-154587',
    anilistId: 154587,
    animeTitle: "Frieren: Beyond Journey's End",
    buttonLabel: 'Frieren Batch (Ep 1–28)',
    platformType: 'telegram',
    url: 'https://t.me/s/ryuxy_frieren',
    qualityTag: '1080p Blu-ray',
    languageCategory: 'eng_dub',
    notes: 'Complete Season 1 · English Dub + Sub',
  },
  {
    id: 'sample-171018',
    anilistId: 171018,
    animeTitle: 'DAN DA DAN',
    buttonLabel: 'Dandadan Weekly Drops',
    platformType: 'telegram',
    url: 'https://t.me/s/ryuxy_dandadan',
    qualityTag: '1080p WEBRip',
    languageCategory: 'sub',
    notes: 'Fast subbed episodes within 1h of broadcast',
  },
  {
    id: 'sample-16498',
    anilistId: 16498,
    animeTitle: 'Attack on Titan',
    buttonLabel: 'AoT Complete Collection',
    platformType: 'telegram',
    url: 'https://t.me/s/ryuxy_aot',
    qualityTag: '1080p Dual Audio',
    languageCategory: 'multi',
    notes: 'All seasons + Final Chapters',
  },
  {
    id: 'sample-21',
    anilistId: 21,
    animeTitle: 'One Piece',
    buttonLabel: 'One Pace & Egghead Mirror',
    platformType: 'telegram',
    url: 'https://t.me/s/ryuxy_onepiece',
    qualityTag: '1080p Sub',
    languageCategory: 'sub',
    notes: 'Updated every Sunday',
  },
  {
    id: 'sample-21519',
    anilistId: 21519,
    animeTitle: 'Your Name.',
    buttonLabel: '4K Remux Movie Vault',
    platformType: 'telegram',
    url: 'https://t.me/s/ryuxy_movies',
    qualityTag: '2160p HDR Multi',
    languageCategory: 'multi',
    notes: 'Direct Telegram file stream (Hindi/Eng/JP)',
  },
  {
    id: 'sample-166240',
    anilistId: 166240,
    animeTitle: 'Kaiju No. 8',
    buttonLabel: 'Kaiju No. 8 Direct Stream',
    platformType: 'website',
    url: 'https://hianime.to/search?keyword=Kaiju%20No.%208',
    qualityTag: '1080p English Dub',
    languageCategory: 'eng_dub',
    notes: 'Verified mirror link',
  },
];

// RFC-4180 compliant CSV parser handling quoted fields & escaped quotes
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim());
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.length > 0));
}

export function parseSheetLinksCsv(csvText: string): SheetDirectLink[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const header = rows[0].map((col) => col.toLowerCase().replace(/\s+/g, '_'));
  const idx = {
    anilistId: header.indexOf('anilist_id'),
    animeTitle: header.indexOf('anime_title'),
    buttonLabel: header.indexOf('button_label'),
    platformType: header.indexOf('platform_type'),
    url: header.indexOf('url'),
    qualityTag: header.indexOf('quality_tag'),
    languageCategory: header.indexOf('language_category'),
    notes: header.indexOf('notes'),
  };

  const results: SheetDirectLink[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const url = idx.url >= 0 ? row[idx.url] : '';
    if (!url || (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('tg://'))) {
      continue;
    }
    const rawId = idx.anilistId >= 0 ? Number(row[idx.anilistId]) : NaN;
    const rawType = (idx.platformType >= 0 ? row[idx.platformType] : '').toLowerCase();
    const platformType: 'telegram' | 'website' =
      rawType.includes('tele') || url.includes('t.me') ? 'telegram' : 'website';

    const qualityTag = idx.qualityTag >= 0 ? row[idx.qualityTag] || '' : '';
    const notes = idx.notes >= 0 ? row[idx.notes] || '' : '';
    const buttonLabel =
      (idx.buttonLabel >= 0 ? row[idx.buttonLabel] : '') ||
      (platformType === 'telegram' ? 'Telegram Channel' : 'Watch Direct');
    const rawLang = idx.languageCategory >= 0 ? row[idx.languageCategory] : '';
    const languageCategory = normalizeLanguageCategory(rawLang, `${qualityTag} ${buttonLabel} ${notes}`);

    results.push({
      id: `sheet-${i}-${Number.isFinite(rawId) ? rawId : 'title'}`,
      anilistId: Number.isFinite(rawId) && rawId > 0 ? rawId : null,
      animeTitle: (idx.animeTitle >= 0 ? row[idx.animeTitle] : '') || 'Direct Link',
      buttonLabel,
      platformType,
      url,
      qualityTag,
      languageCategory,
      notes,
    });
  }

  return results;
}

const SHEET_CACHE_KEY = 'ryuxy_sheet_links_cache';

export async function fetchSheetLinks(
  csvUrl?: string
): Promise<{links: SheetDirectLink[]; source: 'live' | 'sample' | 'cache'}> {
  if (!csvUrl?.trim()) {
    return {links: DEFAULT_SHEET_LINKS, source: 'sample'};
  }

  try {
    const res = await fetch(csvUrl.trim(), {cache: 'no-store'});
    if (!res.ok) throw new Error(`Sheet fetch failed (${res.status})`);
    const text = await res.text();
    const parsed = parseSheetLinksCsv(text);
    if (parsed.length > 0) {
      try {
        localStorage.setItem(SHEET_CACHE_KEY, JSON.stringify(parsed));
      } catch {
        // ignore
      }
      return {links: parsed, source: 'live'};
    }
  } catch {
    try {
      const cached = localStorage.getItem(SHEET_CACHE_KEY);
      if (cached) {
        return {links: JSON.parse(cached) as SheetDirectLink[], source: 'cache'};
      }
    } catch {
      // ignore
    }
  }

  return {links: DEFAULT_SHEET_LINKS, source: 'sample'};
}

function normalizeTitle(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function matchLinksForAnime(
  links: SheetDirectLink[],
  anilistId: number,
  candidateTitles: (string | null | undefined)[]
): SheetDirectLink[] {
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
