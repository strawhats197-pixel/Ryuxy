import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CACHE_KEY_PREFIX,
  buildGroupedAudioPills,
  buildUnifiedAudioSegments,
  getMediaAudioFlags,
  inferLocalDubMetadata,
  matchesAudioFilter,
  resolveDisplayAudioCounts,
} from './dubMetadata';
import type {AnimeMedia, DirectLink} from '../types/anime';

test('resolveDisplayAudioCounts uses total episode count for FINISHED confirmed dubbed shows without separate counter', () => {
  const counts = resolveDisplayAudioCounts({
    status: 'FINISHED',
    airedSubCount: 12,
    linkSub: 0,
    hasEng: true,
    dubEpisodes: 0,
    hasHindi: true,
    hindiEpisodes: 0,
  });
  assert.deepEqual(counts, {
    sub: 12,
    hasEng: true,
    eng: 12,
    hasHindi: true,
    hindi: 12,
  });
});

test('resolveDisplayAudioCounts preserves explicit verified dub counts even for FINISHED shows', () => {
  const counts = resolveDisplayAudioCounts({
    status: 'FINISHED',
    airedSubCount: 24,
    linkSub: 0,
    hasEng: true,
    dubEpisodes: 24,
    hasHindi: true,
    hindiEpisodes: 12,
  });
  assert.deepEqual(counts, {
    sub: 24,
    hasEng: true,
    eng: 24,
    hasHindi: true,
    hindi: 12,
  });
});

test('resolveDisplayAudioCounts omits unknown dub and Hindi counts for RELEASING shows', () => {
  const counts = resolveDisplayAudioCounts({
    status: 'RELEASING',
    airedSubCount: 8,
    linkSub: 0,
    hasEng: true,
    dubEpisodes: 6,
    hasHindi: true,
    hindiEpisodes: 0,
  });
  assert.deepEqual(counts, {
    sub: 8,
    hasEng: true,
    eng: 6,
    hasHindi: true,
    hindi: 0,
  });
});

test('resolveDisplayAudioCounts leaves counts at 0 when total episodes are genuinely unknown', () => {
  const counts = resolveDisplayAudioCounts({
    status: 'FINISHED',
    airedSubCount: 0,
    linkSub: 0,
    hasEng: true,
    dubEpisodes: 0,
    hasHindi: false,
    hindiEpisodes: 0,
  });
  assert.deepEqual(counts, {
    sub: 0,
    hasEng: true,
    eng: 0,
    hasHindi: false,
    hindi: 0,
  });
});

test('buildGroupedAudioPills merges matching positive counts into one compact pill', () => {
  const allMatch = buildGroupedAudioPills({
    sub: 12,
    hasEng: true,
    eng: 12,
    hasHindi: true,
    hindi: 12,
  });
  assert.deepEqual(allMatch, [{count: 12, tracks: ['sub', 'eng', 'hindi']}]);

  const mixed = buildGroupedAudioPills({
    sub: 24,
    hasEng: true,
    eng: 24,
    hasHindi: true,
    hindi: 12,
  });
  assert.deepEqual(mixed, [
    {count: 24, tracks: ['sub', 'eng']},
    {count: 12, tracks: ['hindi']},
  ]);

  const unknownTracks = buildGroupedAudioPills({
    sub: 1122,
    hasEng: true,
    eng: 1108,
    hasHindi: true,
    hindi: 0,
  });
  assert.deepEqual(unknownTracks, [
    {count: 1122, tracks: ['sub']},
    {count: 1108, tracks: ['eng']},
    {count: null, tracks: ['hindi']},
  ]);
});

test('CACHE_KEY_PREFIX is bumped to invalidate stale false-positive cache entries', () => {
  assert.equal(CACHE_KEY_PREFIX, 'v10_audio_flags_verified');
});

