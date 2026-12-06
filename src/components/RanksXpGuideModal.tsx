import React from 'react';
import {createPortal} from 'react-dom';
import {Award, Flame, Sparkles, Star, Trophy, X, Zap} from 'lucide-react';
import {
  computeLifetimeLevel,
  computeSeasonalRank,
  getNextStreakMilestone,
  LIFETIME_LEVEL_STEPS_1_TO_15,
  LIFETIME_LEVEL_THRESHOLDS,
  SEASONAL_RANK_TIERS,
} from '../services/appMeta';
import {XpStats} from '../types/anime';
import {AstralRankBadge} from './AstralRankBadge';

interface RanksXpGuideModalProps {
  open: boolean;
  onClose: () => void;
  xpStats: XpStats;
}

const XP_EARN_RULES = [
  {label: 'Episode Watched (Anime / Cinema Series)', value: '+15 XP / ep'},
  {label: 'Chapter Read (Manga / Manhwa / Manhua)', value: '+20 XP / ch'},
  {label: 'Series Completion Bonus', value: '+100 XP (once)'},
  {label: 'Movie Completion Bonus', value: '+40 XP (once)'},
  {label: 'Community Link Submission Approved', value: '+150 XP'},
  {label: 'Daily Trivia Arena', value: 'Up to 50 XP / day'},
  {label: '5-Day Streak Milestone Bonus', value: 'min(75 × (days/5), 450) XP'},
];

export const RanksXpGuideModal: React.FC<RanksXpGuideModalProps> = ({
  open,
  onClose,
  xpStats,
}) => {
  if (!open) return null;

  const seasonal = computeSeasonalRank(xpStats?.seasonalXP ?? 0);
  const lifetime = computeLifetimeLevel(xpStats?.lifetimeXP ?? 0);
  const nextStreak = getNextStreakMilestone(xpStats?.dailyStreak ?? 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Astral Ranks, Streak Milestones and XP Curve"
    >
      <div className="rx-glass-panel w-full max-w-md sm:max-w-lg max-h-[82dvh] rounded-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[var(--rx-accent-bright)]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                Astral Ranks, Streaks &amp; Endless Leveling
              </h2>
              <p className="text-xs text-slate-400">
                Complete breakdown of XP awards, seasonal rollovers &amp; level curve
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="min-h-[38px] min-w-[38px] rounded-full bg-white/8 hover:bg-white/15 text-slate-300 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Current Standing Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[var(--rx-bg)]/75 border border-white/10 p-3.5 space-y-1">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                <span>Seasonal Rank</span>
              </div>
              <div className="text-base font-extrabold" style={{color: seasonal.color}}>
                {seasonal.rank}
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                {(xpStats?.seasonalXP ?? 0).toLocaleString()} XP
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--rx-bg)]/75 border border-white/10 p-3.5 space-y-1">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-amber-400" />
                <span>Lifetime Level</span>
              </div>
              <div className="text-base font-extrabold text-white">Level {lifetime.level}</div>
              <div className="text-[11px] font-mono text-slate-400">
                {(xpStats?.lifetimeXP ?? 0).toLocaleString()} / {lifetime.nextLevelXp.toLocaleString()} XP
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--rx-bg)]/75 border border-white/10 p-3.5 space-y-1">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                <span>Daily Streak</span>
              </div>
              <div className="text-base font-extrabold text-orange-300">
                {xpStats?.dailyStreak ?? 0} days
              </div>
              <div className="text-[11px] text-slate-400">
                Day {nextStreak.nextMilestoneDay}: +{nextStreak.nextMilestoneXp.toLocaleString()} XP
              </div>
            </div>
          </div>

          {/* How XP is Earned */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
              <span>How You Earn XP</span>
            </div>
            <div className="rounded-2xl bg-[var(--rx-bg)]/70 border border-white/10 divide-y divide-white/8">
              {XP_EARN_RULES.map((rule) => (
                <div
                  key={rule.label}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="text-slate-200">{rule.label}</span>
                  <span className="font-mono font-bold text-[var(--rx-accent-text)] shrink-0">
                    {rule.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 7 Seasonal Astral Ranks */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span>Quarterly Seasonal Astral Ranks</span>
            </div>
            <p className="text-xs text-slate-400">
              Seasonal XP resets each anime quarter (Winter/Spring/Summer/Fall), banking your peak rank as a permanent Season Trophy while Lifetime XP never resets.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SEASONAL_RANK_TIERS.map((tier) => {
                const isCurrent = seasonal.rank === tier.name;
                const tierKey = tier.name.toLowerCase();
                const tierEffect =
                  tierKey === 'transcendent'
                    ? 'rx-rank-card rx-rank-transcendent rx-foil-sheen'
                    : tierKey === 'celestial'
                    ? 'rx-rank-card rx-rank-celestial rx-foil-sheen'
                    : tierKey === 'eclipse'
                    ? 'rx-rank-card rx-rank-eclipse'
                    : tierKey === 'nova'
                    ? 'rx-rank-card rx-rank-nova'
                    : tierKey === 'flame'
                    ? 'rx-rank-card rx-rank-flame'
                    : tierKey === 'ember'
                    ? 'rx-rank-card rx-rank-ember'
                    : 'rx-rank-card';
                return (
                  <div
                    key={tier.name}
                    className={`rounded-xl p-2.5 border transition ${tierEffect} ${
                      isCurrent
                        ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]/70'
                        : 'bg-[var(--rx-bg)]/65 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-extrabold relative z-10" style={{color: tier.color}}>
                      <AstralRankBadge rank={tier.name} color={tier.color} size="xs" variant="icon" />
                      <span>{tier.name}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5 relative z-10">
                      {tier.minXp.toLocaleString()} XP
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Endless Level Curve 1-15+ */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Endless Lifetime Level Curve (Lv 1 → Lv 15+)
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {LIFETIME_LEVEL_THRESHOLDS.map((totalXp, idx) => {
                const lv = idx + 1;
                const step = LIFETIME_LEVEL_STEPS_1_TO_15[idx];
                const isCurrent = lifetime.level === lv;
                return (
                  <div
                    key={lv}
                    className={`rounded-xl p-2 border text-center ${
                      isCurrent
                        ? 'bg-[var(--rx-accent-soft)] border-[var(--rx-accent)]'
                        : 'bg-[var(--rx-bg)]/65 border-white/10'
                    }`}
                  >
                    <div className="text-xs font-bold text-white">Lv {lv}</div>
                    <div className="text-[10px] font-mono text-[var(--rx-accent-text)]">
                      {totalXp.toLocaleString()} XP
                    </div>
                    {step > 0 && (
                      <div className="text-[10px] text-slate-400">+{step} step</div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400">
              Level 16 &amp; beyond continues endlessly: each level step increases by +200 XP (Lv 16 = +1,700 XP, Lv 17 = +1,900 XP, Lv 18 = +2,100 XP...).
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
