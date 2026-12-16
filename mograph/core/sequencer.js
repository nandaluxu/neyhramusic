/* Multi-Scene Director / Sequencer with lazy session lifecycle & matched midpoint transitions */
import { computeSwapWindow } from './timeline.js';
import { compositeTransition } from '../effects/transition.js';

export function createSequencer({ W, H, segments = [], onChrome = null }) {
  const sessions = new Map();
  let bufA = null;
  let ctxA = null;
  let bufB = null;
  let ctxB = null;
  let lastActiveIdx = -1;
  let wasInTrans = false;

  function ensureBuffers() {
    if (!bufA) {
      bufA = document.createElement('canvas');
      bufA.width = W;
      bufA.height = H;
      ctxA = bufA.getContext('2d');
    }
    if (!bufB) {
      bufB = document.createElement('canvas');
      bufB.width = W;
      bufB.height = H;
      ctxB = bufB.getContext('2d');
    }
  }

  function getSession(idx) {
    if (idx < 0 || idx >= segments.length) return null;
    if (sessions.has(idx)) return sessions.get(idx);
    const segDef = segments[idx];
    const sess = segDef.create();
    sessions.set(idx, sess);
    return sess;
  }

  function evictOutside(keepA, keepB) {
    for (const [idx, sess] of sessions.entries()) {
      if (idx !== keepA && idx !== keepB && idx !== keepA + 1) {
        try { sess?.dispose?.(); } catch {}
        sessions.delete(idx);
      }
    }
  }

  function getSwapWindowFor(idx) {
    if (idx <= 0 || idx >= segments.length) return null;
    const prev = segments[idx - 1];
    const cur = segments[idx];
    const nextEnd = idx + 1 < segments.length ? segments[idx + 1].swapT : cur.endSec;
    return computeSwapWindow(cur.swapT, prev.swapT, nextEnd, cur.transitionDur ?? 0.54, cur.midX ?? 0.5);
  }

  const transitionState = { active: false, fromIdx: -1, toIdx: -1, kind: 'none', u: 0, midX: 0.5 };

  function draw(ctx, frame) {
    if (!segments.length) return;
    const t = frame.absAudioSec;

    // Locate the active segment
    let activeIdx = 0;
    for (let i = 0; i < segments.length; i++) {
      if (t >= segments[i].swapT) activeIdx = i;
    }

    const winIn = getSwapWindowFor(activeIdx);
    const winOut = activeIdx + 1 < segments.length ? getSwapWindowFor(activeIdx + 1) : null;

    let trans = null;
    if (winIn && t >= winIn.tStart && t <= winIn.tEnd) {
      trans = {
        fromIdx: activeIdx - 1,
        toIdx: activeIdx,
        u: (t - winIn.tStart) / Math.max(1e-4, winIn.dur),
        kind: segments[activeIdx].transition || 'slide-up',
        midX: winIn.midX
      };
    } else if (winOut && t >= winOut.tStart && t <= winOut.tEnd) {
      trans = {
        fromIdx: activeIdx,
        toIdx: activeIdx + 1,
        u: (t - winOut.tStart) / Math.max(1e-4, winOut.dur),
        kind: segments[activeIdx + 1].transition || 'slide-up',
        midX: winOut.midX
      };
    }

    if (activeIdx !== lastActiveIdx) {
      lastActiveIdx = activeIdx;
      evictOutside(activeIdx, trans ? trans.fromIdx : activeIdx);
    } else if (wasInTrans && !trans) {
      evictOutside(activeIdx, activeIdx);
    }
    wasInTrans = Boolean(trans);

    if (trans && trans.kind === 'cut') {
      const fromSeg = segments[trans.fromIdx];
      const toSeg = segments[trans.toIdx];
      const useTo = trans.u >= (trans.midX ?? 0.5);
      const targetIdx = useTo ? trans.toIdx : trans.fromIdx;
      const targetSeg = useTo ? toSeg : fromSeg;
      const targetSess = getSession(targetIdx);
      if (targetSess) {
        const targetAbs = useTo ? Math.max(t, toSeg.startSec) : Math.min(t, fromSeg.endSec);
        targetSess.draw(ctx, { ...frame, absAudioSec: targetAbs, localSec: t - targetSeg.startSec, segmentIdx: targetIdx });
      }
      transitionState.active = true;
      transitionState.fromIdx = trans.fromIdx;
      transitionState.toIdx = trans.toIdx;
      transitionState.kind = 'cut';
      transitionState.u = trans.u;
      transitionState.midX = trans.midX ?? 0.5;
    } else if (trans) {
      ensureBuffers();
      const sFrom = getSession(trans.fromIdx);
      const sTo = getSession(trans.toIdx);
      ctxA.clearRect(0, 0, W, H);
      ctxB.clearRect(0, 0, W, H);
      // Freeze outgoing frame slightly past its swap point so its layout stays poised during exit
      const fromSeg = segments[trans.fromIdx];
      const toSeg = segments[trans.toIdx];
      const nextSeg = segments[trans.toIdx + 1];
      if (sFrom) sFrom.draw(ctxA, { ...frame, absAudioSec: Math.min(t, fromSeg.endSec), localSec: t - fromSeg.startSec, segmentIdx: trans.fromIdx });
      if (sTo) sTo.draw(ctxB, { ...frame, absAudioSec: Math.max(t, toSeg.startSec - 0.12), localSec: t - toSeg.startSec, segmentIdx: trans.toIdx });
      compositeTransition(ctx, bufA, bufB, {
        W, H,
        u: trans.u,
        kind: trans.kind,
        easeFn: toSeg.transitionEase,
        midX: trans.midX ?? toSeg.midX ?? 0.5,
        fromLabel: fromSeg.label,
        toLabel: toSeg.label,
        nextLabel: nextSeg?.label,
        fromAccent: fromSeg.badgeAccent,
        toAccent: toSeg.badgeAccent,
        nextAccent: nextSeg?.badgeAccent
      });
      transitionState.active = true;
      transitionState.fromIdx = trans.fromIdx;
      transitionState.toIdx = trans.toIdx;
      transitionState.kind = trans.kind;
      transitionState.u = trans.u;
      transitionState.midX = trans.midX ?? 0.5;
    } else {
      // Fast path: draw directly onto main ctx (zero extra full-frame blit outside transitions!)
      const segDef = segments[activeIdx];
      const sess = getSession(activeIdx);
      if (sess) sess.draw(ctx, { ...frame, localSec: t - segDef.startSec, segmentIdx: activeIdx });
      transitionState.active = false;
      transitionState.fromIdx = activeIdx;
      transitionState.toIdx = activeIdx;
      transitionState.kind = 'none';
      transitionState.u = 0;
      transitionState.midX = 0.5;
    }

    if (typeof onChrome === 'function') {
      onChrome(ctx, frame, { activeIdx, total: segments.length, transition: transitionState });
    }
  }

  function dispose() {
    for (const sess of sessions.values()) {
      try { sess?.dispose?.(); } catch {}
    }
    sessions.clear();
    if (bufA) { bufA.width = 0; bufA = null; ctxA = null; }
    if (bufB) { bufB.width = 0; bufB = null; ctxB = null; }
  }

  return { draw, dispose, transitionState, getActiveSessionCount: () => sessions.size };
}
