import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {CeremonyRankTarget, useVault} from '../context/VaultContext';
import {isOwnerAuthUser} from '../lib/firebase';
import {
  computeEffectiveSeasonalRank,
  computeLifetimeLevel,
  getNextStreakMilestone,
  LIFETIME_LEVEL_STEPS_1_TO_15,
  LIFETIME_LEVEL_THRESHOLDS,
  resolveEffectiveSeasonalRankXp,
} from '../services/appMeta';
import {RankCrestKey} from '../services/crestEmblems';
import {StaffRole, XpStats} from '../types/anime';
import {AstralRankPill, LuxuryFrameKey, StaffRoleBadge} from './AstralRankBadge';
import {CollectorAvatarMedallion} from './CollectorAvatarMedallion';
import {NavPerimeterEnergyWave, resolveUserWaveCoatKey} from './NavEnergyWave';
import {RankCrest} from './RankCrest';

interface RanksXpGuideModalProps {
  open: boolean;
  onClose: () => void;
  xpStats?: XpStats;
}

const XP_EARN_RULES = [
  {
    label: 'Episode Watched',
    detail: 'Anime & Cinema series episodes',
    value: '+15 XP / ep',
  },
  {
    label: 'Chapter Read',
    detail: 'Manga, Manhwa & Manhua chapters',
    value: '+20 XP / ch',
  },
  {
    label: 'Series Completion Bonus',
    detail: 'Awarded once per completed series',
    value: '+100 XP',
  },
  {
    label: 'Movie Completion Bonus',
    detail: 'Awarded once per completed film',
    value: '+40 XP',
  },
  {
    label: 'Community Link Approved',
    detail: 'Verified watch or read source',
    value: '+150 XP',
  },
  {
    label: 'Daily Trivia Arena',
    detail: 'Correct daily anime & manga trivia',
    value: 'Up to 50 XP / day',
  },
  {
    label: '5-Day Streak Milestone Bonus',
    detail: 'Scales every 5 consecutive active days',
    value: 'Up to 450 XP',
  },
];

interface RankTierEntry {
  name: CeremonyRankTarget;
  crestKey: RankCrestKey;
  coatKey: LuxuryFrameKey;
  kind: 'astral' | 'sovereign';
  staffRole?: StaffRole;
  sovereignSubtitle?: string;
  tierLabel: string;
  numeral: string;
  minXp: number;
  requirementLabel: string;
  materialTitle: string;
  lore: string;
  titleGradient: string;
  accentHex: string;
  secondaryHex: string;
  barGradient: string;
}

const SOVEREIGN_TIERS: RankTierEntry[] = [
  {
    name: 'Monarch',
    crestKey: 'monarch',
    coatKey: 'monarch',
    kind: 'sovereign',
    staffRole: 'monarch',
    sovereignSubtitle: 'SUPREME ARCHITECT',
    tierLabel: 'TIER S+ • APPOINTED SOVEREIGN',
    numeral: 'S+',
    minXp: 0,
    requirementLabel: 'Founder Sovereign',
    materialTitle: '24K Imperial Gold & Crimson',
    lore: 'Supreme founder authority governing Sentinel appointments, global spotlights, vault integrity, and the Imperial Monarch collector crest.',
    titleGradient: 'from-amber-100 via-amber-300 to-rose-400',
    accentHex: '#FBBF24',
    secondaryHex: '#E11D48',
    barGradient: 'linear-gradient(90deg, #E11D48 0%, #FBBF24 62%, #FEF08A 100%)',
  },
  {
    name: 'Sentinel',
    crestKey: 'sentinel',
    coatKey: 'sentinel',
    kind: 'sovereign',
    staffRole: 'sentinel',
    sovereignSubtitle: 'SOVEREIGN GUARDIAN',
    tierLabel: 'TIER S+ • APPOINTED SOVEREIGN',
    numeral: 'S+',
    minXp: 0,
    requirementLabel: 'Appointed Guardian',
    materialTitle: 'Brushed Platinum, Teal & Amethyst',
    lore: 'Trusted Sovereign Guardian empowered to verify community watch/read links, curate templates, resolve reports, and wield the Platinum-Teal Sentinel crest.',
    titleGradient: 'from-teal-100 via-cyan-200 to-violet-300',
    accentHex: '#2DD4BF',
    secondaryHex: '#8B5CF6',
    barGradient: 'linear-gradient(90deg, #8B5CF6 0%, #38BDF8 58%, #99F6E4 100%)',
  },
];

