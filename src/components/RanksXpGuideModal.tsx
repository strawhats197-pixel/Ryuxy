import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Play,
  Shield,
  Sparkles,
  Star,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  computeEffectiveSeasonalRank,
  computeLifetimeLevel,
  getNextStreakMilestone,
  LIFETIME_LEVEL_STEPS_1_TO_15,
  LIFETIME_LEVEL_THRESHOLDS,
  resolveEffectiveSeasonalRankXp,
  SEASONAL_RANK_TIERS,
} from '../services/appMeta';
import {SeasonalRankName, XpStats} from '../types/anime';
import {
  AstralRankPill,
  StaffRoleBadge,
} from './AstralRankBadge';
import {getCrestMedallionBezel} from '../services/crestEmblems';
import {RankCrest} from './RankCrest';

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
  titleGradient: string;
  accentHex: string;
  secondaryHex: string;
  cardTopHex: string;
  cardMidHex: string;
  badgeColor: string;
  tagLabel: string;
}

const RANK_SHOWCASE_META: Record<SeasonalRankName, RankShowcaseMeta> = {
  Spark: {
    numeral: 'I',
    materialTitle: 'Smoked Quartz',
    subtitle: 'Initiate astral glimmer forged in smoked quartz and silver-rose mist.',
    tierClass: 'rx-tier-spark',
    titleGradient: 'from-slate-100 via-slate-200 to-rose-200',
    accentHex: '#E2E8F0',
    secondaryHex: '#FDA4AF',
    cardTopHex: '#141720',
    cardMidHex: '#0a0c12',
    badgeColor: '#CBD5E1',
    tagLabel: 'TIER I • 0 XP',
  },
  Ember: {
    numeral: 'II',
    materialTitle: 'Molten Bronze',
    subtitle: 'Smoldering bronze-amber core radiating steady rising ember warmth.',
    tierClass: 'rx-tier-ember',
    titleGradient: 'from-amber-100 via-orange-300 to-amber-500',
    accentHex: '#FB923C',
    secondaryHex: '#F59E0B',
    cardTopHex: '#1c1108',
    cardMidHex: '#0d0907',
    badgeColor: '#FB923C',
    tagLabel: 'TIER II • 1,000 XP',
  },
  Flame: {
    numeral: 'III',
    materialTitle: 'Liquid Copper',
    subtitle: 'Burnished copper-gold alloy swept by diagonal solar heat waves.',
    tierClass: 'rx-tier-flame',
    titleGradient: 'from-amber-100 via-orange-400 to-yellow-300',
    accentHex: '#F97316',
    secondaryHex: '#FBBF24',
    cardTopHex: '#211108',
    cardMidHex: '#0e0907',
    badgeColor: '#F97316',
    tagLabel: 'TIER III • 2,500 XP',
  },
  Nova: {
    numeral: 'IV',
    materialTitle: 'Crimson Supernova',
    subtitle: 'Detonating crimson-magenta stellar core cut by razor starlight glints.',
    tierClass: 'rx-tier-nova',
    titleGradient: 'from-rose-100 via-rose-400 to-amber-200',
    accentHex: '#FB7185',
    secondaryHex: '#FDBA74',
    cardTopHex: '#220b14',
    cardMidHex: '#0e070c',
    badgeColor: '#E11D48',
    tagLabel: 'TIER IV • 4,800 XP',
  },
  Eclipse: {
    numeral: 'V',
    materialTitle: 'Cosmic Ultraviolet',
    subtitle: 'Obsidian lunar umbra ringed by an endlessly orbiting ultraviolet corona.',
    tierClass: 'rx-tier-eclipse',
    titleGradient: 'from-violet-100 via-purple-300 to-indigo-400',
    accentHex: '#C084FC',
    secondaryHex: '#6366F1',
    cardTopHex: '#150c24',
    cardMidHex: '#0a0714',
    badgeColor: '#8B5CF6',
    tagLabel: 'TIER V • 7,800 XP',
  },
  Celestial: {
    numeral: 'VI',
    materialTitle: 'Prismatic Sapphire',
    subtitle: 'Diamond-sapphire crystal prism shimmering beneath living ice-blue starlight.',
    tierClass: 'rx-tier-celestial',
    titleGradient: 'from-sky-100 via-cyan-300 to-blue-400',
    accentHex: '#38BDF8',
    secondaryHex: '#0284C7',
    cardTopHex: '#091826',
    cardMidHex: '#070c14',
    badgeColor: '#38BDF8',
    tagLabel: 'TIER VI • 11,200 XP',
  },
  Transcendent: {
    numeral: 'VII',
    materialTitle: 'Solar Champagne & Emerald-Aurora',
    subtitle: 'Divine champagne-gold & emerald-aurora collector crest reserved for quarterly legends.',
    tierClass: 'rx-tier-transcendent',
    titleGradient: 'from-slate-50 via-amber-200 via-yellow-300 to-emerald-300',
    accentHex: '#FBBF24',
    secondaryHex: '#34D399',
    cardTopHex: '#15180c',
    cardMidHex: '#08110e',
    badgeColor: '#FBBF24',
    tagLabel: 'APEX TIER • 15,000+ XP',
  },
};

