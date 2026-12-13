import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Play,
  Sparkles,
  Star,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {isOwnerAuthUser} from '../lib/firebase';
import {
  computeLifetimeLevel,
  getCumulativeXpForLevel,
  getLevelTitle,
  getNextLevelMilestoneTitle,
  getNextStreakMilestone,
  LEVEL_MILESTONE_TITLES,
} from '../services/appMeta';
import {SovereignCrestKey} from '../services/crestEmblems';
import {StaffRole, XpStats} from '../types/anime';
import {CollectorAvatarMedallion} from './CollectorAvatarMedallion';
import {NavPerimeterEnergyWave, resolveUserWaveCoatKey} from './NavEnergyWave';
import {
  LevelTitlePill,
  LuxuryFrameKey,
  SovereignCrest,
  StaffRoleBadge,
} from './SovereignRoleBadge';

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

interface SovereignTierEntry {
  name: 'Monarch' | 'Sentinel';
  crestKey: SovereignCrestKey;
  coatKey: LuxuryFrameKey;
  staffRole: StaffRole;
  sovereignSubtitle: string;
  requirementLabel: string;
  materialTitle: string;
  lore: string;
  titleGradient: string;
  accentHex: string;
  secondaryHex: string;
}

const SOVEREIGN_TIERS: SovereignTierEntry[] = [
  {
    name: 'Monarch',
    crestKey: 'monarch',
    coatKey: 'monarch',
    staffRole: 'monarch',
    sovereignSubtitle: 'SUPREME ARCHITECT',
    requirementLabel: 'Founder Sovereign',
    materialTitle: '24K Imperial Gold & Crimson',
    lore: 'Supreme founder authority governing Sentinel appointments, global spotlights, vault integrity, and the Imperial Monarch collector crest.',
    titleGradient: 'from-amber-100 via-amber-300 to-rose-400',
    accentHex: '#FBBF24',
    secondaryHex: '#E11D48',
  },
  {
    name: 'Sentinel',
    crestKey: 'sentinel',
    coatKey: 'sentinel',
    staffRole: 'sentinel',
    sovereignSubtitle: 'SOVEREIGN GUARDIAN',
    requirementLabel: 'Appointed Guardian',
    materialTitle: 'Brushed Platinum, Teal & Amethyst',
    lore: 'Trusted Sovereign Guardian empowered to verify community watch/read links, curate templates, resolve reports, and wield the Platinum-Teal Sentinel crest.',
    titleGradient: 'from-teal-100 via-cyan-200 to-violet-300',
    accentHex: '#2DD4BF',
    secondaryHex: '#8B5CF6',
  },
];

