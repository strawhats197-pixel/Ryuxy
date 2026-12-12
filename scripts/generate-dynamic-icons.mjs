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
];

const BESPOKE_SQUIRCLE_ASSET_MAP = {
  sakura: {file: 'spring_c6a8baa5.png', inset: 0.148},
  summer: {file: 'summer_d0d103a6.png', inset: 0.146},
  fall: {file: 'fall_dc5ac3c5.png', inset: 0.132},
  winter: {file: 'winter_0b6aa1f8.png', inset: 0.132},
  spark: {file: 'spark_app_852697ae.png', inset: 0.142},
  ember: {file: 'ember_app__8def4fdb.png', inset: 0.102},
  flame: {file: 'flame_app_e4e8941b.png', inset: 0.148},
  nova: {file: 'nova_app_80b69a10.png', inset: 0.128},
  eclipse: {file: 'eclipse_app_d3d1e99c.png', inset: 0.162},
  celestial: {file: 'celestial_app_ebdfb983.png', inset: 0.142},
  transcendent: {file: 'transcended_app_b40370d8.png', inset: 0.102},
  monarch: {file: 'monarch_app_fe6f8d0b.png', inset: 0.134},
  sentinel: {file: 'Sentinel_app_1acd020b.png', inset: 0.099},
};

const MIPMAP_DENSITIES = [
  {dir: 'mipmap-mdpi', launcherPx: 48, foregroundPx: 108},
  {dir: 'mipmap-hdpi', launcherPx: 72, foregroundPx: 162},
  {dir: 'mipmap-xhdpi', launcherPx: 96, foregroundPx: 216},
  {dir: 'mipmap-xxhdpi', launcherPx: 144, foregroundPx: 324},
  {dir: 'mipmap-xxxhdpi', launcherPx: 192, foregroundPx: 432},
];

const MONOGRAM_STOP_OVERRIDES = {
  default: ['#FFF1F2', '#FB7185', '#E11D48', '#FDE68A', '#FBBF24'],
  sakura: ['#FDF2F8', '#F472B6', '#DB2777', '#FDE68A', '#F9A8D4'],
  summer: ['#E0F2FE', '#38BDF8', '#0284C7', '#FDE68A', '#FBBF24'],
  fall: ['#FFEDD5', '#FB923C', '#C2410C', '#FDE68A', '#EF4444'],
  monarch: ['#FEF9C3', '#FBBF24', '#B45309', '#FEF08A', '#F43F5E'],
  sentinel: ['#ECFEFF', '#2DD4BF', '#8B5CF6', '#A5F3FC', '#A78BFA'],
  transcendent: ['#FEF3C7', '#FDE68A', '#38BDF8', '#FFFBEB', '#34D399'],
  celestial: ['#F8FAFC', '#7DD3FC', '#0284C7', '#E0F2FE', '#BAE6FD'],
  eclipse: ['#F5F3FF', '#A78BFA', '#5B21B6', '#DDD6FE', '#C084FC'],
  nova: ['#FFE4E6', '#FB7185', '#BE123C', '#FDE68A', '#FBBF24'],
  flame: ['#FEF3C7', '#FB923C', '#EA580C', '#FDE68A', '#FACC15'],
  ember: ['#FDE68A', '#D97706', '#92400E', '#FCD34D', '#FB923C'],
  spark: ['#FFFFFF', '#E2E8F0', '#94A3B8', '#F8FAFC', '#F472B6'],
  winter: ['#ECFEFF', '#67E8F9', '#0891B2', '#CFFAFE', '#E0F2FE'],
};

const CORE_R_PATH =
  'M24 18 H56 C69 18 77 25 77 36.5 C77 45.2 71.5 51.3 62.6 54 L79.5 82 H62.5 L48.2 56.2 H38.8 V82 H24 V18 Z M38.8 30 V45 H53.2 C59.4 45 63 41.8 63 37.5 C63 33.1 59.4 30 53.2 30 H38.8 Z';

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

