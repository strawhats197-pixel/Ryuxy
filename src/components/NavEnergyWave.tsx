import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
import {
  COLLECTOR_EMBLEMS,
  CollectorEmblemKey,
} from '../services/collectorEmblems';
import {getWaveEvolutionProfile} from '../services/part2Logic';
import {StaffRole, StaffSettings} from '../types/anime';
import {
  getLuxuryFrameKey,
  LuxuryFrameKey,
} from './SovereignRoleBadge';
import {CollectorEmblem} from './CollectorEmblem';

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

function buildWavePaletteFromEmblem(key: CollectorEmblemKey): NavWavePalette {
  const m = COLLECTOR_EMBLEMS[key];
  return {
    c0: m.lightHex,
    c1: m.midHex,
    c2: m.deepHex,
    c3: m.midHex,
    c4: m.lightHex,
    glow: m.glowRgba,
    coreBg: `radial-gradient(circle at 50% 30%, ${m.surfaceTintRgba}, rgba(9, 12, 20, 0.98) 76%)`,
    ringBorder: m.rimRgba,
  };
}

const DEFAULT_TITANIUM_WAVE: NavWavePalette = buildWavePaletteFromEmblem('newbie');

const COAT_WAVE_PALETTES: Record<LuxuryFrameKey, NavWavePalette> = {
  newbie: {
    ...buildWavePaletteFromEmblem('newbie'),
    c0: '#F1F5F9',
    c1: '#CBD5E1',
    c2: '#94A3B8',
    c3: '#64748B',
    c4: '#334155',
    glow: 'rgba(148, 163, 184, 0.30)',
    ringBorder: 'rgba(203, 213, 225, 0.36)',
  },
  wanderer: {
    ...buildWavePaletteFromEmblem('wanderer'),
    c0: '#CCFBF1',
    c1: '#7CC4B8',
    c2: '#2DD4BF',
    c3: '#14B8A6',
    c4: '#0F766E',
    glow: 'rgba(45, 212, 191, 0.34)',
    ringBorder: 'rgba(124, 196, 184, 0.38)',
  },
  otaku: {
    ...buildWavePaletteFromEmblem('otaku'),
    c0: '#E0F2FE',
    c1: '#7DD3FC',
    c2: '#38BDF8',
    c3: '#1E4E8C',
    c4: '#0C4A6E',
    glow: 'rgba(125, 211, 252, 0.38)',
    ringBorder: 'rgba(125, 211, 252, 0.42)',
  },
  conqueror: {
    ...buildWavePaletteFromEmblem('conqueror'),
    c0: '#A1A1AA',
    c1: '#71717A',
    c2: '#991B1B',
    c3: '#52525B',
    c4: '#450A0A',
    glow: 'rgba(153, 27, 27, 0.40)',
    ringBorder: 'rgba(153, 27, 27, 0.44)',
  },
  knight: {
    ...buildWavePaletteFromEmblem('knight'),
    c0: '#A1A1AA',
    c1: '#71717A',
    c2: '#991B1B',
    c3: '#52525B',
    c4: '#450A0A',
    glow: 'rgba(153, 27, 27, 0.40)',
    ringBorder: 'rgba(153, 27, 27, 0.44)',
  },
  elite: {
    ...buildWavePaletteFromEmblem('elite'),
    c0: '#F3F4F6',
    c1: '#D1D5DB',
    c2: '#FB923C',
    c3: '#C2410C',
    c4: '#7C2D12',
    glow: 'rgba(194, 65, 12, 0.38)',
    ringBorder: 'rgba(209, 213, 219, 0.42)',
  },
  transcended: {
    ...buildWavePaletteFromEmblem('transcended'),
    c0: '#FEF3C7',
    c1: '#D9BA78',
    c2: '#F59E0B',
    c3: '#B45309',
    c4: '#78350F',
    glow: 'rgba(217, 186, 120, 0.40)',
    ringBorder: 'rgba(217, 186, 120, 0.44)',
  },
  mythic: {
    ...buildWavePaletteFromEmblem('mythic'),
    c0: '#D1FAE5',
    c1: '#10B981',
    c2: '#059669',
    c3: '#374151',
    c4: '#064E3B',
    glow: 'rgba(16, 185, 129, 0.42)',
    ringBorder: 'rgba(16, 185, 129, 0.46)',
  },
  seeker: {
    ...buildWavePaletteFromEmblem('seeker'),
    c0: '#FFFFFF',
    c1: '#F1F5F9',
    c2: '#E7D5A8',
    c3: '#CBD5E1',
    c4: '#A89460',
    glow: 'rgba(231, 213, 168, 0.40)',
    ringBorder: 'rgba(241, 245, 249, 0.46)',
  },
  emperor: {
    ...buildWavePaletteFromEmblem('emperor'),
    c0: '#E9D5FF',
    c1: '#A855F7',
    c2: '#7C3AED',
    c3: '#4C1D95',
    c4: '#0F0C29',
    glow: 'rgba(124, 58, 237, 0.48)',
    ringBorder: 'rgba(168, 85, 247, 0.50)',
  },
  transcended_apex: {
    ...buildWavePaletteFromEmblem('transcended_apex'),
    c0: '#FEF3C7',
    c1: '#D9BA78',
    c2: '#BE123C',
    c3: '#9F1239',
    c4: '#4C0519',
    glow: 'rgba(159, 18, 57, 0.44)',
    ringBorder: 'rgba(217, 186, 120, 0.48)',
  },
  sentinel: buildWavePaletteFromEmblem('sentinel'),
  monarch: {
    ...buildWavePaletteFromEmblem('monarch'),
    c0: '#fff7f5',
    c1: '#f2c9bc',
    c2: '#dda698',
    c3: '#be123c',
    c4: '#e11d48',
    glow: 'rgba(225, 29, 72, 0.48)',
    ringBorder: 'rgba(242, 201, 188, 0.36)',
  },
  default: DEFAULT_TITANIUM_WAVE,
};

export function resolveNavWavePalette(coatKey: LuxuryFrameKey | null): NavWavePalette {
  if (!coatKey) return DEFAULT_TITANIUM_WAVE;
  return COAT_WAVE_PALETTES[coatKey] ?? DEFAULT_TITANIUM_WAVE;
}

const PRISMATIC_AURORA_STRANDS = ['#A5F3FC', '#F5D0FE', '#FEF3C7', '#BAE6FD', '#E9D5FF'] as const;
const BEYONDER_OPAL_STRANDS = ['#FFFFFF', '#F1F5F9', '#E7D5A8', '#CBD5E1', '#E7D5A8'] as const;
const PRIMORDIAL_SOVEREIGN_STRANDS = ['#E9D5FF', '#A855F7', '#7C3AED', '#4C1D95', '#0F0C29'] as const;
const TRANSCENDED_APEX_STRANDS = ['#FEF3C7', '#D9BA78', '#9F1239', '#BE123C', '#D9BA78'] as const;
const SOVEREIGN_MONARCH_STRANDS = ['#fff7f5', '#f2c9bc', '#e11d48', '#dda698', '#fb7185'] as const;

function resolveStrandColors(
  palette: NavWavePalette,
  auroraShift?: boolean,
  tierKey?: LuxuryFrameKey | null
): string[] {
  if (tierKey === 'monarch') {
    return [...SOVEREIGN_MONARCH_STRANDS];
  }
  if (tierKey === 'transcended_apex') {
    return [...TRANSCENDED_APEX_STRANDS];
  }
  if (tierKey === 'emperor') {
    return [...PRIMORDIAL_SOVEREIGN_STRANDS];
  }
  if (tierKey === 'seeker') {
    return [...BEYONDER_OPAL_STRANDS];
  }
  if (palette.c0 === '#fff7f5') {
    return [...SOVEREIGN_MONARCH_STRANDS];
  }
  if (auroraShift) {
    return [...PRISMATIC_AURORA_STRANDS];
  }
  return [palette.c1, palette.c2, palette.c0, palette.c3, palette.c4];
}

