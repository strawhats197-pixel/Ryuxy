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
  formatSeasonLabel,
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
      lifetimeXP: 9000,
      animeXp: 4000,
      mangaXp: 3500,
      cinemaXp: 2500,
      arenaXp: 900,
    },
    {
      uid: 'u2',
      displayName: 'Beta',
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

test('3-way color separation isolates Default member, Sentinel, and Monarch coating palettes', () => {
  const disabled = resolveAppCoatingTokens({
    enabled: false,
    role: 'monarch',
  });
  const member = resolveAppCoatingTokens({
    enabled: true,
    role: 'member',
  });
  const sentinel = resolveAppCoatingTokens({
    enabled: true,
    role: 'sentinel',
  });
  const monarch = resolveAppCoatingTokens({
    enabled: true,
    role: 'monarch',
  });

  assert.equal(disabled.active, false);
  assert.equal(disabled.source, 'none');

  // Default member coating uses crimson rose & warm gold
  assert.equal(member.source, 'default');
  assert.equal(member.primary, '#F43F5E');
  assert.equal(member.secondary, '#FBBF24');

  // Sentinel uses teal-jade & royal amethyst
  assert.equal(sentinel.source, 'sentinel');
  assert.equal(sentinel.primary, '#14B8A6');
  assert.equal(sentinel.secondary, '#8B5CF6');
  assert.notEqual(sentinel.primary, member.primary);

  // Monarch uses 24k Gold & Ruby-Crimson
  assert.equal(monarch.source, 'monarch');
  assert.equal(monarch.primary, '#FBBF24');
  assert.equal(monarch.secondary, '#F43F5E');
});

test('getWaveEvolutionProfile scales strands cleanly (max 3 nav/PFP, max 2 tab badge) across all 9 collector tiers', () => {
  const tiers = [
    'newbie',
    'wanderer',
    'otaku',
    'knight',
    'elite',
    'emperor',
    'transcended',
    'sentinel',
    'monarch',
  ] as const;
  assert.deepEqual(
    tiers.map((k) => getWaveEvolutionProfile(k).strands),
    [1, 1, 2, 2, 3, 3, 3, 2, 3]
  );
  assert.deepEqual(
    tiers.map((k) => getWaveEvolutionProfile(k).tabStrands),
    [1, 1, 2, 2, 2, 2, 2, 2, 2]
  );
  assert.equal(getWaveEvolutionProfile('default').accentMotif, 'none');
  assert.equal(getWaveEvolutionProfile('wanderer').innerPulse, true);
  assert.equal(getWaveEvolutionProfile('elite').accentMotif, 'glints');
  assert.equal(getWaveEvolutionProfile('emperor').accentMotif, 'sparks');
  assert.equal(getWaveEvolutionProfile('transcended').auroraShift, true);
  assert.equal(getWaveEvolutionProfile('transcended').accentMotif, 'aurora_stars');
  assert.equal(getWaveEvolutionProfile('sentinel').accentMotif, 'wing_fins');
  assert.equal(getWaveEvolutionProfile('sentinel').innerPulse, true);
  assert.equal(getWaveEvolutionProfile('monarch').accentMotif, 'aurora_stars');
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

import {
  normalizeVersionLabelPure,
  resolveInstalledSemver,
} from './part2Logic.ts';
import {APP_VERSION, sanitizeGithubReleaseNotes} from './appMeta.ts';

test('formatSeasonLabel formats raw season keys into clean human labels', () => {
  assert.equal(formatSeasonLabel('FALL_2026'), 'Fall 2026 Season');
  assert.equal(formatSeasonLabel('2026-WINTER'), 'Winter 2026 Season');
  assert.equal(formatSeasonLabel('spring_2027'), 'Spring 2027 Season');
  assert.equal(formatSeasonLabel(''), 'Seasonal Archive');
});

test('app version defaults resolve cleanly to v3.3.3', () => {
  assert.equal(APP_VERSION, 'v3.3.3');
  assert.equal(normalizeVersionLabelPure(''), 'v3.3.3');
  assert.equal(resolveInstalledSemver(null, ''), 'v3.3.3');
  assert.equal(resolveInstalledSemver('1.0.0', ''), 'v3.3.3');
});

test('sanitizeGithubReleaseNotes strips internal governance/staff/admin lines while keeping player updates', () => {
  const dirtyNotes = [
    '## What\'s New',
    '- feat: 9-Emblem Astral Rank Showcase and Coverflow Gallery',
    '- feat: Add System Console moderation queue and Sentinel admin slot controls',
    '- fix: Prevent Monarch telemetry and display name reset audit leaks',
    '- fix: Faster watchlist sync and crisp transparent rank emblems',
    '- chore: account deletion & internal role access checks',
  ].join('\n');

  const clean = sanitizeGithubReleaseNotes(dirtyNotes);
  assert.match(clean, /9-Emblem Astral Rank Showcase and Coverflow Gallery/);
  assert.match(clean, /Faster watchlist sync and crisp transparent rank emblems/);
  assert.doesNotMatch(clean, /System Console/i);
  assert.doesNotMatch(clean, /Sentinel admin/i);
  assert.doesNotMatch(clean, /Monarch telemetry/i);
  assert.doesNotMatch(clean, /name reset/i);
  assert.doesNotMatch(clean, /account deletion/i);
  assert.doesNotMatch(clean, /internal role/i);
});

import {
  NAMED_LEVEL_UNLOCK_THRESHOLDS,
  filterUserPrivateProfileFields,
  getDisallowedUserPrivateProfileKeys,
  normalizeNamedLevelFloor,
  resolveInitialCelebratedNamedLevel,
  shouldTriggerNamedLevelUnlock,
} from './part2Logic.ts';

test('Named Level unlock helpers trigger cleanly across 25, 50, 75, 100, 150, 199 without duplicate pops', () => {
  assert.deepEqual([...NAMED_LEVEL_UNLOCK_THRESHOLDS], [25, 50, 75, 100, 150, 199]);

  assert.equal(normalizeNamedLevelFloor(1), 0);
  assert.equal(normalizeNamedLevelFloor(24), 0);
  assert.equal(normalizeNamedLevelFloor(25), 25);
  assert.equal(normalizeNamedLevelFloor(49), 25);
  assert.equal(normalizeNamedLevelFloor(50), 50);
  assert.equal(normalizeNamedLevelFloor(199), 199);
  assert.equal(normalizeNamedLevelFloor(260), 199);

  assert.equal(resolveInitialCelebratedNamedLevel(undefined, 24), 0);
  assert.equal(resolveInitialCelebratedNamedLevel(undefined, 76), 75);

  assert.equal(shouldTriggerNamedLevelUnlock(0, 24), null);
  assert.equal(shouldTriggerNamedLevelUnlock(0, 25), 25);
  assert.equal(shouldTriggerNamedLevelUnlock(25, 25), null);
  assert.equal(shouldTriggerNamedLevelUnlock(25, 49), null);
  assert.equal(shouldTriggerNamedLevelUnlock(25, 50), 50);
  assert.equal(shouldTriggerNamedLevelUnlock(50, 75), 75);
  assert.equal(shouldTriggerNamedLevelUnlock(75, 100), 100);
  assert.equal(shouldTriggerNamedLevelUnlock(100, 150), 150);
  assert.equal(shouldTriggerNamedLevelUnlock(150, 199), 199);
  assert.equal(shouldTriggerNamedLevelUnlock(199, 250), null);
});

test('filterUserPrivateProfileFields strips disallowed/undefined keys and getDisallowedUserPrivateProfileKeys flags legacy PII fields', () => {
  const sanitized = filterUserPrivateProfileFields({
    uid: 'user-1',
    displayName: 'Kenji',
    username: 'kenji_dev',
    email: 'secret@example.com',
    phoneNumber: '+15550001111',
    extraLegacyField: 'bad',
    bio: undefined,
  });
  assert.deepEqual(sanitized, {
    uid: 'user-1',
    displayName: 'Kenji',
    username: 'kenji_dev',
  });

  const disallowed = getDisallowedUserPrivateProfileKeys({
    uid: 'user-1',
    displayName: 'Kenji',
    email: 'secret@example.com',
    legacyFlag: true,
  });
  assert.deepEqual(disallowed, ['email', 'legacyFlag']);
});

