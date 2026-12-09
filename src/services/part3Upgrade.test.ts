import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPLETION_ROLLBACK_WINDOW_MS,
  buildWatchlistFranchiseGroups,
  computeSyncedEpisodeTotal,
  evaluateXpLedgerMutation,
  findWatchlistDuplicateGroups,
  getOrderedCinemaAudioTabs,
  mergeDuplicateWatchlistGroup,
  normalizeWatchlistDedupeKey,
} from './part3Logic';
import {
  isCinemaTitleRelevant,
  isGenuineLandscapeBanner,
  upgradeItunesArtworkUrl,
} from './mediaUtils';
import type {WatchlistEntry, XpHighWaterLedger} from '../types/anime';

function makeEntry(overrides: Partial<WatchlistEntry> & {anilistId: number; title: string}): WatchlistEntry {
  return {
    uid: 'test-uid',
    coverImage: 'https://example.com/poster.jpg',
    format: 'TV',
    mediaType: 'ANIME',
    totalEpisodes: null,
    mediaStatus: 'FINISHED',
    genres: ['Action'],
    status: 'watching',
    episodesWatched: 0,
    watchedEpisodeNumbers: [],
    rating: null,
    mustWatch: false,
    customTags: [],
    updatedAt: Date.now(),
    ...overrides,
  };
}

test('normalizeWatchlistDedupeKey groups matching titles cleanly per bucket', () => {
  assert.equal(
    normalizeWatchlistDedupeKey('High School DxD', 'TV', 'ANIME'),
    normalizeWatchlistDedupeKey('High School DxD!', 'TV', 'ANIME')
  );
  assert.notEqual(
    normalizeWatchlistDedupeKey('Your Name.', 'MOVIE', 'ANIME'),
    normalizeWatchlistDedupeKey('Your Name.', 'MANGA', 'MANGA')
  );
});

test('findWatchlistDuplicateGroups and mergeDuplicateWatchlistGroup preserve best data and journals', () => {
  const dupA = makeEntry({
    anilistId: 99_000_123,
    title: 'High School DxD',
    episodesWatched: 10,
    totalEpisodes: 12,
    coverImage: '',
    status: 'watching',
    customTags: ['Rewatch'],
    episodeJournal: [{ep: 5, text: 'Great fight scene', updatedAt: 1000}],
  });
  const dupB = makeEntry({
    anilistId: 11617,
    title: 'High School DxD',
    episodesWatched: 12,
    totalEpisodes: 12,
    coverImage: 'https://cdn.example.com/dxd.jpg',
    status: 'completed',
    rating: 9,
    customTags: ['Classic'],
    episodeJournal: [{ep: 12, text: 'Strong finale', updatedAt: 2000}],
  });

  const groups = findWatchlistDuplicateGroups([dupA, dupB]);
  assert.equal(groups.length, 1);
  const {keeper, duplicateIds} = mergeDuplicateWatchlistGroup(groups[0]);
  assert.equal(keeper.anilistId, 11617);
  assert.deepEqual(duplicateIds, [99_000_123]);
  assert.equal(keeper.status, 'completed');
  assert.equal(keeper.episodesWatched, 12);
  assert.equal(keeper.rating, 9);
  assert.equal(keeper.episodeJournal?.length, 2);
  assert.deepEqual(keeper.customTags?.sort(), ['Classic', 'Rewatch']);
});

test('buildWatchlistFranchiseGroups unites Naruto and One Piece franchises accurately', () => {
  const entries: WatchlistEntry[] = [
    makeEntry({
      anilistId: 20,
      title: 'Naruto',
      episodesWatched: 220,
      totalEpisodes: 220,
      status: 'completed',
    }),
    makeEntry({
      anilistId: 1735,
      title: 'Naruto: Shippuden',
      episodesWatched: 350,
      totalEpisodes: 500,
      status: 'watching',
    }),
    makeEntry({
      anilistId: 16870,
      title: 'The Last: Naruto the Movie',
      format: 'MOVIE',
      episodesWatched: 0,
      totalEpisodes: 1,
      status: 'watch_later',
    }),
    makeEntry({
      anilistId: 21,
      title: 'One Piece',
      mediaStatus: 'RELEASING',
      episodesWatched: 1171,
      totalEpisodes: 1171,
      status: 'watching',
    }),
    makeEntry({
      anilistId: 141902,
      title: 'One Piece Film Red',
      format: 'MOVIE',
      episodesWatched: 1,
      totalEpisodes: 1,
      status: 'completed',
    }),
  ];

  const groups = buildWatchlistFranchiseGroups(entries);
  assert.equal(groups.length, 2);

  const naruto = groups.find((g) => g.title === 'Naruto');
  assert.ok(naruto);
  assert.equal(naruto.items.length, 3);
  assert.equal(naruto.totalWatched, 570);
  assert.equal(naruto.totalKnownEpisodes, 721);
  assert.equal(naruto.completedCount, 1);

  const onePiece = groups.find((g) => g.title === 'One Piece');
  assert.ok(onePiece);
  assert.equal(onePiece.items.length, 2);
  assert.equal(onePiece.totalWatched, 1172);
});

test('computeSyncedEpisodeTotal tracks ongoing airing series without capping', () => {
  assert.equal(
    computeSyncedEpisodeTotal({
      cachedEpisodes: 1122,
      nextAiringEpisode: 1172,
      subEps: 1171,
      dubEps: 1122,
      isReleasing: true,
    }),
    1171
  );
  assert.equal(
    computeSyncedEpisodeTotal({
      cachedEpisodes: 12,
      subEps: 12,
      dubEps: 12,
      isReleasing: false,
    }),
    12
  );
});

