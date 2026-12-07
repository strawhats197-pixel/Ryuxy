import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canEvaluateOnboarding,
  compareSemverPure,
  computeCategoryBreakdown,
  computeGlobalTop5Badges,
  getEffectiveUserRole,
  isRemoteReleaseNewer,
  parseAndValidateVaultBackup,
  resolveAppCoatingTokens,
  resolveInitialCelebratedMilestoneLevel,
  resolveInitialCelebratedRank,
  resolveInstalledSemver,
  serializeFullVaultBackup,
  shouldTriggerDecadeMilestone,
  shouldTriggerRankCeremony,
  sortAndRankLeaderboard,
} from './part2Logic.ts';

test('resolveInstalledSemver ensures native version always overrides stale bundle version (2.1.100 vs 2.1.107 / 2.1.0)', () => {
  // Native newer than bundle -> native wins
  assert.equal(resolveInstalledSemver('2.1.107', 'v2.1.100'), 'v2.1.107');
  // Native older than stale bundle -> native still wins (actual installed APK version)
  assert.equal(resolveInstalledSemver('2.1.0', 'v2.1.100'), 'v2.1.0');
  // Placeholder 1.0.0 -> falls back to bundle
  assert.equal(resolveInstalledSemver('1.0.0', 'v2.1.107'), 'v2.1.107');
  assert.equal(resolveInstalledSemver('', '2.1.5'), 'v2.1.5');
  // Remote release comparison
  assert.equal(isRemoteReleaseNewer('v2.1.107', 'v2.1.100'), true);
  assert.equal(isRemoteReleaseNewer('v2.1.107', 'v2.1.107'), false);
  assert.equal(compareSemverPure('v2.2.0', 'v2.1.107'), 1);
});

test('shouldTriggerRankCeremony fires only on strict upward tier cross and never repeats or regresses', () => {
  // Spark -> Ember triggers
  assert.equal(shouldTriggerRankCeremony('Spark', 'Ember'), true);
  // Flame -> Nova triggers
  assert.equal(shouldTriggerRankCeremony('Flame', 'Nova'), true);
  // Same rank never triggers
  assert.equal(shouldTriggerRankCeremony('Nova', 'Nova'), false);
  // Seasonal reset downward never triggers
  assert.equal(shouldTriggerRankCeremony('Celestial', 'Spark'), false);
  assert.equal(shouldTriggerRankCeremony('Transcendent', 'Ember'), false);
  // Spark alone never triggers ceremony
  assert.equal(shouldTriggerRankCeremony('Spark', 'Spark'), false);
  // Initial hydration seeds current rank when unset
  assert.equal(resolveInitialCelebratedRank(undefined, 'Nova'), 'Nova');
  assert.equal(resolveInitialCelebratedRank('Flame', 'Nova'), 'Flame');
});

test('shouldTriggerDecadeMilestone fires strictly on 10-level milestones (10, 20, 30...) and never on intermediate levels', () => {
  // Unset baseline does not trigger
  assert.equal(shouldTriggerDecadeMilestone(undefined, 14), null);
  // Levels 1..9 never trigger
  for (let lv = 1; lv <= 9; lv += 1) {
    assert.equal(shouldTriggerDecadeMilestone(0, lv), null);
  }
  // Crossing 9 -> 10 triggers 10
  assert.equal(shouldTriggerDecadeMilestone(0, 10), 10);
  // Intermediate levels 11..19 never trigger after 10 is celebrated
  for (let lv = 11; lv <= 19; lv += 1) {
    assert.equal(shouldTriggerDecadeMilestone(10, lv), null);
  }
  // Crossing 19 -> 20 triggers 20
  assert.equal(shouldTriggerDecadeMilestone(10, 20), 20);
  // Jumping 28 -> 32 resolves milestone 30 once, then 31..39 stay null
  assert.equal(shouldTriggerDecadeMilestone(20, 32), 30);
  assert.equal(shouldTriggerDecadeMilestone(30, 34), null);
  assert.equal(shouldTriggerDecadeMilestone(30, 39), null);
  assert.equal(shouldTriggerDecadeMilestone(30, 40), 40);
  // Initial hydration seeds floor decade without firing retroactively
  assert.equal(resolveInitialCelebratedMilestoneLevel(undefined, 34), 30);
  assert.equal(resolveInitialCelebratedMilestoneLevel(undefined, 7), 0);
  assert.equal(resolveInitialCelebratedMilestoneLevel(20, 34), 20);
});

