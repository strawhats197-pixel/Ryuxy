import test from 'node:test';
import assert from 'node:assert/strict';
import {isSafeExternalUrl, sanitizeExternalUrl} from './urlSafety';
import {formatExtensionSearchUrl, decodeClientHtmlEntities} from './mangaReader';
import {decodeHtmlEntities} from './fillerList';
import {buildSearchUrl} from './sheets';
import {resolveBookPreviewUrls} from './booksCatalog';
import {launchEpisodeInVideoPlayer} from './videoLauncher';
import {sanitizeShareFileName} from './shareCard';
import {parseImdbCsv} from './imdbImport';
import {makeNotificationId} from './notifications';
import {isAuthorizedMusicStreamUrl} from './musicPlayer';
import {getSafeDisplayInitial} from './exploreHelpers';
import {applySafeSeasonRollover, normalizeSeasonKey} from './seasonResetLogic';
import {formatWidgetProgressLabel} from './widgetSync';
import {
  apiUrl,
  computeEffectiveXp,
  computeMinimumEarnedXpFromWatchlist,
  selectApkAssetFromRelease,
} from './appMeta';
import {
  computeCategoryBreakdown,
  deriveParticipantCategoryStats,
  parseAndValidateVaultBackup,
} from './part2Logic';
import {evaluateXpLedgerMutation, getCompletionBonusXp, getXpPerUnit} from './part3Logic';
import {getCurrentAndNextSeason} from './anilist';
import {buildWatchOrderEntries} from './watchOrder';
import {
  hashCinemaTitleSeed,
  mergeCinemaEnrichment,
  toImdbNumericId,
  toTmdbMovieId,
  toTvMazeShowId,
} from './tmdb';
import {getSpotifyRedirectUri, SPOTIFY_KNOWN_CALLBACK_URLS} from './spotifyAuth';
import type {WatchlistEntry, XpHighWaterLedger} from '../types/anime';

test('URL safety helpers enforce http/https and gate tg: properly', () => {
  assert.equal(isSafeExternalUrl('https://example.com/watch?id=1'), true);
  assert.equal(isSafeExternalUrl('http://localhost:8080/read'), true);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeExternalUrl('tg://resolve?domain=ryuxy', false), false);
  assert.equal(isSafeExternalUrl('tg://resolve?domain=ryuxy', true), true);

  assert.equal(sanitizeExternalUrl('  javascript:void(0)  '), undefined);
  assert.equal(sanitizeExternalUrl('  https://books.example/123  '), 'https://books.example/123');

  // Extension & search URL builders reject dangerous schemes
  assert.equal(formatExtensionSearchUrl('javascript:alert({query})', 'Frieren'), '');
  assert.equal(
    formatExtensionSearchUrl('https://mangadex.org/search?q={query}', 'Solo Leveling'),
    'https://mangadex.org/search?q=Solo%20Leveling'
  );
  assert.equal(buildSearchUrl('data:text/html,{query}', 'Naruto'), '');
  assert.equal(
    buildSearchUrl('https://example.org/s?q={query}', 'Bleach'),
    'https://example.org/s?q=Bleach'
  );
});

test('resolveBookPreviewUrls sanitizes previewUrl and Open Library keys', () => {
  const olUrls = resolveBookPreviewUrls({
    title: 'Dune',
    openLibraryKey: 'works/OL123W',
    previewUrl: 'javascript:alert(1)',
  });
  assert.equal(olUrls.embedUrl, 'https://openlibrary.org/works/OL123W');
  assert.equal(olUrls.externalUrl, 'https://openlibrary.org/works/OL123W');

  const unsafeFallback = resolveBookPreviewUrls({
    title: 'Dune',
    previewUrl: 'javascript:alert(1)',
  });
  assert.match(unsafeFallback.embedUrl, /^https:\/\/books\.google\.com\/books\?q=/);
  assert.match(unsafeFallback.externalUrl, /^https:\/\/books\.google\.com\/books\?q=/);
});

