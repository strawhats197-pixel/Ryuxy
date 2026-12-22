import {AndroidAppIconVariant} from '../types/anime';

export type AppIconArtworkKind = 'full-bleed-dragon';

export interface AppIconArtworkSpec {
  id: AndroidAppIconVariant;
  index: number;
  kind: AppIconArtworkKind;
  src: string;
  /** Always 0 for full-bleed 1:1 edge-to-edge dragon icons */
  defaultInsetRatio: number;
  bgStart: string;
  bgEnd: string;
  glowColor: string;
  label: string;
}

export const APP_ICON_ARTWORK: Record<AndroidAppIconVariant, AppIconArtworkSpec> = {
  ryuxy_01: {
    id: 'ryuxy_01',
    index: 0,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_01.png',
    defaultInsetRatio: 0,
    bgStart: '#F58BB8',
    bgEnd: '#C82266',
    glowColor: 'rgba(244, 114, 182, 0.50)',
    label: 'Rose Flame',
  },
  ryuxy_02: {
    id: 'ryuxy_02',
    index: 1,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_02.png',
    defaultInsetRatio: 0,
    bgStart: '#F9A882',
    bgEnd: '#461C5E',
    glowColor: 'rgba(244, 134, 120, 0.48)',
    label: 'Sunset Plum',
  },
  ryuxy_03: {
    id: 'ryuxy_03',
    index: 2,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_03.png',
    defaultInsetRatio: 0,
    bgStart: '#00F0C8',
    bgEnd: '#04573D',
    glowColor: 'rgba(16, 224, 176, 0.48)',
    label: 'Mint Jade',
  },
  ryuxy_04: {
    id: 'ryuxy_04',
    index: 3,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_04.png',
    defaultInsetRatio: 0,
    bgStart: '#8B2CFF',
    bgEnd: '#320F94',
    glowColor: 'rgba(155, 77, 255, 0.50)',
    label: 'Royal Violet',
  },
  ryuxy_05: {
    id: 'ryuxy_05',
    index: 4,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_05.png',
    defaultInsetRatio: 0,
    bgStart: '#FF087B',
    bgEnd: '#3E0D6B',
    glowColor: 'rgba(244, 63, 165, 0.50)',
    label: 'Neon Fuchsia',
  },
  ryuxy_06: {
    id: 'ryuxy_06',
    index: 5,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_06.png',
    defaultInsetRatio: 0,
    bgStart: '#FB9B18',
    bgEnd: '#8B220A',
    glowColor: 'rgba(249, 115, 22, 0.50)',
    label: 'Amber Blaze',
  },
  ryuxy_07: {
    id: 'ryuxy_07',
    index: 6,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_07.png',
    defaultInsetRatio: 0,
    bgStart: '#00F0FF',
    bgEnd: '#1B2D78',
    glowColor: 'rgba(34, 211, 238, 0.50)',
    label: 'Cyber Cyan',
  },
  ryuxy_08: {
    id: 'ryuxy_08',
    index: 7,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_08.png',
    defaultInsetRatio: 0,
    bgStart: '#C8CCD0',
    bgEnd: '#1F2024',
    glowColor: 'rgba(203, 213, 225, 0.36)',
    label: 'Obsidian Mono',
  },
  ryuxy_09: {
    id: 'ryuxy_09',
    index: 8,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_09.png',
    defaultInsetRatio: 0,
    bgStart: '#F8FAFC',
    bgEnd: '#BCC4E0',
    glowColor: 'rgba(165, 180, 252, 0.44)',
    label: 'Frost Indigo',
  },
  ryuxy_10: {
    id: 'ryuxy_10',
    index: 9,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_10.png',
    defaultInsetRatio: 0,
    bgStart: '#D8F500',
    bgEnd: '#282C1C',
    glowColor: 'rgba(190, 242, 100, 0.44)',
    label: 'Acid Lime',
  },
  ryuxy_11: {
    id: 'ryuxy_11',
    index: 10,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_11.png',
    defaultInsetRatio: 0,
    bgStart: '#FFE01B',
    bgEnd: '#EE7D1A',
    glowColor: 'rgba(251, 191, 36, 0.50)',
    label: 'Solar Gold',
  },
  ryuxy_12: {
    id: 'ryuxy_12',
    index: 11,
    kind: 'full-bleed-dragon',
    src: '/app-icons/ryuxy_icon_12.png',
    defaultInsetRatio: 0,
    bgStart: '#F81B15',
    bgEnd: '#520306',
    glowColor: 'rgba(239, 68, 68, 0.52)',
    label: 'Crimson Core',
  },
};

