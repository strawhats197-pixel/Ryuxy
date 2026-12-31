import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CREST_MEDALLION_BEZELS,
  CREST_RADIAL_GLOW_PALETTES,
  CREST_THEME_PALETTES,
  SOVEREIGN_CREST_KEYS,
  getCrestImagePath,
  getCrestMedallionBezel,
  getCrestRadialGlowGradient,
  getCrestThemePalette,
  normalizeSovereignCrestKey,
} from './crestEmblems';
import {
  LEVEL_MILESTONE_TITLES,
  computeLifetimeLevel,
  getLevelTitle,
  getNextLevelMilestoneTitle,
} from './appMeta';

test('normalizeSovereignCrestKey maps Monarch and Sentinel roles cleanly and rejects non-sovereign keys', () => {
  assert.equal(normalizeSovereignCrestKey('Monarch'), 'monarch');
  assert.equal(normalizeSovereignCrestKey('owner'), 'monarch');
  assert.equal(normalizeSovereignCrestKey('Sentinel'), 'sentinel');
  assert.equal(normalizeSovereignCrestKey('admin'), 'sentinel');
  assert.equal(normalizeSovereignCrestKey('Transcendent'), null);
  assert.equal(normalizeSovereignCrestKey('Spark'), null);
  assert.equal(normalizeSovereignCrestKey('member'), null);
  assert.equal(normalizeSovereignCrestKey(''), null);
});

test('getCrestImagePath resolves exclusively sovereign crest PNGs under /crests/', () => {
  assert.deepEqual(SOVEREIGN_CREST_KEYS, ['monarch', 'sentinel']);
  for (const key of SOVEREIGN_CREST_KEYS) {
    assert.equal(getCrestImagePath(key), `/crests/${key}.png?v=2`);
  }
  assert.equal(getCrestImagePath('owner'), '/crests/monarch.png?v=2');
  assert.equal(getCrestImagePath('admin'), '/crests/sentinel.png?v=2');
  assert.equal(getCrestImagePath('spark'), null);
  assert.equal(getCrestImagePath('transcendent'), null);
});

test('CREST_THEME_PALETTES, CREST_MEDALLION_BEZELS, and glow helpers cover both sovereign crests', () => {
  assert.equal(CREST_THEME_PALETTES.monarch.primary, '#dda698');
  assert.equal(CREST_THEME_PALETTES.monarch.secondary, '#be123c');
  assert.equal(CREST_THEME_PALETTES.sentinel.primary, '#38bdf8');
  assert.equal(CREST_THEME_PALETTES.sentinel.secondary, '#1e40af');
  assert.equal(getCrestThemePalette('MONARCH').key, 'monarch');

  for (const key of SOVEREIGN_CREST_KEYS) {
    const bezel = CREST_MEDALLION_BEZELS[key];
    assert.ok(bezel.rimClass.includes('border'));
    assert.ok(bezel.spotlightColor.startsWith('rgba('));
    assert.ok(CREST_RADIAL_GLOW_PALETTES[key].primary.startsWith('#'));
    assert.ok(getCrestRadialGlowGradient(key, 'full').startsWith('radial-gradient('));
  }
  assert.ok(getCrestMedallionBezel('monarch').rimClass.includes('border-[#dda698]/70'));
  assert.ok(getCrestMedallionBezel('sentinel').rimClass.includes('border-sky-400/65'));
});

test('Pure 10-Sequence compat rankIndex 1..10 maps cleanly from Initiate to Transcended', () => {
  assert.deepEqual(
    LEVEL_MILESTONE_TITLES.map((m) => [m.minLevel, m.title]),
    [
      [1, 'Initiate'],
      [2, 'Wanderer'],
      [3, 'Awakened'],
      [4, 'Conqueror'],
      [5, 'Saint'],
      [6, 'Ascendant'],
      [7, 'Eternal'],
      [8, 'Beyonder'],
      [9, 'Primordial'],
      [10, 'Transcended'],
    ]
  );

  assert.equal(getLevelTitle(1).title, 'Initiate');
  assert.equal(getLevelTitle(2).title, 'Wanderer');
  assert.equal(getLevelTitle(3).title, 'Awakened');
  assert.equal(getLevelTitle(4).title, 'Conqueror');
  assert.equal(getLevelTitle(5).title, 'Saint');
  assert.equal(getLevelTitle(6).title, 'Ascendant');
  assert.equal(getLevelTitle(7).title, 'Eternal');
  assert.equal(getLevelTitle(8).title, 'Beyonder');
  assert.equal(getLevelTitle(9).title, 'Primordial');
  assert.equal(getLevelTitle(10).title, 'Transcended');
  assert.equal(getLevelTitle(99).title, 'Transcended');

  assert.equal(getNextLevelMilestoneTitle(1)?.title, 'Wanderer');
  assert.equal(getNextLevelMilestoneTitle(9)?.title, 'Transcended');
  assert.equal(getNextLevelMilestoneTitle(10), null);

  assert.equal(computeLifetimeLevel(0).level, 1);
  assert.equal(computeLifetimeLevel(1_000_000).level, 10);
  assert.equal(computeLifetimeLevel(2_500_000).level, 10);
});
