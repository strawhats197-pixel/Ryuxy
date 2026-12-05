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

  // 1) Luxury Obsidian-to-Crimson Vignette Base
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#06070B');
  bg.addColorStop(0.45, '#110B16');
  bg.addColorStop(0.82, '#1A0812');
  bg.addColorStop(1, '#07070B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle blurred top-title cover backdrop when provided
  const backdropImg = await loadImageSafe(params.backdropImageUrl);
  if (backdropImg) {
    try {
      ctx.save();
      ctx.globalAlpha = 0.16;
      if ('filter' in ctx) {
        ctx.filter = 'blur(26px) saturate(1.25)';
      }
      ctx.drawImage(backdropImg, -60, -40, w + 120, h * 0.62);
      ctx.restore();
    } catch {
      // ignore
    }
    const scrim = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    scrim.addColorStop(0, 'rgba(6, 7, 11, 0.55)');
    scrim.addColorStop(0.65, 'rgba(13, 9, 18, 0.88)');
    scrim.addColorStop(1, 'rgba(10, 7, 13, 1)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h * 0.72);
  }

  // Faint editorial micro-grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.024)';
  ctx.lineWidth = 1;
  for (let gx = 72; gx < w; gx += 72) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 72; gy < h; gy += 72) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Atmospheric radial glows
  const topCrimsonGlow = ctx.createRadialGradient(w * 0.5, 290, 20, w * 0.5, 290, 620);
  topCrimsonGlow.addColorStop(0, 'rgba(225, 29, 72, 0.30)');
  topCrimsonGlow.addColorStop(0.55, 'rgba(245, 158, 11, 0.10)');
  topCrimsonGlow.addColorStop(1, 'rgba(225, 29, 72, 0)');
  ctx.fillStyle = topCrimsonGlow;
  ctx.fillRect(0, 0, w, 980);

  const bottomVioletGlow = ctx.createRadialGradient(w * 0.22, h * 0.85, 20, w * 0.22, h * 0.85, 520);
  bottomVioletGlow.addColorStop(0, 'rgba(139, 92, 246, 0.20)');
  bottomVioletGlow.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.fillStyle = bottomVioletGlow;
  ctx.fillRect(0, h * 0.5, w, h * 0.5);

  // Precision double-hairline luxury frame (Gold + Crimson)
  const frameGrad = ctx.createLinearGradient(36, 36, w - 36, h - 36);
  frameGrad.addColorStop(0, 'rgba(251, 191, 36, 0.42)');
  frameGrad.addColorStop(0.5, 'rgba(244, 63, 94, 0.40)');
  frameGrad.addColorStop(1, 'rgba(167, 139, 250, 0.35)');
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, 36, 36, w - 72, h - 72, 42);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, 48, 48, w - 96, h - 96, 34);
  ctx.stroke();

  const mode = params.mode ?? 'monthly';
  const rawPeriod = (params.periodLabel || params.monthLabel || '2026').trim().toUpperCase();
  const editionBadge =
    mode === 'yearly'
      ? `${rawPeriod.replace(/\s*YEAR$/i, '')} · EDITION`
      : `${rawPeriod} · EDITION`;

  // 2) Editorial Masthead + Edition Pill
  const markGrad = ctx.createLinearGradient(80, 78, 126, 124);
  markGrad.addColorStop(0, '#FBBF24');
  markGrad.addColorStop(1, '#E11D48');
  ctx.fillStyle = markGrad;
  roundRectPath(ctx, 80, 80, 44, 44, 13);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 26px Montserrat, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('R', 102, 111);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 26px Montserrat, system-ui, sans-serif';
  ctx.fillText('RYUXY WRAPPED', 142, 103);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 15px Montserrat, system-ui, sans-serif';
  ctx.fillText('ASTRAL CHRONICLE', 142, 124);

  // Gold Edition Pill
  ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
  roundRectPath(ctx, 690, 78, 310, 48, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 18px Montserrat, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(editionBadge.slice(0, 22), 845, 109);
  ctx.textAlign = 'left';

  // 3) Centered Profile Showcase + Multi-Stop Ring Avatar + Monarch/Astral Ribbon
  const avatarImg = await loadImageSafe(params.avatarUrl);
  const avSize = 184;
  const avX = w / 2 - avSize / 2;
  const avY = 180;
  const avCx = w / 2;
  const avCy = avY + avSize / 2;

  // Halo aura behind avatar
  const avAura = ctx.createRadialGradient(avCx, avCy, 70, avCx, avCy, 140);
  avAura.addColorStop(0, 'rgba(244, 63, 94, 0.42)');
  avAura.addColorStop(1, 'rgba(244, 63, 94, 0)');
  ctx.fillStyle = avAura;
  ctx.beginPath();
  ctx.arc(avCx, avCy, 140, 0, Math.PI * 2);
  ctx.fill();

  // Outer multi-stop gold-crimson ring
  const ringGrad = ctx.createLinearGradient(avX - 8, avY - 8, avX + avSize + 8, avY + avSize + 8);
  ringGrad.addColorStop(0, '#FBBF24');
  ringGrad.addColorStop(0.5, '#F43F5E');
  ringGrad.addColorStop(1, '#A78BFA');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(avCx, avCy, avSize / 2 + 7, 0, Math.PI * 2);
  ctx.fill();

  // Inner dark ring separator
  ctx.fillStyle = '#09090F';
  ctx.beginPath();
  ctx.arc(avCx, avCy, avSize / 2 + 2, 0, Math.PI * 2);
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
    monoGrad.addColorStop(0, '#E11D48');
    monoGrad.addColorStop(1, '#7C3AED');
    ctx.fillStyle = monoGrad;
    ctx.beginPath();
    ctx.arc(avCx, avCy, avSize / 2 - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 76px Montserrat, system-ui, sans-serif';
    ctx.textAlign = 'center';
    const initial = (params.displayName || 'R').trim().slice(0, 1).toUpperCase() || 'R';
    ctx.fillText(initial, avCx, avCy + 26);
    ctx.textAlign = 'left';
  }

  // Crown/Star crest pill on bottom-right of avatar
  ctx.fillStyle = '#14111B';
  ctx.beginPath();
  ctx.arc(avCx + 66, avCy + 66, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#FBBF24';
  ctx.font = '900 22px Montserrat, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★', avCx + 66, avCy + 74);

  // Uppercase Display Name
  const cleanName = (params.displayName || 'Ryuxy Explorer').trim().toUpperCase();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = cleanName.length > 16 ? '900 40px Montserrat, system-ui, sans-serif' : '900 48px Montserrat, system-ui, sans-serif';
  ctx.fillText(cleanName.slice(0, 24), w / 2, 434);

  // Rank & Level Ribbon
  const rankLabel = (params.seasonalRank || 'Spark').toUpperCase();
  const levelLabel = params.lifetimeLevel ? ` · LV.${params.lifetimeLevel}` : '';
  const ribbonText = `★ ${rankLabel} TIER${levelLabel}`;
  const ribbonW = Math.min(w - 180, Math.max(360, ribbonText.length * 16 + 76));
  const ribbonX = w / 2 - ribbonW / 2;
  ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
  roundRectPath(ctx, ribbonX, 456, ribbonW, 46, 23);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FECDD3';
  ctx.font = '800 19px Montserrat, system-ui, sans-serif';
  ctx.fillText(ribbonText, w / 2, 486);

  if (params.personaTitle) {
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 22px Montserrat, system-ui, sans-serif';
    ctx.fillText(params.personaTitle.toUpperCase(), w / 2, 538);
  }
  ctx.textAlign = 'left';

  // 4) Hero Centerpiece Metric Card + 3-Column Secondary Frosted Tiles
  const heroTop = params.personaTitle ? 574 : 550;
  const heroGlass = ctx.createLinearGradient(80, heroTop, w - 80, heroTop + 310);
  heroGlass.addColorStop(0, 'rgba(255, 255, 255, 0.075)');
  heroGlass.addColorStop(1, 'rgba(225, 29, 72, 0.11)');
  ctx.fillStyle = heroGlass;
  roundRectPath(ctx, 80, heroTop, w - 160, 300, 32);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDA4AF';
  ctx.font = '800 20px Montserrat, system-ui, sans-serif';
  ctx.fillText('EPISODES WATCHED', w / 2, heroTop + 58);

  const epStr = params.episodesLogged.toLocaleString();
  const numGrad = ctx.createLinearGradient(w / 2 - 220, heroTop + 70, w / 2 + 220, heroTop + 230);
  numGrad.addColorStop(0, '#FFFFFF');
  numGrad.addColorStop(0.5, '#FFE4E6');
  numGrad.addColorStop(1, '#FDE68A');
  ctx.fillStyle = numGrad;
  ctx.font = epStr.length > 5 ? '900 112px Montserrat, system-ui, sans-serif' : '900 138px Montserrat, system-ui, sans-serif';
  ctx.fillText(epStr, w / 2, heroTop + 210);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 20px Montserrat, system-ui, sans-serif';
  ctx.fillText(
    mode === 'yearly' ? 'ACROSS YOUR YEARLY VAULT' : 'LOGGED THIS CYCLE ON RYUXY',
    w / 2,
    heroTop + 262
  );
  ctx.textAlign = 'left';

  // 3 Frosted Glass Metric Cells
  const pillTop = heroTop + 324;
  const secondaryMetrics = [
    {label: 'COMPLETED', value: params.titlesCompleted.toLocaleString(), color: '#34D399'},
    {label: 'CHAPTERS', value: params.chaptersLogged.toLocaleString(), color: '#A78BFA'},
    {label: 'CINEMA', value: params.moviesLogged.toLocaleString(), color: '#22D3EE'},
  ];
  const cellW = 292;
  const cellGap = 22;
  secondaryMetrics.forEach((m, idx) => {
    const cx = 80 + idx * (cellW + cellGap);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    roundRectPath(ctx, cx, pillTop, cellW, 178, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 18px Montserrat, system-ui, sans-serif';
    ctx.fillText(m.label, cx + cellW / 2, pillTop + 56);

    ctx.fillStyle = m.color;
    ctx.font = m.value.length > 4 ? '900 50px Montserrat, system-ui, sans-serif' : '900 60px Montserrat, system-ui, sans-serif';
    ctx.fillText(m.value, cx + cellW / 2, pillTop + 132);
    ctx.textAlign = 'left';
  });

  // 5) Signature Genre & Streak Dual Highlight Card
  const sigTop = pillTop + 204;
  const sigGrad = ctx.createLinearGradient(80, sigTop, w - 80, sigTop + 190);
  sigGrad.addColorStop(0, 'rgba(225, 29, 72, 0.16)');
  sigGrad.addColorStop(1, 'rgba(245, 158, 11, 0.11)');
  ctx.fillStyle = sigGrad;
  roundRectPath(ctx, 80, sigTop, w - 160, 190, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#FDA4AF';
  ctx.font = '800 18px Montserrat, system-ui, sans-serif';
  ctx.fillText('SIGNATURE GENRE', 118, sigTop + 56);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 42px Montserrat, system-ui, sans-serif';
  drawWrappedText(ctx, params.topGenre || 'Action & Fantasy', 118, sigTop + 116, 560, 48, 1);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 18px Montserrat, system-ui, sans-serif';
  ctx.fillText('Most Dominant Vault Affinity', 118, sigTop + 154);

  // Vertical divider inside Signature card
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(720, sigTop + 34);
  ctx.lineTo(720, sigTop + 156);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 18px Montserrat, system-ui, sans-serif';
  ctx.fillText('🔥 STREAK', 860, sigTop + 56);
  ctx.fillStyle = '#FBBF24';
  ctx.font = '900 60px Montserrat, system-ui, sans-serif';
  ctx.fillText(`${params.streak}d`, 860, sigTop + 128);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 17px Montserrat, system-ui, sans-serif';
  ctx.fillText('Active Days', 860, sigTop + 158);
  ctx.textAlign = 'left';

  // 6) Vault Content Mix Bar
  const mixTop = sigTop + 216;
  const rawAnime = Math.max(0, Math.round(params.animePct ?? 60));
  const rawManga = Math.max(0, Math.round(params.mangaPct ?? 25));
  const rawCinema = Math.max(0, Math.round(params.cinemaPct ?? 15));
  const totalPct = Math.max(1, rawAnime + rawManga + rawCinema);
  const animeShare = rawAnime / totalPct;
  const mangaShare = rawManga / totalPct;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  roundRectPath(ctx, 80, mixTop, w - 160, 220, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '800 19px Montserrat, system-ui, sans-serif';
  ctx.fillText('VAULT CONTENT MIX', 118, mixTop + 54);

  const barX = 118;
  const barY = mixTop + 84;
  const barW = w - 236;
  const barH = 30;
  ctx.save();
  roundRectPath(ctx, barX, barY, barW, barH, 15);
  ctx.clip();
  const wAnime = barW * animeShare;
  const wManga = barW * mangaShare;
  const wCinema = Math.max(0, barW - wAnime - wManga);
  ctx.fillStyle = '#F43F5E';
  ctx.fillRect(barX, barY, wAnime, barH);
  ctx.fillStyle = '#A78BFA';
  ctx.fillRect(barX + wAnime, barY, wManga, barH);
  ctx.fillStyle = '#22D3EE';
  ctx.fillRect(barX + wAnime + wManga, barY, wCinema, barH);
  ctx.restore();

  const mixBadges = [
    {label: `Anime ${rawAnime}%`, color: '#FDA4AF', dot: '#F43F5E', x: 118},
    {label: `Manga ${rawManga}%`, color: '#DDD6FE', dot: '#A78BFA', x: 422},
    {label: `Cinema ${rawCinema}%`, color: '#A5F3FC', dot: '#22D3EE', x: 726},
  ];
  mixBadges.forEach((b) => {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRectPath(ctx, b.x, mixTop + 136, 236, 48, 16);
    ctx.fill();
    ctx.fillStyle = b.dot;
    ctx.beginPath();
    ctx.arc(b.x + 24, mixTop + 160, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.color;
    ctx.font = '700 20px Montserrat, system-ui, sans-serif';
    ctx.fillText(b.label, b.x + 42, mixTop + 167);
  });

  // 7) Editorial Serial Footer
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(80, h - 134);
  ctx.lineTo(w - 80, h - 134);
  ctx.stroke();

  ctx.fillStyle = 'rgba(248, 250, 252, 0.58)';
  ctx.font = '700 18px Montserrat, system-ui, sans-serif';
  ctx.fillText('RYUXY · ANIME · MANGA · CINEMA', 80, h - 86);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.font = '700 18px Montserrat, system-ui, sans-serif';
  ctx.fillText('STORY CARD · NO. 0001', w - 80, h - 86);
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
