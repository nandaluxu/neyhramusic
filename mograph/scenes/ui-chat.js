/* Scene: UI Chat — iOS-inspired message conversation with optional dark spotlight glow focus mode */
import { clamp, lerp, spring01, EASE_UI_SNAPPY, EASE_OUT } from '../core/easing.js';
import { seg, buildLineTimings } from '../core/timeline.js';
import { mixHex } from '../core/color.js';
import { FONT_BODY, createScale, drawCoverArt, truncateText, getTrackMeta, roundRectPath } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { sampleAmbientFloat, applyCamera, resolveWordZoomStrength, collectLayoutWords, buildWordCameraTrack, evalWordCameraTrack, frameWorldPoint } from '../core/camera.js';
import { wrapPlainLines, evalTypewriterProgress } from '../effects/text-typewriter.js';
import {
  drawChatBubblePath,
  createGlowCache,
  drawStatusIsland,
  findActiveLineIndex,
  normalizeLines
} from '../ui/status-island.js';

function assignSides(count, sideMode, items) {
  const out = [];
  for (let i = 0; i < count; i++) {
    if (sideMode === 'left') { out.push('left'); continue; }
    if (sideMode === 'right') { out.push('right'); continue; }
    // Alternate in natural chat groups (first 2–3 left, then 2 right, then right focus)
    if (count <= 2) {
      out.push(i === 0 ? 'left' : 'right');
    } else if (count <= 4) {
      out.push(i < 2 ? 'left' : 'right');
    } else if (count === 5) {
      out.push(i < 3 ? 'left' : 'right');
    } else {
      const grp = Math.floor(i / 3) % 2;
      out.push(grp === 0 ? 'left' : 'right');
    }
    if (items?.[i]?.isBgOnly) out[i] = out[i] === 'left' ? 'right' : 'left';
  }
  return out;
}

function drawChatHeader(ctx, { W, s, topY, coverImg, artist, lightMix, alpha = 1 }) {
  if (alpha <= 0.005) return;
  const pillW = Math.round(W * 0.91);
  const pillH = Math.round(s(92));
  const pillX = Math.round((W - pillW) * 0.5);
  const pillY = topY;
  const r = Math.round(s(28));
  const lm = clamp(lightMix, 0, 1);

  ctx.save();
  ctx.globalAlpha *= alpha;

  roundRectPath(ctx, pillX, pillY, pillW, pillH, r);
  ctx.fillStyle = mixHex('#1d1f24', '#edf1f7', lm, 0.94);
  ctx.fill();
  ctx.lineWidth = Math.max(1, s(1.1));
  ctx.strokeStyle = mixHex('#ffffff', '#10141c', lm, lm > 0.5 ? 0.07 : 0.08);
  ctx.stroke();

  const blue = mixHex('#4da3ff', '#0a7aff', lm, 0.96);
  const cy = pillY + pillH * 0.5;

  // Back chevron (<)
  const bx = pillX + Math.round(s(30));
  ctx.strokeStyle = blue;
  ctx.lineWidth = Math.max(2, s(2.8));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bx + s(6), cy - s(10));
  ctx.lineTo(bx - s(4), cy);
  ctx.lineTo(bx + s(6), cy + s(10));
  ctx.stroke();

  // Video camera outline icon (right)
  const vx = pillX + pillW - Math.round(s(48));
  const vw = Math.round(s(19));
  const vh = Math.round(s(13));
  ctx.lineWidth = Math.max(1.6, s(2.1));
  roundRectPath(ctx, vx, cy - vh * 0.5, vw, vh, Math.round(s(3.5)));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(vx + vw + s(1.5), cy - s(3));
  ctx.lineTo(vx + vw + s(8), cy - s(6.2));
  ctx.lineTo(vx + vw + s(8), cy + s(6.2));
  ctx.lineTo(vx + vw + s(1.5), cy + s(3));
  ctx.closePath();
  ctx.stroke();

  // Center circular avatar + artist label
  const avSz = Math.round(s(44));
  drawCoverArt(ctx, coverImg, W * 0.5 - avSz * 0.5, pillY + Math.round(s(13)), avSz, avSz * 0.5, 'rgba(128,128,128,0.2)');
  ctx.font = `600 ${Math.round(s(12.5))}px ${FONT_BODY}`;
  ctx.fillStyle = mixHex('#f2f3f5', '#151619', lm, 0.9);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, `${artist} ›`, pillW * 0.52), W * 0.5, pillY + pillH - Math.round(s(16)));

  ctx.restore();
}

