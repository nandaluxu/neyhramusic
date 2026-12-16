/* Scene: UI Toast — stacked notification cards with receding lyric history & live active alert */
import { clamp, spring01, EASE_UI_SNAPPY, EASE_OUT } from '../core/easing.js';
import { seg, buildLineTimings, resolveTransitionDur } from '../core/timeline.js';
import { hexToRgba } from '../core/color.js';
import { FONT_DISPLAY, FONT_BODY, FONT_MONO, createScale, drawCoverArt, truncateText, getTrackMeta, roundRectPath } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { createSpriteCache } from '../core/sprite-cache.js';
import { sampleAmbientFloat, applyCamera } from '../core/camera.js';
import { createSequencer } from '../core/sequencer.js';
import { createGridBg, drawSceneHud } from '../ui/grid-bg.js';
import { drawUiCard, cardShadowColor } from '../ui/card.js';
import { drawPill } from '../ui/pill.js';
import { drawCursor } from '../ui/cursor.js';
import { drawSyncedLyricRows } from '../effects/text-wipe.js';
import { drawTextRiseLine } from '../effects/text-rise.js';

function surfaceFill(th, isLight, depth = 0) {
  if (isLight) return depth === 0 ? 'rgba(255,255,255,0.90)' : (depth === 1 ? 'rgba(250,248,244,0.82)' : 'rgba(245,242,236,0.70)');
  if (th?.useBlur) return depth === 0 ? 'rgba(14,14,18,0.78)' : (depth === 1 ? 'rgba(14,14,18,0.62)' : 'rgba(14,14,18,0.46)');
  return depth === 0 ? 'rgba(22,22,28,0.90)' : (depth === 1 ? 'rgba(20,20,25,0.78)' : 'rgba(18,18,22,0.64)');
}

function drawRecedingToast(ctx, {
  cx, baseY, cardW, text, coverImg, th, isLight, s,
  depth, pushP
}) {
  const sc = depth === 1 ? 0.92 : 0.84;
  const liftY = depth === 1 ? s(62) : s(118);
  const alpha = depth === 1 ? 0.62 : 0.34;
  const slideOffset = (1 - pushP) * s(28);
  const h = Math.round(s(76));
  const padX = Math.round(s(20));
  const textCol = th?.text || '#ffffff';

  ctx.save();
  ctx.translate(cx, baseY - liftY + slideOffset);
  ctx.scale(sc, sc);
  drawUiCard(ctx, {
    x: -cardW * 0.5, y: 0, w: cardW, h,
    radius: Math.round(s(18)),
    th, isLight,
    fill: surfaceFill(th, isLight, depth),
    highlightTop: true,
    alpha
  });

  const baseA = ctx.globalAlpha * alpha;
  ctx.globalAlpha = baseA;
  const covSz = Math.round(s(22));
  const leftX = -cardW * 0.5 + padX;
  drawCoverArt(ctx, coverImg, leftX, Math.round(s(14)), covSz, Math.round(s(6)), isLight ? 'rgba(22,21,19,0.1)' : 'rgba(255,255,255,0.12)');

  ctx.font = `600 ${Math.max(9, Math.round(s(10.5)))}px ${FONT_MONO}`;
  ctx.fillStyle = hexToRgba(textCol, 0.52);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('NeyhraMusic · tadi', leftX + covSz + Math.round(s(8)), Math.round(s(25)));

  ctx.font = `600 ${Math.round(s(16))}px ${FONT_DISPLAY}`;
  ctx.fillStyle = hexToRgba(textCol, 0.78);
  ctx.fillText(truncateText(ctx, text, cardW - padX * 2), leftX, Math.round(s(52)));
  ctx.restore();
}

