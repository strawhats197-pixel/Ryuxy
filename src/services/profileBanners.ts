import {getPreferredTitle, searchAnime} from './anilist';
import {isGenuineLandscapeBanner} from './mediaUtils';
import {fetchCinemaDetail, searchCinema, toTmdbMovieId} from './tmdb';

export type ProfileBannerCategory = 'gradient' | 'level' | 'role' | 'anime';

export interface ProfileBannerPreset {
  id: string;
  key: string; // Stored in Firestore bannerUrl as `preset:<id>`
  name: string;
  subtitle: string;
  category: ProfileBannerCategory;
  accentHex: string;
  backgroundCss: string;
  overlayCss?: string;
  minLevel?: number;
  roleRequirement?: 'monarch' | 'sentinel';
}

export interface WidescreenBannerItem {
  id: string;
  title: string;
  subtitle?: string;
  bannerUrl: string;
  source: 'anime' | 'cinema';
}

function svgLayer(svgBody: string, viewBox = '0 0 960 360'): string {
  const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="xMidYMid slice">${svgBody}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(raw)}") center / cover no-repeat`;
}

// Bespoke inline SVG atmosphere textures (fine celestial stardust, orbital rings, katana slashes, metallic silk sheen)
const STARDUST_CRIMSON_GOLD_SVG = svgLayer(`
  <defs>
    <linearGradient id="cg-s1" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#f43f5e" stop-opacity="0"/>
      <stop offset="48%" stop-color="#fbbf24" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="cg-s2" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f59e0b" stop-opacity="0"/>
      <stop offset="52%" stop-color="#fb7185" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <path d="M-40 310 L540 -30 L578 -30 L-2 310 Z" fill="url(#cg-s1)"/>
  <path d="M320 390 L980 20 L1005 20 L345 390 Z" fill="url(#cg-s2)"/>
  <ellipse cx="760" cy="180" rx="230" ry="74" fill="none" stroke="rgba(253,224,71,0.14)" stroke-width="1" transform="rotate(-14 760 180)"/>
  <g fill="#fef3c7">
    <circle cx="118" cy="76" r="1.1" opacity="0.55"/>
    <circle cx="234" cy="142" r="0.9" opacity="0.4"/>
    <circle cx="388" cy="64" r="1.3" opacity="0.65"/>
    <circle cx="512" cy="118" r="0.8" opacity="0.38"/>
    <circle cx="640" cy="52" r="1.2" opacity="0.52"/>
    <circle cx="792" cy="96" r="1.4" opacity="0.7"/>
    <circle cx="868" cy="168" r="0.9" opacity="0.42"/>
    <circle cx="292" cy="242" r="1" opacity="0.35"/>
    <circle cx="702" cy="248" r="1.1" opacity="0.45"/>
  </g>
`);

const MONARCH_SOVEREIGN_SVG = svgLayer(`
  <defs>
    <linearGradient id="ms-ray" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#fde68a" stop-opacity="0.28"/>
      <stop offset="55%" stop-color="#f59e0b" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="ms-slash" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#fbbf24" stop-opacity="0"/>
      <stop offset="50%" stop-color="#fde68a" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#e11d48" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <polygon points="480,-20 690,360 270,360" fill="url(#ms-ray)"/>
  <circle cx="480" cy="180" r="142" fill="none" stroke="rgba(251,191,36,0.22)" stroke-width="1"/>
  <circle cx="480" cy="180" r="196" fill="none" stroke="rgba(251,113,133,0.14)" stroke-width="0.9" stroke-dasharray="5 9"/>
  <path d="M120 340 L840 16" stroke="url(#ms-slash)" stroke-width="1.4" fill="none"/>
  <path d="M210 360 L920 68" stroke="url(#ms-slash)" stroke-width="0.8" fill="none" opacity="0.65"/>
  <g fill="#fde68a">
    <circle cx="176" cy="84" r="1.1" opacity="0.58"/>
    <circle cx="348" cy="54" r="1.4" opacity="0.72"/>
    <circle cx="480" cy="40" r="1.5" opacity="0.82"/>
    <circle cx="614" cy="58" r="1.2" opacity="0.62"/>
    <circle cx="774" cy="112" r="1.1" opacity="0.5"/>
    <circle cx="268" cy="214" r="0.9" opacity="0.4"/>
    <circle cx="696" cy="222" r="1" opacity="0.46"/>
  </g>
`);

