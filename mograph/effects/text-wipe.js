/* Reusable stateless effect: word/syllable-synced gradient wipe with seamless joinPrev & optional reveal */
import { clamp, EASE_UI_SNAPPY } from '../core/easing.js';
import { hexToRgba, mixHex } from '../core/color.js';
import { roundRectPath } from '../core/draw.js';
import { evalWordSyllableProgress } from '../core/lyrics.js';

export function drawSyncedLyricRows(ctx, layout, {
  x, y,
  align = 'left', // 'left' | 'center'
  absSec = 0,
  spriteCache = null,
  cachePrefix = 'w',
  th,
  isLight = false,
  revealMode = 'dim', // 'dim' (upcoming visible & dimmed) | 'pop' (appears per word/syllable)
  splitSyllables = false,
  withBlur = false,
  showUnderline = false,
  staticHeroIdx = -1, // >= 0 renders static snapshot with heroIdx highlighted
  alpha = 1
}) {
  if (!layout || !layout.rows?.length || alpha <= 0.004) return;
  const accent = th?.accent || '#ffffff';
  const textCol = th?.text || '#ffffff';
  const dimUpcoming = isLight ? 0.24 : 0.28;
  const dimActiveStr = hexToRgba(textCol, dimUpcoming);
  const enterDur = splitSyllables ? 0.22 : 0.28;

  const baseAlpha = ctx.globalAlpha * alpha;
  ctx.save();
  ctx.globalAlpha = baseAlpha;

  for (let ri = 0; ri < layout.rows.length; ri++) {
    const row = layout.rows[ri];
    const rowW = layout.rowWidths ? layout.rowWidths[ri] : layout.widest;
    const cy = y + ri * layout.lineH + layout.lineH * 0.5;
    let cx = align === 'center' ? x - rowW * 0.5 : x;

    for (let ci = 0; ci < row.length; ci++) {
      const tok = row[ci];
      if (ci > 0 && !tok.joinPrev) cx += layout.gap;
      const tx = cx;
      cx += tok.w;

      // Static PNG snapshot branch
      if (staticHeroIdx >= 0) {
        const isHero = tok.index === staticHeroIdx;
        const isPast = tok.index < staticHeroIdx;
        ctx.save();
        ctx.font = tok.fontStr || layout.fontStr;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isHero ? accent : textCol;
        ctx.globalAlpha = baseAlpha * (isHero ? 1 : (isPast ? 0.86 : dimUpcoming));
        ctx.fillText(tok.text, tx, cy);
        if (isHero && showUnderline) {
          ctx.fillStyle = accent;
          ctx.globalAlpha = baseAlpha * 0.85;
          roundRectPath(ctx, tx, cy + layout.fontSize * 0.52, tok.w, Math.max(2.5, layout.fontSize * 0.08), 2);
          ctx.fill();
        }
        ctx.restore();
        continue;
      }

      const ws = Number.isFinite(tok.startSec) ? tok.startSec : 0;
      const we = Math.max(Number.isFinite(tok.endSec) ? tok.endSec : ws + 0.12, ws + 0.08);
      const isUpcoming = absSec < ws - 0.03;
      const isDone = absSec >= we;
      const isActive = !isUpcoming && !isDone;
      const wp = isUpcoming ? 0 : (isDone ? 1 : evalWordSyllableProgress(tok, absSec));

      let p = 1;
      if (revealMode === 'pop') {
        p = EASE_UI_SNAPPY(clamp((absSec - (ws - 0.03)) / enterDur, 0, 1));
        if (p <= 0.002) continue;
      }

      const lift = revealMode === 'pop' ? (1 - p) * (tok.joinPrev ? 10 : 16) : 0;
      const sc = revealMode === 'pop' ? (0.92 + 0.08 * p) : 1;

      if (spriteCache) {
        const sp = spriteCache.getTextSprite(
          `${cachePrefix}_${tok.index}_${tok.text}`,
          tok.text,
          tok.fontStr || layout.fontStr,
          tok.fontSize || layout.fontSize,
          tok.w,
          textCol,
          { withBlur }
        );
        ctx.save();
        ctx.translate(tx + tok.w * 0.5, cy + lift);
        if (Math.abs(sc - 1) > 1e-4) ctx.scale(sc, sc);

        if (withBlur && sp.blur && p < 0.96) {
          ctx.globalAlpha = baseAlpha * (1 - p) * (1 - p) * 0.65 * p;
          ctx.drawImage(sp.blur, -sp.blw * 0.5, -sp.blh * 0.5, sp.blw, sp.blh);
        }

        if (isActive) {
          const inkW = tok.w * sp.s;
          const g0 = sp.padX - inkW * 0.02;
          const g1 = sp.padX + inkW * 1.02;
          const grad = spriteCache.tintCtx.createLinearGradient(g0, 0, g1, 0);
          const s0 = Math.max(0, wp - 0.12);
          const s1 = Math.min(1, wp + 0.12);
          grad.addColorStop(0, accent);
          if (s0 > 0) grad.addColorStop(s0, accent);
          if (s1 < 1) grad.addColorStop(s1, dimActiveStr);
          grad.addColorStop(1, dimActiveStr);
          const tinted = spriteCache.tint(sp, grad);
          ctx.globalAlpha = baseAlpha * p;
          ctx.drawImage(tinted, 0, 0, sp.sw, sp.sh, -sp.lw * 0.5, -sp.lh * 0.5, sp.lw, sp.lh);
          if (showUnderline) {
            ctx.fillStyle = accent;
            ctx.globalAlpha = baseAlpha * 0.85 * p;
            roundRectPath(ctx, -tok.w * 0.5, layout.fontSize * 0.52, Math.max(3, tok.w * wp), Math.max(2, layout.fontSize * 0.075), 1.5);
            ctx.fill();
          }
        } else if (isUpcoming) {
          ctx.globalAlpha = baseAlpha * dimUpcoming * p;
          ctx.drawImage(sp.fill, -sp.lw * 0.5, -sp.lh * 0.5, sp.lw, sp.lh);
        } else {
          const settleT = clamp((absSec - we) / 0.28, 0, 1);
          const restA = isLight ? 0.86 : 0.88;
          ctx.globalAlpha = baseAlpha * (1 + (restA - 1) * settleT) * p;
          if (settleT < 0.99 && accent !== textCol) {
            const tinted = spriteCache.tint(sp, mixHex(accent, textCol, settleT));
            ctx.drawImage(tinted, 0, 0, sp.sw, sp.sh, -sp.lw * 0.5, -sp.lh * 0.5, sp.lw, sp.lh);
          } else {
            ctx.drawImage(sp.fill, -sp.lw * 0.5, -sp.lh * 0.5, sp.lw, sp.lh);
          }
        }
        ctx.restore();
      } else {
        ctx.save();
        ctx.font = tok.fontStr || layout.fontStr;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isActive ? accent : textCol;
        ctx.globalAlpha = baseAlpha * (isUpcoming ? dimUpcoming : 0.95) * p;
        ctx.fillText(tok.text, tx, cy + lift);
        ctx.restore();
      }
    }
  }

  ctx.restore();
}
