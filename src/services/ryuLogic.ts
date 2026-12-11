import type {LuxuryFrameKey} from '../components/AstralRankBadge';

export type RyuEvolutionStage = 1 | 2 | 3;

export type RyuAuraTheme = 'rank' | 'monarch' | 'cyan' | 'violet';
export type RyuFlightMode = 'roam' | 'perch';

export type RyuPose =
  | 'idle_happy'
  | 'celebrate_stars'
  | 'fast_flight'
  | 'cozy_sleep'
  | 'anime_popcorn'
  | 'manga_book'
  | 'music_headphones'
  | 'search_magnifier'
  | 'love_heart_eyes'
  | 'sad_teary'
  | 'ledge_peek'
  | 'level_up_flex'
  | 'shocked_exclaim'
  | 'curious_tilt'
  | 'flame_breath'
  | 'barrel_roll'
  | 'dizzy_spin'
  | 'overdrive_aura'
  | 'sneaky_stalk'
  | 'yawn_stretch'
  | 'chasing_tail'
  | 'wink_finger_guns'
  | 'panic_flail'
  | 'hyped_bouncing';

export interface RyuStageMeta {
  stage: RyuEvolutionStage;
  title: string;
  subtitle: string;
  minLevel: number;
  maxLevel: number | null;
}

export const RYU_STAGES: readonly RyuStageMeta[] = [
  {
    stage: 1,
    title: 'Astral Hatchling',
    subtitle: 'Curious nebula hatchling learning to soar across your vault',
    minLevel: 1,
    maxLevel: 24,
  },
  {
    stage: 2,
    title: 'Celestial Drake',
    subtitle: 'Full-winged starfire drake with azure chest resonance',
    minLevel: 25,
    maxLevel: 49,
  },
  {
    stage: 3,
    title: 'Sovereign Dragon',
    subtitle: 'Crowned by a solar astral halo & crimson-gold nebula wings',
    minLevel: 50,
    maxLevel: null,
  },
] as const;

export const CORE_RYU_POSES: readonly RyuPose[] = [
  'idle_happy',
  'celebrate_stars',
  'fast_flight',
  'cozy_sleep',
  'anime_popcorn',
  'manga_book',
  'music_headphones',
  'search_magnifier',
  'love_heart_eyes',
  'sad_teary',
  'ledge_peek',
  'level_up_flex',
  'shocked_exclaim',
  'curious_tilt',
  'flame_breath',
  'barrel_roll',
] as const;

export const WILD_RYU_POSES: readonly RyuPose[] = [
  'dizzy_spin',
  'overdrive_aura',
  'sneaky_stalk',
  'yawn_stretch',
  'chasing_tail',
  'wink_finger_guns',
  'panic_flail',
  'hyped_bouncing',
] as const;

export const ALL_RYU_POSES: readonly RyuPose[] = [
  ...CORE_RYU_POSES,
  ...WILD_RYU_POSES,
] as const;

export interface RyuAuraPalette {
  primary: string;
  secondary: string;
  glow: string;
  wingEdge: string;
  flameCore: string;
}

