import {Capacitor, registerPlugin} from '@capacitor/core';
import {AndroidAppIconVariant} from '../types/anime';

interface DynamicAppIconBridge {
  setIcon(options: {icon: AndroidAppIconVariant}): Promise<{applied?: boolean; activeIcon?: string}>;
  getActiveIcon(): Promise<{activeIcon?: string; supported?: boolean}>;
}

const DynamicAppIconPlugin = registerPlugin<DynamicAppIconBridge>('DynamicAppIcon');

export interface AppIconVariantMeta {
  id: AndroidAppIconVariant;
  label: string;
  subtitle: string;
  category: 'base' | 'season';
  seasonCode?: 'SPRING' | 'SUMMER' | 'FALL' | 'WINTER';
  primary: string;
  secondary: string;
  bg: string;
  ring: string;
}

export const ANDROID_APP_ICON_VARIANTS: readonly AppIconVariantMeta[] = [
  {
    id: 'default',
    label: 'Ryuxy Default',
    subtitle: 'Permanent Default',
    category: 'base',
    primary: '#E11D48',
    secondary: '#FB7185',
    bg: '#0E0B14',
    ring: 'rgba(225, 29, 72, 0.5)',
  },
  {
    id: 'sakura',
    label: 'Spring',
    subtitle: 'Cherry Blossom',
    category: 'season',
    seasonCode: 'SPRING',
    primary: '#F472B6',
    secondary: '#FDE68A',
    bg: '#160B15',
    ring: 'rgba(244, 114, 182, 0.55)',
  },
  {
    id: 'summer',
    label: 'Summer',
    subtitle: 'Ocean Horizon',
    category: 'season',
    seasonCode: 'SUMMER',
    primary: '#38BDF8',
    secondary: '#FBBF24',
    bg: '#07131E',
    ring: 'rgba(56, 189, 248, 0.55)',
  },
  {
    id: 'fall',
    label: 'Fall',
    subtitle: 'Crimson Maple',
    category: 'season',
    seasonCode: 'FALL',
    primary: '#F97316',
    secondary: '#EF4444',
    bg: '#180B07',
    ring: 'rgba(249, 115, 22, 0.55)',
  },
  {
    id: 'winter',
    label: 'Winter',
    subtitle: 'Frost Crystal',
    category: 'season',
    seasonCode: 'WINTER',
    primary: '#67E8F9',
    secondary: '#E2E8F0',
    bg: '#07141C',
    ring: 'rgba(103, 232, 249, 0.55)',
  },
] as const;

const LEGACY_APP_ICON_REMAP: Readonly<Record<string, AndroidAppIconVariant>> = {
  // Removed Named Level & Role launcher icons safely remap to default
  newbie: 'default',
  wanderer: 'default',
  otaku: 'default',
  knight: 'default',
  elite: 'default',
  emperor: 'default',
  transcended: 'default',
  sentinel: 'default',
  monarch: 'default',
  // Older seasonal rank icon IDs safely remap to default
  spark: 'default',
  ember: 'default',
  flame: 'default',
  nova: 'default',
  eclipse: 'default',
  celestial: 'default',
  transcendent: 'default',
  spring: 'sakura',
};

const VALID_APP_ICON_SET = new Set<string>(ANDROID_APP_ICON_VARIANTS.map((v) => v.id));

/**
 * Safely normalizes any stored, legacy, or removed app icon ID into one of the
 * 5 supported launcher icons (default + 4 Seasonal Editions).
 */
export function normalizeAppIconVariant(raw?: string | null): AndroidAppIconVariant {
  const key = String(raw || '').trim().toLowerCase();
  if (VALID_APP_ICON_SET.has(key)) {
    return key as AndroidAppIconVariant;
  }
  if (key in LEGACY_APP_ICON_REMAP) {
    return LEGACY_APP_ICON_REMAP[key];
  }
  return 'default';
}

export interface AppIconEligibilityInput {
  activeSeason: 'SPRING' | 'SUMMER' | 'FALL' | 'WINTER';
  lifetimeLevel?: number;
  isMonarch?: boolean;
  isSentinel?: boolean;
}

export interface AppIconAvailability {
  visible: boolean;
  unlocked: boolean;
  lockLabel?: string;
}

const SEASON_LABELS: Record<'SPRING' | 'SUMMER' | 'FALL' | 'WINTER', string> = {
  SPRING: 'Spring',
  SUMMER: 'Summer',
  FALL: 'Fall',
  WINTER: 'Winter',
};

export function getAppIconAvailability(
  variant: AppIconVariantMeta,
  eligibility: AppIconEligibilityInput
): AppIconAvailability {
  if (variant.category === 'base') {
    return {visible: true, unlocked: true};
  }
  if (variant.category === 'season') {
    const isCurrentSeason = variant.seasonCode === eligibility.activeSeason;
    const seasonName = variant.seasonCode ? SEASON_LABELS[variant.seasonCode] : variant.label;
    return {
      visible: true,
      unlocked: isCurrentSeason,
      lockLabel: isCurrentSeason ? undefined : `Unlocks in ${seasonName}`,
    };
  }
  return {visible: true, unlocked: true};
}

export function getVisibleAppIconVariants(
  eligibility: AppIconEligibilityInput
): Array<AppIconVariantMeta & {availability: AppIconAvailability}> {
  return ANDROID_APP_ICON_VARIANTS.map((variant) => ({
    ...variant,
    availability: getAppIconAvailability(variant, eligibility),
  })).filter((entry) => entry.availability.visible);
}

export function getBestAvailableAppIcon(
  preferred: string | null | undefined,
  eligibility: AppIconEligibilityInput
): AndroidAppIconVariant {
  const normalized = normalizeAppIconVariant(preferred);
  const chosen = ANDROID_APP_ICON_VARIANTS.find((v) => v.id === normalized);
  if (chosen && getAppIconAvailability(chosen, eligibility).unlocked) {
    return chosen.id;
  }
  return 'default';
}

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
      message: `${meta.label} icon saved! It applies automatically on the Android APK.`,
    };
  }

  try {
    const current = await DynamicAppIconPlugin.getActiveIcon().catch(() => null);
    if (current && current.supported === false) {
      return {
        ok: true,
        nativeApplied: false,
        message: `${meta.label} icon saved! Reinstall the latest Android APK build to enable live launcher icon switching.`,
      };
    }

    const res = await DynamicAppIconPlugin.setIcon({icon: normalizedIcon});
    if (res?.applied) {
      return {
        ok: true,
        nativeApplied: true,
        message: `Android launcher icon switched to ${meta.label}! Your home screen updates within a moment.`,
      };
    }
    return {
      ok: true,
      nativeApplied: false,
      message: `${meta.label} icon preference saved.`,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : '';
    return {
      ok: false,
      nativeApplied: false,
      message: reason
        ? `Saved preference, but native icon switch failed (${reason}).`
        : 'Saved preference. Reinstall latest APK build to enable native launcher icon switching.',
    };
  }
}

export async function getActiveAndroidAppIcon(): Promise<{
  activeIcon: AndroidAppIconVariant;
  supported: boolean;
}> {
  if (!isNativeAndroidPlatform()) {
    return {activeIcon: 'default', supported: false};
  }
  try {
    const res = await DynamicAppIconPlugin.getActiveIcon();
    const raw = normalizeAppIconVariant(res?.activeIcon);
    return {activeIcon: raw, supported: res?.supported !== false};
  } catch {
    return {activeIcon: 'default', supported: false};
  }
}