function drawToastScene(ctx, {
  W, H, isSq, th, isLight, coverImg,
  layout, prevTexts, spriteCache, shadowSprite,
  cardW, cardH,
  index = 0, total = 1,
  absAudioSec = 0, localSec = 10, elapsedSec = 0, lineDur = 3,
  bass = 0,
  splitSyllables = false, withBlur = false, showCursor = true,
  staticMode = false
}) {
  const s = createScale(W, H);
  const textCol = th?.text || '#ffffff';
  const accent = th?.accent || '#ffffff';
  const cx = W * 0.5;
  const hasPrev = prevTexts.length > 0;
  const baseY = Math.round((H - cardH) * 0.5 + (hasPrev ? s(prevTexts.length >= 2 ? 42 : 24) : 0));
  const cardX = Math.round(cx - cardW * 0.5);
  const padX = Math.round(s(24));
  const innerW = cardW - padX * 2;
  const radius = Math.round(s(22));

  const enter = staticMode ? 1 : spring01(Math.max(0, localSec + 0.06), { stiffness: 280, damping: 23 });
  const pushP = staticMode ? 1 : seg(localSec, -0.02, 0.34, EASE_UI_SNAPPY);
  const float = staticMode ? { x: 0, y: 0, rot: 0 } : sampleAmbientFloat(elapsedSec + 1.4, { ampX: s(3), ampY: s(4.5), ampRot: 0.004, speed: 0.85 });

  ctx.save();
  applyCamera(ctx, W, H, {
    x: float.x,
    y: float.y,
    scale: staticMode ? 1 : 1 + bass * 0.009,
    rot: float.rot
  });

  // Back-to-front receding notifications
  if (prevTexts.length >= 2) {
    drawRecedingToast(ctx, { cx, baseY, cardW, text: prevTexts[prevTexts.length - 2], coverImg, th, isLight, s, depth: 2, pushP });
  }
  if (prevTexts.length >= 1) {
    drawRecedingToast(ctx, { cx, baseY, cardW, text: prevTexts[prevTexts.length - 1], coverImg, th, isLight, s, depth: 1, pushP });
  }

  // Front active notification card
  const entryY = staticMode ? 0 : (1 - enter) * s(34);
  const entrySc = staticMode ? 1 : 0.94 + 0.06 * enter;
  ctx.save();
  ctx.translate(cx, baseY + cardH * 0.5 + entryY);
  if (Math.abs(entrySc - 1) > 1e-4) ctx.scale(entrySc, entrySc);
  ctx.translate(-cx, -(baseY + cardH * 0.5));

  drawUiCard(ctx, {
    x: cardX, y: baseY, w: cardW, h: cardH, radius,
    th, isLight,
    fill: surfaceFill(th, isLight, 0),
    highlightTop: true,
    accentBar: 'left',
    shadow: shadowSprite,
    alpha: 1
  });

  // Header row inside toast
  const headY = baseY + Math.round(s(22));
  const innerX = cardX + padX;
  const covSz = Math.round(s(36));
  drawCoverArt(ctx, coverImg, innerX, headY, covSz, Math.round(s(10)), isLight ? 'rgba(22,21,19,0.08)' : 'rgba(255,255,255,0.10)');

  ctx.font = `700 ${Math.round(s(14))}px ${FONT_DISPLAY}`;
  ctx.fillStyle = textCol;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('NeyhraMusic', innerX + covSz + Math.round(s(12)), headY + covSz * 0.34);

  ctx.font = `600 ${Math.max(9, Math.round(s(10.5)))}px ${FONT_MONO}`;
  ctx.fillStyle = hexToRgba(textCol, 0.50);
  ctx.fillText(`sekarang · ${String(index + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`, innerX + covSz + Math.round(s(12)), headY + covSz * 0.72);

  // Subtle corner status pill (also cursor tap target)
  const tapStart = Math.min(0.65, lineDur * 0.36);
  const tapP = staticMode ? 0 : seg(localSec, tapStart, 0.36);
  const press = (showCursor && !staticMode && tapP > 0.35 && tapP < 0.72) ? Math.sin(((tapP - 0.35) / 0.37) * Math.PI) : 0;
  const ripple = (showCursor && !staticMode && tapP > 0.48) ? clamp((tapP - 0.48) / 0.52, 0, 1) : 0;
  const pillActive = showCursor && !staticMode ? (tapP > 0.48 ? clamp(1 - (tapP - 0.48) * 1.1, 0.25, 1) : 0.12) : 0.22;

  const pillH = Math.round(s(24));
  const pillY = headY + (covSz - pillH) * 0.5;
  const pillW = drawPill(ctx, {
    x: innerX + innerW, y: pillY, h: pillH,
    text: 'LIRIK',
    fontSize: Math.max(8.5, Math.round(s(9.5))),
    padX: Math.round(s(10)),
    th, isLight,
    activeMix: pillActive,
    dot: true,
    dotPulse: staticMode ? 0.2 : bass,
    align: 'right'
  });

  // Main lyric text
  const lyricY = headY + covSz + Math.round(s(22));
  const staticHeroIdx = staticMode
    ? Math.min(Math.max(0, layout.tokens.length - 1), Math.floor(layout.tokens.length * 0.5))
    : -1;

  drawSyncedLyricRows(ctx, layout, {
    x: innerX, y: lyricY,
    align: 'left',
    absSec: absAudioSec,
    spriteCache: staticMode ? null : spriteCache,
    cachePrefix: `ut_${index}`,
    th, isLight,
    revealMode: splitSyllables ? 'pop' : 'dim',
    splitSyllables,
    withBlur,
    showUnderline: false,
    staticHeroIdx,
    alpha: 1
  });

  if (layout.bgText) {
    const bgSz = Math.round(s(14));
    const bgFont = `italic 500 ${bgSz}px ${FONT_BODY}`;
    const bgP = staticMode ? 1 : seg(localSec, 0.14, 0.30, EASE_UI_SNAPPY);
    ctx.save();
    ctx.font = bgFont;
    const clipped = truncateText(ctx, layout.bgText, innerW);
    ctx.restore();
    drawTextRiseLine(ctx, clipped, {
      x: innerX,
      y: lyricY + layout.totalH + Math.round(s(14)),
      fontStr: bgFont,
      color: hexToRgba(textCol, 0.55),
      align: 'left',
      p: bgP,
      lift: s(8),
      lineH: bgSz * 1.4,
      alpha: 1
    });
  }

  // Inline line-progress hairline inside bottom of toast card
  const barY = baseY + cardH - Math.round(s(16));
  const barH = Math.max(2.5, Math.round(s(3)));
  roundRectPath(ctx, innerX, barY, innerW, barH, barH * 0.5);
  ctx.fillStyle = isLight ? 'rgba(22,21,19,0.10)' : 'rgba(255,255,255,0.12)';
  ctx.fill();
  const lp = staticMode ? 0.58 : clamp(localSec / Math.max(0.25, lineDur), 0, 1);
  roundRectPath(ctx, innerX, barY, Math.max(barH, innerW * lp), barH, barH * 0.5);
  ctx.fillStyle = hexToRgba(accent, 0.88);
  ctx.fill();

  // Optional subtle pointer hover/tap on corner pill
  if (showCursor) {
    const targetX = innerX + innerW - pillW * 0.35;
    const targetY = pillY + pillH * 0.62;
    if (staticMode) {
      drawCursor(ctx, { x: targetX + s(12), y: targetY + s(10), size: s(22), press: 0, ripple: 0, th, isLight, alpha: 0.9 });
    } else {
      const moveIn = seg(localSec, 0.04, Math.min(0.46, tapStart + 0.08), EASE_OUT);
      const fadeOut = 1 - seg(localSec, tapStart + 0.46, 0.32, EASE_UI_SNAPPY);
      const curA = Math.min(moveIn * 2.2, 1) * fadeOut;
      if (curA > 0.01) {
        const startX = cardX + cardW + s(24);
        const startY = baseY - s(16);
        const cxCur = startX + (targetX - startX) * moveIn;
        const cyCur = startY + (targetY - startY) * moveIn;
        drawCursor(ctx, { x: cxCur, y: cyCur, size: s(22), press, ripple, th, isLight, alpha: curA });
      }
    }
  }

  ctx.restore();
  ctx.restore();
}

