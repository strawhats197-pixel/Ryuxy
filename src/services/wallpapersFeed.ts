const INVALID_PORTRAIT_PATTERNS = [
  'questionmark',
  'default.jpg',
  'default.png',
  'apple-touch-icon',
  '/assets/default',
  'blank.gif',
  'spacer.gif',
  'placeholder',
];

export function fnv1aHashHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function normalizeWallpaperUrlKey(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:')) {
    return `data:${trimmed.slice(0, 64)}:${trimmed.length}:${fnv1aHashHex(trimmed)}`;
  }
  try {
    const parsed = new URL(trimmed, 'https://ryuxy.local');
    parsed.hash = '';
    const pathname = parsed.pathname.replace(/\/+$/, '');
    const search = parsed.search || '';
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}${search}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

export function normalizeWallpaperBlockId(urlOrId: string): string {
  const raw = String(urlOrId || '').trim();
  const normalized = normalizeWallpaperUrlKey(raw) || raw.toLowerCase();
  const digestA = fnv1aHashHex(normalized);
  const digestB = fnv1aHashHex(`${normalized.length}:${normalized.split('').reverse().join('')}`);
  return `bw_${digestA}${digestB}`.slice(0, 48);
}

export function isValidCharacterPortraitUrl(rawUrl: string | null | undefined): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length < 10) return false;
  if (!/^https?:\/\//i.test(trimmed)) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  return !INVALID_PORTRAIT_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function isBlockedWallpaperItem(
  item: {id?: string; imageUrl?: string},
  blockedIds: Set<string>,
  blockedUrls: Set<string>
): boolean {
  const url = String(item.imageUrl || '').trim();
  const itemId = String(item.id || '').trim();
  if (itemId && blockedIds.has(itemId)) return true;
  if (!url) return false;
  const computedBlockId = normalizeWallpaperBlockId(url);
  if (blockedIds.has(computedBlockId)) return true;
  const normalizedUrl = normalizeWallpaperUrlKey(url);
  if (normalizedUrl && blockedUrls.has(normalizedUrl)) return true;
  return blockedUrls.has(url);
}

export type WallpaperMediaCategory = 'anime' | 'cinema' | 'manga' | 'aesthetic';
export type WallpaperMediaCategoryFilter = 'all' | WallpaperMediaCategory;

export type StudioUnifiedFilter =
  | 'all'
  | 'wallpapers'
  | 'pfp'
  | 'phone'
  | 'desktop'
  | 'crests';

export interface StudioFilterableItem {
  id: string;
  title: string;
  subtitle: string;
  sourceLabel: string;
  source: 'community' | 'auto' | 'studio';
  collection: 'community' | 'vault' | 'anime' | 'cinema' | 'manga' | 'aesthetic' | 'crests';
  format: 'pfp' | 'phone' | 'desktop';
  mediaCategory?: WallpaperMediaCategory;
  externalUrl?: string;
  uploaderName?: string;
}

export function normalizeWallpaperMediaCategory(
  raw: unknown
): WallpaperMediaCategory | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = raw.trim().toLowerCase();
  if (clean === 'anime' || clean === 'cinema' || clean === 'manga' || clean === 'aesthetic') {
    return clean;
  }
  return undefined;
}

