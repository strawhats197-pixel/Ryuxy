/**
 * ============================================================================
 * LOCKED SEQUENCE EMBLEM ASSET REGISTRY
 * ============================================================================
 * Single source of truth for the final 10 Pure Sequence emblem artwork paths
 * (Sequence 9 -> Sequence 0) wired directly to untouched 512x512 / 1024x1024 PNG
 * crests in /public/crests/ restored from GitHub (plus bespoke haute-horlogerie
 * luxury watch medallions for Sequences 7, 6, 4, and 1).
 *
 * UI components, ceremony animations, and layout refactors must ONLY import
 * and render these assets via CollectorEmblem (hideBezel={false}, overflow-visible).
 */

import type {SequenceNumber} from '../services/xpConstants';

export type SequenceEmblemAssetKey =
  | 'newbie'
  | 'wanderer'
  | 'otaku'
  | 'conqueror'
  | 'elite'
  | 'transcended'
  | 'mythic'
  | 'seeker'
  | 'emperor'
  | 'transcended_apex';

export interface SequenceEmblemAssetEntry {
  readonly sequenceNumber: SequenceNumber;
  readonly emblemKey: SequenceEmblemAssetKey;
  /** Original untouched medallion PNG asset path under /crests/ */
  readonly imageSrc: string;
  /** Palette material name displayed beneath/beside Sequence title */
  readonly materialName: string;
  /** 3-stop luxury metallic / jewel palette: highlight -> mid -> deep */
  readonly highlightHex: string;
  readonly midHex: string;
  readonly deepHex: string;
  readonly glowRgba: string;
  readonly rimRgba: string;
  readonly surfaceTintRgba: string;
  /** Title gradient used on Milestone cards, Header & Preview modal */
  readonly titleGradientClass: string;
  /**
   * Calibrated optical diameter multiplier so all 10 emblems read at balanced
   * 1:1 optical weight inside cards and the Preview stage without clipping.
   */
  readonly opticalScale: number;
  /** Optional refined CSS filter applied strictly to the medallion <img> */
  readonly imgFilter?: string;
}

export const SEQUENCE_EMBLEM_ASSETS: Readonly<
  Record<SequenceEmblemAssetKey, SequenceEmblemAssetEntry>
