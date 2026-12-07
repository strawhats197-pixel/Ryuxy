import React, {useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  Captions,
  Check,
  Compass,
  Download,
  ExternalLink,
  Gift,
  Image,
  KeyRound,
  Layers,
  ListChecks,
  LucideIcon,
  Music,
  Palette,
  Play,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Upload,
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
    icon: Compass,
    title: 'Unified Library, Explore & Airing Schedule',
    description:
      'Track Anime, Manga/Manhwa/Manhua, and TMDB Cinema (Movies, TV Shows & K-Dramas) in one vault. Filter by IMDb ratings, Seasonal Charts, Combined Seasons, or Random Pick, and follow the Weekly Airing Schedule with local release alerts.',
    accent: 'from-rose-500/25 to-orange-500/15',
    highlights: [
      {
        icon: Layers,
        label: 'Anime, Manga & Cinema Vault',
        detail:
          'Log episodes, chapters, 1–10 ratings, personal notes, and shareable color-coded Custom Lists from My Lists & Media Details.',
      },
      {
        icon: Star,
        label: 'Live ★ IMDb Scores & Random Pick',
        detail:
          'Browse Trending, Popular, Top IMDb Rated, Seasonal Charts, Combine Seasons, 2-Col/3-Col layouts, or roll the Random Pick dice.',
      },
      {
        icon: Captions,
        label: 'Smart Audio Badges & Ongoing Rule',
        detail:
          'Merged CC / Mic / HI audio pills show Sub, English Dub & Hindi counts side-by-side, while ongoing shows block accidental completion.',
      },
      {
        icon: CalendarClock,
        label: 'Weekly Airing Schedule & Alerts',
        detail:
          'Track Mon–Sun release countdowns on Home and tap the Bell icon on releasing anime for local episode notifications.',
      },
    ],
  },
  {
    icon: Play,
    title: 'Stream Launcher, Episode Checklist & Music',
    description:
      'Jump straight into Sub, English Dub, or Hindi Dub sites from clean 2-column grids, track canon episodes without fillers, stream Opening/Ending themes, and launch Spotify tracks natively.',
    accent: 'from-violet-500/25 to-rose-500/15',
    highlights: [
      {
        icon: ExternalLink,
        label: 'Dynamic Watch & Stream Launcher',
        detail:
          'Auto-organizes Sub, English Dub & Hindi Dub sections with your preferred audio first, 2-col search cards, Telegram links & +150 XP submissions.',
      },
      {
        icon: ListChecks,
        label: 'Episodes, Canon Filter & Seasons',
        detail:
          'Jump across prequel/sequel Season Pills, check off paginated episodes, and toggle Hide Fillers to see exact Canon Remaining counts.',
      },
      {
        icon: Music,
        label: 'OP/ED Player & Spotify Deep-Link',
        detail:
          'Play Opening & Ending themes inside Anime Details or control tracks from the floating Mini-Player with 1-tap Spotify app handoff.',
      },
      {
        icon: BookOpen,
        label: 'Built-In Manga Reader & Offline',
        detail:
          'Read in Webtoon, Paged, RTL, or LTR modes across MangaDex, Comick, WeebCentral, MangaPill & Asura Scans, or save chapters offline.',
      },
    ],
  },
  {
    icon: Sparkles,
    title: 'Raphael AI, Catch Me Up, Wallpapers & Picks',
    description:
      'Use Raphael AI in the header to add shows by sentence ("I watched Demon Slayer"), scan anime screenshots, play 24/7 lofi streams, get spoiler-safe recaps, and download curated wallpapers.',
    accent: 'from-sky-500/25 to-indigo-500/15',
    highlights: [
      {
        icon: Sparkles,
        label: 'Text-to-List & Vision Scanner',
        detail:
          'Tell Raphael what you watched, reading, or dropped — instant status mapping works with or without an API key — or scan screenshots.',
      },
      {
        icon: BookOpenCheck,
        label: 'Spoiler-Safe "Catch Me Up"',
        detail:
          'Tap ✨ Catch Me Up inside any Anime or Manga sheet for a recap strictly capped at your exact current episode or chapter.',
      },
      {
        icon: Compass,
        label: 'Taste-Aware AI Picks',
        detail:
          'Tap AI Picks in Explore to receive tailored recommendations inspired by your completed history and personal ratings.',
      },
      {
        icon: Image,
        label: 'AI Wallpaper Finder',
        detail:
          'Browse and download crisp artwork inside Explore → Wallpapers filtered for 9:16 lockscreens, 16:9 desktops, or 1:1 avatars.',
      },
    ],
  },
  {
    icon: Trophy,
    title: 'Squad Social, Trivia Arena, Ranks & Wrapped',
    description:
      'Compare Taste Match % and Content Mix with friends, vote in Squad Polls, chat with attached media cards, battle in the Daily Trivia Arena, climb Astral Ranks, and export 9:16 Wrapped cards.',
    accent: 'from-emerald-500/25 to-amber-500/15',
    highlights: [
      {
        icon: Users,
        label: 'Friends, Polls, Chat & Shared Lists',
        detail:
          'Share your Friend ID in Social to compare 3×3 Favorites & Taste Match %, vote in Polls, collaborate on Shared Lists, and attach picks in Chat.',
      },
      {
        icon: Swords,
        label: 'Daily Trivia Arena + 15s Boss',
        detail:
          'Play 5 daily spoiler-free trivia questions strictly from shows you watched, capped by a 15-second timed Boss round for bonus XP.',
      },
      {
        icon: Trophy,
        label: 'Astral Ranks & Streak Multipliers',
        detail:
          'Earn +15 XP/ep, +20 XP/ch, +100 XP series completion & exponential 5-day streak rewards from F-Rank up to Monarch of Shadows.',
      },
      {
        icon: Share2,
        label: '9:16 Wrapped Story Cards',
        detail:
          'Open Profile → Ryuxy Wrapped to generate shareable Monthly & Yearly Instagram Story PNG cards of your top stats and rank.',
      },
    ],
  },
  {
    icon: KeyRound,
    title: 'Themes, Imports, Security PIN & Optional AI Key',
    description:
      'Personalize Ryuxy with 3 background modes, 7 themes & 6 fonts, import AniList/MAL/IMDb lists, lock startup with a 6-digit PIN, pin 3 Android widgets, and optionally connect an AI key.',
    accent: 'from-amber-500/25 to-emerald-500/15',
    hasGeminiSetup: true,
    highlights: [
      {
        icon: Palette,
        label: '3-Mode Themes, 6 Fonts & 3×3s',
        detail:
          'Switch Default Dark, AMOLED Black & Light modes, pick 7 themes or Custom Hex colors, and showcase 3×3 Favorites in Profile.',
      },
      {
        icon: Upload,
        label: 'AniList, MAL & IMDb Sync + Backup',
        detail:
          'Import from AniList, MAL, or IMDb CSV / public URLs in Profile, and export IMDb CSVs or full JSON backups anytime.',
      },
      {
        icon: ShieldCheck,
        label: 'Startup PIN, Offline Sync & Widgets',
        detail:
          'Lock the app with a 6-digit PIN, sync offline edits automatically, check GitHub APK updates, and pin 3 Android home widgets.',
      },
      {
        icon: Download,
        label: 'Optional AI Key (Never Required)',
        detail:
          'Tracking, Cinema, Manga, Stream Launcher, Music & Imports work without a key; add Gemini or OpenRouter anytime for deeper AI.',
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
    setTimeout(() => setGeminiSaved(false), 2500);
  };

  const handleFinish = async () => {
    latchOpenRef.current = false;
    setDismissedLocally(true);
    await completeOnboarding();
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
        text: `Applied! +100 XP welcome bonus unlocked (${res.referrerName} earned +200 XP).`,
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
                Optional: skip anytime or configure later in <span className="text-slate-200 font-medium">Profile → API Key</span>.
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
                    Referral {redeemedReferralCode} applied (+100 XP welcome bonus claimed)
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
                      +100 XP Bonus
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
