/* Shared phone status bar + floating audio capsule (Dynamic Island style),
   bubble/asymmetric-rect paths, and offscreen-baked glow cache (0 main-ctx shadowBlur) */
import { clamp, lerp } from '../core/easing.js';
import { mixHex, hexToRgba } from '../core/color.js';
import { FONT_BODY, createScale, roundRectPath, drawCoverArt } from '../core/draw.js';

export function roundRectRadiiPath(ctx, x, y, w, h, rTL, rTR, rBR, rBL) {
  const maxR = Math.max(0, Math.min(w * 0.5, h * 0.5));
  const tl = clamp(rTL, 0, maxR);
  const tr = clamp(rTR, 0, maxR);
  const br = clamp(rBR, 0, maxR);
  const bl = clamp(rBL, 0, maxR);
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

// iOS-style message bubble with crisp subtle bottom-left or bottom-right corner tail
export function drawChatBubblePath(ctx, x, y, w, h, r, side = 'left', withTail = true) {
  const rad = clamp(r, 4, Math.min(w * 0.5, h * 0.5));
  if (!withTail) {
    roundRectPath(ctx, x, y, w, h, rad);
    return;
  }
  const tailOut = Math.min(rad * 0.42, 8);
  const tailIn = Math.min(rad * 0.48, 10);
  const tailH = Math.min(rad * 0.55, 11);
  ctx.beginPath();
  if (side === 'right') {
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - tailH);
    ctx.quadraticCurveTo(x + w, y + h - tailH * 0.15, x + w + tailOut, y + h);
    ctx.quadraticCurveTo(x + w - tailIn * 0.45, y + h + 0.5, x + w - tailIn, y + h - tailH * 0.25);
    ctx.quadraticCurveTo(x + w - tailIn - 4, y + h, x + w - Math.max(rad, tailIn + 6), y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + Math.max(rad, tailIn + 6), y + h);
    ctx.quadraticCurveTo(x + tailIn + 4, y + h, x + tailIn, y + h - tailH * 0.25);
    ctx.quadraticCurveTo(x + tailIn * 0.45, y + h + 0.5, x - tailOut, y + h);
    ctx.quadraticCurveTo(x, y + h - tailH * 0.15, x, y + h - tailH);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
  }
  ctx.closePath();
}

// Draw a soft cover-cropped rectangular image inside a clipped rounded rect (or plain rect)
export function drawCoverRect(ctx, img, x, y, w, h, radius = 0, fallbackBg = '#24252a') {
  if (w <= 1 || h <= 1) return;
  ctx.save();
  if (radius > 0) {
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  }
  if (img && img.width > 0 && img.height > 0) {
    const sc = Math.max(w / img.width, h / img.height);
    const dw = img.width * sc;
    const dh = img.height * sc;
    ctx.drawImage(img, x + (w - dw) * 0.5, y + (h - dh) * 0.5, dw, dh);
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, fallbackBg);
    g.addColorStop(1, '#101114');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    const orb = ctx.createRadialGradient(x + w * 0.35, y + h * 0.32, 4, x + w * 0.35, y + h * 0.32, Math.max(w, h) * 0.72);
    orb.addColorStop(0, 'rgba(255,255,255,0.12)');
    orb.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = orb;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

// Lightweight offscreen cache for pre-baked Gaussian glows & soft shadows (zero main-ctx shadowBlur)
export function createGlowCache() {
  const map = new Map();

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil(w));
    c.height = Math.max(2, Math.ceil(h));
    return c;
  }

  function getRectGlow(key, w, h, radius, color, blur = 28, offsetY = 0, ds = 0.36) {
    const hit = map.get(key);
    if (hit) return hit;
    const pad = Math.ceil(blur * 1.9 + Math.abs(offsetY) + 4);
    const lw = Math.max(2, w) + pad * 2;
    const lh = Math.max(2, h) + pad * 2;
    const c = makeCanvas(lw * ds, lh * ds);
    const g = c.getContext('2d');
    g.scale(ds, ds);
    g.shadowColor = color;
    g.shadowBlur = blur;
    g.shadowOffsetX = 0;
    g.shadowOffsetY = offsetY;
    g.fillStyle = color;
    roundRectPath(g, pad, pad, Math.max(2, w), Math.max(2, h), radius);
    g.fill();
    g.shadowBlur = 0;
    const sp = { canvas: c, pad, lw, lh };
    map.set(key, sp);
    return sp;
  }

  function getCircleGlow(key, diameter, color, blur = 32, offsetY = 0, ds = 0.36) {
    return getRectGlow(key, diameter, diameter, diameter * 0.5, color, blur, offsetY, ds);
  }

  function getTextGlow(key, text, fontStr, fontSize, width, glowColor, blur = 18) {
    const hit = map.get(key);
    if (hit) return hit;
    const ds = 0.42;
    const pad = Math.ceil(blur * 1.6 + fontSize * 0.28);
    const lw = Math.max(8, width) + pad * 2;
    const lh = Math.max(8, fontSize * 1.32) + pad * 2;
    const c = makeCanvas(lw * ds, lh * ds);
    const g = c.getContext('2d');
    g.scale(ds, ds);
    g.font = fontStr;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.shadowColor = glowColor;
    g.shadowBlur = blur;
    g.fillStyle = glowColor;
    g.fillText(String(text || ''), pad, lh * 0.5);
    g.shadowBlur = 0;
    const sp = { canvas: c, pad, lw, lh };
    map.set(key, sp);
    return sp;
  }

  function getCustom(key, builder) {
    const hit = map.get(key);
    if (hit) return hit;
    const sp = builder(makeCanvas);
    if (sp) map.set(key, sp);
    return sp;
  }

  function drawGlow(ctx, sp, x, y, alpha = 1) {
    if (!sp?.canvas || alpha <= 0.004) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.drawImage(sp.canvas, x - sp.pad, y - sp.pad, sp.lw, sp.lh);
    ctx.restore();
  }

  function dispose() {
    for (const sp of map.values()) {
      if (sp?.canvas) sp.canvas.width = 0;
    }
    map.clear();
  }

  return { getRectGlow, getCircleGlow, getTextGlow, getCustom, drawGlow, dispose, size: () => map.size };
}

