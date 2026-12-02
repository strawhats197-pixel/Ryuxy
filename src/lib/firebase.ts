import {Capacitor} from '@capacitor/core';
import {FirebaseAuthentication} from '@capacitor-firebase/authentication';
import {initializeApp} from 'firebase/app';
import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPhoneNumber,
  PhoneAuthProvider,
  RecaptchaVerifier,
  sendEmailVerification,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  UserCredential,
} from 'firebase/auth';
import {doc, getDocFromServer, getFirestore} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const ADMIN_OWNER_EMAIL = 'strawhats197@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export function clearUserLocalCaches(): void {
  try {
    const exactKeys = new Set([
      'ryuxy_suwayomi_prefs_v1',
      'ryuxy_cinema_keys_v1',
      'ryuxy_hidden_sites_v1',
      'ryuxy_xp_ledger_v1',
      'ryuxy_trivia_daily_v1',
      'ryuxy_onboarding_done_v1',
      'ryuxy_dismissed_update_tag',
    ]);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        exactKeys.has(k) ||
        k.startsWith('ryuxy_offline_queue') ||
        k.startsWith('ryuxy_watchlist_cache') ||
        k.startsWith('ryuxy_catch_up_') ||
        k.startsWith('ryuxy_filler_') ||
        k.startsWith('ryuxy_wrapped_') ||
        k.startsWith('ryuxy_prefs_v1') ||
        k.startsWith('ryuxy_user_cache') ||
        k.startsWith('ryuxy_xp_v1') ||
        k.startsWith('ryuxy_profile_v1') ||
        k.startsWith('ryuxy_anime_episodes_v1')
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage cleanup errors
  }
}

export async function signInWithGooglePopup(): Promise<UserCredential> {
  if (Capacitor.isNativePlatform()) {
    const result = await FirebaseAuthentication.signInWithGoogle();
    const idToken = result.credential?.idToken ?? null;
    const accessToken = result.credential?.accessToken ?? null;
    if (!idToken && !accessToken) {
      throw new Error('Native Google Sign-In did not return a valid credential token.');
    }
    const credential = GoogleAuthProvider.credential(idToken, accessToken);
    return signInWithCredential(auth, credential);
  }
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string): Promise<UserCredential> {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<UserCredential> {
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
  const credential = EmailAuthProvider.credential(email.trim(), password);
  return linkWithCredential(auth.currentUser, credential);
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

export async function signInWithPhonePin(
  countryCode: string,
  phoneNumber: string,
  pin: string
): Promise<{credential: UserCredential; displayPhone: string}> {
  const {syntheticEmail, password, displayPhone} = formatPhonePinCredentials(
    countryCode,
    phoneNumber,
    pin
  );
  const credential = await signInWithEmailAndPassword(auth, syntheticEmail, password);
  return {credential, displayPhone};
}

export async function registerWithPhonePin(
  countryCode: string,
  phoneNumber: string,
  pin: string,
  displayName?: string
): Promise<{credential: UserCredential; displayPhone: string}> {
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
  return {credential, displayPhone};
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

      void (async () => {
        try {
          const hSent = await FirebaseAuthentication.addListener('phoneCodeSent', (event) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            cleanup();
            resolve({mode: 'native', verificationId: event.verificationId});
          });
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
          cleanupHandles.push(hSent, hFailed, hCompleted);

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
}

export async function confirmPhoneOtp(
  session: PhoneOtpSession,
  otpCode: string,
  isLinking = false
): Promise<UserCredential> {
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
  clearUserLocalCaches();
  if (Capacitor.isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // ignore native signout failure
    }
  }
  return signOut(auth);
}
