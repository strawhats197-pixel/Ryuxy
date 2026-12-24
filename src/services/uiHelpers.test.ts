import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldHideRyuFromFlags } from './ryuVisibility';
import { shouldDismissSplash } from '../components/RyuxyLaunchSplash';
import { computePortalPopoverPosition } from '../components/ObsidianPopovers';
import {
  isTalkShowOrSelfCredit,
  filterAndSortPersonCredits,
} from './personFilmography';
import {
  isTmdbPromoJunkTitle,
  dedupeCinemaResults,
  resolveCanonicalCinemaId,
  toTmdbMovieId,
  toTmdbTvId,
} from './tmdb';
import type { AnimeMedia } from '../types/anime';

test('shouldHideRyuFromFlags hides Ryu when disabled or any overlay flag is active', () => {
  assert.equal(shouldHideRyuFromFlags({ enabled: false }), true);
  assert.equal(shouldHideRyuFromFlags({ enabled: true }), false);

  const blockingFlags = [
    'hiddenProp',
    'isKeyboardOpen',
    'appLocked',
    'onboardingVisible',
    'detailOpen',
    'raphaelOpen',
    'wallpaperStudioOpen',
    'sanctuaryOpen',
    'publicProfileOpen',
    'sharedPreviewOpen',
    'levelMilestoneOpen',
    'signInModalOpen',
    'updateModalOpen',
    'profileOpen',
  ] as const;

  for (const key of blockingFlags) {
    assert.equal(
      shouldHideRyuFromFlags({ enabled: true, [key]: true }),
      true,
      `Expected Ryu to hide when ${key} is true`
    );
  }
});

test('shouldDismissSplash respects minDurationMs, ready flag, and maxWaitMs fallback', () => {
  assert.equal(
    shouldDismissSplash({ elapsedMs: 200, ready: true, minDurationMs: 450, maxWaitMs: 2200 }),
    false
  );
  assert.equal(
    shouldDismissSplash({ elapsedMs: 450, ready: true, minDurationMs: 450, maxWaitMs: 2200 }),
    true
  );
  assert.equal(
    shouldDismissSplash({ elapsedMs: 800, ready: false, minDurationMs: 450, maxWaitMs: 2200 }),
    false
  );
  assert.equal(
    shouldDismissSplash({ elapsedMs: 2200, ready: false, minDurationMs: 450, maxWaitMs: 2200 }),
    true
  );
});

test('computePortalPopoverPosition opens downward with room, flips upward near bottom, and clamps horizontally', () => {
  const down = computePortalPopoverPosition({
    anchor: { top: 100, bottom: 136, left: 20, right: 120, width: 100 },
    viewportWidth: 390,
    viewportHeight: 844,
    menuWidth: 200,
    estimatedHeight: 220,
    align: 'left',
  });
  assert.equal(down.openUpward, false);
  assert.equal(down.top, 142);
  assert.equal(down.left, 20);

  const up = computePortalPopoverPosition({
    anchor: { top: 760, bottom: 796, left: 280, right: 380, width: 100 },
    viewportWidth: 390,
    viewportHeight: 844,
    menuWidth: 200,
    estimatedHeight: 220,
    align: 'right',
  });
  assert.equal(up.openUpward, true);
  assert.ok(up.top < 760);
  assert.equal(up.left, 180);

  const clampedLeft = computePortalPopoverPosition({
    anchor: { top: 100, bottom: 136, left: 2, right: 40, width: 38 },
    viewportWidth: 390,
    viewportHeight: 844,
    menuWidth: 200,
    estimatedHeight: 160,
    align: 'right',
  });
  assert.equal(clampedLeft.left, 10);

  const clampedRight = computePortalPopoverPosition({
    anchor: { top: 100, bottom: 136, left: 320, right: 388, width: 68 },
    viewportWidth: 390,
    viewportHeight: 844,
    menuWidth: 200,
    estimatedHeight: 160,
    align: 'left',
  });
  assert.equal(clampedRight.left, 180);
});

