/* Scene: UI Prompt — Spotlight search bar with vocal-synced typewriter & cursor clicking Putar */
import { clamp, spring01, EASE_UI_SNAPPY, EASE_OUT } from '../core/easing.js';
import { seg, buildLineTimings, resolveTransitionDur } from '../core/timeline.js';
import { hexToRgba } from '../core/color.js';
import { FONT_DISPLAY, FONT_BODY, FONT_MONO, createScale, drawCoverArt, truncateText, getTrackMeta, roundRectPath } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { createSpriteCache } from '../core/sprite-cache.js';
import { sampleAmbientFloat, applyCamera } from '../core/camera.js';
import { createSequencer } from '../core/sequencer.js';
import { createGridBg, drawCornerCrosshairs, drawSceneHud } from '../ui/grid-bg.js';
import { drawUiCard, cardShadowColor } from '../ui/card.js';
import { drawPill } from '../ui/pill.js';
import { drawCursor } from '../ui/cursor.js';
import { drawTypewriter, evalTypewriterProgress } from '../effects/text-typewriter.js';
import { drawTextRiseLine } from '../effects/text-rise.js';

function surfaceFill(th, isLight) {
  if (isLight) return 'rgba(255,255,255,0.92)';
  if (th?.useBlur) return 'rgba(14,14,18,0.78)';
  return 'rgba(20,20,26,0.90)';
}

function drawSearchIcon(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, r * 0.24);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - r * 0.14, cy - r * 0.14, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.36, cy + r * 0.36);
  ctx.lineTo(cx + r * 0.88, cy + r * 0.88);
  ctx.stroke();
  ctx.restore();
}

