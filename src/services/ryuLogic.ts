import type {LuxuryFrameKey} from '../components/AstralRankBadge';

export type RyuEvolutionStage = 1 | 2 | 3;

export type RyuAuraTheme = 'rank' | 'monarch' | 'cyan' | 'violet';
export type RyuFlightMode = 'roam' | 'perch';
export type RyuPerchCorner = 'bottom-right' | 'bottom-left' | 'top-right';

export const RYU_DEFAULT_FLIGHT_MODE: RyuFlightMode = 'perch';
export const RYU_SAFE_PERCH_CORNERS: readonly RyuPerchCorner[] = [
  'bottom-right',
  'bottom-left',
  'top-right',
] as const;

export function isRyuRoamingEnabled(mode?: RyuFlightMode | null): boolean {
  return mode === 'roam';
}

export function pickNextRyuPerchCorner(
  current: RyuPerchCorner,
  seed?: number
): RyuPerchCorner {
  const candidates = RYU_SAFE_PERCH_CORNERS.filter((c) => c !== current);
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    const idx = Math.floor(Math.abs(seed % 1) * candidates.length) % candidates.length;
    return candidates[idx] ?? 'bottom-left';
  }
  const currentIdx = RYU_SAFE_PERCH_CORNERS.indexOf(current);
  return RYU_SAFE_PERCH_CORNERS[(currentIdx + 1) % RYU_SAFE_PERCH_CORNERS.length] ?? 'bottom-right';
}

export const RYU_SIZE_STORAGE_KEY = 'ryuxy_ryu_size_px';
export const RYU_SIZE_CHANGE_EVENT = 'ryuxy:ryu-size-change';
export const RYU_DEFAULT_SIZE_PX = 72;
export const RYU_MIN_SIZE_PX = 52;
export const RYU_MAX_SIZE_PX = 112;

export const RYU_SIZE_PRESETS = [
  {id: 'sm', label: 'Small', px: 56},
  {id: 'md', label: 'Medium', px: 72},
  {id: 'lg', label: 'Large', px: 88},
  {id: 'xl', label: 'XL', px: 104},
] as const;

export function clampRyuSizePx(value: number): number {
  if (!Number.isFinite(value)) return RYU_DEFAULT_SIZE_PX;
  return Math.round(Math.min(RYU_MAX_SIZE_PX, Math.max(RYU_MIN_SIZE_PX, value)));
}

export function readStoredRyuSizePx(): number {
  if (typeof window === 'undefined') return RYU_DEFAULT_SIZE_PX;
  try {
    const raw = window.localStorage.getItem(RYU_SIZE_STORAGE_KEY);
    if (!raw) return RYU_DEFAULT_SIZE_PX;
    return clampRyuSizePx(Number.parseFloat(raw));
  } catch {
    return RYU_DEFAULT_SIZE_PX;
  }
}

export function writeStoredRyuSizePx(px: number): number {
  const clamped = clampRyuSizePx(px);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RYU_SIZE_STORAGE_KEY, String(clamped));
      window.dispatchEvent(new CustomEvent(RYU_SIZE_CHANGE_EVENT, {detail: {sizePx: clamped}}));
    } catch {
      // ignore storage quota errors
    }
  }
  return clamped;
}

export type RyuSpritePose =
  // Stage 1: Hatchling (16 expressions)
  | 'idle_happy'
  | 'curious_tilt'
  | 'love_heart_eyes'
  | 'cozy_sleep'
  | 'excited_sparkle'
  | 'sad_teary'
  | 'fierce_crouch'
  | 'anime_popcorn'
  | 'manga_book'
  | 'music_headphones'
  | 'shocked_exclaim'
  | 'shy_blush'
  | 'cheeky_wink'
  | 'dreaming_food'
  | 'smug_proud'
  | 'fast_flight'
  // Stage 2: Drake exclusive
  | 'blue_aura_surge'
  // Stage 3: Dragon exclusives (Sheet 3 cols 2-3 crimson-gold armored dragon)
  | 'alert_gaze'
  | 'overdrive_flame'
  | 'monarch_rage'
  | 'heartbreak_sad'
  | 'monarch_overdrive'
  // Legacy DJ aliases (mapped cleanly inside each stage's own sheet)
  | 'dj_singing'
  | 'dj_note_orb'
  | 'dj_grumpy'
  | 'dj_crying'
  | 'dj_curious'
  | 'dj_sleep'
  | 'dj_heart_eyes'
  | 'dj_flight';

