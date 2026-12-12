import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  RAPHAEL_CYCLE_SECONDS,
  clamp01,
  computeRaphaelSigilFrame,
  normalizeCycleTime,
} from './raphaelSigilTimeline.ts';

describe('raphaelSigilTimeline', () => {
  it('normalizes negative and overflow cycle timestamps cleanly into [0, 6)', () => {
    assert.equal(normalizeCycleTime(0), 0);
    assert.equal(normalizeCycleTime(RAPHAEL_CYCLE_SECONDS), 0);
    assert.ok(Math.abs(normalizeCycleTime(-0.5) - 5.5) < 1e-9);
    assert.ok(Math.abs(normalizeCycleTime(12.25) - 0.25) < 1e-9);
    assert.equal(clamp01(Number.NaN), 0);
  });

  it('activates the 6-filament bloom and thin golden ring at 00:00-00:50', () => {
    const f = computeRaphaelSigilFrame(0.45);
    assert.equal(f.phase, 'bloom');
    assert.ok(f.bloomVis > 0.9, `expected bloomVis > 0.9, got ${f.bloomVis}`);
    assert.ok(f.goldRingVis > 0.9, `expected goldRingVis > 0.9, got ${f.goldRingVis}`);
    assert.equal(f.sigilVis, 0);
    assert.equal(f.vortexVis, 0);
  });

  it('activates the golden brushstroke crescent swirl and descending downward spear around 00:01', () => {
    const f = computeRaphaelSigilFrame(1.05);
    assert.equal(f.phase, 'swirl_in');
    assert.ok(f.brushSwirlInVis > 0.9, `expected brushSwirlInVis > 0.9, got ${f.brushSwirlInVis}`);
    assert.ok(f.spearVis > 0.9, `expected spearVis > 0.9, got ${f.spearVis}`);
    assert.ok(f.spearDropOffset > 0.5 && f.spearDropOffset < 1, 'spear should be descending');
  });

  it('holds the locked winged crescent, spear, and ribbon tassel cleanly across 00:02-00:04', () => {
    for (const ts of [2.1, 3.0, 4.0]) {
      const f = computeRaphaelSigilFrame(ts);
      assert.equal(f.phase, 'locked');
      assert.equal(f.sigilVis, 1);
      assert.equal(f.spearVis, 1);
      assert.equal(f.spearDropOffset, 0);
      assert.equal(f.wingSpread, 1);
      assert.equal(f.tasselExtend, 1);
      assert.ok(f.motesAlpha > 0.95);
    }
  });

  it('transitions into the golden crescent dissolve vortex at 00:05 and drifting sparkles at 00:06', () => {
    const f5 = computeRaphaelSigilFrame(5.05);
    assert.equal(f5.phase, 'dissolve_vortex');
    assert.ok(f5.vortexVis > 0.9, `expected vortexVis > 0.9, got ${f5.vortexVis}`);
    assert.equal(f5.sigilVis, 0);

    const f56 = computeRaphaelSigilFrame(5.55);
    assert.equal(f56.phase, 'sparkles');
    assert.ok(f56.disperseVis > 0.85, `expected disperseVis > 0.85, got ${f56.disperseVis}`);
    assert.ok(f56.disperseProgress > 0.5);
  });

  it('loops seamlessly across the 6.0s -> 0.0s boundary with bounded opacities', () => {
    const endFrame = computeRaphaelSigilFrame(5.99);
    const startFrame = computeRaphaelSigilFrame(0.01);
    assert.ok(endFrame.disperseVis < 0.05);
    assert.ok(endFrame.vortexVis === 0);
    assert.ok(startFrame.bloomVis < 0.05);

    for (let i = 0; i <= 120; i++) {
      const f = computeRaphaelSigilFrame((i / 120) * RAPHAEL_CYCLE_SECONDS);
      for (const v of [
        f.bloomVis,
        f.goldRingVis,
        f.brushSwirlInVis,
        f.spearVis,
        f.spearDropOffset,
        f.sigilVis,
        f.motesAlpha,
        f.vortexVis,
        f.disperseVis,
        f.disperseProgress,
      ]) {
        assert.ok(v >= 0 && v <= 1, `out-of-range value ${v} at t=${f.t}`);
      }
    }
  });
});
