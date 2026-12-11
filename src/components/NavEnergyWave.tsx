import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
import {getWaveEvolutionProfile} from '../services/part2Logic';
import {StaffRole, StaffSettings} from '../types/anime';
import {
  AstralRankBadge,
  getAstralRankTierKey,
  getLuxuryFrameKey,
  LuxuryFrameKey,
} from './AstralRankBadge';

export interface NavWavePalette {
  c0: string;
  c1: string;
  c2: string;
  c3: string;
  c4: string;
  glow: string;
  coreBg: string;
  ringBorder: string;
}

const DEFAULT_CRIMSON_WAVE: NavWavePalette = {
  c0: '#FEF08A',
  c1: '#FBBF24',
  c2: '#F43F5E',
  c3: '#E11D48',
  c4: '#FFFFFF',
  glow: 'rgba(251, 191, 36, 0.45)',
  coreBg: 'radial-gradient(circle at 50% 30%, rgba(244, 63, 94, 0.24), rgba(9, 12, 20, 0.98) 74%)',
  ringBorder: 'rgba(244, 63, 94, 0.78)',
};

const COAT_WAVE_PALETTES: Record<LuxuryFrameKey, NavWavePalette> = {
  monarch: {
    c0: '#FEF08A',
    c1: '#FBBF24',
    c2: '#F43F5E',
    c3: '#E11D48',
    c4: '#FFFBEB',
    glow: 'rgba(251, 191, 36, 0.48)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.26), rgba(244, 63, 94, 0.2) 50%, rgba(9, 12, 20, 0.98) 78%)',
    ringBorder: 'rgba(251, 191, 36, 0.86)',
  },
  sentinel: {
    c0: '#99F6E4',
    c1: '#2DD4BF',
    c2: '#14B8A6',
    c3: '#8B5CF6',
    c4: '#C084FC',
    glow: 'rgba(20, 184, 166, 0.56)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(20, 184, 166, 0.26), rgba(139, 92, 246, 0.18) 50%, rgba(9, 14, 22, 0.98) 78%)',
    ringBorder: 'rgba(45, 212, 191, 0.78)',
  },
  transcendent: {
    c0: '#F8FAFC',
    c1: '#FEF08A',
    c2: '#FBBF24',
    c3: '#34D399',
    c4: '#A7F3D0',
    glow: 'rgba(251, 191, 36, 0.5)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.24), rgba(52, 211, 153, 0.16) 50%, rgba(10, 14, 12, 0.98) 78%)',
    ringBorder: 'rgba(254, 240, 138, 0.76)',
  },
  celestial: {
    c0: '#E0F2FE',
    c1: '#7DD3FC',
    c2: '#38BDF8',
    c3: '#0284C7',
    c4: '#BAE6FD',
    glow: 'rgba(56, 189, 248, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.24), rgba(2, 132, 199, 0.16) 50%, rgba(8, 16, 28, 0.98) 78%)',
    ringBorder: 'rgba(56, 189, 248, 0.72)',
  },
  eclipse: {
    c0: '#F3E8FF',
    c1: '#C084FC',
    c2: '#A855F7',
    c3: '#7C3AED',
    c4: '#EC4899',
    glow: 'rgba(168, 85, 247, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(192, 132, 252, 0.24), rgba(124, 58, 237, 0.15) 50%, rgba(12, 10, 24, 0.98) 78%)',
    ringBorder: 'rgba(192, 132, 252, 0.68)',
  },
  nova: {
    c0: '#FFE4E6',
    c1: '#FB7185',
    c2: '#F43F5E',
    c3: '#EC4899',
    c4: '#FDA4AF',
    glow: 'rgba(244, 63, 94, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(244, 63, 94, 0.24), rgba(236, 72, 153, 0.14) 50%, rgba(14, 10, 18, 0.98) 78%)',
    ringBorder: 'rgba(251, 113, 133, 0.68)',
  },
  flame: {
    c0: '#FEF08A',
    c1: '#FBBF24',
    c2: '#F97316',
    c3: '#EA580C',
    c4: '#FDE047',
    glow: 'rgba(249, 115, 22, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.24), rgba(249, 115, 22, 0.15) 50%, rgba(14, 11, 10, 0.98) 78%)',
    ringBorder: 'rgba(251, 146, 60, 0.68)',
  },
  ember: {
    c0: '#FEF3C7',
    c1: '#FBBF24',
    c2: '#FB923C',
    c3: '#D97706',
    c4: '#FDBA74',
    glow: 'rgba(251, 146, 60, 0.46)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.2), rgba(217, 119, 6, 0.14) 50%, rgba(14, 11, 10, 0.98) 78%)',
    ringBorder: 'rgba(251, 146, 60, 0.64)',
  },
  spark: {
    c0: '#F8FAFC',
    c1: '#E2E8F0',
    c2: '#CBD5E1',
    c3: '#94A3B8',
    c4: '#F1F5F9',
    glow: 'rgba(203, 213, 225, 0.34)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(226, 232, 240, 0.16), rgba(148, 163, 184, 0.08) 50%, rgba(10, 13, 20, 0.98) 78%)',
    ringBorder: 'rgba(203, 213, 225, 0.52)',
  },
};

export function resolveNavWavePalette(coatKey: LuxuryFrameKey | null): NavWavePalette {
  if (!coatKey) return DEFAULT_CRIMSON_WAVE;
  return COAT_WAVE_PALETTES[coatKey] ?? DEFAULT_CRIMSON_WAVE;
}

