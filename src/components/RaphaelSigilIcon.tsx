import React, {useId} from 'react';

interface RaphaelSigilIconProps {
  className?: string;
  size?: number;
}

export const RaphaelSigilIcon: React.FC<RaphaelSigilIconProps> = ({
  className = '',
  size,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const sizeStyle: React.CSSProperties = {
    ...(typeof size === 'number' ? {width: size, height: size} : {}),
    filter: 'drop-shadow(0 1px 3px rgba(0, 0, 0, 0.45))',
  };
  const fallbackSizeClass = !size && !className ? 'w-5 h-5' : className;

  const ivoryGoldGrad = `${uid}-ivory-gold`;
  const champagneGrad = `${uid}-champagne`;
  const burnishedGoldGrad = `${uid}-burnished-gold`;
  const astrolabeRingGrad = `${uid}-astrolabe-ring`;
  const crosshairGrad = `${uid}-crosshair`;

  // Micro 4-point cardinal star helper centered at (cx, cy)
  const microStar = (cx: number, cy: number, r = 1.75, ir = 0.52) =>
    `M${cx} ${cy - r} L${cx + ir} ${cy - ir} L${cx + r} ${cy} L${cx + ir} ${cy + ir} L${cx} ${cy + r} L${cx - ir} ${cy + ir} L${cx - r} ${cy} L${cx - ir} ${cy - ir} Z`;

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      shapeRendering="geometricPrecision"
      style={sizeStyle}
      className={`inline-block shrink-0 overflow-visible select-none pointer-events-none ${fallbackSizeClass}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ivoryGoldGrad} x1="6" y1="5" x2="18" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="55%" stopColor="#FEF3C7" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
        <linearGradient id={champagneGrad} x1="12" y1="8" x2="25" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF3C7" />
          <stop offset="50%" stopColor="#FCD34D" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={burnishedGoldGrad} x1="15" y1="15" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="60%" stopColor="#B45309" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
        <linearGradient id={astrolabeRingGrad} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" stopOpacity="0.96" />
          <stop offset="50%" stopColor="#FDE68A" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#D97706" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={crosshairGrad} x1="7" y1="7" x2="25" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" stopOpacity="0.55" />
          <stop offset="50%" stopColor="#FDE68A" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.55" />
        </linearGradient>
      </defs>

      {/* Delicate fine-line celestial astrolabe ring & inner calibration geometry */}
      <circle
        cx="16"
        cy="16"
        r="12"
        stroke={`url(#${astrolabeRingGrad})`}
        strokeWidth="1.2"
      />
      <circle
        cx="16"
        cy="16"
        r="8.1"
        stroke={`url(#${crosshairGrad})`}
        strokeWidth="0.6"
        strokeDasharray="1.4 1.6"
      />

      {/* Subtle inner geometric crosshairs (cardinal + 45° astrolabe axes) */}
      <line x1="16" y1="5.2" x2="16" y2="26.8" stroke={`url(#${crosshairGrad})`} strokeWidth="0.55" />
      <line x1="5.2" y1="16" x2="26.8" y2="16" stroke={`url(#${crosshairGrad})`} strokeWidth="0.55" />
      <line x1="8.2" y1="8.2" x2="23.8" y2="23.8" stroke={`url(#${crosshairGrad})`} strokeWidth="0.5" />
      <line x1="23.8" y1="8.2" x2="8.2" y2="23.8" stroke={`url(#${crosshairGrad})`} strokeWidth="0.5" />

      {/* Four micro cardinal star-points (N / E / S / W) */}
      <path d={microStar(16, 4.0)} fill={`url(#${ivoryGoldGrad})`} stroke="#78350F" strokeWidth="0.28" strokeLinejoin="round" />
      <path d={microStar(28.0, 16)} fill={`url(#${champagneGrad})`} stroke="#78350F" strokeWidth="0.28" strokeLinejoin="round" />
      <path d={microStar(16, 28.0)} fill={`url(#${champagneGrad})`} stroke="#78350F" strokeWidth="0.28" strokeLinejoin="round" />
      <path d={microStar(4.0, 16)} fill={`url(#${ivoryGoldGrad})`} stroke="#78350F" strokeWidth="0.28" strokeLinejoin="round" />

      {/* Sharp faceted 4-point central astral star */}
      <polygon points="16,7.1 16,16 13.45,13.45" fill={`url(#${ivoryGoldGrad})`} />
      <polygon points="16,7.1 18.55,13.45 16,16" fill={`url(#${champagneGrad})`} />
      <polygon points="7.1,16 13.45,13.45 16,16" fill={`url(#${ivoryGoldGrad})`} />
      <polygon points="7.1,16 16,16 13.45,18.55" fill={`url(#${burnishedGoldGrad})`} />
      <polygon points="24.9,16 16,16 18.55,13.45" fill={`url(#${champagneGrad})`} />
      <polygon points="24.9,16 18.55,18.55 16,16" fill={`url(#${burnishedGoldGrad})`} />
      <polygon points="16,24.9 13.45,18.55 16,16" fill={`url(#${champagneGrad})`} />
      <polygon points="16,24.9 16,16 18.55,18.55" fill={`url(#${burnishedGoldGrad})`} />

      {/* Fine specular bevel outline + luminous astral core */}
      <path
        d="M16 7.1 L18.55 13.45 L24.9 16 L18.55 18.55 L16 24.9 L13.45 18.55 L7.1 16 L13.45 13.45 Z"
        stroke="#FFFDF7"
        strokeOpacity="0.88"
        strokeWidth="0.45"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="1.05" fill="#FFFDF7" />
    </svg>
  );
};

