/* Scene: UI Player — floating Swiss Bento app window with live synced lyrics & equalizer bar */
import { clamp, spring01, EASE_UI_SNAPPY } from '../core/easing.js';
import { seg, buildLineTimings, resolveTransitionDur } from '../core/timeline.js';
import { hexToRgba } from '../core/color.js';
import { FONT_DISPLAY, FONT_BODY, createScale, drawCoverArt, truncateText, getTrackMeta } from '../core/draw.js';
import { buildLyricRows } from '../core/lyrics.js';
import { createSpriteCache } from '../core/sprite-cache.js';
import { sampleAmbientFloat, applyCamera } from '../core/camera.js';
import { createSequencer } from '../core/sequencer.js';
import { createGridBg, drawCornerCrosshairs, drawSceneHud } from '../ui/grid-bg.js';
import { drawUiCard, cardShadowColor } from '../ui/card.js';
import { drawPill } from '../ui/pill.js';
import { drawPlayerBar } from '../ui/player-widget.js';
import { drawWindowHeader } from '../ui/window-frame.js';
import { drawSyncedLyricRows } from '../effects/text-wipe.js';
import { drawTextRiseLine } from '../effects/text-rise.js';

const pad2 = (n) => String(Math.max(1, n)).padStart(2, '0');

function cardSurfaceFill(th, isLight) {
  if (isLight) return 'rgba(255,255,255,0.88)';
  if (th?.useBlur) return 'rgba(14,14,18,0.74)';
  return 'rgba(20,20,26,0.86)';
}