/** Backward-compatible union supporting legacy pose keys alongside the sprite poses */
export type RyuPose =
  | RyuSpritePose
  | 'celebrate_stars'
  | 'search_magnifier'
  | 'ledge_peek'
  | 'level_up_flex'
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
  shortTitle: string;
  subtitle: string;
  minLevel: number;
  maxLevel: number | null;
  unlockHint: string;
  accentHex: string;
}

/**
 * Strictly 3 Level-Based Evolution Stages for all collectors (zero role locks):
 * - Stage 1: Hatchling (Lv. 1–24) — Sheet 1 Hatchling sprites
 * - Stage 2: Drake (Lv. 25–49) — Sheet 2 cols 0–2 Drake sprites
 * - Stage 3: Dragon (Lv. 50+) — Sheet 3 cols 2–3 Crimson-Gold Armored Dragon sprites
 */
export const RYU_STAGES: readonly RyuStageMeta[] = [
  {
    stage: 1,
    title: 'Hatchling',
    shortTitle: 'Hatchling',
    subtitle: 'Curious starlight hatchling with flame tail and starry eyes',
    minLevel: 1,
    maxLevel: 24,
    unlockHint: 'Lv. 1–24',
    accentHex: '#60A5FA',
  },
  {
    stage: 2,
    title: 'Drake',
    shortTitle: 'Drake',
    subtitle: 'Full-winged nebula drake pulsing with azure starlight energy',
    minLevel: 25,
    maxLevel: 49,
    unlockHint: 'Lv. 25–49',
    accentHex: '#38BDF8',
  },
  {
    stage: 3,
    title: 'Dragon',
    shortTitle: 'Dragon',
    subtitle: 'Crimson-gold armored astral dragon forged in starlight flame',
    minLevel: 50,
    maxLevel: null,
    unlockHint: 'Lv. 50+',
    accentHex: '#F59E0B',
  },
] as const;

export const RYU_POSE_LABELS: Record<RyuSpritePose, string> = {
  idle_happy: 'Beaming',
  curious_tilt: 'Curious',
  love_heart_eyes: 'Adore',
  cozy_sleep: 'Cozy Nap',
  excited_sparkle: 'Starry',
  sad_teary: 'Teary',
  fierce_crouch: 'Fierce',
  anime_popcorn: 'Popcorn',
  manga_book: 'Reading',
  music_headphones: 'Vibing',
  shocked_exclaim: 'Shocked',
  shy_blush: 'Shy Blush',
  cheeky_wink: 'Wink',
  dreaming_food: 'Dreaming',
  smug_proud: 'Smug',
  fast_flight: 'Dash',
  blue_aura_surge: 'Azure Surge',
  overdrive_flame: 'Overdrive',
  alert_gaze: 'Alert',
  monarch_rage: 'Rage / Fierce',
  heartbreak_sad: 'Heartbreak',
  monarch_overdrive: 'Overdrive',
  dj_singing: 'Vibing',
  dj_note_orb: 'Vibing',
  dj_grumpy: 'Fierce',
  dj_crying: 'Teary',
  dj_curious: 'Curious',
  dj_sleep: 'Cozy Nap',
  dj_heart_eyes: 'Adore',
  dj_flight: 'Dash',
};

/**
 * Strictly stage-consistent expression sets — each stage contains ONLY its own
 * character artwork and never mixes Hatchling, Drake, or DJ sprites across stages.
 */
const STAGE_1_EXPRESSIONS: readonly RyuSpritePose[] = [
  'idle_happy',
  'curious_tilt',
  'love_heart_eyes',
  'cozy_sleep',
  'excited_sparkle',
  'sad_teary',
  'fierce_crouch',
  'anime_popcorn',
  'manga_book',
  'music_headphones',
  'shocked_exclaim',
  'shy_blush',
  'cheeky_wink',
  'dreaming_food',
  'smug_proud',
  'fast_flight',
] as const;