const ASTRAL_TIERS: RankTierEntry[] = [
  {
    name: 'Spark',
    crestKey: 'spark',
    coatKey: 'spark',
    kind: 'astral',
    tierLabel: 'TIER I • SEASONAL RANK',
    numeral: 'I',
    minXp: 0,
    requirementLabel: '0 XP',
    materialTitle: 'Platinum Starlight',
    lore: 'Initiate astral glimmer forged in smoked quartz and silver-rose starlight.',
    titleGradient: 'from-slate-100 via-slate-200 to-rose-200',
    accentHex: '#E2E8F0',
    secondaryHex: '#FB7185',
    barGradient: 'linear-gradient(90deg, #FB7185 0%, #FDE68A 52%, #E2E8F0 100%)',
  },
  {
    name: 'Ember',
    crestKey: 'ember',
    coatKey: 'ember',
    kind: 'astral',
    tierLabel: 'TIER II • SEASONAL RANK',
    numeral: 'II',
    minXp: 1000,
    requirementLabel: '1,000 XP',
    materialTitle: 'Molten Bronze',
    lore: 'Smoldering bronze-amber core radiating steady rising ember warmth.',
    titleGradient: 'from-amber-100 via-orange-300 to-amber-500',
    accentHex: '#F59E0B',
    secondaryHex: '#EA580C',
    barGradient: 'linear-gradient(90deg, #B45309 0%, #F59E0B 56%, #FEF3C7 100%)',
  },
  {
    name: 'Flame',
    crestKey: 'flame',
    coatKey: 'flame',
    kind: 'astral',
    tierLabel: 'TIER III • SEASONAL RANK',
    numeral: 'III',
    minXp: 2500,
    requirementLabel: '2,500 XP',
    materialTitle: 'Solar Copper',
    lore: 'Burnished copper-gold alloy swept by diagonal solar heat waves.',
    titleGradient: 'from-amber-100 via-orange-400 to-yellow-300',
    accentHex: '#F97316',
    secondaryHex: '#FBBF24',
    barGradient: 'linear-gradient(90deg, #EA580C 0%, #F97316 56%, #FDE047 100%)',
  },
  {
    name: 'Nova',
    crestKey: 'nova',
    coatKey: 'nova',
    kind: 'astral',
    tierLabel: 'TIER IV • SEASONAL RANK',
    numeral: 'IV',
    minXp: 4800,
    requirementLabel: '4,800 XP',
    materialTitle: 'Crimson-Rose Supernova',
    lore: 'Detonating crimson-rose stellar core cut by razor starlight glints.',
    titleGradient: 'from-rose-100 via-rose-400 to-amber-200',
    accentHex: '#FB7185',
    secondaryHex: '#E11D48',
    barGradient: 'linear-gradient(90deg, #E11D48 0%, #FB7185 58%, #FFE4E6 100%)',
  },
  {
    name: 'Eclipse',
    crestKey: 'eclipse',
    coatKey: 'eclipse',
    kind: 'astral',
    tierLabel: 'TIER V • SEASONAL RANK',
    numeral: 'V',
    minXp: 7800,
    requirementLabel: '7,800 XP',
    materialTitle: 'Ultraviolet Nebula',
    lore: 'Obsidian lunar umbra ringed by an endlessly orbiting ultraviolet corona.',
    titleGradient: 'from-violet-100 via-purple-300 to-indigo-400',
    accentHex: '#A78BFA',
    secondaryHex: '#6366F1',
    barGradient: 'linear-gradient(90deg, #6366F1 0%, #A855F7 58%, #F3E8FF 100%)',
  },
  {
    name: 'Celestial',
    crestKey: 'celestial',
    coatKey: 'celestial',
    kind: 'astral',
    tierLabel: 'TIER VI • SEASONAL RANK',
    numeral: 'VI',
    minXp: 11200,
    requirementLabel: '11,200 XP',
    materialTitle: 'Cosmic Sapphire',
    lore: 'Diamond-sapphire crystal prism shimmering beneath living ice-blue starlight.',
    titleGradient: 'from-sky-100 via-cyan-300 to-blue-400',
    accentHex: '#38BDF8',
    secondaryHex: '#0284C7',
    barGradient: 'linear-gradient(90deg, #2563EB 0%, #60A5FA 56%, #E0F2FE 100%)',
  },
  {
    name: 'Transcendent',
    crestKey: 'transcendent',
    coatKey: 'transcendent',
    kind: 'astral',
    tierLabel: 'TIER VII • SEASONAL RANK',
    numeral: 'VII',
    minXp: 15000,
    requirementLabel: '15,000+ XP',
    materialTitle: 'Champagne Gold & Sapphire Aurora',
    lore: 'Divine champagne-gold and sapphire-aurora collector crest reserved for quarterly legends.',
    titleGradient: 'from-slate-50 via-amber-200 to-sky-300',
    accentHex: '#FBBF24',
    secondaryHex: '#38BDF8',
    barGradient: 'linear-gradient(90deg, #34D399 0%, #FBBF24 58%, #FEF08A 100%)',
  },
];

/** Stylized HUD Corner Brackets (┌ ┐ └ ┘) for Governance Plaques & Active Rank Cards */
const HudCornerBrackets: React.FC<{color: string; size?: number}> = ({
  color,
  size = 14,
}) => (
  <>
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-2.5 left-2.5"
      style={{
        width: size,
        height: size,
        borderTop: `2px solid ${color}`,
        borderLeft: `2px solid ${color}`,
        borderTopLeftRadius: 3,
      }}
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-2.5 right-2.5"
      style={{
        width: size,
        height: size,
        borderTop: `2px solid ${color}`,
        borderRight: `2px solid ${color}`,
        borderTopRightRadius: 3,
      }}
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-2.5 left-2.5"
      style={{
        width: size,
        height: size,
        borderBottom: `2px solid ${color}`,
        borderLeft: `2px solid ${color}`,
        borderBottomLeftRadius: 3,
      }}
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-2.5 right-2.5"
      style={{
        width: size,
        height: size,
        borderBottom: `2px solid ${color}`,
        borderRight: `2px solid ${color}`,
        borderBottomRightRadius: 3,
      }}
    />
  </>
);

