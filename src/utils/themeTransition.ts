import { flushSync } from 'react-dom';

export type BgMode = 'amoled' | 'light';

export interface TransitionOrigin {
  x: number;
  y: number;
}

const FALLBACK_DURATION_MS = 340;
let fallbackTimer: number | null = null;

function isMotionReduced(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.dataset.reducedMotion === 'true') {
    return true;
  }
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Triggers a smooth AMOLED Dark <-> Light mode switch using the View Transitions API
 * circular clip-path reveal expanding from the tapped toggle's (x, y) coordinates.
 * Falls back cleanly to a 320ms GPU-friendly surface crossfade when unavailable.
 */
export function runModeSwitchTransition(
  nextMode: BgMode,
  apply: () => void,
  origin?: TransitionOrigin | null
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    apply();
    return;
  }

  const root = document.documentElement;
  if (isMotionReduced()) {
    apply();
    return;
  }

  const startVT = (
    document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
      };
    }
  ).startViewTransition;

  if (typeof startVT === 'function') {
    const x =
      origin && Number.isFinite(origin.x) ? origin.x : window.innerWidth / 2;
    const y =
      origin && Number.isFinite(origin.y) ? origin.y : window.innerHeight / 2;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    root.dataset.vtMode = '1';
    try {
      const transition = startVT.call(document, () => {
        flushSync(() => {
          apply();
        });
        root.setAttribute('data-bg-mode', nextMode);
      });

      transition.ready
        .then(() => {
          root.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 420,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        })
        .catch(() => {
          // ignore if transition was aborted by a rapid repeat tap
        });

      transition.finished
        .catch(() => {
          // ignore aborted transitions
        })
        .finally(() => {
          delete root.dataset.vtMode;
        });
      return;
    } catch {
      delete root.dataset.vtMode;
    }
  }

  // Fallback crossfade for browsers/WebViews without View Transitions
  if (fallbackTimer !== null) {
    window.clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }
  root.classList.add('rx-mode-crossfade');
  apply();
  root.setAttribute('data-bg-mode', nextMode);
  fallbackTimer = window.setTimeout(() => {
    root.classList.remove('rx-mode-crossfade');
    fallbackTimer = null;
  }, FALLBACK_DURATION_MS);
}
