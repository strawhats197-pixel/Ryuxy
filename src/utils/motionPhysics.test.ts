import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LENS_STRETCH,
  MOTION_CURVES,
  MOTION_TIMING,
  buildGlidingLensTransform,
  computeFollowThroughDelayMs,
  computeStaggerDelayMs,
  isWithinMotionBudget,
  resolvePopoverTransformOrigin,
} from './motionPhysics.ts';

describe('motionPhysics helpers', () => {
  it('enforces routine (<260ms) and sheet/menu (<=340ms) timing budgets with spring curves', () => {
    assert.equal(isWithinMotionBudget(MOTION_TIMING.fastMs, 'routine'), true);
    assert.equal(isWithinMotionBudget(MOTION_TIMING.standardMs, 'routine'), true);
    assert.equal(isWithinMotionBudget(MOTION_TIMING.sheetMs, 'sheet'), true);
    assert.equal(isWithinMotionBudget(MOTION_TIMING.menuMs, 'sheet'), true);
    assert.equal(isWithinMotionBudget(420, 'sheet'), false);
    assert.equal(MOTION_CURVES.elastic, 'cubic-bezier(0.32, 1.18, 0.36, 1)');
    assert.equal(MOTION_CURVES.settle, 'cubic-bezier(0.22, 1, 0.36, 1)');
  });

  it('caps stagger delays so long lists reveal briskly', () => {
    assert.equal(computeStaggerDelayMs(0), 0);
    assert.equal(computeStaggerDelayMs(-2), 0);
    assert.equal(computeStaggerDelayMs(1), 22);
    assert.equal(computeStaggerDelayMs(4), 88);
    assert.equal(computeStaggerDelayMs(20), MOTION_TIMING.staggerMaxMs);
  });

  it('computes chevron follow-through offset cleanly after parent row', () => {
    assert.equal(computeFollowThroughDelayMs(0), 30);
    assert.equal(computeFollowThroughDelayMs(2), 74);
  });

  it('resolves exact popover transform-origin anchored to trigger edge', () => {
    assert.equal(resolvePopoverTransformOrigin('left', false), 'left top');
    assert.equal(resolvePopoverTransformOrigin('right', false), 'right top');
    assert.equal(resolvePopoverTransformOrigin('left', true), 'left bottom');
    assert.equal(resolvePopoverTransformOrigin('right', true), 'right bottom');
  });

  it('builds GPU-composited translate3d squash-and-stretch lens transforms', () => {
    assert.equal(
      buildGlidingLensTransform(1, true),
      `translate3d(100%, 0, 0) scaleX(${LENS_STRETCH.scaleX}) scaleY(${LENS_STRETCH.scaleY})`
    );
    assert.equal(
      buildGlidingLensTransform(2, false),
      'translate3d(200%, 0, 0) scaleX(1) scaleY(1)'
    );
    assert.equal(
      buildGlidingLensTransform(-1, false),
      'translate3d(0%, 0, 0) scaleX(1) scaleY(1)'
    );
  });
});