test('isTalkShowOrSelfCredit filters talk shows, news, awards, Self/host/archive credits, and 1-ep unnamed guests', () => {
  assert.equal(
    isTalkShowOrSelfCredit({ id: 1, media_type: 'tv', name: 'Random Show', genre_ids: [10767] }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 2, media_type: 'tv', name: 'Evening Broadcast', genre_ids: [10763] }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 3, media_type: 'tv', name: 'The Tonight Show Starring Jimmy Fallon', character: 'Guest' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 4, media_type: 'tv', name: 'The Daily Show', character: 'Self' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 5, media_type: 'movie', title: 'The Oscars 2024', character: 'Presenter' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 6, media_type: 'movie', title: 'Documentary X', character: 'Himself (archive footage)' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 7, media_type: 'tv', name: 'Drama Series', episode_count: 1 }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 8, media_type: 'person', name: 'Someone' }),
    true
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 9, media_type: 'movie', title: 'Inception', character: 'Cobb', genre_ids: [28, 878] }),
    false
  );
  assert.equal(
    isTalkShowOrSelfCredit({ id: 10, media_type: 'tv', name: 'Breaking Bad', character: 'Walter White', episode_count: 62 }),
    false
  );
});

test('filterAndSortPersonCredits dedupes media_type:id and sorts by vote-count-weighted popularity', () => {
  const result = filterAndSortPersonCredits([
    { id: 100, media_type: 'movie', title: 'Indie Film', character: 'Lead', vote_count: 10, popularity: 12 },
    { id: 200, media_type: 'tv', name: 'Late Show with Stephen Colbert', character: 'Self', vote_count: 5000, popularity: 200 },
    { id: 300, media_type: 'movie', title: 'Blockbuster', character: 'Hero', vote_count: 25000, popularity: 95 },
    { id: 300, media_type: 'movie', title: 'Blockbuster Duplicate', character: 'Hero', vote_count: 25000, popularity: 95 },
    { id: 300, media_type: 'tv', name: 'Blockbuster Series', character: 'Hero', vote_count: 5000, popularity: 40 },
  ]);

  assert.equal(result.length, 3);
  assert.equal(result[0].title, 'Blockbuster');
  assert.equal(result[1].name, 'Blockbuster Series');
  assert.equal(result[2].title, 'Indie Film');
});

test('isTmdbPromoJunkTitle flags promotional specials and keeps real titles', () => {
  assert.equal(isTmdbPromoJunkTitle('Avatar: Fire and Ash World Premiere'), true);
  assert.equal(isTmdbPromoJunkTitle('The Boys Behind the Scenes'), true);
  assert.equal(isTmdbPromoJunkTitle('Dune Red Carpet Special'), true);
  assert.equal(isTmdbPromoJunkTitle('Deadpool Sneak Peek'), true);
  assert.equal(isTmdbPromoJunkTitle('Making of Arcane'), true);
  assert.equal(isTmdbPromoJunkTitle('The Boys'), false);
  assert.equal(isTmdbPromoJunkTitle('Dune: Part Two'), false);
  assert.equal(isTmdbPromoJunkTitle('Severance'), false);
});

test('dedupeCinemaResults removes promo junk and duplicate normalized title+year items', () => {
  const mk = (id: number, title: string, year: number, kind: 'movie' | 'tv' = 'movie'): AnimeMedia =>
    ({
      id,
      type: 'CINEMA',
      cinemaKind: kind,
      format: kind === 'movie' ? 'MOVIE' : 'TV',
      title: { english: title, romaji: title, native: null },
      coverImage: { large: null, extraLarge: null, color: null },
      seasonYear: year,
      genres: [],
    }) as unknown as AnimeMedia;

  const deduped = dedupeCinemaResults([
    mk(100_000_001, 'Dune: Part Two', 2024, 'movie'),
    mk(100_000_002, 'Dune: Part Two (2024)', 2024, 'movie'),
    mk(100_000_003, 'Dune: Part Two Red Carpet', 2024, 'movie'),
    mk(200_000_004, 'The Boys', 2019, 'tv'),
  ]);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].id, 100_000_001);
  assert.equal(deduped[1].id, 200_000_004);
});

test('resolveCanonicalCinemaId preserves TV offset instead of colliding with movie IDs', () => {
  // The Boys TV series mistakenly stored with movie offset 100_076_479 must remap to TV offset 200_076_479
  assert.equal(
    resolveCanonicalCinemaId(toTmdbMovieId(76479), {
      mediaType: 'CINEMA',
      format: 'TV',
      tmdbId: 76479,
      totalEpisodes: 32,
    }),
    toTmdbTvId(76479)
  );
  // Real movie stays in movie offset range
  assert.equal(
    resolveCanonicalCinemaId(toTmdbMovieId(693134), {
      mediaType: 'CINEMA',
      format: 'MOVIE',
      tmdbId: 693134,
      totalEpisodes: 1,
    }),
    toTmdbMovieId(693134)
  );
  // Anime IDs stay untouched
  assert.equal(
    resolveCanonicalCinemaId(21, { mediaType: 'ANIME', format: 'TV', totalEpisodes: 1122 }),
    21
  );
});
