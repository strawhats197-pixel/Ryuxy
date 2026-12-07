import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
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
  glow: string;
  coreBg: string;
  ringBorder: string;
}

const DEFAULT_CRIMSON_WAVE: NavWavePalette = {
  c0: '#FDE047',
  c1: '#FBBF24',
  c2: '#F43F5E',
  c3: '#E11D48',
  glow: 'rgba(251, 191, 36, 0.45)',
  coreBg: 'radial-gradient(circle at 50% 30%, rgba(244, 63, 94, 0.24), rgba(9, 12, 20, 0.98) 74%)',
  ringBorder: 'rgba(244, 63, 94, 0.72)',
};

const COAT_WAVE_PALETTES: Record<LuxuryFrameKey, NavWavePalette> = {
  monarch: {
    c0: '#FDE047',
    c1: '#FBBF24',
    c2: '#F43F5E',
    c3: '#E11D48',
    glow: 'rgba(251, 191, 36, 0.45)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.24), rgba(244, 63, 94, 0.18) 50%, rgba(9, 12, 20, 0.98) 78%)',
    ringBorder: 'rgba(251, 191, 36, 0.78)',
  },
  sentinel: {
    c0: '#BAE6FD',
    c1: '#38BDF8',
    c2: '#A855F7',
    c3: '#818CF8',
    glow: 'rgba(56, 189, 248, 0.56)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.24), rgba(168, 85, 247, 0.16) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(56, 189, 248, 0.7)',
  },
  transcendent: {
    c0: '#FEF08A',
    c1: '#38BDF8',
    c2: '#34D399',
    c3: '#F472B6',
    glow: 'rgba(52, 211, 153, 0.54)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.22), rgba(52, 211, 153, 0.16) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(254, 240, 138, 0.68)',
  },
  celestial: {
    c0: '#E0F2FE',
    c1: '#38BDF8',
    c2: '#22D3EE',
    c3: '#6366F1',
    glow: 'rgba(56, 189, 248, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.24), rgba(99, 102, 241, 0.15) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(56, 189, 248, 0.66)',
  },
  eclipse: {
    c0: '#F3E8FF',
    c1: '#C084FC',
    c2: '#A855F7',
    c3: '#6366F1',
    glow: 'rgba(168, 85, 247, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(192, 132, 252, 0.24), rgba(99, 102, 241, 0.15) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(192, 132, 252, 0.66)',
  },
  nova: {
    c0: '#FFE4E6',
    c1: '#FB7185',
    c2: '#F43F5E',
    c3: '#D946EF',
    glow: 'rgba(244, 63, 94, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(244, 63, 94, 0.24), rgba(217, 70, 239, 0.14) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(251, 113, 133, 0.66)',
  },
  flame: {
    c0: '#FEF08A',
    c1: '#FBBF24',
    c2: '#F97316',
    c3: '#EF4444',
    glow: 'rgba(249, 115, 22, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.24), rgba(249, 115, 22, 0.15) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(251, 146, 60, 0.66)',
  },
  ember: {
    c0: '#FEF08A',
    c1: '#FBBF24',
    c2: '#FB923C',
    c3: '#EA580C',
    glow: 'rgba(251, 146, 60, 0.48)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.2), rgba(234, 88, 12, 0.14) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(251, 146, 60, 0.62)',
  },
  spark: {
    c0: '#FDF2F8',
    c1: '#F472B6',
    c2: '#FB7185',
    c3: '#CBD5E1',
    glow: 'rgba(244, 114, 182, 0.45)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(244, 114, 182, 0.2), rgba(251, 113, 133, 0.12) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(244, 114, 182, 0.58)',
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

const NAV_BAR_HEIGHT = 62;
const NAV_BAR_CORNER_R = 31;
const NAV_WAVE_TOP_PAD = 8;
const NAV_WAVE_SIDE_PAD = 0;

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Evaluates the stadium-pill top contour y(x) and outward unit normal (nx, ny)
 * from the midpoint of the left corner curve (45° arc) across the flat top edge (y = 0)
 * to the midpoint of the right corner curve (45° arc).
 */
function evalStadiumTopPoint(
  x: number,
  width: number,
  cornerR: number
): {x: number; y: number; nx: number; ny: number} {
  const r = Math.min(cornerR, width / 2);
  if (x < r) {
    const dx = x - r; // negative
    const dy = -Math.sqrt(Math.max(0, r * r - dx * dx));
    return {x, y: r + dy, nx: dx / r, ny: dy / r};
  }
  if (x > width - r) {
    const dx = x - (width - r); // positive
    const dy = -Math.sqrt(Math.max(0, r * r - dx * dx));
    return {x, y: r + dy, nx: dx / r, ny: dy / r};
  }
  return {x, y: 0, nx: 0, ny: -1};
}

/**
 * Closed stadium-pill path shifted by (offsetX, offsetY).
 */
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

/**
 * Smooth, horizontally flat multi-strand traveling sine wave along the stadium pill's top edge,
 * extending cleanly into the middle (45°) of both the left and right rounded corner curves.
 * Uses Math.sin(frequency * xDist - phaseRad) so positive phase flows smoothly left-to-right.
 */
function buildFlatStadiumWaveStrand(
  width: number,
  cornerR: number,
  amplitude: number,
  cycles: number,
  phaseRad: number,
  offsetX = NAV_WAVE_SIDE_PAD,
  offsetY = NAV_WAVE_TOP_PAD
): string {
  const w = Math.max(120, width);
  const r = Math.min(cornerR, Math.min(w, NAV_BAR_HEIGHT) / 2);
  // Start & end at the exact 45° midpoint of the left & right top-corner curves
  const cornerMidInset = r * (1 - Math.SQRT1_2);
  const xMin = cornerMidInset;
  const xMax = w - cornerMidInset;
  const span = Math.max(1, xMax - xMin);
  const frequency = (2 * Math.PI * cycles) / span;
  const steps = 150;
  const pts: string[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const xDist = t * span;
    const x = xMin + xDist;
    const {y, nx, ny} = evalStadiumTopPoint(x, w, r);

    // Gentle taper right at the 45° corner endpoints so waves merge cleanly into the rim
    const edgeDist = Math.min(x - xMin, xMax - x);
    const taper = clampVal(edgeDist / 16, 0, 1);
    const smoothTaper = taper * taper * (3 - 2 * taper);

    const wave =
      smoothTaper * amplitude * Math.sin(frequency * xDist - phaseRad);
    const px = x + nx * wave + offsetX;
    const py = y + ny * wave + offsetY;
    pts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(2)} ${py.toFixed(2)}`);
  }
  return pts.join(' ');
}

interface PerimeterSample {
  x: number;
  y: number;
  nx: number;
  ny: number;
  s: number;
}

/**
 * Samples N equidistant points (with outward unit normals and clockwise arc-length s)
 * around a softly rounded regular 5-sided pentagon rotated so its bottom vertex points
 * downward just slightly left of the vertical centerline (~96° in SVG space).
 */
function sampleRoundedPentagonPerimeter(
  cx: number,
  cy: number,
  radius: number,
  cornerRadius: number,
  totalSamples = 180
): {basePath: string; samples: PerimeterSample[]; perimeterLength: number} {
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
  const edgeSubSteps = 20;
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

    // Quadratic Bézier corner from pStart -> curr -> pEnd
    for (let s = 0; s < cornerSubSteps; s += 1) {
      const t = s / cornerSubSteps;
      const mt = 1 - t;
      rawPoints.push({
        x: mt * mt * pStart.x + 2 * mt * t * curr.x + t * t * pEnd.x,
        y: mt * mt * pStart.y + 2 * mt * t * curr.y + t * t * pEnd.y,
      });
    }

    // Straight edge from current corner's pEnd to next corner's pStart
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

  // Compute cumulative arc length around closed loop
  const nRaw = rawPoints.length;
  const cumLen = new Float64Array(nRaw + 1);
  for (let i = 0; i < nRaw; i += 1) {
    const a = rawPoints[i];
    const b = rawPoints[(i + 1) % nRaw];
    cumLen[i + 1] = cumLen[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const totalLen = cumLen[nRaw] || 1;

  const equidistant: {x: number; y: number}[] = [];
  let rawIdx = 0;
  for (let i = 0; i < totalSamples; i += 1) {
    const targetD = (i / totalSamples) * totalLen;
    while (rawIdx < nRaw - 1 && cumLen[rawIdx + 1] < targetD) {
      rawIdx += 1;
    }
    const segStart = cumLen[rawIdx];
    const segEnd = cumLen[rawIdx + 1];
    const segSpan = segEnd - segStart || 1;
    const alpha = clampVal((targetD - segStart) / segSpan, 0, 1);
    const a = rawPoints[rawIdx];
    const b = rawPoints[(rawIdx + 1) % nRaw];
    equidistant.push({
      x: a.x + (b.x - a.x) * alpha,
      y: a.y + (b.y - a.y) * alpha,
    });
  }

  const samples: PerimeterSample[] = equidistant.map((pt, i) => {
    const prev = equidistant[(i - 1 + totalSamples) % totalSamples];
    const next = equidistant[(i + 1) % totalSamples];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    // Clockwise traversal in SVG (+y down): outward unit normal is (ty, -tx) / tLen
    return {
      x: pt.x,
      y: pt.y,
      nx: ty / tLen,
      ny: -tx / tLen,
      s: (i / totalSamples) * totalLen,
    };
  });

  const basePath =
    samples
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ') + ' Z';

  return {basePath, samples, perimeterLength: totalLen};
}

/**
 * Builds a single smooth, traveling sine-wave path along the clockwise arc-length s
 * of the sampled 5-sided pentagon perimeter: offset = amplitude * Math.sin(freq * s - phase).
 */
function buildPentagonPerimeterWavePath(
  samples: PerimeterSample[],
  perimeterLength: number,
  amplitude: number,
  lobes: number,
  phaseRad: number
): string {
  const n = samples.length;
  if (n === 0) return '';
  const frequency = (2 * Math.PI * lobes) / Math.max(1, perimeterLength);
  const pts: string[] = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const sample = samples[i];
    const offset = amplitude * Math.sin(frequency * sample.s - phaseRad);
    const px = sample.x + sample.nx * offset;
    const py = sample.y + sample.ny * offset;
    pts[i] = `${i === 0 ? 'M' : 'L'}${px.toFixed(2)} ${py.toFixed(2)}`;
  }
  return pts.join(' ') + ' Z';
}

/**
 * Builds a single smooth, traveling circular wave path along clockwise arc-length s:
 * r = baseRadius + amplitude * Math.sin(frequency * s - phaseRad).
 */
function buildAvatarCircularWavePath(
  cx: number,
  cy: number,
  baseRadius: number,
  amplitude: number,
  lobes: number,
  phaseRad: number
): string {
  const steps = 128;
  const circumference = 2 * Math.PI * baseRadius;
  const frequency = (2 * Math.PI * lobes) / Math.max(1, circumference);
  const pts: string[] = new Array(steps);
  for (let i = 0; i < steps; i += 1) {
    const theta = (2 * Math.PI * i) / steps;
    const s = theta * baseRadius;
    const r = baseRadius + amplitude * Math.sin(frequency * s - phaseRad);
    const x = cx + r * Math.cos(theta);
    const y = cy + r * Math.sin(theta);
    pts[i] = `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return pts.join(' ') + ' Z';
}

export const PentagonActiveMedallion: React.FC<{
  coatKey: LuxuryFrameKey | null;
  enabled: boolean;
}> = ({coatKey, enabled}) => {
  const uid = useId().replace(/:/g, '');
  const palette = resolveNavWavePalette(coatKey);
  const bloomARef = useRef<SVGPathElement | null>(null);
  const bloomBRef = useRef<SVGPathElement | null>(null);
  const waveARef = useRef<SVGPathElement | null>(null);
  const waveBRef = useRef<SVGPathElement | null>(null);

  const {basePath, samples, perimeterLength} = useMemo(
    () => sampleRoundedPentagonPerimeter(30, 30, 24.4, 5.2, 160),
    []
  );

  // Continuous 60fps RAF traveling phase loop driving 2 clockwise perimeter sine waves
  useEffect(() => {
    if (!enabled) return;

    const applyPhase = (phase: number) => {
      const dA = buildPentagonPerimeterWavePath(samples, perimeterLength, 1.6, 2, phase);
      const dB = buildPentagonPerimeterWavePath(samples, perimeterLength, 1.25, 3, phase * 1.22 - 1.65);

      bloomARef.current?.setAttribute('d', dA);
      bloomBRef.current?.setAttribute('d', dB);
      waveARef.current?.setAttribute('d', dA);
      waveBRef.current?.setAttribute('d', dB);
    };

    applyPhase(0);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let lastTime = performance.now();
    let phase = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      phase = (phase + 0.06 * Math.min(2, dt * 60)) % (Math.PI * 200);
      applyPhase(phase);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [enabled, coatKey, samples, perimeterLength]);

  return (
    <div className="relative w-[60px] h-[60px] pointer-events-none select-none">
      <svg
        key={coatKey || 'default'}
        viewBox="0 0 60 60"
        fill="none"
        className="w-full h-full overflow-visible"
        style={{
          filter: enabled
            ? `drop-shadow(0 0 8px ${palette.glow}) drop-shadow(0 6px 14px rgba(0,0,0,0.88))`
            : 'drop-shadow(0 6px 12px rgba(0,0,0,0.8))',
        }}
      >
        <defs>
          <linearGradient id={`rx-pent-foil-a-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.c1} />
            <stop offset="32%" stopColor={palette.c2} />
            <stop offset="56%" stopColor={palette.c0} />
            <stop offset="80%" stopColor={palette.c3} />
            <stop offset="100%" stopColor={palette.c1} />
          </linearGradient>
          <linearGradient id={`rx-pent-foil-b-${uid}`} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={palette.c2} />
            <stop offset="32%" stopColor={palette.c1} />
            <stop offset="60%" stopColor={palette.c0} />
            <stop offset="84%" stopColor={palette.c3} />
            <stop offset="100%" stopColor={palette.c2} />
          </linearGradient>
          <radialGradient id={`rx-pent-core-${uid}`} cx="50%" cy="42%" r="58%">
            <stop offset="0%" stopColor={palette.c1} stopOpacity={enabled ? '0.16' : '0.07'} />
            <stop offset="52%" stopColor={palette.c2} stopOpacity={enabled ? '0.1' : '0.03'} />
            <stop offset="100%" stopColor="#090c14" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Solid dark obsidian pentagon fill (#090c14/98) with subtle inner tint (no inner stroke) */}
        <path d={basePath} fill="#090c14" fillOpacity="0.98" />
        <path d={basePath} fill={`url(#rx-pent-core-${uid})`} />

        {enabled ? (
          <>
            {/* Soft outer luminous ambient bloom following the 2 sine-wave strands */}
            <path
              ref={bloomARef}
              stroke={`url(#rx-pent-foil-a-${uid})`}
              strokeWidth="3.4"
              strokeOpacity="0.22"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              ref={bloomBRef}
              stroke={`url(#rx-pent-foil-b-${uid})`}
              strokeWidth="2.8"
              strokeOpacity="0.17"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* 2 delicate, smooth, intertwining sine-wave light strands as the sole pentagon border */}
            <path
              ref={waveARef}
              stroke={`url(#rx-pent-foil-a-${uid})`}
              strokeWidth="1.4"
              strokeOpacity="0.98"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              ref={waveBRef}
              stroke={`url(#rx-pent-foil-b-${uid})`}
              strokeWidth="1.4"
              strokeOpacity="0.86"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <path
            d={basePath}
            stroke="rgba(255, 255, 255, 0.24)"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        )}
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
  const bloomARef = useRef<SVGPathElement | null>(null);
  const bloomBRef = useRef<SVGPathElement | null>(null);
  const strandARef = useRef<SVGPathElement | null>(null);
  const strandBRef = useRef<SVGPathElement | null>(null);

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
  const palette = resolveNavWavePalette(coatKey);

  const stadiumPath = useMemo(
    () => buildStadiumPillPath(size.width, size.height, NAV_BAR_CORNER_R, 0, NAV_WAVE_TOP_PAD),
    [size.width, size.height]
  );

  // Continuous 60fps RAF horizontal traveling phase shift (Math.sin(freq * x - phase)) across 2 ribbons
  useEffect(() => {
    if (!enabled) return;

    const applyPhase = (phase: number) => {
      const dA = buildFlatStadiumWaveStrand(size.width, NAV_BAR_CORNER_R, 2.2, 2.0, phase, 0, NAV_WAVE_TOP_PAD);
      const dB = buildFlatStadiumWaveStrand(size.width, NAV_BAR_CORNER_R, 1.65, 2.8, phase * 1.18 - 1.75, 0, NAV_WAVE_TOP_PAD);

      bloomARef.current?.setAttribute('d', dA);
      bloomBRef.current?.setAttribute('d', dB);
      strandARef.current?.setAttribute('d', dA);
      strandBRef.current?.setAttribute('d', dB);
    };

    applyPhase(0);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let lastTime = performance.now();
    let phase = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      phase = (phase + 0.06 * Math.min(2, dt * 60)) % (Math.PI * 200);
      applyPhase(phase);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [enabled, coatKey, size.width]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible"
    >
      {/* Solid Dark Obsidian Stadium-Pill Interior (#090c14/98 + backdrop-blur-2xl) */}
      <div
        className="absolute inset-0 rounded-full overflow-hidden bg-[#090c14]/98 backdrop-blur-2xl"
      >
        {enabled && <div className="rx-nav-glint" />}
      </div>

      {/* Stadium-Pill Metallic Rim + 2 Wide Continuously Traveling Sine-Wave Ribbons */}
      <svg
        key={coatKey || 'default'}
        viewBox={`0 0 ${svgW} ${svgH}`}
        fill="none"
        preserveAspectRatio="none"
        className="absolute -top-[8px] left-0 w-full overflow-visible"
        style={{
          height: `${svgH}px`,
          filter: enabled ? `drop-shadow(0 0 8px ${palette.glow})` : undefined,
        }}
      >
        <defs>
          <linearGradient id={`rx-pill-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.c1} />
            <stop offset="32%" stopColor={palette.c2} />
            <stop offset="58%" stopColor={palette.c0} />
            <stop offset="82%" stopColor={palette.c3} />
            <stop offset="100%" stopColor={palette.c1} />
          </linearGradient>
          <linearGradient id={`rx-top-foil-a-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={palette.c1} />
            <stop offset="28%" stopColor={palette.c2} />
            <stop offset="56%" stopColor={palette.c0} />
            <stop offset="80%" stopColor={palette.c3} />
            <stop offset="100%" stopColor={palette.c1} />
          </linearGradient>
          <linearGradient id={`rx-top-foil-b-${uid}`} x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor={palette.c2} />
            <stop offset="32%" stopColor={palette.c1} />
            <stop offset="58%" stopColor={palette.c0} />
            <stop offset="84%" stopColor={palette.c3} />
            <stop offset="100%" stopColor={palette.c2} />
          </linearGradient>
        </defs>

        {/* Crisp stadium-pill perimeter rim */}
        <path
          d={stadiumPath}
          stroke={enabled ? `url(#rx-pill-rim-${uid})` : 'rgba(255, 255, 255, 0.16)'}
          strokeWidth={enabled ? '1.2' : '1'}
          strokeOpacity={enabled ? '0.52' : '1'}
        />

        {/* 2 wide, graceful RAF traveling horizontal sine ribbons with soft glowing bloom */}
        {enabled && (
          <>
            <path
              ref={bloomARef}
              stroke={`url(#rx-top-foil-a-${uid})`}
              strokeWidth="3.6"
              strokeOpacity="0.22"
              strokeLinecap="round"
            />
            <path
              ref={bloomBRef}
              stroke={`url(#rx-top-foil-b-${uid})`}
              strokeWidth="3.0"
              strokeOpacity="0.17"
              strokeLinecap="round"
            />
            <path
              ref={strandARef}
              stroke={`url(#rx-top-foil-a-${uid})`}
              strokeWidth="1.5"
              strokeOpacity="0.98"
              strokeLinecap="round"
            />
            <path
              ref={strandBRef}
              stroke={`url(#rx-top-foil-b-${uid})`}
              strokeWidth="1.5"
              strokeOpacity="0.88"
              strokeLinecap="round"
            />
          </>
        )}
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
  const bloomARef = useRef<SVGPathElement | null>(null);
  const bloomBRef = useRef<SVGPathElement | null>(null);
  const waveARef = useRef<SVGPathElement | null>(null);
  const waveBRef = useRef<SVGPathElement | null>(null);

  const isSmall = size === 'sm';

  // Continuous 60fps RAF traveling 2-strand sine-wave ring (r + A * Math.sin(freq * s - phase))
  useEffect(() => {
    if (!enabled) return;

    const baseR = isSmall ? 44.5 : 47.0;
    const ampA = isSmall ? 2.8 : 2.05;
    const ampB = isSmall ? 2.1 : 1.55;

    const applyPhase = (phase: number) => {
      const dA = buildAvatarCircularWavePath(50, 50, baseR, ampA, 3, phase);
      const dB = buildAvatarCircularWavePath(50, 50, baseR, ampB, 4, phase * 1.2 - 1.65);

      bloomARef.current?.setAttribute('d', dA);
      bloomBRef.current?.setAttribute('d', dB);
      waveARef.current?.setAttribute('d', dA);
      waveBRef.current?.setAttribute('d', dB);
    };

    applyPhase(0);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let lastTime = performance.now();
    let phase = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      phase = (phase + 0.06 * Math.min(2, dt * 60)) % (Math.PI * 200);
      applyPhase(phase);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [enabled, coatKey, isSmall]);

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 ${className}`}
      style={
        enabled
          ? {
              boxShadow: isSmall
                ? `0 0 10px -2px ${palette.glow}`
                : `0 0 18px -3px ${palette.glow}`,
            }
          : undefined
      }
    >
      {enabled ? (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute z-0 ${
            isSmall ? '-inset-[4px]' : '-inset-[6px]'
          } flex items-center justify-center`}
        >
          <svg
            key={coatKey || 'default'}
            viewBox="0 0 100 100"
            fill="none"
            className="w-full h-full overflow-visible"
            style={{filter: `drop-shadow(0 0 ${isSmall ? '3px' : '5px'} ${palette.glow})`}}
          >
            <defs>
              <linearGradient id={`rx-av-a-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={palette.c1} />
                <stop offset="34%" stopColor={palette.c2} />
                <stop offset="60%" stopColor={palette.c0} />
                <stop offset="84%" stopColor={palette.c3} />
                <stop offset="100%" stopColor={palette.c1} />
              </linearGradient>
              <linearGradient id={`rx-av-b-${uid}`} x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={palette.c2} />
                <stop offset="36%" stopColor={palette.c1} />
                <stop offset="62%" stopColor={palette.c0} />
                <stop offset="86%" stopColor={palette.c3} />
                <stop offset="100%" stopColor={palette.c2} />
              </linearGradient>
            </defs>

            {/* Soft luminous outer bloom following the 2 traveling wave strands */}
            <path
              ref={bloomARef}
              stroke={`url(#rx-av-a-${uid})`}
              strokeWidth={isSmall ? 6.2 : 3.6}
              strokeOpacity="0.22"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              ref={bloomBRef}
              stroke={`url(#rx-av-b-${uid})`}
              strokeWidth={isSmall ? 5.0 : 2.8}
              strokeOpacity="0.16"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* 2 delicate, smooth, clockwise traveling sine-wave light strands */}
            <path
              ref={waveARef}
              stroke={`url(#rx-av-a-${uid})`}
              strokeWidth={isSmall ? 3.5 : 1.65}
              strokeOpacity="0.98"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              ref={waveBRef}
              stroke={`url(#rx-av-b-${uid})`}
              strokeWidth={isSmall ? 3.1 : 1.45}
              strokeOpacity="0.86"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      ) : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[1px] rounded-full border border-white/20"
        />
      )}

      <div className="relative z-10 rounded-full">{children}</div>

      {rankBadge && (
        <AstralRankBadge
          rank={rankBadge.rank}
          color={rankBadge.color}
          size="xs"
          className={`absolute -bottom-0.5 -right-0.5 z-20 ${
            rankBadge.ringClassName || 'ring-2 ring-[var(--bg-base)]'
          }`}
        />
      )}
    </div>
  );
};