const STAGE_2_EXPRESSIONS: readonly RyuSpritePose[] = [
  'idle_happy',
  'excited_sparkle',
  'curious_tilt',
  'manga_book',
  'love_heart_eyes',
  'cozy_sleep',
  'sad_teary',
  'blue_aura_surge',
  'music_headphones',
] as const;

const STAGE_3_EXPRESSIONS: readonly RyuSpritePose[] = [
  'idle_happy',
  'alert_gaze',
  'overdrive_flame',
  'curious_tilt',
  'cozy_sleep',
  'love_heart_eyes',
  'heartbreak_sad',
  'monarch_rage',
] as const;

export const STAGE_EXPRESSIONS: Record<RyuEvolutionStage, readonly RyuSpritePose[]> = {
  1: STAGE_1_EXPRESSIONS,
  2: STAGE_2_EXPRESSIONS,
  3: STAGE_3_EXPRESSIONS,
};

export const ALL_RYU_POSES: readonly RyuSpritePose[] = Array.from(
  new Set([...STAGE_1_EXPRESSIONS, ...STAGE_2_EXPRESSIONS, ...STAGE_3_EXPRESSIONS])
);

const LEGACY_POSE_ALIAS: Record<string, RyuSpritePose> = {
  celebrate_stars: 'excited_sparkle',
  search_magnifier: 'curious_tilt',
  ledge_peek: 'curious_tilt',
  level_up_flex: 'overdrive_flame',
  flame_breath: 'fierce_crouch',
  barrel_roll: 'fast_flight',
  dizzy_spin: 'shocked_exclaim',
  overdrive_aura: 'overdrive_flame',
  monarch_overdrive: 'overdrive_flame',
  sneaky_stalk: 'fierce_crouch',
  yawn_stretch: 'cozy_sleep',
  chasing_tail: 'cheeky_wink',
  wink_finger_guns: 'cheeky_wink',
  panic_flail: 'shocked_exclaim',
  hyped_bouncing: 'excited_sparkle',
  dj_singing: 'music_headphones',
  dj_note_orb: 'music_headphones',
  dj_grumpy: 'fierce_crouch',
  dj_crying: 'sad_teary',
  dj_curious: 'curious_tilt',
  dj_sleep: 'cozy_sleep',
  dj_heart_eyes: 'love_heart_eyes',
  dj_flight: 'fast_flight',
};

export function normalizeRyuPose(pose: RyuPose): RyuSpritePose {
  if (pose in LEGACY_POSE_ALIAS) {
    return LEGACY_POSE_ALIAS[pose];
  }
  return pose as RyuSpritePose;
}

export function getRyuPoseLabel(pose: RyuPose): string {
  return RYU_POSE_LABELS[normalizeRyuPose(pose)] || 'Beaming';
}

export interface RyuAuraPalette {
  primary: string;
  secondary: string;
  glow: string;
  wingEdge: string;
  flameCore: string;
}

export const NATURAL_RYU_PALETTE: RyuAuraPalette = {
  primary: '#F59E0B',
  secondary: '#38BDF8',
  glow: 'transparent',
  wingEdge: '#FDE68A',
  flameCore: '#FBBF24',
};

export function resolveRyuAuraColors(
  _auraTheme?: RyuAuraTheme,
  _coatKey?: LuxuryFrameKey | string | null,
  _rank?: string
): RyuAuraPalette {
  return NATURAL_RYU_PALETTE;
}

/**
 * Strictly 3 Level-Based Ryu Stages (no role locks):
 * - Stage 1: Hatchling (Lv. 1–24)
 * - Stage 2: Drake (Lv. 25–49)
 * - Stage 3: Dragon (Lv. 50+)
 */
export function getRyuEvolutionStage(level: number): RyuEvolutionStage {
  const safeLevel = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  if (safeLevel >= 50) return 3;
  if (safeLevel >= 25) return 2;
  return 1;
}

