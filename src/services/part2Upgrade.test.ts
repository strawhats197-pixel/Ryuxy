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
