export type RankCrestKey =
  | 'spark'
  | 'ember'
  | 'flame'
  | 'nova'
  | 'eclipse'
  | 'celestial'
  | 'transcendent'
  | 'monarch'
  | 'sentinel';

export const RANK_CREST_KEYS: readonly RankCrestKey[] = [
  'monarch',
  'sentinel',
  'transcendent',
  'celestial',
  'eclipse',
  'nova',
  'flame',
  'ember',
  'spark',
] as const;

export interface CrestThemePalette {
  key: RankCrestKey;
  label: string;
  primary: string;
  secondary: string;
  highlight: string;
  dropShadowColor: string;
  dropShadowPeakColor: string;
  sweepTint: string;
  badgeText: string;
  ceremonyTitle: string;
}

export const CREST_THEME_PALETTES: Record<RankCrestKey, CrestThemePalette> = {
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
    ceremonyTitle: 'Imperial Crown Descent',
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
    ceremonyTitle: 'Aegis Protocol Lock',
  },
  transcendent: {
    key: 'transcendent',
    label: 'Transcendent',
    primary: '#FBBF24',
    secondary: '#38BDF8',
    highlight: '#FEF9C3',
    dropShadowColor: 'rgba(56, 189, 248, 0.42)',
    dropShadowPeakColor: 'rgba(251, 191, 36, 0.72)',
    sweepTint: 'rgba(224, 242, 254, 0.6)',
    badgeText: 'TRANSCENDENT',
    ceremonyTitle: 'Astral Aurora Ascension',
  },
  celestial: {
    key: 'celestial',
    label: 'Celestial',
    primary: '#38BDF8',
    secondary: '#0284C7',
    highlight: '#BAE6FD',
    dropShadowColor: 'rgba(56, 189, 248, 0.38)',
    dropShadowPeakColor: 'rgba(186, 230, 253, 0.68)',
    sweepTint: 'rgba(186, 230, 253, 0.54)',
    badgeText: 'CELESTIAL',
    ceremonyTitle: 'Sapphire Prism Orbit',
  },
  eclipse: {
    key: 'eclipse',
    label: 'Eclipse',
    primary: '#8B5CF6',
    secondary: '#6366F1',
    highlight: '#DDD6FE',
    dropShadowColor: 'rgba(139, 92, 246, 0.38)',
    dropShadowPeakColor: 'rgba(192, 132, 252, 0.72)',
    sweepTint: 'rgba(221, 214, 254, 0.54)',
    badgeText: 'ECLIPSE',
    ceremonyTitle: 'Twin Umbra Corona',
  },
  nova: {
    key: 'nova',
    label: 'Nova',
    primary: '#FB7185',
    secondary: '#FDBA74',
    highlight: '#FECDD3',
    dropShadowColor: 'rgba(251, 113, 133, 0.38)',
    dropShadowPeakColor: 'rgba(253, 186, 116, 0.68)',
    sweepTint: 'rgba(254, 205, 211, 0.54)',
    badgeText: 'NOVA',
    ceremonyTitle: 'Crimson Supernova',
  },
  flame: {
    key: 'flame',
    label: 'Flame',
    primary: '#F97316',
    secondary: '#FBBF24',
    highlight: '#FDE68A',
    dropShadowColor: 'rgba(249, 115, 22, 0.38)',
    dropShadowPeakColor: 'rgba(251, 191, 36, 0.68)',
    sweepTint: 'rgba(253, 230, 138, 0.54)',
    badgeText: 'FLAME',
    ceremonyTitle: 'Solar Flare Surge',
  },
  ember: {
    key: 'ember',
    label: 'Ember',
    primary: '#F59E0B',
    secondary: '#D97706',
    highlight: '#FCD34D',
    dropShadowColor: 'rgba(245, 158, 11, 0.35)',
    dropShadowPeakColor: 'rgba(251, 191, 36, 0.64)',
    sweepTint: 'rgba(252, 211, 77, 0.5)',
    badgeText: 'EMBER',
    ceremonyTitle: 'Molten Ignition',
  },
  spark: {
    key: 'spark',
    label: 'Spark',
    primary: '#E2E8F0',
    secondary: '#94A3B8',
    highlight: '#FFFFFF',
    dropShadowColor: 'rgba(226, 232, 240, 0.3)',
    dropShadowPeakColor: 'rgba(248, 250, 252, 0.6)',
    sweepTint: 'rgba(248, 250, 252, 0.5)',
    badgeText: 'SPARK',
    ceremonyTitle: 'Quartz Alignment',
  },
};

