import {
  normalizeRyuPose,
  STAGE_EXPRESSIONS,
  type RyuEvolutionStage,
  type RyuPose,
  type RyuSpritePose,
} from './ryuLogic';

export type RyuSheetId = 'stage1' | 'stage23' | 'dj_monarch';

export interface RyuSpriteCellSpec {
  sheet: RyuSheetId;
  row: number;
  col: number;
  resolvedPose: RyuSpritePose;
}

export const RYU_SHEET_URLS: Record<RyuSheetId, string> = {
  stage1: '/assets/aistudio/first_stage_expressions_transparent_83578450.png',
  stage23: '/assets/aistudio/two_dragon_expressions_transparent_085c212d.png',
  dj_monarch: '/assets/aistudio/1796998721219_71e2d3b2.png',
};

/**
 * Exact normalized valley-split boundaries measured from the 3 attached PNG sheets
 * so every sliced sprite preserves 100% of horns, wings, tails, and aura sparkles
 * with zero neighbor bleed.
 */
const SHEET1_ROWS = [0, 0.248, 0.4863, 0.7266, 1.0] as const;
const SHEET1_COLS = [0, 0.2279, 0.4753, 0.7135, 1.0] as const;

const SHEET2_LEFT_ROWS = [0, 0.336, 0.6449, 1.0] as const;
const SHEET2_RIGHT_ROWS = [0, 0.336, 0.6381, 1.0] as const;
const SHEET2_COLS = [0, 0.1714, 0.3343, 0.4989, 0.6652, 0.8365, 1.0] as const;

const SHEET3_LEFT_ROWS = [0, 0.2813, 0.5421, 0.771, 1.0] as const;
const SHEET3_RIGHT_ROWS = [0, 0.2999, 0.5499, 0.7819, 1.0] as const;
const SHEET3_COLS = [0, 0.2504, 0.4984, 0.754, 1.0] as const;

export interface PixelRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function getSpriteCellRect(
  sheet: RyuSheetId,
  row: number,
  col: number,
  imgWidth: number,
  imgHeight: number
): PixelRect {
  let y0 = 0;
  let y1 = 1;
  let x0 = 0;
  let x1 = 1;

  if (sheet === 'stage1') {
    const r = Math.max(0, Math.min(3, row));
    const c = Math.max(0, Math.min(3, col));
    y0 = SHEET1_ROWS[r];
    y1 = SHEET1_ROWS[r + 1];
    x0 = SHEET1_COLS[c];
    x1 = SHEET1_COLS[c + 1];
  } else if (sheet === 'stage23') {
    const r = Math.max(0, Math.min(2, row));
    const c = Math.max(0, Math.min(5, col));
    const rows = c < 3 ? SHEET2_LEFT_ROWS : SHEET2_RIGHT_ROWS;
    y0 = rows[r];
    y1 = rows[r + 1];
    x0 = SHEET2_COLS[c];
    x1 = SHEET2_COLS[c + 1];
  } else {
    const r = Math.max(0, Math.min(3, row));
    const c = Math.max(0, Math.min(3, col));
    const rows = c < 2 ? SHEET3_LEFT_ROWS : SHEET3_RIGHT_ROWS;
    y0 = rows[r];
    y1 = rows[r + 1];
    x0 = SHEET3_COLS[c];
    x1 = SHEET3_COLS[c + 1];
  }

  const sx = Math.floor(x0 * imgWidth);
  const sy = Math.floor(y0 * imgHeight);
  const ex = Math.ceil(x1 * imgWidth);
  const ey = Math.ceil(y1 * imgHeight);
  return {
    sx,
    sy,
    sw: Math.max(1, ex - sx),
    sh: Math.max(1, ey - sy),
  };
}

