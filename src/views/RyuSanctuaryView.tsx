import React, {useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft, Check, Lock, Maximize2, Pencil, Sparkles} from 'lucide-react';
import {useVault} from '../context/VaultContext';
import {computeLifetimeLevel} from '../services/appMeta';
import {getSequenceByNumber, getSequenceByXp} from '../services/xpConstants';
import {RyuSpiritAvatar} from '../components/RyuSpiritAvatar';
import {
  getRyuEvolutionProgress,
  getRyuPoseLabel,
  getRyuStageMeta,
  isRyuStageUnlocked,
  readStoredRyuSizePx,
  resolveEquippedRyuStage,
  RYU_MAX_SIZE_PX,
  RYU_MIN_SIZE_PX,
  RYU_SIZE_PRESETS,
  RYU_STAGES,
  RyuEvolutionStage,
  RyuFlightMode,
  RyuSpritePose,
  STAGE_EXPRESSIONS,
  writeStoredRyuSizePx,
} from '../services/ryuLogic';
import {prefetchRyuSprites} from '../services/ryuSpriteEngine';

export interface RyuSanctuaryViewProps {
  open: boolean;
  onClose: () => void;
  level: number;
  rank: string;
  name: string;
  enabled: boolean;
  flightMode: RyuFlightMode;
  anticsEnabled: boolean;
  preferredStage?: RyuEvolutionStage | null;
  onUpdatePreferences: (patch: {
    ryuCompanionEnabled?: boolean;
    ryuCompanionName?: string;
    ryuFlightMode?: RyuFlightMode;
    ryuAnticsEnabled?: boolean;
    ryuPreferredStage?: RyuEvolutionStage | null;
  }) => void;
}

