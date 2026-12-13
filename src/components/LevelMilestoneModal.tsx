import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Award, RotateCcw, Share2, Sparkles} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {getLevelTitle} from '../services/appMeta';
import {getExactMilestoneEmblemKey} from '../services/collectorEmblems';
import {CollectorEmblemAssemblyStage} from './CollectorEmblem';

interface LevelMilestoneModalProps {
  onShareMilestone?: () => void;
}

interface MilestoneTierPalette {
  tierTitle: string;
  c0: string;
  c1: string;
  c2: string;
  c3: string;
  glow: string;
  surface: string;
  textGradient: string;
}

function resolveMilestonePalette(level: number): MilestoneTierPalette {
  if (level >= 50) {
    return {
      tierTitle: 'Sovereign Aurora • Prismatic Mythic',
      c0: '#FEF08A',
      c1: '#38BDF8',
      c2: '#34D399',
      c3: '#F472B6',
      glow: 'rgba(56, 189, 248, 0.65)',
      surface: 'linear-gradient(145deg, #0b1024 0%, #151436 55%, #0a1f28 100%)',
      textGradient: 'from-amber-100 via-sky-300 via-emerald-300 to-pink-300',
    };
  }
  if (level >= 40) {
    return {
      tierTitle: 'Astral Vanguard • Sapphire Platinum',
      c0: '#E0F2FE',
      c1: '#38BDF8',
      c2: '#818CF8',
      c3: '#22D3EE',
      glow: 'rgba(56, 189, 248, 0.62)',
      surface: 'linear-gradient(145deg, #070e22 0%, #10193a 100%)',
      textGradient: 'from-cyan-100 via-sky-300 to-indigo-300',
    };
  }
  if (level >= 30) {
    return {
      tierTitle: 'Imperial Crest • 24K Gold & Rose',
      c0: '#FEF9C3',
      c1: '#FBBF24',
      c2: '#F43F5E',
      c3: '#D97706',
      glow: 'rgba(251, 191, 36, 0.66)',
      surface: 'linear-gradient(145deg, #1a090e 0%, #24130a 55%, #120814 100%)',
      textGradient: 'from-amber-100 via-amber-300 via-rose-200 to-amber-400',
    };
  }
  if (level >= 20) {
    return {
      tierTitle: 'Crimson Steel • Forged Platinum',
      c0: '#FFE4E6',
      c1: '#FB7185',
      c2: '#E11D48',
      c3: '#CBD5E1',
      glow: 'rgba(244, 63, 94, 0.6)',
      surface: 'linear-gradient(145deg, #17060d 0%, #220b16 100%)',
      textGradient: 'from-rose-100 via-rose-300 to-slate-200',
    };
  }
  return {
    tierTitle: 'Initiate Vanguard • Molten Bronze',
    c0: '#FEF3C7',
    c1: '#F59E0B',
    c2: '#EA580C',
    c3: '#FDE68A',
    glow: 'rgba(245, 158, 11, 0.58)',
    surface: 'linear-gradient(145deg, #170f08 0%, #24160a 100%)',
    textGradient: 'from-amber-100 via-amber-300 to-orange-300',
  };
}

const PARTICLES = [
  {x: '-74px', y: '-54px', delay: '0ms', size: 'w-1.5 h-1.5'},
  {x: '78px', y: '-48px', delay: '180ms', size: 'w-2 h-2'},
  {x: '-88px', y: '24px', delay: '320ms', size: 'w-1.5 h-1.5'},
  {x: '86px', y: '30px', delay: '460ms', size: 'w-1.5 h-1.5'},
  {x: '-42px', y: '-86px', delay: '240ms', size: 'w-2 h-2'},
  {x: '46px', y: '-84px', delay: '520ms', size: 'w-1.5 h-1.5'},
  {x: '-56px', y: '68px', delay: '640ms', size: 'w-1.5 h-1.5'},
  {x: '58px', y: '66px', delay: '390ms', size: 'w-2 h-2'},
];

const STREAK_ANGLES = [-38, -18, 0, 18, 38];

