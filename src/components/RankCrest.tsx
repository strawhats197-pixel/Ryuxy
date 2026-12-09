import React, {useId, useState} from 'react';
import {
  CREST_THEME_PALETTES,
  RankCrestKey,
  getCrestImagePath,
  normalizeRankCrestKey,
} from '../services/crestEmblems';

export type {RankCrestKey};
export {normalizeRankCrestKey};

export interface RankCrestProps {
  rank: string;
  className?: string;
  style?: React.CSSProperties;
  animated?: boolean;
  /** 'medallion' renders full circular bezel + p-1.5 padding; 'micro' uses minimal padding for 12-20px pills */
  sizeVariant?: 'medallion' | 'micro';
  /** Render full emblem or isolate a modular layer for assembly ceremonies */
  layer?: 'all' | 'outerRing' | 'wings' | 'coreSigil';
  /** Override class names per modular layer inside an assembled crest */
  outerRingClassName?: string;
  wingsClassName?: string;
  coreSigilClassName?: string;
}

function sparklePath(cx: number, cy: number, r: number): string {
  const ir = r * 0.26;
  return `M${cx} ${cy - r}L${cx + ir} ${cy - ir}L${cx + r} ${cy}L${cx + ir} ${cy + ir}L${cx} ${cy + r}L${cx - ir} ${cy + ir}L${cx - r} ${cy}L${cx - ir} ${cy - ir}Z`;
}