const LEVEL_MILESTONE_SUBTITLES: Record<number, string> = {
  1: 'Opening chapter of your permanent anime & manga archive.',
  25: 'Charting wider horizons across series, films, and genres.',
  50: 'Dedicated enthusiast with a thriving cross-media library.',
  75: 'Battle-tested collector standing firm across hundreds of entries.',
  100: 'Century milestone forged by consistent completion and mastery.',
  150: 'Commanding vast archives with unrivaled dedication.',
  199: 'Peak permanent title — beyond limits, etching your legend forever.',
};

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
    sentinelUids,
    staffSettings,
    triggerLevelMilestonePreview,
  } = useVault();

  const syncedXpStats: XpStats = useMemo(() => {
    const live = liveXpStats;
    const prop = propXpStats;
    if (!prop) return live;
    return {
      lifetimeXP: Math.max(live?.lifetimeXP ?? 0, prop?.lifetimeXP ?? 0),
      dailyStreak: Math.max(live?.dailyStreak ?? 0, prop?.dailyStreak ?? 0),
      lastActiveDate: live?.lastActiveDate || prop?.lastActiveDate || '',
    };
  }, [liveXpStats, propXpStats]);

  const totalXp = syncedXpStats?.lifetimeXP ?? 0;
  const lifetime = computeLifetimeLevel(totalXp);
  const levelMeta = getLevelTitle(lifetime.level);
  const nextTitleMeta = getNextLevelMilestoneTitle(lifetime.level);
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

  const activeSovereign: SovereignTierEntry | null = isMonarchAccount
    ? SOVEREIGN_TIERS[0]
    : isSentinelAccount
    ? SOVEREIGN_TIERS[1]
    : null;

  const activeAccentHex = activeSovereign ? activeSovereign.accentHex : levelMeta.color;
  const activeSecondaryHex = activeSovereign
    ? activeSovereign.secondaryHex
    : levelMeta.secondaryColor;

  const [previewTier, setPreviewTier] = useState<SovereignTierEntry | null>(null);

  useEffect(() => {
    if (open) {
      setPreviewTier(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewTier) {
          setPreviewTier(null);
        } else {
          onClose();
        }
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

  const isHeldSovereign = (tier: SovereignTierEntry) => {
    if (tier.crestKey === 'monarch') return isMonarchAccount;
    return isSentinelAccount;
  };

  const progressToNextTitlePct = nextTitleMeta
    ? Math.min(
        100,
        Math.max(
          4,
          Math.round(
            ((lifetime.level - levelMeta.minLevel) /
              Math.max(1, nextTitleMeta.minLevel - levelMeta.minLevel)) *
              100
          )
        )
      )
    : 100;

  return createPortal(
    <div
      className="fixed inset-0 z-50 w-full max-w-full min-w-0 box-border bg-[#06080F] text-white overflow-y-auto overflow-x-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Levels & XP Guide"
    >
      {/* Ambient Top Radial Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: `radial-gradient(ellipse 78% 36% at 50% 0%, ${activeAccentHex}1b 0%, ${activeSecondaryHex}0e 45%, transparent 78%)`,
        }}
      />

      {/* Sticky Top Navigation Bar */}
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
              Levels &amp; XP Guide
            </h1>
            <p className="text-[10px] font-mono text-slate-400 truncate hidden sm:block">
              Synced with {displayName} • Lv. {lifetime.level} · {levelMeta.title}
            </p>
          </div>
        </div>
      </header>

      <main
        className="relative z-10 w-full max-w-4xl mx-auto min-w-0 box-border px-3 sm:px-6 py-4 sm:py-6 space-y-7"
        style={{paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 3rem)'}}
      >
        {/* 3-Column Collector Summary Strip (Active Title | Lifetime Level | Daily Streak) */}
        <section
          aria-label="Collector Standing Summary"
          className="grid grid-cols-3 gap-2 sm:gap-3 w-full max-w-full min-w-0"
        >
          {/* Active Title */}
          <div
            className="relative overflow-hidden rounded-2xl bg-[#0A0E19] px-2.5 sm:px-4 py-3 min-w-0 box-border flex flex-col justify-between"
            style={{
              border: `1px solid ${activeAccentHex}45`,
              boxShadow: `0 12px 28px -18px ${activeAccentHex}60`,
            }}
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
              <Sparkles className="w-3 h-3 shrink-0" style={{color: activeAccentHex}} />
              <span className="truncate">Active Title</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 min-w-0">
              {activeSovereign ? (
                <SovereignCrest
                  role={activeSovereign.crestKey}
                  sizeVariant="micro"
                  animated={false}
                  className="w-6 h-6 sm:w-7 sm:h-7 shrink-0"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0 border"
                  style={{
                    backgroundColor: `${levelMeta.color}1c`,
                    borderColor: `${levelMeta.color}55`,
                    color: levelMeta.color,
                  }}
                >
                  <Trophy className="w-3.5 h-3.5" />
                </span>
              )}
              <div className="min-w-0">
                <div
                  className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wide truncate"
                  style={{color: levelMeta.color}}
                >
                  Lv. {lifetime.level} · {levelMeta.title}
                </div>
                <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                  {totalXp.toLocaleString()} XP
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
                {totalXp.toLocaleString()} / {lifetime.nextLevelXp.toLocaleString()}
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
                {syncedXpStats.dailyStreak ?? 0}{' '}
                {(syncedXpStats.dailyStreak ?? 0) === 1 ? 'Day' : 'Days'}
              </div>
              <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                Day {nextStreak.nextMilestoneDay}: +{nextStreak.nextMilestoneXp.toLocaleString()} XP
              </div>
            </div>
          </div>
        </section>

        {/* Live Avatar Ring & Aura Preview Floating Sheet for Sovereign Roles */}
        {previewTier && (
          <div
            role="presentation"
            onClick={() => setPreviewTier(null)}
            className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-[fadeIn_160ms_ease-out]"
          >
            <section
              aria-label={`Live Aura Preview for ${previewTier.name}`}
              onClick={(e) => e.stopPropagation()}
              className="relative overflow-hidden rounded-2xl bg-[#0A0F1D] p-4 sm:p-5 w-full max-w-lg min-w-0 box-border shadow-2xl"
              style={{
                border: `1px solid ${previewTier.accentHex}85`,
                boxShadow: `0 24px 56px -14px ${previewTier.accentHex}85, 0 0 0 1px rgba(255,255,255,0.06)`,
              }}
            >
              <HudCornerBrackets color={`${previewTier.accentHex}cc`} size={12} />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(ellipse 65% 80% at 20% 50%, ${previewTier.accentHex}24 0%, transparent 65%)`,
                }}
              />

              <div className="relative z-10 flex items-start justify-between gap-3 mb-3">
                <div className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-amber-200/90 pt-1">
                  Live Avatar Ring &amp; Aura Preview
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTier(null)}
                  aria-label="Close Live Aura Preview"
                  className="w-8 h-8 rounded-xl bg-white/[0.08] hover:bg-white/15 border border-white/15 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4 min-w-0">
                <div className="flex items-center gap-4 min-w-0 w-full sm:w-auto">
                  <div className="relative shrink-0 overflow-visible p-2">
                    <CollectorAvatarMedallion
                      avatarUrl={user ? activeAvatarUrl : null}
                      displayName={displayName}
                      sizeClass="w-16 h-16"
                      role={previewTier.staffRole}
                      isOwner={previewTier.crestKey === 'monarch'}
                      isAdmin={previewTier.crestKey === 'sentinel'}
                      isSignedIn
                      coatKey={previewTier.coatKey}
                      energyWaveEnabled
                      waveSize="lg"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-display text-lg font-extrabold uppercase tracking-wider bg-gradient-to-r ${previewTier.titleGradient} bg-clip-text text-transparent`}
                      >
                        {previewTier.name}
                      </span>
                      <StaffRoleBadge
                        role={previewTier.staffRole}
                        isOwnerFlag={previewTier.crestKey === 'monarch'}
                        isAdminFlag={previewTier.crestKey === 'sentinel'}
                        size="xs"
                      />
                    </div>
                    <div className="text-[11px] text-slate-300 leading-snug">
                      {previewTier.materialTitle}
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Perimeter Energy Wave Strip Preview */}
              <div className="relative z-10 mt-4 h-8 rounded-full overflow-hidden">
                <NavPerimeterEnergyWave coatKey={previewTier.coatKey} enabled />
                <div className="relative z-20 h-full flex items-center justify-center text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-white/90 px-3 text-center">
                  {previewTier.name} Navigation Energy Coat
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Section 1: SOVEREIGN ROLES — Monarch & Sentinel */}
        <section aria-label="Sovereign Roles" className="space-y-3.5 w-full max-w-full min-w-0">
          <div className="flex items-center gap-2.5 px-0.5 min-w-0">
            <Crown className="w-4 h-4 text-amber-300 shrink-0" />
            <h2 className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.18em] text-amber-200 truncate">
              Sovereign Roles — Monarch &amp; Sentinel
            </h2>
            <div className="flex-1 h-px bg-gradient-to-r from-amber-300/35 to-transparent" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {SOVEREIGN_TIERS.map((tier) => {
              const held = isHeldSovereign(tier);
              const isPreviewing = previewTier?.crestKey === tier.crestKey;
              return (
                <article
                  key={tier.crestKey}
                  className="relative overflow-hidden rounded-2xl bg-[#080B14] px-4 sm:px-5 py-5 w-full max-w-full min-w-0 box-border transition-colors"
                  style={{
                    border:
                      held || isPreviewing
                        ? `1px solid ${tier.accentHex}80`
                        : `1px solid ${tier.accentHex}38`,
                    boxShadow: held
                      ? `0 20px 44px -22px ${tier.accentHex}66, inset 0 1px 0 0 ${tier.accentHex}30`
                      : `0 16px 36px -24px ${tier.accentHex}38`,
                  }}
                >
                  <HudCornerBrackets color={`${tier.accentHex}b8`} size={13} />

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `radial-gradient(ellipse 65% 65% at 50% 24%, ${tier.accentHex}1c 0%, ${tier.secondaryHex}0c 48%, transparent 76%)`,
                    }}
                  />

                  <div className="relative z-10 flex flex-col items-center text-center space-y-2.5 max-w-md mx-auto">
                    <div className="relative mt-0.5 w-[80px] h-[80px] flex items-center justify-center">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-4 rounded-full"
                        style={{
                          background: `radial-gradient(circle, ${tier.accentHex}42 0%, ${tier.secondaryHex}1a 46%, transparent 74%)`,
                        }}
                      />
                      <SovereignCrest
                        role={tier.crestKey}
                        animated
                        showRadialGlow
                        className="relative z-10 w-[80px] h-[80px]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <span
                        data-testid={`sovereign-role-badge-${tier.crestKey}`}
                        className="px-3 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-[0.16em] border"
                        style={{
                          backgroundColor: `${tier.secondaryHex}20`,
                          borderColor: `${tier.accentHex}60`,
                          color: tier.accentHex,
                        }}
                      >
                        {tier.sovereignSubtitle}
                      </span>
                      {held && (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-500/18 border border-emerald-400/40 text-[9.5px] font-mono font-bold uppercase text-emerald-200">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          <span>Active Role</span>
                        </span>
                      )}
                    </div>

                    <h3
                      className={`font-display text-xl sm:text-2xl font-black uppercase tracking-[0.16em] bg-gradient-to-r ${tier.titleGradient} bg-clip-text text-transparent`}
                    >
                      {tier.name.toUpperCase()}
                    </h3>

                    <p className="text-xs text-slate-300/95 leading-relaxed">{tier.lore}</p>

                    <div className="pt-1 flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => setPreviewTier(tier)}
                        className="min-h-[34px] px-4 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 border transition-colors cursor-pointer"
                        style={{
                          backgroundColor: `${tier.accentHex}24`,
                          borderColor: `${tier.accentHex}75`,
                        }}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Preview Aura</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Section 2: NAMED LEVEL MILESTONES (Lv. 1 Newbie → Lv. 199+ Transcended) */}
        <section
          aria-label="Named Level Milestones"
          className="space-y-3.5 w-full max-w-full min-w-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
              <h2 className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.16em] text-white truncate">
                Named Level Milestones (Lv. 1 → Lv. 199+)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                const previewLv =
                  lifetime.level >= 10
                    ? Math.max(10, Math.floor(lifetime.level / 10) * 10)
                    : 10;
                triggerLevelMilestonePreview(previewLv);
              }}
              className="min-h-[32px] px-3 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/40 text-[11px] font-bold text-amber-200 inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Preview Decade Milestone</span>
            </button>
          </div>

          {/* Progress toward next Named Title */}
          <div className="rounded-2xl bg-[#0A0E19] border border-white/10 p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <LevelTitlePill
                  level={lifetime.level}
                  title={levelMeta.title}
                  color={levelMeta.color}
                  size="sm"
                />
                <span className="text-slate-400 text-[11px] font-mono tabular-nums">
                  {totalXp.toLocaleString()} XP total
                </span>
              </div>
              {nextTitleMeta ? (
                <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                  Next Title:{' '}
                  <strong style={{color: nextTitleMeta.color}}>
                    Lv. {nextTitleMeta.minLevel} {nextTitleMeta.title}
                  </strong>{' '}
                  ({Math.max(1, nextTitleMeta.minLevel - lifetime.level)} levels away)
                </span>
              ) : (
                <span className="text-[11px] font-mono font-bold text-amber-300">
                  Max Title Unlocked · Levels scale forever
                </span>
              )}
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressToNextTitlePct}%`,
                  background: `linear-gradient(90deg, ${levelMeta.color}, ${
                    nextTitleMeta?.color ?? levelMeta.secondaryColor
                  })`,
                  boxShadow: `0 0 12px ${levelMeta.color}77`,
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {LEVEL_MILESTONE_TITLES.map((milestone) => {
              const unlocked = lifetime.level >= milestone.minLevel;
              const isCurrent = levelMeta.minLevel === milestone.minLevel;
              const requiredXp = getCumulativeXpForLevel(milestone.minLevel);
              return (
                <article
                  key={milestone.minLevel}
                  className="relative overflow-hidden rounded-2xl bg-[#080B14] p-3.5 box-border flex flex-col justify-between gap-2.5 transition-colors"
                  style={{
                    border: isCurrent
                      ? `1px solid ${milestone.color}99`
                      : unlocked
                      ? `1px solid ${milestone.color}44`
                      : '1px solid rgba(255,255,255,0.08)',
                    boxShadow: isCurrent
                      ? `0 16px 34px -20px ${milestone.color}88`
                      : undefined,
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `radial-gradient(ellipse 80% 60% at 15% 10%, ${milestone.color}${
                        unlocked ? '18' : '0a'
                      } 0%, transparent 70%)`,
                    }}
                  />

                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-slate-400 tabular-nums">
                        Lv. {milestone.minLevel}
                        {milestone.minLevel === 199 ? '+' : '+'} · {requiredXp.toLocaleString()} XP
                      </div>
                      <h3
                        className="font-display text-base font-black uppercase tracking-wider mt-0.5 truncate"
                        style={{color: milestone.color}}
                      >
                        {milestone.title}
                      </h3>
                    </div>

                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/18 border border-emerald-400/45 text-[9.5px] font-mono font-bold uppercase text-emerald-200 shrink-0">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        <span>Current</span>
                      </span>
                    ) : unlocked ? (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold uppercase border shrink-0"
                        style={{
                          backgroundColor: `${milestone.color}18`,
                          borderColor: `${milestone.color}55`,
                          color: milestone.color,
                        }}
                      >
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        <span>Unlocked</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/10 text-[9.5px] font-mono font-bold uppercase text-slate-400 shrink-0">
                        <Lock className="w-2.5 h-2.5" />
                        <span>Locked</span>
                      </span>
                    )}
                  </div>

                  <p className="relative z-10 text-[11px] text-slate-400 leading-relaxed">
                    {LEVEL_MILESTONE_SUBTITLES[milestone.minLevel] ||
                      'Permanent lifetime progression title.'}
                  </p>
                </article>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed px-0.5">
            Lifetime XP never resets. Every decade level (Lv. 10, 20, 30, …) triggers a celebration milestone, and your energy wave theme reflects{' '}
            <span className="text-slate-200 font-semibold capitalize">{activeCoatKey}</span>{' '}
            styling.
          </p>
        </section>

        {/* Section 3: HOW YOU EARN XP (Clean 2-Column Action Table) */}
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
      </main>
    </div>,
    document.body
  );
};
