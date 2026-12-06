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

  // Deep obsidian + dark indigo/violet radial backdrop
  ctx.fillStyle = '#07070A';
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
    scrim.addColorStop(0, 'rgba(7,7,10,0.45)');
    scrim.addColorStop(0.65, 'rgba(7,7,10,0.88)');
    scrim.addColorStop(1, 'rgba(7,7,10,1)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h * 0.72);
  }

  const indigoGlow = ctx.createRadialGradient(w * 0.2, h * 0.2, 20, w * 0.2, h * 0.2, 620);
  indigoGlow.addColorStop(0, 'rgba(99, 102, 241, 0.26)');
  indigoGlow.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = indigoGlow;
  ctx.fillRect(0, 0, w, h);

  const goldGlow = ctx.createRadialGradient(w * 0.85, h * 0.78, 20, w * 0.85, h * 0.78, 560);
  goldGlow.addColorStop(0, 'rgba(212, 175, 55, 0.16)');
  goldGlow.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, w, h);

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

  ctx.save();
  asymmetricRectPath(ctx, cardX, cardY, cardW, cardH, 14, 96, 36, 36);
  ctx.fillStyle = 'rgba(15, 16, 26, 0.92)';
  ctx.fill();
  ctx.clip();

  // Vertical purple -> rose -> champagne gold left spine
  const spineW = 68;
  const spineGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  spineGrad.addColorStop(0, '#6D28D9');
  spineGrad.addColorStop(0.5, '#C026D3');
  spineGrad.addColorStop(1, '#D4AF37');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(cardX, cardY, spineW, cardH);

  // Spine vertical stamped text
  ctx.save();
  ctx.translate(cardX + spineW / 2 + 6, cardY + cardH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RYUXY VIP ARCHIVE  •  COMPLETION PASS', 0, 0);
  ctx.restore();

  // Inner glass highlights inside collector pass
  const cardAura = ctx.createRadialGradient(cardX + cardW * 0.55, cardY + 420, 30, cardX + cardW * 0.55, cardY + 420, 440);
  cardAura.addColorStop(0, 'rgba(168, 85, 247, 0.22)');
  cardAura.addColorStop(0.55, 'rgba(212, 175, 55, 0.08)');
  cardAura.addColorStop(1, 'rgba(15, 16, 26, 0)');
  ctx.fillStyle = cardAura;
  ctx.fillRect(cardX + spineW, cardY, cardW - spineW, cardH);
  ctx.restore();

  // VIP Pass Outer Iridescent Stroke
  const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  borderGrad.addColorStop(0, 'rgba(167, 139, 250, 0.65)');
  borderGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.72)');
  borderGrad.addColorStop(1, 'rgba(244, 63, 94, 0.55)');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 2.5;
  asymmetricRectPath(ctx, cardX, cardY, cardW, cardH, 14, 96, 36, 36);
  ctx.stroke();

  const innerCenterX = cardX + spineW + (cardW - spineW) / 2;
  const contentLeft = cardX + spineW + 52;
  const contentWidth = cardW - spineW - 104;

  // Completed gold/emerald seal pill
  ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
  roundRectPath(ctx, innerCenterX - 135, cardY + 66, 270, 50, 25);
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.6)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#6EE7B7';
  ctx.font = '800 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('✓  COMPLETED ARCHIVE', innerCenterX, cardY + 98);

  // Circular Artwork Framed in Iridescent Halo
  const artR = 215;
  const artCy = cardY + 382;
  const artHalo = ctx.createRadialGradient(innerCenterX, artCy, artR - 12, innerCenterX, artCy, artR + 55);
  artHalo.addColorStop(0, 'rgba(212, 175, 55, 0.42)');
  artHalo.addColorStop(0.55, 'rgba(168, 85, 247, 0.25)');
  artHalo.addColorStop(1, 'rgba(15, 16, 26, 0)');
  ctx.fillStyle = artHalo;
  ctx.beginPath();
  ctx.arc(innerCenterX, artCy, artR + 55, 0, Math.PI * 2);
  ctx.fill();

  const artRing = ctx.createLinearGradient(innerCenterX - artR, artCy - artR, innerCenterX + artR, artCy + artR);
  artRing.addColorStop(0, '#22D3EE');
  artRing.addColorStop(0.35, '#A855F7');
  artRing.addColorStop(0.7, '#F5E6C4');
  artRing.addColorStop(1, '#D4AF37');
  ctx.fillStyle = artRing;
  ctx.beginPath();
  ctx.arc(innerCenterX, artCy, artR + 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#09090D';
  ctx.beginPath();
  ctx.arc(innerCenterX, artCy, artR + 1, 0, Math.PI * 2);
  ctx.fill();

  if (poster) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(innerCenterX, artCy, artR - 3, 0, Math.PI * 2);
    ctx.clip();
    drawCoverFitImage(ctx, poster, innerCenterX - artR, artCy - artR, artR * 2, artR * 2);
    ctx.restore();
  }

  // Title & Metadata
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FAF8F5';
  const titleSize = params.title.length > 34 ? 44 : params.title.length > 20 ? 52 : 60;
  ctx.font = `900 ${titleSize}px Montserrat, system-ui, sans-serif`;
  const titleEndY = drawWrappedText(ctx, params.title.toUpperCase(), innerCenterX, artCy + artR + 92, contentWidth, titleSize + 10, 3);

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
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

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

