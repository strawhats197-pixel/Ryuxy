import {
  AudioTrackOption,
  CountryCode,
  DirectLink,
  LanguageCategory,
  MangaExtension,
  MediaFormat,
  SearchSiteTemplate,
} from '../types/anime';
import {isSafeExternalUrl} from './urlSafety';

export const AUDIO_TRACK_OPTIONS: {value: AudioTrackOption; label: string; longLabel: string}[] = [
  {value: 'sub', label: 'Sub', longLabel: 'Sub'},
  {value: 'eng_dub', label: 'Dub', longLabel: 'English Dub'},
  {value: 'hindi_dub', label: 'Hindi', longLabel: 'Hindi Dub'},
];

export function getAudioTrackOptions(
  isCinema: boolean
): {value: AudioTrackOption; label: string; longLabel: string}[] {
  return [
    {value: 'sub', label: 'Sub', longLabel: 'Sub'},
    {
      value: 'eng_dub',
      label: isCinema ? 'Eng' : 'Dub',
      longLabel: isCinema ? 'English' : 'English Dub',
    },
    {
      value: 'hindi_dub',
      label: 'Hindi',
      longLabel: isCinema ? 'Hindi' : 'Hindi Dub',
    },
  ];
}

export const AUDIO_TRACK_ORDER: AudioTrackOption[] = ['sub', 'eng_dub', 'hindi_dub'];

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
  multi: 'Sub · Dub',
};

export function getWatchGroupAudioLabel(cat: LanguageCategory, isCinema: boolean): string {
  if (isCinema) {
    if (cat === 'hindi_dub') return 'Hindi';
    if (cat === 'eng_dub') return 'English';
    if (cat === 'multi') return 'Sub · English';
    return 'Sub';
  }
  return LANGUAGE_CATEGORY_LABEL[cat] || 'Sub';
}

export const DEFAULT_SEARCH_TEMPLATES: SearchSiteTemplate[] = [
  {
    id: 'reanime',
    name: 'Re:Anime',
    urlTemplate: 'https://reanime.cz/search?keyword={query}',
    accentColor: '#EF4444',
    languageCategory: 'multi',
    audioTracks: ['sub', 'eng_dub'],
  },
  {
    id: 'anikoto',
    name: 'Anikoto',
    urlTemplate: 'https://anikoto.cz/filter?keyword={query}',
    accentColor: '#7C3AED',
    languageCategory: 'multi',
    audioTracks: ['sub', 'eng_dub'],
  },
  {
    id: 'miruro',
    name: 'Miruro',
    urlTemplate: 'https://www.miruro.tv/search?query={query}',
    accentColor: '#38BDF8',
    languageCategory: 'multi',
    audioTracks: ['sub', 'eng_dub'],
  },
  {
    id: 'anizone',
    name: 'AniZone',
    urlTemplate: 'https://anizone.to/anime?search={query}',
    accentColor: '#10B981',
    languageCategory: 'multi',
    audioTracks: ['sub', 'eng_dub'],
  },
  {
    id: 'aniwaves',
    name: 'Aniwaves',
    urlTemplate: 'https://aniwaves.tv/search?keyword={query}',
    accentColor: '#8B5CF6',
    languageCategory: 'multi',
    audioTracks: ['sub', 'eng_dub'],
  },
  {
    id: 'gotaku',
    name: 'Gotaku',
    urlTemplate: 'https://gotaku.to/search.html?keyword={query}',
    accentColor: '#F59E0B',
    languageCategory: 'multi',
    audioTracks: ['sub', 'eng_dub'],
  },
];

const DEAD_SEARCH_TEMPLATE_PATTERN =
  /(?:hianime|animepahe|gogoanime|anitaku|aniwatch|toonstream|zorox?|zoro\.to)/i;

export function isDeadOrStaleStreamSite(
  name?: string | null,
  url?: string | null
): boolean {
  const combined = `${name || ''} ${url || ''}`.trim();
  if (!combined) return false;
  return DEAD_SEARCH_TEMPLATE_PATTERN.test(combined);
}

export function sanitizeActiveSearchTemplates(
  templates: SearchSiteTemplate[]
): SearchSiteTemplate[] {
  const active: SearchSiteTemplate[] = [];
  const seenIds = new Set<string>();
  let removedLegacyDead = false;

  for (const t of templates) {
    const combined = `${t.id} ${t.name} ${t.urlTemplate}`;
    if (DEAD_SEARCH_TEMPLATE_PATTERN.test(combined)) {
      removedLegacyDead = true;
      continue;
    }
    const idKey = t.id.trim().toLowerCase();
    if (!idKey || seenIds.has(idKey)) continue;
    seenIds.add(idKey);
    active.push(t);
  }

  if (active.length === 0) {
    return DEFAULT_SEARCH_TEMPLATES;
  }

  if (removedLegacyDead) {
    for (const def of DEFAULT_SEARCH_TEMPLATES) {
      if (!seenIds.has(def.id.toLowerCase())) {
        seenIds.add(def.id.toLowerCase());
        active.push(def);
      }
    }
  }

  return active;
}

