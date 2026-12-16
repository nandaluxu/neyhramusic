/* Scene: UI Lirik — full-bleed dark synced lyrics player with audio-bar strip & glowing active line */
import { clamp, lerp, EASE_UI_SNAPPY } from '../core/easing.js';
import { seg, buildLineTimings } from '../core/timeline.js';
import { FONT_DISPLAY, FONT_BODY, createScale, drawCoverArt, truncateText, getTrackMeta, roundRectPath } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { sampleAmbientFloat, applyCamera, resolveWordZoomStrength, collectLayoutWords, buildWordCameraTrack, evalWordCameraTrack, frameWorldPoint } from '../core/camera.js';
import { wrapPlainLines } from '../effects/text-typewriter.js';
import {
  createGlowCache,
  drawStatusIsland,
  findActiveLineIndex,
  normalizeLines
} from '../ui/status-island.js';

// Deterministic organic waveform bar envelope (40 bars)
const BAR_COUNT = 40;
const BAR_PROFILE = Array.from({ length: BAR_COUNT }, (_, i) => {
  const x = i / (BAR_COUNT - 1);
  const a = 0.36 + 0.34 * Math.abs(Math.sin(i * 1.37 + 0.4));
  const b = 0.28 * Math.abs(Math.cos(i * 2.41 - 0.7));
  const peak = (i === 18 || i === 25 || i === 31) ? 0.34 : 0;
  const env = 0.48 + 0.52 * Math.sin(x * Math.PI);
  return clamp((a + b + peak) * env, 0.14, 1.0);
});