const SENTINEL_HORIZON_SVG = svgLayer(`
  <defs>
    <linearGradient id="sh-beam" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0"/>
      <stop offset="50%" stop-color="#7dd3fc" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <line x1="40" y1="218" x2="920" y2="218" stroke="url(#sh-beam)" stroke-width="1.2"/>
  <ellipse cx="480" cy="218" rx="340" ry="96" fill="none" stroke="rgba(125,211,252,0.18)" stroke-width="1"/>
  <ellipse cx="480" cy="218" rx="236" ry="62" fill="none" stroke="rgba(186,230,253,0.14)" stroke-width="0.8" stroke-dasharray="3 8"/>
  <path d="M-20 290 L440 20 L460 20 L0 290 Z" fill="rgba(56,189,248,0.06)"/>
  <g fill="#bae6fd">
    <circle cx="142" cy="72" r="1.2" opacity="0.65"/>
    <circle cx="294" cy="108" r="0.9" opacity="0.45"/>
    <circle cx="480" cy="64" r="1.4" opacity="0.75"/>
    <circle cx="662" cy="96" r="1.1" opacity="0.58"/>
    <circle cx="818" cy="68" r="1.2" opacity="0.6"/>
    <circle cx="386" cy="166" r="0.8" opacity="0.42"/>
    <circle cx="592" cy="158" r="0.9" opacity="0.48"/>
  </g>
`);

const PRIMORDIAL_NOIR_SVG = svgLayer(`
  <defs>
    <linearGradient id="pn-silk" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="46%" stop-color="#e2e8f0" stop-opacity="0.11"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.16"/>
      <stop offset="54%" stop-color="#94a3b8" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <filter id="pn-grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/>
      <feColorMatrix type="saturate" values="0"/>
    </filter>
  </defs>
  <rect width="960" height="360" filter="url(#pn-grain)" opacity="0.065"/>
  <path d="M-60 360 L540 -40 L630 -40 L30 360 Z" fill="url(#pn-silk)"/>
  <path d="M360 360 L960 -40 L1020 -40 L420 360 Z" fill="url(#pn-silk)" opacity="0.65"/>
  <line x1="90" y1="305" x2="870" y2="55" stroke="rgba(226,232,240,0.12)" stroke-width="0.8"/>
`);

const SHADOW_ARISE_SVG = svgLayer(`
  <defs>
    <linearGradient id="sa-slash1" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#6366f1" stop-opacity="0"/>
      <stop offset="48%" stop-color="#a78bfa" stop-opacity="0.52"/>
      <stop offset="56%" stop-color="#e0e7ff" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="sa-slash2" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#4338ca" stop-opacity="0"/>
      <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#818cf8" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <path d="M80 345 Q470 190 890 22" stroke="url(#sa-slash1)" stroke-width="2.2" fill="none"/>
  <path d="M180 360 Q540 215 940 76" stroke="url(#sa-slash2)" stroke-width="1.2" fill="none"/>
  <path d="M20 278 Q380 148 760 8" stroke="url(#sa-slash2)" stroke-width="0.9" fill="none" opacity="0.7"/>
  <g fill="#c4b5fd">
    <circle cx="152" cy="248" r="1.3" opacity="0.65"/>
    <circle cx="278" cy="186" r="1" opacity="0.5"/>
    <circle cx="436" cy="128" r="1.5" opacity="0.75"/>
    <circle cx="584" cy="96" r="1.2" opacity="0.6"/>
    <circle cx="718" cy="64" r="1.6" opacity="0.82"/>
    <circle cx="814" cy="138" r="1" opacity="0.48"/>
    <circle cx="348" cy="264" r="1.1" opacity="0.42"/>
    <circle cx="644" cy="212" r="0.9" opacity="0.45"/>
  </g>
`);

