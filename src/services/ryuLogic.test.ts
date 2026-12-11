import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_RYU_POSES,
  getRyuEvolutionProgress,
  getRyuEvolutionStage,
  mapAppEventToRyuPose,
  pickAutonomousRyuAntic,
  resolveRyuAuraColors,
  resolveThrowReaction,
} from './ryuLogic.ts';

test('ALL_RYU_POSES defines 24 unique articulated poses', () => {
  assert.equal(ALL_RYU_POSES.length, 24);
  assert.equal(new Set(ALL_RYU_POSES).size, 24);
});

test('getRyuEvolutionStage transitions at levels 25 and 50', () => {
  assert.equal(getRyuEvolutionStage(1), 1);
  assert.equal(getRyuEvolutionStage(24), 1);
  assert.equal(getRyuEvolutionStage(25), 2);
  assert.equal(getRyuEvolutionStage(49), 2);
  assert.equal(getRyuEvolutionStage(50), 3);
  assert.equal(getRyuEvolutionStage(99), 3);
});

test('getRyuEvolutionProgress computes remaining levels accurately', () => {
  const s1 = getRyuEvolutionProgress(10);
  assert.equal(s1.stage, 1);
  assert.equal(s1.nextStage, 2);
  assert.equal(s1.levelsRemaining, 15);

  const s2 = getRyuEvolutionProgress(40);
  assert.equal(s2.stage, 2);
  assert.equal(s2.nextStage, 3);
  assert.equal(s2.levelsRemaining, 10);

  const s3 = getRyuEvolutionProgress(55);
  assert.equal(s3.stage, 3);
  assert.equal(s3.nextStage, null);
  assert.equal(s3.levelsRemaining, 0);
  assert.equal(s3.stageProgressPct, 100);
});

test('resolveRyuAuraColors honors explicit theme override and falls back to rank/coat', () => {
  assert.equal(resolveRyuAuraColors('monarch', 'spark', 'Spark').primary, '#F43F5E');
  assert.equal(resolveRyuAuraColors('cyan', 'monarch', 'Monarch').primary, '#38BDF8');
  assert.equal(resolveRyuAuraColors('violet', 'monarch', 'Monarch').primary, '#A855F7');
  assert.equal(resolveRyuAuraColors('rank', 'sentinel', 'Spark').primary, '#0EA5E9');
  assert.equal(resolveRyuAuraColors('rank', null, 'Transcendent').primary, '#C084FC');
});

test('resolveThrowReaction maps high-speed throw to dizzy_spin and gentle toss to curious_tilt', () => {
  assert.equal(resolveThrowReaction(1200).pose, 'dizzy_spin');
  assert.equal(resolveThrowReaction(300).pose, 'curious_tilt');
});

test('mapAppEventToRyuPose reacts accurately to vault ratings, XP bursts, and Raphael', () => {
  assert.equal(mapAppEventToRyuPose('ryuxy:media-rated', {rating: 10})?.pose, 'love_heart_eyes');
  assert.equal(mapAppEventToRyuPose('ryuxy:media-rated', {rating: 5, status: 'dropped'})?.pose, 'sad_teary');
  assert.equal(mapAppEventToRyuPose('ryuxy:xp-earned', {amount: 50})?.pose, 'overdrive_aura');
  assert.equal(mapAppEventToRyuPose('ryuxy:xp-earned', {amount: 10})?.pose, 'celebrate_stars');
  assert.equal(mapAppEventToRyuPose('ryuxy:raphael-summon')?.pose, 'hyped_bouncing');
  assert.equal(mapAppEventToRyuPose('ryuxy:level-up')?.pose, 'level_up_flex');
});

test('pickAutonomousRyuAntic respects perch vs roam flight mode', () => {
  const perch = pickAutonomousRyuAntic({
    flightMode: 'perch',
    activeTab: 'explore',
    seed: 0.72,
  });
  assert.equal(perch.shouldRoam, false);

  const roam = pickAutonomousRyuAntic({
    flightMode: 'roam',
    activeTab: 'explore',
    seed: 0.68,
  });
  assert.equal(roam.shouldRoam, true);
  assert.equal(roam.pose, 'fast_flight');
});
