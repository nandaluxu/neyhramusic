/* Reusable rounded Swiss Bento UI card surface with optional pre-baked soft shadow */
import { roundRectPath } from '../core/draw.js';
import { hexToRgba } from '../core/color.js';

export function drawUiCard(ctx, {
  x, y, w, h,
  radius = 22,
  th,
  isLight = false,
  fill = null,
  border = null,
  borderWidth = 1.25,
  highlightTop = true,
  accentBar = null, // 'left' | 'top' | null
  shadow = null,    // pre-baked sprite from spriteCache.getCardShadowSprite
  alpha = 1
}) {
  if (alpha <= 0.004 || w <= 1 || h <= 1) return;
  ctx.save();
  ctx.globalAlpha *= alpha;

  if (shadow && shadow.canvas) {
    ctx.drawImage(shadow.canvas, x - shadow.pad, y - shadow.pad, shadow.lw, shadow.lh);
  }

  const surfaceFill = fill || (isLight ? 'rgba(255,255,255,0.82)' : 'rgba(20,20,24,0.84)');
  const surfaceBorder = border || (th?.border || (isLight ? 'rgba(22,21,19,0.14)' : 'rgba(255,255,255,0.14)'));

  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = surfaceFill;
  ctx.fill();

  if (highlightTop) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, y, w, 1.5);
    if (accentBar === 'left') {
      ctx.fillStyle = th?.accent || '#ffffff';
      ctx.fillRect(x, y, 3.5, h);
    } else if (accentBar === 'top') {
      ctx.fillStyle = th?.accent || '#ffffff';
      ctx.fillRect(x, y, w, 3);
    }
    ctx.restore();
  }

  if (borderWidth > 0) {
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.lineWidth = borderWidth;
    ctx.strokeStyle = surfaceBorder;
    ctx.stroke();
  }
  ctx.restore();
}

export function cardShadowColor(th, isLight) {
  return isLight ? 'rgba(22,21,19,0.18)' : hexToRgba(th?.bg2 || '#000000', 0.58);
}