export interface WrappedTopTitleItem {
  rank: number;
  title: string;
  subtitle?: string;
  coverImage?: string | null;
  mediaType?: 'ANIME' | 'MANGA' | 'CINEMA';
}

export interface WrappedSlideParams {
  slideIndex?: 0 | 1 | 2 | 3 | 4;
  displayName: string;
  mode?: 'monthly' | 'yearly';
  periodLabel?: string;
  monthLabel?: string;
  yearNumber?: string;
  avatarUrl?: string | null;
  backdropImageUrl?: string | null;
  seasonalRank?: string;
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
  topAnimeTitles?: WrappedTopTitleItem[];
  topMangaCinemaTitles?: WrappedTopTitleItem[];
}

function drawWrappedStoryBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, slideIndex: number) {
  ctx.fillStyle = '#07070A';
  ctx.fillRect(0, 0, w, h);

  const primaryHue =
    slideIndex === 0
      ? 'rgba(99, 102, 241, 0.28)'
      : slideIndex === 1
      ? 'rgba(139, 92, 246, 0.28)'
      : slideIndex === 2
      ? 'rgba(225, 29, 72, 0.22)'
      : slideIndex === 3
      ? 'rgba(56, 189, 248, 0.22)'
      : 'rgba(168, 85, 247, 0.26)';

  const topAura = ctx.createRadialGradient(w * 0.5, 320, 20, w * 0.5, 320, 680);
  topAura.addColorStop(0, primaryHue);
  topAura.addColorStop(0.55, 'rgba(212, 175, 55, 0.08)');
  topAura.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = topAura;
  ctx.fillRect(0, 0, w, h);

  const bottomAura = ctx.createRadialGradient(w * 0.82, h * 0.84, 15, w * 0.82, h * 0.84, 520);
  bottomAura.addColorStop(0, 'rgba(212, 175, 55, 0.11)');
  bottomAura.addColorStop(1, 'rgba(7, 7, 10, 0)');
  ctx.fillStyle = bottomAura;
  ctx.fillRect(0, h * 0.45, w, h * 0.55);

  drawFilmGrainOverlay(ctx, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  ctx.strokeRect(42, 42, w - 84, h - 84);

  drawFourPointSparkle(ctx, 96, 206, 15, '#F5E6C4', 0.8);
  drawFourPointSparkle(ctx, w - 102, 248, 12, '#A78BFA', 0.75);
  drawFourPointSparkle(ctx, w - 114, h - 180, 14, '#D4AF37', 0.7);
}

function drawStoryChrome(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mode: 'monthly' | 'yearly',
  periodText: string,
  slideIndex: number
) {
  // Top masthead
  ctx.fillStyle = 'rgba(212, 175, 55, 0.14)';
  roundRectPath(ctx, 84, 82, 44, 44, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#F5E6C4';
  ctx.font = '800 22px Montserrat, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('R', 106, 112);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#F8F6F0';
  ctx.font = '800 21px Montserrat, system-ui, sans-serif';
  drawTrackedText(ctx, 'RYUXY WRAPPED', 144, 101, 2.4, 'left');
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, `SLIDE 0${slideIndex + 1} • COLLECTOR EDITION`, 144, 122, 2.2, 'left');

  const badgeText = `${periodText} • ${mode === 'yearly' ? 'YEAR' : 'CYCLE'}`;
  ctx.font = '700 14px "JetBrains Mono", ui-monospace, monospace';
  const badgeW = Math.min(440, Math.ceil(measureTrackedTextWidth(ctx, badgeText, 1.5) + 42));
  const badgeX = w - 84 - badgeW;
  ctx.fillStyle = 'rgba(212, 175, 55, 0.1)';
  roundRectPath(ctx, badgeX, 84, badgeW, 40, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.5)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#EED492';
  drawTrackedText(ctx, badgeText, badgeX + badgeW / 2, 109, 1.5, 'center');

  // Footer
  ctx.fillStyle = 'rgba(248, 246, 240, 0.58)';
  ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, 'RYUXY.APP/WRAPPED', 84, h - 78, 2.2, 'left');
  ctx.fillStyle = 'rgba(212, 175, 55, 0.85)';
  drawTrackedText(ctx, `0${slideIndex + 1} / 05`, w - 84, h - 78, 2.0, 'right');
  ctx.textAlign = 'left';
}

