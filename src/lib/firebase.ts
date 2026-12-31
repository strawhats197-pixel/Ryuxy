import {Capacitor} from '@capacitor/core';
import {FirebaseAuthentication} from '@capacitor-firebase/authentication';
import {initializeApp} from 'firebase/app';
import {clearAppLockStorage} from './appLock';
import {
  Auth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  ConfirmationResult,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  linkWithCredential,
  linkWithPhoneNumber,
  PhoneAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  RecaptchaVerifier,
  sendEmailVerification,
  setPersistence,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  unlink,
  updatePassword,
  updateProfile,
  User,
  UserCredential,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {evictRebuildableLocalStorageCaches} from '../services/idbCache';

export const ADMIN_OWNER_EMAIL = 'strawhats197@gmail.com';

// Free bloated rebuildable API/metadata caches stored in localStorage by older builds
// before Firebase Auth initializes, while preserving all user data and firebase:* keys.
evictRebuildableLocalStorageCaches();

const app = initializeApp(firebaseConfig);

const isNativeCapacitor = Capacitor.isNativePlatform();

type ExtendedFirestoreSettings = Parameters<typeof initializeFirestore>[1] & {
  useFetchStreams?: boolean;
};

function createFirestoreInstance(): Firestore {
  try {
    // Force XHR long-polling with fetch streams disabled across both Web (proxied/iframe previews)
    // and native Capacitor WebViews to prevent WebChannel buffering-proxy stalls that exceed
    // Firestore's 10s OnlineStateTracker timeout.
    const settings: ExtendedFirestoreSettings = {
      experimentalForceLongPolling: true,
      experimentalLongPollingOptions: {timeoutSeconds: 8},
      useFetchStreams: false,
      ignoreUndefinedProperties: true,
    };
    return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
// On Capacitor Android WebView, indexedDBLocalPersistence has far larger storage quota than
// localStorage and prevents QuotaExceededError on firebase:authUser:*. Never fall back to
// browserLocalPersistence on native Android. Normal web builds keep browserLocalPersistence available.
const authPersistenceHierarchy = isNativeCapacitor
  ? [indexedDBLocalPersistence]
  : [indexedDBLocalPersistence, browserLocalPersistence];

let initializedWithExplicitPersistence = false;
function createPersistentAuth(): Auth {
  try {
    const instance = initializeAuth(app, {
      persistence: authPersistenceHierarchy,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
    initializedWithExplicitPersistence = true;
    return instance;
  } catch {
    return getAuth(app);
  }
}

export const auth = createPersistentAuth();

export type AuthPersistenceMode = 'indexeddb' | 'localstorage' | 'memory' | 'uninitialized';

interface IndexedDbProbeResult {
  ok: boolean;
  isStorageError: boolean;
  reason: string;
}

function isStorageQuotaError(err: unknown): boolean {
  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as {name?: unknown}).name || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    /QuotaExceededError|NS_ERROR_DOM_QUOTA_REACHED/i.test(name) ||
    /exceeded the quota|quota|storage.*full|disk.*full/i.test(msg)
  );
}

function getActiveFirebasePersistenceType(authInstance: Auth): string {
  try {
    const internal = authInstance as unknown as {
      persistenceManager?: {persistence?: {type?: string}};
    };
    return String(internal.persistenceManager?.persistence?.type || '');
  } catch {
    return '';
  }
}

async function probeIndexedDbSupport(): Promise<IndexedDbProbeResult> {
  if (typeof indexedDB === 'undefined') {
    return {
      ok: false,
      isStorageError: false,
      reason: 'IndexedDB is not supported in this browser or WebView.',
    };
  }

  return new Promise<IndexedDbProbeResult>((resolve) => {
    let settled = false;
    const finish = (result: IndexedDbProbeResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const timer = setTimeout(() => {
      finish({
        ok: false,
        isStorageError: false,
        reason: 'Timed out while initializing IndexedDB storage.',
      });
    }, 4000);

    try {
      const req = indexedDB.open('ryuxy_auth_idb_check', 1);
      req.onupgradeneeded = () => {
        const probeDb = req.result;
        if (!probeDb.objectStoreNames.contains('probe')) {
          probeDb.createObjectStore('probe');
        }
      };
      req.onsuccess = () => {
        const probeDb = req.result;
        try {
          if (!probeDb.objectStoreNames.contains('probe')) {
            probeDb.close();
            finish({ok: true, isStorageError: false, reason: ''});
            return;
          }
          const tx = probeDb.transaction('probe', 'readwrite');
          const store = tx.objectStore('probe');
          store.put('1', 'check');
          store.delete('check');
          tx.oncomplete = () => {
            probeDb.close();
            finish({ok: true, isStorageError: false, reason: ''});
          };
          tx.onerror = () => {
            const err = tx.error;
            probeDb.close();
            finish({
              ok: false,
              isStorageError: isStorageQuotaError(err),
              reason: err?.message || 'IndexedDB write transaction failed.',
            });
          };
          tx.onabort = () => {
            const err = tx.error;
            probeDb.close();
            finish({
              ok: false,
              isStorageError: isStorageQuotaError(err),
              reason: err?.message || 'IndexedDB write transaction was aborted.',
            });
          };
        } catch (txErr) {
          try {
            probeDb.close();
          } catch {
            // ignore
          }
          finish({
            ok: false,
            isStorageError: isStorageQuotaError(txErr),
            reason: txErr instanceof Error ? txErr.message : String(txErr),
          });
        }
      };
      req.onerror = () => {
        const err = req.error;
        finish({
          ok: false,
          isStorageError: isStorageQuotaError(err),
          reason: err?.message || 'Unable to open IndexedDB storage.',
        });
      };
      req.onblocked = () => {
        finish({
          ok: false,
          isStorageError: false,
          reason: 'IndexedDB initialization is blocked by another storage operation.',
        });
      };
    } catch (err) {
      finish({
        ok: false,
        isStorageError: isStorageQuotaError(err),
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

let authPersistenceMode: AuthPersistenceMode = 'uninitialized';
let authPersistenceError: string | null = null;
let persistenceReadyPromise: Promise<void> | null = null;

export function getAuthPersistenceError(): string | null {
  return authPersistenceError;
}

export function getAuthPersistenceMode(): AuthPersistenceMode {
  return authPersistenceMode;
}

export function ensureAuthPersistenceReady(): Promise<void> {
  if (!persistenceReadyPromise) {
    persistenceReadyPromise = (async () => {
      try {
        const [idbProbe] = await Promise.all([probeIndexedDbSupport(), auth.authStateReady()]);
        const activeType = getActiveFirebasePersistenceType(auth);

        if (isNativeCapacitor) {
          if (!idbProbe.ok) {
            authPersistenceMode = 'memory';
            authPersistenceError =
              `Unable to initialize persistent Android storage (IndexedDB): ${idbProbe.reason} ` +
              'Free some device storage or restart Ryuxy and tap Retry.';
            return;
          }

          if (!initializedWithExplicitPersistence || activeType === 'NONE' || !activeType) {
            try {
              await setPersistence(auth, indexedDBLocalPersistence);
            } catch (err) {
              authPersistenceMode = 'memory';
              const detail = err instanceof Error ? err.message : String(err);
              authPersistenceError =
                `Firebase could not enable IndexedDB persistence on this device (${detail}). ` +
                'Free some storage space or restart Ryuxy and tap Retry.';
              return;
            }
          }

          if (getActiveFirebasePersistenceType(auth) === 'NONE') {
            authPersistenceMode = 'memory';
            authPersistenceError =
              'Firebase Auth fell back to temporary memory storage because IndexedDB could not be initialized. Restart Ryuxy or tap Retry.';
            return;
          }

          authPersistenceMode = 'indexeddb';
          authPersistenceError = null;
          return;
        }

        // Normal Web / PWA builds: prefer IndexedDB, keep browserLocalPersistence as non-quota fallback
        if (!initializedWithExplicitPersistence) {
          if (idbProbe.ok) {
            await setPersistence(auth, indexedDBLocalPersistence).catch(() => undefined);
            authPersistenceMode = 'indexeddb';
          } else if (idbProbe.isStorageError) {
            authPersistenceMode = 'memory';
            authPersistenceError =
              `Browser IndexedDB storage failed (${idbProbe.reason}). Free browser site storage and retry.`;
            return;
          } else {
            await setPersistence(auth, browserLocalPersistence).catch(() => undefined);
            authPersistenceMode = 'localstorage';
          }
        } else if (!idbProbe.ok && idbProbe.isStorageError) {
          authPersistenceMode = 'memory';
          authPersistenceError =
            `Browser IndexedDB storage failed (${idbProbe.reason}). Free browser site storage and retry.`;
          return;
        } else {
          authPersistenceMode = activeType === 'NONE' ? 'memory' : 'indexeddb';
        }

        authPersistenceError = null;
      } catch (err) {
        authPersistenceMode = 'memory';
        const detail = err instanceof Error ? err.message : String(err);
        authPersistenceError = `Failed to initialize authentication storage (${detail}). Tap Retry to recover.`;
      }
    })();
  }
  return persistenceReadyPromise;
}

export async function retryAuthPersistenceInitialization(): Promise<boolean> {
  persistenceReadyPromise = null;
  authPersistenceError = null;
  await ensureAuthPersistenceReady();
  return authPersistenceError === null;
}

async function assertPersistentAuthReady(): Promise<void> {
  await ensureAuthPersistenceReady();
  if (authPersistenceError) {
    const recovered = await retryAuthPersistenceInitialization();
    if (!recovered && authPersistenceError) {
      throw new Error(authPersistenceError);
    }
  }
}

if (typeof window !== 'undefined') {
  void ensureAuthPersistenceReady();
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isQuotaExceededError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code?: unknown}).code || '')
      : '';
  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = `${code} ${msg}`.toLowerCase();
  return (
    lower.includes('resource-exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('quota_exceeded')
  );
}

export function isTransientFirestoreError(error: unknown): boolean {
  if (isQuotaExceededError(error)) return true;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code?: unknown}).code || '').toLowerCase()
      : '';
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    code.includes('unavailable') ||
    code.includes('deadline-exceeded') ||
    code.includes('aborted') ||
    code.includes('cancelled') ||
    msg.includes('unavailable') ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('internal assertion failed') ||
    msg.includes('id: ca9') ||
    msg.includes('id: b815')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreErrorMessage(
  error: unknown,
  fallback = 'Unable to sync right now. Please try again.'
): string {
  let raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && (trimmed.includes('"authInfo"') || trimmed.includes('"operationType"'))) {
    try {
      const parsed = JSON.parse(trimmed) as {error?: string};
      if (typeof parsed?.error === 'string' && parsed.error.trim()) {
        raw = parsed.error.trim();
      }
    } catch {
      raw = '';
    }
  }
  const lower = raw.toLowerCase();
  if (!lower) return fallback;
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'Cloud sync permission denied. Please make sure you are signed in and try again.';
  }
  if (lower.includes('unauthenticated')) {
    return 'Please sign in again to save changes to your cloud list.';
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline') || lower.includes('failed to fetch')) {
    return 'Connection issue detected. Please check your internet and try again.';
  }
  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return 'Storage or sync quota reached temporarily. Please try again shortly.';
  }
  if (raw.startsWith('{') || raw.includes('authInfo') || raw.includes('providerInfo') || raw.includes('userId')) {
    return fallback;
  }
  return raw;
}

let activeConnectionTest: Promise<void> | null = null;

async function testConnection() {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  if (activeConnectionTest) return activeConnectionTest;

  activeConnectionTest = (async () => {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes('the client is offline') &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        console.error('Please check your Firebase configuration.');
      }
    } finally {
      activeConnectionTest = null;
    }
  })();

  return activeConnectionTest;
}

if (typeof window !== 'undefined') {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    void testConnection();
  }
}

