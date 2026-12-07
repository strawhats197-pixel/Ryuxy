import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWatchOrderEntries,
  classifyWatchOrderTier,
  resolveActiveWatchOrderEntryKey,
  WatchOrderBaseItem,
} from './watchOrder.ts';
import {
  BOOK_ID_OFFSET,
  dedupeMediaPreserveLibrary,
  getConciseMediaStatusLabel,
  hashBookKeyToId,
  isAllowlistedBookUrl,
  isBookMedia,
  isCinemaMedia,
  isMangaCtaReRead,
  stripCinemaTrailingYear,
} from './mediaUtils.ts';
import {AnimeMedia} from '../types/anime.ts';

function makeMedia(overrides: Partial<AnimeMedia> & {id: number}): AnimeMedia {
  return {
    id: overrides.id,
    idMal: overrides.idMal ?? null,
    type: overrides.type ?? 'ANIME',
    title: overrides.title ?? {english: `Title ${overrides.id}`, romaji: `Title ${overrides.id}`, native: null},
    coverImage: overrides.coverImage ?? {large: 'https://example.com/cover.jpg', extraLarge: null, color: null},
    bannerImage: overrides.bannerImage ?? null,
    description: overrides.description ?? null,
    genres: overrides.genres ?? [],
    averageScore: overrides.averageScore ?? null,
    popularity: overrides.popularity ?? null,
    format: overrides.format ?? 'TV',
    episodes: overrides.episodes ?? null,
    chapters: overrides.chapters ?? null,
    volumes: overrides.volumes ?? null,
    duration: overrides.duration ?? null,
    status: overrides.status ?? 'FINISHED',
    startDate: overrides.startDate ?? null,
    endDate: overrides.endDate ?? null,
    season: overrides.season ?? null,
    seasonYear: overrides.seasonYear ?? null,
    nextAiringEpisode: null,
  };
}

test('classifyWatchOrderTier classifies canon, recap, and optional entries accurately', () => {
  const tvMain: WatchOrderBaseItem = {
    id: 1,
    prefix: 'Season 1',
    typeLabel: 'TV',
    coverImage: '',
    label: 'Attack on Titan',
    year: 2013,
    episodes: 25,
    isCurrent: true,
    format: 'TV',
    relationType: 'CURRENT',
  };
  assert.deepEqual(classifyWatchOrderTier(tvMain), {canonTier: 'canon', isCanon: true});

  const recapSummary: WatchOrderBaseItem = {
    ...tvMain,
    id: 2,
    format: 'MOVIE',
    relationType: 'SUMMARY',
    label: 'Attack on Titan: Crimson Bow and Arrow',
    isCurrent: false,
  };
  assert.deepEqual(classifyWatchOrderTier(recapSummary), {canonTier: 'recap', isCanon: false});

  const recapAlt: WatchOrderBaseItem = {
    ...tvMain,
    id: 3,
    format: 'MOVIE',
    relationType: 'ALTERNATIVE',
    label: 'Made in Abyss: Journey’s Dawn',
    isCurrent: false,
  };
  assert.deepEqual(classifyWatchOrderTier(recapAlt), {canonTier: 'recap', isCanon: false});

  const recapTitle: WatchOrderBaseItem = {
    ...tvMain,
    id: 4,
    format: 'SPECIAL',
    relationType: 'SEQUEL',
    label: 'Demon Slayer: Episode of Asakusa Recap',
    isCurrent: false,
  };
  assert.deepEqual(classifyWatchOrderTier(recapTitle), {canonTier: 'recap', isCanon: false});

  const optionalOva: WatchOrderBaseItem = {
    ...tvMain,
    id: 5,
    format: 'OVA',
    relationType: 'SIDE_STORY',
    label: 'Lost Girls OVA',
    isCurrent: false,
  };
  assert.deepEqual(classifyWatchOrderTier(optionalOva), {canonTier: 'optional', isCanon: false});

  const canonMovieSequel: WatchOrderBaseItem = {
    ...tvMain,
    id: 6,
    format: 'MOVIE',
    relationType: 'SEQUEL',
    label: 'Demon Slayer: Mugen Train',
    isCurrent: false,
  };
  assert.deepEqual(classifyWatchOrderTier(canonMovieSequel), {canonTier: 'canon', isCanon: true});
});

