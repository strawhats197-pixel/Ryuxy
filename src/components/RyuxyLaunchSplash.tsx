import React, {useEffect, useMemo, useState} from 'react';
import {
  RYUXY_DRAGON_EYE_DATA_URL,
  RYUXY_DRAGON_SILHOUETTE_DATA_URL,
} from './ryuxyDragonMark';

export interface RyuxyLaunchSplashProps {
  /** Whether app local state / auth hydration is ready behind the splash. */
  ready?: boolean;
  /** Minimum display duration to avoid harsh flash (retained for compatibility). */
  minDurationMs?: number;
  /** Hard fallback timeout so slow networks never trap the user (default 1400ms). */
  maxWaitMs?: number;
  /** Called once the exit dissolve finishes and the splash unmounts. */
  onFinished?: () => void;
}

export const DEFAULT_SPLASH_MIN_MS = 1050;
export const DEFAULT_SPLASH_MAX_MS = 1400;
const REDUCED_MOTION_TOTAL_MS = 250;

/**
 * Pure decision helper for when the launch splash can begin fading out.
 * Kept pure for unit testing and compatibility.
 */
export function shouldDismissSplash(params: {
  elapsedMs: number;
  ready: boolean;
  minDurationMs?: number;
  maxWaitMs?: number;
}): boolean {
  const minMs = params.minDurationMs ?? DEFAULT_SPLASH_MIN_MS;
  const maxMs = params.maxWaitMs ?? DEFAULT_SPLASH_MAX_MS;
  if (params.elapsedMs >= maxMs) return true;
  return params.ready && params.elapsedMs >= minMs;
}

/** Module-level guard so the launch animation runs strictly once per cold launch. */
let hasPlayedColdLaunchSplash = false;

const WORDMARK_LETTERS = ['R', 'Y', 'U', 'X', 'Y'] as const;

interface EmberParticle {
  angleDeg: number;
  distancePx: number;
  sizePx: number;
  delayMs: number;
  durationMs: number;
}

const EMBER_PARTICLES: readonly EmberParticle[] = [
  {angleDeg: -145, distancePx: 90, sizePx: 5, delayMs: 135, durationMs: 280},
  {angleDeg: -95, distancePx: 78, sizePx: 4, delayMs: 150, durationMs: 255},
  {angleDeg: -42, distancePx: 96, sizePx: 5.5, delayMs: 130, durationMs: 295},
  {angleDeg: 8, distancePx: 82, sizePx: 4, delayMs: 155, durationMs: 245},
  {angleDeg: 52, distancePx: 92, sizePx: 5, delayMs: 140, durationMs: 285},
  {angleDeg: 112, distancePx: 76, sizePx: 4.5, delayMs: 160, durationMs: 260},
  {angleDeg: 158, distancePx: 88, sizePx: 5, delayMs: 145, durationMs: 270},
  {angleDeg: -12, distancePx: 100, sizePx: 4, delayMs: 165, durationMs: 250},
];

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Punchy, Crunchyroll-inspired 4-beat choreographed Ryuxy launch splash.
 * Pure GPU-accelerated transforms, clip-path, opacity, and SVG stroke-dashoffset.
 * Locked 60fps, ~1.35s total duration, hard-capped at 1.4s max.
 */
