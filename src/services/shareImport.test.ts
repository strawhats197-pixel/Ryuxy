import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractSharedUrlFromText,
  isDirectImageAssetUrl,
  isPinterestPageUrl,
  normalizeIncomingWallpaperShare,
  parseIncomingShareEventDetail,
  parseWebShareTargetParams,
} from './shareImport.ts';

test('extractSharedUrlFromText extracts Pinterest short and full links from messy Android share text', () => {
  assert.equal(
    extractSharedUrlFromText('Check out this aesthetic wallpaper! https://pin.it/4abcXYZ12'),
    'https://pin.it/4abcXYZ12'
  );
  assert.equal(
    extractSharedUrlFromText('https://www.pinterest.com/pin/123456789012345678/'),
    'https://www.pinterest.com/pin/123456789012345678/'
  );
  assert.equal(extractSharedUrlFromText('no urls here'), '');
});

test('isPinterestPageUrl and isDirectImageAssetUrl distinguish pin pages from direct images', () => {
  assert.equal(isPinterestPageUrl('https://pin.it/abc123'), true);
  assert.equal(isPinterestPageUrl('https://www.pinterest.com/pin/99999/'), true);
  assert.equal(isPinterestPageUrl('https://i.pinimg.com/736x/ab/cd/ef.jpg'), false);

  assert.equal(isDirectImageAssetUrl('https://i.pinimg.com/736x/ab/cd/ef.jpg'), true);
  assert.equal(isDirectImageAssetUrl('https://pin.it/abc123'), false);
  assert.equal(isDirectImageAssetUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
});

test('normalizeIncomingWallpaperShare configures Pinterest URL for /api/link-preview resolution and preserves direct images', () => {
  const pinShare = normalizeIncomingWallpaperShare({
    id: 'share_1',
    title: 'Gojo Minimalist Pin',
    text: 'Check this out https://pin.it/7xyZ123',
  });
  assert.ok(pinShare);
  assert.equal(pinShare.sourceUrl, 'https://pin.it/7xyZ123');
  assert.equal(pinShare.needsPreviewResolve, true);
  assert.equal(pinShare.directImageUrl, '');
  assert.equal(pinShare.category, 'aesthetic');
  assert.equal(pinShare.format, 'phone');

  const imgShare = normalizeIncomingWallpaperShare({
    id: 'share_2',
    imageDataUrl: 'data:image/jpeg;base64,AAAA',
  });
  assert.ok(imgShare);
  assert.equal(imgShare.directImageUrl, 'data:image/jpeg;base64,AAAA');
  assert.equal(imgShare.needsPreviewResolve, false);
});

test('parseIncomingShareEventDetail parses { type, value } JSON strings and rejects unsafe protocols', () => {
  const fromJson = parseIncomingShareEventDetail(
    JSON.stringify({
      id: 'android_999',
      type: 'url',
      value: 'https://www.pinterest.com/pin/555123456/',
      title: 'Toji Poster',
    })
  );
  assert.ok(fromJson);
  const normalizedUrl = normalizeIncomingWallpaperShare(fromJson);
  assert.ok(normalizedUrl);
  assert.equal(normalizedUrl.sourceUrl, 'https://www.pinterest.com/pin/555123456/');
  assert.equal(normalizedUrl.needsPreviewResolve, true);

  const imgObj = parseIncomingShareEventDetail({
    type: 'image',
    value: 'data:image/png;base64,iVBORw0KGgo=',
  });
  assert.ok(imgObj);
  const normalizedImg = normalizeIncomingWallpaperShare(imgObj);
  assert.ok(normalizedImg);
  assert.equal(normalizedImg.directImageUrl, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(normalizedImg.needsPreviewResolve, false);

  assert.equal(
    parseIncomingShareEventDetail({type: 'url', value: 'javascript:alert(1)'}),
    null
  );
});

test('parseWebShareTargetParams reads Web Share Target GET parameters cleanly', () => {
  const parsed = parseWebShareTargetParams(
    '?share-target=1&title=Sukuna%20Pin&text=https%3A%2F%2Fpin.it%2Ftest123'
  );
  assert.ok(parsed);
  assert.equal(parsed.title, 'Sukuna Pin');
  assert.equal(parsed.url, 'https://pin.it/test123');
  assert.equal(parseWebShareTargetParams('?tab=explore'), null);
});