export async function generateWrappedSlideBlob(params: WrappedSlideParams): Promise<Blob> {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  const slideIndex = params.slideIndex ?? 0;
  const mode = params.mode ?? 'monthly';
  const rawPeriod = (params.periodLabel || params.monthLabel || '2026').trim().toUpperCase();
  const yearNum = params.yearNumber || String(new Date().getFullYear());
  const estimatedHours =
    params.estimatedHours ??
    Math.max(
      1,
      Math.round((params.episodesLogged * 24 + params.chaptersLogged * 8 + params.moviesLogged * 110) / 60)
    );

  const topTitles = params.topTitles ?? [];
  const topOne = topTitles[0] || {
    rank: 1,
    title: params.topGenre ? `${params.topGenre} Chronicle` : 'Ryuxy Vault',
    subtitle: `${params.episodesLogged} Eps • ${params.titlesCompleted} Completed`,
    coverImage: params.backdropImageUrl,
  };

  drawWrappedStoryBackdrop(ctx, w, h, slideIndex);

  // Subtle top cover backdrop fade when available
  const bgImg = await loadImageSafe(topOne.coverImage || params.backdropImageUrl);
  if (bgImg) {
    try {
      ctx.save();
      ctx.globalAlpha = slideIndex === 1 ? 0.18 : 0.12;
      if ('filter' in ctx) ctx.filter = 'blur(34px) saturate(1.15)';
      drawCoverFitImage(ctx, bgImg, -60, -40, w + 120, h * 0.58);
      ctx.restore();
      const scrim = ctx.createLinearGradient(0, 0, 0, h * 0.65);
      scrim.addColorStop(0, 'rgba(7,7,10,0.4)');
      scrim.addColorStop(0.65, 'rgba(7,7,10,0.88)');
      scrim.addColorStop(1, 'rgba(7,7,10,1)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h * 0.65);
    } catch {
      // ignore
    }
  }

  drawStoryChrome(ctx, w, h, mode, rawPeriod, slideIndex);

  // SLIDE 0: Intro Story Splash
  if (slideIndex === 0) {
    drawFourPointSparkle(ctx, w / 2 - 280, 520, 26, '#A78BFA', 0.9);
    drawFourPointSparkle(ctx, w / 2 + 270, 690, 22, '#F5E6C4', 0.9);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#A78BFA';
    ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
    drawTrackedText(ctx, mode === 'yearly' ? `THE ${yearNum} VAULT ARCHIVE` : `${rawPeriod} RECAP`, w / 2, 430, 5.0, 'center');

    ctx.fillStyle = '#FAF8F5';
    ctx.font = '900 84px Montserrat, system-ui, sans-serif';
    ctx.fillText(mode === 'yearly' ? `YOUR ${yearNum}` : 'YOUR CYCLE', w / 2, 540);

    const heroTitleGrad = ctx.createLinearGradient(200, 580, w - 200, 740);
    heroTitleGrad.addColorStop(0, '#FFFFFF');
    heroTitleGrad.addColorStop(0.5, '#C4B5FD');
    heroTitleGrad.addColorStop(1, '#D4AF37');
    ctx.fillStyle = heroTitleGrad;
    ctx.font = '900 94px Montserrat, system-ui, sans-serif';
    ctx.fillText('RYUXY', w / 2, 650);
    ctx.fillText('WRAPPED', w / 2, 748);

    // Center glowing stat capsule
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    roundRectPath(ctx, 110, 860, w - 220, 420, 36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#EED492';
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    drawTrackedText(ctx, 'TIME EXPERIENCED', w / 2, 940, 4.0, 'center');

    const hrsGrad = ctx.createLinearGradient(300, 970, w - 300, 1130);
    hrsGrad.addColorStop(0, '#FAF7F0');
    hrsGrad.addColorStop(0.6, '#F2DC9F');
    hrsGrad.addColorStop(1, '#D4AF37');
    ctx.fillStyle = hrsGrad;
    ctx.font = '900 138px Montserrat, system-ui, sans-serif';
    ctx.fillText(`${estimatedHours.toLocaleString()}H`, w / 2, 1100);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 24px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      `${params.episodesLogged.toLocaleString()} EPS  •  ${params.chaptersLogged.toLocaleString()} CH  •  ${params.moviesLogged.toLocaleString()} FILMS`,
      w / 2,
      1196
    );

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    drawTrackedText(ctx, `CURATED FOR ${(params.displayName || 'EXPLORER').toUpperCase().slice(0, 22)}`, w / 2, 1520, 3.0, 'center');
    return canvasToBlob(canvas);
  }

  // SLIDE 1: #1 Top Title VIP Collector Pass
  if (slideIndex === 1) {
    const passX = 84;
    const passY = 198;
    const passW = w - 168;
    const passH = h - 380;

    ctx.save();
    asymmetricRectPath(ctx, passX, passY, passW, passH, 16, 98, 38, 38);
    ctx.fillStyle = 'rgba(15, 16, 26, 0.92)';
    ctx.fill();
    ctx.clip();

    const spineW = 68;
    const spineGrad = ctx.createLinearGradient(passX, passY, passX, passY + passH);
    spineGrad.addColorStop(0, '#6D28D9');
    spineGrad.addColorStop(0.55, '#A855F7');
    spineGrad.addColorStop(1, '#D4AF37');
    ctx.fillStyle = spineGrad;
    ctx.fillRect(passX, passY, spineW, passH);

    ctx.save();
    ctx.translate(passX + spineW / 2 + 6, passY + passH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${yearNum} WRAPPED  •  VAULT ARCHIVE  •  #1 OBSESSION`, 0, 0);
    ctx.restore();
    ctx.restore();

    const borderGrad = ctx.createLinearGradient(passX, passY, passX + passW, passY + passH);
    borderGrad.addColorStop(0, 'rgba(167,139,250,0.7)');
    borderGrad.addColorStop(1, 'rgba(212,175,55,0.75)');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 2.5;
    asymmetricRectPath(ctx, passX, passY, passW, passH, 16, 98, 38, 38);
    ctx.stroke();

    const cx = passX + 68 + (passW - 68) / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#EED492';
    ctx.font = '800 20px "JetBrains Mono", ui-monospace, monospace';
    drawTrackedText(ctx, 'NO. 01 MOST ARCHIVED TITLE', cx, passY + 96, 3.2, 'center');

    // Circular #1 Cover Showcase
    const artR = 230;
    const artCy = passY + 410;
    const ringGrad = ctx.createLinearGradient(cx - artR, artCy - artR, cx + artR, artCy + artR);
    ringGrad.addColorStop(0, '#22D3EE');
    ringGrad.addColorStop(0.45, '#A855F7');
    ringGrad.addColorStop(1, '#D4AF37');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(cx, artCy, artR + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#07070A';
    ctx.beginPath();
    ctx.arc(cx, artCy, artR + 2, 0, Math.PI * 2);
    ctx.fill();

    const topImg = await loadImageSafe(topOne.coverImage);
    if (topImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, artCy, artR - 3, 0, Math.PI * 2);
      ctx.clip();
      drawCoverFitImage(ctx, topImg, cx - artR, artCy - artR, artR * 2, artR * 2);
      ctx.restore();
    }

    ctx.fillStyle = '#FAF8F5';
    const tSize = topOne.title.length > 26 ? 48 : 58;
    ctx.font = `900 ${tSize}px Montserrat, system-ui, sans-serif`;
    const endY = drawWrappedText(ctx, topOne.title.toUpperCase(), cx, artCy + artR + 96, passW - 160, tSize + 10, 3);

    ctx.fillStyle = '#C4B5FD';
    ctx.font = '700 24px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText((topOne.subtitle || `${params.episodesLogged} Episodes Logged`).toUpperCase(), cx, endY + 26);

    // Bottom 3 stats inside pass
    const footY = passY + passH - 196;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    roundRectPath(ctx, passX + 108, footY, passW - 148, 136, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const cols = [
      {label: 'COMPLETED', val: params.titlesCompleted.toLocaleString()},
      {label: 'TOP GENRE', val: (params.topGenre || 'Action').toUpperCase().slice(0, 10)},
      {label: 'HOURS', val: `${estimatedHours}H`},
    ];
    const cw = (passW - 148) / 3;
    cols.forEach((c, idx) => {
      const colX = passX + 108 + cw * idx + cw / 2;
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(c.label, colX, footY + 46);
      ctx.fillStyle = '#F5E6C4';
      ctx.font = '900 32px Montserrat, system-ui, sans-serif';
      ctx.fillText(c.val, colX, footY + 98);
    });
    return canvasToBlob(canvas);
  }

  // SLIDE 2: #1 - #5 Ranked Countdown Cards
  if (slideIndex === 2) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F43F5E';
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    drawTrackedText(ctx, 'HEAVY ROTATION', w / 2, 240, 4.0, 'center');
    ctx.fillStyle = '#FAF8F5';
    ctx.font = '900 66px Montserrat, system-ui, sans-serif';
    ctx.fillText('YOUR TOP 5', w / 2, 318);

    const list = topTitles.slice(0, 5);
    const loadedCovers = await Promise.all(list.map((item) => loadImageSafe(item.coverImage)));

    if (list.length === 0) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 28px Montserrat, system-ui, sans-serif';
      ctx.fillText('Track & rate titles to unlock your Top 5 countdown.', w / 2, 860);
    } else {
      const rowH = 228;
      const startY = 390;
      const gap = 28;
      list.forEach((item, idx) => {
        const y = startY + idx * (rowH + gap);
        ctx.fillStyle = idx === 0 ? 'rgba(212, 175, 55, 0.10)' : 'rgba(255, 255, 255, 0.04)';
        roundRectPath(ctx, 84, y, w - 168, rowH, 28);
        ctx.fill();
        ctx.strokeStyle = idx === 0 ? 'rgba(212, 175, 55, 0.55)' : 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = idx === 0 ? 2 : 1.5;
        ctx.stroke();

        // Metallic rank badge
        const rankColors = ['#D4AF37', '#CBD5E1', '#D97706', '#818CF8', '#94A3B8'];
        ctx.fillStyle = rankColors[idx] || '#94A3B8';
        ctx.font = '900 46px Montserrat, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`#${idx + 1}`, 152, y + 128);

        // Cover thumb
        const img = loadedCovers[idx];
        const thumbX = 216;
        const thumbY = y + 26;
        const thumbW = 122;
        const thumbH = 176;
        if (img) {
          ctx.save();
          roundRectPath(ctx, thumbX, thumbY, thumbW, thumbH, 16);
          ctx.clip();
          drawCoverFitImage(ctx, img, thumbX, thumbY, thumbW, thumbH);
          ctx.restore();
        } else {
          ctx.fillStyle = '#181822';
          roundRectPath(ctx, thumbX, thumbY, thumbW, thumbH, 16);
          ctx.fill();
        }

        ctx.textAlign = 'left';
        ctx.fillStyle = '#FAF8F5';
        ctx.font = '800 32px Montserrat, system-ui, sans-serif';
        drawWrappedText(ctx, item.title, 368, y + 84, w - 486, 40, 2);

        ctx.fillStyle = idx === 0 ? '#EED492' : '#94A3B8';
        ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText((item.subtitle || item.mediaType || 'Vault Entry').toUpperCase(), 368, y + 178);
      });
    }
    return canvasToBlob(canvas);
  }

  // SLIDE 3: Persona & Vault Breakdown
  if (slideIndex === 3) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
    drawTrackedText(ctx, 'VIEWER ARCHETYPE', w / 2, 236, 4.0, 'center');

    const avSize = 230;
    const avCx = w / 2;
    const avCy = 440;
    const ringGrad = ctx.createLinearGradient(avCx - 120, avCy - 120, avCx + 120, avCy + 120);
    ringGrad.addColorStop(0, '#22D3EE');
    ringGrad.addColorStop(0.5, '#A855F7');
    ringGrad.addColorStop(1, '#D4AF37');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(avCx, avCy, avSize / 2 + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#07070A';
    ctx.beginPath();
    ctx.arc(avCx, avCy, avSize / 2 + 2, 0, Math.PI * 2);
    ctx.fill();

    const avImg = await loadImageSafe(params.avatarUrl);
    if (avImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(avCx, avCy, avSize / 2 - 3, 0, Math.PI * 2);
      ctx.clip();
      drawCoverFitImage(ctx, avImg, avCx - avSize / 2, avCy - avSize / 2, avSize, avSize);
      ctx.restore();
    } else {
      ctx.fillStyle = '#14141E';
      ctx.beginPath();
      ctx.arc(avCx, avCy, avSize / 2 - 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EED492';
      ctx.font = '900 84px Montserrat, system-ui, sans-serif';
      ctx.fillText((params.displayName || 'R').slice(0, 1).toUpperCase(), avCx, avCy + 28);
    }

    ctx.fillStyle = '#FAF8F5';
    ctx.font = '900 54px Montserrat, system-ui, sans-serif';
    drawWrappedText(ctx, (params.personaTitle || 'Crimson Vault Tactician').toUpperCase(), w / 2, 660, 860, 62, 2);

    ctx.fillStyle = '#D4AF37';
    ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      `${(params.seasonalRank || 'Spark').toUpperCase()} TIER  •  LV.${params.lifetimeLevel ?? 1}  •  ${params.streak}D STREAK`,
      w / 2,
      798
    );

    // Content Mix Ribbon
    const mixY = 950;
    const rawAnime = Math.max(0, Math.round(params.animePct ?? 60));
    const rawManga = Math.max(0, Math.round(params.mangaPct ?? 25));
    const rawCinema = Math.max(0, Math.round(params.cinemaPct ?? 15));
    const totalPct = Math.max(1, rawAnime + rawManga + rawCinema);
    const barX = 96;
    const barW = w - 192;
    const barH = 20;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
    drawTrackedText(ctx, 'VAULT CONTENT MIX', barX, mixY, 3.0, 'left');

    ctx.save();
    roundRectPath(ctx, barX, mixY + 34, barW, barH, 10);
    ctx.clip();
    const wA = barW * (rawAnime / totalPct);
    const wM = barW * (rawManga / totalPct);
    const wC = Math.max(0, barW - wA - wM);
    ctx.fillStyle = '#E11D48';
    ctx.fillRect(barX, mixY + 34, wA, barH);
    ctx.fillStyle = '#D4AF37';
    ctx.fillRect(barX + wA, mixY + 34, wM, barH);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(barX + wA + wM, mixY + 34, wC, barH);
    ctx.restore();

    const legend = [
      {label: `ANIME ${rawAnime}%`, color: '#FB7185', x: barX, align: 'left' as const},
      {label: `MANGA ${rawManga}%`, color: '#F2DC9F', x: w / 2, align: 'center' as const},
      {label: `CINEMA ${rawCinema}%`, color: '#7DD3FC', x: w - barX, align: 'right' as const},
    ];
    legend.forEach((item) => {
      ctx.fillStyle = item.color;
      ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
      drawTrackedText(ctx, item.label, item.x, mixY + 96, 1.5, item.align);
    });

    // Bottom Affinity Grid
    const statY = 1210;
    const cards = [
      {label: 'TOP GENRE', value: (params.topGenre || 'Action').toUpperCase(), accent: '#F5E6C4'},
      {label: 'TITLES COMPLETED', value: params.titlesCompleted.toLocaleString(), accent: '#A78BFA'},
    ];
    cards.forEach((c, i) => {
      const cy = statY + i * 210;
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      roundRectPath(ctx, 96, cy, w - 192, 176, 26);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(c.label, w / 2, cy + 56);
      ctx.fillStyle = c.accent;
      ctx.font = '900 54px Montserrat, system-ui, sans-serif';
      ctx.fillText(c.value.slice(0, 18), w / 2, cy + 128);
    });
    return canvasToBlob(canvas);
  }

  // SLIDE 4: "Your Year in Ryuxy" Summary Poster
  ctx.textAlign = 'center';
  ctx.fillStyle = '#EED492';
  ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
  drawTrackedText(ctx, mode === 'yearly' ? `YOUR ${yearNum} IN RYUXY` : `YOUR ${rawPeriod} IN RYUXY`, w / 2, 224, 4.0, 'center');

  // Iridescent halo showcase around #1 artwork (or user avatar)
  const haloR = 164;
  const haloCy = 440;
  const aurora = ctx.createLinearGradient(w / 2 - haloR, haloCy - haloR, w / 2 + haloR, haloCy + haloR);
  aurora.addColorStop(0, '#22D3EE');
  aurora.addColorStop(0.35, '#A855F7');
  aurora.addColorStop(0.7, '#F43F5E');
  aurora.addColorStop(1, '#D4AF37');
  ctx.fillStyle = aurora;
  ctx.beginPath();
  ctx.arc(w / 2, haloCy, haloR + 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#07070A';
  ctx.beginPath();
  ctx.arc(w / 2, haloCy, haloR + 2, 0, Math.PI * 2);
  ctx.fill();

  const posterImg = await loadImageSafe(topOne.coverImage || params.avatarUrl);
  if (posterImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, haloCy, haloR - 3, 0, Math.PI * 2);
    ctx.clip();
    drawCoverFitImage(ctx, posterImg, w / 2 - haloR, haloCy - haloR, haloR * 2, haloR * 2);
    ctx.restore();
  }

  ctx.fillStyle = '#FAF8F5';
  ctx.font = '900 44px Montserrat, system-ui, sans-serif';
  ctx.fillText((params.displayName || 'Ryuxy Explorer').slice(0, 22).toUpperCase(), w / 2, 672);

  // Two-column compact Top 5 lists
  const animeList = (params.topAnimeTitles && params.topAnimeTitles.length > 0
    ? params.topAnimeTitles
    : topTitles.filter((t) => !t.mediaType || t.mediaType === 'ANIME')
  ).slice(0, 5);
  const sideList = (params.topMangaCinemaTitles && params.topMangaCinemaTitles.length > 0
    ? params.topMangaCinemaTitles
    : topTitles.filter((t) => t.mediaType === 'MANGA' || t.mediaType === 'CINEMA')
  ).slice(0, 5);

  const panelY = 735;
  const panelH = 680;
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  roundRectPath(ctx, 76, panelY, w - 152, panelH, 30);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212,175,55,0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const drawColumnList = (
    heading: string,
    items: WrappedTopTitleItem[],
    colX: number,
    colWidth: number
  ) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#D4AF37';
    ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(heading, colX, panelY + 62);

    if (items.length === 0) {
      ctx.fillStyle = '#64748B';
      ctx.font = '600 22px Montserrat, system-ui, sans-serif';
      ctx.fillText('No logged entries yet', colX, panelY + 135);
      return;
    }

    items.slice(0, 5).forEach((item, idx) => {
      const y = panelY + 132 + idx * 108;
      ctx.fillStyle = idx === 0 ? '#EED492' : '#94A3B8';
      ctx.font = '800 24px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`${idx + 1}.`, colX, y);

      ctx.fillStyle = '#FAF8F5';
      ctx.font = '800 24px Montserrat, system-ui, sans-serif';
      drawWrappedText(ctx, item.title, colX + 42, y, colWidth - 44, 30, 2);
    });
  };

  const innerColW = (w - 260) / 2;
  drawColumnList('TOP ANIME', animeList, 114, innerColW);
  drawColumnList('TOP MANGA & CINEMA', sideList, w / 2 + 24, innerColW);

  // Bottom 3 summary pill boxes
  const sumY = 1468;
  const boxW = (w - 200) / 3;
  const summaryStats = [
    {label: 'TIME SPENT', value: `${estimatedHours} HRS`, color: '#EED492'},
    {label: 'TOP GENRE', value: (params.topGenre || 'Action').toUpperCase().slice(0, 10), color: '#C4B5FD'},
    {label: 'COMPLETED', value: params.titlesCompleted.toLocaleString(), color: '#6EE7B7'},
  ];
  summaryStats.forEach((s, idx) => {
    const bx = 76 + idx * (boxW + 24);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    roundRectPath(ctx, bx, sumY, boxW, 200, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(s.label, bx + boxW / 2, sumY + 62);
    ctx.fillStyle = s.color;
    ctx.font = '900 42px Montserrat, system-ui, sans-serif';
    ctx.fillText(s.value, bx + boxW / 2, sumY + 138);
  });

  return canvasToBlob(canvas);
}

export async function generateWrappedShareCardBlob(params: WrappedSlideParams): Promise<Blob> {
  return generateWrappedSlideBlob({...params, slideIndex: params.slideIndex ?? 4});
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
