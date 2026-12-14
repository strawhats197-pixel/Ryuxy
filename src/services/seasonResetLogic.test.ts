import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySafeSeasonRollover,
  buildSeasonResetPreviewPayload,
  computeCountdownSeasonalXp,
  formatSeasonKeyDisplay,
  resolveSeasonResetStage,
  SEASON_RESET_TIMINGS,
} from './seasonResetLogic';
import {
  computeEffectiveSeasonalRank,
  computeEffectiveXp,
  computeLifetimeLevel,
  computeSeasonalRank,
} from './appMeta';
import {deriveParticipantCategoryStats} from './part2Logic';

test('applySafeSeasonRollover resets ONLY seasonalXP to 0 and strictly preserves lifetimeXP and level', () => {
  const startingLifetimeXp = 18600;
  const expectedLevel = computeLifetimeLevel(startingLifetimeXp).level;

  const {nextStats, didRollover, ceremonyPayload} = applySafeSeasonRollover(
    {
      lifetimeXP: startingLifetimeXp,
      seasonalXP: 11450,
      activeSeasonKey: 'FALL_2025',
      dailyStreak: 14,
      lastActiveDate: '2025-12-31',
      pastSeasonTrophies: [],
    },
    'WINTER_2026',
    {watchlistCount: 42, sovereignRole: 'monarch'}
  );

  assert.equal(didRollover, true);
  assert.equal(nextStats.seasonalXP, 0);
  assert.equal(computeSeasonalRank(nextStats.seasonalXP).rank, 'Spark');
  assert.equal(nextStats.lifetimeXP, startingLifetimeXp);
  assert.equal(computeLifetimeLevel(nextStats.lifetimeXP).level, expectedLevel);
  assert.equal(nextStats.activeSeasonKey, 'WINTER_2026');
  assert.equal(nextStats.dailyStreak, 14);
  assert.equal(nextStats.pastSeasonTrophies.length, 1);
  assert.deepEqual(nextStats.pastSeasonTrophies[0], {
    seasonKey: 'FALL_2025',
    rankName: 'Celestial',
    xp: 11450,
  });

  assert.ok(ceremonyPayload);
  assert.equal(ceremonyPayload.previousRank, 'Celestial');
  assert.equal(ceremonyPayload.previousSeasonalXp, 11450);
  assert.equal(ceremonyPayload.preservedLifetimeXp, startingLifetimeXp);
  assert.equal(ceremonyPayload.preservedLevel, expectedLevel);
  assert.equal(ceremonyPayload.preservedWatchlistCount, 42);
  assert.equal(ceremonyPayload.sovereignRole, 'monarch');
  assert.equal(ceremonyPayload.isPreview, false);
});

test('applySafeSeasonRollover is a no-op when already in the current season', () => {
  const original = {
    lifetimeXP: 9200,
    seasonalXP: 3200,
    activeSeasonKey: 'WINTER_2026',
    dailyStreak: 6,
    lastActiveDate: '2026-01-15',
    pastSeasonTrophies: [{seasonKey: 'FALL_2025', rankName: 'Nova' as const, xp: 5100}],
  };

  const {nextStats, didRollover, ceremonyPayload} = applySafeSeasonRollover(
    original,
    'WINTER_2026'
  );

  assert.equal(didRollover, false);
  assert.equal(ceremonyPayload, null);
  assert.equal(nextStats.seasonalXP, 3200);
  assert.equal(nextStats.lifetimeXP, 9200);
  assert.equal(nextStats.pastSeasonTrophies.length, 1);
});

test('buildSeasonResetPreviewPayload keeps real lifetime level and marks isPreview true', () => {
  const payload = buildSeasonResetPreviewPayload({
    seasonalXP: 0,
    lifetimeXP: 24000,
    activeSeasonKey: 'WINTER_2026',
    watchlistCount: 28,
    sovereignRole: 'sentinel',
  });

  assert.equal(payload.isPreview, true);
  assert.equal(payload.previousRank, 'Celestial');
  assert.equal(payload.previousSeasonalXp, 11450);
  assert.equal(payload.preservedLifetimeXp, 24000);
  assert.equal(payload.preservedLevel, computeLifetimeLevel(24000).level);
  assert.equal(payload.preservedWatchlistCount, 28);
  assert.equal(payload.sovereignRole, 'sentinel');
  assert.equal(formatSeasonKeyDisplay('WINTER_2026'), 'Winter 2026');
});

