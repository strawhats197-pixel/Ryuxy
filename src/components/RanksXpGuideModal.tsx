import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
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
import {AstralRankPill} from './AstralRankBadge';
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
  tagLabel: string;
}

const RANK_SHOWCASE_META: Record<SeasonalRankName, RankShowcaseMeta> = {
  Spark: {
    numeral: 'I',
    materialTitle: 'Platinum Starlight',
    subtitle: 'Initiate astral glimmer forged in smoked quartz and silver-rose starlight.',
    tierClass: 'rx-tier-spark',
    titleGradient: 'from-slate-100 via-slate-200 to-rose-200',
    accentHex: '#E2E8F0',
    secondaryHex: '#94A3B8',
    tagLabel: 'TIER I • 0 XP',
  },
  Ember: {
    numeral: 'II',
    materialTitle: 'Molten Bronze',
    subtitle: 'Smoldering bronze-amber core radiating steady rising ember warmth.',
    tierClass: 'rx-tier-ember',
    titleGradient: 'from-amber-100 via-orange-300 to-amber-500',
    accentHex: '#F59E0B',
    secondaryHex: '#D97706',
    tagLabel: 'TIER II • 1,000 XP',
  },
  Flame: {
    numeral: 'III',
    materialTitle: 'Solar Copper',
    subtitle: 'Burnished copper-gold alloy swept by diagonal solar heat waves.',
    tierClass: 'rx-tier-flame',
    titleGradient: 'from-amber-100 via-orange-400 to-yellow-300',
    accentHex: '#F97316',
    secondaryHex: '#FBBF24',
    tagLabel: 'TIER III • 2,500 XP',
  },
  Nova: {
    numeral: 'IV',
    materialTitle: 'Crimson-Rose Supernova',
    subtitle: 'Detonating crimson-rose stellar core cut by razor starlight glints.',
    tierClass: 'rx-tier-nova',
    titleGradient: 'from-rose-100 via-rose-400 to-amber-200',
    accentHex: '#FB7185',
    secondaryHex: '#E11D48',
    tagLabel: 'TIER IV • 4,800 XP',
  },
  Eclipse: {
    numeral: 'V',
    materialTitle: 'Ultraviolet Nebula',
    subtitle: 'Obsidian lunar umbra ringed by an endlessly orbiting ultraviolet corona.',
    tierClass: 'rx-tier-eclipse',
    titleGradient: 'from-violet-100 via-purple-300 to-indigo-400',
    accentHex: '#A78BFA',
    secondaryHex: '#6366F1',
    tagLabel: 'TIER V • 7,800 XP',
  },
  Celestial: {
    numeral: 'VI',
    materialTitle: 'Cosmic Sapphire',
    subtitle: 'Diamond-sapphire crystal prism shimmering beneath living ice-blue starlight.',
    tierClass: 'rx-tier-celestial',
    titleGradient: 'from-sky-100 via-cyan-300 to-blue-400',
    accentHex: '#38BDF8',
    secondaryHex: '#0284C7',
    tagLabel: 'TIER VI • 11,200 XP',
  },
  Transcendent: {
    numeral: 'VII',
    materialTitle: 'Champagne Gold & Sapphire Aurora',
    subtitle: 'Divine champagne-gold & sapphire-aurora collector crest reserved for quarterly legends.',
    tierClass: 'rx-tier-transcendent',
    titleGradient: 'from-slate-50 via-amber-200 via-yellow-200 to-sky-300',
    accentHex: '#FBBF24',
    secondaryHex: '#38BDF8',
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
  const [coverflowMounted, setCoverflowMounted] = useState(false);
  const dragStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setCoverflowMounted(false);
      return;
    }
    setActiveTierIndex(currentRankIndex);
    let rafId = 0;
    rafId = requestAnimationFrame(() => {
      setCoverflowMounted(true);
    });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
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
      className="fixed inset-0 z-[100] bg-[#05060a] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Astral Ranks, Sovereign Roles and XP Archive"
    >
      {/* Full-Width Sticky Page Header */}
      <header
        className="sticky top-0 z-20 shrink-0 border-b border-white/10 bg-[#05060a]/96 px-4 sm:px-6 pb-3.5"
        style={{
          paddingTop: 'max(env(safe-area-inset-top, 0px), 1rem)',
          backgroundImage:
            'radial-gradient(circle at 85% 0%, rgba(250, 204, 21, 0.08), transparent 55%)',
        }}
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Profile"
            className="min-h-[40px] px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Profile</span>
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl hidden sm:flex items-center justify-center shrink-0 border border-amber-400/35"
              style={{
                background: 'linear-gradient(145deg, #131018 0%, #1c160b 100%)',
                boxShadow:
                  'inset 0 1px 0 rgba(254, 240, 138, 0.28), 0 0 14px -4px rgba(250, 204, 21, 0.4)',
              }}
            >
              <Award className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0 text-right sm:text-left">
              <h1 className="font-display text-sm sm:text-base font-bold text-white tracking-tight truncate">
                Astral Ranks, Sovereign Roles &amp; XP Archive
              </h1>
              <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                Collector tier hierarchy, staff insignia &amp; endless level progression
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Full-Screen Hardware-Composited Scrollable Body */}
      <div
        className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5"
        style={{paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 2.5rem)'}}
      >
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Current Standing Summary — Compact 3-Column Glass Telemetry Strip */}
          <div
            className="rounded-2xl border border-white/12 border-t-white/25 grid grid-cols-3 divide-x divide-white/10 overflow-hidden"
            style={{
              background: 'linear-gradient(145deg, #0D111E 0%, #14192B 52%, #090C15 100%)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)',
            }}
          >
            <div className="px-2.5 sm:px-4 py-2.5 sm:py-3 flex flex-col justify-between gap-1 min-w-0">
              <div className="text-[10px] sm:text-[11px] text-slate-400 flex items-center gap-1 truncate">
                <Sparkles className="w-3 h-3 text-[var(--rx-accent-bright)] shrink-0" />
                <span className="truncate">Active Rank</span>
              </div>
              <div className="truncate">
                <AstralRankPill rank={seasonal.rank} color={seasonal.color} size="sm" />
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 tabular-nums truncate">
                {effectiveRankXp.toLocaleString()} Seasonal XP
              </div>
            </div>

            <div className="px-2.5 sm:px-4 py-2.5 sm:py-3 flex flex-col justify-between gap-1 min-w-0">
              <div className="flex items-center justify-between gap-1 min-w-0">
                <div className="text-[10px] sm:text-[11px] text-slate-400 flex items-center gap-1 truncate">
                  <Star className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="truncate">Lifetime</span>
                </div>
                <button
                  type="button"
                  onClick={() => triggerLevelMilestonePreview(30)}
                  className="px-1.5 py-0.5 rounded-md bg-amber-400/12 hover:bg-amber-400/22 border border-amber-300/35 text-[9px] sm:text-[10px] font-bold text-amber-200 inline-flex items-center gap-0.5 shrink-0 transition-colors cursor-pointer"
                >
                  <Play className="w-2 h-2 fill-current" />
                  <span>Lv.30</span>
                </button>
              </div>
              <div className="font-display text-sm sm:text-lg font-extrabold text-white tabular-nums leading-none truncate">
                Level {lifetime.level}
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono text-slate-400 tabular-nums truncate">
                {(xpStats?.lifetimeXP ?? 0).toLocaleString()} / {lifetime.nextLevelXp.toLocaleString()}
              </div>
            </div>

            <div className="px-2.5 sm:px-4 py-2.5 sm:py-3 flex flex-col justify-between gap-1 min-w-0">
              <div className="text-[10px] sm:text-[11px] text-slate-400 flex items-center gap-1 truncate">
                <Flame className="w-3 h-3 text-orange-400 shrink-0" />
                <span className="truncate">Daily Streak</span>
              </div>
              <div className="font-display text-sm sm:text-lg font-extrabold text-orange-300 tabular-nums leading-none truncate">
                {xpStats?.dailyStreak ?? 0} days
              </div>
              <div className="text-[10px] sm:text-[11px] text-slate-400 tabular-nums truncate">
                Day {nextStreak.nextMilestoneDay}: +{nextStreak.nextMilestoneXp.toLocaleString()} XP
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* MONARCH Jet-Obsidian Plaque */}
              <div
                className="relative rounded-2xl border border-amber-400/45 border-t-amber-200/55 px-4 sm:px-5 py-5 flex flex-col items-center justify-between text-center overflow-hidden"
                style={{
                  background: 'linear-gradient(145deg, #0D111E 0%, #14192B 52%, #090C15 100%)',
                }}
              >
                <div className="rx-collector-texture opacity-45" />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(ellipse 80% 56% at 50% 24%, rgba(251,191,36,0.14) 0%, rgba(225,29,72,0.08) 44%, transparent 76%)',
                  }}
                />
                {/* Faint Engraved Celestial Radial Grid behind Crest */}
                <svg
                  viewBox="0 0 200 200"
                  fill="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-[176px] h-[176px] opacity-[0.15]"
                >
                  <circle cx="100" cy="100" r="82" stroke="#FBBF24" strokeWidth="0.8" strokeDasharray="4 6" />
                  <circle cx="100" cy="100" r="62" stroke="rgba(255,255,255,0.65)" strokeWidth="0.65" />
                  <circle cx="100" cy="100" r="40" stroke="#FB7185" strokeWidth="0.6" strokeDasharray="2 5" />
                  <line x1="12" y1="100" x2="188" y2="100" stroke="rgba(255,255,255,0.4)" strokeWidth="0.5" />
                  <line x1="100" y1="12" x2="100" y2="188" stroke="rgba(255,255,255,0.4)" strokeWidth="0.5" />
                </svg>
                <PlaqueCornerBrackets borderColor="rgba(251, 191, 36, 0.52)" />

                <div className="relative flex flex-col items-center space-y-2.5 w-full">
                  <div className="relative py-2 flex items-center justify-center shrink-0">
                    <RankCrest
                      rank="monarch"
                      animated
                      showRadialGlow
                      className="relative z-10 w-[132px] h-[132px]"
                    />
                  </div>

                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400/14 border border-amber-300/50 text-[9.5px] font-mono font-bold uppercase tracking-[0.14em] text-amber-100 whitespace-nowrap">
                    TIER S+ • APPOINTED SOVEREIGN
                  </span>

                  <h3 className="font-display text-xl sm:text-2xl font-black uppercase tracking-[0.16em] bg-gradient-to-r from-amber-100 via-amber-300 via-rose-200 to-rose-400 bg-clip-text text-transparent">
                    MONARCH
                  </h3>

                  <div className="w-14 h-px bg-gradient-to-r from-transparent via-amber-400/55 to-transparent" />

                  <p className="text-xs text-slate-200/90 leading-relaxed max-w-xs line-clamp-3">
                    Supreme founder authority governing Sentinel appointments, global Hero Spotlights, broadcast announcements, and system architecture.
                  </p>

                  <div className="pt-1 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => triggerRankCeremonyPreview('Monarch')}
                      className="min-h-[38px] px-4 rounded-xl bg-amber-400/12 hover:bg-amber-400/24 border border-amber-300/45 text-xs font-bold text-amber-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Preview</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* SENTINEL Jet-Obsidian Plaque */}
              <div
                className="relative rounded-2xl border border-teal-400/45 border-t-teal-200/55 px-4 sm:px-5 py-5 flex flex-col items-center justify-between text-center overflow-hidden"
                style={{
                  background: 'linear-gradient(145deg, #0D111E 0%, #14192B 52%, #090C15 100%)',
                }}
              >
                <div className="rx-collector-texture opacity-45" />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(ellipse 80% 56% at 50% 24%, rgba(20,184,166,0.14) 0%, rgba(139,92,246,0.08) 44%, transparent 76%)',
                  }}
                />
                {/* Faint Engraved Celestial Radial Grid behind Crest */}
                <svg
                  viewBox="0 0 200 200"
                  fill="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-[176px] h-[176px] opacity-[0.15]"
                >
                  <circle cx="100" cy="100" r="82" stroke="#2DD4BF" strokeWidth="0.8" strokeDasharray="4 6" />
                  <circle cx="100" cy="100" r="62" stroke="rgba(255,255,255,0.65)" strokeWidth="0.65" />
                  <circle cx="100" cy="100" r="40" stroke="#A78BFA" strokeWidth="0.6" strokeDasharray="2 5" />
                  <line x1="12" y1="100" x2="188" y2="100" stroke="rgba(255,255,255,0.4)" strokeWidth="0.5" />
                  <line x1="100" y1="12" x2="100" y2="188" stroke="rgba(255,255,255,0.4)" strokeWidth="0.5" />
                </svg>
                <PlaqueCornerBrackets borderColor="rgba(45, 212, 191, 0.52)" />

                <div className="relative flex flex-col items-center space-y-2.5 w-full">
                  <div className="relative py-2 flex items-center justify-center shrink-0">
                    <RankCrest
                      rank="sentinel"
                      animated
                      showRadialGlow
                      className="relative z-10 w-[132px] h-[132px]"
                    />
                  </div>

                  <span className="px-2.5 py-0.5 rounded-full bg-teal-400/14 border border-teal-300/50 text-[9.5px] font-mono font-bold uppercase tracking-[0.14em] text-teal-100 inline-flex items-center gap-1 whitespace-nowrap">
                    <Shield className="w-2.5 h-2.5 text-teal-300 shrink-0" />
                    <span>TIER S+ • APPOINTED SOVEREIGN</span>
                  </span>

                  <h3 className="font-display text-xl sm:text-2xl font-black uppercase tracking-[0.16em] bg-gradient-to-r from-teal-200 via-emerald-200 to-violet-300 bg-clip-text text-transparent">
                    SENTINEL
                  </h3>

                  <div className="w-14 h-px bg-gradient-to-r from-transparent via-teal-400/55 to-transparent" />

                  <p className="text-xs text-slate-200/90 leading-relaxed max-w-xs line-clamp-3">
                    Guardian entrusted with resolving link reports, curating stream templates, safeguarding community spaces, and maintaining vault fidelity.
                  </p>

                  <div className="pt-1 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => triggerRankCeremonyPreview('Sentinel')}
                      className="min-h-[38px] px-4 rounded-xl bg-teal-400/12 hover:bg-teal-400/24 border border-teal-300/45 text-xs font-bold text-teal-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Preview</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: 60FPS GPU COLLECTOR CAROUSEL (7 Astral Ranks Only) */}
          <div className="space-y-3" data-testid="astral-ranks-coverflow">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-200 flex items-center gap-2">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  <span>Quarterly Seasonal Astral Ranks</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {activeTierIndex + 1} / {SEASONAL_RANK_TIERS.length} Tiers
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Swipe or tap adjacent collector cards to inspect all 7 seasonal Astral Ranks. Seasonal XP resets each quarter while banking your peak rank trophy.
              </p>
            </div>

            {/* 60fps GPU-Composited Coverflow Deck Stage (Deferred 1 rAF on mount) */}
            <div
              className="relative h-[406px] sm:h-[416px] w-full flex items-center justify-center overflow-hidden select-none touch-pan-y"
              onPointerDown={handleStagePointerDown}
              onPointerUp={handleStagePointerUp}
            >
              {coverflowMounted &&
                SEASONAL_RANK_TIERS.map((tier, idx) => {
                  const offset = idx - activeTierIndex;
                  const absOffset = Math.abs(offset);
                  const meta = RANK_SHOWCASE_META[tier.name];
                  const isCenter = offset === 0;
                  const isAdjacent = absOffset === 1;
                  const isCurrent = seasonal.rank === tier.name;
                  const isHidden = absOffset > 1;

                  const translateXPercent = offset * 88;
                  const translateY = isCenter ? 0 : 10;
                  const scale = isCenter ? 1 : isAdjacent ? 0.86 : 0.74;
                  const zIndex = isCenter ? 30 : isAdjacent ? 20 : 10;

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
                      className={`absolute w-[262px] sm:w-[274px] rounded-2xl border px-4 py-4 flex flex-col items-center text-center overflow-hidden transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isCenter
                          ? 'opacity-100 cursor-default'
                          : isAdjacent
                          ? 'opacity-45 hover:opacity-65 cursor-pointer'
                          : 'opacity-0 pointer-events-none'
                      }`}
                      style={{
                        zIndex,
                        willChange: 'transform, opacity',
                        background: 'linear-gradient(145deg, #0D111E 0%, #14192B 52%, #090C15 100%)',
                        borderColor: isCenter ? `${meta.accentHex}70` : `${meta.accentHex}2e`,
                        borderTopColor: isCenter ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.14)',
                        transform: `translate3d(${translateXPercent}%, ${translateY}px, 0) scale(${scale})`,
                      }}
                    >
                      {/* Faint Engraved Celestial Radial Grid behind Crest */}
                      <svg
                        viewBox="0 0 200 200"
                        fill="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 w-[168px] h-[168px] opacity-[0.14]"
                      >
                        <circle cx="100" cy="100" r="80" stroke={meta.accentHex} strokeWidth="0.8" strokeDasharray="4 6" />
                        <circle cx="100" cy="100" r="58" stroke="rgba(255,255,255,0.6)" strokeWidth="0.6" />
                        <circle cx="100" cy="100" r="36" stroke={meta.secondaryHex} strokeWidth="0.55" strokeDasharray="2 5" />
                        <line x1="14" y1="100" x2="186" y2="100" stroke="rgba(255,255,255,0.38)" strokeWidth="0.5" />
                        <line x1="100" y1="14" x2="100" y2="186" stroke="rgba(255,255,255,0.38)" strokeWidth="0.5" />
                      </svg>
                      <PlaqueCornerBrackets
                        borderColor={isCenter ? `${meta.accentHex}68` : `${meta.accentHex}30`}
                      />

                      <div className="relative flex flex-col items-center space-y-2 w-full">
                        {/* 132px transparent borderless crest floating directly over obsidian plaque & celestial grid */}
                        <div className="relative py-2 flex items-center justify-center shrink-0">
                          <RankCrest
                            rank={tier.name}
                            animated={isCenter}
                            showRadialGlow={isCenter}
                            className="relative z-10 w-[132px] h-[132px]"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <span
                            className="px-2.5 py-0.5 rounded-full border text-[9.5px] font-mono font-bold tracking-[0.14em] tabular-nums whitespace-nowrap"
                            style={{
                              color: meta.accentHex,
                              borderColor: `${meta.accentHex}48`,
                              backgroundColor: `${meta.accentHex}14`,
                            }}
                          >
                            {meta.tagLabel}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider border border-sky-300/60 bg-sky-400/15 text-sky-100 whitespace-nowrap">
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
                          className="text-[10.5px] font-semibold uppercase tracking-[0.14em] truncate max-w-full"
                          style={{color: `${meta.accentHex}cc`}}
                        >
                          {meta.materialTitle}
                        </div>

                        <p className="text-xs text-slate-300 leading-snug line-clamp-3 min-h-[2.75rem]">
                          {meta.subtitle}
                        </p>

                        <button
                          type="button"
                          disabled={!isCenter}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isCenter) triggerRankCeremonyPreview(tier.name);
                          }}
                          className="mt-0.5 min-h-[38px] px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-opacity cursor-pointer disabled:pointer-events-none"
                          style={{
                            backgroundColor: `${meta.accentHex}16`,
                            borderColor: `${meta.accentHex}52`,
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
                className="absolute left-1 sm:left-2 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-full bg-[#0a0c14]/95 hover:bg-[#101422] border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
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
                className="absolute right-1 sm:right-2 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-full bg-[#0a0c14]/95 hover:bg-[#101422] border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors disabled:opacity-25 disabled:pointer-events-none cursor-pointer"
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
                      className="h-2 rounded-full transition-[width,background-color] duration-300 cursor-pointer"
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
            <div className="rounded-2xl border border-white/10 bg-[#080a11] divide-y divide-white/8 overflow-hidden">
              {XP_EARN_RULES.map((rule) => (
                <div
                  key={rule.label}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="text-slate-200">{rule.label}</span>
                  <span className="font-mono font-bold text-[var(--rx-accent-text)] shrink-0 tabular-nums">
                    {rule.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 4: ENDLESS LEVEL CURVE */}
          <div className="space-y-2.5 pb-2">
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
                    className={`rounded-xl p-2.5 border text-center tabular-nums ${
                      isCurrent
                        ? 'bg-amber-400/15 border-amber-400/60 shadow-[0_0_16px_-4px_rgba(250,204,21,0.45)]'
                        : 'bg-[#0a0d16] border-white/10'
                    }`}
                  >
                    <div className="text-xs font-bold text-white">Lv {lv}</div>
                    <div className="text-[10px] font-mono text-[var(--rx-accent-text)]">
                      {totalXp.toLocaleString()} XP
                    </div>
                    {step > 0 && <div className="text-[10px] text-slate-400">+{step} step</div>}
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
