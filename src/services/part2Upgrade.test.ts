import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getConciseMediaStatusLabel,
  isStrictlyUnreleasedMedia,
  normalizeExternalStatus,
  resolveKnownAnimeStudioAlias,
} from './mediaUtils.ts';
import {isBookDirectlyReadable, readTrendingClassicsSync} from './booksCatalog.ts';
import {
  normalizePulseItem,
  RECENT_SEASONAL_BREAKOUT_SEEDS,
} from './viralMilestones.ts';

test('isStrictlyUnreleasedMedia and normalizeExternalStatus strictly classify upcoming vs airing vs finished', () => {
  const refDate = new Date('2026-06-01T00:00:00Z');

  assert.equal(normalizeExternalStatus('Not yet aired', null, refDate), 'NOT_YET_RELEASED');
  assert.equal(normalizeExternalStatus('Currently Airing', null, refDate), 'RELEASING');
  assert.equal(
    normalizeExternalStatus('Finished Airing', {year: 2028, month: 4, day: 1}, refDate),
    'NOT_YET_RELEASED'
  );
  assert.equal(
    isStrictlyUnreleasedMedia({status: 'NOT_YET_RELEASED', startDate: null}, refDate),
    true
  );
  assert.equal(
    isStrictlyUnreleasedMedia({status: 'FINISHED', startDate: {year: 2028, month: 1, day: 1}}, refDate),
    true
  );
  assert.equal(
    isStrictlyUnreleasedMedia({status: 'FINISHED', startDate: {year: 2024, month: 1, day: 1}}, refDate),
    false
  );

  assert.equal(
    getConciseMediaStatusLabel('FINISHED', 'TV', 'ANIME', {year: 2029, month: 1, day: 1}),
    'Upcoming'
  );
  assert.equal(getConciseMediaStatusLabel('NOT_YET_RELEASED', 'TV', 'ANIME'), 'Upcoming');
  assert.equal(getConciseMediaStatusLabel('RELEASING', 'TV', 'ANIME'), 'Airing');
});

test('resolveKnownAnimeStudioAlias matches major studios and ignores non-studio titles', () => {
  assert.equal(resolveKnownAnimeStudioAlias('mappa'), 'MAPPA');
  assert.equal(resolveKnownAnimeStudioAlias('Ufotable'), 'ufotable');
  assert.equal(resolveKnownAnimeStudioAlias('kyoto animation'), 'Kyoto Animation');
  assert.equal(resolveKnownAnimeStudioAlias('Naruto'), null);
});

test('isBookDirectlyReadable rejects preview-only metadata and accepts EPUB/PDF/TXT books', () => {
  assert.equal(isBookDirectlyReadable({epubUrl: null, pdfUrl: null, textUrl: null}), false);
  assert.equal(
    isBookDirectlyReadable({epubUrl: 'https://www.gutenberg.org/ebooks/1342.epub3.images'}),
    true
  );
  assert.equal(isBookDirectlyReadable({pdfUrl: 'https://archive.org/download/a/b.pdf'}), true);
  assert.equal(
    isBookDirectlyReadable({textUrl: 'https://www.gutenberg.org/cache/epub/1342/pg1342.txt'}),
    true
  );

  const syncClassics = readTrendingClassicsSync();
  assert.ok(syncClassics.length > 0);
  assert.equal(syncClassics.every((b) => isBookDirectlyReadable(b)), true);
});

test('normalizePulseItem forces IMDb badge and pulse seeds include diverse categories', () => {
  const normalized = normalizePulseItem({
    id: 'test-1',
    anilistId: 123,
    animeTitle: 'Test Anime',
    seasonEpisodeLabel: 'SEASON 1 - EPISODE 1',
    rating: 9.1,
    ratingSource: 'MAL',
    isStaffPinned: false,
  });
  assert.equal(normalized.ratingSource, 'IMDb');

  const tags = new Set(RECENT_SEASONAL_BREAKOUT_SEEDS.map((s) => s.hypeTag));
  assert.ok(tags.has('PEAK EPISODE'));
  assert.ok(tags.has('NEW ANNOUNCEMENT'));
  assert.ok(tags.has('LIVE-ACTION'));
  assert.ok(tags.has('BLOCKBUSTER'));
  assert.ok(tags.has('TRENDING MANGA'));
  assert.equal(
    RECENT_SEASONAL_BREAKOUT_SEEDS.every((s) => normalizePulseItem(s).ratingSource === 'IMDb'),
    true
  );
});

import {
  computeGlobalTop5Badges,
  computeSharedHighRatedFavorites,
  getWaveEvolutionProfile,
  pickUnseenFriendRecommendation,
  resolveAppCoatingTokens,
  resolveDisplayedTop5Badges,
} from './part2Logic.ts';

