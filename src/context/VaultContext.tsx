import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {Capacitor} from '@capacitor/core';
import {StatusBar, Style} from '@capacitor/status-bar';
import {User, onAuthStateChanged, updateProfile} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {syncAiringNotifications} from '../services/notifications';
import {HAPTIC_COMPLETE_PATTERN, triggerHaptic} from '../services/haptics';
import {scheduleLocalStorageWrite} from '../services/debouncedStorage';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {
  isOngoingReleaseStatus,
  resolveEffectiveTotalUnits,
  resolveProgressOnManualStatusChange,
  resolveWatchStatusOnProgressChange,
} from '../utils/watchProgress';
import {
  ADMIN_OWNER_EMAIL,
  LinkedProviderStatus,
  OperationType,
  auth,
  clearUserLocalCaches,
  db,
  deleteCurrentFirebaseUser,
  ensureAuthPersistenceReady,
  formatAuthErrorMessage,
  formatFirestoreErrorMessage,
  getLinkedProviderStatus,
  getSanitizedLinkedProviders,
  getUserAvatarStorageKey,
  handleFirestoreError,
  isOwnerAuthUser,
  isQuotaExceededError,
  isSyntheticPhoneEmail,
  isTransientFirestoreError,
  normalizeStaffRole,
  resolvePrimaryEmail,
  signInWithGooglePopup,
  signOutAccount,
  unlinkPhonePinFromCurrentUser,
} from '../lib/firebase';
import {
  fetchMediaDetail,
  getPreferredTitle,
  isMangaMedia,
} from '../services/anilist';
import {
  loadUserCacheFromIdb,
  removeUserCacheFromIdb,
  saveUserCacheToIdb,
} from '../services/idbCache';
import {isBookMedia, isCinemaMedia} from '../services/mediaUtils';
import {getAllOfflineBooks, updateOfflineBookProgress} from '../services/offlineBooks';
import {
  GlobalPrestigeBadge,
  NAMED_LEVEL_UNLOCK_THRESHOLDS,
  computeCategoryBreakdown,
  computeGlobalTop5Badges,
  filterUserPrivateProfileFields,
  getDisallowedUserPrivateProfileKeys,
  getEffectiveUserRole,
  isSafeBackupUrl,
  normalizeDecadeFloor,
  parseAndValidateVaultBackup,
  resolveInitialCelebratedMilestoneLevel,
  resolveInitialCelebratedNamedLevel,
  sanitizeBackupUrl,
  serializeFullVaultBackup,
  shouldTriggerDecadeMilestone,
  shouldTriggerNamedLevelUnlock,
} from '../services/part2Logic';
import {
  APP_VERSION,
  DISPLAY_SCALE_STORAGE_KEY,
  FONT_OPTIONS,
  apiUrl,
  applyDisplayScaleToDocument,
  applyThemeToDocument,
  computeEffectiveXp,
  computeLifetimeLevel,
  computeMinimumEarnedXpFromWatchlist,
  computeStreakMilestoneXp,
  getCumulativeXpForLevel,
  getLevelTitle,
  getRememberedThemeForMode,
  getStoredCinemaKeys,
  getStoredDisplayScale,
  getThemeMeta,
  normalizeDisplayScale,
  normalizeThemeId,
  rememberThemeForMode,
  saveStoredCinemaKeys,
} from '../services/appMeta';
import {
  DEFAULT_KEIYOUSHI_REPO,
  deriveExtensionRepoName,
  installSuwayomiExtension,
  normalizeExtensionRepoUrl,
  syncSavedExtensionsOnBoot,
  uninstallSuwayomiExtension,
} from '../services/suwayomi';
import {computeTopGenresByMedium} from '../components/ContentMixDonut';
import {
  CINEMA_SEARCH_TEMPLATES,
  DEFAULT_MANGA_EXTENSIONS,
  DEFAULT_SEARCH_TEMPLATES,
  deriveLinkAudioTracks,
  deriveTemplateAudioTracks,
  normalizeLanguageCategory,
  sanitizeActiveSearchTemplates,
  sanitizeAudioTracks,
  tracksToLegacyLanguageCategory,
} from '../services/sheets';
import {
  COMPLETION_ROLLBACK_WINDOW_MS,
  computeSyncedEpisodeTotal,
  evaluateXpLedgerMutation,
  findWatchlistDuplicateGroups,
  getCompletionBonusXp,
  getXpPerUnit,
  mergeDuplicateWatchlistGroup,
  mergeEpisodeJournals,
  normalizeWatchlistDedupeKey,
  normalizeXpTitleKey,
} from '../services/part3Logic';
export {normalizeWatchlistDedupeKey};
import {setSyncedSpotifyClientId} from '../services/spotifyAuth';
import {
  clearPendingWidgetIncrements,
  readPendingWidgetIncrements,
  syncRankWidgetData,
  syncWatchingWidgetData,
} from '../services/widgetSync';
import {
  getStoredPreferredMusicApp,
  normalizePreferredMusicApp,
  saveStoredPreferredMusicApp,
} from '../services/musicPlayer';
import {
  ActivityItem,
  ActivityReaction,
  ActivityReactionEmoji,
  AdminRecord,
  AnimeMedia,
  AnimeRequest,
  ArenaHighScore,
  AudioTrackOption,
  BrokenLinkReport,
  CommunityLinks,
  CommunityMessage,
  ContentMix,
  CountryCode,
  CurrentlyWatchingSummary,
  CustomList,
  DirectLink,
  DirectLinkInput,
  EpisodeJournalEntry,
  FavoriteSlot,
  FontPreset,
  FriendProfile,
  FriendRequestRecord,
  FriendshipRecord,
  GlobalAnnouncement,
  GroupWatchlistEntry,
  HeroSpotlightOverride,
  LinkSubmission,
  MangaExtension,
  MediaFormat,
  MediaType,
  MonthlyActivityEntry,
  PollVote,
  PreferredMusicApp,
  ProfileReport,
  ReferralRecord,
  SearchSiteTemplate,
  SharedWatchlist,
  StaffLog,
  StaffRole,
  StaffSettings,
  SuwayomiExtensionRepo,
  SystemRolesConfig,
  TopGenresByMedium,
  TriviaDailyState,
  UserPreferences,
  UserWatchlistSummaryItem,
  WatchPoll,
  WatchPollOption,
  WatchStatus,
  WatchlistEntry,
  XpHighWaterLedger,
  XpLedgerEntry,
  XpStats,
} from '../types/anime';
import {
  computeRebalancedLifetimeXp,
  evaluateOneTimeRatingXp,
  getCrossedSequences,
  getSequenceByNumber,
  getSequenceByXp,
  type SequenceNumber,
  XP_APPROVED_LINK,
  XP_RATE_EPISODE,
  XP_RATE_TITLE,
  XP_REBALANCE_VERSION,
  XP_REFERRAL_INVITEE,
  XP_REFERRAL_REFERRER,
  XP_TRIVIA_DAILY_MAX,
} from '../services/xpConstants';

const DEFAULT_COMMUNITY_LINKS: CommunityLinks = {
  instagram: 'https://instagram.com',
  discord: 'https://discord.com',
  telegram: 'https://t.me',
};

interface BackupPayload {
  app: string;
  version: string;
  exportedAt: string;
  preferences: Omit<UserPreferences, 'aiApiKey'>;
  mangaExtensions: MangaExtension[];
  watchlist: WatchlistEntry[];
}

export type FeaturedTop5Category = 'overall' | 'anime' | 'manga' | 'cinema' | 'arena';

const VALID_FEATURED_TOP5_CAT_SET = new Set<string>([
  'overall',
  'anime',
  'manga',
  'cinema',
  'arena',
]);

function sanitizeFeaturedTop5Categories(raw: unknown): FeaturedTop5Category[] {
  if (!Array.isArray(raw)) return [];
  const out: FeaturedTop5Category[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && VALID_FEATURED_TOP5_CAT_SET.has(item)) {
      const cat = item as FeaturedTop5Category;
      if (!out.includes(cat)) {
        out.push(cat);
        if (out.length >= 2) break;
      }
    }
  }
  return out;
}

export interface EditableProfileData {
  displayName: string;
  username: string;
  photoURL: string;
  bannerUrl?: string;
  mood: string;
  favoriteCharacter: string;
  topFavorites: FavoriteSlot[];
  featuredTop5Categories?: FeaturedTop5Category[];
}

interface OfflineMutation {
  id: string;
  kind: 'upsert' | 'remove';
  anilistId: number;
  anime?: AnimeMedia;
  patch?: Partial<WatchlistEntry>;
  previousEntry?: WatchlistEntry | null;
  logActivity?: boolean;
  createdAt: number;
}

export interface BulkImportItem {
  anime: AnimeMedia;
  status: WatchStatus;
  episodesWatched: number;
  rating: number | null;
}

export interface MonthlyWrappedStats {
  monthKey: string;
  monthLabel: string;
  titlesCompleted: number;
  episodesLogged: number;
  chaptersLogged: number;
  moviesLogged: number;
  booksLogged?: number;
  pagesLogged?: number;
  topGenre: string;
  streak: number;
}

export function computeAvailableEpisodeCap(
  media: {
    id?: number;
    type?: MediaType | null;
    mediaType?: MediaType | null;
    format?: MediaFormat | null;
    episodes?: number | null;
    chapters?: number | null;
    totalEpisodes?: number | null;
    status?: string | null;
    mediaStatus?: string | null;
    nextAiringEpisode?: {episode?: number | null} | null;
  },
  fallbackTotal?: number | null
): number | null {
  const mType = media.type ?? media.mediaType;
  const isBook =
    mType === 'BOOK' ||
    media.format === 'EPUB' ||
    media.format === 'PDF' ||
    media.format === 'BOOK';
  const isManga =
    !isBook &&
    (mType === 'MANGA' ||
      media.format === 'MANGA' ||
      media.format === 'NOVEL' ||
      media.format === 'ONE_SHOT');
  const rawTotal =
    (isBook || isManga ? media.chapters : media.episodes) ??
    media.totalEpisodes ??
    fallbackTotal ??
    null;
  const cleanTotal = resolveEffectiveTotalUnits({
    format: media.format,
    totalUnits: rawTotal,
  });
  if (media.format === 'MOVIE') {
    return cleanTotal !== null && cleanTotal > 1 ? cleanTotal : 1;
  }

  const status = media.status ?? media.mediaStatus ?? null;
  const nextAirEp =
    typeof media.nextAiringEpisode?.episode === 'number' &&
    Number.isFinite(media.nextAiringEpisode.episode)
      ? Math.round(media.nextAiringEpisode.episode)
      : null;

  if (status === 'RELEASING' && nextAirEp !== null && nextAirEp > 0) {
    const airedMax = Math.max(0, nextAirEp - 1);
    return cleanTotal !== null ? Math.min(cleanTotal, airedMax) : airedMax;
  }

  return cleanTotal;
}

export interface MonarchTelemetry {
  totalUsers: number;
  activeTodayCount: number;
  pendingBrokenLinks: number;
}

interface VaultContextValue {
  user: User | null;
  authReady: boolean;
  isAuthResolved: boolean;
  isCloudProfileSynced: boolean;
  pendingLevelMilestone: {
    level: number;
    sequenceNumber?: SequenceNumber;
    totalXp: number;
    levelTitle: string;
    isPreview?: boolean;
    isNamedLevelUnlock?: boolean;
    namedLevelThreshold?: number;
  } | null;
  ascensionQueue: SequenceNumber[];
  dismissLevelMilestone: () => void;
  skipAllAscensions: () => void;
  triggerLevelMilestonePreview: (targetLevel?: number, options?: {namedUnlock?: boolean; sequenceNumber?: SequenceNumber}) => void;
  globalTop5Badges: GlobalPrestigeBadge[];
  isOnline: boolean;
  pendingSyncCount: number;
  pendingOfflineCount: number;
  userRole: StaffRole;
  isOwner: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  isBanned: boolean;
  xpStats: XpStats;
  currentUserProfile: EditableProfileData;
  watchlist: Record<number, WatchlistEntry>;
  watchlistArray: WatchlistEntry[];
  watchlistLoaded: boolean;
  airedEpisodeCaps: Record<number, number>;
  groupWatchlist: GroupWatchlistEntry[];
  friendProfiles: FriendProfile[];
  activities: ActivityItem[];
  activityReactions: Record<string, ActivityReaction[]>;
  requests: AnimeRequest[];
  polls: WatchPoll[];
  pollVotes: Record<string, PollVote[]>;
  brokenLinkReports: BrokenLinkReport[];
  profileReports: ProfileReport[];
  searchTemplates: SearchSiteTemplate[];
  cinemaSearchTemplates: SearchSiteTemplate[];
  communityLinks: CommunityLinks;
  announcement: GlobalAnnouncement | null;
  directLinks: DirectLink[];
  allDirectLinks: DirectLink[];
  directLinksLoading: boolean;
  linkSubmissions: LinkSubmission[];
  pendingLinkSubmissions: LinkSubmission[];
  mangaExtensions: MangaExtension[];
  customLists: CustomList[];
  sharedWatchlists: SharedWatchlist[];
  arenaScores: ArenaHighScore[];
  staffSettings: StaffSettings;
  deletedUids: string[];
  sentinelUids: string[];
  adminRecords: AdminRecord[];
  staffLogs: StaffLog[];
  preferences: UserPreferences;
  activeAvatarUrl: string;
  hasServerAiKey: boolean;
  friendCode: string;
  referrals: ReferralRecord[];
  redeemedReferralCode: string;
  referralCount: number;
  referralXpEarned: number;
  redeemReferralCode: (code: string) => Promise<{referrerName: string}>;
  refreshReferrals: () => Promise<void>;
  contentMix: ContentMix;
  isListPublic: boolean;
  setIsListPublic: (isPublic: boolean) => Promise<void>;
  extensionRepos: SuwayomiExtensionRepo[];
  installedExtPkgs: string[];
  optionalTmdbKey: string;
  optionalOmdbKey: string;
  hiddenStreamSites: string[];
  triviaDaily: TriviaDailyState;
  monthlyActivity: Record<string, MonthlyActivityEntry>;
  monthlyWrappedStats: MonthlyWrappedStats;
  yearlyWrappedStats: MonthlyWrappedStats;
  allTimeWrappedStats: MonthlyWrappedStats;
  spotlightOverride: HeroSpotlightOverride | null;
  onboardingDone: boolean;
  publicProfileUid: string | null;
  openPublicProfile: (uid: string) => void;
  closePublicProfile: () => void;
  friendships: FriendshipRecord[];
  myFriendUids: string[];
  incomingFriendRequests: FriendRequestRecord[];
  outgoingFriendRequests: FriendRequestRecord[];
  signInPromptOpen: boolean;
  setSignInPromptOpen: (open: boolean) => void;
  signInReason: string;
  requestSignIn: (reason?: string) => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  linkedProviderStatus: LinkedProviderStatus;
  primaryEmail: string;
  refreshAuthUser: () => Promise<void>;
  unlinkPhonePin: () => Promise<void>;
  deleteAccount: (options?: {reauthenticated?: boolean}) => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  saveCinemaApiKeys: (keys: {tmdbKey: string; omdbKey: string}) => Promise<void>;
  addExtensionRepo: (url: string, name?: string) => Promise<void>;
  removeExtensionRepo: (id: string) => Promise<void>;
  installUserExtension: (pkgName: string, repoUrl?: string, apkUrl?: string) => Promise<boolean>;
  uninstallUserExtension: (pkgName: string) => Promise<boolean>;
  toggleHiddenStreamSite: (siteName: string) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  sendFriendRequest: (target: FriendProfile) => Promise<void>;
  acceptFriendRequest: (req: FriendRequestRecord) => Promise<void>;
  declineFriendRequest: (reqId: string) => Promise<void>;
  cancelFriendRequest: (reqId: string) => Promise<void>;
  removeFriend: (friendUid: string) => Promise<void>;
  setCustomAvatar: (url: string) => Promise<void>;
  checkUsernameAvailable: (username: string) => Promise<{available: boolean; reason?: string}>;
  updateUserProfile: (patch: Partial<EditableProfileData>) => Promise<void>;
  addMangaExtension: (name: string, urlTemplate: string) => void;
  toggleMangaExtension: (id: string) => void;
  removeMangaExtension: (id: string) => void;
  resetMangaExtensions: () => void;
  exportBackupJson: () => string;
  importBackupJson: (rawJson: string) => Promise<{importedCount: number}>;
  bulkImportWatchlist: (items: BulkImportItem[]) => Promise<{importedCount: number}>;
  upsertWatchlist: (
    anime: AnimeMedia,
    patch: Partial<
      Pick<
        WatchlistEntry,
        | 'status'
        | 'episodesWatched'
        | 'watchedEpisodeNumbers'
        | 'rating'
        | 'mustWatch'
        | 'customTags'
        | 'lastUsedSiteName'
        | 'lastUsedSiteUrl'
        | 'notes'
        | 'episodeJournal'
        | 'rewatchCount'
      >
    >,
    logActivity?: boolean
  ) => Promise<boolean>;
  incrementEpisode: (entry: WatchlistEntry, options?: {isReleasing?: boolean}) => Promise<void>;
  trackMangaChapterCompletion: (
    anime: AnimeMedia,
    chapterNumber: number
  ) => Promise<{xpEarned: number; completedSeries: boolean}>;
  toggleEpisodeNumber: (anime: AnimeMedia, episodeNumber: number) => Promise<void>;
  recordLastUsedSite: (media: AnimeMedia, siteName: string, siteUrl: string) => Promise<void>;
  updateWatchlistTags: (media: AnimeMedia, tags: string[]) => Promise<boolean>;
  removeFromWatchlist: (anilistId: number) => Promise<WatchlistEntry | null>;
  restoreWatchlistEntry: (entry: WatchlistEntry) => Promise<void>;
  mergeWatchlistDuplicates: () => Promise<number>;
  saveEpisodeJournal: (anime: AnimeMedia, entries: EpisodeJournalEntry[]) => Promise<boolean>;
  refreshWatchlistMetadata: (anilistId: number, freshMedia: AnimeMedia) => Promise<boolean>;
  spotifyClientId: string;
  saveSpotifyIntegrationConfig: (clientId: string) => Promise<void>;
  toastNotification: {
    id: number;
    message: string;
    tone: 'error' | 'info' | 'success';
    action?: {label: string; onClick: () => void};
  } | null;
  showToast: (
    message: string,
    tone?: 'error' | 'info' | 'success',
    options?: {durationMs?: number; action?: {label: string; onClick: () => void}}
  ) => void;
  dismissToast: () => void;
  syncPendingWidgetUpdates: () => Promise<void>;
  postReviewActivity: (
    anime: AnimeMedia,
    payload: {
      rating?: number | null;
      mustWatch: boolean;
      note: string;
      actionType?: ActivityItem['actionType'];
    }
  ) => Promise<boolean>;
  toggleActivityReaction: (activityId: string, emoji: ActivityReactionEmoji) => Promise<void>;
  submitAnimeRequest: (anime: AnimeMedia, requestNote: string) => Promise<boolean>;
  toggleRequestStatus: (req: AnimeRequest) => Promise<void>;
  deleteAnimeRequest: (requestId: string) => Promise<void>;
  createPoll: (question: string, options: WatchPollOption[]) => Promise<boolean>;
  votePoll: (pollId: string, optionId: string) => Promise<void>;
  deletePoll: (pollId: string) => Promise<void>;
  reportBrokenLink: (link: DirectLink, reason?: string) => Promise<boolean>;
  resolveBrokenLinkReport: (reportId: string) => Promise<void>;
  removeBrokenLinkAndResolve: (report: BrokenLinkReport) => Promise<void>;
  addDirectLink: (input: DirectLinkInput) => Promise<void>;
  updateDirectLink: (linkId: string, input: DirectLinkInput) => Promise<void>;
  deleteDirectLink: (linkId: string) => Promise<void>;
  submitCommunityLink: (input: {
    animeTitle: string;
    url: string;
    anilistId?: number;
    coverImage?: string;
    mediaType?: MediaType;
    audioTracks?: AudioTrackOption[];
  }) => Promise<boolean>;
  refreshLinkSubmissions: () => Promise<void>;
  approveCommunityLink: (submissionId: string, linkInput: DirectLinkInput) => Promise<void>;
  rejectCommunityLink: (submissionId: string) => Promise<void>;
  saveAdminSettings: (
    templates: SearchSiteTemplate[],
    extensions?: MangaExtension[],
    cinemaTemplates?: SearchSiteTemplate[]
  ) => Promise<void>;
  saveAnnouncement: (announcement: GlobalAnnouncement) => Promise<void>;
  saveCommunityLinks: (links: CommunityLinks) => Promise<void>;
  assignSentinel: (uid: string, label: string, slotIndex?: 0 | 1) => Promise<void>;
  revokeStaffRole: (uid: string) => Promise<void>;
  toggleBanUid: (uid: string, ban: boolean) => Promise<void>;
  adminDeleteUserAccount: (uid: string) => Promise<void>;
  adminUpdateMemberIdentity: (
    targetUid: string,
    patch: {displayName?: string; username?: string; forceTransferUsername?: boolean}
  ) => Promise<{displayName: string; username: string}>;
  refreshSocialDirectory: (force?: boolean) => Promise<void>;
  acquireScope: (scope: 'social' | 'admin' | 'lists') => () => void;
  forceCleanSyncCloudProfile: () => Promise<{
    lifetimeXP: number;
    friendCode: string;
    role: StaffRole;
  }>;
  reportUserProfile: (
    target: {uid: string; displayName: string; mood?: string},
    reason: string
  ) => Promise<boolean>;
  moderateUserProfile: (
    targetUid: string,
    options: {resetName?: boolean; clearBio?: boolean; reportId?: string}
  ) => Promise<void>;
  resolveProfileReport: (reportId: string) => Promise<void>;
  pinHeroSpotlight: (input: {
    anilistId: number;
    title: string;
    mediaType: MediaType;
    coverImage?: string;
    bannerImage?: string;
    customTagline?: string;
  }) => Promise<void>;
  clearHeroSpotlight: () => Promise<void>;
  fetchMonarchTelemetry: () => Promise<MonarchTelemetry>;
  createCustomList: (input: {
    name: string;
    emoji: string;
    accentColor: string;
    visibility: 'private' | 'friends';
  }) => Promise<CustomList | null>;
  toggleItemInCustomList: (listId: string, anilistId: number) => Promise<void>;
  deleteCustomList: (listId: string) => Promise<void>;
  createSharedWatchlist: (input: {
    title: string;
    description?: string;
    initialItem?: {
      anilistId: number;
      title: string;
      coverImage?: string;
      mediaType?: MediaType;
    };
  }) => Promise<void>;
  addToSharedWatchlist: (
    listId: string,
    item: {anilistId: number; title: string; coverImage?: string; mediaType?: MediaType}
  ) => Promise<void>;
  removeFromSharedWatchlist: (listId: string, anilistId: number) => Promise<void>;
  deleteSharedWatchlist: (listId: string) => Promise<void>;
  sendCommunityMessage: (input: {
    text: string;
    replyTo?: CommunityMessage | null;
    attachedMedia?: CommunityMessage['attachedMedia'];
  }) => Promise<boolean>;
  awardArenaXp: (xpDelta: number) => Promise<void>;
  awardTitleRatingXp: (mediaKey: string) => Promise<boolean>;
  awardEpisodeRatingXp: (mediaKey: string, epKey: string) => Promise<boolean>;
  setEpisodeRating: (anilistId: number, epKey: string, rating: number | null) => Promise<void>;
  recalculateXp: () => Promise<{lifetimeXP: number; breakdown: string}>;
  submitArenaScore: (input: {
    category: 'all' | 'ANIME' | 'MANGA' | 'CINEMA';
    score: number;
    xpEarned: number;
    correctCount: number;
    totalQuestions: number;
  }) => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

const OFFLINE_WATCHLIST_CACHE_KEY = 'ryuxy_watchlist_cache_v1';
const OFFLINE_QUEUE_KEY = 'ryuxy_offline_queue_v1';
const PREFERENCES_STORAGE_KEY = 'ryuxy_preferences_v1';
const MANGA_EXTENSIONS_KEY = 'ryuxy_manga_extensions_v1';
const LOCAL_PROFILE_META_KEY = 'ryuxy_profile_meta_v1';
const LOCAL_XP_KEY = 'ryuxy_xp_stats_v1';
const LOCAL_USER_SETTINGS_KEY = 'ryuxy_user_app_settings_v1';
const LOCAL_PUBLIC_SHELF_KEY = 'ryuxy_public_shelf_v1';
const LOCAL_ONBOARDING_KEY = 'ryuxy_onboarding_seen';
const LOCAL_FRIEND_PROFILES_CACHE_KEY = 'ryuxy_friend_profiles_v1';
const LOCAL_FRIENDSHIPS_CACHE_KEY = 'ryuxy_friendships_v1';
const LAST_UID_STORAGE_KEY = 'ryuxy_last_uid_v1';
const LOCAL_DIRECT_LINKS_CACHE_KEY = 'ryuxy_direct_links_cache_v1';
const LOCAL_DIRECT_LINKS_TS_KEY = 'ryuxy_direct_links_ts_v1';
const LOCAL_CUSTOM_LISTS_CACHE_KEY = 'ryuxy_custom_lists_v1';
const LOCAL_PENDING_PROFILE_SYNC_KEY = 'ryuxy_pending_profile_sync_v1';
const SOCIAL_CACHE_TTL_MS = 5 * 60 * 1000;
const DIRECT_LINKS_CACHE_TTL_MS = 30 * 60 * 1000;

function safeReadLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeReadLocalString(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function persistDirectLinksCache(list: DirectLink[]): void {
  try {
    localStorage.setItem(LOCAL_DIRECT_LINKS_CACHE_KEY, JSON.stringify(list.slice(0, 250)));
    localStorage.setItem(LOCAL_DIRECT_LINKS_TS_KEY, String(Date.now()));
  } catch {
    // ignore storage limits
  }
}

function persistCustomListsCache(list: CustomList[], uid?: string | null): void {
  const key = scopedStorageKey(LOCAL_CUSTOM_LISTS_CACHE_KEY, uid);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(0, 80)));
  } catch {
    // ignore storage limits
  }
}

function readLastUid(): string {
  try {
    return (localStorage.getItem(LAST_UID_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

function writeLastUid(uid: string | null): void {
  try {
    if (uid) localStorage.setItem(LAST_UID_STORAGE_KEY, uid);
    else localStorage.removeItem(LAST_UID_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function scopedStorageKey(base: string, uid?: string | null): string {
  return uid ? `${base}_${uid}` : '';
}

function getWatchlistIdbKey(uid?: string | null): string {
  return uid ? `watchlist_v2_${uid}` : '';
}

function compactFriendProfileForCache(fp: FriendProfile): FriendProfile {
  const safeAvatar =
    typeof fp.photoURL === 'string' && !fp.photoURL.startsWith('data:')
      ? fp.photoURL.slice(0, 500)
      : typeof fp.avatar === 'string' && !fp.avatar.startsWith('data:')
      ? fp.avatar.slice(0, 500)
      : undefined;
  return {
    ...fp,
    ...(safeAvatar ? {photoURL: safeAvatar, avatar: safeAvatar} : {photoURL: undefined, avatar: undefined}),
    topFavorites: Array.isArray(fp.topFavorites) ? fp.topFavorites.slice(0, 5) : [],
    featuredTop5Categories: sanitizeFeaturedTop5Categories(fp.featuredTop5Categories),
    currentlyWatching: Array.isArray(fp.currentlyWatching) ? fp.currentlyWatching.slice(0, 5) : [],
  };
}

function persistFriendProfilesCache(list: FriendProfile[], uid?: string | null): void {
  const key = scopedStorageKey(LOCAL_FRIEND_PROFILES_CACHE_KEY, uid);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(0, 250).map(compactFriendProfileForCache)));
  } catch {
    // ignore localStorage quota errors
  }
}

function persistFriendshipsCache(list: FriendshipRecord[], uid?: string | null): void {
  const key = scopedStorageKey(LOCAL_FRIENDSHIPS_CACHE_KEY, uid);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(0, 250)));
  } catch {
    // ignore localStorage quota errors
  }
}

interface LocalUserAppSettingsState {
  extensionRepos: SuwayomiExtensionRepo[];
  installedExtPkgs: string[];
  optionalTmdbKey: string;
  optionalOmdbKey: string;
  xpLedger: Record<string, XpLedgerEntry>;
  triviaDaily: TriviaDailyState;
  monthlyActivity: Record<string, MonthlyActivityEntry>;
  hiddenStreamSites: string[];
  preferredMusicApp: PreferredMusicApp;
  onboardingDone: boolean;
  lastCelebratedMilestoneLevel?: number;
  lastCelebratedNamedLevel?: number;
  lastCelebratedSequence?: number;
  awardedTitleKeys: string[];
  highestRewardedProgress: Record<string, number>;
  completedRewardedKeys: string[];
  completionTimestamps: Record<string, number>;
  ratedTitleKeys: string[];
  ratedEpisodeKeys: string[];
}

const DEFAULT_USER_APP_SETTINGS = (): LocalUserAppSettingsState => ({
  extensionRepos: [DEFAULT_KEIYOUSHI_REPO],
  installedExtPkgs: [],
  optionalTmdbKey: getStoredCinemaKeys().tmdbKey,
  optionalOmdbKey: getStoredCinemaKeys().omdbKey,
  xpLedger: {},
  triviaDaily: {dateKey: '', completedRuns: 0, xpEarnedToday: 0},
  monthlyActivity: {},
  hiddenStreamSites: [],
  preferredMusicApp: getStoredPreferredMusicApp(),
  onboardingDone: false,
  lastCelebratedMilestoneLevel: undefined,
  lastCelebratedNamedLevel: undefined,
  lastCelebratedSequence: undefined,
  awardedTitleKeys: [],
  highestRewardedProgress: {},
  completedRewardedKeys: [],
  completionTimestamps: {},
  ratedTitleKeys: [],
  ratedEpisodeKeys: [],
});

function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map((n) => parseInt(n, 10));
  if (!y || !m) return 'This Month';
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {month: 'long', year: 'numeric'});
}

function applyMonthlyActivityDelta(
  prevMap: Record<string, MonthlyActivityEntry> | undefined,
  delta: {episodes?: number; chapters?: number; movies?: number; completedId?: number}
): Record<string, MonthlyActivityEntry> {
  const monthKey = getCurrentMonthKey();
  const baseMap: Record<string, MonthlyActivityEntry> = {...(prevMap || {})};
  const existing = baseMap[monthKey] || {episodes: 0, chapters: 0, movies: 0, completedIds: []};
  const nextCompleted = new Set(toSafeArray<number>(existing.completedIds));
  if (delta.completedId && delta.completedId > 0) {
    nextCompleted.add(delta.completedId);
  }
  baseMap[monthKey] = {
    episodes: Math.max(0, Math.round((existing.episodes || 0) + (delta.episodes || 0))),
    chapters: Math.max(0, Math.round((existing.chapters || 0) + (delta.chapters || 0))),
    movies: Math.max(0, Math.round((existing.movies || 0) + (delta.movies || 0))),
    completedIds: Array.from(nextCompleted).slice(-250),
  };
  const sortedKeys = Object.keys(baseMap).sort().slice(-6);
  const pruned: Record<string, MonthlyActivityEntry> = {};
  for (const k of sortedKeys) {
    pruned[k] = baseMap[k];
  }
  return pruned;
}

export function deriveFriendCode(uid?: string | null): string {
  if (!uid) return 'RYX-0000';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let hash = 2166136261;
  for (let i = 0; i < uid.length; i += 1) {
    hash ^= uid.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += alphabet[Math.abs((hash >> (i * 5)) & 31) % alphabet.length];
  }
  return `RYX-${code}`;
}

function inferSeasonNumber(title: string): number {
  const m =
    title.match(/(?:season|series)\s*(\d+)/i) ||
    title.match(/(\d+)(?:st|nd|rd|th)\s+season/i) ||
    title.match(/\bpart\s*(\d+)/i);
  if (m && m[1]) {
    const n = parseInt(m[1], 10);
    if (Number.isFinite(n) && n >= 1 && n <= 99) return n;
  }
  return 1;
}

function computeContentMix(entries: WatchlistEntry[]): ContentMix {
  let anime = 0;
  let manga = 0;
  let book = 0;
  let movie = 0;
  let series = 0;
  let kdrama = 0;
  for (const e of entries) {
    const isBook = isBookMedia({id: e.anilistId, type: e.mediaType, format: e.format});
    const isCinema = !isBook && isCinemaMedia({id: e.anilistId, type: e.mediaType});
    const isManga =
      !isBook &&
      !isCinema &&
      (e.mediaType === 'MANGA' ||
        e.format === 'MANGA' ||
        e.format === 'NOVEL' ||
        e.format === 'ONE_SHOT');
    if (isBook) {
      book += 1;
    } else if (isManga) {
      manga += 1;
    } else if (isCinema) {
      if (e.countryOfOrigin === 'KR' && e.format !== 'MOVIE') {
        kdrama += 1;
      } else if (e.format === 'MOVIE') {
        movie += 1;
      } else {
        series += 1;
      }
    } else {
      anime += 1;
    }
  }
  const total = entries.length;
  const cinema = movie + series + kdrama;
  if (total === 0) {
    return {
      animePct: 0,
      mangaPct: 0,
      cinemaPct: 0,
      bookPct: 0,
      animeCount: 0,
      mangaCount: 0,
      cinemaCount: 0,
      bookCount: 0,
      moviePct: 0,
      seriesPct: 0,
      kdramaPct: 0,
      totalTracked: 0,
    };
  }
  return {
    animePct: Math.round((anime / total) * 100),
    mangaPct: Math.round((manga / total) * 100),
    cinemaPct: Math.round((cinema / total) * 100),
    bookPct: Math.round((book / total) * 100),
    animeCount: anime,
    mangaCount: manga,
    cinemaCount: cinema,
    bookCount: book,
    moviePct: Math.round((movie / total) * 100),
    seriesPct: Math.round((series / total) * 100),
    kdramaPct: Math.round((kdrama / total) * 100),
    totalTracked: total,
  };
}

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'platinum_noir',
  bgMode: 'amoled',
  fontFamily: 'montserrat',
  displayScale: getStoredDisplayScale(),
  customHex: {
    bgPrimary: '#0B0F19',
    accentColor: '#E11D48',
    accentGlow: '#FB7185',
  },
  defaultAudio: 'sub',
  preferredMusicApp: getStoredPreferredMusicApp(),
  spoilerProtection: false,
  dataSaver: false,
  aiApiKey: '',
  aiProvider: 'auto',
  aiModel: '',
  aiBaseUrl: '',
  githubRepo: '',
  customAvatarUrl: '',
  navCoatEnabled: true,
  navWaveQuality: 'balanced',
  androidAppIcon: 'ryuxy_01',
  ryuCompanionEnabled: true,
  ryuCompanionName: 'Ryu',
  ryuFlightMode: 'perch',
  ryuAnticsEnabled: true,
  ryuAuraTheme: 'cyan',
  ryuPreferredStage: null,
  hapticsEnabled: true,
  soundEffectsEnabled: true,
  premiumAnimations: true,
  socialActivityVisible: true,
  socialWatchingStatusVisible: true,
  socialRequestPrivacy: 'handle_and_code',
};

const DEFAULT_XP_STATS = (): XpStats => ({
  lifetimeXP: 0,
  dailyStreak: 0,
  lastActiveDate: '',
});

function toSafeArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function normalizeFontPreset(raw: unknown): FontPreset {
  if (typeof raw === 'string' && FONT_OPTIONS.some((f) => f.id === raw)) {
    return raw as FontPreset;
  }
  return 'montserrat';
}

const VALID_FORMATS: MediaFormat[] = [
  'TV',
  'TV_SHORT',
  'MOVIE',
  'SPECIAL',
  'OVA',
  'ONA',
  'MUSIC',
  'MANGA',
  'NOVEL',
  'ONE_SHOT',
  'EPUB',
  'PDF',
  'BOOK',
];

const VALID_ORIGINS: CountryCode[] = ['JP', 'KR', 'CN', 'TW'];

function sanitizeFormat(fmt?: MediaFormat | null, type?: MediaType): MediaFormat {
  if (fmt && VALID_FORMATS.includes(fmt)) return fmt;
  if (type === 'BOOK') return 'BOOK';
  return type === 'MANGA' ? 'MANGA' : 'TV';
}

function extractEntrySeasonYear(media?: {
  seasonYear?: number | null;
  startDate?: {year?: number | null} | null;
} | null): number | null {
  if (!media) return null;
  if (typeof media.seasonYear === 'number' && Number.isFinite(media.seasonYear) && media.seasonYear >= 1900 && media.seasonYear <= 2100) {
    return Math.round(media.seasonYear);
  }
  const startYear = media.startDate?.year;
  if (typeof startYear === 'number' && Number.isFinite(startYear) && startYear >= 1900 && startYear <= 2100) {
    return Math.round(startYear);
  }
  return null;
}

function inferWatchlistEntryMediaType(entry: WatchlistEntry): MediaType {
  if (entry.mediaType) return entry.mediaType;
  if (isBookMedia({id: entry.anilistId, type: entry.mediaType, format: entry.format})) return 'BOOK';
  if (isCinemaMedia({id: entry.anilistId, type: entry.mediaType}) || entry.tmdbId) return 'CINEMA';
  if (isMangaMedia({type: entry.mediaType, format: entry.format})) return 'MANGA';
  return 'ANIME';
}

export function findWatchlistEntryForMedia(
  watchlist: Record<number, WatchlistEntry>,
  media:
    | {
        id?: number | null;
        title?: AnimeMedia['title'];
        format?: string | null;
        type?: string | null;
        mediaType?: MediaType;
        seasonYear?: number | null;
        startDate?: {year?: number | null} | null;
      }
    | null
    | undefined
): WatchlistEntry | undefined {
  if (!media) return undefined;
  const rawType = (media.mediaType ?? media.type ?? undefined) as MediaType | undefined;
  const hasExplicitMediumHint = Boolean(
    rawType ||
      media.format ||
      (typeof media.id === 'number' && isCinemaMedia({id: media.id}))
  );
  const mediaProbe = {
    id: typeof media.id === 'number' ? media.id : undefined,
    type: rawType,
    format: (media.format as MediaFormat | null | undefined) ?? null,
  };
  const isBook = isBookMedia(mediaProbe);
  const isCinema = !isBook && isCinemaMedia(mediaProbe);
  const isManga = !isBook && !isCinema && isMangaMedia(mediaProbe);
  const resolvedMediaType: MediaType = isBook
    ? 'BOOK'
    : isCinema
    ? 'CINEMA'
    : isManga
    ? 'MANGA'
    : 'ANIME';

  if (typeof media.id === 'number' && Number.isFinite(media.id) && watchlist[media.id]) {
    const direct = watchlist[media.id];
    if (!hasExplicitMediumHint || inferWatchlistEntryMediaType(direct) === resolvedMediaType) {
      return direct;
    }
  }
  const incomingTitle = media.title ? getPreferredTitle(media.title).slice(0, 240) : '';
  if (!incomingTitle) return undefined;
  const resolvedFormat = sanitizeFormat(
    (media.format as MediaFormat | null | undefined) ?? null,
    resolvedMediaType
  );
  const incomingNormKey = normalizeWatchlistDedupeKey(
    incomingTitle,
    resolvedFormat,
    resolvedMediaType
  ).slice(0, 240);
  if (!incomingNormKey || incomingNormKey.endsWith(':')) return undefined;
  const incomingYear = extractEntrySeasonYear(media);

  return Object.values(watchlist).find((w) => {
    const entryMediaType = inferWatchlistEntryMediaType(w);
    if (entryMediaType !== resolvedMediaType) return false;
    const entryYear = typeof w.seasonYear === 'number' && w.seasonYear >= 1900 ? w.seasonYear : null;
    if (incomingYear && entryYear && Math.abs(incomingYear - entryYear) > 1) {
      return false;
    }
    return (
      normalizeWatchlistDedupeKey(w.title, w.format, entryMediaType).slice(0, 240) ===
      incomingNormKey
    );
  });
}

function sanitizeOrigin(origin?: string | null): CountryCode | undefined {
  if (origin && VALID_ORIGINS.includes(origin as CountryCode)) {
    return origin as CountryCode;
  }
  return undefined;
}

function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts instanceof Date) return ts.getTime();
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as {toMillis: () => number}).toMillis === 'function'
  ) {
    return (ts as {toMillis: () => number}).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as {seconds: number}).seconds) * 1000;
  }
  return 0;
}

function sanitizeAvatarString(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|data:image\/)/i.test(trimmed)) {
    return trimmed.slice(0, 145000);
  }
  return '';
}

function sanitizeBannerUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^preset:[a-z0-9_-]{1,64}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^https?:\/\/\S+/i.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  return '';
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '');
}

function isPermissionDeniedError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as {code?: unknown}).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    /missing or insufficient permissions/i.test(msg)
  );
}

function isTransientSyncError(err: unknown): boolean {
  return isTransientFirestoreError(err);
}

async function resolveFirestoreWritableRole(
  firebaseUser: User,
  desiredRole: 'owner' | 'admin' | 'member',
  userDocData: {role?: string; isOwner?: boolean} | null | undefined,
  isSentinelVerifiedInDb: boolean
): Promise<'owner' | 'admin' | 'member'> {
  if (desiredRole === 'member') return 'member';

  const docRole = String(userDocData?.role || '').trim().toLowerCase();
  const dbIsMonarch = Boolean(
    userDocData && (userDocData.isOwner === true || docRole === 'owner' || docRole === 'monarch')
  );
  if (dbIsMonarch) {
    return desiredRole;
  }

  if (desiredRole === 'owner') {
    try {
      const tokenResult = await firebaseUser.getIdTokenResult();
      const claimEmail =
        typeof tokenResult.claims?.email === 'string'
          ? tokenResult.claims.email.trim().toLowerCase()
          : (firebaseUser.email || '').trim().toLowerCase();
      const emailVerified =
        tokenResult.claims?.email_verified === true || firebaseUser.emailVerified;
      const signInProvider = tokenResult.signInProvider || '';
      if (
        claimEmail === ADMIN_OWNER_EMAIL.toLowerCase() &&
        (emailVerified || signInProvider === 'google.com')
      ) {
        return 'owner';
      }
    } catch {
      // ignore token inspection errors
    }
    if (isSentinelVerifiedInDb || docRole === 'admin' || docRole === 'sentinel') {
      return 'admin';
    }
    return 'member';
  }

  if (isSentinelVerifiedInDb || docRole === 'admin' || docRole === 'sentinel') {
    return 'admin';
  }
  return 'member';
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateString(): string {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function makeReverseChronoId(prefix: string, uid: string): string {
  const revTs = String(Math.max(0, 9999999999999 - Date.now())).padStart(13, '0');
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}_${revTs}_${uid.slice(0, 6)}_${rand}`;
}

function readOfflineQueue(uid?: string | null): OfflineMutation[] {
  const key = scopedStorageKey(OFFLINE_QUEUE_KEY, uid);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineMutation[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(queue: OfflineMutation[], uid?: string | null): void {
  const key = scopedStorageKey(OFFLINE_QUEUE_KEY, uid);
  if (!key) return;
  try {
    if (queue.length === 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(queue.slice(-150)));
    }
  } catch {
    // ignore
  }
}

const WATCHLIST_LOCAL_STORAGE_MAX_CHARS = 750_000;

function sanitizeWatchlistCacheMap(
  rawMap: Record<number, WatchlistEntry> | null | undefined
): Record<number, WatchlistEntry> {
  const cleanMap: Record<number, WatchlistEntry> = {};
  if (rawMap && typeof rawMap === 'object') {
    for (const [k, v] of Object.entries(rawMap)) {
      if (!v || typeof v !== 'object') continue;
      const cap = computeAvailableEpisodeCap(v);
      const sanitizedEps =
        cap !== null
          ? Math.min(Math.max(0, v.episodesWatched || 0), cap)
          : Math.max(0, v.episodesWatched || 0);
      const safeWatchedNums = toSafeArray<number>(v.watchedEpisodeNumbers).filter((n) =>
        cap !== null && cap > 0 ? n >= 1 && n <= cap : n >= 1
      );
      cleanMap[Number(k)] = {
        ...v,
        episodesWatched: sanitizedEps,
        status: v.mediaStatus === 'RELEASING' && v.status === 'completed' ? 'watching' : v.status,
        genres: toSafeArray<string>(v.genres),
        customTags: toSafeArray<string>(v.customTags),
        watchedEpisodeNumbers: safeWatchedNums,
        ...(typeof v.rewatchCount === 'number' && v.rewatchCount > 0
          ? {rewatchCount: Math.min(999, Math.round(v.rewatchCount))}
          : {}),
      };
    }
  }
  return cleanMap;
}

function persistWatchlistCache(
  nextMap: Record<number, WatchlistEntry>,
  uid?: string | null
): void {
  const idbKey = getWatchlistIdbKey(uid);
  const lsKey = scopedStorageKey(OFFLINE_WATCHLIST_CACHE_KEY, uid);
  if (!idbKey || !lsKey) return;
  void saveUserCacheToIdb(idbKey, nextMap);
  scheduleLocalStorageWrite(
    lsKey,
    () => {
      try {
        const serialized = JSON.stringify(nextMap);
        if (serialized.length <= WATCHLIST_LOCAL_STORAGE_MAX_CHARS) {
          localStorage.setItem(lsKey, serialized);
        } else {
          // Full watchlist is stored in IndexedDB above; keep oversized mirror out of localStorage
          localStorage.removeItem(lsKey);
        }
      } catch {
        // IndexedDB copy remains intact even if localStorage quota is tight
      }
    },
    500
  );
}

export const VaultProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const isOnline = useOnlineStatus();
  const [bootUid] = useState<string>(() => readLastUid());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userDocLoaded, setUserDocLoaded] = useState(false);
  const [watchlistLoaded, setWatchlistLoaded] = useState(false);
  const [appSettingsLoaded, setAppSettingsLoaded] = useState(false);
  const [pendingLevelMilestone, setPendingLevelMilestone] = useState<{
    level: number;
    sequenceNumber?: SequenceNumber;
    totalXp: number;
    levelTitle: string;
    isPreview?: boolean;
    isNamedLevelUnlock?: boolean;
    namedLevelThreshold?: number;
  } | null>(null);
  const [ascensionQueue, setAscensionQueue] = useState<SequenceNumber[]>([]);
  const ascensionQueueRef = useRef<SequenceNumber[]>([]);
  ascensionQueueRef.current = ascensionQueue;
  const celebratedSeqFloorRef = useRef<number>(10);
  const seqInitUidRef = useRef<string>('');
  const milestoneInitUidRef = useRef<string>('');
  const milestoneTriggeredFloorRef = useRef<number>(-1);
  const namedMilestoneTriggeredFloorRef = useRef<number>(-1);
  const prevUidRef = useRef<string | null>(bootUid || null);
  const bookProgressCacheRef = useRef<
    Record<
      string,
      {
        bookKey: string;
        title: string;
        lastCfi?: string;
        lastPage?: number;
        totalPages?: number;
        updatedAt: number;
      }
    >
  >({});

  const [staffSettings, setStaffSettings] = useState<StaffSettings>({
    sentinelUid: '',
    sentinelUids: [],
    bannedUids: [],
    updatedBy: '',
  });
  const [deletedUids, setDeletedUids] = useState<string[]>([]);
  const [systemRoles, setSystemRoles] = useState<SystemRolesConfig>({
    sentinels: [],
    updatedBy: '',
  });
  const [systemRolesLoaded, setSystemRolesLoaded] = useState(false);
  const [myAdminLoaded, setMyAdminLoaded] = useState(false);
  const [adminRecords, setAdminRecords] = useState<AdminRecord[]>([]);
  const [myAdminRecord, setMyAdminRecord] = useState<AdminRecord | null>(null);
  const [userPrivateDoc, setUserPrivateDoc] = useState<{
    role?: string;
    isOwner?: boolean;
    email?: string;
    username?: string;
    displayName?: string;
    name?: string;
    photoURL?: string;
    avatar?: string;
    bannerUrl?: string;
    mood?: string;
    favoriteCharacter?: string;
    topFavorites?: FavoriteSlot[];
    featuredTop5Categories?: FeaturedTop5Category[];
    isListPublic?: boolean;
    hasCompletedOnboarding?: boolean;
    redeemedReferralCode?: string;
    referredByUid?: string;
    referralCount?: number;
    referralXpEarned?: number;
  } | null>(null);
  const [localListPublic, setLocalListPublic] = useState<boolean>(true);
  const [authRefreshTick, setAuthRefreshTick] = useState(0);
  const stickyRoleRef = useRef<{uid: string; role: 'owner' | 'admin' | 'member'}>({
    uid: '',
    role: 'member',
  });
  const [staffLogs, setStaffLogs] = useState<StaffLog[]>([]);

  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    try {
      const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<UserPreferences>;
        const resolvedBgMode: UserPreferences['bgMode'] =
          parsed.bgMode === 'light' ? 'light' : 'amoled';
        return {
          ...DEFAULT_PREFERENCES,
          ...parsed,
          theme: normalizeThemeId(parsed.theme, resolvedBgMode),
          bgMode: resolvedBgMode,
          fontFamily: normalizeFontPreset(parsed.fontFamily),
          displayScale: parsed.displayScale
            ? normalizeDisplayScale(parsed.displayScale)
            : getStoredDisplayScale(),
          customHex: parsed.customHex || DEFAULT_PREFERENCES.customHex,
          preferredMusicApp: normalizePreferredMusicApp(
            parsed.preferredMusicApp ?? getStoredPreferredMusicApp()
          ),
          aiProvider: parsed.aiProvider || 'auto',
          aiModel: typeof parsed.aiModel === 'string' ? parsed.aiModel : '',
          aiBaseUrl: typeof parsed.aiBaseUrl === 'string' ? parsed.aiBaseUrl : '',
          customAvatarUrl: '',
          navCoatEnabled: parsed.navCoatEnabled !== false,
          navWaveQuality: parsed.navWaveQuality === 'ultra' ? 'ultra' : 'balanced',
          ryuCompanionEnabled: parsed.ryuCompanionEnabled !== false,
          ryuCompanionName:
            typeof parsed.ryuCompanionName === 'string' && parsed.ryuCompanionName.trim()
              ? parsed.ryuCompanionName.trim().slice(0, 18)
              : 'Ryu',
          ryuFlightMode: parsed.ryuFlightMode === 'roam' ? 'roam' : 'perch',
          ryuAnticsEnabled: parsed.ryuAnticsEnabled !== false,
          ryuAuraTheme:
            parsed.ryuAuraTheme === 'monarch' ||
            parsed.ryuAuraTheme === 'cyan' ||
            parsed.ryuAuraTheme === 'violet'
              ? parsed.ryuAuraTheme
              : 'cyan',
          ryuPreferredStage:
            parsed.ryuPreferredStage === 1 ||
            parsed.ryuPreferredStage === 2 ||
            parsed.ryuPreferredStage === 3
              ? parsed.ryuPreferredStage
              : null,
          hapticsEnabled: parsed.hapticsEnabled !== false,
          soundEffectsEnabled: parsed.soundEffectsEnabled !== false,
        };
      }
    } catch {
      // ignore
    }
    return {
      ...DEFAULT_PREFERENCES,
    };
  });
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  const [localAvatarUrl, setLocalAvatarUrl] = useState<string>(() => {
    if (!bootUid) return '';
    try {
      return sanitizeAvatarString(localStorage.getItem(getUserAvatarStorageKey(bootUid)) || '');
    } catch {
      return '';
    }
  });
  const [localProfileMeta, setLocalProfileMeta] = useState<Partial<EditableProfileData>>(() => {
    if (!bootUid) return {topFavorites: []};
    const parsed = safeReadLocalJson<Partial<EditableProfileData> | null>(
      scopedStorageKey(LOCAL_PROFILE_META_KEY, bootUid),
      null
    );
    if (parsed && typeof parsed === 'object') {
      return {...parsed, topFavorites: toSafeArray<FavoriteSlot>(parsed.topFavorites)};
    }
    return {topFavorites: []};
  });
  const [localXpStats, setLocalXpStats] = useState<XpStats>(() => {
    if (!bootUid) return DEFAULT_XP_STATS();
    const parsed = safeReadLocalJson<Partial<XpStats> | null>(
      scopedStorageKey(LOCAL_XP_KEY, bootUid),
      null
    );
    if (parsed && typeof parsed === 'object') {
      return {
        ...DEFAULT_XP_STATS(),
        lifetimeXP: typeof parsed.lifetimeXP === 'number' && Number.isFinite(parsed.lifetimeXP) ? Math.max(0, Math.round(parsed.lifetimeXP)) : 0,
        dailyStreak: typeof parsed.dailyStreak === 'number' && Number.isFinite(parsed.dailyStreak) ? Math.max(0, Math.round(parsed.dailyStreak)) : 0,
        lastActiveDate: typeof parsed.lastActiveDate === 'string' ? parsed.lastActiveDate : '',
      };
    }
    return DEFAULT_XP_STATS();
  });
  const localXpStatsRef = useRef<XpStats>(localXpStats);
  localXpStatsRef.current = localXpStats;

  const [mangaExtensions, setMangaExtensions] = useState<MangaExtension[]>(() => {
    const parsed = safeReadLocalJson<MangaExtension[] | null>(MANGA_EXTENSIONS_KEY, null);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return DEFAULT_MANGA_EXTENSIONS;
  });

  const [watchlist, setWatchlist] = useState<Record<number, WatchlistEntry>>(() => {
    if (!bootUid) return {};
    const parsed = safeReadLocalJson<Record<number, WatchlistEntry> | null>(
      scopedStorageKey(OFFLINE_WATCHLIST_CACHE_KEY, bootUid),
      null
    );
    if (parsed && typeof parsed === 'object') {
      return sanitizeWatchlistCacheMap(parsed);
    }
    return {};
  });
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() =>
    bootUid ? readOfflineQueue(bootUid).length : 0
  );

  const [groupWatchlist, setGroupWatchlist] = useState<GroupWatchlistEntry[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<FriendProfile[]>(() => {
    if (!bootUid) return [];
    const parsed = safeReadLocalJson<FriendProfile[] | null>(
      scopedStorageKey(LOCAL_FRIEND_PROFILES_CACHE_KEY, bootUid),
      null
    );
    return Array.isArray(parsed) ? parsed : [];
  });
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [activityReactions, setActivityReactions] = useState<Record<string, ActivityReaction[]>>({});
  const activityReactionsRef = useRef<Record<string, ActivityReaction[]>>({});
  activityReactionsRef.current = activityReactions;
  const [requests, setRequests] = useState<AnimeRequest[]>([]);
  const [polls, setPolls] = useState<WatchPoll[]>([]);
  const [pollVotes, setPollVotes] = useState<Record<string, PollVote[]>>({});
  const [brokenLinkReports, setBrokenLinkReports] = useState<BrokenLinkReport[]>([]);
  const [profileReports, setProfileReports] = useState<ProfileReport[]>([]);

  const [searchTemplates, setSearchTemplates] = useState<SearchSiteTemplate[]>(
    DEFAULT_SEARCH_TEMPLATES
  );
  const [cinemaSearchTemplates, setCinemaSearchTemplates] = useState<SearchSiteTemplate[]>(
    CINEMA_SEARCH_TEMPLATES
  );
  const [communityLinks, setCommunityLinks] = useState<CommunityLinks>(DEFAULT_COMMUNITY_LINKS);
  const [announcement, setAnnouncement] = useState<GlobalAnnouncement | null>(null);
  const [spotlightOverride, setSpotlightOverride] = useState<HeroSpotlightOverride | null>(null);
  const publicConfigLoadedRef = useRef(false);
  const roleConfigLoadedUidRef = useRef<string | null>(null);
  const [allDirectLinks, setAllDirectLinks] = useState<DirectLink[]>(() => {
    const parsed = safeReadLocalJson<DirectLink[] | null>(LOCAL_DIRECT_LINKS_CACHE_KEY, null);
    return Array.isArray(parsed) ? parsed : [];
  });
  const [directLinksLoading, setDirectLinksLoading] = useState(false);
  const [linkSubmissions, setLinkSubmissions] = useState<LinkSubmission[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [myReferralRecord, setMyReferralRecord] = useState<ReferralRecord | null>(null);
  const streakCheckedDateRef = useRef<string>('');
  const claimedSubIdsRef = useRef<Set<string>>(new Set());
  const notifiedReferralIdsRef = useRef<Set<string>>(new Set());

  const [customLists, setCustomLists] = useState<CustomList[]>(() => {
    if (!bootUid) return [];
    const parsed = safeReadLocalJson<CustomList[] | null>(
      scopedStorageKey(LOCAL_CUSTOM_LISTS_CACHE_KEY, bootUid),
      null
    );
    return Array.isArray(parsed) ? parsed : [];
  });
  const [sharedWatchlists, setSharedWatchlists] = useState<SharedWatchlist[]>([]);
  const [arenaScores, setArenaScores] = useState<ArenaHighScore[]>([]);

  const [hasServerAiKey, setHasServerAiKey] = useState(false);
  const [spotifyClientId, setSpotifyClientId] = useState<string>('');

  const [userSettings, setUserSettings] = useState<LocalUserAppSettingsState>(() => {
    const base = DEFAULT_USER_APP_SETTINGS();
    if (!bootUid) return base;
    const seenOnboardingLocal =
      safeReadLocalString(scopedStorageKey(LOCAL_ONBOARDING_KEY, bootUid)) === 'true';
    const parsed = safeReadLocalJson<Partial<LocalUserAppSettingsState> | null>(
      scopedStorageKey(LOCAL_USER_SETTINGS_KEY, bootUid),
      null
    );
    if (!parsed || typeof parsed !== 'object') return {...base, onboardingDone: seenOnboardingLocal};
    const repos = toSafeArray<SuwayomiExtensionRepo>(parsed.extensionRepos).map((r) => ({
      ...r,
      name:
        !r.name || r.name === 'raw.githubusercontent.com'
          ? deriveExtensionRepoName(r.url)
          : r.name,
    }));
    return {
      extensionRepos: repos.some((r) => r.url === DEFAULT_KEIYOUSHI_REPO.url)
        ? repos
        : [DEFAULT_KEIYOUSHI_REPO, ...repos],
      installedExtPkgs: toSafeArray<string>(parsed.installedExtPkgs),
      optionalTmdbKey: typeof parsed.optionalTmdbKey === 'string' ? parsed.optionalTmdbKey : '',
      optionalOmdbKey: typeof parsed.optionalOmdbKey === 'string' ? parsed.optionalOmdbKey : '',
      xpLedger: parsed.xpLedger && typeof parsed.xpLedger === 'object' ? parsed.xpLedger : {},
      triviaDaily: parsed.triviaDaily?.dateKey
        ? parsed.triviaDaily
        : {dateKey: '', completedRuns: 0, xpEarnedToday: 0},
      monthlyActivity:
        parsed.monthlyActivity && typeof parsed.monthlyActivity === 'object'
          ? parsed.monthlyActivity
          : {},
      hiddenStreamSites: toSafeArray<string>(parsed.hiddenStreamSites),
      preferredMusicApp: normalizePreferredMusicApp(
        parsed.preferredMusicApp ?? getStoredPreferredMusicApp()
      ),
      onboardingDone: Boolean(parsed.onboardingDone || seenOnboardingLocal),
      lastCelebratedMilestoneLevel:
        typeof parsed.lastCelebratedMilestoneLevel === 'number' &&
        Number.isFinite(parsed.lastCelebratedMilestoneLevel)
          ? Math.floor(parsed.lastCelebratedMilestoneLevel)
          : undefined,
      lastCelebratedNamedLevel:
        typeof parsed.lastCelebratedNamedLevel === 'number' &&
        Number.isFinite(parsed.lastCelebratedNamedLevel)
          ? Math.floor(parsed.lastCelebratedNamedLevel)
          : undefined,
      lastCelebratedSequence:
        typeof parsed.lastCelebratedSequence === 'number' &&
        Number.isFinite(parsed.lastCelebratedSequence) &&
        parsed.lastCelebratedSequence >= 0 &&
        parsed.lastCelebratedSequence <= 9
          ? Math.floor(parsed.lastCelebratedSequence)
          : undefined,
      awardedTitleKeys: toSafeArray<string>(parsed.awardedTitleKeys),
      highestRewardedProgress:
        parsed.highestRewardedProgress && typeof parsed.highestRewardedProgress === 'object'
          ? parsed.highestRewardedProgress
          : {},
      completedRewardedKeys: toSafeArray<string>(parsed.completedRewardedKeys),
      completionTimestamps:
        parsed.completionTimestamps && typeof parsed.completionTimestamps === 'object'
          ? parsed.completionTimestamps
          : {},
      ratedTitleKeys: toSafeArray<string>(parsed.ratedTitleKeys),
      ratedEpisodeKeys: toSafeArray<string>(parsed.ratedEpisodeKeys),
    };
  });

  const [publicProfileUid, setPublicProfileUid] = useState<string | null>(null);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>(() => {
    if (!bootUid) return [];
    const parsed = safeReadLocalJson<FriendshipRecord[] | null>(
      scopedStorageKey(LOCAL_FRIENDSHIPS_CACHE_KEY, bootUid),
      null
    );
    return Array.isArray(parsed) ? parsed : [];
  });
  const [friendRequests, setFriendRequests] = useState<FriendRequestRecord[]>([]);
  const activeUid = user?.uid ?? null;
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const arenaScoresRef = useRef<ArenaHighScore[]>([]);
  arenaScoresRef.current = arenaScores;
  const releasingIdsRef = useRef<Set<number>>(new Set());
  const airedCapsRef = useRef<Map<number, number>>(new Map());
  const [airedEpisodeCaps, setAiredEpisodeCaps] = useState<Record<number, number>>({});
  const recordAiredCap = useCallback((anilistId: number, cap: number) => {
    const cleanCap = Math.max(0, Math.round(cap));
    if (airedCapsRef.current.get(anilistId) === cleanCap) return;
    airedCapsRef.current.set(anilistId, cleanCap);
    setAiredEpisodeCaps((prev) =>
      prev[anilistId] === cleanCap ? prev : {...prev, [anilistId]: cleanCap}
    );
  }, []);
  const authSubsRef = useRef<Set<() => void>>(new Set());
  const isSigningOutRef = useRef<boolean>(false);
  const syncedExtsBootUidRef = useRef<string>('');
  const bootExtSyncTimerRef = useRef<number | null>(null);
  const syncProfileTailRef = useRef<Promise<void>>(Promise.resolve());
  const settingsWriteTailRef = useRef<Promise<void>>(Promise.resolve());
  const userSettingsRef = useRef<LocalUserAppSettingsState>(userSettings);
  userSettingsRef.current = userSettings;
  const lastWatchlistProfileSyncSigRef = useRef<string>('');
  const socialLastFetchedAtRef = useRef<number>(0);
  const socialFullLastFetchedAtRef = useRef<number>(0);
  const adminLastFetchedAtRef = useRef<number>(0);
  const listsLastFetchedAtRef = useRef<number>(0);
  const socialRefreshInFlightRef = useRef<Promise<void> | null>(null);
  const directLinksFetchInFlightRef = useRef<Promise<void> | null>(null);
  const watchlistHydratedFromServerRef = useRef<boolean>(false);
  const watchlistHydrationFailedRef = useRef<boolean>(false);
  const systemRolesLoadedRef = useRef<boolean>(false);
  const myAdminLoadedRef = useRef<boolean>(false);
  systemRolesLoadedRef.current = systemRolesLoaded;
  myAdminLoadedRef.current = myAdminLoaded;

  const [socialScopeCount, setSocialScopeCount] = useState(0);
  const [adminScopeCount, setAdminScopeCount] = useState(0);
  const [listsScopeCount, setListsScopeCount] = useState(0);
  const socialListenersActive = socialScopeCount > 0;
  const adminListenersActive = adminScopeCount > 0;
  const listsListenersActive = listsScopeCount > 0;
  const socialListenersActiveRef = useRef<boolean>(false);
  socialListenersActiveRef.current = socialListenersActive;
  const adminListenersActiveRef = useRef<boolean>(false);
  adminListenersActiveRef.current = adminListenersActive;
  const listsListenersActiveRef = useRef<boolean>(false);
  listsListenersActiveRef.current = listsListenersActive;

  const acquireScope = useCallback((scope: 'social' | 'admin' | 'lists') => {
    const setCounter =
      scope === 'social'
        ? setSocialScopeCount
        : scope === 'admin'
        ? setAdminScopeCount
        : setListsScopeCount;
    setCounter((c) => c + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setCounter((c) => Math.max(0, c - 1));
    };
  }, []);

  const lastFriendSyncStartedAtRef = useRef<number>(0);
  const friendSyncTimerRef = useRef<number | null>(null);
  const pendingFriendSyncPromiseRef = useRef<Promise<void> | null>(null);
  const pendingFriendSyncResolveRef = useRef<(() => void) | null>(null);
  const pendingFriendSyncRef = useRef<{
    firebaseUser: User;
    entries: WatchlistEntry[];
    overrideXp?: XpStats;
    overrideIsListPublic?: boolean;
  } | null>(null);
  const watchlistRef = useRef<Record<number, WatchlistEntry>>({});
  watchlistRef.current = watchlist;
  const deletedUidsRef = useRef<string[]>(deletedUids);
  deletedUidsRef.current = deletedUids;
  const bannedUidsRef = useRef<string[]>(staffSettings.bannedUids ?? []);
  bannedUidsRef.current = staffSettings.bannedUids ?? [];
  const friendshipsRef = useRef<FriendshipRecord[]>(friendships);
  friendshipsRef.current = friendships;
  const myFriendUidsRef = useRef<string[]>([]);
  myFriendUidsRef.current = activeUid
    ? Array.from(
        new Set(
          friendships.flatMap((f) => f.uids.filter((id) => id && id !== activeUid))
        )
      )
    : [];
  const optimisticLocksRef = useRef<
    Map<number, {entry: WatchlistEntry | null; expiresAt: number}>
  >(new Map());
  const registerAuthUnsub = useCallback((fn: () => void) => {
    authSubsRef.current.add(fn);
    return () => {
      authSubsRef.current.delete(fn);
      try {
        fn();
      } catch {
        // ignore unsubscribe errors
      }
    };
  }, []);
  const teardownAuthSubscriptions = useCallback(() => {
    for (const fn of Array.from(authSubsRef.current)) {
      try {
        fn();
      } catch {
        // ignore unsubscribe errors
      }
    }
    authSubsRef.current.clear();
  }, []);
  const setOptimisticWatchlistLock = useCallback(
    (anilistId: number, entry: WatchlistEntry | null, durationMs = 12000) => {
      optimisticLocksRef.current.set(anilistId, {
        entry,
        expiresAt: Date.now() + durationMs,
      });
    },
    []
  );

  const [toastNotification, setToastNotification] = useState<{
    id: number;
    message: string;
    tone: 'error' | 'info' | 'success';
    action?: {label: string; onClick: () => void};
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastNotification(null);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      tone: 'error' | 'info' | 'success' = 'info',
      options?: {durationMs?: number; action?: {label: string; onClick: () => void}}
    ) => {
      if (!message.trim()) return;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToastNotification({
        id: Date.now(),
        message: message.trim(),
        tone,
        ...(options?.action ? {action: options.action} : {}),
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToastNotification(null);
        toastTimerRef.current = null;
      }, options?.durationMs ?? 3600);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (friendSyncTimerRef.current !== null) {
        window.clearTimeout(friendSyncTimerRef.current);
        friendSyncTimerRef.current = null;
      }
      if (bootExtSyncTimerRef.current !== null) {
        window.clearTimeout(bootExtSyncTimerRef.current);
        bootExtSyncTimerRef.current = null;
      }
    };
  }, []);

  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  const [signInReason, setSignInReason] = useState(
    'Sign in with Google, Email, or Phone + PIN to sync your watchlist and join your friends.'
  );

  const linkedProviderStatus = useMemo(
    () => getLinkedProviderStatus(user),
    [user, authRefreshTick]
  );

  const primaryEmail = useMemo(() => resolvePrimaryEmail(user), [user, authRefreshTick]);

  const sentinelUids = useMemo(() => {
    const combined = [
      ...toSafeArray<string>(systemRoles.sentinels),
      ...toSafeArray<string>(staffSettings.sentinelUids),
      ...(staffSettings.sentinelUid ? [staffSettings.sentinelUid] : []),
      ...adminRecords
        .filter((r) => !r.role || r.role === 'admin' || r.role === 'sentinel')
        .map((r) => r.uid),
    ].filter(Boolean);
    return Array.from(new Set(combined)).slice(0, 2);
  }, [
    systemRoles.sentinels,
    staffSettings.sentinelUids,
    staffSettings.sentinelUid,
    adminRecords,
  ]);

  // Derived 2-tier Staff Role (Monarch > Sentinel > Member)
  // Keep Owner sticky across transient errors, but allow Sentinel revocation to apply live once role docs resolve.
  const userRole: 'owner' | 'admin' | 'member' = useMemo(() => {
    if (!user) {
      stickyRoleRef.current = {uid: '', role: 'member'};
      return 'member';
    }

    let derived: 'owner' | 'admin' | 'member' = 'member';
    if (isOwnerAuthUser(user, userPrivateDoc)) {
      derived = 'owner';
    } else if (
      systemRoles.sentinels.includes(user.uid) ||
      toSafeArray<string>(staffSettings.sentinelUids).includes(user.uid) ||
      (staffSettings.sentinelUid && staffSettings.sentinelUid === user.uid)
    ) {
      derived = 'admin';
    } else if (
      myAdminRecord &&
      (!myAdminRecord.role || myAdminRecord.role === 'admin' || myAdminRecord.role === 'sentinel')
    ) {
      derived = 'admin';
    } else if (userPrivateDoc?.role) {
      derived = normalizeStaffRole(userPrivateDoc.role, userPrivateDoc.isOwner);
    }

    const rolesHydrated = systemRolesLoaded && myAdminLoaded;
    if (stickyRoleRef.current.uid === user.uid) {
      if (stickyRoleRef.current.role === 'owner') {
        derived = 'owner';
      } else if (
        stickyRoleRef.current.role === 'admin' &&
        derived === 'member' &&
        !rolesHydrated
      ) {
        derived = 'admin';
      }
    }

    stickyRoleRef.current = {uid: user.uid, role: derived};
    return derived;
  }, [
    user,
    authRefreshTick,
    userPrivateDoc,
    systemRoles.sentinels,
    staffSettings.sentinelUids,
    staffSettings.sentinelUid,
    myAdminRecord,
    systemRolesLoaded,
    myAdminLoaded,
  ]);

  const isOwner = userRole === 'owner';
  const isAdmin = userRole === 'owner' || userRole === 'admin';
  const isStaff = isAdmin;
  const isStaffRef = useRef<boolean>(false);
  isStaffRef.current = isStaff;
  const isBanned = useMemo(
    () => Boolean(user && !isOwner && toSafeArray<string>(staffSettings.bannedUids).includes(user.uid)),
    [user, isOwner, staffSettings.bannedUids]
  );

  // Keep book progress metadata mirrored in memory for instant synchronous JSON export
  useEffect(() => {
    void getAllOfflineBooks()
      .then((books) => {
        const nextMap: typeof bookProgressCacheRef.current = {};
        for (const b of books) {
          nextMap[b.bookKey] = {
            bookKey: b.bookKey,
            title: b.title,
            lastCfi: b.lastCfi,
            lastPage: b.lastPage,
            totalPages: b.totalPages,
            updatedAt: b.updatedAt,
          };
        }
        bookProgressCacheRef.current = nextMap;
      })
      .catch(() => undefined);
  }, [activeUid]);

  // Apply theme CSS variables, 3-mode background, 6-font typography, theme-color meta, and native Android StatusBar styling
  useEffect(() => {
    const activeFont = normalizeFontPreset(preferences.fontFamily);
    const activeDisplayScale = applyDisplayScaleToDocument(preferences.displayScale);
    applyThemeToDocument(preferences.theme, preferences.bgMode, preferences.customHex, activeFont);
    document.documentElement.dataset.waveQuality =
      preferences.navWaveQuality === 'ultra' ? 'ultra' : 'balanced';
    if (preferences.premiumAnimations === false) {
      document.documentElement.dataset.reducedMotion = 'true';
    } else {
      delete document.documentElement.dataset.reducedMotion;
    }
    const meta = getThemeMeta(preferences.theme);
    const modeBgHex =
      preferences.theme !== 'custom' && preferences.bgMode !== 'light'
        ? meta.modePalettes?.[preferences.bgMode]?.bgHex
        : undefined;
    const statusHex =
      preferences.bgMode === 'light'
        ? '#FFFFFF'
        : modeBgHex ??
          (preferences.bgMode === 'amoled'
            ? '#000000'
            : preferences.theme === 'custom' && preferences.customHex?.bgPrimary
            ? preferences.customHex.bgPrimary
            : meta.bgHex || '#0B0F19');
    const themeMetaEl = document.querySelector('meta[name="theme-color"]');
    if (themeMetaEl) {
      themeMetaEl.setAttribute('content', statusHex || meta.bgHex);
    }
    scheduleLocalStorageWrite(
      PREFERENCES_STORAGE_KEY,
      () => {
        try {
          localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
          localStorage.setItem(DISPLAY_SCALE_STORAGE_KEY, activeDisplayScale);
          saveStoredPreferredMusicApp(normalizePreferredMusicApp(preferences.preferredMusicApp));
        } catch {
          // ignore
        }
      },
      450
    );
    if (Capacitor.isNativePlatform()) {
      void StatusBar.setOverlaysWebView({overlay: false}).catch(() => undefined);
      void StatusBar.setStyle({
        style: preferences.bgMode === 'light' ? Style.Light : Style.Dark,
      }).catch(() => undefined);
      void StatusBar.setBackgroundColor({color: statusHex}).catch(() => undefined);
    }
  }, [preferences]);

  useEffect(() => {
    scheduleLocalStorageWrite(
      MANGA_EXTENSIONS_KEY,
      () => {
        try {
          localStorage.setItem(MANGA_EXTENSIONS_KEY, JSON.stringify(mangaExtensions));
        } catch {
          // ignore
        }
      },
      450
    );
  }, [mangaExtensions]);

  useEffect(() => {
    if (!user?.uid) return;
    const key = scopedStorageKey(LOCAL_PROFILE_META_KEY, user.uid);
    scheduleLocalStorageWrite(
      key,
      () => {
        try {
          localStorage.setItem(key, JSON.stringify(localProfileMeta));
        } catch {
          // ignore
        }
      },
      450
    );
  }, [localProfileMeta, user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;
    const key = scopedStorageKey(LOCAL_XP_KEY, user.uid);
    scheduleLocalStorageWrite(
      key,
      () => {
        try {
          localStorage.setItem(key, JSON.stringify(localXpStats));
        } catch {
          // ignore
        }
      },
      450
    );
  }, [localXpStats, user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;
    const settingsKey = scopedStorageKey(LOCAL_USER_SETTINGS_KEY, user.uid);
    const onboardingKey = scopedStorageKey(LOCAL_ONBOARDING_KEY, user.uid);
    scheduleLocalStorageWrite(
      settingsKey,
      () => {
        try {
          localStorage.setItem(settingsKey, JSON.stringify(userSettings));
          if (userSettings.onboardingDone) {
            localStorage.setItem(onboardingKey, 'true');
          }
        } catch {
          // ignore
        }
      },
      450
    );
    saveStoredCinemaKeys({
      tmdbKey: userSettings.optionalTmdbKey,
      omdbKey: userSettings.optionalOmdbKey,
    });
  }, [userSettings, user?.uid]);

  const persistUserSettings = useCallback(
    async (
      nextOrUpdater:
        | LocalUserAppSettingsState
        | ((prev: LocalUserAppSettingsState) => LocalUserAppSettingsState),
      targetUser?: User | null
    ) => {
      const activeUser = targetUser ?? userRef.current;
      const next =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(userSettingsRef.current)
          : nextOrUpdater;
      userSettingsRef.current = next;
      setUserSettings(next);
      if (!activeUser || isBanned) return;
      const runSettingsWrite = async () => {
        const settingsRef = doc(db, 'users', activeUser.uid, 'settings', 'app');
        const basePayload: Record<string, unknown> = {
          uid: activeUser.uid,
          extensionRepos: next.extensionRepos.slice(0, 25),
          installedExtPkgs: next.installedExtPkgs.slice(0, 200),
          optionalTmdbKey: next.optionalTmdbKey.slice(0, 256),
          optionalOmdbKey: next.optionalOmdbKey.slice(0, 128),
          xpLedger: next.xpLedger,
          triviaDaily: next.triviaDaily,
          monthlyActivity: next.monthlyActivity || {},
          hiddenStreamSites: next.hiddenStreamSites.reduce<Record<string, boolean>>((acc, s) => {
            acc[s] = true;
            return acc;
          }, {}),
          preferredMusicApp: normalizePreferredMusicApp(next.preferredMusicApp),
          onboardingDone: Boolean(next.onboardingDone),
          awardedTitleKeys: toSafeArray<string>(next.awardedTitleKeys).slice(0, 5000),
          highestRewardedProgress:
            next.highestRewardedProgress && typeof next.highestRewardedProgress === 'object'
              ? next.highestRewardedProgress
              : {},
          completedRewardedKeys: toSafeArray<string>(next.completedRewardedKeys).slice(0, 5000),
          completionTimestamps:
            next.completionTimestamps && typeof next.completionTimestamps === 'object'
              ? next.completionTimestamps
              : {},
          ratedTitleKeys: toSafeArray<string>(next.ratedTitleKeys).slice(0, 5000),
          ratedEpisodeKeys: toSafeArray<string>(next.ratedEpisodeKeys).slice(0, 10000),
          updatedAt: serverTimestamp(),
        };
        const hasMilestoneField =
          typeof next.lastCelebratedMilestoneLevel === 'number' &&
          Number.isFinite(next.lastCelebratedMilestoneLevel);
        const hasNamedLevelField =
          typeof next.lastCelebratedNamedLevel === 'number' &&
          Number.isFinite(next.lastCelebratedNamedLevel);
        const hasSequenceField =
          typeof next.lastCelebratedSequence === 'number' &&
          Number.isFinite(next.lastCelebratedSequence) &&
          next.lastCelebratedSequence >= 0 &&
          next.lastCelebratedSequence <= 9;
        const fullPayload = {
          ...basePayload,
          ...(hasMilestoneField
            ? {lastCelebratedMilestoneLevel: Math.floor(next.lastCelebratedMilestoneLevel!)}
            : {}),
          ...(hasNamedLevelField
            ? {lastCelebratedNamedLevel: Math.floor(next.lastCelebratedNamedLevel!)}
            : {}),
          ...(hasSequenceField
            ? {lastCelebratedSequence: Math.floor(next.lastCelebratedSequence!)}
            : {}),
        };
        try {
          await setDoc(settingsRef, fullPayload);
        } catch {
          if (hasMilestoneField || hasNamedLevelField || hasSequenceField) {
            try {
              await setDoc(settingsRef, basePayload);
            } catch {
              // non-blocking settings sync
            }
          }
        }
      };
      const queued = settingsWriteTailRef.current.then(runSettingsWrite, runSettingsWrite);
      settingsWriteTailRef.current = queued.catch(() => undefined);
      await queued;
    },
    [isBanned]
  );
  const persistUserSettingsRef = useRef(persistUserSettings);
  persistUserSettingsRef.current = persistUserSettings;

  const saveSpotifyIntegrationConfig = useCallback(
    async (clientId: string) => {
      if (!user || !isOwner) {
        throw new Error('Only the Monarch can update Spotify integration settings.');
      }
      const clean = clientId.trim().slice(0, 128);
      await setDoc(doc(db, 'appConfig', 'integrations'), {
        spotifyClientId: clean,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      setSpotifyClientId(clean);
      setSyncedSpotifyClientId(clean);
    },
    [user, isOwner]
  );

  const openPublicProfile = useCallback((uid: string) => {
    if (!uid) return;
    setPublicProfileUid(uid);
  }, []);

  const closePublicProfile = useCallback(() => {
    setPublicProfileUid(null);
  }, []);

  // Silent Render wake-up pings & server AI key check deferred past Frame 1 / idle
  useEffect(() => {
    const runStartupPings = () => {
      fetch(apiUrl('/api/health'))
        .then((r) => (r.ok ? r.json() : null))
        .then((data: {hasServerKey?: boolean} | null) => {
          if (data && typeof data.hasServerKey === 'boolean') {
            setHasServerAiKey(data.hasServerKey);
          }
        })
        .catch(() => undefined);

      // Warm Render Manga (Suwayomi) container in background after Home is interactive
      void fetch(apiUrl('/api/suwayomi/ping')).catch(() => undefined);
      if (Capacitor.isNativePlatform()) {
        void fetch('https://ryuxy-suwayomi.onrender.com/api/graphql', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({query: '{ __typename }'}),
        }).catch(() => undefined);
      }
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const idleId = (window as Window & {requestIdleCallback: (cb: () => void, opts?: {timeout: number}) => number}).requestIdleCallback(
        runStartupPings,
        {timeout: 1800}
      );
      return () => {
        if ('cancelIdleCallback' in window) {
          (window as Window & {cancelIdleCallback: (id: number) => void}).cancelIdleCallback(idleId);
        }
      };
    }
    const timer = globalThis.setTimeout(runStartupPings, 1500);
    return () => globalThis.clearTimeout(timer);
  }, []);

  const updatePreferences = useCallback(
    (patch: Partial<UserPreferences>) => {
      const normalizedMusicApp = patch.preferredMusicApp
        ? normalizePreferredMusicApp(patch.preferredMusicApp)
        : undefined;
      setPreferences((prev) => {
        const nextBgMode = patch.bgMode ?? prev.bgMode;
        let nextTheme = prev.theme;
        if (patch.theme) {
          nextTheme = normalizeThemeId(patch.theme, nextBgMode);
          rememberThemeForMode(nextBgMode, nextTheme);
        } else if (patch.bgMode && patch.bgMode !== prev.bgMode) {
          // Remember outgoing mode's theme and restore incoming mode's last chosen theme
          rememberThemeForMode(prev.bgMode, prev.theme);
          nextTheme = getRememberedThemeForMode(patch.bgMode);
        }
        return {
          ...prev,
          ...patch,
          bgMode: nextBgMode,
          theme: nextTheme,
          ...(patch.displayScale ? {displayScale: normalizeDisplayScale(patch.displayScale)} : {}),
          ...(normalizedMusicApp ? {preferredMusicApp: normalizedMusicApp} : {}),
        };
      });
      if (normalizedMusicApp) {
        saveStoredPreferredMusicApp(normalizedMusicApp);
        void persistUserSettings((prev) => ({
          ...prev,
          preferredMusicApp: normalizedMusicApp,
        }));
      }
    },
    [persistUserSettings]
  );

  const myFriendDoc = useMemo(
    () =>
      user
        ? friendProfiles.find(
            (f) => f.uid === user.uid && f.deleted !== true && f.isDeleted !== true
          )
        : undefined,
    [user, friendProfiles]
  );

  const xpStats: XpStats = useMemo(() => {
    return {
      lifetimeXP: Math.max(myFriendDoc?.lifetimeXP ?? 0, localXpStats.lifetimeXP ?? 0),
      dailyStreak: myFriendDoc?.dailyStreak ?? localXpStats.dailyStreak ?? 0,
      lastActiveDate: myFriendDoc?.lastActiveDate || localXpStats.lastActiveDate || '',
    };
  }, [myFriendDoc, localXpStats]);

  const activeAvatarUrl = useMemo(() => {
    if (!user) return '';
    return sanitizeAvatarString(
      localAvatarUrl ||
        myFriendDoc?.avatar ||
        myFriendDoc?.photoURL ||
        userPrivateDoc?.avatar ||
        userPrivateDoc?.photoURL ||
        localProfileMeta.photoURL ||
        user?.photoURL
    );
  }, [
    user,
    localAvatarUrl,
    myFriendDoc?.avatar,
    myFriendDoc?.photoURL,
    userPrivateDoc?.avatar,
    userPrivateDoc?.photoURL,
    localProfileMeta.photoURL,
  ]);

  const isListPublic = useMemo(() => {
    if (typeof userPrivateDoc?.isListPublic === 'boolean') return userPrivateDoc.isListPublic;
    if (typeof myFriendDoc?.isListPublic === 'boolean') return myFriendDoc.isListPublic;
    return localListPublic;
  }, [userPrivateDoc?.isListPublic, myFriendDoc?.isListPublic, localListPublic]);

  const isListPublicRef = useRef<boolean>(isListPublic);
  isListPublicRef.current = isListPublic;

  const isSentinelVerifiedInDb = useMemo(() => {
    if (!user) return false;
    return Boolean(
      systemRoles.sentinels.includes(user.uid) ||
        toSafeArray<string>(staffSettings.sentinelUids).includes(user.uid) ||
        (staffSettings.sentinelUid && staffSettings.sentinelUid === user.uid) ||
        (myAdminRecord &&
          (!myAdminRecord.role ||
            myAdminRecord.role === 'admin' ||
            myAdminRecord.role === 'sentinel'))
    );
  }, [
    user,
    systemRoles.sentinels,
    staffSettings.sentinelUids,
    staffSettings.sentinelUid,
    myAdminRecord,
  ]);

  const syncProfileContextRef = useRef({
    isBanned,
    xpStats,
    customAvatarUrl: activeAvatarUrl,
    userRole,
    isListPublic,
    userPrivateDoc,
    isSentinelVerifiedInDb,
  });
  syncProfileContextRef.current = {
    isBanned,
    xpStats,
    customAvatarUrl: activeAvatarUrl,
    userRole,
    isListPublic,
    userPrivateDoc,
    isSentinelVerifiedInDb,
  };

  const currentUserProfile: EditableProfileData = useMemo(() => {
    const safeAuthName =
      user?.displayName && !isSyntheticPhoneEmail(user.displayName) ? user.displayName : '';
    const safeEmailPrefix = primaryEmail ? primaryEmail.split('@')[0] : '';
    return {
      displayName: (
        userPrivateDoc?.displayName ||
        userPrivateDoc?.name ||
        localProfileMeta.displayName ||
        myFriendDoc?.displayName ||
        safeAuthName ||
        safeEmailPrefix ||
        'Ryuxy Member'
      ).slice(0, 80),
      username: myFriendDoc?.username || localProfileMeta.username || userPrivateDoc?.username || '',
      photoURL: activeAvatarUrl,
      bannerUrl: sanitizeBannerUrl(
        myFriendDoc?.bannerUrl || userPrivateDoc?.bannerUrl || localProfileMeta.bannerUrl
      ),
      mood: myFriendDoc?.mood || userPrivateDoc?.mood || localProfileMeta.mood || '',
      favoriteCharacter:
        myFriendDoc?.favoriteCharacter ||
        userPrivateDoc?.favoriteCharacter ||
        localProfileMeta.favoriteCharacter ||
        '',
      topFavorites: toSafeArray<FavoriteSlot>(
        Array.isArray(myFriendDoc?.topFavorites)
          ? myFriendDoc.topFavorites
          : Array.isArray(userPrivateDoc?.topFavorites)
          ? userPrivateDoc.topFavorites
          : localProfileMeta.topFavorites
      ).slice(0, 5),
      featuredTop5Categories: sanitizeFeaturedTop5Categories(
        Array.isArray(myFriendDoc?.featuredTop5Categories)
          ? myFriendDoc.featuredTop5Categories
          : Array.isArray(userPrivateDoc?.featuredTop5Categories)
          ? userPrivateDoc.featuredTop5Categories
          : localProfileMeta.featuredTop5Categories
      ),
    };
  }, [myFriendDoc, localProfileMeta, userPrivateDoc, user, primaryEmail, activeAvatarUrl]);

  const friendCode = useMemo(
    () => myFriendDoc?.friendCode || deriveFriendCode(user?.uid),
    [myFriendDoc?.friendCode, user?.uid]
  );

  const redeemedReferralCode = useMemo(
    () => myReferralRecord?.referralCodeUsed || userPrivateDoc?.redeemedReferralCode || '',
    [myReferralRecord?.referralCodeUsed, userPrivateDoc?.redeemedReferralCode]
  );

  const referralCount = useMemo(
    () =>
      Math.max(
        referrals.length,
        myFriendDoc?.referralCount ?? userPrivateDoc?.referralCount ?? 0
      ),
    [referrals.length, myFriendDoc?.referralCount, userPrivateDoc?.referralCount]
  );

  const referralXpEarned = useMemo(
    () =>
      Math.max(
        referrals.length * 200,
        myFriendDoc?.referralXpEarned ?? userPrivateDoc?.referralXpEarned ?? 0
      ),
    [referrals.length, myFriendDoc?.referralXpEarned, userPrivateDoc?.referralXpEarned]
  );

  const contentMix = useMemo(() => computeContentMix(Object.values(watchlist)), [watchlist]);

  // Sync Rank Widget Data whenever xpStats, userRole, or displayName changes
  useEffect(() => {
    void syncRankWidgetData({
      displayName: currentUserProfile.displayName,
      role: userRole,
      xpStats,
    });
  }, [currentUserProfile.displayName, userRole, xpStats]);

  // Immutable staff audit log writer
  const writeStaffLog = useCallback(
    async (action: string, targetLabel?: string, details?: string) => {
      if (!user || !isAdmin || isBanned) return;
      const actorRole: StaffLog['actorRole'] = userRole === 'owner' ? 'monarch' : 'sentinel';
      const id = makeReverseChronoId('log', user.uid);
      await setDoc(doc(db, 'staff_logs', id), {
        actorUid: user.uid,
        actorName: currentUserProfile.displayName.slice(0, 80),
        actorRole,
        action: action.slice(0, 100),
        ...(targetLabel ? {targetLabel: targetLabel.slice(0, 200)} : {}),
        ...(details ? {details: details.slice(0, 400)} : {}),
        createdAt: serverTimestamp(),
      }).catch(() => undefined);
    },
    [user, isAdmin, isBanned, userRole, currentUserProfile.displayName]
  );

  const xpStatsRef = useRef<XpStats>(xpStats);
  xpStatsRef.current = xpStats;

  const computeNextXpStats = useCallback(
    (xpDelta: number, baseOverride?: XpStats): XpStats => {
      const source = baseOverride ?? xpStatsRef.current;
      const today = getTodayDateString();
      const yesterday = getYesterdayDateString();

      let streakBonus = 0;
      let dailyStreak = source.dailyStreak;
      let lastActiveDate = source.lastActiveDate;

      if (lastActiveDate !== today) {
        dailyStreak = lastActiveDate === yesterday ? Math.max(0, dailyStreak) + 1 : 1;
        lastActiveDate = today;
        streakBonus = computeStreakMilestoneXp(dailyStreak);
      }

      if (streakBonus > 0) {
        void persistUserSettingsRef.current((prev) => {
          const prevStreakXp = Math.max(
            0,
            Math.round(prev.highestRewardedProgress?.['_streak_milestone_xp'] || 0)
          );
          return {
            ...prev,
            highestRewardedProgress: {
              ...(prev.highestRewardedProgress || {}),
              _streak_milestone_xp: prevStreakXp + streakBonus,
            },
          };
        });
      }

      const deltaRounded = Math.round(xpDelta + streakBonus);
      const nextLifetime = Math.max(0, Math.min(100000000, source.lifetimeXP + deltaRounded));
      const next: XpStats = {
        lifetimeXP: nextLifetime,
        dailyStreak: Math.min(10000, dailyStreak),
        lastActiveDate,
      };
      xpStatsRef.current = next;
      localXpStatsRef.current = next;
      setLocalXpStats(next);
      if (typeof window !== 'undefined' && deltaRounded > 0) {
        try {
          window.dispatchEvent(
            new CustomEvent('ryuxy:xp-earned', {
              detail: {xp: deltaRounded, lifetimeXP: nextLifetime},
            })
          );
        } catch {
          // ignore
        }
      }
      return next;
    },
    []
  );

  const isOrphanedUsernameOwner = useCallback(
    async (ownerUid: string, expectedHandle?: string): Promise<boolean> => {
      const cleanUid = (ownerUid || '').trim();
      if (!cleanUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) return false;
      if (deletedUids.includes(cleanUid)) return true;
      const normalizedExpected = expectedHandle ? normalizeUsername(expectedHandle) : '';
      const [userSnap, friendSnap] = await Promise.all([
        getDoc(doc(db, 'users', cleanUid)).catch(() => null),
        getDoc(doc(db, 'friendProfiles', cleanUid)).catch(() => null),
      ]);
      if (userSnap !== null) {
        if (!userSnap.exists()) return true;
        const userData = userSnap.data() as {isDeleted?: boolean; username?: string};
        if (userData?.isDeleted === true) return true;
        if (
          normalizedExpected &&
          normalizeUsername(userData?.username || '') !== normalizedExpected
        ) {
          return true;
        }
      }
      if (friendSnap !== null) {
        if (!friendSnap.exists()) return true;
        const friendData = friendSnap.data() as {isDeleted?: boolean; username?: string};
        if (friendData?.isDeleted === true) return true;
        if (
          normalizedExpected &&
          normalizeUsername(friendData?.username || '') !== normalizedExpected
        ) {
          return true;
        }
      }
      return false;
    },
    [deletedUids]
  );

  const checkUsernameAvailable = useCallback(
    async (rawHandle: string): Promise<{available: boolean; reason?: string}> => {
      const clean = normalizeUsername(rawHandle);
      if (!/^[a-z0-9_]{3,24}$/.test(clean)) {
        return {
          available: false,
          reason: 'Use 3–24 lowercase letters, numbers, or underscores.',
        };
      }
      if (!user) return {available: true};
      try {
        const snap = await getDoc(doc(db, 'usernames', clean));
        if (!snap.exists()) return {available: true};
        const existingUid = (snap.data() as {uid?: string})?.uid;
        if (existingUid === user.uid) return {available: true};
        if (existingUid) {
          const orphaned = await isOrphanedUsernameOwner(existingUid, clean);
          if (orphaned && isOwner) {
            return {available: true};
          }
        }
        return {available: false, reason: `@${clean} is already claimed by another user.`};
      } catch {
        return {available: false, reason: 'Unable to verify username right now.'};
      }
    },
    [user, isOwner, isOrphanedUsernameOwner]
  );

  const updateUserProfile = useCallback(
    async (patch: Partial<EditableProfileData>) => {
      const activeAuthUser = auth.currentUser ?? user;
      const activeAuthUid = activeAuthUser?.uid;
      if (!user || !activeAuthUid || activeAuthUid !== user.uid) {
        throw new Error('Sign in with your active account to save profile changes.');
      }
      if (isBanned) throw new Error('This account has been suspended by staff.');

      const nextDisplayName =
        patch.displayName !== undefined
          ? patch.displayName.trim().slice(0, 80)
          : currentUserProfile.displayName;
      if (!nextDisplayName) {
        throw new Error('Display name cannot be empty.');
      }

      const rawHandle =
        patch.username !== undefined
          ? normalizeUsername(patch.username)
          : currentUserProfile.username;
      const isPlaceholderHandle =
        rawHandle === 'ryuxy_fan' && !currentUserProfile.username;
      const nextUsername = isPlaceholderHandle ? '' : rawHandle;

      if (nextUsername && !/^[a-z0-9_]{3,24}$/.test(nextUsername)) {
        throw new Error('Username must be 3–24 lowercase letters, numbers, or underscores.');
      }

      const nextPhoto =
        patch.photoURL !== undefined
          ? sanitizeAvatarString(patch.photoURL)
          : currentUserProfile.photoURL;
      const nextBanner =
        patch.bannerUrl !== undefined
          ? sanitizeBannerUrl(patch.bannerUrl)
          : sanitizeBannerUrl(currentUserProfile.bannerUrl);
      const nextMood =
        patch.mood !== undefined ? patch.mood.trim().slice(0, 240) : currentUserProfile.mood;
      const nextFavChar =
        patch.favoriteCharacter !== undefined
          ? patch.favoriteCharacter.trim().slice(0, 80)
          : currentUserProfile.favoriteCharacter;
      const nextTopFavorites =
        patch.topFavorites !== undefined
          ? toSafeArray<FavoriteSlot>(patch.topFavorites)
              .slice(0, 5)
              .map((item) => {
                const entry: FavoriteSlot = {
                  anilistId: Number(item.anilistId),
                  title: String(item.title).slice(0, 160),
                };
                if (item.coverImage) entry.coverImage = String(item.coverImage).slice(0, 500);
                if (item.mediaType) entry.mediaType = item.mediaType;
                return entry;
              })
          : toSafeArray<FavoriteSlot>(currentUserProfile.topFavorites)
              .slice(0, 5)
              .map((item) => {
                const entry: FavoriteSlot = {
                  anilistId: Number(item.anilistId),
                  title: String(item.title).slice(0, 160),
                };
                if (item.coverImage) entry.coverImage = String(item.coverImage).slice(0, 500);
                if (item.mediaType) entry.mediaType = item.mediaType;
                return entry;
              });
      const nextFeaturedTop5Categories =
        patch.featuredTop5Categories !== undefined
          ? sanitizeFeaturedTop5Categories(patch.featuredTop5Categories)
          : sanitizeFeaturedTop5Categories(currentUserProfile.featuredTop5Categories);

      const linkedProviders = getSanitizedLinkedProviders(activeAuthUser);

      // Atomically reserve usernames/{nextUsername} and release usernames/{oldUsername} before updating profile docs
      const userRef = doc(db, 'users', user.uid);
      const existingUserSnap = await getDoc(userRef).catch(() => null);
      const existingUserData = existingUserSnap?.exists()
        ? (existingUserSnap.data() as Record<string, unknown>)
        : null;
      const existingUser = existingUserData as {
        email?: string;
        phoneNumber?: string;
        username?: string;
        role?: string;
        isOwner?: boolean;
        createdAt?: unknown;
      } | null;
      let resolvedUserDoc: {role?: string; isOwner?: boolean} | null = existingUser ?? userPrivateDoc;

      const withStepTag = (err: unknown, step: string): Error => {
        const baseMsg = formatAuthErrorMessage(
          err,
          'Could not save profile changes. Please try again.'
        );
        if (baseMsg.includes('[step:')) {
          return new Error(baseMsg);
        }
        return new Error(`${baseMsg} [step: ${step}]`);
      };

      const oldUsername = normalizeUsername(
        existingUser?.username || currentUserProfile.username || ''
      );
      if (nextUsername !== oldUsername) {
        const hasNext = Boolean(nextUsername && /^[a-z0-9_]{3,24}$/.test(nextUsername));
        const hasOld = Boolean(oldUsername && /^[a-z0-9_]{3,24}$/.test(oldUsername));

        const claimNewHandleOnly = async () => {
          if (!hasNext) return;
          await runTransaction(db, async (tx) => {
            const newHandleRef = doc(db, 'usernames', nextUsername);
            const newHandleSnap = await tx.get(newHandleRef);
            if (newHandleSnap.exists()) {
              const ownerUid = String((newHandleSnap.data() as {uid?: string}).uid || '');
              if (ownerUid && ownerUid !== user.uid) {
                const canReclaimOrphan = isOwner
                  ? await isOrphanedUsernameOwner(ownerUid, nextUsername)
                  : false;
                if (!canReclaimOrphan) {
                  throw new Error(`@${nextUsername} is already taken. Please choose another handle.`);
                }
              }
            }
            tx.set(newHandleRef, {
              uid: user.uid,
              username: nextUsername,
              updatedAt: serverTimestamp(),
            });
          });
        };

        const releaseOldHandleBestEffort = async () => {
          if (!hasOld || oldUsername === nextUsername) return;
          try {
            const oldHandleRef = doc(db, 'usernames', oldUsername);
            const oldSnap = await getDoc(oldHandleRef);
            if (oldSnap.exists()) {
              const oldOwnerUid = String((oldSnap.data() as {uid?: string}).uid || '');
              if (oldOwnerUid === user.uid) {
                await deleteDoc(oldHandleRef);
              }
            }
          } catch {
            // Non-fatal: old handle may be missing, unowned, or already released
          }
        };

        try {
          await runTransaction(db, async (tx) => {
            const newHandleRef = hasNext ? doc(db, 'usernames', nextUsername) : null;
            const oldHandleRef = hasOld ? doc(db, 'usernames', oldUsername) : null;

            const newHandleSnap = newHandleRef ? await tx.get(newHandleRef) : null;
            const oldHandleSnap = oldHandleRef ? await tx.get(oldHandleRef) : null;

            if (newHandleRef && newHandleSnap?.exists()) {
              const ownerUid = String((newHandleSnap.data() as {uid?: string}).uid || '');
              if (ownerUid && ownerUid !== user.uid) {
                const canReclaimOrphan = isOwner
                  ? await isOrphanedUsernameOwner(ownerUid, nextUsername)
                  : false;
                if (!canReclaimOrphan) {
                  throw new Error(`@${nextUsername} is already taken. Please choose another handle.`);
                }
              }
            }

            if (newHandleRef) {
              tx.set(newHandleRef, {
                uid: user.uid,
                username: nextUsername,
                updatedAt: serverTimestamp(),
              });
            }
            if (oldHandleRef && oldHandleSnap?.exists()) {
              const oldOwnerUid = String((oldHandleSnap.data() as {uid?: string}).uid || '');
              if (oldOwnerUid === user.uid) {
                tx.delete(oldHandleRef);
              }
            }
          });
        } catch (txErr) {
          if (isPermissionDeniedError(txErr)) {
            try {
              await claimNewHandleOnly();
              await releaseOldHandleBestEffort();
            } catch (claimErr) {
              if (isPermissionDeniedError(claimErr)) {
                throw withStepTag(claimErr, 'usernames');
              }
              throw claimErr;
            }
          } else {
            throw txErr;
          }
        }
      }

      setLocalProfileMeta({
        displayName: nextDisplayName,
        username: nextUsername,
        photoURL: nextPhoto,
        bannerUrl: nextBanner,
        mood: nextMood,
        favoriteCharacter: nextFavChar,
        topFavorites: nextTopFavorites,
        featuredTop5Categories: nextFeaturedTop5Categories,
      });

      if (patch.photoURL !== undefined) {
        setLocalAvatarUrl(nextPhoto);
        try {
          const key = getUserAvatarStorageKey(activeAuthUid);
          if (nextPhoto) {
            localStorage.setItem(key, nextPhoto);
          } else {
            localStorage.removeItem(key);
          }
        } catch {
          // ignore
        }
      }

      try {
        await updateProfile(activeAuthUser, {
          displayName: nextDisplayName,
          ...(nextPhoto && /^https?:\/\//i.test(nextPhoto) && nextPhoto.length <= 500
            ? {photoURL: nextPhoto}
            : {}),
        });
      } catch {
        // ignore Firebase Auth rejections (e.g. data: URLs)
      }

      const isFirestoreTimestamp = (val: unknown): boolean =>
        Boolean(
          val &&
            typeof val === 'object' &&
            typeof (val as {toMillis?: unknown}).toMillis === 'function'
        );

      const buildStrictlySanitizedUserPrivateDoc = (
        sourceExisting: Record<string, unknown> | null,
        basePayload: Record<string, unknown>,
        isNewDoc: boolean
      ): Record<string, unknown> => {
        const clampNum = (raw: unknown, min: number, max: number): number | undefined => {
          if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
          return Math.min(max, Math.max(min, raw));
        };
        const cleanStr = (raw: unknown, maxLen: number): string | undefined => {
          if (typeof raw !== 'string') return undefined;
          return raw.slice(0, maxLen);
        };
        const sanitizeFavList = (raw: unknown): FavoriteSlot[] => {
          if (!Array.isArray(raw)) return [];
          const out: FavoriteSlot[] = [];
          for (const item of raw.slice(0, 9)) {
            if (!item || typeof item !== 'object') continue;
            const rec = item as Record<string, unknown>;
            const anilistId = Number(rec.anilistId);
            const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 240) : '';
            if (!Number.isFinite(anilistId) || !title) continue;
            const entry: FavoriteSlot = {anilistId, title};
            if (typeof rec.coverImage === 'string' && rec.coverImage.trim()) {
              entry.coverImage = rec.coverImage.trim().slice(0, 500);
            }
            if (typeof rec.mediaType === 'string' && rec.mediaType.trim()) {
              entry.mediaType = rec.mediaType.trim().slice(0, 20) as FavoriteSlot['mediaType'];
            }
            out.push(entry);
          }
          return out;
        };

        const sanitized: Record<string, unknown> = {
          uid: user.uid,
          displayName: String(basePayload.displayName || 'Ryuxy Member').trim().slice(0, 80) || 'Ryuxy Member',
          name: String(basePayload.name || basePayload.displayName || 'Ryuxy Member').trim().slice(0, 80) || 'Ryuxy Member',
          username:
            typeof basePayload.username === 'string' &&
            (basePayload.username === '' || /^[a-z0-9_]{3,24}$/.test(basePayload.username))
              ? basePayload.username
              : '',
          linkedProviders: Array.isArray(basePayload.linkedProviders)
            ? basePayload.linkedProviders
                .filter((p): p is string => typeof p === 'string' && p.length > 0)
                .slice(0, 10)
                .map((p) => p.slice(0, 40))
            : [],
          avatar: cleanStr(basePayload.avatar, 500000) ?? '',
          photoURL: cleanStr(basePayload.photoURL, 500000) ?? '',
          bannerUrl: cleanStr(basePayload.bannerUrl, 500) ?? '',
          mood: cleanStr(basePayload.mood, 240) ?? '',
          bio: cleanStr(basePayload.bio, 240) ?? '',
          favoriteCharacter: cleanStr(basePayload.favoriteCharacter, 80) ?? '',
          topFavorites: sanitizeFavList(basePayload.topFavorites),
          top3x3: sanitizeFavList(basePayload.top3x3 ?? basePayload.topFavorites),
          featuredTop5Categories: sanitizeFeaturedTop5Categories(
            basePayload.featuredTop5Categories as FeaturedTop5Category[] | undefined
          ),
          isListPublic: Boolean(basePayload.isListPublic),
          updatedAt: serverTimestamp(),
        };

        if (isNewDoc) {
          sanitized.createdAt = serverTimestamp();
        } else if (sourceExisting) {
          // Preserve immutable / privileged fields verbatim whenever present on the server document
          // so non-Monarch accounts (e.g. Sentinels) never trigger affectedKeys() on privileged fields.
          if (
            Object.prototype.hasOwnProperty.call(sourceExisting, 'role') &&
            sourceExisting.role !== undefined
          ) {
            sanitized.role = sourceExisting.role;
          }
          if (
            Object.prototype.hasOwnProperty.call(sourceExisting, 'isOwner') &&
            sourceExisting.isOwner !== undefined
          ) {
            sanitized.isOwner = sourceExisting.isOwner;
          }
          if (
            Object.prototype.hasOwnProperty.call(sourceExisting, 'isMonarch') &&
            sourceExisting.isMonarch !== undefined
          ) {
            sanitized.isMonarch = sourceExisting.isMonarch;
          }
          if (
            Object.prototype.hasOwnProperty.call(sourceExisting, 'isDeleted') &&
            sourceExisting.isDeleted !== undefined
          ) {
            sanitized.isDeleted = sourceExisting.isDeleted;
          }
          if (isFirestoreTimestamp(sourceExisting.createdAt)) {
            sanitized.createdAt = sourceExisting.createdAt;
          }
          if (typeof sourceExisting.hasCompletedOnboarding === 'boolean') {
            sanitized.hasCompletedOnboarding = sourceExisting.hasCompletedOnboarding;
          }

          const numericSpecs: Array<[string, number, number]> = [
            ['episodesWatched', 0, 100000],
            ['chaptersRead', 0, 200000],
            ['moviesWatched', 0, 10000],
            ['completedCount', 0, 20000],
            ['animeXp', 0, 100000000],
            ['mangaXp', 0, 100000000],
            ['booksXp', 0, 100000000],
            ['cinemaXp', 0, 100000000],
            ['arenaXp', 0, 100000000],
            ['episodesCount', 0, 100000],
            ['chaptersCount', 0, 200000],
            ['booksCount', 0, 20000],
            ['cinemaCount', 0, 20000],
            ['arenaWins', 0, 50000],
            ['xp', 0, 100000000],
            ['lifetimeXP', 0, 100000000],
            ['seasonalXP', 0, 100000000],
            ['level', 1, 10000],
            ['streak', 0, 10000],
            ['dailyStreak', 0, 10000],
            ['referralCount', 0, 10000],
            ['referralXpEarned', 0, 10000000],
          ];
          for (const [key, min, max] of numericSpecs) {
            const val = clampNum(sourceExisting[key], min, max);
            if (val !== undefined) sanitized[key] = val;
          }

          const stringSpecs: Array<[string, number]> = [
            ['astralRank', 40],
            ['activeSeasonKey', 24],
            ['rankTitle', 80],
            ['lastActiveDate', 16],
            ['redeemedReferralCode', 20],
          ];
          for (const [key, maxLen] of stringSpecs) {
            const val = cleanStr(sourceExisting[key], maxLen);
            if (val !== undefined) sanitized[key] = val;
          }
          if (
            typeof sourceExisting.referredByUid === 'string' &&
            /^[a-zA-Z0-9_\-]{1,128}$/.test(sourceExisting.referredByUid)
          ) {
            sanitized.referredByUid = sourceExisting.referredByUid;
          }

          if (sourceExisting.contentMix && typeof sourceExisting.contentMix === 'object' && !Array.isArray(sourceExisting.contentMix)) {
            const rawMix = sourceExisting.contentMix as Record<string, unknown>;
            const allowedMixKeys = [
              'animePct', 'mangaPct', 'cinemaPct', 'bookPct',
              'animeCount', 'mangaCount', 'cinemaCount', 'bookCount',
              'moviePct', 'seriesPct', 'kdramaPct', 'totalTracked',
            ];
            const cleanMix: Record<string, number> = {};
            for (const mk of allowedMixKeys) {
              const v = clampNum(rawMix[mk], 0, 100000000);
              if (v !== undefined) cleanMix[mk] = v;
            }
            if (Object.keys(cleanMix).length > 0) sanitized.contentMix = cleanMix;
          }

          if (sourceExisting.topGenres && typeof sourceExisting.topGenres === 'object' && !Array.isArray(sourceExisting.topGenres)) {
            const rawGenres = sourceExisting.topGenres as Record<string, unknown>;
            const cleanGenres: Record<string, Array<{name: string; count: number}>> = {};
            for (const gk of ['anime', 'manga', 'cinema']) {
              if (!Array.isArray(rawGenres[gk])) continue;
              const items = (rawGenres[gk] as unknown[])
                .slice(0, 8)
                .map((g) => {
                  if (!g || typeof g !== 'object') return null;
                  const gr = g as Record<string, unknown>;
                  const name = typeof gr.name === 'string' ? gr.name.trim().slice(0, 60) : '';
                  const count = clampNum(gr.count, 0, 1000000);
                  if (!name || count === undefined) return null;
                  return {name, count};
                })
                .filter((x): x is {name: string; count: number} => x !== null);
              cleanGenres[gk] = items;
            }
            if (Object.keys(cleanGenres).length > 0) sanitized.topGenres = cleanGenres;
          }

          if (Array.isArray(sourceExisting.watchlistItems)) {
            const cleanWatchlist: Array<Record<string, unknown>> = [];
            for (const w of sourceExisting.watchlistItems.slice(0, 30)) {
              if (!w || typeof w !== 'object') continue;
              const wr = w as Record<string, unknown>;
              const anilistId = Number(wr.anilistId);
              const title = typeof wr.title === 'string' ? wr.title.trim().slice(0, 240) : '';
              const format = typeof wr.format === 'string' ? wr.format.trim().slice(0, 40) : 'TV';
              const status = typeof wr.status === 'string' ? wr.status.trim().slice(0, 40) : 'WATCHING';
              const episodesWatched = clampNum(wr.episodesWatched, 0, 100000) ?? 0;
              if (!Number.isFinite(anilistId) || !title) continue;
              const item: Record<string, unknown> = {
                anilistId,
                title,
                format: format || 'TV',
                status: status || 'WATCHING',
                episodesWatched,
              };
              const tmdbId = clampNum(wr.tmdbId, 0, 1000000000);
              if (tmdbId !== undefined) item.tmdbId = tmdbId;
              if (typeof wr.coverImage === 'string' && wr.coverImage.trim()) {
                item.coverImage = wr.coverImage.trim().slice(0, 500);
              }
              if (typeof wr.mediaType === 'string' && wr.mediaType.trim()) {
                item.mediaType = wr.mediaType.trim().slice(0, 20);
              }
              if (typeof wr.countryOfOrigin === 'string' && wr.countryOfOrigin.trim()) {
                item.countryOfOrigin = wr.countryOfOrigin.trim().slice(0, 10);
              }
              const totalEpisodes = clampNum(wr.totalEpisodes, 0, 100000);
              if (totalEpisodes !== undefined) item.totalEpisodes = totalEpisodes;
              const rating = clampNum(wr.rating, 0, 100);
              if (rating !== undefined) item.rating = rating;
              if (Array.isArray(wr.genres)) {
                item.genres = wr.genres
                  .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
                  .slice(0, 10)
                  .map((g) => g.trim().slice(0, 40));
              }
              cleanWatchlist.push(item);
            }
            sanitized.watchlistItems = cleanWatchlist;
          }
        }

        return filterUserPrivateProfileFields(sanitized);
      };

      // Primary profile write: always merge cleanly into users/{uid} with zero undefined fields
      let deferredDueToQuotaOrOffline = false;
      let failedUsersStep = 'users/merge';
      try {
        const cleanRawPayload: Record<string, unknown> = {
          uid: user.uid,
          displayName: nextDisplayName,
          name: nextDisplayName,
          username: nextUsername,
          linkedProviders,
          avatar: nextPhoto || '',
          photoURL: nextPhoto || '',
          bannerUrl: nextBanner || '',
          mood: nextMood || '',
          bio: nextMood || '',
          favoriteCharacter: nextFavChar || '',
          topFavorites: nextTopFavorites,
          top3x3: nextTopFavorites,
          featuredTop5Categories: nextFeaturedTop5Categories,
          isListPublic: Boolean(isListPublicRef.current),
          updatedAt: serverTimestamp(),
        };
        if (existingUserSnap !== null && existingUserSnap.exists() === false) {
          cleanRawPayload.createdAt = serverTimestamp();
        }
        const filteredPayload = filterUserPrivateProfileFields(cleanRawPayload);
        const disallowedDeletions: Record<string, unknown> = {};
        for (const disallowedKey of getDisallowedUserPrivateProfileKeys(existingUserData)) {
          disallowedDeletions[disallowedKey] = deleteField();
        }
        if (existingUser?.email !== undefined) {
          disallowedDeletions.email = deleteField();
        }
        if (existingUser?.phoneNumber !== undefined) {
          disallowedDeletions.phoneNumber = deleteField();
        }
        if (
          existingUserData &&
          Object.prototype.hasOwnProperty.call(existingUserData, 'createdAt') &&
          existingUserData.createdAt !== undefined &&
          !isFirestoreTimestamp(existingUserData.createdAt)
        ) {
          disallowedDeletions.createdAt = deleteField();
        }
        const cleanPayload = {
          ...filteredPayload,
          ...disallowedDeletions,
        };
        try {
          failedUsersStep = 'users/merge';
          await setDoc(userRef, cleanPayload, {merge: true});
        } catch (writeErr) {
          if (!isPermissionDeniedError(writeErr)) {
            throw writeErr;
          }
          // Fallback 2: rebuild a strictly sanitized full document preserving server privileged fields
          try {
            failedUsersStep = 'users/sanitized';
            const freshSnap = await getDoc(userRef).catch(() => existingUserSnap ?? null);
            const freshExistingData = freshSnap?.exists()
              ? (freshSnap.data() as Record<string, unknown>)
              : existingUserData;
            const isNewDoc = freshSnap !== null && freshSnap.exists() === false;
            const strictlySanitizedDoc = buildStrictlySanitizedUserPrivateDoc(
              freshExistingData,
              cleanRawPayload,
              isNewDoc
            );
            await setDoc(userRef, strictlySanitizedDoc);
          } catch (sanitizedErr) {
            if (!isPermissionDeniedError(sanitizedErr)) {
              throw sanitizedErr;
            }
            // Fallback 3: ultra-minimal updateDoc with only core editable fields that have values
            try {
              failedUsersStep = 'users/minimal';
              const minimalPatch: Record<string, unknown> = {
                displayName: nextDisplayName,
                name: nextDisplayName,
                updatedAt: serverTimestamp(),
              };
              if (nextUsername) minimalPatch.username = nextUsername;
              if (nextPhoto) {
                minimalPatch.avatar = nextPhoto;
                minimalPatch.photoURL = nextPhoto;
              }
              if (nextBanner) minimalPatch.bannerUrl = nextBanner;
              if (nextMood) {
                minimalPatch.mood = nextMood;
                minimalPatch.bio = nextMood;
              }
              if (nextFavChar) minimalPatch.favoriteCharacter = nextFavChar;
              await updateDoc(userRef, minimalPatch);
            } catch (minimalErr) {
              if (!isPermissionDeniedError(minimalErr)) {
                throw minimalErr;
              }
              // Fallback 4: final core-text-only updateDoc (excluding bannerUrl/avatar/photoURL) so identity still saves
              failedUsersStep = 'users/core-text';
              const coreTextPatch: Record<string, unknown> = {
                displayName: nextDisplayName,
                name: nextDisplayName,
                username: nextUsername,
                mood: nextMood,
                bio: nextMood,
                favoriteCharacter: nextFavChar,
                updatedAt: serverTimestamp(),
              };
              await updateDoc(userRef, coreTextPatch);
            }
          }
        }
        setLocalAvatarUrl(nextPhoto || '');
        try {
          localStorage.removeItem(scopedStorageKey(LOCAL_PENDING_PROFILE_SYNC_KEY, user.uid));
          const avatarKey = getUserAvatarStorageKey(activeAuthUid);
          if (nextPhoto) {
            localStorage.setItem(avatarKey, nextPhoto);
          } else {
            localStorage.removeItem(avatarKey);
          }
        } catch {
          // ignore
        }
      } catch (err) {
        if (isTransientSyncError(err)) {
          deferredDueToQuotaOrOffline = true;
          try {
            localStorage.setItem(
              scopedStorageKey(LOCAL_PENDING_PROFILE_SYNC_KEY, user.uid),
              JSON.stringify({
                displayName: nextDisplayName,
                username: nextUsername,
                photoURL: nextPhoto,
                bannerUrl: nextBanner,
                mood: nextMood,
                favoriteCharacter: nextFavChar,
                topFavorites: nextTopFavorites,
                featuredTop5Categories: nextFeaturedTop5Categories,
                queuedAt: Date.now(),
              })
            );
          } catch {
            // ignore storage errors
          }
        } else if (isPermissionDeniedError(err)) {
          throw withStepTag(err, failedUsersStep);
        } else {
          throw new Error(formatAuthErrorMessage(err, 'Could not save profile changes. Please try again.'));
        }
      }

      // Update live React profile state immediately
      setUserPrivateDoc((prev) => ({
        ...(prev || {}),
        displayName: nextDisplayName,
        name: nextDisplayName,
        username: nextUsername,
        avatar: nextPhoto || '',
        photoURL: nextPhoto || '',
        bannerUrl: nextBanner || '',
        mood: nextMood || '',
        bio: nextMood || '',
        favoriteCharacter: nextFavChar || '',
        topFavorites: nextTopFavorites,
        top3x3: nextTopFavorites,
        featuredTop5Categories: nextFeaturedTop5Categories,
        isListPublic: Boolean(isListPublicRef.current),
      }));
      setFriendProfiles((prev) =>
        prev.map((fp) =>
          fp.uid === user.uid
            ? {
                ...fp,
                displayName: nextDisplayName,
                username: nextUsername,
                avatar: nextPhoto || '',
                photoURL: nextPhoto || '',
                bannerUrl: nextBanner || '',
                mood: nextMood || '',
                favoriteCharacter: nextFavChar || '',
                topFavorites: nextTopFavorites,
                featuredTop5Categories: nextFeaturedTop5Categories,
                isListPublic: Boolean(isListPublicRef.current),
              }
            : fp
        )
      );
      if (auth.currentUser) {
        setUser(auth.currentUser);
      }
      setAuthRefreshTick((t) => t + 1);

      // Sync public friendProfiles mirror cleanly (non-blocking on auxiliary errors)
      if (!deferredDueToQuotaOrOffline) {
        try {
          const friendRef = doc(db, 'friendProfiles', user.uid);
          const friendSnap = await getDoc(friendRef);
          const lvInfo = computeLifetimeLevel(xpStats.lifetimeXP);
          const levelMeta = getLevelTitle(lvInfo.level);
          const writableRole = await resolveFirestoreWritableRole(
            user,
            userRole,
            resolvedUserDoc,
            isSentinelVerifiedInDb
          );

          const buildStrictlySanitizedFriendProfileDoc = (
            sourceExisting: Record<string, unknown> | null
          ): Record<string, unknown> => {
            const clampNum = (raw: unknown, min: number, max: number): number | undefined => {
              if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
              return Math.min(max, Math.max(min, raw));
            };
            const cleanStr = (raw: unknown, maxLen: number): string | undefined => {
              if (typeof raw !== 'string') return undefined;
              return raw.slice(0, maxLen);
            };
            const sanitizedFriend: Record<string, unknown> = {
              uid: user.uid,
              displayName: nextDisplayName,
              username: nextUsername,
              avatar: nextPhoto || '',
              photoURL: nextPhoto || '',
              bannerUrl: nextBanner || '',
              mood: nextMood || '',
              bio: nextMood || '',
              favoriteCharacter: nextFavChar || '',
              topFavorites: nextTopFavorites,
              top3x3: nextTopFavorites,
              featuredTop5Categories: nextFeaturedTop5Categories,
              episodesWatched: clampNum(sourceExisting?.episodesWatched, 0, 100000) ?? 0,
              moviesWatched: clampNum(sourceExisting?.moviesWatched, 0, 10000) ?? 0,
              completedCount: clampNum(sourceExisting?.completedCount, 0, 20000) ?? 0,
              isListPublic: Boolean(isListPublicRef.current),
              visibility: 'friends',
              updatedAt: serverTimestamp(),
            };

            if (sourceExisting) {
              if (
                typeof sourceExisting.role === 'string' &&
                ['owner', 'monarch', 'admin', 'sentinel', 'member'].includes(sourceExisting.role)
              ) {
                sanitizedFriend.role = sourceExisting.role;
              }
              const numSpecs: Array<[string, number, number]> = [
                ['chaptersRead', 0, 200000],
                ['animeXp', 0, 100000000],
                ['mangaXp', 0, 100000000],
                ['booksXp', 0, 100000000],
                ['cinemaXp', 0, 100000000],
                ['arenaXp', 0, 100000000],
                ['episodesCount', 0, 100000],
                ['chaptersCount', 0, 200000],
                ['booksCount', 0, 20000],
                ['cinemaCount', 0, 20000],
                ['arenaWins', 0, 50000],
                ['xp', 0, 100000000],
                ['lifetimeXP', 0, 100000000],
                ['seasonalXP', 0, 100000000],
                ['level', 1, 10000],
                ['streak', 0, 10000],
                ['dailyStreak', 0, 10000],
                ['referralCount', 0, 10000],
                ['referralXpEarned', 0, 10000000],
              ];
              for (const [key, min, max] of numSpecs) {
                const v = clampNum(sourceExisting[key], min, max);
                if (v !== undefined) sanitizedFriend[key] = v;
              }

              const strSpecs: Array<[string, number]> = [
                ['astralRank', 40],
                ['activeSeasonKey', 24],
                ['rankTitle', 80],
                ['lastActiveDate', 16],
                ['friendCode', 20],
              ];
              for (const [key, maxLen] of strSpecs) {
                const v = cleanStr(sourceExisting[key], maxLen);
                if (v !== undefined) sanitizedFriend[key] = v;
              }

              if (
                sourceExisting.contentMix &&
                typeof sourceExisting.contentMix === 'object' &&
                !Array.isArray(sourceExisting.contentMix)
              ) {
                const rawMix = sourceExisting.contentMix as Record<string, unknown>;
                const allowedMixKeys = [
                  'animePct', 'mangaPct', 'cinemaPct', 'bookPct',
                  'animeCount', 'mangaCount', 'cinemaCount', 'bookCount',
                  'moviePct', 'seriesPct', 'kdramaPct', 'totalTracked',
                ];
                const cleanMix: Record<string, number> = {};
                for (const mk of allowedMixKeys) {
                  const v = clampNum(rawMix[mk], 0, 100000000);
                  if (v !== undefined) cleanMix[mk] = v;
                }
                if (Object.keys(cleanMix).length > 0) sanitizedFriend.contentMix = cleanMix;
              }

              if (
                sourceExisting.topGenres &&
                typeof sourceExisting.topGenres === 'object' &&
                !Array.isArray(sourceExisting.topGenres)
              ) {
                const rawGenres = sourceExisting.topGenres as Record<string, unknown>;
                const cleanGenres: Record<string, Array<{name: string; count: number}>> = {};
                for (const gk of ['anime', 'manga', 'cinema']) {
                  if (!Array.isArray(rawGenres[gk])) continue;
                  const items = (rawGenres[gk] as unknown[])
                    .slice(0, 8)
                    .map((g) => {
                      if (!g || typeof g !== 'object') return null;
                      const gr = g as Record<string, unknown>;
                      const name = typeof gr.name === 'string' ? gr.name.trim().slice(0, 60) : '';
                      const count = clampNum(gr.count, 0, 1000000);
                      if (!name || count === undefined) return null;
                      return {name, count};
                    })
                    .filter((x): x is {name: string; count: number} => x !== null);
                  cleanGenres[gk] = items;
                }
                if (Object.keys(cleanGenres).length > 0) sanitizedFriend.topGenres = cleanGenres;
              }

              if (Array.isArray(sourceExisting.currentlyWatching)) {
                const cleanWatching: Array<Record<string, unknown>> = [];
                for (const cw of sourceExisting.currentlyWatching.slice(0, 5)) {
                  if (!cw || typeof cw !== 'object') continue;
                  const rec = cw as Record<string, unknown>;
                  const anilistId = Number(rec.anilistId);
                  const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 240) : '';
                  if (!Number.isFinite(anilistId) || !title) continue;
                  const entry: Record<string, unknown> = {anilistId, title};
                  if (typeof rec.coverImage === 'string' && rec.coverImage.trim()) {
                    entry.coverImage = rec.coverImage.trim().slice(0, 500);
                  }
                  if (typeof rec.mediaType === 'string' && rec.mediaType.trim()) {
                    entry.mediaType = rec.mediaType.trim().slice(0, 20);
                  }
                  if (typeof rec.progressText === 'string' && rec.progressText.trim()) {
                    entry.progressText = rec.progressText.trim().slice(0, 60);
                  }
                  cleanWatching.push(entry);
                }
                sanitizedFriend.currentlyWatching = cleanWatching;
              }

              if (Array.isArray(sourceExisting.pastSeasonTrophies)) {
                const cleanTrophies: Array<{seasonKey: string; rankName: string; xp: number}> = [];
                for (const tr of sourceExisting.pastSeasonTrophies.slice(0, 24)) {
                  if (!tr || typeof tr !== 'object') continue;
                  const rec = tr as Record<string, unknown>;
                  const seasonKey = typeof rec.seasonKey === 'string' ? rec.seasonKey.trim().slice(0, 24) : '';
                  const rankName = typeof rec.rankName === 'string' ? rec.rankName.trim().slice(0, 60) : '';
                  const xpVal = clampNum(rec.xp, 0, 100000000);
                  if (!seasonKey || !rankName || xpVal === undefined) continue;
                  cleanTrophies.push({seasonKey, rankName, xp: xpVal});
                }
                sanitizedFriend.pastSeasonTrophies = cleanTrophies;
              }
            }

            return sanitizedFriend;
          };

          if (friendSnap.exists()) {
            const existingFriendData = friendSnap.data() as Record<string, unknown>;
            const baseUpdate: Record<string, unknown> = {
              displayName: nextDisplayName,
              username: nextUsername,
              avatar: nextPhoto || '',
              photoURL: nextPhoto || '',
              bannerUrl: nextBanner || '',
              mood: nextMood || '',
              bio: nextMood || '',
              favoriteCharacter: nextFavChar || '',
              topFavorites: nextTopFavorites,
              top3x3: nextTopFavorites,
              featuredTop5Categories: nextFeaturedTop5Categories,
              isListPublic: Boolean(isListPublicRef.current),
              updatedAt: serverTimestamp(),
            };
            const includeRole = writableRole !== 'member' || userRole === 'member';
            try {
              await setDoc(
                friendRef,
                {
                  ...baseUpdate,
                  ...(includeRole ? {role: writableRole} : {}),
                },
                {merge: true}
              );
            } catch (updateErr) {
              if (isPermissionDeniedError(updateErr)) {
                try {
                  await setDoc(friendRef, baseUpdate, {merge: true});
                } catch (baseErr) {
                  if (isPermissionDeniedError(baseErr)) {
                    const sanitizedFriendDoc = buildStrictlySanitizedFriendProfileDoc(existingFriendData);
                    await setDoc(friendRef, sanitizedFriendDoc).catch(() => undefined);
                  }
                }
              }
            }
          } else {
            const baseCreate: Record<string, unknown> = {
              uid: user.uid,
              displayName: nextDisplayName,
              username: nextUsername,
              avatar: nextPhoto || '',
              photoURL: nextPhoto || '',
              bannerUrl: nextBanner || '',
              mood: nextMood || '',
              bio: nextMood || '',
              favoriteCharacter: nextFavChar || '',
              topFavorites: nextTopFavorites,
              top3x3: nextTopFavorites,
              featuredTop5Categories: nextFeaturedTop5Categories,
              episodesWatched: 0,
              chaptersRead: 0,
              moviesWatched: 0,
              completedCount: 0,
              xp: xpStats.lifetimeXP,
              lifetimeXP: xpStats.lifetimeXP,
              level: lvInfo.level,
              rankTitle: levelMeta.title,
              streak: xpStats.dailyStreak,
              dailyStreak: xpStats.dailyStreak,
              ...(xpStats.lastActiveDate ? {lastActiveDate: xpStats.lastActiveDate} : {}),
              isListPublic: Boolean(isListPublicRef.current),
              visibility: 'friends',
              updatedAt: serverTimestamp(),
            };
            const canWriteMember = writableRole === 'member' && userRole === 'member';
            const initialRolePatch =
              writableRole !== 'member'
                ? {role: writableRole}
                : canWriteMember
                ? {role: 'member' as const}
                : {};
            try {
              await setDoc(friendRef, {...baseCreate, ...initialRolePatch}, {merge: true});
            } catch (createErr) {
              if (isPermissionDeniedError(createErr) && 'role' in initialRolePatch) {
                await setDoc(friendRef, baseCreate, {merge: true}).catch(() => undefined);
              }
            }
          }
        } catch {
          // Non-fatal: private profile in users/{uid} already saved cleanly
        }
      }
    },
    [
      user,
      isBanned,
      isOwner,
      isOrphanedUsernameOwner,
      userRole,
      userPrivateDoc,
      isSentinelVerifiedInDb,
      xpStats,
      currentUserProfile,
    ]
  );

  const setCustomAvatar = useCallback(
    async (rawUrl: string) => {
      const activeAuthUid = auth.currentUser?.uid;
      if (!user || !activeAuthUid || activeAuthUid !== user.uid) {
        throw new Error('Sign in with your account to update your avatar.');
      }
      const cleaned = sanitizeAvatarString(rawUrl);
      await updateUserProfile({photoURL: cleaned});
    },
    [user, updateUserProfile]
  );

  const addMangaExtension = useCallback((name: string, urlTemplate: string) => {
    const cleanName = name.trim().slice(0, 60);
    const cleanTpl = urlTemplate.trim().slice(0, 300);
    if (!cleanName || (!cleanTpl.startsWith('http://') && !cleanTpl.startsWith('https://'))) return;
    const id =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 28) || 'ext';
    setMangaExtensions((prev) => [
      ...prev,
      {
        id: `${id}-${Date.now().toString(36)}`,
        name: cleanName,
        urlTemplate: cleanTpl,
        enabled: true,
      },
    ]);
  }, []);

  const toggleMangaExtension = useCallback((id: string) => {
    setMangaExtensions((prev) =>
      prev.map((ext) => (ext.id === id ? {...ext, enabled: !ext.enabled} : ext))
    );
  }, []);

  const removeMangaExtension = useCallback((id: string) => {
    setMangaExtensions((prev) => prev.filter((ext) => ext.id !== id));
  }, []);

  const resetMangaExtensions = useCallback(() => {
    setMangaExtensions(DEFAULT_MANGA_EXTENSIONS);
  }, []);

  const requestSignIn = useCallback(
    (reason?: string) => {
      if (reason) setSignInReason(reason);
      if (!authReady) {
        void ensureAuthPersistenceReady().then(() => {
          if (!auth.currentUser) {
            setSignInPromptOpen(true);
          }
        });
        return;
      }
      if (!auth.currentUser) {
        setSignInPromptOpen(true);
      }
    },
    [authReady]
  );

  const signIn = useCallback(async () => {
    await signInWithGooglePopup();
    setSignInPromptOpen(false);
  }, []);

  const resetAllUserState = useCallback(
    (wipeUid?: string | null, opts?: {wipeStorage?: boolean}) => {
      const wipeStorage = opts?.wipeStorage === true && Boolean(wipeUid);
      clearUserLocalCaches(
        wipeStorage && wipeUid
          ? {deleteAvatarUid: wipeUid, deleteAppLockUid: wipeUid}
          : {preserveUidBackups: true}
      );
      if (wipeStorage && wipeUid) {
      void removeUserCacheFromIdb(getWatchlistIdbKey(wipeUid));
      try {
        localStorage.removeItem(scopedStorageKey(LOCAL_PROFILE_META_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(LOCAL_XP_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(LOCAL_USER_SETTINGS_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(OFFLINE_WATCHLIST_CACHE_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(OFFLINE_QUEUE_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(LOCAL_PUBLIC_SHELF_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(LOCAL_ONBOARDING_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(LOCAL_FRIEND_PROFILES_CACHE_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(LOCAL_FRIENDSHIPS_CACHE_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(LOCAL_CUSTOM_LISTS_CACHE_KEY, wipeUid));
        localStorage.removeItem(scopedStorageKey(LOCAL_PENDING_PROFILE_SYNC_KEY, wipeUid));
        localStorage.removeItem(`ryuxy_last_celebrated_rank_${wipeUid}`);
        localStorage.removeItem(`ryuxy_last_celebrated_role_${wipeUid}`);
        localStorage.removeItem(`ryuxy_last_seen_season_${wipeUid}`);
        localStorage.removeItem(`ryuxy_last_season_reset_${wipeUid}`);
      } catch {
        // ignore
      }
    }
    try {
      localStorage.removeItem(MANGA_EXTENSIONS_KEY);
    } catch {
      // ignore
    }
    saveStoredCinemaKeys({tmdbKey: '', omdbKey: ''});
    watchlistRef.current = {};
    watchlistHydratedFromServerRef.current = false;
    watchlistHydrationFailedRef.current = false;
    lastWatchlistProfileSyncSigRef.current = '';
    socialLastFetchedAtRef.current = 0;
    socialFullLastFetchedAtRef.current = 0;
    adminLastFetchedAtRef.current = 0;
    listsLastFetchedAtRef.current = 0;
    socialRefreshInFlightRef.current = null;
    directLinksFetchInFlightRef.current = null;
    if (friendSyncTimerRef.current !== null) {
      window.clearTimeout(friendSyncTimerRef.current);
      friendSyncTimerRef.current = null;
    }
    if (bootExtSyncTimerRef.current !== null) {
      window.clearTimeout(bootExtSyncTimerRef.current);
      bootExtSyncTimerRef.current = null;
    }
    pendingFriendSyncRef.current = null;
    pendingFriendSyncPromiseRef.current = null;
    pendingFriendSyncResolveRef.current?.();
    pendingFriendSyncResolveRef.current = null;
    bookProgressCacheRef.current = {};
    notifiedReferralIdsRef.current.clear();
    syncingWidgetIncRef.current = false;
    setWatchlist({});
    setGroupWatchlist([]);
    setFriendProfiles([]);
    setActivities([]);
    activityReactionsRef.current = {};
    setActivityReactions({});
    setRequests([]);
    setPolls([]);
    setPollVotes({});
    setBrokenLinkReports([]);
    setProfileReports([]);
    setAllDirectLinks([]);
    setLinkSubmissions([]);
    setReferrals([]);
    setMyReferralRecord(null);
    streakCheckedDateRef.current = '';
    claimedSubIdsRef.current.clear();
    releasingIdsRef.current.clear();
    airedCapsRef.current.clear();
    setAiredEpisodeCaps({});
    optimisticLocksRef.current.clear();
    syncedExtsBootUidRef.current = '';
    setCustomLists([]);
    setSharedWatchlists([]);
    setArenaScores([]);
    setSystemRoles({sentinels: [], updatedBy: ''});
    setDeletedUids([]);
    autoXpReconcileKeyRef.current = '';
    setSystemRolesLoaded(false);
    setMyAdminLoaded(false);
    setUserDocLoaded(false);
    setWatchlistLoaded(false);
    setAppSettingsLoaded(false);
    setPendingLevelMilestone(null);
    milestoneInitUidRef.current = '';
    milestoneTriggeredFloorRef.current = -1;
    setAdminRecords([]);
    setMyAdminRecord(null);
    setUserPrivateDoc(null);
    setLocalListPublic(true);
    stickyRoleRef.current = {uid: '', role: 'member'};
    setStaffLogs([]);
    setFriendships([]);
    setFriendRequests([]);
    setPublicProfileUid(null);
    setLocalAvatarUrl('');
    setPreferences((prev) => ({...prev, customAvatarUrl: '', aiApiKey: ''}));
    setMangaExtensions(DEFAULT_MANGA_EXTENSIONS);
    setLocalProfileMeta({topFavorites: []});
    setLocalXpStats(DEFAULT_XP_STATS());
    const resetSettings = DEFAULT_USER_APP_SETTINGS();
    userSettingsRef.current = resetSettings;
    setUserSettings(resetSettings);
    setPendingSyncCount(0);
    writeLastUid(null);
  }, []);

  const signOut = useCallback(async () => {
    const signingOutUid = userRef.current?.uid ?? auth.currentUser?.uid ?? null;
    isSigningOutRef.current = true;
    teardownAuthSubscriptions();
    resetAllUserState(signingOutUid, {wipeStorage: false});
    try {
      await signOutAccount();
    } finally {
      isSigningOutRef.current = false;
    }
  }, [resetAllUserState, teardownAuthSubscriptions]);

  const refreshAuthUser = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      await current.reload();
    } catch {
      // ignore reload failure
    }
    const active = auth.currentUser;
    setUser(active);
    setAuthRefreshTick((t) => t + 1);
    if (!active) return;

    const linkedProviders = getSanitizedLinkedProviders(active);
    const ownerNow = isOwnerAuthUser(active, userPrivateDoc);

    try {
      const userRef = doc(db, 'users', active.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const existingData = snap.data() as {
          email?: string;
          phoneNumber?: string;
          role?: string;
          isOwner?: boolean;
        };
        const patch: Record<string, unknown> = {
          linkedProviders,
          updatedAt: serverTimestamp(),
        };
        if (existingData.email !== undefined) {
          patch.email = deleteField();
        }
        if (existingData.phoneNumber !== undefined) {
          patch.phoneNumber = deleteField();
        }
        if (ownerNow && (existingData.role !== 'owner' || existingData.isOwner !== true)) {
          await setDoc(
            userRef,
            {
              ...patch,
              role: 'owner',
              isOwner: true,
            },
            {merge: true}
          ).catch(async () => {
            await setDoc(userRef, patch, {merge: true}).catch(() => undefined);
          });
        } else {
          await setDoc(userRef, patch, {merge: true}).catch(() => undefined);
        }
      }
    } catch {
      // non-blocking sync
    }
  }, [userPrivateDoc]);

  const unlinkPhonePin = useCallback(async () => {
    await unlinkPhonePinFromCurrentUser();
    await refreshAuthUser();
  }, [refreshAuthUser]);

  const deleteAccount = useCallback(
    async (options?: {reauthenticated?: boolean}) => {
      const current = auth.currentUser;
      if (!current) {
        throw new Error('Sign in to delete your account.');
      }

      const lastSignInMs = current.metadata?.lastSignInTime
        ? Date.parse(current.metadata.lastSignInTime)
        : 0;
      let authTimeMs = lastSignInMs;
      if (options?.reauthenticated !== true) {
        try {
          const tokenResult = await current.getIdTokenResult(true);
          const parsedAuthTime = tokenResult?.authTime ? Date.parse(tokenResult.authTime) : 0;
          if (Number.isFinite(parsedAuthTime) && parsedAuthTime > 0) {
            authTimeMs = parsedAuthTime;
          }
        } catch {
          // Fall back to metadata.lastSignInTime
        }
      }
      const isRecent =
        options?.reauthenticated === true ||
        (Number.isFinite(authTimeMs) && authTimeMs > 0 && Date.now() - authTimeMs < 60 * 1000);

      if (!isRecent) {
        const reauthErr = new Error(
          'Please re-authenticate before deleting your Ryuxy account.'
        ) as Error & {code?: string};
        reauthErr.code = 'auth/requires-recent-login';
        throw reauthErr;
      }

      const uid = current.uid;
      const usernamesToDelete = new Set<string>();
      const addNormalizedHandle = (raw?: string | null) => {
        const cleanHandle = normalizeUsername(raw || '');
        if (/^[a-z0-9_]{3,24}$/.test(cleanHandle)) {
          usernamesToDelete.add(cleanHandle);
        }
      };
      addNormalizedHandle(currentUserProfile.username);
      addNormalizedHandle(userPrivateDoc?.username);

      const [userSnap, friendSnap] = await Promise.all([
        getDoc(doc(db, 'users', uid)).catch(() => null),
        getDoc(doc(db, 'friendProfiles', uid)).catch(() => null),
      ]);
      if (userSnap?.exists()) {
        addNormalizedHandle((userSnap.data() as {username?: string}).username);
      }
      if (friendSnap?.exists()) {
        addNormalizedHandle((friendSnap.data() as {username?: string}).username);
      }

      const deleteRefs = new Map<string, ReturnType<typeof doc>>();
      const addDeleteRef = (ref: ReturnType<typeof doc>) => {
        deleteRefs.set(ref.path, ref);
      };

      // 1. Delete personal watchlist subcollection
      try {
        const wlSnap = await getDocs(collection(db, 'users', uid, 'watchlist'));
        wlSnap.docs.forEach((d) => addDeleteRef(d.ref));
      } catch {
        Object.keys(watchlist).forEach((id) =>
          addDeleteRef(doc(db, 'users', uid, 'watchlist', String(id)))
        );
      }

      // 2. Delete user app settings doc
      addDeleteRef(doc(db, 'users', uid, 'settings', 'app'));

      // 3. Release username reservations immediately (best-effort) + include in cleanup refs
      if (usernamesToDelete.size > 0) {
        await Promise.allSettled(
          Array.from(usernamesToDelete).map((handle) =>
            deleteDoc(doc(db, 'usernames', handle)).catch(() => undefined)
          )
        );
      }
      usernamesToDelete.forEach((handle) => {
        addDeleteRef(doc(db, 'usernames', handle));
      });

      // 4. Delete custom lists owned by user
      try {
        const listsSnap = await getDocs(
          query(collection(db, 'custom_lists'), where('uid', '==', uid))
        );
        listsSnap.docs.forEach((d) => addDeleteRef(d.ref));
      } catch {
        customLists
          .filter((l) => l.uid === uid)
          .forEach((l) => addDeleteRef(doc(db, 'custom_lists', l.id)));
      }

      // 5. Delete friendships & friend requests
      try {
        const friendshipsSnap = await getDocs(
          query(collection(db, 'friendships'), where('uids', 'array-contains', uid))
        );
        friendshipsSnap.docs.forEach((d) => addDeleteRef(d.ref));
      } catch {
        friendships.forEach((f) => addDeleteRef(doc(db, 'friendships', f.id)));
      }

      try {
        const [inReqs, outReqs] = await Promise.all([
          getDocs(query(collection(db, 'friend_requests'), where('toUid', '==', uid))),
          getDocs(query(collection(db, 'friend_requests'), where('fromUid', '==', uid))),
        ]);
        [...inReqs.docs, ...outReqs.docs].forEach((d) => addDeleteRef(d.ref));
      } catch {
        friendRequests.forEach((r) => addDeleteRef(doc(db, 'friend_requests', r.id)));
      }

      // 6. Delete all user-owned social, chat, arena, subcollection & group docs completely
      const [
        groupSnap,
        sharedSnap,
        actSnap,
        reqSnap,
        pollSnap,
        reportSnap,
        arenaSnap,
        subSnap,
        chatSnap,
        claimedHandleSnap,
        listsSubSnap,
        friendsSubSnap,
        notifSubSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'groupWatchlist'), where('uid', '==', uid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'shared_watchlists'), where('uid', '==', uid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'activity'), where('uid', '==', uid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'requests'), where('uid', '==', uid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'polls'), where('uid', '==', uid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'broken_link_reports'), where('uid', '==', uid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'arena_scores'), where('uid', '==', uid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'link_submissions'), where('uid', '==', uid))).catch(() => null),
        getDocs(query(collection(db, 'community_chat'), where('uid', '==', uid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'usernames'), where('uid', '==', uid))).catch(() => null),
        getDocs(collection(db, 'users', uid, 'lists')).catch(() => null),
        getDocs(collection(db, 'users', uid, 'friends')).catch(() => null),
        getDocs(collection(db, 'users', uid, 'notifications')).catch(() => null),
      ]);

      [
        groupSnap,
        sharedSnap,
        actSnap,
        reqSnap,
        pollSnap,
        reportSnap,
        arenaSnap,
        subSnap,
        chatSnap,
        claimedHandleSnap,
        listsSubSnap,
        friendsSubSnap,
        notifSubSnap,
      ].forEach((snap) => {
        snap?.docs.forEach((d) => addDeleteRef(d.ref));
      });

      const groupIds = new Set<string>();
      Object.keys(watchlist).forEach((id) => groupIds.add(`${uid}_${id}`));
      groupWatchlist.filter((g) => g.uid === uid && g.id).forEach((g) => groupIds.add(g.id!));
      groupIds.forEach((gid) => addDeleteRef(doc(db, 'groupWatchlist', gid)));

      sharedWatchlists
        .filter((s) => s.uid === uid)
        .forEach((s) => addDeleteRef(doc(db, 'shared_watchlists', s.id)));
      activities
        .filter((a) => a.uid === uid && a.id)
        .forEach((a) => addDeleteRef(doc(db, 'activity', a.id!)));
      requests
        .filter((r) => r.uid === uid && r.id)
        .forEach((r) => addDeleteRef(doc(db, 'requests', r.id!)));
      polls
        .filter((p) => p.uid === uid)
        .forEach((p) => addDeleteRef(doc(db, 'polls', p.id)));
      brokenLinkReports
        .filter((b) => b.uid === uid)
        .forEach((b) => addDeleteRef(doc(db, 'broken_link_reports', b.id)));
      arenaScores
        .filter((a) => a.uid === uid)
        .forEach((a) => addDeleteRef(doc(db, 'arena_scores', a.id)));
      linkSubmissions
        .filter((s) => s.uid === uid)
        .forEach((s) => addDeleteRef(doc(db, 'link_submissions', s.id)));
      addDeleteRef(doc(db, 'referrals', uid));
      if (isOwner) {
        addDeleteRef(doc(db, 'admins', uid));
      }

      const allDeleteRefs = Array.from(deleteRefs.values());
      for (let i = 0; i < allDeleteRefs.length; i += 400) {
        const chunk = allDeleteRefs.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((ref) => batch.delete(ref));
        try {
          await batch.commit();
        } catch {
          await Promise.allSettled(chunk.map((ref) => deleteDoc(ref).catch(() => undefined)));
        }
      }

      // 7. Delete friendProfiles/{uid} and users/{uid} before deleting Firebase Auth user
      await Promise.allSettled([
        deleteDoc(doc(db, 'friendProfiles', uid)),
        deleteDoc(doc(db, 'users', uid)),
      ]);

      // Remove immediately from in-memory + cached friendProfiles
      setFriendProfiles((prev) => {
        const next = prev.filter((fp) => fp.uid !== uid);
        persistFriendProfilesCache(next, uid);
        return next;
      });

      // 8. Tear down listeners & wipe all local state including this account's per-UID storage
      isSigningOutRef.current = true;
      teardownAuthSubscriptions();
      resetAllUserState(uid, {wipeStorage: true});

      // 9. Delete Firebase Auth account
      try {
        await deleteCurrentFirebaseUser();
        try {
          localStorage.removeItem(PREFERENCES_STORAGE_KEY);
          localStorage.removeItem(MANGA_EXTENSIONS_KEY);
          localStorage.removeItem(LOCAL_DIRECT_LINKS_CACHE_KEY);
        } catch {
          // ignore
        }
        setUser(null);
      } finally {
        isSigningOutRef.current = false;
      }
    },
    [
      currentUserProfile.username,
      userPrivateDoc?.username,
      watchlist,
      customLists,
      friendships,
      friendRequests,
      groupWatchlist,
      sharedWatchlists,
      activities,
      requests,
      polls,
      brokenLinkReports,
      arenaScores,
      linkSubmissions,
      resetAllUserState,
      teardownAuthSubscriptions,
      isOwner,
    ]
  );

  // Auth listener, UID switch cache isolation, & user profile bootstrap
  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | undefined;

    void (async () => {
      await ensureAuthPersistenceReady();
      if (cancelled) return;

      unsub = onAuthStateChanged(auth, async (firebaseUser) => {
        if (cancelled) return;
        const nextUid = firebaseUser?.uid ?? null;
        if (prevUidRef.current && prevUidRef.current !== nextUid) {
          const previousUid = prevUidRef.current;
          teardownAuthSubscriptions();
          resetAllUserState(previousUid, {wipeStorage: false});
        }
        prevUidRef.current = nextUid;
        writeLastUid(nextUid);

        setUser(firebaseUser);
        setAuthReady(true);

        if (!firebaseUser) {
          teardownAuthSubscriptions();
          setMyAdminRecord(null);
          setUserPrivateDoc(null);
          setLocalAvatarUrl('');
          setUserDocLoaded(true);
          setWatchlistLoaded(true);
          setAppSettingsLoaded(true);
          stickyRoleRef.current = {uid: '', role: 'member'};
          return;
        }

        setUserDocLoaded(false);
        setWatchlistLoaded(false);
        setAppSettingsLoaded(false);
        setSignInPromptOpen(false);

        // Hydrate strictly per-UID local caches with isolated per-key fault tolerance
        const uid = firebaseUser.uid;
        const publicRaw = safeReadLocalString(scopedStorageKey(LOCAL_PUBLIC_SHELF_KEY, uid));
        if (publicRaw === 'false') setLocalListPublic(false);
        else if (publicRaw === 'true') setLocalListPublic(true);

        const parsedMeta = safeReadLocalJson<Partial<EditableProfileData> | null>(
          scopedStorageKey(LOCAL_PROFILE_META_KEY, uid),
          null
        );
        if (parsedMeta && typeof parsedMeta === 'object') {
          setLocalProfileMeta({
            ...parsedMeta,
            topFavorites: toSafeArray<FavoriteSlot>(parsedMeta.topFavorites).slice(0, 5),
            featuredTop5Categories: sanitizeFeaturedTop5Categories(parsedMeta.featuredTop5Categories),
          });
        } else {
          setLocalProfileMeta({topFavorites: []});
        }

        const parsedXp = safeReadLocalJson<Partial<XpStats> | null>(
          scopedStorageKey(LOCAL_XP_KEY, uid),
          null
        );
        if (parsedXp && typeof parsedXp === 'object') {
          setLocalXpStats({
            ...DEFAULT_XP_STATS(),
            lifetimeXP: typeof parsedXp.lifetimeXP === 'number' && Number.isFinite(parsedXp.lifetimeXP) ? Math.max(0, Math.round(parsedXp.lifetimeXP)) : 0,
            dailyStreak: typeof parsedXp.dailyStreak === 'number' && Number.isFinite(parsedXp.dailyStreak) ? Math.max(0, Math.round(parsedXp.dailyStreak)) : 0,
            lastActiveDate: typeof parsedXp.lastActiveDate === 'string' ? parsedXp.lastActiveDate : '',
          });
        } else {
          setLocalXpStats(DEFAULT_XP_STATS());
        }

        const seenOnboardingLocal =
          safeReadLocalString(scopedStorageKey(LOCAL_ONBOARDING_KEY, uid)) === 'true';

        const parsedSettings = safeReadLocalJson<Partial<LocalUserAppSettingsState> | null>(
          scopedStorageKey(LOCAL_USER_SETTINGS_KEY, uid),
          null
        );
        if (parsedSettings && typeof parsedSettings === 'object') {
          const repos = toSafeArray<SuwayomiExtensionRepo>(parsedSettings.extensionRepos).map(
            (r) => ({
              ...r,
              name:
                !r.name || r.name === 'raw.githubusercontent.com'
                  ? deriveExtensionRepoName(r.url)
                  : r.name,
            })
          );
          const hydratedSettings: LocalUserAppSettingsState = {
            extensionRepos: repos.some((r) => r.url === DEFAULT_KEIYOUSHI_REPO.url)
              ? repos
              : [DEFAULT_KEIYOUSHI_REPO, ...repos],
            installedExtPkgs: toSafeArray<string>(parsedSettings.installedExtPkgs),
            optionalTmdbKey:
              typeof parsedSettings.optionalTmdbKey === 'string'
                ? parsedSettings.optionalTmdbKey
                : '',
            optionalOmdbKey:
              typeof parsedSettings.optionalOmdbKey === 'string'
                ? parsedSettings.optionalOmdbKey
                : '',
            xpLedger:
              parsedSettings.xpLedger && typeof parsedSettings.xpLedger === 'object'
                ? parsedSettings.xpLedger
                : {},
            triviaDaily: parsedSettings.triviaDaily?.dateKey
              ? parsedSettings.triviaDaily
              : {dateKey: '', completedRuns: 0, xpEarnedToday: 0},
            monthlyActivity:
              parsedSettings.monthlyActivity && typeof parsedSettings.monthlyActivity === 'object'
                ? parsedSettings.monthlyActivity
                : {},
            hiddenStreamSites: toSafeArray<string>(parsedSettings.hiddenStreamSites),
            preferredMusicApp: normalizePreferredMusicApp(
              parsedSettings.preferredMusicApp ?? getStoredPreferredMusicApp()
            ),
            onboardingDone: Boolean(parsedSettings.onboardingDone || seenOnboardingLocal),
            lastCelebratedMilestoneLevel:
              typeof parsedSettings.lastCelebratedMilestoneLevel === 'number' &&
              Number.isFinite(parsedSettings.lastCelebratedMilestoneLevel)
                ? Math.floor(parsedSettings.lastCelebratedMilestoneLevel)
                : undefined,
            lastCelebratedNamedLevel:
              typeof (parsedSettings as {lastCelebratedNamedLevel?: unknown}).lastCelebratedNamedLevel ===
                'number' &&
              Number.isFinite(
                (parsedSettings as {lastCelebratedNamedLevel?: number}).lastCelebratedNamedLevel
              )
                ? Math.floor(
                    (parsedSettings as {lastCelebratedNamedLevel: number}).lastCelebratedNamedLevel
                  )
                : undefined,
            lastCelebratedSequence:
              typeof (parsedSettings as {lastCelebratedSequence?: unknown}).lastCelebratedSequence ===
                'number' &&
              Number.isFinite(
                (parsedSettings as {lastCelebratedSequence?: number}).lastCelebratedSequence
              ) &&
              (parsedSettings as {lastCelebratedSequence: number}).lastCelebratedSequence >= 0 &&
              (parsedSettings as {lastCelebratedSequence: number}).lastCelebratedSequence <= 9
                ? Math.floor(
                    (parsedSettings as {lastCelebratedSequence: number}).lastCelebratedSequence
                  )
                : undefined,
            awardedTitleKeys: toSafeArray<string>(parsedSettings.awardedTitleKeys),
            highestRewardedProgress:
              parsedSettings.highestRewardedProgress &&
              typeof parsedSettings.highestRewardedProgress === 'object'
                ? parsedSettings.highestRewardedProgress
                : {},
            completedRewardedKeys: toSafeArray<string>(parsedSettings.completedRewardedKeys),
            completionTimestamps:
              parsedSettings.completionTimestamps &&
              typeof parsedSettings.completionTimestamps === 'object'
                ? parsedSettings.completionTimestamps
                : {},
            ratedTitleKeys: toSafeArray<string>(
              (parsedSettings as {ratedTitleKeys?: string[]}).ratedTitleKeys
            ),
            ratedEpisodeKeys: toSafeArray<string>(
              (parsedSettings as {ratedEpisodeKeys?: string[]}).ratedEpisodeKeys
            ),
          };
          userSettingsRef.current = hydratedSettings;
          setUserSettings(hydratedSettings);
        } else {
          const defaultHydrated = {
            ...DEFAULT_USER_APP_SETTINGS(),
            onboardingDone: seenOnboardingLocal,
          };
          userSettingsRef.current = defaultHydrated;
          setUserSettings(defaultHydrated);
        }

        const parsedWl = safeReadLocalJson<Record<number, WatchlistEntry> | null>(
          scopedStorageKey(OFFLINE_WATCHLIST_CACHE_KEY, uid),
          null
        );
        if (parsedWl && typeof parsedWl === 'object') {
          const cleanWl = sanitizeWatchlistCacheMap(parsedWl);
          watchlistRef.current = cleanWl;
          setWatchlist(cleanWl);
        } else {
          void loadUserCacheFromIdb<Record<number, WatchlistEntry>>(getWatchlistIdbKey(uid)).then(
            (idbMap) => {
              if (cancelled || auth.currentUser?.uid !== uid || !idbMap) return;
              if (Object.keys(watchlistRef.current).length > 0) return;
              const clean = sanitizeWatchlistCacheMap(idbMap);
              if (Object.keys(clean).length > 0) {
                watchlistRef.current = clean;
                setWatchlist(clean);
              }
            }
          );
        }

        const parsedProfiles = safeReadLocalJson<FriendProfile[] | null>(
          scopedStorageKey(LOCAL_FRIEND_PROFILES_CACHE_KEY, uid),
          null
        );
        if (Array.isArray(parsedProfiles) && parsedProfiles.length > 0) {
          setFriendProfiles(parsedProfiles);
        }

        const parsedFriendships = safeReadLocalJson<FriendshipRecord[] | null>(
          scopedStorageKey(LOCAL_FRIENDSHIPS_CACHE_KEY, uid),
          null
        );
        if (Array.isArray(parsedFriendships) && parsedFriendships.length > 0) {
          setFriendships(parsedFriendships);
        }

        const parsedCustomLists = safeReadLocalJson<CustomList[] | null>(
          scopedStorageKey(LOCAL_CUSTOM_LISTS_CACHE_KEY, uid),
          null
        );
        if (Array.isArray(parsedCustomLists) && parsedCustomLists.length > 0) {
          setCustomLists(parsedCustomLists);
        }

        try {
          setPendingSyncCount(readOfflineQueue(uid).length);
        } catch {
          setPendingSyncCount(0);
        }

        const linkedProviders = getSanitizedLinkedProviders(firebaseUser);

        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const snap = await getDoc(userRef);
          if (cancelled || auth.currentUser?.uid !== firebaseUser.uid) return;
          const existingData = snap.exists()
            ? (snap.data() as {
                displayName?: string;
                name?: string;
                username?: string;
                avatar?: string;
                photoURL?: string;
                mood?: string;
                favoriteCharacter?: string;
                topFavorites?: FavoriteSlot[];
                email?: string;
                phoneNumber?: string;
                role?: string;
                isOwner?: boolean;
                isListPublic?: boolean;
                hasCompletedOnboarding?: boolean;
              })
            : null;

          if (existingData) {
            setUserPrivateDoc(existingData);
            if (typeof existingData.isListPublic === 'boolean') {
              setLocalListPublic(existingData.isListPublic);
            }
            if (existingData.hasCompletedOnboarding === true) {
              setUserSettings((prev) => (prev.onboardingDone ? prev : {...prev, onboardingDone: true}));
            }
          }

          const ownerNow = isOwnerAuthUser(firebaseUser, existingData);
          const resolvedEmail = ownerNow
            ? ADMIN_OWNER_EMAIL
            : resolvePrimaryEmail(firebaseUser).slice(0, 160);

          const safeAuthDisplayName =
            firebaseUser.displayName && !isSyntheticPhoneEmail(firebaseUser.displayName)
              ? firebaseUser.displayName
              : '';
          const safeEmailPrefix = resolvedEmail ? resolvedEmail.split('@')[0] : '';
          const safeName = (
            existingData?.displayName ||
            existingData?.name ||
            safeAuthDisplayName ||
            safeEmailPrefix ||
            'Ryuxy Member'
          ).slice(0, 80);

          let storedUidAvatar = '';
          try {
            storedUidAvatar = sanitizeAvatarString(
              localStorage.getItem(getUserAvatarStorageKey(firebaseUser.uid)) || ''
            );
          } catch {
            // ignore
          }
          const safePhoto = sanitizeAvatarString(
            existingData?.avatar ||
              existingData?.photoURL ||
              storedUidAvatar ||
              firebaseUser.photoURL ||
              ''
          );
          setLocalAvatarUrl(safePhoto);
          if (safePhoto) {
            try {
              localStorage.setItem(getUserAvatarStorageKey(firebaseUser.uid), safePhoto);
            } catch {
              // ignore
            }
          }

          if (!snap.exists()) {
            const initialDoc = {
              uid: firebaseUser.uid,
              displayName: safeName,
              linkedProviders,
              ...(safePhoto ? {avatar: safePhoto, photoURL: safePhoto} : {}),
              ...(ownerNow ? {role: 'owner', isOwner: true} : {}),
              isListPublic: isListPublicRef.current,
              hasCompletedOnboarding: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(userRef, initialDoc).catch(async () => {
              if (ownerNow) {
                const {role: _r, isOwner: _o, ...memberFallback} = initialDoc;
                await setDoc(userRef, memberFallback).catch(() => undefined);
              }
            });
          } else {
            const basePatch: Record<string, unknown> = {
              linkedProviders,
              ...(!existingData?.photoURL && safePhoto ? {photoURL: safePhoto} : {}),
              ...(!existingData?.avatar && safePhoto ? {avatar: safePhoto} : {}),
              ...(existingData?.isListPublic === undefined ? {isListPublic: true} : {}),
              updatedAt: serverTimestamp(),
            };

            if (existingData?.email !== undefined) {
              basePatch.email = deleteField();
            }
            if (existingData?.phoneNumber !== undefined) {
              basePatch.phoneNumber = deleteField();
            }

            if (ownerNow && (existingData?.role !== 'owner' || existingData?.isOwner !== true)) {
              await setDoc(
                userRef,
                {
                  ...basePatch,
                  role: 'owner',
                  isOwner: true,
                },
                {merge: true}
              ).catch(async () => {
                await setDoc(userRef, basePatch, {merge: true}).catch(() => undefined);
              });
            } else {
              await setDoc(userRef, basePatch, {merge: true}).catch(() => undefined);
            }
          }
        } catch {
          // Non-blocking profile sync so auth state & staff role are never disrupted
        } finally {
          if (!cancelled && auth.currentUser?.uid === firebaseUser.uid) {
            setUserDocLoaded(true);
          }
        }
      });
    })();

    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [resetAllUserState, teardownAuthSubscriptions]);

  // Public settings + global announcement + spotlight + integrations (one-time cached session fetch)
  useEffect(() => {
    if (!authReady || publicConfigLoadedRef.current) return;
    let cancelled = false;
    const settingsPath = 'settings/public';

    const loadPublicConfigs = async () => {
      const [publicRes, spotlightRes, integrationsRes] = await Promise.allSettled([
        getDoc(doc(db, 'settings', 'public')),
        getDoc(doc(db, 'systemConfig', 'spotlight')),
        getDoc(doc(db, 'appConfig', 'integrations')),
      ]);
      if (cancelled) return;

      let hadTransientFailure = false;

      if (publicRes.status === 'fulfilled') {
        const snap = publicRes.value;
        if (snap.exists()) {
          const data = snap.data() as {
            searchTemplates?: SearchSiteTemplate[];
            cinemaSearchTemplates?: SearchSiteTemplate[];
            mangaExtensions?: MangaExtension[];
            announcement?: GlobalAnnouncement;
            communityLinks?: Partial<CommunityLinks>;
          };
          if (Array.isArray(data.searchTemplates) && data.searchTemplates.length > 0) {
            setSearchTemplates(
              sanitizeActiveSearchTemplates(
                data.searchTemplates.map((t) => {
                  const tracks = deriveTemplateAudioTracks(t);
                  return {
                    ...t,
                    audioTracks: tracks,
                    languageCategory: tracksToLegacyLanguageCategory(tracks),
                    ...(typeof t.qualityTag === 'string' && t.qualityTag.trim()
                      ? {qualityTag: t.qualityTag.trim().slice(0, 80)}
                      : {}),
                  };
                })
              )
            );
          }
          if (Array.isArray(data.cinemaSearchTemplates) && data.cinemaSearchTemplates.length > 0) {
            setCinemaSearchTemplates(
              data.cinemaSearchTemplates.map((t) => {
                const tracks = deriveTemplateAudioTracks(t);
                return {
                  ...t,
                  audioTracks: tracks,
                  languageCategory: tracksToLegacyLanguageCategory(tracks),
                  ...(typeof t.qualityTag === 'string' && t.qualityTag.trim()
                    ? {qualityTag: t.qualityTag.trim().slice(0, 80)}
                    : {}),
                };
              })
            );
          }
          if (Array.isArray(data.mangaExtensions) && data.mangaExtensions.length > 0) {
            if (!localStorage.getItem(MANGA_EXTENSIONS_KEY)) {
              setMangaExtensions(data.mangaExtensions);
            }
          }
          if (data.communityLinks && typeof data.communityLinks === 'object') {
            setCommunityLinks({
              instagram:
                typeof data.communityLinks.instagram === 'string'
                  ? data.communityLinks.instagram
                  : DEFAULT_COMMUNITY_LINKS.instagram,
              discord:
                typeof data.communityLinks.discord === 'string'
                  ? data.communityLinks.discord
                  : DEFAULT_COMMUNITY_LINKS.discord,
              telegram:
                typeof data.communityLinks.telegram === 'string'
                  ? data.communityLinks.telegram
                  : DEFAULT_COMMUNITY_LINKS.telegram,
            });
          }
          setAnnouncement(data.announcement?.message ? data.announcement : null);
        } else {
          setAnnouncement(null);
        }
      } else {
        const err = publicRes.reason;
        if (isTransientSyncError(err) || isPermissionDeniedError(err)) {
          hadTransientFailure = true;
        } else {
          handleFirestoreError(err, OperationType.GET, settingsPath);
        }
      }

      if (spotlightRes.status === 'fulfilled') {
        const snap = spotlightRes.value;
        if (snap.exists()) {
          const d = snap.data() as HeroSpotlightOverride;
          setSpotlightOverride(d && d.active !== false ? d : null);
        } else {
          setSpotlightOverride(null);
        }
      } else if (isTransientSyncError(spotlightRes.reason)) {
        hadTransientFailure = true;
      }

      if (integrationsRes.status === 'fulfilled') {
        const snap = integrationsRes.value;
        if (snap.exists()) {
          const d = snap.data() as {spotifyClientId?: string};
          const clean = typeof d.spotifyClientId === 'string' ? d.spotifyClientId.trim() : '';
          setSpotifyClientId(clean);
          setSyncedSpotifyClientId(clean);
        }
      } else if (isTransientSyncError(integrationsRes.reason)) {
        hadTransientFailure = true;
      }

      if (!hadTransientFailure) {
        publicConfigLoadedRef.current = true;
      }
    };

    void loadPublicConfigs();
    return () => {
      cancelled = true;
    };
  }, [authReady, isOnline]);

  // Private user role doc + admin record listeners, plus one-time cached session fetch for roles/staff/deleted_users
  // Error callbacks never downgrade Owner role state.
  useEffect(() => {
    if (!authReady || !activeUid) {
      roleConfigLoadedUidRef.current = null;
      setSystemRoles({sentinels: [], updatedBy: ''});
      setSystemRolesLoaded(false);
      setMyAdminLoaded(false);
      return;
    }
    let cancelled = false;

    const unsubUserPrivate = registerAuthUnsub(
      onSnapshot(
        doc(db, 'users', activeUid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data() as {
              role?: string;
              isOwner?: boolean;
              email?: string;
              username?: string;
              displayName?: string;
              name?: string;
              photoURL?: string;
              avatar?: string;
              bannerUrl?: string;
              mood?: string;
              favoriteCharacter?: string;
              topFavorites?: FavoriteSlot[];
              isListPublic?: boolean;
              hasCompletedOnboarding?: boolean;
            };
            setUserPrivateDoc(d);
            if (d.hasCompletedOnboarding === true) {
              setUserSettings((prev) => (prev.onboardingDone ? prev : {...prev, onboardingDone: true}));
            }
          }
          setUserDocLoaded(true);
        },
        () => {
          setUserDocLoaded(true);
        }
      )
    );

    if (roleConfigLoadedUidRef.current !== activeUid) {
      void (async () => {
        const [rolesRes, staffRes, deletedRes] = await Promise.allSettled([
          getDoc(doc(db, 'systemConfig', 'roles')),
          getDoc(doc(db, 'settings', 'staff')),
          getDoc(doc(db, 'system', 'deleted_users')),
        ]);
        if (cancelled) return;

        let hadTransientFailure = false;

        if (rolesRes.status === 'fulfilled') {
          const snap = rolesRes.value;
          if (snap.exists()) {
            const d = snap.data() as Partial<SystemRolesConfig>;
            setSystemRoles({
              sentinels: toSafeArray<string>(d.sentinels).filter(Boolean).slice(0, 2),
              updatedBy: d.updatedBy || '',
              updatedAt: d.updatedAt,
            });
          } else {
            setSystemRoles({sentinels: [], updatedBy: ''});
          }
        } else {
          if (isTransientSyncError(rolesRes.reason)) hadTransientFailure = true;
          setSystemRoles({sentinels: [], updatedBy: ''});
        }
        setSystemRolesLoaded(true);

        if (staffRes.status === 'fulfilled') {
          const snap = staffRes.value;
          if (snap.exists()) {
            const d = snap.data() as Partial<StaffSettings>;
            setStaffSettings({
              sentinelUid: d.sentinelUid || '',
              sentinelUids: toSafeArray<string>(d.sentinelUids).filter(Boolean).slice(0, 2),
              bannedUids: Array.isArray(d.bannedUids) ? d.bannedUids : [],
              updatedBy: d.updatedBy || '',
              updatedAt: d.updatedAt,
            });
          } else {
            setStaffSettings({sentinelUid: '', sentinelUids: [], bannedUids: [], updatedBy: ''});
          }
        } else if (isTransientSyncError(staffRes.reason)) {
          hadTransientFailure = true;
        }

        if (deletedRes.status === 'fulfilled') {
          const snap = deletedRes.value;
          if (snap.exists()) {
            const d = snap.data() as {deletedUids?: unknown};
            setDeletedUids(toSafeArray<string>(d.deletedUids).filter(Boolean));
          } else {
            setDeletedUids([]);
          }
        } else if (isTransientSyncError(deletedRes.reason)) {
          hadTransientFailure = true;
        }

        if (!hadTransientFailure) {
          roleConfigLoadedUidRef.current = activeUid;
        }
      })();
    }

    const unsubMyAdmin = registerAuthUnsub(
      onSnapshot(
        doc(db, 'admins', activeUid),
        (snap) => {
          if (snap.exists()) {
            setMyAdminRecord(snap.data() as AdminRecord);
          } else {
            setMyAdminRecord(null);
          }
          setMyAdminLoaded(true);
        },
        () => {
          setMyAdminLoaded(true);
        }
      )
    );

    return () => {
      cancelled = true;
      unsubUserPrivate();
      unsubMyAdmin();
    };
  }, [authReady, activeUid, isOnline, registerAuthUnsub]);

  // Staff-only collections (admins list + staff_logs) — strictly verified Monarch/Sentinel only & lazy in Admin scope
  useEffect(() => {
    const isVerifiedStaff = isOwner || isSentinelVerifiedInDb;
    if (!authReady || !activeUid || !isStaff || !isVerifiedStaff || isBanned) {
      setAdminRecords([]);
      setStaffLogs([]);
      return;
    }
    if (!adminListenersActive) {
      return;
    }

    const unsubAdmins = registerAuthUnsub(
      onSnapshot(
        collection(db, 'admins'),
        (snap) => {
          const list: AdminRecord[] = [];
          snap.forEach((d) => list.push(d.data() as AdminRecord));
          setAdminRecords(list);
        },
        () => undefined
      )
    );

    const unsubLogs = registerAuthUnsub(
      onSnapshot(
        query(collection(db, 'staff_logs'), orderBy('createdAt', 'desc'), limit(40)),
        (snap) => {
          const list: StaffLog[] = [];
          snap.forEach((d) => list.push({id: d.id, ...(d.data() as Omit<StaffLog, 'id'>)}));
          list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
          setStaffLogs(list);
        },
        () => undefined
      )
    );

    return () => {
      unsubAdmins();
      unsubLogs();
    };
  }, [
    authReady,
    activeUid,
    isStaff,
    isOwner,
    isSentinelVerifiedInDb,
    isBanned,
    adminListenersActive,
    registerAuthUnsub,
  ]);

  const syncFriendProfileStats = useCallback(
    async (
      firebaseUser: User,
      entries: WatchlistEntry[],
      overrideXp?: XpStats,
      overrideIsListPublic?: boolean
    ) => {
      const elapsedSinceLast = Date.now() - lastFriendSyncStartedAtRef.current;
      const queuedPrev = pendingFriendSyncRef.current;
      const mergedOverrideXp = overrideXp ?? queuedPrev?.overrideXp;
      const mergedOverrideIsListPublic =
        overrideIsListPublic !== undefined
          ? overrideIsListPublic
          : queuedPrev?.overrideIsListPublic;

      const runSync = async () => {
        const {
          isBanned: bannedNow,
          xpStats: xpNow,
          customAvatarUrl: customAvatarNow,
          userRole: roleNow,
          isListPublic: isPublicFromState,
          userPrivateDoc: userPrivateFromRef,
          isSentinelVerifiedInDb: sentinelFromRef,
        } = syncProfileContextRef.current;
        if (
          bannedNow ||
          isSigningOutRef.current ||
          !auth.currentUser ||
          auth.currentUser.uid !== firebaseUser.uid ||
          (typeof navigator !== 'undefined' && navigator.onLine === false)
        ) {
          return;
        }
        if (
          (watchlistHydrationFailedRef.current || !watchlistHydratedFromServerRef.current) &&
          entries.length === 0 &&
          !mergedOverrideXp &&
          mergedOverrideIsListPublic === undefined
        ) {
          return;
        }
      const isPublicNow =
        mergedOverrideIsListPublic !== undefined ? mergedOverrideIsListPublic : isPublicFromState;

      let episodesWatched = 0;
      let chaptersRead = 0;
      let moviesWatched = 0;
      let completedCount = 0;

      const finiteClampInt = (val: unknown, min: number, max: number): number => {
        const n = Number(val);
        if (!Number.isFinite(n)) return min;
        return Math.min(max, Math.max(min, Math.round(n)));
      };

      for (const item of entries) {
        const isBook = isBookMedia({id: item.anilistId, type: item.mediaType, format: item.format});
        const isManga = !isBook && isMangaMedia({type: item.mediaType, format: item.format});
        const epVal = Math.max(0, Number(item.episodesWatched) || 0);
        if (isBook) {
          // Tracked in completedCount + contentMix.bookCount without inflating anime/manga counters
        } else if (isManga) {
          chaptersRead += epVal;
        } else if (item.format === 'MOVIE') {
          if (item.status === 'completed' || epVal >= 1) {
            moviesWatched += 1;
          }
        } else {
          episodesWatched += epVal;
        }
        if (item.status === 'completed') {
          completedCount += 1;
        }
      }

      const activeXp = mergedOverrideXp ?? xpNow;
      const minEarnedXp = entries.length > 0 ? computeMinimumEarnedXpFromWatchlist(entries) : 0;
      const safeEpCount = finiteClampInt(episodesWatched, 0, 100000);
      const safeChapterCount = finiteClampInt(chaptersRead, 0, 200000);
      const safeMovieCount = finiteClampInt(moviesWatched, 0, 10000);
      const safeCompleted = finiteClampInt(completedCount, 0, 20000);
      const rawSafeLifetime = finiteClampInt(activeXp.lifetimeXP, 0, 100000000);
      const safeLifetimeXp =
        !mergedOverrideXp && minEarnedXp > 0
          ? Math.max(rawSafeLifetime, minEarnedXp)
          : rawSafeLifetime;
      const safeStreak = finiteClampInt(activeXp.dailyStreak, 0, 10000);
      const safeLastDate = activeXp.lastActiveDate ? String(activeXp.lastActiveDate).slice(0, 16) : '';
      const computedMix = computeContentMix(entries);
      const computedTopGenres: TopGenresByMedium = computeTopGenresByMedium(entries);
      const computedCode = deriveFriendCode(firebaseUser.uid);
      const currentlyWatching: CurrentlyWatchingSummary[] = entries
        .filter((e) => e.status === 'watching')
        .sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt))
        .slice(0, 5)
        .map((e) => {
          const epNum = Math.max(0, Math.round(Number(e.episodesWatched) || 0));
          const totNum =
            typeof e.totalEpisodes === 'number' && Number.isFinite(e.totalEpisodes) && e.totalEpisodes > 0
              ? Math.round(e.totalEpisodes)
              : null;
          return {
            anilistId: Number(e.anilistId) || 1,
            title: String(e.title || 'Untitled').trim().slice(0, 120) || 'Untitled',
            ...(e.coverImage ? {coverImage: String(e.coverImage).slice(0, 500)} : {}),
            ...(e.mediaType === 'ANIME' || e.mediaType === 'MANGA' || e.mediaType === 'CINEMA'
              ? {mediaType: e.mediaType}
              : {}),
            progressText:
              isMangaMedia({type: e.mediaType, format: e.format})
                ? `Ch ${epNum}${totNum ? ` / ${totNum}` : ''}`
                : e.format === 'MOVIE'
                ? 'Movie'
                : `Ep ${epNum}${totNum ? ` / ${totNum}` : ''}`,
          };
        });

      const sortedEntries = [...entries].sort(
        (a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt)
      );
      const watchlistSummary: UserWatchlistSummaryItem[] = isPublicNow
        ? sortedEntries.slice(0, 30).map((e) => ({
            anilistId: e.anilistId,
            ...(e.tmdbId ? {tmdbId: e.tmdbId} : {}),
            title: e.title.slice(0, 160),
            ...(e.coverImage ? {coverImage: e.coverImage.slice(0, 500)} : {}),
            format: e.format,
            ...(e.mediaType ? {mediaType: e.mediaType} : {}),
            ...(e.countryOfOrigin ? {countryOfOrigin: e.countryOfOrigin} : {}),
            status: e.status,
            episodesWatched: Math.max(0, Math.min(5000, Math.round(e.episodesWatched || 0))),
            ...(e.totalEpisodes !== undefined && e.totalEpisodes !== null
              ? {totalEpisodes: e.totalEpisodes}
              : {}),
            ...(typeof e.rating === 'number' && e.rating >= 1 && e.rating <= 10
              ? {rating: Math.round(e.rating)}
              : {}),
            genres: toSafeArray<string>(e.genres).slice(0, 8),
          }))
        : [];

      const profilePath = `friendProfiles/${firebaseUser.uid}`;
      let mergedLifetime = safeLifetimeXp;
      let mergedLastDate = safeLastDate;
      let mergedStreak = safeStreak;

      let resolvedUserDoc = userPrivateFromRef as {
        role?: string;
        isOwner?: boolean;
        email?: string;
        username?: string;
        displayName?: string;
        name?: string;
        isListPublic?: boolean;
      } | null;
      if (!resolvedUserDoc) {
        const uSnap = await getDoc(doc(db, 'users', firebaseUser.uid)).catch(() => null);
        if (uSnap?.exists()) {
          resolvedUserDoc = uSnap.data() as {
            role?: string;
            isOwner?: boolean;
            email?: string;
            username?: string;
            displayName?: string;
            name?: string;
            isListPublic?: boolean;
          };
        }
      }

      if (
        isSigningOutRef.current ||
        !auth.currentUser ||
        auth.currentUser.uid !== firebaseUser.uid
      ) {
        return;
      }

      const writableRole = await resolveFirestoreWritableRole(
        firebaseUser,
        roleNow,
        resolvedUserDoc,
        sentinelFromRef
      );

      if (
        isSigningOutRef.current ||
        !auth.currentUser ||
        auth.currentUser.uid !== firebaseUser.uid
      ) {
        return;
      }

      try {
        const ref = doc(db, 'friendProfiles', firebaseUser.uid);
        const snap = await getDoc(ref).catch((getErr) => {
          if (isTransientSyncError(getErr) || isPermissionDeniedError(getErr)) {
            throw getErr;
          }
          const baseMsg = getErr instanceof Error ? getErr.message : String(getErr);
          throw new Error(`[get] ${baseMsg}`);
        });
        const allowedKeys = new Set([
          'uid',
          'displayName',
          'username',
          'avatar',
          'photoURL',
          'bannerUrl',
          'mood',
          'bio',
          'favoriteCharacter',
          'topFavorites',
          'top3x3',
          'featuredTop5Categories',
          'role',
          'episodesWatched',
          'chaptersRead',
          'moviesWatched',
          'completedCount',
          'animeXp',
          'mangaXp',
          'booksXp',
          'cinemaXp',
          'arenaXp',
          'episodesCount',
          'chaptersCount',
          'booksCount',
          'cinemaCount',
          'arenaWins',
          'astralRank',
          'xp',
          'lifetimeXP',
          'seasonalXP',
          'activeSeasonKey',
          'level',
          'rankTitle',
          'streak',
          'dailyStreak',
          'lastActiveDate',
          'friendCode',
          'referralCount',
          'referralXpEarned',
          'contentMix',
          'topGenres',
          'isListPublic',
          'currentlyWatching',
          'pastSeasonTrophies',
          'visibility',
          'updatedAt',
        ]);

        const myArenaScores = arenaScoresRef.current.filter((s) => s.uid === firebaseUser.uid);

        if (!snap.exists()) {
          const safeEmail = resolvePrimaryEmail(firebaseUser);
          const safeAuthName =
            firebaseUser.displayName && !isSyntheticPhoneEmail(firebaseUser.displayName)
              ? firebaseUser.displayName.trim()
              : '';
          const userDocName =
            (typeof resolvedUserDoc?.displayName === 'string' &&
              resolvedUserDoc.displayName.trim()) ||
            (typeof resolvedUserDoc?.name === 'string' && resolvedUserDoc.name.trim()) ||
            '';
          const safeName = (
            userDocName ||
            safeAuthName ||
            (safeEmail ? safeEmail.split('@')[0].trim() : '') ||
            'Friend'
          ).slice(0, 80);
          const safePhoto = sanitizeAvatarString(
            customAvatarNow || firebaseUser.photoURL || ''
          );
          const lvInfo = computeLifetimeLevel(mergedLifetime);
          const levelMeta = getLevelTitle(lvInfo.level);
          const catStats = computeCategoryBreakdown(entries, myArenaScores);
          const baseCreatePayload = {
            uid: firebaseUser.uid,
            displayName: safeName,
            ...(safePhoto ? {photoURL: safePhoto} : {}),
            episodesWatched: safeEpCount,
            chaptersRead: safeChapterCount,
            moviesWatched: safeMovieCount,
            completedCount: safeCompleted,
            animeXp: catStats.animeXp,
            mangaXp: catStats.mangaXp,
            booksXp: catStats.booksXp,
            cinemaXp: catStats.cinemaXp,
            arenaXp: catStats.arenaXp,
            episodesCount: catStats.episodesCount,
            chaptersCount: catStats.chaptersCount,
            booksCount: catStats.booksCount,
            cinemaCount: catStats.cinemaCount,
            arenaWins: catStats.arenaWins,
            xp: mergedLifetime,
            lifetimeXP: mergedLifetime,
            level: finiteClampInt(lvInfo.level, 1, 10000),
            rankTitle: String(levelMeta.title || 'Newbie').slice(0, 40),
            streak: mergedStreak,
            dailyStreak: mergedStreak,
            ...(mergedLastDate ? {lastActiveDate: mergedLastDate} : {}),
            friendCode: computedCode,
            contentMix: computedMix,
            topGenres: computedTopGenres,
            isListPublic: Boolean(isPublicNow),
            currentlyWatching,
            visibility: 'friends' as const,
            updatedAt: serverTimestamp(),
          };

          const rolesHydrated = systemRolesLoadedRef.current && myAdminLoadedRef.current;
          const canWriteMemberCreate =
            writableRole === 'member' &&
            roleNow === 'member' &&
            rolesHydrated &&
            !sentinelFromRef &&
            !isOwnerAuthUser(firebaseUser, resolvedUserDoc);
          const writeMinimalAndEnrich = async () => {
            const minimalPayload = {
              uid: firebaseUser.uid,
              displayName: safeName,
              episodesWatched: safeEpCount,
              moviesWatched: safeMovieCount,
              completedCount: safeCompleted,
              ...(writableRole !== 'member'
                ? {role: writableRole}
                : canWriteMemberCreate
                ? {role: 'member' as const}
                : {}),
              visibility: 'friends' as const,
              updatedAt: serverTimestamp(),
            };
            try {
              await setDoc(ref, minimalPayload);
            } catch (minRoleErr) {
              if (isPermissionDeniedError(minRoleErr) && 'role' in minimalPayload) {
                const minimalNoRole: Record<string, unknown> = {...minimalPayload};
                delete minimalNoRole.role;
                await setDoc(ref, minimalNoRole);
              } else {
                throw minRoleErr;
              }
            }
            const optionalGroups: Record<string, unknown>[] = [
              {
                ...(safePhoto ? {photoURL: safePhoto} : {}),
                chaptersRead: safeChapterCount,
                animeXp: catStats.animeXp,
                mangaXp: catStats.mangaXp,
                booksXp: catStats.booksXp,
                cinemaXp: catStats.cinemaXp,
                arenaXp: catStats.arenaXp,
                episodesCount: catStats.episodesCount,
                chaptersCount: catStats.chaptersCount,
                booksCount: catStats.booksCount,
                cinemaCount: catStats.cinemaCount,
                arenaWins: catStats.arenaWins,
                xp: mergedLifetime,
                lifetimeXP: mergedLifetime,
                level: finiteClampInt(lvInfo.level, 1, 10000),
                rankTitle: String(levelMeta.title || 'Newbie').slice(0, 40),
                streak: mergedStreak,
                dailyStreak: mergedStreak,
                ...(mergedLastDate ? {lastActiveDate: mergedLastDate} : {}),
                friendCode: computedCode,
                isListPublic: Boolean(isPublicNow),
              },
              {contentMix: computedMix},
              {topGenres: computedTopGenres},
              {currentlyWatching},
            ];
            for (const grp of optionalGroups) {
              if (Object.keys(grp).length === 0) continue;
              await setDoc(
                ref,
                {
                  ...grp,
                  updatedAt: serverTimestamp(),
                },
                {merge: true}
              ).catch(() => undefined);
            }
          };

          const createPayloadWithResolvedRole =
            writableRole !== 'member' || canWriteMemberCreate
              ? {...baseCreatePayload, role: writableRole}
              : baseCreatePayload;

          try {
            await setDoc(ref, createPayloadWithResolvedRole);
          } catch (createErr) {
            if (isPermissionDeniedError(createErr) && 'role' in createPayloadWithResolvedRole) {
              try {
                await setDoc(ref, baseCreatePayload);
              } catch (noRoleErr) {
                if (isPermissionDeniedError(noRoleErr)) {
                  try {
                    await writeMinimalAndEnrich();
                  } catch (minErr) {
                    const baseMsg = minErr instanceof Error ? minErr.message : String(minErr);
                    throw new Error(
                      `[create:minimal(after:${writableRole})] ${baseMsg} | nameLen=${safeName.length} uidMatch=${auth.currentUser?.uid === firebaseUser.uid}`
                    );
                  }
                } else {
                  const baseMsg = noRoleErr instanceof Error ? noRoleErr.message : String(noRoleErr);
                  throw new Error(`[create:no-role] ${baseMsg}`);
                }
              }
            } else if (isPermissionDeniedError(createErr)) {
              try {
                await writeMinimalAndEnrich();
              } catch (minErr) {
                const baseMsg = minErr instanceof Error ? minErr.message : String(minErr);
                throw new Error(
                  `[create:minimal(role:${writableRole})] ${baseMsg} | nameLen=${safeName.length} uidMatch=${auth.currentUser?.uid === firebaseUser.uid}`
                );
              }
            } else {
              const baseMsg = createErr instanceof Error ? createErr.message : String(createErr);
              throw new Error(`[create:${writableRole}] ${baseMsg}`);
            }
          }
        } else {
          const existingData = snap.data() as Record<string, unknown>;
          const existingLifetime =
            typeof existingData.lifetimeXP === 'number' && Number.isFinite(existingData.lifetimeXP)
              ? Math.min(100000000, Math.max(0, Math.round(existingData.lifetimeXP)))
              : 0;
          const today = getTodayDateString();
          const existingLastDate =
            typeof existingData.lastActiveDate === 'string'
              ? existingData.lastActiveDate.slice(0, 16)
              : '';
          const existingStreak =
            typeof existingData.dailyStreak === 'number' && Number.isFinite(existingData.dailyStreak)
              ? Math.min(10000, Math.max(0, Math.round(existingData.dailyStreak)))
              : 0;
          const existingArenaXp =
            typeof existingData.arenaXp === 'number' && Number.isFinite(existingData.arenaXp)
              ? Math.max(0, Math.round(existingData.arenaXp))
              : 0;
          const existingArenaWins =
            typeof existingData.arenaWins === 'number' && Number.isFinite(existingData.arenaWins)
              ? Math.max(0, Math.round(existingData.arenaWins))
              : 0;

          mergedLifetime = Math.min(
            100000000,
            Math.max(
              0,
              mergedOverrideXp ? safeLifetimeXp : Math.max(safeLifetimeXp, existingLifetime)
            )
          );
          mergedLastDate = (
            safeLastDate === today || existingLastDate === today
              ? today
              : safeLastDate || existingLastDate
          ).slice(0, 16);
          mergedStreak = Math.min(
            10000,
            Math.max(
              0,
              safeLastDate === existingLastDate
                ? Math.max(safeStreak, existingStreak)
                : safeLastDate === today
                ? safeStreak
                : existingLastDate === today
                ? existingStreak
                : Math.max(safeStreak, existingStreak)
            )
          );

          const lvInfo = computeLifetimeLevel(mergedLifetime);
          const levelMeta = getLevelTitle(lvInfo.level);
          const catStats = computeCategoryBreakdown(entries, myArenaScores, {
            existingArenaXp,
            existingArenaWins,
          });

          const hasInvalidUsername =
            existingData.username !== undefined &&
            (typeof existingData.username !== 'string' ||
              (existingData.username !== '' && !/^[a-z0-9_]{3,24}$/.test(existingData.username)));
          const hasInvalidPhoto =
            existingData.photoURL !== undefined &&
            (typeof existingData.photoURL !== 'string' || existingData.photoURL.length > 150000);
          const hasInvalidMood =
            existingData.mood !== undefined &&
            (typeof existingData.mood !== 'string' || existingData.mood.length > 240);
          const hasInvalidFavChar =
            existingData.favoriteCharacter !== undefined &&
            (typeof existingData.favoriteCharacter !== 'string' ||
              existingData.favoriteCharacter.length > 80);
          const hasInvalidLastDate =
            existingData.lastActiveDate !== undefined &&
            (typeof existingData.lastActiveDate !== 'string' ||
              existingData.lastActiveDate.length > 16);
          const hasInvalidRole =
            existingData.role !== undefined &&
            (typeof existingData.role !== 'string' ||
              !['owner', 'monarch', 'admin', 'sentinel', 'member'].includes(existingData.role));
          const hasInvalidTopFavorites =
            existingData.topFavorites !== undefined &&
            (!Array.isArray(existingData.topFavorites) ||
              existingData.topFavorites.length > 9 ||
              existingData.topFavorites.some((item) => {
                if (!item || typeof item !== 'object') return true;
                const rec = item as Record<string, unknown>;
                const keys = Object.keys(rec);
                if (!keys.includes('anilistId') || !keys.includes('title')) return true;
                return keys.some(
                  (k) => !['anilistId', 'title', 'coverImage', 'mediaType'].includes(k)
                );
              }));

          const hasLegacyOrInvalidKeys =
            existingData.uid !== firebaseUser.uid ||
            existingData.visibility !== 'friends' ||
            typeof existingData.displayName !== 'string' ||
            !existingData.displayName.trim() ||
            existingData.displayName.length > 80 ||
            hasInvalidUsername ||
            hasInvalidPhoto ||
            hasInvalidMood ||
            hasInvalidFavChar ||
            hasInvalidLastDate ||
            hasInvalidRole ||
            hasInvalidTopFavorites ||
            Object.keys(existingData).some((k) => !allowedKeys.has(k));

          const userDocPreferredName = (
            (typeof resolvedUserDoc?.displayName === 'string' &&
              resolvedUserDoc.displayName.trim()) ||
            (typeof resolvedUserDoc?.name === 'string' && resolvedUserDoc.name.trim()) ||
            ''
          ).slice(0, 80);

          const buildRecreatePayload = () => {
            const safeEmail = resolvePrimaryEmail(firebaseUser);
            const safeAuthName =
              firebaseUser.displayName && !isSyntheticPhoneEmail(firebaseUser.displayName)
                ? firebaseUser.displayName.trim()
                : '';
            const preservedName = (
              userDocPreferredName ||
              (typeof existingData.displayName === 'string' && existingData.displayName.trim()) ||
              safeAuthName ||
              (safeEmail ? safeEmail.split('@')[0].trim() : '') ||
              'Friend'
            ).slice(0, 80);
            const preservedPhoto = sanitizeAvatarString(
              (typeof existingData.avatar === 'string' && existingData.avatar) ||
                (typeof existingData.photoURL === 'string' && existingData.photoURL) ||
                customAvatarNow ||
                firebaseUser.photoURL ||
                ''
            );
            const preservedBanner = sanitizeBannerUrl(
              typeof existingData.bannerUrl === 'string' ? existingData.bannerUrl : ''
            );
            const preservedUsername =
              typeof existingData.username === 'string' &&
              /^[a-z0-9_]{3,24}$/.test(existingData.username)
                ? existingData.username
                : '';
            const sanitizedTopFavorites = Array.isArray(existingData.topFavorites)
              ? existingData.topFavorites
                  .slice(0, 9)
                  .filter(
                    (item): item is Record<string, unknown> =>
                      Boolean(item && typeof item === 'object' && 'anilistId' in item && 'title' in item)
                  )
                  .map((item) => ({
                    anilistId: Number(item.anilistId) || 1,
                    title: String(item.title || 'Untitled').slice(0, 160),
                    ...(typeof item.coverImage === 'string' && item.coverImage
                      ? {coverImage: item.coverImage.slice(0, 500)}
                      : {}),
                    ...(item.mediaType === 'ANIME' ||
                    item.mediaType === 'MANGA' ||
                    item.mediaType === 'CINEMA'
                      ? {mediaType: item.mediaType}
                      : {}),
                  }))
              : [];

            return {
              uid: firebaseUser.uid,
              displayName: preservedName,
              ...(preservedUsername ? {username: preservedUsername} : {}),
              ...(preservedPhoto ? {avatar: preservedPhoto, photoURL: preservedPhoto} : {}),
              ...(preservedBanner ? {bannerUrl: preservedBanner} : {}),
              ...(typeof existingData.mood === 'string' && existingData.mood
                ? {mood: existingData.mood.slice(0, 240)}
                : {}),
              ...(typeof existingData.favoriteCharacter === 'string' &&
              existingData.favoriteCharacter
                ? {favoriteCharacter: existingData.favoriteCharacter.slice(0, 80)}
                : {}),
              ...(sanitizedTopFavorites.length > 0 ? {topFavorites: sanitizedTopFavorites} : {}),
              episodesWatched: safeEpCount,
              chaptersRead: safeChapterCount,
              moviesWatched: safeMovieCount,
              completedCount: safeCompleted,
              animeXp: catStats.animeXp,
              mangaXp: catStats.mangaXp,
              booksXp: catStats.booksXp,
              cinemaXp: catStats.cinemaXp,
              arenaXp: catStats.arenaXp,
              episodesCount: catStats.episodesCount,
              chaptersCount: catStats.chaptersCount,
              booksCount: catStats.booksCount,
              cinemaCount: catStats.cinemaCount,
              arenaWins: catStats.arenaWins,
              xp: mergedLifetime,
              lifetimeXP: mergedLifetime,
              level: finiteClampInt(lvInfo.level, 1, 10000),
              rankTitle: String(levelMeta.title || 'Newbie').slice(0, 40),
              streak: mergedStreak,
              dailyStreak: mergedStreak,
              ...(mergedLastDate ? {lastActiveDate: mergedLastDate} : {}),
              friendCode: computedCode,
              contentMix: computedMix,
              topGenres: computedTopGenres,
              isListPublic: Boolean(isPublicNow),
              currentlyWatching,
              visibility: 'friends' as const,
              updatedAt: serverTimestamp(),
            };
          };

          const recreateCleanProfileDoc = async () => {
            const recreateBasePayload = buildRecreatePayload();
            const existingValidSovereignRole =
              typeof existingData.role === 'string' &&
              ['owner', 'monarch', 'admin', 'sentinel'].includes(existingData.role)
                ? existingData.role
                : undefined;
            const resolvedRecreateRole =
              writableRole !== 'member'
                ? writableRole
                : existingValidSovereignRole ??
                  (roleNow === 'member' ? ('member' as const) : undefined);
            try {
              await deleteDoc(ref);
            } catch (delErr) {
              const baseMsg = delErr instanceof Error ? delErr.message : String(delErr);
              throw new Error(`[delete] ${baseMsg}`);
            }
            const writeMinimalRecreate = async () => {
              const minRecreatePayload = {
                uid: firebaseUser.uid,
                displayName: recreateBasePayload.displayName,
                episodesWatched: safeEpCount,
                chaptersRead: safeChapterCount,
                moviesWatched: safeMovieCount,
                completedCount: safeCompleted,
                ...(resolvedRecreateRole ? {role: resolvedRecreateRole} : {}),
                visibility: 'friends' as const,
                updatedAt: serverTimestamp(),
              };
              try {
                await setDoc(ref, minRecreatePayload);
              } catch (minRoleErr) {
                if (isPermissionDeniedError(minRoleErr) && 'role' in minRecreatePayload) {
                  const minNoRole: Record<string, unknown> = {...minRecreatePayload};
                  delete minNoRole.role;
                  await setDoc(ref, minNoRole);
                } else {
                  throw minRoleErr;
                }
              }
            };
            const recreateWithRole = resolvedRecreateRole
              ? {...recreateBasePayload, role: resolvedRecreateRole}
              : recreateBasePayload;
            try {
              await setDoc(ref, recreateWithRole);
            } catch (recreateErr) {
              if (isPermissionDeniedError(recreateErr) && 'role' in recreateWithRole) {
                try {
                  await setDoc(ref, recreateBasePayload);
                } catch (noRoleErr) {
                  if (isPermissionDeniedError(noRoleErr)) {
                    try {
                      await writeMinimalRecreate();
                    } catch (minErr) {
                      const baseMsg = minErr instanceof Error ? minErr.message : String(minErr);
                      throw new Error(`[recreate:minimal(after:${writableRole})] ${baseMsg}`);
                    }
                  } else {
                    const baseMsg = noRoleErr instanceof Error ? noRoleErr.message : String(noRoleErr);
                    throw new Error(`[recreate:no-role] ${baseMsg}`);
                  }
                }
              } else if (isPermissionDeniedError(recreateErr)) {
                try {
                  await writeMinimalRecreate();
                } catch (minErr) {
                  const baseMsg = minErr instanceof Error ? minErr.message : String(minErr);
                  throw new Error(`[recreate:minimal(role:${writableRole})] ${baseMsg}`);
                }
              } else {
                const baseMsg = recreateErr instanceof Error ? recreateErr.message : String(recreateErr);
                throw new Error(`[recreate:${writableRole}] ${baseMsg}`);
              }
            }
          };

          if (hasLegacyOrInvalidKeys) {
            await recreateCleanProfileDoc();
          } else {
            const existingRoleStr =
              typeof existingData.role === 'string' ? existingData.role : '';
            const rolesHydrated = systemRolesLoadedRef.current && myAdminLoadedRef.current;
            const shouldWriteRole =
              writableRole !== 'member' ||
              (roleNow === 'member' &&
                rolesHydrated &&
                !sentinelFromRef &&
                !isOwnerAuthUser(firebaseUser, resolvedUserDoc));
            const roleAlreadyMatches = shouldWriteRole
              ? existingData.role === writableRole
              : true;

            const nameNeedsSync = Boolean(
              userDocPreferredName && existingData.displayName !== userDocPreferredName
            );
            const existingMix =
              existingData.contentMix && typeof existingData.contentMix === 'object'
                ? (existingData.contentMix as Partial<ContentMix>)
                : null;
            const contentMixMatches = Boolean(
              existingMix &&
                existingMix.animeCount === computedMix.animeCount &&
                existingMix.mangaCount === computedMix.mangaCount &&
                existingMix.cinemaCount === computedMix.cinemaCount &&
                existingMix.bookCount === computedMix.bookCount &&
                existingMix.totalTracked === computedMix.totalTracked
            );
            const alreadyInSync =
              !mergedOverrideXp &&
              mergedOverrideIsListPublic === undefined &&
              roleAlreadyMatches &&
              !nameNeedsSync &&
              existingData.episodesWatched === safeEpCount &&
              existingData.chaptersRead === safeChapterCount &&
              existingData.moviesWatched === safeMovieCount &&
              existingData.completedCount === safeCompleted &&
              existingData.episodesCount === catStats.episodesCount &&
              existingData.chaptersCount === catStats.chaptersCount &&
              existingData.booksCount === catStats.booksCount &&
              existingData.cinemaCount === catStats.cinemaCount &&
              existingData.arenaWins === catStats.arenaWins &&
              existingData.animeXp === catStats.animeXp &&
              existingData.mangaXp === catStats.mangaXp &&
              existingData.booksXp === catStats.booksXp &&
              existingData.cinemaXp === catStats.cinemaXp &&
              existingData.arenaXp === catStats.arenaXp &&
              existingLifetime === mergedLifetime &&
              existingData.level === lvInfo.level &&
              existingData.rankTitle === levelMeta.title &&
              existingStreak === mergedStreak &&
              existingData.friendCode === computedCode &&
              existingData.isListPublic === isPublicNow &&
              contentMixMatches &&
              Boolean(existingData.topGenres) &&
              (!mergedLastDate || existingLastDate === mergedLastDate);

            if (!alreadyInSync) {
              const baseUpdatePayload = {
                ...(nameNeedsSync ? {displayName: userDocPreferredName} : {}),
                episodesWatched: safeEpCount,
                chaptersRead: safeChapterCount,
                moviesWatched: safeMovieCount,
                completedCount: safeCompleted,
                animeXp: catStats.animeXp,
                mangaXp: catStats.mangaXp,
                booksXp: catStats.booksXp,
                cinemaXp: catStats.cinemaXp,
                arenaXp: catStats.arenaXp,
                episodesCount: catStats.episodesCount,
                chaptersCount: catStats.chaptersCount,
                booksCount: catStats.booksCount,
                cinemaCount: catStats.cinemaCount,
                arenaWins: catStats.arenaWins,
                xp: mergedLifetime,
                lifetimeXP: mergedLifetime,
                level: finiteClampInt(lvInfo.level, 1, 10000),
                rankTitle: String(levelMeta.title || 'Newbie').slice(0, 40),
                streak: mergedStreak,
                dailyStreak: mergedStreak,
                ...(mergedLastDate ? {lastActiveDate: mergedLastDate} : {}),
                friendCode: computedCode,
                contentMix: computedMix,
                topGenres: computedTopGenres,
                isListPublic: Boolean(isPublicNow),
                currentlyWatching,
                updatedAt: serverTimestamp(),
              };
              const updateWithRole =
                shouldWriteRole && existingRoleStr !== writableRole
                  ? {...baseUpdatePayload, role: writableRole}
                  : baseUpdatePayload;

              try {
                await setDoc(ref, updateWithRole, {merge: true});
              } catch (updateErr) {
                if (!isPermissionDeniedError(updateErr)) {
                  throw updateErr;
                }
                let updatedWithoutRole = false;
                if ('role' in updateWithRole) {
                  try {
                    await setDoc(ref, baseUpdatePayload, {merge: true});
                    updatedWithoutRole = true;
                  } catch (retryErr) {
                    if (!isPermissionDeniedError(retryErr)) {
                      throw retryErr;
                    }
                  }
                }
                if (!updatedWithoutRole) {
                  await recreateCleanProfileDoc();
                }
              }
            }
          }
        }
      } catch (err) {
        if (isTransientSyncError(err)) return;
        handleFirestoreError(err, OperationType.WRITE, profilePath);
      }

      // Sync live stats, contentMix, topGenres, privacy & watchlist summary onto users/{uid}
      try {
        const lvInfo = computeLifetimeLevel(mergedLifetime);
        const levelMeta = getLevelTitle(lvInfo.level);
        const userCatStats = computeCategoryBreakdown(
          entries,
          arenaScoresRef.current.filter((s) => s.uid === firebaseUser.uid)
        );
        const userRef = doc(db, 'users', firebaseUser.uid);
        const userSnap = await getDoc(userRef);
        const statsPayload = {
          isListPublic: isPublicNow,
          episodesWatched: safeEpCount,
          chaptersRead: safeChapterCount,
          moviesWatched: safeMovieCount,
          completedCount: safeCompleted,
          animeXp: userCatStats.animeXp,
          mangaXp: userCatStats.mangaXp,
          booksXp: userCatStats.booksXp,
          cinemaXp: userCatStats.cinemaXp,
          arenaXp: userCatStats.arenaXp,
          episodesCount: userCatStats.episodesCount,
          chaptersCount: userCatStats.chaptersCount,
          booksCount: userCatStats.booksCount,
          cinemaCount: userCatStats.cinemaCount,
          arenaWins: userCatStats.arenaWins,
          xp: mergedLifetime,
          lifetimeXP: mergedLifetime,
          level: lvInfo.level,
          rankTitle: levelMeta.title,
          streak: mergedStreak,
          dailyStreak: mergedStreak,
          ...(mergedLastDate ? {lastActiveDate: mergedLastDate} : {}),
          contentMix: computedMix,
          topGenres: computedTopGenres,
          watchlistItems: watchlistSummary,
          updatedAt: serverTimestamp(),
        };

        if (userSnap.exists()) {
          const existingUserData = userSnap.data() as {email?: string; phoneNumber?: string};
          await setDoc(
            userRef,
            {
              ...statsPayload,
              ...(existingUserData.email !== undefined ? {email: deleteField()} : {}),
              ...(existingUserData.phoneNumber !== undefined ? {phoneNumber: deleteField()} : {}),
            },
            {merge: true}
          ).catch(() => undefined);
        } else {
          const safeEmail = resolvePrimaryEmail(firebaseUser);
          const safeAuthName =
            firebaseUser.displayName && !isSyntheticPhoneEmail(firebaseUser.displayName)
              ? firebaseUser.displayName
              : '';
          const safeName = (
            safeAuthName ||
            (safeEmail ? safeEmail.split('@')[0] : '') ||
            'Ryuxy Member'
          ).slice(0, 80);
          const userBaseDoc = {
            uid: firebaseUser.uid,
            displayName: safeName,
            linkedProviders: getSanitizedLinkedProviders(firebaseUser),
            ...(writableRole === 'owner' ? {role: 'owner', isOwner: true} : {}),
            ...statsPayload,
            createdAt: serverTimestamp(),
          };
          await setDoc(userRef, userBaseDoc).catch(async () => {
            if (writableRole === 'owner') {
              const {role: _r, isOwner: _o, ...memberFallback} = userBaseDoc;
              await setDoc(userRef, memberFallback).catch(() => undefined);
            }
          });
        }
      } catch {
        // non-blocking user doc stats mirror
      }
      };

      const executeCoalescedSync = () => {
        lastFriendSyncStartedAtRef.current = Date.now();
        const nextRun = syncProfileTailRef.current.then(runSync, runSync);
        syncProfileTailRef.current = nextRun.catch(() => undefined);
        return nextRun;
      };

      if (mergedOverrideIsListPublic !== undefined || elapsedSinceLast >= 4000) {
        if (friendSyncTimerRef.current !== null) {
          window.clearTimeout(friendSyncTimerRef.current);
          friendSyncTimerRef.current = null;
        }
        pendingFriendSyncRef.current = null;
        const waitingResolve = pendingFriendSyncResolveRef.current;
        pendingFriendSyncPromiseRef.current = null;
        pendingFriendSyncResolveRef.current = null;
        await executeCoalescedSync().finally(() => {
          waitingResolve?.();
        });
        return;
      }

      pendingFriendSyncRef.current = {
        firebaseUser,
        entries,
        overrideXp: mergedOverrideXp,
        overrideIsListPublic: mergedOverrideIsListPublic,
      };
      if (!pendingFriendSyncPromiseRef.current) {
        pendingFriendSyncPromiseRef.current = new Promise<void>((resolve) => {
          pendingFriendSyncResolveRef.current = resolve;
          friendSyncTimerRef.current = window.setTimeout(() => {
            friendSyncTimerRef.current = null;
            pendingFriendSyncPromiseRef.current = null;
            pendingFriendSyncResolveRef.current = null;
            const latest = pendingFriendSyncRef.current;
            pendingFriendSyncRef.current = null;
            if (!latest) {
              resolve();
              return;
            }
            lastFriendSyncStartedAtRef.current = Date.now();
            void syncFriendProfileStats(
              latest.firebaseUser,
              latest.entries,
              latest.overrideXp,
              latest.overrideIsListPublic
            )
              .catch(() => undefined)
              .finally(resolve);
          }, Math.max(400, 4000 - elapsedSinceLast));
        });
      }
      await pendingFriendSyncPromiseRef.current;
    },
    []
  );

  const setIsListPublic = useCallback(
    async (nextPublic: boolean) => {
      setLocalListPublic(nextPublic);
      isListPublicRef.current = nextPublic;
      if (user?.uid) {
        try {
          localStorage.setItem(
            scopedStorageKey(LOCAL_PUBLIC_SHELF_KEY, user.uid),
            nextPublic ? 'true' : 'false'
          );
        } catch {
          // ignore
        }
      }
      if (!user || isBanned) return;
      await syncFriendProfileStats(user, Object.values(watchlistRef.current), undefined, nextPublic);
    },
    [user, isBanned, syncFriendProfileStats]
  );

  // Sync top watching anime & manga to Android Home Screen Widget via @capacitor/preferences
  useEffect(() => {
    const list = Object.values(watchlist);
    void syncWatchingWidgetData(list);
  }, [watchlist]);

  const syncFriendProfileStatsRef = useRef(syncFriendProfileStats);
  syncFriendProfileStatsRef.current = syncFriendProfileStats;
  const computeNextXpStatsRef = useRef(computeNextXpStats);
  computeNextXpStatsRef.current = computeNextXpStats;

  const parseDirectLinksSnap = useCallback(
    (snap: {forEach: (cb: (d: {id: string; data: () => unknown}) => void) => void}) => {
      const list: DirectLink[] = [];
      snap.forEach((docSnap) => {
        const raw = docSnap.data() as Partial<DirectLink>;
        list.push({
          id: docSnap.id,
          anilistId: Number(raw.anilistId) || 0,
          animeTitle: raw.animeTitle || 'Untitled Anime',
          ...(raw.coverImage ? {coverImage: raw.coverImage} : {}),
          buttonLabel: raw.buttonLabel || 'Watch Link',
          platformType: raw.platformType === 'website' ? 'website' : 'telegram',
          ...(raw.mediaType === 'ANIME' ||
          raw.mediaType === 'MANGA' ||
          raw.mediaType === 'CINEMA' ||
          raw.mediaType === 'BOOK'
            ? {mediaType: raw.mediaType}
            : {}),
          languageCategory: normalizeLanguageCategory(raw.languageCategory),
          audioTracks: deriveLinkAudioTracks(raw),
          url: raw.url || '',
          qualityTag: raw.qualityTag || '',
          notes: raw.notes || '',
          ...(typeof raw.exactSeasonOnly === 'boolean'
            ? {exactSeasonOnly: raw.exactSeasonOnly}
            : {}),
          ...(typeof raw.targetAnilistId === 'number' && raw.targetAnilistId > 0
            ? {targetAnilistId: raw.targetAnilistId}
            : {}),
          status: raw.status || 'approved',
          visibility: 'friends',
          createdBy: raw.createdBy,
          updatedBy: raw.updatedBy,
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
        });
      });
      list.sort(
        (a, b) =>
          (getTimestampMillis(b.updatedAt) || getTimestampMillis(b.createdAt)) -
          (getTimestampMillis(a.updatedAt) || getTimestampMillis(a.createdAt))
      );
      return list;
    },
    []
  );

  const ensureDirectLinksLoaded = useCallback(
    async (force = false) => {
      if (!authReady || !activeUid || isSigningOutRef.current) return;
      const cachedTs = Number(safeReadLocalString(LOCAL_DIRECT_LINKS_TS_KEY) || 0);
      const cachedList = safeReadLocalJson<DirectLink[] | null>(LOCAL_DIRECT_LINKS_CACHE_KEY, null);
      if (
        !force &&
        Array.isArray(cachedList) &&
        cachedList.length > 0 &&
        Number.isFinite(cachedTs) &&
        cachedTs > 0 &&
        Date.now() - cachedTs < DIRECT_LINKS_CACHE_TTL_MS
      ) {
        return;
      }
      if (directLinksFetchInFlightRef.current) {
        await directLinksFetchInFlightRef.current;
        return;
      }
      const run = (async () => {
        setDirectLinksLoading(true);
        try {
          const snap = await getDocs(
            isStaffRef.current
              ? query(
                  collection(db, 'direct_links'),
                  where('visibility', '==', 'friends'),
                  orderBy('updatedAt', 'desc'),
                  limit(200)
                )
              : query(
                  collection(db, 'direct_links'),
                  where('visibility', '==', 'friends'),
                  where('status', '==', 'approved'),
                  orderBy('updatedAt', 'desc'),
                  limit(200)
                )
          ).catch(() => null);
          if (isSigningOutRef.current || auth.currentUser?.uid !== activeUid || !snap) return;
          const list = parseDirectLinksSnap(snap);
          setAllDirectLinks(list);
          persistDirectLinksCache(list);
        } finally {
          setDirectLinksLoading(false);
          directLinksFetchInFlightRef.current = null;
        }
      })();
      directLinksFetchInFlightRef.current = run;
      await run;
    },
    [authReady, activeUid, parseDirectLinksSnap]
  );

  const ensureDirectLinksLoadedRef = useRef(ensureDirectLinksLoaded);
  ensureDirectLinksLoadedRef.current = ensureDirectLinksLoaded;

  const ensureOwnCustomListsLoaded = useCallback(
    async (force = false) => {
      if (!authReady || !activeUid || isSigningOutRef.current) return;
      if (!force && Date.now() - listsLastFetchedAtRef.current < SOCIAL_CACHE_TTL_MS) return;
      listsLastFetchedAtRef.current = Date.now();
      try {
        const snap = await getDocs(
          query(
            collection(db, 'custom_lists'),
            where('uid', '==', activeUid),
            orderBy('updatedAt', 'desc'),
            limit(60)
          )
        );
        if (isSigningOutRef.current || auth.currentUser?.uid !== activeUid) return;
        const mine: CustomList[] = [];
        snap.forEach((d) => mine.push({id: d.id, ...(d.data() as Omit<CustomList, 'id'>)}));
        setCustomLists((prev) => {
          const map = new Map<string, CustomList>();
          prev.filter((l) => l.uid !== activeUid).forEach((l) => map.set(l.id, l));
          mine.forEach((l) => map.set(l.id, l));
          const merged = Array.from(map.values()).sort(
            (a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt)
          );
          persistCustomListsCache(merged.filter((l) => l.uid === activeUid), activeUid);
          return merged;
        });
      } catch {
        // non-blocking fallback to cached lists
      }
    },
    [authReady, activeUid]
  );

  const refreshSocialDirectory = useCallback(
    async (force = false) => {
      if (!authReady || !activeUid || isSigningOutRef.current) return;
      const needSocial = force || socialListenersActiveRef.current;
      const needAdmin = adminListenersActiveRef.current;
      if (!needSocial && !needAdmin) {
        await ensureDirectLinksLoaded(force);
        return;
      }
      const now = Date.now();
      if (
        !force &&
        (needSocial
          ? now - socialFullLastFetchedAtRef.current < SOCIAL_CACHE_TTL_MS
          : now - adminLastFetchedAtRef.current < SOCIAL_CACHE_TTL_MS)
      ) {
        return;
      }
      if (socialRefreshInFlightRef.current) {
        await socialRefreshInFlightRef.current;
        return;
      }

      const run = (async () => {
        socialLastFetchedAtRef.current = Date.now();
        if (needSocial) socialFullLastFetchedAtRef.current = Date.now();
        if (needAdmin) adminLastFetchedAtRef.current = Date.now();
        const cachedLinksTs = Number(safeReadLocalString(LOCAL_DIRECT_LINKS_TS_KEY) || 0);
        const directLinksStale =
          force ||
          !Number.isFinite(cachedLinksTs) ||
          cachedLinksTs <= 0 ||
          Date.now() - cachedLinksTs >= DIRECT_LINKS_CACHE_TTL_MS;
        if (directLinksStale) setDirectLinksLoading(true);

        const safeGet = async <T,>(
          fn: () => Promise<T>,
          fallback: T
        ): Promise<T> => {
          try {
            return await fn();
          } catch (err) {
            if (isQuotaExceededError(err) || isPermissionDeniedError(err)) {
              return fallback;
            }
            return fallback;
          }
        };

        try {
          const [
            groupSnap,
            friendsSnap,
            activitySnap,
            requestsSnap,
            pollsSnap,
            reportsSnap,
            profileReportsSnap,
            directLinksSnap,
            ownListsSnap,
            friendListsSnap,
            sharedListsSnap,
            arenaSnap,
          ] = await Promise.all([
            safeGet(
              () =>
                getDocs(
                  query(
                    collection(db, 'groupWatchlist'),
                    where('visibility', '==', 'friends'),
                    orderBy('updatedAt', 'desc'),
                    limit(100)
                  )
                ),
              null
            ),
            safeGet(
              () =>
                getDocs(
                  query(
                    collection(db, 'friendProfiles'),
                    where('visibility', '==', 'friends'),
                    orderBy('updatedAt', 'desc'),
                    limit(80)
                  )
                ),
              null
            ),
            needSocial
              ? safeGet(
                  () =>
                    getDocs(
                      query(
                        collection(db, 'activity'),
                        where('visibility', '==', 'friends'),
                        orderBy('createdAt', 'desc'),
                        limit(30)
                      )
                    ),
                  null
                )
              : Promise.resolve(null),
            needSocial
              ? safeGet(
                  () =>
                    getDocs(
                      query(
                        collection(db, 'requests'),
                        where('visibility', '==', 'friends'),
                        orderBy('createdAt', 'desc'),
                        limit(50)
                      )
                    ),
                  null
                )
              : Promise.resolve(null),
            needSocial
              ? safeGet(
                  () =>
                    getDocs(
                      query(
                        collection(db, 'polls'),
                        where('visibility', '==', 'friends'),
                        orderBy('createdAt', 'desc'),
                        limit(20)
                      )
                    ),
                  null
                )
              : Promise.resolve(null),
            needSocial || isStaffRef.current
              ? safeGet(
                  () =>
                    getDocs(
                      query(
                        collection(db, 'broken_link_reports'),
                        where('visibility', '==', 'friends'),
                        orderBy('createdAt', 'desc'),
                        limit(50)
                      )
                    ),
                  null
                )
              : Promise.resolve(null),
            needSocial || isStaffRef.current
              ? safeGet(
                  () =>
                    getDocs(
                      isStaffRef.current
                        ? query(
                            collection(db, 'profile_reports'),
                            where('visibility', '==', 'friends'),
                            orderBy('createdAt', 'desc'),
                            limit(50)
                          )
                        : query(
                            collection(db, 'profile_reports'),
                            where('reporterUid', '==', activeUid),
                            orderBy('createdAt', 'desc'),
                            limit(50)
                          )
                    ),
                  null
                )
              : Promise.resolve(null),
            directLinksStale
              ? safeGet(
                  () =>
                    getDocs(
                      isStaffRef.current
                        ? query(
                            collection(db, 'direct_links'),
                            where('visibility', '==', 'friends'),
                            orderBy('updatedAt', 'desc'),
                            limit(200)
                          )
                        : query(
                            collection(db, 'direct_links'),
                            where('visibility', '==', 'friends'),
                            where('status', '==', 'approved'),
                            orderBy('updatedAt', 'desc'),
                            limit(200)
                          )
                    ),
                  null
                )
              : Promise.resolve(null),
            needSocial || listsListenersActiveRef.current
              ? safeGet(
                  () =>
                    getDocs(
                      query(
                        collection(db, 'custom_lists'),
                        where('uid', '==', activeUid),
                        orderBy('updatedAt', 'desc'),
                        limit(60)
                      )
                    ),
                  null
                )
              : Promise.resolve(null),
            needSocial
              ? safeGet(
                  () =>
                    getDocs(
                      query(
                        collection(db, 'custom_lists'),
                        where('visibility', '==', 'friends'),
                        orderBy('updatedAt', 'desc'),
                        limit(60)
                      )
                    ),
                  null
                )
              : Promise.resolve(null),
            needSocial
              ? safeGet(
                  () =>
                    getDocs(
                      query(
                        collection(db, 'shared_watchlists'),
                        where('visibility', '==', 'friends'),
                        orderBy('updatedAt', 'desc'),
                        limit(40)
                      )
                    ),
                  null
                )
              : Promise.resolve(null),
            safeGet(
              () =>
                getDocs(
                  query(
                    collection(db, 'arena_scores'),
                    where('visibility', '==', 'friends'),
                    orderBy('updatedAt', 'desc'),
                    limit(120)
                  )
                ),
              null
            ),
          ]);

          if (isSigningOutRef.current || auth.currentUser?.uid !== activeUid) return;

          if (groupSnap) {
            const list: GroupWatchlistEntry[] = [];
            groupSnap.forEach((docSnap) => {
              const raw = docSnap.data() as GroupWatchlistEntry;
              list.push({
                id: docSnap.id,
                ...raw,
                genres: toSafeArray<string>(raw.genres),
              });
            });
            list.sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt));
            setGroupWatchlist(list);
          }

          if (friendsSnap) {
            const excluded = new Set([...deletedUidsRef.current, ...bannedUidsRef.current]);
            const list: FriendProfile[] = [];
            friendsSnap.forEach((docSnap) => {
              const raw = docSnap.data() as FriendProfile;
              if (raw.deleted === true || raw.isDeleted === true || excluded.has(raw.uid)) {
                return;
              }
              list.push({
                ...raw,
                topFavorites: toSafeArray<FavoriteSlot>(raw.topFavorites).slice(0, 5),
                featuredTop5Categories: sanitizeFeaturedTop5Categories(raw.featuredTop5Categories),
              });
            });
            setFriendProfiles((prev) => {
              const prevMap = new Map(prev.map((p) => [p.uid, p]));
              const mergedMap = new Map<string, FriendProfile>();
              for (const incoming of list) {
                const existing = prevMap.get(incoming.uid);
                mergedMap.set(
                  incoming.uid,
                  existing
                    ? {
                        ...existing,
                        ...incoming,
                        displayName: incoming.displayName?.trim()
                          ? incoming.displayName
                          : existing.displayName,
                        photoURL:
                          incoming.photoURL ||
                          incoming.avatar ||
                          existing.photoURL ||
                          existing.avatar,
                        avatar:
                          incoming.avatar ||
                          incoming.photoURL ||
                          existing.avatar ||
                          existing.photoURL,
                        friendCode: incoming.friendCode || existing.friendCode,
                      }
                    : incoming
                );
              }
              const keepUids = new Set(myFriendUidsRef.current);
              keepUids.add(activeUid);
              for (const cachedFp of prev) {
                if (
                  !mergedMap.has(cachedFp.uid) &&
                  !excluded.has(cachedFp.uid) &&
                  cachedFp.deleted !== true &&
                  cachedFp.isDeleted !== true &&
                  keepUids.has(cachedFp.uid)
                ) {
                  mergedMap.set(cachedFp.uid, cachedFp);
                }
              }
              const nextList = Array.from(mergedMap.values()).sort(
                (a, b) =>
                  (b.lifetimeXP ?? b.episodesWatched * 15) - (a.lifetimeXP ?? a.episodesWatched * 15)
              );
              persistFriendProfilesCache(nextList, activeUid);
              return nextList;
            });
          }

          if (activitySnap) {
            const list: ActivityItem[] = [];
            activitySnap.forEach((docSnap) => {
              list.push({id: docSnap.id, ...(docSnap.data() as ActivityItem)});
            });
            list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
            setActivities(list);

            const topActivities = list.slice(0, 15);
            const reactionPairs = await Promise.all(
              topActivities.map(async (act) => {
                if (!act.id) return [act.id || '', [] as ActivityReaction[]] as const;
                const rxSnap = await safeGet(
                  () => getDocs(collection(db, 'activity', act.id!, 'reactions')),
                  null
                );
                if (!rxSnap) return [act.id, null as ActivityReaction[] | null] as const;
                const rxList: ActivityReaction[] = [];
                rxSnap.forEach((rDoc) => rxList.push(rDoc.data() as ActivityReaction));
                return [act.id, rxList] as const;
              })
            );
            setActivityReactions((prev) => {
              const next = {...prev};
              for (const [id, rxList] of reactionPairs) {
                if (id && rxList) next[id] = rxList;
              }
              return next;
            });
          }

          if (requestsSnap) {
            const list: AnimeRequest[] = [];
            requestsSnap.forEach((docSnap) => {
              list.push({id: docSnap.id, ...(docSnap.data() as AnimeRequest)});
            });
            list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
            setRequests(list);
          }

          if (pollsSnap) {
            const list: WatchPoll[] = [];
            pollsSnap.forEach((docSnap) => {
              const data = docSnap.data() as Omit<WatchPoll, 'id'>;
              list.push({id: docSnap.id, ...data});
            });
            list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
            setPolls(list);

            const votePairs = await Promise.all(
              list.map(async (poll) => {
                const vSnap = await safeGet(
                  () => getDocs(collection(db, 'polls', poll.id, 'votes')),
                  null
                );
                if (!vSnap) return [poll.id, null] as const;
                const votesList: PollVote[] = [];
                vSnap.forEach((vDoc) => votesList.push(vDoc.data() as PollVote));
                return [poll.id, votesList] as const;
              })
            );
            setPollVotes((prev) => {
              const next = {...prev};
              for (const [id, votesList] of votePairs) {
                if (id && votesList) next[id] = votesList;
              }
              return next;
            });
          }

          if (reportsSnap) {
            const list: BrokenLinkReport[] = [];
            reportsSnap.forEach((docSnap) => {
              const data = docSnap.data() as Omit<BrokenLinkReport, 'id'>;
              list.push({id: docSnap.id, ...data});
            });
            list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
            setBrokenLinkReports(list);
          }

          if (profileReportsSnap) {
            const list: ProfileReport[] = [];
            profileReportsSnap.forEach((docSnap) => {
              const data = docSnap.data() as Omit<ProfileReport, 'id'>;
              list.push({id: docSnap.id, ...data});
            });
            list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
            setProfileReports(list);
          }

          if (directLinksSnap) {
            const list = parseDirectLinksSnap(directLinksSnap);
            setAllDirectLinks(list);
            persistDirectLinksCache(list);
          }

          if (ownListsSnap || friendListsSnap) {
            listsLastFetchedAtRef.current = Date.now();
            const map = new Map<string, CustomList>();
            friendListsSnap?.forEach((d) =>
              map.set(d.id, {id: d.id, ...(d.data() as Omit<CustomList, 'id'>)})
            );
            ownListsSnap?.forEach((d) =>
              map.set(d.id, {id: d.id, ...(d.data() as Omit<CustomList, 'id'>)})
            );
            const merged = Array.from(map.values()).sort(
              (a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt)
            );
            setCustomLists(merged);
            persistCustomListsCache(merged.filter((l) => l.uid === activeUid), activeUid);
          }

          if (sharedListsSnap) {
            const list: SharedWatchlist[] = [];
            sharedListsSnap.forEach((d) => {
              const raw = d.data() as Omit<SharedWatchlist, 'id'>;
              list.push({
                id: d.id,
                ...raw,
                entries: toSafeArray(raw.entries),
              });
            });
            list.sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt));
            setSharedWatchlists(list);
          }

          if (arenaSnap || activeUid) {
            const scoreMap = new Map<string, ArenaHighScore>();
            arenaSnap?.forEach((d) => {
              scoreMap.set(d.id, {id: d.id, ...(d.data() as Omit<ArenaHighScore, 'id'>)});
            });

            if (needSocial) {
              const todayKey = getTodayDateString();
              const squadUids = Array.from(
                new Set([activeUid, ...myFriendUidsRef.current].filter(Boolean))
              )
                .filter((uid) => !scoreMap.has(`${todayKey}_${uid}`))
                .slice(0, 25);
              if (squadUids.length > 0) {
                const todayDocs = await Promise.all(
                  squadUids.map((uid) =>
                    safeGet(() => getDoc(doc(db, 'arena_scores', `${todayKey}_${uid}`)), null)
                  )
                );
                for (const d of todayDocs) {
                  if (d?.exists()) {
                    scoreMap.set(d.id, {id: d.id, ...(d.data() as Omit<ArenaHighScore, 'id'>)});
                  }
                }
              }
            }

            const list = Array.from(scoreMap.values());
            list.sort((a, b) => (b.score || 0) - (a.score || 0));
            setArenaScores(list);
          }
        } finally {
          if (directLinksStale) setDirectLinksLoading(false);
          socialRefreshInFlightRef.current = null;
        }
      })();

      socialRefreshInFlightRef.current = run;
      await run;
    },
    [authReady, activeUid, ensureDirectLinksLoaded, parseDirectLinksSnap]
  );

  const refreshSocialDirectoryRef = useRef(refreshSocialDirectory);
  refreshSocialDirectoryRef.current = refreshSocialDirectory;

  const forceCleanSyncCloudProfile = useCallback(async (): Promise<{
    lifetimeXP: number;
    friendCode: string;
    role: StaffRole;
  }> => {
    const activeUser = auth.currentUser ?? userRef.current;
    if (!activeUser) {
      throw new Error('Sign in with your active account to clean-sync your cloud profile.');
    }
    if (syncProfileContextRef.current.isBanned) {
      throw new Error('This account is restricted from cloud profile sync.');
    }

    const entries = Object.values(watchlistRef.current);
    const myArenaScores = arenaScoresRef.current.filter((s) => s.uid === activeUser.uid);
    const xpNow = xpStatsRef.current;
    const minEarnedXp = entries.length > 0 ? computeMinimumEarnedXpFromWatchlist(entries) : 0;
    const exactLifetimeXp = Math.min(
      100_000_000,
      Math.max(0, Math.round(xpNow.lifetimeXP), minEarnedXp)
    );
    const exactStreak = Math.min(10_000, Math.max(0, Math.round(xpNow.dailyStreak || 0)));
    const exactLastDate = xpNow.lastActiveDate ? String(xpNow.lastActiveDate).slice(0, 16) : '';
    const lvInfo = computeLifetimeLevel(exactLifetimeXp);
    const levelMeta = getLevelTitle(lvInfo.level);
    const catStats = computeCategoryBreakdown(entries, myArenaScores);
    const computedMix = computeContentMix(entries);
    const computedTopGenres = computeTopGenresByMedium(entries);
    const computedCode = deriveFriendCode(activeUser.uid);

    let episodesWatched = 0;
    let chaptersRead = 0;
    let moviesWatched = 0;
    let completedCount = 0;
    for (const item of entries) {
      const isBook = isBookMedia({id: item.anilistId, type: item.mediaType, format: item.format});
      const isManga = !isBook && isMangaMedia({type: item.mediaType, format: item.format});
      const epVal = Math.max(0, Number(item.episodesWatched) || 0);
      if (!isBook) {
        if (isManga) chaptersRead += epVal;
        else if (item.format === 'MOVIE') {
          if (item.status === 'completed' || epVal >= 1) moviesWatched += 1;
        } else episodesWatched += epVal;
      }
      if (item.status === 'completed') completedCount += 1;
    }

    const {userRole: roleNow, userPrivateDoc: privNow, isSentinelVerifiedInDb: sentinelNow} =
      syncProfileContextRef.current;
    const userDocRef = doc(db, 'users', activeUser.uid);
    const userSnap = await getDoc(userDocRef).catch(() => null);
    const resolvedUserData = (userSnap?.exists() ? userSnap.data() : privNow) as
      | (typeof privNow & {email?: string; phoneNumber?: string; createdAt?: unknown})
      | null
      | undefined;

    const writableRole = await resolveFirestoreWritableRole(
      activeUser,
      roleNow,
      resolvedUserData,
      sentinelNow
    );

    const safeEmail = resolvePrimaryEmail(activeUser);
    const safeAuthName =
      activeUser.displayName && !isSyntheticPhoneEmail(activeUser.displayName)
        ? activeUser.displayName.trim()
        : '';
    const cleanName = (
      currentUserProfile.displayName ||
      resolvedUserData?.displayName ||
      resolvedUserData?.name ||
      safeAuthName ||
      (safeEmail ? safeEmail.split('@')[0].trim() : '') ||
      'Ryuxy Member'
    )
      .trim()
      .slice(0, 80);
    const cleanHandle = normalizeUsername(currentUserProfile.username || '');
    const cleanPhoto = sanitizeAvatarString(currentUserProfile.photoURL || activeAvatarUrl || '');
    const cleanBanner = sanitizeBannerUrl(currentUserProfile.bannerUrl || '');
    const cleanMood = (currentUserProfile.mood || '').trim().slice(0, 240);
    const cleanFavChar = (currentUserProfile.favoriteCharacter || '').trim().slice(0, 80);
    const cleanTopFavs = toSafeArray<FavoriteSlot>(currentUserProfile.topFavorites)
      .slice(0, 5)
      .map((item) => ({
        anilistId: Number(item.anilistId),
        title: String(item.title || 'Untitled').slice(0, 160),
        ...(item.coverImage ? {coverImage: String(item.coverImage).slice(0, 500)} : {}),
        ...(item.mediaType ? {mediaType: item.mediaType} : {}),
      }));
    const cleanFeaturedTop5 = sanitizeFeaturedTop5Categories(
      currentUserProfile.featuredTop5Categories
    );
    const isPublicNow = Boolean(isListPublicRef.current);

    const sortedEntries = [...entries].sort(
      (a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt)
    );
    const currentlyWatching: CurrentlyWatchingSummary[] = entries
      .filter((e) => e.status === 'watching')
      .sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt))
      .slice(0, 5)
      .map((e) => {
        const epNum = Math.max(0, Math.round(Number(e.episodesWatched) || 0));
        const totNum =
          typeof e.totalEpisodes === 'number' && Number.isFinite(e.totalEpisodes) && e.totalEpisodes > 0
            ? Math.round(e.totalEpisodes)
            : null;
        return {
          anilistId: Number(e.anilistId) || 1,
          title: String(e.title || 'Untitled').trim().slice(0, 120) || 'Untitled',
          ...(e.coverImage ? {coverImage: String(e.coverImage).slice(0, 500)} : {}),
          ...(e.mediaType === 'ANIME' || e.mediaType === 'MANGA' || e.mediaType === 'CINEMA'
            ? {mediaType: e.mediaType}
            : {}),
          progressText: isMangaMedia({type: e.mediaType, format: e.format})
            ? `Ch ${epNum}${totNum ? ` / ${totNum}` : ''}`
            : e.format === 'MOVIE'
            ? 'Movie'
            : `Ep ${epNum}${totNum ? ` / ${totNum}` : ''}`,
        };
      });
    const watchlistSummary: UserWatchlistSummaryItem[] = isPublicNow
      ? sortedEntries.slice(0, 30).map((e) => ({
          anilistId: e.anilistId,
          ...(e.tmdbId ? {tmdbId: e.tmdbId} : {}),
          title: e.title.slice(0, 160),
          ...(e.coverImage ? {coverImage: e.coverImage.slice(0, 500)} : {}),
          format: e.format,
          ...(e.mediaType ? {mediaType: e.mediaType} : {}),
          ...(e.countryOfOrigin ? {countryOfOrigin: e.countryOfOrigin} : {}),
          status: e.status,
          episodesWatched: Math.max(0, Math.min(5000, Math.round(e.episodesWatched || 0))),
          ...(e.totalEpisodes !== undefined && e.totalEpisodes !== null
            ? {totalEpisodes: e.totalEpisodes}
            : {}),
          ...(typeof e.rating === 'number' && e.rating >= 1 && e.rating <= 10
            ? {rating: Math.round(e.rating)}
            : {}),
          genres: toSafeArray<string>(e.genres).slice(0, 8),
        }))
      : [];

    const rolesHydrated = systemRolesLoadedRef.current && myAdminLoadedRef.current;
    const includeRole =
      writableRole !== 'member' ||
      (roleNow === 'member' &&
        rolesHydrated &&
        !sentinelNow &&
        !isOwnerAuthUser(activeUser, resolvedUserData));

    const friendRef = doc(db, 'friendProfiles', activeUser.uid);
    const friendSnap = await getDoc(friendRef).catch(() => null);

    const friendPayloadBase: Record<string, unknown> = {
      uid: activeUser.uid,
      displayName: cleanName,
      username: cleanHandle,
      avatar: cleanPhoto,
      photoURL: cleanPhoto,
      bannerUrl: cleanBanner,
      mood: cleanMood,
      bio: cleanMood,
      favoriteCharacter: cleanFavChar,
      topFavorites: cleanTopFavs,
      top3x3: cleanTopFavs,
      featuredTop5Categories: cleanFeaturedTop5,
      episodesWatched: Math.min(100000, Math.max(0, Math.round(episodesWatched))),
      chaptersRead: Math.min(200000, Math.max(0, Math.round(chaptersRead))),
      moviesWatched: Math.min(10000, Math.max(0, Math.round(moviesWatched))),
      completedCount: Math.min(20000, Math.max(0, Math.round(completedCount))),
      animeXp: catStats.animeXp,
      mangaXp: catStats.mangaXp,
      booksXp: catStats.booksXp,
      cinemaXp: catStats.cinemaXp,
      arenaXp: catStats.arenaXp,
      episodesCount: catStats.episodesCount,
      chaptersCount: catStats.chaptersCount,
      booksCount: catStats.booksCount,
      cinemaCount: catStats.cinemaCount,
      arenaWins: catStats.arenaWins,
      xp: exactLifetimeXp,
      lifetimeXP: exactLifetimeXp,
      level: Math.max(1, Math.min(10000, Math.round(lvInfo.level))),
      rankTitle: String(levelMeta.title || 'Newbie').slice(0, 40),
      streak: exactStreak,
      dailyStreak: exactStreak,
      ...(exactLastDate ? {lastActiveDate: exactLastDate} : {}),
      friendCode: computedCode,
      contentMix: computedMix,
      topGenres: computedTopGenres,
      isListPublic: isPublicNow,
      currentlyWatching,
      visibility: 'friends',
      updatedAt: serverTimestamp(),
    };
    const friendPayload = includeRole
      ? {...friendPayloadBase, role: writableRole}
      : friendPayloadBase;

    const friendAllowedKeys = new Set([
      'uid',
      'displayName',
      'username',
      'avatar',
      'photoURL',
      'bannerUrl',
      'mood',
      'bio',
      'favoriteCharacter',
      'topFavorites',
      'top3x3',
      'featuredTop5Categories',
      'role',
      'episodesWatched',
      'chaptersRead',
      'moviesWatched',
      'completedCount',
      'animeXp',
      'mangaXp',
      'booksXp',
      'cinemaXp',
      'arenaXp',
      'episodesCount',
      'chaptersCount',
      'booksCount',
      'cinemaCount',
      'arenaWins',
      'astralRank',
      'xp',
      'lifetimeXP',
      'seasonalXP',
      'activeSeasonKey',
      'level',
      'rankTitle',
      'streak',
      'dailyStreak',
      'lastActiveDate',
      'friendCode',
      'referralCount',
      'referralXpEarned',
      'contentMix',
      'topGenres',
      'isListPublic',
      'currentlyWatching',
      'pastSeasonTrophies',
      'visibility',
      'updatedAt',
    ]);

    const existingFriendData = friendSnap?.exists()
      ? (friendSnap.data() as Record<string, unknown>)
      : null;
    const needsRecreate = Boolean(
      existingFriendData &&
        (existingFriendData.uid !== activeUser.uid ||
          existingFriendData.visibility !== 'friends' ||
          Object.keys(existingFriendData).some((k) => !friendAllowedKeys.has(k)))
    );

    if (needsRecreate) {
      await deleteDoc(friendRef).catch(() => undefined);
      await setDoc(friendRef, friendPayload).catch(async (err) => {
        if (isPermissionDeniedError(err) && 'role' in friendPayload) {
          await setDoc(friendRef, friendPayloadBase);
        } else {
          throw err;
        }
      });
    } else {
      await setDoc(friendRef, friendPayload, {merge: true}).catch(async (err) => {
        if (isPermissionDeniedError(err) && 'role' in friendPayload) {
          await setDoc(friendRef, friendPayloadBase, {merge: true});
        } else {
          throw err;
        }
      });
    }

    // Mirror clean state to users/{uid}
    const rawUserSync: Record<string, unknown> = {
      uid: activeUser.uid,
      displayName: cleanName,
      name: cleanName,
      username: cleanHandle,
      linkedProviders: getSanitizedLinkedProviders(activeUser),
      avatar: cleanPhoto,
      photoURL: cleanPhoto,
      bannerUrl: cleanBanner,
      mood: cleanMood,
      bio: cleanMood,
      favoriteCharacter: cleanFavChar,
      topFavorites: cleanTopFavs,
      top3x3: cleanTopFavs,
      featuredTop5Categories: cleanFeaturedTop5,
      isListPublic: isPublicNow,
      episodesWatched: Math.min(100000, Math.max(0, Math.round(episodesWatched))),
      chaptersRead: Math.min(200000, Math.max(0, Math.round(chaptersRead))),
      moviesWatched: Math.min(10000, Math.max(0, Math.round(moviesWatched))),
      completedCount: Math.min(20000, Math.max(0, Math.round(completedCount))),
      animeXp: catStats.animeXp,
      mangaXp: catStats.mangaXp,
      booksXp: catStats.booksXp,
      cinemaXp: catStats.cinemaXp,
      arenaXp: catStats.arenaXp,
      episodesCount: catStats.episodesCount,
      chaptersCount: catStats.chaptersCount,
      booksCount: catStats.booksCount,
      cinemaCount: catStats.cinemaCount,
      arenaWins: catStats.arenaWins,
      xp: exactLifetimeXp,
      lifetimeXP: exactLifetimeXp,
      level: Math.max(1, Math.min(10000, Math.round(lvInfo.level))),
      rankTitle: String(levelMeta.title || 'Newbie').slice(0, 40),
      streak: exactStreak,
      dailyStreak: exactStreak,
      ...(exactLastDate ? {lastActiveDate: exactLastDate} : {}),
      contentMix: computedMix,
      topGenres: computedTopGenres,
      watchlistItems: watchlistSummary,
      updatedAt: serverTimestamp(),
      ...(!resolvedUserData?.createdAt ? {createdAt: serverTimestamp()} : {}),
    };
    const filteredUserPayload = filterUserPrivateProfileFields(rawUserSync);
    const disallowedDeletions: Record<string, unknown> = {};
    for (const badKey of getDisallowedUserPrivateProfileKeys(resolvedUserData)) {
      disallowedDeletions[badKey] = deleteField();
    }
    if (resolvedUserData?.email !== undefined) disallowedDeletions.email = deleteField();
    if (resolvedUserData?.phoneNumber !== undefined) disallowedDeletions.phoneNumber = deleteField();

    await setDoc(
      userDocRef,
      {
        ...filteredUserPayload,
        ...disallowedDeletions,
      },
      {merge: true}
    ).catch(() => undefined);

    const effectiveSyncedRole = getEffectiveUserRole(activeUser.uid, writableRole, {
      isOwner: isOwnerAuthUser(activeUser, resolvedUserData),
      sentinelUids,
      staffSettings,
    });

    const syncedFp: FriendProfile = {
      uid: activeUser.uid,
      displayName: cleanName,
      username: cleanHandle,
      avatar: cleanPhoto || undefined,
      photoURL: cleanPhoto || undefined,
      bannerUrl: cleanBanner || undefined,
      mood: cleanMood,
      favoriteCharacter: cleanFavChar,
      topFavorites: cleanTopFavs,
      featuredTop5Categories: cleanFeaturedTop5,
      role: effectiveSyncedRole,
      episodesWatched: Math.round(episodesWatched),
      chaptersRead: Math.round(chaptersRead),
      moviesWatched: Math.round(moviesWatched),
      completedCount: Math.round(completedCount),
      animeXp: catStats.animeXp,
      mangaXp: catStats.mangaXp,
      booksXp: catStats.booksXp,
      cinemaXp: catStats.cinemaXp,
      arenaXp: catStats.arenaXp,
      episodesCount: catStats.episodesCount,
      chaptersCount: catStats.chaptersCount,
      booksCount: catStats.booksCount,
      cinemaCount: catStats.cinemaCount,
      arenaWins: catStats.arenaWins,
      xp: exactLifetimeXp,
      lifetimeXP: exactLifetimeXp,
      level: lvInfo.level,
      rankTitle: levelMeta.title,
      streak: exactStreak,
      dailyStreak: exactStreak,
      lastActiveDate: exactLastDate,
      friendCode: computedCode,
      contentMix: computedMix,
      topGenres: computedTopGenres,
      isListPublic: isPublicNow,
      currentlyWatching,
      visibility: 'friends',
      updatedAt: Date.now(),
    };

    setFriendProfiles((prev) => {
      const next = [syncedFp, ...prev.filter((p) => p.uid !== activeUser.uid)];
      persistFriendProfilesCache(next, activeUser.uid);
      return next;
    });
    setUserPrivateDoc((prev) => ({
      ...(prev || {}),
      displayName: cleanName,
      name: cleanName,
      username: cleanHandle,
      avatar: cleanPhoto,
      photoURL: cleanPhoto,
      bannerUrl: cleanBanner,
      mood: cleanMood,
      favoriteCharacter: cleanFavChar,
      topFavorites: cleanTopFavs,
      featuredTop5Categories: cleanFeaturedTop5,
      isListPublic: isPublicNow,
    }));

    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(
          new CustomEvent('ryuxy:profile-force-synced', {detail: {uid: activeUser.uid}})
        );
      } catch {
        // ignore
      }
    }
    showToast(`Cloud profile synced · ${computedCode}`, 'success');
    return {
      lifetimeXP: exactLifetimeXp,
      friendCode: computedCode,
      role: effectiveSyncedRole,
    };
  }, [
    currentUserProfile,
    activeAvatarUrl,
    sentinelUids,
    staffSettings,
    showToast,
  ]);

  // Authenticated Firestore subscriptions (keyed strictly on primitive activeUid so user/callback churn never tears down listeners)
  useEffect(() => {
    if (!authReady || !activeUid) return;
    const guardListenerError = (err: unknown, op: OperationType, path: string) => {
      if (isSigningOutRef.current || !auth.currentUser || auth.currentUser.uid !== activeUid) {
        return;
      }
      if (isTransientSyncError(err) || isPermissionDeniedError(err)) {
        return;
      }
      handleFirestoreError(err, op, path);
    };

    const watchlistPath = `users/${activeUid}/watchlist`;
    watchlistHydratedFromServerRef.current = false;
    watchlistHydrationFailedRef.current = false;
    const unsubWatchlist = registerAuthUnsub(
      onSnapshot(
        collection(db, 'users', activeUid, 'watchlist'),
        (snapshot) => {
          if (isSigningOutRef.current || auth.currentUser?.uid !== activeUid) return;
          watchlistHydrationFailedRef.current = false;
          if (!snapshot.metadata.fromCache) {
            watchlistHydratedFromServerRef.current = true;
          }
          const now = Date.now();
          const nextMap: Record<number, WatchlistEntry> = {};
          snapshot.forEach((docSnap) => {
            const raw = docSnap.data({serverTimestamps: 'estimate'}) as WatchlistEntry;
            const isReleasingRow = raw.mediaStatus === 'RELEASING';
            if (isReleasingRow) {
              releasingIdsRef.current.add(raw.anilistId);
            } else if (raw.mediaStatus) {
              releasingIdsRef.current.delete(raw.anilistId);
            }
            const knownAiredCap = airedCapsRef.current.get(raw.anilistId);
            const fallbackCap = computeAvailableEpisodeCap(raw);
            const effectiveCap =
              isReleasingRow
                ? null
                : knownAiredCap !== undefined && fallbackCap !== null
                ? Math.min(knownAiredCap, fallbackCap)
                : knownAiredCap ?? fallbackCap;
            const sanitizedEps =
              effectiveCap !== null
                ? Math.min(Math.max(0, raw.episodesWatched || 0), effectiveCap)
                : Math.max(0, Math.min(20000, raw.episodesWatched || 0));
            const lock = optimisticLocksRef.current.get(raw.anilistId);
            const rawUpdatedAtMs = getTimestampMillis(raw.updatedAt);
            const lockUpdatedAtMs = lock?.entry ? getTimestampMillis(lock.entry.updatedAt) : 0;
            const fallbackUpdatedAt = lockUpdatedAtMs > 0 ? lock!.entry!.updatedAt : now;
            const resolvedUpdatedAt =
              rawUpdatedAtMs === 0
                ? fallbackUpdatedAt
                : docSnap.metadata.hasPendingWrites &&
                  lock?.entry &&
                  lockUpdatedAtMs > rawUpdatedAtMs
                ? lock.entry.updatedAt
                : raw.updatedAt;
            const item: WatchlistEntry = {
              ...raw,
              totalEpisodes: isReleasingRow
                ? Math.max(raw.totalEpisodes || 0, knownAiredCap || 0, sanitizedEps) || raw.totalEpisodes
                : raw.totalEpisodes,
              episodesWatched: sanitizedEps,
              status:
                raw.mediaStatus === 'RELEASING' && raw.status === 'completed'
                  ? 'watching'
                  : raw.status,
              genres: toSafeArray<string>(raw.genres),
              customTags: toSafeArray<string>(raw.customTags),
              watchedEpisodeNumbers: toSafeArray<number>(raw.watchedEpisodeNumbers),
              episodeJournal: Array.isArray(raw.episodeJournal) ? raw.episodeJournal : undefined,
              normalizedKey:
                raw.normalizedKey ||
                normalizeWatchlistDedupeKey(raw.title, raw.format, raw.mediaType),
              updatedAt: resolvedUpdatedAt,
            };
            if (lock && now < lock.expiresAt) {
              if (lock.entry === null) {
                return;
              }
              const syncedMatched =
                item.episodesWatched === lock.entry.episodesWatched &&
                item.status === lock.entry.status &&
                (item.rating ?? null) === (lock.entry.rating ?? null);
              if (syncedMatched) {
                if (
                  getTimestampMillis(item.updatedAt) === 0 ||
                  (docSnap.metadata.hasPendingWrites &&
                    lockUpdatedAtMs > getTimestampMillis(item.updatedAt))
                ) {
                  item.updatedAt = fallbackUpdatedAt;
                }
                optimisticLocksRef.current.delete(item.anilistId);
                nextMap[item.anilistId] = item;
              } else {
                nextMap[item.anilistId] = lock.entry;
              }
            } else {
              if (lock) optimisticLocksRef.current.delete(item.anilistId);
              nextMap[item.anilistId] = item;
            }
          });
          for (const [lockedId, lock] of optimisticLocksRef.current.entries()) {
            if (now >= lock.expiresAt) {
              optimisticLocksRef.current.delete(lockedId);
              continue;
            }
            if (lock.entry && !nextMap[lockedId]) {
              nextMap[lockedId] = lock.entry;
            }
          }
          const entries = Object.values(nextMap);
          watchlistRef.current = nextMap;
          setWatchlist(nextMap);
          setWatchlistLoaded(true);
          persistWatchlistCache(nextMap, activeUid);

          const activeUser = auth.currentUser ?? userRef.current;
          if (
            activeUser &&
            activeUser.uid === activeUid &&
            !snapshot.metadata.fromCache &&
            (typeof navigator === 'undefined' || navigator.onLine !== false)
          ) {
            const mangaCount = entries.filter(
              (e) =>
                !isBookMedia({id: e.anilistId, type: e.mediaType, format: e.format}) &&
                isMangaMedia({type: e.mediaType, format: e.format})
            ).length;
            const syncSig = `${activeUid}:${entries.length}:${mangaCount}:${entries.reduce(
              (acc, e) => acc + (e.episodesWatched || 0) + (e.status === 'completed' ? 1000 : 0),
              0
            )}`;
            if (lastWatchlistProfileSyncSigRef.current !== syncSig) {
              lastWatchlistProfileSyncSigRef.current = syncSig;
              void syncFriendProfileStatsRef.current(activeUser, entries).catch(() => undefined);
            }
          }
        },
        (err) => {
          watchlistHydrationFailedRef.current = true;
          setWatchlistLoaded(true);
          guardListenerError(err, OperationType.LIST, watchlistPath);
        }
      )
    );

    const unsubAppSettings = registerAuthUnsub(
      onSnapshot(
        doc(db, 'users', activeUid, 'settings', 'app'),
        (snap) => {
          setAppSettingsLoaded(true);
          if (!snap.exists()) return;
          const raw = snap.data() as {
            extensionRepos?: SuwayomiExtensionRepo[];
            installedExtPkgs?: string[];
            optionalTmdbKey?: string;
            optionalOmdbKey?: string;
            xpLedger?: Record<string, XpLedgerEntry>;
            triviaDaily?: TriviaDailyState;
            monthlyActivity?: Record<string, MonthlyActivityEntry>;
            hiddenStreamSites?: Record<string, boolean>;
            preferredMusicApp?: PreferredMusicApp;
            onboardingDone?: boolean;
            lastCelebratedMilestoneLevel?: number;
            lastCelebratedNamedLevel?: number;
            lastCelebratedSequence?: number;
            awardedTitleKeys?: string[];
            highestRewardedProgress?: Record<string, number>;
            completedRewardedKeys?: string[];
            completionTimestamps?: Record<string, number>;
          };
          const repos = toSafeArray<SuwayomiExtensionRepo>(raw.extensionRepos).map((r) => ({
            ...r,
            name:
              !r.name || r.name === 'raw.githubusercontent.com'
                ? deriveExtensionRepoName(r.url)
                : r.name,
          }));
          const normalizedRepos = repos.some((r) => r.url === DEFAULT_KEIYOUSHI_REPO.url)
            ? repos
            : [DEFAULT_KEIYOUSHI_REPO, ...repos];
          const installed = toSafeArray<string>(raw.installedExtPkgs);
          const hiddenSites =
            raw.hiddenStreamSites && typeof raw.hiddenStreamSites === 'object'
              ? Object.keys(raw.hiddenStreamSites).filter((k) => raw.hiddenStreamSites?.[k])
              : [];
          const syncedMusicApp = raw.preferredMusicApp
            ? normalizePreferredMusicApp(raw.preferredMusicApp)
            : undefined;

          setUserSettings((prev) => {
            const nextState: LocalUserAppSettingsState = {
              ...prev,
              extensionRepos: normalizedRepos,
              installedExtPkgs: installed,
              optionalTmdbKey: typeof raw.optionalTmdbKey === 'string' ? raw.optionalTmdbKey : '',
              optionalOmdbKey: typeof raw.optionalOmdbKey === 'string' ? raw.optionalOmdbKey : '',
              xpLedger:
                raw.xpLedger && typeof raw.xpLedger === 'object' ? raw.xpLedger : prev.xpLedger,
              triviaDaily: raw.triviaDaily?.dateKey ? raw.triviaDaily : prev.triviaDaily,
              monthlyActivity:
                raw.monthlyActivity && typeof raw.monthlyActivity === 'object'
                  ? raw.monthlyActivity
                  : prev.monthlyActivity,
              hiddenStreamSites: hiddenSites,
              preferredMusicApp: syncedMusicApp ?? prev.preferredMusicApp,
              onboardingDone: Boolean(raw.onboardingDone || prev.onboardingDone),
              lastCelebratedMilestoneLevel:
                typeof raw.lastCelebratedMilestoneLevel === 'number' &&
                Number.isFinite(raw.lastCelebratedMilestoneLevel)
                  ? Math.floor(raw.lastCelebratedMilestoneLevel)
                  : prev.lastCelebratedMilestoneLevel,
              lastCelebratedNamedLevel:
                typeof raw.lastCelebratedNamedLevel === 'number' &&
                Number.isFinite(raw.lastCelebratedNamedLevel)
                  ? Math.floor(raw.lastCelebratedNamedLevel)
                  : prev.lastCelebratedNamedLevel,
              lastCelebratedSequence:
                typeof raw.lastCelebratedSequence === 'number' &&
                Number.isFinite(raw.lastCelebratedSequence) &&
                raw.lastCelebratedSequence >= 0 &&
                raw.lastCelebratedSequence <= 9
                  ? Math.floor(raw.lastCelebratedSequence)
                  : prev.lastCelebratedSequence,
              awardedTitleKeys:
                Array.isArray(raw.awardedTitleKeys) && raw.awardedTitleKeys.length > 0
                  ? Array.from(new Set([...(prev.awardedTitleKeys || []), ...raw.awardedTitleKeys]))
                  : prev.awardedTitleKeys,
              highestRewardedProgress:
                raw.highestRewardedProgress && typeof raw.highestRewardedProgress === 'object'
                  ? {
                      ...(prev.highestRewardedProgress || {}),
                      ...raw.highestRewardedProgress,
                    }
                  : prev.highestRewardedProgress,
              completedRewardedKeys:
                Array.isArray(raw.completedRewardedKeys) && raw.completedRewardedKeys.length > 0
                  ? Array.from(
                      new Set([...(prev.completedRewardedKeys || []), ...raw.completedRewardedKeys])
                    )
                  : prev.completedRewardedKeys,
              completionTimestamps:
                raw.completionTimestamps && typeof raw.completionTimestamps === 'object'
                  ? {
                      ...(prev.completionTimestamps || {}),
                      ...raw.completionTimestamps,
                    }
                  : prev.completionTimestamps,
            };
            userSettingsRef.current = nextState;
            return nextState;
          });

          if (syncedMusicApp) {
            saveStoredPreferredMusicApp(syncedMusicApp);
            setPreferences((prev) => {
              if (syncedMusicApp === prev.preferredMusicApp) {
                return prev;
              }
              return {
                ...prev,
                preferredMusicApp: syncedMusicApp,
              };
            });
          }

          if (syncedExtsBootUidRef.current !== activeUid && installed.length > 0) {
            syncedExtsBootUidRef.current = activeUid;
            if (bootExtSyncTimerRef.current !== null) {
              window.clearTimeout(bootExtSyncTimerRef.current);
            }
            bootExtSyncTimerRef.current = window.setTimeout(() => {
              bootExtSyncTimerRef.current = null;
              void syncSavedExtensionsOnBoot(installed, normalizedRepos);
            }, 1800);
          }
        },
        () => {
          setAppSettingsLoaded(true);
        }
      )
    );

    void ensureDirectLinksLoadedRef.current(false);

    return () => {
      if (bootExtSyncTimerRef.current !== null) {
        window.clearTimeout(bootExtSyncTimerRef.current);
        bootExtSyncTimerRef.current = null;
      }
      unsubWatchlist();
      unsubAppSettings();
    };
  }, [authReady, activeUid, registerAuthUnsub]);

  // Lazy Friend Requests & Friendships listeners (only attached while Social scope is active)
  useEffect(() => {
    if (!authReady || !activeUid || !socialListenersActive) {
      return;
    }

    let incomingReqs: FriendRequestRecord[] = [];
    let outgoingReqs: FriendRequestRecord[] = [];
    const mergeReqs = () => {
      const map = new Map<string, FriendRequestRecord>();
      [...incomingReqs, ...outgoingReqs].forEach((r) => map.set(r.id, r));
      setFriendRequests(Array.from(map.values()));
    };

    const unsubIncomingFriendReqs = registerAuthUnsub(
      onSnapshot(
        query(collection(db, 'friend_requests'), where('toUid', '==', activeUid)),
        (snap) => {
          incomingReqs = [];
          snap.forEach((d) =>
            incomingReqs.push({id: d.id, ...(d.data() as Omit<FriendRequestRecord, 'id'>)})
          );
          mergeReqs();
        },
        () => undefined
      )
    );

    const unsubOutgoingFriendReqs = registerAuthUnsub(
      onSnapshot(
        query(collection(db, 'friend_requests'), where('fromUid', '==', activeUid)),
        (snap) => {
          outgoingReqs = [];
          snap.forEach((d) =>
            outgoingReqs.push({id: d.id, ...(d.data() as Omit<FriendRequestRecord, 'id'>)})
          );
          mergeReqs();
        },
        () => undefined
      )
    );

    const unsubFriendships = registerAuthUnsub(
      onSnapshot(
        query(collection(db, 'friendships'), where('uids', 'array-contains', activeUid)),
        (snap) => {
          const list: FriendshipRecord[] = [];
          snap.forEach((d) => {
            const data = d.data() as Omit<FriendshipRecord, 'id'>;
            list.push({id: d.id, ...data, uids: toSafeArray<string>(data.uids)});
          });
          setFriendships((prev) => {
            if (snap.metadata.fromCache && list.length === 0 && prev.length > 0) {
              return prev;
            }
            let nextList = list;
            if (snap.metadata.hasPendingWrites && list.length < prev.length) {
              const mergedMap = new Map(prev.map((f) => [f.id, f]));
              for (const item of list) mergedMap.set(item.id, item);
              nextList = Array.from(mergedMap.values());
            }
            const prevSig = prev.map((f) => `${f.id}:${f.uids.join(',')}`).sort().join('|');
            const nextSig = nextList.map((f) => `${f.id}:${f.uids.join(',')}`).sort().join('|');
            if (prevSig === nextSig) {
              return prev;
            }
            persistFriendshipsCache(nextList, activeUid);
            return nextList;
          });
        },
        () => undefined
      )
    );

    return () => {
      unsubIncomingFriendReqs();
      unsubOutgoingFriendReqs();
      unsubFriendships();
    };
  }, [authReady, activeUid, socialListenersActive, registerAuthUnsub]);

  // Lazy directory & custom lists activation when entering Social, Admin, or Lists views
  useEffect(() => {
    if (!authReady || !activeUid) return;
    if (socialListenersActive || adminListenersActive) {
      void refreshSocialDirectoryRef.current(false);
    }
  }, [authReady, activeUid, socialListenersActive, adminListenersActive]);

  useEffect(() => {
    if (!authReady || !activeUid || !listsListenersActive) return;
    void ensureOwnCustomListsLoaded(false);
  }, [authReady, activeUid, listsListenersActive, ensureOwnCustomListsLoaded]);

  // Keep localXpStats synchronized upward with Firestore myFriendDoc (e.g. +150 XP admin link award)
  useEffect(() => {
    if (!myFriendDoc) return;
    setLocalXpStats((prev) => {
      const nextLifetime = Math.max(prev.lifetimeXP, myFriendDoc.lifetimeXP ?? 0);
      const nextLastDate = myFriendDoc.lastActiveDate || prev.lastActiveDate;
      const nextStreak =
        myFriendDoc.lastActiveDate && myFriendDoc.lastActiveDate === prev.lastActiveDate
          ? Math.max(prev.dailyStreak, myFriendDoc.dailyStreak ?? 0)
          : myFriendDoc.dailyStreak ?? prev.dailyStreak;

      if (
        prev.lifetimeXP === nextLifetime &&
        prev.dailyStreak === nextStreak &&
        prev.lastActiveDate === nextLastDate
      ) {
        return prev;
      }

      return {
        lifetimeXP: nextLifetime,
        dailyStreak: nextStreak,
        lastActiveDate: nextLastDate,
      };
    });
  }, [myFriendDoc]);

  const autoXpReconcileKeyRef = useRef<string>('');
  useEffect(() => {
    const activeUser = userRef.current;
    if (!authReady || !activeUid || !activeUser || isBanned || isSigningOutRef.current) return;
    const entries = Object.values(watchlist);
    if (entries.length === 0) return;

    const minEarnedXp = computeMinimumEarnedXpFromWatchlist(entries);
    if (minEarnedXp <= 0) return;

    const bestLifetime = Math.max(xpStats.lifetimeXP, myFriendDoc?.lifetimeXP ?? myFriendDoc?.xp ?? 0);

    const needsLocalBump = bestLifetime < minEarnedXp;
    const needsDocBump = Boolean(
      myFriendDoc && (myFriendDoc.lifetimeXP ?? myFriendDoc.xp ?? 0) < minEarnedXp
    );
    if (!needsLocalBump && !needsDocBump) return;

    const nextLifetime = Math.min(100_000_000, Math.max(bestLifetime, minEarnedXp));
    const reconcileKey = `${activeUid}:${minEarnedXp}:${nextLifetime}`;
    if (autoXpReconcileKeyRef.current === reconcileKey) return;
    autoXpReconcileKeyRef.current = reconcileKey;

    const reconciled: XpStats = {
      lifetimeXP: nextLifetime,
      dailyStreak: xpStats.dailyStreak,
      lastActiveDate: xpStats.lastActiveDate || '',
    };
    setLocalXpStats(reconciled);
    void syncFriendProfileStatsRef.current(activeUser, entries, reconciled).catch(() => undefined);
  }, [
    authReady,
    activeUid,
    isBanned,
    watchlist,
    xpStats.lifetimeXP,
    xpStats.dailyStreak,
    xpStats.lastActiveDate,
    myFriendDoc,
  ]);

  // Automatic daily login streak tracker (once per local calendar day YYYY-MM-DD)
  useEffect(() => {
    const activeUser = userRef.current;
    if (!authReady || !activeUid || !activeUser || isBanned || !isOnline) return;
    const today = getTodayDateString();
    const checkKey = `${activeUid}:${today}`;
    if (streakCheckedDateRef.current === checkKey) return;
    streakCheckedDateRef.current = checkKey;

    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDoc(doc(db, 'friendProfiles', activeUid));
        if (cancelled) return;
        const serverData = snap.exists() ? (snap.data() as FriendProfile) : null;
        if (serverData && serverData.deleted !== true && serverData.isDeleted !== true) {
          setFriendProfiles((prev) => {
            const next = [
              {
                ...serverData,
                topFavorites: toSafeArray<FavoriteSlot>(serverData.topFavorites).slice(0, 5),
                featuredTop5Categories: sanitizeFeaturedTop5Categories(
                  serverData.featuredTop5Categories
                ),
              },
              ...prev.filter((p) => p.uid !== activeUid),
            ];
            persistFriendProfilesCache(next, activeUid);
            return next;
          });
        }
        const xpNow = syncProfileContextRef.current.xpStats;
        const base: XpStats = {
          lifetimeXP: Math.max(xpNow.lifetimeXP, serverData?.lifetimeXP ?? 0),
          dailyStreak: serverData?.dailyStreak ?? xpNow.dailyStreak ?? 0,
          lastActiveDate: serverData?.lastActiveDate || xpNow.lastActiveDate || '',
        };

        if (base.lastActiveDate === today) {
          return;
        }

        const nextStats = computeNextXpStatsRef.current(0, base);
        await syncFriendProfileStatsRef.current(
          activeUser,
          Object.values(watchlistRef.current),
          nextStats
        );
      } catch {
        // allow retry on next mount/navigation if transient error occurred
        streakCheckedDateRef.current = '';
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, activeUid, isBanned, isOnline]);

  // Community link_submissions one-time fetch on sign-in + refresh helper (no permanent socket)
  const refreshLinkSubmissions = useCallback(async () => {
    if (!authReady || !activeUid) {
      setLinkSubmissions([]);
      return;
    }
    const q = isAdmin
      ? query(collection(db, 'link_submissions'), where('visibility', '==', 'friends'))
      : query(collection(db, 'link_submissions'), where('uid', '==', activeUid));

    try {
      const snap = await getDocs(q);
      const list: LinkSubmission[] = [];
      snap.forEach((d) => {
        list.push({id: d.id, ...(d.data() as Omit<LinkSubmission, 'id'>)});
      });
      list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      setLinkSubmissions(list);

      const activeUser = userRef.current;
      // Fallback XP claim if admin approved while member had no friendProfile doc yet
      for (const sub of list) {
        if (
          activeUser &&
          sub.uid === activeUid &&
          sub.status === 'approved' &&
          !sub.xpAwarded &&
          !claimedSubIdsRef.current.has(sub.id)
        ) {
          claimedSubIdsRef.current.add(sub.id);
          const nextStats = computeNextXpStatsRef.current(XP_APPROVED_LINK);
          void syncFriendProfileStatsRef
            .current(activeUser, Object.values(watchlistRef.current), nextStats)
            .then(() =>
              setDoc(
                doc(db, 'link_submissions', sub.id),
                {
                  xpAwarded: true,
                  updatedAt: serverTimestamp(),
                },
                {merge: true}
              ).catch(() => undefined)
            )
            .catch(() => undefined);
        }
      }
    } catch {
      // Keep existing state when offline or transient failure
    }
  }, [authReady, activeUid, isAdmin]);

  useEffect(() => {
    if (!authReady || !activeUid) {
      setLinkSubmissions([]);
      return;
    }
    void refreshLinkSubmissions();
  }, [authReady, activeUid, isAdmin, refreshLinkSubmissions]);

  // Referral one-time fetches on sign-in + refresh helper (no permanent sockets)
  const refreshReferrals = useCallback(async () => {
    if (!authReady || !activeUid) {
      setReferrals([]);
      setMyReferralRecord(null);
      return;
    }
    try {
      const [ownRes, invitedRes] = await Promise.allSettled([
        getDoc(doc(db, 'referrals', activeUid)),
        getDocs(
          query(
            collection(db, 'referrals'),
            where('referrerUid', '==', activeUid),
            orderBy('createdAt', 'desc'),
            limit(200)
          )
        ),
      ]);

      if (ownRes.status === 'fulfilled') {
        const snap = ownRes.value;
        if (snap.exists()) {
          setMyReferralRecord({id: snap.id, ...(snap.data() as Omit<ReferralRecord, 'id'>)});
        } else {
          setMyReferralRecord(null);
        }
      }

      if (invitedRes.status === 'fulfilled') {
        const list: ReferralRecord[] = [];
        invitedRes.value.forEach((d) => {
          list.push({id: d.id, ...(d.data() as Omit<ReferralRecord, 'id'>)});
        });
        list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setReferrals(list);

        for (const item of list) {
          if (!item.notifiedReferrer && !notifiedReferralIdsRef.current.has(item.id)) {
            notifiedReferralIdsRef.current.add(item.id);
            showToast(
              `+${item.referrerBonusXp || XP_REFERRAL_REFERRER} XP Referral Bonus! ${item.inviteeName || 'A friend'} joined using your code.`,
              'success'
            );
            void setDoc(
              doc(db, 'referrals', item.id),
              {
                notifiedReferrer: true,
                updatedAt: serverTimestamp(),
              },
              {merge: true}
            ).catch(() => undefined);
          }
        }
      }
    } catch {
      // Keep existing state when offline or transient failure
    }
  }, [authReady, activeUid, showToast]);

  useEffect(() => {
    if (!authReady || !activeUid) {
      setReferrals([]);
      setMyReferralRecord(null);
      return;
    }
    void refreshReferrals();
  }, [authReady, activeUid, refreshReferrals]);

  const directLinks = useMemo(() => {
    return allDirectLinks.filter((link) => !link.status || link.status === 'approved');
  }, [allDirectLinks]);

  const pendingLinkSubmissions = useMemo(
    () => linkSubmissions.filter((s) => s.status === 'pending'),
    [linkSubmissions]
  );

  const postReviewActivity = useCallback(
    async (
      anime: AnimeMedia,
      payload: {
        rating?: number | null;
        mustWatch: boolean;
        note: string;
        actionType?: ActivityItem['actionType'];
      }
    ): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in to share ratings and updates with your friends.');
        return false;
      }
      if (isBanned) return false;

      const id = makeReverseChronoId('act', user.uid);
      const activityPath = `activity/${id}`;
      const title = getPreferredTitle(anime.title).slice(0, 240);
      const userName = currentUserProfile.displayName.slice(0, 80);
      const userPhoto = sanitizeAvatarString(currentUserProfile.photoURL);
      const coverImage = (anime.coverImage.extraLarge || anime.coverImage.large || '').slice(0, 500);
      const actionType =
        payload.actionType ??
        (payload.mustWatch ? 'must_watch' : payload.rating ? 'rated' : 'updated');
      const cleanRating = payload.rating ? Math.min(10, Math.max(1, Math.round(payload.rating))) : undefined;
      const cleanNote = payload.note.trim() ? payload.note.trim().slice(0, 400) : undefined;

      try {
        await setDoc(doc(db, 'activity', id), {
          uid: user.uid,
          userName,
          ...(userPhoto ? {userPhoto} : {}),
          anilistId: anime.id,
          animeTitle: title,
          ...(coverImage ? {coverImage} : {}),
          actionType,
          ...(cleanRating ? {rating: cleanRating} : {}),
          mustWatch: Boolean(payload.mustWatch),
          ...(cleanNote ? {note: cleanNote} : {}),
          visibility: 'friends',
          createdAt: serverTimestamp(),
        });
        setActivities((prev) => [
          {
            id,
            uid: user.uid,
            userName,
            ...(userPhoto ? {userPhoto} : {}),
            anilistId: anime.id,
            animeTitle: title,
            ...(coverImage ? {coverImage} : {}),
            actionType,
            ...(cleanRating ? {rating: cleanRating} : {}),
            mustWatch: Boolean(payload.mustWatch),
            ...(cleanNote ? {note: cleanNote} : {}),
            visibility: 'friends',
            createdAt: Date.now(),
          },
          ...prev.filter((a) => a.id !== id),
        ]);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, activityPath);
      }
    },
    [user, isBanned, requestSignIn, currentUserProfile]
  );

  const toggleActivityReaction = useCallback(
    async (activityId: string, emoji: ActivityReactionEmoji) => {
      if (!user) {
        requestSignIn('Sign in to react to friend updates.');
        return;
      }
      if (isBanned) return;
      const rxRef = doc(db, 'activity', activityId, 'reactions', user.uid);
      const baseMap = activityReactionsRef.current;
      const previousList = baseMap[activityId] || [];
      const existing = previousList.find((r) => r.uid === user.uid);
      const shouldRemove = existing?.emoji === emoji;
      const nextRx: ActivityReaction = {
        uid: user.uid,
        activityId,
        userName: currentUserProfile.displayName.slice(0, 80),
        emoji,
        updatedAt: Date.now(),
      };
      const nextList = shouldRemove
        ? previousList.filter((r) => r.uid !== user.uid)
        : [...previousList.filter((r) => r.uid !== user.uid), nextRx];
      const nextMap = {...baseMap, [activityId]: nextList};
      activityReactionsRef.current = nextMap;
      setActivityReactions(nextMap);
      try {
        if (shouldRemove) {
          await deleteDoc(rxRef);
        } else {
          await setDoc(rxRef, {
            uid: user.uid,
            activityId,
            userName: currentUserProfile.displayName.slice(0, 80),
            emoji,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        const rollbackMap = {...activityReactionsRef.current, [activityId]: previousList};
        activityReactionsRef.current = rollbackMap;
        setActivityReactions(rollbackMap);
        showToast(
          formatFirestoreErrorMessage(err, 'Could not update reaction right now.'),
          'error'
        );
      }
    },
    [user, isBanned, requestSignIn, currentUserProfile.displayName, showToast]
  );

  const enqueueOfflineMutation = useCallback(
    (mutation: OfflineMutation) => {
      const uid = user?.uid ?? auth.currentUser?.uid;
      if (!uid) return;
      const rawQueue = readOfflineQueue(uid);
      const prev = rawQueue.find((m) => m.anilistId === mutation.anilistId);
      const queue = rawQueue.filter((m) => m.anilistId !== mutation.anilistId);
      if (prev && prev.kind === 'upsert' && mutation.kind === 'upsert') {
        queue.push({
          ...mutation,
          anime: mutation.anime ?? prev.anime,
          patch: {...(prev.patch || {}), ...(mutation.patch || {})},
          previousEntry:
            prev.previousEntry !== undefined ? prev.previousEntry : mutation.previousEntry,
          logActivity: Boolean(prev.logActivity || mutation.logActivity),
        });
      } else {
        queue.push(mutation);
      }
      writeOfflineQueue(queue, uid);
      setPendingSyncCount(queue.length);
    },
    [user?.uid]
  );

  const executeFirestoreUpsert = useCallback(
    async (
      firebaseUser: User,
      anime: AnimeMedia,
      patch: Partial<WatchlistEntry>,
      logActivity = false,
      previousEntryOverride?: WatchlistEntry | null
    ) => {
      const existing =
        previousEntryOverride !== undefined
          ? previousEntryOverride ?? undefined
          : watchlistRef.current[anime.id];
      const isBook = isBookMedia(anime);
      const isCinema = !isBook && isCinemaMedia(anime);
      const isManga = !isBook && !isCinema && isMangaMedia(anime);
      const mediaType: MediaType = isBook ? 'BOOK' : isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME';
      const format = sanitizeFormat(anime.format, mediaType);
      const origin = sanitizeOrigin(anime.countryOfOrigin) ?? existing?.countryOfOrigin;
      const resolvedMediaStatus = anime.status ?? existing?.mediaStatus ?? null;
      if (resolvedMediaStatus === 'RELEASING') {
        releasingIdsRef.current.add(anime.id);
      } else if (resolvedMediaStatus) {
        releasingIdsRef.current.delete(anime.id);
      }
      if (
        typeof anime.nextAiringEpisode?.episode === 'number' &&
        anime.nextAiringEpisode.episode > 0
      ) {
        recordAiredCap(anime.id, Math.max(0, anime.nextAiringEpisode.episode - 1));
      }
      const isReleasing =
        resolvedMediaStatus === 'RELEASING' || releasingIdsRef.current.has(anime.id);

      const cachedAirCap = isReleasing ? airedCapsRef.current.get(anime.id) ?? null : null;
      const baseTotalUnits =
        (isBook || isManga ? anime.chapters : anime.episodes) ??
        existing?.totalEpisodes ??
        (format === 'MOVIE' ? 1 : null);
      const rawTotalUnits =
        isReleasing && !isBook && !isManga
          ? computeSyncedEpisodeTotal({
              cachedEpisodes: baseTotalUnits,
              nextAiringEpisode:
                anime.nextAiringEpisode?.episode ??
                (cachedAirCap !== null ? cachedAirCap + 1 : null),
              subEps: patch.episodesWatched ?? existing?.episodesWatched ?? null,
              isReleasing,
            })
          : baseTotalUnits;
      const totalUnits =
        rawTotalUnits !== null && rawTotalUnits !== undefined
          ? Math.max(0, Math.min(20000, Math.round(rawTotalUnits)))
          : null;

      let nextStatus: WatchStatus = patch.status ?? existing?.status ?? 'watching';
      if (isReleasing && nextStatus === 'completed') {
        nextStatus = existing?.status && existing.status !== 'completed' ? existing.status : 'watching';
      }

      const capFromMedia = computeAvailableEpisodeCap(anime, totalUnits);
      const effectiveCap = isReleasing ? null : capFromMedia;

      let nextEps = patch.episodesWatched ?? existing?.episodesWatched ?? 0;
      if (nextStatus === 'completed' && totalUnits && nextEps < totalUnits && !isReleasing) {
        nextEps = totalUnits;
      }
      if (effectiveCap !== null && nextEps > effectiveCap) {
        nextEps = effectiveCap;
      }
      nextEps = Math.max(0, Math.min(20000, Math.round(nextEps)));

      const watchedNums = toSafeArray<number>(
        patch.watchedEpisodeNumbers ?? existing?.watchedEpisodeNumbers
      )
        .filter((n) => effectiveCap === null || n <= effectiveCap)
        .slice(0, 2000);
      const nextRating = patch.rating !== undefined ? patch.rating : existing?.rating ?? null;
      const nextMustWatch = patch.mustWatch ?? existing?.mustWatch ?? false;
      const nextGenres = toSafeArray<string>(anime.genres?.length ? anime.genres : existing?.genres)
        .slice(0, 10)
        .map((g) => g.slice(0, 40));
      const nextCustomTags = toSafeArray<string>(patch.customTags ?? existing?.customTags)
        .slice(0, 15)
        .map((t) => t.trim().slice(0, 32))
        .filter(Boolean);
      const nextLastSiteName = (
        patch.lastUsedSiteName ??
        existing?.lastUsedSiteName ??
        ''
      ).slice(0, 100);
      const nextLastSiteUrl = (patch.lastUsedSiteUrl ?? existing?.lastUsedSiteUrl ?? '').slice(
        0,
        1000
      );
      const nextNotes = (patch.notes !== undefined ? patch.notes || '' : existing?.notes ?? '').slice(
        0,
        500
      );
      const rawJournal =
        patch.episodeJournal !== undefined ? patch.episodeJournal : existing?.episodeJournal;
      const nextEpisodeJournal = mergeEpisodeJournals([rawJournal]).slice(0, 100);
      const title = getPreferredTitle(anime.title).slice(0, 240);
      const normalizedKey = normalizeWatchlistDedupeKey(title, format, mediaType).slice(0, 240);
      const coverImage = (anime.coverImage.extraLarge || anime.coverImage.large || '').slice(0, 500);
      const tmdbId = anime.tmdbId ?? existing?.tmdbId ?? null;
      const imdbId = anime.imdbId ?? existing?.imdbId ?? null;
      const imdbRating = anime.imdbRating ?? existing?.imdbRating ?? null;
      const seasonsCount = anime.seasonsCount ?? existing?.seasonsCount ?? null;
      const runtimeMinutes = anime.runtimeMinutes ?? anime.duration ?? existing?.runtimeMinutes ?? null;

      // High-Water Mark XP Ledger + 10-Minute Accidental Completion Rollback
      const isCinemaMovie = isCinema && format === 'MOVIE';
      const currentSettings = userSettingsRef.current;
      const ledgerEval = evaluateXpLedgerMutation({
        ledger: {
          awardedTitleKeys: currentSettings.awardedTitleKeys || [],
          highestRewardedProgress: currentSettings.highestRewardedProgress || {},
          completedRewardedKeys: currentSettings.completedRewardedKeys || [],
          completionTimestamps: currentSettings.completionTimestamps || {},
        },
        title,
        mediaType,
        anilistId: anime.id,
        isMovieFormat: format === 'MOVIE',
        nextProgress: nextEps,
        prevStatus: existing?.status ?? null,
        nextStatus,
      });
      const prevRewatchCount =
        typeof existing?.rewatchCount === 'number' && existing.rewatchCount > 0
          ? Math.min(999, Math.round(existing.rewatchCount))
          : 0;
      const nextRewatchCount =
        patch.rewatchCount !== undefined
          ? Math.max(0, Math.min(999, Math.round(patch.rewatchCount)))
          : existing?.rewatchCount;
      const isStartingRewatch =
        patch.rewatchCount !== undefined && (nextRewatchCount ?? 0) > prevRewatchCount;

      const xpDelta = isStartingRewatch ? 0 : ledgerEval.xpDelta;
      const nextCompletionAwarded = isStartingRewatch
        ? Boolean(existing?.completionXpAwarded)
        : Boolean(existing?.completionXpAwarded) ||
          ledgerEval.nextLedger.completedRewardedKeys.includes(ledgerEval.titleKey);

      const unitDelta = Math.max(0, nextEps - (existing?.episodesWatched ?? 0));
      const newlyCompleted = nextStatus === 'completed' && existing?.status !== 'completed';
      const movieIncrement = isCinemaMovie && (newlyCompleted || (!existing && nextEps >= 1)) ? 1 : 0;
      const shouldRecordMonthly = unitDelta > 0 || newlyCompleted || movieIncrement > 0;

      const seasonNumber = inferSeasonNumber(title);
      const ledgerKey = `media_${anime.id}_s${seasonNumber}`;
      const desiredProgressXp = isCinemaMovie ? 0 : nextEps * getXpPerUnit(mediaType, isCinemaMovie);
      const desiredCompletionXp = nextCompletionAwarded
        ? getCompletionBonusXp(mediaType, isCinemaMovie)
        : 0;

      const ref = doc(db, 'users', firebaseUser.uid, 'watchlist', String(anime.id));
      const baseFields = {
        ...(anime.idMal ? {malId: anime.idMal} : {}),
        ...(tmdbId ? {tmdbId: Math.round(tmdbId)} : {}),
        ...(imdbId ? {imdbId: String(imdbId).slice(0, 24)} : {}),
        ...(typeof imdbRating === 'number' && imdbRating >= 0 && imdbRating <= 10
          ? {imdbRating: Math.round(imdbRating * 10) / 10}
          : {}),
        ...(typeof seasonsCount === 'number' && seasonsCount >= 0
          ? {seasonsCount: Math.min(200, Math.round(seasonsCount))}
          : {}),
        ...(typeof runtimeMinutes === 'number' && runtimeMinutes >= 0
          ? {runtimeMinutes: Math.min(2000, Math.round(runtimeMinutes))}
          : {}),
        title,
        ...(normalizedKey ? {normalizedKey} : {}),
        ...(coverImage ? {coverImage} : {}),
        format,
        mediaType,
        ...(resolvedMediaStatus ? {mediaStatus: resolvedMediaStatus} : {}),
        ...(origin ? {countryOfOrigin: origin} : {}),
        ...(totalUnits !== null && totalUnits !== undefined ? {totalEpisodes: totalUnits} : {}),
        status: nextStatus,
        episodesWatched: nextEps,
        watchedEpisodeNumbers: watchedNums,
        mustWatch: Boolean(nextMustWatch),
        ...(nextCompletionAwarded
          ? {completionXpAwarded: true}
          : !isStartingRewatch && ledgerEval.rolledBackCompletion
          ? {completionXpAwarded: false}
          : {}),
        ...(typeof nextRewatchCount === 'number' && (nextRewatchCount > 0 || patch.rewatchCount !== undefined)
          ? {rewatchCount: nextRewatchCount}
          : {}),
        genres: nextGenres,
        customTags: nextCustomTags,
        ...(nextLastSiteName ? {lastUsedSiteName: nextLastSiteName} : {}),
        ...(nextLastSiteUrl ? {lastUsedSiteUrl: nextLastSiteUrl} : {}),
        ...(nextEpisodeJournal.length > 0
          ? {episodeJournal: nextEpisodeJournal}
          : patch.episodeJournal !== undefined
          ? {episodeJournal: deleteField()}
          : {}),
        updatedAt: serverTimestamp(),
      };

      await setDoc(
        ref,
        {
          uid: firebaseUser.uid,
          anilistId: anime.id,
          ...baseFields,
          rating:
            nextRating !== null && nextRating !== undefined
              ? Math.min(10, Math.max(1, Math.round(nextRating)))
              : deleteField(),
          notes: nextNotes ? nextNotes : deleteField(),
        },
        {merge: true}
      );

      const nextXp = xpDelta !== 0 ? computeNextXpStats(xpDelta) : undefined;
      if (xpDelta !== 0 || ledgerEval.rolledBackCompletion || shouldRecordMonthly) {
        void persistUserSettings(
          (prev) => {
            const prevProgress = prev.highestRewardedProgress || {};
            const mergedProgress: Record<string, number> = {
              ...prevProgress,
              ...ledgerEval.nextLedger.highestRewardedProgress,
              ...(prevProgress._streak_milestone_xp !== undefined
                ? {
                    _streak_milestone_xp: Math.max(
                      prevProgress._streak_milestone_xp,
                      ledgerEval.nextLedger.highestRewardedProgress._streak_milestone_xp || 0
                    ),
                  }
                : {}),
            };
            const nextLedger: Record<string, XpLedgerEntry> = {
              ...prev.xpLedger,
              [ledgerKey]: {
                key: ledgerKey,
                anilistId: anime.id,
                mediaType,
                seasonNumber,
                progressXp: desiredProgressXp,
                completionXp: desiredCompletionXp,
                updatedAt: Date.now(),
              },
            };
            return {
              ...prev,
              xpLedger: nextLedger,
              monthlyActivity: shouldRecordMonthly
                ? applyMonthlyActivityDelta(prev.monthlyActivity, {
                    episodes: !isManga && !isBook && !isCinemaMovie ? unitDelta : 0,
                    chapters: isManga ? unitDelta : 0,
                    movies: movieIncrement,
                    completedId: newlyCompleted ? anime.id : undefined,
                  })
                : prev.monthlyActivity,
              awardedTitleKeys: ledgerEval.nextLedger.awardedTitleKeys,
              highestRewardedProgress: mergedProgress,
              completedRewardedKeys: ledgerEval.nextLedger.completedRewardedKeys,
              completionTimestamps: ledgerEval.nextLedger.completionTimestamps,
            };
          },
          firebaseUser
        );
      }

      if (typeof window !== 'undefined' && (patch.rating !== undefined || patch.status !== undefined)) {
        try {
          window.dispatchEvent(
            new CustomEvent('ryuxy:media-rated', {
              detail: {
                rating: nextRating ?? null,
                status: nextStatus,
              },
            })
          );
        } catch {
          // ignore
        }
      }

      // Secondary fan-out writes (group trend summary, friend stats, social feed) must never break primary watchlist saves
      try {
        const groupDocId = `${firebaseUser.uid}_${anime.id}`;
        const groupRef = doc(db, 'groupWatchlist', groupDocId);
        const userName = currentUserProfile.displayName.slice(0, 80);
        const groupFields = {
          userName,
          ...(tmdbId ? {tmdbId: Math.round(tmdbId)} : {}),
          ...(typeof imdbRating === 'number' && imdbRating >= 0 && imdbRating <= 10
            ? {imdbRating: Math.round(imdbRating * 10) / 10}
            : {}),
          title,
          ...(coverImage ? {coverImage} : {}),
          format,
          mediaType,
          ...(origin ? {countryOfOrigin: origin} : {}),
          status: nextStatus,
          episodesWatched: nextEps,
          mustWatch: Boolean(nextMustWatch),
          genres: nextGenres,
          updatedAt: serverTimestamp(),
        };

        await setDoc(
          groupRef,
          {
            uid: firebaseUser.uid,
            anilistId: anime.id,
            visibility: 'friends' as const,
            ...groupFields,
            rating:
              nextRating !== null && nextRating !== undefined
                ? Math.min(10, Math.max(1, Math.round(nextRating)))
                : deleteField(),
          },
          {merge: true}
        );
      } catch {
        // Non-critical group fan-out failure; primary user watchlist entry succeeded
      }

      void syncFriendProfileStats(firebaseUser, Object.values(watchlistRef.current), nextXp).catch(
        () => undefined
      );

      const becameWatching =
        nextStatus === 'watching' && (!existing || existing.status !== 'watching');
      const becameCompleted =
        nextStatus === 'completed' && (!existing || existing.status !== 'completed');
      const progressedUnits = nextEps > (existing?.episodesWatched ?? 0);

      if (logActivity) {
        const actionType: ActivityItem['actionType'] =
          nextStatus === 'completed'
            ? 'completed'
            : !existing && nextStatus === 'watching'
            ? 'started'
            : nextMustWatch
            ? 'must_watch'
            : nextRating
            ? 'rated'
            : 'updated';

        await postReviewActivity(anime, {
          rating: nextRating,
          mustWatch: nextMustWatch,
          note: nextNotes,
          actionType,
        }).catch(() => false);
      } else if (becameWatching || becameCompleted || progressedUnits) {
        const autoActionType: ActivityItem['actionType'] = becameCompleted
          ? 'completed'
          : becameWatching
          ? 'started'
          : 'updated';
        const autoNote =
          nextNotes ||
          (progressedUnits
            ? isBook
              ? `Read Page ${nextEps}`
              : isManga
              ? `Read Ch ${nextEps}`
              : isCinema && format === 'MOVIE'
              ? ''
              : `Watched Ep ${nextEps}`
            : '');
        void postReviewActivity(anime, {
          rating: nextRating,
          mustWatch: Boolean(nextMustWatch),
          note: autoNote,
          actionType: autoActionType,
        }).catch(() => undefined);
      }
    },
    [
      computeNextXpStats,
      persistUserSettings,
      currentUserProfile.displayName,
      syncFriendProfileStats,
      postReviewActivity,
    ]
  );

  const upsertWatchlist = useCallback(
    async (
      anime: AnimeMedia,
      patch: Partial<
        Pick<
          WatchlistEntry,
          | 'status'
          | 'episodesWatched'
          | 'watchedEpisodeNumbers'
          | 'rating'
          | 'mustWatch'
          | 'customTags'
          | 'lastUsedSiteName'
          | 'lastUsedSiteUrl'
          | 'notes'
          | 'episodeJournal'
          | 'rewatchCount'
        >
      >,
      logActivity = false
    ): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in to save anime & manga to your cloud list.');
        return false;
      }
      if (isBanned) return false;

      // Normalized deduplication guard: route to existing entry if normalized title + format bucket match
      const incomingTitle = getPreferredTitle(anime.title).slice(0, 240);
      const isBook = isBookMedia(anime);
      const isCinema = !isBook && isCinemaMedia(anime);
      const isManga = !isBook && !isCinema && isMangaMedia(anime);
      const mediaType: MediaType = isBook ? 'BOOK' : isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME';
      const format = sanitizeFormat(anime.format, mediaType);
      const incomingNormKey = normalizeWatchlistDedupeKey(incomingTitle, format, mediaType).slice(
        0,
        240
      );

      const incomingYear = extractEntrySeasonYear(anime);
      const directExisting = watchlistRef.current[anime.id] ?? watchlist[anime.id];
      const dupExisting =
        !directExisting && incomingNormKey && !incomingNormKey.endsWith(':')
          ? Object.values(watchlistRef.current).find((w) => {
              const entryMediaType = inferWatchlistEntryMediaType(w);
              if (entryMediaType !== mediaType) return false;
              const entryYear =
                typeof w.seasonYear === 'number' && w.seasonYear >= 1900 ? w.seasonYear : null;
              if (incomingYear && entryYear && Math.abs(incomingYear - entryYear) > 1) {
                return false;
              }
              return (
                normalizeWatchlistDedupeKey(w.title, w.format, entryMediaType).slice(0, 240) ===
                incomingNormKey
              );
            })
          : undefined;
      const targetAnime: AnimeMedia = dupExisting ? {...anime, id: dupExisting.anilistId} : anime;
      const existing = directExisting ?? dupExisting;
      const resolvedSeasonYear = extractEntrySeasonYear(targetAnime) ?? existing?.seasonYear ?? null;

      const resolvedMediaStatus = targetAnime.status ?? existing?.mediaStatus ?? null;
      if (resolvedMediaStatus === 'RELEASING') {
        releasingIdsRef.current.add(targetAnime.id);
      } else if (resolvedMediaStatus) {
        releasingIdsRef.current.delete(targetAnime.id);
      }
      if (
        typeof targetAnime.nextAiringEpisode?.episode === 'number' &&
        targetAnime.nextAiringEpisode.episode > 0
      ) {
        recordAiredCap(
          targetAnime.id,
          Math.max(0, targetAnime.nextAiringEpisode.episode - 1)
        );
      }
      const isReleasing =
        resolvedMediaStatus === 'RELEASING' || releasingIdsRef.current.has(targetAnime.id);
      const cachedAirCap = isReleasing ? airedCapsRef.current.get(targetAnime.id) ?? null : null;
      const baseTotal =
        (isBook || isManga ? targetAnime.chapters : targetAnime.episodes) ??
        existing?.totalEpisodes ??
        (format === 'MOVIE' ? 1 : null);
      const rawTotal =
        isReleasing && !isBook && !isManga
          ? computeSyncedEpisodeTotal({
              cachedEpisodes: baseTotal,
              nextAiringEpisode:
                targetAnime.nextAiringEpisode?.episode ??
                (cachedAirCap !== null ? cachedAirCap + 1 : null),
              subEps: patch.episodesWatched ?? existing?.episodesWatched ?? null,
              isReleasing,
            })
          : baseTotal;

      let nextStatus: WatchStatus = patch.status ?? existing?.status ?? 'watching';
      if (isReleasing && nextStatus === 'completed') {
        nextStatus = existing?.status && existing.status !== 'completed' ? existing.status : 'watching';
      }
      const capFromMedia = computeAvailableEpisodeCap(targetAnime, rawTotal);
      const effectiveCap = isReleasing ? null : capFromMedia;

      let nextEps = patch.episodesWatched ?? existing?.episodesWatched ?? 0;
      if (nextStatus === 'completed' && !isReleasing) {
        nextEps = resolveProgressOnManualStatusChange({
          nextStatus,
          mediaStatus: resolvedMediaStatus,
          currentProgress: nextEps,
          totalUnits: rawTotal,
          format,
        });
      }
      if (effectiveCap !== null && nextEps > effectiveCap) nextEps = effectiveCap;
      nextEps = Math.max(0, Math.min(20000, Math.round(nextEps)));

      const nextJournal = mergeEpisodeJournals([
        patch.episodeJournal !== undefined ? patch.episodeJournal : existing?.episodeJournal,
      ]);

      const optimisticEntry: WatchlistEntry = {
        uid: user.uid,
        anilistId: targetAnime.id,
        malId: targetAnime.idMal ?? existing?.malId,
        tmdbId: targetAnime.tmdbId ?? existing?.tmdbId ?? null,
        imdbId: targetAnime.imdbId ?? existing?.imdbId ?? null,
        imdbRating: targetAnime.imdbRating ?? existing?.imdbRating ?? null,
        seasonsCount: targetAnime.seasonsCount ?? existing?.seasonsCount ?? null,
        runtimeMinutes:
          targetAnime.runtimeMinutes ?? targetAnime.duration ?? existing?.runtimeMinutes ?? null,
        title: incomingTitle,
        normalizedKey: incomingNormKey,
        coverImage: (
          targetAnime.coverImage.extraLarge ||
          targetAnime.coverImage.large ||
          existing?.coverImage ||
          ''
        ).slice(0, 500),
        format,
        mediaType,
        ...(resolvedMediaStatus ? {mediaStatus: resolvedMediaStatus} : {}),
        ...(resolvedSeasonYear ? {seasonYear: resolvedSeasonYear} : {}),
        countryOfOrigin: sanitizeOrigin(targetAnime.countryOfOrigin) ?? existing?.countryOfOrigin,
        totalEpisodes: rawTotal,
        status: nextStatus,
        episodesWatched: nextEps,
        watchedEpisodeNumbers: toSafeArray<number>(
          patch.watchedEpisodeNumbers ?? existing?.watchedEpisodeNumbers
        ).filter((n) => effectiveCap === null || n <= effectiveCap),
        rating: patch.rating !== undefined ? patch.rating : existing?.rating ?? null,
        mustWatch: patch.mustWatch ?? existing?.mustWatch ?? false,
        genres: toSafeArray<string>(targetAnime.genres?.length ? targetAnime.genres : existing?.genres),
        customTags: toSafeArray<string>(patch.customTags ?? existing?.customTags),
        lastUsedSiteName: patch.lastUsedSiteName ?? existing?.lastUsedSiteName,
        lastUsedSiteUrl: patch.lastUsedSiteUrl ?? existing?.lastUsedSiteUrl,
        notes: patch.notes !== undefined ? patch.notes || '' : existing?.notes ?? '',
        ...(nextJournal.length > 0 ? {episodeJournal: nextJournal} : {}),
        ...(patch.rewatchCount !== undefined
          ? {rewatchCount: Math.max(0, Math.min(999, Math.round(patch.rewatchCount)))}
          : typeof existing?.rewatchCount === 'number' && existing.rewatchCount > 0
          ? {rewatchCount: existing.rewatchCount}
          : {}),
        updatedAt: Date.now(),
      };

      const previousEntry = existing ?? null;
      setOptimisticWatchlistLock(targetAnime.id, optimisticEntry);
      setWatchlist((prev) => {
        const next = {...prev, [targetAnime.id]: optimisticEntry};
        watchlistRef.current = next;
        persistWatchlistCache(next, user.uid);
        return next;
      });

      if (!isOnline) {
        enqueueOfflineMutation({
          id: `off_${targetAnime.id}_${Date.now()}`,
          kind: 'upsert',
          anilistId: targetAnime.id,
          anime: targetAnime,
          patch,
          previousEntry,
          logActivity,
          createdAt: Date.now(),
        });
        return true;
      }

      try {
        await executeFirestoreUpsert(user, targetAnime, patch, logActivity, previousEntry);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (msg.includes('offline') || msg.includes('network') || msg.includes('unavailable')) {
          enqueueOfflineMutation({
            id: `off_${targetAnime.id}_${Date.now()}`,
            kind: 'upsert',
            anilistId: targetAnime.id,
            anime: targetAnime,
            patch,
            previousEntry,
            logActivity,
            createdAt: Date.now(),
          });
          return true;
        }
        // Roll back optimistic state cleanly on write failure and notify user smoothly
        optimisticLocksRef.current.delete(targetAnime.id);
        setWatchlist((prev) => {
          const rolledBack = {...prev};
          if (previousEntry) {
            rolledBack[targetAnime.id] = previousEntry;
          } else {
            delete rolledBack[targetAnime.id];
          }
          watchlistRef.current = rolledBack;
          persistWatchlistCache(rolledBack, user.uid);
          return rolledBack;
        });
        console.error('Watchlist save failed:', err);
        showToast(
          formatFirestoreErrorMessage(
            err,
            'Could not save title to your list right now. Please try again.'
          ),
          'error'
        );
        return false;
      }
    },
    [
      user,
      isBanned,
      watchlist,
      isOnline,
      requestSignIn,
      setOptimisticWatchlistLock,
      enqueueOfflineMutation,
      executeFirestoreUpsert,
      showToast,
    ]
  );

  // Auto-flush offline mutation queue whenever connectivity returns
  useEffect(() => {
    if (!authReady || !user || !isOnline || isBanned) return;
    const queue = readOfflineQueue(user.uid);
    if (queue.length === 0) return;

    let cancelled = false;
    void (async () => {
      const remaining: OfflineMutation[] = [];
      for (const item of queue) {
        if (cancelled) break;
        try {
          if (item.kind === 'remove') {
            await deleteDoc(doc(db, 'users', user.uid, 'watchlist', String(item.anilistId)));
            await deleteDoc(doc(db, 'groupWatchlist', `${user.uid}_${item.anilistId}`)).catch(
              () => undefined
            );
          } else if (item.kind === 'upsert' && item.anime) {
            await executeFirestoreUpsert(
              user,
              item.anime,
              item.patch ?? {},
              item.logActivity,
              item.previousEntry
            );
          }
        } catch {
          remaining.push(item);
        }
      }
      if (!cancelled) {
        writeOfflineQueue(remaining, user.uid);
        setPendingSyncCount(remaining.length);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, isOnline, isBanned, executeFirestoreUpsert]);

  // Flush any deferred profile edits queued when offline/transiently failing
  useEffect(() => {
    if (!authReady || !user || !isOnline || isBanned) return;
    const storageKey = scopedStorageKey(LOCAL_PENDING_PROFILE_SYNC_KEY, user.uid);
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(storageKey);
    } catch {
      raw = null;
    }
    if (!raw) return;

    let cancelled = false;
    void (async () => {
      try {
        const pending = JSON.parse(raw) as Record<string, unknown>;
        const userPatch: Record<string, unknown> = {
          uid: user.uid,
          updatedAt: serverTimestamp(),
        };
        const friendPatch: Record<string, unknown> = {
          uid: user.uid,
          updatedAt: serverTimestamp(),
        };
        if (typeof pending.displayName === 'string' && pending.displayName.trim()) {
          const cleanName = pending.displayName.trim().slice(0, 80);
          userPatch.displayName = cleanName;
          userPatch.name = cleanName;
          friendPatch.displayName = cleanName;
        }
        if (typeof pending.username === 'string') {
          const cleanUser = normalizeUsername(pending.username);
          if (!cleanUser || /^[a-z0-9_]{3,24}$/.test(cleanUser)) {
            const userSnap = await getDoc(doc(db, 'users', user.uid)).catch(() => null);
            const oldUsername = normalizeUsername(
              (userSnap?.exists()
                ? (userSnap.data() as {username?: string}).username
                : undefined) || ''
            );
            let usernameReserved = true;
            if (cleanUser !== oldUsername) {
              try {
                await runTransaction(db, async (tx) => {
                  const hasNext = Boolean(cleanUser && /^[a-z0-9_]{3,24}$/.test(cleanUser));
                  const hasOld = Boolean(oldUsername && /^[a-z0-9_]{3,24}$/.test(oldUsername));
                  const newHandleRef = hasNext ? doc(db, 'usernames', cleanUser) : null;
                  const oldHandleRef = hasOld ? doc(db, 'usernames', oldUsername) : null;
                  const newHandleSnap = newHandleRef ? await tx.get(newHandleRef) : null;
                  const oldHandleSnap = oldHandleRef ? await tx.get(oldHandleRef) : null;
                  if (newHandleRef && newHandleSnap?.exists()) {
                    const ownerUid = String((newHandleSnap.data() as {uid?: string}).uid || '');
                    if (ownerUid && ownerUid !== user.uid) {
                      throw new Error(
                        `@${cleanUser} is already taken. Please choose another handle.`
                      );
                    }
                  }
                  if (newHandleRef) {
                    tx.set(newHandleRef, {
                      uid: user.uid,
                      username: cleanUser,
                      updatedAt: serverTimestamp(),
                    });
                  }
                  if (oldHandleRef && oldHandleSnap?.exists()) {
                    const oldOwnerUid = String((oldHandleSnap.data() as {uid?: string}).uid || '');
                    if (oldOwnerUid === user.uid) {
                      tx.delete(oldHandleRef);
                    }
                  }
                });
              } catch (handleErr) {
                if (handleErr instanceof Error && handleErr.message.includes('already taken')) {
                  usernameReserved = false;
                  showToast(handleErr.message, 'error');
                } else {
                  throw handleErr;
                }
              }
            }
            if (usernameReserved) {
              userPatch.username = cleanUser;
              friendPatch.username = cleanUser;
            }
          }
        }
        if (typeof pending.photoURL === 'string') {
          userPatch.avatar = pending.photoURL;
          userPatch.photoURL = pending.photoURL;
          friendPatch.photoURL = pending.photoURL;
        }
        if (typeof pending.bannerUrl === 'string') {
          userPatch.bannerUrl = pending.bannerUrl;
          friendPatch.bannerUrl = pending.bannerUrl;
        }
        if (typeof pending.mood === 'string') {
          userPatch.mood = pending.mood;
          userPatch.bio = pending.mood;
          friendPatch.mood = pending.mood;
        }
        if (typeof pending.favoriteCharacter === 'string') {
          userPatch.favoriteCharacter = pending.favoriteCharacter;
          friendPatch.favoriteCharacter = pending.favoriteCharacter;
        }
        if (Array.isArray(pending.topFavorites)) {
          userPatch.topFavorites = pending.topFavorites;
          userPatch.top3x3 = pending.topFavorites;
          friendPatch.topFavorites = pending.topFavorites;
        }
        if (Array.isArray(pending.featuredTop5Categories)) {
          userPatch.featuredTop5Categories = pending.featuredTop5Categories;
          friendPatch.featuredTop5Categories = pending.featuredTop5Categories;
        }
        await setDoc(doc(db, 'users', user.uid), userPatch, {merge: true});
        if (!cancelled) {
          await setDoc(doc(db, 'friendProfiles', user.uid), friendPatch, {merge: true}).catch(
            () => undefined
          );
          try {
            localStorage.removeItem(storageKey);
          } catch {
            // ignore
          }
        }
      } catch {
        // Leave pending payload queued for next online session
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, isOnline, isBanned, showToast]);

  const recordLastUsedSite = useCallback(
    async (media: AnimeMedia, siteName: string, siteUrl: string) => {
      const cleanName = siteName.trim().slice(0, 100);
      const cleanUrl = siteUrl.trim().slice(0, 1000);
      if (!cleanName || !cleanUrl || !user || isBanned) return;
      const existing = findWatchlistEntryForMedia(watchlist, media);
      if (!existing) return;
      try {
        await setDoc(
          doc(db, 'users', user.uid, 'watchlist', String(existing.anilistId)),
          {
            uid: user.uid,
            anilistId: existing.anilistId,
            title: existing.title.slice(0, 240),
            format: existing.format,
            mediaType: existing.mediaType,
            status: existing.status,
            episodesWatched: existing.episodesWatched,
            mustWatch: Boolean(existing.mustWatch),
            lastUsedSiteName: cleanName,
            lastUsedSiteUrl: cleanUrl,
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        );
      } catch {
        // non-blocking convenience tracking
      }
    },
    [user, isBanned, watchlist]
  );

  const updateWatchlistTags = useCallback(
    async (media: AnimeMedia, tags: string[]): Promise<boolean> => {
      const cleaned = Array.from(
        new Set(tags.map((t) => t.trim().slice(0, 32)).filter(Boolean))
      ).slice(0, 15);
      return upsertWatchlist(media, {customTags: cleaned}, false);
    },
    [upsertWatchlist]
  );

  const incrementEpisode = useCallback(
    async (entry: WatchlistEntry, options?: {isReleasing?: boolean}) => {
      if (!user) {
        requestSignIn('Sign in to update progress.');
        return;
      }
      if (isBanned) return;

      const currentEntry = watchlistRef.current[entry.anilistId] ?? entry;
      const previousEntry = currentEntry;
      const prevSettings = userSettingsRef.current;
      const prevLocalXp = localXpStatsRef.current;

      let resolvedMediaStatus = currentEntry.mediaStatus ?? null;
      let isReleasing = Boolean(
        options?.isReleasing ||
          resolvedMediaStatus === 'RELEASING' ||
          releasingIdsRef.current.has(currentEntry.anilistId)
      );
      if (isReleasing) {
        releasingIdsRef.current.add(currentEntry.anilistId);
        resolvedMediaStatus = 'RELEASING';
      }

      const isBook = isBookMedia({
        id: currentEntry.anilistId,
        type: currentEntry.mediaType,
        format: currentEntry.format,
      });
      const isCinema =
        !isBook && isCinemaMedia({id: currentEntry.anilistId, type: currentEntry.mediaType});
      const isManga =
        !isBook &&
        !isCinema &&
        isMangaMedia({type: currentEntry.mediaType, format: currentEntry.format});

      let airedCap = airedCapsRef.current.get(currentEntry.anilistId) ?? null;
      if (
        (!resolvedMediaStatus || (isReleasing && airedCap === null)) &&
        !isBook &&
        !isCinema &&
        currentEntry.anilistId > 0 &&
        currentEntry.anilistId < 40_000_000 &&
        currentEntry.format !== 'MOVIE' &&
        (isReleasing ||
          (currentEntry.totalEpisodes &&
            currentEntry.episodesWatched + 1 >= currentEntry.totalEpisodes))
      ) {
        const liveDetail = await Promise.race([
          fetchMediaDetail(currentEntry.anilistId, isManga ? 'MANGA' : 'ANIME').catch(() => null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800)),
        ]);
        if (liveDetail) {
          if (liveDetail.status) {
            resolvedMediaStatus = liveDetail.status;
            if (liveDetail.status === 'RELEASING') {
              isReleasing = true;
              releasingIdsRef.current.add(currentEntry.anilistId);
            }
          }
          if (
            liveDetail.status === 'RELEASING' &&
            typeof liveDetail.nextAiringEpisode?.episode === 'number' &&
            liveDetail.nextAiringEpisode.episode > 0
          ) {
            airedCap = Math.max(0, liveDetail.nextAiringEpisode.episode - 1);
            recordAiredCap(currentEntry.anilistId, airedCap);
          }
        }
      }

      const baseCap = computeAvailableEpisodeCap({
        mediaType: currentEntry.mediaType,
        format: currentEntry.format,
        totalEpisodes: currentEntry.totalEpisodes,
        mediaStatus: resolvedMediaStatus,
      });
      // Ongoing/RELEASING series are never clamped downward (supports One Piece 1171+ seamlessly)
      const effectiveCap = isReleasing ? null : baseCap;

      const nextCount =
        effectiveCap !== null
          ? Math.min(20000, effectiveCap, currentEntry.episodesWatched + 1)
          : Math.min(20000, currentEntry.episodesWatched + 1);
      if (
        effectiveCap !== null &&
        nextCount === currentEntry.episodesWatched &&
        currentEntry.episodesWatched >= effectiveCap
      ) {
        return;
      }

      const nextTotalEpisodes =
        isReleasing && !isManga && currentEntry.mediaType !== 'BOOK'
          ? computeSyncedEpisodeTotal({
              cachedEpisodes: currentEntry.totalEpisodes,
              nextAiringEpisode: airedCap !== null ? airedCap + 1 : null,
              subEps: nextCount,
              isReleasing,
            })
          : currentEntry.totalEpisodes;

      const nextStatus: WatchStatus = resolveWatchStatusOnProgressChange({
        currentStatus: currentEntry.status,
        mediaStatus: isReleasing ? 'RELEASING' : resolvedMediaStatus,
        nextProgress: nextCount,
        totalUnits: nextTotalEpisodes ?? currentEntry.totalEpisodes,
        format: currentEntry.format,
        mediaType: currentEntry.mediaType,
      });
      // Keep releasing helper in sync if upstream status resolved as ongoing
      if (isOngoingReleaseStatus(resolvedMediaStatus)) {
        releasingIdsRef.current.add(currentEntry.anilistId);
      }

      const watchedSet = new Set(currentEntry.watchedEpisodeNumbers ?? []);
      if (nextCount > 0) watchedSet.add(nextCount);
      const watchedEpisodeNumbers = Array.from(watchedSet)
        .sort((a, b) => a - b)
        .slice(0, 2000);

      const isCinemaMovie = isCinema && currentEntry.format === 'MOVIE';
      const delta = Math.max(0, nextCount - currentEntry.episodesWatched);
      const curSettings = userSettingsRef.current;
      const ledgerEval = evaluateXpLedgerMutation({
        ledger: {
          awardedTitleKeys: curSettings.awardedTitleKeys || [],
          highestRewardedProgress: curSettings.highestRewardedProgress || {},
          completedRewardedKeys: curSettings.completedRewardedKeys || [],
          completionTimestamps: curSettings.completionTimestamps || {},
        },
        title: currentEntry.title,
        mediaType: currentEntry.mediaType,
        anilistId: currentEntry.anilistId,
        isMovieFormat: currentEntry.format === 'MOVIE',
        nextProgress: nextCount,
        prevStatus: currentEntry.status,
        nextStatus,
      });
      const xpDelta = ledgerEval.xpDelta;
      const nextCompletionAwarded =
        Boolean(currentEntry.completionXpAwarded) ||
        ledgerEval.nextLedger.completedRewardedKeys.includes(ledgerEval.titleKey);

      const seasonNumber = inferSeasonNumber(currentEntry.title);
      const ledgerKey = `media_${currentEntry.anilistId}_s${seasonNumber}`;
      const effectiveMediaType: MediaType =
        currentEntry.mediaType || (isBook ? 'BOOK' : isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME');
      const desiredProgressXp = isCinemaMovie
        ? 0
        : nextCount * getXpPerUnit(effectiveMediaType, isCinemaMovie);
      const desiredCompletionXp = nextCompletionAwarded
        ? getCompletionBonusXp(effectiveMediaType, isCinemaMovie)
        : 0;
      const newlyCompleted = nextStatus === 'completed' && currentEntry.status !== 'completed';

      // Optimistic update with snapshot lock guard
      const latestEntry = watchlistRef.current[currentEntry.anilistId] ?? currentEntry;
      const optimisticEntry: WatchlistEntry = {
        ...latestEntry,
        ...(resolvedMediaStatus ? {mediaStatus: resolvedMediaStatus} : {}),
        ...(nextTotalEpisodes !== undefined && nextTotalEpisodes !== null
          ? {totalEpisodes: nextTotalEpisodes}
          : {}),
        episodesWatched: nextCount,
        status: nextStatus,
        watchedEpisodeNumbers,
        ...(nextCompletionAwarded ? {completionXpAwarded: true} : {}),
        updatedAt: Date.now(),
      };
      setOptimisticWatchlistLock(currentEntry.anilistId, optimisticEntry);
      setWatchlist((prev) => {
        const next = {
          ...prev,
          [currentEntry.anilistId]: optimisticEntry,
        };
        watchlistRef.current = next;
        persistWatchlistCache(next, user.uid);
        return next;
      });

      if (!isOnline) {
        enqueueOfflineMutation({
          id: `off_${currentEntry.anilistId}_${Date.now()}`,
          kind: 'upsert',
          anilistId: currentEntry.anilistId,
          anime: {
            id: currentEntry.anilistId,
            idMal: currentEntry.malId ?? null,
            type: currentEntry.mediaType,
            countryOfOrigin: currentEntry.countryOfOrigin,
            title: {english: currentEntry.title, romaji: currentEntry.title, native: null},
            coverImage: {
              large: currentEntry.coverImage ?? null,
              extraLarge: currentEntry.coverImage ?? null,
              color: null,
            },
            bannerImage: null,
            description: null,
            genres: currentEntry.genres ?? [],
            averageScore: null,
            popularity: null,
            format: currentEntry.format,
            episodes:
              isManga || isBook ? null : nextTotalEpisodes ?? currentEntry.totalEpisodes ?? null,
            chapters: isManga || isBook ? currentEntry.totalEpisodes ?? null : null,
            duration: null,
            status: resolvedMediaStatus,
            startDate: null,
            endDate: null,
            season: null,
            seasonYear: null,
            nextAiringEpisode: null,
          },
          patch: {episodesWatched: nextCount, status: nextStatus, watchedEpisodeNumbers},
          previousEntry,
          createdAt: Date.now(),
        });
        return;
      }

      try {
        await setDoc(
          doc(db, 'users', user.uid, 'watchlist', String(currentEntry.anilistId)),
          {
            uid: user.uid,
            anilistId: currentEntry.anilistId,
            title: currentEntry.title.slice(0, 240),
            format: currentEntry.format,
            mediaType: currentEntry.mediaType,
            mustWatch: Boolean(currentEntry.mustWatch),
            ...(resolvedMediaStatus && !currentEntry.mediaStatus
              ? {mediaStatus: resolvedMediaStatus}
              : {}),
            ...(nextTotalEpisodes && nextTotalEpisodes !== currentEntry.totalEpisodes
              ? {totalEpisodes: nextTotalEpisodes}
              : {}),
            episodesWatched: nextCount,
            status: nextStatus,
            watchedEpisodeNumbers,
            ...(nextCompletionAwarded ? {completionXpAwarded: true} : {}),
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        );

        const nextXp = xpDelta !== 0 ? computeNextXpStats(xpDelta) : undefined;
        void persistUserSettings(
          (prev) => {
            const prevProgress = prev.highestRewardedProgress || {};
            const mergedProgress: Record<string, number> = {
              ...prevProgress,
              ...ledgerEval.nextLedger.highestRewardedProgress,
              ...(prevProgress._streak_milestone_xp !== undefined
                ? {
                    _streak_milestone_xp: Math.max(
                      prevProgress._streak_milestone_xp,
                      ledgerEval.nextLedger.highestRewardedProgress._streak_milestone_xp || 0
                    ),
                  }
                : {}),
            };
            const nextLedger: Record<string, XpLedgerEntry> = {
              ...prev.xpLedger,
              [ledgerKey]: {
                key: ledgerKey,
                anilistId: currentEntry.anilistId,
                mediaType: effectiveMediaType,
                seasonNumber,
                progressXp: desiredProgressXp,
                completionXp: desiredCompletionXp,
                updatedAt: Date.now(),
              },
            };
            const nextMonthlyActivity = applyMonthlyActivityDelta(prev.monthlyActivity, {
              episodes: !isManga && !isBook && !isCinemaMovie ? delta : 0,
              chapters: isManga ? delta : 0,
              movies: isCinemaMovie && newlyCompleted ? 1 : 0,
              completedId: newlyCompleted ? currentEntry.anilistId : undefined,
            });
            return {
              ...prev,
              xpLedger: nextLedger,
              monthlyActivity: nextMonthlyActivity,
              awardedTitleKeys: ledgerEval.nextLedger.awardedTitleKeys,
              highestRewardedProgress: mergedProgress,
              completedRewardedKeys: ledgerEval.nextLedger.completedRewardedKeys,
              completionTimestamps: ledgerEval.nextLedger.completionTimestamps,
            };
          },
          user
        );

        const groupRef = doc(db, 'groupWatchlist', `${user.uid}_${currentEntry.anilistId}`);
        await setDoc(
          groupRef,
          {
            uid: user.uid,
            userName: currentUserProfile.displayName.slice(0, 80),
            anilistId: currentEntry.anilistId,
            title: currentEntry.title.slice(0, 240),
            format: currentEntry.format,
            mediaType: currentEntry.mediaType,
            mustWatch: Boolean(currentEntry.mustWatch),
            visibility: 'friends' as const,
            episodesWatched: nextCount,
            status: nextStatus,
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        ).catch(() => undefined);
        void syncFriendProfileStats(
          user,
          Object.values({...watchlistRef.current, [currentEntry.anilistId]: optimisticEntry}),
          nextXp
        );
        const toastMsg =
          newlyCompleted || isCinemaMovie
            ? `Completed ${currentEntry.title}!`
            : isBook
            ? `${currentEntry.title} · Pg ${nextCount}`
            : isManga
            ? `${currentEntry.title} · Ch ${nextCount}`
            : `${currentEntry.title} · Ep ${nextCount}`;
        const undoTargetId = currentEntry.anilistId;
        const undoUid = user.uid;
        const undoSnapshot: WatchlistEntry = {
          ...previousEntry,
          episodesWatched: previousEntry.episodesWatched,
          status: previousEntry.status,
          watchedEpisodeNumbers: toSafeArray<number>(previousEntry.watchedEpisodeNumbers),
          updatedAt: Date.now(),
        };
        if (newlyCompleted || isCinemaMovie) {
          triggerHaptic(HAPTIC_COMPLETE_PATTERN, preferencesRef.current.hapticsEnabled !== false);
        }
        showToast(toastMsg, newlyCompleted ? 'success' : 'info', {
          durationMs: 4000,
          action: {
            label: 'Undo',
            onClick: () => {
              setOptimisticWatchlistLock(undoTargetId, undoSnapshot);
              setWatchlist((prev) => {
                const next = {...prev, [undoTargetId]: undoSnapshot};
                watchlistRef.current = next;
                persistWatchlistCache(next, undoUid);
                return next;
              });
              void setDoc(
                doc(db, 'users', undoUid, 'watchlist', String(undoTargetId)),
                {
                  episodesWatched: undoSnapshot.episodesWatched,
                  status: undoSnapshot.status,
                  watchedEpisodeNumbers: undoSnapshot.watchedEpisodeNumbers ?? [],
                  updatedAt: serverTimestamp(),
                },
                {merge: true}
              ).catch(() => undefined);
            },
          },
        });
        if (delta > 0 || nextStatus !== currentEntry.status) {
          const actId = makeReverseChronoId('act', user.uid);
          const autoActionType: ActivityItem['actionType'] =
            nextStatus === 'completed' && currentEntry.status !== 'completed'
              ? 'completed'
              : currentEntry.episodesWatched === 0
              ? 'started'
              : 'updated';
          const autoNote = isBook
            ? `Read Page ${nextCount}`
            : isManga
            ? `Read Ch ${nextCount}`
            : isCinemaMovie
            ? ''
            : `Watched Ep ${nextCount}`;
          const userPhoto = sanitizeAvatarString(currentUserProfile.photoURL);
          void setDoc(doc(db, 'activity', actId), {
            uid: user.uid,
            userName: currentUserProfile.displayName.slice(0, 80),
            ...(userPhoto ? {userPhoto} : {}),
            anilistId: currentEntry.anilistId,
            animeTitle: currentEntry.title.slice(0, 240),
            ...(currentEntry.coverImage
              ? {coverImage: currentEntry.coverImage.slice(0, 500)}
              : {}),
            actionType: autoActionType,
            ...(currentEntry.rating
              ? {rating: Math.min(10, Math.max(1, Math.round(currentEntry.rating)))}
              : {}),
            mustWatch: Boolean(currentEntry.mustWatch),
            ...(autoNote ? {note: autoNote.slice(0, 400)} : {}),
            visibility: 'friends',
            createdAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      } catch (err) {
        if (isTransientSyncError(err)) {
          enqueueOfflineMutation({
            id: `off_${currentEntry.anilistId}_${Date.now()}`,
            kind: 'upsert',
            anilistId: currentEntry.anilistId,
            anime: {
              id: currentEntry.anilistId,
              idMal: currentEntry.malId ?? null,
              type: currentEntry.mediaType,
              countryOfOrigin: currentEntry.countryOfOrigin,
              title: {english: currentEntry.title, romaji: currentEntry.title, native: null},
              coverImage: {
                large: currentEntry.coverImage ?? null,
                extraLarge: currentEntry.coverImage ?? null,
                color: null,
              },
              bannerImage: null,
              description: null,
              genres: currentEntry.genres ?? [],
              averageScore: null,
              popularity: null,
              format: currentEntry.format,
              episodes:
                isManga || isBook ? null : nextTotalEpisodes ?? currentEntry.totalEpisodes ?? null,
              chapters: isManga || isBook ? currentEntry.totalEpisodes ?? null : null,
              duration: null,
              status: resolvedMediaStatus,
              startDate: null,
              endDate: null,
              season: null,
              seasonYear: null,
              nextAiringEpisode: null,
            },
            patch: {episodesWatched: nextCount, status: nextStatus, watchedEpisodeNumbers},
            previousEntry,
            createdAt: Date.now(),
          });
          return;
        }
        optimisticLocksRef.current.delete(currentEntry.anilistId);
        setWatchlist((prev) => {
          const rolledBack = {...prev, [currentEntry.anilistId]: previousEntry};
          watchlistRef.current = rolledBack;
          persistWatchlistCache(rolledBack, user.uid);
          return rolledBack;
        });
        userSettingsRef.current = prevSettings;
        setUserSettings(prevSettings);
        xpStatsRef.current = prevLocalXp;
        localXpStatsRef.current = prevLocalXp;
        setLocalXpStats(prevLocalXp);
        console.error('Increment progress failed:', err);
        showToast(
          formatFirestoreErrorMessage(
            err,
            'Could not update progress right now. Please try again.'
          ),
          'error'
        );
      }
    },
    [
      user,
      isBanned,
      isOnline,
      currentUserProfile.displayName,
      currentUserProfile.photoURL,
      requestSignIn,
      computeNextXpStats,
      persistUserSettings,
      enqueueOfflineMutation,
      setOptimisticWatchlistLock,
      syncFriendProfileStats,
      recordAiredCap,
      showToast,
    ]
  );

  const trackMangaChapterCompletion = useCallback(
    async (
      anime: AnimeMedia,
      chapterNumber: number
    ): Promise<{xpEarned: number; completedSeries: boolean}> => {
      if (!user || isBanned) return {xpEarned: 0, completedSeries: false};
      const chNum = Math.max(1, Math.round(chapterNumber));
      const existing =
        findWatchlistEntryForMedia(watchlistRef.current, anime) ??
        findWatchlistEntryForMedia(watchlist, anime);
      const prevWatched = existing?.episodesWatched ?? 0;

      // Only increment forward if untracked or reading a higher chapter
      if (existing && chNum <= prevWatched && existing.status !== 'watch_later') {
        return {xpEarned: 0, completedSeries: false};
      }

      const totalChapters = anime.chapters ?? existing?.totalEpisodes ?? null;
      const isReleasing = anime.status === 'RELEASING' || releasingIdsRef.current.has(anime.id);
      const completedSeries =
        !isReleasing && Boolean(totalChapters && totalChapters > 0 && chNum >= totalChapters);
      const nextStatus: WatchStatus = completedSeries ? 'completed' : 'watching';
      const nextEps = Math.max(prevWatched, chNum);

      const watchedSet = new Set(existing?.watchedEpisodeNumbers ?? []);
      watchedSet.add(chNum);
      const watchedEpisodeNumbers = Array.from(watchedSet)
        .sort((a, b) => a - b)
        .slice(0, 2000);

      const deltaCh = Math.max(0, nextEps - prevWatched);
      const completionXp = completedSeries && !existing?.completionXpAwarded ? 100 : 0;
      const xpEarned = deltaCh * 20 + completionXp;

      await upsertWatchlist(
        anime,
        {
          status: nextStatus,
          episodesWatched: nextEps,
          watchedEpisodeNumbers,
        },
        false
      );

      return {xpEarned, completedSeries};
    },
    [user, isBanned, watchlist, upsertWatchlist]
  );

  // Apply pending +1 Ep increments triggered from the native Android Widget
  const syncingWidgetIncRef = useRef(false);
  const hasWatchlistEntries = Object.keys(watchlist).length > 0;
  const syncPendingWidgetUpdates = useCallback(async () => {
    if (!authReady || !user || isBanned || syncingWidgetIncRef.current) return;
    syncingWidgetIncRef.current = true;
    try {
      const pending = await readPendingWidgetIncrements();
      const entries = Object.entries(pending);
      if (entries.length === 0) return;

      const succeededCounts: Record<number, number> = {};
      for (const [idStr, delta] of entries) {
        const id = Number(idStr);
        if (!watchlistRef.current[id]) continue;
        const count = Math.min(10, Math.max(0, Math.floor(delta)));
        let completedForEntry = 0;
        try {
          for (let i = 0; i < count; i += 1) {
            const latest = watchlistRef.current[id];
            if (!latest) break;
            await incrementEpisode(latest);
            completedForEntry += 1;
          }
        } catch {
          // Leave unpersisted increments queued so they retry on next sync
        }
        if (completedForEntry > 0) {
          succeededCounts[id] = completedForEntry;
        }
      }
      if (Object.keys(succeededCounts).length > 0) {
        await clearPendingWidgetIncrements(succeededCounts);
      }
    } finally {
      syncingWidgetIncRef.current = false;
    }
  }, [authReady, user, isBanned, incrementEpisode]);

  useEffect(() => {
    if (!authReady || !user || !hasWatchlistEntries || typeof window === 'undefined') return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: {timeout: number}) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => {
        void syncPendingWidgetUpdates();
      }, {timeout: 2200});
      return () => {
        win.cancelIdleCallback?.(idleId);
      };
    }
    const timer = globalThis.setTimeout(() => {
      void syncPendingWidgetUpdates();
    }, 900);
    return () => globalThis.clearTimeout(timer);
  }, [authReady, user, hasWatchlistEntries, syncPendingWidgetUpdates]);

  const toggleEpisodeNumber = useCallback(
    async (anime: AnimeMedia, episodeNumber: number) => {
      if (!user) {
        requestSignIn('Sign in to check off watched episodes.');
        return;
      }
      const existing =
        findWatchlistEntryForMedia(watchlistRef.current, anime) ??
        findWatchlistEntryForMedia(watchlist, anime);
      const currentNums = new Set(existing?.watchedEpisodeNumbers ?? []);
      if (currentNums.has(episodeNumber)) {
        currentNums.delete(episodeNumber);
      } else {
        currentNums.add(episodeNumber);
      }
      const sorted = Array.from(currentNums)
        .sort((a, b) => a - b)
        .slice(0, 2000);
      const total = anime.episodes ?? existing?.totalEpisodes ?? null;
      const nextEps = sorted.length;
      const isReleasing = anime.status === 'RELEASING' || releasingIdsRef.current.has(anime.id);
      const nextStatus: WatchStatus =
        !isReleasing && total && nextEps >= total
          ? 'completed'
          : existing?.status === 'watch_later' && nextEps > 0
          ? 'watching'
          : existing?.status ?? 'watching';

      await upsertWatchlist(anime, {
        episodesWatched: nextEps,
        watchedEpisodeNumbers: sorted,
        status: nextStatus,
      });
    },
    [user, watchlist, requestSignIn, upsertWatchlist]
  );

  const removeFromWatchlist = useCallback(
    async (anilistId: number): Promise<WatchlistEntry | null> => {
      if (!user || isBanned) return null;
      const removedEntry = watchlist[anilistId] ?? null;

      // High-Water Mark Anti-Exploit: deleting a title never claws back XP or wipes rewarded progress keys
      setOptimisticWatchlistLock(anilistId, null);
      const nextWatchlistMap = {...watchlistRef.current};
      delete nextWatchlistMap[anilistId];
      watchlistRef.current = nextWatchlistMap;
      setWatchlist(nextWatchlistMap);
      persistWatchlistCache(nextWatchlistMap, user.uid);

      if (!isOnline) {
        enqueueOfflineMutation({
          id: `off_rm_${anilistId}_${Date.now()}`,
          kind: 'remove',
          anilistId,
          createdAt: Date.now(),
        });
        return removedEntry;
      }

      try {
        await deleteDoc(doc(db, 'users', user.uid, 'watchlist', String(anilistId)));
        await deleteDoc(doc(db, 'groupWatchlist', `${user.uid}_${anilistId}`)).catch(() => undefined);
        void syncFriendProfileStats(user, Object.values(nextWatchlistMap)).catch(() => undefined);
      } catch (err) {
        // Roll back removal on error
        optimisticLocksRef.current.delete(anilistId);
        if (removedEntry) {
          setWatchlist((prev) => {
            const restored = {...prev, [anilistId]: removedEntry};
            watchlistRef.current = restored;
            persistWatchlistCache(restored, user.uid);
            return restored;
          });
        }
        console.error('Watchlist delete failed:', err);
        showToast(
          formatFirestoreErrorMessage(err, 'Could not remove title right now. Please try again.'),
          'error'
        );
        return null;
      }
      return removedEntry;
    },
    [
      user,
      isBanned,
      watchlist,
      isOnline,
      enqueueOfflineMutation,
      setOptimisticWatchlistLock,
      syncFriendProfileStats,
      showToast,
    ]
  );

  const restoreWatchlistEntry = useCallback(
    async (entry: WatchlistEntry) => {
      const isManga = entry.mediaType === 'MANGA' || entry.format === 'MANGA';
      const restoredAnime: AnimeMedia = {
        id: entry.anilistId,
        idMal: entry.malId ?? null,
        type: entry.mediaType,
        countryOfOrigin: entry.countryOfOrigin,
        title: {english: entry.title, romaji: entry.title, native: null},
        coverImage: {
          large: entry.coverImage ?? null,
          extraLarge: entry.coverImage ?? null,
          color: null,
        },
        bannerImage: null,
        description: null,
        genres: entry.genres ?? [],
        averageScore: null,
        popularity: null,
        format: entry.format,
        episodes: isManga ? null : entry.totalEpisodes ?? null,
        chapters: isManga ? entry.totalEpisodes ?? null : null,
        duration: entry.runtimeMinutes ?? null,
        status: entry.mediaStatus ?? null,
        startDate: null,
        endDate: null,
        season: null,
        seasonYear: null,
        nextAiringEpisode: null,
        tmdbId: entry.tmdbId ?? null,
        imdbId: entry.imdbId ?? null,
        imdbRating: entry.imdbRating ?? null,
        seasonsCount: entry.seasonsCount ?? null,
        runtimeMinutes: entry.runtimeMinutes ?? null,
      };
      await upsertWatchlist(
        restoredAnime,
        {
          status: entry.status,
          episodesWatched: entry.episodesWatched,
          watchedEpisodeNumbers: entry.watchedEpisodeNumbers,
          rating: entry.rating ?? null,
          mustWatch: entry.mustWatch,
          customTags: entry.customTags,
          lastUsedSiteName: entry.lastUsedSiteName,
          lastUsedSiteUrl: entry.lastUsedSiteUrl,
          notes: entry.notes,
          episodeJournal: entry.episodeJournal,
        },
        false
      );
    },
    [upsertWatchlist]
  );

  const mergeWatchlistDuplicates = useCallback(async (): Promise<number> => {
    if (!user || isBanned) return 0;
    const currentEntries = Object.values(watchlistRef.current);
    const groups = findWatchlistDuplicateGroups(currentEntries);
    if (groups.length === 0) return 0;

    const nextMap: Record<number, WatchlistEntry> = {...watchlistRef.current};
    const mergedResults = groups.map((grp) => mergeDuplicateWatchlistGroup(grp));

    for (const {keeper, duplicateIds} of mergedResults) {
      nextMap[keeper.anilistId] = {...keeper, updatedAt: Date.now()};
      setOptimisticWatchlistLock(keeper.anilistId, nextMap[keeper.anilistId]);
      for (const dupId of duplicateIds) {
        delete nextMap[dupId];
        setOptimisticWatchlistLock(dupId, null);
      }
    }

    watchlistRef.current = nextMap;
    setWatchlist(nextMap);
    persistWatchlistCache(nextMap, user.uid);

    if (isOnline) {
      try {
        type MergeBatchOp =
          | {type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown>}
          | {type: 'delete'; ref: ReturnType<typeof doc>};
        const ops: MergeBatchOp[] = [];
        const userName = currentUserProfile.displayName.slice(0, 80);
        for (const {keeper, duplicateIds} of mergedResults) {
          ops.push({
            type: 'set',
            ref: doc(db, 'users', user.uid, 'watchlist', String(keeper.anilistId)),
            data: {
              uid: user.uid,
              anilistId: keeper.anilistId,
              ...(keeper.malId ? {malId: keeper.malId} : {}),
              ...(keeper.tmdbId ? {tmdbId: Math.round(keeper.tmdbId)} : {}),
              ...(keeper.imdbId ? {imdbId: String(keeper.imdbId).slice(0, 24)} : {}),
              ...(typeof keeper.imdbRating === 'number'
                ? {imdbRating: Math.round(keeper.imdbRating * 10) / 10}
                : {}),
              ...(typeof keeper.seasonsCount === 'number'
                ? {seasonsCount: Math.min(200, Math.round(keeper.seasonsCount))}
                : {}),
              ...(typeof keeper.runtimeMinutes === 'number'
                ? {runtimeMinutes: Math.min(2000, Math.round(keeper.runtimeMinutes))}
                : {}),
              title: keeper.title.slice(0, 240),
              ...(keeper.normalizedKey ? {normalizedKey: keeper.normalizedKey.slice(0, 240)} : {}),
              ...(keeper.coverImage ? {coverImage: keeper.coverImage.slice(0, 500)} : {}),
              format: keeper.format,
              mediaType: keeper.mediaType,
              ...(keeper.mediaStatus ? {mediaStatus: keeper.mediaStatus} : {}),
              ...(keeper.countryOfOrigin ? {countryOfOrigin: keeper.countryOfOrigin} : {}),
              ...(keeper.totalEpisodes !== undefined && keeper.totalEpisodes !== null
                ? {totalEpisodes: keeper.totalEpisodes}
                : {}),
              status: keeper.status,
              episodesWatched: keeper.episodesWatched,
              watchedEpisodeNumbers: (keeper.watchedEpisodeNumbers ?? []).slice(0, 2000),
              ...(keeper.rating ? {rating: Math.min(10, Math.max(1, Math.round(keeper.rating)))} : {}),
              mustWatch: Boolean(keeper.mustWatch),
              ...(keeper.completionXpAwarded ? {completionXpAwarded: true} : {}),
              genres: (keeper.genres ?? []).slice(0, 10),
              customTags: (keeper.customTags ?? []).slice(0, 15),
              ...(keeper.lastUsedSiteName ? {lastUsedSiteName: keeper.lastUsedSiteName} : {}),
              ...(keeper.lastUsedSiteUrl ? {lastUsedSiteUrl: keeper.lastUsedSiteUrl} : {}),
              ...(keeper.notes ? {notes: keeper.notes.slice(0, 500)} : {}),
              ...(keeper.episodeJournal && keeper.episodeJournal.length > 0
                ? {episodeJournal: keeper.episodeJournal.slice(0, 100)}
                : {}),
              updatedAt: serverTimestamp(),
            },
          });
          ops.push({
            type: 'set',
            ref: doc(db, 'groupWatchlist', `${user.uid}_${keeper.anilistId}`),
            data: {
              uid: user.uid,
              userName,
              anilistId: keeper.anilistId,
              title: keeper.title.slice(0, 240),
              ...(keeper.coverImage ? {coverImage: keeper.coverImage.slice(0, 500)} : {}),
              format: keeper.format,
              mediaType: keeper.mediaType,
              status: keeper.status,
              episodesWatched: keeper.episodesWatched,
              mustWatch: Boolean(keeper.mustWatch),
              genres: (keeper.genres ?? []).slice(0, 10),
              visibility: 'friends' as const,
              updatedAt: serverTimestamp(),
            },
          });
          for (const dupId of duplicateIds) {
            ops.push({type: 'delete', ref: doc(db, 'users', user.uid, 'watchlist', String(dupId))});
            ops.push({type: 'delete', ref: doc(db, 'groupWatchlist', `${user.uid}_${dupId}`)});
          }
        }
        for (let i = 0; i < ops.length; i += 400) {
          const batch = writeBatch(db);
          for (const op of ops.slice(i, i + 400)) {
            if (op.type === 'set') {
              batch.set(op.ref, op.data, {merge: true});
            } else {
              batch.delete(op.ref);
            }
          }
          await batch.commit();
        }
        void syncFriendProfileStats(user, Object.values(nextMap)).catch(() => undefined);
      } catch (err) {
        console.error('Duplicate merge Firestore error:', err);
      }
    }
    showToast(`Merged ${groups.length} duplicate ${groups.length === 1 ? 'title' : 'titles'}.`, 'success');
    return groups.length;
  }, [user, isBanned, isOnline, currentUserProfile.displayName, setOptimisticWatchlistLock, syncFriendProfileStats, showToast]);

  const saveEpisodeJournal = useCallback(
    async (anime: AnimeMedia, entries: EpisodeJournalEntry[]): Promise<boolean> => {
      const sanitized = mergeEpisodeJournals([entries]);
      return upsertWatchlist(anime, {episodeJournal: sanitized}, false);
    },
    [upsertWatchlist]
  );

  const refreshWatchlistMetadata = useCallback(
    async (anilistId: number, freshMedia: AnimeMedia): Promise<boolean> => {
      if (!user || isBanned) return false;
      const existing = watchlistRef.current[anilistId];
      if (!existing) {
        return false;
      }

      const isBook = isBookMedia(freshMedia);
      const isCinema = !isBook && isCinemaMedia(freshMedia);
      const isManga = !isBook && !isCinema && isMangaMedia(freshMedia);
      const mediaType: MediaType = isBook ? 'BOOK' : isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME';
      const format = sanitizeFormat(freshMedia.format, mediaType);
      const title = getPreferredTitle(freshMedia.title).slice(0, 240) || existing.title;
      const normalizedKey = normalizeWatchlistDedupeKey(title, format, mediaType).slice(0, 240);
      const coverImage = (
        freshMedia.coverImage?.extraLarge ||
        freshMedia.coverImage?.large ||
        existing.coverImage ||
        ''
      ).slice(0, 500);
      const origin = sanitizeOrigin(freshMedia.countryOfOrigin) ?? existing.countryOfOrigin;
      const resolvedMediaStatus = freshMedia.status ?? existing.mediaStatus ?? null;
      const resolvedSeasonYear = extractEntrySeasonYear(freshMedia) ?? existing.seasonYear ?? null;
      const rawTotal =
        (isBook || isManga ? freshMedia.chapters : freshMedia.episodes) ??
        existing.totalEpisodes ??
        null;
      const totalEpisodes =
        typeof rawTotal === 'number' && Number.isFinite(rawTotal) && rawTotal >= 0
          ? Math.min(20000, Math.round(rawTotal))
          : existing.totalEpisodes ?? null;
      const genres = toSafeArray<string>(
        freshMedia.genres?.length ? freshMedia.genres : existing.genres
      )
        .slice(0, 10)
        .map((g) => g.slice(0, 40));

      // Strictly catalog-only fields — NEVER overwrite or clamp user-owned tracking data.
      const catalogFields: Partial<WatchlistEntry> = {
        ...(freshMedia.idMal ? {malId: freshMedia.idMal} : existing.malId ? {malId: existing.malId} : {}),
        ...(freshMedia.tmdbId ?? existing.tmdbId ? {tmdbId: Math.round((freshMedia.tmdbId ?? existing.tmdbId) as number)} : {}),
        ...(freshMedia.imdbId ?? existing.imdbId ? {imdbId: String(freshMedia.imdbId ?? existing.imdbId).slice(0, 24)} : {}),
        ...(typeof (freshMedia.imdbRating ?? existing.imdbRating) === 'number'
          ? {imdbRating: Math.round(((freshMedia.imdbRating ?? existing.imdbRating) as number) * 10) / 10}
          : {}),
        ...(typeof (freshMedia.seasonsCount ?? existing.seasonsCount) === 'number'
          ? {seasonsCount: Math.min(200, Math.round((freshMedia.seasonsCount ?? existing.seasonsCount) as number))}
          : {}),
        ...(typeof (freshMedia.runtimeMinutes ?? freshMedia.duration ?? existing.runtimeMinutes) === 'number'
          ? {runtimeMinutes: Math.min(2000, Math.round((freshMedia.runtimeMinutes ?? freshMedia.duration ?? existing.runtimeMinutes) as number))}
          : {}),
        title,
        ...(normalizedKey ? {normalizedKey} : {}),
        ...(coverImage ? {coverImage} : {}),
        format,
        mediaType,
        ...(resolvedMediaStatus ? {mediaStatus: resolvedMediaStatus} : {}),
        ...(resolvedSeasonYear ? {seasonYear: resolvedSeasonYear} : {}),
        ...(origin ? {countryOfOrigin: origin} : {}),
        ...(totalEpisodes !== null ? {totalEpisodes} : {}),
        genres,
      };

      const targetId = freshMedia.id || anilistId;
      const mergedEntry: WatchlistEntry = {
        ...existing,
        ...catalogFields,
        uid: existing.uid || user.uid,
        anilistId: targetId,
      };

      setOptimisticWatchlistLock(targetId, mergedEntry);
      setWatchlist((prev) => {
        const next = {...prev, [targetId]: mergedEntry};
        if (targetId !== anilistId) {
          delete next[anilistId];
        }
        watchlistRef.current = next;
        persistWatchlistCache(next, user.uid);
        return next;
      });

      if (!isOnline) {
        return true;
      }

      try {
        if (targetId === anilistId) {
          const ref = doc(db, 'users', user.uid, 'watchlist', String(anilistId));
          await setDoc(ref, catalogFields, {merge: true});
          return true;
        }
        const newRef = doc(db, 'users', user.uid, 'watchlist', String(targetId));
        await setDoc(newRef, mergedEntry, {merge: true});
        const oldRef = doc(db, 'users', user.uid, 'watchlist', String(anilistId));
        await deleteDoc(oldRef);
        return true;
      } catch {
        return false;
      }
    },
    [user, isBanned, isOnline, setOptimisticWatchlistLock]
  );

  const saveCinemaApiKeys = useCallback(
    async (keys: {tmdbKey: string; omdbKey: string}) => {
      await persistUserSettings((prev) => ({
        ...prev,
        optionalTmdbKey: keys.tmdbKey.trim().slice(0, 256),
        optionalOmdbKey: keys.omdbKey.trim().slice(0, 128),
      }));
    },
    [persistUserSettings]
  );

  const addExtensionRepo = useCallback(
    async (rawUrl: string, rawName?: string) => {
      const url = normalizeExtensionRepoUrl(rawUrl);
      if (!url || !url.startsWith('https://')) {
        throw new Error('Repository URL must start with https:// and point to index.min.json.');
      }
      if (userSettingsRef.current.extensionRepos.some((r) => r.url === url)) return;
      const derivedName = (rawName || '').trim() || deriveExtensionRepoName(url);
      await persistUserSettings((prev) => {
        if (prev.extensionRepos.some((r) => r.url === url)) return prev;
        return {
          ...prev,
          extensionRepos: [
            ...prev.extensionRepos,
            {id: `repo-${Date.now().toString(36)}`, name: derivedName.slice(0, 60), url},
          ].slice(0, 25),
        };
      });
    },
    [persistUserSettings]
  );

  const removeExtensionRepo = useCallback(
    async (id: string) => {
      await persistUserSettings((prev) => ({
        ...prev,
        extensionRepos: prev.extensionRepos.filter((r) => r.isDefault || r.id !== id),
      }));
    },
    [persistUserSettings]
  );

  const installUserExtension = useCallback(
    async (pkgName: string, repoUrl?: string, apkUrl?: string): Promise<boolean> => {
      try {
        await installSuwayomiExtension(pkgName, repoUrl, undefined, apkUrl);
      } catch {
        // Non-fatal: allow local offline installation tracking when cloud reader is sleeping
      }
      await persistUserSettings((prev) => ({
        ...prev,
        installedExtPkgs: Array.from(new Set([...prev.installedExtPkgs, pkgName])).slice(0, 200),
      }));
      return true;
    },
    [persistUserSettings]
  );

  const uninstallUserExtension = useCallback(
    async (pkgName: string): Promise<boolean> => {
      try {
        await uninstallSuwayomiExtension(pkgName);
      } catch {
        // Non-fatal: allow local offline uninstall tracking when cloud reader is sleeping
      }
      await persistUserSettings((prev) => ({
        ...prev,
        installedExtPkgs: prev.installedExtPkgs.filter((p) => p !== pkgName),
      }));
      return true;
    },
    [persistUserSettings]
  );

  const toggleHiddenStreamSite = useCallback(
    async (siteName: string) => {
      const clean = siteName.trim();
      if (!clean) return;
      await persistUserSettings((prev) => {
        const exists = prev.hiddenStreamSites.includes(clean);
        const nextSites = exists
          ? prev.hiddenStreamSites.filter((s) => s !== clean)
          : [...prev.hiddenStreamSites, clean].slice(0, 50);
        return {...prev, hiddenStreamSites: nextSites};
      });
    },
    [persistUserSettings]
  );

  const completeOnboarding = useCallback(async () => {
    if (user?.uid) {
      try {
        localStorage.setItem(scopedStorageKey(LOCAL_ONBOARDING_KEY, user.uid), 'true');
      } catch {
        // ignore
      }
      void setDoc(
        doc(db, 'users', user.uid),
        {
          uid: user.uid,
          hasCompletedOnboarding: true,
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      ).catch(() => undefined);
    }
    await persistUserSettings((prev) => ({...prev, onboardingDone: true}));
  }, [user?.uid, persistUserSettings]);

  const redeemReferralCode = useCallback(
    async (rawCode: string): Promise<{referrerName: string}> => {
      if (!user) {
        requestSignIn('Sign in to redeem a friend referral code and claim +100 XP.');
        throw new Error('Sign in required to redeem a referral code.');
      }
      if (isBanned) {
        throw new Error('Account access is restricted.');
      }
      const cleanCode = rawCode.trim().toUpperCase();
      if (cleanCode.length < 4 || cleanCode.length > 20) {
        throw new Error('Enter a valid referral code (e.g. RYX-XXXX).');
      }
      if (redeemedReferralCode || myReferralRecord) {
        throw new Error('You have already redeemed a referral code.');
      }
      if (cleanCode === friendCode.trim().toUpperCase()) {
        throw new Error('You cannot redeem your own referral code.');
      }

      const ownRefSnap = await getDoc(doc(db, 'referrals', user.uid)).catch(() => null);
      if (ownRefSnap?.exists()) {
        throw new Error('You have already redeemed a referral code.');
      }

      let referrer: FriendProfile | undefined = friendProfiles.find(
        (f) =>
          (f.friendCode || '').trim().toUpperCase() === cleanCode &&
          !deletedUids.includes(f.uid)
      );
      if (!referrer) {
        const snap = await getDocs(
          query(
            collection(db, 'friendProfiles'),
            where('friendCode', '==', cleanCode),
            where('visibility', '==', 'friends'),
            limit(1)
          )
        );
        if (!snap.empty) {
          const d = snap.docs[0];
          const data = d.data() as FriendProfile;
          if (!deletedUids.includes(d.id)) {
            referrer = {...data, uid: d.id};
          }
        }
      }

      if (!referrer) {
        throw new Error('Referral code not found. Double-check your friend’s Friend ID.');
      }
      if (referrer.uid === user.uid) {
        throw new Error('You cannot redeem your own referral code.');
      }

      const inviteeName = (currentUserProfile.displayName || 'Ryuxy Member').trim().slice(0, 80) || 'Ryuxy Member';
      const batch = writeBatch(db);
      const referralRef = doc(db, 'referrals', user.uid);
      const referrerProfileRef = doc(db, 'friendProfiles', referrer.uid);
      const inviteeUserRef = doc(db, 'users', user.uid);

      batch.set(referralRef, {
        id: user.uid,
        inviteeUid: user.uid,
        inviteeName,
        referrerUid: referrer.uid,
        referralCodeUsed: cleanCode,
        referrerBonusXp: XP_REFERRAL_REFERRER,
        inviteeBonusXp: XP_REFERRAL_INVITEE,
        notifiedReferrer: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(referrerProfileRef, {
        lifetimeXP: increment(XP_REFERRAL_REFERRER),
        referralCount: increment(1),
        referralXpEarned: increment(XP_REFERRAL_REFERRER),
        updatedAt: serverTimestamp(),
      });
      batch.set(
        inviteeUserRef,
        {
          uid: user.uid,
          displayName: inviteeName,
          redeemedReferralCode: cleanCode,
          referredByUid: referrer.uid,
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      );

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `referrals/${user.uid}`);
        throw new Error(formatFirestoreErrorMessage(err, 'Could not apply referral code.'));
      }

      const nextXp = computeNextXpStats(XP_REFERRAL_INVITEE);
      setMyReferralRecord({
        id: user.uid,
        inviteeUid: user.uid,
        inviteeName,
        referrerUid: referrer.uid,
        referralCodeUsed: cleanCode,
        referrerBonusXp: XP_REFERRAL_REFERRER,
        inviteeBonusXp: XP_REFERRAL_INVITEE,
        notifiedReferrer: false,
      });
      setUserPrivateDoc((prev) => ({
        ...(prev || {}),
        redeemedReferralCode: cleanCode,
        referredByUid: referrer.uid,
      }));
      void syncFriendProfileStats(user, Object.values(watchlistRef.current), nextXp).catch(
        () => undefined
      );
      void refreshReferrals();
      showToast(
        `Referral applied! +${XP_REFERRAL_INVITEE} XP welcome bonus unlocked (${referrer.displayName || 'Friend'} earned +${XP_REFERRAL_REFERRER} XP).`,
        'success'
      );
      return {referrerName: referrer.displayName || 'Your friend'};
    },
    [
      user,
      isBanned,
      redeemedReferralCode,
      myReferralRecord,
      friendCode,
      friendProfiles,
      deletedUids,
      currentUserProfile.displayName,
      requestSignIn,
      computeNextXpStats,
      syncFriendProfileStats,
      refreshReferrals,
      showToast,
    ]
  );

  const myFriendUids = useMemo(() => {
    if (!activeUid) return [];
    const set = new Set<string>();
    for (const f of friendships) {
      for (const id of f.uids) {
        if (id !== activeUid) set.add(id);
      }
    }
    return Array.from(set);
  }, [activeUid, friendships]);

  const incomingFriendRequests = useMemo(
    () => (user ? friendRequests.filter((r) => r.toUid === user.uid && r.status === 'pending') : []),
    [user, friendRequests]
  );

  const outgoingFriendRequests = useMemo(
    () => (user ? friendRequests.filter((r) => r.fromUid === user.uid && r.status === 'pending') : []),
    [user, friendRequests]
  );

  const sendFriendRequest = useCallback(
    async (target: FriendProfile) => {
      if (!user) {
        requestSignIn('Sign in to add friends on Ryuxy.');
        return;
      }
      if (isBanned || target.uid === user.uid) return;
      if (myFriendUids.includes(target.uid)) return;
      const reqId = `fr_${user.uid.slice(0, 12)}_${target.uid.slice(0, 12)}`;
      const myPhoto = sanitizeAvatarString(currentUserProfile.photoURL);
      const theirPhoto = sanitizeAvatarString(target.photoURL);
      await setDoc(doc(db, 'friend_requests', reqId), {
        id: reqId,
        fromUid: user.uid,
        fromName: currentUserProfile.displayName.slice(0, 80),
        ...(currentUserProfile.username ? {fromUsername: currentUserProfile.username.slice(0, 32)} : {}),
        ...(myPhoto ? {fromPhoto: myPhoto} : {}),
        toUid: target.uid,
        toName: (target.displayName || 'Ryuxy Member').slice(0, 80),
        ...(target.username ? {toUsername: target.username.slice(0, 32)} : {}),
        ...(theirPhoto ? {toPhoto: theirPhoto} : {}),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    },
    [user, isBanned, myFriendUids, currentUserProfile, requestSignIn]
  );

  const acceptFriendRequest = useCallback(
    async (req: FriendRequestRecord) => {
      if (!user || isBanned || req.toUid !== user.uid) return;
      const pair = [req.fromUid, req.toUid].sort();
      const friendshipId = `${pair[0]}_${pair[1]}`;
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'friend_requests', req.id),
        {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      );
      batch.set(doc(db, 'friendships', friendshipId), {
        id: friendshipId,
        uids: pair,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setFriendships((prev) => {
        if (prev.some((f) => f.id === friendshipId)) return prev;
        const next = [...prev, {id: friendshipId, uids: pair}];
        persistFriendshipsCache(next, user.uid);
        return next;
      });
    },
    [user, isBanned]
  );

  const cancelFriendRequest = useCallback(
    async (reqId: string) => {
      if (!user || isBanned || !reqId) return;
      const target = friendRequests.find((r) => r.id === reqId);
      setFriendRequests((prev) => prev.filter((r) => r.id !== reqId));
      try {
        await deleteDoc(doc(db, 'friend_requests', reqId));
      } catch (err) {
        if (target) {
          setFriendRequests((prev) => (prev.some((r) => r.id === target.id) ? prev : [...prev, target]));
        }
        throw new Error(formatAuthErrorMessage(err, 'Could not cancel this friend request right now.'));
      }
    },
    [user, isBanned, friendRequests]
  );

  const declineFriendRequest = useCallback(
    async (reqId: string) => {
      if (!user || isBanned) return;
      const target = friendRequests.find((r) => r.id === reqId);
      if (target && target.fromUid === user.uid) {
        await cancelFriendRequest(reqId);
        return;
      }
      await setDoc(
        doc(db, 'friend_requests', reqId),
        {
          status: 'declined',
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      );
    },
    [user, isBanned, friendRequests, cancelFriendRequest]
  );

  const removeFriend = useCallback(
    async (friendUid: string) => {
      if (!user || isBanned) return;
      const pair = [user.uid, friendUid].sort();
      const friendshipId = `${pair[0]}_${pair[1]}`;
      const previous = friendshipsRef.current;
      const next = previous.filter((f) => f.id !== friendshipId);
      setFriendships(next);
      persistFriendshipsCache(next, user.uid);
      try {
        await deleteDoc(doc(db, 'friendships', friendshipId));
      } catch {
        setFriendships(previous);
        persistFriendshipsCache(previous, user.uid);
      }
    },
    [user, isBanned]
  );

  // Batch import watchlist items using Firestore writeBatch (chunks of 200 items -> 400 ops)
  const bulkImportWatchlist = useCallback(
    async (items: BulkImportItem[]): Promise<{importedCount: number}> => {
      if (!user) {
        requestSignIn('Sign in to import your watchlist to Ryuxy cloud.');
        return {importedCount: 0};
      }
      if (isBanned) throw new Error('This account has been suspended by staff.');

      const userName = currentUserProfile.displayName.slice(0, 80);
      let importedCount = 0;
      let totalXpDelta = 0;
      const nextWatchlist = {...watchlistRef.current};
      const seenNormKeys = new Map<string, number>();
      for (const entry of Object.values(nextWatchlist)) {
        const entryType = inferWatchlistEntryMediaType(entry);
        const k = normalizeWatchlistDedupeKey(entry.title, entry.format, entryType);
        const yr = typeof entry.seasonYear === 'number' && entry.seasonYear >= 1900 ? `:${entry.seasonYear}` : '';
        if (k && !k.endsWith(':')) seenNormKeys.set(`${k}${yr}`, entry.anilistId);
      }

      const currentSettings = userSettingsRef.current;
      const importedLedgerEntries: Record<string, XpLedgerEntry> = {};
      let hwLedger: XpHighWaterLedger = {
        awardedTitleKeys: [...(currentSettings.awardedTitleKeys || [])],
        highestRewardedProgress: {...(currentSettings.highestRewardedProgress || {})},
        completedRewardedKeys: [...(currentSettings.completedRewardedKeys || [])],
        completionTimestamps: {...(currentSettings.completionTimestamps || {})},
      };
      const monthlyDeltas: Array<{
        episodes: number;
        chapters: number;
        movies: number;
        completedId?: number;
      }> = [];

      for (let i = 0; i < items.length; i += 200) {
        const slice = items.slice(i, i + 200);
        const batch = writeBatch(db);

        for (const row of slice) {
          const {anime, status, episodesWatched, rating} = row;
          const isBook = isBookMedia(anime);
          const isCinema = !isBook && isCinemaMedia(anime);
          const isManga = !isBook && !isCinema && isMangaMedia(anime);
          const mediaType: MediaType = isBook ? 'BOOK' : isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME';
          const format = sanitizeFormat(anime.format, mediaType);
          const title = getPreferredTitle(anime.title).slice(0, 240);
          const normKey = normalizeWatchlistDedupeKey(title, format, mediaType).slice(0, 240);
          const seasonYear = extractEntrySeasonYear(anime);
          const normLookupKey = `${normKey}${seasonYear ? `:${seasonYear}` : ''}`;
          const matchedExistingId = seenNormKeys.get(normLookupKey) ?? (!seasonYear ? seenNormKeys.get(normKey) : undefined);
          const effectiveId = matchedExistingId ?? anime.id;
          const existingItem = nextWatchlist[effectiveId];
          const resolvedSeasonYear = seasonYear ?? existingItem?.seasonYear ?? null;
          const origin = sanitizeOrigin(anime.countryOfOrigin) ?? existingItem?.countryOfOrigin;
          const isReleasing = anime.status === 'RELEASING' || existingItem?.mediaStatus === 'RELEASING';
          const rawTotalUnits =
            (isBook || isManga ? anime.chapters : anime.episodes) ??
            existingItem?.totalEpisodes ??
            (format === 'MOVIE' ? 1 : null);
          const safeTotal =
            rawTotalUnits !== null && rawTotalUnits !== undefined
              ? Math.max(0, Math.min(20000, Math.round(rawTotalUnits)))
              : null;
          const cap = isReleasing ? null : computeAvailableEpisodeCap(anime, safeTotal);

          let effectiveStatus: WatchStatus = status;
          if (isReleasing && effectiveStatus === 'completed') {
            effectiveStatus =
              existingItem?.status && existingItem.status !== 'completed'
                ? existingItem.status
                : 'watching';
          }

          let eps = Math.max(0, Math.min(20000, Math.round(episodesWatched || 0)));
          if (existingItem && existingItem.episodesWatched > eps) {
            eps = existingItem.episodesWatched;
          }
          if (effectiveStatus === 'completed' && safeTotal && eps < safeTotal && !isReleasing) {
            eps = safeTotal;
          }
          if (cap !== null && eps > cap) eps = cap;

          const coverImage = (anime.coverImage.extraLarge || anime.coverImage.large || existingItem?.coverImage || '').slice(0, 500);
          const genres = toSafeArray<string>(anime.genres?.length ? anime.genres : existingItem?.genres).slice(0, 10).map((g) => g.slice(0, 40));
          const tmdbId = anime.tmdbId ?? existingItem?.tmdbId ?? null;
          const imdbId = anime.imdbId ?? existingItem?.imdbId ?? null;
          const imdbRating = anime.imdbRating ?? existingItem?.imdbRating ?? null;
          const seasonsCount = anime.seasonsCount ?? existingItem?.seasonsCount ?? null;
          const runtimeMinutes = anime.runtimeMinutes ?? anime.duration ?? existingItem?.runtimeMinutes ?? null;

          const isCinemaMovie = isCinema && format === 'MOVIE';
          const ledgerEval = evaluateXpLedgerMutation({
            ledger: hwLedger,
            title,
            mediaType,
            anilistId: effectiveId,
            isMovieFormat: format === 'MOVIE',
            nextProgress: eps,
            prevStatus: existingItem?.status ?? null,
            nextStatus: effectiveStatus,
          });
          hwLedger = ledgerEval.nextLedger;
          totalXpDelta += ledgerEval.xpDelta;

          const seasonNumber = inferSeasonNumber(title);
          const ledgerKey = `media_${effectiveId}_s${seasonNumber}`;
          const nextCompletion =
            Boolean(existingItem?.completionXpAwarded) ||
            hwLedger.completedRewardedKeys.includes(ledgerEval.titleKey);
          importedLedgerEntries[ledgerKey] = {
            key: ledgerKey,
            anilistId: effectiveId,
            mediaType,
            seasonNumber,
            progressXp: isCinemaMovie ? 0 : eps * getXpPerUnit(mediaType, isCinemaMovie),
            completionXp: nextCompletion ? getCompletionBonusXp(mediaType, isCinemaMovie) : 0,
            updatedAt: Date.now(),
          };

          const unitDelta = Math.max(0, eps - (existingItem?.episodesWatched ?? 0));
          const newlyCompleted = effectiveStatus === 'completed' && existingItem?.status !== 'completed';
          const movieIncrement = isCinemaMovie && (newlyCompleted || (!existingItem && eps >= 1)) ? 1 : 0;
          if (unitDelta > 0 || newlyCompleted || movieIncrement > 0) {
            monthlyDeltas.push({
              episodes: !isManga && !isBook && !isCinemaMovie ? unitDelta : 0,
              chapters: isManga ? unitDelta : 0,
              movies: movieIncrement,
              completedId: newlyCompleted ? effectiveId : undefined,
            });
          }

          if (normKey && !normKey.endsWith(':')) {
            seenNormKeys.set(
              `${normKey}${resolvedSeasonYear ? `:${resolvedSeasonYear}` : ''}`,
              effectiveId
            );
          }

          const ref = doc(db, 'users', user.uid, 'watchlist', String(effectiveId));
          batch.set(
            ref,
            {
              uid: user.uid,
              anilistId: effectiveId,
              ...(anime.idMal || existingItem?.malId ? {malId: anime.idMal ?? existingItem?.malId} : {}),
              ...(tmdbId ? {tmdbId: Math.round(tmdbId)} : {}),
              ...(imdbId ? {imdbId: String(imdbId).slice(0, 24)} : {}),
              ...(typeof imdbRating === 'number' && imdbRating >= 0 && imdbRating <= 10
                ? {imdbRating: Math.round(imdbRating * 10) / 10}
                : {}),
              ...(typeof seasonsCount === 'number' && seasonsCount >= 0
                ? {seasonsCount: Math.min(200, Math.round(seasonsCount))}
                : {}),
              ...(typeof runtimeMinutes === 'number' && runtimeMinutes >= 0
                ? {runtimeMinutes: Math.min(2000, Math.round(runtimeMinutes))}
                : {}),
              title,
              ...(normKey ? {normalizedKey: normKey} : {}),
              ...(coverImage ? {coverImage} : {}),
              format,
              mediaType,
              ...(origin ? {countryOfOrigin: origin} : {}),
              ...(safeTotal !== null ? {totalEpisodes: safeTotal} : {}),
              status: effectiveStatus,
              episodesWatched: eps,
              watchedEpisodeNumbers: existingItem?.watchedEpisodeNumbers ?? [],
              ...(rating && rating >= 1 && rating <= 10
                ? {rating: Math.round(rating)}
                : existingItem?.rating
                ? {rating: existingItem.rating}
                : {}),
              mustWatch: existingItem?.mustWatch ?? false,
              ...(nextCompletion ? {completionXpAwarded: true} : {}),
              genres,
              customTags: existingItem?.customTags ?? [],
              updatedAt: serverTimestamp(),
            },
            {merge: true}
          );

          const groupRef = doc(db, 'groupWatchlist', `${user.uid}_${effectiveId}`);
          batch.set(
            groupRef,
            {
              uid: user.uid,
              userName,
              anilistId: effectiveId,
              ...(tmdbId ? {tmdbId: Math.round(tmdbId)} : {}),
              ...(typeof imdbRating === 'number' && imdbRating >= 0 && imdbRating <= 10
                ? {imdbRating: Math.round(imdbRating * 10) / 10}
                : {}),
              title,
              ...(coverImage ? {coverImage} : {}),
              format,
              mediaType,
              ...(origin ? {countryOfOrigin: origin} : {}),
              status: effectiveStatus,
              episodesWatched: eps,
              ...(rating && rating >= 1 && rating <= 10 ? {rating: Math.round(rating)} : {}),
              mustWatch: existingItem?.mustWatch ?? false,
              genres,
              visibility: 'friends',
              updatedAt: serverTimestamp(),
            },
            {merge: true}
          );

          nextWatchlist[effectiveId] = {
            ...(existingItem || {}),
            uid: user.uid,
            anilistId: effectiveId,
            malId: anime.idMal ?? existingItem?.malId,
            tmdbId,
            imdbId,
            imdbRating,
            seasonsCount,
            runtimeMinutes,
            title,
            normalizedKey: normKey,
            coverImage,
            format,
            mediaType,
            ...(resolvedSeasonYear ? {seasonYear: resolvedSeasonYear} : {}),
            countryOfOrigin: origin,
            totalEpisodes: safeTotal,
            status: effectiveStatus,
            episodesWatched: eps,
            watchedEpisodeNumbers: existingItem?.watchedEpisodeNumbers ?? [],
            rating: rating ?? existingItem?.rating,
            mustWatch: existingItem?.mustWatch ?? false,
            ...(nextCompletion ? {completionXpAwarded: true} : {}),
            genres,
            customTags: existingItem?.customTags ?? [],
            updatedAt: Date.now(),
          };
          importedCount += 1;
        }

        await batch.commit();
      }

      const nextXp = totalXpDelta !== 0 ? computeNextXpStats(totalXpDelta) : undefined;
      void persistUserSettings(
        (prev) => {
          let nextMonthly = prev.monthlyActivity;
          for (const md of monthlyDeltas) {
            nextMonthly = applyMonthlyActivityDelta(nextMonthly, md);
          }
          const prevProgress = prev.highestRewardedProgress || {};
          const mergedProgress: Record<string, number> = {
            ...prevProgress,
            ...hwLedger.highestRewardedProgress,
            ...(prevProgress._streak_milestone_xp !== undefined
              ? {
                  _streak_milestone_xp: Math.max(
                    prevProgress._streak_milestone_xp,
                    hwLedger.highestRewardedProgress._streak_milestone_xp || 0
                  ),
                }
              : {}),
          };
          return {
            ...prev,
            xpLedger: {...prev.xpLedger, ...importedLedgerEntries},
            monthlyActivity: nextMonthly,
            awardedTitleKeys: Array.from(
              new Set([...(prev.awardedTitleKeys || []), ...hwLedger.awardedTitleKeys])
            ),
            highestRewardedProgress: mergedProgress,
            completedRewardedKeys: Array.from(
              new Set([...(prev.completedRewardedKeys || []), ...hwLedger.completedRewardedKeys])
            ),
            completionTimestamps: {
              ...(prev.completionTimestamps || {}),
              ...hwLedger.completionTimestamps,
            },
          };
        },
        user
      );

      watchlistRef.current = nextWatchlist;
      setWatchlist(nextWatchlist);
      persistWatchlistCache(nextWatchlist, user.uid);
      void syncFriendProfileStats(user, Object.values(nextWatchlist), nextXp);
      return {importedCount};
    },
    [
      user,
      isBanned,
      requestSignIn,
      currentUserProfile.displayName,
      computeNextXpStats,
      persistUserSettings,
      syncFriendProfileStats,
    ]
  );

  const submitAnimeRequest = useCallback(
    async (anime: AnimeMedia, requestNote: string): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in to submit a Telegram / link request.');
        return false;
      }
      if (isBanned) return false;
      const id = `${user.uid}_${anime.id}_${Date.now()}`;
      const path = `requests/${id}`;
      const title = getPreferredTitle(anime.title).slice(0, 240);
      const userName = currentUserProfile.displayName.slice(0, 80);
      const userPhoto = sanitizeAvatarString(currentUserProfile.photoURL);
      const coverImage = (anime.coverImage.extraLarge || anime.coverImage.large || '').slice(0, 500);
      const cleanNote = (requestNote.trim() || '1080p Dual Audio Telegram link').slice(0, 300);

      try {
        await setDoc(doc(db, 'requests', id), {
          uid: user.uid,
          userName,
          ...(userPhoto ? {userPhoto} : {}),
          anilistId: anime.id,
          animeTitle: title,
          ...(coverImage ? {coverImage} : {}),
          requestNote: cleanNote,
          status: 'Pending',
          visibility: 'friends',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setRequests((prev) => [
          {
            id,
            uid: user.uid,
            userName,
            ...(userPhoto ? {userPhoto} : {}),
            anilistId: anime.id,
            animeTitle: title,
            ...(coverImage ? {coverImage} : {}),
            requestNote: cleanNote,
            status: 'Pending',
            visibility: 'friends',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          ...prev.filter((r) => r.id !== id),
        ]);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, isBanned, requestSignIn, currentUserProfile]
  );

  const toggleRequestStatus = useCallback(
    async (req: AnimeRequest) => {
      if (!user || !isStaff || !req.id || isBanned) return;
      const path = `requests/${req.id}`;
      const nextStatus: AnimeRequest['status'] = req.status === 'Pending' ? 'Added' : 'Pending';
      try {
        await setDoc(
          doc(db, 'requests', req.id),
          {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        );
        setRequests((prev) =>
          prev.map((item) =>
            item.id === req.id ? {...item, status: nextStatus, updatedAt: Date.now()} : item
          )
        );
        void writeStaffLog('Marked request ' + nextStatus, req.animeTitle);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isStaff, isBanned, writeStaffLog]
  );

  const deleteAnimeRequest = useCallback(
    async (requestId: string) => {
      if (!user || isBanned) return;
      const path = `requests/${requestId}`;
      try {
        await deleteDoc(doc(db, 'requests', requestId));
        setRequests((prev) => prev.filter((item) => item.id !== requestId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, isBanned]
  );

  const createPoll = useCallback(
    async (question: string, options: WatchPollOption[]): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in to start a group watch poll.');
        return false;
      }
      if (isBanned) return false;
      const cleanQuestion = question.trim().slice(0, 180);
      const cleanOptions = options.slice(0, 4).map((opt, idx) => ({
        id: opt.id || `opt_${idx + 1}`,
        anilistId: Number(opt.anilistId),
        title: String(opt.title).slice(0, 160),
        ...(opt.coverImage ? {coverImage: String(opt.coverImage).slice(0, 500)} : {}),
        ...(opt.mediaType ? {mediaType: opt.mediaType} : {}),
      }));
      if (cleanQuestion.length < 3 || cleanOptions.length < 2) {
        throw new Error('Add a question and at least 2 anime/manga options.');
      }

      const id = `poll_${user.uid.slice(0, 8)}_${Date.now().toString(36)}`;
      const path = `polls/${id}`;
      try {
        await setDoc(doc(db, 'polls', id), {
          uid: user.uid,
          userName: currentUserProfile.displayName.slice(0, 80),
          question: cleanQuestion,
          options: cleanOptions,
          visibility: 'friends',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setPolls((prev) => [
          {
            id,
            uid: user.uid,
            userName: currentUserProfile.displayName.slice(0, 80),
            question: cleanQuestion,
            options: cleanOptions,
            visibility: 'friends',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          ...prev.filter((p) => p.id !== id),
        ]);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, isBanned, requestSignIn, currentUserProfile.displayName]
  );

  const votePoll = useCallback(
    async (pollId: string, optionId: string) => {
      if (!user) {
        requestSignIn('Sign in to vote in group polls.');
        return;
      }
      if (isBanned) return;
      const path = `polls/${pollId}/votes/${user.uid}`;
      const cleanOpt = optionId.slice(0, 64);
      const nextVote: PollVote = {
        uid: user.uid,
        pollId,
        optionId: cleanOpt,
        userName: currentUserProfile.displayName.slice(0, 80),
        updatedAt: Date.now(),
      };
      try {
        await setDoc(doc(db, 'polls', pollId, 'votes', user.uid), {
          uid: user.uid,
          pollId,
          optionId: cleanOpt,
          userName: currentUserProfile.displayName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
        setPollVotes((prev) => ({
          ...prev,
          [pollId]: [...(prev[pollId] || []).filter((v) => v.uid !== user.uid), nextVote],
        }));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, isBanned, requestSignIn, currentUserProfile.displayName]
  );

  const deletePoll = useCallback(
    async (pollId: string) => {
      if (!user || isBanned) return;
      const path = `polls/${pollId}`;
      try {
        await deleteDoc(doc(db, 'polls', pollId));
        setPolls((prev) => prev.filter((p) => p.id !== pollId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, isBanned]
  );

  const reportBrokenLink = useCallback(
    async (link: DirectLink, reason = 'Link dead or expired'): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in to report broken links.');
        return false;
      }
      if (isBanned) return false;
      const id = `rep_${link.id.slice(0, 20)}_${user.uid.slice(0, 8)}_${Date.now().toString(36)}`;
      const path = `broken_link_reports/${id}`;
      const cleanReason = reason.trim().slice(0, 300) || 'Dead or expired link';
      try {
        await setDoc(doc(db, 'broken_link_reports', id), {
          uid: user.uid,
          userName: currentUserProfile.displayName.slice(0, 80),
          linkId: link.id,
          anilistId: link.anilistId,
          animeTitle: link.animeTitle.slice(0, 240),
          buttonLabel: link.buttonLabel.slice(0, 120),
          url: link.url.slice(0, 1000),
          reason: cleanReason,
          status: 'Open',
          visibility: 'friends',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setBrokenLinkReports((prev) => [
          {
            id,
            uid: user.uid,
            userName: currentUserProfile.displayName.slice(0, 80),
            linkId: link.id,
            anilistId: link.anilistId,
            animeTitle: link.animeTitle.slice(0, 240),
            buttonLabel: link.buttonLabel.slice(0, 120),
            url: link.url.slice(0, 1000),
            reason: cleanReason,
            status: 'Open',
            visibility: 'friends',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          ...prev.filter((r) => r.id !== id),
        ]);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, isBanned, requestSignIn, currentUserProfile.displayName]
  );

  const resolveBrokenLinkReport = useCallback(
    async (reportId: string) => {
      if (!user || !isStaff || isBanned) return;
      const path = `broken_link_reports/${reportId}`;
      try {
        await setDoc(
          doc(db, 'broken_link_reports', reportId),
          {
            status: 'Resolved',
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        );
        setBrokenLinkReports((prev) =>
          prev.map((r) => (r.id === reportId ? {...r, status: 'Resolved', updatedAt: Date.now()} : r))
        );
        void writeStaffLog('Resolved broken link report', reportId);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isStaff, isBanned, writeStaffLog]
  );

  const removeBrokenLinkAndResolve = useCallback(
    async (report: BrokenLinkReport) => {
      if (!user || !isAdmin || isBanned) return;
      await deleteDoc(doc(db, 'direct_links', report.linkId)).catch(() => undefined);
      setAllDirectLinks((prev) => {
        const next = prev.filter((l) => l.id !== report.linkId);
        persistDirectLinksCache(next);
        return next;
      });
      await resolveBrokenLinkReport(report.id);
      void writeStaffLog('Deleted broken direct link', report.animeTitle, report.buttonLabel);
    },
    [user, isAdmin, isBanned, resolveBrokenLinkReport, writeStaffLog]
  );

  const addDirectLink = useCallback(
    async (input: DirectLinkInput) => {
      if (!user || !isAdmin || isBanned) {
        throw new Error('Only Monarch or Sentinel staff can publish direct links.');
      }
      const cleanAnilistId = Math.max(1, Math.round(Number(input.anilistId) || 0));
      const cleanTitle = input.animeTitle.trim().slice(0, 240);
      const cleanCover = (input.coverImage || '').trim().slice(0, 500);
      const cleanLabel = input.buttonLabel.trim().slice(0, 120);
      const cleanUrl = input.url.trim().slice(0, 1000);
      const cleanQuality = (input.qualityTag || '').trim().slice(0, 80);
      const cleanNotes = (input.notes || '').trim().slice(0, 300);

      if (!cleanTitle || !cleanLabel) {
        throw new Error('Anime title and button label are required.');
      }
      if (!/^(https?:\/\/|tg:\/\/)/i.test(cleanUrl)) {
        throw new Error('URL must start with https://, http://, or tg://.');
      }

      const id = `dl_${cleanAnilistId}_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const path = `direct_links/${id}`;

      const cleanMediaType: MediaType =
        input.mediaType === 'CINEMA' || input.mediaType === 'MANGA' || input.mediaType === 'ANIME'
          ? input.mediaType
          : cleanAnilistId >= 100_000_000
          ? 'CINEMA'
          : 'ANIME';

      const cleanTracks =
        input.audioTracks && input.audioTracks.length > 0
          ? sanitizeAudioTracks(input.audioTracks, ['sub'])
          : deriveLinkAudioTracks({
              languageCategory: normalizeLanguageCategory(input.languageCategory),
              buttonLabel: cleanLabel,
              qualityTag: cleanQuality,
              notes: cleanNotes,
            });
      const cleanLegacyCat = tracksToLegacyLanguageCategory(cleanTracks);
      const exactSeasonOnly = Boolean(input.exactSeasonOnly);
      const targetAnilistId = Math.max(
        1,
        Math.round(Number(input.targetAnilistId) || cleanAnilistId)
      );
      const cleanPlatform: 'telegram' | 'website' =
        input.platformType === 'website' ? 'website' : 'telegram';

      try {
        await setDoc(doc(db, 'direct_links', id), {
          anilistId: cleanAnilistId,
          animeTitle: cleanTitle,
          ...(cleanCover ? {coverImage: cleanCover} : {}),
          buttonLabel: cleanLabel,
          platformType: cleanPlatform,
          mediaType: cleanMediaType,
          languageCategory: cleanLegacyCat,
          audioTracks: cleanTracks,
          url: cleanUrl,
          ...(cleanQuality ? {qualityTag: cleanQuality} : {}),
          ...(cleanNotes ? {notes: cleanNotes} : {}),
          exactSeasonOnly,
          ...(exactSeasonOnly ? {targetAnilistId} : {}),
          status: 'approved',
          visibility: 'friends',
          createdBy: user.uid,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const nextLink: DirectLink = {
          id,
          anilistId: cleanAnilistId,
          animeTitle: cleanTitle,
          ...(cleanCover ? {coverImage: cleanCover} : {}),
          buttonLabel: cleanLabel,
          platformType: cleanPlatform,
          mediaType: cleanMediaType,
          languageCategory: cleanLegacyCat,
          audioTracks: cleanTracks,
          url: cleanUrl,
          qualityTag: cleanQuality,
          notes: cleanNotes,
          exactSeasonOnly,
          ...(exactSeasonOnly ? {targetAnilistId} : {}),
          status: 'approved',
          visibility: 'friends',
          createdBy: user.uid,
          updatedBy: user.uid,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        setAllDirectLinks((prev) => {
          const next = [nextLink, ...prev.filter((l) => l.id !== id)];
          persistDirectLinksCache(next);
          return next;
        });
        void writeStaffLog('Published direct link', cleanTitle, cleanLabel);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, isAdmin, isBanned, writeStaffLog]
  );

  const updateDirectLink = useCallback(
    async (linkId: string, input: DirectLinkInput) => {
      if (!user || !isAdmin || isBanned) {
        throw new Error('Only Monarch or Sentinel can update direct links.');
      }
      const cleanAnilistId = Math.max(1, Math.round(Number(input.anilistId) || 0));
      const cleanTitle = input.animeTitle.trim().slice(0, 240);
      const cleanCover = (input.coverImage || '').trim().slice(0, 500);
      const cleanLabel = input.buttonLabel.trim().slice(0, 120);
      const cleanUrl = input.url.trim().slice(0, 1000);
      const cleanQuality = (input.qualityTag || '').trim().slice(0, 80);
      const cleanNotes = (input.notes || '').trim().slice(0, 300);

      if (!cleanTitle || !cleanLabel) {
        throw new Error('Anime title and button label are required.');
      }
      if (!/^(https?:\/\/|tg:\/\/)/i.test(cleanUrl)) {
        throw new Error('URL must start with https://, http://, or tg://.');
      }

      const path = `direct_links/${linkId}`;
      const cleanMediaType: MediaType =
        input.mediaType === 'CINEMA' || input.mediaType === 'MANGA' || input.mediaType === 'ANIME'
          ? input.mediaType
          : cleanAnilistId >= 100_000_000
          ? 'CINEMA'
          : 'ANIME';
      const cleanTracks =
        input.audioTracks && input.audioTracks.length > 0
          ? sanitizeAudioTracks(input.audioTracks, ['sub'])
          : deriveLinkAudioTracks({
              languageCategory: normalizeLanguageCategory(input.languageCategory),
              buttonLabel: cleanLabel,
              qualityTag: cleanQuality,
              notes: cleanNotes,
            });
      const cleanLegacyCat = tracksToLegacyLanguageCategory(cleanTracks);
      const exactSeasonOnly = Boolean(input.exactSeasonOnly);
      const targetAnilistId = Math.max(
        1,
        Math.round(Number(input.targetAnilistId) || cleanAnilistId)
      );
      const cleanPlatform: 'telegram' | 'website' =
        input.platformType === 'website' ? 'website' : 'telegram';
      try {
        await setDoc(
          doc(db, 'direct_links', linkId),
          {
            anilistId: cleanAnilistId,
            animeTitle: cleanTitle,
            coverImage: cleanCover,
            buttonLabel: cleanLabel,
            platformType: cleanPlatform,
            mediaType: cleanMediaType,
            languageCategory: cleanLegacyCat,
            audioTracks: cleanTracks,
            url: cleanUrl,
            qualityTag: cleanQuality,
            notes: cleanNotes,
            exactSeasonOnly,
            targetAnilistId,
            status: input.status || 'approved',
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        );
        setAllDirectLinks((prev) => {
          const next = prev.map((l) =>
            l.id === linkId
              ? {
                  ...l,
                  anilistId: cleanAnilistId,
                  animeTitle: cleanTitle,
                  coverImage: cleanCover,
                  buttonLabel: cleanLabel,
                  platformType: cleanPlatform,
                  mediaType: cleanMediaType,
                  languageCategory: cleanLegacyCat,
                  audioTracks: cleanTracks,
                  url: cleanUrl,
                  qualityTag: cleanQuality,
                  notes: cleanNotes,
                  exactSeasonOnly,
                  targetAnilistId,
                  status: input.status || 'approved',
                  updatedBy: user.uid,
                  updatedAt: Date.now(),
                }
              : l
          );
          persistDirectLinksCache(next);
          return next;
        });
        void writeStaffLog('Updated direct link', cleanTitle, cleanLabel);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin, isBanned, writeStaffLog]
  );

  const deleteDirectLink = useCallback(
    async (linkId: string) => {
      if (!user || !isAdmin || isBanned) return;
      const target = allDirectLinks.find((l) => l.id === linkId);
      const path = `direct_links/${linkId}`;
      try {
        await deleteDoc(doc(db, 'direct_links', linkId));
        setAllDirectLinks((prev) => {
          const next = prev.filter((l) => l.id !== linkId);
          persistDirectLinksCache(next);
          return next;
        });
        void writeStaffLog('Deleted direct link', target?.animeTitle || linkId);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, isAdmin, isBanned, allDirectLinks, writeStaffLog]
  );

  const submitCommunityLink = useCallback(
    async (input: {
      animeTitle: string;
      url: string;
      anilistId?: number;
      coverImage?: string;
      mediaType?: MediaType;
      audioTracks?: AudioTrackOption[];
    }): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in to submit an anime link for staff review.');
        return false;
      }
      if (isBanned) throw new Error('This account has been suspended by staff.');

      const cleanTitle = input.animeTitle.trim().slice(0, 240);
      const cleanUrl = input.url.trim().slice(0, 1000);
      const cleanAnilistId =
        input.anilistId && Number.isFinite(input.anilistId) && input.anilistId > 0
          ? Math.round(input.anilistId)
          : undefined;
      const cleanCover = (input.coverImage || '').trim().slice(0, 500);
      const cleanTracks =
        input.audioTracks && input.audioTracks.length > 0
          ? sanitizeAudioTracks(input.audioTracks, ['sub'])
          : undefined;
      const cleanMediaType =
        input.mediaType === 'CINEMA' || input.mediaType === 'MANGA' || input.mediaType === 'ANIME'
          ? input.mediaType
          : undefined;

      if (!cleanTitle) {
        throw new Error('Please enter the anime name.');
      }
      if (!/^(https?:\/\/|tg:\/\/).+/i.test(cleanUrl)) {
        throw new Error('Link must start with https://, http://, or tg://.');
      }

      const id = makeReverseChronoId('sub', user.uid);
      const path = `link_submissions/${id}`;
      try {
        await setDoc(doc(db, 'link_submissions', id), {
          uid: user.uid,
          userName: currentUserProfile.displayName.slice(0, 80),
          ...(cleanAnilistId ? {anilistId: cleanAnilistId} : {}),
          ...(cleanMediaType ? {mediaType: cleanMediaType} : {}),
          animeTitle: cleanTitle,
          ...(cleanCover ? {coverImage: cleanCover} : {}),
          ...(cleanTracks ? {audioTracks: cleanTracks} : {}),
          url: cleanUrl,
          status: 'pending',
          xpAwarded: false,
          visibility: 'friends',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setLinkSubmissions((prev) => [
          {
            id,
            uid: user.uid,
            userName: currentUserProfile.displayName.slice(0, 80),
            ...(cleanAnilistId ? {anilistId: cleanAnilistId} : {}),
            ...(cleanMediaType ? {mediaType: cleanMediaType} : {}),
            animeTitle: cleanTitle,
            ...(cleanCover ? {coverImage: cleanCover} : {}),
            ...(cleanTracks ? {audioTracks: cleanTracks} : {}),
            url: cleanUrl,
            status: 'pending',
            xpAwarded: false,
            visibility: 'friends',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          ...prev.filter((s) => s.id !== id),
        ]);
        void refreshLinkSubmissions();
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
        return false;
      }
    },
    [user, isBanned, requestSignIn, currentUserProfile.displayName, refreshLinkSubmissions]
  );

  const approveCommunityLink = useCallback(
    async (submissionId: string, linkInput: DirectLinkInput) => {
      if (!user || !isAdmin || isBanned) {
        throw new Error('Only Monarch or Sentinel can approve community link submissions.');
      }
      const subRef = doc(db, 'link_submissions', submissionId);
      const cached = linkSubmissions.find((s) => s.id === submissionId);
      let submission = cached;
      if (!submission) {
        const subSnap = await getDoc(subRef);
        if (!subSnap.exists()) throw new Error('Submission not found.');
        submission = {id: subSnap.id, ...(subSnap.data() as Omit<LinkSubmission, 'id'>)};
      }
      if (submission.status !== 'pending') {
        throw new Error('This submission has already been reviewed.');
      }

      const cleanAnilistId = Math.max(1, Math.round(Number(linkInput.anilistId) || 0));
      const cleanTitle = linkInput.animeTitle.trim().slice(0, 240);
      const cleanCover = (linkInput.coverImage || '').trim().slice(0, 500);
      const cleanLabel = linkInput.buttonLabel.trim().slice(0, 120);
      const cleanUrl = linkInput.url.trim().slice(0, 1000);
      const cleanQuality = (linkInput.qualityTag || '').trim().slice(0, 80);
      const cleanNotes = (linkInput.notes || '').trim().slice(0, 300);

      if (!cleanAnilistId || !cleanTitle || !cleanLabel) {
        throw new Error('Select a valid AniList anime match and provide a button label.');
      }
      if (!/^(https?:\/\/|tg:\/\/)/i.test(cleanUrl)) {
        throw new Error('URL must start with https://, http://, or tg://.');
      }

      const linkId = `dl_${cleanAnilistId}_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 7)}`;

      const profileRef = doc(db, 'friendProfiles', submission.uid);

      const cleanMediaType: MediaType =
        linkInput.mediaType === 'CINEMA' || linkInput.mediaType === 'MANGA' || linkInput.mediaType === 'ANIME'
          ? linkInput.mediaType
          : cleanAnilistId >= 100_000_000
          ? 'CINEMA'
          : 'ANIME';
      const cleanTracks =
        linkInput.audioTracks && linkInput.audioTracks.length > 0
          ? sanitizeAudioTracks(linkInput.audioTracks, ['sub'])
          : deriveLinkAudioTracks({
              languageCategory: normalizeLanguageCategory(linkInput.languageCategory),
              buttonLabel: cleanLabel,
              qualityTag: cleanQuality,
              notes: cleanNotes,
            });
      const cleanLegacyCat = tracksToLegacyLanguageCategory(cleanTracks);
      const exactSeasonOnly = Boolean(linkInput.exactSeasonOnly);
      const targetAnilistId = Math.max(
        1,
        Math.round(Number(linkInput.targetAnilistId) || cleanAnilistId)
      );
      const cleanPlatform: 'telegram' | 'website' =
        linkInput.platformType === 'website' ? 'website' : 'telegram';

      const directLinkPayload = {
        anilistId: cleanAnilistId,
        animeTitle: cleanTitle,
        ...(cleanCover ? {coverImage: cleanCover} : {}),
        buttonLabel: cleanLabel,
        platformType: cleanPlatform,
        mediaType: cleanMediaType,
        languageCategory: cleanLegacyCat,
        audioTracks: cleanTracks,
        url: cleanUrl,
        ...(cleanQuality ? {qualityTag: cleanQuality} : {}),
        ...(cleanNotes ? {notes: cleanNotes} : {}),
        exactSeasonOnly,
        ...(exactSeasonOnly ? {targetAnilistId} : {}),
        status: 'approved',
        visibility: 'friends',
        createdBy: user.uid,
        updatedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const buildApprovalBatch = (creditDirectly: boolean) => {
        const b = writeBatch(db);
        b.set(doc(db, 'direct_links', linkId), directLinkPayload);
        b.set(
          subRef,
          {
            status: 'approved',
            xpAwarded: creditDirectly,
            approvedLinkId: linkId,
            reviewedBy: user.uid,
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        );
        if (creditDirectly) {
          b.update(profileRef, {
            lifetimeXP: increment(XP_APPROVED_LINK),
            updatedAt: serverTimestamp(),
          });
        }
        return b;
      };

      let canCreditDirectly = true;
      try {
        try {
          await buildApprovalBatch(true).commit();
        } catch (firstErr) {
          const code = (firstErr as {code?: string})?.code;
          if (code === 'not-found') {
            canCreditDirectly = false;
            await buildApprovalBatch(false).commit();
          } else {
            throw firstErr;
          }
        }
        const nextLink: DirectLink = {
          id: linkId,
          anilistId: cleanAnilistId,
          animeTitle: cleanTitle,
          ...(cleanCover ? {coverImage: cleanCover} : {}),
          buttonLabel: cleanLabel,
          platformType: cleanPlatform,
          mediaType: cleanMediaType,
          languageCategory: cleanLegacyCat,
          audioTracks: cleanTracks,
          url: cleanUrl,
          qualityTag: cleanQuality,
          notes: cleanNotes,
          exactSeasonOnly,
          ...(exactSeasonOnly ? {targetAnilistId} : {}),
          status: 'approved',
          visibility: 'friends',
          createdBy: user.uid,
          updatedBy: user.uid,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        setAllDirectLinks((prev) => {
          const next = [nextLink, ...prev.filter((l) => l.id !== linkId)];
          persistDirectLinksCache(next);
          return next;
        });
        setLinkSubmissions((prev) =>
          prev.map((s) =>
            s.id === submissionId
              ? {
                  ...s,
                  status: 'approved',
                  xpAwarded: canCreditDirectly,
                  approvedLinkId: linkId,
                  reviewedBy: user.uid,
                  updatedAt: Date.now(),
                }
              : s
          )
        );
        if (canCreditDirectly) {
          setFriendProfiles((prev) => {
            const next = prev.map((fp) =>
              fp.uid === submission.uid
                ? {
                    ...fp,
                    lifetimeXP: Math.min(100000000, (fp.lifetimeXP ?? 0) + XP_APPROVED_LINK),
                  }
                : fp
            );
            persistFriendProfilesCache(next, user.uid);
            return next;
          });
        }
        void writeStaffLog(
          'Approved community link',
          cleanTitle,
          `${cleanLabel} (+${XP_APPROVED_LINK} XP to ${submission.userName})`
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `link_submissions/${submissionId}`);
      }
    },
    [user, isAdmin, isBanned, linkSubmissions, writeStaffLog]
  );

  const rejectCommunityLink = useCallback(
    async (submissionId: string) => {
      if (!user || !isAdmin || isBanned) return;
      const target = linkSubmissions.find((s) => s.id === submissionId);
      try {
        await setDoc(
          doc(db, 'link_submissions', submissionId),
          {
            status: 'rejected',
            reviewedBy: user.uid,
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        );
        setLinkSubmissions((prev) =>
          prev.map((s) =>
            s.id === submissionId
              ? {...s, status: 'rejected', reviewedBy: user.uid, updatedAt: Date.now()}
              : s
          )
        );
        void writeStaffLog(
          'Rejected community link',
          target?.animeTitle || submissionId,
          target?.userName
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `link_submissions/${submissionId}`);
      }
    },
    [user, isAdmin, isBanned, linkSubmissions, writeStaffLog]
  );

  const saveAdminSettings = useCallback(
    async (
      templates: SearchSiteTemplate[],
      extensions?: MangaExtension[],
      cinemaTemplates?: SearchSiteTemplate[]
    ) => {
      if (!user || !isStaff || isBanned) {
        throw new Error('Only Ryuxy Monarch or Sentinel staff can modify source templates.');
      }
      const path = 'settings/public';
      const sanitizeTemplate = (t: SearchSiteTemplate, index: number) => {
        const cleanName = (t.name || '').trim().slice(0, 60) || `Site ${index + 1}`;
        const cleanId =
          (t.id || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, '-')
            .slice(0, 40) || `site-${index + 1}`;
        const cleanUrl = (t.urlTemplate || '').trim().slice(0, 500);
        if (!/^https?:\/\/\S+$/i.test(cleanUrl)) {
          throw new Error(
            `Template "${cleanName}" URL must start with https:// or http://.`
          );
        }
        const tracks = deriveTemplateAudioTracks(t).slice(0, 3);
        const safeTracks: AudioTrackOption[] = tracks.length > 0 ? tracks : ['sub'];
        const cleanQuality = typeof t.qualityTag === 'string' ? t.qualityTag.trim().slice(0, 80) : '';
        const cleanAccent =
          typeof t.accentColor === 'string' && t.accentColor.trim()
            ? t.accentColor.trim().slice(0, 24)
            : '';
        return {
          id: cleanId,
          name: cleanName,
          urlTemplate: cleanUrl,
          ...(cleanAccent ? {accentColor: cleanAccent} : {}),
          languageCategory: tracksToLegacyLanguageCategory(safeTracks),
          audioTracks: safeTracks,
          ...(cleanQuality ? {qualityTag: cleanQuality} : {}),
        };
      };
      const sanitizedTemplates = templates.slice(0, 25).map((t, idx) => sanitizeTemplate(t, idx));
      const sanitizedCinemaTemplates = (cinemaTemplates ?? cinemaSearchTemplates)
        .slice(0, 25)
        .map((t, idx) => sanitizeTemplate(t, idx));
      const sanitizedExtensions = (extensions ?? mangaExtensions)
        .slice(0, 25)
        .map((ext, idx) => {
          const cleanName = (ext.name || '').trim().slice(0, 60) || `Extension ${idx + 1}`;
          const cleanId =
            (ext.id || '')
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9_-]+/g, '-')
              .slice(0, 40) || `ext-${idx + 1}`;
          const cleanUrl = (ext.urlTemplate || '').trim().slice(0, 500);
          return {
            id: cleanId,
            name: cleanName,
            urlTemplate: cleanUrl,
            enabled: Boolean(ext.enabled),
            ...(Array.isArray(ext.origins) && ext.origins.length > 0
              ? {origins: ext.origins.slice(0, 4)}
              : {}),
          };
        })
        .filter((ext) => /^https?:\/\/\S+$/i.test(ext.urlTemplate));

      const sanitizeLinkVal = (raw?: string) => {
        const clean = typeof raw === 'string' ? raw.trim().slice(0, 300) : '';
        return clean && /^(https?:\/\/|tg:\/\/)/i.test(clean) ? clean : '';
      };
      const cleanLinks: CommunityLinks = {
        instagram: sanitizeLinkVal(communityLinks?.instagram),
        discord: sanitizeLinkVal(communityLinks?.discord),
        telegram: sanitizeLinkVal(communityLinks?.telegram),
      };
      const cleanAnnouncementMsg =
        typeof announcement?.message === 'string' ? announcement.message.trim().slice(0, 240) : '';
      const sanitizedAnnouncement = cleanAnnouncementMsg
        ? {
            message: cleanAnnouncementMsg,
            active: Boolean(announcement?.active),
            ...(announcement?.tone ? {tone: announcement.tone} : {}),
            ...(announcement?.updatedBy
              ? {updatedBy: String(announcement.updatedBy).slice(0, 80)}
              : {}),
            updatedAt: serverTimestamp(),
          }
        : null;

      try {
        const publicRef = doc(db, 'settings', 'public');
        const publicSnap = await getDoc(publicRef);
        if (publicSnap.exists()) {
          // Always merge only template fields so existing communityLinks / announcement / sheetCsvUrl are preserved cleanly
          await setDoc(
            publicRef,
            {
              searchTemplates: sanitizedTemplates,
              cinemaSearchTemplates: sanitizedCinemaTemplates,
              ...(isOwner && extensions !== undefined
                ? {mangaExtensions: sanitizedExtensions}
                : {}),
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            },
            {merge: true}
          );
        } else {
          if (!isOwner) {
            throw new Error('Public settings document must be initialized by the Monarch first.');
          }
          await setDoc(publicRef, {
            searchTemplates: sanitizedTemplates,
            cinemaSearchTemplates: sanitizedCinemaTemplates,
            mangaExtensions: sanitizedExtensions,
            communityLinks: cleanLinks,
            ...(sanitizedAnnouncement ? {announcement: sanitizedAnnouncement} : {}),
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        setSearchTemplates(sanitizeActiveSearchTemplates(sanitizedTemplates));
        setCinemaSearchTemplates(sanitizedCinemaTemplates);
        if (isOwner && extensions !== undefined) {
          setMangaExtensions(sanitizedExtensions);
        }
        void writeStaffLog('Updated source templates');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [
      user,
      isOwner,
      isStaff,
      isBanned,
      cinemaSearchTemplates,
      mangaExtensions,
      communityLinks,
      announcement,
      writeStaffLog,
    ]
  );

  const saveAnnouncement = useCallback(
    async (nextAnnouncement: GlobalAnnouncement) => {
      if (!user || !isAdmin || isBanned) {
        throw new Error('Only Monarch or Sentinel staff can publish announcements.');
      }
      const cleanMsg = nextAnnouncement.message.trim().slice(0, 240);
      const payload: GlobalAnnouncement = {
        message: cleanMsg,
        active: Boolean(nextAnnouncement.active && cleanMsg.length > 0),
        tone: nextAnnouncement.tone || 'crimson',
        updatedBy: currentUserProfile.displayName.slice(0, 80),
        updatedAt: serverTimestamp(),
      };
      try {
        const publicRef = doc(db, 'settings', 'public');
        const publicSnap = await getDoc(publicRef);
        if (publicSnap.exists()) {
          // Scoped update allows both Sentinels (['announcement', 'updatedBy', 'updatedAt']) and Monarch
          await setDoc(
            publicRef,
            {
              announcement: payload,
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            },
            {merge: true}
          );
        } else {
          if (!isOwner) {
            throw new Error('Public settings document must be initialized by the Monarch first.');
          }
          const serializeTemplate = (t: SearchSiteTemplate) => {
            const tracks = deriveTemplateAudioTracks(t);
            const cleanQuality = typeof t.qualityTag === 'string' ? t.qualityTag.trim().slice(0, 80) : '';
            return {
              id: t.id.slice(0, 40),
              name: t.name.slice(0, 60),
              urlTemplate: t.urlTemplate.slice(0, 300),
              ...(t.accentColor ? {accentColor: t.accentColor.slice(0, 24)} : {}),
              languageCategory: tracksToLegacyLanguageCategory(tracks),
              audioTracks: tracks,
              ...(cleanQuality ? {qualityTag: cleanQuality} : {}),
            };
          };
          const existingTemplates = searchTemplates.slice(0, 25).map(serializeTemplate);
          const existingCinemaTemplates = cinemaSearchTemplates.slice(0, 25).map(serializeTemplate);
          const sanitizedExtensions = mangaExtensions.slice(0, 25).map((ext) => ({
            id: ext.id.slice(0, 40),
            name: ext.name.slice(0, 60),
            urlTemplate: ext.urlTemplate.slice(0, 300),
            enabled: Boolean(ext.enabled),
          }));
          await setDoc(publicRef, {
            searchTemplates: existingTemplates,
            cinemaSearchTemplates: existingCinemaTemplates,
            mangaExtensions: sanitizedExtensions,
            communityLinks,
            announcement: payload,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        setAnnouncement(payload.message ? {...payload, updatedAt: Date.now()} : null);
        void writeStaffLog(
          payload.active ? 'Published global announcement' : 'Cleared global announcement',
          cleanMsg.slice(0, 80)
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/public');
      }
    },
    [
      user,
      isAdmin,
      isOwner,
      isBanned,
      currentUserProfile.displayName,
      searchTemplates,
      cinemaSearchTemplates,
      mangaExtensions,
      communityLinks,
      writeStaffLog,
    ]
  );

  const saveCommunityLinks = useCallback(
    async (links: CommunityLinks) => {
      if (!user || !isOwner || isBanned) {
        throw new Error('Only the Monarch (Owner) can update community links.');
      }
      const sanitizeUrl = (raw: string) => {
        const clean = raw.trim().slice(0, 300);
        if (!clean) return '';
        if (!/^(https?:\/\/|tg:\/\/)/i.test(clean)) {
          throw new Error('Community URLs must start with https://, http://, or tg://.');
        }
        return clean;
      };
      const cleanLinks: CommunityLinks = {
        instagram: sanitizeUrl(links.instagram),
        discord: sanitizeUrl(links.discord),
        telegram: sanitizeUrl(links.telegram),
      };
      const serializeTemplate = (t: SearchSiteTemplate) => {
        const tracks = deriveTemplateAudioTracks(t);
        const cleanQuality = typeof t.qualityTag === 'string' ? t.qualityTag.trim().slice(0, 80) : '';
        return {
          id: t.id.slice(0, 40),
          name: t.name.slice(0, 60),
          urlTemplate: t.urlTemplate.slice(0, 300),
          ...(t.accentColor ? {accentColor: t.accentColor.slice(0, 24)} : {}),
          languageCategory: tracksToLegacyLanguageCategory(tracks),
          audioTracks: tracks,
          ...(cleanQuality ? {qualityTag: cleanQuality} : {}),
        };
      };
      const existingTemplates = searchTemplates.slice(0, 25).map(serializeTemplate);
      const existingCinemaTemplates = cinemaSearchTemplates.slice(0, 25).map(serializeTemplate);
      const sanitizedExtensions = mangaExtensions.slice(0, 25).map((ext) => ({
        id: ext.id.slice(0, 40),
        name: ext.name.slice(0, 60),
        urlTemplate: ext.urlTemplate.slice(0, 300),
        enabled: Boolean(ext.enabled),
      }));
      const sanitizedAnnouncement = announcement?.message
        ? {
            message: announcement.message.slice(0, 240),
            active: Boolean(announcement.active),
            ...(announcement.tone ? {tone: announcement.tone} : {}),
            ...(announcement.updatedBy
              ? {updatedBy: String(announcement.updatedBy).slice(0, 80)}
              : {}),
            ...(announcement.updatedAt ? {updatedAt: announcement.updatedAt} : {}),
          }
        : null;
      try {
        const publicRef = doc(db, 'settings', 'public');
        const publicSnap = await getDoc(publicRef);
        if (publicSnap.exists()) {
          await setDoc(
            publicRef,
            {
              communityLinks: cleanLinks,
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            },
            {merge: true}
          );
        } else {
          await setDoc(publicRef, {
            searchTemplates: existingTemplates,
            cinemaSearchTemplates: existingCinemaTemplates,
            mangaExtensions: sanitizedExtensions,
            communityLinks: cleanLinks,
            ...(sanitizedAnnouncement ? {announcement: sanitizedAnnouncement} : {}),
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        setCommunityLinks(cleanLinks);
        void writeStaffLog('Updated Community & Support URLs');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/public');
      }
    },
    [
      user,
      isOwner,
      isBanned,
      searchTemplates,
      cinemaSearchTemplates,
      mangaExtensions,
      announcement,
      writeStaffLog,
    ]
  );

  // Monarch-only: assign up to 2 active Sentinel slots
  const assignSentinel = useCallback(
    async (targetUid: string, label: string, slotIndex?: 0 | 1) => {
      if (!user || !isOwner) {
        throw new Error('Only the Monarch (Owner) can assign Sentinel roles.');
      }
      const cleanUid = targetUid.trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
        throw new Error('Invalid Firebase UID format.');
      }
      if (cleanUid === user.uid) {
        throw new Error('The Monarch already holds full permissions.');
      }

      const wrapStepError = (err: unknown, step: string, fallback: string): Error => {
        const base = formatAuthErrorMessage(err, fallback);
        return new Error(base.includes('[step:') ? base : `${base} [step: ${step}]`);
      };

      const rawBaseSentinels =
        Array.isArray(systemRoles.sentinels) && systemRoles.sentinels.length > 0
          ? systemRoles.sentinels
          : Array.isArray(staffSettings.sentinelUids)
          ? staffSettings.sentinelUids
          : [];
      const activeSlotList = Array.from(
        new Set(
          rawBaseSentinels.filter(
            (id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
          )
        )
      ).slice(0, 2);

      const currentSlots: (string | null)[] = [activeSlotList[0] ?? null, activeSlotList[1] ?? null];
      let targetSlot: 0 | 1;
      if (slotIndex === 0 || slotIndex === 1) {
        targetSlot = slotIndex;
      } else {
        const existingIdx = currentSlots.indexOf(cleanUid);
        if (existingIdx === 0 || existingIdx === 1) {
          targetSlot = existingIdx;
        } else if (!currentSlots[0]) {
          targetSlot = 0;
        } else if (!currentSlots[1]) {
          targetSlot = 1;
        } else {
          throw new Error('Both Sentinel slots (2 / 2) are filled. Revoke a slot first.');
        }
      }

      const previousInSlot = currentSlots[targetSlot];
      const otherSlot = targetSlot === 0 ? 1 : 0;
      if (currentSlots[otherSlot] === cleanUid) {
        currentSlots[otherSlot] = null;
      }
      currentSlots[targetSlot] = cleanUid;
      const nextSentinels = Array.from(
        new Set(
          currentSlots.filter(
            (id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
          )
        )
      ).slice(0, 2);
      const sanitizedBannedUids = Array.from(
        new Set(
          (staffSettings.bannedUids || []).filter(
            (id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
          )
        )
      ).slice(0, 500);

      const cleanLabel = label.trim().slice(0, 80) || `Sentinel ${targetSlot + 1}`;

      if (previousInSlot && previousInSlot !== cleanUid && !nextSentinels.includes(previousInSlot)) {
        await deleteDoc(doc(db, 'admins', previousInSlot)).catch(() => undefined);
        await setDoc(
          doc(db, 'users', previousInSlot),
          {
            role: 'member',
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        ).catch(() => undefined);
        await setDoc(
          doc(db, 'friendProfiles', previousInSlot),
          {
            role: 'member',
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        ).catch(() => undefined);
      }

      try {
        await setDoc(doc(db, 'systemConfig', 'roles'), {
          sentinels: nextSentinels,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw wrapStepError(err, 'systemConfig/roles', 'Failed to update Sentinel roles.');
      }
      try {
        await setDoc(doc(db, 'settings', 'staff'), {
          sentinelUid: nextSentinels[0] || '',
          sentinelUids: nextSentinels,
          bannedUids: sanitizedBannedUids,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw wrapStepError(err, 'settings/staff', 'Failed to update staff settings.');
      }
      try {
        await setDoc(doc(db, 'admins', cleanUid), {
          uid: cleanUid,
          role: 'sentinel',
          label: cleanLabel,
          grantedAt: serverTimestamp(),
        });
      } catch (err) {
        throw wrapStepError(err, 'admins', 'Failed to write Sentinel admin record.');
      }
      await setDoc(
        doc(db, 'users', cleanUid),
        {
          role: 'sentinel',
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      ).catch(() => undefined);
      await setDoc(
        doc(db, 'friendProfiles', cleanUid),
        {
          role: 'sentinel',
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      ).catch(() => undefined);

      setSystemRoles((prev) => ({
        ...prev,
        sentinels: nextSentinels,
        updatedBy: user.uid,
      }));
      setStaffSettings((prev) => ({
        ...prev,
        sentinelUid: nextSentinels[0] || '',
        sentinelUids: nextSentinels,
        bannedUids: sanitizedBannedUids,
        updatedBy: user.uid,
      }));
      setAdminRecords((prev) => {
        const filtered = prev.filter(
          (r) =>
            r.uid !== cleanUid &&
            !(previousInSlot && previousInSlot !== cleanUid && !nextSentinels.includes(previousInSlot) && r.uid === previousInSlot)
        );
        return [...filtered, {uid: cleanUid, role: 'sentinel', label: cleanLabel, grantedAt: Date.now()}];
      });
      setFriendProfiles((prev) => {
        const next = prev.map((fp) => {
          if (fp.uid === cleanUid) return {...fp, role: 'sentinel' as StaffRole};
          if (previousInSlot && previousInSlot !== cleanUid && !nextSentinels.includes(previousInSlot) && fp.uid === previousInSlot) {
            return {...fp, role: 'member' as StaffRole};
          }
          return fp;
        });
        persistFriendProfilesCache(next, user.uid);
        return next;
      });

      void writeStaffLog(
        'Assigned Sentinel role',
        cleanLabel,
        `Slot ${targetSlot + 1} · ${cleanUid}`
      );
    },
    [
      user,
      isOwner,
      systemRoles.sentinels,
      staffSettings.sentinelUids,
      staffSettings.bannedUids,
      writeStaffLog,
    ]
  );

  const revokeStaffRole = useCallback(
    async (targetUid: string) => {
      if (!user || !isOwner) {
        throw new Error('Only the Monarch can revoke Sentinel roles.');
      }
      const cleanUid = targetUid.trim();
      const wrapStepError = (err: unknown, step: string, fallback: string): Error => {
        const base = formatAuthErrorMessage(err, fallback);
        return new Error(base.includes('[step:') ? base : `${base} [step: ${step}]`);
      };

      const rawBaseSentinels =
        Array.isArray(systemRoles.sentinels) && systemRoles.sentinels.length > 0
          ? systemRoles.sentinels
          : Array.isArray(staffSettings.sentinelUids)
          ? staffSettings.sentinelUids
          : [];
      const nextSentinels = Array.from(
        new Set(
          rawBaseSentinels.filter(
            (id): id is string =>
              typeof id === 'string' &&
              /^[a-zA-Z0-9_-]{1,128}$/.test(id) &&
              id !== cleanUid
          )
        )
      ).slice(0, 2);
      const sanitizedBannedUids = Array.from(
        new Set(
          (staffSettings.bannedUids || []).filter(
            (id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
          )
        )
      ).slice(0, 500);

      try {
        await setDoc(doc(db, 'systemConfig', 'roles'), {
          sentinels: nextSentinels,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw wrapStepError(err, 'systemConfig/roles', 'Failed to update Sentinel roles.');
      }
      try {
        await setDoc(doc(db, 'settings', 'staff'), {
          sentinelUid: nextSentinels[0] || '',
          sentinelUids: nextSentinels,
          bannedUids: sanitizedBannedUids,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw wrapStepError(err, 'settings/staff', 'Failed to update staff settings.');
      }
      try {
        await deleteDoc(doc(db, 'admins', cleanUid));
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          throw wrapStepError(err, 'admins', 'Failed to remove Sentinel admin record.');
        }
      }
      await setDoc(
        doc(db, 'users', cleanUid),
        {
          role: 'member',
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      ).catch(() => undefined);
      await setDoc(
        doc(db, 'friendProfiles', cleanUid),
        {
          role: 'member',
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      ).catch(() => undefined);

      setSystemRoles((prev) => ({
        ...prev,
        sentinels: nextSentinels,
        updatedBy: user.uid,
      }));
      setStaffSettings((prev) => ({
        ...prev,
        sentinelUid: nextSentinels[0] || '',
        sentinelUids: nextSentinels,
        bannedUids: sanitizedBannedUids,
        updatedBy: user.uid,
      }));
      setAdminRecords((prev) => prev.filter((r) => r.uid !== cleanUid));
      setFriendProfiles((prev) => {
        const next = prev.map((fp) =>
          fp.uid === cleanUid ? {...fp, role: 'member' as StaffRole} : fp
        );
        persistFriendProfilesCache(next, user.uid);
        return next;
      });

      void writeStaffLog('Revoked Sentinel role', cleanUid);
    },
    [
      user,
      isOwner,
      systemRoles.sentinels,
      staffSettings.sentinelUids,
      staffSettings.bannedUids,
      writeStaffLog,
    ]
  );

  const toggleBanUid = useCallback(
    async (targetUid: string, ban: boolean) => {
      if (!user || !isOwner) {
        throw new Error('Only the Monarch (Owner) can permanently ban or unban accounts.');
      }
      const cleanUid = targetUid.trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid) || cleanUid === user.uid) {
        throw new Error('Enter a valid non-owner Firebase UID.');
      }
      const nextBanned = ban
        ? Array.from(new Set([...staffSettings.bannedUids, cleanUid])).slice(0, 500)
        : staffSettings.bannedUids.filter((id) => id !== cleanUid);

      const ref = doc(db, 'settings', 'staff');
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await setDoc(
          ref,
          {
            bannedUids: nextBanned,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        );
      } else {
        await setDoc(ref, {
          sentinelUid: sentinelUids[0] || '',
          sentinelUids,
          bannedUids: nextBanned,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
      setStaffSettings((prev) => ({
        ...prev,
        bannedUids: nextBanned,
        updatedBy: user.uid,
      }));
      if (ban) {
        setFriendProfiles((prev) => {
          const next = prev.filter((p) => p.uid !== cleanUid);
          persistFriendProfilesCache(next, user.uid);
          return next;
        });
      }
      void writeStaffLog(ban ? 'Banned member UID' : 'Unbanned member UID', cleanUid);
    },
    [user, isOwner, staffSettings.bannedUids, sentinelUids, writeStaffLog]
  );

  const adminDeleteUserAccount = useCallback(
    async (targetUid: string) => {
      if (!user || !isOwner) {
        throw new Error('Only the Monarch (Owner) can permanently delete member accounts.');
      }
      const cleanUid = targetUid.trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid) || cleanUid === user.uid) {
        throw new Error('Enter a valid non-owner Firebase UID.');
      }

      const [userSnap, friendSnap, claimedUsernameSnap] = await Promise.all([
        getDoc(doc(db, 'users', cleanUid)).catch(() => null),
        getDoc(doc(db, 'friendProfiles', cleanUid)).catch(() => null),
        getDocs(query(collection(db, 'usernames'), where('uid', '==', cleanUid))).catch(() => null),
      ]);

      const inMemoryFriend = friendProfiles.find((p) => p.uid === cleanUid);

      const targetName =
        (friendSnap?.exists() && (friendSnap.data() as {displayName?: string}).displayName) ||
        (userSnap?.exists() &&
          ((userSnap.data() as {displayName?: string; name?: string}).displayName ||
            (userSnap.data() as {displayName?: string; name?: string}).name)) ||
        inMemoryFriend?.displayName ||
        cleanUid;

      const usernamesToRelease = new Set<string>();
      const addHandleToRelease = (raw?: string | null) => {
        const normalized = normalizeUsername(raw || '');
        if (/^[a-z0-9_]{3,24}$/.test(normalized)) {
          usernamesToRelease.add(normalized);
        }
      };
      if (userSnap?.exists()) {
        addHandleToRelease((userSnap.data() as {username?: string}).username);
      }
      if (friendSnap?.exists()) {
        addHandleToRelease((friendSnap.data() as {username?: string}).username);
      }
      if (inMemoryFriend?.username) {
        addHandleToRelease(inMemoryFriend.username);
      }
      claimedUsernameSnap?.docs.forEach((d) => addHandleToRelease(d.id));

      const refsToDelete: Array<ReturnType<typeof doc>> = [];

      // 1. Subcollections under users/{cleanUid}
      const subcollections = ['watchlist', 'settings', 'lists', 'friends', 'notifications'] as const;
      const subSnaps = await Promise.all(
        subcollections.map((sub) =>
          getDocs(collection(db, 'users', cleanUid, sub)).catch(() => null)
        )
      );
      subSnaps.forEach((snap) => {
        snap?.docs.forEach((d) => refsToDelete.push(d.ref));
      });
      refsToDelete.push(doc(db, 'users', cleanUid, 'settings', 'app'));

      // 2. Friendships, friend requests, and user social/list docs
      const queryDeletes = await Promise.all([
        getDocs(query(collection(db, 'friend_requests'), where('fromUid', '==', cleanUid))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'friend_requests'), where('toUid', '==', cleanUid))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'friendships'), where('uids', 'array-contains', cleanUid))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'custom_lists'), where('uid', '==', cleanUid))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'shared_watchlists'), where('uid', '==', cleanUid), where('visibility', '==', 'friends'))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'groupWatchlist'), where('uid', '==', cleanUid), where('visibility', '==', 'friends'))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'arena_scores'), where('uid', '==', cleanUid), where('visibility', '==', 'friends'))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'activity'), where('uid', '==', cleanUid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'requests'), where('uid', '==', cleanUid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'polls'), where('uid', '==', cleanUid), where('visibility', '==', 'friends'))).catch(() => null),
        getDocs(query(collection(db, 'broken_link_reports'), where('uid', '==', cleanUid), where('visibility', '==', 'friends'))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'profile_reports'), where('targetUid', '==', cleanUid), where('visibility', '==', 'friends'))).catch(
          () => null
        ),
        getDocs(
          query(collection(db, 'profile_reports'), where('reporterUid', '==', cleanUid), where('visibility', '==', 'friends'))
        ).catch(() => null),
        getDocs(query(collection(db, 'community_chat'), where('uid', '==', cleanUid), where('visibility', '==', 'friends'))).catch(
          () => null
        ),
        getDocs(query(collection(db, 'link_submissions'), where('uid', '==', cleanUid))).catch(
          () => null
        ),
      ]);
      queryDeletes.forEach((snap) => {
        snap?.docs.forEach((d) => refsToDelete.push(d.ref));
      });

      // Merge any in-memory docs belonging to cleanUid in case queries returned partial sets
      friendRequests
        .filter((r) => r.fromUid === cleanUid || r.toUid === cleanUid)
        .forEach((r) => refsToDelete.push(doc(db, 'friend_requests', r.id)));
      friendships
        .filter((f) => f.uids.includes(cleanUid))
        .forEach((f) => refsToDelete.push(doc(db, 'friendships', f.id)));
      customLists
        .filter((l) => l.uid === cleanUid)
        .forEach((l) => refsToDelete.push(doc(db, 'custom_lists', l.id)));
      sharedWatchlists
        .filter((s) => s.uid === cleanUid)
        .forEach((s) => refsToDelete.push(doc(db, 'shared_watchlists', s.id)));
      groupWatchlist
        .filter((g) => g.uid === cleanUid && g.id)
        .forEach((g) => refsToDelete.push(doc(db, 'groupWatchlist', g.id!)));
      arenaScores
        .filter((a) => a.uid === cleanUid)
        .forEach((a) => refsToDelete.push(doc(db, 'arena_scores', a.id)));
      activities
        .filter((a) => a.uid === cleanUid && a.id)
        .forEach((a) => refsToDelete.push(doc(db, 'activity', a.id!)));
      requests
        .filter((r) => r.uid === cleanUid && r.id)
        .forEach((r) => refsToDelete.push(doc(db, 'requests', r.id!)));
      polls
        .filter((p) => p.uid === cleanUid)
        .forEach((p) => refsToDelete.push(doc(db, 'polls', p.id)));
      brokenLinkReports
        .filter((b) => b.uid === cleanUid)
        .forEach((b) => refsToDelete.push(doc(db, 'broken_link_reports', b.id)));
      profileReports
        .filter((r) => r.targetUid === cleanUid || r.reporterUid === cleanUid)
        .forEach((r) => refsToDelete.push(doc(db, 'profile_reports', r.id)));
      linkSubmissions
        .filter((s) => s.uid === cleanUid)
        .forEach((s) => refsToDelete.push(doc(db, 'link_submissions', s.id)));

      // 3. Release username claims immediately (best-effort) & delete root account records
      const validHandlesToRelease = Array.from(usernamesToRelease).filter((u) =>
        /^[a-z0-9_]{3,24}$/.test(u)
      );
      if (validHandlesToRelease.length > 0) {
        await Promise.allSettled(
          validHandlesToRelease.map((u) =>
            deleteDoc(doc(db, 'usernames', u)).catch(() => undefined)
          )
        );
      }
      validHandlesToRelease.forEach((u) => refsToDelete.push(doc(db, 'usernames', u)));
      refsToDelete.push(doc(db, 'referrals', cleanUid));
      refsToDelete.push(doc(db, 'friendProfiles', cleanUid));
      refsToDelete.push(doc(db, 'users', cleanUid));
      refsToDelete.push(doc(db, 'admins', cleanUid));

      // Deduplicate and execute batched deletes (falling back to individual deleteDoc per ref if any batch rule fails)
      const uniqueRefMap = new Map<string, ReturnType<typeof doc>>();
      refsToDelete.forEach((r) => uniqueRefMap.set(r.path, r));
      const uniqueRefs = Array.from(uniqueRefMap.values());
      for (let i = 0; i < uniqueRefs.length; i += 400) {
        const chunk = uniqueRefs.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((ref) => batch.delete(ref));
        try {
          await batch.commit();
        } catch {
          await Promise.allSettled(chunk.map((ref) => deleteDoc(ref)));
        }
      }

      const wrapDeleteStepError = (err: unknown, step: string, fallback: string): Error => {
        const base = formatAuthErrorMessage(err, fallback);
        return new Error(base.includes('[step:') ? base : `${base} [step: ${step}]`);
      };
      const rawDeleteBaseSentinels =
        Array.isArray(systemRoles.sentinels) && systemRoles.sentinels.length > 0
          ? systemRoles.sentinels
          : Array.isArray(staffSettings.sentinelUids)
          ? staffSettings.sentinelUids
          : [];
      const nextSentinels = Array.from(
        new Set(
          rawDeleteBaseSentinels.filter(
            (id): id is string =>
              typeof id === 'string' &&
              /^[a-zA-Z0-9_-]{1,128}$/.test(id) &&
              id !== cleanUid
          )
        )
      ).slice(0, 2);
      const nextBanned = Array.from(
        new Set(
          [...(staffSettings.bannedUids || []), cleanUid].filter(
            (id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
          )
        )
      ).slice(0, 500);
      const nextDeleted = Array.from(
        new Set(
          [...(deletedUids || []), cleanUid].filter(
            (id): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
          )
        )
      ).slice(0, 500);

      try {
        await setDoc(doc(db, 'systemConfig', 'roles'), {
          sentinels: nextSentinels,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw wrapDeleteStepError(err, 'systemConfig/roles', 'Failed to update Sentinel roles.');
      }
      try {
        await setDoc(doc(db, 'settings', 'staff'), {
          sentinelUid: nextSentinels[0] || '',
          sentinelUids: nextSentinels,
          bannedUids: nextBanned,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw wrapDeleteStepError(err, 'settings/staff', 'Failed to update staff settings.');
      }
      try {
        await setDoc(doc(db, 'system', 'deleted_users'), {
          deletedUids: nextDeleted,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        throw wrapDeleteStepError(
          err,
          'system/deleted_users',
          'Failed to record deleted user tombstone.'
        );
      }

      setDeletedUids(nextDeleted);
      setStaffSettings((prev) => ({
        ...prev,
        sentinelUid: nextSentinels[0] || '',
        sentinelUids: nextSentinels,
        bannedUids: nextBanned,
        updatedBy: user.uid,
      }));
      setSystemRoles((prev) => ({
        ...prev,
        sentinels: nextSentinels,
        updatedBy: user.uid,
      }));
      setAdminRecords((prev) => prev.filter((r) => r.uid !== cleanUid));
      setFriendProfiles((prev) => {
        const next = prev.filter((p) => p.uid !== cleanUid);
        persistFriendProfilesCache(next, user.uid);
        return next;
      });
      setFriendships((prev) => prev.filter((f) => !f.uids.includes(cleanUid)));
      setFriendRequests((prev) =>
        prev.filter((r) => r.fromUid !== cleanUid && r.toUid !== cleanUid)
      );
      setGroupWatchlist((prev) => prev.filter((g) => g.uid !== cleanUid));
      setActivities((prev) => prev.filter((a) => a.uid !== cleanUid));
      setRequests((prev) => prev.filter((r) => r.uid !== cleanUid));
      setPolls((prev) => prev.filter((p) => p.uid !== cleanUid));
      setBrokenLinkReports((prev) => prev.filter((b) => b.uid !== cleanUid));
      setProfileReports((prev) =>
        prev.filter((r) => r.targetUid !== cleanUid && r.reporterUid !== cleanUid)
      );
      setCustomLists((prev) => prev.filter((l) => l.uid !== cleanUid));
      setSharedWatchlists((prev) => prev.filter((s) => s.uid !== cleanUid));
      setArenaScores((prev) => prev.filter((a) => a.uid !== cleanUid));
      setLinkSubmissions((prev) => prev.filter((s) => s.uid !== cleanUid));

      void writeStaffLog('Permanently deleted user account', targetName, cleanUid);
    },
    [
      user,
      isOwner,
      friendProfiles,
      friendRequests,
      friendships,
      customLists,
      sharedWatchlists,
      groupWatchlist,
      arenaScores,
      activities,
      requests,
      polls,
      brokenLinkReports,
      profileReports,
      linkSubmissions,
      systemRoles.sentinels,
      staffSettings.sentinelUids,
      staffSettings.bannedUids,
      deletedUids,
      writeStaffLog,
    ]
  );

  const adminUpdateMemberIdentity = useCallback(
    async (
      targetUid: string,
      input: {displayName?: string; username?: string; forceTransferUsername?: boolean}
    ) => {
      if (!user || !isOwner) {
        throw new Error('Only the Monarch (Owner) can edit member names or @handles.');
      }
      const cleanUid = targetUid.trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
        throw new Error('Invalid Firebase UID.');
      }

      const cleanDisplayName =
        input.displayName !== undefined ? input.displayName.trim().slice(0, 80) : undefined;
      if (cleanDisplayName !== undefined && !cleanDisplayName) {
        throw new Error('Display name cannot be empty.');
      }

      const hasHandleInput = input.username !== undefined;
      const cleanHandle = hasHandleInput ? normalizeUsername(input.username || '') : undefined;
      if (cleanHandle && !/^[a-z0-9_]{3,24}$/.test(cleanHandle)) {
        throw new Error('Handle must be 3–24 lowercase letters, numbers, or underscores.');
      }

      const [userSnap, friendSnap, claimedSnap] = await Promise.all([
        getDoc(doc(db, 'users', cleanUid)).catch(() => null),
        getDoc(doc(db, 'friendProfiles', cleanUid)).catch(() => null),
        getDocs(query(collection(db, 'usernames'), where('uid', '==', cleanUid))).catch(() => null),
      ]);

      const oldUserHandle = userSnap?.exists()
        ? normalizeUsername(String((userSnap.data() as {username?: string}).username || ''))
        : '';
      const oldFriendHandle = friendSnap?.exists()
        ? normalizeUsername(String((friendSnap.data() as {username?: string}).username || ''))
        : '';

      if (cleanHandle !== undefined) {
        if (cleanHandle) {
          const handleRef = doc(db, 'usernames', cleanHandle);
          const handleSnap = await getDoc(handleRef).catch(() => null);
          if (handleSnap?.exists()) {
            const ownerUid = String((handleSnap.data() as {uid?: string}).uid || '');
            if (ownerUid && ownerUid !== cleanUid) {
              if (!input.forceTransferUsername) {
                throw new Error(
                  `@${cleanHandle} is currently claimed by ${ownerUid}. Enable Force-Transfer to reassign it.`
                );
              }
              await Promise.all([
                setDoc(
                  doc(db, 'users', ownerUid),
                  {username: '', updatedAt: serverTimestamp()},
                  {merge: true}
                ).catch(() => undefined),
                setDoc(
                  doc(db, 'friendProfiles', ownerUid),
                  {username: '', updatedAt: serverTimestamp()},
                  {merge: true}
                ).catch(() => undefined),
              ]);
              setFriendProfiles((prev) =>
                prev.map((fp) => (fp.uid === ownerUid ? {...fp, username: ''} : fp))
              );
            }
          }
          await setDoc(handleRef, {
            uid: cleanUid,
            username: cleanHandle,
            updatedAt: serverTimestamp(),
          });
        }

        const oldHandlesToRemove = new Set<string>();
        if (oldUserHandle && oldUserHandle !== cleanHandle) oldHandlesToRemove.add(oldUserHandle);
        if (oldFriendHandle && oldFriendHandle !== cleanHandle) oldHandlesToRemove.add(oldFriendHandle);
        claimedSnap?.docs.forEach((d) => {
          if (d.id !== cleanHandle) oldHandlesToRemove.add(d.id);
        });
        await Promise.allSettled(
          Array.from(oldHandlesToRemove)
            .filter((h) => /^[a-z0-9_]{3,24}$/.test(h))
            .map((h) => deleteDoc(doc(db, 'usernames', h)))
        );
      }

      const userPatch: Record<string, unknown> = {updatedAt: serverTimestamp()};
      const friendPatch: Record<string, unknown> = {updatedAt: serverTimestamp()};
      if (cleanDisplayName !== undefined) {
        userPatch.displayName = cleanDisplayName;
        userPatch.name = cleanDisplayName;
        friendPatch.displayName = cleanDisplayName;
      }
      if (cleanHandle !== undefined) {
        userPatch.username = cleanHandle;
        friendPatch.username = cleanHandle;
      }

      if (userSnap?.exists()) {
        await setDoc(doc(db, 'users', cleanUid), userPatch, {merge: true});
      }
      if (friendSnap?.exists() || cleanUid === user.uid) {
        await setDoc(
          doc(db, 'friendProfiles', cleanUid),
          {
            uid: cleanUid,
            ...friendPatch,
          },
          {merge: true}
        );
      }

      setFriendProfiles((prev) => {
        const next = prev.map((fp) =>
          fp.uid === cleanUid
            ? {
                ...fp,
                ...(cleanDisplayName !== undefined ? {displayName: cleanDisplayName} : {}),
                ...(cleanHandle !== undefined ? {username: cleanHandle} : {}),
              }
            : fp
        );
        persistFriendProfilesCache(next, user.uid);
        return next;
      });

      if (cleanUid === user.uid) {
        setLocalProfileMeta((prev) => ({
          ...prev,
          ...(cleanDisplayName !== undefined ? {displayName: cleanDisplayName} : {}),
          ...(cleanHandle !== undefined ? {username: cleanHandle} : {}),
        }));
        setUserPrivateDoc((prev) => ({
          ...(prev || {}),
          ...(cleanDisplayName !== undefined ? {displayName: cleanDisplayName, name: cleanDisplayName} : {}),
          ...(cleanHandle !== undefined ? {username: cleanHandle} : {}),
        }));
        if (cleanDisplayName !== undefined && auth.currentUser) {
          await updateProfile(auth.currentUser, {displayName: cleanDisplayName}).catch(() => undefined);
          setUser(auth.currentUser);
          setAuthRefreshTick((t) => t + 1);
        }
      }

      void writeStaffLog(
        'Updated member identity',
        cleanDisplayName || cleanUid,
        cleanHandle !== undefined ? `@${cleanHandle || 'cleared'}` : cleanUid
      );
      return {
        displayName: cleanDisplayName ?? '',
        username: cleanHandle ?? '',
      };
    },
    [user, isOwner, writeStaffLog]
  );

  const reportUserProfile = useCallback(
    async (
      target: {uid: string; displayName: string; mood?: string},
      reason: string
    ): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in to report offensive profiles.');
        return false;
      }
      if (isBanned || !target.uid || target.uid === user.uid) return false;
      const id = makeReverseChronoId('prep', user.uid);
      const path = `profile_reports/${id}`;
      try {
        await setDoc(doc(db, 'profile_reports', id), {
          id,
          reporterUid: user.uid,
          reporterName: currentUserProfile.displayName.slice(0, 80),
          targetUid: target.uid,
          targetDisplayName: (target.displayName || 'Ryuxy Member').slice(0, 80),
          ...(target.mood?.trim() ? {targetMood: target.mood.trim().slice(0, 120)} : {}),
          reason: reason.trim().slice(0, 300) || 'Inappropriate display name or bio',
          status: 'Open',
          visibility: 'friends',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfileReports((prev) => [
          {
            id,
            reporterUid: user.uid,
            reporterName: currentUserProfile.displayName.slice(0, 80),
            targetUid: target.uid,
            targetDisplayName: (target.displayName || 'Ryuxy Member').slice(0, 80),
            ...(target.mood?.trim() ? {targetMood: target.mood.trim().slice(0, 120)} : {}),
            reason: reason.trim().slice(0, 300) || 'Inappropriate display name or bio',
            status: 'Open',
            visibility: 'friends',
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
          ...prev.filter((r) => r.id !== id),
        ]);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, isBanned, requestSignIn, currentUserProfile.displayName]
  );

  const resolveProfileReport = useCallback(
    async (reportId: string) => {
      if (!user || !isStaff || isBanned) return;
      await setDoc(
        doc(db, 'profile_reports', reportId),
        {
          status: 'Resolved',
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      );
      setProfileReports((prev) =>
        prev.map((r) => (r.id === reportId ? {...r, status: 'Resolved', updatedAt: Date.now()} : r))
      );
      void writeStaffLog('Resolved profile report', reportId);
    },
    [user, isStaff, isBanned, writeStaffLog]
  );

  const moderateUserProfile = useCallback(
    async (
      targetUid: string,
      options: {resetName?: boolean; clearBio?: boolean; reportId?: string}
    ) => {
      if (!user || !isStaff || isBanned) {
        throw new Error('Only Monarch or Sentinel staff can moderate user profiles.');
      }
      const cleanUid = targetUid.trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
        throw new Error('Invalid member UID.');
      }
      const targetFriend = friendProfiles.find((f) => f.uid === cleanUid);
      if (
        !isOwner &&
        (targetFriend?.role === 'owner' || targetFriend?.role === 'monarch')
      ) {
        throw new Error('Sentinels cannot moderate the Monarch profile.');
      }
      if (!options.resetName && !options.clearBio) return;

      const friendPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (options.resetName) {
        friendPatch.displayName = 'Ryuxy Member';
      }
      if (options.clearBio) {
        friendPatch.mood = '';
        friendPatch.bio = '';
        friendPatch.favoriteCharacter = '';
      }

      const friendRef = doc(db, 'friendProfiles', cleanUid);
      const friendSnap = await getDoc(friendRef);
      if (friendSnap.exists()) {
        await setDoc(friendRef, friendPatch, {merge: true});
      }

      if (options.resetName) {
        await setDoc(
          doc(db, 'users', cleanUid),
          {
            displayName: 'Ryuxy Member',
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        ).catch(() => undefined);
      }

      setFriendProfiles((prev) => {
        const next = prev.map((fp) =>
          fp.uid === cleanUid
            ? {
                ...fp,
                ...(options.resetName ? {displayName: 'Ryuxy Member'} : {}),
                ...(options.clearBio ? {mood: '', favoriteCharacter: ''} : {}),
              }
            : fp
        );
        persistFriendProfilesCache(next, user.uid);
        return next;
      });

      const matchingOpenReports = profileReports.filter(
        (r) => r.status === 'Open' && (r.targetUid === cleanUid || r.id === options.reportId)
      );
      await Promise.allSettled(
        matchingOpenReports.map((r) =>
          setDoc(
            doc(db, 'profile_reports', r.id),
            {
              status: 'Resolved',
              updatedAt: serverTimestamp(),
            },
            {merge: true}
          )
        )
      );
      if (matchingOpenReports.length > 0) {
        const resolvedSet = new Set(matchingOpenReports.map((r) => r.id));
        setProfileReports((prev) =>
          prev.map((r) => (resolvedSet.has(r.id) ? {...r, status: 'Resolved', updatedAt: Date.now()} : r))
        );
      }

      const actionLabel =
        options.resetName && options.clearBio
          ? 'Reset profile name & bio'
          : options.resetName
          ? 'Reset offensive profile name'
          : 'Cleared offensive profile bio';
      void writeStaffLog(
        actionLabel,
        targetFriend?.displayName || cleanUid,
        cleanUid
      );
    },
    [user, isStaff, isOwner, isBanned, friendProfiles, profileReports, writeStaffLog]
  );

  const pinHeroSpotlight = useCallback(
    async (input: {
      anilistId: number;
      title: string;
      mediaType: MediaType;
      coverImage?: string;
      bannerImage?: string;
      customTagline?: string;
    }) => {
      if (!user || !isOwner) {
        throw new Error('Only the Monarch can pin the Featured Hero Spotlight.');
      }
      const cleanId = Math.max(1, Math.round(Number(input.anilistId) || 0));
      const cleanTitle = input.title.trim().slice(0, 240);
      if (!cleanId || !cleanTitle) {
        throw new Error('Valid AniList ID and title are required.');
      }
      await setDoc(doc(db, 'systemConfig', 'spotlight'), {
        anilistId: cleanId,
        title: cleanTitle,
        mediaType: input.mediaType,
        ...(input.coverImage ? {coverImage: input.coverImage.slice(0, 500)} : {}),
        ...(input.bannerImage ? {bannerImage: input.bannerImage.slice(0, 500)} : {}),
        ...(input.customTagline?.trim()
          ? {customTagline: input.customTagline.trim().slice(0, 200)}
          : {}),
        active: true,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      const nextSpotlight: HeroSpotlightOverride = {
        anilistId: cleanId,
        title: cleanTitle,
        mediaType: input.mediaType,
        ...(input.coverImage ? {coverImage: input.coverImage.slice(0, 500)} : {}),
        ...(input.bannerImage ? {bannerImage: input.bannerImage.slice(0, 500)} : {}),
        ...(input.customTagline?.trim()
          ? {customTagline: input.customTagline.trim().slice(0, 200)}
          : {}),
        active: true,
        updatedBy: user.uid,
        updatedAt: Date.now(),
      };
      setSpotlightOverride(nextSpotlight);
      void writeStaffLog('Pinned Featured Hero Spotlight', cleanTitle);
    },
    [user, isOwner, writeStaffLog]
  );

  const clearHeroSpotlight = useCallback(async () => {
    if (!user || !isOwner) {
      throw new Error('Only the Monarch can clear the Featured Hero Spotlight.');
    }
    await deleteDoc(doc(db, 'systemConfig', 'spotlight')).catch(() => undefined);
    setSpotlightOverride(null);
    void writeStaffLog('Cleared Featured Hero Spotlight');
  }, [user, isOwner, writeStaffLog]);

  const fetchMonarchTelemetry = useCallback(async (): Promise<MonarchTelemetry> => {
    const pendingBrokenLinks = brokenLinkReports.filter((r) => r.status === 'Open').length;
    if (!user || !isOwner) {
      return {
        totalUsers: friendProfiles.length,
        activeTodayCount: 0,
        pendingBrokenLinks,
      };
    }
    const today = getTodayDateString();
    let totalUsers = friendProfiles.length;
    let activeTodayCount = friendProfiles.filter((f) => f.lastActiveDate === today).length;
    try {
      const [totalSnap, activeSnap] = await Promise.all([
        getCountFromServer(collection(db, 'users')),
        getCountFromServer(query(collection(db, 'users'), where('lastActiveDate', '==', today))),
      ]);
      totalUsers = Math.max(totalUsers, totalSnap.data().count);
      activeTodayCount = Math.max(activeTodayCount, activeSnap.data().count);
    } catch {
      // fallback to friendProfiles snapshot count
    }
    return {
      totalUsers,
      activeTodayCount,
      pendingBrokenLinks,
    };
  }, [user, isOwner, brokenLinkReports, friendProfiles]);

  // Custom colored emoji lists
  const createCustomList = useCallback(
    async (input: {
      name: string;
      emoji: string;
      accentColor: string;
      visibility: 'private' | 'friends';
    }): Promise<CustomList | null> => {
      if (!user) {
        requestSignIn('Sign in to create custom lists.');
        return null;
      }
      if (isBanned) return null;
      const cleanName = input.name.trim().slice(0, 60);
      if (!cleanName) throw new Error('List name is required.');
      const id = `lst_${user.uid.slice(0, 6)}_${Date.now().toString(36)}`;
      const payload: Omit<CustomList, 'id'> = {
        uid: user.uid,
        userName: currentUserProfile.displayName.slice(0, 80),
        name: cleanName,
        emoji: (input.emoji || '✨').slice(0, 16),
        accentColor: (input.accentColor || '#E11D48').slice(0, 24),
        visibility: input.visibility === 'friends' ? 'friends' : 'private',
        anilistIds: [],
      };
      await setDoc(doc(db, 'custom_lists', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const created: CustomList = {id, ...payload, updatedAt: Date.now()};
      setCustomLists((prev) => {
        const next = [created, ...prev.filter((l) => l.id !== id)];
        persistCustomListsCache(next.filter((l) => l.uid === user.uid), user.uid);
        return next;
      });
      return created;
    },
    [user, isBanned, requestSignIn, currentUserProfile.displayName]
  );

  const toggleItemInCustomList = useCallback(
    async (listId: string, anilistId: number) => {
      if (!user || isBanned) return;
      const target = customLists.find((l) => l.id === listId && l.uid === user.uid);
      if (!target) return;
      const exists = target.anilistIds.includes(anilistId);
      const nextIds = exists
        ? target.anilistIds.filter((id) => id !== anilistId)
        : [...target.anilistIds, anilistId].slice(0, 250);
      await setDoc(
        doc(db, 'custom_lists', listId),
        {
          anilistIds: nextIds,
          updatedAt: serverTimestamp(),
        },
        {merge: true}
      );
      setCustomLists((prev) => {
        const next = prev.map((l) =>
          l.id === listId ? {...l, anilistIds: nextIds, updatedAt: Date.now()} : l
        );
        persistCustomListsCache(next.filter((l) => l.uid === user.uid), user.uid);
        return next;
      });
    },
    [user, isBanned, customLists]
  );

  const deleteCustomList = useCallback(
    async (listId: string) => {
      if (!user || isBanned) return;
      await deleteDoc(doc(db, 'custom_lists', listId));
      setCustomLists((prev) => {
        const next = prev.filter((l) => l.id !== listId);
        persistCustomListsCache(next.filter((l) => l.uid === user.uid), user.uid);
        return next;
      });
    },
    [user, isBanned]
  );

  // Collaborative Shared Watchlists
  const createSharedWatchlist = useCallback(
    async (input: {
      title: string;
      description?: string;
      initialItem?: {anilistId: number; title: string; coverImage?: string; mediaType?: MediaType};
    }) => {
      if (!user) {
        requestSignIn('Sign in to create a shared group watchlist.');
        return;
      }
      if (isBanned) return;
      const title = input.title.trim().slice(0, 100);
      if (!title) throw new Error('Shared list title is required.');
      const id = `swl_${user.uid.slice(0, 6)}_${Date.now().toString(36)}`;
      const entries = input.initialItem
        ? [
            {
              anilistId: Number(input.initialItem.anilistId),
              title: input.initialItem.title.slice(0, 180),
              ...(input.initialItem.coverImage
                ? {coverImage: input.initialItem.coverImage.slice(0, 500)}
                : {}),
              ...(input.initialItem.mediaType ? {mediaType: input.initialItem.mediaType} : {}),
              addedByUid: user.uid,
              addedByName: currentUserProfile.displayName.slice(0, 80),
            },
          ]
        : [];
      const cleanDesc = input.description?.trim() ? input.description.trim().slice(0, 240) : undefined;
      await setDoc(doc(db, 'shared_watchlists', id), {
        uid: user.uid,
        userName: currentUserProfile.displayName.slice(0, 80),
        title,
        ...(cleanDesc ? {description: cleanDesc} : {}),
        entries,
        visibility: 'friends',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSharedWatchlists((prev) => [
        {
          id,
          uid: user.uid,
          userName: currentUserProfile.displayName.slice(0, 80),
          title,
          ...(cleanDesc ? {description: cleanDesc} : {}),
          entries,
          visibility: 'friends',
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        ...prev.filter((s) => s.id !== id),
      ]);
    },
    [user, isBanned, requestSignIn, currentUserProfile.displayName]
  );

  const addToSharedWatchlist = useCallback(
    async (
      listId: string,
      item: {anilistId: number; title: string; coverImage?: string; mediaType?: MediaType}
    ) => {
      if (!user || isBanned) return;
      let nextEntries: SharedWatchlist['entries'] | null = null;
      await runTransaction(db, async (tx) => {
        const listRef = doc(db, 'shared_watchlists', listId);
        const snap = await tx.get(listRef);
        if (!snap.exists()) return;
        const data = snap.data() as SharedWatchlist;
        const currentEntries = Array.isArray(data.entries) ? data.entries : [];
        if (currentEntries.some((e) => e.anilistId === item.anilistId)) {
          nextEntries = currentEntries;
          return;
        }
        nextEntries = [
          ...currentEntries,
          {
            anilistId: item.anilistId,
            title: item.title.slice(0, 180),
            ...(item.coverImage ? {coverImage: item.coverImage.slice(0, 500)} : {}),
            ...(item.mediaType ? {mediaType: item.mediaType} : {}),
            addedByUid: user.uid,
            addedByName: currentUserProfile.displayName.slice(0, 80),
          },
        ].slice(0, 60);
        tx.update(listRef, {
          entries: nextEntries,
          updatedAt: serverTimestamp(),
        });
      });
      if (nextEntries !== null) {
        const updatedEntries = nextEntries;
        setSharedWatchlists((prev) =>
          prev.map((s) =>
            s.id === listId ? {...s, entries: updatedEntries, updatedAt: Date.now()} : s
          )
        );
      }
    },
    [user, isBanned, currentUserProfile.displayName]
  );

  const removeFromSharedWatchlist = useCallback(
    async (listId: string, anilistId: number) => {
      if (!user || isBanned) return;
      let nextEntries: SharedWatchlist['entries'] | null = null;
      await runTransaction(db, async (tx) => {
        const listRef = doc(db, 'shared_watchlists', listId);
        const snap = await tx.get(listRef);
        if (!snap.exists()) return;
        const data = snap.data() as SharedWatchlist;
        const currentEntries = Array.isArray(data.entries) ? data.entries : [];
        nextEntries = currentEntries.filter((e) => e.anilistId !== anilistId);
        tx.update(listRef, {
          entries: nextEntries,
          updatedAt: serverTimestamp(),
        });
      });
      if (nextEntries !== null) {
        const updatedEntries = nextEntries;
        setSharedWatchlists((prev) =>
          prev.map((s) =>
            s.id === listId ? {...s, entries: updatedEntries, updatedAt: Date.now()} : s
          )
        );
      }
    },
    [user, isBanned]
  );

  const deleteSharedWatchlist = useCallback(
    async (listId: string) => {
      if (!user || isBanned) return;
      await deleteDoc(doc(db, 'shared_watchlists', listId));
      setSharedWatchlists((prev) => prev.filter((s) => s.id !== listId));
    },
    [user, isBanned]
  );

  // Real-time Community Chat
  const sendCommunityMessage = useCallback(
    async (input: {
      text: string;
      replyTo?: CommunityMessage | null;
      attachedMedia?: CommunityMessage['attachedMedia'];
    }): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in to chat in the Ryuxy Community Hub.');
        return false;
      }
      if (isBanned) return false;
      const cleanText = input.text.trim().slice(0, 1000);
      if (!cleanText) return false;

      const id = makeReverseChronoId('msg', user.uid);
      const effXp = computeEffectiveXp(xpStats);
      const {level} = computeLifetimeLevel(effXp.lifetimeXp);
      const photo = sanitizeAvatarString(currentUserProfile.photoURL);

      const effectiveChatRole = getEffectiveUserRole(user.uid, userRole, {
        isOwner,
        isAdmin,
        sentinelUids,
        staffSettings,
      });

      const attachedMediaPayload = input.attachedMedia
        ? {
            anilistId: Math.max(1, Math.floor(Number(input.attachedMedia.anilistId) || 1)),
            title: String(input.attachedMedia.title || 'Recommended Title').trim().slice(0, 180),
            ...(input.attachedMedia.coverImage
              ? {coverImage: String(input.attachedMedia.coverImage).slice(0, 500)}
              : {}),
            ...(input.attachedMedia.mediaType
              ? {mediaType: input.attachedMedia.mediaType}
              : {}),
          }
        : undefined;

      await setDoc(doc(db, 'community_chat', id), {
        uid: user.uid,
        userName: currentUserProfile.displayName.slice(0, 80),
        ...(photo ? {userPhoto: photo} : {}),
        userRole: effectiveChatRole,
        lifetimeLevel: level,
        text: cleanText,
        ...(input.replyTo
          ? {
              replyToId: input.replyTo.id.slice(0, 128),
              replyPreview: `${input.replyTo.userName}: ${input.replyTo.text}`.slice(0, 180),
            }
          : {}),
        ...(attachedMediaPayload ? {attachedMedia: attachedMediaPayload} : {}),
        visibility: 'friends',
        createdAt: serverTimestamp(),
      });
      return true;
    },
    [
      user,
      isBanned,
      requestSignIn,
      xpStats,
      currentUserProfile,
      userRole,
      isOwner,
      isAdmin,
      sentinelUids,
      staffSettings,
    ]
  );

  const awardArenaXp = useCallback(
    async (xpDelta: number) => {
      if (xpDelta <= 0) return;
      const nextXp = computeNextXpStats(xpDelta);
      if (user && !isBanned) {
        await syncFriendProfileStats(user, Object.values(watchlistRef.current), nextXp);
      }
    },
    [user, isBanned, computeNextXpStats, syncFriendProfileStats]
  );

  const awardTitleRatingXp = useCallback(
    async (mediaKey: string): Promise<boolean> => {
      const curKeys = userSettingsRef.current.ratedTitleKeys || [];
      const evalResult = evaluateOneTimeRatingXp(curKeys, mediaKey, XP_RATE_TITLE);
      if (!evalResult.isFirstTime) return false;
      void persistUserSettings(
        (prev) => ({
          ...prev,
          ratedTitleKeys: Array.from(new Set([...(prev.ratedTitleKeys || []), mediaKey])),
        }),
        user
      );
      const nextXp = computeNextXpStats(evalResult.xpAwarded);
      showToast(`+${XP_RATE_TITLE} XP for rating this title!`, 'success');
      if (user && !isBanned) {
        void syncFriendProfileStats(user, Object.values(watchlistRef.current), nextXp).catch(
          () => undefined
        );
      }
      return true;
    },
    [user, isBanned, persistUserSettings, computeNextXpStats, syncFriendProfileStats, showToast]
  );

  const awardEpisodeRatingXp = useCallback(
    async (mediaKey: string, epKey: string): Promise<boolean> => {
      const compositeKey = `${mediaKey}__${epKey}`;
      const curKeys = userSettingsRef.current.ratedEpisodeKeys || [];
      const evalResult = evaluateOneTimeRatingXp(curKeys, compositeKey, XP_RATE_EPISODE);
      if (!evalResult.isFirstTime) return false;
      void persistUserSettings(
        (prev) => ({
          ...prev,
          ratedEpisodeKeys: Array.from(new Set([...(prev.ratedEpisodeKeys || []), compositeKey])),
        }),
        user
      );
      const nextXp = computeNextXpStats(evalResult.xpAwarded);
      showToast(`+${XP_RATE_EPISODE} XP for rating this episode!`, 'success');
      if (user && !isBanned) {
        void syncFriendProfileStats(user, Object.values(watchlistRef.current), nextXp).catch(
          () => undefined
        );
      }
      return true;
    },
    [user, isBanned, persistUserSettings, computeNextXpStats, syncFriendProfileStats, showToast]
  );

  const setEpisodeRating = useCallback(
    async (anilistId: number, epKey: string, rating: number | null) => {
      const existing = watchlistRef.current[anilistId];
      if (!existing) return;
      const nextMap: Record<string, number> = {...(existing.episodeRatings || {})};
      if (typeof rating === 'number' && Number.isFinite(rating) && rating >= 1 && rating <= 10) {
        nextMap[epKey] = Math.round(rating);
      } else {
        delete nextMap[epKey];
      }
      const nextEntry: WatchlistEntry = {
        ...existing,
        episodeRatings: nextMap,
        updatedAt: Date.now(),
      };
      const nextAll = {...watchlistRef.current, [anilistId]: nextEntry};
      watchlistRef.current = nextAll;
      setWatchlist(nextAll);
      persistWatchlistCache(nextAll, user?.uid);
      if (user && !isBanned) {
        try {
          await setDoc(
            doc(db, 'users', user.uid, 'watchlist', String(anilistId)),
            {episodeRatings: nextMap, updatedAt: serverTimestamp()},
            {merge: true}
          );
        } catch {
          // Safe fallback: persisted locally and synced on next write
        }
      }
    },
    [user, isBanned]
  );

  const recalculateXp = useCallback(async (): Promise<{
    lifetimeXP: number;
    breakdown: string;
  }> => {
    const entries = Object.values(watchlistRef.current);
    let progressTotal = 0;
    let completionTotal = 0;
    const freshLedger: Record<string, XpLedgerEntry> = {};

    for (const entry of entries) {
      const isBook = isBookMedia({id: entry.anilistId, type: entry.mediaType, format: entry.format});
      const isCinema = !isBook && isCinemaMedia({id: entry.anilistId, type: entry.mediaType});
      const isManga =
        !isBook && !isCinema && (entry.mediaType === 'MANGA' || entry.format === 'MANGA');
      const isCinemaMovie = isCinema && entry.format === 'MOVIE';
      const mediaType: MediaType = isBook ? 'BOOK' : isCinema ? 'CINEMA' : isManga ? 'MANGA' : 'ANIME';
      const eps = Math.max(0, Math.round(entry.episodesWatched || 0));
      const pXp = isCinemaMovie ? 0 : eps * getXpPerUnit(mediaType, isCinemaMovie);
      const completed = Boolean(entry.completionXpAwarded || entry.status === 'completed');
      const cXp = completed ? getCompletionBonusXp(mediaType, isCinemaMovie) : 0;

      progressTotal += pXp;
      completionTotal += cXp;

      const seasonNumber = inferSeasonNumber(entry.title);
      const ledgerKey = `media_${entry.anilistId}_s${seasonNumber}`;
      freshLedger[ledgerKey] = {
        key: ledgerKey,
        anilistId: entry.anilistId,
        mediaType,
        seasonNumber,
        progressXp: pXp,
        completionXp: cXp,
        updatedAt: Date.now(),
      };
    }

    const approvedLinksCount = user
      ? linkSubmissions.filter((s) => s.uid === user.uid && s.status === 'approved').length
      : 0;
    const linksXp = approvedLinksCount * XP_APPROVED_LINK;

    let streakXpFromCurrent = 0;
    const streakDays = Math.max(0, xpStats.dailyStreak || 0);
    for (let d = 1; d <= streakDays; d += 1) {
      streakXpFromCurrent += computeStreakMilestoneXp(d);
    }
    const currentSettings = userSettingsRef.current;
    const streakXp = Math.max(
      streakXpFromCurrent,
      Math.round(currentSettings.highestRewardedProgress?.['_streak_milestone_xp'] || 0)
    );

    const scoreRows: ArenaHighScore[] = [...arenaScores];
    if (user) {
      try {
        const ownScoresSnap = await getDocs(
          query(
            collection(db, 'arena_scores'),
            where('uid', '==', user.uid),
            where('visibility', '==', 'friends'),
            limit(200)
          )
        );
        ownScoresSnap.forEach((docSnap) => {
          scoreRows.push({
            ...(docSnap.data() as ArenaHighScore),
            id: docSnap.id,
          });
        });
      } catch {
        // Fallback cleanly to in-memory arenaScores when offline
      }
    }

    const triviaByDate = new Map<string, number>();
    if (
      currentSettings.triviaDaily?.dateKey &&
      (currentSettings.triviaDaily.xpEarnedToday || 0) > 0
    ) {
      triviaByDate.set(
        currentSettings.triviaDaily.dateKey,
        currentSettings.triviaDaily.xpEarnedToday
      );
    }
    if (user) {
      for (const score of scoreRows) {
        if (score.uid === user.uid && score.dateKey && (score.xpEarned || 0) > 0) {
          triviaByDate.set(
            score.dateKey,
            Math.max(
              triviaByDate.get(score.dateKey) || 0,
              Math.min(XP_TRIVIA_DAILY_MAX, Math.round(score.xpEarned || 0))
            )
          );
        }
      }
    }
    let triviaXp = 0;
    for (const val of triviaByDate.values()) triviaXp += val;

    const referralEarned = referralXpEarned + (redeemedReferralCode ? XP_REFERRAL_INVITEE : 0);
    const ratedTitleCount = (currentSettings.ratedTitleKeys || []).length;
    const ratedEpisodeCount = (currentSettings.ratedEpisodeKeys || []).length;
    const bonusPool = linksXp + streakXp + triviaXp + referralEarned;

    // Never lower a user's existing lifetime XP during rebalancing
    const totalLifetime = computeRebalancedLifetimeXp({
      currentLifetimeXp: xpStats.lifetimeXP || 0,
      watchlistEntries: entries,
      ratedTitleCount,
      ratedEpisodeCount,
      existingBonusXp: bonusPool,
    });

    const recalculatedStats: XpStats = {
      lifetimeXP: totalLifetime,
      dailyStreak: streakDays,
      lastActiveDate: xpStats.lastActiveDate || '',
    };

    setLocalXpStats(recalculatedStats);
    void persistUserSettings((prev) => ({...prev, xpLedger: freshLedger}), user);

    if (user && !isBanned) {
      await syncFriendProfileStats(user, entries, recalculatedStats);
    }

    const ratingsXp = ratedTitleCount * XP_RATE_TITLE + ratedEpisodeCount * XP_RATE_EPISODE;
    const breakdown = `List Progress: ${progressTotal.toLocaleString()} XP · Completions: ${completionTotal.toLocaleString()} XP · Ratings: ${ratingsXp.toLocaleString()} XP · Links/Trivia/Streak/Referrals: ${bonusPool.toLocaleString()} XP`;
    return {lifetimeXP: totalLifetime, breakdown};
  }, [
    user,
    isBanned,
    linkSubmissions,
    xpStats,
    arenaScores,
    referralXpEarned,
    redeemedReferralCode,
    persistUserSettings,
    syncFriendProfileStats,
  ]);

  // One-time monotonic XP recalculation for the rebalanced XP economy
  const xpRebalanceAttemptedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!authReady) return;
    if (user && !userDocLoaded) return;
    const scopeKey = `${XP_REBALANCE_VERSION}_${user?.uid || 'local'}`;
    if (xpRebalanceAttemptedRef.current === scopeKey) return;
    if (typeof window !== 'undefined' && window.localStorage.getItem(scopeKey) === '1') {
      xpRebalanceAttemptedRef.current = scopeKey;
      return;
    }
    const entries = Object.values(watchlistRef.current);
    if (entries.length === 0 && (xpStats.lifetimeXP || 0) === 0) return;

    xpRebalanceAttemptedRef.current = scopeKey;
    const nextTotal = computeRebalancedLifetimeXp({
      currentLifetimeXp: xpStats.lifetimeXP || 0,
      watchlistEntries: entries,
      ratedTitleCount: (userSettingsRef.current.ratedTitleKeys || []).length,
      ratedEpisodeCount: (userSettingsRef.current.ratedEpisodeKeys || []).length,
      existingBonusXp:
        referralXpEarned + (redeemedReferralCode ? XP_REFERRAL_INVITEE : 0),
    });
    if (nextTotal > (xpStats.lifetimeXP || 0)) {
      const upgradedStats: XpStats = {
        lifetimeXP: nextTotal,
        dailyStreak: xpStats.dailyStreak || 0,
        lastActiveDate: xpStats.lastActiveDate || '',
      };
      setLocalXpStats(upgradedStats);
      if (user && !isBanned) {
        void syncFriendProfileStats(user, entries, upgradedStats).catch(() => undefined);
      }
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(scopeKey, '1');
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [
    authReady,
    user,
    userDocLoaded,
    isBanned,
    xpStats.lifetimeXP,
    xpStats.dailyStreak,
    xpStats.lastActiveDate,
    referralXpEarned,
    redeemedReferralCode,
    syncFriendProfileStats,
  ]);

  const submitArenaScore = useCallback(
    async (input: {
      category: 'all' | 'ANIME' | 'MANGA' | 'CINEMA';
      score: number;
      xpEarned: number;
      correctCount: number;
      totalQuestions: number;
    }) => {
      const dateKey = getTodayDateString();
      const curTrivia = userSettingsRef.current.triviaDaily;
      const prevDaily =
        curTrivia.dateKey === dateKey
          ? curTrivia
          : {dateKey, completedRuns: 0, xpEarnedToday: 0};
      const remainingDailyCap = Math.max(0, XP_TRIVIA_DAILY_MAX - prevDaily.xpEarnedToday);
      const earned = Math.min(remainingDailyCap, Math.max(0, Math.round(input.xpEarned)));
      const nextXp = earned > 0 ? computeNextXpStats(earned) : undefined;

      void persistUserSettings((prev) => {
        const latestDaily =
          prev.triviaDaily.dateKey === dateKey
            ? prev.triviaDaily
            : {dateKey, completedRuns: 0, xpEarnedToday: 0};
        return {
          ...prev,
          triviaDaily: {
            dateKey,
            completedRuns: latestDaily.completedRuns + 1,
            xpEarnedToday: Math.min(XP_TRIVIA_DAILY_MAX, latestDaily.xpEarnedToday + earned),
          },
        };
      });

      if (!user || isBanned) return;

      const scoreId = `${dateKey}_${user.uid}`;
      const scoreRef = doc(db, 'arena_scores', scoreId);
      const photo = sanitizeAvatarString(currentUserProfile.photoURL);
      const cleanScore = Math.max(0, Math.min(10000, Math.round(input.score)));
      const cleanCorrect = Math.max(0, Math.min(50, Math.round(input.correctCount)));
      const cleanTotal = Math.max(1, Math.min(50, Math.round(input.totalQuestions)));

      try {
        const existingSnap = await getDoc(scoreRef);
        const existingScore = existingSnap.exists()
          ? Number((existingSnap.data() as {score?: number})?.score || 0)
          : 0;
        if (cleanScore >= existingScore || !existingSnap.exists()) {
          await setDoc(scoreRef, {
            id: scoreId,
            uid: user.uid,
            displayName: currentUserProfile.displayName.slice(0, 80),
            ...(photo ? {photoURL: photo} : {}),
            dateKey,
            category: input.category,
            score: cleanScore,
            xpEarned: earned,
            correctCount: cleanCorrect,
            totalQuestions: cleanTotal,
            visibility: 'friends',
            updatedAt: serverTimestamp(),
          });
          setArenaScores((prev) => {
            const nextItem: ArenaHighScore = {
              id: scoreId,
              uid: user.uid,
              displayName: currentUserProfile.displayName.slice(0, 80),
              ...(photo ? {photoURL: photo} : {}),
              dateKey,
              category: input.category,
              score: cleanScore,
              xpEarned: earned,
              correctCount: cleanCorrect,
              totalQuestions: cleanTotal,
              visibility: 'friends',
              updatedAt: Date.now(),
            };
            return [nextItem, ...prev.filter((a) => a.id !== scoreId)].sort(
              (a, b) => (b.score || 0) - (a.score || 0)
            );
          });
        }
        if (nextXp) {
          void syncFriendProfileStats(user, Object.values(watchlistRef.current), nextXp);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `arena_scores/${scoreId}`);
      }
    },
    [
      user,
      isBanned,
      currentUserProfile,
      computeNextXpStats,
      persistUserSettings,
      syncFriendProfileStats,
    ]
  );

  const watchlistArray = useMemo(
    () =>
      Object.values(watchlist).sort(
        (a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt)
      ),
    [watchlist]
  );

  const monthlyWrappedStats = useMemo<MonthlyWrappedStats>(() => {
    const monthKey = getCurrentMonthKey();
    const monthLabel = getMonthLabel(monthKey);
    const [curYear, curMonth] = monthKey.split('-').map((n) => parseInt(n, 10));

    // Use real delta-tracked monthly activity counters so ongoing shows don't dump all-time progress into Monthly
    const monthEntry = userSettings.monthlyActivity?.[monthKey];
    const trackedEpisodes = Math.max(0, Math.round(monthEntry?.episodes || 0));
    const trackedChapters = Math.max(0, Math.round(monthEntry?.chapters || 0));
    const trackedMovies = Math.max(0, Math.round(monthEntry?.movies || 0));
    const trackedCompletedIds = Array.isArray(monthEntry?.completedIds)
      ? monthEntry!.completedIds.filter((id) => typeof id === 'number' && id > 0)
      : [];

    const completedThisMonthByTimestamp = watchlistArray.filter((w) => {
      if (w.status !== 'completed') return false;
      const extra = w as WatchlistEntry & {completedAt?: unknown};
      const ms = getTimestampMillis(extra.completedAt);
      if (!ms) return false;
      const d = new Date(ms);
      return d.getFullYear() === curYear && d.getMonth() + 1 === curMonth;
    });

    const completedIdSet = new Set<number>(trackedCompletedIds);
    for (const item of completedThisMonthByTimestamp) {
      if (item.anilistId > 0) completedIdSet.add(item.anilistId);
    }

    const updatedThisMonth = watchlistArray.filter((w) => {
      const extra = w as WatchlistEntry & {lastWatchedAt?: unknown; completedAt?: unknown};
      const ms =
        getTimestampMillis(extra.lastWatchedAt) ||
        getTimestampMillis(extra.completedAt);
      if (!ms) return false;
      const d = new Date(ms);
      return d.getFullYear() === curYear && d.getMonth() + 1 === curMonth;
    });

    let booksFromItems = 0;
    let pagesFromItems = 0;
    const genreCounts = new Map<string, number>();

    const genreSource =
      updatedThisMonth.length > 0
        ? updatedThisMonth
        : watchlistArray.filter((w) => completedIdSet.has(w.anilistId));

    for (const item of genreSource) {
      const isBook = isBookMedia({id: item.anilistId, type: item.mediaType, format: item.format});
      if (isBook) {
        booksFromItems += 1;
        pagesFromItems += Math.max(0, item.episodesWatched || 0);
      }
      for (const g of toSafeArray<string>(item.genres)) {
        genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      }
    }

    let topGenre = 'None Yet';
    let topCount = 0;
    for (const [g, count] of genreCounts.entries()) {
      if (count > topCount) {
        topCount = count;
        topGenre = g;
      }
    }

    return {
      monthKey,
      monthLabel,
      titlesCompleted: completedIdSet.size,
      episodesLogged: trackedEpisodes,
      chaptersLogged: trackedChapters,
      moviesLogged: trackedMovies,
      booksLogged: booksFromItems,
      pagesLogged: pagesFromItems,
      topGenre,
      streak: xpStats.dailyStreak || 0,
    };
  }, [watchlistArray, userSettings.monthlyActivity, xpStats.dailyStreak]);

  const yearlyWrappedStats = useMemo<MonthlyWrappedStats>(() => {
    const curYear = new Date().getFullYear();
    const yearKey = String(curYear);
    const yearPrefix = `${yearKey}-`;

    // Aggregate real delta-tracked monthly activity entries belonging to this year
    let epsFromActivity = 0;
    let chFromActivity = 0;
    let moviesFromActivity = 0;
    const completedIdSet = new Set<number>();

    const activityMap = userSettings.monthlyActivity || {};
    for (const [k, entry] of Object.entries(activityMap)) {
      if (!k.startsWith(yearPrefix) || !entry) continue;
      epsFromActivity += Math.max(0, Math.round(entry.episodes || 0));
      chFromActivity += Math.max(0, Math.round(entry.chapters || 0));
      moviesFromActivity += Math.max(0, Math.round(entry.movies || 0));
      for (const cid of toSafeArray<number>(entry.completedIds)) {
        if (typeof cid === 'number' && cid > 0) completedIdSet.add(cid);
      }
    }

    const itemsInYear = watchlistArray.filter((w) => {
      const extra = w as WatchlistEntry & {lastWatchedAt?: unknown; completedAt?: unknown};
      const ms =
        getTimestampMillis(extra.completedAt) ||
        getTimestampMillis(extra.lastWatchedAt);
      if (!ms) return false;
      return new Date(ms).getFullYear() === curYear;
    });

    let booksFromItems = 0;
    let pagesFromItems = 0;
    const genreCounts = new Map<string, number>();

    for (const item of itemsInYear) {
      if (item.status === 'completed' && item.anilistId > 0) {
        completedIdSet.add(item.anilistId);
      }
      const isBook = isBookMedia({id: item.anilistId, type: item.mediaType, format: item.format});
      if (isBook) {
        booksFromItems += 1;
        pagesFromItems += Math.max(0, item.episodesWatched || 0);
      }
      for (const g of toSafeArray<string>(item.genres)) {
        genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      }
    }

    let topGenre = 'None Yet';
    let topCount = 0;
    for (const [g, count] of genreCounts.entries()) {
      if (count > topCount) {
        topCount = count;
        topGenre = g;
      }
    }

    return {
      monthKey: yearKey,
      monthLabel: `${yearKey} Year`,
      titlesCompleted: completedIdSet.size,
      episodesLogged: epsFromActivity,
      chaptersLogged: chFromActivity,
      moviesLogged: moviesFromActivity,
      booksLogged: booksFromItems,
      pagesLogged: pagesFromItems,
      topGenre,
      streak: xpStats.dailyStreak || 0,
    };
  }, [watchlistArray, userSettings.monthlyActivity, xpStats.dailyStreak]);

  const allTimeWrappedStats = useMemo<MonthlyWrappedStats>(() => {
    let epsFromItems = 0;
    let chFromItems = 0;
    let moviesFromItems = 0;
    let booksFromItems = 0;
    let pagesFromItems = 0;
    let completedAll = 0;
    const genreCounts = new Map<string, number>();

    for (const item of watchlistArray) {
      const isBook = isBookMedia({id: item.anilistId, type: item.mediaType, format: item.format});
      const isCinema = !isBook && isCinemaMedia({id: item.anilistId, type: item.mediaType});
      const isManga = !isBook && !isCinema && isMangaMedia({type: item.mediaType, format: item.format});
      const isMovie = item.format === 'MOVIE';
      if (item.status === 'completed') completedAll += 1;
      if (isBook) {
        booksFromItems += 1;
        pagesFromItems += Math.max(0, item.episodesWatched || 0);
      } else if (isMovie) {
        if (item.status === 'completed' || (item.episodesWatched || 0) >= 1) {
          moviesFromItems += 1;
        }
      } else if (isManga) {
        chFromItems += Math.max(0, item.episodesWatched || 0);
      } else {
        epsFromItems += Math.max(0, item.episodesWatched || 0);
      }
      for (const g of toSafeArray<string>(item.genres)) {
        genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
      }
    }

    let topGenre = 'None Yet';
    let topCount = 0;
    for (const [g, count] of genreCounts.entries()) {
      if (count > topCount) {
        topCount = count;
        topGenre = g;
      }
    }

    return {
      monthKey: 'all-time',
      monthLabel: 'All-Time',
      titlesCompleted: completedAll,
      episodesLogged: epsFromItems,
      chaptersLogged: chFromItems,
      moviesLogged: moviesFromItems,
      booksLogged: booksFromItems,
      pagesLogged: pagesFromItems,
      topGenre,
      streak: xpStats.dailyStreak || 0,
    };
  }, [watchlistArray, xpStats.dailyStreak]);

  // Sync local airing episode notifications when preference or watchlist changes
  useEffect(() => {
    if (!authReady) return;
    const timer = setTimeout(() => {
      void syncAiringNotifications({
        watchlist: watchlistArray,
        enabled: Boolean(preferences.airingAlertsEnabled),
      });
    }, 1200);
    return () => clearTimeout(timer);
  }, [authReady, preferences.airingAlertsEnabled, watchlistArray]);

  // Clear any legacy Dynamic App Coating DOM attributes and observe Decade Level Milestones
  useEffect(() => {
    const root = document.documentElement;
    delete root.dataset.appCoat;
    root.style.removeProperty('--coat-primary');
    root.style.removeProperty('--coat-accent');
    root.style.removeProperty('--coat-secondary');
    root.style.removeProperty('--coat-glow');
    root.style.removeProperty('--coat-surface-tint');
  }, []);

  useEffect(() => {
    milestoneTriggeredFloorRef.current = -1;
    namedMilestoneTriggeredFloorRef.current = -1;
    celebratedSeqFloorRef.current = 10;
    seqInitUidRef.current = '';
    setAscensionQueue([]);
    setPendingLevelMilestone(null);
  }, [activeUid]);

  useEffect(() => {
    if (!authReady || !userDocLoaded || !activeUid || !appSettingsLoaded) return;
    const effectiveLifetimeXp = computeEffectiveXp(xpStatsRef.current).lifetimeXp;
    const currentSeqMeta = getSequenceByXp(effectiveLifetimeXp);
    const currentSeq = currentSeqMeta.sequenceNumber;
    const seqStorageKey = `ryuxy_last_celebrated_seq_${activeUid}`;

    const rawSettingsSeq = userSettings.lastCelebratedSequence;
    const hasSettingsSeq =
      typeof rawSettingsSeq === 'number' &&
      Number.isFinite(rawSettingsSeq) &&
      rawSettingsSeq >= 0 &&
      rawSettingsSeq <= 9;

    // Silent first-time migration from the old Level system:
    // initialize lastCelebratedSequence to the user's current Sequence without spamming ceremonies.
    if (!hasSettingsSeq) {
      if (seqInitUidRef.current !== activeUid) {
        seqInitUidRef.current = activeUid;
        let storedSeq: number | null = null;
        try {
          const raw = localStorage.getItem(seqStorageKey);
          if (raw !== null) {
            const parsed = Number(raw);
            if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 9) {
              storedSeq = Math.floor(parsed);
            }
          }
        } catch {
          // ignore storage errors
        }
        const baselineSeq = storedSeq !== null ? storedSeq : currentSeq;
        celebratedSeqFloorRef.current = baselineSeq;
        try {
          localStorage.setItem(seqStorageKey, String(baselineSeq));
        } catch {
          // ignore
        }
        void persistUserSettings(
          (prev) => ({
            ...prev,
            lastCelebratedSequence: baselineSeq,
            lastCelebratedMilestoneLevel: Math.max(prev.lastCelebratedMilestoneLevel ?? 0, currentSeqMeta.rankIndex),
            lastCelebratedNamedLevel: Math.max(prev.lastCelebratedNamedLevel ?? 0, currentSeqMeta.rankIndex),
          }),
          userRef.current
        );
      }
      return;
    }

    const resolvedSeqFloor = Math.floor(rawSettingsSeq!);
    const effectivePrevSeq =
      celebratedSeqFloorRef.current <= 9
        ? Math.min(resolvedSeqFloor, celebratedSeqFloorRef.current)
        : resolvedSeqFloor;

    const crossed = getCrossedSequences(effectivePrevSeq, currentSeq);
    if (crossed.length === 0) {
      if (celebratedSeqFloorRef.current > resolvedSeqFloor) {
        celebratedSeqFloorRef.current = resolvedSeqFloor;
      }
      return;
    }

    // Lock floor in memory immediately so intermediate renders never re-enqueue.
    celebratedSeqFloorRef.current = currentSeq;

    setAscensionQueue((prevQueue) => {
      const merged = [...prevQueue];
      for (const s of crossed) {
        if (!merged.includes(s)) merged.push(s);
      }
      merged.sort((a, b) => b - a); // strict ascending rank order: 9 -> 8 -> 7 -> ... -> 0
      return merged;
    });

    const firstSeq = crossed[0];
    const firstMeta = getSequenceByNumber(firstSeq);

    setPendingLevelMilestone((existing) => {
      if (existing && !existing.isPreview) return existing;
      return {
        level: firstMeta.rankIndex,
        sequenceNumber: firstSeq,
        totalXp: effectiveLifetimeXp,
        levelTitle: firstMeta.title,
        isNamedLevelUnlock: true,
      };
    });

    if (typeof window !== 'undefined') {
      try {
        window.dispatchEvent(
          new CustomEvent('ryuxy:sequence-advance', {
            detail: {
              sequenceNumber: firstSeq,
              sequenceLabel: firstMeta.fullLabel,
              totalXp: effectiveLifetimeXp,
              crossedCount: crossed.length,
            },
          })
        );
      } catch {
        // ignore
      }
    }
  }, [
    authReady,
    userDocLoaded,
    appSettingsLoaded,
    activeUid,
    xpStats.lifetimeXP,
    userSettings.lastCelebratedSequence,
    persistUserSettings,
  ]);

  const persistCelebratedSequence = useCallback(
    (seq: SequenceNumber) => {
      if (!activeUid) return;
      const seqStorageKey = `ryuxy_last_celebrated_seq_${activeUid}`;
      try {
        localStorage.setItem(seqStorageKey, String(seq));
      } catch {
        // ignore
      }
      void persistUserSettings(
        (prev) => ({
          ...prev,
          lastCelebratedSequence:
            typeof prev.lastCelebratedSequence === 'number'
              ? Math.min(prev.lastCelebratedSequence, seq)
              : seq,
        }),
        userRef.current
      );
    },
    [activeUid, persistUserSettings]
  );

  const dismissLevelMilestone = useCallback(() => {
    const current = pendingLevelMilestone;
    if (!current || current.isPreview) {
      setPendingLevelMilestone(null);
      return;
    }

    const completedSeq: SequenceNumber =
      typeof current.sequenceNumber === 'number'
        ? current.sequenceNumber
        : getSequenceByNumber(10 - Math.max(1, Math.min(10, current.level))).sequenceNumber;

    persistCelebratedSequence(completedSeq);

    const remaining = ascensionQueueRef.current.filter((s) => s < completedSeq);
    remaining.sort((a, b) => b - a);
    setAscensionQueue(remaining);

    if (remaining.length > 0) {
      const nextSeq = remaining[0];
      const nextMeta = getSequenceByNumber(nextSeq);
      const effectiveLifetimeXp = computeEffectiveXp(xpStatsRef.current).lifetimeXp;
      setPendingLevelMilestone({
        level: nextMeta.rankIndex,
        sequenceNumber: nextSeq,
        totalXp: effectiveLifetimeXp,
        levelTitle: nextMeta.title,
        isNamedLevelUnlock: true,
      });
      if (typeof window !== 'undefined') {
        try {
          window.dispatchEvent(
            new CustomEvent('ryuxy:sequence-advance', {
              detail: {
                sequenceNumber: nextSeq,
                sequenceLabel: nextMeta.fullLabel,
                totalXp: effectiveLifetimeXp,
              },
            })
          );
        } catch {
          // ignore
        }
      }
    } else {
      setPendingLevelMilestone(null);
    }
  }, [pendingLevelMilestone, persistCelebratedSequence]);

  const skipAllAscensions = useCallback(() => {
    const queue = ascensionQueueRef.current;
    const current = pendingLevelMilestone;
    let highestSeq: SequenceNumber | null = null;
    if (queue.length > 0) {
      highestSeq = Math.min(...queue) as SequenceNumber;
    }
    if (current && !current.isPreview && typeof current.sequenceNumber === 'number') {
      highestSeq =
        highestSeq === null
          ? current.sequenceNumber
          : (Math.min(highestSeq, current.sequenceNumber) as SequenceNumber);
    }
    if (highestSeq !== null) {
      persistCelebratedSequence(highestSeq);
    }
    setAscensionQueue([]);
    setPendingLevelMilestone(null);
  }, [pendingLevelMilestone, persistCelebratedSequence]);

  const triggerLevelMilestonePreview = useCallback(
    (targetLevel = 3, options?: {namedUnlock?: boolean; sequenceNumber?: SequenceNumber}) => {
      const seqNum: SequenceNumber =
        typeof options?.sequenceNumber === 'number'
          ? (Math.max(0, Math.min(9, Math.floor(options.sequenceNumber))) as SequenceNumber)
          : (Math.max(0, Math.min(9, 10 - Math.max(1, Math.min(10, Math.floor(targetLevel))))) as SequenceNumber);
      const seqMeta = getSequenceByNumber(seqNum);
      const effectiveLifetimeXp = computeEffectiveXp(xpStats).lifetimeXp;
      setPendingLevelMilestone({
        level: seqMeta.rankIndex,
        sequenceNumber: seqNum,
        totalXp: Math.max(effectiveLifetimeXp, seqMeta.minXp),
        levelTitle: seqMeta.title,
        isPreview: true,
        isNamedLevelUnlock: true,
      });
    },
    [xpStats]
  );

  const globalTop5Badges = useMemo(() => {
    if (!activeUid) return [];
    const groupByUid = new Map<string, GroupWatchlistEntry[]>();
    for (const gw of groupWatchlist) {
      if (!gw?.uid) continue;
      const list = groupByUid.get(gw.uid) ?? [];
      list.push(gw);
      groupByUid.set(gw.uid, list);
    }
    const participants = friendProfiles.map((fp) => {
      if (fp.uid === activeUid) {
        return {
          ...fp,
          lifetimeXP: Math.max(xpStats.lifetimeXP, fp.lifetimeXP ?? 0, fp.xp ?? 0),
          watchlistItems: watchlistArray.length > 0 ? watchlistArray : fp.watchlistItems,
        };
      }
      return {
        ...fp,
        watchlistItems: groupByUid.get(fp.uid) ?? fp.watchlistItems,
      };
    });
    return computeGlobalTop5Badges(participants, activeUid);
  }, [friendProfiles, groupWatchlist, activeUid, xpStats.lifetimeXP, watchlistArray]);

  const exportBackupJson = useCallback((): string => {
    const {aiApiKey: _omit, ...safePrefs} = preferences;
    const fullPayload = serializeFullVaultBackup({
      version: 2,
      exportedAt: new Date().toISOString(),
      appVersion: APP_VERSION,
      watchlist: watchlistArray,
      customLists: customLists.filter((l) => !user || l.uid === user.uid),
      customLinks: allDirectLinks.filter((d) => !user || d.createdBy === user.uid),
      hiddenSiteNames: userSettings.hiddenStreamSites,
      bookProgress: bookProgressCacheRef.current,
      preferences: safePrefs,
      xpStats: {
        lifetimeXP: xpStats.lifetimeXP,
        dailyStreak: xpStats.dailyStreak,
        lastCelebratedMilestoneLevel: userSettings.lastCelebratedMilestoneLevel,
      },
      friendIds: myFriendUidsRef.current,
    });
    const parsedFull = JSON.parse(fullPayload) as Record<string, unknown>;
    return JSON.stringify(
      {
        app: 'Ryuxy',
        mangaExtensions,
        ...parsedFull,
      },
      null,
      2
    );
  }, [
    preferences,
    mangaExtensions,
    watchlistArray,
    customLists,
    allDirectLinks,
    userSettings.hiddenStreamSites,
    userSettings.lastCelebratedMilestoneLevel,
    xpStats.lifetimeXP,
    xpStats.dailyStreak,
    user,
  ]);

  const importBackupJson = useCallback(
    async (rawJson: string): Promise<{importedCount: number}> => {
      const validation = parseAndValidateVaultBackup(rawJson);
      if (!validation.ok) {
        throw new Error(validation.error || 'Invalid Ryuxy backup file.');
      }
      const parsed = JSON.parse(rawJson) as Partial<BackupPayload> &
        typeof validation.data & {hiddenStreamSites?: string[]};

      if (parsed.preferences && typeof parsed.preferences === 'object') {
        const nextMode =
          parsed.preferences.bgMode === 'amoled' || parsed.preferences.bgMode === 'light'
            ? parsed.preferences.bgMode
            : preferences.bgMode;
        updatePreferences({
          theme: normalizeThemeId(parsed.preferences.theme ?? preferences.theme, nextMode),
          bgMode: nextMode,
          fontFamily: normalizeFontPreset(parsed.preferences.fontFamily ?? preferences.fontFamily),
          ...(parsed.preferences.displayScale
            ? {displayScale: normalizeDisplayScale(parsed.preferences.displayScale)}
            : {}),
          defaultAudio: parsed.preferences.defaultAudio ?? preferences.defaultAudio,
          spoilerProtection: Boolean(parsed.preferences.spoilerProtection),
          dataSaver: Boolean(parsed.preferences.dataSaver),
          ...(typeof parsed.preferences.navCoatEnabled === 'boolean'
            ? {navCoatEnabled: parsed.preferences.navCoatEnabled}
            : {}),
          ...(parsed.preferences.navWaveQuality === 'balanced' || parsed.preferences.navWaveQuality === 'ultra'
            ? {navWaveQuality: parsed.preferences.navWaveQuality}
            : {}),
        });
        if (typeof parsed.preferences.customAvatarUrl === 'string' && parsed.preferences.customAvatarUrl.trim()) {
          void setCustomAvatar(sanitizeAvatarString(parsed.preferences.customAvatarUrl)).catch(() => undefined);
        }
      }

      if (Array.isArray(parsed.mangaExtensions) && parsed.mangaExtensions.length > 0) {
        const cleanExts = parsed.mangaExtensions
          .filter(
            (e) =>
              e &&
              typeof e.name === 'string' &&
              isSafeBackupUrl(e.urlTemplate, true)
          )
          .slice(0, 25)
          .map((e) => ({
            id: String(e.id || `ext-${Date.now()}`).slice(0, 40),
            name: e.name.slice(0, 60),
            urlTemplate: e.urlTemplate.trim().slice(0, 300),
            enabled: Boolean(e.enabled),
          }));
        if (cleanExts.length > 0) setMangaExtensions(cleanExts);
      }

      if (Array.isArray(validation.data.customLinks) && validation.data.customLinks.length > 0) {
        const restoredLinks: DirectLink[] = [];
        for (const l of validation.data.customLinks) {
          if (!l || typeof l.url !== 'string') continue;
          const cleanUrl = l.url.trim().slice(0, 1000);
          if (!isSafeBackupUrl(cleanUrl, true) || !/^(https?:\/\/|tg:\/\/)/i.test(cleanUrl)) {
            continue;
          }
          const cleanAnilistId = Math.max(1, Math.round(Number(l.anilistId) || 0));
          const cleanTitle = String(l.animeTitle || '').trim().slice(0, 240);
          const cleanLabel = String(l.buttonLabel || '').trim().slice(0, 120);
          if (!cleanAnilistId || !cleanTitle || !cleanLabel) continue;
          const cleanMediaType: MediaType =
            l.mediaType === 'CINEMA' ||
            l.mediaType === 'MANGA' ||
            l.mediaType === 'BOOK' ||
            l.mediaType === 'ANIME'
              ? l.mediaType
              : cleanAnilistId >= 100_000_000
              ? 'CINEMA'
              : 'ANIME';
          const cleanTracks =
            Array.isArray(l.audioTracks) && l.audioTracks.length > 0
              ? sanitizeAudioTracks(l.audioTracks, ['sub'])
              : deriveLinkAudioTracks({
                  languageCategory: normalizeLanguageCategory(l.languageCategory),
                  buttonLabel: cleanLabel,
                  qualityTag: l.qualityTag || '',
                  notes: l.notes || '',
                });
          const cleanLegacyCat = tracksToLegacyLanguageCategory(cleanTracks);
          const cleanPlatform: 'telegram' | 'website' =
            l.platformType === 'website' ? 'website' : 'telegram';
          const cleanCover = sanitizeBackupUrl(l.coverImage);
          const cleanQuality = String(l.qualityTag || '').trim().slice(0, 80);
          const cleanNotes = String(l.notes || '').trim().slice(0, 300);
          const exactSeasonOnly = Boolean(l.exactSeasonOnly);
          const targetAnilistId = Math.max(
            1,
            Math.round(Number(l.targetAnilistId) || cleanAnilistId)
          );
          const safeId =
            typeof l.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(l.id)
              ? l.id
              : `dl_${cleanAnilistId}_${Date.now().toString(36)}_${restoredLinks.length}`;
          restoredLinks.push({
            id: safeId,
            anilistId: cleanAnilistId,
            animeTitle: cleanTitle,
            ...(cleanCover ? {coverImage: cleanCover.slice(0, 500)} : {}),
            buttonLabel: cleanLabel,
            platformType: cleanPlatform,
            mediaType: cleanMediaType,
            languageCategory: cleanLegacyCat,
            audioTracks: cleanTracks,
            url: cleanUrl,
            qualityTag: cleanQuality,
            notes: cleanNotes,
            exactSeasonOnly,
            ...(exactSeasonOnly ? {targetAnilistId} : {}),
            status: 'approved',
            visibility: 'friends',
            createdBy: user?.uid || String(l.createdBy || 'local').slice(0, 80),
            updatedBy: user?.uid || String(l.updatedBy || 'local').slice(0, 80),
            createdAt: Date.now(),
            updatedAt: Date.now(),
          });
          if (restoredLinks.length >= 50) break;
        }
        validation.data.customLinks = restoredLinks;
        if (restoredLinks.length > 0) {
          setAllDirectLinks((prev) => {
            const byId = new Map<string, DirectLink>();
            for (const link of prev) byId.set(link.id, link);
            for (const link of restoredLinks) byId.set(link.id, link);
            const next = Array.from(byId.values());
            persistDirectLinksCache(next);
            return next;
          });
          if (user && isAdmin && !isBanned) {
            for (const link of restoredLinks) {
              await setDoc(doc(db, 'direct_links', link.id), {
                anilistId: link.anilistId,
                animeTitle: link.animeTitle,
                ...(link.coverImage ? {coverImage: link.coverImage} : {}),
                buttonLabel: link.buttonLabel,
                platformType: link.platformType,
                mediaType: link.mediaType,
                languageCategory: link.languageCategory,
                audioTracks: link.audioTracks,
                url: link.url,
                ...(link.qualityTag ? {qualityTag: link.qualityTag} : {}),
                ...(link.notes ? {notes: link.notes} : {}),
                exactSeasonOnly: Boolean(link.exactSeasonOnly),
                ...(link.exactSeasonOnly && link.targetAnilistId
                  ? {targetAnilistId: link.targetAnilistId}
                  : {}),
                status: 'approved',
                visibility: 'friends',
                createdBy: user.uid,
                updatedBy: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch(() => undefined);
            }
          }
        }
      }

      const restoredHiddenSites = Array.isArray(parsed.hiddenSiteNames)
        ? parsed.hiddenSiteNames
        : Array.isArray(parsed.hiddenStreamSites)
        ? parsed.hiddenStreamSites
        : [];
      if (restoredHiddenSites.length > 0) {
        void persistUserSettings((prev) => ({
          ...prev,
          hiddenStreamSites: Array.from(
            new Set([...prev.hiddenStreamSites, ...restoredHiddenSites])
          ).slice(0, 50),
        }));
      }

      if (parsed.bookProgress && typeof parsed.bookProgress === 'object') {
        try {
          const offlineBooks = await getAllOfflineBooks();
          for (const book of offlineBooks) {
            const match = parsed.bookProgress[book.bookKey];
            if (match) {
              await updateOfflineBookProgress(book.id, {
                lastCfi: match.lastCfi,
                lastPage: match.lastPage,
                totalPages: match.totalPages,
              });
            }
          }
          bookProgressCacheRef.current = {
            ...bookProgressCacheRef.current,
            ...parsed.bookProgress,
          };
        } catch {
          // non-blocking offline book progress sync
        }
      }

      if (Array.isArray(parsed.customLists) && parsed.customLists.length > 0 && user && !isBanned) {
        for (const list of parsed.customLists.slice(0, 25)) {
          if (!list.name) continue;
          const id = list.id && /^[a-zA-Z0-9_-]{3,80}$/.test(list.id)
            ? list.id
            : `lst_${user.uid.slice(0, 6)}_${Date.now().toString(36)}`;
          await setDoc(
            doc(db, 'custom_lists', id),
            {
              uid: user.uid,
              userName: currentUserProfile.displayName.slice(0, 80),
              name: String(list.name).slice(0, 60),
              emoji: String(list.emoji || '✨').slice(0, 16),
              accentColor: String(list.accentColor || '#E11D48').slice(0, 24),
              visibility: list.visibility === 'friends' ? 'friends' : 'private',
              anilistIds: Array.isArray(list.anilistIds) ? list.anilistIds.slice(0, 250) : [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            {merge: true}
          ).catch(() => undefined);
        }
      }

      let importedCount = 0;
      if (Array.isArray(validation.data.watchlist)) {
        const nextLocal: Record<number, WatchlistEntry> = {...watchlist};
        for (const item of validation.data.watchlist) {
          if (!item || typeof item.anilistId !== 'number' || !item.title) continue;
          const cleanType: MediaType = isBookMedia({id: item.anilistId, type: item.mediaType, format: item.format})
            ? 'BOOK'
            : item.mediaType === 'CINEMA' || item.anilistId >= 100_000_000
            ? 'CINEMA'
            : item.mediaType === 'MANGA'
            ? 'MANGA'
            : 'ANIME';
          const safeCover = sanitizeBackupUrl(item.coverImage);
          const cleanEntry: WatchlistEntry = {
            uid: user?.uid || item.uid || 'local',
            anilistId: item.anilistId,
            malId: item.malId ?? null,
            tmdbId: item.tmdbId ?? null,
            imdbId: item.imdbId ?? null,
            imdbRating: item.imdbRating ?? null,
            seasonsCount: item.seasonsCount ?? null,
            runtimeMinutes: item.runtimeMinutes ?? null,
            title: String(item.title).slice(0, 240),
            coverImage: safeCover ? safeCover.slice(0, 500) : undefined,
            format: sanitizeFormat(item.format, cleanType),
            mediaType: cleanType,
            countryOfOrigin: sanitizeOrigin(item.countryOfOrigin),
            totalEpisodes: item.totalEpisodes ?? null,
            status: ['watching', 'watch_later', 'completed', 'dropped'].includes(item.status)
              ? item.status
              : 'watching',
            episodesWatched: Math.max(0, Math.min(20000, Math.round(item.episodesWatched || 0))),
            watchedEpisodeNumbers: Array.isArray(item.watchedEpisodeNumbers)
              ? item.watchedEpisodeNumbers.slice(0, 2000)
              : [],
            rating:
              typeof item.rating === 'number' && item.rating >= 1 && item.rating <= 10
                ? Math.round(item.rating)
                : null,
            mustWatch: Boolean(item.mustWatch),
            genres: Array.isArray(item.genres)
              ? item.genres.slice(0, 10).map((g) => String(g).slice(0, 40))
              : [],
            customTags: Array.isArray(item.customTags)
              ? item.customTags.slice(0, 15).map((t) => String(t).slice(0, 32))
              : [],
            notes: item.notes ? String(item.notes).slice(0, 500) : '',
          };
          nextLocal[cleanEntry.anilistId] = cleanEntry;
          importedCount += 1;
        }
        if (user) {
          const toSync: BulkImportItem[] = Object.values(nextLocal).map((w) => {
            const isBookOrManga = w.mediaType === 'MANGA' || w.mediaType === 'BOOK';
            return {
              anime: {
                id: w.anilistId,
                idMal: w.malId ?? null,
                type: w.mediaType,
                countryOfOrigin: w.countryOfOrigin,
                title: {english: w.title, romaji: w.title, native: null},
                coverImage: {large: w.coverImage ?? null, extraLarge: w.coverImage ?? null, color: null},
                bannerImage: null,
                description: null,
                genres: w.genres ?? [],
                averageScore: null,
                popularity: null,
                format: w.format,
                episodes: isBookOrManga ? null : w.totalEpisodes ?? null,
                chapters: isBookOrManga ? w.totalEpisodes ?? null : null,
                duration: null,
                status: null,
                startDate: null,
                endDate: null,
                season: null,
                seasonYear: null,
                nextAiringEpisode: null,
              },
              status: w.status,
              episodesWatched: w.episodesWatched,
              rating: w.rating ?? null,
            };
          });
          await bulkImportWatchlist(toSync);
        } else {
          setWatchlist(nextLocal);
        }
      }

      return {importedCount};
    },
    [
      preferences.theme,
      preferences.bgMode,
      preferences.defaultAudio,
      preferences.fontFamily,
      updatePreferences,
      setCustomAvatar,
      persistUserSettings,
      isBanned,
      isAdmin,
      currentUserProfile.displayName,
      watchlist,
      user,
      bulkImportWatchlist,
    ]
  );

  const stableMonthlyActivity = useMemo(
    () => userSettings.monthlyActivity || {},
    [userSettings.monthlyActivity]
  );

  const value = useMemo<VaultContextValue>(
    () => ({
      user,
      authReady,
      isAuthResolved: authReady,
      isCloudProfileSynced: userDocLoaded,
      pendingLevelMilestone,
      ascensionQueue,
      dismissLevelMilestone,
      skipAllAscensions,
      triggerLevelMilestonePreview,
      globalTop5Badges,
      isOnline,
      pendingSyncCount,
      pendingOfflineCount: pendingSyncCount,
      userRole,
      isOwner,
      isAdmin,
      isStaff,
      isBanned,
      xpStats,
      currentUserProfile,
      watchlist,
      watchlistArray,
      watchlistLoaded,
      airedEpisodeCaps,
      groupWatchlist,
      friendProfiles,
      activities,
      activityReactions,
      requests,
      polls,
      pollVotes,
      brokenLinkReports,
      profileReports,
      searchTemplates,
      cinemaSearchTemplates,
      communityLinks,
      announcement,
      directLinks,
      allDirectLinks,
      directLinksLoading,
      linkSubmissions,
      pendingLinkSubmissions,
      mangaExtensions,
      customLists,
      sharedWatchlists,
      arenaScores,
      staffSettings,
      deletedUids,
      sentinelUids,
      adminRecords,
      staffLogs,
      preferences,
      activeAvatarUrl,
      hasServerAiKey,
      friendCode,
      referrals,
      redeemedReferralCode,
      referralCount,
      referralXpEarned,
      redeemReferralCode,
      refreshReferrals,
      contentMix,
      isListPublic,
      setIsListPublic,
      extensionRepos: userSettings.extensionRepos,
      installedExtPkgs: userSettings.installedExtPkgs,
      optionalTmdbKey: userSettings.optionalTmdbKey,
      optionalOmdbKey: userSettings.optionalOmdbKey,
      hiddenStreamSites: userSettings.hiddenStreamSites,
      triviaDaily: userSettings.triviaDaily,
      monthlyActivity: stableMonthlyActivity,
      monthlyWrappedStats,
      yearlyWrappedStats,
      allTimeWrappedStats,
      spotlightOverride,
      onboardingDone: userSettings.onboardingDone,
      publicProfileUid,
      openPublicProfile,
      closePublicProfile,
      friendships,
      myFriendUids,
      incomingFriendRequests,
      outgoingFriendRequests,
      signInPromptOpen,
      setSignInPromptOpen,
      signInReason,
      requestSignIn,
      signIn,
      signOut,
      linkedProviderStatus,
      primaryEmail,
      refreshAuthUser,
      unlinkPhonePin,
      deleteAccount,
      updatePreferences,
      saveCinemaApiKeys,
      addExtensionRepo,
      removeExtensionRepo,
      installUserExtension,
      uninstallUserExtension,
      toggleHiddenStreamSite,
      completeOnboarding,
      sendFriendRequest,
      acceptFriendRequest,
      declineFriendRequest,
      cancelFriendRequest,
      removeFriend,
      setCustomAvatar,
      checkUsernameAvailable,
      updateUserProfile,
      addMangaExtension,
      toggleMangaExtension,
      removeMangaExtension,
      resetMangaExtensions,
      exportBackupJson,
      importBackupJson,
      bulkImportWatchlist,
      upsertWatchlist,
      incrementEpisode,
      trackMangaChapterCompletion,
      toggleEpisodeNumber,
      recordLastUsedSite,
      updateWatchlistTags,
      removeFromWatchlist,
      restoreWatchlistEntry,
      mergeWatchlistDuplicates,
      saveEpisodeJournal,
      refreshWatchlistMetadata,
      spotifyClientId,
      saveSpotifyIntegrationConfig,
      toastNotification,
      showToast,
      dismissToast,
      syncPendingWidgetUpdates,
      postReviewActivity,
      toggleActivityReaction,
      submitAnimeRequest,
      toggleRequestStatus,
      deleteAnimeRequest,
      createPoll,
      votePoll,
      deletePoll,
      reportBrokenLink,
      resolveBrokenLinkReport,
      removeBrokenLinkAndResolve,
      addDirectLink,
      updateDirectLink,
      deleteDirectLink,
      submitCommunityLink,
      refreshLinkSubmissions,
      approveCommunityLink,
      rejectCommunityLink,
      saveAdminSettings,
      saveAnnouncement,
      saveCommunityLinks,
      assignSentinel,
      revokeStaffRole,
      toggleBanUid,
      adminDeleteUserAccount,
      adminUpdateMemberIdentity,
      refreshSocialDirectory,
      acquireScope,
      forceCleanSyncCloudProfile,
      reportUserProfile,
      moderateUserProfile,
      resolveProfileReport,
      pinHeroSpotlight,
      clearHeroSpotlight,
      fetchMonarchTelemetry,
      createCustomList,
      toggleItemInCustomList,
      deleteCustomList,
      createSharedWatchlist,
      addToSharedWatchlist,
      removeFromSharedWatchlist,
      deleteSharedWatchlist,
      sendCommunityMessage,
      awardArenaXp,
      awardTitleRatingXp,
      awardEpisodeRatingXp,
      setEpisodeRating,
      recalculateXp,
      submitArenaScore,
    }),
    [
      user,
      authReady,
      userDocLoaded,
      pendingLevelMilestone,
      ascensionQueue,
      dismissLevelMilestone,
      skipAllAscensions,
      triggerLevelMilestonePreview,
      globalTop5Badges,
      isOnline,
      pendingSyncCount,
      userRole,
      isOwner,
      isAdmin,
      isStaff,
      isBanned,
      xpStats,
      currentUserProfile,
      watchlist,
      watchlistArray,
      watchlistLoaded,
      airedEpisodeCaps,
      groupWatchlist,
      friendProfiles,
      activities,
      activityReactions,
      requests,
      polls,
      pollVotes,
      brokenLinkReports,
      profileReports,
      searchTemplates,
      cinemaSearchTemplates,
      communityLinks,
      announcement,
      directLinks,
      allDirectLinks,
      directLinksLoading,
      linkSubmissions,
      pendingLinkSubmissions,
      mangaExtensions,
      customLists,
      sharedWatchlists,
      arenaScores,
      staffSettings,
      deletedUids,
      sentinelUids,
      adminRecords,
      staffLogs,
      preferences,
      activeAvatarUrl,
      hasServerAiKey,
      friendCode,
      referrals,
      redeemedReferralCode,
      referralCount,
      referralXpEarned,
      redeemReferralCode,
      refreshReferrals,
      contentMix,
      isListPublic,
      setIsListPublic,
      userSettings.extensionRepos,
      userSettings.installedExtPkgs,
      userSettings.optionalTmdbKey,
      userSettings.optionalOmdbKey,
      userSettings.hiddenStreamSites,
      userSettings.triviaDaily,
      userSettings.onboardingDone,
      stableMonthlyActivity,
      monthlyWrappedStats,
      yearlyWrappedStats,
      allTimeWrappedStats,
      spotlightOverride,
      publicProfileUid,
      openPublicProfile,
      closePublicProfile,
      friendships,
      myFriendUids,
      incomingFriendRequests,
      outgoingFriendRequests,
      signInPromptOpen,
      setSignInPromptOpen,
      signInReason,
      requestSignIn,
      signIn,
      signOut,
      linkedProviderStatus,
      primaryEmail,
      refreshAuthUser,
      unlinkPhonePin,
      deleteAccount,
      updatePreferences,
      saveCinemaApiKeys,
      addExtensionRepo,
      removeExtensionRepo,
      installUserExtension,
      uninstallUserExtension,
      toggleHiddenStreamSite,
      completeOnboarding,
      sendFriendRequest,
      acceptFriendRequest,
      declineFriendRequest,
      cancelFriendRequest,
      removeFriend,
      setCustomAvatar,
      checkUsernameAvailable,
      updateUserProfile,
      addMangaExtension,
      toggleMangaExtension,
      removeMangaExtension,
      resetMangaExtensions,
      exportBackupJson,
      importBackupJson,
      bulkImportWatchlist,
      upsertWatchlist,
      incrementEpisode,
      trackMangaChapterCompletion,
      toggleEpisodeNumber,
      recordLastUsedSite,
      updateWatchlistTags,
      removeFromWatchlist,
      restoreWatchlistEntry,
      mergeWatchlistDuplicates,
      saveEpisodeJournal,
      refreshWatchlistMetadata,
      spotifyClientId,
      saveSpotifyIntegrationConfig,
      toastNotification,
      showToast,
      dismissToast,
      syncPendingWidgetUpdates,
      postReviewActivity,
      toggleActivityReaction,
      submitAnimeRequest,
      toggleRequestStatus,
      deleteAnimeRequest,
      createPoll,
      votePoll,
      deletePoll,
      reportBrokenLink,
      resolveBrokenLinkReport,
      removeBrokenLinkAndResolve,
      addDirectLink,
      updateDirectLink,
      deleteDirectLink,
      submitCommunityLink,
      refreshLinkSubmissions,
      approveCommunityLink,
      rejectCommunityLink,
      saveAdminSettings,
      saveAnnouncement,
      saveCommunityLinks,
      assignSentinel,
      revokeStaffRole,
      toggleBanUid,
      adminDeleteUserAccount,
      adminUpdateMemberIdentity,
      refreshSocialDirectory,
      acquireScope,
      forceCleanSyncCloudProfile,
      reportUserProfile,
      moderateUserProfile,
      resolveProfileReport,
      pinHeroSpotlight,
      clearHeroSpotlight,
      fetchMonarchTelemetry,
      createCustomList,
      toggleItemInCustomList,
      deleteCustomList,
      createSharedWatchlist,
      addToSharedWatchlist,
      removeFromSharedWatchlist,
      deleteSharedWatchlist,
      sendCommunityMessage,
      awardArenaXp,
      awardTitleRatingXp,
      awardEpisodeRatingXp,
      setEpisodeRating,
      recalculateXp,
      submitArenaScore,
    ]
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
};

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
