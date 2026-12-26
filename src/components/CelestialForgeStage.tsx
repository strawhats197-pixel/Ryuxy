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

  // 14–18 fine jewel-like tier-colored stardust motes drifting gracefully upward
  const bokehMotes = useMemo<BokehMote[]>(() => {
    const rng = createSeededRng(7300 + sequenceNumber * 71);
    const count = 14 + (sequenceNumber % 5);
    const out: BokehMote[] = [];
    for (let i = 0; i < count; i += 1) {
      out.push({
        xFrac: 0.1 + rng() * 0.8,
        yFrac: 0.08 + rng() * 0.84,
        radius: 0.9 + rng() * 2.2,
        vx: (rng() - 0.5) * 0.01,
        vy: -0.012 - rng() * 0.016,
        phase: rng() * Math.PI * 2,
        baseAlpha: 0.22 + rng() * 0.34,
        isHighlight: i % 3 === 0,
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

  const svgSizePx = Math.round(crestSizePx * 1.38);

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
      style={{perspective: '1050px'}}
    >
      {/* Whisper-quiet bokeh studio dust motes (strictly 8–10 motes, opacity 0.15–0.30) */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-testid="studio-bokeh-canvas"
        className="pointer-events-none absolute -inset-x-4 -inset-y-2 w-[calc(100%+2rem)] h-[calc(100%+1rem)] z-0"
        style={{
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 75% at 50% 50%, rgba(0,0,0,1) 25%, rgba(0,0,0,0.45) 75%, transparent 100%)',
          maskImage:
            'radial-gradient(ellipse 75% 75% at 50% 50%, rgba(0,0,0,1) 25%, rgba(0,0,0,0.45) 75%, transparent 100%)',
        }}
      />

      {/* Soft Breathing Radial Core Aura behind the crest */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full z-0 ${
          reducedMotion ? 'opacity-70' : 'rx-horo-core-breathe'
        }`}
        style={{
          width: Math.round(crestSizePx * 1.48),
          height: Math.round(crestSizePx * 1.48),
          background: `radial-gradient(circle, ${spec.primary}38 0%, ${spec.secondary}1f 38%, transparent 72%)`,
          filter: 'blur(22px)',
        }}
      />

      {/* Staggered 4-Point Diamond Star-Glints around the outer halo */}
      {!reducedMotion &&
        [
          {top: '14%', left: '19%', size: 11, delay: '0s'},
          {top: '22%', right: '16%', size: 13, delay: '1.35s'},
          {bottom: '19%', left: '16%', size: 10, delay: '2.7s'},
          {bottom: '14%', right: '21%', size: 12, delay: '3.9s'},
        ].map((g, i) => (
          <svg
            key={`glint-${sequenceNumber}-${i}`}
            viewBox="0 0 16 16"
            aria-hidden="true"
            className="rx-horo-star-glint pointer-events-none absolute z-30"
            style={{
              width: g.size,
              height: g.size,
              top: g.top,
              bottom: g.bottom,
              left: g.left,
              right: g.right,
              animationDelay: g.delay,
            }}
          >
            <path
              d="M8 0 L9.25 6.75 L16 8 L9.25 9.25 L8 16 L6.75 9.25 L0 8 L6.75 6.75 Z"
              fill={spec.core}
            />
          </svg>
        ))}

      {/* Per-Sequence Studio Backdrop Optical Cue */}
      {!reducedMotion && spec.key === 'solar_eclipse_rim' && (
        <div
          key={`eclipse-corona-${replayKey}`}
          aria-hidden="true"
          className="rx-horo-solar-corona pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full z-10"
          style={{
            width: Math.round(crestSizePx * 1.32),
            height: Math.round(crestSizePx * 1.32),
            background:
              'radial-gradient(circle, rgba(253,230,138,0.46) 44%, rgba(245,158,11,0.34) 55%, rgba(180,83,9,0.12) 68%, transparent 80%)',
            filter: 'blur(12px)',
          }}
        />
      )}

      {!reducedMotion && spec.key === 'octagonal_trace' && (
        <div
          key={`cathedral-bloom-${replayKey}`}
          aria-hidden="true"
          className="rx-horo-cathedral-bloom pointer-events-none absolute left-1/2 -top-4 -translate-x-1/2 w-[78%] h-[300px] z-10"
          style={{
            background:
              'radial-gradient(ellipse 52% 68% at 50% 10%, rgba(233,213,255,0.22) 0%, rgba(168,85,247,0.12) 44%, transparent 78%)',
            filter: 'blur(18px)',
          }}
        />
      )}

      {!reducedMotion && spec.key === 'optical_slit' && (
        <>
          {/* Razor-thin vertical optical slit confined cleanly to the crest stage */}
          <div
            key={`opt-slit-${replayKey}`}
            aria-hidden="true"
            className="rx-horo-vertical-slit pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[1.5px] z-20"
            style={{
              height: Math.round(crestSizePx * 1.04),
              background:
                'linear-gradient(180deg, transparent 0%, rgba(125,211,252,0.58) 28%, rgba(240,249,255,0.88) 50%, rgba(125,211,252,0.58) 72%, transparent 100%)',
              filter: 'blur(0.4px)',
              mixBlendMode: 'screen',
            }}
          />
          {/* Crisp arctic-sapphire horizontal anamorphic lens flare clear of edge chevrons */}
          <div
            key={`anam-flare-7-${replayKey}`}
            aria-hidden="true"
            className="rx-horo-anamorphic-h pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[1.5px] w-[80%] max-w-[290px] z-20"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(56,189,248,0.34) 24%, rgba(240,249,255,0.88) 50%, rgba(56,189,248,0.34) 76%, transparent 100%)',
              boxShadow: '0 0 14px 1.5px rgba(56,189,248,0.38)',
              mixBlendMode: 'screen',
            }}
          />
        </>
      )}

      {!reducedMotion && spec.key === 'apex_masterpiece' && (
        <>
          {/* Dual opposing rose-gold & blood-ruby anamorphic studio sweeps */}
          <div
            key={`anam-apex-a-${replayKey}`}
            aria-hidden="true"
            className="rx-horo-anamorphic-h pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[1.5px] w-[82%] max-w-[310px] z-20"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(242,201,188,0.48) 26%, rgba(255,247,245,0.9) 50%, rgba(225,29,72,0.5) 74%, transparent 100%)',
              boxShadow: '0 0 14px 1px rgba(242,201,188,0.32)',
              mixBlendMode: 'screen',
            }}
          />
          <div
            key={`anam-apex-b-${replayKey}`}
            aria-hidden="true"
            className="rx-horo-anamorphic-h-reverse pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[1.5px] w-[74%] max-w-[270px] z-20"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(225,29,72,0.42) 28%, rgba(255,247,245,0.72) 50%, rgba(242,201,188,0.46) 72%, transparent 100%)',
              mixBlendMode: 'screen',
            }}
          />
        </>
      )}

      {/* Ultra-Fine 0.75px Horological Calibration Hairline SVG (opacity 0.25–0.40) */}
      <svg
        key={`hairline-${sequenceNumber}-${replayKey}`}
        viewBox="0 0 280 280"
        fill="none"
        aria-hidden="true"
        data-testid="horology-hairline-svg"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 overflow-visible"
        style={{width: svgSizePx, height: svgSizePx}}
      >
        {spec.hairlineKind === 'degree' && (
          <g className={reducedMotion ? 'opacity-30' : 'rx-horo-ring-lock'}>
            <circle
              cx="140"
              cy="140"
              r="128"
              stroke={spec.primary}
              strokeOpacity="0.32"
              strokeWidth="0.75"
            />
            {DEGREE_TICKS.map((t) => (
              <line
                key={t.i}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={spec.primary}
                strokeOpacity={t.opacity}
                strokeWidth={t.width}
              />
            ))}
          </g>
        )}

        {spec.hairlineKind === 'compass' && (
          <g className={reducedMotion ? 'opacity-35' : 'rx-horo-compass-lock'}>
            <circle
              cx="140"
              cy="140"
              r="126"
              stroke={spec.primary}
              strokeOpacity="0.34"
              strokeWidth="0.75"
              strokeDasharray="36 8 4 8"
            />
            <circle
              cx="140"
              cy="140"
              r="132"
              stroke={spec.secondary}
              strokeOpacity="0.22"
              strokeWidth="0.6"
            />
            {/* Minimalist precision cardinal ticks (N / E / S / W) */}
            <line x1="140" y1="6" x2="140" y2="19" stroke={spec.core} strokeOpacity="0.65" strokeWidth="0.9" />
            <line x1="140" y1="261" x2="140" y2="274" stroke={spec.primary} strokeOpacity="0.38" strokeWidth="0.75" />
            <line x1="6" y1="140" x2="19" y2="140" stroke={spec.primary} strokeOpacity="0.38" strokeWidth="0.75" />
            <line x1="261" y1="140" x2="274" y2="140" stroke={spec.primary} strokeOpacity="0.38" strokeWidth="0.75" />
          </g>
        )}

        {spec.hairlineKind === 'octagon' && (
          <g className={reducedMotion ? 'opacity-32' : 'rx-horo-octagon-settle'}>
            <polygon
              points="140,12 230.5,49.5 268,140 230.5,230.5 140,268 49.5,230.5 12,140 49.5,49.5"
              stroke={spec.primary}
              strokeOpacity="0.4"
              strokeWidth="0.75"
              className={reducedMotion ? '' : 'rx-horo-stroke-trace'}
              style={{'--rx-trace-len': 784} as React.CSSProperties}
            />
            <circle
              cx="140"
              cy="140"
              r="128"
              stroke={spec.secondary}
              strokeOpacity="0.2"
              strokeWidth="0.6"
            />
          </g>
        )}

        {spec.hairlineKind === 'escapement' && (
          <g>
            <g className={reducedMotion ? 'opacity-34' : 'rx-horo-escapement-cw'}>
              <circle
                cx="140"
                cy="140"
                r="126"
                stroke={spec.primary}
                strokeOpacity="0.36"
                strokeWidth="0.75"
                strokeDasharray="28 14 4 14"
              />
            </g>
            <g className={reducedMotion ? 'opacity-28' : 'rx-horo-escapement-ccw'}>
              <circle
                cx="140"
                cy="140"
                r="134"
                stroke={spec.secondary}
                strokeOpacity="0.3"
                strokeWidth="0.75"
                strokeDasharray="10 10"
              />
            </g>
          </g>
        )}
        {/* Two whisper-thin concentric horology rings slowly counter-rotating behind the crest */}
        <g className={reducedMotion ? 'opacity-25' : 'rx-horo-ring-cw-slow'}>
          <circle cx="140" cy="140" r="116" stroke={spec.primary} strokeOpacity="0.28" strokeWidth="0.75" strokeDasharray="54 18 6 18" />
        </g>
        <g className={reducedMotion ? 'opacity-22' : 'rx-horo-ring-ccw-slow'}>
          <circle cx="140" cy="140" r="138" stroke={spec.core} strokeOpacity="0.24" strokeWidth="0.75" strokeDasharray="18 14 2 14" />
        </g>
      </svg>

      {/* Interactive Apple-Card 3D Metallic Tilt Container (+/-10deg, damped spring return) */}
      <div
        data-testid="forge-tilt-vessel"
        className="relative z-20 flex items-center justify-center overflow-visible"
        style={{
          width: crestSizePx,
          height: crestSizePx,
          transformStyle: 'preserve-3d',
          transform: `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`,
          transition: tilt.active
            ? 'transform 70ms ease-out'
            : 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Gentle zero-gravity float wrapper (4.8s ease-in-out infinite) */}
        <div
          className={`relative flex items-center justify-center overflow-visible ${reducedMotion ? '' : 'rx-horo-float'}`}
          style={{width: crestSizePx, height: crestSizePx}}
        >
        {/* Macro Camera Rack-Focus & Silhouette-to-Reveal Entrance Wrapper */}
        <div
          key={`crest-${sequenceNumber}-${replayKey}`}
          className={`relative flex items-center justify-center overflow-visible ${
            reducedMotion ? '' : spec.crestMotionClass
          }`}
          style={{width: crestSizePx, height: crestSizePx}}
        >
          {children}

          {/* Continuous rotating conic metallic bezel rim-light chase (7.5s linear infinite) */}
          {!reducedMotion && (
            <div
              aria-hidden="true"
              className="rx-horo-bezel-chase pointer-events-none absolute -inset-[2px] rounded-full z-30"
              style={{
                padding: spec.key === 'void_blackout' ? '2px' : '1.5px',
                background:
                  spec.key === 'opal_refraction'
                    ? 'conic-gradient(from 0deg, transparent 0deg, rgba(255,255,255,0.92) 34deg, rgba(245,208,254,0.85) 68deg, rgba(186,230,253,0.75) 104deg, transparent 142deg, transparent 360deg)'
                    : `conic-gradient(from 0deg, transparent 0deg, ${spec.secondary}88 26deg, ${spec.core}f2 52deg, ${spec.primary}cc 78deg, transparent 122deg, transparent 360deg)`,
                WebkitMask:
                  'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
                WebkitMaskComposite: 'xor',
                maskComposite: 'exclude',
                mixBlendMode: 'screen',
              }}
            />
          )}

          {/* Crystal Dial Clipped Optical Reflection Stack */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full overflow-hidden z-40"
          >
            {/* 1. Reveal-time Diagonal Anamorphic Studio Softbox Crystal Sheen (screen) */}
            {!reducedMotion && spec.key !== 'titanium_wipe' && (
              <div
                key={`sheen-${sequenceNumber}-${replayKey}`}
                className="rx-horo-crystal-sheen absolute -inset-y-8 w-[58%]"
                style={{
                  left: '20%',
                  background: `linear-gradient(90deg, transparent 0%, ${spec.primary}1a 22%, rgba(255,255,255,0.22) 43%, rgba(255,255,255,0.72) 50%, ${spec.core}24 56%, transparent 78%)`,
                  mixBlendMode: 'screen',
                }}
              />
            )}

            {/* Seq 9 crisp cold-titanium horizontal studio light-wipe */}
            {!reducedMotion && spec.key === 'titanium_wipe' && (
              <div
                key={`ti-wipe-${replayKey}`}
                className="rx-horo-titanium-wipe absolute -inset-x-6 h-[34%]"
                style={{
                  top: '33%',
                  background:
                    'linear-gradient(180deg, transparent 0%, rgba(226,232,240,0.28) 42%, rgba(255,255,255,0.72) 50%, rgba(226,232,240,0.22) 58%, transparent 100%)',
                  mixBlendMode: 'screen',
                }}
              />
            )}

            {/* Seq 2 iridescent opal-pearl holographic conic foil shift */}
            {!reducedMotion && spec.key === 'opal_refraction' && (
              <div
                key={`opal-foil-${replayKey}`}
                className="rx-horo-opal-foil absolute -inset-6 rounded-full"
                style={{
                  background:
                    'conic-gradient(from 40deg, transparent 0deg, rgba(245,208,254,0.34) 55deg, rgba(186,230,253,0.38) 110deg, rgba(254,243,199,0.3) 165deg, transparent 220deg, rgba(196,181,253,0.28) 290deg, transparent 360deg)',
                  mixBlendMode: 'screen',
                }}
              />
            )}

            {/* Seq 0 continuous subtle warm holographic metallic sheen in idle */}
            {!reducedMotion && spec.idleHolographicSheen && (
              <div
                className="rx-horo-apex-idle-sheen absolute -inset-y-8 w-[44%]"
                style={{
                  left: '28%',
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(242,201,188,0.08) 32%, rgba(255,244,238,0.22) 50%, rgba(225,29,72,0.12) 68%, transparent 100%)',
                  mixBlendMode: 'screen',
                }}
              />
            )}

            {/* Periodic diagonal crystal light-sheen sweep (~5.5s, screen) */}
            {!reducedMotion && (
              <div
                className="rx-horo-periodic-sheen absolute -inset-y-8 w-[46%]"
                style={{
                  left: '26%',
                  background: `linear-gradient(90deg, transparent 0%, ${spec.primary}18 30%, rgba(255,255,255,0.48) 50%, ${spec.core}22 66%, transparent 100%)`,
                  mixBlendMode: 'screen',
                }}
              />
            )}

            {/* 2. Real-Time Tilt-Bound Metallic Specular Glare (overlay / soft-light) */}
            <div
              className="absolute inset-0 transition-opacity duration-300"
              style={{
                opacity: tilt.active ? 0.85 : 0,
                background: `radial-gradient(circle 120px at ${tilt.glareX}% ${tilt.glareY}%, rgba(255,255,255,0.42) 0%, ${spec.primary}24 38%, transparent 72%)`,
                mixBlendMode: 'soft-light',
              }}
            />
            <div
              className="absolute inset-0 transition-opacity duration-300"
              style={{
                opacity: tilt.active ? 0.52 : 0,
                background: `linear-gradient(${tilt.sheenDeg}deg, transparent 28%, ${spec.core}38 48%, ${spec.primary}18 56%, transparent 74%)`,
                mixBlendMode: 'overlay',
              }}
            />
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};
