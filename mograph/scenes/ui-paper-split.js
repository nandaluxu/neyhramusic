/* Scene: UI Kertas — editorial torn-paper split photo + floating polaroid + yellow-highlighted lyric sheet */
import { clamp, lerp, EASE_UI_SNAPPY, EASE_OUT } from '../core/easing.js';
import { seg, buildLineTimings } from '../core/timeline.js';
import { FONT_DISPLAY, FONT_BODY, createScale, drawCoverArt, truncateText, getTrackMeta, roundRectPath } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { sampleAmbientFloat, applyCamera, resolveWordZoomStrength, collectLayoutWords, buildWordCameraTrack, evalWordCameraTrack, frameWorldPoint } from '../core/camera.js';
import {
  drawCoverRect,
  createGlowCache,
  drawStatusIsland,
  evalLineWordProgress,
  findActiveLineIndex,
  normalizeLines
} from '../ui/status-island.js';

// Deterministic organic torn-paper deckle offsets along the vertical seam
const TEAR_OFFSETS = [0, 8, -5, 11, 2, -9, 6, 13, -3, 7, -10, 4, 12, -2, 8, -7, 10, 1, -8, 9, -4, 11, 3, -6, 5, 0];

function traceTornEdge(ctx, W, H, s, seamFrac = 0.50) {
  const steps = TEAR_OFFSETS.length - 1;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const baseX = W * (seamFrac + (t - 0.5) * -0.025);
    const x = baseX + s(TEAR_OFFSETS[i]);
    const y = -s(20) + t * (H + s(40));
    pts.push([x, y]);
  }
  return pts;
}

function resolveHighlightColor(choice, th) {
  if (choice === 'green') return '#c8ff52';
  if (choice === 'blue') return '#8ce0ff';
  if (choice === 'pink') return '#ff9ee2';
  if (choice === 'theme') return (th?.accent && th.accent !== '#161513' && th.accent !== '#ffffff') ? th.accent : '#eaff38';
  return '#eaff38';
}

function drawPolaroid(ctx, { x, y, size, coverImg, artist, glowCache, s }) {
  const pad = Math.round(size * 0.08);
  const botPad = Math.round(size * 0.24);
  const w = size;
  const h = size - pad + botPad;
  const r = Math.round(s(4));

  ctx.save();
  ctx.translate(x + w * 0.5, y + h * 0.5);
  ctx.rotate(-0.072);
  ctx.translate(-(x + w * 0.5), -(y + h * 0.5));

  if (glowCache) {
    const sh = glowCache.getRectGlow(`ps_pol_${w}`, w, h, r, 'rgba(0,0,0,0.34)', Math.round(s(22)), Math.round(s(12)), 0.36);
    glowCache.drawGlow(ctx, sh, x, y, 1);
  }
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  const imgSz = w - pad * 2;
  drawCoverArt(ctx, coverImg, x + pad, y + pad, imgSz, Math.round(s(2)), '#d4d4d8', '#71717a');

  ctx.font = `500 ${Math.max(8, Math.round(s(10.5)))}px ${FONT_BODY}`;
  ctx.fillStyle = 'rgba(20,20,24,0.72)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, `${artist} ♪`, imgSz), x + w * 0.5, y + pad + imgSz + (botPad * 0.46));
  ctx.restore();
}