test('buildWatchOrderEntries canon filter strictly excludes recap and optional entries', () => {
  const items: WatchOrderBaseItem[] = [
    {
      id: 101,
      prefix: 'Season 1',
      typeLabel: 'TV',
      coverImage: '',
      label: 'Example Series',
      year: 2020,
      episodes: 24,
      isCurrent: true,
      format: 'TV',
      relationType: 'CURRENT',
      sortDateScore: 20200401,
    },
    {
      id: 102,
      prefix: 'Movie',
      typeLabel: 'Movie',
      coverImage: '',
      label: 'Example Series Recap Movie I',
      year: 2021,
      episodes: 1,
      isCurrent: false,
      format: 'MOVIE',
      relationType: 'SUMMARY',
      sortDateScore: 20210101,
    },
    {
      id: 103,
      prefix: 'OVA',
      typeLabel: 'OVA',
      coverImage: '',
      label: 'Example Series Beach OVA',
      year: 2021,
      episodes: 1,
      isCurrent: false,
      format: 'OVA',
      relationType: 'SIDE_STORY',
      sortDateScore: 20210601,
    },
    {
      id: 104,
      prefix: 'Season 2',
      typeLabel: 'TV',
      coverImage: '',
      label: 'Example Series Season 2',
      year: 2022,
      episodes: 12,
      isCurrent: false,
      format: 'TV',
      relationType: 'SEQUEL',
      prequelIds: [101],
      sortDateScore: 20220401,
    },
  ];

  const allEntries = buildWatchOrderEntries(items, 'chronological', 'all');
  assert.ok(allEntries.some((e) => e.canonTier === 'recap'));
  assert.ok(allEntries.some((e) => e.canonTier === 'optional'));

  const canonEntries = buildWatchOrderEntries(items, 'chronological', 'canon');
  assert.equal(canonEntries.every((e) => e.canonTier === 'canon' && e.isCanon), true);
  assert.equal(canonEntries.some((e) => e.id === 102), false);
  assert.equal(canonEntries.some((e) => e.id === 103), false);
});

test('resolveActiveWatchOrderEntryKey picks exactly one active range slice', () => {
  const onePieceItems: WatchOrderBaseItem[] = [
    {
      id: 21,
      prefix: 'Season 1',
      typeLabel: 'TV',
      coverImage: '',
      label: 'One Piece',
      year: 1999,
      episodes: 1120,
      isCurrent: true,
      format: 'TV',
      relationType: 'CURRENT',
      sortDateScore: 19991020,
    },
    {
      id: 459,
      prefix: 'Movie',
      typeLabel: 'Movie',
      coverImage: '',
      label: 'One Piece Film: Strong World',
      year: 2009,
      episodes: 1,
      isCurrent: false,
      format: 'MOVIE',
      relationType: 'SIDE_STORY',
      sortDateScore: 20091212,
    },
    {
      id: 12859,
      prefix: 'Movie',
      typeLabel: 'Movie',
      coverImage: '',
      label: 'One Piece Film: Z',
      year: 2012,
      episodes: 1,
      isCurrent: false,
      format: 'MOVIE',
      relationType: 'SIDE_STORY',
      sortDateScore: 20121215,
    },
  ];

  const entries = buildWatchOrderEntries(onePieceItems, 'chronological', 'all');
  const tvSlices = entries.filter((e) => e.id === 21);
  assert.ok(tvSlices.length >= 2, 'Expected split episode ranges for One Piece');

  const keyAtZero = resolveActiveWatchOrderEntryKey(entries, 21, 0);
  const keyAtFiveHundred = resolveActiveWatchOrderEntryKey(entries, 21, 500);
  assert.ok(keyAtZero && keyAtFiveHundred);
  assert.notEqual(keyAtZero, keyAtFiveHundred);

  // Only one entry in the entire list should match the resolved key
  assert.equal(entries.filter((e) => e.entryKey === keyAtFiveHundred).length, 1);
});

test('stripCinemaTrailingYear and getConciseMediaStatusLabel format cinema titles and statuses', () => {
  assert.equal(stripCinemaTrailingYear('Dune: Part Two (2024)'), 'Dune: Part Two');
  assert.equal(stripCinemaTrailingYear('Spirited Away (2001)  '), 'Spirited Away');
  assert.equal(stripCinemaTrailingYear('1917'), '1917');
  assert.equal(stripCinemaTrailingYear('2001: A Space Odyssey (1968)'), '2001: A Space Odyssey');

  assert.equal(getConciseMediaStatusLabel('FINISHED', 'MOVIE', 'CINEMA'), 'Released');
  assert.equal(getConciseMediaStatusLabel('NOT_YET_RELEASED', 'MOVIE', 'CINEMA'), 'Upcoming');
  assert.equal(getConciseMediaStatusLabel('FINISHED', 'MOVIE', 'ANIME'), 'Released');
  assert.equal(getConciseMediaStatusLabel('FINISHED', 'TV', 'ANIME'), 'Completed');
  assert.equal(getConciseMediaStatusLabel('RELEASING', 'MANGA', 'MANGA'), 'Publishing');
  assert.equal(getConciseMediaStatusLabel('RELEASING', 'TV', 'ANIME'), 'Airing');
});

