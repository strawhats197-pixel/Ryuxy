import React, {useEffect, useId, useRef} from 'react';

interface RaphaelSigilIconProps {
  className?: string;
  size?: number;
  mode?: 'auto' | 'compact' | 'full';
  isThinking?: boolean;
  isActivating?: boolean;
  isDispersing?: boolean;
}

const CYCLE_SECONDS = 7.0;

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
  {angle: -2.55, baseR: 17, travelR: 19, driftY: -12, size: 2.3, delay: 0.0, tone: 'gold', isDiamond: true},
  {angle: -1.9, baseR: 15, travelR: 22, driftY: -15, size: 1.9, delay: 0.06, tone: 'emerald', isDiamond: false},
  {angle: -1.25, baseR: 18, travelR: 20, driftY: -16, size: 2.2, delay: 0.04, tone: 'gold', isDiamond: true},
  {angle: -0.65, baseR: 16, travelR: 25, driftY: -13, size: 2.4, delay: 0.09, tone: 'emerald', isDiamond: true},
  {angle: -0.15, baseR: 19, travelR: 21, driftY: -9, size: 1.7, delay: 0.12, tone: 'cyan', isDiamond: false},
  {angle: 0.45, baseR: 17, travelR: 22, driftY: -8, size: 2.1, delay: 0.05, tone: 'gold', isDiamond: true},
  {angle: 1.05, baseR: 16, travelR: 18, driftY: -6, size: 1.8, delay: 0.14, tone: 'emerald', isDiamond: false},
  {angle: 1.65, baseR: 15, travelR: 17, driftY: -5, size: 1.9, delay: 0.08, tone: 'gold', isDiamond: false},
  {angle: 2.25, baseR: 18, travelR: 20, driftY: -7, size: 2.0, delay: 0.11, tone: 'emerald', isDiamond: true},
  {angle: 2.85, baseR: 16, travelR: 23, driftY: -10, size: 1.7, delay: 0.03, tone: 'cyan', isDiamond: false},
  {angle: -2.2, baseR: 8, travelR: 28, driftY: -18, size: 1.5, delay: 0.16, tone: 'gold', isDiamond: false},
  {angle: -0.95, baseR: 10, travelR: 30, driftY: -20, size: 1.6, delay: 0.18, tone: 'emerald', isDiamond: true},
  {angle: 0.1, baseR: 11, travelR: 27, driftY: -14, size: 1.5, delay: 0.15, tone: 'gold', isDiamond: false},
  {angle: 2.5, baseR: 12, travelR: 25, driftY: -12, size: 1.6, delay: 0.13, tone: 'emerald', isDiamond: false},
  {angle: -1.55, baseR: 21, travelR: 18, driftY: -21, size: 1.4, delay: 0.2, tone: 'cyan', isDiamond: true},
  {angle: -0.4, baseR: 22, travelR: 22, driftY: -16, size: 1.4, delay: 0.17, tone: 'gold', isDiamond: false},
];

interface WingedMoteSeed {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  tone: 'gold' | 'cyan' | 'emerald';
}

const STAGE3_MOTES: WingedMoteSeed[] = [
  {x: 24, y: -22, r: 1.7, speed: 2.4, phase: 0.2, tone: 'gold'},
  {x: 33, y: -15, r: 1.4, speed: 2.9, phase: 1.3, tone: 'cyan'},
  {x: 37, y: -26, r: 1.25, speed: 2.1, phase: 2.4, tone: 'emerald'},
  {x: -29, y: -18, r: 1.45, speed: 2.6, phase: 0.9, tone: 'cyan'},
  {x: -35, y: 12, r: 1.35, speed: 2.2, phase: 1.8, tone: 'gold'},
  {x: 28, y: 18, r: 1.55, speed: 2.7, phase: 3.1, tone: 'gold'},
  {x: 16, y: -33, r: 1.2, speed: 3.0, phase: 2.0, tone: 'emerald'},
  {x: -18, y: -31, r: 1.2, speed: 2.5, phase: 0.6, tone: 'gold'},
];