> = Object.freeze({
  newbie: Object.freeze({
    sequenceNumber: 9,
    emblemKey: 'newbie',
    imageSrc: '/crests/initiate.png?v=2',
    materialName: 'Brushed Steel & Clear Quartz',
    highlightHex: '#CBD5E1',
    midHex: '#94A3B8',
    deepHex: '#475569',
    glowRgba: 'rgba(148, 163, 184, 0.24)',
    rimRgba: 'rgba(203, 213, 225, 0.28)',
    surfaceTintRgba: 'rgba(203, 213, 225, 0.08)',
    titleGradientClass: 'from-[#F1F5F9] via-[#CBD5E1] to-[#94A3B8]',
    opticalScale: 1.0,
  }),
  wanderer: Object.freeze({
    sequenceNumber: 8,
    emblemKey: 'wanderer',
    imageSrc: '/crests/wanderer.png?v=2',
    materialName: 'Silver-Teal & Glacial Jade',
    highlightHex: '#7CC4B8',
    midHex: '#2DD4BF',
    deepHex: '#0F766E',
    glowRgba: 'rgba(45, 212, 191, 0.26)',
    rimRgba: 'rgba(124, 196, 184, 0.30)',
    surfaceTintRgba: 'rgba(124, 196, 184, 0.09)',
    titleGradientClass: 'from-[#CCFBF1] via-[#7CC4B8] to-[#2DD4BF]',
    opticalScale: 1.0,
  }),
  otaku: Object.freeze({
    sequenceNumber: 7,
    emblemKey: 'otaku',
    imageSrc: '/crests/awakened.png?v=2',
    materialName: 'Arctic Sapphire & Frost Cyan',
    highlightHex: '#7DD3FC',
    midHex: '#1E4E8C',
    deepHex: '#0F2A4D',
    glowRgba: 'rgba(125, 211, 252, 0.28)',
    rimRgba: 'rgba(125, 211, 252, 0.32)',
    surfaceTintRgba: 'rgba(30, 78, 140, 0.14)',
    titleGradientClass: 'from-[#E0F2FE] via-[#7DD3FC] to-[#1E4E8C]',
    opticalScale: 1.0,
  }),
  conqueror: Object.freeze({
    sequenceNumber: 6,
    emblemKey: 'conqueror',
    imageSrc: '/crests/conqueror.png?v=2',
    materialName: 'Dark Gunmetal & Oxblood Wine Ruby',
    highlightHex: '#52525B',
    midHex: '#991B1B',
    deepHex: '#450A0A',
    glowRgba: 'rgba(153, 27, 27, 0.30)',
    rimRgba: 'rgba(153, 27, 27, 0.34)',
    surfaceTintRgba: 'rgba(153, 27, 27, 0.13)',
    titleGradientClass: 'from-[#E4E4E7] via-[#B91C1C] to-[#991B1B]',
    opticalScale: 1.0,
  }),
  elite: Object.freeze({
    sequenceNumber: 5,
    emblemKey: 'elite',
    imageSrc: '/crests/saint.png?v=2',
    materialName: 'Brushed Platinum & Padparadscha Copper',
    highlightHex: '#D1D5DB',
    midHex: '#C2410C',
    deepHex: '#7C2D12',
    glowRgba: 'rgba(194, 65, 12, 0.28)',
    rimRgba: 'rgba(209, 213, 219, 0.32)',
    surfaceTintRgba: 'rgba(194, 65, 12, 0.11)',
    titleGradientClass: 'from-[#F3F4F6] via-[#D1D5DB] to-[#C2410C]',
    opticalScale: 1.0,
  }),
  transcended: Object.freeze({
    sequenceNumber: 4,
    emblemKey: 'transcended',
    imageSrc: '/crests/ascendant.png?v=2',
    materialName: 'Champagne Gold & Burnt Honey Amber',
    highlightHex: '#D9BA78',
    midHex: '#B45309',
    deepHex: '#78350F',
    glowRgba: 'rgba(217, 186, 120, 0.28)',
    rimRgba: 'rgba(217, 186, 120, 0.34)',
    surfaceTintRgba: 'rgba(180, 83, 9, 0.11)',
    titleGradientClass: 'from-[#F5E6C4] via-[#D9BA78] to-[#B45309]',
    opticalScale: 1.0,
  }),
  mythic: Object.freeze({
    sequenceNumber: 3,
    emblemKey: 'mythic',
    imageSrc: '/crests/eternal.png?v=2',
    materialName: 'Pure Emerald & Obsidian-Titanium',
    highlightHex: '#10B981',
    midHex: '#374151',
    deepHex: '#064E3B',
    glowRgba: 'rgba(16, 185, 129, 0.28)',
    rimRgba: 'rgba(16, 185, 129, 0.34)',
    surfaceTintRgba: 'rgba(16, 185, 129, 0.11)',
    titleGradientClass: 'from-[#6EE7B7] via-[#10B981] to-[#374151]',
    opticalScale: 1.0,
  }),
  seeker: Object.freeze({
    sequenceNumber: 2,
    emblemKey: 'seeker',
    imageSrc: '/crests/beyonder.png?v=2',
    materialName: 'Ivory-Gold & Opal White-Diamond',
    highlightHex: '#F1F5F9',
    midHex: '#E7D5A8',
    deepHex: '#A89566',
    glowRgba: 'rgba(231, 213, 168, 0.28)',
    rimRgba: 'rgba(241, 245, 249, 0.34)',
    surfaceTintRgba: 'rgba(231, 213, 168, 0.11)',
    titleGradientClass: 'from-[#FFFFFF] via-[#F1F5F9] to-[#E7D5A8]',
    opticalScale: 1.0,
  }),
  emperor: Object.freeze({
    sequenceNumber: 1,
    emblemKey: 'emperor',
    imageSrc: '/crests/primordial.png?v=2',
    materialName: 'Obsidian-Titanium & Royal Violet',
    highlightHex: '#A855F7',
    midHex: '#7C3AED',
    deepHex: '#0F0C29',
    glowRgba: 'rgba(124, 58, 237, 0.32)',
    rimRgba: 'rgba(168, 85, 247, 0.34)',
    surfaceTintRgba: 'rgba(124, 58, 237, 0.14)',
    titleGradientClass: 'from-[#D8B4FE] via-[#A855F7] to-[#7C3AED]',
    opticalScale: 1.0,
  }),
  transcended_apex: Object.freeze({
    sequenceNumber: 0,
    emblemKey: 'transcended_apex',
    imageSrc: '/crests/transcended.png?v=2',
    materialName: 'Champagne Gold & Deep Crimson Red',
    highlightHex: '#D9BA78',
    midHex: '#9F1239',
    deepHex: '#4C0519',
    glowRgba: 'rgba(159, 18, 57, 0.30)',
    rimRgba: 'rgba(217, 186, 120, 0.36)',
    surfaceTintRgba: 'rgba(159, 18, 57, 0.12)',
    titleGradientClass: 'from-[#F5E6C4] via-[#D9BA78] to-[#9F1239]',
    opticalScale: 1.0,
  }),
});

export function getSequenceEmblemAsset(
  key: SequenceEmblemAssetKey
): SequenceEmblemAssetEntry {
  return SEQUENCE_EMBLEM_ASSETS[key];
}
