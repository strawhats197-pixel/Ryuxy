import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, X } from 'lucide-react';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Quiet-luxury Privacy Policy & DPDP/GDPR disclosure modal accurately describing
 * Firebase Auth, Firestore sync, Raphael AI chat, self-hosted/system fonts, and
 * user data deletion controls.
 */
export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Privacy Policy"
      onClick={onClose}
      className="fixed inset-0 z-[180] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[84dvh] rounded-[24px] bg-[var(--bg-base)] border border-[var(--rx-border)] text-[var(--rx-text)] shadow-2xl flex flex-col overflow-hidden"
        style={{ backgroundColor: 'var(--bg-base)' }}
      >
        <div className="px-5 py-4 border-b border-[var(--rx-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--rx-surface)] border border-[var(--rx-border)] flex items-center justify-center text-[var(--rx-accent-text)] shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-[15px] font-bold text-[var(--rx-text)] truncate">
                Privacy Policy
              </h2>
              <p className="text-[11px] text-[var(--rx-text-muted)]">
                Effective December 30, 2026
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy Policy"
            className="w-9 h-9 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text)] flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.94]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4 text-[13px] leading-relaxed text-[var(--rx-text-muted)]">
          <p className="text-[var(--rx-text)]">
            Ryuxy is designed for privacy-first anime, cinema, and manga tracking. You can browse in Guest Mode without creating an account or sending personal account data to the cloud.
          </p>

          <section className="space-y-1.5">
            <h3 className="font-display text-[13px] font-semibold text-[var(--rx-text)]">
              1. Account Authentication (Firebase Auth)
            </h3>
            <p>
              When you choose to sign in, Ryuxy uses Google Firebase Authentication to verify your account via Google Sign-In, Email &amp; Password, or Phone + PIN. Authentication identifiers (such as your Firebase UID, email address, display name, and optional profile photo) are used strictly to keep you signed in and secure your account.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-[13px] font-semibold text-[var(--rx-text)]">
              2. Cloud Watchlist &amp; Profile Sync (Firestore)
            </h3>
            <p>
              If you sign in, your watchlist, episode and chapter progress, custom collections, XP/Sequence rank, theme preferences, and optional friend connections are synced to Cloud Firestore so they stay available across devices. Offline chapter downloads and local reader settings remain stored on your device.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-[13px] font-semibold text-[var(--rx-text)]">
              3. Raphael AI Chat
            </h3>
            <p>
              When you actively send a message to Raphael AI, your prompt (and minimal media context needed to answer your question) is transmitted to the Gemini API to generate a response. Please avoid sharing sensitive personal information in AI chat messages.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-[13px] font-semibold text-[var(--rx-text)]">
              4. Zero Third-Party Trackers or External Font CDNs
            </h3>
            <p>
              Ryuxy does not embed third-party session replay, keystroke logging, or advertising trackers (such as Hotjar, Microsoft Clarity, FullStory, or PostHog replay). External Google Fonts CDN requests are disabled so loading fonts does not share your IP address with third-party font servers.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-[13px] font-semibold text-[var(--rx-text)]">
              5. Age &amp; Parental Consent (DPDP Compliance)
            </h3>
            <p>
              Creating an account requires confirming that you are at least 18 years old or have verifiable parental/guardian consent. Guest browsing remains available without an account.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-[13px] font-semibold text-[var(--rx-text)]">
              6. Your Rights &amp; Account Deletion
            </h3>
            <p>
              You may access, update, export, or permanently delete your Ryuxy account and associated cloud data at any time from{' '}
              <span className="font-semibold text-[var(--rx-text)]">
                Settings → Security → Delete Account &amp; Data
              </span>{' '}
              (or the Delete Account action on your Profile). Account deletion requires explicit confirmation and removes your account record.
            </p>
          </section>
        </div>

        <div className="px-5 py-3 border-t border-[var(--rx-border)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[42px] rounded-full text-xs font-bold bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)] cursor-pointer active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--rx-accent)',
              color: 'var(--rx-accent-ink, #FFFFFF)',
            }}
          >
            Got It
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
