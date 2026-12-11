import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {LuxuryFrameKey} from './AstralRankBadge';
import {RyuSpiritAvatar} from './RyuSpiritAvatar';
import {
  getRyuStageMeta,
  mapAppEventToRyuPose,
  pickAutonomousRyuAntic,
  resolveRyuAuraColors,
  resolveThrowReaction,
  RyuAuraTheme,
  RyuFlightMode,
  RyuPose,
} from '../services/ryuLogic';

export interface RyuCompanionOverlayProps {
  enabled: boolean;
  hidden?: boolean;
  activeTab: string;
  level: number;
  rank: string;
  activeCoatKey?: LuxuryFrameKey | null;
  name?: string;
  flightMode?: RyuFlightMode;
  anticsEnabled?: boolean;
  auraTheme?: RyuAuraTheme;
  isMusicPlaying?: boolean;
  onOpenSanctuary: () => void;
}

const RYU_SIZE = 68;
const TAP_CYCLE_POSES: readonly {pose: RyuPose; quip: string}[] = [
  {pose: 'flame_breath', quip: 'Rawr! ★'},
  {pose: 'wink_finger_guns', quip: 'Gotcha!'},
  {pose: 'barrel_roll', quip: 'Wheee!'},
  {pose: 'celebrate_stars', quip: 'So shiny!'},
  {pose: 'love_heart_eyes', quip: 'Love ya!'},
];

function computePerchPosition(): {x: number; y: number} {
  if (typeof window === 'undefined') return {x: 240, y: 520};
  const isDesktop = window.innerWidth >= 1024;
  const x = Math.max(12, window.innerWidth - RYU_SIZE - (isDesktop ? 24 : 14));
  const y = Math.max(
    84,
    window.innerHeight - RYU_SIZE - (isDesktop ? 24 : 102)
  );
  return {x, y};
}