// Persistent top status bar + floating audio capsule (Dynamic Island aesthetic)
export function drawStatusIsland(ctx, {
  W, H,
  coverImg = null,
  bass = 0,
  freqBins = null,
  elapsedSec = 0,
  lightMix = 0,        // 0 = dark background (white icons), 1 = light background (dark icons)
  idle = false,        // true = static muted dots instead of active equalizer bars (outro)
  clockText = '9:41',
  barColor = '#f4b592',
  showClockIcons = true,
  alpha = 1
}) {
  if (alpha <= 0.004 || W < 160 || H < 120) return;
  const s = createScale(W, H);
  const lm = clamp(lightMix, 0, 1);
  const fg = mixHex('#f5f5f7', '#111114', lm, 0.94);
  const fgDim = mixHex('#f5f5f7', '#111114', lm, 0.36);

  const topY = Math.round(s(26));
  const pillW = Math.round(s(148));
  const pillH = Math.round(s(32));
  const pillX = Math.round((W - pillW) * 0.5);
  const pillY = Math.round(topY - pillH * 0.5);
  const padX = Math.round(s(34));

  const baseAlpha = ctx.globalAlpha * alpha;
  ctx.save();
  ctx.globalAlpha = baseAlpha;

  if (showClockIcons) {
    // Clock (left)
    const clockSz = Math.max(10, Math.round(s(14.5)));
    ctx.font = `700 ${clockSz}px ${FONT_BODY}`;
    ctx.fillStyle = fg;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(clockText, padX, topY + 0.5);

    // Battery (rightmost)
    const batW = Math.round(s(23));
    const batH = Math.round(s(11.5));
    const batX = W - padX - batW - Math.round(s(2.5));
    const batY = topY - batH * 0.5;
    roundRectPath(ctx, batX, batY, batW, batH, Math.round(s(3.2)));
    ctx.lineWidth = Math.max(1, s(1.3));
    ctx.strokeStyle = fgDim;
    ctx.stroke();
    const fillPad = Math.max(1.5, s(2));
    roundRectPath(ctx, batX + fillPad, batY + fillPad, (batW - fillPad * 2) * 0.78, batH - fillPad * 2, Math.round(s(1.6)));
    ctx.fillStyle = fg;
    ctx.fill();
    // Battery nub
    const nubH = Math.round(s(4.2));
    roundRectPath(ctx, batX + batW + Math.max(1, s(1.4)), topY - nubH * 0.5, Math.max(1.5, s(2)), nubH, 1);
    ctx.fillStyle = fgDim;
    ctx.fill();

    // Wi-Fi arcs
    const wifiCx = batX - Math.round(s(14));
    const wifiCy = topY + Math.round(s(4.2));
    ctx.strokeStyle = fg;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const r = s(3.0 + i * 2.8);
      ctx.lineWidth = Math.max(1.1, s(1.45));
      ctx.beginPath();
      ctx.arc(wifiCx, wifiCy, r, -Math.PI * 0.78, -Math.PI * 0.22);
      ctx.stroke();
    }
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(wifiCx, wifiCy, Math.max(1, s(1.3)), 0, Math.PI * 2);
    ctx.fill();

    // Cellular 4 bars
    const sigRight = wifiCx - Math.round(s(13));
    const bw = Math.max(1.8, s(2.6));
    const bgap = Math.max(1.4, s(1.9));
    for (let i = 0; i < 4; i++) {
      const bh = s(4.2 + i * 2.1);
      const bx = sigRight - (4 - i) * (bw + bgap);
      roundRectPath(ctx, bx, topY + s(5.2) - bh, bw, bh, bw * 0.4);
      ctx.fillStyle = i < 3 ? fg : fgDim;
      ctx.fill();
    }
  }

  // Center black audio capsule
  roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH * 0.5);
  ctx.fillStyle = '#050507';
  ctx.fill();
  ctx.lineWidth = Math.max(0.8, s(0.9));
  ctx.strokeStyle = lm > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.09)';
  ctx.stroke();

  // Mini circular cover inside left of capsule
  const covSz = Math.round(pillH * 0.64);
  const covX = pillX + Math.round((pillH - covSz) * 0.5 + s(1));
  const covY = pillY + Math.round((pillH - covSz) * 0.5);
  ctx.save();
  ctx.globalAlpha = baseAlpha * (idle ? 0.55 : 0.98);
  drawCoverArt(ctx, coverImg, covX, covY, covSz, covSz * 0.5, 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0.5)');
  ctx.restore();

  // Right side inside capsule: 6 equalizer bars (or 6 tiny dots when idle)
  const barCount = 6;
  const ebW = Math.max(1.6, s(2.2));
  const ebGap = Math.max(1.6, s(2.2));
  const totalEw = barCount * ebW + (barCount - 1) * ebGap;
  const ebX0 = pillX + pillW - Math.round(s(12)) - totalEw;
  const maxEh = Math.round(pillH * 0.44);
  const warmCols = [barColor, '#e9968c', '#c8b4f8', '#f6c8a4', '#9ec5ff', '#f3a4a0'];

  for (let i = 0; i < barCount; i++) {
    const bx = ebX0 + i * (ebW + ebGap);
    if (idle) {
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.beginPath();
      ctx.arc(bx + ebW * 0.5, topY, Math.max(1, s(1.1)), 0, Math.PI * 2);
      ctx.fill();
    } else {
      const bin = freqBins ? (freqBins[3 + i * 6] || 0) / 255 : 0;
      const wave = 0.34 + 0.30 * Math.sin(elapsedSec * (5.6 + i * 0.55) + i * 1.15);
      const env = Math.sin(((i + 0.5) / barCount) * Math.PI);
      const v = clamp((bin > 0.02 ? bin * 0.72 + bass * 0.42 : wave + bass * 0.5) * (0.55 + 0.45 * env), 0.22, 1);
      const bh = Math.max(ebW, v * maxEh);
      ctx.fillStyle = warmCols[i % warmCols.length];
      ctx.globalAlpha = baseAlpha * (0.72 + 0.28 * v);
      roundRectPath(ctx, bx, topY - bh * 0.5, ebW, bh, ebW * 0.5);
      ctx.fill();
    }
  }

  ctx.restore();
}

