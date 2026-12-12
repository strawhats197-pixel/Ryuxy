import React, {useEffect, useId, useMemo, useState} from 'react';
import {
  getCachedRaphaelLogoUrl,
  getProcessedRaphaelLogoUrl,
  type RaphaelVisualState,
} from '../services/raphaelLogoEngine';

export type {RaphaelVisualState};

export interface RaphaelSigilIconProps {
  className?: string;
  size?: number;
  mode?: 'auto' | 'compact' | 'full';
  state?: RaphaelVisualState;
  isThinking?: boolean;
  isActivating?: boolean;
  isDispersing?: boolean;
  label?: string;
}

export interface RaphaelAnimationProps {
  size?: number;
  label?: string;
  loop?: boolean;
  state?: RaphaelVisualState;
}

function useRaphaelTransparentLogo(): string {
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

  return logoUrl;
}

/**
 * State-driven Raphael Celestial Crescent & 4-Point Astral Star emblem.
 * Renders the attached Raphael logo with 100% transparent background (pure #000000
 * stripped and bottom-right corner watermark erased via cached offscreen canvas)
 * layered seamlessly with the animated celestial orbital rings, central 4-point
 * starlight core, and rising golden starlight particles across greeting, thinking,
 * loading, and idle states.
 */
export const RaphaelSigilIcon: React.FC<RaphaelSigilIconProps> = ({
  className = '',
  size = 24,
  mode = 'auto',
  state,
  isThinking = false,
  isActivating = false,
  isDispersing = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const logoUrl = useRaphaelTransparentLogo();

  const resolvedState: RaphaelVisualState = useMemo(() => {
    if (state) return state;
    if (isThinking) return 'thinking';
    if (isDispersing) return 'loading';
    if (isActivating) return 'greeting';
    return 'idle';
  }, [state, isThinking, isActivating, isDispersing]);

  const isFullStage = mode === 'full' || (mode === 'auto' && size >= 64);
  const isInlineMedium = !isFullStage && size >= 26;

  const glowId = `${uid}-raphael-glow`;
  const goldGradId = `${uid}-gold-grad`;

  const logoAnimClass =
    resolvedState === 'greeting'
      ? 'raphael-logo-greeting'
      : resolvedState === 'thinking'
      ? 'raphael-logo-thinking'
      : resolvedState === 'loading'
      ? 'raphael-logo-loading'
      : 'raphael-logo-idle';

  const ringOuterClass =
    resolvedState === 'greeting'
      ? 'raphael-ring-greeting'
      : resolvedState === 'thinking'
      ? 'raphael-ring-thinking'
      : resolvedState === 'loading'
      ? 'raphael-ring-loading'
      : 'raphael-ring-idle';

  const starClass =
    resolvedState === 'greeting'
      ? 'raphael-star-greeting'
      : resolvedState === 'thinking'
      ? 'raphael-star-thinking'
      : resolvedState === 'loading'
      ? 'raphael-star-loading'
      : 'raphael-star-idle';

  const particleClass =
    resolvedState === 'thinking' ? 'raphael-particle-fast' : 'raphael-particle';

  const logoDropShadow = useMemo(() => {
    if (!isFullStage) {
      if (resolvedState === 'thinking') {
        return 'drop-shadow(0 0 5px rgba(243, 223, 162, 0.78)) drop-shadow(0 0 8px rgba(184, 216, 208, 0.52))';
      }
      if (resolvedState === 'loading') {
        return 'drop-shadow(0 0 4px rgba(243, 223, 162, 0.65)) drop-shadow(0 0 6px rgba(216, 243, 236, 0.42))';
      }
      return 'drop-shadow(0 0 4px rgba(243, 223, 162, 0.62)) drop-shadow(0 1px 2px rgba(0, 0, 0, 0.5))';
    }
    if (resolvedState === 'thinking') {
      return 'drop-shadow(0 0 12px rgba(255, 248, 225, 0.56)) drop-shadow(0 0 22px rgba(184, 216, 208, 0.36))';
    }
    if (resolvedState === 'greeting') {
      return 'drop-shadow(0 0 14px rgba(243, 223, 162, 0.62)) drop-shadow(0 0 24px rgba(184, 216, 208, 0.34))';
    }
    if (resolvedState === 'loading') {
      return 'drop-shadow(0 0 10px rgba(243, 223, 162, 0.5)) drop-shadow(0 0 18px rgba(216, 243, 236, 0.3))';
    }
    return 'drop-shadow(0 0 8px rgba(243, 223, 162, 0.36)) drop-shadow(0 4px 12px rgba(0, 0, 0, 0.45))';
  }, [isFullStage, resolvedState]);

  // Compact header pill (22px-24px) & inline AI bubble (28px-30px)
  if (!isFullStage) {
    const showCompactOrbit =
      resolvedState === 'thinking' || resolvedState === 'loading' || isInlineMedium;

    return (
      <span
        data-raphael-state={resolvedState}
        className={`relative inline-flex items-center justify-center shrink-0 select-none pointer-events-none bg-transparent overflow-visible ${className}`}
        style={{width: size, height: size}}
        aria-hidden="true"
      >
        {/* Animated Orbital Ring & Starlight Overlay for active/inline states */}
        {showCompactOrbit && (
          <svg
            viewBox="0 0 200 200"
            className="pointer-events-none absolute -inset-[18%] w-[136%] h-[136%] overflow-visible"
            fill="none"
          >
            <defs>
              <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fff8e1" />
                <stop offset="50%" stopColor="#f3dfa2" />
                <stop offset="100%" stopColor="#b8d8d0" />
              </linearGradient>
            </defs>

            {(resolvedState === 'thinking' ||
              resolvedState === 'loading' ||
              resolvedState === 'greeting') && (
              <g className={ringOuterClass}>
                <circle
                  cx="100"
                  cy="100"
                  r="76"
                  fill="none"
                  stroke={`url(#${goldGradId})`}
                  strokeWidth={resolvedState === 'thinking' ? '4.5' : '3.5'}
                  strokeDasharray="120 80 42 100"
                  opacity={resolvedState === 'thinking' ? '0.92' : '0.78'}
                />
                <circle
                  cx="100"
                  cy="100"
                  r="64"
                  fill="none"
                  stroke="#d8f3ec"
                  strokeWidth="2.5"
                  strokeDasharray="72 130"
                  opacity={resolvedState === 'thinking' ? '0.72' : '0.52'}
                />
              </g>
            )}

            {resolvedState === 'thinking' && (
              <g fill="#f5e6b3">
                <circle className="raphael-particle-fast" cx="40" cy="126" r="5" style={{animationDelay: '0.1s'}} />
                <circle className="raphael-particle-fast" cx="162" cy="112" r="5.5" style={{animationDelay: '0.75s'}} />
                <circle className="raphael-particle-fast" cx="144" cy="54" r="4.2" style={{animationDelay: '1.35s'}} />
              </g>
            )}
          </svg>
        )}

        {/* Transparent Attached Raphael Celestial Logo */}
        <span
          className={`relative z-10 inline-flex items-center justify-center w-full h-full ${logoAnimClass}`}
        >
          {logoUrl ? (
            <img
              src={logoUrl}
              alt=""
              draggable={false}
              decoding="async"
              className="w-full h-full object-contain select-none pointer-events-none"
              style={{filter: logoDropShadow}}
            />
          ) : (
            <span
              className="w-2/3 h-2/3 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,248,225,0.85) 0%, rgba(184,216,208,0.25) 65%, transparent 100%)',
              }}
            />
          )}
        </span>
      </span>
    );
  }

  // Full Centerpiece Stage (108px-120px inside RaphaelAssistantModal)
  return (
    <div
      data-raphael-state={resolvedState}
      className={`relative inline-flex items-center justify-center shrink-0 select-none pointer-events-none bg-transparent overflow-visible ${className}`}
      style={{width: size, height: size}}
      aria-hidden="true"
    >
      {/* Back Orbital Rings, Crescent Shimmer & Floating Golden Particles SVG (from provided animation) */}
      <svg
        viewBox="0 0 200 200"
        width={size * 1.24}
        height={size * 1.24}
        className="pointer-events-none absolute overflow-visible"
        style={{overflow: 'visible'}}
      >
        <defs>
          <filter id={glowId} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fff8e1" />
            <stop offset="50%" stopColor="#f3dfa2" />
            <stop offset="100%" stopColor="#b8d8d0" />
          </linearGradient>
        </defs>

        {/* Floating golden starlight particles */}
        <g fill="#f5e6b3">
          <circle
            className={particleClass}
            cx="48"
            cy="128"
            r="1.9"
            style={{animationDelay: '0.2s'}}
          />
          <circle
            className={particleClass}
            cx="154"
            cy="116"
            r="2.2"
            style={{animationDelay: '1.1s'}}
          />
          <circle
            className={particleClass}
            cx="138"
            cy="64"
            r="1.6"
            style={{animationDelay: '2.1s'}}
          />
          <circle
            className={particleClass}
            cx="62"
            cy="74"
            r="1.7"
            style={{animationDelay: '1.55s'}}
          />
          {(resolvedState === 'thinking' || resolvedState === 'greeting') && (
            <>
              <circle
                className="raphael-particle-fast"
                cx="92"
                cy="148"
                r="1.8"
                fill="#d8f3ec"
                style={{animationDelay: '0.55s'}}
              />
              <circle
                className="raphael-particle-fast"
                cx="116"
                cy="142"
                r="1.5"
                fill="#fff8e1"
                style={{animationDelay: '1.25s'}}
              />
            </>
          )}
        </g>

        {/* Outer orbital arcs (accelerated in thinking, steady golden shimmer in loading, luminous sweep in greeting) */}
        <g className={ringOuterClass} filter={`url(#${glowId})`}>
          <circle
            cx="100"
            cy="100"
            r="84"
            fill="none"
            stroke={`url(#${goldGradId})`}
            strokeWidth={resolvedState === 'thinking' ? '2.1' : '1.6'}
            strokeDasharray="126 76 34 94"
            opacity={
              resolvedState === 'thinking'
                ? '0.9'
                : resolvedState === 'loading'
                ? '0.82'
                : resolvedState === 'greeting'
                ? '0.88'
                : '0.42'
            }
          />
          <circle
            cx="100"
            cy="100"
            r="72"
            fill="none"
            stroke="#d8f3ec"
            strokeWidth="1.2"
            strokeDasharray="68 128"
            opacity={
              resolvedState === 'thinking'
                ? '0.72'
                : resolvedState === 'loading'
                ? '0.62'
                : resolvedState === 'greeting'
                ? '0.68'
                : '0.28'
            }
          />
        </g>

        {/* Counter-rotating inner arcane ring exclusively during Thinking state */}
        {resolvedState === 'thinking' && (
          <g className="raphael-ring-thinking-inner" filter={`url(#${glowId})`}>
            <circle
              cx="100"
              cy="100"
              r="60"
              fill="none"
              stroke="#fff8e1"
              strokeWidth="1.15"
              strokeDasharray="44 90 18 68"
              opacity="0.65"
            />
          </g>
        )}
      </svg>

      {/* Hero Layer: Transparent Attached Raphael Celestial Logo (Zero Black Box, Zero Watermark) */}
      <div
        key={resolvedState === 'greeting' ? 'raphael-greet' : 'raphael-steady'}
        className={`relative z-10 w-full h-full flex items-center justify-center ${logoAnimClass}`}
      >
        {logoUrl ? (
          <img
            src={logoUrl}
            alt="Raphael Celestial Emblem"
            draggable={false}
            decoding="async"
            className="w-full h-full object-contain select-none pointer-events-none"
            style={{filter: logoDropShadow}}
          />
        ) : (
          <span
            className="w-12 h-12 rounded-full animate-pulse"
            style={{
              background:
                'radial-gradient(circle, rgba(243,223,162,0.55) 0%, rgba(184,216,208,0.18) 60%, transparent 100%)',
            }}
          />
        )}

        {/* Pulsing Central 4-Point Astral Starlight Core Overlay aligned to 100% tight-trimmed logo star center (98.3, 70.2) */}
        <svg
          viewBox="0 0 200 200"
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
          fill="none"
        >
          <g
            className={starClass}
            style={{
              opacity:
                resolvedState === 'thinking'
                  ? 0.92
                  : resolvedState === 'greeting'
                  ? 0.82
                  : resolvedState === 'loading'
                  ? 0.68
                  : 0.36,
            }}
          >
            <path
              d="M 98.3 45.2 Q 100.2 68.3 123.3 70.2 Q 100.2 72.1 98.3 95.2 Q 96.4 72.1 73.3 70.2 Q 96.4 68.3 98.3 45.2 Z"
              fill="#ffffff"
            />
            <circle cx="98.3" cy="70.2" r="10.8" fill="#f5e6b3" opacity="0.42" />
          </g>
        </svg>
      </div>
    </div>
  );
};

/**
 * Standalone framed Raphael Animation showcase component preserving the
 * provided radial obsidian-emerald showcase card with the transparent Raphael logo.
 */
export const RaphaelAnimation: React.FC<RaphaelAnimationProps> = ({
  size = 240,
  label = 'RAPHAEL',
  state = 'greeting',
}) => {
  return (
    <div
      className="raphael-container relative flex flex-col items-center justify-center rounded-2xl overflow-hidden shadow-2xl"
      style={{
        width: size,
        height: size,
        background:
          'radial-gradient(circle at 35% 25%, #192b27 0%, #0a1412 55%, #050908 100%)',
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 rounded-[10px]"
        style={{border: '1px solid rgba(229, 212, 163, 0.18)'}}
      />
      <RaphaelSigilIcon size={Math.round(size * 0.56)} mode="full" state={state} />
      {label && (
        <span
          className="mt-2 font-medium"
          style={{
            fontSize: '12px',
            letterSpacing: '0.28em',
            color: 'rgba(243, 223, 162, 0.85)',
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
};
