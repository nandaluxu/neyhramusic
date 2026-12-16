/* Reusable stateless effect: focus-pull blend using pre-baked blur & sharp sprites */
import { clamp, EASE_OUT } from '../core/easing.js';

export function drawTextBlurFocus(ctx, sprite, {
  x, y,
  p = 1,       // 0 = blurred & soft, 1 = crisp sharp
  alpha = 1,
  scaleFrom = 1.06
}) {
  const raw = clamp(p, 0, 1);
  if (raw <= 0.002 || alpha <= 0.004 || !sprite?.fill) return;
  const e = EASE_OUT(raw);
  const sc = scaleFrom + (1 - scaleFrom) * e;
  const blurAmt = (1 - e) * (1 - e);

  ctx.save();
  ctx.translate(x, y);
  if (Math.abs(sc - 1) > 1e-4) ctx.scale(sc, sc);
  if (sprite.blur && blurAmt > 0.008) {
    ctx.globalAlpha *= alpha * blurAmt * 0.85 * Math.min(1, raw * 2);
    ctx.drawImage(sprite.blur, -sprite.blw * 0.5, -sprite.blh * 0.5, sprite.blw, sprite.blh);
  }
  ctx.globalAlpha = alpha * e;
  ctx.drawImage(sprite.fill, -sprite.lw * 0.5, -sprite.lh * 0.5, sprite.lw, sprite.lh);
  ctx.restore();
}
