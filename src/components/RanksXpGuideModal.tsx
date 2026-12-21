import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Play,
  RotateCcw,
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
import {
  COLLECTOR_EMBLEMS,
  CollectorEmblemKey,
  getCollectorEmblemMeta,
  getLevelEmblemKeyForLevel,
  RoleEmblemKey,
} from '../services/collectorEmblems';
import {getWaveEvolutionProfile} from '../services/part2Logic';
import {StaffRole, XpStats} from '../types/anime';
import {CollectorAvatarMedallion} from './CollectorAvatarMedallion';
import {CollectorEmblem, CollectorEmblemAssemblyStage} from './CollectorEmblem';
import {NavPerimeterEnergyWave, resolveUserWaveCoatKey} from './NavEnergyWave';
import {LevelTitlePill, StaffRoleBadge} from './SovereignRoleBadge';

interface RanksXpGuideModalProps {
  open: boolean;
  onClose: () => void;
  xpStats?: XpStats;
}

const XP_EARN_RULES = [
  {
    label: 'Episode Watched',
    detail: 'Anime & Cinema series episodes',
    value: '+40 XP / ep',
  },
  {
    label: 'Chapter Read',
    detail: 'Manga, Manhwa & Manhua chapters',
    value: '+35 XP / ch',
  },
  {
    label: 'Series Completion Bonus',
    detail: 'Awarded once per completed series',
    value: '+350 XP',
  },
  {
    label: 'Movie Completion Bonus',
    detail: 'Awarded once per completed film',
    value: '+180 XP',
  },
  {
    label: 'Rate a Title',
    detail: 'First-time score per title (1× only)',
    value: '+100 XP',
  },
  {
    label: 'Rate an Episode',
    detail: 'First-time score per episode (1× only)',
    value: '+25 XP',
  },
  {
    label: 'Daily Trivia Arena',
    detail: '4 regular (+15 XP) + 15s Boss (+40 XP)',
    value: 'Up to 100 XP / day',
  },
  {
    label: 'Community Link Approved',
    detail: 'Verified watch or read source',
    value: '+400 XP',
  },
  {
    label: 'Friend Referral',
    detail: 'Referrer +500 XP · Welcome bonus +250 XP',
    value: '+500 / +250 XP',
  },
  {
    label: '5-Day Streak Milestone Bonus',
    detail: 'Scales every 5 consecutive active days',
    value: 'Up to 450 XP',
  },
];

interface SovereignTierEntry {
  emblemKey: RoleEmblemKey;
  staffRole: StaffRole;
  sovereignSubtitle: string;
  lore: string;
}

const SOVEREIGN_TIERS: SovereignTierEntry[] = [
  {
    emblemKey: 'monarch',
    staffRole: 'monarch',
    sovereignSubtitle: 'SUPREME ARCHITECT',
    lore: 'Founder authority governing Sentinel appointments, global spotlights, and the Imperial Monarch crest.',
  },
  {
    emblemKey: 'sentinel',
    staffRole: 'sentinel',
    sovereignSubtitle: 'SOVEREIGN GUARDIAN',
    lore: 'Appointed guardian verifying community watch/read links, curating drops, and protecting vault harmony.',
  },
];

const LEVEL_MILESTONE_SUBTITLES: Record<number, string> = {
  1: 'Opening chapter of your permanent anime & manga archive.',
  25: 'Charting wider horizons across series, films, and genres.',
  50: 'Eyes open to the full archive — sharp seasonal instinct and devoted mastery.',
  75: 'Battle-tested collector standing firm across hundreds of entries.',
  100: 'Century milestone forged by consistent completion and mastery.',
  150: 'Commanding vast archives with unrivaled dedication.',
  199: 'Peak permanent title — beyond limits, etching your legend forever.',
};

