/* Scene: UI Balasan — dark prompt-and-reply workspace with sparkle icon, glowing blue drag-selection & cursor */
import { clamp, lerp, spring01, EASE_UI_SNAPPY, EASE_OUT } from '../core/easing.js';
import { seg, buildLineTimings } from '../core/timeline.js';
import { FONT_BODY, createScale, drawCoverArt, truncateText, getTrackMeta, roundRectPath } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { sampleAmbientFloat, applyCamera, resolveWordZoomStrength, collectLayoutWords, buildWordCameraTrack, sampleWordCameraTransform } from '../core/camera.js';
import { drawCursor } from '../ui/cursor.js';
import { evalTypewriterProgress, wrapPlainLines } from '../effects/text-typewriter.js';
import {
  roundRectRadiiPath,
  createGlowCache,
  drawStatusIsland,
  drawBgAura,
  findActiveLineIndex,
  normalizeLines
} from '../ui/status-island.js';

function drawSparkleBadge(ctx, cx, cy, r, glowCache, s) {
  if (glowCache) {
    const g = glowCache.getCircleGlow(`ai_sp_${Math.round(r)}`, Math.round(r * 2.2), 'rgba(64,158,255,0.44)', Math.round(s(22)), 0, 0.40);
    glowCache.drawGlow(ctx, g, cx - r * 1.1, cy - r * 1.1, 1);
  }
  const bg = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.15);
  bg.addColorStop(0, '#182b47');
  bg.addColorStop(1, '#0e131d');
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.05, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();

  // Top faint arc ring like an active assistant indicator
  ctx.strokeStyle = 'rgba(110,196,255,0.55)';
  ctx.lineWidth = Math.max(1.2, s(1.6));
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.05, -Math.PI * 0.78, -Math.PI * 0.22);
  ctx.stroke();

  // 4-point smooth star sparkle
  const sr = r * 0.62;
  const ir = sr * 0.22;
  const sg = ctx.createLinearGradient(cx - sr, cy - sr, cx + sr, cy + sr);
  sg.addColorStop(0, '#8ce0ff');
  sg.addColorStop(1, '#3b82f6');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.moveTo(cx, cy - sr);
  ctx.quadraticCurveTo(cx + ir * 0.2, cy - ir * 0.2, cx + sr, cy);
  ctx.quadraticCurveTo(cx + ir * 0.2, cy + ir * 0.2, cx, cy + sr);
  ctx.quadraticCurveTo(cx - ir * 0.2, cy + ir * 0.2, cx - sr, cy);
  ctx.quadraticCurveTo(cx - ir * 0.2, cy - ir * 0.2, cx, cy - sr);
  ctx.closePath();
  ctx.fill();
}

