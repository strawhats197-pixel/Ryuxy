#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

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
    id: 'sakura',
    alias: 'LauncherSakura',
    label: 'Ryuxy Spring',
    isDefault: false,
    bgStart: '#20101B',
    bgEnd: '#0A0710',
    ringPrimary: '#F472B6',
    ringSecondary: '#FDE68A',
    badgeTint: '#FBCFE8',
  },
  {
    id: 'summer',
    alias: 'LauncherSummer',
    label: 'Ryuxy Summer',
    isDefault: false,
    bgStart: '#0A1A2A',
    bgEnd: '#060A14',
    ringPrimary: '#38BDF8',
    ringSecondary: '#FBBF24',
    badgeTint: '#7DD3FC',
  },
  {
    id: 'fall',
    alias: 'LauncherFall',
    label: 'Ryuxy Fall',
    isDefault: false,
    bgStart: '#241108',
    bgEnd: '#0A0605',
    ringPrimary: '#F97316',
    ringSecondary: '#EF4444',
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
];

const BESPOKE_SQUIRCLE_ASSET_MAP = {
  sakura: {file: 'spring_c6a8baa5.png', inset: 0},
  summer: {file: 'summer_d0d103a6.png', inset: 0},
  fall: {file: 'fall_dc5ac3c5.png', inset: 0},
  winter: {file: 'winter_0b6aa1f8.png', inset: 0},
};

const MIPMAP_DENSITIES = [
  {dir: 'mipmap-mdpi', launcherPx: 48, foregroundPx: 108},
  {dir: 'mipmap-hdpi', launcherPx: 72, foregroundPx: 162},
  {dir: 'mipmap-xhdpi', launcherPx: 96, foregroundPx: 216},
  {dir: 'mipmap-xxhdpi', launcherPx: 144, foregroundPx: 324},
  {dir: 'mipmap-xxxhdpi', launcherPx: 192, foregroundPx: 432},
];

const CORE_R_PATH =
  'M24 18 H56 C69 18 77 25 77 36.5 C77 45.2 71.5 51.3 62.6 54 L79.5 82 H62.5 L48.2 56.2 H38.8 V82 H24 V18 Z M38.8 30 V45 H53.2 C59.4 45 63 41.8 63 37.5 C63 33.1 59.4 30 53.2 30 H38.8 Z';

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
  </svg>`;
}

function buildMonogramArtworkSvg(variant, size = 512) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <defs>
      <linearGradient id="rx-mg-${variant.id}" x1="18%" y1="12%" x2="86%" y2="88%">
        <stop offset="0%" stop-color="${variant.badgeTint}" />
        <stop offset="50%" stop-color="${variant.ringPrimary}" />
        <stop offset="100%" stop-color="${variant.ringSecondary}" />
      </linearGradient>
    </defs>
    <path d="${CORE_R_PATH}" fill="#05060B" transform="translate(2, 2.5)" opacity="0.72" />
    <path d="${CORE_R_PATH}" fill="url(#rx-mg-${variant.id})" fill-rule="evenodd" stroke="${variant.badgeTint}" stroke-width="1.6" stroke-linejoin="round" />
  </svg>`;
}

async function resolveVariantArtwork(sharp, sourceBuf, variant) {
  const bespoke = BESPOKE_SQUIRCLE_ASSET_MAP[variant.id];
  if (bespoke) {
    const assetPath = path.resolve('public/assets/aistudio', bespoke.file);
    if (fs.existsSync(assetPath)) {
      const meta = await sharp(assetPath).metadata();
      const w = meta.width || 2048;
      const h = meta.height || 2048;
      const insetX = Math.round(w * bespoke.inset);
      const insetY = Math.round(h * bespoke.inset);
      const croppedBuf = await sharp(assetPath)
        .extract({
          left: insetX,
          top: insetY,
          width: Math.max(1, w - insetX * 2),
          height: Math.max(1, h - insetY * 2),
        })
        .resize(512, 512, {fit: 'cover'})
        .png()
        .toBuffer();
      return {
        artBuf: croppedBuf,
        isFullBleedSquircle: true,
        fgLogoSize: 368,
        legacyLogoSize: 512,
      };
    }
  }

  if (variant.isDefault && sourceBuf) {
    return {
      artBuf: sourceBuf,
      isFullBleedSquircle: true,
      fgLogoSize: 360,
      legacyLogoSize: 512,
    };
  }

  return {
    artBuf: Buffer.from(buildMonogramArtworkSvg(variant, 512)),
    isFullBleedSquircle: false,
    fgLogoSize: 336,
    legacyLogoSize: 404,
  };
}

