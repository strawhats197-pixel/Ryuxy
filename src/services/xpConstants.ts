import type {MediaType, WatchlistEntry} from '../types/anime';

// Round action XP values (single source of truth across Ryuxy)
export const XP_PER_EPISODE = 30;
export const XP_PER_CHAPTER = 20;
export const XP_MOVIE_COMPLETION = 200;
export const XP_SERIES_COMPLETION = 300;
export const XP_RATE_TITLE = 50; // Rating or Review note
export const XP_RATE_EPISODE = 25;
export const XP_DAILY_STREAK_BASE = 50; // Days 1–6
export const XP_DAILY_STREAK_7PLUS = 100; // Day 7+
export const XP_TRIVIA_REGULAR = 15;
export const XP_TRIVIA_BOSS = 40;
export const XP_TRIVIA_DAILY_MAX = 100; // 4 regular (+15) + 1 boss (+40)
export const XP_APPROVED_LINK = 500;
export const XP_REFERRAL_REFERRER = 500;
export const XP_REFERRAL_INVITEE = 250;

export const XP_REBALANCE_VERSION = 'xp_rebalance_v4_10seq';

export type SequenceTierKey =
  | 'newbie'          // Seq 9 · Initiate (Brushed Steel & Clear Quartz)
  | 'wanderer'        // Seq 8 · Wanderer (Silver-Teal & Glacial Jade)
  | 'otaku'           // Seq 7 · Awakened (Arctic Sapphire & Frost Cyan)
  | 'conqueror'       // Seq 6 · Conqueror (Dark Gunmetal & Oxblood Wine Ruby)
  | 'elite'           // Seq 5 · Saint (Brushed Platinum & Padparadscha Copper)
  | 'transcended'     // Seq 4 · Ascendant (Champagne Gold & Burnt Honey Amber)
  | 'mythic'          // Seq 3 · Eternal (Pure Emerald & Obsidian-Titanium)
  | 'seeker'          // Seq 2 · Beyonder (Ivory-Gold & Opal White-Diamond)
  | 'emperor'         // Seq 1 · Primordial (Obsidian-Titanium & Royal Violet)
  | 'transcended_apex'; // Seq 0 · Transcended (Champagne Gold & Deep Crimson Red)

export type SequenceNumber = 9 | 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0;

export interface SequenceTierMeta {
  /** Rank number where 9 is lowest (Initiate) and 0 is pinnacle (Transcended). */
  sequenceNumber: SequenceNumber;
  /** Monotonic 1..10 rank index (1 = Seq 9 Initiate, 10 = Seq 0 Transcended) for sorting/compat. */
  rankIndex: number;
  label: string;       // e.g. 'Sequence 3'
  shortLabel: string;  // e.g. 'SEQ 3'
  title: string;       // e.g. 'Beyonder'
  fullLabel: string;   // e.g. 'Sequence 3 · Beyonder'
  compactBadge: string; // e.g. 'SEQ 3 · BEYONDER'
  materialName: string;
  emblemKey: SequenceTierKey;
  minXp: number;
  maxXp: number | null; // null = pinnacle uncapped (1,000,000+ XP)
  /** Internal compatibility integer key (1..10) — NEVER rendered as a numeric "Level". */
  minLevel: number;
  maxLevel: number | null;
  color: string;
  secondaryColor: string;
  subtitle: string;
}

/**
 * Pure 10-Sequence Progression Ladder (Sequence 9 down to Sequence 0, 1,000,000 XP pinnacle).
 * Single source of truth across Profile, Celestial Altar, Leaderboards, Friends, Share Cards & Ceremonies.
 */
