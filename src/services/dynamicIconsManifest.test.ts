import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  patchAndroidManifestForDynamicIcons,
  runDynamicIconGeneration,
} from '../../scripts/generate-dynamic-icons.mjs';

const SAMPLE_CAPACITOR_MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name">
        <activity
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize"
            android:name=".MainActivity"
            android:label="@string/title_activity_main"
            android:theme="@style/AppTheme.NoActionBarLaunch"
            android:launchMode="singleTop">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <data android:scheme="ryuxy" />
            </intent-filter>
        </activity>
    </application>
</manifest>`;

test('patchAndroidManifestForDynamicIcons enforces singleTask, full configChanges, exported=true, and idempotent launcher aliases', () => {
  const once = patchAndroidManifestForDynamicIcons(SAMPLE_CAPACITOR_MANIFEST);
  assert.match(once, /android:launchMode="singleTask"/);
  assert.doesNotMatch(once, /android:launchMode="singleTop"/);
  assert.match(
    once,
    /android:configChanges="orientation\|keyboardHidden\|keyboard\|screenSize\|locale\|smallestScreenSize\|screenLayout\|uiMode\|navigation"/
  );
  assert.match(once, /<activity[\s\S]*?android:exported="true"/);
  assert.match(once, /<activity[\s\S]*?android:alwaysRetainTaskState="true"/);
  assert.match(once, /android:scheme="ryuxy"/);
  assert.match(once, /com\.ryuxy\.app\.LauncherDefault[\s\S]*?android:enabled="true"/);
  for (const alias of [
    'LauncherMonarch',
    'LauncherSentinel',
    'LauncherTranscendent',
    'LauncherCelestial',
    'LauncherEclipse',
    'LauncherNova',
    'LauncherFlame',
    'LauncherEmber',
    'LauncherSpark',
    'LauncherSummer',
    'LauncherFall',
    'LauncherWinter',
    'LauncherSakura',
  ]) {
    assert.match(once, new RegExp(`com\\.ryuxy\\.app\\.${alias}[\\s\\S]*?android:enabled="false"`));
  }
  assert.doesNotMatch(once, /<action android:name="android\.intent\.action\.MAIN" \/>[\s\S]*?<\/activity>/);

  // Idempotent on second pass
  const twice = patchAndroidManifestForDynamicIcons(once);
  assert.equal(twice.match(/RYUXY_DYNAMIC_ICON_ALIASES_START/g)?.length, 1);
  assert.equal(twice.match(/com\.ryuxy\.app\.LauncherMonarch/g)?.length, 1);
  assert.equal(twice.match(/com\.ryuxy\.app\.LauncherSummer/g)?.length, 1);
  assert.equal(twice.match(/com\.ryuxy\.app\.LauncherFall/g)?.length, 1);
  assert.equal(twice.match(/com\.ryuxy\.app\.LauncherSpark/g)?.length, 1);
});

test('runDynamicIconGeneration generates 14 distinct launcher variants using bespoke squircle icons and crests', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-dynamic-icons-'));
  const resDir = path.join(tmpRoot, 'res');
  const manifestPath = path.join(tmpRoot, 'AndroidManifest.xml');
  fs.writeFileSync(manifestPath, SAMPLE_CAPACITOR_MANIFEST, 'utf8');

  try {
    const result = await runDynamicIconGeneration({
      source: path.resolve('public/pwa-512x512.png'),
      crestsDir: path.resolve('public/crests'),
      resDir,
      manifest: manifestPath,
    });
    assert.equal(result.variantCount, 14);

    const xxxhdpi = path.join(resDir, 'mipmap-xxxhdpi');
    const defaultFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_foreground.png'));
    const monarchFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_monarch_foreground.png'));
    const emberFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_ember_foreground.png'));
    const sparkFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_spark_foreground.png'));
    const flameFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_flame_foreground.png'));
    const summerFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_summer_foreground.png'));
    const fallFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_fall_foreground.png'));
    const winterFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_winter_foreground.png'));
    const sakuraFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_sakura_foreground.png'));
    const transcendentFg = fs.readFileSync(path.join(xxxhdpi, 'ic_launcher_transcendent_foreground.png'));

    assert.notEqual(Buffer.compare(defaultFg, monarchFg), 0);
    assert.notEqual(Buffer.compare(defaultFg, emberFg), 0);
    assert.notEqual(Buffer.compare(defaultFg, sparkFg), 0);
    assert.notEqual(Buffer.compare(defaultFg, flameFg), 0);
    assert.notEqual(Buffer.compare(defaultFg, summerFg), 0);
    assert.notEqual(Buffer.compare(defaultFg, fallFg), 0);
    assert.notEqual(Buffer.compare(defaultFg, winterFg), 0);
    assert.notEqual(Buffer.compare(defaultFg, sakuraFg), 0);
    assert.notEqual(Buffer.compare(monarchFg, transcendentFg), 0);
    assert.notEqual(Buffer.compare(winterFg, sakuraFg), 0);
    assert.notEqual(Buffer.compare(summerFg, fallFg), 0);
  } finally {
    fs.rmSync(tmpRoot, {recursive: true, force: true});
  }
});

test('patchAndroidManifestForDynamicIcons preserves VIEW filter that precedes MAIN filter', () => {
  const viewFirstManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application>
        <activity android:name=".MainActivity">
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:scheme="ryuxy" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`;
  const patched = patchAndroidManifestForDynamicIcons(viewFirstManifest);
  assert.match(patched, /android:name="android\.intent\.action\.VIEW"/);
  assert.match(patched, /android:scheme="ryuxy"/);
  assert.doesNotMatch(patched, /<activity\s[^>]*MainActivity(?:(?!<\/activity>)[\s\S])*?<action android:name="android\.intent\.action\.MAIN"/);
});

test('runDynamicIconGeneration throws if explicit manifest path is missing', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-dynamic-icons-missing-'));
  try {
    await assert.rejects(
      () =>
        runDynamicIconGeneration({
          source: path.resolve('public/pwa-512x512.png'),
          crestsDir: path.resolve('public/crests'),
          resDir: path.join(tmpRoot, 'res'),
          manifest: path.join(tmpRoot, 'MissingAndroidManifest.xml'),
        }),
      /AndroidManifest\.xml missing/
    );
  } finally {
    fs.rmSync(tmpRoot, {recursive: true, force: true});
  }
});
