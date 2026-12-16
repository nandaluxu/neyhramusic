/* Reusable morphing pill / badge / status chip UI primitive */
import { roundRectPath, FONT_MONO } from '../core/draw.js';
import { hexToRgba, mixHex } from '../core/color.js';
import { clamp } from '../core/easing.js';

export function measurePill(ctx, text, { fontSize = 11, padX = 12, dotSize = 0 } = {}) {
  ctx.save();
  ctx.font = `700 ${fontSize}px ${FONT_MONO}`;
  const tw = ctx.measureText(String(text || '')).width;
  ctx.restore();
  return Math.ceil(tw + padX * 2 + (dotSize > 0 ? dotSize + 7 : 0));
}

export function drawPill(ctx, {
  x, y, h = 26,
  w = null,
  text = '',
  fontSize = 11,
  padX = 12,
  th,
  isLight = false,
  activeMix = 0, // 0 = neutral outline, 1 = solid accent fill
  dot = false,
  dotPulse = 0,  // 0..1
  align = 'left', // 'left' | 'center' | 'right'
  alpha = 1
}) {
  if (alpha <= 0.004) return 0;
  const dotSize = dot ? Math.max(5, Math.round(h * 0.24)) : 0;
  const pillW = w != null ? w : measurePill(ctx, text, { fontSize, padX, dotSize });
  const px = align === 'center' ? x - pillW * 0.5 : (align === 'right' ? x - pillW : x);
  const k = clamp(activeMix, 0, 1);
  const accent = th?.accent || '#ffffff';
  const baseText = th?.text || '#ffffff';
  const invText = isLight ? '#f6f6f7' : '#0b0b0e';

  ctx.save();
  ctx.globalAlpha *= alpha;
  roundRectPath(ctx, px, y, pillW, h, h * 0.5);
  if (k > 0.005) {
    ctx.fillStyle = mixHex(isLight ? '#ffffff' : '#18181b', accent, k, 0.85 + 0.15 * k);
  } else {
    ctx.fillStyle = isLight ? 'rgba(22,21,19,0.06)' : 'rgba(255,255,255,0.08)';
  }
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = k > 0.5 ? hexToRgba(accent, 0.9) : (isLight ? 'rgba(22,21,19,0.14)' : 'rgba(255,255,255,0.16)');
  ctx.stroke();

  let tx = px + padX;
  const cy = y + h * 0.5;
  if (dot) {
    const r = dotSize * 0.5 * (1 + dotPulse * 0.25);
    ctx.fillStyle = k > 0.5 ? invText : accent;
    ctx.beginPath();
    ctx.arc(tx + dotSize * 0.5, cy, r, 0, Math.PI * 2);
    ctx.fill();
    tx += dotSize + 7;
  }

  ctx.font = `700 ${fontSize}px ${FONT_MONO}`;
  ctx.fillStyle = k > 0.45 ? invText : hexToRgba(baseText, 0.88);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || ''), tx, cy + 0.5);
  ctx.restore();
  return pillW;
}
