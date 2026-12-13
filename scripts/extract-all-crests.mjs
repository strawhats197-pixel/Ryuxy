import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const OUTPUT_SIZE = 1080;
const PADDING_RATIO = 0.04; // 4% symmetric breathing room around outermost points

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Remove subtle bottom-right corner Gemini sparkle watermark cleanly without clipping inner glow.
 */
function clearWatermarkArea(rgba, width, height) {
  const startX = Math.floor(width * 0.905);
  const startY = Math.floor(height * 0.905);
  for (let y = startY; y < height; y++) {
    for (let x = startX; x < width; x++) {
      const idx = (y * width + x) * 4;
      rgba[idx] = 0;
      rgba[idx + 1] = 0;
      rgba[idx + 2] = 0;
      rgba[idx + 3] = 0;
    }
  }
}

function detectBackgroundMode(rgba, width, height, hasAlpha, preferredMode) {
  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4,
  ];

  if (hasAlpha && corners.every((idx) => rgba[idx + 3] <= 8)) {
    return 'alpha';
  }

  const sampleCorners = corners.slice(0, 3);
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (const idx of sampleCorners) {
    rSum += rgba[idx];
    gSum += rgba[idx + 1];
    bSum += rgba[idx + 2];
  }
  const rAvg = rSum / sampleCorners.length;
  const gAvg = gSum / sampleCorners.length;
  const bAvg = bSum / sampleCorners.length;

  if (preferredMode === 'blue' && bAvg > 95 && bAvg > rAvg * 1.3 && bAvg > gAvg * 1.3) return 'blue';
  if (preferredMode === 'red' && rAvg > 95 && rAvg > gAvg * 1.3 && rAvg > bAvg * 1.3) return 'red';
  if (preferredMode === 'green' && gAvg > 95 && gAvg > rAvg * 1.3 && gAvg > bAvg * 1.3) return 'green';
  if (preferredMode === 'black' && Math.max(rAvg, gAvg, bAvg) <= 36) return 'black';

  if (bAvg > 95 && bAvg > rAvg * 1.3 && bAvg > gAvg * 1.3) return 'blue';
  if (rAvg > 95 && rAvg > gAvg * 1.3 && rAvg > bAvg * 1.3) return 'red';
  if (gAvg > 95 && gAvg > rAvg * 1.3 && gAvg > bAvg * 1.3) return 'green';
  if (Math.max(rAvg, gAvg, bAvg) <= 36) return 'black';

  return preferredMode || 'black';
}

/**
 * Border-connected flood-fill background removal for black (#000000) background emblems.
 * Protects dark interior artwork (e.g., Eclipse central black hole, Monarch obsidian armor)
 * while cleanly feathering exterior anti-aliased edges.
 */
function applyBlackFloodFillExtraction(rgba, width, height) {
  clearWatermarkArea(rgba, width, height);

  const total = width * height;
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isDarkBg = (p) => {
    const idx = p * 4;
    if (rgba[idx + 3] <= 8) return true;
    const lum = Math.max(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
    return lum <= 26;
  };

  const enqueueIfBg = (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const p = y * width + x;
    if (bgMask[p] || !isDarkBg(p)) return;
    bgMask[p] = 1;
    queue[tail++] = p;
  };

  for (let x = 0; x < width; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(width - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;
    enqueueIfBg(x - 1, y);
    enqueueIfBg(x + 1, y);
    enqueueIfBg(x, y - 1);
    enqueueIfBg(x, y + 1);
  }

  for (let p = 0; p < total; p++) {
    if (bgMask[p]) {
      const idx = p * 4;
      rgba[idx] = 0;
      rgba[idx + 1] = 0;
      rgba[idx + 2] = 0;
      rgba[idx + 3] = 0;
    }
  }

  const fringeDist = new Uint8Array(total);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (bgMask[p]) continue;
      if (bgMask[p - 1] || bgMask[p + 1] || bgMask[p - width] || bgMask[p + width]) {
        fringeDist[p] = 1;
      }
    }
  }
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (bgMask[p] || fringeDist[p]) continue;
      if (
        fringeDist[p - 1] === 1 ||
        fringeDist[p + 1] === 1 ||
        fringeDist[p - width] === 1 ||
        fringeDist[p + width] === 1
      ) {
        fringeDist[p] = 2;
      }
    }
  }

  for (let p = 0; p < total; p++) {
    const d = fringeDist[p];
    if (!d) continue;
    const idx = p * 4;
    const lum = Math.max(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
    if (lum >= 76) continue;
    const alphaFloat = smoothstep(14, 76, lum) * (d === 1 ? 0.85 : 1);
    if (alphaFloat <= 0.04) {
      rgba[idx] = 0;
      rgba[idx + 1] = 0;
      rgba[idx + 2] = 0;
      rgba[idx + 3] = 0;
    } else {
      const boost = Math.max(alphaFloat, 0.25);
      rgba[idx] = clampByte(rgba[idx] / boost);
      rgba[idx + 1] = clampByte(rgba[idx + 1] / boost);
      rgba[idx + 2] = clampByte(rgba[idx + 2] / boost);
      rgba[idx + 3] = clampByte(alphaFloat * 255);
    }
  }
}

