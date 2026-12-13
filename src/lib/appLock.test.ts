import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAppLockStorage,
  getAppLockConfig,
  hashAppLockPin,
  setAppLockConfig,
  verifyAppLockPin,
} from './appLock.ts';

function installMockLocalStorage(): () => void {
  const prev = (globalThis as {localStorage?: Storage}).localStorage;
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
  (globalThis as {localStorage?: Storage}).localStorage = mockStorage;
  return () => {
    if (prev === undefined) {
      delete (globalThis as {localStorage?: Storage}).localStorage;
    } else {
      (globalThis as {localStorage?: Storage}).localStorage = prev;
    }
  };
}

test('hashAppLockPin produces versioned pbkdf2 format without colons or dollars in salt', async () => {
  const hashed = await hashAppLockPin('135790', 'uid:with:colons$and$dollars');
  assert.match(hashed, /^uid_with_colons_and_dollars:pbkdf2\$120000\$[0-9a-f]{64}$/);
});

test('setAppLockConfig and verifyAppLockPin round-trip cleanly even when uid contains colons', async () => {
  const restore = installMockLocalStorage();
  try {
    const uid = 'provider:user:42';
    const cfg = await setAppLockConfig(uid, true, '246810');
    assert.equal(cfg.enabled, true);
    assert.ok(cfg.pinHash?.includes(':pbkdf2$120000$'));

    assert.equal(await verifyAppLockPin(uid, '000000'), false);
    assert.equal(await verifyAppLockPin(uid, '246810'), true);
  } finally {
    clearAppLockStorage('provider:user:42');
    restore();
  }
});

test('verifyAppLockPin verifies legacy pbkdf2 format even when stored salt contains colons', async () => {
  const restore = installMockLocalStorage();
  try {
    const uid = 'legacy:uid';
    const legacySalt = 'legacy:uid:deadbeef';
    const encoder = new TextEncoder();
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode('654321'),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: encoder.encode(legacySalt),
        iterations: 120_000,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    const digest = Array.from(new Uint8Array(bits))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    localStorage.setItem(
      'ryuxy_app_lock_v1_legacy_uid',
      JSON.stringify({
        enabled: true,
        pinHash: `${legacySalt}:pbkdf2$120000$${digest}`,
      })
    );

    assert.equal(await verifyAppLockPin(uid, '654321'), true);
    assert.equal(getAppLockConfig(uid).enabled, true);
  } finally {
    clearAppLockStorage('legacy:uid');
    restore();
  }
});