export const LevelMilestoneModal: React.FC<LevelMilestoneModalProps> = ({
  onShareMilestone,
}) => {
  const uid = useId().replace(/:/g, '');
  const {
    pendingLevelMilestone,
    dismissLevelMilestone,
    preferences,
  } = useVault();
  const [phase, setPhase] = useState<1 | 2 | 3>(1);
  const [iconReplayKey, setIconReplayKey] = useState(0);
  const vibratedForKeyRef = useRef<string | null>(null);

  const isVisible = Boolean(pendingLevelMilestone);

  const reducedMotion = useMemo(() => {
    if (preferences.dataSaver) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [preferences.dataSaver]);

  useEffect(() => {
    if (!isVisible || !pendingLevelMilestone) {
      setPhase(1);
      vibratedForKeyRef.current = null;
      return;
    }

    if (reducedMotion) {
      setPhase(3);
      return;
    }

    setPhase(1);
    const t2 = window.setTimeout(() => {
      setPhase(2);
      const key = `${pendingLevelMilestone.level}-${Boolean(pendingLevelMilestone.isPreview)}`;
      if (vibratedForKeyRef.current !== key) {
        vibratedForKeyRef.current = key;
        try {
          navigator.vibrate?.([35, 45, 75]);
        } catch {
          // Ignore unsupported haptic APIs
        }
      }
    }, 450);

    const t3 = window.setTimeout(() => {
      setPhase(3);
    }, 1250);

    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [isVisible, pendingLevelMilestone, reducedMotion]);

  useEffect(() => {
    if (!isVisible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissLevelMilestone();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVisible, dismissLevelMilestone]);

  if (!isVisible || !pendingLevelMilestone) return null;

  const {level, totalXp, levelTitle: customLevelTitle, isPreview} = pendingLevelMilestone;
  const resolvedLevelTitle = customLevelTitle || getLevelTitle(level).title;
  const unlockedMilestoneEmblem = getExactMilestoneEmblemKey(level);
  const palette = resolveMilestonePalette(level);
  const decadeNumeral = Math.max(1, Math.floor(level / 10));

  const handleContinue = () => {
    dismissLevelMilestone();
  };

  const handleShare = () => {
    dismissLevelMilestone();
    onShareMilestone?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[135] flex items-center justify-center p-4 overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`${isPreview ? 'Preview ' : ''}Decade Milestone Reached: Level ${level}`}
      onClick={(e) => {
        if (isPreview && e.target === e.currentTarget) {
          dismissLevelMilestone();
        }
      }}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(16, 20, 36, 0.94) 0%, rgba(3, 5, 10, 0.985) 74%)',
        backdropFilter: 'blur(18px)',
      }}
    >
      {/* Phase 1 (0.0s-0.45s): Converging Radial Light Streaks & Shockwave Pulse Ring */}
      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden"
        >
          <div
            className="rx-ceremony-shockwave w-64 h-64 rounded-full border-2"
            style={{
              borderColor: palette.c1,
              boxShadow: `0 0 46px ${palette.glow}`,
            }}
          />
          {STREAK_ANGLES.map((deg) => (
            <div
              key={deg}
              className="rx-ceremony-streak absolute w-[2px] h-[340px] opacity-35"
              style={{
                transform: `rotate(${deg}deg)`,
                background: `linear-gradient(180deg, transparent 0%, ${palette.c0} 45%, ${palette.c2} 65%, transparent 100%)`,
              }}
            />
          ))}
        </div>
      )}

      {/* Ceremony Center Stage */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center space-y-5">
        {/* Phase 2 (0.45s-1.25s): Multi-Layered Octagonal Prestige Level Crest + Decade Numeral */}
        <div className="relative flex items-center justify-center w-52 h-52">
          {/* Bright Metallic Flash Flare */}
          {!reducedMotion && phase >= 2 && (
            <div
              aria-hidden="true"
              className="rx-milestone-flare absolute inset-4 rounded-full pointer-events-none"
              style={{
                background: `radial-gradient(circle, ${palette.c0}bb 0%, ${palette.c1}66 36%, transparent 72%)`,
              }}
            />
          )}

          {/* Outer Ambient Ring Halo */}
          <div
            className={`absolute inset-2 rounded-full transition-all duration-500 ${
              phase >= 2 ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
            }`}
            style={{
              border: `1.5px solid ${palette.c1}70`,
              boxShadow: `0 0 60px -6px ${palette.glow}`,
              background: `radial-gradient(circle, ${palette.c1}26 0%, ${palette.c2}14 55%, transparent 78%)`,
            }}
          />

          {/* Floating Ember / Starlight Particles */}
          {!reducedMotion && phase >= 2 && (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
              {PARTICLES.map((p, idx) => (
                <span
                  key={idx}
                  className={`rx-milestone-particle absolute left-1/2 top-1/2 rounded-full ${p.size}`}
                  style={
                    {
                      backgroundColor: idx % 2 === 0 ? palette.c0 : palette.c1,
                      boxShadow: `0 0 10px ${idx % 2 === 0 ? palette.c0 : palette.c2}`,
                      animationDelay: p.delay,
                      '--rx-px': p.x,
                      '--rx-py': p.y,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* Named Level Collector Emblem Assembly Spotlight OR Octagonal Decade Crest */}
          {unlockedMilestoneEmblem ? (
            <div
              className={`relative z-10 flex flex-col items-center justify-center ${
                phase >= 2 ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {phase >= 2 && (
                <CollectorEmblemAssemblyStage
                  emblemKey={unlockedMilestoneEmblem}
                  sizePx={124}
                  playKey={iconReplayKey}
                  reducedMotion={reducedMotion}
                />
              )}
            </div>
          ) : (
            <div
              className={`relative z-10 w-44 h-44 flex items-center justify-center ${
                phase >= 2 ? (reducedMotion ? '' : 'rx-milestone-crest-snap') : 'opacity-0'
              }`}
            >
              <svg
                viewBox="0 0 200 200"
                fill="none"
                className="w-full h-full overflow-visible"
                style={{filter: `drop-shadow(0 0 24px ${palette.glow})`}}
              >
                <defs>
                  <linearGradient id={`rx-ms-bezel-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={palette.c0} />
                    <stop offset="35%" stopColor={palette.c1} />
                    <stop offset="72%" stopColor={palette.c2} />
                    <stop offset="100%" stopColor={palette.c3} />
                  </linearGradient>
                  <linearGradient id={`rx-ms-wing-${uid}`} x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor={palette.c2} stopOpacity="0.25" />
                    <stop offset="50%" stopColor={palette.c0} stopOpacity="0.95" />
                    <stop offset="100%" stopColor={palette.c1} stopOpacity="0.85" />
                  </linearGradient>
                  <radialGradient id={`rx-ms-core-${uid}`} cx="50%" cy="32%" r="72%">
                    <stop offset="0%" stopColor="#1e243d" />
                    <stop offset="65%" stopColor="#0b0f1b" />
                    <stop offset="100%" stopColor="#05070d" />
                  </radialGradient>
                </defs>

                {/* Geometric Prestige Side Wings */}
                <g className={phase >= 2 && !reducedMotion ? 'rx-ceremony-part-wings' : ''}>
                  <path
                    d="M28 84 L4 72 L14 96 L4 114 L28 118 Z"
                    fill={`url(#rx-ms-wing-${uid})`}
                    stroke={palette.c0}
                    strokeWidth="1.2"
                    strokeOpacity="0.7"
                  />
                  <path
                    d="M172 84 L196 72 L186 96 L196 114 L172 118 Z"
                    fill={`url(#rx-ms-wing-${uid})`}
                    stroke={palette.c0}
                    strokeWidth="1.2"
                    strokeOpacity="0.7"
                  />
                </g>

                {/* Outer Engraved Chrome-Gold Octagonal Bezel */}
                <g
                  className={phase >= 2 && !reducedMotion ? 'rx-crest-orbit-slow' : ''}
                  style={{transformOrigin: '100px 100px'}}
                >
                  <polygon
                    points="100,12 154,30 188,78 188,122 154,170 100,188 46,170 12,122 12,78 46,30"
                    stroke={`url(#rx-ms-bezel-${uid})`}
                    strokeWidth="1.4"
                    strokeOpacity="0.52"
                    strokeDasharray="16 8"
                  />
                </g>

                {/* Forged Octagonal Outer Shield Frame */}
                <g
                  className={phase >= 2 && !reducedMotion ? 'rx-ceremony-part-ring' : ''}
                  style={{transformOrigin: '100px 100px'}}
                >
                  <polygon
                    points="100,20 156,44 180,100 156,156 100,180 44,156 20,100 44,44"
                    fill={`url(#rx-ms-core-${uid})`}
                    stroke={`url(#rx-ms-bezel-${uid})`}
                    strokeWidth="3.5"
                  />
                  <polygon
                    points="100,30 149,51 170,100 149,149 100,170 51,149 30,100 51,51"
                    fill="none"
                    stroke={palette.c0}
                    strokeWidth="1.15"
                    strokeOpacity="0.65"
                  />
                </g>

                {/* Central Medallion Core & Crown Apex Jewel */}
                <g
                  className={phase >= 2 && !reducedMotion ? 'rx-ceremony-part-core' : ''}
                  style={{transformOrigin: '100px 100px'}}
                >
                  <polygon
                    points="100,40 142,58 160,100 142,142 100,160 58,142 40,100 58,58"
                    fill="rgba(10, 14, 24, 0.9)"
                    stroke={`url(#rx-ms-bezel-${uid})`}
                    strokeWidth="1.8"
                    strokeOpacity="0.88"
                  />
                  <polygon
                    points="100,23 107,33 100,41 93,33"
                    fill={palette.c0}
                    stroke={palette.c1}
                    strokeWidth="1"
                  />
                </g>
              </svg>

              {/* Bold Liquid-Metallic Decade Numeral Centered Inside Medallion */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span
                  className="text-[10px] font-mono font-extrabold uppercase tracking-[0.26em] opacity-90"
                  style={{color: palette.c0}}
                >
                  LV.
                </span>
                <span
                  className={`font-display text-5xl font-black tracking-tight leading-none bg-gradient-to-b ${palette.textGradient} bg-clip-text text-transparent tabular-nums`}
                  style={{
                    filter: `drop-shadow(0 2px 12px ${palette.glow})`,
                  }}
                >
                  {level}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Phase 3 (1.25s-2.1s): Header + Prestige Tier Subtitle + Foil Glint + XP Pill + CTAs */}
        <div
          className={`space-y-3.5 w-full transition-all duration-400 ${
            phase >= 3 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'
          }`}
        >
          <div className="space-y-1.5">
            <div className="relative overflow-hidden inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/8 border border-white/20 text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-slate-100">
              {!reducedMotion && phase >= 3 && (
                <span
                  aria-hidden="true"
                  className="rx-milestone-foil pointer-events-none absolute inset-y-0 left-0 w-16"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${palette.c0}66, transparent)`,
                  }}
                />
              )}
              <Sparkles className="w-3.5 h-3.5 text-amber-300 relative z-10" />
              <span className="relative z-10">
                {isPreview ? 'MILESTONE PREVIEW • DECADE REACHED' : 'DECADE MILESTONE REACHED'}
              </span>
            </div>

            <h2
              className={`font-display text-3xl sm:text-4xl font-black uppercase tracking-wider bg-gradient-to-r ${palette.textGradient} bg-clip-text text-transparent ${
                phase >= 3 && !reducedMotion ? 'rx-ceremony-title-slam' : ''
              }`}
            >
              LEVEL {level}
            </h2>

            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
              {unlockedMilestoneEmblem
                ? `${resolvedLevelTitle} Collector Emblem Unlocked`
                : `Decade ${decadeNumeral} • ${palette.tierTitle}`}
            </p>
          </div>

          {/* Total XP & Standing Pill */}
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-black/55 border border-white/15 text-xs text-slate-200 font-mono tabular-nums">
            <Award className="w-3.5 h-3.5" style={{color: palette.c1}} />
            <span className="font-bold text-white">{totalXp.toLocaleString()} Total XP</span>
            <span className="text-white/25">•</span>
            <span style={{color: palette.c0}}>{resolvedLevelTitle}</span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            {unlockedMilestoneEmblem && (
              <button
                type="button"
                onClick={() => setIconReplayKey((k) => k + 1)}
                className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Animation</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleContinue}
              className="rx-pill-cta w-full sm:w-auto min-h-[44px] px-6 rounded-xl text-sm font-bold text-white cursor-pointer"
            >
              {isPreview ? 'Close Preview' : 'Continue'}
            </button>
            {onShareMilestone && (
              <button
                type="button"
                onClick={handleShare}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Share2 className="w-4 h-4 text-amber-300" />
                <span>Share Milestone</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
