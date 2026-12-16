/* Scene: UI Story — full combined UI/UX lyric edit choreography driven by Bento Type curves */
import { clamp, lerp, EASE_UI_SNAPPY, getBentoCurve } from '../core/easing.js';
import { seg, buildLineTimings, resolveTransitionDur } from '../core/timeline.js';
import { createScale, getTrackMeta } from '../core/draw.js';
import { createSequencer } from '../core/sequencer.js';
import { drawAppSwitcherBackdrop, drawRoundedCard } from '../effects/transition.js';
import { drawStatusIsland, normalizeLines } from '../ui/status-island.js';
import uiChat from './ui-chat.js';
import uiThread from './ui-thread-card.js';
import uiThought from './ui-thought-note.js';
import uiAiReply from './ui-ai-reply.js';
import uiLyric from './ui-lyric-player.js';
import uiPaper from './ui-paper-split.js';
import uiOutro from './ui-outro-minimal.js';

const SCENE_MODS = {
  ui_chat: uiChat,
  ui_thread_card: uiThread,
  ui_thought_note: uiThought,
  ui_ai_reply: uiAiReply,
  ui_lyric_player: uiLyric,
  ui_paper_split: uiPaper,
  ui_outro_minimal: uiOutro
};

const SCENE_META = {
  ui_chat: { label: 'Pesan', accent: '#22c55e' },
  ui_thread_card: { label: 'Utas', accent: '#3b82f6' },
  ui_thought_note: { label: 'Catatan', accent: '#f59e0b' },
  ui_ai_reply: { label: 'Balasan', accent: '#8b5cf6' },
  ui_lyric_player: { label: 'Lirik', accent: '#ec4899' },
  ui_paper_split: { label: 'Kertas', accent: '#eab308' },
  ui_outro_minimal: { label: 'Penutup', accent: '#64748b' }
};

function range(start, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(start + i);
  return out;
}

// Build an adaptive choreography plan mirroring the reference edit's exact scene order & transitions
export function resolveStoryPlan(count) {
  const n = Math.max(1, Math.floor(Number(count) || 1));
  if (n === 1) {
    return [{ sceneId: 'ui_ai_reply', lineIndices: [0], transition: 'none', mode: 'reply' }];
  }
  if (n === 2) {
    return [
      { sceneId: 'ui_chat', lineIndices: [0], transition: 'none', mode: 'light' },
      { sceneId: 'ui_ai_reply', lineIndices: [1], transition: 'drop-dark', mode: 'reply' }
    ];
  }
  if (n === 3) {
    return [
      { sceneId: 'ui_chat', lineIndices: [0], transition: 'none', mode: 'light' },
      { sceneId: 'ui_ai_reply', lineIndices: [1], transition: 'drop-dark', mode: 'reply' },
      { sceneId: 'ui_paper_split', lineIndices: [2], transition: 'app-switcher' }
    ];
  }
  if (n === 4) {
    return [
      { sceneId: 'ui_chat', lineIndices: [0], transition: 'none', mode: 'light' },
      { sceneId: 'ui_thread_card', lineIndices: [1], transition: 'card-drop' },
      { sceneId: 'ui_ai_reply', lineIndices: [2], transition: 'drop-dark', mode: 'reply' },
      { sceneId: 'ui_paper_split', lineIndices: [3], transition: 'app-switcher' }
    ];
  }
  if (n === 5) {
    return [
      { sceneId: 'ui_chat', lineIndices: [0], transition: 'none', mode: 'light' },
      { sceneId: 'ui_thread_card', lineIndices: [1], transition: 'card-drop' },
      { sceneId: 'ui_ai_reply', lineIndices: [2], transition: 'drop-dark', mode: 'reply' },
      { sceneId: 'ui_lyric_player', lineIndices: [3], transition: 'app-switcher' },
      { sceneId: 'ui_paper_split', lineIndices: [4], transition: 'push-up' }
    ];
  }

  // Full 6-beat arc (n >= 6): Chat -> Thread -> Thought -> Reply -> Lyric -> Paper
  const chatCount = n >= 9 ? 3 : (n >= 7 ? 2 : 1);
  const aiCount = n >= 8 ? 2 : 1;
  const paperCount = Math.max(1, n - (chatCount + 1 + 1 + aiCount + 1));

  let cur = 0;
  const chatIdx = range(cur, chatCount); cur += chatCount;
  const threadIdx = [cur++];
  const thoughtIdx = [cur++];
  const aiIdx = range(cur, aiCount); cur += aiCount;
  const lyricIdx = [cur++];
  const paperIdx = range(cur, paperCount);

  return [
    { sceneId: 'ui_chat', lineIndices: chatIdx, transition: 'none', mode: chatCount >= 3 ? 'auto' : 'light' },
    { sceneId: 'ui_thread_card', lineIndices: threadIdx, transition: 'card-drop' },
    { sceneId: 'ui_thought_note', lineIndices: thoughtIdx, transition: 'whip-left' },
    { sceneId: 'ui_ai_reply', lineIndices: aiIdx, transition: 'drop-dark', mode: aiCount >= 2 ? 'dialog' : 'reply' },
    { sceneId: 'ui_lyric_player', lineIndices: lyricIdx, transition: 'app-switcher' },
    { sceneId: 'ui_paper_split', lineIndices: paperIdx, transition: 'push-up' }
  ];
}

