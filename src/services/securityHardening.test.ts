import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPrivateIpAddress,
  isPublicHttpUrl,
  resolveAiConfigFromValues,
  isGraphqlMutation,
  validateTrustedGithubExtensionUrl,
  validateSuwayomiImagePath,
  isTrustedAudioHost,
  isAllowedCorsOrigin,
  sanitizeReleaseTagForFilename,
} from './serverSecurity';
import {
  getAppLockConfig,
  hashAppLockPin,
  hashLegacySha256AppLockPin,
  setAppLockConfig,
  verifyAppLockPin,
} from '../lib/appLock';

test('isPrivateIpAddress blocks IPv4, bracketed IPv6, IPv4-mapped IPv6, NAT64, ULA, and link-local ranges', () => {
  const blocked = [
    '127.0.0.1',
    '10.0.0.1',
    '172.16.0.1',
    '192.168.1.1',
    '100.64.0.1',
    '169.254.169.254',
    '::1',
    '[::1]',
    '::',
    '[::]',
    '[0:0:0:0:0:0:0:1]',
    '[::ffff:127.0.0.1]',
    '::ffff:7f00:1',
    '[::ffff:169.254.169.254]',
    '[fe80::1]',
    'fe80::1%eth0',
    '[fc00::1]',
    '[fd12:3456:789a::1]',
    '64:ff9b::10.0.0.1',
  ];

  for (const addr of blocked) {
    assert.equal(isPrivateIpAddress(addr), true, `Expected ${addr} to be blocked as private`);
  }

  const allowed = ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '[2001:4860:4860::8888]'];
  for (const addr of allowed) {
    assert.equal(isPrivateIpAddress(addr), false, `Expected ${addr} to be public`);
  }
});

test('isPublicHttpUrl rejects bracketed IPv6 literals, localhost, private IPv4, embedded credentials, and non-http schemes', () => {
  const rejected = [
    'http://[::1]:3000/secret',
    'http://[::ffff:169.254.169.254]/latest/meta-data/',
    'https://[fc00::1]/internal',
    'https://[fe80::1]/link-local',
    'http://127.0.0.1:8080/api',
    'http://localhost/admin',
    'https://sub.localhost/test',
    'https://service.internal/v1',
    'https://user:pass@example.com/resource',
    'file:///etc/passwd',
    'javascript:alert(1)',
  ];

  for (const url of rejected) {
    assert.equal(isPublicHttpUrl(url), null, `Expected ${url} to be rejected`);
  }

  const valid = isPublicHttpUrl('https://cdn.example.org/manga/page1.jpg');
  assert.ok(valid);
  assert.equal(valid.hostname, 'cdn.example.org');
});

test('resolveAiConfigFromValues never leaks GEMINI_API_KEY when custom Base URL or non-Gemini provider is requested', () => {
  const secretGemini = 'AIzaSyFakeServerSecretKey123456';

  assert.throws(() => {
    resolveAiConfigFromValues({
      envGeminiKey: secretGemini,
      rawProvider: 'custom',
      rawBaseUrl: 'https://attacker.example/v1',
      defaultGeminiModel: 'gemini-3.5-flash-lite',
    });
  }, /explicit user API key is required/i);

  assert.throws(() => {
    resolveAiConfigFromValues({
      envGeminiKey: secretGemini,
      rawProvider: 'openrouter',
      defaultGeminiModel: 'gemini-3.5-flash-lite',
    });
  }, /explicit user API key is required/i);

  assert.throws(() => {
    resolveAiConfigFromValues({
      envGeminiKey: secretGemini,
      rawProvider: 'gemini',
      rawBaseUrl: 'https://evil-collector.example/v1',
      defaultGeminiModel: 'gemini-3.5-flash-lite',
    });
  }, /explicit user API key is required/i);

  // Explicit user key + custom URL succeeds with user's key, never server Gemini key
  const customWithUserKey = resolveAiConfigFromValues({
    headerKey: 'sk-user-key-999',
    envGeminiKey: secretGemini,
    rawProvider: 'custom',
    rawBaseUrl: 'https://api.openai.com/v1',
    defaultGeminiModel: 'gemini-3.5-flash-lite',
  });
  assert.ok(customWithUserKey);
  assert.equal(customWithUserKey.apiKey, 'sk-user-key-999');
  assert.equal(customWithUserKey.provider, 'custom');

  // Default server Gemini without custom baseUrl still uses envGeminiKey
  const defaultGemini = resolveAiConfigFromValues({
    envGeminiKey: secretGemini,
    rawProvider: 'gemini',
    defaultGeminiModel: 'gemini-3.5-flash-lite',
  });
  assert.ok(defaultGemini);
  assert.equal(defaultGemini.apiKey, secretGemini);
  assert.equal(defaultGemini.provider, 'gemini');
});

