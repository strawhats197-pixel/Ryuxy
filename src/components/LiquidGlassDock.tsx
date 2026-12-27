import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, ChevronUp, Image as ImageIcon, Shield } from 'lucide-react';
import {
  RxAiKeyIcon,
  RxAnimeIcon,
  RxBackupIcon,
  RxCinemaIcon,
  RxCloseIcon,
  RxExploreIcon,
  RxExtensionsIcon,
  RxFriendsIcon,
  RxHomeIcon,
  RxListsIcon,
  RxMangaIcon,
  RxThemesIcon,
  RxUserBadgeIcon,
} from './icons/RyuxyIcons';
import {
  ExploreMode,
  PROFILE_MENU_ITEMS,
  ProfileMenuKey,
  SYSTEM_CONSOLE_MENU_ITEM,
  resolveActiveDockGroup,
  resolveCoreTabIndex,
  resolveExploreTabIndex,
  resolveProfileFooterState,
  resolveProfileIdentityDisplay,
  shouldShowProfileAura,
} from '../utils/liquidGlassDock';
import {
  computeFollowThroughDelayMs,
  computeStaggerDelayMs,
} from '../utils/motionPhysics';

export interface LiquidGlassDockProps {
  activeTab: string;
  exploreMode: ExploreMode;
  onSelectTab: (tab: 'anime' | 'lists' | 'friends' | 'explore' | 'manga' | 'profile') => void;
  onSelectExploreMode: (mode: ExploreMode) => void;
  onSelectProfileSection: (section: ProfileMenuKey) => void;
  activeProfileSection?: string;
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
  ProfileMenuKey,
  React.FC<{ className?: string; strokeWidth?: number }>
> = {
  account: RxUserBadgeIcon,
  appearance: RxThemesIcon,
  wallpapers: ImageIcon,
  extensions: RxExtensionsIcon,
  ai: RxAiKeyIcon,
  updates: RxBackupIcon,
  admin: Shield,
};

export const LiquidGlassDock: React.FC<LiquidGlassDockProps> = ({
  activeTab,
  exploreMode,
  onSelectTab,
  onSelectExploreMode,
  onSelectProfileSection,
  activeProfileSection = 'account',
  isSignedIn = false,
  avatarUrl,
  userName = '',
  roleColor = '#60a5fa',
  sequenceNumber = 9,
  sequenceTitle = 'Initiate',
  sequenceEmblemSrc,
  pendingFriendsCount = 0,
  canAccessAdmin = false,
  profileAvatarSlot,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isClosingMenu, setIsClosingMenu] = useState(false);
  const [sheenPulse, setSheenPulse] = useState(false);

  const dockRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openRafRef = useRef<number | null>(null);
  const prevActiveGroupRef = useRef(resolveActiveDockGroup(activeTab, false));

  const menuEngaged = menuOpen || isClosingMenu;
  const activeGroup = resolveActiveDockGroup(activeTab, menuEngaged);
  const coreIdx = resolveCoreTabIndex(activeTab);
  resolveExploreTabIndex(activeTab, exploreMode);
  const showAura = shouldShowProfileAura(activeGroup, menuOpen);
  resolveProfileFooterState(isSignedIn);

  const identity = resolveProfileIdentityDisplay({
    isSignedIn,
    displayName: userName,
    sequenceNumber,
    sequenceTitle,
  });

  const cancelPendingMenuTimers = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (openRafRef.current !== null) {
      window.cancelAnimationFrame(openRafRef.current);
      openRafRef.current = null;
    }
  };

  const openMenu = () => {
    cancelPendingMenuTimers();
    setIsClosingMenu(false);
    setMenuOpen(true);
    openRafRef.current = window.requestAnimationFrame(() => {
      openRafRef.current = window.requestAnimationFrame(() => {
        openRafRef.current = null;
        setDrawerOpen(true);
      });
    });
  };