export const RyuSanctuaryView: React.FC<RyuSanctuaryViewProps> = ({
  open,
  onClose,
  level: propLevel,
  rank: propRank,
  name,
  enabled,
  flightMode = 'perch',
  anticsEnabled,
  preferredStage = null,
  onUpdatePreferences,
}) => {
  const {xpStats} = useVault();

  const syncedLevel = useMemo(() => {
    const liveRankIndex = computeLifetimeLevel(xpStats?.lifetimeXP ?? 0).level;
    const xpRankIndex = getSequenceByXp(xpStats?.lifetimeXP ?? 0).rankIndex;
    const propRankIndex =
      Number.isFinite(propLevel) && propLevel >= 1 && propLevel <= 10
        ? Math.floor(propLevel)
        : 1;
    return Math.max(1, Math.min(10, Math.max(propRankIndex, liveRankIndex, xpRankIndex)));
  }, [propLevel, xpStats?.lifetimeXP]);

  const currentSequence = useMemo(
    () => getSequenceByNumber(10 - syncedLevel),
    [syncedLevel]
  );

  const evoProgress = useMemo(() => getRyuEvolutionProgress(syncedLevel), [syncedLevel]);
  const currentMeta = useMemo(() => getRyuStageMeta(syncedLevel), [syncedLevel]);
  const equippedStage = useMemo(
    () => resolveEquippedRyuStage(syncedLevel, preferredStage),
    [syncedLevel, preferredStage]
  );
  const equippedMeta = RYU_STAGES[equippedStage - 1] ?? RYU_STAGES[0];

  const [previewStage, setPreviewStage] = useState<RyuEvolutionStage>(equippedStage);
  const [previewPose, setPreviewPose] = useState<RyuSpritePose>('idle_happy');
  const [pulseKey, setPulseKey] = useState(0);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(name || 'Ryu');
  const [companionSizePx, setCompanionSizePx] = useState<number>(() => readStoredRyuSizePx());
  const wasOpenRef = useRef(false);
  const cancelNameEditRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setPreviewStage(equippedStage);
      setPreviewPose('idle_happy');
      setDraftName(name || 'Ryu');
      setEditingName(false);
      setCompanionSizePx(readStoredRyuSizePx());
      prefetchRyuSprites(1, ['idle_happy']);
      prefetchRyuSprites(2, ['idle_happy']);
      prefetchRyuSprites(3, ['idle_happy']);
    } else if (!editingName) {
      setDraftName(name || 'Ryu');
    }
  }, [open, equippedStage, name, editingName]);

  useEffect(() => {
    if (!open) return;
    prefetchRyuSprites(previewStage, STAGE_EXPRESSIONS[previewStage]);
  }, [open, previewStage]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (editingName) {
          ev.preventDefault();
          cancelNameEditRef.current = true;
          setDraftName(name || 'Ryu');
          setEditingName(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, editingName, name]);

  if (!open || typeof document === 'undefined') return null;

  const selectedStageMeta = RYU_STAGES[previewStage - 1] ?? RYU_STAGES[0];
  const isSelectedStageUnlocked = isRyuStageUnlocked(previewStage, syncedLevel);
  const deckExpressions = STAGE_EXPRESSIONS[previewStage];

  const commitName = () => {
    if (cancelNameEditRef.current) {
      cancelNameEditRef.current = false;
      setEditingName(false);
      return;
    }
    if (!editingName) return;
    const currentDisplayName = name || 'Ryu';
    const cleaned = draftName.trim().slice(0, 18) || 'Ryu';
    setEditingName(false);
    setDraftName(cleaned);
    if (cleaned !== currentDisplayName) {
      onUpdatePreferences({ryuCompanionName: cleaned});
    }
  };

  const handleSizeChange = (nextPx: number) => {
    const saved = writeStoredRyuSizePx(nextPx);
    setCompanionSizePx(saved);
  };

  const handleSelectStage = (stage: RyuEvolutionStage) => {
    setPreviewStage(stage);
    setPreviewPose('idle_happy');
    setPulseKey((k) => k + 1);
  };

  const handleEquipStage = (stage: RyuEvolutionStage) => {
    if (!isRyuStageUnlocked(stage, syncedLevel)) return;
    onUpdatePreferences({
      ryuPreferredStage: stage === currentMeta.stage ? null : stage,
    });
    setPulseKey((k) => k + 1);
  };

  const handleSelectPose = (pose: RyuSpritePose) => {
    setPreviewPose(pose);
    setPulseKey((k) => k + 1);
  };

  return createPortal(
    <div
      data-testid="ryu-sanctuary-page"
      role="region"
      aria-label="Ryu Companion Sanctuary"
      className="fixed inset-0 z-[10000] w-full max-w-full min-w-0 box-border bg-[#060912] text-white flex flex-col overflow-hidden"
    >
      {/* Sticky Full-Screen Page Top Bar */}
      <header className="sticky top-0 z-30 shrink-0 w-full max-w-full min-w-0 box-border bg-[#070B15]/98 border-b border-white/[0.08] px-3.5 sm:px-6 pb-3 pt-[max(env(safe-area-inset-top,0px),2.25rem)] lg:pt-[max(env(safe-area-inset-top,0px),0.9rem)]">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3 w-full max-w-full min-w-0 box-border">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Profile"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-semibold text-white transition-colors shrink-0 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back to Profile</span>
          </button>
          <span className="text-xs sm:text-sm font-display font-bold tracking-tight text-white truncate text-right min-w-0">
            Ryu Companion Sanctuary
          </span>
        </div>
      </header>

      {/* Dedicated Full-Screen Scroll Body */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden w-full max-w-full min-w-0 box-border px-3.5 sm:px-6 pt-4 pb-12">
        <div className="max-w-3xl mx-auto space-y-5 w-full max-w-full min-w-0 box-border">
          {/* Identity & Active Level Strip */}
          <div className="py-1 flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-amber-300" />
              </span>
              <div className="min-w-0 flex-1">
                {editingName ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitName();
                    }}
                    className="flex items-center gap-1.5 min-w-0"
                  >
                    <input
                      autoFocus
                      type="text"
                      maxLength={18}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={commitName}
                      aria-label="Companion Name"
                      className="h-7 px-2.5 rounded-lg bg-[#050810] border border-white/25 text-xs font-bold text-white w-36 max-w-full focus:outline-none focus:border-amber-300"
                    />
                    <button
                      type="submit"
                      onMouseDown={(e) => e.preventDefault()}
                      aria-label="Save Spirit Name"
                      className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h1 className="font-display text-base font-bold text-white truncate">
                      {name || 'Ryu'}
                    </h1>
                    <button
                      type="button"
                      onClick={() => {
                        cancelNameEditRef.current = false;
                        setDraftName(name || 'Ryu');
                        setEditingName(true);
                      }}
                      aria-label="Rename Ryu Companion"
                      className="w-6 h-6 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <p className="text-[11px] text-slate-400 truncate">
                  Stage {equippedMeta.stage} · {equippedMeta.title} • {currentSequence.fullLabel}
                </p>
              </div>
            </div>

            <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/10 text-[10.5px] font-mono font-bold text-slate-200 tabular-nums shrink-0">
              {currentSequence.shortLabel}
            </span>
          </div>

          {/* Interactive 156px Starlight Pedestal (Pure Natural Artwork — Zero Color Tinting) */}
          <section className="relative w-full max-w-full min-w-0 box-border rounded-2xl border border-white/[0.09] bg-gradient-to-b from-[#0E1424] via-[#0A0F1C] to-[#060912] px-4 pt-6 pb-5 flex flex-col items-center justify-center overflow-hidden">
            <button
              type="button"
              onClick={() => {
                const idx = deckExpressions.indexOf(previewPose);
                const next = deckExpressions[(idx + 1) % deckExpressions.length] ?? deckExpressions[0];
                handleSelectPose(next);
              }}
              aria-label="Tap Ryu to preview next expression"
              className="relative z-10 w-[164px] h-[164px] flex items-center justify-center focus:outline-none cursor-pointer"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-32 h-3 rounded-full bg-black/55"
              />
              <RyuSpiritAvatar
                pose={previewPose}
                stage={previewStage}
                size={156}
                pulseKey={pulseKey}
                showParticles
              />
            </button>

            <div className="relative z-10 mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-mono text-slate-200 max-w-full">
              <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/15">
                {getRyuPoseLabel(previewPose)}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-slate-300">
                Stage {selectedStageMeta.stage} · {selectedStageMeta.title}
              </span>
              {!isSelectedStageUnlocked ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-300/35 text-amber-200">
                  <Lock className="w-3 h-3" />
                  <span>Unlocks at {selectedStageMeta.unlockHint}</span>
                </span>
              ) : equippedStage === previewStage ? (
                <span
                  data-testid="ryu-equipped-badge"
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-200"
                >
                  <Check className="w-3 h-3" />
                  <span>Active Form</span>
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-center text-[11.5px] text-slate-400 max-w-md">
              {selectedStageMeta.subtitle}
            </p>
            {isSelectedStageUnlocked && equippedStage !== previewStage && (
              <button
                type="button"
                data-testid="ryu-equip-stage-btn"
                onClick={() => handleEquipStage(previewStage)}
                className="relative z-10 mt-3 min-h-[34px] px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/60 text-xs font-bold text-amber-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Equip {selectedStageMeta.title} Form</span>
              </button>
            )}
          </section>

          {/* Strictly 3 Level-Based Evolution Stages */}
          <section className="pt-5 border-t border-white/[0.06] space-y-3 w-full max-w-full min-w-0 box-border">
            <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
              <span className="font-mono font-bold uppercase tracking-wider text-slate-200 whitespace-nowrap shrink-0">
                3-Stage Evolution
              </span>
              <span className="font-mono text-amber-200 whitespace-nowrap shrink-0">
                {evoProgress.allStagesUnlocked
                  ? 'All 3 stages unlocked'
                  : `${evoProgress.nextStageTitle} at ${evoProgress.nextSequenceLabel} (${evoProgress.sequencesRemaining} left)`}
              </span>
            </div>

            <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300 bg-gradient-to-r from-sky-400 via-indigo-400 to-amber-300"
                style={{width: `${Math.max(5, evoProgress.stageProgressPct)}%`}}
              />
            </div>

            <div
              data-testid="ryu-stage-grid"
              className="grid grid-cols-3 gap-2.5 w-full max-w-full min-w-0"
            >
              {RYU_STAGES.map((st) => {
                const unlocked = isRyuStageUnlocked(st.stage, syncedLevel);
                const selected = previewStage === st.stage;
                const isEquipped = equippedStage === st.stage;
                return (
                  <button
                    key={st.stage}
                    type="button"
                    data-testid={`ryu-stage-btn-${st.stage}`}
                    onClick={() => handleSelectStage(st.stage)}
                    className={`relative rounded-xl p-2.5 border text-center flex flex-col items-center gap-1.5 min-w-0 box-border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white/[0.1] border-amber-300/65'
                        : 'bg-[#070B14] hover:bg-white/[0.06] border-white/10'
                    }`}
                  >
                    {!unlocked ? (
                      <span
                        title={`Unlocks at ${st.unlockHint}`}
                        className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-black/75 border border-amber-300/45 flex items-center justify-center"
                      >
                        <Lock className="w-2.5 h-2.5 text-amber-300" />
                      </span>
                    ) : isEquipped ? (
                      <span
                        title="Currently equipped on screen"
                        className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/45 text-[8.5px] font-mono font-bold uppercase text-emerald-200 leading-none"
                      >
                        Active
                      </span>
                    ) : null}
                    <RyuSpiritAvatar
                      pose="idle_happy"
                      stage={st.stage}
                      size={56}
                      showParticles={false}
                      disableMotion
                    />
                    <span className="text-[11.5px] font-bold text-white leading-tight truncate max-w-full">
                      {st.title}
                    </span>
                    <span className="text-[9.5px] font-mono text-slate-400 leading-tight whitespace-nowrap">
                      {st.unlockHint}
                    </span>
                    <span className="text-[9px] font-mono text-slate-500 leading-none whitespace-nowrap">
                      {STAGE_EXPRESSIONS[st.stage].length} poses
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Stage-Consistent Expression Deck (Zero Cross-Stage Mixing, Fixed Lock Badges) */}
          <section className="pt-5 border-t border-white/[0.06] space-y-3 w-full max-w-full min-w-0 box-border">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span
                data-testid="ryu-expression-deck-count"
                className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200 truncate"
              >
                {selectedStageMeta.title} Expressions ({deckExpressions.length})
              </span>
              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                {isSelectedStageUnlocked ? 'Unlocked' : selectedStageMeta.unlockHint}
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 w-full max-w-full min-w-0">
              {deckExpressions.map((poseKey) => {
                const active = previewPose === poseKey;
                const locked = !isSelectedStageUnlocked;
                return (
                  <button
                    key={`${previewStage}-${poseKey}`}
                    type="button"
                    data-testid={`ryu-pose-btn-${poseKey}`}
                    data-locked={String(locked)}
                    onClick={() => handleSelectPose(poseKey)}
                    className={`relative rounded-xl p-2 border flex flex-col items-center gap-1 min-w-0 box-border transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-400/15 border-amber-300/65 text-amber-100'
                        : 'bg-[#070B14] hover:bg-white/[0.07] border-white/10 text-slate-300'
                    }`}
                  >
                    {locked && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-black/75 border border-amber-300/40 flex items-center justify-center"
                      >
                        <Lock className="w-2.5 h-2.5 text-amber-300" />
                      </span>
                    )}
                    <RyuSpiritAvatar
                      pose={poseKey}
                      stage={previewStage}
                      size={50}
                      showParticles={false}
                      disableMotion
                      className={locked ? 'opacity-75' : ''}
                    />
                    <span className="text-[10px] font-semibold leading-tight truncate max-w-full">
                      {getRyuPoseLabel(poseKey)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Companion Size Adjuster (72px Default + Presets + 52px–112px Slider) */}
          <section className="pt-5 border-t border-white/[0.06] space-y-3 w-full max-w-full min-w-0 box-border">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Maximize2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200 truncate">
                  Companion Size
                </span>
              </div>
              <span
                data-testid="ryu-size-readout"
                className="px-2 py-0.5 rounded-lg bg-white/[0.08] border border-white/12 font-mono text-[11px] font-bold text-amber-200 tabular-nums shrink-0"
              >
                {companionSizePx}px
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {RYU_SIZE_PRESETS.map((preset) => {
                const active = companionSizePx === preset.px;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSizeChange(preset.px)}
                    className={`min-h-[36px] px-2 rounded-xl border text-[10.5px] font-semibold flex flex-col items-center justify-center leading-tight transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-400/20 border-amber-300/65 text-amber-100'
                        : 'bg-[#070B14] hover:bg-white/[0.07] border-white/10 text-slate-300'
                    }`}
                  >
                    <span>{preset.label}</span>
                    <span className="text-[9px] font-mono opacity-75">{preset.px}px</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 pt-0.5">
              <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                {RYU_MIN_SIZE_PX}px
              </span>
              <input
                type="range"
                aria-label="Ryu Companion Size in Pixels"
                min={RYU_MIN_SIZE_PX}
                max={RYU_MAX_SIZE_PX}
                step={1}
                value={companionSizePx}
                onChange={(e) => handleSizeChange(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
              <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                {RYU_MAX_SIZE_PX}px
              </span>
            </div>
          </section>

          {/* Sanctuary Companion Preferences (No Aura Theme Selector) */}
          <section className="pt-4 border-t border-white/[0.06] divide-y divide-white/[0.06] w-full max-w-full min-w-0 box-border">
            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Active on Screen</div>
                <div className="text-[11px] text-slate-400">
                  Keep Ryu perched above navigation across every view &amp; modal
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Active on Screen"
                aria-checked={enabled}
                onClick={() => onUpdatePreferences({ryuCompanionEnabled: !enabled})}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                  enabled ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">App Reactions &amp; Starlight Teleport</div>
                <div className="text-[11px] text-slate-400">
                  React to episodes, manga, music, and double-tap Starlight Teleport
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="App Reactions"
                aria-checked={anticsEnabled}
                onClick={() => onUpdatePreferences({ryuAnticsEnabled: !anticsEnabled})}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                  anticsEnabled ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    anticsEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Free Drag &amp; Glide</div>
                <div className="text-[11px] text-slate-400">
                  {flightMode === 'roam'
                    ? 'Active — drag and fling Ryu freely with spring physics'
                    : 'Off by default — double-tap Ryu anytime for Astral Starlight Teleport'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                data-testid="ryu-roaming-toggle"
                aria-label="Free Drag and Glide"
                aria-checked={flightMode === 'roam'}
                onClick={() =>
                  onUpdatePreferences({ryuFlightMode: flightMode === 'roam' ? 'perch' : 'roam'})
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                  flightMode === 'roam' ? 'bg-[var(--rx-accent)]' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    flightMode === 'roam' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="pt-3 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>Tap Ryu to play an expression · Double-tap to Starlight Teleport · Hold to open Sanctuary</span>
            </div>
          </section>
        </div>
      </main>
    </div>,
    document.body
  );
};

export default RyuSanctuaryView;