export function isSyntheticPhoneEmail(email?: string | null): boolean {
  const normalized = (email || '').trim().toLowerCase();
  return Boolean(normalized) && /@(phone\.)?ryuxy\.app$/i.test(normalized);
}

export function resolvePrimaryEmail(user: User | null | undefined): string {
  if (!user) return '';
  const providers = Array.isArray(user.providerData) ? user.providerData : [];
  const googleEmail = providers.find(
    (p) => p.providerId === 'google.com' && p.email && !isSyntheticPhoneEmail(p.email)
  )?.email;
  if (googleEmail) return googleEmail.trim();

  if (user.email && !isSyntheticPhoneEmail(user.email)) {
    return user.email.trim();
  }

  const otherEmail = providers.find((p) => p.email && !isSyntheticPhoneEmail(p.email))?.email;
  return otherEmail ? otherEmail.trim() : '';
}

export interface LinkedProviderStatus {
  googleConnected: boolean;
  phonePinLinked: boolean;
  emailPasswordLinked: boolean;
  hasPasswordSlotInUse: boolean;
}

export function getLinkedProviderStatus(user: User | null | undefined): LinkedProviderStatus {
  if (!user) {
    return {
      googleConnected: false,
      phonePinLinked: false,
      emailPasswordLinked: false,
      hasPasswordSlotInUse: false,
    };
  }
  const providers = Array.isArray(user.providerData) ? user.providerData : [];
  const googleConnected = providers.some((p) => p.providerId === 'google.com');
  const hasPhoneProvider = providers.some((p) => p.providerId === 'phone');
  const passwordEntries = providers.filter((p) => p.providerId === 'password');

  const phonePinViaPassword = passwordEntries.some((p) => isSyntheticPhoneEmail(p.email));
  const emailViaPassword = passwordEntries.some(
    (p) => Boolean(p.email) && !isSyntheticPhoneEmail(p.email)
  );
  const fallbackSyntheticOnUser =
    passwordEntries.length > 0 &&
    !emailViaPassword &&
    isSyntheticPhoneEmail(user.email);
  const fallbackRealEmailOnUser =
    passwordEntries.length > 0 &&
    !phonePinViaPassword &&
    Boolean(user.email) &&
    !isSyntheticPhoneEmail(user.email);

  const phonePinLinked =
    hasPhoneProvider ||
    phonePinViaPassword ||
    fallbackSyntheticOnUser ||
    isSyntheticPhoneEmail(user.email);
  const emailPasswordLinked = emailViaPassword || fallbackRealEmailOnUser;

  return {
    googleConnected,
    phonePinLinked,
    emailPasswordLinked,
    hasPasswordSlotInUse: passwordEntries.length > 0,
  };
}

