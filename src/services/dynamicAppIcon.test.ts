import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_APP_ICON_VARIANTS,
  evaluateAppIconAvailability,
  getVisibleAppIconVariants,
} from './dynamicAppIcon';
import {groupConsecutiveChatMessages} from './part4Logic';

test('Seasonal App Icons unlock only the active anime season and lock the other 3', () => {
  const ctx = {
    activeSeason: 'WINTER' as const,
    currentSeasonalRank: 'Spark',
    pastSeasonTrophies: [],
    isMonarch: false,
    isSentinel: false,
  };

  const seasonVariants = ANDROID_APP_ICON_VARIANTS.filter((v) => v.category === 'season');
  assert.equal(seasonVariants.length, 4);

  const winter = evaluateAppIconAvailability(
    seasonVariants.find((v) => v.id === 'winter')!,
    ctx
  );
  const spring = evaluateAppIconAvailability(
    seasonVariants.find((v) => v.id === 'sakura')!,
    ctx
  );
  const summer = evaluateAppIconAvailability(
    seasonVariants.find((v) => v.id === 'summer')!,
    ctx
  );
  const fall = evaluateAppIconAvailability(
    seasonVariants.find((v) => v.id === 'fall')!,
    ctx
  );

  assert.deepEqual(winter, {visible: true, unlocked: true, lockLabel: null});
  assert.deepEqual(spring, {visible: true, unlocked: false, lockLabel: 'Available in Spring'});
  assert.deepEqual(summer, {visible: true, unlocked: false, lockLabel: 'Available in Summer'});
  assert.deepEqual(fall, {visible: true, unlocked: false, lockLabel: 'Available in Fall'});
});

test('Rank App Icons unlock from current seasonal rank OR banked pastSeasonTrophies', () => {
  const rankVariants = ANDROID_APP_ICON_VARIANTS.filter((v) => v.category === 'rank');
  assert.equal(rankVariants.length, 7);

  // Spark user with a banked Nova trophy from a past season
  const ctx = {
    activeSeason: 'SPRING' as const,
    currentSeasonalRank: 'Spark',
    pastSeasonTrophies: [{seasonKey: 'FALL_2026', rankName: 'Nova', xp: 4200}],
    isMonarch: false,
    isSentinel: false,
  };

  const unlockedIds = rankVariants
    .filter((v) => evaluateAppIconAvailability(v, ctx).unlocked)
    .map((v) => v.id);
  assert.deepEqual(unlockedIds, ['spark', 'ember', 'flame', 'nova']);

  const eclipse = evaluateAppIconAvailability(
    rankVariants.find((v) => v.id === 'eclipse')!,
    ctx
  );
  assert.deepEqual(eclipse, {visible: true, unlocked: false, lockLabel: 'Reach Eclipse'});

  const transcendent = evaluateAppIconAvailability(
    rankVariants.find((v) => v.id === 'transcendent')!,
    ctx
  );
  assert.deepEqual(transcendent, {
    visible: true,
    unlocked: false,
    lockLabel: 'Reach Transcendent',
  });
});

test('Sovereign Role App Icons are hidden from regular users and gated by exact role', () => {
  const regularVisible = getVisibleAppIconVariants({
    activeSeason: 'WINTER',
    currentSeasonalRank: 'Transcendent',
    pastSeasonTrophies: [],
    isMonarch: false,
    isSentinel: false,
  });
  assert.equal(
    regularVisible.some((v) => v.category === 'role'),
    false,
    'Regular members must not see Monarch or Sentinel role icons'
  );

  const sentinelVisible = getVisibleAppIconVariants({
    activeSeason: 'WINTER',
    currentSeasonalRank: 'Spark',
    pastSeasonTrophies: [],
    isMonarch: false,
    isSentinel: true,
  });
  const sentinelRoleIds = sentinelVisible.filter((v) => v.category === 'role').map((v) => v.id);
  assert.deepEqual(sentinelRoleIds, ['sentinel']);
  assert.equal(
    sentinelVisible.find((v) => v.id === 'sentinel')?.availability.unlocked,
    true
  );

  const monarchVisible = getVisibleAppIconVariants({
    activeSeason: 'WINTER',
    currentSeasonalRank: 'Spark',
    pastSeasonTrophies: [],
    isMonarch: true,
    isSentinel: false,
  });
  const monarchRoleIds = monarchVisible.filter((v) => v.category === 'role').map((v) => v.id);
  assert.deepEqual(monarchRoleIds, ['monarch', 'sentinel']);
  assert.equal(
    monarchVisible.find((v) => v.id === 'monarch')?.availability.unlocked,
    true
  );
  assert.equal(
    monarchVisible.find((v) => v.id === 'sentinel')?.availability.unlocked,
    true
  );
});

test('groupConsecutiveChatMessages splits same-sender messages more than 2 minutes apart', () => {
  const baseMs = new Date(2026, 11, 12, 10, 0, 0).getTime();
  const grouped = groupConsecutiveChatMessages([
    {id: 'a', uid: 'u1', createdAt: baseMs},
    {id: 'b', uid: 'u1', createdAt: baseMs + 90_000}, // 1.5 min -> grouped
    {id: 'c', uid: 'u1', createdAt: baseMs + 90_000 + 180_000}, // +3 min -> new group
  ]);

  assert.equal(grouped[0].isGroupedWithPrev, false);
  assert.equal(grouped[1].isGroupedWithPrev, true);
  assert.equal(grouped[2].isGroupedWithPrev, false);
});
