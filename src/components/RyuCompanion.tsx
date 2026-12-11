import React, {useCallback, useEffect, useId, useMemo, useRef, useState} from 'react';
import {SeasonalRankName} from '../types/anime';

export type RyuEvolutionStage = 1 | 2 | 3;
export type RyuMood = 'idle' | 'pet' | 'xp' | 'curious' | 'sleepy';

export function getRyuEvolutionStage(level: number): {
  stage: RyuEvolutionStage;
  title: string;
} {
  if (level >= 50) return {stage: 3, title: 'Dragon'};
  if (level >= 25) return {stage: 2, title: 'Drake'};
  return {stage: 1, title: 'Hatchling'};
}

interface AuraPalette {
  primary: string;
  secondary: string;
  glow: string;
  core: string;
}

const COAT_PALETTES: Record<string, AuraPalette> = {
  monarch: {primary: '#FBBF24', secondary: '#F43F5E', glow: 'rgba(251,191,36,0.45)', core: '#FEF9C3'},
  sentinel: {primary: '#2DD4BF', secondary: '#8B5CF6', glow: 'rgba(45,212,191,0.45)', core: '#ECFEFF'},
  transcendent: {primary: '#FDE68A', secondary: '#34D399', glow: 'rgba(52,211,153,0.42)', core: '#FFFBEB'},
  celestial: {primary: '#38BDF8', secondary: '#BAE6FD', glow: 'rgba(56,189,248,0.42)', core: '#F0F9FF'},
  eclipse: {primary: '#8B5CF6', secondary: '#C084FC', glow: 'rgba(139,92,246,0.45)', core: '#F5F3FF'},
  nova: {primary: '#E11D48', secondary: '#EC4899', glow: 'rgba(225,29,72,0.45)', core: '#FFE4E6'},
  flame: {primary: '#F97316', secondary: '#FACC15', glow: 'rgba(249,115,22,0.44)', core: '#FEF3C7'},
  ember: {primary: '#F59E0B', secondary: '#FB923C', glow: 'rgba(245,158,11,0.42)', core: '#FDE68A'},
  spark: {primary: '#E2E8F0', secondary: '#F472B6', glow: 'rgba(226,232,240,0.38)', core: '#FFFFFF'},
};

interface RyuCompanionProps {
  activeNavIndex: number;
  navCount: number;
  activeCoatKey: string;
  rank: SeasonalRankName;
  level: number;
  name?: string;
  enabled?: boolean;
}