test('computeCategoryBreakdown aggregates Anime, Manga, Books, Cinema, and Arena stats accurately', () => {
  const stats = computeCategoryBreakdown(
    [
      {mediaType: 'ANIME', format: 'TV', status: 'completed', episodesWatched: 24},
      {mediaType: 'MANGA', format: 'MANGA', status: 'watching', episodesWatched: 50},
      {mediaType: 'BOOK', format: 'EPUB', status: 'completed', episodesWatched: 12},
      {mediaType: 'CINEMA', format: 'MOVIE', status: 'completed', episodesWatched: 1},
    ],
    [{score: 1800, xpEarned: 220, correctCount: 9, totalQuestions: 10}],
    {seasonalXP: 5200}
  );

  assert.equal(stats.episodesCount, 24);
  assert.equal(stats.chaptersCount, 50);
  assert.equal(stats.booksCount, 1);
  assert.equal(stats.cinemaCount, 1);
  assert.equal(stats.animeXp, 24 * 15 + 120);
  assert.equal(stats.mangaXp, 50 * 8);
  assert.equal(stats.booksXp, 12 * 15 + 150);
  assert.equal(stats.cinemaXp, 40 + 100);
  assert.equal(stats.arenaXp, 220);
  assert.equal(stats.arenaWins, 1);
  assert.equal(stats.astralRank, 'Nova');
});

test('sortAndRankLeaderboard & computeGlobalTop5Badges filter scope, compute Top-5 strictly, and exclude #6', () => {
  const profiles = [
    {uid: 'u1', displayName: 'One', animeXp: 9000, mangaXp: 100, booksXp: 50, cinemaXp: 100, arenaXp: 500, lifetimeXP: 9750, seasonalXP: 4000},
    {uid: 'u2', displayName: 'Two', animeXp: 8000, mangaXp: 200, booksXp: 50, cinemaXp: 100, arenaXp: 400, lifetimeXP: 8750, seasonalXP: 3500},
    {uid: 'u3', displayName: 'Three', animeXp: 7000, mangaXp: 300, booksXp: 50, cinemaXp: 100, arenaXp: 300, lifetimeXP: 7750, seasonalXP: 3000},
    {uid: 'u4', displayName: 'Four', animeXp: 6000, mangaXp: 400, booksXp: 50, cinemaXp: 100, arenaXp: 200, lifetimeXP: 6750, seasonalXP: 2500},
    {uid: 'u5', displayName: 'Five', animeXp: 5000, mangaXp: 500, booksXp: 50, cinemaXp: 100, arenaXp: 100, lifetimeXP: 5750, seasonalXP: 2000},
    {uid: 'u6', displayName: 'Six', animeXp: 4000, mangaXp: 9500, booksXp: 50, cinemaXp: 100, arenaXp: 50, lifetimeXP: 13700, seasonalXP: 1000},
  ];

  // Global Top 5 overall all-time ONLY (no per-category badges):
  // u6 is #1 overall (13700), u1..u4 are #2..#5, and u5 (5750) is #6 -> excluded!
  const badgesU6 = computeGlobalTop5Badges(profiles, 'u6');
  assert.deepEqual(badgesU6, [{category: 'overall', label: 'Global', rank: 1}]);

  const badgesU4 = computeGlobalTop5Badges(profiles, 'u4');
  assert.deepEqual(badgesU4, [{category: 'overall', label: 'Global', rank: 5}]);

  // u5 is #6 overall -> excluded even though #5 in Anime!
  const badgesU5 = computeGlobalTop5Badges(profiles, 'u5');
  assert.deepEqual(badgesU5, []);

  // Normalized role resolution detects Monarch & Sentinel from raw roles or sentinelUids
  assert.equal(getEffectiveUserRole('u1', 'owner'), 'monarch');
  assert.equal(
    getEffectiveUserRole('sid', 'member', {sentinelUids: ['sid']}),
    'sentinel'
  );
  assert.equal(
    getEffectiveUserRole('sid', 'member', {staffSettings: {sentinelUids: ['sid']}}),
    'sentinel'
  );
  assert.equal(getEffectiveUserRole('u3', 'member'), 'member');

  // Friends Squad scope only includes self + friends
  const friendsBoard = sortAndRankLeaderboard(profiles, {
    scope: 'friends',
    myFriendUids: ['u3'],
    currentUid: 'u5',
    timeframe: 'seasonal',
    category: 'all',
    sentinelUids: ['u3'],
  });
  assert.equal(friendsBoard.totalParticipants, 2);
  assert.equal(friendsBoard.topList[0].uid, 'u3');
  assert.equal(friendsBoard.topList[0].role, 'sentinel');
  assert.equal(friendsBoard.topList[1].uid, 'u5');
  assert.equal(friendsBoard.currentUserEntry?.rank, 2);
});