test('dedupeMediaPreserveLibrary keeps library entries and removes duplicate id/MAL/title entries', () => {
  const a1 = makeMedia({
    id: 500,
    idMal: 500,
    title: {english: 'Frieren', romaji: 'Sousou no Frieren', native: null},
    episodes: 28,
    format: 'TV',
    bannerImage: null,
  });
  const a2 = makeMedia({
    id: 40_000_500,
    idMal: 500,
    title: {english: 'Frieren', romaji: 'Sousou no Frieren', native: null},
    episodes: 28,
    format: 'TV',
  });
  const b1 = makeMedia({
    id: 901,
    title: {english: 'Solo Leveling', romaji: 'Ore dake Level Up na Ken', native: null},
    episodes: 12,
    format: 'TV',
    bannerImage: 'https://example.com/banner.jpg',
    description: 'Rich metadata',
  });
  const b2 = makeMedia({
    id: 40_000_901,
    title: {english: 'Solo Leveling', romaji: 'Solo Leveling', native: null},
    episodes: 12,
    format: 'TV',
  });

  const deduped = dedupeMediaPreserveLibrary([a1, a2, b2, b1], {40_000_901: {anilistId: 40_000_901}});
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].id, 500);
  // b2 was in watchlistMap so it is preserved even though b1 had richer metadata
  assert.equal(deduped[1].id, 40_000_901);
});

test('isMangaCtaReRead switches completed manga CTA to Re-read Ch. 1', () => {
  assert.equal(isMangaCtaReRead(10, 100, 'watching'), false);
  assert.equal(isMangaCtaReRead(100, 100, 'watching'), true);
  assert.equal(isMangaCtaReRead(0, null, 'completed'), true);
});

test('Book IDs sit strictly in 50M-98.9M and never collide with Cinema ID detection', () => {
  const bookId = hashBookKeyToId('gutendex:1342');
  assert.ok(bookId >= BOOK_ID_OFFSET && bookId < BOOK_ID_OFFSET + 49_000_000);
  assert.equal(isBookMedia({id: bookId}), true);
  assert.equal(isBookMedia({id: 1, type: 'BOOK'}), true);
  assert.equal(isBookMedia({id: 1, format: 'EPUB'}), true);
  assert.equal(isCinemaMedia({id: bookId, type: 'BOOK'}), false);
  assert.equal(isCinemaMedia({id: 100_000_550, type: 'BOOK'}), false);
  assert.equal(isCinemaMedia({id: 100_000_550, type: 'CINEMA'}), true);
});

test('isAllowlistedBookUrl allows safe public domain hosts and blocks SSRF targets', () => {
  assert.ok(isAllowlistedBookUrl('https://www.gutenberg.org/ebooks/1342.epub3.images'));
  assert.ok(isAllowlistedBookUrl('https://archive.org/download/alice/alice.epub'));
  assert.ok(isAllowlistedBookUrl('https://openlibrary.org/works/OL45804W'));

  assert.equal(isAllowlistedBookUrl('http://localhost:3000/secret.epub'), null);
  assert.equal(isAllowlistedBookUrl('http://127.0.0.1/secret.pdf'), null);
  assert.equal(isAllowlistedBookUrl('http://169.254.169.254/latest/meta-data'), null);
  assert.equal(isAllowlistedBookUrl('http://192.168.1.10/book.epub'), null);
  assert.equal(isAllowlistedBookUrl('https://user:pass@gutenberg.org/ebooks/1.epub'), null);
  assert.equal(isAllowlistedBookUrl('https://evil.com/malware.epub'), null);
  assert.equal(isAllowlistedBookUrl('file:///etc/passwd'), null);
  assert.equal(isAllowlistedBookUrl('javascript:alert(1)'), null);
});

import {
  formatSeasonEpisodeLabel,
  mergeViralMilestones,
  normalizeJikanEpisodeRating10,
  OFFLINE_HALL_OF_FAME_MILESTONES,
  resolveMilestoneBackdrop,
} from './viralMilestones.ts';
import {
  getCuratedSeedShelves,
  INSTANT_CLASSIC_SEEDS,
  readTrendingClassicsSync,
} from './booksCatalog.ts';

test('normalizeJikanEpisodeRating10 converts 5-star Jikan ratings to 10-point scale', () => {
  assert.equal(normalizeJikanEpisodeRating10(4.4), 8.8);
  assert.equal(normalizeJikanEpisodeRating10(4.85), 9.7);
  assert.equal(normalizeJikanEpisodeRating10(5), 9.9);
  assert.equal(normalizeJikanEpisodeRating10(0), null);
  assert.equal(normalizeJikanEpisodeRating10(null), null);
});

test('formatSeasonEpisodeLabel formats exact SEASON X - EPISODE Y + title', () => {
  assert.equal(
    formatSeasonEpisodeLabel('Solo Leveling Season 2', 12, 'Are You the King of Humans'),
    'SEASON 2 - EPISODE 12 · Are You the King of Humans'
  );
  assert.equal(
    formatSeasonEpisodeLabel('Frieren', 28, 'Episode 28'),
    'SEASON 1 - EPISODE 28'
  );
});