export const CINEMA_SEARCH_TEMPLATES: SearchSiteTemplate[] = [
  {
    id: 'cineby',
    name: 'Cineby',
    urlTemplate: 'https://www.cineby.app/search?q={query}',
    accentColor: '#3B82F6',
    languageCategory: 'eng_dub',
    audioTracks: ['eng_dub'],
  },
  {
    id: 'vidlink',
    name: 'VidLink',
    urlTemplate: 'https://vidlink.pro/?q={query}',
    accentColor: '#8B5CF6',
    languageCategory: 'multi',
    audioTracks: ['sub', 'eng_dub'],
  },
  {
    id: 'movieweb',
    name: 'MovieWeb',
    urlTemplate: 'https://movie-web.app/browse/{query}',
    accentColor: '#10B981',
    languageCategory: 'eng_dub',
    audioTracks: ['eng_dub'],
  },
  {
    id: 'netmirror',
    name: 'NetMirror (Hindi/Eng)',
    urlTemplate: 'https://netfree.cc/search?q={query}',
    accentColor: '#EF4444',
    languageCategory: 'hindi_dub',
    audioTracks: ['hindi_dub', 'eng_dub'],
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
    id: 'weebcentral',
    name: 'WeebCentral',
    urlTemplate: 'https://weebcentral.com/search?text={query}',
    enabled: true,
    origins: ['JP', 'KR', 'CN'],
  },
  {
    id: 'mangapill',
    name: 'MangaPill',
    urlTemplate: 'https://mangapill.com/search?q={query}',
    enabled: true,
    origins: ['JP', 'KR'],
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

export function sanitizeAudioTracks(
  tracks?: readonly string[] | null,
  fallback: AudioTrackOption[] = ['sub', 'eng_dub']
): AudioTrackOption[] {
  const set = new Set<AudioTrackOption>();
  if (Array.isArray(tracks)) {
    for (const item of tracks) {
      if (item === 'sub' || item === 'eng_dub' || item === 'hindi_dub') {
        set.add(item);
      }
    }
  }
  const ordered = AUDIO_TRACK_ORDER.filter((opt) => set.has(opt));
  return ordered.length > 0 ? ordered : [...fallback];
}

export function deriveTemplateAudioTracks(
  template: Pick<SearchSiteTemplate, 'audioTracks' | 'languageCategory' | 'name'>
): AudioTrackOption[] {
  if (Array.isArray(template.audioTracks) && template.audioTracks.length > 0) {
    return sanitizeAudioTracks(template.audioTracks, ['sub', 'eng_dub']);
  }
  const norm = template.languageCategory
    ? normalizeLanguageCategory(template.languageCategory)
    : normalizeLanguageCategory(undefined, template.name);
  // Auto-migrate legacy Dual / Multi-Audio entries cleanly to Sub + Dub (never auto-enable Hindi)
  if (norm === 'multi') return ['sub', 'eng_dub'];
  if (norm === 'hindi_dub') return ['hindi_dub'];
  if (norm === 'eng_dub') return ['eng_dub'];
  return ['sub'];
}

export function deriveLinkAudioTracks(
  link: Partial<Pick<DirectLink, 'audioTracks' | 'languageCategory' | 'buttonLabel' | 'qualityTag' | 'notes'>>
): AudioTrackOption[] {
  if (Array.isArray(link.audioTracks) && link.audioTracks.length > 0) {
    return sanitizeAudioTracks(link.audioTracks, ['sub']);
  }
  const cat = normalizeLanguageCategory(link.languageCategory);
  if (cat === 'hindi_dub') return ['hindi_dub'];
  if (cat === 'eng_dub') return ['eng_dub'];
  if (cat === 'multi') {
    const text = `${link.buttonLabel || ''} ${link.qualityTag || ''} ${link.notes || ''}`.toLowerCase();
    return text.includes('hindi') ? ['sub', 'eng_dub', 'hindi_dub'] : ['sub', 'eng_dub'];
  }
  return ['sub'];
}

export function tracksToLegacyLanguageCategory(tracks: readonly AudioTrackOption[]): LanguageCategory {
  const clean = sanitizeAudioTracks(tracks, ['sub']);
  if (clean.length === 1) return clean[0];
  return 'multi';
}

export function formatAudioTrackShortLabel(
  track: AudioTrackOption,
  isCinema = false
): string {
  if (track === 'eng_dub') return isCinema ? 'Eng' : 'Dub';
  if (track === 'hindi_dub') return 'Hindi';
  return 'Sub';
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
  candidateTitles: (string | null | undefined)[],
  mediaType?: 'ANIME' | 'MANGA' | 'CINEMA' | 'BOOK'
): DirectLink[] {
  const targetIsCinema = mediaType === 'CINEMA' || anilistId >= 100_000_000;
  const normalizedCandidates = candidateTitles
    .filter((t): t is string => Boolean(t && t.trim()))
    .map(normalizeTitle);

  return links.filter((link) => {
    const linkIsCinema = link.mediaType === 'CINEMA' || (link.anilistId >= 100_000_000);
    if (mediaType === 'MANGA' && link.mediaType && link.mediaType !== 'MANGA') return false;
    if (targetIsCinema !== linkIsCinema) return false;
    if (link.mediaType && mediaType && link.mediaType !== mediaType) return false;

    if (link.exactSeasonOnly === true) {
      const targetId = link.targetAnilistId || link.anilistId;
      return Boolean(targetId && targetId === anilistId);
    }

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
  const cleanTemplate = (template || '').trim();
  if (!isSafeExternalUrl(cleanTemplate, false)) return '';
  const encoded = encodeURIComponent(title.trim());
  const built = cleanTemplate.includes('{query}')
    ? cleanTemplate.replace(/\{query\}/g, encoded)
    : `${cleanTemplate}${encoded}`;
  return isSafeExternalUrl(built, false) ? built : '';
}