export const RANK_AURA_COLORS: Record<string, RyuAuraPalette> = {
  monarch: {
    primary: '#F43F5E',
    secondary: '#F59E0B',
    glow: 'rgba(244, 63, 94, 0.34)',
    wingEdge: '#FCD34D',
    flameCore: '#FB7185',
  },
  sentinel: {
    primary: '#0EA5E9',
    secondary: '#38BDF8',
    glow: 'rgba(14, 165, 233, 0.32)',
    wingEdge: '#7DD3FC',
    flameCore: '#38BDF8',
  },
  spark: {
    primary: '#94A3B8',
    secondary: '#E2E8F0',
    glow: 'rgba(148, 163, 184, 0.28)',
    wingEdge: '#F59E0B',
    flameCore: '#FBBF24',
  },
  ember: {
    primary: '#F97316',
    secondary: '#FDE047',
    glow: 'rgba(249, 115, 22, 0.3)',
    wingEdge: '#FDBA74',
    flameCore: '#F97316',
  },
  flame: {
    primary: '#FB7185',
    secondary: '#FBBF24',
    glow: 'rgba(251, 113, 133, 0.3)',
    wingEdge: '#FDE68A',
    flameCore: '#FB7185',
  },
  nova: {
    primary: '#38BDF8',
    secondary: '#818CF8',
    glow: 'rgba(56, 189, 248, 0.32)',
    wingEdge: '#A5F3FC',
    flameCore: '#60A5FA',
  },
  eclipse: {
    primary: '#A855F7',
    secondary: '#EC4899',
    glow: 'rgba(168, 85, 247, 0.32)',
    wingEdge: '#F0ABFC',
    flameCore: '#C084FC',
  },
  celestial: {
    primary: '#2DD4BF',
    secondary: '#60A5FA',
    glow: 'rgba(45, 212, 191, 0.32)',
    wingEdge: '#99F6E4',
    flameCore: '#2DD4BF',
  },
  transcendent: {
    primary: '#C084FC',
    secondary: '#FDE047',
    glow: 'rgba(192, 132, 252, 0.34)',
    wingEdge: '#FDE68A',
    flameCore: '#E879F9',
  },
};

export function getRyuEvolutionStage(level: number): RyuEvolutionStage {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  if (safeLevel >= 50) return 3;
  if (safeLevel >= 25) return 2;
  return 1;
}

export function getRyuStageMeta(level: number): RyuStageMeta {
  const stage = getRyuEvolutionStage(level);
  return RYU_STAGES[stage - 1] ?? RYU_STAGES[0];
}

export function getRyuEvolutionProgress(level: number): {
  stage: RyuEvolutionStage;
  nextStage: RyuEvolutionStage | null;
  nextStageTitle: string | null;
  levelsRemaining: number;
  stageProgressPct: number;
} {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  if (safeLevel >= 50) {
    return {
      stage: 3,
      nextStage: null,
      nextStageTitle: null,
      levelsRemaining: 0,
      stageProgressPct: 100,
    };
  }
  if (safeLevel >= 25) {
    const pct = Math.min(100, Math.max(0, Math.round(((safeLevel - 25) / 25) * 100)));
    return {
      stage: 2,
      nextStage: 3,
      nextStageTitle: 'Sovereign Dragon',
      levelsRemaining: Math.max(1, 50 - safeLevel),
      stageProgressPct: pct,
    };
  }
  const pct = Math.min(100, Math.max(0, Math.round(((safeLevel - 1) / 24) * 100)));
  return {
    stage: 1,
    nextStage: 2,
    nextStageTitle: 'Celestial Drake',
    levelsRemaining: Math.max(1, 25 - safeLevel),
    stageProgressPct: pct,
  };
}

export function resolveRyuAuraColors(
  auraTheme: RyuAuraTheme | undefined,
  coatKey?: LuxuryFrameKey | string | null,
  rank?: string
): RyuAuraPalette {
  if (auraTheme === 'monarch') return RANK_AURA_COLORS.monarch;
  if (auraTheme === 'cyan') return RANK_AURA_COLORS.nova;
  if (auraTheme === 'violet') return RANK_AURA_COLORS.eclipse;

  const coat = String(coatKey || '').toLowerCase();
  if (coat && RANK_AURA_COLORS[coat]) {
    return RANK_AURA_COLORS[coat];
  }
  const r = String(rank || '').toLowerCase();
  return RANK_AURA_COLORS[r] || RANK_AURA_COLORS.nova;
}

export interface RyuReactionResult {
  pose: RyuPose;
  quip?: string;
  durationMs: number;
  priority: number;
}

export function resolveThrowReaction(speedPxPerSec: number): RyuReactionResult {
  if (speedPxPerSec >= 900) {
    return {
      pose: 'dizzy_spin',
      quip: 'Whoa—cosmic spin!',
      durationMs: 2600,
      priority: 4,
    };
  }
  return {
    pose: 'curious_tilt',
    quip: 'Soft landing!',
    durationMs: 2200,
    priority: 3,
  };
}

