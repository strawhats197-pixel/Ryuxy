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
  c0: '#FEF08A',
  c1: '#FBBF24',
  c2: '#F43F5E',
  c3: '#E11D48',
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
    glow: 'rgba(251, 191, 36, 0.45)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.24), rgba(244, 63, 94, 0.18) 50%, rgba(9, 12, 20, 0.98) 78%)',
    ringBorder: 'rgba(251, 191, 36, 0.84)',
  },
  sentinel: {
    c0: '#E0F2FE',
    c1: '#38BDF8',
    c2: '#A855F7',
    c3: '#818CF8',
    glow: 'rgba(56, 189, 248, 0.56)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.24), rgba(168, 85, 247, 0.16) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(56, 189, 248, 0.74)',
  },
  transcendent: {
    c0: '#FEF08A',
    c1: '#38BDF8',
    c2: '#34D399',
    c3: '#F472B6',
    glow: 'rgba(52, 211, 153, 0.54)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.22), rgba(52, 211, 153, 0.16) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(254, 240, 138, 0.72)',
  },
  celestial: {
    c0: '#E0F2FE',
    c1: '#38BDF8',
    c2: '#22D3EE',
    c3: '#6366F1',
    glow: 'rgba(56, 189, 248, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.24), rgba(99, 102, 241, 0.15) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(56, 189, 248, 0.68)',
  },
  eclipse: {
    c0: '#F3E8FF',
    c1: '#C084FC',
    c2: '#A855F7',
    c3: '#6366F1',
    glow: 'rgba(168, 85, 247, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(192, 132, 252, 0.24), rgba(99, 102, 241, 0.15) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(192, 132, 252, 0.68)',
  },
  nova: {
    c0: '#FFE4E6',
    c1: '#FB7185',
    c2: '#F43F5E',
    c3: '#D946EF',
    glow: 'rgba(244, 63, 94, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(244, 63, 94, 0.24), rgba(217, 70, 239, 0.14) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(251, 113, 133, 0.68)',
  },
  flame: {
    c0: '#FDE047',
    c1: '#FBBF24',
    c2: '#F97316',
    c3: '#EF4444',
    glow: 'rgba(249, 115, 22, 0.52)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.24), rgba(249, 115, 22, 0.15) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(251, 146, 60, 0.68)',
  },
  ember: {
    c0: '#FDE047',
    c1: '#FBBF24',
    c2: '#FB923C',
    c3: '#EA580C',
    glow: 'rgba(251, 146, 60, 0.48)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(251, 191, 36, 0.2), rgba(234, 88, 12, 0.14) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(251, 146, 60, 0.64)',
  },
  spark: {
    c0: '#FDF2F8',
    c1: '#F472B6',
    c2: '#FB7185',
    c3: '#CBD5E1',
    glow: 'rgba(244, 114, 182, 0.45)',
    coreBg:
      'radial-gradient(circle at 50% 30%, rgba(244, 114, 182, 0.2), rgba(251, 113, 133, 0.12) 50%, rgba(12, 15, 24, 0.98) 78%)',
    ringBorder: 'rgba(244, 114, 182, 0.6)',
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
 * 3 independent electric filament specs (normalized to 60fps per-frame phase increments):
 * - Strand 1: amp = 1.4px, freq = 3, speed = +0.055 (clockwise / left-to-right)
 * - Strand 2: amp = 1.6px, freq = 4, speed = -0.042 (counter-flowing)
 * - Strand 3: amp = 1.1px, freq = 5, speed = +0.075 (fine outer highlight filament)
 */
const STRAND_SPECS = [
  {amp: 1.4, freq: 3, speed: 0.055, basePhase: 0.35},
  {amp: 1.6, freq: 4, speed: -0.042, basePhase: 1.9},
  {amp: 1.1, freq: 5, speed: 0.075, basePhase: 3.25},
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

/**
 * Rigid closed stadium-pill path shifted by (offsetX, offsetY).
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
 * Evaluates position and unit outward normal along the top half of the stadium capsule,
 * parameterized by arc-length fraction u in [0, 1] from the left 50% height midpoint (0, r)
 * across the top straight edge to the right 50% height midpoint (w, r).
 */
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

/**
 * Single independent electric sine-wave strand spanning from the 50% vertical midpoint
 * of the left corner curve over the top edge to the 50% vertical midpoint of the right
 * corner curve, tapering its normal wave displacement smoothly to 0 at both midpoints.
 */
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

/**
 * Precomputes the exact crisp rounded 5-sided pentagon sample points AND smooth outward normals
 * so outer electric filaments ripple cleanly without ever distorting the core pentagon silhouette.
 */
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

export const PentagonActiveMedallion: React.FC<{
  coatKey: LuxuryFrameKey | null;
  enabled: boolean;
}> = ({coatKey, enabled}) => {
  const uid = useId().replace(/:/g, '');
  const palette = resolveNavWavePalette(coatKey);
  const strand1Ref = useRef<SVGPathElement | null>(null);
  const strand2Ref = useRef<SVGPathElement | null>(null);
  const strand3Ref = useRef<SVGPathElement | null>(null);

  const pentagonSamples = useMemo(
    () => buildPentagonWaveSamples(29, 29, 23.4, 5.0),
    []
  );

  const rigidPath = useMemo(
    () => samplesToClosedPath(pentagonSamples),
    [pentagonSamples]
  );

  const initialStrand1 = useMemo(
    () =>
      buildClosedWaveStrandPath(
        pentagonSamples,
        STRAND_SPECS[0].amp,
        STRAND_SPECS[0].freq,
        STRAND_SPECS[0].basePhase
      ),
    [pentagonSamples]
  );
  const initialStrand2 = useMemo(
    () =>
      buildClosedWaveStrandPath(
        pentagonSamples,
        STRAND_SPECS[1].amp,
        STRAND_SPECS[1].freq,
        STRAND_SPECS[1].basePhase
      ),
    [pentagonSamples]
  );
  const initialStrand3 = useMemo(
    () =>
      buildClosedWaveStrandPath(
        pentagonSamples,
        STRAND_SPECS[2].amp,
        STRAND_SPECS[2].freq,
        STRAND_SPECS[2].basePhase,
        0.55
      ),
    [pentagonSamples]
  );

  useEffect(() => {
    if (!enabled) return;
    if (shouldPauseWaveMotion()) {
      strand1Ref.current?.setAttribute('d', initialStrand1);
      strand2Ref.current?.setAttribute('d', initialStrand2);
      strand3Ref.current?.setAttribute('d', initialStrand3);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const frames60 = (now - startTs) / 16.6667;
      strand1Ref.current?.setAttribute(
        'd',
        buildClosedWaveStrandPath(
          pentagonSamples,
          STRAND_SPECS[0].amp,
          STRAND_SPECS[0].freq,
          STRAND_SPECS[0].basePhase + frames60 * STRAND_SPECS[0].speed
        )
      );
      strand2Ref.current?.setAttribute(
        'd',
        buildClosedWaveStrandPath(
          pentagonSamples,
          STRAND_SPECS[1].amp,
          STRAND_SPECS[1].freq,
          STRAND_SPECS[1].basePhase + frames60 * STRAND_SPECS[1].speed
        )
      );
      strand3Ref.current?.setAttribute(
        'd',
        buildClosedWaveStrandPath(
          pentagonSamples,
          STRAND_SPECS[2].amp,
          STRAND_SPECS[2].freq,
          STRAND_SPECS[2].basePhase + frames60 * STRAND_SPECS[2].speed,
          0.55
        )
      );
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled, pentagonSamples, initialStrand1, initialStrand2, initialStrand3]);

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
            <stop offset="100%" stopColor={palette.c1} />
          </linearGradient>
          <radialGradient id={`rx-pent-core-${uid}`} cx="50%" cy="42%" r="58%">
            <stop offset="0%" stopColor={palette.c1} stopOpacity={enabled ? '0.18' : '0.07'} />
            <stop offset="52%" stopColor={palette.c2} stopOpacity={enabled ? '0.1' : '0.03'} />
            <stop offset="100%" stopColor="#090c14" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Crisp, un-distorted solid dark obsidian 5-sided pentagon core */}
        <path d={rigidPath} fill="#090c14" fillOpacity="0.98" />
        <path d={rigidPath} fill={`url(#rx-pent-core-${uid})`} />

        {/* Subtle crisp metallic rim locking the 5-sided geometry */}
        <path
          d={rigidPath}
          stroke={enabled ? `url(#rx-pent-rim-${uid})` : 'rgba(255, 255, 255, 0.28)'}
          strokeWidth={enabled ? '1.2' : '1.2'}
          strokeOpacity={enabled ? '0.52' : '0.88'}
          strokeLinejoin="round"
        />

        {/* 3 delicate, independently flowing electric wave strands around the pentagon perimeter */}
        {enabled && (
          <>
            <path
              ref={strand1Ref}
              d={initialStrand1}
              fill="none"
              stroke={palette.c1}
              strokeWidth="1.2"
              strokeOpacity="0.95"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              ref={strand2Ref}
              d={initialStrand2}
              fill="none"
              stroke={palette.c2}
              strokeWidth="1.2"
              strokeOpacity="0.92"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              ref={strand3Ref}
              d={initialStrand3}
              fill="none"
              stroke={palette.c0}
              strokeWidth="1.2"
              strokeOpacity="0.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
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
  const strand1Ref = useRef<SVGPathElement | null>(null);
  const strand2Ref = useRef<SVGPathElement | null>(null);
  const strand3Ref = useRef<SVGPathElement | null>(null);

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

  const initialStrand1 = useMemo(
    () =>
      buildTopSineWavePath(
        size.width,
        size.height,
        NAV_BAR_CORNER_R,
        STRAND_SPECS[0].basePhase,
        STRAND_SPECS[0].amp,
        STRAND_SPECS[0].freq,
        0,
        0,
        NAV_WAVE_TOP_PAD
      ),
    [size.width, size.height]
  );
  const initialStrand2 = useMemo(
    () =>
      buildTopSineWavePath(
        size.width,
        size.height,
        NAV_BAR_CORNER_R,
        STRAND_SPECS[1].basePhase,
        STRAND_SPECS[1].amp,
        STRAND_SPECS[1].freq,
        0,
        0,
        NAV_WAVE_TOP_PAD
      ),
    [size.width, size.height]
  );
  const initialStrand3 = useMemo(
    () =>
      buildTopSineWavePath(
        size.width,
        size.height,
        NAV_BAR_CORNER_R,
        STRAND_SPECS[2].basePhase,
        STRAND_SPECS[2].amp,
        STRAND_SPECS[2].freq,
        0.55,
        0,
        NAV_WAVE_TOP_PAD
      ),
    [size.width, size.height]
  );

  useEffect(() => {
    if (!enabled) return;
    if (shouldPauseWaveMotion()) {
      strand1Ref.current?.setAttribute('d', initialStrand1);
      strand2Ref.current?.setAttribute('d', initialStrand2);
      strand3Ref.current?.setAttribute('d', initialStrand3);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const frames60 = (now - startTs) / 16.6667;
      strand1Ref.current?.setAttribute(
        'd',
        buildTopSineWavePath(
          size.width,
          size.height,
          NAV_BAR_CORNER_R,
          STRAND_SPECS[0].basePhase + frames60 * STRAND_SPECS[0].speed,
          STRAND_SPECS[0].amp,
          STRAND_SPECS[0].freq,
          0,
          0,
          NAV_WAVE_TOP_PAD
        )
      );
      strand2Ref.current?.setAttribute(
        'd',
        buildTopSineWavePath(
          size.width,
          size.height,
          NAV_BAR_CORNER_R,
          STRAND_SPECS[1].basePhase + frames60 * STRAND_SPECS[1].speed,
          STRAND_SPECS[1].amp,
          STRAND_SPECS[1].freq,
          0,
          0,
          NAV_WAVE_TOP_PAD
        )
      );
      strand3Ref.current?.setAttribute(
        'd',
        buildTopSineWavePath(
          size.width,
          size.height,
          NAV_BAR_CORNER_R,
          STRAND_SPECS[2].basePhase + frames60 * STRAND_SPECS[2].speed,
          STRAND_SPECS[2].amp,
          STRAND_SPECS[2].freq,
          0.55,
          0,
          NAV_WAVE_TOP_PAD
        )
      );
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled, size.width, size.height, initialStrand1, initialStrand2, initialStrand3]);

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

      {/* Luminous Metallic Rim + 3 Independent Interweaving Top Electric Strands */}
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
          <linearGradient id={`rx-top-strand1-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={palette.c1} stopOpacity="0" />
            <stop offset="8%" stopColor={palette.c1} stopOpacity="1" />
            <stop offset="92%" stopColor={palette.c1} stopOpacity="1" />
            <stop offset="100%" stopColor={palette.c1} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`rx-top-strand2-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={palette.c2} stopOpacity="0" />
            <stop offset="8%" stopColor={palette.c2} stopOpacity="1" />
            <stop offset="92%" stopColor={palette.c2} stopOpacity="1" />
            <stop offset="100%" stopColor={palette.c2} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`rx-top-strand3-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={palette.c0} stopOpacity="0" />
            <stop offset="8%" stopColor={palette.c0} stopOpacity="1" />
            <stop offset="92%" stopColor={palette.c0} stopOpacity="1" />
            <stop offset="100%" stopColor={palette.c0} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Stadium-pill metallic base rim */}
        <path
          d={stadiumPath}
          stroke={enabled ? `url(#rx-pill-rim-${uid})` : 'rgba(255, 255, 255, 0.22)'}
          strokeWidth={enabled ? '1.35' : '1.1'}
          strokeOpacity={enabled ? '0.68' : '0.85'}
        />

        {/* 3 delicate, independently flowing electric wave strands across top edge */}
        {enabled && (
          <>
            <path
              ref={strand1Ref}
              d={initialStrand1}
              fill="none"
              stroke={`url(#rx-top-strand1-${uid})`}
              strokeWidth="1.2"
              strokeOpacity="0.96"
              strokeLinecap="round"
            />
            <path
              ref={strand2Ref}
              d={initialStrand2}
              fill="none"
              stroke={`url(#rx-top-strand2-${uid})`}
              strokeWidth="1.2"
              strokeOpacity="0.92"
              strokeLinecap="round"
            />
            <path
              ref={strand3Ref}
              d={initialStrand3}
              fill="none"
              stroke={`url(#rx-top-strand3-${uid})`}
              strokeWidth="1.2"
              strokeOpacity="0.75"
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
  const strand1Ref = useRef<SVGPathElement | null>(null);
  const strand2Ref = useRef<SVGPathElement | null>(null);
  const strand3Ref = useRef<SVGPathElement | null>(null);

  const isSmall = size === 'sm';
  const ringRadius = isSmall ? 45.2 : 47.0;
  const ampScale = isSmall ? 1.85 : 1.1;

  const circleSamples = useMemo(
    () => buildCircleWaveSamples(50, 50, ringRadius, 120),
    [ringRadius]
  );

  const initialStrand1 = useMemo(
    () =>
      buildClosedWaveStrandPath(
        circleSamples,
        STRAND_SPECS[0].amp * ampScale,
        STRAND_SPECS[0].freq,
        STRAND_SPECS[0].basePhase
      ),
    [circleSamples, ampScale]
  );
  const initialStrand2 = useMemo(
    () =>
      buildClosedWaveStrandPath(
        circleSamples,
        STRAND_SPECS[1].amp * ampScale,
        STRAND_SPECS[1].freq,
        STRAND_SPECS[1].basePhase
      ),
    [circleSamples, ampScale]
  );
  const initialStrand3 = useMemo(
    () =>
      buildClosedWaveStrandPath(
        circleSamples,
        STRAND_SPECS[2].amp * ampScale,
        STRAND_SPECS[2].freq,
        STRAND_SPECS[2].basePhase,
        0.55 * ampScale
      ),
    [circleSamples, ampScale]
  );

  useEffect(() => {
    if (!enabled) return;
    if (shouldPauseWaveMotion()) {
      strand1Ref.current?.setAttribute('d', initialStrand1);
      strand2Ref.current?.setAttribute('d', initialStrand2);
      strand3Ref.current?.setAttribute('d', initialStrand3);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const frames60 = (now - startTs) / 16.6667;
      strand1Ref.current?.setAttribute(
        'd',
        buildClosedWaveStrandPath(
          circleSamples,
          STRAND_SPECS[0].amp * ampScale,
          STRAND_SPECS[0].freq,
          STRAND_SPECS[0].basePhase + frames60 * STRAND_SPECS[0].speed
        )
      );
      strand2Ref.current?.setAttribute(
        'd',
        buildClosedWaveStrandPath(
          circleSamples,
          STRAND_SPECS[1].amp * ampScale,
          STRAND_SPECS[1].freq,
          STRAND_SPECS[1].basePhase + frames60 * STRAND_SPECS[1].speed
        )
      );
      strand3Ref.current?.setAttribute(
        'd',
        buildClosedWaveStrandPath(
          circleSamples,
          STRAND_SPECS[2].amp * ampScale,
          STRAND_SPECS[2].freq,
          STRAND_SPECS[2].basePhase + frames60 * STRAND_SPECS[2].speed,
          0.55 * ampScale
        )
      );
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [enabled, circleSamples, ampScale, initialStrand1, initialStrand2, initialStrand3]);

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 ${className}`}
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
        className={`pointer-events-none absolute z-0 ${
          isSmall ? '-inset-[4px]' : '-inset-[5px]'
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
              <stop offset="100%" stopColor={palette.c1} />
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

          {/* 3 independent electric wave strands orbiting the avatar ring */}
          {enabled && (
            <>
              <path
                ref={strand1Ref}
                d={initialStrand1}
                fill="none"
                stroke={palette.c1}
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
                strokeOpacity="0.96"
                strokeLinecap="round"
              />
              <path
                ref={strand2Ref}
                d={initialStrand2}
                fill="none"
                stroke={palette.c2}
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
                strokeOpacity="0.92"
                strokeLinecap="round"
              />
              <path
                ref={strand3Ref}
                d={initialStrand3}
                fill="none"
                stroke={palette.c0}
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
                strokeOpacity="0.75"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>
      </div>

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