test('isGraphqlMutation rejects mutations/subscriptions including bypassed comment/multi-op payloads while allowing queries', () => {
  assert.equal(isGraphqlMutation('mutation { setSettings { id } }'), true);
  assert.equal(isGraphqlMutation('# harmless query\nmutation SetRepos { setSettings { id } }'), true);
  assert.equal(isGraphqlMutation('query Safe { viewer { id } } mutation Evil { deleteAll }'), true);
  assert.equal(isGraphqlMutation('subscription LiveUpdates { ping }'), true);
  assert.equal(isGraphqlMutation('query UnclosedString { search(q: "abc) { id } }'), true);

  assert.equal(isGraphqlMutation('query GetSources { sources { nodes { id name } } }'), false);
  assert.equal(
    isGraphqlMutation('# comment mentioning mutation\nquery Search($q: String) { search(query: "mutation") { id } }'),
    false
  );
});

test('validateTrustedGithubExtensionUrl only permits HTTPS GitHub hosts and expected paths', () => {
  assert.ok(
    validateTrustedGithubExtensionUrl(
      'https://raw.githubusercontent.com/keiyoushi/extensions/repo/index.min.json',
      'repo'
    )
  );
  assert.ok(
    validateTrustedGithubExtensionUrl(
      'https://raw.githubusercontent.com/keiyoushi/extensions/repo/apk/tachiyomi-en.mangadex-v1.4.212.apk',
      'apk'
    )
  );
  assert.equal(
    validateTrustedGithubExtensionUrl('http://raw.githubusercontent.com/a/b/index.json', 'repo'),
    null
  );
  assert.equal(
    validateTrustedGithubExtensionUrl('https://evil.example.com/malicious.apk', 'apk'),
    null
  );
  assert.equal(
    validateTrustedGithubExtensionUrl(
      'https://objects.githubusercontent.com/asset/foo.apk',
      'apk',
      false
    ),
    null
  );
  assert.ok(
    validateTrustedGithubExtensionUrl(
      'https://objects.githubusercontent.com/asset/foo.apk',
      'apk',
      true
    )
  );
});

test('validateSuwayomiImagePath prevents path traversal, protocol smuggling, and origin mismatch', () => {
  const base = 'https://suwayomi.example.org';
  const ok = validateSuwayomiImagePath(base, '/api/v1/extension/icon/test.png');
  assert.ok(ok);
  assert.equal(ok.origin, 'https://suwayomi.example.org');

  assert.equal(validateSuwayomiImagePath(base, '//evil.com/api/icon.png'), null);
  assert.equal(validateSuwayomiImagePath(base, '/api/v1/../admin/secret'), null);
  assert.equal(validateSuwayomiImagePath(base, '/not-api/secret'), null);
  assert.equal(validateSuwayomiImagePath(base, '/api/v1/test\\..\\foo'), null);
  assert.equal(validateSuwayomiImagePath(base, '/api/v1/@evil.com'), null);
});