// Stage 1: Hatchling (Sheet 1, 4x4 = 16 sprites)
const STAGE1_GRID: Partial<Record<RyuSpritePose, readonly [number, number]>> = {
  idle_happy: [0, 0],
  curious_tilt: [0, 1],
  love_heart_eyes: [0, 2],
  cozy_sleep: [0, 3],
  excited_sparkle: [1, 0],
  sad_teary: [1, 1],
  fierce_crouch: [1, 2],
  anime_popcorn: [1, 3],
  manga_book: [2, 0],
  music_headphones: [2, 1],
  shocked_exclaim: [2, 2],
  shy_blush: [2, 3],
  cheeky_wink: [3, 0],
  dreaming_food: [3, 1],
  smug_proud: [3, 2],
  fast_flight: [3, 3],
};

// Stage 2: Drake (Sheet 2 cols 0–2 ONLY, 3x3 = 9 sprites)
const STAGE2_GRID: Partial<Record<RyuSpritePose, readonly [number, number]>> = {
  idle_happy: [0, 0],
  excited_sparkle: [0, 1],
  curious_tilt: [0, 2],
  manga_book: [1, 0],
  love_heart_eyes: [1, 1],
  cozy_sleep: [1, 2],
  sad_teary: [2, 0],
  blue_aura_surge: [2, 1],
  music_headphones: [2, 2],
};

// Stage 3: Dragon (Sheet 3 cols 2–3 ONLY, 4x2 = 8 crimson-gold armored dragon sprites)
const STAGE3_GRID: Partial<Record<RyuSpritePose, readonly [number, number]>> = {
  idle_happy: [0, 2],
  alert_gaze: [0, 3],
  monarch_rage: [1, 2],
  heartbreak_sad: [1, 3],
  curious_tilt: [2, 2],
  cozy_sleep: [2, 3],
  love_heart_eyes: [3, 2],
  overdrive_flame: [3, 3],
};

/**
 * Strictly stage-isolated sprite resolver:
 * - Stage 1 (Hatchling) resolves EXCLUSIVELY to Sheet 1 (`stage1`, cols 0–3).
 * - Stage 2 (Drake) resolves EXCLUSIVELY to Sheet 2 (`stage23`, cols 0–2).
 * - Stage 3 (Dragon) resolves EXCLUSIVELY to Sheet 3 (`dj_monarch`, cols 2–3).
 * Never mixes Hatchling, Drake, or DJ sprites across stages.
 */
export function resolveRyuSpriteSpec(
  stage: RyuEvolutionStage,
  rawPose: RyuPose
): RyuSpriteCellSpec {
  const pose = normalizeRyuPose(rawPose);

  if (stage === 1) {
    const direct = STAGE1_GRID[pose];
    if (direct) {
      return {sheet: 'stage1', row: direct[0], col: direct[1], resolvedPose: pose};
    }
    const fallbackMap: Partial<Record<RyuSpritePose, RyuSpritePose>> = {
      blue_aura_surge: 'fierce_crouch',
      overdrive_flame: 'excited_sparkle',
      monarch_overdrive: 'excited_sparkle',
      monarch_rage: 'fierce_crouch',
      alert_gaze: 'curious_tilt',
      heartbreak_sad: 'sad_teary',
    };
    const fb = fallbackMap[pose] ?? 'idle_happy';
    const fbCell = STAGE1_GRID[fb] ?? [0, 0];
    return {sheet: 'stage1', row: fbCell[0], col: fbCell[1], resolvedPose: fb};
  }

  if (stage === 2) {
    const direct = STAGE2_GRID[pose];
    if (direct) {
      return {sheet: 'stage23', row: direct[0], col: direct[1], resolvedPose: pose};
    }
    const fallbackMap: Partial<Record<RyuSpritePose, RyuSpritePose>> = {
      fierce_crouch: 'blue_aura_surge',
      overdrive_flame: 'blue_aura_surge',
      monarch_overdrive: 'blue_aura_surge',
      monarch_rage: 'blue_aura_surge',
      anime_popcorn: 'idle_happy',
      shocked_exclaim: 'curious_tilt',
      shy_blush: 'love_heart_eyes',
      cheeky_wink: 'excited_sparkle',
      smug_proud: 'excited_sparkle',
      dreaming_food: 'cozy_sleep',
      alert_gaze: 'curious_tilt',
      heartbreak_sad: 'sad_teary',
      fast_flight: 'blue_aura_surge',
    };
    const fb = fallbackMap[pose] ?? 'idle_happy';
    const fbCell = STAGE2_GRID[fb] ?? [0, 0];
    return {sheet: 'stage23', row: fbCell[0], col: fbCell[1], resolvedPose: fb};
  }

  // Stage 3: Dragon — exclusively Sheet 3 cols 2–3 crimson-gold armored dragon
  const direct = STAGE3_GRID[pose];
  if (direct) {
    return {sheet: 'dj_monarch', row: direct[0], col: direct[1], resolvedPose: pose};
  }
  const fallbackMap: Partial<Record<RyuSpritePose, RyuSpritePose>> = {
    excited_sparkle: 'overdrive_flame',
    monarch_overdrive: 'overdrive_flame',
    blue_aura_surge: 'overdrive_flame',
    fierce_crouch: 'monarch_rage',
    sad_teary: 'heartbreak_sad',
    shocked_exclaim: 'alert_gaze',
    manga_book: 'alert_gaze',
    music_headphones: 'idle_happy',
    anime_popcorn: 'idle_happy',
    shy_blush: 'love_heart_eyes',
    cheeky_wink: 'idle_happy',
    smug_proud: 'overdrive_flame',
    dreaming_food: 'cozy_sleep',
    fast_flight: 'overdrive_flame',
  };
  const fb = fallbackMap[pose] ?? 'idle_happy';
  const fbCell = STAGE3_GRID[fb] ?? [0, 2];
  return {sheet: 'dj_monarch', row: fbCell[0], col: fbCell[1], resolvedPose: fb};
}

