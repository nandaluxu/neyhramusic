/* Scene: UI Thread — dark chat message row paired with a crisp white split cover/headline embed card */
import { spring01, EASE_UI_SNAPPY, EASE_OUT } from '../core/easing.js';
import { seg, buildLineTimings } from '../core/timeline.js';
import { FONT_DISPLAY, FONT_BODY, createScale, drawCoverArt, truncateText, getTrackMeta, roundRectPath } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { sampleAmbientFloat, applyCamera, resolveWordZoomStrength, collectLayoutWords, buildWordCameraTrack, sampleWordCameraTransform } from '../core/camera.js';
import { drawTypewriter, evalTypewriterProgress, wrapPlainLines } from '../effects/text-typewriter.js';
import {
  drawCoverRect,
  createGlowCache,
  drawStatusIsland,
  findActiveLineIndex,
  normalizeLines
} from '../ui/status-island.js';

function pickHeroPhrase(item, prevItem, cardStyle) {
  const txt = String(item?.text || '').trim();
  const bg = String(item?.bgText || '').replace(/[()（）]/g, '').trim();
  if (cardStyle === 'pair' && prevItem) {
    return txt || String(prevItem.text || '').trim();
  }
  if (bg && bg.split(/\s+/).length <= 3) return bg;
  const words = txt.split(/\s+/).filter(Boolean);
  if (words.length <= 3) return txt;
  return words.slice(-2).join(' ');
}

function drawHandArrowLeft(ctx, cx, cy, len, strokeW, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const x1 = cx + len * 0.48;
  const y1 = cy - len * 0.22;
  const x0 = cx - len * 0.48;
  const y0 = cy + len * 0.22;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx + len * 0.04, cy - len * 0.02, x0, y0);
  ctx.stroke();

  const ang = Math.atan2(y0 - y1, x0 - x1);
  const head = len * 0.30;
  ctx.beginPath();
  ctx.moveTo(x0 + Math.cos(ang + 2.52) * head, y0 + Math.sin(ang + 2.52) * head);
  ctx.lineTo(x0, y0);
  ctx.lineTo(x0 + Math.cos(ang - 2.48) * head, y0 + Math.sin(ang - 2.48) * head);
  ctx.stroke();
  ctx.restore();
}

