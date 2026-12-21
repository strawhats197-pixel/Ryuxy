import React, {useEffect, useState} from 'react';
import {MiniSkeletonLoader} from './MiniSkeletonLoader';

export type RyuxyLoaderVariant = 'fullscreen' | 'section' | 'compact';

export interface RyuxyLoaderProps {
  variant?: RyuxyLoaderVariant;
  caption?: string;
  className?: string;
}

const DEFAULT_CAPTIONS: Record<RyuxyLoaderVariant, string> = {
  fullscreen: 'Loading…',
  section: 'Loading…',
  compact: 'Loading…',
};

const ANTI_FLICKER_DELAY_MS = 120;

const CompactStrokeSpinner: React.FC = () => (
  <span
    aria-hidden="true"
    className="inline-block w-3.5 h-3.5 rounded-full border-[1.5px] border-white/15 border-t-white/75 animate-spin shrink-0"
  />
);

export const ShimmerPosterRowSkeleton: React.FC<{count?: number; className?: string}> = ({
  count = 6,
  className = '',
}) => (
  <div
    className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 ${className}`}
    aria-hidden="true"
  >
    {Array.from({length: count}).map((_, idx) => (
      <div key={idx} className="space-y-2">
        <div className="w-full aspect-[2/3] rounded-2xl rx-skeleton border border-white/[0.06]" />
        <div className="h-3.5 w-4/5 rounded-md rx-skeleton" />
        <div className="h-2.5 w-1/2 rounded-md rx-skeleton" />
      </div>
    ))}
  </div>
);

export const ShimmerListRowsSkeleton: React.FC<{count?: number; className?: string}> = ({
  count = 6,
  className = '',
}) => (
  <div className={`divide-y divide-white/[0.08] ${className}`} aria-hidden="true">
    {Array.from({length: count}).map((_, idx) => (
      <div key={idx} className="py-3.5 flex items-start gap-3.5">
        <div className="w-[72px] aspect-[2/3] rounded-lg rx-skeleton border border-white/[0.05] shrink-0" />
        <div className="flex-1 min-w-0 space-y-2 pt-0.5">
          <div className="h-3.5 w-3/5 rounded-md rx-skeleton" />
          <div className="h-2.5 w-2/5 rounded-md rx-skeleton" />
          <div className="h-2.5 w-full rounded-md rx-skeleton mt-2" />
          <div className="h-2.5 w-4/5 rounded-md rx-skeleton" />
        </div>
      </div>
    ))}
  </div>
);

export const RyuxyLoader: React.FC<RyuxyLoaderProps> = ({
  variant = 'section',
  caption,
  className = '',
}) => {
  const resolvedCaption = caption ?? DEFAULT_CAPTIONS[variant];
  const needsDelay = variant === 'fullscreen' || variant === 'section';
  const [visible, setVisible] = useState<boolean>(() => !needsDelay);

  useEffect(() => {
    if (!needsDelay) {
      setVisible(true);
      return;
    }
    setVisible(false);
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, ANTI_FLICKER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [needsDelay]);

  if (variant === 'compact') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2 text-zinc-400 select-none ${className}`}
      >
        <CompactStrokeSpinner />
        {resolvedCaption ? (
          <span className="text-[11px] font-medium tracking-wide text-zinc-400">
            {resolvedCaption}
          </span>
        ) : (
          <span className="inline-block h-2.5 w-20 rounded-full rx-skeleton" aria-hidden="true" />
        )}
      </div>
    );
  }

  if (!visible) {
    return null;
  }

  if (variant === 'fullscreen') {
    return (
      <MiniSkeletonLoader
        layout="fullscreen"
        label={resolvedCaption}
        size={96}
        className={className}
      />
    );
  }

  return (
    <MiniSkeletonLoader
      layout="section"
      label={resolvedCaption}
      size={92}
      className={className}
    />
  );
};
