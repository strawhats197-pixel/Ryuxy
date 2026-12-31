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
  assert.equal(COLLECTOR_EMBLEMS.newbie.title, 'Initiate');
  assert.equal(COLLECTOR_EMBLEMS.newbie.imageSrc, '/crests/initiate.png?v=3');
  assert.equal(COLLECTOR_EMBLEMS.wanderer.imageSrc, '/crests/wanderer.png?v=3');
  assert.equal(COLLECTOR_EMBLEMS.otaku.imageSrc, '/crests/awakened.png?v=3');
  assert.equal(COLLECTOR_EMBLEMS.conqueror.imageSrc, '/crests/conqueror.png?v=3');
  assert.equal(COLLECTOR_EMBLEMS.elite.title, 'Saint');
  assert.equal(COLLECTOR_EMBLEMS.elite.sequenceNumber, 5);
  assert.equal(COLLECTOR_EMBLEMS.elite.imageSrc, '/crests/saint.png?v=3');
  assert.equal(COLLECTOR_EMBLEMS.transcended.title, 'Ascendant');
  assert.equal(COLLECTOR_EMBLEMS.transcended.imageSrc, '/crests/ascendant.png?v=3');
  assert.equal(COLLECTOR_EMBLEMS.mythic.title, 'Eternal');
  assert.equal(COLLECTOR_EMBLEMS.mythic.sequenceNumber, 3);
  assert.equal(COLLECTOR_EMBLEMS.mythic.imageSrc, '/crests/eternal.png?v=3');
  assert.equal(COLLECTOR_EMBLEMS.seeker.title, 'Beyonder');
  assert.equal(COLLECTOR_EMBLEMS.seeker.sequenceNumber, 2);
  assert.equal(COLLECTOR_EMBLEMS.seeker.imageSrc, '/crests/beyonder.png?v=3');
  assert.equal(COLLECTOR_EMBLEMS.emperor.title, 'Primordial');
  assert.equal(COLLECTOR_EMBLEMS.emperor.imageSrc, '/crests/primordial.png?v=3');
  assert.equal(COLLECTOR_EMBLEMS.transcended_apex.title, 'Transcended');
  assert.equal(COLLECTOR_EMBLEMS.transcended_apex.imageSrc, '/crests/transcended.png?v=3');

  assert.equal(
    COLLECTOR_EMBLEMS.newbie.description,
    'Enhanced minimalist 4-point faceted clear quartz star on a smooth steel-platinum dial.'
  );
  assert.equal(
    COLLECTOR_EMBLEMS.wanderer.description,
    'Eight-point glacial teal star crest.'
  );
  assert.equal(
    COLLECTOR_EMBLEMS.otaku.description,
    'Sculpted awakening eye with arctic sapphire brow inlays.'
  );
  assert.equal(
    COLLECTOR_EMBLEMS.conqueror.description,
    'Bold three-peak crown with crimson accents and a diamond-cut ruby core.'
  );
  assert.equal(
    COLLECTOR_EMBLEMS.elite.description,
    'Hexagonal step-cut sunrise coral-copper sapphire with a soft inner glow.'
  );
  assert.equal(
    COLLECTOR_EMBLEMS.transcended.description,
    'Sovereign golden eagle with a honey-amber core.'
  );
  assert.equal(
    COLLECTOR_EMBLEMS.mythic.description,
    'Flowing emerald crystal infinity ribbon.'
  );
  assert.equal(
    COLLECTOR_EMBLEMS.seeker.description,
    'White moonstone-diamond eight-point star framed by golden orbital ellipses.'
  );
  assert.equal(
    COLLECTOR_EMBLEMS.emperor.description,
    'Five fanning obsidian swords with an electric royal-violet crystal core.'
  );
  assert.equal(
    COLLECTOR_EMBLEMS.transcended_apex.description,
    'Sovereign wings, floating crown, and ruby four-point star shield.'
  );

  // Zero red/orange/gold bleed into Seq 3 Eternal (Pure Emerald & Obsidian-Titanium)
  const eternalPalette = `${COLLECTOR_EMBLEMS.mythic.lightHex} ${COLLECTOR_EMBLEMS.mythic.midHex} ${COLLECTOR_EMBLEMS.mythic.deepHex} ${getBreakoutFrameSpec('mythic').particleColors.join(' ')}`;
  assert.ok(!/DC2626|E11D48|9F1239|991B1B|EA580C|C2410C|FB923C/i.test(eternalPalette));
  assert.ok(getBreakoutFrameSpec('mythic').particleColors.includes('#10B981'));
  assert.ok(getBreakoutFrameSpec('mythic').particleColors.includes('#374151'));

  assert.equal(COLLECTOR_EMBLEMS.emperor.midHex, '#7C3AED');
  assert.ok(getBreakoutFrameSpec('emperor').particleColors.includes('#A855F7'));
  assert.ok(getBreakoutFrameSpec('emperor').particleColors.includes('#0F0C29'));
  assert.deepEqual(getBreakoutFrameSpec('conqueror').particleColors, ['#991B1B', '#71717A', '#52525B']);
  assert.deepEqual(getBreakoutFrameSpec('transcended_apex').particleColors, ['#D9BA78', '#FDE68A', '#9F1239']);

  assert.equal(getWaveEvolutionProfile('otaku').effectLabel, 'arctic sapphire & frost cyan pulse');
  assert.equal(getWaveEvolutionProfile('conqueror').effectLabel, 'gunmetal & oxblood ruby dual-stream');
  assert.equal(getWaveEvolutionProfile('mythic').effectLabel, 'pure emerald & obsidian-titanium flow');
  assert.equal(getWaveEvolutionProfile('seeker').effectLabel, 'ivory-gold & opal diamond orbit');
  assert.equal(getWaveEvolutionProfile('emperor').effectLabel, 'obsidian & royal violet monarch shimmer');
  assert.equal(getWaveEvolutionProfile('transcended_apex').effectLabel, 'champagne gold & deep crimson aura');
});
