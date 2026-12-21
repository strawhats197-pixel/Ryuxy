export type MiniSkeletonAction =
  | 'running'
  | 'reading'
  | 'popcorn'
  | 'vibing'
  | 'juggle';

export const MINI_SKELETON_ACTIONS: readonly MiniSkeletonAction[] = [
  'running',
  'reading',
  'popcorn',
  'vibing',
  'juggle',
] as const;

export const MINI_SKELETON_ACTION_LABELS: Record<MiniSkeletonAction, string> = {
  running: 'Mini skeleton running',
  reading: 'Mini skeleton reading manga',
  popcorn: 'Mini skeleton eating popcorn',
  vibing: 'Mini skeleton vibing with headphones',
  juggle: 'Mini skeleton juggling its skull',
};

let lastPickedIndex = -1;

/**
 * Pure helper that picks a random action index without repeating `previousIndex`.
 */
export function pickNextSkeletonActionIndex(
  previousIndex: number,
  randomFn: () => number = Math.random,
  total: number = MINI_SKELETON_ACTIONS.length,
): number {
  if (total <= 1) return 0;
  const clampedRandom = Math.max(0, Math.min(0.999999, randomFn()));
  if (previousIndex < 0 || previousIndex >= total) {
    return Math.floor(clampedRandom * total);
  }
  const offset = 1 + Math.floor(clampedRandom * (total - 1));
  return (previousIndex + offset) % total;
}

/**
 * Module-state selector so consecutive MiniSkeletonLoader mounts never repeat
 * the exact same playful animation twice in a row.
 */
export function pickNextSkeletonAction(
  override?: MiniSkeletonAction,
): MiniSkeletonAction {
  if (override && MINI_SKELETON_ACTIONS.includes(override)) {
    lastPickedIndex = MINI_SKELETON_ACTIONS.indexOf(override);
    return override;
  }
  const nextIndex = pickNextSkeletonActionIndex(lastPickedIndex);
  lastPickedIndex = nextIndex;
  return MINI_SKELETON_ACTIONS[nextIndex];
}
