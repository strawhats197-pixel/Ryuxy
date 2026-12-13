import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {Directory, Filesystem} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import {getFirebaseIdToken} from '../lib/firebase';
import {apiUrl, getLevelTitle, getNextLevelMilestoneTitle, hasConfiguredCloudBackend} from './appMeta';
import {
  COLLECTOR_EMBLEMS,
  CollectorEmblemKey,
  getLevelEmblemKeyForLevel,
} from './collectorEmblems';
import {getCrestImagePath} from './crestEmblems';
import {getWaveEvolutionProfile, type GlobalPrestigeBadge} from './part2Logic';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  asymmetricRectPath(ctx, x, y, w, h, r, r, r, r);
}

function asymmetricRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tl: number,
  tr: number,
  br: number,
  bl: number
) {
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.trim().split(/\s+/);
  let line = '';
  let linesDrawn = 0;
  let curY = y;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      linesDrawn += 1;
      if (linesDrawn >= maxLines) {
        const trimmed = `${line.slice(0, Math.max(0, line.length - 3))}...`;
        ctx.fillText(trimmed, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function loadImageElementFromUrl(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not convert blob to Data URL'));
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

function blobToBase64Payload(blob: Blob): Promise<string> {
  return blobToDataUrl(blob).then((dataUrl) => {
    const commaIdx = dataUrl.indexOf(',');
    return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  });
}

async function loadImageSafe(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return null;
  const trimmed = src.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return loadImageElementFromUrl(trimmed);
  }

  // On native Android/iOS, fetch via CapacitorHttp so remote CDNs never taint canvas
  if (Capacitor.isNativePlatform() && /^https?:\/\//i.test(trimmed)) {
    try {
      const resp = await CapacitorHttp.get({
        url: trimmed,
        headers: {Accept: 'image/*,*/*;q=0.8'},
        responseType: 'blob',
        connectTimeout: 6500,
        readTimeout: 6500,
      });
      if (resp.status >= 200 && resp.status < 300 && typeof resp.data === 'string' && resp.data) {
        const mimeHeader =
          (resp.headers?.['Content-Type'] || resp.headers?.['content-type'] || 'image/jpeg')
            .split(';')[0]
            .trim() || 'image/jpeg';
        const dataUri = resp.data.startsWith('data:')
          ? resp.data
          : `data:${mimeHeader.startsWith('image/') ? mimeHeader : 'image/jpeg'};base64,${resp.data}`;
        const loaded = await loadImageElementFromUrl(dataUri);
        if (loaded) return loaded;
      }
    } catch {
      // Fall through cleanly
    }
  }

  // On web, try fetch -> data URL (with backend proxy fallback if configured) to avoid canvas taint
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const res = await fetch(trimmed, {signal: AbortSignal.timeout(4500)});
      if (res.ok) {
        const b = await res.blob();
        const dataUri = await blobToDataUrl(b);
        const loaded = await loadImageElementFromUrl(dataUri);
        if (loaded) return loaded;
      }
    } catch {
      if (hasConfiguredCloudBackend()) {
        try {
          const proxyUrl = apiUrl(`/api/manga/image-proxy?url=${encodeURIComponent(trimmed)}`);
          const token = await getFirebaseIdToken();
          const res = await fetch(proxyUrl, {
            headers: token ? {Authorization: `Bearer ${token}`} : undefined,
            signal: AbortSignal.timeout(5000),
          });
          if (res.ok) {
            const b = await res.blob();
            const dataUri = await blobToDataUrl(b);
            const loaded = await loadImageElementFromUrl(dataUri);
            if (loaded) return loaded;
          }
        } catch {
          // ignore
        }
      }
    }
  }

  return loadImageElementFromUrl(trimmed);
}

function drawObsidianBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#090A0F');
  bg.addColorStop(0.5, '#11131D');
  bg.addColorStop(1, '#08090D');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const crimsonGlow = ctx.createRadialGradient(w * 0.85, h * 0.14, 30, w * 0.85, h * 0.14, 520);
  crimsonGlow.addColorStop(0, 'rgba(229, 9, 20, 0.28)');
  crimsonGlow.addColorStop(1, 'rgba(229, 9, 20, 0)');
  ctx.fillStyle = crimsonGlow;
  ctx.fillRect(0, 0, w, h);

  const violetGlow = ctx.createRadialGradient(w * 0.15, h * 0.86, 30, w * 0.15, h * 0.86, 460);
  violetGlow.addColorStop(0, 'rgba(139, 92, 246, 0.18)');
  violetGlow.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = violetGlow;
  ctx.fillRect(0, 0, w, h);

  // Outer crimson frame
  ctx.strokeStyle = 'rgba(229, 9, 20, 0.35)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, 36, 36, w - 72, h - 72, 34);
  ctx.stroke();

  // Header brand
  ctx.fillStyle = '#E50914';
  roundRectPath(ctx, 76, 76, 18, 44, 6);
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 32px Montserrat, system-ui, sans-serif';
  ctx.fillText('RYUXY', 110, 110);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 18px Montserrat, system-ui, sans-serif';
  ctx.fillText('ASTRAL VAULT CHRONICLE', 238, 108);

  // Watermark footer
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 20px Montserrat, system-ui, sans-serif';
  ctx.fillText('TRACKED ON RYUXY • ANIME • MANGA • CINEMA', 76, h - 74);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate share card image.'));
    }, 'image/png');
  });
}

function drawFourPointSparkle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  alpha = 0.85
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.quadraticCurveTo(cx + size * 0.14, cy - size * 0.14, cx + size, cy);
  ctx.quadraticCurveTo(cx + size * 0.14, cy + size * 0.14, cx, cy + size);
  ctx.quadraticCurveTo(cx - size * 0.14, cy + size * 0.14, cx - size, cy);
  ctx.quadraticCurveTo(cx - size * 0.14, cy - size * 0.14, cx, cy - size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCoverFitImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width || w;
  const ih = img.naturalHeight || img.height || h;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function drawCollectorBackdropDetails(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  serialStamp: string,
  accentA = '#D4AF37',
  accentB = '#A855F7'
) {
  // Diagonal volumetric spotlight ("god-rays")
  ctx.save();
  const rayA = ctx.createLinearGradient(0, 0, w * 0.85, h * 0.65);
  rayA.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
  rayA.addColorStop(0.35, 'rgba(245, 230, 196, 0.025)');
  rayA.addColorStop(1, 'rgba(5, 6, 10, 0)');
  ctx.fillStyle = rayA;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.62, 0);
  ctx.lineTo(w, h * 0.55);
  ctx.lineTo(w * 0.32, h * 0.85);
  ctx.closePath();
  ctx.fill();

  // Subtle geometric astrolabe linework
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.44, 410, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `${accentA}24`;
  ctx.beginPath();
  ctx.ellipse(w * 0.52, h * 0.46, 560, 260, -0.28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `${accentB}1E`;
  ctx.beginPath();
  ctx.ellipse(w * 0.48, h * 0.52, 620, 320, 0.24, 0, Math.PI * 2);
  ctx.stroke();

  // Corner registration crop-marks (+)
  const cropOffsets: [number, number][] = [
    [34, 34],
    [w - 34, 34],
    [34, h - 34],
    [w - 34, h - 34],
  ];
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.26)';
  ctx.lineWidth = 1.6;
  for (const [cx, cy] of cropOffsets) {
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy);
    ctx.lineTo(cx + 10, cy);
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx, cy + 10);
    ctx.stroke();
  }

  // Micro-engraved collector serial stamp
  ctx.fillStyle = 'rgba(248, 250, 252, 0.34)';
  ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(serialStamp, w - 58, 42);
  ctx.restore();
}

function drawDoubleBevelBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  outerColor: string,
  innerColor = 'rgba(255, 255, 255, 0.14)'
) {
  ctx.save();
  ctx.strokeStyle = outerColor;
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.stroke();
  ctx.strokeStyle = innerColor;
  ctx.lineWidth = 1;
  roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, Math.max(4, r - 4));
  ctx.stroke();
  ctx.restore();
}

function drawThreeRingMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  colorA: string,
  colorB: string,
  colorC: string,
  img: HTMLImageElement | null,
  fallbackText: string
) {
  // Outer aura bloom
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius + 58);
  halo.addColorStop(0, `${colorA}55`);
  halo.addColorStop(0.55, `${colorB}30`);
  halo.addColorStop(1, 'rgba(5, 6, 10, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 58, 0, Math.PI * 2);
  ctx.fill();

  // Ring 1 (outer hairline)
  ctx.save();
  ctx.strokeStyle = `${colorC}66`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 16, 0, Math.PI * 2);
  ctx.stroke();

  // Ring 2 (iridescent metallic bezel)
  const bezel = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  bezel.addColorStop(0, colorA);
  bezel.addColorStop(0.42, '#F8FAFC');
  bezel.addColorStop(0.75, colorB);
  bezel.addColorStop(1, colorC);
  ctx.fillStyle = bezel;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 8, 0, Math.PI * 2);
  ctx.fill();

  // Ring 3 (recessed obsidian channel)
  ctx.fillStyle = '#05060A';
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Artwork / monogram
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 2, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    drawCoverFitImage(ctx, img, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    const fb = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    fb.addColorStop(0, '#141726');
    fb.addColorStop(1, '#090B12');
    ctx.fillStyle = fb;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = colorC;
    ctx.font = `800 ${Math.round(radius * 0.56)}px Montserrat, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fallbackText, cx, cy + 2);
  }

  // Diagonal glossy glass reflection across medallion
  const gloss = ctx.createLinearGradient(
    cx - radius,
    cy - radius,
    cx + radius * 0.4,
    cy + radius * 0.4
  );
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
  gloss.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.restore();
}

const FROZEN_AVATAR_STRAND_SPECS = [
  {amp: 2.2, freq: 3, phase: 0.35, opacity: 0.94},
  {amp: 2.5, freq: 4, phase: 1.95, opacity: 0.88},
  {amp: 2.8, freq: 5, phase: 3.45, opacity: 0.82},
] as const;

function resolveCanvasWaveStrandColors(
  coatKey: CollectorEmblemKey,
  auroraShift?: boolean
): [string, string, string] {
  if (auroraShift) {
    return ['#E0F2FE', '#C084FC', '#38BDF8'];
  }
  if (coatKey === 'monarch') {
    return ['#F59E0B', '#BE123C', '#FEF08A'];
  }
  if (coatKey === 'sentinel') {
    return ['#38BDF8', '#1E40AF', '#E0F2FE'];
  }
  const emblem = COLLECTOR_EMBLEMS[coatKey] ?? COLLECTOR_EMBLEMS.newbie;
  return [emblem.midHex, emblem.deepHex, emblem.lightHex];
}

function drawEnergyWaveAvatarMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  coatKey: CollectorEmblemKey,
  img: HTMLImageElement | null,
  fallbackText: string,
  energyWaveEnabled = true
) {
  const emblem = COLLECTOR_EMBLEMS[coatKey] ?? COLLECTOR_EMBLEMS.newbie;
  const evolution = getWaveEvolutionProfile(coatKey);
  const strandColors = resolveCanvasWaveStrandColors(coatKey, evolution.auroraShift);
  const scale = radius / 50.0;
  const ampScale = evolution.strands === 1 ? 0.96 : 1;

  // 1) Soft outer aura bloom behind avatar
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius + 44);
  halo.addColorStop(0, `${emblem.midHex}55`);
  halo.addColorStop(0.55, `${emblem.deepHex}28`);
  halo.addColorStop(1, 'rgba(5, 6, 10, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 44, 0, Math.PI * 2);
  ctx.fill();

  if (energyWaveEnabled) {
    ctx.save();
    // Subtle outer rim glow directly around r = 50.0
    ctx.strokeStyle = emblem.midHex;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 0.65 * scale, 0, Math.PI * 2);
    ctx.stroke();

    if (evolution.innerPulse) {
      ctx.strokeStyle = emblem.midHex;
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 0.95 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Metallic base rim hugging the exact 0px avatar perimeter (r = 50.0)
    const rimGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    rimGrad.addColorStop(0, strandColors[0]);
    rimGrad.addColorStop(0.5, strandColors[1]);
    rimGrad.addColorStop(1, strandColors[2]);
    ctx.strokeStyle = rimGrad;
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Sentinel Twin Wing-Fin Arcs
    if (evolution.accentMotif === 'wing_fins') {
      const sx = (v: number) => cx + (v - 50) * scale;
      const sy = (v: number) => cy + (v - 50) * scale;
      ctx.globalAlpha = 0.9;
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.9;
      ctx.strokeStyle = strandColors[0];
      ctx.beginPath();
      ctx.moveTo(sx(-3.5), sy(37));
      ctx.bezierCurveTo(sx(-6.5), sy(44), sx(-6.5), sy(56), sx(-3.5), sy(63));
      ctx.moveTo(sx(-5.5), sy(46));
      ctx.lineTo(sx(-0.5), sy(47.5));
      ctx.moveTo(sx(-4.5), sy(54));
      ctx.lineTo(sx(-0.5), sy(54.5));
      ctx.stroke();

      ctx.strokeStyle = strandColors[2];
      ctx.beginPath();
      ctx.moveTo(sx(103.5), sy(37));
      ctx.bezierCurveTo(sx(106.5), sy(44), sx(106.5), sy(56), sx(103.5), sy(63));
      ctx.moveTo(sx(105.5), sy(46));
      ctx.lineTo(sx(100.5), sy(47.5));
      ctx.moveTo(sx(104.5), sy(54));
      ctx.lineTo(sx(100.5), sy(54.5));
      ctx.stroke();
    }

    // Monarch 3-Point Sovereign Crown Crest atop the avatar rim
    if (evolution.accentMotif === 'crown_crest') {
      const sx = (v: number) => cx + (v - 50) * scale;
      const sy = (v: number) => cy + (v - 50) * scale;
      ctx.globalAlpha = 0.98;
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(sx(41.5), sy(-1.4));
      ctx.lineTo(sx(45.5), sy(-6.8));
      ctx.lineTo(sx(50), sy(-3.6));
      ctx.lineTo(sx(54.5), sy(-6.8));
      ctx.lineTo(sx(58.5), sy(-1.4));
      ctx.stroke();

      ctx.fillStyle = '#BE123C';
      ctx.beginPath();
      ctx.arc(sx(50), sy(-7.2), 1.6 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(sx(45.5), sy(-7.0), 1.15 * scale, 0, Math.PI * 2);
      ctx.arc(sx(54.5), sy(-7.0), 1.15 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Frozen-frame active wave strands: r = 50.0 + amp * (0.5 + 0.5 * sin(...))
    const steps = 96;
    for (let s = 0; s < evolution.strands; s += 1) {
      const spec = FROZEN_AVATAR_STRAND_SPECS[s];
      const amp = spec.amp * ampScale;
      const color = strandColors[s % strandColors.length];
      ctx.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const theta = (i / steps) * Math.PI * 2;
        const rSvg = 50.0 + amp * (0.5 + 0.5 * Math.sin(theta * spec.freq - spec.phase));
        const px = cx + rSvg * scale * Math.cos(theta);
        const py = cy + rSvg * scale * Math.sin(theta);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Soft outer glow stroke
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 4.4;
      ctx.stroke();

      // Crisp core energy filament
      ctx.globalAlpha = spec.opacity;
      ctx.lineWidth = Math.max(1.8, evolution.strokeWidth * 1.9);
      ctx.stroke();
    }

    // Frozen orbiting glints / sparkles along outer wave crests
    const sparkleCount = evolution.accentCount;
    const isStarSparkle =
      evolution.accentMotif === 'aurora_stars' || evolution.accentMotif === 'glints';
    for (let p = 0; p < sparkleCount; p += 1) {
      const theta = ((p / Math.max(1, sparkleCount)) + 0.14) * Math.PI * 2;
      const rSvg = 50.0 + 2.3 * (0.5 + 0.5 * Math.sin(theta * 3 - 0.8));
      const sx = cx + rSvg * scale * Math.cos(theta);
      const sy = cy + rSvg * scale * Math.sin(theta);
      const particleColor =
        evolution.accentMotif === 'crown_crest' && p % 2 === 1
          ? '#FB7185'
          : p % 2 === 0
          ? emblem.lightHex
          : emblem.midHex;
      if (isStarSparkle) {
        drawFourPointSparkle(ctx, sx, sy, p % 2 === 0 ? 4.4 : 3.4, particleColor, 0.96);
      } else {
        ctx.fillStyle = particleColor;
        ctx.globalAlpha = 0.96;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 2) Full-bleed circular avatar photo on top (0px edge contact, zero dark spacer)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    drawCoverFitImage(ctx, img, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    const fb = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    fb.addColorStop(0, '#141726');
    fb.addColorStop(1, '#090B12');
    ctx.fillStyle = fb;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.fillStyle = emblem.lightHex;
    ctx.font = `800 ${Math.round(radius * 0.56)}px Montserrat, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fallbackText, cx, cy + 2);
  }

  // Subtle top-left glass reflection across medallion
  const gloss = ctx.createLinearGradient(
    cx - radius,
    cy - radius,
    cx + radius * 0.4,
    cy + radius * 0.4
  );
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  gloss.addColorStop(0.45, 'rgba(255, 255, 255, 0.03)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.restore();
}

function drawCanvasRolePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  centerY: number,
  roleKey: 'monarch' | 'sentinel'
): number {
  const label = roleKey === 'monarch' ? 'MONARCH' : 'SENTINEL';
  const tracking = 2.1;
  ctx.save();
  ctx.font = `800 15px ${MONO_FONT_FAMILY}`;
  const textW = measureTrackedTextWidth(ctx, label, tracking);
  const iconSize = 18;
  const padX = 15;
  const gap = 8;
  const pillW = Math.ceil(padX * 2 + iconSize + gap + textW);
  const pillH = 34;
  const pillY = centerY - pillH / 2;
  const radius = pillH / 2;

  // Ambient pill glow
  ctx.shadowColor =
    roleKey === 'monarch' ? 'rgba(245, 158, 11, 0.46)' : 'rgba(56, 189, 248, 0.42)';
  ctx.shadowBlur = 14;

  // Obsidian / Sapphire capsule fill
  const fillGrad = ctx.createLinearGradient(x, pillY, x + pillW, pillY + pillH);
  if (roleKey === 'monarch') {
    fillGrad.addColorStop(0, '#0B0910');
    fillGrad.addColorStop(1, '#140B12');
  } else {
    fillGrad.addColorStop(0, 'rgba(12, 32, 58, 0.92)');
    fillGrad.addColorStop(1, 'rgba(20, 32, 74, 0.94)');
  }
  ctx.fillStyle = fillGrad;
  roundRectPath(ctx, x, pillY, pillW, pillH, radius);
  ctx.fill();

  ctx.shadowBlur = 0;

  // Metallic pill border
  const borderGrad = ctx.createLinearGradient(x, pillY, x + pillW, pillY + pillH);
  if (roleKey === 'monarch') {
    borderGrad.addColorStop(0, '#FEF08A');
    borderGrad.addColorStop(0.48, '#F59E0B');
    borderGrad.addColorStop(1, '#BE123C');
  } else {
    borderGrad.addColorStop(0, '#E0F2FE');
    borderGrad.addColorStop(0.5, '#38BDF8');
    borderGrad.addColorStop(1, '#1E40AF');
  }
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, x, pillY, pillW, pillH, radius);
  ctx.stroke();

  // Subtle top inner specular highlight
  ctx.strokeStyle =
    roleKey === 'monarch' ? 'rgba(254, 240, 138, 0.22)' : 'rgba(224, 242, 254, 0.22)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, x + 1.5, pillY + 1.5, pillW - 3, pillH - 3, radius - 1.5);
  ctx.stroke();

  // Crisp vector icon (Crown for Monarch, Shield for Sentinel)
  const ix = x + padX + iconSize / 2;
  const iy = centerY;
  if (roleKey === 'monarch') {
    ctx.beginPath();
    ctx.moveTo(ix - 7, iy + 4.5);
    ctx.lineTo(ix - 8.2, iy - 3.5);
    ctx.lineTo(ix - 3.5, iy + 0.2);
    ctx.lineTo(ix, iy - 5.8);
    ctx.lineTo(ix + 3.5, iy + 0.2);
    ctx.lineTo(ix + 8.2, iy - 3.5);
    ctx.lineTo(ix + 7, iy + 4.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
    ctx.fill();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1.75;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(ix, iy - 7);
    ctx.lineTo(ix + 6.5, iy - 4);
    ctx.lineTo(ix + 5.8, iy + 1.8);
    ctx.quadraticCurveTo(ix + 4.5, iy + 5.5, ix, iy + 7.5);
    ctx.quadraticCurveTo(ix - 4.5, iy + 5.5, ix - 5.8, iy + 1.8);
    ctx.lineTo(ix - 6.5, iy - 4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 1.7;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  // Metallic gradient label text
  const txtX = x + padX + iconSize + gap;
  const txtGrad = ctx.createLinearGradient(txtX, pillY, txtX + textW, pillY);
  if (roleKey === 'monarch') {
    txtGrad.addColorStop(0, '#FEF9C3');
    txtGrad.addColorStop(0.5, '#FDE047');
    txtGrad.addColorStop(1, '#F59E0B');
  } else {
    txtGrad.addColorStop(0, '#E0F2FE');
    txtGrad.addColorStop(0.55, '#38BDF8');
    txtGrad.addColorStop(1, '#60A5FA');
  }
  ctx.fillStyle = txtGrad;
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, label, txtX, centerY + 0.5, tracking, 'left');
  ctx.restore();
  return pillW;
}

export async function generateCompletionShareCardBlob(params: {
  title: string;
  formatLabel: string;
  progressText: string;
  rating?: number | null;
  genres?: string[];
  coverImage?: string;
  userName?: string;
  rankTitle?: string;
}): Promise<Blob> {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  // Deep obsidian velvet (#05060a) backdrop
  ctx.fillStyle = '#05060A';
  ctx.fillRect(0, 0, w, h);

  const poster = await loadImageSafe(params.coverImage);
  if (poster) {
    try {
      ctx.save();
      ctx.globalAlpha = 0.18;
      if ('filter' in ctx) ctx.filter = 'blur(36px) saturate(1.2)';
      drawCoverFitImage(ctx, poster, -60, -40, w + 120, h * 0.65);
      ctx.restore();
    } catch {
      // ignore blur issues
    }
    const scrim = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    scrim.addColorStop(0, 'rgba(5,6,10,0.45)');
    scrim.addColorStop(0.65, 'rgba(5,6,10,0.88)');
    scrim.addColorStop(1, 'rgba(5,6,10,1)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h * 0.72);
  }

  const indigoGlow = ctx.createRadialGradient(w * 0.2, h * 0.2, 20, w * 0.2, h * 0.2, 620);
  indigoGlow.addColorStop(0, 'rgba(99, 102, 241, 0.26)');
  indigoGlow.addColorStop(1, 'rgba(5, 6, 10, 0)');
  ctx.fillStyle = indigoGlow;
  ctx.fillRect(0, 0, w, h);

  const goldGlow = ctx.createRadialGradient(w * 0.85, h * 0.78, 20, w * 0.85, h * 0.78, 560);
  goldGlow.addColorStop(0, 'rgba(212, 175, 55, 0.18)');
  goldGlow.addColorStop(1, 'rgba(5, 6, 10, 0)');
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, w, h);

  drawCollectorBackdropDetails(
    ctx,
    w,
    h,
    `ARCHIVE SERIAL // RYX-${new Date().getFullYear()}-PASS`,
    '#D4AF37',
    '#A78BFA'
  );
  drawFilmGrainOverlay(ctx, w, h);

  // Subtle corner framing sparkles
  drawFourPointSparkle(ctx, 118, 124, 18, '#F5E6C4', 0.85);
  drawFourPointSparkle(ctx, w - 122, 164, 14, '#A78BFA', 0.75);
  drawFourPointSparkle(ctx, w - 110, h - 165, 16, '#D4AF37', 0.8);

  // Outer Ticket / VIP Collector Pass with asymmetric corner silhouette
  const cardX = 72;
  const cardY = 128;
  const cardW = w - 144;
  const cardH = h - 276;
  const spineW = 72;
  const spineX = cardX + cardW - spineW;

  ctx.save();
  asymmetricRectPath(ctx, cardX, cardY, cardW, cardH, 12, 116, 42, 42);
  ctx.fillStyle = 'rgba(13, 15, 24, 0.94)';
  ctx.fill();
  ctx.clip();

  // Inner glass highlights inside collector pass
  const cardAura = ctx.createRadialGradient(
    cardX + (cardW - spineW) * 0.5,
    cardY + 420,
    30,
    cardX + (cardW - spineW) * 0.5,
    cardY + 420,
    460
  );
  cardAura.addColorStop(0, 'rgba(168, 85, 247, 0.24)');
  cardAura.addColorStop(0.55, 'rgba(212, 175, 55, 0.09)');
  cardAura.addColorStop(1, 'rgba(13, 15, 24, 0)');
  ctx.fillStyle = cardAura;
  ctx.fillRect(cardX, cardY, cardW - spineW, cardH);

  // Glossy iridescent purple-to-champagne-gold spine ALONG THE RIGHT EDGE
  const spineGrad = ctx.createLinearGradient(spineX, cardY, spineX, cardY + cardH);
  spineGrad.addColorStop(0, '#7C3AED');
  spineGrad.addColorStop(0.38, '#C026D3');
  spineGrad.addColorStop(0.72, '#E5A93C');
  spineGrad.addColorStop(1, '#F5E6C4');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(spineX, cardY, spineW, cardH);

  // Specular metallic sheen along right spine
  const spineSheen = ctx.createLinearGradient(spineX, cardY, spineX + spineW, cardY);
  spineSheen.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  spineSheen.addColorStop(0.32, 'rgba(255, 255, 255, 0.04)');
  spineSheen.addColorStop(0.78, 'rgba(0, 0, 0, 0.16)');
  spineSheen.addColorStop(1, 'rgba(255, 255, 255, 0.18)');
  ctx.fillStyle = spineSheen;
  ctx.fillRect(spineX, cardY, spineW, cardH);

  // Spine vertical stamped text along the right edge
  ctx.save();
  ctx.translate(spineX + spineW / 2 - 5, cardY + cardH / 2 + 12);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#09090D';
  ctx.font = '800 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RYUXY VIP ARCHIVE  •  COMPLETION PASS', 0, 0);
  ctx.restore();
  ctx.restore();

  // VIP Pass Double-Bevel Iridescent Stroke
  const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  borderGrad.addColorStop(0, 'rgba(167, 139, 250, 0.7)');
  borderGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.78)');
  borderGrad.addColorStop(1, 'rgba(244, 63, 94, 0.6)');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 2.6;
  asymmetricRectPath(ctx, cardX, cardY, cardW, cardH, 12, 116, 42, 42);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  asymmetricRectPath(ctx, cardX + 6, cardY + 6, cardW - 12, cardH - 12, 10, 110, 38, 38);
  ctx.stroke();

  const innerCenterX = cardX + (cardW - spineW) / 2;
  const contentLeft = cardX + 48;
  const contentWidth = cardW - spineW - 96;

  // STATUS: 100% VERIFIED • VAULT STAMPED strip
  ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
  roundRectPath(ctx, contentLeft + 24, cardY + 58, contentWidth - 48, 52, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#6EE7B7';
  ctx.font = '800 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('STATUS: 100% VERIFIED • VAULT STAMPED', innerCenterX, cardY + 90);

  // Circular Artwork Framed in 3-Ring Concentric Metallic Bezel
  const artR = 212;
  const artCy = cardY + 382;
  drawThreeRingMedallion(
    ctx,
    innerCenterX,
    artCy,
    artR,
    '#22D3EE',
    '#A855F7',
    '#F5E6C4',
    poster,
    params.title.slice(0, 1).toUpperCase() || 'R'
  );

  // Title & Metadata in liquid-metallic gradient
  ctx.textAlign = 'center';
  const passTitleGrad = ctx.createLinearGradient(contentLeft, artCy + artR + 50, contentLeft + contentWidth, artCy + artR + 180);
  passTitleGrad.addColorStop(0, '#FFFFFF');
  passTitleGrad.addColorStop(0.55, '#F5E6C4');
  passTitleGrad.addColorStop(1, '#DDD6FE');
  ctx.fillStyle = passTitleGrad;
  const titleSize = params.title.length > 34 ? 44 : params.title.length > 20 ? 52 : 60;
  ctx.font = `900 ${titleSize}px Montserrat, system-ui, sans-serif`;
  const titleEndY = drawWrappedText(ctx, params.title.toUpperCase(), innerCenterX, artCy + artR + 96, contentWidth, titleSize + 10, 3);

  ctx.fillStyle = '#C4B5FD';
  ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${params.formatLabel.toUpperCase()}  •  ${params.progressText.toUpperCase()}`, innerCenterX, titleEndY + 26);

  // Score badge if present
  let cursorY = titleEndY + 66;
  if (params.rating && params.rating > 0) {
    ctx.fillStyle = 'rgba(212, 175, 55, 0.16)';
    roundRectPath(ctx, innerCenterX - 115, cursorY, 230, 68, 34);
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#F5E6C4';
    ctx.font = '900 32px Montserrat, system-ui, sans-serif';
    ctx.fillText(`★ ${params.rating}/10`, innerCenterX, cursorY + 45);
    cursorY += 108;
  } else {
    cursorY += 44;
  }

  // Genres & Collector Strip
  const genresLine = (params.genres ?? []).slice(0, 4).join('  •  ') || 'CURATED VAULT ENTRY';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 20px "JetBrains Mono", ui-monospace, monospace';
  drawWrappedText(ctx, genresLine.toUpperCase(), innerCenterX, cursorY, contentWidth, 28, 2);

  // Bottom collector footer inside ticket
  const boxY = cardY + cardH - 256;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  roundRectPath(ctx, contentLeft, boxY, contentWidth, 184, 24);
  ctx.fill();
  drawDoubleBevelBorder(ctx, contentLeft, boxY, contentWidth, 184, 24, 'rgba(212, 175, 55, 0.32)');

  ctx.textAlign = 'center';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('ARCHIVED BY', innerCenterX, boxY + 48);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 38px Montserrat, system-ui, sans-serif';
  ctx.fillText((params.userName || 'Ryuxy Explorer').slice(0, 24), innerCenterX, boxY + 104);

  if (params.rankTitle) {
    ctx.fillStyle = '#EED492';
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`${params.rankTitle.toUpperCase()} TIER`, innerCenterX, boxY + 148);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(248, 246, 240, 0.55)';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('RYUXY.APP  •  ANIME  •  MANGA  •  CINEMA', w / 2, h - 68);
  ctx.textAlign = 'left';

  return canvasToBlob(canvas);
}

function getLevelOrRolePalette(
  lifetimeLevel: number,
  userRole?: 'owner' | 'monarch' | 'admin' | 'sentinel' | 'member'
): {
  primary: string;
  secondary: string;
  glowA: string;
  glowB: string;
  label: string;
} {
  if (userRole === 'owner' || userRole === 'monarch') {
    return {
      primary: '#F59E0B',
      secondary: '#E11D48',
      glowA: 'rgba(225, 29, 72, 0.44)',
      glowB: 'rgba(245, 158, 11, 0.30)',
      label: '#FEF08A',
    };
  }
  if (userRole === 'admin' || userRole === 'sentinel') {
    return {
      primary: '#38BDF8',
      secondary: '#1E40AF',
      glowA: 'rgba(56, 189, 248, 0.42)',
      glowB: 'rgba(30, 64, 175, 0.32)',
      label: '#E0F2FE',
    };
  }
  const meta = getLevelTitle(lifetimeLevel);
  return {
    primary: meta.color,
    secondary: meta.secondaryColor,
    glowA: `${meta.color}55`,
    glowB: `${meta.secondaryColor}33`,
    label: '#F8FAFC',
  };
}

export async function generateRankShareCardBlob(params: {
  displayName: string;
  username?: string;
  avatarUrl?: string | null;
  friendCode?: string;
  userRole?: 'owner' | 'monarch' | 'admin' | 'sentinel' | 'member';
  levelTitle?: string;
  levelProgressPct?: number;
  nextLevelXpNeeded?: number;
  lifetimeLevel: number;
  lifetimeXP: number;
  dailyStreak: number;
  episodesWatched: number;
  chaptersRead: number;
  moviesWatched: number;
  completedCount: number;
  globalBadges?: GlobalPrestigeBadge[];
  waveCoatKey?: CollectorEmblemKey | null;
  energyWaveEnabled?: boolean;
}): Promise<Blob> {
  await ensureWrappedFontsReady();

  const w = 1080;
  const h = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const roleKey: 'monarch' | 'sentinel' | null =
    params.userRole === 'owner' || params.userRole === 'monarch'
      ? 'monarch'
      : params.userRole === 'admin' || params.userRole === 'sentinel'
      ? 'sentinel'
      : null;
  const levelMeta = getLevelTitle(params.lifetimeLevel);
  const resolvedLevelTitle = (params.levelTitle || levelMeta.title).toUpperCase();
  const levelEmblemKey = getLevelEmblemKeyForLevel(params.lifetimeLevel);
  const levelEmblemMeta = COLLECTOR_EMBLEMS[levelEmblemKey] ?? COLLECTOR_EMBLEMS.newbie;
  const waveCoatKey: CollectorEmblemKey = params.waveCoatKey || roleKey || levelEmblemKey;
  const nextMilestone = getNextLevelMilestoneTitle(params.lifetimeLevel);
  const pal = getLevelOrRolePalette(params.lifetimeLevel, params.userRole);
  const [avatarImg, levelCrestImg, roleCrestImg] = await Promise.all([
    loadImageSafe(params.avatarUrl),
    loadImageSafe(levelEmblemMeta.imageSrc),
    loadImageSafe(roleKey ? COLLECTOR_EMBLEMS[roleKey].imageSrc : null),
  ]);
  const serialId = (params.friendCode || 'RYX-8841').toUpperCase();

  // 1) Full-bleed obsidian velvet (#05060a) mesh backdrop
  ctx.fillStyle = '#05060A';
  ctx.fillRect(0, 0, w, h);

  const auraTop = ctx.createRadialGradient(w * 0.72, 230, 30, w * 0.72, 230, 680);
  auraTop.addColorStop(0, pal.glowA);
  auraTop.addColorStop(0.55, pal.glowB);
  auraTop.addColorStop(1, 'rgba(5, 6, 10, 0)');
  ctx.fillStyle = auraTop;
  ctx.fillRect(0, 0, w, h);

  const auraBottom = ctx.createRadialGradient(w * 0.25, h * 0.85, 20, w * 0.25, h * 0.85, 640);
  auraBottom.addColorStop(0, pal.glowB);
  auraBottom.addColorStop(1, 'rgba(5, 6, 10, 0)');
  ctx.fillStyle = auraBottom;
  ctx.fillRect(0, 0, w, h);

  drawCollectorBackdropDetails(
    ctx,
    w,
    h,
    `ARCHIVE SERIAL // RYX-${new Date().getFullYear()}-${serialId.slice(-4)}`,
    pal.primary,
    pal.secondary
  );
  drawFilmGrainOverlay(ctx, w, h);

  // Top-right mini sovereign seal when holding Monarch/Sentinel role; subtle sparkle otherwise
  if (roleKey && roleCrestImg) {
    const sealCx = w - 102;
    const sealCy = 148;
    const sealSize = 48;
    ctx.save();
    const sealGlow = ctx.createRadialGradient(sealCx, sealCy, 4, sealCx, sealCy, 38);
    if (roleKey === 'monarch') {
      sealGlow.addColorStop(0, 'rgba(244, 63, 94, 0.36)');
      sealGlow.addColorStop(0.5, 'rgba(245, 158, 11, 0.24)');
      sealGlow.addColorStop(1, 'rgba(5, 6, 10, 0)');
    } else {
      sealGlow.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
      sealGlow.addColorStop(0.5, 'rgba(30, 64, 175, 0.22)');
      sealGlow.addColorStop(1, 'rgba(5, 6, 10, 0)');
    }
    ctx.fillStyle = sealGlow;
    ctx.beginPath();
    ctx.arc(sealCx, sealCy, 38, 0, Math.PI * 2);
    ctx.fill();

    if (roleKey === 'monarch' && 'filter' in ctx) {
      ctx.filter = 'brightness(1.18) contrast(1.12) saturate(1.15)';
    }
    ctx.drawImage(
      roleCrestImg,
      sealCx - sealSize / 2,
      sealCy - sealSize / 2,
      sealSize,
      sealSize
    );
    ctx.restore();
  } else {
    drawFourPointSparkle(ctx, w - 110, 128, 18, pal.label, 0.92);
  }
  drawFourPointSparkle(ctx, 148, 660, 13, pal.primary, 0.82);
  drawFourPointSparkle(ctx, w - 106, 980, 15, '#FFFFFF', 0.72);

  // 2) Asymmetric 64px iridescent left collector spine
  const spineW = 64;
  const spineSurface = ctx.createLinearGradient(0, 0, spineW, h);
  spineSurface.addColorStop(0, '#0C0E18');
  spineSurface.addColorStop(0.5, '#131627');
  spineSurface.addColorStop(1, '#090B12');
  ctx.fillStyle = spineSurface;
  ctx.fillRect(0, 0, spineW, h);

  const spineBarGrad = ctx.createLinearGradient(0, 0, 0, h);
  spineBarGrad.addColorStop(0, pal.primary);
  spineBarGrad.addColorStop(0.38, '#F8FAFC');
  spineBarGrad.addColorStop(0.68, pal.secondary);
  spineBarGrad.addColorStop(1, pal.primary);
  ctx.fillStyle = spineBarGrad;
  ctx.fillRect(spineW - 3.5, 0, 3.5, h);

  ctx.save();
  ctx.translate(38, h - 90);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.76)';
  ctx.font = `700 16px ${MONO_FONT_FAMILY}`;
  drawTrackedText(
    ctx,
    `RYUXY // COLLECTOR EDITION  •  ${serialId}  •  LEVEL PASS`,
    0,
    0,
    3.2,
    'left'
  );
  ctx.restore();

  // Content safe area: x = 114 .. w - 66 (width = 900)
  const cx = 114;
  const cw = w - cx - 66;

  // 3) Header Identity Bar: Frozen Energy-Wave PFP Avatar + Name + Streak
  const avRadius = 64;
  const avCx = cx + avRadius;
  const avCy = 154;

  drawEnergyWaveAvatarMedallion(
    ctx,
    avCx,
    avCy,
    avRadius,
    waveCoatKey,
    avatarImg,
    (params.displayName || 'R').trim().charAt(0).toUpperCase(),
    params.energyWaveEnabled !== false
  );

  const textLeft = avCx + avRadius + 30;
  const safeDisplayName = (params.displayName || 'Ryuxy Hunter').trim() || 'Ryuxy Hunter';
  const sealReserveLeft = roleKey ? w - 146 : w - 134;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 44px ${SANS_FONT_FAMILY}`;
  const estPillW = roleKey ? 164 : 0;
  const maxNameW = Math.max(180, sealReserveLeft - textLeft - (roleKey ? estPillW + 20 : 12));
  let fittedName = safeDisplayName;
  while (fittedName.length > 3 && ctx.measureText(fittedName).width > maxNameW) {
    fittedName = `${fittedName.slice(0, -2).trimEnd()}…`;
  }
  const nameY = roleKey ? 152 : 162;
  ctx.fillText(fittedName, textLeft, nameY);
  const measuredNameW = ctx.measureText(fittedName).width;
  ctx.restore();

  if (roleKey) {
    drawCanvasRolePill(ctx, textLeft + measuredNameW + 18, nameY - 14, roleKey);
  } else {
    ctx.fillStyle = pal.label;
    ctx.font = `700 15px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, '✦ RYUXY COLLECTOR PASS', textLeft, 114, 2.4, 'left');
  }

  ctx.fillStyle = 'rgba(203, 213, 225, 0.84)';
  ctx.font = `600 20px ${MONO_FONT_FAMILY}`;
  const handleSub = params.username
    ? `@${params.username}  •  ${params.dailyStreak}D STREAK`
    : `${params.dailyStreak}D STREAK`;
  ctx.fillText(handleSub, textLeft, roleKey ? 196 : 204);

  // 4) Recessed Obsidian-Gold Monumental Hero Rank Plaque
  const heroX = cx;
  const heroY = 260;
  const heroW = cw;
  const hasGlobalBadges = Array.isArray(params.globalBadges) && params.globalBadges.length > 0;
  const heroH = hasGlobalBadges ? 396 : 354;

  const heroBg = ctx.createLinearGradient(heroX, heroY, heroX, heroY + heroH);
  heroBg.addColorStop(0, '#0A0B10');
  heroBg.addColorStop(0.55, '#06070A');
  heroBg.addColorStop(1, '#030406');
  ctx.fillStyle = heroBg;
  roundRectPath(ctx, heroX, heroY, heroW, heroH, 32);
  ctx.fill();

  drawDoubleBevelBorder(
    ctx,
    heroX,
    heroY,
    heroW,
    heroH,
    32,
    `${pal.primary}CC`,
    'rgba(255, 255, 255, 0.14)'
  );

  // Diagonal foil highlight + subtle hairline micro-grid inside hero plaque
  ctx.save();
  roundRectPath(ctx, heroX, heroY, heroW, heroH, 32);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.lineWidth = 1;
  for (let gx = heroX + 24; gx < heroX + heroW; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, heroY);
    ctx.lineTo(gx, heroY + heroH);
    ctx.stroke();
  }
  for (let gy = heroY + 24; gy < heroY + heroH; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(heroX, gy);
    ctx.lineTo(heroX + heroW, gy);
    ctx.stroke();
  }
  const foilGrad = ctx.createLinearGradient(heroX + 120, heroY - 40, heroX + 460, heroY + heroH + 40);
  foilGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  foilGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.065)');
  foilGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = foilGrad;
  ctx.fillRect(heroX, heroY, heroW, heroH);
  ctx.restore();

  // Actual high-res Named Level PNG emblem on right side of hero plaque
  const embX = heroX + heroW - 128;
  const embY = heroY + 132;
  if (levelCrestImg) {
    ctx.save();
    const glow = ctx.createRadialGradient(embX, embY, 8, embX, embY, 130);
    glow.addColorStop(0, `${levelEmblemMeta.midHex}48`);
    glow.addColorStop(0.48, `${levelEmblemMeta.deepHex}26`);
    glow.addColorStop(1, 'rgba(6, 7, 10, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(embX, embY, 130, 0, Math.PI * 2);
    ctx.fill();

    const drawSize = 192;
    ctx.drawImage(levelCrestImg, embX - drawSize / 2, embY - drawSize / 2, drawSize, drawSize);
    ctx.restore();
  } else {
    drawCanvasHeraldicCrest(
      ctx,
      embX,
      embY,
      78,
      levelEmblemKey,
      levelMeta.color,
      levelMeta.secondaryColor,
      '#F8FAFC'
    );
  }

  // Hero Eyebrow & Headline: Always display Named Level cleanly
  ctx.fillStyle = levelEmblemMeta.lightHex;
  ctx.font = `700 18px ${MONO_FONT_FAMILY}`;
  drawTrackedText(ctx, `LV. ${params.lifetimeLevel}`, heroX + 42, heroY + 62, 2.8, 'left');

  ctx.save();
  const headlineSize = resolvedLevelTitle.length >= 10 ? 80 : 94;
  const rankTextGrad = ctx.createLinearGradient(heroX + 42, heroY + 86, heroX + 580, heroY + 186);
  rankTextGrad.addColorStop(0, '#FFFFFF');
  rankTextGrad.addColorStop(0.45, levelEmblemMeta.lightHex);
  rankTextGrad.addColorStop(0.75, levelMeta.secondaryColor);
  rankTextGrad.addColorStop(1, levelMeta.color);
  ctx.fillStyle = rankTextGrad;
  ctx.font = `800 ${headlineSize}px ${DISPLAY_FONT_FAMILY}`;
  ctx.fillText(resolvedLevelTitle, heroX + 42, heroY + 170, heroW - 290);
  ctx.restore();

  ctx.fillStyle = '#E2E8F0';
  ctx.font = `700 22px ${MONO_FONT_FAMILY}`;
  ctx.fillText(`${params.lifetimeXP.toLocaleString()} XP`, heroX + 42, heroY + 220);

  // Liquid-Gold / Metallic Level Progress Bar
  const barX = heroX + 42;
  const barY = heroY + 258;
  const barW = heroW - 84;
  const barH = 14;
  const pct = Math.max(0, Math.min(100, params.levelProgressPct ?? 0));

  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  roundRectPath(ctx, barX, barY, barW, barH, 7);
  ctx.fill();

  const fillW = Math.max(18, Math.round((barW * pct) / 100));
  const progGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
  progGrad.addColorStop(0, pal.secondary);
  progGrad.addColorStop(0.5, '#FEF08A');
  progGrad.addColorStop(1, pal.primary);
  ctx.save();
  ctx.shadowColor = pal.primary;
  ctx.shadowBlur = 14;
  ctx.fillStyle = progGrad;
  roundRectPath(ctx, barX, barY, fillW, barH, 7);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
  ctx.font = `600 16px ${MONO_FONT_FAMILY}`;
  const xpRemainingLabel =
    typeof params.nextLevelXpNeeded === 'number' && params.nextLevelXpNeeded > 0
      ? `${params.nextLevelXpNeeded.toLocaleString()} XP TO LV. ${params.lifetimeLevel + 1}`
      : `PROGRESS TO LV. ${params.lifetimeLevel + 1}`;
  const progLabel = nextMilestone
    ? `${xpRemainingLabel}  •  NEXT: ${nextMilestone.title.toUpperCase()} (LV.${nextMilestone.minLevel})`
    : `${xpRemainingLabel}  •  TRANSCENDED APEX`;
  drawTrackedText(ctx, progLabel, barX, barY + 44, 1.8, 'left');
  drawTrackedText(ctx, `${Math.round(pct)}%`, barX + barW, barY + 44, 1.4, 'right');

  // Optional Global Top-5 Prestige Badges strip inside Hero Plaque
  if (hasGlobalBadges && params.globalBadges) {
    let badgeCursorX = barX;
    const badgeY = barY + 68;
    ctx.font = `700 15px ${MONO_FONT_FAMILY}`;
    for (const badge of params.globalBadges.slice(0, 4)) {
      const labelTxt = `#${badge.rank} ${badge.label.toUpperCase()}`;
      const pillW = Math.ceil(ctx.measureText(labelTxt).width + 34);
      if (badgeCursorX + pillW > barX + barW) break;
      ctx.fillStyle = badge.rank === 1 ? 'rgba(250, 204, 21, 0.18)' : 'rgba(56, 189, 248, 0.14)';
      roundRectPath(ctx, badgeCursorX, badgeY, pillW, 34, 10);
      ctx.fill();
      ctx.strokeStyle = badge.rank === 1 ? 'rgba(250, 204, 21, 0.7)' : 'rgba(56, 189, 248, 0.52)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = badge.rank === 1 ? '#FEF08A' : '#BAE6FD';
      ctx.fillText(labelTxt, badgeCursorX + 17, badgeY + 22);
      badgeCursorX += pillW + 12;
    }
  }

  // 5) Elevated 2x2 Glassmorphic Stat Tiles with double bevel
  const gap = 24;
  const tileW = (cw - gap) / 2;
  const tileH = hasGlobalBadges ? 210 : 228;
  const tilesStartY = heroY + heroH + 38;
  const boxes = [
    {label: 'EPISODES WATCHED', value: params.episodesWatched.toLocaleString(), accent: '#FB7185', sub: 'ANIME & SERIES'},
    {label: 'CHAPTERS READ', value: params.chaptersRead.toLocaleString(), accent: '#C084FC', sub: 'MANGA & MANHWA'},
    {label: 'CINEMA LOGGED', value: params.moviesWatched.toLocaleString(), accent: '#38BDF8', sub: 'FEATURE FILMS'},
    {label: 'COMPLETED TITLES', value: params.completedCount.toLocaleString(), accent: '#34D399', sub: 'ARCHIVE VAULT'},
  ];

  boxes.forEach((box, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = cx + col * (tileW + gap);
    const by = tilesStartY + row * (tileH + gap);

    const tGrad = ctx.createLinearGradient(bx, by, bx + tileW, by + tileH);
    tGrad.addColorStop(0, 'rgba(255, 255, 255, 0.07)');
    tGrad.addColorStop(1, 'rgba(12, 15, 26, 0.75)');
    ctx.fillStyle = tGrad;
    roundRectPath(ctx, bx, by, tileW, tileH, 26);
    ctx.fill();

    drawDoubleBevelBorder(ctx, bx, by, tileW, tileH, 26, 'rgba(255, 255, 255, 0.16)', `${box.accent}28`);

    // Accent bar indicator
    ctx.fillStyle = box.accent;
    roundRectPath(ctx, bx + 32, by + 30, 34, 5, 2.5);
    ctx.fill();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.92)';
    ctx.font = `700 16px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, box.label, bx + 32, by + 68, 1.8, 'left');

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 80px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText(box.value, bx + 32, by + 150);

    ctx.fillStyle = box.accent;
    ctx.font = `600 14px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, box.sub, bx + 32, by + tileH - 28, 1.8, 'left');
  });

  // 6) Verified Bottom Foil Seal, Holographic Barcode & Collector Footer
  const footerY = h - 102;
  const divGrad = ctx.createLinearGradient(cx, footerY - 34, cx + cw, footerY - 34);
  divGrad.addColorStop(0, `${pal.primary}00`);
  divGrad.addColorStop(0.5, `${pal.primary}75`);
  divGrad.addColorStop(1, `${pal.secondary}00`);
  ctx.fillStyle = divGrad;
  ctx.fillRect(cx, footerY - 34, cw, 1.5);

  // Foil Seal Crest
  const sealX = cx + 28;
  const sealY = footerY + 14;
  ctx.save();
  ctx.strokeStyle = pal.primary;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `${pal.primary}22`;
  ctx.fill();
  drawFourPointSparkle(ctx, sealX, sealY, 14, pal.label, 0.95);
  ctx.restore();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 18px ${MONO_FONT_FAMILY}`;
  drawTrackedText(ctx, 'RYUXY VERIFIED COLLECTOR PASS', cx + 70, footerY + 12, 2.2, 'left');
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
  ctx.font = `600 14px ${MONO_FONT_FAMILY}`;
  drawTrackedText(
    ctx,
    `ISSUED ${new Date().getFullYear()}  •  RYUXY.APP`,
    cx + 70,
    footerY + 36,
    1.8,
    'left'
  );

  // Holographic Collector Barcode (bottom right)
  const bcX = cx + cw - 156;
  const bcY = footerY - 6;
  const bcWidths = [3, 1.5, 4, 2, 1.5, 5, 2, 3, 1.5, 4, 2, 1.5, 3, 5, 2, 1.5, 4, 2, 3, 1.5, 4];
  let bxCursor = bcX;
  const bcGrad = ctx.createLinearGradient(bcX, bcY, bcX + 150, bcY + 42);
  bcGrad.addColorStop(0, pal.primary);
  bcGrad.addColorStop(0.5, '#F8FAFC');
  bcGrad.addColorStop(1, pal.secondary);
  ctx.fillStyle = bcGrad;
  for (let i = 0; i < bcWidths.length; i += 1) {
    const barWidth = bcWidths[i];
    if (i % 2 === 0) {
      ctx.fillRect(bxCursor, bcY, barWidth, 38);
    }
    bxCursor += barWidth + 2.5;
  }

  return canvasToBlob(canvas);
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  trackingPx: number,
  align: 'left' | 'center' | 'right' = 'left'
): number {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * trackingPx;

  let curX = x;
  if (align === 'center') curX = x - totalWidth / 2;
  else if (align === 'right') curX = x - totalWidth;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], curX, y);
    curX += widths[i] + trackingPx;
  }
  ctx.textAlign = prevAlign;
  return totalWidth;
}

function measureTrackedTextWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  trackingPx: number
): number {
  const chars = Array.from(text);
  const baseWidth = chars.reduce((acc, ch) => acc + ctx.measureText(ch).width, 0);
  return baseWidth + Math.max(0, chars.length - 1) * trackingPx;
}

function drawFilmGrainOverlay(ctx: CanvasRenderingContext2D, w: number, h: number) {
  try {
    const tileSize = 96;
    const grainCanvas = document.createElement('canvas');
    grainCanvas.width = tileSize;
    grainCanvas.height = tileSize;
    const gCtx = grainCanvas.getContext('2d');
    if (!gCtx) return;
    const imgData = gCtx.createImageData(tileSize, tileSize);
    const data = imgData.data;
    let seed = 1337;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = (seed >>> 24) & 0xff;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 12; // ~4.7% opacity subtle analog film grain
    }
    gCtx.putImageData(imgData, 0, 0);
    const pattern = ctx.createPattern(grainCanvas, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  } catch {
    // ignore grain errors
  }
}

export interface WrappedTopTitleItem {
  rank: number;
  title: string;
  subtitle?: string;
  coverImage?: string | null;
  mediaType?: 'ANIME' | 'MANGA' | 'CINEMA';
}

export interface WrappedTopGenreItem {
  name: string;
  count: number;
}

export interface WrappedJournalHighlightItem {
  title: string;
  ep: number;
  text: string;
  isManga?: boolean;
}

export interface WrappedSlideParams {
  slideIndex?: 0 | 1 | 2 | 3 | 4;
  displayName: string;
  mode?: 'monthly' | 'yearly' | 'all_time';
  periodLabel?: string;
  monthLabel?: string;
  yearNumber?: string;
  avatarUrl?: string | null;
  backdropImageUrl?: string | null;
  userRole?: 'owner' | 'monarch' | 'admin' | 'sentinel' | 'member';
  lifetimeLevel?: number;
  titlesCompleted: number;
  episodesLogged: number;
  chaptersLogged: number;
  moviesLogged: number;
  estimatedHours?: number;
  topGenre: string;
  streak: number;
  animePct?: number;
  mangaPct?: number;
  cinemaPct?: number;
  personaTitle?: string;
  topTitles?: WrappedTopTitleItem[];
  topGenres?: WrappedTopGenreItem[];
  topAnimeTitles?: WrappedTopTitleItem[];
  topMangaCinemaTitles?: WrappedTopTitleItem[];
  journalHighlights?: WrappedJournalHighlightItem[];
}

function drawCanvasHeraldicCrest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rankKey: string,
  primary: string,
  secondary: string,
  labelColor: string,
  crestImg?: HTMLImageElement | null
) {
  ctx.save();
  // Outer aura halo
  const aura = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r * 1.45);
  aura.addColorStop(0, `${primary}44`);
  aura.addColorStop(0.6, `${secondary}1F`);
  aura.addColorStop(1, 'rgba(5, 6, 10, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.45, 0, Math.PI * 2);
  ctx.fill();

  if (crestImg) {
    const drawSize = r * 2.25;
    ctx.drawImage(crestImg, cx - drawSize / 2, cy - drawSize / 2, drawSize, drawSize);
    ctx.restore();
    return;
  }

  // Outer dashed filigree ring
  ctx.strokeStyle = `${labelColor}99`;
  ctx.lineWidth = Math.max(1.5, r * 0.045);
  ctx.setLineDash([r * 0.16, r * 0.12]);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.08, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Metallic bezel ring
  const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  ringGrad.addColorStop(0, labelColor);
  ringGrad.addColorStop(0.45, primary);
  ringGrad.addColorStop(1, secondary);
  ctx.strokeStyle = ringGrad;
  ctx.lineWidth = Math.max(2.5, r * 0.09);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2);
  ctx.stroke();

  // Obsidian inner medallion disc
  ctx.fillStyle = '#090B14';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
  ctx.fill();

  const lower = rankKey.trim().toLowerCase();
  ctx.fillStyle = ringGrad;
  ctx.strokeStyle = labelColor;
  ctx.lineWidth = Math.max(1.8, r * 0.055);

  if (lower === 'monarch' || lower === 'owner') {
    // Sovereign crown + crossed royal blades silhouette
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.44, cy + r * 0.24);
    ctx.lineTo(cx - r * 0.52, cy - r * 0.16);
    ctx.lineTo(cx - r * 0.22, cy + r * 0.02);
    ctx.lineTo(cx, cy - r * 0.42);
    ctx.lineTo(cx + r * 0.22, cy + r * 0.02);
    ctx.lineTo(cx + r * 0.52, cy - r * 0.16);
    ctx.lineTo(cx + r * 0.44, cy + r * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (lower === 'sentinel' || lower === 'admin') {
    // Hexagonal Aegis Shield crest
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.48);
    ctx.lineTo(cx + r * 0.42, cy - r * 0.24);
    ctx.lineTo(cx + r * 0.36, cy + r * 0.2);
    ctx.lineTo(cx, cy + r * 0.5);
    ctx.lineTo(cx - r * 0.36, cy + r * 0.2);
    ctx.lineTo(cx - r * 0.42, cy - r * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // 8-point celestial star-diamond crest
    drawFourPointSparkle(ctx, cx, cy, r * 0.56, labelColor, 0.96);
    drawFourPointSparkle(ctx, cx, cy, r * 0.3, primary, 0.92);
  }
  ctx.restore();
}

const DISPLAY_FONT_FAMILY = '"Barlow Condensed", Montserrat, system-ui, sans-serif';
const SANS_FONT_FAMILY = 'Montserrat, system-ui, sans-serif';
const MONO_FONT_FAMILY = '"JetBrains Mono", ui-monospace, monospace';

async function ensureWrappedFontsReady() {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => setTimeout(resolve, 650)),
    ]);
  } catch {
    // proceed with system/loaded fonts
  }
}

function formatWrappedHours(rawHours: number): string {
  if (!Number.isFinite(rawHours) || rawHours <= 0) return '0';
  if (rawHours < 10) {
    const oneDec = Math.round(rawHours * 10) / 10;
    return Number.isInteger(oneDec) ? String(oneDec) : oneDec.toFixed(1);
  }
  return Math.round(rawHours).toLocaleString();
}

function drawWrappedStoryBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, slideIndex: number) {
  ctx.fillStyle = '#05060A';
  ctx.fillRect(0, 0, w, h);

  if (slideIndex === 0) {
    // Slide 0: Cosmic violet + crimson-rose radial burst
    const burstA = ctx.createRadialGradient(w * 0.18, h * 0.22, 30, w * 0.18, h * 0.22, 760);
    burstA.addColorStop(0, 'rgba(139, 92, 246, 0.48)');
    burstA.addColorStop(0.5, 'rgba(109, 40, 217, 0.16)');
    burstA.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = burstA;
    ctx.fillRect(0, 0, w, h);

    const burstB = ctx.createRadialGradient(w * 0.86, h * 0.68, 30, w * 0.86, h * 0.68, 780);
    burstB.addColorStop(0, 'rgba(225, 29, 72, 0.42)');
    burstB.addColorStop(0.55, 'rgba(212, 175, 55, 0.14)');
    burstB.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = burstB;
    ctx.fillRect(0, 0, w, h);

    const centerGlow = ctx.createRadialGradient(w * 0.5, h * 0.46, 20, w * 0.5, h * 0.46, 560);
    centerGlow.addColorStop(0, 'rgba(212, 175, 55, 0.18)');
    centerGlow.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, w, h);
  } else if (slideIndex === 1) {
    // Slide 1: Deep obsidian velvet + violet champagne ambient glow behind collector pass
    const auraTop = ctx.createRadialGradient(w * 0.3, h * 0.18, 20, w * 0.3, h * 0.18, 640);
    auraTop.addColorStop(0, 'rgba(124, 58, 237, 0.36)');
    auraTop.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = auraTop;
    ctx.fillRect(0, 0, w, h);

    const auraBot = ctx.createRadialGradient(w * 0.88, h * 0.85, 20, w * 0.88, h * 0.85, 620);
    auraBot.addColorStop(0, 'rgba(212, 175, 55, 0.24)');
    auraBot.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = auraBot;
    ctx.fillRect(0, 0, w, h);
  } else if (slideIndex === 2) {
    // Slide 2: Crimson-rose & electric plum radial wave
    const topWave = ctx.createRadialGradient(w * 0.82, h * 0.16, 20, w * 0.82, h * 0.16, 720);
    topWave.addColorStop(0, 'rgba(225, 29, 72, 0.38)');
    topWave.addColorStop(0.55, 'rgba(168, 85, 247, 0.14)');
    topWave.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = topWave;
    ctx.fillRect(0, 0, w, h);

    const lowWave = ctx.createRadialGradient(w * 0.14, h * 0.84, 20, w * 0.14, h * 0.84, 640);
    lowWave.addColorStop(0, 'rgba(212, 175, 55, 0.18)');
    lowWave.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = lowWave;
    ctx.fillRect(0, 0, w, h);
  } else if (slideIndex === 3) {
    // Slide 3: Cyan-violet-gold aurora mesh
    const auroraA = ctx.createRadialGradient(w * 0.5, 430, 30, w * 0.5, 430, 680);
    auroraA.addColorStop(0, 'rgba(56, 189, 248, 0.32)');
    auroraA.addColorStop(0.5, 'rgba(168, 85, 247, 0.18)');
    auroraA.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = auroraA;
    ctx.fillRect(0, 0, w, h);

    const auroraB = ctx.createRadialGradient(w * 0.8, h * 0.78, 20, w * 0.8, h * 0.78, 600);
    auroraB.addColorStop(0, 'rgba(244, 63, 94, 0.24)');
    auroraB.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = auroraB;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Slide 4: Summary collector poster aurora
    const haloMesh = ctx.createRadialGradient(w * 0.5, 400, 30, w * 0.5, 400, 740);
    haloMesh.addColorStop(0, 'rgba(168, 85, 247, 0.36)');
    haloMesh.addColorStop(0.5, 'rgba(244, 63, 94, 0.16)');
    haloMesh.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = haloMesh;
    ctx.fillRect(0, 0, w, h);

    const goldMesh = ctx.createRadialGradient(w * 0.18, h * 0.82, 20, w * 0.18, h * 0.82, 640);
    goldMesh.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
    goldMesh.addColorStop(1, 'rgba(5, 6, 10, 0)');
    ctx.fillStyle = goldMesh;
    ctx.fillRect(0, 0, w, h);
  }

  drawCollectorBackdropDetails(
    ctx,
    w,
    h,
    `ARCHIVE SERIAL // RYX-${new Date().getFullYear()}-WRP0${slideIndex + 1}`,
    '#D4AF37',
    '#A855F7'
  );
  drawFilmGrainOverlay(ctx, w, h);

  drawFourPointSparkle(ctx, 88, 224, 15, '#F5E6C4', 0.85);
  drawFourPointSparkle(ctx, w - 92, 260, 13, '#C4B5FD', 0.8);
  drawFourPointSparkle(ctx, w - 102, h - 165, 14, '#D4AF37', 0.78);
}

