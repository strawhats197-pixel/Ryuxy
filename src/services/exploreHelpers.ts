import {isSafeExternalUrl} from './urlSafety';

export interface ExploreSwrKeyParams {
  exploreMode: 'anime' | 'cinema';
  query: string;
  status: string;
  genre: string;
  format: string;
  animeSort: string;
  showSeasonal: boolean;
  seasonMode: 'current' | 'next';
  cinemaKind: string;
  cinemaGenreId: number | '';
  cinemaSort: string;
}

export function buildExploreSwrKey(params: ExploreSwrKeyParams): string {
  const qNorm = params.query.trim().toLowerCase();
  if (params.exploreMode === 'cinema') {
    return `cinema|${qNorm}|${params.cinemaKind}|${params.cinemaGenreId}|${params.cinemaSort}`;
  }
  return `anime|${qNorm}|${params.status}|${params.genre}|${params.format}|${params.animeSort}|${params.showSeasonal}|${params.seasonMode}`;
}

const SAFE_IMAGE_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i;

export function isSafeWallpaperImageSrc(rawUrl: string | null | undefined): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:')) {
    return SAFE_IMAGE_DATA_URL_RE.test(trimmed);
  }
  return isSafeExternalUrl(trimmed, false);
}

export function getSafeDisplayInitial(name: string | null | undefined, fallback = '?'): string {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) return fallback;
  const firstChar = Array.from(trimmed)[0];
  return firstChar ? firstChar.toUpperCase() : fallback;
}