test('inferLocalDubMetadata rejects streaming-platform guesswork (Muse India, Netflix, Hulu, Disney+, HIDIVE, Max, Tubi TV)', () => {
  const anime = {
    id: 999991,
    type: 'ANIME',
    format: 'TV',
    status: 'RELEASING',
    title: {romaji: 'SUB ONLY TEST', english: 'Sub Only Test'},
    coverImage: {},
    externalLinks: [
      {site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/sub-only'},
      {site: 'Netflix', url: 'https://www.netflix.com/title/123456', language: 'English'},
      {site: 'Hulu', url: 'https://www.hulu.com/series/123456'},
      {site: 'Disney+', url: 'https://www.disneyplus.com/series/123456'},
      {site: 'HIDIVE', url: 'https://www.hidive.com/tv/123456'},
      {site: 'Max', url: 'https://www.max.com/shows/123456'},
      {site: 'Tubi TV', url: 'https://tubitv.com/series/123456'},
      {site: 'Muse India', url: 'https://www.youtube.com/@MuseIndia'},
      {site: 'Ani-One India', url: 'https://www.youtube.com/@AniOneIndia'},
      {site: 'JioCinema', url: 'https://www.jiocinema.com/tv-shows/123456'},
    ],
  } as AnimeMedia & {externalLinks: {site: string; url: string; language?: string}[]};

  const result = inferLocalDubMetadata(anime, 12);
  assert.equal(result.hasEnglishDub, false);
  assert.equal(result.hasHindiDub, false);
});

test('inferLocalDubMetadata detects explicit Hindi/English dub tags and confirmed voice actor languages', () => {
  const taggedAnime = {
    id: 21,
    type: 'ANIME',
    format: 'TV',
    status: 'RELEASING',
    title: {romaji: 'ONE PIECE', english: 'One Piece'},
    coverImage: {},
    externalLinks: [
      {site: 'Official Stream', url: 'https://example.com/one-piece/hindi-dub'},
      {site: 'Archive', url: 'https://example.com/one-piece/eng-dub'},
    ],
  } as AnimeMedia & {externalLinks: {site: string; url: string}[]};

  const taggedRes = inferLocalDubMetadata(taggedAnime, 1122);
  assert.equal(taggedRes.hasEnglishDub, true);
  assert.equal(taggedRes.hasHindiDub, true);

  const langTaggedHindi = {
    id: 22,
    type: 'ANIME',
    format: 'TV',
    status: 'FINISHED',
    title: {romaji: 'HINDI LANG', english: 'Hindi Lang'},
    coverImage: {},
    externalLinks: [{site: 'Stream', url: 'https://example.com/show', language: 'Hindi'}],
  } as AnimeMedia & {externalLinks: {site: string; url: string; language: string}[]};

  const langRes = inferLocalDubMetadata(langTaggedHindi, 12);
  assert.equal(langRes.hasHindiDub, true);
  assert.equal(langRes.hasEnglishDub, false);

  const vaAnime = {
    id: 23,
    type: 'ANIME',
    format: 'TV',
    status: 'FINISHED',
    title: {romaji: 'VA VERIFIED', english: 'VA Verified'},
    coverImage: {},
    characters: {
      edges: [
        {voiceActors: [{languageV2: 'Japanese'}, {languageV2: 'English'}]},
      ],
    },
  } as unknown as AnimeMedia;

  const vaRes = inferLocalDubMetadata(vaAnime, 24);
  assert.equal(vaRes.hasEnglishDub, true);
  assert.equal(vaRes.hasHindiDub, false);
});

test('inferLocalDubMetadata and getMediaAudioFlags never mark strictly unreleased media as dubbed', () => {
  const unreleased = {
    id: 999992,
    type: 'ANIME',
    format: 'TV',
    status: 'NOT_YET_RELEASED',
    title: {romaji: 'FUTURE SHOW', english: 'Future Show'},
    coverImage: {},
    externalLinks: [
      {site: 'Stream', url: 'https://example.com/hindi-dub', language: 'Hindi'},
      {site: 'Stream', url: 'https://example.com/eng-dub'},
    ],
  } as AnimeMedia & {externalLinks: {site: string; url: string; language?: string}[]};

  const local = inferLocalDubMetadata(unreleased, 0);
  assert.equal(local.hasEnglishDub, false);
  assert.equal(local.hasHindiDub, false);

  const flags = getMediaAudioFlags(unreleased, []);
  assert.deepEqual(flags, {hasSub: false, hasEng: false, hasHindi: false});
});

test('getMediaAudioFlags and matchesAudioFilter honor verified direct links and cinema origin', () => {
  const subOnlyAnime = {
    id: 50001,
    type: 'ANIME',
    format: 'TV',
    status: 'FINISHED',
    title: {romaji: 'SUB SHOW', english: 'Sub Show'},
    coverImage: {},
  } as AnimeMedia;

  const links: DirectLink[] = [
    {
      id: 'lnk-1',
      anilistId: 50001,
      buttonLabel: 'Hindi Dub',
      url: 'https://t.me/example/1',
      languageCategory: 'hindi_dub',
      audioTracks: ['hindi_dub'],
      platformType: 'telegram',
    } as DirectLink,
  ];

  const flags = getMediaAudioFlags(subOnlyAnime, links, null);
  assert.deepEqual(flags, {hasSub: true, hasEng: false, hasHindi: true});
  assert.equal(matchesAudioFilter('all', flags), true);
  assert.equal(matchesAudioFilter('sub', flags), true);
  assert.equal(matchesAudioFilter('eng_dub', flags), false);
  assert.equal(matchesAudioFilter('hindi_dub', flags), true);

  const kdrama = {
    id: 200001234,
    type: 'CINEMA',
    format: 'TV',
    status: 'FINISHED',
    countryOfOrigin: 'KR',
    title: {romaji: 'K-Drama', english: 'K-Drama'},
    coverImage: {},
  } as AnimeMedia;
  const kFlags = getMediaAudioFlags(kdrama, []);
  assert.deepEqual(kFlags, {hasSub: true, hasEng: false, hasHindi: false});
});

test('buildUnifiedAudioSegments keeps all tracks in one unified pill descriptor', () => {
  const onePiece = buildUnifiedAudioSegments([
    {count: 1180, tracks: ['sub']},
    {count: null, tracks: ['eng']},
  ]);
  assert.deepEqual(onePiece.segments, [
    {count: 1180, tracks: ['sub']},
    {count: null, tracks: ['eng']},
  ]);
  assert.equal(onePiece.title, 'Sub (1180) · English Dub');

  const matching = buildUnifiedAudioSegments([
    {count: 12, tracks: ['sub', 'eng']},
  ]);
  assert.deepEqual(matching.segments, [{count: 12, tracks: ['sub', 'eng']}]);
  assert.equal(matching.title, 'Sub · English Dub (12)');

  const movie = buildUnifiedAudioSegments(
    [
      {count: 1, tracks: ['sub']},
      {count: 1, tracks: ['eng']},
      {count: null, tracks: ['hindi']},
    ],
    true
  );
  assert.deepEqual(movie.segments, [
    {count: null, tracks: ['sub', 'eng', 'hindi']},
  ]);
  assert.equal(movie.title, 'Sub · English Dub · Hindi Dub');
});

