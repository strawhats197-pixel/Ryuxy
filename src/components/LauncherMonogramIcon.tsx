import React from 'react';
import {AndroidAppIconVariant} from '../types/anime';
import {getAppIconArtwork} from '../services/appIconEngine';

interface LauncherMonogramIconProps {
  variantId: AndroidAppIconVariant;
  sizePx?: number;
  className?: string;
  roundedClass?: string;
  eager?: boolean;
  showGlow?: boolean;
}

export const LauncherMonogramIcon: React.FC<LauncherMonogramIconProps> = ({
  variantId,
  sizePx = 72,
  className = '',
  roundedClass = 'rounded-[22%]',
  eager = false,
  showGlow = true,
}) => {
  const spec = getAppIconArtwork(variantId);

  return (
    <div
      data-icon-variant={spec.id}
      data-icon-kind={spec.kind}
      className={`relative overflow-hidden select-none shrink-0 flex items-center justify-center bg-transparent ${roundedClass} ${className}`}
      style={{
        width: sizePx,
        height: sizePx,
        boxShadow: showGlow ? `0 8px 20px -6px ${spec.glowColor}` : undefined,
      }}
    >
      <img
        src={spec.src}
        alt=""
        aria-hidden="true"
        draggable={false}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className="w-full h-full object-cover block pointer-events-none"
      />
    </div>
  );
};

export default LauncherMonogramIcon;