function measureToastHeight(layout, s, isSq) {
  const bgExtra = layout.bgText ? Math.round(s(26)) : 0;
  const minH = Math.round(s(isSq ? 196 : 210));
  const maxH = Math.round(s(isSq ? 320 : 370));
  return clamp(layout.totalH + bgExtra + Math.round(s(122)), minH, maxH);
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

  const norm = lines.map((l) => (typeof l === 'string' ? { text: l } : l)).filter((l) => l?.text);
  const activeIdx = norm.length > 1 ? Math.min(2, norm.length - 1) : 0;
  const activeLine = norm[activeIdx] || { text: meta.title };
  const prevTexts = norm.slice(Math.max(0, activeIdx - 2), activeIdx).map((l) => l.text);

  const cardW = Math.round(W * 0.86);
  const innerW = cardW - Math.round(s(48));
  const layout = buildLyricRows(ctx, activeLine, {
    maxW: innerW,
    maxLines: isSq ? 3 : 4,
    baseFontSize: Math.round(s(34)),
    minFontSize: Math.round(s(18)),
    weight: '700',
    fontFamily: FONT_DISPLAY,
    splitSyllables
  });
  const cardH = measureToastHeight(layout, s, isSq);

  const sprites = createSpriteCache({ isMobile: false });
  const shadow = sprites.getCardShadowSprite('sh', cardW, cardH, Math.round(s(22)), {
    blur: Math.round(s(32)),
    offsetY: Math.round(s(16)),
    color: cardShadowColor(th, isLight)
  });

  drawToastScene(ctx, {
    W, H, isSq, th, isLight, coverImg,
    layout, prevTexts, spriteCache: null, shadowSprite: shadow,
    cardW, cardH,
    index: activeIdx, total: Math.max(1, norm.length),
    splitSyllables, showCursor, staticMode: true
  });

  sprites.dispose();
  if (grid) grid.dispose();

  if (standalone) {
    drawSceneHud(ctx, {
      W, H, th, isLight, brandIcon,
      trackLabel: `${meta.title} — ${meta.artist}`,
      prog: norm.length > 1 ? (activeIdx + 1) / norm.length : 0.58,
      activeIdx, total: Math.max(1, norm.length),
      scale: s(1)
    });
  }
}

