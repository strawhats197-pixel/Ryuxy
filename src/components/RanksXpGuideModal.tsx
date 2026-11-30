import React from 'react';
import {Award, Flame, Infinity as InfinityIcon, Sparkles, Trophy, X, Zap} from 'lucide-react';
import {
  LIFETIME_LEVEL_THRESHOLDS,
  SEASONAL_RANK_TIERS,
  getCumulativeXpForLevel,
  getStepXpForLevel,
} from '../services/appMeta';

interface RanksXpGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const STREAK_MILESTONES = [5, 10, 15, 20, 25, 30];
const ENDLESS_CHECKPOINTS = [16, 17, 18, 19, 20, 50];

export const RanksXpGuideModal: React.FC<RanksXpGuideModalProps> = ({open, onClose}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ranks, Levels and XP Guide"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[var(--rx-surface)] border border-white/15 shadow-2xl p-5 space-y-5">
        <div className="flex items-center justify-between gap-3 sticky top-0 bg-[var(--rx-surface)]/95 backdrop-blur-md pb-3 border-b border-white/10 z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--rx-accent-soft)] border border-[var(--rx-accent)]/35 flex items-center justify-center text-[var(--rx-accent-bright)]">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                Ranks, Levels &amp; XP Guide
              </h2>
              <p className="text-[11px] text-slate-400">
                Complete progression rules, streak milestones &amp; endless scaling
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ranks and XP guide"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. How to Earn XP */}
        <section className="rounded-2xl bg-[var(--rx-bg)]/80 border border-white/10 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Zap className="w-4 h-4 text-[var(--rx-accent-bright)]" />
            <span>How You Earn XP (Lifetime &amp; Seasonal)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-white/[0.04] border border-white/8 px-3 py-2.5 flex items-center justify-between">
              <span className="text-slate-200">Episode Watched (forward)</span>
              <span className="font-mono font-bold text-emerald-300">+15 XP</span>
            </div>
            <div className="rounded-xl bg-white/[0.04] border border-white/8 px-3 py-2.5 flex items-center justify-between">
              <span className="text-slate-200">Chapter Read (forward)</span>
              <span className="font-mono font-bold text-emerald-300">+20 XP</span>
            </div>
            <div className="rounded-xl bg-white/[0.04] border border-white/8 px-3 py-2.5 flex items-center justify-between">
              <span className="text-slate-200">Series Completed (first time)</span>
              <span className="font-mono font-bold text-amber-300">+100 XP</span>
            </div>
            <div className="rounded-xl bg-white/[0.04] border border-white/8 px-3 py-2.5 flex items-center justify-between">
              <span className="text-slate-200">Community Link Approved</span>
              <span className="font-mono font-bold text-sky-300">+150 XP</span>
            </div>
          </div>
        </section>

        {/* 2. Daily Login Streak (Strict 5th-Day Only) */}
        <section className="rounded-2xl bg-[var(--rx-bg)]/80 border border-white/10 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-200">
            <Flame className="w-4 h-4 text-orange-400" />
            <span>Strict Daily Login Streak (5th-Day Milestones Only)</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Your streak increments once per local calendar day when you open Ryuxy. Regular days grant{' '}
            <strong className="text-white">0 XP</strong>. Missing even 1 calendar day resets your
            streak back to <strong className="text-rose-300">Day 1</strong>. Milestone XP triggers
            strictly on every <strong className="text-orange-200">5th consecutive day</strong> and
            doubles each tier:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {STREAK_MILESTONES.map((day) => {
              const bonus = 50 * Math.pow(2, day / 5 - 1);
              return (
                <div
                  key={day}
                  className="rounded-xl bg-orange-500/10 border border-orange-400/25 px-3 py-2 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-orange-100">Day {day}</span>
                  <span className="font-mono font-bold text-orange-300">
                    +{bonus.toLocaleString()} XP
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. Seasonal Astral Ranks */}
        <section className="rounded-2xl bg-[var(--rx-bg)]/80 border border-white/10 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Trophy className="w-4 h-4 text-amber-300" />
            <span>Seasonal Astral Ranks (Resets Quarterly)</span>
          </div>
          <p className="text-xs text-slate-400">
            Seasonal XP resets at the start of each anime quarter (saving a permanent Trophy badge on
            your profile), while Lifetime XP never resets.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SEASONAL_RANK_TIERS.map((tier) => (
              <div
                key={tier.name}
                className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 space-y-0.5"
              >
                <div className="text-xs font-extrabold" style={{color: tier.color}}>
                  {tier.name}
                </div>
                <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                  {tier.minXp.toLocaleString()} XP
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Lifetime Levels 1–15 + Endless 16+ */}
        <section className="rounded-2xl bg-[var(--rx-bg)]/80 border border-white/10 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <Sparkles className="w-4 h-4 text-[var(--rx-secondary)]" />
            <span>Lifetime Levels 1–15</span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.05] text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-semibold">Level</th>
                  <th className="px-3 py-2 font-semibold">XP From Prev Level</th>
                  <th className="px-3 py-2 font-semibold">Total Cumulative XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {LIFETIME_LEVEL_THRESHOLDS.map((totalXp, idx) => {
                  const lvl = idx + 1;
                  const step = getStepXpForLevel(lvl);
                  return (
                    <tr key={lvl} className="hover:bg-white/[0.03]">
                      <td className="px-3 py-1.5 font-bold text-white">Level {lvl}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-300 tabular-nums">
                        {lvl === 1 ? 'Start' : `+${step.toLocaleString()} XP`}
                      </td>
                      <td className="px-3 py-1.5 font-mono text-[var(--rx-accent-text)] tabular-nums">
                        {totalXp.toLocaleString()} XP
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <InfinityIcon className="w-4 h-4 text-[var(--rx-accent-bright)]" />
              <span>Endless Scaling After Level 15 (Level 16+)</span>
            </div>
            <p className="text-[11px] text-slate-300">
              Each level after 15 increases step cost by +200 XP:{' '}
              <code className="font-mono text-[var(--rx-accent-text)]">
                Step XP = 1,500 + 200 × (Level − 15)
              </code>
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              {ENDLESS_CHECKPOINTS.map((lvl) => (
                <div
                  key={lvl}
                  className="rounded-lg bg-[var(--rx-bg)] border border-white/8 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="font-bold text-white">
                    Level {lvl}{' '}
                    <span className="font-mono text-slate-400">
                      (+{getStepXpForLevel(lvl).toLocaleString()})
                    </span>
                  </div>
                  <div className="font-mono text-[var(--rx-accent-text)]">
                    {getCumulativeXpForLevel(lvl).toLocaleString()} XP
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
