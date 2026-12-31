import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  ChevronUp,
  Gamepad2,
  Image as ImageIcon,
  Settings,
  Shield,
  Trophy,
  User,
} from 'lucide-react';
import {
  RxCloseIcon,
  RxFriendsIcon,
} from './icons/RyuxyIcons';
import {
  DockExploreIcon,
  DockHomeIcon,
  DockIconProps,
  DockLibraryIcon,
  DockProfileIcon,
  DockReadIcon,
} from './DockIcons';
import { ThemeModeToggle } from './ThemeModeToggle';
import type { TransitionOrigin } from '../utils/themeTransition';
import {
  DiscoveryPillTab,
  ExploreMode,
  PROFILE_MENU_ITEMS,
  ProfileMenuKey,
  SYSTEM_CONSOLE_MENU_ITEM,
  resolveDiscoveryTabIndex,
  resolveDockElementLayout,
  resolveLastDiscoveryTab,
  resolveProfileIdentityDisplay,
} from '../utils/liquidGlassDock';

export interface LiquidGlassDockProps {
  activeTab: string;
  exploreMode: ExploreMode;
  onSelectTab: (tab: 'anime' | 'lists' | 'friends' | 'explore' | 'manga' | 'profile') => void;
  onSelectExploreMode: (mode: ExploreMode) => void;
  onSelectProfileSection: (section: ProfileMenuKey) => void;
  activeProfileSection?: string;
  bgMode?: 'amoled' | 'light';
  onToggleBgMode?: (next: 'amoled' | 'light', origin?: TransitionOrigin) => void;
  onRequestSignIn?: () => void;
  isSignedIn?: boolean;
  avatarUrl?: string;
  userName?: string;
  roleColor?: string;
  sequenceNumber?: number;
  sequenceTitle?: string;
  sequenceEmblemSrc?: string;
  pendingFriendsCount?: number;
  canAccessAdmin?: boolean;
  profileAvatarSlot?: React.ReactNode;
}

const MENU_ICONS: Record<
  string,
  React.FC<{ className?: string; strokeWidth?: number }>
> = {
  account: User,
  friends: RxFriendsIcon,
  leaderboard: Trophy,
  arena: Gamepad2,
  wallpapers: ImageIcon,
  settings: Settings,
  admin: Shield,
};

const DISCOVERY_TABS: readonly {
  id: DiscoveryPillTab;
  label: string;
  Icon: React.FC<DockIconProps>;
}[] = [
  { id: 'anime', label: 'Home', Icon: DockHomeIcon },
  { id: 'explore', label: 'Explore', Icon: DockExploreIcon },
  { id: 'manga', label: 'Read', Icon: DockReadIcon },
];