export function getSanitizedLinkedProviders(user: User | null | undefined): string[] {
  if (!user) return [];
  const status = getLinkedProviderStatus(user);
  const out: string[] = [];
  if (status.googleConnected) out.push('google.com');
  if (status.emailPasswordLinked) out.push('password');
  if (status.phonePinLinked) out.push('phone_pin');
  return out.slice(0, 10);
}

export function normalizeStaffRole(
  role?: string | null,
  isOwnerFlag?: boolean
): 'owner' | 'admin' | 'member' {
  if (isOwnerFlag === true) return 'owner';
  const r = (role || '').trim().toLowerCase();
  if (r === 'owner' || r === 'monarch') return 'owner';
  if (r === 'admin' || r === 'sentinel') return 'admin';
  return 'member';
}

export function isOwnerAuthUser(
  user: User | null | undefined,
  userDoc?: {role?: string; isOwner?: boolean; email?: string} | null
): boolean {
  if (!user) return false;
  const target = ADMIN_OWNER_EMAIL.toLowerCase();
  const providers = Array.isArray(user.providerData) ? user.providerData : [];

  const hasGoogleOwner = providers.some(
    (p) => p.providerId === 'google.com' && (p.email || '').trim().toLowerCase() === target
  );
  if (hasGoogleOwner) return true;

  if (user.emailVerified && (user.email || '').trim().toLowerCase() === target) {
    return true;
  }

  if (
    user.emailVerified &&
    providers.some((p) => (p.email || '').trim().toLowerCase() === target)
  ) {
    return true;
  }

  if (userDoc) {
    if (userDoc.isOwner === true) return true;
    const docRole = (userDoc.role || '').trim().toLowerCase();
    if (docRole === 'owner' || docRole === 'monarch') return true;
    if (
      (userDoc.email || '').trim().toLowerCase() === target &&
      (user.emailVerified || hasGoogleOwner)
    ) {
      return true;
    }
  }

  return false;
}

