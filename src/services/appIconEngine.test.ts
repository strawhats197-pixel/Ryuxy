import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_ICON_ARTWORK,
  BESPOKE_SQUIRCLE_ICONS,
  computeCssCropScale,
  computeSquircleCropRect,
  getAppIconArtwork,
} from './appIconEngine';

test('maps all 13 bespoke anime-eye squircle icons to their matching Season, Rank, and Role IDs', () => {
  assert.equal(BESPOKE_SQUIRCLE_ICONS.sakura, '/assets/aistudio/spring_c6a8baa5.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.summer, '/assets/aistudio/summer_d0d103a6.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.fall, '/assets/aistudio/fall_dc5ac3c5.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.winter, '/assets/aistudio/winter_0b6aa1f8.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.spark, '/assets/aistudio/spark_app_852697ae.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.ember, '/assets/aistudio/ember_app__8def4fdb.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.flame, '/assets/aistudio/flame_app_e4e8941b.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.nova, '/assets/aistudio/nova_app_80b69a10.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.eclipse, '/assets/aistudio/eclipse_app_d3d1e99c.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.celestial, '/assets/aistudio/celestial_app_ebdfb983.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.transcendent, '/assets/aistudio/transcended_app_b40370d8.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.monarch, '/assets/aistudio/monarch_app_fe6f8d0b.png');
  assert.equal(BESPOKE_SQUIRCLE_ICONS.sentinel, '/assets/aistudio/Sentinel_app_1acd020b.png');

  const allCustomIds = [
    'sakura',
    'summer',
    'fall',
    'winter',
    'spark',
    'ember',
    'flame',
    'nova',
    'eclipse',
    'celestial',
    'transcendent',
    'monarch',
    'sentinel',
  ] as const;

  for (const id of allCustomIds) {
    const spec = getAppIconArtwork(id);
    assert.equal(spec.kind, 'bespoke-squircle', `variant ${id} must be bespoke-squircle`);
    assert.ok(spec.defaultInsetRatio >= 0.095 && spec.defaultInsetRatio <= 0.17);
  }
});

test('every icon variant maps to real artwork with no generic flat-font R fallback', () => {
  assert.equal(APP_ICON_ARTWORK.default.src, '/pwa-512x512.png');
  for (const [id, spec] of Object.entries(APP_ICON_ARTWORK)) {
    assert.ok(spec.src.startsWith('/'), `variant ${id} must reference a real image path`);
    assert.ok(
      spec.kind === 'bespoke-squircle' || spec.kind === 'official-emblem',
      `variant ${id} must use bespoke-squircle or official-emblem artwork`
    );
  }
});

test('computeSquircleCropRect trims ~15% black border and ignores bottom-right corner star watermark', () => {
  const size = 200;
  const rgba = new Uint8ClampedArray(size * size * 4);
  // Fill entire image with pure opaque black background
  for (let i = 0; i < size * size; i++) {
    rgba[i * 4 + 3] = 255;
  }

  // Draw bright metallic squircle bezel occupying 14%..86% (pixels 28..171)
  for (let y = 28; y <= 171; y++) {
    for (let x = 28; x <= 171; x++) {
      const idx = (y * size + x) * 4;
      rgba[idx] = 220;
      rgba[idx + 1] = 190;
      rgba[idx + 2] = 130;
    }
  }

  // Place bright watermark star in bottom-right corner (pixels 184..195)
  for (let y = 184; y <= 195; y++) {
    for (let x = 184; x <= 195; x++) {
      const idx = (y * size + x) * 4;
      rgba[idx] = 180;
      rgba[idx + 1] = 180;
      rgba[idx + 2] = 180;
    }
  }

  const rect = computeSquircleCropRect(rgba, size, size);
  // Should crop snugly inside the 28..171 bezel and stay well clear of the 184..195 corner star
  assert.ok(rect.sx >= 28 && rect.sx <= 33, `expected sx in 28..33, got ${rect.sx}`);
  assert.ok(rect.sy >= 28 && rect.sy <= 33, `expected sy in 28..33, got ${rect.sy}`);
  assert.ok(rect.sx + rect.sw <= 172, `crop right edge ${rect.sx + rect.sw} must exclude bottom-right star`);
  assert.ok(rect.sy + rect.sh <= 172, `crop bottom edge ${rect.sy + rect.sh} must exclude bottom-right star`);
  assert.equal(rect.sw, rect.sh, 'cropped squircle must remain square');
});

test('computeSquircleCropRect falls back to ~15.5% inset when image has no detectable dark border', () => {
  const size = 100;
  const rgba = new Uint8ClampedArray(size * size * 4);
  rgba.fill(255); // completely bright frame
  const rect = computeSquircleCropRect(rgba, size, size, {fallbackInsetRatio: 0.16});
  assert.equal(rect.sx, 16);
  assert.equal(rect.sy, 16);
  assert.equal(rect.sw, 68);
  assert.equal(rect.sh, 68);
});

test('computeCssCropScale converts ~15% border inset to an exact edge-filling zoom', () => {
  assert.equal(computeCssCropScale(0), 1);
  const scale15 = computeCssCropScale(0.15);
  assert.ok(scale15 > 1.42 && scale15 < 1.44, `expected ~1.4286, got ${scale15}`);
});
