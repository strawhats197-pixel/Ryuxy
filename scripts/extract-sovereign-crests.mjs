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
 * Chroma-key + edge-feather + spill-decontamination extractor.
 * - mode: 'blue' (#0000FF for Monarch) | 'red' (#FF0000 for Sentinel)
 */
async function extractCrest({inputRelPath, outputRelPath, mode}) {
  const inputPath = path.join(ROOT_DIR, inputRelPath);
  const outputPath = path.join(ROOT_DIR, outputRelPath);

  const {data, info} = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});

  const {width, height} = info;
  const rgba = Buffer.from(data);

  // Pass 1: Clear bottom-right Gemini sparkle watermark & compute initial feathered alpha + de-spill
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;

      // Clear bottom-right watermark region cleanly
      if (x >= width - 108 && y >= height - 108) {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
        continue;
      }

      let r = rgba[idx];
      let g = rgba[idx + 1];
      let b = rgba[idx + 2];

      const key = mode === 'blue' ? b : r;
      const c1 = mode === 'blue' ? r : g;
      const c2 = mode === 'blue' ? g : b;
      const otherMax = Math.max(c1, c2);

      // Primary chroma-key screen test (matches user spec + vignetted corners)
      const isPrimaryKey = key > 95 && key > c1 * 1.35 && key > c2 * 1.35;
      // Softer fringe region right at metallic/starlight anti-aliased boundary
      const isSoftFringe = key > 75 && key > otherMax * 1.12;

      if (isPrimaryKey) {
        // Pure background / very faint JPEG compression haze
        if (otherMax <= 22 || (key > 165 && otherMax / key < 0.14)) {
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
          continue;
        }

        // Anti-aliased boundary / hairline feathering:
        // Recover foreground alpha based on non-key channel energy vs key channel
        const energyRatio = otherMax / Math.max(key, 1);
        const alphaFloat = smoothstep(0.11, 0.78, energyRatio);

        if (alphaFloat <= 0.02) {
          rgba[idx] = 0;
          rgba[idx + 1] = 0;
          rgba[idx + 2] = 0;
          rgba[idx + 3] = 0;
          continue;
        }

        // Un-premultiply background chroma screen color from boundary pixels + clamp spill
        const bgScreen = Math.max(key, 238);
        if (mode === 'blue') {
          r = clampByte(r / alphaFloat);
          g = clampByte(g / alphaFloat);
          const unmixedB = (b - (1 - alphaFloat) * bgScreen) / alphaFloat;
          // Preserve neutral white vs warm gold without leaving lavender blue spill (b > g)
          const warmCap = r > g + 8 ? g * 0.88 : Math.min(r, g) * 0.98;
          b = clampByte(Math.min(unmixedB, warmCap));
        } else {
          g = clampByte(g / alphaFloat);
          b = clampByte(b / alphaFloat);
          const unmixedR = (r - (1 - alphaFloat) * bgScreen) / alphaFloat;
          const isGold = g > 95 && unmixedR - g < 44 && b < g * 0.86;
          const capR = isGold ? g * 1.14 : Math.max(g, b) * 0.98;
          r = clampByte(Math.min(unmixedR, capR));
        }

        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = clampByte(alphaFloat * 255);
      } else if (isSoftFringe) {
        // Soft outer feather + spill decontamination for pixels adjacent to key screen
        const ratio = key / Math.max(otherMax, 1);
        const featherT = 1 - smoothstep(1.12, 1.36, ratio);
        const alphaFloat = mode === 'red' && otherMax < 85 ? Math.max(0.18, featherT * 0.72) : Math.max(0.35, featherT);

        if (mode === 'blue') {
          // Monarch foreground has zero blue elements: clamp residual blue fringe on gold/white edges
          const targetMaxB = r > g + 6 ? Math.round(g * 0.9) : Math.round(Math.min(r, g) * 0.99);
          b = Math.min(b, targetMaxB);
          if (otherMax < 36) {
            rgba[idx + 3] = clampByte(alphaFloat * 225);
          } else {
            rgba[idx + 3] = clampByte(alphaFloat * 255);
          }
        } else {
          // Sentinel: preserve warm gold while eliminating residual red bleed in mist/silver edges
          const isWarmGold = g > 100 && r - g < 42 && b < g * 0.84;
          const maxAllowR = isWarmGold ? Math.round(g * 1.16) : Math.round(Math.max(g, b) * 0.98);
          r = Math.min(r, maxAllowR);
          rgba[idx + 3] = clampByte(alphaFloat * 255);
        }
        rgba[idx] = clampByte(r);
        rgba[idx + 1] = clampByte(g);
        rgba[idx + 2] = clampByte(b);
      } else {
        // Opaque foreground interior pixel; clean any subtle chroma spill near edges
        if (mode === 'blue' && b > Math.min(r, g) + 6 && otherMax > 24) {
          const capB = r > g + 8 ? Math.round(g * 0.92 + 4) : Math.round(Math.min(r, g) + 4);
          b = Math.min(b, capB);
          rgba[idx + 2] = clampByte(b);
        } else if (mode === 'red' && r > Math.max(g, b) + 12 && r > 45) {
          const isWarmGold = g > 95 && r - g < 46 && b < g * 0.86;
          if (!isWarmGold) {
            r = Math.min(r, Math.round(Math.max(g, b) * 1.02 + 2));
            rgba[idx] = clampByte(r);
          }
        }
        rgba[idx + 3] = 255;
      }
    }
  }

  // Pass 2: Isolate largest connected / substantial foreground region (prune stray JPEG dust specks < 4px far from crest)
  const alphaMask = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    alphaMask[i] = rgba[i * 4 + 3] > 18 ? 1 : 0;
  }

  // Erode isolated single-pixel isolated specks (no neighbors in 5x5)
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

  // Compute bounding box of visible foreground pixels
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

  // For Monarch, lock horizontal centering directly onto its vertical sword spine & top crown spire
  // rather than asymmetric outer compass sparkles so the spire aligns 100% dead-center.
  let cropLeft = minX;
  let cropRight = maxX;
  if (mode === 'blue') {
    const spineBandYs = [330, 380, 440, 620, 700, 780, 840];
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

  // Pad raw buffer with transparent pixels if symmetric crop extends slightly beyond 0..width-1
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

  // Center symmetrically on OUTPUT_SIZE x OUTPUT_SIZE transparent canvas with generous padding so zero tips clip
  const resizedBuf = await sharp(paddedRgba, {raw: {width: paddedWidth, height, channels: 4}})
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

  // Verify corner transparency & center opacity
  const outStats = await sharp(outputPath).ensureAlpha().raw().toBuffer({resolveWithObject: true});
  const cornerAlpha = outStats.data[3];
  const brIdx = ((outStats.info.height - 4) * outStats.info.width + (outStats.info.width - 4)) * 4;
  const brAlpha = outStats.data[brIdx + 3];
  let transparentCount = 0;
  let translucentCount = 0;
  let opaqueCount = 0;
  for (let i = 3; i < outStats.data.length; i += 4) {
    const a = outStats.data[i];
    if (a === 0) transparentCount++;
    else if (a === 255) opaqueCount++;
    else translucentCount++;
  }

  console.log(`Extracted ${outputRelPath}:`, {
    crop: {minX, minY, maxX, maxY, cropW, cropH},
    output: {width: outStats.info.width, height: outStats.info.height, fitW, fitH, left, top},
    alphaProfile: {cornerAlpha, brAlpha, transparentCount, translucentCount, opaqueCount},
  });
}

await extractCrest({
  inputRelPath: 'public/assets/aistudio/monarch_73949ed2.png',
  outputRelPath: 'public/crests/monarch.png',
  mode: 'blue',
});

await extractCrest({
  inputRelPath: 'public/assets/aistudio/sentinel_f84c98e1.png',
  outputRelPath: 'public/crests/sentinel.png',
  mode: 'red',
});
