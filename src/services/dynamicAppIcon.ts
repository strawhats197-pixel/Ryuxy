import {Capacitor, registerPlugin} from '@capacitor/core';
import {AndroidAppIconVariant} from '../types/anime';

interface DynamicAppIconBridge {
  setIcon(options: {icon: AndroidAppIconVariant}): Promise<{applied?: boolean; activeIcon?: string}>;
  getActiveIcon(): Promise<{activeIcon?: string; supported?: boolean}>;
}

const DynamicAppIconPlugin = registerPlugin<DynamicAppIconBridge>('DynamicAppIcon');

export type IconRotationsPerDay = 3 | 4;

export interface AppIconVariantMeta {
  id: AndroidAppIconVariant;
  index: number;
  label: string;
  subtitle: string;
  primary: string;
  secondary: string;
  ring: string;
}

export const ANDROID_APP_ICON_VARIANTS: readonly AppIconVariantMeta[] = [
  {id: 'ryuxy_01', index: 0, label: 'Icon 1', subtitle: 'Rose Flame', primary: '#F58BB8', secondary: '#C82266', ring: 'rgba(244, 114, 182, 0.50)'},
  {id: 'ryuxy_02', index: 1, label: 'Icon 2', subtitle: 'Sunset Plum', primary: '#F9A882', secondary: '#461C5E', ring: 'rgba(244, 134, 120, 0.48)'},
  {id: 'ryuxy_03', index: 2, label: 'Icon 3', subtitle: 'Mint Jade', primary: '#00F0C8', secondary: '#04573D', ring: 'rgba(16, 224, 176, 0.48)'},
  {id: 'ryuxy_04', index: 3, label: 'Icon 4', subtitle: 'Royal Violet', primary: '#8B2CFF', secondary: '#320F94', ring: 'rgba(155, 77, 255, 0.50)'},
  {id: 'ryuxy_05', index: 4, label: 'Icon 5', subtitle: 'Neon Fuchsia', primary: '#FF087B', secondary: '#3E0D6B', ring: 'rgba(244, 63, 165, 0.50)'},
  {id: 'ryuxy_06', index: 5, label: 'Icon 6', subtitle: 'Amber Blaze', primary: '#FB9B18', secondary: '#8B220A', ring: 'rgba(249, 115, 22, 0.50)'},
  {id: 'ryuxy_07', index: 6, label: 'Icon 7', subtitle: 'Cyber Cyan', primary: '#00F0FF', secondary: '#1B2D78', ring: 'rgba(34, 211, 238, 0.50)'},
  {id: 'ryuxy_08', index: 7, label: 'Icon 8', subtitle: 'Obsidian Mono', primary: '#C8CCD0', secondary: '#1F2024', ring: 'rgba(203, 213, 225, 0.36)'},
  {id: 'ryuxy_09', index: 8, label: 'Icon 9', subtitle: 'Frost Indigo', primary: '#E2E8F0', secondary: '#818CF8', ring: 'rgba(165, 180, 252, 0.44)'},
  {id: 'ryuxy_10', index: 9, label: 'Icon 10', subtitle: 'Acid Lime', primary: '#D8F500', secondary: '#3F4A18', ring: 'rgba(190, 242, 100, 0.44)'},
  {id: 'ryuxy_11', index: 10, label: 'Icon 11', subtitle: 'Solar Gold', primary: '#FFE01B', secondary: '#EE7D1A', ring: 'rgba(251, 191, 36, 0.50)'},
  {id: 'ryuxy_12', index: 11, label: 'Icon 12', subtitle: 'Crimson Core', primary: '#F81B15', secondary: '#520306', ring: 'rgba(239, 68, 68, 0.52)'},
] as const;

export const DEFAULT_APP_ICON_VARIANT: AndroidAppIconVariant = 'ryuxy_01';

const VALID_APP_ICON_SET = new Set<string>(ANDROID_APP_ICON_VARIANTS.map((v) => v.id));

/**
 * Normalizes any stored, legacy, or removed app icon ID into one of the
 * 12 supported full-bleed minimalist dragon icons (falling back to ryuxy_01).
 */
