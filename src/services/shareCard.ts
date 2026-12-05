import {Capacitor, CapacitorHttp} from '@capacitor/core';
import {Directory, Filesystem} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import {apiUrl, hasConfiguredCloudBackend} from './appMeta';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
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
          const res = await fetch(proxyUrl, {signal: AbortSignal.timeout(5000)});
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
  const h = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  drawObsidianBackdrop(ctx, w, h);

  const poster = await loadImageSafe(params.coverImage);
  if (poster) {
    ctx.save();
    roundRectPath(ctx, 76, 165, 420, 620, 26);
    ctx.clip();
    ctx.drawImage(poster, 76, 165, 420, 620);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 76, 165, 420, 620, 26);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#171923';
    roundRectPath(ctx, 76, 165, 420, 620, 26);
    ctx.fill();
  }

  // Completed badge
  ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
  roundRectPath(ctx, 540, 175, 220, 48, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#34D399';
  ctx.font = '800 20px Montserrat, system-ui, sans-serif';
  ctx.fillText('✓ COMPLETED', 568, 206);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 44px Montserrat, system-ui, sans-serif';
  const nextY = drawWrappedText(ctx, params.title, 540, 285, 464, 54, 4);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 24px Montserrat, system-ui, sans-serif';
  ctx.fillText(`${params.formatLabel}  •  ${params.progressText}`, 540, Math.max(nextY + 24, 520));

  if (params.rating && params.rating > 0) {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    roundRectPath(ctx, 540, Math.max(nextY + 56, 554), 210, 82, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.stroke();
    ctx.fillStyle = '#FBBF24';
    ctx.font = '800 34px Montserrat, system-ui, sans-serif';
    ctx.fillText(`★ ${params.rating}/10`, 572, Math.max(nextY + 109, 607));
  }

  // Bottom stat band
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  roundRectPath(ctx, 76, 850, w - 152, 340, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const genresLine = (params.genres ?? []).slice(0, 4).join('  •  ') || 'Curated Vault Entry';
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 24px Montserrat, system-ui, sans-serif';
  ctx.fillText(genresLine, 112, 920);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 22px Montserrat, system-ui, sans-serif';
  ctx.fillText('ARCHIVED BY', 112, 1005);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px Montserrat, system-ui, sans-serif';
  ctx.fillText(params.userName || 'Ryuxy Explorer', 112, 1060);

  if (params.rankTitle) {
    ctx.fillStyle = '#F43F5E';
    ctx.font = '700 24px Montserrat, system-ui, sans-serif';
    ctx.fillText(`Astral Rank: ${params.rankTitle}`, 112, 1112);
  }

  return canvasToBlob(canvas);
}

export async function generateRankShareCardBlob(params: {
  displayName: string;
  seasonalRank: string;
  lifetimeLevel: number;
  lifetimeXP: number;
  seasonalXP: number;
  dailyStreak: number;
  episodesWatched: number;
  chaptersRead: number;
  moviesWatched: number;
  completedCount: number;
}): Promise<Blob> {
  const w = 1080;
  const h = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  drawObsidianBackdrop(ctx, w, h);

  ctx.fillStyle = '#F43F5E';
  ctx.font = '800 24px Montserrat, system-ui, sans-serif';
  ctx.fillText('ASTRAL RANK DOSSIER', 76, 200);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 58px Montserrat, system-ui, sans-serif';
  drawWrappedText(ctx, params.displayName || 'Ryuxy Hunter', 76, 272, 920, 68, 2);

  // Rank Banner
  const cardGrad = ctx.createLinearGradient(76, 390, w - 76, 600);
  cardGrad.addColorStop(0, 'rgba(229, 9, 20, 0.28)');
  cardGrad.addColorStop(1, 'rgba(139, 92, 246, 0.22)');
  ctx.fillStyle = cardGrad;
  roundRectPath(ctx, 76, 390, w - 152, 220, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FDA4AF';
  ctx.font = '700 22px Montserrat, system-ui, sans-serif';
  ctx.fillText('CURRENT SEASONAL TIER', 120, 452);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 62px Montserrat, system-ui, sans-serif';
  ctx.fillText(params.seasonalRank.toUpperCase(), 120, 526);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 26px Montserrat, system-ui, sans-serif';
  ctx.fillText(
    `Level ${params.lifetimeLevel}  •  ${params.lifetimeXP.toLocaleString()} Total XP  •  ${params.dailyStreak}d Streak`,
    120,
    576
  );

  // 2x2 Stats Grid
  const boxes = [
    {label: 'EPISODES WATCHED', value: params.episodesWatched.toLocaleString(), color: '#F43F5E'},
    {label: 'CHAPTERS READ', value: params.chaptersRead.toLocaleString(), color: '#A78BFA'},
    {label: 'CINEMA LOGGED', value: params.moviesWatched.toLocaleString(), color: '#22D3EE'},
    {label: 'COMPLETED TITLES', value: params.completedCount.toLocaleString(), color: '#34D399'},
  ];

  boxes.forEach((box, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = 76 + col * 474;
    const by = 664 + row * 246;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    roundRectPath(ctx, bx, by, 454, 218, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 20px Montserrat, system-ui, sans-serif';
    ctx.fillText(box.label, bx + 36, by + 64);

    ctx.fillStyle = box.color;
    ctx.font = '900 64px Montserrat, system-ui, sans-serif';
    ctx.fillText(box.value, bx + 36, by + 158);
  });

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
      data[i + 3] = 10; // ~3.9% opacity subtle film grain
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

export async function generateWrappedShareCardBlob(params: {
  displayName: string;
  mode?: 'monthly' | 'yearly';
  periodLabel?: string;
  monthLabel?: string;
  avatarUrl?: string | null;
  backdropImageUrl?: string | null;
  seasonalRank?: string;
  lifetimeLevel?: number;
  titlesCompleted: number;
  episodesLogged: number;
  chaptersLogged: number;
  moviesLogged: number;
  topGenre: string;
  streak: number;
  animePct?: number;
  mangaPct?: number;
  cinemaPct?: number;
  personaTitle?: string;
}): Promise<Blob> {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  // 1) Luxury #07070A Obsidian Collector Canvas
  ctx.fillStyle = '#07070A';
  ctx.fillRect(0, 0, w, h);

  // Subtle 15%-opacity blurred favorite poster backdrop fade
  const backdropImg = await loadImageSafe(params.backdropImageUrl);
  if (backdropImg) {
    try {
      ctx.save();
      ctx.globalAlpha = 0.15;
      if ('filter' in ctx) {
        ctx.filter = 'blur(32px) saturate(1.15)';
      }
      ctx.drawImage(backdropImg, -60, -40, w + 120, h * 0.56);
      ctx.restore();
    } catch {
      // ignore
    }
    const scrim = ctx.createLinearGradient(0, 0, 0, h * 0.62);
    scrim.addColorStop(0, 'rgba(7, 7, 10, 0.35)');
    scrim.addColorStop(0.6, 'rgba(7, 7, 10, 0.84)');
    scrim.addColorStop(1, 'rgba(7, 7, 10, 1)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h * 0.62);
  }

  // Atmospheric velvet champagne-gold & crimson radial aura
  const topAura = ctx.createRadialGradient(w * 0.5, 290, 20, w * 0.5, 290, 620);
  topAura.addColorStop(0, 'rgba(225, 29, 72, 0.18)');
  topAura.addColorStop(0.5, 'rgba(212, 175, 55, 0.08)');
  topAura.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = topAura;
  ctx.fillRect(0, 0, w, 980);

  const bottomAura = ctx.createRadialGradient(w * 0.8, h * 0.84, 15, w * 0.8, h * 0.84, 500);
  bottomAura.addColorStop(0, 'rgba(212, 175, 55, 0.09)');
  bottomAura.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = bottomAura;
  ctx.fillRect(0, h * 0.52, w, h * 0.48);

  // Subtle procedural film-grain noise
  drawFilmGrainOverlay(ctx, w, h);

  // Ultra-subtle inner museum border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  ctx.strokeRect(44, 44, w - 88, h - 88);

  // Crisp 4-corner editorial framing brackets in Champagne Gold (#D4AF37) & Crimson (#E11D48)
  const drawCornerBracket = (cx: number, cy: number, dx: number, dy: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * 48);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * 48, cy);
    ctx.stroke();
  };
  drawCornerBracket(36, 36, 1, 1, '#D4AF37');
  drawCornerBracket(w - 36, 36, -1, 1, '#E11D48');
  drawCornerBracket(36, h - 36, 1, -1, '#E11D48');
  drawCornerBracket(w - 36, h - 36, -1, -1, '#D4AF37');

  const drawHorizontalHairline = (y: number, inset = 84) => {
    const lineGrad = ctx.createLinearGradient(inset, y, w - inset, y);
    lineGrad.addColorStop(0, 'rgba(212, 175, 55, 0)');
    lineGrad.addColorStop(0.2, 'rgba(212, 175, 55, 0.34)');
    lineGrad.addColorStop(0.5, 'rgba(248, 250, 252, 0.22)');
    lineGrad.addColorStop(0.8, 'rgba(225, 29, 72, 0.34)');
    lineGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(inset, y);
    ctx.lineTo(w - inset, y);
    ctx.stroke();
  };

  // 2) Editorial Masthead + Dynamic Unclipped Edition Pill
  const mode = params.mode ?? 'monthly';
  const rawPeriod = (params.periodLabel || params.monthLabel || '2026').trim().toUpperCase();
  const editionBadge =
    mode === 'yearly'
      ? `${rawPeriod.replace(/\s*YEAR$/i, '')} • EDITION`
      : `${rawPeriod} • EDITION`;

  // Minimalist luxury R crest
  ctx.fillStyle = 'rgba(212, 175, 55, 0.14)';
  roundRectPath(ctx, 84, 82, 46, 46, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#F5E6C4';
  ctx.font = '800 24px Montserrat, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('R', 107, 114);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#F8F6F0';
  ctx.font = '700 22px Montserrat, system-ui, sans-serif';
  drawTrackedText(ctx, 'RYUXY WRAPPED', 148, 102, 2.5, 'left');
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'COLLECTOR CHRONICLE', 148, 123, 2.5, 'left');

  // Dynamic width edition pill — NO .slice(0, 22) clipping!
  ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
  const badgeTracking = 1.8;
  const badgeTextW = measureTrackedTextWidth(ctx, editionBadge, badgeTracking);
  const pillPadX = 22;
  const pillW = Math.min(470, Math.ceil(badgeTextW + pillPadX * 2));
  const pillH = 42;
  const pillX = w - 84 - pillW;
  const pillY = 84;

  ctx.fillStyle = 'rgba(212, 175, 55, 0.09)';
  roundRectPath(ctx, pillX, pillY, pillW, pillH, 21);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.50)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#EED492';
  drawTrackedText(ctx, editionBadge, pillX + pillW / 2, pillY + 26, badgeTracking, 'center');

  drawHorizontalHairline(156, 84);

  // 3) Centered Portrait Showcase + Champagne-Gold / Crimson Halo
  const avatarImg = await loadImageSafe(params.avatarUrl);
  const avSize = 164;
  const avX = w / 2 - avSize / 2;
  const avY = 204;
  const avCx = w / 2;
  const avCy = avY + avSize / 2;

  const avAura = ctx.createRadialGradient(avCx, avCy, 56, avCx, avCy, 130);
  avAura.addColorStop(0, 'rgba(212, 175, 55, 0.28)');
  avAura.addColorStop(0.55, 'rgba(225, 29, 72, 0.16)');
  avAura.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = avAura;
  ctx.beginPath();
  ctx.arc(avCx, avCy, 130, 0, Math.PI * 2);
  ctx.fill();

  const ringGrad = ctx.createLinearGradient(avX, avY, avX + avSize, avY + avSize);
  ringGrad.addColorStop(0, '#D4AF37');
  ringGrad.addColorStop(0.5, '#F5E6C4');
  ringGrad.addColorStop(1, '#E11D48');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(avCx, avCy, avSize / 2 + 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#07070A';
  ctx.beginPath();
  ctx.arc(avCx, avCy, avSize / 2 + 1, 0, Math.PI * 2);
  ctx.fill();

  let avatarDrawn = false;
  if (avatarImg) {
    try {
      ctx.save();
      ctx.beginPath();
      ctx.arc(avCx, avCy, avSize / 2 - 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImg, avX + 2, avY + 2, avSize - 4, avSize - 4);
      ctx.restore();
      avatarDrawn = true;
    } catch {
      avatarDrawn = false;
    }
  }
  if (!avatarDrawn) {
    const monoGrad = ctx.createLinearGradient(avX, avY, avX + avSize, avY + avSize);
    monoGrad.addColorStop(0, '#18181F');
    monoGrad.addColorStop(1, '#0F0F14');
    ctx.fillStyle = monoGrad;
    ctx.beginPath();
    ctx.arc(avCx, avCy, avSize / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#EED492';
    ctx.font = '800 68px Montserrat, system-ui, sans-serif';
    ctx.textAlign = 'center';
    const initial = (params.displayName || 'R').trim().slice(0, 1).toUpperCase() || 'R';
    ctx.fillText(initial, avCx, avCy + 24);
  }

  // Name & Rank Typography
  const cleanName = (params.displayName || 'Ryuxy Explorer').trim().toUpperCase();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FAF8F5';
  ctx.font =
    cleanName.length > 16
      ? '800 38px Montserrat, system-ui, sans-serif'
      : '800 46px Montserrat, system-ui, sans-serif';
  ctx.fillText(cleanName.slice(0, 26), w / 2, 434);

  const rankLabel = (params.seasonalRank || 'Spark').toUpperCase();
  const levelLabel = params.lifetimeLevel ? `  •  LV.${params.lifetimeLevel}` : '';
  const rankMeta = `${rankLabel} TIER${levelLabel}${params.personaTitle ? `  •  ${params.personaTitle.toUpperCase()}` : ''}`;
  ctx.fillStyle = '#D4AF37';
  ctx.font = '600 17px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, rankMeta, w / 2, 474, 2.0, 'center');

  // 4) Brushed Gold / Ivory Hero Stat Centerpiece (Open Editorial Composition)
  drawHorizontalHairline(526, 84);

  ctx.fillStyle = '#E11D48';
  ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'EPISODES EXPERIENCED', w / 2, 586, 4.0, 'center');

  const epStr = params.episodesLogged.toLocaleString();
  const heroNumGrad = ctx.createLinearGradient(w / 2 - 210, 610, w / 2 + 210, 770);
  heroNumGrad.addColorStop(0, '#FAF7F0');
  heroNumGrad.addColorStop(0.55, '#F2DC9F');
  heroNumGrad.addColorStop(1, '#D4AF37');
  ctx.fillStyle = heroNumGrad;
  ctx.font =
    epStr.length > 5
      ? '900 132px Montserrat, system-ui, sans-serif'
      : '900 162px Montserrat, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(epStr, w / 2, 748);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '500 16px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(
    ctx,
    mode === 'yearly' ? 'ACROSS THE ARCHIVED YEAR' : 'RECORDED THIS CYCLE',
    w / 2,
    798,
    3.0,
    'center'
  );

  drawHorizontalHairline(846, 84);

  // 5) 3-Column Editorial Ledger separated by Vertical Hairlines
  const ledgerY = 892;
  const ledgerCols = [
    {label: 'COMPLETED', value: params.titlesCompleted.toLocaleString(), color: '#F8F6F0'},
    {label: 'CHAPTERS', value: params.chaptersLogged.toLocaleString(), color: '#EED492'},
    {label: 'CINEMA', value: params.moviesLogged.toLocaleString(), color: '#F8F6F0'},
  ];
  const colW = (w - 168) / 3;
  ledgerCols.forEach((col, idx) => {
    const cx = 84 + colW * idx + colW / 2;
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
    drawTrackedText(ctx, col.label, cx, ledgerY + 26, 2.5, 'center');

    ctx.fillStyle = col.color;
    ctx.font =
      col.value.length > 4
        ? '800 54px Montserrat, system-ui, sans-serif'
        : '800 66px Montserrat, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(col.value, cx, ledgerY + 108);

    if (idx < 2) {
      const divX = 84 + colW * (idx + 1);
      const vGrad = ctx.createLinearGradient(divX, ledgerY + 6, divX, ledgerY + 132);
      vGrad.addColorStop(0, 'rgba(212, 175, 55, 0)');
      vGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.35)');
      vGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
      ctx.strokeStyle = vGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(divX, ledgerY + 6);
      ctx.lineTo(divX, ledgerY + 132);
      ctx.stroke();
    }
  });

  drawHorizontalHairline(1078, 84);

  // 6) Signature Genre & Active Streak Editorial Split
  const featY = 1134;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#D4AF37';
  ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'SIGNATURE AFFINITY', 96, featY + 24, 2.5, 'left');

  ctx.fillStyle = '#FAF8F5';
  ctx.font = '800 44px Montserrat, system-ui, sans-serif';
  drawWrappedText(ctx, (params.topGenre || 'Action & Fantasy').toUpperCase(), 96, featY + 86, 560, 50, 1);

  ctx.fillStyle = '#71717A';
  ctx.font = '500 15px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'DOMINANT GENRE FREQUENCY', 96, featY + 126, 1.5, 'left');

  // Vertical accent rule
  const vSplitGrad = ctx.createLinearGradient(730, featY + 6, 730, featY + 144);
  vSplitGrad.addColorStop(0, 'rgba(225, 29, 72, 0)');
  vSplitGrad.addColorStop(0.5, 'rgba(225, 29, 72, 0.45)');
  vSplitGrad.addColorStop(1, 'rgba(225, 29, 72, 0)');
  ctx.strokeStyle = vSplitGrad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(730, featY + 6);
  ctx.lineTo(730, featY + 144);
  ctx.stroke();

  ctx.fillStyle = '#E11D48';
  ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'ACTIVE STREAK', 865, featY + 24, 2.5, 'center');

  ctx.fillStyle = '#F2DC9F';
  ctx.font = '900 66px Montserrat, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${params.streak}D`, 865, featY + 102);

  ctx.fillStyle = '#71717A';
  ctx.font = '500 14px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'CONSECUTIVE DAYS', 865, featY + 134, 1.4, 'center');

  drawHorizontalHairline(1328, 84);

  // 7) Sleek Slim Glowing Silk-Ribbon Content Mix Bar
  const mixY = 1396;
  const rawAnime = Math.max(0, Math.round(params.animePct ?? 60));
  const rawManga = Math.max(0, Math.round(params.mangaPct ?? 25));
  const rawCinema = Math.max(0, Math.round(params.cinemaPct ?? 15));
  const totalPct = Math.max(1, rawAnime + rawManga + rawCinema);
  const animeShare = rawAnime / totalPct;
  const mangaShare = rawManga / totalPct;

  ctx.fillStyle = '#D4AF37';
  ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'VAULT CONTENT MIX', 96, mixY, 3.0, 'left');

  const barX = 96;
  const barY = mixY + 34;
  const barW = w - 192;
  const barH = 12;

  // Ambient glow behind silk ribbon
  ctx.save();
  ctx.shadowColor = 'rgba(225, 29, 72, 0.45)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  roundRectPath(ctx, barX, barY, barW, barH, 6);
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, barX, barY, barW, barH, 6);
  ctx.clip();
  const wAnime = barW * animeShare;
  const wManga = barW * mangaShare;
  const wCinema = Math.max(0, barW - wAnime - wManga);
  const gAnime = ctx.createLinearGradient(barX, barY, barX + wAnime, barY);
  gAnime.addColorStop(0, '#E11D48');
  gAnime.addColorStop(1, '#FB7185');
  ctx.fillStyle = gAnime;
  ctx.fillRect(barX, barY, wAnime, barH);

  const gManga = ctx.createLinearGradient(barX + wAnime, barY, barX + wAnime + wManga, barY);
  gManga.addColorStop(0, '#D4AF37');
  gManga.addColorStop(1, '#F5E6C4');
  ctx.fillStyle = gManga;
  ctx.fillRect(barX + wAnime, barY, wManga, barH);

  const gCinema = ctx.createLinearGradient(barX + wAnime + wManga, barY, barX + barW, barY);
  gCinema.addColorStop(0, '#38BDF8');
  gCinema.addColorStop(1, '#A5F3FC');
  ctx.fillStyle = gCinema;
  ctx.fillRect(barX + wAnime + wManga, barY, wCinema, barH);
  ctx.restore();

  // Crisp monospace percentage readouts
  const readouts = [
    {label: `ANIME ${rawAnime}%`, dot: '#FB7185', text: '#F8FAFC', x: 96},
    {label: `MANGA ${rawManga}%`, dot: '#D4AF37', text: '#F2DC9F', x: w / 2},
    {label: `CINEMA ${rawCinema}%`, dot: '#38BDF8', text: '#BAE6FD', x: w - 96},
  ];
  readouts.forEach((item, idx) => {
    ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
    const textW = measureTrackedTextWidth(ctx, item.label, 1.5);
    const startX =
      idx === 0 ? item.x : idx === 1 ? item.x - textW / 2 - 12 : item.x - textW - 22;
    ctx.fillStyle = item.dot;
    ctx.beginPath();
    ctx.arc(startX + 5, barY + 50, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = item.text;
    drawTrackedText(ctx, item.label, startX + 18, barY + 56, 1.5, 'left');
  });

  // 8) Minimalist Collector Stamp Footer
  drawHorizontalHairline(h - 166, 84);

  ctx.fillStyle = 'rgba(248, 246, 240, 0.55)';
  ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'RYUXY ARCHIVE  •  ANIME  •  MANGA  •  CINEMA', 96, h - 104, 2.0, 'left');

  ctx.fillStyle = 'rgba(212, 175, 55, 0.85)';
  ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'NO. 0001', w - 96, h - 104, 2.2, 'right');
  ctx.textAlign = 'left';

  return canvasToBlob(canvas);
}

export async function saveCardBlobToDevice(params: {
  blob: Blob;
  fileName: string;
}): Promise<{status: 'pictures' | 'documents' | 'downloaded'; pathLabel: string}> {
  const safeName = params.fileName.replace(/[^a-z0-9._-]/gi, '_');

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

export async function shareOrDownloadCardBlob(params: {
  blob: Blob;
  fileName: string;
  title: string;
  text: string;
}): Promise<'shared' | 'downloaded'> {
  const safeName = params.fileName.replace(/[^a-z0-9._-]/gi, '_');

  // Native Android / iOS: write PNG to Directory.Cache then launch system Share Sheet with image file URI
  if (Capacitor.isNativePlatform()) {
    try {
      const base64Data = await blobToBase64Payload(params.blob);
      await Filesystem.writeFile({
        path: safeName,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });
      const uriResult = await Filesystem.getUri({
        path: safeName,
        directory: Directory.Cache,
      });
      await Share.share({
        title: params.title,
        text: params.text,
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
      const file = new File([params.blob], safeName, {type: 'image/png'});
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({files: [file]}) : false;
      if (canShareFiles) {
        await navigator.share({title: params.title, text: params.text, files: [file]});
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
