import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HAPTIC_COMPLETE_PATTERN,
  HAPTIC_INCREMENT_MS,
  triggerHaptic,
} from './haptics';
import {
  computePullOffset,
  PULL_TO_REFRESH_THRESHOLD_PX,
  shouldEngagePullToRefresh,
} from '../hooks/usePullToRefresh';
import {RYUXY_WEBSITE_URL} from './appMeta';

test('triggerHaptic respects enabled=false and invokes navigator.vibrate safely', () => {
  const originalNavigator = globalThis.navigator;
  const calls: Array<number | number[]> = [];
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      vibrate: (pattern: number | number[]) => {
        calls.push(pattern);
        return true;
      },
    },
  });

  try {
    assert.equal(triggerHaptic(HAPTIC_INCREMENT_MS, false), false);
    assert.equal(calls.length, 0);

    assert.equal(triggerHaptic(HAPTIC_INCREMENT_MS, true), true);
    assert.equal(triggerHaptic(HAPTIC_COMPLETE_PATTERN), true);
    assert.deepEqual(calls, [12, [18, 30, 28]]);
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: originalNavigator,
    });
  }
});

test('shouldEngagePullToRefresh blocks scrolled, upward, and horizontal carousel gestures', () => {
  assert.equal(
    shouldEngagePullToRefresh({startScrollY: 0, currentScrollY: 0, dx: 4, dy: 40}),
    true
  );
  assert.equal(
    shouldEngagePullToRefresh({startScrollY: 2, currentScrollY: 1, dx: 0, dy: 70}),
    true
  );
  assert.equal(
    shouldEngagePullToRefresh({startScrollY: 10, currentScrollY: 10, dx: 0, dy: 80}),
    false
  );
  assert.equal(
    shouldEngagePullToRefresh({startScrollY: 0, currentScrollY: 12, dx: 0, dy: 80}),
    false
  );
  assert.equal(
    shouldEngagePullToRefresh({startScrollY: 0, currentScrollY: 0, dx: 0, dy: -20}),
    false
  );
  assert.equal(
    shouldEngagePullToRefresh({startScrollY: 0, currentScrollY: 0, dx: 45, dy: 20}),
    false
  );
  assert.equal(PULL_TO_REFRESH_THRESHOLD_PX, 68);
  assert.equal(computePullOffset(-10), 0);
  assert.ok(computePullOffset(80) > 0 && computePullOffset(500) <= 96);
});

test('RYUXY_WEBSITE_URL uses branded Vercel domain', () => {
  assert.equal(RYUXY_WEBSITE_URL, 'https://ryuxyapp.vercel.app/');
});