const LIMITLESS_VOID_SVG = svgLayer(`
  <defs>
    <linearGradient id="lv-ring" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55"/>
      <stop offset="50%" stop-color="#e0f2fe" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#c084fc" stop-opacity="0.52"/>
    </linearGradient>
  </defs>
  <circle cx="640" cy="175" r="78" fill="none" stroke="url(#lv-ring)" stroke-width="1.4"/>
  <circle cx="640" cy="175" r="126" fill="none" stroke="rgba(125,211,252,0.2)" stroke-width="0.9"/>
  <circle cx="640" cy="175" r="188" fill="none" stroke="rgba(192,132,252,0.16)" stroke-width="0.8" stroke-dasharray="4 8"/>
  <ellipse cx="640" cy="175" rx="255" ry="68" fill="none" stroke="rgba(224,242,254,0.18)" stroke-width="1" transform="rotate(-16 640 175)"/>
  <g fill="#e0f2fe">
    <circle cx="110" cy="66" r="1.2" opacity="0.62"/>
    <circle cx="222" cy="134" r="1.4" opacity="0.72"/>
    <circle cx="332" cy="82" r="0.9" opacity="0.48"/>
    <circle cx="448" cy="198" r="1.1" opacity="0.55"/>
    <circle cx="640" cy="175" r="2.2" opacity="0.88"/>
    <circle cx="808" cy="78" r="1.3" opacity="0.66"/>
    <circle cx="876" cy="236" r="1" opacity="0.45"/>
    <circle cx="186" cy="256" r="1.1" opacity="0.5"/>
  </g>
`);

const GEAR_5_DAWN_SVG = svgLayer(`
  <defs>
    <linearGradient id="g5-ribbon" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="#e9d5ff" stop-opacity="0"/>
      <stop offset="35%" stop-color="#f8fafc" stop-opacity="0.34"/>
      <stop offset="68%" stop-color="#fde68a" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#f8fafc" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <path d="M-40 245 C180 140 340 290 540 170 C720 64 840 165 1000 95" stroke="url(#g5-ribbon)" stroke-width="2.4" fill="none"/>
  <path d="M-20 285 C210 195 390 325 600 212 C765 124 865 205 1000 145" stroke="url(#g5-ribbon)" stroke-width="1.1" fill="none" opacity="0.65"/>
  <circle cx="725" cy="112" r="56" fill="none" stroke="rgba(254,249,195,0.24)" stroke-width="1"/>
  <g fill="#fef9c3">
    <circle cx="164" cy="92" r="1.2" opacity="0.65"/>
    <circle cx="312" cy="136" r="1.4" opacity="0.72"/>
    <circle cx="496" cy="74" r="1.1" opacity="0.58"/>
    <circle cx="654" cy="128" r="1.3" opacity="0.7"/>
    <circle cx="834" cy="82" r="1.5" opacity="0.78"/>
    <circle cx="246" cy="244" r="0.9" opacity="0.46"/>
  </g>
`);

const MOLTEN_SOLAR_AMBER_SVG = svgLayer(`
  <defs>
    <linearGradient id="msa-flare" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ea580c" stop-opacity="0"/>
      <stop offset="48%" stop-color="#fbbf24" stop-opacity="0.34"/>
      <stop offset="56%" stop-color="#fef3c7" stop-opacity="0.46"/>
      <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <path d="M-20 330 L560 -20 L592 -20 L12 330 Z" fill="url(#msa-flare)" opacity="0.45"/>
  <path d="M260 365 L940 12" stroke="url(#msa-flare)" stroke-width="1.8" fill="none"/>
  <ellipse cx="220" cy="250" rx="220" ry="70" fill="none" stroke="rgba(251,191,36,0.16)" stroke-width="1" transform="rotate(-10 220 250)"/>
  <g fill="#fde68a">
    <circle cx="144" cy="212" r="1.3" opacity="0.68"/>
    <circle cx="288" cy="152" r="1" opacity="0.54"/>
    <circle cx="462" cy="98" r="1.4" opacity="0.72"/>
    <circle cx="628" cy="144" r="1.1" opacity="0.58"/>
    <circle cx="786" cy="78" r="1.3" opacity="0.65"/>
    <circle cx="858" cy="196" r="0.9" opacity="0.42"/>
  </g>
`);

