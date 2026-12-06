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

  // Outer Ticket / VIP Collector Pass with asymmetric corner silhouette (matching Slide 1)
  const cardX = 72;
  const cardY = 128;
  const cardW = w - 144;
  const cardH = h - 276;
  const spineW = 72;
  const spineX = cardX + cardW - spineW;

  ctx.save();
  asymmetricRectPath(ctx, cardX, cardY, cardW, cardH, 12, 116, 42, 42);
  ctx.fillStyle = 'rgba(15, 16, 26, 0.92)';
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
  cardAura.addColorStop(1, 'rgba(15, 16, 26, 0)');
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

  // VIP Pass Outer Iridescent Stroke
  const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  borderGrad.addColorStop(0, 'rgba(167, 139, 250, 0.65)');
  borderGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.72)');
  borderGrad.addColorStop(1, 'rgba(244, 63, 94, 0.55)');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 2.5;
  asymmetricRectPath(ctx, cardX, cardY, cardW, cardH, 12, 116, 42, 42);
  ctx.stroke();

  const innerCenterX = cardX + (cardW - spineW) / 2;
  const contentLeft = cardX + 48;
  const contentWidth = cardW - spineW - 96;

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

export interface WrappedTopGenreItem {
  name: string;
  count: number;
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
  topGenres?: WrappedTopGenreItem[];
  topAnimeTitles?: WrappedTopTitleItem[];
  topMangaCinemaTitles?: WrappedTopTitleItem[];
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
  ctx.fillStyle = '#06060A';
  ctx.fillRect(0, 0, w, h);

