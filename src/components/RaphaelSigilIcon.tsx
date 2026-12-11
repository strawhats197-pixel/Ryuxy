import React, {useId} from 'react';

interface RaphaelSigilIconProps {
  className?: string;
  size?: number;
  isThinking?: boolean;
  isActivating?: boolean;
}

interface MoteSeed {
  x: number;
  y: number;
  r: number;
  tone: 'gold' | 'cyan';
  fx: string;
  fy: string;
  cx: string;
  cy: string;
  delay: string;
}

const STARLIGHT_MOTES: MoteSeed[] = [
  {x: 11.5, y: 16.5, r: 1.9, tone: 'gold', fx: '1.8px', fy: '-2.4px', cx: '11px', cy: '8px', delay: '0s'},
  {x: 52.5, y: 14.5, r: 1.75, tone: 'cyan', fx: '-1.6px', fy: '2.2px', cx: '-11px', cy: '9px', delay: '0.28s'},
  {x: 54.5, y: 42.5, r: 1.95, tone: 'gold', fx: '-2.1px', fy: '-1.6px', cx: '-12px', cy: '-6px', delay: '0.55s'},
  {x: 14.5, y: 51.0, r: 1.7, tone: 'cyan', fx: '1.9px', fy: '-2.0px', cx: '9px', cy: '-10px', delay: '0.82s'},
  {x: 24.5, y: 8.5, r: 1.45, tone: 'cyan', fx: '1.2px', fy: '1.8px', cx: '4px', cy: '13px', delay: '0.4s'},
  {x: 44.5, y: 54.0, r: 1.55, tone: 'gold', fx: '-1.4px', fy: '-1.9px', cx: '-7px', cy: '-12px', delay: '1.05s'},
];

const microDiamond = (cx: number, cy: number, r: number, ir: number) =>
  `M${cx} ${cy - r} L${cx + ir} ${cy - ir} L${cx + r} ${cy} L${cx + ir} ${cy + ir} L${cx} ${cy + r} L${cx - ir} ${cy + ir} L${cx - r} ${cy} L${cx - ir} ${cy - ir} Z`;

