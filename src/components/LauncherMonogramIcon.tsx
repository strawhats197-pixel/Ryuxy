import React, {useId} from 'react';
import {AndroidAppIconVariant} from '../types/anime';

interface LauncherMonogramIconProps {
  variantId: AndroidAppIconVariant;
  sizePx?: number;
  className?: string;
  roundedClass?: string;
}

interface MonogramPalette {
  bgStart: string;
  bgEnd: string;
  borderGlow: string;
  stop1: string;
  stop2: string;
  stop3: string;
  stroke: string;
  accent: string;
  accentSoft: string;
  innerShadow: string;
}

const PALETTES: Record<AndroidAppIconVariant, MonogramPalette> = {
  default: {
    bgStart: '#1D0912',
    bgEnd: '#05060B',
    borderGlow: 'rgba(225,29,72,0.52)',
    stop1: '#FFF1F2',
    stop2: '#FB7185',
    stop3: '#E11D48',
    stroke: '#FDE68A',
    accent: '#FBBF24',
    accentSoft: '#F43F5E',
    innerShadow: '#4C0519',
  },
  sakura: {
    // Obsidian Noir (uses legacy id 'sakura' for Android launcher alias compatibility)
    bgStart: '#11131A',
    bgEnd: '#000000',
    borderGlow: 'rgba(226,232,240,0.42)',
    stop1: '#FFFFFF',
    stop2: '#CBD5E1',
    stop3: '#64748B',
    stroke: '#F8FAFC',
    accent: '#E2E8F0',
    accentSoft: '#94A3B8',
    innerShadow: '#0F172A',
  },
  monarch: {
    bgStart: '#2C0712',
    bgEnd: '#070205',
    borderGlow: 'rgba(251,191,36,0.58)',
    stop1: '#FEF9C3',
    stop2: '#FBBF24',
    stop3: '#B45309',
    stroke: '#FEF08A',
    accent: '#F43F5E',
    accentSoft: '#FB7185',
    innerShadow: '#450A0A',
  },
  sentinel: {
    bgStart: '#071F24',
    bgEnd: '#09061A',
    borderGlow: 'rgba(45,212,191,0.55)',
    stop1: '#ECFEFF',
    stop2: '#2DD4BF',
    stop3: '#8B5CF6',
    stroke: '#A5F3FC',
    accent: '#A78BFA',
    accentSoft: '#22D3EE',
    innerShadow: '#083344',
  },
  transcendent: {
    bgStart: '#181408',
    bgEnd: '#061523',
    borderGlow: 'rgba(251,191,36,0.52)',
    stop1: '#FEF3C7',
    stop2: '#FDE68A',
    stop3: '#38BDF8',
    stroke: '#FFFBEB',
    accent: '#34D399',
    accentSoft: '#7DD3FC',
    innerShadow: '#1E293B',
  },
  celestial: {
    bgStart: '#0A1F38',
    bgEnd: '#050918',
    borderGlow: 'rgba(56,189,248,0.55)',
    stop1: '#F8FAFC',
    stop2: '#7DD3FC',
    stop3: '#0284C7',
    stroke: '#E0F2FE',
    accent: '#BAE6FD',
    accentSoft: '#38BDF8',
    innerShadow: '#0C4A6E',
  },
  eclipse: {
    bgStart: '#1E0B38',
    bgEnd: '#05040E',
    borderGlow: 'rgba(139,92,246,0.58)',
    stop1: '#F5F3FF',
    stop2: '#A78BFA',
    stop3: '#5B21B6',
    stroke: '#DDD6FE',
    accent: '#C084FC',
    accentSoft: '#7C3AED',
    innerShadow: '#1E1B4B',
  },
  nova: {
    bgStart: '#2D0716',
    bgEnd: '#09040C',
    borderGlow: 'rgba(244,63,94,0.56)',
    stop1: '#FFE4E6',
    stop2: '#FB7185',
    stop3: '#BE123C',
    stroke: '#FDE68A',
    accent: '#FBBF24',
    accentSoft: '#EC4899',
    innerShadow: '#4C0519',
  },
  flame: {
    bgStart: '#2A1105',
    bgEnd: '#090403',
    borderGlow: 'rgba(249,115,22,0.56)',
    stop1: '#FEF3C7',
    stop2: '#FB923C',
    stop3: '#EA580C',
    stroke: '#FDE68A',
    accent: '#FACC15',
    accentSoft: '#F97316',
    innerShadow: '#431407',
  },
  ember: {
    bgStart: '#261306',
    bgEnd: '#080503',
    borderGlow: 'rgba(245,158,11,0.54)',
    stop1: '#FDE68A',
    stop2: '#D97706',
    stop3: '#92400E',
    stroke: '#FCD34D',
    accent: '#FB923C',
    accentSoft: '#F59E0B',
    innerShadow: '#451A03',
  },
  spark: {
    bgStart: '#161B2B',
    bgEnd: '#05070D',
    borderGlow: 'rgba(244,114,182,0.48)',
    stop1: '#FFFFFF',
    stop2: '#E2E8F0',
    stop3: '#94A3B8',
    stroke: '#F8FAFC',
    accent: '#F472B6',
    accentSoft: '#93C5FD',
    innerShadow: '#1E293B',
  },
  winter: {
    bgStart: '#08202E',
    bgEnd: '#040C14',
    borderGlow: 'rgba(103,232,249,0.55)',
    stop1: '#ECFEFF',
    stop2: '#67E8F9',
    stop3: '#0891B2',
    stroke: '#CFFAFE',
    accent: '#E0F2FE',
    accentSoft: '#22D3EE',
    innerShadow: '#083344',
  },
};

