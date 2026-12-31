import type {LuxuryFrameKey} from '../components/SovereignRoleBadge';

export type RyuEvolutionStage = 1 | 2 | 3;

export type RyuAuraTheme = 'rank' | 'monarch' | 'cyan' | 'violet';
export type RyuFlightMode = 'roam' | 'perch';
export type RyuPerchCorner = 'bottom-right' | 'bottom-left';

export const RYU_DEFAULT_FLIGHT_MODE: RyuFlightMode = 'perch';
export const RYU_SAFE_PERCH_CORNERS: readonly RyuPerchCorner[] = [
  'bottom-right',
  'bottom-left',
] as const;

export function isRyuRoamingEnabled(mode?: RyuFlightMode | null): boolean {
  return mode === 'roam';
}

export function pickNextRyuPerchCorner(
  current: RyuPerchCorner | string,
  _seed?: number
): RyuPerchCorner {
  if (current === 'bottom-right') return 'bottom-left';
  if (current === 'bottom-left') return 'bottom-right';
  return 'bottom-right';
}

export const RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX = 94;
export const RYU_MOBILE_NAV_TOP_PAD_PX = 30;
export const RYU_MOBILE_NAV_GAP_PX = 11;
export const RYU_DESKTOP_BOTTOM_PX = 23;
export const RYU_COMPOSER_EXTRA_PX = 64;