function drawActionIcons(ctx, x0, cy, s, alpha = 1) {
  if (alpha <= 0.01) return;
  const step = Math.round(s(36));
  const sz = s(8.2);
  ctx.save();
  ctx.globalAlpha *= alpha * 0.62;
  ctx.strokeStyle = '#d4d8e2';
  ctx.lineWidth = Math.max(1.2, s(1.5));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Thumb up
  let cx = x0 + sz;
  roundRectPath(ctx, cx - sz, cy - sz * 0.25, sz * 0.5, sz * 1.05, 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - sz * 0.5, cy - sz * 0.2);
  ctx.lineTo(cx - sz * 0.05, cy - sz * 0.95);
  ctx.quadraticCurveTo(cx + sz * 0.35, cy - sz * 0.9, cx + sz * 0.2, cy - sz * 0.25);
  ctx.lineTo(cx + sz * 0.85, cy - sz * 0.25);
  ctx.quadraticCurveTo(cx + sz * 1.05, cy, cx + sz * 0.8, cy + sz * 0.8);
  ctx.lineTo(cx - sz * 0.5, cy + sz * 0.8);
  ctx.stroke();

  // 2. Thumb down
  cx += step;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, -1);
  roundRectPath(ctx, -sz, -sz * 0.25, sz * 0.5, sz * 1.05, 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-sz * 0.5, -sz * 0.2);
  ctx.lineTo(-sz * 0.05, -sz * 0.95);
  ctx.quadraticCurveTo(sz * 0.35, -sz * 0.9, sz * 0.2, -sz * 0.25);
  ctx.lineTo(sz * 0.85, -sz * 0.25);
  ctx.quadraticCurveTo(sz * 1.05, 0, sz * 0.8, sz * 0.8);
  ctx.lineTo(-sz * 0.5, sz * 0.8);
  ctx.stroke();
  ctx.restore();

  // 3. Refresh
  cx += step;
  ctx.beginPath();
  ctx.arc(cx, cy, sz * 0.78, -Math.PI * 0.8, Math.PI * 0.65);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - sz * 0.9, cy - sz * 0.85);
  ctx.lineTo(cx - sz * 0.55, cy - sz * 0.45);
  ctx.lineTo(cx - sz * 0.15, cy - sz * 0.75);
  ctx.stroke();

  // 4. Share
  cx += step;
  const p1 = [cx - sz * 0.65, cy];
  const p2 = [cx + sz * 0.55, cy - sz * 0.62];
  const p3 = [cx + sz * 0.55, cy + sz * 0.62];
  ctx.beginPath();
  ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]);
  ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p3[0], p3[1]);
  ctx.stroke();
  for (const [px, py] of [p1, p2, p3]) {
    ctx.fillStyle = '#0d0e12';
    ctx.beginPath();
    ctx.arc(px, py, sz * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 5. Copy
  cx += step;
  roundRectPath(ctx, cx - sz * 0.45, cy - sz * 0.45, sz * 1.0, sz * 1.15, 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - sz * 0.72, cy + sz * 0.42);
  ctx.lineTo(cx - sz * 0.72, cy - sz * 0.72);
  ctx.lineTo(cx + sz * 0.25, cy - sz * 0.72);
  ctx.stroke();

  ctx.restore();
}

function drawPromptBubble(ctx, { x, y, text, maxW, fontSz, s, progress = 1, elapsedSec = 0, showCaret = false, alpha = 1 }) {
  if (alpha <= 0.005) return { w: 0, h: 0 };
  const padX = Math.round(s(22));
  const padY = Math.round(s(14));
  const lineH = Math.round(fontSz * 1.3);
  const fontStr = `500 ${fontSz}px ${FONT_BODY}`;
  ctx.save();
  ctx.font = fontStr;
  const chars = Array.from(String(text || '').trim());
  const vis = progress >= 0.999 ? chars.join('') : chars.slice(0, Math.max(1, Math.round(chars.length * clamp(progress, 0.05, 1)))).join('');
  const lines = wrapPlainLines(ctx, vis, maxW - padX * 2, 2);
  const widest = lines.reduce((m, ln) => Math.max(m, ctx.measureText(ln).width), s(24));
  const bw = Math.min(maxW, Math.max(Math.round(s(88)), Math.ceil(widest + padX * 2)));
  const bh = Math.max(Math.round(s(54)), lines.length * lineH + padY * 2 - s(4));
  const bx = x - bw; // right-anchored

  ctx.globalAlpha *= alpha;
  ctx.translate(bx + bw * 0.5, y + bh * 0.5);
  ctx.rotate(-0.02);
  ctx.translate(-(bx + bw * 0.5), -(y + bh * 0.5));

  const r = Math.round(s(20));
  roundRectRadiiPath(ctx, bx, y, bw, bh, r, Math.round(s(6)), r, r);
  ctx.fillStyle = '#25272d';
  ctx.fill();
  ctx.lineWidth = Math.max(0.8, s(1));
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.stroke();

  ctx.fillStyle = '#f2f3f6';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const ty0 = y + (bh - lines.length * lineH) * 0.5 + lineH * 0.5;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], bx + padX, ty0 + i * lineH);
  }
  if (showCaret && progress < 0.99) {
    const last = lines[lines.length - 1] || '';
    const cx = bx + padX + ctx.measureText(last).width + s(3);
    const cy = ty0 + (lines.length - 1) * lineH;
    roundRectPath(ctx, cx, cy - fontSz * 0.52, Math.max(2, s(2.4)), fontSz * 1.04, 1.5);
    ctx.fillStyle = '#6eb8ff';
    ctx.fill();
  }
  ctx.restore();
  return { w: bw, h: bh };
}