function drawPlayerCard(ctx, {
  W, H, isSq, th, isLight, coverImg, track,
  layout, spriteCache, shadowSprite,
  index = 0, total = 1,
  absAudioSec = 0, localSec = 10, elapsedSec = 0,
  barProg = 0.38, currentSec = 42, totalSec = 180,
  bass = 0, freqBins = null,
  splitSyllables = false, withBlur = false,
  staticMode = false
}) {
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const textCol = th?.text || '#ffffff';

  const cardW = Math.round(W * 0.84);
  const cardH = Math.round(isSq ? H * 0.72 : H * 0.58);
  const cardX = Math.round((W - cardW) * 0.5);
  const cardY = Math.round((H - cardH) * 0.5);
  const radius = Math.round(s(24));
  const padX = Math.round(s(26));
  const headH = Math.round(s(44));

  const enter = staticMode ? 1 : spring01(Math.max(0, localSec + 0.08), { stiffness: 260, damping: 24 });
  const float = staticMode ? { x: 0, y: 0, rot: 0 } : sampleAmbientFloat(elapsedSec, { ampX: s(3.5), ampY: s(5.5), ampRot: 0.0045, speed: 0.9 });
  const beatScale = staticMode ? 1 : 1 + bass * 0.011;
  const entryScale = staticMode ? 1 : 0.94 + 0.06 * enter;
  const entryY = staticMode ? 0 : (1 - enter) * s(20);

  ctx.save();
  applyCamera(ctx, W, H, {
    x: float.x,
    y: float.y + entryY,
    scale: entryScale * beatScale,
    rot: float.rot
  });

  // Subtle Swiss corner crosshairs flanking the card
  const crossOff = Math.round(s(14));
  drawCornerCrosshairs(ctx, cardX - crossOff, cardY - crossOff, cardW + crossOff * 2, cardH + crossOff * 2, textCol, s(6), isLight ? 0.2 : 0.16);

  drawUiCard(ctx, {
    x: cardX, y: cardY, w: cardW, h: cardH, radius,
    th, isLight,
    fill: cardSurfaceFill(th, isLight),
    highlightTop: true,
    accentBar: 'top',
    shadow: shadowSprite,
    alpha: 1
  });

  // Window chrome header
  drawWindowHeader(ctx, {
    x: cardX, y: cardY, w: cardW, h: headH,
    label: 'NeyhraMusic',
    rightLabel: `${pad2(index + 1)} / ${pad2(total)}`,
    th, isLight, scale: s(1), alpha: 1
  });

  // Track meta row + morphing status pill
  const metaP = staticMode ? 1 : seg(localSec, 0.02, 0.28, EASE_UI_SNAPPY);
  const rowY = cardY + headH + Math.round(s(22));
  const covSz = Math.round(s(50));
  const innerX = cardX + padX;
  const innerW = cardW - padX * 2;

  ctx.save();
  ctx.translate(0, (1 - metaP) * s(10));
  ctx.globalAlpha *= metaP;
  drawCoverArt(
    ctx, coverImg, innerX, rowY, covSz, Math.round(s(12)),
    isLight ? 'rgba(22,21,19,0.08)' : 'rgba(255,255,255,0.10)',
    hexToRgba(textCol, 0.45)
  );

  const pillH = Math.round(s(24));
  const pillW = drawPill(ctx, {
    x: innerX + innerW,
    y: rowY + (covSz - pillH) * 0.5,
    h: pillH,
    text: 'SEDANG DIPUTAR',
    fontSize: Math.max(8.5, Math.round(s(9.5))),
    padX: Math.round(s(10)),
    th, isLight,
    activeMix: staticMode ? 0.18 : 0.14 + bass * 0.35,
    dot: true,
    dotPulse: staticMode ? 0.3 : bass,
    align: 'right'
  });

  const tx = innerX + covSz + Math.round(s(14));
  const maxMetaW = Math.max(40, innerW - covSz - pillW - Math.round(s(26)));
  ctx.font = `700 ${Math.round(s(17))}px ${FONT_DISPLAY}`;
  ctx.fillStyle = textCol;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(truncateText(ctx, meta.title, maxMetaW), tx, rowY + covSz * 0.34);

  ctx.font = `500 ${Math.round(s(13))}px ${FONT_BODY}`;
  ctx.fillStyle = hexToRgba(textCol, 0.62);
  ctx.fillText(truncateText(ctx, meta.artist, maxMetaW), tx, rowY + covSz * 0.72);
  ctx.restore();

  // Hairline divider
  const divY = rowY + covSz + Math.round(s(18));
  ctx.fillStyle = isLight ? 'rgba(22,21,19,0.09)' : 'rgba(255,255,255,0.10)';
  ctx.fillRect(innerX, divY, innerW, 1);

  // Center lyric body
  const footH = Math.round(s(58));
  const bodyTop = divY + Math.round(s(16));
  const bodyBot = cardY + cardH - footH - Math.round(s(12));
  const bodyH = Math.max(40, bodyBot - bodyTop);
  const bgGap = layout.bgText ? Math.round(s(12)) : 0;
  const bgSz = Math.round(s(15));
  const bgH = layout.bgText ? bgSz * 1.3 + bgGap : 0;
  const contentH = layout.totalH + bgH;
  const lyricY = bodyTop + Math.max(0, (bodyH - contentH) * 0.5);

  const staticHeroIdx = staticMode
    ? Math.min(Math.max(0, layout.tokens.length - 1), Math.floor(layout.tokens.length * 0.45))
    : -1;

  drawSyncedLyricRows(ctx, layout, {
    x: innerX,
    y: lyricY,
    align: 'left',
    absSec: absAudioSec,
    spriteCache: staticMode ? null : spriteCache,
    cachePrefix: `up_${index}`,
    th, isLight,
    revealMode: splitSyllables ? 'pop' : 'dim',
    splitSyllables,
    withBlur,
    showUnderline: true,
    staticHeroIdx,
    alpha: 1
  });

  if (layout.bgText) {
    const bgP = staticMode ? 1 : seg(localSec, 0.16, 0.32, EASE_UI_SNAPPY);
    const bgFont = `italic 500 ${bgSz}px ${FONT_BODY}`;
    ctx.save();
    ctx.font = bgFont;
    const bgClipped = truncateText(ctx, layout.bgText, innerW);
    ctx.restore();
    drawTextRiseLine(ctx, bgClipped, {
      x: innerX,
      y: lyricY + layout.totalH + bgGap + bgSz * 0.5,
      fontStr: bgFont,
      color: hexToRgba(textCol, 0.56),
      align: 'left',
      p: bgP,
      lift: s(10),
      lineH: bgSz * 1.4,
      alpha: 1
    });
  }

  // Player progress footer
  const barY = cardY + cardH - footH + Math.round(s(12));
  drawPlayerBar(ctx, {
    x: innerX, y: barY, w: innerW,
    progress: barProg,
    currentSec,
    totalSec,
    bass: staticMode ? 0.25 : bass,
    freqBins: staticMode ? null : freqBins,
    elapsedSec,
    th, isLight,
    scale: s(1),
    showBars: true,
    alpha: 1
  });

  ctx.restore();
}

