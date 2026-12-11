import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, Lock, Pencil, Sparkles, X} from 'lucide-react';
import {LuxuryFrameKey} from './AstralRankBadge';
import {RyuSpiritAvatar} from './RyuSpiritAvatar';
import {
  ALL_RYU_POSES,
  getRyuEvolutionProgress,
  getRyuStageMeta,
  resolveRyuAuraColors,
  RYU_STAGES,
  RyuAuraTheme,
  RyuEvolutionStage,
  RyuFlightMode,
  RyuPose,
} from '../services/ryuLogic';

export interface RyuSanctuaryModalProps {
  open: boolean;
  onClose: () => void;
  level: number;
  rank: string;
  activeCoatKey?: LuxuryFrameKey | null;
  name: string;
  enabled: boolean;
  flightMode: RyuFlightMode;
  anticsEnabled: boolean;
  auraTheme: RyuAuraTheme;
  onUpdatePreferences: (patch: {
    ryuCompanionEnabled?: boolean;
    ryuCompanionName?: string;
    ryuFlightMode?: RyuFlightMode;
    ryuAnticsEnabled?: boolean;
    ryuAuraTheme?: RyuAuraTheme;
  }) => void;
}

const POSE_LABELS: Record<RyuPose, string> = {
  idle_happy: 'Happy',
  celebrate_stars: 'Celebrate',
  fast_flight: 'Dash',
  cozy_sleep: 'Sleepy',
  anime_popcorn: 'Popcorn',
  manga_book: 'Reading',
  music_headphones: 'Vibing',
  search_magnifier: 'Inspect',
  love_heart_eyes: 'Adore',
  sad_teary: 'Teary',
  ledge_peek: 'Peek',
  level_up_flex: 'Flex',
  shocked_exclaim: 'Shocked',
  curious_tilt: 'Curious',
  flame_breath: 'Flame',
  barrel_roll: 'Roll',
  dizzy_spin: 'Dizzy',
  overdrive_aura: 'Overdrive',
  sneaky_stalk: 'Sneaky',
  yawn_stretch: 'Yawn',
  chasing_tail: 'Tail Chase',
  wink_finger_guns: 'Wink',
  panic_flail: 'Flail',
  hyped_bouncing: 'Hyped',
};

const QUICK_SHOWCASE_POSES: readonly RyuPose[] = [
  'idle_happy',
  'celebrate_stars',
  'flame_breath',
  'love_heart_eyes',
  'anime_popcorn',
  'manga_book',
  'music_headphones',
  'search_magnifier',
  'overdrive_aura',
  'dizzy_spin',
  'wink_finger_guns',
  'chasing_tail',
];

const AURA_THEMES: readonly {id: RyuAuraTheme; label: string; dot: string}[] = [
  {id: 'rank', label: 'Rank Sync', dot: '#38BDF8'},
  {id: 'monarch', label: 'Monarch', dot: '#F43F5E'},
  {id: 'cyan', label: 'Astral Cyan', dot: '#22D3EE'},
  {id: 'violet', label: 'Void Violet', dot: '#A855F7'},
];