export function detectStaffAuraEligibility(params: {
  uid?: string | null;
  role?: StaffRole;
  isOwner?: boolean;
  isAdmin?: boolean;
  sentinelUids?: string[];
  staffSettings?: Partial<StaffSettings> | null;
}): {isMonarch: boolean; isSentinel: boolean; effectiveRole: StaffRole} {
  const uid = params.uid || '';
  const roleNorm = String(params.role || '').trim().toLowerCase();
  const isMonarch =
    Boolean(params.isOwner) ||
    roleNorm === 'owner' ||
    roleNorm === 'monarch';

  const sentinelPool = new Set<string>([
    ...(Array.isArray(params.sentinelUids) ? params.sentinelUids : []),
    ...(Array.isArray(params.staffSettings?.sentinelUids) ? params.staffSettings!.sentinelUids! : []),
    ...(params.staffSettings?.sentinelUid ? [params.staffSettings.sentinelUid] : []),
  ]);

  const isSentinel =
    !isMonarch &&
    (Boolean(params.isAdmin) ||
      roleNorm === 'admin' ||
      roleNorm === 'sentinel' ||
      (Boolean(uid) && sentinelPool.has(uid)));

  const effectiveRole: StaffRole = isMonarch ? 'owner' : isSentinel ? 'admin' : 'member';
  return {isMonarch, isSentinel, effectiveRole};
}

export function resolveUserWaveCoatKey(params: {
  rank: string;
  coatMode?: 'rank' | 'role';
  uid?: string | null;
  role?: StaffRole;
  isOwner?: boolean;
  isAdmin?: boolean;
  sentinelUids?: string[];
  staffSettings?: Partial<StaffSettings> | null;
}): LuxuryFrameKey {
  const {effectiveRole} = detectStaffAuraEligibility(params);
  if (params.coatMode === 'rank') {
    return getAstralRankTierKey(params.rank);
  }
  return getLuxuryFrameKey(params.rank, effectiveRole);
}

const NAV_BAR_HEIGHT = 54;
const NAV_BAR_CORNER_R = 27;
const NAV_WAVE_TOP_PAD = 10;
const NAV_WAVE_SIDE_PAD = 0;

/**
 * Up to 5 harmonic wave filaments scaled per tier evolution:
 * - Strand 1: smooth base carrier wave
 * - Strand 2: counter-flowing braid strand
 * - Strand 3: faster interference corona strand
 * - Strand 4: elevated harmonic aurora/razor ribbon
 * - Strand 5: supreme molten highlight filament (Monarch)
 */
const STRAND_SPECS = [
  {amp: 1.25, freq: 3, speed: 0.052, basePhase: 0.35, radialBias: 0, opacity: 0.94},
  {amp: 1.45, freq: 4, speed: -0.044, basePhase: 1.85, radialBias: 0, opacity: 0.9},
  {amp: 1.05, freq: 5, speed: 0.072, basePhase: 3.15, radialBias: 0.42, opacity: 0.78},
  {amp: 1.2, freq: 6, speed: -0.064, basePhase: 4.5, radialBias: 0.78, opacity: 0.74},
  {amp: 0.85, freq: 7, speed: 0.088, basePhase: 0.95, radialBias: 1.15, opacity: 0.82},
] as const;

interface WaveBaseSample {
  x: number;
  y: number;
  nx: number;
  ny: number;
}

function shouldPauseWaveMotion(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  const prefersReduced =
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  const isDataSaver =
    document.documentElement.getAttribute('data-data-saver') === 'true';
  return prefersReduced || isDataSaver;
}

