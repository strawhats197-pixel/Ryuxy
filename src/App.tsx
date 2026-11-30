import React, {useCallback, useEffect, useRef, useState} from 'react';
import {App as CapApp} from '@capacitor/app';
import {Capacitor} from '@capacitor/core';
import {
  Bookmark,
  BookOpen,
  Compass,
  LogOut,
  Search,
  ShieldBan,
  Sparkles,
  Tv,
  UserCircle2,
  Users,
} from 'lucide-react';
import {AnimeDetailSheet} from './components/AnimeDetailSheet';
import {ErrorBoundary} from './components/ErrorBoundary';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {RaphaelAssistantModal} from './components/RaphaelAssistantModal';
import {SignInModal} from './components/SignInModal';
import {WaterRippleOverlay} from './components/WaterRippleOverlay';
import {VaultProvider, useVault} from './context/VaultContext';
import {AnimeMedia, MediaStatus} from './types/anime';
import {ExploreView} from './views/ExploreView';
import {FriendsView} from './views/FriendsView';
import {HomeView} from './views/HomeView';
import {MangaView} from './views/MangaView';
import {MyListsView} from './views/MyListsView';
import {ProfileAdminView} from './views/ProfileAdminView';

type TabKey = 'anime' | 'manga' | 'explore' | 'lists' | 'friends' | 'profile';

const PRIMARY_NAV_ITEMS: {
  key: Exclude<TabKey, 'profile'>;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{className?: string}>;
}[] = [
  {key: 'anime', label: 'Anime', mobileLabel: 'Anime', icon: Tv},
  {key: 'manga', label: 'Manga', mobileLabel: 'Manga', icon: BookOpen},
  {key: 'explore', label: 'Explore', mobileLabel: 'Explore', icon: Compass},
  {key: 'lists', label: 'My Lists', mobileLabel: 'My Lists', icon: Bookmark},
  {key: 'friends', label: 'Friends', mobileLabel: 'Friends', icon: Users},
];

