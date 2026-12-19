export const HAPTIC_INCREMENT_MS = 12;
export const HAPTIC_COMPLETE_PATTERN: number[] = [18, 30, 28];

/**
 * Safely triggers subtle device vibration on supported browsers/Android WebViews.
 * Never throws and is a no-op when explicitly disabled or unsupported.
 */
export function triggerHaptic(pattern: number | number[], enabled?: boolean): boolean {
  if (enabled === false) return false;
  try {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (!nav || typeof nav.vibrate !== 'function') return false;
    return Boolean(nav.vibrate(pattern));
  } catch {
    return false;
  }
}
