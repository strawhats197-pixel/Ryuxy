import React, {Suspense, startTransition, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {App as CapApp} from '@capacitor/app';
import {Capacitor, registerPlugin} from '@capacitor/core';
import {doc, getDoc} from 'firebase/firestore';
import {
  Check,
  Film,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Search,
  Share2,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import {LuxuryFrameKey} from './components/SovereignRoleBadge';
import {CollectorAvatarMedallion} from './components/CollectorAvatarMedallion';
import {ErrorBoundary} from './components/ErrorBoundary';
import {MiniMusicPlayer} from './components/MiniMusicPlayer';
import {resolveUserWaveCoatKey} from './components/NavEnergyWave';
import {LiquidGlassDock} from './components/LiquidGlassDock';
import {ExploreMode, ProfileMenuKey, getProfileSectionLabel} from './utils/liquidGlassDock';
import {runModeSwitchTransition} from './utils/themeTransition';
import type {MyListsTarget} from './views/MyListsView';
import {ScopedSearchOverlay, SearchScope} from './components/ScopedSearchOverlay';
import {NavTabIcon, NavTabKey} from './components/NavTabIcon';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {RaphaelMark} from './components/RaphaelMark';
import {RxSearchIcon} from './components/icons/RyuxyIcons';
import {RyuCompanionOverlay} from './components/RyuCompanionOverlay';
import {RyuxyLaunchSplash} from './components/RyuxyLaunchSplash';
import {RyuxyLoader} from './components/RyuxyLoader';
import {shouldHideRyuFromFlags} from './services/ryuVisibility';
import {SignInModal} from './components/SignInModal';
import {UpdateAvailableModal} from './components/UpdateAvailableModal';
import {MandatoryUpdateLockModal} from './components/MandatoryUpdateLockModal';
import {WaterRippleOverlay} from './components/WaterRippleOverlay';
import {AppUpdateProvider, useAppUpdater} from './context/AppUpdateContext';
import {VaultProvider, useVault} from './context/VaultContext';
import {
  db,
  getAppLockConfig,
  getAppLockLockoutStatus,
  isOwnerAuthUser,
  verifyAppLockPin,
} from './lib/firebase';
import {computeLifetimeLevel, getLevelTitle} from './services/appMeta';
import {getCollectorEmblemForLevel} from './services/collectorEmblems';
import {parseCinemaId, resolveCanonicalCinemaId} from './services/tmdb';
import {
  ResolvedMusicTrack,
  ensureTrackPlayableStream,
  getMusicAppLabel,
  openPreferredMusicApp,
  resolvePlayableAudioSrc,
  triggerSilentBackgroundMusicIntent,
} from './services/musicPlayer';
import {
  getSpotifyPlaybackState,
  playSpotifyTrackUriInBackground,
  seekSpotifyPosition,
  skipSpotifyTrack,
  toggleSpotifyPlayPause,
} from './services/spotifyAuth';
import {
  checkAndApplyBackgroundIconRotation,
  ensureIconRotationInitialized,
} from './services/dynamicAppIcon';
import {AnimeMedia, MediaFormat, MediaStatus, MediaType} from './types/anime';
import {parseMediaDeepLinkParam} from './services/part4Logic';
import {
  IncomingWallpaperSharePayload,
  parseIncomingShareEventDetail,
  parseWebShareTargetParams,
} from './services/shareImport';
import {HomeView} from './views/HomeView';

const ExploreView = React.lazy(() =>
  import('./views/ExploreView').then((m) => ({default: m.ExploreView}))
);
const MangaView = React.lazy(() =>
  import('./views/MangaView').then((m) => ({default: m.MangaView}))
);
const MyListsView = React.lazy(() =>
  import('./views/MyListsView').then((m) => ({default: m.MyListsView}))
);
const FriendsView = React.lazy(() =>
  import('./views/FriendsView').then((m) => ({default: m.FriendsView}))
);
const ProfileAdminView = React.lazy(() =>
  import('./views/ProfileAdminView').then((m) => ({default: m.ProfileAdminView}))
);
const WallpaperStudioView = React.lazy(() =>
  import('./views/WallpaperStudioView').then((m) => ({default: m.WallpaperStudioView}))
);
const RyuSanctuaryView = React.lazy(() =>
  import('./views/RyuSanctuaryView').then((m) => ({default: m.RyuSanctuaryView}))
);
const AnimeDetailSheet = React.lazy(() =>
  import('./components/AnimeDetailSheet').then((m) => ({default: m.AnimeDetailSheet}))
);
const PublicProfileModal = React.lazy(() =>
  import('./components/PublicProfileModal').then((m) => ({default: m.PublicProfileModal}))
);
const LevelMilestoneModal = React.lazy(() =>
  import('./components/LevelMilestoneModal').then((m) => ({default: m.LevelMilestoneModal}))
);
const OnboardingModal = React.lazy(() =>
  import('./components/OnboardingModal').then((m) => ({default: m.OnboardingModal}))
);
const RaphaelAssistantModal = React.lazy(() =>
  import('./components/RaphaelAssistantModal').then((m) => ({default: m.RaphaelAssistantModal}))
);
import {SequenceAdvancementToast} from './components/SequenceAdvancementToast';

interface RyuxyShareNativePlugin {
  consumePendingShare(): Promise<{
    hasShare?: boolean;
    id?: string;
    type?: 'url' | 'image';
    value?: string;
    title?: string;
    text?: string;
    url?: string;
    imageDataUrl?: string;
  }>;
}

const RyuxyShareNative = Capacitor.isNativePlatform()
  ? registerPlugin<RyuxyShareNativePlugin>('RyuxyShare')
  : null;

type TabKey =
  | 'anime'
  | 'manga'
  | 'explore'
  | 'lists'
  | 'friends'
  | 'leaderboard'
  | 'trivia'
  | 'wallpapers'
  | 'profile';

interface SharedListItemPreview {
  id: number;
  title: string;
  cover?: string;
  mediaType?: MediaType;
  format?: MediaFormat;
}

interface SharedListPayload {
  name: string;
  emoji?: string;
  ownerName?: string;
  items: SharedListItemPreview[];
}

const PRIMARY_NAV_ITEMS: {
  key: NavTabKey;
  label: string;
  mobileLabel: string;
}[] = [
  {key: 'anime', label: 'Anime', mobileLabel: 'Anime'},
  {key: 'manga', label: 'Read', mobileLabel: 'Read'},
  {key: 'explore', label: 'Explore', mobileLabel: 'Explore'},
  {key: 'lists', label: 'My Lists', mobileLabel: 'My Lists'},
  {key: 'friends', label: 'Friends', mobileLabel: 'Friends'},
];

function decodeShareParam(raw: string): SharedListPayload | null {
  try {
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 ? '='.repeat(4 - (base64.length % 4)) : '';
    const binary = atob(base64 + pad);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SharedListPayload>;
    if (!parsed || !Array.isArray(parsed.items)) return null;
    const items: SharedListItemPreview[] = parsed.items
      .filter((i) => i && typeof i.id === 'number' && typeof i.title === 'string')
      .map((i) => ({
        id: Number(i.id),
        title: String(i.title),
        cover: typeof i.cover === 'string' ? i.cover : undefined,
        mediaType: i.mediaType,
        format: i.format,
      }));
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Shared Ryuxy List',
      emoji: typeof parsed.emoji === 'string' ? parsed.emoji : '✨',
      ownerName: typeof parsed.ownerName === 'string' ? parsed.ownerName : undefined,
      items,
    };
  } catch {
    return null;
  }
}

function previewItemToAnimeMedia(item: SharedListItemPreview): AnimeMedia {
  const isBook =
    item.mediaType === 'BOOK' ||
    item.format === 'EPUB' ||
    item.format === 'PDF' ||
    item.format === 'BOOK';
  const isManga = !isBook && item.mediaType === 'MANGA';
  const isCinema = !isBook && (item.mediaType === 'CINEMA' || item.id >= 100_000_000);
  return {
    id: item.id,
    idMal: null,
    type: item.mediaType || (isBook ? 'BOOK' : isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME'),
    title: {english: item.title, romaji: item.title, native: null},
    coverImage: {large: item.cover || null, extraLarge: item.cover || null, color: null},
    bannerImage: null,
    description: null,
    genres: [],
    averageScore: null,
    popularity: null,
    format: item.format || (isManga ? 'MANGA' : 'TV'),
    episodes: null,
    chapters: null,
    volumes: null,
    duration: null,
    status: null,
    startDate: null,
    endDate: null,
    season: null,
    seasonYear: null,
    nextAiringEpisode: null,
  };
}

const AppShell: React.FC = () => {
  const {
    user,
    authReady,
    isBanned,
    isOwner,
    isAdmin,
    userRole,
    sentinelUids,
    staffSettings,
    currentUserProfile,
    activeAvatarUrl,
    xpStats,
    watchlist,
    watchlistLoaded,
    watchlistArray,
    customLists,
    upsertWatchlist,
    requestSignIn,
    signOut,
    syncPendingWidgetUpdates,
    preferences,
    updatePreferences,
    signInPromptOpen,
    setSignInPromptOpen,
    toastNotification,
    dismissToast,
    publicProfileUid,
    closePublicProfile,
    pendingLevelMilestone,
    isAuthResolved,
    isCloudProfileSynced,
    isOnline,
    pendingOfflineCount,
    onboardingDone,
    incomingFriendRequests,
  } = useVault();
  const [activeTab, setActiveTab] = useState<TabKey>('anime');
  const [exploreMode, setExploreMode] = useState<ExploreMode>('anime');
  const [profileTargetSection, setProfileTargetSection] = useState<{
    section: Exclude<ProfileMenuKey, 'wallpapers' | 'friends' | 'leaderboard' | 'arena'>;
    seq: number;
  } | null>(null);
  const [listsTarget, setListsTarget] = useState<MyListsTarget | null>(null);
  const [wallpaperBloomFromDock, setWallpaperBloomFromDock] = useState(false);
  const [visitedTabs, setVisitedTabs] = useState<Set<TabKey>>(() => new Set(['anime']));
  const [tabSlideDir, setTabSlideDir] = useState<'left' | 'right' | null>(null);
  const [exploreStatusFilter, setExploreStatusFilter] = useState<MediaStatus | ''>('');
  const [exploreAiPanel, setExploreAiPanel] = useState<'picks' | 'wallpapers' | null>(null);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [detailInitial, setDetailInitial] = useState<AnimeMedia | null>(null);
  const [detailScrollTarget, setDetailScrollTarget] = useState<'launcher' | null>(null);
  const [detailOrigin, setDetailOrigin] = useState<{x: number; y: number} | null>(null);
  const [exploreFromTopSearch, setExploreFromTopSearch] = useState(false);
  const [searchOverlayOpen, setSearchOverlayOpen] = useState(false);
  const lastPointerOriginRef = useRef<{x: number; y: number; at: number} | null>(null);
  const [raphaelOpen, setRaphaelOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const captureOrigin = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('article, button, a, [role="button"]') as HTMLElement | null;
      if (anchor) {
        const rect = anchor.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          lastPointerOriginRef.current = {
            x: Math.round(rect.left + rect.width / 2),
            y: Math.round(rect.top + rect.height / 2),
            at: Date.now(),
          };
          return;
        }
      }
      lastPointerOriginRef.current = {
        x: Math.round(e.clientX),
        y: Math.round(e.clientY),
        at: Date.now(),
      };
    };
    window.addEventListener('pointerdown', captureOrigin, {capture: true, passive: true});
    return () => window.removeEventListener('pointerdown', captureOrigin, {capture: true});
  }, []);
  const [ryuSanctuaryOpen, setRyuSanctuaryOpen] = useState(false);
  const [splashFinished, setSplashFinished] = useState(false);
  const handleSplashFinished = React.useCallback(() => {
    setSplashFinished(true);
  }, []);
  const [wallpaperStudioOpen, setWallpaperStudioOpen] = useState(false);
  const [deepLinkMediaId, setDeepLinkMediaId] = useState<string | null>(null);
  const [incomingWallpaperShare, setIncomingWallpaperShare] =
    useState<IncomingWallpaperSharePayload | null>(null);
  const {hasUpdate, mandatoryStatus, openModal: openUpdateModal} = useAppUpdater();
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [exitToastVisible, setExitToastVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setHeaderScrolled((window.scrollY || 0) > 12);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  const [sharedPreview, setSharedPreview] = useState<SharedListPayload | null>(null);
  const [addingAllShared, setAddingAllShared] = useState(false);

  const [appLocked, setAppLocked] = useState(false);
  const [appLockPinInput, setAppLockPinInput] = useState('');
  const [appLockError, setAppLockError] = useState('');
  const [verifyingAppLock, setVerifyingAppLock] = useState(false);
  const appLockUnlockedSessionRef = useRef(false);
  const prevAuthUidRef = useRef<string | null | undefined>(undefined);
  const userUidRef = useRef<string | undefined>(user?.uid);
  userUidRef.current = user?.uid;
  const watchlistRef = useRef(watchlist);
  watchlistRef.current = watchlist;
  const handledShareParamRef = useRef<string | null>(null);
  const exitToastTimerRef = useRef<number | null>(null);

  const [activeMusicTrack, setActiveMusicTrack] = useState<ResolvedMusicTrack | null>(null);
  const [musicQueue, setMusicQueue] = useState<ResolvedMusicTrack[]>([]);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [isResolvingMusic, setIsResolvingMusic] = useState(false);
  const [externalFallbackTrackId, setExternalFallbackTrackId] = useState<string | null>(null);
  const [musicCurrentTime, setMusicCurrentTime] = useState(0);
  const [musicDuration, setMusicDuration] = useState(0);
  const [isMusicMuted, setIsMusicMuted] = useState(false);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioFallbackTimerRef = useRef<number | null>(null);
  const spotifyToggleInFlightRef = useRef(false);
  const playReqIdRef = useRef(0);
  const activeTrackRef = useRef<ResolvedMusicTrack | null>(null);
  activeTrackRef.current = activeMusicTrack;
  const preferredMusicApp = preferences.preferredMusicApp;

  const clearAudioFallbackTimer = useCallback(() => {
    if (audioFallbackTimerRef.current !== null) {
      window.clearTimeout(audioFallbackTimerRef.current);
      audioFallbackTimerRef.current = null;
    }
  }, []);

  const musicAudioObjectRevokeRef = useRef<(() => void) | null>(null);
  const revokeActiveAudioObjectUrl = useCallback(() => {
    if (musicAudioObjectRevokeRef.current) {
      try {
        musicAudioObjectRevokeRef.current();
      } catch {
        // ignore
      }
      musicAudioObjectRevokeRef.current = null;
    }
  }, []);

  const musicRecoveryAttemptedRef = useRef<string | null>(null);

  const triggerSilentFallback = useCallback(
    (track: ResolvedMusicTrack) => {
      clearAudioFallbackTimer();
      revokeActiveAudioObjectUrl();
      const audio = musicAudioRef.current;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      setIsResolvingMusic(false);
      setIsMusicPlaying(false);
      setExternalFallbackTrackId(track.id);
    },
    [clearAudioFallbackTimer, revokeActiveAudioObjectUrl]
  );

  const isSpotifyBackgroundTrack = (track: ResolvedMusicTrack | null | undefined) =>
    Boolean(track && track.source === 'spotify' && track.spotifyUri && !track.spotifyNoActiveDevice);

  const handleLaunchPreferredMusicApp = useCallback(
    (track: ResolvedMusicTrack) => {
      const target =
        track.spotifyNoActiveDevice && track.spotifyUrl
          ? track.spotifyUrl
          : track.spotifyQuery || track.spotifyUrl;
      void openPreferredMusicApp(target, track.spotifyNoActiveDevice ? 'spotify' : preferredMusicApp);
    },
    [preferredMusicApp]
  );

  const startInAppTrack = useCallback(
    async (track: ResolvedMusicTrack, isRecoveryAttempt = false) => {
      const reqId = ++playReqIdRef.current;
      clearAudioFallbackTimer();
      if (!isRecoveryAttempt) {
        musicRecoveryAttemptedRef.current = null;
      }
      setExternalFallbackTrackId(null);
      setMusicCurrentTime(0);
      setMusicDuration(track.durationSec && track.durationSec > 0 ? track.durationSec : 0);

      // Spotify Web API background session mode (no foreground app redirect)
      if (isSpotifyBackgroundTrack(track) && track.spotifyUri) {
        const audio = musicAudioRef.current;
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        }
        setIsResolvingMusic(true);
        const playRes = await playSpotifyTrackUriInBackground(track.spotifyUri);
        if (playReqIdRef.current !== reqId) return;
        setIsResolvingMusic(false);

        if (playRes.ok) {
          const updatedTrack: ResolvedMusicTrack = {
            ...track,
            spotifyDeviceName: playRes.deviceName || track.spotifyDeviceName,
            spotifyNoActiveDevice: false,
            hasFullAudio: true,
          };
          setActiveMusicTrack(updatedTrack);
          setMusicQueue((prev) =>
            prev.some((t) => t.id === updatedTrack.id)
              ? prev.map((t) => (t.id === updatedTrack.id ? updatedTrack : t))
              : [updatedTrack, ...prev]
          );
          setMusicDuration(updatedTrack.durationSec || 0);
          setIsMusicPlaying(true);
          return;
        }

        // Device went asleep -> fall back to in-app preview / audio stream without switching apps
        track = {
          ...track,
          spotifyNoActiveDevice: true,
          streamUrl: track.spotifyPreviewUrl || track.streamUrl || '',
        };
      }

      let playable = track;
      if (
        (isRecoveryAttempt || !playable.streamUrl || !playable.hasFullAudio) &&
        !playable.spotifyPreviewUrl
      ) {
        setIsResolvingMusic(true);
        try {
          playable = await ensureTrackPlayableStream(track, isRecoveryAttempt);
        } catch {
          playable = track;
        }
      }

      if (playReqIdRef.current !== reqId) return;
      setIsResolvingMusic(false);

      if (playable.durationSec && playable.durationSec > 0) {
        setMusicDuration((prev) => (prev > 0 ? prev : playable.durationSec!));
      }

      setActiveMusicTrack(playable);
      setMusicQueue((prev) => {
        let found = false;
        const updated = prev.map((t) => {
          if (t.id === playable.id) {
            found = true;
            return playable;
          }
          return t;
        });
        return found ? updated : [playable, ...prev];
      });

      if (!playable.streamUrl || !playable.hasFullAudio) {
        triggerSilentFallback(playable);
        return;
      }

      const audio = musicAudioRef.current;
      if (!audio) {
        triggerSilentFallback(playable);
        return;
      }

      revokeActiveAudioObjectUrl();
      const resolvedAudio = await resolvePlayableAudioSrc(playable.streamUrl);
      if (playReqIdRef.current !== reqId) {
        resolvedAudio.revoke();
        return;
      }
      if (!resolvedAudio.src) {
        resolvedAudio.revoke();
        if (!isRecoveryAttempt && musicRecoveryAttemptedRef.current !== playable.id && !playable.isLiveStream) {
          musicRecoveryAttemptedRef.current = playable.id;
          void startInAppTrack(playable, true);
        } else {
          triggerSilentFallback(playable);
        }
        return;
      }
      musicAudioObjectRevokeRef.current = resolvedAudio.revoke;

      audio.muted = isMusicMuted;
      audio.src = resolvedAudio.src;
      audio.load();

      let confirmedPlaying = false;
      audioFallbackTimerRef.current = window.setTimeout(() => {
        audioFallbackTimerRef.current = null;
        if (
          playReqIdRef.current === reqId &&
          activeTrackRef.current?.id === playable.id &&
          !confirmedPlaying &&
          (audio.paused || audio.readyState < 2 || audio.error)
        ) {
          if (!isRecoveryAttempt && musicRecoveryAttemptedRef.current !== playable.id && !playable.isLiveStream) {
            musicRecoveryAttemptedRef.current = playable.id;
            void startInAppTrack(playable, true);
          } else {
            triggerSilentFallback(playable);
          }
        }
      }, 7000);

      try {
        await audio.play();
        if (playReqIdRef.current === reqId) {
          confirmedPlaying = true;
          clearAudioFallbackTimer();
          setExternalFallbackTrackId(null);
          setIsMusicPlaying(true);
        }
      } catch {
        if (playReqIdRef.current === reqId && activeTrackRef.current?.id === playable.id) {
          if (!isRecoveryAttempt && musicRecoveryAttemptedRef.current !== playable.id && !playable.isLiveStream) {
            musicRecoveryAttemptedRef.current = playable.id;
            void startInAppTrack(playable, true);
          } else {
            triggerSilentFallback(playable);
          }
        }
      }
    },
    [clearAudioFallbackTimer, isMusicMuted, triggerSilentFallback]
  );

  const handleCloseMusicPlayer = useCallback(() => {
    playReqIdRef.current += 1;
    clearAudioFallbackTimer();
    revokeActiveAudioObjectUrl();
    const audio = musicAudioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    setActiveMusicTrack(null);
    setMusicQueue([]);
    setIsMusicPlaying(false);
    setIsResolvingMusic(false);
    setExternalFallbackTrackId(null);
    setMusicCurrentTime(0);
    setMusicDuration(0);
  }, [clearAudioFallbackTimer, revokeActiveAudioObjectUrl]);

  const handlePlayMusicTrack = useCallback(
    (track: ResolvedMusicTrack, queue?: ResolvedMusicTrack[]) => {
      if (Array.isArray(queue) && queue.length > 0) {
        setMusicQueue(queue);
      } else {
        setMusicQueue((prev) =>
          prev.some((t) => t.id === track.id) ? prev : [track, ...prev]
        );
      }

      const audio = musicAudioRef.current;
      const isSameTrack = activeTrackRef.current?.id === track.id;
      const currentStream = activeTrackRef.current?.streamUrl || track.streamUrl;
      setActiveMusicTrack((prev) => (prev?.id === track.id ? prev : track));

      if (isSameTrack && isSpotifyBackgroundTrack(activeTrackRef.current)) {
        if (spotifyToggleInFlightRef.current) return;
        spotifyToggleInFlightRef.current = true;
        const wasPlaying = isMusicPlaying;
        setIsMusicPlaying(!wasPlaying);
        void toggleSpotifyPlayPause(wasPlaying)
          .then((ok) => {
            if (!ok) setIsMusicPlaying(wasPlaying);
          })
          .finally(() => {
            spotifyToggleInFlightRef.current = false;
          });
        return;
      }

      if (
        isSameTrack &&
        audio &&
        currentStream &&
        audio.src &&
        externalFallbackTrackId !== track.id &&
        !isResolvingMusic
      ) {
        clearAudioFallbackTimer();
        if (!audio.paused) {
          audio.pause();
          setIsMusicPlaying(false);
        } else {
          audio.muted = isMusicMuted;
          void audio
            .play()
            .then(() => {
              setExternalFallbackTrackId(null);
              setIsMusicPlaying(true);
            })
            .catch(() => triggerSilentFallback(activeTrackRef.current || track));
        }
        return;
      }

      void startInAppTrack(track);
    },
    [
      clearAudioFallbackTimer,
      externalFallbackTrackId,
      isMusicMuted,
      isMusicPlaying,
      isResolvingMusic,
      startInAppTrack,
      triggerSilentFallback,
    ]
  );

  const handleToggleMiniMusicPlay = useCallback(() => {
    const track = activeTrackRef.current;
    if (!track) return;
    if (isSpotifyBackgroundTrack(track)) {
      if (spotifyToggleInFlightRef.current) return;
      spotifyToggleInFlightRef.current = true;
      const wasPlaying = isMusicPlaying;
      setIsMusicPlaying(!wasPlaying);
      void toggleSpotifyPlayPause(wasPlaying)
        .then((ok) => {
          if (!ok) setIsMusicPlaying(wasPlaying);
        })
        .finally(() => {
          spotifyToggleInFlightRef.current = false;
        });
      return;
    }
    const audio = musicAudioRef.current;
    if (!track.streamUrl || !track.hasFullAudio || externalFallbackTrackId === track.id) {
      void startInAppTrack(track);
      return;
    }
    if (!audio) return;
    if (!audio.paused) {
      audio.pause();
      setIsMusicPlaying(false);
    } else if (audio.src) {
      audio.muted = isMusicMuted;
      void audio
        .play()
        .then(() => {
          setExternalFallbackTrackId(null);
          setIsMusicPlaying(true);
        })
        .catch(() => void startInAppTrack(track));
    } else {
      void startInAppTrack(track);
    }
  }, [externalFallbackTrackId, isMusicMuted, isMusicPlaying, startInAppTrack]);

  const handleSeekMusic = useCallback((nextTime: number) => {
    const track = activeTrackRef.current;
    const clamped = Math.max(0, nextTime);
    setMusicCurrentTime(clamped);
    if (isSpotifyBackgroundTrack(track)) {
      void seekSpotifyPosition(clamped);
      return;
    }
    const audio = musicAudioRef.current;
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = Math.min(clamped, audio.duration);
    }
  }, []);

  const handleToggleMusicMute = useCallback(() => {
    setIsMusicMuted((prev) => {
      const next = !prev;
      if (musicAudioRef.current) {
        musicAudioRef.current.muted = next;
      }
      return next;
    });
  }, []);

  const handleSkipMusic = useCallback(
    (direction: -1 | 1) => {
      const current = activeTrackRef.current;
      if (isSpotifyBackgroundTrack(current)) {
        if (musicQueue.length > 1 && current) {
          const curIdx = musicQueue.findIndex((t) => t.id === current.id);
          const nextTrack =
            musicQueue[((curIdx >= 0 ? curIdx : 0) + direction + musicQueue.length) % musicQueue.length];
          if (nextTrack) {
            setActiveMusicTrack(nextTrack);
            void startInAppTrack(nextTrack);
            return;
          }
        }
        const reqId = ++playReqIdRef.current;
        void skipSpotifyTrack(direction).then(async (ok) => {
          if (playReqIdRef.current !== reqId) return;
          if (ok) {
            const st = await getSpotifyPlaybackState();
            if (playReqIdRef.current !== reqId) return;
            if (st?.title) {
              setActiveMusicTrack((prev) =>
                prev
                  ? {
                      ...prev,
                      title: st.title || prev.title,
                      artist: st.artist || prev.artist,
                      artworkUrl: st.artworkUrl || prev.artworkUrl,
                      durationSec: st.durationSec || prev.durationSec,
                      spotifyUrl: st.spotifyUrl || prev.spotifyUrl,
                    }
                  : prev
              );
              setMusicDuration(st.durationSec || 0);
              setMusicCurrentTime(st.progressSec || 0);
              setIsMusicPlaying(st.isPlaying);
            }
          }
        });
        return;
      }
      if (musicQueue.length <= 1) return;
      const curIdx = activeTrackRef.current
        ? musicQueue.findIndex((t) => t.id === activeTrackRef.current?.id)
        : 0;
      const baseIdx = curIdx >= 0 ? curIdx : 0;
      const nextIdx = (baseIdx + direction + musicQueue.length) % musicQueue.length;
      const nextTrack = musicQueue[nextIdx];
      if (!nextTrack) return;
      setActiveMusicTrack(nextTrack);
      void startInAppTrack(nextTrack);
    },
    [musicQueue, startInAppTrack]
  );

  // Keep Spotify background playback state & progress bar synced with /v1/me/player
  useEffect(() => {
    if (!isSpotifyBackgroundTrack(activeMusicTrack)) return;
    let cancelled = false;
    const syncOnce = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const st = await getSpotifyPlaybackState();
      if (cancelled || !st) return;
      setIsMusicPlaying(st.isPlaying);
      setMusicCurrentTime(st.progressSec);
      if (st.durationSec > 0) setMusicDuration(st.durationSec);
      if (st.title) {
        setActiveMusicTrack((prev) =>
          prev && isSpotifyBackgroundTrack(prev)
            ? {
                ...prev,
                title: st.title || prev.title,
                artist: st.artist || prev.artist,
                artworkUrl: st.artworkUrl || prev.artworkUrl,
                spotifyDeviceName: st.deviceName || prev.spotifyDeviceName,
                spotifyUrl: st.spotifyUrl || prev.spotifyUrl,
              }
            : prev
        );
      }
    };
    const timer = window.setInterval(() => {
      void syncOnce();
    }, isMusicPlaying ? 1500 : 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [
    activeMusicTrack?.id,
    activeMusicTrack?.source,
    activeMusicTrack?.spotifyUri,
    activeMusicTrack?.spotifyNoActiveDevice,
    isMusicPlaying,
  ]);

  useEffect(() => () => handleCloseMusicPlayer(), [handleCloseMusicPlayer]);

  // Android lock-screen / notification Media Session API controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!activeMusicTrack) {
      try {
        ms.metadata = null;
        ms.playbackState = 'none';
        ms.setActionHandler('play', null);
        ms.setActionHandler('pause', null);
        ms.setActionHandler('previoustrack', null);
        ms.setActionHandler('nexttrack', null);
        ms.setActionHandler('seekto', null);
        ms.setActionHandler('stop', null);
      } catch {
        // ignore unsupported mediaSession clears
      }
      return;
    }

    try {
      const artwork: MediaImage[] = activeMusicTrack.artworkUrl
        ? [
            {src: activeMusicTrack.artworkUrl, sizes: '300x300', type: 'image/jpeg'},
            {src: activeMusicTrack.artworkUrl, sizes: '512x512', type: 'image/jpeg'},
          ]
        : [];
      ms.metadata = new MediaMetadata({
        title: activeMusicTrack.title,
        artist: activeMusicTrack.artist || 'Ryuxy Audio',
        album:
          activeMusicTrack.animeTitle ||
          `${getMusicAppLabel(preferredMusicApp)} · Ryuxy Player`,
        artwork,
      });
      ms.playbackState = isMusicPlaying ? 'playing' : 'paused';
    } catch {
      // ignore unsupported metadata fields
    }

    const bind = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // action unsupported on platform
      }
    };

    bind('play', () => {
      if (!isMusicPlaying) handleToggleMiniMusicPlay();
    });
    bind('pause', () => {
      if (isMusicPlaying) handleToggleMiniMusicPlay();
    });
    bind('previoustrack', musicQueue.length > 1 ? () => handleSkipMusic(-1) : null);
    bind('nexttrack', musicQueue.length > 1 ? () => handleSkipMusic(1) : null);
    bind('seekto', (details) => {
      if (typeof details.seekTime === 'number') {
        handleSeekMusic(details.seekTime);
      }
    });
    bind('stop', () => handleCloseMusicPlayer());
  }, [
    activeMusicTrack,
    isMusicPlaying,
    musicQueue.length,
    preferredMusicApp,
    handleToggleMiniMusicPlay,
    handleSkipMusic,
    handleSeekMusic,
    handleCloseMusicPlayer,
  ]);

  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function' ||
      !activeMusicTrack ||
      activeMusicTrack.isLiveStream
    ) {
      return;
    }
    if (!Number.isFinite(musicDuration) || musicDuration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: musicDuration,
        playbackRate: 1,
        position: Math.max(0, Math.min(musicCurrentTime, musicDuration)),
      });
    } catch {
      // ignore positionState range errors
    }
  }, [activeMusicTrack, musicDuration, musicCurrentTime]);

  useEffect(() => {
    if (!authReady) return;
    const nextUid = user?.uid ?? null;
    if (prevAuthUidRef.current === undefined) {
      prevAuthUidRef.current = nextUid;
      return;
    }
    if (prevAuthUidRef.current !== nextUid) {
      prevAuthUidRef.current = nextUid;
      appLockUnlockedSessionRef.current = false;
      setAppLockPinInput('');
      setAppLockError('');
      setDetailId(null);
      setDetailInitial(null);
      setRaphaelOpen(false);
      setActiveTab('anime');
    }
  }, [authReady, user?.uid]);

  useEffect(() => {
    if (!authReady || appLockUnlockedSessionRef.current) return;
    const cfg = getAppLockConfig(user?.uid);
    setAppLocked(Boolean(cfg.enabled));
  }, [authReady, user?.uid]);

  const handleUnlockAppLock = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = appLockPinInput.trim();
    if (cleaned.length < 6 || verifyingAppLock) return;
    const preLockout = getAppLockLockoutStatus(user?.uid);
    if (preLockout.locked) {
      setAppLockError(`Too many failed attempts. Try again in ${preLockout.retryAfterSeconds}s.`);
      return;
    }
    setVerifyingAppLock(true);
    setAppLockError('');
    try {
      const ok = await verifyAppLockPin(user?.uid, cleaned);
      if (ok) {
        appLockUnlockedSessionRef.current = true;
        setAppLocked(false);
        setAppLockPinInput('');
      } else {
        const postLockout = getAppLockLockoutStatus(user?.uid);
        if (postLockout.locked) {
          setAppLockError(
            `Too many incorrect PINs. Try again in ${postLockout.retryAfterSeconds}s.`
          );
        } else {
          setAppLockError('Incorrect PIN. Please try again.');
        }
      }
    } finally {
      setVerifyingAppLock(false);
    }
  };

  const readerCloseRef = useRef<(() => void) | null>(null);
  const lastBackPressRef = useRef<number>(0);
  const scrollTopByTabRef = useRef<Record<TabKey, number>>({
    anime: 0,
    manga: 0,
    explore: 0,
    lists: 0,
    friends: 0,
    leaderboard: 0,
    trivia: 0,
    wallpapers: 0,
    profile: 0,
  });

  const registerReaderClose = useCallback((fn: (() => void) | null) => {
    readerCloseRef.current = fn;
  }, []);

  const ryuLevel = useMemo(
    () => computeLifetimeLevel(xpStats.lifetimeXP).level,
    [xpStats.lifetimeXP]
  );
  const levelTitleMeta = useMemo(() => getLevelTitle(ryuLevel), [ryuLevel]);
  const dockEmblemMeta = useMemo(() => getCollectorEmblemForLevel(ryuLevel), [ryuLevel]);

  const isMonarchAccount = useMemo(
    () =>
      isOwner ||
      userRole === 'owner' ||
      userRole === 'monarch' ||
      (user ? isOwnerAuthUser(user, null) : false),
    [isOwner, userRole, user]
  );
  const isSentinelAccount = useMemo(
    () =>
      !isMonarchAccount &&
      (isAdmin ||
        userRole === 'admin' ||
        userRole === 'sentinel' ||
        Boolean(user?.uid && sentinelUids.includes(user.uid))),
    [isMonarchAccount, isAdmin, userRole, user?.uid, sentinelUids]
  );
  const energyWaveEnabled = preferences.navCoatEnabled !== false;
  const waveQuality = preferences.navWaveQuality === 'ultra' ? 'ultra' : 'balanced';
  const activeCoatKey = useMemo(
    () =>
      resolveUserWaveCoatKey({
        lifetimeLevel: ryuLevel,
      }),
    [ryuLevel]
  );
  const navCoatKey: LuxuryFrameKey | null = energyWaveEnabled ? activeCoatKey : null;

  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let baseViewportHeight = window.visualViewport?.height || window.innerHeight;
    let blurTimer: number | null = null;
    let disposed = false;
    const capRemoveFns: Array<() => void> = [];

    const isTextEditable = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (tag === 'TEXTAREA' || target.isContentEditable) return true;
      if (tag === 'INPUT') {
        const type = ((target as HTMLInputElement).type || 'text').toLowerCase();
        return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'file', 'color', 'hidden'].includes(type);
      }
      return false;
    };

    const syncViewportState = () => {
      if (disposed) return;
      const currentHeight = window.visualViewport?.height || window.innerHeight;
      if (currentHeight > baseViewportHeight) {
        baseViewportHeight = currentHeight;
      }
      const heightShrink = baseViewportHeight - currentHeight;
      const focusedEditable = isTextEditable(document.activeElement);
      const isCompactViewport = window.innerWidth < 1024;
      if (heightShrink >= 140) {
        setIsKeyboardOpen(true);
      } else if (!focusedEditable || !isCompactViewport) {
        setIsKeyboardOpen(false);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (window.innerWidth < 1024 && isTextEditable(e.target)) {
        setIsKeyboardOpen(true);
      }
    };

    const onFocusOut = () => {
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (disposed) return;
        const stillEditable = isTextEditable(document.activeElement);
        const currentHeight = window.visualViewport?.height || window.innerHeight;
        if (!stillEditable && baseViewportHeight - currentHeight < 140) {
          setIsKeyboardOpen(false);
        }
      }, 120);
    };

    window.visualViewport?.addEventListener('resize', syncViewportState);
    window.addEventListener('resize', syncViewportState);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);

    const capKeyboard = (
      window as unknown as {
        Capacitor?: {
          Plugins?: {
            Keyboard?: {
              addListener?: (
                event: string,
                cb: () => void
              ) => Promise<{remove?: () => void}> | {remove?: () => void};
            };
          };
        };
      }
    ).Capacitor?.Plugins?.Keyboard;
    if (capKeyboard?.addListener) {
      const bindCap = (ev: string, nextOpen: boolean) => {
        try {
          const handle = capKeyboard.addListener?.(ev, () => {
            if (!disposed) setIsKeyboardOpen(nextOpen);
          });
          Promise.resolve(handle)
            .then((listener) => {
              if (listener && typeof listener.remove === 'function') {
                if (disposed) listener.remove();
                else capRemoveFns.push(() => listener.remove?.());
              }
            })
            .catch(() => undefined);
        } catch {
          // ignore if native Keyboard plugin is unavailable
        }
      };
      bindCap('keyboardWillShow', true);
      bindCap('keyboardDidShow', true);
      bindCap('keyboardWillHide', false);
      bindCap('keyboardDidHide', false);
    }

    return () => {
      disposed = true;
      if (blurTimer !== null) window.clearTimeout(blurTimer);
      window.visualViewport?.removeEventListener('resize', syncViewportState);
      window.removeEventListener('resize', syncViewportState);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      capRemoveFns.forEach((fn) => fn());
    };
  }, []);

  // Parse ?share= link on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const shareParam = params.get('share');
    if (!shareParam) return;

    let cancelled = false;

    if (shareParam.startsWith('list:')) {
      const listId = shareParam.slice(5).trim();
      if (!listId) return;
      const localFound = customLists.find((l) => l.id === listId);
      if (localFound) {
        const loadedKey = `${shareParam}:local:loaded`;
        const pendingKey = `${shareParam}:local:pending`;
        if (handledShareParamRef.current === loadedKey) return;
        const items: SharedListItemPreview[] = localFound.anilistIds
          .map((id) => watchlist[id])
          .filter(Boolean)
          .map((entry) => ({
            id: entry.anilistId,
            title: entry.title,
            cover: entry.coverImage,
            mediaType: entry.mediaType,
            format: entry.format,
          }));
        const isResolved = watchlistLoaded || items.length === localFound.anilistIds.length;
        if (!isResolved && handledShareParamRef.current === pendingKey) return;
        handledShareParamRef.current = isResolved ? loadedKey : pendingKey;
        setSharedPreview({
          name: localFound.name,
          emoji: localFound.emoji,
          ownerName: localFound.userName,
          items,
        });
        return;
      }
      if (user) {
        const loadedRemoteKey = `${shareParam}:remote:${user.uid}:loaded`;
        const remoteKey = `${shareParam}:remote:${user.uid}:${watchlistLoaded ? 'loaded' : 'pending'}`;
        if (
          handledShareParamRef.current === loadedRemoteKey ||
          handledShareParamRef.current === remoteKey
        ) {
          return;
        }
        void getDoc(doc(db, 'custom_lists', listId))
          .then((snap) => {
            if (cancelled || !snap.exists()) return;
            handledShareParamRef.current = remoteKey;
            const data = snap.data() as {
              name?: string;
              emoji?: string;
              userName?: string;
              anilistIds?: number[];
            };
            const ids = Array.isArray(data.anilistIds) ? data.anilistIds : [];
            setSharedPreview({
              name: data.name || 'Shared List',
              emoji: data.emoji || '✨',
              ownerName: data.userName,
              items: ids.map((id) => ({
                id,
                title: watchlistRef.current[id]?.title || `Title #${id}`,
                cover: watchlistRef.current[id]?.coverImage,
                mediaType: watchlistRef.current[id]?.mediaType,
                format: watchlistRef.current[id]?.format,
              })),
            });
          })
          .catch(() => undefined);
      }
      return () => {
        cancelled = true;
      };
    }

    if (handledShareParamRef.current === shareParam) return;
    const decoded = decodeShareParam(shareParam);
    if (decoded && decoded.items.length > 0) {
      handledShareParamRef.current = shareParam;
      setSharedPreview(decoded);
    }

    return () => {
      cancelled = true;
    };
  }, [customLists, user, watchlist, watchlistLoaded]);

  // Parse ?media= deep link or PWA ?share-target=1 payload on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const webShare = parseWebShareTargetParams(window.location.search);
    if (webShare) {
      setIncomingWallpaperShare(webShare);
      setDetailId(null);
      setRaphaelOpen(false);
      setVisitedTabs((prev) => new Set(prev).add('wallpapers'));
      setActiveTab('wallpapers');
      const url = new URL(window.location.href);
      for (const key of ['share-target', 'url', 'text', 'title']) {
        url.searchParams.delete(key);
      }
      window.history.replaceState({}, '', url.toString());
      return;
    }

    const mediaId = parseMediaDeepLinkParam(window.location.search);
    if (!mediaId) return;
    setDeepLinkMediaId(mediaId);
    setVisitedTabs((prev) => new Set(prev).add('wallpapers'));
    setActiveTab('wallpapers');
  }, []);

  const handledShareIdsRef = useRef<Set<string>>(new Set());

  const applyIncomingSharePayload = useCallback((payload: IncomingWallpaperSharePayload) => {
    if (!payload.id || handledShareIdsRef.current.has(payload.id)) return;
    handledShareIdsRef.current.add(payload.id);
    if (handledShareIdsRef.current.size > 40) {
      const oldest = handledShareIdsRef.current.values().next().value;
      if (oldest) handledShareIdsRef.current.delete(oldest);
    }
    setIncomingWallpaperShare(payload);
    setDetailId(null);
    setRaphaelOpen(false);
    setVisitedTabs((prev) => new Set(prev).add('wallpapers'));
    setActiveTab('wallpapers');
  }, []);

  const consumeNativeSharePayload = useCallback(async () => {
    if (!RyuxyShareNative) return;
    try {
      const res = await RyuxyShareNative.consumePendingShare();
      if (!res?.hasShare) return;
      applyIncomingSharePayload({
        id: res.id || `android_${Date.now()}`,
        type: res.type,
        value: res.value,
        title: res.title,
        text: res.text,
        url: res.url,
        imageDataUrl: res.imageDataUrl,
      });
    } catch {
      // Ignore unavailable share bridge on web or older binaries
    }
  }, [applyIncomingSharePayload]);

  const closeWallpaperStudio = useCallback(() => {
    setWallpaperStudioOpen(false);
    setDeepLinkMediaId(null);
    setIncomingWallpaperShare(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('media')) {
        url.searchParams.delete('media');
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, []);

  const closeSharedPreview = useCallback(() => {
    handledShareParamRef.current = null;
    setSharedPreview(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('share')) {
        url.searchParams.delete('share');
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, []);

  const handleAddAllShared = async () => {
    if (!sharedPreview) return;
    if (!user) {
      requestSignIn('Sign in with Google to save shared titles to your watchlist.');
      return;
    }
    setAddingAllShared(true);
    try {
      for (const item of sharedPreview.items) {
        if (!watchlist[item.id]) {
          await upsertWatchlist(previewItemToAnimeMedia(item), {status: 'watch_later'});
        }
      }
    } finally {
      setAddingAllShared(false);
    }
  };

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const detailIdRef = useRef(detailId);
  detailIdRef.current = detailId;
  const publicProfileUidRef = useRef(publicProfileUid);
  publicProfileUidRef.current = publicProfileUid;
  const closePublicProfileRef = useRef(closePublicProfile);
  closePublicProfileRef.current = closePublicProfile;
  const raphaelOpenRef = useRef(raphaelOpen);
  raphaelOpenRef.current = raphaelOpen;
  const wallpaperStudioOpenRef = useRef(wallpaperStudioOpen);
  wallpaperStudioOpenRef.current = wallpaperStudioOpen;
  const sharedPreviewRef = useRef(sharedPreview);
  sharedPreviewRef.current = sharedPreview;
  const signInPromptOpenRef = useRef(signInPromptOpen);
  signInPromptOpenRef.current = signInPromptOpen;
  const setSignInPromptOpenRef = useRef(setSignInPromptOpen);
  setSignInPromptOpenRef.current = setSignInPromptOpen;
  const syncPendingWidgetUpdatesRef = useRef(syncPendingWidgetUpdates);
  syncPendingWidgetUpdatesRef.current = syncPendingWidgetUpdates;
  const closeSharedPreviewRef = useRef(closeSharedPreview);
  closeSharedPreviewRef.current = closeSharedPreview;
  const closeWallpaperStudioRef = useRef(closeWallpaperStudio);
  closeWallpaperStudioRef.current = closeWallpaperStudio;
  const openMediaByIdRef = useRef<(id: number, options?: {scrollTo?: 'launcher'}) => void>(() => {});
  const savedBackgroundScrollYRef = useRef<number | null>(null);

  useEffect(() => {
    ensureIconRotationInitialized();
  }, []);

  // Preserve scroll position & perform only lightweight silent sync on resume (never reset tab/modal/splash)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (typeof window !== 'undefined') {
          savedBackgroundScrollYRef.current = window.scrollY;
        }
        appLockUnlockedSessionRef.current = false;
        if (getAppLockConfig(userUidRef.current).enabled) {
          setAppLocked(true);
          setAppLockPinInput('');
          setAppLockError('');
        }
        void checkAndApplyBackgroundIconRotation();
        return;
      }
      if (document.visibilityState === 'visible') {
        if (!appLockUnlockedSessionRef.current && getAppLockConfig(userUidRef.current).enabled) {
          setAppLocked(true);
        }
        if (typeof window !== 'undefined' && savedBackgroundScrollYRef.current !== null) {
          const prevY = savedBackgroundScrollYRef.current;
          savedBackgroundScrollYRef.current = null;
          if (prevY > 0 && window.scrollY === 0) {
            requestAnimationFrame(() => {
              if (window.scrollY === 0) {
                window.scrollTo({top: prevY, behavior: 'auto'});
              }
            });
          }
        }
        if (Capacitor.isNativePlatform()) {
          void syncPendingWidgetUpdatesRef.current();
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Native Android hardware/gesture back button + deep link + widget resume sync (mount-only so getLaunchUrl never re-fires)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    const handles: Array<{remove: () => Promise<void>}> = [];

    const handleDeepUrl = (rawUrl?: string | null) => {
      if (!rawUrl) return;
      if (rawUrl.includes('ryuxy://raphael')) {
        setRaphaelOpen(true);
        return;
      }
      const mediaMatch = rawUrl.match(/ryuxy:\/\/media\/(\d+)/i);
      if (mediaMatch) {
        const mediaId = Number(mediaMatch[1]);
        if (Number.isFinite(mediaId) && mediaId > 0) {
          openMediaByIdRef.current(mediaId);
        }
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
      if (!state.isActive) {
        if (typeof window !== 'undefined') {
          savedBackgroundScrollYRef.current = window.scrollY;
        }
        appLockUnlockedSessionRef.current = false;
        if (getAppLockConfig(userUidRef.current).enabled) {
          setAppLocked(true);
          setAppLockPinInput('');
          setAppLockError('');
        }
        void checkAndApplyBackgroundIconRotation();
        return;
      }
      if (!appLockUnlockedSessionRef.current && getAppLockConfig(userUidRef.current).enabled) {
        setAppLocked(true);
      }
      if (typeof window !== 'undefined' && savedBackgroundScrollYRef.current !== null) {
        const prevY = savedBackgroundScrollYRef.current;
        savedBackgroundScrollYRef.current = null;
        if (prevY > 0 && window.scrollY === 0) {
          requestAnimationFrame(() => {
            if (window.scrollY === 0) {
              window.scrollTo({top: prevY, behavior: 'auto'});
            }
          });
        }
      }
      void syncPendingWidgetUpdatesRef.current();
      void consumeNativeSharePayload();
    })
      .then((l) => {
        if (active) handles.push(l);
        else void l.remove();
      })
      .catch(() => undefined);

    void consumeNativeSharePayload();
    const onNativeAndroidShare = () => {
      void consumeNativeSharePayload();
    };
    window.addEventListener('ryuxy:android-share', onNativeAndroidShare);
    handles.push({
      remove: async () => {
        window.removeEventListener('ryuxy:android-share', onNativeAndroidShare);
      },
    });

    CapApp.addListener('backButton', () => {
      if (readerCloseRef.current) {
        readerCloseRef.current();
        return;
      }
      if (sharedPreviewRef.current) {
        closeSharedPreviewRef.current();
        return;
      }
      if (wallpaperStudioOpenRef.current) {
        closeWallpaperStudioRef.current();
        return;
      }
      if (raphaelOpenRef.current) {
        setRaphaelOpen(false);
        return;
      }
      if (detailIdRef.current !== null) {
        setDetailId(null);
        return;
      }
      if (publicProfileUidRef.current) {
        closePublicProfileRef.current();
        return;
      }
      if (signInPromptOpenRef.current) {
        setSignInPromptOpenRef.current(false);
        return;
      }
      if (activeTabRef.current !== 'explore') {
        setActiveTab('explore');
        return;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        void CapApp.exitApp();
      } else {
        lastBackPressRef.current = now;
        setExitToastVisible(true);
        if (exitToastTimerRef.current !== null) {
          window.clearTimeout(exitToastTimerRef.current);
        }
        exitToastTimerRef.current = window.setTimeout(() => {
          exitToastTimerRef.current = null;
          setExitToastVisible(false);
        }, 2000);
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
      if (exitToastTimerRef.current !== null) {
        window.clearTimeout(exitToastTimerRef.current);
        exitToastTimerRef.current = null;
      }
      handles.forEach((h) => void h.remove().catch(() => undefined));
    };
  }, []);

  useEffect(() => {
    const onOpenWallpapersEvent = () => {
      setVisitedTabs((prev) => new Set(prev).add('wallpapers'));
      setActiveTab('wallpapers');
    };
    const onOpenSanctuaryEvent = () => setRyuSanctuaryOpen(true);
    const onIncomingShareEvent = (e: Event) => {
      const detail = (e as CustomEvent<unknown>).detail;
      const parsed = parseIncomingShareEventDetail(detail);
      if (parsed) {
        applyIncomingSharePayload(parsed);
      }
    };
    window.addEventListener('ryuxy:open-wallpaper-modal', onOpenWallpapersEvent);
    window.addEventListener('ryuxy:open-wallpaper-studio', onOpenWallpapersEvent);
    window.addEventListener('ryuxy:open-ryu-sanctuary', onOpenSanctuaryEvent);
    window.addEventListener('ryuxy:incoming-share', onIncomingShareEvent as EventListener);
    return () => {
      window.removeEventListener('ryuxy:open-wallpaper-modal', onOpenWallpapersEvent);
      window.removeEventListener('ryuxy:open-wallpaper-studio', onOpenWallpapersEvent);
      window.removeEventListener('ryuxy:open-ryu-sanctuary', onOpenSanctuaryEvent);
      window.removeEventListener('ryuxy:incoming-share', onIncomingShareEvent as EventListener);
    };
  }, [applyIncomingSharePayload]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.dispatchEvent(
        new CustomEvent('ryuxy:music-state', {detail: {isPlaying: isMusicPlaying}})
      );
    } catch {
      // ignore
    }
  }, [isMusicPlaying]);

  const consumeCardOrigin = () => {
    const last = lastPointerOriginRef.current;
    if (last && Date.now() - last.at < 1200) {
      return {x: last.x, y: last.y};
    }
    return null;
  };

  const openMedia = (media: AnimeMedia) => {
    setDetailOrigin(consumeCardOrigin());
    setDetailScrollTarget(null);
    setDetailInitial(media);
    setDetailId(media.id);
  };

  const openMediaById = (id: number, options?: {scrollTo?: 'launcher'}) => {
    setDetailScrollTarget(options?.scrollTo ?? null);
    const saved = watchlist[id];
    const resolvedId = saved
      ? resolveCanonicalCinemaId(saved.anilistId, {
          mediaType: saved.mediaType,
          format: saved.format,
          tmdbId: saved.tmdbId,
          totalEpisodes: saved.totalEpisodes,
          seasonsCount: saved.seasonsCount,
        })
      : id;
    if (saved) {
      const isBook =
        saved.mediaType === 'BOOK' ||
        saved.format === 'EPUB' ||
        saved.format === 'PDF' ||
        saved.format === 'BOOK';
      const isCinema = !isBook && (saved.mediaType === 'CINEMA' || resolvedId >= 100_000_000);
      const isManga = !isBook && !isCinema && (saved.mediaType === 'MANGA' || saved.format === 'MANGA');
      const parsedCinema = isCinema ? parseCinemaId(resolvedId) : null;
      const cinemaKind = isCinema
        ? parsedCinema?.kind ?? (saved.format === 'MOVIE' ? 'movie' : 'tv')
        : undefined;
      setDetailInitial({
        id: resolvedId,
        idMal: saved.malId ?? null,
        tmdbId: saved.tmdbId ?? parsedCinema?.tmdbId ?? null,
        imdbId: saved.imdbId ?? null,
        imdbRating: saved.imdbRating ?? null,
        seasonsCount: saved.seasonsCount ?? null,
        runtimeMinutes: saved.runtimeMinutes ?? null,
        type: saved.mediaType || (isBook ? 'BOOK' : isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME'),
        ...(cinemaKind ? {cinemaKind} : {}),
        countryOfOrigin: saved.countryOfOrigin ?? null,
        title: {english: saved.title, romaji: saved.title, native: null},
        coverImage: {
          large: saved.coverImage ?? null,
          extraLarge: saved.coverImage ?? null,
          color: null,
        },
        bannerImage: null,
        description: null,
        genres: saved.genres ?? [],
        averageScore: null,
        popularity: null,
        format: saved.format,
        episodes: isBook || isManga ? null : saved.totalEpisodes ?? null,
        chapters: isBook || isManga ? saved.totalEpisodes ?? null : null,
        volumes: null,
        duration: null,
        status: null,
        startDate: null,
        endDate: null,
        season: null,
        seasonYear: null,
        nextAiringEpisode: null,
      });
    } else {
      setDetailInitial(null);
    }
    setDetailOrigin(consumeCardOrigin());
    setDetailId(resolvedId);
  };
  openMediaByIdRef.current = openMediaById;

  const lastNonProfileTabRef = useRef<TabKey>('anime');

  const switchToTab = useCallback(
    (tab: TabKey, extra?: () => void) => {
      if (typeof window !== 'undefined') {
        scrollTopByTabRef.current[activeTab] = window.scrollY;
      }
      if (activeTab !== 'profile') {
        lastNonProfileTabRef.current = activeTab;
      }
      if (tab !== 'profile') {
        lastNonProfileTabRef.current = tab;
      }
      // Close transient overlays so active tab content is never occluded
      if (detailId !== null) setDetailId(null);
      if (raphaelOpen) setRaphaelOpen(false);
      if (wallpaperStudioOpen) closeWallpaperStudio();
      if (sharedPreview) closeSharedPreview();
      extra?.();
      const prevIdx = PRIMARY_NAV_ITEMS.findIndex((item) => item.key === activeTab);
      const nextIdx = PRIMARY_NAV_ITEMS.findIndex((item) => item.key === tab);
      if (tab !== activeTab) {
        setTabSlideDir(prevIdx >= 0 && nextIdx >= 0 && nextIdx < prevIdx ? 'left' : 'right');
      }
      startTransition(() => {
        setVisitedTabs((prev) => {
          if (prev.has(tab)) return prev;
          const next = new Set(prev);
          next.add(tab);
          return next;
        });
        setActiveTab(tab);
      });
      if (typeof window !== 'undefined') {
        requestAnimationFrame(() => {
          window.scrollTo({
            top: scrollTopByTabRef.current[tab] ?? 0,
            behavior: 'auto',
          });
        });
      }
    },
    [
      activeTab,
      detailId,
      raphaelOpen,
      wallpaperStudioOpen,
      sharedPreview,
      closeWallpaperStudio,
      closeSharedPreview,
    ]
  );

  const handleOpenExploreUpcoming = () => {
    switchToTab('explore', () => {
      setExploreStatusFilter('NOT_YET_RELEASED');
      setExploreAiPanel(null);
    });
  };

  const handleOpenWallpapers = () => {
    switchToTab('wallpapers');
  };

  const handleSelectTab = useCallback(
    (tab: TabKey) => {
      switchToTab(tab, () => {
        if (tab !== 'explore') {
          setExploreFromTopSearch(false);
          setExploreStatusFilter('');
          setExploreAiPanel(null);
        }
      });
    },
    [switchToTab]
  );

  const handleSelectProfileSection = useCallback(
    (section: ProfileMenuKey) => {
      if (section === 'wallpapers') {
        handleSelectTab('wallpapers');
        return;
      }
      if (section === 'friends') {
        handleSelectTab('friends');
        return;
      }
      if (section === 'leaderboard') {
        handleSelectTab('leaderboard');
        return;
      }
      if (section === 'arena') {
        handleSelectTab('trivia');
        return;
      }
      setProfileTargetSection((prev) => ({section, seq: (prev?.seq ?? 0) + 1}));
      try {
        window.dispatchEvent(new CustomEvent('ryuxy:profile-section', {detail: section}));
      } catch {
        // ignore
      }
      handleSelectTab('profile');
    },
    [handleSelectTab]
  );

  const handleOpenListTarget = useCallback(
    (target: Omit<MyListsTarget, 'seq'>) => {
      setListsTarget((prev) => ({...target, seq: (prev?.seq ?? 0) + 1}));
      handleSelectTab('lists');
    },
    [handleSelectTab]
  );
  const activeSearchScope: SearchScope =
    activeTab === 'lists'
      ? 'lists'
      : activeTab === 'manga'
      ? 'manga'
      : activeTab === 'explore'
      ? 'watch'
      : 'all';
  const displayName = currentUserProfile.displayName || user?.displayName || 'Ryuxy Member';

  if (user && isBanned) {
    return (
      <div className="min-h-screen w-full max-w-full min-w-0 box-border overflow-x-hidden bg-[var(--rx-bg)] text-[var(--rx-text)] flex items-center justify-center p-6">
        <div className="rx-glass-panel rounded-3xl p-8 max-w-md w-full min-w-0 box-border text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center mx-auto">
            <ShieldBan className="w-7 h-7" />
          </div>
          <h1 className="font-display text-xl font-bold text-[var(--rx-text)]">Account Suspended</h1>
          <p className="text-xs sm:text-sm text-[var(--rx-text-muted)] leading-relaxed break-words">
            Your UID has been restricted from community features by Ryuxy staff. Sign out or contact the Monarch owner for appeal.
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-[var(--rx-border)] text-sm font-semibold text-[var(--rx-text)] inline-flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full max-w-full min-w-0 box-border bg-[var(--rx-bg)] text-[var(--rx-text)] flex flex-col lg:flex-row overflow-x-clip">

      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[var(--rx-sidebar)] border-r border-[var(--rx-border)] p-5 justify-between relative z-10">
        <div className="space-y-6">
          <button
            onClick={() => handleSelectTab('explore')}
            className="flex items-center gap-3 text-left focus:outline-none"
          >
            <img src="/pwa-192x192.png" alt="Ryuxy" className="w-9 h-9 rounded-xl shrink-0" />
            <span className="font-display text-xl font-bold tracking-tight text-[var(--rx-text)]">
              Ryuxy
            </span>
          </button>

          {/* Desktop Quick Search + Raphael AI Trigger */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOverlayOpen(true)}
              className="flex-1 min-h-[38px] px-3 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs text-[var(--rx-text-muted)] flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search...</span>
            </button>
            <button
              type="button"
              onClick={() => setRaphaelOpen(true)}
              className={`rx-raphael-flagship-pill h-[36px] pl-3 pr-3.5 rounded-full text-[13px] font-semibold tracking-[0.02em] text-[#F0F9FF] active:scale-[0.96] flex items-center justify-center gap-2 shrink-0 whitespace-nowrap cursor-pointer ${
                ['explore', 'manga', 'lists'].includes(activeTab) ? 'flex-1' : ''
              }`}
              title="Open Raphael"
            >
              <RaphaelMark size={18} className="shrink-0" />
              <span>Raphael</span>
            </button>
          </div>

          <nav className="space-y-1.5" aria-label="Primary Navigation">
            {PRIMARY_NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => handleSelectTab(item.key)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'rx-pill-cta rx-nav-active text-white'
                      : 'text-[var(--rx-text-muted)] hover:bg-[var(--rx-surface-hover)] hover:text-[var(--rx-text)]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <NavTabIcon
                      tab={item.key}
                      active={isActive}
                      coatKey={navCoatKey}
                      className={`w-[20px] h-[20px] shrink-0 transition-transform duration-200 ${
                        isActive ? 'scale-105' : 'opacity-80 scale-100'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.key === 'lists' && watchlistArray.length > 0 && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isActive ? 'text-white/90' : 'text-[var(--rx-text-muted)]'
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
        <div className="space-y-3 pt-4 border-t border-[var(--rx-border)]">
          <PWAInstallButton />
          <button
            onClick={() => handleSelectTab('profile')}
            className={`w-full min-h-[48px] p-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors ${
              activeTab === 'profile'
                ? 'rx-nav-active bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/60'
                : 'bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border-[var(--rx-border)]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 overflow-visible">
              <CollectorAvatarMedallion
                avatarUrl={user ? activeAvatarUrl : null}
                displayName={displayName}
                sizeClass="w-9 h-9"
                role={userRole}
                isOwner={user ? isMonarchAccount : false}
                isAdmin={user ? isAdmin : false}
                lifetimeLevel={ryuLevel}
                isSignedIn={Boolean(user)}
                coatKey={navCoatKey}
                energyWaveEnabled={Boolean(user) && energyWaveEnabled}
                waveSize="sm"
                waveQuality={waveQuality}
                emblemBadgeSize="sm"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--rx-text)] truncate">
                  {user ? displayName : 'Profile & Settings'}
                </div>
                <div className="text-[11px] text-[var(--rx-text-muted)] truncate">
                  {user
                    ? levelTitleMeta.shortSequenceLabel
                    : 'Themes, AI & Backup'}
                </div>
              </div>
            </div>
            {hasUpdate && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  openUpdateModal();
                }}
                className="w-2.5 h-2.5 rounded-full bg-[var(--rx-secondary)] shrink-0"
                title="Update available"
              />
            )}
          </button>

          {authReady && !user && (
            <button
              onClick={() =>
                requestSignIn('Sign in with Google to sync watchlists and connect with friends.')
              }
              className="w-full min-h-[42px] px-4 rounded-xl bg-[var(--rx-surface)] hover:bg-[var(--rx-surface-hover)] border border-[var(--rx-border)] text-xs font-semibold text-[var(--rx-text)] transition-colors"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </aside>

      {/* Compact Frosted Editorial Mobile Top Header + 36px Search | Raphael Capsule */}
      <header
        className={`lg:hidden rx-header-glass ${
          headerScrolled ||
          !(
            activeTab === 'anime' ||
            (activeTab === 'profile' && (profileTargetSection?.section || 'account') === 'account')
          )
            ? 'is-scrolled'
            : ''
        } ${
          activeTab === 'anime' ||
          (activeTab === 'profile' && (profileTargetSection?.section || 'account') === 'account')
            ? 'is-over-hero'
            : ''
        } fixed top-0 left-0 right-0 z-40 w-full px-3.5 flex items-center justify-between gap-2.5 pointer-events-auto`}
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          height: 'calc(46px + env(safe-area-inset-top, 0px))',
        }}
      >
        <div className="min-w-0 flex items-center">
          {activeTab === 'anime' ? (
            <span className="inline-flex items-center gap-1 select-none">
              <span className="rx-wordmark-platinum font-display text-[20px] font-bold tracking-[-0.03em] leading-none">
                Ryuxy
              </span>
              <svg
                viewBox="0 0 12 12"
                aria-hidden="true"
                className="w-[8px] h-[8px] -mt-2 shrink-0"
                style={{color: 'var(--rx-accent-bright, var(--rx-accent))'}}
              >
                <path
                  fill="currentColor"
                  d="M6 0.4 7.35 4.65 11.6 6 7.35 7.35 6 11.6 4.65 7.35 0.4 6 4.65 4.65 6 0.4Z"
                />
              </svg>
            </span>
          ) : (
            <h1
              key={`hdr-${activeTab}-${activeTab === 'profile' ? profileTargetSection?.section || 'account' : ''}`}
              className="font-display text-[18px] font-bold tracking-[-0.02em] text-[var(--glass-text)] leading-none truncate"
            >
              {activeTab === 'explore'
                ? 'Explore'
                : activeTab === 'manga'
                ? 'Read'
                : activeTab === 'lists'
                ? 'Library'
                : activeTab === 'friends'
                ? 'Friends'
                : activeTab === 'leaderboard'
                ? 'Leaderboard'
                : activeTab === 'trivia'
                ? 'Trivia'
                : activeTab === 'wallpapers'
                ? 'Wallpapers'
                : activeTab === 'profile'
                ? getProfileSectionLabel(profileTargetSection?.section || 'account')
                : 'Ryuxy'}
            </h1>
          )}
        </div>

        <div className="rx-lg-capsule relative z-10 shrink-0 inline-flex items-center h-[36px] px-1 pointer-events-auto">
          <button
            type="button"
            onClick={() => setSearchOverlayOpen(true)}
            aria-label="Search"
            className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[var(--glass-text)] opacity-90 hover:opacity-100 active:scale-[0.95] cursor-pointer pointer-events-auto"
          >
            <RxSearchIcon className="w-[15.5px] h-[15.5px]" strokeWidth={2} />
          </button>
          <div aria-hidden="true" className="w-px h-[15px] bg-[var(--glass-border)] mx-0.5" />
          <button
            type="button"
            onClick={() => {
              try {
                window.dispatchEvent(new CustomEvent('ryuxy:raphael-summon'));
              } catch {
                // ignore
              }
              setRaphaelOpen(true);
            }}
            aria-label="Open Raphael"
            className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[var(--rx-accent-text,#E0F2FE)] hover:text-[var(--glass-text)] active:scale-[0.95] cursor-pointer pointer-events-auto"
          >
            <RaphaelMark size={16} className="shrink-0" />
          </button>
        </div>
      </header>

      {/* Main Workspace (visited primary tabs stay mounted via CSS hidden for instant 60fps switches & scroll preservation) */}
      <main
        className={`relative z-10 flex-1 w-full max-w-full min-w-0 lg:max-w-7xl box-border overflow-x-clip mx-auto px-3 sm:px-6 lg:px-8 lg:pt-7 lg:pb-8 ${
          activeTab === 'anime' ||
          (activeTab === 'profile' && (profileTargetSection?.section || 'account') === 'account')
            ? 'pt-0'
            : 'pt-[calc(52px+env(safe-area-inset-top,0px))]'
        } ${
          isKeyboardOpen ? 'pb-8' : 'pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))]'
        }`}
      >
        <div
          className={
            activeTab === 'anime'
              ? tabSlideDir === 'left'
                ? 'rx-tab-panel-in-left'
                : tabSlideDir === 'right'
                ? 'rx-tab-panel-in-right'
                : ''
              : 'hidden'
          }
          aria-hidden={activeTab !== 'anime' || undefined}
        >
          <ErrorBoundary compact label="Home" resetKey="anime">
            <HomeView
              onSelectAnime={openMedia}
              onSelectAnimeId={openMediaById}
              onOpenExploreUpcoming={handleOpenExploreUpcoming}
              onOpenWallpapers={handleOpenWallpapers}
            />
          </ErrorBoundary>
        </div>

        <Suspense fallback={<RyuxyLoader variant="section" caption="Loading view…" />}>
          {visitedTabs.has('manga') && (
            <div
              className={
                activeTab === 'manga'
                  ? tabSlideDir === 'left'
                    ? 'rx-tab-panel-in-left'
                    : 'rx-tab-panel-in-right'
                  : 'hidden'
              }
              aria-hidden={activeTab !== 'manga' || undefined}
            >
              <ErrorBoundary compact label="Read" resetKey="manga">
                <MangaView onSelectMedia={openMedia} />
              </ErrorBoundary>
            </div>
          )}
          {visitedTabs.has('explore') && (
            <div
              className={
                activeTab === 'explore'
                  ? exploreFromTopSearch
                    ? 'rx-origin-top-right-overlay'
                    : tabSlideDir === 'left'
                    ? 'rx-tab-panel-in-left'
                    : 'rx-tab-panel-in-right'
                  : 'hidden'
              }
              aria-hidden={activeTab !== 'explore' || undefined}
            >
              <ErrorBoundary compact label="Explore" resetKey="explore">
                <ExploreView
                  onSelectAnime={openMedia}
                  initialStatusFilter={exploreStatusFilter}
                  initialPanel={exploreAiPanel}
                  exploreMode={exploreMode}
                  onExploreModeChange={setExploreMode}
                />
              </ErrorBoundary>
            </div>
          )}
          {visitedTabs.has('lists') && (
            <div
              className={
                activeTab === 'lists'
                  ? tabSlideDir === 'left'
                    ? 'rx-tab-panel-in-left'
                    : 'rx-tab-panel-in-right'
                  : 'hidden'
              }
              aria-hidden={activeTab !== 'lists' || undefined}
            >
              <ErrorBoundary compact label="My Lists" resetKey="lists">
                <MyListsView
                  onSelectAnimeId={openMediaById}
                  onGoExplore={() => handleSelectTab('explore')}
                  initialTarget={listsTarget}
                  onBackToHub={undefined}
                />
              </ErrorBoundary>
            </div>
          )}
          {visitedTabs.has('friends') && (
            <div
              className={
                activeTab === 'friends'
                  ? tabSlideDir === 'left'
                    ? 'rx-tab-panel-in-left'
                    : 'rx-tab-panel-in-right'
                  : 'hidden'
              }
              aria-hidden={activeTab !== 'friends' || undefined}
            >
              <ErrorBoundary compact label="Friends" resetKey="friends">
                <FriendsView onSelectAnimeId={openMediaById} standaloneView="friends" />
              </ErrorBoundary>
            </div>
          )}
          {activeTab === 'leaderboard' && (
            <div className="rx-tab-panel-in-right">
              <ErrorBoundary compact label="Leaderboard" resetKey="leaderboard">
                <FriendsView onSelectAnimeId={openMediaById} standaloneView="leaderboard" />
              </ErrorBoundary>
            </div>
          )}
          {activeTab === 'trivia' && (
            <div className="rx-tab-panel-in-right">
              <ErrorBoundary compact label="Trivia" resetKey="trivia">
                <FriendsView onSelectAnimeId={openMediaById} standaloneView="arena" />
              </ErrorBoundary>
            </div>
          )}
          {activeTab === 'wallpapers' && (
            <div className="rx-tab-panel-in-right">
              <ErrorBoundary compact label="Wallpapers" resetKey={deepLinkMediaId ?? 'studio'}>
                <WallpaperStudioView
                  topLevel
                  onBack={() => handleSelectTab(lastNonProfileTabRef.current || 'anime')}
                  initialMediaId={deepLinkMediaId}
                  incomingShare={incomingWallpaperShare}
                  onConsumeIncomingShare={() => setIncomingWallpaperShare(null)}
                />
              </ErrorBoundary>
            </div>
          )}
          {activeTab === 'profile' && (
            <div
              key={`profile-bloom-${profileTargetSection?.seq ?? 0}`}
              className="rx-origin-bottom-right-bloom"
            >
              <ErrorBoundary compact label="Profile" resetKey="profile">
                <ProfileAdminView
                  onSelectMedia={openMedia}
                  onBack={() => handleSelectTab(lastNonProfileTabRef.current || 'anime')}
                  requestedSection={profileTargetSection}
                  onOpenListTarget={handleOpenListTarget}
                />
              </ErrorBoundary>
            </div>
          )}
        </Suspense>
      </main>

      {/* Floating 3-Pill Fluid Squeeze-Morphing Obsidian Liquid-Glass Bottom Dock */}
      {!isKeyboardOpen && !mandatoryStatus?.isLocked && (
        <LiquidGlassDock
          activeTab={activeTab}
          exploreMode={exploreMode}
          onSelectTab={handleSelectTab}
          onSelectExploreMode={setExploreMode}
          onSelectProfileSection={handleSelectProfileSection}
          activeProfileSection={profileTargetSection?.section || 'account'}
          isSignedIn={Boolean(user)}
          avatarUrl={user ? activeAvatarUrl || undefined : undefined}
          userName={user ? displayName : 'Guest'}
          roleColor={dockEmblemMeta.midHex || levelTitleMeta.color}
          sequenceNumber={dockEmblemMeta.sequenceNumber ?? 9}
          sequenceTitle={dockEmblemMeta.title}
          sequenceEmblemSrc={dockEmblemMeta.imageSrc}
          pendingFriendsCount={Array.isArray(incomingFriendRequests) ? incomingFriendRequests.length : 0}
          canAccessAdmin={isMonarchAccount || isSentinelAccount}
          bgMode={preferences.bgMode === 'light' ? 'light' : 'amoled'}
          onToggleBgMode={(next, origin) =>
            runModeSwitchTransition(next, () => updatePreferences({bgMode: next}), origin)
          }
          onRequestSignIn={() =>
            requestSignIn('Sign in with Google, Email, or Phone + PIN to sync your account.')
          }
          profileAvatarSlot={
            <CollectorAvatarMedallion
              avatarUrl={user ? activeAvatarUrl : null}
              displayName={displayName}
              sizeClass="w-10 h-10"
              role={userRole}
              isOwner={user ? isMonarchAccount : false}
              isAdmin={user ? isAdmin : false}
              lifetimeLevel={ryuLevel}
              isSignedIn={Boolean(user)}
              coatKey={navCoatKey}
              energyWaveEnabled={Boolean(user) && energyWaveEnabled}
              waveSize="sm"
              waveQuality={waveQuality}
              showEmblemBadge={false}
              emblemBadgeSize="sm"
            />
          }
        />
      )}

      {/* Shareable List Preview Modal (?share=...) (Portal z-[100]) */}
      {sharedPreview &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={closeSharedPreview}
            className="liquid-glass-scrim fixed inset-0 z-[100] w-full max-w-full min-w-0 box-border overflow-x-hidden flex items-end sm:items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Shared Watchlist Preview"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-surface w-full max-w-full sm:max-w-lg min-w-0 box-border max-h-[82dvh] flex flex-col rounded-[28px] overflow-hidden"
            >
            <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[var(--rx-accent-soft)] flex items-center justify-center text-lg shrink-0">
                  {sharedPreview.emoji || <Share2 className="w-5 h-5 text-[var(--rx-accent-text)]" />}
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-[var(--rx-text)] truncate">
                    {sharedPreview.name}
                  </h2>
                  <p className="text-xs text-[var(--rx-text-muted)] truncate">
                    {sharedPreview.ownerName ? `Shared by ${sharedPreview.ownerName} · ` : ''}
                    {sharedPreview.items.length} title{sharedPreview.items.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeSharedPreview}
                aria-label="Close shared list"
                className="liquid-glass-close-orb h-9 w-9 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overflow-x-hidden w-full max-w-full min-w-0 box-border p-4 space-y-2.5">
              {sharedPreview.items.map((item) => {
                const isSaved = Boolean(watchlist[item.id]);
                return (
                  <div
                    key={item.id}
                    className="rx-glass-card w-full max-w-full min-w-0 overflow-x-hidden box-border rounded-2xl p-2.5 flex items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => openMediaById(item.id)}
                      className="w-12 aspect-[2/3] rounded-xl overflow-hidden bg-[var(--rx-bg)] shrink-0"
                    >
                      {item.cover ? (
                        <img
                          src={item.cover}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Film className="w-4 h-4 text-[var(--rx-accent)]" />
                        </div>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openMediaById(item.id)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-sm font-semibold text-[var(--rx-text)] truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[var(--rx-text-muted)]">
                        {item.mediaType || 'ANIME'} · Tap for details
                      </div>
                    </button>
                    {isSaved ? (
                      <span className="min-h-[34px] px-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        <span>Saved</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (!user) {
                            requestSignIn('Sign in with Google to save titles.');
                            return;
                          }
                          void upsertWatchlist(previewItemToAnimeMedia(item), {
                            status: 'watch_later',
                          });
                        }}
                        className="liquid-glass-pill is-active min-h-[34px] px-3 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-4 border-t border-white/[0.08] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={closeSharedPreview}
                className="liquid-glass-pill min-h-[42px] px-4 text-xs font-semibold"
              >
                Dismiss
              </button>
              <button
                type="button"
                disabled={addingAllShared}
                onClick={() => void handleAddAllShared()}
                className="liquid-glass-cta min-h-[42px] px-5 rounded-full text-xs font-semibold disabled:opacity-50"
              >
                {addingAllShared ? 'Saving...' : 'Add All to Watch Later'}
              </button>
            </div>
            </div>
          </div>,
          document.body
        )}

      {/* Exit Confirmation Toast for Android Back Button */}
      {exitToastVisible && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[100] px-4 py-2 rounded-full bg-slate-900/95 border border-white/15 text-xs font-medium text-white shadow-xl pointer-events-none whitespace-nowrap">
          Press back again to exit
        </div>
      )}

      {/* Global Action Toast (Cloud Save Errors / Notifications) */}
      {toastNotification && (
        <div
          key={toastNotification.id}
          role="status"
          onClick={dismissToast}
          className={`fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-[130] max-w-[90vw] sm:max-w-md px-4 py-2.5 rounded-2xl border shadow-2xl text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition-all ${
            toastNotification.tone === 'error'
              ? 'bg-rose-950 border-rose-400/50 text-rose-100'
              : toastNotification.tone === 'success'
              ? 'bg-emerald-950 border-emerald-400/50 text-emerald-100'
              : 'bg-[#0D101B] border-white/20 text-white'
          }`}
        >
          <span className="line-clamp-2 min-w-0">{toastNotification.message}</span>
          {toastNotification.action && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toastNotification.action?.onClick();
                dismissToast();
              }}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-bold tracking-wide transition-colors"
            >
              {toastNotification.action.label}
            </button>
          )}
        </div>
      )}

      {/* Background Audio Element + Floating Mini Music Player */}
      <audio
        ref={musicAudioRef}
        preload="metadata"
        onPlaying={() => {
          clearAudioFallbackTimer();
          setIsResolvingMusic(false);
          setExternalFallbackTrackId(null);
          setIsMusicPlaying(true);
        }}
        onPlay={() => setIsMusicPlaying(true)}
        onPause={() => setIsMusicPlaying(false)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setMusicDuration(d);
          }
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setMusicDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime || 0;
          setMusicCurrentTime(t);
          if (
            typeof navigator !== 'undefined' &&
            'mediaSession' in navigator &&
            Number.isFinite(e.currentTarget.duration) &&
            e.currentTarget.duration > 0
          ) {
            try {
              navigator.mediaSession.setPositionState({
                duration: e.currentTarget.duration,
                playbackRate: e.currentTarget.playbackRate || 1,
                position: Math.min(t, e.currentTarget.duration),
              });
            } catch {
              // ignore unsupported position state
            }
          }
        }}
        onEnded={() => {
          if (musicQueue.length > 1) {
            handleSkipMusic(1);
          } else {
            setIsMusicPlaying(false);
            setMusicCurrentTime(0);
          }
        }}
        onError={() => {
          const current = activeTrackRef.current;
          setIsMusicPlaying(false);
          if (
            current &&
            current.streamUrl &&
            !current.isLiveStream &&
            current.source !== 'itunes' &&
            musicRecoveryAttemptedRef.current !== current.id
          ) {
            musicRecoveryAttemptedRef.current = current.id;
            void startInAppTrack(current, true);
            return;
          }
          setIsResolvingMusic(false);
          if (current && current.streamUrl) {
            triggerSilentFallback(current);
          }
        }}
      />
      <MiniMusicPlayer
        track={activeMusicTrack}
        isPlaying={isMusicPlaying}
        isResolving={isResolvingMusic}
        isBackgroundFallback={Boolean(
          activeMusicTrack && externalFallbackTrackId === activeMusicTrack.id
        )}
        preferredMusicApp={preferredMusicApp}
        currentTime={musicCurrentTime}
        duration={musicDuration}
        isMuted={isMusicMuted}
        hasMultipleTracks={musicQueue.length > 1}
        onTogglePlay={handleToggleMiniMusicPlay}
        onSeek={handleSeekMusic}
        onPrevTrack={() => handleSkipMusic(-1)}
        onNextTrack={() => handleSkipMusic(1)}
        onToggleMute={handleToggleMusicMute}
        onLaunchMusicApp={handleLaunchPreferredMusicApp}
        onClose={handleCloseMusicPlayer}
      />

      {/* Modals, Water Ripple & Offline Banner */}
      {detailId !== null && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/80 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Loading details…" />
            </div>
          }
        >
          <ErrorBoundary compact label="Details" resetKey={detailId}>
            <AnimeDetailSheet
              animeId={detailId}
              initialMedia={detailInitial}
              initialScrollTarget={detailScrollTarget}
              originPoint={detailOrigin}
              onClose={() => {
                setDetailId(null);
                setDetailScrollTarget(null);
                setDetailOrigin(null);
              }}
              onNavigateAnime={openMediaById}
              onRegisterReaderClose={registerReaderClose}
            />
          </ErrorBoundary>
        </Suspense>
      )}
      <ScopedSearchOverlay
        open={searchOverlayOpen}
        initialScope={activeSearchScope}
        onClose={() => setSearchOverlayOpen(false)}
        onSelectMedia={openMedia}
        onSelectMediaId={openMediaById}
      />
      {raphaelOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/80 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Opening Raphael…" />
            </div>
          }
        >
          <RaphaelAssistantModal
            open={raphaelOpen}
            onClose={() => setRaphaelOpen(false)}
            onSelectAnime={openMedia}
            onPlayMusic={handlePlayMusicTrack}
            onLaunchMusicApp={handleLaunchPreferredMusicApp}
            onSeekMusic={handleSeekMusic}
            onPrevTrack={() => handleSkipMusic(-1)}
            onNextTrack={() => handleSkipMusic(1)}
            onToggleMute={handleToggleMusicMute}
            activeMusicTrackId={activeMusicTrack?.id ?? null}
            backgroundFallbackTrackId={externalFallbackTrackId}
            isResolvingMusic={isResolvingMusic}
            isMusicPlaying={isMusicPlaying}
            musicCurrentTime={musicCurrentTime}
            musicDuration={musicDuration}
            isMusicMuted={isMusicMuted}
            preferredMusicApp={preferredMusicApp}
          />
        </Suspense>
      )}
      {Boolean(publicProfileUid) && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/80 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Loading profile…" />
            </div>
          }
        >
          <PublicProfileModal onSelectAnimeId={openMediaById} />
        </Suspense>
      )}
      {wallpaperStudioOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/90 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Opening Wallpapers…" />
            </div>
          }
        >
          <ErrorBoundary compact label="Wallpapers" resetKey={deepLinkMediaId ?? 'studio'}>
            <div className={wallpaperBloomFromDock ? 'rx-origin-bottom-right-bloom fixed inset-0 z-[85]' : undefined}>
              <WallpaperStudioView
                onBack={() => {
                  setWallpaperBloomFromDock(false);
                  closeWallpaperStudio();
                }}
                initialMediaId={deepLinkMediaId}
                incomingShare={incomingWallpaperShare}
                onConsumeIncomingShare={() => setIncomingWallpaperShare(null)}
              />
            </div>
          </ErrorBoundary>
        </Suspense>
      )}
      {Boolean(pendingLevelMilestone) && (
        <Suspense fallback={<RyuxyLoader variant="section" caption="Forging milestone…" />}>
          <LevelMilestoneModal
            onShareMilestone={() =>
              switchToTab('profile', () => {
                window.setTimeout(() => {
                  window.dispatchEvent(new CustomEvent('ryuxy:trigger-rank-card'));
                }, 90);
              })
            }
          />
        </Suspense>
      )}
      <SequenceAdvancementToast
        onOpenGuide={() =>
          switchToTab('profile', () => {
            window.setTimeout(() => {
              window.dispatchEvent(new CustomEvent('ryuxy:open-ranks-guide'));
            }, 90);
          })
        }
      />
      {!onboardingDone &&
        ((typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('onboarding') === '1') ||
          (isAuthResolved && isCloudProfileSynced && Boolean(user))) && (
          <Suspense fallback={<RyuxyLoader variant="section" caption="Preparing vault…" />}>
            <OnboardingModal />
          </Suspense>
        )}
      <SignInModal />
      <UpdateAvailableModal />
      {!isOnline && pendingOfflineCount > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[calc(3.6rem+env(safe-area-inset-top,0px))] lg:top-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none inline-flex items-center gap-1.5 rounded-full bg-amber-500/95 text-slate-950 px-3 py-1.5 text-[11px] font-bold shadow-lg shadow-black/40 border border-amber-300/40 whitespace-nowrap"
        >
          <WifiOff className="w-3 h-3 shrink-0" />
          <span>
            Offline · {pendingOfflineCount} {pendingOfflineCount === 1 ? 'update' : 'updates'} queued
          </span>
        </div>
      )}
      <OfflineIndicator />
      <RyuCompanionOverlay
        enabled={preferences.ryuCompanionEnabled !== false}
        hidden={shouldHideRyuFromFlags({
          enabled: preferences.ryuCompanionEnabled !== false,
          hiddenProp: !splashFinished,
          isKeyboardOpen,
          appLocked,
          onboardingVisible:
            !onboardingDone &&
            ((typeof window !== 'undefined' &&
              new URLSearchParams(window.location.search).get('onboarding') === '1') ||
              (isAuthResolved && isCloudProfileSynced && Boolean(user))),
          detailOpen: detailId !== null,
          raphaelOpen,
          wallpaperStudioOpen: wallpaperStudioOpen || activeTab === 'wallpapers',
          sanctuaryOpen: ryuSanctuaryOpen,
          publicProfileOpen: Boolean(publicProfileUid),
          sharedPreviewOpen: Boolean(sharedPreview),
          levelMilestoneOpen: Boolean(pendingLevelMilestone),
          signInModalOpen: signInPromptOpen,
          profileOpen: activeTab === 'profile',
        })}
        navVisible={
          activeTab !== 'profile' &&
          activeTab !== 'wallpapers' &&
          !isKeyboardOpen &&
          detailId === null &&
          !raphaelOpen &&
          !wallpaperStudioOpen &&
          !sharedPreview &&
          !publicProfileUid
        }
        perchBottomOffsetPx={raphaelOpen ? 124 : undefined}
        activeTab={activeTab}
        level={ryuLevel}
        name={preferences.ryuCompanionName || 'Ryu'}
        flightMode={preferences.ryuFlightMode || 'perch'}
        anticsEnabled={preferences.ryuAnticsEnabled !== false}
        preferredStage={preferences.ryuPreferredStage ?? null}
        isMusicPlaying={isMusicPlaying}
        onOpenSanctuary={() => setRyuSanctuaryOpen(true)}
      />
      {ryuSanctuaryOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/85 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Entering Sanctuary…" />
            </div>
          }
        >
          <ErrorBoundary compact label="Sanctuary" resetKey={ryuSanctuaryOpen ? 'open' : 'closed'}>
            <RyuSanctuaryView
              open={ryuSanctuaryOpen}
              onClose={() => setRyuSanctuaryOpen(false)}
              level={ryuLevel}
              rank={levelTitleMeta.title}
              name={preferences.ryuCompanionName || 'Ryu'}
              enabled={preferences.ryuCompanionEnabled !== false}
              flightMode={preferences.ryuFlightMode || 'perch'}
              anticsEnabled={preferences.ryuAnticsEnabled !== false}
              preferredStage={preferences.ryuPreferredStage ?? null}
              onUpdatePreferences={updatePreferences}
            />
          </ErrorBoundary>
        </Suspense>
      )}
      <WaterRippleOverlay />
      {appLocked && (
        <div className="fixed inset-0 z-[200] w-full max-w-full min-w-0 box-border overflow-x-hidden bg-[var(--rx-bg)] text-[var(--rx-text)] flex items-center justify-center p-6">
          <form
            onSubmit={(e) => void handleUnlockAppLock(e)}
            className="rx-glass-panel rounded-3xl p-7 max-w-sm w-full min-w-0 box-border text-center space-y-5 border border-[var(--rx-accent)]/40 shadow-2xl"
          >
            <div className="w-14 h-14 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 text-[var(--rx-accent-bright)] flex items-center justify-center mx-auto">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-xl font-bold text-[var(--rx-text)]">
                Ryuxy Vault Locked
              </h1>
              <p className="text-xs text-[var(--rx-text-muted)]">
                Enter your 6-digit App Lock PIN to continue
              </p>
            </div>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[var(--rx-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                autoFocus
                value={appLockPinInput}
                onChange={(e) => {
                  setAppLockPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (appLockError) setAppLockError('');
                }}
                placeholder="••••••"
                className="w-full min-h-[46px] rounded-2xl bg-[var(--rx-surface)] border border-[var(--rx-border)] pl-10 pr-4 text-center tracking-[0.4em] font-mono text-base text-[var(--rx-text)] focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>
            {appLockError && <p className="text-xs text-rose-400">{appLockError}</p>}
            <button
              type="submit"
              disabled={appLockPinInput.length < 6 || verifyingAppLock}
              className="w-full rx-pill-cta min-h-[44px] px-5 rounded-2xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{verifyingAppLock ? 'Verifying...' : 'Unlock Ryuxy'}</span>
            </button>
          </form>
        </div>
      )}
      <MandatoryUpdateLockModal />
      <RyuxyLaunchSplash
        ready={Boolean(authReady || watchlistLoaded || isAuthResolved)}
        onFinished={handleSplashFinished}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <VaultProvider>
        <AppUpdateProvider>
          <AppShell />
        </AppUpdateProvider>
      </VaultProvider>
    </ErrorBoundary>
  );
}