export const SEQUENCE_TIERS: readonly SequenceTierMeta[] = [
  {
    sequenceNumber: 9,
    rankIndex: 1,
    label: 'Sequence 9',
    shortLabel: 'SEQ 9',
    title: 'Initiate',
    fullLabel: 'Sequence 9 · Initiate',
    compactBadge: 'SEQ 9 · INITIATE',
    materialName: 'Brushed Steel & Clear Quartz',
    emblemKey: 'newbie',
    minXp: 0,
    maxXp: 4999,
    minLevel: 1,
    maxLevel: 1,
    color: '#CBD5E1',
    secondaryColor: '#94A3B8',
    subtitle: 'Enhanced minimalist 4-point faceted clear quartz star on a smooth steel-platinum dial.',
  },
  {
    sequenceNumber: 8,
    rankIndex: 2,
    label: 'Sequence 8',
    shortLabel: 'SEQ 8',
    title: 'Wanderer',
    fullLabel: 'Sequence 8 · Wanderer',
    compactBadge: 'SEQ 8 · WANDERER',
    materialName: 'Silver-Teal & Glacial Jade',
    emblemKey: 'wanderer',
    minXp: 5000,
    maxXp: 14999,
    minLevel: 2,
    maxLevel: 2,
    color: '#7CC4B8',
    secondaryColor: '#2DD4BF',
    subtitle: 'Eight-point glacial teal star crest.',
  },
  {
    sequenceNumber: 7,
    rankIndex: 3,
    label: 'Sequence 7',
    shortLabel: 'SEQ 7',
    title: 'Awakened',
    fullLabel: 'Sequence 7 · Awakened',
    compactBadge: 'SEQ 7 · AWAKENED',
    materialName: 'Arctic Sapphire & Frost Cyan',
    emblemKey: 'otaku',
    minXp: 15000,
    maxXp: 39999,
    minLevel: 3,
    maxLevel: 3,
    color: '#1E4E8C',
    secondaryColor: '#7DD3FC',
    subtitle: 'Sculpted awakening eye with arctic sapphire brow inlays.',
  },
  {
    sequenceNumber: 6,
    rankIndex: 4,
    label: 'Sequence 6',
    shortLabel: 'SEQ 6',
    title: 'Conqueror',
    fullLabel: 'Sequence 6 · Conqueror',
    compactBadge: 'SEQ 6 · CONQUEROR',
    materialName: 'Dark Gunmetal & Oxblood Wine Ruby',
    emblemKey: 'conqueror',
    minXp: 40000,
    maxXp: 99999,
    minLevel: 4,
    maxLevel: 4,
    color: '#52525B',
    secondaryColor: '#991B1B',
    subtitle: 'Bold three-peak crown with crimson accents and a diamond-cut ruby core.',
  },
  {
    sequenceNumber: 5,
    rankIndex: 5,
    label: 'Sequence 5',
    shortLabel: 'SEQ 5',
    title: 'Saint',
    fullLabel: 'Sequence 5 · Saint',
    compactBadge: 'SEQ 5 · SAINT',
    materialName: 'Brushed Platinum & Padparadscha Copper',
    emblemKey: 'elite',
    minXp: 100000,
    maxXp: 199999,
    minLevel: 5,
    maxLevel: 5,
    color: '#D1D5DB',
    secondaryColor: '#C2410C',
    subtitle: 'Hexagonal step-cut sunrise coral-copper sapphire with a soft inner glow.',
  },
  {
    sequenceNumber: 4,
    rankIndex: 6,
    label: 'Sequence 4',
    shortLabel: 'SEQ 4',
    title: 'Ascendant',
    fullLabel: 'Sequence 4 · Ascendant',
    compactBadge: 'SEQ 4 · ASCENDANT',
    materialName: 'Champagne Gold & Burnt Honey Amber',
    emblemKey: 'transcended',
    minXp: 200000,
    maxXp: 349999,
    minLevel: 6,
    maxLevel: 6,
    color: '#D9BA78',
    secondaryColor: '#B45309',
    subtitle: 'Sovereign golden eagle with a honey-amber core.',
  },
  {
    sequenceNumber: 3,
    rankIndex: 7,
    label: 'Sequence 3',
    shortLabel: 'SEQ 3',
    title: 'Eternal',
    fullLabel: 'Sequence 3 · Eternal',
    compactBadge: 'SEQ 3 · ETERNAL',
    materialName: 'Pure Emerald & Obsidian-Titanium',
    emblemKey: 'mythic',
    minXp: 350000,
    maxXp: 549999,
    minLevel: 7,
    maxLevel: 7,
    color: '#10B981',
    secondaryColor: '#374151',
    subtitle: 'Flowing emerald crystal infinity ribbon.',
  },
  {
    sequenceNumber: 2,
    rankIndex: 8,
    label: 'Sequence 2',
    shortLabel: 'SEQ 2',
    title: 'Beyonder',
    fullLabel: 'Sequence 2 · Beyonder',
    compactBadge: 'SEQ 2 · BEYONDER',
    materialName: 'Ivory-Gold & Opal White-Diamond',
    emblemKey: 'seeker',
    minXp: 550000,
    maxXp: 749999,
    minLevel: 8,
    maxLevel: 8,
    color: '#E7D5A8',
    secondaryColor: '#F1F5F9',
    subtitle: 'White moonstone-diamond eight-point star framed by golden orbital ellipses.',
  },
  {
    sequenceNumber: 1,
    rankIndex: 9,
    label: 'Sequence 1',
    shortLabel: 'SEQ 1',
    title: 'Primordial',
    fullLabel: 'Sequence 1 · Primordial',
    compactBadge: 'SEQ 1 · PRIMORDIAL',
    materialName: 'Obsidian-Titanium & Royal Violet',
    emblemKey: 'emperor',
    minXp: 750000,
    maxXp: 999999,
    minLevel: 9,
    maxLevel: 9,
    color: '#0F0C29',
    secondaryColor: '#7C3AED',
    subtitle: 'Five fanning obsidian swords with an electric royal-violet crystal core.',
  },
  {
    sequenceNumber: 0,
    rankIndex: 10,
    label: 'Sequence 0',
    shortLabel: 'SEQ 0',
    title: 'Transcended',
    fullLabel: 'Sequence 0 · Transcended',
    compactBadge: 'SEQ 0 · TRANSCENDED',
    materialName: 'Champagne Gold & Deep Crimson Red',
    emblemKey: 'transcended_apex',
    minXp: 1000000,
    maxXp: null,
    minLevel: 10,
    maxLevel: null,
    color: '#D9BA78',
    secondaryColor: '#9F1239',
    subtitle: 'Sovereign wings, floating crown, and ruby four-point star shield.',
  },
] as const;