export const RyuCompanion: React.FC<RyuCompanionProps> = ({
  activeNavIndex,
  navCount,
  activeCoatKey,
  rank,
  level,
  name = 'Ryu',
  enabled = true,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [mood, setMood] = useState<RyuMood>('idle');
  const [xpBadge, setXpBadge] = useState<string>('');
  const moodTimerRef = useRef<number | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  const evo = useMemo(() => getRyuEvolutionStage(level), [level]);

  const palette = useMemo<AuraPalette>(() => {
    const normalizedCoat = (activeCoatKey || '').toLowerCase();
    if (COAT_PALETTES[normalizedCoat]) return COAT_PALETTES[normalizedCoat];
    const normalizedRank = (rank || '').toLowerCase();
    return COAT_PALETTES[normalizedRank] || COAT_PALETTES.spark;
  }, [activeCoatKey, rank]);

  const scheduleMoodReset = useCallback((nextMood: RyuMood, durationMs: number) => {
    setMood(nextMood);
    if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    moodTimerRef.current = window.setTimeout(() => {
      setMood('idle');
      setXpBadge('');
    }, durationMs);
  }, []);

  const resetIdleSleepTimer = useCallback(() => {
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      setMood((prev) => (prev === 'idle' ? 'sleepy' : prev));
    }, 30000);
  }, []);

  // Reset sleepy state on navigation/tab roam or global activity
  useEffect(() => {
    if (!enabled) return;
    setMood((prev) => (prev === 'sleepy' ? 'idle' : prev));
    resetIdleSleepTimer();
  }, [activeNavIndex, enabled, resetIdleSleepTimer]);

  useEffect(() => {
    if (!enabled) return;
    resetIdleSleepTimer();

    const handleUserActivity = () => {
      setMood((prev) => (prev === 'sleepy' ? 'idle' : prev));
      resetIdleSleepTimer();
    };

    const handleXpEarned = (evt: Event) => {
      const detail = (evt as CustomEvent<{xp?: number}>).detail;
      const xpVal = detail?.xp && detail.xp > 0 ? `+${detail.xp}` : '+XP';
      setXpBadge(`★ ${xpVal}!`);
      scheduleMoodReset('xp', 1900);
      resetIdleSleepTimer();
    };

    const handleRaphaelSummon = () => {
      scheduleMoodReset('curious', 1500);
      resetIdleSleepTimer();
    };

    window.addEventListener('pointerdown', handleUserActivity, {passive: true});
    window.addEventListener('keydown', handleUserActivity, {passive: true});
    window.addEventListener('ryuxy:xp-earned', handleXpEarned);
    window.addEventListener('ryuxy:raphael-summon', handleRaphaelSummon);

    return () => {
      window.removeEventListener('pointerdown', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('ryuxy:xp-earned', handleXpEarned);
      window.removeEventListener('ryuxy:raphael-summon', handleRaphaelSummon);
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [enabled, resetIdleSleepTimer, scheduleMoodReset]);

  if (!enabled) return null;

  const clampedIndex = Math.max(0, Math.min(Math.max(1, navCount) - 1, activeNavIndex));
  const targetPercent = ((clampedIndex + 0.5) / Math.max(1, navCount)) * 100;

  const handleTap = () => {
    setXpBadge('');
    scheduleMoodReset('pet', 1350);
    resetIdleSleepTimer();
  };

  const bubbleLabel =
    mood === 'xp'
      ? xpBadge || '★ +XP!'
      : mood === 'pet'
        ? '^ ^ ♥'
        : mood === 'curious'
          ? '✦ ✦'
          : mood === 'sleepy'
            ? 'zZz'
            : '';

  const animClass =
    mood === 'pet'
      ? 'rx-ryu-pet'
      : mood === 'xp'
        ? 'rx-ryu-xp'
        : mood === 'curious'
          ? 'rx-ryu-curious'
          : mood === 'sleepy'
            ? 'rx-ryu-sleepy'
            : 'rx-ryu-float';

  const bodyGradId = `rx-ryu-body-${uid}`;
  const wingGradId = `rx-ryu-wing-${uid}`;

  return (
    <div
      className="pointer-events-none absolute -top-[42px] inset-x-0 h-12 overflow-visible z-30"
      aria-live="polite"
    >
      {/* Smooth horizontal tab-tracking rail using GPU-only transform */}
      <div
        className="absolute top-0 left-0 w-12 h-12 flex items-center justify-center will-change-transform"
        style={{
          left: `${targetPercent}%`,
          transform: 'translate3d(-50%, 0, 0)',
          transition: 'left 520ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {bubbleLabel && (
          <span
            className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wide whitespace-nowrap border backdrop-blur-md shadow-md"
            style={{
              backgroundColor: 'rgba(8, 10, 18, 0.92)',
              borderColor: palette.primary,
              color: palette.core,
            }}
          >
            {bubbleLabel}
          </span>
        )}

        <button
          type="button"
          onClick={handleTap}
          aria-label={`Pet ${name} (${evo.title}, Level ${level})`}
          title={`${name} • ${evo.title} (Lv.${level})`}
          className={`pointer-events-auto w-12 h-12 flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60 cursor-pointer ${animClass}`}
          style={{
            filter: `drop-shadow(0 4px 10px ${palette.glow})`,
          }}
        >
          <svg
            viewBox="0 0 64 64"
            width={48}
            height={48}
            className="w-12 h-12 overflow-visible select-none"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id={bodyGradId} cx="38%" cy="32%" r="68%">
                <stop offset="0%" stopColor={palette.core} />
                <stop offset="48%" stopColor={palette.primary} />
                <stop offset="100%" stopColor={palette.secondary} />
              </radialGradient>
              <linearGradient id={wingGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={palette.core} stopOpacity="0.95" />
                <stop offset="100%" stopColor={palette.primary} stopOpacity="0.82" />
              </linearGradient>
            </defs>

            {/* Stage 3 Halo & Orbiting Starlight Motes */}
            {evo.stage >= 3 && (
              <g>
                <ellipse
                  cx="32"
                  cy="11"
                  rx="11"
                  ry="3.1"
                  fill="none"
                  stroke="#FDE68A"
                  strokeWidth="1.6"
                  strokeOpacity="0.9"
                />
                <circle cx="11" cy="21" r="1.7" fill="#FDE68A" />
                <circle cx="53" cy="23" r="1.7" fill={palette.core} />
              </g>
            )}

            {/* Stage 2+ Sweeping Astral Tail */}
            {evo.stage >= 2 && (
              <path
                d="M28 46 C20 50, 14 47, 11 40 C15 44, 21 44, 26 42 Z"
                fill={`url(#${wingGradId})`}
                stroke={palette.core}
                strokeWidth="0.7"
              />
            )}

            {/* Stage 3 Winged Astral Guardian Wings */}
            {evo.stage >= 3 && (
              <g>
                <path
                  d="M21 30 C11 22, 6 26, 7 34 C11 33, 15 35, 20 38 Z"
                  fill={`url(#${wingGradId})`}
                  stroke={palette.core}
                  strokeWidth="0.75"
                />
                <path
                  d="M43 30 C53 22, 58 26, 57 34 C53 33, 49 35, 44 38 Z"
                  fill={`url(#${wingGradId})`}
                  stroke={palette.core}
                  strokeWidth="0.75"
                />
              </g>
            )}

            {/* Stage 1 Twin Flame Wisps OR Stage 2+ Celestial Horns/Ears */}
            {evo.stage === 1 ? (
              <g>
                <path
                  d="M17 31 C13 26, 14 21, 18 19 C17 24, 19 26, 21 29 Z"
                  fill={palette.primary}
                  opacity="0.88"
                />
                <path
                  d="M47 31 C51 26, 50 21, 46 19 C47 24, 45 26, 43 29 Z"
                  fill={palette.secondary}
                  opacity="0.88"
                />
              </g>
            ) : (
              <g>
                <path
                  d={mood === 'curious' ? 'M22 23 L17 9 L28 19 Z' : 'M22 24 L18 12 L28 20 Z'}
                  fill={palette.primary}
                  stroke={palette.core}
                  strokeWidth="0.8"
                />
                <path
                  d={mood === 'curious' ? 'M42 23 L47 9 L36 19 Z' : 'M42 24 L46 12 L36 20 Z'}
                  fill={palette.primary}
                  stroke={palette.core}
                  strokeWidth="0.8"
                />
              </g>
            )}

            {/* Stage 2 Floating Star Crown */}
            {evo.stage === 2 && (
              <polygon
                points="32,10 33.7,14.3 38,16 33.7,17.7 32,22 30.3,17.7 26,16 30.3,14.3"
                fill="#FDE68A"
              />
            )}

            {/* Core Sculpted Spirit Orb Body */}
            <circle
              cx="32"
              cy="34"
              r="14"
              fill={`url(#${bodyGradId})`}
              stroke={palette.core}
              strokeOpacity="0.85"
              strokeWidth="1.2"
            />
            {/* Glossy top highlight */}
            <ellipse cx="28" cy="26" rx="6.2" ry="3.1" fill="#FFFFFF" fillOpacity="0.34" />

            {/* Expressive Eyes */}
            {mood === 'pet' ? (
              <g stroke="#090B12" strokeWidth="2.1" strokeLinecap="round" fill="none">
                <path d="M24 34.5 Q26.5 31 29 34.5" />
                <path d="M35 34.5 Q37.5 31 40 34.5" />
              </g>
            ) : mood === 'sleepy' ? (
              <g stroke="#090B12" strokeWidth="2" strokeLinecap="round">
                <line x1="24" y1="35" x2="29" y2="35" />
                <line x1="35" y1="35" x2="40" y2="35" />
              </g>
            ) : mood === 'xp' ? (
              <g fill="#090B12">
                <polygon points="26.5,31 27.5,33.5 30,34.5 27.5,35.5 26.5,38 25.5,35.5 23,34.5 25.5,33.5" />
                <polygon points="37.5,31 38.5,33.5 41,34.5 38.5,35.5 37.5,38 36.5,35.5 34,34.5 36.5,33.5" />
              </g>
            ) : (
              <g>
                <ellipse cx="26.5" cy="34.2" rx="2.1" ry={mood === 'curious' ? 2.9 : 2.5} fill="#090B12" />
                <ellipse cx="37.5" cy="34.2" rx="2.1" ry={mood === 'curious' ? 2.9 : 2.5} fill="#090B12" />
                <circle cx="25.8" cy="33.1" r="0.85" fill="#FFFFFF" />
                <circle cx="36.8" cy="33.1" r="0.85" fill="#FFFFFF" />
              </g>
            )}

            {/* Subtle blush cheeks */}
            <circle cx="22.5" cy="37.2" r="1.5" fill="#FB7185" fillOpacity="0.45" />
            <circle cx="41.5" cy="37.2" r="1.5" fill="#FB7185" fillOpacity="0.45" />

            {/* Tap Star Sparkles */}
            {mood === 'pet' && (
              <g fill="#FDE68A">
                <polygon points="15,18 16.2,20.8 19,22 16.2,23.2 15,26 13.8,23.2 11,22 13.8,20.8" />
                <polygon points="49,17 50.2,19.8 53,21 50.2,22.2 49,25 47.8,22.2 45,21 47.8,19.8" />
              </g>
            )}
          </svg>
        </button>
      </div>
    </div>
  );
};

export default RyuCompanion;
