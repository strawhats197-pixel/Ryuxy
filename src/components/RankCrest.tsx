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

  if (key === 'monarch') {
    const gGold = `${uid}-m-gold`;
    const gRuby = `${uid}-m-ruby`;
    const gBlade = `${uid}-m-blade`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gGold} x1="15" y1="15" x2="105" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="48%" stopColor="#F5C451" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={gRuby} x1="60" y1="22" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="50%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
          <linearGradient id={gBlade} x1="60" y1="8" x2="60" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#F5C451" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            <circle cx="60" cy="60" r="52" stroke={`url(#${gGold})`} strokeWidth="1.8" strokeDasharray="10 4 2 4" opacity="0.92" />
            <circle cx="60" cy="60" r="45" stroke={`url(#${gRuby})`} strokeWidth="1.2" opacity="0.68" />
            <path d="M60 4L62.5 11H57.5L60 4ZM60 116L62.5 109H57.5L60 116ZM4 60L11 57.5V62.5L4 60ZM116 60L109 57.5V62.5L116 60Z" fill="#FEF08A" />
            <circle cx="22" cy="22" r="2.2" fill="#FB7185" />
            <circle cx="98" cy="22" r="2.2" fill="#FB7185" />
            <circle cx="22" cy="98" r="2.2" fill="#F5C451" />
            <circle cx="98" cy="98" r="2.2" fill="#F5C451" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} style={{transformOrigin: '60px 60px'}}>
            <path
              d="M18 46L34 54L22 65L37 68L29 79L44 76L36 60L26 42L18 46Z"
              fill={`url(#${gRuby})`}
              fillOpacity="0.55"
              stroke={`url(#${gGold})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M102 46L86 54L98 65L83 68L91 79L76 76L84 60L94 42L102 46Z"
              fill={`url(#${gRuby})`}
              fillOpacity="0.55"
              stroke={`url(#${gGold})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Vertical Sovereign Celestial Blade piercing the crown */}
            <path
              d="M60 14L64.5 34L62.2 88L60 105L57.8 88L55.5 34L60 14Z"
              fill={`url(#${gBlade})`}
              stroke="#B45309"
              strokeWidth="0.9"
            />
            {/* Multi-spired Imperial Sovereign Crown */}
            <path
              d="M27 78L31 44L44 58L52 34L60 52L68 34L76 58L89 44L93 78H27Z"
              fill={`url(#${gRuby})`}
              fillOpacity="0.88"
              stroke={`url(#${gGold})`}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M31 84H89" stroke={`url(#${gGold})`} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M40 78L45 58L60 68L75 58L80 78" stroke="#FEF08A" strokeWidth="1.1" opacity="0.65" />
            <circle cx="31" cy="40" r="2.6" fill="#FB7185" stroke="#FEF08A" strokeWidth="1" />
            <circle cx="52" cy="30" r="2.6" fill="#FEF08A" />
            <circle cx="68" cy="30" r="2.6" fill="#FEF08A" />
            <circle cx="89" cy="40" r="2.6" fill="#FB7185" stroke="#FEF08A" strokeWidth="1" />
            <path d="M60 57L65 65L60 73L55 65L60 57Z" fill="#FEF08A" />
          </g>
        )}
      </svg>
    );
  }

  if (key === 'sentinel') {
    const gCyan = `${uid}-s-cyan`;
    const gViolet = `${uid}-s-violet`;
    const gAegis = `${uid}-s-aegis`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gCyan} x1="16" y1="16" x2="104" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="45%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
          <linearGradient id={gViolet} x1="60" y1="18" x2="60" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#312E81" />
          </linearGradient>
          <linearGradient id={gAegis} x1="60" y1="24" x2="60" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E1B4B" />
            <stop offset="65%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#312E81" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            <circle cx="60" cy="60" r="51" stroke={`url(#${gCyan})`} strokeWidth="1.6" strokeDasharray="16 6" opacity="0.88" />
            <polygon
              points="60,12 94,26 108,60 94,94 60,108 26,94 12,60 26,26"
              stroke="#818CF8"
              strokeWidth="1.1"
              opacity="0.55"
            />
            <circle cx="60" cy="9" r="2.2" fill="#22D3EE" />
            <circle cx="60" cy="111" r="2.2" fill="#818CF8" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} style={{transformOrigin: '60px 60px'}}>
            {/* Forged Cyber-Astral Aegis Wings */}
            <path
              d="M14 40L37 46L33 56L19 52L34 64L23 66L37 76L44 68V42L24 32L14 40Z"
              fill={`url(#${gViolet})`}
              fillOpacity="0.65"
              stroke={`url(#${gCyan})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M106 40L83 46L87 56L101 52L86 64L97 66L83 76L76 68V42L96 32L106 40Z"
              fill={`url(#${gViolet})`}
              fillOpacity="0.65"
              stroke={`url(#${gCyan})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Forged Aegis Shield */}
            <path
              d="M60 22L87 33V58C87 77 75 91 60 98C45 91 33 77 33 58V33L60 22Z"
              fill={`url(#${gAegis})`}
              stroke={`url(#${gCyan})`}
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path
              d="M60 29L80 37V57C80 72 71 83 60 89C49 83 40 72 40 57V37L60 29Z"
              stroke="#818CF8"
              strokeWidth="1.2"
              opacity="0.7"
            />
            {/* Engraved Star-Core Prism */}
            <path
              d="M60 39L66 53L79 58L66 63L60 77L54 63L41 58L54 53L60 39Z"
              fill={`url(#${gCyan})`}
              fillOpacity="0.92"
              stroke="#E0F2FE"
              strokeWidth="1.1"
            />
            <circle cx="60" cy="58" r="3.4" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  if (key === 'transcendent') {
    const gAurora = `${uid}-t-aurora`;
    const gGold = `${uid}-t-gold`;
    const gFiligree = `${uid}-t-filigree`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gAurora} x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="35%" stopColor="#38BDF8" />
            <stop offset="70%" stopColor="#F472B6" />
            <stop offset="100%" stopColor="#FEF08A" />
          </linearGradient>
          <linearGradient id={gGold} x1="60" y1="18" x2="60" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="60%" stopColor="#F472B6" />
            <stop offset="100%" stopColor="#818CF8" />
          </linearGradient>
          <linearGradient id={gFiligree} x1="20" y1="40" x2="100" y2="80" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#C084FC" />
            <stop offset="100%" stopColor="#F472B6" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <g className={orbitSlowClass} style={{transformOrigin: '60px 60px'}}>
              <circle cx="60" cy="60" r="53" stroke={`url(#${gAurora})`} strokeWidth="1.6" strokeDasharray="8 4 2 4" opacity="0.92" />
              <circle cx="60" cy="7" r="2.2" fill="#38BDF8" />
              <circle cx="113" cy="60" r="2.2" fill="#F472B6" />
              <circle cx="60" cy="113" r="2.2" fill="#FEF08A" />
              <circle cx="7" cy="60" r="2.2" fill="#F8FAFC" />
            </g>
            <g className={orbitReverseClass} style={{transformOrigin: '60px 60px'}}>
              <circle cx="60" cy="60" r="44" stroke={`url(#${gGold})`} strokeWidth="1.15" strokeDasharray="3 5" opacity="0.78" />
              <path d="M29 29L33 33M91 29L87 33M29 91L33 87M91 91L87 87" stroke="#FEF08A" strokeWidth="1.4" strokeLinecap="round" />
            </g>
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} style={{transformOrigin: '60px 60px'}}>
            {/* Filigree Celestial Aurora Wings */}
            <path
              d="M15 56C22 40 34 34 45 38L36 52L46 58L34 68L44 77C31 80 20 71 15 56Z"
              fill={`url(#${gFiligree})`}
              fillOpacity="0.28"
              stroke={`url(#${gAurora})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M105 56C98 40 86 34 75 38L84 52L74 58L86 68L76 77C89 80 100 71 105 56Z"
              fill={`url(#${gFiligree})`}
              fillOpacity="0.28"
              stroke={`url(#${gAurora})`}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* 7-Pointed Celestial Diamond Starburst Crown */}
            <path
              d="M60 18L66 43L89 29L74 52L99 61L73 68L82 94L60 76L38 94L47 68L21 61L46 52L31 29L54 43L60 18Z"
              fill={`url(#${gAurora})`}
              fillOpacity="0.34"
              stroke={`url(#${gAurora})`}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M60 35L66 53L83 59L66 65L60 83L54 65L37 59L54 53L60 35Z"
              fill="#F8FAFC"
              fillOpacity="0.88"
              stroke="#FEF08A"
              strokeWidth="1.2"
            />
            <circle cx="60" cy="59" r="4" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.5" />
          </g>
        )}
      </svg>
    );
  }

  if (key === 'celestial') {
    const gCyan = `${uid}-c-cyan`;
    const gWing = `${uid}-c-wing`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gCyan} x1="15" y1="15" x2="105" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="48%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
          <linearGradient id={gWing} x1="15" y1="45" x2="105" y2="75" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="100%" stopColor="#818CF8" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <circle cx="60" cy="60" r="50" stroke={`url(#${gCyan})`} strokeWidth="1.5" strokeDasharray="12 5" opacity="0.82" className={orbitSlowClass} style={{transformOrigin: '60px 60px'}} />
            <circle cx="60" cy="60" r="42" stroke="#818CF8" strokeWidth="1.1" opacity="0.58" />
            <circle cx="60" cy="10" r="2.2" fill="#E0F2FE" />
            <circle cx="60" cy="110" r="2.2" fill="#38BDF8" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            <path
              d="M14 48L40 46L33 58L41 66L28 74L43 72L35 60L20 58L14 48Z"
              fill={`url(#${gWing})`}
              fillOpacity="0.4"
              stroke={`url(#${gCyan})`}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M106 48L80 46L87 58L79 66L92 74L77 72L85 60L100 58L106 48Z"
              fill={`url(#${gWing})`}
              fillOpacity="0.4"
              stroke={`url(#${gCyan})`}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Hexagonal Sapphire Prism Star */}
            <polygon
              points="60,22 92,41 92,79 60,98 28,79 28,41"
              fill={`url(#${gCyan})`}
              fillOpacity="0.22"
              stroke={`url(#${gCyan})`}
              strokeWidth="2"
            />
            <path
              d="M60 31L66 51L86 60L66 69L60 89L54 69L34 60L54 51L60 31Z"
              fill="#E0F2FE"
              fillOpacity="0.88"
              stroke="#38BDF8"
              strokeWidth="1.4"
            />
            <circle cx="60" cy="60" r="3.6" fill="#38BDF8" />
          </g>
        )}
      </svg>
    );
  }

  if (key === 'eclipse') {
    const gViolet = `${uid}-e-violet`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gViolet} x1="15" y1="15" x2="105" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E9D5FF" />
            <stop offset="48%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#312E81" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            <circle cx="60" cy="60" r="50" stroke={`url(#${gViolet})`} strokeWidth="1.6" opacity="0.72" />
            <circle cx="60" cy="60" r="43" stroke="#C084FC" strokeWidth="1.2" strokeDasharray="18 8" opacity="0.75" />
            <circle cx="95" cy="25" r="2.6" fill="#E9D5FF" />
            <circle cx="25" cy="95" r="2" fill="#8B5CF6" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            <path
              d="M22 60C22 41 34 27 50 22C39 32 34 45 34 60C34 75 39 88 50 98C34 93 22 79 22 60Z"
              fill="#8B5CF6"
              fillOpacity="0.34"
              stroke="#C084FC"
              strokeWidth="1.4"
            />
            <path
              d="M98 60C98 41 86 27 70 22C81 32 86 45 86 60C86 75 81 88 70 98C86 93 98 79 98 60Z"
              fill="#6366F1"
              fillOpacity="0.28"
              stroke="#818CF8"
              strokeWidth="1.4"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            <circle cx="60" cy="60" r="21" fill="#0F0A1E" stroke={`url(#${gViolet})`} strokeWidth="2.4" />
            <path
              d="M68 41A20 20 0 1 0 79 69A16 16 0 0 1 68 41Z"
              fill="#C084FC"
              fillOpacity="0.85"
            />
            <circle cx="60" cy="60" r="5" fill="#1E1B4B" stroke="#E9D5FF" strokeWidth="1.4" />
          </g>
        )}
      </svg>
    );
  }

  if (key === 'nova') {
    const gCrimson = `${uid}-n-crimson`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gCrimson} x1="16" y1="16" x2="104" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="45%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#EC4899" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            <circle cx="60" cy="60" r="49" stroke={`url(#${gCrimson})`} strokeWidth="1.5" strokeDasharray="4 6" opacity="0.82" />
            <circle cx="60" cy="11" r="2" fill="#FDA4AF" />
            <circle cx="109" cy="60" r="2" fill="#EC4899" />
            <circle cx="60" cy="109" r="2" fill="#E11D48" />
            <circle cx="11" cy="60" r="2" fill="#FDA4AF" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            <path
              d="M24 38L44 48L36 60L44 72L24 82L32 60L24 38Z"
              fill="#E11D48"
              fillOpacity="0.34"
              stroke="#FB7185"
              strokeWidth="1.4"
            />
            <path
              d="M96 38L76 48L84 60L76 72L96 82L88 60L96 38Z"
              fill="#EC4899"
              fillOpacity="0.34"
              stroke="#F472B6"
              strokeWidth="1.4"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* 8-Point Razor Supernova Starburst */}
            <path
              d="M60 18L66 47L90 30L73 54L102 60L73 66L90 90L66 73L60 102L54 73L30 90L47 66L18 60L47 54L30 30L54 47L60 18Z"
              fill={`url(#${gCrimson})`}
              fillOpacity="0.35"
              stroke={`url(#${gCrimson})`}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="60" r="8" fill="#FDA4AF" stroke="#E11D48" strokeWidth="2" />
            <circle cx="60" cy="60" r="3" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  if (key === 'flame') {
    const gCopper = `${uid}-f-copper`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gCopper} x1="20" y1="16" x2="100" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="48%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#9A3412" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <path
              d="M28 92C16 78 14 54 25 36C33 23 46 16 60 15C74 16 87 23 95 36C106 54 104 78 92 92"
              stroke={`url(#${gCopper})`}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path d="M40 101H80" stroke="#FBBF24" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            <path
              d="M27 78C23 64 29 50 40 43C36 55 38 66 46 74L27 78Z"
              fill="#EA580C"
              fillOpacity="0.45"
              stroke="#FB923C"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M93 78C97 64 91 50 80 43C84 55 82 66 74 74L93 78Z"
              fill="#EA580C"
              fillOpacity="0.45"
              stroke="#FB923C"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Triple-tiered rising solar flame blades */}
            <path
              d="M60 22C67 39 78 49 77 67C76 81 69 90 60 94C51 90 44 81 43 67C42 49 53 39 60 22Z"
              fill={`url(#${gCopper})`}
              fillOpacity="0.52"
              stroke="#FDE047"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M60 44C64 54 69 61 68 71C67 79 64 84 60 86C56 84 53 79 52 71C51 61 56 54 60 44Z"
              fill="#FEF08A"
            />
          </g>
        )}
      </svg>
    );
  }

  if (key === 'ember') {
    const gBronze = `${uid}-em-bronze`;
    return (
      <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
        <defs>
          <linearGradient id={gBronze} x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="50%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <circle cx="60" cy="60" r="44" stroke={`url(#${gBronze})`} strokeWidth="1.5" opacity="0.72" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName}>
            {/* Twin forged bronze chevron wings */}
            <path
              d="M23 48L44 60L23 72L34 60L23 48Z"
              fill="#FB923C"
              fillOpacity="0.4"
              stroke={`url(#${gBronze})`}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M97 48L76 60L97 72L86 60L97 48Z"
              fill="#FB923C"
              fillOpacity="0.4"
              stroke={`url(#${gBronze})`}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Glowing ember core gem */}
            <path
              d="M60 32L76 58L60 88L44 58L60 32Z"
              fill={`url(#${gBronze})`}
              fillOpacity="0.55"
              stroke="#FDE68A"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M60 46L67 60L60 74L53 60L60 46Z" fill="#FEF3C7" />
          </g>
        )}
      </svg>
    );
  }

  // Tier I: Spark (Smoked Quartz) — 4-point diamond shard suspended inside a hairline quartz compass ring
  const gQuartz = `${uid}-sp-quartz`;
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gQuartz} x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="55%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#FDA4AF" />
        </linearGradient>
      </defs>

      {showOuter && (
        <g className={outerRingClassName}>
          <circle cx="60" cy="60" r="44" stroke={`url(#${gQuartz})`} strokeWidth="1.35" opacity="0.82" />
          <path d="M60 12V20M60 100V108M12 60H20M100 60H108" stroke="#E2E8F0" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      )}

      {showWings && (
        <g className={wingsClassName}>
          <path d="M32 60H44M76 60H88" stroke="#FDA4AF" strokeWidth="1.2" opacity="0.7" strokeLinecap="round" />
        </g>
      )}

      {showCore && (
        <g className={coreSigilClassName}>
          {/* 4-point diamond shard */}
          <path
            d="M60 28L69 51L92 60L69 69L60 92L51 69L28 60L51 51L60 28Z"
            fill={`url(#${gQuartz})`}
            fillOpacity="0.34"
            stroke="#F1F5F9"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="60" r="3" fill="#FDA4AF" />
        </g>
      )}
    </svg>
  );
};