function measureBubbles(ctx, items, sides, { W, s, splitSyllables }) {
  const fontSz = Math.round(s(22.5));
  const lineH = Math.round(fontSz * 1.32);
  const fontStr = `500 ${fontSz}px ${FONT_BODY}`;
  const padX = Math.round(s(20));
  const padY = Math.round(s(14));
  const maxTextW = Math.round(W * 0.66) - padX * 2;

  ctx.save();
  ctx.font = fontStr;
  const rows = items.map((it, i) => {
    const layout = buildLyricRows(ctx, it, {
      maxW: maxTextW,
      maxLines: 3,
      baseFontSize: fontSz,
      minFontSize: Math.round(s(16)),
      weight: '500',
      fontFamily: FONT_BODY,
      splitSyllables
    });
    const fullText = String(it?.text || '').trim();
    const wrapped = wrapPlainLines(ctx, fullText, maxTextW, 3);
    const widest = wrapped.reduce((m, ln) => Math.max(m, ctx.measureText(ln).width), s(28));
    const bw = Math.min(maxTextW + padX * 2, Math.max(Math.round(s(74)), Math.ceil(widest + padX * 2)));
    const bh = Math.max(Math.round(s(50)), wrapped.length * lineH + padY * 2 - Math.round(s(4)));
    const isGroupEnd = i === items.length - 1 || sides[i + 1] !== sides[i];
    const hasSideSwitchBefore = i > 0 && sides[i] !== sides[i - 1];
    return {
      it,
      layout,
      fullText,
      wrapped,
      side: sides[i],
      bw,
      bh,
      padX,
      padY,
      fontSz,
      lineH,
      fontStr,
      maxTextW,
      isGroupEnd,
      hasSideSwitchBefore,
      y: 0
    };
  });
  ctx.restore();

  // Compute stacked vertical coordinates
  let y = Math.round(s(176));
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].hasSideSwitchBefore) {
      y += Math.round(s(36)); // room for centered "Today 9:41" separator
    }
    rows[i].y = y;
    const gap = rows[i].isGroupEnd ? Math.round(s(18)) : Math.round(s(12));
    y += rows[i].bh + gap;
  }
  return { rows, totalH: y };
}

