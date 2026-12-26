import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  RYUXY_DRAGON_EYE_DATA_URL,
  RYUXY_DRAGON_SILHOUETTE_DATA_URL,
} from './ryuxyDragonMark';

export interface RyuxyLaunchSplashProps {
  /** Whether app local state / auth hydration is ready behind the splash. */
  ready?: boolean;
  /** Minimum display duration to avoid harsh flash (retained for compatibility). */
  minDurationMs?: number;
  /** Hard fallback timeout so slow networks never trap the user (default 1360ms). */
  maxWaitMs?: number;
  /** Called once the exit dissolve finishes and the splash unmounts. */
  onFinished?: () => void;
}

export const DEFAULT_SPLASH_MIN_MS = 1050;
export const DEFAULT_SPLASH_MAX_MS = 1360;
const REDUCED_MOTION_TOTAL_MS = 250;
const COLD_START_SESSION_KEY = 'ryuxy_cold_start_played_v5';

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

function hasPlayedInSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(COLD_START_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function markPlayedInSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(COLD_START_SESSION_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Flagship 60fps 4-Beat Quiet-Luxury App Opening Animation (~1.36s total) on #05060A:
 *   Beat 1 (0ms -> 300ms): Whisper-thin 1px champagne-gold horizon filament ignites + soft radial bloom.
 *   Beat 2 (160ms -> 680ms): Ryuxy emblem locks in (scale 0.82 -> 1.0) inside a rotating 1px orbital ring (-40deg -> 0deg) with diagonal sheen.
 *   Beat 3 (480ms -> 920ms): Masked "RYUXY" wordmark glides upward tightening letter-spacing (0.38em -> 0.26em) + "ARCHIVE SANCTUARY" kicker.
 *   Beat 4 (1020ms -> 1360ms): Curtain lifts smoothly (scale 1.0 -> 1.04, opacity 1 -> 0) as Home settles (scale 0.985 -> 1.0).
 * Strictly GPU-composited (transform, opacity, filter), sessionStorage-guarded, tap-anywhere dismiss.
 */
export const RyuxyLaunchSplash: React.FC<RyuxyLaunchSplashProps> = ({
  maxWaitMs = DEFAULT_SPLASH_MAX_MS,
  onFinished,
}) => {
  const [alreadyDone] = useState<boolean>(() => hasPlayedInSession());
  const [unmounted, setUnmounted] = useState<boolean>(() => hasPlayedInSession());
  const [dismissing, setDismissing] = useState(false);
  const finishedRef = useRef(false);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  const finishImmediately = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    markPlayedInSession();
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('rx-home-settled');
    }
    setUnmounted(true);
    onFinished?.();
  }, [onFinished]);

  const handleTapDismiss = useCallback(() => {
    if (dismissing || finishedRef.current) return;
    setDismissing(true);
    window.setTimeout(finishImmediately, 120);
  }, [dismissing, finishImmediately]);

  useEffect(() => {
    if (alreadyDone) {
      if (!finishedRef.current) {
        finishedRef.current = true;
        onFinished?.();
      }
      return;
    }

    markPlayedInSession();
    const totalMs = reducedMotion
      ? REDUCED_MOTION_TOTAL_MS
      : Math.min(1380, Math.max(1050, maxWaitMs));

    // Beat 4: trigger Home settle-in (scale 0.985 -> 1.0) right as curtain lift starts (1020ms)
    const settleTimer = window.setTimeout(() => {
      if (typeof document !== 'undefined') {
        document.documentElement.classList.add('rx-home-settled');
      }
    }, Math.max(0, totalMs - 340));

    const endTimer = window.setTimeout(() => {
      finishImmediately();
    }, totalMs);

    return () => {
      window.clearTimeout(settleTimer);
      window.clearTimeout(endTimer);
    };
  }, [alreadyDone, maxWaitMs, onFinished, reducedMotion, finishImmediately]);

  if (unmounted) return null;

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
        aria-label="Opening Ryuxy"
        role="status"
        onClick={handleTapDismiss}
        className="fixed inset-0 z-[9999] bg-[#05060A] flex flex-col items-center justify-center gap-3 select-none cursor-pointer"
        style={{
          animation: `rx-lux-reduced ${REDUCED_MOTION_TOTAL_MS}ms cubic-bezier(0.4, 0, 0.2, 1) forwards`,
        }}
      >
        <style>{`
          @keyframes rx-lux-reduced {
            0% { opacity: 1; }
            55% { opacity: 1; }
            100% { opacity: 0; }
          }
        `}</style>
        <div className="relative w-[92px] h-[80px]">
          <div
            className="absolute inset-0"
            style={{
              ...dragonMaskStyle,
              background: 'linear-gradient(150deg, #FAF3E0 0%, #E6C77A 68%, #B8912E 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              ...eyeMaskStyle,
              backgroundColor: '#F6E7C6',
            }}
          />
        </div>
        <span className="font-display text-[20px] font-semibold tracking-[0.26em] pl-[0.26em] bg-gradient-to-b from-[#FAF3E0] to-[#D4AF37] bg-clip-text text-transparent uppercase">
          RYUXY
        </span>
      </div>
    );
  }

  return (
    <div
      data-testid="ryuxy-launch-splash"
      data-ryu-hide="true"
      aria-label="Opening Ryuxy"
      role="status"
      onClick={handleTapDismiss}
      className={`fixed inset-0 z-[9999] bg-[#05060A] flex items-center justify-center select-none overflow-hidden cursor-pointer transition-opacity duration-150 ${
        dismissing ? 'opacity-0' : 'rx-lux-overlay'
      }`}
    >
      <style>{`
        /* Beat 1 (0ms -> 300ms): Whisper-thin 1px champagne-gold horizon filament + soft ambient bloom */
        @keyframes rx-lux-filament {
          0% { opacity: 0; transform: scaleX(0); }
          48% { opacity: 0.55; transform: scaleX(1); }
          100% { opacity: 0; transform: scaleX(1.08); }
        }
        @keyframes rx-lux-bloom {
          0% { opacity: 0; transform: scale(0.72); }
          40% { opacity: 1; transform: scale(1); }
          100% { opacity: 0.85; transform: scale(1.08); }
        }

        /* Beat 2 (160ms -> 680ms): Emblem lock-in (scale 0.82 -> 1.0) + orbital ring (-40deg -> 0deg) + sheen */
        @keyframes rx-lux-emblem {
          0% { opacity: 0; transform: scale(0.82); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes rx-lux-orbit {
          0% { opacity: 0; transform: scale(0.9) rotate(-40deg); }
          100% { opacity: 1; transform: scale(1) rotate(0deg); }
        }
        @keyframes rx-lux-sheen {
          0% { opacity: 0; transform: translate3d(-155%, 0, 0) skewX(-22deg); }
          22% { opacity: 0.92; }
          78% { opacity: 0.82; }
          100% { opacity: 0; transform: translate3d(175%, 0, 0) skewX(-22deg); }
        }

        /* Beat 3 (480ms -> 920ms): Masked tracked wordmark reveal (0.38em -> 0.26em) + kicker */
        @keyframes rx-lux-wordmark {
          0% { opacity: 0; transform: translate3d(0, 12px, 0); letter-spacing: 0.38em; padding-left: 0.38em; }
          100% { opacity: 1; transform: translate3d(0, 0, 0); letter-spacing: 0.26em; padding-left: 0.26em; }
        }
        @keyframes rx-lux-kicker {
          0% { opacity: 0; transform: translate3d(0, 6px, 0); }
          100% { opacity: 1; transform: translate3d(0, 0, 0); }
        }

        /* Beat 4 (1020ms -> 1360ms): Seamless curtain lift (scale 1.0 -> 1.04, opacity 1 -> 0) */
        @keyframes rx-lux-curtain {
          0% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(1.04); pointer-events: none; }
        }

        .rx-lux-overlay {
          animation: rx-lux-curtain 340ms cubic-bezier(0.4, 0, 0.2, 1) 1020ms forwards;
          will-change: transform, opacity;
        }
        .rx-lux-bloom {
          animation: rx-lux-bloom 680ms cubic-bezier(0.22, 1, 0.36, 1) 0ms both;
          will-change: transform, opacity;
        }
        .rx-lux-filament {
          animation: rx-lux-filament 300ms cubic-bezier(0.22, 1, 0.36, 1) 0ms both;
          will-change: transform, opacity;
        }
        .rx-lux-orbit {
          animation: rx-lux-orbit 520ms cubic-bezier(0.22, 1, 0.36, 1) 160ms both;
          will-change: transform, opacity;
        }
        .rx-lux-emblem {
          animation: rx-lux-emblem 520ms cubic-bezier(0.22, 1, 0.36, 1) 160ms both;
          will-change: transform, opacity;
        }
        .rx-lux-sheen {
          animation: rx-lux-sheen 440ms cubic-bezier(0.22, 1, 0.36, 1) 300ms both;
          will-change: transform, opacity;
        }
        .rx-lux-wordmark {
          animation: rx-lux-wordmark 440ms cubic-bezier(0.22, 1, 0.36, 1) 480ms both;
          will-change: transform, opacity;
        }
        .rx-lux-kicker {
          animation: rx-lux-kicker 340ms cubic-bezier(0.22, 1, 0.36, 1) 620ms both;
          will-change: transform, opacity;
        }
      `}</style>

      {/* Soft restrained ambient champagne radial glow blooming behind center */}
      <div
        aria-hidden="true"
        className="rx-lux-bloom pointer-events-none absolute w-[420px] h-[420px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(212, 175, 55, 0.14) 0%, rgba(212, 175, 55, 0.04) 42%, transparent 72%)',
        }}
      />

      {/* Beat 1: Whisper-thin 1px horizontal champagne-gold light filament */}
      <div
        aria-hidden="true"
        className="rx-lux-filament pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-px w-[280px] sm:w-[340px]"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(212, 175, 55, 0.65) 28%, rgba(250, 243, 224, 0.95) 50%, rgba(212, 175, 55, 0.65) 72%, transparent 100%)',
        }}
      />

      {/* Center Stage */}
      <div className="relative flex flex-col items-center justify-center">
        {/* Beat 2: Emblem + single razor-thin 1px champagne-gold orbital hairline ring */}
        <div className="relative flex items-center justify-center w-[144px] h-[144px]">
          <svg
            viewBox="0 0 144 144"
            aria-hidden="true"
            className="rx-lux-orbit pointer-events-none absolute inset-0 w-full h-full overflow-visible"
          >
            <circle
              cx="72"
              cy="72"
              r="67"
              fill="none"
              stroke="rgba(212, 175, 55, 0.36)"
              strokeWidth="1"
              strokeDasharray="116 18 68 18"
            />
            {[0, 90, 180, 270].map((deg) => (
              <line
                key={deg}
                x1="72"
                y1="1.5"
                x2="72"
                y2="8.5"
                stroke="rgba(246, 231, 198, 0.68)"
                strokeWidth="0.9"
                strokeLinecap="round"
                transform={`rotate(${deg} 72 72)`}
              />
            ))}
          </svg>

          <div className="rx-lux-emblem relative w-[94px] h-[82px]">
            <div
              className="absolute inset-0"
              style={{
                ...dragonMaskStyle,
                background: 'linear-gradient(150deg, #FAF3E0 0%, #EFE2C0 58%, #C9A34E 100%)',
                filter: 'drop-shadow(0 8px 24px rgba(212, 175, 55, 0.22))',
              }}
            />

            {/* Single crisp diagonal metallic sheen sweep masked strictly to the emblem */}
            <div className="absolute inset-0 overflow-hidden" style={dragonMaskStyle}>
              <div
                aria-hidden="true"
                className="rx-lux-sheen absolute inset-y-[-14%] left-0 w-[42%]"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255, 248, 224, 0.94) 50%, rgba(255,255,255,0) 100%)',
                }}
              />
            </div>

            {/* Warm champagne-gold eye glint */}
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                ...eyeMaskStyle,
                backgroundColor: '#F6E7C6',
                filter: 'drop-shadow(0 0 8px rgba(212, 175, 55, 0.65))',
              }}
            />
          </div>
        </div>

        {/* Beat 3: Masked tracked wordmark + muted Archive Sanctuary kicker */}
        <div className="mt-4 flex flex-col items-center gap-1.5">
          <div className="overflow-hidden">
            <div className="rx-lux-wordmark font-display text-[22px] font-semibold uppercase leading-none bg-gradient-to-b from-[#FAF3E0] via-[#F2DFB4] to-[#C8A145] bg-clip-text text-transparent">
              RYUXY
            </div>
          </div>
          <div className="rx-lux-kicker text-[9.5px] font-medium uppercase tracking-[0.28em] pl-[0.28em] text-white/40 leading-none">
            ARCHIVE SANCTUARY
          </div>
        </div>
      </div>
    </div>
  );
};
