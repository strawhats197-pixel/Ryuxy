export interface AppLockConfig {
  enabled: boolean;
  pinHash: string;
}

const PBKDF2_PREFIX = 'pbkdf2_v1';
const PBKDF2_ITERATIONS = 100_000;

function appLockStorageKey(uid?: string | null): string {
  const cleanUid = typeof uid === 'string' ? uid.trim() : '';
  return `ryuxy_app_lock_v1_${cleanUid || 'guest'}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

function fnvHashPin(cleanPin: string): string {
  let hash = 2166136261;
  for (let i = 0; i < cleanPin.length; i += 1) {
    hash ^= cleanPin.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${hash >>> 0}`;
}

async function derivePbkdf2Hex(cleanPin: string, salt: Uint8Array): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(cleanPin),
    {name: 'PBKDF2'},
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function hashLegacySha256AppLockPin(pin: string): Promise<string> {
  const clean = pin.trim();
  const bytes = new TextEncoder().encode(`ryuxy_lock_salt_${clean}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return bytesToHex(new Uint8Array(digest));
}

export async function hashAppLockPin(pin: string): Promise<string> {
  const clean = pin.trim();
  if (!/^\d{6}$/.test(clean)) {
    throw new Error('App Lock PIN must be 6 digits.');
  }
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.subtle !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const salt = new Uint8Array(16);
    crypto.getRandomValues(salt);
    const derivedHex = await derivePbkdf2Hex(clean, salt);
    return `${PBKDF2_PREFIX}$${bytesToHex(salt)}$${derivedHex}`;
  }
  return fnvHashPin(clean);
}

export function getAppLockConfig(uid?: string | null): AppLockConfig {
  try {
    const cleanUid = typeof uid === 'string' ? uid.trim() : '';
    const raw = cleanUid
      ? localStorage.getItem(appLockStorageKey(cleanUid))
      : localStorage.getItem(appLockStorageKey('guest'));
    if (!raw) return {enabled: false, pinHash: ''};
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    return {
      enabled: Boolean(parsed.enabled && parsed.pinHash),
      pinHash: String(parsed.pinHash || ''),
    };
  } catch {
    return {enabled: false, pinHash: ''};
  }
}

export async function setAppLockConfig(
  uid: string | null | undefined,
  enabled: boolean,
  pin?: string
): Promise<AppLockConfig> {
  if (!enabled) {
    const next: AppLockConfig = {enabled: false, pinHash: ''};
    try {
      localStorage.setItem(appLockStorageKey(uid), JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    return next;
  }

  const existing = getAppLockConfig(uid);
  let pinHash = existing.pinHash;
  if (pin !== undefined && pin.trim().length > 0) {
    pinHash = await hashAppLockPin(pin);
  }
  if (!pinHash) {
    throw new Error('Enter a 6-digit PIN to enable App Lock.');
  }
  const next: AppLockConfig = {enabled: true, pinHash};
  try {
    localStorage.setItem(appLockStorageKey(uid), JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export async function verifyAppLockPin(
  uid: string | null | undefined,
  pin: string
): Promise<boolean> {
  const cfg = getAppLockConfig(uid);
  if (!cfg.enabled || !cfg.pinHash) return true;

  const clean = pin.trim();
  if (!/^\d{6}$/.test(clean)) return false;

  const stored = cfg.pinHash.trim();

  if (stored.startsWith(`${PBKDF2_PREFIX}$`)) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    const salt = hexToBytes(saltHex);
    if (!salt || salt.length !== 16 || !/^[0-9a-f]{64}$/i.test(expectedHex)) {
      return false;
    }
    if (typeof crypto === 'undefined' || typeof crypto.subtle === 'undefined') {
      return false;
    }
    const candidateHex = await derivePbkdf2Hex(clean, salt);
    return constantTimeEqualStrings(candidateHex, expectedHex.toLowerCase());
  }

  let legacyMatched = false;
  if (/^[0-9a-f]{64}$/i.test(stored)) {
    if (typeof crypto !== 'undefined' && typeof crypto.subtle !== 'undefined') {
      const legacyHex = await hashLegacySha256AppLockPin(clean);
      legacyMatched = constantTimeEqualStrings(legacyHex, stored.toLowerCase());
    }
  } else if (stored.startsWith('fnv_')) {
    legacyMatched = constantTimeEqualStrings(fnvHashPin(clean), stored);
  }

  if (legacyMatched) {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.subtle !== 'undefined') {
        const upgradedHash = await hashAppLockPin(clean);
        localStorage.setItem(
          appLockStorageKey(uid),
          JSON.stringify({enabled: true, pinHash: upgradedHash} satisfies AppLockConfig)
        );
      }
    } catch {
      // ignore storage migration errors; still allow unlock
    }
    return true;
  }

  return false;
}