export const RyuxyLaunchSplash: React.FC<RyuxyLaunchSplashProps> = ({
  maxWaitMs = DEFAULT_SPLASH_MAX_MS,
  onFinished,
}) => {
  const [alreadyDone] = useState<boolean>(() => hasPlayedColdLaunchSplash);
  const [unmounted, setUnmounted] = useState<boolean>(() => hasPlayedColdLaunchSplash);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  useEffect(() => {
    if (alreadyDone) {
      onFinished?.();
      return;
    }

    hasPlayedColdLaunchSplash = true;
    const clampedTotalMs = reducedMotion
      ? REDUCED_MOTION_TOTAL_MS
      : Math.min(1400, Math.max(900, maxWaitMs));

    const timer = window.setTimeout(() => {
      setUnmounted(true);
      onFinished?.();
    }, clampedTotalMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [alreadyDone, maxWaitMs, onFinished, reducedMotion]);

  if (unmounted) return null;

  // Mask style shared by dragon silhouette body and specular sheen glint
  const dragonMaskStyle: React.CSSProperties = {
    WebkitMaskImage: `url("${RYUXY_DRAGON_SILHOUETTE_DATA_URL}")`,
    maskImage: `url("${RYUXY_DRAGON_SILHOUETTE_DATA_URL}")`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  };

  const eyeMaskStyle: React.CSSProperties = {
    WebkitMaskImage: `url("${RYUXY_DRAGON_EYE_DATA_URL}")`,
    maskImage: `url("${RYUXY_DRAGON_EYE_DATA_URL}")`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  };

  if (reducedMotion) {
    return (
      <div
        data-testid="ryuxy-launch-splash"
        data-ryu-hide="true"
        aria-label="Loading Ryuxy"
        role="status"
        className="fixed inset-0 z-[9999] bg-[#050507] flex flex-col items-center justify-center select-none pointer-events-none"
        style={{
          animation: `rx-splash-reduced-fade ${REDUCED_MOTION_TOTAL_MS}ms ease-out forwards`,
        }}
      >
        <style>{`
          @keyframes rx-splash-reduced-fade {
            0% { opacity: 1; }
            65% { opacity: 1; }
            100% { opacity: 0; }
          }
        `}</style>
        <div className="flex flex-col items-center justify-center gap-3">
          <div className="relative w-[104px] h-[90px]">
            <div
              className="absolute inset-0"
              style={{
                ...dragonMaskStyle,
                background:
                  'linear-gradient(145deg, #FFFFFF 0%, #ECECF4 62%, var(--rx-accent-bright, #C4B5FD) 100%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                ...eyeMaskStyle,
                backgroundColor: 'var(--rx-accent, #8B5CF6)',
              }}
            />
          </div>
          <span className="font-display text-[22px] font-extrabold tracking-[0.28em] text-white uppercase pl-[0.28em]">
            RYUXY
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="ryuxy-launch-splash"
      data-ryu-hide="true"
      aria-label="Loading Ryuxy"
      role="status"
      className="fixed inset-0 z-[9999] bg-[#050507] flex items-center justify-center select-none overflow-hidden rx-intro-overlay will-change-[opacity]"
      style={{
        ['--rx-intro-accent' as string]: 'var(--rx-accent, #8B5CF6)',
        ['--rx-intro-bright' as string]: 'var(--rx-accent-bright, #C4B5FD)',
      }}
    >
      <style>{`
        /* ── BEAT 1 (0.00s – 0.38s): Ignition Spark, Arc Sweep & Shockwave ── */
        @keyframes rx-spark-ignite {
          0% { opacity: 0; transform: scale(0.15) rotate(0deg); }
          18% { opacity: 1; transform: scale(1.45) rotate(35deg); }
          55% { opacity: 0.9; transform: scale(0.75) rotate(75deg); }
          100% { opacity: 0; transform: scale(0.05) rotate(110deg); }
        }
        @keyframes rx-arc-sweep {
          0% { stroke-dashoffset: 314; opacity: 0.25; transform: rotate(-90deg) scale(0.86); }
          22% { opacity: 1; }
          68% { stroke-dashoffset: 0; opacity: 1; transform: rotate(220deg) scale(1); }
          100% { stroke-dashoffset: 0; opacity: 0; transform: rotate(260deg) scale(1.12); }
        }
        @keyframes rx-shockwave-burst {
          0% { opacity: 0.85; transform: scale(0.35); }
          100% { opacity: 0; transform: scale(2.15); }
        }
        @keyframes rx-ember-burst {
          0% { opacity: 0; transform: rotate(var(--ember-angle)) translate3d(14px, 0, 0) scale(0.4) rotate(45deg); }
          24% { opacity: 1; }
          100% { opacity: 0; transform: rotate(var(--ember-angle)) translate3d(var(--ember-dist), 0, 0) scale(0.1) rotate(135deg); }
        }

        /* ── BEAT 2 (0.20s – 0.68s): Dragon Stamp & Masked Specular Glint ── */
        @keyframes rx-dragon-stamp {
          0% {
            opacity: 0;
            transform: scale(0.25) rotate(-14deg);
          }
          54% {
            opacity: 1;
            transform: scale(1.14) rotate(2deg);
          }
          100% {
            opacity: 1;
            transform: scale(1) rotate(0deg);
          }
        }
        @keyframes rx-eye-flare {
          0% { opacity: 0; transform: scale(0.7); }
          45% { opacity: 1; transform: scale(1.08); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes rx-glint-sweep {
          0% { transform: translate3d(-145%, 0, 0) skewX(-24deg); opacity: 0; }
          18% { opacity: 0.92; }
          82% { opacity: 0.85; }
          100% { transform: translate3d(145%, 0, 0) skewX(-24deg); opacity: 0; }
        }

        /* ── BEAT 3 (0.58s – 1.02s): Lockup Shift, Wordmark Wipe & Energy Slash ── */
        @keyframes rx-dragon-shift {
          0% { transform: translate3d(0, 0, 0) scale(1); }
          100% { transform: translate3d(0, -24px, 0) scale(0.92); }
        }
        @keyframes rx-wordmark-clip {
          0% { clip-path: inset(0 100% 0 0); opacity: 0.2; letter-spacing: 0.55em; padding-left: 0.55em; }
          20% { opacity: 1; }
          100% { clip-path: inset(0 0% 0 0); opacity: 1; letter-spacing: 0.28em; padding-left: 0.28em; }
        }
        @keyframes rx-letter-snap {
          0% { opacity: 0; transform: translate3d(0, 14px, 0); }
          100% { opacity: 1; transform: translate3d(0, 0, 0); }
        }
        @keyframes rx-energy-slash {
          0% { opacity: 0; transform: scaleX(0); transform-origin: left center; }
          18% { opacity: 1; }
          56% { opacity: 1; transform: scaleX(1); transform-origin: left center; }
          72% { opacity: 0.95; transform: scaleX(1); transform-origin: center center; }
          100% { opacity: 0; transform: scaleX(1.32); transform-origin: center center; }
        }

        /* ── BEAT 4 (1.05s – 1.38s): Seamless Theatrical Forward Exit ── */
        @keyframes rx-lockup-exit {
          0% { transform: translate3d(0, 0, 0) scale(1); opacity: 1; }
          100% { transform: translate3d(0, 0, 0) scale(1.12); opacity: 0; }
        }
        @keyframes rx-overlay-fade {
          0% { opacity: 1; }
          76% { opacity: 1; }
          100% { opacity: 0; pointer-events: none; }
        }

        .rx-intro-overlay {
          animation: rx-overlay-fade 1380ms cubic-bezier(0.32, 0.72, 0, 1) forwards;
        }
        .rx-intro-lockup {
          animation: rx-lockup-exit 330ms cubic-bezier(0.22, 1, 0.36, 1) 1050ms forwards;
        }
        .rx-intro-spark {
          animation: rx-spark-ignite 240ms cubic-bezier(0.16, 1, 0.3, 1) 0ms both;
        }
        .rx-intro-arc {
          stroke-dasharray: 314;
          stroke-dashoffset: 314;
          transform-origin: 60px 60px;
          animation: rx-arc-sweep 360ms cubic-bezier(0.22, 1, 0.36, 1) 20ms both;
        }
        .rx-intro-shockwave {
          animation: rx-shockwave-burst 260ms cubic-bezier(0.16, 1, 0.3, 1) 150ms both;
        }
        .rx-intro-ember {
          animation: rx-ember-burst var(--ember-dur) cubic-bezier(0.16, 1, 0.3, 1) var(--ember-delay) both;
        }
        .rx-intro-dragon-pos {
          animation: rx-dragon-shift 340ms cubic-bezier(0.34, 1.42, 0.64, 1) 580ms both;
        }
        .rx-intro-dragon-stamp {
          animation: rx-dragon-stamp 360ms cubic-bezier(0.34, 1.56, 0.64, 1) 200ms both;
        }
        .rx-intro-eye {
          animation: rx-eye-flare 260ms cubic-bezier(0.22, 1, 0.36, 1) 280ms both;
        }
        .rx-intro-glint {
          animation: rx-glint-sweep 280ms cubic-bezier(0.4, 0, 0.2, 1) 410ms both;
        }
        .rx-intro-wordmark {
          animation: rx-wordmark-clip 380ms cubic-bezier(0.16, 1, 0.3, 1) 600ms both;
        }
        .rx-intro-letter {
          animation: rx-letter-snap 300ms cubic-bezier(0.22, 1, 0.36, 1) var(--letter-delay) both;
        }
        .rx-intro-slash {
          animation: rx-energy-slash 420ms cubic-bezier(0.16, 1, 0.3, 1) 610ms both;
        }
      `}</style>

      {/* Center Stage Lockup */}
      <div className="relative flex flex-col items-center justify-center w-[260px] h-[220px] rx-intro-lockup will-change-[transform,opacity]">
        {/* Ambient radial energy bloom behind dragon (no box!) */}
        <div
          aria-hidden="true"
          className="absolute w-[220px] h-[220px] rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--rx-intro-accent) 28%, transparent) 0%, color-mix(in srgb, var(--rx-intro-accent) 8%, transparent) 44%, rgba(5,5,7,0) 72%)',
            transform: 'translate3d(0, -10px, 0)',
          }}
        />

        {/* Beat 1: Ignition Spark, Tight SVG Arc & Shockwave */}
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          {/* Glowing center ignition spark */}
          <div
            className="w-3.5 h-3.5 rounded-full rx-intro-spark will-change-[transform,opacity]"
            style={{
              background:
                'radial-gradient(circle, #FFFFFF 0%, var(--rx-intro-bright) 48%, var(--rx-intro-accent) 100%)',
              boxShadow: '0 0 22px 4px var(--rx-intro-accent)',
            }}
          />

          {/* Fast circular SVG arc stroke */}
          <svg
            width="136"
            height="136"
            viewBox="0 0 120 120"
            className="absolute pointer-events-none"
            fill="none"
          >
            <circle
              cx="60"
              cy="60"
              r="50"
              stroke="var(--rx-intro-accent)"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="rx-intro-arc will-change-[transform,opacity]"
              style={{
                filter: 'drop-shadow(0 0 6px var(--rx-intro-accent))',
              }}
            />
          </svg>

          {/* Thin shockwave ring burst */}
          <div
            className="absolute w-[98px] h-[98px] rounded-full rx-intro-shockwave will-change-[transform,opacity]"
            style={{
              border: '1.5px solid var(--rx-intro-bright)',
              boxShadow: '0 0 14px color-mix(in srgb, var(--rx-intro-accent) 55%, transparent)',
            }}
          />

          {/* 8 minimalist diamond ember particles */}
          {EMBER_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="absolute rx-intro-ember will-change-[transform,opacity]"
              style={
                {
                  width: `${p.sizePx}px`,
                  height: `${p.sizePx}px`,
                  backgroundColor: idx % 2 === 0 ? '#FFFFFF' : 'var(--rx-intro-bright)',
                  boxShadow: '0 0 8px var(--rx-intro-accent)',
                  '--ember-angle': `${p.angleDeg}deg`,
                  '--ember-dist': `${p.distancePx}px`,
                  '--ember-delay': `${p.delayMs}ms`,
                  '--ember-dur': `${p.durationMs}ms`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {/* Beat 2 & 3: Transparent Ryuxy Dragon Emblem (zero box!) */}
        <div className="relative z-10 rx-intro-dragon-pos will-change-transform">
          <div className="relative w-[124px] h-[107px] rx-intro-dragon-stamp will-change-[transform,opacity]">
            {/* Clean silhouette body directly on #050507 */}
            <div
              className="absolute inset-0"
              style={{
                ...dragonMaskStyle,
                background:
                  'linear-gradient(150deg, #FFFFFF 0%, #F1F1F7 54%, color-mix(in srgb, var(--rx-intro-bright) 88%, #FFFFFF) 100%)',
                filter:
                  'drop-shadow(0 6px 22px color-mix(in srgb, var(--rx-intro-accent) 32%, transparent))',
              }}
            />

            {/* Diagonal specular light-glint sweep masked strictly to the dragon shape */}
            <div className="absolute inset-0 overflow-hidden" style={dragonMaskStyle}>
              <div
                aria-hidden="true"
                className="absolute inset-y-[-10%] left-0 w-[44%] rx-intro-glint will-change-[transform,opacity]"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.92) 50%, rgba(255,255,255,0) 100%)',
                }}
              />
            </div>

            {/* Theme-accent glowing flame eye */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rx-intro-eye will-change-[transform,opacity]"
              style={{
                ...eyeMaskStyle,
                background:
                  'radial-gradient(circle at 67% 47%, #FFFFFF 0%, #FFFFFF 12%, var(--rx-intro-accent) 44%, var(--rx-intro-accent) 100%)',
                filter:
                  'drop-shadow(0 0 8px var(--rx-intro-accent)) drop-shadow(0 0 16px color-mix(in srgb, var(--rx-intro-accent) 82%, transparent))',
              }}
            />
          </div>
        </div>

        {/* Beat 3: Staggered Wordmark Wipe & Razor-Thin Energy Slash */}
        <div className="absolute bottom-[28px] left-0 right-0 flex flex-col items-center justify-center z-10">
          <div
            className="font-display text-[26px] font-black text-white uppercase leading-none rx-intro-wordmark will-change-[clip-path,opacity,letter-spacing]"
            style={{
              textShadow: '0 0 18px color-mix(in srgb, var(--rx-intro-accent) 26%, transparent)',
            }}
          >
            {WORDMARK_LETTERS.map((ch, idx) => (
              <span
                key={idx}
                className="inline-block rx-intro-letter will-change-[transform,opacity]"
                style={
                  {
                    '--letter-delay': `${600 + idx * 34}ms`,
                  } as React.CSSProperties
                }
              >
                {ch}
              </span>
            ))}
          </div>

          {/* Horizontal energy slash expanding & dissolving from center out */}
          <div
            aria-hidden="true"
            className="mt-2.5 h-[1.5px] w-[144px] rounded-full rx-intro-slash will-change-[transform,opacity]"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0) 0%, var(--rx-intro-accent) 22%, #FFFFFF 50%, var(--rx-intro-accent) 78%, rgba(255,255,255,0) 100%)',
              boxShadow: '0 0 10px var(--rx-intro-accent)',
            }}
          />
        </div>
      </div>
    </div>
  );
};
