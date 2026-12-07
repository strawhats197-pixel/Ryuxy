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
    ? '#F5C451'
    : isSentinel
    ? '#38BDF8'
    : resolveRankColor(newRank);
  const secondaryColor = isMonarch
    ? '#E11D48'
    : isSentinel
    ? '#818CF8'
    : isTranscendent
    ? '#F472B6'
    : crestKey === 'flame'
    ? '#FBBF24'
    : crestKey === 'nova'
    ? '#EC4899'
    : crestKey === 'eclipse'
    ? '#6366F1'
    : crestKey === 'celestial'
    ? '#818CF8'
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
          ? 'radial-gradient(circle at 50% 42%, rgba(11, 20, 48, 0.96) 0%, rgba(4, 6, 12, 0.99) 74%)'
          : isTranscendent
          ? 'radial-gradient(circle at 50% 42%, rgba(20, 18, 46, 0.96) 0%, rgba(4, 6, 12, 0.99) 74%)'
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
                    'linear-gradient(180deg, transparent 0%, rgba(56,189,248,0.22) 35%, rgba(244,114,182,0.2) 65%, transparent 100%)',
                }}
              />
              <div
                className="rx-ceremony-streak absolute w-[2px] h-72 opacity-45"
                style={{
                  background:
                    'linear-gradient(180deg, transparent, #38BDF8, #FEF08A, #F472B6, transparent)',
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
                style={{borderColor: 'rgba(56, 189, 248, 0.6)'}}
              />
              <div
                className={`absolute inset-1 rounded-2xl border border-indigo-400/50 transition-[transform,opacity] duration-500 ${
                  phase >= 2 ? 'opacity-90 scale-100' : 'opacity-0 scale-75'
                }`}
              />
              {!reducedMotion && phase >= 2 && (
                <div
                  className="rx-ceremony-aegis-scan absolute inset-x-4 h-[2px] rounded-full pointer-events-none"
                  style={{
                    background: 'linear-gradient(90deg, transparent, #38BDF8, #FFFFFF, #818CF8, transparent)',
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
                  ? 'radial-gradient(circle, rgba(56,189,248,0.18) 0%, rgba(244,114,182,0.12) 55%, transparent 78%)'
                  : isMonarch
                  ? 'radial-gradient(circle, rgba(225,29,72,0.2) 0%, rgba(245,196,81,0.15) 55%, transparent 78%)'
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

          {/* Staggered Multi-Part Crest Lock-In */}
          <div
            className={`relative z-10 w-32 h-32 rounded-full flex items-center justify-center border border-white/25 p-2 ${
              phase >= 2 ? stageMotionClass : 'opacity-0'
            }`}
            style={{
              background: isTranscendent
                ? 'linear-gradient(145deg, #0b1024 0%, #171333 100%)'
                : isMonarch
                ? 'linear-gradient(145deg, #1b050b 0%, #2a0812 100%)'
                : isSentinel
                ? 'linear-gradient(145deg, #070d20 0%, #111838 100%)'
                : 'linear-gradient(145deg, #090b13 0%, #131826 100%)',
              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.24), 0 0 24px -4px ${secondaryColor}66`,
            }}
          >
            <RankCrest
              rank={newRank}
              animated={!reducedMotion}
              className="w-full h-full"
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
                  ? 'bg-gradient-to-r from-slate-50 via-sky-300 via-pink-300 to-amber-200 bg-clip-text text-transparent'
                  : isMonarch
                  ? 'bg-gradient-to-r from-amber-100 via-amber-300 via-rose-200 to-rose-400 bg-clip-text text-transparent'
                  : isSentinel
                  ? 'bg-gradient-to-r from-cyan-100 via-sky-300 to-indigo-300 bg-clip-text text-transparent'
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
