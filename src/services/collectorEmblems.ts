import {SEQUENCE_EMBLEM_ASSETS} from '../assets/sequenceEmblems';

export type CollectorEmblemKey =
  | 'newbie'           // Seq 9 · Initiate — Brushed Steel & Clear Quartz
  | 'wanderer'         // Seq 8 · Wanderer — Silver-Teal & Glacial Jade
  | 'otaku'            // Seq 7 · Awakened — Arctic Sapphire & Frost Cyan
  | 'conqueror'        // Seq 6 · Conqueror — Dark Gunmetal & Oxblood Wine Ruby
  | 'elite'            // Seq 5 · Saint — Brushed Platinum & Padparadscha Copper
  | 'transcended'      // Seq 4 · Ascendant — Champagne Gold & Burnt Honey Amber
  | 'mythic'           // Seq 3 · Eternal — Pure Emerald & Obsidian-Titanium
  | 'seeker'           // Seq 2 · Beyonder — Ivory-Gold & Opal White-Diamond
  | 'emperor'          // Seq 1 · Primordial — Obsidian-Titanium & Royal Violet
  | 'transcended_apex' // Seq 0 · Transcended — Champagne Gold & Deep Crimson Red
  | 'knight'           // Legacy alias mapped to Conqueror
  | 'sentinel'         // Staff role emblem
  | 'monarch';         // Staff role emblem

export type LevelEmblemKey =
  | 'newbie'
  | 'wanderer'
  | 'otaku'
  | 'conqueror'
  | 'elite'
  | 'transcended'
  | 'mythic'
  | 'seeker'
  | 'emperor'
  | 'transcended_apex'
  | 'knight';

export type RoleEmblemKey = 'sentinel' | 'monarch';

export interface CollectorEmblemMeta {
  key: CollectorEmblemKey;
  kind: 'level' | 'role';
  title: string;
  materialName: string;
  /** Path to crisp transparent sculpted crest PNG under public/crests/ */
  imageSrc: string;
  /** Internal sequence rankIndex (1..10) where 1 = Seq 9 and 10 = Seq 0. */
  minLevel?: number;
  sequenceNumber?: number;
  /** Luxury 3-stop jewel-metal palette: highlight -> mid -> deep */
  lightHex: string;
  midHex: string;
  deepHex: string;
  /** Subtle obsidian-tinted glow & border accents */
  glowRgba: string;
  rimRgba: string;
  surfaceTintRgba: string;
  /** Tailwind metallic gradient text class (used with bg-gradient-to-r bg-clip-text text-transparent) */
  titleGradientClass: string;
  /** Short evocative insignia description */
  insigniaLabel: string;
  description: string;
}

