import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight, Share2, Sparkles} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {resolveRankColor} from './AstralRankBadge';
import {RankCrest, normalizeRankCrestKey, RankCrestKey} from './RankCrest';

interface RankUpCeremonyModalProps {
  onShareRankCard?: () => void;
}

const SPARK_ANGLES_6 = [0, 60, 120, 180, 240, 300];
const EMBER_RISERS = [
  {x: '-28px', left: '34%', delay: '0ms'},
  {x: '18px', left: '62%', delay: '180ms'},
  {x: '-12px', left: '48%', delay: '360ms'},
  {x: '32px', left: '70%', delay: '520ms'},
  {x: '-34px', left: '26%', delay: '700ms'},
  {x: '6px', left: '54%', delay: '880ms'},
];

const CEREMONY_SIGNATURE_LABEL: Record<RankCrestKey, string> = {
  spark: 'Quartz Alignment',
  ember: 'Molten Ignition',
  flame: 'Solar Flare Surge',
  nova: 'Crimson Supernova',
  eclipse: 'Twin Umbra Corona',
  celestial: 'Sapphire Prism Orbit',
  transcendent: 'Astral Aurora Ascension',
  monarch: 'Imperial Crown Descent',
  sentinel: 'Aegis Protocol Lock',
};

export const RankUpCeremonyModal: React.FC<RankUpCeremonyModalProps> = ({onShareRankCard}) => {
  const {pendingRankUpCeremony, dismissRankUpCeremony, preferences} = useVault();
  const [phase, setPhase] = useState<1 | 2 | 3>(1);
  const vibratedForRankRef = useRef<string | null>(null);

  const reducedMotion = useMemo(() => {
    if (preferences.dataSaver) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  }, [preferences.dataSaver]);

  useEffect(() => {
    if (!pendingRankUpCeremony) {
      setPhase(1);
      vibratedForRankRef.current = null;
      return;
    }

    if (reducedMotion) {
      setPhase(3);
      return;
    }

    setPhase(1);
    const t2 = window.setTimeout(() => {
      setPhase(2);
      const ceremonyKey = `${pendingRankUpCeremony.prevRank}->${pendingRankUpCeremony.newRank}`;
      if (vibratedForRankRef.current !== ceremonyKey) {
        vibratedForRankRef.current = ceremonyKey;
        try {
          navigator.vibrate?.([28, 36, 54]);
        } catch {
          // Ignore unsupported vibration APIs
        }
      }
    }, 340);
    const t3 = window.setTimeout(() => {
      setPhase(3);
    }, 980);

    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [pendingRankUpCeremony, reducedMotion]);

  useEffect(() => {
    if (!pendingRankUpCeremony) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissRankUpCeremony();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingRankUpCeremony, dismissRankUpCeremony]);

  if (!pendingRankUpCeremony) return null;

  const {prevRank, newRank, seasonalXP, lifetimeXP, isPreview} = pendingRankUpCeremony;
  const crestKey = normalizeRankCrestKey(newRank);
  const isMonarch = crestKey === 'monarch';
  const isSentinel = crestKey === 'sentinel';
  const isTranscendent = crestKey === 'transcendent';

  const accentColor = isMonarch
    ? '#FBBF24'
    : isSentinel
    ? '#14B8A6'
    : isTranscendent
    ? '#FBBF24'
    : resolveRankColor(newRank);
  const secondaryColor = isMonarch
    ? '#F43F5E'
    : isSentinel
    ? '#8B5CF6'
    : isTranscendent
    ? '#34D399'
    : crestKey === 'flame'
    ? '#FBBF24'
    : crestKey === 'nova'
    ? '#EC4899'
    : crestKey === 'eclipse'
    ? '#6366F1'
    : crestKey === 'celestial'
    ? '#0284C7'
    : accentColor;

  const stageMotionClass = !reducedMotion && phase >= 2
    ? crestKey === 'spark'
      ? 'rx-ceremony-anim-spark'
      : crestKey === 'flame'
      ? 'rx-ceremony-anim-flame'
      : crestKey === 'nova'
      ? 'rx-ceremony-anim-nova'
      : crestKey === 'celestial'
      ? 'rx-ceremony-anim-celestial'
      : crestKey === 'monarch'
      ? 'rx-ceremony-anim-monarch'
      : 'rx-ceremony-crest-lock'
    : '';

  const handleContinue = () => {
    dismissRankUpCeremony();
  };

  const handleShare = () => {
    dismissRankUpCeremony();
    onShareRankCard?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`${isPreview ? 'Preview Ceremony' : 'Rank Ascended'}: ${newRank}`}
      onClick={(e) => {
        if (isPreview && e.target === e.currentTarget) {
          dismissRankUpCeremony();
        }
      }}
      style={{
        background: isMonarch
          ? 'radial-gradient(circle at 50% 42%, rgba(42, 8, 18, 0.96) 0%, rgba(5, 6, 12, 0.99) 74%)'
          : isSentinel
          ? 'radial-gradient(circle at 50% 42%, rgba(12, 24, 34, 0.96) 0%, rgba(4, 6, 12, 0.99) 74%)'
          : isTranscendent
          ? 'radial-gradient(circle at 50% 42%, rgba(16, 28, 22, 0.96) 0%, rgba(4, 6, 12, 0.99) 74%)'
          : 'radial-gradient(circle at 50% 42%, rgba(18, 22, 38, 0.96) 0%, rgba(4, 6, 12, 0.99) 74%)',
      }}
    >
      {/* Phase 1: Pure GPU transform/opacity shockwave + tier-distinct backdrop geometry */}
      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden"
        >
          <div
            className="rx-ceremony-shockwave w-52 h-52 rounded-full border-2"
            style={{borderColor: `${accentColor}aa`}}
          />

          {crestKey === 'nova' && (
            <>
              <div
                className="rx-ceremony-nova-slash absolute w-80 h-[2px]"
                style={
                  {
                    '--rx-deg': '45deg',
                    background: `linear-gradient(90deg, transparent, ${accentColor}, #FFFFFF, ${secondaryColor}, transparent)`,
                  } as React.CSSProperties
                }
              />
              <div
                className="rx-ceremony-nova-slash absolute w-80 h-[2px]"
                style={
                  {
                    '--rx-deg': '-45deg',
                    background: `linear-gradient(90deg, transparent, ${secondaryColor}, #FFFFFF, ${accentColor}, transparent)`,
                  } as React.CSSProperties
                }
              />
            </>
          )}

          {crestKey === 'monarch' && (
            <>
              <div
                className="rx-ceremony-streak absolute w-[2px] h-80 -top-4 opacity-50"
                style={{
                  background: `linear-gradient(180deg, transparent, #FEF08A, #E11D48, transparent)`,
                }}
              />
              <div
                className="rx-ceremony-nova-slash absolute w-96 h-[1.5px]"
                style={
                  {
                    '--rx-deg': '22deg',
                    background: `linear-gradient(90deg, transparent, #F5C451, transparent)`,
                  } as React.CSSProperties
                }
              />
              <div
                className="rx-ceremony-nova-slash absolute w-96 h-[1.5px]"
                style={
                  {
                    '--rx-deg': '-22deg',
                    background: `linear-gradient(90deg, transparent, #FB7185, transparent)`,
                  } as React.CSSProperties
                }
              />
            </>
          )}

          {crestKey === 'transcendent' && (
            <>
              <div
                className="rx-ceremony-aurora-beam absolute w-48 h-80"
                style={{
                  background:
                    'linear-gradient(180deg, transparent 0%, rgba(251,191,36,0.22) 35%, rgba(52,211,153,0.22) 65%, transparent 100%)',
                }}
              />
              <div
                className="rx-ceremony-streak absolute w-[2px] h-72 opacity-45"
                style={{
                  background:
                    'linear-gradient(180deg, transparent, #F8FAFC, #FEF08A, #34D399, transparent)',
                }}
              />
            </>
          )}

          {crestKey === 'flame' && (
            <>
              <div
                className="rx-ceremony-streak absolute w-[2px] h-64 -translate-x-10 opacity-45"
                style={{background: `linear-gradient(0deg, transparent, #F97316, #FDE047, transparent)`}}
              />
              <div
                className="rx-ceremony-streak absolute w-[2px] h-64 translate-x-10 opacity-45"
                style={{background: `linear-gradient(0deg, transparent, #FBBF24, #F97316, transparent)`}}
              />
            </>
          )}

          {crestKey === 'spark' && (
            <>
              <div
                className="rx-ceremony-streak absolute w-[1.5px] h-64 opacity-40"
                style={{background: `linear-gradient(180deg, transparent, #E2E8F0, transparent)`}}
              />
              <div
                className="rx-ceremony-nova-slash absolute w-64 h-[1.5px]"
                style={
                  {
                    '--rx-deg': '0deg',
                    background: 'linear-gradient(90deg, transparent, #FDA4AF, transparent)',
                  } as React.CSSProperties
                }
              />
            </>
          )}
        </div>
      )}

      {/* Main Ceremony Stage */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center space-y-6">
        {/* Phase 2: Tier-Distinct Crest Assembly Stage */}
        <div className="relative flex items-center justify-center w-44 h-44">
          {/* Outer Ring / Eclipse Umbra / Hexagonal / Octagonal Geometry */}
          {crestKey === 'eclipse' ? (
            <>
              <div
                className={`absolute inset-0 rounded-full border-2 border-dashed ${
                  phase >= 2 && !reducedMotion
                    ? 'rx-ceremony-eclipse-cw'
                    : phase >= 2
                    ? 'opacity-90'
                    : 'opacity-0'
                }`}
                style={{borderColor: '#C084FC'}}
              />
              <div
                className={`absolute inset-3.5 rounded-full border border-indigo-400/70 ${
                  phase >= 2 && !reducedMotion
                    ? 'rx-ceremony-eclipse-ccw'
                    : phase >= 2
                    ? 'opacity-80'
                    : 'opacity-0'
                }`}
              />
            </>
          ) : crestKey === 'sentinel' ? (
            <>
              <div
                className={`absolute inset-1 rounded-2xl border-2 rotate-45 transition-[transform,opacity] duration-500 ${
                  phase >= 2 ? 'opacity-90 scale-100' : 'opacity-0 scale-125'
                }`}
                style={{borderColor: 'rgba(45, 212, 191, 0.65)'}}
              />
              <div
                className={`absolute inset-1 rounded-2xl border border-violet-400/55 transition-[transform,opacity] duration-500 ${
                  phase >= 2 ? 'opacity-90 scale-100' : 'opacity-0 scale-75'
                }`}
              />
              {!reducedMotion && phase >= 2 && (
                <div
                  className="rx-ceremony-aegis-scan absolute inset-x-4 h-[2px] rounded-full pointer-events-none"
                  style={{
                    background: 'linear-gradient(90deg, transparent, #2DD4BF, #FFFFFF, #8B5CF6, transparent)',
                  }}
                />
              )}
            </>
          ) : (
            <div
              className={`absolute inset-0 rounded-full transition-[transform,opacity] duration-500 ${
                phase >= 2 ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
              }`}
              style={{
                border: `1.5px solid ${accentColor}75`,
                background: isTranscendent
                  ? 'radial-gradient(circle, rgba(251,191,36,0.18) 0%, rgba(52,211,153,0.14) 55%, transparent 78%)'
                  : isMonarch
                  ? 'radial-gradient(circle, rgba(225,29,72,0.2) 0%, rgba(251,191,36,0.15) 55%, transparent 78%)'
                  : `radial-gradient(circle, ${accentColor}24 0%, transparent 74%)`,
              }}
            />
          )}

          {/* Rising Ember Particles (Ember & Flame tiers — pure GPU transform + opacity) */}
          {!reducedMotion && phase >= 2 && (crestKey === 'ember' || crestKey === 'flame') && (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
              {EMBER_RISERS.map((m, idx) => (
                <span
                  key={idx}
                  className="rx-ceremony-ember-spark absolute bottom-4 w-1.5 h-1.5 rounded-full"
                  style={
                    {
                      left: m.left,
                      backgroundColor: idx % 2 === 0 ? accentColor : '#FDE047',
                      '--rx-ex': m.x,
                      animationDelay: m.delay,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {/* Lightweight 6-point radial star nodes for higher astral tiers */}
          {!reducedMotion &&
            phase >= 2 &&
            (crestKey === 'celestial' || crestKey === 'transcendent' || crestKey === 'monarch') && (
              <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                {SPARK_ANGLES_6.map((deg) => (
                  <span
                    key={deg}
                    className="absolute left-1/2 top-1/2 w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor: deg % 120 === 0 ? accentColor : secondaryColor,
                      transform: `translate3d(-50%, -50%, 0) rotate(${deg}deg) translate3d(0, -82px, 0)`,
                      opacity: 0.9,
                    }}
                  />
                ))}
              </div>
            )}

          {/* Monarch Imperial Crossed Blades + Descending 24k Gold Crown Ceremony Regalia */}
          {crestKey === 'monarch' && phase >= 2 && (
            <>
              <svg
                viewBox="0 0 180 180"
                aria-hidden="true"
                className={`absolute -inset-4 w-[calc(100%+2rem)] h-[calc(100%+2rem)] pointer-events-none ${
                  !reducedMotion ? 'rx-ceremony-part-wings' : ''
                }`}
              >
                <defs>
                  <linearGradient id="rx-monarch-sword-l" x1="20" y1="20" x2="160" y2="160" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="45%" stopColor="#FEF08A" />
                    <stop offset="100%" stopColor="#F59E0B" />
                  </linearGradient>
                  <linearGradient id="rx-monarch-sword-r" x1="160" y1="20" x2="20" y2="160" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="45%" stopColor="#FB7185" />
                    <stop offset="100%" stopColor="#E11D48" />
                  </linearGradient>
                </defs>
                {/* Left Imperial Blade */}
                <path
                  d="M22 20L34 26L146 138L154 154L138 146L26 34L22 20Z"
                  fill="url(#rx-monarch-sword-l)"
                  opacity="0.92"
                />
                <path
                  d="M128 144L144 128"
                  stroke="#FBBF24"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                {/* Right Imperial Blade */}
                <path
                  d="M158 20L146 26L34 138L26 154L42 146L154 34L158 20Z"
                  fill="url(#rx-monarch-sword-r)"
                  opacity="0.92"
                />
                <path
                  d="M52 144L36 128"
                  stroke="#FBBF24"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
              </svg>

              {/* Descending 24k Gold Sovereign Crown */}
              <svg
                viewBox="0 0 80 48"
                aria-hidden="true"
                className={`absolute -top-8 left-1/2 -translate-x-1/2 w-16 h-10 z-20 pointer-events-none drop-shadow-[0_4px_14px_rgba(251,191,36,0.65)] ${
                  !reducedMotion ? 'rx-ceremony-anim-monarch' : ''
                }`}
              >
                <defs>
                  <linearGradient id="rx-monarch-crown-top" x1="10" y1="6" x2="70" y2="42" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FEF08A" />
                    <stop offset="50%" stopColor="#FBBF24" />
                    <stop offset="100%" stopColor="#D97706" />
                  </linearGradient>
                </defs>
                <path
                  d="M10 38L16 14L30 25L40 7L50 25L64 14L70 38H10Z"
                  fill="url(#rx-monarch-crown-top)"
                  stroke="#FEF08A"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <rect x="10" y="38" width="60" height="5" rx="2.5" fill="#B45309" stroke="#FEF08A" strokeWidth="1" />
                <circle cx="40" cy="6" r="2.6" fill="#F43F5E" stroke="#FEF08A" strokeWidth="0.9" />
                <circle cx="16" cy="13" r="2" fill="#FEF08A" />
                <circle cx="64" cy="13" r="2" fill="#FEF08A" />
                <circle cx="40" cy="29" r="2.5" fill="#E11D48" stroke="#FEF08A" strokeWidth="0.8" />
              </svg>
            </>
          )}

          {/* Staggered Multi-Part Crest Lock-In */}
          <div
            className={`relative z-10 w-36 h-36 flex items-center justify-center overflow-visible ${
              phase >= 2 ? stageMotionClass : 'opacity-0'
            }`}
          >
            <div
              aria-hidden="true"
              className="absolute inset-2 rounded-full blur-2xl pointer-events-none"
              style={{
                background: isTranscendent
                  ? 'radial-gradient(circle, rgba(251,191,36,0.42), rgba(52,211,153,0.28), transparent 72%)'
                  : isMonarch
                  ? 'radial-gradient(circle, rgba(244,63,94,0.48), rgba(251,191,36,0.28), transparent 72%)'
                  : isSentinel
                  ? 'radial-gradient(circle, rgba(20,184,166,0.42), rgba(139,92,246,0.32), transparent 72%)'
                  : `radial-gradient(circle, ${secondaryColor}44, transparent 72%)`,
              }}
            />
            <RankCrest
              rank={newRank}
              animated={!reducedMotion}
              className="relative z-10 w-full h-full"
              outerRingClassName={phase >= 2 && !reducedMotion ? 'rx-ceremony-part-ring' : ''}
              wingsClassName={phase >= 2 && !reducedMotion ? 'rx-ceremony-part-wings' : ''}
              coreSigilClassName={phase >= 2 && !reducedMotion ? 'rx-ceremony-part-core' : ''}
            />
          </div>
        </div>

        {/* Phase 3: Title Slam + Milestone Pill + CTAs */}
        <div
          className={`space-y-4 w-full transition-opacity duration-300 ${
            phase >= 3 ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/8 border border-white/15 text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-slate-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {isPreview
                  ? `${CEREMONY_SIGNATURE_LABEL[crestKey]} • Preview`
                  : `Rank Ascended • ${CEREMONY_SIGNATURE_LABEL[crestKey]}`}
              </span>
            </div>

            <h2
              className={`font-display text-3xl sm:text-4xl font-black uppercase tracking-wider ${
                phase >= 3 && !reducedMotion ? 'rx-ceremony-title-slam' : ''
              } ${
                isTranscendent
                  ? 'bg-gradient-to-r from-slate-50 via-amber-200 via-yellow-300 to-emerald-300 bg-clip-text text-transparent'
                  : isMonarch
                  ? 'bg-gradient-to-r from-amber-100 via-amber-300 via-rose-200 to-rose-400 bg-clip-text text-transparent'
                  : isSentinel
                  ? 'bg-gradient-to-r from-teal-200 via-emerald-200 to-violet-300 bg-clip-text text-transparent'
                  : 'bg-gradient-to-r from-white via-amber-100 to-slate-200 bg-clip-text text-transparent'
              }`}
            >
              {newRank}
            </h2>
          </div>

          {/* Transition & XP Milestone Pill */}
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-2xl bg-black/55 border border-white/15 text-xs text-slate-200 font-mono tabular-nums">
            <span className="text-slate-400">{prevRank}</span>
            <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
            <span className="font-bold" style={{color: accentColor}}>
              {newRank}
            </span>
            <span className="text-white/25">•</span>
            <span>{seasonalXP.toLocaleString()} Seasonal XP</span>
            <span className="text-white/25">•</span>
            <span className="text-slate-400">{lifetimeXP.toLocaleString()} Lifetime</span>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleContinue}
              className="rx-pill-cta w-full sm:w-auto min-h-[44px] px-6 rounded-xl text-sm font-bold text-white cursor-pointer"
            >
              {isPreview ? 'Close Preview' : 'Continue'}
            </button>
            {!isPreview && onShareRankCard && (
              <button
                type="button"
                onClick={handleShare}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Share2 className="w-4 h-4 text-amber-300" />
                <span>Share Rank Card</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
