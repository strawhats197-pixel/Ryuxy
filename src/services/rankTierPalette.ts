export type RankTierId =
  | 'newbie'
  | 'wanderer'
  | 'awakened'
  | 'knight'
  | 'elite'
  | 'emperor'
  | 'transcended';

export interface RankTierPalette {
  id: RankTierId;
  label: string;
  minLevel: number;
  cardClass: string;
  wrappedClass: string;
  titleClass: string;
  barClass: string;
  actionClass: string;
}

const RANK_TIER_PALETTES: Record<RankTierId, RankTierPalette> = {
  newbie: {
    id: 'newbie',
    label: 'Newbie',
    minLevel: 1,
    cardClass: 'rx-rank-tier-newbie',
    wrappedClass: 'rx-rank-wrapped-newbie',
    titleClass: 'text-slate-200',
    barClass: 'bg-gradient-to-r from-slate-500 via-slate-300 to-slate-200',
    actionClass: 'text-slate-300 hover:text-white',
  },
  wanderer: {
    id: 'wanderer',
    label: 'Wanderer',
    minLevel: 25,
    cardClass: 'rx-rank-tier-wanderer',
    wrappedClass: 'rx-rank-wrapped-wanderer',
    titleClass: 'text-emerald-300',
    barClass: 'bg-gradient-to-r from-emerald-700 via-teal-400 to-emerald-200',
    actionClass: 'text-emerald-300 hover:text-emerald-200',
  },
  awakened: {
    id: 'awakened',
    label: 'Awakened',
    minLevel: 50,
    cardClass: 'rx-rank-tier-awakened',
    wrappedClass: 'rx-rank-wrapped-awakened',
    titleClass: 'text-rose-300',
    barClass: 'bg-gradient-to-r from-rose-700 via-rose-500 to-rose-300',
    actionClass: 'text-rose-300 hover:text-rose-200',
  },
  knight: {
    id: 'knight',
    label: 'Knight',
    minLevel: 75,
    cardClass: 'rx-rank-tier-knight',
    wrappedClass: 'rx-rank-wrapped-knight',
    titleClass: 'text-blue-300',
    barClass: 'bg-gradient-to-r from-indigo-600 via-blue-500 to-sky-300',
    actionClass: 'text-blue-300 hover:text-blue-200',
  },
  elite: {
    id: 'elite',
    label: 'Elite',
    minLevel: 100,
    cardClass: 'rx-rank-tier-elite',
    wrappedClass: 'rx-rank-wrapped-elite',
    titleClass: 'text-violet-300',
    barClass: 'bg-gradient-to-r from-violet-700 via-violet-500 to-purple-300',
    actionClass: 'text-violet-300 hover:text-violet-200',
  },
  emperor: {
    id: 'emperor',
    label: 'Emperor',
    minLevel: 150,
    cardClass: 'rx-rank-tier-emperor',
    wrappedClass: 'rx-rank-wrapped-emperor',
    titleClass: 'text-amber-300',
    barClass: 'bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-200',
    actionClass: 'text-amber-300 hover:text-amber-200',
  },
  transcended: {
    id: 'transcended',
    label: 'Transcended',
    minLevel: 199,
    cardClass: 'rx-rank-tier-transcended',
    wrappedClass: 'rx-rank-wrapped-transcended',
    titleClass: 'bg-gradient-to-r from-rose-300 via-amber-300 to-violet-300 bg-clip-text text-transparent',
    barClass: 'bg-gradient-to-r from-rose-400 via-amber-300 to-violet-300',
    actionClass: 'text-rose-300 hover:text-rose-200',
  },
};

/**
 * Shared rank-tier palette helper used by both the compact Level / XP card
 * and the Wrapped button on Profile -> Account so both always harmonize.
 */
export function getRankTierPalette(level: number): RankTierPalette {
  const safeLevel = Number.isFinite(level) ? Math.floor(level) : 1;
  if (safeLevel >= 199) return RANK_TIER_PALETTES.transcended;
  if (safeLevel >= 150) return RANK_TIER_PALETTES.emperor;
  if (safeLevel >= 100) return RANK_TIER_PALETTES.elite;
  if (safeLevel >= 75) return RANK_TIER_PALETTES.knight;
  if (safeLevel >= 50) return RANK_TIER_PALETTES.awakened;
  if (safeLevel >= 25) return RANK_TIER_PALETTES.wanderer;
  return RANK_TIER_PALETTES.newbie;
}
