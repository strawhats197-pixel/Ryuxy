import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, ChevronUp } from 'lucide-react';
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
  resolveActiveDockGroup,
  resolveCoreTabIndex,
  resolveExploreTabIndex,
  resolveProfileFooterState,
  resolveProfileIdentityDisplay,
  resolveScrollShrink,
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
  profileAvatarSlot?: React.ReactNode;
}

const MENU_ICONS: Record<
  ProfileMenuKey,
  React.FC<{ className?: string; strokeWidth?: number }>
> = {
  account: RxUserBadgeIcon,
  appearance: RxThemesIcon,
  extensions: RxExtensionsIcon,
  ai: RxAiKeyIcon,
  updates: RxBackupIcon,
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
  profileAvatarSlot,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isClosingMenu, setIsClosingMenu] = useState(false);
  const [isShrunk, setIsShrunk] = useState(false);
  const [sheenPulse, setSheenPulse] = useState(false);

  const dockRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openRafRef = useRef<number | null>(null);
  const prevScrollYRef = useRef(0);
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
    setIsShrunk(false);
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
    if (menuOpen) {
      setIsShrunk(false);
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

  // Shrink-on-scroll listener (60fps rAF-throttled, disabled while menu is grown)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    prevScrollYRef.current = window.scrollY || 0;
    let rafId = 0;

    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const y = Math.max(0, window.scrollY || 0);
        setIsShrunk((prev) => resolveScrollShrink(y, prevScrollYRef.current, prev, menuOpen));
        prevScrollYRef.current = y;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [menuOpen]);

  // Expand active label smoothly whenever switching primary tabs
  useEffect(() => {
    setIsShrunk(false);
    prevScrollYRef.current = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
  }, [activeTab, exploreMode]);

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

  const handleDockExpandTap = () => {
    if (isShrunk) setIsShrunk(false);
  };

  const handleCoreTap = (tab: 'anime' | 'lists' | 'friends') => {
    setIsShrunk(false);
    closeMenu(true);
    onSelectTab(tab);
  };

  const handleExploreOpen = () => {
    setIsShrunk(false);
    closeMenu(true);
    if (activeTab === 'manga') {
      onSelectTab('manga');
    } else {
      onSelectExploreMode(exploreMode);
      onSelectTab('explore');
    }
  };

  const handleExploreSubTap = (itemId: 'anime' | 'manga' | 'cinema') => {
    setIsShrunk(false);
    closeMenu(true);
    if (itemId === 'manga') {
      onSelectTab('manga');
    } else {
      onSelectExploreMode(itemId);
      onSelectTab('explore');
    }
  };

  const handleProfileToggle = () => {
    setIsShrunk(false);
    if (menuOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  };

  const handleMenuRowTap = (key: ProfileMenuKey) => {
    setIsShrunk(false);
    closeMenu(true);
    onSelectProfileSection(key);
  };

  const CoreActiveIcon = coreIdx === 1 ? RxListsIcon : coreIdx === 2 ? RxFriendsIcon : RxHomeIcon;
  const isCoreExpanded = activeGroup === 'core';
  const isExploreExpanded = activeGroup === 'explore';
  const isProfileExpanded = activeGroup === 'profile';

  const compact = isShrunk && !menuEngaged;
  const barHeightClass = 'h-[56px]';
  const orbSizeClass = 'w-[56px] h-[56px]';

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
        className={`fixed inset-x-0 bottom-0 z-40 pointer-events-none transition-all duration-300 ${
          compact ? 'h-[86px] opacity-75' : 'h-[118px] opacity-100'
        }`}
        style={{
          background:
            'linear-gradient(to top, rgba(6,6,8,0.90) 15%, rgba(6,6,8,0.40) 60%, transparent 100%)',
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

      {/* Floating 3-Pill Obsidian Liquid-Glass Bottom Dock (snug horizontal active-orb + side-label capsules) */}
      <nav
        aria-label="Mobile Navigation"
        onClick={handleDockExpandTap}
        className="fixed left-3 right-3 z-50 flex items-end justify-between gap-2 pointer-events-none"
        style={{
          bottom: 'calc(8px + env(safe-area-inset-bottom, 0px))',
          transitionTimingFunction: 'cubic-bezier(0.32, 1.18, 0.36, 1)',
        }}
      >
        {/* PILL 1 (LEFT — CORE GROUP: Home · My Lists · Friends / 56px Home Orb) */}
        <div
          className={`rx-lg-pill relative overflow-hidden flex items-center pointer-events-auto ${
            isCoreExpanded
              ? `w-fit max-w-full ${barHeightClass} p-[6px]`
              : `${orbSizeClass} justify-center shrink-0`
          }`}
        >
          <div
            aria-hidden="true"
            className={`rx-lg-sheen-layer ${sheenPulse && isCoreExpanded ? 'is-sweeping' : ''}`}
          />

          {/* Expanded horizontal active-orb + side-label capsule row */}
          {isCoreExpanded ? (
            <div className="relative z-10 flex items-center gap-[6px]">
              {[
                { id: 'anime' as const, label: 'Home', Icon: RxHomeIcon },
                { id: 'lists' as const, label: 'My Lists', Icon: RxListsIcon },
                { id: 'friends' as const, label: 'Friends', Icon: RxFriendsIcon },
              ].map(({ id, label, Icon }) => {
                const selected = activeTab === id;
                const showLabel = selected && !compact;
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
                        ? `is-active ${showLabel ? 'is-expanded' : 'is-compact'}`
                        : 'w-[42px] justify-center'
                    }`}
                  >
                    <span className="rx-lg-orb-slot">
                      <Icon
                        filled={selected}
                        className="w-[19px] h-[19px]"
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
                      <span className="rx-lg-tab-label-inner text-[13.5px] font-semibold tracking-[-0.01em] text-white leading-none">
                        {label}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            /* Collapsed Core Icon Orb (stays visible bottom-left when Explore or Profile menu is open) */
            <button
              type="button"
              onClick={() =>
                handleCoreTap(coreIdx === 1 ? 'lists' : coreIdx === 2 ? 'friends' : 'anime')
              }
              aria-label={menuOpen ? 'Close menu and go to Home' : 'Core navigation'}
              className="w-full h-full flex items-center justify-center text-white/88 hover:text-white transition-transform duration-200 active:scale-[0.92] cursor-pointer"
            >
              <CoreActiveIcon className="w-[20px] h-[20px]" strokeWidth={1.9} />
            </button>
          )}
        </div>

        {/* PILL 2 (MIDDLE — EXPLORE GROUP: Anime · Manga · Cinema / Companion Pill / 56px Explore Orb) */}
        <div
          className={`rx-lg-pill relative overflow-hidden flex items-center pointer-events-auto ${
            isCoreExpanded
              ? `w-[104px] ${barHeightClass} justify-between px-[6px] gap-1 shrink-0`
              : isExploreExpanded
              ? `w-fit max-w-full ${barHeightClass} p-[6px]`
              : `${orbSizeClass} justify-center shrink-0`
          }`}
        >
          <div
            aria-hidden="true"
            className={`rx-lg-sheen-layer ${sheenPulse && isExploreExpanded ? 'is-sweeping' : ''}`}
          />

          {/* MODE A: Core expanded -> Companion Pill (Compass + full-bleed PFP) */}
          {isCoreExpanded && (
            <div className="relative z-10 w-full flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={handleExploreOpen}
                aria-label="Open Explore"
                tabIndex={!menuOpen ? 0 : -1}
                className="w-[42px] h-[42px] rounded-full bg-white/[0.06] hover:bg-white/[0.11] flex items-center justify-center text-white/82 hover:text-white transition-all duration-200 active:scale-[0.92] cursor-pointer shrink-0"
              >
                <RxExploreIcon className="w-[19px] h-[19px]" strokeWidth={1.9} />
              </button>
              <button
                type="button"
                onClick={handleProfileToggle}
                aria-label="Open Profile menu"
                aria-expanded={menuOpen}
                tabIndex={!menuOpen ? 0 : -1}
                className="w-[42px] h-[42px] rounded-full shrink-0 flex items-center justify-center transition-transform duration-200 active:scale-[0.92] cursor-pointer"
              >
                {renderCalmAvatar('w-[42px] h-[42px]')}
              </button>
            </div>
          )}

          {/* MODE B: Explore expanded -> Snug horizontal active-orb + side-label pill (Anime · Manga · Cinema) */}
          {isExploreExpanded && (
            <div className="relative z-10 flex items-center gap-[6px]">
              {[
                { id: 'anime' as const, label: 'Anime', Icon: RxAnimeIcon },
                { id: 'manga' as const, label: 'Manga', Icon: RxMangaIcon },
                { id: 'cinema' as const, label: 'Cinema', Icon: RxCinemaIcon },
              ].map(({ id, label, Icon }) => {
                const selected =
                  (id === 'manga' && activeTab === 'manga') ||
                  (id !== 'manga' && activeTab === 'explore' && exploreMode === id);
                const showLabel = selected && !compact;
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
                        ? `is-active ${showLabel ? 'is-expanded' : 'is-compact'}`
                        : 'w-[42px] justify-center'
                    }`}
                  >
                    <span className="rx-lg-orb-slot">
                      <Icon
                        filled={selected}
                        className="w-[19px] h-[19px]"
                        strokeWidth={1.85}
                      />
                    </span>
                    <span
                      aria-hidden={!showLabel}
                      className={`rx-lg-tab-label-wrap ${showLabel ? 'is-open' : ''}`}
                    >
                      <span className="rx-lg-tab-label-inner text-[13.5px] font-semibold tracking-[-0.01em] text-white leading-none">
                        {label}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* MODE C: Profile active / menu open -> Identical 56px Compass icon orb on bottom-left */}
          {isProfileExpanded && (
            <button
              type="button"
              onClick={handleExploreOpen}
              aria-label={menuOpen ? 'Close menu and open Explore' : 'Open Explore'}
              className="w-full h-full flex items-center justify-center text-white/88 hover:text-white transition-transform duration-200 active:scale-[0.92] cursor-pointer"
            >
              <RxExploreIcon className="w-[20px] h-[20px]" strokeWidth={1.9} />
            </button>
          )}
        </div>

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

            {/* UPWARD-GROWING MENU DRAWER — 5 Menu Rows cleanly at top above subtle hairline divider */}
            {isProfileExpanded && (
              <div
                aria-hidden={!menuOpen}
                className={`rx-lg-menu-drawer relative z-10 w-full ${
                  drawerOpen ? 'is-open' : 'is-closed'
                }`}
              >
                <div className="rx-lg-menu-drawer-inner">
                  <div className="px-2 pt-2.5 pb-2 border-b border-white/[0.08]">
                    {/* 5 Plush Menu Rows with Staggered Entrance & Follow-Through Chevrons */}
                    <div className="flex flex-col gap-1" role="menu">
                      {PROFILE_MENU_ITEMS.map((item, idx) => {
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
                                ? 'rx-lg-menu-row-active text-white'
                                : 'bg-transparent hover:bg-white/[0.06] border border-transparent text-white/92'
                            }`}
                          >
                            <span className="flex items-center gap-2 min-w-0 flex-1">
                              <span
                                className={`w-[32px] h-[32px] rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                                  isActive
                                    ? 'border-white/20 bg-white/[0.12]'
                                    : 'bg-white/[0.07] border-white/[0.10]'
                                }`}
                                style={
                                  isActive
                                    ? { color: 'var(--rx-accent-bright, #FFFFFF)' }
                                    : undefined
                                }
                              >
                                <Icon className="w-[16px] h-[16px]" strokeWidth={1.85} />
                              </span>
                              <span className="min-w-0 flex flex-col leading-tight">
                                <span className="text-[13.5px] font-semibold text-white tracking-[-0.01em] truncate">
                                  {item.label}
                                </span>
                                <span className="text-[10px] tracking-[-0.015em] text-zinc-400 truncate mt-0.5">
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
                              className={`rx-lg-row-chevron w-3.5 h-3.5 shrink-0 ${
                                isActive ? 'text-white/75' : 'text-white/30'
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

            {/* BOTTOM EXTENDED TAB BAR OF PILL 3: [PFP + Name & Sequence] ... [ChevronUp / X] aligned flush with 56px Home & Explore orbs */}
            {isProfileExpanded ? (
              <div className="relative z-10 w-full shrink-0 h-[56px] flex items-center justify-between gap-2 pl-2 pr-2">
                {/* Persistent thumb-level identity button (tapping toggles menu open/closed) */}
                <button
                  type="button"
                  onClick={handleProfileToggle}
                  aria-label={menuOpen ? 'Close Profile menu' : 'Open Profile menu'}
                  aria-expanded={menuOpen}
                  className="flex items-center gap-2 min-w-0 flex-1 h-full text-left active:scale-[0.97] transition-transform duration-150 cursor-pointer"
                >
                  <div className="relative w-[38px] h-[38px] flex items-center justify-center shrink-0">
                    {showAura && profileAvatarSlot && isSignedIn ? (
                      <div className="w-[38px] h-[38px] scale-[0.95] flex items-center justify-center">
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
                    <span className="text-[13px] font-semibold text-white tracking-[-0.015em] truncate max-w-full whitespace-nowrap">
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
                    className={`absolute inset-0 rounded-full bg-white/[0.08] border border-white/14 flex items-center justify-center text-white/88 hover:text-white active:scale-[0.90] transition-all duration-200 cursor-pointer ${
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
              /* Explore active -> Compact 56px Profile Orb */
              <button
                type="button"
                onClick={handleProfileToggle}
                aria-label="Open Profile menu"
                aria-expanded={menuOpen}
                tabIndex={!menuOpen ? 0 : -1}
                className="w-full h-full flex items-center justify-center active:scale-[0.92] transition-transform duration-200 cursor-pointer"
              >
                {renderCalmAvatar('w-[44px] h-[44px]')}
              </button>
            )}
          </div>
        )}
      </nav>
    </div>
  );
};
