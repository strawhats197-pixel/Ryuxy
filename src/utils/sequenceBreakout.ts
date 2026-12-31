import type {CollectorEmblemKey} from '../services/collectorEmblems';

export type BreakoutFrameStyle =
  | 'minimal_ring'
  | 'orbital_arc'
  | 'halo_frost'
  | 'halo_garnet'
  | 'octagon_amethyst'
  | 'halo_sapphire'
  | 'compass_solar'
  | 'opal_halo'
  | 'halo_sovereign_gold'
  | 'sovereign_rose'
  | 'sentinel_hex'
  | 'monarch_sovereign';

export type BreakoutParticleMode =
  | 'none'
  | 'frost_stars'
  | 'crimson_embers'
  | 'amethyst_glints'
  | 'astral_stars'
  | 'solar_embers'
  | 'prismatic_stars'
  | 'imperial_sparks'
  | 'ruby_orbs'
  | 'sapphire_glints';

export interface BreakoutFrameSpec {
  readonly key: CollectorEmblemKey;
  readonly frameStyle: BreakoutFrameStyle;
  readonly cardinalSpireCount: number;
  readonly diagonalPipCount: number;
  readonly vertexPipCount: number;
  readonly particleMode: BreakoutParticleMode;
  readonly particleCount: number;
  readonly particleColors: readonly [string, string, string];
  readonly glowInnerRgba: string;
  readonly glowOuterRgba: string;
}

export interface ReplayAssemblyStageTimings {
  readonly outerFrameStartMs: number;
  readonly outerFrameDurationMs: number;
  readonly spiresStartMs: number;
  readonly spiresDurationMs: number;
  readonly coreStartMs: number;
  readonly coreDurationMs: number;
  readonly ambientStartMs: number;
  readonly idleFloatDurationMs: number;
}

export const REPLAY_ASSEMBLY_TIMINGS: ReplayAssemblyStageTimings = Object.freeze({
  outerFrameStartMs: 0,
  outerFrameDurationMs: 380,
  spiresStartMs: 140,
  spiresDurationMs: 340, // 140ms -> 480ms
  coreStartMs: 220,
  coreDurationMs: 360, // 220ms -> 580ms
  ambientStartMs: 500,
  idleFloatDurationMs: 4500,
});

export const BREAKOUT_FRAME_SPECS: Readonly<Record<CollectorEmblemKey, BreakoutFrameSpec>> =
  Object.freeze({
    newbie: Object.freeze({
      key: 'newbie',
      frameStyle: 'minimal_ring',
      cardinalSpireCount: 0,
      diagonalPipCount: 0,
      vertexPipCount: 0,
      particleMode: 'none',
      particleCount: 0,
      particleColors: ['#CBD5E1', '#94A3B8', '#64748B'] as const,
      glowInnerRgba: 'rgba(203, 213, 225, 0.22)',
      glowOuterRgba: 'rgba(148, 163, 184, 0.10)',
    }),
    wanderer: Object.freeze({
      key: 'wanderer',
      frameStyle: 'orbital_arc',
      cardinalSpireCount: 0,
      diagonalPipCount: 0,
      vertexPipCount: 2,
      particleMode: 'none',
      particleCount: 0,
      particleColors: ['#7CC4B8', '#2DD4BF', '#0F766E'] as const,
      glowInnerRgba: 'rgba(45, 212, 191, 0.24)',
      glowOuterRgba: 'rgba(124, 196, 184, 0.10)',
    }),
    otaku: Object.freeze({
      key: 'otaku',
      frameStyle: 'halo_frost',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'frost_stars',
      particleCount: 5,
      particleColors: ['#7DD3FC', '#38BDF8', '#1E4E8C'] as const,
      glowInnerRgba: 'rgba(125, 211, 252, 0.28)',
      glowOuterRgba: 'rgba(30, 78, 140, 0.14)',
    }),
    conqueror: Object.freeze({
      key: 'conqueror',
      frameStyle: 'halo_garnet',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'crimson_embers',
      particleCount: 5,
      particleColors: ['#991B1B', '#71717A', '#52525B'] as const,
      glowInnerRgba: 'rgba(153, 27, 27, 0.30)',
      glowOuterRgba: 'rgba(82, 82, 91, 0.16)',
    }),
    knight: Object.freeze({
      key: 'knight',
      frameStyle: 'halo_garnet',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'crimson_embers',
      particleCount: 5,
      particleColors: ['#991B1B', '#71717A', '#52525B'] as const,
      glowInnerRgba: 'rgba(153, 27, 27, 0.30)',
      glowOuterRgba: 'rgba(82, 82, 91, 0.16)',
    }),
    elite: Object.freeze({
      key: 'elite',
      frameStyle: 'octagon_amethyst',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'amethyst_glints',
      particleCount: 4,
      particleColors: ['#D1D5DB', '#FB923C', '#C2410C'] as const,
      glowInnerRgba: 'rgba(194, 65, 12, 0.28)',
      glowOuterRgba: 'rgba(209, 213, 219, 0.12)',
    }),
    transcended: Object.freeze({
      key: 'transcended',
      frameStyle: 'halo_sapphire',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'astral_stars',
      particleCount: 6,
      particleColors: ['#FDE68A', '#D9BA78', '#B45309'] as const,
      glowInnerRgba: 'rgba(217, 186, 120, 0.30)',
      glowOuterRgba: 'rgba(180, 83, 9, 0.14)',
    }),
    mythic: Object.freeze({
      key: 'mythic',
      frameStyle: 'compass_solar',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'solar_embers',
      particleCount: 6,
      particleColors: ['#6EE7B7', '#10B981', '#374151'] as const,
      glowInnerRgba: 'rgba(16, 185, 129, 0.30)',
      glowOuterRgba: 'rgba(55, 65, 81, 0.14)',
    }),
    seeker: Object.freeze({
      key: 'seeker',
      frameStyle: 'opal_halo',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'prismatic_stars',
      particleCount: 6,
      particleColors: ['#F1F5F9', '#E7D5A8', '#CBD5E1'] as const,
      glowInnerRgba: 'rgba(241, 245, 249, 0.30)',
      glowOuterRgba: 'rgba(231, 213, 168, 0.14)',
    }),
    emperor: Object.freeze({
      key: 'emperor',
      frameStyle: 'halo_sovereign_gold',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'imperial_sparks',
      particleCount: 6,
      particleColors: ['#A855F7', '#7C3AED', '#0F0C29'] as const,
      glowInnerRgba: 'rgba(124, 58, 237, 0.34)',
      glowOuterRgba: 'rgba(15, 12, 41, 0.22)',
    }),
    transcended_apex: Object.freeze({
      key: 'transcended_apex',
      frameStyle: 'sovereign_rose',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'ruby_orbs',
      particleCount: 6,
      particleColors: ['#D9BA78', '#FDE68A', '#9F1239'] as const,
      glowInnerRgba: 'rgba(159, 18, 57, 0.28)',
      glowOuterRgba: 'rgba(217, 186, 120, 0.14)',
    }),
    sentinel: Object.freeze({
      key: 'sentinel',
      frameStyle: 'sentinel_hex',
      cardinalSpireCount: 2,
      diagonalPipCount: 0,
      vertexPipCount: 0,
      particleMode: 'sapphire_glints',
      particleCount: 4,
      particleColors: ['#E0F2FE', '#7DD3FC', '#38BDF8'] as const,
      glowInnerRgba: 'rgba(56, 189, 248, 0.26)',
      glowOuterRgba: 'rgba(30, 64, 175, 0.11)',
    }),
    monarch: Object.freeze({
      key: 'monarch',
      frameStyle: 'monarch_sovereign',
      cardinalSpireCount: 4,
      diagonalPipCount: 4,
      vertexPipCount: 0,
      particleMode: 'ruby_orbs',
      particleCount: 6,
      particleColors: ['#FFF7F5', '#F2C9BC', '#E11D48'] as const,
      glowInnerRgba: 'rgba(225, 29, 72, 0.26)',
      glowOuterRgba: 'rgba(190, 18, 60, 0.12)',
    }),
  });