function renderLyricPlayerFrame(ctx, {
  W, H, isSq, coverImg, track,
  layouts, timings, activeIdx,
  absAudioSec, elapsedSec, barProg, bass, freqBins,
  showGlow, showIsland, splitSyllables,
  wordZoom = 'medium', easingMode = 'relay', wordTrackCache = null,
  glowCache, staticMode, standalone = true
}) {
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const padX = Math.round(W * 0.056);
  const innerW = W - padX * 2;

  // Rich dark charcoal full-bleed backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1e1e20');
  bg.addColorStop(0.55, '#18181a');
  bg.addColorStop(1, '#121214');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Precompute vertical layout metrics so the per-word camera can track the active glowing line
  const topY = Math.round(s(showIsland ? 76 : 48));
  const covSz = Math.round(s(122));
  const covR = Math.round(s(18));
  const waveY = topY + covSz + Math.round(s(isSq ? 58 : 74));
  const listTop = waveY + Math.round(s(isSq ? 62 : 76));
  const listBot = H - Math.round(s(28));
  const listH = Math.max(120, listBot - listTop);
  const lineGap = Math.round(s(14));

  const yOffsets = [];
  let accY = 0;
  for (let i = 0; i < layouts.length; i++) {
    yOffsets.push(accY);
    accY += layouts[i].totalH + lineGap + (layouts[i].bgText ? Math.round(s(22)) : 0);
  }

  const safeIdx = clamp(activeIdx, 0, Math.max(0, layouts.length - 1));
  const anchorY = listH * 0.38;
  const desiredFor = (idx) => {
    const mid = yOffsets[idx] + layouts[idx].totalH * 0.5;
    const maxScroll = Math.max(0, accY - listH + s(24));
    return clamp(mid - anchorY, 0, maxScroll);
  };

  let scrollY = desiredFor(safeIdx);
  if (!staticMode && safeIdx > 0) {
    const tSwap = timings[safeIdx]?.startSec ?? 0;
    const sp = seg(absAudioSec, tSwap - 0.12, 0.40, EASE_UI_SNAPPY);
    scrollY = lerp(desiredFor(safeIdx - 1), desiredFor(safeIdx), sp);
  }

  const wzStr = staticMode ? 0 : resolveWordZoomStrength(wordZoom);
  ctx.save();
  if (wzStr > 0 && layouts[safeIdx]) {
    const lay = layouts[safeIdx];
    const timing = timings[safeIdx] || { startSec: 0, endSec: 2 };
    let track = wordTrackCache?.get(safeIdx);
    if (!track) {
      const words = collectLayoutWords(lay, {
        x0: padX,
        y0: listTop + yOffsets[safeIdx],
        align: 'left',
        startSec: timing.startSec,
        endSec: timing.endSec
      });
      track = buildWordCameraTrack(words, {
        W, H,
        lineStartSec: timing.startSec,
        lineEndSec: timing.endSec,
        baseX: W * 0.5,
        baseY: H * 0.54,
        baseZoom: 1.0,
        minZoom: 1.24,
        maxZoom: 1.56,
        targetWidthFrac: 0.28,
        strength: wzStr,
        easingMode,
        tiltAmp: 0.014,
        lastWordBoost: 0.06,
        seed: safeIdx
      });
      wordTrackCache?.set(safeIdx, track);
    }
    const pose = evalWordCameraTrack(track, absAudioSec);
    const camScale = pose.scale + bass * 0.008;
    const framed = frameWorldPoint(W, H, pose.x, pose.y - scrollY, camScale, pose.rot, {
      anchorX: 0.48,
      anchorY: 0.54,
      panWeight: 0.84,
      panWeightY: 0.76,
      edgeMarginX: W * 0.16,
      edgeMarginY: H * 0.14
    });
    const float = sampleAmbientFloat(elapsedSec + 1.6, { ampX: s(2), ampY: s(2.5), ampRot: 0.0025, speed: 0.75 });
    applyCamera(ctx, W, H, {
      x: framed.x + float.x,
      y: framed.y + float.y,
      scale: camScale,
      rot: pose.rot + float.rot
    });
  }

  // Top track metadata row (cover art + stacked bold title + muted artist)
  if (glowCache) {
    const sh = glowCache.getRectGlow(`lp_cov_${covSz}`, covSz, covSz, covR, 'rgba(0,0,0,0.48)', Math.round(s(22)), Math.round(s(10)), 0.38);
    glowCache.drawGlow(ctx, sh, padX, topY, 1);
  }
  drawCoverArt(ctx, coverImg, padX, topY, covSz, covR, '#2d2e33', '#71717a');

  const metaX = padX + covSz + Math.round(s(22));
  const metaW = Math.max(80, innerW - covSz - Math.round(s(24)));
  const titleSz = Math.round(s(32));
  ctx.save();
  ctx.font = `800 ${titleSz}px ${FONT_DISPLAY}`;
  const titleLines = wrapPlainLines(ctx, meta.title, metaW, 2);
  const tLineH = Math.round(titleSz * 1.12);
  const artSz = Math.round(s(19));
  const blockH = titleLines.length * tLineH + Math.round(s(8)) + artSz;
  const ty0 = topY + (covSz - blockH) * 0.5 + tLineH * 0.5;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < titleLines.length; i++) {
    ctx.fillText(truncateText(ctx, titleLines[i], metaW), metaX, ty0 + i * tLineH);
  }
  ctx.font = `500 ${artSz}px ${FONT_BODY}`;
  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.fillText(truncateText(ctx, meta.artist, metaW), metaX, ty0 + titleLines.length * tLineH + Math.round(s(6)));
  ctx.restore();

  // Middle full-width audio bar strip (white played portion, muted remaining)
  const maxBarH = Math.round(s(50));
  const barStep = innerW / BAR_COUNT;
  const barW = Math.max(2.5, barStep * 0.34);
  const prog = clamp(barProg, 0.08, 0.98);
  const activeCount = Math.floor(prog * BAR_COUNT);

  for (let i = 0; i < BAR_COUNT; i++) {
    const base = BAR_PROFILE[i];
    let hNorm = base;
    if (!staticMode) {
      const bin = freqBins ? (freqBins[2 + (i * 3) % 90] || 0) / 255 : 0;
      const pulse = 0.08 * Math.sin(elapsedSec * 5.2 + i * 0.62);
      hNorm = clamp(base * (0.86 + bass * 0.36 + pulse) + bin * 0.16, 0.14, 1.0);
    }
    const bh = Math.max(barW * 1.6, hNorm * maxBarH);
    const bx = padX + i * barStep + (barStep - barW) * 0.5;
    roundRectPath(ctx, bx, waveY - bh * 0.5, barW, bh, barW * 0.5);
    ctx.fillStyle = i <= activeCount ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.28)';
    ctx.fill();
  }

  // Stacked multiline synced lyrics region (geometry precomputed above)

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, listTop - s(16), W, listH + s(28));
  ctx.clip();

  for (let i = 0; i < layouts.length; i++) {
    const lay = layouts[i];
    const ly = listTop + yOffsets[i] - scrollY;
    if (ly + lay.totalH < listTop - s(40) || ly > listBot + s(40)) continue;

    const isPast = i < safeIdx;
    const isActive = i === safeIdx;
    const lineAlpha = isActive ? 1.0 : (isPast ? 0.90 : 0.32);
    const weightStr = isActive ? '800' : (isPast ? '700' : '600');
    const fontStr = `${weightStr} ${lay.fontSize}px ${FONT_DISPLAY}`;
    const timing = timings[i] || { startSec: 0, endSec: 2 };

    for (let ri = 0; ri < lay.rows.length; ri++) {
      const row = lay.rows[ri];
      const cy = ly + ri * lay.lineH + lay.lineH * 0.5;
      let cx = padX;

      // Soft luminous glow under active row (offscreen-cached, 0 main-ctx shadowBlur)
      if (isActive && showGlow && glowCache) {
        const rowText = row.map((tk, ci) => (ci > 0 && !tk.joinPrev ? ' ' : '') + tk.text).join('');
        const rw = lay.rowWidths[ri] || lay.widest;
        const gsp = glowCache.getTextGlow(`lp_g_${i}_${ri}_${lay.fontSize}`, rowText, fontStr, lay.fontSize, rw, 'rgba(205,255,232,0.72)', Math.round(s(20)));
        glowCache.drawGlow(ctx, gsp, padX, cy - gsp.lh * 0.5 + gsp.pad, 0.88);
      }

      ctx.save();
      ctx.font = fontStr;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (let ci = 0; ci < row.length; ci++) {
        const tk = row[ci];
        if (ci > 0 && !tk.joinPrev) cx += lay.gap;
        let a = lineAlpha;
        if (isActive && !staticMode) {
          const ws = Number.isFinite(tk.startSec) ? tk.startSec : timing.startSec;
          const we = Math.max(Number.isFinite(tk.endSec) ? tk.endSec : ws + 0.14, ws + 0.06);
          const u = clamp((absAudioSec - ws) / Math.max(0.05, we - ws), 0, 1);
          a = lerp(0.46, 1.0, splitSyllables ? clamp(u * 1.35, 0, 1) : u);
        }
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(tk.text, cx, cy);
        cx += tk.w;
      }
      ctx.restore();
    }

    if (lay.bgText) {
      ctx.save();
      ctx.font = `italic 500 ${Math.round(s(14))}px ${FONT_BODY}`;
      ctx.fillStyle = `rgba(255,255,255,${isActive ? 0.58 : 0.24})`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateText(ctx, lay.bgText, innerW), padX, ly + lay.totalH + Math.round(s(8)));
      ctx.restore();
    }
  }

  // Subtle top & bottom fade masks for smooth scrolling edge
  const topFade = ctx.createLinearGradient(0, listTop - s(16), 0, listTop + s(18));
  topFade.addColorStop(0, 'rgba(24,24,26,0.92)');
  topFade.addColorStop(1, 'rgba(24,24,26,0)');
  ctx.fillStyle = topFade;
  ctx.fillRect(0, listTop - s(16), W, s(34));

  const botFade = ctx.createLinearGradient(0, listBot - s(48), 0, listBot + s(12));
  botFade.addColorStop(0, 'rgba(18,18,20,0)');
  botFade.addColorStop(1, 'rgba(18,18,20,0.96)');
  ctx.fillStyle = botFade;
  ctx.fillRect(0, listBot - s(48), W, s(60));
  ctx.restore();

  ctx.restore();

  if (standalone && showIsland) {
    drawStatusIsland(ctx, {
      W, H, coverImg,
      bass: staticMode ? 0.28 : bass,
      freqBins: staticMode ? null : freqBins,
      elapsedSec,
      lightMix: 0,
      idle: false
    });
  }
}

