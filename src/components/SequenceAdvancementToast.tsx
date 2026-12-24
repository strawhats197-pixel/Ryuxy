import React, {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowUpRight, Sparkles, X} from 'lucide-react';
import {COLLECTOR_EMBLEMS} from '../services/collectorEmblems';
import {getSequenceByNumber} from '../services/xpConstants';
import {CollectorEmblem} from './CollectorEmblem';

interface SequenceAdvanceEventDetail {
  sequenceNumber?: number;
  sequenceLabel?: string;
  totalXp?: number;
}

/**
 * Non-blocking pure Sequence advancement toast banner (zero numeric Levels).
 */
export const SequenceAdvancementToast: React.FC<{
  onOpenGuide?: () => void;
}> = ({onOpenGuide}) => {
  const [notice, setNotice] = useState<{
    id: number;
    sequenceLabel: string;
    title: string;
    emblemKey: (typeof COLLECTOR_EMBLEMS)[keyof typeof COLLECTOR_EMBLEMS]['key'];
    color: string;
    rimRgba: string;
    glowRgba: string;
  } | null>(null);

  useEffect(() => {
    let dismissTimer: number | null = null;
    const handleAdvance = (evt: Event) => {
      const detail = (evt as CustomEvent<SequenceAdvanceEventDetail>).detail || {};
      const seqNum =
        typeof detail.sequenceNumber === 'number' ? detail.sequenceNumber : 8;
      const seq = getSequenceByNumber(seqNum);
      const emblem = COLLECTOR_EMBLEMS[seq.emblemKey] ?? COLLECTOR_EMBLEMS.newbie;
      setNotice({
        id: Date.now(),
        sequenceLabel: detail.sequenceLabel || seq.label,
        title: seq.title,
        emblemKey: seq.emblemKey,
        color: emblem.lightHex,
        rimRgba: emblem.rimRgba,
        glowRgba: emblem.glowRgba,
      });
      if (dismissTimer) window.clearTimeout(dismissTimer);
      dismissTimer = window.setTimeout(() => setNotice(null), 5200);
    };

    window.addEventListener('ryuxy:sequence-advance', handleAdvance);
    return () => {
      window.removeEventListener('ryuxy:sequence-advance', handleAdvance);
      if (dismissTimer) window.clearTimeout(dismissTimer);
    };
  }, []);

  if (!notice || typeof document === 'undefined') return null;

  return createPortal(
    <div
      key={notice.id}
      role="status"
      aria-live="polite"
      data-testid="sequence-advancement-toast"
      className="fixed left-1/2 -translate-x-1/2 z-[160] w-[calc(100%-24px)] max-w-sm pointer-events-auto animate-[fadeIn_220ms_ease-out]"
      style={{top: 'max(env(safe-area-inset-top, 0px), 14px)'}}
    >
      <div
        className="relative overflow-hidden rounded-2xl bg-[#0C0D12]/96 backdrop-blur-md px-3.5 py-3 flex items-center gap-3"
        style={{
          border: `1px solid ${notice.rimRgba}`,
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 16px 38px -12px rgba(0,0,0,0.85), 0 0 28px -10px ${notice.glowRgba}`,
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-4 top-1/2 -translate-y-1/2 w-24 h-24 rounded-full blur-2xl opacity-35"
          style={{backgroundColor: notice.color}}
        />
        <div className="relative z-10 shrink-0">
          <CollectorEmblem emblemKey={notice.emblemKey} sizePx={38} crisp />
        </div>
        <div className="relative z-10 min-w-0 flex-1">
          <div className="flex items-center gap-1 text-[9.5px] font-mono font-bold uppercase tracking-[0.18em] text-amber-200/90">
            <Sparkles className="w-2.5 h-2.5 shrink-0 text-amber-300" />
            <span>Sequence Advanced</span>
          </div>
          <div className="font-display text-sm font-bold text-white truncate leading-tight mt-0.5">
            {notice.sequenceLabel} · {notice.title}
          </div>
        </div>
        <div className="relative z-10 flex items-center gap-1 shrink-0">
          {onOpenGuide && (
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                onOpenGuide();
              }}
              aria-label="Open Sequence and XP Guide"
              className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notification"
            className="w-7 h-7 rounded-full hover:bg-white/[0.08] text-slate-400 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
