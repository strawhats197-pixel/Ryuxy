import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FAVORITE_CUSTOM_TAG,
  filterVisibleCustomTags,
  isWatchlistFavorite,
  toggleFavoriteTag,
} from './favorites.ts';

test('isWatchlistFavorite detects reserved tag and optional boolean flag', () => {
  assert.equal(isWatchlistFavorite(null), false);
  assert.equal(isWatchlistFavorite({ customTags: [] }), false);
  assert.equal(isWatchlistFavorite({ customTags: ['Peak'] }), false);
  assert.equal(isWatchlistFavorite({ customTags: ['Peak', FAVORITE_CUSTOM_TAG] }), true);
  assert.equal(isWatchlistFavorite({ customTags: [], favorite: true }), true);
});

test('filterVisibleCustomTags hides internal favorite tag', () => {
  assert.deepEqual(
    filterVisibleCustomTags(['Comfort', FAVORITE_CUSTOM_TAG, 'Rewatch']),
    ['Comfort', 'Rewatch'],
  );
  assert.deepEqual(filterVisibleCustomTags(undefined), []);
});

test('toggleFavoriteTag adds and removes reserved tag cleanly within 15-tag limit', () => {
  const added = toggleFavoriteTag(['Shonen'], true);
  assert.deepEqual(added, ['Shonen', FAVORITE_CUSTOM_TAG]);

  const removed = toggleFavoriteTag(added, false);
  assert.deepEqual(removed, ['Shonen']);

  const fullTags = Array.from({ length: 15 }, (_, i) => `Tag${i + 1}`);
  const capped = toggleFavoriteTag(fullTags, true);
  assert.equal(capped.length, 15);
  assert.equal(capped.includes(FAVORITE_CUSTOM_TAG), true);
  assert.equal(capped.includes('Tag15'), false);
});