export const FULL_BLEED_DRAGON_ICONS: readonly AndroidAppIconVariant[] = [
  'ryuxy_01',
  'ryuxy_02',
  'ryuxy_03',
  'ryuxy_04',
  'ryuxy_05',
  'ryuxy_06',
  'ryuxy_07',
  'ryuxy_08',
  'ryuxy_09',
  'ryuxy_10',
  'ryuxy_11',
  'ryuxy_12',
] as const;

export function getAppIconArtwork(variantId: AndroidAppIconVariant): AppIconArtworkSpec {
  return APP_ICON_ARTWORK[variantId] ?? APP_ICON_ARTWORK.ryuxy_01;
}

export interface CropBounds {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Pure bounding-box detector for squircle app-icon artwork rendered on a uniform dark backdrop.
 * Kept for backwards compatibility and unit tests.
 */
export function detectSquircleCropBounds(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  options?: {
    colorTolerance?: number;
    innerTrimRatio?: number;
    fallbackInsetRatio?: number;
  }
): CropBounds {
  const safeW = Math.max(1, Math.floor(width));
  const safeH = Math.max(1, Math.floor(height));
  const fallbackInset = Math.min(0.28, Math.max(0, options?.fallbackInsetRatio ?? 0.14));
  const tolerance = options?.colorTolerance ?? 16;
  const innerTrimRatio = options?.innerTrimRatio ?? 0.018;

  const fallback = (): CropBounds => {
    const ix = Math.round(safeW * fallbackInset);
    const iy = Math.round(safeH * fallbackInset);
    return {
      sx: ix,
      sy: iy,
      sw: Math.max(1, safeW - ix * 2),
      sh: Math.max(1, safeH - iy * 2),
    };
  };

  if (rgba.length < safeW * safeH * 4) {
    return fallback();
  }

  const sampleAt = (x: number, y: number) => {
    const idx = (y * safeW + x) * 4;
    return [rgba[idx] ?? 0, rgba[idx + 1] ?? 0, rgba[idx + 2] ?? 0];
  };

  const corners = [
    sampleAt(1, 1),
    sampleAt(Math.max(0, safeW - 2), 1),
    sampleAt(1, Math.max(0, safeH - 2)),
    sampleAt(Math.max(0, safeW - 2), Math.max(0, safeH - 2)),
  ];
  const bgR = corners.reduce((sum, c) => sum + c[0], 0) / 4;
  const bgG = corners.reduce((sum, c) => sum + c[1], 0) / 4;
  const bgB = corners.reduce((sum, c) => sum + c[2], 0) / 4;

  let minX = safeW;
  let minY = safeH;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < safeH; y += 1) {
    for (let x = 0; x < safeW; x += 1) {
      const idx = (y * safeW + x) * 4;
      const a = rgba[idx + 3] ?? 255;
      if (a < 24) continue;
      const dr = Math.abs((rgba[idx] ?? 0) - bgR);
      const dg = Math.abs((rgba[idx + 1] ?? 0) - bgG);
      const db = Math.abs((rgba[idx + 2] ?? 0) - bgB);
      if (Math.max(dr, dg, db) > tolerance) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return fallback();
  }

  const rawW = maxX - minX + 1;
  const rawH = maxY - minY + 1;
  if (rawW < safeW * 0.42 || rawH < safeH * 0.42) {
    return fallback();
  }

  if (rawW > safeW * 0.96 && rawH > safeH * 0.96) {
    return fallback();
  }

  const side = Math.min(rawW, rawH);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const trimmedSide = Math.max(1, Math.round(side * (1 - innerTrimRatio * 2)));
  const sx = Math.max(0, Math.min(safeW - trimmedSide, Math.round(cx - trimmedSide / 2)));
  const sy = Math.max(0, Math.min(safeH - trimmedSide, Math.round(cy - trimmedSide / 2)));

  return {
    sx,
    sy,
    sw: trimmedSide,
    sh: trimmedSide,
  };
}

export function computeCssCropScale(insetRatio: number): number {
  const safe = Math.min(0.28, Math.max(0, insetRatio));
  const visibleFraction = Math.max(0.4, 1 - safe * 2);
  return Number((1 / visibleFraction).toFixed(3));
}

const croppedDataUrlCache = new Map<string, string>();

export function getCachedCroppedAppIconUrl(src: string): string | null {
  return croppedDataUrlCache.get(src) ?? null;
}

export function loadCroppedAppIconDataUrl(
  src: string,
  _fallbackInsetRatio = 0,
  _outputPx = 256
): Promise<string> {
  return Promise.resolve(src);
}