async function generateVariantMasterBuffers(sharp, sourceBuf, variant) {
  const {artBuf, isFullBleedSquircle, fgLogoSize, legacyLogoSize} = await resolveVariantArtwork(
    sharp,
    sourceBuf,
    variant
  );
  const resizedLogo = await sharp(artBuf)
    .resize(fgLogoSize, fgLogoSize, {fit: 'contain', background: {r: 0, g: 0, b: 0, alpha: 0}})
    .png()
    .toBuffer();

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
      ...(variant.isDefault || isFullBleedSquircle ? [] : [{input: ringOverlay, top: 0, left: 0}]),
      {
        input: resizedLogo,
        top: Math.round((512 - fgLogoSize) / 2),
        left: Math.round((512 - fgLogoSize) / 2),
      },
    ])
    .png()
    .toBuffer();

  let fullMaster;
  if (isFullBleedSquircle) {
    fullMaster = await sharp(artBuf)
      .resize(512, 512, {fit: 'cover'})
      .png()
      .toBuffer();
  } else {
    const bgBuf = Buffer.from(buildBackgroundSvg(variant, 512));
    const resizedLegacyLogo = await sharp(artBuf)
      .resize(legacyLogoSize, legacyLogoSize, {
        fit: 'contain',
        background: {r: 0, g: 0, b: 0, alpha: 0},
      })
      .png()
      .toBuffer();

    fullMaster = await sharp(bgBuf)
      .composite([
        {
          input: resizedLegacyLogo,
          top: Math.round((512 - legacyLogoSize) / 2),
          left: Math.round((512 - legacyLogoSize) / 2),
        },
      ])
      .png()
      .toBuffer();
  }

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

  xml = xml.replace(/\s*<!-- RYUXY_DYNAMIC_ICON_ALIASES_START -->[\s\S]*?<!-- RYUXY_DYNAMIC_ICON_ALIASES_END -->/g, '');
  xml = xml.replace(/\s*<!-- RYUXY_SHARE_TARGET_START -->[\s\S]*?<!-- RYUXY_SHARE_TARGET_END -->/g, '');

  xml = xml.replace(
    /<intent-filter\b[^>]*>(?:(?!<\/intent-filter>)[\s\S])*?<action\s+android:name="android\.intent\.action\.MAIN"\s*\/>(?:(?!<\/intent-filter>)[\s\S])*?<\/intent-filter>\s*/g,
    ''
  );

  const requiredConfigChanges =
    'orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation';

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

  xml = xml.replace(
    /(<activity\b[^>]*android:name="[^"]*MainActivity"[\s\S]*?)(\s*<\/activity>)/,
    (_full, body, closeTag) => {
      const hasSendText =
        /<intent-filter\b[^>]*>(?:(?!<\/intent-filter>)[\s\S])*?android\.intent\.action\.SEND(?:(?!<\/intent-filter>)[\s\S])*?android:mimeType="text\/plain"/i.test(
          body
        );
      const hasSendImage =
        /<intent-filter\b[^>]*>(?:(?!<\/intent-filter>)[\s\S])*?android\.intent\.action\.SEND(?:(?!<\/intent-filter>)[\s\S])*?android:mimeType="image\/\*"/i.test(
          body
        );
      if (hasSendText && hasSendImage) {
        return `${body}${closeTag}`;
      }
      const missingFilters = [];
      if (!hasSendText) {
        missingFilters.push(
          '            <intent-filter>',
          '                <action android:name="android.intent.action.SEND" />',
          '                <category android:name="android.intent.category.DEFAULT" />',
          '                <data android:mimeType="text/plain" />',
          '            </intent-filter>'
        );
      }
      if (!hasSendImage) {
        missingFilters.push(
          '            <intent-filter>',
          '                <action android:name="android.intent.action.SEND" />',
          '                <category android:name="android.intent.category.DEFAULT" />',
          '                <data android:mimeType="image/*" />',
          '            </intent-filter>'
        );
      }
      const shareTargetFiltersXml = [
        '            <!-- RYUXY_SHARE_TARGET_START -->',
        ...missingFilters,
        '            <!-- RYUXY_SHARE_TARGET_END -->',
      ].join('\n');
      return `${body}\n${shareTargetFiltersXml}${closeTag}`;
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

  if (manifest) {
    if (!fs.existsSync(manifest)) {
      throw new Error(`AndroidManifest.xml missing: ${manifest}`);
    }
    const rawManifest = fs.readFileSync(manifest, 'utf8');
    const patchedManifest = patchAndroidManifestForDynamicIcons(rawManifest);
    fs.writeFileSync(manifest, patchedManifest, 'utf8');
  }

  return {variantCount: VARIANTS.length};
}

const isDirectCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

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