function renderChatFrame(ctx, {
  W, H, coverImg, track,
  rows, timings, activeIdx,
  absAudioSec, elapsedSec, bass, freqBins,
  mode, tiltEnabled, showIsland, splitSyllables,
  wordZoom = 'medium', easingMode = 'relay', wordTrackCache = null,
  glowCache, staticMode, standalone = true
}) {
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const n = rows.length;
  const safeIdx = clamp(activeIdx, 0, Math.max(0, n - 1));

  // Determine focusMix (0 = crisp bright iOS chat, 1 = dark spotlight glow mode)
  let focusStartIdx = n;
  if (mode === 'focus') focusStartIdx = 0;
  else if (mode === 'auto' && n >= 4) focusStartIdx = Math.max(2, n - 2);
  else if (mode === 'auto' && n === 3) focusStartIdx = 2;

  let focusMix = 0;
  if (mode === 'focus') {
    focusMix = 1;
  } else if (mode === 'auto' && focusStartIdx < n) {
    if (staticMode) {
      focusMix = 0;
    } else {
      const fTime = timings[focusStartIdx]?.startSec ?? 0;
      focusMix = seg(absAudioSec, fTime - 0.12, 0.56, EASE_UI_SNAPPY);
    }
  }
  const lightMix = 1 - focusMix;

  // Full-bleed background
  ctx.fillStyle = mixHex('#121316', '#f3f7fb', lightMix);
  ctx.fillRect(0, 0, W, H);

  // Determine active bubble and smooth camera scroll/pan/tilt
  let targetScrollY = 0;
  let targetPanX = 0;
  let targetTilt = 0;
  let targetZoom = 1;

  if (staticMode) {
    const lastRow = rows[safeIdx];
    const bottom = lastRow ? lastRow.y + lastRow.bh : s(300);
    if (bottom > H * 0.84) targetScrollY = bottom - H * 0.78;
    if (tiltEnabled) {
      const hasRight = rows.some((r, idx) => idx <= safeIdx && r.side === 'right');
      targetTilt = hasRight ? -0.022 : 0;
      targetZoom = hasRight ? 1.03 : 1;
    }
  } else {
    // Interpolate camera smoothly toward active row
    const curRow = rows[safeIdx];
    const prevRow = rows[Math.max(0, safeIdx - 1)];
    const curT = timings[safeIdx]?.startSec ?? 0;
    const camP = safeIdx === 0 ? 1 : seg(absAudioSec, curT - 0.14, 0.42, EASE_UI_SNAPPY);

    const anchorFrac = lerp(0.62, 0.68, focusMix);
    const prevBot = prevRow.y + prevRow.bh;
    const curBot = curRow.y + curRow.bh;
    const desiredPrev = Math.max(0, prevBot - H * anchorFrac);
    const desiredCur = Math.max(0, curBot - H * anchorFrac);
    targetScrollY = lerp(desiredPrev, desiredCur, camP);

    if (tiltEnabled) {
      const sideX = (sd) => (sd === 'right' ? -s(26) : s(10));
      const sideRot = (sd) => (sd === 'right' ? -0.032 : 0.008);
      targetPanX = lerp(sideX(prevRow.side), sideX(curRow.side), camP);
      targetTilt = lerp(sideRot(prevRow.side), sideRot(curRow.side), camP);
      targetZoom = lerp(1.01, 1.09, focusMix) + bass * 0.008;
    } else {
      targetZoom = lerp(1.0, 1.04, focusMix);
    }
  }

  const marginX = Math.round(W * 0.068);
  const firstFocusIdx = mode === 'focus' ? 0 : focusStartIdx;
  const float = staticMode ? { x: 0, y: 0, rot: 0 } : sampleAmbientFloat(elapsedSec, { ampX: s(2.5), ampY: s(3.5), ampRot: 0.0035, speed: 0.8 });

  let camX = targetPanX;
  let camY = 0;
  let camScale = targetZoom;
  let camRot = targetTilt;

  const wzStr = staticMode ? 0 : resolveWordZoomStrength(wordZoom);
  if (wzStr > 0 && rows[safeIdx]) {
    const curRow = rows[safeIdx];
    const curTiming = timings[safeIdx] || { startSec: 0, endSec: 2 };
    const isCurFocused = focusMix > 0.08 && safeIdx >= firstFocusIdx;
    const isCurRight = curRow.side === 'right' || isCurFocused;
    const trKey = `${safeIdx}_${isCurFocused ? 1 : 0}_${isCurRight ? 1 : 0}`;
    let track = wordTrackCache?.get(trKey);
    if (!track) {
      const y0 = curRow.y + (curRow.bh - curRow.layout.totalH) * 0.5;
      const finalBx = isCurRight ? W - marginX - curRow.bw : marginX;
      let words = collectLayoutWords(curRow.layout, {
        x0: finalBx + curRow.padX,
        y0,
        align: 'left',
        startSec: curTiming.startSec,
        endSec: curTiming.endSec
      });
      if (isCurFocused && words.length) {
        // Track the live right-anchored expanding bubble as each word is typed
        let maxRowRight = 0;
        words = words.map((wd) => {
          const relLeft = wd.x - wd.w * 0.5 - (finalBx + curRow.padX);
          maxRowRight = Math.max(maxRowRight, relLeft + wd.w);
          const bwAt = clamp(Math.ceil(maxRowRight + curRow.padX * 2), Math.round(s(96)), curRow.bw);
          const bxAt = W - marginX - bwAt;
          return { ...wd, x: bxAt + curRow.padX + relLeft + wd.w * 0.5 };
        });
      }
      track = buildWordCameraTrack(words, {
        W, H,
        lineStartSec: curTiming.startSec,
        lineEndSec: curTiming.endSec,
        baseX: finalBx + curRow.bw * 0.5,
        baseY: curRow.y + curRow.bh * 0.5,
        baseZoom: 1.04,
        minZoom: isCurFocused ? 1.28 : 1.22,
        maxZoom: isCurFocused ? 1.58 : 1.48,
        targetWidthFrac: 0.25,
        strength: wzStr,
        easingMode,
        tiltAmp: tiltEnabled ? 0.018 : 0.008,
        lastWordBoost: isCurFocused ? 0.08 : 0.04,
        seed: safeIdx
      });
      wordTrackCache?.set(trKey, track);
    }
    const pose = evalWordCameraTrack(track, absAudioSec);
    camScale = pose.scale + (tiltEnabled ? bass * 0.008 : 0);
    camRot = targetTilt * 0.65 + pose.rot;
    const framed = frameWorldPoint(W, H, pose.x, pose.y - targetScrollY, camScale, camRot, {
      anchorX: 0.50,
      anchorY: lerp(0.50, 0.54, focusMix),
      panWeight: 0.80,
      panWeightY: 0.72,
      edgeMarginX: W * 0.16,
      edgeMarginY: H * 0.12
    });
    camX = framed.x;
    camY = framed.y;
  }

  ctx.save();
  applyCamera(ctx, W, H, {
    x: camX + float.x,
    y: camY + float.y,
    scale: camScale,
    rot: camRot + float.rot
  });

  // Top iMessage-style frosted glass header (scrolls away cleanly with conversation)
  const headY = Math.round(s(58)) - targetScrollY;
  if (headY > -s(120)) {
    const headAlpha = clamp(1 - focusMix * 0.72, 0, 1);
    const headTilt = staticMode ? 0 : (1 - seg(elapsedSec, 0, 0.36, EASE_OUT)) * 0.055;
    ctx.save();
    if (Math.abs(headTilt) > 1e-4) {
      ctx.translate(W * 0.5, headY + s(46));
      ctx.rotate(headTilt);
      ctx.translate(-W * 0.5, -(headY + s(46)));
    }
    drawChatHeader(ctx, { W, s, topY: headY, coverImg, artist: meta.artist, lightMix, alpha: headAlpha });
    ctx.restore();
  }

  const bubbleR = Math.round(s(22));

  // Pass 1: Subtle "Today 9:41" separator when side switches for the first time
  for (let i = 1; i <= safeIdx; i++) {
    const r = rows[i];
    if (!r.hasSideSwitchBefore) continue;
    const sy = r.y - Math.round(s(19)) - targetScrollY;
    if (sy < -s(40) || sy > H + s(40)) continue;
    const tSep = timings[i]?.startSec ?? 0;
    const sepP = staticMode ? 1 : seg(absAudioSec, tSep - 0.25, 0.32, EASE_OUT);
    if (sepP <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha *= sepP * lerp(0.32, 0.45, lightMix);
    ctx.font = `600 ${Math.round(s(12))}px ${FONT_BODY}`;
    ctx.fillStyle = mixHex('#b6bcc8', '#525760', lightMix);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Today 9:41', W * 0.5, sy);
    ctx.restore();
  }

  // Pass 2: Draw bubbles (background/past dimmed during focus, active & recent focus bubbles glowing)
  for (let i = 0; i <= safeIdx; i++) {
    const r = rows[i];
    const tInfo = timings[i] || { startSec: 0, endSec: 2 };
    const localSec = absAudioSec - tInfo.startSec;
    const appear = staticMode ? 1 : spring01(Math.max(0, localSec + 0.03), { stiffness: 320, damping: 24 });
    if (appear <= 0.004) continue;

    const isFocusedBubble = focusMix > 0.08 && (i >= firstFocusIdx) && (i === safeIdx || (mode === 'focus' && i >= safeIdx - 1));
    const isRight = r.side === 'right' || isFocusedBubble;
    const by = r.y - targetScrollY;
    if (by > H + s(120) || by + r.bh < -s(140)) continue;

    // Progressive text & expanding bubble width for active focused bubble (or crisp pop for light chat)
    let drawLines = r.wrapped;
    let curBw = r.bw;
    let curBh = r.bh;
    const shouldType = !staticMode && (isFocusedBubble || i === safeIdx);

    if (shouldType && isFocusedBubble) {
      const tw = evalTypewriterProgress(r.layout, absAudioSec, tInfo.startSec, tInfo.endSec, splitSyllables);
      const chars = Array.from(tw.text || r.fullText);
      const cnt = Math.max(1, Math.round(chars.length * clamp(tw.progress, 0.06, 1)));
      const vis = chars.slice(0, cnt).join('');
      ctx.save();
      ctx.font = r.fontStr;
      drawLines = wrapPlainLines(ctx, vis, r.maxTextW, 3);
      const vw = drawLines.reduce((m, ln) => Math.max(m, ctx.measureText(ln).width), s(18));
      ctx.restore();
      const targetW = Math.min(r.maxTextW + r.padX * 2, Math.max(Math.round(s(58)), Math.ceil(vw + r.padX * 2)));
      curBw = lerp(Math.min(targetW, s(96)), targetW, clamp(appear, 0, 1));
      curBh = Math.max(Math.round(s(50)), drawLines.length * r.lineH + r.padY * 2 - Math.round(s(4)));
    }

    // Dim earlier non-focused bubbles when spotlight is active
    let bubAlpha = staticMode ? 1 : clamp(appear * 1.4, 0, 1);
    if (focusMix > 0.02 && !isFocusedBubble) {
      const dist = safeIdx - i;
      const dimTarget = dist >= 2 ? 0.24 : 0.34;
      bubAlpha *= lerp(1, dimTarget, focusMix);
    }

    const bx = isRight ? W - marginX - curBw : marginX;
    const popY = staticMode ? 0 : (1 - appear) * s(18);
    const popSc = staticMode ? 1 : 0.88 + 0.12 * appear;
    const pivotX = isRight ? bx + curBw : bx;
    const pivotY = by + curBh;

    ctx.save();
    ctx.globalAlpha *= bubAlpha;
    ctx.translate(pivotX, pivotY + popY);
    if (Math.abs(popSc - 1) > 1e-4) ctx.scale(popSc, popSc);
    ctx.translate(-pivotX, -pivotY);

    // Offscreen soft shadow / vibrant electric-blue glow (quantized width bucket to cap cache size)
    const wBucket = Math.max(60, Math.round(curBw / 24) * 24);
    const hBucket = Math.max(48, Math.round(curBh / 16) * 16);
    if (isFocusedBubble && glowCache) {
      const outer = glowCache.getRectGlow(`fg_o_${wBucket}_${hBucket}`, wBucket, hBucket, bubbleR, 'rgba(38,132,255,0.62)', Math.round(s(42)), 0, 0.32);
      const inner = glowCache.getRectGlow(`fg_i_${wBucket}_${hBucket}`, wBucket, hBucket, bubbleR, 'rgba(110,184,255,0.52)', Math.round(s(16)), 0, 0.42);
      const glowA = focusMix * (i === safeIdx ? 0.96 : 0.72);
      glowCache.drawGlow(ctx, outer, bx + (curBw - wBucket) * 0.5, by + (curBh - hBucket) * 0.5, glowA);
      glowCache.drawGlow(ctx, inner, bx + (curBw - wBucket) * 0.5, by + (curBh - hBucket) * 0.5, glowA * 0.85);
    } else if (lightMix > 0.35 && glowCache) {
      const sh = glowCache.getRectGlow(`ls_${wBucket}_${hBucket}`, wBucket, hBucket, bubbleR, 'rgba(20,30,50,0.09)', Math.round(s(14)), Math.round(s(5)), 0.36);
      glowCache.drawGlow(ctx, sh, bx + (curBw - wBucket) * 0.5, by + (curBh - hBucket) * 0.5, lightMix);
    }

    // Bubble fill
    drawChatBubblePath(ctx, bx, by, curBw, curBh, bubbleR, isRight ? 'right' : 'left', r.isGroupEnd || isFocusedBubble);
    if (isFocusedBubble) {
      const g = ctx.createLinearGradient(bx, by, bx, by + curBh);
      g.addColorStop(0, '#449aff');
      g.addColorStop(1, '#2579f7');
      ctx.fillStyle = g;
    } else if (isRight) {
      ctx.fillStyle = mixHex('#24385c', '#1868fb', lightMix);
    } else {
      ctx.fillStyle = mixHex('#25272d', '#e9eaee', lightMix);
    }
    ctx.fill();

    // Subtle crisp inner rim on glowing focus bubble
    if (isFocusedBubble) {
      ctx.lineWidth = Math.max(1, s(1.1));
      ctx.strokeStyle = 'rgba(190,224,255,0.45)';
      ctx.stroke();
    }

    // Bubble text
    ctx.font = r.fontStr;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = (isRight || isFocusedBubble) ? '#ffffff' : mixHex('#e8eaee', '#121316', lightMix);
    const totalTxtH = drawLines.length * r.lineH;
    const ty0 = by + (curBh - totalTxtH) * 0.5 + r.lineH * 0.5;
    for (let li = 0; li < drawLines.length; li++) {
      ctx.fillText(drawLines[li], bx + r.padX, ty0 + li * r.lineH);
    }

    // Optional quiet background vocal tag below bubble
    if (r.layout.bgText && (!shouldType || !isFocusedBubble || localSec > 0.25)) {
      ctx.font = `italic 500 ${Math.round(s(12))}px ${FONT_BODY}`;
      ctx.fillStyle = mixHex('#9ca3af', '#5c6270', lightMix, 0.72);
      ctx.textAlign = isRight ? 'right' : 'left';
      ctx.fillText(r.layout.bgText, isRight ? bx + curBw - s(6) : bx + s(6), by + curBh + Math.round(s(12)));
    }

    ctx.restore();
  }

  ctx.restore();

  // Persistent status bar + audio capsule
  if (standalone && showIsland) {
    drawStatusIsland(ctx, {
      W, H, coverImg,
      bass: staticMode ? 0.26 : bass,
      freqBins: staticMode ? null : freqBins,
      elapsedSec,
      lightMix,
      idle: false
    });
  }
}

export function renderStatic(ctx, env) {
  const { W, H, coverImg, track, lines = [], options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const mode = options.mode || 'auto';
  const sideMode = options.side || 'alt';
  const tiltEnabled = options.tilt !== false;
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';

  const items = normalizeLines(lines, meta.title).slice(0, 6);
  const sides = assignSides(items.length, sideMode, items);
  const { rows } = measureBubbles(ctx, items, sides, { W, s, splitSyllables });
  const timings = buildLineTimings(items, 0, Math.max(3, items.length * 2), false);
  const glowCache = createGlowCache();

  renderChatFrame(ctx, {
    W, H, coverImg, track,
    rows, timings, activeIdx: items.length - 1,
    absAudioSec: 99, elapsedSec: 1.5, bass: 0.2, freqBins: null,
    mode, tiltEnabled, showIsland, splitSyllables,
    glowCache, staticMode: true, standalone
  });

  glowCache.dispose();
}

export function createSession(env) {
  const { W, H, coverImg, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const mode = options.mode || 'auto';
  const sideMode = options.side || 'alt';
  const tiltEnabled = options.tilt !== false;
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';
  const wordZoom = options.wordZoom ?? 'medium';
  const easingMode = options.easing || 'relay';

  const norm = normalizeLines(items, meta.title);
  const timings = buildLineTimings(norm, clipStart, clipDur, hasTiming);
  const sides = assignSides(norm.length, sideMode, norm);
  const glowCache = createGlowCache();
  const wordTrackCache = new Map();
  let rows = null;

  return {
    draw(ctx, frame) {
      if (!rows) {
        rows = measureBubbles(ctx, norm, sides, { W, s, splitSyllables }).rows;
      }
      const absSec = frame.absAudioSec ?? clipStart;
      const activeIdx = findActiveLineIndex(timings, absSec);
      renderChatFrame(ctx, {
        W, H, coverImg, track,
        rows, timings, activeIdx,
        absAudioSec: absSec,
        elapsedSec: frame.elapsedSec ?? 0,
        bass: frame.bass ?? 0,
        freqBins: frame.freqBins ?? null,
        mode, tiltEnabled, showIsland, splitSyllables,
        wordZoom, easingMode, wordTrackCache,
        glowCache, staticMode: false, standalone
      });
    },
    dispose() {
      glowCache.dispose();
      wordTrackCache.clear();
      rows = null;
    }
  };
}

export function createSegment(segEnv) {
  const { item, prevItems = [], startSec = 0, endSec = 3 } = segEnv;
  const combined = [...(Array.isArray(prevItems) ? prevItems.slice(-2) : []), item || { text: '' }];
  return createSession({
    ...segEnv,
    items: combined,
    clipStart: Math.max(0, startSec - 2),
    clipDur: Math.max(1.5, endSec - startSec + 2),
    standalone: false
  });
}

export default { id: 'ui_chat', name: 'UI Chat', wordSyncedOnly: false, isMograph: true, verifiedOnly: true, renderStatic, createSegment, createSession };