function buildMonogramArtworkSvg(variant, size = 512) {
  const [s1, s2, s3, stroke, accent] =
    MONOGRAM_STOP_OVERRIDES[variant.id] || MONOGRAM_STOP_OVERRIDES.default;

  let motif = '';
  if (variant.id === 'default') {
    motif = `<polygon points="36,16 42,8 50,14 58,8 64,16" fill="${accent}" stroke="#FFFBEB" stroke-width="0.9" />`;
  } else if (variant.id === 'sakura') {
    motif = `<line x1="12" y1="86" x2="88" y2="14" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="1.2" /><circle cx="50" cy="50" r="41" fill="none" stroke="#E2E8F0" stroke-opacity="0.22" stroke-width="1.1" />`;
  } else if (variant.id === 'monarch') {
    motif = `<path d="M10 38 L22 31 L22 44 L13 48 Z" fill="${accent}" opacity="0.92" /><path d="M90 38 L78 31 L78 44 L87 48 Z" fill="${accent}" opacity="0.92" /><polygon points="35,16 41,7 50,13 59,7 65,16" fill="#FDE047" stroke="#FEF9C3" stroke-width="0.9" />`;
  } else if (variant.id === 'sentinel') {
    motif = `<polygon points="12,30 20,22 20,68 14,62" fill="${s2}" opacity="0.72" /><polygon points="88,24 81,31 81,55 88,48" fill="${accent}" opacity="0.72" /><polygon points="50,6 54,13 50,17 46,13" fill="#ECFEFF" />`;
  } else if (variant.id === 'transcendent') {
    motif = `<circle cx="50" cy="50" r="40" fill="none" stroke="${accent}" stroke-opacity="0.38" stroke-width="1.4" /><polygon points="73,9 75.5,17.5 84,20 75.5,22.5 73,31 70.5,22.5 62,20 70.5,17.5" fill="#FFFBEB" />`;
  } else if (variant.id === 'celestial') {
    motif = `<path d="M72 14 C50 6, 15 20, 14 51 C13 80, 48 93, 73 84 C52 88, 25 76, 25 50 C25 25, 51 12, 72 14 Z" fill="${accent}" opacity="0.58" />`;
  } else if (variant.id === 'eclipse') {
    motif = `<circle cx="50" cy="49" r="34" fill="#04020B" stroke="${accent}" stroke-width="3.2" stroke-opacity="0.88" /><circle cx="50" cy="49" r="39" fill="none" stroke="#F5F3FF" stroke-width="0.9" stroke-opacity="0.45" />`;
  } else if (variant.id === 'nova') {
    motif = `<polygon points="50,5 56,42 94,50 56,58 50,95 44,58 6,50 44,42" fill="${accent}" fill-opacity="0.30" stroke="${stroke}" stroke-opacity="0.50" stroke-width="0.8" />`;
  } else if (variant.id === 'flame') {
    motif = `<path d="M12 66 C12 42, 22 28, 32 18 C22 36, 20 50, 22 72 Z" fill="${accent}" opacity="0.72" /><path d="M88 64 C88 42, 78 28, 68 18 C78 36, 80 50, 78 70 Z" fill="${s2}" opacity="0.72" />`;
  } else if (variant.id === 'ember') {
    motif = `<polygon points="15,24 19,20 22,25 18,29" fill="${accent}" /><polygon points="82,22 86,18 89,23 85,27" fill="${s1}" /><circle cx="50" cy="50" r="39" fill="none" stroke="${accent}" stroke-opacity="0.30" stroke-width="1.5" stroke-dasharray="6 6" />`;
  } else if (variant.id === 'spark') {
    motif = `<polygon points="80,12 82.2,18.8 89,21 82.2,23.2 80,30 77.8,23.2 71,21 77.8,18.8" fill="${accent}" /><polygon points="18,70 19.8,75.2 25,77 19.8,78.8 18,84 16.2,78.8 11,77 16.2,75.2" fill="${s3}" />`;
  } else if (variant.id === 'winter') {
    motif = `<polygon points="50,8 86,29 86,71 50,92 14,71 14,29" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.5" /><polygon points="50,6 53,12 50,16 47,12" fill="#ECFEFF" />`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <defs>
      <linearGradient id="rx-mg-${variant.id}" x1="18%" y1="12%" x2="86%" y2="88%">
        <stop offset="0%" stop-color="${s1}" />
        <stop offset="50%" stop-color="${s2}" />
        <stop offset="100%" stop-color="${s3}" />
      </linearGradient>
    </defs>
    ${motif}
    <path d="${CORE_R_PATH}" fill="#05060B" transform="translate(2, 2.5)" opacity="0.72" />
    <path d="${CORE_R_PATH}" fill="url(#rx-mg-${variant.id})" fill-rule="evenodd" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round" />
    <path d="M26.5 20.5 H55.5 C65.8 20.5 73.2 26 74 34.2 C70 28.4 63.4 25.5 54 25.5 H31.5 V79 H26.5 V20.5 Z" fill="#FFFFFF" fill-opacity="0.34" />
  </svg>`;
}

async function resolveVariantArtwork(sharp, sourceBuf, variant, crestsDir) {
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

  const crestPath = path.join(crestsDir, `${variant.id}.png`);
  if (fs.existsSync(crestPath)) {
    return {
      artBuf: fs.readFileSync(crestPath),
      isFullBleedSquircle: false,
      fgLogoSize: 344,
      legacyLogoSize: 416,
    };
  }

  return {
    artBuf: Buffer.from(buildMonogramArtworkSvg(variant, 512)),
    isFullBleedSquircle: false,
    fgLogoSize: 336,
    legacyLogoSize: 404,
  };
}

async function generateVariantMasterBuffers(sharp, sourceBuf, variant, crestsDir = path.resolve('public/crests')) {
  const {artBuf, isFullBleedSquircle, fgLogoSize, legacyLogoSize} = await resolveVariantArtwork(
    sharp,
    sourceBuf,
    variant,
    crestsDir
  );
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
      ...(variant.isDefault || isFullBleedSquircle ? [] : [{input: ringOverlay, top: 0, left: 0}]),
      {
        input: resizedLogo,
        top: Math.round((512 - fgLogoSize) / 2),
        left: Math.round((512 - fgLogoSize) / 2),
      },
    ])
    .png()
    .toBuffer();

  // Legacy full launcher bitmap (background + emblem or full-bleed squircle)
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

  // Strip any previously generated alias marker block to stay idempotent
  xml = xml.replace(/\s*<!-- RYUXY_DYNAMIC_ICON_ALIASES_START -->[\s\S]*?<!-- RYUXY_DYNAMIC_ICON_ALIASES_END -->/g, '');

  // Strip android.intent.action.MAIN + android.intent.category.LAUNCHER intent-filter from MainActivity
  // while preserving VIEW/deep-link intent-filters and MainActivity android:exported="true".
  xml = xml.replace(
    /<intent-filter\b[^>]*>(?:(?!<\/intent-filter>)[\s\S])*?<action\s+android:name="android\.intent\.action\.MAIN"\s*\/>(?:(?!<\/intent-filter>)[\s\S])*?<\/intent-filter>\s*/g,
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