interface StrandGradientStop {
  offset: string;
  color: string;
}

const MONARCH_STRAND_GRADIENTS: readonly (readonly StrandGradientStop[])[] = [
  [
    {offset: '0%', color: '#dda698'},
    {offset: '30%', color: '#f2c9bc'},
    {offset: '55%', color: '#fff7f5'},
    {offset: '80%', color: '#f2c9bc'},
    {offset: '100%', color: '#dda698'},
  ],
  [
    {offset: '0%', color: '#881337'},
    {offset: '30%', color: '#be123c'},
    {offset: '58%', color: '#e11d48'},
    {offset: '82%', color: '#fb7185'},
    {offset: '100%', color: '#881337'},
  ],
  [
    {offset: '0%', color: '#f2c9bc'},
    {offset: '42%', color: '#fff7f5'},
    {offset: '72%', color: '#dda698'},
    {offset: '100%', color: '#f2c9bc'},
  ],
];

const SENTINEL_STRAND_GRADIENTS: readonly (readonly string[])[] = [
  ['#e0f2fe', '#38bdf8', '#1d4ed8', '#7dd3fc'],
  ['#38bdf8', '#0284c7', '#e0f2fe', '#38bdf8'],
  ['#7dd3fc', '#1d4ed8', '#e0f2fe', '#38bdf8'],
];

const PRIMORDIAL_SOVEREIGN_GRADIENTS: readonly (readonly string[])[] = [
  ['#E9D5FF', '#A855F7', '#7C3AED', '#A855F7', '#E9D5FF'],
  ['#7C3AED', '#4C1D95', '#0F0C29', '#4C1D95', '#7C3AED'],
  ['#A855F7', '#7C3AED', '#0F0C29', '#7C3AED', '#A855F7'],
];

const BEYONDER_OPAL_GRADIENTS: readonly (readonly string[])[] = [
  ['#FFFFFF', '#F1F5F9', '#E7D5A8', '#F1F5F9', '#FFFFFF'],
  ['#E7D5A8', '#F1F5F9', '#CBD5E1', '#F1F5F9', '#E7D5A8'],
  ['#F1F5F9', '#E7D5A8', '#FFFFFF', '#E7D5A8', '#F1F5F9'],
];

const TRANSCENDED_APEX_GRADIENTS: readonly (readonly string[])[] = [
  ['#D9BA78', '#FEF3C7', '#9F1239', '#FEF3C7', '#D9BA78'],
  ['#9F1239', '#BE123C', '#D9BA78', '#BE123C', '#9F1239'],
  ['#FEF3C7', '#D9BA78', '#4C0519', '#9F1239', '#D9BA78'],
];

function toEvenGradientStops(colors: readonly string[]): StrandGradientStop[] {
  return colors.map((color, sIdx) => ({
    offset: `${Math.round((sIdx / Math.max(1, colors.length - 1)) * 100)}%`,
    color,
  }));
}

function resolveStrandGradientStops(
  coatKey: LuxuryFrameKey | null,
  palette: NavWavePalette,
  strandIdx: number,
  auroraShift?: boolean
): readonly StrandGradientStop[] {
  if (coatKey === 'monarch') {
    return MONARCH_STRAND_GRADIENTS[strandIdx % MONARCH_STRAND_GRADIENTS.length];
  }
  if (coatKey === 'transcended_apex') {
    return toEvenGradientStops(
      TRANSCENDED_APEX_GRADIENTS[strandIdx % TRANSCENDED_APEX_GRADIENTS.length]
    );
  }
  if (coatKey === 'sentinel') {
    return toEvenGradientStops(
      SENTINEL_STRAND_GRADIENTS[strandIdx % SENTINEL_STRAND_GRADIENTS.length]
    );
  }
  if (coatKey === 'emperor') {
    return toEvenGradientStops(
      PRIMORDIAL_SOVEREIGN_GRADIENTS[strandIdx % PRIMORDIAL_SOVEREIGN_GRADIENTS.length]
    );
  }
  if (coatKey === 'seeker') {
    return toEvenGradientStops(
      BEYONDER_OPAL_GRADIENTS[strandIdx % BEYONDER_OPAL_GRADIENTS.length]
    );
  }
  if (palette.c0 === '#fff7f5') {
    return MONARCH_STRAND_GRADIENTS[strandIdx % MONARCH_STRAND_GRADIENTS.length];
  }
  if (auroraShift) {
    const base = PRISMATIC_AURORA_STRANDS;
    const shift = strandIdx % base.length;
    return toEvenGradientStops([
      base[shift],
      base[(shift + 1) % base.length],
      base[(shift + 2) % base.length],
      base[(shift + 3) % base.length],
      base[shift],
    ]);
  }
  const base = [palette.c1, palette.c0, palette.c2, palette.c3];
  const shift = strandIdx % base.length;
  return toEvenGradientStops([
    base[shift],
    base[(shift + 1) % base.length],
    base[(shift + 2) % base.length],
    base[(shift + 3) % base.length],
    base[shift],
  ]);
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

export type WaveQuality = 'balanced' | 'ultra';

export function resolveUserWaveCoatKey(params: {
  uid?: string | null;
  role?: StaffRole;
  isOwner?: boolean;
  isAdmin?: boolean;
  sentinelUids?: string[];
  staffSettings?: Partial<StaffSettings> | null;
  lifetimeLevel?: number | null;
  /** @deprecated Legacy preference ignored; waves always follow active Sequence. */
  waveStyle?: string;
}): LuxuryFrameKey {
  return getLuxuryFrameKey('member', false, false, params.lifetimeLevel);
}

const NAV_BAR_HEIGHT = 54;
const NAV_BAR_CORNER_R = 27;
const NAV_WAVE_TOP_PAD = 12;
const NAV_WAVE_SIDE_PAD = 0;
const WAVE_FRAME_INTERVAL_BALANCED_MS = 33; // ~30fps battery-friendly Android WebView budget

function readDocumentWaveQuality(): WaveQuality {
  if (typeof document === 'undefined') return 'balanced';
  return document.documentElement.dataset.waveQuality === 'ultra' ? 'ultra' : 'balanced';
}

function useResolvedWaveQuality(propQuality?: WaveQuality): WaveQuality {
  const [docQuality, setDocQuality] = useState<WaveQuality>(() =>
    propQuality ?? readDocumentWaveQuality()
  );

  useEffect(() => {
    if (propQuality !== undefined) {
      setDocQuality(propQuality);
      return;
    }
    if (typeof document === 'undefined') return;
    setDocQuality(readDocumentWaveQuality());
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      setDocQuality(readDocumentWaveQuality());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-wave-quality'],
    });
    return () => observer.disconnect();
  }, [propQuality]);

  return propQuality ?? docQuality;
}

/**
 * Up to 3 crisp, well-spaced harmonic wave filaments strictly tied to user Level/Role:
 * - Nav & avatar: 1–3 strands (evolution.strands)
 * - Active pentagon tab badge: 1–2 strands (evolution.tabStrands ?? evolution.strands)
 */
