import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FastForward,
  RotateCcw,
  Share2,
  User,
} from 'lucide-react';
import {SEQUENCE_EMBLEM_ASSETS} from '../assets/sequenceEmblems';
import {useVault} from '../context/VaultContext';
import {playAscensionChime} from '../services/ascensionAudio';
import {COLLECTOR_EMBLEMS} from '../services/collectorEmblems';
import {triggerHaptic} from '../services/haptics';
import {getWaveEvolutionProfile} from '../services/part2Logic';
import {getSequenceByNumber, SequenceNumber} from '../services/xpConstants';
import {
  SEQUENCE_ORDER_ASC,
  classifySwipeGesture,
  getAdjacentSequence,
  getForgeChoreographySpec,
} from '../utils/celestialForge';
import {CelestialForgeStage} from './CelestialForgeStage';
import {
  CollectorEmblem,
  TierBezelArchitecture,
} from './CollectorEmblem';
import {
  AvatarEnergyWaveFrame,
  NavPerimeterEnergyWave,
} from './NavEnergyWave';
import type {LuxuryFrameKey} from './SovereignRoleBadge';

export interface SequenceAscensionCeremonyProps {
  sequenceNumber: SequenceNumber;
  totalXp: number;
  queueRemaining: number;
  isReplay?: boolean;
  soundEnabled?: boolean;
  hapticsEnabled?: boolean;
  reducedMotion?: boolean;
  onSelectSequence?: (seq: SequenceNumber) => void;
  onNext: () => void;
  onSkipAll: () => void;
  onShare?: () => void;
}

function getCeremonyPalette(seq: SequenceNumber) {
  const meta = getSequenceByNumber(seq);
  const emb = COLLECTOR_EMBLEMS[meta.emblemKey] ?? COLLECTOR_EMBLEMS.newbie;
  const asset = SEQUENCE_EMBLEM_ASSETS[meta.emblemKey];
  return {meta, emb, asset};
}

/**
 * Flagship open-stage obsidian Sequence Emblem Preview & Ascension Ceremony
 * powered by bespoke per-Sequence Celestial Forge choreographies and swipe navigation.
 */
