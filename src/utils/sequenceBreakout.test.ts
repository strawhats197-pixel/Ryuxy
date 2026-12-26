import test from 'node:test';
import assert from 'node:assert/strict';
import {LEVEL_EMBLEM_ORDER, COLLECTOR_EMBLEMS} from '../services/collectorEmblems';
import {getWaveEvolutionProfile} from '../services/part2Logic';
import {
  buildOctagramPoints,
  buildRegularPolygonPoints,
  getBreakoutFrameSpec,
  PERIMETER_PARTICLE_SEEDS,
  REPLAY_ASSEMBLY_TIMINGS,
} from './sequenceBreakout';

test('all 10 Sequence ranks have unique breakout specs and clean particle configurations', () => {
  const frameStyles = new Set<string>();
  for (const key of LEVEL_EMBLEM_ORDER) {
    const spec = getBreakoutFrameSpec(key);
    assert.equal(spec.key, key);
    frameStyles.add(spec.frameStyle);
    assert.ok(spec.particleCount >= 0 && spec.particleCount <= 6);
    assert.equal(spec.particleColors.length, 3);
  }
  assert.equal(frameStyles.size, 10, 'Every Sequence 9 -> 0 should have its own breakout frame style');

  assert.equal(getBreakoutFrameSpec('otaku').frameStyle, 'halo_frost');
  assert.equal(getBreakoutFrameSpec('otaku').cardinalSpireCount, 4);
  assert.equal(getBreakoutFrameSpec('otaku').diagonalPipCount, 4);
  assert.equal(getBreakoutFrameSpec('otaku').vertexPipCount, 0);
  assert.equal(getBreakoutFrameSpec('otaku').particleMode, 'frost_stars');

  assert.equal(getBreakoutFrameSpec('conqueror').frameStyle, 'halo_garnet');
  assert.equal(getBreakoutFrameSpec('conqueror').cardinalSpireCount, 4);
  assert.equal(getBreakoutFrameSpec('conqueror').diagonalPipCount, 4);
  assert.equal(getBreakoutFrameSpec('conqueror').particleMode, 'crimson_embers');

  assert.equal(getBreakoutFrameSpec('transcended').frameStyle, 'halo_sapphire');
  assert.equal(getBreakoutFrameSpec('transcended').cardinalSpireCount, 4);
  assert.equal(getBreakoutFrameSpec('transcended').diagonalPipCount, 4);
  assert.equal(getBreakoutFrameSpec('transcended').particleMode, 'astral_stars');

  assert.equal(getBreakoutFrameSpec('emperor').frameStyle, 'halo_sovereign_gold');
  assert.equal(getBreakoutFrameSpec('emperor').cardinalSpireCount, 4);
  assert.equal(getBreakoutFrameSpec('emperor').diagonalPipCount, 4);
  assert.equal(getBreakoutFrameSpec('emperor').particleMode, 'imperial_sparks');

  assert.equal(getBreakoutFrameSpec('sentinel').frameStyle, 'sentinel_hex');
  assert.equal(getBreakoutFrameSpec('monarch').frameStyle, 'monarch_sovereign');
});

test('polygon & octagram breakout paths stay strictly outside the 60px circular medallion radius', () => {
  const hexPts = buildRegularPolygonPoints(6, 70.6, 60, 60, -90)
    .split(' ')
    .map((p) => p.split(',').map(Number));
  assert.equal(hexPts.length, 6);
  for (let i = 0; i < hexPts.length; i += 1) {
    const [x1, y1] = hexPts[i];
    const [x2, y2] = hexPts[(i + 1) % hexPts.length];
    const midDist = Math.hypot((x1 + x2) / 2 - 60, (y1 + y2) / 2 - 60);
    assert.ok(midDist >= 60.5, `Hex edge midpoint must clear r=60, got ${midDist.toFixed(2)}`);
  }

  const octPts = buildOctagramPoints(69.6, 62.4, 60, 60)
    .split(' ')
    .map((p) => p.split(',').map(Number));
  assert.equal(octPts.length, 16);
  for (const [x, y] of octPts) {
    const dist = Math.hypot(x - 60, y - 60);
    assert.ok(dist >= 62.0, `Octagram vertex must clear r=60, got ${dist.toFixed(2)}`);
  }
});

test('Replay Assembly stage timings follow the 4-stage lock-in sequence', () => {
  assert.equal(REPLAY_ASSEMBLY_TIMINGS.outerFrameStartMs, 0);
  assert.equal(REPLAY_ASSEMBLY_TIMINGS.outerFrameDurationMs, 380);
  assert.equal(REPLAY_ASSEMBLY_TIMINGS.spiresStartMs, 140);
  assert.equal(REPLAY_ASSEMBLY_TIMINGS.spiresStartMs + REPLAY_ASSEMBLY_TIMINGS.spiresDurationMs, 480);
  assert.equal(REPLAY_ASSEMBLY_TIMINGS.coreStartMs, 220);
  assert.equal(REPLAY_ASSEMBLY_TIMINGS.coreStartMs + REPLAY_ASSEMBLY_TIMINGS.coreDurationMs, 580);
  assert.equal(REPLAY_ASSEMBLY_TIMINGS.ambientStartMs, 500);
  assert.equal(REPLAY_ASSEMBLY_TIMINGS.idleFloatDurationMs, 4500);
});