export function isRyuStageUnlocked(
  targetStage: RyuEvolutionStage,
  level: number
): boolean {
  return getRyuEvolutionStage(level) >= targetStage;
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
      nextStageTitle: 'Dragon',
      levelsRemaining: Math.max(1, 50 - safeLevel),
      stageProgressPct: pct,
    };
  }
  const pct = Math.min(100, Math.max(0, Math.round(((safeLevel - 1) / 24) * 100)));
  return {
    stage: 1,
    nextStage: 2,
    nextStageTitle: 'Drake',
    levelsRemaining: Math.max(1, 25 - safeLevel),
    stageProgressPct: pct,
  };
}

// ---------------------------------------------------------------------------
// 60fps 2D Spring Physics (stiffness: 120, damping: 18, mass: 0.8)
// ---------------------------------------------------------------------------
export interface RyuSpringState2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface RyuSpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export const RYU_FLIGHT_SPRING: RyuSpringConfig = {
  stiffness: 120,
  damping: 18,
  mass: 0.8,
};

export function stepRyuSpring2D(
  state: RyuSpringState2D,
  target: {x: number; y: number},
  dtSec: number,
  config: RyuSpringConfig = RYU_FLIGHT_SPRING
): {state: RyuSpringState2D; settled: boolean} {
  const dt = Math.min(0.033, Math.max(0.001, dtSec));
  const fx = -config.stiffness * (state.x - target.x) - config.damping * state.vx;
  const fy = -config.stiffness * (state.y - target.y) - config.damping * state.vy;
  const ax = fx / config.mass;
  const ay = fy / config.mass;

  const vx = state.vx + ax * dt;
  const vy = state.vy + ay * dt;
  const x = state.x + vx * dt;
  const y = state.y + vy * dt;

  const dist = Math.hypot(target.x - x, target.y - y);
  const speed = Math.hypot(vx, vy);
  const settled = dist < 0.75 && speed < 4;

  if (settled) {
    return {
      state: {x: target.x, y: target.y, vx: 0, vy: 0},
      settled: true,
    };
  }
  return {
    state: {x, y, vx, vy},
    settled: false,
  };
}

export interface RyuReactionResult {
  pose: RyuSpritePose;
  quip?: string;
  durationMs: number;
  priority: number;
  celebrateHop?: boolean;
}

export function resolveThrowReaction(speedPxPerSec: number): RyuReactionResult {
  if (speedPxPerSec >= 900) {
    return {
      pose: 'shocked_exclaim',
      quip: 'Whoa—cosmic spin!',
      durationMs: 2600,
      priority: 4,
    };
  }
  return {
    pose: 'cheeky_wink',
    quip: 'Soft landing!',
    durationMs: 2200,
    priority: 3,
  };
}

export function getContextualBaselinePose(
  activeTab: string,
  isMusicPlaying?: boolean,
  stage: RyuEvolutionStage = 1
): RyuSpritePose {
  if (isMusicPlaying) {
    return stage === 3 ? 'idle_happy' : 'music_headphones';
  }
  if (activeTab === 'manga') {
    return stage === 3 ? 'alert_gaze' : 'manga_book';
  }
  if (activeTab === 'anime') {
    return stage === 1 ? 'anime_popcorn' : 'idle_happy';
  }
  if (activeTab === 'explore') {
    return 'curious_tilt';
  }
  return 'idle_happy';
}

