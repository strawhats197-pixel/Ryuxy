export type ProfileBannerCategory = 'level' | 'role' | 'gradient' | 'anime';

export interface ProfileBannerPreset {
  id: string;
  key: `preset:${string}`;
  name: string;
  subtitle: string;
  category: ProfileBannerCategory;
  minLevel?: number;
  roleRequirement?: 'monarch' | 'sentinel';
  accentHex: string;
  backgroundCss: string;
  overlayCss?: string;
}

export const PROFILE_BANNER_PRESET_REGEX = /^preset:[a-z0-9_-]{1,64}$/i;

export const PROFILE_BANNER_PRESETS: ProfileBannerPreset[] = [
  // ── Luxury Color Gradients (including default) ─────────────────────────────
  {
    id: 'crimson-gold-aurora',
    key: 'preset:crimson-gold-aurora',
    name: 'Crimson-Gold Obsidian Aurora',
    subtitle: 'Signature obsidian velvet with crimson & brushed gold sweeps',
    category: 'gradient',
    accentHex: '#F59E0B',
    backgroundCss:
      'radial-gradient(ellipse 92% 108% at 80% 14%, rgba(251,191,36,0.38) 0%, rgba(245,158,11,0.12) 40%, transparent 66%), radial-gradient(ellipse 78% 98% at 16% 26%, rgba(225,29,72,0.36) 0%, rgba(159,18,57,0.12) 42%, transparent 64%), linear-gradient(135deg, #09060d 0%, #0b0d17 52%, #120912 100%)',
    overlayCss:
      'linear-gradient(118deg, transparent 22%, rgba(254,243,199,0.08) 38%, transparent 52%, rgba(251,113,133,0.07) 70%, transparent 86%)',
  },
  {
    id: 'midnight-nebula',
    key: 'preset:midnight-nebula',
    name: 'Midnight Nebula',
    subtitle: 'Deep indigo stardust with celestial azure drift',
    category: 'gradient',
    accentHex: '#6366F1',
    backgroundCss:
      'radial-gradient(ellipse 90% 110% at 76% 16%, rgba(99,102,241,0.42) 0%, rgba(79,70,229,0.14) 44%, transparent 68%), radial-gradient(ellipse 74% 94% at 18% 34%, rgba(56,189,248,0.28) 0%, transparent 62%), linear-gradient(135deg, #050712 0%, #0a1026 55%, #0d0a1f 100%)',
    overlayCss:
      'linear-gradient(124deg, transparent 25%, rgba(165,180,252,0.09) 42%, transparent 58%, rgba(125,211,252,0.06) 74%, transparent 88%)',
  },
  {
    id: 'abyssal-eclipse',
    key: 'preset:abyssal-eclipse',
    name: 'Abyssal Eclipse',
    subtitle: 'Dark volcanic slate lit by a cold lunar corona',
    category: 'gradient',
    accentHex: '#94A3B8',
    backgroundCss:
      'radial-gradient(ellipse 84% 115% at 72% 18%, rgba(226,232,240,0.24) 0%, rgba(148,163,184,0.1) 38%, transparent 64%), radial-gradient(ellipse 82% 96% at 22% 72%, rgba(30,41,59,0.52) 0%, transparent 66%), linear-gradient(140deg, #05070c 0%, #0b101b 50%, #07090f 100%)',
    overlayCss:
      'linear-gradient(115deg, transparent 30%, rgba(248,250,252,0.07) 46%, transparent 60%)',
  },
  {
    id: 'rose-quartz-dusk',
    key: 'preset:rose-quartz-dusk',
    name: 'Rose-Quartz Dusk',
    subtitle: 'Smoky twilight mauve with warm champagne-rose mist',
    category: 'gradient',
    accentHex: '#F472B6',
    backgroundCss:
      'radial-gradient(ellipse 88% 108% at 78% 18%, rgba(244,114,182,0.34) 0%, rgba(219,39,119,0.11) 42%, transparent 66%), radial-gradient(ellipse 76% 96% at 18% 28%, rgba(251,191,36,0.22) 0%, transparent 60%), linear-gradient(135deg, #0e0711 0%, #140c1a 52%, #0a0912 100%)',
    overlayCss:
      'linear-gradient(120deg, transparent 20%, rgba(251,207,232,0.09) 38%, transparent 56%)',
  },

  // ── Named Level Banners (Lv. 1 -> Lv. 199) ─────────────────────────────────
  {
    id: 'forged-titanium',
    key: 'preset:forged-titanium',
    name: 'Forged Titanium',
    subtitle: 'Lv. 1 · Brushed obsidian alloy & cool steel rim light',
    category: 'level',
    minLevel: 1,
    accentHex: '#CBD5E1',
    backgroundCss:
      'radial-gradient(ellipse 86% 105% at 76% 18%, rgba(203,213,225,0.28) 0%, rgba(100,116,139,0.12) 42%, transparent 66%), radial-gradient(ellipse 72% 92% at 18% 30%, rgba(148,163,184,0.22) 0%, transparent 60%), linear-gradient(135deg, #070a10 0%, #111827 52%, #090d16 100%)',
    overlayCss:
      'linear-gradient(116deg, transparent 24%, rgba(241,245,249,0.09) 40%, transparent 54%)',
  },
  {
    id: 'glacial-jade',
    key: 'preset:glacial-jade',
    name: 'Glacial Jade',
    subtitle: 'Lv. 25 · Frost-cut emerald aurora over abyssal obsidian',
    category: 'level',
    minLevel: 25,
    accentHex: '#34D399',
    backgroundCss:
      'radial-gradient(ellipse 88% 108% at 78% 16%, rgba(52,211,153,0.36) 0%, rgba(16,185,129,0.13) 42%, transparent 66%), radial-gradient(ellipse 74% 96% at 18% 32%, rgba(45,212,191,0.26) 0%, transparent 62%), linear-gradient(135deg, #040d0c 0%, #071718 52%, #060b12 100%)',
    overlayCss:
      'linear-gradient(122deg, transparent 22%, rgba(167,243,208,0.09) 40%, transparent 56%)',
  },
  {
    id: 'velvet-ruby',
    key: 'preset:velvet-ruby',
    name: 'Velvet Ruby',
    subtitle: 'Lv. 50 · Awakened blood-ruby radiance & plum shadows',
    category: 'level',
    minLevel: 50,
    accentHex: '#FB7185',
    backgroundCss:
      'radial-gradient(ellipse 88% 108% at 78% 16%, rgba(244,63,94,0.42) 0%, rgba(190,18,60,0.15) 42%, transparent 66%), radial-gradient(ellipse 74% 94% at 18% 28%, rgba(251,113,133,0.26) 0%, transparent 60%), linear-gradient(135deg, #12050b 0%, #190813 52%, #0b0811 100%)',
    overlayCss:
      'linear-gradient(120deg, transparent 22%, rgba(254,205,211,0.09) 39%, transparent 55%)',
  },
  {
    id: 'moonlit-cobalt',
    key: 'preset:moonlit-cobalt',
    name: 'Moonlit Cobalt',
    subtitle: 'Lv. 75 · Sapphire moonbeam across deep midnight silk',
    category: 'level',
    minLevel: 75,
    accentHex: '#38BDF8',
    backgroundCss:
      'radial-gradient(ellipse 88% 110% at 78% 16%, rgba(56,189,248,0.4) 0%, rgba(37,99,235,0.15) 44%, transparent 68%), radial-gradient(ellipse 74% 96% at 18% 30%, rgba(59,130,246,0.3) 0%, transparent 62%), linear-gradient(135deg, #050a16 0%, #09162e 52%, #070b15 100%)',
    overlayCss:
      'linear-gradient(124deg, transparent 24%, rgba(186,230,253,0.1) 42%, transparent 56%)',
  },
  {
    id: 'royal-amethyst',
    key: 'preset:royal-amethyst',
    name: 'Royal Amethyst',
    subtitle: 'Lv. 100 · Imperial violet prism & obsidian velvet dusk',
    category: 'level',
    minLevel: 100,
    accentHex: '#A855F7',
    backgroundCss:
      'radial-gradient(ellipse 90% 110% at 78% 16%, rgba(168,85,247,0.42) 0%, rgba(126,34,206,0.16) 44%, transparent 68%), radial-gradient(ellipse 74% 94% at 18% 28%, rgba(217,70,239,0.26) 0%, transparent 60%), linear-gradient(135deg, #0d0618 0%, #170a2b 52%, #090814 100%)',
    overlayCss:
      'linear-gradient(118deg, transparent 22%, rgba(233,213,255,0.1) 40%, transparent 56%)',
  },
  {
    id: 'molten-solar-amber',
    key: 'preset:molten-solar-amber',
    name: 'Molten Solar-Amber',
    subtitle: 'Lv. 150 · Liquid solar gold & ember flare over charcoal',
    category: 'level',
    minLevel: 150,
    accentHex: '#FBBF24',
    backgroundCss:
      'radial-gradient(ellipse 90% 110% at 78% 16%, rgba(251,191,36,0.44) 0%, rgba(234,88,12,0.16) 44%, transparent 68%), radial-gradient(ellipse 74% 96% at 18% 30%, rgba(249,115,22,0.3) 0%, transparent 60%), linear-gradient(135deg, #130904 0%, #1c1007 52%, #0b090e 100%)',
    overlayCss:
      'linear-gradient(120deg, transparent 20%, rgba(254,243,199,0.11) 38%, transparent 55%)',
  },
  {
    id: 'opal-aurora',
    key: 'preset:opal-aurora',
    name: 'Opal Aurora',
    subtitle: 'Lv. 199 · Transcended prismatic cyan, rose & gold aurora',
    category: 'level',
    minLevel: 199,
    accentHex: '#67E8F9',
    backgroundCss:
      'radial-gradient(ellipse 84% 106% at 82% 16%, rgba(103,232,249,0.38) 0%, transparent 62%), radial-gradient(ellipse 76% 96% at 48% 22%, rgba(232,121,249,0.28) 0%, transparent 58%), radial-gradient(ellipse 72% 94% at 16% 32%, rgba(251,191,36,0.3) 0%, transparent 60%), linear-gradient(135deg, #070b14 0%, #101024 52%, #0a0c16 100%)',
    overlayCss:
      'linear-gradient(116deg, transparent 18%, rgba(255,255,255,0.11) 36%, transparent 52%, rgba(165,243,252,0.08) 70%, transparent 86%)',
  },

  // ── Sovereign Role Banners (Monarch & Sentinel) ────────────────────────────
  {
    id: 'monarch-sovereign',
    key: 'preset:monarch-sovereign',
    name: 'Monarch Sovereign',
    subtitle: 'Monarch · 24k imperial gold & blood-ruby sovereign aurora',
    category: 'role',
    roleRequirement: 'monarch',
    accentHex: '#F59E0B',
    backgroundCss:
      'radial-gradient(ellipse 92% 112% at 80% 14%, rgba(251,191,36,0.46) 0%, rgba(217,119,6,0.18) 42%, transparent 68%), radial-gradient(ellipse 78% 100% at 16% 24%, rgba(225,29,72,0.42) 0%, rgba(136,19,55,0.16) 44%, transparent 66%), radial-gradient(ellipse 52% 70% at 50% 0%, rgba(254,240,138,0.16) 0%, transparent 60%), linear-gradient(135deg, #12060a 0%, #160c10 50%, #0a080f 100%)',
    overlayCss:
      'linear-gradient(118deg, transparent 18%, rgba(254,240,138,0.13) 36%, transparent 50%, rgba(251,113,133,0.09) 68%, transparent 84%)',
  },
  {
    id: 'sentinel-horizon',
    key: 'preset:sentinel-horizon',
    name: 'Sentinel Horizon',
    subtitle: 'Sentinel · Obsidian sapphire & forged silver horizon sweep',
    category: 'role',
    roleRequirement: 'sentinel',
    accentHex: '#38BDF8',
    backgroundCss:
      'radial-gradient(ellipse 92% 112% at 80% 14%, rgba(56,189,248,0.44) 0%, rgba(2,132,199,0.16) 42%, transparent 68%), radial-gradient(ellipse 78% 98% at 16% 26%, rgba(226,232,240,0.26) 0%, rgba(99,102,241,0.15) 44%, transparent 64%), linear-gradient(135deg, #050a14 0%, #091729 52%, #080c17 100%)',
    overlayCss:
      'linear-gradient(122deg, transparent 20%, rgba(224,242,254,0.12) 38%, transparent 52%, rgba(148,163,184,0.08) 70%, transparent 86%)',
  },

  // ── Anime-Inspired Atmospheric Palettes (Abstract Luxury Light Fields) ─────
  {
    id: 'shadow-arise',
    key: 'preset:shadow-arise',
    name: 'Shadow Arise',
    subtitle: 'Abyssal indigo void & electric shadow-cyan surge',
    category: 'anime',
    accentHex: '#3B82F6',
    backgroundCss:
      'radial-gradient(ellipse 88% 110% at 78% 16%, rgba(59,130,246,0.44) 0%, rgba(37,99,235,0.16) 42%, transparent 66%), radial-gradient(ellipse 74% 96% at 18% 30%, rgba(34,211,238,0.34) 0%, transparent 60%), linear-gradient(135deg, #030714 0%, #07122a 52%, #050712 100%)',
    overlayCss:
      'linear-gradient(124deg, transparent 24%, rgba(147,197,253,0.1) 40%, transparent 56%)',
  },
  {
    id: 'limitless-void',
    key: 'preset:limitless-void',
    name: 'Limitless Void',
    subtitle: 'Infinite violet-magenta domain & hollow cyan spark',
    category: 'anime',
    accentHex: '#C084FC',
    backgroundCss:
      'radial-gradient(ellipse 88% 108% at 76% 18%, rgba(192,132,252,0.42) 0%, rgba(147,51,234,0.16) 42%, transparent 66%), radial-gradient(ellipse 76% 96% at 20% 26%, rgba(236,72,153,0.34) 0%, transparent 60%), linear-gradient(135deg, #0b0517 0%, #150826 52%, #080712 100%)',
    overlayCss:
      'linear-gradient(118deg, transparent 22%, rgba(245,208,254,0.1) 39%, transparent 55%)',
  },
  {
    id: 'sun-breathing',
    key: 'preset:sun-breathing',
    name: 'Sun Breathing',
    subtitle: 'Midnight charcoal split by blazing ember-gold arc',
    category: 'anime',
    accentHex: '#F59E0B',
    backgroundCss:
      'radial-gradient(ellipse 90% 110% at 78% 16%, rgba(245,158,11,0.45) 0%, rgba(220,38,38,0.18) 44%, transparent 68%), radial-gradient(ellipse 76% 96% at 18% 28%, rgba(239,68,68,0.34) 0%, transparent 60%), linear-gradient(135deg, #120605 0%, #1b0b07 52%, #0a070b 100%)',
    overlayCss:
      'linear-gradient(116deg, transparent 20%, rgba(253,230,138,0.12) 38%, transparent 54%)',
  },
  {
    id: 'gear-5-dawn',
    key: 'preset:gear-5-dawn',
    name: 'Gear 5 Dawn',
    subtitle: 'Storm-midnight horizon breaking into pearlescent ivory',
    category: 'anime',
    accentHex: '#E2E8F0',
    backgroundCss:
      'radial-gradient(ellipse 90% 112% at 78% 14%, rgba(248,250,252,0.32) 0%, rgba(147,197,253,0.18) 40%, transparent 68%), radial-gradient(ellipse 74% 96% at 18% 30%, rgba(165,180,252,0.28) 0%, transparent 62%), linear-gradient(135deg, #090c18 0%, #131a30 52%, #0b0e1a 100%)',
    overlayCss:
      'linear-gradient(122deg, transparent 22%, rgba(255,255,255,0.12) 40%, transparent 56%)',
  },
  {
    id: 'malevolent-shrine',
    key: 'preset:malevolent-shrine',
    name: 'Malevolent Shrine',
    subtitle: 'Charred obsidian smoke & deep blood-scarlet mist',
    category: 'anime',
    accentHex: '#DC2626',
    backgroundCss:
      'radial-gradient(ellipse 90% 110% at 78% 18%, rgba(220,38,38,0.44) 0%, rgba(127,29,29,0.18) 44%, transparent 68%), radial-gradient(ellipse 74% 94% at 18% 30%, rgba(168,162,158,0.2) 0%, transparent 60%), linear-gradient(135deg, #100405 0%, #180709 52%, #090608 100%)',
    overlayCss:
      'linear-gradient(118deg, transparent 24%, rgba(254,202,202,0.09) 40%, transparent 55%)',
  },
  {
    id: 'primordial-noir',
    key: 'preset:primordial-noir',
    name: 'Primordial Noir',
    subtitle: 'Pure OLED black obsidian with cold platinum-silver gleam',
    category: 'anime',
    accentHex: '#F1F5F9',
    backgroundCss:
      'radial-gradient(ellipse 84% 106% at 76% 16%, rgba(241,245,249,0.22) 0%, rgba(203,213,225,0.08) 38%, transparent 64%), radial-gradient(ellipse 70% 90% at 18% 32%, rgba(148,163,184,0.14) 0%, transparent 58%), linear-gradient(135deg, #000000 0%, #05070b 54%, #000000 100%)',
    overlayCss:
      'linear-gradient(115deg, transparent 26%, rgba(248,250,252,0.1) 42%, transparent 54%)',
  },
];