export const RaphaelSigilIcon: React.FC<RaphaelSigilIconProps> = ({
  className = '',
  size,
  isThinking = false,
  isActivating = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const sizeStyle: React.CSSProperties = {
    ...(typeof size === 'number' ? {width: size, height: size} : {}),
    filter: isThinking
      ? 'drop-shadow(0 0 8px rgba(103, 232, 249, 0.42)) drop-shadow(0 2px 7px rgba(251, 191, 36, 0.48))'
      : 'drop-shadow(0 0 5px rgba(103, 232, 249, 0.25)) drop-shadow(0 1px 4px rgba(251, 191, 36, 0.32))',
  };
  const fallbackSizeClass = !size && !className ? 'w-5 h-5' : className;

  const goldCyanLightId = `${uid}-gold-cyan-light`;
  const goldCyanRichId = `${uid}-gold-cyan-rich`;
  const crescentMainId = `${uid}-crescent-main`;
  const crescentTrailId = `${uid}-crescent-trail`;
  const cyanArcGradId = `${uid}-cyan-arc`;
  const coreGlowGradId = `${uid}-core-glow`;

  const stateClasses = [
    isThinking ? 'rx-raphael-thinking' : '',
    isActivating ? 'rx-raphael-activating' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      shapeRendering="geometricPrecision"
      style={sizeStyle}
      className={`inline-block shrink-0 overflow-visible select-none pointer-events-none ${stateClasses} ${fallbackSizeClass}`}
      aria-hidden="true"
    >
      <defs>
        {/* Champagne Gold -> Luminous Ice-Cyan facet gradients */}
        <linearGradient id={goldCyanLightId} x1="18" y1="12" x2="46" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="38%" stopColor="#FDE68A" />
          <stop offset="72%" stopColor="#A5F3FC" />
          <stop offset="100%" stopColor="#67E8F9" />
        </linearGradient>

        <linearGradient id={goldCyanRichId} x1="46" y1="14" x2="18" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="45%" stopColor="#D97706" />
          <stop offset="78%" stopColor="#0891B2" />
          <stop offset="100%" stopColor="#0E7490" />
        </linearGradient>

        {/* Sweeping Asymmetric Golden Crescent gradients */}
        <linearGradient id={crescentMainId} x1="10" y1="10" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="28%" stopColor="#FDE68A" />
          <stop offset="68%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" stopOpacity="0.92" />
        </linearGradient>

        <linearGradient id={crescentTrailId} x1="54" y1="14" x2="26" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#FBBF24" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#67E8F9" stopOpacity="0.25" />
        </linearGradient>

        {/* Cyan-Teal Orbital Energy Filaments */}
        <linearGradient id={cyanArcGradId} x1="6" y1="14" x2="58" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#67E8F9" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.35" />
        </linearGradient>

        <radialGradient id={coreGlowGradId} cx="32" cy="32" r="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.48" />
          <stop offset="45%" stopColor="#FDE68A" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#06B6D4" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft Core Radiance */}
      <circle cx="32" cy="32" r="18" fill={`url(#${coreGlowGradId})`} />

      {/* Layer 1A: Outer Clockwise Cyan-Teal Orbital Filaments */}
      <g className="rx-raphael-svg-center rx-raphael-arc-cw">
        <path
          d="M 10.5 19.5 A 25 25 0 0 1 44.5 10.4"
          stroke={`url(#${cyanArcGradId})`}
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d="M 54.2 42.8 A 25 25 0 0 1 18.8 53.3"
          stroke={`url(#${cyanArcGradId})`}
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <circle
          cx="32"
          cy="32"
          r="27.2"
          stroke="#67E8F9"
          strokeOpacity="0.28"
          strokeWidth="0.65"
          strokeDasharray="2.2 5.4"
        />
      </g>

      {/* Layer 1B: Inner Counter-Rotating Ice-Cyan Energy Filaments */}
      <g className="rx-raphael-svg-center rx-raphael-arc-ccw">
        <path
          d="M 48.2 15.8 A 22.8 22.8 0 0 1 52.5 41.2"
          stroke={`url(#${cyanArcGradId})`}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M 13.8 45.6 A 22.8 22.8 0 0 1 14.5 19.2"
          stroke="#A5F3FC"
          strokeOpacity="0.82"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <circle
          cx="32"
          cy="32"
          r="19.6"
          stroke="#E0F2FE"
          strokeOpacity="0.34"
          strokeWidth="0.6"
          strokeDasharray="1.4 3.2"
        />
      </g>

      {/* Layer 2: Sweeping Golden-Champagne Asymmetric Crescent Wings */}
      <g className="rx-raphael-svg-center rx-raphael-crescent">
        {/* Primary sweeping tapered outer crescent */}
        <path
          d="M 27.5 6.8 C 12.2 9.4 4.2 24.4 7.8 39.2 C 11.4 53.8 26.8 60.8 42.6 55.6 C 47.6 54.0 51.6 51.0 54.6 47.2 C 49.4 50.8 42.4 52.6 35.0 51.8 C 20.6 50.2 11.2 37.8 12.8 23.8 C 13.9 14.2 19.8 8.8 27.5 6.8 Z"
          fill={`url(#${crescentMainId})`}
        />
        {/* Specular inner rim highlight along primary crescent */}
        <path
          d="M 25.8 7.5 C 14.5 10.6 8.2 23.0 10.6 36.2 C 13.2 49.4 26.4 56.2 40.4 53.4"
          stroke="#FFFDF7"
          strokeOpacity="0.72"
          strokeWidth="0.7"
          strokeLinecap="round"
        />
        {/* Counter-balancing sleek upper-right crescent wing */}
        <path
          d="M 38.6 8.2 C 49.8 10.8 57.0 21.4 55.8 33.4 C 55.3 37.8 53.8 41.4 51.4 44.5 C 53.2 39.8 53.6 34.0 51.8 28.0 C 49.0 18.6 43.8 11.8 38.6 8.2 Z"
          fill={`url(#${crescentTrailId})`}
        />
      </g>

      {/* Layer 3: Sharp Faceted 4-Point Astral Star Core */}
      <g className="rx-raphael-svg-center rx-raphael-star">
        {/* Axial needle flares */}
        <line x1="32" y1="9.5" x2="32" y2="54.5" stroke="#E0F2FE" strokeOpacity="0.48" strokeWidth="0.75" />
        <line x1="9.5" y1="32" x2="54.5" y2="32" stroke="#FDE68A" strokeOpacity="0.48" strokeWidth="0.75" />

        {/* 8 Faceted Diamond-Star Polygons (Champagne-Gold <-> Ice-Cyan) */}
        <polygon points="32,12.2 32,32 26.4,26.4" fill={`url(#${goldCyanLightId})`} />
        <polygon points="32,12.2 37.6,26.4 32,32" fill="#FDE68A" />
        <polygon points="12.2,32 26.4,26.4 32,32" fill={`url(#${goldCyanLightId})`} />
        <polygon points="12.2,32 32,32 26.4,37.6" fill={`url(#${goldCyanRichId})`} />
        <polygon points="51.8,32 32,32 37.6,26.4" fill="#A5F3FC" />
        <polygon points="51.8,32 37.6,37.6 32,32" fill={`url(#${goldCyanRichId})`} />
        <polygon points="32,51.8 26.4,37.6 32,32" fill="#67E8F9" />
        <polygon points="32,51.8 32,32 37.6,37.6" fill={`url(#${goldCyanRichId})`} />

        {/* Crisp specular bevel + inner starlight core */}
        <path
          d="M32 12.2 L37.6 26.4 L51.8 32 L37.6 37.6 L32 51.8 L26.4 37.6 L12.2 32 L26.4 26.4 Z"
          stroke="#FFFDF7"
          strokeOpacity="0.92"
          strokeWidth="0.65"
          strokeLinejoin="round"
        />
        <path d={microDiamond(32, 32, 4.4, 1.5)} fill="#FFFDF7" fillOpacity="0.95" />
        <circle cx="32" cy="32" r="1.45" fill="#E0F2FE" />
      </g>

      {/* Layer 4: Drifting Starlight Motes (6 gold/cyan particles converging on thinking/activation) */}
      <g>
        {STARLIGHT_MOTES.map((mote, idx) => (
          <g
            key={idx}
            className="rx-raphael-mote-box rx-raphael-mote"
            style={
              {
                '--rx-fx': mote.fx,
                '--rx-fy': mote.fy,
                '--rx-cx': mote.cx,
                '--rx-cy': mote.cy,
                animationDelay: mote.delay,
              } as React.CSSProperties
            }
          >
            <path
              d={microDiamond(mote.x, mote.y, mote.r, mote.r * 0.34)}
              fill={mote.tone === 'gold' ? '#FDE68A' : '#67E8F9'}
            />
          </g>
        ))}
      </g>
    </svg>
  );
};