export const PROFILE_BANNER_PRESETS: ProfileBannerPreset[] = [
  {
    id: 'crimson-gold-aurora',
    key: 'preset:crimson-gold-aurora',
    name: 'Crimson-Gold Obsidian Aurora',
    subtitle: 'Signature obsidian velvet with crimson-gold atmospheric aurora',
    category: 'gradient',
    accentHex: '#F43F5E',
    backgroundCss:
      'radial-gradient(ellipse 76% 110% at 14% 18%, rgba(225,29,72,0.52) 0%, transparent 62%), radial-gradient(ellipse 68% 92% at 86% 24%, rgba(245,158,11,0.36) 0%, transparent 58%), radial-gradient(ellipse 64% 85% at 50% 108%, rgba(159,18,57,0.38) 0%, transparent 65%), linear-gradient(135deg, #06070d 0%, #160914 48%, #1c1009 100%)',
    overlayCss: STARDUST_CRIMSON_GOLD_SVG,
  },
  {
    id: 'monarch-sovereign',
    key: 'preset:monarch-sovereign',
    name: 'Monarch Sovereign',
    subtitle: 'Sovereign 24k gold & imperial crimson throne aura',
    category: 'role',
    roleRequirement: 'monarch',
    accentHex: '#F59E0B',
    backgroundCss:
      'radial-gradient(ellipse 72% 105% at 50% 8%, rgba(245,158,11,0.52) 0%, transparent 62%), radial-gradient(ellipse 58% 95% at 14% 86%, rgba(225,29,72,0.44) 0%, transparent 64%), radial-gradient(ellipse 56% 90% at 88% 82%, rgba(217,119,6,0.36) 0%, transparent 62%), linear-gradient(140deg, #0c070a 0%, #1c0f08 50%, #170811 100%)',
    overlayCss: MONARCH_SOVEREIGN_SVG,
  },
  {
    id: 'sentinel-horizon',
    key: 'preset:sentinel-horizon',
    name: 'Sentinel Horizon',
    subtitle: 'Astral sapphire guardian horizon & orbital telemetry',
    category: 'role',
    roleRequirement: 'sentinel',
    accentHex: '#38BDF8',
    backgroundCss:
      'radial-gradient(ellipse 78% 105% at 50% 10%, rgba(56,189,248,0.46) 0%, transparent 64%), radial-gradient(ellipse 62% 90% at 12% 88%, rgba(37,99,235,0.42) 0%, transparent 64%), radial-gradient(ellipse 58% 85% at 88% 80%, rgba(14,165,233,0.32) 0%, transparent 62%), linear-gradient(138deg, #040914 0%, #08182e 52%, #071124 100%)',
    overlayCss: SENTINEL_HORIZON_SVG,
  },
  {
    id: 'primordial-noir',
    key: 'preset:primordial-noir',
    name: 'Primordial Noir',
    subtitle: 'Matte volcanic obsidian with brushed titanium silk sheen',
    category: 'gradient',
    accentHex: '#94A3B8',
    backgroundCss:
      'radial-gradient(ellipse 66% 96% at 22% 16%, rgba(148,163,184,0.22) 0%, transparent 62%), radial-gradient(ellipse 58% 85% at 82% 84%, rgba(71,85,105,0.24) 0%, transparent 64%), linear-gradient(135deg, #040507 0%, #0b0e14 52%, #06070a 100%)',
    overlayCss: PRIMORDIAL_NOIR_SVG,
  },
  {
    id: 'shadow-arise',
    key: 'preset:shadow-arise',
    name: 'Shadow Arise',
    subtitle: 'Abyssal indigo mana plume & electric katana slash',
    category: 'anime',
    accentHex: '#818CF8',
    backgroundCss:
      'radial-gradient(ellipse 74% 112% at 62% 24%, rgba(99,102,241,0.52) 0%, transparent 60%), radial-gradient(ellipse 64% 92% at 18% 86%, rgba(124,58,237,0.46) 0%, transparent 62%), radial-gradient(ellipse 52% 80% at 88% 72%, rgba(56,189,248,0.28) 0%, transparent 58%), linear-gradient(142deg, #040510 0%, #0c0d29 52%, #070516 100%)',
    overlayCss: SHADOW_ARISE_SVG,
  },
  {
    id: 'limitless-void',
    key: 'preset:limitless-void',
    name: 'Limitless Void',
    subtitle: 'Celestial azure-violet event horizon & orbital rings',
    category: 'anime',
    accentHex: '#38BDF8',
    backgroundCss:
      'radial-gradient(ellipse 64% 104% at 68% 48%, rgba(56,189,248,0.48) 0%, transparent 58%), radial-gradient(ellipse 62% 96% at 24% 24%, rgba(168,85,247,0.42) 0%, transparent 60%), radial-gradient(ellipse 50% 80% at 78% 85%, rgba(236,72,153,0.26) 0%, transparent 60%), linear-gradient(135deg, #040714 0%, #0b112c 50%, #140823 100%)',
    overlayCss: LIMITLESS_VOID_SVG,
  },
  {
    id: 'gear-5-dawn',
    key: 'preset:gear-5-dawn',
    name: 'Gear 5 Dawn',
    subtitle: 'Pearlescent liberation moon-violet & sunrise horizon',
    category: 'anime',
    accentHex: '#E9D5FF',
    backgroundCss:
      'radial-gradient(ellipse 70% 100% at 76% 22%, rgba(251,191,36,0.34) 0%, transparent 58%), radial-gradient(ellipse 68% 102% at 24% 34%, rgba(192,132,252,0.44) 0%, transparent 62%), radial-gradient(ellipse 62% 82% at 52% 104%, rgba(248,250,252,0.22) 0%, transparent 60%), linear-gradient(135deg, #0d0a1a 0%, #1d1436 52%, #24182b 100%)',
    overlayCss: GEAR_5_DAWN_SVG,
  },
  {
    id: 'molten-solar-amber',
    key: 'preset:molten-solar-amber',
    name: 'Molten Solar-Amber',
    subtitle: 'Forged bronze-gold solar streaks over deep obsidian',
    category: 'gradient',
    accentHex: '#F59E0B',
    backgroundCss:
      'radial-gradient(ellipse 76% 108% at 18% 82%, rgba(234,88,12,0.5) 0%, transparent 60%), radial-gradient(ellipse 66% 96% at 84% 20%, rgba(251,191,36,0.42) 0%, transparent 58%), radial-gradient(ellipse 52% 80% at 52% 45%, rgba(180,83,9,0.28) 0%, transparent 62%), linear-gradient(138deg, #0c0705 0%, #1f1108 50%, #140905 100%)',
    overlayCss: MOLTEN_SOLAR_AMBER_SVG,
  },
];

