export interface AppLockConfig {
  enabled: boolean;
  pinHash?: string;
  updatedAt?: number;
}

const APP_LOCK_STORAGE_PREFIX = 'ryuxy_app_lock_v1_';

function storageKeyForUid(uid?: string): string {
  const safeUid = (uid || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${APP_LOCK_STORAGE_PREFIX}${safeUid}`;
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle !== 'undefined') {
    const encoded = new TextEncoder().encode(input);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic mixing if SubtleCrypto is unavailable in non-secure test contexts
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

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashAppLockPin(pin: string, salt = 'ryuxy_vault_pin_v1'): Promise<string> {
  const clean = pin.trim();
  if (!/^\d{6}$/.test(clean)) {
    throw new Error('App Lock PIN must be exactly 6 digits.');
  }
  return sha256Hex(`${salt}:${clean}`);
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
    const salt = `${(uid || 'guest').slice(0, 16)}:${Date.now().toString(36)}`;
    const digest = await hashAppLockPin(clean, salt);
    nextPinHash = `${salt}:${digest}`;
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
  if (!/^\d{6}$/.test(clean)) return false;
  const cfg = getAppLockConfig(uid);
  if (!cfg.pinHash) return false;

  const stored = cfg.pinHash;
  const lastColon = stored.lastIndexOf(':');
  if (lastColon > 0) {
    const salt = stored.slice(0, lastColon);
    const expectedHex = stored.slice(lastColon + 1);
    const candidateHex = await hashAppLockPin(clean, salt);
    return timingSafeEqualString(candidateHex, expectedHex);
  }

  const candidateLegacy = await hashAppLockPin(clean);
  return timingSafeEqualString(candidateLegacy, stored);
}