export function resolveRyuPerchBottomOffsetPx(opts: {
  navHeightPx: number;
  navVisible: boolean;
  isDesktop: boolean;
  perchBottomOffsetPx?: number;
  hasBottomComposer?: boolean;
}): number {
  const safeNavHeight =
    Number.isFinite(opts.navHeightPx) && opts.navHeightPx > 0
      ? opts.navHeightPx
      : RYU_DEFAULT_MOBILE_NAV_HEIGHT_PX;
  const composerRaisedPx = safeNavHeight + RYU_COMPOSER_EXTRA_PX;
  const pillTopFromBottomPx = Math.max(0, safeNavHeight - RYU_MOBILE_NAV_TOP_PAD_PX);
  const baseOffset =
    typeof opts.perchBottomOffsetPx === 'number'
      ? opts.perchBottomOffsetPx
      : !opts.isDesktop && opts.navVisible
      ? pillTopFromBottomPx + RYU_MOBILE_NAV_GAP_PX
      : RYU_DESKTOP_BOTTOM_PX;
  return opts.hasBottomComposer ? Math.max(baseOffset, composerRaisedPx) : baseOffset;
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
  // Stage 2: Drake exclusives & DJ Drake poses
  | 'blue_aura_surge'
  | 'dj_singing'
  | 'dj_note_orb'
  | 'dj_grumpy'
  | 'dj_crying'
  | 'dj_curious'
  | 'dj_sleep'
  | 'dj_heart_eyes'
  | 'dj_flight'
  | 'ledge_peek'
  // Stage 3: Dragon exclusives (Sheet 3 cols 2-3 + Part A + Part B = 32 expressions)
  | 'alert_gaze'
  | 'overdrive_flame'
  | 'monarch_rage'
  | 'heartbreak_sad'
  | 'monarch_overdrive'
  | 'flame_breath'
  | 'search_magnifier'
  | 'victory_peace'
  | 'meditation_rune'
  | 'barrel_roll'
  | 'laughing_joy'
  | 'salute_claw'
  | 'yawn_stretch'
  | 'sneaky_stalk'
  | 'dizzy_spin'
  | 'royal_bow';

/** Backward-compatible union supporting legacy pose keys alongside the sprite poses */
export type RyuPose =
  | RyuSpritePose
  | 'celebrate_stars'
  | 'level_up_flex'
  | 'overdrive_aura'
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
 * Strictly 3 Sequence-Based Evolution Stages for all collectors (zero role locks):
 * `minLevel`/`maxLevel` store the monotonic 1..10 Sequence rankIndex (1 = Seq 9 Initiate, 10 = Seq 0 Transcended):
 * - Stage 1: Hatchling (Seq 9–8, rankIndex 1–2) — 16 expressions (Sheet 1 Hatchling)
 * - Stage 2: Drake (Seq 7–5, rankIndex 3–5) — 25 expressions (9 Sheet 2 Drake + 8 DJ Drake + 8 Drake Expansion)
 * - Stage 3: Dragon (Seq 4–0, rankIndex 6–10) — 32 expressions (8 Sheet 3 Armored Dragon + 12 Part A + 12 Part B)
 */
export const RYU_STAGES: readonly RyuStageMeta[] = [
  {
    stage: 1,
    title: 'Hatchling',
    shortTitle: 'Hatchling',
    subtitle: 'Curious starlight hatchling with flame tail and starry eyes',
    minLevel: 1,
    maxLevel: 2,
    unlockHint: 'Seq 9–8',
    accentHex: '#60A5FA',
  },
  {
    stage: 2,
    title: 'Drake',
    shortTitle: 'Drake',
    subtitle: 'Full-winged nebula drake pulsing with azure starlight energy',
    minLevel: 3,
    maxLevel: 5,
    unlockHint: 'Seq 7–5',
    accentHex: '#38BDF8',
  },
  {
    stage: 3,
    title: 'Dragon',
    shortTitle: 'Dragon',
    subtitle: 'Crimson-gold armored astral dragon forged in starlight flame',
    minLevel: 6,
    maxLevel: null,
    unlockHint: 'Seq 4–0',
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
  dj_singing: 'DJ Singing',
  dj_note_orb: 'Note Orb',
  dj_grumpy: 'DJ Grumpy',
  dj_crying: 'DJ Crying',
  dj_curious: 'DJ Curious',
  dj_sleep: 'DJ Chill Nap',
  dj_heart_eyes: 'DJ Heart Eyes',
  dj_flight: 'DJ Flight',
  ledge_peek: 'Ledge Peek',
  flame_breath: 'Flame Breath',
  search_magnifier: 'Searching',
  victory_peace: 'Victory',
  meditation_rune: 'Meditation',
  barrel_roll: 'Barrel Roll',
  laughing_joy: 'Laughing',
  salute_claw: 'Salute',
  yawn_stretch: 'Yawn Stretch',
  sneaky_stalk: 'Sneaky',
  dizzy_spin: 'Dizzy',
  royal_bow: 'Royal Bow',
};

/**
 * Strictly stage-consistent expression sets (`Stage 1: 16` -> `Stage 2: 25` -> `Stage 3: 32`)
 * — each stage contains ONLY its own character artwork with zero cross-stage mixing.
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
  // 9 existing Drake poses (Sheet 2 cols 0–2)
  'idle_happy',
  'excited_sparkle',
  'curious_tilt',
  'manga_book',
  'love_heart_eyes',
  'cozy_sleep',
  'sad_teary',
  'blue_aura_surge',
  'music_headphones',
  // 8 existing DJ Drake poses (Sheet 3 cols 0–1)
  'dj_singing',
  'dj_note_orb',
  'dj_grumpy',
  'dj_crying',
  'dj_curious',
  'dj_sleep',
  'dj_heart_eyes',
  'dj_flight',
  // 8 new Drake Expansion poses
  'anime_popcorn',
  'fast_flight',
  'shocked_exclaim',
  'cheeky_wink',
  'smug_proud',
  'shy_blush',
  'dreaming_food',
  'ledge_peek',
] as const;

const STAGE_3_EXPRESSIONS: readonly RyuSpritePose[] = [
  // 8 existing Armored Dragon poses (Sheet 3 cols 2–3)
  'idle_happy',
  'alert_gaze',
  'monarch_rage',
  'heartbreak_sad',
  'curious_tilt',
  'cozy_sleep',
  'love_heart_eyes',
  'overdrive_flame',
  // 12 new Armored Dragon Part A poses
  'anime_popcorn',
  'manga_book',
  'music_headphones',
  'fast_flight',
  'smug_proud',
  'cheeky_wink',
  'excited_sparkle',
  'shocked_exclaim',
  'shy_blush',
  'flame_breath',
  'dreaming_food',
  'ledge_peek',
  // 12 new Armored Dragon Part B poses
  'dj_singing',
  'dj_note_orb',
  'search_magnifier',
  'victory_peace',
  'meditation_rune',
  'barrel_roll',
  'laughing_joy',
  'salute_claw',
  'yawn_stretch',
  'sneaky_stalk',
  'dizzy_spin',
  'royal_bow',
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
  level_up_flex: 'overdrive_flame',
  overdrive_aura: 'overdrive_flame',
  monarch_overdrive: 'overdrive_flame',
  chasing_tail: 'cheeky_wink',
  wink_finger_guns: 'cheeky_wink',
  panic_flail: 'shocked_exclaim',
  hyped_bouncing: 'excited_sparkle',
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
 * Map a Sequence number (9 down to 0) directly to its unlocked Ryu evolution stage:
 * - Seq 9–8 -> Stage 1 (Hatchling)
 * - Seq 7–5 -> Stage 2 (Drake)
 * - Seq 4–0 -> Stage 3 (Dragon)
 */
export function getRyuEvolutionStageForSequence(sequenceNumber: number): RyuEvolutionStage {
  const safeSeq = Number.isFinite(sequenceNumber)
    ? Math.max(0, Math.min(9, Math.floor(sequenceNumber)))
    : 9;
  if (safeSeq <= 4) return 3;
  if (safeSeq <= 7) return 2;
  return 1;
}

/**
 * Strictly 3 Sequence-Based Ryu Stages (no role locks):
 * Accepts `rankIndex` (1 = Seq 9 Initiate … 6 = Seq 4 Ascendant … 10 = Seq 0 Transcended),
 * matching `computeLifetimeLevel(xp).level`.
 * - Stage 1: Hatchling (Seq 9–8, rankIndex 1–2)
 * - Stage 2: Drake (Seq 7–5, rankIndex 3–5)
 * - Stage 3: Dragon (Seq 4–0, rankIndex 6–10)
 */
export function getRyuEvolutionStage(level: number): RyuEvolutionStage {
  const safeRankIndex = Number.isFinite(level)
    ? Math.max(1, Math.min(10, Math.floor(level)))
    : 1;
  const sequenceNumber = 10 - safeRankIndex;
  return getRyuEvolutionStageForSequence(sequenceNumber);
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

export function resolveEquippedRyuStage(
  level: number,
  preferredStage?: RyuEvolutionStage | number | null
): RyuEvolutionStage {
  const maxUnlocked = getRyuEvolutionStage(level);
  if (
    (preferredStage === 1 || preferredStage === 2 || preferredStage === 3) &&
    preferredStage <= maxUnlocked
  ) {
    return preferredStage;
  }
  return maxUnlocked;
}

export function getRyuEvolutionProgress(level: number): {
  stage: RyuEvolutionStage;
  sequenceNumber: number;
  nextStage: RyuEvolutionStage | null;
  nextStageTitle: string | null;
  nextSequenceLabel: string | null;
  allStagesUnlocked: boolean;
  sequencesRemaining: number;
  levelsRemaining: number;
  stageProgressPct: number;
} {
  const safeRankIndex = Number.isFinite(level)
    ? Math.max(1, Math.min(10, Math.floor(level)))
    : 1;
  const sequenceNumber = 10 - safeRankIndex;

  if (sequenceNumber <= 4) {
    return {
      stage: 3,
      sequenceNumber,
      nextStage: null,
      nextStageTitle: null,
      nextSequenceLabel: null,
      allStagesUnlocked: true,
      sequencesRemaining: 0,
      levelsRemaining: 0,
      stageProgressPct: 100,
    };
  }
  if (sequenceNumber <= 7) {
    const remaining = Math.max(1, sequenceNumber - 4);
    const pct = Math.min(100, Math.max(0, Math.round(((safeRankIndex - 3) / 3) * 100)));
    return {
      stage: 2,
      sequenceNumber,
      nextStage: 3,
      nextStageTitle: 'Dragon',
      nextSequenceLabel: 'Seq 4',
      allStagesUnlocked: false,
      sequencesRemaining: remaining,
      levelsRemaining: remaining,
      stageProgressPct: pct,
    };
  }
  const remaining = Math.max(1, sequenceNumber - 7);
  const pct = Math.min(100, Math.max(0, Math.round(((safeRankIndex - 1) / 2) * 100)));
  return {
    stage: 1,
    sequenceNumber,
    nextStage: 2,
    nextStageTitle: 'Drake',
    nextSequenceLabel: 'Seq 7',
    allStagesUnlocked: false,
    sequencesRemaining: remaining,
    levelsRemaining: remaining,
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
    return 'music_headphones';
  }
  if (activeTab === 'manga') {
    return 'manga_book';
  }
  if (activeTab === 'anime') {
    return 'anime_popcorn';
  }
  if (activeTab === 'explore') {
    return stage === 3 ? 'search_magnifier' : stage === 2 ? 'dj_curious' : 'curious_tilt';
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
        pose: stage === 3 ? 'victory_peace' : 'excited_sparkle',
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
        pose: stage === 3 ? 'search_magnifier' : stage === 2 ? 'dj_curious' : 'curious_tilt',
        quip: 'Ready.',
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
          pose: stage === 3 ? 'victory_peace' : 'excited_sparkle',
          quip: 'Cleared!',
          durationMs: 2800,
          priority: 3,
          celebrateHop: true,
        };
      }
      return {
        pose: stage === 3 ? 'salute_claw' : stage === 2 ? 'cheeky_wink' : 'cheeky_wink',
        quip: 'Saved!',
        durationMs: 2200,
        priority: 2,
      };
    }
    case 'ryuxy:music-state': {
      const playing = Boolean(detail?.isPlaying);
      return playing
        ? {
            pose: stage === 1 ? 'music_headphones' : 'dj_singing',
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
            pose: stage === 3 ? 'search_magnifier' : stage === 2 ? 'dj_curious' : 'curious_tilt',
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
    const musicPool: RyuSpritePose[] =
      stage === 1
        ? ['music_headphones']
        : ['music_headphones', 'dj_singing', 'dj_note_orb'];
    return {
      pose: musicPool[Math.floor(r * musicPool.length) % musicPool.length] ?? 'music_headphones',
      shouldTeleport: false,
      shouldRoam: false,
    };
  }

  if (opts.activeTab === 'manga' && r < 0.28) {
    return {
      pose: 'manga_book',
      shouldTeleport: false,
      shouldRoam: false,
    };
  }
  if (opts.activeTab === 'anime' && r < 0.24) {
    return {
      pose: 'anime_popcorn',
      shouldTeleport: false,
      shouldRoam: false,
    };
  }

  const idlePool: RyuSpritePose[] =
    stage === 3
      ? [
          'idle_happy',
          'cheeky_wink',
          'smug_proud',
          'victory_peace',
          'meditation_rune',
          'laughing_joy',
          'salute_claw',
          'royal_bow',
          'ledge_peek',
          'flame_breath',
        ]
      : stage === 2
      ? [
          'idle_happy',
          'excited_sparkle',
          'cheeky_wink',
          'smug_proud',
          'shy_blush',
          'ledge_peek',
          'dj_curious',
          'dj_heart_eyes',
          'blue_aura_surge',
        ]
      : ['cheeky_wink', 'shy_blush', 'smug_proud', 'curious_tilt', 'excited_sparkle', 'fierce_crouch'];

  // Keep idle antics anchored cleanly in bottom-right (manual double-tap still toggles bottom-right <-> bottom-left)
  const shouldTeleport = false;
  const pose = idlePool[Math.floor(r * idlePool.length) % idlePool.length] ?? 'idle_happy';
  return {
    pose,
    shouldTeleport,
    shouldRoam: false,
  };
}
