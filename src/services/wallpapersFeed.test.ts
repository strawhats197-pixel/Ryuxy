import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterWallpaperItems,
  isBlockedWallpaperItem,
  isValidCharacterPortraitUrl,
  normalizeStudioSourceLabel,
  normalizeWallpaperBlockId,
  normalizeWallpaperUrlKey,
  StudioFilterableItem,
} from './wallpapersFeed.ts';

test('normalizeWallpaperBlockId produces Firestore-safe deterministic IDs', () => {
  const a = normalizeWallpaperBlockId('https://w.wallhaven.cc/full/ex/wallhaven-exrq9o.jpg');
  const b = normalizeWallpaperBlockId('https://w.wallhaven.cc/full/ex/wallhaven-exrq9o.jpg#preview');
  assert.equal(a, b);
  assert.match(a, /^bw_[a-f0-9]{16}$/);
});

test('isValidCharacterPortraitUrl rejects known placeholder URLs and accepts valid HTTPS portraits', () => {
  assert.equal(isValidCharacterPortraitUrl(''), false);
  assert.equal(
    isValidCharacterPortraitUrl('https://cdn.myanimelist.net/images/questionmark_23.gif'),
    false
  );
  assert.equal(
    isValidCharacterPortraitUrl('https://s4.anilist.co/file/anilistcdn/character/large/default.jpg'),
    false
  );
  assert.equal(
    isValidCharacterPortraitUrl('https://s4.anilist.co/file/anilistcdn/character/large/b127691-abc.png'),
    true
  );
});

test('isBlockedWallpaperItem matches normalized URL, computed hash ID, or explicit ID', () => {
  const url = 'https://w.wallhaven.cc/full/x8/wallhaven-x8p19d.png';
  const blockId = normalizeWallpaperBlockId(url);
  const blockedIds = new Set<string>([blockId]);
  const blockedUrls = new Set<string>([normalizeWallpaperUrlKey(url)]);

  assert.equal(
    isBlockedWallpaperItem({id: 'wh-1', imageUrl: url}, blockedIds, new Set()),
    true
  );
  assert.equal(
    isBlockedWallpaperItem({id: 'wh-1', imageUrl: url}, new Set(), blockedUrls),
    true
  );
  assert.equal(
    isBlockedWallpaperItem(
      {id: 'wh-2', imageUrl: 'https://w.wallhaven.cc/full/ab/wallhaven-abcdef.png'},
      blockedIds,
      blockedUrls
    ),
    false
  );
});

test('normalizeStudioSourceLabel removes legacy My Vault and AniList labels', () => {
  assert.equal(normalizeStudioSourceLabel('My Vault'), 'Aesthetic Art');
  assert.equal(normalizeStudioSourceLabel('AniList Visual'), 'Aesthetic Art');
  assert.equal(normalizeStudioSourceLabel('AniList Backdrop'), 'Aesthetic Art');
  assert.equal(normalizeStudioSourceLabel('4K AMOLED'), '4K AMOLED');
  assert.equal(normalizeStudioSourceLabel('Character PFP'), 'Character PFP');
  assert.equal(normalizeStudioSourceLabel('Monarch Curated'), 'Monarch Curated');
  assert.equal(normalizeStudioSourceLabel('Anime & Manga'), 'Anime & Manga');
  assert.equal(normalizeStudioSourceLabel('Cinema'), 'Cinema');
});

test('filterWallpaperItems matches both anime and manga under Anime & Manga filter', () => {
  const sample: StudioFilterableItem[] = [
    {
      id: 'wh-anime-phone-1',
      title: 'Crimson Eclipse Silhouette',
      subtitle: '9:16 Textless Wallpaper',
      sourceLabel: 'Anime & Manga',
      source: 'auto',
      collection: 'anime',
      format: 'phone',
      mediaCategory: 'anime',
    },
    {
      id: 'community-manga-1',
      title: 'Berserk Eclipse Ink',
      subtitle: '9:16 Phone',
      sourceLabel: '@collector',
      source: 'community',
      collection: 'community',
      format: 'phone',
      mediaCategory: 'manga',
    },
    {
      id: 'wh-cinema-desktop-1',
      title: 'Interstellar Horizon Drift',
      subtitle: '16:9 Textless Wallpaper',
      sourceLabel: 'Cinema',
      source: 'auto',
      collection: 'cinema',
      format: 'desktop',
      mediaCategory: 'cinema',
    },
    {
      id: 'wh-aesthetic-phone-1',
      title: 'Obsidian Eclipse Orbit',
      subtitle: '9:16 Textless Wallpaper',
      sourceLabel: 'Aesthetic Art',
      source: 'auto',
      collection: 'aesthetic',
      format: 'phone',
      mediaCategory: 'aesthetic',
    },
  ];

  const animeAndManga = filterWallpaperItems(sample, {
    communityOnly: false,
    filter: 'all',
    mediaCategory: 'anime',
    searchQuery: '',
  });
  assert.deepEqual(
    animeAndManga.map((it) => it.id),
    ['wh-anime-phone-1', 'community-manga-1']
  );

  const cinemaOnly = filterWallpaperItems(sample, {
    communityOnly: false,
    filter: 'all',
    mediaCategory: 'cinema',
    searchQuery: '',
  });
  assert.deepEqual(
    cinemaOnly.map((it) => it.id),
    ['wh-cinema-desktop-1']
  );
});
