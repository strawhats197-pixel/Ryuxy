import React, {useId} from 'react';

export interface RaphaelMarkProps {
  /** Square icon dimension in px (default 18). */
  size?: number;
  /** Subtle ambient ice-sapphire drop-shadow (intended for the larger welcome tile only). */
  glow?: boolean;
  className?: string;
}

/**
 * Minimalist Vesica Lens brand mark for Raphael AI:
 * Two crisp symmetrical arcs forming a horizontal vesica piscis optical lens,
 * a delicate inner aperture ring, and a luminous pinpoint core dot.
 * Finished in ice-white (#E0F2FE) -> crystalline sky-blue (#7DD3FC) -> sapphire (#38BDF8).
 */
export const RaphaelMark: React.FC<RaphaelMarkProps> = ({
  size = 18,
  glow = false,
  className = '',
}) => {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, '');
  const gradId = `rx-raphael-lens-${safeId}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={
        glow
          ? {filter: 'drop-shadow(0 0 8px rgba(56, 189, 248, 0.36))'}
          : undefined
      }
    >
      <defs>
        <linearGradient id={gradId} x1="2.75" y1="7" x2="21.25" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="50%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
      </defs>

      <path
        d="M2.75 12 C6.4 6.75 17.6 6.75 21.25 12"
        stroke={`url(#${gradId})`}
        strokeWidth="1.5"
      />
      <path
        d="M2.75 12 C6.4 17.25 17.6 17.25 21.25 12"
        stroke={`url(#${gradId})`}
        strokeWidth="1.5"
      />
      <circle
        cx="12"
        cy="12"
        r="4.1"
        stroke={`url(#${gradId})`}
        strokeWidth="1.25"
        opacity="0.72"
      />
      <circle cx="12" cy="12" r="1.75" fill="#F0F9FF" />
    </svg>
  );
};
