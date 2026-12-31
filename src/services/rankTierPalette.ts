export type RankTierId =
  | 'initiate'
  | 'wanderer'
  | 'seeker'
  | 'conqueror'
  | 'awakened'
  | 'beyonder'
  | 'mythic'
  | 'ascendant'
  | 'primordial'
  | 'transcended';

export interface RankTierPalette {
  id: RankTierId;
  label: string;
  sequenceNumber: number;
  minLevel: number;
  cardClass: string;
  wrappedClass: string;
  titleClass: string;
  barClass: string;
  actionClass: string;
}

const RANK_TIER_PALETTES: Record<RankTierId, RankTierPalette> = {
  initiate: {
    id: 'initiate',
    label: 'Initiate',
    sequenceNumber: 9,
    minLevel: 1,
    cardClass: 'rx-rank-tier-newbie',
    wrappedClass: 'rx-rank-wrapped-newbie',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#475569] via-[#94A3B8] to-[#CBD5E1]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  wanderer: {
    id: 'wanderer',
    label: 'Wanderer',
    sequenceNumber: 8,
    minLevel: 2,
    cardClass: 'rx-rank-tier-wanderer',
    wrappedClass: 'rx-rank-wrapped-wanderer',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#0F766E] via-[#2DD4BF] to-[#7CC4B8]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  seeker: {
    id: 'seeker',
    label: 'Awakened',
    sequenceNumber: 7,
    minLevel: 3,
    cardClass: 'rx-rank-tier-awakened',
    wrappedClass: 'rx-rank-wrapped-awakened',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#0F2A4D] via-[#1E4E8C] to-[#7DD3FC]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  conqueror: {
    id: 'conqueror',
    label: 'Conqueror',
    sequenceNumber: 6,
    minLevel: 4,
    cardClass: 'rx-rank-tier-emperor',
    wrappedClass: 'rx-rank-wrapped-emperor',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#450A0A] via-[#991B1B] to-[#52525B]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  awakened: {
    id: 'awakened',
    label: 'Saint',
    sequenceNumber: 5,
    minLevel: 5,
    cardClass: 'rx-rank-tier-elite',
    wrappedClass: 'rx-rank-wrapped-elite',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#7C2D12] via-[#C2410C] to-[#D1D5DB]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  beyonder: {
    id: 'beyonder',
    label: 'Ascendant',
    sequenceNumber: 4,
    minLevel: 6,
    cardClass: 'rx-rank-tier-transcended',
    wrappedClass: 'rx-rank-wrapped-transcended',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#78350F] via-[#B45309] to-[#D9BA78]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  mythic: {
    id: 'mythic',
    label: 'Eternal',
    sequenceNumber: 3,
    minLevel: 7,
    cardClass: 'rx-rank-tier-emperor',
    wrappedClass: 'rx-rank-wrapped-emperor',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#064E3B] via-[#374151] to-[#10B981]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  ascendant: {
    id: 'ascendant',
    label: 'Beyonder',
    sequenceNumber: 2,
    minLevel: 8,
    cardClass: 'rx-rank-tier-transcended',
    wrappedClass: 'rx-rank-wrapped-transcended',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#A89566] via-[#E7D5A8] to-[#F1F5F9]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  primordial: {
    id: 'primordial',
    label: 'Primordial',
    sequenceNumber: 1,
    minLevel: 9,
    cardClass: 'rx-rank-tier-elite',
    wrappedClass: 'rx-rank-wrapped-elite',
    titleClass: 'bg-gradient-to-r from-[#D8B4FE] via-[#A855F7] to-[#7C3AED] bg-clip-text text-transparent',
    barClass: 'bg-gradient-to-r from-[#0F0C29] via-[#7C3AED] to-[#A855F7]',
    actionClass: 'text-[#A855F7] hover:text-white',
  },
  transcended: {
    id: 'transcended',
    label: 'Transcended',
    sequenceNumber: 0,
    minLevel: 10,
    cardClass: 'rx-rank-tier-transcended',
    wrappedClass: 'rx-rank-wrapped-transcended',
    titleClass: 'bg-gradient-to-r from-[#F5E6C4] via-[#D9BA78] to-[#9F1239] bg-clip-text text-transparent',
    barClass: 'bg-gradient-to-r from-[#4C0519] via-[#9F1239] to-[#D9BA78]',
    actionClass: 'text-[#D9BA78] hover:text-white',
  },
};

/**
 * Shared rank-tier palette helper aligned with the Pure 10-Sequence ladder (rankIndex 1..10).
 */
export function getRankTierPalette(rankIndex: number): RankTierPalette {
  const safe = Number.isFinite(rankIndex) ? Math.floor(rankIndex) : 1;
  if (safe >= 10) return RANK_TIER_PALETTES.transcended;
  if (safe >= 9) return RANK_TIER_PALETTES.primordial;
  if (safe >= 8) return RANK_TIER_PALETTES.ascendant;
  if (safe >= 7) return RANK_TIER_PALETTES.mythic;
  if (safe >= 6) return RANK_TIER_PALETTES.beyonder;
  if (safe >= 5) return RANK_TIER_PALETTES.awakened;
  if (safe >= 4) return RANK_TIER_PALETTES.conqueror;
  if (safe >= 3) return RANK_TIER_PALETTES.seeker;
  if (safe >= 2) return RANK_TIER_PALETTES.wanderer;
  return RANK_TIER_PALETTES.initiate;
}

export function getSequenceTierPalette(sequenceNumber: number): RankTierPalette {
  const safe = Number.isFinite(sequenceNumber) ? Math.max(0, Math.min(9, Math.floor(sequenceNumber))) : 9;
  return getRankTierPalette(10 - safe);
}
