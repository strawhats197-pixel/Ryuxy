import test from 'node:test';
import assert from 'node:assert/strict';
import { getRankTierPalette } from './rankTierPalette';

test('maps every level bracket to its exact rank tier palette', () => {
  const cases: Array<[number, string, string]> = [
    [1, 'newbie', 'rx-rank-wrapped-newbie'],
    [24, 'newbie', 'rx-rank-wrapped-newbie'],
    [25, 'wanderer', 'rx-rank-wrapped-wanderer'],
    [49, 'wanderer', 'rx-rank-wrapped-wanderer'],
    [50, 'awakened', 'rx-rank-wrapped-awakened'],
    [74, 'awakened', 'rx-rank-wrapped-awakened'],
    [75, 'knight', 'rx-rank-wrapped-knight'],
    [99, 'knight', 'rx-rank-wrapped-knight'],
    [100, 'elite', 'rx-rank-wrapped-elite'],
    [149, 'elite', 'rx-rank-wrapped-elite'],
    [150, 'emperor', 'rx-rank-wrapped-emperor'],
    [198, 'emperor', 'rx-rank-wrapped-emperor'],
    [199, 'transcended', 'rx-rank-wrapped-transcended'],
    [275, 'transcended', 'rx-rank-wrapped-transcended'],
  ];

  for (const [lv, expectedId, expectedWrapped] of cases) {
    const palette = getRankTierPalette(lv);
    assert.equal(palette.id, expectedId, `Expected ${expectedId} for level ${lv}`);
    assert.equal(palette.cardClass, `rx-rank-tier-${expectedId}`);
    assert.equal(palette.wrappedClass, expectedWrapped);
  }
});

test('falls back safely to newbie for invalid or non-positive levels', () => {
  assert.equal(getRankTierPalette(0).id, 'newbie');
  assert.equal(getRankTierPalette(-10).id, 'newbie');
  assert.equal(getRankTierPalette(Number.NaN).id, 'newbie');
  assert.equal(getRankTierPalette(Number.POSITIVE_INFINITY).id, 'newbie');
});
