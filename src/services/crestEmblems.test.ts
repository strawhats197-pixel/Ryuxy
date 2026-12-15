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
  getCumulativeXpForLevel,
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
    assert.equal(getCrestImagePath(key), `/crests/${key}.png`);
  }
  assert.equal(getCrestImagePath('owner'), '/crests/monarch.png');
  assert.equal(getCrestImagePath('admin'), '/crests/sentinel.png');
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

test('Permanent Named Lifetime Levels map Lv. 1 through Lv. 199+ and computeLifetimeLevel scales uncapped', () => {
  assert.deepEqual(
    LEVEL_MILESTONE_TITLES.map((m) => [m.minLevel, m.title]),
    [
      [1, 'Newbie'],
      [25, 'Wanderer'],
      [50, 'Awakened'],
      [75, 'Knight'],
      [100, 'Elite'],
      [150, 'Emperor'],
      [199, 'Transcended'],
    ]
  );

  assert.equal(getLevelTitle(1).title, 'Newbie');
  assert.equal(getLevelTitle(24).title, 'Newbie');
  assert.equal(getLevelTitle(25).title, 'Wanderer');
  assert.equal(getLevelTitle(50).title, 'Awakened');
  assert.equal(getLevelTitle(75).title, 'Knight');
  assert.equal(getLevelTitle(100).title, 'Elite');
  assert.equal(getLevelTitle(150).title, 'Emperor');
  assert.equal(getLevelTitle(199).title, 'Transcended');
  assert.equal(getLevelTitle(250).title, 'Transcended');

  assert.equal(getNextLevelMilestoneTitle(1)?.title, 'Wanderer');
  assert.equal(getNextLevelMilestoneTitle(150)?.title, 'Transcended');
  assert.equal(getNextLevelMilestoneTitle(199), null);

  // Uncapped level progression above Lv. 199
  const xpFor220 = getCumulativeXpForLevel(220);
  const info220 = computeLifetimeLevel(xpFor220);
  assert.equal(info220.level, 220);
  assert.equal(getLevelTitle(info220.level).title, 'Transcended');
});
