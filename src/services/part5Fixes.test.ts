import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dedupeMediaPreserveLibrary,
  isStrictlyUnreleasedMedia,
} from './mediaUtils';
import {normalizeTmdbToAnimeMedia} from './tmdb';
import {
  findWatchlistDuplicateGroups,
  normalizeWatchlistDedupeKey,
} from './part3Logic';
import {resolveEquippedRyuStage} from './ryuLogic';
import type {AnimeMedia, WatchlistEntry} from '../types/anime';

function makeAnimeMedia(overrides: Partial<AnimeMedia> & {id: number; romaji: string}): AnimeMedia {
  const {romaji, ...rest} = overrides;
  return {
    idMal: null,
    type: 'ANIME',
    format: 'TV',
    status: 'FINISHED',
    title: {romaji, english: romaji, native: null},
    coverImage: {
      large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/b1.jpg',
      extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/b1.jpg',
      color: null,
    },
    bannerImage: null,
    description: 'Test description',
    episodes: 12,
    chapters: null,
    volumes: null,
    duration: 24,
    averageScore: 80,
    popularity: 10000,
    season: 'SPRING',
    seasonYear: 2024,
    startDate: {year: 2024, month: 4, day: 1},
    endDate: null,
    genres: ['Action'],
    studios: {nodes: []},
    nextAiringEpisode: null,
    relations: {edges: []},
    ...rest,
  };
}

function makeWatchlistEntry(
  overrides: Partial<WatchlistEntry> & {anilistId: number; title: string}
): WatchlistEntry {
  return {
    uid: 'u1',
    coverImage: 'https://example.com/poster.jpg',
    format: 'TV',
    mediaType: 'ANIME',
    totalEpisodes: 12,
    mediaStatus: 'FINISHED',
    genres: ['Action'],
    status: 'watching',
    episodesWatched: 1,
    watchedEpisodeNumbers: [1],
    rating: null,
    mustWatch: false,
    customTags: [],
    updatedAt: 1000,
    ...overrides,
  };
}

test('Bug #2: dedupeMediaPreserveLibrary collapses MAL offsets, article variants, and upgrades library hits', () => {
  const jikanCopy = makeAnimeMedia({
    id: 40_000_000 + 48316,
    romaji: 'The Eminence in Shadow',
    episodes: 20,
    coverImage: {
      large: 'https://example.com/placeholder.jpg',
      extraLarge: 'https://example.com/placeholder.jpg',
      color: null,
    },
  });
  const anilistCopy = makeAnimeMedia({
    id: 130298,
    idMal: 48316,
    romaji: 'Eminence in Shadow',
    episodes: 20,
    bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/130298.jpg',
  });

  // Even when Jikan arrives first, AniList (richer + same MAL id) replaces it in-place
  const merged = dedupeMediaPreserveLibrary([jikanCopy, anilistCopy]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 130298);

  // If user has Jikan entry in library, library membership takes precedence
  const keepLib = dedupeMediaPreserveLibrary([anilistCopy, jikanCopy], {
    [jikanCopy.id]: {anilistId: jikanCopy.id},
  });
  assert.equal(keepLib.length, 1);
  assert.equal(keepLib[0].id, jikanCopy.id);
});

