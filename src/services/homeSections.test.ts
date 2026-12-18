import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContinueMediaItems,
  buildSquadActivityItems,
  selectTopRatedSeasonalAnime,
} from './homeSections.ts';
import type {
  AnimeMedia,
  FriendProfile,
  GroupWatchlistEntry,
  WatchlistEntry,
} from '../types/anime.ts';

function makeWatchEntry(partial: Partial<WatchlistEntry> & {anilistId: number; title: string}): WatchlistEntry {
  return {
    uid: 'u1',
    format: 'TV',
    status: 'watching',
    episodesWatched: 3,
    totalEpisodes: 12,
    mustWatch: false,
    ...partial,
  };
}

function makeMedia(id: number, averageScore: number | null, popularity: number | null, idMal: number | null = null): AnimeMedia {
  return {
    id,
    idMal,
    title: {english: `Title ${id}`, romaji: `Title ${id}`, native: null},
    coverImage: {large: null, extraLarge: null, color: null},
    bannerImage: null,
    description: null,
    genres: [],
    averageScore,
    popularity,
    format: 'TV',
    episodes: 12,
    duration: 24,
    status: 'RELEASING',
    startDate: null,
    endDate: null,
    season: 'FALL',
    seasonYear: 2026,
    nextAiringEpisode: null,
  };
}

test('buildContinueMediaItems handles Anime, Manga, Cinema, and Books and sorts most recent first', () => {
  const entries: WatchlistEntry[] = [
    makeWatchEntry({anilistId: 1, title: 'Solo Anime', mediaType: 'ANIME', episodesWatched: 6, totalEpisodes: 12, updatedAt: 1000}),
    makeWatchEntry({anilistId: 2, title: 'Done Anime', status: 'completed', episodesWatched: 12, totalEpisodes: 12, updatedAt: 5000}),
    makeWatchEntry({anilistId: 3, title: 'Kagurabachi', mediaType: 'MANGA', format: 'MANGA', episodesWatched: 45, totalEpisodes: null, updatedAt: 4000}),
    makeWatchEntry({anilistId: 100_000_050, title: 'Severance', mediaType: 'CINEMA', format: 'TV', episodesWatched: 2, totalEpisodes: 10, updatedAt: 2500}),
    makeWatchEntry({anilistId: 200_000_010, title: 'Dune Book', mediaType: 'BOOK', format: 'EPUB', episodesWatched: 4, totalEpisodes: 20, updatedAt: 3500}),
  ];

  const items = buildContinueMediaItems(entries, 10);
  assert.equal(items.length, 4);
  assert.deepEqual(
    items.map((i) => ({id: i.entry.anilistId, medium: i.medium, unit: i.unitLabel, text: i.progressText})),
    [
      {id: 3, medium: 'MANGA', unit: 'Ch', text: 'Ch 45'},
      {id: 200_000_010, medium: 'BOOK', unit: 'Ch', text: 'Ch 4 / 20'},
      {id: 100_000_050, medium: 'CINEMA', unit: 'Ep', text: 'Ep 2 / 10'},
      {id: 1, medium: 'ANIME', unit: 'Ep', text: 'Ep 6 / 12'},
    ]
  );
  assert.equal(items[3]?.progressPct, 50);
});

test('buildSquadActivityItems produces zero mock items and prioritizes real completed/rated squad entries', () => {
  assert.deepEqual(
    buildSquadActivityItems({currentUid: 'me', friendProfiles: [], groupWatchlist: []}),
    []
  );

  const friends: FriendProfile[] = [
    {
      uid: 'me',
      displayName: 'Me',
      episodesWatched: 10,
      moviesWatched: 0,
      completedCount: 1,
      visibility: 'friends',
    },
    {
      uid: 'f1',
      displayName: 'Mikasa',
      photoURL: 'https://example.com/m.png',
      episodesWatched: 40,
      moviesWatched: 2,
      completedCount: 4,
      visibility: 'friends',
      updatedAt: 900,
      watchlistItems: [
        {anilistId: 99, title: 'Frieren', format: 'TV', status: 'completed', episodesWatched: 28, rating: 10},
      ],
    },
    {
      uid: 'f2',
      displayName: 'DeletedUser',
      deleted: true,
      episodesWatched: 1,
      moviesWatched: 0,
      completedCount: 0,
      visibility: 'friends',
    },
  ];

  const groupWatchlist: GroupWatchlistEntry[] = [
    {
      uid: 'me',
      userName: 'Me',
      anilistId: 77,
      title: 'My Show',
      format: 'TV',
      status: 'completed',
      episodesWatched: 12,
      rating: 9,
      mustWatch: true,
      genres: [],
      visibility: 'friends',
      updatedAt: 5000,
    },
    {
      uid: 'f1',
      userName: 'Mikasa',
      anilistId: 101,
      title: 'Dandadan',
      format: 'TV',
      status: 'watching',
      episodesWatched: 8,
      rating: 9,
      mustWatch: false,
      genres: [],
      visibility: 'friends',
      updatedAt: 3000,
    },
    {
      uid: 'f2',
      userName: 'DeletedUser',
      anilistId: 102,
      title: 'Hidden',
      format: 'TV',
      status: 'completed',
      episodesWatched: 12,
      rating: 8,
      mustWatch: false,
      genres: [],
      visibility: 'friends',
      updatedAt: 4000,
    },
  ];

  const items = buildSquadActivityItems({
    currentUid: 'me',
    friendProfiles: friends,
    groupWatchlist,
    limit: 10,
  });

  assert.equal(items.length, 2);
  assert.equal(items[0]?.anilistId, 101);
  assert.equal(items[0]?.actionLabel, 'Rated ★ 9');
  assert.equal(items[0]?.avatarUrl, 'https://example.com/m.png');
  assert.equal(items[1]?.anilistId, 99);
  assert.equal(items[1]?.actionLabel, 'Completed · ★ 10');
});

test('selectTopRatedSeasonalAnime filters low-popularity outliers when popular titles exist and sorts by score desc', () => {
  const raw: AnimeMedia[] = [
    makeMedia(1, 95, 500), // niche high score below 10k popularity threshold
    makeMedia(2, 86, 42000, 5002),
    makeMedia(3, 91, 88000, 5003),
    makeMedia(4, 89, 25000, 5004),
    makeMedia(5, 84, 15000, 5005),
    makeMedia(6, 91, 88000, 5003), // duplicate MAL id
    makeMedia(7, null, 60000), // unscored
  ];

  const top = selectTopRatedSeasonalAnime(raw, 10000, 10);
  assert.deepEqual(
    top.map((m) => m.id),
    [3, 4, 2, 5]
  );
});
