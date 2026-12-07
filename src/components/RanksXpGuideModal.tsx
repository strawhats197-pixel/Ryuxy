import React, {useEffect} from 'react';
import {createPortal} from 'react-dom';
import {Award, Crown, Flame, Shield, Sparkles, Star, Trophy, X, Zap} from 'lucide-react';
import {
  computeLifetimeLevel,
  computeSeasonalRank,
  getNextStreakMilestone,
  LIFETIME_LEVEL_STEPS_1_TO_15,
  LIFETIME_LEVEL_THRESHOLDS,
  SEASONAL_RANK_TIERS,
} from '../services/appMeta';
import {SeasonalRankName, XpStats} from '../types/anime';
import {
  AstralRankBadge,
  AstralRankPill,
  RankGlyph,
  StaffRoleBadge,
} from './AstralRankBadge';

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

interface RankShowcaseMeta {
  numeral: string;
  materialTitle: string;
  subtitle: string;
  tierClass: string;
  bodyEffectClass: string;
  auraGradient: string;
  secondaryGlow: string;
  accentHex: string;
  badgeColor: string;
  tagLabel: string;
}

const RANK_SHOWCASE_META: Record<SeasonalRankName, RankShowcaseMeta> = {
  Spark: {
    numeral: 'I',
    materialTitle: 'Smoked Quartz',
    subtitle: 'Initiate astral glimmer forged in smoked quartz and silver-rose mist.',
    tierClass: 'rx-tier-spark',
    bodyEffectClass: '',
    auraGradient:
      'radial-gradient(circle at 92% 8%, rgba(244, 180, 198, 0.24) 0%, rgba(148, 163, 184, 0.14) 34%, transparent 68%)',
    secondaryGlow:
      'radial-gradient(circle at 12% 95%, rgba(203, 213, 225, 0.08) 0%, transparent 50%)',
    accentHex: '#E2E8F0',
    badgeColor: '#CBD5E1',
    tagLabel: 'TIER I • 0 XP',
  },
  Ember: {
    numeral: 'II',
    materialTitle: 'Molten Bronze',
    subtitle: 'Smoldering bronze-amber core radiating steady rising ember warmth.',
    tierClass: 'rx-tier-ember',
    bodyEffectClass: '',
    auraGradient:
      'radial-gradient(circle at 92% 10%, rgba(251, 146, 60, 0.34) 0%, rgba(217, 119, 6, 0.16) 38%, transparent 70%)',
    secondaryGlow:
      'radial-gradient(circle at 18% 92%, rgba(251, 191, 36, 0.14) 0%, transparent 55%)',
    accentHex: '#FB923C',
    badgeColor: '#FB923C',
    tagLabel: 'TIER II • 1,000 XP',
  },
  Flame: {
    numeral: 'III',
    materialTitle: 'Liquid Copper',
    subtitle: 'Burnished copper-gold alloy swept by diagonal solar heat waves.',
    tierClass: 'rx-tier-flame',
    bodyEffectClass: 'rx-heat-wave',
    auraGradient:
      'radial-gradient(circle at 90% 10%, rgba(249, 115, 22, 0.38) 0%, rgba(251, 191, 36, 0.18) 38%, transparent 72%)',
    secondaryGlow:
      'radial-gradient(circle at 10% 88%, rgba(234, 88, 12, 0.15) 0%, transparent 55%)',
    accentHex: '#F97316',
    badgeColor: '#F97316',
    tagLabel: 'TIER III • 2,500 XP',
  },
  Nova: {
    numeral: 'IV',
    materialTitle: 'Crimson Supernova',
    subtitle: 'Detonating crimson-magenta stellar core cut by razor starlight glints.',
    tierClass: 'rx-tier-nova',
    bodyEffectClass: 'rx-glint-sweep',
    auraGradient:
      'radial-gradient(circle at 92% 8%, rgba(225, 29, 72, 0.42) 0%, rgba(236, 72, 153, 0.22) 38%, transparent 72%)',
    secondaryGlow:
      'radial-gradient(circle at 15% 92%, rgba(244, 63, 94, 0.16) 0%, transparent 55%)',
    accentHex: '#FB7185',
    badgeColor: '#E11D48',
    tagLabel: 'TIER IV • 4,800 XP',
  },
  Eclipse: {
    numeral: 'V',
    materialTitle: 'Cosmic Ultraviolet',
    subtitle: 'Obsidian lunar umbra ringed by an endlessly orbiting ultraviolet corona.',
    tierClass: 'rx-tier-eclipse',
    bodyEffectClass: '',
    auraGradient:
      'radial-gradient(circle at 90% 10%, rgba(139, 92, 246, 0.44) 0%, rgba(99, 102, 241, 0.22) 38%, transparent 72%)',
    secondaryGlow:
      'radial-gradient(circle at 12% 90%, rgba(192, 132, 252, 0.14) 0%, transparent 55%)',
    accentHex: '#C084FC',
    badgeColor: '#8B5CF6',
    tagLabel: 'TIER V • 7,800 XP',
  },
  Celestial: {
    numeral: 'VI',
    materialTitle: 'Prismatic Sapphire',
    subtitle: 'Diamond-cyan iridescent prism shimmering beneath living micro-starlight.',
    tierClass: 'rx-tier-celestial',
    bodyEffectClass: 'rx-foil-sheen',
    auraGradient:
      'radial-gradient(circle at 90% 8%, rgba(56, 189, 248, 0.44) 0%, rgba(129, 140, 248, 0.24) 40%, transparent 74%)',
    secondaryGlow:
      'radial-gradient(circle at 14% 90%, rgba(34, 211, 238, 0.16) 0%, transparent 55%)',
    accentHex: '#38BDF8',
    badgeColor: '#38BDF8',
    tagLabel: 'TIER VI • 11,200 XP',
  },
  Transcendent: {
    numeral: 'VII',
    materialTitle: 'Prismatic Astral Aurora',
    subtitle: 'Ascension-halo champagne-diamond collector crest reserved for quarterly legends.',
    tierClass: 'rx-tier-transcendent',
    bodyEffectClass: 'rx-foil-aurora',
    auraGradient:
      'radial-gradient(circle at 90% 8%, rgba(56, 189, 248, 0.36) 0%, rgba(244, 114, 182, 0.28) 38%, rgba(254, 240, 138, 0.16) 62%, transparent 80%)',
    secondaryGlow:
      'radial-gradient(circle at 10% 90%, rgba(129, 140, 248, 0.22) 0%, transparent 55%)',
    accentHex: '#38BDF8',
    badgeColor: '#38BDF8',
    tagLabel: 'APEX TIER • 15,000+ XP',
  },
};