export function createSegment(segEnv) {
  const { W, H, isSq, th, isLight, coverImg, item, prevItems = [], index = 0, total = 1, startSec = 0, endSec = 3, isMobile = false, options = {} } = segEnv;
  const s = createScale(W, H);
  const splitSyllables = options.unit === 'syllable';
  const showCursor = options.showCursor !== false;
  const withBlur = !isMobile && !isLight;
  const cardW = Math.round(W * 0.86);
  const innerW = cardW - Math.round(s(48));
  const prevTexts = (Array.isArray(prevItems) ? prevItems : []).slice(-2).map((it) => String(it?.text || '').trim()).filter(Boolean);
  const lineDur = Math.max(0.35, endSec - startSec);

  const spriteCache = createSpriteCache({ isMobile });
  let layout = null;
  let shadow = null;
  let cardH = Math.round(s(240));

  return {
    draw(ctx, frame) {
      if (!layout) {
        layout = buildLyricRows(ctx, item || { text: '' }, {
          maxW: innerW,
          maxLines: isSq ? 3 : 4,
          baseFontSize: Math.round(s(34)),
          minFontSize: Math.round(s(18)),
          weight: '700',
          fontFamily: FONT_DISPLAY,
          splitSyllables
        });
        cardH = measureToastHeight(layout, s, isSq);
      }
      if (!shadow) {
        shadow = spriteCache.getCardShadowSprite('sh', cardW, cardH, Math.round(s(22)), {
          blur: Math.round(s(30)),
          offsetY: Math.round(s(15)),
          color: cardShadowColor(th, isLight)
        });
      }

      drawToastScene(ctx, {
        W, H, isSq, th, isLight, coverImg,
        layout, prevTexts, spriteCache, shadowSprite: shadow,
        cardW, cardH,
        index, total,
        absAudioSec: frame.absAudioSec,
        localSec: frame.localSec ?? 0,
        elapsedSec: frame.elapsedSec ?? 0,
        lineDur,
        bass: frame.bass ?? 0,
        splitSyllables,
        withBlur,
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
    transition: i % 2 === 1 ? 'slide-up' : 'cross-card',
    transitionDur: transDur,
    create: () => createSegment({
      ...env, item,
      prevItems: items.slice(Math.max(0, i - 2), i),
      index: i, total: items.length,
      startSec: timings[i].startSec, endSec: timings[i].endSec
    })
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
        grid.draw(ctx, W, H, { offsetX: -e * 3.5, offsetY: e * 4.0, alpha: 1 });
      }
      sequencer.draw(ctx, frame);
    },
    dispose() {
      sequencer.dispose();
      if (grid) grid.dispose();
    }
  };
}

export default { id: 'ui_toast_stack', name: 'UI Toast', wordSyncedOnly: false, isMograph: true, renderStatic, createSegment, createSession };