  if (slideIndex === 0) {
    // Slide 0: Cosmic violet + crimson-rose radial burst
    const burstA = ctx.createRadialGradient(w * 0.18, h * 0.22, 30, w * 0.18, h * 0.22, 760);
    burstA.addColorStop(0, 'rgba(139, 92, 246, 0.48)');
    burstA.addColorStop(0.5, 'rgba(109, 40, 217, 0.16)');
    burstA.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = burstA;
    ctx.fillRect(0, 0, w, h);

    const burstB = ctx.createRadialGradient(w * 0.86, h * 0.68, 30, w * 0.86, h * 0.68, 780);
    burstB.addColorStop(0, 'rgba(225, 29, 72, 0.42)');
    burstB.addColorStop(0.55, 'rgba(212, 175, 55, 0.14)');
    burstB.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = burstB;
    ctx.fillRect(0, 0, w, h);

    const centerGlow = ctx.createRadialGradient(w * 0.5, h * 0.46, 20, w * 0.5, h * 0.46, 560);
    centerGlow.addColorStop(0, 'rgba(212, 175, 55, 0.16)');
    centerGlow.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, w, h);
  } else if (slideIndex === 1) {
    // Slide 1: Deep obsidian velvet + violet champagne ambient glow behind collector pass
    const auraTop = ctx.createRadialGradient(w * 0.3, h * 0.18, 20, w * 0.3, h * 0.18, 640);
    auraTop.addColorStop(0, 'rgba(124, 58, 237, 0.36)');
    auraTop.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = auraTop;
    ctx.fillRect(0, 0, w, h);

    const auraBot = ctx.createRadialGradient(w * 0.88, h * 0.85, 20, w * 0.88, h * 0.85, 620);
    auraBot.addColorStop(0, 'rgba(212, 175, 55, 0.24)');
    auraBot.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = auraBot;
    ctx.fillRect(0, 0, w, h);
  } else if (slideIndex === 2) {
    // Slide 2: Crimson-rose & electric plum radial wave
    const topWave = ctx.createRadialGradient(w * 0.82, h * 0.16, 20, w * 0.82, h * 0.16, 720);
    topWave.addColorStop(0, 'rgba(225, 29, 72, 0.38)');
    topWave.addColorStop(0.55, 'rgba(168, 85, 247, 0.14)');
    topWave.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = topWave;
    ctx.fillRect(0, 0, w, h);

    const lowWave = ctx.createRadialGradient(w * 0.14, h * 0.84, 20, w * 0.14, h * 0.84, 640);
    lowWave.addColorStop(0, 'rgba(212, 175, 55, 0.18)');
    lowWave.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = lowWave;
    ctx.fillRect(0, 0, w, h);
  } else if (slideIndex === 3) {
    // Slide 3: Cyan-violet-gold aurora mesh
    const auroraA = ctx.createRadialGradient(w * 0.5, 430, 30, w * 0.5, 430, 680);
    auroraA.addColorStop(0, 'rgba(56, 189, 248, 0.32)');
    auroraA.addColorStop(0.5, 'rgba(168, 85, 247, 0.18)');
    auroraA.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = auroraA;
    ctx.fillRect(0, 0, w, h);

    const auroraB = ctx.createRadialGradient(w * 0.8, h * 0.78, 20, w * 0.8, h * 0.78, 600);
    auroraB.addColorStop(0, 'rgba(244, 63, 94, 0.24)');
    auroraB.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = auroraB;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Slide 4: Summary collector poster aurora
    const haloMesh = ctx.createRadialGradient(w * 0.5, 400, 30, w * 0.5, 400, 740);
    haloMesh.addColorStop(0, 'rgba(168, 85, 247, 0.36)');
    haloMesh.addColorStop(0.5, 'rgba(244, 63, 94, 0.16)');
    haloMesh.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = haloMesh;
    ctx.fillRect(0, 0, w, h);

    const goldMesh = ctx.createRadialGradient(w * 0.18, h * 0.82, 20, w * 0.18, h * 0.82, 640);
    goldMesh.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
    goldMesh.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = goldMesh;
    ctx.fillRect(0, 0, w, h);
  }

  // Sweeping subtle orbital graphic lines (edge-to-edge editorial flow)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.42, 690, 340, -0.32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.06)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.58, 760, 410, 0.24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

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
      1540,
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

    // Circular #1 Cover Portrait with Glowing Halo
    const artR = 236;
    const artCy = passY + 412;
    const haloGlow = ctx.createRadialGradient(cx, artCy, artR - 10, cx, artCy, artR + 72);
    haloGlow.addColorStop(0, 'rgba(212, 175, 55, 0.45)');
    haloGlow.addColorStop(0.55, 'rgba(168, 85, 247, 0.25)');
    haloGlow.addColorStop(1, 'rgba(12, 12, 20, 0)');
    ctx.fillStyle = haloGlow;
    ctx.beginPath();
    ctx.arc(cx, artCy, artR + 72, 0, Math.PI * 2);
    ctx.fill();

    const ringGrad = ctx.createLinearGradient(cx - artR, artCy - artR, cx + artR, artCy + artR);
    ringGrad.addColorStop(0, '#22D3EE');
    ringGrad.addColorStop(0.38, '#A855F7');
    ringGrad.addColorStop(0.72, '#F5E6C4');
    ringGrad.addColorStop(1, '#D4AF37');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(cx, artCy, artR + 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090E';
    ctx.beginPath();
    ctx.arc(cx, artCy, artR + 2, 0, Math.PI * 2);
    ctx.fill();

    const topImg = topOne ? await loadImageSafe(topOne.coverImage) : null;
    if (topImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, artCy, artR - 3, 0, Math.PI * 2);
      ctx.clip();
      drawCoverFitImage(ctx, topImg, cx - artR, artCy - artR, artR * 2, artR * 2);
      ctx.restore();
    } else {
      ctx.fillStyle = '#151521';
      ctx.beginPath();
      ctx.arc(cx, artCy, artR - 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(245, 230, 196, 0.35)';
      ctx.font = `800 120px ${DISPLAY_FONT_FAMILY}`;
      ctx.fillText('R', cx, artCy + 42);
    }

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

    // Wide iridescent aura bloom behind avatar
    const aura = ctx.createRadialGradient(avCx, avCy, avSize * 0.4, avCx, avCy, avSize * 1.15);
    aura.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
    aura.addColorStop(0.5, 'rgba(168, 85, 247, 0.24)');
    aura.addColorStop(1, 'rgba(6, 6, 10, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(avCx, avCy, avSize * 1.15, 0, Math.PI * 2);
    ctx.fill();

    const ringGrad = ctx.createLinearGradient(avCx - 130, avCy - 130, avCx + 130, avCy + 130);
    ringGrad.addColorStop(0, '#22D3EE');
    ringGrad.addColorStop(0.45, '#A855F7');
    ringGrad.addColorStop(0.75, '#F43F5E');
    ringGrad.addColorStop(1, '#D4AF37');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(avCx, avCy, avSize / 2 + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#06060A';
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
      ctx.fillStyle = '#141420';
      ctx.beginPath();
      ctx.arc(avCx, avCy, avSize / 2 - 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#EED492';
      ctx.font = `800 104px ${DISPLAY_FONT_FAMILY}`;
      ctx.fillText((params.displayName || 'R').slice(0, 1).toUpperCase(), avCx, avCy + 34);
    }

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

    ctx.fillStyle = '#D4AF37';
    ctx.font = `700 22px ${MONO_FONT_FAMILY}`;
    ctx.fillText(
      `${(params.seasonalRank || 'Spark').toUpperCase()} TIER  •  LV.${params.lifetimeLevel ?? 1}  •  ${params.streak}D STREAK`,
      w / 2,
      archEndY + 26
    );

    // True Vault Content Mix Ribbon
    const mixY = 948;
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

  // Rainbow/aurora glow halo around #1 cover artwork (or avatar if empty)
  const haloR = 172;
  const haloCy = 416;
  const rainbowGlow = ctx.createRadialGradient(w / 2, haloCy, haloR - 12, w / 2, haloCy, haloR + 74);
  rainbowGlow.addColorStop(0, 'rgba(168, 85, 247, 0.45)');
  rainbowGlow.addColorStop(0.5, 'rgba(56, 189, 248, 0.25)');
  rainbowGlow.addColorStop(1, 'rgba(6, 6, 10, 0)');
  ctx.fillStyle = rainbowGlow;
  ctx.beginPath();
  ctx.arc(w / 2, haloCy, haloR + 74, 0, Math.PI * 2);
  ctx.fill();

  const aurora = ctx.createLinearGradient(w / 2 - haloR, haloCy - haloR, w / 2 + haloR, haloCy + haloR);
  aurora.addColorStop(0, '#22D3EE');
  aurora.addColorStop(0.32, '#A855F7');
  aurora.addColorStop(0.68, '#F43F5E');
  aurora.addColorStop(1, '#D4AF37');
  ctx.fillStyle = aurora;
  ctx.beginPath();
  ctx.arc(w / 2, haloCy, haloR + 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#06060A';
  ctx.beginPath();
  ctx.arc(w / 2, haloCy, haloR + 2, 0, Math.PI * 2);
  ctx.fill();

  const posterImg = await loadImageSafe(topOne?.coverImage || params.avatarUrl);
  if (posterImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, haloCy, haloR - 3, 0, Math.PI * 2);
    ctx.clip();
    drawCoverFitImage(ctx, posterImg, w / 2 - haloR, haloCy - haloR, haloR * 2, haloR * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = '#141420';
    ctx.beginPath();
    ctx.arc(w / 2, haloCy, haloR - 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F5E6C4';
    ctx.font = `800 92px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText((params.displayName || 'R').slice(0, 1).toUpperCase(), w / 2, haloCy + 30);
  }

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

  // Bold Bottom Stats Strip (NO bordered inner boxes)
  const sumY = 1432;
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
      ctx.fillRect(76 + statWidth * idx, sumY + 34, 1.5, 130);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 16px ${MONO_FONT_FAMILY}`;
    ctx.fillText(s.label, colCenter, sumY + 68);
    ctx.fillStyle = s.color;
    ctx.font = `800 72px ${DISPLAY_FONT_FAMILY}`;
    ctx.fillText(s.value, colCenter, sumY + 148);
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
