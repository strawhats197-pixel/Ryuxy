import React, {useState} from 'react';
import {createPortal} from 'react-dom';
import {
  BookOpen,
  Check,
  Compass,
  ExternalLink,
  KeyRound,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {AI_PROVIDER_CONFIGS, detectAiProviderFromKey} from '../services/appMeta';
import {openExternalReaderUrl} from '../services/mangaReader';

const STEPS = [
  {
    icon: Compass,
    title: 'Track Anime, Manga & Cinema in One Place',
    description:
      'Tap + Add on any card for instant 1-tap tracking, explore Movies, Series & K-Dramas with zero API keys required, and organize custom shelves effortlessly.',
    accent: 'from-rose-500/25 to-orange-500/15',
  },
  {
    icon: BookOpen,
    title: 'In-App Manga Reader & Offline Cache',
    description:
      'Install Keiyoushi extensions per account, probe multi-source chapters smoothly, and batch-download chapters into offline storage for plane or commute reading.',
    accent: 'from-sky-500/25 to-indigo-500/15',
  },
  {
    icon: KeyRound,
    title: 'Power Up Raphael AI with Your API Key',
    description:
      'Add a Gemini, OpenRouter, or OpenAI-compatible API key below to unlock Raphael AI screenshot identification, vibe recommendations, and spoiler-capped Catch Me Up recaps. (Explore Cinema already works with zero API keys!)',
    accent: 'from-amber-500/25 to-emerald-500/15',
    hasGeminiSetup: true,
  },
  {
    icon: Trophy,
    title: 'Astral Ranks, Friend IDs & Spoiler-Safe Trivia',
    description:
      'Earn XP up to Transcendent rank, share your unique Friend ID (RYX-XXXX) to compare Taste Match %, and play daily Trivia Arena capped strictly to titles you have watched.',
    accent: 'from-violet-500/25 to-emerald-500/15',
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
        className="w-full max-w-md sm:max-w-lg rounded-2xl bg-[var(--rx-surface)] border border-white/15 shadow-2xl overflow-hidden max-h-[82dvh] overflow-y-auto"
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

          <div className="mt-5 flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-black/35 border border-white/15 flex items-center justify-center text-[var(--rx-accent-bright)] shrink-0">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[11px] font-mono text-slate-300">
                Step {stepIdx + 1} of {STEPS.length}
              </div>
              <h2 className="font-display text-lg font-bold text-white leading-snug">
                {step.title}
              </h2>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <p className="text-sm text-slate-200 leading-relaxed">{step.description}</p>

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
                Supports Gemini, OpenRouter &amp; OpenAI-compatible keys. Cinema works with zero API keys required.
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
            {STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Go to step ${idx + 1}`}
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
