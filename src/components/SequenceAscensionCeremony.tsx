import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  ArrowLeft,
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
  CollectorEmblem,
  EmblemAmbientParticles,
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
 * Restored dark-obsidian LevelMilestoneModal Preview Card layout adapted cleanly
 * for the Pure 10-Sequence system (ZERO numeric "Lv. X" or "Levels" copy anywhere).
 */
export const SequenceAscensionCeremony: React.FC<SequenceAscensionCeremonyProps> = ({
  sequenceNumber,
  totalXp,
  queueRemaining,
  isReplay = false,
  soundEnabled = true,
  hapticsEnabled = true,
  reducedMotion = false,
  onNext,
  onSkipAll,
  onShare,
}) => {
  const {user, activeAvatarUrl} = useVault();
  const {meta, emb, asset} = useMemo(
    () => getCeremonyPalette(sequenceNumber),
    [sequenceNumber]
  );
  const [replayKey, setReplayKey] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const fxFiredKeyRef = useRef<string | null>(null);

  const previewAvatarUrl = user && activeAvatarUrl && !avatarFailed ? activeAvatarUrl : null;
  const previewDisplayName = user?.displayName?.trim() || 'Ryuxy Explorer';

  useEffect(() => {
    setAvatarFailed(false);
  }, [activeAvatarUrl]);

  useEffect(() => {
    const key = `${sequenceNumber}-${replayKey}`;
    if (fxFiredKeyRef.current !== key) {
      fxFiredKeyRef.current = key;
      playAscensionChime(sequenceNumber, {enabled: soundEnabled});
      const pattern =
        sequenceNumber === 0
          ? [36, 40, 56, 42, 85]
          : sequenceNumber <= 3
          ? [28, 34, 62]
          : [20, 30, 42];
      triggerHaptic(pattern, hapticsEnabled);
    }
  }, [sequenceNumber, replayKey, soundEnabled, hapticsEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (queueRemaining >= 2) onSkipAll();
        else onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [queueRemaining, onNext, onSkipAll]);

  const hasMoreQueued = queueRemaining >= 2;
  const isApex = sequenceNumber === 0;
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
  const baseHeroPx = isDesktopViewport ? 228 : 208;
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
      data-sequence={sequenceNumber}
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${meta.fullLabel}`}
      className="fixed inset-0 z-[220] w-full bg-[#050507]/95 backdrop-blur-xl text-white overflow-y-auto overflow-x-hidden flex items-center justify-center min-h-full px-0 py-2.5 sm:p-4"
      style={{
        paddingTop: 'max(env(safe-area-inset-top, 0px), 10px)',
        paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)',
      }}
    >
      {/* Full-viewport soft ambient light bloom behind the framed card */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background: `radial-gradient(ellipse 92% 72% at 50% 42%, ${emb.midHex}${isApex ? '2c' : '22'} 0%, ${emb.deepHex}16 48%, rgba(5,5,7,0.95) 84%, #050507 100%)`,
        }}
      />

      {/* Proportional Content-Sized Dark-Obsidian Preview Card */}
      <div
        data-testid="milestone-sanctuary-card"
        className="relative z-10 w-[calc(100%-16px)] max-w-lg h-auto max-h-[92dvh] overflow-y-auto overflow-x-hidden my-auto rounded-3xl bg-[#080A10]/96 py-3.5 px-4 sm:py-4 sm:px-5 flex flex-col gap-2.5"
        style={{
          border: `1px solid ${emb.midHex}42`,
          boxShadow: `0 0 0 1px rgba(255,255,255,0.05), 0 0 28px -12px ${emb.midHex}38, 0 24px 64px -16px rgba(0,0,0,0.95)`,
        }}
      >
        {/* Subtle L-shaped Architectural Corner Brackets in all 4 corners */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-3 w-3.5 h-3.5 border-t border-l rounded-tl-[5px]"
          style={{borderColor: `${emb.lightHex}78`}}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 right-3 w-3.5 h-3.5 border-t border-r rounded-tr-[5px]"
          style={{borderColor: `${emb.lightHex}78`}}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-3 w-3.5 h-3.5 border-b border-l rounded-bl-[5px]"
          style={{borderColor: `${emb.lightHex}78`}}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 right-3 w-3.5 h-3.5 border-b border-r rounded-br-[5px]"
          style={{borderColor: `${emb.lightHex}78`}}
        />

        {/* Top Bar inside card: Single clean "← Back to Sequences" pill (no redundant × close button) */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <button
            type="button"
            data-testid="ascension-back-btn"
            onClick={onNext}
            className="min-h-[36px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-sm font-semibold text-white/90 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-transform active:scale-95 cursor-pointer"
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

        {/* Left-Aligned Header Block (Line 1: Eyebrow, Line 2: TITLE + Material Pill inline) */}
        <div className="text-left space-y-1 px-0.5 min-w-0">
          <div
            data-testid="ceremony-xp-label"
            className="text-[10px] font-mono font-semibold uppercase tracking-[0.16em] text-slate-400 tabular-nums"
          >
            {isReplay
              ? `${meta.label.toUpperCase()} · ${meta.minXp.toLocaleString()} XP · EMBLEM & AURA`
              : `${meta.label.toUpperCase()} · ${totalXp.toLocaleString()} XP · ASCENDED`}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <h2
              className={`font-display text-[clamp(1.22rem,5vw,1.8rem)] font-black uppercase tracking-[0.07em] leading-none bg-gradient-to-r bg-clip-text text-transparent ${emb.titleGradientClass}`}
            >
              {meta.title}
            </h2>

            <span
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-mono font-medium tracking-[0.03em] whitespace-nowrap"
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

        {/* Central Emblem Showcase Panel */}
        <section
          key={`${sequenceNumber}-${replayKey}`}
          data-testid="ceremony-center-stage"
          className="relative rounded-2xl bg-[#0B0E16]/85 border border-white/[0.08] px-3.5 pt-5 pb-3 sm:pt-5 sm:pb-3.5 flex flex-col items-center justify-center text-center overflow-visible"
        >
          <div
            className="relative z-10 flex items-center justify-center overflow-visible mt-1 mb-5 sm:mt-1 sm:mb-4"
            style={{width: crestDisplayPx, height: crestDisplayPx}}
          >
            {/* Soft luminous radial aura fading smoothly from ~0.32 at center to 0 at edges */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute rounded-full ${
                reducedMotion ? 'opacity-[0.32]' : 'rx-cer-aura-breathe'
              }`}
              style={{
                inset: '-16%',
                background: `radial-gradient(circle, ${emb.midHex} 0%, ${emb.deepHex}72 44%, rgba(11,13,18,0) 74%)`,
              }}
            />

            {/* Single razor-thin 1px expanding shockwave ring triggered on core lock-in */}
            {!reducedMotion && (
              <div
                aria-hidden="true"
                className="rx-cer-shockwave pointer-events-none absolute inset-0 rounded-full"
                style={{
                  border: `1px solid ${emb.lightHex}`,
                }}
              />
            )}

            {/* Stage 4: Idle micro-levitation wrapper carrying all assembled layers */}
            <div
              className={`relative z-10 flex items-center justify-center overflow-visible ${
                reducedMotion ? '' : 'rx-cer-idle-float'
              }`}
              style={{width: crestDisplayPx, height: crestDisplayPx}}
            >
              {/* Stage 3: Core watch-medallion PNG lock-in + ignition flash + diagonal glass sheen */}
              <div
                className={`relative z-10 flex items-center justify-center overflow-visible ${
                  reducedMotion ? '' : 'rx-cer-emblem-materialize'
                }`}
                style={{width: crestDisplayPx, height: crestDisplayPx}}
              >
                <div
                  className="relative flex items-center justify-center rounded-full"
                  style={{
                    filter: `drop-shadow(0 0 12px ${emb.midHex}59) drop-shadow(0 4px 16px rgba(0,0,0,0.65))`,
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

                {/* Single diagonal metallic sheen sweep masked inside circular crystal dial */}
                {!reducedMotion && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full overflow-hidden z-20"
                  >
                    <div
                      className="rx-cer-sheen-sweep absolute -inset-y-6 w-[48%]"
                      style={{
                        left: '26%',
                        background: `linear-gradient(90deg, transparent 0%, ${emb.lightHex}2e 26%, rgba(255,255,255,0.68) 50%, ${emb.lightHex}24 74%, transparent 100%)`,
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Stage 1: Outer breakout frame lock-in (0ms -> 380ms) */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-20 overflow-visible ${
                  reducedMotion ? '' : 'rx-cer-frame-lock'
                }`}
              >
                <TierBezelArchitecture
                  emblemKey={meta.emblemKey}
                  compact={false}
                  layer="frame"
                />
              </div>

              {/* Stage 2: Cardinal spires & vertex pips snap inward (140ms -> 480ms) */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 z-20 overflow-visible ${
                  reducedMotion ? '' : 'rx-cer-spires-snap'
                }`}
              >
                <TierBezelArchitecture
                  emblemKey={meta.emblemKey}
                  compact={false}
                  layer="spires"
                />
              </div>

              {/* Stage 4: Ambient perimeter star glints, ember sparks & orbs (500ms+) */}
              {!reducedMotion && (
                <EmblemAmbientParticles
                  emblemKey={meta.emblemKey}
                  baseDelayMs={500}
                  scale={1.12}
                  className="z-30"
                />
              )}
            </div>
          </div>

          <div
            className={`relative z-10 mt-1 space-y-0.5 max-w-[330px] sm:max-w-[400px] ${
              reducedMotion ? '' : 'rx-cer-text-rise'
            }`}
          >
            <div className="font-display text-[13.5px] font-bold text-[#F1F5F9] leading-snug text-balance">
              {emb.insigniaLabel}
            </div>
            <p className="text-[11.5px] text-slate-400 leading-snug text-balance">
              {emb.description}
            </p>
          </div>

          <div className="relative z-10 pt-2">
            <button
              type="button"
              data-testid="ascension-replay-btn"
              onClick={() => setReplayKey((k) => k + 1)}
              className="min-h-[32px] px-4 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.14] text-[11.5px] font-semibold text-white/90 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-95"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Replay Assembly</span>
            </button>
          </div>
        </section>

        {/* Lower "LIVE PFP AURA & NAVIGATION WAVE" Panel */}
        <section
          aria-label={`Live PFP aura and navigation wave for ${meta.fullLabel}`}
          data-testid="ceremony-wave-preview"
          className="relative rounded-2xl bg-[#0B0E16]/85 border border-white/[0.08] p-3 sm:p-3.5 flex flex-col gap-2 overflow-visible"
        >
          {/* Split header row: wraps cleanly on narrow mobile instead of squeezing right text vertically */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 min-w-0">
            <span className="text-[9.5px] font-mono font-semibold uppercase tracking-[0.12em] text-white/70 whitespace-nowrap">
              Live PFP Aura &amp; Navigation Wave
            </span>
            <span className="text-[9.5px] font-mono text-slate-400 tabular-nums leading-snug">
              {strandReadout}
            </span>
          </div>

          {/* Middle profile row: 60px avatar in live synced ring + name/badge + 2-line description */}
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

          {/* Bottom full-width rounded-pill NavPerimeterEnergyWave text-only bar (NO mini 5-tab icons) */}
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
          <div className="w-full flex items-center justify-center gap-3 pt-0.5">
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
