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
  category: 'base' | 'role' | 'rank' | 'season';
  primary: string;
  secondary: string;
  bgStart: string;
  bgEnd: string;
  unlockHint?: string;
}

export const ANDROID_APP_ICON_VARIANTS: readonly AppIconVariantMeta[] = [
  {
    id: 'default',
    label: 'Ryuxy Classic',
    subtitle: 'Signature Anime-Eye Crest',
    category: 'base',
    primary: '#E11D48',
    secondary: '#38BDF8',
    bgStart: '#140810',
    bgEnd: '#070911',
  },
  {
    id: 'sakura',
    label: 'Spring',
    subtitle: 'Sakura Rose-Gold Edition',
    category: 'season',
    primary: '#F472B6',
    secondary: '#FDE68A',
    bgStart: '#20101B',
    bgEnd: '#0A0710',
  },
  {
    id: 'summer',
    label: 'Summer',
    subtitle: 'Sunlit Azure & Gold',
    category: 'season',
    primary: '#38BDF8',
    secondary: '#FBBF24',
    bgStart: '#0A1A2A',
    bgEnd: '#060A14',
  },
  {
    id: 'fall',
    label: 'Fall',
    subtitle: 'Autumn Maple & Bronze',
    category: 'season',
    primary: '#F97316',
    secondary: '#EF4444',
    bgStart: '#241108',
    bgEnd: '#0A0605',
  },
  {
    id: 'winter',
    label: 'Winter',
    subtitle: 'Glacier Frost Edition',
    category: 'season',
    primary: '#67E8F9',
    secondary: '#E2E8F0',
    bgStart: '#0B1E28',
    bgEnd: '#09121B',
  },
  {
    id: 'spark',
    label: 'Spark',
    subtitle: 'Platinum & Rose-Quartz',
    category: 'rank',
    primary: '#E2E8F0',
    secondary: '#F472B6',
    bgStart: '#121928',
    bgEnd: '#070910',
    unlockHint: 'Unlocked by Default',
  },
  {
    id: 'ember',
    label: 'Ember',
    subtitle: 'Ignited Bronze & Gold',
    category: 'rank',
    primary: '#F59E0B',
    secondary: '#FB923C',
    bgStart: '#231307',
    bgEnd: '#0C0704',
    unlockHint: 'Ember Rank+',
  },
  {
    id: 'flame',
    label: 'Flame',
    subtitle: 'Solar Gold & Ignited Amber',
    category: 'rank',
    primary: '#F97316',
    secondary: '#FACC15',
    bgStart: '#261206',
    bgEnd: '#0D0705',
    unlockHint: 'Flame Rank+',
  },
  {
    id: 'nova',
    label: 'Nova',
    subtitle: 'Ruby Starburst & Pink',
    category: 'rank',
    primary: '#E11D48',
    secondary: '#EC4899',
    bgStart: '#290814',
    bgEnd: '#0E0610',
    unlockHint: 'Nova Rank+',
  },
  {
    id: 'eclipse',
    label: 'Eclipse',
    subtitle: 'Obsidian & Astral Violet',
    category: 'rank',
    primary: '#8B5CF6',
    secondary: '#C084FC',
    bgStart: '#170B2E',
    bgEnd: '#080614',
    unlockHint: 'Eclipse Rank+',
  },
  {
    id: 'celestial',
    label: 'Celestial',
    subtitle: 'Sapphire & Ice Halo',
    category: 'rank',
    primary: '#38BDF8',
    secondary: '#E0F2FE',
    bgStart: '#091A2E',
    bgEnd: '#090F24',
    unlockHint: 'Celestial Rank+',
  },
  {
    id: 'transcendent',
    label: 'Transcendent',
    subtitle: 'Solar Gold & Aurora Mint',
    category: 'rank',
    primary: '#FBBF24',
    secondary: '#34D399',
    bgStart: '#0D1E16',
    bgEnd: '#191408',
    unlockHint: 'Transcendent Rank',
  },
  {
    id: 'monarch',
    label: 'Monarch Sovereign',
    subtitle: '24k Gold & Ruby Crown',
    category: 'role',
    primary: '#FBBF24',
    secondary: '#F43F5E',
    bgStart: '#2A0712',
    bgEnd: '#090307',
    unlockHint: 'Monarch Role',
  },
  {
    id: 'sentinel',
    label: 'Astral Sentinel',
    subtitle: 'Teal & Royal Amethyst',
    category: 'role',
    primary: '#2DD4BF',
    secondary: '#8B5CF6',
    bgStart: '#081C20',
    bgEnd: '#0D0820',
    unlockHint: 'Sentinel / Monarch',
  },
];

export async function applyAndroidAppIcon(
  icon: AndroidAppIconVariant
): Promise<{ok: boolean; nativeApplied: boolean; message: string}> {
  const isAndroidNative =
    typeof Capacitor !== 'undefined' &&
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === 'android';

  if (!isAndroidNative) {
    return {
      ok: true,
      nativeApplied: false,
      message: 'Icon style saved — launcher swap runs automatically inside the Ryuxy Android APK.',
    };
  }

  try {
    const current = await DynamicAppIconPlugin.getActiveIcon().catch(() => null);
    if (current?.supported && current.activeIcon === icon) {
      return {
        ok: true,
        nativeApplied: true,
        message: 'This Android launcher icon is already active.',
      };
    }

    const res = await DynamicAppIconPlugin.setIcon({icon});
    if (res?.applied) {
      return {
        ok: true,
        nativeApplied: true,
        message: 'Android launcher icon updated! Your home screen refreshes within a few seconds.',
      };
    }
    return {
      ok: false,
      nativeApplied: false,
      message: 'Icon style saved locally, but this APK build does not include dynamic icon aliases yet.',
    };
  } catch (err) {
    return {
      ok: false,
      nativeApplied: false,
      message:
        err instanceof Error
          ? err.message
          : 'Could not switch Android launcher icon on this build.',
    };
  }
}
