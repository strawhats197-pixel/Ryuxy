import {AndroidAppIconVariant} from '../types/anime';

export type AppIconArtworkKind = 'bespoke-squircle' | 'official-emblem' | 'crest-emblem';

export interface AppIconArtworkSpec {
  kind: AppIconArtworkKind;
  src: string;
  /**
   * Default symmetric inset ratio (0.12..0.18) representing the outer black border
   * around the squircle bezel, used for immediate frame-1 CSS crop and as a fallback
   * if offscreen canvas inspection is unavailable.
   */
  defaultInsetRatio: number;
  /**
   * Optional subtle CSS border glow color for framing.
   */
  glowColor: string;
  bgStart: string;
  bgEnd: string;
}

export interface SquircleCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  insetRatioX: number;
  insetRatioY: number;
}

export const BESPOKE_SQUIRCLE_ICONS: Readonly<
  Partial<Record<AndroidAppIconVariant, string>>
> = {
  sakura: '/assets/aistudio/spring_c6a8baa5.png',
  summer: '/assets/aistudio/summer_d0d103a6.png',
  fall: '/assets/aistudio/fall_dc5ac3c5.png',
  winter: '/assets/aistudio/winter_0b6aa1f8.png',
  spark: '/assets/aistudio/spark_app_852697ae.png',
  ember: '/assets/aistudio/ember_app__8def4fdb.png',
  flame: '/assets/aistudio/flame_app_e4e8941b.png',
  nova: '/assets/aistudio/nova_app_80b69a10.png',
  eclipse: '/assets/aistudio/eclipse_app_d3d1e99c.png',
  celestial: '/assets/aistudio/celestial_app_ebdfb983.png',
  transcendent: '/assets/aistudio/transcended_app_b40370d8.png',
  monarch: '/assets/aistudio/monarch_app_fe6f8d0b.png',
  sentinel: '/assets/aistudio/Sentinel_app_1acd020b.png',
};

export const APP_ICON_ARTWORK: Readonly<Record<AndroidAppIconVariant, AppIconArtworkSpec>> = {
  default: {
    kind: 'official-emblem',
    src: '/pwa-512x512.png',
    defaultInsetRatio: 0.04,
    glowColor: 'rgba(225,29,72,0.52)',
    bgStart: '#140810',
    bgEnd: '#070911',
  },
  sakura: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/spring_c6a8baa5.png',
    defaultInsetRatio: 0.148,
    glowColor: 'rgba(244,114,182,0.52)',
    bgStart: '#20101B',
    bgEnd: '#0A0710',
  },
  summer: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/summer_d0d103a6.png',
    defaultInsetRatio: 0.146,
    glowColor: 'rgba(56,189,248,0.55)',
    bgStart: '#0A1A2A',
    bgEnd: '#060A14',
  },
  fall: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/fall_dc5ac3c5.png',
    defaultInsetRatio: 0.132,
    glowColor: 'rgba(249,115,22,0.55)',
    bgStart: '#241108',
    bgEnd: '#0A0605',
  },
  winter: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/winter_0b6aa1f8.png',
    defaultInsetRatio: 0.132,
    glowColor: 'rgba(103,232,249,0.55)',
    bgStart: '#081D2B',
    bgEnd: '#040B14',
  },
  spark: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/spark_app_852697ae.png',
    defaultInsetRatio: 0.142,
    glowColor: 'rgba(244,114,182,0.48)',
    bgStart: '#161B2B',
    bgEnd: '#06080F',
  },
  ember: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/ember_app__8def4fdb.png',
    defaultInsetRatio: 0.102,
    glowColor: 'rgba(245,158,11,0.54)',
    bgStart: '#261306',
    bgEnd: '#080503',
  },
  flame: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/flame_app_e4e8941b.png',
    defaultInsetRatio: 0.148,
    glowColor: 'rgba(251,191,36,0.56)',
    bgStart: '#2A1406',
    bgEnd: '#090503',
  },
  nova: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/nova_app_80b69a10.png',
    defaultInsetRatio: 0.128,
    glowColor: 'rgba(244,63,94,0.56)',
    bgStart: '#2D0716',
    bgEnd: '#09040C',
  },
  eclipse: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/eclipse_app_d3d1e99c.png',
    defaultInsetRatio: 0.162,
    glowColor: 'rgba(139,92,246,0.58)',
    bgStart: '#1E0B38',
    bgEnd: '#05040E',
  },
  celestial: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/celestial_app_ebdfb983.png',
    defaultInsetRatio: 0.142,
    glowColor: 'rgba(56,189,248,0.55)',
    bgStart: '#0A1F38',
    bgEnd: '#050918',
  },
  transcendent: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/transcended_app_b40370d8.png',
    defaultInsetRatio: 0.102,
    glowColor: 'rgba(251,191,36,0.55)',
    bgStart: '#181408',
    bgEnd: '#061523',
  },
  monarch: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/monarch_app_fe6f8d0b.png',
    defaultInsetRatio: 0.134,
    glowColor: 'rgba(251,191,36,0.6)',
    bgStart: '#2C0712',
    bgEnd: '#070205',
  },
  sentinel: {
    kind: 'bespoke-squircle',
    src: '/assets/aistudio/Sentinel_app_1acd020b.png',
    defaultInsetRatio: 0.099,
    glowColor: 'rgba(45,212,191,0.55)',
    bgStart: '#071F24',
    bgEnd: '#09061A',
  },
};

