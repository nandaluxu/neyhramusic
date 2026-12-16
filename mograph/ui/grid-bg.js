import { FONT_MONO, roundRectPath, truncateText } from '../core/draw.js';
import { hexToRgba } from '../core/color.js';
import { clamp } from '../core/easing.js';

/* Pre-baked subtle dot grid & Swiss crosshair chrome for UI/UX mograph backgrounds */

export function createGridBg({ th, isLight = false, step = 40 } = {}) {
  const tile = document.createElement('canvas');
  tile.width = Math.max(12, Math.round(step));
  tile.height = Math.max(12, Math.round(step));
  const g = tile.getContext('2d');
  g.fillStyle = th?.text || '#ffffff';
  g.globalAlpha = isLight ? 0.08 : 0.055;
  g.beginPath();
  g.arc(tile.width * 0.5, tile.height * 0.5, 1.35, 0, Math.PI * 2);
  g.fill();

  let pattern = null;

  function draw(ctx, W, H, { offsetX = 0, offsetY = 0, alpha = 1 } = {}) {
    if (!pattern) pattern = ctx.createPattern(tile, 'repeat');
    if (!pattern || alpha <= 0.004) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const ox = ((offsetX % tile.width) + tile.width) % tile.width;
    const oy = ((offsetY % tile.height) + tile.height) % tile.height;
    ctx.translate(ox - tile.width, oy - tile.height);
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W + tile.width * 2, H + tile.height * 2);
    ctx.restore();
  }

  function dispose() {
    tile.width = 0;
    pattern = null;
  }

  return { draw, dispose };
}

export function drawCornerCrosshairs(ctx, x, y, w, h, color, size = 8, alpha = 0.24) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.2;
  const pts = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
  for (const [px, py] of pts) {
    ctx.beginPath();
    ctx.moveTo(px - size, py);
    ctx.lineTo(px + size, py);
    ctx.moveTo(px, py - size);
    ctx.lineTo(px, py + size);
    ctx.stroke();
  }
  ctx.restore();
}

// Minimal persistent top/bottom Swiss hairline chrome shared across standalone & UI Mix scenes
export function drawSceneHud(ctx, {
  W, H, th,
  isLight = false,
  brandIcon = null,
  trackLabel = '',
  prog = 0,
  activeIdx = 0,
  total = 1,
  tag = '',
  scale = 1,
  alpha = 1
}) {
  if (alpha <= 0.004) return;
  const padX = Math.round(34 * scale);
  const topY = Math.round(32 * scale);
  const botY = H - Math.round(32 * scale);
  const textCol = th?.text || '#ffffff';
  const accent = th?.accent || '#ffffff';
  const fontSz = Math.max(9, Math.round(11 * scale));
  const pad2 = (n) => String(Math.max(1, n)).padStart(2, '0');
  const baseAlpha = ctx.globalAlpha * alpha;

  ctx.save();
  ctx.globalAlpha = baseAlpha;
  ctx.font = `700 ${fontSz}px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';

  // Top-left brand mark
  let bx = padX;
  const iconSz = Math.round(16 * scale);
  if (brandIcon && brandIcon.width > 0 && brandIcon.height > 0) {
    ctx.save();
    roundRectPath(ctx, bx, topY - iconSz * 0.5, iconSz, iconSz, Math.round(4 * scale));
    ctx.clip();
    ctx.drawImage(brandIcon, bx, topY - iconSz * 0.5, iconSz, iconSz);
    ctx.restore();
    bx += iconSz + Math.round(8 * scale);
  }
  ctx.fillStyle = hexToRgba(textCol, 0.72);
  ctx.textAlign = 'left';
  ctx.fillText('NeyhraMusic', bx, topY + 0.5);

  // Top-right counter + optional short tag
  const counter = `${pad2(activeIdx + 1)} / ${pad2(total)}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = hexToRgba(textCol, 0.56);
  ctx.fillText(counter, W - padX, topY + 0.5);

  if (tag) {
    const cw = ctx.measureText(counter).width;
    const tagPadX = Math.round(9 * scale);
    const tagH = Math.round(20 * scale);
    const tw = Math.ceil(ctx.measureText(tag).width + tagPadX * 2);
    const tx = W - padX - cw - Math.round(12 * scale) - tw;
    const ty = topY - tagH * 0.5;
    roundRectPath(ctx, tx, ty, tw, tagH, tagH * 0.5);
    ctx.fillStyle = isLight ? 'rgba(22,21,19,0.07)' : 'rgba(255,255,255,0.09)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = isLight ? 'rgba(22,21,19,0.14)' : 'rgba(255,255,255,0.14)';
    ctx.stroke();
    ctx.fillStyle = hexToRgba(textCol, 0.78);
    ctx.textAlign = 'center';
    ctx.fillText(tag, tx + tw * 0.5, topY + 0.5);
  }

  // Bottom hairline progress bar + muted track metadata
  const barW = W - padX * 2;
  const barH = Math.max(2, Math.round(2.5 * scale));
  const barY = botY - Math.round(14 * scale);
  roundRectPath(ctx, padX, barY, barW, barH, barH * 0.5);
  ctx.fillStyle = isLight ? 'rgba(22,21,19,0.10)' : 'rgba(255,255,255,0.12)';
  ctx.fill();
  const fillW = Math.max(barH, barW * clamp(prog, 0, 1));
  roundRectPath(ctx, padX, barY, fillW, barH, barH * 0.5);
  ctx.fillStyle = hexToRgba(accent, 0.88);
  ctx.fill();

  if (trackLabel) {
    ctx.font = `600 ${Math.max(9, Math.round(10.5 * scale))}px ${FONT_MONO}`;
    ctx.fillStyle = hexToRgba(textCol, 0.48);
    ctx.textAlign = 'left';
    ctx.fillText(truncateText(ctx, trackLabel, barW), padX, botY + Math.round(2 * scale));
  }

  ctx.restore();
}
