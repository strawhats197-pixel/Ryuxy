export interface AppLockConfig {
  enabled: boolean;
  pinHash?: string;
  updatedAt?: number;
}

export interface AppLockAttemptState {
  failedAttempts: number;
  lockedUntil: number;
}

export interface AppLockLockoutStatus {
  locked: boolean;
  retryAfterSeconds: number;
  failedAttempts: number;
}

const APP_LOCK_STORAGE_PREFIX = 'ryuxy_app_lock_v1_';
const APP_LOCK_ATTEMPTS_PREFIX = 'ryuxy_app_lock_attempts_v1_';
const PBKDF2_ITERATIONS = 120_000;
const PBKDF2_PREFIX = `pbkdf2$${PBKDF2_ITERATIONS}$`;
const MAX_ATTEMPTS_BEFORE_BACKOFF = 5;

function sanitizeUidPart(uid?: string): string {
  return (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function storageKeyForUid(uid?: string): string {
  return `${APP_LOCK_STORAGE_PREFIX}${sanitizeUidPart(uid)}`;
}

function attemptStorageKeyForUid(uid?: string): string {
  return `${APP_LOCK_ATTEMPTS_PREFIX}${sanitizeUidPart(uid)}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function legacySha256Hex(input: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle !== 'undefined') {
    const encoded = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function pbkdf2Sha256Hex(
  pin: string,
  salt: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const safeIterations = Math.max(100_000, Math.floor(iterations));
  if (typeof globalThis.crypto?.subtle !== 'undefined') {
    const encoder = new TextEncoder();
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      encoder.encode(pin),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: encoder.encode(salt),
        iterations: safeIterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return bytesToHex(new Uint8Array(bits));
  }
  // Fallback stretched mixing when SubtleCrypto is unavailable
  let acc = `${salt}:${pin}`;
  for (let i = 0; i < 1000; i += 1) {
    acc = await legacySha256Hex(`${acc}:${i}`);
  }
  return acc;
}

function generateRandomSalt(): string {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const buf = new Uint8Array(16);
    globalThis.crypto.getRandomValues(buf);
    return bytesToHex(buf);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function readAttemptState(uid?: string): AppLockAttemptState {
  try {
    if (typeof localStorage === 'undefined') {
      return {failedAttempts: 0, lockedUntil: 0};
    }
    const raw = localStorage.getItem(attemptStorageKeyForUid(uid));
    if (!raw) return {failedAttempts: 0, lockedUntil: 0};
    const parsed = JSON.parse(raw) as Partial<AppLockAttemptState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' && Number.isFinite(parsed.failedAttempts)
        ? Math.max(0, Math.floor(parsed.failedAttempts))
        : 0;
    const lockedUntil =
      typeof parsed.lockedUntil === 'number' && Number.isFinite(parsed.lockedUntil)
        ? Math.max(0, Math.floor(parsed.lockedUntil))
        : 0;
    return {failedAttempts, lockedUntil};
  } catch {
    return {failedAttempts: 0, lockedUntil: 0};
  }
}

function writeAttemptState(uid: string | undefined, state: AppLockAttemptState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (state.failedAttempts <= 0 && state.lockedUntil <= 0) {
      localStorage.removeItem(attemptStorageKeyForUid(uid));
    } else {
      localStorage.setItem(attemptStorageKeyForUid(uid), JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function computeLockoutMs(failedAttempts: number): number {
  if (failedAttempts < MAX_ATTEMPTS_BEFORE_BACKOFF) return 0;
  const exponent = Math.min(5, failedAttempts - MAX_ATTEMPTS_BEFORE_BACKOFF);
  return Math.min(15 * 60 * 1000, 30 * 1000 * Math.pow(2, exponent));
}

export function getAppLockLockoutStatus(uid?: string): AppLockLockoutStatus {
  const state = readAttemptState(uid);
  const now = Date.now();
  const remainingMs = Math.max(0, state.lockedUntil - now);
  return {
    locked: remainingMs > 0,
    retryAfterSeconds: remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0,
    failedAttempts: state.failedAttempts,
  };
}

export function clearAppLockStorage(uid?: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(storageKeyForUid(uid));
    localStorage.removeItem(attemptStorageKeyForUid(uid));
  } catch {
    // ignore
  }
}

export async function hashAppLockPin(pin: string, salt?: string): Promise<string> {
  const clean = pin.trim();
  if (!/^\d{6}$/.test(clean)) {
    throw new Error('App Lock PIN must be exactly 6 digits.');
  }
  const safeSalt = (salt ?? generateRandomSalt()).replace(/[:$]/g, '_');
  const digest = await pbkdf2Sha256Hex(clean, safeSalt, PBKDF2_ITERATIONS);
  return `${safeSalt}:${PBKDF2_PREFIX}${digest}`;
}

export function getAppLockConfig(uid?: string): AppLockConfig {
  try {
    if (typeof localStorage === 'undefined') {
      return {enabled: false};
    }
    const raw = localStorage.getItem(storageKeyForUid(uid));
    if (!raw) return {enabled: false};
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    return {
      enabled: Boolean(parsed.enabled && parsed.pinHash),
      ...(typeof parsed.pinHash === 'string' && parsed.pinHash ? {pinHash: parsed.pinHash} : {}),
      ...(typeof parsed.updatedAt === 'number' ? {updatedAt: parsed.updatedAt} : {}),
    };
  } catch {
    return {enabled: false};
  }
}

export async function setAppLockConfig(
  uid: string | undefined,
  enabled: boolean,
  pin?: string
): Promise<AppLockConfig> {
  const current = getAppLockConfig(uid);
  let nextPinHash = current.pinHash;

  if (pin !== undefined) {
    const clean = pin.trim();
    if (!/^\d{6}$/.test(clean)) {
      throw new Error('Enter a valid 6-digit PIN.');
    }
    const uidDigest = (await legacySha256Hex(uid || 'guest')).slice(0, 16);
    const salt = `${uidDigest}_${generateRandomSalt()}`;
    nextPinHash = await hashAppLockPin(clean, salt);
    writeAttemptState(uid, {failedAttempts: 0, lockedUntil: 0});
  }

  if (enabled && !nextPinHash) {
    throw new Error('Set a 6-digit PIN before enabling App Lock.');
  }

  const next: AppLockConfig = {
    enabled: Boolean(enabled && nextPinHash),
    ...(nextPinHash ? {pinHash: nextPinHash} : {}),
    updatedAt: Date.now(),
  };

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(storageKeyForUid(uid), JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota errors
  }

  return next;
}

export async function verifyAppLockPin(uid: string | undefined, pin: string): Promise<boolean> {
  const clean = pin.trim();
  const lockout = getAppLockLockoutStatus(uid);
  if (lockout.locked) {
    return false;
  }

  if (!/^\d{6}$/.test(clean)) {
    return false;
  }

  const cfg = getAppLockConfig(uid);
  if (!cfg.pinHash) return false;

  const stored = cfg.pinHash;
  let matched = false;
  let needsMigration = false;

  const pbkdf2MarkerIdx = stored.lastIndexOf(':pbkdf2$');
  if (pbkdf2MarkerIdx > 0) {
    const salt = stored.slice(0, pbkdf2MarkerIdx);
    const rest = stored.slice(pbkdf2MarkerIdx + 1);
    const parts = rest.split('$');
    const iterations = parseInt(parts[1] || '', 10);
    const expectedHex = parts[2] || '';
    if (expectedHex && Number.isFinite(iterations) && iterations >= 100_000) {
      const candidateHex = await pbkdf2Sha256Hex(clean, salt, iterations);
      matched = timingSafeEqualString(candidateHex, expectedHex);
    }
  } else {
    const lastColon = stored.lastIndexOf(':');
    if (lastColon > 0) {
      const salt = stored.slice(0, lastColon);
      const expectedHex = stored.slice(lastColon + 1);
      const candidatePbkdf2 = await pbkdf2Sha256Hex(clean, salt, PBKDF2_ITERATIONS);
      if (timingSafeEqualString(candidatePbkdf2, expectedHex)) {
        matched = true;
        needsMigration = true;
      } else {
        const candidateLegacy = await legacySha256Hex(`${salt}:${clean}`);
        if (timingSafeEqualString(candidateLegacy, expectedHex)) {
          matched = true;
          needsMigration = true;
        }
      }
    } else {
      const candidatePbkdf2 = await pbkdf2Sha256Hex(clean, 'ryuxy_vault_pin_v1', PBKDF2_ITERATIONS);
      if (timingSafeEqualString(candidatePbkdf2, stored)) {
        matched = true;
        needsMigration = true;
      } else {
        const candidateLegacy = await legacySha256Hex(`ryuxy_vault_pin_v1:${clean}`);
        if (timingSafeEqualString(candidateLegacy, stored)) {
          matched = true;
          needsMigration = true;
        }
      }
    }
  }

  if (matched) {
    writeAttemptState(uid, {failedAttempts: 0, lockedUntil: 0});
    if (needsMigration && cfg.enabled) {
      await setAppLockConfig(uid, cfg.enabled, clean).catch(() => undefined);
    }
    return true;
  }

  const prevAttempts = readAttemptState(uid);
  const nextFailed = prevAttempts.failedAttempts + 1;
  const lockoutMs = computeLockoutMs(nextFailed);
  writeAttemptState(uid, {
    failedAttempts: nextFailed,
    lockedUntil: lockoutMs > 0 ? Date.now() + lockoutMs : 0,
  });
  return false;
}
