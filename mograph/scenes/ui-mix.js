/* Scene: UI Mix — multi-scene director combining UI Player, UI Toast & UI Prompt in one video */
import { buildLineTimings, resolveTransitionDur } from '../core/timeline.js';
import { createScale, getTrackMeta } from '../core/draw.js';
import { createSequencer } from '../core/sequencer.js';
import { createGridBg, drawSceneHud } from '../ui/grid-bg.js';
import { pickMatchedTransition } from '../effects/transition.js';
import uiPlayer from './ui-player-card.js';
import uiToast from './ui-toast-stack.js';
import uiPrompt from './ui-search-prompt.js';

const SCENE_MAP = {
  ui_player_card: uiPlayer,
  ui_toast_stack: uiToast,
  ui_search_prompt: uiPrompt
};

const SCENE_TAGS = {
  ui_player_card: 'PLAYER',
  ui_toast_stack: 'NOTIF',
  ui_search_prompt: 'CARI'
};

export const PATTERNS = {
  auto: ['ui_player_card', 'ui_toast_stack', 'ui_search_prompt'],
  story: ['ui_search_prompt', 'ui_player_card', 'ui_toast_stack', 'ui_player_card'],
  duo: ['ui_player_card', 'ui_toast_stack']
};

export function resolveScenePlan(count, pattern = 'auto') {
  const seq = PATTERNS[pattern] || PATTERNS.auto;
  const out = [];
  for (let i = 0; i < Math.max(1, count); i++) {
    out.push(seq[i % seq.length]);
  }
  return out;
}

function renderOffscreenLayer(W, H, drawFn) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  drawFn(g);
  return c;
}

export function renderStatic(ctx, env) {
  const { W, H, isSq, th, isLight, brandIcon, track, lines = [], options = {} } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const showGrid = options.bgGrid !== false;

  let grid = null;
  if (showGrid) {
    grid = createGridBg({ th, isLight, step: Math.round(s(40)) });
    grid.draw(ctx, W, H, { alpha: 1 });
  }

  const norm = lines.map((l) => (typeof l === 'string' ? { text: l } : l)).filter((l) => l?.text);
  const l0 = norm[0] || { text: meta.title };
  const l1 = norm[1] || l0;
  const l2 = norm[2] || l1;

  // Back-left peeking UI Prompt sheet
  const backPrompt = renderOffscreenLayer(W, H, (g) => {
    uiPrompt.renderStatic(g, { ...env, lines: [l1], standalone: false, options: { ...options, bgGrid: false, showCursor: false } });
  });
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.translate(W * (isSq ? 0.34 : 0.36), H * (isSq ? 0.25 : 0.23));
  ctx.rotate(-0.055);
  ctx.scale(0.62, 0.62);
  ctx.drawImage(backPrompt, -W * 0.5, -H * 0.5, W, H);
  ctx.restore();
  backPrompt.width = 0;

  // Back-right peeking UI Toast sheet
  const backToast = renderOffscreenLayer(W, H, (g) => {
    uiToast.renderStatic(g, { ...env, lines: [l2], standalone: false, options: { ...options, bgGrid: false, showCursor: false } });
  });
  ctx.save();
  ctx.globalAlpha = 0.46;
  ctx.translate(W * (isSq ? 0.66 : 0.64), H * (isSq ? 0.77 : 0.78));
  ctx.rotate(0.048);
  ctx.scale(0.64, 0.64);
  ctx.drawImage(backToast, -W * 0.5, -H * 0.5, W, H);
  ctx.restore();
  backToast.width = 0;

  // Center hero UI Player sheet
  const heroPlayer = renderOffscreenLayer(W, H, (g) => {
    uiPlayer.renderStatic(g, { ...env, lines: [l0], standalone: false, options: { ...options, bgGrid: false } });
  });
  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.scale(isSq ? 0.88 : 0.92, isSq ? 0.88 : 0.92);
  ctx.drawImage(heroPlayer, -W * 0.5, -H * 0.5, W, H);
  ctx.restore();
  heroPlayer.width = 0;

  if (grid) grid.dispose();

  drawSceneHud(ctx, {
    W, H, th, isLight, brandIcon,
    trackLabel: `${meta.title} — ${meta.artist}`,
    prog: 0.33,
    activeIdx: 0,
    total: Math.max(3, norm.length),
    tag: 'CAMPUR',
    scale: s(1)
  });
}

export function createSession(env) {
  const { W, H, th, isLight, brandIcon, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {} } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const safeItems = Array.isArray(items) && items.length ? items : [{ text: meta.title }];
  const timings = buildLineTimings(safeItems, clipStart, clipDur, hasTiming);
  const plan = resolveScenePlan(safeItems.length, options.pattern || 'auto');
  const transDur = resolveTransitionDur(options.transSpeed);
  const transOverride = options.transition || 'auto';
  const showGrid = options.bgGrid !== false;
  const grid = showGrid ? createGridBg({ th, isLight, step: Math.round(s(40)) }) : null;

  const segments = safeItems.map((item, i) => {
    const sceneId = plan[i];
    const mod = SCENE_MAP[sceneId] || uiPlayer;
    const prevSceneId = i > 0 ? plan[i - 1] : sceneId;
    const kind = i === 0 ? 'none' : pickMatchedTransition(prevSceneId, sceneId, i, transOverride);
    return {
      sceneId,
      startSec: timings[i].startSec,
      endSec: timings[i].endSec,
      swapT: timings[i].swapT,
      transition: kind,
      transitionDur: transDur,
      create: () => mod.createSegment({
        ...env,
        item,
        prevItems: safeItems.slice(Math.max(0, i - 2), i),
        index: i,
        total: safeItems.length,
        startSec: timings[i].startSec,
        endSec: timings[i].endSec,
        options: { ...options, bgGrid: false }
      })
    };
  });

  const sequencer = createSequencer({
    W, H, segments,
    onChrome(ctx, frame, state) {
      const curSceneId = segments[state.activeIdx]?.sceneId || 'ui_player_card';
      drawSceneHud(ctx, {
        W, H, th, isLight, brandIcon,
        trackLabel: `${meta.title} — ${meta.artist}`,
        prog: frame.prog ?? 0,
        activeIdx: state.activeIdx,
        total: state.total,
        tag: SCENE_TAGS[curSceneId] || 'MIX',
        scale: s(1)
      });
    }
  });

  return {
    sequencer,
    plan,
    segments,
    draw(ctx, frame) {
      if (grid) {
        const e = frame.elapsedSec ?? 0;
        const bass = frame.bass ?? 0;
        // Continuous drifting grid across all cuts so background never tears during transitions
        grid.draw(ctx, W, H, { offsetX: e * 5.2, offsetY: e * 2.8, alpha: 0.92 + bass * 0.08 });
      }
      sequencer.draw(ctx, frame);
    },
    dispose() {
      sequencer.dispose();
      if (grid) grid.dispose();
    }
  };
}

export default { id: 'ui_mix', name: 'UI Mix', badge: 'Baru', wordSyncedOnly: false, isMograph: true, renderStatic, createSession };
