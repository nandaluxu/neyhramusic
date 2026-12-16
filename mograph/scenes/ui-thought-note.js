/* Scene: UI Pikiran — circular cover avatar with floating dark thought bubble, accented final word & bottom pill bar */
import { clamp, spring01, EASE_UI_SNAPPY, EASE_OUT } from '../core/easing.js';
import { seg, buildLineTimings } from '../core/timeline.js';
import { hexToRgba } from '../core/color.js';
import { FONT_DISPLAY, FONT_BODY, createScale, drawCoverArt, truncateText, getTrackMeta, roundRectPath } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { sampleAmbientFloat, applyCamera, resolveWordZoomStrength, collectLayoutWords, buildWordCameraTrack, sampleWordCameraTransform } from '../core/camera.js';
import {
  createGlowCache,
  drawStatusIsland,
  findActiveLineIndex,
  normalizeLines
} from '../ui/status-island.js';

function drawNoteBadge(ctx, cx, cy, r, glowCache, s) {
  if (glowCache) {
    const sh = glowCache.getCircleGlow('tn_nb', Math.round(r * 2), 'rgba(20,24,36,0.22)', Math.round(s(14)), Math.round(s(6)), 0.45);
    glowCache.drawGlow(ctx, sh, cx - r, cy - r, 1);
  }
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, '#ffd452');
  g.addColorStop(1, '#ff9f43');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(2, s(3.2));
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // Minimal eighth-note vector icon inside badge (crisp across all OS/browsers)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#1b1408';
  ctx.beginPath();
  ctx.ellipse(-r * 0.14, r * 0.22, r * 0.21, r * 0.15, -0.35, 0, Math.PI * 2);
  ctx.fill();
  roundRectPath(ctx, r * 0.01, -r * 0.34, r * 0.12, r * 0.56, r * 0.05);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(r * 0.06, -r * 0.34);
  ctx.quadraticCurveTo(r * 0.38, -r * 0.24, r * 0.30, 0.02 * r);
  ctx.quadraticCurveTo(r * 0.24, -r * 0.14, r * 0.08, -r * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBottomInputPill(ctx, { W, y, s, title, bass, elapsedSec, glowCache }) {
  const pillW = Math.round(W * 0.78);
  const pillH = Math.round(s(64));
  const pillX = Math.round((W - pillW) * 0.5);
  const r = pillH * 0.5;

  ctx.save();
  ctx.translate(W * 0.5, y + pillH * 0.5);
  ctx.rotate(0.028);
  ctx.translate(-W * 0.5, -(y + pillH * 0.5));

  if (glowCache) {
    const sh = glowCache.getRectGlow(`tn_bp_${pillW}`, pillW, pillH, r, 'rgba(15,25,48,0.28)', Math.round(s(22)), Math.round(s(8)), 0.32);
    glowCache.drawGlow(ctx, sh, pillX, y, 1);
  }

  roundRectPath(ctx, pillX, y, pillW, pillH, r);
  ctx.fillStyle = '#191a1f';
  ctx.fill();
  ctx.lineWidth = Math.max(1, s(1.1));
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.stroke();

  const cy = y + pillH * 0.5;
  // Plus icon
  const px = pillX + Math.round(s(28));
  ctx.strokeStyle = 'rgba(240,242,248,0.82)';
  ctx.lineWidth = Math.max(1.8, s(2.2));
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px - s(7), cy); ctx.lineTo(px + s(7), cy);
  ctx.moveTo(px, cy - s(7)); ctx.lineTo(px, cy + s(7));
  ctx.stroke();

  // Generic prompt label
  ctx.font = `500 ${Math.round(s(17))}px ${FONT_BODY}`;
  ctx.fillStyle = 'rgba(220,224,234,0.78)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, title || 'Catatan Lirik', pillW - s(160)), px + Math.round(s(22)), cy + 0.5);

  // Mic circle button
  const micCx = pillX + pillW - Math.round(s(84));
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(micCx, cy, s(17), 0, Math.PI * 2);
  ctx.fill();
  roundRectPath(ctx, micCx - s(3.6), cy - s(7.5), s(7.2), s(11), s(3.6));
  ctx.strokeStyle = 'rgba(240,242,248,0.86)';
  ctx.lineWidth = Math.max(1.4, s(1.7));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(micCx, cy + s(1), s(6.5), 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Wave pill button (rightmost)
  const wavCx = pillX + pillW - Math.round(s(34));
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.arc(wavCx, cy, s(19), 0, Math.PI * 2);
  ctx.fill();
  for (let i = -1; i <= 1; i++) {
    const h = s(i === 0 ? 15 : 9) * (0.85 + 0.25 * Math.sin(elapsedSec * 6.2 + i * 1.4) + bass * 0.25);
    roundRectPath(ctx, wavCx + i * s(5.5) - s(1.4), cy - h * 0.5, s(2.8), h, s(1.4));
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  ctx.restore();
}

function renderThoughtFrame(ctx, {
  W, H, isSq, th, coverImg, track,
  item, layout, timing,
  absAudioSec, localSec, elapsedSec, bass, freqBins,
  accentPop, showIsland, splitSyllables,
  wordZoom = 'medium', easingMode = 'relay', wordTrackCache = null, trackKey = 0,
  glowCache, staticMode, standalone = true
}) {
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const lineDur = Math.max(0.35, timing.endSec - timing.startSec);

  // Crisp bright paper-white studio canvas
  ctx.fillStyle = '#f8f9fb';
  ctx.fillRect(0, 0, W, H);

  const float = staticMode ? { x: 0, y: 0, rot: 0 } : sampleAmbientFloat(elapsedSec + 1.1, { ampX: s(3), ampY: s(4), ampRot: 0.003, speed: 0.9 });
  const avDiam = Math.round(s(isSq ? 298 : 340));
  const avCx = W * 0.5;
  const avCy = Math.round(H * (isSq ? 0.585 : 0.56));
  const padX = Math.round(s(36));
  const padY = Math.round(s(22));
  const bubW = clamp(Math.ceil(layout.widest + padX * 2), Math.round(s(210)), Math.round(W * 0.86));
  const bubH = clamp(Math.ceil(layout.totalH + padY * 2), Math.round(s(90)), Math.round(s(isSq ? 168 : 196)));
  const bubR = Math.round(Math.min(bubH * 0.40, s(32)));
  const bubCx = W * 0.5;
  const bubBotY = avCy - avDiam * 0.5 - Math.round(s(30));
  const bubY = Math.max(Math.round(s(74)), bubBotY - bubH);
  const bubX = Math.round(bubCx - bubW * 0.5);

  let camX = 0;
  let camY = 0;
  let camScale = staticMode ? 1 : 1 + bass * 0.012;
  let camRot = 0;

  const wzStr = staticMode ? 0 : resolveWordZoomStrength(wordZoom);
  if (wzStr > 0 && layout) {
    let track = wordTrackCache?.get(trackKey);
    if (!track) {
      const words = collectLayoutWords(layout, {
        x0: bubCx,
        y0: bubY + (bubH - layout.totalH) * 0.5,
        align: 'center',
        startSec: timing.startSec,
        endSec: timing.endSec,
        pivotX: bubCx,
        pivotY: bubY + bubH * 0.5,
        rot: -0.028
      });
      track = buildWordCameraTrack(words, {
        W, H,
        lineStartSec: timing.startSec,
        lineEndSec: timing.endSec,
        baseX: W * 0.5,
        baseY: H * 0.5,
        baseZoom: 1.0,
        minZoom: 1.28,
        maxZoom: 1.62,
        targetWidthFrac: 0.28,
        strength: wzStr,
        easingMode,
        tiltAmp: 0.018,
        lastWordBoost: 0.14,
        seed: Number(trackKey) || 0
      });
      wordTrackCache?.set(trackKey, track);
    }
    const cam = sampleWordCameraTransform(track, absAudioSec, W, H, {
      anchorX: 0.50,
      anchorY: 0.46,
      panWeight: 0.86,
      panWeightY: 0.76,
      edgeMarginX: W * 0.14,
      edgeMarginY: H * 0.12
    });
    camX = cam.x;
    camY = cam.y;
    camScale = cam.scale + bass * 0.010;
    camRot = cam.rot;
  }

  ctx.save();
  applyCamera(ctx, W, H, {
    x: camX + float.x,
    y: camY + float.y,
    scale: camScale,
    rot: camRot + float.rot
  });

  // Large circular cover avatar with white ring & soft diffused drop shadow
  const avEnter = staticMode ? 1 : spring01(Math.max(0, localSec + 0.06), { stiffness: 220, damping: 22 });
  const avSc = staticMode ? 1 : 0.95 + 0.05 * avEnter;
  ctx.save();
  ctx.translate(avCx, avCy);
  ctx.scale(avSc, avSc);
  ctx.translate(-avCx, -avCy);

  if (glowCache) {
    const ringSh = glowCache.getCircleGlow(`tn_av_${avDiam}`, avDiam + s(20), 'rgba(24,28,38,0.16)', Math.round(s(32)), Math.round(s(14)), 0.30);
    glowCache.drawGlow(ctx, ringSh, avCx - (avDiam + s(20)) * 0.5, avCy - (avDiam + s(20)) * 0.5, 1);
  }
  ctx.beginPath();
  ctx.arc(avCx, avCy, avDiam * 0.5 + s(11), 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  drawCoverArt(ctx, coverImg, avCx - avDiam * 0.5, avCy - avDiam * 0.5, avDiam, avDiam * 0.5, '#d6dae2', '#646b7a');

  // Floating music-note badge on lower-left edge of circle
  const badgeBob = staticMode ? 0 : Math.sin(elapsedSec * 2.8) * s(4);
  drawNoteBadge(ctx, avCx - avDiam * 0.42, avCy + avDiam * 0.34 + badgeBob, Math.round(s(32)), glowCache, s);
  ctx.restore();

  // Thought bubble pill hovering above the avatar
  const bubEnter = staticMode ? 1 : spring01(Math.max(0, localSec + 0.02), { stiffness: 300, damping: 23 });
  // Bubble geometry computed above for camera target framing

  ctx.save();
  ctx.translate(bubCx, bubY + bubH * 0.5 + (1 - bubEnter) * s(18));
  ctx.rotate(-0.028);
  const bSc = staticMode ? 1 : 0.90 + 0.10 * bubEnter;
  ctx.scale(bSc, bSc);
  ctx.translate(-bubCx, -(bubY + bubH * 0.5));

  if (glowCache) {
    const bSh = glowCache.getRectGlow(`tn_bb_${Math.round(bubW / 24) * 24}_${Math.round(bubH / 16) * 16}`, bubW, bubH, bubR, 'rgba(16,18,26,0.22)', Math.round(s(26)), Math.round(s(12)), 0.32);
    glowCache.drawGlow(ctx, bSh, bubX, bubY, 1);
  }
  roundRectPath(ctx, bubX, bubY, bubW, bubH, bubR);
  ctx.fillStyle = '#1b1c20';
  ctx.fill();

  // Two descending thought dots under left-center of bubble
  const dot1X = bubX + bubW * 0.24;
  const dot1Y = bubY + bubH + Math.round(s(14));
  ctx.fillStyle = '#1b1c20';
  ctx.beginPath();
  ctx.arc(dot1X, dot1Y, s(8.5), 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(dot1X - s(16), dot1Y + s(18), s(4.8), 0, Math.PI * 2);
  ctx.fill();

  // Centered progressive word/syllable text inside bubble, with accented final word
  const tokens = layout.tokens || [];
  // Identify index of the last logical word (all trailing joinPrev tokens belong to it)
  let lastWordStartIdx = tokens.length > 0 ? tokens.length - 1 : -1;
  while (lastWordStartIdx > 0 && tokens[lastWordStartIdx]?.joinPrev) {
    lastWordStartIdx--;
  }
  const hasMultipleWords = lastWordStartIdx > 0;
  const lastTok = tokens[tokens.length - 1];
  const lastStart = Number.isFinite(tokens[lastWordStartIdx]?.startSec) ? tokens[lastWordStartIdx].startSec : timing.startSec + lineDur * 0.65;
  const lastEnd = Number.isFinite(lastTok?.endSec) ? lastTok.endSec : timing.endSec;
  const lastMid = (lastStart + lastEnd) * 0.5;

  let accentCol = '#ffffff';
  let accentGlow = null;
  if (accentPop === 'redgreen') {
    const flipGreen = !staticMode && absAudioSec >= lastMid;
    accentCol = flipGreen ? '#2ee84a' : '#ff2e2e';
    accentGlow = flipGreen ? 'rgba(46,232,74,0.82)' : 'rgba(255,46,46,0.82)';
  } else if (accentPop === 'blue') {
    accentCol = '#3b90ff';
    accentGlow = 'rgba(59,144,255,0.82)';
  } else if (accentPop === 'theme') {
    accentCol = (th?.accent && th.accent !== '#161513') ? th.accent : '#56c8ff';
    accentGlow = hexToRgba(accentCol, 0.78);
  }

  const ty0 = bubY + (bubH - layout.totalH) * 0.5;
  for (let ri = 0; ri < layout.rows.length; ri++) {
    const row = layout.rows[ri];
    const rw = layout.rowWidths[ri] || layout.widest;
    let cx = bubCx - rw * 0.5;
    const cy = ty0 + ri * layout.lineH + layout.lineH * 0.5;
    for (let ci = 0; ci < row.length; ci++) {
      const tk = row[ci];
      if (ci > 0 && !tk.joinPrev) cx += layout.gap;
      const ws = Number.isFinite(tk.startSec) ? tk.startSec : timing.startSec;
      const p = staticMode ? 1 : seg(absAudioSec, ws - 0.03, splitSyllables ? 0.14 : 0.18, EASE_OUT);
      if (p > 0.01) {
        const isLastWord = (hasMultipleWords || tokens.length === 1) && tk.index >= lastWordStartIdx;
        const fill = isLastWord ? accentCol : '#ffffff';
        ctx.save();
        ctx.globalAlpha *= p;
        const lift = staticMode ? 0 : (1 - p) * s(6);
        if (isLastWord && accentGlow && glowCache) {
          const gKey = `tn_tg_${tk.text}_${layout.fontSize}_${accentCol}`;
          const gsp = glowCache.getTextGlow(gKey, tk.text, layout.fontStr, layout.fontSize, tk.w, accentGlow, Math.round(s(14)));
          glowCache.drawGlow(ctx, gsp, cx, cy - gsp.lh * 0.5 + gsp.pad + lift, 0.92 * p);
        }
        ctx.font = layout.fontStr;
        ctx.fillStyle = fill;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tk.text, cx, cy + lift);
        ctx.restore();
      }
      cx += tk.w;
    }
  }
  ctx.restore();

  // Peeking dark bottom input pill bar
  const barY = H - Math.round(s(isSq ? 52 : 76));
  const barEnter = staticMode ? 1 : seg(localSec, 0.06, 0.34, EASE_UI_SNAPPY);
  drawBottomInputPill(ctx, {
    W,
    y: barY + (1 - barEnter) * s(28),
    s,
    title: meta.title,
    bass: staticMode ? 0.25 : bass,
    elapsedSec,
    glowCache
  });

  ctx.restore();

  if (standalone && showIsland) {
    drawStatusIsland(ctx, {
      W, H, coverImg,
      bass: staticMode ? 0.25 : bass,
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
  const accentPop = options.accentPop || 'redgreen';
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';

  const item = normalizeLines(lines, meta.title)[0];
  const layout = buildLyricRows(ctx, item, {
    maxW: Math.round(W * 0.72),
    maxLines: 3,
    baseFontSize: Math.round(s(40)),
    minFontSize: Math.round(s(22)),
    weight: '800',
    fontFamily: FONT_DISPLAY,
    splitSyllables
  });

  const glowCache = createGlowCache();
  renderThoughtFrame(ctx, {
    W, H, isSq, th, coverImg, track,
    item, layout, timing: { startSec: 0, endSec: 2.4 },
    absAudioSec: 5, localSec: 2, elapsedSec: 1.4, bass: 0.22, freqBins: null,
    accentPop, showIsland, splitSyllables,
    glowCache, staticMode: true, standalone
  });
  glowCache.dispose();
}

export function createSession(env) {
  const { W, H, isSq, th, coverImg, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const accentPop = options.accentPop || 'redgreen';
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
      baseFontSize: Math.round(s(40)),
      minFontSize: Math.round(s(22)),
      weight: '800',
      fontFamily: FONT_DISPLAY,
      splitSyllables
    });
    layouts.set(idx, lay);
    return lay;
  }

  return {
    draw(ctx, frame) {
      const absSec = frame.absAudioSec ?? clipStart;
      const idx = findActiveLineIndex(timings, absSec);
      const timing = timings[idx];
      renderThoughtFrame(ctx, {
        W, H, isSq, th, coverImg, track,
        item: norm[idx],
        layout: getLayout(ctx, idx),
        timing,
        absAudioSec: absSec,
        localSec: absSec - timing.startSec,
        elapsedSec: frame.elapsedSec ?? 0,
        bass: frame.bass ?? 0,
        freqBins: frame.freqBins ?? null,
        accentPop, showIsland, splitSyllables,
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
  const { item, startSec = 0, endSec = 3 } = segEnv;
  return createSession({
    ...segEnv,
    items: [item || { text: '' }],
    clipStart: startSec,
    clipDur: Math.max(1.2, endSec - startSec),
    standalone: false
  });
}

export default { id: 'ui_thought_note', name: 'UI Pikiran', wordSyncedOnly: false, isMograph: true, verifiedOnly: true, renderStatic, createSegment, createSession };
