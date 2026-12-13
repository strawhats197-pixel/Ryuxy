import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  BookmarkCheck,
  Crown,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  CREST_THEME_PALETTES,
  normalizeRankCrestKey,
} from '../services/crestEmblems';
import {
  computeCountdownSeasonalXp,
  resolveSeasonResetStage,
  SEASON_RESET_TIMINGS,
  type SeasonResetStage,
} from '../services/seasonResetLogic';
import {RankCrest} from './RankCrest';

const STARLIGHT_CASCADE_PARTICLES = [
  {left: '10%', delay: '0ms', duration: '1450ms', size: 3, cyan: true},
  {left: '18%', delay: '180ms', duration: '1320ms', size: 2, cyan: false},
  {left: '27%', delay: '90ms', duration: '1500ms', size: 3.5, cyan: true},
  {left: '36%', delay: '260ms', duration: '1280ms', size: 2.5, cyan: false},
  {left: '44%', delay: '60ms', duration: '1400ms', size: 3, cyan: true},
  {left: '53%', delay: '210ms', duration: '1360ms', size: 2, cyan: false},
  {left: '62%', delay: '120ms', duration: '1480ms', size: 3.5, cyan: true},
  {left: '71%', delay: '290ms', duration: '1310ms', size: 2.5, cyan: false},
  {left: '80%', delay: '150ms', duration: '1440ms', size: 3, cyan: true},
  {left: '89%', delay: '40ms', duration: '1380ms', size: 2, cyan: false},
];

const SPARK_IGNITION_EMBERS = [
  {dx: '-76px', dy: '-54px', delay: '0ms'},
  {dx: '78px', dy: '-48px', delay: '60ms'},
  {dx: '-88px', dy: '18px', delay: '110ms'},
  {dx: '86px', dy: '24px', delay: '150ms'},
  {dx: '-52px', dy: '74px', delay: '80ms'},
  {dx: '58px', dy: '70px', delay: '130ms'},
  {dx: '0px', dy: '-92px', delay: '40ms'},
  {dx: '0px', dy: '90px', delay: '170ms'},
];

const STAGE_LABELS: Record<SeasonResetStage, string> = {
  1: 'Trophy Crystallization',
  2: 'Celestial Eclipse',
  3: 'Spark Ignition',
  4: 'New Quarter Ready',
};