test('getOrderedCinemaAudioTabs enforces English -> Eng Sub -> Hindi ordering', () => {
  const tabs = getOrderedCinemaAudioTabs();
  assert.deepEqual(tabs, [
    {id: 'eng_dub', label: 'English'},
    {id: 'sub', label: 'Eng Sub'},
    {id: 'hindi_dub', label: 'Hindi'},
  ]);
});

test('evaluateXpLedgerMutation blocks delete+re-add XP farming and enforces 10-minute grace rollback', () => {
  let ledger: XpHighWaterLedger = {
    awardedTitleKeys: [],
    highestRewardedProgress: {},
    completedRewardedKeys: [],
    completionTimestamps: {},
  };

  // Watch 12 episodes + complete (12 * 15 + 100 = 280 XP)
  const step1 = evaluateXpLedgerMutation({
    ledger,
    title: 'Solo Leveling',
    mediaType: 'ANIME',
    anilistId: 151807,
    nextProgress: 12,
    prevStatus: 'watching',
    nextStatus: 'completed',
    nowMs: 1_000_000,
  });
  assert.equal(step1.xpDelta, 280);
  ledger = step1.nextLedger;

  // Un-complete within 5 minutes -> only 100 completion bonus rolls back
  const step2 = evaluateXpLedgerMutation({
    ledger,
    title: 'Solo Leveling',
    mediaType: 'ANIME',
    anilistId: 151807,
    nextProgress: 12,
    prevStatus: 'completed',
    nextStatus: 'watching',
    nowMs: 1_000_000 + 5 * 60 * 1000,
  });
  assert.equal(step2.rolledBackCompletion, true);
  assert.equal(step2.xpDelta, -100);
  ledger = step2.nextLedger;

  // Re-complete grants +100 once; deleting + re-adding 12 eps grants 0 duplicate episode XP
  const step3 = evaluateXpLedgerMutation({
    ledger,
    title: 'Solo Leveling',
    mediaType: 'ANIME',
    anilistId: 151807,
    nextProgress: 12,
    prevStatus: 'watching',
    nextStatus: 'completed',
    nowMs: 2_000_000,
  });
  assert.equal(step3.xpDelta, 100);
  ledger = step3.nextLedger;

  // Un-completing AFTER 10-min grace window preserves permanent XP (delta = 0)
  const step4 = evaluateXpLedgerMutation({
    ledger,
    title: 'Solo Leveling',
    mediaType: 'ANIME',
    anilistId: 151807,
    nextProgress: 12,
    prevStatus: 'completed',
    nextStatus: 'watching',
    nowMs: 2_000_000 + COMPLETION_ROLLBACK_WINDOW_MS + 1000,
  });
  assert.equal(step4.rolledBackCompletion, false);
  assert.equal(step4.xpDelta, 0);
  ledger = step4.nextLedger;

  // Re-completing after already credited yields 0 extra completion bonus
  const step5 = evaluateXpLedgerMutation({
    ledger,
    title: 'Solo Leveling',
    mediaType: 'ANIME',
    anilistId: 151807,
    nextProgress: 12,
    prevStatus: 'watching',
    nextStatus: 'completed',
    nowMs: 4_000_000,
  });
  assert.equal(step5.xpDelta, 0);
});

test('isCinemaTitleRelevant rejects unrelated keyword matches and accepts exact/year-tagged matches', () => {
  assert.equal(isCinemaTitleRelevant('Heart of the Beast', "Marvel Studios' X-Men"), false);
  assert.equal(isCinemaTitleRelevant('Heart of the Beast', 'X-Men: Days of Future Past'), false);
  assert.equal(isCinemaTitleRelevant('Heart of the Beast', 'Beauty and the Beast'), false);
  assert.equal(isCinemaTitleRelevant('Heart of the Beast', 'Heart of the Beast (2026 film)'), true);

  assert.equal(isCinemaTitleRelevant('The Odyssey', '2001: A Space Odyssey'), false);
  assert.equal(isCinemaTitleRelevant('The Odyssey', 'The Odyssey (2026 film)'), true);
  assert.equal(isCinemaTitleRelevant('The Odyssey (2026)', 'Odyssey'), true);
});

test('upgradeItunesArtworkUrl upgrades dimensions to 600x900bb and rejects invalid/svg URLs', () => {
  assert.equal(
    upgradeItunesArtworkUrl('https://is1-ssl.mzstatic.com/image/thumb/Video/100x100bb.jpg'),
    'https://is1-ssl.mzstatic.com/image/thumb/Video/600x900bb.jpg'
  );
  assert.equal(upgradeItunesArtworkUrl('https://example.com/poster.svg'), null);
  assert.equal(upgradeItunesArtworkUrl(''), null);
});

test('isGenuineLandscapeBanner rejects vertical poster URLs, duplicates, and anime fallback banner', () => {
  const poster = 'https://image.tmdb.org/t/p/w500/abc123.jpg';
  const backdrop = 'https://image.tmdb.org/t/p/w1280/xyz987.jpg';

  assert.equal(isGenuineLandscapeBanner(backdrop, poster), true);
  assert.equal(isGenuineLandscapeBanner(poster, poster), false);
  assert.equal(isGenuineLandscapeBanner(poster, null), false);
  assert.equal(
    isGenuineLandscapeBanner('/src/assets/images/anivault_hero_backdrop_1795958439511.jpg', poster),
    false
  );
  assert.equal(
    isGenuineLandscapeBanner('https://is1-ssl.mzstatic.com/image/thumb/Video/600x900bb.jpg', ''),
    false
  );
});

