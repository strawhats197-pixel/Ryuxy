import React, {useCallback, useEffect, useState} from 'react';
import {ArrowUp} from 'lucide-react';

interface ScrollTopPillProps {
  visible: boolean;
  onClick: () => void;
  /** Minimum fallback offset (px) from top of viewport when no sticky chrome is visible. */
  minTopPx?: number;
}

function hasOpenModal(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(
    document.querySelector('[role="dialog"], [aria-modal="true"], [data-rx-modal="true"]')
  );
}

/**
 * Measures the bottom edge of any visible fixed/sticky top chrome (status-bar shield,
 * mobile header, or sticky filter bar) so the pill always tucks cleanly right underneath
 * without overlapping headers or floating awkwardly mid-screen when headers scroll away.
 */
function computeTopAnchorPx(minTopPx: number): number {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return minTopPx;
  }
  const viewportLimit = 180;
  let maxBottom = minTopPx;

  const candidates = document.querySelectorAll<HTMLElement>(
    'header, .rx-sticky-topbar, [data-rx-sticky-bar="true"], div.sticky'
  );
  candidates.forEach((el) => {
    const style = window.getComputedStyle(el);
    if (style.position !== 'fixed' && style.position !== 'sticky') return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0 || rect.width <= 0) return;
    if (rect.top <= viewportLimit && rect.bottom > 0 && rect.bottom <= viewportLimit) {
      if (rect.bottom > maxBottom) maxBottom = rect.bottom;
    }
  });

  return Math.round(maxBottom + 10);
}

/**
 * Slim top-center frosted obsidian pill that fades/slides in after deep scrolling
 * and automatically hides whenever any modal, detail sheet, or Raphael overlay is open.
 */
export const ScrollTopPill: React.FC<ScrollTopPillProps> = ({
  visible,
  onClick,
  minTopPx = 12,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [topPx, setTopPx] = useState<number>(minTopPx + 36);

  const updatePosition = useCallback(() => {
    setTopPx(computeTopAnchorPx(minTopPx));
  }, [minTopPx]);

  useEffect(() => {
    const check = () => setModalOpen(hasOpenModal());
    check();
    if (typeof MutationObserver === 'undefined' || !document.body) return;
    const observer = new MutationObserver(check);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'aria-modal', 'data-rx-modal'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    updatePosition();
    window.addEventListener('resize', updatePosition, {passive: true});
    window.addEventListener('scroll', updatePosition, {passive: true});
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition);
    };
  }, [visible, updatePosition]);

  const shown = visible && !modalOpen;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Scroll back to top"
      aria-hidden={!shown}
      tabIndex={shown ? 0 : -1}
      style={{top: `${topPx}px`}}
      className={`fixed left-1/2 -translate-x-1/2 z-30 bg-black/75 backdrop-blur-md border border-white/12 rounded-full px-3 py-1 text-[11px] font-medium text-white/90 shadow-lg inline-flex items-center gap-1 transition-all duration-200 hover:bg-black/85 active:scale-95 ${
        shown
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 -translate-y-2 pointer-events-none'
      }`}
    >
      <ArrowUp className="w-3 h-3 shrink-0" />
      <span>Top</span>
    </button>
  );
};
