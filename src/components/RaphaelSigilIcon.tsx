import React, {useId} from 'react';

interface RaphaelSigilIconProps {
  className?: string;
}

export const RaphaelSigilIcon: React.FC<RaphaelSigilIconProps> = ({
  className = 'w-4 h-4',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const starGradId = `${uid}-starlight-gold`;
  const haloGradId = `${uid}-astrolabe-halo`;
  const glowFilterId = `${uid}-star-glow`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={starGradId} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEFCE8" />
          <stop offset="42%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id={haloGradId} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.85" />
          <stop offset="50%" stopColor="#FBBF24" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#D97706" stopOpacity="0.85" />
        </linearGradient>
        <radialGradient id={glowFilterId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#FBBF24" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft starlight-gold halo */}
      <circle cx="32" cy="32" r="24" fill={`url(#${glowFilterId})`} />

      {/* Minimalist fine astrolabe diamond frame */}
      <path
        d="M32 11L53 32L32 53L11 32L32 11Z"
        stroke={`url(#${haloGradId})`}
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle
        cx="32"
        cy="32"
        r="21"
        stroke={`url(#${haloGradId})`}
        strokeWidth="1.6"
        opacity="0.72"
      />

      {/* Sovereign 4-Point Starlight Core */}
      <path
        d="M32 6L37.4 26.6L58 32L37.4 37.4L32 58L26.6 37.4L6 32L26.6 26.6L32 6Z"
        fill={`url(#${starGradId})`}
        stroke="#FEFCE8"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="32" r="2.8" fill="#FFFFFF" />
    </svg>
  );
};
