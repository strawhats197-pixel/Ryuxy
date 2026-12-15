export type CollectorEmblemKey =
  | 'newbie'
  | 'wanderer'
  | 'otaku'
  | 'knight'
  | 'elite'
  | 'emperor'
  | 'transcended'
  | 'sentinel'
  | 'monarch';

export type LevelEmblemKey = Exclude<CollectorEmblemKey, 'sentinel' | 'monarch'>;
export type RoleEmblemKey = 'sentinel' | 'monarch';

export interface CollectorEmblemMeta {
  key: CollectorEmblemKey;
  kind: 'level' | 'role';
  title: string;
  materialName: string;
  /** Path to crisp 512x512 circular frosted-obsidian medallion PNG in public/crests/ */
  imageSrc: string;
  minLevel?: number;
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
    title: 'Newbie',
    materialName: 'Forged Titanium',
    imageSrc: '/crests/newbie.png',
    minLevel: 1,
    lightHex: '#f1f5f9',
    midHex: '#94a3b8',
    deepHex: '#64748b',
    glowRgba: 'rgba(148, 163, 184, 0.34)',
    rimRgba: 'rgba(203, 213, 225, 0.34)',
    surfaceTintRgba: 'rgba(148, 163, 184, 0.08)',
    titleGradientClass: 'from-[#f1f5f9] via-[#94a3b8] to-[#64748b]',
    insigniaLabel: 'Awakening Diamond-Spark Core',
    description: 'Your vault journey begins — track anime, manga & cinema to forge your legend.',
  },
  wanderer: {
    key: 'wanderer',
    kind: 'level',
    title: 'Wanderer',
    materialName: 'Glacial Jade',
    imageSrc: '/crests/wanderer.png',
    minLevel: 25,
    lightHex: '#ccfbf1',
    midHex: '#2dd4bf',
    deepHex: '#0f766e',
    glowRgba: 'rgba(45, 212, 191, 0.38)',
    rimRgba: 'rgba(45, 212, 191, 0.38)',
    surfaceTintRgba: 'rgba(45, 212, 191, 0.09)',
    titleGradientClass: 'from-[#ccfbf1] via-[#2dd4bf] to-[#0f766e]',
    insigniaLabel: 'Star-Compass & Orbital Arc',
    description: 'Explorer of seasons, arcs, and hidden worlds across your growing collection.',
  },
  otaku: {
    key: 'otaku',
    kind: 'level',
    title: 'Awakened',
    materialName: 'Velvet Ruby',
    imageSrc: '/crests/otaku.png?v=3',
    minLevel: 50,
    lightHex: '#ffe4e6',
    midHex: '#f43f5e',
    deepHex: '#9f1239',
    glowRgba: 'rgba(244, 63, 94, 0.42)',
    rimRgba: 'rgba(244, 63, 94, 0.40)',
    surfaceTintRgba: 'rgba(244, 63, 94, 0.09)',
    titleGradientClass: 'from-[#ffe4e6] via-[#f43f5e] to-[#9f1239]',
    insigniaLabel: 'Crimson Eclipse Awakening Crest',
    description: 'Eyes open to the full archive — sharp seasonal instinct and devoted mastery.',
  },
  knight: {
    key: 'knight',
    kind: 'level',
    title: 'Knight',
    materialName: 'Moonlit Cobalt',
    imageSrc: '/crests/knight.png?v=3',
    minLevel: 75,
    lightHex: '#e2e8f0',
    midHex: '#60a5fa',
    deepHex: '#1d4ed8',
    glowRgba: 'rgba(96, 165, 250, 0.44)',
    rimRgba: 'rgba(96, 165, 250, 0.42)',
    surfaceTintRgba: 'rgba(96, 165, 250, 0.09)',
    titleGradientClass: 'from-[#e2e8f0] via-[#60a5fa] to-[#1d4ed8]',
    insigniaLabel: 'Moonlit Cobalt Winged Blade',
    description: 'Battle-tested veteran standing guard over hundreds of completed stories.',
  },
  elite: {
    key: 'elite',
    kind: 'level',
    title: 'Elite',
    materialName: 'Royal Amethyst',
    imageSrc: '/crests/elite.png?v=2',
    minLevel: 100,
    lightHex: '#f3e8ff',
    midHex: '#a855f7',
    deepHex: '#6b21a8',
    glowRgba: 'rgba(168, 85, 247, 0.48)',
    rimRgba: 'rgba(168, 85, 247, 0.46)',
    surfaceTintRgba: 'rgba(168, 85, 247, 0.10)',
    titleGradientClass: 'from-[#f3e8ff] via-[#a855f7] to-[#6b21a8]',
    insigniaLabel: 'Octagonal Fluted Amethyst Crystal Crest',
    description: 'Centurion collector commanding an enviable library of masterpieces.',
  },
  emperor: {
    key: 'emperor',
    kind: 'level',
    title: 'Emperor',
    materialName: 'Molten Solar-Amber',
    imageSrc: '/crests/emperor.png?v=2',
    minLevel: 150,
    lightHex: '#fef08a',
    midHex: '#fb923c',
    deepHex: '#ea580c',
    glowRgba: 'rgba(251, 146, 60, 0.52)',
    rimRgba: 'rgba(251, 146, 60, 0.50)',
    surfaceTintRgba: 'rgba(234, 88, 12, 0.12)',
    titleGradientClass: 'from-[#fef08a] via-[#fb923c] to-[#ea580c]',
    insigniaLabel: 'Imperial Solar-Phoenix Sun-Crest',
    description: 'Sovereign of archives whose radiant completion ledger blazes across the vault.',
  },
  transcended: {
    key: 'transcended',
    kind: 'level',
    title: 'Transcended',
    materialName: 'Opal Aurora',
    imageSrc: '/crests/transcended.png',
    minLevel: 199,
    lightHex: '#fef3c7',
    midHex: '#a5f3fc',
    deepHex: '#f5d0fe',
    glowRgba: 'rgba(165, 243, 252, 0.54)',
    rimRgba: 'rgba(245, 208, 254, 0.50)',
    surfaceTintRgba: 'rgba(165, 243, 252, 0.11)',
    titleGradientClass: 'from-[#fef3c7] via-[#a5f3fc] to-[#f5d0fe]',
    insigniaLabel: 'Celestial Breakout Opal-Diamond Halo',
    description: 'Ascended beyond every milestone — eternal luminance with uncapped progression.',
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
    materialName: 'Rose-Gold & Teal Sapphire',
    imageSrc: '/crests/monarch.png?v=19',
    lightHex: '#f2c9bc',
    midHex: '#dda698',
    deepHex: '#0f766e',
    glowRgba: 'rgba(221, 166, 152, 0.44)',
    rimRgba: 'rgba(242, 201, 188, 0.54)',
    surfaceTintRgba: 'rgba(45, 212, 191, 0.11)',
    titleGradientClass: 'from-[#fff7f5] via-[#f2c9bc] to-[#2dd4bf]',
    insigniaLabel: 'Bladed Sovereign Wings & Teal Star Core',
    description: 'Founder & supreme steward of the Ryuxy sanctuary with exclusive sovereign authority.',
  },
};

