import React from 'react';
import {LiquidGlassLoader} from './LiquidGlassLoader';
import type {MiniSkeletonAction} from './miniSkeletonActions';

export type {MiniSkeletonAction} from './miniSkeletonActions';

export interface MiniSkeletonLoaderProps {
  /** Subtle loading caption displayed inside the smoked-crystal capsule. */
  label?: string;
  /** Retained for API compatibility with existing callers. */
  size?: number;
  /** Retained for API compatibility with existing callers. */
  action?: MiniSkeletonAction;
  /** Layout presentation mode. */
  layout?: 'inline' | 'section' | 'fullscreen';
  className?: string;
}

/**
 * Unified Obsidian Smoked-Crystal Liquid-Glass loading capsule.
 * Preserves the MiniSkeletonLoader export signature so all existing views
 * transition seamlessly to the 60fps Liquid-Glass loading system.
 */
export const MiniSkeletonLoader: React.FC<MiniSkeletonLoaderProps> = ({
  label = 'Loading…',
  layout = 'section',
  className = '',
}) => {
  if (layout === 'inline') {
    return <LiquidGlassLoader label={label} size="sm" variant="orbs" className={className} />;
  }

  return (
    <div
      className={`flex flex-col items-center justify-center ${
        layout === 'fullscreen' ? 'min-h-[60vh] py-12' : 'py-10'
      } ${className}`}
    >
      <LiquidGlassLoader label={label} variant="bar" />
    </div>
  );
};
