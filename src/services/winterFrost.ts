export const WINTER_FROST_STORAGE_KEY = 'ryuxy_raphael_snow_enabled_v1';
export const WINTER_FROST_EVENT = 'ryuxy:winter-frost-changed';

export type FrostDepthLayer = 0 | 1 | 2; // 0 = far, 1 = mid, 2 = foreground bokeh

export interface FrostFlake {
  layer: FrostDepthLayer;
  x: number;
  y: number;
  radius: number;
  vy: number;
  vxBase: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  baseAlpha: number;
  shimmerFreq: number;
  shimmerPhase: number;
  tintIndex: 0 | 1; // 0 = #E8F7FF ice-white, 1 = #BAE6FD pale cyan
}

export interface FrostLayerConfig {
  farCount: number;
  midCount: number;
  fgCount: number;
  totalCount: number;
}

export interface ComposerFrostRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SnowImpactSpark {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export const SNOW_DUST_BINS = 42;
export const SNOW_DUST_MAX_PX = 4.6; // Delicate thin icy-white dusting (never a thick opaque wall)
export const SNOW_DUST_CORNER_INSET_PX = 14;

export function readStoredWinterFrostEnabled(): boolean {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(WINTER_FROST_STORAGE_KEY) : null;
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setStoredWinterFrostEnabled(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(WINTER_FROST_STORAGE_KEY, enabled ? '1' : '0');
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(WINTER_FROST_EVENT, {detail: {enabled}}));
    }
  } catch {
    // ignore event errors
  }
}

