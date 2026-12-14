import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Award, RotateCcw, Share2, Sparkles} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {getLevelTitle} from '../services/appMeta';
import {
  getCollectorEmblemForLevel,
  getExactMilestoneEmblemKey,
  getLevelEmblemKeyForLevel,
} from '../services/collectorEmblems';
import {CollectorEmblem, CollectorEmblemAssemblyStage} from './CollectorEmblem';
import {AvatarEnergyWaveFrame} from './NavEnergyWave';

interface LevelMilestoneModalProps {
  onShareMilestone?: () => void;
}

const PARTICLES = [
  {x: '-72px', y: '-52px', delay: '0ms', size: 'w-1.5 h-1.5'},
  {x: '76px', y: '-46px', delay: '180ms', size: 'w-2 h-2'},
  {x: '-84px', y: '22px', delay: '320ms', size: 'w-1.5 h-1.5'},
  {x: '82px', y: '28px', delay: '460ms', size: 'w-1.5 h-1.5'},
  {x: '-40px', y: '-82px', delay: '240ms', size: 'w-2 h-2'},
  {x: '44px', y: '-80px', delay: '520ms', size: 'w-1.5 h-1.5'},
  {x: '-54px', y: '64px', delay: '640ms', size: 'w-1.5 h-1.5'},
  {x: '56px', y: '62px', delay: '390ms', size: 'w-2 h-2'},
];

const DIAL_TICKS = Array.from({length: 36}, (_, idx) => {
  const angleRad = ((idx * 10 - 90) * Math.PI) / 180;
  const isMajor = idx % 3 === 0;
  const rInner = isMajor ? 77 : 80;
  const rOuter = 85;
  return {
    idx,
    isMajor,
    x1: Number((100 + Math.cos(angleRad) * rInner).toFixed(2)),
    y1: Number((100 + Math.sin(angleRad) * rInner).toFixed(2)),
    x2: Number((100 + Math.cos(angleRad) * rOuter).toFixed(2)),
    y2: Number((100 + Math.sin(angleRad) * rOuter).toFixed(2)),
  };
});

