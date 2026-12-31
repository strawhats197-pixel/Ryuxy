import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MANDATORY_UPDATE_WINDOW_MS,
  MONARCH_UID,
  MS_PER_DAY,
  buildReleaseGatePayload,
  compareSemverTags,
  evaluateMandatoryUpdateStatus,
  isLocalOrPreviewHost,
  isMonarchUid,
  isStagedBuildNewer,
  parseReleaseGateDoc,
} from './releaseGate.ts';

describe('releaseGate helpers', () => {
  it('compares semantic versions properly', () => {
    assert.equal(compareSemverTags('v3.4.0', 'v3.3.3'), 1);
    assert.equal(compareSemverTags('v3.3.33', 'v3.3.4'), 1);
    assert.equal(compareSemverTags('3.3.3', 'v3.3.3'), 0);
    assert.equal(compareSemverTags('v3.2.9', 'v3.3.3'), -1);
    assert.equal(compareSemverTags('v3.4.0', 'v3.4.0-beta.1'), 1);
  });

  it('shows standard update banner days 0-9 and countdown when <=5 days remain', () => {
    const t0 = 1_700_000_000_000;
    const gate = buildReleaseGatePayload({
      tagName: 'v3.4.0',
      apkUrl: 'https://example.com/app.apk',
      releaseNotes: 'Big polish release',
      approvedBy: MONARCH_UID,
      nowMs: t0,
    });

    const day2 = evaluateMandatoryUpdateStatus({
      installedVersion: 'v3.3.3',
      gate,
      isMonarch: false,
      hostname: 'ryuxyapp.vercel.app',
      nowMs: t0 + 2 * MS_PER_DAY,
    });
    assert.equal(day2.updateAvailable, true);
    assert.equal(day2.isLocked, false);
    assert.equal(day2.showCountdown, false);
    assert.equal(day2.daysRemaining, 13);

    const day12 = evaluateMandatoryUpdateStatus({
      installedVersion: 'v3.3.3',
      gate,
      isMonarch: false,
      hostname: 'ryuxyapp.vercel.app',
      nowMs: t0 + 12 * MS_PER_DAY,
    });
    assert.equal(day12.updateAvailable, true);
    assert.equal(day12.isLocked, false);
    assert.equal(day12.showCountdown, true);
    assert.equal(day12.daysRemaining, 3);
  });

  it('locks regular users on day 15+ while exempting Monarch and preview/local hosts', () => {
    const t0 = 1_700_000_000_000;
    const gate = parseReleaseGateDoc({
      approvedTag: 'v3.5.0',
      approvedVersion: '3.5.0',
      approvedApkUrl: 'https://example.com/v3.5.0.apk',
      releaseNotes: 'Required update',
      approvedAt: t0,
      approvedBy: MONARCH_UID,
    });
    assert.ok(gate);

    const day15Regular = evaluateMandatoryUpdateStatus({
      installedVersion: 'v3.3.3',
      gate,
      isMonarch: false,
      hostname: 'ryuxyapp.vercel.app',
      nowMs: t0 + MANDATORY_UPDATE_WINDOW_MS + 1000,
    });
    assert.equal(day15Regular.isLocked, true);
    assert.equal(day15Regular.daysRemaining, 0);

    const day15Monarch = evaluateMandatoryUpdateStatus({
      installedVersion: 'v3.3.3',
      gate,
      isMonarch: true,
      hostname: 'ryuxyapp.vercel.app',
      nowMs: t0 + MANDATORY_UPDATE_WINDOW_MS * 2,
    });
    assert.equal(day15Monarch.isLocked, false);
    assert.equal(day15Monarch.isExempt, true);

    const day15Local = evaluateMandatoryUpdateStatus({
      installedVersion: 'v3.3.3',
      gate,
      isMonarch: false,
      hostname: 'localhost',
      nowMs: t0 + MANDATORY_UPDATE_WINDOW_MS * 2,
    });
    assert.equal(day15Local.isLocked, false);
    assert.equal(day15Local.isExempt, true);
    assert.equal(isLocalOrPreviewHost('ais-dev-abc.asia-northeast1.run.app'), true);
    assert.equal(isMonarchUid(MONARCH_UID), true);
    assert.equal(isMonarchUid('other-user'), false);
  });

  it('fails open when gate is missing or approvedAt is invalid', () => {
    const missing = evaluateMandatoryUpdateStatus({
      installedVersion: 'v3.3.3',
      gate: null,
      isMonarch: false,
      hostname: 'ryuxyapp.vercel.app',
    });
    assert.equal(missing.isLocked, false);
    assert.equal(missing.updateAvailable, false);

    const badDate = evaluateMandatoryUpdateStatus({
      installedVersion: 'v3.3.3',
      gate: {
        approvedTag: 'v3.4.0',
        approvedVersion: '3.4.0',
        approvedApkUrl: '',
        releaseNotes: '',
        approvedAt: 0,
        approvedBy: MONARCH_UID,
      },
      isMonarch: false,
      hostname: 'ryuxyapp.vercel.app',
    });
    assert.equal(badDate.updateAvailable, true);
    assert.equal(badDate.isLocked, false);
  });

  it('detects newer staged GitHub builds accurately', () => {
    assert.equal(isStagedBuildNewer('v3.4.0', null), true);
    assert.equal(isStagedBuildNewer('v3.4.0', 'v3.3.3'), true);
    assert.equal(isStagedBuildNewer('v3.3.3', 'v3.3.3'), false);
    assert.equal(isStagedBuildNewer('v3.3.2', 'v3.3.3'), false);
  });

  it('persists optional apk size and valid sha256 while remaining backward-compatible', () => {
    const validSha = 'a'.repeat(64);
    const withMeta = buildReleaseGatePayload({
      tagName: 'v3.6.0',
      apkUrl: 'https://github.com/strawhats197-pixel/Ryuxy-Releases/releases/download/v3.6.0/Ryuxy-v3.6.0.apk',
      apkSizeBytes: 28_450_123.6,
      apkSha256: validSha.toUpperCase(),
      releaseNotes: 'Speed fix',
      approvedBy: MONARCH_UID,
      nowMs: 1_700_000_000_000,
    });
    assert.equal(withMeta.approvedApkSizeBytes, 28_450_124);
    assert.equal(withMeta.approvedApkSha256, validSha);

    const parsedWithMeta = parseReleaseGateDoc(withMeta);
    assert.equal(parsedWithMeta?.approvedApkSizeBytes, 28_450_124);
    assert.equal(parsedWithMeta?.approvedApkSha256, validSha);

    const legacy = parseReleaseGateDoc({
      approvedTag: 'v3.5.0',
      approvedVersion: '3.5.0',
      approvedApkUrl: 'https://github.com/strawhats197-pixel/Ryuxy-Releases/releases/download/v3.5.0/Ryuxy-v3.5.0.apk',
      releaseNotes: 'Legacy',
      approvedAt: 1_700_000_000_000,
      approvedBy: MONARCH_UID,
      approvedApkSizeBytes: -5,
      approvedApkSha256: 'not-a-sha',
    });
    assert.ok(legacy);
    assert.equal(legacy.approvedApkSizeBytes, undefined);
    assert.equal(legacy.approvedApkSha256, undefined);
  });
});
