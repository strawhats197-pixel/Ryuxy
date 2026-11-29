import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {Capacitor} from '@capacitor/core';
import {StatusBar, Style} from '@capacitor/status-bar';
import {User, onAuthStateChanged, updateProfile} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_OWNER_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  signInWithGooglePopup,
  signOutAccount,
} from '../lib/firebase';
import {getPreferredTitle, isMangaMedia} from '../services/anilist';
import {APP_VERSION, apiUrl, getThemeMeta} from '../services/appMeta';
import {
  DEFAULT_MANGA_EXTENSIONS,
  DEFAULT_SEARCH_TEMPLATES,
  normalizeLanguageCategory,
} from '../services/sheets';
import {syncWatchingWidgetData} from '../services/widgetSync';
import {
  ActivityItem,
  AnimeMedia,
  AnimeRequest,
  BrokenLinkReport,
  CountryCode,
  DirectLink,
  DirectLinkInput,
  FavoriteSlot,
  FriendProfile,
  GroupWatchlistEntry,
  MangaExtension,
  MediaFormat,
  MediaType,
  PollVote,
  SearchSiteTemplate,
  UserPreferences,
  WatchPoll,
  WatchPollOption,
  WatchStatus,
  WatchlistEntry,
} from '../types/anime';

interface BackupPayload {
  app: string;
  version: string;
  exportedAt: string;
  preferences: Omit<UserPreferences, 'aiApiKey'>;
  mangaExtensions: MangaExtension[];
  watchlist: WatchlistEntry[];
}

export interface EditableProfileData {
  displayName: string;
  username: string;
  photoURL: string;
  mood: string;
  favoriteCharacter: string;
  topFavorites: FavoriteSlot[];
}

interface VaultContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  currentUserProfile: EditableProfileData;
  watchlist: Record<number, WatchlistEntry>;
  watchlistArray: WatchlistEntry[];
  groupWatchlist: GroupWatchlistEntry[];
  friendProfiles: FriendProfile[];
  activities: ActivityItem[];
  requests: AnimeRequest[];
  polls: WatchPoll[];
  pollVotes: Record<string, PollVote[]>;
  brokenLinkReports: BrokenLinkReport[];
  searchTemplates: SearchSiteTemplate[];
  directLinks: DirectLink[];
  directLinksLoading: boolean;
  mangaExtensions: MangaExtension[];
  preferences: UserPreferences;
  activeAvatarUrl: string;
  hasServerAiKey: boolean;
  signInPromptOpen: boolean;
  setSignInPromptOpen: (open: boolean) => void;
  signInReason: string;
  requestSignIn: (reason?: string) => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  setCustomAvatar: (url: string) => Promise<void>;
  checkUsernameAvailable: (username: string) => Promise<{available: boolean; reason?: string}>;
  updateUserProfile: (patch: Partial<EditableProfileData>) => Promise<void>;
  addMangaExtension: (name: string, urlTemplate: string) => void;
  toggleMangaExtension: (id: string) => void;
  removeMangaExtension: (id: string) => void;
  resetMangaExtensions: () => void;
  exportBackupJson: () => string;
  importBackupJson: (rawJson: string) => Promise<{importedCount: number}>;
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
      >
    >,
    logActivity?: boolean
  ) => Promise<boolean>;
  incrementEpisode: (entry: WatchlistEntry) => Promise<void>;
  toggleEpisodeNumber: (anime: AnimeMedia, episodeNumber: number) => Promise<void>;
  recordLastUsedSite: (media: AnimeMedia, siteName: string, siteUrl: string) => Promise<void>;
  updateWatchlistTags: (media: AnimeMedia, tags: string[]) => Promise<boolean>;
  removeFromWatchlist: (anilistId: number) => Promise<void>;
  postReviewActivity: (
    anime: AnimeMedia,
    payload: {
      rating?: number | null;
      mustWatch: boolean;
      note: string;
      actionType?: ActivityItem['actionType'];
    }
  ) => Promise<boolean>;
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
  saveAdminSettings: (
    templates: SearchSiteTemplate[],
    extensions?: MangaExtension[]
  ) => Promise<void>;
  grantAdminUid: (uid: string, label: string) => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

const OFFLINE_WATCHLIST_CACHE_KEY = 'ryuxy_offline_watchlist_v1';
const LEGACY_WATCHLIST_CACHE_KEY = 'anivault_offline_watchlist_v1';
const PREFERENCES_STORAGE_KEY = 'ryuxy_preferences_v1';
const MANGA_EXTENSIONS_KEY = 'ryuxy_manga_extensions_v1';
const LOCAL_PROFILE_META_KEY = 'ryuxy_profile_meta_v1';

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'crimson',
  defaultAudio: 'sub',
  spoilerProtection: false,
  dataSaver: false,
  aiApiKey: '',
  githubRepo: '',
  customAvatarUrl: '',
};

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
];

const VALID_ORIGINS: CountryCode[] = ['JP', 'KR', 'CN', 'TW'];

function sanitizeFormat(fmt?: MediaFormat | null, type?: MediaType): MediaFormat {
  if (fmt && VALID_FORMATS.includes(fmt)) return fmt;
  return type === 'MANGA' ? 'MANGA' : 'TV';
}

function sanitizeOrigin(origin?: string | null): CountryCode | undefined {
  if (origin && VALID_ORIGINS.includes(origin as CountryCode)) {
    return origin as CountryCode;
  }
  return undefined;
}

function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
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

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '');
}

