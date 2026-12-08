import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  computeEffectiveSeasonalRank,
  computeEffectiveXp,
  computeLifetimeLevel,
  readCachedLaunchCrest,
} from '../services/appMeta';
import {
  CREST_ASSEMBLY_TIMINGS,
  CREST_THEME_PALETTES,
  RankCrestKey,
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

export const COLD_BOOT_STORAGE_KEY = 'ryuxy_cold_boot_played';

export function hasColdBootPlayed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(COLD_BOOT_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markColdBootPlayed(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(COLD_BOOT_STORAGE_KEY, '1');
  } catch {
    // Ignore storage restriction errors
  }
}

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
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const dismissNow = useCallback(() => {
    markColdBootPlayed();
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setFading(true);
    setVisible(false);
    onCompleteRef.current?.();
  }, []);

  useEffect(() => {
    if (alreadyPlayedOnMount) {
      setVisible(false);
      onCompleteRef.current?.();
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cachedDisabled = cachedCrest && (!cachedCrest.launchCrestEnabled || cachedCrest.dataSaver);
    if (!enabled || dataSaver || cachedDisabled || prefersReduced) {
      dismissNow();
      return;
    }

    markColdBootPlayed();

    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, CREST_ASSEMBLY_TIMINGS.fadeOutStartMs);

    const doneTimer = window.setTimeout(() => {
      dismissNow();
    }, CREST_ASSEMBLY_TIMINGS.totalDurationMs);

    const watchdogTimer = window.setTimeout(() => {
      dismissNow();
    }, CREST_ASSEMBLY_TIMINGS.totalDurationMs + 350);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      window.clearTimeout(watchdogTimer);
    };
  }, [alreadyPlayedOnMount, cachedCrest, dataSaver, dismissNow, enabled]);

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
      className={`fixed inset-0 z-[120] flex items-center justify-center overflow-hidden bg-[#000000] transition-opacity duration-300 ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100 cursor-pointer'
      }`}
    >
      {/* Pure #000000 jet-black stage with subtle ambient rim glow centered behind 240px medallion */}
      <div
        className="absolute inset-0 bg-[#000000]"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 45%, ${palette.primary}18 0%, ${palette.secondary}0c 26%, #000000 54%)`,
        }}
      />

      {/* Centered 240px 4-Stage COD Prestige Emblem Assembly Showcase */}
      <div className="relative flex flex-col items-center justify-center px-6 text-center overflow-visible select-none">
        <CrestAssemblyStage
          crestKey={crestKey}
          sizeClass="w-60 h-60"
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
