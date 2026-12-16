/* Lightweight 2D camera rig, organic ambient float & Bento Type-curve per-word zoom tracker */
import {
  clamp,
  BT_EASE_OUT,
  BT_EASE_IN_OUT,
  BT_EASE_DRIFT,
  BT_AM_WHIP,
  BT_RELAY_CURVES,
  BT_SPRING,
  getBentoCurve
} from './easing.js';

export function sampleAmbientFloat(elapsedSec, { ampX = 5, ampY = 7, ampRot = 0.008, speed = 1.0 } = {}) {
  const t = elapsedSec * speed;
  return {
    x: Math.sin(t * 0.68) * ampX,
    y: Math.cos(t * 0.52) * ampY,
    rot: Math.sin(t * 0.44 + 0.6) * ampRot
  };
}

export function applyCamera(ctx, W, H, { x = 0, y = 0, scale = 1, rot = 0 } = {}) {
  ctx.translate(W * 0.5 + x, H * 0.5 + y);
  if (Math.abs(rot) > 1e-5) ctx.rotate(rot);
  if (Math.abs(scale - 1) > 1e-5) ctx.scale(scale, scale);
  ctx.translate(-W * 0.5, -H * 0.5);
}

// Map option value ('off' | 'soft' | 'medium' | 'strong' | boolean) to normalized zoom strength
export function resolveWordZoomStrength(val, fallback = 'medium') {
  const v = val === undefined ? fallback : val;
  if (v === false || v === 'off' || v === 'none' || v === 0) return 0;
  if (v === 'soft') return 0.62;
  if (v === 'strong') return 1.42;
  return 1.0;
}

// Compute applyCamera (x, y) translation that frames a world point at (anchorX * W, anchorY * H)
export function frameWorldPoint(W, H, wx, wy, scale, rot = 0, {
  anchorX = 0.5,
  anchorY = 0.5,
  panWeight = 1.0,
  panWeightY = null,
  edgeMarginX = 0,
  edgeMarginY = 0,
  clampPan = true
} = {}) {
  const dx = wx - W * 0.5;
  const dy = wy - H * 0.5;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  const rx = scale * (dx * cr - dy * sr);
  const ry = scale * (dx * sr + dy * cr);
  const pwX = clamp(panWeight, 0, 1);
  const pwY = panWeightY === null ? pwX : clamp(panWeightY, 0, 1);
  let x = (W * anchorX - W * 0.5 - rx) * pwX;
  let y = (H * anchorY - H * 0.5 - ry) * pwY;
  if (clampPan) {
    const maxX = Math.max(0, W * Math.max(0, scale - 1) * 0.5 + edgeMarginX);
    const maxY = Math.max(0, H * Math.max(0, scale - 1) * 0.5 + edgeMarginY);
    x = clamp(x, -maxX, maxX);
    y = clamp(y, -maxY, maxY);
  }
  return { x, y };
}

