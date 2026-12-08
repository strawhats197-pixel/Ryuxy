import React, {useState} from 'react';
import {
  CREST_MEDALLION_BEZELS,
  CREST_THEME_PALETTES,
  RankCrestKey,
  getCrestImagePath,
  normalizeRankCrestKey,
} from '../services/crestEmblems';
import {RankCrest} from './RankCrest';

export interface CrestAssemblyStageProps {
  crestKey: RankCrestKey | string;
  sizeClass?: string;
  reducedMotion?: boolean;
  className?: string;
}

const ASTRAL_PARTICLES = [
  {x: '-92px', y: '-104px', delay: '1100ms', size: 'w-1.5 h-1.5', tone: 'primary'},
  {x: '98px', y: '-94px', delay: '1140ms', size: 'w-1 h-1', tone: 'highlight'},
  {x: '-124px', y: '14px', delay: '1160ms', size: 'w-1 h-1', tone: 'secondary'},
  {x: '122px', y: '22px', delay: '1120ms', size: 'w-1.5 h-1.5', tone: 'primary'},
  {x: '-74px', y: '108px', delay: '1190ms', size: 'w-1 h-1', tone: 'highlight'},
  {x: '82px', y: '102px', delay: '1150ms', size: 'w-1.5 h-1.5', tone: 'secondary'},
  {x: '0px', y: '-132px', delay: '1110ms', size: 'w-1.5 h-1.5', tone: 'highlight'},
  {x: '-38px', y: '-86px', delay: '1220ms', size: 'w-1 h-1', tone: 'secondary'},
  {x: '44px', y: '92px', delay: '1240ms', size: 'w-1 h-1', tone: 'primary'},
  {x: '-106px', y: '-42px', delay: '1180ms', size: 'w-1 h-1', tone: 'highlight'},
] as const;

