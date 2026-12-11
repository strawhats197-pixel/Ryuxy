import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArcEpisodeSlice,
  buildMediaDeepLinkUrl,
  computeArcRequiredJikanPages,
  dedupeUpcomingMedia,
  filterStudioGalleryItems,
  groupConsecutiveChatMessages,
  normalizeCinemaBackdropAndCredits,
  parseMediaDeepLinkParam,
  shouldHandleHorizontalSwipe,
  shouldShowEpisodeRangeTabs,
  shouldShowFlatChecklistBelowArcs,
} from './part4Logic';
import {normalizeThemeId, THEME_OPTIONS} from './appMeta';
import {AnimeMedia} from '../types/anime';

function makeMedia(overrides: Partial<AnimeMedia> & {id: number; english?: string}): AnimeMedia {
  return {
    id: overrides.id,
    idMal: overrides.idMal ?? null,
    title: {
      english: overrides.english ?? `Title ${overrides.id}`,
      romaji: overrides.title?.romaji ?? overrides.english ?? `Title ${overrides.id}`,
      native: overrides.title?.native ?? null,
    },
    coverImage: overrides.coverImage ?? {large: 'https://example.com/poster.jpg', extraLarge: null, color: null},
    bannerImage: overrides.bannerImage ?? null,
    description: overrides.description ?? null,
    genres: overrides.genres ?? ['Action'],
    type: overrides.type ?? 'ANIME',
    format: overrides.format ?? 'TV',
    averageScore: overrides.averageScore ?? 80,
    popularity: overrides.popularity ?? 1000,
    episodes: overrides.episodes ?? 12,
    duration: overrides.duration ?? 24,
    status: overrides.status ?? 'NOT_YET_RELEASED',
    startDate: overrides.startDate ?? {year: 2027, month: 4, day: 1},
    endDate: overrides.endDate ?? null,
    season: overrides.season ?? null,
    seasonYear: overrides.seasonYear ?? 2027,
    nextAiringEpisode: overrides.nextAiringEpisode ?? null,
  };
}

test('dedupeUpcomingMedia deduplicates by id and normalized title while preferring richer metadata', () => {
  const list = [
    makeMedia({id: 1, english: 'Solo Leveling: Season 3', coverImage: {large: null, extraLarge: null, color: null}, startDate: null}),
    makeMedia({id: 1, english: 'Solo Leveling: Season 3'}),
    makeMedia({id: 2, english: 'solo leveling season 3!'}),
    makeMedia({id: 3, english: 'Frieren: Beyond Journey’s End S2'}),
  ];
  const deduped = dedupeUpcomingMedia(list);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].id, 2);
  assert.equal(deduped[1].id, 3);
});

test('shouldHandleHorizontalSwipe enforces velocity/axis thresholds and respects scroll/modal blockers', () => {
  assert.equal(shouldHandleHorizontalSwipe({dx: -90, dy: 10}), 'next');
  assert.equal(shouldHandleHorizontalSwipe({dx: 88, dy: 12}), 'prev');
  // Too short (< 65px)
  assert.equal(shouldHandleHorizontalSwipe({dx: -60, dy: 5}), null);
  // Diagonal / mostly vertical
  assert.equal(shouldHandleHorizontalSwipe({dx: -80, dy: 60}), null);
  // Modal open or inside horizontal rail / slider
  assert.equal(shouldHandleHorizontalSwipe({dx: -120, dy: 5, modalOpen: true}), null);
  assert.equal(
    shouldHandleHorizontalSwipe({dx: -120, dy: 5, startedInHorizontalScroller: true}),
    null
  );
  assert.equal(
    shouldHandleHorizontalSwipe({dx: -120, dy: 5, startedInInteractiveInput: true}),
    null
  );
});

test('buildArcEpisodeSlice generates complete episode list beyond episode 100 and merges metadata', () => {
  const pages = computeArcRequiredJikanPages(136, 206);
  assert.deepEqual(pages, [2, 3]);

  const slice = buildArcEpisodeSlice({
    arc: {name: 'Skypiea & G-8', start: 136, end: 206, type: 'mixed'},
    jikanEpisodes: [
      {mal_id: 136, title: 'Zenny of the Island of Goats', title_romanji: null, aired: '2002-12-08', filler: true, recap: false, score: 4.1},
      {mal_id: 196, title: 'A State of Emergency is Issued!', title_romanji: null, aired: '2004-06-20', filler: true, recap: false, score: 4.5},
    ],
    richEpisodes: [
      {number: 151, title: 'The 100 Million Man!', filler: false, recap: false, kind: 'manga_canon', source: 'animefillerlist'},
    ],
    kitsuTitles: {
      152: 'Take to the Sky! Ride the Knock Up Stream!',
    },
  });

  assert.equal(slice.length, 71);
  assert.equal(slice[0].mal_id, 136);
  assert.equal(slice[0].kind, 'filler');
  assert.equal(slice[0].title, 'Zenny of the Island of Goats');

  const ep151 = slice.find((e) => e.mal_id === 151);
  assert.equal(ep151?.title, 'The 100 Million Man!');
  assert.equal(ep151?.kind, 'manga_canon');

  const ep152 = slice.find((e) => e.mal_id === 152);
  assert.equal(ep152?.title, 'Take to the Sky! Ride the Knock Up Stream!');

  assert.equal(slice[slice.length - 1].mal_id, 206);
});

