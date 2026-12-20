import React, {useEffect, useRef} from 'react';
import {
  SNOW_DUST_CORNER_INSET_PX,
  advanceFreezeLevel,
  createFrostFlakes,
  createSnowDustBins,
  depositSnowOnBins,
  relaxSnowDustBins,
  stepFrostFlake,
  type ComposerFrostRect,
  type FrostFlake,
  type SnowImpactSpark,
} from '../services/winterFrost';

interface WinterFrostOverlayProps {
  active: boolean;
  /** Optional ref to the typing box container so snowflakes physically hit & dust its top edge */
  composerRef?: React.RefObject<HTMLElement | null>;
  /** True when user is focused or recently typing inside the composer (softly thaws inner frost) */
  isComposerThawed?: boolean;
  /** Throttled callback reporting 0.18..1.0 freeze progression for clipped frost veins */
  onFreezeLevelChange?: (level: number) => void;
}

const FROST_TINTS = [
  {core: '232, 247, 255', edge: '186, 230, 253'}, // #E8F7FF ice-white -> #BAE6FD pale cyan
  {core: '186, 230, 253', edge: '125, 211, 252'}, // #BAE6FD pale cyan -> soft ice glow
] as const;

function buildBokehSprite(
  size: number,
  coreRgb: string,
  edgeRgb: string,
  softness: 'far' | 'mid' | 'fg'
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  if (softness === 'far') {
    grad.addColorStop(0, `rgba(${coreRgb}, 1)`);
    grad.addColorStop(0.42, `rgba(${edgeRgb}, 0.55)`);
    grad.addColorStop(1, `rgba(${edgeRgb}, 0)`);
  } else if (softness === 'mid') {
    grad.addColorStop(0, `rgba(${coreRgb}, 1)`);
    grad.addColorStop(0.28, `rgba(${coreRgb}, 0.72)`);
    grad.addColorStop(0.62, `rgba(${edgeRgb}, 0.24)`);
    grad.addColorStop(1, `rgba(${edgeRgb}, 0)`);
  } else {
    grad.addColorStop(0, `rgba(${coreRgb}, 0.72)`);
    grad.addColorStop(0.32, `rgba(${coreRgb}, 0.42)`);
    grad.addColorStop(0.68, `rgba(${edgeRgb}, 0.14)`);
    grad.addColorStop(1, `rgba(${edgeRgb}, 0)`);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

const CornerFrostFiligree: React.FC<{className: string}> = ({className}) => (
  <svg
    viewBox="0 0 180 180"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none select-none absolute ${className}`}
  >
    <g stroke="#BAE6FD" strokeLinecap="round" strokeWidth="0.85">
      <path d="M0 0 L84 84" strokeOpacity="0.28" />
      <path d="M0 0 L122 36" strokeOpacity="0.18" />
      <path d="M0 0 L36 122" strokeOpacity="0.18" />
      <path d="M24 24 L20 50 M24 24 L50 20" strokeOpacity="0.22" />
      <path d="M48 48 L44 74 M48 48 L74 44" strokeOpacity="0.16" />
      <path d="M66 19 L58 34 M66 19 L82 14" strokeOpacity="0.14" />
      <path d="M19 66 L34 58 M19 66 L14 82" strokeOpacity="0.14" />
      <path d="M88 26 L78 40 M98 29 L112 21" strokeOpacity="0.11" />
      <path d="M26 88 L40 78 M29 98 L21 112" strokeOpacity="0.11" />
      <path d="M0 14 L14 0 M0 32 L32 0 M0 54 L54 0" strokeOpacity="0.14" />
    </g>
    <g fill="#E8F7FF">
      <circle cx="24" cy="24" r="1.1" fillOpacity="0.32" />
      <circle cx="48" cy="48" r="0.9" fillOpacity="0.22" />
      <circle cx="66" cy="19" r="0.85" fillOpacity="0.2" />
      <circle cx="19" cy="66" r="0.85" fillOpacity="0.2" />
    </g>
  </svg>
);

/**
 * Draws a delicate, translucent, soft-feathered icy-white snow dusting resting
 * gently along the top rim of the typing box (never a thick opaque white wall).
 */
function drawFeatheredSnowDusting(
  ctx: CanvasRenderingContext2D,
  target: ComposerFrostRect,
  bins: Float32Array
): void {
  const n = bins.length;
  if (n < 2) return;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    if (bins[i] > peak) peak = bins[i];
  }
  if (peak < 0.12) return;

  const startX = target.left + SNOW_DUST_CORNER_INSET_PX;
  const endX = target.right - SNOW_DUST_CORNER_INSET_PX;
  const span = endX - startX;
  if (span <= 24) return;
  const baseY = target.top + 0.5;
  const stepX = span / (n - 1);

  ctx.save();
  // Soft outer misty halo just above the rim
  ctx.beginPath();
  ctx.moveTo(startX, baseY + 1.2);
  for (let i = 0; i < n; i++) {
    const x = startX + i * stepX;
    const h = bins[i] * 1.15;
    if (i === 0) {
      ctx.lineTo(x, baseY - h);
    } else {
      const prevX = startX + (i - 1) * stepX;
      const prevH = bins[i - 1] * 1.15;
      ctx.quadraticCurveTo(prevX, baseY - prevH, (prevX + x) * 0.5, baseY - (prevH + h) * 0.5);
    }
  }
  ctx.lineTo(endX, baseY - bins[n - 1] * 1.15);
  ctx.lineTo(endX, baseY + 1.2);
  ctx.closePath();

  const outerGrad = ctx.createLinearGradient(0, baseY - peak - 2, 0, baseY + 1.5);
  outerGrad.addColorStop(0, 'rgba(186, 230, 253, 0.08)');
  outerGrad.addColorStop(0.55, 'rgba(216, 240, 255, 0.34)');
  outerGrad.addColorStop(1, 'rgba(232, 247, 255, 0.52)');
  ctx.fillStyle = outerGrad;
  ctx.filter = 'blur(1.4px)';
  ctx.fill();

  // Crisp translucent icy-white powder ridge directly hugging the top rim
  ctx.filter = 'none';
  ctx.beginPath();
  ctx.moveTo(startX, baseY + 1.0);
  for (let i = 0; i < n; i++) {
    const x = startX + i * stepX;
    const h = bins[i] * 0.78;
    if (i === 0) {
      ctx.lineTo(x, baseY - h);
    } else {
      const prevX = startX + (i - 1) * stepX;
      const prevH = bins[i - 1] * 0.78;
      ctx.quadraticCurveTo(prevX, baseY - prevH, (prevX + x) * 0.5, baseY - (prevH + h) * 0.5);
    }
  }
  ctx.lineTo(endX, baseY - bins[n - 1] * 0.78);
  ctx.lineTo(endX, baseY + 1.0);
  ctx.closePath();

  const coreGrad = ctx.createLinearGradient(0, baseY - peak, 0, baseY + 1.2);
  coreGrad.addColorStop(0, 'rgba(232, 247, 255, 0.18)');
  coreGrad.addColorStop(0.6, 'rgba(232, 247, 255, 0.58)');
  coreGrad.addColorStop(1, 'rgba(240, 249, 255, 0.78)');
  ctx.fillStyle = coreGrad;
  ctx.fill();

  // Feather end fade using horizontal destination-in is unnecessary; just mask corners cleanly via rim stroke
  ctx.restore();
}

/**
 * Atmospheric dark-obsidian winter & frost overlay:
 * - 3-depth-layer HTML5 Canvas bokeh snowfall (far / mid / foreground) tinted ice-white & pale cyan
 * - Measures the composer typing box via getBoundingClientRect() so flakes physically land,
 *   sparkle, and settle into a delicate, translucent feathered snow dusting along its top edge
 * - Drives smooth idle freeze / interactive thaw progression via onFreezeLevelChange
 * - Strictly pointer-events: none, respects prefers-reduced-motion, pauses when tab is hidden
 */
export const WinterFrostOverlay: React.FC<WinterFrostOverlayProps> = ({
  active,
  composerRef,
  isComposerThawed = false,
  onFreezeLevelChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const thawedRef = useRef(isComposerThawed);
  const freezeCbRef = useRef(onFreezeLevelChange);

  useEffect(() => {
    thawedRef.current = isComposerThawed;
  }, [isComposerThawed]);

  useEffect(() => {
    freezeCbRef.current = onFreezeLevelChange;
  }, [onFreezeLevelChange]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery =
      typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    let prefersReduced = Boolean(motionQuery?.matches);

    let rafId = 0;
    let width = 0;
    let height = 0;
    let elapsedSec = 0;
    let lastNow = performance.now();
    let lastMeasureAt = 0;
    let flakes: FrostFlake[] = [];
    const dustBins = createSnowDustBins();
    const sparks: SnowImpactSpark[] = [];
    let composerRect: ComposerFrostRect | null = null;
    let freezeLevel = 0.34;
    let lastReportedFreeze = -1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Pre-seed a very delicate frosty dusting on initial open so the rim immediately looks chilled
    for (let i = 0; i < dustBins.length; i++) {
      const norm = i / Math.max(1, dustBins.length - 1);
      const edgeFade = Math.sin(norm * Math.PI);
      const cluster =
        0.55 +
        0.45 * Math.sin(norm * Math.PI * 3.8 + 0.5) * 0.6 +
        0.35 * Math.cos(norm * Math.PI * 7.2);
      dustBins[i] = Math.max(0.2, Math.min(2.1, edgeFade * cluster * 1.45));
    }

    const sprites: Record<'0' | '1' | '2', [HTMLCanvasElement, HTMLCanvasElement]> = {
      '0': [
        buildBokehSprite(18, FROST_TINTS[0].core, FROST_TINTS[0].edge, 'far'),
        buildBokehSprite(18, FROST_TINTS[1].core, FROST_TINTS[1].edge, 'far'),
      ],
      '1': [
        buildBokehSprite(32, FROST_TINTS[0].core, FROST_TINTS[0].edge, 'mid'),
        buildBokehSprite(32, FROST_TINTS[1].core, FROST_TINTS[1].edge, 'mid'),
      ],
      '2': [
        buildBokehSprite(64, FROST_TINTS[0].core, FROST_TINTS[0].edge, 'fg'),
        buildBokehSprite(64, FROST_TINTS[1].core, FROST_TINTS[1].edge, 'fg'),
      ],
    };

    const measureComposer = () => {
      const el = composerRef?.current;
      const rootRect = canvas.getBoundingClientRect();
      if (!el || rootRect.width === 0 || rootRect.height === 0) {
        composerRect = null;
        return;
      }
      const box = el.getBoundingClientRect();
      if (box.width < 40 || box.height < 20) {
        composerRect = null;
        return;
      }
      composerRect = {
        left: box.left - rootRect.left,
        top: box.top - rootRect.top,
        right: box.right - rootRect.left,
        bottom: box.bottom - rootRect.top,
        width: box.width,
        height: box.height,
      };
    };

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      width = Math.max(240, Math.round(rect?.width || window.innerWidth));
      height = Math.max(320, Math.round(rect?.height || window.innerHeight));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = createFrostFlakes(width, height);
      measureComposer();
    };

    const reportFreeze = (next: number) => {
      if (Math.abs(next - lastReportedFreeze) >= 0.025) {
        lastReportedFreeze = next;
        freezeCbRef.current?.(next);
      }
    };

    const renderFrame = (dtSec: number, advance: boolean, nowMs: number) => {
      if (advance && nowMs - lastMeasureAt > 350) {
        lastMeasureAt = nowMs;
        measureComposer();
      }

      ctx.clearRect(0, 0, width, height);

      if (advance) {
        freezeLevel = advanceFreezeLevel(freezeLevel, dtSec, thawedRef.current);
        reportFreeze(freezeLevel);
        relaxSnowDustBins(dustBins, dtSec, thawedRef.current);
      }

      // Draw settled delicate feathered snow dusting on top rim of typing box
      if (composerRect) {
        drawFeatheredSnowDusting(ctx, composerRect, dustBins);
      }

      // Draw & update 3-depth-layer falling bokeh flakes
      for (const f of flakes) {
        let alpha = f.baseAlpha;
        if (advance) {
          const step = stepFrostFlake(f, dtSec, elapsedSec, width, height, Math.random, composerRect);
          alpha = step.alpha;
          if (step.landedAt) {
            depositSnowOnBins(dustBins, step.landedAt.normX, step.landedAt.deposit);
            if (sparks.length < 18) {
              sparks.push({
                x: step.landedAt.x,
                y: step.landedAt.y,
                radius: f.layer === 2 ? 6.5 : 4.2,
                life: 0,
                maxLife: 0.42,
              });
            }
          }
        }
        const sprite = sprites[String(f.layer) as '0' | '1' | '2'][f.tintIndex];
        const drawRadius = f.layer === 0 ? f.radius * 2.4 : f.layer === 1 ? f.radius * 2.6 : f.radius * 2.2;
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, f.x - drawRadius, f.y - drawRadius, drawRadius * 2, drawRadius * 2);
      }

      // Draw soft crystalline impact sparkles where flakes touch the typing box top rim
      if (sparks.length > 0) {
        const sparkSprite = sprites['1'][0];
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          if (advance) s.life += dtSec;
          if (s.life >= s.maxLife) {
            sparks.splice(i, 1);
            continue;
          }
          const t = s.life / s.maxLife;
          const easeAlpha = (1 - t) * (1 - t) * 0.7;
          const r = s.radius * (0.65 + t * 0.9);
          ctx.globalAlpha = easeAlpha;
          ctx.drawImage(sparkSprite, s.x - r, s.y - r, r * 2, r * 2);
        }
      }

      ctx.globalAlpha = 1;
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      if (document.hidden || prefersReduced) {
        rafId = 0;
        return;
      }
      const dtSec = Math.max(0, Math.min(0.05, (now - lastNow) / 1000));
      lastNow = now;
      elapsedSec += dtSec;
      renderFrame(dtSec, true, now);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      stopLoop();
      if (prefersReduced) {
        freezeCbRef.current?.(0.68);
        renderFrame(0, false, performance.now());
        return;
      }
      if (!document.hidden) {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };

    const onMotionChange = (ev: MediaQueryListEvent) => {
      prefersReduced = ev.matches;
      startLoop();
    };

    resize();
    startLoop();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && composerRef?.current) {
      resizeObserver = new ResizeObserver(() => {
        measureComposer();
      });
      resizeObserver.observe(composerRef.current);
    }

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery?.addEventListener?.('change', onMotionChange);

    return () => {
      stopLoop();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery?.removeEventListener?.('change', onMotionChange);
    };
  }, [active, composerRef]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-[20] overflow-hidden"
    >
      {/* Subtle frosted-ice edge vignette (keeps center crisp obsidian) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: [
            'radial-gradient(ellipse 92% 72% at 50% 50%, transparent 56%, rgba(125, 211, 252, 0.045) 82%, rgba(186, 230, 253, 0.11) 100%)',
            'radial-gradient(circle at 0% 0%, rgba(186, 230, 253, 0.11) 0%, transparent 34%)',
            'radial-gradient(circle at 100% 0%, rgba(186, 230, 253, 0.10) 0%, transparent 32%)',
            'radial-gradient(circle at 0% 100%, rgba(125, 211, 252, 0.09) 0%, transparent 30%)',
            'radial-gradient(circle at 100% 100%, rgba(125, 211, 252, 0.09) 0%, transparent 30%)',
          ].join(','),
        }}
      />

      {/* Hairline crystalline rim frost along viewport top edge */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, rgba(186, 230, 253, 0.24) 0%, rgba(232, 247, 255, 0.08) 50%, rgba(186, 230, 253, 0.24) 100%)',
        }}
      />

      {/* Delicate crystalline frost corner filigree at low opacity */}
      <CornerFrostFiligree className="top-0 left-0 w-36 h-36 sm:w-44 sm:h-44 opacity-55" />
      <CornerFrostFiligree className="top-0 right-0 w-36 h-36 sm:w-44 sm:h-44 -scale-x-100 opacity-50" />
      <CornerFrostFiligree className="bottom-0 left-0 w-28 h-28 sm:w-36 sm:h-36 -scale-y-100 opacity-40" />
      <CornerFrostFiligree className="bottom-0 right-0 w-28 h-28 sm:w-36 sm:h-36 -scale-x-100 -scale-y-100 opacity-40" />

      {/* 3-depth-layer bokeh snowfall + composer landing snow dusting canvas */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full"
      />
    </div>
  );
};
