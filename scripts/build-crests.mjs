import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const OUTPUT_SIZE = 512;
const SOLID_TARGET_RATIO = 0.83; // Solid emblem core occupies ~83% of 1:1 canvas (~8.5% safety margin each side)
const OUTER_MAX_RATIO = 0.94; // Outer soft spires/aura never exceed 94% so edges never clip
const MAX_OUTPUT_BYTES = 120 * 1024;

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function detectBackgroundMode(data, width, height, hasAlpha, preferredMode) {
  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4,
  ];

  if (hasAlpha && corners.every((idx) => data[idx + 3] <= 8)) {
    return 'alpha';
  }

  // Inspect top-left, top-right, bottom-left corners (bottom-right can contain a corner sparkle)
  const sampleCorners = corners.slice(0, 3);
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  for (const idx of sampleCorners) {
    rSum += data[idx];
    gSum += data[idx + 1];
    bSum += data[idx + 2];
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

function clearWatermarkAndLowAlpha(data, width, height) {
  const wmStartX = Math.floor(width * 0.88);
  const wmStartY = Math.floor(height * 0.88);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      if ((x >= wmStartX && y >= wmStartY) || data[idx + 3] <= 8) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
  }
}

function applyBlackFloodFillExtraction(data, width, height) {
  clearWatermarkAndLowAlpha(data, width, height);

  const total = width * height;
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isDarkBg = (p) => {
    const idx = p * 4;
    if (data[idx + 3] <= 8) return true;
    const lum = Math.max(data[idx], data[idx + 1], data[idx + 2]);
    return lum <= 26;
  };

  const enqueueIfBg = (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const p = y * width + x;
    if (bgMask[p] || !isDarkBg(p)) return;
    bgMask[p] = 1;
    queue[tail++] = p;
  };

  for (let x = 0; x < width; x += 1) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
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

  for (let p = 0; p < total; p += 1) {
    if (bgMask[p]) {
      const idx = p * 4;
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
    }
  }

  // Soft 2px border-fringe feathering on pixels adjacent to the exterior flood-fill (protects dark interior fills)
  const fringeDist = new Uint8Array(total);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const p = y * width + x;
      if (bgMask[p]) continue;
      if (bgMask[p - 1] || bgMask[p + 1] || bgMask[p - width] || bgMask[p + width]) {
        fringeDist[p] = 1;
      }
    }
  }
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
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

  for (let p = 0; p < total; p += 1) {
    const d = fringeDist[p];
    if (!d) continue;
    const idx = p * 4;
    const lum = Math.max(data[idx], data[idx + 1], data[idx + 2]);
    if (lum >= 76) continue;
    const alphaFloat = smoothstep(14, 76, lum) * (d === 1 ? 0.85 : 1);
    if (alphaFloat <= 0.04) {
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
    } else {
      const boost = Math.max(alphaFloat, 0.25);
      data[idx] = clampByte(data[idx] / boost);
      data[idx + 1] = clampByte(data[idx + 1] / boost);
      data[idx + 2] = clampByte(data[idx + 2] / boost);
      data[idx + 3] = clampByte(alphaFloat * 255);
    }
  }
}

function applyChromaKeyExtraction(rgba, width, height, mode) {
  clearWatermarkAndLowAlpha(rgba, width, height);

  const wmStartX = Math.floor(width * 0.88);
  const wmStartY = Math.floor(height * 0.88);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x >= wmStartX && y >= wmStartY) continue;

      const idx = (y * width + x) * 4;
      let r = rgba[idx];
      let g = rgba[idx + 1];
      let b = rgba[idx + 2];

      const key = mode === 'green' ? g : mode === 'red' ? r : b;
      const other1 = mode === 'green' ? r : mode === 'red' ? g : r;
      const other2 = mode === 'green' ? b : mode === 'red' ? b : g;
      const otherMax = Math.max(other1, other2);
      const otherMin = Math.min(other1, other2);

      const isPrimaryKey = key > 86 && key > other1 * 1.28 && key > other2 * 1.28;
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
          g = Math.min(clampByte((g - (1 - alphaFloat) * bgScreen) / alphaFloat), Math.max(r, b));
        } else if (mode === 'red') {
          g = clampByte(g / alphaFloat);
          b = clampByte(b / alphaFloat);
          r = Math.min(clampByte((r - (1 - alphaFloat) * bgScreen) / alphaFloat), Math.max(g, b));
        } else {
          r = clampByte(r / alphaFloat);
          g = clampByte(g / alphaFloat);
          b = Math.min(clampByte((b - (1 - alphaFloat) * bgScreen) / alphaFloat), Math.max(r, g));
        }

        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = clampByte(alphaFloat * 255);
      } else if (isSoftFringe) {
        const ratio = key / Math.max(otherMax, 1);
        const featherT = 1 - smoothstep(1.06, 1.3, ratio);
        const lumBoost = smoothstep(48, 175, otherMax);
        const alphaFloat = featherT * (0.25 + 0.75 * lumBoost);

        if (alphaFloat <= 0.04) {
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
          continue;
        }

        if (mode === 'green') g = Math.min(g, Math.max(r, b));
        else if (mode === 'red') r = Math.min(r, Math.max(g, b));
        else b = Math.min(b, Math.max(r, g));

        rgba[idx] = clampByte(r);
        rgba[idx + 1] = clampByte(g);
        rgba[idx + 2] = clampByte(b);
        rgba[idx + 3] = clampByte(alphaFloat * 255);
      } else {
        rgba[idx + 3] = 255;
      }
    }
  }
}

