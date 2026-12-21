import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEpisodeKey,
  computeRatingAggregateAfterVote,
  getMediaKey,
} from './communityRatings';
import {
  computeRebalancedLifetimeXp,
  evaluateOneTimeRatingXp,
  XP_RATE_EPISODE,
  XP_RATE_TITLE,
} from './xpConstants';

test('computeRatingAggregateAfterVote handles add, update, and clear without double counting', () => {
  // First vote of 8
  const r1 = computeRatingAggregateAfterVote(0, 0, null, 8);
  assert.deepEqual(r1, {sum: 8, count: 1, avg: 8});

  // Second user votes 10
  const r2 = computeRatingAggregateAfterVote(r1.sum, r1.count, null, 10);
  assert.deepEqual(r2, {sum: 18, count: 2, avg: 9});

  // First user updates vote from 8 to 6 (count stays 2!)
  const r3 = computeRatingAggregateAfterVote(r2.sum, r2.count, 8, 6);
  assert.deepEqual(r3, {sum: 16, count: 2, avg: 8});

  // Second user clears vote (10 -> null)
  const r4 = computeRatingAggregateAfterVote(r3.sum, r3.count, 10, null);
  assert.deepEqual(r4, {sum: 6, count: 1, avg: 6});

  // First user clears final vote (6 -> null)
  const r5 = computeRatingAggregateAfterVote(r4.sum, r4.count, 6, null);
  assert.deepEqual(r5, {sum: 0, count: 0, avg: 0});
});

test('getMediaKey and buildEpisodeKey produce clean Firestore-safe IDs', () => {
  assert.equal(getMediaKey({id: 21, mediaType: 'ANIME'}), 'anime_21');
  assert.equal(getMediaKey({id: 30002, mediaType: 'MANGA'}), 'manga_30002');
  assert.equal(
    getMediaKey({id: 900001, tmdbId: 1399, cinemaKind: 'tv', mediaType: 'CINEMA'}),
    'tmdb_tv_1399'
  );
  assert.equal(
    getMediaKey({id: 900002, tmdbId: 27205, cinemaKind: 'movie', mediaType: 'CINEMA'}),
    'tmdb_movie_27205'
  );
  assert.equal(buildEpisodeKey(2, 12), 's2_e12');
  assert.equal(buildEpisodeKey(null, 5), 's1_e5');
});

test('evaluateOneTimeRatingXp prevents XP farming on edited ratings', () => {
  const first = evaluateOneTimeRatingXp([], 'anime_21', XP_RATE_TITLE);
  assert.equal(first.isFirstTime, true);
  assert.equal(first.xpAwarded, 100);
  assert.deepEqual(first.nextKeys, ['anime_21']);

  const repeat = evaluateOneTimeRatingXp(first.nextKeys, 'anime_21', XP_RATE_TITLE);
  assert.equal(repeat.isFirstTime, false);
  assert.equal(repeat.xpAwarded, 0);

  const epFirst = evaluateOneTimeRatingXp([], 'anime_21__s1_e1', XP_RATE_EPISODE);
  assert.equal(epFirst.xpAwarded, 25);
  const epRepeat = evaluateOneTimeRatingXp(epFirst.nextKeys, 'anime_21__s1_e1', XP_RATE_EPISODE);
  assert.equal(epRepeat.xpAwarded, 0);
});

test('computeRebalancedLifetimeXp upgrades legacy XP and never lowers existing balance', () => {
  const upgraded = computeRebalancedLifetimeXp({
    currentLifetimeXp: 500,
    watchlistEntries: [
      {
        mediaType: 'ANIME',
        format: 'TV',
        status: 'completed',
        episodesWatched: 12,
        rating: 9,
        episodeRatings: {s1_e1: 10, s1_e2: 8},
      },
      {
        mediaType: 'CINEMA',
        format: 'MOVIE',
        status: 'completed',
        episodesWatched: 1,
        rating: 8,
      },
    ],
    existingBonusXp: 200,
  });
  // Anime: 12*40 + 350 = 830; Movie: 180; Rated titles: 2*100 = 200; Rated eps: 2*25 = 50; Bonus: 200 -> 1460
  assert.equal(upgraded, 1460);

  // Never lowers an already higher XP balance
  const preserved = computeRebalancedLifetimeXp({
    currentLifetimeXp: 50000,
    watchlistEntries: [
      {
        mediaType: 'ANIME',
        format: 'TV',
        status: 'watching',
        episodesWatched: 2,
      },
    ],
  });
  assert.equal(preserved, 50000);
});
