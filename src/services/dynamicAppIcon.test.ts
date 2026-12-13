import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_APP_ICON_VARIANTS,
  getAppIconAvailability,
  getBestAvailableAppIcon,
  getVisibleAppIconVariants,
  normalizeAppIconVariant,
} from './dynamicAppIcon';

test('ANDROID_APP_ICON_VARIANTS contains ONLY 5 launcher icons: default + 4 seasonal editions', () => {
  assert.deepEqual(
    ANDROID_APP_ICON_VARIANTS.map((v) => v.id),
    ['default', 'sakura', 'summer', 'fall', 'winter']
  );
});

test('normalizeAppIconVariant preserves valid 5 icons and safely remaps all removed rank/role/legacy IDs to default', () => {
  assert.equal(normalizeAppIconVariant('default'), 'default');
  assert.equal(normalizeAppIconVariant('sakura'), 'sakura');
  assert.equal(normalizeAppIconVariant('spring'), 'sakura');
  assert.equal(normalizeAppIconVariant('summer'), 'summer');
  assert.equal(normalizeAppIconVariant('fall'), 'fall');
  assert.equal(normalizeAppIconVariant('winter'), 'winter');

  for (const removed of [
    'newbie',
    'wanderer',
    'otaku',
    'knight',
    'elite',
    'emperor',
    'transcended',
    'sentinel',
    'monarch',
    'spark',
    'ember',
    'flame',
    'nova',
    'eclipse',
    'celestial',
    'transcendent',
    'unknown_id',
    '',
    null,
    undefined,
  ]) {
    assert.equal(normalizeAppIconVariant(removed), 'default');
  }
});

test('Seasonal icons unlock strictly for the active season while default is always unlocked', () => {
  const springList = getVisibleAppIconVariants({activeSeason: 'SPRING'});
  assert.equal(springList.length, 5);
  assert.equal(springList.find((v) => v.id === 'default')?.availability.unlocked, true);
  assert.equal(springList.find((v) => v.id === 'sakura')?.availability.unlocked, true);
  assert.equal(springList.find((v) => v.id === 'summer')?.availability.unlocked, false);
  assert.equal(springList.find((v) => v.id === 'fall')?.availability.unlocked, false);
  assert.equal(springList.find((v) => v.id === 'winter')?.availability.unlocked, false);

  const winterVariant = ANDROID_APP_ICON_VARIANTS.find((v) => v.id === 'winter')!;
  const lockedWinter = getAppIconAvailability(winterVariant, {activeSeason: 'SPRING'});
  assert.equal(lockedWinter.unlocked, false);
  assert.equal(lockedWinter.lockLabel, 'Unlocks in Winter');

  assert.equal(getBestAvailableAppIcon('sakura', {activeSeason: 'SPRING'}), 'sakura');
  assert.equal(getBestAvailableAppIcon('winter', {activeSeason: 'SPRING'}), 'default');
  assert.equal(getBestAvailableAppIcon('monarch', {activeSeason: 'SPRING'}), 'default');
});
