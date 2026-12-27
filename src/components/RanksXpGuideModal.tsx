import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  ChevronRight,
  Film,
  Flame,
  Link2,
  Lock,
  RotateCcw,
  Sparkles,
  Star,
  Tv,
  Users,
} from 'lucide-react';
import {SEQUENCE_EMBLEM_ASSETS} from '../assets/sequenceEmblems';
import {useVault} from '../context/VaultContext';
import {COLLECTOR_EMBLEMS} from '../services/collectorEmblems';
import {
  getSequenceProgress,
  SEQUENCE_TIERS,
  SequenceNumber,
  XP_APPROVED_LINK,
  XP_DAILY_STREAK_7PLUS,
  XP_DAILY_STREAK_BASE,
  XP_MOVIE_COMPLETION,
  XP_PER_CHAPTER,
  XP_PER_EPISODE,
  XP_RATE_TITLE,
  XP_REFERRAL_INVITEE,
  XP_REFERRAL_REFERRER,
  XP_SERIES_COMPLETION,
} from '../services/xpConstants';
import {XpStats} from '../types/anime';
import {CollectorEmblem, EmblemAmbientParticles} from './CollectorEmblem';
import {SequenceAscensionCeremony} from './SequenceAscensionCeremony';

interface RanksXpGuideModalProps {
  open: boolean;
  onClose: () => void;
  xpStats?: XpStats;
}

interface XpEarnRule {
  label: string;
  subtitle: string;
  value: string;
  icon: React.ComponentType<{className?: string; strokeWidth?: number}>;
}

const XP_EARN_RULES: readonly XpEarnRule[] = [
  {
    label: 'Episode Watched',
    subtitle: 'Anime & Cinema series episodes',
    value: `+${XP_PER_EPISODE} XP`,
    icon: Tv,
  },
  {
    label: 'Chapter Read',
    subtitle: 'Manga, Manhwa & Manhua chapters',
    value: `+${XP_PER_CHAPTER} XP`,
    icon: BookOpen,
  },
  {
    label: 'Movie Completed',
    subtitle: 'Full-length films logged as done',
    value: `+${XP_MOVIE_COMPLETION} XP`,
    icon: Film,
  },
  {
    label: 'Series Completed',
    subtitle: 'Finish an entire season or manga run',
    value: `+${XP_SERIES_COMPLETION} XP`,
    icon: Award,
  },
  {
    label: 'Rating / Review Note',
    subtitle: 'Score a title or add a short note',
    value: `+${XP_RATE_TITLE} XP`,
    icon: Star,
  },
  {
    label: 'Daily Streak',
    subtitle: `Days 1–6: +${XP_DAILY_STREAK_BASE} XP · Day 7+: +${XP_DAILY_STREAK_7PLUS} XP`,
    value: `+${XP_DAILY_STREAK_BASE} / +${XP_DAILY_STREAK_7PLUS} XP`,
    icon: Flame,
  },
  {
    label: 'Verified Stream Link',
    subtitle: 'Community-approved source contribution',
    value: `+${XP_APPROVED_LINK} XP`,
    icon: Link2,
  },
  {
    label: 'Friend Referral',
    subtitle: `Inviter +${XP_REFERRAL_REFERRER} XP · Invitee +${XP_REFERRAL_INVITEE} XP`,
    value: `+${XP_REFERRAL_REFERRER} / +${XP_REFERRAL_INVITEE} XP`,
    icon: Users,
  },
];

