import {Capacitor} from '@capacitor/core';
import {Share} from '@capacitor/share';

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

async function loadImageSafe(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 4500);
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
  seasonalRank?: string;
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

  drawObsidianBackdrop(ctx, w, h);

  const mode = params.mode ?? 'monthly';
  const rawPeriod = (params.periodLabel || params.monthLabel || '2026').trim().toUpperCase();
  const wrappedBadgeText =
    mode === 'yearly'
      ? `${rawPeriod.replace(/\s*YEAR$/i, '')} WRAPPED`
      : `${rawPeriod} WRAPPED`;

  // Top-right Wrapped badge pill
  ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
  roundRectPath(ctx, 640, 68, 364, 54, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#FBBF24';
  ctx.font = '800 20px Montserrat, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(wrappedBadgeText.slice(0, 22), 822, 102);
  ctx.textAlign = 'left';

  // Profile Header Card (Avatar + Display Name + Rank)
  const headerGrad = ctx.createLinearGradient(76, 178, w - 76, 398);
  headerGrad.addColorStop(0, 'rgba(229, 9, 20, 0.20)');
  headerGrad.addColorStop(1, 'rgba(139, 92, 246, 0.16)');
  ctx.fillStyle = headerGrad;
  roundRectPath(ctx, 76, 178, w - 152, 230, 32);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const avatarImg = await loadImageSafe(params.avatarUrl);
  const avatarX = 114;
  const avatarY = 218;
  const avatarSize = 150;
  let avatarDrawn = false;
  if (avatarImg) {
    try {
      ctx.save();
      roundRectPath(ctx, avatarX, avatarY, avatarSize, avatarSize, 36);
      ctx.clip();
      ctx.drawImage(avatarImg, avatarX, avatarY, avatarSize, avatarSize);
      ctx.restore();
      avatarDrawn = true;
    } catch {
      avatarDrawn = false;
    }
  }
  if (!avatarDrawn) {
    const monoGrad = ctx.createLinearGradient(
      avatarX,
      avatarY,
      avatarX + avatarSize,
      avatarY + avatarSize
    );
    monoGrad.addColorStop(0, '#E11D48');
    monoGrad.addColorStop(1, '#7C3AED');
    ctx.fillStyle = monoGrad;
    roundRectPath(ctx, avatarX, avatarY, avatarSize, avatarSize, 36);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 66px Montserrat, system-ui, sans-serif';
    ctx.textAlign = 'center';
    const initial = (params.displayName || 'R').trim().slice(0, 1).toUpperCase() || 'R';
    ctx.fillText(initial, avatarX + avatarSize / 2, avatarY + 98);
    ctx.textAlign = 'left';
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, avatarX, avatarY, avatarSize, avatarSize, 36);
  ctx.stroke();

  ctx.fillStyle = '#FDA4AF';
  ctx.font = '800 20px Montserrat, system-ui, sans-serif';
  ctx.fillText(mode === 'yearly' ? 'ANNUAL VAULT RECAP' : 'MONTHLY VAULT RECAP', 296, 246);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 46px Montserrat, system-ui, sans-serif';
  drawWrappedText(ctx, params.displayName || 'Ryuxy Explorer', 296, 304, 676, 52, 1);

  const rankLabel = (params.seasonalRank || 'Spark').toUpperCase();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  roundRectPath(ctx, 296, 330, 320, 44, 14);
  ctx.fill();
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '800 20px Montserrat, system-ui, sans-serif';
  ctx.fillText(`★ ${rankLabel} TIER  •  ${params.streak}D STREAK`, 316, 359);

  if (params.personaTitle) {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    roundRectPath(ctx, 76, 438, w - 152, 114, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 18px Montserrat, system-ui, sans-serif';
    ctx.fillText('ASTRAL ARCHETYPE', 112, 478);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 34px Montserrat, system-ui, sans-serif';
    drawWrappedText(ctx, params.personaTitle, 112, 522, w - 224, 40, 1);
  }

  // 4 Stat Tiles (2x2 generous Story layout)
  const gridTop = params.personaTitle ? 586 : 458;
  const stats = [
    {label: 'TITLES COMPLETED', value: params.titlesCompleted.toLocaleString(), accent: '#34D399'},
    {label: 'EPISODES WATCHED', value: params.episodesLogged.toLocaleString(), accent: '#F43F5E'},
    {label: 'CHAPTERS READ', value: params.chaptersLogged.toLocaleString(), accent: '#A78BFA'},
    {label: 'CINEMA LOGGED', value: params.moviesLogged.toLocaleString(), accent: '#22D3EE'},
  ];

  stats.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const bx = 76 + col * 474;
    const by = gridTop + row * 268;
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    roundRectPath(ctx, bx, by, 454, 240, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 20px Montserrat, system-ui, sans-serif';
    ctx.fillText(item.label, bx + 36, by + 68);

    ctx.fillStyle = item.accent;
    ctx.font = '900 76px Montserrat, system-ui, sans-serif';
    ctx.fillText(item.value, bx + 36, by + 174);
  });

  // Top Genre & Streak Highlight Box
  const highlightTop = gridTop + 556;
  ctx.fillStyle = 'rgba(229, 9, 20, 0.14)';
  roundRectPath(ctx, 76, highlightTop, w - 152, 236, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(229, 9, 20, 0.40)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FDA4AF';
  ctx.font = '700 22px Montserrat, system-ui, sans-serif';
  ctx.fillText('SIGNATURE GENRE & VELOCITY', 114, highlightTop + 62);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 50px Montserrat, system-ui, sans-serif';
  drawWrappedText(ctx, params.topGenre || 'Action & Fantasy', 114, highlightTop + 132, w - 228, 56, 1);

  ctx.fillStyle = '#FBBF24';
  ctx.font = '800 28px Montserrat, system-ui, sans-serif';
  ctx.fillText(
    `🔥 ${params.streak}-Day Active Streak  •  ${wrappedBadgeText}`,
    114,
    highlightTop + 194
  );

  // Content Mix Bar
  const mixTop = highlightTop + 270;
  const rawAnime = Math.max(0, Math.round(params.animePct ?? 60));
  const rawManga = Math.max(0, Math.round(params.mangaPct ?? 25));
  const rawCinema = Math.max(0, Math.round(params.cinemaPct ?? 15));
  const totalPct = Math.max(1, rawAnime + rawManga + rawCinema);
  const animeShare = rawAnime / totalPct;
  const mangaShare = rawManga / totalPct;
  const cinemaShare = Math.max(0, 1 - animeShare - mangaShare);

  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  roundRectPath(ctx, 76, mixTop, w - 152, 230, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '800 22px Montserrat, system-ui, sans-serif';
  ctx.fillText('VAULT CONTENT MIX', 114, mixTop + 56);

  const barX = 114;
  const barY = mixTop + 90;
  const barW = w - 228;
  const barH = 34;

  ctx.save();
  roundRectPath(ctx, barX, barY, barW, barH, 17);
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

  ctx.font = '700 24px Montserrat, system-ui, sans-serif';
  ctx.fillStyle = '#FDA4AF';
  ctx.fillText(`● Anime ${rawAnime}%`, 114, mixTop + 178);
  ctx.fillStyle = '#C4B5FD';
  ctx.fillText(`● Manga ${rawManga}%`, 420, mixTop + 178);
  ctx.fillStyle = '#67E8F9';
  ctx.fillText(`● Cinema ${rawCinema}%`, 726, mixTop + 178);

  return canvasToBlob(canvas);
}

export async function shareOrDownloadCardBlob(params: {
  blob: Blob;
  fileName: string;
  title: string;
  text: string;
}): Promise<'shared' | 'downloaded'> {
  const safeName = params.fileName.replace(/[^a-z0-9._-]/gi, '_');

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

  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({
        title: params.title,
        text: params.text,
        dialogTitle: params.title,
      });
    } catch {
      // still trigger download fallback below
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
  return 'downloaded';
}
