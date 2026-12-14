import React, {Suspense, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Capacitor} from '@capacitor/core';
import {
  Activity,
  ArrowLeft,
  Award,
  Ban,
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  BookOpenCheck,
  Bug,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FileSpreadsheet,
  Film,
  Flag,
  Flame,
  Globe,
  HardDriveDownload,
  Headphones,
  HelpCircle,
  History,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  Moon,
  PackageCheck,
  Palette,
  Pencil,
  Phone,
  Plus,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Server,
  Share2,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Tag,
  Trash2,
  Tv,
  Type,
  Upload,
  UserCircle2,
  Users,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import {
  LevelTitlePill,
  StaffRoleBadge,
  Top5GlobalBadgePill,
} from '../components/SovereignRoleBadge';
import {CollectorAvatarMedallion} from '../components/CollectorAvatarMedallion';
import {CollectorEmblem} from '../components/CollectorEmblem';
import {DirectLinkModal, DirectLinkSubmissionPreset} from '../components/DirectLinkModal';
import type {EditProfilePayload} from '../components/EditProfileModal';
import {MangaExtensionsManager} from '../components/MangaExtensionsManager';
import {
  detectStaffAuraEligibility,
  resolveUserWaveCoatKey,
} from '../components/NavEnergyWave';
import {PWAInstallButton} from '../components/PWAInstallButton';
import {LauncherMonogramIcon} from '../components/LauncherMonogramIcon';
import {IconAssemblyStage} from '../components/IconAssemblyStage';
import {getRyuEvolutionStage} from '../components/RyuCompanion';
import {RyuSpiritAvatar} from '../components/RyuSpiritAvatar';
import {RyuxyLoader} from '../components/RyuxyLoader';
import {ShareCardPreviewModal} from '../components/ShareCardPreviewModal';
import {
  getCollectorEmblemForLevel,
  getLevelEmblemKeyForLevel,
} from '../services/collectorEmblems';
import {
  DEFAULT_PROFILE_BANNER_PRESET,
  getProfileBannerPreset,
} from '../services/profileBanners';
const EditProfileModal = React.lazy(() =>
  import('../components/EditProfileModal').then((m) => ({default: m.EditProfileModal}))
);
const TasteAnalyticsPage = React.lazy(() =>
  import('../components/TasteAnalyticsPage').then((m) => ({default: m.TasteAnalyticsPage}))
);
const RanksXpGuideModal = React.lazy(() =>
  import('../components/RanksXpGuideModal').then((m) => ({default: m.RanksXpGuideModal}))
);
const RyuxyWrappedModal = React.lazy(() =>
  import('../components/RyuxyWrappedModal').then((m) => ({default: m.RyuxyWrappedModal}))
);
const WatchlistImporterModal = React.lazy(() =>
  import('../components/WatchlistImporterModal').then((m) => ({default: m.WatchlistImporterModal}))
);
import {useAppUpdater} from '../context/AppUpdateContext';
import {MonarchTelemetry, useVault} from '../context/VaultContext';
import {
  APP_GUIDE_CATEGORIES,
  APP_GUIDE_FEATURES,
  AppGuideCategoryId,
} from '../data/appGuide';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {
  changeAccountPassword,
  changeAccountPhonePin,
  formatAuthErrorMessage,
  getAppLockConfig,
  isOwnerAuthUser,
  linkEmailPasswordToCurrentUser,
  linkPhonePinToCurrentUser,
  reauthenticateWithEmailPassword,
  reauthenticateWithGoogle,
  reauthenticateWithPhonePin,
  setAppLockConfig,
} from '../lib/firebase';
import {getCurrentAndNextSeason, getPreferredTitle, isMangaMedia, searchAnime} from '../services/anilist';
import {
  AdminServerHealth,
  AI_PROVIDER_CONFIGS,
  APP_VERSION,
  BUILD_DATE,
  computeEffectiveXp,
  computeLifetimeLevel,
  detectAiProviderFromKey,
  DISPLAY_SCALE_OPTIONS,
  fetchAdminServerHealth,
  FONT_OPTIONS,
  getLevelTitle,
  getNextLevelMilestoneTitle,
  getThemeMeta,
  GITHUB_RELEASE_REPO,
  isNativeAndroidUpdaterAvailable,
  LOCAL_DEVICE_MODE_MESSAGE,
  normalizeDisplayScale,
  parseStructuredReleaseNotes,
  resolveAiModelName,
  resolveSafeMemberAvatar,
  testAiApiKey,
  THEME_OPTIONS,
  wakeAdminServers,
  wakeServerProgressive,
} from '../services/appMeta';
import {exportWatchlistToImdbCsv} from '../services/imdbImport';
import {openExternalReaderUrl} from '../services/mangaReader';
import {isSafeExternalUrl} from '../services/urlSafety';
import {
  computeGlobalTop5Badges,
  getEffectiveUserRole,
  resolveDisplayedTop5Badges,
} from '../services/part2Logic';
import {
  isSwipeTargetBlocked,
  shouldHandleHorizontalSwipe,
} from '../services/part4Logic';
import {
  MUSIC_APP_OPTIONS,
  normalizePreferredMusicApp,
} from '../services/musicPlayer';
import {
  connectSpotify,
  disconnectSpotify,
  getSpotifyClientId,
  getSpotifyDevices,
  getSpotifyRedirectUri,
  getSpotifySession,
  setSpotifyClientId,
  SpotifyDeviceInfo,
  SpotifyTokenSession,
} from '../services/spotifyAuth';
import {pingSuwayomiServer} from '../services/suwayomi';
import {requestAiringNotificationPermission} from '../services/notifications';
import {
  AUDIO_TRACK_ORDER,
  CINEMA_SEARCH_TEMPLATES,
  DEFAULT_SEARCH_TEMPLATES,
  deriveLinkAudioTracks,
  deriveTemplateAudioTracks,
  formatAudioTrackShortLabel,
  getAudioTrackOptions,
  LANGUAGE_CATEGORY_LABEL,
  LANGUAGE_CATEGORY_ORDER,
  tracksToLegacyLanguageCategory,
} from '../services/sheets';
import {TMDB_MOVIE_OFFSET} from '../services/tmdb';
import {
  ANDROID_APP_ICON_VARIANTS,
  applyAndroidAppIcon,
  getVisibleAppIconVariants,
  normalizeAppIconVariant,
} from '../services/dynamicAppIcon';
import {
  AIProviderId,
  AndroidAppIconVariant,
  AnimeMedia,
  AudioTrackOption,
  CommunityLinks,
  DirectLink,
  DirectLinkInput,
  FavoriteSlot,
  FriendProfile,
  MediaType,
  SearchSiteTemplate,
  ViralMilestoneItem,
} from '../types/anime';

type ProfileSection = 'account' | 'appearance' | 'extensions' | 'ai' | 'updates' | 'admin';
type ConsoleDrawer =
  | null
  | 'links'
  | 'templates'
  | 'users'
  | 'reports'
  | 'community'
  | 'banner'
  | 'spotlight'
  | 'milestones'
  | 'spotify';
const TEMPLATE_QUALITY_PRESETS = ['1080p', '720p', '4K', 'HD', 'HEVC'];

const HELP_TROUBLESHOOTING_FAQS: ReadonlyArray<{question: string; answer: string}> = [
  {
    question: 'Watchlist or XP not syncing across devices',
    answer:
      'Confirm you are signed into the exact same Google, Email, or Phone + PIN account under Account → Sign-In Methods. If you added titles while in Guest Mode or notice stale XP totals, open Updates & Backup and tap Recalculate XP or export/import a JSON backup.',
  },
  {
    question: 'Broken anime stream or manga reader link',
    answer:
      'In Media Details → Watch & Stream Launcher, switch between Sub, English Dub, or Hindi Dub providers—or report any dead direct link with the flag icon so staff can replace it. For manga, open Extensions to enable an alternate source.',
  },
  {
    question: 'Changing the Android launcher icon',
    answer:
      'Dynamic launcher icons work in the installed Android app under Themes & Playback → App Icon Studio. Choose Default or an unlocked Seasonal Edition crest, tap Equip Icon, and wait a few seconds for your device launcher to refresh.',
  },
  {
    question: 'Switching or managing Google accounts',
    answer:
      'Go to Account → Sign-In Methods to link Email or Phone + PIN alongside Google, or scroll to Session and tap Sign Out to log in with a different Google account. Download a Backup (.json) first if you want a local copy of your vault.',
  },
];

interface ProfileAdminViewProps {
  onSelectMedia?: (media: AnimeMedia) => void;
  onBack?: () => void;
}

async function compressBackdropImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected backdrop file.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Invalid backdrop image file.'));
        return;
      }
      resolve(reader.result);
    };
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unable to decode the selected backdrop image.'));
    image.src = dataUrl;
  });

  const maxW = 960;
  const maxH = 540;
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) {
    throw new Error('Backdrop image dimensions could not be read.');
  }
  const scale = Math.min(1, maxW / natW, maxH / natH);
  const outW = Math.max(1, Math.round(natW * scale));
  const outH = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, outW, outH);

  let quality = 0.82;
  let compressed = canvas.toDataURL('image/jpeg', quality);
  while (compressed.length > 140_000 && quality > 0.42) {
    quality -= 0.08;
    compressed = canvas.toDataURL('image/jpeg', quality);
  }
  return compressed;
}

function resolveMemberMatch<
  T extends {
    uid: string;
    displayName: string;
    username?: string;
    friendCode?: string;
  },
>(rawInput: string, profiles: T[]): T | null {
  const q = rawInput.trim();
  if (!q) return null;
  const lower = q.toLowerCase();
  const handleLower = lower.startsWith('@') ? lower.slice(1) : lower;
  return (
    profiles.find(
      (fp) =>
        fp.uid === q ||
        fp.uid.toLowerCase() === lower ||
        (fp.friendCode && fp.friendCode.toLowerCase() === lower) ||
        (fp.username && fp.username.toLowerCase() === handleLower)
    ) ?? null
  );
}

