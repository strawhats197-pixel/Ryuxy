import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExploreSwrKey,
  getSafeDisplayInitial,
  isSafeWallpaperImageSrc,
} from './exploreHelpers';

describe('exploreHelpers', () => {
  describe('buildExploreSwrKey', () => {
    it('builds normalized anime SWR keys independent of query casing or padding', () => {
      const a = buildExploreSwrKey({
        exploreMode: 'anime',
        query: '  Solo Leveling ',
        status: 'RELEASING',
        genre: 'Action',
        format: 'TV',
        animeSort: 'POPULARITY_DESC',
        showSeasonal: true,
        seasonMode: 'current',
        cinemaKind: 'movie',
        cinemaGenreId: 28,
        cinemaSort: 'popularity.desc',
      });
      const b = buildExploreSwrKey({
        exploreMode: 'anime',
        query: 'solo leveling',
        status: 'RELEASING',
        genre: 'Action',
        format: 'TV',
        animeSort: 'POPULARITY_DESC',
        showSeasonal: true,
        seasonMode: 'current',
        cinemaKind: 'tv',
        cinemaGenreId: '',
        cinemaSort: 'vote_average.desc',
      });
      assert.equal(a, b);
      assert.equal(a, 'anime|solo leveling|RELEASING|Action|TV|POPULARITY_DESC|true|current');
    });

    it('builds distinct cinema SWR keys without leaking anime filter fields', () => {
      const a = buildExploreSwrKey({
        exploreMode: 'cinema',
        query: '  Dune ',
        status: 'FINISHED',
        genre: 'Sci-Fi',
        format: 'MOVIE',
        animeSort: 'SCORE_DESC',
        showSeasonal: false,
        seasonMode: 'next',
        cinemaKind: 'movie',
        cinemaGenreId: 878,
        cinemaSort: 'popularity.desc',
      });
      assert.equal(a, 'cinema|dune|movie|878|popularity.desc');
    });
  });

  describe('isSafeWallpaperImageSrc', () => {
    it('accepts http/https URLs and safe raster base64 image data URLs', () => {
      assert.equal(isSafeWallpaperImageSrc('https://cdn.example.com/wall.png'), true);
      assert.equal(isSafeWallpaperImageSrc('http://example.com/wall.png'), true);
      assert.equal(isSafeWallpaperImageSrc('  https://images.unsplash.com/photo-1  '), true);
      assert.equal(isSafeWallpaperImageSrc('data:image/png;base64,iVBORw0KGgo='), true);
      assert.equal(isSafeWallpaperImageSrc('data:image/webp;base64,UklGRh4='), true);
    });

    it('rejects javascript, html/svg data URIs, tg/ftp links, and empty inputs', () => {
      assert.equal(isSafeWallpaperImageSrc(''), false);
      assert.equal(isSafeWallpaperImageSrc(null), false);
      assert.equal(isSafeWallpaperImageSrc('javascript:alert(1)'), false);
      assert.equal(isSafeWallpaperImageSrc('tg://resolve?domain=ryuxy'), false);
      assert.equal(isSafeWallpaperImageSrc('ftp://files.example.com/wall.png'), false);
      assert.equal(isSafeWallpaperImageSrc('data:text/html;base64,PHNjcmlwdD4='), false);
      assert.equal(isSafeWallpaperImageSrc('data:image/svg+xml;base64,PHN2Zz4='), false);
    });
  });

  describe('getSafeDisplayInitial', () => {
    it('returns uppercased first character or fallback for blank/nullish values', () => {
      assert.equal(getSafeDisplayInitial('  alice '), 'A');
      assert.equal(getSafeDisplayInitial('ryuxy'), 'R');
      assert.equal(getSafeDisplayInitial(''), '?');
      assert.equal(getSafeDisplayInitial('   ', 'U'), 'U');
      assert.equal(getSafeDisplayInitial(undefined, 'G'), 'G');
    });
  });
});