const CELESTIAL_STARS = [
  {top: '18%', right: '28%', delay: '0s', size: 'w-2 h-2', color: '#E0F2FE'},
  {top: '62%', right: '14%', delay: '0.9s', size: 'w-1.5 h-1.5', color: '#38BDF8'},
  {top: '34%', right: '42%', delay: '1.6s', size: 'w-1.5 h-1.5', color: '#A5B4FC'},
  {top: '76%', right: '32%', delay: '2.1s', size: 'w-2 h-2', color: '#67E8F9'},
];

const TRANSCENDENT_FLECKS = [
  {top: '16%', right: '22%', delay: '0s', size: 'w-2 h-2', color: '#F8FAFC'},
  {top: '30%', right: '38%', delay: '0.7s', size: 'w-1.5 h-1.5', color: '#38BDF8'},
  {top: '66%', right: '16%', delay: '1.3s', size: 'w-2 h-2', color: '#F472B6'},
  {top: '78%', right: '34%', delay: '1.9s', size: 'w-1.5 h-1.5', color: '#FEF08A'},
  {top: '44%', right: '10%', delay: '2.4s', size: 'w-1.5 h-1.5', color: '#818CF8'},
];

export const RanksXpGuideModal: React.FC<RanksXpGuideModalProps> = ({
  open,
  onClose,
  xpStats,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const seasonal = computeSeasonalRank(xpStats?.seasonalXP ?? 0);
  const lifetime = computeLifetimeLevel(xpStats?.lifetimeXP ?? 0);
  const nextStreak = getNextStreakMilestone(xpStats?.dailyStreak ?? 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Astral Ranks, Sovereign Roles and XP Guide"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg sm:max-w-2xl max-h-[88dvh] rounded-3xl overflow-hidden flex flex-col border border-white/15 shadow-2xl"
        style={{
          background: 'linear-gradient(160deg, #07090f 0%, #0b0e18 55%, #0f1322 100%)',
          boxShadow:
            '0 28px 64px -16px rgba(0, 0, 0, 0.9), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
        }}
      >
        {/* Obsidian Museum Header */}
        <div
          className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 relative overflow-hidden shrink-0"
          style={{
            background:
              'radial-gradient(circle at 85% 0%, rgba(250, 204, 21, 0.14), transparent 55%), linear-gradient(180deg, rgba(255,255,255,0.03), transparent)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border border-amber-400/35"
              style={{
                background: 'linear-gradient(145deg, #131018 0%, #1c160b 100%)',
                boxShadow:
                  'inset 0 1px 0 rgba(254, 240, 138, 0.28), 0 0 18px -4px rgba(250, 204, 21, 0.45)',
              }}
            >
              <Award className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight [text-wrap:balance]">
                Astral Ranks, Sovereign Roles &amp; XP Archive
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Collector tier hierarchy, staff insignia &amp; endless level progression
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="min-h-[40px] min-w-[40px] rounded-full bg-white/8 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Gallery Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-6 no-scrollbar">
          {/* Current Standing Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rx-collector-card rx-tier-spark">
              <div className="rx-collector-body p-3.5 space-y-1.5">
                <div className="rx-collector-texture" />
                <div className="relative z-10 text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--rx-accent-bright)]" />
                  <span>Seasonal Rank</span>
                </div>
                <div className="relative z-10">
                  <AstralRankPill rank={seasonal.rank} color={seasonal.color} size="sm" />
                </div>
                <div className="relative z-10 text-[11px] font-mono text-slate-400 tabular-nums">
                  {(xpStats?.seasonalXP ?? 0).toLocaleString()} XP
                </div>
              </div>
            </div>

            <div className="rx-collector-card rx-tier-spark">
              <div className="rx-collector-body p-3.5 space-y-1.5">
                <div className="rx-collector-texture" />
                <div className="relative z-10 text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-400" />
                  <span>Lifetime Level</span>
                </div>
                <div className="relative z-10 font-display text-base font-extrabold text-white tabular-nums">
                  Level {lifetime.level}
                </div>
                <div className="relative z-10 text-[11px] font-mono text-slate-400 tabular-nums">
                  {(xpStats?.lifetimeXP ?? 0).toLocaleString()} /{' '}
                  {lifetime.nextLevelXp.toLocaleString()} XP
                </div>
              </div>
            </div>

            <div className="rx-collector-card rx-tier-spark">
              <div className="rx-collector-body p-3.5 space-y-1.5">
                <div className="rx-collector-texture" />
                <div className="relative z-10 text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-orange-400" />
                  <span>Daily Streak</span>
                </div>
                <div className="relative z-10 font-display text-base font-extrabold text-orange-300 tabular-nums">
                  {xpStats?.dailyStreak ?? 0} days
                </div>
                <div className="relative z-10 text-[11px] text-slate-400 tabular-nums">
                  Day {nextStreak.nextMilestoneDay}: +
                  {nextStreak.nextMilestoneXp.toLocaleString()} XP
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 1: SOVEREIGN & GUARDIAN ROLES */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-[0.14em] text-amber-200/90 flex items-center gap-2">
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                <span>Sovereign &amp; Guardian Roles</span>
              </div>
              <span className="text-[11px] text-slate-400">Exclusive Governance Insignia</span>
            </div>

            <div className="space-y-3">
              {/* Monarch Plaque — Imperial Ruby-Crimson & Velvet Obsidian + Rose-Gold */}
              <div className="rx-collector-card rx-tier-monarch">
                <div className="rx-collector-body rx-foil-gold p-4 sm:p-5">
                  <div className="rx-collector-texture" />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle at 92% 8%, rgba(225, 29, 72, 0.44) 0%, rgba(245, 196, 81, 0.24) 36%, transparent 72%), radial-gradient(circle at 8% 92%, rgba(190, 18, 60, 0.26) 0%, transparent 55%)',
                    }}
                  />
                  {/* Floating Crimson-Gold Starlight Flecks */}
                  <div aria-hidden="true" className="absolute inset-0 pointer-events-none z-[2]">
                    {TRANSCENDENT_FLECKS.slice(0, 4).map((f, i) => (
                      <span
                        key={i}
                        className={`rx-gold-fleck absolute rounded-full ${f.size}`}
                        style={{
                          top: f.top,
                          right: f.right,
                          backgroundColor: i % 2 === 0 ? '#F5C451' : '#FB7185',
                          boxShadow: i % 2 === 0 ? '0 0 8px #F5C451' : '0 0 8px #FB7185',
                          animationDelay: f.delay,
                        }}
                      />
                    ))}
                  </div>
                  {/* Layer 3: Oversized Watermark Sigil */}
                  <div
                    aria-hidden="true"
                    className="absolute -right-3 top-1/2 -translate-y-1/2 opacity-10 scale-150 -rotate-12 pointer-events-none select-none z-[1]"
                  >
                    <RankGlyph rank="monarch" color="#F5C451" className="w-28 h-28 sm:w-32 sm:h-32" />
                  </div>

                  <div className="relative z-10 flex items-start gap-3.5 sm:gap-4">
                    {/* Animated Rotating Crimson-Gold Crown Halo */}
                    <div className="rx-crown-halo-ring w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shrink-0 bg-[#1a050a]">
                      <div
                        className="w-full h-full rounded-full flex items-center justify-center"
                        style={{
                          background:
                            'radial-gradient(circle at 35% 30%, rgba(225, 29, 72, 0.4), rgba(24, 5, 10, 0.96) 76%)',
                          boxShadow: 'inset 0 1px 0 rgba(254, 240, 138, 0.28)',
                        }}
                      >
                        <RankGlyph rank="monarch" color="#F5C451" className="w-6 h-6 sm:w-7 sm:h-7" />
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base sm:text-lg font-black uppercase tracking-[0.08em] bg-gradient-to-r from-rose-200 via-amber-200 to-rose-400 bg-clip-text text-transparent">
                            MONARCH
                          </h3>
                          <StaffRoleBadge role="owner" size="xs" />
                        </div>
                        <span className="rx-engraved-tag px-2.5 py-0.5 rounded-full border border-rose-400/45 text-[10px] font-mono font-bold tracking-wider text-amber-200">
                          SOVEREIGN ARCHITECT • OWNER
                        </span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed max-w-md">
                        Supreme founder authority governing Sentinel appointments, global Hero Spotlights, broadcast announcements, and system architecture.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sentinel Plaque — Deep Astral Cobalt & Electric Violet-Cyan */}
              <div className="rx-collector-card rx-tier-sentinel">
                <div className="rx-collector-body rx-foil-titanium p-4 sm:p-5">
                  <div className="rx-collector-texture" />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle at 92% 10%, rgba(56, 189, 248, 0.36) 0%, rgba(129, 140, 248, 0.28) 38%, transparent 72%), radial-gradient(circle at 10% 92%, rgba(34, 211, 238, 0.16) 0%, transparent 55%)',
                    }}
                  />
                  {/* Layer 3: Oversized Watermark Sigil */}
                  <div
                    aria-hidden="true"
                    className="absolute -right-3 top-1/2 -translate-y-1/2 opacity-10 scale-150 -rotate-12 pointer-events-none select-none z-[1]"
                  >
                    <RankGlyph rank="sentinel" color="#38BDF8" className="w-28 h-28 sm:w-32 sm:h-32" />
                  </div>

                  <div className="relative z-10 flex items-start gap-3.5 sm:gap-4">
                    <div
                      className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 border border-sky-400/45"
                      style={{
                        background:
                          'radial-gradient(circle at 35% 30%, rgba(56, 189, 248, 0.32), rgba(9, 13, 36, 0.96) 78%)',
                        boxShadow:
                          'inset 0 1px 0 rgba(186, 230, 253, 0.3), 0 0 18px -4px rgba(129, 140, 248, 0.5)',
                      }}
                    >
                      <RankGlyph rank="sentinel" color="#38BDF8" className="w-6 h-6 sm:w-7 sm:h-7" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base sm:text-lg font-black uppercase tracking-[0.08em] bg-gradient-to-r from-cyan-100 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
                            SENTINEL
                          </h3>
                          <StaffRoleBadge role="admin" size="xs" />
                        </div>
                        <span className="rx-engraved-tag px-2.5 py-0.5 rounded-full border border-sky-400/45 text-[10px] font-mono font-bold tracking-wider text-sky-200 inline-flex items-center gap-1">
                          <Shield className="w-2.5 h-2.5 text-sky-300" />
                          ASTRAL GUARDIAN • ADMIN
                        </span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed max-w-md">
                        Appointed Astral Guardian entrusted with resolving link reports, curating stream templates, safeguarding community spaces, and maintaining vault fidelity.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: QUARTERLY SEASONAL ASTRAL RANKS */}
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-200 flex items-center gap-2">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Quarterly Seasonal Astral Ranks</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">7 Collector Tiers</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Seasonal XP resets each anime quarter (Winter / Spring / Summer / Fall), banking your peak rank as a permanent Season Trophy while Lifetime XP never resets.
              </p>
            </div>

            <div className="space-y-3">
              {SEASONAL_RANK_TIERS.map((tier) => {
                const meta = RANK_SHOWCASE_META[tier.name];
                const isCurrent = seasonal.rank === tier.name;
                const isTranscendent = tier.name === 'Transcendent';
                const isCelestial = tier.name === 'Celestial';
                const isEmber = tier.name === 'Ember';

                return (
                  <div
                    key={tier.name}
                    className={`rx-collector-card ${meta.tierClass} ${
                      isCurrent ? 'ring-1 ring-white/40' : ''
                    }`}
                  >
                    <div
                      className={`rx-collector-body ${meta.bodyEffectClass} ${
                        isTranscendent ? 'p-4 sm:p-5' : 'p-4'
                      }`}
                    >
                      {/* Layer 1: Diagonal brushed-metal / carbon micro-texture */}
                      <div className="rx-collector-texture" />

                      {/* Layer 2: Volumetric Top-Right Radial Spotlight + Secondary Glow */}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 pointer-events-none"
                        style={{background: `${meta.auraGradient}, ${meta.secondaryGlow}`}}
                      />

                      {/* Ember rising core glow */}
                      {isEmber && (
                        <div
                          aria-hidden="true"
                          className="rx-ember-core absolute -bottom-6 right-8 w-36 h-20 rounded-full pointer-events-none blur-xl"
                          style={{
                            background:
                              'radial-gradient(circle, rgba(251, 146, 60, 0.35), transparent 70%)',
                          }}
                        />
                      )}

                      {/* Celestial twinkling micro-starlight */}
                      {isCelestial && (
                        <div aria-hidden="true" className="absolute inset-0 pointer-events-none z-[2]">
                          {CELESTIAL_STARS.map((s, idx) => (
                            <span
                              key={idx}
                              className={`rx-star-twinkle absolute rounded-full ${s.size}`}
                              style={{
                                top: s.top,
                                right: s.right,
                                backgroundColor: s.color,
                                boxShadow: `0 0 8px ${s.color}`,
                                animationDelay: s.delay,
                              }}
                            />
                          ))}
                        </div>
                      )}

                      {/* Transcendent floating aurora starlight flecks */}
                      {isTranscendent && (
                        <div aria-hidden="true" className="absolute inset-0 pointer-events-none z-[2]">
                          {TRANSCENDENT_FLECKS.map((f, idx) => (
                            <span
                              key={idx}
                              className={`rx-gold-fleck absolute rounded-full ${f.size}`}
                              style={{
                                top: f.top,
                                right: f.right,
                                backgroundColor: f.color,
                                boxShadow: `0 0 10px ${f.color}`,
                                animationDelay: f.delay,
                              }}
                            />
                          ))}
                        </div>
                      )}

                      {/* Layer 3: Oversized Watermark Sigil */}
                      <div
                        aria-hidden="true"
                        className={`absolute -right-3 top-1/2 -translate-y-1/2 opacity-10 scale-150 -rotate-12 pointer-events-none select-none z-[1]`}
                      >
                        <RankGlyph
                          rank={tier.name}
                          color={meta.accentHex}
                          className={
                            isTranscendent ? 'w-32 h-32 sm:w-36 sm:h-36' : 'w-24 h-24 sm:w-28 sm:h-28'
                          }
                        />
                      </div>

                      {/* Card Foreground Content */}
                      <div className="relative z-10 flex items-center gap-3.5 sm:gap-4">
                        <div
                          className={`rounded-2xl flex items-center justify-center shrink-0 ${
                            isTranscendent ? 'w-12 h-12 sm:w-14 sm:h-14' : 'w-11 h-11 sm:w-12 sm:h-12'
                          }`}
                          style={{
                            background: isTranscendent
                              ? 'radial-gradient(circle at 35% 30%, rgba(56, 189, 248, 0.34), rgba(244, 114, 182, 0.22) 50%, rgba(10, 12, 24, 0.96) 85%)'
                              : `radial-gradient(circle at 35% 30%, ${tier.color}38, rgba(10, 12, 20, 0.96) 78%)`,
                            border: `1px solid ${meta.accentHex}70`,
                            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.22), 0 0 18px -4px ${meta.accentHex}70`,
                          }}
                        >
                          <AstralRankBadge
                            rank={tier.name}
                            color={meta.badgeColor}
                            size={isTranscendent ? 'md' : 'sm'}
                            variant="icon"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <h3
                                className={`font-display font-black tracking-wide ${
                                  isTranscendent
                                    ? 'text-base sm:text-xl uppercase bg-gradient-to-r from-slate-50 via-sky-300 via-pink-300 to-amber-200 bg-clip-text text-transparent'
                                    : 'text-sm sm:text-base'
                                }`}
                                style={isTranscendent ? undefined : {color: meta.accentHex}}
                              >
                                {isTranscendent ? 'TRANSCENDENT' : tier.name}
                              </h3>
                              <span className="text-[11px] font-medium text-slate-400">
                                · {meta.materialTitle}
                              </span>
                              {isCurrent && (
                                <span
                                  className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border"
                                  style={{
                                    color: meta.accentHex,
                                    borderColor: `${meta.accentHex}80`,
                                    backgroundColor: `${meta.accentHex}22`,
                                  }}
                                >
                                  Active Rank
                                </span>
                              )}
                            </div>

                            <span
                              className={`rx-engraved-tag px-2.5 py-0.5 rounded-full border text-[10px] font-mono font-bold tracking-wider tabular-nums shrink-0 ${
                                isTranscendent
                                  ? 'border-sky-300/60 text-sky-100'
                                  : 'border-white/15 text-slate-200'
                              }`}
                            >
                              {meta.tagLabel}
                            </span>
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed max-w-lg">
                            {meta.subtitle}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 3: HOW YOU EARN XP */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[var(--rx-secondary)]" />
              <span>How You Earn XP</span>
            </div>
            <div className="rx-collector-card rx-tier-spark">
              <div className="rx-collector-body divide-y divide-white/8">
                <div className="rx-collector-texture" />
                {XP_EARN_RULES.map((rule) => (
                  <div
                    key={rule.label}
                    className="relative z-10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-slate-200">{rule.label}</span>
                    <span className="font-mono font-bold text-[var(--rx-accent-text)] shrink-0 tabular-nums">
                      {rule.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* SECTION 4: ENDLESS LEVEL CURVE */}
          <div className="space-y-2.5 pb-1">
            <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300">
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
                    className={`rounded-xl p-2.5 border text-center transition tabular-nums ${
                      isCurrent
                        ? 'bg-amber-400/15 border-amber-400/60 shadow-[0_0_16px_-4px_rgba(250,204,21,0.45)]'
                        : 'bg-[#0a0d16] border-white/10'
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
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Level 16 &amp; beyond continues endlessly: each level step increases by +200 XP (Lv 16 = +1,700 XP, Lv 17 = +1,900 XP, Lv 18 = +2,100 XP...).
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
