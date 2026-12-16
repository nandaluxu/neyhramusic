/* Reusable stateless effect: progressive typewriter text reveal with blinking caret */
import { clamp } from '../core/easing.js';
import { roundRectPath } from '../core/draw.js';

export function wrapPlainLines(ctx, text, maxW, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const test = cur ? `${cur} ${words[i]}` : words[i];
    if (cur && ctx.measureText(test).width > maxW) {
      lines.push(cur);
      if (lines.length >= maxLines) return lines;
      cur = words[i];
    } else {
      cur = test;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

export function drawTypewriter(ctx, fullText, {
  x, y, maxW,
  fontStr,
  fontSize = 24,
  lineH = 34,
  maxLines = 2,
  color = '#ffffff',
  caretColor = '#ffffff',
  progress = 1, // 0..1 fraction of characters revealed
  elapsedSec = 0,
  showCaret = true,
  placeholder = '',
  placeholderColor = 'rgba(255,255,255,0.35)',
  alpha = 1
}) {
  if (alpha <= 0.004) return { lines: [], caretX: x, caretY: y };
  const str = String(fullText || '').trim();
  const chars = Array.from(str);
  const count = Math.round(chars.length * clamp(progress, 0, 1));
  const visible = chars.slice(0, count).join('');

  const baseAlpha = ctx.globalAlpha * alpha;
  ctx.save();
  ctx.globalAlpha = baseAlpha;
  ctx.font = fontStr;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  let caretX = x;
  let caretY = y;
  let lines = [];

  if (!visible && placeholder) {
    ctx.fillStyle = placeholderColor;
    ctx.fillText(placeholder, x, y);
  } else {
    lines = wrapPlainLines(ctx, visible, maxW, maxLines);
    ctx.fillStyle = color;
    for (let i = 0; i < lines.length; i++) {
      const ly = y + i * lineH;
      ctx.fillText(lines[i], x, ly);
      if (i === lines.length - 1) {
        caretX = x + ctx.measureText(lines[i]).width + 3;
        caretY = ly;
      }
    }
  }

  if (showCaret) {
    // Keep caret solid while actively typing, gently blink once finished
    const blink = progress < 0.99 ? 1 : (0.5 + 0.5 * Math.cos(elapsedSec * 7.2));
    if (blink > 0.25) {
      const cw = Math.max(2, Math.round(fontSize * 0.095));
      const ch = Math.round(fontSize * 1.08);
      ctx.globalAlpha = baseAlpha * (progress < 0.99 ? 0.95 : clamp(blink * 1.3, 0, 0.95));
      ctx.fillStyle = caretColor;
      roundRectPath(ctx, Math.min(x + maxW + 2, caretX), caretY - ch * 0.5, cw, ch, cw * 0.5);
      ctx.fill();
    }
  }

  ctx.restore();
  return { lines, caretX, caretY };
}

// Build canonical text from buildLyricRows tokens and compute vocal-synced typing progress (0..1)
export function evalTypewriterProgress(layout, absSec, startSec = 0, endSec = 2, splitSyllables = false) {
  const tokens = Array.isArray(layout?.tokens) ? layout.tokens : [];
  if (!tokens.length) {
    const dur = Math.max(0.35, (endSec - startSec) * 0.78);
    return { text: '', progress: clamp((absSec - startSec) / dur, 0, 1) };
  }
  let text = '';
  let revealedChars = 0;
  let totalChars = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const sep = i > 0 && !tok.joinPrev ? ' ' : '';
    const piece = String(tok.text || '');
    const ws = Number.isFinite(tok.startSec) ? tok.startSec : startSec;
    const we = Math.max(Number.isFinite(tok.endSec) ? tok.endSec : ws + 0.14, ws + 0.06);
    const sepLen = sep.length;
    const pieceLen = Array.from(piece).length;
    text += sep + piece;
    totalChars += sepLen + pieceLen;

    if (absSec >= we) {
      revealedChars += sepLen + pieceLen;
    } else if (absSec > ws - 0.03) {
      const u = clamp((absSec - ws) / Math.max(0.05, we - ws), 0, 1);
      const shaped = splitSyllables ? clamp(u * 1.35, 0, 1) : u;
      revealedChars += sepLen + pieceLen * shaped;
    }
  }
  return { text, progress: totalChars > 0 ? clamp(revealedChars / totalChars, 0, 1) : 1 };
}