export function normalizeAppIconVariant(raw?: string | null): AndroidAppIconVariant {
  const key = String(raw || '').trim().toLowerCase();
  if (VALID_APP_ICON_SET.has(key)) {
    return key as AndroidAppIconVariant;
  }
  return DEFAULT_APP_ICON_VARIANT;
}

export function getIconVariantByIndex(index: number): AndroidAppIconVariant {
  const count = ANDROID_APP_ICON_VARIANTS.length;
  const wrapped = ((Math.floor(index) % count) + count) % count;
  return ANDROID_APP_ICON_VARIANTS[wrapped].id;
}

export function getIconIndexByVariant(id: AndroidAppIconVariant): number {
  const found = ANDROID_APP_ICON_VARIANTS.find((v) => v.id === id);
  return found ? found.index : 0;
}

// ============================================================================
// Automatic 12-Icon Time-of-Day Rotation Engine (localStorage-only, zero Firestore)
// ============================================================================

export const ICON_ROTATION_STORAGE_KEY = 'ryuxy_dyn_icon_state_v1';
export const ICON_ROTATION_CHANGED_EVENT = 'ryuxy:icon-rotation-changed';

export interface IconRotationState {
  lastSlotKey: string | null;
  currentIconIndex: number; // 0..11
  autoRotateEnabled: boolean; // true by default
  rotationsPerDay: IconRotationsPerDay; // 4 by default, or 3
}

export interface RotationSlotInfo {
  slotIndex: number;
  slotKey: string;
  windowStartHour: number;
  nextChangeHour: number;
  nextChangeDate: Date;
  nextChangeLabel: string;
}

export interface RotationEvaluationResult {
  changed: boolean;
  shouldPersist: boolean;
  nextState: IconRotationState;
  iconId: AndroidAppIconVariant;
  slotInfo: RotationSlotInfo;
}

export function createDefaultIconRotationState(): IconRotationState {
  return {
    lastSlotKey: null,
    currentIconIndex: 0,
    autoRotateEnabled: true,
    rotationsPerDay: 4,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatHourLabel(hour24: number): string {
  const h = ((Math.floor(hour24) % 24) + 24) % 24;
  if (h === 0) return '12:00 AM';
  if (h === 12) return '12:00 PM';
  return h < 12 ? `${h}:00 AM` : `${h - 12}:00 PM`;
}

/**
 * Computes the local time-of-day rotation slot key and next transition time.
 * - 4x daily: 00:00–05:59, 06:00–11:59, 12:00–17:59, 18:00–23:59
 * - 3x daily: 00:00–07:59, 08:00–15:59, 16:00–23:59
 */
export function getRotationSlotInfo(
  now: Date = new Date(),
  rotationsPerDay: IconRotationsPerDay = 4
): RotationSlotInfo {
  const perDay: IconRotationsPerDay = rotationsPerDay === 3 ? 3 : 4;
  const windowHours = perDay === 3 ? 8 : 6;
  const hour = now.getHours();
  const slotIndex = Math.floor(hour / windowHours);
  const windowStartHour = slotIndex * windowHours;
  const rawNextHour = windowStartHour + windowHours;
  const nextChangeDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), rawNextHour, 0, 0, 0);
  const dateKey = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;

  return {
    slotIndex,
    slotKey: `${dateKey}-${slotIndex}`,
    windowStartHour,
    nextChangeHour: rawNextHour % 24,
    nextChangeDate,
    nextChangeLabel: formatHourLabel(rawNextHour % 24),
  };
}

export function sanitizeIconRotationState(raw: unknown): IconRotationState {
  const fallback = createDefaultIconRotationState();
  if (!raw || typeof raw !== 'object') return fallback;
  const rec = raw as Record<string, unknown>;
  const count = ANDROID_APP_ICON_VARIANTS.length;
  const rawIndex = typeof rec.currentIconIndex === 'number' && Number.isFinite(rec.currentIconIndex)
    ? Math.floor(rec.currentIconIndex)
    : 0;
  const currentIconIndex = ((rawIndex % count) + count) % count;
  const rotationsPerDay: IconRotationsPerDay = rec.rotationsPerDay === 3 ? 3 : 4;
  const autoRotateEnabled = typeof rec.autoRotateEnabled === 'boolean' ? rec.autoRotateEnabled : true;
  const lastSlotKey = typeof rec.lastSlotKey === 'string' && rec.lastSlotKey.trim()
    ? rec.lastSlotKey.trim()
    : null;

  return {
    lastSlotKey,
    currentIconIndex,
    autoRotateEnabled,
    rotationsPerDay,
  };
}