// Collect logical word boxes in world space from a buildLyricRows layout (merges joinPrev syllables)
export function collectLayoutWords(layout, {
  x0 = 0,
  y0 = 0,
  align = 'left',
  startSec = 0,
  endSec = 2,
  pivotX = null,
  pivotY = null,
  rot = 0,
  scale = 1
} = {}) {
  const rows = Array.isArray(layout?.rows) ? layout.rows : [];
  if (!rows.length) return [];
  const gap = Number.isFinite(layout.gap) ? layout.gap : 8;
  const lineH = Number.isFinite(layout.lineH) ? layout.lineH : 32;
  const wordH = Number.isFinite(layout.fontSize) ? layout.fontSize : lineH * 0.78;
  const rawWords = [];

  for (let ri = 0; ri < rows.length; ri++) {
    const row = rows[ri];
    if (!Array.isArray(row) || !row.length) continue;
    const rw = layout.rowWidths?.[ri] ?? layout.widest ?? 0;
    let cx = align === 'center' ? x0 - rw * 0.5 : (align === 'right' ? x0 - rw : x0);
    const cy = y0 + ri * lineH + lineH * 0.5;
    let cur = null;

    for (let ci = 0; ci < row.length; ci++) {
      const tk = row[ci];
      const tw = Math.max(2, Number(tk.w) || 8);
      if (ci > 0 && !tk.joinPrev) {
        cx += gap;
        if (cur) { rawWords.push(cur); cur = null; }
      }
      const ws = Number.isFinite(tk.startSec) ? tk.startSec : NaN;
      const we = Number.isFinite(tk.endSec) ? tk.endSec : NaN;
      if (!cur) {
        cur = {
          text: String(tk.text || ''),
          left: cx,
          right: cx + tw,
          y: cy,
          h: wordH,
          rowIdx: ri,
          startSec: ws,
          endSec: we
        };
      } else {
        cur.text += String(tk.text || '');
        cur.right = cx + tw;
        if (Number.isFinite(ws) && (!Number.isFinite(cur.startSec) || ws < cur.startSec)) cur.startSec = ws;
        if (Number.isFinite(we) && (!Number.isFinite(cur.endSec) || we > cur.endSec)) cur.endSec = we;
      }
      cx += tw;
    }
    if (cur) rawWords.push(cur);
  }

  if (!rawWords.length) return [];

  // Ensure monotonic, finite word timestamps (fills gracefully for unsynced or line-only tracks)
  const safeStart = Number.isFinite(startSec) ? startSec : 0;
  const safeEnd = Number.isFinite(endSec) && endSec > safeStart + 0.08 ? endSec : safeStart + Math.max(0.8, rawWords.length * 0.28);
  const finiteStarts = rawWords.map((w) => w.startSec).filter(Number.isFinite);
  const finiteEnds = rawWords.map((w) => w.endSec).filter(Number.isFinite);
  const minS = finiteStarts.length ? Math.min(...finiteStarts) : NaN;
  const maxE = finiteEnds.length ? Math.max(...finiteEnds) : minS;
  const outOfRange = Number.isFinite(minS) && (maxE < safeStart - 0.5 || minS > safeEnd + 0.5);
  const allMissing = !finiteStarts.length || outOfRange;
  const step = (safeEnd - safeStart) / rawWords.length;
  const px = pivotX === null ? x0 : pivotX;
  const py = pivotY === null ? y0 : pivotY;
  const hasXform = Math.abs(rot) > 1e-5 || Math.abs(scale - 1) > 1e-5;
  const cr = hasXform ? Math.cos(rot) : 1;
  const sr = hasXform ? Math.sin(rot) : 0;

  return rawWords.map((w, i) => {
    const ws = allMissing || !Number.isFinite(w.startSec)
      ? safeStart + i * step
      : w.startSec;
    const we = allMissing || !Number.isFinite(w.endSec) || w.endSec <= ws + 0.03
      ? Math.max(ws + 0.08, safeStart + (i + 1) * step)
      : w.endSec;
    const width = Math.max(4, w.right - w.left);
    let wx = w.left + width * 0.5;
    let wy = w.y;
    if (hasXform) {
      const dx = (wx - px) * scale;
      const dy = (wy - py) * scale;
      wx = px + dx * cr - dy * sr;
      wy = py + dx * sr + dy * cr;
    }
    return {
      text: w.text,
      x: wx,
      y: wy,
      w: width * scale,
      h: w.h * scale,
      rowIdx: w.rowIdx,
      startSec: ws,
      endSec: we,
      index: i
    };
  });
}

const RELAY_OVERLAPS = [0.68, 0.76, 0.72, 0.80];

