export type SovereignCrestKey = 'monarch' | 'sentinel';

export const SOVEREIGN_CREST_KEYS: readonly SovereignCrestKey[] = [
  'monarch',
  'sentinel',
] as const;

export interface CrestThemePalette {
  key: SovereignCrestKey;
  label: string;
  primary: string;
  secondary: string;
  highlight: string;
  dropShadowColor: string;
  dropShadowPeakColor: string;
  sweepTint: string;
  badgeText: string;
}

export const CREST_THEME_PALETTES: Record<SovereignCrestKey, CrestThemePalette> = {
  monarch: {
    key: 'monarch',
    label: 'Monarch',
    primary: '#FBBF24',
    secondary: '#E11D48',
    highlight: '#FEF08A',
    dropShadowColor: 'rgba(225, 29, 72, 0.42)',
    dropShadowPeakColor: 'rgba(251, 191, 36, 0.72)',
    sweepTint: 'rgba(254, 240, 138, 0.58)',
    badgeText: 'SOVEREIGN MONARCH',
  },
  sentinel: {
    key: 'sentinel',
    label: 'Sentinel',
    primary: '#14B8A6',
    secondary: '#8B5CF6',
    highlight: '#99F6E4',
    dropShadowColor: 'rgba(20, 184, 166, 0.42)',
    dropShadowPeakColor: 'rgba(139, 92, 246, 0.72)',
    sweepTint: 'rgba(153, 246, 228, 0.56)',
    badgeText: 'ASTRAL SENTINEL',
  },
};

export interface CrestMedallionBezel {
  rimClass: string;
  spotlightColor: string;
}

export const CREST_MEDALLION_BEZELS: Record<SovereignCrestKey, CrestMedallionBezel> = {
  monarch: {
    rimClass:
      'border-[1.5px] border-amber-400/70 shadow-[0_0_24px_rgba(244,63,94,0.35),inset_0_0_0_1px_rgba(251,191,36,0.28)]',
    spotlightColor: 'rgba(251, 191, 36, 0.16)',
  },
  sentinel: {
    rimClass:
      'border-[1.5px] border-teal-400/65 shadow-[0_0_22px_rgba(45,212,191,0.30),inset_0_0_0_1px_rgba(139,92,246,0.28)]',
    spotlightColor: 'rgba(45, 212, 191, 0.15)',
  },
};

export function normalizeSovereignCrestKey(roleOrKey?: string | null): SovereignCrestKey | null {
  const key = (roleOrKey || '').trim().toLowerCase();
  if (key === 'monarch' || key === 'owner') return 'monarch';
  if (key === 'sentinel' || key === 'admin') return 'sentinel';
  return null;
}

export function getCrestImagePath(roleOrKey?: string | null): string | null {
  const key = normalizeSovereignCrestKey(roleOrKey);
  return key ? `/crests/${key}.png` : null;
}

export function getCrestThemePalette(roleOrKey?: string | null): CrestThemePalette {
  const key = normalizeSovereignCrestKey(roleOrKey) ?? 'sentinel';
  return CREST_THEME_PALETTES[key];
}

export function getCrestMedallionBezel(roleOrKey?: string | null): CrestMedallionBezel {
  const key = normalizeSovereignCrestKey(roleOrKey) ?? 'sentinel';
  return CREST_MEDALLION_BEZELS[key];
}

export interface CrestRadialGlowPalette {
  primary: string;
  secondary: string;
}

export const CREST_RADIAL_GLOW_PALETTES: Record<SovereignCrestKey, CrestRadialGlowPalette> = {
  monarch: {primary: '#FACC15', secondary: '#E11D48'},
  sentinel: {primary: '#E2E8F0', secondary: '#38BDF8'},
};

export function getCrestRadialGlowPalette(roleOrKey?: string | null): CrestRadialGlowPalette {
  const key = normalizeSovereignCrestKey(roleOrKey) ?? 'sentinel';
  return CREST_RADIAL_GLOW_PALETTES[key];
}

export function getCrestRadialGlowGradient(
  roleOrKey?: string | null,
  intensity: 'soft' | 'full' = 'full'
): string {
  const {primary, secondary} = getCrestRadialGlowPalette(roleOrKey);
  if (intensity === 'soft') {
    return `radial-gradient(circle, ${primary}2e 0%, ${secondary}18 46%, transparent 74%)`;
  }
  return `radial-gradient(circle, ${primary}46 0%, ${secondary}28 46%, transparent 74%)`;
}

const preloadedCrestCache = new Map<SovereignCrestKey, HTMLImageElement>();
let allCrestsPreloaded = false;

export function preloadSovereignCrestEmblem(roleOrKey: string): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  const key = normalizeSovereignCrestKey(roleOrKey);
  if (!key || preloadedCrestCache.has(key)) return;
  const src = getCrestImagePath(key);
  if (!src) return;
  const img = new Image();
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.src = src;
  preloadedCrestCache.set(key, img);
}

export function preloadSovereignCrestEmblems(): void {
  if (allCrestsPreloaded || typeof window === 'undefined') return;
  allCrestsPreloaded = true;
  for (const key of SOVEREIGN_CREST_KEYS) {
    preloadSovereignCrestEmblem(key);
  }
}
