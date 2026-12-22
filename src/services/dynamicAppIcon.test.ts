import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_APP_ICON_VARIANTS,
  DEFAULT_APP_ICON_VARIANT,
  createDefaultIconRotationState,
  evaluateIconRotation,
  formatHourLabel,
  getRotationSlotInfo,
  normalizeAppIconVariant,
} from './dynamicAppIcon';

test('ANDROID_APP_ICON_VARIANTS contains exactly 12 minimalist dragon icons (ryuxy_01..ryuxy_12)', () => {
  assert.equal(ANDROID_APP_ICON_VARIANTS.length, 12);
  assert.deepEqual(
    ANDROID_APP_ICON_VARIANTS.map((v) => v.id),
    [
      'ryuxy_01',
      'ryuxy_02',
      'ryuxy_03',
      'ryuxy_04',
      'ryuxy_05',
      'ryuxy_06',
      'ryuxy_07',
      'ryuxy_08',
      'ryuxy_09',
      'ryuxy_10',
      'ryuxy_11',
      'ryuxy_12',
    ]
  );
  assert.equal(DEFAULT_APP_ICON_VARIANT, 'ryuxy_01');
});

test('normalizeAppIconVariant preserves ryuxy_01..12 and remaps legacy seasonal IDs to ryuxy_01', () => {
  assert.equal(normalizeAppIconVariant('ryuxy_01'), 'ryuxy_01');
  assert.equal(normalizeAppIconVariant('ryuxy_12'), 'ryuxy_12');
  for (const legacy of ['default', 'sakura', 'spring', 'summer', 'fall', 'winter', 'monarch', '', null, undefined]) {
    assert.equal(normalizeAppIconVariant(legacy), 'ryuxy_01');
  }
});

test('4x daily rotation slots cover 00-05, 06-11, 12-17, 18-23 with accurate next-change labels', () => {
  const s0 = getRotationSlotInfo(new Date(2026, 11, 22, 2, 30), 4);
  assert.equal(s0.slotIndex, 0);
  assert.equal(s0.slotKey, '2026-12-22-0');
  assert.equal(s0.nextChangeLabel, '6:00 AM');

  const s1 = getRotationSlotInfo(new Date(2026, 11, 22, 6, 0), 4);
  assert.equal(s1.slotIndex, 1);
  assert.equal(s1.nextChangeLabel, '12:00 PM');

  const s2 = getRotationSlotInfo(new Date(2026, 11, 22, 15, 45), 4);
  assert.equal(s2.slotIndex, 2);
  assert.equal(s2.nextChangeLabel, '6:00 PM');

  const s3 = getRotationSlotInfo(new Date(2026, 11, 22, 23, 59), 4);
  assert.equal(s3.slotIndex, 3);
  assert.equal(s3.nextChangeLabel, '12:00 AM');
});

test('3x daily rotation slots cover 00-07, 08-15, 16-23', () => {
  assert.equal(getRotationSlotInfo(new Date(2026, 11, 22, 7, 59), 3).slotIndex, 0);
  assert.equal(getRotationSlotInfo(new Date(2026, 11, 22, 8, 0), 3).slotIndex, 1);
  assert.equal(getRotationSlotInfo(new Date(2026, 11, 22, 15, 59), 3).nextChangeLabel, '4:00 PM');
  assert.equal(getRotationSlotInfo(new Date(2026, 11, 22, 16, 0), 3).slotIndex, 2);
  assert.equal(getRotationSlotInfo(new Date(2026, 11, 22, 22, 10), 3).nextChangeLabel, '12:00 AM');
  assert.equal(formatHourLabel(0), '12:00 AM');
  assert.equal(formatHourLabel(12), '12:00 PM');
});

test('evaluateIconRotation NEVER rotates on repeated opens inside the same slot, advances strictly by 1 on new slot, and wraps 12 -> 01', () => {
  const tMorning = new Date(2026, 11, 22, 9, 0);
  const tMorningLater = new Date(2026, 11, 22, 11, 55);
  const tAfternoon = new Date(2026, 11, 22, 12, 0);

  // First initialization anchors to current slot without skipping Icon 1
  const init = evaluateIconRotation(createDefaultIconRotationState(), tMorning);
  assert.equal(init.changed, false);
  assert.equal(init.shouldPersist, true);
  assert.equal(init.iconId, 'ryuxy_01');
  assert.equal(init.nextState.lastSlotKey, '2026-12-22-1');

  // Re-opening/closing multiple times in same slot keeps exact same icon
  const sameSlot = evaluateIconRotation(init.nextState, tMorningLater);
  assert.equal(sameSlot.changed, false);
  assert.equal(sameSlot.shouldPersist, false);
  assert.equal(sameSlot.iconId, 'ryuxy_01');

  // Entering new slot advances strictly by 1 (01 -> 02)
  const nextSlot = evaluateIconRotation(sameSlot.nextState, tAfternoon);
  assert.equal(nextSlot.changed, true);
  assert.equal(nextSlot.iconId, 'ryuxy_02');
  assert.equal(nextSlot.nextState.currentIconIndex, 1);

  // Wraps cleanly from Icon 12 (index 11) -> Icon 1 (index 0)
  const atTwelve = evaluateIconRotation(
    {lastSlotKey: '2026-12-22-1', currentIconIndex: 11, autoRotateEnabled: true, rotationsPerDay: 4},
    tAfternoon
  );
  assert.equal(atTwelve.changed, true);
  assert.equal(atTwelve.iconId, 'ryuxy_01');
  assert.equal(atTwelve.nextState.currentIconIndex, 0);

  // Disabled auto-rotate never changes icon
  const paused = evaluateIconRotation(
    {lastSlotKey: '2026-12-22-1', currentIconIndex: 4, autoRotateEnabled: false, rotationsPerDay: 4},
    tAfternoon
  );
  assert.equal(paused.changed, false);
  assert.equal(paused.iconId, 'ryuxy_05');
});