test('groupConsecutiveChatMessages groups consecutive same-sender messages cleanly', () => {
  const baseMs = new Date(2026, 11, 10, 14, 0, 0).getTime();
  const nextDayMs = new Date(2026, 11, 11, 9, 0, 0).getTime();
  const grouped = groupConsecutiveChatMessages([
    {id: 'm1', uid: 'u1', createdAt: baseMs},
    {id: 'm2', uid: 'u1', createdAt: baseMs + 20_000},
    {id: 'm3', uid: 'u2', createdAt: baseMs + 40_000},
    {id: 'm4', uid: 'u2', createdAt: nextDayMs},
  ]);

  assert.equal(grouped[0].isGroupedWithPrev, false);
  assert.equal(grouped[0].showDateDivider, true);
  assert.equal(grouped[0].spacingClass, 'mt-3');

  assert.equal(grouped[1].isGroupedWithPrev, true);
  assert.equal(grouped[1].showDateDivider, false);
  assert.equal(grouped[1].spacingClass, 'mt-1');

  assert.equal(grouped[2].isGroupedWithPrev, false);
  assert.equal(grouped[2].showDateDivider, false);

  assert.equal(grouped[3].isGroupedWithPrev, false);
  assert.equal(grouped[3].showDateDivider, true);
});

test('Obsidian Noir theme replaces legacy sakura id cleanly', () => {
  assert.equal(normalizeThemeId('sakura'), 'obsidian-noir');
  assert.equal(normalizeThemeId('obsidian-noir'), 'obsidian-noir');
  assert.ok(THEME_OPTIONS.some((t) => t.id === 'obsidian-noir' && t.name === 'Obsidian Noir'));
});

test('filterStudioGalleryItems filters by communityOnly, unified filter strip, and search query', () => {
  const sample = [
    {id: '1', title: 'Sovereign Monarch', subtitle: '24K Gold', sourceLabel: 'Monarch Vault', source: 'community' as const, collection: 'community' as const, format: 'pfp' as const, uploaderName: 'Apex'},
    {id: '2', title: 'Frieren Dusk', subtitle: '9:16 Phone', sourceLabel: 'AniList', source: 'auto' as const, collection: 'anime' as const, format: 'phone' as const},
    {id: '3', title: 'Monarch Horizon', subtitle: '16:9 Desktop', sourceLabel: 'Ryuxy Edition', source: 'studio' as const, collection: 'crests' as const, format: 'desktop' as const},
    {id: '4', title: 'Sentinel Crest', subtitle: 'PFP', sourceLabel: 'Ryuxy Crest', source: 'studio' as const, collection: 'crests' as const, format: 'pfp' as const},
  ];
  assert.equal(filterStudioGalleryItems(sample, {communityOnly: true, filter: 'all', searchQuery: ''}).length, 1);
  assert.equal(filterStudioGalleryItems(sample, {communityOnly: false, filter: 'wallpapers', searchQuery: ''}).length, 2);
  assert.equal(filterStudioGalleryItems(sample, {communityOnly: false, filter: 'crests', searchQuery: ''}).length, 2);
  assert.equal(filterStudioGalleryItems(sample, {communityOnly: false, filter: 'pfp', searchQuery: 'monarch'}).length, 1);
});

test('deep link helpers build and parse ?media= parameters safely', () => {
  const url = buildMediaDeepLinkUrl('https://ryuxy.app/', 'crest-pfp-monarch');
  assert.equal(url, 'https://ryuxy.app/?media=crest-pfp-monarch');
  assert.equal(parseMediaDeepLinkParam('?media=crest-pfp-monarch&foo=bar'), 'crest-pfp-monarch');
  assert.equal(parseMediaDeepLinkParam(''), null);
  assert.equal(parseMediaDeepLinkParam('?media=<script>'), null);
});

test('episode checklist helpers avoid duplicate range pills and flat lists when arcs exist', () => {
  assert.equal(shouldShowEpisodeRangeTabs('arcs', 6, 12), false);
  assert.equal(shouldShowEpisodeRangeTabs('quick', 6, 12), true);
  assert.equal(shouldShowEpisodeRangeTabs('arcs', 0, 4), true);
  assert.equal(shouldShowFlatChecklistBelowArcs(6), false);
  assert.equal(shouldShowFlatChecklistBelowArcs(0), true);
});

test('normalizeCinemaBackdropAndCredits resolves backdrop, creator, and cast portraits', () => {
  const normalized = normalizeCinemaBackdropAndCredits(
    {
      poster_path: '/poster.jpg',
      backdrop_path: '/backdrop.jpg',
      created_by: [{id: 1, name: 'Nic Pizzolatto'}],
      credits: {
        cast: [
          {id: 10, name: 'Matthew McConaughey', character: 'Rust Cohle', profile_path: '/mm.jpg'},
        ],
      },
    },
    'tv'
  );
  assert.equal(normalized.backdropUrl, 'https://image.tmdb.org/t/p/w1280/backdrop.jpg');
  assert.equal(normalized.director, 'Nic Pizzolatto');
  assert.equal(normalized.cast.length, 1);
  assert.equal(normalized.cast[0].profileUrl, 'https://image.tmdb.org/t/p/w185/mm.jpg');
});

