import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  ChevronDown,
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
import {CollectorEmblem} from './CollectorEmblem';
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
  const [xpGuideOpen, setXpGuideOpen] = useState(false);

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
    if (preferences.dataSaver || preferences.premiumAnimations === false) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [preferences.dataSaver, preferences.premiumAnimations]);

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

  const isLight = preferences.bgMode === 'light';

  return createPortal(
    <div
      data-testid="sequence-xp-sanctuary"
      className={`fixed inset-0 z-[110] w-full max-w-full min-w-0 box-border overflow-y-auto overflow-x-hidden rx-opaque-page ${
        isLight
          ? 'bg-[#FFFFFF] text-[#0F172A]'
          : 'bg-[#000000] text-white force-dark-surface rx-amoled-lock'
      }`}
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
        className={`sticky top-0 z-30 w-full backdrop-blur-md border-b px-3 sm:px-6 pb-2.5 ${
          isLight
            ? 'bg-white/92 border-slate-900/[0.08]'
            : 'bg-[#000000]/94 border-white/[0.08]'
        }`}
        style={{paddingTop: 'max(env(safe-area-inset-top, 0px), 0.75rem)'}}
      >
        <div className="max-w-4xl mx-auto w-full flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Profile"
            className={`w-9 h-9 rounded-full border inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer active:scale-[0.96] ${
              isLight
                ? 'bg-slate-100 hover:bg-slate-200 border-slate-900/[0.1] text-slate-900'
                : 'bg-white/[0.07] hover:bg-white/[0.13] border-white/[0.12] text-white/95'
            }`}
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
          </button>

          <h1
            className={`font-display text-[17px] sm:text-lg font-bold tracking-tight truncate ${
              isLight ? 'text-[#0F172A]' : 'text-white'
            }`}
          >
            Sequence &amp; XP
          </h1>
        </div>
      </header>

      <main
        className="relative z-10 w-full max-w-4xl mx-auto min-w-0 box-border px-3 sm:px-6 pt-4 sm:pt-6 space-y-6"
        style={{paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 3.75rem)'}}
      >
        {/* ===== 1. UNIFIED ACTIVE SEQUENCE HERO CARD ===== */}
        <section
          aria-label="Active Sequence Standing"
          data-testid="active-sequence-strip"
          className={`relative overflow-hidden rounded-[24px] p-4 sm:p-5 space-y-3.5 ${
            isLight
              ? 'bg-[#F6F7F9]'
              : 'bg-gradient-to-br from-[#0D111C] via-[#090C14] to-[#05060A]'
          }`}
          style={{
            border: isLight
              ? '1px solid rgba(15, 23, 42, 0.1)'
              : `1px solid ${activeEmblem.rimRgba}`,
            boxShadow: isLight
              ? '0 4px 20px -12px rgba(15, 23, 42, 0.12)'
              : `0 18px 40px -22px ${activeEmblem.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.08)`,
          }}
        >
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -top-12 -left-10 w-44 h-44 rounded-full blur-3xl ${
              isLight ? 'opacity-18' : 'opacity-30'
            }`}
            style={{background: activeEmblem.midHex}}
          />

          <div className="relative flex items-start justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0 w-[60px] h-[60px] flex items-center justify-center overflow-visible">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full opacity-35"
                  style={{
                    background: `radial-gradient(circle, ${activeEmblem.midHex}66 0%, ${activeEmblem.deepHex}22 50%, transparent 74%)`,
                  }}
                />
                <CollectorEmblem
                  emblemKey={activeMeta.emblemKey}
                  sizePx={Math.round(54 * Math.min(1, activeAsset.opticalScale))}
                  crisp
                  className="relative z-10 shrink-0"
                />
              </div>
              <div className="min-w-0 space-y-0.5">
                <div
                  className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.16em] ${
                    isLight ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  <Sparkles className="w-3 h-3 shrink-0" style={{color: activeEmblem.midHex}} />
                  <span className="truncate">
                    Sequence {activeMeta.sequenceNumber} · {activeMeta.title}
                  </span>
                </div>
                <div
                  className={`font-display text-2xl sm:text-[26px] font-extrabold tabular-nums leading-tight ${
                    isLight ? 'text-[#0F172A]' : 'text-white'
                  }`}
                >
                  {totalXp.toLocaleString()}{' '}
                  <span className={`text-sm font-semibold ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                    XP
                  </span>
                </div>
                <div
                  className="text-[11px] font-mono truncate"
                  style={{color: isLight ? activeEmblem.deepHex : activeEmblem.lightHex, opacity: 0.92}}
                >
                  {activeEmblem.materialName}
                </div>
              </div>
            </div>

            <div
              className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-mono font-bold tabular-nums ${
                isLight
                  ? 'bg-orange-500/10 border-orange-500/30 text-orange-700'
                  : 'bg-orange-500/12 border-orange-400/30 text-orange-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <span>{dailyStreak}d</span>
            </div>
          </div>

          <div className="relative space-y-1.5 pt-0.5">
            <div
              className={`h-2 w-full rounded-full overflow-hidden ${
                isLight ? 'bg-slate-900/[0.08]' : 'bg-white/[0.08]'
              }`}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(isPinnacle ? 100 : totalXp > 0 ? 6 : 0, progressPct)}%`,
                  background: `linear-gradient(90deg, ${activeEmblem.deepHex}, ${activeEmblem.midHex}, ${activeEmblem.lightHex})`,
                }}
              />
            </div>
            <div
              className={`flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums ${
                isLight ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              <span>
                {isPinnacle
                  ? 'Pinnacle Achieved'
                  : `${xpToNext.toLocaleString()} XP to ${progress.nextSequence?.title ?? 'Next'}`}
              </span>
              <span className={isLight ? 'text-slate-700' : 'text-slate-300'}>{streakHint}</span>
            </div>
          </div>
        </section>

        {/* ===== 1B. COLLAPSIBLE "HOW XP WORKS" SUMMARY CARD ===== */}
        <section
          aria-label="How XP Works"
          data-testid="how-xp-works-card"
          className={`rounded-2xl border overflow-hidden ${
            isLight
              ? 'bg-[#F6F7F9] border-slate-900/[0.08]'
              : 'bg-[#0A0D14] border-white/[0.09]'
          }`}
        >
          <button
            type="button"
            aria-expanded={xpGuideOpen}
            onClick={() => setXpGuideOpen((v) => !v)}
            className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
              isLight ? 'hover:bg-slate-900/[0.03]' : 'hover:bg-white/[0.03]'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 shrink-0" style={{color: activeEmblem.midHex}} />
              <span className={`text-[13px] font-semibold whitespace-nowrap shrink-0 ${isLight ? 'text-[#0F172A]' : 'text-white'}`}>
                How XP Works
              </span>
              <span className={`text-[10.5px] font-mono truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                <span className="sm:hidden">+{XP_PER_EPISODE} Ep · +{XP_PER_CHAPTER} Ch</span>
                <span className="hidden sm:inline">+{XP_PER_EPISODE} Ep · +{XP_PER_CHAPTER} Ch · +{XP_SERIES_COMPLETION} Series</span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                xpGuideOpen
                  ? isLight
                    ? 'rotate-180 text-slate-900'
                    : 'rotate-180 text-white'
                  : isLight
                  ? 'text-slate-500'
                  : 'text-slate-400'
              }`}
            />
          </button>

          {xpGuideOpen && (
            <div
              className={`border-t divide-y px-4 ${
                isLight
                  ? 'border-slate-900/[0.07] divide-slate-900/[0.06]'
                  : 'border-white/[0.07] divide-white/[0.06]'
              }`}
            >
              {XP_EARN_RULES.map((rule) => {
                const Icon = rule.icon;
                return (
                  <div
                    key={rule.label}
                    className="py-2.5 flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}
                        strokeWidth={1.75}
                      />
                      <div className="min-w-0">
                        <div
                          className={`text-[12.5px] font-semibold leading-tight truncate ${
                            isLight ? 'text-[#0F172A]' : 'text-[#F1F5F9]'
                          }`}
                        >
                          {rule.label}
                        </div>
                        <div
                          className={`text-[10.5px] leading-tight truncate ${
                            isLight ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          {rule.subtitle}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`font-mono text-[11.5px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                        isLight ? 'text-[#0F172A]' : 'text-white/95'
                      }`}
                    >
                      {rule.value}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ===== 2. 10-SEQUENCE PROGRESSION PATH WITH VERTICAL SPINE ===== */}
        <section
          aria-label="10-Sequence Progression Ladder"
          data-testid="sequence-milestone-cards"
          className="space-y-3 min-w-0"
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <h2
              className={`text-[10.5px] font-mono font-bold uppercase tracking-[0.2em] truncate ${
                isLight ? 'text-slate-600' : 'text-white/75'
              }`}
            >
              10-Sequence Path
            </h2>
            <button
              type="button"
              data-testid="active-replay-ascension-btn"
              onClick={() => setReplaySeq(currentSeqNum)}
              className={`min-h-[30px] px-3 rounded-full border text-[10.5px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-[0.97] ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-900/[0.1] text-slate-800'
                  : 'bg-white/[0.05] hover:bg-white/[0.11] border-white/[0.12] text-white/90'
              }`}
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>Replay Ascension</span>
            </button>
          </div>

          <div className="relative space-y-3">
            {/* Subtle vertical progression path spine connecting crests from Seq 9 -> Seq 0 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[46px] sm:left-[52px] top-10 bottom-10 w-[1.5px] z-0"
              style={{
                background: isLight
                  ? `linear-gradient(180deg, rgba(15,23,42,0.08) 0%, ${activeEmblem.midHex}55 50%, rgba(15,23,42,0.14) 100%)`
                  : `linear-gradient(180deg, rgba(255,255,255,0.08) 0%, ${activeEmblem.midHex}55 50%, rgba(255,255,255,0.18) 100%)`,
              }}
            />
            {SEQUENCE_TIERS.map((seq) => {
              const asset = SEQUENCE_EMBLEM_ASSETS[seq.emblemKey];
              const emb = COLLECTOR_EMBLEMS[seq.emblemKey] ?? COLLECTOR_EMBLEMS.newbie;
              const isCurrent = seq.sequenceNumber === currentSeqNum;
              const isUnlocked = totalXp >= seq.minXp;
              const emblemPx = Math.round(58 * asset.opticalScale);

              return (
                <article
                  key={seq.sequenceNumber}
                  data-testid={`sequence-card-${seq.sequenceNumber}`}
                  data-current={isCurrent ? 'true' : 'false'}
                  className={`relative z-10 w-full max-w-full min-w-0 box-border rounded-2xl p-3.5 sm:px-5 flex items-start gap-3 sm:gap-4 overflow-hidden transition-colors ${
                    isLight
                      ? 'bg-[#F6F7F9]'
                      : 'bg-gradient-to-b from-[#0C101B] to-[#080A11]'
                  }`}
                  style={
                    isCurrent
                      ? {
                          border: `1px solid ${emb.midHex}${isLight ? '88' : '66'}`,
                          boxShadow: isLight
                            ? `0 6px 20px -14px ${emb.glowRgba}`
                            : `inset 0 1px 0 ${emb.lightHex}18, 0 10px 26px -18px ${emb.glowRgba}`,
                        }
                      : {
                          border: isLight
                            ? '1px solid rgba(15,23,42,0.08)'
                            : '1px solid rgba(255,255,255,0.08)',
                        }
                  }
                >
                  {/* Left Column: 100% STATIC/STILL Crest medallion seated on spine */}
                  <div className="relative shrink-0 w-[56px] h-[56px] sm:w-[68px] sm:h-[68px] flex items-center justify-center overflow-visible">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full"
                      style={{
                        opacity: isCurrent ? (isLight ? 0.2 : 0.32) : isLight ? 0.12 : 0.22,
                        background: `radial-gradient(circle, ${emb.midHex} 0%, ${emb.deepHex}40 44%, transparent 72%)`,
                      }}
                    />
                    <div
                      className="relative z-10 flex items-center justify-center overflow-visible"
                      style={{
                        filter: isLight
                          ? `drop-shadow(0 3px 8px rgba(15,23,42,0.18))`
                          : `drop-shadow(0 0 8px ${emb.midHex}36) drop-shadow(0 4px 12px rgba(0,0,0,0.58))`,
                      }}
                    >
                      <CollectorEmblem
                        emblemKey={seq.emblemKey}
                        sizePx={Math.min(emblemPx, 52)}
                        showAmbientGlow={false}
                        hideBezel
                        crisp
                        raw={false}
                      />
                    </div>
                  </div>

                  {/* Right Column: Top row has Preview > beside checkmark/lock; full wrapped lore below */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div
                          className={`text-[10px] font-mono font-semibold uppercase tracking-[0.12em] tabular-nums truncate ${
                            isLight ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          {seq.label.toUpperCase()} · {seq.minXp.toLocaleString()} XP
                        </div>
                        <h3
                          className={`font-display text-[16px] sm:text-[19px] font-black uppercase tracking-[0.06em] sm:tracking-[0.09em] leading-tight truncate ${
                            isLight
                              ? 'text-[#0F172A]'
                              : `bg-gradient-to-r bg-clip-text text-transparent ${emb.titleGradientClass}`
                          }`}
                        >
                          {seq.title}
                        </h3>
                        <p
                          className="font-mono text-[10.5px] tracking-[0.02em] truncate"
                          style={{color: isLight ? emb.deepHex : emb.lightHex, opacity: 0.88}}
                        >
                          {emb.materialName}
                        </p>
                      </div>

                      <div className="pt-0.5 flex items-center gap-1.5 shrink-0">
                        {isCurrent ? (
                          <span
                            data-testid={`seq-status-active-${seq.sequenceNumber}`}
                            className={`inline-flex items-center gap-1 text-[9.5px] font-mono font-bold uppercase tracking-[0.1em] whitespace-nowrap ${
                              isLight ? 'text-emerald-700' : 'text-emerald-400'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${isLight ? 'bg-emerald-600' : 'bg-emerald-400'}`} />
                            Active
                          </span>
                        ) : isUnlocked ? (
                          <Check
                            className={`w-4 h-4 ${isLight ? 'text-emerald-600' : 'text-emerald-400/75'}`}
                            strokeWidth={2.2}
                            aria-label="Unlocked"
                          />
                        ) : (
                          <Lock
                            className={`w-3.5 h-3.5 ${isLight ? 'text-slate-400' : 'text-slate-500/85'}`}
                            strokeWidth={1.85}
                            aria-label="Locked"
                          />
                        )}

                        <button
                          type="button"
                          data-testid={`preview-seq-btn-${seq.sequenceNumber}`}
                          onClick={() => setReplaySeq(seq.sequenceNumber)}
                          className={`rx-seq-preview-link px-2 sm:px-2.5 py-1 rounded-full border text-[10.5px] font-semibold inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-[0.96] ${
                            isLight
                              ? 'bg-white hover:bg-slate-100 border-slate-900/[0.1] text-slate-800'
                              : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.1] text-slate-200'
                          }`}
                        >
                          <span>Preview</span>
                          <ChevronRight className={`w-3 h-3 ${isLight ? 'text-slate-500' : 'text-slate-300'}`} />
                        </button>
                      </div>
                    </div>

                    <p
                      className={`text-[12px] sm:text-[13px] leading-relaxed break-words line-clamp-3 ${
                        isLight ? 'text-slate-600' : 'text-slate-300/90'
                      }`}
                    >
                      {emb.description}
                    </p>
                  </div>
                </article>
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