/**
 * Pure slot evaluator: NEVER rotates more than once per time-of-day window.
 * Opening/closing the app repeatedly inside the same slot keeps the exact same icon.
 */
export function evaluateIconRotation(
  state: IconRotationState,
  now: Date = new Date()
): RotationEvaluationResult {
  const clean = sanitizeIconRotationState(state);
  const slotInfo = getRotationSlotInfo(now, clean.rotationsPerDay);

  if (!clean.autoRotateEnabled) {
    return {
      changed: false,
      shouldPersist: false,
      nextState: clean,
      iconId: getIconVariantByIndex(clean.currentIconIndex),
      slotInfo,
    };
  }

  // First initialization: anchor to the current slot without immediately skipping Icon 1.
  if (clean.lastSlotKey === null) {
    const nextState: IconRotationState = {
      ...clean,
      lastSlotKey: slotInfo.slotKey,
    };
    return {
      changed: false,
      shouldPersist: true,
      nextState,
      iconId: getIconVariantByIndex(nextState.currentIconIndex),
      slotInfo,
    };
  }

  // Still inside the same time-of-day slot: keep the exact same icon.
  if (clean.lastSlotKey === slotInfo.slotKey) {
    return {
      changed: false,
      shouldPersist: false,
      nextState: clean,
      iconId: getIconVariantByIndex(clean.currentIconIndex),
      slotInfo,
    };
  }

  // Entered a new time-of-day slot: advance strictly by 1 icon (01 -> 02 -> ... -> 12 -> 01).
  const nextIndex = (clean.currentIconIndex + 1) % ANDROID_APP_ICON_VARIANTS.length;
  const nextState: IconRotationState = {
    ...clean,
    lastSlotKey: slotInfo.slotKey,
    currentIconIndex: nextIndex,
  };
  return {
    changed: true,
    shouldPersist: true,
    nextState,
    iconId: getIconVariantByIndex(nextIndex),
    slotInfo,
  };
}

export function loadIconRotationState(): IconRotationState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultIconRotationState();
  }
  try {
    const raw = window.localStorage.getItem(ICON_ROTATION_STORAGE_KEY);
    if (!raw) return createDefaultIconRotationState();
    return sanitizeIconRotationState(JSON.parse(raw));
  } catch {
    return createDefaultIconRotationState();
  }
}

export function saveIconRotationState(state: IconRotationState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const clean = sanitizeIconRotationState(state);
    window.localStorage.setItem(ICON_ROTATION_STORAGE_KEY, JSON.stringify(clean));
    window.dispatchEvent(new CustomEvent(ICON_ROTATION_CHANGED_EVENT, {detail: clean}));
  } catch {
    // Ignore storage quota/access errors
  }
}

export function ensureIconRotationInitialized(now: Date = new Date()): IconRotationState {
  const current = loadIconRotationState();
  if (current.lastSlotKey === null) {
    const slot = getRotationSlotInfo(now, current.rotationsPerDay);
    const initialized: IconRotationState = {
      ...current,
      lastSlotKey: slot.slotKey,
    };
    saveIconRotationState(initialized);
    return initialized;
  }
  return current;
}

export function setIconRotationEnabled(enabled: boolean, now: Date = new Date()): IconRotationState {
  const current = loadIconRotationState();
  const slot = getRotationSlotInfo(now, current.rotationsPerDay);
  const next: IconRotationState = {
    ...current,
    autoRotateEnabled: enabled,
    // Re-anchor on re-enable so toggling ON doesn't immediately surprise-swap mid-session.
    lastSlotKey: enabled ? slot.slotKey : current.lastSlotKey,
  };
  saveIconRotationState(next);
  return next;
}

