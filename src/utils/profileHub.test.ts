import test from 'node:test';
import assert from 'node:assert/strict';
import type {CustomList, WatchlistEntry} from '../types/anime';
import {
  buildWatchlistLookupMap,
  formatCollectionCountLabel,
  resolveCollectionCardSummary,
} from './profileHub';

function makeEntry(anilistId: number, title: string, coverImage?: string): WatchlistEntry {
  return {
    uid: 'u1',
    anilistId,
    title,
    coverImage,
    format: 'TV',
    status: 'watching',
    episodesWatched: 1,
    totalEpisodes: 12,
    rating: null,
    notes: '',
    updatedAt: 0,
  } as WatchlistEntry;
}

function makeList(overrides: Partial<CustomList> = {}): CustomList {
  return {
    id: 'list-1',
    uid: 'u1',
    userName: 'Alex',
    name: 'Late Night Classics',
    emoji: '🌙',
    accentColor: '#94A3B8',
    visibility: 'private',
    anilistIds: [1, 2, 3, 4],
    ...overrides,
  };
}

test('formatCollectionCountLabel handles singular and plural cleanly', () => {
  assert.equal(formatCollectionCountLabel(0), '0 titles');
  assert.equal(formatCollectionCountLabel(1), '1 title');
  assert.equal(formatCollectionCountLabel(12), '12 titles');
  assert.equal(formatCollectionCountLabel(-3), '0 titles');
});

test('resolveCollectionCardSummary deduplicates IDs and caps cover previews at 3', () => {
  const entries = [
    makeEntry(1, 'Show A', 'https://img.example/a.jpg'),
    makeEntry(2, 'Show B', ''),
    makeEntry(3, 'Show C', 'https://img.example/c.jpg'),
    makeEntry(4, 'Show D', 'https://img.example/d.jpg'),
    makeEntry(5, 'Show E', 'https://img.example/e.jpg'),
  ];
  const map = buildWatchlistLookupMap(entries);
  const summary = resolveCollectionCardSummary(
    makeList({anilistIds: [1, 1, 2, 3, 4, 5]}),
    map
  );

  assert.equal(summary.itemCount, 5);
  assert.equal(summary.countLabel, '5 titles');
  assert.equal(summary.previews.length, 3);
  assert.deepEqual(
    summary.previews.map((p) => p.anilistId),
    [1, 3, 4]
  );
});

test('resolveCollectionCardSummary falls back safely for blank names, emojis, and empty lists', () => {
  const map = buildWatchlistLookupMap([]);
  const summary = resolveCollectionCardSummary(
    makeList({name: '   ', emoji: '', anilistIds: []}),
    map
  );

  assert.equal(summary.name, 'Untitled Collection');
  assert.equal(summary.emoji, '📋');
  assert.equal(summary.itemCount, 0);
  assert.equal(summary.countLabel, '0 titles');
  assert.deepEqual(summary.previews, []);
});
