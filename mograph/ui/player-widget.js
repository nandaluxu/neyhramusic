/* Reusable compact player footer bar (progress track, timestamps, audio-reactive equalizer bars) */
import { roundRectPath, FONT_MONO } from '../core/draw.js';
import { hexToRgba, fmtTime } from '../core/color.js';
import { clamp } from '../core/easing.js';

export function drawPlayerBar(ctx, {
  x, y, w,
  progress = 0.35,
  currentSec = 0,
  totalSec = 0,
  bass = 0,
  freqBins = null,
  elapsedSec = 0,
  th,
  isLight = false,
  scale = 1,
  showBars = true,
  alpha = 1
}) {
  if (alpha <= 0.004 || w <= 20) return;
  const p = clamp(progress, 0, 1);
  const trackH = Math.max(3, Math.round(4 * scale));
  const barRadius = trackH * 0.5;
  const accent = th?.accent || '#ffffff';
  const textCol = th?.text || '#ffffff';
  const fontSz = Math.max(9, Math.round(11 * scale));

  const baseAlpha = ctx.globalAlpha * alpha;
  ctx.save();
  ctx.globalAlpha = baseAlpha;

  // Progress track background
  roundRectPath(ctx, x, y, w, trackH, barRadius);
  ctx.fillStyle = isLight ? 'rgba(22,21,19,0.12)' : 'rgba(255,255,255,0.14)';
  ctx.fill();

  // Active fill
  const fillW = Math.max(trackH, w * p);
  roundRectPath(ctx, x, y, fillW, trackH, barRadius);
  ctx.fillStyle = accent;
  ctx.fill();

  // Playhead knob
  ctx.beginPath();
  ctx.arc(x + fillW, y + trackH * 0.5, trackH * (1.15 + bass * 0.25), 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();

  // Timestamps + optional mini audio bars
  const metaY = y + trackH + Math.round(16 * scale);
  ctx.font = `600 ${fontSz}px ${FONT_MONO}`;
  ctx.fillStyle = hexToRgba(textCol, 0.56);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(fmtTime(currentSec), x, metaY);
  ctx.textAlign = 'right';
  ctx.fillText(fmtTime(totalSec), x + w, metaY);

  if (showBars) {
    const count = 9;
    const bw = Math.max(2, Math.round(3 * scale));
    const bgap = Math.max(2, Math.round(3.5 * scale));
    const totalBw = count * bw + (count - 1) * bgap;
    const bx0 = x + (w - totalBw) * 0.5;
    const maxH = Math.round(13 * scale);
    ctx.fillStyle = accent;
    for (let i = 0; i < count; i++) {
      const bin = freqBins ? (freqBins[4 + i * 5] || 0) / 255 : 0;
      const idle = 0.28 + 0.22 * Math.sin(elapsedSec * 5.2 + i * 0.85);
      const env = Math.sin(((i + 0.5) / count) * Math.PI);
      const val = clamp((bin > 0.02 ? bin * 0.78 + bass * 0.35 : idle + bass * 0.45) * (0.55 + 0.45 * env), 0.18, 1);
      const bh = Math.max(bw, Math.round(val * maxH));
      ctx.globalAlpha = baseAlpha * (0.45 + val * 0.5);
      roundRectPath(ctx, bx0 + i * (bw + bgap), metaY - bh * 0.5, bw, bh, bw * 0.5);
      ctx.fill();
    }
  }

  ctx.restore();
}
