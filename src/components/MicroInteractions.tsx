import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Check, Heart, Loader2} from 'lucide-react';

/**
 * Reusable 60fps GPU-only micro-interaction primitives (`transform`, `opacity`,
 * `clip-path` only; zero `backdrop-filter` during motion; respects
 * `prefers-reduced-motion`).
 */

export interface TabPillGlideOption<T extends string> {
  value: T;
  label: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
}

export interface TabPillGlideProps<T extends string> {
  options: readonly TabPillGlideOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  variant?: 'neutral' | 'obsidian' | 'light';
  className?: string;
  buttonClassName?: string;
  role?: 'tablist' | 'radiogroup';
}

/**
 * Unified segmented bar where the active pill glides across tabs with a
 * subtle leading-edge stretch + trailing-edge catch-up animation.
 */
export function TabPillGlide<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  variant = 'obsidian',
  className = '',
  buttonClassName = '',
  role = 'tablist',
}: TabPillGlideProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const prevIdxRef = useRef<number>(-1);
  const [geom, setGeom] = useState<{x: number; w: number; ready: boolean}>({
    x: 0,
    w: 0,
    ready: false,
  });

  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  const measure = useCallback(() => {
    const track = trackRef.current;
    const btn = itemRefs.current[activeIdx];
    if (!track || !btn) return;
    const x = btn.offsetLeft;
    const w = btn.offsetWidth;
    setGeom((prev) =>
      prev.ready && Math.abs(prev.x - x) < 0.5 && Math.abs(prev.w - w) < 0.5
        ? prev
        : {x, w, ready: true}
    );
  }, [activeIdx]);

  useLayoutEffect(() => {
    measure();
  }, [measure, options.length]);

  useEffect(() => {
    const pill = pillRef.current;
    const prevIdx = prevIdxRef.current;
    prevIdxRef.current = activeIdx;
    if (!pill || prevIdx === -1 || prevIdx === activeIdx) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    pill.classList.remove('rx-tab-glide-stretch');
    // Force layout restart for rapid taps
    void pill.offsetWidth;
    pill.classList.add('rx-tab-glide-stretch');
    const t = window.setTimeout(() => pill.classList.remove('rx-tab-glide-stretch'), 260);
    return () => window.clearTimeout(t);
  }, [activeIdx]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(track);
    return () => ro.disconnect();
  }, [measure]);

  const trackCls =
    variant === 'neutral'
      ? 'bg-[#0F1016]'
      : variant === 'light'
      ? 'bg-white/[0.06]'
      : 'bg-[#07080B]';

  const pillCls =
    variant === 'light'
      ? 'bg-[#F1F5F9]'
      : variant === 'neutral'
      ? 'bg-[#F1F5F9]'
      : 'bg-[#1B1D26]';

  return (
    <div
      ref={trackRef}
      role={role}
      aria-label={ariaLabel}
      className={`rx-tab-glide-track relative flex items-center rounded-xl p-1 gap-0 ${trackCls} ${className}`}
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        className={`rx-tab-glide-pill pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg ${pillCls}`}
        style={{
          transform: `translate3d(${geom.x}px, 0, 0)`,
          width: `${geom.w}px`,
          opacity: geom.ready ? 1 : 0,
        }}
      />
      {options.map((opt, idx) => {
        const active = opt.value === value;
        const activeText =
          variant === 'neutral' || variant === 'light'
            ? 'text-[#08080A] font-semibold'
            : 'text-white font-semibold';
        const idleText = 'text-white/50 hover:text-white/85 font-medium';
        return (
          <button
            key={opt.value}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            type="button"
            role={role === 'radiogroup' ? 'radio' : 'tab'}
            aria-checked={role === 'radiogroup' ? active : undefined}
            aria-selected={role === 'tablist' ? active : undefined}
            aria-label={opt.ariaLabel}
            disabled={opt.disabled}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 flex-1 min-w-0 min-h-[34px] px-2 rounded-lg text-[12px] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-40 ${
              active ? activeText : idleText
            } ${buttonClassName}`}
          >
            <span>{opt.label}</span>
            {opt.badge}
          </button>
        );
      })}
    </div>
  );
}

export interface HoldToConfirmButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  onConfirm: () => void;
  holdDurationMs?: number;
  fillClassName?: string;
}

/**
 * Destructive button that fills left-to-right on press-and-hold and drains back
 * smoothly if released early. Supports keyboard Enter/Space activation too.
 */
export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  onConfirm,
  holdDurationMs = 750,
  fillClassName = 'bg-rose-500/35',
  className = '',
  children,
  disabled,
  ...rest
}) => {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  const cancelHold = useCallback(() => {
    setHolding(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startHold = useCallback(() => {
    if (disabled) return;
    cancelHold();
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      onConfirm();
    }, holdDurationMs);
  }, [cancelHold, disabled, holdDurationMs, onConfirm]);

  useEffect(() => cancelHold, [cancelHold]);

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      className={`relative overflow-hidden select-none touch-none ${className}`}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 origin-left ${fillClassName}`}
        style={{
          transform: holding ? 'scaleX(1)' : 'scaleX(0)',
          transitionProperty: 'transform',
          transitionDuration: holding ? `${holdDurationMs}ms` : '180ms',
          transitionTimingFunction: holding ? 'linear' : 'cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {children}
      </span>
    </button>
  );
};

export interface MorphProgressButtonProps {
  status: 'idle' | 'loading' | 'done';
  progressPct?: number;
  idleLabel: React.ReactNode;
  loadingLabel?: React.ReactNode;
  doneLabel?: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Button that morphs into a sleek progress fill bar while running and settles
 * into a crisp done pill once complete.
 */
export const MorphProgressButton: React.FC<MorphProgressButtonProps> = ({
  status,
  progressPct,
  idleLabel,
  loadingLabel = 'Working…',
  doneLabel = 'Done',
  onClick,
  disabled,
  className = '',
}) => {
  const pct =
    status === 'done'
      ? 100
      : typeof progressPct === 'number'
      ? Math.min(98, Math.max(8, progressPct))
      : status === 'loading'
      ? 68
      : 0;

  return (
    <button
      type="button"
      disabled={disabled || status === 'loading'}
      onClick={onClick}
      className={`relative overflow-hidden transition-transform duration-150 active:scale-[0.98] disabled:opacity-65 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 origin-left transition-transform duration-300 ease-out ${
          status === 'done' ? 'bg-emerald-500/25' : 'bg-white/[0.16]'
        }`}
        style={{transform: `scaleX(${pct / 100})`}}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
        {status === 'loading' ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>{loadingLabel}</span>
          </>
        ) : status === 'done' ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span>{doneLabel}</span>
          </>
        ) : (
          idleLabel
        )}
      </span>
    </button>
  );
};

export interface LiquidHeartButtonProps {
  active: boolean;
  onToggle: () => void;
  ariaLabel?: string;
  className?: string;
  sizeClass?: string;
}

/**
 * Favorite/like button whose heart fills upward with a subtle GPU slosh wave.
 */
const HEART_BURST_ANGLES = [0, 60, 120, 180, 240, 300] as const;

export const LiquidHeartButton: React.FC<LiquidHeartButtonProps> = ({
  active,
  onToggle,
  ariaLabel = 'Toggle favorite',
  className = '',
  sizeClass = 'w-4 h-4',
}) => {
  const prevActiveRef = useRef(active);
  const [burstSeq, setBurstSeq] = useState(0);

  useEffect(() => {
    if (!prevActiveRef.current && active) {
      setBurstSeq((s) => s + 1);
    }
    prevActiveRef.current = active;
  }, [active]);

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={ariaLabel}
      onClick={onToggle}
      className={`rx-liquid-heart-btn inline-flex items-center justify-center transition-transform duration-150 active:scale-90 cursor-pointer ${
        active ? 'is-active text-rose-400' : 'text-white/55 hover:text-white/90'
      } ${className}`}
    >
      <span className="relative inline-flex items-center justify-center overflow-visible">
        <Heart className={sizeClass} strokeWidth={1.9} />
        <Heart
          aria-hidden="true"
          className={`rx-liquid-heart-fill absolute inset-0 ${sizeClass} fill-rose-500 text-rose-500`}
          strokeWidth={1.9}
        />
        {burstSeq > 0 && (
          <span
            key={burstSeq}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
          >
            {HEART_BURST_ANGLES.map((deg) => (
              <span
                key={deg}
                className="rx-heart-burst-dot"
                style={{'--rx-hb-angle': `${deg}deg`} as React.CSSProperties}
              />
            ))}
          </span>
        )}
      </span>
    </button>
  );
};