export function subscribeWinterFrostChange(onChange: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (event: Event) => {
    const detail = (event as CustomEvent<{enabled?: boolean}>).detail;
    if (typeof detail?.enabled === 'boolean') {
      onChange(detail.enabled);
    } else {
      onChange(readStoredWinterFrostEnabled());
    }
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === WINTER_FROST_STORAGE_KEY) {
      onChange(readStoredWinterFrostEnabled());
    }
  };
  window.addEventListener(WINTER_FROST_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(WINTER_FROST_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function getFrostLayerConfig(width: number): FrostLayerConfig {
  const isCompact = width < 640;
  const farCount = isCompact ? 26 : 40;
  const midCount = isCompact ? 20 : 30;
  const fgCount = isCompact ? 7 : 12;
  return {
    farCount,
    midCount,
    fgCount,
    totalCount: farCount + midCount + fgCount,
  };
}

export function createFrostFlake(
  layer: FrostDepthLayer,
  width: number,
  height: number,
  rng: () => number = Math.random,
  spawnAtTop = false
): FrostFlake {
  const x = rng() * width;
  const margin = layer === 2 ? 18 : 10;
  const y = spawnAtTop ? -margin - rng() * 24 : rng() * height;
  const tintIndex: 0 | 1 = rng() < 0.58 ? 0 : 1;

  if (layer === 0) {
    // Far layer: tiny, faint, slow-drifting specks (0.15 - 0.30 alpha)
    return {
      layer: 0,
      x,
      y,
      radius: 0.75 + rng() * 0.75,
      vy: 12 + rng() * 12,
      vxBase: (rng() - 0.45) * 4,
      swayAmp: 3 + rng() * 4,
      swayFreq: 0.35 + rng() * 0.3,
      swayPhase: rng() * Math.PI * 2,
      baseAlpha: 0.15 + rng() * 0.15,
      shimmerFreq: 0.6 + rng() * 0.7,
      shimmerPhase: rng() * Math.PI * 2,
      tintIndex,
    };
  }

  if (layer === 1) {
    // Mid layer: soft glowing micro-flakes with sine-wave sway & shimmer
    return {
      layer: 1,
      x,
      y,
      radius: 1.8 + rng() * 1.6,
      vy: 26 + rng() * 20,
      vxBase: 2 + (rng() - 0.42) * 8,
      swayAmp: 10 + rng() * 12,
      swayFreq: 0.55 + rng() * 0.45,
      swayPhase: rng() * Math.PI * 2,
      baseAlpha: 0.32 + rng() * 0.24,
      shimmerFreq: 1.1 + rng() * 1.1,
      shimmerPhase: rng() * Math.PI * 2,
      tintIndex,
    };
  }

  // Foreground layer: occasional larger, soft-focus bokeh flakes drifting faster with parallax
  return {
    layer: 2,
    x,
    y,
    radius: 5.5 + rng() * 5.0,
    vy: 48 + rng() * 26,
    vxBase: 6 + (rng() - 0.38) * 14,
    swayAmp: 18 + rng() * 18,
    swayFreq: 0.42 + rng() * 0.35,
    swayPhase: rng() * Math.PI * 2,
    baseAlpha: 0.18 + rng() * 0.16,
    shimmerFreq: 0.8 + rng() * 0.7,
    shimmerPhase: rng() * Math.PI * 2,
    tintIndex,
  };
}

export function createFrostFlakes(
  width: number,
  height: number,
  rng: () => number = Math.random
): FrostFlake[] {
  const cfg = getFrostLayerConfig(width);
  const flakes: FrostFlake[] = [];
  for (let i = 0; i < cfg.farCount; i++) {
    flakes.push(createFrostFlake(0, width, height, rng, false));
  }
  for (let i = 0; i < cfg.midCount; i++) {
    flakes.push(createFrostFlake(1, width, height, rng, false));
  }
  for (let i = 0; i < cfg.fgCount; i++) {
    flakes.push(createFrostFlake(2, width, height, rng, false));
  }
  return flakes;
}

export function createSnowDustBins(count: number = SNOW_DUST_BINS): Float32Array {
  return new Float32Array(count);
}

/**
 * Deposits a delicate, feathered puff of snow into the typing-box top-rim heightmap.
 * Clamped strictly to SNOW_DUST_MAX_PX so it stays a refined icy-white dusting.
 */
export function depositSnowOnBins(
  bins: Float32Array,
  normX: number,
  amount: number
): void {
  const n = bins.length;
  if (n === 0 || amount <= 0) return;
  const clampedNorm = Math.max(0, Math.min(1, normX));
  const idx = Math.min(n - 1, Math.floor(clampedNorm * n));

  const add = (i: number, delta: number) => {
    if (i < 0 || i >= n) return;
    // Softly feather edges so the ends of the rounded box taper down to zero
    const edgeDist = Math.min(i, n - 1 - i) / Math.max(1, n * 0.14);
    const edgeMask = Math.max(0.18, Math.min(1, edgeDist));
    bins[i] = Math.min(SNOW_DUST_MAX_PX * edgeMask, bins[i] + delta * edgeMask);
  };

  add(idx, amount * 0.52);
  add(idx - 1, amount * 0.24);
  add(idx + 1, amount * 0.24);
  add(idx - 2, amount * 0.08);
  add(idx + 2, amount * 0.08);
}

/**
 * Gently smooths adjacent dusting heights and applies subtle sublimation when thawed.
 */
export function relaxSnowDustBins(bins: Float32Array, dtSec: number, isThawed: boolean): void {
  const n = bins.length;
  if (n < 3) return;
  const safeDt = Math.max(0, Math.min(0.05, dtSec));
  const meltRate = isThawed ? 0.28 : 0.025;
  const blend = Math.min(0.18, safeDt * 1.1);

  for (let i = 1; i < n - 1; i++) {
    const avg = (bins[i - 1] + bins[i] * 2 + bins[i + 1]) * 0.25;
    const next = bins[i] + (avg - bins[i]) * blend - meltRate * safeDt;
    bins[i] = next > 0.01 ? next : 0;
  }
  bins[0] = Math.max(0, bins[0] - meltRate * safeDt);
  bins[n - 1] = Math.max(0, bins[n - 1] - meltRate * safeDt);
}

/**
 * Advances a flake and checks whether it lands on the top edge of the typing box.
 * Returns shimmer alpha plus optional landing hit coordinate when the flake settles.
 */
export function stepFrostFlake(
  flake: FrostFlake,
  dtSec: number,
  elapsedSec: number,
  width: number,
  height: number,
  rng: () => number = Math.random,
  targetRect: ComposerFrostRect | null = null
): {alpha: number; landedAt?: {x: number; y: number; normX: number; deposit: number}} {
  const safeDt = Math.max(0, Math.min(0.05, dtSec));
  const prevY = flake.y;
  const swayVelocity =
    flake.layer === 0
      ? Math.sin(elapsedSec * flake.swayFreq + flake.swayPhase) * flake.swayAmp * 0.3
      : Math.sin(elapsedSec * flake.swayFreq + flake.swayPhase) * flake.swayAmp;

  flake.x += (flake.vxBase + swayVelocity) * safeDt;
  flake.y += flake.vy * safeDt;

  let landedAt: {x: number; y: number; normX: number; deposit: number} | undefined;

  // Mid & foreground flakes (plus some far specks) physically land on the composer top border
  if (targetRect && targetRect.width > SNOW_DUST_CORNER_INSET_PX * 2) {
    const minX = targetRect.left + SNOW_DUST_CORNER_INSET_PX;
    const maxX = targetRect.right - SNOW_DUST_CORNER_INSET_PX;
    const landingSpan = maxX - minX;
    const landingChance = flake.layer === 2 ? 0.85 : flake.layer === 1 ? 0.72 : 0.28;
    if (
      flake.x >= minX &&
      flake.x <= maxX &&
      prevY <= targetRect.top + 3 &&
      flake.y >= targetRect.top + 0.5 &&
      rng() < landingChance
    ) {
      const normX = (flake.x - minX) / Math.max(1, landingSpan);
      const deposit = flake.layer === 2 ? 0.92 : flake.layer === 1 ? 0.55 : 0.24;
      landedAt = {x: flake.x, y: targetRect.top, normX, deposit};
      // Respawn cleanly above viewport so snow falls continuously onto the box
      flake.y = -(flake.radius * 2 + 8) - rng() * 28;
      flake.x = rng() * width;
    }
  }

  const pad = flake.radius * 2 + 8;
  if (!landedAt && flake.y > height + pad) {
    flake.y = -pad - rng() * 14;
    flake.x = rng() * width;
  }
  if (flake.x < -pad) flake.x = width + pad;
  if (flake.x > width + pad) flake.x = -pad;

  const shimmerWave = Math.sin(elapsedSec * flake.shimmerFreq + flake.shimmerPhase);
  const shimmerDepth = flake.layer === 1 ? 0.32 : flake.layer === 2 ? 0.18 : 0.14;
  const alpha = Math.max(0.06, Math.min(0.95, flake.baseAlpha * (1 + shimmerWave * shimmerDepth)));
  return {alpha, landedAt};
}

/**
 * Computes smooth freeze progression (0..1) for the typing box crystalline veins:
 * - While actively focused/typing, thaws inner frost smoothly down toward ~0.18 for crisp readability.
 * - After idle, creeps gradually inward back to 1.0 over ~7 seconds.
 */
export function advanceFreezeLevel(
  current: number,
  dtSec: number,
  isThawed: boolean
): number {
  const safeDt = Math.max(0, Math.min(0.1, dtSec));
  if (isThawed) {
    const target = 0.18;
    const rate = 2.6; // smooth ~0.8s thaw when user focuses or types
    return target + (current - target) * Math.exp(-rate * safeDt);
  }
  // Slowly creeps inward while idle
  return Math.min(1, current + safeDt * 0.14);
}