export const RanksXpGuideModal: React.FC<RanksXpGuideModalProps> = ({
  open,
  onClose,
  xpStats: propXpStats,
}) => {
  const {xpStats: liveXpStats, preferences} = useVault();

  const totalXp = useMemo(() => {
    return Math.max(liveXpStats?.lifetimeXP ?? 0, propXpStats?.lifetimeXP ?? 0);
  }, [liveXpStats?.lifetimeXP, propXpStats?.lifetimeXP]);

  const dailyStreak = Math.max(liveXpStats?.dailyStreak ?? 0, propXpStats?.dailyStreak ?? 0);
  const progress = useMemo(() => getSequenceProgress(totalXp), [totalXp]);
  const currentSeqNum = progress.sequence.sequenceNumber;

  const [replaySeq, setReplaySeq] = useState<SequenceNumber | null>(null);

  useEffect(() => {
    if (!open) return;
    setReplaySeq(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (replaySeq !== null) setReplaySeq(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, replaySeq, onClose]);

  const reducedMotion = useMemo(() => {
    if (preferences.dataSaver) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [preferences.dataSaver]);

  if (!open || typeof document === 'undefined') return null;

  const activeMeta = progress.sequence;
  const activeAsset = SEQUENCE_EMBLEM_ASSETS[activeMeta.emblemKey];
  const activeEmblem = COLLECTOR_EMBLEMS[activeMeta.emblemKey] ?? COLLECTOR_EMBLEMS.newbie;
  const isPinnacle = progress.isPinnacle;
  const progressPct = isPinnacle ? 100 : Math.max(0, Math.min(100, progress.progressPct));
  const xpToNext = Math.max(0, progress.nextXp - totalXp);
  const streakHint =
    dailyStreak >= 7
      ? `Active → +${XP_DAILY_STREAK_7PLUS} XP`
      : `7d+ → +${XP_DAILY_STREAK_7PLUS} XP`;

  return createPortal(
    <div
      data-testid="sequence-xp-sanctuary"
      className="fixed inset-0 z-[110] w-full max-w-full min-w-0 box-border bg-[#000000] text-white overflow-y-auto overflow-x-hidden force-dark-surface rx-amoled-lock"
      role="dialog"
      aria-modal="true"
      aria-label="Sequence & XP Guide"
    >
      {/* Subtle OLED atmospheric wash keyed to the user's real active Sequence */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: `radial-gradient(ellipse 84% 38% at 50% 0%, ${activeEmblem.midHex}20 0%, ${activeEmblem.deepHex}0c 46%, transparent 76%)`,
        }}
      />

      {/* Top Navigation Bar */}
      <header
        className="sticky top-0 z-30 w-full bg-[#000000]/94 backdrop-blur-md border-b border-white/[0.08] px-3 sm:px-6 pb-3"
        style={{paddingTop: 'max(env(safe-area-inset-top, 0px), 0.75rem)'}}
      >
        <div className="max-w-4xl mx-auto w-full flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-3 sm:px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[12px] font-semibold text-white/90 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-95"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back to Profile</span>
          </button>

          <h1 className="font-display text-[13px] sm:text-sm font-semibold text-white/90 tracking-[0.04em] truncate">
            Sequence &amp; XP Guide
          </h1>
        </div>
      </header>

      <main
        className="relative z-10 w-full max-w-4xl mx-auto min-w-0 box-border px-3 sm:px-6 pt-4 sm:pt-6 space-y-6"
        style={{paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 3.75rem)'}}
      >
        {/* ===== 1. COMPACT 3-COLUMN COLLECTOR SUMMARY STRIP (PURE 10-SEQUENCE) ===== */}
        <section
          aria-label="Collector Standing Summary"
          data-testid="active-sequence-strip"
          className="grid grid-cols-3 gap-2 sm:gap-3 w-full max-w-full min-w-0"
        >
          {/* Column 1: Active Sequence */}
          <div
            className="relative overflow-hidden rounded-2xl bg-[#0A0E19] px-2.5 sm:px-4 py-3 min-w-0 box-border flex flex-col justify-between"
            style={{
              border: `1px solid ${activeEmblem.rimRgba}`,
              boxShadow: `0 12px 28px -18px ${activeEmblem.glowRgba}`,
            }}
          >
            <div className="text-[9.5px] sm:text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
              <Sparkles
                className="w-3 h-3 shrink-0"
                style={{color: activeEmblem.midHex}}
              />
              <span className="truncate">Active Seq</span>
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 sm:gap-2 min-w-0 overflow-visible">
              <CollectorEmblem
                emblemKey={activeMeta.emblemKey}
                sizePx={Math.round(30 * Math.min(1, activeAsset.opticalScale))}
                crisp
                className="shrink-0"
              />
              <div className="min-w-0">
                <div
                  className={`font-display text-[11.5px] sm:text-sm font-extrabold uppercase tracking-wide truncate bg-gradient-to-r ${activeEmblem.titleGradientClass} bg-clip-text text-transparent`}
                >
                  {activeMeta.title}
                </div>
                <div className="text-[9.5px] sm:text-[10px] font-mono text-slate-400 truncate">
                  {activeEmblem.materialName}
                </div>
              </div>
            </div>
          </div>

          {/* Column 2: Lifetime XP */}
          <div className="relative overflow-hidden rounded-2xl bg-[#0A0E19] border border-white/[0.08] px-2.5 sm:px-4 py-3 min-w-0 box-border flex flex-col justify-between">
            <div className="text-[9.5px] sm:text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
              <Star className="w-3 h-3 text-slate-300 shrink-0" />
              <span className="truncate">Lifetime XP</span>
            </div>
            <div className="mt-1.5 min-w-0 space-y-1">
              <div className="font-display text-[13px] sm:text-base font-extrabold text-white tabular-nums truncate leading-tight">
                {totalXp.toLocaleString()} XP
              </div>
              <div className="h-[3px] w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(isPinnacle ? 100 : totalXp > 0 ? 6 : 0, progressPct)}%`,
                    background: `linear-gradient(90deg, ${activeEmblem.deepHex}, ${activeEmblem.midHex}, ${activeEmblem.lightHex})`,
                  }}
                />
              </div>
              <div className="text-[9.5px] sm:text-[10px] font-mono text-slate-400 tabular-nums truncate leading-tight">
                {isPinnacle
                  ? 'Pinnacle Achieved'
                  : `${xpToNext.toLocaleString()} to ${progress.nextSequence?.title ?? 'Next'}`}
              </div>
            </div>
          </div>

          {/* Column 3: Daily Streak */}
          <div className="relative overflow-hidden rounded-2xl bg-[#0A0E19] border border-white/[0.08] px-2.5 sm:px-4 py-3 min-w-0 box-border flex flex-col justify-between">
            <div className="text-[9.5px] sm:text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
              <Flame className="w-3 h-3 text-orange-400 shrink-0" />
              <span className="truncate">Daily Streak</span>
            </div>
            <div className="mt-1.5 min-w-0 space-y-0.5">
              <div className="font-display text-[13px] sm:text-base font-extrabold text-orange-300 tabular-nums truncate leading-tight">
                {dailyStreak}d
              </div>
              <div className="text-[9.5px] sm:text-[10px] font-mono text-slate-400 tabular-nums truncate leading-tight">
                {streakHint}
              </div>
            </div>
          </div>
        </section>

        {/* ===== 2. SLEEK 2-COLUMN DARK-LUXURY SEQUENCE CARDS (SEQ 9 -> SEQ 0) ===== */}
        <section
          aria-label="10-Sequence Progression Ladder"
          data-testid="sequence-milestone-cards"
          className="space-y-3 min-w-0"
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <h2 className="text-[10.5px] font-mono font-bold uppercase tracking-[0.2em] text-white/75 truncate">
              10-Sequence Path
            </h2>
            <button
              type="button"
              data-testid="active-replay-ascension-btn"
              onClick={() => setReplaySeq(currentSeqNum)}
              className="min-h-[30px] px-3 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.12] text-[10.5px] font-semibold text-white/90 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-95"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Replay Ascension</span>
            </button>
          </div>

          <div className="space-y-3">
            {SEQUENCE_TIERS.map((seq) => {
              const asset = SEQUENCE_EMBLEM_ASSETS[seq.emblemKey];
              const emb = COLLECTOR_EMBLEMS[seq.emblemKey] ?? COLLECTOR_EMBLEMS.newbie;
              const isCurrent = seq.sequenceNumber === currentSeqNum;
              const isUnlocked = totalXp >= seq.minXp;
              const emblemPx = Math.round(62 * asset.opticalScale);

              return (
                <article
                  key={seq.sequenceNumber}
                  data-testid={`sequence-card-${seq.sequenceNumber}`}
                  data-current={isCurrent ? 'true' : 'false'}
                  className="relative rounded-2xl bg-gradient-to-b from-[#0C101B] to-[#080A11] p-4 sm:px-5 flex items-center gap-4 sm:gap-5 overflow-visible transition-colors"
                  style={
                    isCurrent
                      ? {
                          border: `1px solid ${emb.midHex}59`,
                          boxShadow: `inset 0 1px 0 ${emb.lightHex}14`,
                        }
                      : {
                          border: '1px solid rgba(255,255,255,0.08)',
                        }
                  }
                >
                  {/* Left Column: unclipped medallion + custom breakout outer frame + restrained halo + perimeter particles */}
                  <div className="relative shrink-0 w-[80px] h-[80px] flex items-center justify-center overflow-visible">
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute rounded-full ${
                        isCurrent && !reducedMotion ? 'rx-cer-aura-breathe' : ''
                      }`}
                      style={{
                        inset: '-8%',
                        opacity: isCurrent ? 0.34 : 0.30,
                        background: `radial-gradient(circle, ${emb.midHex} 0%, ${emb.deepHex}70 42%, rgba(11,13,18,0) 72%)`,
                      }}
                    />
                    <div
                      className={`relative flex items-center justify-center overflow-visible ${
                        isCurrent && !reducedMotion ? 'rx-cer-idle-float' : ''
                      }`}
                      style={{
                        filter: `drop-shadow(0 0 10px ${emb.midHex}52) drop-shadow(0 4px 14px rgba(0,0,0,0.62))`,
                      }}
                    >
                      <CollectorEmblem
                        emblemKey={seq.emblemKey}
                        sizePx={emblemPx}
                        showAmbientGlow={false}
                        hideBezel={false}
                        crisp
                        raw={false}
                      />
                    </div>
                    {!reducedMotion && (
                      <EmblemAmbientParticles
                        emblemKey={seq.emblemKey}
                        maxCount={isCurrent ? 6 : 4}
                        baseDelayMs={isCurrent ? 120 : 280}
                        scale={0.72}
                        className="z-30"
                      />
                    )}
                  </div>

                  {/* Right Column: Tight hierarchy + minimal top-right status + bottom row lore & Preview › on exact same line */}
                  <div className="flex-1 min-w-0">
                    {/* Top Row */}
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-slate-400 tabular-nums truncate">
                          {seq.label.toUpperCase()} · {seq.minXp.toLocaleString()} XP
                        </div>
                        <h3
                          className={`font-display text-[19px] sm:text-[21px] font-black uppercase tracking-[0.1em] leading-tight bg-gradient-to-r bg-clip-text text-transparent truncate ${emb.titleGradientClass}`}
                        >
                          {seq.title}
                        </h3>
                        <p
                          className="font-mono text-[11px] tracking-[0.03em] truncate"
                          style={{color: emb.lightHex, opacity: 0.85}}
                        >
                          {emb.materialName}
                        </p>
                      </div>

                      {/* Minimal top-right status indicator (ZERO chunky pill boxes) */}
                      <div className="pt-0.5 shrink-0">
                        {isCurrent ? (
                          <span
                            data-testid={`seq-status-active-${seq.sequenceNumber}`}
                            className="inline-flex items-center gap-1.5 text-[9.5px] font-mono font-bold uppercase tracking-[0.14em] text-emerald-400 whitespace-nowrap"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            Active
                          </span>
                        ) : isUnlocked ? (
                          <Check
                            className="w-4 h-4 text-emerald-400/70"
                            strokeWidth={2.2}
                            aria-label="Unlocked"
                          />
                        ) : (
                          <Lock
                            className="w-4 h-4 text-slate-500/80"
                            strokeWidth={1.85}
                            aria-label="Locked"
                          />
                        )}
                      </div>
                    </div>

                    {/* Bottom Row: Concise 1–2 line lore + sleek Preview › pill aligned on the exact same bottom line */}
                    <div className="mt-2.5 flex items-end justify-between gap-3 min-w-0">
                      <p className="text-[12px] sm:text-[13px] text-slate-400 leading-snug line-clamp-2 min-w-0">
                        {emb.description}
                      </p>

                      <button
                        type="button"
                        data-testid={`preview-seq-btn-${seq.sequenceNumber}`}
                        onClick={() => setReplaySeq(seq.sequenceNumber)}
                        className="rx-seq-preview-link px-3 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-[11.5px] font-medium text-slate-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-95"
                      >
                        <span>Preview</span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* ===== 3. CLEAN BORDERLESS "HOW TO EARN XP" ROWS ===== */}
        <section
          aria-label="How to Earn XP"
          data-testid="how-to-earn-xp-rows"
          className="min-w-0 pt-2 border-t border-white/[0.08]"
        >
          <div className="flex items-center justify-between gap-2 pt-4 pb-1">
            <h2 className="text-[10.5px] font-mono font-bold uppercase tracking-[0.22em] text-white/75">
              How to Earn XP
            </h2>
            <span className="text-[10px] font-mono text-slate-500 whitespace-nowrap">
              All Sources
            </span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {XP_EARN_RULES.map((rule) => {
              const Icon = rule.icon;
              return (
                <div
                  key={rule.label}
                  className="py-3.5 flex items-center justify-between gap-3 min-w-0"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Icon
                      className="w-4 h-4 text-slate-400 shrink-0"
                      strokeWidth={1.75}
                    />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold text-[#F1F5F9] leading-snug">
                        {rule.label}
                      </div>
                      <div className="text-[11.5px] text-slate-400 leading-snug">
                        {rule.subtitle}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[12px] font-semibold text-white/95 tabular-nums whitespace-nowrap shrink-0">
                    {rule.value}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Open Celestial Forge Preview Card */}
      {replaySeq !== null && (
        <SequenceAscensionCeremony
          sequenceNumber={replaySeq}
          totalXp={totalXp}
          queueRemaining={1}
          isReplay
          soundEnabled={preferences.soundEffectsEnabled !== false}
          hapticsEnabled={preferences.hapticsEnabled !== false}
          reducedMotion={reducedMotion}
          onSelectSequence={(seq) => setReplaySeq(seq)}
          onNext={() => setReplaySeq(null)}
          onSkipAll={() => setReplaySeq(null)}
        />
      )}
    </div>,
    document.body
  );
};
