import React, {useId} from 'react';

export interface RaphaelMarkProps {
  /** Square icon dimension in px (default 16). */
  size?: number;
  className?: string;
}

/**
 * Bespoke flagship geometric mark for Raphael AI:
 * One crisp 4-point concave diamond star gracefully intersected by a single
 * razor-thin tilted elliptical orbital ring (-28deg) with a pinpoint star accent
 * on the upper-right arc. Finished in luminous ivory to champagne-gold gradient.
 */
export const RaphaelMark: React.FC<RaphaelMarkProps> = ({size = 16, className = ''}) => {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, '');
  const starGradId = `rx-raphael-star-${safeId}`;
  const ringGradId = `rx-raphael-ring-${safeId}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={starGradId} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF4D6" />
          <stop offset="52%" stopColor="#EAD28B" />
          <stop offset="100%" stopColor="#D4AF37" />
        </linearGradient>
        <linearGradient id={ringGradId} x1="1.8" y1="12" x2="22.2" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.45" />
          <stop offset="45%" stopColor="#FFF4D6" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.92" />
        </linearGradient>
      </defs>

      {/* Rear half of tilted orbital ellipse */}
      <g transform="rotate(-28 12 12)">
        <path
          d="M 1.8 12 A 10.2 3.55 0 0 1 22.2 12"
          stroke={`url(#${ringGradId})`}
          strokeWidth="0.95"
          strokeOpacity="0.58"
          strokeLinecap="round"
        />
      </g>

      {/* Central crisp 4-point diamond star */}
      <path
        d="M12 2.9C12.38 8.05 15.95 11.62 21.1 12C15.95 12.38 12.38 15.95 12 21.1C11.62 15.95 8.05 12.38 2.9 12C8.05 11.62 11.62 8.05 12 2.9Z"
        fill={`url(#${starGradId})`}
      />

      {/* Front half of tilted orbital ellipse + pinpoint star accent */}
      <g transform="rotate(-28 12 12)">
        <path
          d="M 22.2 12 A 10.2 3.55 0 0 1 1.8 12"
          stroke={`url(#${ringGradId})`}
          strokeWidth="1.08"
          strokeLinecap="round"
        />
        <g transform="translate(20.6 10.1)">
          <path
            d="M 0 -1.75 L 0.48 -0.48 L 1.75 0 L 0.48 0.48 L 0 1.75 L -0.48 0.48 L -1.75 0 L -0.48 -0.48 Z"
            fill="#FFF4D6"
          />
        </g>
      </g>
    </svg>
  );
};