export const DEFAULT_PROFILE_BANNER_PRESET: ProfileBannerPreset = PROFILE_BANNER_PRESETS[0];

const PRESET_BY_KEY = new Map<string, ProfileBannerPreset>(
  PROFILE_BANNER_PRESETS.map((preset) => [preset.key.toLowerCase(), preset])
);

const PRESET_BY_ID = new Map<string, ProfileBannerPreset>(
  PROFILE_BANNER_PRESETS.map((preset) => [preset.id.toLowerCase(), preset])
);

export function isPresetBannerUrl(raw?: string | null): boolean {
  const trimmed = (raw || '').trim();
  return PROFILE_BANNER_PRESET_REGEX.test(trimmed);
}

export function getProfileBannerPreset(raw?: string | null): ProfileBannerPreset | null {
  const trimmed = (raw || '').trim().toLowerCase();
  if (!trimmed) return null;
  if (PRESET_BY_KEY.has(trimmed)) {
    return PRESET_BY_KEY.get(trimmed) ?? null;
  }
  if (trimmed.startsWith('preset:')) {
    const id = trimmed.slice('preset:'.length);
    return PRESET_BY_ID.get(id) ?? null;
  }
  return null;
}

export function getLevelBannerPresetId(level: number): string {
  if (level >= 199) return 'opal-aurora';
  if (level >= 150) return 'molten-solar-amber';
  if (level >= 100) return 'royal-amethyst';
  if (level >= 75) return 'moonlit-cobalt';
  if (level >= 50) return 'velvet-ruby';
  if (level >= 25) return 'glacial-jade';
  return 'forged-titanium';
}
