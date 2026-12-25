/**
 * ============================================================================
 * LOCKED SEQUENCE EMBLEM ASSET REGISTRY
 * ============================================================================
 * Single source of truth for the final 10 Pure Sequence emblem artwork paths
 * (Sequence 9 -> Sequence 0) wired directly to untouched 512x512 / 1024x1024 PNG
 * crests in /public/crests/ restored from GitHub (plus regenerated
 * frosted-obsidian luxury chronometer-medallions for Sequence 6, 4, and 1).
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
    imageSrc: '/crests/newbie.png',
    materialName: 'Forged Titanium',
    highlightHex: '#E2E8F0',
    midHex: '#94A3B8',
    deepHex: '#475569',
    glowRgba: 'rgba(148, 163, 184, 0.34)',
    rimRgba: 'rgba(226, 232, 240, 0.28)',
    surfaceTintRgba: 'rgba(148, 163, 184, 0.08)',
    titleGradientClass: 'from-[#F1F5F9] via-[#CBD5E1] to-[#94A3B8]',
    opticalScale: 1.0,
  }),
  wanderer: Object.freeze({
    sequenceNumber: 8,
    emblemKey: 'wanderer',
    imageSrc: '/crests/wanderer.png',
    materialName: 'Glacial Jade',
    highlightHex: '#99F6E4',
    midHex: '#2DD4BF',
    deepHex: '#0F766E',
    glowRgba: 'rgba(45, 212, 191, 0.38)',
    rimRgba: 'rgba(153, 246, 228, 0.32)',
    surfaceTintRgba: 'rgba(45, 212, 191, 0.09)',
    titleGradientClass: 'from-[#CCFBF1] via-[#5EEAD4] to-[#2DD4BF]',
    opticalScale: 1.0,
  }),
  otaku: Object.freeze({
    sequenceNumber: 7,
    emblemKey: 'otaku',
    imageSrc: '/crests/sentinel.png',
    materialName: 'Radiant Citrine & Brushed Titanium',
    highlightHex: '#FDE047',
    midHex: '#EAB308',
    deepHex: '#CA8A04',
    glowRgba: 'rgba(234, 179, 8, 0.48)',
    rimRgba: 'rgba(253, 224, 71, 0.42)',
    surfaceTintRgba: 'rgba(234, 179, 8, 0.10)',
    titleGradientClass: 'from-[#FEF08A] via-[#EAB308] to-[#CA8A04]',
    opticalScale: 1.0,
    imgFilter: 'hue-rotate(-165deg) saturate(1.35) brightness(1.06)',
  }),
  conqueror: Object.freeze({
    sequenceNumber: 6,
    emblemKey: 'conqueror',
    imageSrc: '/crests/conqueror.png?v=6',
    materialName: 'Crimson Iron & Blood Garnet',
    highlightHex: '#EF4444',
    midHex: '#DC2626',
    deepHex: '#991B1B',
    glowRgba: 'rgba(220, 38, 38, 0.46)',
    rimRgba: 'rgba(239, 68, 68, 0.42)',
    surfaceTintRgba: 'rgba(220, 38, 38, 0.09)',
    titleGradientClass: 'from-[#FECACA] via-[#EF4444] to-[#991B1B]',
    opticalScale: 1.0,
  }),
  elite: Object.freeze({
    sequenceNumber: 5,
    emblemKey: 'elite',
    imageSrc: '/crests/elite.png',
    materialName: 'Royal Amethyst',
    highlightHex: '#D8B4FE',
    midHex: '#A855F7',
    deepHex: '#6B21A8',
    glowRgba: 'rgba(168, 85, 247, 0.48)',
    rimRgba: 'rgba(216, 180, 254, 0.42)',
    surfaceTintRgba: 'rgba(168, 85, 247, 0.10)',
    titleGradientClass: 'from-[#F3E8FF] via-[#D8B4FE] to-[#9333EA]',
    opticalScale: 1.0,
  }),
  transcended: Object.freeze({
    sequenceNumber: 4,
    emblemKey: 'transcended',
    imageSrc: '/crests/ascendant.png?v=6',
    materialName: 'Astral Cobalt & Smoked Platinum',
    highlightHex: '#60A5FA',
    midHex: '#2563EB',
    deepHex: '#1D4ED8',
    glowRgba: 'rgba(37, 99, 235, 0.46)',
    rimRgba: 'rgba(96, 165, 250, 0.42)',
    surfaceTintRgba: 'rgba(37, 99, 235, 0.10)',
    titleGradientClass: 'from-[#DBEAFE] via-[#60A5FA] to-[#1D4ED8]',
    opticalScale: 1.0,
  }),
  mythic: Object.freeze({
    sequenceNumber: 3,
    emblemKey: 'mythic',
    imageSrc: '/crests/emperor.png',
    materialName: 'Molten Solar-Amber',
    highlightHex: '#FEF08A',
    midHex: '#FB923C',
    deepHex: '#C2410C',
    glowRgba: 'rgba(251, 146, 60, 0.48)',
    rimRgba: 'rgba(254, 240, 138, 0.42)',
    surfaceTintRgba: 'rgba(251, 146, 60, 0.10)',
    titleGradientClass: 'from-[#FEF08A] via-[#FDBA74] to-[#EA580C]',
    opticalScale: 0.99,
  }),
  seeker: Object.freeze({
    sequenceNumber: 2,
    emblemKey: 'seeker',
    imageSrc: '/crests/transcended.png',
    materialName: 'Opal Aurora',
    highlightHex: '#FEF3C7',
    midHex: '#E2E8F0',
    deepHex: '#C4B5FD',
    glowRgba: 'rgba(226, 232, 240, 0.44)',
    rimRgba: 'rgba(245, 208, 254, 0.42)',
    surfaceTintRgba: 'rgba(226, 232, 240, 0.10)',
    titleGradientClass: 'from-[#E0F2FE] via-[#F5D0FE] to-[#FEF3C7]',
    opticalScale: 0.98,
  }),
  emperor: Object.freeze({
    sequenceNumber: 1,
    emblemKey: 'emperor',
    imageSrc: '/crests/primordial.png?v=6',
    materialName: 'Sovereign Gold & Imperial Ruby',
    highlightHex: '#F5D061',
    midHex: '#D4AF37',
    deepHex: '#78350F',
    glowRgba: 'rgba(212, 175, 55, 0.48)',
    rimRgba: 'rgba(245, 208, 97, 0.46)',
    surfaceTintRgba: 'rgba(212, 175, 55, 0.10)',
    titleGradientClass: 'from-[#F5D061] via-[#D4AF37] to-[#BE123C]',
    opticalScale: 1.0,
  }),
  transcended_apex: Object.freeze({
    sequenceNumber: 0,
    emblemKey: 'transcended_apex',
    imageSrc: '/crests/monarch.png',
    materialName: 'Rose-Gold & Blood Ruby',
    highlightHex: '#F2C9BC',
    midHex: '#DDA698',
    deepHex: '#BE123C',
    glowRgba: 'rgba(225, 29, 72, 0.50)',
    rimRgba: 'rgba(242, 201, 188, 0.50)',
    surfaceTintRgba: 'rgba(225, 29, 72, 0.12)',
    titleGradientClass: 'from-[#FFF7F5] via-[#F2C9BC] to-[#BE123C]',
    opticalScale: 0.98,
  }),
});

export function getSequenceEmblemAsset(
  key: SequenceEmblemAssetKey
): SequenceEmblemAssetEntry {
  return SEQUENCE_EMBLEM_ASSETS[key];
}
