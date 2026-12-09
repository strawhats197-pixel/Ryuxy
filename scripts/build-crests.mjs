import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const OUTPUT_SIZE = 1080;
const PADDING_RATIO = 0.065; // ~6.5% margin so outer compass tips & astrolabe rings never clip

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Wipe bottom-right Gemini watermark corner region.
 */
function clearWatermarkArea(rgba, width, height, mode) {
  const startX = Math.floor(width * 0.86);
  const startY = Math.floor(height * 0.86);
  for (let y = startY; y < height; y++) {
    for (let x = startX; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (mode === 'black') {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 255;
      } else {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      }
    }
  }
}

/**
 * Chroma-key + edge-feather + spill-decontamination extractor for:
 * - 'blue'  (#0000FF Monarch)
 * - 'red'   (#FF0000 Sentinel)
 * - 'green' (#00FF00 Transcendent)
 */
function applyChromaKeyExtraction(rgba, width, height, mode) {
  clearWatermarkArea(rgba, width, height, mode);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x >= Math.floor(width * 0.86) && y >= Math.floor(height * 0.86)) continue;

      const idx = (y * width + x) * 4;
      let r = rgba[idx];
      let g = rgba[idx + 1];
      let b = rgba[idx + 2];

      const key = mode === 'blue' ? b : mode === 'red' ? r : g;
      const c1 = mode === 'blue' ? r : mode === 'red' ? g : r;
      const c2 = mode === 'blue' ? g : mode === 'red' ? b : b;
      const otherMax = Math.max(c1, c2);

      const isPrimaryKey = key > 95 && key > c1 * 1.35 && key > c2 * 1.35;
      const isSoftFringe = key > 72 && key > otherMax * 1.12;

      if (isPrimaryKey) {
        if (otherMax <= 22 || (key > 165 && otherMax / key < 0.14)) {
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
          continue;
        }

        const energyRatio = otherMax / Math.max(key, 1);
        const alphaFloat = smoothstep(0.11, 0.78, energyRatio);

        if (alphaFloat <= 0.02) {
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
          continue;
        }

        const bgScreen = Math.max(key, 238);
        if (mode === 'blue') {
          r = clampByte(r / alphaFloat);
          g = clampByte(g / alphaFloat);
          const unmixedB = (b - (1 - alphaFloat) * bgScreen) / alphaFloat;
          const warmCap = r > g + 8 ? g * 0.88 : Math.min(r, g) * 0.98;
          b = clampByte(Math.min(unmixedB, warmCap));
        } else if (mode === 'red') {
          g = clampByte(g / alphaFloat);
          b = clampByte(b / alphaFloat);
          const unmixedR = (r - (1 - alphaFloat) * bgScreen) / alphaFloat;
          const isGold = g > 95 && unmixedR - g < 44 && b < g * 0.86;
          const capR = isGold ? g * 1.14 : Math.max(g, b) * 0.98;
          r = clampByte(Math.min(unmixedR, capR));
        } else {
          // 'green' (Transcendent: 24k Champagne Gold + Deep Sapphire Blue)
          r = clampByte(r / alphaFloat);
          b = clampByte(b / alphaFloat);
          const unmixedG = (g - (1 - alphaFloat) * bgScreen) / alphaFloat;
          const isGold = r > 100 && r >= b + 16;
          const isSapphire = b > 90 && b >= r;
          const capG = isGold ? r * 0.94 : isSapphire ? b * 1.02 : Math.max(r, b) * 0.96;
          g = clampByte(Math.min(unmixedG, capG));
        }

        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = clampByte(alphaFloat * 255);
      } else if (isSoftFringe) {
        const ratio = key / Math.max(otherMax, 1);
        const featherT = 1 - smoothstep(1.12, 1.36, ratio);
        const alphaFloat =
          mode === 'red' && otherMax < 85
            ? Math.max(0.18, featherT * 0.72)
            : Math.max(0.32, featherT);

        if (mode === 'blue') {
          const targetMaxB = r > g + 6 ? Math.round(g * 0.9) : Math.round(Math.min(r, g) * 0.99);
          b = Math.min(b, targetMaxB);
          rgba[idx + 3] = clampByte(alphaFloat * (otherMax < 36 ? 225 : 255));
        } else if (mode === 'red') {
          const isWarmGold = g > 100 && r - g < 42 && b < g * 0.84;
          const maxAllowR = isWarmGold ? Math.round(g * 1.16) : Math.round(Math.max(g, b) * 0.98);
          r = Math.min(r, maxAllowR);
          rgba[idx + 3] = clampByte(alphaFloat * 255);
        } else {
          const isWarmGold = r > 100 && r >= b + 14;
          const isSapphire = b > 85 && b >= r;
          const maxAllowG = isWarmGold
            ? Math.round(r * 0.94)
            : isSapphire
            ? Math.round(b * 1.02)
            : Math.round(Math.max(r, b) * 0.96);
          g = Math.min(g, maxAllowG);
          rgba[idx + 3] = clampByte(alphaFloat * 255);
        }

        rgba[idx] = clampByte(r);
        rgba[idx + 1] = clampByte(g);
        rgba[idx + 2] = clampByte(b);
      } else {
        // Interior opaque foreground pixel; suppress subtle edge chroma spill
        if (mode === 'blue' && b > Math.min(r, g) + 6 && otherMax > 24) {
          const capB = r > g + 8 ? Math.round(g * 0.92 + 4) : Math.round(Math.min(r, g) + 4);
          rgba[idx + 2] = clampByte(Math.min(b, capB));
        } else if (mode === 'red' && r > Math.max(g, b) + 12 && r > 45) {
          const isWarmGold = g > 95 && r - g < 46 && b < g * 0.86;
          if (!isWarmGold) {
            rgba[idx] = clampByte(Math.min(r, Math.round(Math.max(g, b) * 1.02 + 2)));
          }
        } else if (mode === 'green' && g > Math.max(r, b) + 10 && g > 42) {
          const isGold = r > 95 && r >= b + 12;
          const isSapphire = b > 85 && b >= r;
          const capG = isGold
            ? Math.round(r * 0.95 + 2)
            : isSapphire
            ? Math.round(b * 1.04 + 2)
            : Math.round(Math.max(r, b) * 0.98 + 2);
          rgba[idx + 1] = clampByte(Math.min(g, capG));
        }
        rgba[idx + 3] = 255;
      }
    }
  }
}