// Compute linear reveal progress (0..1) of a line's words/syllables with smooth timing
export function evalLineWordProgress(layout, absSec, startSec, endSec, splitSyllables = false) {
  const tokens = Array.isArray(layout?.tokens) ? layout.tokens : [];
  if (!tokens.length) {
    return clamp((absSec - startSec) / Math.max(0.25, (endSec - startSec) * 0.85), 0, 1);
  }
  const n = tokens.length;
  let done = 0;
  for (let i = 0; i < n; i++) {
    const tk = tokens[i];
    const ws = Number.isFinite(tk.startSec) ? tk.startSec : lerp(startSec, endSec, i / n);
    const we = Math.max(Number.isFinite(tk.endSec) ? tk.endSec : ws + 0.12, ws + 0.06);
    if (absSec >= we) done += 1;
    else if (absSec > ws - 0.02) {
      const u = clamp((absSec - ws) / Math.max(0.05, we - ws), 0, 1);
      done += splitSyllables ? clamp(u * 1.3, 0, 1) : u;
    }
  }
  return clamp(done / n, 0, 1);
}

// Measure current active line index inside a timing array
export function findActiveLineIndex(timings, absSec) {
  let idx = 0;
  for (let i = 0; i < timings.length; i++) {
    if (absSec >= timings[i].startSec - 0.02) idx = i;
  }
  return idx;
}

export function normalizeLines(rawLines, fallbackText = 'NeyhraMusic') {
  const arr = (Array.isArray(rawLines) ? rawLines : [])
    .map((l) => (typeof l === 'string' ? { text: l } : (l || {})))
    .filter((l) => String(l?.text || '').trim().length > 0);
  return arr.length ? arr : [{ text: String(fallbackText || 'NeyhraMusic').trim() }];
}

export function drawBgAura(ctx, W, H, cxFrac, cyFrac, radius, colorHex, alpha) {
  if (alpha <= 0.002 || radius <= 2) return;
  const cx = W * cxFrac;
  const cy = H * cyFrac;
  const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
  g.addColorStop(0, hexToRgba(colorHex, alpha));
  g.addColorStop(1, hexToRgba(colorHex, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
