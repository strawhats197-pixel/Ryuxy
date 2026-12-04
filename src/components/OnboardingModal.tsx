import React, {useState} from 'react';
import {createPortal} from 'react-dom';
import {
  BookOpen,
  Captions,
  Check,
  Compass,
  Download,
  ExternalLink,
  KeyRound,
  Layers,
  LucideIcon,
  Music,
  Play,
  Share2,
  Sparkles,
  Star,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {AI_PROVIDER_CONFIGS, detectAiProviderFromKey} from '../services/appMeta';
import {openExternalReaderUrl} from '../services/mangaReader';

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
    title: 'Unified Tracking & Smart Ratings',
    description:
      'Track Anime, Manga, Movies & Series in one place with live IMDb-first ratings, audio track badges, season-isolated progress steppers, and one-tap watchlist imports.',
    accent: 'from-rose-500/25 to-orange-500/15',
    highlights: [
      {
        icon: Layers,
        label: 'Anime, Manga & Cinema',
        detail: 'Shows, movies, K-dramas, and manga organized in one unified library.',
      },
      {
        icon: Star,
        label: 'Live IMDb-First Ratings',
        detail: 'Accurate ★ IMDb scores with MAL & TMDB fallbacks on cards and details.',
      },
      {
        icon: Captions,
        label: 'Sub / Dub / HI Badges',
        detail: 'Instant audio availability badges plus season-isolated progress steppers.',
      },
      {
        icon: Upload,
        label: '1-Tap Watchlist Imports',
        detail: 'Import directly from AniList/MAL usernames or AI screenshot scans.',
      },
    ],
  },
  {
    icon: Music,
    title: 'In-App Music, OP/ED Themes & Stream Launcher',
    description:
      'Listen to anime Opening & Ending theme songs directly inside Anime Details, ask Raphael AI to play any song or chill lofi vibe, and jump straight to your streaming sites or Spotify.',
    accent: 'from-violet-500/25 to-rose-500/15',
    highlights: [
      {
        icon: Music,
        label: 'OP & ED Theme Player',
        detail: 'Play Opening & Ending themes right inside the Anime Details modal.',
      },
      {
        icon: Sparkles,
        label: 'Raphael AI Music & Lofi',
        detail: 'Ask by text or voice to play any track or 24/7 chill radio vibe.',
      },
      {
        icon: Play,
        label: 'Floating Mini-Player',
        detail: 'Keep music playing across tabs with instant Open in Spotify handoff.',
      },
      {
        icon: ExternalLink,
        label: 'Smart Stream Launcher',
        detail: 'Launch your configured Anime & Cinema streaming sites in one tap.',
      },
    ],
  },
  {
    icon: BookOpen,
    title: 'Manga Reader, Extensions & Offline Downloads',
    description:
      'Read and download manga chapters offline using built-in sources and Ryuxy-compatible extension catalogs.',
    accent: 'from-sky-500/25 to-indigo-500/15',
    highlights: [
      {
        icon: BookOpen,
        label: 'Built-In Manga Reader',
        detail: 'Webtoon vertical strip, paged, RTL/LTR modes & adjustable background.',
      },
      {
        icon: Compass,
        label: 'Sources & Catalog Repos',
        detail: 'Built-in multi-source reader plus GitHub & Keiyoushi extension catalogs.',
      },
      {
        icon: Download,
        label: 'Offline Chapter Storage',
        detail: 'Batch-download chapters cleanly to read anytime without internet.',
      },
    ],
  },
  {
    icon: Trophy,
    title: 'Squad Social, Wrapped Story Cards & Daily Trivia Arena',
    description:
      'Compare Content Mix & shared favorites with friends, climb the Squad Leaderboard, generate 9:16 Instagram Story Wrapped cards, and earn XP in the personal Daily Trivia Arena.',
    accent: 'from-emerald-500/25 to-amber-500/15',
    highlights: [
      {
        icon: Users,
        label: 'Content Mix & Taste Match',
        detail: 'Share your Friend ID to compare favorite 3x3s and medium breakdowns.',
      },
      {
        icon: Trophy,
        label: 'Squad Leaderboard & XP',
        detail: 'Level up seasonal Astral Ranks and defend your daily streak.',
      },
      {
        icon: Share2,
        label: '9:16 Wrapped Story Cards',
        detail: 'Generate Instagram Story-ready Monthly & Yearly Wrapped recaps.',
      },
      {
        icon: Sparkles,
        label: 'Daily Trivia Arena',
        detail: 'Spoiler-safe trivia questions generated strictly from titles you watch.',
      },
    ],
  },
  {
    icon: KeyRound,
    title: 'Optional Gemini AI Setup',
    description:
      'Power up Raphael AI with a free Gemini, OpenRouter, or OpenAI-compatible key for voice music requests, screenshot imports, and Catch Me Up recaps — or skip now and add it anytime in Profile → API Key.',
    accent: 'from-amber-500/25 to-emerald-500/15',
    hasGeminiSetup: true,
    highlights: [
      {
        icon: Sparkles,
        label: 'Skippable & Private',
        detail: 'Core tracking, Cinema, ratings, and music already work without any key.',
      },
      {
        icon: KeyRound,
        label: 'Profile → API Key',
        detail: 'Add, test, or swap your key anytime from Profile settings.',
      },
    ],
  },
];

export const OnboardingModal: React.FC = () => {
  const {
    user,
    authReady,
    onboardingDone,
    completeOnboarding,
    friendCode,
    preferences,
    updatePreferences,
  } = useVault();
  const [stepIdx, setStepIdx] = useState(0);
  const [geminiDraft, setGeminiDraft] = useState(preferences.aiApiKey || '');
  const [geminiSaved, setGeminiSaved] = useState(false);

  if (!authReady || !user || onboardingDone) return null;

  const step = STEPS[stepIdx] ?? STEPS[0];
  const Icon = step.icon;
  const isLast = stepIdx >= STEPS.length - 1;

  const handleSaveGeminiKey = () => {
    updatePreferences({aiApiKey: geminiDraft.trim()});
    setGeminiSaved(true);
    setTimeout(() => setGeminiSaved(false), 2500);
  };

  const handleFinish = async () => {
    await completeOnboarding();
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to Ryuxy"
        className="w-full max-w-md sm:max-w-lg rounded-2xl bg-[var(--rx-surface)] border border-white/15 shadow-2xl overflow-hidden max-h-[85dvh] overflow-y-auto"
      >
        <div className={`p-5 sm:p-6 bg-gradient-to-br ${step.accent} border-b border-white/10`}>
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-black/30 border border-white/15 text-[11px] font-semibold text-white">
              <Sparkles className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
              <span>Welcome to Ryuxy</span>
            </div>
            <button
              type="button"
              onClick={() => void handleFinish()}
              aria-label="Skip onboarding"
              className="w-8 h-8 rounded-full bg-black/30 hover:bg-black/50 text-slate-200 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-black/35 border border-white/15 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-slate-300">
                Slide {stepIdx + 1} of {STEPS.length}
              </div>
              <h2 className="font-display text-lg font-bold text-white leading-snug">
                {step.title}
              </h2>
            </div>
          </div>
        </div>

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
            <div className="rounded-xl bg-[var(--rx-bg)]/80 border border-white/10 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Users className="w-4 h-4 text-[var(--rx-accent-bright)]" />
                <span>Your Friend ID</span>
              </div>
              <span className="font-mono text-xs font-bold text-[var(--rx-accent-text)]">
                {friendCode}
              </span>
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
      </div>
    </div>,
    document.body
  );
};
