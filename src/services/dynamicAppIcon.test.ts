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
    lifetimeLevel: 1,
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

test('Level Milestone App Icons unlock strictly from permanent lifetimeLevel thresholds (Lv. 1..199+)', () => {
  const rankVariants = ANDROID_APP_ICON_VARIANTS.filter((v) => v.category === 'rank');
  assert.equal(rankVariants.length, 7);

  // Lv. 1 Newbie unlocks only spark; higher milestone icons show Reach Lv. X · Label
  const newbieCtx = {
    activeSeason: 'SPRING' as const,
    lifetimeLevel: 1,
    isMonarch: false,
    isSentinel: false,
  };

  const newbieUnlockedIds = rankVariants
    .filter((v) => evaluateAppIconAvailability(v, newbieCtx).unlocked)
    .map((v) => v.id);
  assert.deepEqual(newbieUnlockedIds, ['spark']);

  const expectedThresholds: Record<string, number> = {
    ember: 25,
    flame: 50,
    nova: 75,
    eclipse: 100,
    celestial: 150,
    transcendent: 199,
  };

  for (const [lockedId, minLevel] of Object.entries(expectedThresholds)) {
    const meta = rankVariants.find((v) => v.id === lockedId)!;
    assert.deepEqual(evaluateAppIconAvailability(meta, newbieCtx), {
      visible: true,
      unlocked: false,
      lockLabel: `Reach Lv. ${minLevel} · ${meta.label}`,
    });
  }

  // Lv. 75 Knight unlocks spark..nova and keeps eclipse..transcendent locked
  const knightCtx = {
    activeSeason: 'SPRING' as const,
    lifetimeLevel: 75,
    isMonarch: false,
    isSentinel: false,
  };
  const knightUnlockedIds = rankVariants
    .filter((v) => evaluateAppIconAvailability(v, knightCtx).unlocked)
    .map((v) => v.id);
  assert.deepEqual(knightUnlockedIds, ['spark', 'ember', 'flame', 'nova']);

  // Lv. 199+ Transcended unlocks all 7 milestone icons
  const transcendedCtx = {
    activeSeason: 'SPRING' as const,
    lifetimeLevel: 205,
    isMonarch: false,
    isSentinel: false,
  };
  const allUnlockedIds = rankVariants
    .filter((v) => evaluateAppIconAvailability(v, transcendedCtx).unlocked)
    .map((v) => v.id);
  assert.deepEqual(allUnlockedIds, [
    'spark',
    'ember',
    'flame',
    'nova',
    'eclipse',
    'celestial',
    'transcendent',
  ]);
});

test('Sovereign Role App Icons are gated exclusively to exact role', () => {
  const monarchVariant = ANDROID_APP_ICON_VARIANTS.find((v) => v.id === 'monarch')!;
  const sentinelVariant = ANDROID_APP_ICON_VARIANTS.find((v) => v.id === 'sentinel')!;

  const regularCtx = {
    activeSeason: 'WINTER' as const,
    lifetimeLevel: 250,
    isMonarch: false,
    isSentinel: false,
  };
  const regularVisible = getVisibleAppIconVariants(regularCtx);
  assert.equal(
    regularVisible.some((v) => v.category === 'role'),
    false,
    'Regular members must not see Monarch or Sentinel role icons'
  );
  assert.equal(evaluateAppIconAvailability(monarchVariant, regularCtx).unlocked, false);
  assert.equal(evaluateAppIconAvailability(sentinelVariant, regularCtx).unlocked, false);

  const sentinelCtx = {
    activeSeason: 'WINTER' as const,
    lifetimeLevel: 1,
    isMonarch: false,
    isSentinel: true,
  };
  const sentinelVisible = getVisibleAppIconVariants(sentinelCtx);
  const sentinelRoleIds = sentinelVisible.filter((v) => v.category === 'role').map((v) => v.id);
  assert.deepEqual(sentinelRoleIds, ['sentinel']);
  assert.equal(evaluateAppIconAvailability(sentinelVariant, sentinelCtx).unlocked, true);
  assert.deepEqual(evaluateAppIconAvailability(monarchVariant, sentinelCtx), {
    visible: false,
    unlocked: false,
    lockLabel: 'Monarch Exclusive',
  });

  const monarchCtx = {
    activeSeason: 'WINTER' as const,
    lifetimeLevel: 1,
    isMonarch: true,
    isSentinel: false,
  };
  const monarchVisible = getVisibleAppIconVariants(monarchCtx);
  const monarchRoleIds = monarchVisible.filter((v) => v.category === 'role').map((v) => v.id);
  assert.deepEqual(monarchRoleIds, ['monarch']);
  assert.equal(evaluateAppIconAvailability(monarchVariant, monarchCtx).unlocked, true);
  assert.deepEqual(evaluateAppIconAvailability(sentinelVariant, monarchCtx), {
    visible: false,
    unlocked: false,
    lockLabel: 'Sentinel Exclusive',
  });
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