export interface CrestMedallionBezel {
  rimClass: string;
  spotlightColor: string;
}

export const CREST_MEDALLION_BEZELS: Record<RankCrestKey, CrestMedallionBezel> = {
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
  transcendent: {
    rimClass:
      'border-[1.5px] border-amber-300/65 shadow-[0_0_22px_rgba(251,191,36,0.30),inset_0_0_0_1px_rgba(56,189,248,0.28)]',
    spotlightColor: 'rgba(251, 191, 36, 0.15)',
  },
  celestial: {
    rimClass:
      'border border-sky-300/60 shadow-[0_0_18px_rgba(56,189,248,0.26),inset_0_0_0_1px_rgba(186,230,253,0.22)]',
    spotlightColor: 'rgba(56, 189, 248, 0.14)',
  },
  eclipse: {
    rimClass:
      'border border-violet-400/60 shadow-[0_0_18px_rgba(139,92,246,0.28),inset_0_0_0_1px_rgba(192,132,252,0.22)]',
    spotlightColor: 'rgba(139, 92, 246, 0.15)',
  },
  nova: {
    rimClass:
      'border border-rose-400/60 shadow-[0_0_18px_rgba(244,63,94,0.28),inset_0_0_0_1px_rgba(253,164,175,0.22)]',
    spotlightColor: 'rgba(244, 63, 94, 0.15)',
  },
  flame: {
    rimClass:
      'border border-orange-400/60 shadow-[0_0_18px_rgba(249,115,22,0.26),inset_0_0_0_1px_rgba(251,191,36,0.2)]',
    spotlightColor: 'rgba(249, 115, 22, 0.14)',
  },
  ember: {
    rimClass:
      'border border-amber-500/55 shadow-[0_0_16px_rgba(245,158,11,0.24),inset_0_0_0_1px_rgba(251,146,60,0.18)]',
    spotlightColor: 'rgba(245, 158, 11, 0.13)',
  },
  spark: {
    rimClass:
      'border border-slate-300/45 shadow-[0_0_14px_rgba(226,232,240,0.18),inset_0_0_0_1px_rgba(244,180,198,0.16)]',
    spotlightColor: 'rgba(226, 232, 240, 0.11)',
  },
};

export interface CrestAssemblyStageWindow {
  id: 1 | 2 | 3 | 4;
  name: string;
  startMs: number;
  endMs: number;
}

export const CREST_ASSEMBLY_TIMINGS = {
  totalDurationMs: 2400,
  fadeOutStartMs: 2100,
  ignitionMs: 1100,
  stage1Outer: {id: 1, name: 'Outer Astrolabe Calibration', startMs: 0, endMs: 500} as CrestAssemblyStageWindow,
  stage2Wings: {id: 2, name: 'Left & Right Wings Converge', startMs: 350, endMs: 850} as CrestAssemblyStageWindow,
  stage3Core: {id: 3, name: 'Central Core & Crown Drop-In', startMs: 700, endMs: 1150} as CrestAssemblyStageWindow,
  stage4Ignition: {id: 4, name: 'Sovereign Ignition & Shockwave', startMs: 1100, endMs: 2400} as CrestAssemblyStageWindow,
} as const;