const AppShell: React.FC = () => {
  const {
    user,
    isBanned,
    currentUserProfile,
    activeAvatarUrl,
    requestSignIn,
    signOut,
    syncPendingWidgetUpdates,
    signInPromptOpen,
    setSignInPromptOpen,
    watchlistArray,
  } = useVault();
  const [activeTab, setActiveTab] = useState<TabKey>('anime');
  const [exploreStatusFilter, setExploreStatusFilter] = useState<MediaStatus | ''>('');
  const [exploreAiPanel, setExploreAiPanel] = useState<'picks' | 'wallpapers' | null>(null);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [detailInitial, setDetailInitial] = useState<AnimeMedia | null>(null);
  const [raphaelOpen, setRaphaelOpen] = useState(false);
  const [hasUpdate, setHasUpdate] = useState(false);
  const [exitToastVisible, setExitToastVisible] = useState(false);

  const readerCloseRef = useRef<(() => void) | null>(null);
  const lastBackPressRef = useRef<number>(0);

  const registerReaderClose = useCallback((fn: (() => void) | null) => {
    readerCloseRef.current = fn;
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg?.waiting) setHasUpdate(true);
      })
      .catch(() => undefined);
  }, []);

  // Native Android hardware/gesture back button + deep link + widget resume sync
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    const handles: Array<{remove: () => Promise<void>}> = [];

    const handleDeepUrl = (rawUrl?: string | null) => {
      if (!rawUrl) return;
      if (rawUrl.includes('ryuxy://raphael')) {
        setRaphaelOpen(true);
      }
    };

    void CapApp.getLaunchUrl()
      .then((res) => {
        if (active && res?.url) handleDeepUrl(res.url);
      })
      .catch(() => undefined);

    CapApp.addListener('appUrlOpen', (event) => {
      handleDeepUrl(event.url);
    })
      .then((l) => {
        if (active) handles.push(l);
        else void l.remove();
      })
      .catch(() => undefined);

    CapApp.addListener('appStateChange', (state) => {
      if (state.isActive) {
        void syncPendingWidgetUpdates();
      }
    })
      .then((l) => {
        if (active) handles.push(l);
        else void l.remove();
      })
      .catch(() => undefined);

    CapApp.addListener('backButton', () => {
      if (readerCloseRef.current) {
        readerCloseRef.current();
        return;
      }
      if (raphaelOpen) {
        setRaphaelOpen(false);
        return;
      }
      if (detailId !== null) {
        setDetailId(null);
        return;
      }
      if (signInPromptOpen) {
        setSignInPromptOpen(false);
        return;
      }
      if (activeTab !== 'anime') {
        setActiveTab('anime');
        return;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        void CapApp.exitApp();
      } else {
        lastBackPressRef.current = now;
        setExitToastVisible(true);
        setTimeout(() => setExitToastVisible(false), 2000);
      }
    })
      .then((listener) => {
        if (active) {
          handles.push(listener);
        } else {
          void listener.remove();
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
      handles.forEach((h) => void h.remove().catch(() => undefined));
    };
  }, [detailId, raphaelOpen, signInPromptOpen, activeTab, setSignInPromptOpen, syncPendingWidgetUpdates]);

  const openMedia = (media: AnimeMedia) => {
    setDetailInitial(media);
    setDetailId(media.id);
  };

  const openMediaById = (id: number) => {
    setDetailInitial(null);
    setDetailId(id);
  };

  const handleOpenExploreUpcoming = () => {
    setExploreStatusFilter('NOT_YET_RELEASED');
    setExploreAiPanel(null);
    setActiveTab('explore');
  };

  const handleOpenWallpapers = () => {
    setExploreStatusFilter('');
    setExploreAiPanel('wallpapers');
    setActiveTab('explore');
  };

  const handleSelectTab = (tab: TabKey) => {
    if (tab !== 'explore') {
      setExploreStatusFilter('');
      setExploreAiPanel(null);
    }
    setActiveTab(tab);
  };

  const activeNav = PRIMARY_NAV_ITEMS.find((n) => n.key === activeTab);
  const displayName = currentUserProfile.displayName || user?.displayName || 'Ryuxy Member';

  if (user && isBanned) {
    return (
      <div className="min-h-screen bg-[var(--rx-bg)] text-slate-100 flex items-center justify-center p-6">
        <div className="rx-glass-panel rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-300 flex items-center justify-center mx-auto">
            <ShieldBan className="w-7 h-7" />
          </div>
          <h1 className="font-display text-xl font-bold text-white">Account Suspended</h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Your UID has been restricted from community features by Ryuxy staff. Sign out or contact the Monarch owner for appeal.
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white inline-flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  const activeTabIdx = PRIMARY_NAV_ITEMS.findIndex((n) => n.key === activeTab);

  return (
    <div className="relative min-h-screen bg-[var(--rx-bg)] text-[var(--rx-text,#F1F5F9)] flex flex-col lg:flex-row overflow-x-hidden">
      {/* Subtle Theme-Reactive Ambient Light Orbs (fixed so they never push header down) */}
      <div
        aria-hidden="true"
        className="rx-ambient-orb fixed pointer-events-none z-0 -top-24 -left-20 w-72 h-72 opacity-25"
        style={{backgroundColor: 'var(--rx-accent)'}}
      />
      <div
        aria-hidden="true"
        className="rx-ambient-orb fixed pointer-events-none z-0 bottom-12 -right-24 w-80 h-80 opacity-20"
        style={{backgroundColor: 'var(--rx-secondary)'}}
      />

      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[var(--rx-sidebar)] border-r border-white/8 p-5 justify-between relative z-10">
        <div className="space-y-6">
          <button
            onClick={() => handleSelectTab('anime')}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <img src="/icon.svg" alt="Ryuxy" className="w-9 h-9 rounded-xl shrink-0" />
            <span className="font-display text-xl font-bold tracking-tight text-white">
              Ryuxy
            </span>
          </button>

          {/* Desktop Quick Search + Raphael AI Trigger */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectTab('explore')}
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-300 flex items-center gap-2"
            >
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span>Search...</span>
            </button>
            <button
              type="button"
              onClick={() => setRaphaelOpen(true)}
              className="rx-pill-cta min-h-[40px] px-3 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 shrink-0"
              title="Open Raphael AI"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Raphael</span>
            </button>
          </div>

          <nav className="space-y-1.5" aria-label="Primary Navigation">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => handleSelectTab(item.key)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'rx-pill-cta text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.key === 'lists' && watchlistArray.length > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isActive ? 'text-white/90' : 'text-slate-400'
                      }`}
                    >
                      {watchlistArray.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Bottom: PWA Install + Profile Card */}
        <div className="space-y-3 pt-4 border-t border-white/8">
          <PWAInstallButton />
          <button
            onClick={() => handleSelectTab('profile')}
            className={`w-full min-h-[48px] p-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors ${
              activeTab === 'profile'
                ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/60'
                : 'bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border-white/8'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {activeAvatarUrl ? (
                <img
                  src={activeAvatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-xs font-bold flex items-center justify-center shrink-0">
                  {user ? displayName.charAt(0).toUpperCase() : 'G'}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {user ? displayName : 'Profile & Settings'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {user
                    ? currentUserProfile.username
                      ? `@${currentUserProfile.username}`
                      : 'Cloud synced'
                    : 'Themes, AI & Backup'}
                </div>
              </div>
            </div>
            {hasUpdate && (
              <span
                className="w-2.5 h-2.5 rounded-full bg-[var(--rx-secondary)] shrink-0"
                title="Update available"
              />
            )}
          </button>

          {!user && (
            <button
              onClick={() =>
                requestSignIn('Sign in with Google to sync watchlists and connect with friends.')
              }
              className="w-full min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Compact App Header with Safe Area Inset + Search + Glowing Raphael Trigger */}
      <header className="lg:hidden sticky top-0 z-30 pt-[env(safe-area-inset-top)] rx-glass-panel border-b border-white/10">
        <div className="h-12 px-4 flex items-center justify-between gap-2">
          <button
            onClick={() => handleSelectTab('anime')}
            className="flex items-center gap-2.5 min-h-[44px] shrink-0"
          >
            <img src="/icon.svg" alt="Ryuxy" className="w-7 h-7 rounded-lg" />
            <span className="font-display text-base font-bold text-white tracking-tight">
              {activeTab === 'anime'
                ? 'Ryuxy'
                : activeTab === 'profile'
                ? 'Profile'
                : activeNav?.mobileLabel}
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => handleSelectTab('explore')}
              aria-label="Search directory"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setRaphaelOpen(true)}
              className="rx-pill-cta min-h-[34px] px-3 rounded-full text-xs font-bold text-white inline-flex items-center gap-1.5"
              aria-label="Open Raphael AI"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Raphael</span>
            </button>
            <button
              onClick={() => handleSelectTab('profile')}
              aria-label="Profile and settings"
              className={`relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full ${
                activeTab === 'profile' ? 'text-[var(--rx-accent-bright)]' : 'text-slate-300'
              }`}
            >
              {activeAvatarUrl ? (
                <img
                  src={activeAvatarUrl}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className={`w-7 h-7 rounded-full object-cover border ${
                    activeTab === 'profile' ? 'border-[var(--rx-accent)]' : 'border-white/20'
                  }`}
                />
              ) : (
                <UserCircle2 className="w-6 h-6" />
              )}
              {hasUpdate && (
                <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[var(--rx-secondary)] ring-2 ring-[var(--rx-bg)]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="relative z-10 flex-1 min-w-0 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 lg:pt-7 pb-24 lg:pb-8">
        {activeTab === 'anime' && (
          <HomeView
            onSelectAnime={openMedia}
            onSelectAnimeId={openMediaById}
            onOpenExploreUpcoming={handleOpenExploreUpcoming}
            onOpenWallpapers={handleOpenWallpapers}
          />
        )}
        {activeTab === 'manga' && <MangaView onSelectMedia={openMedia} />}
        {activeTab === 'explore' && (
          <ExploreView
            onSelectAnime={openMedia}
            initialStatusFilter={exploreStatusFilter}
            initialPanel={exploreAiPanel}
          />
        )}
        {activeTab === 'lists' && (
          <MyListsView
            onSelectAnimeId={openMediaById}
            onGoExplore={() => handleSelectTab('explore')}
          />
        )}
        {activeTab === 'friends' && <FriendsView onSelectAnimeId={openMediaById} />}
        {activeTab === 'profile' && (
          <ProfileAdminView
            onSelectMedia={openMedia}
            onUpdateAvailabilityChange={setHasUpdate}
          />
        )}
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar with Gliding Curved Notch & Safe Area Inset */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40"
      >
        <div className="relative h-16 overflow-visible">
          {activeTabIdx >= 0 ? (
            <>
              {/* Gliding Curved-Notch Backdrop (200% wide strip, pure GPU translate3d) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden -top-[1px]"
              >
                <div
                  className="flex h-full w-[200%] will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
                  style={{
                    transform: `translate3d(${-45 + activeTabIdx * 10}%, 0, 0)`,
                  }}
                >
                  <div className="flex-1 h-full bg-[var(--rx-sidebar)] border-t border-white/12" />
                  <svg
                    width="96"
                    height="65"
                    viewBox="0 0 96 65"
                    preserveAspectRatio="none"
                    className="w-[96px] h-full shrink-0 block"
                  >
                    <path
                      d="M 0 0.5 C 18 0.5, 22 26, 48 26 C 74 26, 78 0.5, 96 0.5 L 96 65 L 0 65 Z"
                      fill="var(--rx-sidebar)"
                    />
                    <path
                      d="M 0 0.5 C 18 0.5, 22 26, 48 26 C 74 26, 78 0.5, 96 0.5"
                      fill="none"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="1"
                    />
                  </svg>
                  <div className="flex-1 h-full bg-[var(--rx-sidebar)] border-t border-white/12" />
                </div>
              </div>

              {/* Gliding Elevated Active Icon Orb */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 w-1/5 flex justify-center will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] z-10"
                style={{
                  transform: `translate3d(${activeTabIdx * 100}%, 0, 0)`,
                }}
              >
                <div
                  className="w-11 h-11 -mt-5 rounded-full border border-white/25 flex items-center justify-center"
                  style={{
                    background:
                      'linear-gradient(135deg, var(--rx-accent), var(--rx-accent-hover, var(--rx-accent)))',
                    boxShadow:
                      '0 8px 20px -4px var(--rx-accent-glow, var(--rx-glow)), inset 0 1px 0 rgba(255,255,255,0.35)',
                  }}
                />
              </div>
            </>
          ) : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[var(--rx-sidebar)] border-t border-white/12"
            />
          )}

          {/* 5 Tab Buttons */}
          <div className="relative z-20 grid grid-cols-5 items-center h-full">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectTab(item.key)}
                  className={`min-h-[56px] flex flex-col items-center justify-end pb-2 gap-1 transition-colors ${
                    isActive
                      ? 'text-[var(--rx-accent-bright)]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span
                    className={`will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                      isActive ? '-translate-y-[18px] scale-110 text-white' : 'translate-y-0 scale-100'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span
                    className={`text-[10px] tracking-tight whitespace-nowrap transition-opacity duration-200 ${
                      isActive ? 'font-bold text-white' : 'font-medium'
                    }`}
                  >
                    {item.mobileLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="h-[env(safe-area-inset-bottom)] bg-[var(--rx-sidebar)]" />
      </nav>

      {/* Exit Confirmation Toast for Android Back Button */}
      {exitToastVisible && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900/95 border border-white/15 text-xs font-medium text-white shadow-xl pointer-events-none whitespace-nowrap">
          Press back again to exit
        </div>
      )}

      {/* Modals, Water Ripple & Offline Banner */}
      <AnimeDetailSheet
        animeId={detailId}
        initialMedia={detailInitial}
        onClose={() => setDetailId(null)}
        onNavigateAnime={openMediaById}
        onRegisterReaderClose={registerReaderClose}
      />
      <RaphaelAssistantModal
        open={raphaelOpen}
        onClose={() => setRaphaelOpen(false)}
        onSelectAnime={openMedia}
      />
      <SignInModal />
      <OfflineIndicator />
      <WaterRippleOverlay />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <VaultProvider>
        <AppShell />
      </VaultProvider>
    </ErrorBoundary>
  );
}