export function mapAppEventToRyuPose(
  eventType: string,
  detail?: Record<string, unknown>
): RyuReactionResult | null {
  switch (eventType) {
    case 'ryuxy:xp-earned': {
      const amount = Number(detail?.amount ?? 0);
      if (amount >= 40) {
        return {
          pose: 'overdrive_aura',
          quip: `+${Math.round(amount)} XP!!`,
          durationMs: 3000,
          priority: 4,
        };
      }
      return {
        pose: 'celebrate_stars',
        quip: amount > 0 ? `+${Math.round(amount)} XP!` : 'Nice!',
        durationMs: 2600,
        priority: 3,
      };
    }
    case 'ryuxy:level-up':
      return {
        pose: 'level_up_flex',
        quip: 'Power Surge!',
        durationMs: 3600,
        priority: 5,
      };
    case 'ryuxy:raphael-summon':
      return {
        pose: 'hyped_bouncing',
        quip: 'Wisdom King!',
        durationMs: 2800,
        priority: 4,
      };
    case 'ryuxy:media-rated': {
      const rating = Number(detail?.rating ?? 0);
      const status = String(detail?.status || '');
      if (rating >= 9) {
        return {
          pose: 'love_heart_eyes',
          quip: 'Masterpiece!',
          durationMs: 3200,
          priority: 4,
        };
      }
      if (status === 'dropped') {
        return {
          pose: 'sad_teary',
          quip: 'Aw, dropped...',
          durationMs: 2800,
          priority: 3,
        };
      }
      if (status === 'completed') {
        return {
          pose: 'celebrate_stars',
          quip: 'Cleared!',
          durationMs: 2800,
          priority: 3,
        };
      }
      return {
        pose: 'wink_finger_guns',
        quip: 'Saved!',
        durationMs: 2200,
        priority: 2,
      };
    }
    case 'ryuxy:music-state': {
      const playing = Boolean(detail?.isPlaying);
      return playing
        ? {
            pose: 'music_headphones',
            quip: 'Vibing!',
            durationMs: 4200,
            priority: 2,
          }
        : null;
    }
    case 'ryuxy:manga-reading':
      return detail?.active
        ? {
            pose: 'manga_book',
            quip: 'Reading time!',
            durationMs: 3200,
            priority: 2,
          }
        : null;
    case 'ryuxy:search-active':
      return detail?.active
        ? {
            pose: 'search_magnifier',
            quip: 'Hunting!',
            durationMs: 2800,
            priority: 2,
          }
        : null;
    default:
      return null;
  }
}

export function pickAutonomousRyuAntic(opts: {
  flightMode: RyuFlightMode;
  activeTab: string;
  isMusicPlaying?: boolean;
  seed?: number;
}): {pose: RyuPose; shouldRoam: boolean; quip?: string} {
  const r =
    typeof opts.seed === 'number' && Number.isFinite(opts.seed)
      ? Math.abs(opts.seed % 1)
      : Math.random();

  if (opts.isMusicPlaying && r < 0.32) {
    return {pose: 'music_headphones', shouldRoam: false};
  }
  if (opts.activeTab === 'manga' && r < 0.28) {
    return {pose: 'manga_book', shouldRoam: false};
  }
  if (opts.activeTab === 'anime' && r < 0.24) {
    return {pose: 'anime_popcorn', shouldRoam: false};
  }

  const idlePool: RyuPose[] = [
    'chasing_tail',
    'sneaky_stalk',
    'ledge_peek',
    'curious_tilt',
    'wink_finger_guns',
    'flame_breath',
    'barrel_roll',
    'hyped_bouncing',
  ];

  const pose = idlePool[Math.floor(r * idlePool.length) % idlePool.length] ?? 'curious_tilt';
  const shouldRoam = opts.flightMode === 'roam' && r >= 0.45 && r < 0.85;
  return {
    pose: shouldRoam ? 'fast_flight' : pose,
    shouldRoam,
  };
}
