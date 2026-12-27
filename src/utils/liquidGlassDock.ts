export type DockTabId = 'anime' | 'lists' | 'friends' | 'explore' | 'manga' | 'profile';
export type ExploreMode = 'anime' | 'cinema';
export type DockGroup = 'core' | 'explore' | 'profile';
export type ProfileMenuKey =
  | 'account'
  | 'appearance'
  | 'wallpapers'
  | 'extensions'
  | 'ai'
  | 'updates'
  | 'admin';

export interface ProfileMenuItem {
  key: ProfileMenuKey;
  label: string;
  subtitle: string;
}

export const PROFILE_MENU_ITEMS: readonly ProfileMenuItem[] = [
  { key: 'account', label: 'Profile', subtitle: 'Stats, Sequence & Wrapped' },
  { key: 'appearance', label: 'Themes', subtitle: 'Colors, Aura & Playback' },
  { key: 'wallpapers', label: 'Wallpapers & PFPs', subtitle: '4K art & character avatars' },
  { key: 'extensions', label: 'Extensions', subtitle: 'Stream sources & add-ons' },
  { key: 'ai', label: 'AI & Key', subtitle: 'Raphael & Gemini API key' },
  { key: 'updates', label: 'Backup', subtitle: 'Export & restore library' },
] as const;

export const SYSTEM_CONSOLE_MENU_ITEM: ProfileMenuItem = {
  key: 'admin',
  label: 'System Console',
  subtitle: 'Moderation, telemetry & releases',
};

export const CORE_GROUP_TABS = ['anime', 'lists', 'friends'] as const;
export type CoreGroupTab = (typeof CORE_GROUP_TABS)[number];

export const EXPLORE_GROUP_ITEMS = [
  { id: 'anime', label: 'Anime', tab: 'explore' as const, mode: 'anime' as const },
  { id: 'manga', label: 'Manga', tab: 'manga' as const, mode: null },
  { id: 'cinema', label: 'Cinema', tab: 'explore' as const, mode: 'cinema' as const },
] as const;

export const DOCK_HEIGHT_PX = 60;
export const DOCK_COMPACT_HEIGHT_PX = 46;
export const COLLAPSED_ORB_SIZE_PX = 60;
export const COLLAPSED_ORB_COMPACT_PX = 46;
export const RYU_DOCK_CLEARANCE_PX = 78;
export const SCROLL_SHRINK_THRESHOLD_PX = 24;
export const SCROLL_DIRECTION_DEADZONE_PX = 6;

export function resolveActiveDockGroup(
  activeTab: string,
  menuOpen = false
): DockGroup {
  if (menuOpen) return 'profile';
  if (activeTab === 'profile') return 'profile';
  if (activeTab === 'explore' || activeTab === 'manga') return 'explore';
  return 'core';
}

export function resolveCoreTabIndex(activeTab: string): number {
  if (activeTab === 'lists') return 1;
  if (activeTab === 'friends') return 2;
  return 0;
}

export function resolveExploreTabIndex(
  activeTab: string,
  exploreMode: ExploreMode
): number {
  if (activeTab === 'manga') return 1;
  if (activeTab === 'explore' && exploreMode === 'cinema') return 2;
  return 0;
}

export function resolveCompanionCapsuleState(
  activeGroup: DockGroup
): {
  showRightCompanion: boolean;
  showLeftCoreOrb: boolean;
  showExploreOrbOnly: boolean;
  showProfilePill: boolean;
} {
  return {
    showRightCompanion: activeGroup === 'core',
    showLeftCoreOrb: activeGroup !== 'core',
    showExploreOrbOnly: activeGroup === 'profile',
    showProfilePill: activeGroup !== 'core',
  };
}

export function mapProfileMenuToSection(key: ProfileMenuKey): ProfileMenuKey {
  return key;
}

export function shouldShowProfileAura(
  activeGroup: DockGroup,
  menuOpen: boolean
): boolean {
  return menuOpen || activeGroup === 'profile';
}

export function shouldFadeRyuForPopover(menuOpen: boolean): boolean {
  return menuOpen;
}

export function getProfileSectionLabel(section?: string): string {
  if (section === 'admin') return SYSTEM_CONSOLE_MENU_ITEM.label;
  const match = PROFILE_MENU_ITEMS.find((item) => item.key === section);
  return match ? match.label : 'Profile';
}

/**
 * Scroll-shrink has been removed so the active theme orb and side label
 * remain cleanly visible while scrolling. Retained as a pure false-returning
 * helper for backwards compatibility.
 */
export function resolveScrollShrink(
  _scrollY: number,
  _prevScrollY: number,
  _currentShrunk: boolean,
  _menuOpen: boolean
): boolean {
  return false;
}

export function resolveProfileIdentityDisplay(params: {
  isSignedIn: boolean;
  displayName?: string;
  sequenceNumber?: number;
  sequenceTitle?: string;
}): {
  displayName: string;
  sequenceLine: string;
  monogram: string;
} {
  const rawName = (params.displayName || '').trim();
  const isPlaceholder = /^(profile|menu)$/i.test(rawName);
  const displayName =
    params.isSignedIn && rawName && !isPlaceholder ? rawName : 'Guest';

  const seqNum =
    typeof params.sequenceNumber === 'number' && Number.isFinite(params.sequenceNumber)
      ? Math.max(0, Math.min(9, Math.floor(params.sequenceNumber)))
      : 9;
  const seqTitle = (params.sequenceTitle || '').trim() || 'Initiate';
  const sequenceLine = `SEQ ${seqNum} · ${seqTitle}`;

  const monogram = displayName.charAt(0).toUpperCase() || 'G';

  return { displayName, sequenceLine, monogram };
}

export function resolveProfileFooterState(_isSignedIn: boolean): {
  showSignInPill: boolean;
  statusLabel: string | null;
  showIdentityInBottomBar: boolean;
} {
  return {
    showSignInPill: false,
    statusLabel: null,
    showIdentityInBottomBar: true,
  };
}

