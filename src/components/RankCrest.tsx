import React, {useId} from 'react';

export type RankCrestKey =
  | 'spark'
  | 'ember'
  | 'flame'
  | 'nova'
  | 'eclipse'
  | 'celestial'
  | 'transcendent'
  | 'monarch'
  | 'sentinel';

export interface RankCrestProps {
  rank: string;
  className?: string;
  animated?: boolean;
  /** Render full emblem or isolate a modular layer for assembly ceremonies */
  layer?: 'all' | 'outerRing' | 'wings' | 'coreSigil';
  /** Override class names per modular layer inside an assembled crest */
  outerRingClassName?: string;
  wingsClassName?: string;
  coreSigilClassName?: string;
}

export function normalizeRankCrestKey(rank: string): RankCrestKey {
  const key = (rank || '').trim().toLowerCase();
  if (key === 'monarch' || key === 'owner') return 'monarch';
  if (key === 'sentinel' || key === 'admin') return 'sentinel';
  if (key === 'transcendent') return 'transcendent';
  if (key === 'celestial' || key === 'sovereign') return 'celestial';
  if (key === 'eclipse') return 'eclipse';
  if (key === 'nova') return 'nova';
  if (key === 'flame' || key === 'vanguard') return 'flame';
  if (key === 'ember' || key === 'awakened') return 'ember';
  return 'spark';
}