const STRAND_SPECS = [
  {amp: 1.55, freq: 3, speed: 0.052, basePhase: 0.35, radialBias: 0.4, opacity: 0.94},
  {amp: 1.75, freq: 4, speed: -0.046, basePhase: 1.95, radialBias: 1.15, opacity: 0.88},
  {amp: 1.4, freq: 5, speed: 0.064, basePhase: 3.45, radialBias: 1.95, opacity: 0.82},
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
  offsetY = NAV_WAVE_TOP_PAD,
  steps = 52
): string {
  const w = Math.max(120, width);
  const h = Math.max(40, height);
  const r = Math.min(cornerR, Math.min(w, h) / 2);
  const parts: string[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const sample = evalCapsuleTopHalfSample(u, w, h, r);
    const envelope = Math.pow(Math.sin(Math.PI * u), 0.72);
    const normalOffset =
      envelope * (radialBias + amplitude * Math.sin(u * Math.PI * 2 * cycles - phase));
    const px = sample.x + offsetX + sample.nx * normalOffset;
    const py = sample.y + offsetY + sample.ny * normalOffset;
    parts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
  }

  return parts.join(' ');
}

function buildPentagonWaveSamples(
  cx: number,
  cy: number,
  radius: number,
  cornerRadius: number,
  subSteps = 5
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
  // 5 sides * (subSteps corner + subSteps edge) = 50 (balanced) or 140 (ultra) samples
  const edgeSubSteps = subSteps;
  const cornerSubSteps = subSteps;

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
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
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
    parts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Tight PFP aura strands in viewBox="-16 -16 132 132" (center 50,50; avatarOuterRadius = 50.0).
 * Uses strictly non-negative radial displacement:
 *   r = 50.2 + amp * (0.5 + 0.5 * sin(...))
 * so troughs sit directly on the 50.2 avatar rim (zero gap, zero dark spacer)
 * while the z-30 aura SVG stays centered directly over the circular avatar.
 */
const AVATAR_BASE_RING_RADIUS = 50.2;

const AVATAR_STRAND_SPECS = [
  {baseOffset: 0.5, amp: 2.1, freq: 3, speed: 0.044, basePhase: 0.35, opacity: 0.96},
  {baseOffset: 1.0, amp: 2.45, freq: 4, speed: -0.038, basePhase: 1.95, opacity: 0.9},
  {baseOffset: 1.45, amp: 2.75, freq: 5, speed: 0.05, basePhase: 3.45, opacity: 0.84},
] as const;

function buildNonNegativeAvatarWavePath(
  cx: number,
  cy: number,
  baseRingRadius: number,
  baseOffset: number,
  amp: number,
  freq: number,
  phase: number,
  controlCount = 24
): string {
  const pts: {x: number; y: number}[] = [];
  for (let i = 0; i < controlCount; i += 1) {
    const u = i / controlCount;
    const theta = u * Math.PI * 2;
    const r = baseRingRadius + baseOffset + amp * (0.5 + 0.5 * Math.sin(theta * freq - phase));
    pts.push({
      x: cx + r * Math.cos(theta),
      y: cy + r * Math.sin(theta),
    });
  }

  const parts: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
  for (let i = 0; i < controlCount; i += 1) {
    const pPrev = pts[(i - 1 + controlCount) % controlCount];
    const pCurr = pts[i];
    const pNext = pts[(i + 1) % controlCount];
    const pNext2 = pts[(i + 2) % controlCount];

    const c1x = pCurr.x + (pNext.x - pPrev.x) / 6;
    const c1y = pCurr.y + (pNext.y - pPrev.y) / 6;
    const c2x = pNext.x - (pNext2.x - pCurr.x) / 6;
    const c2y = pNext.y - (pNext2.y - pCurr.y) / 6;

    parts.push(
      `C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${pNext.x.toFixed(1)} ${pNext.y.toFixed(1)}`
    );
  }
  parts.push('Z');
  return parts.join(' ');
}

function evalNonNegativeAvatarPoint(
  cx: number,
  cy: number,
  baseRingRadius: number,
  u: number,
  baseOffset: number,
  amp: number,
  freq: number,
  phase: number
): {x: number; y: number} {
  const normU = ((u % 1) + 1) % 1;
  const theta = normU * Math.PI * 2;
  const r = baseRingRadius + baseOffset + amp * (0.5 + 0.5 * Math.sin(theta * freq - phase));
  return {
    x: cx + r * Math.cos(theta),
    y: cy + r * Math.sin(theta),
  };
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
  steps = 54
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
    `M ${cx.toFixed(1)} ${(cy - outerR).toFixed(1)}`,
    `L ${(cx + innerR).toFixed(1)} ${(cy - innerR).toFixed(1)}`,
    `L ${(cx + outerR).toFixed(1)} ${cy.toFixed(1)}`,
    `L ${(cx + innerR).toFixed(1)} ${(cy + innerR).toFixed(1)}`,
    `L ${cx.toFixed(1)} ${(cy + outerR).toFixed(1)}`,
    `L ${(cx - innerR).toFixed(1)} ${(cy + innerR).toFixed(1)}`,
    `L ${(cx - outerR).toFixed(1)} ${cy.toFixed(1)}`,
    `L ${(cx - innerR).toFixed(1)} ${(cy - innerR).toFixed(1)} Z`,
  ].join(' ');
}