export const SEQUENCE_PINNACLE_XP = 1_000_000;

/** Ordered milestone sequence numbers (excluding Sequence 9 start) used for celebrations. */
export const SEQUENCE_MILESTONE_NUMBERS: readonly SequenceNumber[] = [
  8, 7, 6, 5, 4, 3, 2, 1, 0,
] as const;

/** Compat alias mapping rankIndex thresholds for legacy references. */
export const SEQUENCE_MILESTONE_LEVELS = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function getSequenceByNumber(seqNum: number): SequenceTierMeta {
  const safe = Math.max(0, Math.min(9, Math.floor(Number.isFinite(seqNum) ? seqNum : 9)));
  return SEQUENCE_TIERS.find((s) => s.sequenceNumber === safe) ?? SEQUENCE_TIERS[0];
}

export function getSequenceByXp(lifetimeXP: number): SequenceTierMeta {
  const xp = Math.max(0, Math.floor(Number.isFinite(lifetimeXP) ? lifetimeXP : 0));
  for (let i = SEQUENCE_TIERS.length - 1; i >= 0; i -= 1) {
    if (xp >= SEQUENCE_TIERS[i].minXp) {
      return SEQUENCE_TIERS[i];
    }
  }
  return SEQUENCE_TIERS[0];
}

export function getNextSequenceByXp(lifetimeXP: number): SequenceTierMeta | null {
  const xp = Math.max(0, Math.floor(Number.isFinite(lifetimeXP) ? lifetimeXP : 0));
  for (const tier of SEQUENCE_TIERS) {
    if (tier.minXp > xp) return tier;
  }
  return null;
}

export function getNextSequenceAfter(seqNum: SequenceNumber): SequenceTierMeta | null {
  if (seqNum <= 0) return null;
  return getSequenceByNumber(seqNum - 1);
}

export interface SequenceProgressSnapshot {
  sequence: SequenceTierMeta;
  nextSequence: SequenceTierMeta | null;
  currentXp: number;
  floorXp: number;
  nextXp: number;
  xpIntoSequence: number;
  stepXp: number;
  xpToNext: number;
  progressPct: number;
  isPinnacle: boolean;
}

export function getSequenceProgress(lifetimeXP: number): SequenceProgressSnapshot {
  const currentXp = Math.max(0, Math.floor(Number.isFinite(lifetimeXP) ? lifetimeXP : 0));
  const sequence = getSequenceByXp(currentXp);
  const nextSequence = getNextSequenceByXp(currentXp);
  if (!nextSequence) {
    return {
      sequence,
      nextSequence: null,
      currentXp,
      floorXp: sequence.minXp,
      nextXp: sequence.minXp,
      xpIntoSequence: currentXp - sequence.minXp,
      stepXp: 1,
      xpToNext: 0,
      progressPct: 100,
      isPinnacle: true,
    };
  }
  const floorXp = sequence.minXp;
  const nextXp = nextSequence.minXp;
  const stepXp = Math.max(1, nextXp - floorXp);
  const xpIntoSequence = Math.max(0, currentXp - floorXp);
  const xpToNext = Math.max(0, nextXp - currentXp);
  const progressPct = Math.min(100, Math.max(0, Math.round((xpIntoSequence / stepXp) * 100)));
  return {
    sequence,
    nextSequence,
    currentXp,
    floorXp,
    nextXp,
    xpIntoSequence,
    stepXp,
    xpToNext,
    progressPct,
    isPinnacle: false,
  };
}