// Bold sculptural R silhouette (~80% viewport fill: x 20..82, y 16..84)
const CORE_R_PATH =
  'M24 18 H56 C69 18 77 25 77 36.5 C77 45.2 71.5 51.3 62.6 54 L79.5 82 H62.5 L48.2 56.2 H38.8 V82 H24 V18 Z M38.8 30 V45 H53.2 C59.4 45 63 41.8 63 37.5 C63 33.1 59.4 30 53.2 30 H38.8 Z';

const CHISELED_R_HIGHLIGHT =
  'M26.5 20.5 H55.5 C65.8 20.5 73.2 26 74 34.2 C70 28.4 63.4 25.5 54 25.5 H31.5 V79 H26.5 V20.5 Z';

export const LauncherMonogramIcon: React.FC<LauncherMonogramIconProps> = ({
  variantId,
  sizePx = 72,
  className = '',
  roundedClass = 'rounded-[20px]',
}) => {
  const uid = useId().replace(/:/g, '');
  const p = PALETTES[variantId] || PALETTES.default;

  const gradId = `rx-m-g-${uid}`;
  const bgId = `rx-m-bg-${uid}`;
  const sheenId = `rx-m-sh-${uid}`;
  const glowId = `rx-m-gl-${uid}`;

  return (
    <div
      className={`relative overflow-hidden select-none shrink-0 flex items-center justify-center ${roundedClass} ${className}`}
      style={{
        width: sizePx,
        height: sizePx,
        background: `radial-gradient(circle at 32% 24%, ${p.bgStart}, ${p.bgEnd} 88%)`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -1px 0 rgba(0,0,0,0.6), 0 8px 20px -6px ${p.borderGlow}`,
        border: `1px solid ${p.borderGlow}`,
      }}
    >
      <svg
        viewBox="0 0 100 100"
        width={sizePx}
        height={sizePx}
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={bgId} cx="35%" cy="25%" r="80%">
            <stop offset="0%" stopColor={p.bgStart} />
            <stop offset="100%" stopColor={p.bgEnd} />
          </radialGradient>
          <radialGradient id={glowId} cx="50%" cy="50%" r="48%">
            <stop offset="0%" stopColor={p.accent} stopOpacity="0.26" />
            <stop offset="65%" stopColor={p.stop3} stopOpacity="0.08" />
            <stop offset="100%" stopColor={p.bgEnd} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={gradId} x1="18%" y1="12%" x2="86%" y2="88%">
            <stop offset="0%" stopColor={p.stop1} />
            <stop offset="50%" stopColor={p.stop2} />
            <stop offset="100%" stopColor={p.stop3} />
          </linearGradient>
          <linearGradient id={sheenId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
            <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect width="100" height="100" fill={`url(#${bgId})`} />
        <circle cx="50" cy="50" r="46" fill={`url(#${glowId})`} />

        {/* Variant-specific bespoke backdrop motifs behind the bold R */}
        {variantId === 'default' && (
          <g>
            {/* Crown top accent above R */}
            <polygon
              points="36,16 42,8 50,14 58,8 64,16"
              fill={p.accent}
              stroke="#FFFBEB"
              strokeWidth="0.9"
            />
            <polygon points="15,24 20,24 17.5,82 14,77" fill={p.accentSoft} opacity="0.65" />
          </g>
        )}

        {variantId === 'sakura' && (
          <g>
            {/* Obsidian Noir: subtle precision diagonal liquid-chrome hairline */}
            <line x1="12" y1="86" x2="88" y2="14" stroke="#FFFFFF" strokeOpacity="0.1" strokeWidth="1.2" />
            <circle cx="50" cy="50" r="41" fill="none" stroke="#E2E8F0" strokeOpacity="0.18" strokeWidth="1.1" />
          </g>
        )}

        {variantId === 'monarch' && (
          <g>
            {/* Twin ruby-tipped imperial wings + 3-spire crown */}
            <path d="M10 38 L22 31 L22 44 L13 48 Z" fill={p.accent} opacity="0.92" />
            <path d="M90 38 L78 31 L78 44 L87 48 Z" fill={p.accent} opacity="0.92" />
            <polygon
              points="35,16 41,7 50,13 59,7 65,16"
              fill="#FDE047"
              stroke="#FEF9C3"
              strokeWidth="0.9"
            />
            <polygon points="50,6 52.8,10.5 50,14 47.2,10.5" fill="#F43F5E" />
          </g>
        )}

        {variantId === 'sentinel' && (
          <g>
            {/* Triple geometric blade accents */}
            <polygon points="12,30 20,22 20,68 14,62" fill={p.accentSoft} opacity="0.72" />
            <polygon points="88,24 81,31 81,55 88,48" fill={p.accent} opacity="0.72" />
            <polygon points="50,6 54,13 50,17 46,13" fill="#ECFEFF" />
          </g>
        )}

        {variantId === 'transcendent' && (
          <g>
            <circle cx="50" cy="50" r="40" fill="none" stroke={p.accent} strokeOpacity="0.34" strokeWidth="1.4" />
            {/* Piercing 4-point astral star */}
            <polygon points="73,9 75.5,17.5 84,20 75.5,22.5 73,31 70.5,22.5 62,20 70.5,17.5" fill="#FFFBEB" />
          </g>
        )}

        {variantId === 'celestial' && (
          <g>
            {/* Bold crescent bow framing R */}
            <path
              d="M72 14 C50 6, 15 20, 14 51 C13 80, 48 93, 73 84 C52 88, 25 76, 25 50 C25 25, 51 12, 72 14 Z"
              fill={p.accent}
              opacity="0.58"
            />
          </g>
        )}

        {variantId === 'eclipse' && (
          <g>
            {/* Glowing solar-eclipse corona ring behind R */}
            <circle cx="50" cy="49" r="34" fill="#04020B" stroke={p.accent} strokeWidth="3.2" strokeOpacity="0.88" />
            <circle cx="50" cy="49" r="39" fill="none" stroke="#F5F3FF" strokeWidth="0.9" strokeOpacity="0.45" />
          </g>
        )}

        {variantId === 'nova' && (
          <g>
            {/* Sharp 4-point starburst behind R */}
            <polygon
              points="50,5 56,42 94,50 56,58 50,95 44,58 6,50 44,42"
              fill={p.accent}
              fillOpacity="0.28"
              stroke={p.stroke}
              strokeOpacity="0.48"
              strokeWidth="0.8"
            />
          </g>
        )}

        {variantId === 'flame' && (
          <g>
            {/* Rising phoenix flame wings */}
            <path d="M12 66 C12 42, 22 28, 32 18 C22 36, 20 50, 22 72 Z" fill={p.accent} opacity="0.72" />
            <path d="M88 64 C88 42, 78 28, 68 18 C78 36, 80 50, 78 70 Z" fill={p.accentSoft} opacity="0.72" />
          </g>
        )}

        {variantId === 'ember' && (
          <g>
            <polygon points="15,24 19,20 22,25 18,29" fill={p.accent} />
            <polygon points="82,22 86,18 89,23 85,27" fill={p.stop1} />
            <polygon points="84,72 88,68 91,73 87,77" fill={p.accentSoft} />
            <circle cx="50" cy="50" r="39" fill="none" stroke={p.accent} strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="6 6" />
          </g>
        )}

        {variantId === 'spark' && (
          <g>
            {/* Crisp 4-point compass star in upper right + bottom left */}
            <polygon points="80,12 82.2,18.8 89,21 82.2,23.2 80,30 77.8,23.2 71,21 77.8,18.8" fill={p.accent} />
            <polygon points="18,70 19.8,75.2 25,77 19.8,78.8 18,84 16.2,78.8 11,77 16.2,75.2" fill={p.accentSoft} />
          </g>
        )}

        {variantId === 'winter' && (
          <g>
            {/* Glacial crystalline hex frame + frost diamond */}
            <polygon
              points="50,8 86,29 86,71 50,92 14,71 14,29"
              fill="none"
              stroke={p.accent}
              strokeOpacity="0.42"
              strokeWidth="1.5"
            />
            <polygon points="50,6 53,12 50,16 47,12" fill="#ECFEFF" />
          </g>
        )}

        {/* Extruded back plate for 3D weight */}
        <path
          d={CORE_R_PATH}
          fill={p.innerShadow}
          transform="translate(2, 2.5)"
          opacity="0.88"
        />

        {/* Primary Sculpted Metallic R Monogram */}
        <path
          d={CORE_R_PATH}
          fill={`url(#${gradId})`}
          fillRule="evenodd"
          stroke={p.stroke}
          strokeWidth="1.65"
          strokeLinejoin="round"
        />

        {/* Chiseled Specular Edge Bevel */}
        <path d={CHISELED_R_HIGHLIGHT} fill="#FFFFFF" fillOpacity="0.34" />

        {/* Variant-specific foreground accents on top of the R */}
        {variantId === 'default' && (
          <polygon points="62.6,54 79.5,82 71.5,82 56.5,56.5" fill={p.accent} opacity="0.82" />
        )}
        {variantId === 'transcendent' && (
          <polygon points="24,52 77,37 77,41 24,56" fill={p.accent} opacity="0.58" />
        )}
        {variantId === 'winter' && (
          <polygon points="59,37 64,37 61.5,42" fill="#FFFFFF" opacity="0.8" />
        )}

        {/* Top Specular Glass Sheen */}
        <path d="M0 0 H100 V44 C76 52 24 52 0 44 Z" fill={`url(#${sheenId})`} />
      </svg>
    </div>
  );
};

export default LauncherMonogramIcon;