test('Bug #5 & #7: normalizeTmdbToAnimeMedia and isStrictlyUnreleasedMedia guard upcoming/TBA/future theatrical movies', () => {
  const emptyDateMovie = normalizeTmdbToAnimeMedia(
    {
      id: 991,
      media_type: 'movie',
      title: 'Untitled Upcoming Film',
      release_date: '',
      status: 'Planned',
    },
    'movie'
  );
  assert.equal(emptyDateMovie.status, 'NOT_YET_RELEASED');
  assert.equal(isStrictlyUnreleasedMedia(emptyDateMovie), true);

  const tomorrow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const yyyy = tomorrow.getFullYear();
  const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const dd = String(tomorrow.getDate()).padStart(2, '0');
  const futureDateStr = `${yyyy}-${mm}-${dd}`;

  // Festival premiere earlier this year, US theatrical tomorrow (not yet "Released")
  const theatricalTomorrow = normalizeTmdbToAnimeMedia(
    {
      id: 992,
      media_type: 'movie',
      title: 'Tomorrow Premiere Movie',
      release_date: '2025-01-15',
      status: 'Post Production',
      release_dates: {
        results: [
          {
            iso_3166_1: 'US',
            release_dates: [{type: 3, release_date: `${futureDateStr}T00:00:00.000Z`}],
          },
        ],
      },
    },
    'movie'
  );
  assert.equal(theatricalTomorrow.status, 'NOT_YET_RELEASED');
  assert.equal(isStrictlyUnreleasedMedia(theatricalTomorrow), true);

  const releasedPastMovie = normalizeTmdbToAnimeMedia(
    {
      id: 993,
      media_type: 'movie',
      title: 'Classic Released Film',
      release_date: '2016-08-26',
      status: 'Released',
      runtime: 106,
    },
    'movie'
  );
  assert.equal(releasedPastMovie.status, 'FINISHED');
  assert.equal(releasedPastMovie.startDate?.year, 2016);
  assert.equal(isStrictlyUnreleasedMedia(releasedPastMovie), false);
});

test('Bug #9: One Piece Anime (1999) and One Piece Live-Action (2023) remain strictly separate', () => {
  const animeKey = normalizeWatchlistDedupeKey('One Piece', 'TV', 'ANIME');
  const liveActionKey = normalizeWatchlistDedupeKey('One Piece', 'TV', 'CINEMA');
  assert.equal(animeKey, 'TV:one piece');
  assert.equal(liveActionKey, 'CINEMA_TV:one piece');
  assert.notEqual(animeKey, liveActionKey);

  const entries: WatchlistEntry[] = [
    makeWatchlistEntry({
      anilistId: 21,
      title: 'One Piece',
      format: 'TV',
      mediaType: 'ANIME',
      seasonYear: 1999,
      totalEpisodes: 1122,
    }),
    makeWatchlistEntry({
      anilistId: 100_111_110,
      tmdbId: 111110,
      title: 'One Piece',
      format: 'TV',
      mediaType: 'CINEMA',
      seasonYear: 2023,
      totalEpisodes: 8,
    }),
  ];
  assert.equal(findWatchlistDuplicateGroups(entries).length, 0);

  // Distinct release years within the same bucket also stay isolated
  const remakes: WatchlistEntry[] = [
    makeWatchlistEntry({
      anilistId: 100_008_587,
      title: 'The Lion King',
      format: 'MOVIE',
      mediaType: 'CINEMA',
      seasonYear: 1994,
    }),
    makeWatchlistEntry({
      anilistId: 100_420_818,
      title: 'The Lion King',
      format: 'MOVIE',
      mediaType: 'CINEMA',
      seasonYear: 2019,
    }),
  ];
  assert.equal(findWatchlistDuplicateGroups(remakes).length, 0);
});

test('Bug #12: resolveEquippedRyuStage allows switching to any unlocked stage while clamping locked forms', () => {
  assert.equal(resolveEquippedRyuStage(1, null), 1); // Seq 9 Initiate
  assert.equal(resolveEquippedRyuStage(1, 2), 1);
  assert.equal(resolveEquippedRyuStage(1, 3), 1);

  assert.equal(resolveEquippedRyuStage(4, null), 2); // Seq 6 Conqueror
  assert.equal(resolveEquippedRyuStage(4, 1), 1);
  assert.equal(resolveEquippedRyuStage(4, 2), 2);
  assert.equal(resolveEquippedRyuStage(4, 3), 2);

  assert.equal(resolveEquippedRyuStage(7, null), 3); // Seq 3 Eternal
  assert.equal(resolveEquippedRyuStage(7, 1), 1);
  assert.equal(resolveEquippedRyuStage(7, 2), 2);
  assert.equal(resolveEquippedRyuStage(7, 3), 3);
});