export const PentagonActiveMedallion: React.FC<{
  coatKey: LuxuryFrameKey | null;
  enabled: boolean;
  quality?: WaveQuality;
}> = ({coatKey, enabled, quality}) => {
  const uid = useId().replace(/:/g, '');
  const resolvedQuality = useResolvedWaveQuality(quality);
  const isUltra = resolvedQuality === 'ultra';
  const frameIntervalMs = isUltra ? 0 : WAVE_FRAME_INTERVAL_BALANCED_MS;
  const palette = resolveNavWavePalette(coatKey);
  const evolution = getWaveEvolutionProfile(coatKey);
  const strandRefs = useRef<(SVGPathElement | null)[]>([null, null]);
  const glowMidRefs = useRef<(SVGPathElement | null)[]>([null, null]);
  const particleRefs = useRef<(SVGElement | null)[]>([null, null, null, null]);
  const pulseRingRef = useRef<SVGPathElement | null>(null);

  const tabStrandCount = Math.min(2, evolution.tabStrands ?? evolution.strands);

  const pentagonSamples = useMemo(
    () => buildPentagonWaveSamples(29, 29, 23.4, 5.0, isUltra ? 14 : 5),
    [isUltra]
  );

  const rigidPath = useMemo(
    () => samplesToClosedPath(pentagonSamples),
    [pentagonSamples]
  );

  const initialStrands = useMemo(
    () =>
      tabStrandCount === 0
        ? []
        : STRAND_SPECS.slice(0, tabStrandCount).map((spec, idx) =>
            buildClosedWaveStrandPath(
              pentagonSamples,
              tabStrandCount === 1 ? spec.amp * 0.46 : spec.amp * 0.48,
              spec.freq,
              spec.basePhase,
              idx === 0 ? 0.15 : 0.45
            )
          ),
    [pentagonSamples, tabStrandCount]
  );

  const strandColors = resolveStrandColors(palette, evolution.auroraShift, coatKey);
  const sparkleCount = Math.min(2, evolution.accentCount);
  const isStarSparkle =
    evolution.accentMotif === 'aurora_stars' || evolution.accentMotif === 'glints';

  useEffect(() => {
    if (!enabled || tabStrandCount === 0) return;
    if (shouldPauseWaveMotion()) {
      initialStrands.forEach((d, idx) => {
        strandRefs.current[idx]?.setAttribute('d', d);
        if (!isUltra) glowMidRefs.current[idx]?.setAttribute('d', d);
      });
      return;
    }

    let rafId = 0;
    let lastDrawTs = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (frameIntervalMs === 0 || now - lastDrawTs >= frameIntervalMs) {
        lastDrawTs = now;
        const frames60 = (now - startTs) / 16.6667;
        for (let i = 0; i < tabStrandCount; i += 1) {
          const spec = STRAND_SPECS[i];
          const amp = tabStrandCount === 1 ? spec.amp * 0.46 : spec.amp * 0.48;
          const speed = evolution.counterFlow ? spec.speed : Math.abs(spec.speed);
          const nextD = buildClosedWaveStrandPath(
            pentagonSamples,
            amp,
            spec.freq,
            spec.basePhase + frames60 * speed,
            i === 0 ? 0.15 : 0.45
          );
          strandRefs.current[i]?.setAttribute('d', nextD);
          if (!isUltra) glowMidRefs.current[i]?.setAttribute('d', nextD);
        }

        if (evolution.innerPulse && pulseRingRef.current) {
          const wave = 0.5 + 0.5 * Math.sin(frames60 * 0.045);
          const pulse = coatKey === 'monarch' ? 0.08 + 0.1 * wave : 0.24 + 0.26 * wave;
          pulseRingRef.current.setAttribute('stroke-opacity', pulse.toFixed(2));
        }

        if (sparkleCount > 0) {
          for (let p = 0; p < sparkleCount; p += 1) {
            const dir = p % 2 === 0 ? 1 : -1;
            const u = ((p / sparkleCount + dir * frames60 * 0.00145) % 1 + 1) % 1;
            const pt = evalClosedSamplePoint(pentagonSamples, u, 1.35, 3, frames60 * 0.042, 1.9);
            const el = particleRefs.current[p];
            if (el) {
              if (isStarSparkle) {
                const baseR =
                  evolution.accentMotif === 'glints'
                    ? p % 2 === 0
                      ? 1.65
                      : 1.3
                    : p % 2 === 0
                    ? 2.35
                    : 1.8;
                el.setAttribute('d', star4Path(pt.x, pt.y, baseR));
              } else {
                el.setAttribute('cx', pt.x.toFixed(1));
                el.setAttribute('cy', pt.y.toFixed(1));
              }
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!rafId && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        lastDrawTs = 0;
        startLoop();
      }
    };

    startLoop();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    enabled,
    pentagonSamples,
    initialStrands,
    tabStrandCount,
    isUltra,
    evolution.counterFlow,
    evolution.innerPulse,
    evolution.accentMotif,
    sparkleCount,
    isStarSparkle,
    frameIntervalMs,
  ]);

  return (
    <div className="relative w-[58px] h-[58px] pointer-events-none select-none">
      <svg
        key={`${coatKey || 'default'}-${resolvedQuality}`}
        viewBox="0 0 58 58"
        fill="none"
        className="w-full h-full overflow-visible"
        style={
          isUltra && enabled
            ? {
                filter:
                  coatKey === 'emperor'
                    ? `drop-shadow(0 0 9px ${palette.glow}) drop-shadow(0 0 3px rgba(233,213,255,0.48)) drop-shadow(0 6px 12px rgba(0,0,0,0.88))`
                    : `drop-shadow(0 0 8px ${palette.glow}) drop-shadow(0 6px 12px rgba(0,0,0,0.88))`,
              }
            : undefined
        }
      >
        <defs>
          <linearGradient id={`rx-pent-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={coatKey === 'monarch' ? palette.c0 : strandColors[0]} />
            <stop offset="48%" stopColor={coatKey === 'monarch' ? palette.c1 : strandColors[1]} />
            <stop offset="100%" stopColor={coatKey === 'monarch' ? palette.c2 : strandColors[3]} />
          </linearGradient>
          <radialGradient id={`rx-pent-core-${uid}`} cx="50%" cy="42%" r="58%">
            <stop
              offset="0%"
              stopColor={palette.c1}
              stopOpacity={enabled ? (evolution.innerPulse ? '0.28' : '0.2') : '0.07'}
            />
            <stop
              offset="52%"
              stopColor={palette.c2}
              stopOpacity={enabled ? (evolution.innerPulse ? '0.16' : '0.1') : '0.03'}
            />
            <stop offset="100%" stopColor="#090c14" stopOpacity="0" />
          </radialGradient>
          {initialStrands.map((_, idx) => {
            const stops = resolveStrandGradientStops(coatKey, palette, idx, evolution.auroraShift);
            const coords =
              idx === 0
                ? {x1: 0, y1: 0, x2: 58, y2: 58}
                : {x1: 58, y1: 0, x2: 0, y2: 58};
            return (
              <linearGradient
                key={idx}
                id={`rx-pent-strand-${idx}-${uid}`}
                gradientUnits="userSpaceOnUse"
                {...coords}
              >
                {stops.map((stop, sIdx) => (
                  <stop
                    key={sIdx}
                    offset={stop.offset}
                    stopColor={stop.color}
                    stopOpacity="1"
                  />
                ))}
              </linearGradient>
            );
          })}
        </defs>

        {/* Tight static ambient rim accent */}
        {enabled && (
          <path
            d={rigidPath}
            fill="none"
            stroke={palette.c1}
            strokeWidth="2.4"
            strokeOpacity={coatKey === 'monarch' ? '0.07' : '0.14'}
            strokeLinejoin="round"
          />
        )}

        {/* Crisp solid obsidian pentagon core */}
        <path d={rigidPath} fill="#090c14" fillOpacity="0.98" />
        <path d={rigidPath} fill={`url(#rx-pent-core-${uid})`} />

        {/* Soft inner pulse halo (Awakened velvet-ruby & Sentinel guardian sapphire) */}
        {enabled && evolution.innerPulse && (
          <path
            ref={pulseRingRef}
            d={rigidPath}
            fill="none"
            stroke={palette.c1}
            strokeWidth={coatKey === 'monarch' ? '2.0' : '2.8'}
            strokeOpacity={coatKey === 'monarch' ? '0.14' : '0.38'}
            strokeLinejoin="round"
          />
        )}

        {/* Subtle metallic base rim locking the 5-sided geometry */}
        <path
          d={rigidPath}
          stroke={
            enabled
              ? coatKey === 'monarch'
                ? palette.ringBorder
                : `url(#rx-pent-rim-${uid})`
              : 'rgba(255, 255, 255, 0.28)'
          }
          strokeWidth={enabled && coatKey === 'monarch' ? '1' : '1.1'}
          strokeOpacity={enabled ? (coatKey === 'monarch' ? '1' : '0.42') : '0.88'}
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

        {/* Tier-scaled crisp active wave strands (lightweight under-stroke in Balanced; pure drop-shadow aura in Ultra) */}
        {enabled &&
          initialStrands.map((d, idx) => (
            <React.Fragment key={idx}>
              {!isUltra && (
                <path
                  ref={(el) => {
                    glowMidRefs.current[idx] = el;
                  }}
                  d={d}
                  fill="none"
                  stroke={`url(#rx-pent-strand-${idx}-${uid})`}
                  strokeWidth={idx === 0 ? 1.9 : 1.6}
                  strokeOpacity={0.16}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              <path
                ref={(el) => {
                  strandRefs.current[idx] = el;
                }}
                d={d}
                fill="none"
                stroke={`url(#rx-pent-strand-${idx}-${uid})`}
                strokeWidth={
                  idx === 0
                    ? Math.min(1.15, Math.max(0.95, evolution.strokeWidth * 0.98))
                    : Math.min(0.95, Math.max(0.78, evolution.strokeWidth * 0.82))
                }
                strokeOpacity={STRAND_SPECS[idx].opacity}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </React.Fragment>
          ))}

        {/* Gliding Orbiting Sparks / Glints / Aurora Star Sparkles */}
        {enabled &&
          sparkleCount > 0 &&
          Array.from({length: sparkleCount}).map((_, idx) =>
            isStarSparkle ? (
              <path
                key={idx}
                ref={(el) => {
                  particleRefs.current[idx] = el;
                }}
                d={star4Path(
                  29,
                  6,
                  evolution.accentMotif === 'glints'
                    ? idx % 2 === 0
                      ? 1.75
                      : 1.35
                    : idx % 2 === 0
                    ? 2.6
                    : 1.95
                )}
                fill={
                  coatKey === 'monarch'
                    ? idx % 2 === 0
                      ? '#fff7f5'
                      : '#fb7185'
                    : evolution.auroraShift
                    ? PRISMATIC_AURORA_STRANDS[idx % PRISMATIC_AURORA_STRANDS.length]
                    : idx % 2 === 0
                    ? palette.c0
                    : palette.c1
                }
                opacity="0.95"
              />
            ) : (
              <circle
                key={idx}
                ref={(el) => {
                  particleRefs.current[idx] = el;
                }}
                cx="29"
                cy="6"
                r={evolution.accentMotif === 'sparks' ? '1.25' : '1.15'}
                fill={
                  coatKey === 'emperor'
                    ? idx % 3 === 0
                      ? '#FAF5FF'
                      : idx % 3 === 1
                      ? '#E9D5FF'
                      : '#A855F7'
                    : evolution.accentMotif === 'crown_crest' && idx % 2 === 1
                    ? '#f43f5e'
                    : idx % 2 === 0
                    ? palette.c0
                    : palette.c1
                }
                opacity="0.95"
              />
            )
          )}
      </svg>
    </div>
  );
};

export const NavPerimeterEnergyWave: React.FC<{
  coatKey: LuxuryFrameKey | null;
  enabled: boolean;
  quality?: WaveQuality;
}> = ({coatKey, enabled, quality}) => {
  const uid = useId().replace(/:/g, '');
  const resolvedQuality = useResolvedWaveQuality(quality);
  const isUltra = resolvedQuality === 'ultra';
  const topWaveSteps = isUltra ? 108 : 52;
  const frameIntervalMs = isUltra ? 0 : WAVE_FRAME_INTERVAL_BALANCED_MS;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const strandRefs = useRef<(SVGPathElement | null)[]>([null, null, null]);
  const glowMidRefs = useRef<(SVGPathElement | null)[]>([null, null, null]);
  const particleRefs = useRef<(SVGElement | null)[]>([null, null, null, null, null, null]);
  const pulsePathRef = useRef<SVGPathElement | null>(null);
  const palette = resolveNavWavePalette(coatKey);
  const evolution = getWaveEvolutionProfile(coatKey);
  const activeStrandCount = Math.min(3, evolution.strands);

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
  const effectiveCornerR = Math.min(NAV_BAR_CORNER_R, Math.round(size.height / 2));
  const sparkleCount = evolution.accentCount;
  const isStarSparkle =
    evolution.accentMotif === 'aurora_stars' || evolution.accentMotif === 'glints';

  const stadiumPath = useMemo(
    () => buildStadiumPillPath(size.width, size.height, effectiveCornerR, 0, NAV_WAVE_TOP_PAD),
    [size.width, size.height, effectiveCornerR]
  );

  const initialStrands = useMemo(
    () =>
      STRAND_SPECS.slice(0, activeStrandCount).map((spec, idx) =>
        buildTopSineWavePath(
          size.width,
          size.height,
          effectiveCornerR,
          spec.basePhase,
          activeStrandCount === 1 ? spec.amp * 0.92 : spec.amp * 1.15,
          spec.freq,
          idx === 0 ? 0.15 : spec.radialBias,
          0,
          NAV_WAVE_TOP_PAD,
          topWaveSteps
        )
      ),
    [size.width, size.height, effectiveCornerR, activeStrandCount, topWaveSteps]
  );

  useEffect(() => {
    if (!enabled) return;
    if (shouldPauseWaveMotion()) {
      initialStrands.forEach((d, idx) => {
        strandRefs.current[idx]?.setAttribute('d', d);
        if (!isUltra) glowMidRefs.current[idx]?.setAttribute('d', d);
      });
      return;
    }

    let rafId = 0;
    let lastDrawTs = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (frameIntervalMs === 0 || now - lastDrawTs >= frameIntervalMs) {
        lastDrawTs = now;
        const frames60 = (now - startTs) / 16.6667;
        for (let i = 0; i < activeStrandCount; i += 1) {
          const spec = STRAND_SPECS[i];
          const amp = activeStrandCount === 1 ? spec.amp * 0.92 : spec.amp * 1.15;
          const speed = evolution.counterFlow || i === 2 ? spec.speed : Math.abs(spec.speed);
          const nextD = buildTopSineWavePath(
            size.width,
            size.height,
            effectiveCornerR,
            spec.basePhase + frames60 * speed,
            amp,
            spec.freq,
            i === 0 ? 0.15 : spec.radialBias,
            0,
            NAV_WAVE_TOP_PAD,
            topWaveSteps
          );
          strandRefs.current[i]?.setAttribute('d', nextD);
          if (!isUltra) glowMidRefs.current[i]?.setAttribute('d', nextD);
        }

        if (evolution.innerPulse && pulsePathRef.current) {
          const wave = 0.5 + 0.5 * Math.sin(frames60 * 0.045);
          const pulse = coatKey === 'monarch' ? 0.06 + 0.09 * wave : 0.2 + 0.28 * wave;
          pulsePathRef.current.setAttribute('stroke-opacity', pulse.toFixed(2));
        }

        if (sparkleCount > 0) {
          for (let p = 0; p < sparkleCount; p += 1) {
            const u = 0.08 + 0.84 * (((p / sparkleCount + frames60 * 0.0021) % 1 + 1) % 1);
            const sample = evalCapsuleTopHalfSample(u, size.width, size.height, effectiveCornerR);
            const env = Math.pow(Math.sin(Math.PI * u), 0.72);
            const offset = env * (2.0 * Math.sin(u * Math.PI * 6 - frames60 * 0.055) + 1.1);
            const px = sample.x + sample.nx * offset;
            const py = sample.y + NAV_WAVE_TOP_PAD + sample.ny * offset;
            const el = particleRefs.current[p];
            if (el) {
              if (isStarSparkle) {
                const r =
                  evolution.accentMotif === 'glints'
                    ? p % 2 === 0
                      ? 2.1
                      : 1.65
                    : p % 2 === 0
                    ? 3.1
                    : 2.3;
                el.setAttribute('d', star4Path(px, py, r));
              } else {
                el.setAttribute('cx', px.toFixed(1));
                el.setAttribute('cy', py.toFixed(1));
              }
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!rafId && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        lastDrawTs = 0;
        startLoop();
      }
    };

    startLoop();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    enabled,
    size.width,
    size.height,
    effectiveCornerR,
    initialStrands,
    activeStrandCount,
    isUltra,
    evolution.counterFlow,
    evolution.innerPulse,
    evolution.accentMotif,
    sparkleCount,
    isStarSparkle,
    topWaveSteps,
    frameIntervalMs,
  ]);

  const strandGradIds = [
    `rx-top-strand1-${uid}`,
    `rx-top-strand2-${uid}`,
    `rx-top-strand3-${uid}`,
  ];
  const strandColors = resolveStrandColors(palette, evolution.auroraShift, coatKey);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-visible"
    >
      {/* Obsidian Stadium-Pill Interior (frosted backdrop-blur-2xl in Ultra; solid fast fill in Balanced) */}
      <div
        className={`absolute inset-0 rounded-full overflow-hidden shadow-[0_10px_28px_-8px_rgba(0,0,0,0.85)] ${
          isUltra ? 'bg-[#090c14]/90 backdrop-blur-2xl' : 'bg-[#090c14]/96'
        }`}
      >
        {enabled && <div className="rx-nav-glint" />}
      </div>

      {/* Luminous Metallic Rim + Tier-Evolved Electric Strands */}
      <svg
        key={`${coatKey || 'default'}-${resolvedQuality}`}
        viewBox={`0 0 ${svgW} ${svgH}`}
        fill="none"
        preserveAspectRatio="none"
        className="absolute -top-[12px] left-0 w-full overflow-visible"
        style={{
          height: `${svgH}px`,
          ...(isUltra && enabled
            ? {
                filter:
                  coatKey === 'emperor'
                    ? `drop-shadow(0 0 11px ${palette.glow}) drop-shadow(0 0 4px rgba(233,213,255,0.48))`
                    : `drop-shadow(0 0 9px ${palette.glow})`,
              }
            : {}),
        }}
      >
        <defs>
          <linearGradient
            id={`rx-pill-rim-${uid}`}
            x1="0%"
            y1="0%"
            x2="100%"
            y2={coatKey === 'monarch' ? '0%' : '100%'}
          >
            <stop offset="0%" stopColor={coatKey === 'monarch' ? '#f2c9bc' : strandColors[0]} />
            <stop
              offset={coatKey === 'monarch' ? '28%' : '32%'}
              stopColor={coatKey === 'monarch' ? '#fff7f5' : strandColors[1]}
            />
            <stop
              offset={coatKey === 'monarch' ? '52%' : '56%'}
              stopColor={coatKey === 'monarch' ? '#e11d48' : strandColors[2]}
            />
            <stop
              offset={coatKey === 'monarch' ? '76%' : '82%'}
              stopColor={coatKey === 'monarch' ? '#f2c9bc' : strandColors[3]}
            />
            <stop offset="100%" stopColor={coatKey === 'monarch' ? '#dda698' : strandColors[4]} />
          </linearGradient>
          {strandGradIds.map((gradId, idx) => {
            const stops = resolveStrandGradientStops(coatKey, palette, idx, evolution.auroraShift);
            const coords =
              idx === 0
                ? {x1: 0, y1: 0, x2: svgW, y2: 0}
                : idx === 1
                ? {x1: svgW, y1: 0, x2: 0, y2: 0}
                : {x1: 0, y1: NAV_WAVE_TOP_PAD, x2: svgW, y2: NAV_WAVE_TOP_PAD + 14};
            return (
              <linearGradient
                key={idx}
                id={gradId}
                gradientUnits="userSpaceOnUse"
                {...coords}
              >
                {stops.map((stop, sIdx) => (
                  <stop
                    key={sIdx}
                    offset={stop.offset}
                    stopColor={stop.color}
                    stopOpacity="1"
                  />
                ))}
              </linearGradient>
            );
          })}
        </defs>

        {/* Tight subtle rim under-stroke */}
        {enabled && (
          <path
            d={stadiumPath}
            fill="none"
            stroke={palette.c1}
            strokeWidth="2.4"
            strokeOpacity={coatKey === 'monarch' ? '0.06' : '0.12'}
          />
        )}

        {/* Soft inner pulse glow for Awakened velvet-ruby & Sentinel guardian sapphire */}
        {enabled && evolution.innerPulse && (
          <path
            ref={pulsePathRef}
            d={stadiumPath}
            fill="none"
            stroke={palette.c1}
            strokeWidth={coatKey === 'monarch' ? '2.0' : '3.2'}
            strokeOpacity={coatKey === 'monarch' ? '0.10' : '0.34'}
          />
        )}

        {/* Stadium-pill metallic base rim */}
        <path
          d={stadiumPath}
          stroke={enabled ? `url(#rx-pill-rim-${uid})` : 'rgba(255, 255, 255, 0.22)'}
          strokeWidth={enabled ? (coatKey === 'monarch' ? '1.25' : '1.35') : '1.1'}
          strokeOpacity={enabled ? (coatKey === 'monarch' ? '0.85' : '0.68') : '0.85'}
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

        {/* Crisp core top edge filaments (lightweight under-stroke in Balanced; pure drop-shadow aura in Ultra) */}
        {enabled &&
          initialStrands.map((d, idx) => (
            <React.Fragment key={idx}>
              {!isUltra && (
                <path
                  ref={(el) => {
                    glowMidRefs.current[idx] = el;
                  }}
                  d={d}
                  fill="none"
                  stroke={`url(#${strandGradIds[idx]})`}
                  strokeWidth={2.8}
                  strokeOpacity={0.18}
                  strokeLinecap="round"
                />
              )}
              <path
                ref={(el) => {
                  strandRefs.current[idx] = el;
                }}
                d={d}
                fill="none"
                stroke={`url(#${strandGradIds[idx]})`}
                strokeWidth={Math.min(1.8, Math.max(1.4, evolution.strokeWidth * 1.65))}
                strokeOpacity={STRAND_SPECS[idx].opacity}
                strokeLinecap="round"
              />
            </React.Fragment>
          ))}

        {/* Gliding Orbiting Sparks / Glints / Aurora Star Sparkles on Top Rim */}
        {enabled &&
          sparkleCount > 0 &&
          Array.from({length: sparkleCount}).map((_, idx) =>
            isStarSparkle ? (
              <path
                key={idx}
                ref={(el) => {
                  particleRefs.current[idx] = el;
                }}
                d={star4Path(
                  svgW * 0.5,
                  NAV_WAVE_TOP_PAD,
                  evolution.accentMotif === 'glints'
                    ? idx % 2 === 0
                      ? 2.1
                      : 1.65
                    : idx % 2 === 0
                    ? 3.1
                    : 2.3
                )}
                fill={
                  coatKey === 'monarch'
                    ? idx % 2 === 0
                      ? '#fff7f5'
                      : '#fb7185'
                    : evolution.auroraShift
                    ? PRISMATIC_AURORA_STRANDS[idx % PRISMATIC_AURORA_STRANDS.length]
                    : idx % 2 === 0
                    ? palette.c0
                    : palette.c1
                }
                opacity="0.96"
              />
            ) : (
              <circle
                key={idx}
                ref={(el) => {
                  particleRefs.current[idx] = el;
                }}
                cx={svgW * 0.5}
                cy={NAV_WAVE_TOP_PAD}
                r={evolution.accentMotif === 'sparks' ? '1.4' : '1.3'}
                fill={
                  coatKey === 'emperor'
                    ? idx % 3 === 0
                      ? '#FAF5FF'
                      : idx % 3 === 1
                      ? '#E9D5FF'
                      : '#A855F7'
                    : evolution.accentMotif === 'crown_crest' && idx % 2 === 1
                    ? '#f43f5e'
                    : idx % 2 === 0
                    ? palette.c0
                    : palette.c1
                }
                opacity="0.96"
              />
            )
          )}
      </svg>
    </div>
  );
};

export type AvatarEmblemBadgeSize = 'xs' | 'sm' | 'md' | 'lg';

const AVATAR_EMBLEM_BADGE_PX: Record<AvatarEmblemBadgeSize, number> = {
  xs: 14,
  sm: 17,
  md: 22,
  lg: 26,
};

export function resolveAvatarEmblemKey(coatKey?: LuxuryFrameKey | null): CollectorEmblemKey {
  if (!coatKey || coatKey === 'default') return 'newbie';
  return coatKey;
}

export const AvatarCornerEmblemBadge: React.FC<{
  emblemKey: CollectorEmblemKey;
  badgeSize?: AvatarEmblemBadgeSize;
}> = ({emblemKey, badgeSize = 'sm'}) => {
  const px = AVATAR_EMBLEM_BADGE_PX[badgeSize];
  const offsetClass =
    badgeSize === 'sm'
      ? '-bottom-1.5 -right-2'
      : badgeSize === 'lg'
      ? '-bottom-1 -right-1'
      : '-bottom-0.5 -right-0.5';
  const frameClass =
    badgeSize === 'sm'
      ? 'bg-[#090d16]/95 shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
      : 'bg-[#090d16] ring-[1.5px] ring-[#090d16] shadow-[0_2px_8px_rgba(0,0,0,0.92)]';
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none select-none absolute ${offsetClass} z-30 rounded-full ${frameClass} flex items-center justify-center overflow-visible`}
      style={{width: px, height: px}}
    >
      <CollectorEmblem
        emblemKey={emblemKey}
        sizePx={px}
        crisp
        showAmbientGlow={false}
      />
    </span>
  );
};

export interface AvatarEnergyWaveFrameProps {
  coatKey: LuxuryFrameKey | null;
  enabled: boolean;
  size?: 'sm' | 'lg';
  quality?: WaveQuality;
  showEmblemBadge?: boolean;
  emblemBadgeSize?: AvatarEmblemBadgeSize;
  className?: string;
  children: React.ReactNode;
}

export const AvatarEnergyWaveFrame: React.FC<AvatarEnergyWaveFrameProps> = ({
  coatKey,
  enabled,
  size = 'lg',
  quality,
  showEmblemBadge = false,
  emblemBadgeSize,
  className = '',
  children,
}) => {
  const uid = useId().replace(/:/g, '');
  const resolvedQuality = useResolvedWaveQuality(quality);
  const isUltra = resolvedQuality === 'ultra';
  const avatarControlCount = isUltra ? 32 : 24;
  const frameIntervalMs = isUltra ? 0 : WAVE_FRAME_INTERVAL_BALANCED_MS;
  const palette = resolveNavWavePalette(coatKey);
  const evolution = getWaveEvolutionProfile(coatKey);
  const strandRefs = useRef<(SVGPathElement | null)[]>([null, null, null]);
  const glowMidRefs = useRef<(SVGPathElement | null)[]>([null, null, null]);
  const particleRefs = useRef<(SVGElement | null)[]>([null, null, null, null]);
  const pulseCircleRef = useRef<SVGCircleElement | null>(null);

  const isSmall = size === 'sm';
  // Locked proportional wrapper -inset-[16%] (w-[132%] h-[132%]) with viewBox="-16 -16 132 132"
  // centered at (50, 50) so r = 50.0 is mathematically guaranteed to match the exact outer pixel edge
  // of the circular avatar at every size. Base rim & wave troughs sit directly at r = 50.0.
  const cx = 50;
  const cy = 50;
  const ringRadius = AVATAR_BASE_RING_RADIUS;
  const activeAvatarStrandCount = Math.min(3, evolution.strands);
  const ampScale = activeAvatarStrandCount === 1 ? 0.96 : 1;
  const sparkleCount = evolution.accentCount;
  const isStarSparkle =
    evolution.accentMotif === 'aurora_stars' || evolution.accentMotif === 'glints';

  const circleWaveSamples = useMemo(
    () => buildCircleWaveSamples(cx, cy, ringRadius, isUltra ? 120 : 54),
    [isUltra, ringRadius]
  );

  const initialStrands = useMemo(
    () =>
      AVATAR_STRAND_SPECS.slice(0, activeAvatarStrandCount).map((spec) =>
        buildNonNegativeAvatarWavePath(
          cx,
          cy,
          AVATAR_BASE_RING_RADIUS,
          spec.baseOffset,
          spec.amp * ampScale,
          spec.freq,
          spec.basePhase,
          avatarControlCount
        )
      ),
    [ampScale, activeAvatarStrandCount, avatarControlCount]
  );

  const strandColors = resolveStrandColors(palette, evolution.auroraShift, coatKey);

  useEffect(() => {
    if (!enabled) return;
    if (shouldPauseWaveMotion()) {
      initialStrands.forEach((d, idx) => {
        strandRefs.current[idx]?.setAttribute('d', d);
        if (!isUltra) glowMidRefs.current[idx]?.setAttribute('d', d);
      });
      return;
    }

    let rafId = 0;
    let lastDrawTs = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = 0;
        return;
      }
      if (frameIntervalMs === 0 || now - lastDrawTs >= frameIntervalMs) {
        lastDrawTs = now;
        const frames60 = (now - startTs) / 16.6667;
        for (let i = 0; i < activeAvatarStrandCount; i += 1) {
          const spec = AVATAR_STRAND_SPECS[i];
          const amp = spec.amp * ampScale;
          const speed = evolution.counterFlow || i === 2 ? spec.speed : Math.abs(spec.speed);
          const nextD = buildNonNegativeAvatarWavePath(
            cx,
            cy,
            AVATAR_BASE_RING_RADIUS,
            spec.baseOffset,
            amp,
            spec.freq,
            spec.basePhase + frames60 * speed,
            avatarControlCount
          );
          strandRefs.current[i]?.setAttribute('d', nextD);
          if (!isUltra) glowMidRefs.current[i]?.setAttribute('d', nextD);
        }

        if (evolution.innerPulse && pulseCircleRef.current) {
          const wave = 0.5 + 0.5 * Math.sin(frames60 * 0.045);
          const pulse = coatKey === 'monarch' ? 0.06 + 0.09 * wave : 0.2 + 0.28 * wave;
          pulseCircleRef.current.setAttribute('stroke-opacity', pulse.toFixed(2));
        }

        if (sparkleCount > 0) {
          for (let p = 0; p < sparkleCount; p += 1) {
            const dir = p % 2 === 0 ? 1 : -1;
            const u = ((p / sparkleCount + dir * frames60 * 0.0014) % 1 + 1) % 1;
            const pt = evalNonNegativeAvatarPoint(
              cx,
              cy,
              AVATAR_BASE_RING_RADIUS,
              u,
              0.0,
              2.2,
              3,
              frames60 * 0.038
            );
            const el = particleRefs.current[p];
            if (el) {
              if (isStarSparkle) {
                const r =
                  evolution.accentMotif === 'glints'
                    ? p % 2 === 0
                      ? 2.0
                      : 1.55
                    : p % 2 === 0
                    ? 2.8
                    : 2.1;
                el.setAttribute('d', star4Path(pt.x, pt.y, r));
              } else {
                el.setAttribute('cx', pt.x.toFixed(1));
                el.setAttribute('cy', pt.y.toFixed(1));
              }
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!rafId && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        lastDrawTs = 0;
        startLoop();
      }
    };

    startLoop();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [
    enabled,
    ampScale,
    initialStrands,
    activeAvatarStrandCount,
    isUltra,
    evolution.counterFlow,
    evolution.innerPulse,
    evolution.accentMotif,
    sparkleCount,
    isStarSparkle,
    avatarControlCount,
    frameIntervalMs,
    circleWaveSamples.length,
  ]);

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 overflow-visible ${className}`}
    >
      <div className="relative z-20 rounded-full flex items-center justify-center leading-none">
        {children}
      </div>

      {/* Exact pixel-locked PFP aura frame centered over the avatar with viewBox="-16 -16 132 132" */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[132%] h-[132%] z-30 overflow-visible flex items-center justify-center"
      >
        <svg
          key={`${coatKey || 'default'}-${resolvedQuality}`}
          viewBox="-16 -16 132 132"
          fill="none"
          className="w-full h-full overflow-visible"
          style={
            enabled
              ? {
                  filter:
                    coatKey === 'emperor'
                      ? `drop-shadow(0 0 8px ${palette.glow}) drop-shadow(0 0 3px rgba(250,245,255,0.48))`
                      : `drop-shadow(0 0 5px ${palette.glow})`,
                }
              : undefined
          }
        >
          <defs>
            <linearGradient id={`rx-av-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={coatKey === 'monarch' ? palette.c0 : strandColors[0]} />
              <stop offset="50%" stopColor={coatKey === 'monarch' ? palette.c1 : strandColors[1]} />
              <stop
                offset="100%"
                stopColor={coatKey === 'monarch' ? palette.c2 : (strandColors[2] ?? strandColors[0])}
              />
            </linearGradient>
            {initialStrands.map((_, idx) => {
              const stops = resolveStrandGradientStops(coatKey, palette, idx, evolution.auroraShift);
              const coords =
                idx === 0
                  ? {x1: -16, y1: -16, x2: 116, y2: 116}
                  : idx === 1
                  ? {x1: 116, y1: -16, x2: -16, y2: 116}
                  : {x1: -16, y1: 50, x2: 116, y2: 50};
              return (
                <linearGradient
                  key={idx}
                  id={`rx-av-strand-${idx}-${uid}`}
                  gradientUnits="userSpaceOnUse"
                  {...coords}
                >
                  {stops.map((stop, sIdx) => (
                    <stop
                      key={sIdx}
                      offset={stop.offset}
                      stopColor={stop.color}
                      stopOpacity="1"
                    />
                  ))}
                </linearGradient>
              );
            })}
          </defs>

          {/* Subtle razor-tight rim pulse omitted in favor of crisp metallic ring */}

          {/* Soft exterior halo pulse (Wanderer jade & Sentinel sapphire) */}
          {enabled && evolution.innerPulse && (
            <circle
              ref={pulseCircleRef}
              cx={cx}
              cy={cy}
              r={ringRadius + 0.95}
              fill="none"
              stroke={palette.c1}
              strokeWidth={coatKey === 'monarch' ? '1.8' : '2.6'}
              vectorEffect="non-scaling-stroke"
              strokeOpacity={coatKey === 'monarch' ? '0.10' : '0.32'}
            />
          )}

          {/* Crisp circular metallic base rim hugging the exact 0px avatar edge (r = 50.0) */}
          <circle
            cx={cx}
            cy={cy}
            r={ringRadius}
            stroke={
              enabled
                ? coatKey === 'monarch'
                  ? palette.ringBorder
                  : `url(#rx-av-rim-${uid})`
                : 'rgba(255, 255, 255, 0.24)'
            }
            strokeWidth={enabled && coatKey === 'monarch' ? '1' : '1.15'}
            vectorEffect="non-scaling-stroke"
            strokeOpacity={enabled ? (coatKey === 'monarch' ? 1 : 0.45) : 0.85}
          />

          {/* Sentinel Twin Wing-Fin Arcs flanking the (50, 50) rim cleanly */}
          {enabled && evolution.accentMotif === 'wing_fins' && (
            <g opacity="0.88">
              <path
                d="M-3.5 37C-6.5 44 -6.5 56 -3.5 63M-5.5 46L-0.5 47.5M-4.5 54L-0.5 54.5"
                stroke={palette.c1}
                strokeWidth="1.3"
                strokeLinecap="round"
              />
              <path
                d="M103.5 37C106.5 44 106.5 56 103.5 63M105.5 46L100.5 47.5M104.5 54L100.5 54.5"
                stroke={palette.c3}
                strokeWidth="1.3"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Monarch Sculpted 3-Point Crown Crest hugging top of (50, 50) rim */}
          {enabled && evolution.accentMotif === 'crown_crest' && (
            <g>
              <path
                d="M41.5 -1.4L45.5 -6.8L50 -3.6L54.5 -6.8L58.5 -1.4"
                stroke={palette.c0}
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="50" cy="-7.2" r="1.5" fill={palette.c2} />
              <circle cx="45.5" cy="-7.0" r="1.05" fill={palette.c0} />
              <circle cx="54.5" cy="-7.0" r="1.05" fill={palette.c0} />
            </g>
          )}

          {/* Crisp core filaments (lightweight under-stroke in Balanced; pure drop-shadow aura in Ultra) */}
          {enabled &&
            initialStrands.map((d, idx) => (
              <React.Fragment key={idx}>
                {!isUltra && (
                  <path
                    ref={(el) => {
                      glowMidRefs.current[idx] = el;
                    }}
                    d={d}
                    fill="none"
                    stroke={`url(#rx-av-strand-${idx}-${uid})`}
                    strokeWidth={
                      isSmall
                        ? Math.max(3.2, 4.2 - idx * 0.4)
                        : Math.max(2.4, 3.2 - idx * 0.3)
                    }
                    strokeOpacity={0.14}
                    strokeLinecap="round"
                  />
                )}
                <path
                  ref={(el) => {
                    strandRefs.current[idx] = el;
                  }}
                  d={d}
                  fill="none"
                  stroke={`url(#rx-av-strand-${idx}-${uid})`}
                  strokeWidth={
                    isSmall
                      ? Math.max(2.2, 3.0 - idx * 0.35)
                      : Math.max(1.65, 2.25 - idx * 0.25)
                  }
                  strokeOpacity={AVATAR_STRAND_SPECS[idx].opacity}
                  strokeLinecap="round"
                />
              </React.Fragment>
            ))}

          {/* Orbiting Glints / Ember Sparks / Aurora Star Sparkles */}
          {enabled &&
            sparkleCount > 0 &&
            Array.from({length: sparkleCount}).map((_, idx) =>
              isStarSparkle ? (
                <path
                  key={idx}
                  ref={(el) => {
                    particleRefs.current[idx] = el;
                  }}
                  d={star4Path(
                    cx,
                    -2.5,
                    evolution.accentMotif === 'glints'
                      ? idx % 2 === 0
                        ? 2.0
                        : 1.55
                      : idx % 2 === 0
                      ? 2.8
                      : 2.1
                  )}
                  fill={
                    coatKey === 'monarch'
                      ? idx % 2 === 0
                        ? '#fff7f5'
                        : '#fb7185'
                      : evolution.auroraShift
                      ? PRISMATIC_AURORA_STRANDS[idx % PRISMATIC_AURORA_STRANDS.length]
                      : idx % 2 === 0
                      ? palette.c0
                      : palette.c1
                  }
                  opacity="0.95"
                />
              ) : (
                <circle
                  key={idx}
                  ref={(el) => {
                    particleRefs.current[idx] = el;
                  }}
                  cx={cx}
                  cy="-2.5"
                  r="1.4"
                  fill={
                    coatKey === 'emperor'
                      ? idx % 3 === 0
                        ? '#FAF5FF'
                        : idx % 3 === 1
                        ? '#E9D5FF'
                        : '#A855F7'
                      : evolution.accentMotif === 'crown_crest' && idx % 2 === 1
                      ? '#f43f5e'
                      : idx % 2 === 0
                      ? palette.c0
                      : palette.c1
                  }
                  opacity="0.95"
                />
              )
            )}
        </svg>
      </div>

      {showEmblemBadge && (
        <AvatarCornerEmblemBadge
          emblemKey={resolveAvatarEmblemKey(coatKey)}
          badgeSize={emblemBadgeSize ?? (isSmall ? 'sm' : 'lg')}
        />
      )}
    </div>
  );
};

export const RankAvatarRing = AvatarEnergyWaveFrame;
