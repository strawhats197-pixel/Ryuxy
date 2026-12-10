import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const OUTPUT_SIZE = 512;
const SOLID_TARGET_RATIO = 0.83; // Solid emblem core occupies ~83% of 1:1 canvas (~8.5% safety margin each side)
const OUTER_MAX_RATIO = 0.94; // Outer soft spires/aura never exceed 94% so edges never clip

async function normalizeEmblemAsset({inputRelPath, outputRelPath}) {
  const inputPath = path.join(ROOT_DIR, inputRelPath);
  const outputPath = path.join(ROOT_DIR, outputRelPath);

  const {data, info} = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});

  const {width, height} = info;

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
      if (a > 6) {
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

  const trimmedBuf = await sharp(inputPath)
    .ensureAlpha()
    .extract({left: aMinX, top: aMinY, width: outerW, height: outerH})
    .resize(fitW, fitH, {kernel: sharp.kernel.lanczos3})
    .png()
    .toBuffer();

  await fs.mkdir(path.dirname(outputPath), {recursive: true});
  await sharp({
    create: {
      width: OUTPUT_SIZE,
      height: OUTPUT_SIZE,
      channels: 4,
      background: {r: 0, g: 0, b: 0, alpha: 0},
    },
  })
    .composite([{input: trimmedBuf, left, top}])
    .png({compressionLevel: 9, palette: false})
    .toFile(outputPath);

  const verify = await sharp(outputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({resolveWithObject: true});
  const tlAlpha = verify.data[3];
  const centerIdx =
    (Math.floor(verify.info.height / 2) * verify.info.width + Math.floor(verify.info.width / 2)) * 4;
  console.log(`Built ${outputRelPath}: ${verify.info.width}x${verify.info.height}`, {
    fitW,
    fitH,
    left,
    top,
    tlAlpha,
    centerAlpha: verify.data[centerIdx + 3],
  });
}

const JOBS = [
  {inputRelPath: 'public/assets/aistudio/monarch_46433f49.png', outputRelPath: 'public/crests/monarch.png'},
  {inputRelPath: 'public/assets/aistudio/Sentinel_431ed39c.png', outputRelPath: 'public/crests/sentinel.png'},
  {inputRelPath: 'public/assets/aistudio/transcended_53f415c2.png', outputRelPath: 'public/crests/transcendent.png'},
  {inputRelPath: 'public/assets/aistudio/celestial_b5c5df1e.png', outputRelPath: 'public/crests/celestial.png'},
  {inputRelPath: 'public/assets/aistudio/eclipse_94681a0b.png', outputRelPath: 'public/crests/eclipse.png'},
  {inputRelPath: 'public/assets/aistudio/nova_e2e4a22a.png', outputRelPath: 'public/crests/nova.png'},
  {inputRelPath: 'public/assets/aistudio/flame_a2e83f0f.png', outputRelPath: 'public/crests/flame.png'},
  {inputRelPath: 'public/assets/aistudio/ember_e681b72f.png', outputRelPath: 'public/crests/ember.png'},
  {inputRelPath: 'public/assets/aistudio/spark_c976987b.png', outputRelPath: 'public/crests/spark.png'},
];

for (const job of JOBS) {
  await normalizeEmblemAsset(job);
}