test('computeGlobalTop5Badges spans all 5 categories and resolveDisplayedTop5Badges enforces strict max 2 cap', () => {
  const participants = [
    {
      uid: 'u1',
      displayName: 'Alpha',
      seasonalXP: 9000,
      lifetimeXP: 9000,
      animeXp: 4000,
      mangaXp: 3500,
      cinemaXp: 2500,
      arenaXp: 900,
    },
    {
      uid: 'u2',
      displayName: 'Beta',
      seasonalXP: 7000,
      lifetimeXP: 7000,
      animeXp: 2000,
      mangaXp: 1500,
      cinemaXp: 1200,
      arenaXp: 500,
    },
  ];

  const earned = computeGlobalTop5Badges(participants, 'u1');
  assert.deepEqual(
    earned.map((b) => b.category),
    ['overall', 'anime', 'manga', 'cinema', 'arena']
  );

  // Strict 2-badge cap by default
  const defaultCapped = resolveDisplayedTop5Badges(earned, undefined, 2);
  assert.equal(defaultCapped.length, 2);

  // User-chosen preferred badges take priority up to 2
  const chosen = resolveDisplayedTop5Badges(earned, ['cinema', 'arena', 'anime'], 2);
  assert.deepEqual(
    chosen.map((b) => b.category),
    ['cinema', 'arena']
  );
});

test('3-way color separation isolates Celestial, Transcendent, Sentinel, and Monarch palettes', () => {
  const celestial = resolveAppCoatingTokens({
    enabled: true,
    coatMode: 'rank',
    role: 'member',
    seasonalRank: 'Celestial',
  });
  const transcendent = resolveAppCoatingTokens({
    enabled: true,
    coatMode: 'rank',
    role: 'member',
    seasonalRank: 'Transcendent',
  });
  const sentinel = resolveAppCoatingTokens({
    enabled: true,
    coatMode: 'role',
    role: 'sentinel',
    seasonalRank: 'Spark',
  });
  const monarch = resolveAppCoatingTokens({
    enabled: true,
    coatMode: 'role',
    role: 'monarch',
    seasonalRank: 'Spark',
  });

  // Transcendent must never use pink/purple
  assert.equal(transcendent.primary, '#FBBF24');
  assert.equal(transcendent.secondary, '#34D399');
  assert.notEqual(transcendent.primary.toLowerCase(), '#f472b6');
  assert.notEqual(transcendent.secondary.toLowerCase(), '#c084fc');

  // Sentinel uses teal-jade & royal amethyst (distinct from Celestial sapphire)
  assert.equal(sentinel.primary, '#14B8A6');
  assert.equal(sentinel.secondary, '#8B5CF6');
  assert.notEqual(sentinel.primary, celestial.primary);

  // Monarch uses 24k Gold & Ruby-Crimson
  assert.equal(monarch.primary, '#FBBF24');
  assert.equal(monarch.secondary, '#F43F5E');
});

test('getWaveEvolutionProfile scales strands and accents across all 9 tiers', () => {
  assert.deepEqual(
    [
      'spark',
      'ember',
      'flame',
      'nova',
      'eclipse',
      'celestial',
      'transcendent',
      'sentinel',
      'monarch',
    ].map((k) => getWaveEvolutionProfile(k as Parameters<typeof getWaveEvolutionProfile>[0]).strands),
    [1, 1, 2, 2, 3, 3, 4, 4, 5]
  );
  assert.equal(getWaveEvolutionProfile('sentinel').accentMotif, 'wing_fins');
  assert.equal(getWaveEvolutionProfile('monarch').accentMotif, 'crown_crest');
  assert.equal(getWaveEvolutionProfile('celestial').accentMotif, 'diamond_glints');
});

test('friend compatibility helpers filter mutual 8.5+ ratings and unseen picks', () => {
  const shared = computeSharedHighRatedFavorites(
    [
      {anilistId: 1, title: 'Frieren', rating: 9.5},
      {anilistId: 2, title: 'Mid Show', rating: 7.5},
      {anilistId: 3, title: 'Steins;Gate', rating: 9.0},
    ],
    [
      {anilistId: 1, title: 'Frieren', rating: 9.0},
      {anilistId: 2, title: 'Mid Show', rating: 9.2},
      {anilistId: 3, title: 'Steins;Gate', rating: 8.5},
    ]
  );
  assert.deepEqual(
    shared.map((s) => s.anilistId),
    [1, 3]
  );

  const unseen = pickUnseenFriendRecommendation({
    myTrackedIds: [10],
    friendTrackedIds: [20],
    candidates: [
      {id: 10, title: 'Mine', averageScore: 95},
      {id: 20, title: 'Theirs', averageScore: 94},
      {id: 30, title: 'Fresh Gem', averageScore: 91},
      {id: 40, title: 'Second Gem', averageScore: 88},
    ],
    excludeIds: [30],
  });
  assert.equal(unseen?.id, 40);
});

