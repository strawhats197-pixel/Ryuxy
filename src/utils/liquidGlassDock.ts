export type DockTabId = 'anime' | 'lists' | 'friends' | 'explore' | 'manga' | 'profile';
export type ExploreMode = 'anime' | 'cinema';
export type DockGroup = 'discovery' | 'lists' | 'profile';
export type ProfileMenuKey =
  | 'account'
  | 'friends'
  | 'leaderboard'
  | 'arena'
  | 'wallpapers'
  | 'settings'
  | 'admin'
  // Legacy section aliases kept for deep-link / Settings sub-tab routing
  | 'appearance'
  | 'extensions'
  | 'ai'
  | 'updates';

export interface ProfileMenuItem {
  key: ProfileMenuKey;
  label: string;
  subtitle: string;
}

/**
 * Exact 6 user-facing rows inside the frosted Profile popup menu.
 * System Console is appended exclusively for Monarch accounts.
 */
export const PROFILE_MENU_ITEMS: readonly ProfileMenuItem[] = [
  { key: 'account', label: 'Profile', subtitle: 'Stats, Sequence & Wrapped' },
  { key: 'friends', label: 'Friends', subtitle: 'Circle, activity & polls' },
  { key: 'leaderboard', label: 'Leaderboard', subtitle: 'Global & category rankings' },
  { key: 'arena', label: 'Trivia', subtitle: 'Daily quiz & XP' },
  { key: 'wallpapers', label: 'Wallpapers & PFPs', subtitle: '4K art & character avatars' },
  { key: 'settings', label: 'Settings', subtitle: 'Themes, display & backup' },
] as const;

export const SYSTEM_CONSOLE_MENU_ITEM: ProfileMenuItem = {
  key: 'admin',
  label: 'System Console',
  subtitle: 'Moderation, telemetry & releases',
};

export const DISCOVERY_PILL_TABS = [
  { id: 'anime' as const, label: 'Home' },
  { id: 'explore' as const, label: 'Explore' },
  { id: 'manga' as const, label: 'Read' },
] as const;

export type DiscoveryPillTab = (typeof DISCOVERY_PILL_TABS)[number]['id'];

export const CORE_GROUP_TABS = ['anime', 'explore', 'manga'] as const;
export type CoreGroupTab = (typeof CORE_GROUP_TABS)[number];

export const EXPLORE_GROUP_ITEMS = [
  { id: 'anime', label: 'Anime', tab: 'explore' as const, mode: 'anime' as const },
  { id: 'manga', label: 'Read', tab: 'manga' as const, mode: null },
  { id: 'cinema', label: 'Cinema', tab: 'explore' as const, mode: 'cinema' as const },
] as const;

export const DOCK_HEIGHT_PX = 52;
export const DOCK_COMPACT_HEIGHT_PX = 44;
export const COLLAPSED_ORB_SIZE_PX = 52;
export const COLLAPSED_ORB_COMPACT_PX = 44;
export const COMPANION_TWO_ORB_WIDTH_PX = 96;
export const PROFILE_EXPANDED_PILL_WIDTH_PX = 148;
export const DOCK_GAP_PX = 10;
export const RYU_DOCK_CLEARANCE_PX = 70;
export const SCROLL_SHRINK_THRESHOLD_PX = 24;
export const SCROLL_DIRECTION_DEADZONE_PX = 6;

export type DockMorphState = 'discovery' | 'lists' | 'menu' | 'profile';

export function resolveDiscoveryTabIndex(activeTab: string): number {
  if (activeTab === 'explore') return 1;
  if (activeTab === 'manga') return 2;
  if (activeTab === 'anime') return 0;
  return -1;
}

export function resolveLastDiscoveryTab(
  activeTab: string,
  prev: DiscoveryPillTab = 'anime'
): DiscoveryPillTab {
  if (activeTab === 'anime' || activeTab === 'explore' || activeTab === 'manga') {
    return activeTab;
  }
  return prev;
}

export function resolveDockMorphState(
  activeTab: string,
  menuOpen = false
): DockMorphState {
  if (menuOpen) return 'menu';
  if (activeTab === 'lists') return 'lists';
  if (
    activeTab === 'profile' ||
    activeTab === 'friends' ||
    activeTab === 'leaderboard' ||
    activeTab === 'trivia' ||
    activeTab === 'wallpapers'
  ) {
    return 'profile';
  }
  return 'discovery';
}

export function resolveDockPillWidths(
  menuOpen: boolean,
  profileHubActive: boolean
): { leftPillWidth: string; rightPillWidth: string } {
  if (menuOpen) {
    return {
      leftPillWidth: `${COMPANION_TWO_ORB_WIDTH_PX}px`,
      rightPillWidth: `calc(100% - ${COMPANION_TWO_ORB_WIDTH_PX + DOCK_GAP_PX}px)`,
    };
  }
  if (profileHubActive) {
    return {
      leftPillWidth: `${COLLAPSED_ORB_SIZE_PX}px`,
      rightPillWidth: `calc(100% - ${COLLAPSED_ORB_SIZE_PX + DOCK_GAP_PX}px)`,
    };
  }
  return {
    leftPillWidth: `calc(100% - ${COMPANION_TWO_ORB_WIDTH_PX + DOCK_GAP_PX}px)`,
    rightPillWidth: `${COMPANION_TWO_ORB_WIDTH_PX}px`,
  };
}

export function resolveProfilePillLabel(
  isSignedIn: boolean,
  displayName?: string
): string {
  if (!isSignedIn) return 'Profile';
  const raw = (displayName || '').trim();
  if (!raw || /^(profile|menu|guest|guest mode)$/i.test(raw)) {
    return 'Profile';
  }
  return raw;
}