function renderAiFrame(ctx, {
  W, H, coverImg, track,
  isReply, promptItem, promptLayout, promptTiming,
  replyItem, replyLayout, replyTiming,
  absAudioSec, localSec, elapsedSec, bass, freqBins,
  showCursor, showIsland, splitSyllables,
  wordZoom = 'medium', easingMode = 'relay', wordTrackCache = null, trackKey = 0,
  glowCache, staticMode, standalone = true
}) {
  const s = createScale(W, H);
  const meta = getTrackMeta(track);

  // Deep obsidian workspace + two faint atmospheric blooms
  ctx.fillStyle = '#0d0e12';
  ctx.fillRect(0, 0, W, H);
  drawBgAura(ctx, W, H, 0.24, 0.72, Math.max(W, H) * 0.48, '#1e3252', 0.42);
  drawBgAura(ctx, W, H, 0.72, 0.52, Math.max(W, H) * 0.42, '#133a34', 0.28);

  const panP = staticMode ? 1 : seg(localSec, 0, 0.44, EASE_UI_SNAPPY);
  const float = staticMode ? { x: 0, y: 0, rot: 0 } : sampleAmbientFloat(elapsedSec + 2.0, { ampX: s(2.5), ampY: s(3.5), ampRot: 0.003, speed: 0.75 });
  const basePanX = isReply ? lerp(s(22), 0, panP) : lerp(-s(18), 0, panP);
  const basePanY = isReply ? lerp(s(18), 0, panP) : 0;

  let camX = basePanX;
  let camY = basePanY;
  let camScale = staticMode ? 1 : 1 + bass * 0.008;
  let camRot = 0;

  const wzStr = staticMode ? 0 : resolveWordZoomStrength(wordZoom);
  const activeLay = isReply ? replyLayout : promptLayout;
  const activeTim = isReply ? replyTiming : promptTiming;
  if (wzStr > 0 && activeLay && activeTim) {
    const trKey = `${isReply ? 'r' : 'p'}_${trackKey}`;
    let track = wordTrackCache?.get(trKey);
    if (!track) {
      let words = [];
      let baseX = W * 0.5;
      let baseYPos = H * 0.5;
      if (isReply) {
        const lx = Math.round(W * 0.14);
        const by = Math.round(H * 0.52 - activeLay.totalH * 0.5);
        words = collectLayoutWords(activeLay, {
          x0: lx, y0: by, align: 'left',
          startSec: activeTim.startSec, endSec: activeTim.endSec
        });
      } else {
        const rightEdge = W - Math.round(s(44));
        const pPadX = Math.round(s(22));
        const pPadY = Math.round(s(14));
        const maxBubW = Math.round(W * 0.72);
        const pScale = clamp(s(24) / Math.max(12, activeLay.fontSize || s(24)), 0.45, 1.0);
        const raw = collectLayoutWords(activeLay, {
          x0: 0, y0: Math.round(H * 0.28) + pPadY, align: 'left',
          startSec: activeTim.startSec, endSec: activeTim.endSec,
          scale: pScale
        });
        let maxR = 0;
        words = raw.map((wd) => {
          const relLeft = wd.x - wd.w * 0.5;
          maxR = Math.max(maxR, relLeft + wd.w);
          const bwAt = clamp(Math.ceil(maxR + pPadX * 2), Math.round(s(88)), maxBubW);
          return { ...wd, x: rightEdge - bwAt + pPadX + relLeft + wd.w * 0.5 };
        });
        baseX = rightEdge - maxBubW * 0.4;
        baseYPos = Math.round(H * 0.34);
      }
      track = buildWordCameraTrack(words, {
        W, H,
        lineStartSec: activeTim.startSec,
        lineEndSec: activeTim.endSec,
        baseX,
        baseY: baseYPos,
        baseZoom: 1.0,
        minZoom: isReply ? 1.26 : 1.24,
        maxZoom: isReply ? 1.60 : 1.54,
        targetWidthFrac: 0.28,
        strength: wzStr,
        easingMode,
        tiltAmp: isReply ? 0.016 : 0.014,
        lastWordBoost: isReply ? 0.08 : 0.04,
        seed: Number(trackKey) || 0
      });
      wordTrackCache?.set(trKey, track);
    }
    const cam = sampleWordCameraTransform(track, absAudioSec, W, H, {
      anchorX: 0.50,
      anchorY: isReply ? 0.50 : 0.44,
      panWeight: isReply ? 0.86 : 0.80,
      panWeightY: 0.74,
      edgeMarginX: W * 0.16,
      edgeMarginY: H * 0.14
    });
    camX = cam.x + basePanX * 0.35;
    camY = cam.y + basePanY * 0.35;
    camScale = cam.scale + bass * 0.008;
    camRot = cam.rot;
  }

  ctx.save();
  applyCamera(ctx, W, H, {
    x: camX + float.x,
    y: camY + float.y,
    scale: camScale,
    rot: camRot + float.rot
  });

  if (!isReply) {
    // --- PROMPT MODE (right-aligned dark pill + subtle header) ---
    const headY = Math.round(s(92));
    ctx.font = `600 ${Math.round(s(15.5))}px ${FONT_BODY}`;
    ctx.fillStyle = 'rgba(232,235,242,0.82)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(truncateText(ctx, `${meta.title} - ${meta.artist}`, W * 0.62), Math.round(s(36)), headY);

    const avSz = Math.round(s(42));
    const avX = W - Math.round(s(36)) - avSz;
    const ringG = ctx.createLinearGradient(avX, headY - avSz * 0.5, avX + avSz, headY + avSz * 0.5);
    ringG.addColorStop(0, '#f59e0b');
    ringG.addColorStop(0.5, '#10b981');
    ringG.addColorStop(1, '#3b82f6');
    ctx.strokeStyle = ringG;
    ctx.lineWidth = Math.max(1.8, s(2.2));
    ctx.beginPath();
    ctx.arc(avX + avSz * 0.5, headY, avSz * 0.5 + s(3), 0, Math.PI * 2);
    ctx.stroke();
    drawCoverArt(ctx, coverImg, avX, headY - avSz * 0.5, avSz, avSz * 0.5, 'rgba(255,255,255,0.12)');

    const tw = evalTypewriterProgress(promptLayout, absAudioSec, promptTiming.startSec, promptTiming.endSec, splitSyllables);
    const enter = staticMode ? 1 : spring01(Math.max(0, localSec + 0.02), { stiffness: 280, damping: 24 });
    drawPromptBubble(ctx, {
      x: W - Math.round(s(44)),
      y: Math.round(H * 0.28 + (1 - enter) * s(18)),
      text: tw.text || String(promptItem?.text || ''),
      maxW: Math.round(W * 0.72),
      fontSz: Math.round(s(24)),
      s,
      progress: staticMode ? 1 : tw.progress,
      elapsedSec,
      showCaret: !staticMode,
      alpha: clamp(enter * 1.4, 0, 1)
    });
  } else {
    // --- REPLY MODE (peeking previous prompt top-right + sparkle + blue cursor drag selection) ---
    if (promptItem && String(promptItem.text || '').trim()) {
      const peekX = W + Math.round(s(56));
      const peekY = Math.round(s(66)) - (1 - panP) * s(16);
      drawPromptBubble(ctx, {
        x: peekX,
        y: peekY,
        text: String(promptItem.text || '').trim(),
        maxW: Math.round(W * 0.52),
        fontSz: Math.round(s(19)),
        s,
        progress: 1,
        alpha: 0.78
      });
    }

    const leftX = Math.round(W * 0.14);
    const maxW = Math.round(W * 0.72);
    const baseY = Math.round(H * 0.52 - replyLayout.totalH * 0.5);
    const enter = staticMode ? 1 : seg(localSec, 0, 0.28, EASE_OUT);

    // Sparkle assistant badge above reply text
    const spR = Math.round(s(19));
    drawSparkleBadge(ctx, leftX + spR, baseY - Math.round(s(42)), spR, glowCache, s);

    // Identify trailing highlight target span (last logical row's trailing 1-3 words)
    const rows = replyLayout.rows || [];
    const lastRi = rows.length - 1;
    const lastRow = rows[lastRi] || [];
    let selStartCi = 0;
    if (lastRow.length >= 2) {
      // Group logical word starts on the last row
      const wordStarts = [];
      for (let ci = 0; ci < lastRow.length; ci++) {
        if (ci === 0 || !lastRow[ci].joinPrev) wordStarts.push(ci);
      }
      if (wordStarts.length >= 2) {
        selStartCi = wordStarts[Math.max(1, wordStarts.length - Math.min(3, wordStarts.length - 1))];
      }
    }

    // Compute exact bounding box of the highlight span on lastRow
    let selX0 = leftX;
    let selX1 = leftX;
    const selCy = baseY + lastRi * replyLayout.lineH + replyLayout.lineH * 0.5;
    if (lastRow.length) {
      let cx = leftX;
      for (let ci = 0; ci < lastRow.length; ci++) {
        if (ci > 0 && !lastRow[ci].joinPrev) cx += replyLayout.gap;
        if (ci === selStartCi) selX0 = cx;
        cx += lastRow[ci].w;
        selX1 = cx;
      }
    }

    const lineDur = Math.max(0.4, replyTiming.endSec - replyTiming.startSec);
    const firstSelTok = lastRow[selStartCi];
    const selStartT = Number.isFinite(firstSelTok?.startSec)
      ? Math.max(replyTiming.startSec + lineDur * 0.28, firstSelTok.startSec - 0.04)
      : replyTiming.startSec + lineDur * 0.42;
    const selDur = clamp(lineDur * 0.36, 0.22, 0.65);
    const dragP = staticMode ? 1 : seg(absAudioSec, selStartT, selDur, EASE_UI_SNAPPY);
    const padSelX = Math.round(s(6));
    const padSelY = Math.round(replyLayout.fontSize * 0.64);
    const curSelW = Math.max(0, (selX1 - selX0) * dragP);

    // Draw glowing blue drag selection box behind text
    if (curSelW > 2 && lastRow.length) {
      const rx = selX0 - padSelX;
      const ry = selCy - padSelY;
      const rw = curSelW + padSelX * 2;
      const rh = padSelY * 2;
      const rr = Math.round(s(7));
      if (glowCache) {
        const wb = Math.max(40, Math.round(rw / 20) * 20);
        const gsp = glowCache.getRectGlow(`ai_sel_${wb}_${rh}`, wb, rh, rr, 'rgba(42,118,255,0.68)', Math.round(s(28)), 0, 0.34);
        glowCache.drawGlow(ctx, gsp, rx + (rw - wb) * 0.5, ry, 0.92 * dragP);
      }
      roundRectPath(ctx, rx, ry, rw, rh, rr);
      ctx.fillStyle = '#2b6ef5';
      ctx.fill();
    }

    // Draw reply text progressively (word/syllable reveal)
    ctx.save();
    ctx.font = replyLayout.fontStr;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      let cx = leftX;
      const cy = baseY + ri * replyLayout.lineH + replyLayout.lineH * 0.5;
      for (let ci = 0; ci < row.length; ci++) {
        const tk = row[ci];
        if (ci > 0 && !tk.joinPrev) cx += replyLayout.gap;
        const ws = Number.isFinite(tk.startSec) ? tk.startSec : replyTiming.startSec;
        const p = staticMode ? 1 : seg(absAudioSec, ws - 0.04, splitSyllables ? 0.14 : 0.20, EASE_OUT);
        if (p > 0.01) {
          ctx.globalAlpha = clamp(p, 0, 1);
          ctx.fillStyle = '#f8f9fc';
          ctx.fillText(tk.text, cx, cy);
        }
        cx += tk.w;
      }
    }
    ctx.restore();

    // 5 crisp minimal action icons below reply
    const iconsP = staticMode ? 1 : seg(localSec, 0.18, 0.30, EASE_OUT);
    drawActionIcons(ctx, leftX, baseY + replyLayout.totalH + Math.round(s(28)), s, iconsP * enter);

    // Optional cursor dragging the right edge of the blue selection
    if (showCursor && lastRow.length) {
      const targetX = selX0 + curSelW + padSelX * 0.6;
      const targetY = selCy + padSelY * 0.38;
      if (staticMode) {
        drawCursor(ctx, { x: targetX, y: targetY, size: s(28), press: 0, ripple: 0, isLight: false, alpha: 0.96 });
      } else {
        const curA = seg(absAudioSec, selStartT - 0.14, 0.14);
        const glideP = seg(absAudioSec, selStartT - 0.16, 0.16, EASE_OUT);
        if (curA > 0.01) {
          const cxCur = dragP > 0.01 ? targetX : lerp(selX0 - s(24), selX0, glideP);
          const cyCur = dragP > 0.01 ? targetY : lerp(selCy + s(32), targetY, glideP);
          drawCursor(ctx, { x: cxCur, y: cyCur, size: s(28), press: dragP > 0.02 && dragP < 0.96 ? 0.55 : 0, ripple: 0, isLight: false, alpha: curA });
        }
      }
    }
  }

  ctx.restore();

  if (standalone && showIsland) {
    drawStatusIsland(ctx, {
      W, H, coverImg,
      bass: staticMode ? 0.24 : bass,
      freqBins: staticMode ? null : freqBins,
      elapsedSec,
      lightMix: 0,
      idle: false
    });
  }
}