/**
 * High-precision chroma-key + anti-aliased edge feathering + radial halo falloff + boundary spill decontamination.
 * Modes:
 *  - 'green' (#00FF00): Transcendent
 *  - 'red'   (#FF0000): Sentinel
 *  - 'blue'  (#0000FF): Monarch
 *  - 'black' (#000000): Celestial, Eclipse, Nova, Flame, Ember, Spark
 */
function applyChromaKeyExtraction(rgba, width, height, mode) {
  if (mode === 'alpha') {
    clearWatermarkArea(rgba, width, height);
    return;
  }
  if (mode === 'black') {
    applyBlackFloodFillExtraction(rgba, width, height);
    return;
  }

  clearWatermarkArea(rgba, width, height);

  const wmX = Math.floor(width * 0.905);
  const wmY = Math.floor(height * 0.905);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x >= wmX && y >= wmY) continue;

      const idx = (y * width + x) * 4;
      let r = rgba[idx];
      let g = rgba[idx + 1];
      let b = rgba[idx + 2];

      const key = mode === 'green' ? g : mode === 'red' ? r : b;
      const other1 = mode === 'green' ? r : mode === 'red' ? g : r;
      const other2 = mode === 'green' ? b : mode === 'red' ? b : g;
      const otherMax = Math.max(other1, other2);
      const otherMin = Math.min(other1, other2);

      // 1. Primary chroma-key screen pixels
      const isPrimaryKey = key > 86 && key > other1 * 1.28 && key > other2 * 1.28;

      // 2. Protect authentic metallic colors that sit near a key hue
      const isCoolPlatinum = mode === 'blue' && otherMin > 138 && key - otherMax < 42;
      const isWarmGoldOnRed = mode === 'red' && g > 98 && r - g < 46 && b < g * 0.86;
      const isPalePurpleHazeOnBlue =
        mode === 'blue' && key > 110 && key - otherMax >= 18 && otherMax < 142 && Math.abs(r - g) < 30;
      const isSoftFringe =
        !isPrimaryKey &&
        !isCoolPlatinum &&
        !isWarmGoldOnRed &&
        (isPalePurpleHazeOnBlue || (key > 72 && key > otherMax * 1.1));

      if (isPrimaryKey) {
        if (otherMax <= 34 || (key > 148 && otherMax / key < 0.24)) {
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
          continue;
        }

        const energyRatio = otherMax / Math.max(key, 1);
        const alphaFloat = smoothstep(0.22, 0.78, energyRatio);

        if (alphaFloat <= 0.04) {
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
          continue;
        }

        const bgScreen = Math.max(key, 244);
        if (mode === 'green') {
          r = clampByte(r / alphaFloat);
          b = clampByte(b / alphaFloat);
          const unmixedG = clampByte((g - (1 - alphaFloat) * bgScreen) / alphaFloat);
          g = Math.min(unmixedG, Math.max(r, b));
        } else if (mode === 'red') {
          g = clampByte(g / alphaFloat);
          b = clampByte(b / alphaFloat);
          const unmixedR = clampByte((r - (1 - alphaFloat) * bgScreen) / alphaFloat);
          r = Math.min(unmixedR, Math.max(g, b));
        } else {
          r = clampByte(r / alphaFloat);
          g = clampByte(g / alphaFloat);
          const unmixedB = clampByte((b - (1 - alphaFloat) * bgScreen) / alphaFloat);
          b = Math.min(unmixedB, Math.max(r, g));
        }

        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = clampByte(alphaFloat * 255);
      } else if (isSoftFringe) {
        const ratio = key / Math.max(otherMax, 1);
        const featherT = 1 - smoothstep(1.06, 1.30, ratio);
        // Smooth continuous ramp down to 0 (no artificial floor creating a circular/rectangular halo step)
        const lumBoost = smoothstep(48, 175, otherMax);
        const alphaFloat = featherT * (0.25 + 0.75 * lumBoost);

        if (alphaFloat <= 0.04) {
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
          continue;
        }

        if (mode === 'green') {
          g = Math.min(g, Math.max(r, b));
        } else if (mode === 'red') {
          r = Math.min(r, Math.max(g, b));
        } else {
          b = Math.min(b, Math.max(r, g));
        }

        rgba[idx] = clampByte(r);
        rgba[idx + 1] = clampByte(g);
        rgba[idx + 2] = clampByte(b);
        rgba[idx + 3] = clampByte(alphaFloat * 255);
      } else {
        rgba[idx + 3] = 255;
      }
    }
  }

  // Smooth radial + outer edge falloff for semi-transparent haze pixels (alpha < 215)
  // Prevents rectangular haze boxes (Monarch, Spark) & hard circular halo cutoffs (Sentinel)
  const cxMid = width / 2;
  const cyMid = height / 2;
  const maxR = Math.min(width, height) * 0.5;
  const marginPx = Math.round(Math.min(width, height) * 0.045);

  for (let y = 0; y < height; y++) {
    const edgeY = Math.min(y, height - 1 - y) / Math.max(marginPx, 1);
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3];
      if (a === 0 || a >= 218) continue;

      const edgeX = Math.min(x, width - 1 - x) / Math.max(marginPx, 1);
      const boxEdgeFactor = smoothstep(0, 1, Math.min(edgeX, edgeY));
      const radialNorm = Math.hypot(x - cxMid, y - cyMid) / maxR;
      const radialFalloff = 1 - smoothstep(0.74, 0.96, radialNorm);
      // Soft gamma compression on sub-55 atmospheric mist so dark cards see zero box veil
      const aNorm = a / 255;
      const mistSuppress = a < 75 ? smoothstep(0.03, 0.29, aNorm) * aNorm * 1.15 : aNorm;
      const finalA = Math.min(aNorm, mistSuppress) * boxEdgeFactor * radialFalloff;

      if (finalA <= 0.035) {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      } else {
        rgba[idx + 3] = clampByte(finalA * 255);
      }
    }
  }

  // Boundary spill decontamination on every semi-transparent or edge-adjacent pixel
  const alphaCopy = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    alphaCopy[i] = rgba[i * 4 + 3];
  }

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      const a = alphaCopy[p];
      if (a === 0) continue;

      let touchesZero = false;
      for (let dy = -1; dy <= 1 && !touchesZero; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (alphaCopy[(y + dy) * width + (x + dx)] <= 16) {
            touchesZero = true;
            break;
          }
        }
      }

      if (touchesZero || a < 252) {
        const idx = p * 4;
        const r = rgba[idx];
        const g = rgba[idx + 1];
        const b = rgba[idx + 2];
        if (mode === 'green' && g > Math.max(r, b)) {
          rgba[idx + 1] = Math.max(r, b);
        } else if (mode === 'red' && r > Math.max(g, b)) {
          const isWarmGold = g > 95 && r - g < 36 && b < g * 0.84;
          if (!isWarmGold) rgba[idx] = Math.max(g, b);
        } else if (mode === 'blue' && b > Math.max(r, g)) {
          const isSilver = otherMinCheck(r, g) > 145 && b - Math.max(r, g) < 28;
          if (!isSilver) rgba[idx + 2] = Math.max(r, g);
        }
      }
    }
  }
}

