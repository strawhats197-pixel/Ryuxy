import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MigratableAppSettingsShape,
  buildFirestoreWatchlistDocPayload,
  mergeMigratedAppSettings,
  mergeMigratedWatchlistEntries,
} from './accountMigration';
import {WatchlistEntry} from '../types/anime';

test('mergeMigratedWatchlistEntries merges higher progress and manga chapters cleanly', () => {
  const existingMap: Record<number, WatchlistEntry> = {
    1: {
      uid: 'monarch-uid',
      anilistId: 1,
      title: 'Cowboy Bebop',
      format: 'TV',
      mediaType: 'ANIME',
      status: 'watching',
      episodesWatched: 12,
      watchedEpisodeNumbers: [1, 2, 12],
      mustWatch: false,
      genres: ['Action', 'Sci-Fi'],
      customTags: ['classic'],
    },
  };

  const sourceEntries: WatchlistEntry[] = [
    {
      uid: 'dup-uid',
      anilistId: 1,
      title: 'Cowboy Bebop',
      format: 'TV',
      mediaType: 'ANIME',
      status: 'completed',
      totalEpisodes: 26,
      episodesWatched: 26,
      watchedEpisodeNumbers: [12, 13, 26],
      mustWatch: true,
      genres: ['Sci-Fi', 'Space'],
      customTags: ['top-tier'],
      notes: 'Rewatch classic',
    },
    {
      uid: 'dup-uid',
      anilistId: 30002,
      title: 'Berserk',
      format: 'MANGA',
      mediaType: 'MANGA',
      status: 'watching',
      episodesWatched: 375,
      watchedEpisodeNumbers: [374, 375],
      mustWatch: true,
      genres: ['Dark Fantasy'],
      customTags: ['masterpiece'],
    },
  ];

  const result = mergeMigratedWatchlistEntries({
    targetUid: 'monarch-uid',
    existingMap,
    sourceEntries,
  });

  assert.equal(result.importedTitles, 2);
  assert.equal(result.importedManga, 1);
  assert.equal(result.mergedMap[1].uid, 'monarch-uid');
  assert.equal(result.mergedMap[1].status, 'completed');
  assert.equal(result.mergedMap[1].episodesWatched, 26);
  assert.deepEqual(result.mergedMap[1].watchedEpisodeNumbers, [1, 2, 12, 13, 26]);
  assert.equal(result.mergedMap[1].mustWatch, true);
  assert.deepEqual(result.mergedMap[1].genres, ['Action', 'Sci-Fi', 'Space']);
  assert.deepEqual(result.mergedMap[1].customTags, ['classic', 'top-tier']);

  assert.equal(result.mergedMap[30002].uid, 'monarch-uid');
  assert.equal(result.mergedMap[30002].episodesWatched, 375);
  assert.equal(result.mergedMap[30002].mediaType, 'MANGA');
});

test('buildFirestoreWatchlistDocPayload strips invalid countryOfOrigin and invalid URLs', () => {
  const dirtyEntry: WatchlistEntry = {
    uid: 'wrong-uid',
    anilistId: 500,
    title: 'Test Title',
    format: 'TV',
    mediaType: 'ANIME',
    status: 'watching',
    episodesWatched: 5,
    mustWatch: false,
    countryOfOrigin: 'US' as never,
    lastUsedSiteUrl: 'javascript:alert(1)',
    rating: 0 as never,
  };

  const payload = buildFirestoreWatchlistDocPayload(dirtyEntry, 'monarch-uid', 'TS');
  assert.equal(payload.uid, 'monarch-uid');
  assert.equal('countryOfOrigin' in payload, false);
  assert.equal('lastUsedSiteUrl' in payload, false);
  assert.equal('rating' in payload, false);
  assert.equal(payload.updatedAt, 'TS');
});

test('mergeMigratedAppSettings unions extensions, hidden sites, monthly activity, and high-water progress', () => {
  const current: MigratableAppSettingsShape = {
    extensionRepos: [{id: 'k', name: 'Keiyoushi', url: 'https://keiyoushi.example/index.min.json'}],
    installedExtPkgs: ['pkg.a'],
    optionalTmdbKey: '',
    optionalOmdbKey: '',
    xpLedger: {},
    triviaDaily: {dateKey: '2026-12-10', completedRuns: 1, xpEarnedToday: 25},
    monthlyActivity: {
      '2026-11': {episodes: 10, chapters: 5, movies: 1, completedIds: [1]},
    },
    hiddenStreamSites: ['site-a'],
    onboardingDone: false,
    awardedTitleKeys: ['anime:naruto'],
    highestRewardedProgress: {'anime:naruto': 50},
    completedRewardedKeys: [],
    completionTimestamps: {},
  };
  const merged = mergeMigratedAppSettings(
    current,
    {
      extensionRepos: [{id: 'e2', name: 'Custom', url: 'https://repo.example/index.min.json'}],
      installedExtPkgs: ['pkg.a', 'pkg.b'],
      hiddenStreamSites: {'site-b': true, 'site-a': true},
      monthlyActivity: {
        '2026-11': {episodes: 4, chapters: 12, movies: 0, completedIds: [2]},
      },
      awardedTitleKeys: ['anime:naruto', 'manga:berserk'],
      highestRewardedProgress: {'anime:naruto': 120, 'manga:berserk': 375},
      completedRewardedKeys: ['anime:naruto'],
      completionTimestamps: {'anime:naruto': 1700000000000},
      onboardingDone: true,
    }
  );

  assert.equal(merged.extensionRepos.length, 2);
  assert.deepEqual(merged.installedExtPkgs, ['pkg.a', 'pkg.b']);
  assert.deepEqual(merged.hiddenStreamSites, ['site-a', 'site-b']);
  assert.equal(merged.monthlyActivity['2026-11'].episodes, 14);
  assert.equal(merged.monthlyActivity['2026-11'].chapters, 17);
  assert.deepEqual(merged.monthlyActivity['2026-11'].completedIds, [1, 2]);
  assert.equal(merged.highestRewardedProgress['anime:naruto'], 120);
  assert.equal(merged.highestRewardedProgress['manga:berserk'], 375);
  assert.equal(merged.onboardingDone, true);
});
