import React, {useId} from 'react';

interface RaphaelSigilIconProps {
  className?: string;
}

export const RaphaelSigilIcon: React.FC<RaphaelSigilIconProps> = ({
  className = 'w-4 h-4',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gGold = `${uid}-r-gold`;
  const gRuby = `${uid}-r-ruby`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gGold} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={gRuby} x1="32" y1="6" x2="32" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="55%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#881337" />
        </linearGradient>
      </defs>

      {/* Outer sacred astrolabe ring */}
      <circle
        cx="32"
        cy="32"
        r="27"
        stroke={`url(#${gGold})`}
        strokeWidth="1.8"
        strokeDasharray="6 2.5"
        opacity="0.92"
      />
      <circle
        cx="32"
        cy="32"
        r="22.5"
        stroke={`url(#${gRuby})`}
        strokeWidth="1.35"
        opacity="0.82"
      />

      {/* 8-Point Sacred Star (Overlapping Crimson & Gold Squares) */}
      <rect
        x="15"
        y="15"
        width="34"
        height="34"
        rx="2"
        stroke={`url(#${gGold})`}
        strokeWidth="2.1"
        opacity="0.96"
      />
      <rect
        x="15"
        y="15"
        width="34"
        height="34"
        rx="2"
        transform="rotate(45 32 32)"
        stroke={`url(#${gRuby})`}
        strokeWidth="2.1"
        opacity="0.96"
      />

      {/* Cardinal Precision Crosshairs */}
      <path
        d="M32 3V11M32 53V61M3 32H11M53 32H61"
        stroke="#FEF08A"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Central Wisdom-King Core Diamond */}
      <path
        d="M32 20L40 32L32 44L24 32L32 20Z"
        fill={`url(#${gRuby})`}
        stroke={`url(#${gGold})`}
        strokeWidth="1.6"
      />
      <circle cx="32" cy="32" r="2.7" fill="#FEF08A" />
    </svg>
  );
};
