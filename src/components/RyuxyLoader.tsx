import React, {useEffect, useState} from 'react';
import {
  LiquidGlassLoader,
  LiquidGlassPosterGridSkeleton,
  LiquidGlassSkeleton,
} from './LiquidGlassLoader';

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

const ANTI_FLICKER_DELAY_MS = 100;

export const ShimmerPosterRowSkeleton: React.FC<{count?: number; className?: string}> = ({
  count = 6,
  className = '',
}) => <LiquidGlassPosterGridSkeleton count={count} className={className} />;

export const ShimmerListRowsSkeleton: React.FC<{count?: number; className?: string}> = ({
  count = 6,
  className = '',
}) => (
  <div className={`divide-y divide-white/[0.08] ${className}`} aria-hidden="true">
    {Array.from({length: count}).map((_, idx) => (
      <div key={idx} className="py-3.5 flex items-start gap-3.5">
        <LiquidGlassSkeleton className="w-[72px] aspect-[2/3] shrink-0" rounded="rounded-lg" />
        <div className="flex-1 min-w-0 space-y-2 pt-0.5">
          <LiquidGlassSkeleton className="h-3.5 w-3/5" rounded="rounded-md" />
          <LiquidGlassSkeleton className="h-2.5 w-2/5" rounded="rounded-md" />
          <LiquidGlassSkeleton className="h-2.5 w-full mt-2" rounded="rounded-md" />
          <LiquidGlassSkeleton className="h-2.5 w-4/5" rounded="rounded-md" />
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
    return <LiquidGlassLoader label={resolvedCaption} variant="orbs" size="sm" className={className} />;
  }

  if (!visible) {
    return null;
  }

  return (
    <div
      className={`flex items-center justify-center ${
        variant === 'fullscreen' ? 'min-h-[60vh] py-12' : 'py-10'
      } ${className}`}
    >
      <LiquidGlassLoader label={resolvedCaption} variant="bar" />
    </div>
  );
};
