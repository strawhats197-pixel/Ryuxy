import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  BookOpenCheck,
  Check,
  Compass,
  ExternalLink,
  Flame,
  Gift,
  KeyRound,
  Layers,
  LucideIcon,
  MessageCircle,
  Puzzle,
  Share2,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {APP_GUIDE_FEATURES} from '../data/appGuide';
import {AI_PROVIDER_CONFIGS, detectAiProviderFromKey} from '../services/appMeta';
import {openExternalReaderUrl} from '../services/mangaReader';
import {canEvaluateOnboarding} from '../services/part2Logic';

interface OnboardingHighlight {
  icon: LucideIcon;
  label: string;
  detail: string;
}

interface OnboardingStep {
  icon: LucideIcon;
  title: string;
  description: string;
  accent: string;
  highlights: OnboardingHighlight[];
  hasGeminiSetup?: boolean;
}

const STEPS: OnboardingStep[] = [
  {
    icon: Layers,
    title: 'Unified Entertainment Vault',
    description:
      'Track Anime, Manga, Readable Books & Light Novels, and Cinema in one distraction-free vault.',
    accent: 'from-rose-500/25 to-orange-500/15',
    highlights: [
      {
        icon: Compass,
        label: 'Explore Everything in One Place',
        detail:
          'Search Anime, Manga, Movies & Shows with live IMDb ratings, Studio search, and clean Release Status tags.',
      },
      {
        icon: BookOpenCheck,
        label: 'Episodes, Chapters & Readable Books',
        detail:
          'Log episodes and canon chapters, stream OP/ED themes, and read offline-ready books with custom fonts & themes.',
      },
    ],
  },
  {
    icon: Trophy,
    title: 'Lifetime Levels & XP',
    description:
      'Every episode watched, chapter read, series finished, and daily streak permanently levels up your profile from Newbie to Transcended.',
    accent: 'from-amber-500/25 to-violet-500/15',
    highlights: [
      {
        icon: Flame,
        label: 'XP & Streak Multipliers',
        detail:
          'Earn +30 XP per episode, +20 XP per chapter, +200 XP per movie, +300 XP per series completion, +50 XP per rating, and streak bonuses.',
      },
      {
        icon: Trophy,
        label: '10 Celestial Sequences & Prestige',
        detail:
          'Ascend from Sequence 9 · Initiate all the way to Sequence 0 · Transcended (1,000,000 XP), earn Global Top-5 badges, and showcase your top picks.',
      },
    ],
  },
  {
    icon: Puzzle,
    title: 'Extensions & Repo URLs Guide',
    description:
      'Read instantly via built-in manga sources or expand your library by pasting Mihon / Tachiyomi JSON repo URLs.',
    accent: 'from-emerald-500/25 to-amber-500/15',
    highlights: [
      {
        icon: Puzzle,
        label: 'How to Add Extension Repos',
        detail:
          'Find community Mihon / Tachiyomi index.min.json repo links on GitHub or online, then paste them in Manga → Extensions.',
      },
      {
        icon: MessageCircle,
        label: 'Need Help Finding Repos?',
        detail:
          'Connect with fellow readers in Friends or hop into Discord anytime to ask members for working repo links.',
      },
    ],
  },
  {
    icon: Sparkles,
    title: 'Raphael & Free Gemini API Key',
    description:
      'Track shows in plain English ("I finished Frieren"), scan screenshots, and get spoiler-safe "Catch Me Up" recaps.',
    accent: 'from-sky-500/25 to-indigo-500/15',
    hasGeminiSetup: true,
    highlights: [
      {
        icon: KeyRound,
        label: 'Add a Free Gemini Key Anytime',
        detail:
          'Tap Get Free Key in Google AI Studio, copy your key, and paste it below — or later under Profile → AI Settings.',
      },
      {
        icon: Sparkles,
        label: 'Works Right Out of the Box',
        detail:
          'Core tracking, Explore, Manga & Books never require an API key; Gemini simply unlocks deep AI recaps & vision.',
      },
    ],
  },
  {
    icon: Users,
    title: 'Watch Parties, Arena & Wrapped',
    description:
      'Vote on weekend Watch Parties, build Shared Watchlists, battle in Trivia Arena, and export Ryuxy Wrapped.',
    accent: 'from-violet-500/25 to-rose-500/15',
    highlights: [
      {
        icon: MessageCircle,
        label: 'Shared Watchlists & Watch Parties',
        detail:
          'Share Friend IDs to compare Taste Match %, recommend titles on profiles, vote in Squad Polls, and build Shared Watchlists.',
      },
      {
        icon: Swords,
        label: 'Trivia Arena & Ryuxy Wrapped',
        detail:
          'Play Daily Trivia from shows you watched and generate shareable 9:16 Ryuxy Wrapped story cards & videos.',
      },
      {
        icon: Share2,
        label: 'Cloud Sync & Backups',
        detail:
          'Import AniList, MAL, or IMDb lists in seconds and keep your entire vault synced across devices.',
      },
    ],
  },
];

