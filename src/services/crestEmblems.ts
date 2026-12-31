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
    primary: '#dda698',
    secondary: '#be123c',
    highlight: '#f2c9bc',
    dropShadowColor: 'rgba(190, 18, 60, 0.44)',
    dropShadowPeakColor: 'rgba(242, 201, 188, 0.68)',
    sweepTint: 'rgba(242, 201, 188, 0.56)',
    badgeText: 'SOVEREIGN MONARCH',
  },
  sentinel: {
    key: 'sentinel',
    label: 'Sentinel',
    primary: '#38bdf8',
    secondary: '#1e40af',
    highlight: '#e0f2fe',
    dropShadowColor: 'rgba(56, 189, 248, 0.42)',
    dropShadowPeakColor: 'rgba(30, 64, 175, 0.72)',
    sweepTint: 'rgba(224, 242, 254, 0.56)',
    badgeText: 'OBSIDIAN SENTINEL',
  },
};

export interface CrestMedallionBezel {
  rimClass: string;
  spotlightColor: string;
}

export const CREST_MEDALLION_BEZELS: Record<SovereignCrestKey, CrestMedallionBezel> = {
  monarch: {
    rimClass:
      'border-[1.5px] border-[#dda698]/70 shadow-[0_0_24px_rgba(190,18,60,0.38),inset_0_0_0_1px_rgba(242,201,188,0.28)]',
    spotlightColor: 'rgba(221, 166, 152, 0.16)',
  },
  sentinel: {
    rimClass:
      'border-[1.5px] border-sky-400/65 shadow-[0_0_22px_rgba(56,189,248,0.32),inset_0_0_0_1px_rgba(30,64,175,0.30)]',
    spotlightColor: 'rgba(56, 189, 248, 0.15)',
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
  return key ? `/crests/${key}.png?v=2` : null;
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
  monarch: {primary: '#dda698', secondary: '#be123c'},
  sentinel: {primary: '#38bdf8', secondary: '#1e40af'},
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

export function preloadSovereignCrestEmblem(_roleOrKey: string): void {
  // CollectorEmblem renders inline SVG directly — zero network preload needed.
}

export function preloadSovereignCrestEmblems(): void {
  // CollectorEmblem renders inline SVG directly — zero network preload needed.
}