export interface PerimeterParticleSeed {
  readonly leftPct: number;
  readonly topPct: number;
  readonly dxPx: number;
  readonly dyPx: number;
  readonly sizePx: number;
  readonly delayMs: number;
  readonly durationSec: number;
}

/**
 * Balanced outer-perimeter positions strictly outside the circular dial so
 * particles twinkle and drift cleanly around the breakout frame without
 * obscuring the watch medallion artwork.
 */
export const PERIMETER_PARTICLE_SEEDS: readonly PerimeterParticleSeed[] = Object.freeze([
  {leftPct: 8, topPct: 14, dxPx: -6, dyPx: -10, sizePx: 6.5, delayMs: 520, durationSec: 3.6},
  {leftPct: 92, topPct: 16, dxPx: 6, dyPx: -11, sizePx: 6, delayMs: 680, durationSec: 4.0},
  {leftPct: 93, topPct: 82, dxPx: 7, dyPx: -10, sizePx: 6.5, delayMs: 840, durationSec: 3.8},
  {leftPct: 7, topPct: 84, dxPx: -7, dyPx: -10, sizePx: 6.5, delayMs: 960, durationSec: 4.2},
  {leftPct: 77, topPct: 3, dxPx: 5, dyPx: -10, sizePx: 5.5, delayMs: 1120, durationSec: 3.5},
  {leftPct: 23, topPct: 5, dxPx: -5, dyPx: -10, sizePx: 5.5, delayMs: 1260, durationSec: 4.1},
]);

export function getBreakoutFrameSpec(key: CollectorEmblemKey): BreakoutFrameSpec {
  return BREAKOUT_FRAME_SPECS[key] ?? BREAKOUT_FRAME_SPECS.newbie;
}

/**
 * Generates exact regular-polygon vertex coordinates around (cx, cy).
 */
export function buildRegularPolygonPoints(
  sides: number,
  radius: number,
  cx = 60,
  cy = 60,
  startAngleDeg = -90
): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i += 1) {
    const rad = ((startAngleDeg + (360 / sides) * i) * Math.PI) / 180;
    const x = cx + radius * Math.cos(rad);
    const y = cy + radius * Math.sin(rad);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return pts.join(' ');
}

/**
 * Generates an octagram (8-pointed star) polygon whose INNER valleys strictly
 * clear the circular medallion radius (innerR >= 61.6 in 0..120 space).
 */
export function buildOctagramPoints(
  outerR: number,
  innerR: number,
  cx = 60,
  cy = 60
): string {
  const pts: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const rad = ((-90 + i * 22.5) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(rad)).toFixed(2)},${(cy + r * Math.sin(rad)).toFixed(2)}`);
  }
  return pts.join(' ');
}

export function getPolygonVertices(
  sides: number,
  radius: number,
  cx = 60,
  cy = 60,
  startAngleDeg = -90
): Array<{x: number; y: number; angleDeg: number}> {
  const out: Array<{x: number; y: number; angleDeg: number}> = [];
  for (let i = 0; i < sides; i += 1) {
    const angleDeg = startAngleDeg + (360 / sides) * i;
    const rad = (angleDeg * Math.PI) / 180;
    out.push({
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
      angleDeg,
    });
  }
  return out;
}
