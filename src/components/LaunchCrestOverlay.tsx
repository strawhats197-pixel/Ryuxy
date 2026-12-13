import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  computeEffectiveSeasonalRank,
  computeEffectiveXp,
  computeLifetimeLevel,
  readCachedLaunchCrest,
} from '../services/appMeta';
import {
  COLD_BOOT_STORAGE_KEY,
  CREST_ASSEMBLY_TIMINGS,
  CREST_THEME_PALETTES,
  RankCrestKey,
  hasColdBootPlayed,
  markColdBootPlayed,
  normalizeRankCrestKey,
} from '../services/crestEmblems';
import {StaffRole, XpStats} from '../types/anime';
import {CrestAssemblyStage} from './CrestAssemblyStage';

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

export {COLD_BOOT_STORAGE_KEY, hasColdBootPlayed, markColdBootPlayed};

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
  const [alreadyPlayedOnMount] = useState(() => hasColdBootPlayed());
  const [visible, setVisible] = useState(() => !alreadyPlayedOnMount);
  const [fading, setFading] = useState(false);
  const dismissedRef = useRef(alreadyPlayedOnMount);
  const enabledRef = useRef(enabled);
  const dataSaverRef = useRef(dataSaver);
  const cachedDisabledRef = useRef(
    Boolean(cachedCrest && (!cachedCrest.launchCrestEnabled || cachedCrest.dataSaver))
  );
  enabledRef.current = enabled;
  dataSaverRef.current = dataSaver;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const fadeTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);

  const clearLaunchTimers = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (doneTimerRef.current !== null) {
      window.clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const dismissNow = useCallback(() => {
    clearLaunchTimers();
    markColdBootPlayed();
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setFading(true);
    setVisible(false);
    onCompleteRef.current?.();
  }, [clearLaunchTimers]);

  useEffect(() => {
    if (alreadyPlayedOnMount || hasColdBootPlayed()) {
      dismissedRef.current = true;
      setVisible(false);
      onCompleteRef.current?.();
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!enabledRef.current || dataSaverRef.current || cachedDisabledRef.current || prefersReduced) {
      dismissNow();
      return;
    }

    markColdBootPlayed();

    fadeTimerRef.current = window.setTimeout(() => {
      fadeTimerRef.current = null;
      setFading(true);
    }, CREST_ASSEMBLY_TIMINGS.fadeOutStartMs);

    doneTimerRef.current = window.setTimeout(() => {
      doneTimerRef.current = null;
      dismissNow();
    }, CREST_ASSEMBLY_TIMINGS.totalDurationMs);

    watchdogTimerRef.current = window.setTimeout(() => {
      watchdogTimerRef.current = null;
      dismissNow();
    }, CREST_ASSEMBLY_TIMINGS.totalDurationMs + 350);

    return () => {
      clearLaunchTimers();
    };
    // Mount-only lifecycle: parent auth/profile updates or background resume must never re-arm timers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (alreadyPlayedOnMount || !visible || appLocked || !enabled || dataSaver) return null;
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

  // Preserve consistent crest throughout the 2.4s stinger when cached at 0ms boot
  const useLive = !cachedCrest && authReady;
  const isMonarch = useLive
    ? Boolean(isOwner || userRole === 'owner' || userRole === 'monarch')
    : Boolean(
        cachedCrest
          ? cachedCrest.isOwner || cachedCrest.role === 'owner' || cachedCrest.role === 'monarch'
          : isOwner || userRole === 'owner' || userRole === 'monarch'
      );
  const isSentinel =
    !isMonarch &&
    (useLive
      ? Boolean(isAdmin || userRole === 'admin' || userRole === 'sentinel')
      : Boolean(
          cachedCrest
            ? cachedCrest.isAdmin || cachedCrest.role === 'admin' || cachedCrest.role === 'sentinel'
            : isAdmin || userRole === 'admin' || userRole === 'sentinel'
        ));

  const resolvedRankName = useLive ? liveRank.rank : cachedCrest?.rank || liveRank.rank || 'Spark';
  const resolvedLevel = useLive ? liveLevel.level : cachedCrest?.level || liveLevel.level || 1;
  const resolvedSeasonalXp = useLive
    ? liveXp.seasonalXp
    : cachedCrest?.seasonalXp ?? liveXp.seasonalXp ?? 0;

  const crestKey: RankCrestKey = isMonarch
    ? 'monarch'
    : isSentinel
    ? 'sentinel'
    : normalizeRankCrestKey(resolvedRankName);

  const palette = CREST_THEME_PALETTES[crestKey];
  const engravedTitle = isMonarch
    ? 'MONARCH'
    : isSentinel
    ? 'SENTINEL'
    : `${resolvedRankName.toUpperCase()} • LEVEL ${resolvedLevel}`;
  const subtitle = isMonarch
    ? 'RYUXY • SOVEREIGN ARCHITECT'
    : isSentinel
    ? 'RYUXY • SOVEREIGN GUARDIAN'
    : `SEASONAL TIER • ${resolvedSeasonalXp.toLocaleString()} XP`;

  return (
    <div
      role="button"
      tabIndex={-1}
      aria-label="Skip launch animation"
      data-testid="launch-crest-overlay"
      onClick={dismissNow}
      className={`fixed inset-0 z-[120] flex items-center justify-center overflow-hidden transition-opacity duration-300 ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100 cursor-pointer'
      }`}
      style={{
        backgroundColor: '#040407',
        backgroundImage:
          crestKey === 'monarch'
            ? 'radial-gradient(circle at 50% 42%, rgba(251, 191, 36, 0.24) 0%, rgba(225, 29, 72, 0.14) 28%, rgba(8, 8, 12, 0.94) 56%, #040407 88%)'
            : crestKey === 'sentinel'
            ? 'radial-gradient(circle at 50% 42%, rgba(20, 184, 166, 0.22) 0%, rgba(139, 92, 246, 0.14) 28%, rgba(7, 9, 14, 0.94) 56%, #040407 88%)'
            : crestKey === 'transcendent'
            ? 'radial-gradient(circle at 50% 42%, rgba(251, 191, 36, 0.24) 0%, rgba(56, 189, 248, 0.16) 28%, rgba(7, 9, 15, 0.94) 56%, #040407 88%)'
            : `radial-gradient(circle at 50% 42%, ${palette.primary}28 0%, ${palette.secondary}18 28%, #06070a 56%, #040407 88%)`,
      }}
    >
      {/* Centered 256px 4-Stage COD Prestige Emblem Assembly Showcase */}
      <div className="relative flex flex-col items-center justify-center px-6 text-center bg-transparent overflow-visible select-none">
        <CrestAssemblyStage
          crestKey={crestKey}
          sizeClass="w-64 h-64 bg-transparent"
        />

        {/* Engraved metallic title revealing into Sovereign Ignition */}
        <div className="rx-launch-title-in mt-6 space-y-1.5">
          <div
            className="font-display text-xl sm:text-2xl font-black tracking-[0.24em] uppercase"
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