export const COLLECTOR_EMBLEMS: Record<CollectorEmblemKey, CollectorEmblemMeta> = {
  newbie: {
    key: 'newbie',
    kind: 'level',
    title: 'Initiate',
    materialName: SEQUENCE_EMBLEM_ASSETS.newbie.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.newbie.imageSrc,
    minLevel: 1,
    sequenceNumber: 9,
    lightHex: SEQUENCE_EMBLEM_ASSETS.newbie.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.newbie.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.newbie.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.newbie.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.newbie.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.newbie.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.newbie.titleGradientClass,
    insigniaLabel: 'Four-Point Clear Quartz Star',
    description: 'Enhanced minimalist 4-point faceted clear quartz star on a smooth steel-platinum dial.',
  },
  wanderer: {
    key: 'wanderer',
    kind: 'level',
    title: 'Wanderer',
    materialName: SEQUENCE_EMBLEM_ASSETS.wanderer.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.wanderer.imageSrc,
    minLevel: 2,
    sequenceNumber: 8,
    lightHex: SEQUENCE_EMBLEM_ASSETS.wanderer.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.wanderer.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.wanderer.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.wanderer.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.wanderer.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.wanderer.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.wanderer.titleGradientClass,
    insigniaLabel: 'Eight-Point Glacial Teal Star',
    description: 'Eight-point glacial teal star crest.',
  },
  otaku: {
    key: 'otaku',
    kind: 'level',
    title: 'Awakened',
    materialName: SEQUENCE_EMBLEM_ASSETS.otaku.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.otaku.imageSrc,
    minLevel: 3,
    sequenceNumber: 7,
    lightHex: SEQUENCE_EMBLEM_ASSETS.otaku.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.otaku.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.otaku.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.otaku.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.otaku.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.otaku.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.otaku.titleGradientClass,
    insigniaLabel: 'Sculpted Awakening Eye',
    description: 'Sculpted awakening eye with arctic sapphire brow inlays.',
  },
  conqueror: {
    key: 'conqueror',
    kind: 'level',
    title: 'Conqueror',
    materialName: SEQUENCE_EMBLEM_ASSETS.conqueror.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.conqueror.imageSrc,
    minLevel: 4,
    sequenceNumber: 6,
    lightHex: SEQUENCE_EMBLEM_ASSETS.conqueror.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.conqueror.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.conqueror.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.conqueror.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.conqueror.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.conqueror.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.conqueror.titleGradientClass,
    insigniaLabel: 'Three-Peak Crown & Ruby Core',
    description: 'Bold three-peak crown with crimson accents and a diamond-cut ruby core.',
  },
  elite: {
    key: 'elite',
    kind: 'level',
    title: 'Saint',
    materialName: SEQUENCE_EMBLEM_ASSETS.elite.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.elite.imageSrc,
    minLevel: 5,
    sequenceNumber: 5,
    lightHex: SEQUENCE_EMBLEM_ASSETS.elite.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.elite.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.elite.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.elite.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.elite.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.elite.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.elite.titleGradientClass,
    insigniaLabel: 'Hexagonal Sunrise-Copper Sapphire',
    description: 'Hexagonal step-cut sunrise coral-copper sapphire with a soft inner glow.',
  },
  transcended: {
    key: 'transcended',
    kind: 'level',
    title: 'Ascendant',
    materialName: SEQUENCE_EMBLEM_ASSETS.transcended.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.transcended.imageSrc,
    minLevel: 6,
    sequenceNumber: 4,
    lightHex: SEQUENCE_EMBLEM_ASSETS.transcended.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.transcended.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.transcended.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.transcended.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.transcended.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.transcended.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.transcended.titleGradientClass,
    insigniaLabel: 'Sovereign Golden Eagle',
    description: 'Sovereign golden eagle with a honey-amber core.',
  },
  mythic: {
    key: 'mythic',
    kind: 'level',
    title: 'Eternal',
    materialName: SEQUENCE_EMBLEM_ASSETS.mythic.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.mythic.imageSrc,
    minLevel: 7,
    sequenceNumber: 3,
    lightHex: SEQUENCE_EMBLEM_ASSETS.mythic.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.mythic.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.mythic.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.mythic.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.mythic.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.mythic.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.mythic.titleGradientClass,
    insigniaLabel: 'Emerald Infinity Ribbon',
    description: 'Flowing emerald crystal infinity ribbon.',
  },
  seeker: {
    key: 'seeker',
    kind: 'level',
    title: 'Beyonder',
    materialName: SEQUENCE_EMBLEM_ASSETS.seeker.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.seeker.imageSrc,
    minLevel: 8,
    sequenceNumber: 2,
    lightHex: SEQUENCE_EMBLEM_ASSETS.seeker.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.seeker.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.seeker.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.seeker.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.seeker.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.seeker.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.seeker.titleGradientClass,
    insigniaLabel: 'Moonstone Star & Orbital Ellipses',
    description: 'White moonstone-diamond eight-point star framed by golden orbital ellipses.',
  },
  emperor: {
    key: 'emperor',
    kind: 'level',
    title: 'Primordial',
    materialName: SEQUENCE_EMBLEM_ASSETS.emperor.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.emperor.imageSrc,
    minLevel: 9,
    sequenceNumber: 1,
    lightHex: SEQUENCE_EMBLEM_ASSETS.emperor.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.emperor.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.emperor.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.emperor.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.emperor.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.emperor.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.emperor.titleGradientClass,
    insigniaLabel: 'Five Obsidian Swords & Violet Core',
    description: 'Five fanning obsidian swords with an electric royal-violet crystal core.',
  },
  transcended_apex: {
    key: 'transcended_apex',
    kind: 'level',
    title: 'Transcended',
    materialName: SEQUENCE_EMBLEM_ASSETS.transcended_apex.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.transcended_apex.imageSrc,
    minLevel: 10,
    sequenceNumber: 0,
    lightHex: SEQUENCE_EMBLEM_ASSETS.transcended_apex.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.transcended_apex.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.transcended_apex.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.transcended_apex.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.transcended_apex.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.transcended_apex.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.transcended_apex.titleGradientClass,
    insigniaLabel: 'Sovereign Wings & Ruby Star Shield',
    description: 'Sovereign wings, floating crown, and ruby four-point star shield.',
  },
  knight: {
    key: 'knight',
    kind: 'level',
    title: 'Conqueror',
    materialName: SEQUENCE_EMBLEM_ASSETS.conqueror.materialName,
    imageSrc: SEQUENCE_EMBLEM_ASSETS.conqueror.imageSrc,
    minLevel: 4,
    sequenceNumber: 6,
    lightHex: SEQUENCE_EMBLEM_ASSETS.conqueror.highlightHex,
    midHex: SEQUENCE_EMBLEM_ASSETS.conqueror.midHex,
    deepHex: SEQUENCE_EMBLEM_ASSETS.conqueror.deepHex,
    glowRgba: SEQUENCE_EMBLEM_ASSETS.conqueror.glowRgba,
    rimRgba: SEQUENCE_EMBLEM_ASSETS.conqueror.rimRgba,
    surfaceTintRgba: SEQUENCE_EMBLEM_ASSETS.conqueror.surfaceTintRgba,
    titleGradientClass: SEQUENCE_EMBLEM_ASSETS.conqueror.titleGradientClass,
    insigniaLabel: 'Three-Peak Crown & Ruby Core',
    description: 'Bold three-peak crown with crimson accents and a diamond-cut ruby core.',
  },
  sentinel: {
    key: 'sentinel',
    kind: 'role',
    title: 'Sentinel',
    materialName: 'Electric Sapphire',
    imageSrc: '/crests/sentinel.png?v=2',
    lightHex: '#e0f2fe',
    midHex: '#38bdf8',
    deepHex: '#1e40af',
    glowRgba: 'rgba(56, 189, 248, 0.50)',
    rimRgba: 'rgba(56, 189, 248, 0.48)',
    surfaceTintRgba: 'rgba(56, 189, 248, 0.11)',
    titleGradientClass: 'from-[#e0f2fe] via-[#38bdf8] to-[#1e40af]',
    insigniaLabel: 'Sculpted Aegis Shield & Electric-Sapphire Core',
    description: 'Appointed by the Monarch to moderate feeds, curate drops, and safeguard community harmony.',
  },
  monarch: {
    key: 'monarch',
    kind: 'role',
    title: 'Monarch',
    materialName: 'Rose-Gold & Blood Ruby',
    imageSrc: '/crests/monarch.png?v=20',
    lightHex: '#f2c9bc',
    midHex: '#dda698',
    deepHex: '#be123c',
    glowRgba: 'rgba(225, 29, 72, 0.48)',
    rimRgba: 'rgba(242, 201, 188, 0.54)',
    surfaceTintRgba: 'rgba(225, 29, 72, 0.12)',
    titleGradientClass: 'from-[#fff7f5] via-[#f2c9bc] to-[#fb7185]',
    insigniaLabel: 'Bladed Sovereign Wings & Ruby Star Core',
    description: 'Founder & supreme steward of the Ryuxy sanctuary with exclusive sovereign authority.',
  },
};

