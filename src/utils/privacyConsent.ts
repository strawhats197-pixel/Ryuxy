export const PRIVACY_CONSENT_STORAGE_KEY = 'rx_dpdp_privacy_consent_v1';
export const PRIVACY_CONSENT_VERSION = '2026-12-30';

export interface StoredPrivacyConsent {
  accepted: boolean;
  version: string;
  acceptedAt: string;
}

/**
 * Checks whether a valid DPDP age & Privacy Policy consent record is stored locally.
 */
export function hasAcceptedPrivacyConsent(
  raw: string | null | undefined,
  requiredVersion = PRIVACY_CONSENT_VERSION
): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredPrivacyConsent>;
    return parsed?.accepted === true && parsed?.version === requiredVersion;
  } catch {
    return false;
  }
}

/**
 * Builds the JSON payload stored after a user checks the age & Privacy Policy consent box.
 */
export function serializePrivacyConsent(nowIso?: string): string {
  const payload: StoredPrivacyConsent = {
    accepted: true,
    version: PRIVACY_CONSENT_VERSION,
    acceptedAt: nowIso || new Date().toISOString(),
  };
  return JSON.stringify(payload);
}

export function readLocalPrivacyConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return hasAcceptedPrivacyConsent(
      window.localStorage.getItem(PRIVACY_CONSENT_STORAGE_KEY)
    );
  } catch {
    return false;
  }
}

export function saveLocalPrivacyConsent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      PRIVACY_CONSENT_STORAGE_KEY,
      serializePrivacyConsent()
    );
  } catch {
    // Ignore storage write errors in restricted browsing contexts
  }
}

/**
 * Returns whether the DPDP consent checkbox must be checked before submitting
 * the given auth flow. Guest Mode and returning Email/Phone sign-ins are never blocked.
 */
export function isPrivacyConsentRequiredForAuthAction(params: {
  tab: 'google' | 'email' | 'phone';
  emailMode: 'login' | 'register';
  phoneMode: 'login' | 'register';
  alreadyConsented: boolean;
}): boolean {
  if (params.tab === 'email') return params.emailMode === 'register';
  if (params.tab === 'phone') return params.phoneMode === 'register';
  // Google Sign-In handles both first-time sign-up and returning sign-in;
  // only gate first-time onboarding before consent has been recorded locally.
  return !params.alreadyConsented;
}
