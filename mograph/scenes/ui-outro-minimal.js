/* Scene: UI Outro — minimal pitch-black credit card with quiet left-aligned typed text & idle capsule */
import { clamp, EASE_OUT } from '../core/easing.js';
import { seg, buildLineTimings } from '../core/timeline.js';
import { FONT_BODY, createScale, getTrackMeta } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { applyCamera, resolveWordZoomStrength, collectLayoutWords, buildWordCameraTrack, sampleWordCameraTransform } from '../core/camera.js';
import { drawTypewriter, evalTypewriterProgress } from '../effects/text-typewriter.js';
import {
  drawStatusIsland,
  findActiveLineIndex,
  normalizeLines
} from '../ui/status-island.js';

function renderOutroFrame(ctx, {
  W, H, coverImg, track,
  text, layout, timing,
  absAudioSec, elapsedSec, prog,
  contentMode, showIsland, splitSyllables,
  wordZoom = 'medium', easingMode = 'relay', wordTrackCache = null, trackKey = 0,
  staticMode, standalone = true
}) {
  const s = createScale(W, H);
  const meta = getTrackMeta(track);

  ctx.fillStyle = '#040405';
  ctx.fillRect(0, 0, W, H);

  const fontSz = Math.round(s(23));
  const fontStr = `500 ${fontSz}px ${FONT_BODY}`;
  const x = Math.round(W * 0.14);
  const y = Math.round(H * 0.50);
  const maxW = Math.round(W * 0.72);

  let display = text;
  let typeProg = 1;
  if (contentMode === 'title') {
    display = `${meta.title} — ${meta.artist}.`;
    typeProg = staticMode ? 1 : seg(prog, 0.08, 0.52, EASE_OUT);
  } else if (!staticMode) {
    const tw = evalTypewriterProgress(layout, absAudioSec, timing.startSec, timing.endSec, splitSyllables);
    display = tw.text || text;
    typeProg = tw.progress;
  }

  // Quiet trailing fade-out on the final 18% of the outro clip
  const outFade = staticMode ? 1 : (1 - seg(prog, 0.82, 0.18, EASE_OUT));
  const localFade = (staticMode || contentMode === 'title') ? 1 : clamp(seg(absAudioSec, timing.startSec - 0.02, 0.16, EASE_OUT), 0, 1);

  const lineH = Math.round(fontSz * 1.42);
  const wzStr = staticMode ? 0 : resolveWordZoomStrength(wordZoom);
  ctx.save();
  if (wzStr > 0) {
    if (contentMode === 'title') {
      const sc = 1 + 0.04 * wzStr * clamp(prog, 0, 1);
      applyCamera(ctx, W, H, { scale: sc });
    } else if (layout) {
      let track = wordTrackCache?.get(trackKey);
      if (!track) {
        const words = collectLayoutWords(layout, {
          x0: x,
          y0: y - lineH * 0.5,
          align: 'left',
          startSec: timing.startSec,
          endSec: timing.endSec
        });
        track = buildWordCameraTrack(words, {
          W, H,
          lineStartSec: timing.startSec,
          lineEndSec: timing.endSec,
          baseX: W * 0.5,
          baseY: H * 0.5,
          baseZoom: 1.0,
          minZoom: 1.16,
          maxZoom: 1.38,
          targetWidthFrac: 0.26,
          strength: wzStr,
          easingMode,
          tiltAmp: 0.008,
          lastWordBoost: 0.04,
          seed: Number(trackKey) || 0
        });
        wordTrackCache?.set(trackKey, track);
      }
      const cam = sampleWordCameraTransform(track, absAudioSec, W, H, {
        anchorX: 0.50,
        anchorY: 0.50,
        panWeight: 0.72,
        panWeightY: 0.58,
        edgeMarginX: W * 0.16,
        edgeMarginY: H * 0.12
      });
      applyCamera(ctx, W, H, cam);
    }
  }
  drawTypewriter(ctx, display, {
    x, y, maxW,
    fontStr,
    fontSize: fontSz,
    lineH,
    maxLines: 3,
    color: 'rgba(244,244,246,0.92)',
    caretColor: 'rgba(244,244,246,0.68)',
    progress: typeProg,
    elapsedSec,
    showCaret: !staticMode && typeProg < 0.99,
    alpha: outFade * localFade
  });
  ctx.restore();

  if (standalone && showIsland) {
    drawStatusIsland(ctx, {
      W, H, coverImg,
      elapsedSec,
      lightMix: 0,
      idle: true,
      showClockIcons: false,
      alpha: clamp(0.45 + 0.55 * outFade, 0, 1)
    });
  }
}

export function renderStatic(ctx, env) {
  const { W, H, coverImg, track, lines = [], options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const contentMode = options.content || 'lyric';
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';

  const items = normalizeLines(lines, meta.title);
  const item = items[items.length - 1];
  const layout = buildLyricRows(ctx, item, {
    maxW: Math.round(W * 0.72),
    maxLines: 3,
    baseFontSize: Math.round(s(23)),
    minFontSize: Math.round(s(16)),
    weight: '500',
    fontFamily: FONT_BODY,
    splitSyllables
  });

  renderOutroFrame(ctx, {
    W, H, coverImg, track,
    text: String(item.text || meta.title).trim(),
    layout,
    timing: { startSec: 0, endSec: 2 },
    absAudioSec: 5, elapsedSec: 1.5, prog: 0.5,
    contentMode, showIsland, splitSyllables,
    staticMode: true, standalone
  });
}

export function createSession(env) {
  const { W, H, coverImg, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const contentMode = options.content || 'lyric';
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';
  const wordZoom = options.wordZoom ?? 'medium';
  const easingMode = options.easing || 'relay';

  const norm = normalizeLines(items, meta.title);
  const timings = buildLineTimings(norm, clipStart, clipDur, hasTiming);
  const layouts = new Map();
  const wordTrackCache = new Map();

  function getLayout(ctx, idx) {
    if (layouts.has(idx)) return layouts.get(idx);
    const lay = buildLyricRows(ctx, norm[idx], {
      maxW: Math.round(W * 0.72),
      maxLines: 3,
      baseFontSize: Math.round(s(23)),
      minFontSize: Math.round(s(16)),
      weight: '500',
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
      renderOutroFrame(ctx, {
        W, H, coverImg, track,
        text: String(norm[idx].text || meta.title).trim(),
        layout: getLayout(ctx, idx),
        timing: timings[idx],
        absAudioSec: absSec,
        elapsedSec: frame.elapsedSec ?? 0,
        prog: frame.prog ?? 0,
        contentMode, showIsland, splitSyllables,
        wordZoom, easingMode, wordTrackCache, trackKey: idx,
        staticMode: false, standalone
      });
    },
    dispose() {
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

export default { id: 'ui_outro_minimal', name: 'UI Outro', wordSyncedOnly: false, isMograph: true, verifiedOnly: true, renderStatic, createSegment, createSession };
