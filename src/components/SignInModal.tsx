import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {KeyRound, Mail, Phone, ShieldCheck, UserPlus, X} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  extractAuthErrorDetails,
  formatAuthErrorMessage,
  getAuthPersistenceError,
  registerWithEmail,
  registerWithPhonePin,
  retryAuthPersistenceInitialization,
  signInWithEmail,
  signInWithPhonePin,
} from '../lib/firebase';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import {
  isPrivacyConsentRequiredForAuthAction,
  readLocalPrivacyConsent,
  saveLocalPrivacyConsent,
} from '../utils/privacyConsent';

type AuthTab = 'google' | 'email' | 'phone';

export const SignInModal: React.FC = () => {
  const {user, authReady, signInPromptOpen, setSignInPromptOpen, signInReason, signIn} =
    useVault();
  const [tab, setTab] = useState<AuthTab>('google');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Email/Password state
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Phone + 6-Digit PIN state (zero SMS billing)
  const [phoneMode, setPhoneMode] = useState<'login' | 'register'>('login');
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phonePin, setPhonePin] = useState('');
  const [phoneDisplayName, setPhoneDisplayName] = useState('');

  const [persistenceError, setPersistenceError] = useState<string | null>(() =>
    getAuthPersistenceError()
  );
  const [retryingStorage, setRetryingStorage] = useState(false);
  const [alreadyConsented, setAlreadyConsented] = useState<boolean>(() =>
    readLocalPrivacyConsent()
  );
  const [consentChecked, setConsentChecked] = useState<boolean>(() =>
    readLocalPrivacyConsent()
  );
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const mountedRef = useRef(true);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!signInPromptOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setPhonePin('');
      setError('');
      setNotice('');
    } else {
      setPersistenceError(getAuthPersistenceError());
      const stored = readLocalPrivacyConsent();
      setAlreadyConsented(stored);
      setConsentChecked(stored);
    }
  }, [signInPromptOpen]);

  if (!authReady || user || !signInPromptOpen) return null;

  const handleRetryStorage = async () => {
    setRetryingStorage(true);
    try {
      const ok = await retryAuthPersistenceInitialization();
      if (!mountedRef.current) return;
      const nextErr = getAuthPersistenceError();
      setPersistenceError(nextErr);
      if (ok && !nextErr) {
        setError('');
        setNotice('Persistent storage initialized. You can sign in now.');
      }
    } finally {
      if (mountedRef.current) {
        setRetryingStorage(false);
      }
    }
  };

  const consentRequired = isPrivacyConsentRequiredForAuthAction({
    tab,
    emailMode,
    phoneMode,
    alreadyConsented,
  });

  const requireConsentOrError = (): boolean => {
    if (consentRequired && !consentChecked) {
      setError('Please confirm the 18+ / parental consent and Privacy Policy checkbox to continue.');
      return false;
    }
    if (consentChecked && !alreadyConsented) {
      saveLocalPrivacyConsent();
      setAlreadyConsented(true);
    }
    return true;
  };

  const handleGoogleSignIn = async () => {
    if (!requireConsentOrError()) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      await signIn();
      if (!mountedRef.current) return;
      setPersistenceError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setPersistenceError(getAuthPersistenceError());
      const {code, message} = extractAuthErrorDetails(err);
      setError(
        message ||
          (code ? `Google Sign-In failed (${code}).` : 'Unable to complete Google Sign-In.')
      );
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailMode === 'register' && !requireConsentOrError()) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (emailMode === 'register') {
        if (!displayName.trim()) throw new Error('Enter a display name for your profile.');
        await registerWithEmail(email, password, displayName);
        if (!mountedRef.current) return;
        setPersistenceError(null);
        setNotice(
          'Account created! Check your inbox for the verification link to unlock cloud writes.'
        );
        if (closeTimerRef.current !== null) {
          window.clearTimeout(closeTimerRef.current);
        }
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = null;
          if (mountedRef.current) {
            setSignInPromptOpen(false);
          }
        }, 1800);
      } else {
        await signInWithEmail(email, password);
        if (!mountedRef.current) return;
        setPersistenceError(null);
        setSignInPromptOpen(false);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setPersistenceError(getAuthPersistenceError());
      setError(formatAuthErrorMessage(err, 'Email authentication failed.'));
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  const handlePhonePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneMode === 'register' && !requireConsentOrError()) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (phoneMode === 'register') {
        if (!phoneDisplayName.trim()) {
          throw new Error('Enter a display name for your profile.');
        }
        await registerWithPhonePin(countryCode, phoneNumber, phonePin, phoneDisplayName);
        if (!mountedRef.current) return;
        setPersistenceError(null);
        setNotice('Mobile + PIN account created and connected!');
      } else {
        await signInWithPhonePin(countryCode, phoneNumber, phonePin);
        if (!mountedRef.current) return;
        setPersistenceError(null);
      }
      setSignInPromptOpen(false);
    } catch (err) {
      if (!mountedRef.current) return;
      setPersistenceError(getAuthPersistenceError());
      setError(formatAuthErrorMessage(err, 'Mobile + PIN authentication failed.'));
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
      <div className="rx-glass-panel w-full max-w-md sm:max-w-lg max-h-[82dvh] overflow-y-auto rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/40 flex items-center justify-center text-[var(--rx-accent-bright)]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-white">Connect Your Ryuxy</h3>
              <p className="text-xs text-slate-400">Unified sync · link providers anytime</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSignInPromptOpen(false)}
            aria-label="Close sign in dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{signInReason}</p>

        {/* Auth Method Selector */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-black/40 border border-white/10">
          {(
            [
              {id: 'google', label: 'Google', icon: ShieldCheck},
              {id: 'email', label: 'Email', icon: Mail},
              {id: 'phone', label: 'Phone + PIN', icon: Phone},
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError('');
                  setNotice('');
                }}
                className={`min-h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                  tab === item.id
                    ? 'bg-[var(--rx-accent)] text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {persistenceError && (
          <div className="text-xs text-amber-100 bg-amber-500/15 border border-amber-400/35 rounded-xl p-3 space-y-2">
            <p className="leading-relaxed">{persistenceError}</p>
            <button
              type="button"
              disabled={retryingStorage}
              onClick={() => void handleRetryStorage()}
              className="px-3 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-100 font-semibold transition disabled:opacity-50"
            >
              {retryingStorage ? 'Checking Storage...' : 'Retry Storage Check'}
            </button>
          </div>
        )}

        {error && (
          <p className="text-xs text-rose-200 bg-rose-500/20 border border-rose-500/35 rounded-xl p-3">
            {error}
          </p>
        )}

        {notice && (
          <p className="text-xs text-emerald-200 bg-emerald-500/20 border border-emerald-500/35 rounded-xl p-3">
            {notice}
          </p>
        )}

        {consentRequired && (
          <label
            data-testid="dpdp-consent-row"
            className="flex items-start gap-2.5 rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2.5 text-[11.5px] leading-snug text-slate-300 cursor-pointer"
          >
            <input
              type="checkbox"
              data-testid="dpdp-consent-checkbox"
              checked={consentChecked}
              onChange={(e) => {
                setConsentChecked(e.target.checked);
                if (e.target.checked) setError('');
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--rx-accent)] cursor-pointer"
            />
            <span>
              I confirm I am 18+ (or have parental/guardian consent) and agree to the{' '}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setPrivacyOpen(true);
                }}
                className="underline font-semibold text-white hover:text-[var(--rx-accent-bright)] cursor-pointer"
              >
                Privacy Policy
              </button>
              .
            </span>
          </label>
        )}

        {tab === 'google' && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={loading || (consentRequired && !consentChecked)}
              className="min-h-[48px] w-full flex items-center justify-center gap-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
            </button>
          </div>
        )}

        {tab === 'email' && (
          <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setEmailMode('login')}
                className={`flex-1 py-2 rounded-xl border font-semibold ${
                  emailMode === 'login'
                    ? 'bg-white/10 border-white/25 text-white'
                    : 'border-white/10 text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setEmailMode('register')}
                className={`flex-1 py-2 rounded-xl border font-semibold ${
                  emailMode === 'register'
                    ? 'bg-white/10 border-white/25 text-white'
                    : 'border-white/10 text-slate-400'
                }`}
              >
                Create Account
              </button>
            </div>

            {emailMode === 'register' && (
              <input
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display Name"
                className="w-full min-h-11 px-3.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
              />
            )}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full min-h-11 px-3.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (6+ chars)"
              className="w-full min-h-11 px-3.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
            />
            <button
              type="submit"
              disabled={loading || (emailMode === 'register' && !consentChecked)}
              className="rx-pill-cta w-full min-h-11 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {emailMode === 'register' ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>
                {loading
                  ? 'Authenticating...'
                  : emailMode === 'register'
                  ? 'Create Account'
                  : 'Sign In with Email'}
              </span>
            </button>
          </form>
        )}

        {tab === 'phone' && (
          <form onSubmit={(e) => void handlePhonePinSubmit(e)} className="space-y-3">
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPhoneMode('login')}
                className={`flex-1 py-2 rounded-xl border font-semibold ${
                  phoneMode === 'login'
                    ? 'bg-white/10 border-white/25 text-white'
                    : 'border-white/10 text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setPhoneMode('register')}
                className={`flex-1 py-2 rounded-xl border font-semibold ${
                  phoneMode === 'register'
                    ? 'bg-white/10 border-white/25 text-white'
                    : 'border-white/10 text-slate-400'
                }`}
              >
                Create Account
              </button>
            </div>

            {phoneMode === 'register' && (
              <input
                type="text"
                required
                maxLength={80}
                value={phoneDisplayName}
                onChange={(e) => setPhoneDisplayName(e.target.value)}
                placeholder="Display Name"
                className="w-full min-h-11 px-3.5 rounded-xl bg-black/40 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
              />
            )}

            <div className="flex gap-2">
              <select
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                aria-label="Country code"
                className="w-24 min-h-11 px-2 rounded-xl bg-black/40 border border-white/15 text-xs font-mono text-white focus:outline-none focus:border-[var(--rx-accent)]"
              >
                <option value="+91">+91 IN</option>
                <option value="+1">+1 US</option>
                <option value="+44">+44 UK</option>
                <option value="+81">+81 JP</option>
                <option value="+82">+82 KR</option>
                <option value="+61">+61 AU</option>
                <option value="+65">+65 SG</option>
                <option value="+971">+971 AE</option>
              </select>
              <input
                type="tel"
                inputMode="numeric"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 15))}
                placeholder="Mobile number"
                className="flex-1 min-h-11 px-3.5 rounded-xl bg-black/40 border border-white/15 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
              />
            </div>

            <input
              type="password"
              inputMode="numeric"
              required
              minLength={6}
              maxLength={12}
              value={phonePin}
              onChange={(e) => setPhonePin(e.target.value.slice(0, 12))}
              placeholder="6-Digit Security PIN"
              className="w-full min-h-11 px-3.5 rounded-xl bg-black/40 border border-white/15 text-sm font-mono tracking-[0.2em] text-white placeholder:text-slate-500 placeholder:tracking-normal focus:outline-none focus:border-[var(--rx-accent)]"
            />

            <button
              type="submit"
              disabled={loading || (phoneMode === 'register' && !consentChecked)}
              className="rx-pill-cta w-full min-h-11 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Phone className="w-4 h-4" />
              <span>
                {loading
                  ? 'Authenticating...'
                  : phoneMode === 'register'
                  ? 'Create Phone + PIN Account'
                  : 'Sign In with Phone + PIN'}
              </span>
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => setSignInPromptOpen(false)}
          className="min-h-[44px] w-full rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-medium text-sm transition-colors"
        >
          Continue Browsing as Guest
        </button>
      </div>
      <PrivacyPolicyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>,
    document.body
  );
};
