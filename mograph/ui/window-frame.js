/* Minimal Swiss app-window top chrome bar (3 monochrome/accent dots + label + hairline) */
import { FONT_MONO, truncateText } from '../core/draw.js';
import { hexToRgba } from '../core/color.js';

export function drawWindowHeader(ctx, {
  x, y, w,
  h = 44,
  label = 'NeyhraMusic',
  rightLabel = '',
  th,
  isLight = false,
  scale = 1,
  alpha = 1
}) {
  if (alpha <= 0.004) return;
  const textCol = th?.text || '#ffffff';
  const accent = th?.accent || '#ffffff';
  const padX = Math.round(20 * scale);
  const cy = y + h * 0.5;
  const dotR = Math.max(3, 4 * scale);
  const dotStep = Math.round(13 * scale);

  ctx.save();
  ctx.globalAlpha *= alpha;

  // 3 minimal window indicator dots (first dot picks up theme accent)
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(x + padX + i * dotStep, cy, dotR, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? hexToRgba(accent, 0.85) : hexToRgba(textCol, isLight ? 0.18 : 0.22);
    ctx.fill();
  }

  // Center title label
  const fontSz = Math.max(9, Math.round(11 * scale));
  ctx.font = `700 ${fontSz}px ${FONT_MONO}`;
  ctx.fillStyle = hexToRgba(textCol, 0.58);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, label, w * 0.48), x + w * 0.5, cy + 0.5);

  if (rightLabel) {
    ctx.textAlign = 'right';
    ctx.fillStyle = hexToRgba(textCol, 0.46);
    ctx.fillText(rightLabel, x + w - padX, cy + 0.5);
  }

  // Bottom hairline separator
  ctx.fillStyle = isLight ? 'rgba(22,21,19,0.09)' : 'rgba(255,255,255,0.10)';
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.restore();
}
