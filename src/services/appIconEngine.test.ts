import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_ICON_ARTWORK,
  FULL_BLEED_DRAGON_ICONS,
  computeCssCropScale,
  detectSquircleCropBounds,
  getAppIconArtwork,
} from './appIconEngine';
import {ANDROID_APP_ICON_VARIANTS} from './dynamicAppIcon';

test('All 12 minimalist dragon app icons exist on disk (ryuxy_icon_01..12) and no leftover seasonal PNGs remain', () => {
  assert.equal(ANDROID_APP_ICON_VARIANTS.length, 12);
  assert.equal(FULL_BLEED_DRAGON_ICONS.length, 12);
  for (let i = 0; i < 12; i += 1) {
    const num = String(i + 1).padStart(2, '0');
    const id = `ryuxy_${num}` as const;
    const spec = getAppIconArtwork(id as any);
    assert.equal(spec.id, id);
    assert.equal(spec.src, `/app-icons/ryuxy_icon_${num}.png`);
    assert.equal(spec.kind, 'full-bleed-dragon');
    assert.equal(spec.defaultInsetRatio, 0);
    const diskPath = path.resolve(process.cwd(), 'public', spec.src.slice(1));
    assert.ok(fs.existsSync(diskPath), `Missing icon asset on disk: ${diskPath}`);
  }

  for (const leftover of ['spring.png', 'summer.png', 'autumn.png', 'winter.png', 'default.png', 'monarch.png']) {
    const leftoverPath = path.resolve(process.cwd(), 'public/app-icons', leftover);
    assert.equal(fs.existsSync(leftoverPath), false, `Leftover old icon should be removed: ${leftover}`);
  }

  assert.equal(APP_ICON_ARTWORK.ryuxy_01.src, '/app-icons/ryuxy_icon_01.png');
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/pwa-512x512.png')));
  assert.ok(fs.existsSync(path.resolve(process.cwd(), 'public/pwa-maskable-512x512.png')));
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

test('computeCssCropScale zooms proportionally to insetRatio', () => {
  assert.equal(computeCssCropScale(0), 1);
  assert.ok(computeCssCropScale(0.145) > 1.38 && computeCssCropScale(0.145) < 1.44);
});