export function extractAuthErrorDetails(err: unknown): {code: string; message: string} {
  if (err instanceof Error) {
    const rawCode =
      'code' in err && (err as {code?: unknown}).code != null
        ? String((err as {code?: unknown}).code)
        : '';
    return {code: rawCode.trim(), message: err.message.trim()};
  }
  if (typeof err === 'object' && err !== null) {
    const obj = err as {code?: unknown; message?: unknown; errorMessage?: unknown};
    const rawCode = obj.code != null ? String(obj.code).trim() : '';
    const rawMsg =
      typeof obj.message === 'string'
        ? obj.message.trim()
        : typeof obj.errorMessage === 'string'
        ? obj.errorMessage.trim()
        : '';
    if (rawMsg || rawCode) {
      return {code: rawCode, message: rawMsg || rawCode};
    }
    try {
      return {code: '', message: JSON.stringify(err)};
    } catch {
      return {code: '', message: String(err)};
    }
  }
  return {code: '', message: String(err ?? '').trim()};
}

function isUserCancellationError(err: unknown): boolean {
  const {code, message} = extractAuthErrorDetails(err);
  const combined = `${code} ${message}`.trim();
  if (!combined) return false;
  if (
    /no\s+credentials?\s+available|no_credential|nocredential|temporarily\s+blocked/i.test(
      combined
    )
  ) {
    return false;
  }
  return (
    /(^|\b)(12501|16)\s*:?/i.test(combined) ||
    /TYPE_USER_CANCELED|GetCredentialCancellationException|user[_\s-]*cancel|cancel(?:ed|led)\s+by\s+(?:the\s+)?user|popup-closed-by-user|sign_in_cancelled/i.test(
      combined
    )
  );
}

function formatNativeGoogleSignInFailure(primaryErr: unknown, fallbackErr?: unknown): Error {
  const target = fallbackErr ?? primaryErr;
  const targetDetails = extractAuthErrorDetails(target);
  const primaryDetails = extractAuthErrorDetails(primaryErr);
  const targetText = `${targetDetails.code ? `${targetDetails.code}: ` : ''}${targetDetails.message}`.trim();
  const primaryText = `${primaryDetails.code ? `${primaryDetails.code}: ` : ''}${primaryDetails.message}`.trim();

  if (isUserCancellationError(target)) {
    return new Error('Google Sign-In was canceled.');
  }
  if (/(^|\b)10\s*:|DEVELOPER_ERROR/i.test(targetText)) {
    return new Error(
      `Google Sign-In configuration error (${targetText}). Verify the APK signing SHA-1 fingerprint matches com.ryuxy.app in Firebase Console and default_web_client_id matches google-services.json.`
    );
  }
  if (/12500\s*:|SIGN_IN_FAILED/i.test(targetText)) {
    return new Error(
      `Google Sign-In failed (${targetText}). Ensure Google Sign-In is enabled in Firebase Authentication and Google Play Services is updated.`
    );
  }
  if (/no\s+credentials?\s+available|NoCredentialException/i.test(targetText)) {
    return new Error(
      `Google Sign-In could not find a Google account credential (${targetText}). Ensure a Google account is signed in on this device and the APK SHA-1 is registered for com.ryuxy.app in Firebase Console.`
    );
  }
  if (/network|(^|\b)7\s*:|NETWORK_ERROR/i.test(targetText)) {
    return new Error(
      `Network error during Google Sign-In (${targetText}). Check your internet connection and try again.`
    );
  }

  if (fallbackErr && primaryText && primaryText !== targetText) {
    return new Error(
      `Google Sign-In failed (${targetText || 'unknown native error'}; Credential Manager: ${primaryText}).`
    );
  }
  return new Error(
    targetText ? `Google Sign-In failed: ${targetText}` : 'Unable to complete Google Sign-In.'
  );
}