export const DEFAULT_PROFILE_BANNER_PRESET: ProfileBannerPreset = PROFILE_BANNER_PRESETS[0];

const PRESET_BY_KEY = new Map<string, ProfileBannerPreset>(
  PROFILE_BANNER_PRESETS.map((preset) => [preset.key.toLowerCase(), preset])
);

const PRESET_BY_ID = new Map<string, ProfileBannerPreset>(
  PROFILE_BANNER_PRESETS.map((preset) => [preset.id.toLowerCase(), preset])
);

// Backward-compatible mapping for older saved preset IDs in Firestore
const LEGACY_PRESET_ID_MAP: Record<string, string> = {
  'forged-titanium': 'primordial-noir',
  'glacial-jade': 'sentinel-horizon',
  'velvet-ruby': 'crimson-gold-aurora',
  'moonlit-cobalt': 'limitless-void',
  'royal-amethyst': 'shadow-arise',
  'opal-aurora': 'gear-5-dawn',
  'midnight-nebula': 'limitless-void',
  'abyssal-eclipse': 'primordial-noir',
  'rose-quartz-dusk': 'crimson-gold-aurora',
  'sun-breathing': 'molten-solar-amber',
  'malevolent-shrine': 'crimson-gold-aurora',
};

export function isPresetBannerUrl(raw?: string | null): boolean {
  return Boolean(raw && raw.trim().toLowerCase().startsWith('preset:'));
}

export function getProfileBannerPreset(raw?: string | null): ProfileBannerPreset | null {
  const clean = (raw || '').trim().toLowerCase();
  if (!clean) return null;
  if (clean.startsWith('preset:')) {
    const direct = PRESET_BY_KEY.get(clean);
    if (direct) return direct;
    const strippedId = clean.slice('preset:'.length);
    const mappedId = LEGACY_PRESET_ID_MAP[strippedId];
    return (mappedId ? PRESET_BY_ID.get(mappedId) : null) ?? DEFAULT_PROFILE_BANNER_PRESET;
  }
  const directById = PRESET_BY_ID.get(clean);
  if (directById) return directById;
  const mappedLegacy = LEGACY_PRESET_ID_MAP[clean];
  return mappedLegacy ? PRESET_BY_ID.get(mappedLegacy) ?? null : null;
}

export function getLevelBannerPresetId(level: number): string {
  if (level >= 150) return 'gear-5-dawn';
  if (level >= 100) return 'shadow-arise';
  if (level >= 75) return 'limitless-void';
  if (level >= 50) return 'crimson-gold-aurora';
  if (level >= 25) return 'sentinel-horizon';
  return 'primordial-noir';
}

// ============================================================================
// Flagship Widescreen Anime & Cinema Banner Catalogs (strictly landscape)
// ============================================================================

interface CuratedAnimeSeed {
  anilistId: number;
  title: string;
}

interface CuratedCinemaSeed {
  tmdbId: number;
  title: string;
  year: string;
}