test('launchEpisodeInVideoPlayer escapes intent delimiters cleanly on Android browser', async () => {
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const prevDoc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  let capturedHref = '';

  const fakeAnchor = {
    href: '',
    style: {display: ''},
    click() {
      capturedHref = this.href;
    },
  };

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36'},
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => fakeAnchor,
      body: {
        appendChild: () => undefined,
        removeChild: () => undefined,
      },
    },
  });

  try {
    const res = await launchEpisodeInVideoPlayer({
      url: 'https://cdn.example.com/a;b=1/video.mp4?token=x;y#frag',
      player: 'mx_player',
      title: 'Test Show',
      episodeNumber: 3,
    });
    assert.equal(res.launchedExternally, true);
    assert.ok(capturedHref.startsWith('intent://cdn.example.com/a%3Bb=1/video.mp4?token=x%3By#Intent;scheme=https;'));
    assert.equal(capturedHref.includes('#frag'), false);
  } finally {
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
    else delete (globalThis as {navigator?: unknown}).navigator;
    if (prevDoc) Object.defineProperty(globalThis, 'document', prevDoc);
    else delete (globalThis as {document?: unknown}).document;
  }
});

test('parseAndValidateVaultBackup blocks tg: covers/extensions, sanitizes lastUsedSiteUrl, and validates numeric stats', () => {
  const raw = JSON.stringify({
    version: 2,
    watchlist: [
      {
        anilistId: 21,
        title: 'One Piece',
        coverImage: 'tg://resolve?domain=evil',
        lastUsedSiteUrl: 'javascript:alert(1)',
        status: 'watching',
        episodesWatched: 100,
      },
    ],
    mangaExtensions: [
      {id: 'bad', name: 'BadExt', urlTemplate: 'tg://join?invite=abc', enabled: true},
      {id: 'good', name: 'GoodExt', urlTemplate: 'https://example.com/{query}', enabled: true},
    ],
    bookProgress: {
      bad: {bookKey: 'b1', title: 'Bad', updatedAt: Number.NaN, lastPage: 5},
      neg: {bookKey: 'b2', title: 'Partial', updatedAt: 1000, lastPage: -10, totalPages: 200},
    },
    xpStats: {
      lifetimeXP: -50,
      seasonalXP: 1200,
      dailyStreak: 4,
      lastCelebratedRank: 'Nova',
      lastCelebratedMilestoneLevel: 5,
    },
  });

  const result = parseAndValidateVaultBackup(raw);
  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.data.watchlist[0].coverImage, undefined);
  assert.equal(result.data.watchlist[0].lastUsedSiteUrl, undefined);
  assert.equal(result.data.mangaExtensions?.length, 1);
  assert.equal(result.data.mangaExtensions?.[0].id, 'good');
  assert.equal(result.data.bookProgress?.bad, undefined);
  assert.equal(result.data.bookProgress?.neg?.lastPage, undefined);
  assert.equal(result.data.bookProgress?.neg?.totalPages, 200);
  assert.equal(result.data.xpStats?.lifetimeXP, undefined);
  assert.equal(result.data.xpStats?.seasonalXP, 1200);
  assert.equal(result.data.xpStats?.lastCelebratedRank, 'Nova');
});

test('sanitizeShareFileName strips traversal and leading dots/hyphens', () => {
  assert.equal(sanitizeShareFileName('../../.env'), 'env');
  assert.equal(sanitizeShareFileName('---..secret/card.png'), 'secret_card.png');
  assert.equal(sanitizeShareFileName('...'), 'ryuxy-card.png');
});

test('getSpotifyRedirectUri derives from runtime origin and avoids hardcoded .run.app callbacks', () => {
  assert.equal(
    SPOTIFY_KNOWN_CALLBACK_URLS.some((u) => u.includes('.run.app')),
    false
  );

  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: {protocol: 'http:', origin: 'http://localhost:3000'},
      Capacitor: {isNativePlatform: () => false},
    },
  });
  try {
    assert.equal(getSpotifyRedirectUri(), 'http://localhost:3000/auth/spotify/callback');
  } finally {
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete (globalThis as {window?: unknown}).window;
  }
});