export function formatAuthErrorMessage(err: unknown, fallback = 'Authentication failed.'): string {
  const {code, message} = extractAuthErrorDetails(err);
  switch (code) {
    case 'auth/requires-recent-login':
      return 'For security, please re-authenticate before completing this action.';
    case 'auth/credential-already-in-use':
    case 'auth/email-already-in-use':
      return 'Those credentials are already linked to another Ryuxy account.';
    case 'auth/provider-already-linked':
      return 'A backup password or Mobile + PIN login is already linked to this account. Unlink it first to replace it.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
      return 'Invalid credentials or PIN. Please check and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing.';
    default:
      return message || fallback;
  }
}

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export function getUserAvatarStorageKey(uid: string): string {
  return `ryuxy_avatar_${uid}`;
}

export function clearUserLocalCaches(options?: {
  deleteAvatarUid?: string;
  deleteAppLockUid?: string;
  preserveUidBackups?: boolean;
}): void {
  try {
    const uidToClear = options?.deleteAppLockUid ?? options?.deleteAvatarUid;
    if (options?.deleteAvatarUid) {
      localStorage.removeItem(getUserAvatarStorageKey(options.deleteAvatarUid));
    }
    if (uidToClear) {
      clearAppLockStorage(uidToClear);
    }
    const preserveUidBackups = options?.preserveUidBackups === true;
    const exactKeys = new Set([
      'ryuxy_suwayomi_prefs_v1',
      'ryuxy_cinema_keys_v1',
      'ryuxy_hidden_sites_v1',
      'ryuxy_xp_ledger_v1',
      'ryuxy_trivia_daily_v1',
      'ryuxy_onboarding_done_v1',
      'ryuxy_onboarding_seen',
      'ryuxy_dismissed_update_tag',
      'ryuxy_profile_meta_v1',
      'ryuxy_xp_stats_v1',
      'ryuxy_user_app_settings_v1',
      'ryuxy_watchlist_cache_v1',
      'ryuxy_offline_queue_v1',
    ]);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || k.startsWith('firebase:')) continue;
      if (
        preserveUidBackups &&
        (k.startsWith('ryuxy_watchlist_cache_v1_') ||
          k.startsWith('ryuxy_offline_queue_v1_') ||
          k.startsWith('ryuxy_profile_meta_v1_') ||
          k.startsWith('ryuxy_xp_stats_v1_') ||
          k.startsWith('ryuxy_user_app_settings_v1_') ||
          k.startsWith('ryuxy_onboarding_done_v1_') ||
          k.startsWith('ryuxy_public_shelf_v1_') ||
          k.startsWith('ryuxy_friend_profiles_cache_v1_') ||
          k.startsWith('ryuxy_friendships_cache_v1_') ||
          k.startsWith('ryuxy_pending_profile_sync_v1_'))
      ) {
        continue;
      }
      if (
        exactKeys.has(k) ||
        k.startsWith('ryuxy_offline_queue') ||
        k.startsWith('ryuxy_watchlist_cache') ||
        k.startsWith('ryuxy_onboarding_seen') ||
        k.startsWith('ryuxy_catch_up_') ||
        k.startsWith('ryuxy_filler_') ||
        k.startsWith('ryuxy_wrapped_') ||
        k.startsWith('ryuxy_prefs_v1') ||
        k.startsWith('ryuxy_manga_extensions_v1') ||
        k.startsWith('ryuxy_user_cache') ||
        k.startsWith('ryuxy_xp_v1') ||
        k.startsWith('ryuxy_profile_v1') ||
        k.startsWith('ryuxy_anime_episodes_v1')
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    // Strip legacy shared customAvatarUrl and sensitive aiApiKey from preferences so neither leaks across accounts
    try {
      const rawPrefs = localStorage.getItem('ryuxy_preferences_v1');
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs) as Record<string, unknown>;
        let changed = false;
        if ('customAvatarUrl' in parsed && parsed.customAvatarUrl) {
          parsed.customAvatarUrl = '';
          changed = true;
        }
        if ('aiApiKey' in parsed && parsed.aiApiKey) {
          parsed.aiApiKey = '';
          changed = true;
        }
        if (changed) {
          localStorage.setItem('ryuxy_preferences_v1', JSON.stringify(parsed));
        }
      }
    } catch {
      // ignore
    }
  } catch {
    // ignore storage cleanup errors
  }
}