function quadBezier(p0, p1, p2, t) {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

function drawPromptScene(ctx, {
  W, H, isSq, th, isLight, coverImg, track,
  layout, spriteCache, shadowSprite,
  cardW, cardH,
  absAudioSec = 0, localSec = 10, elapsedSec = 0,
  startSec = 0, endSec = 3, bass = 0,
  splitSyllables = false, showCursor = true,
  staticMode = false
}) {
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const textCol = th?.text || '#ffffff';
  const accent = th?.accent || '#ffffff';
  const lineDur = Math.max(0.35, endSec - startSec);

  const cardX = Math.round((W - cardW) * 0.5);
  const cardY = Math.round((H - cardH) * 0.5 + s(12));
  const padX = Math.round(s(24));
  const innerX = cardX + padX;
  const innerW = cardW - padX * 2;
  const radius = Math.round(s(24));

  const enter = staticMode ? 1 : spring01(Math.max(0, localSec + 0.06), { stiffness: 270, damping: 24 });
  const float = staticMode ? { x: 0, y: 0, rot: 0 } : sampleAmbientFloat(elapsedSec + 2.7, { ampX: s(3), ampY: s(4.5), ampRot: 0.0038, speed: 0.8 });

  ctx.save();
  applyCamera(ctx, W, H, {
    x: float.x,
    y: float.y + (staticMode ? 0 : (1 - enter) * s(18)),
    scale: (staticMode ? 1 : 0.94 + 0.06 * enter) * (staticMode ? 1 : 1 + bass * 0.009),
    rot: float.rot
  });

  // Top floating badge pill
  const topPillP = staticMode ? 1 : seg(localSec, 0.0, 0.28, EASE_UI_SNAPPY);
  const topPillH = Math.round(s(26));
  drawPill(ctx, {
    x: W * 0.5,
    y: cardY - topPillH - Math.round(s(16)) + (1 - topPillP) * s(10),
    h: topPillH,
    text: 'CARI LIRIK',
    fontSize: Math.max(9, Math.round(s(10))),
    padX: Math.round(s(12)),
    th, isLight,
    activeMix: 0.16,
    dot: true,
    dotPulse: staticMode ? 0.25 : bass,
    align: 'center',
    alpha: topPillP
  });

  // Subtle corner crosshairs
  const crossOff = Math.round(s(12));
  drawCornerCrosshairs(ctx, cardX - crossOff, cardY - crossOff, cardW + crossOff * 2, cardH + crossOff * 2, textCol, s(5.5), isLight ? 0.18 : 0.15);

  // Main Spotlight container
  drawUiCard(ctx, {
    x: cardX, y: cardY, w: cardW, h: cardH, radius,
    th, isLight,
    fill: surfaceFill(th, isLight),
    highlightTop: true,
    shadow: shadowSprite,
    alpha: 1
  });

  // Input row (magnifying glass + typewriter text)
  const inputTop = cardY + Math.round(s(26));
  const iconR = Math.round(s(11));
  const iconCx = innerX + iconR + Math.round(s(2));
  const iconCy = inputTop + Math.round(s(18));
  drawSearchIcon(ctx, iconCx, iconCy, iconR, hexToRgba(accent, 0.85));

  const twX = innerX + iconR * 2 + Math.round(s(18));
  const twMaxW = Math.max(80, innerW - iconR * 2 - Math.round(s(26)));
  const fontSz = layout.fontSize;
  const lineH = Math.round(fontSz * 1.30);
  const fontStr = `700 ${fontSz}px ${FONT_DISPLAY}`;

  const twState = evalTypewriterProgress(layout, absAudioSec, startSec, endSec, splitSyllables);
  const fullText = twState.text || meta.title;
  const progress = staticMode ? 1 : twState.progress;

  drawTypewriter(ctx, fullText, {
    x: twX,
    y: inputTop + Math.round(fontSz * 0.56),
    maxW: twMaxW,
    fontStr,
    fontSize: fontSz,
    lineH,
    maxLines: isSq ? 3 : 4,
    color: textCol,
    caretColor: accent,
    progress,
    elapsedSec,
    showCaret: true,
    placeholder: 'Ketik sepenggal lirik...',
    placeholderColor: hexToRgba(textCol, 0.32),
    alpha: 1
  });

  if (layout.bgText) {
    const bgSz = Math.round(s(13.5));
    const bgFont = `italic 500 ${bgSz}px ${FONT_BODY}`;
    const bgP = staticMode ? 1 : seg(localSec, 0.22, 0.30, EASE_UI_SNAPPY);
    ctx.save();
    ctx.font = bgFont;
    const clipped = truncateText(ctx, layout.bgText, twMaxW);
    ctx.restore();
    drawTextRiseLine(ctx, clipped, {
      x: twX,
      y: inputTop + layout.totalH + Math.round(s(12)),
      fontStr: bgFont,
      color: hexToRgba(textCol, 0.52),
      align: 'left',
      p: bgP,
      lift: s(8),
      lineH: bgSz * 1.4,
      alpha: 1
    });
  }

  // Hairline divider above result row
  const resH = Math.round(s(82));
  const divY = cardY + cardH - resH;
  ctx.fillStyle = isLight ? 'rgba(22,21,19,0.09)' : 'rgba(255,255,255,0.10)';
  ctx.fillRect(innerX, divY, innerW, 1);

  // Subtle highlighted surface on result row once typing starts
  const resP = staticMode ? 1 : seg(localSec, Math.min(0.28, lineDur * 0.16), 0.30, EASE_UI_SNAPPY);
  const clickStart = clamp(lineDur * 0.72, 0.38, Math.max(0.45, lineDur - 0.38));
  const clickP = (!staticMode && showCursor) ? seg(localSec, clickStart, 0.38) : 0;
  const isPressed = clickP > 0.22 && clickP < 0.62;
  const press = isPressed ? Math.sin(((clickP - 0.22) / 0.40) * Math.PI) : 0;
  const ripple = (!staticMode && showCursor && clickP > 0.38) ? clamp((clickP - 0.38) / 0.62, 0, 1) : 0;
  const putarMix = staticMode ? 0.85 : (clickP > 0.35 ? clamp((clickP - 0.35) / 0.22, 0, 1) : 0);

  const rowPad = Math.round(s(10));
  const rowX = innerX - Math.round(s(6));
  const rowY = divY + rowPad;
  const rowW = innerW + Math.round(s(12));
  const rowH = resH - rowPad * 2;

  ctx.save();
  ctx.globalAlpha *= resP;
  ctx.translate(0, (1 - resP) * s(8));
  roundRectPath(ctx, rowX, rowY, rowW, rowH, Math.round(s(14)));
  ctx.fillStyle = isLight
    ? `rgba(22,21,19,${(0.04 + putarMix * 0.04).toFixed(3)})`
    : `rgba(255,255,255,${(0.045 + putarMix * 0.05).toFixed(3)})`;
  ctx.fill();

  const covSz = Math.round(s(44));
  const covX = innerX + Math.round(s(4));
  const covY = rowY + (rowH - covSz) * 0.5;
  drawCoverArt(ctx, coverImg, covX, covY, covSz, Math.round(s(10)), isLight ? 'rgba(22,21,19,0.08)' : 'rgba(255,255,255,0.12)');

  const pillH = Math.round(s(30));
  const pillY = rowY + (rowH - pillH) * 0.5;
  const pillW = drawPill(ctx, {
    x: innerX + innerW - Math.round(s(4)),
    y: pillY,
    h: pillH,
    text: 'Putar',
    fontSize: Math.max(10, Math.round(s(11.5))),
    padX: Math.round(s(16)),
    th, isLight,
    activeMix: putarMix,
    dot: false,
    align: 'right'
  });

  const mx = covX + covSz + Math.round(s(13));
  const maxMetaW = Math.max(40, innerW - covSz - pillW - Math.round(s(30)));
  ctx.font = `700 ${Math.round(s(15.5))}px ${FONT_DISPLAY}`;
  ctx.fillStyle = textCol;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, meta.title, maxMetaW), mx, covY + covSz * 0.34);

  ctx.font = `500 ${Math.round(s(12.5))}px ${FONT_MONO}`;
  ctx.fillStyle = hexToRgba(textCol, 0.56);
  ctx.fillText(truncateText(ctx, meta.artist, maxMetaW), mx, covY + covSz * 0.72);
  ctx.restore();

  // Animated vector cursor gliding along a bezier arc onto the Putar pill
  if (showCursor) {
    const targetX = innerX + innerW - Math.round(s(4)) - pillW * 0.42;
    const targetY = pillY + pillH * 0.56;
    if (staticMode) {
      drawCursor(ctx, { x: targetX + s(4), y: targetY + s(4), size: s(24), press: 0, ripple: 0.42, th, isLight, alpha: 0.96 });
    } else {
      const glideStart = Math.max(0.18, clickStart - 0.56);
      const glideP = seg(localSec, glideStart, Math.max(0.24, clickStart - glideStart + 0.08), EASE_OUT);
      const curA = seg(localSec, glideStart, 0.14);
      if (curA > 0.01) {
        const p0x = cardX + cardW * 0.96 + s(40);
        const p0y = cardY + cardH + s(64);
        const cpx = cardX + cardW * 0.72;
        const cpy = cardY + cardH + s(18);
        const cxCur = quadBezier(p0x, cpx, targetX, glideP);
        const cyCur = quadBezier(p0y, cpy, targetY, glideP);
        drawCursor(ctx, { x: cxCur, y: cyCur, size: s(24), press, ripple, th, isLight, alpha: curA });
      }
    }
  }

  ctx.restore();
}