export const VaultProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    try {
      const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
      if (raw) {
        return {...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<UserPreferences>)};
      }
    } catch {
      // ignore
    }
    return DEFAULT_PREFERENCES;
  });

  const [localProfileMeta, setLocalProfileMeta] = useState<Partial<EditableProfileData>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PROFILE_META_KEY);
      if (raw) return JSON.parse(raw) as Partial<EditableProfileData>;
    } catch {
      // ignore
    }
    return {};
  });

  const [mangaExtensions, setMangaExtensions] = useState<MangaExtension[]>(() => {
    try {
      const raw = localStorage.getItem(MANGA_EXTENSIONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as MangaExtension[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_MANGA_EXTENSIONS;
  });

  const [watchlist, setWatchlist] = useState<Record<number, WatchlistEntry>>(() => {
    try {
      const cached =
        localStorage.getItem(OFFLINE_WATCHLIST_CACHE_KEY) ||
        localStorage.getItem(LEGACY_WATCHLIST_CACHE_KEY);
      if (cached) return JSON.parse(cached) as Record<number, WatchlistEntry>;
    } catch {
      // ignore
    }
    return {};
  });

  const [groupWatchlist, setGroupWatchlist] = useState<GroupWatchlistEntry[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<FriendProfile[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [requests, setRequests] = useState<AnimeRequest[]>([]);
  const [polls, setPolls] = useState<WatchPoll[]>([]);
  const [pollVotes, setPollVotes] = useState<Record<string, PollVote[]>>({});
  const [brokenLinkReports, setBrokenLinkReports] = useState<BrokenLinkReport[]>([]);

  const [searchTemplates, setSearchTemplates] = useState<SearchSiteTemplate[]>(
    DEFAULT_SEARCH_TEMPLATES
  );
  const [directLinks, setDirectLinks] = useState<DirectLink[]>([]);
  const [directLinksLoading, setDirectLinksLoading] = useState(false);

  const [hasServerAiKey, setHasServerAiKey] = useState(false);

  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  const [signInReason, setSignInReason] = useState(
    'Sign in with Google to sync your watchlist and join your friends.'
  );

  // Apply theme CSS attribute, theme-color meta, and native Android StatusBar styling
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
    const meta = getThemeMeta(preferences.theme);
    const themeMetaEl = document.querySelector('meta[name="theme-color"]');
    if (themeMetaEl) {
      themeMetaEl.setAttribute('content', meta.bgHex);
    }
    try {
      localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // ignore
    }
    if (Capacitor.isNativePlatform()) {
      void StatusBar.setOverlaysWebView({overlay: false}).catch(() => undefined);
      void StatusBar.setStyle({style: Style.Dark}).catch(() => undefined);
      void StatusBar.setBackgroundColor({color: meta.bgHex}).catch(() => undefined);
    }
  }, [preferences]);

  useEffect(() => {
    try {
      localStorage.setItem(MANGA_EXTENSIONS_KEY, JSON.stringify(mangaExtensions));
    } catch {
      // ignore
    }
  }, [mangaExtensions]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_PROFILE_META_KEY, JSON.stringify(localProfileMeta));
    } catch {
      // ignore
    }
  }, [localProfileMeta]);

  // Silent Render wake-up ping & server AI key check on mount
  useEffect(() => {
    fetch(apiUrl('/api/health'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: {hasServerKey?: boolean} | null) => {
        if (data && typeof data.hasServerKey === 'boolean') {
          setHasServerAiKey(data.hasServerKey);
        }
      })
      .catch(() => {
        // ignore if offline / cold starting
      });
  }, []);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => ({...prev, ...patch}));
  }, []);

  const myFriendDoc = useMemo(
    () => (user ? friendProfiles.find((f) => f.uid === user.uid) : undefined),
    [user, friendProfiles]
  );

  const activeAvatarUrl = useMemo(
    () =>
      sanitizeAvatarString(
        preferences.customAvatarUrl || myFriendDoc?.photoURL || localProfileMeta.photoURL || user?.photoURL
      ),
    [preferences.customAvatarUrl, myFriendDoc?.photoURL, localProfileMeta.photoURL, user?.photoURL]
  );

  const currentUserProfile: EditableProfileData = useMemo(
    () => ({
      displayName: (
        myFriendDoc?.displayName ||
        localProfileMeta.displayName ||
        user?.displayName ||
        user?.email?.split('@')[0] ||
        'Ryuxy Member'
      ).slice(0, 80),
      username: myFriendDoc?.username || localProfileMeta.username || '',
      photoURL: activeAvatarUrl,
      mood: myFriendDoc?.mood || localProfileMeta.mood || '',
      favoriteCharacter:
        myFriendDoc?.favoriteCharacter || localProfileMeta.favoriteCharacter || '',
      topFavorites: myFriendDoc?.topFavorites || localProfileMeta.topFavorites || [],
    }),
    [myFriendDoc, localProfileMeta, user, activeAvatarUrl]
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
        return {available: false, reason: `@${clean} is already claimed by another user.`};
      } catch {
        return {available: false, reason: 'Unable to verify username right now.'};
      }
    },
    [user]
  );

  const updateUserProfile = useCallback(
    async (patch: Partial<EditableProfileData>) => {
      const nextDisplayName =
        patch.displayName !== undefined
          ? patch.displayName.trim().slice(0, 80)
          : currentUserProfile.displayName;
      if (!nextDisplayName) {
        throw new Error('Display name cannot be empty.');
      }

      const nextUsername =
        patch.username !== undefined
          ? normalizeUsername(patch.username)
          : currentUserProfile.username;

      if (nextUsername && !/^[a-z0-9_]{3,24}$/.test(nextUsername)) {
        throw new Error('Username must be 3–24 lowercase letters, numbers, or underscores.');
      }

      const nextPhoto =
        patch.photoURL !== undefined
          ? sanitizeAvatarString(patch.photoURL)
          : currentUserProfile.photoURL;
      const nextMood =
        patch.mood !== undefined ? patch.mood.trim().slice(0, 120) : currentUserProfile.mood;
      const nextFavChar =
        patch.favoriteCharacter !== undefined
          ? patch.favoriteCharacter.trim().slice(0, 80)
          : currentUserProfile.favoriteCharacter;
      const nextTopFavorites =
        patch.topFavorites !== undefined
          ? patch.topFavorites.slice(0, 9).map((item) => ({
              anilistId: Number(item.anilistId),
              title: String(item.title).slice(0, 160),
              ...(item.coverImage ? {coverImage: String(item.coverImage).slice(0, 500)} : {}),
              ...(item.mediaType ? {mediaType: item.mediaType} : {}),
            }))
          : currentUserProfile.topFavorites;

      setLocalProfileMeta({
        displayName: nextDisplayName,
        username: nextUsername,
        photoURL: nextPhoto,
        mood: nextMood,
        favoriteCharacter: nextFavChar,
        topFavorites: nextTopFavorites,
      });

      if (patch.photoURL !== undefined) {
        setPreferences((prev) => ({...prev, customAvatarUrl: nextPhoto}));
      }

      if (!user) return;

      // Claim unique username if changed
      if (nextUsername && nextUsername !== currentUserProfile.username) {
        const check = await checkUsernameAvailable(nextUsername);
        if (!check.available) {
          throw new Error(check.reason || 'That username is already taken.');
        }
        await setDoc(doc(db, 'usernames', nextUsername), {
          uid: user.uid,
          username: nextUsername,
          updatedAt: serverTimestamp(),
        });
        if (currentUserProfile.username && currentUserProfile.username !== nextUsername) {
          await deleteDoc(doc(db, 'usernames', currentUserProfile.username)).catch(
            () => undefined
          );
        }
      } else if (!nextUsername && currentUserProfile.username) {
        await deleteDoc(doc(db, 'usernames', currentUserProfile.username)).catch(() => undefined);
      }

      try {
        await updateProfile(user, {
          displayName: nextDisplayName,
          ...(nextPhoto && /^https?:\/\//i.test(nextPhoto) && nextPhoto.length <= 500
            ? {photoURL: nextPhoto}
            : {}),
        });
      } catch {
        // ignore Firebase Auth updateProfile rejections (e.g. data: URLs)
      }

      const userPath = `users/${user.uid}`;
      try {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          await updateDoc(userRef, {
            displayName: nextDisplayName,
            username: nextUsername,
            ...(nextPhoto ? {photoURL: nextPhoto} : {photoURL: ''}),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }

      const friendPath = `friendProfiles/${user.uid}`;
      try {
        const friendRef = doc(db, 'friendProfiles', user.uid);
        const friendSnap = await getDoc(friendRef);
        if (friendSnap.exists()) {
          await updateDoc(friendRef, {
            displayName: nextDisplayName,
            username: nextUsername,
            photoURL: nextPhoto,
            mood: nextMood,
            favoriteCharacter: nextFavChar,
            topFavorites: nextTopFavorites,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(friendRef, {
            uid: user.uid,
            displayName: nextDisplayName,
            username: nextUsername,
            ...(nextPhoto ? {photoURL: nextPhoto} : {}),
            mood: nextMood,
            favoriteCharacter: nextFavChar,
            topFavorites: nextTopFavorites,
            episodesWatched: 0,
            moviesWatched: 0,
            completedCount: 0,
            visibility: 'friends',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, friendPath);
      }
    },
    [user, currentUserProfile, checkUsernameAvailable]
  );

  const setCustomAvatar = useCallback(
    async (rawUrl: string) => {
      const cleaned = sanitizeAvatarString(rawUrl);
      await updateUserProfile({photoURL: cleaned});
    },
    [updateUserProfile]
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

  const requestSignIn = useCallback((reason?: string) => {
    if (reason) setSignInReason(reason);
    setSignInPromptOpen(true);
  }, []);

  const signIn = useCallback(async () => {
    await signInWithGooglePopup();
    setSignInPromptOpen(false);
  }, []);

  const signOut = useCallback(async () => {
    await signOutAccount();
    setWatchlist({});
    setDirectLinks([]);
    setPolls([]);
    setPollVotes({});
    setBrokenLinkReports([]);
    setIsAdmin(false);
  }, []);

  // Auth listener & user profile bootstrap (preserving custom displayName/username/photo)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setIsAdmin(false);
        return;
      }

      const emailIsOwner = Boolean(
        firebaseUser.emailVerified && firebaseUser.email === ADMIN_OWNER_EMAIL
      );
      if (emailIsOwner) {
        setIsAdmin(true);
      } else {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', firebaseUser.uid));
          setIsAdmin(adminDoc.exists());
        } catch {
          setIsAdmin(false);
        }
      }

      const userPath = `users/${firebaseUser.uid}`;
      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(userRef);
        const existingData = snap.exists()
          ? (snap.data() as {displayName?: string; username?: string; photoURL?: string})
          : null;

        const safeName = (
          existingData?.displayName ||
          firebaseUser.displayName ||
          firebaseUser.email?.split('@')[0] ||
          'Ryuxy Member'
        ).slice(0, 80);
        const safeEmail = (firebaseUser.email || '').slice(0, 160);

        let storedAvatar = '';
        try {
          const rawPrefs = localStorage.getItem(PREFERENCES_STORAGE_KEY);
          if (rawPrefs) {
            const parsedPrefs = JSON.parse(rawPrefs) as Partial<UserPreferences>;
            if (typeof parsedPrefs.customAvatarUrl === 'string') {
              storedAvatar = sanitizeAvatarString(parsedPrefs.customAvatarUrl);
            }
          }
        } catch {
          // ignore
        }
        const safePhoto = sanitizeAvatarString(
          existingData?.photoURL || storedAvatar || firebaseUser.photoURL || ''
        );

        if (!snap.exists() && safeEmail) {
          await setDoc(userRef, {
            uid: firebaseUser.uid,
            displayName: safeName,
            email: safeEmail,
            ...(safePhoto ? {photoURL: safePhoto} : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (snap.exists() && !existingData?.photoURL && safePhoto) {
          await updateDoc(userRef, {
            photoURL: safePhoto,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userPath);
      }
    });

    return () => unsub();
  }, []);

  // Public settings listener
  useEffect(() => {
    const settingsPath = 'settings/public';
    const unsub = onSnapshot(
      doc(db, 'settings', 'public'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as {
            searchTemplates?: SearchSiteTemplate[];
            mangaExtensions?: MangaExtension[];
          };
          if (Array.isArray(data.searchTemplates) && data.searchTemplates.length > 0) {
            setSearchTemplates(
              data.searchTemplates.map((t) => ({
                ...t,
                languageCategory: t.languageCategory
                  ? normalizeLanguageCategory(t.languageCategory)
                  : normalizeLanguageCategory(undefined, t.name),
              }))
            );
          }
          if (Array.isArray(data.mangaExtensions) && data.mangaExtensions.length > 0) {
            if (!localStorage.getItem(MANGA_EXTENSIONS_KEY)) {
              setMangaExtensions(data.mangaExtensions);
            }
          }
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, settingsPath);
      }
    );
    return () => unsub();
  }, []);

  const syncFriendProfileStats = useCallback(
    async (firebaseUser: User, entries: WatchlistEntry[]) => {
      let episodesWatched = 0;
      let moviesWatched = 0;
      let completedCount = 0;

      for (const item of entries) {
        if (item.format === 'MOVIE') {
          if (item.status === 'completed' || item.episodesWatched >= 1) {
            moviesWatched += 1;
          }
        } else {
          episodesWatched += Math.max(0, item.episodesWatched || 0);
        }
        if (item.status === 'completed') {
          completedCount += 1;
        }
      }

      const profilePath = `friendProfiles/${firebaseUser.uid}`;
      try {
        const ref = doc(db, 'friendProfiles', firebaseUser.uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          const safeName = (
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            'Friend'
          ).slice(0, 80);
          const safePhoto = sanitizeAvatarString(
            preferences.customAvatarUrl || firebaseUser.photoURL || ''
          );
          await setDoc(ref, {
            uid: firebaseUser.uid,
            displayName: safeName,
            ...(safePhoto ? {photoURL: safePhoto} : {}),
            episodesWatched,
            moviesWatched,
            completedCount,
            visibility: 'friends',
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            episodesWatched,
            moviesWatched,
            completedCount,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, profilePath);
      }
    },
    [preferences.customAvatarUrl]
  );

  // Sync top watching anime to Android Home Screen Widget via @capacitor/preferences
  useEffect(() => {
    const list = Object.values(watchlist);
    void syncWatchingWidgetData(list);
  }, [watchlist]);

  // Authenticated Firestore subscriptions
  useEffect(() => {
    if (!authReady || !user) return;

    const watchlistPath = `users/${user.uid}/watchlist`;
    const unsubWatchlist = onSnapshot(
      query(collection(db, 'users', user.uid, 'watchlist'), where('uid', '==', user.uid)),
      (snapshot) => {
        const nextMap: Record<number, WatchlistEntry> = {};
        const entries: WatchlistEntry[] = [];
        snapshot.forEach((docSnap) => {
          const item = docSnap.data() as WatchlistEntry;
          nextMap[item.anilistId] = item;
          entries.push(item);
        });
        setWatchlist(nextMap);
        try {
          localStorage.setItem(OFFLINE_WATCHLIST_CACHE_KEY, JSON.stringify(nextMap));
        } catch {
          // ignore
        }
        void syncFriendProfileStats(user, entries);

        const safeName = (
          user.displayName ||
          user.email?.split('@')[0] ||
          'Friend'
        ).slice(0, 80);
        for (const item of entries) {
          const groupDocId = `${user.uid}_${item.anilistId}`;
          const groupRef = doc(db, 'groupWatchlist', groupDocId);
          void getDoc(groupRef)
            .then((snap) => {
              if (!snap.exists()) {
                return setDoc(groupRef, {
                  uid: user.uid,
                  userName: safeName,
                  anilistId: item.anilistId,
                  title: item.title.slice(0, 240),
                  ...(item.coverImage ? {coverImage: item.coverImage.slice(0, 500)} : {}),
                  format: sanitizeFormat(item.format, item.mediaType),
                  ...(item.mediaType ? {mediaType: item.mediaType} : {}),
                  ...(sanitizeOrigin(item.countryOfOrigin)
                    ? {countryOfOrigin: sanitizeOrigin(item.countryOfOrigin)}
                    : {}),
                  status: item.status,
                  episodesWatched: Math.max(0, Math.min(5000, Math.round(item.episodesWatched || 0))),
                  ...(item.rating ? {rating: Math.min(10, Math.max(1, Math.round(item.rating)))} : {}),
                  mustWatch: Boolean(item.mustWatch),
                  genres: (item.genres ?? []).slice(0, 10).map((g) => g.slice(0, 40)),
                  visibility: 'friends',
                  updatedAt: serverTimestamp(),
                });
              }
              return undefined;
            })
            .catch(() => undefined);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, watchlistPath);
      }
    );

    const unsubGroupWatchlist = onSnapshot(
      query(collection(db, 'groupWatchlist'), where('visibility', '==', 'friends')),
      (snapshot) => {
        const list: GroupWatchlistEntry[] = [];
        snapshot.forEach((docSnap) => {
          list.push({id: docSnap.id, ...(docSnap.data() as GroupWatchlistEntry)});
        });
        list.sort((a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt));
        setGroupWatchlist(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'groupWatchlist');
      }
    );

    const unsubFriends = onSnapshot(
      query(collection(db, 'friendProfiles'), where('visibility', '==', 'friends')),
      (snapshot) => {
        const list: FriendProfile[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as FriendProfile);
        });
        list.sort(
          (a, b) =>
            b.episodesWatched + b.moviesWatched * 12 - (a.episodesWatched + a.moviesWatched * 12)
        );
        setFriendProfiles(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'friendProfiles');
      }
    );

    const unsubActivity = onSnapshot(
      query(collection(db, 'activity'), where('visibility', '==', 'friends')),
      (snapshot) => {
        const list: ActivityItem[] = [];
        snapshot.forEach((docSnap) => {
          list.push({id: docSnap.id, ...(docSnap.data() as ActivityItem)});
        });
        list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setActivities(list.slice(0, 60));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'activity');
      }
    );

    const unsubRequests = onSnapshot(
      query(collection(db, 'requests'), where('visibility', '==', 'friends')),
      (snapshot) => {
        const list: AnimeRequest[] = [];
        snapshot.forEach((docSnap) => {
          list.push({id: docSnap.id, ...(docSnap.data() as AnimeRequest)});
        });
        list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setRequests(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'requests');
      }
    );

    const voteUnsubs = new Map<string, () => void>();
    const unsubPolls = onSnapshot(
      query(collection(db, 'polls'), where('visibility', '==', 'friends')),
      (snapshot) => {
        const list: WatchPoll[] = [];
        const activeIds = new Set<string>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Omit<WatchPoll, 'id'>;
          list.push({id: docSnap.id, ...data});
          activeIds.add(docSnap.id);

          if (!voteUnsubs.has(docSnap.id)) {
            const unsubVotes = onSnapshot(
              collection(db, 'polls', docSnap.id, 'votes'),
              (voteSnap) => {
                const votesList: PollVote[] = [];
                voteSnap.forEach((vDoc) => {
                  votesList.push(vDoc.data() as PollVote);
                });
                setPollVotes((prev) => ({...prev, [docSnap.id]: votesList}));
              },
              () => undefined
            );
            voteUnsubs.set(docSnap.id, unsubVotes);
          }
        });

        for (const [id, fn] of voteUnsubs.entries()) {
          if (!activeIds.has(id)) {
            fn();
            voteUnsubs.delete(id);
          }
        }

        list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setPolls(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'polls');
      }
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'broken_link_reports'), where('visibility', '==', 'friends')),
      (snapshot) => {
        const list: BrokenLinkReport[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Omit<BrokenLinkReport, 'id'>;
          list.push({id: docSnap.id, ...data});
        });
        list.sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
        setBrokenLinkReports(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'broken_link_reports');
      }
    );

    setDirectLinksLoading(true);
    const unsubDirectLinks = onSnapshot(
      query(collection(db, 'direct_links'), where('visibility', '==', 'friends')),
      (snapshot) => {
        const list: DirectLink[] = [];
        snapshot.forEach((docSnap) => {
          const raw = docSnap.data() as Partial<DirectLink>;
          list.push({
            id: docSnap.id,
            anilistId: Number(raw.anilistId) || 0,
            animeTitle: raw.animeTitle || 'Untitled Anime',
            ...(raw.coverImage ? {coverImage: raw.coverImage} : {}),
            buttonLabel: raw.buttonLabel || 'Watch Link',
            platformType: raw.platformType === 'website' ? 'website' : 'telegram',
            languageCategory: normalizeLanguageCategory(raw.languageCategory),
            url: raw.url || '',
            qualityTag: raw.qualityTag || '',
            notes: raw.notes || '',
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
        setDirectLinks(list);
        setDirectLinksLoading(false);
      },
      (err) => {
        setDirectLinksLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'direct_links');
      }
    );

    return () => {
      unsubWatchlist();
      unsubGroupWatchlist();
      unsubFriends();
      unsubActivity();
      unsubRequests();
      unsubPolls();
      for (const fn of voteUnsubs.values()) fn();
      unsubReports();
      unsubDirectLinks();
    };
  }, [authReady, user, syncFriendProfileStats]);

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
        requestSignIn('Sign in with Google to share ratings and updates with your friends.');
        return false;
      }

      const id = `${user.uid}_${anime.id}_${Date.now()}`;
      const activityPath = `activity/${id}`;
      const title = getPreferredTitle(anime.title).slice(0, 240);
      const userName = currentUserProfile.displayName.slice(0, 80);
      const userPhoto = sanitizeAvatarString(currentUserProfile.photoURL);
      const coverImage = (anime.coverImage.extraLarge || anime.coverImage.large || '').slice(0, 500);

      try {
        await setDoc(doc(db, 'activity', id), {
          uid: user.uid,
          userName,
          ...(userPhoto ? {userPhoto} : {}),
          anilistId: anime.id,
          animeTitle: title,
          ...(coverImage ? {coverImage} : {}),
          actionType:
            payload.actionType ?? (payload.mustWatch ? 'must_watch' : payload.rating ? 'rated' : 'updated'),
          ...(payload.rating ? {rating: Math.min(10, Math.max(1, Math.round(payload.rating)))} : {}),
          mustWatch: Boolean(payload.mustWatch),
          ...(payload.note.trim() ? {note: payload.note.trim().slice(0, 400)} : {}),
          visibility: 'friends',
          createdAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, activityPath);
      }
    },
    [user, requestSignIn, currentUserProfile]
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
        >
      >,
      logActivity = false
    ): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in with Google to save anime & manga to your cloud list.');
        return false;
      }

      const existing = watchlist[anime.id];
      const isManga = isMangaMedia(anime);
      const mediaType: MediaType = isManga ? 'MANGA' : 'ANIME';
      const format = sanitizeFormat(anime.format, mediaType);
      const origin = sanitizeOrigin(anime.countryOfOrigin) ?? existing?.countryOfOrigin;
      const rawTotalUnits =
        (isManga ? anime.chapters : anime.episodes) ??
        existing?.totalEpisodes ??
        (format === 'MOVIE' ? 1 : null);
      const totalUnits =
        rawTotalUnits !== null && rawTotalUnits !== undefined
          ? Math.max(0, Math.min(5000, Math.round(rawTotalUnits)))
          : null;
      const nextStatus: WatchStatus = patch.status ?? existing?.status ?? 'watching';

      let nextEps = patch.episodesWatched ?? existing?.episodesWatched ?? 0;
      if (nextStatus === 'completed' && totalUnits && nextEps < totalUnits) {
        nextEps = totalUnits;
      }
      if (totalUnits && nextEps > totalUnits) {
        nextEps = totalUnits;
      }
      nextEps = Math.max(0, Math.min(5000, Math.round(nextEps)));

      const watchedNums = (patch.watchedEpisodeNumbers ?? existing?.watchedEpisodeNumbers ?? []).slice(
        0,
        2000
      );
      const nextRating = patch.rating !== undefined ? patch.rating : existing?.rating ?? null;
      const nextMustWatch = patch.mustWatch ?? existing?.mustWatch ?? false;
      const nextGenres = (anime.genres?.length ? anime.genres : existing?.genres ?? [])
        .slice(0, 10)
        .map((g) => g.slice(0, 40));
      const nextCustomTags = (patch.customTags ?? existing?.customTags ?? [])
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
      const nextNotes = (patch.notes ?? existing?.notes ?? '').slice(0, 500);
      const title = getPreferredTitle(anime.title).slice(0, 240);
      const coverImage = (anime.coverImage.extraLarge || anime.coverImage.large || '').slice(0, 500);

      const docPath = `users/${user.uid}/watchlist/${anime.id}`;
      const groupDocId = `${user.uid}_${anime.id}`;
      const groupDocPath = `groupWatchlist/${groupDocId}`;
      const userName = currentUserProfile.displayName.slice(0, 80);

      try {
        const ref = doc(db, 'users', user.uid, 'watchlist', String(anime.id));
        const baseFields = {
          ...(anime.idMal ? {malId: anime.idMal} : {}),
          title,
          ...(coverImage ? {coverImage} : {}),
          format,
          mediaType,
          ...(origin ? {countryOfOrigin: origin} : {}),
          ...(totalUnits !== null && totalUnits !== undefined ? {totalEpisodes: totalUnits} : {}),
          status: nextStatus,
          episodesWatched: nextEps,
          watchedEpisodeNumbers: watchedNums,
          ...(nextRating !== null && nextRating !== undefined
            ? {rating: Math.min(10, Math.max(1, Math.round(nextRating)))}
            : {}),
          mustWatch: Boolean(nextMustWatch),
          genres: nextGenres,
          customTags: nextCustomTags,
          ...(nextLastSiteName ? {lastUsedSiteName: nextLastSiteName} : {}),
          ...(nextLastSiteUrl ? {lastUsedSiteUrl: nextLastSiteUrl} : {}),
          ...(nextNotes ? {notes: nextNotes} : {}),
          updatedAt: serverTimestamp(),
        };

        if (!existing) {
          await setDoc(ref, {
            uid: user.uid,
            anilistId: anime.id,
            ...baseFields,
          });
        } else {
          await updateDoc(ref, baseFields);
        }

        try {
          const groupRef = doc(db, 'groupWatchlist', groupDocId);
          const groupSnap = await getDoc(groupRef);
          const groupFields = {
            userName,
            title,
            ...(coverImage ? {coverImage} : {}),
            format,
            mediaType,
            ...(origin ? {countryOfOrigin: origin} : {}),
            status: nextStatus,
            episodesWatched: nextEps,
            ...(nextRating !== null && nextRating !== undefined
              ? {rating: Math.min(10, Math.max(1, Math.round(nextRating)))}
              : {}),
            mustWatch: Boolean(nextMustWatch),
            genres: nextGenres,
            updatedAt: serverTimestamp(),
          };
          if (!groupSnap.exists()) {
            await setDoc(groupRef, {
              uid: user.uid,
              anilistId: anime.id,
              visibility: 'friends' as const,
              ...groupFields,
            });
          } else {
            await updateDoc(groupRef, groupFields);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, groupDocPath);
        }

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
          });
        }

        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, docPath);
      }
    },
    [user, watchlist, requestSignIn, postReviewActivity, currentUserProfile.displayName]
  );

  const recordLastUsedSite = useCallback(
    async (media: AnimeMedia, siteName: string, siteUrl: string) => {
      const cleanName = siteName.trim().slice(0, 100);
      const cleanUrl = siteUrl.trim().slice(0, 1000);
      if (!cleanName || !cleanUrl || !user) return;
      const existing = watchlist[media.id];
      if (!existing) return;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'watchlist', String(media.id)), {
          lastUsedSiteName: cleanName,
          lastUsedSiteUrl: cleanUrl,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-blocking convenience tracking
      }
    },
    [user, watchlist]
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
    async (entry: WatchlistEntry) => {
      if (!user) {
        requestSignIn('Sign in with Google to update progress.');
        return;
      }
      const nextCount = entry.totalEpisodes
        ? Math.min(5000, entry.totalEpisodes, entry.episodesWatched + 1)
        : Math.min(5000, entry.episodesWatched + 1);
      const nextStatus: WatchStatus =
        entry.totalEpisodes && nextCount >= entry.totalEpisodes
          ? 'completed'
          : entry.status === 'watch_later' || entry.status === 'dropped'
          ? 'watching'
          : entry.status;

      const watchedSet = new Set(entry.watchedEpisodeNumbers ?? []);
      watchedSet.add(nextCount);
      const watchedEpisodeNumbers = Array.from(watchedSet)
        .sort((a, b) => a - b)
        .slice(0, 2000);

      const docPath = `users/${user.uid}/watchlist/${entry.anilistId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'watchlist', String(entry.anilistId)), {
          episodesWatched: nextCount,
          status: nextStatus,
          watchedEpisodeNumbers,
          updatedAt: serverTimestamp(),
        });
        const groupRef = doc(db, 'groupWatchlist', `${user.uid}_${entry.anilistId}`);
        const groupSnap = await getDoc(groupRef);
        if (groupSnap.exists()) {
          await updateDoc(groupRef, {
            episodesWatched: nextCount,
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
    },
    [user, requestSignIn]
  );

  const toggleEpisodeNumber = useCallback(
    async (anime: AnimeMedia, episodeNumber: number) => {
      if (!user) {
        requestSignIn('Sign in with Google to check off watched episodes.');
        return;
      }
      const existing = watchlist[anime.id];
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
      const nextStatus: WatchStatus =
        total && nextEps >= total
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
    async (anilistId: number) => {
      if (!user) return;
      const docPath = `users/${user.uid}/watchlist/${anilistId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'watchlist', String(anilistId)));
        await deleteDoc(doc(db, 'groupWatchlist', `${user.uid}_${anilistId}`)).catch(() => undefined);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    },
    [user]
  );

  const submitAnimeRequest = useCallback(
    async (anime: AnimeMedia, requestNote: string): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in with Google to submit a Telegram / link request.');
        return false;
      }
      const id = `${user.uid}_${anime.id}_${Date.now()}`;
      const path = `requests/${id}`;
      const title = getPreferredTitle(anime.title).slice(0, 240);
      const userName = currentUserProfile.displayName.slice(0, 80);
      const userPhoto = sanitizeAvatarString(currentUserProfile.photoURL);
      const coverImage = (anime.coverImage.extraLarge || anime.coverImage.large || '').slice(0, 500);

      try {
        await setDoc(doc(db, 'requests', id), {
          uid: user.uid,
          userName,
          ...(userPhoto ? {userPhoto} : {}),
          anilistId: anime.id,
          animeTitle: title,
          ...(coverImage ? {coverImage} : {}),
          requestNote: (requestNote.trim() || '1080p Dual Audio Telegram link').slice(0, 300),
          status: 'Pending',
          visibility: 'friends',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, requestSignIn, currentUserProfile]
  );

  const toggleRequestStatus = useCallback(
    async (req: AnimeRequest) => {
      if (!user || !isAdmin || !req.id) return;
      const path = `requests/${req.id}`;
      const nextStatus = req.status === 'Pending' ? 'Added' : 'Pending';
      try {
        await updateDoc(doc(db, 'requests', req.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin]
  );

  const deleteAnimeRequest = useCallback(
    async (requestId: string) => {
      if (!user) return;
      const path = `requests/${requestId}`;
      try {
        await deleteDoc(doc(db, 'requests', requestId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const createPoll = useCallback(
    async (question: string, options: WatchPollOption[]): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in with Google to start a group watch poll.');
        return false;
      }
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
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, requestSignIn, currentUserProfile.displayName]
  );

  const votePoll = useCallback(
    async (pollId: string, optionId: string) => {
      if (!user) {
        requestSignIn('Sign in with Google to vote in group polls.');
        return;
      }
      const path = `polls/${pollId}/votes/${user.uid}`;
      try {
        await setDoc(doc(db, 'polls', pollId, 'votes', user.uid), {
          uid: user.uid,
          pollId,
          optionId: optionId.slice(0, 64),
          userName: currentUserProfile.displayName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, requestSignIn, currentUserProfile.displayName]
  );

  const deletePoll = useCallback(
    async (pollId: string) => {
      if (!user) return;
      const path = `polls/${pollId}`;
      try {
        await deleteDoc(doc(db, 'polls', pollId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user]
  );

  const reportBrokenLink = useCallback(
    async (link: DirectLink, reason = 'Link dead or expired'): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in with Google to report broken links.');
        return false;
      }
      const id = `rep_${link.id.slice(0, 20)}_${user.uid.slice(0, 8)}_${Date.now().toString(36)}`;
      const path = `broken_link_reports/${id}`;
      try {
        await setDoc(doc(db, 'broken_link_reports', id), {
          uid: user.uid,
          userName: currentUserProfile.displayName.slice(0, 80),
          linkId: link.id,
          anilistId: link.anilistId,
          animeTitle: link.animeTitle.slice(0, 240),
          buttonLabel: link.buttonLabel.slice(0, 120),
          url: link.url.slice(0, 1000),
          reason: reason.trim().slice(0, 300) || 'Dead or expired link',
          status: 'Open',
          visibility: 'friends',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, requestSignIn, currentUserProfile.displayName]
  );

  const resolveBrokenLinkReport = useCallback(
    async (reportId: string) => {
      if (!user || !isAdmin) return;
      const path = `broken_link_reports/${reportId}`;
      try {
        await updateDoc(doc(db, 'broken_link_reports', reportId), {
          status: 'Resolved',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin]
  );

  const removeBrokenLinkAndResolve = useCallback(
    async (report: BrokenLinkReport) => {
      if (!user || !isAdmin) return;
      await deleteDoc(doc(db, 'direct_links', report.linkId)).catch(() => undefined);
      await resolveBrokenLinkReport(report.id);
    },
    [user, isAdmin, resolveBrokenLinkReport]
  );

  const addDirectLink = useCallback(
    async (input: DirectLinkInput) => {
      if (!user || !isAdmin) {
        throw new Error('Only the app owner or designated admins can add direct links.');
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

      try {
        await setDoc(doc(db, 'direct_links', id), {
          anilistId: cleanAnilistId,
          animeTitle: cleanTitle,
          ...(cleanCover ? {coverImage: cleanCover} : {}),
          buttonLabel: cleanLabel,
          platformType: input.platformType === 'website' ? 'website' : 'telegram',
          languageCategory: normalizeLanguageCategory(input.languageCategory),
          url: cleanUrl,
          ...(cleanQuality ? {qualityTag: cleanQuality} : {}),
          ...(cleanNotes ? {notes: cleanNotes} : {}),
          visibility: 'friends',
          createdBy: user.uid,
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, isAdmin]
  );

  const updateDirectLink = useCallback(
    async (linkId: string, input: DirectLinkInput) => {
      if (!user || !isAdmin) {
        throw new Error('Only the app owner or designated admins can update direct links.');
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
      try {
        await updateDoc(doc(db, 'direct_links', linkId), {
          anilistId: cleanAnilistId,
          animeTitle: cleanTitle,
          coverImage: cleanCover,
          buttonLabel: cleanLabel,
          platformType: input.platformType === 'website' ? 'website' : 'telegram',
          languageCategory: normalizeLanguageCategory(input.languageCategory),
          url: cleanUrl,
          qualityTag: cleanQuality,
          notes: cleanNotes,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, isAdmin]
  );

  const deleteDirectLink = useCallback(
    async (linkId: string) => {
      if (!user || !isAdmin) return;
      const path = `direct_links/${linkId}`;
      try {
        await deleteDoc(doc(db, 'direct_links', linkId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [user, isAdmin]
  );

  const saveAdminSettings = useCallback(
    async (templates: SearchSiteTemplate[], extensions?: MangaExtension[]) => {
      if (!user || !isAdmin) return;
      const path = 'settings/public';
      const sanitizedTemplates = templates.slice(0, 25).map((t) => ({
        id: t.id.slice(0, 40),
        name: t.name.slice(0, 60),
        urlTemplate: t.urlTemplate.slice(0, 300),
        ...(t.accentColor ? {accentColor: t.accentColor.slice(0, 24)} : {}),
        languageCategory: normalizeLanguageCategory(t.languageCategory),
      }));
      const sanitizedExtensions = (extensions ?? mangaExtensions).slice(0, 25).map((ext) => ({
        id: ext.id.slice(0, 40),
        name: ext.name.slice(0, 60),
        urlTemplate: ext.urlTemplate.slice(0, 300),
        enabled: Boolean(ext.enabled),
      }));

      try {
        await setDoc(doc(db, 'settings', 'public'), {
          searchTemplates: sanitizedTemplates,
          mangaExtensions: sanitizedExtensions,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [user, isAdmin, mangaExtensions]
  );

  const grantAdminUid = useCallback(
    async (targetUid: string, label: string) => {
      if (!user || !isAdmin) return;
      const cleanUid = targetUid.trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
        throw new Error('Invalid UID format.');
      }
      const path = `admins/${cleanUid}`;
      try {
        await setDoc(doc(db, 'admins', cleanUid), {
          uid: cleanUid,
          label: label.trim().slice(0, 80) || 'Friend Admin',
          grantedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [user, isAdmin]
  );

  const watchlistArray = useMemo(
    () =>
      Object.values(watchlist).sort(
        (a, b) => getTimestampMillis(b.updatedAt) - getTimestampMillis(a.updatedAt)
      ),
    [watchlist]
  );

  const exportBackupJson = useCallback((): string => {
    const {aiApiKey: _omit, ...safePrefs} = preferences;
    const payload: BackupPayload = {
      app: 'Ryuxy',
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      preferences: safePrefs,
      mangaExtensions,
      watchlist: watchlistArray,
    };
    return JSON.stringify(payload, null, 2);
  }, [preferences, mangaExtensions, watchlistArray]);

  const importBackupJson = useCallback(
    async (rawJson: string): Promise<{importedCount: number}> => {
      const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid Ryuxy backup file.');
      }

      if (parsed.preferences && typeof parsed.preferences === 'object') {
        updatePreferences({
          theme: parsed.preferences.theme ?? preferences.theme,
          defaultAudio: parsed.preferences.defaultAudio ?? preferences.defaultAudio,
          spoilerProtection: Boolean(parsed.preferences.spoilerProtection),
          dataSaver: Boolean(parsed.preferences.dataSaver),
          customAvatarUrl:
            typeof parsed.preferences.customAvatarUrl === 'string'
              ? sanitizeAvatarString(parsed.preferences.customAvatarUrl)
              : preferences.customAvatarUrl ?? '',
        });
      }

      if (Array.isArray(parsed.mangaExtensions) && parsed.mangaExtensions.length > 0) {
        const cleanExts = parsed.mangaExtensions
          .filter((e) => e && typeof e.name === 'string' && typeof e.urlTemplate === 'string')
          .slice(0, 25)
          .map((e) => ({
            id: String(e.id || `ext-${Date.now()}`).slice(0, 40),
            name: e.name.slice(0, 60),
            urlTemplate: e.urlTemplate.slice(0, 300),
            enabled: Boolean(e.enabled),
          }));
        if (cleanExts.length > 0) setMangaExtensions(cleanExts);
      }

      let importedCount = 0;
      if (Array.isArray(parsed.watchlist)) {
        const nextLocal: Record<number, WatchlistEntry> = {...watchlist};
        for (const item of parsed.watchlist) {
          if (!item || typeof item.anilistId !== 'number' || !item.title) continue;
          const cleanEntry: WatchlistEntry = {
            uid: user?.uid || item.uid || 'local',
            anilistId: item.anilistId,
            malId: item.malId ?? null,
            title: String(item.title).slice(0, 240),
            coverImage: item.coverImage ? String(item.coverImage).slice(0, 500) : undefined,
            format: sanitizeFormat(item.format, item.mediaType),
            mediaType: item.mediaType === 'MANGA' ? 'MANGA' : 'ANIME',
            countryOfOrigin: sanitizeOrigin(item.countryOfOrigin),
            totalEpisodes: item.totalEpisodes ?? null,
            status: ['watching', 'watch_later', 'completed', 'dropped'].includes(item.status)
              ? item.status
              : 'watching',
            episodesWatched: Math.max(0, Math.min(5000, Math.round(item.episodesWatched || 0))),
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

          if (user) {
            const ref = doc(db, 'users', user.uid, 'watchlist', String(cleanEntry.anilistId));
            const snap = await getDoc(ref);
            const writeObj = {
              uid: user.uid,
              anilistId: cleanEntry.anilistId,
              ...(cleanEntry.malId ? {malId: cleanEntry.malId} : {}),
              title: cleanEntry.title,
              ...(cleanEntry.coverImage ? {coverImage: cleanEntry.coverImage} : {}),
              format: cleanEntry.format,
              ...(cleanEntry.mediaType ? {mediaType: cleanEntry.mediaType} : {}),
              ...(cleanEntry.countryOfOrigin ? {countryOfOrigin: cleanEntry.countryOfOrigin} : {}),
              ...(cleanEntry.totalEpisodes !== null && cleanEntry.totalEpisodes !== undefined
                ? {totalEpisodes: cleanEntry.totalEpisodes}
                : {}),
              status: cleanEntry.status,
              episodesWatched: cleanEntry.episodesWatched,
              watchedEpisodeNumbers: cleanEntry.watchedEpisodeNumbers ?? [],
              ...(cleanEntry.rating ? {rating: cleanEntry.rating} : {}),
              mustWatch: cleanEntry.mustWatch,
              genres: cleanEntry.genres ?? [],
              customTags: cleanEntry.customTags ?? [],
              ...(cleanEntry.notes ? {notes: cleanEntry.notes} : {}),
              updatedAt: serverTimestamp(),
            };
            if (!snap.exists()) {
              await setDoc(ref, writeObj);
            } else {
              const {uid: _u, anilistId: _a, ...updateObj} = writeObj;
              await updateDoc(ref, updateObj);
            }
          }
        }
        setWatchlist(nextLocal);
        try {
          localStorage.setItem(OFFLINE_WATCHLIST_CACHE_KEY, JSON.stringify(nextLocal));
        } catch {
          // ignore
        }
      }

      return {importedCount};
    },
    [preferences.theme, preferences.defaultAudio, preferences.customAvatarUrl, updatePreferences, watchlist, user]
  );

  const value: VaultContextValue = {
    user,
    authReady,
    isAdmin,
    currentUserProfile,
    watchlist,
    watchlistArray,
    groupWatchlist,
    friendProfiles,
    activities,
    requests,
    polls,
    pollVotes,
    brokenLinkReports,
    searchTemplates,
    directLinks,
    directLinksLoading,
    mangaExtensions,
    preferences,
    activeAvatarUrl,
    hasServerAiKey,
    signInPromptOpen,
    setSignInPromptOpen,
    signInReason,
    requestSignIn,
    signIn,
    signOut,
    updatePreferences,
    setCustomAvatar,
    checkUsernameAvailable,
    updateUserProfile,
    addMangaExtension,
    toggleMangaExtension,
    removeMangaExtension,
    resetMangaExtensions,
    exportBackupJson,
    importBackupJson,
    upsertWatchlist,
    incrementEpisode,
    toggleEpisodeNumber,
    recordLastUsedSite,
    updateWatchlistTags,
    removeFromWatchlist,
    postReviewActivity,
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
    saveAdminSettings,
    grantAdminUid,
  };

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
};

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
