import React from 'react';

export interface LiquidGlassLoaderProps {
  /** Optional concise loading caption inside the capsule. */
  label?: string;
  /** Visual indicator inside the smoked-crystal capsule: gliding bar or 3 breathing orbs. */
  variant?: 'bar' | 'orbs';
  /** Sizing preset (default 'md' = 34px capsule height). */
  size?: 'sm' | 'md';
  /** Center vertically/horizontally in a section wrapper if true. */
  centered?: boolean;
  className?: string;
}

/**
 * Compact smoked-crystal Liquid-Glass loading capsule (34px height) housing a
 * gliding theme-tinted shimmer bar or 3 staggered breathing orbs.
 * Strictly GPU-composited and respects `data-reduced-motion="true"`.
 */
export const LiquidGlassLoader: React.FC<LiquidGlassLoaderProps> = ({
  label,
  variant = 'bar',
  size = 'md',
  centered = false,
  className = '',
}) => {
  const pill = (
    <div
      role="status"
      aria-live="polite"
      aria-label={label || 'Loading'}
      className={`rx-lg-loader-pill inline-flex items-center justify-center rounded-full select-none whitespace-nowrap ${
        size === 'sm' ? 'h-[28px] px-3 gap-2' : 'h-[34px] px-4 gap-2.5'
      } ${centered ? '' : className}`}
    >
      {variant === 'orbs' ? (
        <span className="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
          {[0, 140, 280].map((delayMs) => (
            <span
              key={delayMs}
              className={`rx-lg-orb-dot rounded-full ${
                size === 'sm' ? 'w-1.5 h-1.5' : 'w-[7px] h-[7px]'
              }`}
              style={{animationDelay: `${delayMs}ms`}}
            />
          ))}
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`rx-lg-bar-glide rounded-full shrink-0 ${
            size === 'sm' ? 'w-9 h-[3px]' : 'w-12 h-[3.5px]'
          }`}
        />
      )}
      {label && (
        <span
          className={`font-medium tracking-[0.01em] text-white/80 leading-none ${
            size === 'sm' ? 'text-[11px]' : 'text-[12px]'
          }`}
        >
          {label}
        </span>
      )}
    </div>
  );

  if (centered) {
    return (
      <div className={`w-full flex items-center justify-center py-6 ${className}`}>
        {pill}
      </div>
    );
  }

  return pill;
};

export interface LiquidGlassSkeletonProps {
  className?: string;
  rounded?: string;
  style?: React.CSSProperties;
}

/**
 * Deep obsidian specular shimmer skeleton (zero `backdrop-filter`).
 * GPU-accelerated diagonal platinum + theme-tinted sheen sweep.
 */
export const LiquidGlassSkeleton: React.FC<LiquidGlassSkeletonProps> = ({
  className = '',
  rounded = 'rounded-xl',
  style,
}) => (
  <div
    aria-hidden="true"
    style={style}
    className={`rx-lg-skeleton ${rounded} ${className}`}
  />
);

export const LiquidGlassPosterGridSkeleton: React.FC<{
  count?: number;
  className?: string;
}> = ({count = 6, className = ''}) => (
  <div
    className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 ${className}`}
    aria-hidden="true"
  >
    {Array.from({length: count}).map((_, idx) => (
      <div key={idx} className="space-y-2">
        <LiquidGlassSkeleton className="w-full aspect-[2/3]" rounded="rounded-2xl" />
        <LiquidGlassSkeleton className="h-3.5 w-4/5" rounded="rounded-md" />
        <LiquidGlassSkeleton className="h-2.5 w-1/2" rounded="rounded-md" />
      </div>
    ))}
  </div>
);

export const LiquidGlassRailSkeleton: React.FC<{
  count?: number;
  cardWidthClass?: string;
  className?: string;
}> = ({count = 5, cardWidthClass = 'w-36 sm:w-40', className = ''}) => (
  <div
    className={`flex gap-3 overflow-hidden pb-1 ${className}`}
    aria-hidden="true"
  >
    {Array.from({length: count}).map((_, idx) => (
      <div key={idx} className={`${cardWidthClass} shrink-0 space-y-2`}>
        <LiquidGlassSkeleton className="w-full aspect-[2/3]" rounded="rounded-xl" />
        <LiquidGlassSkeleton className="h-3 w-4/5" rounded="rounded-md" />
        <LiquidGlassSkeleton className="h-2.5 w-1/2" rounded="rounded-md" />
      </div>
    ))}
  </div>
);