/**
 * Radial-disc + luminance thresholding extractor for pure #000000 black background crests.
 * - Preserves 100% of dark interior armor / cosmic starfield plates inside each emblem's main circular disc (`dist <= width * discRadiusRatio`).
 * - Outside the main circular medallion ring, converts all #000000 background & trapped wireframe pockets into smooth anti-aliased transparent alpha (`lum < 18 -> alpha 0`, smooth ramp `18..54 -> 0..255`) with black un-premultiplication so outer spire glows stay vivid with zero dark soot halos.
 */
function applyBlackFloodExtraction(rgba, width, height, discRadiusRatio = 0.315) {
  clearWatermarkArea(rgba, width, height, 'black');

  const total = width * height;
  const lumArr = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const maxCh = Math.max(r, g, b);
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    lumArr[i] = Math.max(luma, maxCh * 0.78);
  }

  const cx = width / 2;
  const cy = height / 2;
  const innerDiscR = width * discRadiusRatio;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const idx = p * 4;
      const dist = Math.hypot(x - cx, y - cy);

      // Inside the main medallion disc: keep 100% opaque cosmic plate & dark armor
      if (dist <= innerDiscR) {
        rgba[idx + 3] = 255;
        continue;
      }

      // Just outside disc perimeter -> full outer region: dissolve dark black void & trapped wireframe pockets cleanly
      const lum = lumArr[p];
      if (lum < 18) {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
        continue;
      }

      if (lum < 54) {
        const alphaFloat = smoothstep(18, 54, lum);
        const safeAlpha = Math.max(alphaFloat, 0.12);
        rgba[idx] = clampByte(rgba[idx] / safeAlpha);
        rgba[idx + 1] = clampByte(rgba[idx + 1] / safeAlpha);
        rgba[idx + 2] = clampByte(rgba[idx + 2] / safeAlpha);
        rgba[idx + 3] = clampByte(alphaFloat * 255);
      } else {
        rgba[idx + 3] = 255;
      }
    }
  }
}

