/* Timeline helpers for segment progress, stagger offsets, and midpoint-centered swap windows */
import { clamp } from './easing.js';

export function seg(t, start, dur, easeFn = null) {
  if (dur <= 1e-6) return t >= start ? 1 : 0;
  const u = clamp((t - start) / dur, 0, 1);
  return easeFn ? easeFn(u) : u;
}

export function stagger(t, baseStart, index, step, dur, easeFn = null) {
  return seg(t, baseStart + index * step, dur, easeFn);
}

// Compute a symmetric or slightly weighted transition window centered on `swapT`,
// clamped safely so adjacent transitions never overlap on fast lines.
export function computeSwapWindow(swapT, prevBound, nextBound, baseDur = 0.54, midX = 0.5) {
  const safeMid = clamp(midX, 0.25, 0.75);
  const maxPre = Math.max(0.08, (swapT - prevBound) * 0.44);
  const maxPost = Math.max(0.08, (nextBound - swapT) * 0.44);
  const dur = Math.max(0.18, Math.min(baseDur, maxPre / safeMid, maxPost / (1 - safeMid)));
  const preDur = dur * safeMid;
  const postDur = dur * (1 - safeMid);
  return { swapT, dur, midX: safeMid, preDur, postDur, tStart: swapT - preDur, tEnd: swapT + postDur };
}

export function resolveTransitionDur(speed) {
  if (speed === 'fast') return 0.38;
  if (speed === 'slow') return 0.76;
  return 0.54;
}

// Derive monotonically ordered [startSec, endSec, swapT] windows for lyric items
// whether they carry word-level timing, line-level timing, or no timing at all.
export function buildLineTimings(items, clipStart = 0, clipDur = 6, hasTiming = false) {
  const list = Array.isArray(items) && items.length ? items : [{ text: '' }];
  const n = list.length;
  const safeStart = Number.isFinite(clipStart) ? clipStart : 0;
  const safeDur = Math.max(0.8, Number.isFinite(clipDur) ? clipDur : n * 3);
  const clipEnd = safeStart + safeDur;
  const out = [];

  for (let i = 0; i < n; i++) {
    const it = list[i] || {};
    const evenStart = safeStart + (i / n) * safeDur;
    const evenEnd = safeStart + ((i + 1) / n) * safeDur;
    const tw = Array.isArray(it.timedWords) && it.timedWords.length ? it.timedWords : null;
    const rawW = !tw && Array.isArray(it.words) && it.words.length ? it.words : null;
    const firstW = tw ? tw[0] : (rawW ? rawW[0] : null);
    const lastW = tw ? tw[tw.length - 1] : (rawW ? rawW[rawW.length - 1] : null);

    let startSec = evenStart;
    if (hasTiming || tw || rawW) {
      const cand = Number.isFinite(firstW?.startSec) ? Number(firstW.startSec)
        : (Number.isFinite(it.lineStartSec) ? Number(it.lineStartSec)
          : (Number.isFinite(it.startSec) ? Number(it.startSec) : evenStart));
      startSec = cand;
    }
    if (i > 0 && startSec <= out[i - 1].startSec + 0.16) {
      startSec = out[i - 1].startSec + 0.16;
    }

    let endCand = evenEnd;
    if (Number.isFinite(lastW?.endSec) && lastW.endSec > startSec + 0.1) endCand = Number(lastW.endSec);
    else if (Number.isFinite(it.endSec) && it.endSec > startSec + 0.1) endCand = Number(it.endSec);
    else endCand = Math.max(startSec + 1.2, evenEnd);

    out.push({ startSec, endSec: endCand, swapT: i === 0 ? Math.min(safeStart, startSec) : startSec });
  }

  for (let i = 0; i < n; i++) {
    const nextStart = i + 1 < n ? out[i + 1].startSec : Math.max(clipEnd, out[i].startSec + 0.8);
    out[i].endSec = Math.max(out[i].startSec + 0.25, Math.min(Math.max(out[i].endSec, nextStart), nextStart + 0.08));
  }
  return out;
}
