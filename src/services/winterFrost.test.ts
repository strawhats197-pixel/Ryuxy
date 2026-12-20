import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SNOW_DUST_MAX_PX,
  advanceFreezeLevel,
  createFrostFlakes,
  createSnowDustBins,
  depositSnowOnBins,
  getFrostLayerConfig,
  relaxSnowDustBins,
  stepFrostFlake,
} from './winterFrost.ts';

function makeSeededRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('createFrostFlakes populates three distinct depth layers with cool atmospheric bounds', () => {
  const rng = makeSeededRng(101);
  const mobileCfg = getFrostLayerConfig(390);
  const flakes = createFrostFlakes(390, 844, rng);

  assert.equal(flakes.length, mobileCfg.totalCount);
  const far = flakes.filter((f) => f.layer === 0);
  const mid = flakes.filter((f) => f.layer === 1);
  const fg = flakes.filter((f) => f.layer === 2);

  assert.equal(far.length, mobileCfg.farCount);
  assert.equal(mid.length, mobileCfg.midCount);
  assert.equal(fg.length, mobileCfg.fgCount);

  for (const f of far) {
    assert.ok(f.baseAlpha >= 0.15 && f.baseAlpha <= 0.31, `far alpha out of range: ${f.baseAlpha}`);
  }
  const avgFarVy = far.reduce((s, f) => s + f.vy, 0) / far.length;
  const avgMidVy = mid.reduce((s, f) => s + f.vy, 0) / mid.length;
  const avgFgVy = fg.reduce((s, f) => s + f.vy, 0) / fg.length;

  assert.ok(avgFarVy < avgMidVy, 'mid layer must fall faster than far layer');
  assert.ok(avgMidVy < avgFgVy, 'foreground bokeh layer must fall faster than mid layer');

  const avgFarR = far.reduce((s, f) => s + f.radius, 0) / far.length;
  const avgFgR = fg.reduce((s, f) => s + f.radius, 0) / fg.length;
  assert.ok(avgFgR > avgFarR * 3, 'foreground bokeh flakes must be markedly softer/larger than far specks');
});

test('stepFrostFlake clamps large frame gaps, wraps cleanly at bottom, and returns valid shimmer alpha', () => {
  const rng = makeSeededRng(7);
  const [flake] = createFrostFlakes(400, 600, rng);
  flake.layer = 1;
  flake.y = 599;
  flake.radius = 2;
  flake.vy = 200;

  const startY = flake.y;
  const {alpha} = stepFrostFlake(flake, 2.5, 1.2, 400, 600, rng);
  assert.ok(alpha >= 0.06 && alpha <= 0.95);
  assert.ok(flake.y - startY <= 10.001, 'large frame gap dt must clamp to <= 50ms');

  stepFrostFlake(flake, 0.05, 1.25, 400, 600, rng);
  assert.ok(flake.y < 0, 'flake past bottom edge should wrap smoothly back above top');
});

test('flakes physically land on composer top edge, feather delicately, and cap below SNOW_DUST_MAX_PX', () => {
  const rng = () => 0.1; // guaranteed hit (< 0.72 mid chance)
  const [flake] = createFrostFlakes(390, 844, rng);
  flake.layer = 1;
  flake.x = 195;
  flake.y = 699;
  flake.vy = 80;
  flake.vxBase = 0;
  flake.swayAmp = 0;

  const target = {left: 16, top: 700, right: 374, bottom: 820, width: 358, height: 120};
  const step = stepFrostFlake(flake, 0.05, 0, 390, 844, rng, target);

  assert.ok(step.landedAt, 'flake crossing composer top border should register landing hit');
  assert.ok(flake.y < 0, 'landed flake should respawn above viewport');

  const bins = createSnowDustBins(24);
  for (let i = 0; i < 40; i++) {
    depositSnowOnBins(bins, 0.5, 1.0);
  }
  assert.ok(Math.max(...bins) <= SNOW_DUST_MAX_PX, 'snow dusting must stay thin and delicate');
  assert.ok(bins[11] > 0 && bins[13] > 0, 'dusting must feather smoothly into neighbors');

  const peakBeforeMelt = bins[12];
  relaxSnowDustBins(bins, 0.05, true);
  assert.ok(bins[12] < peakBeforeMelt, 'thawed dusting should subtly relax/melt');
});

test('advanceFreezeLevel creeps inward while idle and thaws smoothly when typing', () => {
  let level = 0.2;
  for (let i = 0; i < 100; i++) {
    level = advanceFreezeLevel(level, 0.1, false);
  }
  assert.equal(level, 1, 'idle box should reach full crystalline freeze');

  for (let i = 0; i < 40; i++) {
    level = advanceFreezeLevel(level, 0.05, true);
  }
  assert.ok(level < 0.25, `typing/focus should thaw inner frost cleanly, got ${level}`);
});