export type RightPillDestinationKey =
  | 'account'
  | 'friends'
  | 'leaderboard'
  | 'arena'
  | 'wallpapers'
  | 'settings'
  | 'admin';

export interface RightPillDestination {
  key: RightPillDestinationKey;
  label: string;
}

/**
 * Resolves the active right-pill destination for Profile hub and every page
 * opened from the LayoutGrid frosted popup menu. Returns null on discovery tabs
 * (Home / Explore / Read).
 */
export function resolveRightPillDestination(
  activeTab: string,
  activeProfileSection = 'account'
): RightPillDestination | null {
  if (activeTab === 'anime' || activeTab === 'explore' || activeTab === 'manga') {
    return null;
  }
  if (activeTab === 'friends') {
    return { key: 'friends', label: 'Friends' };
  }
  if (activeTab === 'leaderboard') {
    return { key: 'leaderboard', label: 'Leaderboard' };
  }
  if (activeTab === 'trivia') {
    return { key: 'arena', label: 'Trivia' };
  }
  if (activeTab === 'wallpapers') {
    return { key: 'wallpapers', label: 'Wallpapers' };
  }
  if (activeTab === 'lists') {
    return null;
  }
  if (activeTab === 'profile') {
    if (
      activeProfileSection === 'settings' ||
      activeProfileSection === 'appearance' ||
      activeProfileSection === 'extensions' ||
      activeProfileSection === 'ai' ||
      activeProfileSection === 'updates'
    ) {
      return { key: 'settings', label: 'Settings' };
    }
    if (activeProfileSection === 'leaderboard') {
      return { key: 'leaderboard', label: 'Leaderboard' };
    }
    if (activeProfileSection === 'arena') {
      return { key: 'arena', label: 'Trivia' };
    }
    if (activeProfileSection === 'wallpapers') {
      return { key: 'wallpapers', label: 'Wallpapers' };
    }
    if (activeProfileSection === 'admin') {
      return { key: 'admin', label: 'Console' };
    }
    return { key: 'account', label: 'Profile' };
  }
  return null;
}

export type DockElementLayoutState = 'A' | 'B' | 'C' | 'D';

export interface DockElementLayout {
  state: DockElementLayoutState;
  pillCount: 2 | 3;
  leftMode: 'tabs' | 'orb' | 'paired-capsule';
  main: 'tabs' | 'orb';
  rightMode: 'paired-capsule' | 'split' | 'popup-open' | 'identity-pill';
  library: 'orb' | 'pill' | 'paired';
  profile: 'orb' | 'pill' | 'hidden';
  destination: RightPillDestination | null;
}

/**
 * Resolves the exact 4 floating dock layouts (constant 10px gaps, strict 52px parity):
 * - State A: Home/Explore/Read active -> 2 pills:  [Home·Explore·Read] -- [Library·Profile]
 * - State B: Library active           -> 3 pieces: (Last tab) -- [Library] -- (Profile/PFP)
 * - State C: Profile popup open       -> 2 pieces: [Last tab·Library] -- [Single frosted popup anchored flush]
 * - State D: Profile / Menu page      -> 2 pills:  [Last tab·Library] -- [PFP · Name/Page + SEQ crest · ^]
 */
export function resolveDockElementLayout(
  activeTab: string,
  activeProfileSection = 'account',
  menuOpen = false
): DockElementLayout {
  if (menuOpen) {
    return {
      state: 'C',
      pillCount: 2,
      leftMode: 'paired-capsule',
      main: 'orb',
      rightMode: 'popup-open',
      library: 'paired',
      profile: 'hidden',
      destination: null,
    };
  }
  if (activeTab === 'lists') {
    return {
      state: 'B',
      pillCount: 3,
      leftMode: 'orb',
      main: 'orb',
      rightMode: 'split',
      library: 'pill',
      profile: 'orb',
      destination: null,
    };
  }
  const dest = resolveRightPillDestination(activeTab, activeProfileSection);
  if (!dest) {
    return {
      state: 'A',
      pillCount: 2,
      leftMode: 'tabs',
      main: 'tabs',
      rightMode: 'paired-capsule',
      library: 'paired',
      profile: 'orb',
      destination: null,
    };
  }
  return {
    state: 'D',
    pillCount: 2,
    leftMode: 'paired-capsule',
    main: 'orb',
    rightMode: 'identity-pill',
    library: 'paired',
    profile: 'pill',
    destination: dest,
  };
}

export function resolveActiveDockGroup(
  activeTab: string,
  menuOpen = false
): DockGroup {
  if (menuOpen) return 'profile';
  if (
    activeTab === 'profile' ||
    activeTab === 'friends'
  ) {
    return 'profile';
  }
  if (activeTab === 'lists') return 'lists';
  return 'discovery';
}

export function resolveCoreTabIndex(activeTab: string): number {
  return Math.max(0, resolveDiscoveryTabIndex(activeTab));
}

export function resolveExploreTabIndex(
  activeTab: string,
  exploreMode: ExploreMode
): number {
  if (activeTab === 'manga') return 1;
  if (activeTab === 'explore' && exploreMode === 'cinema') return 2;
  return 0;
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
  if (section === 'settings') return 'Settings';
  if (section === 'appearance') return 'Themes';
  if (section === 'extensions') return 'Extensions';
  if (section === 'ai') return 'AI & Keys';
  if (section === 'updates') return 'Backup';
  const match = PROFILE_MENU_ITEMS.find((item) => item.key === section);
  return match ? match.label : 'Profile';
}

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
