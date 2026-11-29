import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {User, onAuthStateChanged} from 'firebase/auth';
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
import {
  APP_VERSION,
  apiUrl,
  fetchLatestGithubRelease,
  getThemeMeta,
} from '../services/appMeta';
import {
  DEFAULT_MANGA_EXTENSIONS,
  DEFAULT_SEARCH_TEMPLATES,
  DEFAULT_SHEET_LINKS,
  fetchSheetLinks,
  normalizeLanguageCategory,
} from '../services/sheets';
import {
  ActivityItem,
  AnimeMedia,
  AnimeRequest,
  CountryCode,
  FriendProfile,
  GitHubReleaseInfo,
  GroupWatchlistEntry,
  MangaExtension,
  MediaFormat,
  MediaType,
  SearchSiteTemplate,
  SheetDirectLink,
  UserPreferences,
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

interface VaultContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  watchlist: Record<number, WatchlistEntry>;
  watchlistArray: WatchlistEntry[];
  groupWatchlist: GroupWatchlistEntry[];
  friendProfiles: FriendProfile[];
  activities: ActivityItem[];
  requests: AnimeRequest[];
  searchTemplates: SearchSiteTemplate[];
  sheetCsvUrl: string;
  sheetLinks: SheetDirectLink[];
  sheetSource: 'live' | 'sample' | 'cache';
  mangaExtensions: MangaExtension[];
  preferences: UserPreferences;
  activeAvatarUrl: string;
  hasServerAiKey: boolean;
  releaseInfo: GitHubReleaseInfo | null;
  checkingRelease: boolean;
  releaseError: string;
  signInPromptOpen: boolean;
  setSignInPromptOpen: (open: boolean) => void;
  signInReason: string;
  requestSignIn: (reason?: string) => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  setCustomAvatar: (url: string) => Promise<void>;
  addMangaExtension: (name: string, urlTemplate: string) => void;
  toggleMangaExtension: (id: string) => void;
  removeMangaExtension: (id: string) => void;
  resetMangaExtensions: () => void;
  checkGithubUpdates: (repoOverride?: string) => Promise<GitHubReleaseInfo | null>;
  exportBackupJson: () => string;
  importBackupJson: (rawJson: string) => Promise<{importedCount: number}>;
  upsertWatchlist: (
    anime: AnimeMedia,
    patch: Partial<
      Pick<WatchlistEntry, 'status' | 'episodesWatched' | 'watchedEpisodeNumbers' | 'rating' | 'mustWatch' | 'notes'>
    >,
    logActivity?: boolean
  ) => Promise<boolean>;
  incrementEpisode: (entry: WatchlistEntry) => Promise<void>;
  toggleEpisodeNumber: (anime: AnimeMedia, episodeNumber: number) => Promise<void>;
  removeFromWatchlist: (anilistId: number) => Promise<void>;
  postReviewActivity: (
    anime: AnimeMedia,
    payload: {rating?: number | null; mustWatch: boolean; note: string; actionType?: ActivityItem['actionType']}
  ) => Promise<boolean>;
  submitAnimeRequest: (anime: AnimeMedia, requestNote: string) => Promise<boolean>;
  toggleRequestStatus: (req: AnimeRequest) => Promise<void>;
  deleteAnimeRequest: (requestId: string) => Promise<void>;
  saveAdminSettings: (
    sheetCsvUrl: string,
    templates: SearchSiteTemplate[],
    extensions?: MangaExtension[]
  ) => Promise<void>;
  grantAdminUid: (uid: string, label: string) => Promise<void>;
  refreshSheetLinks: () => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

const OFFLINE_WATCHLIST_CACHE_KEY = 'ryuxy_offline_watchlist_v1';
const LEGACY_WATCHLIST_CACHE_KEY = 'anivault_offline_watchlist_v1';
const PREFERENCES_STORAGE_KEY = 'ryuxy_preferences_v1';
const MANGA_EXTENSIONS_KEY = 'ryuxy_manga_extensions_v1';
const GITHUB_CACHE_KEY = 'ryuxy_github_release_cache_v1';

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

  const [searchTemplates, setSearchTemplates] = useState<SearchSiteTemplate[]>(
    DEFAULT_SEARCH_TEMPLATES
  );
  const [sheetCsvUrl, setSheetCsvUrl] = useState<string>('');
  const [sheetLinks, setSheetLinks] = useState<SheetDirectLink[]>(DEFAULT_SHEET_LINKS);
  const [sheetSource, setSheetSource] = useState<'live' | 'sample' | 'cache'>('sample');

  const [hasServerAiKey, setHasServerAiKey] = useState(false);
  const [releaseInfo, setReleaseInfo] = useState<GitHubReleaseInfo | null>(() => {
    try {
      const cached = localStorage.getItem(GITHUB_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as {ts: number; data: GitHubReleaseInfo};
        if (Date.now() - parsed.ts < 1000 * 60 * 30) return parsed.data;
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [checkingRelease, setCheckingRelease] = useState(false);
  const [releaseError, setReleaseError] = useState('');

  const [signInPromptOpen, setSignInPromptOpen] = useState(false);
  const [signInReason, setSignInReason] = useState(
    'Sign in with Google to sync your watchlist and join your friends.'
  );

  // Apply theme CSS attribute & theme-color meta tag immediately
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
  }, [preferences]);

  useEffect(() => {
    try {
      localStorage.setItem(MANGA_EXTENSIONS_KEY, JSON.stringify(mangaExtensions));
    } catch {
      // ignore
    }
  }, [mangaExtensions]);

  // Check if server has a default GEMINI_API_KEY
  useEffect(() => {
    fetch(apiUrl('/api/health'))
      .then((r) => (r.ok ? r.json() : null))
      .then((data: {hasServerKey?: boolean} | null) => {
        if (data && typeof data.hasServerKey === 'boolean') {
          setHasServerAiKey(data.hasServerKey);
        }
      })
      .catch(() => {
        // ignore if static only
      });
  }, []);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => ({...prev, ...patch}));
  }, []);

  const activeAvatarUrl = useMemo(
    () => (preferences.customAvatarUrl?.trim() || user?.photoURL || '').slice(0, 500),
    [preferences.customAvatarUrl, user?.photoURL]
  );

  const setCustomAvatar = useCallback(
    async (rawUrl: string) => {
      const cleaned = rawUrl.trim().slice(0, 500);
      if (cleaned && !cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
        return;
      }
      setPreferences((prev) => ({...prev, customAvatarUrl: cleaned}));

      if (!user) return;
      const targetPhoto = (cleaned || user.photoURL || '').slice(0, 500);
      const userPath = `users/${user.uid}`;
      try {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          await updateDoc(userRef, {
            photoURL: targetPhoto,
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
            photoURL: targetPhoto,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, friendPath);
      }
    },
    [user]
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

  const checkGithubUpdates = useCallback(
    async (repoOverride?: string): Promise<GitHubReleaseInfo | null> => {
      const targetRepo = (repoOverride ?? preferences.githubRepo).trim();
      if (!targetRepo) {
        setReleaseInfo(null);
        setReleaseError('');
        return null;
      }
      setCheckingRelease(true);
      setReleaseError('');
      try {
        const info = await fetchLatestGithubRelease(targetRepo);
        setReleaseInfo(info);
        try {
          localStorage.setItem(GITHUB_CACHE_KEY, JSON.stringify({ts: Date.now(), data: info}));
        } catch {
          // ignore
        }
        return info;
      } catch (err) {
        setReleaseError(err instanceof Error ? err.message : 'Unable to check GitHub updates.');
        return null;
      } finally {
        setCheckingRelease(false);
      }
    },
    [preferences.githubRepo]
  );

  // Auto-check configured GitHub repo on startup if cache expired
  useEffect(() => {
    if (!preferences.githubRepo.trim()) return;
    try {
      const cached = localStorage.getItem(GITHUB_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as {ts: number};
        if (Date.now() - parsed.ts < 1000 * 60 * 30) return;
      }
    } catch {
      // ignore
    }
    void checkGithubUpdates(preferences.githubRepo);
  }, [preferences.githubRepo, checkGithubUpdates]);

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
    setIsAdmin(false);
  }, []);

  // Auth listener & user profile bootstrap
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
        const safeName = (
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
              storedAvatar = parsedPrefs.customAvatarUrl.trim();
            }
          }
        } catch {
          // ignore
        }
        const safePhoto = (storedAvatar || firebaseUser.photoURL || '').slice(0, 500);

        if (!snap.exists() && safeEmail) {
          await setDoc(userRef, {
            uid: firebaseUser.uid,
            displayName: safeName,
            email: safeEmail,
            ...(safePhoto ? {photoURL: safePhoto} : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (snap.exists()) {
          await updateDoc(userRef, {
            displayName: safeName,
            ...(safePhoto ? {photoURL: safePhoto} : {}),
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
            sheetCsvUrl?: string;
            searchTemplates?: SearchSiteTemplate[];
            mangaExtensions?: MangaExtension[];
          };
          if (typeof data.sheetCsvUrl === 'string') {
            setSheetCsvUrl(data.sheetCsvUrl);
          }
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
            // Merge only if user hasn't customized local storage yet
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

  const refreshSheetLinks = useCallback(async () => {
    const res = await fetchSheetLinks(sheetCsvUrl);
    setSheetLinks(res.links);
    setSheetSource(res.source);
  }, [sheetCsvUrl]);

  useEffect(() => {
    void refreshSheetLinks();
  }, [refreshSheetLinks]);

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

      const safeName = (
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'Friend'
      ).slice(0, 80);
      let storedAvatar = '';
      try {
        const rawPrefs = localStorage.getItem(PREFERENCES_STORAGE_KEY);
        if (rawPrefs) {
          const parsedPrefs = JSON.parse(rawPrefs) as Partial<UserPreferences>;
          if (typeof parsedPrefs.customAvatarUrl === 'string') {
            storedAvatar = parsedPrefs.customAvatarUrl.trim();
          }
        }
      } catch {
        // ignore
      }
      const safePhoto = (storedAvatar || firebaseUser.photoURL || '').slice(0, 500);
      const profilePath = `friendProfiles/${firebaseUser.uid}`;

      try {
        const ref = doc(db, 'friendProfiles', firebaseUser.uid);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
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
            displayName: safeName,
            ...(safePhoto ? {photoURL: safePhoto} : {}),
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
    []
  );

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

        const safeName = (user.displayName || user.email?.split('@')[0] || 'Friend').slice(0, 80);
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
            .catch(() => {
              // ignore silent backfill errors
            });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, watchlistPath);
      }
    );

    const groupWatchlistPath = 'groupWatchlist';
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
        handleFirestoreError(err, OperationType.LIST, groupWatchlistPath);
      }
    );

    const friendsPath = 'friendProfiles';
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
        handleFirestoreError(err, OperationType.LIST, friendsPath);
      }
    );

    const activityPath = 'activity';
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
        handleFirestoreError(err, OperationType.LIST, activityPath);
      }
    );

    const requestsPath = 'requests';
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
        handleFirestoreError(err, OperationType.LIST, requestsPath);
      }
    );

    return () => {
      unsubWatchlist();
      unsubGroupWatchlist();
      unsubFriends();
      unsubActivity();
      unsubRequests();
    };
  }, [authReady, user, syncFriendProfileStats]);

  const postReviewActivity = useCallback(
    async (
      anime: AnimeMedia,
      payload: {rating?: number | null; mustWatch: boolean; note: string; actionType?: ActivityItem['actionType']}
    ): Promise<boolean> => {
      if (!user) {
        requestSignIn('Sign in with Google to share ratings and updates with your friends.');
        return false;
      }

      const id = `${user.uid}_${anime.id}_${Date.now()}`;
      const activityPath = `activity/${id}`;
      const title = getPreferredTitle(anime.title).slice(0, 240);
      const userName = (user.displayName || user.email?.split('@')[0] || 'Friend').slice(0, 80);
      const userPhoto = (user.photoURL || '').slice(0, 500);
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
    [user, requestSignIn]
  );

  const upsertWatchlist = useCallback(
    async (
      anime: AnimeMedia,
      patch: Partial<
        Pick<WatchlistEntry, 'status' | 'episodesWatched' | 'watchedEpisodeNumbers' | 'rating' | 'mustWatch' | 'notes'>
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

      const watchedNums = (patch.watchedEpisodeNumbers ?? existing?.watchedEpisodeNumbers ?? []).slice(0, 2000);
      const nextRating = patch.rating !== undefined ? patch.rating : existing?.rating ?? null;
      const nextMustWatch = patch.mustWatch ?? existing?.mustWatch ?? false;
      const nextGenres = (anime.genres?.length ? anime.genres : existing?.genres ?? [])
        .slice(0, 10)
        .map((g) => g.slice(0, 40));
      const nextNotes = (patch.notes ?? existing?.notes ?? '').slice(0, 500);
      const title = getPreferredTitle(anime.title).slice(0, 240);
      const coverImage = (anime.coverImage.extraLarge || anime.coverImage.large || '').slice(0, 500);

      const docPath = `users/${user.uid}/watchlist/${anime.id}`;
      const groupDocId = `${user.uid}_${anime.id}`;
      const groupDocPath = `groupWatchlist/${groupDocId}`;
      const userName = (user.displayName || user.email?.split('@')[0] || 'Friend').slice(0, 80);

      try {
        const ref = doc(db, 'users', user.uid, 'watchlist', String(anime.id));
        const payload = {
          uid: user.uid,
          anilistId: anime.id,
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
          ...(nextNotes ? {notes: nextNotes} : {}),
          updatedAt: serverTimestamp(),
        };

        if (!existing) {
          await setDoc(ref, payload);
        } else {
          await updateDoc(ref, {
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
            ...(nextNotes ? {notes: nextNotes} : {}),
            updatedAt: serverTimestamp(),
          });
        }

        try {
          const groupRef = doc(db, 'groupWatchlist', groupDocId);
          const groupSnap = await getDoc(groupRef);
          const groupPayload = {
            uid: user.uid,
            userName,
            anilistId: anime.id,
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
            visibility: 'friends' as const,
            updatedAt: serverTimestamp(),
          };
          if (!groupSnap.exists()) {
            await setDoc(groupRef, groupPayload);
          } else {
            await updateDoc(groupRef, {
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
            });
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
    [user, watchlist, requestSignIn, postReviewActivity]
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
      const userName = (user.displayName || user.email?.split('@')[0] || 'Friend').slice(0, 80);
      const userPhoto = (user.photoURL || '').slice(0, 500);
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
    [user, requestSignIn]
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

  const saveAdminSettings = useCallback(
    async (
      nextCsvUrl: string,
      templates: SearchSiteTemplate[],
      extensions?: MangaExtension[]
    ) => {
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
          sheetCsvUrl: nextCsvUrl.trim().slice(0, 1000),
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
          githubRepo:
            typeof parsed.preferences.githubRepo === 'string'
              ? parsed.preferences.githubRepo
              : preferences.githubRepo,
          customAvatarUrl:
            typeof parsed.preferences.customAvatarUrl === 'string'
              ? parsed.preferences.customAvatarUrl.slice(0, 500)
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
    [preferences.theme, preferences.defaultAudio, preferences.githubRepo, updatePreferences, watchlist, user]
  );

  const value: VaultContextValue = {
    user,
    authReady,
    isAdmin,
    watchlist,
    watchlistArray,
    groupWatchlist,
    friendProfiles,
    activities,
    requests,
    searchTemplates,
    sheetCsvUrl,
    sheetLinks,
    sheetSource,
    mangaExtensions,
    preferences,
    activeAvatarUrl,
    hasServerAiKey,
    releaseInfo,
    checkingRelease,
    releaseError,
    signInPromptOpen,
    setSignInPromptOpen,
    signInReason,
    requestSignIn,
    signIn,
    signOut,
    updatePreferences,
    setCustomAvatar,
    addMangaExtension,
    toggleMangaExtension,
    removeMangaExtension,
    resetMangaExtensions,
    checkGithubUpdates,
    exportBackupJson,
    importBackupJson,
    upsertWatchlist,
    incrementEpisode,
    toggleEpisodeNumber,
    removeFromWatchlist,
    postReviewActivity,
    submitAnimeRequest,
    toggleRequestStatus,
    deleteAnimeRequest,
    saveAdminSettings,
    grantAdminUid,
    refreshSheetLinks,
  };

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
};

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
