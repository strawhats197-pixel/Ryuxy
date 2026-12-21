import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGroupedAudioPills,
  buildUnifiedAudioSegments,
  inferLocalDubMetadata,
  resolveDisplayAudioCounts,
} from './dubMetadata';
import type {AnimeMedia} from '../types/anime';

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

test('inferLocalDubMetadata detects verified English and Hindi dub external links', () => {
  const anime = {
    id: 21,
    type: 'ANIME',
    format: 'TV',
    status: 'RELEASING',
    title: {romaji: 'ONE PIECE', english: 'One Piece'},
    coverImage: {},
    externalLinks: [
      {site: 'Crunchyroll', url: 'https://www.crunchyroll.com/series/one-piece'},
      {site: 'Hoopla', url: 'https://www.hoopladigital.com/title/123'},
      {site: 'Netflix', url: 'https://www.netflix.com/title/80107103'},
      {site: 'Muse India', url: 'https://www.youtube.com/@MuseIndia'},
    ],
  } as AnimeMedia & {externalLinks: {site: string; url: string}[]};

  const result = inferLocalDubMetadata(anime, 1122);
  assert.equal(result.hasEnglishDub, true);
  assert.equal(result.hasHindiDub, true);

  const pills = buildGroupedAudioPills({
    sub: 1122,
    hasEng: result.hasEnglishDub,
    eng: result.dubEpisodes,
    hasHindi: result.hasHindiDub,
    hindi: result.hindiEpisodes,
  });
  assert.deepEqual(pills, [
    {count: 1122, tracks: ['sub']},
    {count: null, tracks: ['eng']},
    {count: null, tracks: ['hindi']},
  ]);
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