function PlaqueCornerBrackets({borderColor}: {borderColor: string}) {
  return (
    <div aria-hidden="true" className="absolute inset-2.5 pointer-events-none">
      <span
        className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 rounded-tl-[4px]"
        style={{borderColor}}
      />
      <span
        className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 rounded-tr-[4px]"
        style={{borderColor}}
      />
      <span
        className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 rounded-bl-[4px]"
        style={{borderColor}}
      />
      <span
        className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 rounded-br-[4px]"
        style={{borderColor}}
      />
    </div>
  );
}

export const RanksXpGuideModal: React.FC<RanksXpGuideModalProps> = ({
  open,
  onClose,
  xpStats,
}) => {
  const {triggerRankCeremonyPreview, triggerLevelMilestonePreview} = useVault();
  const effectiveRankXp = resolveEffectiveSeasonalRankXp(xpStats);
  const seasonal = computeEffectiveSeasonalRank(xpStats);
  const lifetime = computeLifetimeLevel(xpStats?.lifetimeXP ?? 0);
  const nextStreak = getNextStreakMilestone(xpStats?.dailyStreak ?? 0);

  const currentRankIndex = Math.max(
    0,
    SEASONAL_RANK_TIERS.findIndex((t) => t.name === seasonal.rank)
  );
  const [activeTierIndex, setActiveTierIndex] = useState<number>(currentRankIndex);
  const dragStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTierIndex(currentRankIndex);
    }
  }, [open, currentRankIndex]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        setActiveTierIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight') {
        setActiveTierIndex((prev) => Math.min(SEASONAL_RANK_TIERS.length - 1, prev + 1));
      }
    };
    const onShareCard = () => onClose();
    window.addEventListener('keydown', onKey);
    window.addEventListener('ryuxy:trigger-rank-card', onShareCard);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ryuxy:trigger-rank-card', onShareCard);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartXRef.current = e.clientX;
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    const delta = e.clientX - dragStartXRef.current;
    dragStartXRef.current = null;
    if (Math.abs(delta) < 36) return;
    if (delta < 0) {
      setActiveTierIndex((prev) => Math.min(SEASONAL_RANK_TIERS.length - 1, prev + 1));
    } else {
      setActiveTierIndex((prev) => Math.max(0, prev - 1));
    }
  };

  const activeTier = SEASONAL_RANK_TIERS[activeTierIndex] ?? SEASONAL_RANK_TIERS[0];
  const activeMeta = RANK_SHOWCASE_META[activeTier.name];

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 bg-black/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Astral Ranks, Sovereign Roles and XP Guide"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg sm:max-w-2xl max-h-[88dvh] rounded-3xl overflow-hidden flex flex-col border border-white/12 shadow-2xl bg-[#030407]"
        style={{
          boxShadow:
            '0 28px 64px -16px rgba(0, 0, 0, 0.98), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
        }}
      >
        {/* Obsidian Museum Header */}
        <div
          className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 relative overflow-hidden shrink-0"
          style={{
            background:
              'radial-gradient(circle at 85% 0%, rgba(250, 204, 21, 0.08), transparent 55%), linear-gradient(180deg, rgba(255,255,255,0.025), transparent)',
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
            className="min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0 transition"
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
                  <span>Active Rank</span>
                </div>
                <div className="relative z-10">
                  <AstralRankPill rank={seasonal.rank} color={seasonal.color} size="sm" />
                </div>
                <div className="relative z-10 text-[11px] font-mono text-slate-400 tabular-nums">
                  {effectiveRankXp.toLocaleString()} XP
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
                <div className="relative z-10 pt-1">
                  <button
                    type="button"
                    onClick={() => triggerLevelMilestonePreview(30)}
                    className="min-h-[34px] px-2.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/45 text-[11px] font-bold text-amber-200 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Preview Lv.30 Milestone</span>
                  </button>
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

          {/* SECTION 1: SOVEREIGN ROLES (Multi-Layered Obsidian Luxury Plaques — Never in Carousel) */}
          <div className="space-y-3" data-testid="sovereign-roles-section">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-[0.14em] text-amber-200/90 flex items-center gap-2">
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                <span>Sovereign Roles</span>
              </div>
              <span className="text-[11px] text-slate-400">Exclusive Governance Plaques</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* MONARCH Obsidian-Crimson & 24k Gold Luxury Collector Card */}
              <div
                className="relative rounded-2xl bg-gradient-to-b from-[#1f0d12] via-[#0c090d] to-[#050507] border border-amber-400/55 px-5 py-6 flex flex-col items-center justify-between text-center overflow-hidden"
                style={{
                  boxShadow:
                    '0 24px 48px -18px rgba(0,0,0,0.98), 0 0 34px -10px rgba(251, 191, 36, 0.34), inset 0 1px 0 rgba(254, 240, 138, 0.24), inset 0 -1px 0 rgba(225, 29, 72, 0.22)',
                }}
              >
                <div className="rx-collector-texture opacity-75" />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 24%, rgba(251,191,36,0.22) 0%, rgba(225,29,72,0.14) 36%, transparent 72%)',
                  }}
                />
                {/* Drifting gold star-dust specks */}
                <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                  <span className="rx-gold-fleck absolute top-7 left-7 w-1.5 h-1.5 rounded-full bg-amber-200 shadow-[0_0_8px_#FBBF24]" />
                  <span className="rx-star-twinkle absolute top-14 right-8 w-1 h-1 rounded-full bg-rose-300 shadow-[0_0_8px_#FB7185]" />
                  <span className="rx-gold-fleck absolute top-32 left-6 w-1 h-1 rounded-full bg-amber-300/80 shadow-[0_0_6px_#F59E0B]" />
                  <span className="rx-star-twinkle absolute top-36 right-7 w-1.5 h-1.5 rounded-full bg-amber-100 shadow-[0_0_8px_#FEF08A]" />
                </div>
                <PlaqueCornerBrackets borderColor="rgba(251, 191, 36, 0.65)" />

                <div className="relative flex flex-col items-center space-y-2.5 w-full">
                  <div className="relative w-44 h-44 flex items-center justify-center overflow-visible">
                    <div
                      aria-hidden="true"
                      className="absolute -inset-5 rounded-full blur-xl pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(251,191,36,0.28) 0%, rgba(244,63,94,0.16) 46%, transparent 74%)',
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute -inset-3 rounded-full pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(254,240,138,0.18) 0%, rgba(225,29,72,0.12) 44%, transparent 72%)',
                      }}
                    />
                    <RankCrest
                      rank="monarch"
                      animated
                      className="relative z-10 w-44 h-44"
                    />
                  </div>

                  <span className="px-3 py-0.5 rounded-full bg-amber-400/12 border border-amber-300/45 text-[9.5px] font-mono font-bold uppercase tracking-[0.18em] text-amber-200">
                    SUPREME SOVEREIGN APEX
                  </span>

                  <h3 className="font-display text-2xl font-black uppercase tracking-[0.16em] bg-gradient-to-r from-amber-100 via-amber-300 via-rose-200 to-rose-400 bg-clip-text text-transparent">
                    MONARCH
                  </h3>

                  <StaffRoleBadge role="owner" size="sm" />

                  <div className="w-16 h-px bg-gradient-to-r from-transparent via-amber-400/55 to-transparent" />

                  <p className="text-xs text-slate-200/90 leading-relaxed max-w-xs">
                    Supreme founder authority governing Sentinel appointments, global Hero Spotlights, broadcast announcements, and system architecture.
                  </p>

                  <button
                    type="button"
                    onClick={() => triggerRankCeremonyPreview('Monarch')}
                    className="mt-1 min-h-[36px] px-4 rounded-xl bg-amber-400/15 hover:bg-amber-400/26 border border-amber-300/45 text-xs font-bold text-amber-100 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Preview</span>
                  </button>
                </div>
              </div>

              {/* SENTINEL Obsidian-Teal & Royal-Amethyst Luxury Collector Card */}
              <div
                className="relative rounded-2xl bg-gradient-to-b from-[#0a1b1e] via-[#0c0a18] to-[#050508] border border-teal-400/55 px-5 py-6 flex flex-col items-center justify-between text-center overflow-hidden"
                style={{
                  boxShadow:
                    '0 24px 48px -18px rgba(0,0,0,0.98), 0 0 34px -10px rgba(20, 184, 166, 0.34), inset 0 1px 0 rgba(153, 246, 228, 0.24), inset 0 -1px 0 rgba(139, 92, 246, 0.22)',
                }}
              >
                <div className="rx-collector-texture opacity-75" />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 24%, rgba(45,212,191,0.22) 0%, rgba(139,92,246,0.14) 36%, transparent 72%)',
                  }}
                />
                {/* Drifting astral star-dust specks */}
                <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                  <span className="rx-star-twinkle absolute top-7 left-7 w-1.5 h-1.5 rounded-full bg-teal-200 shadow-[0_0_8px_#2DD4BF]" />
                  <span className="rx-gold-fleck absolute top-14 right-8 w-1 h-1 rounded-full bg-violet-300 shadow-[0_0_8px_#8B5CF6]" />
                  <span className="rx-star-twinkle absolute top-32 left-6 w-1 h-1 rounded-full bg-cyan-300/85 shadow-[0_0_6px_#22D3EE]" />
                  <span className="rx-gold-fleck absolute top-36 right-7 w-1.5 h-1.5 rounded-full bg-teal-100 shadow-[0_0_8px_#99F6E4]" />
                </div>
                <PlaqueCornerBrackets borderColor="rgba(45, 212, 191, 0.65)" />

                <div className="relative flex flex-col items-center space-y-2.5 w-full">
                  <div className="relative w-44 h-44 flex items-center justify-center overflow-visible">
                    <div
                      aria-hidden="true"
                      className="absolute -inset-5 rounded-full blur-xl pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(45,212,191,0.28) 0%, rgba(139,92,246,0.16) 46%, transparent 74%)',
                      }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute -inset-3 rounded-full pointer-events-none"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(153,246,228,0.18) 0%, rgba(139,92,246,0.12) 44%, transparent 72%)',
                      }}
                    />
                    <RankCrest
                      rank="sentinel"
                      animated
                      className="relative z-10 w-44 h-44"
                    />
                  </div>

                  <span className="px-3 py-0.5 rounded-full bg-teal-400/12 border border-teal-400/45 text-[9.5px] font-mono font-bold uppercase tracking-[0.18em] text-teal-100 inline-flex items-center gap-1">
                    <Shield className="w-2.5 h-2.5 text-teal-300" />
                    <span>SOVEREIGN GUARDIAN</span>
                  </span>

                  <h3 className="font-display text-2xl font-black uppercase tracking-[0.16em] bg-gradient-to-r from-teal-200 via-emerald-200 to-violet-300 bg-clip-text text-transparent">
                    SENTINEL
                  </h3>

                  <StaffRoleBadge role="admin" size="sm" />

                  <div className="w-16 h-px bg-gradient-to-r from-transparent via-teal-400/55 to-transparent" />

                  <p className="text-xs text-slate-200/90 leading-relaxed max-w-xs">
                    Appointed Sovereign Guardian entrusted with resolving link reports, curating stream templates, safeguarding community spaces, and maintaining vault fidelity.
                  </p>

                  <button
                    type="button"
                    onClick={() => triggerRankCeremonyPreview('Sentinel')}
                    className="mt-1 min-h-[36px] px-4 rounded-xl bg-teal-400/15 hover:bg-teal-400/26 border border-teal-300/45 text-xs font-bold text-teal-100 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Preview</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: HORIZONTAL 3D STACKED COVERFLOW COLLECTOR CAROUSEL (7 Astral Ranks Only) */}
          <div className="space-y-3" data-testid="astral-ranks-coverflow">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-200 flex items-center gap-2">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Quarterly Seasonal Astral Ranks</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {activeTierIndex + 1} / {SEASONAL_RANK_TIERS.length} Tiers
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Swipe or tap adjacent collector cards to inspect all 7 seasonal Astral Ranks. Seasonal XP resets each quarter while banking your peak rank trophy.
              </p>
            </div>

            {/* 3D Stacked Coverflow Deck Stage */}
            <div
              className="relative h-[438px] sm:h-[454px] w-full flex items-center justify-center overflow-hidden select-none touch-pan-y"
              onPointerDown={handleStagePointerDown}
              onPointerUp={handleStagePointerUp}
            >
              {SEASONAL_RANK_TIERS.map((tier, idx) => {
                const offset = idx - activeTierIndex;
                const absOffset = Math.abs(offset);
                const meta = RANK_SHOWCASE_META[tier.name];
                const bezel = getCrestMedallionBezel(tier.name);
                const isCenter = offset === 0;
                const isCurrent = seasonal.rank === tier.name;
                const isHidden = absOffset > 2;

                const translateXPercent = offset * 52;
                const translateY = absOffset === 0 ? 0 : absOffset === 1 ? 8 : 16;
                const scale = absOffset === 0 ? 1 : absOffset === 1 ? 0.88 : 0.76;
                const rotateY = offset === 0 ? 0 : offset < 0 ? 16 : -16;
                const opacity = isHidden ? 0 : absOffset === 0 ? 1 : absOffset === 1 ? 0.65 : 0.25;
                const zIndex = isHidden ? 0 : 30 - absOffset * 10;

                return (
                  <div
                    key={tier.name}
                    role={isCenter ? undefined : 'button'}
                    tabIndex={isCenter || isHidden ? -1 : 0}
                    aria-label={isCenter ? undefined : `Focus ${tier.name} rank card`}
                    aria-hidden={isHidden}
                    onClick={() => {
                      if (!isCenter && !isHidden) setActiveTierIndex(idx);
                    }}
                    onKeyDown={(e) => {
                      if (!isCenter && !isHidden && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        setActiveTierIndex(idx);
                      }
                    }}
                    className={`absolute w-[250px] sm:w-[270px] rounded-2xl border px-5 py-6 flex flex-col items-center text-center overflow-hidden transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isCenter ? 'cursor-default' : isHidden ? 'pointer-events-none' : 'cursor-pointer hover:opacity-85'
                    }`}
                    style={{
                      zIndex,
                      opacity,
                      background: `linear-gradient(180deg, ${meta.cardTopHex} 0%, ${meta.cardMidHex} 56%, #050508 100%)`,
                      borderColor: isCenter ? `${meta.accentHex}85` : `${meta.accentHex}42`,
                      transform: `perspective(1000px) translate3d(${translateXPercent}%, ${translateY}px, 0) scale(${scale}) rotateY(${rotateY}deg)`,
                      boxShadow: isCenter
                        ? `0 26px 52px -18px rgba(0,0,0,0.98), 0 0 38px -10px ${meta.accentHex}55, inset 0 1px 0 rgba(255,255,255,0.18)`
                        : '0 18px 34px -16px rgba(0,0,0,0.96)',
                    }}
                  >
                    <div className="rx-collector-texture opacity-70" />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: `radial-gradient(circle at 50% 22%, ${meta.accentHex}2e 0%, ${meta.secondaryHex}1a 40%, transparent 72%)`,
                      }}
                    />
                    <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                      <span
                        className="rx-star-twinkle absolute top-6 left-6 w-1 h-1 rounded-full"
                        style={{backgroundColor: meta.accentHex, boxShadow: `0 0 8px ${meta.accentHex}`}}
                      />
                      <span
                        className="rx-gold-fleck absolute top-14 right-6 w-1 h-1 rounded-full"
                        style={{backgroundColor: meta.secondaryHex, boxShadow: `0 0 8px ${meta.secondaryHex}`}}
                      />
                    </div>
                    <PlaqueCornerBrackets
                      borderColor={isCenter ? `${meta.accentHex}85` : `${meta.accentHex}42`}
                    />

                    <div className="relative flex flex-col items-center space-y-2.5 w-full">
                      {/* Large Unframed Emblem Over Luminous Backlit Radial Aura */}
                      <div className="relative w-40 h-40 flex items-center justify-center overflow-visible">
                        <div
                          aria-hidden="true"
                          className="absolute -inset-4 rounded-full blur-xl pointer-events-none"
                          style={{
                            background: `radial-gradient(circle, ${meta.accentHex}34 0%, ${meta.secondaryHex}1e 45%, transparent 74%)`,
                          }}
                        />
                        <div
                          aria-hidden="true"
                          className="absolute -inset-2 rounded-full pointer-events-none"
                          style={{
                            background: `radial-gradient(circle, ${bezel.spotlightColor} 0%, transparent 70%)`,
                          }}
                        />
                        <RankCrest
                          rank={tier.name}
                          animated={isCenter}
                          className="relative z-10 w-40 h-40"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <span
                          className="px-2.5 py-0.5 rounded-full border text-[9.5px] font-mono font-bold tracking-[0.15em] tabular-nums"
                          style={{
                            color: meta.accentHex,
                            borderColor: `${meta.accentHex}48`,
                            backgroundColor: `${meta.accentHex}14`,
                          }}
                        >
                          {meta.tagLabel}
                        </span>
                        {isCurrent && (
                          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider border border-emerald-300/60 bg-emerald-400/15 text-emerald-100">
                            Active
                          </span>
                        )}
                      </div>

                      <h3
                        className={`font-display text-xl sm:text-2xl font-black uppercase tracking-[0.16em] bg-gradient-to-r ${meta.titleGradient} bg-clip-text text-transparent`}
                      >
                        {tier.name}
                      </h3>

                      <div
                        className="text-[10.5px] font-semibold uppercase tracking-[0.16em]"
                        style={{color: `${meta.accentHex}cc`}}
                      >
                        {meta.materialTitle}
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed line-clamp-3 min-h-[3.25rem]">
                        {meta.subtitle}
                      </p>

                      <button
                        type="button"
                        disabled={!isCenter}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isCenter) triggerRankCeremonyPreview(tier.name);
                        }}
                        className="mt-0.5 min-h-[36px] px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:pointer-events-none"
                        style={{
                          backgroundColor: `${meta.accentHex}1a`,
                          borderColor: `${meta.accentHex}55`,
                          color: meta.accentHex,
                        }}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Preview</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Left / Right Coverflow Stepper Controls */}
              <button
                type="button"
                aria-label="Previous Astral Rank"
                disabled={activeTierIndex === 0}
                onClick={() => setActiveTierIndex((prev) => Math.max(0, prev - 1))}
                className="absolute left-1 sm:left-2 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-full bg-black/80 hover:bg-black border border-white/15 text-slate-200 hover:text-white flex items-center justify-center backdrop-blur-md transition disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next Astral Rank"
                disabled={activeTierIndex === SEASONAL_RANK_TIERS.length - 1}
                onClick={() =>
                  setActiveTierIndex((prev) => Math.min(SEASONAL_RANK_TIERS.length - 1, prev + 1))
                }
                className="absolute right-1 sm:right-2 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-full bg-black/80 hover:bg-black border border-white/15 text-slate-200 hover:text-white flex items-center justify-center backdrop-blur-md transition disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Pagination Dots */}
            <div className="flex flex-col items-center gap-2 pt-0.5">
              <div className="flex items-center justify-center gap-2">
                {SEASONAL_RANK_TIERS.map((tier, idx) => {
                  const meta = RANK_SHOWCASE_META[tier.name];
                  const active = idx === activeTierIndex;
                  return (
                    <button
                      key={tier.name}
                      type="button"
                      aria-label={`Select ${tier.name} (${meta.tagLabel})`}
                      aria-pressed={active}
                      onClick={() => setActiveTierIndex(idx)}
                      className="h-2 rounded-full transition-all duration-300 cursor-pointer"
                      style={{
                        width: active ? '22px' : '8px',
                        backgroundColor: active ? meta.accentHex : 'rgba(255,255,255,0.22)',
                        boxShadow: active ? `0 0 10px ${meta.accentHex}88` : 'none',
                      }}
                    />
                  );
                })}
              </div>
              <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-400">
                Tier {activeMeta.numeral} • {activeTier.name}
              </div>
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
