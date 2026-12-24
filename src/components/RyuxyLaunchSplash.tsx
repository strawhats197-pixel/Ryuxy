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
  /** Hard fallback timeout so slow networks never trap the user (default 1300ms). */
  maxWaitMs?: number;
  /** Called once the exit dissolve finishes and the splash unmounts. */
  onFinished?: () => void;
}

export const DEFAULT_SPLASH_MIN_MS = 1050;
export const DEFAULT_SPLASH_MAX_MS = 1300;
const REDUCED_MOTION_TOTAL_MS = 220;
const COLD_START_SESSION_KEY = 'ryuxy_cold_start_played_v4';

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
 * Flagship ~1.3s OLED Cold-Start App Opening Animation.
 * - 0ms -> 250ms: Pure #050507 OLED canvas with a razor-thin center light seam igniting in active theme accent.
 * - 250ms -> 850ms: Ryuxy dragon emblem materializes on spring curve (scale 0.86 -> 1.0) with diagonal metallic sheen + single expanding halo ring.
 * - 850ms -> 1300ms: "RYUXY" wordmark glides upward as letter-spacing locks tight (0.28em -> 0.14em), then dissolves into Home screen.
 * Strictly GPU-composited (transform/opacity), guarded by sessionStorage, tap-anywhere dismiss.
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
      : Math.min(1350, Math.max(1050, maxWaitMs));

    // Trigger subtle Home feed settle-in right as the dissolve begins (~920ms)
    const settleTimer = window.setTimeout(() => {
      if (typeof document !== 'undefined') {
        document.documentElement.classList.add('rx-home-settled');
      }
    }, Math.max(0, totalMs - 380));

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
        className="fixed inset-0 z-[9999] bg-[#050507] flex flex-col items-center justify-center gap-3 select-none cursor-pointer"
        style={{
          animation: `rx-cs-reduced ${REDUCED_MOTION_TOTAL_MS}ms ease-out forwards`,
        }}
      >
        <style>{`
          @keyframes rx-cs-reduced {
            0% { opacity: 1; }
            60% { opacity: 1; }
            100% { opacity: 0; }
          }
        `}</style>
        <div className="relative w-[96px] h-[84px]">
          <div
            className="absolute inset-0"
            style={{
              ...dragonMaskStyle,
              background: 'linear-gradient(145deg, #FFFFFF 0%, #E2E8F0 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              ...eyeMaskStyle,
              backgroundColor: 'var(--rx-accent, #e11d48)',
            }}
          />
        </div>
        <span className="font-display text-[20px] font-black tracking-[0.14em] text-white uppercase">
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
      className={`fixed inset-0 z-[9999] bg-[#050507] flex items-center justify-center select-none overflow-hidden cursor-pointer transition-opacity duration-150 ${
        dismissing ? 'opacity-0' : 'rx-cs-overlay'
      }`}
    >
      <style>{`
        /* 0ms -> 250ms: Razor-thin center light seam igniting in active theme accent */
        @keyframes rx-cs-seam {
          0% { opacity: 0; transform: scaleX(0); }
          32% { opacity: 1; transform: scaleX(1); }
          78% { opacity: 0.9; transform: scaleX(1); }
          100% { opacity: 0; transform: scaleX(1.18); }
        }

        /* 250ms -> 850ms: Dragon spring materialize + single fine expanding halo ring */
        @keyframes rx-cs-emblem {
          0% { opacity: 0; transform: scale(0.86); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes rx-cs-sheen {
          0% { opacity: 0; transform: translate3d(-150%, 0, 0) skewX(-22deg); }
          20% { opacity: 0.9; }
          80% { opacity: 0.85; }
          100% { opacity: 0; transform: translate3d(150%, 0, 0) skewX(-22deg); }
        }
        @keyframes rx-cs-halo {
          0% { opacity: 0; transform: scale(0.76); }
          22% { opacity: 0.72; }
          100% { opacity: 0; transform: scale(1.68); }
        }

        /* 850ms -> 1300ms: Wordmark glides up locking letter-spacing + smooth dissolve */
        @keyframes rx-cs-wordmark {
          0% { opacity: 0; transform: translate3d(0, 12px, 0); letter-spacing: 0.28em; padding-left: 0.28em; }
          100% { opacity: 1; transform: translate3d(0, 0, 0); letter-spacing: 0.14em; padding-left: 0.14em; }
        }
        @keyframes rx-cs-stage-exit {
          0% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(1.045); }
        }
        @keyframes rx-cs-overlay-fade {
          0%, 72% { opacity: 1; }
          100% { opacity: 0; pointer-events: none; }
        }

        .rx-cs-overlay {
          animation: rx-cs-overlay-fade 1300ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .rx-cs-stage {
          animation: rx-cs-stage-exit 340ms cubic-bezier(0.22, 1, 0.36, 1) 960ms forwards;
        }
        .rx-cs-seam {
          animation: rx-cs-seam 460ms cubic-bezier(0.22, 1, 0.36, 1) 0ms both;
        }
        .rx-cs-emblem {
          animation: rx-cs-emblem 560ms cubic-bezier(0.22, 1, 0.36, 1) 240ms both;
        }
        .rx-cs-sheen {
          animation: rx-cs-sheen 420ms cubic-bezier(0.22, 1, 0.36, 1) 420ms both;
        }
        .rx-cs-halo {
          animation: rx-cs-halo 620ms cubic-bezier(0.22, 1, 0.36, 1) 280ms both;
        }
        .rx-cs-wordmark {
          animation: rx-cs-wordmark 320ms cubic-bezier(0.22, 1, 0.36, 1) 760ms both;
        }
      `}</style>

      {/* Center Stage (zero boxed card, zero spinner, zero progress bar) */}
      <div className="rx-cs-stage relative flex flex-col items-center justify-center will-change-[transform,opacity]">
        {/* Razor-thin center light seam (0ms -> 250ms) */}
        <div
          aria-hidden="true"
          className="rx-cs-seam absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[1.5px] w-[220px] rounded-full pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, var(--rx-accent, #e11d48) 28%, #ffffff 50%, var(--rx-accent, #e11d48) 72%, transparent 100%)',
            boxShadow: '0 0 18px var(--rx-accent, #e11d48)',
          }}
        />

        {/* Single fine expanding halo ring */}
        <div
          aria-hidden="true"
          className="rx-cs-halo absolute w-[144px] h-[144px] rounded-full pointer-events-none"
          style={{
            border: '1px solid var(--rx-accent-bright, rgba(255,255,255,0.65))',
            opacity: 0,
          }}
        />

        {/* Dragon Emblem (250ms -> 850ms) */}
        <div className="rx-cs-emblem relative w-[112px] h-[97px] will-change-[transform,opacity]">
          <div
            className="absolute inset-0"
            style={{
              ...dragonMaskStyle,
              background: 'linear-gradient(150deg, #FFFFFF 0%, #ECECF4 64%, #CBD5E1 100%)',
              filter:
                'drop-shadow(0 8px 24px color-mix(in srgb, var(--rx-accent, #e11d48) 28%, transparent))',
            }}
          />

          {/* Diagonal metallic sheen sweep masked strictly to the dragon silhouette */}
          <div className="absolute inset-0 overflow-hidden" style={dragonMaskStyle}>
            <div
              aria-hidden="true"
              className="rx-cs-sheen absolute inset-y-[-10%] left-0 w-[42%]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.92) 50%, rgba(255,255,255,0) 100%)',
              }}
            />
          </div>

          {/* Theme-accent eye glow */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              ...eyeMaskStyle,
              backgroundColor: 'var(--rx-accent, #e11d48)',
              filter: 'drop-shadow(0 0 10px var(--rx-accent, #e11d48))',
            }}
          />
        </div>

        {/* RYUXY Wordmark gliding upward as tracking locks tight (0.28em -> 0.14em) */}
        <div className="rx-cs-wordmark mt-5 font-display text-[22px] font-black text-white uppercase leading-none will-change-[transform,opacity]">
          RYUXY
        </div>
      </div>
    </div>
  );
};
