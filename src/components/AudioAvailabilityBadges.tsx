import React from 'react';
import type {AudioFilterMode} from '../services/dubMetadata';

export interface AudioAvailabilityBadgesProps {
  hasSub: boolean;
  hasEng: boolean;
  hasHindi: boolean;
  subCount?: number;
  engCount?: number;
  hindiCount?: number;
  showCounts?: boolean;
  className?: string;
}

export const AudioAvailabilityBadges: React.FC<AudioAvailabilityBadgesProps> = ({
  hasSub,
  hasEng,
  hasHindi,
  subCount = 0,
  engCount = 0,
  hindiCount = 0,
  showCounts = false,
  className = '',
}) => {
  if (!hasSub && !hasEng && !hasHindi) return null;

  return (
    <div className={`inline-flex items-center gap-1 min-w-0 flex-wrap ${className}`}>
      {hasSub && (
        <span className="inline-flex items-center px-1.5 py-[2.5px] rounded-md bg-white/[0.06] border border-white/[0.08] text-[9px] font-semibold tracking-[0.04em] leading-none text-white/75 whitespace-nowrap tabular-nums">
          {showCounts && subCount > 0 ? `SUB ${subCount}` : 'SUB'}
        </span>
      )}
      {hasEng && (
        <span className="inline-flex items-center px-1.5 py-[2.5px] rounded-md bg-white/[0.06] border border-white/[0.08] text-[9px] font-semibold tracking-[0.04em] leading-none text-white/75 whitespace-nowrap tabular-nums">
          {showCounts && engCount > 0 ? `EN DUB ${engCount}` : 'EN DUB'}
        </span>
      )}
      {hasHindi && (
        <span className="inline-flex items-center px-1.5 py-[2.5px] rounded-md bg-white/[0.06] border border-white/[0.08] text-[9px] font-semibold tracking-[0.04em] leading-none text-white/75 whitespace-nowrap tabular-nums">
          {showCounts && hindiCount > 0 ? `HI DUB ${hindiCount}` : 'HI DUB'}
        </span>
      )}
    </div>
  );
};

const AUDIO_FILTER_OPTIONS: {value: AudioFilterMode; label: string; activeClass: string}[] = [
  {
    value: 'all',
    label: 'All',
    activeClass: 'rx-pill-cta border-transparent text-white',
  },
  {
    value: 'sub',
    label: 'Sub',
    activeClass: 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200',
  },
  {
    value: 'eng_dub',
    label: 'Eng Dub',
    activeClass: 'bg-sky-500/18 border-sky-400/45 text-sky-200',
  },
  {
    value: 'hindi_dub',
    label: 'Hindi Dub',
    activeClass: 'bg-amber-500/18 border-amber-400/45 text-amber-200',
  },
];

export interface AudioFilterPillsProps {
  value: AudioFilterMode;
  onChange: (next: AudioFilterMode) => void;
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
}

export const AudioFilterPills: React.FC<AudioFilterPillsProps> = ({
  value,
  onChange,
  ariaLabel = 'Filter by audio language',
  compact = false,
  className = '',
}) => (
  <div
    role="group"
    aria-label={ariaLabel}
    className={`inline-flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0 ${className}`}
  >
    {AUDIO_FILTER_OPTIONS.map((opt) => {
      const isActive = value === opt.value;
      return (
        <button
          key={opt.value}
          type="button"
          aria-pressed={isActive}
          onClick={() => onChange(opt.value)}
          className={`${
            compact ? 'min-h-[30px] px-2.5 text-[11px]' : 'min-h-[32px] px-2.5 text-[11.5px]'
          } rounded-xl border font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            isActive
              ? opt.activeClass
              : 'bg-[#0B0E17] border-white/[0.08] text-zinc-400 hover:text-zinc-100 hover:border-white/[0.16]'
          }`}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
);