export function renderStatic(ctx, env) {
  const { W, H, coverImg, track, lines = [], options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const showCursor = options.showCursor !== false;
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';

  const items = normalizeLines(lines, meta.title);
  const promptItem = items.length >= 2 ? items[0] : null;
  const replyItem = items.length >= 2 ? items[1] : items[0];
  const replyLayout = buildLyricRows(ctx, replyItem, {
    maxW: Math.round(W * 0.72),
    maxLines: 3,
    baseFontSize: Math.round(s(36)),
    minFontSize: Math.round(s(22)),
    weight: '600',
    fontFamily: FONT_BODY,
    splitSyllables
  });

  const glowCache = createGlowCache();
  renderAiFrame(ctx, {
    W, H, coverImg, track,
    isReply: true,
    promptItem,
    promptLayout: null,
    promptTiming: { startSec: 0, endSec: 2 },
    replyItem,
    replyLayout,
    replyTiming: { startSec: 2, endSec: 5 },
    absAudioSec: 10, localSec: 3, elapsedSec: 1.5, bass: 0.2, freqBins: null,
    showCursor, showIsland, splitSyllables,
    glowCache, staticMode: true, standalone
  });
  glowCache.dispose();
}

export function createSession(env) {
  const { W, H, coverImg, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const mode = options.mode || 'dialog'; // 'dialog' | 'reply'
  const showCursor = options.showCursor !== false;
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';
  const wordZoom = options.wordZoom ?? 'medium';
  const easingMode = options.easing || 'relay';

  const norm = normalizeLines(items, meta.title);
  const timings = buildLineTimings(norm, clipStart, clipDur, hasTiming);
  const glowCache = createGlowCache();
  const layouts = new Map();
  const wordTrackCache = new Map();

  function getLayout(ctx, idx) {
    if (layouts.has(idx)) return layouts.get(idx);
    const lay = buildLyricRows(ctx, norm[idx], {
      maxW: Math.round(W * 0.72),
      maxLines: 3,
      baseFontSize: Math.round(s(36)),
      minFontSize: Math.round(s(22)),
      weight: '600',
      fontFamily: FONT_BODY,
      splitSyllables
    });
    layouts.set(idx, lay);
    return lay;
  }

  return {
    draw(ctx, frame) {
      const absSec = frame.absAudioSec ?? clipStart;
      const idx = findActiveLineIndex(timings, absSec);
      const isReply = mode === 'reply' || norm.length === 1 || idx % 2 === 1;
      const promptIdx = isReply ? (idx > 0 ? idx - 1 : -1) : idx;
      const timing = timings[idx];

      renderAiFrame(ctx, {
        W, H, coverImg, track,
        isReply,
        promptItem: promptIdx >= 0 ? norm[promptIdx] : null,
        promptLayout: promptIdx >= 0 ? getLayout(ctx, promptIdx) : null,
        promptTiming: promptIdx >= 0 ? timings[promptIdx] : { startSec: 0, endSec: 2 },
        replyItem: norm[idx],
        replyLayout: getLayout(ctx, idx),
        replyTiming: timing,
        absAudioSec: absSec,
        localSec: absSec - timing.startSec,
        elapsedSec: frame.elapsedSec ?? 0,
        bass: frame.bass ?? 0,
        freqBins: frame.freqBins ?? null,
        showCursor, showIsland, splitSyllables,
        wordZoom, easingMode, wordTrackCache, trackKey: idx,
        glowCache, staticMode: false, standalone
      });
    },
    dispose() {
      glowCache.dispose();
      layouts.clear();
      wordTrackCache.clear();
    }
  };
}

export function createSegment(segEnv) {
  const { item, prevItems = [], startSec = 0, endSec = 3, options = {} } = segEnv;
  const prev = Array.isArray(prevItems) && prevItems.length ? [prevItems[prevItems.length - 1]] : [];
  return createSession({
    ...segEnv,
    items: [...prev, item || { text: '' }],
    clipStart: prev.length ? Math.max(0, startSec - 1.5) : startSec,
    clipDur: Math.max(1.2, endSec - startSec + (prev.length ? 1.5 : 0)),
    options: { ...options, mode: 'reply' },
    standalone: false
  });
}

export default { id: 'ui_ai_reply', name: 'UI Balasan', wordSyncedOnly: false, isMograph: true, verifiedOnly: true, renderStatic, createSegment, createSession };
