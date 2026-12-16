/* Shared Canvas 2D geometry, responsive scaling (720px video vs 1080px PNG), and text helpers */

export const FONT_DISPLAY = '"Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
export const FONT_BODY = '"Plus Jakarta Sans", system-ui, sans-serif';
export const FONT_MONO = '"JetBrains Mono", "Space Grotesk", ui-monospace, monospace';

// Normalized scale factor so one UI layout renders identically at 720x900 (video) and 1080x1350 (PNG)
export function createScale(W, H) {
  const k = Math.min(W / 720, H / 720);
  return (px) => px * k;
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawCoverArt(ctx, img, x, y, size, radius, fallbackBg = 'rgba(255,255,255,0.10)', fallbackFg = 'rgba(255,255,255,0.55)') {
  ctx.save();
  roundRectPath(ctx, x, y, size, size, radius);
  ctx.clip();
  if (img && img.width > 0 && img.height > 0) {
    const sc = Math.max(size / img.width, size / img.height);
    const dw = img.width * sc;
    const dh = img.height * sc;
    ctx.drawImage(img, x + (size - dw) * 0.5, y + (size - dh) * 0.5, dw, dh);
  } else {
    ctx.fillStyle = fallbackBg;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = fallbackFg;
    ctx.beginPath();
    ctx.arc(x + size * 0.5, y + size * 0.5, size * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function truncateText(ctx, text, maxW) {
  const str = String(text || '').trim();
  if (!str || maxW <= 0) return '';
  if (ctx.measureText(str).width <= maxW) return str;
  const ell = '…';
  let lo = 0;
  let hi = str.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(str.slice(0, mid) + ell).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? str.slice(0, lo) + ell : '';
}

export function getTrackMeta(track) {
  return {
    title: String(track?.title || track?.t || 'Tanpa Judul').trim(),
    artist: String(track?.artist || track?.a || track?.sub || 'NeyhraMusic').trim(),
    durationSec: Number(track?.d || track?.duration || 0)
  };
}