function pruneIsolatedDustSpecks(data, width, height) {
  const alphaMask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    alphaMask[i] = data[i * 4 + 3] > 20 ? 1 : 0;
  }
  for (let y = 2; y < height - 2; y += 1) {
    for (let x = 2; x < width - 2; x += 1) {
      const p = y * width + x;
      if (!alphaMask[p]) continue;
      let neighbors = 0;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          if (alphaMask[(y + dy) * width + (x + dx)]) neighbors += 1;
        }
      }
      if (neighbors <= 1) {
        const idx = p * 4;
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
  }
}

async function normalizeEmblemAsset({inputRelPath, outputRelPath, mode: preferredMode}, outputRootDir = ROOT_DIR) {
  const inputPath = path.join(ROOT_DIR, inputRelPath);
  const outputPath = path.join(outputRootDir, outputRelPath);

  const meta = await sharp(inputPath).metadata();
  const {data, info} = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});

  const {width, height} = info;
  const resolvedMode = detectBackgroundMode(data, width, height, Boolean(meta.hasAlpha), preferredMode);

  if (resolvedMode === 'alpha') {
    clearWatermarkAndLowAlpha(data, width, height);
  } else if (resolvedMode === 'blue' || resolvedMode === 'red' || resolvedMode === 'green') {
    applyChromaKeyExtraction(data, width, height, resolvedMode);
  } else {
    applyBlackFloodFillExtraction(data, width, height);
  }

  pruneIsolatedDustSpecks(data, width, height);

  let aMinX = width;
  let aMaxX = -1;
  let aMinY = height;
  let aMaxY = -1;

  let sMinX = width;
  let sMaxX = -1;
  let sMinY = height;
  let sMaxY = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 8) {
        if (x < aMinX) aMinX = x;
        if (x > aMaxX) aMaxX = x;
        if (y < aMinY) aMinY = y;
        if (y > aMaxY) aMaxY = y;
      }
      if (a >= 140) {
        if (x < sMinX) sMinX = x;
        if (x > sMaxX) sMaxX = x;
        if (y < sMinY) sMinY = y;
        if (y > sMaxY) sMaxY = y;
      }
    }
  }

  if (aMaxX < aMinX || aMaxY < aMinY) {
    throw new Error(`No non-transparent pixels found in ${inputRelPath}`);
  }
  if (sMaxX < sMinX || sMaxY < sMinY) {
    sMinX = aMinX;
    sMaxX = aMaxX;
    sMinY = aMinY;
    sMaxY = aMaxY;
  }

  const outerW = aMaxX - aMinX + 1;
  const outerH = aMaxY - aMinY + 1;
  const solidW = sMaxX - sMinX + 1;
  const solidH = sMaxY - sMinY + 1;

  const solidCx = (sMinX + sMaxX) / 2;
  const solidCy = (sMinY + sMaxY) / 2;

  const desiredScale = (OUTPUT_SIZE * SOLID_TARGET_RATIO) / Math.max(solidW, solidH);
  const maxSafeScale = (OUTPUT_SIZE * OUTER_MAX_RATIO) / Math.max(outerW, outerH);
  const scale = Math.min(desiredScale, maxSafeScale);

  const fitW = Math.max(1, Math.round(outerW * scale));
  const fitH = Math.max(1, Math.round(outerH * scale));

  const solidOffsetInCropX = (solidCx - aMinX) * scale;
  const solidOffsetInCropY = (solidCy - aMinY) * scale;
  const minMargin = Math.round((OUTPUT_SIZE * (1 - OUTER_MAX_RATIO)) / 2);

  let left = Math.round(OUTPUT_SIZE / 2 - solidOffsetInCropX);
  let top = Math.round(OUTPUT_SIZE / 2 - solidOffsetInCropY);
  left = Math.max(minMargin, Math.min(OUTPUT_SIZE - minMargin - fitW, left));
  top = Math.max(minMargin, Math.min(OUTPUT_SIZE - minMargin - fitH, top));

  const trimmedBuf = await sharp(data, {raw: {width, height, channels: 4}})
    .extract({left: aMinX, top: aMinY, width: outerW, height: outerH})
    .resize(fitW, fitH, {kernel: sharp.kernel.lanczos3})
    .png()
    .toBuffer();

  const canvasPipeline = sharp({
    create: {
      width: OUTPUT_SIZE,
      height: OUTPUT_SIZE,
      channels: 4,
      background: {r: 0, g: 0, b: 0, alpha: 0},
    },
  }).composite([{input: trimmedBuf, left, top}]);

  let finalBuffer = null;
  for (const preset of [
    {palette: true, quality: 95, colours: 256, effort: 10, compressionLevel: 9},
    {palette: true, quality: 88, colours: 224, effort: 10, compressionLevel: 9},
    {palette: true, quality: 80, colours: 192, effort: 10, compressionLevel: 9},
  ]) {
    const candidate = await canvasPipeline.clone().png(preset).toBuffer();
    finalBuffer = candidate;
    if (candidate.length <= MAX_OUTPUT_BYTES) {
      break;
    }
  }

  // Assert full corner transparency BEFORE writing any output file
  const verify = await sharp(finalBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});
  const tlAlpha = verify.data[3];
  const trAlpha = verify.data[(verify.info.width - 1) * 4 + 3];
  const blAlpha = verify.data[(verify.info.height - 1) * verify.info.width * 4 + 3];
  const brAlpha =
    verify.data[((verify.info.height - 1) * verify.info.width + (verify.info.width - 1)) * 4 + 3];

  if (tlAlpha !== 0 || trAlpha !== 0 || blAlpha !== 0 || brAlpha !== 0) {
    throw new Error(
      `Refusing to write ${outputRelPath}: expected transparent corners (alpha === 0), got tl=${tlAlpha}, tr=${trAlpha}, bl=${blAlpha}, br=${brAlpha}`
    );
  }

  await fs.mkdir(path.dirname(outputPath), {recursive: true});
  await fs.writeFile(outputPath, finalBuffer);

  const centerIdx =
    (Math.floor(verify.info.height / 2) * verify.info.width + Math.floor(verify.info.width / 2)) * 4;
  console.log(`Built ${outputRelPath} (${resolvedMode}): ${verify.info.width}x${verify.info.height} (${(finalBuffer.length / 1024).toFixed(1)} KB)`, {
    fitW,
    fitH,
    left,
    top,
    cornerAlphas: {tlAlpha, trAlpha, blAlpha, brAlpha},
    centerAlpha: verify.data[centerIdx + 3],
  });
}

