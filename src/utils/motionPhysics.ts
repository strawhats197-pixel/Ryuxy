/**
 * Pure 60fps GPU-friendly motion constants & timing helpers for Ryuxy.
 * Enforces Doherty threshold (<100ms feedback, <300ms routine transitions,
 * capped stagger reveals, and subtle squash-and-stretch bounds).
 */

export const MOTION_TIMING = {
  /** Snappy feedback for tabs, filter pills, toggles, dropdowns */
  fastMs: 180,
  /** Routine UI transitions (segmented tracks, active lens glides) */
  standardMs: 240,
  /** Slightly richer spring settle for menus & sheets (capped <=340ms) */
  sheetMs: 300,
  /** Grown Profile menu card expansion/reversal */
  menuMs: 310,
  /** Trailing chevron / icon follow-through offset */
  followThroughMs: 30,
  /** Delay between staggered rows/items */
  staggerStepMs: 22,
  /** Hard cap so total staggered reveal stays brisk (<280ms) */
  staggerMaxMs: 180,
} as const;

export const MOTION_CURVES = {
  /** Subtle elastic settle (no cartoonish bounce) */
  elastic: 'cubic-bezier(0.32, 1.18, 0.36, 1)',
  /** Crisp slow-in, slow-out exit & settle */
  settle: 'cubic-bezier(0.22, 1, 0.36, 1)',
  /** Snappy press release */
  press: 'cubic-bezier(0.2, 0.9, 0.25, 1)',
} as const;

export const LENS_STRETCH = {
  scaleX: 1.08,
  scaleY: 0.95,
  restX: 1,
  restY: 1,
} as const;

/**
 * Computes capped stagger delay (ms) for child rows/options so reveals remain
 * crisp and responsive regardless of list length.
 */
export function computeStaggerDelayMs(
  index: number,
  stepMs: number = MOTION_TIMING.staggerStepMs,
  maxMs: number = MOTION_TIMING.staggerMaxMs
): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  const safeStep = Math.max(0, stepMs);
  const safeMax = Math.max(0, maxMs);
  return Math.min(Math.round(index * safeStep), safeMax);
}

/**
 * Resolves the CSS transform-origin string for an anchored popover/dropdown
 * so menus always bloom directly from their trigger control's edge.
 */
export function resolvePopoverTransformOrigin(
  align: 'left' | 'right',
  openUpward: boolean
): string {
  const x = align === 'right' ? 'right' : 'left';
  const y = openUpward ? 'bottom' : 'top';
  return `${x} ${y}`;
}

/**
 * Builds the GPU-composited translate3d + squash-and-stretch transform string
 * for a gliding segmented pill lens.
 */
export function buildGlidingLensTransform(
  activeIndex: number,
  isStretching: boolean
): string {
  const safeIdx = Number.isFinite(activeIndex) ? Math.max(0, activeIndex) : 0;
  const sx = isStretching ? LENS_STRETCH.scaleX : LENS_STRETCH.restX;
  const sy = isStretching ? LENS_STRETCH.scaleY : LENS_STRETCH.restY;
  return `translate3d(${safeIdx * 100}%, 0, 0) scaleX(${sx}) scaleY(${sy})`;
}

/**
 * Computes the follow-through delay for an icon/chevron settling just after its
 * parent row or card arrives.
 */
export function computeFollowThroughDelayMs(
  rowIndex: number,
  followThroughMs: number = MOTION_TIMING.followThroughMs
): number {
  return computeStaggerDelayMs(rowIndex) + Math.max(0, Math.round(followThroughMs));
}

/**
 * Checks whether a routine duration respects the Doherty-era UX budget (<=340ms).
 */
export function isWithinMotionBudget(durationMs: number, kind: 'routine' | 'sheet' = 'routine'): boolean {
  if (!Number.isFinite(durationMs) || durationMs < 0) return false;
  return kind === 'routine' ? durationMs <= 260 : durationMs <= 340;
}