test('apiUrl routes native through resolveRenderBackendBaseUrl', () => {
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: {protocol: 'capacitor:', origin: 'capacitor://localhost'},
      Capacitor: {isNativePlatform: () => true},
    },
  });
  try {
    const resolved = apiUrl('/api/health');
    assert.match(resolved, /^https:\/\/.+\/api\/health$/);
    assert.equal(resolved.includes('https://onrender.com/'), false);
  } finally {
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete (globalThis as {window?: unknown}).window;
  }
});

test('watchOrder handles DBZ Kai, JoJo 2012, JJK S2, and chronological ordering without putting sequels before originals', () => {
  const dbEntries = buildWatchOrderEntries(
    [
      {
        id: 223,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'Dragon Ball',
        year: 1986,
        month: 2,
        day: 26,
        episodes: 153,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 19860226,
      },
      {
        id: 813,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'Dragon Ball Z',
        year: 1989,
        month: 4,
        day: 26,
        episodes: 291,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 19890426,
      },
      {
        id: 6033,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'Dragon Ball Z Kai',
        year: 2009,
        month: 4,
        day: 5,
        episodes: 98,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 20090405,
      },
      {
        id: 21175,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'Dragon Ball Super',
        year: 2015,
        month: 7,
        day: 5,
        episodes: 131,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 20150705,
      },
      {
        id: 170083,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'Dragon Ball DAIMA',
        year: 2024,
        month: 10,
        day: 11,
        episodes: 20,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 20241011,
      },
      {
        id: 225,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'Dragon Ball GT',
        year: 1996,
        month: 2,
        day: 7,
        episodes: 64,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 19960207,
      },
    ],
    'chronological',
    'all'
  );
  const kai = dbEntries.find((e) => e.id === 6033);
  assert.ok(kai);
  assert.equal(kai.episodes, 98);
  const dbIdx = dbEntries.findIndex((e) => e.id === 223);
  const dbzIdx = dbEntries.findIndex((e) => e.id === 813);
  const daimaIdx = dbEntries.findIndex((e) => e.id === 170083);
  const dbsIdx = dbEntries.findIndex((e) => e.id === 21175);
  const gtIdx = dbEntries.findIndex((e) => e.id === 225);
  assert.ok(dbIdx < dbzIdx && dbzIdx < daimaIdx && daimaIdx < dbsIdx && dbsIdx < gtIdx);

  const jojoEntries = buildWatchOrderEntries(
    [
      {
        id: 14719,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: "JoJo's Bizarre Adventure (2012)",
        year: 2012,
        month: 10,
        day: 6,
        episodes: 26,
        isCurrent: true,
        format: 'TV',
        sortDateScore: 20121006,
      },
      {
        id: 20474,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: "JoJo's Bizarre Adventure: Stardust Crusaders",
        year: 2014,
        month: 4,
        day: 5,
        episodes: 24,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 20140405,
      },
    ],
    'chronological',
    'canon'
  );
  assert.equal(jojoEntries.length, 3);
  assert.equal(jojoEntries[0].episodeRangeStart, 1);
  assert.equal(jojoEntries[0].episodeRangeEnd, 9);
  assert.equal(jojoEntries[1].episodeRangeStart, 10);
  assert.equal(jojoEntries[1].episodeRangeEnd, 26);

  const jjkEntries = buildWatchOrderEntries(
    [
      {
        id: 131573,
        prefix: 'Movie',
        typeLabel: 'Movie',
        coverImage: '',
        label: 'JUJUTSU KAISEN 0',
        year: 2021,
        episodes: 1,
        isCurrent: false,
        format: 'MOVIE',
        sortDateScore: 20211224,
      },
      {
        id: 113415,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'JUJUTSU KAISEN',
        year: 2020,
        episodes: 24,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 20201003,
      },
      {
        id: 145064,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'JUJUTSU KAISEN Season 2',
        year: 2023,
        episodes: 23,
        isCurrent: true,
        format: 'TV',
        sortDateScore: 20230706,
      },
    ],
    'chronological',
    'canon'
  );
  assert.equal(jjkEntries.length, 4);
  assert.equal(jjkEntries[2].episodeRangeStart, 1);
  assert.equal(jjkEntries[2].episodeRangeEnd, 5);
  assert.equal(jjkEntries[3].episodeRangeStart, 6);
  assert.equal(jjkEntries[3].episodeRangeEnd, 23);

  const narutoEntries = buildWatchOrderEntries(
    [
      {
        id: 20,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'Naruto',
        year: 2002,
        month: 10,
        day: 3,
        episodes: 220,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 20021003,
      },
      {
        id: 97938,
        prefix: 'TV',
        typeLabel: 'TV Series',
        coverImage: '',
        label: 'BORUTO: NARUTO NEXT GENERATIONS',
        year: 2017,
        month: 4,
        day: 5,
        episodes: 293,
        isCurrent: false,
        format: 'TV',
        sortDateScore: 20170405,
      },
    ],
    'chronological',
    'all'
  );
  assert.equal(narutoEntries[0].id, 20);
  assert.equal(narutoEntries[1].id, 97938);
});

