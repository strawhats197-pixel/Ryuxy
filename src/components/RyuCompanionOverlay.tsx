import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {useVault} from '../context/VaultContext';
import {computeLifetimeLevel} from '../services/appMeta';
import {RyuSpiritAvatar} from './RyuSpiritAvatar';
import {
  clampRyuSizePx,
  getContextualBaselinePose,
  getRyuStageMeta,
  isRyuRoamingEnabled,
  mapAppEventToRyuPose,
  pickAutonomousRyuAntic,
  pickNextRyuPerchCorner,
  readStoredRyuSizePx,
  resolveThrowReaction,
  RYU_DEFAULT_FLIGHT_MODE,
  RYU_FLIGHT_SPRING,
  RYU_SIZE_CHANGE_EVENT,
  RYU_SIZE_STORAGE_KEY,
  RyuEvolutionStage,
  RyuFlightMode,
  RyuPerchCorner,
  RyuSpringState2D,
  RyuSpritePose,
  stepRyuSpring2D,
} from '../services/ryuLogic';
import {prefetchAllCoreRyuSprites} from '../services/ryuSpriteEngine';

export interface RyuCompanionOverlayProps {
  enabled: boolean;
  hidden?: boolean;
  navVisible?: boolean;
  perchBottomOffsetPx?: number;
  activeTab: string;
  level: number;
  name?: string;
  flightMode?: RyuFlightMode;
  anticsEnabled?: boolean;
  isMusicPlaying?: boolean;
  onOpenSanctuary: () => void;
}

type WarpPhase = 'idle' | 'warp-out' | 'warp-gap' | 'warp-in';

const IDLE_SLEEP_MS = 18000;
const DOUBLE_TAP_WINDOW_MS = 340;

const STAGE_TAP_CYCLE: Record<RyuEvolutionStage, readonly {pose: RyuSpritePose; quip: string}[]> = {
  1: [
    {pose: 'cheeky_wink', quip: 'Hehe! ;)'},
    {pose: 'smug_proud', quip: 'Peak taste!'},
    {pose: 'shy_blush', quip: 'Aww~'},
    {pose: 'excited_sparkle', quip: 'Starlight! ✦'},
  ],
  2: [
    {pose: 'cheeky_wink', quip: 'Hehe! ;)'},
    {pose: 'smug_proud', quip: 'Nebula pride!'},
    {pose: 'excited_sparkle', quip: 'Starlight! ✦'},
    {pose: 'dj_singing', quip: 'Encore! ♪'},
    {pose: 'love_heart_eyes', quip: 'Peak!'},
    {pose: 'blue_aura_surge', quip: 'Azure Surge!'},
  ],
  3: [
    {pose: 'victory_peace', quip: 'Victory! ✦'},
    {pose: 'smug_proud', quip: 'Sovereign!'},
    {pose: 'salute_claw', quip: 'Ready!'},
    {pose: 'laughing_joy', quip: 'Haha!'},
    {pose: 'flame_breath', quip: 'Starfire!'},
    {pose: 'royal_bow', quip: 'At your service.'},
    {pose: 'overdrive_flame', quip: 'Dragon Flame!'},
  ],
};

const RIFT_SPARKS = [
  {tx: '-28px', ty: '-26px', color: '#FDE68A', delay: '0ms'},
  {tx: '30px', ty: '-22px', color: '#38BDF8', delay: '25ms'},
  {tx: '-32px', ty: '18px', color: '#7DD3FC', delay: '40ms'},
  {tx: '28px', ty: '24px', color: '#FBBF24', delay: '15ms'},
  {tx: '0px', ty: '-36px', color: '#E0F2FE', delay: '30ms'},
  {tx: '0px', ty: '34px', color: '#FCD34D', delay: '50ms'},
] as const;

function readNavHeightPx(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 72;
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue('--nav-height')
    .trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 72;
}

function getViewportBounds(sizePx: number): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  if (typeof window === 'undefined') {
    return {minX: 8, maxX: 300, minY: 64, maxY: 640};
  }
  const marginX = 12;
  const minX = marginX;
  const maxX = Math.max(minX, window.innerWidth - sizePx - marginX);
  const minY = 64;
  const maxY = Math.max(minY, window.innerHeight - sizePx - 18);
  return {minX, maxX, minY, maxY};
}

