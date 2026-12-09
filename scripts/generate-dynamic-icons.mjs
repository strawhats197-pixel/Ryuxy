#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const VARIANTS = [
  {
    id: 'default',
    alias: 'LauncherDefault',
    label: 'Ryuxy',
    isDefault: true,
    bgStart: '#140810',
    bgEnd: '#070911',
    ringPrimary: '#E11D48',
    ringSecondary: '#FB7185',
    badgeTint: '#F43F5E',
  },
  {
    id: 'monarch',
    alias: 'LauncherMonarch',
    label: 'Ryuxy Monarch',
    isDefault: false,
    bgStart: '#2A0712',
    bgEnd: '#090307',
    ringPrimary: '#FBBF24',
    ringSecondary: '#F43F5E',
    badgeTint: '#FEF08A',
  },
  {
    id: 'sentinel',
    alias: 'LauncherSentinel',
    label: 'Ryuxy Sentinel',
    isDefault: false,
    bgStart: '#081C20',
    bgEnd: '#0D0820',
    ringPrimary: '#2DD4BF',
    ringSecondary: '#8B5CF6',
    badgeTint: '#5EEAD4',
  },
  {
    id: 'transcendent',
    alias: 'LauncherTranscendent',
    label: 'Ryuxy Transcendent',
    isDefault: false,
    bgStart: '#0D1E16',
    bgEnd: '#191408',
    ringPrimary: '#FBBF24',
    ringSecondary: '#34D399',
    badgeTint: '#A7F3D0',
  },
  {
    id: 'celestial',
    alias: 'LauncherCelestial',
    label: 'Ryuxy Celestial',
    isDefault: false,
    bgStart: '#091A2E',
    bgEnd: '#090F24',
    ringPrimary: '#38BDF8',
    ringSecondary: '#E0F2FE',
    badgeTint: '#7DD3FC',
  },
  {
    id: 'eclipse',
    alias: 'LauncherEclipse',
    label: 'Ryuxy Eclipse',
    isDefault: false,
    bgStart: '#170B2E',
    bgEnd: '#080614',
    ringPrimary: '#8B5CF6',
    ringSecondary: '#C084FC',
    badgeTint: '#DDD6FE',
  },
  {
    id: 'nova',
    alias: 'LauncherNova',
    label: 'Ryuxy Nova',
    isDefault: false,
    bgStart: '#290814',
    bgEnd: '#0E0610',
    ringPrimary: '#E11D48',
    ringSecondary: '#EC4899',
    badgeTint: '#FDA4AF',
  },
  {
    id: 'flame',
    alias: 'LauncherFlame',
    label: 'Ryuxy Flame',
    isDefault: false,
    bgStart: '#261206',
    bgEnd: '#0D0705',
    ringPrimary: '#F97316',
    ringSecondary: '#FACC15',
    badgeTint: '#FDBA74',
  },
  {
    id: 'winter',
    alias: 'LauncherWinter',
    label: 'Ryuxy Winter',
    isDefault: false,
    bgStart: '#0B1E28',
    bgEnd: '#09121B',
    ringPrimary: '#67E8F9',
    ringSecondary: '#E2E8F0',
    badgeTint: '#CFFAFE',
  },
  {
    id: 'sakura',
    alias: 'LauncherSakura',
    label: 'Ryuxy Sakura',
    isDefault: false,
    bgStart: '#261020',
    bgEnd: '#100814',
    ringPrimary: '#F472B6',
    ringSecondary: '#FDE68A',
    badgeTint: '#FBCFE8',
  },
];

const MIPMAP_DENSITIES = [
  {dir: 'mipmap-mdpi', launcherPx: 48, foregroundPx: 108},
  {dir: 'mipmap-hdpi', launcherPx: 72, foregroundPx: 162},
  {dir: 'mipmap-xhdpi', launcherPx: 96, foregroundPx: 216},
  {dir: 'mipmap-xxhdpi', launcherPx: 144, foregroundPx: 324},
  {dir: 'mipmap-xxxhdpi', launcherPx: 192, foregroundPx: 432},
];