export const OnboardingModal: React.FC = () => {
  const {
    user,
    isAuthResolved,
    isCloudProfileSynced,
    onboardingDone,
    completeOnboarding,
    friendCode,
    redeemedReferralCode,
    redeemReferralCode,
    preferences,
    updatePreferences,
  } = useVault();
  const [stepIdx, setStepIdx] = useState(0);
  const [showHandbook, setShowHandbook] = useState(false);
  const [geminiDraft, setGeminiDraft] = useState(preferences.aiApiKey || '');
  const [geminiSaved, setGeminiSaved] = useState(false);
  const [referralDraft, setReferralDraft] = useState('');
  const [applyingReferral, setApplyingReferral] = useState(false);
  const [referralFeedback, setReferralFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [dismissedLocally, setDismissedLocally] = useState(false);
  const latchOpenRef = useRef(false);
  const geminiTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (geminiTimerRef.current !== null) {
        window.clearTimeout(geminiTimerRef.current);
        geminiTimerRef.current = null;
      }
    };
  }, []);

  const searchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const autostartSkip = searchParams?.get('autostart') === '1';
  const autostartBypass = searchParams?.get('onboarding') === '1';

  const shouldOpen =
    !autostartSkip &&
    !dismissedLocally &&
    (latchOpenRef.current ||
      (canEvaluateOnboarding({
        isAuthResolved,
        isCloudProfileSynced,
        hasCompletedOnboarding: onboardingDone,
        dismissedLocally,
        autostartBypass,
      }) &&
        (autostartBypass || Boolean(user))));

  if (shouldOpen) {
    latchOpenRef.current = true;
  }

  if (!shouldOpen) return null;

  const step = STEPS[stepIdx] ?? STEPS[0];
  const Icon = step.icon;
  const isLast = stepIdx >= STEPS.length - 1;

  const handleSaveGeminiKey = () => {
    updatePreferences({aiApiKey: geminiDraft.trim()});
    setGeminiSaved(true);
    if (geminiTimerRef.current !== null) {
      window.clearTimeout(geminiTimerRef.current);
    }
    geminiTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setGeminiSaved(false);
      geminiTimerRef.current = null;
    }, 2500);
  };

  const handleFinish = async () => {
    latchOpenRef.current = false;
    setDismissedLocally(true);
    try {
      await completeOnboarding();
    } catch {
      // keep locally dismissed even if background profile sync rejects
    }
  };

  const handleApplyReferral = async () => {
    const clean = referralDraft.trim().toUpperCase();
    if (!clean) return;
    setApplyingReferral(true);
    setReferralFeedback(null);
    try {
      const res = await redeemReferralCode(clean);
      setReferralDraft('');
      setReferralFeedback({
        ok: true,
        text: `Applied! +250 XP welcome bonus unlocked (${res.referrerName} earned +500 XP).`,
      });
    } catch (err) {
      setReferralFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to redeem referral code.',
      });
    } finally {
      setApplyingReferral(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to Ryuxy"
        className="w-full max-w-md sm:max-w-xl rounded-2xl bg-[var(--rx-surface)] border border-white/15 shadow-2xl overflow-hidden max-h-[88dvh] overflow-y-auto"
      >
        <div className={`p-5 sm:p-6 bg-gradient-to-br ${step.accent} border-b border-white/10`}>
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-black/30 border border-white/15 text-[11px] font-semibold text-white">
              <Sparkles className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
              <span>Welcome to Ryuxy</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHandbook((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-black/35 hover:bg-black/55 border border-white/15 text-[11px] font-semibold text-white"
              >
                <BookOpenCheck className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                <span>{showHandbook ? 'Guided Tour' : `Full Handbook (${APP_GUIDE_FEATURES.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleFinish()}
                aria-label="Skip onboarding"
                className="w-8 h-8 rounded-full bg-black/30 hover:bg-black/50 text-slate-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-black/35 border border-white/15 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0">
              {showHandbook ? (
                <BookOpenCheck className="w-6 h-6" />
              ) : (
                <Icon className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="text-[11px] font-mono text-slate-300">
                {showHandbook
                  ? 'Complete Feature Handbook · Also in Profile → Ryuxy App Guide'
                  : `Slide ${stepIdx + 1} of ${STEPS.length}`}
              </div>
              <h2 className="font-display text-lg font-bold text-white leading-snug">
                {showHandbook ? 'Every Feature in Ryuxy' : step.title}
              </h2>
            </div>
          </div>
        </div>

        {showHandbook ? (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 gap-3 max-h-[52dvh] overflow-y-auto pr-1">
              {APP_GUIDE_FEATURES.map((feat) => {
                const FeatureIcon = feat.icon;
                return (
                  <article
                    key={feat.id}
                    className="rounded-xl bg-[var(--rx-bg)]/85 border border-white/10 p-3.5 space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/35 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0 mt-0.5">
                        <FeatureIcon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-white leading-snug">
                          {feat.title}
                        </div>
                        <div className="text-[10px] font-mono text-[var(--rx-accent-text)] mt-0.5">
                          {feat.location}
                        </div>
                      </div>
                    </div>
                    <ul className="space-y-1 text-[11px] text-slate-300 leading-relaxed pl-1">
                      {feat.lines.map((line, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="w-1 h-1 rounded-full bg-[var(--rx-accent-bright)] shrink-0 mt-1.5" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowHandbook(false)}
                className="min-h-[42px] px-4 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-semibold text-white"
              >
                Back to Slides
              </button>
              <button
                type="button"
                onClick={() => void handleFinish()}
                className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-xs font-semibold text-white"
              >
                Start Exploring
              </button>
            </div>
          </div>
        ) : (
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-sm text-slate-200 leading-relaxed">{step.description}</p>

          <div
            className={`grid gap-2.5 ${
              step.highlights.length === 2 || step.highlights.length >= 4
                ? 'grid-cols-1 sm:grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {step.highlights.map((item) => {
              const HighlightIcon = item.icon;
              return (
                <div
                  key={item.label}
                  className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 p-3 flex items-start gap-2.5"
                >
                  <div className="w-7 h-7 rounded-lg bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/30 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0 mt-0.5">
                    <HighlightIcon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white leading-snug">
                      {item.label}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug mt-0.5">{item.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {step.hasGeminiSetup && (
            <div className="rounded-2xl bg-[var(--rx-bg)]/85 border border-white/12 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-white">
                    AI API Key (Optional)
                  </span>
                  {geminiDraft.trim() && (
                    <span className="px-2 py-0.5 rounded-md bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/35 text-[10px] font-semibold text-[var(--rx-accent-text)]">
                      {AI_PROVIDER_CONFIGS[detectAiProviderFromKey(geminiDraft)].label}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void openExternalReaderUrl('https://aistudio.google.com/apikey')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--rx-accent-soft)] hover:opacity-90 border border-[var(--rx-accent)]/40 text-[11px] font-semibold text-[var(--rx-accent-text)]"
                >
                  <span>Get Free Key</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={geminiDraft}
                  onChange={(e) => setGeminiDraft(e.target.value)}
                  placeholder="Paste AIza... (Gemini), sk-or-... (OpenRouter), or sk-..."
                  autoComplete="off"
                  className="flex-1 min-h-[40px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                />
                <button
                  type="button"
                  onClick={handleSaveGeminiKey}
                  className="rx-pill-cta min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 shrink-0"
                >
                  {geminiSaved ? <Check className="w-3.5 h-3.5" /> : null}
                  <span>{geminiSaved ? 'Saved' : 'Save Key'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Optional: skip anytime or configure later in <span className="text-slate-200 font-medium">Profile → AI Settings</span>.
              </p>
            </div>
          )}

          {isLast && (
            <div className="space-y-2.5">
              <div className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Users className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                  <span>Your Friend &amp; Referral ID</span>
                </div>
                <span className="font-mono text-xs font-bold text-[var(--rx-accent-text)]">
                  {friendCode}
                </span>
              </div>

              {redeemedReferralCode ? (
                <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/35 px-3 py-2.5 flex items-center gap-2 text-xs text-emerald-200 font-semibold">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Referral {redeemedReferralCode} applied (+250 XP welcome bonus claimed)
                  </span>
                </div>
              ) : (
                <div className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                      <Gift className="w-3.5 h-3.5 text-amber-400" />
                      <span>Have a Referral Code?</span>
                    </span>
                    <span className="text-[11px] font-semibold text-amber-300">
                      +250 XP Bonus
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={referralDraft}
                      onChange={(e) => setReferralDraft(e.target.value.toUpperCase())}
                      placeholder="Friend Code (e.g. RYX-XXXX)"
                      maxLength={20}
                      className="flex-1 min-h-[40px] rounded-xl bg-[var(--rx-surface)] border border-white/12 px-3 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[var(--rx-accent)]"
                    />
                    <button
                      type="button"
                      disabled={applyingReferral || !referralDraft.trim()}
                      onClick={() => void handleApplyReferral()}
                      className="rx-pill-cta min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-white shrink-0 disabled:opacity-50"
                    >
                      {applyingReferral ? 'Applying...' : 'Apply'}
                    </button>
                  </div>
                  {referralFeedback && (
                    <p
                      className={`text-[11px] ${
                        referralFeedback.ok ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {referralFeedback.text}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-2">
            {STEPS.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Go to slide ${idx + 1}: ${s.title}`}
                onClick={() => setStepIdx(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIdx ? 'w-6 bg-[var(--rx-accent)]' : 'w-2 bg-white/20'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleFinish()}
              className="min-h-[42px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-300"
            >
              Skip
            </button>
            <div className="flex items-center gap-2">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                  className="min-h-[42px] px-4 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-semibold text-white"
                >
                  Back
                </button>
              )}
              {isLast ? (
                <button
                  type="button"
                  onClick={() => void handleFinish()}
                  className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-xs font-semibold text-white"
                >
                  Start Exploring
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
                  className="rx-pill-cta min-h-[42px] px-5 rounded-xl text-xs font-semibold text-white"
                >
                  Next
                </button>
              )}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>,
    document.body
  );
};