function drawStoryChrome(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mode: 'monthly' | 'yearly' | 'all_time',
  periodText: string,
  slideIndex: number
) {
  // Top-left minimal editorial crest
  ctx.fillStyle = '#F5E6C4';
  ctx.font = `900 22px ${SANS_FONT_FAMILY}`;
  drawTrackedText(ctx, 'RYUXY', 72, 92, 3.6, 'left');
  ctx.fillStyle = 'rgba(248, 246, 240, 0.56)';
  ctx.font = `600 13px ${MONO_FONT_FAMILY}`;
  drawTrackedText(
    ctx,
    `WRAPPED • ${mode === 'all_time' ? 'ALL-TIME' : mode === 'yearly' ? 'YEAR' : 'MONTH'}`,
    72,
    118,
    2.4,
    'left'
  );

  // Top-right period capsule
  const badgeText = periodText;
  ctx.font = `700 14px ${MONO_FONT_FAMILY}`;
  const badgeW = Math.min(380, Math.ceil(measureTrackedTextWidth(ctx, badgeText, 1.6) + 38));
  const badgeX = w - 72 - badgeW;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  roundRectPath(ctx, badgeX, 68, badgeW, 38, 19);
  ctx.fill();
  ctx.fillStyle = '#F5E6C4';
  drawTrackedText(ctx, badgeText, badgeX + badgeW / 2, 92, 1.6, 'center');

  // Footer
  ctx.fillStyle = 'rgba(248, 246, 240, 0.56)';
  ctx.font = `700 16px ${MONO_FONT_FAMILY}`;
  drawTrackedText(ctx, 'RYUXY.APP/WRAPPED', 72, h - 68, 2.4, 'left');
  ctx.fillStyle = 'rgba(238, 212, 146, 0.88)';
  drawTrackedText(ctx, `0${slideIndex + 1} / 05`, w - 72, h - 68, 2.0, 'right');
  ctx.textAlign = 'left';
}