/**
 * Given a user's previously celebrated Sequence number (9..0) and their current Sequence number (9..0),
 * returns every newly crossed Sequence in strict ascending rank order (e.g. 9 -> 7 returns [8, 7]).
 * Lower Sequence number = higher rank. Never skips intermediate Sequences.
 */
export function getCrossedSequences(
  prevCelebratedSequence: number | null | undefined,
  currentSequenceNumber: number
): SequenceNumber[] {
  if (
    typeof prevCelebratedSequence !== 'number' ||
    !Number.isFinite(prevCelebratedSequence)
  ) {
    return [];
  }
  const prev = Math.max(0, Math.min(9, Math.floor(prevCelebratedSequence)));
  const curr = Math.max(0, Math.min(9, Math.floor(currentSequenceNumber)));
  if (curr >= prev) return [];
  const crossed: SequenceNumber[] = [];
  for (let s = prev - 1; s >= curr; s -= 1) {
    crossed.push(s as SequenceNumber);
  }
  return crossed;
}

export function formatSequenceLabel(seq: Pick<SequenceTierMeta, 'label' | 'title'>): string {
  return `${seq.label} · ${seq.title}`;
}

export function formatSequenceBadge(seq: Pick<SequenceTierMeta, 'shortLabel' | 'title'>): string {
  return `${seq.shortLabel} · ${seq.title.toUpperCase()}`;
}

/**
 * Maps internal monotonic rankIndex (1..10) OR legacy level values (1..100+) cleanly to a Sequence.
 * - Values 1..10 map directly to Sequence 9..0.
 */
export function getSequenceForRankIndex(rankIndex: number): SequenceTierMeta {
  const safe = Number.isFinite(rankIndex) ? Math.max(1, Math.min(10, Math.floor(rankIndex))) : 1;
  return SEQUENCE_TIERS[safe - 1] ?? SEQUENCE_TIERS[0];
}

// ===== Legacy compatibility shims (purely Sequence-backed; zero Level UI) =====

export function xpForNextLevel(rankIndex: number): number {
  const seq = getSequenceForRankIndex(rankIndex);
  const next = getNextSequenceAfter(seq.sequenceNumber);
  return next ? Math.max(1, next.minXp - seq.minXp) : 0;
}

export function getStepXpForLevelCurve(rankIndex: number): number {
  const seq = getSequenceForRankIndex(rankIndex);
  const prev = seq.sequenceNumber < 9 ? getSequenceByNumber(seq.sequenceNumber + 1) : null;
  return prev ? Math.max(1, seq.minXp - prev.minXp) : 0;
}

export function getCumulativeXpForLevelCurve(rankIndex: number): number {
  return getSequenceForRankIndex(rankIndex).minXp;
}

export function getSequenceForLevel(rankIndex: number): SequenceTierMeta {
  return getSequenceForRankIndex(rankIndex);
}

export function getNextSequenceForLevel(rankIndex: number): SequenceTierMeta | null {
  const seq = getSequenceForRankIndex(rankIndex);
  return getNextSequenceAfter(seq.sequenceNumber);
}

export function computeProgressiveLevel(lifetimeXP: number): {
  level: number; // Monotonic rankIndex 1..10 (1 = Seq 9, 10 = Seq 0)
  currentLevelXp: number;
  nextLevelXp: number;
  stepXp: number;
  progressPct: number;
  sequence: SequenceTierMeta;
  sequenceNumber: SequenceNumber;
  sequenceLabel: string;
} {
  const prog = getSequenceProgress(lifetimeXP);
  return {
    level: prog.sequence.rankIndex,
    currentLevelXp: prog.floorXp,
    nextLevelXp: prog.nextXp,
    stepXp: prog.stepXp,
    progressPct: prog.progressPct,
    sequence: prog.sequence,
    sequenceNumber: prog.sequence.sequenceNumber,
    sequenceLabel: prog.sequence.label,
  };
}

/**
 * Computes daily streak XP: +50 XP/day for days 1–6, +100 XP/day once at 7d+ streak.
 */
