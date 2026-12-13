import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_ICON_ARTWORK,
  BESPOKE_SQUIRCLE_ICONS,
  computeCssCropScale,
  detectSquircleCropBounds,
  getAppIconArtwork,
} from './appIconEngine';
import {ANDROID_APP_ICON_VARIANTS} from './dynamicAppIcon';

test('Every App Icon Studio variant maps to a valid asset on disk (5 total: default + 4 seasons)', () => {
  assert.equal(ANDROID_APP_ICON_VARIANTS.length, 5);
  for (const variant of ANDROID_APP_ICON_VARIANTS) {
    const spec = getAppIconArtwork(variant.id);
    assert.ok(spec, `Missing artwork spec for ${variant.id}`);
    assert.equal(spec.id, variant.id);
    assert.ok(spec.src.startsWith('/'), `Artwork src must be root-relative for ${variant.id}`);
    const diskPath = path.resolve(process.cwd(), 'public', spec.src.slice(1));
    assert.ok(fs.existsSync(diskPath), `Artwork file missing on disk for ${variant.id}: ${diskPath}`);
  }
});

test('Official default uses untouched pwa-512x512.png and 4 seasonal editions use bespoke squircles', () => {
  assert.equal(APP_ICON_ARTWORK.default.kind, 'official-emblem');
  assert.equal(APP_ICON_ARTWORK.default.src, '/pwa-512x512.png');

  assert.deepEqual([...BESPOKE_SQUIRCLE_ICONS], ['sakura', 'summer', 'fall', 'winter']);
  for (const id of BESPOKE_SQUIRCLE_ICONS) {
    const spec = getAppIconArtwork(id);
    assert.equal(spec.kind, 'bespoke-squircle');
    assert.equal(spec.defaultInsetRatio, 0);
  }
});

test('detectSquircleCropBounds crops out uniform studio backdrop and trims dark border', () => {
  const size = 100;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    rgba[i * 4] = 8;
    rgba[i * 4 + 1] = 10;
    rgba[i * 4 + 2] = 14;
    rgba[i * 4 + 3] = 255;
  }
  for (let y = 15; y < 85; y += 1) {
    for (let x = 15; x < 85; x += 1) {
      const idx = (y * size + x) * 4;
      rgba[idx] = 240;
      rgba[idx + 1] = 180;
      rgba[idx + 2] = 40;
      rgba[idx + 3] = 255;
    }
  }

  const bounds = detectSquircleCropBounds(rgba, size, size);
  assert.ok(bounds.sx >= 15 && bounds.sx <= 18, `Expected sx near 16, got ${bounds.sx}`);
  assert.ok(bounds.sy >= 15 && bounds.sy <= 18, `Expected sy near 16, got ${bounds.sy}`);
  assert.ok(bounds.sw >= 65 && bounds.sw <= 70, `Expected sw near 67, got ${bounds.sw}`);
  assert.equal(bounds.sw, bounds.sh);
});

test('detectSquircleCropBounds falls back safely when image is completely uniform', () => {
  const size = 64;
  const rgba = new Uint8ClampedArray(size * size * 4);
  rgba.fill(10);
  const bounds = detectSquircleCropBounds(rgba, size, size, {fallbackInsetRatio: 0.15});
  assert.equal(bounds.sx, Math.round(size * 0.15));
  assert.equal(bounds.sy, Math.round(size * 0.15));
  assert.equal(bounds.sw, size - Math.round(size * 0.15) * 2);
});

test('computeCssCropScale zooms proportionally to insetRatio', () => {
  assert.equal(computeCssCropScale(0), 1);
  assert.ok(computeCssCropScale(0.145) > 1.38 && computeCssCropScale(0.145) < 1.44);
  assert.ok(computeCssCropScale(0.2) > 1.6);
});