/**
 * Smart outer-edge BFS flood-fill + smooth luminance-alpha feathering pass.
 * Converts border-connected #000000 black background pixels to alpha = 0 while
 * keeping Ryu's interior dark navy scales 100% opaque and preserving smooth
 * anti-aliased glowing fire & sparkle edges.
 */
export function processSpriteTransparencyBuffer(
  data: Uint8ClampedArray,
  width: number,
  height: number
): {minX: number; minY: number; maxX: number; maxY: number; hasContent: boolean} {
  const total = width * height;
  const exterior = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBgCandidate = (idx: number): boolean => {
    const o = idx * 4;
    const a = data[o + 3];
    if (a < 18) return true;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    return maxC <= 18 && maxC - minC <= 8;
  };

  let hasOpaqueBlackEdge = false;
  const enqueue = (idx: number) => {
    if (exterior[idx] === 0 && isBgCandidate(idx)) {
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

        if (lum < 32 && chroma < 12) {
          const factor = Math.max(0, Math.min(1, (lum - 10) / 22));
          data[o + 3] = Math.round(a * factor);
        }
      }
    }
  }

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let hasContent = false;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 14) {
        hasContent = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {minX, minY, maxX, maxY, hasContent};
}

// ---------------------------------------------------------------------------
// Runtime Browser Image Loader & Memory Sprite Cache (60fps instant lookup)
// ---------------------------------------------------------------------------
const loadedSheetPromises = new Map<RyuSheetId, Promise<HTMLImageElement>>();
const processedSpriteCache = new Map<string, string>();
const inflightSlicePromises = new Map<string, Promise<string>>();

export function getSpriteCacheKey(spec: RyuSpriteCellSpec): string {
  return `${spec.sheet}:${spec.row}:${spec.col}`;
}

export function getCachedRyuSpriteUrl(stage: RyuEvolutionStage, pose: RyuPose): string | null {
  const spec = resolveRyuSpriteSpec(stage, pose);
  return processedSpriteCache.get(getSpriteCacheKey(spec)) ?? null;
}

function loadSpriteSheetImage(sheet: RyuSheetId): Promise<HTMLImageElement> {
  const existing = loadedSheetPromises.get(sheet);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      loadedSheetPromises.delete(sheet);
      reject(err);
    };
    img.src = RYU_SHEET_URLS[sheet];
  });

  loadedSheetPromises.set(sheet, promise);
  return promise;
}