export const CURATED_ANIME_BANNER_SEEDS: CuratedAnimeSeed[] = [
  {anilistId: 151807, title: 'Solo Leveling'},
  {anilistId: 113415, title: 'Jujutsu Kaisen'},
  {anilistId: 21, title: 'One Piece'},
  {anilistId: 101922, title: 'Demon Slayer'},
  {anilistId: 16498, title: 'Attack on Titan'},
  {anilistId: 127230, title: 'Chainsaw Man'},
  {anilistId: 116674, title: 'Bleach: TYBW'},
  {anilistId: 1735, title: 'Naruto Shippuden'},
  {anilistId: 154587, title: 'Frieren: Beyond Journey’s End'},
  {anilistId: 101348, title: 'Vinland Saga'},
  {anilistId: 120377, title: 'Cyberpunk: Edgerunners'},
  {anilistId: 20605, title: 'Tokyo Ghoul'},
  {anilistId: 1535, title: 'Death Note'},
  {anilistId: 5114, title: 'Fullmetal Alchemist: Brotherhood'},
];

export const CURATED_CINEMA_BANNER_SEEDS: CuratedCinemaSeed[] = [
  {tmdbId: 693134, title: 'Dune: Part Two', year: '2024'},
  {tmdbId: 569094, title: 'Spider-Man: Across the Spider-Verse', year: '2023'},
  {tmdbId: 157336, title: 'Interstellar', year: '2014'},
  {tmdbId: 335984, title: 'Blade Runner 2049', year: '2017'},
  {tmdbId: 414906, title: 'The Batman', year: '2022'},
  {tmdbId: 27205, title: 'Inception', year: '2010'},
  {tmdbId: 872585, title: 'Oppenheimer', year: '2023'},
  {tmdbId: 245891, title: 'John Wick', year: '2014'},
  {tmdbId: 155, title: 'The Dark Knight', year: '2008'},
  {tmdbId: 129, title: 'Spirited Away', year: '2001'},
  {tmdbId: 299534, title: 'Avengers: Endgame', year: '2019'},
];

const CURATED_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const ANIME_BANNER_CACHE_KEY = 'ryuxy_curated_anime_banners_v1';
const CINEMA_BANNER_CACHE_KEY = 'ryuxy_curated_cinema_banners_v1';

let curatedAnimeMemCache: WidescreenBannerItem[] | null = null;
let curatedCinemaMemCache: WidescreenBannerItem[] | null = null;

function readSessionBannerCache(key: string): WidescreenBannerItem[] | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {ts?: number; items?: WidescreenBannerItem[]};
    if (!parsed || typeof parsed.ts !== 'number' || !Array.isArray(parsed.items)) return null;
    if (Date.now() - parsed.ts > CURATED_CACHE_TTL_MS || parsed.items.length === 0) return null;
    return parsed.items;
  } catch {
    return null;
  }
}

function writeSessionBannerCache(key: string, items: WidescreenBannerItem[]): void {
  if (items.length === 0) return;
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(key, JSON.stringify({ts: Date.now(), items}));
  } catch {
    // ignore quota errors
  }
}

