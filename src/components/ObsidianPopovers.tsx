import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ChevronDown} from 'lucide-react';
import {RxCheckIcon, RxCloseIcon} from './icons/RyuxyIcons';
import {
  computeStaggerDelayMs,
  resolvePopoverTransformOrigin,
} from '../utils/motionPhysics';

export interface ObsidianOption<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
  dotClass?: string;
  toneClass?: string;
  danger?: boolean;
}

export interface ComputedPopoverPos {
  top: number;
  left: number;
  minWidth: number;
  openUpward: boolean;
  maxHeight: number;
}

/**
 * Pure positioning math for portal dropdowns so they stay inside the viewport
 * and automatically flip upward when close to the bottom edge.
 */
export function computePortalPopoverPosition(params: {
  anchor: {top: number; bottom: number; left: number; right: number; width: number};
  viewportWidth: number;
  viewportHeight: number;
  menuWidth: number;
  estimatedHeight: number;
  align?: 'left' | 'right';
  gap?: number;
  margin?: number;
}): ComputedPopoverPos {
  const gap = params.gap ?? 6;
  const margin = params.margin ?? 10;
  const spaceBelow = params.viewportHeight - params.anchor.bottom - margin - gap;
  const spaceAbove = params.anchor.top - margin - gap;
  const openUpward = spaceBelow < params.estimatedHeight && spaceAbove > spaceBelow;

  const rawLeft =
    params.align === 'right' ? params.anchor.right - params.menuWidth : params.anchor.left;
  const maxLeft = Math.max(margin, params.viewportWidth - params.menuWidth - margin);
  const left = Math.max(margin, Math.min(rawLeft, maxLeft));

  const maxHeight = Math.max(120, Math.min(340, openUpward ? spaceAbove : spaceBelow));
  const top = openUpward
    ? Math.max(margin, params.anchor.top - gap - Math.min(params.estimatedHeight, maxHeight))
    : Math.min(params.viewportHeight - margin - 60, params.anchor.bottom + gap);

  return {
    top,
    left,
    minWidth: params.menuWidth,
    openUpward,
    maxHeight,
  };
}

interface PortalAnchoredMenuProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  align?: 'left' | 'right';
  menuWidth?: number;
  estimatedHeight?: number;
  role?: 'menu' | 'listbox';
  ariaLabel?: string;
  children: React.ReactNode;
}

/**
 * Renders an opaque #14141B obsidian dropdown menu in document.body via createPortal
 * so parent overflow:hidden containers can never clip it.
 */
