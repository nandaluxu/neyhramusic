/* Shared lyric token & layout helpers (delegates to extras.js single source of truth when attached) */

let legacyHelpers = null;
export function bindLegacyLyricHelpers(helpers) {
  legacyHelpers = helpers || null;
}

export function ensureParensText(str) {
  if (legacyHelpers?.ensureParensText) return legacyHelpers.ensureParensText(str);
  const s = String(str || '').trim();
  if (!s) return '';
  if ((s.startsWith('(') && s.endsWith(')')) || (s.startsWith('（') && s.endsWith('）'))) return s;
  return `(${s})`;
}

export function groupSyllableWords(rawWords, opts = {}) {
  if (legacyHelpers?.groupSyllableWords) return legacyHelpers.groupSyllableWords(rawWords, opts);
  return (Array.isArray(rawWords) ? rawWords : [])
    .map((w, i) => ({
      text: String(w?.text ?? '').trim(),
      startSec: Number.isFinite(w?.startSec) ? w.startSec : 0,
      endSec: Number.isFinite(w?.endSec) ? w.endSec : 0.25,
      syllables: w?.syllables || null,
      index: i
    }))
    .filter((w) => w.text);
}

export function evalWordSyllableProgress(wd, t) {
  if (legacyHelpers?.evalWordSyllableProgress) return legacyHelpers.evalWordSyllableProgress(wd, t);
  const ws = wd.startSec || 0;
  const we = Math.max(wd.endSec || ws, ws + 0.08);
  if (t <= ws) return 0;
  if (t >= we) return 1;
  return (t - ws) / (we - ws);
}

export function tagAndSplitParenWords(words, allowTrailingSplit = false) {
  if (legacyHelpers?.tagAndSplitParenWords) return legacyHelpers.tagAndSplitParenWords(words, allowTrailingSplit);
  return { main: (words || []).map((w) => ({ ...w, isParen: false })), inlineBg: [] };
}

export function mergeLonePunctSyllables(pieces) {
  if (legacyHelpers?.mergeLonePunctSyllables) return legacyHelpers.mergeLonePunctSyllables(pieces);
  return (pieces || []).filter((p) => String(p?.text ?? '').trim());
}

// Wrap grouped lyric words into balanced rows, then optionally expand words into
// zero-gap joined syllables (words never split across rows).
export function buildLyricRows(ctx, line, {
  maxW,
  maxLines = 4,
  baseFontSize = 38,
  minFontSize = 18,
  weight = '700',
  fontFamily = '"Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif',
  splitSyllables = false
} = {}) {
  const rawMain = (Array.isArray(line?.timedWords) && line.timedWords.length)
    ? line.timedWords
    : (Array.isArray(line?.words) && line.words.length
      ? line.words
      : (() => {
        const parts = String(line?.text || '').trim().split(/\s+/).filter(Boolean);
        const ls = Number.isFinite(line?.startSec) ? Number(line.startSec) : (Number.isFinite(line?.lineStartSec) ? Number(line.lineStartSec) : 0);
        const le = Number.isFinite(line?.endSec) && line.endSec > ls ? Number(line.endSec) : ls + Math.max(1.2, parts.length * 0.28);
        const step = (le - ls) / Math.max(1, parts.length);
        return parts.map((t, i) => ({ text: t, startSec: ls + i * step, endSec: ls + (i + 1) * step }));
      })());
  const refText = String(line?.text || '');

  ctx.save();
  ctx.font = `${weight} ${baseFontSize}px ${fontFamily}`;
  const grouped = groupSyllableWords(rawMain, { uppercase: false, ctx, refText });
  const explicitBg = String(line?.bgText || '').trim();
  const split = tagAndSplitParenWords(grouped, !explicitBg);
  const words = split.main.length ? split.main : grouped;
  ctx.restore();

  const bgText = explicitBg
    ? ensureParensText(explicitBg)
    : (split.inlineBg.length ? ensureParensText(split.inlineBg.map((w) => w.text).join(' ')) : '');

  if (!words.length) {
    return { fontSize: baseFontSize, fontStr: `${weight} ${baseFontSize}px ${fontFamily}`, lineH: Math.round(baseFontSize * 1.28), gap: Math.round(baseFontSize * 0.26), rows: [], tokens: [], totalH: 0, bgText };
  }

  const layoutAt = (sz) => {
    const fontStr = `${weight} ${sz}px ${fontFamily}`;
    const gap = Math.max(4, Math.round(sz * 0.26));
    const lineH = Math.round(sz * 1.28);
    ctx.save();
    ctx.font = fontStr;
    const measured = words.map((w, i) => ({
      ...w,
      fontStr,
      fontSize: sz,
      w: Math.max(4, ctx.measureText(w.text).width),
      joinPrev: false,
      index: i
    }));
    ctx.restore();
    const rows = [];
    let cur = [];
    let curW = 0;
    for (let i = 0; i < measured.length; i++) {
      const tok = measured[i];
      const addW = cur.length ? gap + tok.w : tok.w;
      if (cur.length && curW + addW > maxW) {
        rows.push(cur);
        cur = [tok];
        curW = tok.w;
      } else {
        cur.push(tok);
        curW += addW;
      }
    }
    if (cur.length) rows.push(cur);
    const widest = rows.reduce((mx, r) => Math.max(mx, r.reduce((s, t) => s + t.w, 0) + gap * Math.max(0, r.length - 1)), 0);
    return { fontSize: sz, fontStr, gap, lineH, rows, widest, totalH: rows.length * lineH };
  };

  let sz = Math.max(minFontSize, Math.round(baseFontSize));
  let res = layoutAt(sz);
  for (let tries = 0; tries < 8; tries++) {
    if (res.rows.length <= maxLines && res.widest <= maxW * 1.01) break;
    const nextSz = Math.max(minFontSize, Math.floor(sz * 0.88));
    if (nextSz >= sz) break;
    sz = nextSz;
    res = layoutAt(sz);
  }

  let rows = res.rows;
  let tokens = [];
  if (splitSyllables) {
    ctx.save();
    ctx.font = res.fontStr;
    rows = res.rows.map((r) => {
      const outR = [];
      for (let ci = 0; ci < r.length; ci++) {
        const wd = r[ci];
        const pieces = (Array.isArray(wd.syllables) && wd.syllables.length >= 2)
          ? mergeLonePunctSyllables(wd.syllables)
          : null;
        if (!pieces || pieces.length < 2) {
          const item = { ...wd, joinPrev: false, index: tokens.length };
          outR.push(item);
          tokens.push(item);
          continue;
        }
        let prevCum = 0;
        let prefix = '';
        for (let si = 0; si < pieces.length; si++) {
          const pc = pieces[si];
          prefix += pc.text;
          const cum = ctx.measureText(prefix).width;
          const item = {
            ...wd,
            text: pc.text,
            startSec: pc.startSec,
            endSec: Math.max(pc.startSec + 0.05, pc.endSec),
            syllables: null,
            w: Math.max(1.5, cum - prevCum),
            joinPrev: si > 0,
            index: tokens.length
          };
          prevCum = cum;
          outR.push(item);
          tokens.push(item);
        }
      }
      return outR;
    });
    ctx.restore();
  } else {
    rows.forEach((r) => r.forEach((t) => { t.index = tokens.length; tokens.push(t); }));
  }

  const rowWidths = rows.map((r) => r.reduce((s, t, ci) => s + t.w + (ci > 0 && !t.joinPrev ? res.gap : 0), 0));
  return { ...res, rows, rowWidths, tokens, bgText };
}