const HudCornerBrackets: React.FC<{color: string; size?: number}> = ({
  color,
  size = 11,
}) => (
  <>
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-2 left-2"
      style={{
        width: size,
        height: size,
        borderTop: `1.5px solid ${color}`,
        borderLeft: `1.5px solid ${color}`,
        borderTopLeftRadius: 3,
      }}
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute top-2 right-2"
      style={{
        width: size,
        height: size,
        borderTop: `1.5px solid ${color}`,
        borderRight: `1.5px solid ${color}`,
        borderTopRightRadius: 3,
      }}
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-2 left-2"
      style={{
        width: size,
        height: size,
        borderBottom: `1.5px solid ${color}`,
        borderLeft: `1.5px solid ${color}`,
        borderBottomLeftRadius: 3,
      }}
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute bottom-2 right-2"
      style={{
        width: size,
        height: size,
        borderBottom: `1.5px solid ${color}`,
        borderRight: `1.5px solid ${color}`,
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
    preferences,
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
  const activeLevelEmblemKey = getLevelEmblemKeyForLevel(lifetime.level);
  const activeLevelEmblem = getCollectorEmblemMeta(activeLevelEmblemKey);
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

  const activeHeroEmblemKey: CollectorEmblemKey = activeSovereign
    ? activeSovereign.emblemKey
    : activeLevelEmblemKey;
  const activeHeroEmblem = getCollectorEmblemMeta(activeHeroEmblemKey);

  const [previewEmblemKey, setPreviewEmblemKey] = useState<CollectorEmblemKey | null>(null);
  const [previewReplayKey, setPreviewReplayKey] = useState(0);

  const openEmblemPreview = (key: CollectorEmblemKey) => {
    setPreviewEmblemKey(key);
    setPreviewReplayKey((prev) => prev + 1);
  };

  useEffect(() => {
    if (open) {
      setPreviewEmblemKey(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !previewEmblemKey || typeof document === 'undefined') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevDocOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevDocOverflow;
    };
  }, [open, previewEmblemKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewEmblemKey) {
          setPreviewEmblemKey(null);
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
  }, [open, onClose, previewEmblemKey]);

  if (!open || typeof document === 'undefined') return null;

  const activeCoatKey = resolveUserWaveCoatKey({
    uid: user?.uid,
    role: userRole,
    isOwner: isMonarchAccount,
    isAdmin: isSentinelAccount || isAdmin,
    sentinelUids,
    staffSettings,
    lifetimeLevel: lifetime.level,
    waveStyle: preferences.navWaveStyle === 'level' ? 'level' : 'role',
  });

  const displayName = user
    ? currentUserProfile.displayName || user.displayName || 'Collector'
    : 'Guest Collector';

  const isHeldSovereign = (tier: SovereignTierEntry) => {
    if (tier.emblemKey === 'monarch') return isMonarchAccount;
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

  const previewMeta = previewEmblemKey ? COLLECTOR_EMBLEMS[previewEmblemKey] : null;
  const previewWaveProfile = previewEmblemKey
    ? getWaveEvolutionProfile(previewEmblemKey)
    : null;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 w-full max-w-full min-w-0 box-border bg-[#06080F] text-white overflow-x-hidden ${
        previewEmblemKey ? 'overflow-hidden' : 'overflow-y-auto'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Levels & XP Guide"
    >
      {/* Ambient Top Radial Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: `radial-gradient(ellipse 78% 34% at 50% 0%, ${activeHeroEmblem.midHex}1c 0%, ${activeHeroEmblem.deepHex}0d 46%, transparent 78%)`,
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
        className="relative z-10 w-full max-w-4xl mx-auto min-w-0 box-border px-3 sm:px-6 py-4 sm:py-6 space-y-6"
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
              border: `1px solid ${activeHeroEmblem.rimRgba}`,
              boxShadow: `0 12px 28px -18px ${activeHeroEmblem.glowRgba}`,
            }}
          >
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
              <Sparkles
                className="w-3 h-3 shrink-0"
                style={{color: activeHeroEmblem.midHex}}
              />
              <span className="truncate">Active Emblem</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 min-w-0">
              <CollectorEmblem
                emblemKey={activeHeroEmblemKey}
                sizePx={30}
                crisp
                className="shrink-0"
              />
              <div className="min-w-0">
                <div
                  className={`font-display text-xs sm:text-sm font-extrabold uppercase tracking-wide truncate bg-gradient-to-r ${activeHeroEmblem.titleGradientClass} bg-clip-text text-transparent`}
                >
                  {activeSovereign
                    ? activeHeroEmblem.title
                    : `Lv. ${lifetime.level} · ${levelMeta.title}`}
                </div>
                <div className="text-[10px] font-mono text-slate-400 tabular-nums truncate">
                  {activeHeroEmblem.materialName}
                </div>
              </div>
            </div>
          </div>

          {/* Lifetime Level */}
          <div className="relative overflow-hidden rounded-2xl bg-[#0A0E19] border border-white/10 px-2.5 sm:px-4 py-3 min-w-0 box-border flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1 min-w-0">
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1 truncate">
                <Star className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">Level</span>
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

        {/* Unified Live Emblem Assembly & Color-Matched Aura Preview Overlay (Portaled to document.body above Sticky Header & Ryu) */}
        {previewEmblemKey &&
          previewMeta &&
          previewWaveProfile &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Live Emblem and Aura Preview for ${previewMeta.title}`}
              onClick={() => setPreviewEmblemKey(null)}
              className="fixed inset-0 z-[260] flex flex-col items-center justify-center p-3.5 sm:p-5 bg-[#04060c]/92 backdrop-blur-md animate-[fadeIn_160ms_ease-out]"
              style={{
                paddingTop: 'max(env(safe-area-inset-top, 0px), 1rem)',
                paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 1rem)',
              }}
            >
              <section
                onClick={(e) => e.stopPropagation()}
                className="relative overflow-y-auto overflow-x-hidden rounded-2xl bg-[#080B14] p-4 sm:p-5 w-full max-w-lg min-w-0 box-border shadow-2xl max-h-full"
                style={{
                  border: `1px solid ${previewMeta.rimRgba}`,
                  boxShadow: `0 24px 60px -16px ${previewMeta.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.08)`,
                }}
              >
                <HudCornerBrackets color={previewMeta.rimRgba} size={12} />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `radial-gradient(ellipse 75% 55% at 50% 8%, ${previewMeta.midHex}22 0%, ${previewMeta.deepHex}0d 45%, transparent 74%)`,
                  }}
                />

                {/* Top Action Row: Back to Levels + Close X */}
                <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => setPreviewEmblemKey(null)}
                    className="min-h-[34px] px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                    <span>Back to Levels</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewEmblemKey(null)}
                    aria-label="Close Live Preview"
                    className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/15 border border-white/15 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Title & Material Header */}
                <div className="relative z-10 mb-3">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-slate-400">
                    {previewMeta.kind === 'role'
                      ? 'Sovereign Role Emblem & Aura'
                      : `Lv. ${previewMeta.minLevel}+ Milestone Emblem & Aura`}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-0.5">
                    <h3
                      className={`font-display text-lg sm:text-xl font-black uppercase tracking-wider bg-gradient-to-r ${previewMeta.titleGradientClass} bg-clip-text text-transparent`}
                    >
                      {previewMeta.title}
                    </h3>
                    <span
                      className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border"
                      style={{
                        backgroundColor: previewMeta.surfaceTintRgba,
                        borderColor: previewMeta.rimRgba,
                        color: previewMeta.lightHex,
                      }}
                    >
                      {previewMeta.materialName}
                    </span>
                  </div>
                </div>

                {/* Part A: Bespoke 60fps Emblem Assembly Stage + Replay */}
                <div className="relative z-10 rounded-2xl bg-[#05070D]/90 border border-white/[0.07] pt-5 pb-4 px-4 flex flex-col items-center text-center gap-2.5 overflow-visible">
                  <div className="flex items-center justify-center overflow-visible py-1">
                    <CollectorEmblemAssemblyStage
                      emblemKey={previewEmblemKey}
                      sizePx={124}
                      playKey={previewReplayKey}
                      reducedMotion={preferences.dataSaver}
                    />
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <div className="text-[11px] font-semibold text-slate-200">
                      {previewMeta.insigniaLabel}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {previewMeta.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewReplayKey((prev) => prev + 1)}
                    className="mt-0.5 min-h-[34px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-[11px] font-semibold text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Replay Assembly</span>
                  </button>
                </div>

                {/* Part B: Live Color-Matched PFP Ring & Nav Wave Preview */}
                <div className="relative z-10 mt-3.5 rounded-2xl bg-[#0A0E19]/90 border border-white/[0.07] p-3.5 space-y-3 overflow-visible">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-slate-400">
                      Live PFP Aura &amp; Navigation Wave
                    </span>
                    <span
                      className="text-[10px] font-mono tabular-nums text-right"
                      style={{color: previewMeta.lightHex}}
                    >
                      {previewWaveProfile.strands}{' '}
                      {previewWaveProfile.strands === 1 ? 'strand' : 'strands'}
                      {previewWaveProfile.tabStrands < previewWaveProfile.strands
                        ? ` · ${previewWaveProfile.tabStrands} tab`
                        : ''}
                      {previewWaveProfile.effectLabel
                        ? ` · ${previewWaveProfile.effectLabel}`
                        : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 min-w-0 overflow-visible">
                    <div className="relative shrink-0 overflow-visible p-3">
                      <CollectorAvatarMedallion
                        avatarUrl={user ? activeAvatarUrl : null}
                        displayName={displayName}
                        sizeClass="w-16 h-16"
                        role={
                          previewEmblemKey === 'monarch'
                            ? 'monarch'
                            : previewEmblemKey === 'sentinel'
                            ? 'sentinel'
                            : 'member'
                        }
                        isOwner={previewEmblemKey === 'monarch'}
                        isAdmin={previewEmblemKey === 'sentinel'}
                        lifetimeLevel={previewMeta.minLevel ?? lifetime.level}
                        isSignedIn
                        coatKey={previewEmblemKey}
                        energyWaveEnabled
                        waveSize="lg"
                        showEmblemBadge={false}
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-white truncate">
                          {displayName}
                        </span>
                        {previewEmblemKey === 'monarch' || previewEmblemKey === 'sentinel' ? (
                          <StaffRoleBadge
                            role={previewEmblemKey}
                            isOwnerFlag={previewEmblemKey === 'monarch'}
                            isAdminFlag={previewEmblemKey === 'sentinel'}
                            size="xs"
                          />
                        ) : (
                          <LevelTitlePill
                            level={previewMeta.minLevel ?? 1}
                            title={previewMeta.title}
                            color={previewMeta.midHex}
                            size="xs"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        Synced obsidian &amp; {previewMeta.materialName.toLowerCase()} electric ring around your profile avatar and active nav bar.
                      </p>
                    </div>
                  </div>

                  {/* Live Perimeter Energy Wave Strip Preview — overflow-visible so top undulating waves render unclipped */}
                  <div className="relative mt-4 h-11 rounded-full overflow-visible bg-[#060911]/95 border border-white/[0.06]">
                    <NavPerimeterEnergyWave coatKey={previewEmblemKey} enabled />
                    <div className="relative z-20 h-full flex items-center justify-center text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-white/95 px-3 text-center">
                      {previewMeta.title} Navigation Energy Wave
                    </div>
                  </div>
                </div>
              </section>
            </div>,
            document.body
          )}

        {/* Section 1 (FIRST): NAMED LEVEL MILESTONES (Lv. 1 Newbie → Lv. 199+ Transcended) */}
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
              className="min-h-[32px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Decade Celebration</span>
            </button>
          </div>

          {/* Progress toward next Named Title */}
          <div
            className="rounded-2xl bg-[#0A0E19] p-3.5 sm:p-4 space-y-2.5"
            style={{
              border: `1px solid ${activeLevelEmblem.rimRgba}`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <CollectorEmblem emblemKey={activeLevelEmblemKey} sizePx={24} crisp />
                <LevelTitlePill
                  level={lifetime.level}
                  title={levelMeta.title}
                  color={activeLevelEmblem.midHex}
                  size="sm"
                />
                <span className="text-slate-400 text-[11px] font-mono tabular-nums">
                  {totalXp.toLocaleString()} XP total
                </span>
              </div>
              {nextTitleMeta ? (
                <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                  Next:{' '}
                  <strong style={{color: nextTitleMeta.color}}>
                    Lv. {nextTitleMeta.minLevel} {nextTitleMeta.title}
                  </strong>{' '}
                  ({Math.max(1, nextTitleMeta.minLevel - lifetime.level)} lvls)
                </span>
              ) : (
                <span className="text-[11px] font-mono font-bold text-amber-200">
                  Max Title Unlocked · Levels scale forever
                </span>
              )}
            </div>
            <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressToNextTitlePct}%`,
                  background: `linear-gradient(90deg, ${activeLevelEmblem.deepHex}, ${activeLevelEmblem.midHex}, ${activeLevelEmblem.lightHex})`,
                  boxShadow: `0 0 12px ${activeLevelEmblem.glowRgba}`,
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {LEVEL_MILESTONE_TITLES.map((milestone) => {
              const emblemKey = getLevelEmblemKeyForLevel(milestone.minLevel);
              const meta = getCollectorEmblemMeta(emblemKey);
              const unlocked = lifetime.level >= milestone.minLevel;
              const isCurrent = levelMeta.minLevel === milestone.minLevel;
              const requiredXp = getCumulativeXpForLevel(milestone.minLevel);

              return (
                <article
                  key={milestone.minLevel}
                  className="relative overflow-hidden rounded-2xl bg-[#080B14] p-3.5 box-border flex flex-col justify-between gap-3 transition-colors"
                  style={{
                    border: isCurrent
                      ? `1px solid ${meta.rimRgba}`
                      : unlocked
                      ? `1px solid rgba(255,255,255,0.12)`
                      : '1px solid rgba(255,255,255,0.07)',
                    boxShadow: isCurrent
                      ? `0 14px 32px -20px ${meta.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.08)`
                      : 'inset 0 1px 0 rgba(255,255,255,0.04)',
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `radial-gradient(ellipse 75% 58% at 14% 12%, ${meta.midHex}${
                        isCurrent ? '1d' : unlocked ? '11' : '08'
                      } 0%, transparent 72%)`,
                    }}
                  />

                  <div className="relative z-10 flex items-center gap-3 min-w-0">
                    <div className={!unlocked ? 'opacity-80' : ''}>
                      <CollectorEmblem
                        emblemKey={emblemKey}
                        sizePx={50}
                        showAmbientGlow={isCurrent}
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-slate-400 tabular-nums truncate">
                          Lv. {milestone.minLevel}+ · {requiredXp.toLocaleString()} XP
                        </span>
                      </div>
                      <h3
                        className={`font-display text-base font-black uppercase tracking-wider truncate bg-gradient-to-r ${meta.titleGradientClass} bg-clip-text text-transparent`}
                      >
                        {milestone.title}
                      </h3>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {meta.materialName}
                      </div>
                    </div>
                  </div>

                  <p className="relative z-10 text-[11px] text-slate-400 leading-relaxed">
                    {LEVEL_MILESTONE_SUBTITLES[milestone.minLevel] || meta.description}
                  </p>

                  <div className="relative z-10 flex items-center justify-between gap-2 pt-0.5">
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[9.5px] font-mono font-bold uppercase text-emerald-200 shrink-0">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        <span>Current</span>
                      </span>
                    ) : unlocked ? (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold uppercase border shrink-0"
                        style={{
                          backgroundColor: meta.surfaceTintRgba,
                          borderColor: meta.rimRgba,
                          color: meta.lightHex,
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

                    <button
                      type="button"
                      onClick={() => openEmblemPreview(emblemKey)}
                      aria-label={`Preview ${milestone.title} emblem and aura`}
                      className="min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer shrink-0 hover:brightness-115"
                      style={{
                        backgroundColor: meta.surfaceTintRgba,
                        borderColor: meta.rimRgba,
                        color: meta.lightHex,
                      }}
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>Preview</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed px-0.5">
            XP never resets. Every Named Level unlocks its circular jewel-metal emblem and syncs your PFP &amp; navigation energy waves — currently active:{' '}
            <span className="text-slate-200 font-semibold capitalize">{activeCoatKey}</span>.
          </p>
        </section>

        {/* Section 2 (SECOND): SOVEREIGN ROLES — Monarch & Sentinel (Compact Luxury Cards) */}
        <section aria-label="Sovereign Roles" className="space-y-3 w-full max-w-full min-w-0">
          <div className="flex items-center gap-2.5 px-0.5 min-w-0">
            <Crown className="w-4 h-4 text-amber-300 shrink-0" />
            <h2 className="text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.18em] text-amber-200 truncate">
              Sovereign Roles — Monarch &amp; Sentinel
            </h2>
            <div className="flex-1 h-px bg-gradient-to-r from-amber-300/35 to-transparent" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {SOVEREIGN_TIERS.map((tier) => {
              const meta = getCollectorEmblemMeta(tier.emblemKey);
              const held = isHeldSovereign(tier);
              const isPreviewing = previewEmblemKey === tier.emblemKey;

              return (
                <article
                  key={tier.emblemKey}
                  className="relative overflow-hidden rounded-2xl bg-[#080B14] px-4 py-3.5 w-full max-w-full min-w-0 box-border transition-colors"
                  style={{
                    border:
                      held || isPreviewing
                        ? `1px solid ${meta.rimRgba}`
                        : '1px solid rgba(255,255,255,0.11)',
                    boxShadow: held
                      ? `0 16px 36px -22px ${meta.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.08)`
                      : `0 12px 28px -22px ${meta.glowRgba}`,
                  }}
                >
                  <HudCornerBrackets color={meta.rimRgba} size={10} />

                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background: `radial-gradient(ellipse 60% 80% at 14% 50%, ${meta.midHex}1b 0%, ${meta.deepHex}0a 48%, transparent 76%)`,
                    }}
                  />

                  <div className="relative z-10 flex items-center gap-3.5 min-w-0">
                    <div className="shrink-0 flex items-center justify-center">
                      <CollectorEmblem
                        emblemKey={tier.emblemKey}
                        sizePx={62}
                        showAmbientGlow
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          data-testid={`sovereign-role-badge-${tier.emblemKey}`}
                          className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-[0.14em] border"
                          style={{
                            backgroundColor: meta.surfaceTintRgba,
                            borderColor: meta.rimRgba,
                            color: meta.lightHex,
                          }}
                        >
                          {tier.sovereignSubtitle}
                        </span>
                        {held && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/18 border border-emerald-400/40 text-[9px] font-mono font-bold uppercase text-emerald-200">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            <span>Active</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <h3
                          className={`font-display text-lg font-black uppercase tracking-[0.12em] bg-gradient-to-r ${meta.titleGradientClass} bg-clip-text text-transparent`}
                        >
                          {meta.title}
                        </h3>
                        <span className="text-[10px] font-mono text-slate-400 truncate hidden sm:inline">
                          {meta.materialName}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-300/90 leading-snug line-clamp-2">
                        {tier.lore}
                      </p>

                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => openEmblemPreview(tier.emblemKey)}
                          className="min-h-[30px] px-3 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer hover:brightness-115"
                          style={{
                            backgroundColor: meta.surfaceTintRgba,
                            borderColor: meta.rimRgba,
                            color: meta.lightHex,
                          }}
                        >
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>Preview Emblem &amp; Aura</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Section 3 (THIRD): HOW YOU EARN XP (Clean 2-Column Action Table) */}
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