export function mapAppEventToRyuPose(
  eventType: string,
  detail?: Record<string, unknown>,
  stage: RyuEvolutionStage = 1
): RyuReactionResult | null {
  switch (eventType) {
    case 'ryuxy:xp-earned': {
      const amount = Number(detail?.amount ?? 0);
      if (amount >= 40) {
        return {
          pose:
            stage === 3
              ? 'overdrive_flame'
              : stage === 2
              ? 'blue_aura_surge'
              : 'excited_sparkle',
          quip: `+${Math.round(amount)} XP!`,
          durationMs: 3200,
          priority: 4,
          celebrateHop: true,
        };
      }
      return {
        pose: stage === 3 ? 'overdrive_flame' : 'excited_sparkle',
        quip: amount > 0 ? `+${Math.round(amount)} XP!` : '+XP!',
        durationMs: 2600,
        priority: 3,
        celebrateHop: true,
      };
    }
    case 'ryuxy:level-up':
      return {
        pose:
          stage === 3
            ? 'overdrive_flame'
            : stage === 2
            ? 'blue_aura_surge'
            : 'smug_proud',
        quip: 'Level Up!!',
        durationMs: 3800,
        priority: 5,
        celebrateHop: true,
      };
    case 'ryuxy:raphael-summon':
      return {
        pose: stage === 3 ? 'alert_gaze' : stage === 2 ? 'curious_tilt' : 'shocked_exclaim',
        quip: 'Wisdom King!',
        durationMs: 2800,
        priority: 4,
      };
    case 'ryuxy:media-rated': {
      const rating = Number(detail?.rating ?? 0);
      const status = String(detail?.status || '');
      const isFavorite = Boolean(detail?.favorite || detail?.isFavorite);
      if (rating >= 9 || isFavorite) {
        return {
          pose: 'love_heart_eyes',
          quip: 'Peak!',
          durationMs: 3200,
          priority: 4,
        };
      }
      if (status === 'dropped') {
        return {
          pose: stage === 3 ? 'heartbreak_sad' : 'sad_teary',
          quip: 'Dropped...',
          durationMs: 3000,
          priority: 3,
        };
      }
      if (status === 'completed') {
        return {
          pose: stage === 3 ? 'overdrive_flame' : 'excited_sparkle',
          quip: 'Cleared!',
          durationMs: 2800,
          priority: 3,
          celebrateHop: true,
        };
      }
      return {
        pose: stage === 3 ? 'idle_happy' : stage === 2 ? 'excited_sparkle' : 'cheeky_wink',
        quip: 'Saved!',
        durationMs: 2200,
        priority: 2,
      };
    }
    case 'ryuxy:music-state': {
      const playing = Boolean(detail?.isPlaying);
      return playing
        ? {
            pose: stage === 3 ? 'idle_happy' : 'music_headphones',
            quip: 'Vibing!',
            durationMs: 4200,
            priority: 2,
          }
        : null;
    }
    case 'ryuxy:manga-reading':
      return detail?.active
        ? {
            pose: stage === 3 ? 'alert_gaze' : 'manga_book',
            quip: 'Reading time!',
            durationMs: 3200,
            priority: 2,
          }
        : null;
    case 'ryuxy:search-active':
      return detail?.active
        ? {
            pose: 'curious_tilt',
            quip: 'Searching...',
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
  stage?: RyuEvolutionStage;
  seed?: number;
}): {pose: RyuSpritePose; shouldTeleport: boolean; shouldRoam: boolean; quip?: string} {
  const r =
    typeof opts.seed === 'number' && Number.isFinite(opts.seed)
      ? Math.abs(opts.seed % 1)
      : Math.random();
  const stage = opts.stage ?? 1;

  if (opts.isMusicPlaying) {
    return {
      pose: stage === 3 ? 'idle_happy' : 'music_headphones',
      shouldTeleport: false,
      shouldRoam: false,
    };
  }

  if (opts.activeTab === 'manga' && r < 0.28) {
    return {
      pose: stage === 3 ? 'alert_gaze' : 'manga_book',
      shouldTeleport: false,
      shouldRoam: false,
    };
  }
  if (opts.activeTab === 'anime' && r < 0.24) {
    return {
      pose: stage === 1 ? 'anime_popcorn' : 'idle_happy',
      shouldTeleport: false,
      shouldRoam: false,
    };
  }

  const idlePool: RyuSpritePose[] =
    stage === 3
      ? ['idle_happy', 'alert_gaze', 'curious_tilt', 'love_heart_eyes', 'overdrive_flame']
      : stage === 2
      ? ['idle_happy', 'excited_sparkle', 'curious_tilt', 'love_heart_eyes', 'blue_aura_surge']
      : ['cheeky_wink', 'shy_blush', 'smug_proud', 'curious_tilt', 'excited_sparkle', 'fierce_crouch'];

  // Occasional Astral Starlight Teleport between safe corner perches during idle
  const shouldTeleport = r >= 0.82;
  const pose = idlePool[Math.floor(r * idlePool.length) % idlePool.length] ?? 'idle_happy';
  return {
    pose,
    shouldTeleport,
    shouldRoam: false,
  };
}