function sliceAndProcessCell(
  img: HTMLImageElement,
  spec: RyuSpriteCellSpec,
  outputSize = 256
): string {
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  const rect = getSpriteCellRect(spec.sheet, spec.row, spec.col, imgW, imgH);

  const workCanvas = document.createElement('canvas');
  workCanvas.width = rect.sw;
  workCanvas.height = rect.sh;
  const workCtx = workCanvas.getContext('2d', {willReadFrequently: true});
  if (!workCtx) return RYU_SHEET_URLS[spec.sheet];

  workCtx.clearRect(0, 0, rect.sw, rect.sh);
  workCtx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, rect.sw, rect.sh);

  const imageData = workCtx.getImageData(0, 0, rect.sw, rect.sh);
  const bounds = processSpriteTransparencyBuffer(imageData.data, rect.sw, rect.sh);
  workCtx.putImageData(imageData, 0, 0);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outputSize;
  outCanvas.height = outputSize;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return workCanvas.toDataURL('image/png');

  outCtx.clearRect(0, 0, outputSize, outputSize);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  const pad = Math.round(outputSize * 0.04);
  const avail = outputSize - pad * 2;

  if (bounds.hasContent) {
    const cw = bounds.maxX - bounds.minX + 1;
    const ch = bounds.maxY - bounds.minY + 1;
    const scale = Math.min(avail / cw, avail / ch);
    const dw = cw * scale;
    const dh = ch * scale;
    const dx = (outputSize - dw) * 0.5;
    const dy = (outputSize - dh) * 0.55;
    outCtx.drawImage(workCanvas, bounds.minX, bounds.minY, cw, ch, dx, dy, dw, dh);
  } else {
    const scale = Math.min(avail / rect.sw, avail / rect.sh);
    const dw = rect.sw * scale;
    const dh = rect.sh * scale;
    outCtx.drawImage(
      workCanvas,
      0,
      0,
      rect.sw,
      rect.sh,
      (outputSize - dw) * 0.5,
      (outputSize - dh) * 0.5,
      dw,
      dh
    );
  }

  return outCanvas.toDataURL('image/png');
}

export async function getProcessedRyuSpriteUrl(
  stage: RyuEvolutionStage,
  pose: RyuPose
): Promise<string> {
  if (typeof document === 'undefined') return '';
  const spec = resolveRyuSpriteSpec(stage, pose);
  const cacheKey = getSpriteCacheKey(spec);

  const cached = processedSpriteCache.get(cacheKey);
  if (cached) return cached;

  const inflight = inflightSlicePromises.get(cacheKey);
  if (inflight) return inflight;

  const task = loadSpriteSheetImage(spec.sheet)
    .then((img) => {
      const dataUrl = sliceAndProcessCell(img, spec, 256);
      processedSpriteCache.set(cacheKey, dataUrl);
      inflightSlicePromises.delete(cacheKey);
      return dataUrl;
    })
    .catch((err) => {
      inflightSlicePromises.delete(cacheKey);
      throw err;
    });

  inflightSlicePromises.set(cacheKey, task);
  return task;
}

export function prefetchRyuSprites(
  stage: RyuEvolutionStage,
  poses: readonly RyuPose[]
): void {
  if (typeof window === 'undefined') return;
  for (const p of poses) {
    void getProcessedRyuSpriteUrl(stage, p).catch(() => {
      // ignore transient network errors
    });
  }
}

const warmedStages = new Set<RyuEvolutionStage>();

/** Pre-slice & cache every transparent frame of the active stage once during browser idle time */
export function prefetchAllCoreRyuSprites(activeStage: RyuEvolutionStage): void {
  if (typeof window === 'undefined' || warmedStages.has(activeStage)) return;
  warmedStages.add(activeStage);

  const runWarm = () => {
    prefetchRyuSprites(activeStage, STAGE_EXPRESSIONS[activeStage]);
  };

  if (typeof (window as Window & {requestIdleCallback?: (cb: () => void) => number}).requestIdleCallback === 'function') {
    (window as Window & {requestIdleCallback: (cb: () => void) => number}).requestIdleCallback(runWarm);
  } else {
    window.setTimeout(runWarm, 220);
  }
}