function buildStadiumPillPath(
  width: number,
  height: number,
  cornerR: number,
  offsetX = NAV_WAVE_SIDE_PAD,
  offsetY = NAV_WAVE_TOP_PAD
): string {
  const w = Math.max(120, width);
  const h = Math.max(40, height);
  const r = Math.min(cornerR, Math.min(w, h) / 2);
  return [
    `M ${(r + offsetX).toFixed(2)} ${offsetY.toFixed(2)}`,
    `L ${(w - r + offsetX).toFixed(2)} ${offsetY.toFixed(2)}`,
    `A ${r} ${r} 0 0 1 ${(w + offsetX).toFixed(2)} ${(r + offsetY).toFixed(2)}`,
    `L ${(w + offsetX).toFixed(2)} ${(h - r + offsetY).toFixed(2)}`,
    `A ${r} ${r} 0 0 1 ${(w - r + offsetX).toFixed(2)} ${(h + offsetY).toFixed(2)}`,
    `L ${(r + offsetX).toFixed(2)} ${(h + offsetY).toFixed(2)}`,
    `A ${r} ${r} 0 0 1 ${offsetX.toFixed(2)} ${(h - r + offsetY).toFixed(2)}`,
    `L ${offsetX.toFixed(2)} ${(r + offsetY).toFixed(2)}`,
    `A ${r} ${r} 0 0 1 ${(r + offsetX).toFixed(2)} ${offsetY.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function evalCapsuleTopHalfSample(
  u: number,
  width: number,
  height: number,
  cornerR: number
): WaveBaseSample {
  const w = Math.max(120, width);
  const h = Math.max(40, height);
  const r = Math.min(cornerR, Math.min(w, h) / 2);
  const arcLen = (Math.PI / 2) * r;
  const topLen = Math.max(0, w - 2 * r);
  const totalArc = 2 * arcLen + topLen;
  const s = Math.max(0, Math.min(totalArc, u * totalArc));

  if (s <= arcLen) {
    const alpha = arcLen > 0 ? s / arcLen : 0;
    const theta = Math.PI + alpha * (Math.PI / 2);
    const nx = Math.cos(theta);
    const ny = Math.sin(theta);
    return {
      x: r + r * nx,
      y: r + r * ny,
      nx,
      ny,
    };
  }

  if (s <= arcLen + topLen) {
    return {
      x: r + (s - arcLen),
      y: 0,
      nx: 0,
      ny: -1,
    };
  }

  const alpha = arcLen > 0 ? (s - arcLen - topLen) / arcLen : 1;
  const theta = -Math.PI / 2 + alpha * (Math.PI / 2);
  const nx = Math.cos(theta);
  const ny = Math.sin(theta);
  return {
    x: w - r + r * nx,
    y: r + r * ny,
    nx,
    ny,
  };
}

function buildTopSineWavePath(
  width: number,
  height: number,
  cornerR: number,
  phase: number,
  amplitude: number,
  cycles: number,
  radialBias = 0,
  offsetX = NAV_WAVE_SIDE_PAD,
  offsetY = NAV_WAVE_TOP_PAD
): string {
  const w = Math.max(120, width);
  const h = Math.max(40, height);
  const r = Math.min(cornerR, Math.min(w, h) / 2);
  const steps = 108;
  const parts: string[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const sample = evalCapsuleTopHalfSample(u, w, h, r);
    const envelope = Math.pow(Math.sin(Math.PI * u), 0.72);
    const normalOffset =
      envelope * (radialBias + amplitude * Math.sin(u * Math.PI * 2 * cycles - phase));
    const px = sample.x + offsetX + sample.nx * normalOffset;
    const py = sample.y + offsetY + sample.ny * normalOffset;
    parts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
  }

  return parts.join(' ');
}

function buildPentagonWaveSamples(
  cx: number,
  cy: number,
  radius: number,
  cornerRadius: number
): WaveBaseSample[] {
  const bottomVertexDeg = 96;
  const vertices: {x: number; y: number}[] = [];
  for (let k = 0; k < 5; k += 1) {
    const rad = ((bottomVertexDeg + k * 72) * Math.PI) / 180;
    vertices.push({
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    });
  }

  const rawPoints: {x: number; y: number}[] = [];
  const edgeSubSteps = 14;
  const cornerSubSteps = 14;

  for (let i = 0; i < 5; i += 1) {
    const prev = vertices[(i + 4) % 5];
    const curr = vertices[i];
    const next = vertices[(i + 1) % 5];

    const vInX = prev.x - curr.x;
    const vInY = prev.y - curr.y;
    const lenIn = Math.hypot(vInX, vInY) || 1;
    const vOutX = next.x - curr.x;
    const vOutY = next.y - curr.y;
    const lenOut = Math.hypot(vOutX, vOutY) || 1;

    const trim = Math.min(cornerRadius, lenIn * 0.36, lenOut * 0.36);
    const pStart = {
      x: curr.x + (vInX / lenIn) * trim,
      y: curr.y + (vInY / lenIn) * trim,
    };
    const pEnd = {
      x: curr.x + (vOutX / lenOut) * trim,
      y: curr.y + (vOutY / lenOut) * trim,
    };

    for (let s = 0; s < cornerSubSteps; s += 1) {
      const t = s / cornerSubSteps;
      const mt = 1 - t;
      rawPoints.push({
        x: mt * mt * pStart.x + 2 * mt * t * curr.x + t * t * pEnd.x,
        y: mt * mt * pStart.y + 2 * mt * t * curr.y + t * t * pEnd.y,
      });
    }

    const afterNext = vertices[(i + 2) % 5];
    const nInX = curr.x - next.x;
    const nInY = curr.y - next.y;
    const nLenIn = Math.hypot(nInX, nInY) || 1;
    const nOutX = afterNext.x - next.x;
    const nOutY = afterNext.y - next.y;
    const nLenOut = Math.hypot(nOutX, nOutY) || 1;
    const nextTrim = Math.min(cornerRadius, nLenIn * 0.36, nLenOut * 0.36);
    const nextPStart = {
      x: next.x + (nInX / nLenIn) * nextTrim,
      y: next.y + (nInY / nLenIn) * nextTrim,
    };

    for (let s = 0; s < edgeSubSteps; s += 1) {
      const t = s / edgeSubSteps;
      rawPoints.push({
        x: pEnd.x + (nextPStart.x - pEnd.x) * t,
        y: pEnd.y + (nextPStart.y - pEnd.y) * t,
      });
    }
  }

  const total = rawPoints.length;
  return rawPoints.map((pt, idx) => {
    const prev = rawPoints[(idx - 1 + total) % total];
    const next = rawPoints[(idx + 1) % total];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    let nx = ty / tLen;
    let ny = -tx / tLen;
    const rx = pt.x - cx;
    const ry = pt.y - cy;
    if (nx * rx + ny * ry < 0) {
      nx = -nx;
      ny = -ny;
    }
    return {x: pt.x, y: pt.y, nx, ny};
  });
}

function samplesToClosedPath(samples: WaveBaseSample[]): string {
  return (
    samples
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ') + ' Z'
  );
}

function buildClosedWaveStrandPath(
  samples: WaveBaseSample[],
  amp: number,
  freq: number,
  phase: number,
  radialBias = 0
): string {
  const total = samples.length;
  const parts: string[] = [];
  for (let i = 0; i < total; i += 1) {
    const u = i / total;
    const s = samples[i];
    const offset = radialBias + amp * Math.sin(u * Math.PI * 2 * freq - phase);
    const px = s.x + s.nx * offset;
    const py = s.y + s.ny * offset;
    parts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(2)} ${py.toFixed(2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

function evalClosedSamplePoint(
  samples: WaveBaseSample[],
  u: number,
  amp: number,
  freq: number,
  phase: number,
  radialBias = 0
): {x: number; y: number} {
  const total = samples.length;
  const normU = ((u % 1) + 1) % 1;
  const idx = Math.min(total - 1, Math.floor(normU * total));
  const s = samples[idx];
  const offset = radialBias + amp * Math.sin(normU * Math.PI * 2 * freq - phase);
  return {
    x: s.x + s.nx * offset,
    y: s.y + s.ny * offset,
  };
}

function buildCircleWaveSamples(
  cx: number,
  cy: number,
  radius: number,
  steps = 120
): WaveBaseSample[] {
  const out: WaveBaseSample[] = [];
  for (let i = 0; i < steps; i += 1) {
    const theta = (i / steps) * Math.PI * 2;
    const nx = Math.cos(theta);
    const ny = Math.sin(theta);
    out.push({
      x: cx + radius * nx,
      y: cy + radius * ny,
      nx,
      ny,
    });
  }
  return out;
}

function star4Path(cx: number, cy: number, outerR: number, innerR = outerR * 0.34): string {
  return [
    `M ${cx.toFixed(2)} ${(cy - outerR).toFixed(2)}`,
    `L ${(cx + innerR).toFixed(2)} ${(cy - innerR).toFixed(2)}`,
    `L ${(cx + outerR).toFixed(2)} ${cy.toFixed(2)}`,
    `L ${(cx + innerR).toFixed(2)} ${(cy + innerR).toFixed(2)}`,
    `L ${cx.toFixed(2)} ${(cy + outerR).toFixed(2)}`,
    `L ${(cx - innerR).toFixed(2)} ${(cy + innerR).toFixed(2)}`,
    `L ${(cx - outerR).toFixed(2)} ${cy.toFixed(2)}`,
    `L ${(cx - innerR).toFixed(2)} ${(cy - innerR).toFixed(2)} Z`,
  ].join(' ');
}

export const PentagonActiveMedallion: React.FC<{
  coatKey: LuxuryFrameKey | null;
  enabled: boolean;
}> = ({coatKey, enabled}) => {
  const uid = useId().replace(/:/g, '');
  const palette = resolveNavWavePalette(coatKey);
  const evolution = getWaveEvolutionProfile(coatKey);
  const strandRefs = useRef<(SVGPathElement | null)[]>([null, null, null, null, null]);
  const particleRefs = useRef<(SVGCircleElement | null)[]>([null, null, null, null, null, null]);

  const pentagonSamples = useMemo(
    () => buildPentagonWaveSamples(29, 29, 23.4, 5.0),
    []
  );

  const rigidPath = useMemo(
    () => samplesToClosedPath(pentagonSamples),
    [pentagonSamples]
  );

  const initialStrands = useMemo(
    () =>
      STRAND_SPECS.slice(0, evolution.strands).map((spec, idx) =>
        buildClosedWaveStrandPath(
          pentagonSamples,
          evolution.strands === 1 ? spec.amp * 0.72 : spec.amp,
          spec.freq,
          spec.basePhase,
          idx === 0 ? 0 : spec.radialBias
        )
      ),
    [pentagonSamples, evolution.strands]
  );

  const strandColors = [palette.c1, palette.c2, palette.c0, palette.c3, palette.c4];

  useEffect(() => {
    if (!enabled) return;
    if (shouldPauseWaveMotion()) {
      initialStrands.forEach((d, idx) => {
        strandRefs.current[idx]?.setAttribute('d', d);
      });
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const frames60 = (now - startTs) / 16.6667;
      for (let i = 0; i < evolution.strands; i += 1) {
        const spec = STRAND_SPECS[i];
        const amp = evolution.strands === 1 ? spec.amp * 0.72 : spec.amp;
        strandRefs.current[i]?.setAttribute(
          'd',
          buildClosedWaveStrandPath(
            pentagonSamples,
            amp,
            spec.freq,
            spec.basePhase + frames60 * spec.speed,
            i === 0 ? 0 : spec.radialBias
          )
        );
      }

      if (evolution.accentMotif === 'ember_sparks') {
        for (let p = 0; p < 2; p += 1) {
          const u = (p * 0.5 + frames60 * 0.0026) % 1;
          const pt = evalClosedSamplePoint(
            pentagonSamples,
            u,
            STRAND_SPECS[0].amp * 0.72,
            STRAND_SPECS[0].freq,
            STRAND_SPECS[0].basePhase + frames60 * STRAND_SPECS[0].speed
          );
          particleRefs.current[p]?.setAttribute('cx', pt.x.toFixed(2));
          particleRefs.current[p]?.setAttribute('cy', pt.y.toFixed(2));
        }
      } else if (
        evolution.accentMotif === 'star_motes' ||
        evolution.accentMotif === 'crown_crest'
      ) {
        const count = evolution.accentMotif === 'crown_crest' ? 4 : 6;
        for (let p = 0; p < count; p += 1) {
          const dir = p % 2 === 0 ? 1 : -1;
          const u = ((p / count + dir * frames60 * 0.0014) % 1 + 1) % 1;
          const pt = evalClosedSamplePoint(pentagonSamples, u, 1.4, 3, frames60 * 0.04, 2.2);
          particleRefs.current[p]?.setAttribute('cx', pt.x.toFixed(2));
          particleRefs.current[p]?.setAttribute('cy', pt.y.toFixed(2));
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled, pentagonSamples, initialStrands, evolution.strands, evolution.accentMotif]);

  return (
    <div className="relative w-[58px] h-[58px] pointer-events-none select-none">
      <svg
        key={coatKey || 'default'}
        viewBox="0 0 58 58"
        fill="none"
        className="w-full h-full overflow-visible"
        style={{
          filter: enabled
            ? `drop-shadow(0 0 6px ${palette.glow}) drop-shadow(0 6px 12px rgba(0,0,0,0.88))`
            : 'drop-shadow(0 6px 12px rgba(0,0,0,0.8))',
        }}
      >
        <defs>
          <linearGradient id={`rx-pent-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.c1} />
            <stop offset="48%" stopColor={palette.c2} />
            <stop offset="100%" stopColor={palette.c3} />
          </linearGradient>
          <radialGradient id={`rx-pent-core-${uid}`} cx="50%" cy="42%" r="58%">
            <stop offset="0%" stopColor={palette.c1} stopOpacity={enabled ? '0.2' : '0.07'} />
            <stop offset="52%" stopColor={palette.c2} stopOpacity={enabled ? '0.1' : '0.03'} />
            <stop offset="100%" stopColor="#090c14" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Crisp solid obsidian pentagon core */}
        <path d={rigidPath} fill="#090c14" fillOpacity="0.98" />
        <path d={rigidPath} fill={`url(#rx-pent-core-${uid})`} />

        {/* Subtle metallic base rim locking the 5-sided geometry */}
        <path
          d={rigidPath}
          stroke={enabled ? `url(#rx-pent-rim-${uid})` : 'rgba(255, 255, 255, 0.28)'}
          strokeWidth="1.2"
          strokeOpacity={enabled ? '0.52' : '0.88'}
          strokeLinejoin="round"
        />

        {/* Sentinel Twin Symmetrical Astral Wing-Fin Arcs flanking the pentagon */}
        {enabled && evolution.accentMotif === 'wing_fins' && (
          <g opacity="0.9">
            <path
              d="M5 24C2.5 28 2.5 34 6 39M3 29L7.5 30.5M4 34L8 34.5"
              stroke={palette.c1}
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <path
              d="M53 24C55.5 28 55.5 34 52 39M55 29L50.5 30.5M54 34L50 34.5"
              stroke={palette.c3}
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Monarch Sculpted 3-Point Imperial Crown-Crest Peaks */}
        {enabled && evolution.accentMotif === 'crown_crest' && (
          <g>
            <path
              d="M21 7.5L24.5 2L29 5.5L33.5 2L37 7.5"
              stroke={palette.c0}
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="29" cy="1.8" r="1.25" fill={palette.c2} />
            <circle cx="24.5" cy="1.9" r="0.95" fill={palette.c0} />
            <circle cx="33.5" cy="1.9" r="0.95" fill={palette.c0} />
          </g>
        )}

        {/* Tier-scaled active wave strands */}
        {enabled &&
          initialStrands.map((d, idx) => (
            <path
              key={idx}
              ref={(el) => {
                strandRefs.current[idx] = el;
              }}
              d={d}
              fill="none"
              stroke={strandColors[idx % strandColors.length]}
              strokeWidth={evolution.strokeWidth}
              strokeOpacity={STRAND_SPECS[idx].opacity}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

        {/* Nova 4 Pulsing Star-Flare Nodes */}
        {enabled &&
          evolution.accentMotif === 'star_flares' &&
          [
            {x: 29, y: 4.5},
            {x: 52.5, y: 21.5},
            {x: 44, y: 50},
            {x: 5.5, y: 21.5},
          ].map((pt, idx) => (
            <path
              key={idx}
              d={star4Path(pt.x, pt.y, 2.3)}
              fill={idx % 2 === 0 ? palette.c0 : palette.c2}
              className="rx-star-twinkle"
              style={{animationDelay: `${idx * 0.45}s`}}
            />
          ))}

        {/* Celestial 5 Ice-Diamond Constellation Glints */}
        {enabled &&
          evolution.accentMotif === 'diamond_glints' &&
          [
            {x: 29, y: 4},
            {x: 53, y: 21},
            {x: 44, y: 50},
            {x: 14, y: 50},
            {x: 5, y: 21},
          ].map((pt, idx) => (
            <path
              key={idx}
              d={star4Path(pt.x, pt.y, 2.1)}
              fill={idx === 0 ? palette.c0 : palette.c2}
              className="rx-star-twinkle"
              style={{animationDelay: `${idx * 0.38}s`}}
            />
          ))}

        {/* Gliding Particles: Ember sparks / Transcendent star-motes / Monarch gold dust */}
        {enabled &&
          (evolution.accentMotif === 'ember_sparks' ||
            evolution.accentMotif === 'star_motes' ||
            evolution.accentMotif === 'crown_crest') &&
          Array.from({
            length:
              evolution.accentMotif === 'ember_sparks'
                ? 2
                : evolution.accentMotif === 'crown_crest'
                ? 4
                : 6,
          }).map((_, idx) => (
            <circle
              key={idx}
              ref={(el) => {
                particleRefs.current[idx] = el;
              }}
              cx="29"
              cy="6"
              r={evolution.accentMotif === 'ember_sparks' ? '1.35' : '1.05'}
              fill={idx % 2 === 0 ? palette.c0 : palette.c3}
              opacity="0.95"
            />
          ))}
      </svg>
    </div>
  );
};

export const NavPerimeterEnergyWave: React.FC<{
  coatKey: LuxuryFrameKey | null;
  enabled: boolean;
}> = ({coatKey, enabled}) => {
  const uid = useId().replace(/:/g, '');
  const hostRef = useRef<HTMLDivElement | null>(null);
  const strandRefs = useRef<(SVGPathElement | null)[]>([null, null, null, null, null]);
  const particleRefs = useRef<(SVGCircleElement | null)[]>([null, null, null, null, null, null]);
  const palette = resolveNavWavePalette(coatKey);
  const evolution = getWaveEvolutionProfile(coatKey);

  const [size, setSize] = useState<{width: number; height: number}>({
    width: 344,
    height: NAV_BAR_HEIGHT,
  });

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 20) {
        setSize({width: Math.round(rect.width), height: Math.round(rect.height)});
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const svgW = size.width;
  const svgH = size.height + NAV_WAVE_TOP_PAD + 4;

  const stadiumPath = useMemo(
    () => buildStadiumPillPath(size.width, size.height, NAV_BAR_CORNER_R, 0, NAV_WAVE_TOP_PAD),
    [size.width, size.height]
  );

  const initialStrands = useMemo(
    () =>
      STRAND_SPECS.slice(0, evolution.strands).map((spec, idx) =>
        buildTopSineWavePath(
          size.width,
          size.height,
          NAV_BAR_CORNER_R,
          spec.basePhase,
          evolution.strands === 1 ? spec.amp * 0.72 : spec.amp,
          spec.freq,
          idx === 0 ? 0 : spec.radialBias,
          0,
          NAV_WAVE_TOP_PAD
        )
      ),
    [size.width, size.height, evolution.strands]
  );

  useEffect(() => {
    if (!enabled) return;
    if (shouldPauseWaveMotion()) {
      initialStrands.forEach((d, idx) => {
        strandRefs.current[idx]?.setAttribute('d', d);
      });
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const frames60 = (now - startTs) / 16.6667;
      for (let i = 0; i < evolution.strands; i += 1) {
        const spec = STRAND_SPECS[i];
        const amp = evolution.strands === 1 ? spec.amp * 0.72 : spec.amp;
        strandRefs.current[i]?.setAttribute(
          'd',
          buildTopSineWavePath(
            size.width,
            size.height,
            NAV_BAR_CORNER_R,
            spec.basePhase + frames60 * spec.speed,
            amp,
            spec.freq,
            i === 0 ? 0 : spec.radialBias,
            0,
            NAV_WAVE_TOP_PAD
          )
        );
      }

      if (
        evolution.accentMotif === 'ember_sparks' ||
        evolution.accentMotif === 'star_motes' ||
        evolution.accentMotif === 'crown_crest'
      ) {
        const count =
          evolution.accentMotif === 'ember_sparks'
            ? 2
            : evolution.accentMotif === 'crown_crest'
            ? 4
            : 6;
        for (let p = 0; p < count; p += 1) {
          const u = (0.08 + 0.84 * (((p / count + frames60 * 0.002) % 1 + 1) % 1));
          const sample = evalCapsuleTopHalfSample(u, size.width, size.height, NAV_BAR_CORNER_R);
          const env = Math.pow(Math.sin(Math.PI * u), 0.72);
          const offset = env * (1.2 * Math.sin(u * Math.PI * 6 - frames60 * 0.05) + 0.6);
          const px = sample.x + sample.nx * offset;
          const py = sample.y + NAV_WAVE_TOP_PAD + sample.ny * offset;
          particleRefs.current[p]?.setAttribute('cx', px.toFixed(2));
          particleRefs.current[p]?.setAttribute('cy', py.toFixed(2));
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled, size.width, size.height, initialStrands, evolution.strands, evolution.accentMotif]);

  const strandGradIds = [
    `rx-top-strand1-${uid}`,
    `rx-top-strand2-${uid}`,
    `rx-top-strand3-${uid}`,
    `rx-top-strand4-${uid}`,
    `rx-top-strand5-${uid}`,
  ];
  const strandColors = [palette.c1, palette.c2, palette.c0, palette.c3, palette.c4];

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible"
    >
      {/* Solid Dark Obsidian Stadium-Pill Interior */}
      <div className="absolute inset-0 rounded-full overflow-hidden bg-[#090c14]/98 backdrop-blur-2xl">
        {enabled && <div className="rx-nav-glint" />}
      </div>

      {/* Luminous Metallic Rim + Tier-Evolved Electric Strands */}
      <svg
        key={coatKey || 'default'}
        viewBox={`0 0 ${svgW} ${svgH}`}
        fill="none"
        preserveAspectRatio="none"
        className="absolute -top-[10px] left-0 w-full overflow-visible"
        style={{
          height: `${svgH}px`,
          filter: enabled ? `drop-shadow(0 0 6px ${palette.glow})` : undefined,
        }}
      >
        <defs>
          <linearGradient id={`rx-pill-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.c1} />
            <stop offset="32%" stopColor={palette.c2} />
            <stop offset="56%" stopColor={palette.c0} />
            <stop offset="82%" stopColor={palette.c3} />
            <stop offset="100%" stopColor={palette.c1} />
          </linearGradient>
          {strandColors.map((color, idx) => (
            <linearGradient key={idx} id={strandGradIds[idx]} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={color} stopOpacity="0" />
              <stop offset="8%" stopColor={color} stopOpacity="1" />
              <stop offset="92%" stopColor={color} stopOpacity="1" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>

        {/* Stadium-pill metallic base rim */}
        <path
          d={stadiumPath}
          stroke={enabled ? `url(#rx-pill-rim-${uid})` : 'rgba(255, 255, 255, 0.22)'}
          strokeWidth={enabled ? '1.35' : '1.1'}
          strokeOpacity={enabled ? '0.68' : '0.85'}
        />

        {/* Sentinel Edge Astral Wing-Fin Accents */}
        {enabled && evolution.accentMotif === 'wing_fins' && (
          <g opacity="0.86">
            <path
              d={`M 3 ${NAV_WAVE_TOP_PAD + 14} C -3 ${NAV_WAVE_TOP_PAD + 20} -3 ${NAV_WAVE_TOP_PAD + 32} 3 ${NAV_WAVE_TOP_PAD + 39}`}
              stroke={palette.c1}
              strokeWidth="1.25"
              strokeLinecap="round"
            />
            <path
              d={`M ${svgW - 3} ${NAV_WAVE_TOP_PAD + 14} C ${svgW + 3} ${NAV_WAVE_TOP_PAD + 20} ${svgW + 3} ${NAV_WAVE_TOP_PAD + 32} ${svgW - 3} ${NAV_WAVE_TOP_PAD + 39}`}
              stroke={palette.c3}
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Monarch Top Crown-Crest Accent on Nav Perimeter */}
        {enabled && evolution.accentMotif === 'crown_crest' && (
          <g>
            <path
              d={`M ${svgW * 0.5 - 12} ${NAV_WAVE_TOP_PAD} L ${svgW * 0.5 - 6} ${NAV_WAVE_TOP_PAD - 4.5} L ${svgW * 0.5} ${NAV_WAVE_TOP_PAD - 1.5} L ${svgW * 0.5 + 6} ${NAV_WAVE_TOP_PAD - 4.5} L ${svgW * 0.5 + 12} ${NAV_WAVE_TOP_PAD}`}
              stroke={palette.c0}
              strokeWidth="1.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Tier-scaled top edge filaments */}
        {enabled &&
          initialStrands.map((d, idx) => (
            <path
              key={idx}
              ref={(el) => {
                strandRefs.current[idx] = el;
              }}
              d={d}
              fill="none"
              stroke={`url(#${strandGradIds[idx]})`}
              strokeWidth={evolution.strokeWidth}
              strokeOpacity={STRAND_SPECS[idx].opacity}
              strokeLinecap="round"
            />
          ))}

        {/* Nova / Celestial Top Rim Nodes */}
        {enabled &&
          (evolution.accentMotif === 'star_flares' ||
            evolution.accentMotif === 'diamond_glints') &&
          (evolution.accentMotif === 'star_flares'
            ? [0.16, 0.38, 0.62, 0.84]
            : [0.12, 0.31, 0.5, 0.69, 0.88]
          ).map((u, idx) => {
            const pt = evalCapsuleTopHalfSample(u, size.width, size.height, NAV_BAR_CORNER_R);
            return (
              <path
                key={idx}
                d={star4Path(pt.x, pt.y + NAV_WAVE_TOP_PAD, 2.2)}
                fill={idx % 2 === 0 ? palette.c0 : palette.c2}
                className="rx-star-twinkle"
                style={{animationDelay: `${idx * 0.35}s`}}
              />
            );
          })}

        {/* Gliding Particles on Top Rim */}
        {enabled &&
          (evolution.accentMotif === 'ember_sparks' ||
            evolution.accentMotif === 'star_motes' ||
            evolution.accentMotif === 'crown_crest') &&
          Array.from({
            length:
              evolution.accentMotif === 'ember_sparks'
                ? 2
                : evolution.accentMotif === 'crown_crest'
                ? 4
                : 6,
          }).map((_, idx) => (
            <circle
              key={idx}
              ref={(el) => {
                particleRefs.current[idx] = el;
              }}
              cx={svgW * 0.5}
              cy={NAV_WAVE_TOP_PAD}
              r={evolution.accentMotif === 'ember_sparks' ? '1.3' : '1.05'}
              fill={idx % 2 === 0 ? palette.c0 : palette.c3}
              opacity="0.95"
            />
          ))}
      </svg>
    </div>
  );
};

export interface AvatarEnergyWaveFrameProps {
  coatKey: LuxuryFrameKey | null;
  enabled: boolean;
  size?: 'sm' | 'lg';
  rankBadge?: {
    rank: string;
    color?: string;
    ringClassName?: string;
  };
  className?: string;
  children: React.ReactNode;
}

export const AvatarEnergyWaveFrame: React.FC<AvatarEnergyWaveFrameProps> = ({
  coatKey,
  enabled,
  size = 'lg',
  rankBadge,
  className = '',
  children,
}) => {
  const uid = useId().replace(/:/g, '');
  const palette = resolveNavWavePalette(coatKey);
  const evolution = getWaveEvolutionProfile(coatKey);
  const strandRefs = useRef<(SVGPathElement | null)[]>([null, null, null, null, null]);
  const particleRefs = useRef<(SVGCircleElement | null)[]>([null, null, null, null, null, null]);

  const isSmall = size === 'sm';
  const ringRadius = isSmall ? 45.2 : 47.0;
  const ampScale = isSmall ? 1.85 : 1.1;

  const circleSamples = useMemo(
    () => buildCircleWaveSamples(50, 50, ringRadius, 120),
    [ringRadius]
  );

  const initialStrands = useMemo(
    () =>
      STRAND_SPECS.slice(0, evolution.strands).map((spec, idx) =>
        buildClosedWaveStrandPath(
          circleSamples,
          (evolution.strands === 1 ? spec.amp * 0.72 : spec.amp) * ampScale,
          spec.freq,
          spec.basePhase,
          (idx === 0 ? 0 : spec.radialBias) * ampScale
        )
      ),
    [circleSamples, ampScale, evolution.strands]
  );

  const strandColors = [palette.c1, palette.c2, palette.c0, palette.c3, palette.c4];

  useEffect(() => {
    if (!enabled) return;
    if (shouldPauseWaveMotion()) {
      initialStrands.forEach((d, idx) => {
        strandRefs.current[idx]?.setAttribute('d', d);
      });
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const frames60 = (now - startTs) / 16.6667;
      for (let i = 0; i < evolution.strands; i += 1) {
        const spec = STRAND_SPECS[i];
        const amp = (evolution.strands === 1 ? spec.amp * 0.72 : spec.amp) * ampScale;
        strandRefs.current[i]?.setAttribute(
          'd',
          buildClosedWaveStrandPath(
            circleSamples,
            amp,
            spec.freq,
            spec.basePhase + frames60 * spec.speed,
            (i === 0 ? 0 : spec.radialBias) * ampScale
          )
        );
      }

      if (
        evolution.accentMotif === 'ember_sparks' ||
        evolution.accentMotif === 'star_motes' ||
        evolution.accentMotif === 'crown_crest'
      ) {
        const count =
          evolution.accentMotif === 'ember_sparks'
            ? 2
            : evolution.accentMotif === 'crown_crest'
            ? 4
            : 6;
        for (let p = 0; p < count; p += 1) {
          const dir = p % 2 === 0 ? 1 : -1;
          const u = ((p / count + dir * frames60 * 0.0014) % 1 + 1) % 1;
          const pt = evalClosedSamplePoint(
            circleSamples,
            u,
            1.2 * ampScale,
            3,
            frames60 * 0.04,
            1.4 * ampScale
          );
          particleRefs.current[p]?.setAttribute('cx', pt.x.toFixed(2));
          particleRefs.current[p]?.setAttribute('cy', pt.y.toFixed(2));
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled, circleSamples, ampScale, initialStrands, evolution.strands, evolution.accentMotif]);

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 overflow-visible ${className}`}
      style={
        enabled
          ? {
              boxShadow: isSmall
                ? `0 0 8px -1px ${palette.glow}`
                : `0 0 14px -2px ${palette.glow}`,
            }
          : undefined
      }
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute z-0 overflow-visible ${
          isSmall ? '-inset-[4.5px]' : '-inset-[5px]'
        } flex items-center justify-center`}
      >
        <svg
          key={coatKey || 'default'}
          viewBox="0 0 100 100"
          fill="none"
          className="w-full h-full overflow-visible"
          style={{
            filter: enabled ? `drop-shadow(0 0 6px ${palette.glow})` : undefined,
          }}
        >
          <defs>
            <linearGradient id={`rx-av-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.c1} />
              <stop offset="50%" stopColor={palette.c2} />
              <stop offset="100%" stopColor={palette.c3} />
            </linearGradient>
          </defs>

          {/* Subtle circular metallic base rim */}
          <circle
            cx="50"
            cy="50"
            r={ringRadius}
            stroke={enabled ? `url(#rx-av-rim-${uid})` : 'rgba(255, 255, 255, 0.24)'}
            strokeWidth={isSmall ? 2.0 : 1.25}
            strokeOpacity={enabled ? 0.52 : 0.85}
          />

          {/* Sentinel Twin Wing-Fin Arcs flanking the avatar */}
          {enabled && evolution.accentMotif === 'wing_fins' && (
            <g opacity="0.9">
              <path
                d="M1.5 38C-2 45 -2 55 1.5 62M-1 46L4 48M0 54L4 54.5"
                stroke={palette.c1}
                strokeWidth={isSmall ? '1.8' : '1.3'}
                strokeLinecap="round"
              />
              <path
                d="M98.5 38C102 45 102 55 98.5 62M101 46L96 48M100 54L96 54.5"
                stroke={palette.c3}
                strokeWidth={isSmall ? '1.8' : '1.3'}
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Monarch Sculpted 3-Point Crown Crest crowning top of avatar */}
          {enabled && evolution.accentMotif === 'crown_crest' && (
            <g>
              <path
                d="M40 4.5L44.5 -2L50 2L55.5 -2L60 4.5"
                stroke={palette.c0}
                strokeWidth={isSmall ? '2.0' : '1.4'}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="50" cy="-2.2" r={isSmall ? '2.1' : '1.5'} fill={palette.c2} />
              <circle cx="44.5" cy="-2" r={isSmall ? '1.55' : '1.1'} fill={palette.c0} />
              <circle cx="55.5" cy="-2" r={isSmall ? '1.55' : '1.1'} fill={palette.c0} />
            </g>
          )}

          {/* Tier-scaled electric wave strands orbiting the avatar ring */}
          {enabled &&
            initialStrands.map((d, idx) => (
              <path
                key={idx}
                ref={(el) => {
                  strandRefs.current[idx] = el;
                }}
                d={d}
                fill="none"
                stroke={strandColors[idx % strandColors.length]}
                strokeWidth={isSmall ? Math.max(1.2, evolution.strokeWidth * 0.9) : evolution.strokeWidth}
                vectorEffect="non-scaling-stroke"
                strokeOpacity={STRAND_SPECS[idx].opacity}
                strokeLinecap="round"
              />
            ))}

          {/* Nova 4 Star-Flares & Celestial 5 Ice-Diamond Glints */}
          {enabled &&
            (evolution.accentMotif === 'star_flares' ||
              evolution.accentMotif === 'diamond_glints') &&
            (evolution.accentMotif === 'star_flares'
              ? [0, 90, 180, 270]
              : [-90, -18, 54, 126, 198]
            ).map((deg, idx) => {
              const rad = (deg * Math.PI) / 180;
              const cx = 50 + (ringRadius + 2.2) * Math.cos(rad);
              const cy = 50 + (ringRadius + 2.2) * Math.sin(rad);
              return (
                <path
                  key={idx}
                  d={star4Path(cx, cy, isSmall ? 3.2 : 2.5)}
                  fill={idx % 2 === 0 ? palette.c0 : palette.c2}
                  className="rx-star-twinkle"
                  style={{animationDelay: `${idx * 0.42}s`}}
                />
              );
            })}

          {/* Orbiting Particles */}
          {enabled &&
            (evolution.accentMotif === 'ember_sparks' ||
              evolution.accentMotif === 'star_motes' ||
              evolution.accentMotif === 'crown_crest') &&
            Array.from({
              length:
                evolution.accentMotif === 'ember_sparks'
                  ? 2
                  : evolution.accentMotif === 'crown_crest'
                  ? 4
                  : 6,
            }).map((_, idx) => (
              <circle
                key={idx}
                ref={(el) => {
                  particleRefs.current[idx] = el;
                }}
                cx="50"
                cy="3"
                r={
                  isSmall
                    ? evolution.accentMotif === 'ember_sparks'
                      ? '2.1'
                      : '1.75'
                    : evolution.accentMotif === 'ember_sparks'
                    ? '1.6'
                    : '1.3'
                }
                fill={idx % 2 === 0 ? palette.c0 : palette.c3}
                opacity="0.95"
              />
            ))}
        </svg>
      </div>

      <div className="relative z-10 rounded-full">{children}</div>

      {rankBadge && (
        <AstralRankBadge
          rank={rankBadge.rank}
          color={rankBadge.color}
          size="header"
          className={`absolute -bottom-1 -right-1 z-20 ${
            rankBadge.ringClassName || 'ring-2 ring-[var(--bg-base)]'
          }`}
        />
      )}
    </div>
  );
};

export const RankAvatarRing = AvatarEnergyWaveFrame;