export const RanksXpGuideModal: React.FC<RanksXpGuideModalProps> = ({
  open,
  onClose,
  xpStats: propXpStats,
}) => {
  const {
    user,
    xpStats: liveXpStats,
    currentUserProfile,
    activeAvatarUrl,
    userRole,
    isOwner,
    isAdmin,
    preferences,
    sentinelUids,
    staffSettings,
    triggerRankCeremonyPreview,
    triggerLevelMilestonePreview,
    triggerSeasonResetPreview,
  } = useVault();

  // Merge live VaultContext XP stats with optional prop so signed-in users ALWAYS see their real stats
  const syncedXpStats: XpStats = useMemo(() => {
    const live = liveXpStats;
    const prop = propXpStats;
    if (!prop) return live;
    return {
      lifetimeXP: Math.max(live?.lifetimeXP ?? 0, prop?.lifetimeXP ?? 0),
      seasonalXP: Math.max(live?.seasonalXP ?? 0, prop?.seasonalXP ?? 0),
      activeSeasonKey: live?.activeSeasonKey || prop?.activeSeasonKey || '',
      dailyStreak: Math.max(live?.dailyStreak ?? 0, prop?.dailyStreak ?? 0),
      lastActiveDate: live?.lastActiveDate || prop?.lastActiveDate || '',
      pastSeasonTrophies:
        live?.pastSeasonTrophies && live.pastSeasonTrophies.length > 0
          ? live.pastSeasonTrophies
          : prop?.pastSeasonTrophies || [],
    };
  }, [liveXpStats, propXpStats]);

  const effectiveRankXp = resolveEffectiveSeasonalRankXp(syncedXpStats);
  const seasonal = computeEffectiveSeasonalRank(syncedXpStats);
  const lifetime = computeLifetimeLevel(syncedXpStats?.lifetimeXP ?? 0);
  const nextStreak = getNextStreakMilestone(syncedXpStats?.dailyStreak ?? 0);

  const isMonarchAccount =
    isOwner ||
    userRole === 'owner' ||
    userRole === 'monarch' ||
    (user ? isOwnerAuthUser(user, null) : false);
  const isSentinelAccount =
    !isMonarchAccount &&
    (isAdmin ||
      userRole === 'admin' ||
      userRole === 'sentinel' ||
      Boolean(user?.uid && sentinelUids.includes(user.uid)));

  const activeTier: RankTierEntry = isMonarchAccount
    ? SOVEREIGN_TIERS[0]
    : isSentinelAccount
    ? SOVEREIGN_TIERS[1]
    : ASTRAL_TIERS.find((t) => t.name === seasonal.rank) ?? ASTRAL_TIERS[0];

  const userSeasonalIndex = useMemo(() => {
    const idx = ASTRAL_TIERS.findIndex((t) => t.name === seasonal.rank);
    return idx >= 0 ? idx : 0;
  }, [seasonal.rank]);

  const [carouselIndex, setCarouselIndex] = useState<number>(userSeasonalIndex);
  const [previewTier, setPreviewTier] = useState<RankTierEntry | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setCarouselIndex(userSeasonalIndex);
      setPreviewTier(null);
    }
  }, [open, userSeasonalIndex]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewTier) {
          setPreviewTier(null);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowLeft') {
        setCarouselIndex((i) => (i - 1 + ASTRAL_TIERS.length) % ASTRAL_TIERS.length);
      } else if (e.key === 'ArrowRight') {
        setCarouselIndex((i) => (i + 1) % ASTRAL_TIERS.length);
      }
    };
    const onShareCard = () => onClose();
    window.addEventListener('keydown', onKey);
    window.addEventListener('ryuxy:trigger-rank-card', onShareCard);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('ryuxy:trigger-rank-card', onShareCard);
    };
  }, [open, onClose, previewTier]);

  if (!open || typeof document === 'undefined') return null;

  const activeCoatKey = resolveUserWaveCoatKey({
    rank: seasonal.rank,
    coatMode: preferences.navCoatMode || 'role',
    uid: user?.uid,
    role: userRole,
    isOwner: isMonarchAccount,
    isAdmin: isSentinelAccount || isAdmin,
    sentinelUids,
    staffSettings,
  });

  const displayName = user
    ? currentUserProfile.displayName || user.displayName || 'Collector'
    : 'Guest Collector';

  const prevCarouselIdx = (carouselIndex - 1 + ASTRAL_TIERS.length) % ASTRAL_TIERS.length;
  const nextCarouselIdx = (carouselIndex + 1) % ASTRAL_TIERS.length;
  const currentCarouselTier = ASTRAL_TIERS[carouselIndex] ?? ASTRAL_TIERS[0];
  const leftCarouselTier = ASTRAL_TIERS[prevCarouselIdx] ?? ASTRAL_TIERS[0];
  const rightCarouselTier = ASTRAL_TIERS[nextCarouselIdx] ?? ASTRAL_TIERS[1];

  const stepCarousel = (delta: -1 | 1) => {
    setCarouselIndex((i) => (i + delta + ASTRAL_TIERS.length) % ASTRAL_TIERS.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX ?? startX;
    const diff = endX - startX;
    if (Math.abs(diff) >= 40) {
      stepCarousel(diff < 0 ? 1 : -1);
    }
  };

  const isHeldTier = (tier: RankTierEntry) => {
    if (tier.crestKey === 'monarch') return isMonarchAccount;
    if (tier.crestKey === 'sentinel') return isSentinelAccount;
    return !isMonarchAccount && !isSentinelAccount && seasonal.rank === tier.name;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 w-full max-w-full min-w-0 box-border bg-[#06080F] text-white overflow-y-auto overflow-x-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Astral Ranks, Sovereign Roles & XP Archive"
    >
      {/* Ambient Top Radial Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: `radial-gradient(ellipse 78% 36% at 50% 0%, ${activeTier.accentHex}1b 0%, ${activeTier.secondaryHex}0e 45%, transparent 78%)`,
        }}
      />

      {/* 1. Sticky Top Navigation Bar: ← Back to Profile (left) + Astral Ranks, Sovereign Roles & XP Archive (right) */}
      <header
        className="sticky top-0 z-30 w-full max-w-full min-w-0 box-border bg-[#06080F]/95 backdrop-blur-md border-b border-white/[0.08] px-3 sm:px-6 pb-3"
        style={{paddingTop: 'max(env(safe-area-inset-top, 0px), 0.85rem)'}}
      >
        <div className="max-w-4xl mx-auto w-full min-w-0 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3 sm:px-3.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back to Profile</span>
          </button>

          <div className="min-w-0 text-right">
            <h1 className="font-display text-xs sm:text-sm font-bold text-slate-100 tracking-tight truncate">
              Astral Ranks, Sovereign Roles &amp; XP Archive
            </h1>
            <p className="text-[10px] font-mono text-slate-400 truncate hidden sm:block">
              Synced with {displayName} • {activeTier.name} • Lv. {lifetime.level}
            </p>
          </div>
        </div>
      </header>

      <main
        className="relative z-10 w-full max-w-4xl mx-auto min-w-0 box-border px-3 sm:px-6 py-4 sm:py-6 space-y-7"
        style={{paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 3rem)'}}
      >
        {/* 3-Column Collector Summary Strip (Active Rank | Lifetime Level | Daily Streak) */}
        <section
          aria-label="Collector Standing Summary"
          className="grid grid-cols-3 gap-2 sm:gap-3 w-full max-w-full min-w-0"
        >
          {/* Active Rank */}
          <div
            className="relative overflow-hidden rounded-2xl bg-[#0A0E19] px-2.5 sm:px-4 py-3 min-w-0 box-border flex flex-col justify-between"
            style={{
              border: `1px solid ${activeTier.accentHex}45`,
              boxShadow: `0 12px 28px -18px ${activeTier.accentHex}60`,
            }}
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
              <Sparkles className="w-3 h-3 shrink-0" style={{color: activeTier.accentHex}} />
              <span className="truncate">Active Rank</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 min-w-0">
              <RankCrest
                rank={activeTier.crestKey}
                sizeVariant="micro"
                animated={false}
                className="w-6 h-6 sm:w-7 sm:h-7 shrink-0"
              />
              <div className="min-w-0">
                <div
                  className={`font-display text-xs sm:text-base font-extrabold uppercase tracking-wide bg-gradient-to-r ${activeTier.titleGradient} bg-clip-text text-transparent truncate`}
                >
                  {activeTier.name}
                </div>
                <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                  {effectiveRankXp.toLocaleString()} XP
                </div>
              </div>
            </div>
          </div>

          {/* Lifetime Level */}
          <div className="relative overflow-hidden rounded-2xl bg-[#0A0E19] border border-white/10 px-2.5 sm:px-4 py-3 min-w-0 box-border flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 min-w-0">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
                <Star className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">Lifetime Level</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  triggerLevelMilestonePreview(30);
                }}
                aria-label="Preview Level 30 Milestone"
                className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-[9.5px] font-bold text-amber-200 shrink-0 cursor-pointer"
              >
                <Play className="w-2 h-2 fill-current" />
                <span>Lv.30</span>
              </button>
            </div>
            <div className="mt-1.5 min-w-0">
              <div className="font-display text-sm sm:text-base font-extrabold text-white tabular-nums truncate">
                Level {lifetime.level}
              </div>
              <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                {(syncedXpStats.lifetimeXP ?? 0).toLocaleString()} / {lifetime.nextLevelXp.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Daily Streak */}
          <div className="relative overflow-hidden rounded-2xl bg-[#0A0E19] border border-white/10 px-2.5 sm:px-4 py-3 min-w-0 box-border flex flex-col justify-between">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
              <Flame className="w-3 h-3 text-orange-400 shrink-0" />
              <span className="truncate">Daily Streak</span>
            </div>
            <div className="mt-1.5 min-w-0">
              <div className="font-display text-sm sm:text-base font-extrabold text-orange-300 tabular-nums truncate">
                {syncedXpStats.dailyStreak ?? 0} {(syncedXpStats.dailyStreak ?? 0) === 1 ? 'Day' : 'Days'}
              </div>
              <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                Day {nextStreak.nextMilestoneDay}: +{nextStreak.nextMilestoneXp.toLocaleString()} XP
              </div>
            </div>
          </div>
        </section>

        {/* Live Avatar Ring & Aura Preview Panel (appears smoothly when user clicks ▶ Preview) */}
        {previewTier && (
          <section
            aria-label={`Live Aura Preview for ${previewTier.name}`}
            className="relative overflow-hidden rounded-2xl bg-[#0A0F1D] p-4 sm:p-5 w-full max-w-full min-w-0 box-border"
            style={{
              border: `1px solid ${previewTier.accentHex}75`,
              boxShadow: `0 18px 40px -18px ${previewTier.accentHex}70`,
            }}
          >
            <HudCornerBrackets color={`${previewTier.accentHex}cc`} size={12} />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(ellipse 65% 80% at 20% 50%, ${previewTier.accentHex}22 0%, transparent 65%)`,
              }}
            />

            <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4 min-w-0">
              <div className="flex items-center gap-4 min-w-0">
                <div className="relative shrink-0 overflow-visible p-1">
                  <CollectorAvatarMedallion
                    avatarUrl={user ? activeAvatarUrl : null}
                    displayName={displayName}
                    sizeClass="w-16 h-16"
                    rank={previewTier.kind === 'astral' ? previewTier.name : seasonal.rank}
                    role={previewTier.staffRole}
                    isOwner={previewTier.crestKey === 'monarch'}
                    isAdmin={previewTier.crestKey === 'sentinel'}
                    isSignedIn
                    coatKey={previewTier.coatKey}
                    energyWaveEnabled
                    waveSize="lg"
                  />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-amber-200/90">
                    Live Avatar Ring &amp; Aura Preview
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-display text-lg font-extrabold uppercase tracking-wider bg-gradient-to-r ${previewTier.titleGradient} bg-clip-text text-transparent`}
                    >
                      {previewTier.name}
                    </span>
                    {previewTier.kind === 'sovereign' ? (
                      <StaffRoleBadge
                        role={previewTier.staffRole}
                        isOwnerFlag={previewTier.crestKey === 'monarch'}
                        size="xs"
                      />
                    ) : (
                      <AstralRankPill
                        rank={previewTier.name}
                        color={previewTier.accentHex}
                        size="xs"
                      />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300">{previewTier.materialTitle}</div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const target = previewTier.name;
                    onClose();
                    triggerRankCeremonyPreview(target);
                  }}
                  className="min-h-[36px] px-3.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 border transition-colors cursor-pointer"
                  style={{
                    backgroundColor: `${previewTier.accentHex}28`,
                    borderColor: `${previewTier.accentHex}75`,
                  }}
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Play Ceremony</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTier(null)}
                  aria-label="Close Live Aura Preview"
                  className="w-9 h-9 rounded-xl bg-white/[0.08] hover:bg-white/15 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Live Perimeter Energy Wave Strip Preview */}
            <div className="relative z-10 mt-3.5 h-8 rounded-full overflow-hidden">
              <NavPerimeterEnergyWave coatKey={previewTier.coatKey} enabled />
              <div className="relative z-20 h-full flex items-center justify-center text-[10px] font-mono font-bold uppercase tracking-[0.2em] text-white/90">
                {previewTier.name} Navigation Energy Coat
              </div>
            </div>
          </section>
        )}

        {/* 2. SOVEREIGN ROLES — Exclusive Governance Plaques (Full-Width Obsidian HUD Cards) */}
        <section aria-label="Sovereign Roles" className="space-y-3.5 w-full max-w-full min-w-0">
          <div className="flex items-center gap-2.5 px-0.5 min-w-0">
            <Crown className="w-4 h-4 text-amber-300 shrink-0" />
            <h2 className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.18em] text-amber-200 truncate">
              SOVEREIGN ROLES — Exclusive Governance Plaques
            </h2>
            <div className="flex-1 h-px bg-gradient-to-r from-amber-300/35 to-transparent" />
          </div>

          <div className="space-y-3.5">
            {SOVEREIGN_TIERS.map((tier) => {
              const held = isHeldTier(tier);
              const isPreviewing = previewTier?.crestKey === tier.crestKey;
              return (
                <article
                  key={tier.crestKey}
                  className="relative overflow-hidden rounded-2xl bg-[#080B14] px-4 sm:px-6 py-5 sm:py-6 w-full max-w-full min-w-0 box-border transition-colors"
                  style={{
                    border: held || isPreviewing
                      ? `1px solid ${tier.accentHex}80`
                      : `1px solid ${tier.accentHex}38`,
                    boxShadow: held
                      ? `0 20px 44px -22px ${tier.accentHex}66, inset 0 1px 0 0 ${tier.accentHex}30`
                      : `0 16px 36px -24px ${tier.accentHex}38`,
                  }}
                >
                  <HudCornerBrackets color={`${tier.accentHex}b8`} size={15} />

                  {/* Subtle Radial Sanctuary Spotlight */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `radial-gradient(ellipse 65% 65% at 50% 24%, ${tier.accentHex}1c 0%, ${tier.secondaryHex}0c 48%, transparent 76%)`,
                    }}
                  />

                  <div className="relative z-10 flex flex-col items-center text-center space-y-3 max-w-xl mx-auto">
                    {/* 1. Large Centered 88px Crest Emblem at TOP */}
                    <div className="relative mt-0.5 w-[88px] h-[88px] flex items-center justify-center">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-4 rounded-full"
                        style={{
                          background: `radial-gradient(circle, ${tier.accentHex}42 0%, ${tier.secondaryHex}1a 46%, transparent 74%)`,
                        }}
                      />
                      <RankCrest
                        rank={tier.crestKey}
                        animated
                        showRadialGlow
                        className="relative z-10 w-[88px] h-[88px]"
                      />
                    </div>

                    {/* 2. Two Side-by-Side Status Pills Underneath */}
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-[0.16em] border"
                        style={{
                          backgroundColor: `${tier.accentHex}18`,
                          borderColor: `${tier.accentHex}55`,
                          color: tier.accentHex,
                        }}
                      >
                        TIER {tier.numeral}
                      </span>
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-[0.16em] border"
                        style={{
                          backgroundColor: `${tier.secondaryHex}20`,
                          borderColor: `${tier.secondaryHex}60`,
                          color: tier.accentHex,
                        }}
                      >
                        {tier.sovereignSubtitle || tier.requirementLabel.toUpperCase()}
                      </span>
                      {held && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[9.5px] font-mono font-bold uppercase tracking-wider text-emerald-200">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          <span>Active</span>
                        </span>
                      )}
                    </div>

                    {/* 3. Bold Colored Uppercase Title */}
                    <h3
                      className={`font-display text-2xl sm:text-3xl font-black uppercase tracking-[0.16em] bg-gradient-to-r ${tier.titleGradient} bg-clip-text text-transparent`}
                    >
                      {tier.name.toUpperCase()}
                    </h3>

                    {/* 4. Centered Description */}
                    <p className="text-xs sm:text-sm text-slate-300/95 leading-relaxed max-w-lg">
                      {tier.lore}
                    </p>

                    {/* 5. Single Centered ▶ Preview Button */}
                    <div className="pt-1 flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => setPreviewTier(tier)}
                        className="min-h-[36px] px-5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 border transition-colors cursor-pointer"
                        style={{
                          backgroundColor: `${tier.accentHex}24`,
                          borderColor: `${tier.accentHex}75`,
                        }}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Preview</span>
                      </button>
                    </div>

                    {/* 6. Subtle Uppercase APPOINTED SOVEREIGN Footer Label */}
                    <div className="pt-1 text-[10px] font-mono font-semibold uppercase tracking-[0.24em] text-slate-400/85">
                      APPOINTED SOVEREIGN
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 3. QUARTERLY SEASONAL ASTRAL RANKS — Tall Portrait 3-Card Coverflow Carousel */}
        <section
          aria-label="Quarterly Seasonal Astral Ranks"
          className="space-y-3 w-full max-w-full min-w-0"
        >
          <div className="space-y-1.5 px-0.5 min-w-0">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
                <h2 className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.14em] text-white leading-snug truncate">
                  QUARTERLY SEASONAL ASTRAL RANKS
                </h2>
              </div>

              <span
                data-testid="seasonal-carousel-counter"
                className="text-[11px] font-mono font-bold text-slate-300 tabular-nums shrink-0"
              >
                {carouselIndex + 1} / {ASTRAL_TIERS.length} Tiers
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-[11.5px] sm:text-xs text-slate-400 leading-relaxed max-w-2xl">
                Swipe or tap adjacent collector cards to inspect all 7 seasonal Astral Ranks. Seasonal
                XP resets each quarter while banking your peak rank trophy.
              </p>
              <button
                type="button"
                data-testid="preview-season-reset-btn"
                onClick={() => {
                  onClose();
                  triggerSeasonResetPreview();
                }}
                className="min-h-[34px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-[11px] font-bold text-sky-200 inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>Preview Season Reset</span>
              </button>
            </div>
          </div>

          {/* Tall Portrait 3-Card Coverflow Stage with Floating Circular Edge Arrows */}
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative w-full max-w-full min-w-0 py-2 overflow-hidden select-none"
          >
            {/* Floating Circular Dark-Glass Left/Right Navigation Arrows */}
            <button
              type="button"
              onClick={() => stepCarousel(-1)}
              aria-label="Previous Seasonal Rank"
              className="absolute left-1.5 sm:left-3 top-[170px] -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-[#070B14]/88 hover:bg-[#11182A] border border-white/20 text-white shadow-lg flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepCarousel(1)}
              aria-label="Next Seasonal Rank"
              className="absolute right-1.5 sm:right-3 top-[170px] -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-[#070B14]/88 hover:bg-[#11182A] border border-white/20 text-white shadow-lg flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="relative flex items-center justify-center w-full max-w-full min-w-0 min-h-[348px] sm:min-h-[364px]">
              {/* Left Flanking Adjacent Portrait Card (35–40% clearly visible) */}
              <button
                type="button"
                onClick={() => stepCarousel(-1)}
                aria-label={`Select ${leftCarouselTier.name} Rank`}
                className="absolute left-1/2 -translate-x-[112%] sm:-translate-x-[120%] z-10 w-[195px] sm:w-[215px] min-h-[310px] overflow-hidden rounded-2xl bg-[#080B14]/92 border border-white/12 p-4 text-center flex flex-col items-center justify-center gap-2.5 opacity-55 hover:opacity-80 scale-[0.88] transition-all duration-300 cursor-pointer"
              >
                <RankCrest
                  rank={leftCarouselTier.crestKey}
                  animated={false}
                  crisp
                  className="w-[74px] h-[74px]"
                />
                <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/12 text-[9.5px] font-mono font-bold text-slate-300 uppercase tracking-wider tabular-nums">
                  Tier {leftCarouselTier.numeral} • {leftCarouselTier.requirementLabel}
                </span>
                <div className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-200 truncate max-w-full">
                  {leftCarouselTier.name}
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate max-w-full">
                  {leftCarouselTier.materialTitle}
                </div>
              </button>

              {/* Center Active Tall Portrait Card */}
              <article
                data-testid="seasonal-active-card"
                className="relative z-20 w-[215px] sm:w-[235px] min-h-[340px] sm:min-h-[354px] overflow-hidden rounded-2xl bg-[#0A0E1B] px-4 sm:px-5 py-5 text-center flex flex-col items-center justify-between gap-2.5 box-border transition-all duration-300"
                style={{
                  border: `1px solid ${currentCarouselTier.accentHex}88`,
                  boxShadow: `0 22px 48px -20px ${currentCarouselTier.accentHex}70, inset 0 1px 0 0 ${currentCarouselTier.accentHex}38`,
                }}
              >
                <HudCornerBrackets color={`${currentCarouselTier.accentHex}cc`} size={13} />

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `radial-gradient(ellipse 78% 58% at 50% 24%, ${currentCarouselTier.accentHex}26 0%, ${currentCarouselTier.secondaryHex}10 50%, transparent 78%)`,
                  }}
                />

                {/* 1. 96px Glowing Emblem at TOP */}
                <div className="relative z-10 mt-1 w-[96px] h-[96px] flex items-center justify-center shrink-0">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-4 rounded-full"
                    style={{
                      background: `radial-gradient(circle, ${currentCarouselTier.accentHex}42 0%, ${currentCarouselTier.secondaryHex}18 48%, transparent 74%)`,
                    }}
                  />
                  <RankCrest
                    rank={currentCarouselTier.crestKey}
                    animated
                    showRadialGlow
                    className="relative z-10 w-[96px] h-[96px]"
                  />
                </div>

                {/* 2. Tier / XP Pill Below Emblem */}
                <div className="relative z-10 flex flex-wrap items-center justify-center gap-1">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[9.5px] font-mono font-bold uppercase tracking-[0.14em] border tabular-nums"
                    style={{
                      backgroundColor: `${currentCarouselTier.accentHex}18`,
                      borderColor: `${currentCarouselTier.accentHex}55`,
                      color: currentCarouselTier.accentHex,
                    }}
                  >
                    TIER {currentCarouselTier.numeral} • {currentCarouselTier.requirementLabel}
                  </span>
                  {isHeldTier(currentCarouselTier) && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/18 border border-emerald-400/40 text-[9px] font-mono font-bold uppercase text-emerald-200">
                      <CheckCircle2 className="w-2.5 h-2.5" />
                      <span>Current</span>
                    </span>
                  )}
                </div>

                {/* 3. Bold Uppercase Rank Name + 4. Colored Material Subtitle + 5. 3-Line Lore */}
                <div className="relative z-10 space-y-1 w-full min-w-0">
                  <h3
                    className={`font-display text-lg sm:text-xl font-black uppercase tracking-[0.12em] bg-gradient-to-r ${currentCarouselTier.titleGradient} bg-clip-text text-transparent truncate`}
                  >
                    {currentCarouselTier.name.toUpperCase()}
                  </h3>
                  <div
                    className="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] truncate"
                    style={{color: `${currentCarouselTier.accentHex}dd`}}
                  >
                    {currentCarouselTier.materialTitle}
                  </div>
                  <p className="text-[11px] text-slate-300/90 leading-relaxed line-clamp-3 pt-0.5">
                    {currentCarouselTier.lore}
                  </p>
                </div>

                {/* 6. Single Centered ▶ Preview Button */}
                <div className="relative z-10 pt-1 flex items-center justify-center w-full">
                  <button
                    type="button"
                    onClick={() => setPreviewTier(currentCarouselTier)}
                    className="min-h-[34px] px-4 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 border transition-colors cursor-pointer"
                    style={{
                      backgroundColor: `${currentCarouselTier.accentHex}24`,
                      borderColor: `${currentCarouselTier.accentHex}75`,
                    }}
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Preview</span>
                  </button>
                </div>
              </article>

              {/* Right Flanking Adjacent Portrait Card (35–40% clearly visible) */}
              <button
                type="button"
                onClick={() => stepCarousel(1)}
                aria-label={`Select ${rightCarouselTier.name} Rank`}
                className="absolute left-1/2 translate-x-[12%] sm:translate-x-[20%] z-10 w-[195px] sm:w-[215px] min-h-[310px] overflow-hidden rounded-2xl bg-[#080B14]/92 border border-white/12 p-4 text-center flex flex-col items-center justify-center gap-2.5 opacity-55 hover:opacity-80 scale-[0.88] transition-all duration-300 cursor-pointer"
              >
                <RankCrest
                  rank={rightCarouselTier.crestKey}
                  animated={false}
                  crisp
                  className="w-[74px] h-[74px]"
                />
                <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/12 text-[9.5px] font-mono font-bold text-slate-300 uppercase tracking-wider tabular-nums">
                  Tier {rightCarouselTier.numeral} • {rightCarouselTier.requirementLabel}
                </span>
                <div className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-200 truncate max-w-full">
                  {rightCarouselTier.name}
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate max-w-full">
                  {rightCarouselTier.materialTitle}
                </div>
              </button>
            </div>

            {/* Dot Pagination Bar */}
            <div
              className="mt-3.5 flex items-center justify-center gap-2"
              role="tablist"
              aria-label="Seasonal Astral Rank Tiers"
            >
              {ASTRAL_TIERS.map((tier, idx) => {
                const active = idx === carouselIndex;
                return (
                  <button
                    key={tier.crestKey}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Jump to ${tier.name} (Tier ${tier.numeral})`}
                    onClick={() => setCarouselIndex(idx)}
                    className="h-2 rounded-full transition-all duration-200 cursor-pointer"
                    style={{
                      width: active ? 24 : 8,
                      backgroundColor: active ? tier.accentHex : 'rgba(255,255,255,0.22)',
                      boxShadow: active ? `0 0 10px ${tier.accentHex}99` : undefined,
                    }}
                  />
                );
              })}
            </div>

            {/* Centered Uppercase Active Tier Caption Underneath Dots */}
            <div
              data-testid="seasonal-active-caption"
              className="mt-2.5 text-center text-[11px] font-mono font-bold uppercase tracking-[0.22em]"
              style={{color: currentCarouselTier.accentHex}}
            >
              TIER {currentCarouselTier.numeral} • {currentCarouselTier.name.toUpperCase()}
            </div>
          </div>
        </section>

        {/* 4. HOW YOU EARN XP (Clean 2-Column Action Table) */}
        <section aria-label="How You Earn XP" className="space-y-3 min-w-0">
          <div className="flex items-center gap-2 px-0.5">
            <Zap className="w-4 h-4 text-[var(--rx-secondary)] shrink-0" />
            <h2 className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.18em] text-[var(--rx-accent-text)]">
              HOW YOU EARN XP
            </h2>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {XP_EARN_RULES.map((rule) => (
              <div
                key={rule.label}
                className="w-full max-w-full min-w-0 box-border rounded-2xl bg-[#0A0E19] border border-white/[0.08] px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{rule.label}</div>
                  <div className="text-[11px] text-slate-400 truncate">{rule.detail}</div>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-white/[0.05] border border-white/10 font-mono text-[11px] font-bold text-[var(--rx-accent-text)] shrink-0 tabular-nums whitespace-nowrap">
                  {rule.value}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 5. ENDLESS LIFETIME LEVEL CURVE (LV 1 → LV 15+) */}
        <section aria-label="Endless Lifetime Level Curve" className="space-y-3 min-w-0">
          <div className="flex items-center gap-2 px-0.5">
            <Shield className="w-4 h-4 text-amber-300 shrink-0" />
            <h2 className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.18em] text-[var(--rx-accent-text)]">
              ENDLESS LIFETIME LEVEL CURVE (LV 1 → LV 15+)
            </h2>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <div className="w-full max-w-full min-w-0 box-border rounded-2xl bg-[#0A0E19] border border-white/[0.08] p-3.5 sm:p-4 space-y-3">
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {LIFETIME_LEVEL_THRESHOLDS.map((totalXp, idx) => {
                const lv = idx + 1;
                const step = LIFETIME_LEVEL_STEPS_1_TO_15[idx];
                const isCurrent = lifetime.level === lv;
                return (
                  <div
                    key={lv}
                    className={`rounded-xl p-2.5 border text-center tabular-nums min-w-0 ${
                      isCurrent
                        ? 'bg-amber-400/15 border-amber-400/70 shadow-[0_0_16px_-6px_rgba(251,191,36,0.65)]'
                        : 'bg-[#070911] border-white/[0.07]'
                    }`}
                  >
                    <div className="text-xs font-bold text-white flex items-center justify-center gap-1">
                      <span>Lv {lv}</span>
                      {isCurrent && (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-300" aria-label="Current Level" />
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-[var(--rx-accent-text)] truncate">
                      {totalXp.toLocaleString()} XP
                    </div>
                    {step > 0 && (
                      <div className="text-[10px] text-slate-400 truncate">+{step} step</div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Seasonal Astral XP resets each quarter while banking your peak rank trophy. Lifetime Levels never reset and scale endlessly beyond Level 15 (+200 XP per level step). Active aura coat:{' '}
              <span className="text-slate-200 font-semibold capitalize">{activeCoatKey}</span>.
            </p>
          </div>
        </section>
      </main>
    </div>,
    document.body
  );
};
