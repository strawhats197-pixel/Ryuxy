import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  computeEffectiveSeasonalRank,
  computeEffectiveXp,
  computeLifetimeLevel,
  readCachedLaunchCrest,
} from '../services/appMeta';
import {StaffRole, XpStats} from '../types/anime';
import {RankCrest, RankCrestKey, normalizeRankCrestKey} from './RankCrest';

interface LaunchCrestOverlayProps {
  authReady?: boolean;
  appLocked?: boolean;
  enabled?: boolean;
  dataSaver?: boolean;
  userRole: StaffRole;
  isOwner?: boolean;
  isAdmin?: boolean;
  xpStats: XpStats;
  onComplete?: () => void;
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
    primary: '#2DD4BF',
    secondary: '#8B5CF6',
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
    primary: '#FBBF24',
    secondary: '#34D399',
    badgeText: 'TRANSCENDENT',
  },
};

export const LaunchCrestOverlay: React.FC<LaunchCrestOverlayProps> = ({
  authReady = false,
  appLocked = false,
  enabled = true,
  dataSaver = false,
  userRole,
  isOwner,
  isAdmin,
  xpStats,
  onComplete,
  watchlistStats,
}) => {
  const [cachedCrest] = useState(() => readCachedLaunchCrest());
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);
  const dismissedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const dismissNow = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setFading(true);
    setVisible(false);
    onCompleteRef.current?.();
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cachedDisabled = cachedCrest && (!cachedCrest.launchCrestEnabled || cachedCrest.dataSaver);
    if (!enabled || dataSaver || cachedDisabled || prefersReduced) {
      dismissNow();
      return;
    }

    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, 2100);

    const doneTimer = window.setTimeout(() => {
      dismissNow();
    }, 2400);

    const watchdogTimer = window.setTimeout(() => {
      dismissNow();
    }, 2750);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      window.clearTimeout(watchdogTimer);
    };
  }, [cachedCrest, dataSaver, dismissNow, enabled]);

  if (!visible || appLocked || !enabled || dataSaver) return null;
  if (cachedCrest && (!cachedCrest.launchCrestEnabled || cachedCrest.dataSaver)) return null;

  const xpInput = {
    ...xpStats,
    episodesWatched: watchlistStats?.episodesWatched,
    chaptersRead: watchlistStats?.chaptersRead,
    moviesWatched: watchlistStats?.moviesWatched,
    completedCount: watchlistStats?.completedCount,
    arenaXp: watchlistStats?.arenaXp,
  };
  const liveXp = computeEffectiveXp(xpInput);
  const liveRank = computeEffectiveSeasonalRank(xpInput);
  const liveLevel = computeLifetimeLevel(liveXp.lifetimeXp);

  // Use live state once Firebase auth resolves; at 0ms boot use synchronous ryuxy_cached_crest
  const useLive = authReady || !cachedCrest;
  const isMonarch = useLive
    ? Boolean(isOwner || userRole === 'owner' || userRole === 'monarch')
    : Boolean(
        cachedCrest?.isOwner ||
          cachedCrest?.role === 'owner' ||
          cachedCrest?.role === 'monarch'
      );
  const isSentinel =
    !isMonarch &&
    (useLive
      ? Boolean(isAdmin || userRole === 'admin' || userRole === 'sentinel')
      : Boolean(
          cachedCrest?.isAdmin ||
            cachedCrest?.role === 'admin' ||
            cachedCrest?.role === 'sentinel'
        ));

  const resolvedRankName = useLive ? liveRank.rank : cachedCrest?.rank || 'Spark';
  const resolvedLevel = useLive ? liveLevel.level : cachedCrest?.level || 1;
  const resolvedSeasonalXp = useLive ? liveXp.seasonalXp : cachedCrest?.seasonalXp || 0;

  const crestKey: RankCrestKey = isMonarch
    ? 'monarch'
    : isSentinel
    ? 'sentinel'
    : normalizeRankCrestKey(resolvedRankName);

  const palette = RANK_CREST_ACCENTS[crestKey];
  const engravedTitle = isMonarch
    ? 'SOVEREIGN MONARCH'
    : isSentinel
    ? 'ASTRAL SENTINEL'
    : `${resolvedRankName.toUpperCase()} • LEVEL ${resolvedLevel}`;
  const subtitle = isMonarch
    ? 'RYUXY • SUPREME AUTHORITY'
    : isSentinel
    ? 'RYUXY • GUARDIAN PROTOCOL'
    : `SEASONAL TIER • ${resolvedSeasonalXp.toLocaleString()} XP`;

  return (
    <div
      role="button"
      tabIndex={-1}
      aria-label="Skip launch animation"
      onClick={dismissNow}
      className={`fixed inset-0 z-[120] flex items-center justify-center overflow-hidden transition-opacity duration-300 ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100 cursor-pointer'
      }`}
    >
      {/* Pure GPU dark obsidian radial backdrop (zero backdrop-blur for 0ms 60fps cold boot) */}
      <div
        className="absolute inset-0 bg-[#05070e]"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 48%, ${palette.primary}22 0%, ${palette.secondary}14 34%, rgba(5,7,14,0.97) 72%)`,
        }}
      />

      {/* Centered Stinger Stage */}
      <div className="relative flex flex-col items-center justify-center px-6 text-center select-none">
        {/* Radial shockwave pulse ring */}
        <div
          className="rx-launch-shockwave absolute w-40 h-40 rounded-full border-2 pointer-events-none"
          style={{
            borderColor: `${palette.primary}AA`,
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
            background: `radial-gradient(circle at 35% 30%, ${palette.primary}30, rgba(9, 12, 21, 0.98) 76%)`,
            border: `1.5px solid ${palette.primary}88`,
            boxShadow: `0 0 28px -6px ${palette.primary}80, inset 0 1px 0 rgba(255,255,255,0.28)`,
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