export const RankCrest: React.FC<RankCrestProps> = ({
  rank,
  className = 'w-12 h-12',
  animated = true,
  layer = 'all',
  outerRingClassName = '',
  wingsClassName = '',
  coreSigilClassName = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const key = normalizeRankCrestKey(rank);

  const showOuter = layer === 'all' || layer === 'outerRing';
  const showWings = layer === 'all' || layer === 'wings';
  const showCore = layer === 'all' || layer === 'coreSigil';

  const orbitSlowClass = animated ? 'rx-crest-orbit-slow' : '';
  const orbitReverseClass = animated ? 'rx-crest-orbit-reverse' : '';
  const pulseClass = animated ? 'rx-crest-core-pulse' : '';

  // SUPREME APEX: MONARCH — 24k Gold & Imperial Ruby-Crimson Sovereign Seal
  if (key === 'monarch') {
    const gGold = `${uid}-m-gold`;
    const gGoldDark = `${uid}-m-gold-dark`;
    const gRuby = `${uid}-m-ruby`;
    const gBlade = `${uid}-m-blade`;
    const gFace = `${uid}-m-face`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gGold} x1="12" y1="10" x2="108" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="35%" stopColor="#FBBF24" />
            <stop offset="72%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={gGoldDark} x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="50%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
          <linearGradient id={gRuby} x1="60" y1="18" x2="60" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="45%" stopColor="#F43F5E" />
            <stop offset="85%" stopColor="#BE123C" />
            <stop offset="100%" stopColor="#4C0519" />
          </linearGradient>
          <linearGradient id={gBlade} x1="60" y1="8" x2="60" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="45%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#FBBF24" />
          </linearGradient>
          <radialGradient id={gFace} cx="50%" cy="40%" r="55%">
            <stop offset="0%" stopColor="#4C0519" stopOpacity="0.9" />
            <stop offset="65%" stopColor="#1B060D" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#090407" />
          </radialGradient>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Outer notched sun-halo & beveled gold ring */}
            <circle cx="60" cy="60" r="53.5" stroke={`url(#${gGold})`} strokeWidth="1.8" strokeDasharray="10 3.5 2 3.5" opacity="0.95" />
            <circle cx="60" cy="60" r="47.5" stroke={`url(#${gGoldDark})`} strokeWidth="1.15" opacity="0.82" />
            <circle cx="60" cy="60" r="44" stroke={`url(#${gRuby})`} strokeWidth="1.2" opacity="0.72" />
            {/* 4 Imperial Cardinal Sunburst Spires */}
            <path
              d="M60 2L63 11.5H57L60 2ZM60 118L63 108.5H57L60 118ZM2 60L11.5 57V63L2 60ZM118 60L108.5 57V63L118 60Z"
              fill="#FEF08A"
            />
            {/* Engraved Imperial Laurel Wreath Arcs (left & right) */}
            <path
              d="M23 90C14 78 12 60 17 44M20 80L14 77M17 69L11 67M16 58L11 55M97 90C106 78 108 60 103 44M100 80L106 77M103 69L109 67M104 58L109 55"
              stroke={`url(#${gGold})`}
              strokeWidth="1.45"
              strokeLinecap="round"
              opacity="0.88"
            />
            <circle cx="22" cy="22" r="2.2" fill="#F43F5E" stroke="#FEF08A" strokeWidth="0.8" />
            <circle cx="98" cy="22" r="2.2" fill="#F43F5E" stroke="#FEF08A" strokeWidth="0.8" />
            <circle cx="22" cy="98" r="2.2" fill="#FBBF24" />
            <circle cx="98" cy="98" r="2.2" fill="#FBBF24" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} style={{transformOrigin: '60px 60px'}}>
            {/* Sunken Obsidian-Crimson Medallion Plate */}
            <circle cx="60" cy="60" r="37" fill={`url(#${gFace})`} stroke={`url(#${gGoldDark})`} strokeWidth="1.1" />
            {/* Twin Crossed Royal Blades behind Crown */}
            <path
              d="M24 26L34 29L89 88L93 95L85 92L31 36L24 26Z"
              fill={`url(#${gBlade})`}
              stroke="#92400E"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <path
              d="M96 26L86 29L31 88L27 95L35 92L89 36L96 26Z"
              fill={`url(#${gBlade})`}
              stroke="#92400E"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            {/* Engraved Imperial Ruby Wing Fins */}
            <path
              d="M15 47L33 55L21 65L35 69L27 79L42 75L35 59L24 43L15 47Z"
              fill={`url(#${gRuby})`}
              fillOpacity="0.72"
              stroke={`url(#${gGold})`}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M105 47L87 55L99 65L85 69L93 79L78 75L85 59L96 43L105 47Z"
              fill={`url(#${gRuby})`}
              fillOpacity="0.72"
              stroke={`url(#${gGold})`}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Central Vertical Sovereign Blade Spine */}
            <path
              d="M60 15L63.5 34L61.5 89L60 103L58.5 89L56.5 34L60 15Z"
              fill={`url(#${gBlade})`}
              stroke="#92400E"
              strokeWidth="0.85"
            />
            {/* 5-Spire 24k Gold & Blood-Ruby Imperial Crown */}
            <path
              d="M27 77L30 43L42 57L49 34L60 49L71 34L78 57L90 43L93 77H27Z"
              fill={`url(#${gRuby})`}
              fillOpacity="0.92"
              stroke={`url(#${gGold})`}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Engraved Inner Gold Filigree Chevron inside Crown */}
            <path
              d="M36 74L42 58L51 64L60 52L69 64L78 58L84 74"
              stroke="#FEF08A"
              strokeWidth="1.25"
              strokeLinejoin="round"
              opacity="0.82"
            />
            {/* Heavy Beveled Crown Base Collar */}
            <rect
              x="28"
              y="77"
              width="64"
              height="7"
              rx="2.5"
              fill={`url(#${gGold})`}
              stroke="#78350F"
              strokeWidth="0.9"
            />
            {/* Crown Spire Jewels (Blood-Ruby & Diamond-White) */}
            <circle cx="30" cy="40" r="2.6" fill="#F43F5E" stroke="#FEF08A" strokeWidth="1" />
            <circle cx="49" cy="31" r="2.7" fill="#FFFFFF" stroke="#FBBF24" strokeWidth="1" />
            <circle cx="60" cy="24" r="3" fill="#FEF08A" stroke="#F43F5E" strokeWidth="1" />
            <circle cx="71" cy="31" r="2.7" fill="#FFFFFF" stroke="#FBBF24" strokeWidth="1" />
            <circle cx="90" cy="40" r="2.6" fill="#F43F5E" stroke="#FEF08A" strokeWidth="1" />
            {/* Heart Blood-Ruby Faceted Core */}
            <path
              d="M60 56L66 64.5L60 73L54 64.5L60 56Z"
              fill="#F43F5E"
              stroke="#FEF08A"
              strokeWidth="1.2"
            />
            <path d="M60 60L62.5 64.5L60 69L57.5 64.5L60 60Z" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // SOVEREIGN GUARDIAN: SENTINEL — Electric Teal-Jade & Deep Royal Amethyst-Violet (zero sky-blue)
  if (key === 'sentinel') {
    const gTeal = `${uid}-s-teal`;
    const gAmethyst = `${uid}-s-amethyst`;
    const gAegis = `${uid}-s-aegis`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gTeal} x1="16" y1="16" x2="104" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#99F6E4" />
            <stop offset="45%" stopColor="#2DD4BF" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
          <linearGradient id={gAmethyst} x1="60" y1="14" x2="60" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C084FC" />
            <stop offset="55%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#4C1D95" />
          </linearGradient>
          <radialGradient id={gAegis} cx="50%" cy="35%" r="60%">
            <stop offset="0%" stopColor="#1E1038" />
            <stop offset="65%" stopColor="#0C1720" />
            <stop offset="100%" stopColor="#070B12" />
          </radialGradient>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            <circle cx="60" cy="60" r="52" stroke={`url(#${gTeal})`} strokeWidth="1.65" strokeDasharray="15 5 3 5" opacity="0.92" />
            <polygon
              points="60,11 94.5,25.5 109,60 94.5,94.5 60,109 25.5,94.5 11,60 25.5,25.5"
              stroke={`url(#${gAmethyst})`}
              strokeWidth="1.2"
              opacity="0.78"
            />
            <circle cx="60" cy="8.5" r="2.4" fill="#2DD4BF" />
            <circle cx="60" cy="111.5" r="2.4" fill="#C084FC" />
            <circle cx="8.5" cy="60" r="2" fill="#99F6E4" />
            <circle cx="111.5" cy="60" r="2" fill="#8B5CF6" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} style={{transformOrigin: '60px 60px'}}>
            {/* Swept Razor Teal-Amethyst Guardian Pinions */}
            <path
              d="M12 39L37 45L32 55L18 51L33 63L22 66L36 77L43 68V41L23 31L12 39Z"
              fill={`url(#${gAmethyst})`}
              fillOpacity="0.68"
              stroke={`url(#${gTeal})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M108 39L83 45L88 55L102 51L87 63L98 66L84 77L77 68V41L97 31L108 39Z"
              fill={`url(#${gAmethyst})`}
              fillOpacity="0.68"
              stroke={`url(#${gTeal})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Beveled Obsidian-Amethyst Aegis Shield */}
            <path
              d="M60 21L88 33V58C88 77.5 75.5 91.5 60 99C44.5 91.5 32 77.5 32 58V33L60 21Z"
              fill={`url(#${gAegis})`}
              stroke={`url(#${gTeal})`}
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path
              d="M60 28.5L80.5 37V57C80.5 72.5 71 83.5 60 89.5C49 83.5 39.5 72.5 39.5 57V37L60 28.5Z"
              stroke={`url(#${gAmethyst})`}
              strokeWidth="1.3"
              opacity="0.88"
            />
            {/* Twin Inner Engraving Lines */}
            <path d="M60 29V41M60 76V89M40 58H48M72 58H80" stroke="#2DD4BF" strokeWidth="1.1" opacity="0.65" strokeLinecap="round" />
            {/* Bioluminescent Teal-Jade & Amethyst Star Prism Core */}
            <path
              d="M60 39L66.5 52.5L80 58L66.5 63.5L60 77L53.5 63.5L40 58L53.5 52.5L60 39Z"
              fill={`url(#${gTeal})`}
              fillOpacity="0.92"
              stroke="#CCFBF1"
              strokeWidth="1.1"
            />
            <circle cx="60" cy="58" r="4" fill="#8B5CF6" stroke="#99F6E4" strokeWidth="1.4" />
            <circle cx="60" cy="58" r="1.7" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // APEX ASTRAL RANK VII: TRANSCENDENT — Divine Champagne-Gold, Solar White & Emerald-Aurora (ZERO pink/purple)
  if (key === 'transcendent') {
    const gChampagne = `${uid}-t-champagne`;
    const gEmerald = `${uid}-t-emerald`;
    const gSolar = `${uid}-t-solar`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gChampagne} x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="32%" stopColor="#FEF08A" />
            <stop offset="72%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#34D399" />
          </linearGradient>
          <linearGradient id={gEmerald} x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A7F3D0" />
            <stop offset="50%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <radialGradient id={gSolar} cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#12231B" />
            <stop offset="68%" stopColor="#0E140E" />
            <stop offset="100%" stopColor="#080A0C" />
          </radialGradient>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <g className={orbitSlowClass} style={{transformOrigin: '60px 60px'}}>
              <circle cx="60" cy="60" r="53" stroke={`url(#${gChampagne})`} strokeWidth="1.65" strokeDasharray="9 4 2 4" opacity="0.94" />
              <circle cx="60" cy="7" r="2.3" fill="#FEF08A" />
              <circle cx="113" cy="60" r="2.3" fill="#34D399" />
              <circle cx="60" cy="113" r="2.3" fill="#F8FAFC" />
              <circle cx="7" cy="60" r="2.3" fill="#34D399" />
            </g>
            <g className={orbitReverseClass} style={{transformOrigin: '60px 60px'}}>
              <circle cx="60" cy="60" r="44.5" stroke={`url(#${gEmerald})`} strokeWidth="1.2" strokeDasharray="4 4.5" opacity="0.82" />
              <path d="M29 29L33.5 33.5M91 29L86.5 33.5M29 91L33.5 86.5M91 91L86.5 86.5" stroke="#FEF08A" strokeWidth="1.5" strokeLinecap="round" />
            </g>
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} style={{transformOrigin: '60px 60px'}}>
            {/* Sunken Dark Solar-Jade Medallion Disc */}
            <circle cx="60" cy="60" r="36" fill={`url(#${gSolar})`} stroke="#FBBF24" strokeOpacity="0.45" strokeWidth="1" />
            {/* Filigree Champagne-Gold & Emerald-Aurora Angelic Wings */}
            <path
              d="M14 56C21 39 34 33 45 37L36 52L46 58L34 68L44 77C31 80 19 71 14 56Z"
              fill={`url(#${gEmerald})`}
              fillOpacity="0.34"
              stroke={`url(#${gChampagne})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M106 56C99 39 86 33 75 37L84 52L74 58L86 68L76 77C89 80 101 71 106 56Z"
              fill={`url(#${gEmerald})`}
              fillOpacity="0.34"
              stroke={`url(#${gChampagne})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* 8-Point Divine Champagne-Gold & Emerald Starburst Crown */}
            <path
              d="M60 17L66 44L89 29L74 52L101 60L74 68L89 91L66 76L60 103L54 76L31 91L46 68L19 60L46 52L31 29L54 44L60 17Z"
              fill={`url(#${gChampagne})`}
              fillOpacity="0.34"
              stroke={`url(#${gChampagne})`}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M60 33L66 53L85 60L66 67L60 87L54 67L35 60L54 53L60 33Z"
              fill="#F8FAFC"
              fillOpacity="0.92"
              stroke="#FEF08A"
              strokeWidth="1.35"
            />
            {/* Emerald-Aurora Core Heart + Solar-White Specular Spark */}
            <circle cx="60" cy="60" r="5" fill="#34D399" stroke="#FEF08A" strokeWidth="1.6" />
            <circle cx="60" cy="60" r="2" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // TIER VI: CELESTIAL — Deep Cosmic Sapphire & Ice-Diamond (pure sapphire/cyan, zero indigo/pink)
  if (key === 'celestial') {
    const gSapphire = `${uid}-c-sapphire`;
    const gIce = `${uid}-c-ice`;
    const gCoreBg = `${uid}-c-bg`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gSapphire} x1="15" y1="15" x2="105" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="45%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
          <linearGradient id={gIce} x1="15" y1="45" x2="105" y2="75" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#BAE6FD" />
            <stop offset="50%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>
          <radialGradient id={gCoreBg} cx="50%" cy="42%" r="55%">
            <stop offset="0%" stopColor="#0C2A4D" />
            <stop offset="70%" stopColor="#071529" />
            <stop offset="100%" stopColor="#040B16" />
          </radialGradient>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <circle cx="60" cy="60" r="51" stroke={`url(#${gSapphire})`} strokeWidth="1.6" strokeDasharray="12 5" opacity="0.88" className={orbitSlowClass} style={{transformOrigin: '60px 60px'}} />
            <circle cx="60" cy="60" r="43" stroke="#0284C7" strokeWidth="1.2" opacity="0.72" />
            <path d="M60 6L62 12H58L60 6ZM60 114L62 108H58L60 114Z" fill="#E0F2FE" />
            <circle cx="10" cy="60" r="2" fill="#38BDF8" />
            <circle cx="110" cy="60" r="2" fill="#38BDF8" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            <circle cx="60" cy="60" r="35" fill={`url(#${gCoreBg})`} stroke="#38BDF8" strokeOpacity="0.35" strokeWidth="1" />
            <path
              d="M14 48L40 46L33 58L41 66L28 74L43 72L35 60L20 58L14 48Z"
              fill={`url(#${gIce})`}
              fillOpacity="0.46"
              stroke={`url(#${gSapphire})`}
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
            <path
              d="M106 48L80 46L87 58L79 66L92 74L77 72L85 60L100 58L106 48Z"
              fill={`url(#${gIce})`}
              fillOpacity="0.46"
              stroke={`url(#${gSapphire})`}
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Hexagonal Ice-Diamond Sapphire Medallion */}
            <polygon
              points="60,21 93,40.5 93,79.5 60,99 27,79.5 27,40.5"
              fill={`url(#${gSapphire})`}
              fillOpacity="0.22"
              stroke={`url(#${gSapphire})`}
              strokeWidth="2.1"
            />
            <polygon
              points="60,29 86,44.5 86,75.5 60,91 34,75.5 34,44.5"
              stroke="#7DD3FC"
              strokeOpacity="0.48"
              strokeWidth="1"
            />
            <path
              d="M60 31L66.5 51L86 60L66.5 69L60 89L53.5 69L34 60L53.5 51L60 31Z"
              fill="#E0F2FE"
              fillOpacity="0.9"
              stroke="#0284C7"
              strokeWidth="1.35"
            />
            <circle cx="60" cy="60" r="4.2" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.2" />
          </g>
        )}
      </svg>
    );
  }

  // TIER V: ECLIPSE — Cosmic Ultraviolet & Obsidian Corona
  if (key === 'eclipse') {
    const gViolet = `${uid}-e-violet`;
    const gCorona = `${uid}-e-corona`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gViolet} x1="15" y1="15" x2="105" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F3E8FF" />
            <stop offset="48%" stopColor="#C084FC" />
            <stop offset="100%" stopColor="#5B21B6" />
          </linearGradient>
          <linearGradient id={gCorona} x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E9D5FF" />
            <stop offset="50%" stopColor="#A855F7" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            <circle cx="60" cy="60" r="51" stroke={`url(#${gViolet})`} strokeWidth="1.6" opacity="0.82" />
            <circle cx="60" cy="60" r="43.5" stroke={`url(#${gCorona})`} strokeWidth="1.3" strokeDasharray="16 6" opacity="0.85" />
            <circle cx="95" cy="25" r="2.7" fill="#F3E8FF" />
            <circle cx="25" cy="95" r="2.3" fill="#C084FC" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            <path
              d="M21 60C21 40 34 26 50 21C39 31 33 45 33 60C33 75 39 89 50 99C34 94 21 80 21 60Z"
              fill="#7C3AED"
              fillOpacity="0.4"
              stroke="#C084FC"
              strokeWidth="1.5"
            />
            <path
              d="M99 60C99 40 86 26 70 21C81 31 87 45 87 60C87 75 81 89 70 99C86 94 99 80 99 60Z"
              fill="#A855F7"
              fillOpacity="0.34"
              stroke="#E9D5FF"
              strokeWidth="1.5"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            <circle cx="60" cy="60" r="23" fill="#0D071B" stroke={`url(#${gViolet})`} strokeWidth="2.4" />
            <circle cx="60" cy="60" r="18" stroke="#A855F7" strokeOpacity="0.4" strokeWidth="1" />
            <path
              d="M68 41A20 20 0 1 0 79 69A16 16 0 0 1 68 41Z"
              fill={`url(#${gCorona})`}
              fillOpacity="0.9"
            />
            <circle cx="60" cy="60" r="5" fill="#1E1038" stroke="#F3E8FF" strokeWidth="1.5" />
          </g>
        )}
      </svg>
    );
  }

  // TIER IV: NOVA — Crimson-Magenta Supernova
  if (key === 'nova') {
    const gCrimson = `${uid}-n-crimson`;
    const gFlare = `${uid}-n-flare`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gCrimson} x1="16" y1="16" x2="104" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE4E6" />
            <stop offset="40%" stopColor="#FB7185" />
            <stop offset="75%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
          <radialGradient id={gFlare} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#4C0519" />
            <stop offset="100%" stopColor="#09070D" />
          </radialGradient>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            <circle cx="60" cy="60" r="50" stroke={`url(#${gCrimson})`} strokeWidth="1.55" strokeDasharray="6 5" opacity="0.88" />
            <circle cx="60" cy="60" r="43" stroke="#E11D48" strokeOpacity="0.45" strokeWidth="1" />
            <circle cx="60" cy="10" r="2.4" fill="#FFE4E6" />
            <circle cx="110" cy="60" r="2.4" fill="#EC4899" />
            <circle cx="60" cy="110" r="2.4" fill="#FB7185" />
            <circle cx="10" cy="60" r="2.4" fill="#FFE4E6" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            <circle cx="60" cy="60" r="35" fill={`url(#${gFlare})`} stroke="#F43F5E" strokeOpacity="0.35" strokeWidth="1" />
            <path
              d="M22 37L44 47L36 60L44 73L22 83L31 60L22 37Z"
              fill="#E11D48"
              fillOpacity="0.42"
              stroke="#FDA4AF"
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
            <path
              d="M98 37L76 47L84 60L76 73L98 83L89 60L98 37Z"
              fill="#EC4899"
              fillOpacity="0.42"
              stroke="#F9A8D4"
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            <path
              d="M60 17L66.5 46.5L90 30L73.5 53.5L103 60L73.5 66.5L90 90L66.5 73.5L60 103L53.5 73.5L30 90L46.5 66.5L17 60L46.5 53.5L30 30L53.5 46.5L60 17Z"
              fill={`url(#${gCrimson})`}
              fillOpacity="0.38"
              stroke={`url(#${gCrimson})`}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="60" r="8.5" fill="#FDA4AF" stroke="#E11D48" strokeWidth="2.1" />
            <circle cx="60" cy="60" r="3.4" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // TIER III: FLAME — Liquid Copper-Gold
  if (key === 'flame') {
    const gCopper = `${uid}-f-copper`;
    const gGoldRim = `${uid}-f-rim`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gCopper} x1="20" y1="16" x2="100" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#9A3412" />
          </linearGradient>
          <linearGradient id={gGoldRim} x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="55%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <circle cx="60" cy="60" r="47" stroke={`url(#${gCopper})`} strokeOpacity="0.45" strokeWidth="1" strokeDasharray="6 4" />
            <path
              d="M27 92C15 78 14 54 25 36C33 23 46 16 60 15C74 16 87 23 95 36C106 54 105 78 93 92"
              stroke={`url(#${gGoldRim})`}
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path d="M38 101H82" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            <path
              d="M25 79C21 64 27 49 39 42C35 55 37 66 45 75L25 79Z"
              fill="#EA580C"
              fillOpacity="0.5"
              stroke="#FB923C"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M95 79C99 64 93 49 81 42C85 55 83 66 75 75L95 79Z"
              fill="#EA580C"
              fillOpacity="0.5"
              stroke="#FB923C"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            <path
              d="M60 20C68 38 79 49 78 67C77 82 69 91 60 95C51 91 43 82 42 67C41 49 52 38 60 20Z"
              fill={`url(#${gCopper})`}
              fillOpacity="0.58"
              stroke="#FDE047"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M60 40C65 51 70 59 69 71C68 80 64 85 60 87C56 85 52 80 51 71C50 59 55 51 60 40Z"
              fill="#FEF08A"
            />
            <circle cx="60" cy="68" r="3" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // TIER II: EMBER — Molten Bronze & Forged Amber
  if (key === 'ember') {
    const gBronze = `${uid}-em-bronze`;
    const gAmberBg = `${uid}-em-bg`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gBronze} x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF3C7" />
            <stop offset="45%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
          <radialGradient id={gAmberBg} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#2A1205" />
            <stop offset="100%" stopColor="#090707" />
          </radialGradient>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <circle cx="60" cy="60" r="46" stroke={`url(#${gBronze})`} strokeWidth="1.6" opacity="0.82" />
            <circle cx="60" cy="60" r="40" stroke="#D97706" strokeWidth="1" strokeDasharray="4 4" opacity="0.62" />
            <circle cx="60" cy="14" r="2" fill="#FDE68A" />
            <circle cx="60" cy="106" r="2" fill="#FB923C" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            <circle cx="60" cy="60" r="33" fill={`url(#${gAmberBg})`} />
            <path
              d="M21 47L44 60L21 73L33 60L21 47Z"
              fill="#FB923C"
              fillOpacity="0.46"
              stroke={`url(#${gBronze})`}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M99 47L76 60L99 73L87 60L99 47Z"
              fill="#FB923C"
              fillOpacity="0.46"
              stroke={`url(#${gBronze})`}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            <path
              d="M60 30L77 59L60 90L43 59L60 30Z"
              fill={`url(#${gBronze})`}
              fillOpacity="0.6"
              stroke="#FDE68A"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path d="M60 44L68 60L60 76L52 60L60 44Z" fill="#FEF3C7" />
            <circle cx="60" cy="60" r="2.8" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // TIER I: SPARK — Smoked Quartz & Champagne-Silver Medallion
  const gQuartz = `${uid}-sp-quartz`;
  const gQuartzBg = `${uid}-sp-bg`;
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gQuartz} x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="50%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <radialGradient id={gQuartzBg} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#090D16" />
        </radialGradient>
      </defs>

      {showOuter && (
        <g className={outerRingClassName}>
          <circle cx="60" cy="60" r="45.5" stroke={`url(#${gQuartz})`} strokeWidth="1.5" opacity="0.88" />
          <circle cx="60" cy="60" r="39.5" stroke="#94A3B8" strokeWidth="0.95" strokeDasharray="3 4" opacity="0.6" />
          <path d="M60 10V19M60 101V110M10 60H19M101 60H110" stroke="#F1F5F9" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}

      {showWings && (
        <g className={wingsClassName}>
          <circle cx="60" cy="60" r="33" fill={`url(#${gQuartzBg})`} />
          <path d="M27 60L42 54V66L27 60Z" fill="#CBD5E1" fillOpacity="0.28" stroke="#E2E8F0" strokeWidth="1.15" strokeLinejoin="round" />
          <path d="M93 60L78 54V66L93 60Z" fill="#CBD5E1" fillOpacity="0.28" stroke="#E2E8F0" strokeWidth="1.15" strokeLinejoin="round" />
        </g>
      )}

      {showCore && (
        <g className={coreSigilClassName}>
          <path
            d="M60 27L69.5 50.5L93 60L69.5 69.5L60 93L50.5 69.5L27 60L50.5 50.5L60 27Z"
            fill={`url(#${gQuartz})`}
            fillOpacity="0.4"
            stroke="#F8FAFC"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M60 44L64.5 55.5L76 60L64.5 64.5L60 76L55.5 64.5L44 60L55.5 55.5L60 44Z" fill="#E2E8F0" fillOpacity="0.85" />
          <circle cx="60" cy="60" r="3.2" fill="#FFFFFF" />
        </g>
      )}
    </svg>
  );
};
