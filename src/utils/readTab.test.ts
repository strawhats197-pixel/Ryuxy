import assert from 'node:assert/strict';
import {describe, it} from 'node:test';
import {
  READ_CATEGORY_OPTIONS,
  READ_PRIMARY_TABS,
  READ_SORT_OPTIONS,
  countActiveReadFilters,
  formatMangaListMetaLine,
  formatMangaPosterCountBadge,
  formatMangaPosterMeta,
  formatReadCategoryTriggerLabel,
  formatReadFiltersButtonLabel,
  resolveReadLayoutMode,
  selectContinueReadingEntries,
} from './readTab';

describe('readTab helpers', () => {
  it('defines the exact 4 primary Read text tabs matching Explore rhythm', () => {
    assert.deepEqual(
      READ_PRIMARY_TABS.map((t) => t.label),
      ['All', 'Manga', 'Manhwa', 'Manhua']
    );
  });

  it('defines the exact 7 Read toolbar category dropdown options', () => {
    assert.deepEqual(
      READ_CATEGORY_OPTIONS.map((t) => t.label),
      ['All', 'Manga', 'Manhwa', 'Manhua', 'Light Novels', 'Webtoons', 'One-Shot']
    );
    assert.equal(formatReadCategoryTriggerLabel('all'), 'All Types');
    assert.equal(formatReadCategoryTriggerLabel('novel'), 'Light Novels');
    assert.equal(formatReadCategoryTriggerLabel('webtoon'), 'Webtoons');
    assert.equal(formatReadCategoryTriggerLabel('one_shot'), 'One-Shot');
    assert.equal(formatReadCategoryTriggerLabel('KR'), 'Manhwa');
  });

  it('defines the exact 3 Read sort options with Most Popular first', () => {
    assert.deepEqual(
      READ_SORT_OPTIONS.map((o) => o.label),
      ['Most Popular', 'Trending', 'Top Rated']
    );
  });

  it('defaults Read layout mode to grid and only accepts explicit list', () => {
    assert.equal(resolveReadLayoutMode(null), 'grid');
    assert.equal(resolveReadLayoutMode(undefined), 'grid');
    assert.equal(resolveReadLayoutMode(''), 'grid');
    assert.equal(resolveReadLayoutMode('invalid'), 'grid');
    assert.equal(resolveReadLayoutMode('grid'), 'grid');
    assert.equal(resolveReadLayoutMode('list'), 'list');
  });

  it('formats compact manga poster metadata line cleanly with or without score', () => {
    assert.equal(formatMangaPosterMeta('Manga', 84), 'Manga · ★ 8.4');
    assert.equal(formatMangaPosterMeta('Manhwa', 83), 'Manhwa · ★ 8.3');
    assert.equal(formatMangaPosterMeta('Manhua', 70), 'Manhua · ★ 7.0');
    assert.equal(formatMangaPosterMeta('Manhwa', null), 'Manhwa');
    assert.equal(formatMangaPosterMeta('Manga', 0), 'Manga');
    assert.equal(formatMangaPosterMeta('', 88), 'Manga · ★ 8.8');
  });

  it('formats grid poster count badges and list view metadata lines accurately', () => {
    assert.equal(
      formatMangaPosterCountBadge({format: 'MANGA', status: 'FINISHED', chapters: 200}),
      '200 Ch'
    );
    assert.equal(
      formatMangaPosterCountBadge({format: 'MANGA', status: 'RELEASING', chapters: null}),
      'Ongoing'
    );
    assert.equal(
      formatMangaPosterCountBadge({format: 'MANGA', status: 'RELEASING', chapters: null, progress: 1130}),
      '1130+ Ch'
    );
    assert.equal(
      formatMangaPosterCountBadge({format: 'NOVEL', status: 'FINISHED', volumes: 26}),
      '26 Vol'
    );
    assert.equal(
      formatMangaListMetaLine('Manga', {format: 'MANGA', status: 'FINISHED', chapters: 200}),
      'Manga · 200 Chs · Completed'
    );
    assert.equal(
      formatMangaListMetaLine('Manhwa', {format: 'MANGA', status: 'FINISHED', chapters: 179}),
      'Manhwa · 179 Chs · Completed'
    );
    assert.equal(
      formatMangaListMetaLine('Manga', {format: 'MANGA', status: 'RELEASING', chapters: null, progress: 1130}),
      'Manga · 1130+ Chs · Ongoing'
    );
    assert.equal(
      formatMangaListMetaLine('Light Novel', {format: 'NOVEL', status: 'FINISHED', volumes: 26}),
      'Light Novel · 26 Vols · Completed'
    );
  });

  it('counts only status and genre inside the Read Filters sheet', () => {
    assert.equal(countActiveReadFilters({categoryKey: 'all', status: '', genre: ''}), 0);
    assert.equal(countActiveReadFilters({categoryKey: 'KR', status: '', genre: ''}), 0);
    assert.equal(countActiveReadFilters({categoryKey: 'JP', status: 'RELEASING', genre: ''}), 1);
    assert.equal(
      countActiveReadFilters({categoryKey: 'webtoon', status: 'FINISHED', genre: 'Action'}),
      2
    );
    assert.equal(formatReadFiltersButtonLabel(0), 'Filters');
    assert.equal(formatReadFiltersButtonLabel(1), 'Filters (1)');
    assert.equal(formatReadFiltersButtonLabel(2), 'Filters (2)');
  });

  it('shows Continue Reading only for signed-in users with active chapters in progress', () => {
    const sample = [
      {anilistId: 1, status: 'watching', episodesWatched: 12, updatedAt: 100},
      {anilistId: 2, status: 'watching', episodesWatched: 0, updatedAt: 500},
      {anilistId: 3, status: 'completed', episodesWatched: 40, updatedAt: 600},
      {anilistId: 4, status: 'watching', episodesWatched: 7, updatedAt: 300},
      {anilistId: 5, status: 'watch_later', episodesWatched: 2, updatedAt: 700},
    ];
    assert.deepEqual(selectContinueReadingEntries(sample, false), []);
    assert.deepEqual(selectContinueReadingEntries([], true), []);
    assert.deepEqual(
      selectContinueReadingEntries(sample, true).map((e) => e.anilistId),
      [4, 1]
    );
  });
});

