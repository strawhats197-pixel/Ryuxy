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
    label: 'Newbie',
    subtitle: 'Platinum & Rose-Quartz · Lv. 1+',
    category: 'rank',
    primary: '#E2E8F0',
    secondary: '#F472B6',
    bgStart: '#121928',
    bgEnd: '#070910',
    unlockHint: 'Lv. 1+ · Newbie',
  },
  {
    id: 'ember',
    label: 'Wanderer',
    subtitle: 'Sky Azure & Gold · Lv. 25+',
    category: 'rank',
    primary: '#38BDF8',
    secondary: '#F59E0B',
    bgStart: '#0D1E2E',
    bgEnd: '#070B14',
    unlockHint: 'Lv. 25+ · Wanderer',
  },
  {
    id: 'flame',
    label: 'Otaku',
    subtitle: 'Crimson Rose & Gold · Lv. 50+',
    category: 'rank',
    primary: '#FB7185',
    secondary: '#FACC15',
    bgStart: '#260E16',
    bgEnd: '#0D070A',
    unlockHint: 'Lv. 50+ · Otaku',
  },
  {
    id: 'nova',
    label: 'Knight',
    subtitle: 'Blazing Amber & Ruby · Lv. 75+',
    category: 'rank',
    primary: '#F97316',
    secondary: '#E11D48',
    bgStart: '#291208',
    bgEnd: '#0E0608',
    unlockHint: 'Lv. 75+ · Knight',
  },
  {
    id: 'eclipse',
    label: 'Elite',
    subtitle: 'Obsidian & Astral Violet · Lv. 100+',
    category: 'rank',
    primary: '#A855F7',
    secondary: '#C084FC',
    bgStart: '#170B2E',
    bgEnd: '#080614',
    unlockHint: 'Lv. 100+ · Elite',
  },
  {
    id: 'celestial',
    label: 'Emperor',
    subtitle: 'Solar Gold & Sapphire · Lv. 150+',
    category: 'rank',
    primary: '#F59E0B',
    secondary: '#38BDF8',
    bgStart: '#221706',
    bgEnd: '#090F24',
    unlockHint: 'Lv. 150+ · Emperor',
  },
  {
    id: 'transcendent',
    label: 'Transcended',
    subtitle: 'Mythic Gold & Aurora Mint · Lv. 199+',
    category: 'rank',
    primary: '#FBBF24',
    secondary: '#34D399',
    bgStart: '#0D1E16',
    bgEnd: '#191408',
    unlockHint: 'Lv. 199+ · Transcended',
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
    unlockHint: 'Sentinel Role',
  },
];

export type AnimeSeasonCode = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

export interface AppIconUnlockContext {
  activeSeason: AnimeSeasonCode;
  lifetimeLevel: number;
  isMonarch: boolean;
  isSentinel: boolean;
}

export interface AppIconAvailability {
  visible: boolean;
  unlocked: boolean;
  lockLabel: string | null;
}

const SEASON_ID_TO_CODE: Record<string, {code: AnimeSeasonCode; label: string}> = {
  sakura: {code: 'SPRING', label: 'Spring'},
  summer: {code: 'SUMMER', label: 'Summer'},
  fall: {code: 'FALL', label: 'Fall'},
  winter: {code: 'WINTER', label: 'Winter'},
};

const ICON_MILESTONE_LEVEL_REQ: Record<string, number> = {
  spark: 1,
  ember: 25,
  flame: 50,
  nova: 75,
  eclipse: 100,
  celestial: 150,
  transcendent: 199,
};

export function evaluateAppIconAvailability(
  variant: AppIconVariantMeta,
  ctx: AppIconUnlockContext
): AppIconAvailability {
  if (variant.category === 'base') {
    return {visible: true, unlocked: true, lockLabel: null};
  }

  if (variant.category === 'season') {
    const seasonInfo = SEASON_ID_TO_CODE[variant.id];
    if (!seasonInfo) {
      return {visible: true, unlocked: true, lockLabel: null};
    }
    const isActiveSeason = seasonInfo.code === ctx.activeSeason;
    return {
      visible: true,
      unlocked: isActiveSeason,
      lockLabel: isActiveSeason ? null : `Available in ${seasonInfo.label}`,
    };
  }

  if (variant.category === 'rank') {
    const minLevel = ICON_MILESTONE_LEVEL_REQ[variant.id] ?? 1;
    const currentLevel = Number.isFinite(ctx.lifetimeLevel)
      ? Math.max(1, Math.floor(ctx.lifetimeLevel))
      : 1;
    const unlocked = currentLevel >= minLevel;
    return {
      visible: true,
      unlocked,
      lockLabel: unlocked ? null : `Reach Lv. ${minLevel} · ${variant.label}`,
    };
  }

  if (variant.category === 'role') {
    if (variant.id === 'monarch') {
      return ctx.isMonarch
        ? {visible: true, unlocked: true, lockLabel: null}
        : {visible: false, unlocked: false, lockLabel: 'Monarch Exclusive'};
    }
    if (variant.id === 'sentinel') {
      const eligible = ctx.isSentinel && !ctx.isMonarch;
      return eligible
        ? {visible: true, unlocked: true, lockLabel: null}
        : {visible: false, unlocked: false, lockLabel: 'Sentinel Exclusive'};
    }
  }

  return {visible: true, unlocked: true, lockLabel: null};
}

export function getVisibleAppIconVariants(
  ctx: AppIconUnlockContext
): Array<AppIconVariantMeta & {availability: AppIconAvailability}> {
  const result: Array<AppIconVariantMeta & {availability: AppIconAvailability}> = [];
  for (const variant of ANDROID_APP_ICON_VARIANTS) {
    const availability = evaluateAppIconAvailability(variant, ctx);
    if (availability.visible) {
      result.push({...variant, availability});
    }
  }
  return result;
}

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