function parseCliArgs(argv) {
  const out = {
    source: path.resolve('public/pwa-512x512.png'),
    resDir: path.resolve('android/app/src/main/res'),
    manifest: path.resolve('android/app/src/main/AndroidManifest.xml'),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--source' && argv[i + 1]) {
      out.source = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--res-dir' && argv[i + 1]) {
      out.resDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--manifest' && argv[i + 1]) {
      out.manifest = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return out;
}

function buildBackgroundSvg(variant, size = 512) {
  const c = size / 2;
  const accentMotif =
    variant.id === 'monarch'
      ? `<path d="M${c - 64} ${Math.round(size * 0.16)}L${c - 42} ${Math.round(size * 0.08)}L${c} ${Math.round(size * 0.13)}L${c + 42} ${Math.round(size * 0.08)}L${c + 64} ${Math.round(size * 0.16)}Z" fill="${variant.ringPrimary}" opacity="0.9"/>`
      : variant.id === 'winter'
      ? `<circle cx="${c}" cy="${Math.round(size * 0.14)}" r="10" fill="${variant.ringSecondary}" opacity="0.85"/>`
      : variant.id === 'sakura'
      ? `<circle cx="${Math.round(size * 0.22)}" cy="${Math.round(size * 0.2)}" r="12" fill="${variant.ringPrimary}" opacity="0.65"/><circle cx="${Math.round(size * 0.79)}" cy="${Math.round(size * 0.78)}" r="10" fill="${variant.ringPrimary}" opacity="0.55"/>`
      : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <radialGradient id="bg" cx="50%" cy="38%" r="68%">
        <stop offset="0%" stop-color="${variant.bgStart}" />
        <stop offset="100%" stop-color="${variant.bgEnd}" />
      </radialGradient>
      <linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${variant.ringPrimary}" />
        <stop offset="50%" stop-color="${variant.badgeTint}" />
        <stop offset="100%" stop-color="${variant.ringSecondary}" />
      </linearGradient>
    </defs>
    <rect width="${size}" height="${size}" fill="url(#bg)" />
    <circle cx="${c}" cy="${c}" r="${Math.round(size * 0.43)}" fill="none" stroke="url(#ring)" stroke-width="${Math.max(4, Math.round(size * 0.025))}" stroke-opacity="0.92" />
    <circle cx="${c}" cy="${c}" r="${Math.round(size * 0.37)}" fill="none" stroke="${variant.ringSecondary}" stroke-width="${Math.max(2, Math.round(size * 0.01))}" stroke-opacity="0.45" stroke-dasharray="14 8" />
    ${accentMotif}
  </svg>`;
}

function buildOverlayRingSvg(variant, size = 512) {
  const c = size / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <linearGradient id="fgRing" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${variant.ringPrimary}" />
        <stop offset="55%" stop-color="${variant.badgeTint}" />
        <stop offset="100%" stop-color="${variant.ringSecondary}" />
      </linearGradient>
    </defs>
    <circle cx="${c}" cy="${c}" r="${Math.round(size * 0.31)}" fill="none" stroke="url(#fgRing)" stroke-width="${Math.max(3, Math.round(size * 0.016))}" stroke-opacity="0.88" />
  </svg>`;
}

async function generateVariantMasterBuffers(sharp, sourceBuf, variant) {
  const fgLogoSize = 310;
  const resizedLogo = await sharp(sourceBuf)
    .resize(fgLogoSize, fgLogoSize, {fit: 'contain', background: {r: 0, g: 0, b: 0, alpha: 0}})
    .png()
    .toBuffer();

  // Foreground (adaptive safe-zone 512 canvas)
  const ringOverlay = Buffer.from(buildOverlayRingSvg(variant, 512));
  const foregroundMaster = await sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: {r: 0, g: 0, b: 0, alpha: 0},
    },
  })
    .composite([
      ...(variant.isDefault ? [] : [{input: ringOverlay, top: 0, left: 0}]),
      {
        input: resizedLogo,
        top: Math.round((512 - fgLogoSize) / 2),
        left: Math.round((512 - fgLogoSize) / 2),
      },
    ])
    .png()
    .toBuffer();

  // Legacy full launcher bitmap (background + logo)
  const bgBuf = Buffer.from(buildBackgroundSvg(variant, 512));
  const legacyLogoSize = 360;
  const resizedLegacyLogo = await sharp(sourceBuf)
    .resize(legacyLogoSize, legacyLogoSize, {fit: 'contain', background: {r: 0, g: 0, b: 0, alpha: 0}})
    .png()
    .toBuffer();

  const fullMaster = await sharp(bgBuf)
    .composite([
      {
        input: resizedLegacyLogo,
        top: Math.round((512 - legacyLogoSize) / 2),
        left: Math.round((512 - legacyLogoSize) / 2),
      },
    ])
    .png()
    .toBuffer();

  const roundMask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><circle cx="256" cy="256" r="250" fill="#fff"/></svg>`
  );
  const roundMaster = await sharp(fullMaster)
    .composite([{input: roundMask, blend: 'dest-in'}])
    .png()
    .toBuffer();

  return {foregroundMaster, fullMaster, roundMaster};
}

function getLauncherResourceNames(variant) {
  if (variant.isDefault) {
    return {
      icon: 'ic_launcher',
      roundIcon: 'ic_launcher_round',
      foreground: 'ic_launcher_foreground',
      backgroundDrawable: 'ic_launcher_default_bg',
    };
  }
  return {
    icon: `ic_launcher_${variant.id}`,
    roundIcon: `ic_launcher_${variant.id}_round`,
    foreground: `ic_launcher_${variant.id}_foreground`,
    backgroundDrawable: `ic_launcher_${variant.id}_bg`,
  };
}

function writeAdaptiveResources(resDir, variant) {
  const names = getLauncherResourceNames(variant);
  const drawableDir = path.join(resDir, 'drawable');
  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(drawableDir, {recursive: true});
  fs.mkdirSync(anydpiDir, {recursive: true});

  const bgDrawableXml = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:type="radial"
        android:gradientRadius="72%p"
        android:startColor="${variant.bgStart}"
        android:endColor="${variant.bgEnd}" />
    <stroke
        android:width="3dp"
        android:color="${variant.ringPrimary}" />
</shape>
`;
  fs.writeFileSync(path.join(drawableDir, `${names.backgroundDrawable}.xml`), bgDrawableXml, 'utf8');

  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/${names.backgroundDrawable}" />
    <foreground android:drawable="@mipmap/${names.foreground}" />
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anydpiDir, `${names.icon}.xml`), adaptiveXml, 'utf8');
  fs.writeFileSync(path.join(anydpiDir, `${names.roundIcon}.xml`), adaptiveXml, 'utf8');
}

