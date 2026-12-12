import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const OUTPUT_SIZE = 512;
const SOLID_TARGET_RATIO = 0.83; // Solid emblem core occupies ~83% of 1:1 canvas (~8.5% safety margin each side)
const OUTER_MAX_RATIO = 0.94; // Outer soft spires/aura never exceed 94% so edges never clip
const MAX_OUTPUT_BYTES = 120 * 1024;

async function normalizeEmblemAsset({inputRelPath, outputRelPath}) {
  const inputPath = path.join(ROOT_DIR, inputRelPath);
  const outputPath = path.join(ROOT_DIR, outputRelPath);

  const {data, info} = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});

  const {width, height} = info;
  const wmStartX = Math.floor(width * 0.88);
  const wmStartY = Math.floor(height * 0.88);

  // 1. Strip bottom-right Gemini watermark sparkle & clean stray low-alpha background haze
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

  // Optical center of the solid medallion artwork
  const solidCx = (sMinX + sMaxX) / 2;
  const solidCy = (sMinY + sMaxY) / 2;

  // Desired scale so solid core hits ~83%, clamped so outer glow never clips beyond 94%
  const desiredScale = (OUTPUT_SIZE * SOLID_TARGET_RATIO) / Math.max(solidW, solidH);
  const maxSafeScale = (OUTPUT_SIZE * OUTER_MAX_RATIO) / Math.max(outerW, outerH);
  const scale = Math.min(desiredScale, maxSafeScale);

  const fitW = Math.max(1, Math.round(outerW * scale));
  const fitH = Math.max(1, Math.round(outerH * scale));

  // Position optical solid center squarely at (OUTPUT_SIZE/2, OUTPUT_SIZE/2),
  // clamped inside safe margins so outer spires never clip on canvas boundary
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

  // Try highest-quality indexed RGBA PNG first, stepping down colours/quality only if > 120 KB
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

  await fs.mkdir(path.dirname(outputPath), {recursive: true});
  await fs.writeFile(outputPath, finalBuffer);

  const verify = await sharp(outputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});
  const tlAlpha = verify.data[3];
  const brIdx = (verify.info.width * verify.info.height - 1) * 4;
  const brAlpha = verify.data[brIdx + 3];
  const centerIdx =
    (Math.floor(verify.info.height / 2) * verify.info.width + Math.floor(verify.info.width / 2)) * 4;
  console.log(`Built ${outputRelPath}: ${verify.info.width}x${verify.info.height} (${(finalBuffer.length / 1024).toFixed(1)} KB)`, {
    fitW,
    fitH,
    left,
    top,
    tlAlpha,
    brAlpha,
    centerAlpha: verify.data[centerIdx + 3],
  });
}

const JOBS = [
  {name: 'monarch', inputRelPath: 'public/assets/aistudio/monarch_4fc55ba1.png', outputRelPath: 'public/crests/monarch.png'},
  {name: 'sentinel', inputRelPath: 'public/assets/aistudio/sentinel_f3f82a64.png', outputRelPath: 'public/crests/sentinel.png'},
  {name: 'transcendent', inputRelPath: 'public/assets/aistudio/transcendent_78088871.png', outputRelPath: 'public/crests/transcendent.png'},
  {name: 'celestial', inputRelPath: 'public/assets/aistudio/celestial_d9284591.png', outputRelPath: 'public/crests/celestial.png'},
  {name: 'eclipse', inputRelPath: 'public/assets/aistudio/eclipse_0e9fa677.png', outputRelPath: 'public/crests/eclipse.png'},
  {name: 'nova', inputRelPath: 'public/assets/aistudio/nova_65973b1f.png', outputRelPath: 'public/crests/nova.png'},
  {name: 'flame', inputRelPath: 'public/assets/aistudio/flame_c0a62026.png', outputRelPath: 'public/crests/flame.png'},
  {name: 'ember', inputRelPath: 'public/assets/aistudio/ember_ba337be0.png', outputRelPath: 'public/crests/ember.png'},
  {name: 'spark', inputRelPath: 'public/assets/aistudio/spark_6de5665b.png', outputRelPath: 'public/crests/spark.png'},
  {name: 'raphael', inputRelPath: 'public/assets/aistudio/1797004240573_1b5e9162.png', outputRelPath: 'public/assets/raphael-sigil.png'},
];

const targetNames = process.argv.slice(2).map((s) => s.toLowerCase());
const jobsToRun = targetNames.length > 0 ? JOBS.filter((j) => targetNames.includes(j.name)) : JOBS;

for (const job of jobsToRun) {
  await normalizeEmblemAsset(job);
}
