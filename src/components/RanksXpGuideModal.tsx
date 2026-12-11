import React, {useEffect} from 'react';
import {createPortal} from 'react-dom';
import {
  CheckCircle2,
  Crown,
  Flame,
  Play,
  Shield,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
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
import {AstralRankPill, StaffRoleBadge} from './AstralRankBadge';
import {CollectorAvatarMedallion} from './CollectorAvatarMedallion';
import {resolveUserWaveCoatKey} from './NavEnergyWave';
import {RankCrest} from './RankCrest';

interface RanksXpGuideModalProps {
  open: boolean;
  onClose: () => void;
  xpStats: XpStats;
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
    label: '5-Day Streak Milestone',
    detail: 'Scales every 5 consecutive days',
    value: 'Up to 450 XP',
  },
];

interface RankTierEntry {
  name: string;
  crestKey: RankCrestKey;
  kind: 'astral' | 'sovereign';
  staffRole?: StaffRole;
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

const ASTRAL_TIERS: RankTierEntry[] = [
  {
    name: 'Spark',
    crestKey: 'spark',
    kind: 'astral',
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
    kind: 'astral',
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
    kind: 'astral',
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
    kind: 'astral',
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
    kind: 'astral',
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
    kind: 'astral',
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
    kind: 'astral',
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

const SOVEREIGN_TIERS: RankTierEntry[] = [
  {
    name: 'Sentinel',
    crestKey: 'sentinel',
    kind: 'sovereign',
    staffRole: 'sentinel',
    numeral: 'S',
    minXp: 0,
    requirementLabel: 'Appointed Role',
    materialTitle: 'Brushed Platinum, Teal & Amethyst',
    lore: 'Guardian entrusted with resolving link reports, curating templates, and vault fidelity.',
    titleGradient: 'from-teal-200 via-emerald-200 to-violet-300',
    accentHex: '#2DD4BF',
    secondaryHex: '#8B5CF6',
    barGradient: 'linear-gradient(90deg, #8B5CF6 0%, #38BDF8 58%, #99F6E4 100%)',
  },
  {
    name: 'Monarch',
    crestKey: 'monarch',
    kind: 'sovereign',
    staffRole: 'monarch',
    numeral: 'S+',
    minXp: 0,
    requirementLabel: 'Founder Sovereign',
    materialTitle: '24K Imperial Gold & Crimson',
    lore: 'Supreme founder authority governing Sentinel appointments, spotlights, and architecture.',
    titleGradient: 'from-amber-100 via-amber-300 to-rose-400',
    accentHex: '#FBBF24',
    secondaryHex: '#E11D48',
    barGradient: 'linear-gradient(90deg, #E11D48 0%, #FBBF24 62%, #FEF08A 100%)',
  },
];

export const RanksXpGuideModal: React.FC<RanksXpGuideModalProps> = ({
  open,
  onClose,
  xpStats,
}) => {
  const {
    user,
    currentUserProfile,
    activeAvatarUrl,
    userRole,
    isOwner,
    isAdmin,
    preferences,
    sentinelUids,
    staffSettings,
    triggerLevelMilestonePreview,
  } = useVault();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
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

  const effectiveRankXp = resolveEffectiveSeasonalRankXp(xpStats);
  const seasonal = computeEffectiveSeasonalRank(xpStats);
  const lifetime = computeLifetimeLevel(xpStats?.lifetimeXP ?? 0);
  const nextStreak = getNextStreakMilestone(xpStats?.dailyStreak ?? 0);

  const isMonarchAccount =
    isOwner ||
    userRole === 'owner' ||
    userRole === 'monarch' ||
    (user ? isOwnerAuthUser(user, null) : false);
  const isSentinelAccount =
    !isMonarchAccount && (isAdmin || userRole === 'admin' || userRole === 'sentinel');

  const activeTier: RankTierEntry = isMonarchAccount
    ? SOVEREIGN_TIERS[1]
    : isSentinelAccount
    ? SOVEREIGN_TIERS[0]
    : ASTRAL_TIERS.find((t) => t.name === seasonal.rank) ?? ASTRAL_TIERS[0];

  const energyWaveEnabled = preferences.navCoatEnabled !== false;
  const activeCoatKey = resolveUserWaveCoatKey({
    rank: seasonal.rank,
    coatMode: preferences.navCoatMode || 'role',
    uid: user?.uid,
    role: userRole,
    isOwner: isMonarchAccount,
    isAdmin,
    sentinelUids,
    staffSettings,
  });

  const rawProgressPct =
    seasonal.nextRank && seasonal.nextThreshold ? seasonal.progressPct : lifetime.progressPct;
  const progressPct = Math.min(100, Math.max(0, Number.isFinite(rawProgressPct) ? rawProgressPct : 0));
  const xpToNextRank =
    seasonal.nextRank && seasonal.nextThreshold
      ? Math.max(0, seasonal.nextThreshold - effectiveRankXp)
      : 0;
  const xpToNextLevel = Math.max(0, lifetime.nextLevelXp - (xpStats?.lifetimeXP ?? 0));

  const isHeldTier = (tier: RankTierEntry) => {
    if (tier.crestKey === 'monarch') return isMonarchAccount;
    if (tier.crestKey === 'sentinel') return isSentinelAccount;
    return !isMonarchAccount && !isSentinelAccount && seasonal.rank === tier.name;
  };

  const displayName = user ? currentUserProfile.displayName || 'Collector' : 'Guest Collector';

  const renderTierCard = (tier: RankTierEntry) => {
    const held = isHeldTier(tier);
    const unlocked = tier.kind === 'astral' && effectiveRankXp >= tier.minXp && !held;
    const isSovereign = tier.kind === 'sovereign';

    return (
      <article
        key={tier.crestKey}
        className="w-full max-w-full min-w-0 box-border relative overflow-hidden rounded-2xl bg-[#0A0D16] p-3.5 sm:p-4 transition-colors"
        style={{
          border: held
            ? `1px solid ${tier.accentHex}75`
            : '1px solid rgba(255, 255, 255, 0.08)',
          boxShadow: held
            ? `0 0 26px -10px ${tier.accentHex}55, inset 0 1px 0 0 ${tier.accentHex}28`
            : undefined,
        }}
      >
        {held && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 70% 90% at 12% 50%, ${tier.accentHex}16 0%, transparent 65%)`,
            }}
          />
        )}

        <div className="relative z-10 flex items-center gap-3.5 sm:gap-4 min-w-0">
          {/* Crisp Borderless Emblem */}
          <div className="relative shrink-0 w-16 h-16 sm:w-[72px] sm:h-[72px] flex items-center justify-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-2 rounded-full"
              style={{
                background: `radial-gradient(circle, ${tier.accentHex}${
                  held ? '34' : '1a'
                } 0%, ${tier.secondaryHex}10 48%, transparent 74%)`,
              }}
            />
            <RankCrest
              rank={tier.crestKey}
              animated={held}
              showRadialGlow={held}
              crisp={!held}
              className="relative z-10 w-16 h-16 sm:w-[72px] sm:h-[72px]"
            />
          </div>

          {/* Rank Details */}
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="text-[10.5px] font-mono font-bold text-slate-400 uppercase tracking-wider shrink-0">
                  Tier {tier.numeral}
                </span>
                <span className="text-white/20" aria-hidden="true">
                  •
                </span>
                <h3
                  className={`font-display text-base sm:text-lg font-extrabold uppercase tracking-wider bg-gradient-to-r ${tier.titleGradient} bg-clip-text text-transparent leading-tight`}
                >
                  {tier.name}
                </h3>
                {held && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border"
                    style={{
                      backgroundColor: `${tier.accentHex}1f`,
                      borderColor: `${tier.accentHex}66`,
                      color: tier.accentHex,
                    }}
                  >
                    <Sparkles className="w-2.5 h-2.5 shrink-0" />
                    <span>Current Rank</span>
                  </span>
                )}
                {unlocked && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-400/30 text-[10px] font-semibold text-emerald-300">
                    <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                    <span>Unlocked</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                {isSovereign ? (
                  <StaffRoleBadge
                    role={tier.staffRole}
                    isOwnerFlag={tier.crestKey === 'monarch'}
                    size="xs"
                  />
                ) : (
                  <AstralRankPill rank={tier.name} color={tier.accentHex} size="xs" />
                )}
                <span className="px-2 py-0.5 rounded-lg bg-white/[0.05] border border-white/10 text-[10.5px] font-mono font-semibold text-slate-200 tabular-nums whitespace-nowrap">
                  {tier.crestKey === 'monarch' && <Crown className="w-2.5 h-2.5 inline mr-1 text-amber-300" />}
                  {tier.crestKey === 'sentinel' && <Shield className="w-2.5 h-2.5 inline mr-1 text-teal-300" />}
                  {tier.requirementLabel}
                </span>
              </div>
            </div>

            <div
              className="text-[10.5px] font-mono font-semibold uppercase tracking-[0.12em]"
              style={{color: `${tier.accentHex}cc`}}
            >
              {tier.materialTitle}
            </div>

            <p className="text-xs text-slate-300/90 leading-relaxed">{tier.lore}</p>
          </div>
        </div>
      </article>
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 w-full max-w-full min-w-0 box-border bg-[#06080F] text-white overflow-y-auto overflow-x-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Ranks and XP Guide"
    >
      {/* Ambient Radial Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: `radial-gradient(ellipse 75% 38% at 50% 0%, ${activeTier.accentHex}18 0%, ${activeTier.secondaryHex}0d 45%, transparent 78%)`,
        }}
      />

      {/* Sticky Top Header */}
      <header
        className="sticky top-0 z-30 w-full max-w-full min-w-0 box-border bg-[#06080F]/95 backdrop-blur-md border-b border-white/[0.08] px-3.5 sm:px-6 pb-3"
        style={{paddingTop: 'max(env(safe-area-inset-top, 0px), 0.85rem)'}}
      >
        <div className="max-w-3xl mx-auto w-full min-w-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl border border-white/12 bg-[#0A0D16] flex items-center justify-center shrink-0"
              style={{boxShadow: `0 0 14px -4px ${activeTier.accentHex}60`}}
            >
              <RankCrest
                rank={activeTier.crestKey}
                sizeVariant="micro"
                animated={false}
                className="w-6 h-6"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-white tracking-tight truncate">
                Ranks &amp; XP Guide
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                Astral tiers, Sovereign authorities &amp; XP roadmap
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ranks and XP Guide"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-slate-200 hover:text-white inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Scrollable Vertical Roadmap Content */}
      <main
        className="relative z-10 w-full max-w-3xl mx-auto min-w-0 box-border px-3.5 sm:px-6 py-4 sm:py-6 space-y-6"
        style={{paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 2.5rem)'}}
      >
        {/* Compact Your Current Rank & XP Progress Card */}
        <section
          aria-label="Your Current Rank and XP Progress"
          className="w-full max-w-full min-w-0 box-border relative overflow-hidden rounded-2xl bg-[#0A0D16] p-4 sm:p-5 space-y-4"
          style={{
            border: `1px solid ${activeTier.accentHex}55`,
            boxShadow: `0 16px 36px -18px ${activeTier.accentHex}45, inset 0 1px 0 0 rgba(255,255,255,0.12)`,
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 75% 85% at 92% 10%, ${activeTier.accentHex}1c 0%, transparent 60%)`,
            }}
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0 overflow-visible">
              <CollectorAvatarMedallion
                avatarUrl={user ? activeAvatarUrl : null}
                displayName={displayName}
                sizeClass="w-12 h-12"
                rank={seasonal.rank}
                role={userRole}
                isOwner={user ? isMonarchAccount : false}
                isAdmin={user ? isAdmin : false}
                isSignedIn={Boolean(user)}
                coatKey={activeCoatKey}
                energyWaveEnabled={Boolean(user) && energyWaveEnabled}
                waveSize="sm"
              />
              <div className="min-w-0 space-y-1">
                <div className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-slate-400">
                  Your Current Rank
                </div>
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span
                    className={`font-display text-lg sm:text-xl font-extrabold uppercase tracking-wider bg-gradient-to-r ${activeTier.titleGradient} bg-clip-text text-transparent leading-tight`}
                  >
                    {activeTier.name}
                  </span>
                  {activeTier.kind === 'sovereign' ? (
                    <StaffRoleBadge
                      role={activeTier.staffRole}
                      isOwnerFlag={isMonarchAccount}
                      size="xs"
                    />
                  ) : (
                    <AstralRankPill rank={seasonal.rank} color={activeTier.accentHex} size="xs" />
                  )}
                </div>
              </div>
            </div>

            <div className="px-2.5 py-1 rounded-xl bg-white/[0.06] border border-white/12 font-mono text-[11px] font-bold text-slate-100 tabular-nums shrink-0">
              LV. {lifetime.level} • {(xpStats?.lifetimeXP ?? 0).toLocaleString()} XP
            </div>
          </div>

          {/* Progress Bar */}
          <div className="relative z-10 space-y-2">
            <div className="relative h-2 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  background: activeTier.barGradient,
                  boxShadow: `0 0 12px ${activeTier.accentHex}88`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 tabular-nums min-w-0">
              <span>{effectiveRankXp.toLocaleString()} Seasonal XP</span>
              <span className="font-semibold text-slate-100">
                {seasonal.nextRank && seasonal.nextThreshold
                  ? `${xpToNextRank.toLocaleString()} XP to ${seasonal.nextRank}`
                  : `Peak Astral Rank • ${xpToNextLevel.toLocaleString()} XP to Lv.${lifetime.level + 1}`}
              </span>
            </div>
          </div>

          {/* Compact 3-Column Standing Strip */}
          <div className="relative z-10 grid grid-cols-3 gap-2 pt-1">
            <div className="rounded-xl bg-[#070911] border border-white/[0.07] px-2.5 py-2 min-w-0">
              <div className="text-[10px] text-slate-400 flex items-center gap-1 truncate">
                <Sparkles className="w-3 h-3 text-[var(--rx-accent-bright)] shrink-0" />
                <span className="truncate">Seasonal</span>
              </div>
              <div className="text-xs font-bold text-white truncate mt-0.5">{seasonal.rank}</div>
              <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                {effectiveRankXp.toLocaleString()} XP
              </div>
            </div>

            <div className="rounded-xl bg-[#070911] border border-white/[0.07] px-2.5 py-2 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] text-slate-400 flex items-center gap-1 truncate">
                  <Star className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="truncate">Lifetime</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    triggerLevelMilestonePreview(30);
                  }}
                  className="px-1.5 py-0.5 rounded bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-[9.5px] font-bold text-amber-200 inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                >
                  <Play className="w-2 h-2 fill-current" />
                  <span>Lv.30</span>
                </button>
              </div>
              <div className="text-xs font-bold text-white tabular-nums truncate mt-0.5">
                Level {lifetime.level}
              </div>
              <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                {(xpStats?.lifetimeXP ?? 0).toLocaleString()} / {lifetime.nextLevelXp.toLocaleString()}
              </div>
            </div>

            <div className="rounded-xl bg-[#070911] border border-white/[0.07] px-2.5 py-2 min-w-0">
              <div className="text-[10px] text-slate-400 flex items-center gap-1 truncate">
                <Flame className="w-3 h-3 text-orange-400 shrink-0" />
                <span className="truncate">Streak</span>
              </div>
              <div className="text-xs font-bold text-orange-300 tabular-nums truncate mt-0.5">
                {xpStats?.dailyStreak ?? 0} days
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums truncate">
                Day {nextStreak.nextMilestoneDay}: +{nextStreak.nextMilestoneXp.toLocaleString()} XP
              </div>
            </div>
          </div>
        </section>

        {/* Section 1: Seasonal Astral Tiers (I – VII) */}
        <section className="space-y-3 min-w-0">
          <div className="flex items-center gap-2 px-0.5">
            <span className="text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--rx-accent-text)]">
              01 • Astral Rank Roadmap
            </span>
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-[10.5px] font-mono text-slate-400 shrink-0">
              {ASTRAL_TIERS.length} Tiers
            </span>
          </div>

          <div className="space-y-2.5">{ASTRAL_TIERS.map((tier) => renderTierCard(tier))}</div>
        </section>

        {/* Section 2: Sovereign Authorities */}
        <section className="space-y-3 min-w-0">
          <div className="flex items-center gap-2 px-0.5">
            <span className="text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-amber-300">
              02 • Sovereign Authorities
            </span>
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-[10.5px] font-mono text-slate-400 shrink-0">
              Appointed
            </span>
          </div>

          <div className="space-y-2.5">{SOVEREIGN_TIERS.map((tier) => renderTierCard(tier))}</div>
        </section>

        {/* Section 3: How to Earn XP */}
        <section className="space-y-3 min-w-0">
          <div className="flex items-center gap-2 px-0.5">
            <span className="text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--rx-accent-text)] inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-[var(--rx-secondary)] shrink-0" />
              <span>03 • How to Earn XP</span>
            </span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {XP_EARN_RULES.map((rule) => (
              <div
                key={rule.label}
                className="w-full max-w-full min-w-0 box-border rounded-2xl bg-[#0A0D16] border border-white/[0.08] px-3.5 py-3 flex items-center justify-between gap-3"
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

        {/* Section 4: Endless Lifetime Level Curve */}
        <section className="space-y-3 min-w-0">
          <div className="flex items-center gap-2 px-0.5">
            <span className="text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-[var(--rx-accent-text)]">
              04 • Endless Lifetime Levels (Lv 1 → Lv 15+)
            </span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <div className="w-full max-w-full min-w-0 box-border rounded-2xl bg-[#0A0D16] border border-white/[0.08] p-3.5 sm:p-4 space-y-3">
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
                        ? 'bg-amber-400/15 border-amber-400/60 shadow-[0_0_14px_-6px_rgba(251,191,36,0.55)]'
                        : 'bg-[#070911] border-white/[0.07]'
                    }`}
                  >
                    <div className="text-xs font-bold text-white">Lv {lv}</div>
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
              Seasonal Astral XP resets each quarter while banking your peak rank trophy. Lifetime Levels never reset and scale endlessly beyond Level 15 (+200 XP per level step).
            </p>
          </div>
        </section>
      </main>
    </div>,
    document.body
  );
};
