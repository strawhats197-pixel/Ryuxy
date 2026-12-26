import {SEQUENCE_EMBLEM_ASSETS} from '../assets/sequenceEmblems';

export type CollectorEmblemKey =
  | 'newbie'           // Seq 9 · Initiate — Forged Titanium
  | 'wanderer'         // Seq 8 · Wanderer — Glacial Jade
  | 'otaku'            // Seq 7 · Awakened — Arctic Sapphire & Brushed Titanium
  | 'conqueror'        // Seq 6 · Conqueror — Midnight Cobalt
  | 'elite'            // Seq 5 · Saint — Royal Amethyst
  | 'transcended'      // Seq 4 · Ascendant — Imperial Forest Emerald & Obsidian
  | 'mythic'           // Seq 3 · Beyonder — Molten Solar-Amber
  | 'seeker'           // Seq 2 · Eternal — Opal Aurora
  | 'emperor'          // Seq 1 · Primordial — Obsidian & Molten Antique Gold
  | 'transcended_apex' // Seq 0 · Transcended — Rose-Gold & Blood Ruby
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
    insigniaLabel: 'Forged Titanium Star Dial',
    description: 'First step onto the celestial path — log anime, manga, and cinema to ascend.',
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
    insigniaLabel: 'Glacial Jade Star-Compass',
    description: 'Charting uncharted worlds beneath a glacial-jade compass and orbital arc.',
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
    insigniaLabel: 'Sculpted Aegis Shield & Sapphire Core',
    description: 'A layered brushed-titanium aegis guarding a razor-cut arctic sapphire star.',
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
    insigniaLabel: 'Sculpted War-Crown & Cobalt Core',
    description: 'A forged brushed-platinum war-crown enthroned around a blazing midnight-cobalt sapphire.',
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
    insigniaLabel: 'Octagonal Fluted Amethyst Crystal Crest',
    description: 'Sanctified in royal amethyst — a faceted chronometer seal of serene authority.',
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
    insigniaLabel: 'Imperial Emerald Filigree Compass',
    description: 'Ascending through uncharted tiers beneath a radiant imperial-emerald compass star.',
  },
  mythic: {
    key: 'mythic',
    kind: 'level',
    title: 'Beyonder',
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
    insigniaLabel: 'Imperial Solar-Phoenix Sun-Crest',
    description: 'Stepping beyond mortal limits on blazing solar-amber phoenix wings.',
  },
  seeker: {
    key: 'seeker',
    kind: 'level',
    title: 'Eternal',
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
    insigniaLabel: 'Opal Aurora Celestial Halo',
    description: 'Enduring beyond eras beneath iridescent opal-aurora rings and prismatic starlight.',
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
    insigniaLabel: 'Obsidian Astrolabe & Monarch Violet Prism',
    description: 'Forged in primordial shadow — pitch-black obsidian arcs cradling an abyssal monarch-violet prism.',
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
    insigniaLabel: 'Bladed Sovereign Wings & Ruby Star Core',
    description: 'Pinnacle achieved — crowned in rose-gold and blood ruby above every horizon.',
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
    insigniaLabel: 'Crossed Vanguard Blades & Cobalt Seal',
    description: 'Commanding conquered archives behind twin forged blades and a midnight-cobalt seal.',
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