export async function generateWrappedSlideBlob(params: WrappedSlideParams): Promise<Blob> {
  await ensureWrappedFontsReady();

  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const slideIndex = params.slideIndex ?? 0;
  const mode = params.mode ?? 'monthly';
  const yearNum = params.yearNumber || String(new Date().getFullYear());
  const rawPeriod = (params.periodLabel || params.monthLabel || yearNum).trim().toUpperCase();
  const estimatedHours = params.estimatedHours ?? 0;
  const hoursDisplay = formatWrappedHours(estimatedHours);

  const topTitles = params.topTitles ?? [];
  const topOne = topTitles[0] ?? null;
  const topGenres = params.topGenres ?? [];

  drawWrappedStoryBackdrop(ctx, w, h, slideIndex);

  // Subtle top atmospheric cover wash when real artwork is available
  const bgImg = await loadImageSafe(topOne?.coverImage || params.backdropImageUrl);
  if (bgImg) {
    try {
      ctx.save();
      ctx.globalAlpha = slideIndex === 0 ? 0.2 : slideIndex === 1 ? 0.16 : 0.13;
      if ('filter' in ctx) ctx.filter = 'blur(38px) saturate(1.25)';
      drawCoverFitImage(ctx, bgImg, -60, -40, w + 120, h * 0.62);
      ctx.restore();
      const scrim = ctx.createLinearGradient(0, 0, 0, h * 0.68);
      scrim.addColorStop(0, 'rgba(6,6,10,0.38)');
      scrim.addColorStop(0.68, 'rgba(6,6,10,0.88)');
      scrim.addColorStop(1, 'rgba(6,6,10,1)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h * 0.68);
    } catch {
      // ignore blur issues
    }
  }

  drawStoryChrome(ctx, w, h, mode, rawPeriod, slideIndex);

  // =========================================================================
  // SLIDE 0: HERO OPENING — Dramatic Full-Bleed Cosmic Violet/Crimson Burst
  // =========================================================================
  if (slideIndex === 0) {
    // Subtle obsidian cover collage strip behind center stage
    const collageCovers = topTitles
      .map((t) => t.coverImage)
      .filter((u): u is string => Boolean(u))
      .slice(0, 3);
    if (collageCovers.length >= 2) {
      const imgs = await Promise.all(collageCovers.map((u) => loadImageSafe(u)));
      const cardCoords = [
        {x: 118, y: 1320, rot: -0.14},
        {x: w - 278, y: 1300, rot: 0.14},
        {x: w / 2 - 80, y: 1340, rot: 0},
      ];
      imgs.forEach((im, cIdx) => {
        if (!im) return;
        const pos = cardCoords[cIdx];
        if (!pos) return;
        ctx.save();
        ctx.globalAlpha = cIdx === 2 ? 0.34 : 0.24;
        ctx.translate(pos.x + 80, pos.y + 115);
        ctx.rotate(pos.rot);
        roundRectPath(ctx, -80, -115, 160, 230, 18);
        ctx.clip();
        drawCoverFitImage(ctx, im, -80, -115, 160, 230);
        ctx.restore();
      });
    }

    drawFourPointSparkle(ctx, w / 2 - 310, 410, 28, '#C4B5FD', 0.92);
    drawFourPointSparkle(ctx, w / 2 + 300, 620, 24, '#F5E6C4', 0.92);
    drawFourPointSparkle(ctx, w / 2 + 240, 1210, 20, '#FB7185', 0.85);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#EED492';
    ctx.font = `700 22px ${MONO_FONT_FAMILY}`;
    drawTrackedText(
      ctx,
      mode === 'all_time'
        ? 'COMPLETE ARCHIVE'
        : mode === 'yearly'
        ? 'THE VAULT ARCHIVE'
        : `${rawPeriod} EDITION`,
      w / 2,
      320,
      5.2,
      'center'
    );

    const monthOnly = rawPeriod.replace(/\s+\d{4}$/, '').trim();
    if (mode === 'monthly' && monthOnly) {
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `800 92px ${DISPLAY_FONT_FAMILY}`;
      ctx.fillText(monthOnly.slice(0, 14), w / 2, 430);
    }

    const heroGrad = ctx.createLinearGradient(180, 440, w - 180, 820);
    heroGrad.addColorStop(0, '#FFFFFF');
    heroGrad.addColorStop(0.45, '#DDD6FE');
    heroGrad.addColorStop(0.78, '#F5E6C4');
    heroGrad.addColorStop(1, '#FB7185');
    ctx.fillStyle = heroGrad;
    ctx.font = `800 ${
      mode === 'all_time' ? 180 : mode === 'yearly' ? 236 : 176
    }px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText(
      mode === 'all_time' ? 'ALL-TIME' : yearNum,
      w / 2,
      mode === 'monthly' ? 596 : 565
    );

    ctx.fillStyle = '#FAF8F5';
    ctx.font = `800 ${
      mode === 'all_time' ? 156 : mode === 'yearly' ? 168 : 144
    }px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText('WRAPPED', w / 2, mode === 'monthly' ? 736 : 726);

    // Ambient radial highlight behind giant hours metric (NO boxy bordered rectangle)
    const hoursAura = ctx.createRadialGradient(w / 2, 1110, 20, w / 2, 1110, 400);
    hoursAura.addColorStop(0, 'rgba(168, 85, 247, 0.24)');
    hoursAura.addColorStop(0.55, 'rgba(225, 29, 72, 0.14)');
    hoursAura.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = hoursAura;
    ctx.fillRect(0, 760, w, 700);

    ctx.fillStyle = '#C4B5FD';
    ctx.font = `700 22px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, 'TIME EXPERIENCED', w / 2, 930, 4.4, 'center');

    const hrsGrad = ctx.createLinearGradient(260, 960, w - 260, 1190);
    hrsGrad.addColorStop(0, '#FFFFFF');
    hrsGrad.addColorStop(0.55, '#F5E6C4');
    hrsGrad.addColorStop(1, '#D4AF37');
    ctx.fillStyle = hrsGrad;
    ctx.font = `800 206px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText(`${hoursDisplay}H`, w / 2, 1132);

    // Sleek editorial accent divider
    const ruleGrad = ctx.createLinearGradient(240, 0, w - 240, 0);
    ruleGrad.addColorStop(0, 'rgba(168, 85, 247, 0)');
    ruleGrad.addColorStop(0.5, 'rgba(238, 212, 146, 0.65)');
    ruleGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = ruleGrad;
    ctx.fillRect(240, 1198, w - 480, 2);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 26px ${MONO_FONT_FAMILY}`;
    ctx.fillText(
      `${params.episodesLogged.toLocaleString()} EPS   •   ${params.chaptersLogged.toLocaleString()} CH   •   ${params.moviesLogged.toLocaleString()} FILMS`,
      w / 2,
      1264
    );

    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.font = `700 20px ${MONO_FONT_FAMILY}`;
    drawTrackedText(
      ctx,
      `CURATED FOR ${(params.displayName || 'EXPLORER').toUpperCase().slice(0, 24)}`,
      w / 2,
      1660,
      3.4,
      'center'
    );
    return canvasToBlob(canvas);
  }

  // =========================================================================
  // SLIDE 1: #1 TITLE VIP COLLECTOR PASS — Asymmetric Silhouette + RIGHT Spine
  // =========================================================================
  if (slideIndex === 1) {
    const passX = 56;
    const passY = 172;
    const passW = w - 112;
    const passH = h - 332;
    const spineW = 78;

    ctx.save();
    asymmetricRectPath(ctx, passX, passY, passW, passH, 12, 116, 42, 42);
    const cardBg = ctx.createLinearGradient(passX, passY, passX + passW, passY + passH);
    cardBg.addColorStop(0, '#12111D');
    cardBg.addColorStop(0.55, '#0C0C14');
    cardBg.addColorStop(1, '#140E1A');
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.clip();

    // Soft internal ambient spotlight inside pass
    const passGlow = ctx.createRadialGradient(
      passX + (passW - spineW) * 0.5,
      passY + 460,
      30,
      passX + (passW - spineW) * 0.5,
      passY + 460,
      520
    );
    passGlow.addColorStop(0, 'rgba(168, 85, 247, 0.28)');
    passGlow.addColorStop(0.5, 'rgba(212, 175, 55, 0.10)');
    passGlow.addColorStop(1, 'rgba(12, 12, 20, 0)');
    ctx.fillStyle = passGlow;
    ctx.fillRect(passX, passY, passW - spineW, passH);

    // Glossy iridescent purple-to-champagne-gold vertical spine ALONG THE RIGHT EDGE
    const spineX = passX + passW - spineW;
    const spineGrad = ctx.createLinearGradient(spineX, passY, spineX, passY + passH);
    spineGrad.addColorStop(0, '#7C3AED');
    spineGrad.addColorStop(0.38, '#C026D3');
    spineGrad.addColorStop(0.72, '#E5A93C');
    spineGrad.addColorStop(1, '#F5E6C4');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(spineX, passY, spineW, passH);

    // Glossy specular sheen overlay along the spine
    const sheen = ctx.createLinearGradient(spineX, passY, spineX + spineW, passY);
    sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(0.3, 'rgba(255,255,255,0.04)');
    sheen.addColorStop(0.75, 'rgba(0,0,0,0.16)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.18)');
    ctx.fillStyle = sheen;
    ctx.fillRect(spineX, passY, spineW, passH);

    // Spine stamped vertical label along the right edge
    ctx.save();
    ctx.translate(spineX + spineW / 2 - 5, passY + passH / 2 + 24);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#09090D';
    ctx.font = `800 20px ${MONO_FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      `${mode === 'all_time' ? 'ALL-TIME' : yearNum} WRAPPED  •  VAULT ARCHIVE`,
      0,
      0
    );
    ctx.restore();
    ctx.restore();

    // Outer asymmetric pass iridescent edge highlight
    const borderGrad = ctx.createLinearGradient(passX, passY, passX + passW, passY + passH);
    borderGrad.addColorStop(0, 'rgba(196, 181, 253, 0.72)');
    borderGrad.addColorStop(0.55, 'rgba(212, 175, 55, 0.75)');
    borderGrad.addColorStop(1, 'rgba(244, 63, 94, 0.55)');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 2.5;
    asymmetricRectPath(ctx, passX, passY, passW, passH, 12, 116, 42, 42);
    ctx.stroke();

    const cx = passX + (passW - spineW) / 2;
    const contentMaxW = passW - spineW - 96;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#EED492';
    ctx.font = `700 20px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, 'NO. 01 MOST ARCHIVED TITLE', cx, passY + 96, 3.4, 'center');

    // Circular #1 Cover Portrait framed in 3-Ring Concentric Metallic Bezel
    const artR = 232;
    const artCy = passY + 412;
    const topImg = topOne ? await loadImageSafe(topOne.coverImage) : null;
    drawThreeRingMedallion(
      ctx,
      cx,
      artCy,
      artR,
      '#22D3EE',
      '#A855F7',
      '#F5E6C4',
      topImg,
      'R'
    );

    if (topOne) {
      ctx.fillStyle = '#FAF8F5';
      const tSize = topOne.title.length > 28 ? 64 : 78;
      ctx.font = `800 ${tSize}px ${DISPLAY_FONT_FAMILY}`;
      const endY = drawWrappedText(
        ctx,
        topOne.title.toUpperCase(),
        cx,
        artCy + artR + 104,
        contentMaxW,
        tSize + 4,
        3
      );

      ctx.fillStyle = '#DDD6FE';
      ctx.font = `700 24px ${MONO_FONT_FAMILY}`;
      ctx.fillText((topOne.subtitle || '').toUpperCase(), cx, endY + 24);
    } else {
      ctx.fillStyle = '#FAF8F5';
      ctx.font = `800 62px ${DISPLAY_FONT_FAMILY}`;
      drawWrappedText(
        ctx,
        'NO TITLES LOGGED IN THIS PERIOD',
        cx,
        artCy + artR + 110,
        contentMaxW,
        68,
        2
      );
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 22px ${MONO_FONT_FAMILY}`;
      ctx.fillText('TRACK ANIME, MANGA OR CINEMA TO FILL YOUR PASS', cx, artCy + artR + 215);
    }

    // Bottom 3 editorial stat columns inside pass (clean hairline dividers, NO boxy card border)
    const footY = passY + passH - 186;
    const innerLeft = passX + 46;
    const innerW = passW - spineW - 92;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(innerLeft, footY, innerW, 1.5);

    const cols = [
      {label: 'COMPLETED', val: params.titlesCompleted.toLocaleString()},
      {label: 'TOP GENRE', val: (params.topGenre || 'None Yet').toUpperCase().slice(0, 11)},
      {label: 'HOURS', val: `${hoursDisplay}H`},
    ];
    const cw = innerW / 3;
    cols.forEach((c, idx) => {
      const colX = innerLeft + cw * idx + cw / 2;
      if (idx > 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.fillRect(innerLeft + cw * idx, footY + 26, 1.5, 96);
      }
      ctx.fillStyle = '#94A3B8';
      ctx.font = `700 15px ${MONO_FONT_FAMILY}`;
      ctx.fillText(c.label, colX, footY + 56);
      ctx.fillStyle = '#F5E6C4';
      ctx.font = `800 44px ${DISPLAY_FONT_FAMILY}`;
      ctx.fillText(c.val, colX, footY + 114);
    });
    return canvasToBlob(canvas);
  }

  // =========================================================================
  // SLIDE 2: YOUR TOP 5 — Editorial Numbered Countdown (Zero Heavy Boxes)
  // =========================================================================
  if (slideIndex === 2) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FB7185';
    ctx.font = `700 20px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, 'HEAVY ROTATION', 72, 232, 4.4, 'left');

    const titleGrad = ctx.createLinearGradient(72, 250, 720, 360);
    titleGrad.addColorStop(0, '#FFFFFF');
    titleGrad.addColorStop(0.65, '#F5E6C4');
    titleGrad.addColorStop(1, '#FB7185');
    ctx.fillStyle = titleGrad;
    ctx.font = `800 112px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText('YOUR TOP 5', 72, 338);

    const list = topTitles.slice(0, 5);
    const loadedCovers = await Promise.all(list.map((item) => loadImageSafe(item.coverImage)));

    if (list.length === 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#E2E8F0';
      ctx.font = `800 56px ${DISPLAY_FONT_FAMILY}`;
      ctx.fillText('NO LOGGED TITLES IN THIS PERIOD', w / 2, 860);
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 22px ${MONO_FONT_FAMILY}`;
      ctx.fillText('TRACK OR RATE ITEMS TO BUILD YOUR REAL COUNTDOWN', w / 2, 920);
    } else {
      const startY = 408;
      const rowStep = 268;
      const rankGradients: [string, string][] = [
        ['#FFF5CC', '#D4AF37'],
        ['#F8FAFC', '#94A3B8'],
        ['#FDBA74', '#C2410C'],
        ['#DDD6FE', '#8B5CF6'],
        ['#FDA4AF', '#E11D48'],
      ];

      list.forEach((item, idx) => {
        const y = startY + idx * rowStep;
        if (idx > 0) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
          ctx.fillRect(72, y - 28, w - 144, 1.5);
        }

        if (idx === 0) {
          const glow = ctx.createRadialGradient(260, y + 100, 10, 260, y + 100, 340);
          glow.addColorStop(0, 'rgba(212, 175, 55, 0.16)');
          glow.addColorStop(1, 'rgba(6, 6, 10, 0)');
          ctx.fillStyle = glow;
          ctx.fillRect(60, y - 20, w - 120, 240);
        }

        // Giant metallic editorial rank numeral
        const [cTop, cBot] = rankGradients[idx] || ['#E2E8F0', '#94A3B8'];
        const numGrad = ctx.createLinearGradient(72, y + 36, 72, y + 168);
        numGrad.addColorStop(0, cTop);
        numGrad.addColorStop(1, cBot);
        ctx.fillStyle = numGrad;
        ctx.font = `800 116px ${DISPLAY_FONT_FAMILY}`;
        ctx.textAlign = 'left';
        ctx.fillText(`#${idx + 1}`, 72, y + 144);

        // Crisp cover thumbnail
        const thumbX = 212;
        const thumbY = y + 8;
        const thumbW = 132;
        const thumbH = 194;
        const img = loadedCovers[idx];
        if (idx === 0) {
          ctx.fillStyle = 'rgba(212, 175, 55, 0.55)';
          roundRectPath(ctx, thumbX - 3, thumbY - 3, thumbW + 6, thumbH + 6, 18);
          ctx.fill();
        }
        if (img) {
          ctx.save();
          roundRectPath(ctx, thumbX, thumbY, thumbW, thumbH, 16);
          ctx.clip();
          drawCoverFitImage(ctx, img, thumbX, thumbY, thumbW, thumbH);
          ctx.restore();
        } else {
          ctx.fillStyle = '#14141F';
          roundRectPath(ctx, thumbX, thumbY, thumbW, thumbH, 16);
          ctx.fill();
        }

        ctx.textAlign = 'left';
        ctx.fillStyle = '#FAF8F5';
        ctx.font = `800 44px ${DISPLAY_FONT_FAMILY}`;
        drawWrappedText(ctx, item.title.toUpperCase(), 376, y + 74, w - 448, 48, 2);

        ctx.fillStyle = idx === 0 ? '#EED492' : '#CBD5E1';
        ctx.font = `700 22px ${MONO_FONT_FAMILY}`;
        ctx.fillText(
          (item.subtitle || item.mediaType || '').toUpperCase(),
          376,
          y + 186
        );
      });
    }
    return canvasToBlob(canvas);
  }

  // =========================================================================
  // SLIDE 3: VIEWER ARCHETYPE & TRUE MIX — Iridescent Aura + Proportional Mix
  // =========================================================================
  if (slideIndex === 3) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 20px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, 'VIEWER ARCHETYPE', w / 2, 224, 4.4, 'center');

    const avSize = 248;
    const avCx = w / 2;
    const avCy = 420;
    const avImg = await loadImageSafe(params.avatarUrl);
    drawThreeRingMedallion(
      ctx,
      avCx,
      avCy,
      avSize / 2,
      '#22D3EE',
      '#A855F7',
      '#D4AF37',
      avImg,
      (params.displayName || 'R').slice(0, 1).toUpperCase()
    );

    const archGrad = ctx.createLinearGradient(160, 610, w - 160, 770);
    archGrad.addColorStop(0, '#FFFFFF');
    archGrad.addColorStop(0.65, '#DDD6FE');
    archGrad.addColorStop(1, '#F5E6C4');
    ctx.fillStyle = archGrad;
    ctx.font = `800 84px ${DISPLAY_FONT_FAMILY}`;
    const archEndY = drawWrappedText(
      ctx,
      (params.personaTitle || 'Vault Tactician').toUpperCase(),
      w / 2,
      650,
      880,
      86,
      2
    );

    const wrappedLvl = params.lifetimeLevel ?? 1;
    const wrappedLevelMeta = getLevelTitle(wrappedLvl);
    const rankRoleKey =
      params.userRole === 'owner' || params.userRole === 'monarch'
        ? 'monarch'
        : params.userRole === 'admin' || params.userRole === 'sentinel'
        ? 'sentinel'
        : null;
    const rankPal = getLevelOrRolePalette(wrappedLvl, params.userRole);

    ctx.fillStyle = rankPal.label;
    ctx.font = `700 22px ${MONO_FONT_FAMILY}`;
    ctx.fillText(
      `LV.${wrappedLvl}  •  ${wrappedLevelMeta.title.toUpperCase()}  •  ${params.streak}D STREAK`,
      w / 2,
      archEndY + 26
    );

    if (rankRoleKey) {
      const slide3CrestImg = await loadImageSafe(getCrestImagePath(rankRoleKey));
      drawCanvasHeraldicCrest(
        ctx,
        w / 2,
        archEndY + 94,
        40,
        rankRoleKey,
        rankPal.primary,
        rankPal.secondary,
        rankPal.label,
        slide3CrestImg
      );
    }

    // True Vault Content Mix Ribbon
    const mixY = 978;
    const rawAnime = Math.max(0, Math.round(params.animePct ?? 0));
    const rawManga = Math.max(0, Math.round(params.mangaPct ?? 0));
    const rawCinema = Math.max(0, Math.round(params.cinemaPct ?? 0));
    const totalPct = rawAnime + rawManga + rawCinema;
    const barX = 84;
    const barW = w - 168;
    const barH = 26;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#CBD5E1';
    ctx.font = `700 19px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, 'VAULT CONTENT MIX', barX, mixY, 3.2, 'left');

    ctx.save();
    roundRectPath(ctx, barX, mixY + 34, barW, barH, 13);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    ctx.clip();
    if (totalPct > 0) {
      const wA = barW * (rawAnime / totalPct);
      const wM = barW * (rawManga / totalPct);
      const wC = Math.max(0, barW - wA - wM);
      ctx.fillStyle = '#E11D48';
      ctx.fillRect(barX, mixY + 34, wA, barH);
      ctx.fillStyle = '#D4AF37';
      ctx.fillRect(barX + wA, mixY + 34, wM, barH);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(barX + wA + wM, mixY + 34, wC, barH);
    }
    ctx.restore();

    const legend = [
      {label: `ANIME ${rawAnime}%`, color: '#FB7185', x: barX, align: 'left' as const},
      {label: `MANGA ${rawManga}%`, color: '#F5E6C4', x: w / 2, align: 'center' as const},
      {label: `CINEMA ${rawCinema}%`, color: '#7DD3FC', x: w - barX, align: 'right' as const},
    ];
    legend.forEach((item) => {
      ctx.fillStyle = item.color;
      ctx.font = `700 22px ${MONO_FONT_FAMILY}`;
      drawTrackedText(ctx, item.label, item.x, mixY + 104, 1.4, item.align);
    });

    // Editorial stat callouts (NO boxed bordered cards)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(barX, 1178, barW, 1.5);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 18px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, 'TOP GENRE IN PERIOD', w / 2, 1260, 3.2, 'center');
    ctx.fillStyle = '#F5E6C4';
    ctx.font = `800 92px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText((params.topGenre || 'None Yet').toUpperCase().slice(0, 18), w / 2, 1358);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(w / 2 - 140, 1412, 280, 1.5);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 18px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, 'TITLES COMPLETED', w / 2, 1486, 3.2, 'center');
    ctx.fillStyle = '#C4B5FD';
    ctx.font = `800 98px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText(params.titlesCompleted.toLocaleString(), w / 2, 1586);

    return canvasToBlob(canvas);
  }

  // =========================================================================
  // SLIDE 4: "YOUR YEAR IN RYUXY" SUMMARY POSTER — Halo + 2-Col Titles & Genres
  // =========================================================================
  ctx.textAlign = 'center';
  ctx.fillStyle = '#EED492';
  ctx.font = `700 21px ${MONO_FONT_FAMILY}`;
  drawTrackedText(
    ctx,
    mode === 'all_time'
      ? 'YOUR ALL-TIME IN RYUXY'
      : mode === 'yearly'
      ? `YOUR ${yearNum} IN RYUXY`
      : `YOUR ${rawPeriod} IN RYUXY`,
    w / 2,
    206,
    4.2,
    'center'
  );

  // 3-Ring Concentric Metallic Bezel around #1 cover artwork (or avatar if empty)
  const haloR = 172;
  const haloCy = 416;
  const posterImg = await loadImageSafe(topOne?.coverImage || params.avatarUrl);
  drawThreeRingMedallion(
    ctx,
    w / 2,
    haloCy,
    haloR,
    '#22D3EE',
    '#A855F7',
    '#D4AF37',
    posterImg,
    (params.displayName || 'R').slice(0, 1).toUpperCase()
  );

  ctx.fillStyle = '#FAF8F5';
  ctx.font = `800 56px ${DISPLAY_FONT_FAMILY}`;
  ctx.fillText((params.displayName || 'Ryuxy Explorer').slice(0, 24).toUpperCase(), w / 2, 656);

  // Clean 2-column Top 5 editorial layout (Top Titles 1-5 Left, Top Genres 1-5 Right)
  const listTopY = 740;
  const leftColX = 76;
  const rightColX = w / 2 + 34;
  const colWidth = w / 2 - 110;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(76, listTopY - 26, w - 152, 1.5);
  ctx.fillRect(w / 2, listTopY + 4, 1.5, 646);

  // Left Column: TOP TITLES (1-5)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#D4AF37';
  ctx.font = `700 18px ${MONO_FONT_FAMILY}`;
  drawTrackedText(ctx, 'TOP TITLES', leftColX, listTopY + 34, 2.8, 'left');

  const summaryTitles = topTitles.slice(0, 5);
  if (summaryTitles.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = `600 24px ${SANS_FONT_FAMILY}`;
    ctx.fillText('No titles logged yet', leftColX, listTopY + 114);
  } else {
    summaryTitles.forEach((item, idx) => {
      const y = listTopY + 108 + idx * 116;
      ctx.fillStyle = idx === 0 ? '#F5E6C4' : '#94A3B8';
      ctx.font = `800 32px ${DISPLAY_FONT_FAMILY}`;
      ctx.fillText(`${idx + 1}.`, leftColX, y);

      ctx.fillStyle = '#FAF8F5';
      ctx.font = `800 32px ${DISPLAY_FONT_FAMILY}`;
      const afterY = drawWrappedText(
        ctx,
        item.title.toUpperCase(),
        leftColX + 38,
        y,
        colWidth - 40,
        34,
        2
      );
      if (item.subtitle) {
        ctx.fillStyle = idx === 0 ? '#DDD6FE' : '#94A3B8';
        ctx.font = `600 14px ${MONO_FONT_FAMILY}`;
        ctx.fillText(item.subtitle.toUpperCase(), leftColX + 38, Math.min(y + 58, afterY + 12));
      }
    });
  }

  // Right Column: TOP GENRES (1-5)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FB7185';
  ctx.font = `700 18px ${MONO_FONT_FAMILY}`;
  drawTrackedText(ctx, 'TOP GENRES', rightColX, listTopY + 34, 2.8, 'left');

  const summaryGenres = topGenres.slice(0, 5);
  if (summaryGenres.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = `600 24px ${SANS_FONT_FAMILY}`;
    ctx.fillText('No genres tracked yet', rightColX, listTopY + 114);
  } else {
    summaryGenres.forEach((genreItem, idx) => {
      const y = listTopY + 108 + idx * 116;
      ctx.fillStyle = idx === 0 ? '#F5E6C4' : '#94A3B8';
      ctx.font = `800 32px ${DISPLAY_FONT_FAMILY}`;
      ctx.fillText(`${idx + 1}.`, rightColX, y);

      ctx.fillStyle = '#FAF8F5';
      ctx.font = `800 34px ${DISPLAY_FONT_FAMILY}`;
      ctx.fillText(genreItem.name.toUpperCase().slice(0, 16), rightColX + 38, y);

      ctx.fillStyle = idx === 0 ? '#EED492' : '#94A3B8';
      ctx.font = `600 15px ${MONO_FONT_FAMILY}`;
      ctx.fillText(
        `${genreItem.count} ${genreItem.count === 1 ? 'TITLE' : 'TITLES'}`,
        rightColX + 38,
        y + 30
      );
    });
  }

  // Summary Sovereign Crest badge top-right of portrait (Monarch / Sentinel only)
  const summaryRankKey =
    params.userRole === 'owner' || params.userRole === 'monarch'
      ? 'monarch'
      : params.userRole === 'admin' || params.userRole === 'sentinel'
      ? 'sentinel'
      : null;
  if (summaryRankKey) {
    const summaryPal = getLevelOrRolePalette(params.lifetimeLevel ?? 1, params.userRole);
    const summaryCrestImg = await loadImageSafe(getCrestImagePath(summaryRankKey));
    drawCanvasHeraldicCrest(
      ctx,
      w / 2 + 178,
      haloCy + 110,
      46,
      summaryRankKey,
      summaryPal.primary,
      summaryPal.secondary,
      summaryPal.label,
      summaryCrestImg
    );
  }

  // Bold Bottom Stats Strip + Optional Episode Journal Highlight
  const hasJournals = Array.isArray(params.journalHighlights) && params.journalHighlights.length > 0;
  const sumY = hasJournals ? 1396 : 1432;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(76, sumY, w - 152, 1.5);

  const statWidth = (w - 152) / 3;
  const summaryStats = [
    {label: 'HOURS', value: `${hoursDisplay}H`, color: '#F5E6C4'},
    {label: 'COMPLETED', value: params.titlesCompleted.toLocaleString(), color: '#6EE7B7'},
    {
      label: 'EPS & CH',
      value: `${(params.episodesLogged + params.chaptersLogged).toLocaleString()}`,
      color: '#DDD6FE',
    },
  ];
  summaryStats.forEach((s, idx) => {
    const colCenter = 76 + statWidth * idx + statWidth / 2;
    if (idx > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(76 + statWidth * idx, sumY + 26, 1.5, 118);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 16px ${MONO_FONT_FAMILY}`;
    ctx.fillText(s.label, colCenter, sumY + 56);
    ctx.fillStyle = s.color;
    ctx.font = `800 68px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText(s.value, colCenter, sumY + 130);
  });

  if (hasJournals && params.journalHighlights) {
    const jTopY = sumY + 170;
    const jBoxW = w - 152;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    roundRectPath(ctx, 76, jTopY, jBoxW, 206, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F5E6C4';
    ctx.font = `700 15px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, 'EPISODE JOURNAL HIGHLIGHTS', 108, jTopY + 38, 2.4, 'left');

    params.journalHighlights.slice(0, 2).forEach((jh, jIdx) => {
      const rowY = jTopY + 78 + jIdx * 62;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 20px ${SANS_FONT_FAMILY}`;
      ctx.fillText(
        `${jh.title.slice(0, 34)} (${jh.isManga ? 'Ch' : 'Ep'} ${jh.ep})`,
        108,
        rowY
      );
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `500 18px ${SANS_FONT_FAMILY}`;
      ctx.fillText(`"${jh.text.replace(/\s+/g, ' ').slice(0, 68)}"`, 108, rowY + 26);
    });
  }

  return canvasToBlob(canvas);
}

export async function generateWrappedShareCardBlob(params: WrappedSlideParams): Promise<Blob> {
  return generateWrappedSlideBlob({...params, slideIndex: params.slideIndex ?? 4});
}

export async function generateViralMilestoneShareCardBlob(params: {
  animeTitle: string;
  seasonEpisodeLabel: string;
  rating: number;
  ratingSource: 'IMDb' | 'MAL';
  hypeTag?: string;
  coverImage?: string;
}): Promise<Blob> {
  await ensureWrappedFontsReady();
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawWrappedStoryBackdrop(ctx, w, h, 4);

  const bgImg = await loadImageSafe(params.coverImage);
  if (bgImg) {
    try {
      ctx.save();
      ctx.globalAlpha = 0.56;
      drawCoverFitImage(ctx, bgImg, 0, 0, w, h * 0.72);
      ctx.restore();
    } catch {
      // ignore cover draw issue
    }
  }

  const scrim = ctx.createLinearGradient(0, 180, 0, h);
  scrim.addColorStop(0, 'rgba(6,6,10,0.2)');
  scrim.addColorStop(0.45, 'rgba(6,6,10,0.75)');
  scrim.addColorStop(0.75, 'rgba(6,6,10,0.97)');
  scrim.addColorStop(1, 'rgba(6,6,10,1)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, w, h);

  // Header brand badge
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F5E6C4';
  ctx.font = `700 22px ${MONO_FONT_FAMILY}`;
  drawTrackedText(ctx, 'RYUXY VIRAL MILESTONE', w / 2, 130, 5.4, 'center');

  if (params.hypeTag) {
    ctx.fillStyle = '#FB7185';
    ctx.font = `700 24px ${MONO_FONT_FAMILY}`;
    drawTrackedText(ctx, params.hypeTag.toUpperCase().slice(0, 40), w / 2, 184, 3.6, 'center');
  }

  // Giant metallic rating flanked by golden laurel accents
  const ratingY = 1120;
  const ratingText = params.rating.toFixed(1);
  const goldGrad = ctx.createLinearGradient(w / 2 - 220, ratingY - 220, w / 2 + 220, ratingY + 40);
  goldGrad.addColorStop(0, '#FFF6D6');
  goldGrad.addColorStop(0.45, '#F5C451');
  goldGrad.addColorStop(1, '#B8860B');

  ctx.fillStyle = goldGrad;
  ctx.font = `800 250px ${DISPLAY_FONT_FAMILY}`;
  ctx.fillText(ratingText, w / 2, ratingY);

  // Gold laurel arcs around score
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.85)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(w / 2 - 270, ratingY - 82, 92, Math.PI * 0.65, Math.PI * 1.38);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2 + 270, ratingY - 82, 92, -Math.PI * 0.38, Math.PI * 0.35);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#F5C451';
  ctx.font = `800 26px ${MONO_FONT_FAMILY}`;
  drawTrackedText(
    ctx,
    `${params.ratingSource.toUpperCase()} EPISODE SCORE`,
    w / 2,
    ratingY + 62,
    4.6,
    'center'
  );

  // Title & Season/Episode line
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 64px ${DISPLAY_FONT_FAMILY}`;
  const textY = drawWrappedText(ctx, params.animeTitle, w / 2, 1320, w - 140, 76, 2);

  ctx.fillStyle = '#C4B5FD';
  ctx.font = `700 32px ${MONO_FONT_FAMILY}`;
  drawTrackedText(ctx, params.seasonEpisodeLabel.toUpperCase(), w / 2, textY + 34, 4.2, 'center');

  // Footer
  ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.font = `600 22px ${MONO_FONT_FAMILY}`;
  drawTrackedText(ctx, 'TRACKED ON RYUXY', w / 2, h - 110, 4.0, 'center');

  return canvasToBlob(canvas);
}

export function sanitizeShareFileName(fileName: string, fallback = 'ryuxy-card.png'): string {
  const cleaned = String(fileName || '')
    .replace(/[^a-z0-9._-]/gi, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+/, '');
  return cleaned || fallback;
}

export async function saveCardBlobToDevice(params: {
  blob: Blob;
  fileName: string;
}): Promise<{status: 'pictures' | 'documents' | 'downloaded'; pathLabel: string}> {
  const safeName = sanitizeShareFileName(params.fileName);

  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToBase64Payload(params.blob);
    try {
      await Filesystem.requestPermissions();
    } catch {
      // Proceed even if runtime already granted or uses scoped Documents fallback
    }

    try {
      await Filesystem.writeFile({
        path: `Pictures/Ryuxy/${safeName}`,
        data: base64Data,
        directory: Directory.ExternalStorage,
        recursive: true,
      });
      return {status: 'pictures', pathLabel: 'Pictures/Ryuxy'};
    } catch {
      await Filesystem.writeFile({
        path: `Ryuxy/${safeName}`,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
      return {status: 'documents', pathLabel: 'Documents/Ryuxy'};
    }
  }

  const url = URL.createObjectURL(params.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return {status: 'downloaded', pathLabel: safeName};
}

export async function generateWrappedStoryVideoBlob(
  params: WrappedSlideParams & {onProgress?: (pct: number) => void}
): Promise<Blob> {
  const {onProgress, ...slideParams} = params;
  onProgress?.(2);

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Animated Story Video export requires MediaRecorder support in this browser.');
  }

  const offscreen = document.createElement('canvas');
  offscreen.width = 1080;
  offscreen.height = 1920;
  if (typeof offscreen.captureStream !== 'function') {
    throw new Error('Canvas video captureStream is unsupported in this browser.');
  }

  const ctx = offscreen.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const selectedMime = mimeCandidates.find(
    (mime) => typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(mime)
  );
  if (!selectedMime) {
    throw new Error('No supported video recording codec found on this device.');
  }

  // Render all 5 slides first
  const slideUrls: string[] = [];
  const slideImages: HTMLImageElement[] = [];
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  try {
    for (let i = 0; i < 5; i += 1) {
      const blob = await generateWrappedSlideBlob({...slideParams, slideIndex: i as 0 | 1 | 2 | 3 | 4});
      const url = URL.createObjectURL(blob);
      slideUrls.push(url);
      const img = await loadImageElementFromUrl(url);
      if (!img) throw new Error(`Could not decode slide ${i + 1}.`);
      slideImages.push(img);
      onProgress?.(8 + (i + 1) * 6);
    }

    stream = offscreen.captureStream(30);
    recorder = new MediaRecorder(stream, {
      mimeType: selectedMime,
      videoBitsPerSecond: 4_500_000,
    });
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    let recorderError: Error | null = null;
    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder!.onerror = () => {
        const err = new Error('Video recording failed.');
        recorderError = err;
        reject(err);
      };
      recorder!.onstop = () => {
        const outBlob = new Blob(chunks, {type: selectedMime});
        onProgress?.(100);
        resolve(outBlob);
      };
    });
    // Ensure mid-loop MediaRecorder failures never surface as unhandledRejection before donePromise is awaited
    void donePromise.catch(() => undefined);

    const slideDurationMs = 2600; // 5 slides x 2.6s = 13.0s loop
    const transitionMs = 420;
    const totalDurationMs = slideDurationMs * 5;
    const fps = 30;
    const frameIntervalMs = Math.round(1000 / fps);
    const totalFrames = Math.ceil(totalDurationMs / frameIntervalMs);

    recorder.start(250);

    for (let frameIdx = 0; frameIdx <= totalFrames; frameIdx += 1) {
      if (recorderError) throw recorderError;
      const elapsed = frameIdx * frameIntervalMs;
      const slideIdx = Math.min(4, Math.floor(elapsed / slideDurationMs));
      const slideLocalMs = elapsed - slideIdx * slideDurationMs;
      const slideProgress = Math.min(1, slideLocalMs / slideDurationMs);

      const curImg = slideImages[slideIdx];
      const kenBurnsScale = 1 + slideProgress * 0.042;
      const drawW = 1080 * kenBurnsScale;
      const drawH = 1920 * kenBurnsScale;
      const drawX = (1080 - drawW) / 2;
      const drawY = (1920 - drawH) / 2;

      ctx.clearRect(0, 0, 1080, 1920);
      ctx.globalAlpha = 1;
      ctx.drawImage(curImg, drawX, drawY, drawW, drawH);

      // Cross-dissolve + diagonal light-flare sweep into next slide
      if (slideLocalMs > slideDurationMs - transitionMs && slideIdx < 4) {
        const t = Math.min(1, (slideLocalMs - (slideDurationMs - transitionMs)) / transitionMs);
        const nextImg = slideImages[slideIdx + 1];
        ctx.save();
        ctx.globalAlpha = t;
        ctx.drawImage(nextImg, 0, 0, 1080, 1920);

        // Diagonal golden/aurora flare sweep
        const sweepX = -420 + t * 1920;
        const flare = ctx.createLinearGradient(sweepX - 240, 0, sweepX + 240, 1920);
        flare.addColorStop(0, 'rgba(255, 255, 255, 0)');
        flare.addColorStop(0.45, 'rgba(254, 240, 138, 0.28)');
        flare.addColorStop(0.55, 'rgba(56, 189, 248, 0.24)');
        flare.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.globalAlpha = Math.sin(t * Math.PI);
        ctx.fillStyle = flare;
        ctx.fillRect(0, 0, 1080, 1920);
        ctx.restore();
      }

      if (frameIdx % 6 === 0) {
        onProgress?.(Math.min(98, 38 + Math.round((frameIdx / totalFrames) * 60)));
      }
      await new Promise((r) => setTimeout(r, frameIntervalMs));
    }

    if (recorder.state === 'recording') {
      recorder.stop();
    }
    return await donePromise;
  } finally {
    if (recorder && recorder.state === 'recording') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
    }
    slideUrls.forEach((u) => URL.revokeObjectURL(u));
  }
}

