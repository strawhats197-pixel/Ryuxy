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
  ryuxy_01: {motif: 'spark', colors: ['#FCE7F3', '#F472B6', '#C82266'], ringColor: '#F472B6', ringSecondary: '#C82266', bloomHighlight: '#FCE7F3'},
  ryuxy_02: {motif: 'spark', colors: ['#FFEDD5', '#F9A882', '#9D4EDD'], ringColor: '#F9A882', ringSecondary: '#6B21A8', bloomHighlight: '#FFF1F2'},
  ryuxy_03: {motif: 'spark', colors: ['#CCFBF1', '#2DD4BF', '#059669'], ringColor: '#00F0C8', ringSecondary: '#04573D', bloomHighlight: '#ECFDF5'},
  ryuxy_04: {motif: 'spark', colors: ['#F3E8FF', '#A855F7', '#5B21B6'], ringColor: '#8B2CFF', ringSecondary: '#320F94', bloomHighlight: '#F5F3FF'},
  ryuxy_05: {motif: 'spark', colors: ['#FCE7F3', '#EC4899', '#7E22CE'], ringColor: '#FF087B', ringSecondary: '#3E0D6B', bloomHighlight: '#FDF2F8'},
  ryuxy_06: {motif: 'ember', colors: ['#FEF3C7', '#FB923C', '#C2410C'], ringColor: '#FB9B18', ringSecondary: '#8B220A', bloomHighlight: '#FFF7ED'},
  ryuxy_07: {motif: 'frost', colors: ['#CFFAFE', '#22D3EE', '#1D4ED8'], ringColor: '#00F0FF', ringSecondary: '#1B2D78', bloomHighlight: '#ECFEFF'},
  ryuxy_08: {motif: 'spark', colors: ['#F1F5F9', '#CBD5E1', '#64748B'], ringColor: '#C8CCD0', ringSecondary: '#475569', bloomHighlight: '#F8FAFC'},
  ryuxy_09: {motif: 'frost', colors: ['#FFFFFF', '#C7D2FE', '#6366F1'], ringColor: '#A5B4FC', ringSecondary: '#6366F1', bloomHighlight: '#EEF2FF'},
  ryuxy_10: {motif: 'spark', colors: ['#ECFCCB', '#BEF264', '#65A30D'], ringColor: '#D8F500', ringSecondary: '#4D7C0F', bloomHighlight: '#F7FEE7'},
  ryuxy_11: {motif: 'sun', colors: ['#FEF9C3', '#FACC15', '#EA580C'], ringColor: '#FFE01B', ringSecondary: '#EE7D1A', bloomHighlight: '#FEFCE8'},
  ryuxy_12: {motif: 'ember', colors: ['#FEE2E2', '#EF4444', '#991B1B'], ringColor: '#F81B15', ringSecondary: '#520306', bloomHighlight: '#FEF2F2'},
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
  const theme = VARIANT_GLINT_THEMES[variant] ?? VARIANT_GLINT_THEMES.ryuxy_01;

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
