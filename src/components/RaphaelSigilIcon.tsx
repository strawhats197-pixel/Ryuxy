import React, {useId} from 'react';

interface RaphaelSigilIconProps {
  className?: string;
  size?: number;
  isThinking?: boolean;
  isActivating?: boolean;
  isDispersing?: boolean;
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

interface DisperseSeed {
  x: number;
  y: number;
  r: number;
  tone: 'gold' | 'emerald';
  dx: string;
  dy: string;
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

// Stage 5: Drifting golden (#FDE68A) and emerald (#34D399) sparkles on answer completion
const DISPERSE_SPARKS: DisperseSeed[] = [
  {x: 32, y: 24, r: 2.1, tone: 'gold', dx: '-16px', dy: '-18px', delay: '0ms'},
  {x: 36, y: 26, r: 1.9, tone: 'emerald', dx: '18px', dy: '-16px', delay: '50ms'},
  {x: 26, y: 34, r: 2.0, tone: 'emerald', dx: '-20px', dy: '10px', delay: '90ms'},
  {x: 39, y: 36, r: 2.2, tone: 'gold', dx: '19px', dy: '14px', delay: '30ms'},
  {x: 31, y: 42, r: 1.85, tone: 'emerald', dx: '-9px', dy: '20px', delay: '120ms'},
  {x: 34, y: 20, r: 1.7, tone: 'gold', dx: '7px', dy: '-22px', delay: '70ms'},
  {x: 24, y: 27, r: 1.65, tone: 'gold', dx: '-18px', dy: '-7px', delay: '110ms'},
  {x: 42, y: 30, r: 1.75, tone: 'emerald', dx: '22px', dy: '-2px', delay: '140ms'},
];

const microDiamond = (cx: number, cy: number, r: number, ir: number) =>
  `M${cx} ${cy - r} L${cx + ir} ${cy - ir} L${cx + r} ${cy} L${cx + ir} ${cy + ir} L${cx} ${cy + r} L${cx - ir} ${cy + ir} L${cx - r} ${cy} L${cx - ir} ${cy - ir} Z`;

export const RaphaelSigilIcon: React.FC<RaphaelSigilIconProps> = ({
  className = '',
  size,
  isThinking = false,
  isActivating = false,
  isDispersing = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const sizeStyle: React.CSSProperties = {
    ...(typeof size === 'number' ? {width: size, height: size} : {}),
    filter: isThinking
      ? 'drop-shadow(0 0 8px rgba(103, 232, 249, 0.44)) drop-shadow(0 2px 7px rgba(251, 191, 36, 0.5))'
      : isDispersing
        ? 'drop-shadow(0 0 8px rgba(52, 211, 153, 0.42)) drop-shadow(0 1px 6px rgba(253, 230, 138, 0.48))'
        : 'drop-shadow(0 0 5px rgba(103, 232, 249, 0.25)) drop-shadow(0 1px 4px rgba(251, 191, 36, 0.32))',
  };
  const fallbackSizeClass = !size && !className ? 'w-5 h-5' : className;

  const goldCyanLightId = `${uid}-gold-cyan-light`;
  const goldCyanRichId = `${uid}-gold-cyan-rich`;
  const crescentMainId = `${uid}-crescent-main`;
  const crescentTrailId = `${uid}-crescent-trail`;
  const cyanArcGradId = `${uid}-cyan-arc`;
  const coreGlowGradId = `${uid}-core-glow`;
  const diagBeamGradId = `${uid}-diag-beam`;

  const stateClasses = [
    isThinking ? 'rx-raphael-thinking' : '',
    isActivating ? 'rx-raphael-activating' : '',
    isDispersing ? 'rx-raphael-dispersing' : '',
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

        <linearGradient id={cyanArcGradId} x1="6" y1="14" x2="58" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#67E8F9" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.35" />
        </linearGradient>

        <linearGradient id={diagBeamGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#67E8F9" stopOpacity="0" />
          <stop offset="50%" stopColor="#FFFBEB" stopOpacity="0.78" />
          <stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
        </linearGradient>

        <radialGradient id={coreGlowGradId} cx="32" cy="31" r="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.62" />
          <stop offset="38%" stopColor="#67E8F9" stopOpacity="0.28" />
          <stop offset="72%" stopColor="#FDE68A" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#06B6D4" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Luminous Translucent Celestial Moon Orb cradling behind the Star */}
      <circle cx="32" cy="31.5" r="17.5" fill={`url(#${coreGlowGradId})`} />
      <circle
        cx="32"
        cy="31"
        r="11.2"
        fill="#67E8F9"
        fillOpacity="0.14"
        stroke="#A5F3FC"
        strokeOpacity="0.34"
        strokeWidth="0.6"
      />

      {/* Stage 1 Awakening: Sweeping diagonal light beam */}
      <rect
        x="26"
        y="4"
        width="12"
        height="56"
        rx="6"
        fill={`url(#${diagBeamGradId})`}
        className="rx-raphael-svg-center rx-raphael-diag-beam"
      />

      {/* Layer 1A: Outer Clockwise Cyan-Silver Filament Arcs */}
      <g className="rx-raphael-svg-center rx-raphael-arc-cw">
        <path
          d="M 11.2 19.8 A 24.5 24.5 0 0 1 44.2 10.6"
          stroke={`url(#${cyanArcGradId})`}
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M 53.5 42.4 A 24.5 24.5 0 0 1 19.2 52.8"
          stroke={`url(#${cyanArcGradId})`}
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <circle
          cx="32"
          cy="32"
          r="26.8"
          stroke="#67E8F9"
          strokeOpacity="0.28"
          strokeWidth="0.6"
          strokeDasharray="2.2 5.2"
        />
      </g>

      {/* Layer 1B: Inner Counter-Rotating Ice-Cyan Energy Filaments */}
      <g className="rx-raphael-svg-center rx-raphael-arc-ccw">
        <path
          d="M 48.0 16.0 A 22.5 22.5 0 0 1 52.2 40.8"
          stroke={`url(#${cyanArcGradId})`}
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <path
          d="M 14.0 45.2 A 22.5 22.5 0 0 1 14.8 19.4"
          stroke="#A5F3FC"
          strokeOpacity="0.82"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <circle
          cx="32"
          cy="32"
          r="19.5"
          stroke="#E0F2FE"
          strokeOpacity="0.34"
          strokeWidth="0.6"
          strokeDasharray="1.4 3.2"
        />
      </g>

      {/* Stage 4 Eclipse Spin: Coiled golden energy ring */}
      <g className="rx-raphael-svg-center rx-raphael-eclipse-ring">
        <circle
          cx="32"
          cy="32"
          r="21.4"
          stroke="#FDE68A"
          strokeWidth="1.35"
          strokeDasharray="24 8 10 10"
          strokeLinecap="round"
        />
      </g>

      {/* Stage 2 & 3: Symmetrical Twin Sweeping Golden Crescent Wings */}
      <g className="rx-raphael-svg-center rx-raphael-crescent">
        {/* Left & Right Symmetrical Tapered Winged Crescent Cradle */}
        <path
          d="M 17.4 13.6 C 11.2 21.6 10.6 33.4 16.4 42.2 C 20.6 48.2 26.8 50.6 32.0 50.8 C 37.2 50.6 43.4 48.2 47.6 42.2 C 53.4 33.4 52.8 21.6 46.6 13.6 C 48.8 21.2 47.6 31.8 42.6 38.4 C 39.2 42.8 35.4 44.6 32.0 44.8 C 28.6 44.6 24.8 42.8 21.4 38.4 C 16.4 31.8 15.2 21.2 17.4 13.6 Z"
          fill={`url(#${crescentMainId})`}
        />
        {/* Swept Outer Cyan-Gold Lateral Wing Tips matching reference 00:02–00:04 */}
        <path
          d="M 8.2 25.4 C 12.2 31.2 17.2 37.6 25.6 44.2 C 20.4 41.2 13.6 34.8 8.2 25.4 Z"
          fill={`url(#${crescentTrailId})`}
        />
        <path
          d="M 55.8 25.4 C 51.8 31.2 46.8 37.6 38.4 44.2 C 43.6 41.2 50.4 34.8 55.8 25.4 Z"
          fill={`url(#${crescentTrailId})`}
        />
        {/* Crisp Specular Rim Highlights along Inner Crescent Bowl */}
        <path
          d="M 17.4 14.4 C 12.4 22.0 12.2 33.0 17.6 41.0 C 21.4 46.6 26.8 48.8 32.0 49.0 C 37.2 48.8 42.6 46.6 46.4 41.0 C 51.8 33.0 51.6 22.0 46.6 14.4"
          stroke="#FFFDF7"
          strokeOpacity="0.72"
          strokeWidth="0.65"
          strokeLinecap="round"
        />
      </g>

      {/* Stage 1 & 2: Top downward pointer (↓) + apex micro star */}
      <g className="rx-raphael-pointer-down">
        <path
          d="M32 3.2 L32 8.2 M29.8 6.2 L32 8.8 L34.2 6.2"
          stroke="#A5F3FC"
          strokeWidth="1.05"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g className="rx-raphael-apex-drop">
        <path d={microDiamond(32, 10.6, 2.0, 0.68)} fill="#FDE68A" />
      </g>

      {/* Stage 3: Clasp Diamond & Suspended Golden Pendulum Spire below */}
      <g className="rx-raphael-pendulum">
        <circle cx="32" cy="51.2" r="1.1" fill="#FDE68A" />
        <line x1="32" y1="52.3" x2="32" y2="55.4" stroke="#FDE68A" strokeOpacity="0.85" strokeWidth="0.75" />
        <polygon points="32,55.2 33.8,58.6 32,62 30.2,58.6" fill="#FDE68A" />
      </g>

      {/* Layer 3: Sharp Faceted 4-Point Astral Star Core */}
      <g className="rx-raphael-svg-center rx-raphael-star">
        <line x1="32" y1="11.2" x2="32" y2="50.2" stroke="#E0F2FE" strokeOpacity="0.48" strokeWidth="0.7" />
        <line x1="10.2" y1="31.5" x2="53.8" y2="31.5" stroke="#FDE68A" strokeOpacity="0.48" strokeWidth="0.7" />

        <polygon points="32,12.4 32,31.5 26.8,26.3" fill={`url(#${goldCyanLightId})`} />
        <polygon points="32,12.4 37.2,26.3 32,31.5" fill="#FDE68A" />
        <polygon points="12.8,31.5 26.8,26.3 32,31.5" fill={`url(#${goldCyanLightId})`} />
        <polygon points="12.8,31.5 32,31.5 26.8,36.7" fill={`url(#${goldCyanRichId})`} />
        <polygon points="51.2,31.5 32,31.5 37.2,26.3" fill="#A5F3FC" />
        <polygon points="51.2,31.5 37.2,36.7 32,31.5" fill={`url(#${goldCyanRichId})`} />
        <polygon points="32,50.2 26.8,36.7 32,31.5" fill="#67E8F9" />
        <polygon points="32,50.2 32,31.5 37.2,36.7" fill={`url(#${goldCyanRichId})`} />

        <path
          d="M32 12.4 L37.2 26.3 L51.2 31.5 L37.2 36.7 L32 50.2 L26.8 36.7 L12.8 31.5 L26.8 26.3 Z"
          stroke="#FFFDF7"
          strokeOpacity="0.92"
          strokeWidth="0.65"
          strokeLinejoin="round"
        />
        <path d={microDiamond(32, 31.5, 4.2, 1.45)} fill="#FFFDF7" fillOpacity="0.95" />
        <circle cx="32" cy="31.5" r="1.35" fill="#E0F2FE" />
      </g>

      {/* Layer 4: Drifting Starlight Motes */}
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

      {/* Stage 5: Starlight Disperse Gold & Emerald Sparkle Burst */}
      <g>
        {DISPERSE_SPARKS.map((spark, idx) => (
          <g
            key={`disp-${idx}`}
            className="rx-raphael-mote-box rx-raphael-disperse-spark"
            style={
              {
                '--rx-dx': spark.dx,
                '--rx-dy': spark.dy,
                animationDelay: spark.delay,
              } as React.CSSProperties
            }
          >
            <path
              d={microDiamond(spark.x, spark.y, spark.r, spark.r * 0.36)}
              fill={spark.tone === 'gold' ? '#FDE68A' : '#34D399'}
            />
          </g>
        ))}
      </g>
    </svg>
  );
};