function renderPaperSplitFrame(ctx, {
  W, H, isSq, th, coverImg, track,
  layouts, timings, activeIdx,
  absAudioSec, elapsedSec, prog, bass, freqBins,
  highlightChoice, zoomEnabled, showIsland, splitSyllables,
  wordZoom = 'medium', easingMode = 'relay', wordTrackCache = null,
  glowCache, staticMode, standalone = true
}) {
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const hiColor = resolveHighlightColor(highlightChoice, th);

  // Full-bleed warm editorial paper canvas
  const paper = ctx.createLinearGradient(0, 0, W, H);
  paper.addColorStop(0, '#fcfcf9');
  paper.addColorStop(1, '#f7f7f0');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);

  // Sheet geometry (un-zoomed world space)
  const seamFrac = 0.49;
  const sheetX = Math.round(W * 0.535);
  const sheetW = W - sheetX - Math.round(W * 0.045);
  const headY = Math.round(s(showIsland ? 74 : 46));
  const covSz = Math.round(s(44));
  const listTop = headY + covSz + Math.round(s(34));
  const lineGap = Math.round(s(10));

  const yOffsets = [];
  let accY = 0;
  for (let i = 0; i < layouts.length; i++) {
    yOffsets.push(accY);
    accY += layouts[i].totalH + lineGap;
  }

  const safeIdx = clamp(activeIdx, 0, Math.max(0, layouts.length - 1));
  const maxListH = H - listTop - Math.round(s(32));
  let sheetScrollY = 0;
  if (accY > maxListH) {
    const target = clamp((yOffsets[safeIdx] || 0) - maxListH * 0.42, 0, accY - maxListH);
    sheetScrollY = target;
    if (!staticMode && safeIdx > 0) {
      const prevT = clamp((yOffsets[safeIdx - 1] || 0) - maxListH * 0.42, 0, accY - maxListH);
      const sp = seg(absAudioSec, timings[safeIdx].startSec - 0.1, 0.36, EASE_UI_SNAPPY);
      sheetScrollY = lerp(prevT, target, sp);
    }
  }
  const activeMidY = listTop + (yOffsets[safeIdx] || 0) - sheetScrollY + (layouts[safeIdx]?.totalH || s(24)) * 0.5;

  // Dynamic editorial zoom toward the right lyric sheet & active highlighted word
  let camScale = 1.0;
  let camX = 0;
  let camY = 0;
  let camRot = 0;
  const wzStr = staticMode ? 0 : resolveWordZoomStrength(wordZoom);

  if (!staticMode && wzStr > 0 && layouts[safeIdx]) {
    const lay = layouts[safeIdx];
    const timing = timings[safeIdx] || { startSec: 0, endSec: 2 };
    let track = wordTrackCache?.get(safeIdx);
    if (!track) {
      const words = collectLayoutWords(lay, {
        x0: sheetX,
        y0: listTop + (yOffsets[safeIdx] || 0),
        align: 'left',
        startSec: timing.startSec,
        endSec: timing.endSec
      });
      track = buildWordCameraTrack(words, {
        W, H,
        lineStartSec: timing.startSec,
        lineEndSec: timing.endSec,
        baseX: sheetX + sheetW * 0.42,
        baseY: listTop + (yOffsets[safeIdx] || 0) + lay.totalH * 0.5,
        baseZoom: zoomEnabled ? 1.18 : 1.04,
        minZoom: zoomEnabled ? 1.50 : 1.26,
        maxZoom: zoomEnabled ? 1.92 : 1.56,
        targetWidthFrac: 0.20,
        strength: wzStr,
        easingMode,
        tiltAmp: 0.012,
        lastWordBoost: 0.06,
        seed: safeIdx
      });
      wordTrackCache?.set(safeIdx, track);
    }
    const zMix = zoomEnabled ? seg(prog, 0.06, 0.34, EASE_UI_SNAPPY) : 1.0;
    const pose = evalWordCameraTrack(track, absAudioSec);
    const targetSc = pose.scale;
    const framed = frameWorldPoint(W, H, pose.x, pose.y - sheetScrollY, targetSc, pose.rot, {
      anchorX: 0.54,
      anchorY: 0.49,
      panWeight: 0.86,
      panWeightY: 0.78,
      edgeMarginX: s(18),
      edgeMarginY: s(18),
      clampPan: true
    });
    camScale = lerp(1.0, targetSc, zMix);
    camX = lerp(0, framed.x, zMix);
    camY = lerp(0, framed.y, zMix);
    camRot = lerp(0, pose.rot, zMix);
  } else if (!staticMode && zoomEnabled) {
    const zMix = seg(prog, 0.22, 0.52, EASE_UI_SNAPPY);
    camScale = lerp(1.0, 1.42, zMix);
    const focusWorldX = sheetX + sheetW * 0.50;
    const focusWorldY = clamp(activeMidY, H * 0.26, H * 0.74);
    const screenTargetX = W * 0.56;
    const screenTargetY = H * 0.48;
    camX = lerp(0, screenTargetX - W * 0.5 - camScale * (focusWorldX - W * 0.5), zMix);
    camY = lerp(0, screenTargetY - H * 0.5 - camScale * (focusWorldY - H * 0.5), zMix);
  }
  const float = staticMode ? { x: 0, y: 0, rot: 0 } : sampleAmbientFloat(elapsedSec + 0.4, { ampX: s(1.8), ampY: s(2.4), ampRot: 0.002, speed: 0.7 });

  ctx.save();
  applyCamera(ctx, W, H, {
    x: camX + float.x,
    y: camY + float.y,
    scale: camScale + (staticMode ? 0 : bass * 0.005),
    rot: camRot + float.rot
  });

  // Left vertical cover photo clipped by jagged torn-paper edge
  const seamPts = traceTornEdge(ctx, W, H, s, seamFrac);
  const bleed = Math.round(s(48));

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-bleed, -bleed);
  ctx.lineTo(seamPts[0][0], seamPts[0][1]);
  for (let i = 1; i < seamPts.length; i++) ctx.lineTo(seamPts[i][0], seamPts[i][1]);
  ctx.lineTo(-bleed, H + bleed);
  ctx.closePath();
  ctx.clip();

  const photoW = W * (seamFrac + 0.08) + bleed;
  const photoH = H + bleed * 2;
  const kb = staticMode ? 1.02 : 1.0 + 0.07 * seg(prog, 0, 1, EASE_OUT);
  drawCoverRect(ctx, coverImg, -bleed - (photoW * (kb - 1)) * 0.5, -bleed - (photoH * (kb - 1)) * 0.5, photoW * kb, photoH * kb, 0, '#3a3b40');
  // Subtle warm film tint
  ctx.fillStyle = 'rgba(28,24,20,0.08)';
  ctx.fillRect(-bleed, -bleed, photoW, photoH);
  ctx.restore();

  // Crisp subtle deckle-edge white tear highlight + shadow seam
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(seamPts[0][0] + s(2), seamPts[0][1]);
  for (let i = 1; i < seamPts.length; i++) ctx.lineTo(seamPts[i][0] + s(2), seamPts[i][1]);
  ctx.strokeStyle = 'rgba(0,0,0,0.09)';
  ctx.lineWidth = Math.max(1.5, s(3));
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(seamPts[0][0] + s(0.6), seamPts[0][1]);
  for (let i = 1; i < seamPts.length; i++) ctx.lineTo(seamPts[i][0] + s(0.6), seamPts[i][1]);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = Math.max(1, s(2));
  ctx.stroke();
  ctx.restore();

  // Floating polaroid card in bottom-left
  const polSz = Math.round(W * (isSq ? 0.25 : 0.27));
  drawPolaroid(ctx, {
    x: Math.round(W * 0.045),
    y: H - polSz - Math.round(s(isSq ? 52 : 76)),
    size: polSz,
    coverImg,
    artist: meta.artist,
    glowCache,
    s
  });

  // Right editorial lyric sheet header
  drawCoverArt(ctx, coverImg, sheetX, headY, covSz, Math.round(s(6)), '#d4d4d8', '#71717a');
  const htx = sheetX + covSz + Math.round(s(12));
  const htw = Math.max(50, sheetW - covSz - Math.round(s(12)));
  ctx.font = `800 ${Math.round(s(15.5))}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#141416';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, meta.title, htw), htx, headY + covSz * 0.34);
  ctx.font = `500 ${Math.round(s(12.5))}px ${FONT_BODY}`;
  ctx.fillStyle = 'rgba(20,20,24,0.58)';
  ctx.fillText(truncateText(ctx, meta.artist, htw), htx, headY + covSz * 0.72);

  // Subtle [Lirik] tag
  ctx.font = `700 ${Math.round(s(15))}px ${FONT_BODY}`;
  ctx.fillStyle = '#18181b';
  ctx.fillText('[Lirik]', sheetX, headY + covSz + Math.round(s(19)));

  // sheetScrollY computed above for camera target framing

  ctx.save();
  ctx.beginPath();
  ctx.rect(sheetX - s(10), listTop - s(6), sheetW + s(20), maxListH + s(16));
  ctx.clip();

  for (let i = 0; i < layouts.length; i++) {
    const lay = layouts[i];
    const ly = listTop + yOffsets[i] - sheetScrollY;
    if (ly + lay.totalH < listTop - s(24) || ly > H + s(24)) continue;
    const isActive = i === safeIdx;
    const isPast = i < safeIdx;
    const timing = timings[i] || { startSec: 0, endSec: 2 };
    const lineProg = staticMode ? (isActive ? 1 : 0) : (isActive ? evalLineWordProgress(lay, absAudioSec, timing.startSec, timing.endSec, splitSyllables) : 0);

    // Crisp editorial dark ink font (measure bold width so highlighter covers final bold glyph cleanly)
    const rowFont = `${isActive ? '700' : '500'} ${lay.fontSize}px ${FONT_BODY}`;
    ctx.font = rowFont;
    if (isActive && lineProg > 0.01) {
      const measuredW = lay.rows.map((row) => {
        const txt = row.map((tk, ci) => (ci > 0 && !tk.joinPrev ? ' ' : '') + tk.text).join('');
        return Math.min(sheetW + s(8), ctx.measureText(txt).width);
      });
      const totalW = measuredW.reduce((m, w) => m + w, 0) || 1;
      let budget = totalW * lineProg;
      for (let ri = 0; ri < lay.rows.length; ri++) {
        const rw = measuredW[ri] || 0;
        if (budget <= 0) break;
        const fillW = Math.min(rw, budget);
        budget -= rw;
        const cy = ly + ri * lay.lineH + lay.lineH * 0.5;
        const hh = Math.round(lay.fontSize * 1.22);
        const padX = Math.round(s(5));
        roundRectPath(ctx, sheetX - padX, cy - hh * 0.48, fillW + padX * 2, hh, Math.round(s(4)));
        ctx.fillStyle = hiColor;
        ctx.fill();
      }
    }
    ctx.fillStyle = isActive ? '#0d0d0f' : (isPast ? 'rgba(20,20,24,0.82)' : 'rgba(20,20,24,0.58)');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let ri = 0; ri < lay.rows.length; ri++) {
      const row = lay.rows[ri];
      const cy = ly + ri * lay.lineH + lay.lineH * 0.5;
      const rowText = row.map((tk, ci) => (ci > 0 && !tk.joinPrev ? ' ' : '') + tk.text).join('');
      ctx.fillText(rowText, sheetX, cy);
    }
  }
  ctx.restore();

  ctx.restore();

  if (standalone && showIsland) {
    drawStatusIsland(ctx, {
      W, H, coverImg,
      bass: staticMode ? 0.24 : bass,
      freqBins: staticMode ? null : freqBins,
      elapsedSec,
      lightMix: 1,
      idle: false
    });
  }
}

export function renderStatic(ctx, env) {
  const { W, H, isSq, th, coverImg, track, lines = [], options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const highlightChoice = options.highlight || 'yellow';
  const zoomEnabled = options.zoom !== false;
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';

  const items = normalizeLines(lines, meta.title);
  const sheetW = W - Math.round(W * 0.535) - Math.round(W * 0.045);
  const layouts = items.map((it) => buildLyricRows(ctx, it, {
    maxW: sheetW,
    maxLines: 3,
    baseFontSize: Math.round(s(items.length >= 7 ? 17 : 20)),
    minFontSize: Math.round(s(14)),
    weight: '500',
    fontFamily: FONT_BODY,
    splitSyllables
  }));
  const timings = buildLineTimings(items, 0, Math.max(4, items.length * 2), false);
  const activeIdx = items.length >= 2 ? Math.min(items.length - 1, Math.floor(items.length * 0.5)) : 0;

  const glowCache = createGlowCache();
  renderPaperSplitFrame(ctx, {
    W, H, isSq, th, coverImg, track,
    layouts, timings, activeIdx,
    absAudioSec: 99, elapsedSec: 1.5, prog: 0, bass: 0.2, freqBins: null,
    highlightChoice, zoomEnabled, showIsland, splitSyllables,
    glowCache, staticMode: true, standalone
  });
  glowCache.dispose();
}

export function createSession(env) {
  const { W, H, isSq, th, coverImg, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const highlightChoice = options.highlight || 'yellow';
  const zoomEnabled = options.zoom !== false;
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';
  const wordZoom = options.wordZoom ?? 'medium';
  const easingMode = options.easing || 'relay';

  const norm = normalizeLines(items, meta.title);
  const timings = buildLineTimings(norm, clipStart, clipDur, hasTiming);
  const sheetW = W - Math.round(W * 0.535) - Math.round(W * 0.045);
  const glowCache = createGlowCache();
  const wordTrackCache = new Map();
  let layouts = null;

  return {
    draw(ctx, frame) {
      if (!layouts) {
        layouts = norm.map((it) => buildLyricRows(ctx, it, {
          maxW: sheetW,
          maxLines: 3,
          baseFontSize: Math.round(s(norm.length >= 7 ? 17 : 20)),
          minFontSize: Math.round(s(14)),
          weight: '500',
          fontFamily: FONT_BODY,
          splitSyllables
        }));
      }
      const absSec = frame.absAudioSec ?? clipStart;
      const activeIdx = findActiveLineIndex(timings, absSec);
      renderPaperSplitFrame(ctx, {
        W, H, isSq, th, coverImg, track,
        layouts, timings, activeIdx,
        absAudioSec: absSec,
        elapsedSec: frame.elapsedSec ?? 0,
        prog: frame.prog ?? 0,
        bass: frame.bass ?? 0,
        freqBins: frame.freqBins ?? null,
        highlightChoice, zoomEnabled, showIsland, splitSyllables,
        wordZoom, easingMode, wordTrackCache,
        glowCache, staticMode: false, standalone
      });
    },
    dispose() {
      glowCache.dispose();
      wordTrackCache.clear();
      layouts = null;
    }
  };
}

export function createSegment(segEnv) {
  const { item, prevItems = [], startSec = 0, endSec = 3 } = segEnv;
  const prev = Array.isArray(prevItems) ? prevItems.slice(-2) : [];
  return createSession({
    ...segEnv,
    items: [...prev, item || { text: '' }],
    clipStart: prev.length ? Math.max(0, startSec - prev.length * 1.4) : startSec,
    clipDur: Math.max(1.2, endSec - startSec + prev.length * 1.4),
    standalone: false
  });
}

export default { id: 'ui_paper_split', name: 'UI Kertas', wordSyncedOnly: false, isMograph: true, verifiedOnly: true, renderStatic, createSegment, createSession };