function drawWingedSigilParts(
  ctx: CanvasRenderingContext2D,
  s: number,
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
  } = params;
  if (vis <= 0.005) return;

  const floatY = Math.sin((t - 2.2) * 2.35) * 1.35 * s;
  const shimmer = 0.88 + 0.12 * Math.sin(t * 4.2);
  const centerY = cy - 2.0 * s + floatY;

  ctx.save();
  ctx.globalAlpha *= vis;

  // 1. Soft translucent teal-emerald inner celestial orb
  if (orbScale > 0.02) {
    const orbR = 14.2 * s * orbScale;
    const orbGrad = ctx.createRadialGradient(
      cx - 2.5 * s,
      centerY - 3 * s,
      1 * s,
      cx,
      centerY,
      orbR
    );
    orbGrad.addColorStop(0, 'rgba(167, 243, 208, 0.34)');
    orbGrad.addColorStop(0.55, 'rgba(45, 212, 191, 0.16)');
    orbGrad.addColorStop(1, 'rgba(16, 185, 129, 0.03)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(cx, centerY, orbR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(167, 243, 208, 0.34)';
    ctx.lineWidth = 0.8 * s;
    ctx.beginPath();
    ctx.arc(cx, centerY, orbR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 2. Swept Cyan-Gold Outer Wingtips with subtle wingtip sparkle
  if (wingSpread > 0.05) {
    ctx.save();
    ctx.translate(cx, cy + floatY);
    ctx.scale(wingSpread, 0.92 + 0.08 * wingSpread);

    for (const dir of [-1, 1] as const) {
      const tipX = dir * 38.5 * s;
      const tipY = -8.5 * s;
      const wingGrad = ctx.createLinearGradient(dir * 10 * s, 14 * s, tipX, tipY);
      wingGrad.addColorStop(0, 'rgba(254, 243, 199, 0.88)');
      wingGrad.addColorStop(0.55, 'rgba(253, 230, 138, 0.68)');
      wingGrad.addColorStop(0.82, 'rgba(103, 232, 249, 0.62)');
      wingGrad.addColorStop(1, 'rgba(167, 243, 208, 0.9)');

      ctx.fillStyle = wingGrad;
      ctx.beginPath();
      ctx.moveTo(dir * 9.5 * s, 15.5 * s);
      ctx.quadraticCurveTo(dir * 25.5 * s, 9.5 * s, tipX, tipY);
      ctx.quadraticCurveTo(dir * 23.0 * s, 3.2 * s, dir * 13.0 * s, 10.5 * s);
      ctx.closePath();
      ctx.fill();

      // Secondary lower feather sweep
      ctx.fillStyle = 'rgba(253, 230, 138, 0.42)';
      ctx.beginPath();
      ctx.moveTo(dir * 7.5 * s, 18.0 * s);
      ctx.quadraticCurveTo(dir * 21.5 * s, 15.5 * s, dir * 32.0 * s, 2.5 * s);
      ctx.quadraticCurveTo(dir * 20.0 * s, 11.5 * s, dir * 10.5 * s, 15.5 * s);
      ctx.closePath();
      ctx.fill();

      // Tiny 4-point wingtip sparkle
      const sparkAlpha = 0.55 + 0.45 * Math.sin(t * 5.2 + (dir > 0 ? 1.4 : 0));
      ctx.save();
      ctx.globalAlpha *= sparkAlpha * shimmer;
      ctx.fillStyle = '#FFFDF7';
      drawFourPointStar(ctx, tipX * 0.94, tipY + 0.8 * s, 2.8 * s, 0.85 * s);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // 3. Symmetrical Tapered Liquid-Gold Crescent Horns
  if (crescentScale > 0.05) {
    ctx.save();
    ctx.translate(cx, cy + floatY);
    ctx.scale(crescentScale, crescentScale);

    const hornGrad = ctx.createLinearGradient(0, -24 * s, 0, 23 * s);
    hornGrad.addColorStop(0, '#FFFDF5');
    hornGrad.addColorStop(0.28, '#FDE68A');
    hornGrad.addColorStop(0.75, '#F59E0B');
    hornGrad.addColorStop(1, '#D97706');

    ctx.fillStyle = hornGrad;
    ctx.beginPath();
    // Outer arc left-to-right
    ctx.moveTo(-20.5 * s, -22.5 * s);
    ctx.bezierCurveTo(-29.5 * s, -10.0 * s, -29.0 * s, 8.5 * s, -17.0 * s, 17.8 * s);
    ctx.bezierCurveTo(-9.5 * s, 22.8 * s, -3.5 * s, 23.6 * s, 0, 23.8 * s);
    ctx.bezierCurveTo(3.5 * s, 23.6 * s, 9.5 * s, 22.8 * s, 17.0 * s, 17.8 * s);
    ctx.bezierCurveTo(29.0 * s, 8.5 * s, 29.5 * s, -10.0 * s, 20.5 * s, -22.5 * s);
    // Inner arc right-to-left
    ctx.bezierCurveTo(23.5 * s, -10.5 * s, 21.8 * s, 4.5 * s, 13.5 * s, 12.2 * s);
    ctx.bezierCurveTo(8.5 * s, 16.5 * s, 3.8 * s, 17.8 * s, 0, 18.0 * s);
    ctx.bezierCurveTo(-3.8 * s, 17.8 * s, -8.5 * s, 16.5 * s, -13.5 * s, 12.2 * s);
    ctx.bezierCurveTo(-21.8 * s, 4.5 * s, -23.5 * s, -10.5 * s, -20.5 * s, -22.5 * s);
    ctx.closePath();
    ctx.fill();

    // Specular ivory inner rim highlight
    ctx.strokeStyle = 'rgba(255, 253, 247, 0.78)';
    ctx.lineWidth = 0.8 * s;
    ctx.beginPath();
    ctx.moveTo(-20.2 * s, -21.2 * s);
    ctx.bezierCurveTo(-24.8 * s, -9.2 * s, -23.5 * s, 6.2 * s, -14.2 * s, 14.5 * s);
    ctx.bezierCurveTo(-8.0 * s, 19.6 * s, -2.5 * s, 20.6 * s, 0, 20.8 * s);
    ctx.bezierCurveTo(2.5 * s, 20.6 * s, 8.0 * s, 19.6 * s, 14.2 * s, 14.5 * s);
    ctx.bezierCurveTo(23.5 * s, 6.2 * s, 24.8 * s, -9.2 * s, 20.2 * s, -21.2 * s);
    ctx.stroke();

    ctx.restore();
  }

  // 4. Slender Golden Pendulum Tassel below the bottom junction
  if (pendulumExtend > 0.05) {
    ctx.save();
    ctx.globalAlpha *= pendulumExtend;
    const sway = Math.sin(t * 2.1) * 0.035;
    ctx.translate(cx, cy + 23.6 * s + floatY);
    ctx.rotate(sway);

    // Clasp ring bead
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.arc(0, 0.8 * s, 1.45 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 0.7 * s;
    ctx.stroke();

    // Filament stem
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.88)';
    ctx.lineWidth = 0.9 * s;
    ctx.beginPath();
    ctx.moveTo(0, 2.2 * s);
    ctx.lineTo(0, 7.0 * s * pendulumExtend);
    ctx.stroke();

    // Faceted pendulum spear tassel
    const tipStart = 6.6 * s * pendulumExtend;
    const tipEnd = tipStart + 10.2 * s * pendulumExtend;
    const tipMid = tipStart + 3.4 * s * pendulumExtend;
    const tasselGrad = ctx.createLinearGradient(0, tipStart, 0, tipEnd);
    tasselGrad.addColorStop(0, '#FFFDF7');
    tasselGrad.addColorStop(0.45, '#FDE68A');
    tasselGrad.addColorStop(1, '#D97706');
    ctx.fillStyle = tasselGrad;
    ctx.beginPath();
    ctx.moveTo(0, tipStart);
    ctx.lineTo(2.3 * s, tipMid);
    ctx.lineTo(0, tipEnd);
    ctx.lineTo(-2.3 * s, tipMid);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 5. Top Diamond Drop Crest
  if (starScale > 0.05) {
    ctx.save();
    ctx.globalAlpha *= starScale;
    ctx.fillStyle = '#FDE68A';
    drawFourPointStar(ctx, cx, cy - 30.0 * s + floatY * 0.7, 3.0 * s, 0.95 * s);
    ctx.fill();
    ctx.restore();
  }

  // 6. Sharp Central White-Gold 4-Point Astral Star
  if (starScale > 0.02) {
    ctx.save();
    ctx.translate(cx, centerY);
    ctx.scale(starScale, starScale);

    // Soft core aura
    const coreGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, 18 * s);
    coreGlow.addColorStop(0, 'rgba(255, 253, 247, 0.72)');
    coreGlow.addColorStop(0.35, 'rgba(253, 230, 138, 0.34)');
    coreGlow.addColorStop(0.7, 'rgba(103, 232, 249, 0.14)');
    coreGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 18 * s, 0, Math.PI * 2);
    ctx.fill();

    // Subtle hairline cardinal crosshairs
    ctx.strokeStyle = 'rgba(255, 253, 247, 0.48)';
    ctx.lineWidth = 0.75 * s;
    ctx.beginPath();
    ctx.moveTo(0, -25.5 * s);
    ctx.lineTo(0, 25.5 * s);
    ctx.moveTo(-28.0 * s, 0);
    ctx.lineTo(28.0 * s, 0);
    ctx.stroke();

    // Faceted 4-point star
    const oR = 20.5 * s;
    const iR = 5.2 * s;
    const starGrad = ctx.createLinearGradient(-oR * 0.6, -oR * 0.6, oR * 0.6, oR * 0.6);
    starGrad.addColorStop(0, '#FFFFFF');
    starGrad.addColorStop(0.45, '#FEF3C7');
    starGrad.addColorStop(0.85, '#FDE68A');
    starGrad.addColorStop(1, '#A5F3FC');

    ctx.fillStyle = starGrad;
    drawFourPointStar(ctx, 0, 0, oR, iR);
    ctx.fill();

    // Subtle dark-gold lower facet shading for crisp 3D depth
    ctx.fillStyle = 'rgba(217, 119, 6, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(iR, iR);
    ctx.lineTo(0, oR);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(oR, 0);
    ctx.lineTo(iR, iR);
    ctx.closePath();
    ctx.fill();

    // Center white glint diamond
    ctx.fillStyle = '#FFFFFF';
    drawFourPointStar(ctx, 0, 0, 5.2 * s, 1.8 * s);
    ctx.fill();

    ctx.restore();
  }

  // 7. Drifting Gold & Cyan Starlight Motes
  if (motesAlpha > 0.02) {
    for (const mote of STAGE3_MOTES) {
      const tw = 0.42 + 0.58 * Math.sin(t * mote.speed + mote.phase);
      const dx = Math.cos(t * 1.1 + mote.phase) * 1.8 * s;
      const dy = Math.sin(t * 1.4 + mote.phase) * 2.2 * s;
      ctx.save();
      ctx.globalAlpha *= motesAlpha * tw;
      ctx.fillStyle =
        mote.tone === 'gold'
          ? '#FDE68A'
          : mote.tone === 'emerald'
          ? '#6EE7B7'
          : '#A5F3FC';
      drawFourPointStar(
        ctx,
        cx + mote.x * s + dx,
        cy + mote.y * s + dy + floatY * 0.4,
        mote.r * s * 1.5,
        mote.r * s * 0.48
      );
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawFullSevenSecondFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number
) {
  ctx.clearRect(0, 0, width, height);
  const cx = width * 0.5;
  const cy = height * 0.49;
  const s = Math.min(width, height) / 100;

  // -------------------------------------------------------------------------
  // STAGE 1 (0.0s - 1.2s): Cyan-Gold Filament Bloom
  // -------------------------------------------------------------------------
  const s1In = smoothstep(0.0, 0.25, t);
  const s1Out = 1 - smoothstep(1.0, 1.48, t);
  const s1Vis = s1In * s1Out;
  if (s1Vis > 0.005) {
    const bloom = smoothstep(0.04, 0.92, t);
    const corePulse = 0.72 + 0.28 * Math.sin(t * 7.5);
    ctx.save();
    ctx.globalAlpha = s1Vis;

    // Bright glowing white-gold core + radial bloom
    const coreAura = ctx.createRadialGradient(cx, cy, 0, cx, cy, 24 * s);
    coreAura.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    coreAura.addColorStop(0.28, 'rgba(253, 230, 138, 0.48)');
    coreAura.addColorStop(0.62, 'rgba(103, 232, 249, 0.22)');
    coreAura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = coreAura;
    ctx.beginPath();
    ctx.arc(cx, cy, 24 * s * (0.45 + 0.55 * bloom), 0, Math.PI * 2);
    ctx.fill();

    // Thin broken golden halo around core
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.35 + t * 0.85);
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.82)';
    ctx.lineWidth = 1.25 * s;
    const haloR = (10 + 7.5 * bloom) * s;
    for (let k = 0; k < 3; k++) {
      const a0 = (k * Math.PI * 2) / 3 + 0.15;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, a0, a0 + 1.35);
      ctx.stroke();
    }
    ctx.restore();

    // 6 symmetrical curved cyan-gold energy filaments blooming outward
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3 - Math.PI / 2 + bloom * 0.22;
      const startR = 6.2 * s;
      const endR = (12 + 23 * bloom) * s;
      const x0 = cx + Math.cos(angle) * startR;
      const y0 = cy + Math.sin(angle) * startR;
      const tipAngle = angle + (i % 2 === 0 ? 0.34 : -0.34) * bloom;
      const x2 = cx + Math.cos(tipAngle) * endR;
      const y2 = cy + Math.sin(tipAngle) * endR;
      const cpAngle = angle - (i % 2 === 0 ? 0.16 : -0.16);
      const cpR = (startR + endR) * 0.54;
      const x1 = cx + Math.cos(cpAngle) * cpR;
      const y1 = cy + Math.sin(cpAngle) * cpR;

      const filGrad = ctx.createLinearGradient(x0, y0, x2, y2);
      filGrad.addColorStop(0, '#FFFDF7');
      filGrad.addColorStop(0.38, '#FDE68A');
      filGrad.addColorStop(0.76, '#67E8F9');
      filGrad.addColorStop(1, 'rgba(103, 232, 249, 0)');

      ctx.strokeStyle = filGrad;
      ctx.lineWidth = (2.1 - 0.5 * bloom) * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x1, y1, x2, y2);
      ctx.stroke();
    }

    // Glowing white-gold scalloped starburst center
    ctx.fillStyle = '#FFFFFF';
    drawFourPointStar(ctx, cx, cy, 8.8 * s * corePulse, 4.2 * s);
    ctx.fill();
    drawFourPointStar(ctx, cx, cy, 8.4 * s * corePulse, 4.0 * s, Math.PI / 4);
    ctx.fill();

    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // STAGE 2 (1.2s - 2.2s): Golden Crescent Sweep + Downward Apex Arrow
  // -------------------------------------------------------------------------
  const s2In = smoothstep(1.05, 1.38, t);
  const s2Out = 1 - smoothstep(2.05, 2.38, t);
  const s2Vis = s2In * s2Out;
  if (s2Vis > 0.005) {
    const p2 = clamp01((t - 1.15) / 1.05);
    ctx.save();
    ctx.globalAlpha = s2Vis;

    // Sweeping golden outer arc trails swirling inward into crescent
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p2 * 2.25);
    const ringGrad = ctx.createLinearGradient(-26 * s, -26 * s, 26 * s, 26 * s);
    ringGrad.addColorStop(0, '#FFFDF7');
    ringGrad.addColorStop(0.5, '#FDE68A');
    ringGrad.addColorStop(1, 'rgba(103, 232, 249, 0)');
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = (2.2 - 0.8 * p2) * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, (29 - 6 * p2) * s, -0.35, Math.PI * 0.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, (26 - 4 * p2) * s, Math.PI * 0.82, Math.PI * 1.95);
    ctx.stroke();
    ctx.restore();

    // Downward apex pointer arrow (matching 00:01)
    const arrowY = cy - (39 - 9 * p2) * s;
    const arrowAlpha = 1 - smoothstep(0.7, 1.0, p2);
    if (arrowAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha *= arrowAlpha;
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 1.2 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, arrowY - 5 * s);
      ctx.lineTo(cx, arrowY + 2 * s);
      ctx.moveTo(cx - 2.6 * s, arrowY - 0.8 * s);
      ctx.lineTo(cx, arrowY + 2.4 * s);
      ctx.lineTo(cx + 2.6 * s, arrowY - 0.8 * s);
      ctx.stroke();
      ctx.restore();
    }

    // Swelling golden crescent bowl & emerging 4-point star
    drawWingedSigilParts(ctx, s, cx, cy, {
      vis: smoothstep(0.15, 0.95, p2),
      t,
      orbScale: smoothstep(0.25, 1.0, p2),
      crescentScale: 0.82 + 0.18 * p2,
      wingSpread: smoothstep(0.45, 1.0, p2) * 0.75,
      starScale: 0.45 + 0.55 * smoothstep(0.2, 1.0, p2),
      pendulumExtend: smoothstep(0.65, 1.0, p2) * 0.5,
      motesAlpha: 0.4,
    });

    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // STAGE 3 (2.2s - 4.8s): Winged Sigil & Pendulum Lock
  // -------------------------------------------------------------------------
  const s3In = smoothstep(2.05, 2.35, t);
  const s3Out = 1 - smoothstep(4.65, 4.98, t);
  const s3Vis = s3In * s3Out;
  if (s3Vis > 0.005) {
    const fold = smoothstep(4.62, 5.02, t);
    drawWingedSigilParts(ctx, s, cx, cy, {
      vis: s3Vis,
      t,
      orbScale: 1,
      crescentScale: 1 - 0.14 * fold,
      wingSpread: 1 - fold,
      starScale: 1 - 0.85 * fold,
      pendulumExtend: 1 - fold,
      motesAlpha: 1 - fold * 0.6,
    });
  }

  // -------------------------------------------------------------------------
  // STAGE 4 (4.8s - 6.0s): Eclipsed Golden Ring Spin around Dark Glossy Orb
  // -------------------------------------------------------------------------
  const s4In = smoothstep(4.68, 5.02, t);
  const s4Out = 1 - smoothstep(5.82, 6.18, t);
  const s4Vis = s4In * s4Out;
  if (s4Vis > 0.005) {
    const p4 = clamp01((t - 4.8) / 1.2);
    const spin = p4 * Math.PI * 3.1;
    const orbR = 19.2 * s;
    const ringR = 21.8 * s;

    ctx.save();
    ctx.globalAlpha = s4Vis;

    // Dark glossy obsidian center orb
    const darkGrad = ctx.createRadialGradient(
      cx - 5 * s,
      cy - 6 * s,
      2 * s,
      cx,
      cy,
      orbR
    );
    darkGrad.addColorStop(0, 'rgba(42, 58, 56, 0.92)');
    darkGrad.addColorStop(0.45, 'rgba(9, 14, 15, 0.97)');
    darkGrad.addColorStop(0.88, 'rgba(3, 5, 7, 0.98)');
    darkGrad.addColorStop(1, 'rgba(253, 230, 138, 0.25)');
    ctx.fillStyle = darkGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, orbR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle internal curved light reflection inside dark orb
    ctx.strokeStyle = 'rgba(209, 250, 229, 0.22)';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    ctx.arc(cx, cy, orbR * 0.72, -2.4 + spin * 0.2, -1.25 + spin * 0.2);
    ctx.stroke();

    // Two thick tapered spinning white-gold eclipse crescent arcs (00:05)
    for (let arcIdx = 0; arcIdx < 2; arcIdx++) {
      const baseTheta = spin + arcIdx * Math.PI;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(baseTheta);

      const arcGrad = ctx.createLinearGradient(0, -ringR, ringR, 0);
      arcGrad.addColorStop(0, '#FFFDF7');
      arcGrad.addColorStop(0.5, '#FDE68A');
      arcGrad.addColorStop(1, 'rgba(245, 158, 11, 0.15)');

      ctx.fillStyle = arcGrad;
      ctx.beginPath();
      ctx.arc(0, 0, ringR + 2.8 * s, -Math.PI * 0.62, Math.PI * 0.12, false);
      ctx.arc(0, 0, ringR - 1.2 * s, Math.PI * 0.12, -Math.PI * 0.62, true);
      ctx.closePath();
      ctx.fill();

      // Trailing thin outer sparkle filament
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.68)';
      ctx.lineWidth = 0.85 * s;
      ctx.beginPath();
      ctx.arc(0, 0, ringR + 3.6 * s, -Math.PI * 0.85, -Math.PI * 0.28);
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // STAGE 5 (6.0s - 7.0s): Starlight Disperse into Gold & Emerald Motes
  // -------------------------------------------------------------------------
  if (t >= 5.88 && t <= 7.0) {
    const p5 = clamp01((t - 5.9) / 1.1);
    const arcFade = 1 - smoothstep(0.0, 0.34, p5);

    if (arcFade > 0.01) {
      ctx.save();
      ctx.globalAlpha = arcFade * 0.72;
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 1.0 * s;
      ctx.beginPath();
      ctx.arc(cx, cy, (21 + 8 * p5) * s, -1.9, -0.5);
      ctx.stroke();
      ctx.strokeStyle = '#6EE7B7';
      ctx.beginPath();
      ctx.arc(cx, cy, (20 + 7 * p5) * s, 1.1, 2.35);
      ctx.stroke();
      ctx.restore();
    }

    for (const part of DISPERSE_PARTICLES) {
      const localP = clamp01((p5 - part.delay) / (1 - part.delay));
      if (localP <= 0 || localP >= 1) continue;
      const alpha =
        smoothstep(0.0, 0.18, localP) * (1 - smoothstep(0.45, 1.0, localP));
      if (alpha <= 0.01) continue;

      const dist = (part.baseR + part.travelR * Math.pow(localP, 0.78)) * s;
      const px = cx + Math.cos(part.angle) * dist;
      const py = cy + Math.sin(part.angle) * dist + part.driftY * localP * s;
      const pSize = part.size * s * (1.0 - 0.35 * localP);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle =
        part.tone === 'gold'
          ? '#FDE68A'
          : part.tone === 'emerald'
          ? '#34D399'
          : '#A5F3FC';

      if (part.isDiamond) {
        drawFourPointStar(ctx, px, py, pSize * 1.45, pSize * 0.42);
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
      drawFullSevenSecondFrame(ctx, canvasLogicalSize, canvasLogicalSize, 3.2);
      ctx.restore();
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    // Start smoothly at Stage 1 or jump softly into Stage 5 when answer finishes
    let phaseSeconds = isDispersing ? 5.95 : 0.05;

    const renderLoop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      const rate = isThinking ? 1.45 : isDispersing ? 1.2 : 1.0;
      phaseSeconds = (phaseSeconds + dt * rate) % CYCLE_SECONDS;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFullSevenSecondFrame(ctx, canvasLogicalSize, canvasLogicalSize, phaseSeconds);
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