test('mergeViralMilestones puts staff pins first and restricts offline Hall of Fame to offline mode', () => {
  const pinned = [
    {
      id: 'pin-1',
      anilistId: 999,
      animeTitle: 'Pinned Anime',
      seasonEpisodeLabel: 'SEASON 1 - EPISODE 5',
      rating: 9.5,
      isStaffPinned: true,
    },
  ];
  const live = [
    {
      id: 'live-1',
      anilistId: 888,
      animeTitle: 'Recent Seasonal',
      seasonEpisodeLabel: 'SEASON 2 - EPISODE 9',
      rating: 9.2,
      isStaffPinned: false,
    },
  ];

  // Online with live items: never injects offline Hall of Fame
  const onlineMerged = mergeViralMilestones(pinned, live, OFFLINE_HALL_OF_FAME_MILESTONES, false, 10);
  assert.equal(onlineMerged.length, 2);
  assert.equal(onlineMerged[0].id, 'pin-1');
  assert.equal(onlineMerged[1].id, 'live-1');

  // Online with empty live items: still does NOT inject offline static Hall of Fame
  const onlineEmpty = mergeViralMilestones(pinned, [], OFFLINE_HALL_OF_FAME_MILESTONES, false, 10);
  assert.equal(onlineEmpty.length, 1);

  // Offline with empty live items: uses Hall of Fame fallback
  const offlineFallback = mergeViralMilestones(pinned, [], OFFLINE_HALL_OF_FAME_MILESTONES, true, 10);
  assert.ok(offlineFallback.length > 1);
  assert.equal(offlineFallback[0].id, 'pin-1');
});

test('resolveMilestoneBackdrop prioritizes episodeBanner > bannerImage > coverImage', () => {
  assert.equal(
    resolveMilestoneBackdrop({
      episodeBanner: 'https://ep.jpg',
      bannerImage: 'https://banner.jpg',
      coverImage: 'https://cover.jpg',
    }),
    'https://ep.jpg'
  );
  assert.equal(
    resolveMilestoneBackdrop({
      bannerImage: 'https://banner.jpg',
      coverImage: 'https://cover.jpg',
    }),
    'https://banner.jpg'
  );
  assert.equal(resolveMilestoneBackdrop({coverImage: 'https://cover.jpg'}), 'https://cover.jpg');
});

test('getCuratedSeedShelves provides all requested bestsellers and light novels', () => {
  const shelves = getCuratedSeedShelves();
  const scifiTitles = shelves.sciFiFantasy.map((b) => b.title);
  const lnTitles = shelves.lightNovels.map((b) => b.title);

  for (const required of [
    'Dune',
    'The Lord of the Rings',
    'Project Hail Mary',
    'The Witcher: The Last Wish',
    'The Name of the Wind',
    'Mistborn: The Final Empire',
  ]) {
    assert.ok(scifiTitles.includes(required), `Missing sci-fi/fantasy book: ${required}`);
  }

  for (const required of [
    "Omniscient Reader's Viewpoint",
    'Solo Leveling',
    'Mushoku Tensei: Jobless Reincarnation',
    'Re:Zero - Starting Life in Another World',
    'Classroom of the Elite',
    'The Beginning After the End',
  ]) {
    assert.ok(lnTitles.includes(required), `Missing light novel: ${required}`);
  }
});

test('INSTANT_CLASSIC_SEEDS & readTrendingClassicsSync provide 12 full-EPUB readable classics immediately', () => {
  const syncList = readTrendingClassicsSync();
  assert.ok(INSTANT_CLASSIC_SEEDS.length >= 12);
  assert.ok(syncList.length >= 12);
  for (const b of INSTANT_CLASSIC_SEEDS) {
    assert.ok(b.epubUrl && isAllowlistedBookUrl(b.epubUrl), `Invalid EPUB URL for ${b.title}`);
    assert.ok(b.coverUrl && b.coverUrl.startsWith('https://'), `Missing cover for ${b.title}`);
  }
  const titles = syncList.map((b) => b.title);
  for (const expected of [
    'The Adventures of Sherlock Holmes',
    'Dracula',
    'Frankenstein; Or, The Modern Prometheus',
    'The Odyssey',
    'The Time Machine',
    'The War of the Worlds',
    'Twenty Thousand Leagues under the Sea',
    'The Count of Monte Cristo',
    'Pride and Prejudice',
    'The Picture of Dorian Gray',
    "Alice's Adventures in Wonderland",
    'The Art of War',
  ]) {
    assert.ok(titles.includes(expected), `Missing instant classic: ${expected}`);
  }
});