test('getCurrentAndNextSeason maps calendar quarters accurately including December', () => {
  const jan = getCurrentAndNextSeason(new Date('2026-01-15T12:00:00Z'));
  assert.equal(jan.current.key, 'WINTER_2026');
  assert.equal(jan.next.key, 'SPRING_2026');

  const mar = getCurrentAndNextSeason(new Date('2026-03-20T12:00:00Z'));
  assert.equal(mar.current.key, 'WINTER_2026');
  assert.equal(mar.next.key, 'SPRING_2026');

  const jun = getCurrentAndNextSeason(new Date('2026-06-15T12:00:00Z'));
  assert.equal(jun.current.key, 'SPRING_2026');
  assert.equal(jun.next.key, 'SUMMER_2026');

  const sep = getCurrentAndNextSeason(new Date('2026-09-15T12:00:00Z'));
  assert.equal(sep.current.key, 'SUMMER_2026');
  assert.equal(sep.next.key, 'FALL_2026');

  const dec = getCurrentAndNextSeason(new Date('2026-12-10T12:00:00Z'));
  assert.equal(dec.current.key, 'FALL_2026');
  assert.equal(dec.next.key, 'WINTER_2027');
});

test('HTML entity decoders handle &amp; last and support hex/supplementary code points cleanly', () => {
  assert.equal(decodeClientHtmlEntities('&amp;lt;script&amp;gt;'), '&lt;script&gt;');
  assert.equal(decodeClientHtmlEntities('&#x1F525; &#65; &apos;'), "🔥 A '");
  assert.equal(decodeClientHtmlEntities('&#x99999999;'), '');

  assert.equal(decodeHtmlEntities('&amp;quot;Hello&amp;quot;'), '&quot;Hello&quot;');
  assert.equal(decodeHtmlEntities('&#x2605; &#x1F31F;'), '★ 🌟');
});

test('TMDB helpers avoid anagram collisions and preserve tmdbId boundaries', () => {
  assert.notEqual(hashCinemaTitleSeed('listen'), hashCinemaTitleSeed('silent'));

  const imdbMerged = mergeCinemaEnrichment(
    null,
    {title: 'Oppenheimer', imdbId: 'tt15398776', releaseDateFull: '2023-07-21'},
    toImdbNumericId('tt15398776', 'movie'),
    'movie'
  );
  assert.equal(imdbMerged?.tmdbId, null);

  const tvMazeMerged = mergeCinemaEnrichment(
    null,
    {title: 'Severance'},
    toTvMazeShowId(44933),
    'tv'
  );
  assert.equal(tvMazeMerged?.tmdbId, null);

  const tmdbMerged = mergeCinemaEnrichment(
    null,
    {title: 'Inception'},
    toTmdbMovieId(27205),
    'movie'
  );
  assert.equal(tmdbMerged?.tmdbId, 27205);
});

