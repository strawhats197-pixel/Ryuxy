import type {SequenceNumber} from '../services/xpConstants';

/** Ascending progression order displayed left-to-right on the 10-dot rail (Seq 9 -> Seq 0). */
export const SEQUENCE_ORDER_ASC: readonly SequenceNumber[] = Object.freeze([
  9, 8, 7, 6, 5, 4, 3, 2, 1, 0,
]);

export type ForgeChoreographyKey =
  | 'titanium_wipe'
  | 'compass_hairline'
  | 'optical_slit'
  | 'cobalt_pitch'
  | 'octagonal_trace'
  | 'escapement_phase'
  | 'solar_eclipse_rim'
  | 'opal_refraction'
  | 'void_blackout'
  | 'apex_masterpiece';

export type HorologyHairlineKind =
  | 'degree'
  | 'compass'
  | 'octagon'
  | 'escapement';

export interface ForgeChoreographySpec {
  readonly sequenceNumber: SequenceNumber;
  readonly key: ForgeChoreographyKey;
  readonly label: string;
  /** Duration of the main studio optical reveal in ms (1200–1350ms, poise around ~1.25s). */
  readonly durationMs: number;
  /** Primary refined metallic highlight hex. */
  readonly primary: string;
  /** Secondary tinted studio rim hex. */
  readonly secondary: string;
  /** Deep shadow/ambient wash hex. */
  readonly deep: string;
  /** Specular softbox core hex. */
  readonly core: string;
  /** Crest rack-focus & weighted 3D entrance animation class defined in index.css. */
  readonly crestMotionClass: string;
  /** Subtle ambient spotlight opacity (restrained quiet luxury: 0.14–0.26). */
  readonly spotlightOpacity: number;
  /** Ultra-soft bokeh dust mote count (strictly 8–10 max). */
  readonly idleParticleCount: number;
  /** Whisper-thin 0.75px horological calibration SVG overlay variant. */
  readonly hairlineKind: HorologyHairlineKind;
  /** Whether the crest rests with a subtle continuous warm holographic sheen (Seq 0). */
  readonly idleHolographicSheen: boolean;
}

export const FORGE_CHOREOGRAPHY_SPECS: Readonly<
  Record<SequenceNumber, ForgeChoreographySpec>
> = Object.freeze({
  9: Object.freeze({
    sequenceNumber: 9,
    key: 'titanium_wipe',
    label: 'Cold-Titanium Studio Wipe',
    durationMs: 1200,
    primary: '#E2E8F0',
    secondary: '#94A3B8',
    deep: '#334155',
    core: '#FFFFFF',
    crestMotionClass: 'rx-horo-crest-titanium',
    spotlightOpacity: 0.15,
    idleParticleCount: 8,
    hairlineKind: 'degree',
    idleHolographicSheen: false,
  }),
  8: Object.freeze({
    sequenceNumber: 8,
    key: 'compass_hairline',
    label: 'Glacial-Jade Compass Lock',
    durationMs: 1240,
    primary: '#99F6E4',
    secondary: '#2DD4BF',
    deep: '#0F766E',
    core: '#F0FDFA',
    crestMotionClass: 'rx-horo-crest-standard',
    spotlightOpacity: 0.16,
    idleParticleCount: 8,
    hairlineKind: 'compass',
    idleHolographicSheen: false,
  }),
  7: Object.freeze({
    sequenceNumber: 7,
    key: 'optical_slit',
    label: 'Arctic Optical Slit & Anamorphic Flare',
    durationMs: 1250,
    primary: '#7DD3FC',
    secondary: '#38BDF8',
    deep: '#0C4A6E',
    core: '#F0F9FF',
    crestMotionClass: 'rx-horo-crest-standard',
    spotlightOpacity: 0.18,
    idleParticleCount: 8,
    hairlineKind: 'degree',
    idleHolographicSheen: false,
  }),
  6: Object.freeze({
    sequenceNumber: 6,
    key: 'cobalt_pitch',
    label: 'Weighted Cobalt Pitch-In',
    durationMs: 1280,
    primary: '#A5B4FC',
    secondary: '#6366F1',
    deep: '#1E1B4B',
    core: '#EEF2FF',
    crestMotionClass: 'rx-horo-crest-cobalt',
    spotlightOpacity: 0.19,
    idleParticleCount: 9,
    hairlineKind: 'degree',
    idleHolographicSheen: false,
  }),
  5: Object.freeze({
    sequenceNumber: 5,
    key: 'octagonal_trace',
    label: 'Amethyst Octagonal Hairline Trace',
    durationMs: 1280,
    primary: '#E9D5FF',
    secondary: '#A855F7',
    deep: '#4C1D95',
    core: '#FAF5FF',
    crestMotionClass: 'rx-horo-crest-standard',
    spotlightOpacity: 0.2,
    idleParticleCount: 9,
    hairlineKind: 'octagon',
    idleHolographicSheen: false,
  }),
  4: Object.freeze({
    sequenceNumber: 4,
    key: 'escapement_phase',
    label: 'Emerald Dual-Escapement Phase Lock',
    durationMs: 1280,
    primary: '#6EE7B7',
    secondary: '#10B981',
    deep: '#064E3B',
    core: '#ECFDF5',
    crestMotionClass: 'rx-horo-crest-standard',
    spotlightOpacity: 0.2,
    idleParticleCount: 9,
    hairlineKind: 'escapement',
    idleHolographicSheen: false,
  }),
  3: Object.freeze({
    sequenceNumber: 3,
    key: 'solar_eclipse_rim',
    label: 'Warm Backlit Solar-Eclipse Rim',
    durationMs: 1320,
    primary: '#FDE68A',
    secondary: '#F59E0B',
    deep: '#78350F',
    core: '#FFFBEB',
    crestMotionClass: 'rx-horo-crest-eclipse-rim',
    spotlightOpacity: 0.22,
    idleParticleCount: 9,
    hairlineKind: 'degree',
    idleHolographicSheen: false,
  }),
  2: Object.freeze({
    sequenceNumber: 2,
    key: 'opal_refraction',
    label: 'Iridescent Opal-Pearl Foil Refraction',
    durationMs: 1320,
    primary: '#F5D0FE',
    secondary: '#BAE6FD',
    deep: '#4C1D95',
    core: '#FFFDF9',
    crestMotionClass: 'rx-horo-crest-opal',
    spotlightOpacity: 0.21,
    idleParticleCount: 10,
    hairlineKind: 'degree',
    idleHolographicSheen: false,
  }),
  1: Object.freeze({
    sequenceNumber: 1,
    key: 'void_blackout',
    label: 'Void-Obsidian Blackout Ignition',
    durationMs: 1340,
    primary: '#E9D5FF',
    secondary: '#9333EA',
    deep: '#1E103B',
    core: '#FAF5FF',
    crestMotionClass: 'rx-horo-crest-void',
    spotlightOpacity: 0.23,
    idleParticleCount: 10,
    hairlineKind: 'degree',
    idleHolographicSheen: false,
  }),
  0: Object.freeze({
    sequenceNumber: 0,
    key: 'apex_masterpiece',
    label: 'Apex Dual Anamorphic Rose-Gold Sweep',
    durationMs: 1350,
    primary: '#F2C9BC',
    secondary: '#E11D48',
    deep: '#6B0F26',
    core: '#FFF7F5',
    crestMotionClass: 'rx-horo-crest-apex',
    spotlightOpacity: 0.25,
    idleParticleCount: 10,
    hairlineKind: 'degree',
    idleHolographicSheen: true,
  }),
});

