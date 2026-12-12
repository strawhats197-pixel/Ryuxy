import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeTightCropPlacement,
  RAPHAEL_LOGO_SRC,
  processRaphaelLogoBuffer,
  resolveRaphaelVisualState,
} from './raphaelLogoEngine';

test('RAPHAEL_LOGO_SRC points to the attached local Raphael crest asset', () => {
  assert.equal(RAPHAEL_LOGO_SRC, '/assets/aistudio/1797004240573_1b5e9162.png');
});

test('processRaphaelLogoBuffer erases bottom-right watermark star and strips #000000 black background', () => {
  const w = 100;
  const h = 100;
  const data = new Uint8ClampedArray(w * h * 4);

  // Fill entire image with opaque pure black (#000000, alpha=255)
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = 0;
    data[i * 4 + 1] = 0;
    data[i * 4 + 2] = 0;
    data[i * 4 + 3] = 255;
  }

  // Paint centered golden emblem (30..69, 20..79)
  for (let y = 20; y < 80; y++) {
    for (let x = 30; x < 70; x++) {
      const o = (y * w + x) * 4;
      data[o] = 243;
      data[o + 1] = 223;
      data[o + 2] = 162;
      data[o + 3] = 255;
    }
  }

  // Paint interior dark accent enclosed inside the gold emblem (45..54, 45..54) — must NOT be stripped!
  for (let y = 45; y < 55; y++) {
    for (let x = 45; x < 55; x++) {
      const o = (y * w + x) * 4;
      data[o] = 10;
      data[o + 1] = 20;
      data[o + 2] = 18;
      data[o + 3] = 255;
    }
  }

  // Paint bottom-right watermark star at (90..96, 90..96) — MUST be erased!
  for (let y = 90; y <= 96; y++) {
    for (let x = 90; x <= 96; x++) {
      const o = (y * w + x) * 4;
      data[o] = 220;
      data[o + 1] = 220;
      data[o + 2] = 220;
      data[o + 3] = 255;
    }
  }

  const bounds = processRaphaelLogoBuffer(data, w, h);

  assert.equal(bounds.hasContent, true);
  assert.ok(bounds.watermarkPixelsCleared >= 49, 'Expected bottom-right watermark pixels to be cleared');
  // Corners must be 100% transparent
  assert.equal(data[3], 0, 'Top-left black corner should be transparent');
  assert.equal(data[(93 * w + 93) * 4 + 3], 0, 'Bottom-right watermark star should be erased');
  // Emblem gold core and interior enclosed dark shadow must remain 100% opaque
  assert.equal(data[(35 * w + 50) * 4 + 3], 255, 'Gold emblem pixels should stay opaque');
  assert.equal(data[(50 * w + 50) * 4 + 3], 255, 'Interior enclosed shadow should stay opaque');
  // Tight bbox should match emblem (30..69, 20..79) and exclude erased watermark
  assert.equal(bounds.minX, 30);
  assert.equal(bounds.maxX, 69);
  assert.equal(bounds.minY, 20);
  assert.equal(bounds.maxY, 79);
});

test('resolveRaphaelVisualState enforces state transitions across greeting, thinking, loading, and idle', () => {
  assert.equal(
    resolveRaphaelVisualState({
      isGreeting: false,
      isBooting: false,
      isThinking: false,
      isToolOrAudioLoading: false,
      isListeningVoice: false,
    }),
    'idle'
  );

  assert.equal(
    resolveRaphaelVisualState({
      isGreeting: true,
      isBooting: false,
      isThinking: false,
      isToolOrAudioLoading: false,
      isListeningVoice: false,
    }),
    'greeting'
  );

  assert.equal(
    resolveRaphaelVisualState({
      isGreeting: true,
      isBooting: false,
      isThinking: true,
      isToolOrAudioLoading: false,
      isListeningVoice: false,
    }),
    'thinking'
  );

  assert.equal(
    resolveRaphaelVisualState({
      isGreeting: false,
      isBooting: false,
      isThinking: true,
      isToolOrAudioLoading: true,
      isListeningVoice: false,
    }),
    'loading'
  );

  assert.equal(
    resolveRaphaelVisualState({
      isGreeting: true,
      isBooting: true,
      isThinking: false,
      isToolOrAudioLoading: false,
      isListeningVoice: false,
    }),
    'loading'
  );

  assert.equal(
    resolveRaphaelVisualState({
      isGreeting: false,
      isBooting: false,
      isThinking: false,
      isToolOrAudioLoading: false,
      isListeningVoice: true,
    }),
    'loading'
  );
});

test('computeTightCropPlacement crops tightly edge-to-edge filling 100% of the output frame', () => {
  const placement = computeTightCropPlacement(
    {minX: 52, minY: 18, maxX: 580, maxY: 622, hasContent: true},
    640,
    512
  );
  assert.equal(placement.sx, 52);
  assert.equal(placement.sy, 18);
  assert.equal(placement.sw, 529);
  assert.equal(placement.sh, 605);
  assert.equal(Math.round(Math.max(placement.dw, placement.dh)), 512);
  assert.equal(Math.round(placement.dy), 0);
});