async function nativeSignInWithGoogleCompat() {
  if (!Capacitor.isPluginAvailable('FirebaseAuthentication')) {
    throw new Error(
      'Native FirebaseAuthentication plugin is unavailable on this Android build. Please update or reinstall the APK.'
    );
  }

  let cmError: unknown = null;
  try {
    const cmResult = await FirebaseAuthentication.signInWithGoogle({
      useCredentialManager: true,
    });
    if (cmResult?.credential?.idToken || cmResult?.credential?.accessToken) {
      return cmResult;
    }
    cmError = new Error('Credential Manager returned an empty Google credential.');
  } catch (err) {
    if (isUserCancellationError(err)) {
      throw formatNativeGoogleSignInFailure(err);
    }
    cmError = err;
  }

  try {
    const legacyResult = await FirebaseAuthentication.signInWithGoogle({
      useCredentialManager: false,
    });
    if (legacyResult?.credential?.idToken || legacyResult?.credential?.accessToken) {
      return legacyResult;
    }
    throw new Error('Legacy Google Sign-In returned an empty Google credential.');
  } catch (legacyErr) {
    throw formatNativeGoogleSignInFailure(cmError, legacyErr);
  }
}

export async function signInWithGooglePopup(): Promise<UserCredential> {
  await assertPersistentAuthReady();
  if (Capacitor.isNativePlatform()) {
    const result = await nativeSignInWithGoogleCompat();
    const idToken = result.credential?.idToken ?? null;
    const accessToken = result.credential?.accessToken ?? null;
    if (!idToken && !accessToken) {
      throw new Error('Native Google Sign-In did not return a valid credential token.');
    }
    const credential = GoogleAuthProvider.credential(idToken, accessToken);
    try {
      return await signInWithCredential(auth, credential);
    } catch (err) {
      const {code, message} = extractAuthErrorDetails(err);
      if (code === 'auth/invalid-credential') {
        throw new Error(
          `Firebase rejected the Google ID token (${code}: ${message}). Verify Google Sign-In is enabled in Firebase Authentication and default_web_client_id matches google-services.json.`
        );
      }
      throw err;
    }
  }
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string): Promise<UserCredential> {
  await assertPersistentAuthReady();
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<UserCredential> {
  await assertPersistentAuthReady();
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName?.trim()) {
    await updateProfile(cred.user, {displayName: displayName.trim().slice(0, 80)});
  }
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // ignore verification mail throttling
  }
  return cred;
}

export async function linkEmailPasswordToCurrentUser(
  email: string,
  password: string
): Promise<UserCredential> {
  if (!auth.currentUser) {
    throw new Error('Sign in first to link an email and password.');
  }
  const cleanEmail = email.trim();
  if (isSyntheticPhoneEmail(cleanEmail)) {
    throw new Error('Please enter a valid personal email address.');
  }
  const credential = EmailAuthProvider.credential(cleanEmail, password);
  const res = await linkWithCredential(auth.currentUser, credential);
  try {
    await auth.currentUser.reload();
  } catch {
    // ignore reload errors
  }
  return res;
}

export function formatPhonePinCredentials(
  countryCode: string,
  phoneNumber: string,
  pin: string
): {syntheticEmail: string; password: string; displayPhone: string} {
  const ccDigits = countryCode.replace(/\D/g, '');
  const phoneDigits = phoneNumber.replace(/\D/g, '');
  const combined = `${ccDigits}${phoneDigits}`;
  if (combined.length < 7 || combined.length > 18) {
    throw new Error('Enter a valid country code and mobile number.');
  }
  const cleanPin = pin.trim();
  if (cleanPin.length < 6) {
    throw new Error('PIN must be at least 6 characters or digits.');
  }
  return {
    syntheticEmail: `${combined}@phone.ryuxy.app`,
    password: `RYUXY_PIN_${cleanPin}`,
    displayPhone: `+${ccDigits} ${phoneDigits}`,
  };
}

const phonePinAttemptMap = new Map<string, {fails: number; lockedUntil: number}>();
const PHONE_PIN_MAX_FREE_ATTEMPTS = 5;

function getPhonePinCooldownSeconds(key: string): number {
  const entry = phonePinAttemptMap.get(key);
  if (!entry || entry.lockedUntil <= Date.now()) return 0;
  return Math.ceil((entry.lockedUntil - Date.now()) / 1000);
}

function recordPhonePinFailure(key: string): void {
  const prev = phonePinAttemptMap.get(key) ?? {fails: 0, lockedUntil: 0};
  const fails = prev.fails + 1;
  if (fails < PHONE_PIN_MAX_FREE_ATTEMPTS) {
    phonePinAttemptMap.set(key, {fails, lockedUntil: 0});
    return;
  }
  const exponent = Math.min(fails - PHONE_PIN_MAX_FREE_ATTEMPTS, 4);
  const cooldownMs = Math.min(30_000 * 2 ** exponent, 5 * 60_000);
  phonePinAttemptMap.set(key, {fails, lockedUntil: Date.now() + cooldownMs});
}

export async function signInWithPhonePin(
  countryCode: string,
  phoneNumber: string,
  pin: string
): Promise<{credential: UserCredential; displayPhone: string}> {
  await assertPersistentAuthReady();
  const {syntheticEmail, password, displayPhone} = formatPhonePinCredentials(
    countryCode,
    phoneNumber,
    pin
  );
  const waitSec = getPhonePinCooldownSeconds(syntheticEmail);
  if (waitSec > 0) {
    throw new Error(`Too many failed attempts. Please wait ${waitSec}s and try again.`);
  }
  try {
    const credential = await signInWithEmailAndPassword(auth, syntheticEmail, password);
    phonePinAttemptMap.delete(syntheticEmail);
    return {credential, displayPhone};
  } catch (err) {
    recordPhonePinFailure(syntheticEmail);
    throw err;
  }
}