export function patchAndroidManifestForDynamicIcons(xmlText) {
  let xml = xmlText;
  if (!xml.includes('<application')) {
    return xml;
  }

  // Strip any previously generated alias marker block to stay idempotent
  xml = xml.replace(/\s*<!-- RYUXY_DYNAMIC_ICON_ALIASES_START -->[\s\S]*?<!-- RYUXY_DYNAMIC_ICON_ALIASES_END -->/g, '');

  // Strip android.intent.action.MAIN + android.intent.category.LAUNCHER intent-filter from MainActivity
  // while preserving VIEW/deep-link intent-filters and MainActivity android:exported="true".
  xml = xml.replace(
    /<intent-filter\b[^>]*>[\s\S]*?<action\s+android:name="android\.intent\.action\.MAIN"\s*\/>[\s\S]*?<\/intent-filter>\s*/g,
    ''
  );

  const requiredConfigChanges =
    'orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation';

  // Ensure MainActivity preserves task & WebView state across minimize/reopen & config changes
  xml = xml.replace(
    /(<activity\b[^>]*android:name="[^"]*MainActivity"[^>]*?)(\s*\/?>)/,
    (_full, openTag, end) => {
      let updated = openTag;
      if (/android:exported="[^"]*"/.test(updated)) {
        updated = updated.replace(/android:exported="[^"]*"/, 'android:exported="true"');
      } else {
        updated += ' android:exported="true"';
      }
      if (/android:launchMode="[^"]*"/.test(updated)) {
        updated = updated.replace(/android:launchMode="[^"]*"/, 'android:launchMode="singleTask"');
      } else {
        updated += ' android:launchMode="singleTask"';
      }
      if (/android:configChanges="[^"]*"/.test(updated)) {
        updated = updated.replace(
          /android:configChanges="[^"]*"/,
          `android:configChanges="${requiredConfigChanges}"`
        );
      } else {
        updated += ` android:configChanges="${requiredConfigChanges}"`;
      }
      if (/android:alwaysRetainTaskState="[^"]*"/.test(updated)) {
        updated = updated.replace(
          /android:alwaysRetainTaskState="[^"]*"/,
          'android:alwaysRetainTaskState="true"'
        );
      } else {
        updated += ' android:alwaysRetainTaskState="true"';
      }
      return `${updated}${end}`;
    }
  );

  const aliasesXml = [
    '        <!-- RYUXY_DYNAMIC_ICON_ALIASES_START -->',
    ...VARIANTS.map((v) => {
      const names = getLauncherResourceNames(v);
      return `        <activity-alias
            android:name="com.ryuxy.app.${v.alias}"
            android:enabled="${v.isDefault ? 'true' : 'false'}"
            android:exported="true"
            android:label="${v.label}"
            android:icon="@mipmap/${names.icon}"
            android:roundIcon="@mipmap/${names.roundIcon}"
            android:targetActivity="com.ryuxy.app.MainActivity">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>`;
    }),
    '        <!-- RYUXY_DYNAMIC_ICON_ALIASES_END -->',
  ].join('\n');

  xml = xml.replace('</application>', `${aliasesXml}\n    </application>`);
  return xml;
}