function formatShortTime(ts: unknown): string {
  if (!ts) return 'Just now';
  let ms = 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as {toMillis: () => number}).toMillis === 'function'
  ) {
    ms = (ts as {toMillis: () => number}).toMillis();
  } else if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    ms = Number((ts as {seconds: number}).seconds) * 1000;
  } else if (typeof ts === 'number') {
    ms = ts;
  }
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ProfileAdminView: React.FC<ProfileAdminViewProps> = ({
  onSelectMedia,
  onBack,
}) => {
  const {
    user,
    authReady,
    userRole,
    isOwner,
    isAdmin,
    isStaff,
    xpStats,
    currentUserProfile,
    watchlistArray,
    brokenLinkReports,
    profileReports,
    friendProfiles,
    groupWatchlist,
    searchTemplates,
    cinemaSearchTemplates,
    communityLinks,
    announcement,
    directLinks,
    pendingLinkSubmissions,
    staffSettings,
    deletedUids,
    sentinelUids,
    adminRecords,
    staffLogs,
    preferences,
    activeAvatarUrl,
    hasServerAiKey,
    friendCode,
    arenaScores,
    contentMix,
    monthlyWrappedStats,
    yearlyWrappedStats,
    allTimeWrappedStats,
    spotlightOverride,
    isListPublic,
    setIsListPublic,
    requestSignIn,
    signOut,
    linkedProviderStatus,
    primaryEmail,
    refreshAuthUser,
    unlinkPhonePin,
    deleteAccount,
    updatePreferences,
    setCustomAvatar,
    checkUsernameAvailable,
    updateUserProfile,
    recalculateXp,
    openPublicProfile,
    resolveBrokenLinkReport,
    removeBrokenLinkAndResolve,
    exportBackupJson,
    importBackupJson,
    addDirectLink,
    updateDirectLink,
    approveCommunityLink,
    rejectCommunityLink,
    deleteDirectLink,
    saveAdminSettings,
    saveCommunityLinks,
    saveAnnouncement,
    assignSentinel,
    revokeStaffRole,
    toggleBanUid,
    adminDeleteUserAccount,
    migrateAccountDataToCurrentUser,
    showToast,
    moderateUserProfile,
    resolveProfileReport,
    pinHeroSpotlight,
    clearHeroSpotlight,
    viralMilestones,
    saveViralMilestones,
    fetchMonarchTelemetry,
    spotifyClientId,
    saveSpotifyIntegrationConfig,
    acquireScope,
    forceCleanSyncCloudProfile,
  } = useVault();

  useEffect(() => acquireScope('admin'), [acquireScope]);

  const {isInstalled} = usePWAInstall();
  const [section, setSection] = useState<ProfileSection>('account');
  const [importerOpen, setImporterOpen] = useState(false);
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [analyticsPageOpen, setAnalyticsPageOpen] = useState(false);
  const [wrappedPeriod, setWrappedPeriod] = useState<'monthly' | 'yearly' | 'all_time'>('monthly');
  const [recalculatingXp, setRecalculatingXp] = useState(false);
  const [forceSyncingProfile, setForceSyncingProfile] = useState(false);
  const [recalcMsg, setRecalcMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [ranksGuideOpen, setRanksGuideOpen] = useState(false);
  const [guideCategory, setGuideCategory] = useState<AppGuideCategoryId>('all');
  const [guideQuery, setGuideQuery] = useState('');
  const [fullGuideOpen, setFullGuideOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [helpFaqOpenIndex, setHelpFaqOpenIndex] = useState<number | null>(null);
  const [helpIssueCategory, setHelpIssueCategory] = useState<'bug' | 'stream' | 'feature'>('bug');
  const [helpIssueText, setHelpIssueText] = useState('');
  const [helpFeedbackNotice, setHelpFeedbackNotice] = useState<{ok: boolean; text: string} | null>(
    null
  );
  const [copiedDiagnostics, setCopiedDiagnostics] = useState(false);
  const [signInMethodsExpanded, setSignInMethodsExpanded] = useState(false);
  const [securitySectionExpanded, setSecuritySectionExpanded] = useState(false);

  const filteredGuideFeatures = useMemo(() => {
    const q = guideQuery.trim().toLowerCase();
    return APP_GUIDE_FEATURES.filter((feat) => {
      if (guideCategory !== 'all' && feat.category !== guideCategory) return false;
      if (!q) return true;
      return (
        feat.title.toLowerCase().includes(q) ||
        feat.location.toLowerCase().includes(q) ||
        feat.lines.some((line) => line.toLowerCase().includes(q))
      );
    });
  }, [guideCategory, guideQuery]);

  // Profile editor modal state
  const [editingProfile, setEditingProfile] = useState(false);
  const [editProfileFocus, setEditProfileFocus] = useState<'hallOfFame' | 'badges' | null>(null);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ok: boolean; text: string} | null>(null);

  // Spotify background playback OAuth PKCE state
  const [spotifyClientIdDraft, setSpotifyClientIdDraft] = useState(
    () => spotifyClientId || getSpotifyClientId()
  );
  const [savingSpotifyConfig, setSavingSpotifyConfig] = useState(false);
  const [spotifyConfigMsg, setSpotifyConfigMsg] = useState<{ok: boolean; text: string} | null>(
    null
  );
  const [spotifySession, setSpotifySession] = useState<SpotifyTokenSession | null>(() =>
    getSpotifySession()
  );
  const [spotifyDevices, setSpotifyDevices] = useState<SpotifyDeviceInfo[]>([]);
  const [spotifyConnecting, setSpotifyConnecting] = useState(false);
  const [spotifyLoadingDevices, setSpotifyLoadingDevices] = useState(false);
  const [copiedSpotifyRedirect, setCopiedSpotifyRedirect] = useState(false);
  const [spotifyMsg, setSpotifyMsg] = useState<{ok: boolean; text: string} | null>(null);

  useEffect(() => {
    const resolved = spotifyClientId || getSpotifyClientId();
    if (resolved) setSpotifyClientIdDraft(resolved);
  }, [spotifyClientId]);

  // Account Linking state (Email + Phone + PIN)
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkingEmail, setLinkingEmail] = useState(false);
  const [linkCountryCode, setLinkCountryCode] = useState('+91');
  const [linkPhone, setLinkPhone] = useState('');
  const [linkPhonePin, setLinkPhonePin] = useState('');
  const [linkingPhone, setLinkingPhone] = useState(false);
  const [unlinkingPhone, setUnlinkingPhone] = useState(false);
  const [confirmUnlinkPhone, setConfirmUnlinkPhone] = useState(false);
  const [linkStatusMsg, setLinkStatusMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [copiedFriendId, setCopiedFriendId] = useState(false);

  // Delete Account modal & re-authentication state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteNeedsReauth, setDeleteNeedsReauth] = useState(false);
  const [reauthMethod, setReauthMethod] = useState<'google' | 'email' | 'phone'>('google');
  const [reauthEmail, setReauthEmail] = useState('');
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthCountryCode, setReauthCountryCode] = useState('+91');
  const [reauthPhone, setReauthPhone] = useState('');
  const [reauthPin, setReauthPin] = useState('');

  const [switchingAppIcon, setSwitchingAppIcon] = useState<AndroidAppIconVariant | null>(null);
  const [iconStudioMsg, setIconStudioMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [appIconStudioTab, setAppIconStudioTab] = useState<'official' | 'custom'>(() =>
    normalizeAppIconVariant(preferences.androidAppIcon) === 'default' ? 'official' : 'custom'
  );
  const [previewAppIcon, setPreviewAppIcon] = useState<AndroidAppIconVariant>(() =>
    normalizeAppIconVariant(preferences.androidAppIcon)
  );
  const [iconReplayKey, setIconReplayKey] = useState(0);
  const [appIconModalOpen, setAppIconModalOpen] = useState(false);
  const sectionContainerRef = useRef<HTMLDivElement | null>(null);
  const sectionSwipeStartRef = useRef<{x: number; y: number} | null>(null);

  // AI key management
  const [apiKeyDraft, setApiKeyDraft] = useState(preferences.aiApiKey);
  const [aiProviderDraft, setAiProviderDraft] = useState<AIProviderId>(
    preferences.aiProvider || 'auto'
  );
  const [aiModelDraft, setAiModelDraft] = useState(preferences.aiModel || '');
  const [customModelSlug, setCustomModelSlug] = useState('');
  const [aiBaseUrlDraft, setAiBaseUrlDraft] = useState(preferences.aiBaseUrl || '');
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiStatusMsg, setAiStatusMsg] = useState<{ok: boolean; text: string} | null>(null);

  // Security (PIN, Password, App Lock), Airing Alerts & Share Cards
  const [sharingRankCard, setSharingRankCard] = useState(false);
  const [rankCardPreview, setRankCardPreview] = useState<{
    blob: Blob;
    fileName: string;
    title: string;
    shareText: string;
  } | null>(null);
  const [showChangePinForm, setShowChangePinForm] = useState(false);
  const [pinCountryCode, setPinCountryCode] = useState('+91');
  const [pinPhone, setPinPhone] = useState('');
  const [currentPinDraft, setCurrentPinDraft] = useState('');
  const [newPinDraft, setNewPinDraft] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [showChangePasswordForm, setShowChangePasswordForm] = useState(false);
  const [currentPasswordDraft, setCurrentPasswordDraft] = useState('');
  const [newPasswordDraft, setNewPasswordDraft] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [appLockEnabled, setAppLockEnabled] = useState(() => getAppLockConfig(user?.uid).enabled);
  const [appLockSetupOpen, setAppLockSetupOpen] = useState(false);
  const [appLockPinDraft, setAppLockPinDraft] = useState('');
  const [securityMsg, setSecurityMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [alertsStatusMsg, setAlertsStatusMsg] = useState<string | null>(null);

  // Monarch-only System Telemetry, Server Health & Featured Spotlight Override
  const [monarchTelemetry, setMonarchTelemetry] = useState<MonarchTelemetry | null>(null);
  const [serverHealth, setServerHealth] = useState<AdminServerHealth | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [wakingServers, setWakingServers] = useState(false);
  const [wakeStatusMsg, setWakeStatusMsg] = useState('');
  const [spotlightSearch, setSpotlightSearch] = useState('');
  const [spotlightMatches, setSpotlightMatches] = useState<AnimeMedia[]>([]);
  const [spotlightIdDraft, setSpotlightIdDraft] = useState(
    spotlightOverride?.anilistId ? String(spotlightOverride.anilistId) : ''
  );
  const [spotlightTitleDraft, setSpotlightTitleDraft] = useState(spotlightOverride?.title ?? '');
  const [spotlightMediaTypeDraft, setSpotlightMediaTypeDraft] = useState<MediaType>(
    spotlightOverride?.mediaType ?? 'ANIME'
  );
  const [spotlightCoverDraft, setSpotlightCoverDraft] = useState(spotlightOverride?.coverImage ?? '');
  const [spotlightBannerDraft, setSpotlightBannerDraft] = useState(spotlightOverride?.bannerImage ?? '');
  const [spotlightTaglineDraft, setSpotlightTaglineDraft] = useState(spotlightOverride?.customTagline ?? '');
  const [savingSpotlight, setSavingSpotlight] = useState(false);
  const [spotlightMsg, setSpotlightMsg] = useState<{ok: boolean; text: string} | null>(null);
  const spotlightDirtyRef = useRef(false);

  // Viral Milestones Manager state (Monarch & Sentinel)
  const [milestonesDraft, setMilestonesDraft] = useState<ViralMilestoneItem[]>(viralMilestones);
  const milestonesDirtyRef = useRef(false);
  const [vmEditingId, setVmEditingId] = useState<string | null>(null);
  const [vmSearch, setVmSearch] = useState('');
  const [vmMatches, setVmMatches] = useState<AnimeMedia[]>([]);
  const [vmAnilistId, setVmAnilistId] = useState('');
  const [vmTitle, setVmTitle] = useState('');
  const [vmSeasonEp, setVmSeasonEp] = useState('');
  const [vmRating, setVmRating] = useState('9.6');
  const [vmSource, setVmSource] = useState<'IMDb' | 'MAL'>('IMDb');
  const [vmHypeTag, setVmHypeTag] = useState('Peak Episode');
  const [vmCover, setVmCover] = useState('');
  const [vmBanner, setVmBanner] = useState('');
  const [vmUploadingBanner, setVmUploadingBanner] = useState(false);
  const [vmInstagramUrl, setVmInstagramUrl] = useState('');
  const [vmSaving, setVmSaving] = useState(false);
  const [vmMsg, setVmMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [sentinelSearch, setSentinelSearch] = useState<[string, string]>(['', '']);

  // Unified app & APK update state
  const {
    installedVersion,
    isNativeAndroid,
    checking: checkingUpdates,
    lastCheckedAt,
    checkError: updateCheckError,
    release: latestRelease,
    swUpdateAvailable,
    swStatusMessage,
    hasUpdate,
    downloadPhase,
    downloadPercent,
    bytesDownloaded,
    totalBytes,
    downloadError,
    openModal: openUpdateModal,
    checkForUpdates,
    startDownloadUpdate,
    installDownloadedApk,
    grantInstallPermissionAndInstall,
    applySwUpdate,
  } = useAppUpdater();

  // Backup / Restore
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupMsg, setBackupMsg] = useState<{ok: boolean; text: string} | null>(null);

  // Direct links manager & System Console state
  const [activeConsoleDrawer, setActiveConsoleDrawer] = useState<ConsoleDrawer>(null);
  const [linkMediaTab, setLinkMediaTab] = useState<'ANIME' | 'CINEMA'>('ANIME');
  const [linkFilter, setLinkFilter] = useState('');
  const [linkLangFilter, setLinkLangFilter] = useState<'all' | AudioTrackOption>('all');
  const [expandedLinkGroups, setExpandedLinkGroups] = useState<Record<string, boolean>>({});
  const [linksGroupBatchSize, setLinksGroupBatchSize] = useState(20);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<DirectLink | null>(null);
  const [approvingSubmission, setApprovingSubmission] =
    useState<DirectLinkSubmissionPreset | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Announcement & Community Links editor state
  const [announceText, setAnnounceText] = useState(announcement?.message ?? '');
  const [announceTone, setAnnounceTone] = useState<'crimson' | 'amber' | 'violet'>(
    announcement?.tone ?? 'crimson'
  );
  const [announceActive, setAnnounceActive] = useState(Boolean(announcement?.active));
  const [savingAnnounce, setSavingAnnounce] = useState(false);
  const [announceMsg, setAnnounceMsg] = useState('');
  const [communityLinksDraft, setCommunityLinksDraft] = useState<CommunityLinks>(communityLinks);
  const [savingCommunityLinks, setSavingCommunityLinks] = useState(false);
  const [communityLinksMsg, setCommunityLinksMsg] = useState<{ok: boolean; text: string} | null>(
    null
  );

  // Staff role (2 Sentinel slots), ban, deletion & profile moderation state
  const [sentinelSlotUids, setSentinelSlotUids] = useState<[string, string]>(['', '']);
  const [sentinelSlotLabels, setSentinelSlotLabels] = useState<[string, string]>(['', '']);
  const [savingSentinelSlot, setSavingSentinelSlot] = useState<0 | 1 | null>(null);
  const [banUidDraft, setBanUidDraft] = useState('');
  const [deleteUserUidDraft, setDeleteUserUidDraft] = useState('');
  const [confirmDeleteUserUid, setConfirmDeleteUserUid] = useState<string | null>(null);
  const [deletingTargetUser, setDeletingTargetUser] = useState(false);
  const [migrateTargetMember, setMigrateTargetMember] = useState<FriendProfile | null>(null);
  const [migrateCopyMedia, setMigrateCopyMedia] = useState(false);
  const [migratingSourceAccount, setMigratingSourceAccount] = useState(false);
  const [staffActionMsg, setStaffActionMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [adminToast, setAdminToast] = useState<{ok: boolean; text: string} | null>(null);
  const [profileModSearch, setProfileModSearch] = useState('');
  const [profileModMsg, setProfileModMsg] = useState<{ok: boolean; text: string} | null>(null);
  const [moderatingUid, setModeratingUid] = useState<string | null>(null);

  const [templatesDraft, setTemplatesDraft] = useState<SearchSiteTemplate[]>(searchTemplates);
  const [cinemaTemplatesDraft, setCinemaTemplatesDraft] =
    useState<SearchSiteTemplate[]>(cinemaSearchTemplates);
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteTemplate, setNewSiteTemplate] = useState('https://example.com/search?q={query}');
  const [newSiteTracks, setNewSiteTracks] = useState<AudioTrackOption[]>(['sub', 'eng_dub']);
  const [newSiteQuality, setNewSiteQuality] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsErr, setSettingsErr] = useState('');
  const [swActive, setSwActive] = useState(false);

  const friendCopyTimerRef = useRef<number | null>(null);
  const directLinkCopyTimerRef = useRef<number | null>(null);
  const settingsTimerRef = useRef<number | null>(null);
  const communityLinksTimerRef = useRef<number | null>(null);
  const announceTimerRef = useRef<number | null>(null);
  const confirmDeleteTimerRef = useRef<number | null>(null);
  const spotifyCopyTimerRef = useRef<number | null>(null);
  const helpDiagTimerRef = useRef<number | null>(null);
  const helpFeedbackTimerRef = useRef<number | null>(null);
  const exportRevokeCleanupsRef = useRef<Array<{timer: number; revoke: () => void}>>([]);

  useEffect(() => {
    return () => {
      if (friendCopyTimerRef.current !== null) window.clearTimeout(friendCopyTimerRef.current);
      if (directLinkCopyTimerRef.current !== null) window.clearTimeout(directLinkCopyTimerRef.current);
      if (settingsTimerRef.current !== null) window.clearTimeout(settingsTimerRef.current);
      if (communityLinksTimerRef.current !== null) window.clearTimeout(communityLinksTimerRef.current);
      if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current);
      if (confirmDeleteTimerRef.current !== null) window.clearTimeout(confirmDeleteTimerRef.current);
      if (spotifyCopyTimerRef.current !== null) window.clearTimeout(spotifyCopyTimerRef.current);
      if (helpDiagTimerRef.current !== null) window.clearTimeout(helpDiagTimerRef.current);
      if (helpFeedbackTimerRef.current !== null) window.clearTimeout(helpFeedbackTimerRef.current);
      for (const entry of exportRevokeCleanupsRef.current) {
        window.clearTimeout(entry.timer);
        entry.revoke();
      }
      exportRevokeCleanupsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    let active = true;
    if (navigator.serviceWorker.controller) {
      setSwActive(true);
    }
    void navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (active) setSwActive(Boolean(reg?.active || navigator.serviceWorker.controller));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeConsoleDrawer !== 'banner') {
      setAnnounceText(announcement?.message ?? '');
      setAnnounceTone(announcement?.tone ?? 'crimson');
      setAnnounceActive(Boolean(announcement?.active));
    }
  }, [announcement, activeConsoleDrawer]);

  useEffect(() => {
    if (activeConsoleDrawer !== 'community') {
      setCommunityLinksDraft(communityLinks);
    }
  }, [communityLinks, activeConsoleDrawer]);

  useEffect(() => {
    if (activeConsoleDrawer !== 'templates') {
      setTemplatesDraft(searchTemplates);
      setCinemaTemplatesDraft(cinemaSearchTemplates);
    }
  }, [searchTemplates, cinemaSearchTemplates, activeConsoleDrawer]);

  useEffect(() => {
    setApiKeyDraft(preferences.aiApiKey);
    const prov = preferences.aiProvider || 'auto';
    setAiProviderDraft(prov);
    const savedModel = preferences.aiModel || '';
    const resolvedProv = detectAiProviderFromKey(preferences.aiApiKey, prov);
    const isPreset = AI_PROVIDER_CONFIGS[resolvedProv].models.some((m) => m.id === savedModel);
    if (savedModel && !isPreset) {
      setAiModelDraft('__custom__');
      setCustomModelSlug(savedModel);
    } else {
      setAiModelDraft(savedModel);
      setCustomModelSlug('');
    }
    setAiBaseUrlDraft(preferences.aiBaseUrl || '');
  }, [preferences.aiApiKey, preferences.aiProvider, preferences.aiModel, preferences.aiBaseUrl]);

  useEffect(() => {
    setAppLockEnabled(getAppLockConfig(user?.uid).enabled);
  }, [user?.uid]);

  useEffect(() => {
    if (activeConsoleDrawer !== 'spotlight') {
      spotlightDirtyRef.current = false;
    }
    if (spotlightDirtyRef.current) return;
    if (!spotlightOverride) {
      setSpotlightIdDraft('');
      setSpotlightTitleDraft('');
      setSpotlightMediaTypeDraft('ANIME');
      setSpotlightCoverDraft('');
      setSpotlightBannerDraft('');
      setSpotlightTaglineDraft('');
      return;
    }
    setSpotlightIdDraft(String(spotlightOverride.anilistId));
    setSpotlightTitleDraft(spotlightOverride.title);
    setSpotlightMediaTypeDraft(spotlightOverride.mediaType);
    setSpotlightCoverDraft(spotlightOverride.coverImage || '');
    setSpotlightBannerDraft(spotlightOverride.bannerImage || '');
    setSpotlightTaglineDraft(spotlightOverride.customTagline || '');
  }, [spotlightOverride, activeConsoleDrawer]);

  useEffect(() => {
    const q = spotlightSearch.trim();
    if (q.length < 2) {
      setSpotlightMatches([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 5, sort: 'POPULARITY_DESC'})
        .then((res) => {
          if (active) setSpotlightMatches(res);
        })
        .catch(() => {
          if (active) setSpotlightMatches([]);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [spotlightSearch]);

  useEffect(() => {
    if (activeConsoleDrawer !== 'milestones') {
      milestonesDirtyRef.current = false;
    }
    if (milestonesDirtyRef.current) return;
    setMilestonesDraft(viralMilestones);
  }, [viralMilestones, activeConsoleDrawer]);

  useEffect(() => {
    const q = vmSearch.trim();
    if (q.length < 2) {
      setVmMatches([]);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      searchAnime({search: q, perPage: 5, sort: 'POPULARITY_DESC'})
        .then((res) => {
          if (active) setVmMatches(res);
        })
        .catch(() => {
          if (active) setVmMatches([]);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [vmSearch]);

  useEffect(() => {
    if (section !== 'admin' || !isStaff) return;
    let active = true;
    setLoadingTelemetry(true);
    Promise.all([
      isOwner ? fetchMonarchTelemetry().catch(() => null) : Promise.resolve(null),
      fetchAdminServerHealth().catch(() => null),
    ])
      .then(([tele, health]) => {
        if (!active) return;
        if (tele) setMonarchTelemetry(tele);
        if (health) setServerHealth(health);
      })
      .finally(() => {
        if (active) setLoadingTelemetry(false);
      });
    return () => {
      active = false;
    };
  }, [section, isStaff, isOwner, fetchMonarchTelemetry]);

  useEffect(() => {
    setLinksGroupBatchSize(20);
  }, [linkFilter, linkLangFilter, linkMediaTab]);

  useEffect(() => {
    if (!adminToast) return;
    const timer = window.setTimeout(() => setAdminToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [adminToast]);

  useEffect(() => {
    const syncSpotify = () => {
      setSpotifySession(getSpotifySession());
    };
    window.addEventListener('ryuxy:spotify-auth-changed', syncSpotify);
    return () => window.removeEventListener('ryuxy:spotify-auth-changed', syncSpotify);
  }, []);

  useEffect(() => {
    let active = true;
    if (section === 'appearance' && spotifySession) {
      setSpotifyLoadingDevices(true);
      void getSpotifyDevices()
        .then((devices) => {
          if (active) setSpotifyDevices(devices);
        })
        .catch(() => {
          if (active) setSpotifyDevices([]);
        })
        .finally(() => {
          if (active) setSpotifyLoadingDevices(false);
        });
    } else if (!spotifySession) {
      setSpotifyDevices([]);
    }
    return () => {
      active = false;
    };
  }, [section, spotifySession]);

  const stats = useMemo(() => {
    let episodes = 0;
    let chapters = 0;
    let movies = 0;
    let completed = 0;
    for (const item of watchlistArray) {
      if (isMangaMedia({type: item.mediaType, format: item.format})) {
        chapters += item.episodesWatched || 0;
      } else if (item.format === 'MOVIE') {
        if (item.status === 'completed' || item.episodesWatched >= 1) movies += 1;
      } else {
        episodes += item.episodesWatched || 0;
      }
      if (item.status === 'completed') completed += 1;
    }
    return {episodes, chapters, movies, completed};
  }, [watchlistArray]);

  const effectiveXp = useMemo(
    () =>
      computeEffectiveXp({
        lifetimeXP: xpStats.lifetimeXP,
        episodesWatched: stats.episodes,
        chaptersRead: stats.chapters,
        moviesWatched: stats.movies,
        completedCount: stats.completed,
      }),
    [xpStats.lifetimeXP, stats.episodes, stats.chapters, stats.movies, stats.completed]
  );

  const lifetimeInfo = useMemo(
    () => computeLifetimeLevel(effectiveXp.lifetimeXp),
    [effectiveXp.lifetimeXp]
  );
  const levelTitleMeta = useMemo(
    () => getLevelTitle(lifetimeInfo.level),
    [lifetimeInfo.level]
  );
  const nextLevelTitleMeta = useMemo(
    () => getNextLevelMilestoneTitle(lifetimeInfo.level),
    [lifetimeInfo.level]
  );
  const isMonarchAccount = useMemo(
    () =>
      isOwner ||
      userRole === 'owner' ||
      (user ? isOwnerAuthUser(user, null) : false),
    [isOwner, userRole, user]
  );
  const staffAuraEligibility = useMemo(
    () =>
      detectStaffAuraEligibility({
        uid: user?.uid,
        role: userRole,
        isOwner: isMonarchAccount,
        isAdmin,
        sentinelUids,
        staffSettings,
      }),
    [user?.uid, userRole, isMonarchAccount, isAdmin, sentinelUids, staffSettings]
  );
  const energyWaveEnabled = preferences.navCoatEnabled !== false;
  const activeWaveStyle = preferences.navWaveStyle === 'level' ? 'level' : 'role';
  const activeWaveQuality = preferences.navWaveQuality === 'ultra' ? 'ultra' : 'balanced';
  const profileWaveCoatKey = useMemo(
    () =>
      energyWaveEnabled
        ? resolveUserWaveCoatKey({
            uid: user?.uid,
            role: userRole,
            isOwner: isMonarchAccount,
            isAdmin,
            sentinelUids,
            staffSettings,
            lifetimeLevel: lifetimeInfo.level,
            waveStyle: activeWaveStyle,
          })
        : null,
    [
      energyWaveEnabled,
      user?.uid,
      userRole,
      isMonarchAccount,
      isAdmin,
      sentinelUids,
      staffSettings,
      lifetimeInfo.level,
      activeWaveStyle,
    ]
  );

  const handleCopyFriendId = async () => {
    if (!friendCode) return;
    try {
      await navigator.clipboard.writeText(friendCode);
      setCopiedFriendId(true);
      if (friendCopyTimerRef.current !== null) window.clearTimeout(friendCopyTimerRef.current);
      friendCopyTimerRef.current = window.setTimeout(() => {
        setCopiedFriendId(false);
        friendCopyTimerRef.current = null;
      }, 1800);
    } catch {
      // ignore
    }
  };

  const resolvedAiProviderDraft = detectAiProviderFromKey(apiKeyDraft, aiProviderDraft);
  const effectiveModelDraft =
    aiModelDraft === '__custom__' ? customModelSlug.trim() : aiModelDraft.trim();

  const handleSaveApiKey = () => {
    const trimmedKey = apiKeyDraft.trim();
    const resolvedModel =
      effectiveModelDraft || AI_PROVIDER_CONFIGS[resolvedAiProviderDraft].defaultModel;
    updatePreferences({
      aiApiKey: trimmedKey,
      aiProvider: aiProviderDraft,
      aiModel: effectiveModelDraft,
      aiBaseUrl: aiBaseUrlDraft.trim(),
    });
    setAiStatusMsg({
      ok: true,
      text: trimmedKey
        ? `${AI_PROVIDER_CONFIGS[resolvedAiProviderDraft].label} key saved (${resolvedModel}).`
        : 'Custom key cleared; saved provider & model selection.',
    });
  };

  const handleClearApiKey = () => {
    setApiKeyDraft('');
    setAiProviderDraft('auto');
    setAiModelDraft('');
    setCustomModelSlug('');
    setAiBaseUrlDraft('');
    updatePreferences({
      aiApiKey: '',
      aiProvider: 'auto',
      aiModel: '',
      aiBaseUrl: '',
    });
    setAiStatusMsg({ok: true, text: 'Custom AI key and overrides cleared.'});
  };

  const handleTestApiKey = async () => {
    setTestingAi(true);
    setAiStatusMsg(null);
    try {
      const modelToTest = resolveAiModelName({
        apiKey: apiKeyDraft.trim(),
        provider: aiProviderDraft,
        model: effectiveModelDraft,
        baseUrl: aiBaseUrlDraft.trim(),
      });
      const res = await testAiApiKey({
        apiKey: apiKeyDraft.trim(),
        provider: aiProviderDraft,
        model: modelToTest,
        baseUrl: aiBaseUrlDraft.trim(),
      });
      if (res.ok) {
        const label = res.provider
          ? AI_PROVIDER_CONFIGS[res.provider].label
          : AI_PROVIDER_CONFIGS[resolvedAiProviderDraft].label;
        setAiStatusMsg({
          ok: true,
          text: `${label} (${modelToTest}) connected cleanly (${res.reply || 'OK'}).`,
        });
      } else {
        setAiStatusMsg({ok: false, text: res.error || 'Connection test failed.'});
      }
    } catch (err) {
      setAiStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to reach AI endpoint.',
      });
    } finally {
      setTestingAi(false);
    }
  };

  const shareRankCardRef = useRef<() => Promise<void>>(async () => {});

  const handleShareRankCard = async () => {
    setSharingRankCard(true);
    try {
      const {generateRankShareCardBlob} = await import('../services/shareCard');
      const xpToNextLevel = Math.max(0, lifetimeInfo.nextLevelXp - effectiveXp.lifetimeXp);
      const blob = await generateRankShareCardBlob({
        displayName,
        username: currentUserProfile.username || undefined,
        avatarUrl: activeAvatarUrl || undefined,
        friendCode,
        userRole: staffAuraEligibility.effectiveRole,
        levelTitle: levelTitleMeta.title,
        levelProgressPct: lifetimeInfo.progressPct,
        nextLevelXpNeeded: xpToNextLevel,
        lifetimeLevel: lifetimeInfo.level,
        lifetimeXP: effectiveXp.lifetimeXp,
        dailyStreak: xpStats.dailyStreak,
        episodesWatched: stats.episodes,
        chaptersRead: stats.chapters,
        moviesWatched: stats.movies,
        completedCount: stats.completed,
        globalBadges: myGlobalTop5Badges,
        waveCoatKey: profileWaveCoatKey && profileWaveCoatKey !== 'default' ? profileWaveCoatKey : undefined,
        energyWaveEnabled,
      });
      const activeRoleLabel = staffAuraEligibility.isMonarch
        ? 'Monarch'
        : staffAuraEligibility.isSentinel
        ? 'Sentinel'
        : null;
      setRankCardPreview({
        blob,
        fileName: activeRoleLabel
          ? `ryuxy-${activeRoleLabel.toLowerCase()}-lv-${lifetimeInfo.level}.png`
          : `ryuxy-level-${lifetimeInfo.level}-${levelTitleMeta.title.toLowerCase()}.png`,
        title: activeRoleLabel
          ? `${displayName} — ${activeRoleLabel} · Lv. ${lifetimeInfo.level}`
          : `${displayName} — Lv. ${lifetimeInfo.level} · ${levelTitleMeta.title} on Ryuxy`,
        shareText: activeRoleLabel
          ? `${activeRoleLabel} · Lv. ${lifetimeInfo.level} ${levelTitleMeta.title} (${effectiveXp.lifetimeXp.toLocaleString()} XP) on Ryuxy!`
          : `Lv. ${lifetimeInfo.level} · ${levelTitleMeta.title} (${effectiveXp.lifetimeXp.toLocaleString()} XP) on Ryuxy!`,
      });
    } finally {
      setSharingRankCard(false);
    }
  };

  shareRankCardRef.current = handleShareRankCard;

  useEffect(() => {
    const onTriggerShare = () => {
      setSection('account');
      void shareRankCardRef.current();
    };
    window.addEventListener('ryuxy:trigger-rank-card', onTriggerShare);
    return () => window.removeEventListener('ryuxy:trigger-rank-card', onTriggerShare);
  }, []);

  const handleConnectSpotify = async () => {
    const cleanClientId = (spotifyClientId || getSpotifyClientId()).trim();
    if (!cleanClientId) {
      setSpotifyMsg({
        ok: false,
        text: 'Spotify playback is not configured by the app owner yet.',
      });
      return;
    }
    setSpotifyConnecting(true);
    setSpotifyMsg(null);
    try {
      setSpotifyClientId(cleanClientId);
      const session = await connectSpotify(cleanClientId);
      setSpotifySession(session);
      setSpotifyMsg({
        ok: true,
        text: `Connected Spotify${session.displayName ? ` as ${session.displayName}` : ''}!`,
      });
      const devices = await getSpotifyDevices().catch(() => []);
      setSpotifyDevices(devices);
    } catch (err) {
      setSpotifyMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Spotify connection failed.',
      });
    } finally {
      setSpotifyConnecting(false);
    }
  };

  const handleRefreshSpotifyDevices = async () => {
    setSpotifyLoadingDevices(true);
    try {
      const devices = await getSpotifyDevices();
      setSpotifyDevices(devices);
      setSpotifyMsg({
        ok: true,
        text:
          devices.length > 0
            ? `Detected ${devices.length} Spotify device${devices.length === 1 ? '' : 's'}.`
            : 'No awake Spotify device detected yet — open Spotify once to wake it.',
      });
    } catch (err) {
      setSpotifyMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to refresh Spotify devices.',
      });
    } finally {
      setSpotifyLoadingDevices(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPin(true);
    setSecurityMsg(null);
    try {
      await changeAccountPhonePin(pinCountryCode, pinPhone, currentPinDraft, newPinDraft);
      setPinPhone('');
      setCurrentPinDraft('');
      setNewPinDraft('');
      setShowChangePinForm(false);
      setSecurityMsg({ok: true, text: 'Your 6-digit login PIN has been updated.'});
    } catch (err) {
      setSecurityMsg({
        ok: false,
        text: formatAuthErrorMessage(err, 'Unable to update 6-digit PIN.'),
      });
    } finally {
      setSavingPin(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setSecurityMsg(null);
    try {
      await changeAccountPassword(currentPasswordDraft, newPasswordDraft);
      setCurrentPasswordDraft('');
      setNewPasswordDraft('');
      setShowChangePasswordForm(false);
      setSecurityMsg({ok: true, text: 'Account password updated successfully.'});
    } catch (err) {
      setSecurityMsg({
        ok: false,
        text: formatAuthErrorMessage(err, 'Unable to change password.'),
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleToggleAppLock = async () => {
    setSecurityMsg(null);
    if (appLockEnabled) {
      await setAppLockConfig(user?.uid, false);
      setAppLockEnabled(false);
      setAppLockSetupOpen(false);
      setSecurityMsg({ok: true, text: 'Startup App Lock turned off.'});
      return;
    }
    const existing = getAppLockConfig(user?.uid);
    if (existing.pinHash) {
      await setAppLockConfig(user?.uid, true);
      setAppLockEnabled(true);
      setSecurityMsg({ok: true, text: 'Startup App Lock enabled using your saved 6-digit PIN.'});
    } else {
      setAppLockSetupOpen((v) => !v);
    }
  };

  const handleSaveAppLockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityMsg(null);
    try {
      await setAppLockConfig(user?.uid, true, appLockPinDraft);
      setAppLockEnabled(true);
      setAppLockSetupOpen(false);
      setAppLockPinDraft('');
      setSecurityMsg({ok: true, text: 'Startup App Lock enabled with your 6-digit PIN.'});
    } catch (err) {
      setSecurityMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Enter a valid 6-digit PIN.',
      });
    }
  };

  const handleToggleAiringAlerts = async () => {
    const next = !preferences.airingAlertsEnabled;
    updatePreferences({airingAlertsEnabled: next});
    if (next) {
      const granted = await requestAiringNotificationPermission();
      setAlertsStatusMsg(
        granted
          ? 'Airing episode notifications enabled.'
          : 'Preference saved. Allow notification permissions in device settings for local alerts.'
      );
    } else {
      setAlertsStatusMsg('Airing episode alerts paused.');
    }
  };

  const handleRefreshTelemetry = async () => {
    if (!isStaff) return;
    setLoadingTelemetry(true);
    try {
      const [tele, health] = await Promise.all([
        isOwner ? fetchMonarchTelemetry().catch(() => null) : Promise.resolve(null),
        fetchAdminServerHealth().catch(() => null),
      ]);
      if (tele) setMonarchTelemetry(tele);
      if (health) {
        setServerHealth(health);
      } else {
        const suwayomiOk = await pingSuwayomiServer().catch(() => false);
        setServerHealth({
          render: {online: false, uptimeSeconds: 0, version: 'local'},
          anilist: {online: true, latencyMs: 0},
          suwayomi: {online: suwayomiOk, status: suwayomiOk ? 200 : 0, latencyMs: 0},
        });
      }
    } finally {
      setLoadingTelemetry(false);
    }
  };

  const handleWakeServers = async () => {
    if (!isStaff) return;
    setWakingServers(true);
    setWakeStatusMsg('Waking cloud servers... (0s)');
    try {
      const [wakeRes, suwayomiDirectOk] = await Promise.all([
        wakeServerProgressive({
          maxDurationMs: 45_000,
          intervalMs: 3_000,
          onProgress: (_, msg) => {
            setWakeStatusMsg(msg);
          },
        }),
        pingSuwayomiServer().catch(() => false),
      ]);
      if (wakeRes.online) {
        const health = await wakeAdminServers().catch(() => null);
        if (health) setServerHealth(health);
        if (isOwner) {
          const tele = await fetchMonarchTelemetry().catch(() => null);
          if (tele) setMonarchTelemetry(tele);
        }
        setWakeStatusMsg('Cloud & Suwayomi servers are online and synced.');
      } else {
        setServerHealth({
          render: {online: false, uptimeSeconds: 0, version: 'local'},
          anilist: {online: true, latencyMs: 0},
          suwayomi: {online: suwayomiDirectOk, status: suwayomiDirectOk ? 200 : 0, latencyMs: 0},
        });
        setWakeStatusMsg(wakeRes.statusText || LOCAL_DEVICE_MODE_MESSAGE);
      }
    } finally {
      setWakingServers(false);
    }
  };

  const handlePinSpotlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const parsedId = Number(spotlightIdDraft.trim());
    if (!Number.isFinite(parsedId) || parsedId <= 0 || !spotlightTitleDraft.trim()) {
      setSpotlightMsg({ok: false, text: 'Search for a title or enter a valid ID & title first.'});
      return;
    }
    setSavingSpotlight(true);
    setSpotlightMsg(null);
    try {
      await pinHeroSpotlight({
        anilistId: parsedId,
        title: spotlightTitleDraft.trim(),
        mediaType: spotlightMediaTypeDraft,
        coverImage: spotlightCoverDraft.trim() || undefined,
        bannerImage: spotlightBannerDraft.trim() || undefined,
        customTagline: spotlightTaglineDraft.trim() || undefined,
      });
      spotlightDirtyRef.current = false;
      setSpotlightMsg({ok: true, text: 'Featured Hero Spotlight pinned to Home Slide #1!'});
    } catch (err) {
      setSpotlightMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to pin Featured Spotlight.',
      });
    } finally {
      setSavingSpotlight(false);
    }
  };

  const handleClearSpotlight = async () => {
    if (!isOwner) return;
    setSavingSpotlight(true);
    setSpotlightMsg(null);
    try {
      await clearHeroSpotlight();
      spotlightDirtyRef.current = false;
      setSpotlightMsg({ok: true, text: 'Featured Hero Spotlight override cleared.'});
    } catch (err) {
      setSpotlightMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to clear spotlight.',
      });
    } finally {
      setSavingSpotlight(false);
    }
  };

  const handleLinkEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkingEmail(true);
    setLinkStatusMsg(null);
    try {
      await linkEmailPasswordToCurrentUser(linkEmail, linkPassword);
      await refreshAuthUser();
      setLinkEmail('');
      setLinkPassword('');
      setLinkStatusMsg({ok: true, text: 'Email & password linked to your account!'});
    } catch (err) {
      setLinkStatusMsg({
        ok: false,
        text: formatAuthErrorMessage(err, 'Unable to link email credentials.'),
      });
    } finally {
      setLinkingEmail(false);
    }
  };

  const handleLinkPhonePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkingPhone(true);
    setLinkStatusMsg(null);
    try {
      await linkPhonePinToCurrentUser(
        linkCountryCode,
        linkPhone,
        linkPhonePin
      );
      await refreshAuthUser();
      setLinkPhone('');
      setLinkPhonePin('');
      setLinkStatusMsg({
        ok: true,
        text: 'Mobile + 6-digit PIN linked to your account!',
      });
    } catch (err) {
      setLinkStatusMsg({
        ok: false,
        text: formatAuthErrorMessage(err, 'Unable to link Mobile + PIN.'),
      });
    } finally {
      setLinkingPhone(false);
    }
  };

  const handleUnlinkPhonePin = async () => {
    setUnlinkingPhone(true);
    setLinkStatusMsg(null);
    try {
      await unlinkPhonePin();
      setConfirmUnlinkPhone(false);
      setLinkStatusMsg({
        ok: true,
        text: 'Mobile + PIN unlinked from your account.',
      });
    } catch (err) {
      setLinkStatusMsg({
        ok: false,
        text: formatAuthErrorMessage(err, 'Unable to unlink Mobile + PIN.'),
      });
    } finally {
      setUnlinkingPhone(false);
    }
  };

  const openDeleteAccountModal = () => {
    setDeleteConfirmText('');
    setDeleteError(null);
    setDeleteNeedsReauth(false);
    setReauthEmail(primaryEmail);
    setReauthPassword('');
    setReauthCountryCode('+91');
    setReauthPhone('');
    setReauthPin('');
    if (linkedProviderStatus.googleConnected) {
      setReauthMethod('google');
    } else if (linkedProviderStatus.emailPasswordLinked) {
      setReauthMethod('email');
    } else {
      setReauthMethod('phone');
    }
    setDeleteModalOpen(true);
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Type DELETE to permanently delete your Ryuxy account.');
      return;
    }
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await deleteAccount();
      setDeleteModalOpen(false);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as {code?: unknown}).code || '')
          : '';
      if (code === 'auth/requires-recent-login') {
        setDeleteNeedsReauth(true);
        setDeleteError(
          'For security, please re-authenticate below to complete account deletion.'
        );
      } else {
        setDeleteError(formatAuthErrorMessage(err, 'Could not delete your Ryuxy account.'));
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleReauthAndDelete = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Type DELETE to permanently delete your Ryuxy account.');
      return;
    }
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      if (reauthMethod === 'google') {
        await reauthenticateWithGoogle();
      } else if (reauthMethod === 'email') {
        await reauthenticateWithEmailPassword(reauthEmail, reauthPassword);
      } else {
        await reauthenticateWithPhonePin(reauthCountryCode, reauthPhone, reauthPin);
      }
      await deleteAccount({reauthenticated: true});
      setDeleteModalOpen(false);
    } catch (err) {
      setDeleteError(
        formatAuthErrorMessage(err, 'Re-authentication failed. Please verify your credentials.')
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleCheckAllUpdates = async () => {
    await checkForUpdates({manual: true});
  };

  const scheduleExportUrlRevoke = (url: string) => {
    const cleanup = {
      timer: 0,
      revoke: () => URL.revokeObjectURL(url),
    };
    cleanup.timer = window.setTimeout(() => {
      cleanup.revoke();
      exportRevokeCleanupsRef.current = exportRevokeCleanupsRef.current.filter((c) => c !== cleanup);
    }, 1000);
    exportRevokeCleanupsRef.current.push(cleanup);
  };

  const handleExportJson = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ryuxy-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    scheduleExportUrlRevoke(url);
    setBackupMsg({ok: true, text: `Exported ${watchlistArray.length} tracked entries.`});
  };

  const handleExportImdbCsv = () => {
    const csv = exportWatchlistToImdbCsv(watchlistArray);
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ryuxy-imdb-export-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    scheduleExportUrlRevoke(url);
    setBackupMsg({ok: true, text: `Exported ${watchlistArray.length} titles as IMDb CSV.`});
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupMsg(null);
    try {
      const raw = await file.text();
      const {importedCount} = await importBackupJson(raw);
      setBackupMsg({
        ok: true,
        text: `Restored settings & ${importedCount} tracked ${importedCount === 1 ? 'entry' : 'entries'}.`,
      });
    } catch (err) {
      setBackupMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to parse backup JSON.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const activeTemplateList =
    linkMediaTab === 'CINEMA' ? cinemaTemplatesDraft : templatesDraft;

  const setActiveTemplateList = (
    updater: (prev: SearchSiteTemplate[]) => SearchSiteTemplate[]
  ) => {
    if (linkMediaTab === 'CINEMA') {
      setCinemaTemplatesDraft(updater);
    } else {
      setTemplatesDraft(updater);
    }
  };

  const handleToggleNewSiteTrack = (track: AudioTrackOption) => {
    setNewSiteTracks((prev) => {
      if (prev.includes(track)) {
        return prev.length > 1 ? prev.filter((t) => t !== track) : prev;
      }
      return AUDIO_TRACK_ORDER.filter((opt) => opt === track || prev.includes(opt));
    });
  };

  const handleAddTemplate = () => {
    const name = newSiteName.trim();
    const urlTemplate = newSiteTemplate.trim();
    if (!name || !urlTemplate.startsWith('http')) return;
    const id =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32) || `site-${Date.now()}`;
    const finalTracks = AUDIO_TRACK_ORDER.filter((t) => newSiteTracks.includes(t));
    const safeTracks: AudioTrackOption[] =
      finalTracks.length > 0 ? finalTracks : ['sub', 'eng_dub'];
    const cleanQuality = newSiteQuality.trim().slice(0, 80);
    setActiveTemplateList((prev) => [
      ...prev,
      {
        id: `${id}-${Date.now().toString(36)}`,
        name,
        urlTemplate,
        languageCategory: tracksToLegacyLanguageCategory(safeTracks),
        audioTracks: safeTracks,
        ...(cleanQuality ? {qualityTag: cleanQuality} : {}),
      },
    ]);
    setNewSiteName('');
    setNewSiteTemplate('https://example.com/search?q={query}');
    setNewSiteTracks(['sub', 'eng_dub']);
    setNewSiteQuality('');
  };

  const handleRemoveTemplate = (id: string) => {
    setActiveTemplateList((prev) => prev.filter((t) => t.id !== id));
  };

  const handleUpdateTemplateField = (
    id: string,
    field: 'name' | 'urlTemplate' | 'qualityTag',
    value: string
  ) => {
    setActiveTemplateList((prev) =>
      prev.map((t) => (t.id === id ? {...t, [field]: value} : t))
    );
  };

  const handleToggleTemplateTrack = (id: string, track: AudioTrackOption) => {
    setActiveTemplateList((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const current = deriveTemplateAudioTracks(t);
        const next = current.includes(track)
          ? current.length > 1
            ? current.filter((item) => item !== track)
            : current
          : AUDIO_TRACK_ORDER.filter((opt) => opt === track || current.includes(opt));
        return {
          ...t,
          audioTracks: next,
          languageCategory: tracksToLegacyLanguageCategory(next),
        };
      })
    );
  };

  const deduplicatedDirectLinks = useMemo(() => {
    const seen = new Set<string>();
    const out: DirectLink[] = [];
    for (const link of directLinks) {
      const key = `${link.anilistId}|${link.platformType}|${link.url.trim().toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(link);
    }
    return out;
  }, [directLinks]);

  const filteredDirectLinks = useMemo(() => {
    const q = linkFilter.trim().toLowerCase();
    return deduplicatedDirectLinks.filter((link) => {
      const isCinemaLink =
        link.mediaType === 'CINEMA' || link.anilistId >= TMDB_MOVIE_OFFSET;
      if (linkMediaTab === 'CINEMA' && !isCinemaLink) return false;
      if (linkMediaTab === 'ANIME' && isCinemaLink) return false;
      if (linkLangFilter !== 'all' && !deriveLinkAudioTracks(link).includes(linkLangFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        link.animeTitle.toLowerCase().includes(q) ||
        link.buttonLabel.toLowerCase().includes(q) ||
        String(link.anilistId).includes(q) ||
        (link.qualityTag || '').toLowerCase().includes(q)
      );
    });
  }, [deduplicatedDirectLinks, linkFilter, linkLangFilter, linkMediaTab]);

  const groupedDirectLinks = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        anilistId: number;
        animeTitle: string;
        coverImage?: string;
        links: DirectLink[];
        tracks: AudioTrackOption[];
      }
    >();
    for (const link of filteredDirectLinks) {
      const key =
        link.anilistId > 0
          ? `id:${link.anilistId}`
          : `title:${link.animeTitle.trim().toLowerCase()}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          anilistId: link.anilistId,
          animeTitle: link.animeTitle,
          coverImage: link.coverImage,
          links: [],
          tracks: [],
        };
        map.set(key, group);
      }
      if (!group.coverImage && link.coverImage) {
        group.coverImage = link.coverImage;
      }
      group.links.push(link);
    }
    const groups = Array.from(map.values()).map((g) => {
      const trackSet = new Set<AudioTrackOption>();
      for (const l of g.links) {
        for (const t of deriveLinkAudioTracks(l)) trackSet.add(t);
      }
      return {
        ...g,
        tracks: AUDIO_TRACK_ORDER.filter((opt) => trackSet.has(opt)),
      };
    });
    return groups;
  }, [filteredDirectLinks]);

  const visibleGroupedDirectLinks = useMemo(
    () => groupedDirectLinks.slice(0, linksGroupBatchSize),
    [groupedDirectLinks, linksGroupBatchSize]
  );

  const handleCopyDirectLink = async (link: DirectLink) => {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopiedLinkId(link.id);
      if (directLinkCopyTimerRef.current !== null) {
        window.clearTimeout(directLinkCopyTimerRef.current);
      }
      directLinkCopyTimerRef.current = window.setTimeout(() => {
        setCopiedLinkId((curr) => (curr === link.id ? null : curr));
        directLinkCopyTimerRef.current = null;
      }, 1800);
    } catch {
      // ignore
    }
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setSettingsMsg('');
    setSettingsErr('');
    try {
      await saveAdminSettings(templatesDraft, undefined, cinemaTemplatesDraft);
      setSettingsMsg('Global Anime & Cinema templates saved and synced.');
      if (settingsTimerRef.current !== null) window.clearTimeout(settingsTimerRef.current);
      settingsTimerRef.current = window.setTimeout(() => {
        setSettingsMsg('');
        settingsTimerRef.current = null;
      }, 3000);
    } catch (err) {
      setSettingsErr(err instanceof Error ? err.message : 'Failed to save admin settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCommunityLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCommunityLinks(true);
    setCommunityLinksMsg(null);
    try {
      await saveCommunityLinks(communityLinksDraft);
      setCommunityLinksMsg({ok: true, text: 'Community & Support links updated across all users!'});
      if (communityLinksTimerRef.current !== null) {
        window.clearTimeout(communityLinksTimerRef.current);
      }
      communityLinksTimerRef.current = window.setTimeout(() => {
        setCommunityLinksMsg(null);
        communityLinksTimerRef.current = null;
      }, 3500);
    } catch (err) {
      setCommunityLinksMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Failed to update Community links.',
      });
    } finally {
      setSavingCommunityLinks(false);
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnnounce(true);
    setAnnounceMsg('');
    try {
      await saveAnnouncement({
        message: announceText.trim(),
        tone: announceTone,
        active: announceActive && Boolean(announceText.trim()),
      });
      setAnnounceMsg('Global announcement updated.');
      if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current);
      announceTimerRef.current = window.setTimeout(() => {
        setAnnounceMsg('');
        announceTimerRef.current = null;
      }, 3000);
    } catch (err) {
      setAnnounceMsg(err instanceof Error ? err.message : 'Failed to update announcement.');
    } finally {
      setSavingAnnounce(false);
    }
  };

  const handleAssignSentinelSlot = async (slotIndex: 0 | 1, e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setStaffActionMsg(null);
    setSavingSentinelSlot(slotIndex);
    try {
      const matched = resolveMemberMatch(sentinelSlotUids[slotIndex], safeFriendProfiles);
      const uid = matched ? matched.uid : sentinelSlotUids[slotIndex].trim();
      const label =
        sentinelSlotLabels[slotIndex].trim() ||
        matched?.displayName ||
        `Sentinel ${slotIndex + 1}`;
      await assignSentinel(uid, label, slotIndex);
      setStaffActionMsg({
        ok: true,
        text: `Sentinel Slot ${slotIndex + 1} updated (${label}).`,
      });
    } catch (err) {
      setStaffActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to assign Sentinel.',
      });
    } finally {
      setSavingSentinelSlot(null);
    }
  };

  const handleRevokeSentinelSlot = async (uid: string, slotIndex: 0 | 1) => {
    if (!isOwner || !uid) return;
    setStaffActionMsg(null);
    setSavingSentinelSlot(slotIndex);
    try {
      await revokeStaffRole(uid);
      setStaffActionMsg({
        ok: true,
        text: `Sentinel Slot ${slotIndex + 1} revoked.`,
      });
    } catch (err) {
      setStaffActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to revoke Sentinel.',
      });
    } finally {
      setSavingSentinelSlot(null);
    }
  };

  const handleBanUid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !banUidDraft.trim()) return;
    setStaffActionMsg(null);
    try {
      const matched = resolveMemberMatch(banUidDraft, safeFriendProfiles);
      const targetUid = matched ? matched.uid : banUidDraft.trim();
      await toggleBanUid(targetUid, true);
      setBanUidDraft('');
      setStaffActionMsg({
        ok: true,
        text: matched
          ? `${matched.displayName} (${targetUid}) added to permanent ban list.`
          : 'User UID added to permanent ban list.',
      });
    } catch (err) {
      setStaffActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to ban UID.',
      });
    }
  };

  const handleAdminDeleteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    const matched = resolveMemberMatch(deleteUserUidDraft, safeFriendProfiles);
    const clean = matched ? matched.uid : deleteUserUidDraft.trim();
    if (!clean) return;
    if (confirmDeleteUserUid !== clean) {
      setConfirmDeleteUserUid(clean);
      return;
    }
    setDeletingTargetUser(true);
    setStaffActionMsg(null);
    try {
      await adminDeleteUserAccount(clean);
      setDeleteUserUidDraft('');
      setConfirmDeleteUserUid(null);
      const msg = `Permanently deleted profile, friends, username & access for ${matched ? `${matched.displayName} (${clean})` : clean}.`;
      setStaffActionMsg({ok: true, text: msg});
      setAdminToast({ok: true, text: msg});
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete user account.';
      setStaffActionMsg({ok: false, text: msg});
      setAdminToast({ok: false, text: msg});
    } finally {
      setDeletingTargetUser(false);
    }
  };

  const handleExecuteMonarchMigration = async (deleteSourceAfterSuccess: boolean) => {
    if (!isOwner || !migrateTargetMember || migratingSourceAccount) return;
    const target = migrateTargetMember;
    setMigratingSourceAccount(true);
    setStaffActionMsg(null);
    try {
      const res = await migrateAccountDataToCurrentUser(target.uid, {
        copyProfileMedia: migrateCopyMedia,
        deleteSourceAfterSuccess,
      });
      const sourceLabel = target.username
        ? `@${target.username}`
        : target.displayName || target.uid;
      const summary = res.deletedSource
        ? `Migrated ${res.importedTitles} titles (${res.importedManga} manga) · ${res.totalXp.toLocaleString()} XP total — deleted ${sourceLabel}.`
        : `Migrated ${res.importedTitles} titles (${res.importedManga} manga) · ${res.totalXp.toLocaleString()} XP total (kept ${sourceLabel}).`;
      setMigrateTargetMember(null);
      setMigrateCopyMedia(false);
      setStaffActionMsg({ok: true, text: summary});
      setAdminToast({ok: true, text: summary});
      showToast(summary, 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Migration failed — source account was NOT deleted.';
      setStaffActionMsg({ok: false, text: msg});
      setAdminToast({ok: false, text: msg});
      showToast(msg, 'error');
    } finally {
      setMigratingSourceAccount(false);
    }
  };

  const handleModerateProfile = async (
    targetUid: string,
    options: {resetName?: boolean; clearBio?: boolean; reportId?: string}
  ) => {
    setModeratingUid(targetUid);
    setProfileModMsg(null);
    try {
      await moderateUserProfile(targetUid, options);
      setProfileModMsg({
        ok: true,
        text:
          options.resetName && options.clearBio
            ? 'Display name reset and bio cleared.'
            : options.resetName
            ? 'Display name reset to Ryuxy Member.'
            : 'Offensive bio & favorite character cleared.',
      });
    } catch (err) {
      setProfileModMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to moderate profile.',
      });
    } finally {
      setModeratingUid(null);
    }
  };

  const safeBrokenReports = useMemo(
    () => (Array.isArray(brokenLinkReports) ? brokenLinkReports : []),
    [brokenLinkReports]
  );
  const safeFriendProfiles = useMemo(
    () => (Array.isArray(friendProfiles) ? friendProfiles : []),
    [friendProfiles]
  );
  const safePendingSubmissions = useMemo(
    () => (Array.isArray(pendingLinkSubmissions) ? pendingLinkSubmissions : []),
    [pendingLinkSubmissions]
  );
  const safeSentinelUids = useMemo(
    () => (Array.isArray(sentinelUids) ? sentinelUids : []),
    [sentinelUids]
  );

  useEffect(() => {
    if (activeConsoleDrawer === 'users') return;
    const uid0 = safeSentinelUids[0] || '';
    const uid1 = safeSentinelUids[1] || '';
    const p0 = uid0 ? safeFriendProfiles.find((fp) => fp.uid === uid0) : undefined;
    const p1 = uid1 ? safeFriendProfiles.find((fp) => fp.uid === uid1) : undefined;
    const label0 = p0?.displayName || '';
    const label1 = p1?.displayName || '';
    setSentinelSlotUids([uid0, uid1]);
    setSentinelSlotLabels([label0, label1]);
  }, [safeSentinelUids, safeFriendProfiles, activeConsoleDrawer]);
  const safeBannedUids = Array.isArray(staffSettings?.bannedUids) ? staffSettings.bannedUids : [];
  const safeDeletedUids = Array.isArray(deletedUids) ? deletedUids : [];
  const safeProfileReports = (Array.isArray(profileReports) ? profileReports : []).filter(
    (r) => !safeBannedUids.includes(r.targetUid) && !safeDeletedUids.includes(r.targetUid)
  );
  const safeStaffLogs = Array.isArray(staffLogs) ? staffLogs : [];

  const openReportsCount = safeBrokenReports.filter((r) => r.status === 'Open').length;
  const openProfileReportsCount = safeProfileReports.filter((r) => r.status === 'Open').length;
  const moderatedMembersList = useMemo(() => {
    const q = profileModSearch.trim().toLowerCase();
    const excludedSet = new Set([...safeBannedUids, ...safeDeletedUids]);
    return safeFriendProfiles
      .filter((fp) => {
        if (!fp?.uid || excludedSet.has(fp.uid)) return false;
        if (fp.deleted === true || fp.isDeleted === true) return false;
        if (!isOwner && (fp.role === 'owner' || fp.role === 'monarch')) return false;
        if (!q) return Boolean(fp.mood?.trim() || fp.displayName);
        return (
          fp.displayName.toLowerCase().includes(q) ||
          (fp.username || '').toLowerCase().includes(q) ||
          fp.uid.toLowerCase().includes(q) ||
          (fp.mood || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [safeFriendProfiles, safeBannedUids, safeDeletedUids, profileModSearch, isOwner]);

  const sectionTabs: {
    key: ProfileSection;
    label: string;
    icon: React.ComponentType<{className?: string}>;
    badge?: boolean;
  }[] = [
    {key: 'account', label: 'Account', icon: UserCircle2},
    {key: 'appearance', label: 'Themes & Playback', icon: Palette},
    {key: 'extensions', label: 'Extensions', icon: Puzzle},
    {key: 'ai', label: 'AI & Key', icon: KeyRound},
    {
      key: 'updates',
      label: 'Updates & Backup',
      icon: RefreshCw,
      badge: hasUpdate,
    },
  ];

  // Role-gated System Console tab: strictly hidden from standard members
  if (isStaff) {
    sectionTabs.push({
      key: 'admin',
      label: 'System Console',
      icon: Shield,
      badge:
        openReportsCount > 0 ||
        openProfileReportsCount > 0 ||
        safePendingSubmissions.length > 0,
    });
  }

  const sectionTabKeysRef = useRef<ProfileSection[]>([]);
  sectionTabKeysRef.current = sectionTabs.map((t) => t.key);
  const activeSectionRef = useRef<ProfileSection>(section);
  activeSectionRef.current = section;

  const anyOverlayOpen =
    appIconModalOpen ||
    fullGuideOpen ||
    helpModalOpen ||
    ranksGuideOpen ||
    editingProfile ||
    Boolean(activeConsoleDrawer) ||
    Boolean(migrateTargetMember) ||
    deleteModalOpen ||
    linkModalOpen ||
    importerOpen ||
    wrappedOpen ||
    analyticsPageOpen ||
    appLockSetupOpen;

  useEffect(() => {
    const el = sectionContainerRef.current;
    if (!el) return;
    const onTouchStart = (e: TouchEvent) => {
      if (anyOverlayOpen) {
        sectionSwipeStartRef.current = null;
        return;
      }
      const blocked = isSwipeTargetBlocked(e.target, el);
      if (blocked.blockedInput || blocked.blockedScroller) {
        sectionSwipeStartRef.current = null;
        return;
      }
      const touch = e.touches[0];
      if (!touch) return;
      sectionSwipeStartRef.current = {x: touch.clientX, y: touch.clientY};
    };
    const onTouchEnd = (e: TouchEvent) => {
      const start = sectionSwipeStartRef.current;
      sectionSwipeStartRef.current = null;
      if (!start) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const direction = shouldHandleHorizontalSwipe({
        dx,
        dy,
        modalOpen: anyOverlayOpen,
      });
      if (!direction) return;
      const keys = sectionTabKeysRef.current;
      const idx = keys.indexOf(activeSectionRef.current);
      if (idx === -1) return;
      const nextIdx = direction === 'next' ? idx + 1 : idx - 1;
      if (nextIdx >= 0 && nextIdx < keys.length) {
        setSection(keys[nextIdx]);
      }
    };
    el.addEventListener('touchstart', onTouchStart, {passive: true});
    el.addEventListener('touchend', onTouchEnd, {passive: true});
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
    };
  }, [anyOverlayOpen]);

  useEffect(() => {
    if (!appIconModalOpen && !helpModalOpen && !migrateTargetMember) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (appIconModalOpen) setAppIconModalOpen(false);
        if (helpModalOpen) setHelpModalOpen(false);
        if (migrateTargetMember && !migratingSourceAccount) {
          setMigrateTargetMember(null);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [appIconModalOpen, helpModalOpen, migrateTargetMember, migratingSourceAccount]);

  const displayName = currentUserProfile.displayName || user?.displayName || 'Ryuxy Member';

  const myGlobalTop5Badges = useMemo(() => {
    if (!user?.uid) return [];
    const myBooks = watchlistArray.filter(
      (item) =>
        item.mediaType === 'BOOK' ||
        item.format === 'EPUB' ||
        item.format === 'PDF' ||
        item.format === 'BOOK'
    ).length;
    const myArenaWins = (arenaScores || []).filter((s) => s.uid === user.uid).length;
    const myArenaXp = (arenaScores || [])
      .filter((s) => s.uid === user.uid)
      .reduce((acc, s) => acc + (s.xpEarned || 0), 0);

    const groupByUid = new Map<string, typeof groupWatchlist>();
    for (const gw of groupWatchlist || []) {
      if (!gw?.uid) continue;
      const list = groupByUid.get(gw.uid) ?? [];
      list.push(gw);
      groupByUid.set(gw.uid, list);
    }

    const hasMe = safeFriendProfiles.some((fp) => fp.uid === user.uid);
    const mergedParticipants = [
      ...safeFriendProfiles.map((fp) =>
        fp.uid === user.uid
          ? {
              ...fp,
              displayName,
              username: currentUserProfile.username || fp.username,
              photoURL: activeAvatarUrl || fp.photoURL,
              role: getEffectiveUserRole(user.uid, userRole, {
                isOwner,
                isAdmin,
                sentinelUids: safeSentinelUids,
                staffSettings,
              }),
              lifetimeXP: xpStats.lifetimeXP,
              episodesCount: stats.episodes,
              chaptersCount: stats.chapters,
              booksCount: myBooks,
              cinemaCount: stats.movies,
              arenaWins: myArenaWins,
              arenaXp: myArenaXp,
              watchlistItems: watchlistArray,
            }
          : {
              ...fp,
              role: getEffectiveUserRole(fp.uid, fp.role, {
                sentinelUids: safeSentinelUids,
                staffSettings,
              }),
              watchlistItems: groupByUid.get(fp.uid) ?? fp.watchlistItems,
            }
      ),
      ...(hasMe
        ? []
        : [
            {
              uid: user.uid,
              displayName,
              username: currentUserProfile.username || undefined,
              photoURL: activeAvatarUrl || undefined,
              role: getEffectiveUserRole(user.uid, userRole, {
                isOwner,
                isAdmin,
                sentinelUids: safeSentinelUids,
                staffSettings,
              }),
              lifetimeXP: xpStats.lifetimeXP,
              episodesCount: stats.episodes,
              chaptersCount: stats.chapters,
              booksCount: myBooks,
              cinemaCount: stats.movies,
              arenaWins: myArenaWins,
              arenaXp: myArenaXp,
              watchlistItems: watchlistArray,
            },
          ]),
    ];
    return computeGlobalTop5Badges(mergedParticipants, user.uid);
  }, [
    user?.uid,
    safeFriendProfiles,
    groupWatchlist,
    displayName,
    currentUserProfile.username,
    activeAvatarUrl,
    userRole,
    isOwner,
    isAdmin,
    safeSentinelUids,
    staffSettings,
    xpStats.lifetimeXP,
    stats.episodes,
    stats.chapters,
    stats.movies,
    watchlistArray,
    arenaScores,
  ]);

  const myDisplayedTop5Badges = useMemo(
    () =>
      resolveDisplayedTop5Badges(
        myGlobalTop5Badges,
        currentUserProfile.featuredTop5Categories,
        2
      ),
    [myGlobalTop5Badges, currentUserProfile.featuredTop5Categories]
  );

  return (
    <div
      ref={sectionContainerRef}
      className="rx-profile-enter w-full max-w-full min-w-0 overflow-x-clip box-border space-y-4 sm:space-y-5 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:pb-10"
    >
      {/* Profile Header with Top-Left Back Button & Sleek Borderless Underline Tabs */}
      <div className="flex items-center gap-2 w-full max-w-full min-w-0 box-border border-b border-white/[0.07]">
        {onBack && (
          <>
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to previous tab"
              className="min-h-[44px] px-2 -ml-1 text-xs sm:text-sm font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Back</span>
            </button>
            <span aria-hidden="true" className="h-4 w-px bg-white/10 shrink-0" />
          </>
        )}

        <div
          role="tablist"
          aria-label="Profile sections"
          className="rx-tab-scroll-fade flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar flex-1 min-w-0 pl-1 pr-8"
        >
          {sectionTabs.map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(tab.key)}
                className={`relative min-h-[44px] py-2.5 px-3 text-[13.5px] sm:text-sm font-semibold flex items-center gap-1.5 shrink-0 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    active ? 'text-[var(--rx-accent-bright)]' : 'opacity-75'
                  }`}
                />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--rx-accent)] shrink-0" />
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--rx-accent)] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: ACCOUNT, LIFETIME LEVELS, ACCOUNT LINKING & GUIDE */}
      {section === 'account' && (
        <div className="-mt-4 sm:-mt-5 w-full max-w-full min-w-0 box-border space-y-5">
          {/* Full-Bleed Edge-to-Edge Cover Hero + Overlapping Identity + Borderless Level Strip */}
          {(() => {
            const rawBanner = (currentUserProfile.bannerUrl || '').trim();
            const activeBannerPreset = getProfileBannerPreset(rawBanner);
            const hasExternalBanner = Boolean(rawBanner) && !activeBannerPreset && /^https?:\/\//i.test(rawBanner);
            const resolvedBannerPreset = activeBannerPreset ?? DEFAULT_PROFILE_BANNER_PRESET;
            const isSentinelProfile =
              !isMonarchAccount &&
              (userRole === 'admin' || userRole === 'sentinel' || isAdmin);
            const isSovereignHolder = isMonarchAccount || isSentinelProfile;
            const levelEmblemKey = getLevelEmblemKeyForLevel(lifetimeInfo.level);
            const levelEmblemMeta = getCollectorEmblemForLevel(lifetimeInfo.level);
            const barAccent = levelEmblemMeta.midHex;
            const barSecondary = levelEmblemMeta.deepHex;
            const barGradient = `linear-gradient(90deg, ${levelEmblemMeta.deepHex} 0%, ${levelEmblemMeta.midHex} 55%, ${levelEmblemMeta.lightHex} 100%)`;
            const finiteProgressPct = Number.isFinite(lifetimeInfo.progressPct)
              ? lifetimeInfo.progressPct
              : 0;
            const progressPct = Math.min(100, Math.max(0, finiteProgressPct));
            const tipLeftPct = Math.min(98.5, Math.max(1.5, progressPct));
            const xpToNextLevel = Math.max(
              0,
              lifetimeInfo.nextLevelXp - effectiveXp.lifetimeXp
            );
            const displayLevelTitle = levelTitleMeta.title.toUpperCase();

            return (
              <section
                data-testid="profile-collector-pass"
                className="relative w-full max-w-full min-w-0 box-border space-y-5 overflow-visible"
              >
                {/* Full-Bleed Edge-to-Edge Cover Banner fading cleanly into page canvas */}
                <div className="overflow-visible">
                  <div className="rx-keep-white relative -mx-3 sm:-mx-6 lg:-mx-8 h-44 sm:h-52 overflow-hidden bg-[#06080f]">
                    {hasExternalBanner ? (
                      <img
                        src={rawBanner}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center opacity-80"
                      />
                    ) : (
                      <>
                        <div
                          className="w-full h-full"
                          style={{background: resolvedBannerPreset.backgroundCss}}
                        />
                        {resolvedBannerPreset.overlayCss && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                            style={{background: resolvedBannerPreset.overlayCss}}
                          />
                        )}
                      </>
                    )}
                    {!activeBannerPreset && !hasExternalBanner && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background: `radial-gradient(ellipse 80% 65% at 24% 0%, ${barAccent}22 0%, transparent 70%)`,
                        }}
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(0,0,0,0.16) 0%, rgba(6,8,15,0.42) 55%, var(--rx-bg, #06080f) 100%)',
                      }}
                    />

                    {/* Top-Right Compact Frosted-Glass Edit / Sign-In Pill */}
                    <div className="absolute top-3 right-3 sm:right-6 lg:right-8 z-20">
                      {!user ? (
                        <button
                          type="button"
                          disabled={!authReady}
                          onClick={() =>
                            requestSignIn(
                              'Sign in with Google, Email, or Phone + PIN to sync your account.'
                            )
                          }
                          className="rx-pill-cta min-h-[32px] px-3.5 rounded-full text-xs font-semibold text-white transition-transform active:scale-95 disabled:opacity-60 cursor-pointer"
                        >
                          Sign In
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditingProfile(true)}
                          aria-label="Edit Profile"
                          className="min-h-[32px] px-3 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/15 text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3 h-3 text-slate-200" />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Overlapping Collector Medallion + Centered 3-Line Identity Header */}
                  <div
                    data-testid="profile-identity-card"
                    className="relative z-10 -mt-10 sm:-mt-12 w-full max-w-full min-w-0 box-border overflow-visible"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 overflow-visible">
                      <div className="pl-3 shrink-0 overflow-visible">
                        <CollectorAvatarMedallion
                          avatarUrl={user ? activeAvatarUrl : null}
                          displayName={displayName}
                          sizeClass="w-[74px] h-[74px] sm:w-20 sm:h-20"
                          role={userRole}
                          isOwner={user ? isMonarchAccount : false}
                          isAdmin={user ? isAdmin : false}
                          lifetimeLevel={lifetimeInfo.level}
                          isSignedIn={Boolean(user)}
                          coatKey={profileWaveCoatKey}
                          energyWaveEnabled={Boolean(user) && energyWaveEnabled}
                          waveSize="sm"
                          showEmblemBadge={false}
                          className="overflow-visible"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        {/* Line 1: Display Name + Role Pill + @handle */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                          <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate max-w-full leading-tight">
                            {user ? displayName : 'Guest Mode'}
                          </h2>
                          {user && isSovereignHolder && (
                            <StaffRoleBadge
                              role={isMonarchAccount ? 'monarch' : 'sentinel'}
                              isOwnerFlag={isMonarchAccount}
                              isAdminFlag={isSentinelProfile}
                              size="xs"
                            />
                          )}
                          {currentUserProfile.username && (
                            <span className="text-xs font-mono text-slate-400 truncate max-w-full">
                              @{currentUserProfile.username}
                            </span>
                          )}
                        </div>

                        {/* Line 2: RYX-XXXX · Streak */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-slate-300/90 min-w-0">
                          {user && friendCode && (
                            <button
                              type="button"
                              onClick={() => void handleCopyFriendId()}
                              aria-label={`Copy friend code ${friendCode}`}
                              className="inline-flex items-center gap-1 font-mono font-semibold text-slate-200 hover:text-white transition-colors min-w-0 cursor-pointer"
                            >
                              <span className="truncate">{friendCode}</span>
                              {copiedFriendId ? (
                                <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                              ) : (
                                <Copy className="w-3 h-3 text-slate-400 shrink-0" />
                              )}
                            </button>
                          )}
                          {user && friendCode && (
                            <span aria-hidden="true" className="text-slate-600 select-none">
                              ·
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-semibold text-orange-200/95 tabular-nums shrink-0">
                            <Flame className="w-3 h-3 text-orange-400 shrink-0" />
                            <span>{xpStats.dailyStreak}d streak</span>
                          </span>
                        </div>

                        {/* Line 3: Rank Badges */}
                        {(myDisplayedTop5Badges.length > 0 || myGlobalTop5Badges.length > 0) && (
                          <div className="flex flex-wrap items-center gap-1 min-w-0 pt-0.5">
                            {myDisplayedTop5Badges.map((badge) => (
                              <button
                                key={badge.category}
                                type="button"
                                onClick={() => {
                                  setEditProfileFocus('badges');
                                  setEditingProfile(true);
                                }}
                                aria-label={`Edit displayed badges (${badge.label})`}
                                className="inline-flex rounded-full transition-opacity hover:opacity-90 active:scale-95 cursor-pointer"
                              >
                                <Top5GlobalBadgePill
                                  rank={badge.rank}
                                  label={badge.label}
                                  size="xs"
                                />
                              </button>
                            ))}
                            {myGlobalTop5Badges.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditProfileFocus('badges');
                                  setEditingProfile(true);
                                }}
                                aria-label="Choose displayed badges"
                                title="Choose displayed badges"
                                className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {(currentUserProfile.mood || !user) && (
                      <p className="mt-3 text-xs text-slate-300/80 leading-relaxed line-clamp-2">
                        {user
                          ? currentUserProfile.mood
                          : 'Sign in with Google, Email, or Phone + PIN to sync watchlists & progress.'}
                      </p>
                    )}
                  </div>
                </div>

                {/* Dynamically Tinted Level & XP Card matching Current Named Level Glow */}
                <div
                  data-testid="profile-rank-card"
                  className="relative w-full max-w-full min-w-0 box-border rounded-2xl p-4 space-y-3 overflow-visible"
                  style={{
                    background: `radial-gradient(ellipse 85% 115% at 14% 18%, ${levelEmblemMeta.surfaceTintRgba} 0%, rgba(11, 15, 26, 0.88) 72%)`,
                    border: `1px solid ${levelEmblemMeta.rimRgba}`,
                    boxShadow: `0 14px 34px -20px ${levelEmblemMeta.glowRgba}`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setRanksGuideOpen(true)}
                    aria-label={`Level ${lifetimeInfo.level} ${levelTitleMeta.title}. Open Levels & XP Guide`}
                    className="group w-full max-w-full min-w-0 overflow-visible box-border text-left space-y-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-xl"
                  >
                    <div className="flex items-center justify-between gap-2.5 w-full max-w-full min-w-0 overflow-visible box-border">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-visible">
                        <div className="relative shrink-0 flex items-center justify-center p-1 overflow-visible">
                          <CollectorEmblem
                            emblemKey={levelEmblemKey}
                            sizePx={46}
                            showAmbientGlow
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
                            <span
                              className={`font-display text-[15px] sm:text-base font-extrabold tracking-wider uppercase leading-tight truncate max-w-full bg-gradient-to-r ${levelEmblemMeta.titleGradientClass} bg-clip-text text-transparent`}
                            >
                              {displayLevelTitle}
                            </span>
                            <span
                              className="px-1.5 py-0.5 rounded-md text-[9.5px] font-mono font-bold uppercase tracking-[0.06em] shrink-0 max-w-full truncate"
                              style={{
                                backgroundColor: levelEmblemMeta.surfaceTintRgba,
                                color: levelEmblemMeta.lightHex,
                              }}
                            >
                              LV. {lifetimeInfo.level}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 tabular-nums truncate max-w-full">
                            {effectiveXp.lifetimeXp.toLocaleString()} XP
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 min-w-0">
                        <div className="inline-flex items-center justify-end gap-0.5 text-sm font-bold text-white tabular-nums">
                          <span>LV. {lifetimeInfo.level + 1}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                        </div>
                      </div>
                    </div>

                    <div className="relative h-1.5 w-full rounded-full bg-white/[0.08] flex items-center overflow-visible">
                      <div
                        className="relative h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progressPct}%`,
                          background: barGradient,
                          boxShadow: `0 0 12px ${levelEmblemMeta.glowRgba}`,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full z-20 pointer-events-none transition-all duration-300"
                        style={{
                          left: `calc(${tipLeftPct}% - 4px)`,
                          background: `radial-gradient(circle, #FFFFFF 0%, ${barSecondary} 60%, ${barAccent} 100%)`,
                          boxShadow: `0 0 6px #FFFFFF, 0 0 10px ${barAccent}`,
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 w-full max-w-full min-w-0 box-border text-[11px] font-mono text-slate-400 tabular-nums">
                      <span className="min-w-0 truncate">
                        {nextLevelTitleMeta
                          ? `Next: Lv. ${nextLevelTitleMeta.minLevel} ${nextLevelTitleMeta.title}`
                          : 'Max: Transcended'}
                      </span>
                      <span className="font-semibold text-slate-200 min-w-0 break-words text-right">
                        {xpToNextLevel.toLocaleString()} XP to Lv.{lifetimeInfo.level + 1}
                      </span>
                    </div>
                  </button>

                  {/* 2 Balanced Footer Pill Buttons */}
                  <div
                    data-testid="collector-pass-footer"
                    className="w-full max-w-full min-w-0 box-border grid grid-cols-2 gap-2.5 pt-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setRanksGuideOpen(true)}
                      className="min-w-0 py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">Levels &amp; XP Guide</span>
                    </button>
                    <button
                      type="button"
                      disabled={sharingRankCard}
                      onClick={() => void handleShareRankCard()}
                      className="min-w-0 py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {sharingRankCard ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--rx-accent-bright)] shrink-0" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                      )}
                      <span className="truncate">
                        {sharingRankCard ? 'Rendering...' : 'Share Level Card'}
                      </span>
                    </button>
                  </div>
                </div>
              </section>
            );
          })()}

          {profileMsg && (
            <p
              className={`text-xs flex items-center gap-1.5 px-1 ${
                profileMsg.ok ? 'text-emerald-400' : 'text-[var(--rx-secondary-text)]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{profileMsg.text}</span>
            </p>
          )}

          {/* Slim Hairline-Separated Ryu Companion Row */}
          {(() => {
            const ryuEnabled = preferences.ryuCompanionEnabled !== false;
            const ryuEvo = getRyuEvolutionStage(lifetimeInfo.level);
            const ryuDisplayName = (preferences.ryuCompanionName ?? 'Ryu').trim() || 'Ryu';
            const openSanctuary = () => {
              try {
                window.dispatchEvent(new CustomEvent('ryuxy:open-ryu-sanctuary'));
              } catch {
                // ignore
              }
            };
            return (
              <button
                type="button"
                data-testid="quick-row-ryu"
                onClick={openSanctuary}
                aria-label={`Open ${ryuDisplayName} Sanctuary (Stage ${ryuEvo.stage} ${ryuEvo.title})`}
                className="group w-full max-w-full min-w-0 box-border border-y border-white/[0.06] hover:bg-white/[0.02] py-3.5 px-1 flex items-center justify-between gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-xl bg-[var(--rx-accent)]/12 flex items-center justify-center shrink-0 overflow-hidden">
                    <RyuSpiritAvatar
                      pose="idle_happy"
                      stage={ryuEvo.stage}
                      size={28}
                      showParticles={false}
                      disableMotion
                    />
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[13px] font-semibold text-white truncate">
                      {ryuDisplayName} · Stage {ryuEvo.stage} {ryuEvo.title}
                    </span>
                    {!ryuEnabled && (
                      <span className="px-1.5 py-0.5 rounded-md bg-white/[0.06] text-[10px] font-mono text-slate-400 shrink-0">
                        Off
                      </span>
                    )}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--rx-accent-text)] group-hover:text-white transition-colors shrink-0 whitespace-nowrap">
                  <span>Sanctuary</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                </span>
              </button>
            );
          })()}

          {/* Refined Dark Obsidian-Crimson-Violet Wrapped Hero Card */}
          {(() => {
            const activeWrapped =
              wrappedPeriod === 'all_time'
                ? allTimeWrappedStats
                : wrappedPeriod === 'yearly'
                ? yearlyWrappedStats
                : monthlyWrappedStats;
            return (
              <section className="rx-keep-white w-full max-w-full bg-gradient-to-br from-[#1d0b19] via-[#0B0F1A] to-[#170c22] border border-rose-500/25 rounded-2xl shadow-[0_14px_34px_-16px_rgba(225,29,72,0.22),0_0_26px_-12px_rgba(168,85,247,0.18)] p-4 space-y-3.5 relative overflow-hidden min-w-0 box-border">
                {/* Subtle crimson-to-violet top hairline sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgba(251,113,133,0.5)_35%,rgba(192,132,252,0.45)_65%,transparent)]"
                />

                {/* Top Header Row: Glowing Gold Sparkle + Wrapped Title + Translucent Gold-Bordered Ryuxy Wrapped Pill */}
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-start gap-2 min-w-0">
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]" />
                    <div className="min-w-0">
                      <h3 className="font-display text-[13px] sm:text-[15px] font-bold text-white whitespace-nowrap leading-snug">
                        {activeWrapped.monthLabel} Wrapped
                      </h3>
                      <p className="text-[10.5px] text-slate-400 leading-snug mt-0.5">
                        Your monthly pace, top genre, and longest active streak
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWrappedOpen(true)}
                    className="min-h-[32px] px-2.5 sm:px-3 rounded-full bg-[#120e1a]/85 hover:bg-amber-500/15 border border-amber-400/45 shadow-[0_0_16px_-4px_rgba(245,158,11,0.4)] text-[10.5px] sm:text-[11px] font-bold text-amber-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                    <span>Ryuxy Wrapped</span>
                  </button>
                </div>

                {/* Period Switcher: Monthly / Yearly / All-Time */}
                <div className="grid grid-cols-3 h-[32px] items-center rounded-xl bg-black/40 border border-white/[0.07] p-0.5 text-[11px] font-semibold w-full sm:w-fit">
                  <button
                    type="button"
                    onClick={() => setWrappedPeriod('monthly')}
                    className={`h-full px-3 rounded-lg transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                      wrappedPeriod === 'monthly'
                        ? 'rx-pill-cta text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setWrappedPeriod('yearly')}
                    className={`h-full px-3 rounded-lg transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                      wrappedPeriod === 'yearly'
                        ? 'rx-pill-cta text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Yearly
                  </button>
                  <button
                    type="button"
                    onClick={() => setWrappedPeriod('all_time')}
                    className={`h-full px-3 rounded-lg transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                      wrappedPeriod === 'all_time'
                        ? 'rx-pill-cta text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All-Time
                  </button>
                </div>

                {/* 3 Stat Tiles */}
                <div className="grid grid-cols-3 gap-2 tabular-nums">
                  <div className="rounded-xl bg-black/35 border border-white/[0.07] px-2.5 py-2.5 text-center">
                    <div className="font-mono text-lg sm:text-xl font-extrabold text-white leading-tight">
                      {activeWrapped.titlesCompleted.toLocaleString()}
                    </div>
                    <div className="text-[10.5px] font-medium text-slate-400 mt-0.5">
                      Titles Completed
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/[0.07] px-2.5 py-2.5 text-center">
                    <div className="font-mono text-lg sm:text-xl font-extrabold text-white leading-tight">
                      {activeWrapped.episodesLogged.toLocaleString()}
                    </div>
                    <div className="text-[10.5px] font-medium text-slate-400 mt-0.5">
                      Episodes Logged
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/35 border border-white/[0.07] px-2.5 py-2.5 text-center">
                    <div className="font-mono text-lg sm:text-xl font-extrabold text-rose-400 leading-tight">
                      {activeWrapped.chaptersLogged.toLocaleString()}
                    </div>
                    <div className="text-[10.5px] font-medium text-slate-400 mt-0.5">
                      Chapters Read
                    </div>
                  </div>
                </div>

                {/* Footer Row: Top Genre · Active Streak + Analytics & Details Pill */}
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.08] min-w-0">
                  <div className="flex flex-col min-w-0">
                    <span className="text-[9.5px] font-mono uppercase tracking-[0.12em] text-slate-400 font-semibold truncate">
                      Top Genre · Active Streak
                    </span>
                    <span className="text-[11.5px] font-semibold text-amber-200 truncate tabular-nums">
                      {activeWrapped.topGenre} · {activeWrapped.streak}d streak
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="open-taste-analytics-btn"
                    onClick={() => setAnalyticsPageOpen(true)}
                    className="inline-flex items-center gap-1 min-h-[32px] px-2.5 sm:px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-semibold text-white transition-colors shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>Analytics &amp; Details</span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  </button>
                </div>
              </section>
            );
          })()}

          <div className="pt-3 border-t border-white/[0.06] space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 px-1">
              App &amp; Community
            </div>

            <div className="divide-y divide-white/[0.06]">
              {/* Native App Experience (Web/PWA only; hidden when running inside native Capacitor APK/IPA) */}
              {!Capacitor.isNativePlatform() && (
                <section className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[var(--rx-accent-soft)] flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0">
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <h2 className="font-display text-sm font-semibold text-white">
                        Ryuxy Native App Experience
                      </h2>
                      <p className="text-[11.5px] text-slate-400 leading-relaxed">
                        Install Ryuxy to your home screen for standalone app launch, 3 Android widgets, and offline caching.
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <PWAInstallButton compact />
                  </div>
                </section>
              )}

              {/* Clean Ryuxy Feature Handbook Row */}
              <section className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/[0.05] flex items-center justify-center text-slate-200 shrink-0">
                    <BookOpenCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-semibold text-white truncate">
                      Ryuxy App Guide · {APP_GUIDE_FEATURES.length} Features
                    </h2>
                    <p className="text-[11px] text-slate-400 truncate">
                      Shortcuts, lists, sync &amp; tools handbook
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFullGuideOpen(true)}
                  className="min-h-[36px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <span>Open Guide</span>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                </button>
              </section>

              {/* Single Clean 4-Column Centered Icon-Over-Label Community & Help Row */}
              <div
                aria-label="Community and Support"
                className="pt-3 pb-1 grid grid-cols-4 gap-2"
              >
                {communityLinks.instagram && (
                  <button
                    type="button"
                    onClick={() => void openExternalReaderUrl(communityLinks.instagram)}
                    className="py-2.5 px-1.5 rounded-xl hover:bg-white/[0.05] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer min-w-0 text-center"
                  >
                    <span className="w-9 h-9 rounded-xl bg-pink-500/12 flex items-center justify-center shrink-0">
                      <Camera className="w-4 h-4 text-pink-300" />
                    </span>
                    <span className="text-[11px] font-semibold text-slate-200 truncate max-w-full">
                      Instagram
                    </span>
                  </button>
                )}
                {communityLinks.discord && (
                  <button
                    type="button"
                    onClick={() => void openExternalReaderUrl(communityLinks.discord)}
                    className="py-2.5 px-1.5 rounded-xl hover:bg-white/[0.05] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer min-w-0 text-center"
                  >
                    <span className="w-9 h-9 rounded-xl bg-indigo-500/12 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4 text-indigo-300" />
                    </span>
                    <span className="text-[11px] font-semibold text-slate-200 truncate max-w-full">
                      Discord
                    </span>
                  </button>
                )}
                {communityLinks.telegram && (
                  <button
                    type="button"
                    onClick={() => void openExternalReaderUrl(communityLinks.telegram)}
                    className="py-2.5 px-1.5 rounded-xl hover:bg-white/[0.05] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer min-w-0 text-center"
                  >
                    <span className="w-9 h-9 rounded-xl bg-sky-500/12 flex items-center justify-center shrink-0">
                      <Send className="w-4 h-4 text-sky-300" />
                    </span>
                    <span className="text-[11px] font-semibold text-slate-200 truncate max-w-full">
                      Telegram
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setHelpFeedbackNotice(null);
                    setHelpModalOpen(true);
                  }}
                  className="py-2.5 px-1.5 rounded-xl hover:bg-white/[0.05] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer min-w-0 text-center"
                >
                  <span className="w-9 h-9 rounded-xl bg-amber-500/12 flex items-center justify-center shrink-0">
                    <HelpCircle className="w-4 h-4 text-amber-300" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-200 truncate max-w-full">
                    Help
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.06] space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 px-1 pb-1">
              Account &amp; Security
            </div>

          {/* Account Linking — Clean Hairline Expandable Row */}
          {user && (() => {
            const linkedSummaryParts: string[] = [];
            if (linkedProviderStatus.googleConnected) linkedSummaryParts.push('Google');
            if (linkedProviderStatus.phonePinLinked) linkedSummaryParts.push('Mobile + PIN');
            if (linkedProviderStatus.emailPasswordLinked) linkedSummaryParts.push('Email');
            const linkedPreview =
              linkedSummaryParts.length > 0 ? linkedSummaryParts.join(' · ') : 'Not Linked';
            return (
              <section className="overflow-hidden">
                <button
                  type="button"
                  aria-expanded={signInMethodsExpanded}
                  onClick={() => setSignInMethodsExpanded((v) => !v)}
                  className="w-full min-h-[52px] py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] rounded-xl px-1 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <Link2 className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold text-white truncate">
                      Linked Sign-In Methods
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 max-w-[48%]">
                    <span className="text-[11px] font-medium text-emerald-300/90 truncate">
                      {linkedPreview}
                    </span>
                    {signInMethodsExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </div>
                </button>

                {signInMethodsExpanded && (
                  <div className="pb-4 pt-3 space-y-4 border-t border-white/[0.06]">

              {linkedProviderStatus.phonePinLinked && (
                <div className="rounded-xl bg-[var(--rx-bg)]/75 border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Phone className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Mobile + 6-Digit PIN Active</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Your mobile number is hidden from your profile and never shown publicly.
                    </p>
                  </div>
                  {!confirmUnlinkPhone ? (
                    <button
                      type="button"
                      onClick={() => setConfirmUnlinkPhone(true)}
                      disabled={
                        unlinkingPhone ||
                        (!linkedProviderStatus.googleConnected &&
                          !linkedProviderStatus.emailPasswordLinked)
                      }
                      title={
                        !linkedProviderStatus.googleConnected &&
                        !linkedProviderStatus.emailPasswordLinked
                          ? 'Link Google or Email & Password first before unlinking Mobile + PIN'
                          : 'Unlink Mobile + PIN from this account'
                      }
                      className="min-h-[38px] px-3.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-semibold text-rose-200 disabled:opacity-45 shrink-0"
                    >
                      Unlink Mobile + PIN
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleUnlinkPhonePin()}
                        disabled={unlinkingPhone}
                        className="min-h-[36px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {unlinkingPhone && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Confirm Unlink</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmUnlinkPhone(false)}
                        disabled={unlinkingPhone}
                        className="min-h-[36px] px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-semibold text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {!linkedProviderStatus.emailPasswordLinked && (
                  <form
                    onSubmit={(e) => void handleLinkEmail(e)}
                    className="rounded-xl bg-[var(--rx-bg)]/75 border border-white/10 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Mail className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                      <span>Link Email &amp; Password</span>
                    </div>
                    {linkedProviderStatus.phonePinLinked ? (
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Mobile + PIN is currently using your backup password slot. Unlink Mobile + PIN above if you prefer Email &amp; Password sign-in.
                      </p>
                    ) : (
                      <>
                        <input
                          type="email"
                          value={linkEmail}
                          onChange={(e) => setLinkEmail(e.target.value)}
                          placeholder="you@example.com"
                          required
                          className="w-full min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                        />
                        <input
                          type="password"
                          value={linkPassword}
                          onChange={(e) => setLinkPassword(e.target.value)}
                          placeholder="New password (6+ chars)"
                          minLength={6}
                          required
                          className="w-full min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                        />
                        <button
                          type="submit"
                          disabled={linkingEmail}
                          className="w-full min-h-[38px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {linkingEmail ? 'Linking...' : 'Link Email'}
                        </button>
                      </>
                    )}
                  </form>
                )}

                {!linkedProviderStatus.phonePinLinked && (
                  <form
                    onSubmit={(e) => void handleLinkPhonePin(e)}
                    className="rounded-xl bg-[var(--rx-bg)]/75 border border-white/10 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Phone className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                      <span>Link Mobile + 6-Digit PIN</span>
                    </div>
                    {linkedProviderStatus.emailPasswordLinked ? (
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Email &amp; Password is already linked as your password-based login method on this UID.
                      </p>
                    ) : (
                      <>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={linkCountryCode}
                            onChange={(e) => setLinkCountryCode(e.target.value)}
                            placeholder="+91"
                            maxLength={5}
                            required
                            aria-label="Country code"
                            className="w-20 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-2.5 text-xs font-mono text-white text-center focus:outline-none focus:border-[var(--rx-accent)]"
                          />
                          <input
                            type="tel"
                            value={linkPhone}
                            onChange={(e) => setLinkPhone(e.target.value)}
                            placeholder="9876543210"
                            required
                            className="flex-1 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white focus:outline-none focus:border-[var(--rx-accent)]"
                          />
                        </div>
                        <input
                          type="password"
                          inputMode="numeric"
                          value={linkPhonePin}
                          onChange={(e) => setLinkPhonePin(e.target.value)}
                          placeholder="Choose 6-digit PIN"
                          minLength={6}
                          required
                          className="w-full min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white focus:outline-none focus:border-[var(--rx-accent)]"
                        />
                        <button
                          type="submit"
                          disabled={linkingPhone}
                          className="w-full min-h-[38px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {linkingPhone ? 'Linking...' : 'Link Mobile + PIN'}
                        </button>
                      </>
                    )}
                  </form>
                )}
              </div>

                  {linkStatusMsg && (
                    <p
                      className={`text-xs flex items-center gap-1.5 ${
                        linkStatusMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {linkStatusMsg.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{linkStatusMsg.text}</span>
                    </p>
                  )}
                  </div>
                )}
              </section>
            );
          })()}

          {/* Security, Airing Alerts & Backup — Single-Line Expandable Row */}
          {(() => {
            const secParts = [
              appLockEnabled ? 'Lock On' : 'App Lock',
              preferences.airingAlertsEnabled ? 'Alerts On' : 'Alerts',
              'Backup',
            ];
            return (
              <section className="border-t border-white/[0.06] overflow-hidden">
                <button
                  type="button"
                  aria-expanded={securitySectionExpanded}
                  onClick={() => setSecuritySectionExpanded((v) => !v)}
                  className="w-full min-h-[52px] px-1 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] rounded-xl transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <Lock className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold text-white truncate">
                      Security, Airing Alerts &amp; Backup
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 max-w-[48%]">
                    <span className="text-[11px] font-medium text-slate-400 truncate">
                      {secParts.join(' · ')}
                    </span>
                    {securitySectionExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </div>
                </button>

                {securitySectionExpanded && (
                  <div className="pb-4 pt-3 space-y-3 border-t border-white/[0.06]">
              {/* Flattened Security & Airing Alert Rows */}
              <div className="rounded-2xl bg-white/[0.025] divide-y divide-white/[0.06] overflow-hidden">
                {/* App Lock on Startup Toggle */}
                <div className="px-3.5 py-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <Shield className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-semibold text-white">App Lock on Startup</div>
                        <p className="text-xs text-slate-400">
                          Require a 6-digit PIN before opening your Ryuxy vault.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={appLockEnabled}
                      aria-label="Toggle App Lock on Startup"
                      onClick={() => void handleToggleAppLock()}
                      className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                        appLockEnabled ? 'bg-emerald-500' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                          appLockEnabled ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {appLockSetupOpen && !appLockEnabled && (
                    <form
                      onSubmit={(e) => void handleSaveAppLockPin(e)}
                      className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]"
                    >
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={appLockPinDraft}
                        onChange={(e) => setAppLockPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Set 6-digit App Lock PIN"
                        required
                        className="flex-1 min-w-[180px] min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white focus:outline-none focus:border-[var(--rx-accent)]"
                      />
                      <button
                        type="submit"
                        className="rx-pill-cta min-h-[38px] px-4 rounded-xl text-xs font-semibold text-white"
                      >
                        Enable Lock
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAppLockSetupOpen(false);
                          setAppLockPinDraft('');
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-white/8 text-xs text-slate-300"
                      >
                        Cancel
                      </button>
                    </form>
                  )}
                </div>

                {/* Airing Episode Alerts Toggle */}
                <div className="px-3.5 py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {preferences.airingAlertsEnabled ? (
                        <BellRing className="w-5 h-5 text-[var(--rx-secondary)] shrink-0 mt-0.5" />
                      ) : (
                        <Bell className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="text-sm font-semibold text-white">Airing Episode Alerts</div>
                        <p className="text-xs text-slate-400">
                          Get local notifications when a new episode drops for shows you are watching.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(preferences.airingAlertsEnabled)}
                      aria-label="Toggle Airing Episode Alerts"
                      onClick={() => void handleToggleAiringAlerts()}
                      className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                        preferences.airingAlertsEnabled ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                          preferences.airingAlertsEnabled ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                  {alertsStatusMsg && (
                    <p className="text-[11px] text-emerald-300 pl-8">{alertsStatusMsg}</p>
                  )}
                </div>
              </div>

              {/* Security Credential Actions + Balanced 2-Column Import/Export Row */}
              {user &&
                (linkedProviderStatus.phonePinLinked ||
                  linkedProviderStatus.emailPasswordLinked) && (
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {linkedProviderStatus.phonePinLinked && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowChangePinForm((v) => !v);
                          setShowChangePasswordForm(false);
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
                        <span>Change 6-Digit PIN</span>
                      </button>
                    )}

                    {linkedProviderStatus.emailPasswordLinked && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowChangePasswordForm((v) => !v);
                          setShowChangePinForm(false);
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                        <span>Change Password</span>
                      </button>
                    )}
                  </div>
                )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setImporterOpen(true)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <FileCode2 className="w-4 h-4 text-[var(--rx-accent-bright)] shrink-0" />
                  <span className="truncate">Import Watchlist</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  title="Export Watchlist Backup (.json)"
                  aria-label="Export Watchlist Backup (.json)"
                  className="min-h-[42px] px-3.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="truncate">Export Backup</span>
                </button>
              </div>

              {/* Change 6-Digit PIN Form */}
              {showChangePinForm && user && linkedProviderStatus.phonePinLinked && (
                <form
                  onSubmit={(e) => void handleChangePin(e)}
                  className="rounded-xl bg-[var(--rx-bg)]/85 border border-white/10 p-3.5 space-y-2.5"
                >
                  <div className="text-xs font-semibold text-white">Change Mobile + 6-Digit PIN</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pinCountryCode}
                      onChange={(e) => setPinCountryCode(e.target.value)}
                      placeholder="+91"
                      maxLength={5}
                      required
                      aria-label="Country code"
                      className="w-20 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-2 text-xs font-mono text-white text-center"
                    />
                    <input
                      type="tel"
                      value={pinPhone}
                      onChange={(e) => setPinPhone(e.target.value)}
                      placeholder="Registered mobile number"
                      required
                      className="flex-1 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      value={currentPinDraft}
                      onChange={(e) => setCurrentPinDraft(e.target.value)}
                      placeholder="Current 6-digit PIN"
                      required
                      className="min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={newPinDraft}
                      onChange={(e) => setNewPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="New 6-digit PIN"
                      required
                      className="min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowChangePinForm(false)}
                      className="min-h-[36px] px-3 rounded-xl bg-white/5 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingPin}
                      className="rx-pill-cta min-h-[36px] px-4 rounded-xl text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {savingPin ? 'Updating...' : 'Update PIN'}
                    </button>
                  </div>
                </form>
              )}

              {/* Change Password Form */}
              {showChangePasswordForm && user && linkedProviderStatus.emailPasswordLinked && (
                <form
                  onSubmit={(e) => void handleChangePassword(e)}
                  className="rounded-xl bg-[var(--rx-bg)]/85 border border-white/10 p-3.5 space-y-2.5"
                >
                  <div className="text-xs font-semibold text-white">Change Account Password</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      value={currentPasswordDraft}
                      onChange={(e) => setCurrentPasswordDraft(e.target.value)}
                      placeholder="Current password"
                      required
                      className="min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white"
                    />
                    <input
                      type="password"
                      value={newPasswordDraft}
                      onChange={(e) => setNewPasswordDraft(e.target.value)}
                      placeholder="New password (6+ chars)"
                      minLength={6}
                      required
                      className="min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowChangePasswordForm(false)}
                      className="min-h-[36px] px-3 rounded-xl bg-white/5 text-xs text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="rx-pill-cta min-h-[36px] px-4 rounded-xl text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {savingPassword ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>
              )}

              {securityMsg && (
                <p
                  className={`text-xs flex items-center gap-1.5 ${
                    securityMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {securityMsg.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{securityMsg.text}</span>
                </p>
              )}
              {backupMsg && (
                <p
                  className={`text-xs flex items-center gap-1.5 ${
                    backupMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{backupMsg.text}</span>
                </p>
              )}
                </div>
                )}
              </section>
            );
          })()}

          {/* 2 Side-by-Side Session Buttons: Neutral Obsidian Sign Out & Muted-Crimson Delete Account */}
          {user && (
            <div className="pt-3 border-t border-white/[0.06] grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void signOut()}
                className="min-h-[42px] px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                <span>Sign Out</span>
              </button>
              <button
                type="button"
                onClick={openDeleteAccountModal}
                className="min-h-[42px] px-3.5 rounded-xl bg-rose-500/[0.09] hover:bg-rose-500/[0.16] border border-rose-400/25 text-xs font-semibold text-rose-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                <span>Delete Account</span>
              </button>
            </div>
          )}
          </div>
        </div>
      )}

      {/* SECTION 2: THEMES, AMOLED MODE, CUSTOM HEX & PLAYBACK PREFERENCES */}
      {section === 'appearance' && (
        <div className="space-y-6">
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Palette className="w-5 h-5 text-[var(--rx-accent-bright)]" />
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    App Theme, Mode &amp; Typography
                  </h2>
                  <p className="text-xs text-slate-400">
                    Switch Default Dark, AMOLED Black, or Light mode, 8 luxury presets, or custom accents
                  </p>
                </div>
              </div>

              {/* 3-Mode Background Switcher: Single horizontal row */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[var(--rx-bg)] border border-white/10 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => updatePreferences({bgMode: 'slate'})}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap text-center transition-colors ${
                    preferences.bgMode === 'slate'
                      ? 'bg-[var(--rx-accent)] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Default Dark
                </button>
                <button
                  type="button"
                  onClick={() => updatePreferences({bgMode: 'amoled'})}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1 transition-colors ${
                    preferences.bgMode === 'amoled'
                      ? 'bg-black text-white rx-keep-white border border-white/25'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                  <span>AMOLED Black</span>
                </button>
                <button
                  type="button"
                  onClick={() => updatePreferences({bgMode: 'light'})}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1 transition-colors ${
                    preferences.bgMode === 'light'
                      ? 'bg-[var(--rx-accent)] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                  <span>Light / White</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {THEME_OPTIONS.map((t) => {
                const active = preferences.theme === t.id;
                const isObsidian = t.id === 'obsidian-noir';
                const hasLightFillAccent =
                  t.id === 'obsidian-noir' || t.id === 'gear_5_dawn' || t.id === 'sun_breathing';
                const tileVars = {
                  '--tile-bg': t.bgHex,
                  '--tile-surface': t.surfaceHex,
                  '--tile-accent': t.accentHex,
                  '--tile-secondary': t.secondaryHex,
                } as React.CSSProperties;

                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updatePreferences({theme: t.id})}
                    style={tileVars}
                    className={`rx-theme-tile rx-keep-white rounded-2xl px-3.5 py-3 text-left flex items-center justify-between gap-3 cursor-pointer ${
                      active ? 'rx-theme-tile-active' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-display text-[13px] sm:text-sm font-bold text-white whitespace-nowrap">
                          {t.name}
                        </span>
                        {isObsidian && (
                          <>
                            <span aria-hidden="true" className="text-[11px] text-[#94a3b8]">
                              ·
                            </span>
                            <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-[#cbd5e1] shrink-0">
                              OLED
                            </span>
                          </>
                        )}
                      </div>
                      <div className="text-[11px] leading-snug text-[#cbd5e1]/80 whitespace-nowrap overflow-hidden text-ellipsis">
                        {t.subtitle}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {/* Mini Surface + Jewel Pill/Bar Swatch Preview */}
                      <div
                        aria-hidden="true"
                        className="w-12 h-8 rounded-lg p-1.5 flex flex-col justify-between border"
                        style={{
                          backgroundColor: t.surfaceHex,
                          borderColor: `${t.accentHex}38`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="h-1.5 w-5 rounded-full"
                            style={{
                              background: `linear-gradient(90deg, ${t.accentHex}, ${t.secondaryHex})`,
                            }}
                          />
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{backgroundColor: t.secondaryHex}}
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="h-1 flex-1 rounded-full bg-white/15" />
                          <span
                            className="h-1 w-2.5 rounded-full"
                            style={{backgroundColor: t.accentHex}}
                          />
                        </div>
                      </div>

                      {/* Crisp Jewel-Tinted Active Indicator */}
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center transition-all shrink-0 ${
                          active
                            ? 'scale-100 opacity-100'
                            : 'scale-90 opacity-40 border border-white/20 bg-white/[0.03]'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: t.accentHex,
                                color:
                                  t.id === 'gear_5_dawn'
                                    ? '#0f172a'
                                    : hasLightFillAccent
                                    ? '#090a0f'
                                    : '#ffffff',
                              }
                            : undefined
                        }
                      >
                        {active && <Check className="w-3 h-3 stroke-[2.75]" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 6-Font Typography Picker */}
            <div className="pt-5 border-t border-white/[0.06] space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Type className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                <span>App Font Family (6 Presets)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FONT_OPTIONS.map((f) => {
                  const active = (preferences.fontFamily || 'montserrat') === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updatePreferences({fontFamily: f.id})}
                      style={{fontFamily: f.stack}}
                      className={`min-h-[42px] px-3 rounded-xl text-xs font-semibold border transition-all flex items-center justify-between gap-2 ${
                        active
                          ? 'rx-pill-cta text-white'
                          : 'bg-[var(--rx-surface)] border-white/10 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <span className="truncate">{f.label}</span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Display Scale / Screen Size */}
            <div className="pt-5 border-t border-white/[0.06] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Smartphone className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <span>Display Scale / Screen Size</span>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  {DISPLAY_SCALE_OPTIONS.find(
                    (o) => o.id === normalizeDisplayScale(preferences.displayScale)
                  )?.percentLabel ?? '100%'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Scale text, cards, and spacing across the app to match your screen size.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DISPLAY_SCALE_OPTIONS.map((opt) => {
                  const active = normalizeDisplayScale(preferences.displayScale) === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePreferences({displayScale: opt.id})}
                      className={`min-h-[54px] px-3 py-2 rounded-xl text-left transition-all flex flex-col justify-between gap-0.5 border ${
                        active
                          ? 'rx-pill-cta text-white border-transparent'
                          : 'bg-[var(--rx-surface)] border-white/10 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 w-full">
                        <span className="text-xs font-bold">{opt.label}</span>
                        <span
                          className={`text-[11px] font-semibold tabular-nums ${
                            active ? 'text-white/90' : 'text-slate-400'
                          }`}
                        >
                          {opt.percentLabel}
                        </span>
                      </div>
                      <div
                        className={`text-[10px] truncate ${
                          active ? 'text-white/80' : 'text-slate-400'
                        }`}
                      >
                        {opt.hint} · {opt.fontSizePx}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nav Bar & Avatar Energy-Wave Outline */}
            <div className="pt-5 border-t border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <Crown className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">
                      Energy-Wave Outline &amp; Avatar Aura ({energyWaveEnabled ? 'ON' : 'OFF'})
                    </div>
                    <p className="text-xs text-slate-400">
                      Animated energy-wave rim around the bottom navigation bar and profile avatars. Turn off to reduce battery usage.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Toggle Energy-Wave Outline and Avatar Aura"
                  aria-checked={energyWaveEnabled}
                  onClick={() => updatePreferences({navCoatEnabled: !energyWaveEnabled})}
                  className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                    energyWaveEnabled ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      energyWaveEnabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {energyWaveEnabled && (() => {
                const isStaffAuraHolder =
                  staffAuraEligibility.isMonarch || staffAuraEligibility.isSentinel;
                const currentLevelEmblem = getCollectorEmblemForLevel(lifetimeInfo.level);
                const roleAuraLabel = staffAuraEligibility.isMonarch
                  ? 'Monarch · Gold & Ruby'
                  : 'Sentinel · Sapphire';
                const levelAuraLabel = `${currentLevelEmblem.title} · ${currentLevelEmblem.materialName}`;

                return (
                  <div className="pt-2 space-y-3 pl-8">
                    {isStaffAuraHolder && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-200">
                            Wave Style
                          </span>
                          <span className="text-[11px] text-slate-400 truncate">
                            {activeWaveStyle === 'role' ? roleAuraLabel : levelAuraLabel}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04]">
                          <button
                            type="button"
                            aria-pressed={activeWaveStyle === 'role'}
                            onClick={() => updatePreferences({navWaveStyle: 'role'})}
                            className={`px-3 py-2 rounded-lg text-left transition-all cursor-pointer ${
                              activeWaveStyle === 'role'
                                ? 'rx-pill-cta text-white'
                                : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                            }`}
                          >
                            <div className="text-xs font-bold leading-tight">Role Aura</div>
                            <div
                              className={`text-[10px] truncate mt-0.5 ${
                                activeWaveStyle === 'role' ? 'text-white/80' : 'text-slate-400'
                              }`}
                            >
                              {roleAuraLabel}
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-pressed={activeWaveStyle === 'level'}
                            onClick={() => updatePreferences({navWaveStyle: 'level'})}
                            className={`px-3 py-2 rounded-lg text-left transition-all cursor-pointer ${
                              activeWaveStyle === 'level'
                                ? 'rx-pill-cta text-white'
                                : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                            }`}
                          >
                            <div className="text-xs font-bold leading-tight">Level Aura</div>
                            <div
                              className={`text-[10px] truncate mt-0.5 ${
                                activeWaveStyle === 'level' ? 'text-white/80' : 'text-slate-400'
                              }`}
                            >
                              {levelAuraLabel}
                            </div>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200">
                          Wave Quality
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {activeWaveQuality === 'ultra' ? '60fps · High Quality' : '30fps · Battery-friendly'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04]">
                        <button
                          type="button"
                          aria-pressed={activeWaveQuality === 'balanced'}
                          onClick={() => updatePreferences({navWaveQuality: 'balanced'})}
                          className={`px-3 py-2 rounded-lg text-left transition-all cursor-pointer ${
                            activeWaveQuality === 'balanced'
                              ? 'rx-pill-cta text-white'
                              : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight">Balanced</div>
                          <div
                            className={`text-[10px] truncate mt-0.5 ${
                              activeWaveQuality === 'balanced' ? 'text-white/80' : 'text-slate-400'
                            }`}
                          >
                            30fps · Battery-friendly
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-pressed={activeWaveQuality === 'ultra'}
                          onClick={() => updatePreferences({navWaveQuality: 'ultra'})}
                          className={`px-3 py-2 rounded-lg text-left transition-all cursor-pointer ${
                            activeWaveQuality === 'ultra'
                              ? 'rx-pill-cta text-white'
                              : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight">Ultra</div>
                          <div
                            className={`text-[10px] truncate mt-0.5 ${
                              activeWaveQuality === 'ultra' ? 'text-white/80' : 'text-slate-400'
                            }`}
                          >
                            60fps · Richer glow
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* App Icon Studio (Single-Row Trigger + Modal Picker) */}
            {(() => {
              const activeAppIcon = normalizeAppIconVariant(preferences.androidAppIcon);
              const activeSeasonCode = getCurrentAndNextSeason().current.season;
              const visibleVariants = getVisibleAppIconVariants({
                activeSeason: activeSeasonCode,
                lifetimeLevel: lifetimeInfo.level,
                isMonarch: staffAuraEligibility.isMonarch,
                isSentinel: staffAuraEligibility.isSentinel,
              });
              const officialVariant =
                visibleVariants.find((v) => v.category === 'base') ||
                ANDROID_APP_ICON_VARIANTS[0];
              const customVariants = visibleVariants.filter(
                (v) => v.category !== 'base'
              );
              const activeVariant =
                ANDROID_APP_ICON_VARIANTS.find((v) => v.id === activeAppIcon) ||
                officialVariant;
              const previewVariantEntry =
                customVariants.find((v) => v.id === previewAppIcon) ||
                customVariants.find((v) => v.id === activeAppIcon) ||
                customVariants[0] ||
                null;
              const applyIconSelection = (variantId: AndroidAppIconVariant) => {
                const availability = visibleVariants.find((v) => v.id === variantId)?.availability;
                if (!availability?.unlocked) return;
                setPreviewAppIcon(variantId);
                setIconReplayKey((k) => k + 1);
                setSwitchingAppIcon(variantId);
                setIconStudioMsg(null);
                updatePreferences({androidAppIcon: variantId});
                void applyAndroidAppIcon(variantId)
                  .then((res) => {
                    setIconStudioMsg({ok: res.ok, text: res.message});
                  })
                  .finally(() => setSwitchingAppIcon(null));
              };
              const isOfficialActive = activeAppIcon === officialVariant.id;

              return (
                <>
                  <div className="pt-5 border-t border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => {
                        const defaultSeasonPreview =
                          customVariants.find((v) => v.availability.unlocked)?.id ??
                          customVariants[0]?.id ??
                          'sakura';
                        setPreviewAppIcon(
                          activeAppIcon === 'default' ? defaultSeasonPreview : activeAppIcon
                        );
                        setIconReplayKey((k) => k + 1);
                        setAppIconModalOpen(true);
                      }}
                      className="w-full rounded-2xl bg-[#0D101B] hover:bg-[#121624] border border-white/10 hover:border-white/20 p-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <LauncherMonogramIcon
                          variantId={activeVariant.id}
                          sizePx={44}
                          roundedClass="rounded-[12px]"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white truncate">
                              App Icon Studio
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white/8 border border-white/10 text-[9px] font-mono uppercase tracking-wider text-slate-300 shrink-0">
                              {isNativeAndroid ? 'Live' : 'APK'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 truncate">
                            Active: <span className="text-slate-200 font-medium">{activeVariant.label}</span> ({activeVariant.subtitle})
                          </p>
                        </div>
                      </div>

                      <span className="min-h-[34px] px-3 rounded-xl bg-white/8 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                        <span>Customize</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                      </span>
                    </button>
                  </div>

                  {appIconModalOpen &&
                    typeof document !== 'undefined' &&
                    createPortal(
                      <div
                        className="fixed inset-0 z-[105] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
                        role="dialog"
                        aria-modal="true"
                        aria-label="App Icon Studio"
                        onClick={(e) => {
                          if (e.target === e.currentTarget) setAppIconModalOpen(false);
                        }}
                      >
                        <div className="w-full sm:max-w-2xl max-h-[88dvh] rounded-t-3xl sm:rounded-3xl bg-[#090B12] border border-white/15 flex flex-col overflow-hidden">
                          <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 bg-[#0D101B] shrink-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Smartphone className="w-4 h-4 text-amber-300 shrink-0" />
                              <div className="min-w-0">
                                <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                                  App Icon Studio
                                </h3>
                                <p className="text-[11px] text-slate-400 truncate">
                                  {isNativeAndroid
                                    ? 'Android launcher swaps icons live'
                                    : 'Saved for Android APK launcher'}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setAppIconModalOpen(false)}
                              aria-label="Close App Icon Studio"
                              className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                            {/* Two-Mode Switcher: Official Icon | Custom Icons */}
                            <div
                              role="tablist"
                              aria-label="App Icon Studio Modes"
                              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/50 border border-white/10"
                            >
                              <button
                                type="button"
                                role="tab"
                                aria-selected={appIconStudioTab === 'official'}
                                onClick={() => {
                                  setAppIconStudioTab('official');
                                  setIconReplayKey((k) => k + 1);
                                }}
                                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                  appIconStudioTab === 'official'
                                    ? 'bg-[var(--rx-accent-soft)] text-white border border-[var(--rx-accent)]/45'
                                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                                }`}
                              >
                                Official Icon
                              </button>
                              <button
                                type="button"
                                role="tab"
                                aria-selected={appIconStudioTab === 'custom'}
                                onClick={() => {
                                  setAppIconStudioTab('custom');
                                  setIconReplayKey((k) => k + 1);
                                }}
                                className={`min-h-[40px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                                  appIconStudioTab === 'custom'
                                    ? 'bg-[var(--rx-accent-soft)] text-white border border-[var(--rx-accent)]/45'
                                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                                }`}
                              >
                                Seasonal Editions ({customVariants.length})
                              </button>
                            </div>

                            {appIconStudioTab === 'official' ? (
                              <div
                                className={`rounded-2xl p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                                  isOfficialActive
                                    ? 'border-[var(--rx-accent)]/45 bg-[var(--rx-accent-soft)]/30'
                                    : 'border-white/10 bg-[#0D101B]'
                                }`}
                              >
                                <div className="flex items-center gap-4 min-w-0">
                                  <div className="relative shrink-0">
                                    <IconAssemblyStage
                                      variantId={officialVariant.id}
                                      sizePx={76}
                                      playKey={iconReplayKey}
                                      reducedMotion={preferences.dataSaver}
                                    />
                                    {switchingAppIcon === officialVariant.id && (
                                      <span className="absolute inset-0 z-20 flex items-center justify-center">
                                        <Loader2 className="w-5 h-5 animate-spin text-white" />
                                      </span>
                                    )}
                                  </div>

                                  <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-sm font-bold text-white">
                                        {officialVariant.label}
                                      </span>
                                      <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--rx-accent-bright)]">
                                        Permanent Official Default
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-300 leading-relaxed">
                                      {officialVariant.subtitle} — Signature crimson-cyan anime-eye &amp; upward-arrow emblem on deep obsidian.
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setIconReplayKey((k) => k + 1)}
                                    className="min-h-[44px] px-3.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Replay</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isOfficialActive || switchingAppIcon !== null}
                                    onClick={() => applyIconSelection(officialVariant.id)}
                                    className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                      isOfficialActive
                                        ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 cursor-default'
                                        : 'bg-[var(--rx-accent)] hover:brightness-110 text-white border border-[var(--rx-accent)]/50'
                                    }`}
                                  >
                                    {isOfficialActive ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Active Official</span>
                                      </>
                                    ) : (
                                      <span>Apply Official Icon</span>
                                    )}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-4">
                                {/* Bespoke Hardware-Accelerated Assembly Preview Stage */}
                                {previewVariantEntry && (
                                  <div className="relative rounded-2xl border border-white/12 bg-gradient-to-b from-[#0E1220] via-[#080A12] to-[#06070A] p-4 sm:p-5 overflow-hidden">
                                    <div
                                      aria-hidden="true"
                                      className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-40"
                                      style={{
                                        background: `radial-gradient(ellipse at 50% 0%, ${previewVariantEntry.primary}44 0%, transparent 72%)`,
                                      }}
                                    />
                                    <div className="relative z-10 flex flex-col sm:flex-row items-center gap-4 sm:gap-5">
                                      <div className="relative flex items-center justify-center shrink-0">
                                        <IconAssemblyStage
                                          variantId={previewVariantEntry.id}
                                          sizePx={104}
                                          playKey={iconReplayKey}
                                          reducedMotion={preferences.dataSaver}
                                          locked={!previewVariantEntry.availability.unlocked}
                                        />
                                        {switchingAppIcon === previewVariantEntry.id && (
                                          <span className="absolute inset-0 z-20 flex items-center justify-center">
                                            <Loader2 className="w-5 h-5 animate-spin text-white" />
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
                                        <div className="space-y-0.5">
                                          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400">
                                            Seasonal Launcher Edition
                                          </div>
                                          <h4 className="font-display text-lg font-extrabold text-white tracking-tight">
                                            {previewVariantEntry.label}
                                          </h4>
                                          <p className="text-xs text-slate-300">
                                            {previewVariantEntry.subtitle}
                                          </p>
                                        </div>

                                        {!previewVariantEntry.availability.unlocked &&
                                          previewVariantEntry.availability.lockLabel && (
                                            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                                              <Lock className="w-3.5 h-3.5 shrink-0" />
                                              <span>{previewVariantEntry.availability.lockLabel}</span>
                                            </div>
                                          )}

                                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                                          <button
                                            type="button"
                                            onClick={() => setIconReplayKey((k) => k + 1)}
                                            className="min-h-[44px] px-3.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                                          >
                                            <RotateCcw className="w-3.5 h-3.5" />
                                            <span>Replay Animation</span>
                                          </button>

                                          {previewVariantEntry.availability.unlocked ? (
                                            <button
                                              type="button"
                                              disabled={
                                                activeAppIcon === previewVariantEntry.id ||
                                                switchingAppIcon !== null
                                              }
                                              onClick={() =>
                                                applyIconSelection(previewVariantEntry.id)
                                              }
                                              className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                                activeAppIcon === previewVariantEntry.id
                                                  ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 cursor-default'
                                                  : 'bg-[var(--rx-accent)] hover:brightness-110 text-white border border-[var(--rx-accent)]/50'
                                              }`}
                                            >
                                              {activeAppIcon === previewVariantEntry.id ? (
                                                <>
                                                  <Check className="w-3.5 h-3.5" />
                                                  <span>Equipped</span>
                                                </>
                                              ) : (
                                                <>
                                                  <Sparkles className="w-3.5 h-3.5" />
                                                  <span>Equip Icon</span>
                                                </>
                                              )}
                                            </button>
                                          ) : (
                                            <span className="min-h-[44px] px-3.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-slate-400 inline-flex items-center justify-center gap-1.5">
                                              <Lock className="w-3.5 h-3.5" />
                                              <span>Locked</span>
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {(
                                  [
                                    {
                                      key: 'season',
                                      title: 'Seasonal Editions',
                                      badge: `Active: ${
                                        activeSeasonCode.charAt(0) +
                                        activeSeasonCode.slice(1).toLowerCase()
                                      }`,
                                    },
                                  ] as const
                                ).map((group) => {
                                  const groupVariants = customVariants.filter(
                                    (v) => v.category === group.key
                                  );
                                  if (groupVariants.length === 0) return null;

                                  return (
                                    <div key={group.key} className="space-y-2">
                                      <div className="flex items-center justify-between px-0.5">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                                          {group.title}
                                        </span>
                                        <span className="text-[10px] font-mono text-slate-400">
                                          {group.badge}
                                        </span>
                                      </div>
                                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                        {groupVariants.map((variant) => {
                                          const activeIcon = activeAppIcon === variant.id;
                                          const isSelectedPreview =
                                            previewVariantEntry?.id === variant.id;
                                          const {unlocked, lockLabel} = variant.availability;

                                          return (
                                            <button
                                              key={variant.id}
                                              type="button"
                                              onClick={() => {
                                                setPreviewAppIcon(variant.id);
                                                setIconReplayKey((k) => k + 1);
                                              }}
                                              className={`group relative rounded-2xl p-3 border text-left transition flex flex-col items-center gap-2 cursor-pointer ${
                                                isSelectedPreview
                                                  ? 'border-[var(--rx-accent)] bg-[#141826]'
                                                  : activeIcon
                                                  ? 'border-emerald-400/50 bg-[#0F1724]'
                                                  : unlocked
                                                  ? 'border-white/10 bg-[#0D101B] hover:border-white/25'
                                                  : 'border-white/6 bg-[#080a11]/90 opacity-75 hover:opacity-95 hover:border-white/15'
                                              }`}
                                            >
                                              <div className="relative shrink-0">
                                                <div className={!unlocked ? 'grayscale-[32%] brightness-75' : ''}>
                                                  <LauncherMonogramIcon
                                                    variantId={variant.id}
                                                    sizePx={72}
                                                    roundedClass="rounded-[22%]"
                                                  />
                                                </div>

                                                {!unlocked && (
                                                  <span
                                                    aria-hidden="true"
                                                    className="absolute inset-0 z-10 rounded-[22%] bg-black/35 flex items-center justify-center"
                                                  >
                                                    <span className="w-7 h-7 rounded-full bg-black/75 border border-white/20 flex items-center justify-center shadow-lg">
                                                      <Lock className="w-3.5 h-3.5 text-slate-200" />
                                                    </span>
                                                  </span>
                                                )}

                                                {switchingAppIcon === variant.id && (
                                                  <span className="absolute inset-0 z-20 rounded-[22%] bg-black/60 flex items-center justify-center">
                                                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                                                  </span>
                                                )}
                                              </div>

                                              <div className="w-full text-center space-y-0.5">
                                                <div className="text-xs font-bold text-white truncate">
                                                  {variant.label}
                                                </div>
                                                {!unlocked && lockLabel ? (
                                                  <div className="text-[10px] font-medium text-amber-300/90 truncate">
                                                    {lockLabel}
                                                  </div>
                                                ) : (
                                                  <div className="text-[10px] text-slate-400 truncate">
                                                    {variant.subtitle}
                                                  </div>
                                                )}
                                              </div>
                                              {activeIcon && (
                                                <span
                                                  aria-label="Equipped"
                                                  className="absolute top-2 right-2 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center"
                                                >
                                                  <Check className="w-2.5 h-2.5" />
                                                </span>
                                              )}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {iconStudioMsg && (
                              <div
                                className={`rounded-xl px-3 py-2 text-xs font-medium border ${
                                  iconStudioMsg.ok
                                    ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                                    : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                                }`}
                              >
                                {iconStudioMsg.text}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}
                </>
              );
            })()}
          </section>

          {/* Default Audio, Spoiler Protection, Data Saver */}
          <section className="pt-6 border-t border-white/[0.06] space-y-6">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Headphones className="w-4 h-4 text-[var(--rx-secondary)]" />
                <h3 className="font-display text-sm sm:text-base font-semibold text-white">
                  Default Audio Preference
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                Prioritizes and highlights your preferred audio track first on every Anime detail page.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {LANGUAGE_CATEGORY_ORDER.map((cat) => {
                  const active = preferences.defaultAudio === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => updatePreferences({defaultAudio: cat})}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'rx-pill-cta text-white'
                          : 'bg-[var(--rx-bg)]/70 text-slate-300 border border-white/8 hover:border-white/25'
                      }`}
                    >
                      {LANGUAGE_CATEGORY_LABEL[cat]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 border-t border-white/[0.06] space-y-2.5">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                <h3 className="font-display text-sm sm:text-base font-semibold text-white">
                  Preferred Music App
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                Choose which app receives manual handoffs and background media fallback when a direct in-app stream is unavailable.
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1">
                {MUSIC_APP_OPTIONS.map((opt) => {
                  const active =
                    normalizePreferredMusicApp(preferences.preferredMusicApp) === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePreferences({preferredMusicApp: opt.id})}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'rx-pill-cta text-white'
                          : 'bg-[var(--rx-bg)]/70 text-slate-300 border border-white/8 hover:border-white/25'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-5 border-t border-white/[0.06] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-display text-sm sm:text-base font-semibold text-white">
                    Connect Spotify (Background Playback)
                  </h3>
                </div>
                {spotifySession && (
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-300">
                    Connected{spotifySession.product ? ` · ${spotifySession.product}` : ''}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Link your Spotify account via OAuth PKCE so Raphael can launch anime tracks
                directly on your active Spotify device in the background without leaving Ryuxy.
              </p>

              <div className="space-y-3 pt-1">
                {spotifySession ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-slate-200">
                        Signed in as{' '}
                        <strong className="text-white">
                          {spotifySession.displayName || 'Spotify Listener'}
                        </strong>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={spotifyLoadingDevices}
                          onClick={() => void handleRefreshSpotifyDevices()}
                          className="min-h-[36px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${spotifyLoadingDevices ? 'animate-spin' : ''}`}
                          />
                          <span>Refresh Devices</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            disconnectSpotify();
                            setSpotifySession(null);
                            setSpotifyDevices([]);
                            setSpotifyMsg({ok: true, text: 'Spotify account disconnected.'});
                          }}
                          className="min-h-[36px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-xs font-semibold text-rose-200"
                        >
                          Disconnect
                        </button>
                      </div>
                    </div>

                    {spotifyDevices.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {spotifyDevices.map((dev) => (
                          <span
                            key={dev.id}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                              dev.is_active
                                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                                : 'bg-white/5 border-white/10 text-slate-300'
                            }`}
                          >
                            {dev.name} · {dev.type}
                            {dev.is_active ? ' (Active)' : ''}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400">
                        {spotifyLoadingDevices
                          ? 'Scanning Spotify Connect devices...'
                          : 'No awake Spotify device found yet — open Spotify on your phone or desktop once to enable instant background playback.'}
                      </p>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={spotifyConnecting}
                    onClick={() => void handleConnectSpotify()}
                    className="rx-pill-cta min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-60"
                  >
                    {spotifyConnecting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Headphones className="w-4 h-4" />
                    )}
                    <span>{spotifyConnecting ? 'Connecting Spotify...' : 'Connect Spotify'}</span>
                  </button>
                )}

                {spotifyMsg && (
                  <p
                    className={`text-xs flex items-center gap-1.5 ${
                      spotifyMsg.ok ? 'text-emerald-400' : 'text-[var(--rx-secondary-text)]'
                    }`}
                  >
                    {spotifyMsg.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{spotifyMsg.text}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="pt-5 border-t border-white/[0.06] divide-y divide-white/[0.06]">
              {/* Spoiler Protection Toggle */}
              <div className="flex items-center justify-between gap-4 pb-4">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-[var(--rx-secondary)] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">Spoiler Protection</div>
                    <p className="text-xs text-slate-400">
                      Blur synopses on unfinished titles and hide friend review notes until tapped.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.spoilerProtection}
                  onClick={() =>
                    updatePreferences({spoilerProtection: !preferences.spoilerProtection})
                  }
                  className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                    preferences.spoilerProtection ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      preferences.spoilerProtection ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Data Saver Toggle */}
              <div className="flex items-center justify-between gap-4 pt-4">
                <div className="flex items-start gap-3">
                  <Wifi className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">Data Saver Mode</div>
                    <p className="text-xs text-slate-400">
                      Skip wide hero banner backdrops and load lighter cover art on mobile connections.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.dataSaver}
                  onClick={() => updatePreferences({dataSaver: !preferences.dataSaver})}
                  className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                    preferences.dataSaver ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      preferences.dataSaver ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 3: MANGA EXTENSIONS */}
      {section === 'extensions' && <MangaExtensionsManager />}

      {/* SECTION 4: AI API KEY & RECOMMENDER */}
      {section === 'ai' && (
        <div className="space-y-6">
          <section className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-[var(--rx-accent-bright)]" />
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Multi-Provider AI Engine &amp; Model
                  </h2>
                  <p className="text-xs text-slate-400">
                    Connect Google Gemini, OpenRouter, or any OpenAI-compatible API key (auto-detected on paste)
                  </p>
                </div>
              </div>

              <span className="text-xs font-mono text-[var(--rx-accent-text)]">
                {preferences.aiApiKey.trim()
                  ? `${AI_PROVIDER_CONFIGS[detectAiProviderFromKey(preferences.aiApiKey, preferences.aiProvider)].label} Active`
                  : hasServerAiKey
                  ? 'Server Default Key'
                  : 'Not Configured'}
              </span>
            </div>

            {/* Provider Selector Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  {id: 'auto', label: 'Auto-Detect'},
                  {id: 'gemini', label: 'Gemini'},
                  {id: 'openrouter', label: 'OpenRouter'},
                  {id: 'custom', label: 'OpenAI-Compat'},
                ] as {id: AIProviderId; label: string}[]
              ).map((opt) => {
                const active = aiProviderDraft === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAiProviderDraft(opt.id);
                      const nextProv = detectAiProviderFromKey(apiKeyDraft, opt.id);
                      const presets = AI_PROVIDER_CONFIGS[nextProv].models;
                      if (
                        aiModelDraft &&
                        aiModelDraft !== '__custom__' &&
                        !presets.some((m) => m.id === aiModelDraft)
                      ) {
                        setAiModelDraft('');
                      }
                    }}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'rx-pill-cta border-transparent text-white'
                        : 'bg-[var(--rx-bg)]/70 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder={AI_PROVIDER_CONFIGS[resolvedAiProviderDraft].placeholder}
                  autoComplete="off"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--rx-bg)] border border-white/12 pl-3.5 pr-11 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-white"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveApiKey}
                  className="rx-pill-cta min-h-[44px] px-4 rounded-xl text-white text-xs font-semibold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestApiKey()}
                  disabled={testingAi}
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {testingAi ? 'Testing...' : 'Test'}
                </button>
                <button
                  type="button"
                  onClick={handleClearApiKey}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white/5 hover:bg-[var(--rx-secondary-soft)] border border-white/10 text-xs font-medium text-slate-300 hover:text-white"
                >
                  Clear
                </button>
              </div>
            </div>

            {apiKeyDraft.trim() && (
              <div className="text-[11px] font-mono text-[var(--rx-accent-text)]">
                Detected Provider: {AI_PROVIDER_CONFIGS[resolvedAiProviderDraft].label}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">
                  Model ({AI_PROVIDER_CONFIGS[resolvedAiProviderDraft].label})
                </label>
                <select
                  value={aiModelDraft}
                  onChange={(e) => setAiModelDraft(e.target.value)}
                  aria-label="AI model preset"
                  className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-[var(--rx-accent)]"
                >
                  <option value="">
                    Default ({AI_PROVIDER_CONFIGS[resolvedAiProviderDraft].defaultModel})
                  </option>
                  {AI_PROVIDER_CONFIGS[resolvedAiProviderDraft].models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                  <option value="__custom__">Custom Model Slug...</option>
                </select>
              </div>

              {aiModelDraft === '__custom__' && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-300">Custom Model ID</label>
                  <input
                    type="text"
                    value={customModelSlug}
                    onChange={(e) => setCustomModelSlug(e.target.value)}
                    placeholder="e.g., openai/gpt-4o or qwen-2.5-72b"
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
              )}

              {(aiProviderDraft === 'custom' || resolvedAiProviderDraft === 'custom') && (
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium text-slate-300">
                    Custom OpenAI-Compatible Base URL (optional, defaults to api.openai.com/v1)
                  </label>
                  <input
                    type="url"
                    value={aiBaseUrlDraft}
                    onChange={(e) => setAiBaseUrlDraft(e.target.value)}
                    placeholder="https://api.groq.com/openai/v1 or https://api.deepseek.com/v1"
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>
              )}
            </div>

            {aiStatusMsg && (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  aiStatusMsg.ok ? 'text-emerald-400' : 'text-[var(--rx-secondary-text)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{aiStatusMsg.text}</span>
              </p>
            )}
          </section>
        </div>
      )}

      {/* SECTION 5: VERSION DETAILS, PWA UPDATES & BACKUP */}
      {section === 'updates' && (
        <div className="space-y-6">
          <section className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <RefreshCw className="w-5 h-5 text-[var(--rx-accent-bright)]" />
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Version &amp; App Updates
                  </h2>
                  <p className="text-xs text-slate-400">
                    Checks GitHub Releases for new Android APKs and PWA updates
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCheckAllUpdates()}
                disabled={checkingUpdates}
                className="rx-pill-cta min-h-[42px] px-4 rounded-xl text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
                <span>{checkingUpdates ? 'Checking...' : 'Check Updates'}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-2.5 sm:p-3.5 min-w-0">
                <div className="text-[10.5px] sm:text-xs text-slate-400 truncate">Installed Version</div>
                <div className="font-mono text-xs sm:text-base font-bold text-white mt-1 truncate">
                  {installedVersion}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-2.5 sm:p-3.5 min-w-0">
                <div className="text-[10.5px] sm:text-xs text-slate-400 truncate">Build Date</div>
                <div className="font-mono text-xs sm:text-base font-bold text-slate-200 mt-1 truncate">
                  {BUILD_DATE}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--rx-bg)]/70 p-2.5 sm:p-3.5 min-w-0">
                <div className="text-[10.5px] sm:text-xs text-slate-400 truncate">Runtime</div>
                <div className="text-xs sm:text-sm font-semibold text-[var(--rx-accent-text)] mt-1 truncate">
                  {isNativeAndroid
                    ? 'Android APK'
                    : isInstalled
                    ? 'Standalone'
                    : swActive
                    ? 'Offline Ready'
                    : 'Browser'}
                </div>
              </div>
            </div>

            {updateCheckError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200 flex items-center justify-between gap-3">
                <span>{updateCheckError}</span>
                <button
                  type="button"
                  onClick={() => void handleCheckAllUpdates()}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-xs font-semibold whitespace-nowrap"
                >
                  Retry
                </button>
              </div>
            )}

            {latestRelease?.hasUpdate && (() => {
              const notesMeta = parseStructuredReleaseNotes(
                latestRelease.body,
                latestRelease.tagName,
                latestRelease.publishedAt
              );
              return (
              <div className="rounded-2xl border border-[var(--rx-accent)]/50 bg-[var(--rx-accent-soft)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">
                        Update Available: {latestRelease.tagName}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/15 text-[10px] font-bold text-amber-200">
                        {notesMeta.codename}
                      </span>
                    </div>
                    <div className="text-xs text-slate-300">
                      {latestRelease.apkAsset
                        ? `${latestRelease.apkAsset.name} (${(
                            latestRelease.apkAsset.sizeBytes /
                            (1024 * 1024)
                          ).toFixed(1)} MB)`
                        : 'Latest Release'}
                      {notesMeta.publishedLabel ? ` · ${notesMeta.publishedLabel}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openUpdateModal}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Full Release Notes
                  </button>
                </div>

                {notesMeta.whatsNew.length > 0 && (
                  <div className="rounded-xl bg-black/25 border border-white/10 p-3 space-y-1 text-xs text-slate-200">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      Highlights
                    </div>
                    {notesMeta.whatsNew.slice(0, 3).map((item, idx) => (
                      <div key={`upd-hi-${idx}`} className="flex gap-1.5 text-slate-300">
                        <span className="text-emerald-400">•</span>
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                )}

                {downloadPhase === 'downloading' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-200 font-mono tabular-nums">
                      <span>Downloading APK...</span>
                      <span>
                        {downloadPercent}% (
                        {(bytesDownloaded / (1024 * 1024)).toFixed(1)}
                        {totalBytes > 0
                          ? ` / ${(totalBytes / (1024 * 1024)).toFixed(1)}`
                          : ''}{' '}
                        MB)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-black/30 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--rx-accent-bright)] transition-[width] duration-200"
                        style={{width: `${Math.max(4, downloadPercent)}%`}}
                      />
                    </div>
                  </div>
                )}

                {downloadError && (
                  <p className="text-xs text-rose-200">{downloadError}</p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {downloadPhase === 'downloaded' && isNativeAndroidUpdaterAvailable() ? (
                    <button
                      type="button"
                      onClick={() => void installDownloadedApk()}
                      className="rx-pill-cta min-h-[38px] px-4 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <PackageCheck className="w-4 h-4" />
                      <span>Install Update</span>
                    </button>
                  ) : downloadPhase === 'needs_permission' && isNativeAndroidUpdaterAvailable() ? (
                    <button
                      type="button"
                      onClick={() => void grantInstallPermissionAndInstall()}
                      className="rx-pill-cta min-h-[38px] px-4 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <ShieldAlert className="w-4 h-4" />
                      <span>Allow Unknown Apps &amp; Install</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={downloadPhase === 'downloading'}
                      onClick={() => void startDownloadUpdate()}
                      className="rx-pill-cta min-h-[38px] px-4 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-65"
                    >
                      {downloadPhase === 'downloading' ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Downloading...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {downloadPhase === 'error'
                              ? 'Retry Download'
                              : latestRelease.apkAsset
                              ? 'Download Update'
                              : 'Open Release'}
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
              );
            })()}

            {!updateCheckError && latestRelease && !latestRelease.hasUpdate && !swUpdateAvailable && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2">
                <span>
                  {latestRelease.noPublishedRelease
                    ? `You are on ${installedVersion}. No newer published release found on GitHub.`
                    : `You are up to date (${installedVersion} · Latest GitHub release ${latestRelease.tagName}).`}
                </span>
                {lastCheckedAt && (
                  <span className="text-[11px] font-mono text-emerald-300/80">
                    Checked {new Date(lastCheckedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}
                  </span>
                )}
              </div>
            )}

            {swUpdateAvailable && !isNativeAndroid && (
              <div className="rounded-xl border bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/50 text-white p-3.5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium">
                  {swStatusMessage || 'Web app update available! Tap to reload'}
                </span>
                <button
                  type="button"
                  onClick={() => void applySwUpdate()}
                  className="rx-pill-cta min-h-[36px] px-3.5 rounded-lg text-white text-xs font-semibold"
                >
                  Tap to Reload
                </button>
              </div>
            )}
          </section>

          {/* Backup & Restore JSON */}
          <section className="rx-glass-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <HardDriveDownload className="w-5 h-5 text-[var(--rx-secondary)]" />
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Backup &amp; Restore
                </h2>
                <p className="text-xs text-slate-400">
                  Export or restore your anime &amp; manga progress, preferences, and reader extensions as JSON
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportJson}
                className="rx-pill-cta min-h-[44px] px-4 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download Backup (.json)</span>
              </button>

              <button
                type="button"
                onClick={handleExportImdbCsv}
                className="min-h-[44px] px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4 text-amber-400" />
                <span>Export IMDb (.csv)</span>
              </button>

              <button
                type="button"
                disabled={recalculatingXp}
                onClick={() => {
                  setRecalculatingXp(true);
                  setRecalcMsg(null);
                  void recalculateXp()
                    .then((res) => {
                      setRecalcMsg({
                        ok: true,
                        text: `Synced ${res.lifetimeXP.toLocaleString()} XP (${res.breakdown})`,
                      });
                    })
                    .catch((err) => {
                      setRecalcMsg({
                        ok: false,
                        text: err instanceof Error ? err.message : 'Unable to recalculate XP.',
                      });
                    })
                    .finally(() => setRecalculatingXp(false));
                }}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 text-emerald-400 ${recalculatingXp ? 'animate-spin' : ''}`} />
                <span>{recalculatingXp ? 'Recalculating...' : 'Recalculate XP'}</span>
              </button>

              <button
                type="button"
                disabled={forceSyncingProfile || !user}
                onClick={() => {
                  setForceSyncingProfile(true);
                  setRecalcMsg(null);
                  void forceCleanSyncCloudProfile()
                    .then((res) => {
                      setRecalcMsg({
                        ok: true,
                        text: `Clean synced cloud profile (${res.friendCode} · ${res.lifetimeXP.toLocaleString()} XP · ${watchlistArray.length} titles).`,
                      });
                    })
                    .catch((err) => {
                      setRecalcMsg({
                        ok: false,
                        text:
                          err instanceof Error
                            ? err.message
                            : 'Unable to force clean sync cloud profile.',
                      });
                    })
                    .finally(() => setForceSyncingProfile(false));
                }}
                className="min-h-[44px] px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-4 h-4 text-sky-400 ${forceSyncingProfile ? 'animate-spin' : ''}`}
                />
                <span>
                  {forceSyncingProfile
                    ? 'Syncing Cloud Profile...'
                    : 'Force Clean Sync My Cloud Profile'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/12 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Restore from JSON</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportJson(e)}
                className="hidden"
              />
            </div>

            {recalcMsg && (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  recalcMsg.ok ? 'text-emerald-400' : 'text-[var(--rx-secondary-text)]'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{recalcMsg.text}</span>
              </p>
            )}

            {backupMsg && (
              <p
                className={`text-xs flex items-center gap-1.5 ${
                  backupMsg.ok ? 'text-emerald-400' : 'text-[var(--rx-secondary-text)]'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{backupMsg.text}</span>
              </p>
            )}
          </section>
        </div>
      )}

      {/* SECTION 6: SINGLE-SCREEN SYSTEM CONSOLE COMMAND HUB + BOTTOM SHEET DRAWERS */}
      {section === 'admin' && isStaff && (
        <div className="space-y-5">
          <section className="space-y-5">
            {/* Compact 2-Line System Console Header */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Shield className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
                  <h2 className="font-display text-base font-bold text-white truncate">
                    System Console
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border shrink-0 ${
                      userRole === 'owner'
                        ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                        : 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                    }`}
                  >
                    {userRole === 'owner' ? 'Monarch' : 'Sentinel'}
                  </span>
                </div>
              </div>
              <div className="text-xs text-slate-400 font-mono tabular-nums">
                {isOwner
                  ? `${deduplicatedDirectLinks.length} links · ${safePendingSubmissions.length} pending`
                  : `${openReportsCount} link reports · ${openProfileReportsCount} profile reports`}
              </div>
            </div>

            {/* Telemetry Card (Fixed Labels, Zero Truncation) */}
            <div
              className={`rounded-2xl bg-[#0B0F1A]/90 border p-4 space-y-3.5 ${
                isOwner ? 'border-amber-400/25' : 'border-cyan-400/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Activity
                    className={`w-4 h-4 shrink-0 ${isOwner ? 'text-amber-300' : 'text-cyan-300'}`}
                  />
                  <span
                    className={`text-xs font-bold uppercase tracking-wider whitespace-nowrap ${
                      isOwner ? 'text-amber-200' : 'text-cyan-200'
                    }`}
                  >
                    Telemetry
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={loadingTelemetry}
                    onClick={() => void handleRefreshTelemetry()}
                    className="min-h-[30px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingTelemetry ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    disabled={wakingServers}
                    onClick={() => void handleWakeServers()}
                    className="rx-pill-cta min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-50 whitespace-nowrap"
                  >
                    {wakingServers ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Server className="w-3 h-3" />
                    )}
                    <span>{wakingServers ? wakeStatusMsg || 'Waking...' : 'Wake Servers'}</span>
                  </button>
                </div>
              </div>
              {wakeStatusMsg && !wakingServers && (
                <div className="rounded-lg bg-white/[0.04] border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-300">
                  {wakeStatusMsg}
                </div>
              )}

              {/* 3-Column Horizontal Stat Strip (Full Visible Labels) */}
              <div className={`grid divide-x divide-white/[0.06] ${isOwner ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {isOwner && (
                  <>
                    <div className="px-3 first:pl-0 py-1 min-w-0">
                      <div className="text-[10px] sm:text-[11px] text-slate-400 leading-tight whitespace-nowrap">
                        Total Users
                      </div>
                      <div className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">
                        {monarchTelemetry ? monarchTelemetry.totalUsers : '—'}
                      </div>
                    </div>
                    <div className="px-3 py-1 min-w-0">
                      <div className="text-[10px] sm:text-[11px] text-slate-400 leading-tight whitespace-nowrap">
                        Active Today
                      </div>
                      <div className="font-mono text-lg font-bold text-emerald-300 tabular-nums mt-0.5">
                        {monarchTelemetry ? monarchTelemetry.activeTodayCount : '—'}
                      </div>
                    </div>
                  </>
                )}
                <div className="px-3 first:pl-0 last:pr-0 py-1 min-w-0">
                  <div className="text-[10px] sm:text-[11px] text-slate-400 leading-tight whitespace-nowrap">
                    Pending Reports
                  </div>
                  <div className="font-mono text-lg font-bold text-amber-300 tabular-nums mt-0.5">
                    {isOwner && monarchTelemetry
                      ? monarchTelemetry.pendingBrokenLinks + openProfileReportsCount
                      : openReportsCount + openProfileReportsCount}
                  </div>
                </div>
                {!isOwner && (
                  <div className="px-3 last:pr-0 py-1 min-w-0">
                    <div className="text-[10px] sm:text-[11px] text-slate-400 leading-tight whitespace-nowrap">
                      Link Reports
                    </div>
                    <div className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">
                      {openReportsCount}
                    </div>
                  </div>
                )}
              </div>

              {/* Full-Width Server Status Row with Colored Status Dots */}
              <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-400">Server Status</span>
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                  <span className="inline-flex items-center gap-1.5 text-slate-200">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        serverHealth?.render.online
                          ? 'bg-emerald-400'
                          : serverHealth
                          ? 'bg-amber-400'
                          : 'bg-slate-500'
                      }`}
                    />
                    <span>API</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-200">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        serverHealth?.suwayomi.online
                          ? 'bg-emerald-400'
                          : serverHealth
                          ? 'bg-amber-400'
                          : 'bg-slate-500'
                      }`}
                    />
                    <span>Suwayomi</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-slate-200">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        serverHealth?.anilist.online
                          ? 'bg-emerald-400'
                          : serverHealth
                          ? 'bg-amber-400'
                          : 'bg-slate-500'
                      }`}
                    />
                    <span>AniList</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Live Broadcast Mini-Strip (Active Banner + Hero Spotlight) */}
            <div className={`grid gap-2.5 ${isOwner ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={() => setActiveConsoleDrawer('banner')}
                className="rounded-2xl bg-[var(--rx-bg)]/75 hover:bg-[var(--rx-bg)] border border-white/10 hover:border-[var(--rx-accent)]/45 p-3 text-left transition-colors min-w-0 flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        announcement?.active && announcement?.message?.trim()
                          ? 'bg-emerald-400'
                          : 'bg-slate-500'
                      }`}
                    />
                    <span className="text-[11px] font-bold text-white truncate">
                      Active Banner
                    </span>
                  </div>
                  <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
                <p className="text-[11px] text-slate-400 truncate">
                  {announcement?.active && announcement?.message?.trim()
                    ? announcement.message
                    : 'Off · Tap to broadcast'}
                </p>
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveConsoleDrawer('spotlight')}
                  className="rounded-2xl bg-[var(--rx-bg)]/75 hover:bg-[var(--rx-bg)] border border-white/10 hover:border-amber-400/45 p-3 text-left transition-colors min-w-0 flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-[11px] font-bold text-white truncate">
                        Hero Spotlight
                      </span>
                    </div>
                    <RefreshCw className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <p className="text-[11px] text-amber-200/90 truncate">
                    {spotlightOverride?.title || 'Auto Trending'}
                  </p>
                </button>
              )}
            </div>

            {/* 5 Single-Line Action Rows (Zero Tabs / Sub-Tabs) */}
            <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
              {isStaff && (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveConsoleDrawer('links')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveConsoleDrawer('links');
                    }
                  }}
                  className="w-full px-1 py-3.5 hover:bg-white/[0.03] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                      <Link2 className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-white truncate">
                          Streaming Links
                        </span>
                        {safePendingSubmissions.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-bold tabular-nums shrink-0">
                            {safePendingSubmissions.length} pending
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">
                        {deduplicatedDirectLinks.length} active · Grouped by title
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingLink(null);
                        setApprovingSubmission(null);
                        setLinkModalOpen(true);
                      }}
                      className="rx-pill-cta min-h-[30px] px-2.5 rounded-xl text-[11px] font-semibold text-white inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add</span>
                    </button>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </div>
              )}

              {isStaff && (
                <button
                  type="button"
                  onClick={() => setActiveConsoleDrawer('templates')}
                  className="w-full px-1 py-3.5 hover:bg-white/[0.03] flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/30 text-[var(--rx-accent-bright)] flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-white truncate">
                        Search Templates
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">
                        {templatesDraft.length + cinemaTemplatesDraft.length} global sites (
                        {[...templatesDraft, ...cinemaTemplatesDraft]
                          .slice(0, 2)
                          .map((s) => s.name)
                          .join(', ') || 'Configure'}
                        ...)
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setActiveConsoleDrawer('users')}
                className="w-full px-1 py-3.5 hover:bg-white/[0.03] flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-white truncate">
                        Users &amp; Moderation
                      </span>
                      {openProfileReportsCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums shrink-0">
                          {openProfileReportsCount}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {safeFriendProfiles.length} members · {safeBannedUids.length} banned · Account deletion
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setActiveConsoleDrawer('reports')}
                className="w-full px-1 py-3.5 hover:bg-white/[0.03] flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                    <Flag className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-white truncate">
                        Link Reports &amp; Audit Log
                      </span>
                      {openReportsCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums shrink-0">
                          {openReportsCount}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {openReportsCount + openProfileReportsCount} pending reports · Staff history
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveConsoleDrawer('community')}
                  className="w-full px-1 py-3.5 hover:bg-white/[0.03] flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-white truncate">
                        Community &amp; Support URLs
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">
                        Instagram · Discord · Telegram
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setVmMsg(null);
                  setActiveConsoleDrawer('milestones');
                }}
                className="w-full px-1 py-3.5 hover:bg-white/[0.03] flex items-center justify-between gap-3 text-left transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-white truncate">
                      Viral Milestones Manager
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {viralMilestones.length} hype cards · Home feed
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setSpotifyConfigMsg(null);
                    setSpotifyClientIdDraft(spotifyClientId || getSpotifyClientId());
                    setActiveConsoleDrawer('spotify');
                  }}
                  className="w-full px-1 py-3.5 hover:bg-white/[0.03] flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                      <Headphones className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-white truncate">
                        Spotify Integration (Client ID)
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">
                        {spotifyClientId || getSpotifyClientId()
                          ? 'Configured globally for OAuth PKCE'
                          : 'Not configured yet · Add Client ID'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {/* SYSTEM CONSOLE SLIDE-UP / FULL-HEIGHT DRAWERS (Portal z-[95] below DirectLinkModal z-[100]) */}
      {isStaff &&
        activeConsoleDrawer &&
        createPortal(
          <div
            onClick={() => setActiveConsoleDrawer(null)}
            className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="System Console Drawer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full h-full sm:h-auto sm:max-h-[88dvh] sm:max-w-3xl bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] sm:rounded-2xl sm:border sm:border-white/15 shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Sticky Drawer Header */}
              <div className="px-4 py-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] sm:pt-3.5 border-b border-white/10 bg-[var(--rx-surface)] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveConsoleDrawer(null)}
                    aria-label="Back to System Console"
                    className="min-h-[36px] px-2.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                      {activeConsoleDrawer === 'links'
                        ? 'Streaming Links'
                        : activeConsoleDrawer === 'templates'
                        ? 'Search Templates'
                        : activeConsoleDrawer === 'users'
                        ? 'Users & Moderation'
                        : activeConsoleDrawer === 'reports'
                        ? 'Link Reports & Audit Log'
                        : activeConsoleDrawer === 'community'
                        ? 'Community & Support URLs'
                        : activeConsoleDrawer === 'banner'
                        ? 'Active Banner'
                        : activeConsoleDrawer === 'milestones'
                        ? 'Viral Milestones Manager'
                        : activeConsoleDrawer === 'spotify'
                        ? 'Spotify Integration (PKCE)'
                        : 'Hero Spotlight'}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveConsoleDrawer(null)}
                  aria-label="Close drawer"
                  className="w-8 h-8 rounded-full bg-white/8 hover:bg-white/15 text-slate-300 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Drawer Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-5">
                {/* DRAWER 1: STREAMING LINKS */}
                {activeConsoleDrawer === 'links' && isStaff && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="inline-flex items-center p-1 rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)] border border-white/10 gap-1">
                        <button
                          type="button"
                          onClick={() => setLinkMediaTab('ANIME')}
                          className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                            linkMediaTab === 'ANIME'
                              ? 'bg-[var(--rx-accent)] text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Anime</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLinkMediaTab('CINEMA')}
                          className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                            linkMediaTab === 'CINEMA'
                              ? 'bg-[var(--rx-accent)] text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>Cinema</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingLink(null);
                          setApprovingSubmission(null);
                          setLinkModalOpen(true);
                        }}
                        className="rx-pill-cta min-h-[38px] px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Link</span>
                      </button>
                    </div>

                    {/* Pending Submissions Queue */}
                    {safePendingSubmissions.length > 0 && (
                      <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-3.5 space-y-2.5">
                        <div className="text-xs font-bold text-amber-200 uppercase tracking-wider">
                          Pending Submissions ({safePendingSubmissions.length})
                        </div>
                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {safePendingSubmissions.map((sub) => (
                            <div
                              key={sub.id}
                              className="rounded-xl bg-[var(--rx-bg)]/90 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-bold text-white truncate">
                                    {sub.animeTitle}
                                  </span>
                                  <span className="text-[11px] text-slate-400">
                                    by {sub.userName}
                                  </span>
                                  {Array.isArray(sub.audioTracks) &&
                                    sub.audioTracks.map((t) => (
                                      <span
                                        key={`${sub.id}-${t}`}
                                        className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-slate-200"
                                      >
                                        {formatAudioTrackShortLabel(t)}
                                      </span>
                                    ))}
                                </div>
                                <div className="text-[11px] font-mono text-slate-400 truncate">
                                  {sub.url}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingLink(null);
                                    setApprovingSubmission({
                                      submissionId: sub.id,
                                      animeTitle: sub.animeTitle,
                                      url: sub.url,
                                      anilistId: sub.anilistId,
                                      coverImage: sub.coverImage,
                                      mediaType: sub.mediaType,
                                      audioTracks: sub.audioTracks,
                                    });
                                    setLinkModalOpen(true);
                                  }}
                                  className="min-h-[34px] px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-semibold"
                                >
                                  Approve (+150 XP)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void rejectCommunityLink(sub.id)}
                                  className="min-h-[34px] px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-semibold"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Search Bar + Filter Pills (All / Sub / Dub / Hindi) */}
                    <div className="space-y-2.5">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={linkFilter}
                          onChange={(e) => setLinkFilter(e.target.value)}
                          placeholder={
                            linkMediaTab === 'CINEMA'
                              ? 'Search movie/series title, ID, or label...'
                              : 'Search anime title, AniList ID, or label...'
                          }
                          className="w-full min-h-[40px] rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)] border border-white/12 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        {(
                          [
                            {value: 'all', label: 'All'},
                            {value: 'sub', label: 'Sub'},
                            {value: 'eng_dub', label: linkMediaTab === 'CINEMA' ? 'Eng' : 'Dub'},
                            {value: 'hindi_dub', label: 'Hindi'},
                          ] as {value: 'all' | AudioTrackOption; label: string}[]
                        ).map((pill) => {
                          const active = linkLangFilter === pill.value;
                          return (
                            <button
                              key={pill.value}
                              type="button"
                              onClick={() => setLinkLangFilter(pill.value)}
                              className={`min-h-[32px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                                active
                                  ? 'rx-pill-cta border-transparent text-white'
                                  : 'bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)] border-white/10 text-slate-300 hover:text-white'
                              }`}
                            >
                              {pill.label}
                            </button>
                          );
                        })}
                        <span className="ml-auto text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                          {filteredDirectLinks.length} links · {groupedDirectLinks.length} titles
                        </span>
                      </div>
                    </div>

                    {/* Grouped Collapsible Title Accordions */}
                    {groupedDirectLinks.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-400">
                        {linkMediaTab === 'CINEMA'
                          ? 'No Cinema links match your filter.'
                          : 'No Anime links match your filter.'}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {visibleGroupedDirectLinks.map((group) => {
                          const isExpanded = Boolean(expandedLinkGroups[group.key]);
                          return (
                            <div
                              key={group.key}
                              className="rounded-2xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/75 border border-white/10 overflow-hidden"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedLinkGroups((prev) => ({
                                    ...prev,
                                    [group.key]: !prev[group.key],
                                  }))
                                }
                                className="w-full px-3 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-white/5 transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {group.coverImage ? (
                                    <img
                                      src={group.coverImage}
                                      alt={group.animeTitle}
                                      referrerPolicy="no-referrer"
                                      className="w-8 h-11 rounded-lg object-cover border border-white/10 shrink-0"
                                    />
                                  ) : (
                                    <div className="w-8 h-11 rounded-lg bg-white/8 border border-white/10 flex items-center justify-center text-slate-400 shrink-0">
                                      <Link2 className="w-3.5 h-3.5" />
                                    </div>
                                  )}
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="text-xs sm:text-sm font-semibold text-white truncate">
                                        {group.animeTitle}
                                      </span>
                                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                                        · {group.links.length}{' '}
                                        {group.links.length === 1 ? 'link' : 'links'}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1">
                                      {group.tracks.map((t) => (
                                        <span
                                          key={`${group.key}-${t}`}
                                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                            t === 'hindi_dub'
                                              ? 'bg-amber-500/20 text-amber-200'
                                              : t === 'eng_dub'
                                              ? 'bg-sky-500/20 text-sky-200'
                                              : 'bg-emerald-500/20 text-emerald-200'
                                          }`}
                                        >
                                          {formatAudioTrackShortLabel(
                                            t,
                                            linkMediaTab === 'CINEMA'
                                          )}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                                )}
                              </button>

                              {isExpanded && (
                                <div className="border-t border-white/8 divide-y divide-white/8 bg-[var(--rx-bg)]/50">
                                  {group.links.map((link) => {
                                    const isTg = link.platformType === 'telegram';
                                    const isCopied = copiedLinkId === link.id;
                                    const confirmingDelete = confirmDeleteId === link.id;
                                    const tracks = deriveLinkAudioTracks(link);
                                    return (
                                      <div key={link.id} className="px-3 py-2.5 space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                                            <span
                                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                                isTg
                                                  ? 'bg-sky-500/20 text-sky-300'
                                                  : 'bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)]'
                                              }`}
                                            >
                                              {isTg ? 'Telegram' : 'Website'}
                                            </span>
                                            <span className="px-1.5 py-0.5 rounded bg-white/8 text-[10px] font-medium text-slate-200 shrink-0">
                                              {tracks
                                                .map((t) =>
                                                  formatAudioTrackShortLabel(
                                                    t,
                                                    linkMediaTab === 'CINEMA'
                                                  )
                                                )
                                                .join(' · ')}
                                            </span>
                                            {link.qualityTag && (
                                              <span className="px-1.5 py-0.5 rounded bg-white/8 text-[10px] font-mono text-[var(--rx-accent-text)] shrink-0">
                                                {link.qualityTag}
                                              </span>
                                            )}
                                            <span className="text-xs font-medium text-white truncate">
                                              {link.buttonLabel}
                                            </span>
                                          </div>

                                          <div className="flex items-center gap-1 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() => void handleCopyDirectLink(link)}
                                              aria-label={`Copy ${link.buttonLabel}`}
                                              title="Copy URL"
                                              className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center"
                                            >
                                              {isCopied ? (
                                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                              ) : (
                                                <Copy className="w-3.5 h-3.5" />
                                              )}
                                            </button>
                                            {isSafeExternalUrl(link.url, true) ? (
                                              <a
                                                href={link.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                aria-label={`Open ${link.buttonLabel}`}
                                                title="Open link"
                                                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center"
                                              >
                                                <ExternalLink className="w-3.5 h-3.5" />
                                              </a>
                                            ) : (
                                              <span
                                                title="Invalid link URL"
                                                className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 text-slate-500 flex items-center justify-center opacity-50"
                                              >
                                                <ExternalLink className="w-3.5 h-3.5" />
                                              </span>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingLink(link);
                                                setLinkModalOpen(true);
                                              }}
                                              aria-label={`Edit ${link.buttonLabel}`}
                                              title="Edit link"
                                              className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center"
                                            >
                                              <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (confirmingDelete) {
                                                  setConfirmDeleteId(null);
                                                  void deleteDirectLink(link.id);
                                                } else {
                                                  setConfirmDeleteId(link.id);
                                                  if (confirmDeleteTimerRef.current !== null) {
                                                    window.clearTimeout(confirmDeleteTimerRef.current);
                                                  }
                                                  confirmDeleteTimerRef.current = window.setTimeout(
                                                    () => {
                                                      setConfirmDeleteId((curr) =>
                                                        curr === link.id ? null : curr
                                                      );
                                                      confirmDeleteTimerRef.current = null;
                                                    },
                                                    3000
                                                  );
                                                }
                                              }}
                                              aria-label={`Delete ${link.buttonLabel}`}
                                              title="Delete link"
                                              className={`min-w-[28px] h-7 px-1.5 rounded-lg flex items-center justify-center text-[10px] font-semibold transition-colors ${
                                                confirmingDelete
                                                  ? 'bg-[var(--rx-secondary)] text-white'
                                                  : 'bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)] border border-white/10'
                                              }`}
                                            >
                                              {confirmingDelete ? (
                                                'Delete?'
                                              ) : (
                                                <Trash2 className="w-3.5 h-3.5" />
                                              )}
                                            </button>
                                          </div>
                                        </div>
                                        <div className="text-[11px] font-mono text-slate-400 truncate">
                                          {link.url}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {groupedDirectLinks.length > linksGroupBatchSize && (
                          <button
                            type="button"
                            onClick={() => setLinksGroupBatchSize((prev) => prev + 20)}
                            className="w-full min-h-[40px] rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-white"
                          >
                            Load More ({groupedDirectLinks.length - linksGroupBatchSize} remaining · 20 per batch)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* DRAWER 2: SEARCH TEMPLATES */}
                {activeConsoleDrawer === 'templates' && isStaff && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center p-1 rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)] border border-white/10 gap-1">
                        <button
                          type="button"
                          onClick={() => setLinkMediaTab('ANIME')}
                          className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                            linkMediaTab === 'ANIME'
                              ? 'bg-[var(--rx-accent)] text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Anime</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setLinkMediaTab('CINEMA')}
                          className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                            linkMediaTab === 'CINEMA'
                              ? 'bg-[var(--rx-accent)] text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>Cinema</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          linkMediaTab === 'CINEMA'
                            ? setCinemaTemplatesDraft(CINEMA_SEARCH_TEMPLATES)
                            : setTemplatesDraft(DEFAULT_SEARCH_TEMPLATES)
                        }
                        className="min-h-[34px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Defaults</span>
                      </button>
                    </div>

                    <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                      {activeTemplateList.map((site) => {
                        const siteTracks = deriveTemplateAudioTracks(site);
                        return (
                          <div
                            key={site.id}
                            className="py-4 space-y-2.5"
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={site.name}
                                onChange={(e) =>
                                  handleUpdateTemplateField(site.id, 'name', e.target.value)
                                }
                                placeholder="Site Name"
                                className="w-36 sm:w-44 min-h-[38px] rounded-xl bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] border border-white/10 px-3 text-xs font-semibold text-white"
                              />
                              <input
                                type="url"
                                value={site.urlTemplate}
                                onChange={(e) =>
                                  handleUpdateTemplateField(site.id, 'urlTemplate', e.target.value)
                                }
                                placeholder="https://site.to/search?q={query}"
                                className="flex-1 min-w-0 min-h-[38px] rounded-xl bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] border border-white/10 px-3 text-xs font-mono text-slate-200"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveTemplate(site.id)}
                                aria-label={`Remove ${site.name}`}
                                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-[var(--rx-secondary-soft)] text-slate-400 hover:text-[var(--rx-secondary)] flex items-center justify-center shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <div className="inline-flex items-center gap-1">
                                {getAudioTrackOptions(linkMediaTab === 'CINEMA').map((opt) => {
                                  const selected = siteTracks.includes(opt.value);
                                  return (
                                    <button
                                      key={`${site.id}-${opt.value}`}
                                      type="button"
                                      onClick={() => handleToggleTemplateTrack(site.id, opt.value)}
                                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                                        selected
                                          ? opt.value === 'hindi_dub'
                                            ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                                            : opt.value === 'eng_dub'
                                            ? 'bg-sky-500/20 border-sky-400/55 text-sky-200'
                                            : 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                                          : 'bg-[var(--rx-bg)]/70 border-white/10 text-slate-400 hover:text-white'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>

                              <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
                                <Tag className="w-3.5 h-3.5 text-[var(--rx-accent-bright)] shrink-0" />
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={site.qualityTag || ''}
                                  onChange={(e) =>
                                    handleUpdateTemplateField(site.id, 'qualityTag', e.target.value)
                                  }
                                  placeholder="Quality (optional, e.g. 1080p)"
                                  className="flex-1 min-w-0 min-h-[30px] rounded-lg bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] border border-white/10 px-2.5 text-[11px] font-mono text-white placeholder:text-slate-500"
                                />
                              </div>

                              <div className="flex flex-wrap items-center gap-1">
                                {TEMPLATE_QUALITY_PRESETS.map((q) => (
                                  <button
                                    key={`${site.id}-q-${q}`}
                                    type="button"
                                    onClick={() => {
                                      const curr = (site.qualityTag || '').trim();
                                      if (curr.includes(q)) return;
                                      handleUpdateTemplateField(
                                        site.id,
                                        'qualityTag',
                                        curr ? `${curr} ${q}` : q
                                      );
                                    }}
                                    className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[10px] font-mono text-slate-300"
                                  >
                                    +{q}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* + Add New Template Card */}
                    <div className="rounded-2xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/80 border border-dashed border-white/20 p-3.5 space-y-2.5">
                      <div className="text-xs font-semibold text-white">
                        + Add {linkMediaTab === 'CINEMA' ? 'Cinema' : 'Anime'} Template
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={newSiteName}
                          onChange={(e) => setNewSiteName(e.target.value)}
                          placeholder={linkMediaTab === 'CINEMA' ? 'Cinema Site Name' : 'Site Name'}
                          className="sm:col-span-4 min-h-[38px] rounded-xl bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white"
                        />
                        <input
                          type="url"
                          value={newSiteTemplate}
                          onChange={(e) => setNewSiteTemplate(e.target.value)}
                          placeholder="https://site.to/search?q={query}"
                          className="sm:col-span-8 min-h-[38px] rounded-xl bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-slate-200"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-1">
                          {getAudioTrackOptions(linkMediaTab === 'CINEMA').map((opt) => {
                            const selected = newSiteTracks.includes(opt.value);
                            return (
                              <button
                                key={`new-${opt.value}`}
                                type="button"
                                onClick={() => handleToggleNewSiteTrack(opt.value)}
                                className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                                  selected
                                    ? opt.value === 'hindi_dub'
                                      ? 'bg-amber-500/20 border-amber-400/55 text-amber-200'
                                      : opt.value === 'eng_dub'
                                      ? 'bg-sky-500/20 border-sky-400/55 text-sky-200'
                                      : 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                                    : 'bg-[var(--rx-bg)] border-white/10 text-slate-400 hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        <input
                          type="text"
                          maxLength={80}
                          value={newSiteQuality}
                          onChange={(e) => setNewSiteQuality(e.target.value)}
                          placeholder="Quality (optional, e.g. 1080p)"
                          className="flex-1 min-w-[160px] min-h-[30px] rounded-lg bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] border border-white/10 px-2.5 text-[11px] font-mono text-white placeholder:text-slate-500"
                        />

                        <button
                          type="button"
                          onClick={handleAddTemplate}
                          className="min-h-[32px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {TEMPLATE_QUALITY_PRESETS.map((q) => (
                          <button
                            key={`new-q-${q}`}
                            type="button"
                            onClick={() =>
                              setNewSiteQuality((prev) =>
                                prev.includes(q) ? prev : prev.trim() ? `${prev.trim()} ${q}` : q
                              )
                            }
                            className="px-2 py-0.5 rounded bg-white/5 hover:bg-white/10 text-[10px] font-mono text-slate-300"
                          >
                            +{q}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        {settingsMsg && (
                          <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{settingsMsg}</span>
                          </p>
                        )}
                        {settingsErr && (
                          <p className="text-xs text-[var(--rx-secondary)]">{settingsErr}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveSettings()}
                        disabled={savingSettings}
                        className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
                      >
                        <Save className="w-4 h-4" />
                        <span>{savingSettings ? 'Saving...' : 'Save Templates to Cloud'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER 3: USERS & MODERATION */}
                {activeConsoleDrawer === 'users' && (
                  <div className="space-y-6">
                    {isOwner && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                            <Crown className="w-4 h-4 text-amber-400" />
                            <span>
                              Monarch Hierarchy Controls — Sentinels ({safeSentinelUids.length} / 2)
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3">
                          {([0, 1] as const).map((slotIndex) => {
                            const assignedUid = safeSentinelUids[slotIndex] || '';
                            const assignedProfile = assignedUid
                              ? safeFriendProfiles.find((fp) => fp.uid === assignedUid)
                              : undefined;
                            const slotQuery = sentinelSearch[slotIndex].trim().toLowerCase();
                            const pickerCandidates = safeFriendProfiles
                              .filter(
                                (fp) =>
                                  fp.uid &&
                                  fp.uid !== user?.uid &&
                                  fp.role !== 'owner' &&
                                  fp.role !== 'monarch' &&
                                  !safeBannedUids.includes(fp.uid) &&
                                  !safeDeletedUids.includes(fp.uid) &&
                                  fp.deleted !== true &&
                                  fp.isDeleted !== true
                              )
                              .filter((fp) => {
                                if (!slotQuery) return true;
                                return (
                                  fp.displayName.toLowerCase().includes(slotQuery) ||
                                  (fp.username || '').toLowerCase().includes(slotQuery) ||
                                  (fp.friendCode || '').toLowerCase().includes(slotQuery) ||
                                  fp.uid.toLowerCase().includes(slotQuery)
                                );
                              })
                              .slice(0, 6);
                            const assignedAvatar = assignedProfile
                              ? resolveSafeMemberAvatar(
                                  assignedProfile.uid,
                                  assignedProfile.photoURL || assignedProfile.avatar,
                                  user?.uid,
                                  activeAvatarUrl
                                )
                              : undefined;
                            const assignedLevel = assignedProfile
                              ? computeLifetimeLevel(
                                  assignedProfile.lifetimeXP ?? assignedProfile.xp ?? 0
                                ).level
                              : null;
                            const draftMatched = resolveMemberMatch(
                              sentinelSlotUids[slotIndex],
                              safeFriendProfiles
                            );
                            const slotBusy = savingSentinelSlot === slotIndex;
                            return (
                              <form
                                key={`sentinel-slot-${slotIndex}`}
                                onSubmit={(e) => void handleAssignSentinelSlot(slotIndex, e)}
                                className="rounded-2xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/75 border border-white/10 p-3.5 space-y-3"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/35 text-[10px] font-bold text-cyan-200 shrink-0">
                                      Sentinel Slot {slotIndex + 1}
                                    </span>
                                    {assignedUid ? (
                                      <span className="text-xs font-semibold text-white truncate">
                                        {sentinelSlotLabels[slotIndex] ||
                                          assignedProfile?.displayName ||
                                          assignedUid}
                                      </span>
                                    ) : (
                                      <span className="text-xs text-slate-400">Open Slot</span>
                                    )}
                                  </div>
                                  {assignedUid && (
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-mono text-emerald-300 truncate max-w-[200px]">
                                      Active · {assignedUid.slice(0, 12)}...
                                    </span>
                                  )}
                                </div>

                                {assignedProfile && (
                                  <div className="rounded-xl bg-[var(--rx-bg)]/85 border border-cyan-400/25 p-2.5 flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      {assignedAvatar ? (
                                        <img
                                          src={assignedAvatar}
                                          alt={assignedProfile.displayName}
                                          referrerPolicy="no-referrer"
                                          className="w-9 h-9 rounded-full object-cover border border-cyan-400/40 shrink-0"
                                        />
                                      ) : (
                                        <div className="w-9 h-9 rounded-full bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center text-xs font-bold text-cyan-200 shrink-0">
                                          {assignedProfile.displayName.charAt(0).toUpperCase()}
                                        </div>
                                      )}
                                      <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="text-xs font-bold text-white truncate">
                                            {assignedProfile.displayName}
                                          </span>
                                          {assignedProfile.username && (
                                            <span className="text-[11px] font-mono text-cyan-300">
                                              @{assignedProfile.username}
                                            </span>
                                          )}
                                          {assignedLevel !== null && (
                                            <LevelTitlePill
                                              level={assignedLevel}
                                              size="xs"
                                            />
                                          )}
                                        </div>
                                        <div className="text-[10px] font-mono text-slate-400 truncate">
                                          {assignedProfile.friendCode
                                            ? `${assignedProfile.friendCode} · `
                                            : ''}
                                          UID: {assignedProfile.uid}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}

                                {/* Connected Friends / Registered Member Picker */}
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-medium text-slate-300">
                                      Pick Connected Member or Search Handle
                                    </span>
                                    {draftMatched && (
                                      <span className="text-[10px] font-mono text-cyan-300 truncate">
                                        Matched: {draftMatched.displayName}
                                      </span>
                                    )}
                                  </div>
                                  <input
                                    type="search"
                                    value={sentinelSearch[slotIndex]}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setSentinelSearch((prev) =>
                                        slotIndex === 0 ? [val, prev[1]] : [prev[0], val]
                                      );
                                    }}
                                    placeholder={`Filter members for Slot ${slotIndex + 1}...`}
                                    className="w-full min-h-[34px] rounded-xl bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] border border-white/10 px-3 text-[11px] text-white"
                                  />
                                  {pickerCandidates.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                      {pickerCandidates.map((cand) => {
                                        const isSelected = sentinelSlotUids[slotIndex].trim() === cand.uid;
                                        return (
                                          <button
                                            key={`pick-${slotIndex}-${cand.uid}`}
                                            type="button"
                                            onClick={() => {
                                              setSentinelSlotUids((prev) =>
                                                slotIndex === 0 ? [cand.uid, prev[1]] : [prev[0], cand.uid]
                                              );
                                              if (!sentinelSlotLabels[slotIndex].trim()) {
                                                setSentinelSlotLabels((prev) =>
                                                  slotIndex === 0
                                                    ? [cand.displayName, prev[1]]
                                                    : [prev[0], cand.displayName]
                                                );
                                              }
                                            }}
                                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                                              isSelected
                                                ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100'
                                                : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                                            }`}
                                          >
                                            <span>{cand.displayName}</span>
                                            {cand.username && (
                                              <span className="text-[10px] font-mono text-slate-400">
                                                @{cand.username}
                                              </span>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                  <input
                                    type="text"
                                    value={sentinelSlotUids[slotIndex]}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setSentinelSlotUids((prev) =>
                                        slotIndex === 0 ? [val, prev[1]] : [prev[0], val]
                                      );
                                    }}
                                    placeholder={`Slot ${slotIndex + 1} UID, @handle, or Friend ID`}
                                    required
                                    className="sm:col-span-5 min-h-[38px] rounded-xl bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] border border-cyan-400/25 px-3 text-xs font-mono text-white"
                                  />
                                  <input
                                    type="text"
                                    value={sentinelSlotLabels[slotIndex]}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setSentinelSlotLabels((prev) =>
                                        slotIndex === 0 ? [val, prev[1]] : [prev[0], val]
                                      );
                                    }}
                                    placeholder={`Sentinel ${slotIndex + 1} Label`}
                                    className="sm:col-span-3 min-h-[38px] rounded-xl bg-[var(--rx-bg)] sm:bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white"
                                  />
                                  <button
                                    type="submit"
                                    disabled={slotBusy}
                                    className="sm:col-span-2 min-h-[38px] px-3 rounded-xl bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/45 text-xs font-semibold text-cyan-100 disabled:opacity-60"
                                  >
                                    {slotBusy ? 'Saving...' : assignedUid ? 'Save / Replace' : 'Assign'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={slotBusy || !assignedUid}
                                    onClick={() => void handleRevokeSentinelSlot(assignedUid, slotIndex)}
                                    className="sm:col-span-2 min-h-[38px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-semibold text-rose-200 disabled:opacity-40"
                                  >
                                    Revoke
                                  </button>
                                </div>
                              </form>
                            );
                          })}
                        </div>
                        {staffActionMsg && (
                          <p
                            className={`text-xs ${
                              staffActionMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {staffActionMsg.text}
                          </p>
                        )}
                      </div>
                    )}

                    {isOwner && (() => {
                      const matchedBanMember = resolveMemberMatch(banUidDraft, safeFriendProfiles);
                      const matchedDeleteMember = resolveMemberMatch(deleteUserUidDraft, safeFriendProfiles);
                      const resolvedDeleteUid = matchedDeleteMember
                        ? matchedDeleteMember.uid
                        : deleteUserUidDraft.trim();
                      return (
                        <div className="pt-4 border-t border-white/8 space-y-4">
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-xs font-semibold text-rose-200">
                              <Ban className="w-4 h-4 text-rose-400" />
                              <span>Permanent Account Bans ({safeBannedUids.length} banned)</span>
                            </div>
                            <form
                              onSubmit={(e) => void handleBanUid(e)}
                              className="space-y-2.5"
                            >
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={banUidDraft}
                                  onChange={(e) => setBanUidDraft(e.target.value)}
                                  placeholder="UID, @handle, or Friend ID to permanently ban..."
                                  className="flex-1 min-h-[40px] rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-white"
                                />
                                <button
                                  type="submit"
                                  className="min-h-[40px] px-4 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-xs font-semibold text-white shrink-0"
                                >
                                  Ban User
                                </button>
                              </div>
                              {matchedBanMember && (() => {
                                const banAvatar = resolveSafeMemberAvatar(
                                  matchedBanMember.uid,
                                  matchedBanMember.photoURL || matchedBanMember.avatar,
                                  user?.uid,
                                  activeAvatarUrl
                                );
                                return (
                                  <div className="rounded-xl bg-rose-950/30 border border-rose-400/35 px-3 py-2 flex items-center gap-2.5">
                                    {banAvatar ? (
                                      <img
                                        src={banAvatar}
                                        alt={matchedBanMember.displayName}
                                        referrerPolicy="no-referrer"
                                        className="w-8 h-8 rounded-full object-cover border border-rose-400/40 shrink-0"
                                      />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-rose-500/20 flex items-center justify-center text-xs font-bold text-rose-200 shrink-0">
                                      {matchedBanMember.displayName.charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-semibold text-white truncate">
                                      {matchedBanMember.displayName}{' '}
                                      {matchedBanMember.username && (
                                        <span className="font-mono text-rose-200">
                                          @{matchedBanMember.username}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-300 truncate">
                                      {matchedBanMember.friendCode ? `${matchedBanMember.friendCode} · ` : ''}
                                      UID: {matchedBanMember.uid}
                                    </div>
                                    </div>
                                  </div>
                                );
                              })()}
                            </form>
                            {safeBannedUids.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {safeBannedUids.map((uid) => {
                                  const bannedMember = safeFriendProfiles.find((fp) => fp.uid === uid);
                                  return (
                                    <span
                                      key={uid}
                                      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-400/35 text-[11px] font-mono text-rose-200"
                                    >
                                      <span>
                                        {bannedMember ? `${bannedMember.displayName} (${uid.slice(0, 8)}...)` : uid}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => void toggleBanUid(uid, false)}
                                        className="text-emerald-300 hover:underline font-sans font-semibold"
                                      >
                                        Unban
                                      </button>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          <div className="rounded-2xl bg-rose-950/20 border border-rose-500/25 p-3.5 space-y-2.5">
                            <div className="flex items-center gap-2 text-xs font-semibold text-rose-200">
                              <Trash2 className="w-4 h-4 text-rose-400" />
                              <span>Permanent Account Deletion (Monarch Only)</span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              Erases the member&apos;s profile, releases their @username handle, revokes staff access, and permanently bans their UID from writing back.
                            </p>
                            <form
                              onSubmit={(e) => void handleAdminDeleteUser(e)}
                              className="space-y-2.5"
                            >
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={deleteUserUidDraft}
                                  onChange={(e) => {
                                    setDeleteUserUidDraft(e.target.value);
                                    setConfirmDeleteUserUid(null);
                                  }}
                                  placeholder="Target UID, @handle, or Friend ID to permanently delete..."
                                  className="flex-1 min-h-[40px] rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)] border border-rose-400/25 px-3 text-xs font-mono text-white"
                                />
                                {confirmDeleteUserUid === resolvedDeleteUid && resolvedDeleteUid ? (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="submit"
                                      disabled={deletingTargetUser}
                                      className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white disabled:opacity-60"
                                    >
                                      {deletingTargetUser ? 'Deleting...' : 'Confirm Delete Forever'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserUid(null)}
                                      className="min-h-[40px] px-3 rounded-xl bg-white/10 text-xs text-slate-200"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="submit"
                                    className="min-h-[40px] px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-xs font-semibold text-rose-200 shrink-0"
                                  >
                                    Delete Account
                                  </button>
                                )}
                              </div>
                              {matchedDeleteMember && (() => {
                                const delAvatar = resolveSafeMemberAvatar(
                                  matchedDeleteMember.uid,
                                  matchedDeleteMember.photoURL || matchedDeleteMember.avatar,
                                  user?.uid,
                                  activeAvatarUrl
                                );
                                return (
                                  <div className="rounded-xl bg-rose-950/35 border border-rose-400/35 px-3 py-2 flex items-center gap-2.5">
                                    {delAvatar ? (
                                      <img
                                        src={delAvatar}
                                        alt={matchedDeleteMember.displayName}
                                        referrerPolicy="no-referrer"
                                        className="w-8 h-8 rounded-full object-cover border border-rose-400/40 shrink-0"
                                      />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-rose-500/20 flex items-center justify-center text-xs font-bold text-rose-200 shrink-0">
                                      {matchedDeleteMember.displayName.charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-semibold text-white truncate">
                                      {matchedDeleteMember.displayName}{' '}
                                      {matchedDeleteMember.username && (
                                        <span className="font-mono text-rose-200">
                                          @{matchedDeleteMember.username}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-300 truncate">
                                      {matchedDeleteMember.friendCode
                                        ? `${matchedDeleteMember.friendCode} · `
                                        : ''}
                                      UID: {matchedDeleteMember.uid}
                                    </div>
                                    </div>
                                    {matchedDeleteMember.uid !== user?.uid && (
                                      <button
                                        type="button"
                                        disabled={migratingSourceAccount}
                                        onClick={() => {
                                          setMigrateCopyMedia(false);
                                          setMigrateTargetMember(matchedDeleteMember);
                                        }}
                                        className="min-h-[30px] px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[11px] font-semibold text-amber-100 shrink-0 inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                      >
                                        <Crown className="w-3 h-3 text-amber-300" />
                                        <span>Migrate to Me</span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}
                            </form>
                          </div>
                        </div>
                      );
                    })()}

                    {/* User Profile Name & Bio Moderation (Compact Card Layout) */}
                    <div className={`${isOwner ? 'pt-4 border-t border-white/8' : ''} space-y-2.5`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200 min-w-0">
                          <UserCircle2 className="w-4 h-4 text-cyan-300 shrink-0" />
                          <span className="truncate">Profile Name &amp; Bio Moderation</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/25 text-[10px] font-bold text-cyan-200 shrink-0 tabular-nums">
                          {openProfileReportsCount} open
                        </span>
                      </div>

                      {profileModMsg && (
                        <p
                          className={`text-[11px] font-medium ${
                            profileModMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {profileModMsg.text}
                        </p>
                      )}

                      {safeProfileReports.length > 0 && (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                          {safeProfileReports.map((rep) => {
                            const isOpen = rep.status === 'Open';
                            const isBusy = moderatingUid === rep.targetUid;
                            return (
                              <div
                                key={rep.id}
                                className="rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/80 border border-white/10 px-3 py-2 space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2 min-w-0">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <button
                                      type="button"
                                      onClick={() => openPublicProfile(rep.targetUid)}
                                      className="text-xs font-semibold text-white hover:text-[var(--rx-accent-bright)] hover:underline truncate text-left"
                                    >
                                      {rep.targetDisplayName}
                                    </button>
                                    <span className="text-[11px] text-slate-400 truncate">
                                      · {rep.reason}
                                    </span>
                                  </div>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                      isOpen
                                        ? 'bg-amber-500/20 text-amber-300'
                                        : 'bg-emerald-500/20 text-emerald-300'
                                    }`}
                                  >
                                    {rep.status}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] text-slate-400 truncate max-w-full">
                                    {rep.targetMood
                                      ? `Bio: “${rep.targetMood}” · by ${rep.reporterName}`
                                      : `Reported by ${rep.reporterName}`}
                                  </span>

                                  {isOpen && (
                                    <div className="flex flex-wrap items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleModerateProfile(rep.targetUid, {
                                            resetName: true,
                                            reportId: rep.id,
                                          })
                                        }
                                        className="min-h-[28px] px-2 rounded-lg bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/25 text-amber-200 text-[11px] font-semibold disabled:opacity-50 whitespace-nowrap"
                                      >
                                        Reset Name
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleModerateProfile(rep.targetUid, {
                                            clearBio: true,
                                            reportId: rep.id,
                                          })
                                        }
                                        className="min-h-[28px] px-2 rounded-lg bg-cyan-500/18 hover:bg-cyan-500/28 border border-cyan-400/25 text-cyan-200 text-[11px] font-semibold disabled:opacity-50 whitespace-nowrap"
                                      >
                                        Clear Bio
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void resolveProfileReport(rep.id)}
                                        className="min-h-[28px] px-2 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-slate-300 text-[11px] font-semibold disabled:opacity-50 whitespace-nowrap"
                                      >
                                        Dismiss
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={profileModSearch}
                            onChange={(e) => setProfileModSearch(e.target.value)}
                            placeholder="Search name, @username, bio, or UID..."
                            className="w-full min-h-[36px] rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)] border border-white/12 pl-8 pr-3 text-xs text-white placeholder:text-slate-500"
                          />
                        </div>

                        {moderatedMembersList.length === 0 ? (
                          <div className="rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/70 border border-white/8 px-3 py-2 text-xs text-slate-400">
                            No matching member profiles found.
                          </div>
                        ) : (
                          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                            {moderatedMembersList.map((member) => {
                              const isBusy = moderatingUid === member.uid;
                              const safeMemberPhoto = resolveSafeMemberAvatar(
                                member.uid,
                                member.avatar || member.photoURL,
                                user?.uid,
                                activeAvatarUrl
                              );
                              return (
                                <div
                                  key={`mod-member-${member.uid}`}
                                  className="rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/75 border border-white/8 px-2.5 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 min-w-0"
                                >
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    {safeMemberPhoto ? (
                                      <img
                                        src={safeMemberPhoto}
                                        alt={member.displayName}
                                        referrerPolicy="no-referrer"
                                        className="w-7 h-7 rounded-full object-cover shrink-0 border border-white/10"
                                      />
                                    ) : (
                                      <div className="w-7 h-7 rounded-full bg-[var(--rx-accent-soft)] text-[var(--rx-accent-text)] text-[11px] font-bold flex items-center justify-center shrink-0">
                                        {(member.displayName || 'R').charAt(0).toUpperCase()}
                                      </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <button
                                          type="button"
                                          onClick={() => openPublicProfile(member.uid)}
                                          className="text-xs font-semibold text-white hover:text-[var(--rx-accent-bright)] hover:underline truncate text-left"
                                        >
                                          {member.displayName}
                                        </button>
                                        {member.username && (
                                          <span className="text-[10px] font-mono text-slate-400 truncate shrink-0">
                                            @{member.username}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-slate-400 truncate">
                                        {member.mood
                                          ? `“${member.mood}”`
                                          : member.bio
                                          ? `“${member.bio}”`
                                          : member.uid}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                                    {isOwner && member.uid !== user?.uid && (
                                      <button
                                        type="button"
                                        disabled={isBusy || migratingSourceAccount}
                                        onClick={() => {
                                          setMigrateCopyMedia(false);
                                          setMigrateTargetMember(member);
                                        }}
                                        className="min-h-[28px] px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[10px] font-semibold text-amber-100 disabled:opacity-50 whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Crown className="w-3 h-3 text-amber-300" />
                                        <span>Migrate to Me</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleModerateProfile(member.uid, {resetName: true})
                                      }
                                      className="min-h-[28px] px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/25 text-[10px] font-semibold text-amber-200 disabled:opacity-50 whitespace-nowrap"
                                    >
                                      Reset Name
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleModerateProfile(member.uid, {clearBio: true})
                                      }
                                      className="min-h-[28px] px-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/25 text-[10px] font-semibold text-cyan-200 disabled:opacity-50 whitespace-nowrap"
                                    >
                                      Clear Bio
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* DRAWER 4: LINK REPORTS & AUDIT LOG */}
                {activeConsoleDrawer === 'reports' && (
                  <div className="space-y-5">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <Flag className="w-4 h-4 text-amber-400" />
                        <span>Broken Link Reports ({openReportsCount} open)</span>
                      </div>

                      {safeBrokenReports.length === 0 ? (
                        <div className="rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/70 border border-white/8 p-4 text-xs text-slate-400">
                          No dead or broken link reports have been submitted.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-72 overflow-y-auto">
                          {safeBrokenReports.map((report) => {
                            const isOpen = report.status === 'Open';
                            return (
                              <div
                                key={report.id}
                                className="rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/80 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-semibold text-white truncate">
                                      {report.animeTitle}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                        isOpen
                                          ? 'bg-amber-500/20 text-amber-300'
                                          : 'bg-emerald-500/20 text-emerald-300'
                                      }`}
                                    >
                                      {report.status}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-300 truncate">
                                    {report.buttonLabel} · reported by {report.userName}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500 truncate">
                                    {report.url}
                                  </div>
                                </div>

                                {isStaff && isOpen && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => void resolveBrokenLinkReport(report.id)}
                                      className="min-h-[34px] px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold"
                                    >
                                      Mark Resolved
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void removeBrokenLinkAndResolve(report)}
                                      className="min-h-[34px] px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-semibold"
                                    >
                                      Remove Link
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="pt-4 border-t border-white/8 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <History className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                        <span>Immutable Staff Audit Log ({safeStaffLogs.length})</span>
                      </div>
                      {safeStaffLogs.length === 0 ? (
                        <div className="rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/70 border border-white/8 p-4 text-xs text-slate-400">
                          No staff moderation actions logged yet.
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-72 overflow-y-auto">
                          {safeStaffLogs.map((log) => (
                            <div
                              key={log.id}
                              className="rounded-xl bg-[var(--rx-surface)] sm:bg-[var(--rx-bg)]/75 border border-white/8 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-white">{log.actorName}</span>{' '}
                                <span className="text-[10px] font-mono text-slate-400">
                                  ({log.actorRole})
                                </span>{' '}
                                <span className="text-[var(--rx-accent-text)]">{log.action}</span>
                                {log.targetLabel && (
                                  <span className="text-slate-300"> · {log.targetLabel}</span>
                                )}
                                {log.details && (
                                  <span className="text-slate-400"> — {log.details}</span>
                                )}
                              </div>
                              <span className="text-[10px] text-slate-500 shrink-0">
                                {formatShortTime(log.createdAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* DRAWER 5: COMMUNITY & SUPPORT URLS */}
                {activeConsoleDrawer === 'community' && isOwner && (
                  <form
                    onSubmit={(e) => void handleSaveCommunityLinks(e)}
                    className="space-y-4"
                  >
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-300">Instagram URL</label>
                        <input
                          type="url"
                          value={communityLinksDraft.instagram}
                          onChange={(e) =>
                            setCommunityLinksDraft((prev) => ({
                              ...prev,
                              instagram: e.target.value,
                            }))
                          }
                          placeholder="https://instagram.com/ryuxy.app"
                          className="w-full min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-300">
                          Discord Invite URL
                        </label>
                        <input
                          type="url"
                          value={communityLinksDraft.discord}
                          onChange={(e) =>
                            setCommunityLinksDraft((prev) => ({
                              ...prev,
                              discord: e.target.value,
                            }))
                          }
                          placeholder="https://discord.gg/..."
                          className="w-full min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-300">Telegram URL</label>
                        <input
                          type="url"
                          value={communityLinksDraft.telegram}
                          onChange={(e) =>
                            setCommunityLinksDraft((prev) => ({
                              ...prev,
                              telegram: e.target.value,
                            }))
                          }
                          placeholder="https://t.me/..."
                          className="w-full min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white"
                        />
                      </div>
                    </div>

                    {communityLinksMsg && (
                      <p
                        className={`text-xs flex items-center gap-1.5 ${
                          communityLinksMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {communityLinksMsg.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{communityLinksMsg.text}</span>
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={savingCommunityLinks}
                      className="rx-pill-cta w-full sm:w-auto min-h-[42px] px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingCommunityLinks ? 'Saving...' : 'Save Community Links'}</span>
                    </button>
                  </form>
                )}

                {/* DRAWER 6: ACTIVE BANNER */}
                {activeConsoleDrawer === 'banner' && (
                  <form onSubmit={(e) => void handleSaveAnnouncement(e)} className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-200">
                        Global Home Announcement Banner
                      </span>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={announceActive}
                          onChange={(e) => setAnnounceActive(e.target.checked)}
                          className="rounded accent-[var(--rx-accent)]"
                        />
                        <span>Banner Active</span>
                      </label>
                    </div>

                    <input
                      type="text"
                      value={announceText}
                      onChange={(e) => setAnnounceText(e.target.value)}
                      placeholder="e.g., New Solo Leveling Hindi Dub batch added!"
                      maxLength={200}
                      className="w-full min-h-[44px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3.5 text-xs text-white"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5">
                        {(['crimson', 'amber', 'violet'] as const).map((tone) => (
                          <button
                            key={tone}
                            type="button"
                            onClick={() => setAnnounceTone(tone)}
                            className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold capitalize border ${
                              announceTone === tone
                                ? 'rx-pill-cta border-transparent text-white'
                                : 'bg-[var(--rx-surface)] border-white/10 text-slate-300'
                            }`}
                          >
                            {tone}
                          </button>
                        ))}
                      </div>

                      <button
                        type="submit"
                        disabled={savingAnnounce}
                        className="rx-pill-cta min-h-[40px] px-5 rounded-xl text-xs font-semibold text-white disabled:opacity-60"
                      >
                        {savingAnnounce ? 'Saving...' : 'Broadcast Banner'}
                      </button>
                    </div>

                    {announceMsg && <p className="text-xs text-emerald-400">{announceMsg}</p>}
                  </form>
                )}

                {/* DRAWER 7: HERO SPOTLIGHT */}
                {activeConsoleDrawer === 'spotlight' && isOwner && (
                  <form onSubmit={(e) => void handlePinSpotlight(e)} className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-300">
                        Pin a featured AniList title to Home Slide #1
                      </span>
                      {spotlightOverride && (
                        <button
                          type="button"
                          disabled={savingSpotlight}
                          onClick={() => void handleClearSpotlight()}
                          className="min-h-[32px] px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-semibold text-rose-200"
                        >
                          Clear Override
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={spotlightSearch}
                        onChange={(e) => setSpotlightSearch(e.target.value)}
                        placeholder="Search AniList title to auto-fill spotlight..."
                        className="w-full min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 pl-9 pr-3 text-xs text-white"
                      />
                    </div>

                    {spotlightMatches.length > 0 && (
                      <div className="rounded-xl bg-[var(--rx-surface)] border border-white/10 divide-y divide-white/8 max-h-48 overflow-y-auto">
                        {spotlightMatches.map((m) => (
                          <button
                            key={`spot-${m.id}`}
                            type="button"
                            onClick={() => {
                              spotlightDirtyRef.current = true;
                              setSpotlightIdDraft(String(m.id));
                              setSpotlightTitleDraft(getPreferredTitle(m.title));
                              setSpotlightMediaTypeDraft(m.type || 'ANIME');
                              setSpotlightCoverDraft(m.coverImage?.extraLarge || m.coverImage?.large || '');
                              setSpotlightBannerDraft(m.bannerImage || m.coverImage?.extraLarge || '');
                              setSpotlightSearch('');
                              setSpotlightMatches([]);
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-white/5"
                          >
                            {m.coverImage?.large && (
                              <img
                                src={m.coverImage.large}
                                alt={getPreferredTitle(m.title)}
                                referrerPolicy="no-referrer"
                                className="w-7 h-10 rounded object-cover shrink-0"
                              />
                            )}
                            <span className="text-xs text-white truncate flex-1">
                              {getPreferredTitle(m.title)}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">#{m.id}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={spotlightIdDraft}
                        onChange={(e) => {
                          spotlightDirtyRef.current = true;
                          setSpotlightIdDraft(e.target.value);
                        }}
                        placeholder="AniList ID"
                        className="sm:col-span-3 min-h-[40px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white"
                      />
                      <input
                        type="text"
                        value={spotlightTitleDraft}
                        onChange={(e) => {
                          spotlightDirtyRef.current = true;
                          setSpotlightTitleDraft(e.target.value);
                        }}
                        placeholder="Spotlight Title"
                        className="sm:col-span-5 min-h-[40px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={spotlightTaglineDraft}
                        onChange={(e) => {
                          spotlightDirtyRef.current = true;
                          setSpotlightTaglineDraft(e.target.value);
                        }}
                        placeholder="Custom Tagline (optional)"
                        maxLength={120}
                        className="sm:col-span-4 min-h-[40px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {spotlightMsg && (
                          <p
                            className={`text-xs ${
                              spotlightMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {spotlightMsg.text}
                          </p>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={savingSpotlight}
                        className="rx-pill-cta min-h-[40px] px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{savingSpotlight ? 'Pinning...' : 'Pin Hero Spotlight'}</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* DRAWER 8: VIRAL MILESTONES MANAGER (Monarch & Sentinel) */}
                {activeConsoleDrawer === 'milestones' && isStaff && (
                  <div className="space-y-4">
                    <p className="text-xs text-slate-300">
                      Pin IMDb / MAL episode milestone cards to the Home feed carousel. Auto-discovered 9.2+ trending anime appear alongside pinned staff cards.
                    </p>

                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={vmSearch}
                        onChange={(e) => setVmSearch(e.target.value)}
                        placeholder="Search AniList title to auto-fill cover & ID..."
                        className="w-full min-h-[42px] rounded-xl bg-[var(--rx-surface)] border border-white/12 pl-9 pr-3 text-xs text-white"
                      />
                    </div>

                    {vmMatches.length > 0 && (
                      <div className="rounded-xl bg-[var(--rx-surface)] border border-white/10 divide-y divide-white/8 max-h-44 overflow-y-auto">
                        {vmMatches.map((m) => (
                          <button
                            key={`vm-match-${m.id}`}
                            type="button"
                            onClick={() => {
                              setVmAnilistId(String(m.id));
                              setVmTitle(getPreferredTitle(m.title));
                              setVmCover(m.coverImage?.extraLarge || m.coverImage?.large || m.bannerImage || '');
                              if (m.bannerImage) setVmBanner(m.bannerImage);
                              if (!vmRating && m.averageScore) {
                                setVmRating((m.averageScore / 10).toFixed(1));
                              }
                              setVmSearch('');
                              setVmMatches([]);
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-white/5"
                          >
                            {m.coverImage?.large && (
                              <img
                                src={m.coverImage.large}
                                alt={getPreferredTitle(m.title)}
                                referrerPolicy="no-referrer"
                                className="w-7 h-10 rounded object-cover shrink-0"
                              />
                            )}
                            <span className="text-xs text-white truncate flex-1">
                              {getPreferredTitle(m.title)}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">#{m.id}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const cleanTitle = vmTitle.trim();
                        const cleanLabel = vmSeasonEp.trim();
                        const parsedRating = Math.max(0, Math.min(10, Number(vmRating) || 0));
                        if (!cleanTitle || !cleanLabel || parsedRating <= 0) {
                          setVmMsg({
                            ok: false,
                            text: 'Please provide an anime title, season/episode label, and valid rating.',
                          });
                          return;
                        }
                        const parsedId = Number(vmAnilistId);
                        const cleanBanner = vmBanner.trim();
                        const nextItem: ViralMilestoneItem = {
                          id: vmEditingId || `vm_${Date.now()}`,
                          ...(Number.isFinite(parsedId) && parsedId > 0 ? {anilistId: Math.round(parsedId)} : {}),
                          animeTitle: cleanTitle,
                          seasonEpisodeLabel: cleanLabel,
                          rating: Math.round(parsedRating * 10) / 10,
                          ratingSource: vmSource,
                          hypeTag: vmHypeTag.trim() || 'Viral Episode',
                          ...(vmCover.trim() ? {coverImage: vmCover.trim()} : {}),
                          ...(cleanBanner
                            ? {bannerImage: cleanBanner, episodeBanner: cleanBanner}
                            : {}),
                          ...(vmInstagramUrl.trim() ? {instagramUrl: vmInstagramUrl.trim()} : {}),
                          isStaffPinned: true,
                          createdAt: Date.now(),
                        };
                        milestonesDirtyRef.current = true;
                        setMilestonesDraft((prev) =>
                          vmEditingId
                            ? prev.map((it) => (it.id === vmEditingId ? nextItem : it))
                            : [nextItem, ...prev]
                        );
                        setVmEditingId(null);
                        setVmAnilistId('');
                        setVmTitle('');
                        setVmSeasonEp('');
                        setVmRating('9.6');
                        setVmSource('IMDb');
                        setVmHypeTag('Peak Episode');
                        setVmCover('');
                        setVmBanner('');
                        setVmInstagramUrl('');
                        setVmMsg({ok: true, text: 'Card staged in list — tap Save Milestones to publish.'});
                      }}
                      className="rounded-2xl bg-[var(--rx-surface)]/75 border border-white/10 p-3.5 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={vmTitle}
                          onChange={(e) => setVmTitle(e.target.value)}
                          placeholder="Anime Title *"
                          className="sm:col-span-6 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={vmSeasonEp}
                          onChange={(e) => setVmSeasonEp(e.target.value)}
                          placeholder="Season / Ep (e.g. S2 Ep 11) *"
                          className="sm:col-span-4 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={vmAnilistId}
                          onChange={(e) => setVmAnilistId(e.target.value)}
                          placeholder="AniList ID"
                          className="sm:col-span-2 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-white"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          value={vmRating}
                          onChange={(e) => setVmRating(e.target.value)}
                          placeholder="Rating (e.g. 9.8)"
                          className="sm:col-span-3 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-white"
                        />
                        <select
                          value={vmSource}
                          onChange={(e) => setVmSource(e.target.value === 'MAL' ? 'MAL' : 'IMDb')}
                          aria-label="Rating source"
                          className="sm:col-span-3 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-2.5 text-xs text-white"
                        >
                          <option value="IMDb">IMDb</option>
                          <option value="MAL">MAL</option>
                        </select>
                        <input
                          type="text"
                          value={vmHypeTag}
                          onChange={(e) => setVmHypeTag(e.target.value)}
                          placeholder="Hype Tag (e.g. Break the Internet)"
                          maxLength={80}
                          className="sm:col-span-6 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="url"
                          value={vmCover}
                          onChange={(e) => setVmCover(e.target.value)}
                          placeholder="Fallback Poster / Cover URL (optional)"
                          className="sm:col-span-6 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white"
                        />
                        <input
                          type="url"
                          value={vmInstagramUrl}
                          onChange={(e) => setVmInstagramUrl(e.target.value)}
                          placeholder="Reel / Post URL (optional)"
                          className="sm:col-span-6 min-h-[38px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs text-white"
                        />
                      </div>

                      {/* Custom Episode Backdrop / Banner URL or Compressed Upload */}
                      <div className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 p-2.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-300">
                            Custom Episode Backdrop / Screenshot (overrides fallback poster)
                          </span>
                          <label className="min-h-[30px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer">
                            {vmUploadingBanner ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3 text-[var(--rx-accent-bright)]" />
                            )}
                            <span>{vmUploadingBanner ? 'Compressing...' : 'Upload Image'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={vmUploadingBanner}
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                setVmUploadingBanner(true);
                                setVmMsg(null);
                                void compressBackdropImageFile(file)
                                  .then((compressed) => {
                                    setVmBanner(compressed);
                                    setVmMsg({
                                      ok: true,
                                      text: 'Backdrop compressed and attached to card draft.',
                                    });
                                  })
                                  .catch((err) => {
                                    setVmMsg({
                                      ok: false,
                                      text:
                                        err instanceof Error
                                          ? err.message
                                          : 'Could not process backdrop image.',
                                    });
                                  })
                                  .finally(() => setVmUploadingBanner(false));
                              }}
                            />
                          </label>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={vmBanner.startsWith('data:') ? 'Attached compressed upload (data URL)' : vmBanner}
                            onChange={(e) => setVmBanner(e.target.value)}
                            readOnly={vmBanner.startsWith('data:')}
                            placeholder="Custom Backdrop / Banner URL (optional)"
                            className="flex-1 min-h-[34px] rounded-xl bg-[var(--rx-surface)] border border-white/10 px-3 text-xs text-white"
                          />
                          {vmBanner && (
                            <button
                              type="button"
                              onClick={() => setVmBanner('')}
                              className="min-h-[34px] px-2.5 rounded-xl bg-white/8 hover:bg-white/15 text-[11px] font-semibold text-slate-300"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        {vmBanner && (
                          <div className="relative h-20 w-full rounded-xl overflow-hidden border border-white/10">
                            <img
                              src={vmBanner}
                              alt="Milestone backdrop preview"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        {vmEditingId && (
                          <button
                            type="button"
                            onClick={() => {
                              setVmEditingId(null);
                              setVmAnilistId('');
                              setVmTitle('');
                              setVmSeasonEp('');
                              setVmRating('9.6');
                              setVmSource('IMDb');
                              setVmHypeTag('Peak Episode');
                              setVmCover('');
                              setVmBanner('');
                              setVmInstagramUrl('');
                            }}
                            className="min-h-[36px] px-3 rounded-xl bg-white/8 text-xs font-semibold text-slate-300"
                          >
                            Cancel Edit
                          </button>
                        )}
                        <button
                          type="submit"
                          className="min-h-[36px] px-4 rounded-xl bg-[var(--rx-accent)] hover:opacity-90 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{vmEditingId ? 'Update Card' : 'Add Milestone Card'}</span>
                        </button>
                      </div>
                    </form>

                    {/* Existing Staged Cards */}
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {milestonesDraft.length === 0 ? (
                        <div className="rounded-xl bg-[var(--rx-surface)]/50 border border-white/8 p-3 text-xs text-slate-400 text-center">
                          No staff-pinned milestone cards yet. Add one above or publish an empty list to show auto-discovered hits only.
                        </div>
                      ) : (
                        milestonesDraft.map((item, idx) => (
                          <div
                            key={item.id}
                            className="rounded-xl bg-[var(--rx-surface)] border border-white/10 p-2.5 flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              {(item.episodeBanner || item.bannerImage || item.coverImage) && (
                                <img
                                  src={item.episodeBanner || item.bannerImage || item.coverImage}
                                  alt={item.animeTitle}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-12 rounded-lg object-cover shrink-0 border border-white/10"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-white truncate">
                                    {item.animeTitle}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/35 text-[10px] font-mono font-bold text-amber-300 shrink-0">
                                    ★ {item.rating.toFixed(1)} {item.ratingSource || 'IMDb'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400 truncate">
                                  {item.seasonEpisodeLabel}
                                  {item.hypeTag ? ` · ${item.hypeTag}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  milestonesDirtyRef.current = true;
                                  setMilestonesDraft((prev) => {
                                    if (idx <= 0) return prev;
                                    const copy = [...prev];
                                    [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                    return copy;
                                  });
                                }}
                                aria-label={`Move ${item.animeTitle} up`}
                                className="min-h-[30px] min-w-[28px] rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 flex items-center justify-center disabled:opacity-35"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === milestonesDraft.length - 1}
                                onClick={() => {
                                  milestonesDirtyRef.current = true;
                                  setMilestonesDraft((prev) => {
                                    if (idx >= prev.length - 1) return prev;
                                    const copy = [...prev];
                                    [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                                    return copy;
                                  });
                                }}
                                aria-label={`Move ${item.animeTitle} down`}
                                className="min-h-[30px] min-w-[28px] rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 flex items-center justify-center disabled:opacity-35"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setVmEditingId(item.id);
                                  setVmAnilistId(item.anilistId ? String(item.anilistId) : '');
                                  setVmTitle(item.animeTitle);
                                  setVmSeasonEp(item.seasonEpisodeLabel);
                                  setVmRating(String(item.rating));
                                  setVmSource(item.ratingSource === 'MAL' ? 'MAL' : 'IMDb');
                                  setVmHypeTag(item.hypeTag || '');
                                  setVmCover(item.coverImage || '');
                                  setVmBanner(item.episodeBanner || item.bannerImage || '');
                                  setVmInstagramUrl(item.instagramUrl || '');
                                }}
                                aria-label={`Edit ${item.animeTitle}`}
                                className="min-h-[30px] min-w-[28px] rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 hover:text-white flex items-center justify-center"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  milestonesDirtyRef.current = true;
                                  setMilestonesDraft((prev) => prev.filter((it) => it.id !== item.id));
                                }}
                                aria-label={`Delete ${item.animeTitle}`}
                                className="min-h-[30px] min-w-[28px] rounded-lg bg-white/8 hover:bg-rose-500/25 text-slate-300 hover:text-rose-300 flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                      <div className="min-w-0 flex-1">
                        {vmMsg && (
                          <p
                            className={`text-xs ${
                              vmMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {vmMsg.text}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={vmSaving}
                        onClick={() => {
                          setVmSaving(true);
                          setVmMsg(null);
                          void saveViralMilestones(milestonesDraft)
                            .then(() => {
                              milestonesDirtyRef.current = false;
                              setVmMsg({
                                ok: true,
                                text: `Published ${milestonesDraft.length} viral milestone cards to Home.`,
                              });
                            })
                            .catch((err) => {
                              const code =
                                typeof err === 'object' && err !== null && 'code' in err
                                  ? String((err as {code?: string}).code || '')
                                  : '';
                              const msgText =
                                code.includes('permission-denied')
                                  ? 'You do not have permission to publish Viral Milestones. Sign in with a Monarch or Sentinel account.'
                                  : err instanceof Error && !err.message.includes('{')
                                  ? err.message
                                  : 'Could not save Viral Milestones right now. Please try again.';
                              setVmMsg({ok: false, text: msgText});
                            })
                            .finally(() => setVmSaving(false));
                        }}
                        className="rx-pill-cta min-h-[40px] px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{vmSaving ? 'Publishing...' : 'Save Milestones'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* DRAWER 9: SPOTIFY INTEGRATION CONFIG (Monarch Only) */}
                {activeConsoleDrawer === 'spotify' && isOwner && (
                  <div className="space-y-4">
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Configure the global Spotify Developer App Client ID used across Ryuxy so all members can connect with one tap from Profile → Themes &amp; Playback without seeing raw credentials.
                    </p>

                    <div className="rounded-2xl bg-[var(--rx-surface)]/80 border border-white/10 p-4 space-y-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-white block">
                          Global Spotify Client ID
                        </label>
                        <input
                          type="text"
                          value={spotifyClientIdDraft}
                          onChange={(e) => setSpotifyClientIdDraft(e.target.value)}
                          placeholder="Paste Spotify Developer Client ID"
                          className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/12 px-3 text-xs font-mono text-white focus:outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/35 border border-white/10 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">
                            OAuth Redirect URI (Whitelist in Spotify Dashboard)
                          </div>
                          <div className="text-[11px] font-mono text-slate-200 truncate">
                            {getSpotifyRedirectUri()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard
                              .writeText(getSpotifyRedirectUri())
                              .then(() => {
                                setCopiedSpotifyRedirect(true);
                                if (spotifyCopyTimerRef.current !== null) {
                                  window.clearTimeout(spotifyCopyTimerRef.current);
                                }
                                spotifyCopyTimerRef.current = window.setTimeout(
                                  () => setCopiedSpotifyRedirect(false),
                                  1800
                                );
                              })
                              .catch(() => undefined);
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-white inline-flex items-center gap-1 shrink-0"
                        >
                          {copiedSpotifyRedirect ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedSpotifyRedirect ? 'Copied' : 'Copy URI'}</span>
                        </button>
                      </div>

                      {spotifyConfigMsg && (
                        <p
                          className={`text-xs ${
                            spotifyConfigMsg.ok ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {spotifyConfigMsg.text}
                        </p>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={savingSpotifyConfig}
                          onClick={() => {
                            setSavingSpotifyConfig(true);
                            setSpotifyConfigMsg(null);
                            void saveSpotifyIntegrationConfig(spotifyClientIdDraft)
                              .then(() => {
                                setSpotifyConfigMsg({
                                  ok: true,
                                  text: spotifyClientIdDraft.trim()
                                    ? 'Global Spotify Client ID saved for all members.'
                                    : 'Global Spotify Client ID cleared.',
                                });
                              })
                              .catch((err) => {
                                setSpotifyConfigMsg({
                                  ok: false,
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Could not save Spotify config.',
                                });
                              })
                              .finally(() => setSavingSpotifyConfig(false));
                          }}
                          className="rx-pill-cta min-h-[40px] px-5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-60"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{savingSpotifyConfig ? 'Saving...' : 'Save Spotify Config'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Creator Credit Footer */}
      <footer className="pt-4 border-t border-white/8 text-center">
        <p className="text-xs font-medium text-slate-400">Created by: Nilesh Parmar</p>
      </footer>

      {isStaff && linkModalOpen && (
        <DirectLinkModal
          open={linkModalOpen}
          editingLink={editingLink}
          presetSubmission={approvingSubmission}
          presetMediaType={linkMediaTab}
          onClose={() => {
            setLinkModalOpen(false);
            setEditingLink(null);
            setApprovingSubmission(null);
          }}
          onSave={async (input: DirectLinkInput, editingId?: string) => {
            if (approvingSubmission) {
              await approveCommunityLink(approvingSubmission.submissionId, input);
              setApprovingSubmission(null);
            } else if (editingId && isAdmin) {
              await updateDirectLink(editingId, input);
            } else {
              await addDirectLink(input);
            }
          }}
        />
      )}

      {importerOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/80 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Opening Importer…" />
            </div>
          }
        >
          <WatchlistImporterModal open={importerOpen} onClose={() => setImporterOpen(false)} />
        </Suspense>
      )}
      {wrappedOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/85 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Preparing Wrapped…" />
            </div>
          }
        >
          <RyuxyWrappedModal
            open={wrappedOpen}
            initialMode={wrappedPeriod}
            onClose={() => setWrappedOpen(false)}
          />
        </Suspense>
      )}
      {ranksGuideOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/80 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Loading Levels & XP…" />
            </div>
          }
        >
          <RanksXpGuideModal
            open={ranksGuideOpen}
            onClose={() => setRanksGuideOpen(false)}
            xpStats={xpStats}
          />
        </Suspense>
      )}
      {analyticsPageOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/90 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Analyzing vault…" />
            </div>
          }
        >
          <TasteAnalyticsPage
            open={analyticsPageOpen}
            onClose={() => setAnalyticsPageOpen(false)}
            contentMix={contentMix}
            entries={watchlistArray}
            streakDays={monthlyWrappedStats.streak}
            onOpenWrapped={() => setWrappedOpen(true)}
          />
        </Suspense>
      )}
      {editingProfile && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[95] bg-[#07090f]/90 flex items-center justify-center">
              <RyuxyLoader variant="section" caption="Opening Editor…" />
            </div>
          }
        >
          <EditProfileModal
            open={editingProfile}
            initialProfile={currentUserProfile}
            bannerSuggestionTitles={watchlistArray.slice(0, 6).map((w) => w.title)}
            earnedTop5Badges={myGlobalTop5Badges}
            initialFocusSection={editProfileFocus}
            isListPublic={isListPublic}
            savingPrivacy={savingPrivacy}
            lifetimeLevel={lifetimeInfo.level}
            isMonarch={isMonarchAccount}
            isSentinel={
              !isMonarchAccount &&
              (userRole === 'admin' || userRole === 'sentinel' || isAdmin)
            }
            onToggleListPublic={() => {
              setSavingPrivacy(true);
              void setIsListPublic(!isListPublic).finally(() => setSavingPrivacy(false));
            }}
            onClose={() => {
              setEditingProfile(false);
              setEditProfileFocus(null);
            }}
            checkUsernameAvailable={checkUsernameAvailable}
            onSave={async (payload: EditProfilePayload) => {
              await updateUserProfile(payload);
              setProfileMsg({ok: true, text: 'Profile saved and synced!'});
            }}
          />
        </Suspense>
      )}
      {Boolean(rankCardPreview) && (
        <ShareCardPreviewModal
          open={Boolean(rankCardPreview)}
          blob={rankCardPreview?.blob ?? null}
          fileName={rankCardPreview?.fileName ?? 'ryuxy-level-card.png'}
          title={rankCardPreview?.title ?? ''}
          shareText={rankCardPreview?.shareText ?? ''}
          heading="Level Share Card"
          onClose={() => setRankCardPreview(null)}
        />
      )}

      {deleteModalOpen &&
        user &&
        createPortal(
          <div
            className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !deletingAccount) {
                setDeleteModalOpen(false);
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Delete Ryuxy Account"
              className="w-full max-w-md rounded-2xl bg-[var(--rx-surface)] border border-rose-500/35 shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-rose-950/30">
                <div className="flex items-center gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
                  <h3 className="font-display text-base font-bold text-white">
                    Delete Ryuxy Account
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => !deletingAccount && setDeleteModalOpen(false)}
                  aria-label="Close delete account dialog"
                  className="w-8 h-8 rounded-full bg-white/8 hover:bg-white/15 text-slate-300 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="rounded-xl bg-rose-500/10 border border-rose-400/25 p-3.5 text-xs text-rose-100 leading-relaxed space-y-1.5">
                  <p className="font-semibold">This action is permanent and cannot be undone.</p>
                  <p className="text-rose-200/85">
                    Deleting your account will erase your profile, username reservation, watchlists, custom lists, friendships, local storage caches, and Firebase Auth login.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-300">
                    Type <span className="font-mono text-rose-300">DELETE</span> to confirm
                  </label>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="DELETE"
                    disabled={deletingAccount}
                    className="w-full min-h-[42px] rounded-xl bg-[var(--rx-bg)] border border-white/15 px-3 text-sm font-mono text-white focus:outline-none focus:border-rose-400"
                  />
                </div>

                {deleteNeedsReauth && (
                  <div className="rounded-xl bg-[var(--rx-bg)]/85 border border-white/12 p-3.5 space-y-3">
                    <div className="text-xs font-semibold text-white">
                      Verify your identity to proceed
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {linkedProviderStatus.googleConnected && (
                        <button
                          type="button"
                          onClick={() => setReauthMethod('google')}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border ${
                            reauthMethod === 'google'
                              ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          Google
                        </button>
                      )}
                      {linkedProviderStatus.emailPasswordLinked && (
                        <button
                          type="button"
                          onClick={() => setReauthMethod('email')}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border ${
                            reauthMethod === 'email'
                              ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          Email &amp; Password
                        </button>
                      )}
                      {linkedProviderStatus.phonePinLinked && (
                        <button
                          type="button"
                          onClick={() => setReauthMethod('phone')}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border ${
                            reauthMethod === 'phone'
                              ? 'bg-[var(--rx-accent)] border-[var(--rx-accent)] text-white'
                              : 'bg-white/5 border-white/10 text-slate-300'
                          }`}
                        >
                          Mobile + PIN
                        </button>
                      )}
                    </div>

                    {reauthMethod === 'google' && (
                      <button
                        type="button"
                        onClick={() => void handleReauthAndDelete()}
                        disabled={
                          deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'
                        }
                        className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {deletingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Verify with Google &amp; Delete Forever</span>
                      </button>
                    )}

                    {reauthMethod === 'email' && (
                      <form onSubmit={(e) => void handleReauthAndDelete(e)} className="space-y-2">
                        <input
                          type="email"
                          value={reauthEmail}
                          onChange={(e) => setReauthEmail(e.target.value)}
                          placeholder="Account email"
                          required
                          className="w-full min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-rose-400"
                        />
                        <input
                          type="password"
                          value={reauthPassword}
                          onChange={(e) => setReauthPassword(e.target.value)}
                          placeholder="Account password"
                          required
                          className="w-full min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs text-white focus:outline-none focus:border-rose-400"
                        />
                        <button
                          type="submit"
                          disabled={
                            deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'
                          }
                          className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {deletingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Verify &amp; Delete Forever</span>
                        </button>
                      </form>
                    )}

                    {reauthMethod === 'phone' && (
                      <form onSubmit={(e) => void handleReauthAndDelete(e)} className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={reauthCountryCode}
                            onChange={(e) => setReauthCountryCode(e.target.value)}
                            placeholder="+91"
                            maxLength={5}
                            required
                            aria-label="Country code"
                            className="w-20 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-2 text-xs font-mono text-white text-center focus:outline-none focus:border-rose-400"
                          />
                          <input
                            type="tel"
                            value={reauthPhone}
                            onChange={(e) => setReauthPhone(e.target.value)}
                            placeholder="Mobile number"
                            required
                            className="flex-1 min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white focus:outline-none focus:border-rose-400"
                          />
                        </div>
                        <input
                          type="password"
                          inputMode="numeric"
                          value={reauthPin}
                          onChange={(e) => setReauthPin(e.target.value)}
                          placeholder="6-digit PIN"
                          minLength={6}
                          required
                          className="w-full min-h-[38px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white focus:outline-none focus:border-rose-400"
                        />
                        <button
                          type="submit"
                          disabled={
                            deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'
                          }
                          className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {deletingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Verify &amp; Delete Forever</span>
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {deleteError && (
                  <p className="text-xs text-rose-400 flex items-start gap-1.5">
                    <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>{deleteError}</span>
                  </p>
                )}

                {!deleteNeedsReauth && (
                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setDeleteModalOpen(false)}
                      disabled={deletingAccount}
                      className="min-h-[40px] px-4 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-semibold text-slate-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAccount()}
                      disabled={
                        deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'
                      }
                      className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white inline-flex items-center gap-2 disabled:opacity-50"
                    >
                      {deletingAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Delete Forever</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {fullGuideOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[105] bg-[var(--rx-bg)] flex flex-col overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Ryuxy Complete Feature Handbook"
          >
            {/* Sticky Full-Screen App Guide Header */}
            <header className="px-4 sm:px-6 py-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] border-b border-white/10 bg-[#0D101B] space-y-3 shrink-0">
              <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setFullGuideOpen(false)}
                    aria-label="Back to Profile"
                    className="min-h-[36px] px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                      Ryuxy App Guide ({APP_GUIDE_FEATURES.length} Features)
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFullGuideOpen(false)}
                  aria-label="Close handbook"
                  className="w-8 h-8 rounded-full bg-white/8 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-w-5xl mx-auto space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={guideQuery}
                    onChange={(e) => setGuideQuery(e.target.value)}
                    placeholder="Search features (e.g., Manga, Spotify, IMDb, Trivia, Lock)..."
                    className="w-full min-h-[40px] rounded-xl bg-[var(--rx-bg)] border border-white/12 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                  />
                </div>

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {APP_GUIDE_CATEGORIES.map((cat) => {
                    const active = guideCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setGuideCategory(cat.id)}
                        className={`min-h-[32px] px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                          active
                            ? 'rx-pill-cta border-transparent text-white'
                            : 'bg-[var(--rx-bg)]/80 border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <div className="max-w-5xl mx-auto">
                {filteredGuideFeatures.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    No handbook entries matched &ldquo;{guideQuery}&rdquo;. Clear your search or switch categories.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {filteredGuideFeatures.map((feat) => {
                      const FeatureIcon = feat.icon;
                      return (
                        <article
                          key={feat.id}
                          className="py-5 first:pt-1 space-y-2.5"
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/35 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0 mt-0.5">
                              <FeatureIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <h3 className="text-sm font-semibold text-white leading-snug">
                                {feat.title}
                              </h3>
                              <div className="text-[11px] font-mono text-[var(--rx-accent-text)] mt-0.5 truncate">
                                {feat.location}
                              </div>
                            </div>
                          </div>
                          <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed pl-1">
                            {feat.lines.map((line, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--rx-accent-bright)]/80 shrink-0 mt-1.5" />
                                <span>{line}</span>
                              </li>
                            ))}
                          </ul>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {helpModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[106] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setHelpModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Help and Support"
              className="w-full sm:max-w-xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--rx-surface)] text-[var(--rx-text)] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.88)] overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="sm:hidden w-10 h-1 rounded-full bg-white/15 mx-auto mt-2.5 shrink-0"
              />

              <header className="px-5 pt-4 pb-3.5 border-b border-slate-200 dark:border-white/[0.06] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-amber-500/12 flex items-center justify-center shrink-0">
                    <HelpCircle className="w-4.5 h-4.5 text-amber-600 dark:text-amber-300" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                      Help &amp; Support
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Quick troubleshooting, bug reports &amp; diagnostics
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpModalOpen(false)}
                  aria-label="Close Help and Support"
                  className="min-h-[40px] min-w-[40px] rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </header>

              <div className="flex-1 overflow-y-auto px-5 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-6">
                {/* 1. Quick Troubleshooting (4 expandable FAQs) */}
                <section className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    Quick Troubleshooting
                  </div>
                  <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06] rounded-2xl bg-[var(--rx-bg)]">
                    {HELP_TROUBLESHOOTING_FAQS.map((faq, idx) => {
                      const isOpen = helpFaqOpenIndex === idx;
                      return (
                        <div key={faq.question}>
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() =>
                              setHelpFaqOpenIndex((cur) => (cur === idx ? null : idx))
                            }
                            className="w-full min-h-[46px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                          >
                            <span className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white leading-snug">
                              {faq.question}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                                isOpen ? 'rotate-180 text-[var(--rx-accent-bright)]' : ''
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <div className="px-4 pb-3.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {faq.answer}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* 2. Send Feedback / Report a Bug */}
                <section className="pt-5 border-t border-slate-200 dark:border-white/[0.06] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                      <Bug className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                      <span>Send Feedback / Report a Bug</span>
                    </div>
                    <div className="flex items-center gap-1 bg-[var(--rx-bg)] p-0.5 rounded-lg border border-slate-200/80 dark:border-white/[0.06]">
                      {(
                        [
                          {id: 'bug', label: 'Bug'},
                          {id: 'stream', label: 'Stream / Link'},
                          {id: 'feature', label: 'Idea'},
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setHelpIssueCategory(cat.id)}
                          className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                            helpIssueCategory === cat.id
                              ? 'bg-[var(--rx-surface)] text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const themeLabel = getThemeMeta(preferences.theme).name;
                      const platformLabel = isNativeAndroid
                        ? `Android (${Capacitor.getPlatform()})`
                        : 'Web / PWA';
                      const versionLabel = installedVersion || APP_VERSION;
                      const categoryLabel =
                        helpIssueCategory === 'bug'
                          ? 'Bug Report'
                          : helpIssueCategory === 'stream'
                          ? 'Stream / Link Issue'
                          : 'Feature Idea';
                      const description =
                        helpIssueText.trim() || 'No extra details entered.';
                      const reportBody = [
                        `[${categoryLabel}]`,
                        description,
                        '',
                        `Diagnostics: ${versionLabel} (${BUILD_DATE}) · ${themeLabel} (${preferences.bgMode}) · ${platformLabel}`,
                      ].join('\n');
                      let copied = false;
                      try {
                        if (navigator.clipboard?.writeText) {
                          await navigator.clipboard.writeText(reportBody);
                          copied = true;
                        }
                      } catch {
                        copied = false;
                      }
                      const supportTarget =
                        (communityLinks.telegram && isSafeExternalUrl(communityLinks.telegram)
                          ? communityLinks.telegram
                          : '') ||
                        (communityLinks.discord && isSafeExternalUrl(communityLinks.discord)
                          ? communityLinks.discord
                          : '') ||
                        `https://github.com/${GITHUB_RELEASE_REPO}/issues/new?title=${encodeURIComponent(
                          `[${categoryLabel}] ${description.slice(0, 72)}`
                        )}&body=${encodeURIComponent(reportBody)}`;
                      setHelpFeedbackNotice({
                        ok: true,
                        text: copied
                          ? 'Report & diagnostics copied — opening support channel.'
                          : 'Opening support channel with your diagnostics.',
                      });
                      if (helpFeedbackTimerRef.current !== null) {
                        window.clearTimeout(helpFeedbackTimerRef.current);
                      }
                      helpFeedbackTimerRef.current = window.setTimeout(
                        () => setHelpFeedbackNotice(null),
                        4000
                      );
                      void openExternalReaderUrl(supportTarget);
                    }}
                    className="space-y-2.5"
                  >
                    <textarea
                      rows={3}
                      value={helpIssueText}
                      onChange={(e) => setHelpIssueText(e.target.value)}
                      placeholder="Describe what happened, the title or screen involved, or what you'd like improved..."
                      className="w-full rounded-2xl bg-[var(--rx-bg)] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-white/10 focus:outline-none focus:border-[var(--rx-accent)] resize-none"
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        className="rx-pill-cta min-h-[42px] px-4 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Report</span>
                      </button>

                      {communityLinks.telegram && isSafeExternalUrl(communityLinks.telegram) && (
                        <button
                          type="button"
                          onClick={() => void openExternalReaderUrl(communityLinks.telegram)}
                          className="min-h-[42px] px-3.5 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 text-xs font-semibold text-sky-700 dark:text-sky-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Send className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
                          <span>Telegram</span>
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </button>
                      )}

                      {communityLinks.discord && isSafeExternalUrl(communityLinks.discord) && (
                        <button
                          type="button"
                          onClick={() => void openExternalReaderUrl(communityLinks.discord)}
                          className="min-h-[42px] px-3.5 rounded-xl bg-indigo-500/12 hover:bg-indigo-500/20 text-xs font-semibold text-indigo-700 dark:text-indigo-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-300" />
                          <span>Discord</span>
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </button>
                      )}
                    </div>

                    {helpFeedbackNotice && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{helpFeedbackNotice.text}</span>
                      </p>
                    )}
                  </form>
                </section>

                {/* 3. Diagnostics & Updates */}
                <section className="pt-5 border-t border-slate-200 dark:border-white/[0.06] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                        Diagnostics &amp; Updates
                      </div>
                      <div className="mt-1 text-xs text-slate-600 dark:text-slate-200 font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {installedVersion || APP_VERSION}
                        </span>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                          ·
                        </span>
                        <span>{getThemeMeta(preferences.theme).name}</span>
                        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                          ·
                        </span>
                        <span>{isNativeAndroid ? 'Android APK' : 'Web / PWA'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const diagText = [
                          `Ryuxy Version: ${installedVersion || APP_VERSION} (Build ${BUILD_DATE})`,
                          `Theme: ${getThemeMeta(preferences.theme).name} (${preferences.theme} / ${preferences.bgMode})`,
                          `Platform: ${isNativeAndroid ? 'Android Native APK' : 'Web / PWA'}`,
                          `Service Worker: ${swActive ? 'Active' : 'Inactive'}`,
                          `Signed In: ${user ? 'Yes' : 'Guest'}`,
                        ].join('\n');
                        try {
                          if (navigator.clipboard?.writeText) {
                            await navigator.clipboard.writeText(diagText);
                            setCopiedDiagnostics(true);
                            if (helpDiagTimerRef.current !== null) {
                              window.clearTimeout(helpDiagTimerRef.current);
                            }
                            helpDiagTimerRef.current = window.setTimeout(
                              () => setCopiedDiagnostics(false),
                              2200
                            );
                          }
                        } catch {
                          // ignore clipboard failures
                        }
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {copiedDiagnostics ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-emerald-700 dark:text-emerald-300">
                            Copied Diagnostics
                          </span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
                          <span>Copy Diagnostics</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={checkingUpdates}
                      onClick={() => void checkForUpdates()}
                      className="min-h-[42px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 text-[var(--rx-accent-bright)] ${
                          checkingUpdates ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {checkingUpdates ? 'Checking...' : 'Check for Updates'}
                      </span>
                    </button>

                    {hasUpdate && (
                      <button
                        type="button"
                        onClick={() => {
                          setHelpModalOpen(false);
                          openUpdateModal();
                        }}
                        className="rx-pill-cta min-h-[42px] px-3.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Update Available</span>
                      </button>
                    )}
                  </div>

                  {!checkingUpdates &&
                    (updateCheckError || swStatusMessage || latestRelease) && (
                      <p
                        className={`text-[11px] ${
                          updateCheckError
                            ? 'text-rose-600 dark:text-rose-300'
                            : hasUpdate
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {updateCheckError
                          ? updateCheckError
                          : hasUpdate && latestRelease?.tagName
                          ? `New version ${latestRelease.tagName} is ready.`
                          : swStatusMessage ||
                            `Up to date on ${installedVersion || APP_VERSION}.`}
                      </p>
                    )}
                </section>
              </div>
            </div>
          </div>,
          document.body
        )}

      {isOwner &&
        migrateTargetMember &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="monarch-migrate-title"
            className="fixed inset-0 z-[115] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-0 sm:p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !migratingSourceAccount) {
                setMigrateTargetMember(null);
              }
            }}
          >
            <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[var(--rx-surface)] border border-white/12 shadow-[0_24px_80px_-12px_rgba(0,0,0,0.85)] overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                    <Crown className="w-4 h-4 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="monarch-migrate-title"
                      className="text-sm font-bold text-white truncate"
                    >
                      Migrate Account Data to Monarch
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      1-tap merge of Watchlist, Manga, Extensions &amp; XP
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={migratingSourceAccount}
                  onClick={() => setMigrateTargetMember(null)}
                  className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-slate-300 disabled:opacity-50"
                  aria-label="Close migration modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="rounded-2xl bg-[var(--rx-bg)]/85 border border-white/10 p-3.5 flex items-center gap-3">
                  {(() => {
                    const srcPhoto = resolveSafeMemberAvatar(
                      migrateTargetMember.uid,
                      migrateTargetMember.photoURL || migrateTargetMember.avatar,
                      user?.uid,
                      activeAvatarUrl
                    );
                    return srcPhoto ? (
                      <img
                        src={srcPhoto}
                        alt={migrateTargetMember.displayName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-white/15 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-amber-500/20 text-amber-200 font-bold text-sm flex items-center justify-center shrink-0">
                        {(migrateTargetMember.displayName || 'R').charAt(0).toUpperCase()}
                      </div>
                    );
                  })()}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-white truncate">
                        {migrateTargetMember.displayName}
                      </span>
                      {migrateTargetMember.username && (
                        <span className="text-[11px] font-mono text-amber-300 truncate shrink-0">
                          @{migrateTargetMember.username}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      Source UID: {migrateTargetMember.uid}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-300 tabular-nums">
                      {(migrateTargetMember.lifetimeXP ?? migrateTargetMember.xp ?? 0).toLocaleString()} XP ·{' '}
                      {migrateTargetMember.episodesWatched || 0} ep ·{' '}
                      {migrateTargetMember.chaptersRead || 0} ch
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-amber-500/8 border border-amber-400/20 px-3.5 py-2.5 text-[11px] text-slate-200 space-y-1">
                  <p>
                    All Anime, Manga chapters, Cinema, Books, Suwayomi repos/extensions, monthly activity, and XP progress will merge into{' '}
                    <span className="font-semibold text-white">
                      {currentUserProfile.displayName}
                    </span>{' '}
                    (preserving your Monarch role, handle, and higher progress).
                  </p>
                  <p className="text-amber-200/90">
                    The source account is deleted <strong>only after</strong> merged data and Monarch stats finish syncing with zero errors.
                  </p>
                </div>

                <label className="flex items-start gap-2.5 rounded-2xl bg-white/[0.03] border border-white/[0.08] px-3.5 py-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={migrateCopyMedia}
                    disabled={migratingSourceAccount}
                    onChange={(e) => setMigrateCopyMedia(e.target.checked)}
                    className="mt-0.5 rounded border-white/25 bg-black/40 accent-[var(--rx-accent)]"
                  />
                  <span className="text-xs text-slate-200 leading-relaxed">
                    Also copy source profile photo &amp; bio to my Monarch profile
                  </span>
                </label>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    disabled={migratingSourceAccount}
                    onClick={() => void handleExecuteMonarchMigration(true)}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-xs font-bold text-white inline-flex items-center justify-center gap-2 shadow-lg disabled:opacity-60 cursor-pointer"
                  >
                    {migratingSourceAccount ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    <span>
                      {migratingSourceAccount
                        ? 'Migrating & Syncing...'
                        : 'Migrate & Delete Source Account'}
                    </span>
                  </button>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={migratingSourceAccount}
                      onClick={() => void handleExecuteMonarchMigration(false)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/12 text-xs font-semibold text-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      Migrate Only (Keep Source)
                    </button>
                    <button
                      type="button"
                      disabled={migratingSourceAccount}
                      onClick={() => setMigrateTargetMember(null)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-transparent hover:bg-white/[0.06] border border-white/10 text-xs font-semibold text-slate-300 disabled:opacity-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {adminToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-[120] rounded-2xl border px-4 py-3 shadow-2xl flex items-center gap-2.5 text-xs font-semibold ${
            adminToast.ok
              ? 'bg-emerald-950/90 border-emerald-400/40 text-emerald-100'
              : 'bg-rose-950/90 border-rose-400/40 text-rose-100'
          }`}
        >
          {adminToast.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span className="flex-1">{adminToast.text}</span>
          <button
            type="button"
            onClick={() => setAdminToast(null)}
            className="text-white/70 hover:text-white px-1"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