export function renderStatic(ctx, env) {
  const { W, H, isSq, coverImg, track, lines = [], options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const showGlow = options.glow !== false;
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';

  const items = normalizeLines(lines, meta.title);
  const maxW = W - Math.round(W * 0.056) * 2;
  const layouts = items.map((it) => buildLyricRows(ctx, it, {
    maxW,
    maxLines: 2,
    baseFontSize: Math.round(s(32)),
    minFontSize: Math.round(s(22)),
    weight: '700',
    fontFamily: FONT_DISPLAY,
    splitSyllables
  }));
  const timings = buildLineTimings(items, 0, Math.max(4, items.length * 2.2), false);
  const activeIdx = items.length >= 3 ? Math.min(2, Math.floor(items.length * 0.45)) : 0;

  const glowCache = createGlowCache();
  renderLyricPlayerFrame(ctx, {
    W, H, isSq, coverImg, track,
    layouts, timings, activeIdx,
    absAudioSec: 99, elapsedSec: 1.5, barProg: 0.72, bass: 0.25, freqBins: null,
    showGlow, showIsland, splitSyllables,
    glowCache, staticMode: true, standalone
  });
  glowCache.dispose();
}

export function createSession(env) {
  const { W, H, isSq, coverImg, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const showGlow = options.glow !== false;
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';
  const wordZoom = options.wordZoom ?? 'medium';
  const easingMode = options.easing || 'relay';

  const norm = normalizeLines(items, meta.title);
  const timings = buildLineTimings(norm, clipStart, clipDur, hasTiming);
  const totalSec = meta.durationSec > 5 ? meta.durationSec : Math.max(clipStart + clipDur, clipDur);
  const maxW = W - Math.round(W * 0.056) * 2;
  const glowCache = createGlowCache();
  const wordTrackCache = new Map();
  let layouts = null;

  return {
    draw(ctx, frame) {
      if (!layouts) {
        layouts = norm.map((it) => buildLyricRows(ctx, it, {
          maxW,
          maxLines: 2,
          baseFontSize: Math.round(s(32)),
          minFontSize: Math.round(s(22)),
          weight: '700',
          fontFamily: FONT_DISPLAY,
          splitSyllables
        }));
      }
      const absSec = frame.absAudioSec ?? clipStart;
      const activeIdx = findActiveLineIndex(timings, absSec);
      const barProg = meta.durationSec > 5
        ? clamp(absSec / totalSec, 0.08, 0.98)
        : clamp(lerp(0.25, 0.85, frame.prog ?? 0), 0.08, 0.98);

      renderLyricPlayerFrame(ctx, {
        W, H, isSq, coverImg, track,
        layouts, timings, activeIdx,
        absAudioSec: absSec,
        elapsedSec: frame.elapsedSec ?? 0,
        barProg,
        bass: frame.bass ?? 0,
        freqBins: frame.freqBins ?? null,
        showGlow, showIsland, splitSyllables,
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

export default { id: 'ui_lyric_player', name: 'UI Lirik', wordSyncedOnly: false, isMograph: true, verifiedOnly: true, renderStatic, createSegment, createSession };