function renderThreadFrame(ctx, {
  W, H, isSq, coverImg, track,
  msgItem, msgLayout, msgTiming,
  heroText, heroLocalSec,
  absAudioSec, elapsedSec, bass, freqBins,
  showIsland, splitSyllables,
  wordZoom = 'medium', easingMode = 'relay', wordTrackCache = null, trackKey = 0,
  heroTiming = null, isPair = false,
  glowCache, staticMode, standalone = true
}) {
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const handle = `@${meta.artist.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14) || 'neyhra'}`;

  // Rich Discord-inspired charcoal background
  ctx.fillStyle = '#18191c';
  ctx.fillRect(0, 0, W, H);

  const padX = Math.round(W * 0.068);
  const cardW = W - padX * 2;
  const cardH = Math.round(isSq ? H * 0.62 : H * 0.56);
  const blockH = Math.round(s(98)) + cardH;
  const topY = Math.round(Math.max(s(76), (H - blockH) * 0.5 + s(18)));
  const avSz = Math.round(s(50));
  const msgX = padX + avSz + Math.round(s(14));
  const msgMaxW = cardW - avSz - Math.round(s(18));
  const msgFontSz = Math.round(s(23));
  const msgLineH = Math.round(msgFontSz * 1.24);
  const cardY = topY + Math.round(s(96));
  const innerPad = Math.round(s(20));
  const photoW = Math.round((cardW - innerPad * 3) * 0.48);
  const rightCx = padX + innerPad + photoW + innerPad + (cardW - innerPad * 3 - photoW) * 0.5;

  const float = staticMode ? { x: 0, y: 0, rot: 0 } : sampleAmbientFloat(elapsedSec + 0.7, { ampX: s(3), ampY: s(4), ampRot: 0.004, speed: 0.85 });
  let camX = 0;
  let camY = 0;
  let camScale = staticMode ? 1 : 1 + bass * 0.01;
  let camRot = -0.028;

  const wzStr = staticMode ? 0 : resolveWordZoomStrength(wordZoom);
  if (wzStr > 0 && msgLayout) {
    let track = wordTrackCache?.get(trackKey);
    if (!track) {
      const hT = heroTiming || msgTiming;
      const lineDur = Math.max(0.4, (hT.endSec || msgTiming.endSec) - (msgTiming.startSec || 0));
      const words = collectLayoutWords(msgLayout, {
        x0: msgX,
        y0: topY + Math.round(s(44)) - msgLineH * 0.5,
        align: 'left',
        startSec: msgTiming.startSec,
        endSec: msgTiming.endSec
      });
      // Finish with a crisp focus onto the bold hero word card on the right
      const heroStart = isPair
        ? (hT.startSec ?? msgTiming.endSec)
        : Math.max((msgTiming.startSec || 0) + lineDur * 0.72, (words[words.length - 1]?.startSec ?? 0) + 0.14);
      const targets = words.length ? words.slice() : [];
      targets.push({
        text: String(heroText || ''),
        x: rightCx,
        y: cardY + cardH * 0.46,
        w: (cardW - innerPad * 3 - photoW) * 0.62,
        h: s(64),
        startSec: heroStart,
        endSec: Math.max(heroStart + 0.35, hT.endSec || heroStart + 0.35),
        zoomBoost: 0.06,
        rotOffset: 0.014 * wzStr
      });
      track = buildWordCameraTrack(targets, {
        W, H,
        lineStartSec: msgTiming.startSec,
        lineEndSec: hT.endSec || msgTiming.endSec,
        baseX: W * 0.5,
        baseY: H * 0.5,
        baseZoom: 1.0,
        baseRot: -0.028,
        minZoom: 1.24,
        maxZoom: 1.50,
        targetWidthFrac: 0.27,
        strength: wzStr,
        easingMode,
        tiltAmp: 0.014,
        lastWordBoost: 0.04,
        seed: Number(trackKey) || 0
      });
      wordTrackCache?.set(trackKey, track);
    }
    const cam = sampleWordCameraTransform(track, absAudioSec, W, H, {
      anchorX: 0.50,
      anchorY: 0.46,
      panWeight: 0.78,
      panWeightY: 0.66,
      edgeMarginX: W * 0.16,
      edgeMarginY: H * 0.14
    });
    camX = cam.x;
    camY = cam.y;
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

  drawCoverArt(ctx, coverImg, padX, topY, avSz, avSz * 0.5, 'rgba(255,255,255,0.12)');
  // Subtle online ring dot
  ctx.fillStyle = '#18191c';
  ctx.beginPath();
  ctx.arc(padX + avSz - s(5), topY + avSz - s(5), s(7.5), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38d27a';
  ctx.beginPath();
  ctx.arc(padX + avSz - s(5), topY + avSz - s(5), s(4.8), 0, Math.PI * 2);
  ctx.fill();

  const metaY = topY + Math.round(s(13));
  ctx.font = `700 ${Math.round(s(18))}px ${FONT_BODY}`;
  ctx.fillStyle = '#5bb7ff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const handleTxt = truncateText(ctx, handle, msgMaxW * 0.45);
  ctx.fillText(handleTxt, msgX, metaY);
  const hw = ctx.measureText(handleTxt).width;

  // Compact NM pill badge
  const badgeX = msgX + hw + Math.round(s(10));
  const badgeW = Math.round(s(42));
  const badgeH = Math.round(s(20));
  roundRectPath(ctx, badgeX, metaY - badgeH * 0.5, badgeW, badgeH, Math.round(s(5)));
  ctx.fillStyle = '#2b2d34';
  ctx.fill();
  ctx.lineWidth = Math.max(0.8, s(0.9));
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.stroke();
  ctx.fillStyle = '#5bb7ff';
  ctx.beginPath();
  ctx.arc(badgeX + s(11), metaY, s(3.2), 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `800 ${Math.round(s(10.5))}px ${FONT_BODY}`;
  ctx.fillStyle = '#e5e7eb';
  ctx.textAlign = 'left';
  ctx.fillText('NM', badgeX + s(18), metaY + 0.5);

  // Timestamp
  ctx.font = `500 ${Math.round(s(12.5))}px ${FONT_BODY}`;
  ctx.fillStyle = 'rgba(205,210,220,0.48)';
  ctx.fillText('Hari ini · 18:13', badgeX + badgeW + Math.round(s(10)), metaY + 0.5);

  // Message lyric line
  const msgFont = `500 ${msgFontSz}px ${FONT_BODY}`;
  const tw = evalTypewriterProgress(msgLayout, absAudioSec, msgTiming.startSec, msgTiming.endSec, splitSyllables);
  drawTypewriter(ctx, tw.text || String(msgItem?.text || ''), {
    x: msgX,
    y: topY + Math.round(s(44)),
    maxW: msgMaxW,
    fontStr: msgFont,
    fontSize: msgFontSz,
    lineH: Math.round(msgFontSz * 1.24),
    maxLines: 2,
    color: '#f2f3f5',
    caretColor: '#5bb7ff',
    progress: staticMode ? 1 : tw.progress,
    elapsedSec,
    showCaret: !staticMode && tw.progress < 0.98
  });

  // Large crisp white split card below the message (flips horizontally on change)
  const cardR = Math.round(s(26));
  const flipP = staticMode ? 1 : seg(heroLocalSec, 0.0, 0.34, EASE_UI_SNAPPY);
  const flipScaleX = staticMode ? 1 : Math.max(0.08, Math.sin(flipP * Math.PI * 0.5));
  const popP = staticMode ? 1 : spring01(Math.max(0, heroLocalSec + 0.02), { stiffness: 250, damping: 22 });
  const cardScY = staticMode ? 1 : 0.92 + 0.08 * popP;

  ctx.save();
  ctx.translate(padX + cardW * 0.5, cardY + cardH * 0.5);
  ctx.scale(flipScaleX, cardScY);
  ctx.translate(-(padX + cardW * 0.5), -(cardY + cardH * 0.5));

  if (glowCache) {
    const sh = glowCache.getRectGlow(`tc_sh_${cardW}_${cardH}`, cardW, cardH, cardR, 'rgba(0,0,0,0.48)', Math.round(s(34)), Math.round(s(16)), 0.30);
    glowCache.drawGlow(ctx, sh, padX, cardY, 1);
  }

  roundRectPath(ctx, padX, cardY, cardW, cardH, cardR);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // innerPad & photoW computed above for camera target framing
  const photoH = cardH - innerPad * 2;
  const photoX = padX + innerPad;
  const photoY = cardY + innerPad;
  const photoR = Math.round(s(18));

  // Left vertical cover photo with gentle Ken Burns drift
  ctx.save();
  roundRectPath(ctx, photoX, photoY, photoW, photoH, photoR);
  ctx.clip();
  const kb = staticMode ? 1.02 : 1.0 + 0.06 * seg(elapsedSec, 0, 8, EASE_OUT);
  const dw = photoW * kb;
  const dh = photoH * kb;
  drawCoverRect(ctx, coverImg, photoX - (dw - photoW) * 0.5, photoY - (dh - photoH) * 0.5, dw, dh, 0, '#2a2d36');
  ctx.restore();

  // Subtle neutral hairline around photo
  roundRectPath(ctx, photoX, photoY, photoW, photoH, photoR);
  ctx.lineWidth = Math.max(1, s(1));
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.stroke();

  // Right bold hero headline + angled arrow pointing to photo
  const rightX = photoX + photoW + innerPad;
  const rightW = cardW - innerPad * 3 - photoW;
  const safeHero = String(heroText || meta.title).trim();

  let hSz = Math.round(s(safeHero.length <= 6 ? 68 : (safeHero.length <= 12 ? 52 : 38)));
  let hLines = [safeHero];
  ctx.save();
  for (let tries = 0; tries < 7; tries++) {
    ctx.font = `800 ${hSz}px ${FONT_DISPLAY}`;
    hLines = wrapPlainLines(ctx, safeHero, rightW * 0.94, 3);
    const widest = hLines.reduce((m, ln) => Math.max(m, ctx.measureText(ln).width), 0);
    if (widest <= rightW * 0.94 && hLines.length * hSz * 1.1 <= photoH * 0.52) break;
    hSz = Math.max(Math.round(s(22)), Math.floor(hSz * 0.86));
  }
  const hLineH = Math.round(hSz * 1.08);
  const arrowGap = Math.round(s(42));
  const totalH = hLines.length * hLineH + arrowGap + Math.round(s(22));
  const hy0 = cardY + (cardH - totalH) * 0.44 + hLineH * 0.5;

  const textP = staticMode ? 1 : seg(heroLocalSec, 0.14, 0.28, EASE_UI_SNAPPY);
  ctx.globalAlpha *= textP;
  ctx.fillStyle = '#0c0c0f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < hLines.length; i++) {
    ctx.fillText(hLines[i], rightCx, hy0 + i * hLineH + (1 - textP) * s(12));
  }
  ctx.restore();

  // Hand-drawn-feel angled arrow pointing left to the cover photo
  const arrowP = staticMode ? 1 : seg(heroLocalSec, 0.24, 0.26, EASE_OUT);
  if (arrowP > 0.02) {
    const arrowY = hy0 + (hLines.length - 0.5) * hLineH + arrowGap;
    ctx.save();
    ctx.globalAlpha *= arrowP;
    ctx.translate((1 - arrowP) * s(12), 0);
    drawHandArrowLeft(ctx, rightCx, arrowY, Math.round(s(58)), Math.max(2.6, s(4.2)), '#121316');
    ctx.restore();
  }

  // Tiny caption footer on right bottom of card
  ctx.font = `600 ${Math.round(s(11))}px ${FONT_BODY}`;
  ctx.fillStyle = 'rgba(18,19,22,0.42)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, meta.title, rightW * 0.9), rightCx, cardY + cardH - Math.round(s(24)));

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
  const cardStyle = options.cardStyle || 'hero';
  const showIsland = options.island !== false;
  const splitSyllables = options.unit === 'syllable';

  const items = normalizeLines(lines, meta.title);
  const activeIdx = cardStyle === 'pair' && items.length >= 2 ? 1 : 0;
  const msgItem = cardStyle === 'pair' && items.length >= 2 ? items[0] : items[0];
  const heroItem = items[activeIdx];
  const heroText = pickHeroPhrase(heroItem, msgItem, cardStyle);

  const msgLayout = buildLyricRows(ctx, msgItem, {
    maxW: W * 0.72,
    maxLines: 2,
    baseFontSize: Math.round(s(23)),
    minFontSize: Math.round(s(16)),
    weight: '500',
    fontFamily: FONT_BODY,
    splitSyllables
  });

  const glowCache = createGlowCache();
  renderThreadFrame(ctx, {
    W, H, isSq, coverImg, track,
    msgItem, msgLayout, msgTiming: { startSec: 0, endSec: 2 },
    heroText, heroLocalSec: 2,
    absAudioSec: 5, elapsedSec: 1.5, bass: 0.22, freqBins: null,
    showIsland, splitSyllables,
    glowCache, staticMode: true, standalone
  });
  glowCache.dispose();
}

export function createSession(env) {
  const { W, H, isSq, coverImg, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const cardStyle = options.cardStyle || 'hero';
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
      maxW: W * 0.72,
      maxLines: 2,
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
      const activeIdx = findActiveLineIndex(timings, absSec);
      const usePair = cardStyle === 'pair' && activeIdx > 0;
      const msgIdx = usePair ? activeIdx - 1 : activeIdx;
      const msgItem = norm[msgIdx];
      const heroItem = norm[activeIdx];
      const heroText = pickHeroPhrase(heroItem, usePair ? msgItem : null, cardStyle);
      const heroLocalSec = absSec - timings[activeIdx].startSec;

      renderThreadFrame(ctx, {
        W, H, isSq, coverImg, track,
        msgItem,
        msgLayout: getLayout(ctx, msgIdx),
        msgTiming: timings[msgIdx],
        heroText,
        heroLocalSec,
        absAudioSec: absSec,
        elapsedSec: frame.elapsedSec ?? 0,
        bass: frame.bass ?? 0,
        freqBins: frame.freqBins ?? null,
        showIsland,
        splitSyllables,
        wordZoom,
        easingMode,
        wordTrackCache,
        trackKey: activeIdx,
        heroTiming: timings[activeIdx],
        isPair: usePair,
        glowCache,
        staticMode: false,
        standalone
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
  const { item, prevItems = [], startSec = 0, endSec = 3 } = segEnv;
  const prev = Array.isArray(prevItems) && prevItems.length ? [prevItems[prevItems.length - 1]] : [];
  return createSession({
    ...segEnv,
    items: [...prev, item || { text: '' }],
    clipStart: prev.length ? Math.max(0, startSec - 1.5) : startSec,
    clipDur: Math.max(1.2, endSec - startSec + (prev.length ? 1.5 : 0)),
    standalone: false
  });
}

export default { id: 'ui_thread_card', name: 'UI Thread', wordSyncedOnly: false, isMograph: true, verifiedOnly: true, renderStatic, createSegment, createSession };