function otherMinCheck(a, b) {
  return Math.min(a, b);
}

/**
 * Compute horizontal & vertical symmetry center of the outer circular astrolabe ring
 * using band symmetry across central cross-sections, falling back gracefully to image midpoint.
 */
function computeAstrolabeRingCenter(rgba, width, height, minX, maxX, minY, maxY) {
  const hMids = [];
  for (const frac of [0.28, 0.36, 0.44, 0.5, 0.56, 0.64, 0.72]) {
    const y = Math.round(minY + (maxY - minY) * frac);
    if (y < 0 || y >= height) continue;
    let lx = -1;
    let rx = -1;
    for (let x = minX; x <= maxX; x++) {
      if (rgba[(y * width + x) * 4 + 3] >= 120) {
        lx = x;
        break;
      }
    }
    for (let x = maxX; x >= minX; x--) {
      if (rgba[(y * width + x) * 4 + 3] >= 120) {
        rx = x;
        break;
      }
    }
    if (lx >= 0 && rx > lx) {
      hMids.push((lx + rx) / 2);
    }
  }
  hMids.sort((a, b) => a - b);
  const cx =
    hMids.length > 0 ? hMids[Math.floor(hMids.length / 2)] : (minX + maxX) / 2;

  const vMids = [];
  for (const frac of [0.35, 0.42, 0.5, 0.58, 0.65]) {
    const x = Math.round(minX + (maxX - minX) * frac);
    if (x < 0 || x >= width) continue;
    let ty = -1;
    let by = -1;
    for (let y = minY; y <= maxY; y++) {
      if (rgba[(y * width + x) * 4 + 3] >= 120) {
        ty = y;
        break;
      }
    }
    for (let y = maxY; y >= minY; y--) {
      if (rgba[(y * width + x) * 4 + 3] >= 120) {
        by = y;
        break;
      }
    }
    if (ty >= 0 && by > ty) {
      vMids.push((ty + by) / 2);
    }
  }
  vMids.sort((a, b) => a - b);
  const bboxCy = (minY + maxY) / 2;
  const ringCy =
    vMids.length > 0 ? vMids[Math.floor(vMids.length / 2)] : bboxCy;

  const cy = Math.abs(ringCy - bboxCy) < height * 0.04 ? ringCy : bboxCy;

  return {cx, cy};
}

