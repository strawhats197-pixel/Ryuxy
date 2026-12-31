import React, { useLayoutEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { TransitionOrigin } from '../utils/themeTransition';

export interface ThemeModeToggleProps {
  mode: 'amoled' | 'light';
  onChange: (next: 'amoled' | 'light', origin?: TransitionOrigin) => void;
  compact?: boolean;
  showLabel?: boolean;
  className?: string;
}

/**
 * Sleek AMOLED Dark / Light toggle switch with guaranteed keyframe
 * squash-and-stretch overshoot (1 -> 1.32 -> 0.94 -> 1) on every tap,
 * rotating Moon <-> Sun icon morph, and click-origin coordinates for
 * circular View Transitions reveal.
 */
export const ThemeModeToggle: React.FC<ThemeModeToggleProps> = ({
  mode,
  onChange,
  compact = false,
  showLabel = false,
  className = '',
}) => {
  const isLight = mode === 'light';
  const knobRef = useRef<HTMLSpanElement>(null);
  const [squashEvent, setSquashEvent] = useState<{
    dir: 'to-light' | 'to-dark';
    seq: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!squashEvent || !knobRef.current) return;
    const el = knobRef.current;
    el.classList.remove('is-squash-light', 'is-squash-dark');
    // Force reflow so rapid back-to-back taps always replay the squash keyframe
    void el.offsetWidth;
    el.classList.add(
      squashEvent.dir === 'to-light' ? 'is-squash-light' : 'is-squash-dark'
    );
  }, [squashEvent]);

  const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: 'amoled' | 'light' = isLight ? 'amoled' : 'light';
    const rect = e.currentTarget.getBoundingClientRect();
    const origin: TransitionOrigin = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    setSquashEvent((prev) => ({
      dir: next === 'light' ? 'to-light' : 'to-dark',
      seq: (prev?.seq ?? 0) + 1,
    }));
    onChange(next, origin);
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isLight}
      aria-label={isLight ? 'Switch to AMOLED Dark mode' : 'Switch to Light mode'}
      onClick={handleToggle}
      data-testid="theme-mode-squash-toggle"
      className={`group inline-flex items-center gap-2 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rx-accent)]/50 rounded-full ${className}`}
    >
      <span
        className={`rx-mode-track relative inline-flex items-center rounded-full p-[3px] shrink-0 transition-colors duration-200 ${
          compact ? 'is-compact w-[50px] h-[28px]' : 'w-[56px] h-[30px]'
        } ${isLight ? 'is-light' : 'is-dark'}`}
      >
        {/* Quiet background hint icons */}
        <Moon
          aria-hidden="true"
          className={`pointer-events-none absolute left-[7px] w-[11px] h-[11px] transition-opacity duration-200 ${
            isLight ? 'opacity-35 text-slate-600' : 'opacity-0 text-zinc-400'
          }`}
          strokeWidth={2}
        />
        <Sun
          aria-hidden="true"
          className={`pointer-events-none absolute right-[7px] w-[11px] h-[11px] transition-opacity duration-200 ${
            isLight ? 'opacity-0 text-amber-500' : 'opacity-35 text-zinc-300'
          }`}
          strokeWidth={2}
        />

        {/* Floating round knob that squashes horizontally on every tap */}
        <span
          ref={knobRef}
          aria-hidden="true"
          className={`rx-mode-knob relative z-10 inline-flex items-center justify-center rounded-full shadow-sm ${
            compact ? 'w-[20px] h-[20px]' : 'w-[22px] h-[22px]'
          } ${isLight ? 'is-light' : 'is-dark'}`}
        >
          <Moon
            className={`w-[11px] h-[11px] absolute transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.34,1.32,0.64,1)] ${
              isLight
                ? 'opacity-0 scale-50 -rotate-90'
                : 'opacity-100 scale-100 rotate-0 text-zinc-100'
            }`}
            strokeWidth={2.2}
          />
          <Sun
            className={`w-[11.5px] h-[11.5px] absolute transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.34,1.32,0.64,1)] ${
              isLight
                ? 'opacity-100 scale-100 rotate-0 text-amber-500'
                : 'opacity-0 scale-50 rotate-90'
            }`}
            strokeWidth={2.2}
          />
        </span>
      </span>

      {showLabel && (
        <span className="text-[12px] font-medium text-[var(--rx-text-muted)] group-hover:text-[var(--rx-text)] transition-colors whitespace-nowrap">
          {isLight ? 'Light' : 'AMOLED'}
        </span>
      )}
    </button>
  );
};