export const RyuSanctuaryModal: React.FC<RyuSanctuaryModalProps> = ({
  open,
  onClose,
  level,
  rank,
  activeCoatKey,
  name,
  enabled,
  flightMode,
  anticsEnabled,
  auraTheme,
  onUpdatePreferences,
}) => {
  const evoProgress = useMemo(() => getRyuEvolutionProgress(level), [level]);
  const currentMeta = useMemo(() => getRyuStageMeta(level), [level]);
  const palette = useMemo(
    () => resolveRyuAuraColors(auraTheme, activeCoatKey, rank),
    [auraTheme, activeCoatKey, rank]
  );

  const [previewStage, setPreviewStage] = useState<RyuEvolutionStage>(currentMeta.stage);
  const [previewPose, setPreviewPose] = useState<RyuPose>('idle_happy');
  const [showAllPoses, setShowAllPoses] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(name || 'Ryu');

  useEffect(() => {
    if (open) {
      setPreviewStage(currentMeta.stage);
      setPreviewPose('idle_happy');
      setDraftName(name || 'Ryu');
      setEditingName(false);
    }
  }, [open, currentMeta.stage, name]);

  if (!open || typeof document === 'undefined') return null;

  const commitName = () => {
    const cleaned = draftName.trim().slice(0, 18) || 'Ryu';
    setDraftName(cleaned);
    onUpdatePreferences({ryuCompanionName: cleaned});
    setEditingName(false);
  };

  const poseList = showAllPoses ? ALL_RYU_POSES : QUICK_SHOWCASE_POSES;

  return createPortal(
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ryu Spirit Sanctuary"
      className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#0A0E19] border border-white/15 border-t-white/25 shadow-2xl overflow-hidden text-white"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center border border-white/15 shrink-0"
              style={{background: `${palette.primary}26`}}
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
            </span>
            <div className="min-w-0">
              {editingName ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitName();
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    autoFocus
                    type="text"
                    maxLength={18}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={commitName}
                    className="h-7 px-2 rounded-lg bg-[#060911] border border-white/25 text-xs font-bold text-white w-36 focus:outline-none focus:border-amber-300"
                  />
                  <button
                    type="submit"
                    aria-label="Save Spirit Name"
                    className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1.5">
                  <h2 className="font-display text-base font-bold text-white truncate">
                    {name || 'Ryu'} Sanctuary
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    aria-label="Rename Ryu Companion"
                    className="w-6 h-6 rounded-md bg-white/[0.06] hover:bg-white/12 text-slate-300 flex items-center justify-center transition-colors"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>
              )}
              <p className="text-[11px] text-slate-400 truncate">
                Stage {currentMeta.stage} • {currentMeta.title} • Lv. {level}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sanctuary"
            className="w-9 h-9 rounded-xl bg-white/[0.07] hover:bg-white/14 border border-white/10 flex items-center justify-center text-slate-200 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Interactive 144px Pedestal */}
          <div className="relative rounded-2xl border border-white/10 bg-gradient-to-b from-[#12182C] to-[#070A12] p-4 flex flex-col items-center justify-center overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 45%, ${palette.glow} 0%, transparent 65%)`,
              }}
            />
            <button
              type="button"
              onClick={() => {
                const idx = ALL_RYU_POSES.indexOf(previewPose);
                setPreviewPose(ALL_RYU_POSES[(idx + 1) % ALL_RYU_POSES.length]);
              }}
              aria-label="Cycle Ryu animation"
              className="relative z-10 w-[144px] h-[144px] flex items-center justify-center focus:outline-none active:scale-95 transition-transform"
            >
              <RyuSpiritAvatar
                pose={previewPose}
                stage={previewStage}
                palette={palette}
                size={136}
              />
            </button>
            <div className="relative z-10 mt-1 flex items-center gap-2 text-[11px] font-mono text-slate-300">
              <span className="px-2 py-0.5 rounded-full bg-white/[0.07] border border-white/12">
                {POSE_LABELS[previewPose]}
              </span>
              {previewStage > currentMeta.stage && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-300/35 text-amber-200">
                  Preview • Unlocks Lv.{RYU_STAGES[previewStage - 1].minLevel}
                </span>
              )}
            </div>
          </div>

          {/* Expression & Wild Antics Triggers */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-300">
                Expressions &amp; Antics
              </span>
              <button
                type="button"
                onClick={() => setShowAllPoses((v) => !v)}
                className="text-[11px] font-semibold text-sky-300 hover:text-sky-200"
              >
                {showAllPoses ? 'Show Quick (12)' : `View All (${ALL_RYU_POSES.length})`}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {poseList.map((p) => {
                const active = previewPose === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPreviewPose(p)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-amber-400/20 border-amber-300/60 text-amber-100'
                        : 'bg-white/[0.05] hover:bg-white/10 border-white/10 text-slate-300'
                    }`}
                  >
                    {POSE_LABELS[p]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3-Stage Evolution Previewer */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-mono font-bold uppercase tracking-wider text-slate-300">
                Evolution Path
              </span>
              <span className="font-mono text-amber-200">
                {evoProgress.nextStageTitle
                  ? `${evoProgress.levelsRemaining} Lv to ${evoProgress.nextStageTitle}`
                  : 'Apex Evolution Unlocked'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {RYU_STAGES.map((st) => {
                const unlocked = level >= st.minLevel;
                const selected = previewStage === st.stage;
                return (
                  <button
                    key={st.stage}
                    type="button"
                    onClick={() => setPreviewStage(st.stage)}
                    className={`rounded-xl p-2 border text-center flex flex-col items-center gap-1 transition-colors ${
                      selected
                        ? 'bg-white/[0.1] border-amber-300/60'
                        : 'bg-white/[0.04] hover:bg-white/[0.07] border-white/10'
                    }`}
                  >
                    <RyuSpiritAvatar
                      pose="idle_happy"
                      stage={st.stage}
                      palette={palette}
                      size={52}
                    />
                    <span className="text-[10.5px] font-bold text-white leading-tight">
                      {st.title}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[9.5px] font-mono text-slate-400">
                      {!unlocked && <Lock className="w-2.5 h-2.5 text-amber-300" />}
                      <span>Lv.{st.minLevel}{st.maxLevel ? `–${st.maxLevel}` : '+'}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sanctuary Controls & Aura Theme */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">Show Ryu Companion</div>
                <div className="text-[10.5px] text-slate-400">Live animated dragon buddy across the app</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => onUpdatePreferences({ryuCompanionEnabled: !enabled})}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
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

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">Full-Screen Roaming</div>
                <div className="text-[10.5px] text-slate-400">
                  {flightMode === 'roam' ? 'Free swoops across viewport' : 'Corner Perch Only'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={flightMode === 'roam'}
                onClick={() =>
                  onUpdatePreferences({ryuFlightMode: flightMode === 'roam' ? 'perch' : 'roam'})
                }
                className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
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

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-white">Spontaneous Antics &amp; Reactions</div>
                <div className="text-[10.5px] text-slate-400">Tail chases, yawns &amp; rating reactions</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={anticsEnabled}
                onClick={() => onUpdatePreferences({ryuAnticsEnabled: !anticsEnabled})}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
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

            <div className="pt-1 space-y-1.5">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-300">
                Aura Theme
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {AURA_THEMES.map((t) => {
                  const active = auraTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdatePreferences({ryuAuraTheme: t.id})}
                      className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        active
                          ? 'bg-white/12 border-amber-300/60 text-white'
                          : 'bg-[#070A12] hover:bg-white/[0.06] border-white/10 text-slate-300'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{backgroundColor: t.dot}}
                      />
                      <span className="truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