async function processCrest({inputRelPath, outputRelPath, mode}, outputRootDir = ROOT_DIR) {
  const inputPath = path.join(ROOT_DIR, inputRelPath);
  const outputPath = path.join(outputRootDir, outputRelPath);

  const meta = await sharp(inputPath).metadata();
  const {data, info} = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});

  const {width, height} = info;
  const rgba = Buffer.from(data);
  const resolvedMode = detectBackgroundMode(rgba, width, height, Boolean(meta.hasAlpha), mode);

  applyChromaKeyExtraction(rgba, width, height, resolvedMode);

  // Prune isolated 1-2px background dust specks
  const alphaMask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    alphaMask[i] = rgba[i * 4 + 3] > 20 ? 1 : 0;
  }
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const p = y * width + x;
      if (!alphaMask[p]) continue;
      let neighbors = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (alphaMask[(y + dy) * width + (x + dx)]) neighbors++;
        }
      }
      if (neighbors <= 1) {
        const idx = p * 4;
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      }
    }
  }

  // Tight bounding box of genuine foreground pixels
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] >= 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error(`No foreground pixels found in ${inputRelPath}`);
  }

  const {cx, cy} = computeAstrolabeRingCenter(rgba, width, height, minX, maxX, minY, maxY);

  const halfSpanX = Math.ceil(Math.max(cx - minX, maxX - cx));
  const halfSpanY = Math.ceil(Math.max(cy - minY, maxY - cy));
  const halfSquare = Math.max(halfSpanX, halfSpanY);

  const sqLeft = Math.round(cx - halfSquare);
  const sqTop = Math.round(cy - halfSquare);
  const sqSide = halfSquare * 2 + 1;

  const padLeft = Math.max(0, -sqLeft);
  const padTop = Math.max(0, -sqTop);
  const padRight = Math.max(0, sqLeft + sqSide - width);
  const padBottom = Math.max(0, sqTop + sqSide - height);

  const bufW = width + padLeft + padRight;
  const bufH = height + padTop + padBottom;
  const paddedBuf = Buffer.alloc(bufW * bufH * 4, 0);

  for (let y = 0; y < height; y++) {
    const srcStart = y * width * 4;
    const dstStart = ((y + padTop) * bufW + padLeft) * 4;
    rgba.copy(paddedBuf, dstStart, srcStart, srcStart + width * 4);
  }

  const targetInnerSize = Math.round(OUTPUT_SIZE * (1 - PADDING_RATIO * 2));
  const innerPng = await sharp(paddedBuf, {
    raw: {width: bufW, height: bufH, channels: 4},
  })
    .extract({
      left: sqLeft + padLeft,
      top: sqTop + padTop,
      width: sqSide,
      height: sqSide,
    })
    .resize(targetInnerSize, targetInnerSize, {kernel: sharp.kernel.lanczos3})
    .png()
    .toBuffer();

  const offset = Math.round((OUTPUT_SIZE - targetInnerSize) / 2);

  const outBuffer = await sharp({
    create: {
      width: OUTPUT_SIZE,
      height: OUTPUT_SIZE,
      channels: 4,
      background: {r: 0, g: 0, b: 0, alpha: 0},
    },
  })
    .composite([{input: innerPng, left: offset, top: offset}])
    .png({compressionLevel: 9, palette: false})
    .toBuffer();

  const verify = await sharp(outBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});

  const tlA = verify.data[3];
  const trA = verify.data[(verify.info.width - 1) * 4 + 3];
  const blA = verify.data[((verify.info.height - 1) * verify.info.width) * 4 + 3];
  const brA =
    verify.data[((verify.info.height - 1) * verify.info.width + (verify.info.width - 1)) * 4 + 3];

  if (tlA !== 0 || trA !== 0 || blA !== 0 || brA !== 0) {
    throw new Error(
      `Refusing to write ${outputRelPath}: opaque corner pixel(s) detected (tl=${tlA}, tr=${trA}, bl=${blA}, br=${brA})`
    );
  }

  await fs.mkdir(path.dirname(outputPath), {recursive: true});
  await fs.writeFile(outputPath, outBuffer);

  console.log(`Extracted ${outputRelPath} (${resolvedMode}) ->`, {
    srcSize: `${width}x${height}`,
    bounds: {minX, minY, maxX, maxY},
    ringCenter: {cx: Number(cx.toFixed(1)), cy: Number(cy.toFixed(1))},
    squareCropSide: sqSide,
    outCanvas: `${OUTPUT_SIZE}x${OUTPUT_SIZE}`,
    cornerAlphas: {tlA, trA, blA, brA},
  });
}

