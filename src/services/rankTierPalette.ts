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
    barClass: 'bg-gradient-to-r from-[#64748b] via-[#94a3b8] to-[#cbd5e1]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  wanderer: {
    id: 'wanderer',
    label: 'Wanderer',
    minLevel: 25,
    cardClass: 'rx-rank-tier-wanderer',
    wrappedClass: 'rx-rank-wrapped-wanderer',
    titleClass: 'text-emerald-300',
    barClass: 'bg-gradient-to-r from-[#047857] via-[#10b981] to-[#34d399]',
    actionClass: 'text-emerald-300 hover:text-emerald-200',
  },
  awakened: {
    id: 'awakened',
    label: 'Awakened',
    minLevel: 50,
    cardClass: 'rx-rank-tier-awakened',
    wrappedClass: 'rx-rank-wrapped-awakened',
    titleClass: 'text-rose-300',
    barClass: 'bg-gradient-to-r from-[#be123c] via-[#e11d48] to-[#fb7185]',
    actionClass: 'text-rose-300 hover:text-rose-200',
  },
  knight: {
    id: 'knight',
    label: 'Knight',
    minLevel: 75,
    cardClass: 'rx-rank-tier-knight',
    wrappedClass: 'rx-rank-wrapped-knight',
    titleClass: 'text-blue-300',
    barClass: 'bg-gradient-to-r from-[#1d4ed8] via-[#2563eb] to-[#60a5fa]',
    actionClass: 'text-blue-300 hover:text-blue-200',
  },
  elite: {
    id: 'elite',
    label: 'Elite',
    minLevel: 100,
    cardClass: 'rx-rank-tier-elite',
    wrappedClass: 'rx-rank-wrapped-elite',
    titleClass: 'text-violet-300',
    barClass: 'bg-gradient-to-r from-[#6d28d9] via-[#7c3aed] to-[#a78bfa]',
    actionClass: 'text-violet-300 hover:text-violet-200',
  },
  emperor: {
    id: 'emperor',
    label: 'Emperor',
    minLevel: 150,
    cardClass: 'rx-rank-tier-emperor',
    wrappedClass: 'rx-rank-wrapped-emperor',
    titleClass: 'text-amber-300',
    barClass: 'bg-gradient-to-r from-[#b45309] via-[#d97706] to-[#fbbf24]',
    actionClass: 'text-amber-300 hover:text-amber-200',
  },
  transcended: {
    id: 'transcended',
    label: 'Transcended',
    minLevel: 199,
    cardClass: 'rx-rank-tier-transcended',
    wrappedClass: 'rx-rank-wrapped-transcended',
    titleClass: 'bg-gradient-to-r from-[#fb7185] via-[#fde68a] to-[#a78bfa] bg-clip-text text-transparent',
    barClass: 'bg-gradient-to-r from-[#f43f5e] via-[#fbbf24] to-[#fde68a]',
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