test('XP formulas are unified across part3Logic, part2Logic, and appMeta', () => {
  assert.equal(getXpPerUnit('ANIME', false), 15);
  assert.equal(getXpPerUnit('CINEMA', false), 15);
  assert.equal(getXpPerUnit('MANGA', false), 20);
  assert.equal(getXpPerUnit('BOOK', false), 20);
  assert.equal(getXpPerUnit('CINEMA', true), 0);
  assert.equal(getXpPerUnit('ANIME', true), 0);

  assert.equal(getCompletionBonusXp('ANIME', false), 100);
  assert.equal(getCompletionBonusXp('MANGA', false), 100);
  assert.equal(getCompletionBonusXp('BOOK', false), 100);
  assert.equal(getCompletionBonusXp('CINEMA', true), 40);
  assert.equal(getCompletionBonusXp('ANIME', true), 40);

  const emptyLedger: XpHighWaterLedger = {
    awardedTitleKeys: [],
    highestRewardedProgress: {},
    completedRewardedKeys: [],
    completionTimestamps: {},
  };
  const movieStep = evaluateXpLedgerMutation({
    ledger: emptyLedger,
    title: 'Your Name',
    mediaType: 'ANIME',
    anilistId: 21519,
    isMovieFormat: true,
    nextProgress: 1,
    prevStatus: 'watching',
    nextStatus: 'completed',
    nowMs: 1_000,
  });
  assert.equal(movieStep.xpDelta, 40);

  const sampleEntries: WatchlistEntry[] = [
    {
      uid: 'u1',
      anilistId: toTmdbMovieId(27205),
      title: 'Inception',
      coverImage: '',
      format: 'MOVIE',
      mediaType: 'CINEMA',
      totalEpisodes: 1,
      mediaStatus: 'FINISHED',
      genres: [],
      status: 'completed',
      episodesWatched: 1,
      watchedEpisodeNumbers: [1],
      rating: 9,
      mustWatch: false,
      customTags: [],
      updatedAt: 1,
    },
    {
      uid: 'u1',
      anilistId: 900_000_005,
      title: 'Pride and Prejudice',
      coverImage: '',
      format: 'BOOK',
      mediaType: 'BOOK',
      totalEpisodes: 10,
      mediaStatus: 'FINISHED',
      genres: [],
      status: 'completed',
      episodesWatched: 10,
      watchedEpisodeNumbers: [],
      rating: null,
      mustWatch: false,
      customTags: [],
      updatedAt: 1,
    },
    {
      uid: 'u1',
      anilistId: 30002,
      title: 'Berserk',
      coverImage: '',
      format: 'MANGA',
      mediaType: 'MANGA',
      totalEpisodes: 376,
      mediaStatus: 'RELEASING',
      genres: [],
      status: 'watching',
      episodesWatched: 10,
      watchedEpisodeNumbers: [],
      rating: null,
      mustWatch: false,
      customTags: [],
      updatedAt: 1,
    },
  ];
  // Cinema movie: 40; Book: 10*20 + 100 = 300; Manga: 10*20 = 200 -> 540 total
  assert.equal(computeMinimumEarnedXpFromWatchlist(sampleEntries), 540);

  const cat = computeCategoryBreakdown(sampleEntries);
  assert.equal(cat.cinemaXp, 40);
  assert.equal(cat.booksXp, 300);
  assert.equal(cat.mangaXp, 200);

  // Anime movie XP is consistent (40 XP total) across breakdown and calculator
  const animeMovieBreakdown = computeCategoryBreakdown([
    {
      mediaType: 'ANIME',
      format: 'MOVIE',
      status: 'completed',
      episodesWatched: 1,
    },
  ]);
  assert.equal(animeMovieBreakdown.animeXp, 40);
  assert.equal(animeMovieBreakdown.episodesCount, 0);

  const derivedNoDoubleCount = deriveParticipantCategoryStats({
    uid: 'u2',
    displayName: 'Reader',
    episodesCount: 2,
    chaptersCount: 5,
    cinemaCount: 1,
    booksCount: 1,
    completedCount: 2,
  });
  // 2*15 + 5*20 + 1*40 + 1*100 + 0 extra completed = 270 (books & movies not double-counted)
  assert.equal(derivedNoDoubleCount.lifetimeXP, 270);
  assert.equal(
    computeEffectiveXp({
      episodesCount: 2,
      chaptersCount: 5,
      cinemaCount: 1,
      booksCount: 1,
      completedCount: 2,
    }).fallbackXp,
    270
  );

  const derivedWithExtraCompleted = deriveParticipantCategoryStats({
    uid: 'u3',
    displayName: 'Collector',
    episodesCount: 2,
    chaptersCount: 5,
    cinemaCount: 1,
    booksCount: 1,
    completedCount: 3,
  });
  // 2*15 + 5*20 + 1*40 + 1*100 + 1*100 = 370
  assert.equal(derivedWithExtraCompleted.lifetimeXP, 370);
  assert.equal(computeEffectiveXp({chaptersCount: 5, moviesWatched: 1, booksCount: 1}).fallbackXp, 240);
});