export async function shareOrDownloadCardBlob(params: {
  blob: Blob;
  fileName: string;
  title: string;
  text: string;
  url?: string;
}): Promise<'shared' | 'downloaded'> {
  const safeName = sanitizeShareFileName(params.fileName);
  const mimeType = params.blob.type || 'image/png';

  // Native Android / iOS: write file to Directory.Cache then launch system Share Sheet with file URI
  if (Capacitor.isNativePlatform()) {
    try {
      const base64Data = await blobToBase64Payload(params.blob);
      const sharePath = `share_cards/${safeName}`;
      await Filesystem.writeFile({
        path: sharePath,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });
      const uriResult = await Filesystem.getUri({
        path: sharePath,
        directory: Directory.Cache,
      });
      await Share.share({
        title: params.title,
        text: params.text,
        url: params.url,
        files: [uriResult.uri],
        dialogTitle: params.title,
      });
      return 'shared';
    } catch {
      // Fall through to text share or local save
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([params.blob], safeName, {type: mimeType});
      const sharePayload: ShareData = {
        title: params.title,
        text: params.text,
        ...(params.url ? {url: params.url} : {}),
        files: [file],
      };
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({files: [file]}) : false;
      if (canShareFiles) {
        await navigator.share(sharePayload);
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  await saveCardBlobToDevice({blob: params.blob, fileName: safeName});
  return 'downloaded';
}
