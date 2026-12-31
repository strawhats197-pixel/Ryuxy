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
  name,
  enabled,
  flightMode = 'perch',
  anticsEnabled,
  preferredStage = null,
  onUpdatePreferences,
}) => {
  const {xpStats, preferences} = useVault();
  const isLight = preferences.bgMode === 'light';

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

  const sectionBorder = isLight ? 'border-slate-900/[0.08]' : 'border-white/[0.07]';
  const headingText = isLight ? 'text-[#0F172A]' : 'text-white';
  const subText = isLight ? 'text-[#475569]' : 'text-slate-400';
  const tileIdle = isLight
    ? 'bg-[#F4F6FA] hover:bg-slate-200/70 border-slate-900/[0.09] text-slate-700'
    : 'bg-[#070B14] hover:bg-white/[0.07] border-white/10 text-slate-300';
  const tileActive = isLight
    ? 'bg-[var(--rx-accent)]/[0.1] border-[var(--rx-accent)]/60 text-[#0F172A]'
    : 'bg-[var(--rx-accent)]/15 border-[var(--rx-accent)]/65 text-white';

  return createPortal(
    <div
      data-testid="ryu-sanctuary-page"
      role="region"
      aria-label="Ryu Companion Sanctuary"
      className={`fixed inset-0 z-[10000] w-full max-w-full min-w-0 box-border flex flex-col overflow-hidden ${
        isLight ? 'bg-[#FFFFFF] text-[#0F172A]' : 'bg-[#000000] text-white'
      }`}
    >
      {/* Sticky Full-Screen Page Top Bar */}
      <header
        className={`sticky top-0 z-30 shrink-0 w-full max-w-full min-w-0 box-border backdrop-blur-md border-b px-4 sm:px-6 pb-3 pt-[max(env(safe-area-inset-top,0px),2.25rem)] lg:pt-[max(env(safe-area-inset-top,0px),0.9rem)] ${
          isLight
            ? 'bg-white/92 border-slate-900/[0.08]'
            : 'bg-[#000000]/92 border-white/[0.08]'
        }`}
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3 w-full min-w-0 box-border">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Profile"
            className={`inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full border text-xs font-semibold transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
              isLight
                ? 'bg-slate-100 hover:bg-slate-200 border-slate-900/[0.1] text-slate-900'
                : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/15 text-white'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Back to Profile</span>
          </button>
          <span
            className={`text-xs sm:text-sm font-display font-bold tracking-tight truncate text-right min-w-0 ${headingText}`}
          >
            Ryu Sanctuary
          </span>
        </div>
      </header>

      {/* Dedicated Full-Screen Scroll Body */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden w-full max-w-full min-w-0 box-border px-4 sm:px-6 pt-4 pb-12">
        <div className="max-w-3xl mx-auto space-y-5 w-full min-w-0 box-border">
          {/* Identity & Active Level Strip */}
          <div className="py-1 flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  isLight
                    ? 'bg-[#F4F6FA] border-slate-900/[0.09]'
                    : 'bg-white/[0.06] border-white/10'
                }`}
              >
                <Sparkles
                  className="w-4 h-4"
                  style={{color: 'var(--rx-accent)'}}
                />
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
                      className={`h-7 px-2.5 rounded-lg border text-xs font-bold w-36 max-w-full focus:outline-none focus:border-[var(--rx-accent)] ${
                        isLight
                          ? 'bg-white border-slate-900/20 text-[#0F172A]'
                          : 'bg-[#0A0A0D] border-white/25 text-white'
                      }`}
                    />
                    <button
                      type="submit"
                      onMouseDown={(e) => e.preventDefault()}
                      aria-label="Save Spirit Name"
                      className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-500 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h1 className={`font-display text-base font-bold truncate ${headingText}`}>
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
                      className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                        isLight
                          ? 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                          : 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-300'
                      }`}
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <p className={`text-[11px] truncate ${subText}`}>
                  Stage {equippedMeta.stage} · {equippedMeta.title} • {currentSequence.fullLabel}
                </p>
              </div>
            </div>

            <span
              className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-mono font-bold tabular-nums shrink-0 ${
                isLight
                  ? 'bg-[#F4F6FA] border-slate-900/[0.09] text-slate-800'
                  : 'bg-white/[0.05] border-white/10 text-slate-200'
              }`}
            >
              {currentSequence.shortLabel}
            </span>
          </div>

          {/* Interactive 156px Studio Showcase Stage */}
          <section
            data-testid="ryu-showcase-stage"
            className={`relative w-full max-w-full min-w-0 box-border rounded-2xl border px-4 pt-6 pb-5 flex flex-col items-center justify-center overflow-hidden ${
              isLight
                ? 'border-slate-900/[0.09] bg-[#F4F6FA]'
                : 'border-white/[0.09] bg-gradient-to-b from-[#0E1424] via-[#0A0F1C] to-[#060912]'
            }`}
          >
            {/* Subtle theme / nebula radial tint */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: isLight
                  ? 'radial-gradient(ellipse 72% 58% at 50% 42%, color-mix(in srgb, var(--rx-accent) 11%, transparent) 0%, rgba(244,246,250,0) 76%)'
                  : 'radial-gradient(ellipse 72% 58% at 50% 42%, color-mix(in srgb, var(--rx-accent) 18%, transparent) 0%, transparent 74%)',
              }}
            />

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
                className={`pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 w-32 h-3 rounded-full ${
                  isLight ? 'bg-slate-900/12 blur-[2px]' : 'bg-black/55'
                }`}
              />
              <RyuSpiritAvatar
                pose={previewPose}
                stage={previewStage}
                size={156}
                pulseKey={pulseKey}
                showParticles
              />
            </button>

            <div
              className={`relative z-10 mt-3 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-mono max-w-full ${
                isLight ? 'text-slate-700' : 'text-slate-200'
              }`}
            >
              <span
                className={`px-2.5 py-0.5 rounded-full border ${
                  isLight
                    ? 'bg-white border-slate-900/[0.1] text-[#0F172A]'
                    : 'bg-white/[0.08] border-white/15'
                }`}
              >
                {getRyuPoseLabel(previewPose)}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full border ${
                  isLight
                    ? 'bg-white/70 border-slate-900/[0.08] text-slate-600'
                    : 'bg-white/[0.05] border-white/10 text-slate-300'
                }`}
              >
                Stage {selectedStageMeta.stage} · {selectedStageMeta.title}
              </span>
              {!isSelectedStageUnlocked ? (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border ${
                    isLight
                      ? 'bg-amber-500/10 border-amber-500/35 text-amber-800'
                      : 'bg-amber-500/15 border-amber-300/35 text-amber-200'
                  }`}
                >
                  <Lock className="w-3 h-3" />
                  <span>Unlocks at {selectedStageMeta.unlockHint}</span>
                </span>
              ) : equippedStage === previewStage ? (
                <span
                  data-testid="ryu-equipped-badge"
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border ${
                    isLight
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700'
                      : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  }`}
                >
                  <Check className="w-3 h-3" />
                  <span>Active Form</span>
                </span>
              ) : null}
            </div>
            <p className={`relative z-10 mt-2 text-center text-[11.5px] max-w-md ${subText}`}>
              {selectedStageMeta.subtitle}
            </p>
            {isSelectedStageUnlocked && equippedStage !== previewStage && (
              <button
                type="button"
                data-testid="ryu-equip-stage-btn"
                onClick={() => handleEquipStage(previewStage)}
                className="relative z-10 mt-3 min-h-[36px] px-4 rounded-full bg-[var(--rx-accent)] text-[var(--rx-accent-ink,#FFFFFF)] shadow-[0_6px_18px_-6px_var(--rx-accent-glow,rgba(0,0,0,0.45))] text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Equip {selectedStageMeta.title} Form</span>
              </button>
            )}
          </section>

          {/* Strictly 3 Level-Based Evolution Stages */}
          <section className={`pt-5 border-t ${sectionBorder} space-y-3 w-full max-w-full min-w-0 box-border`}>
            <div className="flex items-center justify-between gap-2 text-[11px] min-w-0">
              <span className={`font-mono font-bold uppercase tracking-wider whitespace-nowrap shrink-0 ${headingText}`}>
                3-Stage Evolution
              </span>
              <span className={`font-mono truncate text-right ${isLight ? 'text-slate-600' : 'text-amber-200'}`}>
                {evoProgress.allStagesUnlocked
                  ? 'All 3 stages unlocked'
                  : `${evoProgress.nextStageTitle} at ${evoProgress.nextSequenceLabel} (${evoProgress.sequencesRemaining} left)`}
              </span>
            </div>

            <div
              className={`w-full h-1.5 rounded-full overflow-hidden ${
                isLight ? 'bg-slate-900/[0.08]' : 'bg-white/[0.08]'
              }`}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(5, evoProgress.stageProgressPct)}%`,
                  background: 'var(--rx-accent)',
                }}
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
                      selected ? tileActive : tileIdle
                    }`}
                  >
                    {!unlocked ? (
                      <span
                        title={`Unlocks at ${st.unlockHint}`}
                        className={`absolute top-1.5 right-1.5 w-4 h-4 rounded-full border flex items-center justify-center ${
                          isLight
                            ? 'bg-white border-amber-500/45'
                            : 'bg-black/75 border-amber-300/45'
                        }`}
                      >
                        <Lock className={`w-2.5 h-2.5 ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
                      </span>
                    ) : isEquipped ? (
                      <span
                        title="Currently equipped on screen"
                        className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md border text-[8.5px] font-mono font-bold uppercase leading-none ${
                          isLight
                            ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700'
                            : 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                        }`}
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
                    <span className={`text-[11.5px] font-bold leading-tight truncate max-w-full ${headingText}`}>
                      {st.title}
                    </span>
                    <span className={`text-[9.5px] font-mono leading-tight whitespace-nowrap ${subText}`}>
                      {st.unlockHint}
                    </span>
                    <span className={`text-[9px] font-mono leading-none whitespace-nowrap ${isLight ? 'text-slate-500' : 'text-slate-500'}`}>
                      {STAGE_EXPRESSIONS[st.stage].length} poses
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Stage-Consistent Expression Deck — guaranteed unclipped right-edge "Unlocked" label */}
          <section className={`pt-5 border-t ${sectionBorder} space-y-3 w-full max-w-full min-w-0 box-border`}>
            <div className="flex items-center justify-between gap-3 min-w-0 pr-0.5">
              <span
                data-testid="ryu-expression-deck-count"
                className={`text-[11px] font-mono font-bold uppercase tracking-wider truncate min-w-0 ${headingText}`}
              >
                {selectedStageMeta.title} Expressions ({deckExpressions.length})
              </span>
              <span
                data-testid="ryu-expression-status"
                className={`text-[10.5px] font-mono font-medium shrink-0 whitespace-nowrap ${subText}`}
              >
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
                      active ? tileActive : tileIdle
                    }`}
                  >
                    {locked && (
                      <span
                        aria-hidden="true"
                        className={`absolute top-1.5 right-1.5 w-4 h-4 rounded-full border flex items-center justify-center ${
                          isLight
                            ? 'bg-white border-amber-500/45'
                            : 'bg-black/75 border-amber-300/40'
                        }`}
                      >
                        <Lock className={`w-2.5 h-2.5 ${isLight ? 'text-amber-600' : 'text-amber-300'}`} />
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

          {/* Companion Size Adjuster */}
          <section className={`pt-5 border-t ${sectionBorder} space-y-3 w-full max-w-full min-w-0 box-border`}>
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Maximize2 className="w-3.5 h-3.5 shrink-0" style={{color: 'var(--rx-accent)'}} />
                <span className={`text-[11px] font-mono font-bold uppercase tracking-wider truncate ${headingText}`}>
                  Companion Size
                </span>
              </div>
              <span
                data-testid="ryu-size-readout"
                className={`px-2 py-0.5 rounded-lg border font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                  isLight
                    ? 'bg-[#F4F6FA] border-slate-900/[0.1] text-[#0F172A]'
                    : 'bg-white/[0.08] border-white/12 text-white'
                }`}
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
                      active ? tileActive : tileIdle
                    }`}
                  >
                    <span>{preset.label}</span>
                    <span className="text-[9px] font-mono opacity-75">{preset.px}px</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 pt-0.5">
              <span className={`text-[10px] font-mono tabular-nums shrink-0 ${subText}`}>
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
                className="w-full accent-[var(--rx-accent)] cursor-pointer"
              />
              <span className={`text-[10px] font-mono tabular-nums shrink-0 ${subText}`}>
                {RYU_MAX_SIZE_PX}px
              </span>
            </div>
          </section>

          {/* Sanctuary Companion Preferences */}
          <section
            className={`pt-4 border-t ${sectionBorder} divide-y ${
              isLight ? 'divide-slate-900/[0.07]' : 'divide-white/[0.06]'
            } w-full max-w-full min-w-0 box-border`}
          >
            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className={`text-xs font-semibold ${headingText}`}>Active on Screen</div>
                <div className={`text-[11px] ${subText}`}>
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
                  enabled ? 'bg-[var(--rx-accent)]' : isLight ? 'bg-slate-300' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                    enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className={`text-xs font-semibold ${headingText}`}>
                  App Reactions &amp; Starlight Teleport
                </div>
                <div className={`text-[11px] ${subText}`}>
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
                  anticsEnabled ? 'bg-[var(--rx-accent)]' : isLight ? 'bg-slate-300' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                    anticsEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className={`text-xs font-semibold ${headingText}`}>Free Drag &amp; Glide</div>
                <div className={`text-[11px] ${subText}`}>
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
                  flightMode === 'roam' ? 'bg-[var(--rx-accent)]' : isLight ? 'bg-slate-300' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                    flightMode === 'roam' ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className={`pt-3 text-[11px] flex flex-wrap items-center justify-between gap-2 ${subText}`}>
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