export const RankCrest: React.FC<RankCrestProps> = ({
  rank,
  className = 'w-12 h-12',
  style,
  animated = true,
  sizeVariant = 'medallion',
  layer = 'all',
  outerRingClassName = '',
  wingsClassName = '',
  coreSigilClassName = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = normalizeRankCrestKey(rank);
  const palette = CREST_THEME_PALETTES[key];
  const imgSrc = getCrestImagePath(key);
  const imgFailed = failedKey === key;
  const isTransparentSovereign = key === 'monarch' || key === 'sentinel';
  const sovereignDropShadow =
    key === 'monarch'
      ? 'drop-shadow(0 0 18px rgba(251,191,36,0.42)) drop-shadow(0 0 36px rgba(244,63,94,0.25))'
      : key === 'sentinel'
      ? 'drop-shadow(0 0 18px rgba(45,212,191,0.42)) drop-shadow(0 0 36px rgba(139,92,246,0.25))'
      : undefined;

  if (layer === 'all' && !imgFailed) {
    const isMicro = sizeVariant === 'micro';
    const imgGlowStyle =
      isTransparentSovereign && !isMicro && sovereignDropShadow
        ? {filter: sovereignDropShadow}
        : undefined;

    if (!animated) {
      return (
        <div
          aria-hidden="true"
          className={`relative inline-flex items-center justify-center overflow-visible bg-transparent select-none pointer-events-none ${className}`}
          style={isTransparentSovereign ? style : {mixBlendMode: 'lighten', ...style}}
        >
          <img
            src={imgSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            loading="eager"
            decoding="sync"
            referrerPolicy="no-referrer"
            onError={() => setFailedKey(key)}
            style={imgGlowStyle}
            className={`w-full h-full object-contain p-0 select-none pointer-events-none ${
              isTransparentSovereign ? '' : 'mix-blend-lighten'
            }`}
          />
        </div>
      );
    }

    return (
      <div
        aria-hidden="true"
        className={`relative inline-flex items-center justify-center overflow-visible bg-transparent select-none pointer-events-none ${className}`}
        style={isTransparentSovereign ? style : {mixBlendMode: 'lighten', ...style}}
      >
        <img
          src={imgSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          loading="eager"
          decoding="sync"
          referrerPolicy="no-referrer"
          onError={() => setFailedKey(key)}
          style={imgGlowStyle}
          className={`w-full h-full object-contain p-0 select-none pointer-events-none ${
            isTransparentSovereign ? '' : 'mix-blend-lighten'
          }`}
        />
        {!isMicro && (
          <div
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden pointer-events-none"
            style={
              isTransparentSovereign
                ? {
                    mixBlendMode: 'overlay',
                    WebkitMaskImage: `url(${imgSrc})`,
                    maskImage: `url(${imgSrc})`,
                    WebkitMaskSize: 'contain',
                    maskSize: 'contain',
                    WebkitMaskPosition: 'center',
                    maskPosition: 'center',
                    WebkitMaskRepeat: 'no-repeat',
                    maskRepeat: 'no-repeat',
                  }
                : {mixBlendMode: 'overlay'}
            }
          >
            <div
              className="rx-crest-foil-sweep-5s absolute -inset-y-4 -left-2/3 w-1/2 pointer-events-none"
              style={{
                background: `linear-gradient(105deg, transparent 0%, ${palette.sweepTint} 44%, rgba(255,255,255,0.85) 52%, ${palette.sweepTint} 60%, transparent 100%)`,
              }}
            />
          </div>
        )}
      </div>
    );
  }

  const showOuter = layer === 'all' || layer === 'outerRing';
  const showWings = layer === 'all' || layer === 'wings';
  const showCore = layer === 'all' || layer === 'coreSigil';

  const orbitSlowClass = animated ? 'rx-crest-orbit-slow' : '';
  const orbitReverseClass = animated ? 'rx-crest-orbit-reverse' : '';
  const pulseClass = animated ? 'rx-crest-core-pulse' : '';
  const sheenClass = animated ? 'rx-crest-sheen' : '';

  // =========================================================================
  // APEX ROLE: MONARCH — Heavy 24k Solid Gold & Imperial Crimson-Enamel Sovereign Regalia
  // =========================================================================
  if (key === 'monarch') {
    const gGoldHi = `${uid}-m-gold-hi`;
    const gGoldMid = `${uid}-m-gold-mid`;
    const gGoldSh = `${uid}-m-gold-sh`;
    const gRubyHi = `${uid}-m-ruby-hi`;
    const gRubySh = `${uid}-m-ruby-sh`;
    const gObs = `${uid}-m-obs`;
    const gSheen = `${uid}-m-sheen`;
    const cShield = `${uid}-m-clip`;
    const fDepth = `${uid}-m-depth`;

    return (
      <svg viewBox="0 0 120 120" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={gGoldHi} x1="12" y1="8" x2="96" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="28%" stopColor="#FDE047" />
            <stop offset="68%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={gGoldMid} x1="60" y1="10" x2="60" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
          <linearGradient id={gGoldSh} x1="102" y1="18" x2="18" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D97706" />
            <stop offset="55%" stopColor="#92400E" />
            <stop offset="100%" stopColor="#3B1404" />
          </linearGradient>
          <linearGradient id={gRubyHi} x1="25" y1="22" x2="90" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="42%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
          <linearGradient id={gRubySh} x1="90" y1="28" x2="25" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9F1239" />
            <stop offset="60%" stopColor="#4C0519" />
            <stop offset="100%" stopColor="#1E020B" />
          </linearGradient>
          <linearGradient id={gObs} x1="30" y1="20" x2="90" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E0912" />
            <stop offset="52%" stopColor="#0E0A12" />
            <stop offset="100%" stopColor="#05060A" />
          </linearGradient>
          <linearGradient id={gSheen} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="45%" stopColor="#FFFBEB" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id={cShield}>
            <path d="M60 21L87 35V64C87 82 75 95 60 103C45 95 33 82 33 64V35L60 21Z" />
          </clipPath>
          <filter id={fDepth} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.8" floodColor="#000000" floodOpacity="0.72" />
            <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#F59E0B" floodOpacity="0.32" />
          </filter>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Solid Cast-Gold Beveled Imperial Halo Arcs */}
            <path
              d="M60 4A56 56 0 0 1 112 40L106 43A50 50 0 0 0 60 10Z"
              fill={`url(#${gGoldHi})`}
              stroke="#451A03"
              strokeWidth="0.9"
            />
            <path
              d="M112 80A56 56 0 0 1 60 116V110A50 50 0 0 0 106 77Z"
              fill={`url(#${gGoldSh})`}
              stroke="#451A03"
              strokeWidth="0.9"
            />
            <path
              d="M60 116A56 56 0 0 1 8 80L14 77A50 50 0 0 0 60 110Z"
              fill={`url(#${gGoldSh})`}
              stroke="#451A03"
              strokeWidth="0.9"
            />
            <path
              d="M8 40A56 56 0 0 1 60 4V10A50 50 0 0 0 14 43Z"
              fill={`url(#${gGoldHi})`}
              stroke="#451A03"
              strokeWidth="0.9"
            />
            {/* Cardinal Solid Gold Rivet Studs */}
            <path d="M60 1L64 11H56L60 1Z" fill={`url(#${gGoldHi})`} stroke="#451A03" strokeWidth="0.8" />
            <path d="M60 119L64 109H56L60 119Z" fill={`url(#${gGoldSh})`} stroke="#451A03" strokeWidth="0.8" />
            <path d={sparklePath(18, 22, 4)} fill="#FEF08A" />
            <path d={sparklePath(102, 22, 4)} fill="#FEF08A" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* Twin Crossed Solid Gold & Ruby Royal Blades (3D Ridge Split) */}
            {/* Blade Left-Top -> Right-Bottom */}
            <polygon points="16,17 29,21 98,92 94,97 22,28" fill={`url(#${gGoldHi})`} stroke="#451A03" strokeWidth="0.85" />
            <polygon points="16,17 22,28 94,97 86,95 24,33" fill={`url(#${gGoldSh})`} stroke="#451A03" strokeWidth="0.85" />
            <circle cx="19" cy="20" r="3.4" fill={`url(#${gRubyHi})`} stroke={`url(#${gGoldHi})`} strokeWidth="1.2" />
            {/* Blade Right-Top -> Left-Bottom */}
            <polygon points="104,17 91,21 22,92 26,97 98,28" fill={`url(#${gGoldHi})`} stroke="#451A03" strokeWidth="0.85" />
            <polygon points="104,17 98,28 26,97 34,95 96,33" fill={`url(#${gGoldSh})`} stroke="#451A03" strokeWidth="0.85" />
            <circle cx="101" cy="20" r="3.4" fill={`url(#${gRubyHi})`} stroke={`url(#${gGoldHi})`} strokeWidth="1.2" />

            {/* Left Sculpted 3D Dragon Wing — Upper Gold Bevel + Lower Crimson-Enamel Shadow Pinions */}
            <path
              d="M2 36L28 40L15 26L39 36L45 56L41 81L21 82L31 70L10 70L24 58L6 54L21 46L2 36Z"
              fill={`url(#${gRubySh})`}
              stroke="#451A03"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M4 37L38 38L42 47L23 47L4 37Z" fill={`url(#${gGoldHi})`} stroke="#78350F" strokeWidth="0.8" strokeLinejoin="round" />
            <path d="M8 54L39 48L43 56L26 59L8 54Z" fill={`url(#${gRubyHi})`} />
            <path d="M12 69L42 58L41 68L25 72L12 69Z" fill={`url(#${gGoldMid})`} stroke="#78350F" strokeWidth="0.7" />
            <path d="M22 81L41 68L40 79L22 81Z" fill={`url(#${gGoldSh})`} />

            {/* Right Sculpted 3D Dragon Wing */}
            <path
              d="M118 36L92 40L105 26L81 36L75 56L79 81L99 82L89 70L110 70L96 58L114 54L99 46L118 36Z"
              fill={`url(#${gRubySh})`}
              stroke="#451A03"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M116 37L82 38L78 47L97 47L116 37Z" fill={`url(#${gGoldHi})`} stroke="#78350F" strokeWidth="0.8" strokeLinejoin="round" />
            <path d="M112 54L81 48L77 56L94 59L112 54Z" fill={`url(#${gRubyHi})`} />
            <path d="M108 69L78 58L79 68L95 72L108 69Z" fill={`url(#${gGoldSh})`} stroke="#78350F" strokeWidth="0.7" />
            <path d="M98 81L79 68L80 79L98 81Z" fill={`url(#${gGoldSh})`} />

            {/* Heavy Cast-Gold Outer Shield Bezel + Deep Obsidian-Enamel Plate */}
            <path
              d="M60 18L90 33V65C90 84 77 98 60 107C43 98 30 84 30 65V33L60 18Z"
              fill={`url(#${gGoldMid})`}
              stroke="#451A03"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Shield Left Bright Bevel + Right Shadow Bevel */}
            <path d="M60 18L30 33V65C30 84 43 98 60 107V18Z" fill={`url(#${gGoldHi})`} />
            <path d="M60 18L90 33V65C90 84 77 98 60 107V18Z" fill={`url(#${gGoldSh})`} />
            {/* Recessed Obsidian-Enamel Inlay */}
            <path
              d="M60 22L86 35.5V64C86 81 74.5 94 60 102C45.5 94 34 81 34 64V35.5L60 22Z"
              fill={`url(#${gObs})`}
              stroke="#451A03"
              strokeWidth="1.1"
            />
            {animated && (
              <g clipPath={`url(#${cShield})`}>
                <g transform="rotate(24 60 60)">
                  <rect
                    x="-36"
                    y="-10"
                    width="34"
                    height="140"
                    fill={`url(#${gSheen})`}
                    className={sheenClass}
                  />
                </g>
              </g>
            )}
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* Solid Sovereign Central Sword Spine */}
            <polygon points="60,8 64.5,30 60,111" fill={`url(#${gGoldSh})`} stroke="#451A03" strokeWidth="0.7" />
            <polygon points="60,8 55.5,30 60,111" fill={`url(#${gGoldHi})`} stroke="#451A03" strokeWidth="0.7" />

            {/* 5-Spire Sculpted 24k Solid Gold & Crimson-Enamel Crown */}
            {/* Gold outer shell bevel */}
            <path
              d="M25 78L28 38L42 54L49 27L60 45L71 27L78 54L92 38L95 78H25Z"
              fill={`url(#${gGoldMid})`}
              stroke="#451A03"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Solid Lit Left Gold Spires + Shaded Right Gold Spires */}
            <polygon points="28,38 42,54 37,77 25,77" fill={`url(#${gGoldHi})`} />
            <polygon points="49,27 60,45 53,77 42,54" fill={`url(#${gGoldHi})`} />
            <polygon points="71,27 78,54 67,77 60,45" fill={`url(#${gGoldSh})`} />
            <polygon points="92,38 95,77 83,77 78,54" fill={`url(#${gGoldSh})`} />
            {/* Deep Crimson-Enamel Crown Velvet Inlay */}
            <path
              d="M31 75L33 47L43 58L50 37L60 51L70 37L77 58L87 47L89 75H31Z"
              fill={`url(#${gRubyHi})`}
              stroke="#78350F"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            <polygon points="60,51 70,37 77,58 87,47 89,75 60,75" fill={`url(#${gRubySh})`} />

            {/* Heavy 24k Gold Beveled Crown Collar */}
            <rect x="25" y="77" width="70" height="8.5" rx="2.5" fill={`url(#${gGoldHi})`} stroke="#451A03" strokeWidth="1.15" />
            <rect x="27" y="81.5" width="66" height="3.5" rx="1" fill={`url(#${gGoldSh})`} />
            <line x1="28" y1="79" x2="92" y2="79" stroke="#FFFBEB" strokeWidth="1.1" />

            {/* Crown Spire Jewels (Blood-Rubies & White Diamonds) */}
            <circle cx="28" cy="36" r="3" fill={`url(#${gRubyHi})`} stroke={`url(#${gGoldHi})`} strokeWidth="1.2" />
            <circle cx="49" cy="25" r="3" fill="#FFFFFF" stroke={`url(#${gGoldHi})`} strokeWidth="1.2" />
            <circle cx="60" cy="17" r="3.6" fill={`url(#${gGoldHi})`} stroke="#9F1239" strokeWidth="1.2" />
            <circle cx="71" cy="25" r="3" fill="#FFFFFF" stroke={`url(#${gGoldHi})`} strokeWidth="1.2" />
            <circle cx="92" cy="36" r="3" fill={`url(#${gRubyHi})`} stroke={`url(#${gGoldHi})`} strokeWidth="1.2" />

            {/* Raised Heavy Gold Bezel & Faceted Blood-Ruby Centerpiece */}
            <path d="M60 51L70 64L60 77L50 64L60 51Z" fill={`url(#${gGoldHi})`} stroke="#451A03" strokeWidth="1.1" />
            <path d="M60 53.5L67.5 64L60 74.5L52.5 64L60 53.5Z" fill="#881337" />
            <polygon points="60,53.5 60,64 52.5,64" fill="#FB7185" />
            <polygon points="60,53.5 67.5,64 60,64" fill="#E11D48" />
            <polygon points="60,74.5 67.5,64 60,64" fill="#4C0519" />
            <polygon points="60,58.5 63.5,64 60,69.5 56.5,64" fill="#FFE4E6" />
            <circle cx="58.2" cy="61" r="1.4" fill="#FFFFFF" />
            <path d={sparklePath(60, 9, 4.6)} fill="#FFFBEB" />
          </g>
        )}
      </svg>
    );
  }

  // =========================================================================
  // ROLE GUARDIAN: SENTINEL — Solid Brushed-Platinum, Teal-Jade & Amethyst Aegis Shield
  // =========================================================================
  if (key === 'sentinel') {
    const gPlatHi = `${uid}-s-plat-hi`;
    const gPlatSh = `${uid}-s-plat-sh`;
    const gTealHi = `${uid}-s-teal-hi`;
    const gTealSh = `${uid}-s-teal-sh`;
    const gAmHi = `${uid}-s-am-hi`;
    const gAmSh = `${uid}-s-am-sh`;
    const gObs = `${uid}-s-obs`;
    const fDepth = `${uid}-s-depth`;

    return (
      <svg viewBox="0 0 120 120" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={gPlatHi} x1="16" y1="12" x2="96" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="35%" stopColor="#E2E8F0" />
            <stop offset="75%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id={gPlatSh} x1="95" y1="20" x2="25" y2="105" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#94A3B8" />
            <stop offset="55%" stopColor="#475569" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id={gTealHi} x1="20" y1="16" x2="96" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CCFBF1" />
            <stop offset="40%" stopColor="#2DD4BF" />
            <stop offset="100%" stopColor="#0F766E" />
          </linearGradient>
          <linearGradient id={gTealSh} x1="90" y1="26" x2="30" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#042F2E" />
          </linearGradient>
          <linearGradient id={gAmHi} x1="14" y1="22" x2="102" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EDE9FE" />
            <stop offset="45%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#4C1D95" />
          </linearGradient>
          <linearGradient id={gAmSh} x1="90" y1="25" x2="24" y2="95" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6D28D9" />
            <stop offset="100%" stopColor="#1E0845" />
          </linearGradient>
          <linearGradient id={gObs} x1="30" y1="20" x2="90" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="55%" stopColor="#0A141D" />
            <stop offset="100%" stopColor="#05080F" />
          </linearGradient>
          <filter id={fDepth} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.6" floodColor="#000000" floodOpacity="0.72" />
            <feDropShadow dx="0" dy="1" stdDeviation="1.4" floodColor="#2DD4BF" floodOpacity="0.28" />
          </filter>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            {/* Solid Cast-Platinum & Teal Segmented Bezel Arcs */}
            <path d="M60 5A55 55 0 0 1 112 42L107 44A49 49 0 0 0 60 11Z" fill={`url(#${gPlatHi})`} stroke="#0F172A" strokeWidth="0.9" />
            <path d="M112 78A55 55 0 0 1 60 115V109A49 49 0 0 0 107 76Z" fill={`url(#${gTealSh})`} stroke="#0F172A" strokeWidth="0.9" />
            <path d="M60 115A55 55 0 0 1 8 78L13 76A49 49 0 0 0 60 109Z" fill={`url(#${gPlatSh})`} stroke="#0F172A" strokeWidth="0.9" />
            <path d="M8 42A55 55 0 0 1 60 5V11A49 49 0 0 0 13 44Z" fill={`url(#${gTealHi})`} stroke="#0F172A" strokeWidth="0.9" />
            <path d={sparklePath(60, 5.5, 4.4)} fill="#5EEAD4" />
            <path d={sparklePath(60, 114.5, 4)} fill="#C084FC" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* Solid Twin-Seraph Winged Guardian Pinions (3D Faceted Amethyst + Platinum) */}
            <path
              d="M4 33L38 41L30 52L10 49L34 61L17 65L35 78L43 69V36L18 22L4 33Z"
              fill={`url(#${gAmSh})`}
              stroke="#0F172A"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            <polygon points="4,33 18,22 41,37 37,42" fill={`url(#${gPlatHi})`} stroke="#334155" strokeWidth="0.7" />
            <polygon points="10,49 38,42 32,52 10,49" fill={`url(#${gTealHi})`} />
            <polygon points="17,65 40,56 36,64 17,65" fill={`url(#${gAmHi})`} />
            <polygon points="24,72 41,66 35,78" fill={`url(#${gPlatSh})`} />

            <path
              d="M116 33L82 41L90 52L110 49L86 61L103 65L85 78L77 69V36L102 22L116 33Z"
              fill={`url(#${gAmSh})`}
              stroke="#0F172A"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            <polygon points="116,33 102,22 79,37 83,42" fill={`url(#${gPlatSh})`} stroke="#1E293B" strokeWidth="0.7" />
            <polygon points="110,49 82,42 88,52 110,49" fill={`url(#${gTealSh})`} />
            <polygon points="103,65 80,56 84,64 103,65" fill={`url(#${gAmHi})`} />
            <polygon points="96,72 79,66 85,78" fill={`url(#${gPlatSh})`} />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* Heavy Solid Cast-Platinum & Teal Beveled Aegis Frame */}
            <path
              d="M60 15L93 30V59C93 82 78 98 60 106C42 98 27 82 27 59V30L60 15Z"
              fill={`url(#${gPlatHi})`}
              stroke="#0F172A"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path d="M60 15L27 30V59C27 82 42 98 60 106V15Z" fill={`url(#${gPlatHi})`} />
            <path d="M60 15L93 30V59C93 82 78 98 60 106V15Z" fill={`url(#${gPlatSh})`} />

            {/* Deep Obsidian-Jade Armored Shield Field */}
            <path
              d="M60 20L87 33V58C87 78 74 92 60 99C46 92 33 78 33 58V33L60 20Z"
              fill={`url(#${gObs})`}
              stroke="#1E293B"
              strokeWidth="1"
            />
            {/* Engraved Solid Amethyst Inner Armor Trim */}
            <path
              d="M60 24L82 35V57C82 74 71.5 86.5 60 93C48.5 86.5 38 74 38 57V35L60 24Z"
              fill="#111827"
              stroke={`url(#${gAmHi})`}
              strokeWidth="1.8"
            />
            {/* Crossed Solid Guardian Armor Bars */}
            <rect x="58" y="25" width="4" height="66" fill={`url(#${gPlatSh})`} stroke="#0F172A" strokeWidth="0.7" />
            <rect x="38" y="56" width="44" height="4" fill={`url(#${gPlatSh})`} stroke="#0F172A" strokeWidth="0.7" />

            {/* Faceted Teal-Diamond Star & Amethyst Core Jewel */}
            <path
              d="M60 33L67.5 50.5L85 58L67.5 65.5L60 83L52.5 65.5L35 58L52.5 50.5L60 33Z"
              fill={`url(#${gTealSh})`}
              stroke="#042F2E"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polygon points="60,33 60,58 35,58 52.5,50.5" fill="#ECFEFF" />
            <polygon points="60,33 67.5,50.5 85,58 60,58" fill={`url(#${gTealHi})`} />
            <polygon points="60,83 52.5,65.5 35,58 60,58" fill={`url(#${gTealHi})`} />
            {/* Heavy Platinum Bezel Setting + Amethyst Cabochon Center */}
            <path d="M60 49L68 58L60 67L52 58L60 49Z" fill={`url(#${gPlatHi})`} stroke="#0F172A" strokeWidth="1" />
            <path d="M60 51.5L65.5 58L60 64.5L54.5 58L60 51.5Z" fill={`url(#${gAmHi})`} />
            <polygon points="60,51.5 60,58 54.5,58" fill="#DDD6FE" />
            <circle cx="58.5" cy="56" r="1.4" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // =========================================================================
  // RANK VII: TRANSCENDENT — Solid 24k Champagne-Gold & Emerald-Enamel 8-Winged Divine Seraph
  // =========================================================================
  if (key === 'transcendent') {
    const gChampHi = `${uid}-t-champ-hi`;
    const gChampSh = `${uid}-t-champ-sh`;
    const gEmHi = `${uid}-t-em-hi`;
    const gEmSh = `${uid}-t-em-sh`;
    const gObsJade = `${uid}-t-obs`;
    const gSheen = `${uid}-t-sheen`;
    const cCore = `${uid}-t-clip`;
    const fDepth = `${uid}-t-depth`;

    return (
      <svg viewBox="0 0 120 120" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={gChampHi} x1="10" y1="8" x2="104" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="30%" stopColor="#FEF08A" />
            <stop offset="68%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={gChampSh} x1="96" y1="18" x2="24" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="55%" stopColor="#92400E" />
            <stop offset="100%" stopColor="#064E3B" />
          </linearGradient>
          <linearGradient id={gEmHi} x1="14" y1="16" x2="102" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D1FAE5" />
            <stop offset="40%" stopColor="#34D399" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <linearGradient id={gEmSh} x1="96" y1="24" x2="22" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="55%" stopColor="#065F46" />
            <stop offset="100%" stopColor="#022C22" />
          </linearGradient>
          <radialGradient id={gObsJade} cx="45%" cy="38%" r="60%">
            <stop offset="0%" stopColor="#0D281D" />
            <stop offset="62%" stopColor="#08120E" />
            <stop offset="100%" stopColor="#040706" />
          </radialGradient>
          <linearGradient id={gSheen} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FEF08A" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id={cCore}>
            <circle cx="60" cy="60" r="34" />
          </clipPath>
          <filter id={fDepth} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.8" floodColor="#000000" floodOpacity="0.72" />
            <feDropShadow dx="0" dy="1" stdDeviation="1.6" floodColor="#34D399" floodOpacity="0.34" />
          </filter>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            {/* Solid Cast Engraved Astrolabe Ring Segments */}
            <g className={orbitSlowClass} style={{transformOrigin: '60px 60px'}}>
              <path d="M60 4A56 56 0 0 1 114 45L109 47A50 50 0 0 0 60 10Z" fill={`url(#${gChampHi})`} stroke="#064E3B" strokeWidth="0.85" />
              <path d="M114 75A56 56 0 0 1 60 116V110A50 50 0 0 0 109 73Z" fill={`url(#${gEmSh})`} stroke="#064E3B" strokeWidth="0.85" />
              <path d="M60 116A56 56 0 0 1 6 75L11 73A50 50 0 0 0 60 110Z" fill={`url(#${gChampSh})`} stroke="#064E3B" strokeWidth="0.85" />
              <path d="M6 45A56 56 0 0 1 60 4V10A50 50 0 0 0 11 47Z" fill={`url(#${gEmHi})`} stroke="#064E3B" strokeWidth="0.85" />
              <path d={sparklePath(60, 4, 4.6)} fill="#FEF08A" />
              <path d={sparklePath(60, 116, 4.6)} fill="#34D399" />
            </g>
            <g className={orbitReverseClass} style={{transformOrigin: '60px 60px'}}>
              <path d="M60 12A48 48 0 0 1 106 48L102 49A44 44 0 0 0 60 16Z" fill={`url(#${gEmHi})`} />
              <path d="M60 108A48 48 0 0 1 14 72L18 71A44 44 0 0 0 60 104Z" fill={`url(#${gChampHi})`} />
            </g>
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* 8-Winged Solid Gold & Emerald Seraph Pinions (4 distinct overlapping solid bevel feathers per side) */}
            {/* Left Side */}
            <path d="M2 41L39 40L21 26L46 37L49 54L10 52L26 60L7 65L35 69L16 78L42 76L38 89L50 74V33L21 17L2 41Z" fill={`url(#${gEmSh})`} stroke="#022C22" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="21,17 49,34 45,42 2,41" fill={`url(#${gChampHi})`} stroke="#78350F" strokeWidth="0.7" />
            <polygon points="10,52 46,43 45,52 26,60" fill={`url(#${gEmHi})`} />
            <polygon points="7,65 44,56 41,66 16,78" fill={`url(#${gChampSh})`} />
            <polygon points="22,78 44,70 38,89" fill={`url(#${gEmHi})`} />

            {/* Right Side */}
            <path d="M118 41L81 40L99 26L74 37L71 54L110 52L94 60L113 65L85 69L104 78L78 76L82 89L70 74V33L99 17L118 41Z" fill={`url(#${gEmSh})`} stroke="#022C22" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="99,17 71,34 75,42 118,41" fill={`url(#${gChampSh})`} stroke="#78350F" strokeWidth="0.7" />
            <polygon points="110,52 74,43 75,52 94,60" fill={`url(#${gEmSh})`} />
            <polygon points="113,65 76,56 79,66 104,78" fill={`url(#${gChampSh})`} />
            <polygon points="98,78 76,70 82,89" fill={`url(#${gEmHi})`} />

            {/* Heavy Solid Engraved 24k Gold Bezel + Obsidian-Emerald Medallion Disc */}
            <circle cx="60" cy="60" r="37" fill={`url(#${gChampHi})`} stroke="#064E3B" strokeWidth="1.3" />
            <circle cx="60" cy="60" r="32.5" fill={`url(#${gObsJade})`} stroke="#78350F" strokeWidth="1.2" />
            {animated && (
              <g clipPath={`url(#${cCore})`}>
                <g transform="rotate(24 60 60)">
                  <rect x="-36" y="-10" width="32" height="140" fill={`url(#${gSheen})`} className={sheenClass} />
                </g>
              </g>
            )}
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* 8 Sculpted Alternating 24k Gold & Emerald Crystal Rays */}
            <path
              d="M60 10L67.5 41.5L95 23L77.5 50.5L110 60L77.5 69.5L95 97L67.5 78.5L60 110L52.5 78.5L25 97L42.5 69.5L10 60L42.5 50.5L25 23L52.5 41.5L60 10Z"
              fill={`url(#${gChampSh})`}
              stroke="#022C22"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            {/* 3D Bevel Lit Halves on Rays */}
            <polygon points="60,10 60,60 52.5,41.5" fill={`url(#${gChampHi})`} />
            <polygon points="25,23 60,60 42.5,50.5" fill={`url(#${gEmHi})`} />
            <polygon points="10,60 60,60 42.5,69.5" fill={`url(#${gChampHi})`} />
            <polygon points="25,97 60,60 52.5,78.5" fill={`url(#${gEmHi})`} />
            <polygon points="95,23 60,60 67.5,41.5" fill={`url(#${gEmHi})`} />
            <polygon points="110,60 60,60 77.5,50.5" fill={`url(#${gChampHi})`} />
            <polygon points="95,97 60,60 77.5,69.5" fill={`url(#${gEmSh})`} />
            <polygon points="60,110 60,60 67.5,78.5" fill={`url(#${gChampSh})`} />

            {/* Inner Solar-Platinum 4-Point Star Crown */}
            <path d="M60 27L67.5 52.5L93 60L67.5 67.5L60 93L52.5 67.5L27 60L52.5 52.5L60 27Z" fill={`url(#${gChampHi})`} stroke="#064E3B" strokeWidth="1.1" />
            <polygon points="60,27 60,60 27,60 52.5,52.5" fill="#FFFFFF" />
            <polygon points="60,60 93,60 67.5,67.5 60,93" fill={`url(#${gEmHi})`} />

            {/* Heavy Raised 24k Gold Bezel & Faceted Prism-Emerald Core Jewel */}
            <path d="M60 46L70 60L60 74L50 60L60 46Z" fill={`url(#${gChampHi})`} stroke="#022C22" strokeWidth="1.1" />
            <path d="M60 49L67.5 60L60 71L52.5 60L60 49Z" fill="#059669" />
            <polygon points="60,49 60,60 52.5,60" fill="#A7F3D0" />
            <polygon points="60,49 67.5,60 60,60" fill="#34D399" />
            <polygon points="60,71 67.5,60 60,60" fill="#064E3B" />
            <polygon points="60,54.5 63.5,60 60,65.5 56.5,60" fill="#ECFDF5" />
            <circle cx="58.2" cy="57.2" r="1.4" fill="#FFFFFF" />
            <path d={sparklePath(21, 19, 3.8)} fill="#FEF08A" />
            <path d={sparklePath(99, 19, 3.8)} fill="#A7F3D0" />
          </g>
        )}
      </svg>
    );
  }

  // =========================================================================
  // RANK VI: CELESTIAL — Solid Silver-Platinum & Deep-Sapphire 6-Winged Seraph Insignia
  // =========================================================================
  if (key === 'celestial') {
    const gSilHi = `${uid}-c-sil-hi`;
    const gSilSh = `${uid}-c-sil-sh`;
    const gSapHi = `${uid}-c-sap-hi`;
    const gSapSh = `${uid}-c-sap-sh`;
    const gObsSap = `${uid}-c-obs`;
    const fDepth = `${uid}-c-depth`;

    return (
      <svg viewBox="0 0 120 120" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={gSilHi} x1="12" y1="10" x2="104" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="35%" stopColor="#E0F2FE" />
            <stop offset="75%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id={gSilSh} x1="94" y1="18" x2="24" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id={gSapHi} x1="16" y1="16" x2="98" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="40%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>
          <linearGradient id={gSapSh} x1="96" y1="24" x2="24" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284C7" />
            <stop offset="55%" stopColor="#0C4A6E" />
            <stop offset="100%" stopColor="#082F49" />
          </linearGradient>
          <radialGradient id={gObsSap} cx="46%" cy="38%" r="58%">
            <stop offset="0%" stopColor="#0F2D52" />
            <stop offset="65%" stopColor="#061426" />
            <stop offset="100%" stopColor="#030912" />
          </radialGradient>
          <filter id={fDepth} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.72" />
            <feDropShadow dx="0" dy="1" stdDeviation="1.4" floodColor="#38BDF8" floodOpacity="0.3" />
          </filter>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <g className={orbitSlowClass} style={{transformOrigin: '60px 60px'}}>
              <path d="M60 6A54 54 0 0 1 110 41L105 43A48 48 0 0 0 60 12Z" fill={`url(#${gSilHi})`} stroke="#0C4A6E" strokeWidth="0.85" />
              <path d="M110 79A54 54 0 0 1 60 114V108A48 48 0 0 0 105 77Z" fill={`url(#${gSapSh})`} stroke="#0C4A6E" strokeWidth="0.85" />
              <path d="M60 114A54 54 0 0 1 10 79L15 77A48 48 0 0 0 60 108Z" fill={`url(#${gSilSh})`} stroke="#0C4A6E" strokeWidth="0.85" />
              <path d="M10 41A54 54 0 0 1 60 6V12A48 48 0 0 0 15 43Z" fill={`url(#${gSapHi})`} stroke="#0C4A6E" strokeWidth="0.85" />
            </g>
            <path d={sparklePath(60, 5.5, 4.5)} fill="#E0F2FE" />
            <path d={sparklePath(60, 114.5, 4.5)} fill="#38BDF8" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} filter={`url(#${fDepth})`}>
            {/* 6-Winged Solid Silver & Sapphire Seraph Pinions */}
            <path d="M4 39L40 42L19 26L44 37L46 55L11 56L28 64L10 71L39 73L23 84L45 78L43 54L4 39Z" fill={`url(#${gSapSh})`} stroke="#082F49" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="19,26 44,37 40,44 4,39" fill={`url(#${gSilHi})`} />
            <polygon points="11,56 44,48 43,57 28,64" fill={`url(#${gSapHi})`} />
            <polygon points="10,71 42,61 39,73 23,84" fill={`url(#${gSilSh})`} />

            <path d="M116 39L80 42L101 26L76 37L74 55L109 56L92 64L110 71L81 73L97 84L75 78L77 54L116 39Z" fill={`url(#${gSapSh})`} stroke="#082F49" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="101,26 76,37 80,44 116,39" fill={`url(#${gSilSh})`} />
            <polygon points="109,56 76,48 77,57 92,64" fill={`url(#${gSapSh})`} />
            <polygon points="110,71 78,61 81,73 97,84" fill={`url(#${gSapHi})`} />

            {/* Heavy Cast-Silver Hexagonal Medallion Frame & Deep Sapphire Enamel Plate */}
            <polygon points="60,15 94,37 94,83 60,105 26,83 26,37" fill={`url(#${gSilSh})`} stroke="#082F49" strokeWidth="1.3" strokeLinejoin="round" />
            <polygon points="60,15 26,37 26,83 60,105" fill={`url(#${gSilHi})`} />
            <polygon points="60,20 89,39.5 89,80.5 60,100 31,80.5 31,39.5" fill={`url(#${gObsSap})`} stroke="#0C4A6E" strokeWidth="1.1" />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* Solid Faceted Ice-Sapphire Crystal Star Blades */}
            <path d="M60 20L69 49L97 60L69 71L60 100L51 71L23 60L51 49L60 20Z" fill={`url(#${gSapSh})`} stroke="#082F49" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="60,20 60,60 23,60 51,49" fill="#FFFFFF" />
            <polygon points="60,20 69,49 97,60 60,60" fill={`url(#${gSapHi})`} />
            <polygon points="60,100 51,71 23,60 60,60" fill={`url(#${gSapHi})`} />

            {/* Heavy Silver Bezel & Faceted Diamond-Blue Core */}
            <path d="M60 45L70 60L60 75L50 60L60 45Z" fill={`url(#${gSilHi})`} stroke="#082F49" strokeWidth="1" />
            <path d="M60 48L67.5 60L60 72L52.5 60L60 48Z" fill="#0284C7" />
            <polygon points="60,48 60,60 52.5,60" fill="#E0F2FE" />
            <polygon points="60,48 67.5,60 60,60" fill="#38BDF8" />
            <polygon points="60,72 67.5,60 60,60" fill="#0C4A6E" />
            <circle cx="58.2" cy="57" r="1.4" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // =========================================================================
  // RANK V: ECLIPSE — Solid Gunmetal-Obsidian & Royal-Violet Winged Crescent Medallion
  // =========================================================================
  if (key === 'eclipse') {
    const gGunHi = `${uid}-e-gun-hi`;
    const gGunSh = `${uid}-e-gun-sh`;
    const gVioHi = `${uid}-e-vio-hi`;
    const gVioSh = `${uid}-e-vio-sh`;
    const gUmbra = `${uid}-e-umbra`;
    const fDepth = `${uid}-e-depth`;

    return (
      <svg viewBox="0 0 120 120" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={gGunHi} x1="12" y1="12" x2="104" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5F3FF" />
            <stop offset="35%" stopColor="#A78BFA" />
            <stop offset="75%" stopColor="#4C1D95" />
            <stop offset="100%" stopColor="#1E1B4B" />
          </linearGradient>
          <linearGradient id={gGunSh} x1="96" y1="20" x2="22" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4C1D95" />
            <stop offset="100%" stopColor="#090714" />
          </linearGradient>
          <linearGradient id={gVioHi} x1="18" y1="20" x2="96" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FAF5FF" />
            <stop offset="42%" stopColor="#C084FC" />
            <stop offset="100%" stopColor="#7E22CE" />
          </linearGradient>
          <linearGradient id={gVioSh} x1="90" y1="26" x2="24" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9333EA" />
            <stop offset="100%" stopColor="#2E1065" />
          </linearGradient>
          <radialGradient id={gUmbra} cx="46%" cy="40%" r="58%">
            <stop offset="0%" stopColor="#1A0E33" />
            <stop offset="65%" stopColor="#0B0718" />
            <stop offset="100%" stopColor="#05040A" />
          </radialGradient>
          <filter id={fDepth} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.72" />
            <feDropShadow dx="0" dy="1" stdDeviation="1.4" floodColor="#A855F7" floodOpacity="0.3" />
          </filter>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            <path d="M60 7A53 53 0 0 1 111 45L106 47A47 47 0 0 0 60 13Z" fill={`url(#${gVioHi})`} stroke="#1E0B3B" strokeWidth="0.8" />
            <path d="M111 75A53 53 0 0 1 60 113V107A47 47 0 0 0 106 73Z" fill={`url(#${gGunSh})`} stroke="#1E0B3B" strokeWidth="0.8" />
            <path d="M60 113A53 53 0 0 1 9 75L14 73A47 47 0 0 0 60 107Z" fill={`url(#${gVioSh})`} stroke="#1E0B3B" strokeWidth="0.8" />
            <path d="M9 45A53 53 0 0 1 60 7V13A47 47 0 0 0 14 47Z" fill={`url(#${gGunHi})`} stroke="#1E0B3B" strokeWidth="0.8" />
            <path d={sparklePath(96, 22, 4.2)} fill="#F3E8FF" />
            <path d={sparklePath(24, 98, 4)} fill="#C084FC" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} filter={`url(#${fDepth})`}>
            {/* Solid Gunmetal-Obsidian & Royal-Violet Sculpted Wing Pinions */}
            <path d="M5 44L35 43L16 28L43 36C37 45 35 53 35 60C35 67 37 75 43 84L16 92L35 77L5 76L24 60L5 44Z" fill={`url(#${gGunSh})`} stroke="#1E0B3B" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="16,28 43,36 36,46 5,44" fill={`url(#${gVioHi})`} />
            <polygon points="5,76 36,69 43,84 16,92" fill={`url(#${gVioSh})`} />

            <path d="M115 44L85 43L104 28L77 36C83 45 85 53 85 60C85 67 83 75 77 84L104 92L85 77L115 76L96 60L115 44Z" fill={`url(#${gGunSh})`} stroke="#1E0B3B" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="104,28 77,36 84,46 115,44" fill={`url(#${gGunHi})`} />
            <polygon points="115,76 84,69 77,84 104,92" fill={`url(#${gVioSh})`} />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* Heavy Solid Cast Gunmetal & Violet Eclipse Ring */}
            <circle cx="60" cy="60" r="32" fill={`url(#${gGunHi})`} stroke="#1E0B3B" strokeWidth="1.3" />
            <circle cx="60" cy="60" r="27" fill={`url(#${gUmbra})`} stroke="#4C1D95" strokeWidth="1" />
            {/* Solid Sculpted Royal-Violet & Silver Crescent Corona */}
            <path d="M70 35A24.5 24.5 0 1 0 85 72A19 19 0 0 1 70 35Z" fill={`url(#${gVioHi})`} stroke="#3B0764" strokeWidth="0.8" />
            <path d="M51 39A21 21 0 0 0 58 81A18.5 18.5 0 0 1 51 39Z" fill="#FAF5FF" />

            {/* Raised Violet-Silver Bezel & Faceted Luminous Amethyst Core */}
            <path d="M60 47L69 60L60 73L51 60L60 47Z" fill={`url(#${gGunHi})`} stroke="#1E0B3B" strokeWidth="1" />
            <path d="M60 50L66.5 60L60 70L53.5 60L60 50Z" fill="#7C3AED" />
            <polygon points="60,50 60,60 53.5,60" fill="#F3E8FF" />
            <polygon points="60,50 66.5,60 60,60" fill="#C084FC" />
            <polygon points="60,70 66.5,60 60,60" fill="#4C1D95" />
            <circle cx="58.4" cy="57.2" r="1.4" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // =========================================================================
  // RANK IV: NOVA — Solid Rose-Gold & Obsidian 8-Point Star-Medallion + Ruby Armor Plates
  // =========================================================================
  if (key === 'nova') {
    const gRoseHi = `${uid}-n-rose-hi`;
    const gRoseSh = `${uid}-n-rose-sh`;
    const gRubyHi = `${uid}-n-ruby-hi`;
    const gRubySh = `${uid}-n-ruby-sh`;
    const gObs = `${uid}-n-obs`;
    const fDepth = `${uid}-n-depth`;

    return (
      <svg viewBox="0 0 120 120" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={gRoseHi} x1="12" y1="10" x2="104" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFF1F2" />
            <stop offset="35%" stopColor="#FDBA74" />
            <stop offset="72%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#9F1239" />
          </linearGradient>
          <linearGradient id={gRoseSh} x1="94" y1="20" x2="22" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#4C0519" />
          </linearGradient>
          <linearGradient id={gRubyHi} x1="18" y1="18" x2="96" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE4E6" />
            <stop offset="40%" stopColor="#FB7185" />
            <stop offset="100%" stopColor="#BE123C" />
          </linearGradient>
          <linearGradient id={gRubySh} x1="92" y1="24" x2="26" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#4C0519" />
          </linearGradient>
          <radialGradient id={gObs} cx="46%" cy="40%" r="58%">
            <stop offset="0%" stopColor="#2B0914" />
            <stop offset="100%" stopColor="#08040A" />
          </radialGradient>
          <filter id={fDepth} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.4" floodColor="#000000" floodOpacity="0.72" />
            <feDropShadow dx="0" dy="1" stdDeviation="1.4" floodColor="#FB7185" floodOpacity="0.3" />
          </filter>
        </defs>

        {showOuter && (
          <g className={`${orbitSlowClass} ${outerRingClassName}`} style={{transformOrigin: '60px 60px'}}>
            <path d="M60 8A52 52 0 0 1 108 42L103 44A47 47 0 0 0 60 13Z" fill={`url(#${gRoseHi})`} stroke="#4C0519" strokeWidth="0.8" />
            <path d="M108 78A52 52 0 0 1 60 112V107A47 47 0 0 0 103 76Z" fill={`url(#${gRubySh})`} stroke="#4C0519" strokeWidth="0.8" />
            <path d="M60 112A52 52 0 0 1 12 78L17 76A47 47 0 0 0 60 107Z" fill={`url(#${gRoseSh})`} stroke="#4C0519" strokeWidth="0.8" />
            <path d="M12 42A52 52 0 0 1 60 8V13A47 47 0 0 0 17 44Z" fill={`url(#${gRubyHi})`} stroke="#4C0519" strokeWidth="0.8" />
            <path d={sparklePath(60, 7, 4)} fill="#FFE4E6" />
            <path d={sparklePath(60, 113, 4)} fill="#FB7185" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} filter={`url(#${fDepth})`}>
            {/* Solid Faceted Crimson-Ruby & Rose-Gold Armor Wing Plates */}
            <path d="M6 34L42 42L32 55L11 56L34 65L18 75L42 78L35 60L6 34Z" fill={`url(#${gRubySh})`} stroke="#4C0519" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="6,34 42,42 36,50 20,46" fill={`url(#${gRoseHi})`} />
            <polygon points="18,75 37,66 42,78" fill={`url(#${gRubyHi})`} />

            <path d="M114 34L78 42L88 55L109 56L86 65L102 75L78 78L85 60L114 34Z" fill={`url(#${gRubySh})`} stroke="#4C0519" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="114,34 78,42 84,50 100,46" fill={`url(#${gRoseSh})`} />
            <polygon points="102,75 83,66 78,78" fill={`url(#${gRubyHi})`} />

            {/* Heavy Rose-Gold Bezel & Obsidian Enamel Base Medallion */}
            <circle cx="60" cy="60" r="34" fill={`url(#${gRoseHi})`} stroke="#4C0519" strokeWidth="1.3" />
            <circle cx="60" cy="60" r="29.5" fill={`url(#${gObs})`} stroke="#881337" strokeWidth="1.1" />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* Solid 8-Point Sculpted Supernova Star with Dual-Tone Bevels */}
            <path
              d="M60 12L67 44.5L94 26L75.5 53L108 60L75.5 67L94 94L67 75.5L60 108L53 75.5L26 94L44.5 67L12 60L44.5 53L26 26L53 44.5L60 12Z"
              fill={`url(#${gRubySh})`}
              stroke="#4C0519"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <polygon points="60,12 60,60 53,44.5" fill={`url(#${gRoseHi})`} />
            <polygon points="26,26 60,60 44.5,53" fill={`url(#${gRubyHi})`} />
            <polygon points="12,60 60,60 44.5,67" fill={`url(#${gRoseHi})`} />
            <polygon points="26,94 60,60 53,75.5" fill={`url(#${gRubyHi})`} />
            <polygon points="94,26 60,60 67,44.5" fill={`url(#${gRubyHi})`} />
            <polygon points="108,60 60,60 75.5,53" fill={`url(#${gRoseHi})`} />

            {/* Raised Rose-Gold Bezel & Blazing Star-Ruby Core */}
            <path d="M60 46L70 60L60 74L50 60L60 46Z" fill={`url(#${gRoseHi})`} stroke="#4C0519" strokeWidth="1.1" />
            <path d="M60 49L67.5 60L60 71L52.5 60L60 49Z" fill="#BE123C" />
            <polygon points="60,49 60,60 52.5,60" fill="#FFE4E6" />
            <polygon points="60,49 67.5,60 60,60" fill="#FB7185" />
            <polygon points="60,71 67.5,60 60,60" fill="#4C0519" />
            <circle cx="58.2" cy="57" r="1.5" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // =========================================================================
  // RANK III: FLAME — Solid Burnished 18k Copper-Gold Winged Crest + Fire-Opal Core
  // =========================================================================
  if (key === 'flame') {
    const gCopHi = `${uid}-f-cop-hi`;
    const gCopSh = `${uid}-f-cop-sh`;
    const gFireHi = `${uid}-f-fire-hi`;
    const gObs = `${uid}-f-obs`;
    const fDepth = `${uid}-f-depth`;

    return (
      <svg viewBox="0 0 120 120" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={gCopHi} x1="14" y1="12" x2="100" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="35%" stopColor="#FDBA74" />
            <stop offset="72%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#9A3412" />
          </linearGradient>
          <linearGradient id={gCopSh} x1="94" y1="22" x2="24" y2="102" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#431407" />
          </linearGradient>
          <linearGradient id={gFireHi} x1="40" y1="18" x2="80" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#DC2626" />
          </linearGradient>
          <radialGradient id={gObs} cx="46%" cy="40%" r="58%">
            <stop offset="0%" stopColor="#2B1105" />
            <stop offset="100%" stopColor="#090605" />
          </radialGradient>
          <filter id={fDepth} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.4" floodColor="#000000" floodOpacity="0.72" />
            <feDropShadow dx="0" dy="1" stdDeviation="1.3" floodColor="#F97316" floodOpacity="0.3" />
          </filter>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            {/* Solid Cast Copper-Gold Horseshoe Crest Arc */}
            <path
              d="M21 95C9 79 9 52 21 32C31 17 45 10 60 10C75 10 89 17 99 32C111 52 111 79 99 95L94 91C104 77 104 53 93 36C84 22 72 16 60 16C48 16 36 22 27 36C16 53 16 77 26 91Z"
              fill={`url(#${gCopHi})`}
              stroke="#431407"
              strokeWidth="1"
            />
            <rect x="34" y="100" width="52" height="5.5" rx="2.5" fill={`url(#${gCopHi})`} stroke="#431407" strokeWidth="1" />
            <path d={sparklePath(60, 6.5, 3.8)} fill="#FEF08A" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} filter={`url(#${fDepth})`}>
            {/* Solid Cast Copper-Gold Swept Flame-Wings */}
            <path d="M9 69C9 47 22 33 41 30L33 49L19 53L37 62L23 73L43 76L29 87C16 84 10 77 9 69Z" fill={`url(#${gCopSh})`} stroke="#431407" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="12,50 41,30 33,49 16,52" fill={`url(#${gCopHi})`} />
            <polygon points="14,72 37,62 29,87" fill={`url(#${gFireHi})`} />

            <path d="M111 69C111 47 98 33 79 30L87 49L101 53L83 62L97 73L77 76L91 87C104 84 110 77 111 69Z" fill={`url(#${gCopSh})`} stroke="#431407" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="108,50 79,30 87,49 104,52" fill={`url(#${gCopHi})`} />
            <polygon points="106,72 83,62 91,87" fill={`url(#${gCopSh})`} />

            {/* Obsidian Enamel Backing Plate */}
            <path d="M60 21L85 38V66C85 83 74 95 60 102C46 95 35 83 35 66V38L60 21Z" fill={`url(#${gObs})`} stroke={`url(#${gCopHi})`} strokeWidth="2.2" />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* Solid Sculpted 3D Flame-Blade Crest */}
            <path
              d="M60 15C71 36 82 50 81 70C80 86 71 96 60 101C49 96 40 86 39 70C38 50 49 36 60 15Z"
              fill={`url(#${gCopSh})`}
              stroke="#431407"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path d="M60 15C49 36 38 50 39 70C40 86 49 96 60 101V15Z" fill={`url(#${gCopHi})`} />
            <path d="M60 36C67 50 72 60 71 74C70 84 65 90 60 92C55 90 50 84 49 74C48 60 53 50 60 36Z" fill={`url(#${gFireHi})`} stroke="#7C2D12" strokeWidth="0.9" />

            {/* Heavy Bezel & Faceted Fire-Opal Core */}
            <path d="M60 55L68 67L60 79L52 67L60 55Z" fill={`url(#${gCopHi})`} stroke="#431407" strokeWidth="1" />
            <path d="M60 58L65.5 67L60 76L54.5 67L60 58Z" fill="#EF4444" />
            <polygon points="60,58 60,67 54.5,67" fill="#FEF08A" />
            <polygon points="60,58 65.5,67 60,67" fill="#F97316" />
            <circle cx="58.5" cy="64.5" r="1.4" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // =========================================================================
  // RANK II: EMBER — Solid Cast-Bronze & Dark-Obsidian Phoenix Crest + Amber-Topaz Core
  // =========================================================================
  if (key === 'ember') {
    const gBrzHi = `${uid}-em-brz-hi`;
    const gBrzSh = `${uid}-em-brz-sh`;
    const gAmbHi = `${uid}-em-amb-hi`;
    const gObs = `${uid}-em-obs`;
    const fDepth = `${uid}-em-depth`;

    return (
      <svg viewBox="0 0 120 120" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
        <defs>
          <linearGradient id={gBrzHi} x1="14" y1="14" x2="100" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF3C7" />
            <stop offset="35%" stopColor="#F59E0B" />
            <stop offset="75%" stopColor="#B45309" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
          <linearGradient id={gBrzSh} x1="94" y1="22" x2="24" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#3B1405" />
          </linearGradient>
          <linearGradient id={gAmbHi} x1="36" y1="28" x2="84" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFBEB" />
            <stop offset="45%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
          <radialGradient id={gObs} cx="46%" cy="40%" r="58%">
            <stop offset="0%" stopColor="#261209" />
            <stop offset="100%" stopColor="#090708" />
          </radialGradient>
          <filter id={fDepth} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.3" floodColor="#000000" floodOpacity="0.7" />
            <feDropShadow dx="0" dy="1" stdDeviation="1.2" floodColor="#D97706" floodOpacity="0.28" />
          </filter>
        </defs>

        {showOuter && (
          <g className={outerRingClassName}>
            <path d="M60 10A50 50 0 0 1 107 43L102 45A45 45 0 0 0 60 15Z" fill={`url(#${gBrzHi})`} stroke="#3B1405" strokeWidth="0.8" />
            <path d="M107 77A50 50 0 0 1 60 110V105A45 45 0 0 0 102 75Z" fill={`url(#${gBrzSh})`} stroke="#3B1405" strokeWidth="0.8" />
            <path d="M60 110A50 50 0 0 1 13 77L18 75A45 45 0 0 0 60 105Z" fill={`url(#${gBrzSh})`} stroke="#3B1405" strokeWidth="0.8" />
            <path d="M13 43A50 50 0 0 1 60 10V15A45 45 0 0 0 18 45Z" fill={`url(#${gBrzHi})`} stroke="#3B1405" strokeWidth="0.8" />
            <path d={sparklePath(60, 9.5, 3.8)} fill="#FEF3C7" />
            <path d={sparklePath(60, 110.5, 3.8)} fill="#F59E0B" />
          </g>
        )}

        {showWings && (
          <g className={wingsClassName} filter={`url(#${fDepth})`}>
            {/* Solid Sculpted Bronze Overlapping Phoenix Feathers */}
            <path d="M7 42L41 47L32 58L13 58L35 68L20 78L44 75L38 59L7 42Z" fill={`url(#${gBrzSh})`} stroke="#3B1405" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="7,42 41,47 34,54 19,52" fill={`url(#${gBrzHi})`} />
            <polygon points="20,78 39,67 44,75" fill={`url(#${gAmbHi})`} />

            <path d="M113 42L79 47L88 58L107 58L85 68L100 78L76 75L82 59L113 42Z" fill={`url(#${gBrzSh})`} stroke="#3B1405" strokeWidth="1.2" strokeLinejoin="round" />
            <polygon points="113,42 79,47 86,54 101,52" fill={`url(#${gBrzHi})`} />
            <polygon points="100,78 81,67 76,75" fill={`url(#${gBrzSh})`} />

            {/* Heavy Cast-Bronze Beveled Heater Frame & Obsidian Enamel */}
            <path d="M60 19L86 35V62C86 80 75 93 60 101C45 93 34 80 34 62V35L60 19Z" fill={`url(#${gBrzSh})`} stroke="#3B1405" strokeWidth="1.2" />
            <path d="M60 19L34 35V62C34 80 45 93 60 101V19Z" fill={`url(#${gBrzHi})`} />
            <path d="M60 24L81 37.5V61C81 76.5 72 88 60 95C48 88 39 76.5 39 61V37.5L60 24Z" fill={`url(#${gObs})`} stroke="#451A03" strokeWidth="1" />
          </g>
        )}

        {showCore && (
          <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}} filter={`url(#${fDepth})`}>
            {/* Solid Cast-Bronze Diamond Frame & Glowing Cabochon Amber-Topaz Core */}
            <path d="M60 31L77 60L60 89L43 60L60 31Z" fill={`url(#${gBrzSh})`} stroke="#3B1405" strokeWidth="1.15" strokeLinejoin="round" />
            <polygon points="60,31 60,60 43,60" fill={`url(#${gBrzHi})`} />
            <polygon points="60,31 77,60 60,60" fill={`url(#${gAmbHi})`} />
            {/* Faceted Amber-Topaz Cabochon Gem */}
            <path d="M60 44L68.5 60L60 76L51.5 60L60 44Z" fill="#D97706" stroke="#FEF3C7" strokeWidth="1" />
            <polygon points="60,44 60,60 51.5,60" fill="#FFFBEB" />
            <polygon points="60,44 68.5,60 60,60" fill="#FBBF24" />
            <polygon points="60,76 68.5,60 60,60" fill="#92400E" />
            <circle cx="58.4" cy="57" r="1.4" fill="#FFFFFF" />
          </g>
        )}
      </svg>
    );
  }

  // =========================================================================
  // RANK I: SPARK — Solid Brushed-Platinum & Smoked-Obsidian Winged Diamond Pin + Silver-Quartz Core
  // =========================================================================
  const gQHi = `${uid}-sp-hi`;
  const gQSh = `${uid}-sp-sh`;
  const gQObs = `${uid}-sp-obs`;
  const fQDepth = `${uid}-sp-depth`;

  return (
    <svg viewBox="0 0 120 120" fill="none" className={`overflow-visible ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={gQHi} x1="14" y1="12" x2="102" y2="104" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="38%" stopColor="#E2E8F0" />
          <stop offset="78%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id={gQSh} x1="94" y1="20" x2="24" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#CBD5E1" />
          <stop offset="55%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#1E293B" />
        </linearGradient>
        <radialGradient id={gQObs} cx="46%" cy="38%" r="58%">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="65%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#070A12" />
        </radialGradient>
        <filter id={fQDepth} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" floodColor="#000000" floodOpacity="0.7" />
        </filter>
      </defs>

      {showOuter && (
        <g className={outerRingClassName}>
          {/* Heavy Cast-Platinum Open Crescent Bezel */}
          <path
            d="M41 15A47 47 0 0 0 15 76L20 73A41 41 0 0 1 43 20Z"
            fill={`url(#${gQHi})`}
            stroke="#1E293B"
            strokeWidth="0.9"
          />
          <path
            d="M79 15A47 47 0 0 1 105 76L100 73A41 41 0 0 0 77 20Z"
            fill={`url(#${gQSh})`}
            stroke="#1E293B"
            strokeWidth="0.9"
          />
          <path d="M33 93A44 44 0 0 0 87 93L84 89A39 39 0 0 1 36 89Z" fill={`url(#${gQSh})`} stroke="#1E293B" strokeWidth="0.8" />
          <path d={sparklePath(60, 10, 3.8)} fill="#F8FAFC" />
          <path d={sparklePath(60, 110, 3.4)} fill="#CBD5E1" />
        </g>
      )}

      {showWings && (
        <g className={wingsClassName} filter={`url(#${fQDepth})`}>
          {/* Solid Brushed-Platinum Wing Shards */}
          <path d="M10 53L41 47L34 60L41 73L10 67L24 60L10 53Z" fill={`url(#${gQSh})`} stroke="#1E293B" strokeWidth="1.15" strokeLinejoin="round" />
          <polygon points="10,53 41,47 34,60 24,60" fill={`url(#${gQHi})`} />

          <path d="M110 53L79 47L86 60L79 73L110 67L96 60L110 53Z" fill={`url(#${gQSh})`} stroke="#1E293B" strokeWidth="1.15" strokeLinejoin="round" />
          <polygon points="110,53 79,47 86,60 96,60" fill={`url(#${gQHi})`} />

          {/* Solid Cast-Platinum Bezel & Smoked Obsidian Medallion */}
          <circle cx="60" cy="60" r="32" fill={`url(#${gQHi})`} stroke="#1E293B" strokeWidth="1.2" />
          <circle cx="60" cy="60" r="27.5" fill={`url(#${gQObs})`} stroke="#334155" strokeWidth="1" />
        </g>
      )}

      {showCore && (
        <g className={`${pulseClass} ${coreSigilClassName}`} style={{transformOrigin: '60px 60px'}} filter={`url(#${fQDepth})`}>
          {/* Solid 4-Point Cast-Platinum Star Pin */}
          <path
            d="M60 20L70 50L100 60L70 70L60 100L50 70L20 60L50 50L60 20Z"
            fill={`url(#${gQSh})`}
            stroke="#1E293B"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <polygon points="60,20 60,60 20,60 50,50" fill="#FFFFFF" />
          <polygon points="60,20 70,50 100,60 60,60" fill={`url(#${gQHi})`} />
          <polygon points="60,100 50,70 20,60 60,60" fill={`url(#${gQHi})`} />

          {/* Heavy Raised Bezel & Faceted Silver-Quartz Crystal Core */}
          <path d="M60 44L70 60L60 76L50 60L60 44Z" fill={`url(#${gQSh})`} stroke="#0F172A" strokeWidth="1" />
          <path d="M60 47L67.5 60L60 73L52.5 60L60 47Z" fill="#94A3B8" />
          <polygon points="60,47 60,60 52.5,60" fill="#FFFFFF" />
          <polygon points="60,47 67.5,60 60,60" fill="#E2E8F0" />
          <polygon points="60,73 67.5,60 60,60" fill="#475569" />
          <circle cx="58.4" cy="57" r="1.4" fill="#FFFFFF" />
        </g>
      )}
    </svg>
  );
};