test('resolveAppCoatingTokens differentiates Monarch, Sentinel, Transcendent, off-state, and Light Mode', () => {
  const off = resolveAppCoatingTokens({
    enabled: false,
    coatMode: 'role',
    role: 'monarch',
    seasonalRank: 'Transcendent',
  });
  assert.equal(off.active, false);

  const monarchRole = resolveAppCoatingTokens({
    enabled: true,
    coatMode: 'role',
    role: 'monarch',
    seasonalRank: 'Transcendent',
  });
  assert.equal(monarchRole.source, 'monarch');
  assert.equal(monarchRole.primary, '#E11D48');

  const sentinelRole = resolveAppCoatingTokens({
    enabled: true,
    coatMode: 'role',
    role: 'sentinel',
    seasonalRank: 'Spark',
  });
  assert.equal(sentinelRole.source, 'sentinel');
  assert.equal(sentinelRole.primary, '#38BDF8');

  const transcendentRank = resolveAppCoatingTokens({
    enabled: true,
    coatMode: 'rank',
    role: 'monarch',
    seasonalRank: 'Transcendent',
    isLightMode: true,
  });
  assert.equal(transcendentRank.source, 'Transcendent');
  assert.notEqual(transcendentRank.surfaceTint, 'transparent');
});

test('canEvaluateOnboarding gates deterministically until auth and cloud profile sync resolve', () => {
  assert.equal(
    canEvaluateOnboarding({
      isAuthResolved: false,
      isCloudProfileSynced: false,
      hasCompletedOnboarding: false,
      dismissedLocally: false,
    }),
    false
  );
  assert.equal(
    canEvaluateOnboarding({
      isAuthResolved: true,
      isCloudProfileSynced: false,
      hasCompletedOnboarding: false,
      dismissedLocally: false,
    }),
    false
  );
  assert.equal(
    canEvaluateOnboarding({
      isAuthResolved: true,
      isCloudProfileSynced: true,
      hasCompletedOnboarding: true,
      dismissedLocally: false,
    }),
    false
  );
  assert.equal(
    canEvaluateOnboarding({
      isAuthResolved: true,
      isCloudProfileSynced: true,
      hasCompletedOnboarding: false,
      dismissedLocally: false,
    }),
    true
  );
  assert.equal(
    canEvaluateOnboarding({
      isAuthResolved: false,
      isCloudProfileSynced: false,
      hasCompletedOnboarding: true,
      dismissedLocally: true,
      autostartBypass: true,
    }),
    true
  );
});

test('serializeFullVaultBackup & parseAndValidateVaultBackup preserve full state and reject malformed payloads', () => {
  const json = serializeFullVaultBackup({
    version: 2,
    exportedAt: '2026-12-07T00:00:00.000Z',
    appVersion: 'v2.1.0',
    watchlist: [
      {
        uid: 'u1',
        anilistId: 21,
        title: 'ONE PIECE',
        format: 'TV',
        status: 'watching',
        episodesWatched: 1122,
        mustWatch: true,
      },
    ],
    customLists: [],
    customLinks: [],
    hiddenSiteNames: ['ExampleHiddenSite'],
    bookProgress: {
      book1: {bookKey: 'book1', title: 'Dune', lastPage: 42, totalPages: 400, updatedAt: 12345},
    },
    preferences: {
      theme: 'crimson',
      bgMode: 'slate',
      appCoatEnabled: true,
      coatMode: 'role',
    },
  });

  const parsed = parseAndValidateVaultBackup(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.watchlist.length, 1);
    assert.deepEqual(parsed.data.hiddenSiteNames, ['ExampleHiddenSite']);
    assert.equal(parsed.data.bookProgress?.book1.lastPage, 42);
    assert.equal(parsed.data.preferences?.appCoatEnabled, true);
  }

  const bad = parseAndValidateVaultBackup('{not json');
  assert.equal(bad.ok, false);
  const missingList = parseAndValidateVaultBackup('{"version":2}');
  assert.equal(missingList.ok, false);
});