export const SequenceAscensionCeremony: React.FC<SequenceAscensionCeremonyProps> = ({
  sequenceNumber,
  totalXp,
  queueRemaining,
  isReplay = false,
  soundEnabled = true,
  hapticsEnabled = true,
  reducedMotion = false,
  onSelectSequence,
  onNext,
  onSkipAll,
  onShare,
}) => {
  const {user, activeAvatarUrl} = useVault();
  const [internalSeq, setInternalSeq] = useState<SequenceNumber>(sequenceNumber);
  const [replayKey, setReplayKey] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const fxFiredKeyRef = useRef<string | null>(null);
  const swipeStartRef = useRef<{x: number; y: number} | null>(null);

  useEffect(() => {
    setInternalSeq(sequenceNumber);
  }, [sequenceNumber]);

  const canNavigate = isReplay || typeof onSelectSequence === 'function';
  const activeSeq = onSelectSequence ? sequenceNumber : internalSeq;

  const {meta, emb, asset} = useMemo(
    () => getCeremonyPalette(activeSeq),
    [activeSeq]
  );
  const forgeSpec = useMemo(
    () => getForgeChoreographySpec(activeSeq),
    [activeSeq]
  );

  const previewAvatarUrl = user && activeAvatarUrl && !avatarFailed ? activeAvatarUrl : null;
  const previewDisplayName = user?.displayName?.trim() || 'Ryuxy Explorer';

  useEffect(() => {
    setAvatarFailed(false);
  }, [activeAvatarUrl]);

  const navigateToSequence = useCallback(
    (target: SequenceNumber) => {
      if (!canNavigate || target === activeSeq) return;
      if (onSelectSequence) {
        onSelectSequence(target);
      } else {
        setInternalSeq(target);
      }
      setReplayKey((k) => k + 1);
    },
    [canNavigate, activeSeq, onSelectSequence]
  );

  const stepSequence = useCallback(
    (direction: 'prev' | 'next') => {
      const nextSeq = getAdjacentSequence(activeSeq, direction);
      if (nextSeq !== activeSeq) {
        navigateToSequence(nextSeq);
      }
    },
    [activeSeq, navigateToSequence]
  );

  useEffect(() => {
    const key = `${activeSeq}-${replayKey}`;
    if (fxFiredKeyRef.current !== key) {
      fxFiredKeyRef.current = key;
      playAscensionChime(activeSeq, {enabled: soundEnabled});
      const pattern =
        activeSeq === 0
          ? [36, 40, 56, 42, 85]
          : activeSeq <= 3
          ? [28, 34, 62]
          : [20, 30, 42];
      triggerHaptic(pattern, hapticsEnabled);
    }
  }, [activeSeq, replayKey, soundEnabled, hapticsEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (queueRemaining >= 2 && !isReplay) onSkipAll();
        else onNext();
        return;
      }
      if (!canNavigate) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepSequence('prev');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepSequence('next');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [queueRemaining, isReplay, canNavigate, onNext, onSkipAll, stepSequence]);

  const handleCardPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!canNavigate) return;
    swipeStartRef.current = {x: e.clientX, y: e.clientY};
  }, [canNavigate]);

  const handleCardPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!canNavigate || !swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    const dir = classifySwipeGesture(dx, dy, 48, 1.4);
    if (dir === 'left') {
      // Swipe left -> advance toward Seq 0 (next)
      stepSequence('next');
    } else if (dir === 'right') {
      // Swipe right -> retreat toward Seq 9 (prev)
      stepSequence('prev');
    }
  }, [canNavigate, stepSequence]);

  const handleCardPointerCancel = useCallback(() => {
    swipeStartRef.current = null;
  }, []);

  const hasMoreQueued = queueRemaining >= 2 && !isReplay;
  const isAtFirst = activeSeq === 9;
  const isAtLast = activeSeq === 0;
  const previewCoatKey = meta.emblemKey as LuxuryFrameKey;
  const waveProfile = useMemo(
    () => getWaveEvolutionProfile(previewCoatKey),
    [previewCoatKey]
  );

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 640px)');
    const sync = () => setIsDesktopViewport(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const strandReadout = `${waveProfile.strands} strand${waveProfile.strands === 1 ? '' : 's'} · ${waveProfile.tabStrands} tab${waveProfile.effectLabel ? ` · ${waveProfile.effectLabel}` : ''}`;
  const baseHeroPx = isDesktopViewport ? 212 : 200;
  const crestDisplayPx = Math.round(baseHeroPx * asset.opticalScale);
  const lowerMaterial = emb.materialName.toLowerCase();
  const avatarRingCopy = lowerMaterial.includes('obsidian')
    ? `Synced ${lowerMaterial} electric ring around your profile avatar and active nav bar.`
    : emb.materialName.includes('&')
      ? `Synced obsidian, ${lowerMaterial} electric ring around your profile avatar and active nav bar.`
      : `Synced obsidian & ${lowerMaterial} electric ring around your profile avatar and active nav bar.`;

  return createPortal(
    <div
      data-testid="sequence-ascension-ceremony"
      data-sequence={activeSeq}
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${meta.fullLabel}`}
      className="fixed inset-0 z-[220] w-full bg-[#040508]/96 backdrop-blur-xl text-white overflow-y-auto overflow-x-hidden flex items-center justify-center min-h-full px-0 py-2 sm:p-4"
      style={{
        paddingTop: 'max(env(safe-area-inset-top, 0px), 10px)',
        paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)',
      }}
    >
      {/* Full-viewport atmospheric tier wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 transition-all duration-500 ease-out"
        style={{
          background: `radial-gradient(ellipse 92% 72% at 50% 38%, ${forgeSpec.secondary}${activeSeq === 0 ? '2e' : '22'} 0%, ${forgeSpec.deep}1a 48%, rgba(4,5,8,0.96) 84%, #040508 100%)`,
        }}
      />

      {/* Open Atmospheric Obsidian Showcase Sheet */}
      <div
        data-testid="milestone-sanctuary-card"
        onPointerDown={handleCardPointerDown}
        onPointerUp={handleCardPointerUp}
        onPointerCancel={handleCardPointerCancel}
        className="relative z-10 w-[calc(100%-16px)] max-w-lg h-auto max-h-[94dvh] overflow-y-auto overflow-x-hidden my-auto rounded-3xl bg-[#06070B]/98 px-4 pt-3 pb-3.5 sm:px-5 sm:pt-4 sm:pb-4.5 flex flex-col gap-2 touch-pan-y"
        style={{
          border: `1px solid ${forgeSpec.primary}2b`,
          boxShadow: `0 0 0 1px rgba(255,255,255,0.04), 0 0 42px -18px ${forgeSpec.secondary}4d, 0 28px 72px -18px rgba(0,0,0,0.96)`,
          transition: 'border-color 500ms ease, box-shadow 500ms ease',
        }}
      >
        {/* Live Tier-Shifting Volumetric Radial Spotlight behind the open emblem stage */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[430px] z-0 transition-all duration-500 ease-out"
          style={{
            background: `radial-gradient(circle 225px at 50% 50%, ${forgeSpec.primary}${Math.round(forgeSpec.spotlightOpacity * 255).toString(16).padStart(2, '0')} 0%, ${forgeSpec.secondary}26 36%, ${forgeSpec.deep}10 64%, transparent 82%)`,
          }}
        />

        {/* Subtle Feathered Top-Down Volumetric Light Cone illuminating the emblem */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -top-6 -translate-x-1/2 w-[96%] max-w-[440px] h-[360px] z-0 transition-all duration-500 ease-out"
          style={{
            background: `conic-gradient(from 180deg at 50% 0%, transparent 132deg, ${forgeSpec.core}12 152deg, ${forgeSpec.primary}1c 180deg, ${forgeSpec.core}12 208deg, transparent 228deg)`,
            WebkitMaskImage:
              'linear-gradient(180deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.65) 55%, transparent 100%)',
            maskImage:
              'linear-gradient(180deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.65) 55%, transparent 100%)',
            filter: 'blur(14px)',
          }}
        />

        {/* Top Bar: Single Clean "← Back to Sequences" Button (no duplicate ×) */}
        <div className="relative z-20 flex items-center justify-between gap-2 min-w-0">
          <button
            type="button"
            data-testid="ascension-back-btn"
            onClick={onNext}
            className="min-h-[38px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-sm font-semibold text-white/90 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{isReplay ? 'Back to Sequences' : 'Done'}</span>
          </button>

          {hasMoreQueued && (
            <button
              type="button"
              data-testid="ascension-skip-all"
              onClick={onSkipAll}
              className="min-h-[38px] px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-semibold text-white/90 inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
            >
              <span>Skip All ({queueRemaining})</span>
              <FastForward className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Sequence Eyebrow, Title & Material Pill (consistent single-or-wrapped height prevents bounce) */}
        <div className="relative z-20 text-left space-y-1 px-0.5 min-w-0 min-h-[60px] sm:min-h-[54px] flex flex-col justify-start">
          <div
            data-testid="ceremony-xp-label"
            className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-slate-400 tabular-nums"
          >
            {isReplay
              ? `${meta.label.toUpperCase()} · ${meta.minXp.toLocaleString()} XP · EMBLEM & AURA`
              : `${meta.label.toUpperCase()} · ${totalXp.toLocaleString()} XP · ASCENDED`}
          </div>

          <div className="flex items-center gap-x-2 gap-y-1 flex-wrap min-w-0">
            <h2
              className={`font-display text-[clamp(1.24rem,5vw,1.8rem)] font-black uppercase tracking-[0.07em] leading-none bg-gradient-to-r bg-clip-text text-transparent ${emb.titleGradientClass}`}
            >
              {meta.title}
            </h2>

            <span
              className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] sm:text-[9.5px] font-mono font-medium tracking-[0.02em] whitespace-nowrap transition-colors duration-500"
              style={{
                color: emb.lightHex,
                backgroundColor: `${emb.midHex}1a`,
                border: `1px solid ${emb.midHex}52`,
              }}
            >
              {emb.materialName}
            </span>
          </div>
        </div>

        {/* OPEN CINEMATIC HERO STAGE (ZERO cramped bordered inner box) */}
        <section
          data-testid="ceremony-center-stage"
          className="relative z-10 w-full flex flex-col items-center justify-center text-center overflow-visible"
        >
          {/* Edge < / > Chevrons flanking the open stage */}
          {canNavigate && (
            <>
              <button
                type="button"
                data-testid="seq-nav-prev"
                aria-label="Previous sequence"
                disabled={isAtFirst}
                onClick={() => stepSequence('prev')}
                className={`absolute -left-2 sm:-left-1 top-[128px] -translate-y-1/2 z-30 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border transition-all ${
                  isAtFirst
                    ? 'bg-white/[0.02] border-white/[0.05] text-white/20 cursor-not-allowed'
                    : 'bg-black/45 hover:bg-white/[0.12] border-white/[0.14] text-white/80 hover:text-white active:scale-90 cursor-pointer backdrop-blur-md'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-testid="seq-nav-next"
                aria-label="Next sequence"
                disabled={isAtLast}
                onClick={() => stepSequence('next')}
                className={`absolute -right-2 sm:-right-1 top-[128px] -translate-y-1/2 z-30 w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border transition-all ${
                  isAtLast
                    ? 'bg-white/[0.02] border-white/[0.05] text-white/20 cursor-not-allowed'
                    : 'bg-black/45 hover:bg-white/[0.12] border-white/[0.14] text-white/80 hover:text-white active:scale-90 cursor-pointer backdrop-blur-md'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Celestial Forge 60fps Canvas + Bespoke SVG + Interactive 3D Medal Tilt */}
          <CelestialForgeStage
            sequenceNumber={activeSeq}
            replayKey={replayKey}
            crestSizePx={crestDisplayPx}
            reducedMotion={reducedMotion}
          >
            {/* Living soft ambient aura hugging the crest */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute rounded-full transition-colors duration-500 ${
                reducedMotion ? 'opacity-[0.3]' : 'rx-cer-aura-breathe'
              }`}
              style={{
                inset: '-14%',
                background: `radial-gradient(circle, ${forgeSpec.secondary}88 0%, ${forgeSpec.deep}4d 45%, rgba(6,7,11,0) 74%)`,
              }}
            />

            {/* Unclipped high-resolution Sequence Crest PNG inside its outer breakout SVG frame */}
            <div
              className="relative z-10 flex items-center justify-center rounded-full"
              style={{
                filter: `drop-shadow(0 0 14px ${forgeSpec.secondary}66) drop-shadow(0 10px 26px rgba(0,0,0,0.78))`,
              }}
            >
              <CollectorEmblem
                emblemKey={meta.emblemKey}
                sizePx={crestDisplayPx}
                showAmbientGlow={false}
                hideBezel
                crisp
                raw={false}
              />
            </div>

            {/* Outer breakout metallic frame & cardinal spires */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 overflow-visible"
            >
              <TierBezelArchitecture
                emblemKey={meta.emblemKey}
                compact={false}
                layer="frame"
              />
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 overflow-visible"
            >
              <TierBezelArchitecture
                emblemKey={meta.emblemKey}
                compact={false}
                layer="spires"
              />
            </div>
          </CelestialForgeStage>

          {/* Generous mt-4 vertical clearance below the hero emblem & breakout spikes */}
          <div
            key={`caption-${activeSeq}-${replayKey}`}
            className={`relative z-20 mt-4 space-y-1 max-w-[330px] sm:max-w-[400px] ${
              reducedMotion ? '' : 'rx-cer-text-rise'
            }`}
          >
            <div className="font-display text-[14px] font-bold text-[#F1F5F9] leading-snug text-balance">
              {emb.insigniaLabel}
            </div>
            <p className="text-[11.5px] text-slate-400 leading-snug text-balance">
              {emb.description}
            </p>
          </div>

          {/* Replay Ascension trigger */}
          <div className="relative z-20 pt-2">
            <button
              type="button"
              data-testid="ascension-replay-btn"
              onClick={() => setReplayKey((k) => k + 1)}
              className="min-h-[34px] px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.14] text-[11.5px] font-semibold text-white/90 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay Ascension</span>
            </button>
          </div>

          {/* Tactile 10-Dot Sequence Rail (Seq 9 -> Seq 0 left-to-right) */}
          {canNavigate && (
            <nav
              aria-label="Sequence tier selector"
              data-testid="sequence-dot-rail"
              className="relative z-20 mt-1.5 flex items-center justify-center gap-0.5 sm:gap-1"
            >
              {SEQUENCE_ORDER_ASC.map((seq) => {
                const isActive = seq === activeSeq;
                const dotSpec = getForgeChoreographySpec(seq);
                const dotMeta = getSequenceByNumber(seq);
                return (
                  <button
                    key={seq}
                    type="button"
                    data-testid={`sequence-dot-${seq}`}
                    aria-label={`Preview ${dotMeta.fullLabel}`}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => navigateToSequence(seq)}
                    className="py-2 px-1 flex items-center justify-center cursor-pointer group focus:outline-none"
                  >
                    <span
                      className={`block rounded-full transition-all duration-300 ease-out ${
                        isActive ? 'w-6 h-1.5' : 'w-1.5 h-1.5 group-hover:scale-125'
                      }`}
                      style={{
                        backgroundColor: isActive ? dotSpec.primary : 'rgba(255,255,255,0.24)',
                        boxShadow: isActive
                          ? `0 0 10px ${dotSpec.primary}cc, 0 0 18px ${dotSpec.secondary}80`
                          : 'none',
                      }}
                    />
                  </button>
                );
              })}
            </nav>
          )}
        </section>

        {/* Lower "LIVE PFP AURA & NAVIGATION WAVE" Glass Dock */}
        <section
          aria-label={`Live PFP aura and navigation wave for ${meta.fullLabel}`}
          data-testid="ceremony-wave-preview"
          className="relative z-20 mt-1 rounded-2xl bg-[#0B0E16]/82 border border-white/[0.08] p-3 sm:p-3.5 flex flex-col gap-2 overflow-visible backdrop-blur-md"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 min-w-0">
            <span className="text-[9.5px] font-mono font-semibold uppercase tracking-[0.12em] text-white/70 whitespace-nowrap">
              Live PFP Aura &amp; Navigation Wave
            </span>
            <span className="text-[9.5px] font-mono text-slate-400 tabular-nums leading-snug">
              {strandReadout}
            </span>
          </div>

          <div className="flex items-center gap-4 min-w-0">
            <div className="shrink-0 flex items-center justify-center overflow-visible">
              <AvatarEnergyWaveFrame
                coatKey={previewCoatKey}
                enabled
                quality="ultra"
                size="lg"
              >
                <div className="w-[60px] h-[60px] rounded-full bg-[#0A0D14] overflow-hidden flex items-center justify-center">
                  {previewAvatarUrl ? (
                    <img
                      src={previewAvatarUrl}
                      alt=""
                      onError={() => setAvatarFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-5 h-5 text-white/55" strokeWidth={1.75} />
                  )}
                </div>
              </AvatarEnergyWaveFrame>
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 flex-nowrap min-w-0">
                <span className="font-display text-[13.5px] font-bold text-[#F1F5F9] truncate min-w-0">
                  {previewDisplayName}
                </span>
                <span
                  className="font-mono text-[8.5px] font-bold uppercase tracking-[0.07em] px-1.5 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.1] whitespace-nowrap shrink-0"
                  style={{color: emb.lightHex}}
                >
                  {meta.compactBadge}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                {avatarRingCopy}
              </p>
            </div>
          </div>

          {/* Full-width NavPerimeterEnergyWave text-only pill bar (exact 54px height) */}
          <div className="relative w-full h-[54px] rounded-full bg-[#06080D]/90 border border-white/[0.08] flex items-center justify-center px-4 overflow-visible mt-0.5">
            <NavPerimeterEnergyWave
              coatKey={previewCoatKey}
              enabled
              quality="ultra"
            />
            <span
              data-testid="wave-bar-label"
              className="relative z-10 text-center text-[10px] font-mono font-semibold uppercase tracking-[0.18em] text-white/80 whitespace-nowrap"
            >
              {meta.title.toUpperCase()} NAVIGATION ENERGY WAVE
            </span>
          </div>
        </section>

        {/* Action Controls for Live Unlock Celebration Queue ONLY (!isReplay) */}
        {!isReplay && (
          <div className="relative z-20 w-full flex items-center justify-center gap-3 pt-0.5">
            <button
              type="button"
              data-testid="ascension-continue-btn"
              onClick={onNext}
              className="min-h-[40px] min-w-[140px] px-7 rounded-full bg-[#F1F5F9] hover:bg-white text-[#050507] text-[13px] font-bold inline-flex items-center justify-center cursor-pointer transition-all active:scale-95"
            >
              <span>{hasMoreQueued ? 'Next Sequence' : 'Continue'}</span>
            </button>

            {onShare && !hasMoreQueued && (
              <button
                type="button"
                onClick={() => {
                  onNext();
                  onShare();
                }}
                className="min-h-[40px] px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-[12.5px] font-semibold text-white/90 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