test('parseImdbCsv prefers exact Title header over Title Type', () => {
  const csv = [
    'Position,Const,Created,Modified,Description,Title Type,Title,Original Title,IMDb Rating,Year',
    '1,tt1234567,2026-01-01,2026-01-01,,Movie,Spirited Away,Sen to Chihiro no Kamikakushi,8.6,2001',
  ].join('\n');
  const rows = parseImdbCsv(csv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Spirited Away');
  assert.equal(rows[0].titleType, 'movie');
});

test('selectApkAssetFromRelease prioritizes signed release APKs above debug APKs', () => {
  const picked = selectApkAssetFromRelease([
    {
      name: 'ryuxy-debug.apk',
      browser_download_url: 'https://github.com/example/ryuxy-debug.apk',
      state: 'uploaded',
    },
    {
      name: 'ryuxy-universal-release.apk',
      browser_download_url: 'https://github.com/example/ryuxy-universal-release.apk',
      state: 'uploaded',
    },
  ]);
  assert.equal(picked?.name, 'ryuxy-universal-release.apk');
});

test('notification IDs avoid collisions above episode 1000 and mod-200k wraps, within 31-bit signed int range', () => {
  const id1 = makeNotificationId(21, 171);
  const id2 = makeNotificationId(21, 1171);
  const idWrap = makeNotificationId(200_021, 171);
  assert.notEqual(id1, id2);
  assert.notEqual(id1, idWrap);
  for (const id of [id1, id2, idWrap, makeNotificationId(0, 0)]) {
    assert.ok(Number.isInteger(id) && id > 0 && id <= 0x7fffffff);
  }
  assert.equal(formatWidgetProgressLabel(12, 24, false, false), 'Ep 12 / 24');
  assert.equal(formatWidgetProgressLabel(12, 24, true, false), 'Ch 12 / 24');
  assert.equal(formatWidgetProgressLabel(85, 320, false, true), 'Pg 85 / 320');
});

test('swrFetch cleans up in-flight promises without emitting unhandledRejection on failure', async () => {
  const {swrFetch} = await import('./swrCache');
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };
  process.on('unhandledRejection', onUnhandled);
  try {
    await assert.rejects(
      () =>
        swrFetch('test_unhandled_cleanup_key', async () => {
          throw new Error('simulated upstream failure');
        }),
      /simulated upstream failure/
    );
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(unhandled.length, 0);
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('isAuthorizedMusicStreamUrl only authorizes same API origin and /api/music/stream path', () => {
  const expectedOrigin = new URL(apiUrl('/api/music/stream'), 'https://app.ryuxy.test').origin;
  assert.equal(
    isAuthorizedMusicStreamUrl(`${expectedOrigin}/api/music/stream?q=idol`, 'https://app.ryuxy.test'),
    true
  );
  assert.equal(
    isAuthorizedMusicStreamUrl('https://evil.example/api/music/stream?q=idol', 'https://app.ryuxy.test'),
    false
  );
  assert.equal(
    isAuthorizedMusicStreamUrl('https://evil.example/?x=/api/music/stream', 'https://app.ryuxy.test'),
    false
  );
  assert.equal(
    isAuthorizedMusicStreamUrl('//evil.example/api/music/stream', 'https://app.ryuxy.test'),
    false
  );
});

test('parseAndValidateVaultBackup strips secrets/untrusted URLs and blocks bookProgress prototype pollution', () => {
  const maliciousPayload = JSON.stringify({
    version: 2,
    watchlist: [],
    customLists: [],
    preferences: {
      theme: 'cyber_cyan',
      bgMode: 'amoled',
      spoilerProtection: true,
      aiApiKey: 'AIzaSySecretKey123',
      aiBaseUrl: 'https://evil-proxy.example/v1',
      customAvatarUrl: 'javascript:alert(1)',
      githubRepo: 'http://insecure.example/repo',
      unknownInjectedField: 'bad',
    },
    bookProgress: JSON.parse(
      '{"__proto__":{"bookKey":"pwn","title":"Pwn","updatedAt":1},"constructor":{"bookKey":"c","title":"C","updatedAt":1},"safe_1":{"bookKey":"safe_1","title":"Dune","lastPage":42,"updatedAt":1000}}'
    ),
  });

  const parsed = parseAndValidateVaultBackup(maliciousPayload);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.data.preferences?.theme, 'cyber_cyan');
  assert.equal(parsed.data.preferences?.bgMode, 'amoled');
  assert.equal(parsed.data.preferences?.spoilerProtection, true);
  assert.equal('aiApiKey' in (parsed.data.preferences ?? {}), false);
  assert.equal('aiBaseUrl' in (parsed.data.preferences ?? {}), false);
  assert.equal(parsed.data.preferences?.customAvatarUrl, undefined);
  assert.equal(parsed.data.preferences?.githubRepo, undefined);
  assert.equal('unknownInjectedField' in (parsed.data.preferences ?? {}), false);

  assert.equal(({} as Record<string, unknown>).bookKey, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.data.bookProgress ?? {}, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.data.bookProgress ?? {}, 'constructor'), false);
  assert.equal(parsed.data.bookProgress?.safe_1?.lastPage, 42);
});

test('applySafeSeasonRollover treats legacy 2026-FALL and FALL_2026 keys as canonical', () => {
  assert.equal(normalizeSeasonKey('2026-FALL'), 'FALL_2026');
  assert.equal(normalizeSeasonKey('autumn-2026'), 'FALL_2026');
  const res = applySafeSeasonRollover(
    {
      lifetimeXP: 5000,
      seasonalXP: 1200,
      activeSeasonKey: '2026-FALL',
      dailyStreak: 3,
      lastActiveDate: '2026-10-10',
      pastSeasonTrophies: [],
    },
    'FALL_2026'
  );
  assert.equal(res.didRollover, false);
  assert.equal(res.nextStats.seasonalXP, 1200);
  assert.equal(res.nextStats.activeSeasonKey, 'FALL_2026');
});

test('getSafeDisplayInitial preserves supplementary Unicode emojis without splitting surrogate pairs', () => {
  assert.equal(getSafeDisplayInitial('🔥 Gojo'), '🔥');
  assert.equal(getSafeDisplayInitial('🌟Ryuxy'), '🌟');
});

