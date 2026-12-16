/* Matched-velocity midpoint scene-to-scene transitions (zero filter/shadowBlur on main ctx) */
import { clamp, lerp, EASE_AM_IN_OUT } from '../core/easing.js';
import { FONT_BODY, createScale, roundRectPath } from '../core/draw.js';

// Intelligently pair a transition with the scene-to-scene change so cuts feel intentional & cohesive
const PAIR_MAP = {
  'ui_player_card>ui_toast_stack': 'slide-up',
  'ui_toast_stack>ui_search_prompt': 'zoom-push',
  'ui_search_prompt>ui_player_card': 'zoom-pull',
  'ui_player_card>ui_search_prompt': 'zoom-push',
  'ui_toast_stack>ui_player_card': 'cross-card',
  'ui_search_prompt>ui_toast_stack': 'slide-left',
  'ui_chat>ui_thread_card': 'card-drop',
  'ui_thread_card>ui_thought_note': 'whip-left',
  'ui_thought_note>ui_ai_reply': 'drop-dark',
  'ui_ai_reply>ui_lyric_player': 'app-switcher',
  'ui_lyric_player>ui_paper_split': 'push-up',
  'ui_paper_split>ui_outro_minimal': 'cut'
};
const FALLBACK_CYCLE = ['slide-up', 'slide-left', 'zoom-push', 'cross-card', 'zoom-pull'];

export function pickMatchedTransition(fromId, toId, index = 0, override = 'auto') {
  if (override && override !== 'auto') return override;
  const key = `${fromId}>${toId}`;
  if (PAIR_MAP[key]) return PAIR_MAP[key];
  return FALLBACK_CYCLE[Math.abs(index) % FALLBACK_CYCLE.length];
}

// Shared purple-indigo-blue gradient backdrop for the app-switcher carousel (and UI Story static preview)
export function drawAppSwitcherBackdrop(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0.0, '#2a246e');
  g.addColorStop(0.36, '#5042d4');
  g.addColorStop(0.72, '#6f66f5');
  g.addColorStop(1.0, '#9d5cf5');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const b1 = ctx.createRadialGradient(W * 0.82, H * 0.18, 4, W * 0.82, H * 0.18, Math.max(W, H) * 0.62);
  b1.addColorStop(0, 'rgba(216,148,255,0.42)');
  b1.addColorStop(1, 'rgba(216,148,255,0)');
  ctx.fillStyle = b1;
  ctx.fillRect(0, 0, W, H);

  const b2 = ctx.createRadialGradient(W * 0.14, H * 0.86, 4, W * 0.14, H * 0.86, Math.max(W, H) * 0.56);
  b2.addColorStop(0, 'rgba(56,189,248,0.28)');
  b2.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = b2;
  ctx.fillRect(0, 0, W, H);
}

