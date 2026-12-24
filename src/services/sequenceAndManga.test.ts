import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEQUENCE_PINNACLE_XP,
  SEQUENCE_TIERS,
  XP_APPROVED_LINK,
  XP_MOVIE_COMPLETION,
  XP_PER_CHAPTER,
  XP_PER_EPISODE,
  XP_RATE_TITLE,
  XP_REFERRAL_INVITEE,
  XP_REFERRAL_REFERRER,
  XP_SERIES_COMPLETION,
  computeDailyStreakBonusXp,
  getCrossedSequences,
  getDailyStreakRateXp,
  getNextSequenceByXp,
  getSequenceByNumber,
  getSequenceByXp,
  getSequenceProgress,
} from './xpConstants';
import {expandMangaTitleCandidates, scoreMangaTitleMatch} from './mangaReader';

test('Pure 10-Sequence XP ladder matches updated round XP values and 1,000,000 XP pinnacle', () => {
  assert.equal(XP_PER_EPISODE, 30);
  assert.equal(XP_PER_CHAPTER, 20);
  assert.equal(XP_MOVIE_COMPLETION, 200);
  assert.equal(XP_SERIES_COMPLETION, 300);
  assert.equal(XP_RATE_TITLE, 50);
  assert.equal(XP_APPROVED_LINK, 500);
  assert.equal(XP_REFERRAL_REFERRER, 500);
  assert.equal(XP_REFERRAL_INVITEE, 250);
  assert.equal(getDailyStreakRateXp(3), 50);
  assert.equal(getDailyStreakRateXp(7), 100);
  assert.equal(computeDailyStreakBonusXp(6), 300);
  assert.equal(computeDailyStreakBonusXp(8), 500);

  assert.equal(SEQUENCE_TIERS.length, 10);
  assert.equal(SEQUENCE_PINNACLE_XP, 1_000_000);

  const expected: Array<[number, string, number]> = [
    [9, 'Initiate', 0],
    [8, 'Wanderer', 5_000],
    [7, 'Awakened', 15_000],
    [6, 'Conqueror', 40_000],
    [5, 'Beyonder', 100_000],
    [4, 'Ascendant', 200_000],
    [3, 'Supreme', 350_000],
    [2, 'Eternal', 550_000],
    [1, 'Primordial', 750_000],
    [0, 'Transcended', 1_000_000],
  ];

  for (const [seqNum, title, minXp] of expected) {
    const meta = getSequenceByNumber(seqNum);
    assert.equal(meta.title, title);
    assert.equal(meta.minXp, minXp);
    assert.equal(getSequenceByXp(minXp).sequenceNumber, seqNum);
  }

  assert.equal(getSequenceByXp(4_999).sequenceNumber, 9);
  assert.equal(getNextSequenceByXp(4_999)?.sequenceNumber, 8);
  assert.equal(getSequenceByXp(1_500_000).sequenceNumber, 0);
  assert.equal(getNextSequenceByXp(1_000_000), null);

  const midProgress = getSequenceProgress(10_000);
  assert.equal(midProgress.sequence.sequenceNumber, 8);
  assert.equal(midProgress.nextSequence?.sequenceNumber, 7);
  assert.equal(midProgress.xpToNext, 5_000);
  assert.equal(midProgress.progressPct, 50);

  const pinnacle = getSequenceProgress(1_250_000);
  assert.equal(pinnacle.isPinnacle, true);
  assert.equal(pinnacle.progressPct, 100);
  assert.equal(pinnacle.xpToNext, 0);
});

test('getCrossedSequences enqueues every intermediate Sequence in strict ascending order without skipping', () => {
  assert.deepEqual(getCrossedSequences(9, 7), [8, 7]);
  assert.deepEqual(getCrossedSequences(9, 5), [8, 7, 6, 5]);
  assert.deepEqual(getCrossedSequences(2, 0), [1, 0]);
  assert.deepEqual(getCrossedSequences(9, 9), []);
  assert.deepEqual(getCrossedSequences(3, 7), []);
  assert.deepEqual(getCrossedSequences(undefined, 5), []);
});

test('Manga fuzzy matching resolves Omniscient Reader synonyms and short titles', () => {
  const candidates = expandMangaTitleCandidates(['Omniscient Reader']);
  assert.ok(candidates.some((c) => /omniscient reader's viewpoint/i.test(c)));
  assert.ok(candidates.some((c) => /jeonjijeok dokja sijeom/i.test(c)));

  const score = scoreMangaTitleMatch(candidates, ["Omniscient Reader's Viewpoint"]);
  assert.ok(score >= 0.9, `Expected high fuzzy score (0..1), got ${score}`);
});