test('isTrustedAudioHost allowlists known audio CDNs and configured Piped/Invidious hosts only', () => {
  assert.equal(isTrustedAudioHost('audio-ssl.itunes.apple.com'), true);
  assert.equal(isTrustedAudioHost('rr1---sn-4g5e6nsz.googlevideo.com'), true);
  assert.equal(isTrustedAudioHost('discoveryprovider.audius.co'), true);
  assert.equal(isTrustedAudioHost('pipedapi.kavin.rocks', ['pipedapi.kavin.rocks']), true);
  assert.equal(isTrustedAudioHost('169.254.169.254'), false);
  assert.equal(isTrustedAudioHost('evil.example.com'), false);
});

import {computeEffectiveXp} from './appMeta';
import {
  DEFAULT_RENDER_BACKEND_URL,
  parseAndValidateVaultBackup,
  resolveRenderBackendBaseUrl,
} from './part2Logic';
import {getValidSpotifyAccessToken} from './spotifyAuth';

test('computeEffectiveXp preserves explicit 0 seasonalXP and only falls back when undefined/null', () => {
  const resetSeason = computeEffectiveXp({
    seasonalXP: 0,
    lifetimeXP: 12450,
    episodesWatched: 20,
  });
  assert.equal(resetSeason.lifetimeXp, 12450);
  assert.equal(resetSeason.seasonalXp, 0);
  assert.equal(resetSeason.usedFallback, false);

  const missingSeasonal = computeEffectiveXp({
    seasonalXP: undefined,
    lifetimeXP: 8200,
  });
  assert.equal(missingSeasonal.seasonalXp, 8200);
});

test('parseAndValidateVaultBackup accepts http/https/tg URLs and rejects unsafe schemes across customLinks, mangaExtensions, and coverImage', () => {
  const raw = JSON.stringify({
    version: 2,
    watchlist: [
      {anilistId: 1, title: 'Safe Show', coverImage: 'https://cdn.example.com/a.jpg'},
      {anilistId: 2, title: 'XSS Show', coverImage: 'javascript:alert(1)'},
      {anilistId: 3, title: 'Data Show', coverImage: 'data:text/html,<script>alert(1)</script>'},
    ],
    customLinks: [
      {id: '1', animeTitle: 'A', buttonLabel: 'TG', url: 'tg://resolve?domain=ryuxy', coverImage: 'https://cdn.example.com/b.jpg'},
      {id: '2', animeTitle: 'B', buttonLabel: 'Web', url: 'https://stream.example.com/watch', coverImage: 'javascript:void(0)'},
      {id: '3', animeTitle: 'C', buttonLabel: 'Bad', url: 'javascript:alert(2)'},
    ],
    mangaExtensions: [
      {id: 'e1', name: 'SafeExt', urlTemplate: 'https://manga.example.com/{query}', enabled: true},
      {id: 'e2', name: 'EvilExt', urlTemplate: 'file:///etc/passwd', enabled: true},
    ],
  });

  const res = parseAndValidateVaultBackup(raw);
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.data.watchlist[0].coverImage, 'https://cdn.example.com/a.jpg');
  assert.equal(res.data.watchlist[1].coverImage, undefined);
  assert.equal(res.data.watchlist[2].coverImage, undefined);

  assert.equal(res.data.customLinks?.length, 2);
  assert.equal(res.data.customLinks?.[0].url, 'tg://resolve?domain=ryuxy');
  assert.equal(res.data.customLinks?.[1].url, 'https://stream.example.com/watch');
  assert.equal(res.data.customLinks?.[1].coverImage, undefined);

  assert.equal(res.data.mangaExtensions?.length, 1);
  assert.equal(res.data.mangaExtensions?.[0].name, 'SafeExt');
});

