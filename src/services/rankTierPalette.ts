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
    barClass: 'bg-gradient-to-r from-[#475569] via-[#94A3B8] to-[#E2E8F0]',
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
    barClass: 'bg-gradient-to-r from-[#0F766E] via-[#2DD4BF] to-[#99F6E4]',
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
    barClass: 'bg-gradient-to-r from-[#1E40AF] via-[#38BDF8] to-[#E0F2FE]',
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
    barClass: 'bg-gradient-to-r from-[#312E81] via-[#6366F1] to-[#C7D2FE]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  awakened: {
    id: 'awakened',
    label: 'Beyonder',
    sequenceNumber: 5,
    minLevel: 5,
    cardClass: 'rx-rank-tier-elite',
    wrappedClass: 'rx-rank-wrapped-elite',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#6B21A8] via-[#A855F7] to-[#D8B4FE]',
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
    barClass: 'bg-gradient-to-r from-[#9F1239] via-[#F43F5E] to-[#FDA4AF]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  mythic: {
    id: 'mythic',
    label: 'Supreme',
    sequenceNumber: 3,
    minLevel: 7,
    cardClass: 'rx-rank-tier-emperor',
    wrappedClass: 'rx-rank-wrapped-emperor',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#C2410C] via-[#FB923C] to-[#FEF08A]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  ascendant: {
    id: 'ascendant',
    label: 'Eternal',
    sequenceNumber: 2,
    minLevel: 8,
    cardClass: 'rx-rank-tier-transcended',
    wrappedClass: 'rx-rank-wrapped-transcended',
    titleClass: 'text-[#F1F5F9]',
    barClass: 'bg-gradient-to-r from-[#E0F2FE] via-[#F5D0FE] to-[#FEF3C7]',
    actionClass: 'text-slate-300 hover:text-white',
  },
  primordial: {
    id: 'primordial',
    label: 'Primordial',
    sequenceNumber: 1,
    minLevel: 9,
    cardClass: 'rx-rank-tier-emperor',
    wrappedClass: 'rx-rank-wrapped-emperor',
    titleClass: 'bg-gradient-to-r from-[#F8FAFC] via-[#C4B5FD] to-[#818CF8] bg-clip-text text-transparent',
    barClass: 'bg-gradient-to-r from-[#4C1D95] via-[#C4B5FD] to-[#F1F5F9]',
    actionClass: 'text-[#C4B5FD] hover:text-white',
  },
  transcended: {
    id: 'transcended',
    label: 'Transcended',
    sequenceNumber: 0,
    minLevel: 10,
    cardClass: 'rx-rank-tier-transcended',
    wrappedClass: 'rx-rank-wrapped-transcended',
    titleClass: 'bg-gradient-to-r from-[#FFF7F5] via-[#F2C9BC] to-[#BE123C] bg-clip-text text-transparent',
    barClass: 'bg-gradient-to-r from-[#6E0C24] via-[#BE123C] to-[#F2C9BC]',
    actionClass: 'text-[#E4B8A4] hover:text-white',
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