async function processCrest({
  inputRelPath,
  outputRelPath,
  mode,
  lockCenter = false,
  discRadiusRatio = 0.315,
}) {
  const inputPath = path.join(ROOT_DIR, inputRelPath);
  const outputPath = path.join(ROOT_DIR, outputRelPath);

  const {data, info} = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});

  const {width, height} = info;
  const rgba = Buffer.from(data);

  if (mode === 'black') {
    applyBlackFloodExtraction(rgba, width, height, discRadiusRatio);
  } else {
    applyChromaKeyExtraction(rgba, width, height, mode);
  }

  // Prune stray 1-2px isolated noise specks far from emblem artwork
  const alphaMask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    alphaMask[i] = rgba[i * 4 + 3] > 18 ? 1 : 0;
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

  // Compute tight bounding box of foreground
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = rgba[(y * width + x) * 4 + 3];
      if (a >= 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  let cropLeft = minX;
  let cropRight = maxX;

  // Lock horizontal symmetry onto vertical spine / apex spire (critical for Monarch crown & spire)
  if (lockCenter) {
    const spineBandYs = [
      Math.round(height * 0.25),
      Math.round(height * 0.35),
      Math.round(height * 0.44),
      Math.round(height * 0.60),
      Math.round(height * 0.70),
      Math.round(height * 0.80),
    ];
    const spineMids = [];
    for (const sy of spineBandYs) {
      if (sy >= height) continue;
      let sxMin = width;
      let sxMax = -1;
      for (let x = Math.round(width * 0.42); x <= Math.round(width * 0.58); x++) {
        if (rgba[(sy * width + x) * 4 + 3] >= 180) {
          if (x < sxMin) sxMin = x;
          if (x > sxMax) sxMax = x;
        }
      }
      if (sxMax >= sxMin) spineMids.push((sxMin + sxMax) / 2);
    }
    if (spineMids.length > 0) {
      spineMids.sort((a, b) => a - b);
      const spineCenterX = spineMids[Math.floor(spineMids.length / 2)];
      const halfSpan = Math.ceil(Math.max(spineCenterX - minX, maxX - spineCenterX));
      cropLeft = Math.round(spineCenterX - halfSpan);
      cropRight = Math.round(spineCenterX + halfSpan);
    }
  }

  const padLeftPx = Math.max(0, -cropLeft);
  const padRightPx = Math.max(0, cropRight - (width - 1));
  const paddedWidth = width + padLeftPx + padRightPx;
  const paddedRgba =
    padLeftPx > 0 || padRightPx > 0
      ? (() => {
          const buf = Buffer.alloc(paddedWidth * height * 4, 0);
          for (let y = 0; y < height; y++) {
            const srcStart = y * width * 4;
            const dstStart = (y * paddedWidth + padLeftPx) * 4;
            rgba.copy(buf, dstStart, srcStart, srcStart + width * 4);
          }
          return buf;
        })()
      : rgba;

  const extractLeft = cropLeft + padLeftPx;
  const cropW = cropRight - cropLeft + 1;
  const cropH = maxY - minY + 1;

  const maxTargetDim = Math.round(OUTPUT_SIZE * (1 - PADDING_RATIO * 2));
  const scale = Math.min(maxTargetDim / cropW, maxTargetDim / cropH);
  const fitW = Math.round(cropW * scale);
  const fitH = Math.round(cropH * scale);

  const resizedBuf = await sharp(paddedRgba, {
    raw: {width: paddedWidth, height, channels: 4},
  })
    .extract({left: extractLeft, top: minY, width: cropW, height: cropH})
    .resize(fitW, fitH, {kernel: sharp.kernel.lanczos3})
    .png()
    .toBuffer();

  const left = Math.round((OUTPUT_SIZE - fitW) / 2);
  const top = Math.round((OUTPUT_SIZE - fitH) / 2);

  await fs.mkdir(path.dirname(outputPath), {recursive: true});
  await sharp({
    create: {
      width: OUTPUT_SIZE,
      height: OUTPUT_SIZE,
      channels: 4,
      background: {r: 0, g: 0, b: 0, alpha: 0},
    },
  })
    .composite([{input: resizedBuf, left, top}])
    .png({compressionLevel: 9, palette: false})
    .toFile(outputPath);

  const outStats = await sharp(outputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});
  const tlAlpha = outStats.data[3];
  const trAlpha = outStats.data[(outStats.info.width - 1) * 4 + 3];
  const blAlpha = outStats.data[((outStats.info.height - 1) * outStats.info.width) * 4 + 3];
  const brAlpha =
    outStats.data[((outStats.info.height - 1) * outStats.info.width + (outStats.info.width - 1)) * 4 + 3];
  const centerIdx =
    (Math.floor(outStats.info.height / 2) * outStats.info.width + Math.floor(outStats.info.width / 2)) * 4;
  const centerAlpha = outStats.data[centerIdx + 3];

  let transparentCount = 0;
  let translucentCount = 0;
  let opaqueCount = 0;
  for (let i = 3; i < outStats.data.length; i += 4) {
    const a = outStats.data[i];
    if (a === 0) transparentCount++;
    else if (a === 255) opaqueCount++;
    else translucentCount++;
  }

  console.log(`Built ${outputRelPath}:`, {
    crop: {minX, minY, maxX, maxY, cropW, cropH},
    fit: {fitW, fitH, left, top},
    cornersAlpha: {tlAlpha, trAlpha, blAlpha, brAlpha, centerAlpha},
    alphaProfile: {transparentCount, translucentCount, opaqueCount},
  });
}