test('getValidSpotifyAccessToken shares single refresh request across concurrent calls and returns null on failure', async () => {
  const store = new Map<string, string>();
  const origLocalStorage = (globalThis as {localStorage?: unknown}).localStorage;
  const origFetch = globalThis.fetch;

  (globalThis as {localStorage: unknown}).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
  };

  try {
    store.set(
      'ryuxy_spotify_session_v1',
      JSON.stringify({
        accessToken: 'expired-token',
        refreshToken: 'refresh-1',
        expiresAt: Date.now() - 60_000,
        clientId: 'client-1',
      })
    );

    let fetchCount = 0;
    globalThis.fetch = (async () => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 20));
      return {
        ok: true,
        status: 200,
        json: async () => ({
          access_token: 'fresh-token',
          refresh_token: 'refresh-2',
          expires_in: 3600,
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const [t1, t2, t3] = await Promise.all([
      getValidSpotifyAccessToken(),
      getValidSpotifyAccessToken(),
      getValidSpotifyAccessToken(),
    ]);
    assert.equal(fetchCount, 1);
    assert.equal(t1, 'fresh-token');
    assert.equal(t2, 'fresh-token');
    assert.equal(t3, 'fresh-token');

    // Now test failure never returns expired token
    store.set(
      'ryuxy_spotify_session_v1',
      JSON.stringify({
        accessToken: 'expired-token-2',
        refreshToken: 'refresh-fail',
        expiresAt: Date.now() - 60_000,
        clientId: 'client-1',
      })
    );
    globalThis.fetch = (async () => {
      throw new Error('Network offline');
    }) as typeof fetch;

    const failedToken = await getValidSpotifyAccessToken();
    assert.equal(failedToken, null);
  } finally {
    if (origLocalStorage === undefined) {
      delete (globalThis as {localStorage?: unknown}).localStorage;
    } else {
      (globalThis as {localStorage: unknown}).localStorage = origLocalStorage;
    }
    globalThis.fetch = origFetch;
  }
});

test('isAllowedCorsOrigin allows only explicit origins and rejects wildcard suffix domains', () => {
  const env = {
    APP_URL: 'https://custom.ryuxy.example/app',
    ALLOWED_ORIGINS: 'https://staging.ryuxy.example, http://localhost:4173',
  };

  assert.equal(isAllowedCorsOrigin('https://ryuxy.onrender.com', env), 'https://ryuxy.onrender.com');
  assert.equal(isAllowedCorsOrigin('http://localhost:3000', env), 'http://localhost:3000');
  assert.equal(isAllowedCorsOrigin('http://localhost:5173', env), 'http://localhost:5173');
  assert.equal(isAllowedCorsOrigin('https://localhost', env), 'https://localhost');
  assert.equal(isAllowedCorsOrigin('capacitor://localhost', env), 'capacitor://localhost');
  assert.equal(isAllowedCorsOrigin('https://custom.ryuxy.example', env), 'https://custom.ryuxy.example');
  assert.equal(isAllowedCorsOrigin('https://staging.ryuxy.example', env), 'https://staging.ryuxy.example');
  assert.equal(isAllowedCorsOrigin('http://localhost:4173', env), 'http://localhost:4173');

  const rejected = [
    undefined,
    '',
    'https://attacker.onrender.com',
    'https://attacker.run.app',
    'https://attacker.web.app',
    'https://attacker.firebaseapp.com',
    'https://attacker.google.com',
    'http://localhost:9999',
    'https://127.0.0.1:3000',
    'https://ryuxy.onrender.com/evil',
  ];
  for (const bad of rejected) {
    assert.equal(isAllowedCorsOrigin(bad, env), null, `Expected origin ${String(bad)} to be rejected`);
  }
});

test('App Lock uses salted PBKDF2, isolates uid from guest, clears pinHash on disable, and auto-migrates legacy hashes', async () => {
  const store = new Map<string, string>();
  const origLocalStorage = (globalThis as {localStorage?: unknown}).localStorage;

  (globalThis as {localStorage: unknown}).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
  };

  try {
    const h1 = await hashAppLockPin('194726');
    const h2 = await hashAppLockPin('194726');
    assert.match(h1, /^pbkdf2_v1\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    assert.notEqual(h1, h2);

    // Guest lock does not bleed into signed-in uid
    await setAppLockConfig(null, true, '112233');
    assert.equal(getAppLockConfig(null).enabled, true);
    assert.equal(getAppLockConfig('uid_alpha').enabled, false);
    assert.equal(getAppLockConfig('uid_alpha').pinHash, '');

    // Set PBKDF2 lock for uid_alpha and verify
    await setAppLockConfig('uid_alpha', true, '654321');
    assert.equal(await verifyAppLockPin('uid_alpha', '654321'), true);
    assert.equal(await verifyAppLockPin('uid_alpha', '000000'), false);

    // Disabling clears pinHash
    const disabled = await setAppLockConfig('uid_alpha', false);
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.pinHash, '');
    assert.equal(getAppLockConfig('uid_alpha').pinHash, '');

    // Legacy SHA-256 hash verifies and auto-migrates to pbkdf2_v1
    const legacySha = await hashLegacySha256AppLockPin('246810');
    store.set(
      'ryuxy_app_lock_v1_uid_legacy_sha',
      JSON.stringify({enabled: true, pinHash: legacySha})
    );
    assert.equal(await verifyAppLockPin('uid_legacy_sha', '246810'), true);
    const migratedSha = getAppLockConfig('uid_legacy_sha').pinHash;
    assert.match(migratedSha, /^pbkdf2_v1\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    assert.equal(await verifyAppLockPin('uid_legacy_sha', '246810'), true);

    // Legacy FNV hash verifies and auto-migrates to pbkdf2_v1
    const fnvPin = '135790';
    let fnvHash = 2166136261;
    for (let i = 0; i < fnvPin.length; i += 1) {
      fnvHash ^= fnvPin.charCodeAt(i);
      fnvHash = Math.imul(fnvHash, 16777619);
    }
    store.set(
      'ryuxy_app_lock_v1_uid_legacy_fnv',
      JSON.stringify({enabled: true, pinHash: `fnv_${fnvHash >>> 0}`})
    );
    assert.equal(await verifyAppLockPin('uid_legacy_fnv', '135790'), true);
    const migratedFnv = getAppLockConfig('uid_legacy_fnv').pinHash;
    assert.match(migratedFnv, /^pbkdf2_v1\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  } finally {
    if (origLocalStorage === undefined) {
      delete (globalThis as {localStorage?: unknown}).localStorage;
    } else {
      (globalThis as {localStorage: unknown}).localStorage = origLocalStorage;
    }
  }
});

test('sanitizeReleaseTagForFilename strips path traversal and resolveRenderBackendBaseUrl ignores bare onrender.com placeholder', () => {
  assert.equal(sanitizeReleaseTagForFilename('v3.3.3'), 'v3.3.3');
  assert.equal(sanitizeReleaseTagForFilename('../../etc/passwd'), '____etc_passwd');
  assert.equal(sanitizeReleaseTagForFilename('   '), 'latest');
  assert.ok(!/[\/\\]|\.\./.test(sanitizeReleaseTagForFilename('../foo/bar\\baz')));

  assert.equal(resolveRenderBackendBaseUrl(undefined), DEFAULT_RENDER_BACKEND_URL);
  assert.equal(resolveRenderBackendBaseUrl(''), DEFAULT_RENDER_BACKEND_URL);
  assert.equal(resolveRenderBackendBaseUrl('https://onrender.com'), DEFAULT_RENDER_BACKEND_URL);
  assert.equal(resolveRenderBackendBaseUrl('https://onrender.com/'), DEFAULT_RENDER_BACKEND_URL);
  assert.equal(
    resolveRenderBackendBaseUrl('https://ryuxy.onrender.com/api/health'),
    'https://ryuxy.onrender.com'
  );
  assert.equal(
    resolveRenderBackendBaseUrl('https://staging-ryuxy.onrender.com/'),
    'https://staging-ryuxy.onrender.com'
  );
  assert.equal(resolveRenderBackendBaseUrl('javascript:alert(1)'), DEFAULT_RENDER_BACKEND_URL);
});