const JOBS = [
  {inputRelPath: 'public/assets/aistudio/monarch_4baef7f0.png', outputRelPath: 'public/crests/monarch.png', mode: 'blue'},
  {inputRelPath: 'public/assets/aistudio/sentinel_f84c98e1.png', outputRelPath: 'public/crests/sentinel.png', mode: 'red'},
  {inputRelPath: 'public/assets/aistudio/transcendent_2af9498b.png', outputRelPath: 'public/crests/transcendent.png', mode: 'green'},
  {inputRelPath: 'public/assets/aistudio/celestial_d9284591.png', outputRelPath: 'public/crests/celestial.png', mode: 'black'},
  {inputRelPath: 'public/assets/aistudio/eclipse_0e9fa677.png', outputRelPath: 'public/crests/eclipse.png', mode: 'black'},
  {inputRelPath: 'public/assets/aistudio/nova_65973b1f.png', outputRelPath: 'public/crests/nova.png', mode: 'black'},
  {inputRelPath: 'public/assets/aistudio/flame_c0a62026.png', outputRelPath: 'public/crests/flame.png', mode: 'black'},
  {inputRelPath: 'public/assets/aistudio/ember_ba337be0.png', outputRelPath: 'public/crests/ember.png', mode: 'black'},
  {inputRelPath: 'public/assets/aistudio/spark_6de5665b.png', outputRelPath: 'public/crests/spark.png', mode: 'black'},
];

let outDirOverride = ROOT_DIR;
for (const arg of process.argv.slice(2)) {
  if (arg.startsWith('--out-dir=')) {
    outDirOverride = path.resolve(arg.slice('--out-dir='.length));
  }
}

for (const job of JOBS) {
  await processCrest(job, outDirOverride);
}
