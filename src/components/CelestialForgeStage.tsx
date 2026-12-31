import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {SequenceNumber} from '../services/xpConstants';
import {
  MAX_STUDIO_TILT_DEG,
  computeTiltAngles,
  createSeededRng,
  getForgeChoreographySpec,
  hexToRgbTuple,
} from '../utils/celestialForge';

export interface CelestialForgeStageProps {
  sequenceNumber: SequenceNumber;
  replayKey: number;
  crestSizePx: number;
  reducedMotion?: boolean;
  children: React.ReactNode;
}

interface BokehMote {
  xFrac: number;
  yFrac: number;
  radius: number;
  vx: number;
  vy: number;
  phase: number;
  baseAlpha: number;
  isHighlight: boolean;
}

/** Generate 60 precision degree ticks for the ultra-fine 0.75px horological calibration ring. */
const DEGREE_TICKS = Array.from({length: 60}, (_, i) => {
  const angleDeg = i * 6;
  const isMajor = i % 5 === 0;
  const isCardinal = i % 15 === 0;
  const rad = (angleDeg * Math.PI) / 180;
  const rOuter = 132;
  const rInner = isCardinal ? 123 : isMajor ? 126.5 : 129;
  return {
    i,
    x1: Number((140 + Math.cos(rad) * rInner).toFixed(2)),
    y1: Number((140 + Math.sin(rad) * rInner).toFixed(2)),
    x2: Number((140 + Math.cos(rad) * rOuter).toFixed(2)),
    y2: Number((140 + Math.sin(rad) * rOuter).toFixed(2)),
    opacity: isCardinal ? 0.42 : isMajor ? 0.28 : 0.14,
    width: isCardinal ? 0.85 : 0.55,
  };
});

/**
 * Apple / Luxury Horology Studio Reveal Stage:
 * - Zero lightning bolts, X-slashes, flame arcs, shockwave fireworks, or heavy sparks.
 * - Strictly 8–10 whisper-quiet micro bokeh dust motes drifting slowly in a dark studio cone.
 * - Macro camera rack-focus (blur 8px -> 0px) with weighted mechanical damping.
 * - Silhouette-to-reveal conic specular rim-light ignition.
 * - Diagonal anamorphic crystal sheen (`mix-blend-mode: screen`) gliding across the face.
 * - Ultra-fine 0.75px horological calibration hairline SVG.
 * - Real-time Apple-card 3D metallic tilt (+/-10deg) with live specular & rim reflection.
 */
