import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatEpisodeAirDate,
  formatEpisodeRuntime,
  inferAnimeSeasonNumber,
  mergeRemoteEpisodeLists,
  normalizeJikanEpisodeScore,
  resolveBestEpisodeRating,
} from './episodeGuideMeta';

test('normalizeJikanEpisodeScore converts Jikan 1-5 scale to 0-10 scale', () => {
  assert.equal(normalizeJikanEpisodeScore(null), null);
  assert.equal(normalizeJikanEpisodeScore(0), null);
  assert.equal(normalizeJikanEpisodeScore(4.25), 8.5);
  assert.equal(normalizeJikanEpisodeScore(5), 10);
  assert.equal(normalizeJikanEpisodeScore(8.4), 8.4);
  assert.equal(normalizeJikanEpisodeScore(12), 10);
});

test('resolveBestEpisodeRating follows IMDb -> TMDB -> MAL -> null priority', () => {
  assert.deepEqual(
    resolveBestEpisodeRating({imdbRating: 9.1, tmdbRating: 8.3, jikanScore: 4.5}),
    {score: 9.1, source: 'imdb', label: 'IMDb'}
  );
  assert.deepEqual(
    resolveBestEpisodeRating({imdbRating: null, tmdbRating: 8.34, jikanScore: 4.5}),
    {score: 8.3, source: 'tmdb', label: 'TMDB'}
  );
  assert.deepEqual(
    resolveBestEpisodeRating({imdbRating: 0, tmdbRating: null, jikanScore: 4.35, tvmazeRating: 8.1}),
    {score: 8.7, source: 'mal', label: 'MAL'}
  );
  assert.deepEqual(
    resolveBestEpisodeRating({imdbRating: null, tmdbRating: 0, jikanScore: null, tvmazeRating: 8.24}),
    {score: 8.2, source: 'tvmaze', label: 'TVmaze'}
  );
  assert.equal(
    resolveBestEpisodeRating({imdbRating: null, tmdbRating: 0, jikanScore: null, tvmazeRating: null}),
    null
  );
});

test('formatEpisodeAirDate formats YYYY-MM-DD cleanly as Mon D, YYYY', () => {
  assert.equal(formatEpisodeAirDate('2011-04-06'), 'Apr 6, 2011');
  assert.equal(formatEpisodeAirDate('2023-12-25T00:00:00+00:00'), 'Dec 25, 2023');
  assert.equal(formatEpisodeAirDate(null), null);
  assert.equal(formatEpisodeAirDate('invalid-date'), null);
});

test('formatEpisodeRuntime formats minutes and hours cleanly', () => {
  assert.equal(formatEpisodeRuntime(25), '25m');
  assert.equal(formatEpisodeRuntime(60), '1h');
  assert.equal(formatEpisodeRuntime(82), '1h 22m');
  assert.equal(formatEpisodeRuntime(0), null);
  assert.equal(formatEpisodeRuntime(null), null);
});

test('mergeRemoteEpisodeLists preserves primary ratings and fills missing stills/overviews from fallback', () => {
  const merged = mergeRemoteEpisodeLists(
    [{number: 1, name: 'Pilot', imdbRating: 9.0, tmdbRating: 8.2}],
    [
      {
        number: 1,
        name: 'Fallback Pilot',
        overview: 'An unforgettable premiere.',
        stillUrl: 'https://media.kitsu.app/ep1.jpg',
        runtime: 24,
        airDate: '2011-04-06',
      },
      {
        number: 2,
        name: 'Episode Two',
        overview: 'Next chapter.',
        stillUrl: 'https://media.kitsu.app/ep2.jpg',
      },
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].name, 'Pilot');
  assert.equal(merged[0].imdbRating, 9.0);
  assert.equal(merged[0].stillUrl, 'https://media.kitsu.app/ep1.jpg');
  assert.equal(merged[0].overview, 'An unforgettable premiere.');
  assert.equal(merged[0].runtime, 24);
  assert.equal(merged[1].name, 'Episode Two');
});

test('inferAnimeSeasonNumber detects sequel season numbers accurately', () => {
  assert.equal(inferAnimeSeasonNumber('Black Clover Season 2'), 2);
  assert.equal(inferAnimeSeasonNumber('The Apothecary Diaries Season 3'), 3);
  assert.equal(inferAnimeSeasonNumber('Blue Box S2'), 2);
  assert.equal(inferAnimeSeasonNumber('Attack on Titan 3rd Season'), 3);
  assert.equal(inferAnimeSeasonNumber('Mob Psycho 100 II'), 2);
  assert.equal(inferAnimeSeasonNumber('Hunter x Hunter (2011)'), 1);
  assert.equal(inferAnimeSeasonNumber('ONE PIECE'), 1);
  assert.equal(inferAnimeSeasonNumber('Jujutsu Kaisen', 'Jujutsu Kaisen 2nd Season'), 2);
});