export const LEVEL_EMBLEM_ORDER: readonly LevelEmblemKey[] = [
  'newbie',
  'wanderer',
  'otaku',
  'conqueror',
  'elite',
  'transcended',
  'mythic',
  'seeker',
  'emperor',
  'transcended_apex',
] as const;

export const ROLE_EMBLEM_ORDER: readonly RoleEmblemKey[] = ['monarch', 'sentinel'] as const;

export const ALL_COLLECTOR_EMBLEM_KEYS: readonly CollectorEmblemKey[] = [
  ...LEVEL_EMBLEM_ORDER,
  'sentinel',
  'monarch',
] as const;

export function getSequenceEmblemKey(sequenceNumber: number): LevelEmblemKey {
  switch (Math.max(0, Math.min(9, Math.floor(Number.isFinite(sequenceNumber) ? sequenceNumber : 9)))) {
    case 0: return 'transcended_apex';
    case 1: return 'emperor';
    case 2: return 'seeker';
    case 3: return 'mythic';
    case 4: return 'transcended';
    case 5: return 'elite';
    case 6: return 'conqueror';
    case 7: return 'otaku';
    case 8: return 'wanderer';
    default: return 'newbie';
  }
}

export function getLevelEmblemKeyForLevel(rankIndex: number): LevelEmblemKey {
  const safe = Number.isFinite(rankIndex) ? Math.max(1, Math.min(10, Math.floor(rankIndex))) : 1;
  return getSequenceEmblemKey(10 - safe);
}

export function getExactMilestoneEmblemKey(rankIndex: number): LevelEmblemKey | null {
  const safe = Math.floor(rankIndex);
  if (safe >= 1 && safe <= 10) return getLevelEmblemKeyForLevel(safe);
  return null;
}

export function getCollectorEmblemMeta(key: CollectorEmblemKey): CollectorEmblemMeta {
  return COLLECTOR_EMBLEMS[key] ?? COLLECTOR_EMBLEMS.newbie;
}

export function getCollectorEmblemForLevel(rankIndex: number): CollectorEmblemMeta {
  return COLLECTOR_EMBLEMS[getLevelEmblemKeyForLevel(rankIndex)];
}

export function isCollectorEmblemKey(raw?: string | null): raw is CollectorEmblemKey {
  if (!raw) return false;
  return raw in COLLECTOR_EMBLEMS;
}