export function getAppIconArtwork(variantId: AndroidAppIconVariant): AppIconArtworkSpec {
  return APP_ICON_ARTWORK[variantId] || APP_ICON_ARTWORK.default;
}

/**
 * Computes the CSS scale factor needed to crop `insetRatio` cleanly off all four
 * sides inside an `overflow-hidden` square container.
 */
export function computeCssCropScale(insetRatio: number): number {
  const clamped = Math.max(0, Math.min(0.24, insetRatio));
  const visibleFraction = 1 - clamped * 2;
  return Number((1 / visibleFraction).toFixed(4));
}

/**
 * Pure pixel-buffer squircle bezel detector.
 * Scans horizontal and vertical centerlines (inherently avoiding the bottom-right
 * corner watermark star) to locate the outer metallic bezel rim, then trims an extra
 * `extraTrimRatio` so the rounded squircle fills its container with zero outer black
 * margin and zero corner watermark.
 */
export function computeSquircleCropRect(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options?: {
    luminanceThreshold?: number;
    extraTrimRatio?: number;
    fallbackInsetRatio?: number;
  }
): SquircleCropRect {
  const threshold = options?.luminanceThreshold ?? 78;
  const extraTrim = options?.extraTrimRatio ?? 0.008;
  const fallbackInset = options?.fallbackInsetRatio ?? 0.155;

  if (width < 16 || height < 16 || rgba.length < width * height * 4) {
    const sx = Math.round(width * fallbackInset);
    const sy = Math.round(height * fallbackInset);
    return {
      sx,
      sy,
      sw: Math.max(1, width - sx * 2),
      sh: Math.max(1, height - sy * 2),
      insetRatioX: fallbackInset,
      insetRatioY: fallbackInset,
    };
  }

  const midY = Math.floor(height / 2);
  const midX = Math.floor(width / 2);
  const sampleBand = Math.max(1, Math.floor(Math.min(width, height) * 0.015));

  const maxChannel = (x: number, y: number): number => {
    const idx = (y * width + x) * 4;
    const a = rgba[idx + 3];
    if (a < 32) return 0;
    return Math.max(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
  };

  const rowLumAtX = (x: number): number => {
    let best = 0;
    for (let dy = -sampleBand; dy <= sampleBand; dy++) {
      const y = Math.min(height - 1, Math.max(0, midY + dy));
      const v = maxChannel(x, y);
      if (v > best) best = v;
    }
    return best;
  };

  const colLumAtY = (y: number): number => {
    let best = 0;
    for (let dx = -sampleBand; dx <= sampleBand; dx++) {
      const x = Math.min(width - 1, Math.max(0, midX + dx));
      const v = maxChannel(x, y);
      if (v > best) best = v;
    }
    return best;
  };

  let left = 0;
  while (left < midX && rowLumAtX(left) < threshold) left++;
  let right = width - 1;
  while (right > midX && rowLumAtX(right) < threshold) right--;
  let top = 0;
  while (top < midY && colLumAtY(top) < threshold) top++;
  let bottom = height - 1;
  while (bottom > midY && colLumAtY(bottom) < threshold) bottom--;

  // Guard: if the scan didn't find a believable ~8%–22% outer border, use fallback (~15-16%)
  const padL = left / width;
  const padR = (width - 1 - right) / width;
  const padT = top / height;
  const padB = (height - 1 - bottom) / height;

  const validBounds =
    padL >= 0.08 &&
    padL <= 0.22 &&
    padR >= 0.08 &&
    padR <= 0.22 &&
    padT >= 0.08 &&
    padT <= 0.22 &&
    padB >= 0.08 &&
    padB <= 0.22;

  if (!validBounds) {
    const sx = Math.round(width * fallbackInset);
    const sy = Math.round(height * fallbackInset);
    return {
      sx,
      sy,
      sw: Math.max(1, width - sx * 2),
      sh: Math.max(1, height - sy * 2),
      insetRatioX: fallbackInset,
      insetRatioY: fallbackInset,
    };
  }

  // Use a clean centered square crop slightly inside the detected bezel rim
  const trimX = Math.round(width * extraTrim);
  const trimY = Math.round(height * extraTrim);
  const sx = Math.min(midX - 1, left + trimX);
  const sy = Math.min(midY - 1, top + trimY);
  const ex = Math.max(midX + 1, right - trimX);
  const ey = Math.max(midY + 1, bottom - trimY);

  const rawW = ex - sx + 1;
  const rawH = ey - sy + 1;
  const side = Math.min(rawW, rawH);
  const cx = (sx + ex) / 2;
  const cy = (sy + ey) / 2;
  const finalSx = Math.max(0, Math.round(cx - side / 2));
  const finalSy = Math.max(0, Math.round(cy - side / 2));
  const finalSide = Math.min(side, width - finalSx, height - finalSy);

  return {
    sx: finalSx,
    sy: finalSy,
    sw: finalSide,
    sh: finalSide,
    insetRatioX: Number((finalSx / width).toFixed(4)),
    insetRatioY: Number((finalSy / height).toFixed(4)),
  };
}

const croppedUrlCache = new Map<string, string>();
const inflightCropCache = new Map<string, Promise<string>>();

export function getCachedCroppedAppIconUrl(src: string): string | null {
  return croppedUrlCache.get(src) || null;
}

/**
 * Loads a bespoke squircle icon into an offscreen canvas, auto-crops the outer
 * black border & bottom-right watermark star via `computeSquircleCropRect`, and
 * returns a cached crisp 256×256 PNG data URL.
 */
export function loadCroppedAppIconDataUrl(
  src: string,
  fallbackInsetRatio = 0.155
): Promise<string> {
  const existing = croppedUrlCache.get(src);
  if (existing) return Promise.resolve(existing);

  const inflight = inflightCropCache.get(src);
  if (inflight) return inflight;

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(src);
  }

  const promise = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      try {
        const probeSize = 256;
        const probeCanvas = document.createElement('canvas');
        probeCanvas.width = probeSize;
        probeCanvas.height = probeSize;
        const probeCtx = probeCanvas.getContext('2d', {willReadFrequently: true});
        if (!probeCtx) {
          resolve(src);
          return;
        }
        probeCtx.drawImage(img, 0, 0, probeSize, probeSize);
        const pixels = probeCtx.getImageData(0, 0, probeSize, probeSize).data;
        const rect = computeSquircleCropRect(pixels, probeSize, probeSize, {
          fallbackInsetRatio,
        });

        // Project normalized crop rect back to full-resolution source image
        const scaleX = img.naturalWidth / probeSize;
        const scaleY = img.naturalHeight / probeSize;
        const srcX = rect.sx * scaleX;
        const srcY = rect.sy * scaleY;
        const srcW = rect.sw * scaleX;
        const srcH = rect.sh * scaleY;

        const outSize = 256;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = outSize;
        outCanvas.height = outSize;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          resolve(src);
          return;
        }
        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = 'high';
        outCtx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outSize, outSize);

        const dataUrl = outCanvas.toDataURL('image/png');
        croppedUrlCache.set(src, dataUrl);
        resolve(dataUrl);
      } catch {
        resolve(src);
      }
    };

    img.onerror = () => resolve(src);
    img.src = src;
  }).finally(() => {
    inflightCropCache.delete(src);
  });

  inflightCropCache.set(src, promise);
  return promise;
}