function measurePromptHeight(layout, s, isSq) {
  const bgExtra = layout.bgText ? Math.round(s(22)) : 0;
  const minH = Math.round(s(isSq ? 190 : 200));
  const maxH = Math.round(s(isSq ? 310 : 350));
  return clamp(layout.totalH + bgExtra + Math.round(s(132)), minH, maxH);
}

export function renderStatic(ctx, env) {
  const { W, H, isSq, th, isLight, coverImg, brandIcon, track, lines = [], options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const splitSyllables = options.unit === 'syllable';
  const showCursor = options.showCursor !== false;
  const showGrid = standalone && options.bgGrid !== false;

  let grid = null;
  if (showGrid) {
    grid = createGridBg({ th, isLight, step: Math.round(s(40)) });
    grid.draw(ctx, W, H, { alpha: 1 });
  }

  const rawLine = lines[0] || { text: meta.title };
  const lineObj = typeof rawLine === 'string' ? { text: rawLine } : rawLine;
  const cardW = Math.round(W * 0.86);
  const twMaxW = Math.max(80, cardW - Math.round(s(48)) - Math.round(s(48)));
  const layout = buildLyricRows(ctx, lineObj, {
    maxW: twMaxW,
    maxLines: isSq ? 3 : 4,
    baseFontSize: Math.round(s(29)),
    minFontSize: Math.round(s(17)),
    weight: '700',
    fontFamily: FONT_DISPLAY,
    splitSyllables
  });
  const cardH = measurePromptHeight(layout, s, isSq);

  const sprites = createSpriteCache({ isMobile: false });
  const shadow = sprites.getCardShadowSprite('sh', cardW, cardH, Math.round(s(24)), {
    blur: Math.round(s(34)),
    offsetY: Math.round(s(16)),
    color: cardShadowColor(th, isLight)
  });

  drawPromptScene(ctx, {
    W, H, isSq, th, isLight, coverImg, track,
    layout, spriteCache: null, shadowSprite: shadow,
    cardW, cardH,
    splitSyllables, showCursor, staticMode: true
  });

  sprites.dispose();
  if (grid) grid.dispose();

  if (standalone) {
    drawSceneHud(ctx, {
      W, H, th, isLight, brandIcon,
      trackLabel: `${meta.title} — ${meta.artist}`,
      prog: 0.72, activeIdx: 0, total: Math.max(1, lines.length),
      scale: s(1)
    });
  }
}

export function createSegment(segEnv) {
  const { W, H, isSq, th, isLight, coverImg, track, item, startSec = 0, endSec = 3, isMobile = false, options = {} } = segEnv;
  const s = createScale(W, H);
  const splitSyllables = options.unit === 'syllable';
  const showCursor = options.showCursor !== false;
  const cardW = Math.round(W * 0.86);
  const twMaxW = Math.max(80, cardW - Math.round(s(48)) - Math.round(s(48)));

  const spriteCache = createSpriteCache({ isMobile });
  let layout = null;
  let shadow = null;
  let cardH = Math.round(s(220));

  return {
    draw(ctx, frame) {
      if (!layout) {
        layout = buildLyricRows(ctx, item || { text: '' }, {
          maxW: twMaxW,
          maxLines: isSq ? 3 : 4,
          baseFontSize: Math.round(s(29)),
          minFontSize: Math.round(s(17)),
          weight: '700',
          fontFamily: FONT_DISPLAY,
          splitSyllables
        });
        cardH = measurePromptHeight(layout, s, isSq);
      }
      if (!shadow) {
        shadow = spriteCache.getCardShadowSprite('sh', cardW, cardH, Math.round(s(24)), {
          blur: Math.round(s(32)),
          offsetY: Math.round(s(16)),
          color: cardShadowColor(th, isLight)
        });
      }

      drawPromptScene(ctx, {
        W, H, isSq, th, isLight, coverImg, track,
        layout, spriteCache, shadowSprite: shadow,
        cardW, cardH,
        absAudioSec: frame.absAudioSec,
        localSec: frame.localSec ?? 0,
        elapsedSec: frame.elapsedSec ?? 0,
        startSec, endSec,
        bass: frame.bass ?? 0,
        splitSyllables,
        showCursor,
        staticMode: false
      });
    },
    dispose() {
      spriteCache.dispose();
      layout = null;
      shadow = null;
    }
  };
}

export function createSession(env) {
  const { W, H, th, isLight, brandIcon, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {} } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const timings = buildLineTimings(items, clipStart, clipDur, hasTiming);
  const transDur = resolveTransitionDur(options.transSpeed);
  const showGrid = options.bgGrid !== false;
  const grid = showGrid ? createGridBg({ th, isLight, step: Math.round(s(40)) }) : null;

  const segments = items.map((item, i) => ({
    startSec: timings[i].startSec,
    endSec: timings[i].endSec,
    swapT: timings[i].swapT,
    transition: i % 2 === 1 ? 'zoom-push' : 'slide-left',
    transitionDur: transDur,
    create: () => createSegment({ ...env, item, index: i, total: items.length, startSec: timings[i].startSec, endSec: timings[i].endSec })
  }));

  const sequencer = createSequencer({
    W, H, segments,
    onChrome(ctx, frame, state) {
      drawSceneHud(ctx, {
        W, H, th, isLight, brandIcon,
        trackLabel: `${meta.title} — ${meta.artist}`,
        prog: frame.prog ?? 0,
        activeIdx: state.activeIdx,
        total: state.total,
        scale: s(1)
      });
    }
  });

  return {
    sequencer,
    draw(ctx, frame) {
      if (grid) {
        const e = frame.elapsedSec ?? 0;
        grid.draw(ctx, W, H, { offsetX: e * 3.0, offsetY: -e * 3.0, alpha: 1 });
      }
      sequencer.draw(ctx, frame);
    },
    dispose() {
      sequencer.dispose();
      if (grid) grid.dispose();
    }
  };
}

export default { id: 'ui_search_prompt', name: 'UI Prompt', wordSyncedOnly: false, isMograph: true, renderStatic, createSegment, createSession };