export const CrestAssemblyStage: React.FC<CrestAssemblyStageProps> = ({
  crestKey,
  sizeClass = 'w-60 h-60',
  reducedMotion = false,
  className = '',
}) => {
  const key = normalizeRankCrestKey(String(crestKey));
  const palette = CREST_THEME_PALETTES[key];
  const bezel = CREST_MEDALLION_BEZELS[key];
  const imgSrc = getCrestImagePath(key);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const imgFailed = failedKey === key;

  if (reducedMotion) {
    return (
      <div className={`relative flex items-center justify-center ${sizeClass} ${className}`}>
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-full blur-xl pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${palette.primary}38 0%, ${palette.secondary}24 55%, transparent 78%)`,
          }}
        />
        <RankCrest rank={key} animated={false} className="relative z-10 w-full h-full" />
      </div>
    );
  }

  return (
    <div
      data-testid="crest-assembly-stage"
      data-crest-key={key}
      className={`relative flex items-center justify-center overflow-visible select-none pointer-events-none ${sizeClass} ${className}`}
    >
      {/* Ambient radial energy backdrop intensifying at Stage 4 ignition */}
      <div
        aria-hidden="true"
        className="rx-asm-stage4-aura absolute -inset-5 rounded-full blur-2xl pointer-events-none"
        style={{
          background: `radial-gradient(circle, ${palette.primary}44 0%, ${palette.secondary}2c 48%, transparent 76%)`,
        }}
      />

      {/* Stage 1 Auxiliary Astrolabe Calibration Ring with Tick Glints (0.0s - 0.50s) */}
      <svg
        viewBox="0 0 180 180"
        aria-hidden="true"
        className="rx-asm-stage1-astrolabe absolute -inset-3.5 w-[calc(100%+1.75rem)] h-[calc(100%+1.75rem)] pointer-events-none"
      >
        <circle
          cx="90"
          cy="90"
          r="80"
          fill="none"
          stroke={palette.primary}
          strokeWidth="1"
          strokeDasharray="2 8"
          strokeOpacity="0.65"
        />
        <circle
          cx="90"
          cy="90"
          r="70"
          fill="none"
          stroke={palette.secondary}
          strokeWidth="1.2"
          strokeDasharray="18 14"
          strokeOpacity="0.5"
        />
        <path
          d="M90 3V13M90 167V177M3 90H13M167 90H177"
          stroke={palette.highlight}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
      </svg>

      {/* Stage 4: Sovereign Ignition Radial Flash + Expanding Shockwave (1.10s - 2.40s) */}
      <div
        aria-hidden="true"
        className="rx-asm-stage4-flash absolute -inset-6 rounded-full pointer-events-none"
        style={{
          background: `radial-gradient(circle, rgba(255,255,255,0.9) 0%, ${palette.highlight}c0 22%, ${palette.primary}60 48%, transparent 74%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="rx-asm-stage4-shockwave absolute inset-0 rounded-full border-2 pointer-events-none"
        style={{
          borderColor: palette.primary,
          boxShadow: `0 0 24px ${palette.primary}99, inset 0 0 14px ${palette.secondary}66`,
        }}
      />
      <div
        aria-hidden="true"
        className="rx-asm-stage4-shockwave-secondary absolute inset-2 rounded-full border pointer-events-none"
        style={{
          borderColor: palette.secondary,
        }}
      />

      {/* Stage 4: Radial Energy Sparks Bursting Outward */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
        {ASTRAL_PARTICLES.map((p, idx) => {
          const color =
            p.tone === 'primary'
              ? palette.primary
              : p.tone === 'secondary'
              ? palette.secondary
              : palette.highlight;
          return (
            <span
              key={idx}
              className={`rx-asm-stage4-particle absolute left-1/2 top-1/2 rounded-full ${p.size}`}
              style={
                {
                  backgroundColor: color,
                  boxShadow: `0 0 8px ${color}`,
                  '--rx-px': p.x,
                  '--rx-py': p.y,
                  animationDelay: p.delay,
                } as React.CSSProperties
              }
            />
          );
        })}
      </div>

      {/* Multi-Part 4-Stage COD Prestige Emblem Assembly Container with 4px Micro-Impact Jolt at 1.10s */}
      {!imgFailed ? (
        <div className="rx-asm-stage4-jolt relative z-10 w-full h-full flex items-center justify-center">
          <div
            className={`relative w-full h-full rounded-full bg-[#000000] overflow-hidden flex items-center justify-center rx-asm-stage4-glow ${bezel.rimClass}`}
            style={
              {
                '--rx-crest-glow-a': palette.dropShadowColor,
                '--rx-crest-glow-b': palette.dropShadowPeakColor,
              } as React.CSSProperties
            }
          >
            {/* Stage 1 (0.00s - 0.50s): Outer Astrolabe Ring Calibration (-45deg -> 0deg, scale 1.18 -> 1.0) */}
            <img
              src={imgSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              onError={() => setFailedKey(key)}
              className="rx-asm-stage1-ring-slice absolute inset-0 w-full h-full object-contain p-1.5"
              style={{
                mixBlendMode: 'lighten',
                WebkitMaskImage: 'radial-gradient(circle, transparent 41%, black 47%)',
                maskImage: 'radial-gradient(circle, transparent 41%, black 47%)',
              }}
            />

            {/* Stage 2 Left (0.35s - 0.85s): Left Lateral Wing / Blade slams inward (-48px -> 0) */}
            <img
              src={imgSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              className="rx-asm-stage2-wing-left absolute inset-0 w-full h-full object-contain p-1.5"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(0 0, 44% 0, 44% 100%, 0 100%)',
                WebkitMaskImage: 'radial-gradient(circle, black 44%, transparent 50%)',
                maskImage: 'radial-gradient(circle, black 44%, transparent 50%)',
              }}
            />

            {/* Stage 2 Right (0.35s - 0.85s): Right Lateral Wing / Blade slams inward (+48px -> 0) */}
            <img
              src={imgSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              className="rx-asm-stage2-wing-right absolute inset-0 w-full h-full object-contain p-1.5"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 56% 100%)',
                WebkitMaskImage: 'radial-gradient(circle, black 44%, transparent 50%)',
                maskImage: 'radial-gradient(circle, black 44%, transparent 50%)',
              }}
            />

            {/* Stage 3 (0.70s - 1.15s): Central Core Spine & Crown Drop-In (-38px, scale 1.28 -> 1.0) */}
            <img
              src={imgSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              className="rx-asm-stage3-core absolute inset-0 w-full h-full object-contain p-1.5"
              style={{
                mixBlendMode: 'lighten',
                clipPath: 'polygon(34% 0, 66% 0, 66% 100%, 34% 100%)',
              }}
            />

            {/* Stage 4 Unified Lock-In Crest (>= 1.10s) eliminating any slice seam cleanly */}
            <img
              src={imgSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              className="rx-asm-stage4-locked absolute inset-0 w-full h-full object-contain p-1.5"
              style={{mixBlendMode: 'lighten'}}
            />

            {/* Stage 4: Diagonal Metallic Light-Sweep Shimmer (invisible on #000000 via overlay blend) */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full overflow-hidden pointer-events-none"
              style={{mixBlendMode: 'overlay'}}
            >
              <div
                className="rx-asm-stage4-shimmer absolute -inset-y-4 -left-2/3 w-1/2 pointer-events-none"
                style={{
                  background: `linear-gradient(105deg, transparent 0%, ${palette.sweepTint} 44%, rgba(255,255,255,0.88) 52%, ${palette.sweepTint} 60%, transparent 100%)`,
                }}
              />
            </div>
          </div>
        </div>
      ) : (
        <RankCrest
          rank={key}
          animated
          className="relative z-10 w-full h-full"
          outerRingClassName="rx-asm-stage1-ring-slice"
          wingsClassName="rx-asm-stage2-wing-left"
          coreSigilClassName="rx-asm-stage3-core"
        />
      )}
    </div>
  );
};