const JOBS = [
  {
    inputRelPath: 'public/assets/aistudio/monarch_4baef7f0.png',
    outputRelPath: 'public/crests/monarch.png',
    mode: 'blue',
    lockCenter: true,
  },
  {
    inputRelPath: 'public/assets/aistudio/sentinel_f84c98e1.png',
    outputRelPath: 'public/crests/sentinel.png',
    mode: 'red',
    lockCenter: true,
  },
  {
    inputRelPath: 'public/assets/aistudio/transcendent_2af9498b.png',
    outputRelPath: 'public/crests/transcendent.png',
    mode: 'green',
    lockCenter: true,
  },
  {
    inputRelPath: 'public/assets/aistudio/celestial_d9284591.png',
    outputRelPath: 'public/crests/celestial.png',
    mode: 'black',
    lockCenter: true,
    discRadiusRatio: 0.312,
  },
  {
    inputRelPath: 'public/assets/aistudio/eclipse_0e9fa677.png',
    outputRelPath: 'public/crests/eclipse.png',
    mode: 'black',
    lockCenter: true,
    discRadiusRatio: 0.302,
  },
  {
    inputRelPath: 'public/assets/aistudio/nova_65973b1f.png',
    outputRelPath: 'public/crests/nova.png',
    mode: 'black',
    lockCenter: true,
    discRadiusRatio: 0.358,
  },
  {
    inputRelPath: 'public/assets/aistudio/flame_c0a62026.png',
    outputRelPath: 'public/crests/flame.png',
    mode: 'black',
    lockCenter: true,
    discRadiusRatio: 0.314,
  },
  {
    inputRelPath: 'public/assets/aistudio/ember_ba337be0.png',
    outputRelPath: 'public/crests/ember.png',
    mode: 'black',
    lockCenter: true,
    discRadiusRatio: 0.312,
  },
  {
    inputRelPath: 'public/assets/aistudio/spark_6de5665b.png',
    outputRelPath: 'public/crests/spark.png',
    mode: 'black',
    lockCenter: true,
    discRadiusRatio: 0.252,
  },
];

for (const job of JOBS) {
  await processCrest(job);
}