const JOBS = [
  {name: 'monarch', inputRelPath: 'public/assets/aistudio/monarch_4baef7f0.png', outputRelPath: 'public/crests/monarch.png', mode: 'blue'},
  {name: 'sentinel', inputRelPath: 'public/assets/aistudio/sentinel_f84c98e1.png', outputRelPath: 'public/crests/sentinel.png', mode: 'red'},
  {name: 'transcendent', inputRelPath: 'public/assets/aistudio/transcendent_2af9498b.png', outputRelPath: 'public/crests/transcendent.png', mode: 'green'},
  {name: 'celestial', inputRelPath: 'public/assets/aistudio/celestial_d9284591.png', outputRelPath: 'public/crests/celestial.png', mode: 'black'},
  {name: 'eclipse', inputRelPath: 'public/assets/aistudio/eclipse_0e9fa677.png', outputRelPath: 'public/crests/eclipse.png', mode: 'black'},
  {name: 'nova', inputRelPath: 'public/assets/aistudio/nova_65973b1f.png', outputRelPath: 'public/crests/nova.png', mode: 'black'},
  {name: 'flame', inputRelPath: 'public/assets/aistudio/flame_c0a62026.png', outputRelPath: 'public/crests/flame.png', mode: 'black'},
  {name: 'ember', inputRelPath: 'public/assets/aistudio/ember_ba337be0.png', outputRelPath: 'public/crests/ember.png', mode: 'black'},
  {name: 'spark', inputRelPath: 'public/assets/aistudio/spark_6de5665b.png', outputRelPath: 'public/crests/spark.png', mode: 'black'},
  {name: 'raphael', inputRelPath: 'public/assets/aistudio/1797004240573_1b5e9162.png', outputRelPath: 'public/assets/raphael-sigil.png', mode: 'alpha'},
];

const args = process.argv.slice(2);
let outDirOverride = ROOT_DIR;
const targetNames = [];
for (const arg of args) {
  if (arg.startsWith('--out-dir=')) {
    outDirOverride = path.resolve(arg.slice('--out-dir='.length));
  } else {
    targetNames.push(arg.toLowerCase());
  }
}

const jobsToRun = targetNames.length > 0 ? JOBS.filter((j) => targetNames.includes(j.name)) : JOBS;

for (const job of jobsToRun) {
  await normalizeEmblemAsset(job, outDirOverride);
}