export const LevelMilestoneModal: React.FC<LevelMilestoneModalProps> = ({
  onShareMilestone,
}) => {
  const uid = useId().replace(/:/g, '');
  const {
    pendingLevelMilestone,
    dismissLevelMilestone,
    preferences,
    activeAvatarUrl,
    currentUserProfile,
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
    }, 380);

    const t3 = window.setTimeout(() => {
      setPhase(3);
    }, 1050);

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

  const {
    level,
    totalXp,
    levelTitle: customLevelTitle,
    isPreview,
    isNamedLevelUnlock,
    namedLevelThreshold,
  } = pendingLevelMilestone;
  const isNamedUnlock = Boolean(isNamedLevelUnlock);
  const displayLevel = namedLevelThreshold ?? level;
  const emblemMeta = getCollectorEmblemForLevel(displayLevel);
  const resolvedLevelTitle = customLevelTitle || emblemMeta.title || getLevelTitle(displayLevel).title;
  const unlockedMilestoneEmblem = isNamedUnlock
    ? getLevelEmblemKeyForLevel(displayLevel)
    : getExactMilestoneEmblemKey(displayLevel);
  const profileInitial = (currentUserProfile.displayName || 'R').trim().charAt(0).toUpperCase();

  const handleContinue = () => {
    dismissLevelMilestone();
  };

  const handleShare = () => {
    dismissLevelMilestone();
    onShareMilestone?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[135] flex items-center justify-center p-4 overflow-hidden select-none bg-[#04060c]/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${isPreview ? 'Preview ' : ''}${
        isNamedUnlock
          ? `New Named Level Unlocked: Level ${displayLevel} ${resolvedLevelTitle}`
          : `Level Milestone Reached: Level ${displayLevel}`
      }`}
      onClick={(e) => {
        if (isPreview && e.target === e.currentTarget) {
          dismissLevelMilestone();
        }
      }}
    >
      {/* Subtle Ambient Radial Spotlight (zero stray vertical streaks) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 38%, ${emblemMeta.surfaceTintRgba} 0%, rgba(4, 6, 12, 0) 58%)`,
        }}
      />

      {/* Phase 1: Expanding Shockwave Ring */}
      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden"
        >
          <div
            className="rx-ceremony-shockwave w-56 h-56 rounded-full border-2"
            style={{
              borderColor: emblemMeta.midHex,
              boxShadow: `0 0 38px ${emblemMeta.glowRgba}`,
            }}
          />
        </div>
      )}

      {/* Ceremony Center Stage */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center space-y-5">
        {/* Phase 2: Circular Obsidian Jewel-Metal Medallion OR Exact Named Level Collector Emblem */}
        <div className="relative flex items-center justify-center w-52 h-52">
          {/* Soft Metallic Flash Flare */}
          {!reducedMotion && phase >= 2 && (
            <div
              aria-hidden="true"
              className="rx-milestone-flare absolute inset-4 rounded-full pointer-events-none"
              style={{
                background: `radial-gradient(circle, ${emblemMeta.lightHex}99 0%, ${emblemMeta.midHex}55 38%, transparent 72%)`,
              }}
            />
          )}

          {/* Outer Ambient Ring Halo */}
          <div
            className={`absolute inset-2 rounded-full transition-all duration-500 ${
              phase >= 2 ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
            }`}
            style={{
              border: `1.5px solid ${emblemMeta.rimRgba}`,
              boxShadow: `0 0 54px -8px ${emblemMeta.glowRgba}`,
              background: `radial-gradient(circle, ${emblemMeta.surfaceTintRgba} 0%, transparent 74%)`,
            }}
          />

          {/* Floating Starlight Particles */}
          {!reducedMotion && phase >= 2 && (
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
              {PARTICLES.map((p, idx) => (
                <span
                  key={idx}
                  className={`rx-milestone-particle absolute left-1/2 top-1/2 rounded-full ${p.size}`}
                  style={
                    {
                      backgroundColor: idx % 2 === 0 ? emblemMeta.lightHex : emblemMeta.midHex,
                      boxShadow: `0 0 8px ${emblemMeta.glowRgba}`,
                      animationDelay: p.delay,
                      '--rx-px': p.x,
                      '--rx-py': p.y,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}

          {unlockedMilestoneEmblem ? (
            <div
              className={`relative z-10 flex flex-col items-center justify-center ${
                phase >= 2 ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {phase >= 2 && (
                <CollectorEmblemAssemblyStage
                  emblemKey={unlockedMilestoneEmblem}
                  sizePx={132}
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
              {/* Sleek Circular Obsidian Jewel-Metal Medallion matching the active Named Level palette */}
              <svg
                viewBox="0 0 200 200"
                fill="none"
                className="w-full h-full overflow-visible"
              >
                <defs>
                  <linearGradient
                    id={`rx-ms-rim-${uid}`}
                    x1="12%"
                    y1="8%"
                    x2="88%"
                    y2="92%"
                  >
                    <stop offset="0%" stopColor={emblemMeta.lightHex} />
                    <stop offset="48%" stopColor={emblemMeta.midHex} />
                    <stop offset="100%" stopColor={emblemMeta.deepHex} />
                  </linearGradient>
                  <radialGradient id={`rx-ms-obsidian-${uid}`} cx="50%" cy="28%" r="74%">
                    <stop offset="0%" stopColor="#1c2235" />
                    <stop offset="52%" stopColor="#090c16" />
                    <stop offset="100%" stopColor="#04050a" />
                  </radialGradient>
                  <radialGradient id={`rx-ms-core-glow-${uid}`} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={emblemMeta.midHex} stopOpacity="0.22" />
                    <stop offset="68%" stopColor={emblemMeta.deepHex} stopOpacity="0.06" />
                    <stop offset="100%" stopColor={emblemMeta.deepHex} stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Subtle outer engraved orbital ring */}
                <circle
                  cx="100"
                  cy="100"
                  r="94"
                  stroke={`url(#rx-ms-rim-${uid})`}
                  strokeWidth="1.2"
                  strokeOpacity="0.45"
                  strokeDasharray="10 6"
                  className={phase >= 2 && !reducedMotion ? 'rx-crest-orbit-slow' : ''}
                  style={{transformOrigin: '100px 100px'}}
                />

                {/* Primary sculpted metallic circular bezel */}
                <circle
                  cx="100"
                  cy="100"
                  r="88"
                  fill={`url(#rx-ms-obsidian-${uid})`}
                  stroke={`url(#rx-ms-rim-${uid})`}
                  strokeWidth="3.5"
                />

                {/* Precision watch-dial radial ticks */}
                <g opacity="0.72">
                  {DIAL_TICKS.map((t) => (
                    <line
                      key={t.idx}
                      x1={t.x1}
                      y1={t.y1}
                      x2={t.x2}
                      y2={t.y2}
                      stroke={t.isMajor ? emblemMeta.lightHex : emblemMeta.midHex}
                      strokeWidth={t.isMajor ? '1.6' : '0.9'}
                      strokeOpacity={t.isMajor ? '0.9' : '0.45'}
                      strokeLinecap="round"
                    />
                  ))}
                </g>

                {/* Inner hairline metallic bezel */}
                <circle
                  cx="100"
                  cy="100"
                  r="72"
                  fill={`url(#rx-ms-core-glow-${uid})`}
                  stroke={`url(#rx-ms-rim-${uid})`}
                  strokeWidth="1.6"
                  strokeOpacity="0.75"
                />

                {/* Top 12-o'clock jewel-cut diamond marker */}
                <polygon
                  points="100,20 105,28 100,34 95,28"
                  fill={emblemMeta.lightHex}
                  stroke={emblemMeta.midHex}
                  strokeWidth="0.9"
                />

                {/* Glossy upper glass crescent sheen */}
                <path
                  d="M 40 76 A 66 66 0 0 1 160 76 A 76 42 0 0 0 40 76 Z"
                  fill="white"
                  fillOpacity="0.06"
                />
              </svg>

              {/* Bold Metallic Level Numeral Centered Inside Circular Medallion */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none pt-1">
                <span
                  className="text-[10px] font-mono font-extrabold uppercase tracking-[0.26em] opacity-90"
                  style={{color: emblemMeta.lightHex}}
                >
                  LV.
                </span>
                <span
                  className={`font-display text-5xl font-black tracking-tight leading-none bg-gradient-to-b ${emblemMeta.titleGradientClass} bg-clip-text text-transparent tabular-nums`}
                >
                  {level}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Phase 3: Clean Header + Named Level Palette Subtitle + XP Pill + Actions */}
        <div
          className={`space-y-3.5 w-full transition-all duration-300 ${
            phase >= 3 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'
          }`}
        >
          <div className="space-y-1.5">
            <div
              className="relative overflow-hidden inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/[0.06] border text-[10.5px] font-mono font-bold uppercase tracking-[0.2em] text-slate-100"
              style={{borderColor: emblemMeta.rimRgba}}
            >
              {!reducedMotion && phase >= 3 && (
                <span
                  aria-hidden="true"
                  className="rx-milestone-foil pointer-events-none absolute inset-y-0 left-0 w-16"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${emblemMeta.lightHex}55, transparent)`,
                  }}
                />
              )}
              <Sparkles
                className="w-3.5 h-3.5 relative z-10"
                style={{color: emblemMeta.lightHex}}
              />
              <span className="relative z-10">
                {isNamedUnlock
                  ? 'NEW NAMED LEVEL UNLOCKED'
                  : isPreview
                  ? 'MILESTONE PREVIEW'
                  : 'LEVEL MILESTONE REACHED'}
              </span>
            </div>

            <h2
              className={`font-display text-3xl sm:text-4xl font-black uppercase tracking-wider bg-gradient-to-r ${emblemMeta.titleGradientClass} bg-clip-text text-transparent ${
                phase >= 3 && !reducedMotion ? 'rx-ceremony-title-slam' : ''
              }`}
            >
              {isNamedUnlock
                ? `LV. ${displayLevel} · ${resolvedLevelTitle.toUpperCase()}`
                : `LEVEL ${displayLevel}`}
            </h2>

            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
              {isNamedUnlock
                ? `${emblemMeta.materialName} Emblem Forged • ${emblemMeta.insigniaLabel}`
                : unlockedMilestoneEmblem
                ? `${resolvedLevelTitle} • ${emblemMeta.materialName} Unlocked`
                : `${emblemMeta.title} • ${emblemMeta.materialName}`}
            </p>
          </div>

          {/* XP & Named Level Standing Pill */}
          <div
            className="inline-flex flex-wrap items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-[#0a0e18] border text-xs text-slate-200 font-mono tabular-nums"
            style={{borderColor: emblemMeta.rimRgba}}
          >
            <Award className="w-3.5 h-3.5" style={{color: emblemMeta.midHex}} />
            <span className="font-bold text-white">{totalXp.toLocaleString()} XP</span>
            <span className="text-white/25">•</span>
            <span className="font-semibold" style={{color: emblemMeta.lightHex}}>
              {resolvedLevelTitle}
            </span>
          </div>

          {/* Synced Aura Wave Live Preview for Named Level Unlocks */}
          {isNamedUnlock && (
            <div
              className="mx-auto max-w-xs w-full rounded-2xl bg-[#0a0e18]/90 px-3.5 py-2.5 flex items-center gap-3 text-left"
              style={{
                border: `1px solid ${emblemMeta.rimRgba}`,
                boxShadow: `0 12px 28px -18px ${emblemMeta.glowRgba}`,
              }}
            >
              <AvatarEnergyWaveFrame
                coatKey={emblemMeta.key}
                enabled={true}
                size="sm"
                className="w-10 h-10 shrink-0"
              >
                <div className="w-10 h-10 rounded-full overflow-hidden bg-[#111626] flex items-center justify-center">
                  {activeAvatarUrl ? (
                    <img
                      src={activeAvatarUrl}
                      alt={currentUserProfile.displayName || 'Collector avatar'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <CollectorEmblem emblemKey={emblemMeta.key} sizePx={36} crisp />
                  )}
                  {!activeAvatarUrl && profileInitial && <span className="sr-only">{profileInitial}</span>}
                </div>
              </AvatarEnergyWaveFrame>
              <div className="min-w-0 flex-1">
                <div
                  className="text-[10px] font-mono font-bold uppercase tracking-[0.14em]"
                  style={{color: emblemMeta.lightHex}}
                >
                  Synced Aura Wave Preview
                </div>
                <div className="text-xs font-semibold text-white truncate">
                  {resolvedLevelTitle} · {emblemMeta.materialName}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            {unlockedMilestoneEmblem && (
              <button
                type="button"
                onClick={() => setIconReplayKey((k) => k + 1)}
                className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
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
              {isPreview && !isNamedUnlock ? 'Close Preview' : 'Continue'}
            </button>
            {onShareMilestone && (
              <button
                type="button"
                onClick={handleShare}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Share2 className="w-4 h-4" style={{color: emblemMeta.lightHex}} />
                <span>{isNamedUnlock ? 'Share Level Card' : 'Share Milestone'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
