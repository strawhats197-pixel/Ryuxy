import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAllowedCorsOrigin,
  isPrivateIpAddress,
  isPublicHttpUrl,
  isTrustedAudioHost,
  validateTrustedGithubExtensionUrl,
} from './serverSecurity';

test('isPublicHttpUrl rejects trailing-dot localhost, metadata, and private/reserved IPs', () => {
  assert.equal(isPublicHttpUrl('http://localhost./api'), null);
  assert.equal(isPublicHttpUrl('https://sub.localhost./path'), null);
  assert.equal(isPublicHttpUrl('http://metadata.google.internal./computeMetadata/v1/'), null);
  assert.equal(isPublicHttpUrl('http://internal.local./health'), null);
  assert.equal(isPublicHttpUrl('http://127.0.0.1/'), null);
  assert.equal(isPublicHttpUrl('http://169.254.169.254/latest/meta-data'), null);
  assert.equal(isPublicHttpUrl('http://[::1]/'), null);
  assert.equal(isPublicHttpUrl('http://[::ffff:127.0.0.1]/'), null);
  assert.equal(isPublicHttpUrl('https://user:pass@example.com/'), null);
  assert.equal(isPublicHttpUrl('ftp://example.com/file'), null);

  const valid = isPublicHttpUrl('https://api.anilist.co/graphql');
  assert.ok(valid instanceof URL);
  assert.equal(valid?.hostname, 'api.anilist.co');
});

test('isPrivateIpAddress detects private IPv4 and IPv6 ranges accurately', () => {
  assert.equal(isPrivateIpAddress('10.0.0.1'), true);
  assert.equal(isPrivateIpAddress('172.16.5.4'), true);
  assert.equal(isPrivateIpAddress('192.168.1.10'), true);
  assert.equal(isPrivateIpAddress('100.64.0.1'), true);
  assert.equal(isPrivateIpAddress('::1'), true);
  assert.equal(isPrivateIpAddress('fe80::1'), true);
  assert.equal(isPrivateIpAddress('fc00::1'), true);
  assert.equal(isPrivateIpAddress('8.8.8.8'), false);
  assert.equal(isPrivateIpAddress('2606:4700:4700::1111'), false);
});

test('isAllowedCorsOrigin gates localhost and .run.app to non-production while preserving Capacitor', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    assert.equal(isAllowedCorsOrigin('http://localhost:3000'), null);
    assert.equal(isAllowedCorsOrigin('http://127.0.0.1:5173'), null);
    assert.equal(isAllowedCorsOrigin('https://attacker.run.app'), null);
    assert.equal(isAllowedCorsOrigin('https://localhost:3000'), null);
    assert.equal(isAllowedCorsOrigin('https://localhost'), 'https://localhost');
    assert.equal(isAllowedCorsOrigin('capacitor://localhost'), 'capacitor://localhost');
    assert.equal(isAllowedCorsOrigin('https://ryuxy.app'), 'https://ryuxy.app');
    assert.equal(isAllowedCorsOrigin('https://ryuxy.app.'), 'https://ryuxy.app.');
    assert.equal(isAllowedCorsOrigin('https://cdn.ryuxy.app'), 'https://cdn.ryuxy.app');

    process.env.NODE_ENV = 'development';
    assert.equal(isAllowedCorsOrigin('http://localhost:3000'), 'http://localhost:3000');
    assert.equal(isAllowedCorsOrigin('http://127.0.0.1:5173'), 'http://127.0.0.1:5173');
    assert.equal(isAllowedCorsOrigin('https://preview.run.app'), 'https://preview.run.app');
  } finally {
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevNodeEnv;
    }
  }
});

test('isTrustedAudioHost and validateTrustedGithubExtensionUrl handle trailing dots cleanly', () => {
  assert.equal(isTrustedAudioHost('rr1---sn.googlevideo.com.', []), true);
  assert.equal(isTrustedAudioHost('evil-googlevideo.com', []), false);

  const direct = validateTrustedGithubExtensionUrl(
    'https://github.com./owner/repo/releases/download/v1/ext.apk',
    'apk',
    false
  );
  assert.ok(direct instanceof URL);

  const nonRedirectCdn = validateTrustedGithubExtensionUrl(
    'https://objects.githubusercontent.com./github-production-release-asset/foo.apk',
    'apk',
    false
  );
  assert.equal(nonRedirectCdn, null);

  const redirectCdn = validateTrustedGithubExtensionUrl(
    'https://objects.githubusercontent.com./github-production-release-asset/foo.apk',
    'apk',
    true
  );
  assert.ok(redirectCdn instanceof URL);
});