export const PortalAnchoredMenu: React.FC<PortalAnchoredMenuProps> = ({
  open,
  anchorEl,
  onClose,
  align = 'right',
  menuWidth = 196,
  estimatedHeight = 220,
  role = 'menu',
  ariaLabel,
  children,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<ComputedPopoverPos | null>(null);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  const recalc = useCallback(() => {
    if (!anchorEl || typeof window === 'undefined') return;
    const rect = anchorEl.getBoundingClientRect();
    setPos(
      computePortalPopoverPosition({
        anchor: rect,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        menuWidth: Math.max(menuWidth, Math.min(260, Math.round(rect.width))),
        estimatedHeight,
        align,
      })
    );
  }, [anchorEl, menuWidth, estimatedHeight, align]);

  useLayoutEffect(() => {
    if (open && anchorEl) {
      setMounted(true);
      recalc();
      let raf = 0;
      raf = window.requestAnimationFrame(() => {
        setVisible(true);
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = window.setTimeout(() => {
      setMounted(false);
      setPos(null);
    }, 170);
    return () => window.clearTimeout(t);
  }, [open, anchorEl, recalc]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (anchorEl?.contains(target)) return;
      onClose();
    };
    const onScrollOrResize = (e: Event) => {
      // Allow scrolling inside the menu itself
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('touchstart', onPointerDown, true);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('touchstart', onPointerDown, true);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, anchorEl, onClose]);

  if (!mounted || !anchorEl || typeof document === 'undefined' || !pos) return null;

  return createPortal(
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`rx-popover-backdrop liquid-glass-scrim fixed inset-0 z-[9998] ${
          visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />
      <div
        ref={menuRef}
        role={role}
        aria-label={ariaLabel}
        data-ryu-hide="true"
        data-upward={pos.openUpward ? 'true' : 'false'}
        style={{
          top: `${pos.top}px`,
          left: `${pos.left}px`,
          width: `${pos.minWidth}px`,
          maxHeight: `${pos.maxHeight}px`,
          transformOrigin: resolvePopoverTransformOrigin(align, pos.openUpward),
        }}
        className={`rx-popover-surface liquid-glass-surface ${
          visible ? 'is-open' : 'is-closed'
        } fixed z-[9999] rounded-2xl p-1.5 overflow-y-auto overscroll-contain`}
      >
        {children}
      </div>
    </>,
    document.body
  );
};

interface ObsidianSortSelectProps<T extends string> {
  value: T;
  options: ObsidianOption<T>[];
  onChange: (value: T) => void;
  ariaLabel: string;
  align?: 'left' | 'right';
  className?: string;
  prefixIcon?: React.ReactNode;
  triggerLabel?: string;
  dataTestId?: string;
}

/**
 * Custom Ryuxy obsidian portal select dropdown replacing native <select> elements
 * so Android never renders harsh gray system radio dialogs.
 */
export function ObsidianSortSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  align = 'left',
  className = '',
  prefixIcon,
  triggerLabel,
  dataTestId,
}: ObsidianSortSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const activeOption = options.find((o) => o.value === value) ?? options[0];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={dataTestId}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`liquid-glass-pill rx-press-spring inline-flex items-center justify-between gap-1.5 min-h-[34px] px-3 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          {prefixIcon}
          <span className="truncate">{triggerLabel ?? activeOption?.label ?? value}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          style={{transitionTimingFunction: 'cubic-bezier(0.32, 1.18, 0.36, 1)'}}
        />
      </button>

      <PortalAnchoredMenu
        open={open}
        anchorEl={triggerRef.current}
        onClose={() => setOpen(false)}
        align={align}
        menuWidth={204}
        estimatedHeight={options.length * 40 + 16}
        role="listbox"
        ariaLabel={ariaLabel}
      >
        <div className="space-y-0.5">
          {options.map((opt, idx) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(opt.value);
                  setOpen(false);
                }}
                style={{
                  transitionDelay: open ? `${computeStaggerDelayMs(idx)}ms` : '0ms',
                }}
                className={`rx-popover-item w-full min-h-[38px] px-3 rounded-lg flex items-center justify-between gap-2 text-left text-[13px] active:scale-[0.97] ${
                  selected
                    ? 'bg-white/[0.10] text-white font-semibold'
                    : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <RxCheckIcon className="rx-icon-pop w-3.5 h-3.5 text-white shrink-0" />}
              </button>
            );
          })}
        </div>
      </PortalAnchoredMenu>
    </>
  );
}

interface ObsidianBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  ariaLabel: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxHeightClass?: string;
}

/**
 * Unified flush obsidian bottom sheet (#0E0E13, rounded top 20px, drag handle,
 * zero outer floating card border, borderless X close icon).
 */
export const ObsidianBottomSheet: React.FC<ObsidianBottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  ariaLabel,
  children,
  footer,
  maxHeightClass = 'max-h-[84dvh]',
}) => {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = window.setTimeout(() => setMounted(false), 230);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-ryu-hide="true"
      onClick={onClose}
      className={`rx-sheet-backdrop fixed inset-0 z-[140] isolate flex items-end justify-center p-0 bg-black/60 transition-opacity duration-200 ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`rx-sheet-panel ${
          visible ? 'is-open' : 'is-closed'
        } relative z-10 w-full sm:max-w-lg ${maxHeightClass} rounded-t-[28px] bg-[var(--bg-base)] border-t border-x border-[var(--rx-border)] text-[var(--rx-text)] shadow-[0_-18px_50px_rgba(0,0,0,0.55)] flex flex-col overflow-hidden`}
        style={{backgroundColor: 'var(--bg-base)'}}
      >
        {/* Drag handle */}
        <div
          className="pt-2.5 pb-1 flex justify-center shrink-0"
          style={{backgroundColor: 'var(--bg-base)'}}
        >
          <div className="w-9 h-1 rounded-full bg-[var(--rx-text-muted)]/35" aria-hidden="true" />
        </div>

        {/* Header */}
        <div
          className="px-5 pt-1.5 pb-3 border-b border-[var(--rx-border)] flex items-center justify-between gap-3 shrink-0"
          style={{backgroundColor: 'var(--bg-base)'}}
        >
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-bold text-[var(--rx-text)] truncate flex items-center gap-2">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11.5px] text-[var(--rx-text-muted)] truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 -mr-1.5 rounded-full bg-[var(--rx-surface)] border border-[var(--rx-border)] text-[var(--rx-text)] flex items-center justify-center shrink-0 active:scale-[0.94] cursor-pointer"
          >
            <RxCloseIcon className="w-4 h-4" strokeWidth={2.2} />
          </button>
        </div>

        {/* Body */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-5"
          style={{backgroundColor: 'var(--bg-base)'}}
        >
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div
            className="relative z-10 px-5 pt-3 border-t border-[var(--rx-border)] shrink-0"
            style={{
              backgroundColor: 'var(--bg-base)',
              paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)',
            }}
          >
            {footer}
          </div>
        )}
        {!footer && (
          <div
            className="shrink-0"
            style={{
              backgroundColor: 'var(--bg-base)',
              height: 'calc(env(safe-area-inset-bottom, 0px) + 20px)',
            }}
          />
        )}
      </div>
    </div>,
    document.body
  );
};