export function renderStatic(ctx, env) {
  const { W, H, isSq, th, isLight, coverImg, brandIcon, track, lines = [], options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const splitSyllables = options.unit === 'syllable';
  const showGrid = standalone && options.bgGrid !== false;

  let grid = null;
  if (showGrid) {
    grid = createGridBg({ th, isLight, step: Math.round(s(40)) });
    grid.draw(ctx, W, H, { alpha: 1 });
  }

  const rawLine = lines[0] || { text: getTrackMeta(track).title };
  const lineObj = typeof rawLine === 'string' ? { text: rawLine } : rawLine;
  const cardW = Math.round(W * 0.84);
  const cardH = Math.round(isSq ? H * 0.72 : H * 0.58);
  const innerW = cardW - Math.round(s(52));

  const layout = buildLyricRows(ctx, lineObj, {
    maxW: innerW,
    maxLines: isSq ? 3 : 4,
    baseFontSize: Math.round(s(36)),
    minFontSize: Math.round(s(18)),
    weight: '700',
    fontFamily: FONT_DISPLAY,
    splitSyllables
  });

  const sprites = createSpriteCache({ isMobile: false });
  const shadow = sprites.getCardShadowSprite('sh', cardW, cardH, Math.round(s(24)), {
    blur: Math.round(s(34)),
    offsetY: Math.round(s(16)),
    color: cardShadowColor(th, isLight)
  });

  const meta = getTrackMeta(track);
  const tot = meta.durationSec > 5 ? meta.durationSec : 196;
  const cur = Math.round(tot * 0.34);

  drawPlayerCard(ctx, {
    W, H, isSq, th, isLight, coverImg, track,
    layout, spriteCache: null, shadowSprite: shadow,
    index: 0, total: Math.max(1, lines.length),
    barProg: 0.34, currentSec: cur, totalSec: tot,
    splitSyllables, staticMode: true
  });

  sprites.dispose();
  if (grid) grid.dispose();

  if (standalone) {
    drawSceneHud(ctx, {
      W, H, th, isLight, brandIcon,
      trackLabel: `${meta.title} — ${meta.artist}`,
      prog: 0.34, activeIdx: 0, total: Math.max(1, lines.length),
      scale: s(1)
    });
  }
}

export function createSegment(segEnv) {
  const { W, H, isSq, th, isLight, coverImg, track, item, index = 0, total = 1, clipStart = 0, clipDur = 6, isMobile = false, options = {} } = segEnv;
  const s = createScale(W, H);
  const splitSyllables = options.unit === 'syllable';
  const withBlur = !isMobile && !isLight;
  const meta = getTrackMeta(track);
  const cardW = Math.round(W * 0.84);
  const cardH = Math.round(isSq ? H * 0.72 : H * 0.58);
  const innerW = cardW - Math.round(s(52));
  const totalSec = meta.durationSec > 5 ? meta.durationSec : Math.max(clipStart + clipDur, clipDur);

  const spriteCache = createSpriteCache({ isMobile });
  let layout = null;
  let shadow = null;

  return {
    draw(ctx, frame) {
      if (!layout) {
        layout = buildLyricRows(ctx, item || { text: '' }, {
          maxW: innerW,
          maxLines: isSq ? 3 : 4,
          baseFontSize: Math.round(s(36)),
          minFontSize: Math.round(s(18)),
          weight: '700',
          fontFamily: FONT_DISPLAY,
          splitSyllables
        });
      }
      if (!shadow) {
        shadow = spriteCache.getCardShadowSprite('sh', cardW, cardH, Math.round(s(24)), {
          blur: Math.round(s(32)),
          offsetY: Math.round(s(16)),
          color: cardShadowColor(th, isLight)
        });
      }
      const curSec = meta.durationSec > 5 ? clamp(frame.absAudioSec, 0, totalSec) : clamp(frame.elapsedSec, 0, totalSec);
      const barProg = meta.durationSec > 5 ? clamp(curSec / totalSec, 0, 1) : clamp(frame.prog, 0, 1);

      drawPlayerCard(ctx, {
        W, H, isSq, th, isLight, coverImg, track,
        layout, spriteCache, shadowSprite: shadow,
        index, total,
        absAudioSec: frame.absAudioSec,
        localSec: frame.localSec ?? 0,
        elapsedSec: frame.elapsedSec ?? 0,
        barProg,
        currentSec: curSec,
        totalSec,
        bass: frame.bass ?? 0,
        freqBins: frame.freqBins ?? null,
        splitSyllables,
        withBlur,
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
    transition: i % 2 === 1 ? 'slide-up' : 'slide-left',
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
        grid.draw(ctx, W, H, { offsetX: e * 4.5, offsetY: e * 2.5, alpha: 1 });
      }
      sequencer.draw(ctx, frame);
    },
    dispose() {
      sequencer.dispose();
      if (grid) grid.dispose();
    }
  };
}

export default { id: 'ui_player_card', name: 'UI Player', wordSyncedOnly: false, isMograph: true, renderStatic, createSegment, createSession };
