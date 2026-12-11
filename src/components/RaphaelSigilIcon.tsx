import React, {useEffect, useId, useRef} from 'react';

interface RaphaelSigilIconProps {
  className?: string;
  size?: number;
  mode?: 'auto' | 'compact' | 'full';
  isThinking?: boolean;
  isActivating?: boolean;
  isDispersing?: boolean;
}

const CYCLE_SECONDS = 6.0;

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const u = clamp01((x - edge0) / (edge1 - edge0));
  return u * u * (3 - 2 * u);
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotation = 0
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (rotation !== 0) ctx.rotate(rotation);
  ctx.beginPath();
  ctx.moveTo(0, -outerR);
  ctx.lineTo(innerR, -innerR);
  ctx.lineTo(outerR, 0);
  ctx.lineTo(innerR, innerR);
  ctx.lineTo(0, outerR);
  ctx.lineTo(-innerR, innerR);
  ctx.lineTo(-outerR, 0);
  ctx.lineTo(-innerR, -innerR);
  ctx.closePath();
  ctx.restore();
}

interface DisperseParticleSeed {
  angle: number;
  baseR: number;
  travelR: number;
  driftY: number;
  size: number;
  delay: number;
  tone: 'gold' | 'emerald' | 'cyan';
  isDiamond: boolean;
}

const DISPERSE_PARTICLES: DisperseParticleSeed[] = [
  {angle: -2.55, baseR: 15, travelR: 15, driftY: -8, size: 1.85, delay: 0.0, tone: 'gold', isDiamond: true},
  {angle: -1.9, baseR: 13, travelR: 17, driftY: -10, size: 1.5, delay: 0.06, tone: 'emerald', isDiamond: false},
  {angle: -1.25, baseR: 15, travelR: 16, driftY: -11, size: 1.75, delay: 0.04, tone: 'gold', isDiamond: true},
  {angle: -0.65, baseR: 14, travelR: 19, driftY: -9, size: 1.9, delay: 0.09, tone: 'emerald', isDiamond: true},
  {angle: -0.15, baseR: 16, travelR: 16, driftY: -6, size: 1.4, delay: 0.12, tone: 'cyan', isDiamond: false},
  {angle: 0.45, baseR: 14, travelR: 17, driftY: -5, size: 1.7, delay: 0.05, tone: 'gold', isDiamond: true},
  {angle: 1.05, baseR: 13, travelR: 14, driftY: -4, size: 1.45, delay: 0.14, tone: 'emerald', isDiamond: false},
  {angle: 1.65, baseR: 13, travelR: 13, driftY: -3, size: 1.5, delay: 0.08, tone: 'gold', isDiamond: false},
  {angle: 2.25, baseR: 15, travelR: 16, driftY: -5, size: 1.65, delay: 0.11, tone: 'emerald', isDiamond: true},
  {angle: 2.85, baseR: 14, travelR: 18, driftY: -7, size: 1.4, delay: 0.03, tone: 'cyan', isDiamond: false},
  {angle: -2.2, baseR: 7, travelR: 21, driftY: -12, size: 1.3, delay: 0.16, tone: 'gold', isDiamond: false},
  {angle: -0.95, baseR: 8, travelR: 22, driftY: -13, size: 1.35, delay: 0.18, tone: 'emerald', isDiamond: true},
  {angle: 0.1, baseR: 9, travelR: 20, driftY: -9, size: 1.3, delay: 0.15, tone: 'gold', isDiamond: false},
  {angle: 2.5, baseR: 10, travelR: 19, driftY: -8, size: 1.35, delay: 0.13, tone: 'emerald', isDiamond: false},
  {angle: -1.55, baseR: 17, travelR: 14, driftY: -14, size: 1.25, delay: 0.2, tone: 'cyan', isDiamond: true},
  {angle: -0.4, baseR: 18, travelR: 17, driftY: -10, size: 1.25, delay: 0.17, tone: 'gold', isDiamond: false},
];

