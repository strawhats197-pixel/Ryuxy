export const RAPHAEL_CYCLE_SECONDS = 6.0;

export type RaphaelSigilPhase =
  | 'bloom'
  | 'swirl_in'
  | 'locked'
  | 'dissolve_vortex'
  | 'sparkles';

export interface RaphaelSigilFrameState {
  t: number;
  phase: RaphaelSigilPhase;
  /** 00:00–00:95: 6 curved cyan-white filaments + 6-point starburst core */
  bloomVis: number;
  bloomProgress: number;
  /** Thin glowing golden inner ring intersecting the 6 blooming filaments */
  goldRingVis: number;
  /** 00:65–01:85: Swirling golden-ivory crescent brushstroke coalescing into cradle */
  brushSwirlInVis: number;
  brushSwirlInProgress: number;
  /** Downward-pointing spear (↓) descending from above and hovering above top star point */
  spearVis: number;
  /** Normalized drop distance (1 = high above, 0 = settled in hover position) */
  spearDropOffset: number;
  /** 01:15–04:95: Locked winged crescent & 4-point star emblem */
  sigilVis: number;
  orbScale: number;
  crescentScale: number;
  wingSpread: number;
  starScale: number;
  tasselExtend: number;
  motesAlpha: number;
  radiantBoost: number;
  /** 04:55–05:65: Translucent golden crescent dissolve vortex (transparent center) */
  vortexVis: number;
  vortexProgress: number;
  /** 04:95–06:00: Drifting gold-mint sparkles & fading wisps */
  disperseVis: number;
  disperseProgress: number;
}

export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const u = clamp01((x - edge0) / (edge1 - edge0));
  return u * u * (3 - 2 * u);
}

export function normalizeCycleTime(rawTime: number): number {
  if (!Number.isFinite(rawTime)) return 0;
  const mod = rawTime % RAPHAEL_CYCLE_SECONDS;
  return mod < 0 ? mod + RAPHAEL_CYCLE_SECONDS : mod;
}

export function computeRaphaelSigilFrame(rawTime: number): RaphaelSigilFrameState {
  const t = normalizeCycleTime(rawTime);

  // Phase 1: 0.00s - 0.95s — 6-filament cyan-white starburst bloom + thin glowing golden ring
  const bloomIn = smoothstep(0.0, 0.22, t);
  const bloomOut = 1 - smoothstep(0.72, 1.12, t);
  const bloomVis = clamp01(bloomIn * bloomOut);
  const bloomProgress = smoothstep(0.0, 0.88, t);
  const goldRingVis = clamp01(smoothstep(0.08, 0.34, t) * (1 - smoothstep(0.76, 1.15, t)));

  // Phase 2: 0.65s - 1.85s — Swirling golden-ivory crescent brushstroke + descending downward spear
  const brushIn = smoothstep(0.62, 0.96, t);
  const brushOut = 1 - smoothstep(1.42, 1.92, t);
  const brushSwirlInVis = clamp01(brushIn * brushOut);
  const brushSwirlInProgress = smoothstep(0.62, 1.88, t);

  // Downward-pointing spear (↓) appears around 0.78s, descends smoothly into hover by 1.85s,
  // stays locked through 4.45s, and dissolves with the emblem around 4.85s
  const spearVis = clamp01(smoothstep(0.76, 1.05, t) * (1 - smoothstep(4.52, 4.92, t)));
  const spearDropOffset = 1 - smoothstep(0.78, 1.82, t);

  // Phase 3: 1.12s - 4.90s — Locked Winged Crescent, Jade Orb, Elongated 4-Point Star & Ribbon Tassel
  const sigilIn = smoothstep(1.12, 1.86, t);
  const sigilOut = 1 - smoothstep(4.48, 4.94, t);
  const sigilVis = clamp01(sigilIn * sigilOut);

  const lockP = smoothstep(1.12, 1.98, t);
  const pulseUp = smoothstep(4.05, 4.48, t);
  const pulseDown = 1 - smoothstep(4.52, 4.96, t);
  const radiantBoost = clamp01(pulseUp * pulseDown);

  const orbScale = 0.48 + 0.52 * lockP + radiantBoost * 0.08;
  const crescentScale = 0.84 + 0.16 * lockP + radiantBoost * 0.03;
  const wingSpread = smoothstep(1.18, 2.02, t);
  const starScale = 0.52 + 0.48 * smoothstep(1.15, 1.92, t) + radiantBoost * 0.12;
  const tasselExtend = smoothstep(1.38, 2.08, t);
  const motesAlpha = clamp01(smoothstep(1.5, 2.15, t) * (1 - smoothstep(4.55, 5.0, t)));

  // Phase 4a: 4.52s - 5.60s — Swirling golden crescent brushstroke dissolve vortex (NO black ball!)
  const vortexIn = smoothstep(4.52, 4.86, t);
  const vortexOut = 1 - smoothstep(5.26, 5.66, t);
  const vortexVis = clamp01(vortexIn * vortexOut);
  const vortexProgress = smoothstep(4.52, 5.66, t);

  // Phase 4b: 4.90s - 6.00s — Golden wisps & drifting gold-mint sparkles fading to seamless loop
  const disperseProgress = clamp01((t - 4.9) / 1.08);
  const disperseVis =
    t >= 4.9
      ? clamp01(smoothstep(4.9, 5.18, t) * (1 - smoothstep(5.68, 5.98, t)))
      : 0;

  let phase: RaphaelSigilPhase;
  if (t < 0.82) {
    phase = 'bloom';
  } else if (t < 1.85) {
    phase = 'swirl_in';
  } else if (t < 4.55) {
    phase = 'locked';
  } else if (t < 5.38) {
    phase = 'dissolve_vortex';
  } else {
    phase = 'sparkles';
  }

  return {
    t,
    phase,
    bloomVis,
    bloomProgress,
    goldRingVis,
    brushSwirlInVis,
    brushSwirlInProgress,
    spearVis,
    spearDropOffset,
    sigilVis,
    orbScale,
    crescentScale,
    wingSpread,
    starScale,
    tasselExtend,
    motesAlpha,
    radiantBoost,
    vortexVis,
    vortexProgress,
    disperseVis,
    disperseProgress,
  };
}