export const LEVEL_EMBLEM_ORDER: readonly LevelEmblemKey[] = [
  'newbie',
  'wanderer',
  'otaku',
  'knight',
  'elite',
  'emperor',
  'transcended',
] as const;

export const ROLE_EMBLEM_ORDER: readonly RoleEmblemKey[] = ['monarch', 'sentinel'] as const;

export const ALL_COLLECTOR_EMBLEM_KEYS: readonly CollectorEmblemKey[] = [
  ...LEVEL_EMBLEM_ORDER,
  'sentinel',
  'monarch',
] as const;

export function getLevelEmblemKeyForLevel(level: number): LevelEmblemKey {
  const safe = Number.isFinite(level) ? Math.max(1, Math.floor(level)) : 1;
  if (safe >= 199) return 'transcended';
  if (safe >= 150) return 'emperor';
  if (safe >= 100) return 'elite';
  if (safe >= 75) return 'knight';
  if (safe >= 50) return 'otaku';
  if (safe >= 25) return 'wanderer';
  return 'newbie';
}

export function getExactMilestoneEmblemKey(level: number): LevelEmblemKey | null {
  const safe = Math.floor(level);
  if (safe === 1) return 'newbie';
  if (safe === 25) return 'wanderer';
  if (safe === 50) return 'otaku';
  if (safe === 75) return 'knight';
  if (safe === 100) return 'elite';
  if (safe === 150) return 'emperor';
  if (safe === 199) return 'transcended';
  return null;
}

export function getCollectorEmblemMeta(key: CollectorEmblemKey): CollectorEmblemMeta {
  return COLLECTOR_EMBLEMS[key] ?? COLLECTOR_EMBLEMS.newbie;
}

export function getCollectorEmblemForLevel(level: number): CollectorEmblemMeta {
  return COLLECTOR_EMBLEMS[getLevelEmblemKeyForLevel(level)];
}

export function isCollectorEmblemKey(raw?: string | null): raw is CollectorEmblemKey {
  if (!raw) return false;
  return raw in COLLECTOR_EMBLEMS;
}
