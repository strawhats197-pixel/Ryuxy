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
  if (lower.includes('monarch') || lower.includes('sentinel')) {
    return 'Monarch Curated';
  }
  return trimmed;
}
