export const RAPHAEL_LOGO_SRC = '/assets/aistudio/1797004240573_1b5e9162.png';

export type RaphaelVisualState = 'idle' | 'greeting' | 'thinking' | 'loading';

export interface RaphaelStateSignals {
  isGreeting: boolean;
  isBooting: boolean;
  isThinking: boolean;
  isToolOrAudioLoading: boolean;
  isListeningVoice: boolean;
}

/**
 * Resolve Raphael's active visual animation state with clear priority:
 * 1. loading  — initial boot, voice/audio handoff, or watchlist/tool execution
 * 2. thinking — active AI query processing, screenshot analysis, or streaming
 * 3. greeting — modal open / welcome awakening bloom before settling into idle
 * 4. idle     — weightless floating hover & subtle golden-pearl glow shimmer
 */
export function resolveRaphaelVisualState(signals: RaphaelStateSignals): RaphaelVisualState {
  if (signals.isToolOrAudioLoading || signals.isListeningVoice || signals.isBooting) {
    return 'loading';
  }
  if (signals.isThinking) {
    return 'thinking';
  }
  if (signals.isGreeting) {
    return 'greeting';
  }
  return 'idle';
}

export interface RaphaelLogoBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  hasContent: boolean;
  watermarkPixelsCleared: number;
}

/**
 * Pure offscreen pixel buffer processor for the Raphael Celestial Crescent & 4-Point Star logo:
 * 1. Erases the tiny watermark star in the bottom-right corner (x >= 84%, y >= 84%) to alpha = 0.
 * 2. Runs outer-edge BFS flood-fill + 1px smooth luminance-alpha feathering to strip any
 *    pure #000000 black background to 100% transparent while preserving gold/ivory/jade details.
 * 3. Computes the tight non-transparent bounding box for centered high-DPI square export.
 */
