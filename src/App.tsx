import React, {useCallback, useEffect, useRef, useState} from 'react';
import {App as CapApp} from '@capacitor/app';
import {Capacitor} from '@capacitor/core';
import {
  Bookmark,
  BookOpen,
  Compass,
  Search,
  Tv,
  UserCircle2,
  Users,
} from 'lucide-react';
import {AnimeDetailSheet} from './components/AnimeDetailSheet';
import {ErrorBoundary} from './components/ErrorBoundary';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {SignInModal} from './components/SignInModal';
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
    currentUserProfile,
    activeAvatarUrl,
    requestSignIn,
    signInPromptOpen,
    setSignInPromptOpen,
    watchlistArray,
  } = useVault();
  const [activeTab, setActiveTab] = useState<TabKey>('anime');
  const [exploreStatusFilter, setExploreStatusFilter] = useState<MediaStatus | ''>('');
  const [exploreAiPanel, setExploreAiPanel] = useState<'picks' | 'wallpapers' | null>(null);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [detailInitial, setDetailInitial] = useState<AnimeMedia | null>(null);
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

  // Native Android hardware/gesture back button navigation
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    let handle: {remove: () => Promise<void>} | null = null;

    CapApp.addListener('backButton', () => {
      if (readerCloseRef.current) {
        readerCloseRef.current();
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
          handle = listener;
        } else {
          void listener.remove();
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
      if (handle) void handle.remove();
    };
  }, [detailId, signInPromptOpen, activeTab, setSignInPromptOpen]);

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

  return (
    <div className="min-h-screen bg-[var(--rx-bg)] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[var(--rx-sidebar)] border-r border-white/8 p-5 justify-between">
        <div className="space-y-8">
          <button
            onClick={() => handleSelectTab('anime')}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <img src="/icon.svg" alt="Ryuxy" className="w-9 h-9 rounded-xl shrink-0" />
            <span className="font-display text-xl font-bold tracking-tight text-white">
              Ryuxy
            </span>
          </button>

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
                      ? 'bg-[var(--rx-accent)] text-white'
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

      {/* Mobile Compact App Header with Safe Area Inset */}
      <header className="lg:hidden sticky top-0 z-30 pt-[env(safe-area-inset-top)] bg-[var(--rx-bg)]/95 backdrop-blur-md border-b border-white/8">
        <div className="h-12 px-4 flex items-center justify-between">
          <button
            onClick={() => handleSelectTab('anime')}
            className="flex items-center gap-2.5 min-h-[44px]"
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

          <div className="flex items-center gap-1">
            <button
              onClick={() => handleSelectTab('explore')}
              aria-label="Search directory"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-300 hover:text-white"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              onClick={() => handleSelectTab('profile')}
              aria-label="Profile and settings"
              className={`relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full ${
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
      <main className="flex-1 min-w-0 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 lg:pt-7 pb-24 lg:pb-8">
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

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar with Safe Area Inset */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--rx-sidebar)]/95 backdrop-blur-md border-t border-white/10 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 items-center h-15">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                onClick={() => handleSelectTab(item.key)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  isActive
                    ? 'text-[var(--rx-accent-bright)]'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? 'text-[var(--rx-secondary)]' : ''}`} />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Exit Confirmation Toast for Android Back Button */}
      {exitToastVisible && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900/95 border border-white/15 text-xs font-medium text-white shadow-xl pointer-events-none whitespace-nowrap">
          Press back again to exit
        </div>
      )}

      {/* Modals & Indicators */}
      <AnimeDetailSheet
        animeId={detailId}
        initialMedia={detailInitial}
        onClose={() => setDetailId(null)}
        onNavigateAnime={openMediaById}
        onRegisterReaderClose={registerReaderClose}
      />
      <SignInModal />
      <OfflineIndicator />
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
