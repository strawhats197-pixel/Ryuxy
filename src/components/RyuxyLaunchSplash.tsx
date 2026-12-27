import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';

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
const REDUCED_MOTION_TOTAL_MS = 240;
const DISSOLVE_DURATION_MS = 220;
const COLD_START_SESSION_KEY = 'ryuxy_cold_start_played_v6';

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
 * Obsidian Smoked-Crystal Liquid-Glass Boot Splash (#06070A):
 * - Breathing ambient radial glow tinted by active theme (`var(--rx-accent)` / `var(--rx-accent-bright)`).
 * - Centerpiece 72×72px circular smoked-crystal Liquid-Glass lens with a razor-thin
 *   1.2s orbiting theme-tinted watch-bezel rim-light arc + glowing core spark.
 * - Platinum metallic `Ryuxy` wordmark + theme-accented spark (`✦`) swept by a 1.8s
 *   diagonal liquid specular shimmer.
 * - Smooth <240ms dissolve (`scale(1.03) opacity(0)`) into the app once ready.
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

    const minMs = Math.min(maxWaitMs, Math.max(420, minDurationMs));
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
      aria-label="Opening Ryuxy"
      role="status"
      onClick={startDissolve}
      className={`fixed inset-0 z-[9999] bg-[#06070A] flex flex-col items-center justify-center select-none overflow-hidden cursor-pointer ${
        dismissing
          ? reducedMotion
            ? 'opacity-0 transition-opacity duration-200'
            : 'rx-splash-dissolve'
          : 'opacity-100'
      }`}
    >
      {/* Subtle breathing ambient radial glow tinted by active theme */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute w-[360px] h-[360px] rounded-full ${
          reducedMotion ? 'opacity-65' : 'rx-splash-glow'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(var(--accent-rgb, 225, 29, 72), 0.20) 0%, rgba(var(--accent-rgb, 225, 29, 72), 0.05) 44%, transparent 72%)',
        }}
      />

      {/* Centerpiece: 72x72px circular smoked-crystal Liquid-Glass lens + 1.2s orbiting watch-bezel arc */}
      <div className="relative w-[72px] h-[72px] flex items-center justify-center">
        {/* Frosted obsidian lens body */}
        <div
          className="absolute inset-0 rounded-full border border-white/[0.14]"
          style={{
            background:
              'radial-gradient(120% 95% at 50% 0%, rgba(var(--accent-rgb, 225, 29, 72), 0.16) 0%, transparent 58%), linear-gradient(180deg, rgba(24, 24, 30, 0.90) 0%, rgba(8, 9, 13, 0.96) 100%)',
            boxShadow:
              '0 18px 42px rgba(0, 0, 0, 0.72), 0 0 26px rgba(var(--accent-rgb, 225, 29, 72), 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.26), inset 0 -1px 0 rgba(255, 255, 255, 0.05)',
          }}
        />

        {/* Subtle inner engraved bezel ring */}
        <svg
          viewBox="0 0 72 72"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <defs>
            <linearGradient id="rx-splash-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--rx-accent, #e11d48)" stopOpacity="0" />
              <stop offset="55%" stopColor="var(--rx-accent-bright, #fb7185)" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
            </linearGradient>
          </defs>
          <circle
            cx="36"
            cy="36"
            r="34.5"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="0.9"
          />
          <g className={reducedMotion ? 'opacity-70' : 'rx-splash-bezel-orbit'} style={{transformOrigin: '36px 36px'}}>
            <circle
              cx="36"
              cy="36"
              r="34.5"
              fill="none"
              stroke="url(#rx-splash-arc-grad)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="62 155"
            />
          </g>
        </svg>

        {/* Subtle glowing core spark */}
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={`relative z-10 w-[24px] h-[24px] ${
            reducedMotion ? 'opacity-90' : 'rx-splash-core-spark'
          }`}
          style={{
            color: 'var(--rx-accent-bright, var(--rx-accent, #fb7185))',
            filter: 'drop-shadow(0 0 10px var(--rx-accent-glow, rgba(225, 29, 72, 0.55)))',
          }}
        >
          <path
            fill="currentColor"
            d="M12 1.8 14.35 9.65 22.2 12 14.35 14.35 12 22.2 9.65 14.35 1.8 12 9.65 9.65 12 1.8Z"
          />
        </svg>
      </div>

      {/* Platinum metallic wordmark + theme-accented spark with 1.8s liquid specular shimmer */}
      <div className="relative mt-5 inline-flex items-center gap-1.5 overflow-hidden px-2 py-1">
        <span className="rx-wordmark-platinum font-display text-[22px] font-bold tracking-[-0.02em] leading-none">
          Ryuxy
        </span>
        <span
          aria-hidden="true"
          className="text-[12px] -mt-2.5 leading-none"
          style={{
            color: 'var(--rx-accent-bright, var(--rx-accent, #fb7185))',
            textShadow: '0 0 12px var(--rx-accent-glow, rgba(225, 29, 72, 0.55))',
          }}
        >
          ✦
        </span>
        {!reducedMotion && (
          <span
            aria-hidden="true"
            className="rx-splash-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-[38%]"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.42) 50%, transparent 100%)',
              mixBlendMode: 'overlay',
            }}
          />
        )}
      </div>
    </div>
  );
};