// Draw a clipped rounded card buffer with soft multi-layer offset silhouette shadow (0 main-ctx shadowBlur)
export function drawRoundedCard(ctx, buf, {
  cx, cy, W, H,
  scale = 1,
  rot = 0,
  radius = 0,
  alpha = 1,
  shadowAlpha = 0,
  label = '',
  accent = '#6366f1',
  labelAlpha = 0,
  placeholder = false,
  s = null
}) {
  const sc = clamp(scale, 0.02, 2.5);
  const al = clamp(alpha, 0, 1);
  if ((!buf && !placeholder) || al <= 0.004) return;
  const scFn = s || createScale(W, H);
  const cw = W * sc;
  const ch = H * sc;
  const r = clamp(radius * sc, 0, Math.min(cw, ch) * 0.5);
  const shA = clamp(shadowAlpha, 0, 1);
  const lbA = clamp(labelAlpha, 0, 1);

  ctx.save();
  ctx.globalAlpha *= al;
  ctx.translate(cx, cy);
  if (Math.abs(rot) > 1e-5) ctx.rotate(rot);

  // Two-tier offset silhouette shadow (fast & crisp, zero shadowBlur)
  if (shA > 0.01) {
    ctx.save();
    const shBase = ctx.globalAlpha;
    ctx.globalAlpha = shBase * shA * 0.24;
    ctx.fillStyle = '#09071a';
    roundRectPath(ctx, -cw * 0.5, -ch * 0.5 + scFn(22 * sc), cw, ch, r);
    ctx.fill();
    ctx.globalAlpha = shBase * shA * 0.14;
    roundRectPath(ctx, -cw * 0.5 + scFn(6 * sc), -ch * 0.5 + scFn(38 * sc), cw, ch, r);
    ctx.fill();
    ctx.restore();
  }

  // Optional header icon dot + clean label floating right above the card
  if (label && lbA > 0.01) {
    const iconSz = Math.max(10, Math.round(scFn(18)));
    const gap = Math.round(scFn(8));
    const headY = -ch * 0.5 - Math.round(scFn(14)) - iconSz * 0.5;
    const headX = -cw * 0.5 + Math.round(scFn(6));
    ctx.save();
    ctx.globalAlpha *= lbA;
    roundRectPath(ctx, headX, headY - iconSz * 0.5, iconSz, iconSz, Math.round(iconSz * 0.28));
    ctx.fillStyle = accent || '#6366f1';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.arc(headX + iconSz * 0.5, headY, Math.max(2, iconSz * 0.18), 0, Math.PI * 2);
    ctx.fill();

    ctx.font = `600 ${Math.max(10, Math.round(scFn(14)))}px ${FONT_BODY}`;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label), headX + iconSz + gap, headY + 0.5);
    ctx.restore();
  }

  // Clipped card body
  ctx.save();
  if (r > 0.5) {
    roundRectPath(ctx, -cw * 0.5, -ch * 0.5, cw, ch, r);
    ctx.clip();
  }
  if (buf) {
    ctx.drawImage(buf, -cw * 0.5, -ch * 0.5, cw, ch);
  } else {
    // Lightweight stylized preview card for the peeking 3rd slot (avoids a 3rd full-frame buffer)
    const pg = ctx.createLinearGradient(-cw * 0.5, -ch * 0.5, cw * 0.5, ch * 0.5);
    pg.addColorStop(0, '#f8f8f3');
    pg.addColorStop(1, '#ecece3');
    ctx.fillStyle = pg;
    ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
    ctx.fillStyle = 'rgba(20,20,24,0.84)';
    ctx.fillRect(-cw * 0.5, -ch * 0.5, cw * 0.46, ch);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRectPath(ctx, -cw * 0.42, -ch * 0.14, cw * 0.30, cw * 0.34, scFn(4));
    ctx.fill();
    ctx.fillStyle = 'rgba(24,24,27,0.16)';
    for (let i = 0; i < 6; i++) {
      const bw = cw * (0.34 - (i % 3) * 0.06);
      roundRectPath(ctx, cw * 0.04, -ch * 0.24 + i * ch * 0.075, bw, ch * 0.022, scFn(3));
      ctx.fill();
    }
    ctx.fillStyle = accent || '#eaff38';
    ctx.globalAlpha *= 0.72;
    roundRectPath(ctx, cw * 0.04, -ch * 0.09, cw * 0.28, ch * 0.028, scFn(3));
    ctx.fill();
  }
  ctx.restore();

  // Crisp subtle hairline border when shrunk to card
  if (r > 1) {
    roundRectPath(ctx, -cw * 0.5, -ch * 0.5, cw, ch, r);
    ctx.lineWidth = Math.max(0.8, scFn(1.2));
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.stroke();
  }

  ctx.restore();
}