function isStrictAnimeWidescreenBanner(bannerUrl?: string | null, coverUrl?: string | null): boolean {
  const url = (bannerUrl || '').trim();
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (!isGenuineLandscapeBanner(url, coverUrl)) return false;
  // Reject vertical AniList cover paths if ever mistakenly mapped
  if (/\/media\/anime\/cover\//i.test(url)) return false;
  return true;
}

function isStrictCinemaWidescreenBanner(bannerUrl?: string | null, coverUrl?: string | null): boolean {
  const url = (bannerUrl || '').trim();
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (!isGenuineLandscapeBanner(url, coverUrl)) return false;
  // Strictly forbid TMDB vertical poster sizes and iTunes portrait art
  if (/\/t\/p\/w(?:92|154|185|342|500)\//i.test(url)) return false;
  return true;
}

function resolveAniListBannerEndpoint(): string {
  if (typeof window === 'undefined') return 'https://graphql.anilist.co';
  const cap = (window as unknown as {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor;
  const isNative = Boolean(cap?.isNativePlatform?.());
  const rawBase =
    (typeof import.meta !== 'undefined'
      ? (import.meta as unknown as {env?: Record<string, string | undefined>}).env?.VITE_API_BASE_URL
      : '') || '';
  const cleanBase = rawBase.trim().replace(/\/+$/, '');
  if (!isNative) return '/api/anilist';
  if (cleanBase) return `${cleanBase}/api/anilist`;
  return 'https://graphql.anilist.co';
}

export async function fetchCuratedAnimeBanners(
  signal?: AbortSignal
): Promise<WidescreenBannerItem[]> {
  if (curatedAnimeMemCache && curatedAnimeMemCache.length > 0) {
    return curatedAnimeMemCache;
  }
  const sessionHit = readSessionBannerCache(ANIME_BANNER_CACHE_KEY);
  if (sessionHit) {
    curatedAnimeMemCache = sessionHit;
    return sessionHit;
  }

  const seedIds = CURATED_ANIME_BANNER_SEEDS.map((s) => s.anilistId);
  const seedTitleById = new Map<number, string>(
    CURATED_ANIME_BANNER_SEEDS.map((s) => [s.anilistId, s.title])
  );
  const orderIndex = new Map<number, number>(
    CURATED_ANIME_BANNER_SEEDS.map((s, idx) => [s.anilistId, idx])
  );

  const gql = `
    query ($ids: [Int]) {
      Page(page: 1, perPage: 20) {
        media(id_in: $ids, type: ANIME) {
          id
          title { english romaji }
          bannerImage
          seasonYear
        }
      }
    }
  `;

  const resolved: WidescreenBannerItem[] = [];
  const seenUrls = new Set<string>();

  const tryBatchEndpoint = async (endpoint: string): Promise<boolean> => {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify({query: gql, variables: {ids: seedIds}}),
        signal,
      });
      if (!res.ok) return false;
      const json = (await res.json()) as {
        data?: {
          Page?: {
            media?: Array<{
              id?: number;
              title?: {english?: string | null; romaji?: string | null};
              bannerImage?: string | null;
              seasonYear?: number | null;
            }>;
          };
        };
      };
      const nodes = json?.data?.Page?.media ?? [];
      if (nodes.length === 0) return false;
      nodes
        .slice()
        .sort((a, b) => (orderIndex.get(a.id ?? 0) ?? 999) - (orderIndex.get(b.id ?? 0) ?? 999))
        .forEach((m) => {
          if (!m?.id || !isStrictAnimeWidescreenBanner(m.bannerImage)) return;
          const bannerUrl = (m.bannerImage || '').trim();
          if (seenUrls.has(bannerUrl)) return;
          seenUrls.add(bannerUrl);
          resolved.push({
            id: `anime:${m.id}`,
            title: seedTitleById.get(m.id) || m.title?.english || m.title?.romaji || 'Anime',
            subtitle: m.seasonYear ? String(m.seasonYear) : undefined,
            bannerUrl,
            source: 'anime',
          });
        });
      return resolved.length > 0;
    } catch {
      return false;
    }
  };

  const primaryEndpoint = resolveAniListBannerEndpoint();
  let ok = await tryBatchEndpoint(primaryEndpoint);
  if (!ok && primaryEndpoint !== 'https://graphql.anilist.co' && !signal?.aborted) {
    ok = await tryBatchEndpoint('https://graphql.anilist.co');
  }

  // Fallback to popular AniList anime if batch query was unavailable
  if ((!ok || resolved.length < 6) && !signal?.aborted) {
    try {
      const fallback = await searchAnime({perPage: 20, sort: 'POPULARITY_DESC', signal});
      for (const m of fallback) {
        const cover = m.coverImage?.extraLarge || m.coverImage?.large || null;
        if (!isStrictAnimeWidescreenBanner(m.bannerImage, cover)) continue;
        const bannerUrl = (m.bannerImage || '').trim();
        if (seenUrls.has(bannerUrl)) continue;
        seenUrls.add(bannerUrl);
        resolved.push({
          id: `anime:${m.id}`,
          title: getPreferredTitle(m.title),
          subtitle: m.seasonYear ? String(m.seasonYear) : undefined,
          bannerUrl,
          source: 'anime',
        });
        if (resolved.length >= 16) break;
      }
    } catch {
      // ignore fallback errors
    }
  }

  if (resolved.length > 0) {
    curatedAnimeMemCache = resolved;
    writeSessionBannerCache(ANIME_BANNER_CACHE_KEY, resolved);
  }
  return resolved;
}

export async function searchAnimeWidescreenBanners(
  query: string,
  signal?: AbortSignal
): Promise<WidescreenBannerItem[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const results = await searchAnime({
    search: clean,
    perPage: 18,
    sort: 'POPULARITY_DESC',
    signal,
  }).catch(() => []);
  const seen = new Set<string>();
  const out: WidescreenBannerItem[] = [];
  for (const m of results) {
    const cover = m.coverImage?.extraLarge || m.coverImage?.large || null;
    if (!isStrictAnimeWidescreenBanner(m.bannerImage, cover)) continue;
    const bannerUrl = (m.bannerImage || '').trim();
    if (seen.has(bannerUrl)) continue;
    seen.add(bannerUrl);
    out.push({
      id: `anime:${m.id}`,
      title: getPreferredTitle(m.title),
      subtitle: m.seasonYear ? String(m.seasonYear) : undefined,
      bannerUrl,
      source: 'anime',
    });
  }
  return out;
}

export async function fetchCuratedCinemaBanners(
  signal?: AbortSignal
): Promise<WidescreenBannerItem[]> {
  if (curatedCinemaMemCache && curatedCinemaMemCache.length > 0) {
    return curatedCinemaMemCache;
  }
  const sessionHit = readSessionBannerCache(CINEMA_BANNER_CACHE_KEY);
  if (sessionHit) {
    curatedCinemaMemCache = sessionHit;
    return sessionHit;
  }

  const settled = await Promise.allSettled(
    CURATED_CINEMA_BANNER_SEEDS.map(async (seed) => {
      const media = await fetchCinemaDetail(toTmdbMovieId(seed.tmdbId), seed.title, {signal});
      const cover = media.coverImage?.extraLarge || media.coverImage?.large || null;
      if (!isStrictCinemaWidescreenBanner(media.bannerImage, cover)) return null;
      return {
        id: `cinema:${seed.tmdbId}`,
        title: seed.title,
        subtitle: seed.year,
        bannerUrl: (media.bannerImage || '').trim(),
        source: 'cinema' as const,
      };
    })
  );

  const seen = new Set<string>();
  const resolved: WidescreenBannerItem[] = [];
  for (const entry of settled) {
    if (entry.status !== 'fulfilled' || !entry.value) continue;
    if (seen.has(entry.value.bannerUrl)) continue;
    seen.add(entry.value.bannerUrl);
    resolved.push(entry.value);
  }

  // Augment with popular TMDB movies (strictly landscape backdrops) if fewer than 6 resolved
  if (resolved.length < 6 && !signal?.aborted) {
    try {
      const pop = await searchCinema({kind: 'movie', sort: 'popular', page: 1, signal});
      for (const m of pop.items) {
        const cover = m.coverImage?.extraLarge || m.coverImage?.large || null;
        if (!isStrictCinemaWidescreenBanner(m.bannerImage, cover)) continue;
        const bannerUrl = (m.bannerImage || '').trim();
        if (seen.has(bannerUrl)) continue;
        seen.add(bannerUrl);
        resolved.push({
          id: `cinema:${m.tmdbId ?? m.id}`,
          title: getPreferredTitle(m.title),
          subtitle: m.seasonYear ? String(m.seasonYear) : undefined,
          bannerUrl,
          source: 'cinema',
        });
        if (resolved.length >= 12) break;
      }
    } catch {
      // ignore fallback errors
    }
  }

  if (resolved.length > 0) {
    curatedCinemaMemCache = resolved;
    writeSessionBannerCache(CINEMA_BANNER_CACHE_KEY, resolved);
  }
  return resolved;
}

export async function searchCinemaWidescreenBanners(
  query: string,
  signal?: AbortSignal
): Promise<WidescreenBannerItem[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const res = await searchCinema({
    query: clean,
    kind: 'all',
    page: 1,
    signal,
  }).catch(() => ({items: []}));
  const seen = new Set<string>();
  const out: WidescreenBannerItem[] = [];
  for (const m of res.items) {
    const cover = m.coverImage?.extraLarge || m.coverImage?.large || null;
    if (!isStrictCinemaWidescreenBanner(m.bannerImage, cover)) continue;
    const bannerUrl = (m.bannerImage || '').trim();
    if (seen.has(bannerUrl)) continue;
    seen.add(bannerUrl);
    out.push({
      id: `cinema:${m.tmdbId ?? m.id}`,
      title: getPreferredTitle(m.title),
      subtitle: m.seasonYear ? String(m.seasonYear) : m.format === 'TV' ? 'Series' : 'Movie',
      bannerUrl,
      source: 'cinema',
    });
  }
  return out;
}