export async function registerWithPhonePin(
  countryCode: string,
  phoneNumber: string,
  pin: string,
  displayName?: string
): Promise<{credential: UserCredential; displayPhone: string}> {
  await assertPersistentAuthReady();
  const {syntheticEmail, password, displayPhone} = formatPhonePinCredentials(
    countryCode,
    phoneNumber,
    pin
  );
  const credential = await createUserWithEmailAndPassword(auth, syntheticEmail, password);
  if (displayName?.trim()) {
    await updateProfile(credential.user, {displayName: displayName.trim().slice(0, 80)});
  }
  return {credential, displayPhone};
}

export async function linkPhonePinToCurrentUser(
  countryCode: string,
  phoneNumber: string,
  pin: string
): Promise<{credential: UserCredential; displayPhone: string}> {
  if (!auth.currentUser) {
    throw new Error('Sign in first to link a mobile number + PIN.');
  }
  const {syntheticEmail, password, displayPhone} = formatPhonePinCredentials(
    countryCode,
    phoneNumber,
    pin
  );
  const cred = EmailAuthProvider.credential(syntheticEmail, password);
  const credential = await linkWithCredential(auth.currentUser, cred);
  try {
    await auth.currentUser.reload();
  } catch {
    // ignore reload errors
  }
  return {credential, displayPhone};
}

export async function unlinkPhonePinFromCurrentUser(): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Sign in first to manage linked sign-in methods.');
  }
  const status = getLinkedProviderStatus(current);
  if (!status.phonePinLinked) {
    throw new Error('Mobile + PIN is not currently linked to this account.');
  }
  if (!status.googleConnected && !status.emailPasswordLinked) {
    throw new Error(
      'Link Google or Email & Password before unlinking Mobile + PIN so you do not lose access.'
    );
  }
  const providers = Array.isArray(current.providerData) ? current.providerData : [];
  const hasPhoneProvider = providers.some((p) => p.providerId === 'phone');
  const passwordEntries = providers.filter((p) => p.providerId === 'password');
  const hasPasswordPhonePin =
    passwordEntries.some((p) => isSyntheticPhoneEmail(p.email)) ||
    (passwordEntries.length > 0 && !status.emailPasswordLinked);

  if (hasPhoneProvider) {
    await unlink(current, 'phone');
  }
  if (hasPasswordPhonePin) {
    await unlink(current, 'password');
  }
  try {
    await current.reload();
  } catch {
    // ignore reload errors
  }
}

export async function reauthenticateWithGoogle(): Promise<UserCredential> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('No active session to re-authenticate.');
  }
  if (Capacitor.isNativePlatform()) {
    const result = await nativeSignInWithGoogleCompat();
    const idToken = result.credential?.idToken ?? null;
    const accessToken = result.credential?.accessToken ?? null;
    if (!idToken && !accessToken) {
      throw new Error('Native Google re-authentication did not return a valid credential.');
    }
    const credential = GoogleAuthProvider.credential(idToken, accessToken);
    return reauthenticateWithCredential(current, credential);
  }
  return reauthenticateWithPopup(current, googleProvider);
}

export async function reauthenticateWithEmailPassword(
  email: string,
  password: string
): Promise<UserCredential> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('No active session to re-authenticate.');
  }
  const credential = EmailAuthProvider.credential(email.trim(), password);
  return reauthenticateWithCredential(current, credential);
}

export async function reauthenticateWithPhonePin(
  countryCode: string,
  phoneNumber: string,
  pin: string
): Promise<UserCredential> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('No active session to re-authenticate.');
  }
  const {syntheticEmail, password} = formatPhonePinCredentials(countryCode, phoneNumber, pin);
  const credential = EmailAuthProvider.credential(syntheticEmail, password);
  return reauthenticateWithCredential(current, credential);
}

export async function changeAccountPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Sign in first to change your password.');
  }
  const email = resolvePrimaryEmail(current);
  if (!email) {
    throw new Error('No email address is linked to this account.');
  }
  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  const credential = EmailAuthProvider.credential(email, currentPassword);
  await reauthenticateWithCredential(current, credential);
  await updatePassword(current, newPassword);
}

export async function changeAccountPhonePin(
  countryCode: string,
  phoneNumber: string,
  currentPin: string,
  newPin: string
): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Sign in first to change your 6-digit PIN.');
  }
  const cleanNewPin = newPin.trim();
  if (!/^\d{6}$/.test(cleanNewPin)) {
    throw new Error('New PIN must be exactly 6 digits.');
  }
  await reauthenticateWithPhonePin(countryCode, phoneNumber, currentPin);
  await updatePassword(current, `RYUXY_PIN_${cleanNewPin}`);
}

export type {AppLockConfig, AppLockLockoutStatus} from './appLock';
export {
  clearAppLockStorage,
  getAppLockConfig,
  getAppLockLockoutStatus,
  hashAppLockPin,
  setAppLockConfig,
  verifyAppLockPin,
} from './appLock';