export function inferWallpaperMediaCategory(
  item: Partial<StudioFilterableItem>
): WallpaperMediaCategory {
  const explicit = normalizeWallpaperMediaCategory(item.mediaCategory);
  if (explicit) return explicit;

  const id = String(item.id || '').toLowerCase();
  const ext = String(item.externalUrl || '').toLowerCase();
  const srcLabel = String(item.sourceLabel || '').toLowerCase();
  const title = String(item.title || '').toLowerCase();
  const sub = String(item.subtitle || '').toLowerCase();
  const combined = `${srcLabel} ${title} ${sub}`;

  if (
    item.collection === 'cinema' ||
    id.startsWith('tmdb-') ||
    id.startsWith('cinema-') ||
    ext.includes('themoviedb.org') ||
    ext.includes('imdb.com') ||
    srcLabel.includes('cinema') ||
    srcLabel.includes('tmdb')
  ) {
    return 'cinema';
  }

  if (
    item.collection === 'manga' ||
    id.startsWith('manga-') ||
    id.startsWith('al-manga-') ||
    id.startsWith('md-') ||
    ext.includes('anilist.co/manga') ||
    ext.includes('mangadex.org') ||
    /\b(manga|manhwa|manhua|webtoon|monochrome panel|manga panel)\b/i.test(combined)
  ) {
    return 'manga';
  }

  if (
    id.startsWith('al-banner-') ||
    id.startsWith('char-anilist-') ||
    id.startsWith('char-mal-') ||
    ext.includes('anilist.co/anime') ||
    ext.includes('anilist.co/character') ||
    ext.includes('myanimelist.net') ||
    srcLabel === 'character pfp'
  ) {
    return 'anime';
  }

  if (
    item.collection === 'aesthetic' ||
    item.collection === 'vault' ||
    item.collection === 'crests' ||
    item.source === 'studio' ||
    id.startsWith('studio-') ||
    id.startsWith('wh-') ||
    id.startsWith('sb-') ||
    srcLabel === '4k amoled' ||
    srcLabel === 'aesthetic art'
  ) {
    return 'aesthetic';
  }

  if (/\b(cinema|movie|film|tv series|live[- ]?action|k-?drama|imdb|tmdb)\b/i.test(combined)) {
    return 'cinema';
  }

  if (/\b(manga|manhwa|manhua|webtoon|panel|chapter|comic)\b/i.test(combined)) {
    return 'manga';
  }

  if (
    /\b(scenery|night sky|starlight|sky|sunset|horizon|abstract|sigil|amoled|aesthetic|minimal|obsidian|nebula|cosmos|landscape)\b/i.test(
      combined
    )
  ) {
    return 'aesthetic';
  }

  return 'anime';
}

export function filterStudioGalleryItems<T extends StudioFilterableItem>(
  items: T[],
  opts: {
    communityOnly: boolean;
    filter: StudioUnifiedFilter;
    mediaCategory?: WallpaperMediaCategoryFilter;
    searchQuery: string;
  }
): T[] {
  const q = opts.searchQuery.trim().toLowerCase();
  const activeCategory = opts.mediaCategory ?? 'all';
  return items.filter((item) => {
    if (opts.communityOnly && item.source !== 'community') return false;
    if (activeCategory !== 'all') {
      const resolvedCategory = inferWallpaperMediaCategory(item);
      if (activeCategory === 'anime') {
        if (resolvedCategory !== 'anime' && resolvedCategory !== 'manga') return false;
      } else if (resolvedCategory !== activeCategory) {
        return false;
      }
    }
    if (opts.filter === 'wallpapers') {
      if (item.format !== 'phone' && item.format !== 'desktop') return false;
    } else if (opts.filter === 'pfp' || opts.filter === 'phone' || opts.filter === 'desktop') {
      if (item.format !== opts.filter) return false;
    } else if (opts.filter === 'crests') {
      if (item.collection !== 'crests') return false;
    }

    if (
      q &&
      !item.title.toLowerCase().includes(q) &&
      !item.subtitle.toLowerCase().includes(q) &&
      !item.sourceLabel.toLowerCase().includes(q) &&
      !(item.uploaderName || '').toLowerCase().includes(q) &&
      !inferWallpaperMediaCategory(item).includes(q)
    ) {
      return false;
    }
    return true;
  });
}

export const filterWallpaperItems = filterStudioGalleryItems;

export function normalizeStudioSourceLabel(rawSource?: string | null): string {
  const trimmed = String(rawSource || '').trim();
  if (!trimmed) return 'Aesthetic Art';
  const lower = trimmed.toLowerCase();
  if (lower.includes('vault') || lower.includes('anilist visual') || lower.includes('anilist backdrop')) {
    return 'Aesthetic Art';
  }
  if (lower.includes('4k') || lower.includes('amoled') || lower.includes('studio bg')) {
    return '4K AMOLED';
  }
  if (lower.includes('character') || lower.includes('pfp') || lower.includes('crest')) {
    return 'Character PFP';
  }
  if (lower === 'anime & manga') {
    return 'Anime & Manga';
  }
  if (lower.includes('cinema') || lower.includes('tmdb')) {
    return 'Cinema';
  }
  if (lower.includes('manga') || lower.includes('manhwa')) {
    return 'Manga Art';
  }
  if (lower.includes('monarch') || lower.includes('sentinel')) {
    return 'Monarch Curated';
  }
  return trimmed;
}