export const MAX_STUDIO_TILT_DEG = 10;

export function getForgeChoreographySpec(seq: SequenceNumber): ForgeChoreographySpec {
  return FORGE_CHOREOGRAPHY_SPECS[seq] ?? FORGE_CHOREOGRAPHY_SPECS[9];
}

/**
 * Step along the ascending Sequence rail (Seq 9 -> Seq 0).
 * Clamps cleanly at Seq 9 (prev) and Seq 0 (next) so edge chevrons dim accurately.
 */
export function getAdjacentSequence(
  current: SequenceNumber,
  direction: 'prev' | 'next'
): SequenceNumber {
  const idx = SEQUENCE_ORDER_ASC.indexOf(current);
  if (idx === -1) return current;
  if (direction === 'prev') {
    return SEQUENCE_ORDER_ASC[Math.max(0, idx - 1)];
  }
  return SEQUENCE_ORDER_ASC[Math.min(SEQUENCE_ORDER_ASC.length - 1, idx + 1)];
}

/**
 * Determine whether a touch/pointer drag qualifies as a horizontal swipe navigation gesture.
 * Strictly requires |dx| > thresholdPx (48) and |dx| > |dy| * axisRatio (1.4).
 */
export function classifySwipeGesture(
  dx: number,
  dy: number,
  thresholdPx = 48,
  axisRatio = 1.4
): 'left' | 'right' | null {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX <= thresholdPx || absX <= absY * axisRatio) {
    return null;
  }
  return dx < 0 ? 'left' : 'right';
}

export interface TiltResult {
  rotateX: number;
  rotateY: number;
  glareX: number;
  glareY: number;
  /** Subtle angled reflection degree derived from horizontal tilt. */
  sheenDeg: number;
}

/**
 * Map normalized pointer offset (-1..1, -1..1) inside the emblem stage to damped 3D tilt angles
 * (clamped at +/- maxDeg, defaulting to 10deg) and live metallic glare coordinates (0..100).
 */
export function computeTiltAngles(
  normX: number,
  normY: number,
  maxDeg = MAX_STUDIO_TILT_DEG
): TiltResult {
  const cx = Math.max(-1, Math.min(1, Number.isFinite(normX) ? normX : 0));
  const cy = Math.max(-1, Math.min(1, Number.isFinite(normY) ? normY : 0));
  return {
    rotateX: Number((-cy * maxDeg).toFixed(2)),
    rotateY: Number((cx * maxDeg).toFixed(2)),
    glareX: Number(((cx * 0.5 + 0.5) * 100).toFixed(1)),
    glareY: Number(((cy * 0.5 + 0.5) * 100).toFixed(1)),
    sheenDeg: Number((118 + cx * 32 - cy * 14).toFixed(1)),
  };
}

/** Convert #RRGGBB hex string into "r, g, b" tuple for canvas rgba() strings. */
export function hexToRgbTuple(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '255, 255, 255';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return '255, 255, 255';
  }
  return `${r}, ${g}, ${b}`;
}

/** Deterministic PRNG (Mulberry32) so whisper-quiet studio bokeh dust positions stay composed. */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
