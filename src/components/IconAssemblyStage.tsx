import React, {useMemo} from 'react';
import {AndroidAppIconVariant} from '../types/anime';
import {getAppIconArtwork} from '../services/appIconEngine';
import {normalizeAppIconVariant} from '../services/dynamicAppIcon';
import {LauncherMonogramIcon} from './LauncherMonogramIcon';

export interface IconAssemblyStageProps {
  variantId: AndroidAppIconVariant | string;
  sizePx?: number;
  /** Incrementing playKey cleanly remounts & replays the flagship 3-beat reveal animation */
  playKey?: number;
  reducedMotion?: boolean;
  showIdleSheen?: boolean;
  locked?: boolean;
  className?: string;
}

type GlintMotif = 'petal' | 'sun' | 'ember' | 'frost' | 'spark';

interface VariantGlintTheme {
  motif: GlintMotif;
  colors: readonly [string, string, string];
  ringColor: string;
  ringSecondary: string;
  bloomHighlight: string;
}

const VARIANT_GLINT_THEMES: Record<AndroidAppIconVariant, VariantGlintTheme> = {
  default: {
    motif: 'spark',
    colors: ['#F5F3FF', '#A855F7', '#FBBF24'],
    ringColor: '#C084FC',
    ringSecondary: '#FBBF24',
    bloomHighlight: '#EDE9FE',
  },
  sakura: {
    motif: 'petal',
    colors: ['#A7F3D0', '#34D399', '#F472B6'],
    ringColor: '#34D399',
    ringSecondary: '#F9A8D4',
    bloomHighlight: '#ECFDF5',
  },
  summer: {
    motif: 'sun',
    colors: ['#FEF08A', '#FB923C', '#F59E0B'],
    ringColor: '#FDBA74',
    ringSecondary: '#FBBF24',
    bloomHighlight: '#FFF7ED',
  },
  fall: {
    motif: 'ember',
    colors: ['#FDE68A', '#F97316', '#EF4444'],
    ringColor: '#F87171',
    ringSecondary: '#F97316',
    bloomHighlight: '#FEE2E2',
  },
  winter: {
    motif: 'frost',
    colors: ['#F8FAFC', '#38BDF8', '#7DD3FC'],
    ringColor: '#7DD3FC',
    ringSecondary: '#38BDF8',
    bloomHighlight: '#E0F2FE',
  },
};

const ICON_MICRO_GLINTS = [
  {left: '16%', top: '18%', gx: '-15px', gy: '-14px', gr: '-34deg', delay: '675ms', size: 12},
  {left: '84%', top: '20%', gx: '16px', gy: '-13px', gr: '36deg', delay: '735ms', size: 11},
  {left: '87%', top: '76%', gx: '14px', gy: '13px', gr: '48deg', delay: '800ms', size: 11},
  {left: '14%', top: '78%', gx: '-14px', gy: '12px', gr: '-40deg', delay: '855ms', size: 10},
  {left: '52%', top: '10%', gx: '3px', gy: '-16px', gr: '22deg', delay: '710ms', size: 12},
] as const;

function renderGlintShape(motif: GlintMotif, color: string) {
  switch (motif) {
    case 'petal':
      // Soft sakura blossom petal silhouette
      return (
        <path
          d="M8 1.5 C11.5 3.5 13 8.5 8 14.5 C3 8.5 4.5 3.5 8 1.5 Z"
          fill={color}
          opacity="0.92"
        />
      );
    case 'sun':
      // Crisp warm sunlit ocean 4-point glint
      return (
        <path
          d="M8 0.8 L9.5 6.5 L15.2 8 L9.5 9.5 L8 15.2 L6.5 9.5 L0.8 8 L6.5 6.5 Z"
          fill={color}
        />
      );
    case 'ember':
      // Tapered autumn maple ember shard
      return (
        <path
          d="M8 1 L12 6.5 L9.8 14.5 L8 12.2 L6.2 14.5 L4 6.5 Z"
          fill={color}
          opacity="0.92"
        />
      );
    case 'frost':
      // Crystalline winter frost diamond
      return (
        <g>
          <polygon points="8,1 11.2,8 8,15 4.8,8" fill={color} />
          <polygon points="1,8 8,6.2 15,8 8,9.8" fill={color} opacity="0.72" />
        </g>
      );
    case 'spark':
    default:
      return (
        <path
          d="M8 1.2 L9.4 6.6 L14.8 8 L9.4 9.4 L8 14.8 L6.6 9.4 L1.2 8 L6.6 6.6 Z"
          fill={color}
        />
      );
  }
}

/**
 * Flagship 3-Beat 60fps Reveal Choreography for Ryuxy Default & 4 Seasonal Launcher Icons.
 * Strictly GPU-composited (transform + opacity) using cubic-bezier(0.16, 1, 0.3, 1):
 *   Beat 1 (0–320ms): 3D tilt-in + tight radial light-bloom convergence
 *   Beat 2 (320–680ms): Spring lock-in + expanding 1px specular shockwave squircle + micro-recoil
 *   Beat 3 (680–1250ms): 45° liquid-glass metallic sweep + seasonal micro-glints + gentle ambient float
 */