export function setIconRotationsPerDay(
  perDay: IconRotationsPerDay,
  now: Date = new Date()
): IconRotationState {
  const current = loadIconRotationState();
  const safePerDay: IconRotationsPerDay = perDay === 3 ? 3 : 4;
  const slot = getRotationSlotInfo(now, safePerDay);
  const next: IconRotationState = {
    ...current,
    rotationsPerDay: safePerDay,
    // Anchor to current window of the new schedule so next swap happens smoothly on schedule.
    lastSlotKey: slot.slotKey,
  };
  saveIconRotationState(next);
  return next;
}

// ============================================================================
// Native Android Switch Bridge (DONT_KILL_APP, Background-Only Timing)
// ============================================================================

export function isNativeAndroidPlatform(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function applyAndroidAppIcon(
  icon: AndroidAppIconVariant
): Promise<{ok: boolean; nativeApplied: boolean; message: string}> {
  const normalizedIcon = normalizeAppIconVariant(icon);
  const meta =
    ANDROID_APP_ICON_VARIANTS.find((v) => v.id === normalizedIcon) ||
    ANDROID_APP_ICON_VARIANTS[0];

  if (!isNativeAndroidPlatform()) {
    return {
      ok: true,
      nativeApplied: false,
      message: `${meta.label} (${meta.subtitle}) active.`,
    };
  }

  try {
    const current = await DynamicAppIconPlugin.getActiveIcon().catch(() => null);
    if (current && current.supported === false) {
      return {
        ok: true,
        nativeApplied: false,
        message: 'Install the latest Android APK build to enable live launcher icon rotation.',
      };
    }

    const res = await DynamicAppIconPlugin.setIcon({icon: normalizedIcon});
    if (res?.applied) {
      return {
        ok: true,
        nativeApplied: true,
        message: `Launcher icon updated to ${meta.label}.`,
      };
    }
    return {
      ok: true,
      nativeApplied: false,
      message: `${meta.label} queued.`,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : '';
    return {
      ok: false,
      nativeApplied: false,
      message: reason ? `Icon switch failed (${reason}).` : 'Unable to switch launcher icon.',
    };
  }
}

export async function getActiveAndroidAppIcon(): Promise<{
  activeIcon: AndroidAppIconVariant;
  supported: boolean;
}> {
  if (!isNativeAndroidPlatform()) {
    return {activeIcon: DEFAULT_APP_ICON_VARIANT, supported: false};
  }
  try {
    const res = await DynamicAppIconPlugin.getActiveIcon();
    const raw = normalizeAppIconVariant(res?.activeIcon);
    return {activeIcon: raw, supported: res?.supported !== false};
  } catch {
    return {activeIcon: DEFAULT_APP_ICON_VARIANT, supported: false};
  }
}

let inFlightBackgroundSwitch = false;

/**
 * Checks if a new time-of-day rotation slot has been entered and, if so, advances
 * the icon by 1 and applies the Android activity-alias switch.
 * MUST be invoked only when the app moves to the background so Android never
 * closes the active UI mid-session.
 */
export async function checkAndApplyBackgroundIconRotation(
  now: Date = new Date()
): Promise<{rotated: boolean; iconId: AndroidAppIconVariant; state: IconRotationState}> {
  if (inFlightBackgroundSwitch) {
    const current = loadIconRotationState();
    return {
      rotated: false,
      iconId: getIconVariantByIndex(current.currentIconIndex),
      state: current,
    };
  }

  const current = loadIconRotationState();
  const evalResult = evaluateIconRotation(current, now);

  if (evalResult.shouldPersist) {
    saveIconRotationState(evalResult.nextState);
  }

  if (!evalResult.changed) {
    return {
      rotated: false,
      iconId: evalResult.iconId,
      state: evalResult.nextState,
    };
  }

  inFlightBackgroundSwitch = true;
  try {
    await applyAndroidAppIcon(evalResult.iconId);
  } finally {
    inFlightBackgroundSwitch = false;
  }

  return {
    rotated: true,
    iconId: evalResult.iconId,
    state: evalResult.nextState,
  };
}
