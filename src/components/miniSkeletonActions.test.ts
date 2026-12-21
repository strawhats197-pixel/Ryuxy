import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MINI_SKELETON_ACTIONS,
  pickNextSkeletonAction,
  pickNextSkeletonActionIndex,
} from './miniSkeletonActions';

test('defines all 5 playful skeleton actions', () => {
  assert.equal(MINI_SKELETON_ACTIONS.length, 5);
  assert.deepEqual(MINI_SKELETON_ACTIONS, [
    'running',
    'reading',
    'popcorn',
    'vibing',
    'juggle',
  ]);
});

test('first pick (previousIndex = -1) covers full action range', () => {
  assert.equal(pickNextSkeletonActionIndex(-1, () => 0), 0);
  assert.equal(pickNextSkeletonActionIndex(-1, () => 0.45), 2);
  assert.equal(pickNextSkeletonActionIndex(-1, () => 0.999999), 4);
  assert.equal(pickNextSkeletonActionIndex(-1, () => 1), 4);
});

test('never repeats the previous action index across edge RNG values', () => {
  for (let prev = 0; prev < MINI_SKELETON_ACTIONS.length; prev++) {
    for (const r of [0, 0.1, 0.25, 0.5, 0.75, 0.9999, 1.5, -0.2]) {
      const next = pickNextSkeletonActionIndex(prev, () => r);
      assert.notEqual(next, prev, `expected next !== ${prev} for r=${r}`);
      assert.ok(next >= 0 && next < MINI_SKELETON_ACTIONS.length);
    }
  }
});

test('module-level selector never repeats twice in a row over 200 mounts', () => {
  let prev = pickNextSkeletonAction();
  const seen = new Set([prev]);
  for (let i = 0; i < 200; i++) {
    const next = pickNextSkeletonAction();
    assert.notEqual(next, prev, `repeated action ${next} on iteration ${i}`);
    seen.add(next);
    prev = next;
  }
  assert.equal(seen.size, 5, 'expected all 5 actions to appear across 200 mounts');
});

test('override action is respected and seeds subsequent non-repeating pick', () => {
  const chosen = pickNextSkeletonAction('popcorn');
  assert.equal(chosen, 'popcorn');
  const next = pickNextSkeletonAction();
  assert.notEqual(next, 'popcorn');
});
