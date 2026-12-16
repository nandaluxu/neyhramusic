/* Crisp vector pointer cursor with spring click press & expanding ripple ring */
import { clamp, EASE_OUT } from '../core/easing.js';
import { hexToRgba } from '../core/color.js';

export function drawCursor(ctx, {
  x, y,
  size = 24,
  press = 0,     // 0 = idle, 1 = pressed down
  ripple = 0,    // 0..1 expanding click ring progress (0 = hidden)
  th,
  isLight = false,
  alpha = 1
}) {
  if (alpha <= 0.004) return;
  const p = clamp(press, 0, 1);
  const sc = 1 - p * 0.16;
  const accent = th?.accent || '#ffffff';

  ctx.save();
  ctx.globalAlpha *= alpha;

  // Expanding click ripple ring centered on tip (x, y)
  if (ripple > 0.005 && ripple < 0.995) {
    const e = EASE_OUT(clamp(ripple, 0, 1));
    const r = size * (0.28 + e * 1.45);
    ctx.save();
    ctx.strokeStyle = hexToRgba(accent, (1 - e) * 0.82);
    ctx.lineWidth = Math.max(1.2, (1 - e) * 3.0);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Soft fake offset silhouette shadow (zero shadowBlur cost!)
  ctx.translate(x, y);
  ctx.scale((size / 24) * sc, (size / 24) * sc);

  const traceArrow = (ox, oy) => {
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + 0.4, oy + 19.2);
    ctx.lineTo(ox + 5.2, oy + 14.8);
    ctx.lineTo(ox + 8.6, oy + 21.8);
    ctx.lineTo(ox + 11.4, oy + 20.5);
    ctx.lineTo(ox + 8.0, oy + 13.5);
    ctx.lineTo(ox + 14.4, oy + 13.2);
    ctx.closePath();
  };

  traceArrow(1.5, 2.4);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.fill();

  traceArrow(0, 0);
  ctx.fillStyle = isLight ? '#161513' : '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = isLight ? '#ffffff' : '#0b0b0e';
  ctx.stroke();

  ctx.restore();
}