function getRawItemEndSec(item) {
  if (!item) return NaN;
  const tw = Array.isArray(item.timedWords) && item.timedWords.length ? item.timedWords : null;
  const rawW = !tw && Array.isArray(item.words) && item.words.length ? item.words : null;
  const lastW = tw ? tw[tw.length - 1] : (rawW ? rawW[rawW.length - 1] : null);
  if (Number.isFinite(lastW?.endSec)) return Number(lastW.endSec);
  if (Number.isFinite(item.endSec)) return Number(item.endSec);
  return NaN;
}

function renderOffscreen(W, H, drawFn) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  drawFn(g);
  return c;
}

export function renderStatic(ctx, env) {
  const { W, H, isSq, coverImg, track, lines = [], options = {}, standalone = true } = env;
  const s = createScale(W, H);
  const meta = getTrackMeta(track);
  const showIsland = options.island !== false;
  const norm = normalizeLines(lines, meta.title);

  // Iconic diagonal purple-indigo-blue app-switcher backdrop
  drawAppSwitcherBackdrop(ctx, W, H);

  const chatLines = norm.slice(0, Math.min(3, norm.length));
  const lyricLines = norm.length >= 2 ? norm : [norm[0]];
  const paperLines = norm.length >= 3 ? norm : lyricLines;
  const childOpts = { ...options, island: showIsland };

  const leftBuf = renderOffscreen(W, H, (g) => {
    uiChat.renderStatic(g, { ...env, lines: chatLines, standalone: false, options: { ...childOpts, mode: 'light', side: 'alt' } });
  });
  const rightBuf = renderOffscreen(W, H, (g) => {
    uiPaper.renderStatic(g, { ...env, lines: paperLines, standalone: false, options: { ...childOpts, highlight: 'yellow' } });
  });
  const centerBuf = renderOffscreen(W, H, (g) => {
    uiLyric.renderStatic(g, { ...env, lines: lyricLines, standalone: false, options: { ...childOpts, glow: true } });
  });

  const halfX = W * 0.5;
  const halfY = H * 0.5 + s(showIsland ? 14 : 4);
  const heroScale = isSq ? 0.60 : 0.64;
  const sideScale = heroScale * 0.90;
  const spread = W * (isSq ? 0.50 : 0.52);

  drawRoundedCard(ctx, leftBuf, {
    cx: halfX - spread, cy: halfY + s(18), W, H,
    scale: sideScale, rot: -0.055, radius: s(28),
    shadowAlpha: 0.9, label: 'Pesan', accent: SCENE_META.ui_chat.accent, labelAlpha: 0.78, s
  });
  drawRoundedCard(ctx, rightBuf, {
    cx: halfX + spread, cy: halfY + s(18), W, H,
    scale: sideScale, rot: 0.055, radius: s(28),
    shadowAlpha: 0.9, label: 'Kertas', accent: SCENE_META.ui_paper_split.accent, labelAlpha: 0.78, s
  });
  drawRoundedCard(ctx, centerBuf, {
    cx: halfX, cy: halfY, W, H,
    scale: heroScale, rot: 0, radius: s(30),
    shadowAlpha: 1, label: 'Lirik', accent: SCENE_META.ui_lyric_player.accent, labelAlpha: 1, s
  });

  leftBuf.width = 0;
  rightBuf.width = 0;
  centerBuf.width = 0;

  if (standalone && showIsland) {
    drawStatusIsland(ctx, {
      W, H, coverImg,
      bass: 0.24, freqBins: null, elapsedSec: 1.5,
      lightMix: 0, idle: false
    });
  }
}