export async function deleteCurrentFirebaseUser(): Promise<void> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('No signed-in user to delete.');
  }
  await deleteUser(current);
}

export interface PhoneOtpSession {
  mode: 'web' | 'native';
  verificationId?: string;
  confirmationResult?: ConfirmationResult;
  autoCompletedCredential?: ReturnType<typeof PhoneAuthProvider.credential>;
}

let activeRecaptcha: RecaptchaVerifier | null = null;

export function clearRecaptchaVerifier(): void {
  if (activeRecaptcha) {
    try {
      activeRecaptcha.clear();
    } catch {
      // ignore
    }
    activeRecaptcha = null;
  }
}

export async function sendPhoneOtp(
  phoneNumber: string,
  recaptchaContainerId: string,
  isLinking = false
): Promise<PhoneOtpSession> {
  await assertPersistentAuthReady();
  const cleanPhone = phoneNumber.trim();
  if (!/^\+[1-9]\d{6,14}$/.test(cleanPhone)) {
    throw new Error('Enter phone number in international E.164 format (e.g. +919876543210).');
  }

  if (Capacitor.isNativePlatform()) {
    return new Promise<PhoneOtpSession>((resolve, reject) => {
      let settled = false;
      const cleanupHandles: Array<{remove: () => Promise<void>}> = [];

      const cleanup = () => {
        cleanupHandles.forEach((h) => {
          void h.remove().catch(() => {});
        });
      };

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error('Phone verification timed out. Please try again.'));
        }
      }, 30000);

      const registerHandle = (handle: {remove: () => Promise<void>}) => {
        if (settled) {
          void handle.remove().catch(() => {});
        } else {
          cleanupHandles.push(handle);
        }
      };

      void (async () => {
        try {
          const hSent = await FirebaseAuthentication.addListener('phoneCodeSent', (event) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            cleanup();
            resolve({mode: 'native', verificationId: event.verificationId});
          });
          registerHandle(hSent);
          if (settled) return;

          const hFailed = await FirebaseAuthentication.addListener(
            'phoneVerificationFailed',
            (event) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              cleanup();
              reject(new Error(event.message || 'Phone verification failed.'));
            }
          );
          registerHandle(hFailed);
          if (settled) return;

          const hCompleted = await FirebaseAuthentication.addListener(
            'phoneVerificationCompleted',
            (event) => {
              if (settled) return;
              const vId = (event as {verificationId?: string}).verificationId;
              const smsCode = (event as {smsCode?: string}).smsCode;
              if (vId && smsCode) {
                settled = true;
                clearTimeout(timer);
                cleanup();
                resolve({
                  mode: 'native',
                  verificationId: vId,
                  autoCompletedCredential: PhoneAuthProvider.credential(vId, smsCode),
                });
              }
            }
          );
          registerHandle(hCompleted);
          if (settled) return;

          if (isLinking) {
            await FirebaseAuthentication.linkWithPhoneNumber({phoneNumber: cleanPhone});
          } else {
            await FirebaseAuthentication.signInWithPhoneNumber({phoneNumber: cleanPhone});
          }
        } catch (err) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            cleanup();
            reject(err instanceof Error ? err : new Error('Failed to send OTP.'));
          }
        }
      })();
    });
  }

  clearRecaptchaVerifier();
  activeRecaptcha = new RecaptchaVerifier(auth, recaptchaContainerId, {
    size: 'invisible',
  });

  try {
    if (isLinking) {
      if (!auth.currentUser) throw new Error('Sign in first to link a phone number.');
      const confirmationResult = await linkWithPhoneNumber(
        auth.currentUser,
        cleanPhone,
        activeRecaptcha
      );
      return {mode: 'web', confirmationResult};
    }

    const confirmationResult = await signInWithPhoneNumber(auth, cleanPhone, activeRecaptcha);
    return {mode: 'web', confirmationResult};
  } catch (err) {
    clearRecaptchaVerifier();
    throw err;
  }
}

export async function confirmPhoneOtp(
  session: PhoneOtpSession,
  otpCode: string,
  isLinking = false
): Promise<UserCredential> {
  await assertPersistentAuthReady();
  const cleanCode = otpCode.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Enter the 6-digit SMS verification code.');
  }

  if (session.mode === 'native') {
    const credential =
      session.autoCompletedCredential ??
      PhoneAuthProvider.credential(session.verificationId || '', cleanCode);
    if (isLinking) {
      if (!auth.currentUser) throw new Error('Sign in first to link phone number.');
      return linkWithCredential(auth.currentUser, credential);
    }
    return signInWithCredential(auth, credential);
  }

  if (!session.confirmationResult) {
    throw new Error('OTP session expired. Please request a new code.');
  }
  const res = await session.confirmationResult.confirm(cleanCode);
  clearRecaptchaVerifier();
  return res;
}

export async function signOutAccount() {
  clearUserLocalCaches({preserveUidBackups: true});
  if (Capacitor.isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // ignore native signout failure
    }
  }
  return signOut(auth);
}
