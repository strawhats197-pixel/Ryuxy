import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';

export interface RyuxyLaunchSplashProps {
  /** Whether app local state / auth hydration is ready behind the splash. */
  ready?: boolean;
  /** Minimum display duration to avoid harsh flash (fast, non-blocking). */
  minDurationMs?: number;
  /** Hard fallback timeout so slow networks never trap the user. */
  maxWaitMs?: number;
  /** Called once the exit dissolve finishes and the splash unmounts. */
  onFinished?: () => void;
}

export const DEFAULT_SPLASH_MIN_MS = 260;
export const DEFAULT_SPLASH_MAX_MS = 900;
const REDUCED_MOTION_TOTAL_MS = 180;
const DISSOLVE_DURATION_MS = 250;
const COLD_START_SESSION_KEY = 'ryuxy_cold_start_played_v7';

/**
 * Pure decision helper for when the launch splash can begin fading out.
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

function isReducedMotionActive(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.reducedMotion === 'true') {
    return true;
  }
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Quiet-luxury boot splash:
 * - Pure #000000 AMOLED / #FFFFFF Light canvas (`bg-[var(--bg-base)]`).
 * - Subtle breathing radial bloom tinted strictly behind the wordmark.
 * - Crisp "Ryuxy" wordmark fading & gently scaling in (`0.96 -> 1.0`).
 * - Single razor-thin 2px hairline shimmer progress bar underneath.
 * - Fast 250ms fade-and-dissolve exit with zero spinning rings or noisy copy.
 */
export const RyuxyLaunchSplash: React.FC<RyuxyLaunchSplashProps> = ({
  ready = true,
  minDurationMs = DEFAULT_SPLASH_MIN_MS,
  maxWaitMs = DEFAULT_SPLASH_MAX_MS,
  onFinished,
}) => {
  const [alreadyDone] = useState<boolean>(() => hasPlayedInSession());
  const [unmounted, setUnmounted] = useState<boolean>(() => hasPlayedInSession());
  const [dismissing, setDismissing] = useState(false);
  const startTimeRef = useRef<number>(Date.now());
  const finishedRef = useRef(false);
  const dissolvingRef = useRef(false);
  const reducedMotion = useMemo(() => isReducedMotionActive(), []);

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

  const startDissolve = useCallback(() => {
    if (dissolvingRef.current || finishedRef.current) return;
    dissolvingRef.current = true;
    setDismissing(true);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('rx-home-settled');
    }
    window.setTimeout(finishImmediately, DISSOLVE_DURATION_MS);
  }, [finishImmediately]);

  useEffect(() => {
    if (alreadyDone) {
      if (!finishedRef.current) {
        finishedRef.current = true;
        onFinished?.();
      }
      return;
    }

    markPlayedInSession();

    if (reducedMotion) {
      const t = window.setTimeout(startDissolve, REDUCED_MOTION_TOTAL_MS);
      return () => window.clearTimeout(t);
    }

    const minMs = Math.min(maxWaitMs, Math.max(120, minDurationMs));
    const check = () => {
      const elapsedMs = Date.now() - startTimeRef.current;
      if (shouldDismissSplash({elapsedMs, ready, minDurationMs: minMs, maxWaitMs})) {
        startDissolve();
        return true;
      }
      return false;
    };

    if (check()) return;

    const minTimer = window.setTimeout(check, Math.max(0, minMs - (Date.now() - startTimeRef.current)));
    const maxTimer = window.setTimeout(startDissolve, Math.max(0, maxWaitMs - (Date.now() - startTimeRef.current)));

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, [alreadyDone, maxWaitMs, minDurationMs, onFinished, ready, reducedMotion, startDissolve]);

  if (unmounted) return null;

  return (
    <div
      data-testid="ryuxy-launch-splash"
      data-ryu-hide="true"
      aria-label="Ryuxy"
      role="status"
      onClick={startDissolve}
      className={`fixed inset-0 z-[9999] bg-[var(--bg-base,#000000)] flex flex-col items-center justify-center select-none overflow-hidden cursor-pointer ${
        dismissing
          ? reducedMotion
            ? 'opacity-0 transition-opacity duration-200'
            : 'rx-splash-dissolve'
          : 'opacity-100'
      }`}
    >
      {/* Subtle, restrained breathing radial bloom strictly behind center mark */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute w-[260px] h-[260px] rounded-full ${
          reducedMotion ? 'opacity-50' : 'rx-splash-bloom-quiet'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(var(--accent-rgb, 225, 29, 72), 0.16) 0%, rgba(var(--accent-rgb, 225, 29, 72), 0.04) 45%, transparent 72%)',
        }}
      />

      {/* Crisp wordmark + single razor-thin 2px hairline shimmer bar */}
      <div
        className={`relative z-10 flex flex-col items-center gap-4 ${
          reducedMotion ? '' : 'rx-splash-wordmark-in'
        }`}
      >
        <div className="inline-flex items-start gap-1">
          <span className="font-display text-[32px] font-bold tracking-[-0.035em] leading-none text-[var(--rx-text,#FFFFFF)]">
            Ryuxy
          </span>
          <span
            aria-hidden="true"
            className="text-[11px] leading-none mt-0.5"
            style={{color: 'var(--rx-accent, #e11d48)'}}
          >
            ✦
          </span>
        </div>

        <div
          aria-hidden="true"
          className="relative w-[112px] h-[2px] rounded-full overflow-hidden bg-[var(--rx-border,rgba(255,255,255,0.12))]"
        >
          <span
            className={`absolute inset-y-0 left-0 w-1/2 rounded-full ${
              reducedMotion ? 'w-full opacity-60' : 'rx-splash-hairline-shimmer'
            }`}
            style={{
              background: reducedMotion
                ? 'var(--rx-accent, #e11d48)'
                : 'linear-gradient(90deg, transparent 0%, var(--rx-accent, #e11d48) 50%, transparent 100%)',
            }}
          />
        </div>
      </div>
    </div>
  );
};
