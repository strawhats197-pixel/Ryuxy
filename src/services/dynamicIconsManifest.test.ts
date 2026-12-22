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

test('patchAndroidManifestForDynamicIcons emits exactly 12 unique aliases with ONLY LauncherRyuxy01 enabled and preserves intent filters', () => {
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
  assert.match(
    once,
    /<intent-filter>\s*<action android:name="android\.intent\.action\.SEND" \/>\s*<category android:name="android\.intent\.category\.DEFAULT" \/>\s*<data android:mimeType="text\/plain" \/>\s*<\/intent-filter>/
  );
  assert.match(
    once,
    /<intent-filter>\s*<action android:name="android\.intent\.action\.SEND" \/>\s*<category android:name="android\.intent\.category\.DEFAULT" \/>\s*<data android:mimeType="image\/\*" \/>\s*<\/intent-filter>/
  );

  // Strictly 12 aliases, strictly 1 enabled (LauncherRyuxy01)
  const enabledMatches = once.match(/<activity-alias[\s\S]*?android:enabled="true"/g) || [];
  assert.equal(enabledMatches.length, 1);
  assert.match(once, /com\.ryuxy\.app\.LauncherRyuxy01[\s\S]*?android:enabled="true"/);
  for (let i = 2; i <= 12; i += 1) {
    const num = String(i).padStart(2, '0');
    assert.match(once, new RegExp(`com\\.ryuxy\\.app\\.LauncherRyuxy${num}[\\s\\S]*?android:enabled="false"`));
  }
  for (const oldAlias of ['LauncherDefault', 'LauncherSakura', 'LauncherSummer', 'LauncherFall', 'LauncherWinter']) {
    assert.doesNotMatch(once, new RegExp(`com\\.ryuxy\\.app\\.${oldAlias}`));
  }
  assert.doesNotMatch(once, /<action android:name="android\.intent\.action\.MAIN" \/>[\s\S]*?<\/activity>/);

  // Idempotent on re-run
  const twice = patchAndroidManifestForDynamicIcons(once);
  assert.equal(twice.match(/RYUXY_DYNAMIC_ICON_ALIASES_START/g)?.length, 1);
  assert.equal(twice.match(/RYUXY_SHARE_TARGET_START/g)?.length, 1);
  assert.equal(twice.match(/android\.intent\.action\.SEND/g)?.length, 2);
  assert.equal(twice.match(/<activity-alias/g)?.length, 12);
});

test('runDynamicIconGeneration generates all 12 distinct dragon variants, adaptive XMLs, and purges leftover seasonal mipmaps', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-dynamic-icons-12-'));
  const resDir = path.join(tmpRoot, 'res');
  const manifestPath = path.join(tmpRoot, 'AndroidManifest.xml');
  fs.writeFileSync(manifestPath, SAMPLE_CAPACITOR_MANIFEST, 'utf8');

  // Seed a stale seasonal mipmap to confirm cleanup
  const xxxhdpi = path.join(resDir, 'mipmap-xxxhdpi');
  fs.mkdirSync(xxxhdpi, {recursive: true});
  fs.writeFileSync(path.join(xxxhdpi, 'ic_launcher_sakura_foreground.png'), 'stale');

  try {
    const result = await runDynamicIconGeneration({
      source: path.resolve('public/pwa-512x512.png'),
      resDir,
      manifest: manifestPath,
    });
    assert.equal(result.variantCount, 12);
    assert.equal(fs.existsSync(path.join(xxxhdpi, 'ic_launcher_sakura_foreground.png')), false);

    const anydpi = path.join(resDir, 'mipmap-anydpi-v26');
    const seen = new Set<string>();
    for (let i = 1; i <= 12; i += 1) {
      const num = String(i).padStart(2, '0');
      const fgPath = path.join(xxxhdpi, `ic_launcher_ryuxy_${num}_foreground.png`);
      const iconPath = path.join(xxxhdpi, `ic_launcher_ryuxy_${num}.png`);
      const xmlPath = path.join(anydpi, `ic_launcher_ryuxy_${num}.xml`);
      assert.ok(fs.existsSync(fgPath), `Missing ${fgPath}`);
      assert.ok(fs.existsSync(iconPath), `Missing ${iconPath}`);
      assert.ok(fs.existsSync(xmlPath), `Missing ${xmlPath}`);
      seen.add(fs.readFileSync(iconPath).toString('base64').slice(0, 120));
    }
    assert.equal(seen.size, 12, 'All 12 generated dragon icons must be distinct');
    assert.ok(fs.existsSync(path.join(xxxhdpi, 'ic_launcher.png')));
    assert.ok(fs.existsSync(path.join(anydpi, 'ic_launcher.xml')));
  } finally {
    fs.rmSync(tmpRoot, {recursive: true, force: true});
  }
});

test('runDynamicIconGeneration throws if explicit manifest path is missing', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-dynamic-icons-missing-'));
  try {
    await assert.rejects(
      () =>
        runDynamicIconGeneration({
          source: path.resolve('public/pwa-512x512.png'),
          resDir: path.join(tmpRoot, 'res'),
          manifest: path.join(tmpRoot, 'MissingAndroidManifest.xml'),
        }),
      /AndroidManifest\.xml missing/
    );
  } finally {
    fs.rmSync(tmpRoot, {recursive: true, force: true});
  }
});