  const closeMenu = (immediate = false) => {
    cancelPendingMenuTimers();
    setDrawerOpen(false);
    setMenuOpen(false);
    if (immediate) {
      setIsClosingMenu(false);
      return;
    }
    setIsClosingMenu(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsClosingMenu(false);
    }, 290);
  };

  // Broadcast menu visibility so floating Ryu companion fades smoothly out of the way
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
      cancelPendingMenuTimers();
      try {
        window.dispatchEvent(
          new CustomEvent('ryuxy:profile-popover', { detail: { open: false } })
        );
      } catch {
        // ignore
      }
    };
  }, []);

  // Trigger subtle specular rim-light sweep when morphing between groups
  useEffect(() => {
    if (prevActiveGroupRef.current !== activeGroup) {
      prevActiveGroupRef.current = activeGroup;
      setSheenPulse(true);
      const t = window.setTimeout(() => setSheenPulse(false), 450);
      return () => window.clearTimeout(t);
    }
  }, [activeGroup]);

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

  const handleCoreTap = (tab: 'anime' | 'lists' | 'friends') => {
    closeMenu(true);
    onSelectTab(tab);
  };

  const handleExploreOpen = () => {
    closeMenu(true);
    if (activeTab === 'manga') {
      onSelectTab('manga');
    } else {
      onSelectExploreMode(exploreMode);
      onSelectTab('explore');
    }
  };

  const handleExploreSubTap = (itemId: 'anime' | 'manga' | 'cinema') => {
    closeMenu(true);
    if (itemId === 'manga') {
      onSelectTab('manga');
    } else {
      onSelectExploreMode(itemId);
      onSelectTab('explore');
    }
  };

  const handleProfileToggle = () => {
    if (menuOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  };

  const handleMenuRowTap = (key: ProfileMenuKey) => {
    closeMenu(true);
    onSelectProfileSection(key);
  };

  const CoreActiveIcon = coreIdx === 1 ? RxListsIcon : coreIdx === 2 ? RxFriendsIcon : RxHomeIcon;
  const isCoreExpanded = activeGroup === 'core';
  const isExploreExpanded = activeGroup === 'explore';
  const isProfileExpanded = activeGroup === 'profile';

  const barHeightClass = 'h-[54px]';
  const orbSizeClass = 'w-[54px] h-[54px]';
  const innerOrbSizeClass = 'w-[clamp(38px,10.5vw,44px)] h-[clamp(38px,10.5vw,44px)]';

  const renderCalmAvatar = (sizeClass: string, showMonogram = false) => (
    <div
      className={`relative ${sizeClass} rounded-full overflow-hidden flex items-center justify-center shrink-0 transition-all duration-300`}
      style={
        avatarUrl
          ? { backgroundColor: 'rgba(255,255,255,0.06)' }
          : {
              background: `radial-gradient(circle at 30% 25%, ${roleColor}55 0%, ${roleColor}22 52%, rgba(12,12,16,0.82) 100%)`,
              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), inset 0 0 0 1px ${roleColor}44`,
            }
      }
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={identity.displayName}
          className="w-full h-full object-cover"
          draggable={false}
        />
      ) : showMonogram ? (
        <span
          className="font-display text-sm font-bold tracking-tight"
          style={{ color: '#FFFFFF' }}
        >
          {identity.monogram}
        </span>
      ) : (
        <RxUserBadgeIcon className="w-[46%] h-[46%] text-white/90" strokeWidth={1.9} />
      )}
    </div>
  );

  return (
    <div ref={dockRef} className="lg:hidden">
      {/* Smooth Bottom Gradient Scrim fading bright posters behind the floating dock */}
      <div
        aria-hidden="true"
        className="fixed inset-x-0 bottom-0 z-40 pointer-events-none h-[118px] opacity-100"
        style={{
          background: 'var(--glass-dock-scrim)',
        }}
      />

      {/* Light Dim Scrim behind dock when Pill 3 menu is grown — keeps Home/Explore orbs & Pill 3 sharp */}
      <div
        aria-hidden="true"
        onClick={() => closeMenu()}
        className={`rx-lg-backdrop fixed inset-0 z-40 ${
          menuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Floating Obsidian Liquid-Glass Bottom Dock (fluid edge-to-edge, low bottom anchor) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed left-2.5 right-2.5 z-50 flex items-end gap-1.5 pointer-events-none"
        style={{
          bottom: 'calc(6px + env(safe-area-inset-bottom, 0px))',
          transitionTimingFunction: 'cubic-bezier(0.32, 1.18, 0.36, 1)',
        }}
      >
        {/* PILL 1 (LEFT — CORE GROUP: Home · My Lists · Friends / 54px Home Orb / Merged [Home | Explore] Companion Pill) */}
        <div
          className={`rx-lg-pill relative overflow-hidden flex items-center pointer-events-auto ${
            isCoreExpanded
              ? `flex-1 min-w-0 ${barHeightClass} p-[5px]`
              : isProfileExpanded
              ? `${barHeightClass} w-fit px-[5px] gap-1 shrink-0`
              : `${orbSizeClass} justify-center shrink-0`
          }`}
        >
          <div
            aria-hidden="true"
            className={`rx-lg-sheen-layer ${sheenPulse && isCoreExpanded ? 'is-sweeping' : ''}`}
          />

          {/* MODE A: Core expanded -> horizontal active-orb + side-label capsule row */}
          {isCoreExpanded && (
            <div className="relative z-10 w-full min-w-0 flex items-center justify-between gap-1 px-0.5">
              {[
                { id: 'anime' as const, label: 'Home', Icon: RxHomeIcon },
                { id: 'lists' as const, label: 'My Lists', Icon: RxListsIcon },
                { id: 'friends' as const, label: 'Friends', Icon: RxFriendsIcon },
              ].map(({ id, label, Icon }) => {
                const selected = activeTab === id;
                const showLabel = selected;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleCoreTap(id)}
                    aria-current={selected ? 'page' : undefined}
                    aria-label={label}
                    tabIndex={!menuOpen ? 0 : -1}
                    className={`rx-lg-tab-capsule cursor-pointer ${
                      selected
                        ? `is-active ${showLabel ? `is-expanded w-fit shrink-0 ${innerOrbSizeClass.split(' ')[1]} pr-3.5` : 'is-compact'}`
                        : `${innerOrbSizeClass} shrink-0 justify-center`
                    }`}
                  >
                    <span className="rx-lg-orb-slot">
                      <Icon
                        filled={selected}
                        className="w-[20px] h-[20px]"
                        strokeWidth={1.85}
                      />
                      {id === 'friends' && pendingFriendsCount > 0 && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.85)]"
                        />
                      )}
                    </span>
                    <span
                      aria-hidden={!showLabel}
                      className={`rx-lg-tab-label-wrap ${showLabel ? 'is-open' : ''}`}
                    >
                      <span className="rx-lg-tab-label-inner text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--glass-text)] leading-none whitespace-nowrap">
                        {label}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* MODE B: Explore expanded -> Collapsed Core Icon Orb */}
          {isExploreExpanded && (
            <button
              type="button"
              onClick={() =>
                handleCoreTap(coreIdx === 1 ? 'lists' : coreIdx === 2 ? 'friends' : 'anime')
              }
              aria-label="Core navigation"
              className="w-full h-full flex items-center justify-center text-[var(--glass-text)] opacity-88 hover:opacity-100 transition-transform duration-200 active:scale-[0.92] cursor-pointer"
            >
              <span className={`${innerOrbSizeClass} rounded-full flex items-center justify-center`}>
                <CoreActiveIcon className="w-[20px] h-[20px]" strokeWidth={1.9} />
              </span>
            </button>
          )}

          {/* MODE C: Profile active / menu open -> Symmetrical merged [Home | Explore] Companion Pill */}
          {isProfileExpanded && (
            <div className="relative z-10 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() =>
                  handleCoreTap(coreIdx === 1 ? 'lists' : coreIdx === 2 ? 'friends' : 'anime')
                }
                aria-label={menuOpen ? 'Close menu and go to Home' : 'Core navigation'}
                className={`${innerOrbSizeClass} rounded-full bg-[var(--glass-pill-bg)] hover:bg-[var(--glass-border)] flex items-center justify-center text-[var(--glass-text)] opacity-88 hover:opacity-100 transition-all duration-200 active:scale-[0.92] cursor-pointer shrink-0`}
              >
                <CoreActiveIcon className="w-[20px] h-[20px]" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={handleExploreOpen}
                aria-label={menuOpen ? 'Close menu and open Explore' : 'Open Explore'}
                className={`${innerOrbSizeClass} rounded-full bg-[var(--glass-pill-bg)] hover:bg-[var(--glass-border)] flex items-center justify-center text-[var(--glass-text)] opacity-88 hover:opacity-100 transition-all duration-200 active:scale-[0.92] cursor-pointer shrink-0`}
              >
                <RxExploreIcon className="w-[20px] h-[20px]" strokeWidth={1.9} />
              </button>
            </div>
          )}
        </div>

        {/* PILL 2 (MIDDLE — EXPLORE GROUP: Anime · Manga · Cinema / [Explore | Profile] Companion Pill) */}
        {!isProfileExpanded && (
          <div
            className={`rx-lg-pill relative overflow-hidden flex items-center pointer-events-auto ${
              isCoreExpanded
                ? `${barHeightClass} w-fit px-[5px] gap-1 shrink-0`
                : `flex-1 min-w-0 ${barHeightClass} p-[5px]`
            }`}
          >
            <div
              aria-hidden="true"
              className={`rx-lg-sheen-layer ${sheenPulse && isExploreExpanded ? 'is-sweeping' : ''}`}
            />

            {/* MODE A: Core expanded -> Companion Pill (Compass + monochrome Profile icon) */}
            {isCoreExpanded && (
              <div className="relative z-10 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={handleExploreOpen}
                  aria-label="Open Explore"
                  tabIndex={!menuOpen ? 0 : -1}
                  className={`${innerOrbSizeClass} rounded-full bg-[var(--glass-pill-bg)] hover:bg-[var(--glass-border)] flex items-center justify-center text-[var(--glass-text)] opacity-88 hover:opacity-100 transition-all duration-200 active:scale-[0.92] cursor-pointer shrink-0`}
                >
                  <RxExploreIcon className="w-[20px] h-[20px]" strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  onClick={handleProfileToggle}
                  aria-label="Open Profile menu"
                  aria-expanded={menuOpen}
                  tabIndex={!menuOpen ? 0 : -1}
                  className={`${innerOrbSizeClass} rounded-full bg-[var(--glass-pill-bg)] hover:bg-[var(--glass-border)] flex items-center justify-center text-[var(--glass-text)] opacity-88 hover:opacity-100 transition-all duration-200 active:scale-[0.92] cursor-pointer shrink-0`}
                >
                  <RxUserBadgeIcon className="w-[20px] h-[20px]" strokeWidth={1.9} />
                </button>
              </div>
            )}

            {/* MODE B: Explore expanded -> Full-width balanced horizontal active-orb + side-label pill (Anime · Manga · Cinema) */}
            {isExploreExpanded && (
              <div className="relative z-10 w-full min-w-0 flex items-center justify-between gap-1 px-0.5">
                {[
                  { id: 'anime' as const, label: 'Anime', Icon: RxAnimeIcon },
                  { id: 'manga' as const, label: 'Manga', Icon: RxMangaIcon },
                  { id: 'cinema' as const, label: 'Cinema', Icon: RxCinemaIcon },
                ].map(({ id, label, Icon }) => {
                  const selected =
                    (id === 'manga' && activeTab === 'manga') ||
                    (id !== 'manga' && activeTab === 'explore' && exploreMode === id);
                  const showLabel = selected;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleExploreSubTap(id)}
                      aria-current={selected ? 'page' : undefined}
                      aria-label={label}
                      tabIndex={!menuOpen ? 0 : -1}
                      className={`rx-lg-tab-capsule cursor-pointer ${
                        selected
                          ? `is-active ${showLabel ? `is-expanded w-fit shrink-0 ${innerOrbSizeClass.split(' ')[1]} pr-3.5` : 'is-compact'}`
                          : `${innerOrbSizeClass} shrink-0 justify-center`
                      }`}
                    >
                      <span className="rx-lg-orb-slot">
                        <Icon
                          filled={selected}
                          className="w-[20px] h-[20px]"
                          strokeWidth={1.85}
                        />
                      </span>
                      <span
                        aria-hidden={!showLabel}
                        className={`rx-lg-tab-label-wrap ${showLabel ? 'is-open' : ''}`}
                      >
                        <span className="rx-lg-tab-label-inner text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--glass-text)] leading-none whitespace-nowrap">
                          {label}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PILL 3 (RIGHT — PROFILE ORB / EXPANDED PROFILE PILL THAT GROWS SEAMLESSLY UPWARD AT EXACT SAME WIDTH) */}
        {!isCoreExpanded && (
          <div
            role={menuOpen ? 'dialog' : undefined}
            aria-modal={menuOpen || undefined}
            aria-label={menuOpen ? 'Profile navigation menu' : undefined}
            className={`rx-lg-pill rx-lg-pill3-shell relative overflow-hidden flex flex-col justify-end pointer-events-auto ${
              isProfileExpanded ? 'flex-1 min-w-0' : `${orbSizeClass} shrink-0`
            } ${menuEngaged ? 'is-menu-open' : ''}`}
            style={
              showAura && !menuOpen
                ? {
                    boxShadow: `0 14px 34px rgba(0,0,0,0.7), 0 0 20px ${roleColor}40, inset 0 1px 0 rgba(255,255,255,0.28), inset 0 0 0 1px ${roleColor}66`,
                  }
                : undefined
            }
          >
            <div
              aria-hidden="true"
              className={`rx-lg-sheen-layer ${menuOpen ? 'is-sweeping' : ''}`}
            />

            {/* UPWARD-GROWING MENU DRAWER — 6 Menu Rows cleanly at top above subtle hairline divider */}
            {isProfileExpanded && (
              <div
                aria-hidden={!menuOpen}
                className={`rx-lg-menu-drawer relative z-10 w-full ${
                  drawerOpen ? 'is-open' : 'is-closed'
                }`}
              >
                <div className="rx-lg-menu-drawer-inner">
                  <div className="px-2 pt-2.5 pb-2 border-b border-[var(--glass-border)]">
                    {/* 6 Plush Menu Rows with Staggered Entrance & Follow-Through Chevrons */}
                    <div className="flex flex-col gap-1" role="menu">
                      {(canAccessAdmin
                        ? [...PROFILE_MENU_ITEMS, SYSTEM_CONSOLE_MENU_ITEM]
                        : PROFILE_MENU_ITEMS
                      ).map((item, idx) => {
                        const Icon = MENU_ICONS[item.key];
                        const isActive =
                          activeTab === 'profile' && activeProfileSection === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            role="menuitem"
                            tabIndex={menuOpen ? 0 : -1}
                            onClick={() => handleMenuRowTap(item.key)}
                            style={{
                              transitionDelay: drawerOpen
                                ? `${computeStaggerDelayMs(idx)}ms`
                                : '0ms',
                            }}
                            className={`rx-lg-menu-row w-full flex items-center justify-between gap-1.5 py-2.5 px-2 rounded-2xl text-left active:scale-[0.97] cursor-pointer ${
                              isActive
                                ? 'rx-lg-menu-row-active text-[var(--glass-text)]'
                                : 'bg-transparent hover:bg-[var(--glass-pill-bg)] border border-transparent text-[var(--glass-text)]'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0 flex-1">
                              <span
                                className={`w-[32px] h-[32px] rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                                  isActive
                                    ? 'border-[var(--glass-border)] bg-[var(--glass-pill-bg)]'
                                    : 'bg-[var(--glass-pill-bg)] border-[var(--glass-border)]'
                                }`}
                                style={
                                  isActive
                                    ? { color: 'var(--rx-accent-text, var(--glass-text))' }
                                    : undefined
                                }
                              >
                                <Icon className="w-[16px] h-[16px]" strokeWidth={1.85} />
                              </span>
                              <span className="min-w-0 flex flex-col leading-tight">
                                <span className="text-[13.5px] font-semibold text-[var(--glass-text)] tracking-[-0.01em] truncate">
                                  {item.label}
                                </span>
                                <span className="text-[10px] tracking-[-0.015em] text-[var(--glass-text-muted)] truncate mt-0.5">
                                  {item.subtitle}
                                </span>
                              </span>
                            </span>
                            <ChevronRight
                              style={{
                                transitionDelay: drawerOpen
                                  ? `${computeFollowThroughDelayMs(idx)}ms`
                                  : '0ms',
                              }}
                              className={`rx-lg-row-chevron w-3.5 h-3.5 shrink-0 text-[var(--glass-text-muted)] ${
                                isActive ? 'opacity-90' : 'opacity-50'
                              }`}
                              strokeWidth={2}
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* BOTTOM EXTENDED TAB BAR OF PILL 3: [PFP + Name & Sequence] ... [ChevronUp / X] aligned flush with 54px companion pill */}
            {isProfileExpanded ? (
              <div className="relative z-10 w-full shrink-0 h-[54px] flex items-center justify-between gap-2 pl-2 pr-2">
                {/* Persistent thumb-level identity button (tapping toggles menu open/closed) */}
                <button
                  type="button"
                  onClick={handleProfileToggle}
                  aria-label={menuOpen ? 'Close Profile menu' : 'Open Profile menu'}
                  aria-expanded={menuOpen}
                  className="flex items-center gap-2 min-w-0 flex-1 h-full text-left active:scale-[0.97] transition-transform duration-150 cursor-pointer"
                >
                  <div className="relative w-[36px] h-[36px] flex items-center justify-center shrink-0">
                    {showAura && profileAvatarSlot && isSignedIn ? (
                      <div className="w-[36px] h-[36px] scale-[0.95] flex items-center justify-center">
                        {profileAvatarSlot}
                      </div>
                    ) : (
                      <div
                        className="w-full h-full rounded-full flex items-center justify-center p-[1.5px]"
                        style={{
                          background: `linear-gradient(135deg, ${roleColor}AA 0%, rgba(255,255,255,0.24) 50%, ${roleColor}66 100%)`,
                          boxShadow: menuOpen ? `0 0 14px ${roleColor}44` : undefined,
                        }}
                      >
                        {renderCalmAvatar('w-full h-full', true)}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex flex-col items-start justify-center leading-tight overflow-hidden">
                    <span className="text-[13px] font-semibold text-[var(--glass-text)] tracking-[-0.015em] truncate max-w-full whitespace-nowrap">
                      {identity.displayName}
                    </span>
                    <span className="flex items-center gap-1 min-w-0 max-w-full mt-0.5">
                      {sequenceEmblemSrc && (
                        <img
                          src={sequenceEmblemSrc}
                          alt=""
                          aria-hidden="true"
                          className="w-3 h-3 object-contain shrink-0"
                        />
                      )}
                      <span
                        className="text-[10px] font-semibold truncate max-w-full whitespace-nowrap"
                        style={{ color: roleColor }}
                      >
                        {identity.sequenceLine}
                      </span>
                    </span>
                  </div>
                </button>

                {/* Right-side action orb: smoothly swaps ChevronUp ↔ theme-accented circular X close orb */}
                <div className="relative shrink-0 w-9 h-9 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={handleProfileToggle}
                    aria-hidden={menuOpen}
                    aria-label="Open Profile menu"
                    tabIndex={!menuOpen ? 0 : -1}
                    className={`absolute inset-0 rounded-full bg-[var(--glass-pill-bg)] border border-[var(--glass-border)] flex items-center justify-center text-[var(--glass-text)] opacity-88 hover:opacity-100 active:scale-[0.90] transition-all duration-200 cursor-pointer ${
                      menuOpen
                        ? 'opacity-0 scale-75 rotate-90 pointer-events-none'
                        : 'opacity-100 scale-100 rotate-0 pointer-events-auto'
                    }`}
                  >
                    <ChevronUp className="w-[15px] h-[15px]" strokeWidth={1.9} />
                  </button>
                  <button
                    type="button"
                    onClick={() => closeMenu()}
                    aria-hidden={!menuOpen}
                    tabIndex={menuOpen ? 0 : -1}
                    aria-label="Close Profile menu"
                    className={`rx-lg-close-orb absolute inset-0 rounded-full flex items-center justify-center active:scale-[0.90] transition-all duration-200 cursor-pointer ${
                      menuOpen
                        ? 'opacity-100 scale-100 rotate-0 pointer-events-auto'
                        : 'opacity-0 scale-75 -rotate-90 pointer-events-none'
                    }`}
                  >
                    <RxCloseIcon className="w-[16px] h-[16px]" strokeWidth={2.25} />
                  </button>
                </div>
              </div>
            ) : (
              /* Explore active -> Compact 54px monochrome Profile icon orb (no PFP when collapsed) */
              <button
                type="button"
                onClick={handleProfileToggle}
                aria-label="Open Profile menu"
                aria-expanded={menuOpen}
                tabIndex={!menuOpen ? 0 : -1}
                className="w-full h-full flex items-center justify-center text-[var(--glass-text)] opacity-88 hover:opacity-100 active:scale-[0.92] transition-transform duration-200 cursor-pointer"
              >
                <span className={`${innerOrbSizeClass} rounded-full flex items-center justify-center`}>
                  <RxUserBadgeIcon className="w-[20px] h-[20px]" strokeWidth={1.9} />
                </span>
              </button>
            )}
          </div>
        )}
      </nav>
    </div>
  );
};