// Build a stateless, rewind-safe additive delta-segment camera track using exact Bento Type curves
export function buildWordCameraTrack(words, {
  W,
  H,
  lineStartSec = null,
  lineEndSec = null,
  baseX = null,
  baseY = null,
  baseZoom = 1.0,
  baseRot = 0,
  minZoom = 1.24,
  maxZoom = 1.56,
  targetWidthFrac = 0.28,
  strength = 1.0,
  easingMode = 'relay',
  tiltAmp = 0.016,
  lastWordBoost = 0.06,
  introFromBase = true,
  driftOnHold = true,
  maxZoomCap = 2.45,
  seed = 0
} = {}) {
  const bX = Number.isFinite(baseX) ? baseX : W * 0.5;
  const bY = Number.isFinite(baseY) ? baseY : H * 0.5;
  const bZ = Math.max(0.5, Number.isFinite(baseZoom) ? baseZoom : 1.0);
  const bR = Number.isFinite(baseRot) ? baseRot : 0;
  const str = clamp(Number.isFinite(strength) ? strength : 0, 0, 2);
  const base = { x: bX, y: bY, logZ: Math.log(bZ), rot: bR };

  if (str <= 1e-4 || !Array.isArray(words) || !words.length) {
    return { base, segments: [], maxZoomCap };
  }

  const ordered = words
    .filter((w) => w && Number.isFinite(w.x) && Number.isFinite(w.y))
    .slice()
    .sort((a, b) => (a.startSec - b.startSec) || ((a.index ?? 0) - (b.index ?? 0)));

  if (!ordered.length) return { base, segments: [], maxZoomCap };

  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const hardStart = Number.isFinite(lineStartSec) ? lineStartSec : first.startSec;
  const hardEnd = Number.isFinite(lineEndSec) && lineEndSec > last.startSec
    ? lineEndSec
    : Math.max(last.endSec || last.startSec + 0.5, last.startSec + 0.5);

  const poses = ordered.map((wd, i) => {
    const isLast = i === ordered.length - 1 && ordered.length >= 2;
    const fitZ = (W * targetWidthFrac) / Math.max(36, wd.w || W * 0.16);
    const rawZ = clamp(fitZ, minZoom, maxZoom) + (isLast ? lastWordBoost : 0) + (wd.zoomBoost || 0);
    const z = clamp(bZ + (rawZ - bZ) * str, Math.min(bZ, 0.8), maxZoomCap);
    const sign = ((i + seed) % 2 === 0) ? 1 : -1;
    const rot = bR + (wd.rotOffset !== undefined ? wd.rotOffset : sign * tiltAmp * str);
    return { x: wd.x, y: wd.y, logZ: Math.log(z), rot };
  });

  const segments = [];
  let lastSeg = null;
  const pushDelta = (from, to, tStart, tEnd, easeFn) => {
    const ts = Number.isFinite(tStart) ? tStart : 0;
    const te = Math.max(ts + 0.08, Number.isFinite(tEnd) ? tEnd : ts + 0.24);
    const sObj = {
      dx: to.x - from.x,
      dy: to.y - from.y,
      dLogZ: to.logZ - from.logZ,
      dRot: to.rot - from.rot,
      tStart: ts,
      tEnd: te,
      easeFn: easeFn || BT_EASE_OUT
    };
    segments.push(sObj);
    lastSeg = sObj;
    return sObj;
  };

  // Intro: punch smoothly from wide base frame into word 0 right as it starts
  const dt0 = ordered.length > 1
    ? Math.max(0.18, ordered[1].startSec - first.startSec)
    : Math.max(0.32, hardEnd - first.startSec);
  let acc = introFromBase ? { ...base } : { ...poses[0] };
  if (introFromBase) {
    const introCurve = getBentoCurve(easingMode, seed, { fast: false }).fn;
    const lead0 = easingMode === 'spring' ? 0.04 : 0.14;
    const dur0 = clamp(dt0 * 0.62, 0.24, 0.54);
    const t0 = Math.max(hardStart - 0.16, first.startSec - lead0);
    pushDelta(base, poses[0], t0, Math.max(first.startSec + dur0 * 0.62, t0 + dur0), introCurve);
    acc = poses[0];
  } else {
    base.x = poses[0].x;
    base.y = poses[0].y;
    base.logZ = poses[0].logZ;
    base.rot = poses[0].rot;
  }

  const diag = Math.hypot(W, H) || 1000;

  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1];
    const cur = ordered[i];
    const next = ordered[i + 1] || null;
    const target = poses[i];
    const prevEnd = Math.max(prev.startSec + 0.08, prev.endSec || prev.startSec + 0.24);
    const curEnd = Math.max(cur.startSec + 0.08, cur.endSec || cur.startSec + 0.24);
    const dtPrev = Math.max(0.14, cur.startSec - prev.startSec);
    const dtNext = next ? Math.max(0.14, next.startSec - cur.startSec) : Math.max(0.30, curEnd - cur.startSec);
    const pauseGap = cur.startSec - prevEnd;
    const isLast = i === ordered.length - 1;
    const remainAfter = isLast ? Math.max(0, hardEnd - cur.startSec) : dtNext;

    // Subtle continuous push-in drift across pauses so camera never freezes flat
    if (driftOnHold && pauseGap >= 0.48) {
      const dStart = Math.max(prev.startSec + 0.18, prevEnd - 0.06);
      const dEnd = cur.startSec - 0.12;
      if (dEnd - dStart >= 0.24) {
        const dPose = {
          x: acc.x,
          y: acc.y,
          logZ: Math.min(Math.log(maxZoomCap), acc.logZ + 0.032 * str),
          rot: acc.rot + (((i + seed) % 2 === 0) ? 1 : -1) * 0.005 * str
        };
        pushDelta(acc, dPose, dStart, dEnd, BT_EASE_DRIFT);
        acc = dPose;
      }
    }

    const moveDist = Math.hypot(target.x - acc.x, target.y - acc.y);
    const isFarFast = moveDist > diag * 0.28 && dtPrev < 0.42;

    if (easingMode === 'relay') {
      const curve = isFarFast ? BT_AM_WHIP : BT_RELAY_CURVES[(i - 1 + seed) % BT_RELAY_CURVES.length];
      const baseDur = clamp(dtPrev * 0.54 + dtNext * 0.48, 0.26, 0.98);
      let tStart = cur.startSec - baseDur * 0.44;
      if (lastSeg && pauseGap < 0.85) {
        const prevDur = Math.max(0.08, lastSeg.tEnd - lastSeg.tStart);
        const ovFrac = RELAY_OVERLAPS[(i - 1) % RELAY_OVERLAPS.length];
        const ovMin = lastSeg.tStart + prevDur * 0.62;
        const ovMax = lastSeg.tStart + prevDur * 0.84;
        if (tStart > ovMax) tStart = ovMax;
        else if (tStart < ovMin && dtPrev >= 0.40) tStart = Math.min(ovMin, lastSeg.tStart + prevDur * ovFrac);
      }
      let tail = clamp(baseDur * 0.56, 0.14, 0.64);
      if (isLast && remainAfter > tail) tail = Math.min(0.92, Math.max(tail, remainAfter * 0.54));
      pushDelta(acc, target, tStart, Math.max(cur.startSec + tail, tStart + 0.20), curve);
    } else if (easingMode === 'ease-in-out') {
      const lead = clamp(dtPrev * (isFarFast ? 0.68 : 0.58), 0.12, 0.52);
      let tail = clamp(lead * 0.92, 0.12, 0.48);
      if (isLast && remainAfter > tail) tail = Math.min(0.84, Math.max(tail, remainAfter * 0.50));
      pushDelta(acc, target, cur.startSec - lead, cur.startSec + tail, BT_EASE_IN_OUT);
    } else if (easingMode === 'spring') {
      let dur = clamp(dtNext * 0.64, 0.24, 0.54);
      if (isLast && remainAfter > dur) dur = Math.min(0.76, Math.max(dur, remainAfter * 0.46));
      const ts = cur.startSec - 0.02;
      pushDelta(acc, target, ts, ts + dur, BT_SPRING);
    } else {
      let dur = clamp(dtNext * 0.68, 0.22, 0.62);
      if (isLast && remainAfter > dur) dur = Math.min(0.88, Math.max(dur, remainAfter * 0.52));
      const ts = cur.startSec - Math.min(0.06, dur * 0.14);
      pushDelta(acc, target, ts, ts + dur, BT_EASE_OUT);
    }
    acc = target;
  }

  // Gentle trailing hold drift on the final word
  const tailAvail = hardEnd - last.startSec;
  if (driftOnHold && tailAvail >= 0.46) {
    const dStart = last.startSec + Math.min(0.24, tailAvail * 0.28);
    const dEnd = hardEnd;
    if (dEnd - dStart >= 0.22) {
      const dPose = {
        x: acc.x,
        y: acc.y,
        logZ: Math.min(Math.log(maxZoomCap), acc.logZ + 0.036 * str),
        rot: acc.rot + ((seed % 2 === 0) ? 1 : -1) * 0.005 * str
      };
      pushDelta(acc, dPose, dStart, dEnd, BT_EASE_DRIFT);
    }
  }

  return { base, segments, maxZoomCap };
}

