import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldHideRyuFromFlags } from './ryuVisibility';
import { shouldDismissSplash } from '../components/RyuxyLaunchSplash';
import { computePortalPopoverPosition } from '../components/ObsidianPopovers';
import {
  isTalkShowOrSelfCredit,
  filterAndSortPersonCredits,
} from './personFilmography';

test('shouldHideRyuFromFlags hides Ryu when disabled or any overlay flag is active', () => {
  assert.equal(shouldHideRyuFromFlags({ enabled: false }), true);
  assert.equal(shouldHideRyuFromFlags({ enabled: true }), false);

  const blockingFlags = [
    'hiddenProp',
    'isKeyboardOpen',
    'appLocked',
    'onboardingVisible',
    'detailOpen',
    'raphaelOpen',
    'wallpaperStudioOpen',
    'sanctuaryOpen',
    'publicProfileOpen',
    'sharedPreviewOpen',
    'levelMilestoneOpen',
    'signInModalOpen',
    'updateModalOpen',
  ] as const;

  for (const key of blockingFlags) {
    assert.equal(
      shouldHideRyuFromFlags({ enabled: true, [key]: true }),
      true,
      `Expected Ryu to hide when ${key} is true`
    );
  }
});

test('shouldDismissSplash respects minDurationMs, ready flag, and maxWaitMs fallback', () => {
  assert.equal(
    shouldDismissSplash({ elapsedMs: 200, ready: true, minDurationMs: 450, maxWaitMs: 2200 }),
    false
  );
  assert.equal(
    shouldDismissSplash({ elapsedMs: 450, ready: true, minDurationMs: 450, maxWaitMs: 2200 }),
    true
  );
  assert.equal(
    shouldDismissSplash({ elapsedMs: 800, ready: false, minDurationMs: 450, maxWaitMs: 2200 }),
    false
  );
  assert.equal(
    shouldDismissSplash({ elapsedMs: 2200, ready: false, minDurationMs: 450, maxWaitMs: 2200 }),
    true
  );
});

test('computePortalPopoverPosition opens downward with room, flips upward near bottom, and clamps horizontally', () => {
  const down = computePortalPopoverPosition({
    anchor: { top: 100, bottom: 136, left: 20, right: 120, width: 100 },
    viewportWidth: 390,
    viewportHeight: 844,
    menuWidth: 200,
    estimatedHeight: 220,
    align: 'left',
  });
  assert.equal(down.openUpward, false);
  assert.equal(down.top, 142);
  assert.equal(down.left, 20);

  const up = computePortalPopoverPosition({
    anchor: { top: 760, bottom: 796, left: 280, right: 380, width: 100 },
    viewportWidth: 390,
    viewportHeight: 844,
    menuWidth: 200,
    estimatedHeight: 220,
    align: 'right',
  });
  assert.equal(up.openUpward, true);
  assert.ok(up.top < 760);
  assert.equal(up.left, 180);

  const clampedLeft = computePortalPopoverPosition({
    anchor: { top: 100, bottom: 136, left: 2, right: 40, width: 38 },
    viewportWidth: 390,
    viewportHeight: 844,
    menuWidth: 200,
    estimatedHeight: 160,
    align: 'right',
  });
  assert.equal(clampedLeft.left, 10);

  const clampedRight = computePortalPopoverPosition({
    anchor: { top: 100, bottom: 136, left: 320, right: 388, width: 68 },
    viewportWidth: 390,
    viewportHeight: 844,
    menuWidth: 200,
    estimatedHeight: 160,
    align: 'left',
  });
  assert.equal(clampedRight.left, 180);
});

test('isTalkShowOrSelfCredit filters talk shows, news, awards, Self/host/archive credits, and 1-ep unnamed guests', () => {
  assert.equal(
    isTalkShowOrSelfCredit({ id: 1, media_type: 'tv', name: 'Random Show', genre_ids: [10767] }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 2, media_type: 'tv', name: 'Evening Broadcast', genre_ids: [10763] }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 3, media_type: 'tv', name: 'The Tonight Show Starring Jimmy Fallon', character: 'Guest' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 4, media_type: 'tv', name: 'The Daily Show', character: 'Self' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 5, media_type: 'movie', title: 'The Oscars 2024', character: 'Presenter' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 6, media_type: 'movie', title: 'Documentary X', character: 'Himself (archive footage)' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 7, media_type: 'tv', name: 'Drama Series', episode_count: 1 }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 8, media_type: 'person', name: 'Someone' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 9, media_type: 'movie', title: 'Inception', character: 'Cobb', genre_ids: [28, 878] }),
    false
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 10, media_type: 'tv', name: 'Breaking Bad', character: 'Walter White', episode_count: 62 }),
    false
  );
});

test('filterAndSortPersonCredits dedupes media_type:id and sorts by vote-count-weighted popularity', () => {
  const result = filterAndSortPersonCredits([
    { id: 100, media_type: 'movie', title: 'Indie Film', character: 'Lead', vote_count: 10, popularity: 12 },
    { id: 200, media_type: 'tv', name: 'Late Show with Stephen Colbert', character: 'Self', vote_count: 5000, popularity: 200 },
    { id: 300, media_type: 'movie', title: 'Blockbuster', character: 'Hero', vote_count: 25000, popularity: 95 },
    { id: 300, media_type: 'movie', title: 'Blockbuster Duplicate', character: 'Hero', vote_count: 25000, popularity: 95 },
    { id: 300, media_type: 'tv', name: 'Blockbuster Series', character: 'Hero', vote_count: 5000, popularity: 40 },
  ]);

  assert.equal(result.length, 3);
  assert.equal(result[0].title, 'Blockbuster');
  assert.equal(result[1].name, 'Blockbuster Series');
  assert.equal(result[2].title, 'Indie Film');
});
