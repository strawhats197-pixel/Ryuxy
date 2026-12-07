import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight, Share2, Sparkles} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {resolveRankColor} from './AstralRankBadge';
import {RankCrest} from './RankCrest';

interface RankUpCeremonyModalProps {
  onShareRankCard?: () => void;
}

const SPARK_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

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
          navigator.vibrate?.([30, 40, 60]);
        } catch {
          // Ignore unsupported vibration APIs
        }
      }
    }, 500);
    const t3 = window.setTimeout(() => {
      setPhase(3);
    }, 1300);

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
  const isMonarch = newRank === 'Monarch';
  const isSentinel = newRank === 'Sentinel';
  const isTranscendent = newRank === 'Transcendent';
  const accentColor = isMonarch
    ? '#F5C451'
    : isSentinel
    ? '#38BDF8'
    : resolveRankColor(newRank);
  const secondaryCeremonyColor = isMonarch
    ? '#E11D48'
    : isSentinel
    ? '#818CF8'
    : isTranscendent
    ? '#F472B6'
    : accentColor;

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
        background:
          'radial-gradient(circle at 50% 42%, rgba(18, 22, 38, 0.94) 0%, rgba(4, 6, 12, 0.98) 72%)',
        backdropFilter: 'blur(16px)',
      }}
    >
      {/* Phase 1: Converging Light Streaks & Shockwave Ring */}
      {!reducedMotion && (
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="rx-ceremony-shockwave w-56 h-56 rounded-full border-2"
            style={{
              borderColor: isTranscendent ? '#38BDF8' : accentColor,
              boxShadow: `0 0 42px ${isTranscendent ? 'rgba(244,114,182,0.5)' : `${secondaryCeremonyColor}75`}`,
            }}
          />
          <div
            className="rx-ceremony-streak absolute w-[2px] h-72 -top-6 opacity-40"
            style={{
              background: `linear-gradient(180deg, transparent, ${isTranscendent ? '#38BDF8' : accentColor}, transparent)`,
            }}
          />
          <div
            className="rx-ceremony-streak absolute w-[2px] h-72 -bottom-6 opacity-40"
            style={{
              background: `linear-gradient(0deg, transparent, ${secondaryCeremonyColor}, transparent)`,
            }}
          />
        </div>
      )}

      {/* Main Ceremony Stage */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center space-y-6">
        {/* Phase 2: Multi-Piece Crest Assembly (outerRing + wings + coreSigil) & Radial Sparks */}
        <div className="relative flex items-center justify-center w-44 h-44">
          {/* Outer Rotating Halo Bezel */}
          <div
            className={`absolute inset-0 rounded-full transition-all duration-500 ${
              phase >= 2 ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
            }`}
            style={{
              border: `1.5px solid ${isTranscendent ? 'rgba(56,189,248,0.5)' : `${accentColor}65`}`,
              boxShadow: `0 0 54px -8px ${isTranscendent ? 'rgba(56,189,248,0.55)' : `${secondaryCeremonyColor}85`}`,
              background: isTranscendent
                ? 'radial-gradient(circle, rgba(56,189,248,0.18) 0%, rgba(244,114,182,0.14) 55%, transparent 78%)'
                : isMonarch
                ? 'radial-gradient(circle, rgba(225,29,72,0.22) 0%, rgba(245,196,81,0.16) 55%, transparent 78%)'
                : `radial-gradient(circle, ${accentColor}26 0%, transparent 74%)`,
            }}
          />

          {/* Inner Geometric Ring */}
          <div
            className={`absolute inset-3 rounded-full border border-white/20 transition-all duration-500 ${
              phase >= 2 ? 'opacity-100 scale-100' : 'opacity-0 scale-125'
            }`}
          />

          {/* Radial Sparks */}
          {!reducedMotion && phase >= 2 && (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
              {SPARK_ANGLES.map((deg) => (
                <span
                  key={deg}
                  className="absolute left-1/2 top-1/2 w-1.5 h-1.5 rounded-full"
                  style={{
                    backgroundColor:
                      deg % 60 === 0 ? accentColor : secondaryCeremonyColor,
                    boxShadow: `0 0 10px ${isTranscendent ? '#FEF08A' : accentColor}`,
                    transform: `translate(-50%, -50%) rotate(${deg}deg) translateY(-82px)`,
                    opacity: 0.85,
                  }}
                />
              ))}
            </div>
          )}

          {/* Staggered Multi-Part Crest Lock-In */}
          <div
            className={`relative z-10 w-32 h-32 rounded-full flex items-center justify-center border border-white/25 p-2 ${
              phase >= 2 ? (reducedMotion ? '' : 'rx-ceremony-crest-lock') : 'opacity-0'
            }`}
            style={{
              background: isTranscendent
                ? 'linear-gradient(145deg, #0b1024 0%, #171333 100%)'
                : isMonarch
                ? 'linear-gradient(145deg, #1b050b 0%, #2a0812 100%)'
                : isSentinel
                ? 'linear-gradient(145deg, #070d20 0%, #111838 100%)'
                : 'linear-gradient(145deg, #090b13 0%, #131826 100%)',
              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), 0 0 34px -4px ${secondaryCeremonyColor}`,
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
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/8 border border-white/15 text-[11px] font-mono font-bold uppercase tracking-[0.22em] text-slate-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {isPreview
                  ? isMonarch || isSentinel
                    ? 'CEREMONY PREVIEW • SOVEREIGN ROLE'
                    : 'CEREMONY PREVIEW • ASTRAL RANK'
                  : 'RANK ASCENDED'}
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
              style={
                isTranscendent || isMonarch || isSentinel
                  ? undefined
                  : {
                      textShadow: `0 0 28px ${accentColor}65`,
                    }
              }
            >
              {newRank}
            </h2>
          </div>

          {/* Transition & XP Milestone Pill */}
          <div className="inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-2xl bg-black/50 border border-white/15 text-xs text-slate-200 font-mono tabular-nums">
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
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition"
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
