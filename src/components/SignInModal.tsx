import React, {useEffect, useState} from 'react';
import {KeyRound, Mail, Phone, ShieldCheck, UserPlus, X} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  clearRecaptchaVerifier,
  confirmPhoneOtp,
  PhoneOtpSession,
  registerWithEmail,
  sendPhoneOtp,
  signInWithEmail,
} from '../lib/firebase';

type AuthTab = 'google' | 'email' | 'phone';

export const SignInModal: React.FC = () => {
  const {signInPromptOpen, setSignInPromptOpen, signInReason, signIn} = useVault();
  const [tab, setTab] = useState<AuthTab>('google');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Email/Password state
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Phone OTP state
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSession, setOtpSession] = useState<PhoneOtpSession | null>(null);

  useEffect(() => {
    if (!signInPromptOpen) {
      clearRecaptchaVerifier();
      setOtpSession(null);
      setOtpCode('');
      setError('');
      setNotice('');
    }
  }, [signInPromptOpen]);

  if (!signInPromptOpen) return null;

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      await signIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete Google Sign-In.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (emailMode === 'register') {
        if (!displayName.trim()) throw new Error('Enter a display name for your profile.');
        await registerWithEmail(email, password, displayName);
        setNotice(
          'Account created! Check your inbox for the verification link to unlock cloud writes.'
        );
        setTimeout(() => setSignInPromptOpen(false), 1800);
      } else {
        await signInWithEmail(email, password);
        setSignInPromptOpen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Email authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const session = await sendPhoneOtp(phoneNumber, 'ryuxy-signin-recaptcha', false);
      if (session.autoCompletedCredential) {
        await confirmPhoneOtp(session, '000000', false);
        setSignInPromptOpen(false);
        return;
      }
      setOtpSession(session);
      setNotice(`6-digit SMS code sent to ${phoneNumber.trim()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification SMS.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpSession) return;
    setLoading(true);
    setError('');
    try {
      await confirmPhoneOtp(otpSession, otpCode, false);
      setSignInPromptOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
      <div className="rx-glass-panel w-full max-w-md rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xl">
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
              {id: 'phone', label: 'Phone OTP', icon: Phone},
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

        {tab === 'google' && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={loading}
              className="min-h-[48px] w-full flex items-center justify-center gap-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-60"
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
              disabled={loading}
              className="rx-pill-cta w-full min-h-11 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-60"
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
          <div className="space-y-3">
            {!otpSession ? (
              <form onSubmit={(e) => void handleSendOtp(e)} className="space-y-3">
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+919876543210 (include country code)"
                  className="w-full min-h-11 px-3.5 rounded-xl bg-black/40 border border-white/15 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="rx-pill-cta w-full min-h-11 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Phone className="w-4 h-4" />
                  <span>{loading ? 'Sending SMS...' : 'Send 6-Digit Code'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleConfirmOtp(e)} className="space-y-3">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full min-h-11 px-3.5 rounded-xl bg-black/40 border border-white/15 text-center text-base tracking-[0.4em] font-mono text-white placeholder:text-slate-500 placeholder:tracking-normal focus:outline-none focus:border-[var(--rx-accent)]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpSession(null)}
                    className="min-h-11 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="rx-pill-cta flex-1 min-h-11 rounded-xl text-sm font-semibold text-white"
                  >
                    {loading ? 'Verifying...' : 'Verify & Sign In'}
                  </button>
                </div>
              </form>
            )}
            <div id="ryuxy-signin-recaptcha" />
          </div>
        )}

        <button
          type="button"
          onClick={() => setSignInPromptOpen(false)}
          className="min-h-[44px] w-full rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-medium text-sm transition-colors"
        >
          Continue Browsing as Guest
        </button>
      </div>
    </div>
  );
};
