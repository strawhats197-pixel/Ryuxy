import test from 'node:test';
import assert from 'node:assert/strict';
import {getRankTierPalette, getSequenceTierPalette} from './rankTierPalette';

test('maps every Sequence 9..0 and rankIndex 1..10 to its exact tier palette', () => {
  const cases: Array<[number, number, string]> = [
    [9, 1, 'initiate'],
    [8, 2, 'wanderer'],
    [7, 3, 'seeker'],
    [6, 4, 'conqueror'],
    [5, 5, 'awakened'],
    [4, 6, 'beyonder'],
    [3, 7, 'mythic'],
    [2, 8, 'ascendant'],
    [1, 9, 'primordial'],
    [0, 10, 'transcended'],
  ];

  for (const [seqNum, rankIdx, expectedId] of cases) {
    const seqPal = getSequenceTierPalette(seqNum);
    const rankPal = getRankTierPalette(rankIdx);
    assert.equal(seqPal.id, expectedId, `Expected ${expectedId} for Sequence ${seqNum}`);
    assert.equal(rankPal.id, expectedId, `Expected ${expectedId} for rankIndex ${rankIdx}`);
    assert.ok(seqPal.cardClass.startsWith('rx-rank-tier-'));
    assert.ok(seqPal.wrappedClass.startsWith('rx-rank-wrapped-'));
  }
});

test('falls back safely to initiate for invalid or non-positive values', () => {
  assert.equal(getRankTierPalette(0).id, 'initiate');
  assert.equal(getRankTierPalette(-10).id, 'initiate');
  assert.equal(getRankTierPalette(Number.NaN).id, 'initiate');
  assert.equal(getRankTierPalette(Number.POSITIVE_INFINITY).id, 'initiate');
});
