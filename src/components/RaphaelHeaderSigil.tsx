import React, {useEffect, useState} from 'react';
import {
  getCachedRaphaelLogoUrl,
  getProcessedRaphaelLogoUrl,
} from '../services/raphaelLogoEngine';

interface RaphaelHeaderSigilProps {
  size?: number;
  className?: string;
}

/**
 * Renders the exact same golden Raphael Celestial Crescent & 4-Point Astral Star
 * emblem image asset used at the top of the Raphael welcome screen (transparent PNG
 * via raphaelLogoEngine), cleanly sized for the top navbar pill with warm gold glow.
 */
export const RaphaelHeaderSigil: React.FC<RaphaelHeaderSigilProps> = ({
  size = 24,
  className = '',
}) => {
  const [logoUrl, setLogoUrl] = useState<string>(() => getCachedRaphaelLogoUrl() || '');

  useEffect(() => {
    let cancelled = false;
    const cached = getCachedRaphaelLogoUrl();
    if (cached) {
      setLogoUrl(cached);
      return;
    }
    void getProcessedRaphaelLogoUrl().then((url) => {
      if (!cancelled && url) {
        setLogoUrl(url);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center shrink-0 select-none pointer-events-none bg-transparent ${className}`}
      style={{width: size, height: size}}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt=""
          draggable={false}
          decoding="async"
          className="w-full h-full object-contain select-none pointer-events-none"
          style={{
            filter:
              'drop-shadow(0 0 5px rgba(243, 223, 162, 0.62)) drop-shadow(0 1px 2px rgba(0, 0, 0, 0.55))',
          }}
        />
      ) : (
        <span
          className="w-3/5 h-3/5 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(255,248,225,0.85) 0%, rgba(243,223,162,0.28) 65%, transparent 100%)',
          }}
        />
      )}
    </span>
  );
};
