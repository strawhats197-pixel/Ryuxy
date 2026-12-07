import React, {useEffect, useState} from 'react';
import {computeEffectiveSeasonalRank, computeEffectiveXp, computeLifetimeLevel} from '../services/appMeta';
import {StaffRole, XpStats} from '../types/anime';
import {RankCrest, RankCrestKey, normalizeRankCrestKey} from './RankCrest';

interface LaunchCrestOverlayProps {
  authReady: boolean;
  appLocked: boolean;
  enabled: boolean;
  dataSaver: boolean;
  userRole: StaffRole;
  isOwner?: boolean;
  isAdmin?: boolean;
  xpStats: XpStats;
  watchlistStats?: {
    episodesWatched?: number;
    chaptersRead?: number;
    moviesWatched?: number;
    completedCount?: number;
    arenaXp?: number;
  };
}

const RANK_CREST_ACCENTS: Record<
  RankCrestKey,
  {primary: string; secondary: string; badgeText: string}
> = {
  monarch: {
    primary: '#FBBF24',
    secondary: '#E11D48',
    badgeText: 'SOVEREIGN MONARCH',
  },
  sentinel: {
    primary: '#38BDF8',
    secondary: '#6366F1',
    badgeText: 'ASTRAL SENTINEL',
  },
  spark: {
    primary: '#E2E8F0',
    secondary: '#94A3B8',
    badgeText: 'SPARK',
  },
  ember: {
    primary: '#FB923C',
    secondary: '#D97706',
    badgeText: 'EMBER',
  },
  flame: {
    primary: '#F97316',
    secondary: '#FBBF24',
    badgeText: 'FLAME',
  },
  nova: {
    primary: '#E11D48',
    secondary: '#EC4899',
    badgeText: 'NOVA',
  },
  eclipse: {
    primary: '#8B5CF6',
    secondary: '#6366F1',
    badgeText: 'ECLIPSE',
  },
  celestial: {
    primary: '#38BDF8',
    secondary: '#A855F7',
    badgeText: 'CELESTIAL',
  },
  transcendent: {
    primary: '#F59E0B',
    secondary: '#38BDF8',
    badgeText: 'TRANSCENDENT',
  },
};

export const LaunchCrestOverlay: React.FC<LaunchCrestOverlayProps> = ({
  authReady,
  appLocked,
  enabled,
  dataSaver,
  userRole,
  isOwner,
  isAdmin,
  xpStats,
  watchlistStats,
}) => {
  const [phase, setPhase] = useState<'idle' | 'active' | 'fading' | 'done'>('idle');

  useEffect(() => {
    if (phase !== 'idle') return;
    if (!authReady || appLocked) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!enabled || dataSaver || prefersReduced) {
      setPhase('done');
      return;
    }

    setPhase('active');
    const fadeTimer = window.setTimeout(() => {
      setPhase('fading');
    }, 800);
    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, 1100);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [phase, authReady, appLocked, enabled, dataSaver]);

  if (phase === 'idle' || phase === 'done') return null;

  const isMonarch = Boolean(isOwner || userRole === 'owner' || userRole === 'monarch');
  const isSentinel =
    !isMonarch && Boolean(isAdmin || userRole === 'admin' || userRole === 'sentinel');

  const xpInput = {
    ...xpStats,
    episodesWatched: watchlistStats?.episodesWatched,
    chaptersRead: watchlistStats?.chaptersRead,
    moviesWatched: watchlistStats?.moviesWatched,
    completedCount: watchlistStats?.completedCount,
    arenaXp: watchlistStats?.arenaXp,
  };
  const effectiveXp = computeEffectiveXp(xpInput);
  const seasonalRank = computeEffectiveSeasonalRank(xpInput);
  const levelInfo = computeLifetimeLevel(effectiveXp.lifetimeXp);

  const crestKey: RankCrestKey = isMonarch
    ? 'monarch'
    : isSentinel
    ? 'sentinel'
    : normalizeRankCrestKey(seasonalRank.rank);

  const palette = RANK_CREST_ACCENTS[crestKey];
  const engravedTitle = isMonarch
    ? 'SOVEREIGN MONARCH'
    : isSentinel
    ? 'ASTRAL SENTINEL'
    : `${seasonalRank.rank.toUpperCase()} • LEVEL ${levelInfo.level}`;
  const subtitle = isMonarch
    ? 'RYUXY • SUPREME AUTHORITY'
    : isSentinel
    ? 'RYUXY • GUARDIAN PROTOCOL'
    : `SEASONAL TIER • ${effectiveXp.seasonalXp.toLocaleString()} XP`;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[120] pointer-events-none flex items-center justify-center overflow-hidden transition-opacity duration-300 ease-out ${
        phase === 'fading' ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Obsidian-glass backdrop */}
      <div
        className="absolute inset-0 bg-[#05070e]/88 backdrop-blur-md"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 48%, ${palette.primary}22 0%, ${palette.secondary}12 32%, rgba(5,7,14,0.94) 72%)`,
        }}
      />

      {/* Centered Stinger Stage */}
      <div className="relative flex flex-col items-center justify-center px-6 text-center select-none">
        {/* Radial shockwave pulse ring */}
        <div
          className="rx-launch-shockwave absolute w-40 h-40 rounded-full border-2 pointer-events-none"
          style={{
            borderColor: `${palette.primary}AA`,
            boxShadow: `0 0 36px ${palette.primary}66, inset 0 0 20px ${palette.secondary}44`,
          }}
        />

        {/* Rotating astrolabe tick ring */}
        <svg
          viewBox="0 0 180 180"
          className="rx-launch-astrolabe absolute w-44 h-44 pointer-events-none opacity-65"
        >
          <circle
            cx="90"
            cy="90"
            r="78"
            fill="none"
            stroke={palette.primary}
            strokeWidth="1"
            strokeDasharray="3 9"
            strokeOpacity="0.65"
          />
          <circle
            cx="90"
            cy="90"
            r="64"
            fill="none"
            stroke={palette.secondary}
            strokeWidth="1.25"
            strokeDasharray="16 12"
            strokeOpacity="0.45"
          />
        </svg>

        {/* Prestige RankCrest medallion with metallic foil glint sweep */}
        <div
          className="rx-launch-crest-in relative w-28 h-28 rounded-full flex items-center justify-center overflow-hidden"
          style={{
            background: `radial-gradient(circle at 35% 30%, ${palette.primary}30, rgba(9, 12, 21, 0.96) 76%)`,
            border: `1.5px solid ${palette.primary}88`,
            boxShadow: `0 0 42px -6px ${palette.primary}90, inset 0 1px 0 rgba(255,255,255,0.28)`,
          }}
        >
          <RankCrest rank={crestKey} className="w-[76px] h-[76px]" animated />
          <div className="rx-launch-glint absolute inset-y-0 -left-full w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent -skew-x-12 pointer-events-none" />
        </div>

        {/* Engraved metallic title */}
        <div className="rx-launch-title-in mt-5 space-y-1">
          <div
            className="font-display text-lg sm:text-xl font-black tracking-[0.22em] uppercase"
            style={{
              backgroundImage: `linear-gradient(135deg, #FFFFFF 12%, ${palette.primary} 55%, ${palette.secondary} 100%)`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: `drop-shadow(0 2px 14px ${palette.primary}55)`,
            }}
          >
            {engravedTitle}
          </div>
          <div className="text-[10px] sm:text-[11px] font-mono font-semibold tracking-[0.28em] uppercase text-slate-300/85">
            {subtitle}
          </div>
        </div>
      </div>
    </div>
  );
};
