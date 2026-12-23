import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, ChevronDown, X} from 'lucide-react';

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
    if (!open || !anchorEl) {
      setPos(null);
      return;
    }
    recalc();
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

  if (!open || !anchorEl || typeof document === 'undefined' || !pos) return null;

  return createPortal(
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-[9998] bg-black/25"
      />
      <div
        ref={menuRef}
        role={role}
        aria-label={ariaLabel}
        data-ryu-hide="true"
        style={{
          top: `${pos.top}px`,
          left: `${pos.left}px`,
          width: `${pos.minWidth}px`,
          maxHeight: `${pos.maxHeight}px`,
          transformOrigin: `${align === 'right' ? 'right' : 'left'} ${pos.openUpward ? 'bottom' : 'top'}`,
        }}
        className="fixed z-[9999] rounded-xl bg-[#14141B] border border-white/[0.12] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-y-auto overscroll-contain"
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
}: ObsidianSortSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const activeOption = options.find((o) => o.value === value) ?? options[0];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`inline-flex items-center justify-between gap-1.5 min-h-[34px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.10] text-xs font-medium text-zinc-100 whitespace-nowrap transition-colors shrink-0 ${className}`}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          {prefixIcon}
          <span className="truncate">{activeOption?.label ?? value}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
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
          {options.map((opt) => {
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
                className={`w-full min-h-[38px] px-3 rounded-lg flex items-center justify-between gap-2 text-left text-[13px] transition-colors ${
                  selected
                    ? 'bg-white/[0.10] text-white font-semibold'
                    : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {selected && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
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

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-ryu-hide="true"
      onClick={onClose}
      className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-[2px] flex items-end justify-center p-0"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-lg ${maxHeightClass} rounded-t-[20px] bg-[#0E0E13] text-white flex flex-col overflow-hidden shadow-[0_-18px_50px_rgba(0,0,0,0.85)]`}
      >
        {/* Drag handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-9 h-1 rounded-full bg-white/[0.16]" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="px-5 pt-1.5 pb-3 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-bold text-white truncate flex items-center gap-2">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11.5px] text-zinc-400 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 -mr-1.5 rounded-full hover:bg-white/[0.08] active:bg-white/[0.12] flex items-center justify-center text-zinc-300 hover:text-white transition-colors shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-5">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="px-5 pt-3 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))] border-t border-white/[0.08] bg-[#0E0E13] shrink-0">
            {footer}
          </div>
        )}
        {!footer && <div className="h-[env(safe-area-inset-bottom,0px)] shrink-0" />}
      </div>
    </div>,
    document.body
  );
};