export const LiquidGlassDock: React.FC<LiquidGlassDockProps> = ({
  activeTab,
  onSelectTab,
  onSelectProfileSection,
  activeProfileSection = 'account',
  bgMode = 'amoled',
  onToggleBgMode,
  onRequestSignIn,
  isSignedIn = false,
  avatarUrl,
  userName = '',
  sequenceNumber,
  sequenceTitle,
  sequenceEmblemSrc,
  pendingFriendsCount = 0,
  canAccessAdmin = false,
  profileAvatarSlot,
}) => {
  const [popupPhase, setPopupPhase] = useState<'closed' | 'extending' | 'open' | 'collapsing'>('closed');
  const [lastDiscoveryTab, setLastDiscoveryTab] = useState<DiscoveryPillTab>(() =>
    resolveLastDiscoveryTab(activeTab, 'anime')
  );

  const dockRef = useRef<HTMLDivElement>(null);
  const phaseTimerRef = useRef<number | null>(null);

  const menuOpen = popupPhase !== 'closed';

  const clearPhaseTimer = () => {
    if (phaseTimerRef.current !== null) {
      window.clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }
  };

  const prefersReducedMotion = () => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  };

  const openMenu = () => {
    clearPhaseTimer();
    if (prefersReducedMotion()) {
      setPopupPhase('open');
      return;
    }
    setPopupPhase('extending');
    // Stage 1 (0ms -> ~110ms): horizontal pill expansion from bottom-right anchor.
    // Stage 2 (~110ms -> ~340ms): frosted popup window grows upward from bottom-right.
    phaseTimerRef.current = window.setTimeout(() => {
      phaseTimerRef.current = null;
      setPopupPhase('open');
    }, 110);
  };

  const closeMenu = () => {
    clearPhaseTimer();
    if (popupPhase === 'closed') return;
    if (prefersReducedMotion()) {
      setPopupPhase('closed');
      return;
    }
    setPopupPhase('collapsing');
    phaseTimerRef.current = window.setTimeout(() => {
      phaseTimerRef.current = null;
      setPopupPhase('closed');
    }, 190);
  };

  useEffect(() => {
    return () => {
      clearPhaseTimer();
    };
  }, []);

  useEffect(() => {
    setLastDiscoveryTab((prev) => resolveLastDiscoveryTab(activeTab, prev));
  }, [activeTab]);

  const layout = resolveDockElementLayout(activeTab, activeProfileSection, menuOpen);
  const isPopupOpen = layout.state === 'C';
  const isMainExpanded = layout.leftMode === 'tabs';
  const isLeftPaired = layout.leftMode === 'paired-capsule';
  const isLeftOrb = layout.leftMode === 'orb';
  const isLibraryActive = layout.state === 'B';
  const isIdentityPill = layout.state === 'D';
  const discoveryIdx = resolveDiscoveryTabIndex(activeTab);

  const lastDiscoveryMeta =
    DISCOVERY_TABS.find((t) => t.id === lastDiscoveryTab) ?? DISCOVERY_TABS[0];
  const LastDiscoveryIcon = lastDiscoveryMeta.Icon;

  const identity = resolveProfileIdentityDisplay({
    isSignedIn,
    displayName: userName,
    sequenceNumber,
    sequenceTitle,
  });

  const activeDestination = layout.state === 'D' ? layout.destination : null;
  const identityPillPrimaryLabel =
    activeDestination && activeDestination.key !== 'account'
      ? activeDestination.label
      : identity.displayName;

  useEffect(() => {
    try {
      window.dispatchEvent(
        new CustomEvent('ryuxy:profile-popover', { detail: { open: menuOpen } })
      );
    } catch {
      // ignore
    }
  }, [menuOpen]);

  useEffect(() => {
    return () => {
      try {
        window.dispatchEvent(
          new CustomEvent('ryuxy:profile-popover', { detail: { open: false } })
        );
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const handleDiscoveryTap = (tab: DiscoveryPillTab) => {
    closeMenu();
    setLastDiscoveryTab(tab);
    onSelectTab(tab);
  };

  const handleLibraryTap = () => {
    closeMenu();
    onSelectTab('lists');
  };

  const handleMenuToggle = () => {
    if (popupPhase === 'closed' || popupPhase === 'collapsing') {
      openMenu();
    } else {
      closeMenu();
    }
  };

  const handleMenuRowTap = (key: ProfileMenuKey) => {
    closeMenu();
    onSelectProfileSection(key);
  };

  const menuRows = canAccessAdmin
    ? [...PROFILE_MENU_ITEMS, SYSTEM_CONSOLE_MENU_ITEM]
    : PROFILE_MENU_ITEMS;

  const isRowHighlighted = (key: ProfileMenuKey) => {
    if (key === 'account') return activeTab === 'profile' && activeProfileSection === 'account';
    if (key === 'friends') return activeTab === 'friends';
    if (key === 'leaderboard') return activeTab === 'leaderboard';
    if (key === 'arena') return activeTab === 'trivia';
    if (key === 'wallpapers') return activeTab === 'wallpapers';
    if (key === 'settings') {
      return (
        activeTab === 'profile' &&
        ['settings', 'appearance', 'extensions', 'ai', 'updates'].includes(
          activeProfileSection
        )
      );
    }
    return activeTab === 'profile' && activeProfileSection === key;
  };

  const renderProfileAvatar = (size: 'dock' | 'pill' | 'popup', active = false) => {
    const dimCls =
      size === 'popup'
        ? 'w-[34px] h-[34px]'
        : size === 'pill'
        ? 'w-[30px] h-[30px]'
        : 'w-[28px] h-[28px]';
    const ringCls =
      active && size === 'dock'
        ? 'ring-1 ring-white/35'
        : bgMode === 'light'
        ? 'ring-1 ring-slate-900/12'
        : 'ring-1 ring-white/18';

    if (isSignedIn && avatarUrl) {
      return (
        <img
          src={avatarUrl}
          alt={userName || 'Profile'}
          className={`${dimCls} rounded-full object-cover shrink-0 ${ringCls}`}
          draggable={false}
        />
      );
    }
    if (isSignedIn && profileAvatarSlot) {
      return (
        <span
          className={`${dimCls} rounded-full flex items-center justify-center shrink-0 overflow-visible ${
            size === 'popup' ? 'scale-[0.82]' : 'scale-[0.72]'
          }`}
        >
          {profileAvatarSlot}
        </span>
      );
    }
    if (size === 'dock') {
      return (
        <span className="inline-flex items-center justify-center shrink-0">
          <DockProfileIcon
            className="w-[20px] h-[20px] shrink-0"
            active={active}
          />
        </span>
      );
    }
    return (
      <span
        className={`${dimCls} rounded-full flex items-center justify-center shrink-0 ${
          bgMode === 'light'
            ? 'bg-slate-200 text-slate-700 border border-slate-900/10'
            : 'bg-[#1D1D22] text-slate-200 border border-white/14'
        }`}
      >
        <DockProfileIcon className="w-[17px] h-[17px] shrink-0" active={true} />
      </span>
    );
  };

  const pillSpringTransition =
    popupPhase === 'extending'
      ? 'flex-grow 160ms cubic-bezier(0.22, 1, 0.36, 1), width 160ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 160ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'flex-grow 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1), border-color 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';

  const leftPillSizeCls = isMainExpanded
    ? 'flex-1 min-w-0'
    : isLeftPaired
    ? 'w-[96px] min-w-[96px] shrink-0'
    : 'w-[52px] min-w-[52px] shrink-0';

  const popupSurfaceClass =
    popupPhase === 'open'
      ? 'is-popup-open'
      : popupPhase === 'collapsing'
      ? 'is-popup-collapsing'
      : '';

  const areRowsInteractive = popupPhase === 'open';
  const isLight = bgMode === 'light';

  return (
    <div ref={dockRef} className="lg:hidden">
      {/* Subtle Bottom Fade Scrim */}
      <div
        aria-hidden="true"
        className="fixed inset-x-0 bottom-0 z-40 pointer-events-none h-[108px]"
        style={{ background: 'var(--glass-dock-scrim)' }}
      />

      {/* Dim Scrim when frosted Profile popup menu is open */}
      <div
        aria-hidden="true"
        onClick={closeMenu}
        className={`rx-dock-scrim fixed inset-0 z-40 transition-opacity duration-200 ${
          popupPhase === 'open' || popupPhase === 'extending'
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      />

      {/*
        STATE A (Home / Explore / Read active): 2 floating pills separated by 10px
          [ Home · Explore · Read (flex-1) ] --10px-- [ Library · Profile (96px) ]
        STATE B (Library active): 3 floating pieces separated by 10px
          ( Last main tab 52px ) --10px-- [ Library (flex-1 accent pill) ] --10px-- ( Profile/PFP 52px )
        STATE C (Profile popup open): 2 pieces separated by 10px
          [ Last main tab · Library (96px) ] --10px-- [ Single frosted popup anchored flush to baseline ]
        STATE D (Profile / Menu destination active): 2 pills separated by 10px
          [ Last main tab · Library (96px) ] --10px-- [ PFP · Name/Page + SEQ crest · ^ (flex-1) ]
      */}
      <nav
        aria-label="Mobile Navigation"
        data-dock-state={layout.state}
        data-dock-pill-count={layout.pillCount}
        data-dock-popup-phase={popupPhase}
        className="fixed left-3 right-3 z-50 flex items-end gap-[10px] pointer-events-none bg-transparent border-0 max-w-[calc(100vw-24px)]"
        style={{ bottom: 'calc(8px + env(safe-area-inset-bottom, 0px))' }}
      >
        {/* ═══ LEFT PILL — Tabs (A: flex-1) OR Return Orb (B: 52px) OR Paired Capsule [Last tab · Library] (C/D: 96px) ═══ */}
        <div
          data-testid={isLeftPaired ? 'dock-paired-left-pill' : 'dock-main-pill'}
          data-left-mode={layout.leftMode}
          className={`rx-dock-pill relative h-[52px] min-h-[52px] box-border flex items-center pointer-events-auto ${leftPillSizeCls}`}
          style={{ transition: pillSpringTransition }}
        >
          <div aria-hidden="true" className="rx-dock-blur-back" />

          <div className="relative z-10 w-full h-full rounded-full overflow-hidden">
            {/* State A: 3 evenly spaced icon-over-label tabs */}
            <div
              className={`rx-dock-pane-fade absolute inset-[3px] grid grid-cols-3 items-stretch ${
                isMainExpanded ? 'is-active' : 'is-hidden'
              }`}
              aria-hidden={!isMainExpanded}
            >
              {discoveryIdx >= 0 && isMainExpanded && (
                <span
                  aria-hidden="true"
                  className="rx-dock-slide-highlight pointer-events-none w-1/3 rounded-full"
                  style={{
                    transform: `translate3d(${discoveryIdx * 100}%, 0, 0)`,
                  }}
                />
              )}

              {DISCOVERY_TABS.map(({ id, label, Icon }) => {
                const selected = activeTab === id && isMainExpanded;
                return (
                  <button
                    key={id}
                    type="button"
                    tabIndex={isMainExpanded ? 0 : -1}
                    onClick={() => handleDiscoveryTap(id)}
                    aria-current={selected ? 'page' : undefined}
                    aria-label={label}
                    className={`relative z-10 flex flex-col items-center justify-center gap-[2.5px] rounded-full cursor-pointer active:scale-[0.94] transition-[transform,color] duration-200 ${
                      selected
                        ? 'text-[var(--rx-accent-ink,#FFFFFF)]'
                        : 'rx-dock-tab-idle'
                    }`}
                  >
                    <span
                      key={selected ? 'active' : 'idle'}
                      className={`inline-flex items-center justify-center ${
                        selected ? 'rx-dock-icon-pop' : ''
                      }`}
                    >
                      <Icon
                        className="w-[20px] h-[20px] shrink-0"
                        active={selected}
                      />
                    </span>
                    <span className="rx-dock-tab-label text-[10px] font-semibold leading-none tracking-[0.01em] whitespace-nowrap">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* State B: Single calm neutral 52px return circle */}
            <div
              className={`rx-dock-pane-fade absolute inset-0 flex items-center justify-center ${
                isLeftOrb ? 'is-active' : 'is-hidden'
              }`}
              aria-hidden={!isLeftOrb}
            >
              <button
                type="button"
                data-testid={isLeftOrb ? 'dock-left-return-orb' : undefined}
                tabIndex={isLeftOrb ? 0 : -1}
                onClick={() => handleDiscoveryTap(lastDiscoveryTab)}
                aria-label={`Return to ${lastDiscoveryMeta.label}`}
                className="w-full h-full rounded-full flex items-center justify-center rx-dock-tab-idle active:scale-[0.92] transition-transform duration-150 cursor-pointer"
              >
                <LastDiscoveryIcon
                  className="w-[20px] h-[20px] shrink-0"
                  active={false}
                />
              </button>
            </div>

            {/* States C & D: Paired 96px left capsule [ Last main tab · Library ] */}
            <div
              className={`rx-dock-pane-fade absolute inset-0 px-[3px] grid grid-cols-2 items-center ${
                isLeftPaired ? 'is-active' : 'is-hidden'
              }`}
              aria-hidden={!isLeftPaired}
            >
              <button
                type="button"
                data-testid={isLeftPaired ? 'dock-left-return-orb' : undefined}
                tabIndex={isLeftPaired ? 0 : -1}
                onClick={() => handleDiscoveryTap(lastDiscoveryTab)}
                aria-label={`Return to ${lastDiscoveryMeta.label}`}
                className="w-full h-[46px] rounded-full flex items-center justify-center rx-dock-tab-idle active:scale-[0.94] transition-transform duration-150 cursor-pointer"
              >
                <LastDiscoveryIcon
                  className="w-[20px] h-[20px] shrink-0"
                  active={false}
                />
              </button>

              <button
                type="button"
                data-testid={isLeftPaired ? 'dock-library-btn' : undefined}
                tabIndex={isLeftPaired ? 0 : -1}
                onClick={handleLibraryTap}
                aria-label="Open Library"
                className="w-full h-[46px] rounded-full flex items-center justify-center rx-dock-tab-idle active:scale-[0.94] transition-transform duration-150 cursor-pointer"
              >
                <DockLibraryIcon
                  className="w-[20px] h-[20px] shrink-0"
                  active={false}
                />
              </button>
            </div>
          </div>
        </div>

        {/* ═══ STATE A: Compact rounded-full paired capsule [ Library · Profile ] ═══ */}
        {layout.rightMode === 'paired-capsule' && (
          <div
            data-testid="dock-paired-right-pill"
            className="rx-dock-pill relative h-[52px] min-h-[52px] w-[96px] min-w-[96px] shrink-0 box-border flex items-center pointer-events-auto"
            style={{ transition: pillSpringTransition }}
          >
            <div aria-hidden="true" className="rx-dock-blur-back" />

            <div className="relative z-10 w-full h-full rounded-full px-[3px] grid grid-cols-2 items-center overflow-hidden">
              <button
                type="button"
                data-testid="dock-library-btn"
                onClick={handleLibraryTap}
                aria-label="Open Library"
                className="w-full h-[46px] rounded-full flex items-center justify-center rx-dock-tab-idle active:scale-[0.94] transition-transform duration-150 cursor-pointer"
              >
                <DockLibraryIcon
                  className="w-[20px] h-[20px] shrink-0"
                  active={false}
                />
              </button>

              <button
                type="button"
                data-testid="dock-menu-btn"
                onClick={handleMenuToggle}
                aria-label="Open Profile menu"
                aria-expanded={menuOpen}
                className="relative w-full h-[46px] rounded-full flex items-center justify-center rx-dock-tab-idle active:scale-[0.94] transition-transform duration-150 cursor-pointer"
              >
                {renderProfileAvatar('dock', false)}
                {pendingFriendsCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[var(--rx-accent)] ring-2 ring-[var(--bg-base)]"
                  />
                )}
              </button>
            </div>
          </div>
        )}

        {/* ═══ STATE B: Independent Stretched Library Pill (flex-1) + Profile/PFP Circle (52px) ═══ */}
        {isLibraryActive && (
          <>
            <div
              data-testid="dock-library-pill"
              className="rx-dock-pill relative h-[52px] min-h-[52px] box-border flex items-center pointer-events-auto flex-1 min-w-0 is-accent-rim"
              style={{ transition: pillSpringTransition }}
            >
              <div aria-hidden="true" className="rx-dock-blur-back" />

              <div className="relative z-10 w-full h-full rounded-full p-[3px] flex items-center justify-center overflow-hidden">
                <button
                  type="button"
                  data-testid="dock-library-btn"
                  onClick={handleLibraryTap}
                  aria-label="Library (active)"
                  aria-current="page"
                  className="w-full h-full rounded-full flex items-center justify-center active:scale-[0.94] transition-[background-color,color,gap,padding,box-shadow] duration-240 cursor-pointer rx-dock-active-pill gap-2 px-3.5"
                >
                  <span
                    key="library-on"
                    className="inline-flex items-center justify-center shrink-0 rx-dock-icon-pop"
                  >
                    <DockLibraryIcon
                      className="w-[20px] h-[20px] shrink-0"
                      active={true}
                    />
                  </span>
                  <span className="text-[12.5px] font-semibold leading-none tracking-[0.005em] truncate">
                    Library
                  </span>
                </button>
              </div>
            </div>

            <div
              data-testid="dock-profile-orb"
              className="rx-dock-pill relative h-[52px] min-h-[52px] w-[52px] min-w-[52px] shrink-0 box-border flex items-center pointer-events-auto"
              style={{ transition: pillSpringTransition }}
            >
              <div aria-hidden="true" className="rx-dock-blur-back" />
              <div className="relative z-10 w-full h-full rounded-full p-[3px] flex items-center justify-center overflow-hidden">
                <button
                  type="button"
                  data-testid="dock-menu-btn"
                  onClick={handleMenuToggle}
                  aria-label="Open Profile menu"
                  aria-expanded={menuOpen}
                  className="relative w-full h-full rounded-full flex items-center justify-center rx-dock-tab-idle active:scale-[0.94] transition-transform duration-150 cursor-pointer"
                >
                  {renderProfileAvatar('dock', false)}
                  {pendingFriendsCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--rx-accent)] ring-2 ring-[var(--bg-base)]"
                    />
                  )}
                </button>
              </div>
            </div>
          </>
        )}

        {/* ═══ STATE D: Expanded 52px Identity / Active Destination Pill [ PFP · Name/Page + SEQ crest · ^ ] ═══ */}
        {isIdentityPill && (
          <div
            data-testid="dock-identity-pill"
            className="rx-dock-pill relative h-[52px] min-h-[52px] flex-1 min-w-0 box-border flex items-center pointer-events-auto is-accent-rim"
            style={{ transition: pillSpringTransition }}
          >
            <div aria-hidden="true" className="rx-dock-blur-back" />
            <div className="relative z-10 w-full h-full rounded-full p-[3px] flex items-center overflow-hidden">
              <button
                type="button"
                data-testid="dock-menu-btn"
                onClick={handleMenuToggle}
                aria-label={`${identityPillPrimaryLabel} — open quick menu`}
                aria-expanded={false}
                className="w-full h-full rounded-full flex items-center justify-between gap-2 pl-2 pr-2.5 text-left active:scale-[0.97] transition-transform duration-150 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0 flex-1">
                  {renderProfileAvatar('pill', true)}
                  <span className="min-w-0 flex flex-col leading-tight">
                    <span className="text-[12px] font-semibold text-[var(--glass-text)] truncate tracking-[-0.01em]">
                      {identityPillPrimaryLabel}
                    </span>
                    <span className="flex items-center gap-1 min-w-0 mt-[1px]">
                      {sequenceEmblemSrc && (
                        <img
                          src={sequenceEmblemSrc}
                          alt=""
                          aria-hidden="true"
                          className="w-[12px] h-[12px] object-contain shrink-0"
                          draggable={false}
                        />
                      )}
                      <span className="text-[9.5px] font-medium text-[var(--glass-text-muted)] truncate tabular-nums">
                        {identity.sequenceLine}
                      </span>
                    </span>
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                    isLight
                      ? 'bg-slate-900/[0.06] text-slate-700'
                      : 'bg-white/[0.08] text-white/80'
                  }`}
                >
                  <ChevronUp className="w-4 h-4" strokeWidth={2.2} />
                </span>
              </button>
            </div>
          </div>
        )}

        {/* ═══ STATE C: 2-Stage Choreographed Single Frosted Popup Window Anchored Flush to Dock Baseline ═══ */}
        {isPopupOpen && (
          <div
            data-testid="dock-more-extend-slot"
            className="relative flex-1 min-w-0 h-[52px] min-h-[52px] pointer-events-auto"
            style={{ transition: pillSpringTransition }}
          >
            {/* Stage 1 horizontal anchor bar visible briefly while extending */}
            {popupPhase === 'extending' && (
              <div
                aria-hidden="true"
                className="rx-dock-pill rx-dock-extend-pill is-accent-rim h-[52px] min-h-[52px] w-full flex items-center justify-between pl-2.5 pr-2"
              >
                <div aria-hidden="true" className="rx-dock-blur-back" />
                <div className="relative z-10 flex items-center gap-2 min-w-0">
                  {renderProfileAvatar('popup', true)}
                  <span className="text-[12px] font-semibold text-[var(--glass-text)] truncate">
                    {identity.displayName}
                  </span>
                </div>
                <span className="relative z-10 w-8 h-8 rounded-full bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)] flex items-center justify-center shrink-0">
                  <RxCloseIcon className="w-4 h-4" strokeWidth={2.25} />
                </span>
              </div>
            )}

            {/* Stage 2: Single Frosted Popup Window anchored flush at bottom: 0 */}
            <div
              data-testid="dock-menu-popup"
              role="dialog"
              aria-modal="true"
              aria-label="Profile and navigation menu"
              aria-hidden={popupPhase !== 'open'}
              className={`rx-dock-pill is-menu-open rx-dock-popup-surface ${popupSurfaceClass} flex flex-col justify-end overflow-hidden ${
                areRowsInteractive ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                maxHeight: 'calc(100dvh - 88px - env(safe-area-inset-bottom, 0px))',
                zIndex: 55,
                transformOrigin: 'bottom right',
              }}
            >
              <div aria-hidden="true" className="rx-dock-blur-back" />

              {/* Compact Utility Top Bar (Theme Toggle + Sign In Pill when signed out) */}
              <div className="relative z-10 px-3 pt-2.5 pb-2 border-b border-[var(--glass-border)] flex items-center justify-between gap-2 shrink-0">
                <ThemeModeToggle
                  compact
                  mode={bgMode}
                  onChange={(next, origin) => onToggleBgMode?.(next, origin)}
                />
                {!isSignedIn && onRequestSignIn && (
                  <button
                    type="button"
                    tabIndex={areRowsInteractive ? 0 : -1}
                    onClick={() => {
                      closeMenu();
                      onRequestSignIn();
                    }}
                    className="rx-pill-cta min-h-[28px] px-3 rounded-full text-[11px] font-semibold text-white whitespace-nowrap active:scale-95 transition-transform cursor-pointer shrink-0"
                  >
                    Sign In
                  </button>
                )}
              </div>

              {/* Upper Menu Rows: Profile, Friends, Leaderboard, Trivia, Wallpapers & PFPs, Settings (+ System Console for Monarch) */}
              <div
                className="relative z-10 p-2 border-b border-[var(--glass-border)] flex flex-col gap-0.5 overflow-y-auto min-h-0"
                style={{ maxHeight: 'calc(100dvh - 200px - env(safe-area-inset-bottom, 0px))' }}
                role="menu"
              >
                {menuRows.map((item, idx) => {
                  const Icon = MENU_ICONS[item.key] || Settings;
                  const active = isRowHighlighted(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      role="menuitem"
                      tabIndex={areRowsInteractive ? 0 : -1}
                      onClick={() => handleMenuRowTap(item.key)}
                      style={
                        popupPhase === 'open'
                          ? { animationDelay: `${28 + idx * 24}ms` }
                          : undefined
                      }
                      className={`rx-dock-menu-row w-full flex items-center justify-between gap-2 px-2 py-2 rounded-2xl text-left active:scale-[0.98] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--glass-active-lens-bg)] border border-[var(--glass-border)] text-[var(--glass-text)]'
                          : 'bg-transparent hover:bg-[var(--glass-pill-bg)] border border-transparent text-[var(--glass-text)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${
                            isLight
                              ? 'border-slate-900/[0.08] bg-slate-900/[0.04]'
                              : 'border-white/[0.08] bg-white/[0.05]'
                          }`}
                          style={
                            active
                              ? { color: 'var(--rx-accent-text, var(--glass-text))' }
                              : undefined
                          }
                        >
                          <Icon className="w-[15px] h-[15px]" strokeWidth={1.85} />
                        </span>
                        <span className="min-w-0 flex flex-col leading-tight">
                          <span className="flex items-center gap-1.5">
                            <span className="text-[12.5px] font-semibold text-[var(--glass-text)] tracking-[-0.01em] truncate">
                              {item.label}
                            </span>
                            {item.key === 'friends' && pendingFriendsCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold leading-none bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)]">
                                {pendingFriendsCount}
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] text-[var(--glass-text-muted)] truncate mt-0.5">
                            {item.subtitle}
                          </span>
                        </span>
                      </span>
                      <ChevronRight
                        className="w-3.5 h-3.5 shrink-0 text-[var(--glass-text-muted)] opacity-60"
                        strokeWidth={2}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Bottom Anchor Row (flush to dock baseline): [ PFP · Display Name + Sequence Crest & Rank · accent X ] */}
              <div
                data-testid="dock-popup-identity-footer"
                className="relative z-10 h-[52px] min-h-[52px] pl-2.5 pr-2 flex items-center justify-between gap-2 min-w-0 shrink-0"
              >
                <button
                  type="button"
                  tabIndex={areRowsInteractive ? 0 : -1}
                  onClick={() => handleMenuRowTap('account')}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left active:scale-[0.98] transition-transform cursor-pointer"
                >
                  {renderProfileAvatar('popup', true)}
                  <span className="min-w-0 flex flex-col leading-tight">
                    <span className="text-[12.5px] font-semibold text-[var(--glass-text)] truncate tracking-[-0.01em]">
                      {identity.displayName}
                    </span>
                    <span className="flex items-center gap-1 min-w-0 mt-[1px]">
                      {sequenceEmblemSrc && (
                        <img
                          src={sequenceEmblemSrc}
                          alt=""
                          aria-hidden="true"
                          className="w-[13px] h-[13px] object-contain shrink-0"
                          draggable={false}
                        />
                      )}
                      <span className="text-[10px] font-medium text-[var(--glass-text-muted)] truncate tabular-nums">
                        {identity.sequenceLine}
                      </span>
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="dock-menu-close"
                  tabIndex={areRowsInteractive ? 0 : -1}
                  onClick={closeMenu}
                  aria-label="Close Profile menu"
                  className="w-9 h-9 rounded-full bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)] shadow-[0_6px_18px_-6px_var(--rx-accent-glow,rgba(0,0,0,0.45))] flex items-center justify-center shrink-0 active:scale-[0.92] transition-transform cursor-pointer"
                >
                  <RxCloseIcon className="w-4 h-4" strokeWidth={2.35} />
                </button>
              </div>
            </div>
          </div>
        )}
      </nav>
    </div>
  );
};
