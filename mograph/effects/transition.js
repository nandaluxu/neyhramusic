/* Matched-velocity midpoint scene-to-scene transitions (zero filter/shadowBlur on main ctx) */
import { clamp, EASE_AM_IN_OUT } from '../core/easing.js';

// Intelligently pair a transition with the scene-to-scene change so cuts feel intentional & cohesive
const PAIR_MAP = {
  'ui_player_card>ui_toast_stack': 'slide-up',
  'ui_toast_stack>ui_search_prompt': 'zoom-push',
  'ui_search_prompt>ui_player_card': 'zoom-pull',
  'ui_player_card>ui_search_prompt': 'zoom-push',
  'ui_toast_stack>ui_player_card': 'cross-card',
  'ui_search_prompt>ui_toast_stack': 'slide-left'
};
const FALLBACK_CYCLE = ['slide-up', 'slide-left', 'zoom-push', 'cross-card', 'zoom-pull'];

export function pickMatchedTransition(fromId, toId, index = 0, override = 'auto') {
  if (override && override !== 'auto') return override;
  const key = `${fromId}>${toId}`;
  if (PAIR_MAP[key]) return PAIR_MAP[key];
  return FALLBACK_CYCLE[Math.abs(index) % FALLBACK_CYCLE.length];
}

// Composite outgoing buffer A and incoming buffer B using a single shared ease-in-out curve
// whose peak velocity lands right at u = 0.5 (the visual midpoint of the cut).
export function compositeTransition(ctx, bufA, bufB, { W, H, u = 0.5, kind = 'slide-up' }) {
  const k = clamp(u, 0, 1);
  const e = EASE_AM_IN_OUT(k);
  const halfX = W * 0.5;
  const halfY = H * 0.5;

  // Smooth overlap around midpoint (zero black flash between scenes)
  const outAlpha = k < 0.18 ? 1 : clamp(1 - (k - 0.18) / 0.58, 0, 1);
  const inAlpha = k < 0.24 ? 0 : clamp((k - 0.24) / 0.56, 0, 1);

  const drawBuf = (buf, { tx = 0, ty = 0, scale = 1, rot = 0, alpha = 1 }) => {
    if (!buf || alpha <= 0.004 || scale <= 0.01) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(halfX + tx, halfY + ty);
    if (Math.abs(rot) > 1e-5) ctx.rotate(rot);
    if (Math.abs(scale - 1) > 1e-5) ctx.scale(scale, scale);
    ctx.drawImage(buf, -halfX, -halfY, W, H);
    ctx.restore();
  };

  if (kind === 'slide-left') {
    const span = W * 0.42;
    drawBuf(bufA, { tx: -e * span, scale: 1 - e * 0.07, rot: -e * 0.018, alpha: outAlpha });
    drawBuf(bufB, { tx: (1 - e) * span, scale: 0.93 + e * 0.07, rot: (1 - e) * 0.018, alpha: inAlpha });
    return;
  }

  if (kind === 'zoom-push') {
    drawBuf(bufA, { scale: 1 + e * 0.26, ty: -e * H * 0.03, alpha: Math.pow(outAlpha, 1.15) });
    drawBuf(bufB, { scale: 0.84 + e * 0.16, ty: (1 - e) * H * 0.03, alpha: Math.pow(inAlpha, 0.9) });
    return;
  }

  if (kind === 'zoom-pull') {
    drawBuf(bufA, { scale: 1 - e * 0.20, ty: e * H * 0.025, alpha: Math.pow(outAlpha, 1.1) });
    drawBuf(bufB, { scale: 1.18 - e * 0.18, ty: -(1 - e) * H * 0.025, alpha: Math.pow(inAlpha, 0.9) });
    return;
  }

  if (kind === 'cross-card') {
    drawBuf(bufA, { ty: -e * H * 0.09, scale: 1 - e * 0.11, rot: -e * 0.036, alpha: outAlpha });
    drawBuf(bufB, { ty: (1 - e) * H * 0.14, scale: 1.05 - e * 0.05, rot: (1 - e) * 0.036, alpha: inAlpha });
    return;
  }

  // Default: 'slide-up' — continuous upward push with subtle depth scale
  const span = H * 0.34;
  drawBuf(bufA, { ty: -e * span, scale: 1 - e * 0.06, rot: -e * 0.014, alpha: outAlpha });
  drawBuf(bufB, { ty: (1 - e) * span, scale: 0.94 + e * 0.06, rot: (1 - e) * 0.014, alpha: inAlpha });
}
