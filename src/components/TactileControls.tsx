import React, { useCallback, useEffect, useRef, useState } from 'react';

interface HoldToDeleteButtonProps {
  onConfirm: () => void;
  durationMs?: number;
  className?: string;
  title?: string;
  ariaLabel?: string;
  role?: string;
  children: React.ReactNode;
}

/**
 * Tactile press-and-hold destructive button that fills left-to-right with
 * molten ruby liquid before confirming deletion (60fps GPU-only scaleX).
 */
export const HoldToDeleteButton: React.FC<HoldToDeleteButtonProps> = ({
  onConfirm,
  durationMs = 650,
  className = '',
  title,
  ariaLabel,
  role,
  children,
}) => {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const clearHold = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  }, []);

  useEffect(() => clearHold, [clearHold]);

  const startHold = useCallback(() => {
    if (completedRef.current) return;
    clearHold();
    const reduced =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-reduced-motion') === 'true';
    const ms = reduced ? 120 : durationMs;
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      completedRef.current = true;
      setHolding(false);
      onConfirm();
      window.setTimeout(() => {
        completedRef.current = false;
      }, 250);
    }, ms);
  }, [clearHold, durationMs, onConfirm]);

  return (
    <button
      type="button"
      role={role}
      title={title ?? 'Hold to remove'}
      aria-label={ariaLabel}
      onPointerDown={startHold}
      onPointerUp={clearHold}
      onPointerLeave={clearHold}
      onPointerCancel={clearHold}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          clearHold();
        }
      }}
      className={`relative overflow-hidden select-none touch-none ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 origin-left"
        style={{
          background:
            'linear-gradient(90deg, rgba(190,18,60,0.82) 0%, rgba(225,29,72,0.92) 60%, rgba(251,113,133,0.95) 100%)',
          boxShadow: holding ? 'inset -2px 0 10px rgba(255,228,230,0.7)' : 'none',
          transform: holding ? 'scaleX(1)' : 'scaleX(0)',
          transition: holding
            ? `transform ${durationMs}ms linear`
            : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
      <span className="relative z-10 inline-flex items-center gap-2 w-full">
        {children}
      </span>
    </button>
  );
};