export function normalizeRankCrestKey(rank: string): RankCrestKey {
  const key = (rank || '').trim().toLowerCase();
  if (key === 'monarch' || key === 'owner') return 'monarch';
  if (key === 'sentinel' || key === 'admin') return 'sentinel';
  if (key === 'transcendent') return 'transcendent';
  if (key === 'celestial' || key === 'sovereign') return 'celestial';
  if (key === 'eclipse') return 'eclipse';
  if (key === 'nova') return 'nova';
  if (key === 'flame' || key === 'vanguard') return 'flame';
  if (key === 'ember' || key === 'awakened') return 'ember';
  return 'spark';
}

export function getCrestImagePath(rankOrKey: string): string {
  const key = normalizeRankCrestKey(rankOrKey);
  return `/crests/${key}.png`;
}

export function getCrestThemePalette(rankOrKey: string): CrestThemePalette {
  const key = normalizeRankCrestKey(rankOrKey);
  return CREST_THEME_PALETTES[key];
}

export function getCrestMedallionBezel(rankOrKey: string): CrestMedallionBezel {
  const key = normalizeRankCrestKey(rankOrKey);
  return CREST_MEDALLION_BEZELS[key];
}

export function getActiveAssemblyStage(elapsedMs: number): 1 | 2 | 3 | 4 {
  if (elapsedMs >= CREST_ASSEMBLY_TIMINGS.stage4Ignition.startMs) return 4;
  if (elapsedMs >= CREST_ASSEMBLY_TIMINGS.stage3Core.startMs) return 3;
  if (elapsedMs >= CREST_ASSEMBLY_TIMINGS.stage2Wings.startMs) return 2;
  return 1;
}

export const COLD_BOOT_STORAGE_KEY = 'ryuxy_cold_boot_played';

export interface CrestRadialGlowPalette {
  primary: string;
  secondary: string;
}

export const CREST_RADIAL_GLOW_PALETTES: Record<RankCrestKey, CrestRadialGlowPalette> = {
  monarch: {primary: '#FACC15', secondary: '#E11D48'},
  sentinel: {primary: '#E2E8F0', secondary: '#38BDF8'},
  transcendent: {primary: '#FEF08A', secondary: '#34D399'},
  celestial: {primary: '#60A5FA', secondary: '#A5F3FC'},
  eclipse: {primary: '#A855F7', secondary: '#6366F1'},
  nova: {primary: '#FB7185', secondary: '#F472B6'},
  flame: {primary: '#F97316', secondary: '#FBBF24'},
  ember: {primary: '#EA580C', secondary: '#FDBA74'},
  spark: {primary: '#E5E7EB', secondary: '#F9A8D4'},
};

export function getCrestRadialGlowPalette(rankOrKey: string): CrestRadialGlowPalette {
  const key = normalizeRankCrestKey(rankOrKey);
  return CREST_RADIAL_GLOW_PALETTES[key];
}

export function getCrestRadialGlowGradient(rankOrKey: string, intensity: 'soft' | 'full' = 'full'): string {
  const {primary, secondary} = getCrestRadialGlowPalette(rankOrKey);
  if (intensity === 'soft') {
    return `radial-gradient(circle, ${primary}2e 0%, ${secondary}18 46%, transparent 74%)`;
  }
  return `radial-gradient(circle, ${primary}46 0%, ${secondary}28 46%, transparent 74%)`;
}

const preloadedCrestCache = new Map<RankCrestKey, HTMLImageElement>();
let allCrestsPreloaded = false;

export function preloadCrestEmblem(rankOrKey: string): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  const key = normalizeRankCrestKey(rankOrKey);
  if (preloadedCrestCache.has(key)) return;
  const img = new Image();
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.src = getCrestImagePath(key);
  preloadedCrestCache.set(key, img);
}

export function preloadAllCrestEmblems(): void {
  if (allCrestsPreloaded || typeof window === 'undefined') return;
  allCrestsPreloaded = true;
  for (const key of RANK_CREST_KEYS) {
    preloadCrestEmblem(key);
  }
}

export function hasColdBootPlayed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(COLD_BOOT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markColdBootPlayed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(COLD_BOOT_STORAGE_KEY, '1');
  } catch {
    // Ignore storage restriction errors
  }
}