interface WingedMoteSeed {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  tone: 'gold' | 'cyan' | 'emerald';
}

// Coordinates relative to 64x64 compact sigil viewBox center (32, 32)
const STAGE3_MOTES: WingedMoteSeed[] = [
  {x: -20, y: -16, r: 1.75, speed: 2.4, phase: 0.2, tone: 'gold'},
  {x: 20, y: -17, r: 1.65, speed: 2.9, phase: 1.3, tone: 'cyan'},
  {x: 23, y: -6, r: 1.35, speed: 2.1, phase: 2.4, tone: 'emerald'},
  {x: -23, y: -4, r: 1.4, speed: 2.6, phase: 0.9, tone: 'cyan'},
  {x: -19, y: 14, r: 1.65, speed: 2.2, phase: 1.8, tone: 'gold'},
  {x: 21, y: 10, r: 1.8, speed: 2.7, phase: 3.1, tone: 'gold'},
  {x: 11, y: -23, r: 1.3, speed: 3.0, phase: 2.0, tone: 'emerald'},
  {x: -12, y: -22, r: 1.3, speed: 2.5, phase: 0.6, tone: 'gold'},
];

function drawWingedSigilParts(
  ctx: CanvasRenderingContext2D,
  u: number,
  cx: number,
  cy: number,
  params: {
    vis: number;
    t: number;
    orbScale?: number;
    crescentScale?: number;
    wingSpread?: number;
    starScale?: number;
    pendulumExtend?: number;
    motesAlpha?: number;
    radiantBoost?: number;
  }
) {
  const {
    vis,
    t,
    orbScale = 1,
    crescentScale = 1,
    wingSpread = 1,
    starScale = 1,
    pendulumExtend = 1,
    motesAlpha = 1,
    radiantBoost = 0,
  } = params;
  if (vis <= 0.005) return;

  // Match the exact 64x64 compact SVG proportions (centered around x=32, y=32)
  const floatY = Math.sin(t * 2.15) * 1.1 * u;

  ctx.save();
  ctx.globalAlpha *= vis;

  // 1. Soft translucent teal-emerald inner celestial orb (cx=32, cy=30, r=10.2)
  if (orbScale > 0.02) {
    const orbCx = cx;
    const orbCy = cy - 2.0 * u + floatY * 0.5;
    const orbR = 10.2 * u * orbScale;
    const orbGrad = ctx.createRadialGradient(
      orbCx,
      orbCy,
      0.5 * u,
      orbCx,
      orbCy,
      orbR
    );
    orbGrad.addColorStop(0, `rgba(167, 243, 208, ${0.46 + radiantBoost * 0.22})`);
    orbGrad.addColorStop(0.6, `rgba(45, 212, 191, ${0.22 + radiantBoost * 0.14})`);
    orbGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(orbCx, orbCy, orbR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(167, 243, 208, ${0.34 + radiantBoost * 0.25})`;
    ctx.lineWidth = 0.7 * u;
    ctx.beginPath();
    ctx.arc(orbCx, orbCy, orbR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 2. Exact Winged Crescent Cradle + Swept Cyan-Gold Outer Wingtips
  if (crescentScale > 0.04) {
    ctx.save();
    ctx.translate(cx, cy + floatY);
    ctx.scale(crescentScale, crescentScale);
    ctx.translate(-32 * u, -32 * u);

    // Swept lateral cyan-gold wingtips (exact compact SVG paths)
    if (wingSpread > 0.04) {
      ctx.save();
      ctx.translate(32 * u, 32 * u);
      ctx.scale(wingSpread, 0.9 + 0.1 * wingSpread);
      ctx.translate(-32 * u, -32 * u);

      const wingGrad = ctx.createLinearGradient(6 * u, 22 * u, 58 * u, 44 * u);
      wingGrad.addColorStop(0, 'rgba(165, 243, 252, 0.94)');
      wingGrad.addColorStop(0.5, 'rgba(254, 243, 199, 0.9)');
      wingGrad.addColorStop(1, 'rgba(110, 231, 183, 0.88)');
      ctx.fillStyle = wingGrad;

      // Left swept wingtip
      ctx.beginPath();
      ctx.moveTo(6.5 * u, 23.5 * u);
      ctx.bezierCurveTo(11.8 * u, 30.2 * u, 17.5 * u, 36.8 * u, 25.5 * u, 43.2 * u);
      ctx.bezierCurveTo(20.0 * u, 40.4 * u, 13.0 * u, 34.0 * u, 6.5 * u, 23.5 * u);
      ctx.closePath();
      ctx.fill();

      // Right swept wingtip
      ctx.beginPath();
      ctx.moveTo(57.5 * u, 23.5 * u);
      ctx.bezierCurveTo(52.2 * u, 30.2 * u, 46.5 * u, 36.8 * u, 38.5 * u, 43.2 * u);
      ctx.bezierCurveTo(44.0 * u, 40.4 * u, 51.0 * u, 34.0 * u, 57.5 * u, 23.5 * u);
      ctx.closePath();
      ctx.fill();

      // Wingtip luminous diamond glints (amplify during Radiant Pulse)
      const tipSparkAlpha = Math.min(1, 0.45 + 0.35 * Math.sin(t * 4.8) + radiantBoost * 0.55);
      const tipSize = (1.65 + radiantBoost * 1.15) * u;
      ctx.save();
      ctx.globalAlpha *= tipSparkAlpha;
      ctx.fillStyle = '#FFFDF7';
      drawFourPointStar(ctx, 6.5 * u, 23.5 * u, tipSize, tipSize * 0.32);
      ctx.fill();
      drawFourPointStar(ctx, 57.5 * u, 23.5 * u, tipSize, tipSize * 0.32);
      ctx.restore();

      ctx.restore();
    }

    // Symmetrical upward-curving golden crescent horns (exact compact SVG path)
    const hornGrad = ctx.createLinearGradient(14 * u, 13 * u, 50 * u, 50 * u);
    hornGrad.addColorStop(0, '#FFFDF5');
    hornGrad.addColorStop(0.32, '#FDE68A');
    hornGrad.addColorStop(0.78, '#F59E0B');
    hornGrad.addColorStop(1, '#D97706');

    ctx.fillStyle = hornGrad;
    ctx.beginPath();
    ctx.moveTo(18.2 * u, 14.2 * u);
    ctx.bezierCurveTo(11.4 * u, 22.0 * u, 11.0 * u, 33.8 * u, 17.0 * u, 42.4 * u);
    ctx.bezierCurveTo(21.2 * u, 48.2 * u, 27.0 * u, 50.2 * u, 32.0 * u, 50.4 * u);
    ctx.bezierCurveTo(37.0 * u, 50.2 * u, 42.8 * u, 48.2 * u, 47.0 * u, 42.4 * u);
    ctx.bezierCurveTo(53.0 * u, 33.8 * u, 52.6 * u, 22.0 * u, 45.8 * u, 14.2 * u);
    ctx.bezierCurveTo(47.8 * u, 21.6 * u, 46.6 * u, 31.8 * u, 41.8 * u, 38.4 * u);
    ctx.bezierCurveTo(38.5 * u, 42.6 * u, 35.0 * u, 44.2 * u, 32.0 * u, 44.4 * u);
    ctx.bezierCurveTo(29.0 * u, 44.2 * u, 25.5 * u, 42.6 * u, 22.2 * u, 38.4 * u);
    ctx.bezierCurveTo(17.4 * u, 31.8 * u, 16.2 * u, 21.6 * u, 18.2 * u, 14.2 * u);
    ctx.closePath();
    ctx.fill();

    // Subtle ivory-cyan tip shimmer on horns
    ctx.strokeStyle = `rgba(255, 253, 247, ${0.42 + radiantBoost * 0.45})`;
    ctx.lineWidth = 0.55 * u;
    ctx.stroke();

    // Crescent horn tip sparkles during Radiant Pulse
    if (radiantBoost > 0.04) {
      ctx.save();
      ctx.globalAlpha *= radiantBoost;
      ctx.fillStyle = '#A5F3FC';
      drawFourPointStar(ctx, 18.2 * u, 14.2 * u, 2.5 * u * radiantBoost, 0.75 * u);
      ctx.fill();
      drawFourPointStar(ctx, 45.8 * u, 14.2 * u, 2.5 * u * radiantBoost, 0.75 * u);
      ctx.restore();
    }

    ctx.restore();
  }

  // 3. Top micro diamond crest (32, 9.5)
  if (starScale > 0.08) {
    ctx.save();
    ctx.globalAlpha *= Math.min(1, starScale);
    ctx.fillStyle = '#FDE68A';
    drawFourPointStar(ctx, cx, cy - 22.5 * u + floatY * 0.7, 2.35 * u, 0.76 * u);
    ctx.fill();
    ctx.restore();
  }

  // 4. Slender hanging golden pendulum tassel below bottom junction (32, 50.8 -> 62.2)
  if (pendulumExtend > 0.05) {
    ctx.save();
    ctx.globalAlpha *= pendulumExtend;
    const sway = Math.sin(t * 2.15) * 0.03;
    ctx.translate(cx, cy + 18.8 * u + floatY);
    ctx.rotate(sway);

    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.arc(0, 0, 1.15 * u, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 0.95 * u;
    ctx.beginPath();
    ctx.moveTo(0, 1.1 * u);
    ctx.lineTo(0, (1.1 + 3.3 * pendulumExtend) * u);
    ctx.stroke();

    const tipTop = (1.1 + 2.9 * pendulumExtend) * u;
    const tipMid = tipTop + 3.7 * u * pendulumExtend;
    const tipEnd = tipTop + 7.4 * u * pendulumExtend;
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.moveTo(0, tipTop);
    ctx.lineTo(2.0 * u, tipMid);
    ctx.lineTo(0, tipEnd);
    ctx.lineTo(-2.0 * u, tipMid);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 5. Sharp Central White-Gold 4-Point Astral Star Core (32, 30.2)
  if (starScale > 0.02) {
    ctx.save();
    ctx.translate(cx, cy - 1.8 * u + floatY * 0.9);
    ctx.scale(starScale, starScale);

    // Core aura (soft white-gold + cyan during radiant pulse)
    const auraR = (15.5 + radiantBoost * 6.5) * u;
    const coreGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, auraR);
    coreGlow.addColorStop(0, `rgba(255, 253, 247, ${0.72 + radiantBoost * 0.26})`);
    coreGlow.addColorStop(0.35, `rgba(253, 230, 138, ${0.34 + radiantBoost * 0.3})`);
    coreGlow.addColorStop(0.7, `rgba(103, 232, 249, ${0.14 + radiantBoost * 0.26})`);
    coreGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Exact 4-point astral star polygon from compact SVG (16.4 vertical radius, 16.8 horizontal radius, 4.6 inner)
    const starGrad = ctx.createLinearGradient(-14 * u, -16.4 * u, 14 * u, 16.4 * u);
    starGrad.addColorStop(0, '#FFFFFF');
    starGrad.addColorStop(0.48, '#FEF3C7');
    starGrad.addColorStop(1, '#FDE68A');

    ctx.fillStyle = starGrad;
    ctx.beginPath();
    ctx.moveTo(0, -16.4 * u);
    ctx.lineTo(4.6 * u, -4.6 * u);
    ctx.lineTo(16.8 * u, 0);
    ctx.lineTo(4.6 * u, 4.6 * u);
    ctx.lineTo(0, 16.4 * u);
    ctx.lineTo(-4.6 * u, 4.6 * u);
    ctx.lineTo(-16.8 * u, 0);
    ctx.lineTo(-4.6 * u, -4.6 * u);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 0.65 * u;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Center pure white dot
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, (1.45 + radiantBoost * 0.45) * u, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 6. Drifting Gold-Green & Cyan Starlight Motes
  if (motesAlpha > 0.02) {
    for (const mote of STAGE3_MOTES) {
      const tw = 0.45 + 0.55 * Math.sin(t * mote.speed + mote.phase);
      const dx = Math.cos(t * 1.15 + mote.phase) * 1.45 * u;
      const dy = Math.sin(t * 1.45 + mote.phase) * 1.75 * u;
      ctx.save();
      ctx.globalAlpha *= motesAlpha * tw;
      ctx.fillStyle =
        mote.tone === 'gold'
          ? '#FDE68A'
          : mote.tone === 'emerald'
          ? '#34D399'
          : '#67E8F9';
      drawFourPointStar(
        ctx,
        cx + mote.x * u + dx,
        cy + mote.y * u + dy + floatY * 0.4,
        mote.r * u * 1.2,
        mote.r * u * 0.4
      );
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawFullSixSecondFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number
) {
  ctx.clearRect(0, 0, width, height);
  const cx = width * 0.5;
  const cy = height * 0.49;
  const u = Math.min(width, height) / 64;

  // -------------------------------------------------------------------------
  // 1. BLOOM (0.0s - 1.35s): Six curved cyan-gold filaments bloom from center star
  // -------------------------------------------------------------------------
  const bloomIn = smoothstep(0.0, 0.28, t);
  const bloomOut = 1 - smoothstep(1.0, 1.5, t);
  const bloomVis = bloomIn * bloomOut;
  if (bloomVis > 0.005) {
    const bloom = smoothstep(0.04, 1.05, t);
    const corePulse = 0.78 + 0.22 * Math.sin(t * 7.2);
    ctx.save();
    ctx.globalAlpha = bloomVis;

    // Luminous center star bloom aura
    const coreAura = ctx.createRadialGradient(cx, cy - 1.8 * u, 0, cx, cy - 1.8 * u, 18 * u);
    coreAura.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    coreAura.addColorStop(0.32, 'rgba(253, 230, 138, 0.48)');
    coreAura.addColorStop(0.68, 'rgba(103, 232, 249, 0.22)');
    coreAura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = coreAura;
    ctx.beginPath();
    ctx.arc(cx, cy - 1.8 * u, 18 * u * (0.45 + 0.55 * bloom), 0, Math.PI * 2);
    ctx.fill();

    // 6 symmetrical curved cyan-gold energy filaments blooming outward from center star
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3 - Math.PI / 2 + bloom * 0.24;
      const startR = 3.8 * u;
      const endR = (8.5 + 17.5 * bloom) * u;
      const x0 = cx + Math.cos(angle) * startR;
      const y0 = cy - 1.8 * u + Math.sin(angle) * startR;
      const tipAngle = angle + (i % 2 === 0 ? 0.36 : -0.36) * bloom;
      const x2 = cx + Math.cos(tipAngle) * endR;
      const y2 = cy - 1.8 * u + Math.sin(tipAngle) * endR;
      const cpAngle = angle - (i % 2 === 0 ? 0.18 : -0.18);
      const cpR = (startR + endR) * 0.55;
      const x1 = cx + Math.cos(cpAngle) * cpR;
      const y1 = cy - 1.8 * u + Math.sin(cpAngle) * cpR;

      const filGrad = ctx.createLinearGradient(x0, y0, x2, y2);
      filGrad.addColorStop(0, '#FFFDF7');
      filGrad.addColorStop(0.38, '#FDE68A');
      filGrad.addColorStop(0.76, '#67E8F9');
      filGrad.addColorStop(1, 'rgba(103, 232, 249, 0)');

      ctx.strokeStyle = filGrad;
      ctx.lineWidth = (1.55 - 0.35 * bloom) * u;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x1, y1, x2, y2);
      ctx.stroke();
    }

    // Center 4-point star emerging during Bloom
    ctx.fillStyle = '#FFFDF7';
    drawFourPointStar(ctx, cx, cy - 1.8 * u, (6.5 + 5.0 * bloom) * u * corePulse, (2.2 + 1.2 * bloom) * u);
    ctx.fill();

    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // 2. WINGED CRESCENT REVEAL (0.95s - 4.4s) & 3. RADIANT PULSE (4.4s - 5.45s)
  //    (Uses the exact Winged Crescent & 4-Point Star Sigil — NO dark orb!)
  // -------------------------------------------------------------------------
  const sigilReveal = smoothstep(0.88, 1.75, t);
  const sigilFadeOut = 1 - smoothstep(5.0, 5.75, t);
  const sigilVis = sigilReveal * sigilFadeOut;

  if (sigilVis > 0.005) {
    const lockP = smoothstep(0.92, 1.85, t);
    const pulseUp = smoothstep(4.3, 4.82, t);
    const pulseDown = 1 - smoothstep(4.95, 5.55, t);
    const radiantBoost = pulseUp * pulseDown;

    drawWingedSigilParts(ctx, u, cx, cy, {
      vis: sigilVis,
      t,
      orbScale: 0.4 + 0.6 * lockP + radiantBoost * 0.12,
      crescentScale: 0.8 + 0.2 * lockP + radiantBoost * 0.035,
      wingSpread: lockP,
      starScale: 0.55 + 0.45 * lockP + radiantBoost * 0.14,
      pendulumExtend: smoothstep(1.1, 1.95, t),
      motesAlpha: smoothstep(1.25, 2.0, t) * (1 - smoothstep(5.05, 5.65, t)),
      radiantBoost,
    });
  }

  // -------------------------------------------------------------------------
  // 3b. DISSOLVE SPARKLES (4.65s - 6.0s): Scatter tiny starlight sparkles & loop cleanly
  // -------------------------------------------------------------------------
  if (t >= 4.6) {
    const pDisperse = clamp01((t - 4.65) / 1.35);

    for (const part of DISPERSE_PARTICLES) {
      const localP = clamp01((pDisperse - part.delay) / (1 - part.delay));
      if (localP <= 0 || localP >= 1) continue;
      const alpha =
        smoothstep(0.0, 0.2, localP) * (1 - smoothstep(0.45, 1.0, localP));
      if (alpha <= 0.01) continue;

      const dist = (part.baseR + part.travelR * Math.pow(localP, 0.8)) * u * 0.65;
      const px = cx + Math.cos(part.angle) * dist;
      const py = cy - 1.8 * u + Math.sin(part.angle) * dist + part.driftY * localP * u * 0.65;
      const pSize = part.size * u * 0.72 * (1.0 - 0.35 * localP);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle =
        part.tone === 'gold'
          ? '#FDE68A'
          : part.tone === 'emerald'
          ? '#34D399'
          : '#A5F3FC';

      if (part.isDiamond) {
        drawFourPointStar(ctx, px, py, pSize * 1.4, pSize * 0.42);
      } else {
        ctx.beginPath();
        ctx.arc(px, py, pSize * 0.78, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }
  }
}

const COMPACT_MOTES = [
  {x: 12, y: 16, r: 1.8, tone: 'gold', fx: '1.4px', fy: '-2.0px', delay: '0s'},
  {x: 52, y: 15, r: 1.7, tone: 'cyan', fx: '-1.3px', fy: '1.8px', delay: '0.35s'},
  {x: 53, y: 42, r: 1.85, tone: 'gold', fx: '-1.5px', fy: '-1.5px', delay: '0.7s'},
  {x: 13, y: 46, r: 1.65, tone: 'cyan', fx: '1.4px', fy: '-1.6px', delay: '1.05s'},
] as const;

const microDiamond = (cx: number, cy: number, r: number, ir: number) =>
  `M${cx} ${cy - r} L${cx + ir} ${cy - ir} L${cx + r} ${cy} L${cx + ir} ${cy + ir} L${cx} ${cy + r} L${cx - ir} ${cy + ir} L${cx - r} ${cy} L${cx - ir} ${cy - ir} Z`;

export const RaphaelSigilIcon: React.FC<RaphaelSigilIconProps> = ({
  className = '',
  size,
  mode = 'auto',
  isThinking = false,
  isActivating = false,
  isDispersing = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isFullStage =
    mode === 'full' || (mode === 'auto' && typeof size === 'number' && size >= 48);

  const canvasLogicalSize = typeof size === 'number' && size > 0 ? size : 110;

  useEffect(() => {
    if (!isFullStage) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2.5);
    const pxW = Math.round(canvasLogicalSize * dpr);
    const pxH = Math.round(canvasLogicalSize * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false);

    if (prefersReduced) {
      ctx.save();
      ctx.scale(dpr, dpr);
      drawFullSixSecondFrame(ctx, canvasLogicalSize, canvasLogicalSize, 2.8);
      ctx.restore();
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    // Start smoothly at Bloom or jump into Radiant Pulse & Dissolve when answer completes
    let phaseSeconds = isDispersing ? 4.45 : 0.05;

    const renderLoop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const rate = isThinking ? 1.35 : isDispersing ? 1.15 : 1.0;
      phaseSeconds = (phaseSeconds + dt * rate) % CYCLE_SECONDS;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFullSixSecondFrame(ctx, canvasLogicalSize, canvasLogicalSize, phaseSeconds);
      ctx.restore();

      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isFullStage, canvasLogicalSize, isThinking, isDispersing]);

  if (isFullStage) {
    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{width: canvasLogicalSize, height: canvasLogicalSize}}
        className={`inline-block shrink-0 select-none pointer-events-none bg-transparent ${className}`}
      />
    );
  }

  // Compact Header / Topbar Variant (22px pill & 30px modal bar):
  // Holds gracefully in Stage 3 Winged Crescent + 4-Point Star + Pendulum state
  const sizeStyle: React.CSSProperties = {
    ...(typeof size === 'number' ? {width: size, height: size} : {}),
    filter: isThinking
      ? 'drop-shadow(0 0 6px rgba(103, 232, 249, 0.5)) drop-shadow(0 1px 5px rgba(251, 191, 36, 0.55))'
      : 'drop-shadow(0 0 4px rgba(167, 243, 208, 0.28)) drop-shadow(0 1px 3px rgba(251, 191, 36, 0.38))',
  };
  const fallbackSizeClass = !size && !className ? 'w-5 h-5' : className;

  const goldStarGradId = `${uid}-star`;
  const crescentGradId = `${uid}-crescent`;
  const wingGradId = `${uid}-wing`;
  const orbGradId = `${uid}-orb`;

  const stateClasses = [
    isThinking ? 'rx-raphael-thinking' : '',
    isActivating ? 'rx-raphael-activating' : '',
    isDispersing ? 'rx-raphael-dispersing' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      shapeRendering="geometricPrecision"
      style={sizeStyle}
      className={`inline-block shrink-0 overflow-visible select-none pointer-events-none ${stateClasses} ${fallbackSizeClass}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={orbGradId} cx="32" cy="30" r="11" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" stopOpacity="0.46" />
          <stop offset="60%" stopColor="#2DD4BF" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={crescentGradId} x1="14" y1="13" x2="50" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDF5" />
          <stop offset="32%" stopColor="#FDE68A" />
          <stop offset="78%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>

        <linearGradient id={wingGradId} x1="6" y1="22" x2="58" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A5F3FC" stopOpacity="0.92" />
          <stop offset="50%" stopColor="#FEF3C7" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#6EE7B7" stopOpacity="0.85" />
        </linearGradient>

        <linearGradient id={goldStarGradId} x1="18" y1="13" x2="46" y2="47" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#FEF3C7" />
          <stop offset="100%" stopColor="#FDE68A" />
        </linearGradient>
      </defs>

      {/* Translucent teal-emerald center orb */}
      <circle cx="32" cy="30" r="10.2" fill={`url(#${orbGradId})`} stroke="#A7F3D0" strokeOpacity="0.34" strokeWidth="0.7" />

      {/* Winged Crescent Cradle + Swept Cyan-Gold Wingtips */}
      <g className="rx-raphael-svg-center rx-raphael-crescent">
        {/* Swept lateral wingtips */}
        <path
          d="M 6.5 23.5 C 11.8 30.2 17.5 36.8 25.5 43.2 C 20.0 40.4 13.0 34.0 6.5 23.5 Z"
          fill={`url(#${wingGradId})`}
        />
        <path
          d="M 57.5 23.5 C 52.2 30.2 46.5 36.8 38.5 43.2 C 44.0 40.4 51.0 34.0 57.5 23.5 Z"
          fill={`url(#${wingGradId})`}
        />

        {/* Liquid-gold crescent horns */}
        <path
          d="M 18.2 14.2 C 11.4 22.0 11.0 33.8 17.0 42.4 C 21.2 48.2 27.0 50.2 32.0 50.4 C 37.0 50.2 42.8 48.2 47.0 42.4 C 53.0 33.8 52.6 22.0 45.8 14.2 C 47.8 21.6 46.6 31.8 41.8 38.4 C 38.5 42.6 35.0 44.2 32.0 44.4 C 29.0 44.2 25.5 42.6 22.2 38.4 C 17.4 31.8 16.2 21.6 18.2 14.2 Z"
          fill={`url(#${crescentGradId})`}
        />
      </g>

      {/* Top micro diamond crest */}
      <path d={microDiamond(32, 9.5, 2.2, 0.72)} fill="#FDE68A" />

      {/* Slender hanging golden pendulum tassel */}
      <g className="rx-raphael-pendulum">
        <circle cx="32" cy="50.8" r="1.15" fill="#FFFBEB" />
        <line x1="32" y1="51.9" x2="32" y2="55.2" stroke="#FDE68A" strokeWidth="0.95" />
        <polygon points="32,54.8 34.0,58.5 32,62.2 30.0,58.5" fill="#FDE68A" />
      </g>

      {/* Sharp 4-Point Astral Star Core */}
      <g className="rx-raphael-svg-center rx-raphael-star">
        <path
          d="M32 13.8 L36.6 25.6 L48.8 30.2 L36.6 34.8 L32 46.6 L27.4 34.8 L15.2 30.2 L27.4 25.6 Z"
          fill={`url(#${goldStarGradId})`}
          stroke="#FFFFFF"
          strokeOpacity="0.9"
          strokeWidth="0.65"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="30.2" r="1.4" fill="#FFFFFF" />
      </g>

      {/* Floating starlight motes */}
      <g>
        {COMPACT_MOTES.map((mote, idx) => (
          <g
            key={idx}
            className="rx-raphael-mote-box rx-raphael-mote"
            style={
              {
                '--rx-fx': mote.fx,
                '--rx-fy': mote.fy,
                animationDelay: mote.delay,
              } as React.CSSProperties
            }
          >
            <path
              d={microDiamond(mote.x, mote.y, mote.r, mote.r * 0.36)}
              fill={mote.tone === 'gold' ? '#FDE68A' : '#67E8F9'}
            />
          </g>
        ))}
      </g>
    </svg>
  );
};