export async function runDynamicIconGeneration(options) {
  const {default: sharp} = await import('sharp');
  const {source, resDir, manifest} = options;
  if (!fs.existsSync(source)) {
    throw new Error(`Source launcher icon missing: ${source}`);
  }
  const sourceBuf = fs.readFileSync(source);

  for (const density of MIPMAP_DENSITIES) {
    fs.mkdirSync(path.join(resDir, density.dir), {recursive: true});
  }

  for (const variant of VARIANTS) {
    const names = getLauncherResourceNames(variant);
    const {foregroundMaster, fullMaster, roundMaster} = await generateVariantMasterBuffers(
      sharp,
      sourceBuf,
      variant
    );

    for (const density of MIPMAP_DENSITIES) {
      const dirPath = path.join(resDir, density.dir);
      await sharp(fullMaster)
        .resize(density.launcherPx, density.launcherPx)
        .png()
        .toFile(path.join(dirPath, `${names.icon}.png`));

      await sharp(roundMaster)
        .resize(density.launcherPx, density.launcherPx)
        .png()
        .toFile(path.join(dirPath, `${names.roundIcon}.png`));

      await sharp(foregroundMaster)
        .resize(density.foregroundPx, density.foregroundPx)
        .png()
        .toFile(path.join(dirPath, `${names.foreground}.png`));
    }

    writeAdaptiveResources(resDir, variant);
  }

  if (manifest && fs.existsSync(manifest)) {
    const rawManifest = fs.readFileSync(manifest, 'utf8');
    const patchedManifest = patchAndroidManifestForDynamicIcons(rawManifest);
    fs.writeFileSync(manifest, patchedManifest, 'utf8');
  }

  return {variantCount: VARIANTS.length};
}

const isDirectCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url.endsWith(path.basename(process.argv[1]));

if (isDirectCli) {
  const opts = parseCliArgs(process.argv.slice(2));
  runDynamicIconGeneration(opts)
    .then((result) => {
      console.log(
        `[dynamic-icons] Generated ${result.variantCount} Android launcher icon variants into ${opts.resDir}`
      );
    })
    .catch((err) => {
      console.error('[dynamic-icons] Failed:', err);
      process.exit(1);
    });
}