test('4-stage ceremony timing and ease-out XP countdown reach 0 cleanly', () => {
  assert.equal(resolveSeasonResetStage(0), 1);
  assert.equal(resolveSeasonResetStage(1599), 1);
  assert.equal(resolveSeasonResetStage(SEASON_RESET_TIMINGS.stage1EndMs), 2);
  assert.equal(resolveSeasonResetStage(2999), 2);
  assert.equal(resolveSeasonResetStage(SEASON_RESET_TIMINGS.stage2EndMs), 3);
  assert.equal(resolveSeasonResetStage(4199), 3);
  assert.equal(resolveSeasonResetStage(SEASON_RESET_TIMINGS.stage3EndMs), 4);
  assert.equal(resolveSeasonResetStage(9000), 4);

  assert.equal(computeCountdownSeasonalXp(11450, 800), 11450);
  const mid = computeCountdownSeasonalXp(11450, 2300);
  assert.ok(mid > 0 && mid < 11450);
  assert.equal(computeCountdownSeasonalXp(11450, 3000), 0);
  assert.equal(computeCountdownSeasonalXp(11450, 5000), 0);
});

test('deriveParticipantCategoryStats preserves explicit seasonalXP = 0 after season reset', () => {
  const derived = deriveParticipantCategoryStats({
    uid: 'u-reset',
    displayName: 'Reset Collector',
    seasonalXP: 0,
    lifetimeXP: 71885,
  });

  assert.equal(derived.seasonalXP, 0);
  assert.equal(derived.lifetimeXP, 71885);
});

test('computeEffectiveXp strictly respects 0 seasonalXP as Spark instead of falling back to 71,885 lifetimeXP', () => {
  const effective = computeEffectiveXp({
    seasonalXP: 0,
    lifetimeXP: 71885,
    episodesWatched: 2400,
    completedCount: 120,
  });
  assert.equal(effective.seasonalXp, 0);
  assert.equal(effective.lifetimeXp, 71885);

  const seasonalRank = computeEffectiveSeasonalRank({
    seasonalXP: 0,
    lifetimeXP: 71885,
    episodesWatched: 2400,
    completedCount: 120,
  });
  assert.equal(seasonalRank.rank, 'Spark');
});

test('applySafeSeasonRollover rolls over FALL_2026 to WINTER_2026 cleanly with 0 seasonalXP and archived trophy', () => {
  const {nextStats, didRollover, ceremonyPayload} = applySafeSeasonRollover(
    {
      lifetimeXP: 71885,
      seasonalXP: 71885,
      activeSeasonKey: 'FALL_2026',
      dailyStreak: 9,
      lastActiveDate: '2026-11-30',
      pastSeasonTrophies: [],
    },
    'WINTER_2026',
    {watchlistCount: 140, sovereignRole: 'monarch'}
  );

  assert.equal(didRollover, true);
  assert.equal(nextStats.seasonalXP, 0);
  assert.equal(nextStats.activeSeasonKey, 'WINTER_2026');
  assert.equal(nextStats.lifetimeXP, 71885);
  assert.equal(computeSeasonalRank(nextStats.seasonalXP).rank, 'Spark');
  assert.deepEqual(nextStats.pastSeasonTrophies[0], {
    seasonKey: 'FALL_2026',
    rankName: 'Transcendent',
    xp: 71885,
  });
  assert.ok(ceremonyPayload);
  assert.equal(ceremonyPayload.previousRank, 'Transcendent');
  assert.equal(ceremonyPayload.previousSeasonalXp, 71885);
  assert.equal(ceremonyPayload.preservedLifetimeXp, 71885);
});
