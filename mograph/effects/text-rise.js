/* Reusable stateless effect: clip-masked vertical rise + scale reveal */
import { clamp, EASE_UI_SNAPPY } from '../core/easing.js';

export function drawTextRiseSprite(ctx, sprite, {
  x, y, w, h,
  p = 1,
  lift = 18,
  scaleFrom = 0.94,
  clipMask = true,
  alpha = 1
}) {
  const raw = clamp(p, 0, 1);
  if (raw <= 0.002 || alpha <= 0.004 || !sprite?.fill) return;
  const e = EASE_UI_SNAPPY(raw);
  const ty = (1 - e) * lift;
  const sc = scaleFrom + (1 - scaleFrom) * e;

  ctx.save();
  if (clipMask && w > 0 && h > 0) {
    ctx.beginPath();
    ctx.rect(x - sprite.pad, y - h * 0.58, w + sprite.pad * 2, h * 1.18);
    ctx.clip();
  }
  ctx.translate(x + w * 0.5, y + ty);
  if (Math.abs(sc - 1) > 1e-4) ctx.scale(sc, sc);
  ctx.globalAlpha *= alpha * Math.min(1, raw * 1.45);
  ctx.drawImage(sprite.fill, -sprite.lw * 0.5, -sprite.lh * 0.5, sprite.lw, sprite.lh);
  ctx.restore();
}

export function drawTextRiseLine(ctx, text, {
  x, y, fontStr, color,
  align = 'left',
  p = 1,
  lift = 14,
  lineH = 26,
  alpha = 1
}) {
  const raw = clamp(p, 0, 1);
  if (raw <= 0.002 || alpha <= 0.004 || !text) return;
  const e = EASE_UI_SNAPPY(raw);
  ctx.save();
  ctx.font = fontStr;
  const tw = ctx.measureText(text).width;
  const rx = align === 'center' ? x - tw * 0.5 : (align === 'right' ? x - tw : x);
  ctx.beginPath();
  ctx.rect(rx - 4, y - lineH * 0.6, tw + 8, lineH * 1.25);
  ctx.clip();
  ctx.globalAlpha *= alpha * Math.min(1, raw * 1.4);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + (1 - e) * lift);
  ctx.restore();
}