export const IconAssemblyStage: React.FC<IconAssemblyStageProps> = ({
  variantId,
  sizePx = 112,
  playKey = 0,
  reducedMotion = false,
  showIdleSheen = true,
  locked = false,
  className = '',
}) => {
  const variant = normalizeAppIconVariant(variantId);
  const artwork = getAppIconArtwork(variant);
  const theme = VARIANT_GLINT_THEMES[variant] ?? VARIANT_GLINT_THEMES.default;

  const systemReducedMotion = useMemo(() => {
    if (reducedMotion) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [reducedMotion]);

  const stageSize = Math.round(sizePx * 1.48);

  return (
    <div
      key={`${variant}-${playKey}`}
      data-assembly-variant={variant}
      className={`relative flex items-center justify-center select-none overflow-visible ${className}`}
      style={{width: stageSize, height: stageSize}}
    >
      {/* Ambient Aura Glow */}
      <div
        aria-hidden="true"
        className={`absolute inset-2 rounded-full pointer-events-none ${
          systemReducedMotion ? 'opacity-45' : 'rx-ias-idle-aura'
        }`}
        style={{
          background: `radial-gradient(circle, ${artwork.glowColor} 0%, transparent 72%)`,
        }}
      />

      {/* Beat 1 (0–320ms): Tight radial light-bloom convergence */}
      {!systemReducedMotion && (
        <div
          aria-hidden="true"
          className="rx-reveal-bloom absolute rounded-full pointer-events-none"
          style={{
            width: sizePx * 1.2,
            height: sizePx * 1.2,
            background: `radial-gradient(circle, ${theme.bloomHighlight}b5 0%, ${artwork.glowColor} 42%, transparent 74%)`,
          }}
        />
      )}

      {/* Beat 2 (320–680ms): Expanding 1px specular squircle shockwave rings */}
      {!systemReducedMotion && (
        <>
          <div
            aria-hidden="true"
            className="rx-reveal-shockwave absolute rounded-[24%] pointer-events-none"
            style={{
              width: sizePx,
              height: sizePx,
              border: `1px solid ${theme.ringColor}`,
              boxShadow: `0 0 12px ${artwork.glowColor}`,
            }}
          />
          <div
            aria-hidden="true"
            className="rx-reveal-shockwave-2 absolute rounded-[24%] pointer-events-none"
            style={{
              width: sizePx,
              height: sizePx,
              border: `1px solid ${theme.ringSecondary}b3`,
            }}
          />
        </>
      )}

      {/* Beat 3 (680–1250ms): Seasonal / Default restrained micro-glints */}
      {!systemReducedMotion && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none overflow-visible"
        >
          {ICON_MICRO_GLINTS.map((g, idx) => (
            <svg
              key={idx}
              viewBox="0 0 16 16"
              fill="none"
              className="rx-reveal-glint absolute"
              style={
                {
                  left: g.left,
                  top: g.top,
                  width: g.size,
                  height: g.size,
                  marginLeft: -g.size / 2,
                  marginTop: -g.size / 2,
                  animationDelay: g.delay,
                  '--rx-gx': g.gx,
                  '--rx-gy': g.gy,
                  '--rx-gr': g.gr,
                } as React.CSSProperties
              }
            >
              {renderGlintShape(theme.motif, theme.colors[idx % theme.colors.length])}
            </svg>
          ))}
        </div>
      )}

      {/* Gentle Ambient Float Wrapper (starts after 1250ms) */}
      <div className={systemReducedMotion ? 'relative z-10' : 'relative z-10 rx-reveal-3beat-float'}>
        {/* Main Launcher Squircle with Beat 1–2 3D Tilt-In + Spring Lock-In + Beat 3 45° Liquid-Glass Sheen */}
        <div
          className={`relative overflow-hidden rounded-[22%] ${
            systemReducedMotion ? '' : 'rx-reveal-3beat-card'
          }`}
          style={{
            width: sizePx,
            height: sizePx,
            boxShadow: `0 12px 30px -10px ${artwork.glowColor}`,
          }}
        >
          <div className={locked ? 'grayscale-[28%] brightness-85' : ''}>
            <LauncherMonogramIcon
              variantId={variant}
              sizePx={sizePx}
              roundedClass="rounded-[22%]"
              eager
            />
          </div>

          {/* Beat 3: Sleek 45° liquid-glass metallic highlight sweep */}
          {!systemReducedMotion && (
            <div
              aria-hidden="true"
              className="rx-reveal-sheen absolute -inset-8 pointer-events-none"
              style={{
                background: `linear-gradient(90deg, transparent 22%, ${theme.bloomHighlight}55 44%, rgba(255,255,255,0.78) 50%, ${theme.ringColor}44 56%, transparent 78%)`,
              }}
            />
          )}

          {/* Periodic subtle idle sheen */}
          {showIdleSheen && !systemReducedMotion && (
            <div
              aria-hidden="true"
              className="rx-reveal-idle-sheen absolute -inset-8 pointer-events-none"
              style={{
                background:
                  'linear-gradient(90deg, transparent 28%, rgba(255,255,255,0.42) 50%, transparent 72%)',
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default IconAssemblyStage;