test('perimeter sparkle seeds stay strictly clear of N/E/S/W cardinal diamond spikes', () => {
  assert.ok(PERIMETER_PARTICLE_SEEDS.length >= 6);
  for (const s of PERIMETER_PARTICLE_SEEDS) {
    const collidesNorthSouth = Math.abs(s.leftPct - 50) < 15 && (s.topPct < 15 || s.topPct > 85);
    const collidesEastWest = Math.abs(s.topPct - 50) < 15 && (s.leftPct < 15 || s.leftPct > 85);
    assert.ok(
      !collidesNorthSouth && !collidesEastWest,
      `Sparkle seed (${s.leftPct}, ${s.topPct}) collides with a cardinal spike`
    );
  }
});

test('updated emblem titles, swap mappings, and descriptions match the artwork with zero stale text', () => {
  assert.equal(COLLECTOR_EMBLEMS.otaku.materialName, 'Arctic Sapphire & Brushed Titanium');
  assert.equal(COLLECTOR_EMBLEMS.otaku.insigniaLabel, 'Sculpted Aegis Shield & Sapphire Core');
  assert.equal(
    COLLECTOR_EMBLEMS.otaku.description,
    'A layered brushed-titanium aegis guarding a razor-cut arctic sapphire star.'
  );
  assert.equal(COLLECTOR_EMBLEMS.conqueror.materialName, 'Midnight Cobalt');
  assert.equal(COLLECTOR_EMBLEMS.conqueror.insigniaLabel, 'Sculpted War-Crown & Cobalt Core');
  assert.equal(
    COLLECTOR_EMBLEMS.conqueror.description,
    'A forged brushed-platinum war-crown enthroned around a blazing midnight-cobalt sapphire.'
  );
  assert.equal(COLLECTOR_EMBLEMS.transcended.materialName, 'Imperial Emerald & Obsidian');
  assert.equal(COLLECTOR_EMBLEMS.transcended.insigniaLabel, 'Imperial Emerald Filigree Compass');
  assert.equal(
    COLLECTOR_EMBLEMS.transcended.description,
    'Ascending through uncharted tiers beneath a radiant imperial-emerald compass star.'
  );
  assert.equal(COLLECTOR_EMBLEMS.emperor.materialName, 'Monarch Violet & Void Obsidian');
  assert.equal(COLLECTOR_EMBLEMS.emperor.insigniaLabel, 'Obsidian Astrolabe & Monarch Violet Prism');
  assert.equal(
    COLLECTOR_EMBLEMS.emperor.description,
    'Forged in primordial shadow — pitch-black obsidian arcs cradling an abyssal monarch-violet prism.'
  );
  assert.equal(COLLECTOR_EMBLEMS.elite.title, 'Saint');
  assert.equal(COLLECTOR_EMBLEMS.elite.sequenceNumber, 5);
  assert.equal(COLLECTOR_EMBLEMS.elite.imageSrc, '/crests/elite.png');
  assert.equal(COLLECTOR_EMBLEMS.mythic.title, 'Beyonder');
  assert.equal(COLLECTOR_EMBLEMS.mythic.sequenceNumber, 3);
  assert.equal(COLLECTOR_EMBLEMS.mythic.imageSrc, '/crests/emperor.png');

  assert.equal(COLLECTOR_EMBLEMS.emperor.midHex, '#7C3AED');
  assert.equal(COLLECTOR_EMBLEMS.emperor.lightHex, '#C084FC');
  assert.equal(COLLECTOR_EMBLEMS.emperor.deepHex, '#2E1065');
  assert.ok(getBreakoutFrameSpec('emperor').particleColors.includes('#9333EA'));
  assert.ok(!/D4AF37|FDE68A|F59E0B|451A03/i.test(`${COLLECTOR_EMBLEMS.emperor.lightHex} ${COLLECTOR_EMBLEMS.emperor.midHex} ${COLLECTOR_EMBLEMS.emperor.deepHex} ${getBreakoutFrameSpec('emperor').particleColors.join(' ')}`));
  assert.equal(COLLECTOR_EMBLEMS.transcended.midHex, '#059669');
  assert.equal(COLLECTOR_EMBLEMS.conqueror.midHex, '#6366F1');
  assert.equal(COLLECTOR_EMBLEMS.otaku.midHex, '#38BDF8');

  assert.equal(getWaveEvolutionProfile('otaku').effectLabel, 'arctic sapphire pulse');
  assert.equal(getWaveEvolutionProfile('conqueror').effectLabel, 'cobalt dual-stream');
  assert.equal(getWaveEvolutionProfile('transcended').effectLabel, 'forest emerald surge');
  assert.equal(getWaveEvolutionProfile('emperor').effectLabel, 'abyssal monarch violet shimmer');
});
