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
    id: 'ember',
    alias: 'LauncherEmber',
    label: 'Ryuxy Ember',
    isDefault: false,
    bgStart: '#231307',
    bgEnd: '#0C0704',
    ringPrimary: '#F59E0B',
    ringSecondary: '#FB923C',
    badgeTint: '#FDE68A',
  },
  {
    id: 'spark',
    alias: 'LauncherSpark',
    label: 'Ryuxy Spark',
    isDefault: false,
    bgStart: '#121928',
    bgEnd: '#070910',
    ringPrimary: '#E2E8F0',
    ringSecondary: '#93C5FD',
    badgeTint: '#F8FAFC',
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
    crestsDir: path.resolve('public/crests'),
    resDir: path.resolve('android/app/src/main/res'),
    manifest: path.resolve('android/app/src/main/AndroidManifest.xml'),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--source' && argv[i + 1]) {
      out.source = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--crests-dir' && argv[i + 1]) {
      out.crestsDir = path.resolve(argv[i + 1]);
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
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <radialGradient id="bg" cx="36%" cy="28%" r="76%">
        <stop offset="0%" stop-color="${variant.bgStart}" />
        <stop offset="100%" stop-color="${variant.bgEnd}" />
      </radialGradient>
      <radialGradient id="nebula" cx="50%" cy="48%" r="48%">
        <stop offset="0%" stop-color="${variant.ringPrimary}" stop-opacity="0.28" />
        <stop offset="52%" stop-color="${variant.ringSecondary}" stop-opacity="0.12" />
        <stop offset="100%" stop-color="${variant.bgEnd}" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="ring" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${variant.ringPrimary}" />
        <stop offset="55%" stop-color="${variant.badgeTint}" />
        <stop offset="100%" stop-color="${variant.ringSecondary}" />
      </linearGradient>
    </defs>
    <rect width="${size}" height="${size}" fill="url(#bg)" />
    <circle cx="${c}" cy="${c}" r="${Math.round(size * 0.45)}" fill="url(#nebula)" />
    <circle cx="${c}" cy="${c}" r="${Math.round(size * 0.42)}" fill="none" stroke="url(#ring)" stroke-width="${Math.max(2, Math.round(size * 0.008))}" stroke-opacity="0.34" />
    <circle cx="${c}" cy="${c}" r="${Math.round(size * 0.34)}" fill="none" stroke="${variant.ringSecondary}" stroke-width="${Math.max(1.5, Math.round(size * 0.005))}" stroke-opacity="0.22" stroke-dasharray="10 14" />
  </svg>`;
}

function buildOverlayRingSvg(variant, size = 512) {
  const c = size / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <radialGradient id="fgAura" cx="50%" cy="48%" r="46%">
        <stop offset="0%" stop-color="${variant.ringPrimary}" stop-opacity="0.30" />
        <stop offset="55%" stop-color="${variant.ringSecondary}" stop-opacity="0.12" />
        <stop offset="100%" stop-color="${variant.ringSecondary}" stop-opacity="0" />
      </radialGradient>
      <linearGradient id="fgRing" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${variant.ringPrimary}" />
        <stop offset="55%" stop-color="${variant.badgeTint}" />
        <stop offset="100%" stop-color="${variant.ringSecondary}" />
      </linearGradient>
    </defs>
    <circle cx="${c}" cy="${c}" r="${Math.round(size * 0.36)}" fill="url(#fgAura)" />
    <circle cx="${c}" cy="${c}" r="${Math.round(size * 0.335)}" fill="none" stroke="url(#fgRing)" stroke-width="${Math.max(2, Math.round(size * 0.006))}" stroke-opacity="0.34" />
    <circle cx="${c}" cy="${c}" r="${Math.round(size * 0.28)}" fill="none" stroke="${variant.ringSecondary}" stroke-width="${Math.max(1.5, Math.round(size * 0.004))}" stroke-opacity="0.22" stroke-dasharray="8 12" />
  </svg>`;
}

