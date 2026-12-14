/* NeyhraMusic Chord Sheet Parser, Live Transposer & SVG Diagram Renderer
   Inspired by ChordSheetJS (parser + transpose), svguitar (SVG fretboard), & chords-db (guitar/ukulele/piano voicings) */
(() => {
  'use strict';

  const NOTES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const NOTES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const NOTE_INDEX = {
    C: 0, 'B#': 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4,
    F: 5, 'E#': 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11
  };
  const CHORD_TOKEN_RE = /^([A-G](?:#|b)?)(m|maj|min|dim|aug|sus|add|M)?(\d{0,2}(?:sus[24]|add\d+|maj\d+|dim\d*|aug|[+-]\d+)*)?(?:\/([A-G](?:#|b)?))?$/;

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ---------- 1. Transposer (ChordSheetJS-style) ---------- */
  function transposeNote(note, steps, preferFlat = false) {
    const idx = NOTE_INDEX[note];
    if (idx === undefined) return note;
    const next = ((idx + steps) % 12 + 12) % 12;
    return preferFlat ? NOTES_FLAT[next] : NOTES_SHARP[next];
  }

  function transposeChord(chord, steps = 0) {
    const clean = String(chord || '').trim();
    if (!steps || !clean) return clean;
    const m = clean.match(CHORD_TOKEN_RE);
    if (!m) return clean;
    const preferFlat = clean.includes('b') && !clean.includes('#');
    const root = transposeNote(m[1], steps, preferFlat);
    const qual = m[2] || '';
    const ext = m[3] || '';
    const bass = m[4] ? '/' + transposeNote(m[4], steps, preferFlat) : '';
    return `${root}${qual}${ext}${bass}`;
  }

  function normalizeChordQuality(chord) {
    const m = String(chord || '').trim().match(CHORD_TOKEN_RE);
    if (!m) return null;
    const rootIdx = NOTE_INDEX[m[1]];
    if (rootIdx === undefined) return null;
    const rawSuffix = `${m[2] || ''}${m[3] || ''}`;
    const bassIdx = m[4] ? NOTE_INDEX[m[4]] : null;

    let key = 'major';
    if (!rawSuffix || rawSuffix === 'M') key = 'major';
    else if (/^m$|^min$/i.test(rawSuffix)) key = 'minor';
    else if (/^7$/.test(rawSuffix)) key = '7';
    else if (/^maj7|^M7/.test(rawSuffix)) key = 'maj7';
    else if (/^m7|^min7/.test(rawSuffix)) key = 'm7';
    else if (/^sus2/.test(rawSuffix)) key = 'sus2';
    else if (/^sus4|^sus$/.test(rawSuffix)) key = 'sus4';
    else if (/^add9/.test(rawSuffix)) key = 'add9';
    else if (/^madd9/.test(rawSuffix)) key = 'minor';
    else if (/^dim/.test(rawSuffix)) key = 'dim';
    else if (/^aug|\+/.test(rawSuffix)) key = 'aug';
    else if (/^5$/.test(rawSuffix)) key = '5';
    else if (/^m9/.test(rawSuffix)) key = 'm7';
    else if (/^9/.test(rawSuffix)) key = '7';
    else if (/^m6/.test(rawSuffix)) key = 'minor';
    else if (/^6/.test(rawSuffix)) key = 'major';
    else if (/^m/.test(rawSuffix)) key = 'minor';

    return { rootIdx, rootName: NOTES_SHARP[rootIdx], key, bassIdx, raw: chord.trim() };
  }

  /* ---------- 2. Compact chords-db Voicing Database (Guitar, Ukulele, Piano) ---------- */
  // Guitar open voicings: [E, A, D, G, B, e] (-1 = muted, 0 = open, >0 = fret)
  const GUITAR_OPEN = {
    'C:major': [-1, 3, 2, 0, 1, 0], 'C:7': [-1, 3, 2, 3, 1, 0], 'C:maj7': [-1, 3, 2, 0, 0, 0], 'C:add9': [-1, 3, 2, 0, 3, 0], 'C:sus4': [-1, 3, 3, 0, 1, 1],
    'D:major': [-1, -1, 0, 2, 3, 2], 'D:minor': [-1, -1, 0, 2, 3, 1], 'D:7': [-1, -1, 0, 2, 1, 2], 'D:maj7': [-1, -1, 0, 2, 2, 2], 'D:m7': [-1, -1, 0, 2, 1, 1], 'D:sus2': [-1, -1, 0, 2, 3, 0], 'D:sus4': [-1, -1, 0, 2, 3, 3],
    'E:major': [0, 2, 2, 1, 0, 0], 'E:minor': [0, 2, 2, 0, 0, 0], 'E:7': [0, 2, 0, 1, 0, 0], 'E:m7': [0, 2, 0, 0, 0, 0], 'E:maj7': [0, 2, 1, 1, 0, 0], 'E:sus4': [0, 2, 2, 2, 0, 0], 'E:5': [0, 2, 2, -1, -1, -1],
    'F:major': [1, 3, 3, 2, 1, 1], 'F:maj7': [-1, -1, 3, 2, 1, 0], 'F:minor': [1, 3, 3, 1, 1, 1],
    'G:major': [3, 2, 0, 0, 0, 3], 'G:7': [3, 2, 0, 0, 0, 1], 'G:maj7': [3, 2, 0, 0, 0, 2], 'G:sus4': [3, 3, 0, 0, 1, 3], 'G:add9': [3, 2, 0, 2, 0, 3],
    'A:major': [-1, 0, 2, 2, 2, 0], 'A:minor': [-1, 0, 2, 2, 1, 0], 'A:7': [-1, 0, 2, 0, 2, 0], 'A:maj7': [-1, 0, 2, 1, 2, 0], 'A:m7': [-1, 0, 2, 0, 1, 0], 'A:sus2': [-1, 0, 2, 2, 0, 0], 'A:sus4': [-1, 0, 2, 2, 3, 0], 'A:add9': [-1, 0, 2, 4, 2, 0], 'A:5': [-1, 0, 2, 2, -1, -1],
    'B:7': [-1, 2, 1, 2, 0, 2]
  };

  // Movable E-shape (root on string 6, E=4) & A-shape (root on string 5, A=9) relative offsets
  const GUITAR_E_SHAPES = {
    major: [0, 2, 2, 1, 0, 0], minor: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0],
    maj7: [0, 2, 1, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], sus4: [0, 2, 2, 2, 0, 0],
    sus2: [0, 2, 4, 4, 0, 0], add9: [0, 2, 4, 1, 0, 0], dim: [0, 1, 2, 0, -1, -1],
    aug: [0, 3, 2, 1, 1, 0], '5': [0, 2, 2, -1, -1, -1]
  };
  const GUITAR_A_SHAPES = {
    major: [-1, 0, 2, 2, 2, 0], minor: [-1, 0, 2, 2, 1, 0], '7': [-1, 0, 2, 0, 2, 0],
    maj7: [-1, 0, 2, 1, 2, 0], m7: [-1, 0, 2, 0, 1, 0], sus2: [-1, 0, 2, 2, 0, 0],
    sus4: [-1, 0, 2, 2, 3, 0], add9: [-1, 0, 2, 4, 2, 0], dim: [-1, 0, 1, 2, 1, -1],
    aug: [-1, 0, 3, 2, 2, 1], '5': [-1, 0, 2, 2, -1, -1]
  };

  function getGuitarVoicing(parsed) {
    if (!parsed) return null;
    const openKey = `${parsed.rootName}:${parsed.key}`;
    if (GUITAR_OPEN[openKey]) return GUITAR_OPEN[openKey];

    const eFret = ((parsed.rootIdx - 4) + 12) % 12;
    const aFret = ((parsed.rootIdx - 9) + 12) % 12;
    const useA = aFret > 0 && aFret <= 7 && (eFret === 0 || aFret < eFret);
    const base = useA ? aFret : eFret;
    const shape = (useA ? GUITAR_A_SHAPES : GUITAR_E_SHAPES)[parsed.key] || GUITAR_E_SHAPES.major;
    return shape.map((f) => (f < 0 ? -1 : f + base));
  }

  // Ukulele (G-C-E-A) open & movable voicings
  const UKULELE_OPEN = {
    'C:major': [0, 0, 0, 3], 'C:minor': [0, 3, 3, 3], 'C:7': [0, 0, 0, 1], 'C:maj7': [0, 0, 0, 2], 'C:m7': [3, 3, 3, 3], 'C:sus4': [0, 0, 1, 3], 'C:sus2': [0, 2, 3, 3], 'C:add9': [0, 2, 0, 3],
    'D:major': [2, 2, 2, 0], 'D:minor': [2, 2, 1, 0], 'D:7': [2, 2, 2, 3], 'D:maj7': [2, 2, 2, 4], 'D:m7': [2, 2, 1, 3], 'D:sus4': [0, 2, 3, 0], 'D:sus2': [2, 2, 0, 0],
    'E:major': [4, 4, 4, 2], 'E:minor': [0, 4, 3, 2], 'E:7': [1, 2, 0, 2], 'E:m7': [0, 2, 0, 2], 'E:maj7': [1, 3, 0, 2],
    'F:major': [2, 0, 1, 0], 'F:minor': [1, 0, 1, 3], 'F:7': [2, 3, 1, 0], 'F:maj7': [2, 4, 1, 3], 'F:m7': [1, 3, 1, 3], 'F:sus4': [3, 0, 1, 1], 'F:add9': [0, 0, 1, 0],
    'G:major': [0, 2, 3, 2], 'G:minor': [0, 2, 3, 1], 'G:7': [0, 2, 1, 2], 'G:maj7': [0, 2, 2, 2], 'G:m7': [0, 2, 1, 1], 'G:sus4': [0, 2, 3, 3], 'G:sus2': [0, 2, 3, 0],
    'A:major': [2, 1, 0, 0], 'A:minor': [2, 0, 0, 0], 'A:7': [0, 1, 0, 0], 'A:maj7': [1, 1, 0, 0], 'A:m7': [0, 0, 0, 0], 'A:sus4': [2, 2, 0, 0], 'A:sus2': [2, 4, 5, 2],
    'B:major': [4, 3, 2, 2], 'B:minor': [4, 2, 2, 2], 'B:7': [2, 3, 2, 2], 'B:m7': [2, 2, 2, 2]
  };
  const UKE_MOVABLE_C = {
    major: [0, 0, 0, 3], minor: [0, 3, 3, 3], '7': [0, 0, 0, 1], maj7: [0, 0, 0, 2],
    m7: [3, 3, 3, 3], sus4: [0, 0, 1, 3], sus2: [0, 2, 3, 3], add9: [0, 2, 0, 3],
    dim: [2, 3, 2, 3], aug: [1, 0, 0, 3], '5': [0, 0, 3, 3]
  };

  function getUkuleleVoicing(parsed) {
    if (!parsed) return null;
    const openKey = `${parsed.rootName}:${parsed.key}`;
    if (UKULELE_OPEN[openKey]) return UKULELE_OPEN[openKey];
    const shift = parsed.rootIdx;
    const baseShape = UKE_MOVABLE_C[parsed.key] || UKE_MOVABLE_C.major;
    return baseShape.map((f) => f + shift);
  }

  // Piano intervals from root (semitones)
  const PIANO_INTERVALS = {
    major: [0, 4, 7], minor: [0, 3, 7], '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11],
    m7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 4, 7, 14],
    dim: [0, 3, 6], aug: [0, 4, 8], '5': [0, 7]
  };

  /* ---------- 3. Pure SVG Chord Diagram Renderers (svguitar-style) ---------- */
  function renderFretboardSvg(frets, label) {
    if (!Array.isArray(frets) || !frets.length) return '';
    const numStrings = frets.length;
    const positive = frets.filter((f) => f > 0);
    const minF = positive.length ? Math.min(...positive) : 1;
    const maxF = positive.length ? Math.max(...positive) : 4;
    const baseFret = maxF > 4 ? minF : 1;
    const numFrets = Math.max(4, maxF - baseFret + 1);

    const W = 176;
    const H = 196;
    const left = 30;
    const right = W - 22;
    const top = 36;
    const bottom = H - 18;
    const gridW = right - left;
    const gridH = bottom - top;
    const colStep = gridW / (numStrings - 1);
    const rowStep = gridH / numFrets;

    let svg = `<svg class="ch-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagram chord ${esc(label)}">`;
    svg += `<text x="${W / 2}" y="18" text-anchor="middle" class="ch-svg-title">${esc(label)}</text>`;

    // Nut or base fret indicator
    if (baseFret === 1) {
      svg += `<line x1="${left}" y1="${top}" x2="${right}" y2="${top}" class="ch-svg-nut"/>`;
    } else {
      svg += `<text x="${left - 8}" y="${top + rowStep * 0.65}" text-anchor="end" class="ch-svg-fretnum">${baseFret}fr</text>`;
    }

    // Horizontal fret lines
    for (let r = 0; r <= numFrets; r++) {
      const y = top + r * rowStep;
      svg += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" class="ch-svg-grid"/>`;
    }

    // Vertical string lines
    for (let s = 0; s < numStrings; s++) {
      const x = left + s * colStep;
      svg += `<line x1="${x}" y1="${top}" x2="${x}" y2="${bottom}" class="ch-svg-grid"/>`;
    }

    // Detect barre on baseFret (if >= 3 strings share minF and minF > 0)
    const barreStrings = [];
    frets.forEach((f, idx) => {
      if (f > 0 && f === minF && maxF > minF) barreStrings.push(idx);
    });
    if (barreStrings.length >= 3) {
      const x1 = left + barreStrings[0] * colStep;
      const x2 = left + barreStrings[barreStrings.length - 1] * colStep;
      const y = top + (minF - baseFret + 0.5) * rowStep;
      svg += `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="ch-svg-barre"/>`;
    }

    // Open/Muted markers & finger dots
    frets.forEach((f, s) => {
      const x = left + s * colStep;
      if (f < 0) {
        svg += `<text x="${x}" y="${top - 9}" text-anchor="middle" class="ch-svg-mute">×</text>`;
      } else if (f === 0) {
        svg += `<circle cx="${x}" cy="${top - 12}" r="4" class="ch-svg-open"/>`;
      } else {
        const y = top + (f - baseFret + 0.5) * rowStep;
        svg += `<circle cx="${x}" cy="${y}" r="7.2" class="ch-svg-dot"/>`;
      }
    });

    svg += `</svg>`;
    return svg;
  }

  function renderPianoSvg(parsed, label) {
    if (!parsed) return '';
    const intervals = PIANO_INTERVALS[parsed.key] || PIANO_INTERVALS.major;
    const activeSet = new Set(intervals.map((iv) => (parsed.rootIdx + iv) % 24));
    if (parsed.bassIdx !== null && parsed.bassIdx !== undefined) {
      activeSet.add(parsed.bassIdx % 12);
    }

    // 14 white keys (2 octaves: C..B, C..B)
    const whiteSemis = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
    const blackMap = [
      { afterWhite: 0, semi: 1 }, { afterWhite: 1, semi: 3 },
      { afterWhite: 3, semi: 6 }, { afterWhite: 4, semi: 8 }, { afterWhite: 5, semi: 10 },
      { afterWhite: 7, semi: 13 }, { afterWhite: 8, semi: 15 },
      { afterWhite: 10, semi: 18 }, { afterWhite: 11, semi: 20 }, { afterWhite: 12, semi: 22 }
    ];

    const W = 224;
    const H = 128;
    const top = 30;
    const keyW = (W - 16) / whiteSemis.length;
    const keyH = H - top - 12;

    let svg = `<svg class="ch-svg ch-svg--piano" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagram piano ${esc(label)}">`;
    svg += `<text x="${W / 2}" y="18" text-anchor="middle" class="ch-svg-title">${esc(label)}</text>`;

    whiteSemis.forEach((semi, idx) => {
      const x = 8 + idx * keyW;
      const on = activeSet.has(semi);
      svg += `<rect x="${x.toFixed(1)}" y="${top}" width="${(keyW - 1).toFixed(1)}" height="${keyH}" rx="2" class="ch-piano-w${on ? ' is-on' : ''}"/>`;
    });

    blackMap.forEach(({ afterWhite, semi }) => {
      const bw = keyW * 0.64;
      const x = 8 + (afterWhite + 1) * keyW - bw / 2 - 0.5;
      const on = activeSet.has(semi);
      svg += `<rect x="${x.toFixed(1)}" y="${top}" width="${bw.toFixed(1)}" height="${(keyH * 0.62).toFixed(1)}" rx="2" class="ch-piano-b${on ? ' is-on' : ''}"/>`;
    });

    svg += `</svg>`;
    return svg;
  }

  function renderDiagramSvg(chordName, instrument = 'guitar') {
    const parsed = normalizeChordQuality(chordName);
    if (!parsed) {
      return `<div class="ch-diag-empty">Diagram tidak tersedia untuk <strong>${esc(chordName)}</strong></div>`;
    }
    if (instrument === 'piano') return renderPianoSvg(parsed, chordName);
    if (instrument === 'ukulele') return renderFretboardSvg(getUkuleleVoicing(parsed), chordName);
    return renderFretboardSvg(getGuitarVoicing(parsed), chordName);
  }

  /* ---------- 4. Ultimate Guitar / Plain Chord Sheet Formatter ---------- */
  function isLikelyChordLine(line) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('[')) return false;
    const tokens = trimmed.split(/\s+/);
    if (!tokens.length) return false;
    const valid = tokens.filter((t) => CHORD_TOKEN_RE.test(t.replace(/^[(\[]|[)\],.*]+$/g, ''))).length;
    return valid > 0 && valid / tokens.length >= 0.75;
  }

  function formatChordSheet(rawContent = '', transposeSteps = 0) {
    const cleaned = String(rawContent || '')
      .replace(/\r\n/g, '\n')
      .replace(/\[\/?tab\]/gi, '');
    const uniqueChords = [];
    const seen = new Set();

    const registerChord = (ch) => {
      const tr = transposeChord(ch, transposeSteps);
      if (tr && !seen.has(tr)) {
        seen.add(tr);
        uniqueChords.push(tr);
      }
      return tr;
    };

    const htmlLines = cleaned.split('\n').map((rawLine) => {
      const trimmed = rawLine.trim();
      if (!trimmed) return '<div class="ch-line ch-line--blank"></div>';

      // Section headers like [Intro], [Verse 1], [Chorus], [Bridge]
      if (/^\[[^\]]+\]$/.test(trimmed) && !/^\[ch\]/i.test(trimmed)) {
        const label = trimmed.slice(1, -1).trim();
        return `<div class="ch-section-head">${esc(label)}</div>`;
      }

      // Line containing explicit [ch]...[/ch] tags (Ultimate Guitar & CifraClub)
      if (/\[ch\]/i.test(rawLine)) {
        const replaced = esc(rawLine).replace(/\[ch\](.*?)\[\/ch\]/gi, (_, inner) => {
          const tr = registerChord(inner.trim());
          return `<button type="button" class="ch-inline-btn" data-chord="${esc(tr)}">${esc(tr)}</button>`;
        });
        return `<div class="ch-line ch-line--chords">${replaced}</div>`;
      }

      // Plain chord-only line fallback
      if (isLikelyChordLine(rawLine)) {
        const replaced = esc(rawLine).replace(/\S+/g, (tok) => {
          const core = tok.replace(/^[(\[]|[)\],.*]+$/g, '');
          if (!CHORD_TOKEN_RE.test(core)) return tok;
          const tr = registerChord(core);
          return `<button type="button" class="ch-inline-btn" data-chord="${esc(tr)}">${esc(tr)}</button>`;
        });
        return `<div class="ch-line ch-line--chords">${replaced}</div>`;
      }

      return `<div class="ch-line ch-line--lyric">${esc(rawLine)}</div>`;
    });

    return {
      uniqueChords,
      html: htmlLines.join('')
    };
  }


  function isChordOnlyLine(line) {
    const tokens = String(line || '').trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    return tokens.every((tok) => CHORD_TOKEN_RE.test(tok));
  }

  /* ---------- Inline Lyric-Chord Alignment Engine (Apple Music / Musixmatch style) ---------- */
  function normWord(w) {
    return String(w || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '');
  }

  function tokenizeNorm(text) {
    return String(text || '')
      .trim()
      .split(/\s+/)
      .map(normWord)
      .filter(Boolean);
  }

  function mapColToWordIndex(lyricLine, col) {
    const str = String(lyricLine || '');
    const spans = [];
    const re = /\S+/g;
    let m;
    while ((m = re.exec(str)) !== null) {
      spans.push({ start: m.index, end: m.index + m[0].length });
    }
    if (!spans.length) return 0;
    for (let i = 0; i < spans.length; i++) {
      if (col <= spans[i].end) return i;
    }
    return spans.length - 1;
  }

  function isAsciiTabStringLine(line) {
    const t = String(line || '').trim();
    if (!t) return false;
    return /^[eBGDAEabgd]#?\|[-0-9hbp\/\\~^xX()| ]{4,}$/.test(t) || /^\|[-0-9hbp\/\\~^xX()| ]{6,}\|$/.test(t);
  }

  function parseChordSheetEntries(rawContent, transposeSteps = 0) {
    const rawLines = String(rawContent || '').replace(/\r\n?/g, '\n').split('\n');
    const entries = [];
    const uniqueSet = new Set();
    let pendingChords = null;

    const addUnique = (c) => {
      if (c && !uniqueSet.has(c)) uniqueSet.add(c);
    };

    for (let i = 0; i < rawLines.length; i++) {
      // Ultimate Guitar wraps chord+lyric blocks in [tab]...[/tab] to preserve alignment — strip tags, never skip!
      const raw = rawLines[i].replace(/\[\/?tab\]/gi, '');
      const trimmed = raw.trim();
      if (!trimmed) {
        pendingChords = null;
        continue;
      }
      if (isAsciiTabStringLine(trimmed)) {
        pendingChords = null;
        continue;
      }

      // Section headers like [Verse 1], [Chorus], [Bridge], [Outro]
      if (/^\[[^\]]+\]$/.test(trimmed) && !/^\[ch\]/i.test(trimmed)) {
        pendingChords = null;
        continue;
      }

      const hasChTag = /\[ch\]/i.test(raw);
      if (hasChTag) {
        const strippedText = raw
          .replace(/\[ch\](.*?)\[\/ch\]/gi, '')
          .replace(/[\s|\/\-–—().,*]+/g, '')
          .replace(/x\d+/gi, '')
          .trim();
        if (!strippedText) {
          const list = [];
          let visualCol = 0;
          let cursor = 0;
          const re = /\[ch\](.*?)\[\/ch\]/gi;
          let m;
          while ((m = re.exec(raw)) !== null) {
            visualCol += m.index - cursor;
            const tr = transposeChord(m[1].trim(), transposeSteps);
            addUnique(tr);
            list.push({ chord: tr, col: visualCol });
            visualCol += m[1].trim().length;
            cursor = re.lastIndex;
          }
          pendingChords = list.length ? list : null;
          continue;
        } else {
          const list = [];
          let lyricAcc = '';
          let cursor = 0;
          const re = /\[ch\](.*?)\[\/ch\]/gi;
          let m;
          while ((m = re.exec(raw)) !== null) {
            lyricAcc += raw.slice(cursor, m.index);
            const tr = transposeChord(m[1].trim(), transposeSteps);
            addUnique(tr);
            list.push({ chord: tr, col: lyricAcc.length });
            cursor = re.lastIndex;
          }
          lyricAcc += raw.slice(cursor);
          const cleanLyr = lyricAcc.trim();
          const mapped = list.map((c) => ({
            chord: c.chord,
            wordIdx: mapColToWordIndex(cleanLyr, c.col)
          }));
          entries.push({
            text: cleanLyr,
            normWords: tokenizeNorm(cleanLyr),
            chords: mapped
          });
          pendingChords = null;
          continue;
        }
      }

      if (isChordOnlyLine(raw)) {
        const list = [];
        const re = /\S+/g;
        let m;
        while ((m = re.exec(raw)) !== null) {
          const tr = transposeChord(m[0], transposeSteps);
          addUnique(tr);
          list.push({ chord: tr, col: m.index });
        }
        pendingChords = list.length ? list : null;
        continue;
      }

      if (pendingChords && pendingChords.length) {
        const mapped = pendingChords.map((c) => ({
          chord: c.chord,
          wordIdx: mapColToWordIndex(raw, c.col)
        }));
        entries.push({
          text: trimmed,
          normWords: tokenizeNorm(trimmed),
          chords: mapped
        });
        pendingChords = null;
      } else {
        entries.push({
          text: trimmed,
          normWords: tokenizeNorm(trimmed),
          chords: []
        });
      }
    }

    return {
      entries: entries.filter((e) => e.normWords.length > 0 && e.chords.length > 0),
      uniqueChords: Array.from(uniqueSet)
    };
  }

  function matchLineToEntry(lyrWords, entry) {
    const ew = entry.normWords;
    if (!lyrWords.length || !ew.length) return null;

    // 1. Synced lyric line is a contiguous slice inside a longer chord-sheet line
    if (ew.length >= lyrWords.length) {
      let bestOffset = -1;
      let bestHits = 0;
      for (let off = 0; off <= ew.length - lyrWords.length; off++) {
        let hits = 0;
        for (let k = 0; k < lyrWords.length; k++) {
          if (ew[off + k] === lyrWords[k]) hits++;
        }
        if (hits > bestHits) {
          bestHits = hits;
          bestOffset = off;
        }
      }
      const ratio = bestHits / lyrWords.length;
      if (ratio >= 0.6 && bestOffset >= 0) {
        const sliced = entry.chords
          .filter((c) => c.wordIdx >= bestOffset && c.wordIdx < bestOffset + lyrWords.length)
          .map((c) => ({ wordIdx: c.wordIdx - bestOffset, chord: c.chord }));
        if (sliced.length) {
          return { score: ratio + 0.25, chords: sliced };
        }
      }
    }

    // 2. Chord-sheet line is a contiguous slice inside a longer synced lyric line
    if (lyrWords.length > ew.length && ew.length >= 2) {
      let bestOffset = -1;
      let bestHits = 0;
      for (let off = 0; off <= lyrWords.length - ew.length; off++) {
        let hits = 0;
        for (let k = 0; k < ew.length; k++) {
          if (lyrWords[off + k] === ew[k]) hits++;
        }
        if (hits > bestHits) {
          bestHits = hits;
          bestOffset = off;
        }
      }
      const ratio = bestHits / ew.length;
      if (ratio >= 0.65 && bestOffset >= 0) {
        const shifted = entry.chords.map((c) => ({
          wordIdx: Math.min(lyrWords.length - 1, bestOffset + c.wordIdx),
          chord: c.chord
        }));
        return { score: ratio + 0.15, chords: shifted };
      }
    }

    // 3. Bag-of-words overlap (Jaccard / F1)
    const setE = new Set(ew);
    let overlap = 0;
    for (const w of lyrWords) {
      if (setE.has(w)) overlap++;
    }
    const recall = overlap / lyrWords.length;
    const prec = overlap / ew.length;
    const f1 = recall + prec > 0 ? (2 * recall * prec) / (recall + prec) : 0;
    if (f1 < 0.42 && recall < 0.6) return null;

    const scale = ew.length > 1 ? (lyrWords.length - 1) / (ew.length - 1) : 0;
    const mapped = entry.chords.map((c) => ({
      wordIdx: Math.max(0, Math.min(lyrWords.length - 1, Math.round(c.wordIdx * scale))),
      chord: c.chord
    }));
    return { score: f1, chords: mapped };
  }

  function alignChordsToLyrics(rawContent, lyricLines = [], transposeSteps = 0) {
    const { entries, uniqueChords } = parseChordSheetEntries(rawContent, transposeSteps);
    const lineChords = new Array(lyricLines.length).fill(null);
    if (!entries.length || !lyricLines.length) {
      return { lineChords, matchedCount: 0, uniqueChords, detectedKey: uniqueChords[0] || '' };
    }

    let cursor = 0;
    let matchedCount = 0;

    for (let i = 0; i < lyricLines.length; i++) {
      const lyrText = typeof lyricLines[i] === 'string' ? lyricLines[i] : (lyricLines[i]?.text || '');
      const lyrWords = tokenizeNorm(lyrText);
      if (!lyrWords.length) continue;

      let best = null;
      let bestIdx = -1;

      for (let j = 0; j < entries.length; j++) {
        const res = matchLineToEntry(lyrWords, entries[j]);
        if (!res) continue;
        const dist = j >= cursor ? (j - cursor) : (cursor - j + 8);
        const proxBonus = dist <= 6 ? (0.18 - dist * 0.02) : 0;
        const total = res.score + proxBonus;
        if (!best || total > best.total) {
          best = { total, chords: res.chords };
          bestIdx = j;
        }
      }

      if (best && best.chords.length) {
        const seen = new Set();
        const dedup = [];
        for (const c of best.chords) {
          const k = `${c.wordIdx}|${c.chord}`;
          if (!seen.has(k)) {
            seen.add(k);
            dedup.push(c);
          }
        }
        lineChords[i] = dedup;
        matchedCount++;
        if (bestIdx >= cursor && bestIdx - cursor <= 8) {
          cursor = bestIdx;
        }
      }
    }

    return {
      lineChords,
      matchedCount,
      uniqueChords,
      detectedKey: uniqueChords[0] || ''
    };
  }

  window.NM_CHORDS = {
    transposeChord,
    formatChordSheet,
    alignChordsToLyrics,
    renderDiagramSvg
  };
})();
