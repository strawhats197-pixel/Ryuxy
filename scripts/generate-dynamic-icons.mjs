#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export const VARIANTS = [
  {id: 'ryuxy_01', num: '01', alias: 'LauncherRyuxy01', file: 'ryuxy_icon_01.png', label: 'Ryuxy', isDefault: true, bgStart: '#F58BB8', bgEnd: '#C82266'},
  {id: 'ryuxy_02', num: '02', alias: 'LauncherRyuxy02', file: 'ryuxy_icon_02.png', label: 'Ryuxy', isDefault: false, bgStart: '#F9A882', bgEnd: '#461C5E'},
  {id: 'ryuxy_03', num: '03', alias: 'LauncherRyuxy03', file: 'ryuxy_icon_03.png', label: 'Ryuxy', isDefault: false, bgStart: '#00F0C8', bgEnd: '#04573D'},
  {id: 'ryuxy_04', num: '04', alias: 'LauncherRyuxy04', file: 'ryuxy_icon_04.png', label: 'Ryuxy', isDefault: false, bgStart: '#8B2CFF', bgEnd: '#320F94'},
  {id: 'ryuxy_05', num: '05', alias: 'LauncherRyuxy05', file: 'ryuxy_icon_05.png', label: 'Ryuxy', isDefault: false, bgStart: '#FF087B', bgEnd: '#3E0D6B'},
  {id: 'ryuxy_06', num: '06', alias: 'LauncherRyuxy06', file: 'ryuxy_icon_06.png', label: 'Ryuxy', isDefault: false, bgStart: '#FB9B18', bgEnd: '#8B220A'},
  {id: 'ryuxy_07', num: '07', alias: 'LauncherRyuxy07', file: 'ryuxy_icon_07.png', label: 'Ryuxy', isDefault: false, bgStart: '#00F0FF', bgEnd: '#1B2D78'},
  {id: 'ryuxy_08', num: '08', alias: 'LauncherRyuxy08', file: 'ryuxy_icon_08.png', label: 'Ryuxy', isDefault: false, bgStart: '#C8CCD0', bgEnd: '#1F2024'},
  {id: 'ryuxy_09', num: '09', alias: 'LauncherRyuxy09', file: 'ryuxy_icon_09.png', label: 'Ryuxy', isDefault: false, bgStart: '#F8FAFC', bgEnd: '#BCC4E0'},
  {id: 'ryuxy_10', num: '10', alias: 'LauncherRyuxy10', file: 'ryuxy_icon_10.png', label: 'Ryuxy', isDefault: false, bgStart: '#D8F500', bgEnd: '#282C1C'},
  {id: 'ryuxy_11', num: '11', alias: 'LauncherRyuxy11', file: 'ryuxy_icon_11.png', label: 'Ryuxy', isDefault: false, bgStart: '#FFE01B', bgEnd: '#EE7D1A'},
  {id: 'ryuxy_12', num: '12', alias: 'LauncherRyuxy12', file: 'ryuxy_icon_12.png', label: 'Ryuxy', isDefault: false, bgStart: '#F81B15', bgEnd: '#520306'},
];