function buildSeasonalCrestSvg(variantId, size = 512) {
  if (variantId === 'winter') {
    const blades = [0, 60, 120, 180, 240, 300]
      .map(
        (deg) => `<g transform="rotate(${deg} 50 50)">
          <polygon points="50,10 54.5,27 50,42 45.5,27" fill="url(#rx-ice-blade)" stroke="#E0F2FE" stroke-width="0.6" />
          <path d="M44 23 L50 18 L56 23" fill="none" stroke="#BAE6FD" stroke-width="1.3" stroke-linecap="round" />
        </g>`
      )
      .join('\n');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
      <defs>
        <linearGradient id="rx-ice-blade" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#F0F9FF" />
          <stop offset="48%" stop-color="#67E8F9" />
          <stop offset="100%" stop-color="#0284C7" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="38" fill="none" stroke="#67E8F9" stroke-opacity="0.35" stroke-width="1.2" />
      <polygon points="50,18 76,34 76,66 50,82 24,66 24,34" fill="none" stroke="#E0F2FE" stroke-opacity="0.45" stroke-width="1.2" />
      ${blades}
      <polygon points="50,36 60,50 50,64 40,50" fill="#FFFFFF" fill-opacity="0.92" stroke="#38BDF8" stroke-width="1.2" />
      <circle cx="50" cy="50" r="4.2" fill="#ECFEFF" />
    </svg>`;
  }

  const petals = [0, 72, 144, 216, 288]
    .map(
      (deg) => `<g transform="rotate(${deg} 50 50)">
        <path d="M50 47 C41 35, 36 22, 44 13 L50 19 L56 13 C64 22, 59 35, 50 47 Z" fill="url(#rx-sakura-petal)" stroke="#FDF2F8" stroke-opacity="0.7" stroke-width="0.7" />
      </g>`
    )
    .join('\n');

  const stamens = [36, 108, 180, 252, 324]
    .map((deg) => {
      const x2 = (50 + Math.cos((deg * Math.PI) / 180) * 14).toFixed(2);
      const y2 = (50 + Math.sin((deg * Math.PI) / 180) * 14).toFixed(2);
      return `<line x1="50" y1="50" x2="${x2}" y2="${y2}" stroke="#FDE68A" stroke-width="1.1" stroke-linecap="round" />`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <defs>
      <radialGradient id="rx-sakura-petal" cx="50%" cy="35%" r="68%">
        <stop offset="0%" stop-color="#FFF1F2" />
        <stop offset="55%" stop-color="#F9A8D4" />
        <stop offset="100%" stop-color="#DB2777" />
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="38" fill="none" stroke="#F472B6" stroke-opacity="0.32" stroke-width="1.2" />
    ${petals}
    ${stamens}
    <circle cx="50" cy="50" r="5.5" fill="#FDE68A" stroke="#F59E0B" stroke-width="1" />
  </svg>`;
}

function resolveVariantArtwork(sourceBuf, variant, crestsDir) {
  if (variant.isDefault) {
    return {artBuf: sourceBuf, fgLogoSize: 310, legacyLogoSize: 360};
  }
  if (variant.id === 'winter' || variant.id === 'sakura') {
    return {
      artBuf: Buffer.from(buildSeasonalCrestSvg(variant.id, 512)),
      fgLogoSize: 340,
      legacyLogoSize: 396,
    };
  }
  const crestPath = path.join(crestsDir, `${variant.id}.png`);
  if (fs.existsSync(crestPath)) {
    return {
      artBuf: fs.readFileSync(crestPath),
      fgLogoSize: 344,
      legacyLogoSize: 396,
    };
  }
  return {artBuf: sourceBuf, fgLogoSize: 310, legacyLogoSize: 360};
}

async function generateVariantMasterBuffers(sharp, sourceBuf, variant, crestsDir) {
  const {artBuf, fgLogoSize, legacyLogoSize} = resolveVariantArtwork(sourceBuf, variant, crestsDir);
  const resizedLogo = await sharp(artBuf)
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

  // Legacy full launcher bitmap (background + emblem)
  const bgBuf = Buffer.from(buildBackgroundSvg(variant, 512));
  const resizedLegacyLogo = await sharp(artBuf)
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
  const {source, crestsDir = path.resolve('public/crests'), resDir, manifest} = options;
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
      variant,
      crestsDir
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