export function createSession(env) {
  const { W, H, coverImg, track, items = [], clipStart = 0, clipDur = 6, hasTiming = false, options = {}, standalone = true } = env;
  const meta = getTrackMeta(track);
  const showIsland = options.island !== false;
  const easingMode = ['relay', 'ease-out', 'ease-in-out', 'spring'].includes(options.easing) ? options.easing : 'relay';
  const wordZoom = options.wordZoom ?? 'medium';
  const baseTransDur = resolveTransitionDur(options.transSpeed);
  const includeOutro = options.outro !== false;
  const unit = options.unit === 'syllable' ? 'syllable' : 'word';

  const safeItems = normalizeLines(items, meta.title);
  const timings = buildLineTimings(safeItems, clipStart, clipDur, hasTiming);
  const clipEnd = Math.max(clipStart + Math.max(0.8, clipDur), timings[timings.length - 1].endSec);

  // Stamp exact global timings onto each item so child scenes stay locked to the exact same timeline
  const stampedItems = safeItems.map((it, i) => ({
    ...it,
    startSec: timings[i].startSec,
    endSec: timings[i].endSec
  }));

  const plan = resolveStoryPlan(safeItems.length);
  let curveIdx = 0;

  const segments = plan.map((entry, idx) => {
    const firstIdx = entry.lineIndices[0];
    const lastIdx = entry.lineIndices[entry.lineIndices.length - 1];
    const startSec = timings[firstIdx].startSec;
    const endSec = idx + 1 < plan.length
      ? timings[plan[idx + 1].lineIndices[0]].startSec
      : timings[lastIdx].endSec;
    const swapT = idx === 0 ? timings[0].swapT : startSec;
    const kind = idx === 0 ? 'none' : entry.transition;
    const isFast = kind === 'whip-left' || kind === 'drop-dark' || kind === 'card-drop';
    const curve = idx === 0 ? { fn: null, midX: 0.5 } : getBentoCurve(easingMode, curveIdx++, { fast: isFast });
    const tDur = kind === 'app-switcher'
      ? clamp(baseTransDur * 1.65, 0.72, 1.05)
      : (kind === 'whip-left' ? clamp(baseTransDur * 0.72, 0.24, 0.44) : baseTransDur);
    const metaInfo = SCENE_META[entry.sceneId] || { label: '', accent: '#6366f1' };

    return {
      sceneId: entry.sceneId,
      mode: entry.mode,
      lineIndices: entry.lineIndices,
      startSec,
      endSec: Math.max(startSec + 0.25, endSec),
      swapT,
      transition: kind,
      transitionDur: tDur,
      transitionEase: curve.fn,
      midX: curve.midX,
      label: metaInfo.label,
      badgeAccent: metaInfo.accent,
      isOutro: false,
      create() {
        const mod = SCENE_MODS[entry.sceneId] || uiAiReply;
        const childOpts = { unit, island: showIsland, wordZoom, easing: easingMode };
        let childItems = entry.lineIndices.map((li) => stampedItems[li]);
        let childClipStart = startSec;
        let childClipEnd = Math.max(startSec + 0.25, endSec);

        if (entry.sceneId === 'ui_chat') {
          childOpts.mode = entry.mode || 'auto';
          childOpts.side = 'alt';
          childOpts.tilt = true;
        } else if (entry.sceneId === 'ui_thread_card') {
          childOpts.cardStyle = 'hero';
          if (firstIdx > 0) {
            childItems = [stampedItems[firstIdx - 1], ...childItems];
            childClipStart = timings[firstIdx - 1].startSec;
          }
        } else if (entry.sceneId === 'ui_thought_note') {
          childOpts.accentPop = 'redgreen';
        } else if (entry.sceneId === 'ui_ai_reply') {
          childOpts.mode = entry.mode || (entry.lineIndices.length >= 2 ? 'dialog' : 'reply');
          childOpts.showCursor = true;
          if (childOpts.mode === 'reply' && firstIdx > 0) {
            childItems = [stampedItems[firstIdx - 1], ...childItems];
            childClipStart = timings[firstIdx - 1].startSec;
          }
        } else if (entry.sceneId === 'ui_lyric_player') {
          childOpts.glow = true;
          childItems = stampedItems;
          childClipStart = clipStart;
          childClipEnd = clipEnd;
        } else if (entry.sceneId === 'ui_paper_split') {
          childOpts.highlight = 'yellow';
          childOpts.zoom = true;
          childItems = stampedItems;
          childClipStart = clipStart;
          childClipEnd = clipEnd;
        }

        const inner = mod.createSession({
          ...env,
          items: childItems,
          clipStart: childClipStart,
          clipDur: Math.max(0.5, childClipEnd - childClipStart),
          hasTiming: true,
          options: childOpts,
          standalone: false
        });

        const needsPreRollClamp = entry.sceneId === 'ui_paper_split'
          || entry.sceneId === 'ui_lyric_player'
          || (entry.sceneId === 'ui_thread_card' && firstIdx > 0)
          || (entry.sceneId === 'ui_ai_reply' && childOpts.mode === 'reply' && firstIdx > 0);
        if (entry.sceneId === 'ui_paper_split') {
          const segDef = segments[idx];
          const segSpan = Math.max(0.4, (segDef ? segDef.endSec : endSec) - startSec);
          return {
            draw(c, fr) {
              const safeAbs = Math.max(startSec, fr.absAudioSec ?? startSec);
              const localProg = clamp((safeAbs - startSec) / segSpan, 0, 1);
              inner.draw(c, { ...fr, absAudioSec: safeAbs, prog: localProg });
            },
            dispose: () => inner.dispose?.()
          };
        }
        if (needsPreRollClamp) {
          return {
            draw(c, fr) {
              const safeAbs = Math.max(startSec, fr.absAudioSec ?? startSec);
              inner.draw(c, { ...fr, absAudioSec: safeAbs });
            },
            dispose: () => inner.dispose?.()
          };
        }
        return inner;
      }
    };
  });

  // Optional trailing outro card on pitch black when tail space is available (never steals sung lyrics)
  if (includeOutro && safeItems.length >= 2 && segments.length >= 2) {
    const lastSeg = segments[segments.length - 1];
    const rawLastEnd = getRawItemEndSec(safeItems[safeItems.length - 1]);
    let outroStart = NaN;
    if (hasTiming && Number.isFinite(rawLastEnd) && clipEnd - rawLastEnd >= 0.75) {
      outroStart = rawLastEnd + 0.08;
    } else if (!hasTiming && lastSeg.endSec - lastSeg.startSec >= 2.2) {
      outroStart = lastSeg.endSec - Math.min(1.45, (lastSeg.endSec - lastSeg.startSec) * 0.34);
    }
    if (Number.isFinite(outroStart) && outroStart > lastSeg.startSec + 0.55 && clipEnd - outroStart >= 0.55) {
      lastSeg.endSec = outroStart;
      const outroDur = Math.max(0.55, clipEnd - outroStart);
      segments.push({
        sceneId: 'ui_outro_minimal',
        lineIndices: [],
        startSec: outroStart,
        endSec: clipEnd,
        swapT: outroStart,
        transition: 'cut',
        transitionDur: 0.18,
        transitionEase: null,
        midX: 0.5,
        label: SCENE_META.ui_outro_minimal.label,
        badgeAccent: SCENE_META.ui_outro_minimal.accent,
        isOutro: true,
        create() {
          const inner = uiOutro.createSession({
            ...env,
            items: [{ text: meta.title, startSec: outroStart, endSec: clipEnd }],
            clipStart: outroStart,
            clipDur: outroDur,
            hasTiming: true,
            options: { content: 'title', unit, island: showIsland, wordZoom, easing: easingMode },
            standalone: false
          });
          return {
            draw(c, fr) {
              // Cap localProg before ui-outro's internal fade so extras.js fadeOut does not double-fade
              const p = clamp(((fr.absAudioSec ?? outroStart) - outroStart) / Math.max(0.4, outroDur), 0, 0.78);
              inner.draw(c, { ...fr, prog: p });
            },
            dispose: () => inner.dispose?.()
          };
        }
      });
    }
  }

  function getSegmentLightMix(segDef, absSec) {
    if (!segDef) return 0;
    if (segDef.sceneId === 'ui_thought_note' || segDef.sceneId === 'ui_paper_split') return 1;
    if (segDef.sceneId === 'ui_chat') {
      if (segDef.mode === 'focus') return 0;
      if (segDef.mode === 'light') return 1;
      const len = segDef.lineIndices.length;
      const focusIdx = len >= 4 ? Math.max(2, len - 2) : (len === 3 ? 2 : len);
      if (focusIdx < len) {
        const fTime = timings[segDef.lineIndices[focusIdx]]?.startSec ?? 0;
        return 1 - seg(absSec, fTime - 0.12, 0.56, EASE_UI_SNAPPY);
      }
      return 1;
    }
    return 0;
  }

  const sequencer = createSequencer({
    W, H, segments,
    onChrome(ctx, frame, state) {
      if (!standalone || !showIsland) return;
      const absSec = frame.absAudioSec ?? clipStart;
      const tr = state.transition;
      let lightMix = getSegmentLightMix(segments[state.activeIdx], absSec);
      let isIdle = Boolean(segments[state.activeIdx]?.isOutro);

      if (tr && tr.active) {
        const lA = getSegmentLightMix(segments[tr.fromIdx], absSec);
        const lB = getSegmentLightMix(segments[tr.toIdx], absSec);
        if (tr.kind === 'cut') {
          const useTo = tr.u >= (tr.midX ?? 0.5);
          lightMix = useTo ? lB : lA;
          isIdle = Boolean(segments[useTo ? tr.toIdx : tr.fromIdx]?.isOutro);
        } else if (tr.kind === 'app-switcher') {
          const base = lerp(lA, lB, clamp(tr.u, 0, 1));
          const dip = Math.sin(clamp(tr.u, 0, 1) * Math.PI);
          lightMix = base * (1 - clamp(dip * 1.45, 0, 1));
          isIdle = false;
        } else {
          lightMix = lerp(lA, lB, clamp(tr.u, 0, 1));
          isIdle = false;
        }
      }

      drawStatusIsland(ctx, {
        W, H, coverImg,
        bass: frame.bass ?? 0,
        freqBins: frame.freqBins ?? null,
        elapsedSec: frame.elapsedSec ?? 0,
        lightMix,
        idle: isIdle
      });
    }
  });

  return {
    sequencer,
    plan,
    segments,
    draw(ctx, frame) {
      sequencer.draw(ctx, frame);
    },
    dispose() {
      sequencer.dispose();
    }
  };
}

export default {
  id: 'ui_story',
  name: 'UI Story',
  badge: 'Baru',
  wordSyncedOnly: false,
  isMograph: true,
  fixedTheme: true,
  supportsIsland: true,
  renderStatic,
  createSession
};
