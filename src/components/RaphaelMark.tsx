import React, {useId} from 'react';

export interface RaphaelMarkProps {
  /** Square icon dimension in px (default 16). */
  size?: number;
  className?: string;
}

/**
 * Crisp thin-stroke outlined Sparkles emblem for Raphael in Moonlight Platinum-Ice
 * (#F8FAFC -> #BAE6FD -> #7DD3FC). Uses userSpaceOnUse gradient coordinates so
 * axis-aligned micro-sparkle strokes render consistently at every size.
 */
export const RaphaelMark: React.FC<RaphaelMarkProps> = ({size = 16, className = ''}) => {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, '');
  const strokeGradId = `rx-raphael-ice-${safeId}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={`url(#${strokeGradId})`}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id={strokeGradId}
          x1="2"
          y1="2"
          x2="22"
          y2="22"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" className="rx-raphael-stop-1" stopColor="#F8FAFC" />
          <stop offset="52%" className="rx-raphael-stop-2" stopColor="#BAE6FD" />
          <stop offset="100%" className="rx-raphael-stop-3" stopColor="#7DD3FC" />
        </linearGradient>
      </defs>

      {/* Primary hollow 4-point sparkle */}
      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />

      {/* Top-right + micro-star */}
      <path d="M20 3v4" />
      <path d="M22 5h-4" />

      {/* Bottom-left micro-sparkle */}
      <circle cx="4" cy="17" r="2" />
    </svg>
  );
};