export const RyuCompanionOverlay: React.FC<RyuCompanionOverlayProps> = ({
  enabled,
  hidden = false,
  activeTab,
  level,
  rank,
  activeCoatKey,
  flightMode = 'roam',
  anticsEnabled = true,
  auraTheme = 'rank',
  isMusicPlaying = false,
  onOpenSanctuary,
}) => {
  const stageMeta = useMemo(() => getRyuStageMeta(level), [level]);
  const palette = useMemo(
    () => resolveRyuAuraColors(auraTheme, activeCoatKey, rank),
    [auraTheme, activeCoatKey, rank]
  );

  const [pos, setPos] = useState<{x: number; y: number}>(() => computePerchPosition());
  const [pose, setPose] = useState<RyuPose>('idle_happy');
  const [quip, setQuip] = useState<string>('');
  const [facingLeft, setFacingLeft] = useState(false);
  const [isTransitioningFlight, setIsTransitioningFlight] = useState(false);

  const posRef = useRef(pos);
  posRef.current = pos;

  const reactionTimerRef = useRef<number | null>(null);
  const quipTimerRef = useRef<number | null>(null);
  const anticTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const physicsRafRef = useRef<number | null>(null);
  const tapIndexRef = useRef(0);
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

  const stopPhysics = useCallback(() => {
    if (physicsRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(physicsRafRef.current);
      physicsRafRef.current = null;
    }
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
      nextPose: RyuPose,
      options?: {quip?: string; durationMs?: number; priority?: number}
    ) => {
      const nextPriority = options?.priority ?? 1;
      if (nextPriority < reactionPriorityRef.current) return;

      clearTimer(reactionTimerRef);
      reactionPriorityRef.current = nextPriority;
      setPose(nextPose);
      if (options?.quip) {
        showTimedQuip(options.quip, Math.min(options.durationMs ?? 2400, 2600));
      }

      const duration = options?.durationMs ?? 2400;
      reactionTimerRef.current = window.setTimeout(() => {
        reactionPriorityRef.current = 0;
        setPose(isMusicPlaying ? 'music_headphones' : 'idle_happy');
      }, duration);
    },
    [isMusicPlaying, showTimedQuip]
  );

  const returnToPerch = useCallback(() => {
    const target = computePerchPosition();
    const dx = target.x - posRef.current.x;
    setFacingLeft(dx < -8);
    setIsTransitioningFlight(true);
    setPose('fast_flight');
    setPos(target);
    window.setTimeout(() => {
      setIsTransitioningFlight(false);
      setFacingLeft(false);
      setPose((curr) => (curr === 'fast_flight' ? (isMusicPlaying ? 'music_headphones' : 'idle_happy') : curr));
    }, 680);
  }, [isMusicPlaying]);

  const scheduleSleepCheck = useCallback(() => {
    clearTimer(sleepTimerRef);
    if (!enabled || hidden || !anticsEnabled) return;
    sleepTimerRef.current = window.setTimeout(() => {
      if (isInteractingRef.current || reactionPriorityRef.current > 0) return;
      if (Date.now() - lastInteractionRef.current < 19500) return;
      setPose('yawn_stretch');
      window.setTimeout(() => {
        if (!isInteractingRef.current && reactionPriorityRef.current === 0) {
          setPose('cozy_sleep');
        }
      }, 1700);
    }, 20000);
  }, [anticsEnabled, enabled, hidden]);

  // Keep perch aligned on viewport resize
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      if (isInteractingRef.current) return;
      setIsTransitioningFlight(false);
      setPos(computePerchPosition());
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // App context event listeners
  useEffect(() => {
    if (!enabled || hidden || typeof window === 'undefined') return;

    const handleContextualEvent = (eventName: string, ev: Event) => {
      const detail = (ev as CustomEvent<Record<string, unknown>>).detail;
      const reaction = mapAppEventToRyuPose(eventName, detail);
      if (!reaction) {
        if (eventName === 'ryuxy:music-state' && detail && !detail.isPlaying) {
          setPose((curr) => (curr === 'music_headphones' ? 'idle_happy' : curr));
        }
        return;
      }
      lastInteractionRef.current = Date.now();
      scheduleSleepCheck();
      triggerPoseReaction(reaction.pose, {
        quip: reaction.quip,
        durationMs: reaction.durationMs,
        priority: reaction.priority,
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
      listeners.forEach(({eventName, fn}) =>
        window.removeEventListener(eventName, fn)
      );
    };
  }, [enabled, hidden, scheduleSleepCheck, triggerPoseReaction]);

  // Autonomous antics scheduler every 7.5–11.5s
  useEffect(() => {
    clearTimer(anticTimerRef);
    if (!enabled || hidden || !anticsEnabled || typeof window === 'undefined') {
      return;
    }

    scheduleSleepCheck();

    const queueNext = () => {
      const delay = 7500 + Math.round(Math.random() * 4000);
      anticTimerRef.current = window.setTimeout(() => {
        if (!isInteractingRef.current && reactionPriorityRef.current === 0) {
          const antic = pickAutonomousRyuAntic({
            flightMode,
            activeTab,
            isMusicPlaying,
          });
          if (antic.shouldRoam && typeof window !== 'undefined') {
            const minX = 16;
            const maxX = Math.max(minX + 20, window.innerWidth - RYU_SIZE - 16);
            const minY = 86;
            const maxY = Math.max(minY + 40, window.innerHeight - RYU_SIZE - 118);
            const targetX = Math.round(minX + Math.random() * (maxX - minX));
            const targetY = Math.round(minY + Math.random() * (maxY - minY));
            setFacingLeft(targetX < posRef.current.x);
            setIsTransitioningFlight(true);
            setPose('fast_flight');
            setPos({x: targetX, y: targetY});

            window.setTimeout(() => {
              setIsTransitioningFlight(false);
              setPose('ledge_peek');
            }, 680);

            window.setTimeout(() => {
              if (!isInteractingRef.current) {
                returnToPerch();
              }
            }, 3900);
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
    flightMode,
    hidden,
    isMusicPlaying,
    returnToPerch,
    scheduleSleepCheck,
    triggerPoseReaction,
  ]);

  useEffect(() => {
    return () => {
      clearTimer(reactionTimerRef);
      clearTimer(quipTimerRef);
      clearTimer(anticTimerRef);
      clearTimer(sleepTimerRef);
      stopPhysics();
    };
  }, [stopPhysics]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    stopPhysics();
    setIsTransitioningFlight(false);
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
      originX: posRef.current.x,
      originY: posRef.current.y,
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

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > 8) {
      drag.moved = true;
      window.clearTimeout(drag.longPressTimer ?? undefined);
      setPose('panic_flail');
      setQuip('Eek!!');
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

    const minX = 6;
    const maxX = Math.max(20, window.innerWidth - RYU_SIZE - 6);
    const minY = 64;
    const maxY = Math.max(80, window.innerHeight - RYU_SIZE - 16);

    setPos({
      x: Math.min(maxX, Math.max(minX, drag.originX + dx)),
      y: Math.min(maxY, Math.max(minY, drag.originY + dy)),
    });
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
      if (now - lastTapTsRef.current < 320) {
        lastTapTsRef.current = 0;
        onOpenSanctuary();
        return;
      }
      lastTapTsRef.current = now;
      const item = TAP_CYCLE_POSES[tapIndexRef.current % TAP_CYCLE_POSES.length];
      tapIndexRef.current += 1;
      triggerPoseReaction(item.pose, {
        quip: item.quip,
        durationMs: 2200,
        priority: 3,
      });
      return;
    }

    // Momentum throw loop
    let vx = drag.vx;
    let vy = drag.vy;
    const speed = Math.hypot(vx, vy);
    const minX = 10;
    const maxX = Math.max(20, window.innerWidth - RYU_SIZE - 10);
    const minY = 72;
    const maxY = Math.max(90, window.innerHeight - RYU_SIZE - 24);
    let currX = posRef.current.x;
    let currY = posRef.current.y;
    let lastTick = performance.now();

    if (speed < 180) {
      isInteractingRef.current = false;
      triggerPoseReaction('curious_tilt', {
        quip: 'Back home!',
        durationMs: 1400,
        priority: 3,
      });
      window.setTimeout(() => returnToPerch(), 700);
      return;
    }

    const stepThrow = (now: number) => {
      const dtSec = Math.min(0.032, Math.max(0.004, (now - lastTick) / 1000));
      lastTick = now;

      currX += vx * dtSec;
      currY += vy * dtSec;
      vx *= 0.92;
      vy *= 0.92;

      if (currX <= minX) {
        currX = minX;
        vx = Math.abs(vx) * 0.65;
      } else if (currX >= maxX) {
        currX = maxX;
        vx = -Math.abs(vx) * 0.65;
      }
      if (currY <= minY) {
        currY = minY;
        vy = Math.abs(vy) * 0.65;
      } else if (currY >= maxY) {
        currY = maxY;
        vy = -Math.abs(vy) * 0.65;
      }

      setPos({x: currX, y: currY});

      if (Math.hypot(vx, vy) > 45) {
        physicsRafRef.current = requestAnimationFrame(stepThrow);
      } else {
        physicsRafRef.current = null;
        isInteractingRef.current = false;
        const landing = resolveThrowReaction(speed);
        triggerPoseReaction(landing.pose, {
          quip: landing.quip,
          durationMs: 1500,
          priority: 4,
        });
        window.setTimeout(() => {
          returnToPerch();
        }, 1250);
      }
    };

    physicsRafRef.current = requestAnimationFrame(stepThrow);
  };

  if (!enabled || hidden) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[45] overflow-hidden"
    >
      <div
        className="absolute top-0 left-0 will-change-transform"
        style={{
          width: RYU_SIZE,
          height: RYU_SIZE,
          transform: `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)`,
          transition: isTransitioningFlight
            ? 'transform 660ms cubic-bezier(0.22, 1, 0.36, 1)'
            : 'none',
        }}
      >
        {quip && (
          <div
            className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full bg-[#090D18]/95 border border-white/20 text-[10px] font-bold text-white shadow-lg"
          >
            {quip}
          </div>
        )}

        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-label="Interact with Ryu Companion (drag to toss, double-tap for Sanctuary)"
          className="pointer-events-auto relative w-full h-full flex items-center justify-center touch-none select-none focus:outline-none cursor-grab active:cursor-grabbing"
          style={{WebkitTapHighlightColor: 'transparent'}}
        >
          <RyuSpiritAvatar
            pose={pose}
            stage={stageMeta.stage}
            palette={palette}
            size={RYU_SIZE}
            facingLeft={facingLeft}
          />
        </button>
      </div>
    </div>
  );
};