export const CelestialForgeStage: React.FC<CelestialForgeStageProps> = ({
  sequenceNumber,
  replayKey,
  crestSizePx,
  reducedMotion = false,
  children,
}) => {
  const spec = useMemo(() => getForgeChoreographySpec(sequenceNumber), [sequenceNumber]);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<{x: number; y: number} | null>(null);
  const [tilt, setTilt] = useState({
    rotateX: 0,
    rotateY: 0,
    glareX: 50,
    glareY: 50,
    sheenDeg: 118,
    active: false,
  });

  // 4–6 subtle drifting starlight / ember motes reserved for Seq 4 through Seq 0
  const bokehMotes = useMemo<BokehMote[]>(() => {
    if (sequenceNumber > 4) return [];
    const rng = createSeededRng(7300 + sequenceNumber * 71);
    const count = sequenceNumber === 0 ? 6 : sequenceNumber <= 2 ? 5 : 4;
    const out: BokehMote[] = [];
    for (let i = 0; i < count; i += 1) {
      out.push({
        xFrac: 0.16 + rng() * 0.68,
        yFrac: 0.14 + rng() * 0.72,
        radius: 1.0 + rng() * 1.4,
        vx: (rng() - 0.5) * 0.009,
        vy: -0.011 - rng() * 0.012,
        phase: rng() * Math.PI * 2,
        baseAlpha: 0.34 + rng() * 0.28,
        isHighlight: i % 2 === 0,
      });
    }
    return out;
  }, [sequenceNumber]);

  // Minimal DPR-scaled canvas solely for ultra-soft drifting studio bokeh dust motes
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = stageRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = host.clientWidth || 360;
    let height = host.clientHeight || 270;
    const primaryRgb = hexToRgbTuple(spec.primary);
    const coreRgb = hexToRgbTuple(spec.core);

    const resize = () => {
      width = Math.max(200, host.clientWidth || 360);
      height = Math.max(250, host.clientHeight || 270);
      const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(host);

    const drawMotes = (timeSec: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      for (const m of bokehMotes) {
        const px = (((m.xFrac + m.vx * timeSec) % 1) + 1) % 1;
        const py = (((m.yFrac + m.vy * timeSec) % 1) + 1) % 1;
        const x = px * width + Math.sin(timeSec * 0.45 + m.phase) * 5;
        const y = py * height;
        const breathe = 0.72 + 0.28 * Math.sin(timeSec * 0.65 + m.phase);
        const alpha = m.baseAlpha * breathe;
        const rgb = m.isHighlight ? coreRgb : primaryRgb;
        const g = ctx.createRadialGradient(x, y, 0, x, y, m.radius * 2.2);
        g.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
        g.addColorStop(0.45, `rgba(${rgb}, ${(alpha * 0.4).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, m.radius * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    if (reducedMotion) {
      drawMotes(0);
      return () => {
        ro?.disconnect();
      };
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      drawMotes((now - startTime) / 1000);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [bokehMotes, reducedMotion, spec.core, spec.primary]);

  // Apple-card real-time 3D metallic tilt (+/-10deg), yielding cleanly to |dx| >= 48 swipes
  const updateTiltFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = stageRef.current;
      if (!el || reducedMotion) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const normX = (clientX - cx) / Math.max(80, rect.width * 0.44);
      const normY = (clientY - cy) / Math.max(80, rect.height * 0.44);
      setTilt({...computeTiltAngles(normX, normY, MAX_STUDIO_TILT_DEG), active: true});
    },
    [reducedMotion]
  );

  const resetTilt = useCallback(() => {
    dragStartRef.current = null;
    setTilt({
      rotateX: 0,
      rotateY: 0,
      glareX: 50,
      glareY: 50,
      sheenDeg: 118,
      active: false,
    });
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      dragStartRef.current = {x: e.clientX, y: e.clientY};
      if (e.pointerType === 'mouse') {
        updateTiltFromClient(e.clientX, e.clientY);
      }
    },
    [updateTiltFromClient]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (dragStartRef.current) {
        const dx = Math.abs(e.clientX - dragStartRef.current.x);
        if (dx >= 48) {
          setTilt({
            rotateX: 0,
            rotateY: 0,
            glareX: 50,
            glareY: 50,
            sheenDeg: 118,
            active: false,
          });
          return;
        }
        updateTiltFromClient(e.clientX, e.clientY);
        return;
      }
      if (e.pointerType === 'mouse') {
        updateTiltFromClient(e.clientX, e.clientY);
      }
    },
    [updateTiltFromClient]
  );

  const isHighTier = sequenceNumber <= 3;
  const isApex = sequenceNumber === 0;
  const primaryHex = isApex ? '#D9BA78' : spec.primary;
  const secondaryHex = isApex ? '#9F1239' : spec.secondary;

  return (
    <div
      ref={stageRef}
      data-testid="celestial-forge-stage"
      data-choreography={spec.key}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={resetTilt}
      onPointerCancel={resetTilt}
      onPointerLeave={resetTilt}
      className="relative w-full min-h-[260px] py-5 flex items-center justify-center overflow-visible select-none"
      style={{perspective: '1100px'}}
    >
      {/* Whisper-quiet micro bokeh dust motes */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-testid="studio-bokeh-canvas"
        className="pointer-events-none absolute -inset-x-4 -inset-y-2 w-[calc(100%+2rem)] h-[calc(100%+1rem)] z-0 opacity-75"
        style={{
          WebkitMaskImage:
            'radial-gradient(ellipse 72% 72% at 50% 50%, rgba(0,0,0,1) 22%, rgba(0,0,0,0.4) 70%, transparent 100%)',
          maskImage:
            'radial-gradient(ellipse 72% 72% at 50% 50%, rgba(0,0,0,1) 22%, rgba(0,0,0,0.4) 70%, transparent 100%)',
        }}
      />

      {/* Obsidian-to-gemstone spotlight bloom (expands once on entrance, zero harsh flash) */}
      <div
        key={`spot-${sequenceNumber}-${replayKey}`}
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full z-0 ${
          reducedMotion ? 'opacity-65' : 'rx-horo-spotlight-bloom'
        }`}
        style={{
          width: Math.round(crestSizePx * (isApex ? 1.95 : isHighTier ? 1.82 : 1.66)),
          height: Math.round(crestSizePx * (isApex ? 1.95 : isHighTier ? 1.82 : 1.66)),
          background: isApex
            ? 'radial-gradient(circle, rgba(217,186,120,0.34) 0%, rgba(159,18,57,0.28) 38%, rgba(10,8,12,0.08) 62%, transparent 76%)'
            : `radial-gradient(circle, ${primaryHex}3a 0%, ${secondaryHex}24 38%, rgba(6,7,11,0.06) 62%, transparent 76%)`,
          filter: 'blur(28px)',
        }}
      />

      {/* Seamless 4s quiet-luxury resting gemstone breathing glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full z-0 ${
          reducedMotion ? 'opacity-55' : 'rx-crest-aura-bloom'
        }`}
        style={{
          width: Math.round(crestSizePx * (isApex ? 1.65 : isHighTier ? 1.54 : 1.44)),
          height: Math.round(crestSizePx * (isApex ? 1.65 : isHighTier ? 1.54 : 1.44)),
          background: isApex
            ? 'radial-gradient(circle, rgba(217,186,120,0.38) 0%, rgba(159,18,57,0.30) 40%, transparent 74%)'
            : `radial-gradient(circle, ${primaryHex}3c 0%, ${secondaryHex}22 42%, transparent 74%)`,
          filter: 'blur(24px)',
        }}
      />

      {/* Precision 1px concentric orbital bezel ring (22s linear infinite) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full z-10 ${
          reducedMotion ? '' : 'rx-horo-orbital-ring'
        }`}
        style={{
          width: Math.round(crestSizePx * 1.12),
          height: Math.round(crestSizePx * 1.12),
          border: `1px solid ${primaryHex}2e`,
        }}
      >
        <span
          className="absolute -top-[2px] left-1/2 -translate-x-1/2 w-1 h-1 rounded-full"
          style={{
            backgroundColor: primaryHex,
            boxShadow: `0 0 8px 1px ${primaryHex}`,
          }}
        />
        <span
          className="absolute -bottom-[1.5px] left-1/2 -translate-x-1/2 w-[3px] h-[3px] rounded-full opacity-70"
          style={{backgroundColor: secondaryHex}}
        />
      </div>

      {/* Subtle expanding lock-in pulse ring (scale 0.9 -> 1.36, opacity 0.55 -> 0) */}
      {!reducedMotion && (
        <div
          key={`pulse-${sequenceNumber}-${replayKey}`}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full z-10 rx-horo-lock-pulse"
          style={{
            width: Math.round(crestSizePx * 0.98),
            height: Math.round(crestSizePx * 0.98),
            border: `1px solid ${primaryHex}`,
          }}
        />
      )}

      {/* Tight optical bezel rim halo hugged cleanly around the dial */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full z-0"
        style={{
          width: Math.round(crestSizePx * 0.92),
          height: Math.round(crestSizePx * 0.92),
          boxShadow: isApex
            ? '0 0 24px 4px rgba(217,186,120,0.28), 0 0 46px 14px rgba(159,18,57,0.22)'
            : `0 0 22px 4px ${primaryHex}30, 0 0 40px 10px ${secondaryHex}20`,
        }}
      />

      {/* Interactive 3D Touch/Pointer Tilt Vessel (strictly clamped to ±8deg with damped spring reset) */}
      <div
        data-testid="forge-tilt-vessel"
        className="relative z-20 flex items-center justify-center overflow-visible"
        style={{
          width: crestSizePx,
          height: crestSizePx,
          transformStyle: 'preserve-3d',
          transform: `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`,
          transition: tilt.active
            ? 'transform 65ms ease-out'
            : 'transform 560ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Subtle floating breath (translateY 0 -> -3px -> 0, 4.5s ease-in-out infinite) */}
        <div
          className={`relative flex items-center justify-center overflow-visible ${
            reducedMotion ? '' : 'rx-crest-float-gentle'
          }`}
          style={{width: crestSizePx, height: crestSizePx}}
        >
          {/* ~1.1s horological reveal: scale(0.82) rotate(-14deg) -> scale(1) rotate(0deg) */}
          <div
            key={`crest-${sequenceNumber}-${replayKey}`}
            className={`relative flex items-center justify-center overflow-visible ${
              reducedMotion ? '' : 'rx-asc-spring-in'
            }`}
            style={{width: crestSizePx, height: crestSizePx}}
          >
            {children}

            {/* Specular dial light-sweep: one crisp diagonal sweep on settle + periodic sapphire glint every 5.5s */}
            {!reducedMotion && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-[6%] rounded-full overflow-hidden z-20"
              >
                <span
                  key={`settle-${sequenceNumber}-${replayKey}`}
                  className="rx-horo-bezel-settle-sweep absolute -inset-[45%]"
                  style={{
                    background: `linear-gradient(90deg, transparent 34%, ${primaryHex}55 46%, rgba(255,255,255,0.88) 50%, ${primaryHex}44 54%, transparent 66%)`,
                  }}
                />
                <span
                  className="rx-crest-glass-sweep absolute -inset-[45%]"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 38%, rgba(226,232,240,0.36) 47%, rgba(255,255,255,0.75) 50%, rgba(226,232,240,0.36) 53%, transparent 62%)',
                  }}
                />
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