export const SeasonResetCeremonyModal: React.FC = () => {
  const {pendingSeasonResetCeremony, dismissSeasonResetCeremony, preferences} = useVault();
  const [stage, setStage] = useState<SeasonResetStage>(1);
  const [displaySeasonalXp, setDisplaySeasonalXp] = useState<number>(0);
  const rafIdRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  const reducedMotion = useMemo(() => {
    if (preferences.dataSaver) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [preferences.dataSaver]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!pendingSeasonResetCeremony) {
      setStage(1);
      setDisplaySeasonalXp(0);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return;
    }

    const startXp = Math.max(0, pendingSeasonResetCeremony.previousSeasonalXp);

    if (reducedMotion) {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      setStage(4);
      setDisplaySeasonalXp(0);
      return;
    }

    setStage(1);
    setDisplaySeasonalXp(startXp);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const nextStage = resolveSeasonResetStage(elapsed);
      setStage((prev) => (prev === nextStage ? prev : nextStage));

      if (nextStage === 2) {
        setDisplaySeasonalXp(computeCountdownSeasonalXp(startXp, elapsed));
      } else if (nextStage >= 3) {
        setDisplaySeasonalXp(0);
      }

      if (elapsed < SEASON_RESET_TIMINGS.stage3EndMs + 120) {
        rafIdRef.current = requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [pendingSeasonResetCeremony, reducedMotion]);

  useEffect(() => {
    if (!pendingSeasonResetCeremony) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissSeasonResetCeremony();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingSeasonResetCeremony, dismissSeasonResetCeremony]);

  if (!pendingSeasonResetCeremony || typeof document === 'undefined') return null;

  const {
    previousSeasonLabel,
    newSeasonLabel,
    previousRank,
    previousSeasonalXp,
    preservedLifetimeXp,
    preservedLevel,
    preservedWatchlistCount,
    sovereignRole,
    isPreview,
  } = pendingSeasonResetCeremony;

  const prevCrestKey = normalizeRankCrestKey(previousRank);
  const prevPalette = CREST_THEME_PALETTES[prevCrestKey];
  const prevAccent = prevPalette.primary || '#38BDF8';
  const prevSecondary = prevPalette.secondary || '#6366F1';

  const handleJumpToSummary = () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    setStage(4);
    setDisplaySeasonalXp(0);
  };

  const handleReplay = () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (reducedMotion) {
      setStage(4);
      setDisplaySeasonalXp(0);
      return;
    }
    const startXp = Math.max(0, previousSeasonalXp);
    setStage(1);
    setDisplaySeasonalXp(startXp);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const nextStage = resolveSeasonResetStage(elapsed);
      setStage((prev) => (prev === nextStage ? prev : nextStage));
      if (nextStage === 2) {
        setDisplaySeasonalXp(computeCountdownSeasonalXp(startXp, elapsed));
      } else if (nextStage >= 3) {
        setDisplaySeasonalXp(0);
      }
      if (elapsed < SEASON_RESET_TIMINGS.stage3EndMs + 120) {
        rafIdRef.current = requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };
    rafIdRef.current = requestAnimationFrame(tick);
  };

  const sovereignLabel =
    sovereignRole === 'monarch' || sovereignRole === 'owner'
      ? 'Monarch Sovereign Preserved'
      : sovereignRole === 'sentinel' || sovereignRole === 'admin'
      ? 'Sentinel Guardian Preserved'
      : null;

  return createPortal(
    <div
      data-testid="season-reset-ceremony-modal"
      data-stage={stage}
      className="fixed inset-0 z-[135] flex items-center justify-center p-4 overflow-y-auto overflow-x-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Season Reset Ceremony: ${newSeasonLabel}`}
      onClick={(e) => {
        if (isPreview && stage === 4 && e.target === e.currentTarget) {
          dismissSeasonResetCeremony();
        }
      }}
      style={{
        backgroundColor: '#04060D',
        backgroundImage:
          stage === 1
            ? `radial-gradient(circle at 50% 40%, ${prevAccent}28 0%, ${prevSecondary}14 34%, #05070E 66%, #03040A 100%)`
            : stage === 2
            ? 'radial-gradient(circle at 50% 42%, rgba(56,189,248,0.18) 0%, rgba(148,163,184,0.10) 32%, #040711 66%, #020308 100%)'
            : 'radial-gradient(circle at 50% 38%, rgba(226,232,240,0.22) 0%, rgba(186,230,253,0.12) 32%, #050812 66%, #03040A 100%)',
      }}
    >
      {/* Obsidian Starfield Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-45"
        style={{
          backgroundImage:
            'radial-gradient(circle at 14% 20%, rgba(255,255,255,0.7) 0.8px, transparent 1.4px), radial-gradient(circle at 84% 26%, rgba(186,230,253,0.65) 0.9px, transparent 1.5px), radial-gradient(circle at 28% 78%, rgba(255,255,255,0.5) 0.7px, transparent 1.2px), radial-gradient(circle at 74% 82%, rgba(226,232,240,0.6) 0.8px, transparent 1.3px)',
          backgroundSize: '220px 220px',
        }}
      />

      {/* Stage 2: Cascading Silver-Cyan Starlight Particles */}
      {!reducedMotion && stage === 2 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-[1]"
        >
          {STARLIGHT_CASCADE_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="rx-season-starlight-fall absolute top-0 rounded-full"
              style={{
                left: p.left,
                width: p.size,
                height: p.size * 5,
                background: p.cyan
                  ? 'linear-gradient(180deg, transparent 0%, #7DD3FC 55%, #F8FAFC 100%)'
                  : 'linear-gradient(180deg, transparent 0%, #CBD5E1 60%, #FFFFFF 100%)',
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
            />
          ))}
        </div>
      )}

      {/* Top Status & Skip Controls */}
      <div
        className="fixed top-0 inset-x-0 z-20 flex items-center justify-between px-4 sm:px-6 py-3.5 max-w-2xl mx-auto"
        style={{paddingTop: 'max(env(safe-area-inset-top, 0px), 0.9rem)'}}
      >
        <div className="flex items-center gap-2 text-[10.5px] font-mono font-bold uppercase tracking-[0.18em] text-slate-300">
          <Sparkles className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span>
            {isPreview ? 'Season Reset Preview' : `${newSeasonLabel} Ceremony`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {stage < 4 ? (
            <button
              type="button"
              onClick={handleJumpToSummary}
              className="min-h-[34px] px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              Skip
            </button>
          ) : (
            <button
              type="button"
              onClick={handleReplay}
              className="min-h-[34px] px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Replay</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Ceremony Stage Container */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center my-auto pt-10 pb-6">
        {/* Stage 1: Trophy Crystallization (0.0s–1.6s) */}
        {stage === 1 && (
          <div
            data-testid="season-reset-stage-1"
            className="w-full flex flex-col items-center space-y-5"
          >
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/45 text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-amber-200">
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              <span>PEAK TROPHY ARCHIVED</span>
            </div>

            <div className="relative w-56 h-56 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-4 rounded-full blur-2xl opacity-75"
                style={{
                  background: `radial-gradient(circle, ${prevAccent}55 0%, ${prevSecondary}22 55%, transparent 78%)`,
                }}
              />
              {/* Outgoing Peak Crest crystallizing & shrinking into floating trophy */}
              <div className="rx-season-trophy-crystallize relative z-10 flex items-center justify-center">
                <RankCrest
                  rank={prevCrestKey}
                  animated
                  showRadialGlow
                  className="w-44 h-44"
                />
              </div>
              <div className="rx-season-trophy-badge-pop absolute z-20 flex flex-col items-center justify-center">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-300/25 via-amber-500/20 to-slate-900 border border-amber-300/60 shadow-[0_0_32px_rgba(251,191,36,0.38)] flex items-center justify-center">
                  <Trophy className="w-8 h-8 text-amber-300" />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-400">
                {previousSeasonLabel} Peak Standing
              </div>
              <h2
                className="font-display text-2xl sm:text-3xl font-black uppercase tracking-[0.14em]"
                style={{color: prevAccent}}
              >
                {previousRank}
              </h2>
              <p className="text-xs font-mono text-slate-300 tabular-nums">
                {previousSeasonalXp.toLocaleString()} Seasonal XP banked to Trophy Cabinet
              </p>
            </div>
          </div>
        )}

        {/* Stage 2: Celestial Eclipse & Seasonal XP Countdown (1.6s–3.0s) */}
        {stage === 2 && (
          <div
            data-testid="season-reset-stage-2"
            className="w-full flex flex-col items-center space-y-5"
          >
            <div className="text-[11px] font-mono font-bold uppercase tracking-[0.22em] text-sky-300">
              CELESTIAL ECLIPSE • SEASONAL RESET
            </div>

            <div className="relative w-52 h-52 flex items-center justify-center">
              <div
                aria-hidden="true"
                className="rx-season-eclipse-halo absolute inset-3 rounded-full border border-sky-300/40"
                style={{
                  boxShadow:
                    '0 0 42px rgba(125,211,252,0.28), inset 0 0 28px rgba(125,211,252,0.22)',
                }}
              />
              <div className="relative z-10 w-36 h-36 rounded-full bg-[#050814] border border-slate-200/25 flex flex-col items-center justify-center shadow-[0_0_30px_rgba(226,232,240,0.18)]">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-400">
                  Seasonal XP
                </span>
                <span
                  data-testid="season-reset-countdown-xp"
                  className="mt-1 font-display text-3xl font-black text-white tabular-nums tracking-tight"
                >
                  {displaySeasonalXp.toLocaleString()}
                </span>
                <span className="mt-0.5 text-[10px] font-mono uppercase tracking-wider text-sky-300">
                  0 Seasonal XP
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-xs font-mono text-slate-300">
                Clearing quarterly seasonal tally while protecting permanent progress
              </p>
              <p className="text-[11px] font-mono text-amber-200/90 tabular-nums">
                Lifetime Level Lv. {preservedLevel} ({preservedLifetimeXp.toLocaleString()} XP) untouched
              </p>
            </div>
          </div>
        )}

        {/* Stage 3: Spark Ignition (3.0s–4.2s) */}
        {stage === 3 && (
          <div
            data-testid="season-reset-stage-3"
            className="w-full flex flex-col items-center space-y-5"
          >
            <div className="text-[11px] font-mono font-bold uppercase tracking-[0.24em] text-slate-100">
              SPARK IGNITION
            </div>

            <div className="relative w-60 h-60 flex items-center justify-center">
              {/* Expanding radial starlight shockwave ring */}
              <div
                aria-hidden="true"
                className="rx-season-shockwave-ring absolute w-28 h-28 rounded-full border-2 border-slate-100/85"
                style={{
                  boxShadow:
                    '0 0 36px rgba(248,250,252,0.7), inset 0 0 22px rgba(186,230,253,0.45)',
                }}
              />
              <div
                aria-hidden="true"
                className="rx-season-shockwave-ring-delayed absolute w-24 h-24 rounded-full border border-sky-200/70"
              />

              {/* Sparkling radial embers */}
              {!reducedMotion && (
                <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                  {SPARK_IGNITION_EMBERS.map((e, idx) => (
                    <span
                      key={idx}
                      className="rx-season-ember-burst absolute left-1/2 top-1/2 w-2 h-2 rounded-full"
                      style={
                        {
                          backgroundColor: idx % 2 === 0 ? '#F8FAFC' : '#BAE6FD',
                          boxShadow: '0 0 10px rgba(248,250,252,0.9)',
                          '--rx-sx': e.dx,
                          '--rx-sy': e.dy,
                          animationDelay: e.delay,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
              )}

              {/* Platinum-White Spark Emblem */}
              <div className="rx-season-spark-ignite relative z-10 flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="absolute -inset-5 rounded-full blur-2xl"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(248,250,252,0.45) 0%, rgba(186,230,253,0.22) 52%, transparent 75%)',
                  }}
                />
                <RankCrest
                  rank="spark"
                  animated
                  showRadialGlow
                  className="relative z-10 w-44 h-44"
                />
              </div>
            </div>

            <div className="space-y-1">
              <h2 className="font-display text-3xl font-black uppercase tracking-[0.18em] bg-gradient-to-r from-white via-slate-100 to-sky-200 bg-clip-text text-transparent">
                SPARK
              </h2>
              <p className="text-xs font-mono uppercase tracking-[0.18em] text-slate-300">
                0 Seasonal XP • Clean Slate Ignited
              </p>
            </div>
          </div>
        )}

        {/* Stage 4: New Quarter Summary Card (4.2s+) */}
        {stage === 4 && (
          <div
            data-testid="season-reset-stage-4"
            className="w-full rounded-3xl bg-[#0B0F1A] border border-white/15 p-5 sm:p-6 text-center space-y-5 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.92)]"
            style={{
              boxShadow:
                '0 24px 64px -20px rgba(0,0,0,0.92), inset 0 1px 0 0 rgba(255,255,255,0.12)',
            }}
          >
            {/* Platinum Spark Emblem Header */}
            <div className="flex flex-col items-center space-y-2.5">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="absolute -inset-3 rounded-full blur-xl opacity-75"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(248,250,252,0.34) 0%, rgba(125,211,252,0.16) 55%, transparent 78%)',
                  }}
                />
                <RankCrest
                  rank="spark"
                  animated
                  showRadialGlow
                  className="relative z-10 w-24 h-24"
                />
              </div>

              <div className="text-[10.5px] font-mono font-bold uppercase tracking-[0.18em] text-sky-200">
                {newSeasonLabel} Quarter
              </div>

              <h2 className="font-display text-lg sm:text-xl font-black uppercase tracking-[0.06em] text-white leading-snug text-balance">
                NEW SEASON BEGINS • RANK: SPARK (0 SEASONAL XP)
              </h2>

              {isPreview && (
                <p className="text-[11px] font-mono text-slate-400">
                  Visual preview only — your saved Seasonal &amp; Lifetime XP were not modified.
                </p>
              )}
            </div>

            {/* Preserved Permanent Progression Highlight */}
            <div className="rounded-2xl bg-[#070B14] border border-amber-300/35 px-4 py-3.5 space-y-2.5">
              <div className="flex items-center justify-center gap-2 text-amber-200">
                <Star className="w-4 h-4 text-amber-300 fill-amber-300/30 shrink-0" />
                <span
                  data-testid="season-reset-preserved-level"
                  className="font-display text-sm sm:text-base font-extrabold uppercase tracking-[0.1em] tabular-nums"
                >
                  LIFETIME LEVEL PRESERVED: LV. {preservedLevel}
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                {preservedLifetimeXp.toLocaleString()} Permanent Lifetime XP intact • Ryu Stage locked to Lifetime Level
              </div>
            </div>

            {/* Preserved Assets & Archived Trophy Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
              <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2.5 flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-300/35 flex items-center justify-center shrink-0">
                  <Trophy className="w-4 h-4 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 truncate">
                    Peak Trophy Banked
                  </div>
                  <div className="text-xs font-bold text-white truncate">
                    {previousRank} • {previousSeasonLabel}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2.5 flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-400/15 border border-emerald-300/35 flex items-center justify-center shrink-0">
                  <BookmarkCheck className="w-4 h-4 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 truncate">
                    Watchlist Preserved
                  </div>
                  <div className="text-xs font-bold text-white tabular-nums truncate">
                    {preservedWatchlistCount.toLocaleString()}{' '}
                    {preservedWatchlistCount === 1 ? 'Title' : 'Titles'} Safe
                  </div>
                </div>
              </div>

              {sovereignLabel && (
                <div className="sm:col-span-2 rounded-xl bg-white/[0.04] border border-amber-300/25 px-3 py-2.5 flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-300/40 flex items-center justify-center shrink-0">
                    {sovereignRole === 'monarch' || sovereignRole === 'owner' ? (
                      <Crown className="w-4 h-4 text-amber-300" />
                    ) : (
                      <Shield className="w-4 h-4 text-teal-300" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-amber-200/80 truncate">
                      Sovereign Role Badge
                    </div>
                    <div className="text-xs font-bold text-white truncate">
                      {sovereignLabel}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Primary Glowing CTA */}
            <button
              type="button"
              data-testid="season-reset-enter-cta"
              onClick={dismissSeasonResetCeremony}
              className="rx-pill-cta w-full min-h-[46px] px-6 rounded-xl text-sm font-bold text-white shadow-[0_12px_30px_-8px_rgba(244,63,94,0.65)] hover:brightness-110 active:scale-[0.99] transition-[transform,filter] cursor-pointer"
            >
              Enter New Season
            </button>
          </div>
        )}

        {/* 4-Stage Progress Dots */}
        <div
          className="mt-6 flex items-center justify-center gap-2"
          aria-label={`Ceremony step ${stage} of 4: ${STAGE_LABELS[stage]}`}
        >
          {([1, 2, 3, 4] as SeasonResetStage[]).map((idx) => (
            <span
              key={idx}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{
                width: stage === idx ? 26 : 8,
                backgroundColor:
                  stage >= idx ? '#E2E8F0' : 'rgba(255,255,255,0.2)',
              }}
            />
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
};