// Composite outgoing buffer A and incoming buffer B using the active easing curve
// (defaults to EASE_AM_IN_OUT so v50 UI Mix remains identical when easeFn is omitted).
export function compositeTransition(ctx, bufA, bufB, {
  W, H,
  u = 0.5,
  kind = 'slide-up',
  easeFn = null,
  midX = 0.5,
  fromLabel = '',
  toLabel = '',
  nextLabel = '',
  fromAccent = '#6366f1',
  toAccent = '#ec4899',
  nextAccent = '#eab308'
}) {
  const k = clamp(u, 0, 1);
  const fn = typeof easeFn === 'function' ? easeFn : EASE_AM_IN_OUT;
  const e = fn(k);
  const ec = clamp(e, 0, 1);
  const halfX = W * 0.5;
  const halfY = H * 0.5;
  const s = createScale(W, H);

  // --- New reference-video transitions (v54) ---

  if (kind === 'cut') {
    const target = k < clamp(midX, 0.1, 0.9) ? bufA : bufB;
    if (target) ctx.drawImage(target, 0, 0, W, H);
    return;
  }

  if (kind === 'card-drop') {
    ctx.fillStyle = '#0a0b0e';
    ctx.fillRect(0, 0, W, H);
    if (bufB) {
      const bScale = 0.96 + 0.04 * e;
      ctx.save();
      ctx.translate(halfX, halfY);
      ctx.scale(clamp(bScale, 0.5, 1.15), clamp(bScale, 0.5, 1.15));
      ctx.drawImage(bufB, -halfX, -halfY, W, H);
      ctx.restore();
    }
    const dimA = (1 - ec) * 0.24;
    if (dimA > 0.004) {
      ctx.fillStyle = `rgba(0,0,0,${dimA.toFixed(4)})`;
      ctx.fillRect(0, 0, W, H);
    }
    const dropScale = lerp(1, 0.88, ec);
    const dropY = halfY + H * 1.16 * Math.max(0, e);
    const dropR = s(36) * Math.min(1, ec * 2.2);
    const dropRot = -0.042 * ec;
    drawRoundedCard(ctx, bufA, {
      cx: halfX, cy: dropY, W, H,
      scale: dropScale,
      rot: dropRot,
      radius: dropR,
      shadowAlpha: Math.min(1, ec * 2.4),
      s
    });
    return;
  }

  if (kind === 'whip-left') {
    ctx.fillStyle = '#0c0d10';
    ctx.fillRect(0, 0, W, H);
    const peak = Math.sin(k * Math.PI);
    const punch = 1 - peak * 0.045;
    const span = W * 1.04;
    const drawWhip = (buf, tx, rot) => {
      if (!buf) return;
      // Subtle crisp speed-echo ghost (zero ctx.filter)
      if (peak > 0.12) {
        ctx.save();
        ctx.globalAlpha *= peak * 0.18;
        ctx.translate(halfX + tx + W * 0.055, halfY);
        ctx.rotate(rot);
        ctx.scale(punch, punch);
        ctx.drawImage(buf, -halfX, -halfY, W, H);
        ctx.restore();
      }
      ctx.save();
      ctx.translate(halfX + tx, halfY);
      ctx.rotate(rot);
      ctx.scale(punch, punch);
      ctx.drawImage(buf, -halfX, -halfY, W, H);
      ctx.restore();
    };
    drawWhip(bufA, -e * span, -peak * 0.022);
    drawWhip(bufB, (1 - e) * span, peak * 0.022);
    return;
  }

  if (kind === 'drop-dark') {
    ctx.fillStyle = '#08090c';
    ctx.fillRect(0, 0, W, H);
    if (bufA) {
      const aScale = 1 + ec * 0.07;
      ctx.save();
      ctx.translate(halfX, halfY - H * 0.04 * ec);
      ctx.scale(aScale, aScale);
      ctx.drawImage(bufA, -halfX, -halfY, W, H);
      ctx.restore();
    }
    const dimA = ec * 0.56;
    if (dimA > 0.004) {
      ctx.fillStyle = `rgba(0,0,0,${dimA.toFixed(4)})`;
      ctx.fillRect(0, 0, W, H);
    }
    const topEdge = (1 - e) * H * 1.02;
    const rimH = Math.round(s(48));
    if (ec > 0.01 && ec < 0.99) {
      const rg = ctx.createLinearGradient(0, topEdge - rimH, 0, topEdge);
      rg.addColorStop(0, 'rgba(0,0,0,0)');
      rg.addColorStop(1, `rgba(0,0,0,${(0.42 * (1 - ec * 0.5)).toFixed(4)})`);
      ctx.fillStyle = rg;
      ctx.fillRect(0, topEdge - rimH, W, rimH);
    }
    const inR = s(34) * (1 - ec);
    drawRoundedCard(ctx, bufB, {
      cx: halfX, cy: halfY + topEdge, W, H,
      scale: 1,
      radius: inR,
      shadowAlpha: 0,
      s
    });
    return;
  }

  if (kind === 'push-up') {
    ctx.fillStyle = '#0c0d10';
    ctx.fillRect(0, 0, W, H);
    const yA = Math.round(-e * H);
    const yB = Math.round((1 - e) * H);
    if (bufA) ctx.drawImage(bufA, 0, yA, W, H + 1);
    if (bufB) ctx.drawImage(bufB, 0, yB, W, H + 1);
    return;
  }

  if (kind === 'app-switcher') {
    drawAppSwitcherBackdrop(ctx, W, H);
    const zoomOutP = fn(clamp(k / 0.28, 0, 1));
    const zoomInP = fn(clamp((k - 0.72) / 0.28, 0, 1));
    const deckMix = clamp(zoomOutP * (1 - zoomInP), 0, 1);
    // Keep raw curve overshoot on carousel slide so Spring feels lively before settling
    const slide = fn(clamp((k - 0.20) / 0.60, 0, 1));
    const baseScale = lerp(1, 0.66, deckMix);
    const cardR = s(30) * deckMix;
    const labelA = clamp(deckMix * 1.25 - 0.15, 0, 1);
    const spacing = W * lerp(1.06, 0.73, deckMix);

    const slots = [
      { idx: 2, buf: null, placeholder: Boolean(nextLabel), label: nextLabel, accent: nextAccent },
      { idx: 0, buf: bufA, placeholder: false, label: fromLabel, accent: fromAccent },
      { idx: 1, buf: bufB, placeholder: false, label: toLabel, accent: toAccent }
    ].filter((sl) => sl.buf || sl.placeholder);

    // Paint back-to-front so the centered card always stays crisp on top
    slots.sort((a, b) => Math.abs(b.idx - slide) - Math.abs(a.idx - slide));

    for (const sl of slots) {
      const dist = sl.idx - slide;
      if (Math.abs(dist) > 1.85) continue;
      const absD = Math.abs(dist);
      const sc = clamp(baseScale * (1 - absD * 0.055 * deckMix), 0.35, 1.15);
      const cx = halfX + dist * spacing;
      const cy = halfY + absD * s(12) * deckMix + s(8) * deckMix;
      const rot = clamp(dist * 0.024 * deckMix, -0.08, 0.08);
      const al = sl.placeholder ? clamp(deckMix * (1.2 - absD * 0.55), 0, 0.92) : 1;
      drawRoundedCard(ctx, sl.buf, {
        cx, cy, W, H,
        scale: sc,
        rot,
        radius: cardR,
        alpha: al,
        shadowAlpha: deckMix,
        label: sl.label,
        accent: sl.accent,
        labelAlpha: labelA * clamp(1 - absD * 0.45, 0.25, 1),
        placeholder: sl.placeholder,
        s
      });
    }
    return;
  }

  // --- Existing v50 matched-velocity transitions (100% preserved) ---

  // Smooth overlap around midpoint (zero black flash between scenes)
  const outAlpha = k < 0.18 ? 1 : clamp(1 - (k - 0.18) / 0.58, 0, 1);
  const inAlpha = k < 0.24 ? 0 : clamp((k - 0.24) / 0.56, 0, 1);

  const drawBuf = (buf, { tx = 0, ty = 0, scale = 1, rot = 0, alpha = 1 }) => {
    const al = clamp(alpha, 0, 1);
    const sc = clamp(scale, 0.01, 2.5);
    if (!buf || al <= 0.004) return;
    ctx.save();
    ctx.globalAlpha *= al;
    ctx.translate(halfX + tx, halfY + ty);
    if (Math.abs(rot) > 1e-5) ctx.rotate(rot);
    if (Math.abs(sc - 1) > 1e-5) ctx.scale(sc, sc);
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