export function evalWordCameraTrack(track, t) {
  if (!track || !track.base) return { x: 0, y: 0, scale: 1, rot: 0 };
  let x = track.base.x;
  let y = track.base.y;
  let logZ = track.base.logZ;
  let rot = track.base.rot;
  const segs = track.segments || [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (t <= s.tStart) continue;
    if (t >= s.tEnd) {
      x += s.dx;
      y += s.dy;
      logZ += s.dLogZ;
      rot += s.dRot;
    } else {
      const e = s.easeFn((t - s.tStart) / (s.tEnd - s.tStart));
      x += s.dx * e;
      y += s.dy * e;
      logZ += s.dLogZ * e;
      rot += s.dRot * e;
    }
  }
  const cap = track.maxZoomCap || 2.45;
  return {
    x,
    y,
    scale: clamp(Math.exp(logZ), 0.6, cap),
    rot
  };
}

// Convenience helper: evaluate a word camera track and return applyCamera { x, y, scale, rot }
export function sampleWordCameraTransform(track, absSec, W, H, frameOpts = {}) {
  const pose = evalWordCameraTrack(track, absSec);
  const { x, y } = frameWorldPoint(W, H, pose.x, pose.y, pose.scale, pose.rot, frameOpts);
  return { x, y, scale: pose.scale, rot: pose.rot, focusX: pose.x, focusY: pose.y };
}
