import React, {useEffect, useState} from 'react';
import {AndroidAppIconVariant} from '../types/anime';
import {
  computeCssCropScale,
  getAppIconArtwork,
  getCachedCroppedAppIconUrl,
  loadCroppedAppIconDataUrl,
} from '../services/appIconEngine';

interface LauncherMonogramIconProps {
  variantId: AndroidAppIconVariant;
  sizePx?: number;
  className?: string;
  roundedClass?: string;
  eager?: boolean;
}

export const LauncherMonogramIcon: React.FC<LauncherMonogramIconProps> = ({
  variantId,
  sizePx = 72,
  className = '',
  roundedClass = 'rounded-[22%]',
  eager = false,
}) => {
  const spec = getAppIconArtwork(variantId);
  const isBespokeSquircle = spec.kind === 'bespoke-squircle';

  const needsRuntimeCrop = isBespokeSquircle && spec.defaultInsetRatio > 0;

  const [croppedSrc, setCroppedSrc] = useState<string | null>(() =>
    needsRuntimeCrop ? getCachedCroppedAppIconUrl(spec.src) : null
  );

  useEffect(() => {
    if (!needsRuntimeCrop) {
      setCroppedSrc(null);
      return;
    }

    const cached = getCachedCroppedAppIconUrl(spec.src);
    if (cached) {
      setCroppedSrc(cached);
      return;
    }

    setCroppedSrc(null);
    let cancelled = false;
    void loadCroppedAppIconDataUrl(spec.src, spec.defaultInsetRatio).then((url) => {
      if (!cancelled) {
        setCroppedSrc(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [needsRuntimeCrop, spec.src, spec.defaultInsetRatio]);

  if (isBespokeSquircle) {
    const isCanvasReady = Boolean(croppedSrc && croppedSrc.startsWith('data:image/'));
    const fallbackScale = computeCssCropScale(spec.defaultInsetRatio);

    return (
      <div
        data-icon-variant={variantId}
        data-icon-kind={spec.kind}
        data-icon-cropped={needsRuntimeCrop ? (isCanvasReady ? 'canvas' : 'css') : 'precropped'}
        className={`relative overflow-hidden select-none shrink-0 flex items-center justify-center bg-[#06080F] ${roundedClass} ${className}`}
        style={{
          width: sizePx,
          height: sizePx,
          boxShadow: `0 8px 20px -6px ${spec.glowColor}, inset 0 0 0 1px rgba(255,255,255,0.12)`,
        }}
      >
        <img
          src={needsRuntimeCrop && isCanvasReady && croppedSrc ? croppedSrc : spec.src}
          alt=""
          aria-hidden="true"
          draggable={false}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className="w-full h-full object-cover block pointer-events-none"
          style={
            !needsRuntimeCrop || isCanvasReady
              ? undefined
              : {
                  transform: `scale(${fallbackScale})`,
                  transformOrigin: 'center center',
                }
          }
        />
      </div>
    );
  }

  const officialScale = computeCssCropScale(spec.defaultInsetRatio);
  return (
    <div
      data-icon-variant={variantId}
      data-icon-kind={spec.kind}
      className={`relative overflow-hidden select-none shrink-0 flex items-center justify-center bg-[#070911] ${roundedClass} ${className}`}
      style={{
        width: sizePx,
        height: sizePx,
        border: `1px solid ${spec.glowColor}`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.18), 0 8px 20px -6px ${spec.glowColor}`,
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
        style={{
          transform: `scale(${officialScale})`,
          transformOrigin: 'center center',
        }}
      />
    </div>
  );
};

export default LauncherMonogramIcon;
