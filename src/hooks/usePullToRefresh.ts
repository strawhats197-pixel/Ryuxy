import type React from 'react';
import {useCallback, useRef, useState} from 'react';

export const PULL_TO_REFRESH_THRESHOLD_PX = 68;
export const PULL_TO_REFRESH_MAX_OFFSET_PX = 96;

/**
 * Pure check for whether a touch gesture at the top of the page should drive pull-to-refresh.
 * Returns false if scrolled away from top, dragging up, or moving mostly horizontally.
 */
export function shouldEngagePullToRefresh(params: {
  startScrollY: number;
  currentScrollY: number;
  dx: number;
  dy: number;
}): boolean {
  if (params.startScrollY > 2 || params.currentScrollY > 2) return false;
  if (params.dy <= 0) return false;
  return Math.abs(params.dy) > Math.abs(params.dx) * 1.15;
}

/**
 * Converts raw downward pull pixels into a softly damped visual indicator offset.
 */
export function computePullOffset(dy: number, maxOffset = PULL_TO_REFRESH_MAX_OFFSET_PX): number {
  if (!Number.isFinite(dy) || dy <= 0) return 0;
  return Math.min(maxOffset, Math.round(dy * 0.58));
}

export interface UsePullToRefreshResult {
  pullOffset: number;
  isPulling: boolean;
  isReady: boolean;
  isRefreshing: boolean;
  handlers: {
    onTouchStart: React.TouchEventHandler<HTMLElement>;
    onTouchMove: React.TouchEventHandler<HTMLElement>;
    onTouchEnd: React.TouchEventHandler<HTMLElement>;
    onTouchCancel: React.TouchEventHandler<HTMLElement>;
  };
}

/**
 * Lightweight top-of-page touch pull-to-refresh hook that yields to horizontal carousels
 * and normal vertical scrolling whenever window.scrollY > 2.
 */
export function usePullToRefresh(
  onRefresh: () => Promise<unknown> | void,
  thresholdPx: number = PULL_TO_REFRESH_THRESHOLD_PX
): UsePullToRefreshResult {
  const [pullOffset, setPullOffset] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const startRef = useRef<{
    x: number;
    y: number;
    scrollY: number;
    locked: 'pull' | 'ignore' | null;
    rawDy: number;
  } | null>(null);
  const refreshingRef = useRef(false);

  const getScrollY = () => (typeof window !== 'undefined' ? window.scrollY || 0 : 0);

  const resetGesture = useCallback(() => {
    startRef.current = null;
    setIsPulling(false);
    setPullOffset(0);
  }, []);

  const onTouchStart = useCallback<React.TouchEventHandler<HTMLElement>>((e) => {
    if (refreshingRef.current) return;
    const t = e.touches[0];
    if (!t) return;
    const scrollY = getScrollY();
    if (scrollY > 2) {
      startRef.current = null;
      return;
    }
    startRef.current = {
      x: t.clientX,
      y: t.clientY,
      scrollY,
      locked: null,
      rawDy: 0,
    };
  }, []);

  const onTouchMove = useCallback<React.TouchEventHandler<HTMLElement>>((e) => {
    const start = startRef.current;
    const t = e.touches[0];
    if (!start || !t || refreshingRef.current) return;

    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const currentScrollY = getScrollY();

    if (start.locked === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (
        shouldEngagePullToRefresh({
          startScrollY: start.scrollY,
          currentScrollY,
          dx,
          dy,
        })
      ) {
        start.locked = 'pull';
      } else {
        start.locked = 'ignore';
        return;
      }
    }

    if (start.locked === 'ignore') return;

    if (currentScrollY > 2 || dy <= 0) {
      start.rawDy = 0;
      setIsPulling(false);
      setPullOffset(0);
      return;
    }

    start.rawDy = dy;
    setIsPulling(true);
    setPullOffset(computePullOffset(dy));
  }, []);

  const onTouchEnd = useCallback<React.TouchEventHandler<HTMLElement>>(() => {
    const start = startRef.current;
    const shouldRefresh =
      Boolean(start) &&
      start?.locked === 'pull' &&
      start.rawDy >= thresholdPx &&
      !refreshingRef.current;

    resetGesture();

    if (!shouldRefresh) return;
    refreshingRef.current = true;
    setIsRefreshing(true);

    const minDelay = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 420);
    });

    Promise.allSettled([Promise.resolve(onRefresh()), minDelay]).finally(() => {
      refreshingRef.current = false;
      setIsRefreshing(false);
    });
  }, [onRefresh, resetGesture, thresholdPx]);

  const onTouchCancel = useCallback<React.TouchEventHandler<HTMLElement>>(() => {
    resetGesture();
  }, [resetGesture]);

  const isReady = pullOffset >= computePullOffset(thresholdPx);

  return {
    pullOffset,
    isPulling,
    isReady,
    isRefreshing,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
    },
  };
}
