import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight, Share2, Sparkles} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {
  CREST_ASSEMBLY_TIMINGS,
  CREST_THEME_PALETTES,
  type RankCrestKey,
  normalizeRankCrestKey,
} from '../services/crestEmblems';
import {resolveRankColor} from './AstralRankBadge';
import {CrestAssemblyStage} from './CrestAssemblyStage';

interface RankUpCeremonyModalProps {
  onShareRankCard?: () => void;
}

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
    }, CREST_ASSEMBLY_TIMINGS.stage2Wings.startMs);
    const t3 = window.setTimeout(() => {
      setPhase(3);
    }, CREST_ASSEMBLY_TIMINGS.ignitionMs);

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
  const palette = CREST_THEME_PALETTES[crestKey];
  const isMonarch = crestKey === 'monarch';
  const isSentinel = crestKey === 'sentinel';
  const isTranscendent = crestKey === 'transcendent';

  const accentColor = palette.primary || resolveRankColor(newRank);
  const secondaryColor = isTranscendent ? '#38BDF8' : palette.secondary;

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
        backgroundColor: '#040407',
        backgroundImage: isMonarch
          ? 'radial-gradient(circle at 50% 42%, rgba(251, 191, 36, 0.24) 0%, rgba(225, 29, 72, 0.14) 28%, rgba(8, 8, 12, 0.94) 56%, #040407 88%)'
          : isSentinel
          ? 'radial-gradient(circle at 50% 42%, rgba(20, 184, 166, 0.22) 0%, rgba(139, 92, 246, 0.14) 28%, rgba(7, 9, 14, 0.94) 56%, #040407 88%)'
          : isTranscendent
          ? 'radial-gradient(circle at 50% 42%, rgba(251, 191, 36, 0.24) 0%, rgba(56, 189, 248, 0.16) 28%, rgba(7, 9, 15, 0.94) 56%, #040407 88%)'
          : `radial-gradient(circle at 50% 42%, ${accentColor}26 0%, ${secondaryColor}16 28%, #06070a 56%, #040407 88%)`,
      }}
    >
      {/* Seamless Nebula Starfield Dust Layer */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-35"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 24%, rgba(255,255,255,0.6) 0.7px, transparent 1.2px), radial-gradient(circle at 82% 30%, rgba(255,255,255,0.5) 0.7px, transparent 1.2px), radial-gradient(circle at 30% 76%, rgba(255,255,255,0.45) 0.6px, transparent 1px), radial-gradient(circle at 74% 80%, rgba(255,255,255,0.5) 0.7px, transparent 1.2px)',
          backgroundSize: '240px 240px',
        }}
      />

      {/* Main Ceremony Stage */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center space-y-6 bg-transparent">
        {/* Phase 2: 256px COD Prestige Emblem Assembly Showcase inside seamless nebula aura */}
        <div className="relative flex items-center justify-center w-[288px] h-[288px] bg-transparent overflow-visible">
          <div
            aria-hidden="true"
            className={`absolute -inset-6 rounded-full blur-3xl transition-[transform,opacity] duration-500 ${
              phase >= 2 ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
            }`}
            style={{
              background: isTranscendent
                ? 'radial-gradient(circle, rgba(251,191,36,0.22) 0%, rgba(56,189,248,0.16) 52%, transparent 78%)'
                : isMonarch
                ? 'radial-gradient(circle, rgba(251,191,36,0.22) 0%, rgba(225,29,72,0.16) 52%, transparent 78%)'
                : isSentinel
                ? 'radial-gradient(circle, rgba(20,184,166,0.22) 0%, rgba(139,92,246,0.16) 52%, transparent 78%)'
                : `radial-gradient(circle, ${accentColor}28 0%, ${secondaryColor}18 52%, transparent 78%)`,
            }}
          />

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

          {/* 256px 4-Stage COD Prestige Emblem Assembly Showcase */}
          <CrestAssemblyStage
            crestKey={crestKey}
            sizeClass="relative z-10 w-64 h-64 bg-transparent"
            reducedMotion={reducedMotion}
          />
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
                  ? 'bg-gradient-to-r from-slate-50 via-amber-200 via-yellow-200 to-sky-300 bg-clip-text text-transparent'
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

          {/* Sovereign Governance Subtitle or Transition & XP Milestone Pill */}
          {isMonarch || isSentinel ? (
            <div className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-black/55 border border-white/15 text-xs text-slate-200 font-mono">
              <span className="font-bold uppercase tracking-wider" style={{color: accentColor}}>
                {isMonarch ? 'Supreme Sovereign Apex' : 'Sovereign Guardian'}
              </span>
              <span className="text-white/25">•</span>
              <span className="text-slate-300">Appointed Role</span>
            </div>
          ) : (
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
          )}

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