const OLD_UNUSED_ICON_PREFIXES = [
  'ic_launcher_sakura',
  'ic_launcher_summer',
  'ic_launcher_fall',
  'ic_launcher_winter',
  'ic_launcher_newbie',
  'ic_launcher_wanderer',
  'ic_launcher_otaku',
  'ic_launcher_knight',
  'ic_launcher_elite',
  'ic_launcher_emperor',
  'ic_launcher_transcended',
  'ic_launcher_sentinel',
  'ic_launcher_monarch',
  'ic_launcher_default_bg',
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

function getLauncherResourceNames(variant) {
  return {
    icon: `ic_launcher_ryuxy_${variant.num}`,
    roundIcon: `ic_launcher_ryuxy_${variant.num}_round`,
    foreground: `ic_launcher_ryuxy_${variant.num}_foreground`,
    backgroundDrawable: `ic_launcher_ryuxy_${variant.num}_bg`,
  };
}

function buildAdaptiveBackgroundXml(variant) {
  return `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:type="linear"
        android:angle="315"
        android:startColor="${variant.bgStart}"
        android:endColor="${variant.bgEnd}" />
</shape>
`;
}

async function generateVariantMasterBuffers(sharp, sourceBuf, variant) {
  const assetPath = path.resolve('public/app-icons', variant.file);
  const artBuf = fs.existsSync(assetPath) ? fs.readFileSync(assetPath) : sourceBuf;

  // Full-bleed square icon for legacy launcher tiles
  const fullMaster = await sharp(artBuf)
    .resize(512, 512, {kernel: 'lanczos3', fit: 'cover'})
    .png()
    .toBuffer();

  // Adaptive foreground (108dp = 512px, visible 72dp viewport = centered 341px [85..426]).
  // Scale full-bleed art to 360x360 centered (offset 76px => [76..436]) with edge-copy bleed:
  // - Entire visible 72dp circle & squircle viewport sits strictly INSIDE the un-extended artwork (zero seams!)
  // - Dragon snout (90.9%) lands at 152.9px from center — safely inside Android's 66dp circle safe zone (156.5px)
  // - Faint bottom-right corner (>93%) lands outside the 72dp circle & squircle masks
  const fgInnerSize = 360;
  const fgPad = (512 - fgInnerSize) / 2; // 76px each side
  const foregroundMaster = await sharp(fullMaster)
    .resize(fgInnerSize, fgInnerSize, {kernel: 'lanczos3', fit: 'cover'})
    .extend({top: fgPad, bottom: fgPad, left: fgPad, right: fgPad, extendWith: 'copy'})
    .png()
    .toBuffer();

  const roundMask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><circle cx="256" cy="256" r="256" fill="#fff"/></svg>`
  );
  const roundMaster = await sharp(fullMaster)
    .composite([{input: roundMask, blend: 'dest-in'}])
    .png()
    .toBuffer();

  return {foregroundMaster, fullMaster, roundMaster};
}

function removeLeftoverSeasonalResources(resDir) {
  const dirsToScan = [
    ...MIPMAP_DENSITIES.map((d) => path.join(resDir, d.dir)),
    path.join(resDir, 'drawable'),
    path.join(resDir, 'mipmap-anydpi-v26'),
  ];
  for (const dirPath of dirsToScan) {
    if (!fs.existsSync(dirPath)) continue;
    for (const file of fs.readdirSync(dirPath)) {
      if (OLD_UNUSED_ICON_PREFIXES.some((prefix) => file.startsWith(prefix))) {
        try {
          fs.unlinkSync(path.join(dirPath, file));
        } catch {
          // Ignore cleanup errors on read-only paths
        }
      }
    }
  }
}

function writeAdaptiveResources(resDir, variant) {
  const names = getLauncherResourceNames(variant);
  const drawableDir = path.join(resDir, 'drawable');
  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  fs.mkdirSync(drawableDir, {recursive: true});
  fs.mkdirSync(anydpiDir, {recursive: true});

  fs.writeFileSync(
    path.join(drawableDir, `${names.backgroundDrawable}.xml`),
    buildAdaptiveBackgroundXml(variant),
    'utf8'
  );

  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/${names.backgroundDrawable}" />
    <foreground android:drawable="@mipmap/${names.foreground}" />
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anydpiDir, `${names.icon}.xml`), adaptiveXml, 'utf8');
  fs.writeFileSync(path.join(anydpiDir, `${names.roundIcon}.xml`), adaptiveXml, 'utf8');

  if (variant.isDefault) {
    fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
    fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');
  }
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
  removeLeftoverSeasonalResources(resDir);

  for (const variant of VARIANTS) {
    const names = getLauncherResourceNames(variant);
    const {foregroundMaster, fullMaster, roundMaster} = await generateVariantMasterBuffers(
      sharp,
      sourceBuf,
      variant
    );

    for (const density of MIPMAP_DENSITIES) {
      const dirPath = path.join(resDir, density.dir);
      const launcherBuf = await sharp(fullMaster).resize(density.launcherPx, density.launcherPx).png().toBuffer();
      const roundBuf = await sharp(roundMaster).resize(density.launcherPx, density.launcherPx).png().toBuffer();
      const fgBuf = await sharp(foregroundMaster).resize(density.foregroundPx, density.foregroundPx).png().toBuffer();

      fs.writeFileSync(path.join(dirPath, `${names.icon}.png`), launcherBuf);
      fs.writeFileSync(path.join(dirPath, `${names.roundIcon}.png`), roundBuf);
      fs.writeFileSync(path.join(dirPath, `${names.foreground}.png`), fgBuf);

      // Keep default fallback ic_launcher* resources synced to ryuxy_01
      if (variant.isDefault) {
        fs.writeFileSync(path.join(dirPath, 'ic_launcher.png'), launcherBuf);
        fs.writeFileSync(path.join(dirPath, 'ic_launcher_round.png'), roundBuf);
        fs.writeFileSync(path.join(dirPath, 'ic_launcher_foreground.png'), fgBuf);
      }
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