export function computeDailyStreakBonusXp(dailyStreak: number): number {
  const safe = Math.max(0, Math.floor(Number.isFinite(dailyStreak) ? dailyStreak : 0));
  if (safe <= 0) return 0;
  if (safe < 7) return safe * XP_DAILY_STREAK_BASE;
  return 6 * XP_DAILY_STREAK_BASE + (safe - 6) * XP_DAILY_STREAK_7PLUS;
}

export function getDailyStreakRateXp(dailyStreak: number): number {
  return Math.max(0, Math.floor(dailyStreak || 0)) >= 7
    ? XP_DAILY_STREAK_7PLUS
    : XP_DAILY_STREAK_BASE;
}

export interface XpRecalculationInput {
  currentLifetimeXp: number;
  watchlistEntries: Pick<
    WatchlistEntry,
    | 'mediaType'
    | 'format'
    | 'status'
    | 'episodesWatched'
    | 'rating'
    | 'episodeRatings'
    | 'completionXpAwarded'
  >[];
  ratedTitleCount?: number;
  ratedEpisodeCount?: number;
  existingBonusXp?: number;
}

/**
 * Rebalances a user's lifetime XP from their logged episodes, chapters,
 * completed series/movies, rated titles/episodes, and already-earned bonus XP.
 * Strictly monotonic: NEVER lowers an existing lifetimeXP balance.
 */
export function computeRebalancedLifetimeXp(input: XpRecalculationInput): number {
  const current = Math.max(0, Math.floor(input.currentLifetimeXp || 0));
  let mediaXp = 0;
  let inferredRatedTitles = 0;
  let inferredRatedEpisodes = 0;

  for (const item of input.watchlistEntries || []) {
    if (!item) continue;
    const mt = (item.mediaType || 'ANIME').toUpperCase() as MediaType;
    const format = (item.format || 'TV').toUpperCase();
    const isBook = mt === 'BOOK' || format === 'BOOK' || format === 'EPUB' || format === 'PDF';
    const isManga =
      !isBook && (mt === 'MANGA' || format === 'MANGA' || format === 'NOVEL' || format === 'ONE_SHOT');
    const isMovie = !isBook && !isManga && format === 'MOVIE';
    const progress = Math.max(0, Math.floor(item.episodesWatched || 0));
    const completed = Boolean(item.completionXpAwarded || item.status === 'completed');

    if (isMovie) {
      mediaXp += completed ? XP_MOVIE_COMPLETION : 0;
    } else if (isManga || isBook) {
      mediaXp += progress * XP_PER_CHAPTER + (completed ? XP_SERIES_COMPLETION : 0);
    } else {
      mediaXp += progress * XP_PER_EPISODE + (completed ? XP_SERIES_COMPLETION : 0);
    }

    if (typeof item.rating === 'number' && Number.isFinite(item.rating) && item.rating >= 1) {
      inferredRatedTitles += 1;
    }
    if (item.episodeRatings && typeof item.episodeRatings === 'object') {
      inferredRatedEpisodes += Object.values(item.episodeRatings).filter(
        (v) => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 10
      ).length;
    }
  }

  const ratedTitles = Math.max(inferredRatedTitles, Math.max(0, Math.floor(input.ratedTitleCount || 0)));
  const ratedEpisodes = Math.max(
    inferredRatedEpisodes,
    Math.max(0, Math.floor(input.ratedEpisodeCount || 0))
  );
  const bonusXp = Math.max(0, Math.floor(input.existingBonusXp || 0));

  const recalculated =
    mediaXp + ratedTitles * XP_RATE_TITLE + ratedEpisodes * XP_RATE_EPISODE + bonusXp;

  return Math.min(100_000_000, Math.max(current, Math.round(recalculated)));
}

/**
 * Pure anti-farm helper for one-time title rating XP.
 */
export function evaluateOneTimeRatingXp(
  alreadyRatedKeys: string[],
  targetKey: string,
  xpAmount: number
): {xpAwarded: number; nextKeys: string[]; isFirstTime: boolean} {
  const cleanKey = targetKey.trim();
  if (!cleanKey) {
    return {xpAwarded: 0, nextKeys: alreadyRatedKeys, isFirstTime: false};
  }
  const set = new Set(alreadyRatedKeys || []);
  if (set.has(cleanKey)) {
    return {xpAwarded: 0, nextKeys: Array.from(set), isFirstTime: false};
  }
  set.add(cleanKey);
  return {
    xpAwarded: Math.max(0, Math.round(xpAmount)),
    nextKeys: Array.from(set),
    isFirstTime: true,
  };
}