export function processRaphaelLogoBuffer(
  data: Uint8ClampedArray,
  width: number,
  height: number
): RaphaelLogoBounds {
  const total = width * height;

  // Step 1: Erase bottom-right corner watermark star region (x >= 84%, y >= 84%)
  const wmStartX = Math.floor(width * 0.84);
  const wmStartY = Math.floor(height * 0.84);
  let watermarkPixelsCleared = 0;

  for (let y = wmStartY; y < height; y++) {
    const rowOffset = y * width;
    for (let x = wmStartX; x < width; x++) {
      const o = (rowOffset + x) * 4;
      if (data[o + 3] > 0) {
        watermarkPixelsCleared++;
        data[o] = 0;
        data[o + 1] = 0;
        data[o + 2] = 0;
        data[o + 3] = 0;
      }
    }
  }

  // Step 2: Outer-edge BFS flood-fill + smooth luminance-alpha feathering for #000000 backdrops
  const exterior = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBlackBgCandidate = (idx: number): boolean => {
    const o = idx * 4;
    const a = data[o + 3];
    if (a < 18) return true;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    // Pure / near-pure neutral black exterior pixels only
    return maxC <= 20 && maxC - minC <= 9;
  };

  let hasOpaqueBlackEdge = false;
  const enqueue = (idx: number) => {
    if (exterior[idx] === 0 && isBlackBgCandidate(idx)) {
      if (data[idx * 4 + 3] >= 18) {
        hasOpaqueBlackEdge = true;
      }
      exterior[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    enqueue(x);
    enqueue((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueue(y * width);
    enqueue(y * width + (width - 1));
  }

  if (hasOpaqueBlackEdge) {
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = (idx - x) / width;

      if (x > 0) enqueue(idx - 1);
      if (x + 1 < width) enqueue(idx + 1);
      if (y > 0) enqueue(idx - width);
      if (y + 1 < height) enqueue(idx + width);
    }

    for (let i = 0; i < total; i++) {
      if (exterior[i] === 1) {
        data[i * 4 + 3] = 0;
      }
    }

    // 1px smooth anti-aliased luminance-alpha feathering along newly exposed outer edges
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (exterior[idx] === 1) continue;
        const o = idx * 4;
        const a = data[o + 3];
        if (a === 0) continue;

        const touchesExterior =
          (x > 0 && exterior[idx - 1] === 1) ||
          (x + 1 < width && exterior[idx + 1] === 1) ||
          (y > 0 && exterior[idx - width] === 1) ||
          (y + 1 < height && exterior[idx + width] === 1);

        if (!touchesExterior) continue;

        const r = data[o];
        const g = data[o + 1];
        const b = data[o + 2];
        const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
        const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
        const chroma = maxC - minC;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

        if (lum < 34 && chroma < 14) {
          const factor = Math.max(0, Math.min(1, (lum - 10) / 24));
          data[o + 3] = Math.round(a * factor);
        }
      }
    }
  }

  // Step 3: Compute tight bounding box of visible logo artwork
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let hasContent = false;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const a = data[(rowOffset + x) * 4 + 3];
      if (a > 16) {
        hasContent = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {minX, minY, maxX, maxY, hasContent, watermarkPixelsCleared};
}

export interface TightCropPlacement {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * Computes exact edge-to-edge tight crop placement (0px empty padding, 100% fill
 * along the dominant axis) so the Celestial Crescent & 4-Point Star fills its
 * entire rendered frame without wasted margin.
 */
export function computeTightCropPlacement(
  bounds: Pick<RaphaelLogoBounds, 'minX' | 'minY' | 'maxX' | 'maxY' | 'hasContent'>,
  workSize: number,
  outSize: number
): TightCropPlacement {
  if (!bounds.hasContent || bounds.maxX < bounds.minX || bounds.maxY < bounds.minY) {
    return {sx: 0, sy: 0, sw: workSize, sh: workSize, dx: 0, dy: 0, dw: outSize, dh: outSize};
  }
  const sx = Math.max(0, Math.min(workSize - 1, bounds.minX));
  const sy = Math.max(0, Math.min(workSize - 1, bounds.minY));
  const sw = Math.max(1, Math.min(workSize - sx, bounds.maxX - bounds.minX + 1));
  const sh = Math.max(1, Math.min(workSize - sy, bounds.maxY - bounds.minY + 1));
  const scale = Math.min(outSize / sw, outSize / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (outSize - dw) * 0.5;
  const dy = (outSize - dh) * 0.5;
  return {sx, sy, sw, sh, dx, dy, dw, dh};
}

// ---------------------------------------------------------------------------
// Pre-Cached Browser Offscreen Canvas Processor (60fps Instant Rendering)
// ---------------------------------------------------------------------------
let cachedLogoUrl: string | null = null;
let inflightLogoPromise: Promise<string> | null = null;

export function getCachedRaphaelLogoUrl(): string | null {
  return cachedLogoUrl;
}

export function getProcessedRaphaelLogoUrl(): Promise<string> {
  if (cachedLogoUrl) {
    return Promise.resolve(cachedLogoUrl);
  }
  if (inflightLogoPromise) {
    return inflightLogoPromise;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(RAPHAEL_LOGO_SRC);
  }

  inflightLogoPromise = new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      try {
        // Process at 640x640 intermediate resolution for ultra-fast decode & razor-sharp retina output
        const workSize = 640;
        const workCanvas = document.createElement('canvas');
        workCanvas.width = workSize;
        workCanvas.height = workSize;
        const workCtx = workCanvas.getContext('2d', {willReadFrequently: true});
        if (!workCtx) {
          cachedLogoUrl = RAPHAEL_LOGO_SRC;
          resolve(RAPHAEL_LOGO_SRC);
          return;
        }

        workCtx.clearRect(0, 0, workSize, workSize);
        workCtx.imageSmoothingEnabled = true;
        workCtx.imageSmoothingQuality = 'high';
        workCtx.drawImage(img, 0, 0, workSize, workSize);

        const imageData = workCtx.getImageData(0, 0, workSize, workSize);
        const bounds = processRaphaelLogoBuffer(imageData.data, workSize, workSize);
        workCtx.putImageData(imageData, 0, 0);

        const outSize = 512;
        const outCanvas = document.createElement('canvas');
        outCanvas.width = outSize;
        outCanvas.height = outSize;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          cachedLogoUrl = workCanvas.toDataURL('image/png');
          resolve(cachedLogoUrl);
          return;
        }

        outCtx.clearRect(0, 0, outSize, outSize);
        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = 'high';

        const placement = computeTightCropPlacement(bounds, workSize, outSize);
        outCtx.drawImage(
          workCanvas,
          placement.sx,
          placement.sy,
          placement.sw,
          placement.sh,
          placement.dx,
          placement.dy,
          placement.dw,
          placement.dh
        );

        cachedLogoUrl = outCanvas.toDataURL('image/png');
        resolve(cachedLogoUrl);
      } catch {
        cachedLogoUrl = RAPHAEL_LOGO_SRC;
        resolve(RAPHAEL_LOGO_SRC);
      } finally {
        inflightLogoPromise = null;
      }
    };

    img.onerror = () => {
      inflightLogoPromise = null;
      resolve(RAPHAEL_LOGO_SRC);
    };

    img.src = RAPHAEL_LOGO_SRC;
  });

  return inflightLogoPromise;
}
