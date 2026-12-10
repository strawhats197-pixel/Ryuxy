import React, {useId} from 'react';

interface RaphaelSigilIconProps {
  className?: string;
}

export const RaphaelSigilIcon: React.FC<RaphaelSigilIconProps> = ({
  className = 'w-4 h-4',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const litFacetId = `${uid}-bevel-lit`;
  const midFacetId = `${uid}-bevel-mid`;
  const deepFacetId = `${uid}-bevel-deep`;
  const ringGradId = `${uid}-astrolabe-ring`;
  const glowGradId = `${uid}-crest-glow`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={litFacetId} x1="10" y1="6" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="52%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#FBBF24" />
        </linearGradient>
        <linearGradient id={midFacetId} x1="18" y1="18" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="55%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#E11D48" />
        </linearGradient>
        <linearGradient id={deepFacetId} x1="30" y1="24" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="65%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#9F1239" />
        </linearGradient>
        <linearGradient id={ringGradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" stopOpacity="0.95" />
          <stop offset="48%" stopColor="#FBBF24" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#FB7185" stopOpacity="0.9" />
        </linearGradient>
        <radialGradient id={glowGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.52" />
          <stop offset="55%" stopColor="#FB7185" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#E11D48" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ambient Starlight Halo */}
      <circle cx="32" cy="32" r="24" fill={`url(#${glowGradId})`} />

      {/* Crisp Metallic Astrolabe Bezel & Cardinal Ticks */}
      <circle
        cx="32"
        cy="32"
        r="21"
        stroke={`url(#${ringGradId})`}
        strokeWidth="1.65"
        opacity="0.82"
      />
      <path
        d="M32 10.5L53.5 32L32 53.5L10.5 32L32 10.5Z"
        stroke={`url(#${ringGradId})`}
        strokeWidth="1.4"
        strokeLinejoin="round"
        opacity="0.6"
      />

      {/* 3D-Beveled Sculpted 4-Point Astral Star-Crest (8 Faceted Polygons) */}
      {/* North Blade: Left Lit Ivory-Gold / Right Shaded Amber-Rose */}
      <polygon points="32,5 32,32 25.8,25.8" fill={`url(#${litFacetId})`} />
      <polygon points="32,5 38.2,25.8 32,32" fill={`url(#${midFacetId})`} />

      {/* West Blade: Top Lit Ivory-Gold / Bottom Shaded Amber */}
      <polygon points="5,32 25.8,25.8 32,32" fill={`url(#${litFacetId})`} />
      <polygon points="5,32 32,32 25.8,38.2" fill={`url(#${deepFacetId})`} />

      {/* East Blade: Top Warm Rose-Gold / Bottom Deep Crimson-Amber */}
      <polygon points="59,32 32,32 38.2,25.8" fill={`url(#${midFacetId})`} />
      <polygon points="59,32 38.2,38.2 32,32" fill={`url(#${deepFacetId})`} />

      {/* South Blade: Left Warm Gold / Right Deep Ruby-Amber */}
      <polygon points="32,59 25.8,38.2 32,32" fill={`url(#${midFacetId})`} />
      <polygon points="32,59 32,32 38.2,38.2" fill={`url(#${deepFacetId})`} />

      {/* Specular Ridge Outline & Diamond Core */}
      <path
        d="M32 5L38.2 25.8L59 32L38.2 38.2L32 59L25.8 38.2L5 32L25.8 25.8L32 5Z"
        stroke="#FFFBEB"
        strokeOpacity="0.88"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
      <polygon points="32,26.5 37.5,32 32,37.5 26.5,32" fill="#FFFBEB" opacity="0.95" />
      <circle cx="32" cy="32" r="2.2" fill="#FFFFFF" />
    </svg>
  );
};
