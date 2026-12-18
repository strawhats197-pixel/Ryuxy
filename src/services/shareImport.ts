import type {WallpaperFormat, WallpaperMediaCategory} from '../types/anime';

export interface IncomingWallpaperSharePayload {
  id: string;
  type?: 'url' | 'image';
  value?: string;
  title?: string;
  text?: string;
  url?: string;
  imageDataUrl?: string;
}

export interface NormalizedWallpaperShare {
  id: string;
  title: string;
  subtitle: string;
  sourceUrl: string;
  directImageUrl: string;
  needsPreviewResolve: boolean;
  format: WallpaperFormat;
  category: WallpaperMediaCategory;
}

const HTTP_URL_REGEX = /https?:\/\/[^\s<>"'`)\]]+/gi;
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_IMAGE_DATA_URL_LENGTH = 1_500_000;

export function extractSharedUrlFromText(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const matches = trimmed.match(HTTP_URL_REGEX);
  if (!matches || matches.length === 0) return '';
  for (const candidate of matches) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      // continue scanning matches
    }
  }
  return '';
}

export function isPinterestPageUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    return host === 'pin.it' || host.endsWith('.pinterest.com') || host === 'pinterest.com';
  } catch {
    return false;
  }
}

export function isDirectImageAssetUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    if (/\.(png|jpe?g|webp|avif)$/i.test(pathname)) return true;
    if (host === 'i.pinimg.com' || host === 'w.wallhaven.cc' || host.endsWith('.anilist.co')) {
      return !/\/pin\//i.test(pathname);
    }
    return false;
  } catch {
    return false;
  }
}

function resolveSafeDataImageUrl(candidate?: string | null): string {
  if (!candidate || typeof candidate !== 'string') return '';
  const trimmed = candidate.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_IMAGE_DATA_URL_LENGTH) return '';
  return SAFE_DATA_IMAGE_REGEX.test(trimmed) ? trimmed : '';
}

export function parseIncomingShareEventDetail(
  rawDetail: unknown
): IncomingWallpaperSharePayload | null {
  let obj: unknown = rawDetail;
  if (typeof rawDetail === 'string') {
    const trimmed = rawDetail.trim();
    if (!trimmed) return null;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      const url = extractSharedUrlFromText(trimmed);
      const dataUrl = resolveSafeDataImageUrl(trimmed);
      if (dataUrl) {
        return {id: `share_${Date.now()}`, type: 'image', value: dataUrl, imageDataUrl: dataUrl};
      }
      if (url) {
        return {id: `share_${Date.now()}`, type: 'url', value: url, url};
      }
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const rec = obj as Record<string, unknown>;
  const type = rec.type === 'image' || rec.type === 'url' ? rec.type : undefined;
  const value = typeof rec.value === 'string' ? rec.value.trim().slice(0, MAX_IMAGE_DATA_URL_LENGTH) : undefined;
  const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 200) : undefined;
  const text = typeof rec.text === 'string' ? rec.text.trim().slice(0, 2000) : undefined;
  const url = typeof rec.url === 'string' ? rec.url.trim().slice(0, 2000) : undefined;
  const imageDataUrl =
    typeof rec.imageDataUrl === 'string'
      ? rec.imageDataUrl.trim().slice(0, MAX_IMAGE_DATA_URL_LENGTH)
      : undefined;
  const fallbackKey = (value || url || text || title || '').slice(-16);
  const id =
    typeof rec.id === 'string' && rec.id.trim()
      ? rec.id.trim().slice(0, 128)
      : `share_${Date.now()}_${fallbackKey}`;

  const payload: IncomingWallpaperSharePayload = {
    id,
    type,
    value,
    title,
    text,
    url,
    imageDataUrl,
  };
  return normalizeIncomingWallpaperShare(payload) ? payload : null;
}

export function normalizeIncomingWallpaperShare(
  payload: IncomingWallpaperSharePayload
): NormalizedWallpaperShare | null {
  const imageDataUrl =
    resolveSafeDataImageUrl(payload.imageDataUrl) ||
    (payload.type === 'image' ? resolveSafeDataImageUrl(payload.value) : '');

  const urlFromValue =
    payload.type === 'url' || !payload.type ? extractSharedUrlFromText(payload.value) : '';
  const urlFromParam = extractSharedUrlFromText(payload.url);
  const urlFromText = extractSharedUrlFromText(payload.text);
  const resolvedUrl = urlFromParam || urlFromValue || urlFromText;

  if (!imageDataUrl && !resolvedUrl) {
    return null;
  }

  const rawTitle = (payload.title || '')
    .replace(HTTP_URL_REGEX, '')
    .replace(/\s+/g, ' ')
    .trim();
  const fallbackTextTitle = (payload.text || '')
    .replace(HTTP_URL_REGEX, '')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanTitle = (rawTitle || fallbackTextTitle || 'Shared Artwork').slice(0, 120);
  const isPinterest = isPinterestPageUrl(resolvedUrl);
  const isDirectImage = Boolean(imageDataUrl) || isDirectImageAssetUrl(resolvedUrl);

  return {
    id: payload.id || `share_${Date.now()}`,
    title: cleanTitle,
    subtitle: isPinterest ? 'Imported from Pinterest' : 'Shared to Ryuxy',
    sourceUrl: resolvedUrl,
    directImageUrl: imageDataUrl || (isDirectImage ? resolvedUrl : ''),
    needsPreviewResolve: Boolean(!imageDataUrl && resolvedUrl && !isDirectImage),
    format: 'phone',
    category: isPinterest ? 'aesthetic' : 'anime',
  };
}

export function parseWebShareTargetParams(search: string): IncomingWallpaperSharePayload | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    const hasShareMarker = params.get('share-target') === '1';
    const rawUrl = params.get('url') || '';
    const rawText = params.get('text') || '';
    const rawTitle = params.get('title') || '';
    if (!hasShareMarker && !rawUrl && !rawText) return null;

    const extracted = extractSharedUrlFromText(rawUrl) || extractSharedUrlFromText(rawText);
    if (!hasShareMarker && !extracted) return null;
    if (!extracted) return null;

    return {
      id: `web_${Date.now()}_${extracted.slice(-16)}`,
      title: rawTitle.trim() || undefined,
      text: rawText.trim() || undefined,
      url: extracted,
    };
  } catch {
    return null;
  }
}
