import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORGE_CHOREOGRAPHY_SPECS,
  MAX_STUDIO_TILT_DEG,
  SEQUENCE_ORDER_ASC,
  classifySwipeGesture,
  computeTiltAngles,
  createSeededRng,
  getAdjacentSequence,
  hexToRgbTuple,
} from './celestialForge.ts';

test('all 10 Sequences have unique luxury horology optical signatures (1200–1350ms, 8–10 bokeh motes)', () => {
  assert.deepEqual(SEQUENCE_ORDER_ASC, [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  const keys = new Set<string>();
  for (const seq of SEQUENCE_ORDER_ASC) {
    const spec = FORGE_CHOREOGRAPHY_SPECS[seq];
    assert.ok(spec, `Missing spec for Sequence ${seq}`);
    assert.ok(!keys.has(spec.key), `Duplicate optical signature key: ${spec.key}`);
    keys.add(spec.key);
    assert.ok(spec.durationMs >= 1200 && spec.durationMs <= 1350, `Invalid duration for Seq ${seq}: ${spec.durationMs}`);
    assert.ok(spec.idleParticleCount >= 8 && spec.idleParticleCount <= 10, `Bokeh dust count out of 8..10 range for Seq ${seq}: ${spec.idleParticleCount}`);
    assert.ok(spec.spotlightOpacity >= 0.14 && spec.spotlightOpacity <= 0.26, `Spotlight too loud for Seq ${seq}: ${spec.spotlightOpacity}`);
  }
  assert.equal(FORGE_CHOREOGRAPHY_SPECS[0].idleHolographicSheen, true);
  assert.equal(FORGE_CHOREOGRAPHY_SPECS[9].idleHolographicSheen, false);
});

test('getAdjacentSequence clamps strictly at Seq 9 (prev) and Seq 0 (next)', () => {
  assert.equal(getAdjacentSequence(9, 'prev'), 9);
  assert.equal(getAdjacentSequence(9, 'next'), 8);
  assert.equal(getAdjacentSequence(5, 'prev'), 6);
  assert.equal(getAdjacentSequence(5, 'next'), 4);
  assert.equal(getAdjacentSequence(0, 'prev'), 1);
  assert.equal(getAdjacentSequence(0, 'next'), 0);
});

test('classifySwipeGesture enforces |dx| > 48 and |dx| > |dy| * 1.4', () => {
  assert.equal(classifySwipeGesture(-120, 10), 'left');
  assert.equal(classifySwipeGesture(120, -10), 'right');
  assert.equal(classifySwipeGesture(-48, 0), null);
  assert.equal(classifySwipeGesture(30, 0), null);
  assert.equal(classifySwipeGesture(-70, 60), null);
  assert.equal(classifySwipeGesture(80, 58), null);
  assert.equal(classifySwipeGesture(90, 20), 'right');
});

test('computeTiltAngles clamps smoothly within +/-10 degrees and derives live sheen angle', () => {
  assert.equal(MAX_STUDIO_TILT_DEG, 10);
  const center = computeTiltAngles(0, 0);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);
  assert.equal(center.glareX, 50);
  assert.equal(center.glareY, 50);
  assert.equal(center.sheenDeg, 118);

  const extreme = computeTiltAngles(4.2, -3.5);
  assert.equal(extreme.rotateX, 10);
  assert.equal(extreme.rotateY, 10);
  assert.equal(extreme.glareX, 100);
  assert.equal(extreme.glareY, 0);
  assert.ok(extreme.sheenDeg > center.sheenDeg);
});

test('seeded RNG is deterministic and hexToRgbTuple converts valid 6-char hex', () => {
  const a = createSeededRng(42);
  const b = createSeededRng(42);
  assert.equal(a(), b());
  assert.equal(a(), b());
  assert.equal(hexToRgbTuple('#E11D48'), '225, 29, 72');
  assert.equal(hexToRgbTuple('invalid'), '255, 255, 255');
});