function detectBottomComposerOpen(): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  const vh = window.innerHeight || 0;
  if (vh <= 0) return false;

  // 1. Explicit chat composer marker (e.g. Community Squad Chat)
  const markedComposers = document.querySelectorAll<HTMLElement>('[data-ryu-composer="true"]');
  for (const el of markedComposers) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rect.bottom > vh * 0.5) {
      return true;
    }
  }

  // 2. Raphael AI Assistant full-page/modal chat composer
  const raphaelDialog = document.querySelector<HTMLElement>(
    '[role="dialog"][aria-label="Raphael Page"]'
  );
  if (raphaelDialog) {
    const rect = raphaelDialog.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return true;
    }
  }

  // 3. Any visible bottom-docked form composer containing a text input/textarea and submit button
  const forms = document.querySelectorAll<HTMLFormElement>('form');
  for (const form of forms) {
    const rect = form.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || rect.height > 200) continue;
    if (rect.bottom < vh - 190 || rect.top > vh) continue;
    const hasTextInput = Boolean(
      form.querySelector('input[type="text"], input:not([type]), textarea')
    );
    const hasSubmitBtn = Boolean(
      form.querySelector('button[type="submit"], button[aria-label*="Send" i]')
    );
    if (hasTextInput && hasSubmitBtn) {
      return true;
    }
  }

  return false;
}

function computeCornerPositionPx(
  corner: RyuPerchCorner,
  sizePx: number,
  navVisible: boolean,
  perchBottomOffsetPx?: number,
  hasBottomComposer = false
): {x: number; y: number} {
  if (typeof window === 'undefined') return {x: 240, y: 520};
  const isDesktop = window.innerWidth >= 1024;
  const marginX = 14;
  const composerRaisedPx = readNavHeightPx() + 64;
  const baseOffset =
    typeof perchBottomOffsetPx === 'number'
      ? perchBottomOffsetPx
      : !isDesktop && navVisible
      ? readNavHeightPx() + 44
      : 18;
  const bottomOffset = hasBottomComposer ? Math.max(baseOffset, composerRaisedPx) : baseOffset;
  const bounds = getViewportBounds(sizePx);

  if (corner === 'bottom-left') {
    return {
      x: Math.min(bounds.maxX, Math.max(bounds.minX, marginX)),
      y: Math.min(bounds.maxY, Math.max(bounds.minY, window.innerHeight - sizePx - bottomOffset)),
    };
  }
  if (corner === 'top-right') {
    return {
      x: Math.min(bounds.maxX, Math.max(bounds.minX, window.innerWidth - sizePx - marginX)),
      y: Math.min(bounds.maxY, Math.max(bounds.minY, 116)),
    };
  }
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, window.innerWidth - sizePx - marginX)),
    y: Math.min(bounds.maxY, Math.max(bounds.minY, window.innerHeight - sizePx - bottomOffset)),
  };
}

