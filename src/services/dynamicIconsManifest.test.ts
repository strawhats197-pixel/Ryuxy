import test from 'node:test';
import assert from 'node:assert/strict';
import {patchAndroidManifestForDynamicIcons} from '../../scripts/generate-dynamic-icons.mjs';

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
  assert.match(once, /com\.ryuxy\.app\.LauncherMonarch[\s\S]*?android:enabled="false"/);
  assert.doesNotMatch(once, /<action android:name="android\.intent\.action\.MAIN" \/>[\s\S]*?<\/activity>/);

  // Idempotent on second pass
  const twice = patchAndroidManifestForDynamicIcons(once);
  assert.equal(twice.match(/RYUXY_DYNAMIC_ICON_ALIASES_START/g)?.length, 1);
  assert.equal(twice.match(/com\.ryuxy\.app\.LauncherMonarch/g)?.length, 1);
});
