import {AndroidAppIconVariant} from '../types/anime';

export type AppIconArtworkKind =
  | 'official-emblem'
  | 'bespoke-squircle';

export interface AppIconArtworkSpec {
  id: AndroidAppIconVariant;
  kind: AppIconArtworkKind;
  src: string;
  /** Default uniform crop inset (0..0.3) used when auto-cropping studio backdrops or before canvas finishes */
  defaultInsetRatio: number;
  bgStart: string;
  bgEnd: string;
  glowColor: string;
  label: string;
}

export const APP_ICON_ARTWORK: Record<AndroidAppIconVariant, AppIconArtworkSpec> = {
  default: {
    id: 'default',
    kind: 'official-emblem',
    src: '/pwa-512x512.png',
    defaultInsetRatio: 0,
    bgStart: '#140810',
    bgEnd: '#070911',
    glowColor: 'rgba(225, 29, 72, 0.5)',
    label: 'Ryuxy Default',
  },
  sakura: {
    id: 'sakura',
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/spring_c6a8baa5.png',
    defaultInsetRatio: 0,
    bgStart: '#22101D',
    bgEnd: '#09060E',
    glowColor: 'rgba(244, 114, 182, 0.55)',
    label: 'Spring',
  },
  summer: {
    id: 'summer',
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/summer_d0d103a6.png',
    defaultInsetRatio: 0,
    bgStart: '#0B1E30',
    bgEnd: '#060A14',
    glowColor: 'rgba(56, 189, 248, 0.55)',
    label: 'Summer',
  },
  fall: {
    id: 'fall',
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/fall_dc5ac3c5.png',
    defaultInsetRatio: 0,
    bgStart: '#261108',
    bgEnd: '#090605',
    glowColor: 'rgba(249, 115, 22, 0.55)',
    label: 'Fall',
  },
  winter: {
    id: 'winter',
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/winter_0b6aa1f8.png',
    defaultInsetRatio: 0,
    bgStart: '#0A202D',
    bgEnd: '#070F19',
    glowColor: 'rgba(103, 232, 249, 0.55)',
    label: 'Winter',
  },
};

export const BESPOKE_SQUIRCLE_ICONS: readonly AndroidAppIconVariant[] = [
  'sakura',
  'summer',
  'fall',
  'winter',
] as const;

export function getAppIconArtwork(variantId: AndroidAppIconVariant): AppIconArtworkSpec {
  return APP_ICON_ARTWORK[variantId] ?? APP_ICON_ARTWORK.default;
}

export interface CropBounds {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * Pure bounding-box detector for squircle app-icon artwork rendered on a uniform dark backdrop.
 * Samples the 4 corners to infer the studio backdrop color, finds the tightest bounding box
 * of pixels that diverge from the backdrop (or form the specular squircle edge), and applies
 * a small inward trim so dark rounded outer corners never bleed into the cropped icon tile.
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
const inFlightCrops = new Map<string, Promise<string>>();

export function getCachedCroppedAppIconUrl(src: string): string | null {
  return croppedDataUrlCache.get(src) ?? null;
}

export function loadCroppedAppIconDataUrl(
  src: string,
  fallbackInsetRatio = 0.145,
  outputPx = 256
): Promise<string> {
  const cached = croppedDataUrlCache.get(src);
  if (cached) return Promise.resolve(cached);

  const pending = inFlightCrops.get(src);
  if (pending) return pending;

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(src);
  }

  const promise = new Promise<string>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        if (natW < 8 || natH < 8) {
          resolve(src);
          return;
        }

        const sampleSide = 256;
        const probe = document.createElement('canvas');
        probe.width = sampleSide;
        probe.height = sampleSide;
        const pCtx = probe.getContext('2d', {willReadFrequently: true});
        if (!pCtx) {
          resolve(src);
          return;
        }
        pCtx.drawImage(img, 0, 0, sampleSide, sampleSide);
        const data = pCtx.getImageData(0, 0, sampleSide, sampleSide).data;
        const bounds = detectSquircleCropBounds(data, sampleSide, sampleSide, {
          fallbackInsetRatio,
        });

        const scaleX = natW / sampleSide;
        const scaleY = natH / sampleSide;

        const out = document.createElement('canvas');
        out.width = outputPx;
        out.height = outputPx;
        const oCtx = out.getContext('2d');
        if (!oCtx) {
          resolve(src);
          return;
        }
        oCtx.imageSmoothingEnabled = true;
        oCtx.imageSmoothingQuality = 'high';
        oCtx.drawImage(
          img,
          bounds.sx * scaleX,
          bounds.sy * scaleY,
          bounds.sw * scaleX,
          bounds.sh * scaleY,
          0,
          0,
          outputPx,
          outputPx
        );
        const dataUrl = out.toDataURL('image/png');
        croppedDataUrlCache.set(src, dataUrl);
        resolve(dataUrl);
      } catch {
        resolve(src);
      } finally {
        inFlightCrops.delete(src);
      }
    };

    img.onerror = () => {
      inFlightCrops.delete(src);
      resolve(src);
    };

    img.src = src;
  });

  inFlightCrops.set(src, promise);
  return promise;
}