export const RyuCompanionOverlay: React.FC<RyuCompanionOverlayProps> = ({
  enabled,
  hidden = false,
  navVisible = true,
  perchBottomOffsetPx,
  activeTab,
  level: propLevel,
  flightMode = RYU_DEFAULT_FLIGHT_MODE,
  anticsEnabled = true,
  isMusicPlaying = false,
  onOpenSanctuary,
}) => {
  const {xpStats} = useVault();

  const syncedLevel = useMemo(() => {
    const liveLevel = computeLifetimeLevel(xpStats?.lifetimeXP ?? 0).level;
    return Math.max(1, Number.isFinite(propLevel) ? propLevel : 1, liveLevel);
  }, [propLevel, xpStats?.lifetimeXP]);

  const stageMeta = useMemo(() => getRyuStageMeta(syncedLevel), [syncedLevel]);

  const baselinePose = useMemo(
    () => getContextualBaselinePose(activeTab, isMusicPlaying, stageMeta.stage),
    [activeTab, isMusicPlaying, stageMeta.stage]
  );

  const roamingEnabled = isRyuRoamingEnabled(flightMode);

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );
  const [sizePx, setSizePx] = useState<number>(() => readStoredRyuSizePx());
  const [pose, setPose] = useState<RyuSpritePose>(baselinePose);
  const [quip, setQuip] = useState<string>('');
  const [facingLeft, setFacingLeft] = useState(false);
  const [pulseKey, setPulseKey] = useState(0);
  const [hopKey, setHopKey] = useState(0);
  const [perchCorner, setPerchCorner] = useState<RyuPerchCorner>('bottom-right');
  const [warpPhase, setWarpPhase] = useState<WarpPhase>('idle');
  const [riftKey, setRiftKey] = useState(0);
  const [hasBottomComposer, setHasBottomComposer] = useState<boolean>(() =>
    detectBottomComposerOpen()
  );

  const sizePxRef = useRef(sizePx);
  sizePxRef.current = sizePx;
  const navVisibleRef = useRef(navVisible);
  navVisibleRef.current = navVisible;
  const perchOffsetRef = useRef(perchBottomOffsetPx);
  perchOffsetRef.current = perchBottomOffsetPx;
  const hasBottomComposerRef = useRef(hasBottomComposer);
  hasBottomComposerRef.current = hasBottomComposer;
  const baselineRef = useRef(baselinePose);
  baselineRef.current = baselinePose;
  const roamingEnabledRef = useRef(roamingEnabled);
  roamingEnabledRef.current = roamingEnabled;
  const cornerRef = useRef<RyuPerchCorner>(perchCorner);
  cornerRef.current = perchCorner;
  const stageRef = useRef<RyuEvolutionStage>(stageMeta.stage);
  stageRef.current = stageMeta.stage;
  const warpPhaseRef = useRef<WarpPhase>(warpPhase);
  warpPhaseRef.current = warpPhase;

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const springRef = useRef<RyuSpringState2D>({
    ...computeCornerPositionPx(
      'bottom-right',
      sizePx,
      navVisible,
      perchBottomOffsetPx,
      hasBottomComposer
    ),
    vx: 0,
    vy: 0,
  });
  const targetRef = useRef<{x: number; y: number}>({
    x: springRef.current.x,
    y: springRef.current.y,
  });

  const reactionTimerRef = useRef<number | null>(null);
  const quipTimerRef = useRef<number | null>(null);
  const anticTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const returnTimerRef = useRef<number | null>(null);
  const warpTimersRef = useRef<number[]>([]);
  const springRafRef = useRef<number | null>(null);
  const throwRafRef = useRef<number | null>(null);
  const onSpringArriveRef = useRef<(() => void) | null>(null);

  const tapIndexRef = useRef(0);
  const sleepToggleRef = useRef(0);
  const lastInteractionRef = useRef<number>(Date.now());
  const isInteractingRef = useRef(false);
  const reactionPriorityRef = useRef(0);
  const lastTapTsRef = useRef(0);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
    moved: boolean;
    longPressFired: boolean;
    longPressTimer: number | null;
  } | null>(null);

  const clearTimer = (ref: React.MutableRefObject<number | null>) => {
    if (ref.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const clearWarpTimers = useCallback(() => {
    if (typeof window !== 'undefined') {
      warpTimersRef.current.forEach((id) => window.clearTimeout(id));
    }
    warpTimersRef.current = [];
  }, []);

  const applyTransformDom = useCallback((x: number, y: number) => {
    if (wrapperRef.current && roamingEnabledRef.current) {
      wrapperRef.current.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    }
  }, []);

  const stopPhysics = useCallback(() => {
    if (springRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }
    if (throwRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(throwRafRef.current);
      throwRafRef.current = null;
    }
    onSpringArriveRef.current = null;
  }, []);

  const showTimedQuip = useCallback((text?: string, ms = 2200) => {
    clearTimer(quipTimerRef);
    if (!text) {
      setQuip('');
      return;
    }
    setQuip(text);
    quipTimerRef.current = window.setTimeout(() => {
      setQuip('');
    }, ms);
  }, []);

  const triggerPoseReaction = useCallback(
    (
      nextPose: RyuSpritePose,
      options?: {
        quip?: string;
        durationMs?: number;
        priority?: number;
        bounce?: boolean;
        celebrateHop?: boolean;
      }
    ) => {
      const nextPriority = options?.priority ?? 1;
      if (nextPriority < reactionPriorityRef.current) return;

      clearTimer(reactionTimerRef);
      reactionPriorityRef.current = nextPriority;
      setPose(nextPose);
      if (options?.bounce !== false) {
        setPulseKey((k) => k + 1);
      }
      if (options?.celebrateHop) {
        setHopKey((k) => k + 1);
      }
      if (options?.quip) {
        showTimedQuip(options.quip, Math.min(options.durationMs ?? 2400, 2600));
      }

      const duration = options?.durationMs ?? 2400;
      reactionTimerRef.current = window.setTimeout(() => {
        reactionPriorityRef.current = 0;
        setPose(baselineRef.current);
      }, duration);
    },
    [showTimedQuip]
  );

  // Astral Starlight Teleport (Vanish & Reappear) across safe corner perches
  const triggerStarlightTeleport = useCallback(
    (targetCorner?: RyuPerchCorner) => {
      if (typeof window === 'undefined') return;
      if (warpPhaseRef.current !== 'idle') return;

      clearWarpTimers();
      const nextCorner = targetCorner ?? pickNextRyuPerchCorner(cornerRef.current);

      setWarpPhase('warp-out');
      setRiftKey((k) => k + 1);
      showTimedQuip('✦ Warp!', 900);

      const t1 = window.setTimeout(() => {
        setWarpPhase('warp-gap');
        setPerchCorner(nextCorner);
        cornerRef.current = nextCorner;
        const nextCoords = computeCornerPositionPx(
          nextCorner,
          sizePxRef.current,
          navVisibleRef.current,
          perchOffsetRef.current,
          hasBottomComposerRef.current
        );
        springRef.current = {x: nextCoords.x, y: nextCoords.y, vx: 0, vy: 0};
        targetRef.current = nextCoords;
        if (roamingEnabledRef.current) {
          applyTransformDom(nextCoords.x, nextCoords.y);
        }
      }, 210);

      const t2 = window.setTimeout(() => {
        setWarpPhase('warp-in');
        setRiftKey((k) => k + 1);
        const arrivalPose: RyuSpritePose =
          stageRef.current === 3
            ? 'overdrive_flame'
            : stageRef.current === 2
            ? 'excited_sparkle'
            : 'cheeky_wink';
        triggerPoseReaction(arrivalPose, {
          quip: '✦ Here!',
          durationMs: 1700,
          priority: 3,
          bounce: false,
        });
      }, 360);

      const t3 = window.setTimeout(() => {
        setWarpPhase('idle');
      }, 700);

      warpTimersRef.current = [t1, t2, t3];
    },
    [applyTransformDom, clearWarpTimers, showTimedQuip, triggerPoseReaction]
  );

  const flySpringTo = useCallback(
    (
      nextTarget: {x: number; y: number},
      opts?: {
        poseDuringFlight?: RyuSpritePose;
        onArrive?: () => void;
        faceDirection?: boolean;
      }
    ) => {
      if (throwRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(throwRafRef.current);
        throwRafRef.current = null;
      }

      const bounds = getViewportBounds(sizePxRef.current);
      const clampedTarget = {
        x: Math.min(bounds.maxX, Math.max(bounds.minX, nextTarget.x)),
        y: Math.min(bounds.maxY, Math.max(bounds.minY, nextTarget.y)),
      };
      targetRef.current = clampedTarget;
      onSpringArriveRef.current = opts?.onArrive ?? null;

      const dx = clampedTarget.x - springRef.current.x;
      const dy = clampedTarget.y - springRef.current.y;
      if (Math.hypot(dx, dy) < 2) {
        springRef.current = {x: clampedTarget.x, y: clampedTarget.y, vx: 0, vy: 0};
        applyTransformDom(clampedTarget.x, clampedTarget.y);
        opts?.onArrive?.();
        onSpringArriveRef.current = null;
        return;
      }

      if (opts?.faceDirection !== false && Math.abs(dx) > 6) {
        setFacingLeft(dx < 0);
      }
      if (opts?.poseDuringFlight) {
        setPose(opts.poseDuringFlight);
      }

      if (springRafRef.current !== null) return;

      let lastTick = performance.now();
      const step = (now: number) => {
        const dtSec = Math.min(0.033, Math.max(0.004, (now - lastTick) / 1000));
        lastTick = now;

        const {state, settled} = stepRyuSpring2D(
          springRef.current,
          targetRef.current,
          dtSec,
          RYU_FLIGHT_SPRING
        );
        springRef.current = state;
        applyTransformDom(state.x, state.y);

        if (settled) {
          springRafRef.current = null;
          const arrive = onSpringArriveRef.current;
          onSpringArriveRef.current = null;
          arrive?.();
        } else {
          springRafRef.current = requestAnimationFrame(step);
        }
      };

      springRafRef.current = requestAnimationFrame(step);
    },
    [applyTransformDom]
  );

  const returnToPerch = useCallback(() => {
    clearTimer(returnTimerRef);
    const target = computeCornerPositionPx(
      cornerRef.current,
      sizePxRef.current,
      navVisibleRef.current,
      perchOffsetRef.current,
      hasBottomComposerRef.current
    );
    const dist = Math.hypot(target.x - springRef.current.x, target.y - springRef.current.y);
    if (dist < 10) {
      setFacingLeft(false);
      springRef.current = {x: target.x, y: target.y, vx: 0, vy: 0};
      applyTransformDom(target.x, target.y);
      return;
    }
    const flightPose: RyuSpritePose =
      stageRef.current === 3
        ? 'overdrive_flame'
        : stageRef.current === 2
        ? 'blue_aura_surge'
        : 'fast_flight';
    flySpringTo(target, {
      poseDuringFlight: flightPose,
      onArrive: () => {
        setFacingLeft(false);
        setPose(baselineRef.current);
      },
    });
  }, [applyTransformDom, flySpringTo]);

  const scheduleSleepCheck = useCallback(() => {
    clearTimer(sleepTimerRef);
    if (!enabled || hidden || !anticsEnabled) return;
    sleepTimerRef.current = window.setTimeout(() => {
      if (isInteractingRef.current || reactionPriorityRef.current > 0) return;
      if (Date.now() - lastInteractionRef.current < IDLE_SLEEP_MS - 400) return;
      const nextSleep: RyuSpritePose =
        sleepToggleRef.current % 2 === 1 ? 'dreaming_food' : 'cozy_sleep';
      sleepToggleRef.current += 1;
      setPose(nextSleep);
    }, IDLE_SLEEP_MS);
  }, [anticsEnabled, enabled, hidden]);

  // Listen for live size updates from RyuSanctuaryView or localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSizeEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{sizePx?: number}>).detail;
      const next =
        typeof detail?.sizePx === 'number'
          ? clampRyuSizePx(detail.sizePx)
          : readStoredRyuSizePx();
      setSizePx(next);
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === RYU_SIZE_STORAGE_KEY) {
        setSizePx(readStoredRyuSizePx());
      }
    };
    window.addEventListener(RYU_SIZE_CHANGE_EVENT, onSizeEvent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(RYU_SIZE_CHANGE_EVENT, onSizeEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Automatically detect when a bottom chat composer bar (Squad Chat, Raphael AI) is mounted
  useEffect(() => {
    if (!enabled || hidden || typeof document === 'undefined' || typeof window === 'undefined') {
      setHasBottomComposer(false);
      return;
    }
    let rafId: number | null = null;
    const scheduleScan = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const next = detectBottomComposerOpen();
        setHasBottomComposer((prev) => (prev === next ? prev : next));
      });
    };

    scheduleScan();

    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-ryu-composer', 'role', 'aria-label'],
    });
    window.addEventListener('resize', scheduleScan, {passive: true});
    window.addEventListener('focusin', scheduleScan, {passive: true});

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', scheduleScan);
      window.removeEventListener('focusin', scheduleScan);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [activeTab, enabled, hidden]);

  // Sync roaming vs anchored Corner Perch mode cleanly
  useEffect(() => {
    if (!enabled || hidden) return;
    const perch = computeCornerPositionPx(
      cornerRef.current,
      sizePx,
      navVisible,
      perchBottomOffsetPx,
      hasBottomComposer
    );
    if (!roamingEnabled) {
      stopPhysics();
      clearTimer(returnTimerRef);
      setFacingLeft(false);
      springRef.current = {x: perch.x, y: perch.y, vx: 0, vy: 0};
      targetRef.current = perch;
      if (wrapperRef.current) {
        wrapperRef.current.style.transform = '';
      }
      return;
    }
    if (!isInteractingRef.current) {
      applyTransformDom(springRef.current.x, springRef.current.y);
      flySpringTo(perch, {faceDirection: false});
    }
  }, [
    applyTransformDom,
    enabled,
    flySpringTo,
    hasBottomComposer,
    hidden,
    navVisible,
    perchBottomOffsetPx,
    roamingEnabled,
    sizePx,
    stopPhysics,
  ]);

  // Pre-warm all sprites of the active stage once on idle
  useEffect(() => {
    if (!enabled) return;
    prefetchAllCoreRyuSprites(stageMeta.stage);
  }, [enabled, stageMeta.stage]);

  // Sync baseline pose when active tab, stage, or music playback changes
  useEffect(() => {
    if (reactionPriorityRef.current === 0 && !isInteractingRef.current) {
      setPose(baselinePose);
      setPulseKey((k) => k + 1);
    }
  }, [baselinePose]);

  // Keep perch aligned & clamped on viewport resize
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      setIsDesktop(window.innerWidth >= 1024);
      if (isInteractingRef.current) return;
      stopPhysics();
      const target = computeCornerPositionPx(
        cornerRef.current,
        sizePxRef.current,
        navVisibleRef.current,
        perchOffsetRef.current,
        hasBottomComposerRef.current
      );
      springRef.current = {x: target.x, y: target.y, vx: 0, vy: 0};
      targetRef.current = target;
      if (roamingEnabledRef.current) {
        applyTransformDom(target.x, target.y);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [applyTransformDom, stopPhysics]);

  // Wake Ryu from cozy nap on user scroll/touch
  useEffect(() => {
    if (!enabled || hidden || typeof window === 'undefined') return;
    const onWake = () => {
      lastInteractionRef.current = Date.now();
      scheduleSleepCheck();
      setPose((curr) =>
        curr === 'cozy_sleep' || curr === 'dreaming_food' || curr === 'dj_sleep'
          ? baselineRef.current
          : curr
      );
    };
    window.addEventListener('scroll', onWake, {passive: true});
    window.addEventListener('pointerdown', onWake, {passive: true});
    return () => {
      window.removeEventListener('scroll', onWake);
      window.removeEventListener('pointerdown', onWake);
    };
  }, [enabled, hidden, scheduleSleepCheck]);

  // App context event listeners (XP, Level Up, Ratings, Music, Manga, Search, Raphael)
  useEffect(() => {
    if (!enabled || hidden || typeof window === 'undefined') return;

    const handleContextualEvent = (eventName: string, ev: Event) => {
      const detail = (ev as CustomEvent<Record<string, unknown>>).detail;
      const reaction = mapAppEventToRyuPose(eventName, detail, stageMeta.stage);
      if (!reaction) {
        if (eventName === 'ryuxy:music-state' && detail && !detail.isPlaying) {
          setPose((curr) =>
            curr === 'music_headphones' || curr === 'dj_singing' || curr === 'dj_note_orb'
              ? baselineRef.current
              : curr
          );
        }
        return;
      }
      lastInteractionRef.current = Date.now();
      scheduleSleepCheck();
      triggerPoseReaction(reaction.pose, {
        quip: reaction.quip,
        durationMs: reaction.durationMs,
        priority: reaction.priority,
        celebrateHop: reaction.celebrateHop,
      });
    };

    const events = [
      'ryuxy:xp-earned',
      'ryuxy:level-up',
      'ryuxy:raphael-summon',
      'ryuxy:media-rated',
      'ryuxy:music-state',
      'ryuxy:manga-reading',
      'ryuxy:search-active',
    ];

    const listeners = events.map((eventName) => {
      const fn = (ev: Event) => handleContextualEvent(eventName, ev);
      window.addEventListener(eventName, fn);
      return {eventName, fn};
    });

    return () => {
      listeners.forEach(({eventName, fn}) => window.removeEventListener(eventName, fn));
    };
  }, [enabled, hidden, scheduleSleepCheck, stageMeta.stage, triggerPoseReaction]);

  // Autonomous antics + occasional Astral Starlight Teleport during idle moments
  useEffect(() => {
    clearTimer(anticTimerRef);
    if (!enabled || hidden || !anticsEnabled || typeof window === 'undefined') {
      return;
    }

    scheduleSleepCheck();

    const queueNext = () => {
      const delay = 7500 + Math.round(Math.random() * 4500);
      anticTimerRef.current = window.setTimeout(() => {
        if (
          !isInteractingRef.current &&
          reactionPriorityRef.current === 0 &&
          warpPhaseRef.current === 'idle' &&
          Date.now() - lastInteractionRef.current < IDLE_SLEEP_MS - 1000
        ) {
          const antic = pickAutonomousRyuAntic({
            flightMode: roamingEnabled ? 'roam' : 'perch',
            activeTab,
            isMusicPlaying,
            stage: stageMeta.stage,
          });
          if (!roamingEnabled && antic.shouldTeleport) {
            triggerStarlightTeleport();
          } else {
            triggerPoseReaction(antic.pose, {
              durationMs: 2800,
              priority: 1,
            });
          }
        }
        queueNext();
      }, delay);
    };

    queueNext();
    return () => {
      clearTimer(anticTimerRef);
      clearTimer(sleepTimerRef);
    };
  }, [
    activeTab,
    anticsEnabled,
    enabled,
    hidden,
    isMusicPlaying,
    roamingEnabled,
    scheduleSleepCheck,
    stageMeta.stage,
    triggerPoseReaction,
    triggerStarlightTeleport,
  ]);

  useEffect(() => {
    return () => {
      if (dragRef.current?.longPressTimer != null) {
        window.clearTimeout(dragRef.current.longPressTimer);
      }
      dragRef.current = null;
      clearTimer(reactionTimerRef);
      clearTimer(quipTimerRef);
      clearTimer(anticTimerRef);
      clearTimer(sleepTimerRef);
      clearTimer(returnTimerRef);
      clearWarpTimers();
      stopPhysics();
    };
  }, [clearWarpTimers, stopPhysics]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    stopPhysics();
    clearTimer(returnTimerRef);
    isInteractingRef.current = true;
    lastInteractionRef.current = Date.now();
    scheduleSleepCheck();

    const longPressTimer = window.setTimeout(() => {
      if (dragRef.current && !dragRef.current.moved) {
        dragRef.current.longPressFired = true;
        isInteractingRef.current = false;
        onOpenSanctuary();
      }
    }, 480);

    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: springRef.current.x,
      originY: springRef.current.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: performance.now(),
      vx: 0,
      vy: 0,
      moved: false,
      longPressFired: false,
      longPressTimer,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (!roamingEnabledRef.current) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 8) {
      drag.moved = true;
      window.clearTimeout(drag.longPressTimer ?? undefined);
      setPose(stageRef.current === 3 ? 'alert_gaze' : 'shocked_exclaim');
      setQuip('Wheee!!');
    }

    if (!drag.moved) return;

    const now = performance.now();
    const dt = Math.max(8, now - drag.lastTime);
    const stepDx = e.clientX - drag.lastX;
    const stepDy = e.clientY - drag.lastY;
    drag.vx = (stepDx / dt) * 1000;
    drag.vy = (stepDy / dt) * 1000;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastTime = now;

    if (Math.abs(stepDx) > 1.5) {
      setFacingLeft(stepDx < 0);
    }

    const bounds = getViewportBounds(sizePxRef.current);
    const nextX = Math.min(bounds.maxX, Math.max(bounds.minX, drag.originX + dx));
    const nextY = Math.min(bounds.maxY, Math.max(bounds.minY, drag.originY + dy));
    springRef.current = {x: nextX, y: nextY, vx: 0, vy: 0};
    targetRef.current = {x: nextX, y: nextY};
    applyTransformDom(nextX, nextY);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    window.clearTimeout(drag.longPressTimer ?? undefined);
    dragRef.current = null;
    isInteractingRef.current = false;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (drag.moved && roamingEnabledRef.current) {
      returnToPerch();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    window.clearTimeout(drag.longPressTimer ?? undefined);
    dragRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (drag.longPressFired) {
      isInteractingRef.current = false;
      return;
    }

    if (!drag.moved) {
      isInteractingRef.current = false;
      const now = Date.now();
      if (now - lastTapTsRef.current < DOUBLE_TAP_WINDOW_MS) {
        lastTapTsRef.current = 0;
        triggerStarlightTeleport();
        return;
      }
      lastTapTsRef.current = now;
      const cycle = STAGE_TAP_CYCLE[stageRef.current] ?? STAGE_TAP_CYCLE[1];
      const item = cycle[tapIndexRef.current % cycle.length];
      tapIndexRef.current += 1;
      triggerPoseReaction(item.pose, {
        quip: item.quip,
        durationMs: 5000,
        priority: 3,
      });
      return;
    }

    // Momentum throw + spring return glide to current corner perch (when Free Drag & Glide is ON)
    let vx = drag.vx;
    let vy = drag.vy;
    const speed = Math.hypot(vx, vy);
    const bounds = getViewportBounds(sizePxRef.current);
    let currX = springRef.current.x;
    let currY = springRef.current.y;
    let lastTick = performance.now();

    if (speed < 180) {
      isInteractingRef.current = false;
      triggerPoseReaction('curious_tilt', {
        quip: 'Gliding home!',
        durationMs: 1400,
        priority: 3,
      });
      returnTimerRef.current = window.setTimeout(() => returnToPerch(), 700);
      return;
    }

    const stepThrow = (now: number) => {
      const dtSec = Math.min(0.032, Math.max(0.004, (now - lastTick) / 1000));
      lastTick = now;

      currX += vx * dtSec;
      currY += vy * dtSec;
      vx *= 0.92;
      vy *= 0.92;

      if (currX <= bounds.minX) {
        currX = bounds.minX;
        vx = Math.abs(vx) * 0.65;
        setFacingLeft(false);
      } else if (currX >= bounds.maxX) {
        currX = bounds.maxX;
        vx = -Math.abs(vx) * 0.65;
        setFacingLeft(true);
      }
      if (currY <= bounds.minY) {
        currY = bounds.minY;
        vy = Math.abs(vy) * 0.65;
      } else if (currY >= bounds.maxY) {
        currY = bounds.maxY;
        vy = -Math.abs(vy) * 0.65;
      }

      springRef.current = {x: currX, y: currY, vx, vy};
      applyTransformDom(currX, currY);

      if (Math.hypot(vx, vy) > 45) {
        throwRafRef.current = requestAnimationFrame(stepThrow);
      } else {
        throwRafRef.current = null;
        isInteractingRef.current = false;
        const landing = resolveThrowReaction(speed);
        triggerPoseReaction(landing.pose, {
          quip: landing.quip,
          durationMs: 1500,
          priority: 4,
        });
        returnTimerRef.current = window.setTimeout(() => {
          returnToPerch();
        }, 1150);
      }
    };

    throwRafRef.current = requestAnimationFrame(stepThrow);
  };

  if (!enabled || hidden || typeof document === 'undefined') return null;

  const anchoredBottomCss = hasBottomComposer
    ? 'calc(var(--nav-height, 72px) + 64px)'
    : typeof perchBottomOffsetPx === 'number'
    ? `${perchBottomOffsetPx}px`
    : !isDesktop && navVisible
    ? 'calc(var(--nav-height, 72px) + 44px)'
    : '18px';

  const cornerAnchorStyle: React.CSSProperties =
    perchCorner === 'bottom-left'
      ? {
          width: sizePx,
          height: sizePx,
          left: '14px',
          bottom: anchoredBottomCss,
          transition: 'bottom 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }
      : perchCorner === 'top-right'
      ? {
          width: sizePx,
          height: sizePx,
          right: '12px',
          top: '116px',
        }
      : {
          width: sizePx,
          height: sizePx,
          right: '14px',
          bottom: anchoredBottomCss,
          transition: 'bottom 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        };

  const bubbleAlignClass =
    roamingEnabled
      ? 'left-1/2 -translate-x-1/2 -top-7'
      : perchCorner === 'top-right'
      ? 'right-0 -bottom-6'
      : perchCorner === 'bottom-left'
      ? 'left-0 -top-7'
      : 'right-0 -top-7';

  const warpClass =
    warpPhase === 'warp-out'
      ? 'rx-ryu-warp-out'
      : warpPhase === 'warp-in'
      ? 'rx-ryu-warp-in'
      : warpPhase === 'warp-gap'
      ? 'opacity-0 scale-0 pointer-events-none'
      : '';

  return createPortal(
    <div
      data-testid="ryu-companion-overlay"
      data-ryu-mode={roamingEnabled ? 'roam' : 'perch'}
      data-ryu-corner={perchCorner}
      data-ryu-warp={warpPhase}
      data-ryu-pose={pose}
      data-ryu-size={sizePx}
      data-ryu-stage={stageMeta.stage}
      data-ryu-nav-visible={String(navVisible)}
      data-ryu-composer-raised={String(hasBottomComposer)}
      className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden"
    >
      <div
        ref={wrapperRef}
        className={roamingEnabled ? 'absolute top-0 left-0 will-change-transform' : 'absolute will-change-transform'}
        style={
          roamingEnabled
            ? {
                width: sizePx,
                height: sizePx,
                transform: `translate3d(${Math.round(springRef.current.x)}px, ${Math.round(
                  springRef.current.y
                )}px, 0)`,
              }
            : cornerAnchorStyle
        }
      >
        {quip && warpPhase !== 'warp-gap' && (
          <div
            data-testid="ryu-speech-bubble"
            className={`pointer-events-none absolute whitespace-nowrap px-2.5 py-0.5 rounded-full bg-[#090D18]/95 border border-white/20 text-[10px] font-bold text-white shadow-lg ${bubbleAlignClass}`}
          >
            {quip}
          </div>
        )}

        {/* Astral Starlight Rift Ring + 4-Point Sparks during Warp-Out & Warp-In */}
        {(warpPhase === 'warp-out' || warpPhase === 'warp-in') && (
          <div
            key={`rift-${riftKey}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
          >
            <span className="rx-ryu-rift-ring absolute w-[88%] h-[88%] rounded-full border-2 border-amber-300/80 shadow-[0_0_16px_rgba(56,189,248,0.65)]" />
            {RIFT_SPARKS.map((sp, i) => (
              <span
                key={i}
                className="rx-ryu-rift-spark absolute text-[12px] leading-none font-bold"
                style={
                  {
                    color: sp.color,
                    animationDelay: sp.delay,
                    '--rx-sx': sp.tx,
                    '--rx-sy': sp.ty,
                  } as React.CSSProperties
                }
              >
                ✦
              </span>
            ))}
          </div>
        )}

        <div
          key={`hop-${hopKey}`}
          className={`w-full h-full ${hopKey > 0 ? 'rx-ryu-celebrate-hop' : ''}`}
        >
          <div className={`w-full h-full ${warpClass}`}>
            <button
              type="button"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              aria-label="Interact with Ryu Companion (tap for reaction, double-tap to Starlight Teleport, hold for Sanctuary)"
              className={`pointer-events-auto relative w-full h-full flex items-center justify-center touch-none select-none focus:outline-none ${
                roamingEnabled ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
              }`}
              style={{WebkitTapHighlightColor: 'transparent'}}
            >
              <RyuSpiritAvatar
                pose={pose}
                stage={stageMeta.stage}
                size={sizePx}
                facingLeft={roamingEnabled ? facingLeft : perchCorner === 'bottom-left'}
                pulseKey={pulseKey}
                showParticles
              />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
