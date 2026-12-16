/* NeyhraMusic Extras: Shareable Lyric Card Generator (PNG 1080x1350) & Procedural Ambience Mixer (lazy-loaded) */
(function () {
  if (window.NM_EXTRAS) return;

  /* ==================== 1. PROCEDURAL AMBIENCE MIXER (Independent Web Audio) ==================== */
  const AMBIENCE_MODES = [
    { id: 'off', name: 'Mati', desc: 'Tanpa suara latar' },
    { id: 'rain', name: 'Hujan Rintik', desc: 'Rintik hujan lembut untuk fokus' },
    { id: 'fireplace', name: 'Api Unggun', desc: 'Hangat dengan gemeretak kayu halus' },
    { id: 'ocean', name: 'Ombak Laut', desc: 'Deru ombak pelan berirama' },
    { id: 'vinyl', name: 'Vinyl & Ruang', desc: 'Hush hangat ala piringan hitam' }
  ];

  let ambCtx = null;
  let ambMaster = null;
  let ambNodes = [];
  let ambTimers = [];
  let ambState = { mode: 'off', volume: 0.28 };

  function stopAmbienceNodes() {
    ambTimers.forEach((t) => clearInterval(t));
    ambTimers = [];
    ambNodes.forEach((n) => {
      try { if (typeof n.stop === 'function') n.stop(); } catch {}
      try { if (typeof n.disconnect === 'function') n.disconnect(); } catch {}
    });
    ambNodes = [];
  }

  function createNoiseBuffer(ctx, kind = 'pink', seconds = 3) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const out = buf.getChannelData(0);
    if (kind === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        out[i] = Math.max(-1, Math.min(1, last * 3.4));
      }
    } else if (kind === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11));
        b6 = w * 0.115926;
      }
    } else {
      for (let i = 0; i < len; i++) out[i] = (Math.random() * 2 - 1) * 0.5;
    }
    return buf;
  }

  function ensureAmbCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!ambCtx) {
      ambCtx = new Ctx();
      ambMaster = ambCtx.createGain();
      ambMaster.gain.value = 0;
      ambMaster.connect(ambCtx.destination);
    }
    if (ambCtx.state === 'suspended') {
      ambCtx.resume().catch(() => {});
    }
    return ambCtx;
  }

  function setAmbience(mode, volume = ambState.volume) {
    const valid = AMBIENCE_MODES.some((m) => m.id === mode) ? mode : 'off';
    const vol = Math.max(0, Math.min(1, Number(volume) || 0));
    ambState = { mode: valid, volume: vol };

    if (valid === 'off' || vol <= 0.001) {
      if (ambCtx && ambMaster) {
        try {
          ambMaster.gain.cancelScheduledValues(ambCtx.currentTime);
          ambMaster.gain.setTargetAtTime(0, ambCtx.currentTime, 0.12);
        } catch {}
      }
      setTimeout(() => {
        if (ambState.mode === 'off') stopAmbienceNodes();
      }, 400);
      return { ...ambState };
    }

    const ctx = ensureAmbCtx();
    if (!ctx) return { ...ambState };
    stopAmbienceNodes();

    const now = ctx.currentTime;
    ambMaster.gain.cancelScheduledValues(now);
    ambMaster.gain.setValueAtTime(ambMaster.gain.value, now);
    ambMaster.gain.linearRampToValueAtTime(vol * 0.55, now + 0.35);

    if (valid === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'pink', 4);
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 420;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3400;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(ambMaster);
      src.start();
      ambNodes.push(src, hp, lp);
    } else if (valid === 'fireplace') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'brown', 4);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      src.connect(lp);
      lp.connect(ambMaster);
      src.start();
      ambNodes.push(src, lp);

      // Gentle random wood-crackle impulses
      const crackleTimer = setInterval(() => {
        if (ambState.mode !== 'fireplace' || !ambCtx || ambCtx.state !== 'running') return;
        if (Math.random() > 0.45) return;
        const t = ambCtx.currentTime;
        const cBuf = ambCtx.createBuffer(1, Math.floor(ambCtx.sampleRate * 0.018), ambCtx.sampleRate);
        const data = cBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.25));
        }
        const cSrc = ambCtx.createBufferSource();
        cSrc.buffer = cBuf;
        const bp = ambCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1800 + Math.random() * 2400;
        const g = ambCtx.createGain();
        g.gain.value = 0.14 + Math.random() * 0.22;
        cSrc.connect(bp);
        bp.connect(g);
        g.connect(ambMaster);
        cSrc.start(t);
      }, 190);
      ambTimers.push(crackleTimer);
    } else if (valid === 'ocean') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'pink', 4);
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.12; // ~8s gentle wave cycle
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 320;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      src.connect(lp);
      lp.connect(ambMaster);
      src.start();
      lfo.start();
      ambNodes.push(src, lp, lfo, lfoGain);
    } else if (valid === 'vinyl') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'pink', 3);
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1200;
      bp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = 0.24;
      src.connect(bp);
      bp.connect(g);
      g.connect(ambMaster);
      src.start();
      ambNodes.push(src, bp, g);
    }

    return { ...ambState };
  }

  function setAmbienceVolume(volume) {
    const vol = Math.max(0, Math.min(1, Number(volume) || 0));
    ambState.volume = vol;
    if (ambCtx && ambMaster && ambState.mode !== 'off') {
      try {
        ambMaster.gain.cancelScheduledValues(ambCtx.currentTime);
        ambMaster.gain.setTargetAtTime(vol * 0.55, ambCtx.currentTime, 0.08);
      } catch {}
    }
    return { ...ambState };
  }

  /* ==================== 2. SHAREABLE LYRIC CARD GENERATOR (1080x1350 PNG) ==================== */
  const CARD_THEMES = [
    { id: 'obsidian', name: 'Monochrome', bg1: '#151517', bg2: '#09090b', text: '#f6f6f7', muted: 'rgba(255,255,255,0.62)', card: 'rgba(255,255,255,0.045)', border: 'rgba(255,255,255,0.12)', accent: '#ffffff' },
    { id: 'blur', name: 'Album Blur', bg1: '#1c1917', bg2: '#0c0a09', text: '#ffffff', muted: 'rgba(255,255,255,0.72)', card: 'rgba(14,14,16,0.52)', border: 'rgba(255,255,255,0.18)', accent: '#e4e4e7', useBlur: true },
    { id: 'midnight', name: 'Tokyo Night', bg1: '#111b33', bg2: '#080c17', text: '#f0f7ff', muted: 'rgba(186,214,255,0.72)', card: 'rgba(255,255,255,0.055)', border: 'rgba(86,200,255,0.22)', accent: '#56c8ff' },
    { id: 'paper', name: 'Kertas Hangat', bg1: '#f4efe6', bg2: '#e7dfd2', text: '#161513', muted: 'rgba(22,21,19,0.6)', card: 'rgba(255,255,255,0.58)', border: 'rgba(22,21,19,0.12)', accent: '#161513' }
  ];

  const CARD_STYLES = [
    { id: 'glass', name: 'Swiss Glass' },
    { id: 'bento_type', name: 'Bento Type', wordSyncedOnly: true, badge: 'Per-kata' },
    { id: 'kinetic_row', name: 'Kinetic Row', wordSyncedOnly: true, badge: 'Baru' },
    { id: 'bento', name: 'Bento Blocks', wordSyncedOnly: true, badge: 'Per-kata' },
    { id: 'poster', name: 'Brutalist Poster' },
    { id: 'minimal', name: 'Zen Frameless' }
  ];

  let mographBridge = null;
  let mographStaticSeq = 0;
  function registerMographBridge(bridge) {
    mographBridge = bridge || null;
    if (Array.isArray(bridge?.styles) && bridge.styles.length) {
      const existingIds = new Set(CARD_STYLES.map((s) => s.id));
      const toAdd = bridge.styles.filter((s) => s?.id && !existingIds.has(s.id));
      if (toAdd.length) {
        const krIdx = CARD_STYLES.findIndex((s) => s.id === 'kinetic_row');
        const insIdx = krIdx >= 0 ? krIdx + 1 : CARD_STYLES.length;
        CARD_STYLES.splice(insIdx, 0, ...toAdd);
      }
    }
    return {
      groupSyllableWords,
      evalWordSyllableProgress,
      tagAndSplitParenWords,
      wrapTokensInParens,
      ensureParensText,
      mergeLonePunctSyllables,
      flattenGroupedToSyllables,
      expandKineticLayoutToSyllables,
      buildTimedWords
    };
  }

  let cardFontsLoaded = false;
  function ensureCardFonts() {
    if (cardFontsLoaded) return Promise.resolve();
    cardFontsLoaded = true;
    try {
      if (!document.getElementById('nmCardExtraFonts')) {
        const link = document.createElement('link');
        link.id = 'nmCardExtraFonts';
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=Archivo+Black&family=JetBrains+Mono:wght@500;700&family=Space+Grotesk:wght@600;700&family=Syne:wght@700;800&display=swap';
        document.head.appendChild(link);
      }
      if (document.fonts && document.fonts.ready) {
        return Promise.race([
          document.fonts.ready.catch(() => {}),
          new Promise((r) => setTimeout(r, 1100))
        ]);
      }
    } catch {}
    return Promise.resolve();
  }

  function getStyleSpec(styleId) {
    switch (styleId) {
      case 'bento_type':
        return {
          id: 'bento_type',
          frameless: true,
          isBentoType: true,
          lyricFont: (sz) => `400 ${sz}px "Archivo Black", "Syne", "Plus Jakarta Sans", sans-serif`,
          titleFont: (sz) => `800 ${sz}px "Syne", "Plus Jakarta Sans", system-ui, sans-serif`,
          metaFont: (sz) => `700 ${sz}px "JetBrains Mono", "Space Grotesk", ui-monospace, monospace`,
          cardRadius: 0,
          covRadius: 10,
          align: 'center',
          showQuote: false,
          fontScale: 1.0
        };
      case 'kinetic_row':
        return {
          id: 'kinetic_row',
          frameless: true,
          isKineticRow: true,
          lyricFont: (sz) => `700 ${sz}px "Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif`,
          titleFont: (sz) => `700 ${sz}px "Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif`,
          metaFont: (sz) => `500 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`,
          cardRadius: 0,
          covRadius: 14,
          align: 'center',
          showQuote: false,
          fontScale: 1.0
        };
      case 'bento':
        return {
          id: 'bento',
          frameless: true,
          isBento: true,
          lyricFont: (sz) => `400 ${sz}px "Archivo Black", "Syne", "Plus Jakarta Sans", sans-serif`,
          titleFont: (sz) => `800 ${sz}px "Syne", "Plus Jakarta Sans", system-ui, sans-serif`,
          metaFont: (sz) => `700 ${sz}px "JetBrains Mono", "Space Grotesk", ui-monospace, monospace`,
          cardRadius: 16,
          covRadius: 10,
          align: 'center',
          showQuote: false,
          fontScale: 1.0
        };
      case 'poster':
        return {
          id: 'poster',
          frameless: true,
          lyricFont: (sz) => `800 ${sz}px "Syne", "Archivo Black", "Plus Jakarta Sans", sans-serif`,
          titleFont: (sz) => `800 ${sz}px "Syne", "Plus Jakarta Sans", system-ui, sans-serif`,
          metaFont: (sz) => `700 ${sz}px "JetBrains Mono", ui-monospace, monospace`,
          cardRadius: 0,
          covRadius: 6,
          align: 'left',
          showQuote: false,
          fontScale: 1.06
        };
      case 'minimal':
        return {
          id: 'minimal',
          frameless: true,
          lyricFont: (sz) => `800 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`,
          titleFont: (sz) => `700 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`,
          metaFont: (sz) => `500 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`,
          cardRadius: 0,
          covRadius: 12,
          align: 'left',
          showQuote: false,
          fontScale: 1.08
        };
      default:
        return {
          id: 'glass',
          frameless: false,
          lyricFont: (sz) => `700 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`,
          titleFont: (sz) => `800 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`,
          metaFont: (sz) => `500 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`,
          cardRadius: 34,
          covRadius: 16,
          align: 'left',
          showQuote: true,
          fontScale: 1.0
        };
    }
  }

  /* ==================== BENTO KINETIC GRID LAYOUT ENGINE (WORD-BY-WORD) ==================== */
  function buildBentoWordTiles(rawWords, stageX, stageY, stageW, stageH, gap) {
    const cleaned = [];
    for (let i = 0; i < (rawWords || []).length; i++) {
      const w = rawWords[i];
      const txt = String(w?.text ?? '').trim();
      if (!txt) continue;
      cleaned.push({
        text: txt.toUpperCase(),
        startSec: Number.isFinite(w.startSec) ? w.startSec : 0,
        endSec: Number.isFinite(w.endSec) ? w.endSec : 0
      });
    }
    if (!cleaned.length) return [];

    // Cap to max 12 chunky bento tiles so every tile stays bold & legible
    const tokens = [];
    if (cleaned.length <= 12) {
      tokens.push(...cleaned);
    } else {
      for (let i = 0; i < cleaned.length; i++) {
        if (tokens.length < 11) {
          tokens.push(cleaned[i]);
        } else if (tokens.length === 11) {
          tokens.push({ ...cleaned[i] });
        } else {
          const last = tokens[tokens.length - 1];
          last.text += ' ' + cleaned[i].text;
          last.endSec = Math.max(last.endSec, cleaned[i].endSec);
        }
      }
    }

    const n = tokens.length;
    const totalChars = tokens.reduce((acc, t) => acc + t.text.length, 0);
    let numRows = 1;
    if (n <= 2 && totalChars <= 12) numRows = 1;
    else if (n <= 4 || (n <= 5 && totalChars <= 24)) numRows = 2;
    else if (n <= 8 || totalChars <= 46) numRows = 3;
    else numRows = 4;

    // Distribute tokens across rows balancing character weight per row
    const rows = Array.from({ length: numRows }, () => []);
    const targetPerRow = totalChars / numRows;
    let rIdx = 0;
    let curChars = 0;
    for (let i = 0; i < n; i++) {
      const remTokens = n - i;
      const remRows = numRows - rIdx;
      const tok = tokens[i];
      if (
        rIdx < numRows - 1 &&
        rows[rIdx].length > 0 &&
        remTokens > remRows &&
        (curChars + tok.text.length * 0.55 > targetPerRow || rows[rIdx].length >= Math.ceil(n / numRows) + 1)
      ) {
        rIdx++;
        curChars = 0;
      }
      rows[rIdx].push({ ...tok, index: i });
      curChars += tok.text.length + 2;
    }
    const nonEmptyRows = rows.filter((r) => r.length > 0);
    const actualRows = nonEmptyRows.length;

    // Slightly emphasize hero/shorter rows with asymmetric bento height weights
    const rowWeights = nonEmptyRows.map((row) => (row.length === 1 ? 1.22 : (row.length === 2 ? 1.06 : 0.94)));
    const totalRowW = rowWeights.reduce((a, b) => a + b, 0) || 1;
    const availH = Math.max(80, stageH - gap * (actualRows - 1));

    const tiles = [];
    let curY = stageY;
    for (let r = 0; r < actualRows; r++) {
      const row = nonEmptyRows[r];
      const rowH = (rowWeights[r] / totalRowW) * availH;
      const colWeights = row.map((tok) => Math.max(3.2, tok.text.length + 1.8));
      const totalColW = colWeights.reduce((a, b) => a + b, 0) || 1;
      const availW = Math.max(80, stageW - gap * (row.length - 1));
      let curX = stageX;
      for (let c = 0; c < row.length; c++) {
        const tok = row[c];
        const tileW = (colWeights[c] / totalColW) * availW;
        tiles.push({
          ...tok,
          x: curX,
          y: curY,
          w: tileW,
          h: rowH,
          row: r,
          col: c
        });
        curX += tileW + gap;
      }
      curY += rowH + gap;
    }
    return tiles;
  }

  function fitBlockyTextSize(ctx, text, maxW, maxH, maxPx, minPx) {
    let sz = Math.min(maxPx, Math.floor(maxH * 0.54));
    while (sz > minPx) {
      ctx.font = `400 ${sz}px "Archivo Black", "Syne", "Plus Jakarta Sans", sans-serif`;
      if (ctx.measureText(text).width <= maxW) break;
      sz = Math.max(minPx, Math.floor(sz * 0.88));
    }
    return sz;
  }

  function drawBentoStaticCanvas(ctx, { W, H, isSq, th, isLight, coverImg, brandIcon, track, lines }) {
    const pad = isSq ? 34 : 38;
    const gap = isSq ? 16 : 18;
    const tileRad = 20;
    const innerW = W - pad * 2;
    const topH = isSq ? 156 : 176;
    const botH = isSq ? 132 : 148;
    const stageY = pad + topH + gap;
    const stageH = H - pad * 2 - topH - botH - gap * 2;

    const tileBg = isLight ? 'rgba(22,21,19,0.055)' : 'rgba(255,255,255,0.055)';
    const tileBgDone = isLight ? 'rgba(22,21,19,0.10)' : 'rgba(255,255,255,0.11)';
    const tileStroke = isLight ? 'rgba(22,21,19,0.16)' : 'rgba(255,255,255,0.15)';
    const invText = isLight ? '#f4efe6' : '#09090b';

    // Top Row: Tile A (Track info, 69%) + Tile B (Kinetic Mode Stamp, 31%)
    const topLeftW = Math.round((innerW - gap) * 0.69);
    const topRightX = pad + topLeftW + gap;
    const topRightW = innerW - topLeftW - gap;

    // Tile A
    ctx.save();
    roundRectPath(ctx, pad, pad, topLeftW, topH, tileRad);
    ctx.fillStyle = tileBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = tileStroke;
    ctx.stroke();

    const covPad = 20;
    const covSz = topH - covPad * 2;
    roundRectPath(ctx, pad + covPad, pad + covPad, covSz, covSz, 12);
    ctx.save();
    ctx.clip();
    if (coverImg) {
      const s = Math.max(covSz / coverImg.width, covSz / coverImg.height);
      const dw = coverImg.width * s;
      const dh = coverImg.height * s;
      ctx.drawImage(coverImg, pad + covPad + (covSz - dw) / 2, pad + covPad + (covSz - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = tileStroke;
      ctx.fillRect(pad + covPad, pad + covPad, covSz, covSz);
    }
    ctx.restore();

    const tx = pad + covPad + covSz + 22;
    const tMaxW = pad + topLeftW - 22 - tx;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = th.muted;
    ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('BENTO // WORD SYNC', tx, pad + 24);
    ctx.fillStyle = th.text;
    ctx.font = `800 ${isSq ? 32 : 36}px "Syne", "Plus Jakarta Sans", sans-serif`;
    const tLine = wrapCanvasText(ctx, String(track?.t || 'Tanpa Judul'), tMaxW)[0] || '';
    ctx.fillText(tLine, tx, pad + 56);
    ctx.fillStyle = th.muted;
    ctx.font = `600 ${isSq ? 22 : 24}px "Space Grotesk", "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(wrapCanvasText(ctx, String(track?.a || 'NeyhraMusic'), tMaxW)[0] || '', tx, pad + (isSq ? 102 : 110));
    ctx.restore();

    // Tile B (Accent / Index Tile)
    ctx.save();
    roundRectPath(ctx, topRightX, pad, topRightW, topH, tileRad);
    ctx.fillStyle = th.accent;
    ctx.fill();
    ctx.fillStyle = invText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('MODE // 01', topRightX + 24, pad + 24);
    ctx.font = `400 ${isSq ? 52 : 58}px "Archivo Black", "Syne", sans-serif`;
    ctx.fillText('BENTO', topRightX + 24, pad + (isSq ? 56 : 62));
    ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
    ctx.globalAlpha = 0.72;
    ctx.fillText('PER-KATA LIVE', topRightX + 24, pad + topH - 36);
    ctx.restore();

    // Center Stage: Word-by-Word Modular Bento Grid
    const chosen = (Array.isArray(lines) ? lines : [])
      .map((l) => (l && typeof l === 'object' ? String(l.text || '').trim() : String(l || '').trim()))
      .filter(Boolean);
    const firstWords = String(chosen[0] || 'NEYHRA MUSIC').split(/\s+/).filter(Boolean);
    const previewWords = firstWords.length >= 3
      ? firstWords
      : chosen.join(' ').split(/\s+/).filter(Boolean).slice(0, 9);
    const wordObjs = previewWords.map((w, idx) => ({ text: w, startSec: idx, endSec: idx + 1 }));
    const tiles = buildBentoWordTiles(wordObjs, pad, stageY, innerW, stageH, gap);
    const heroIdx = Math.min(tiles.length - 1, Math.max(0, Math.floor(tiles.length * 0.55)));

    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const isHero = i === heroIdx;
      const isPast = i < heroIdx;
      ctx.save();
      roundRectPath(ctx, tile.x, tile.y, tile.w, tile.h, tileRad);
      ctx.fillStyle = isHero ? th.accent : (isPast ? tileBgDone : tileBg);
      ctx.fill();
      ctx.lineWidth = isHero ? 0 : 2;
      if (!isHero) {
        ctx.strokeStyle = isPast ? hexToRgba(th.text, isLight ? 0.24 : 0.28) : tileStroke;
        ctx.stroke();
      }

      // Corner tile index
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '700 16px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = isHero ? invText : th.muted;
      ctx.globalAlpha = isHero ? 0.65 : (isPast ? 0.55 : 0.34);
      ctx.fillText(String(i + 1).padStart(2, '0'), tile.x + 18, tile.y + 16);

      // Blocky Word
      ctx.globalAlpha = isHero ? 1 : (isPast ? 0.94 : 0.42);
      const fSize = fitBlockyTextSize(ctx, tile.text, tile.w - 36, tile.h - 46, isSq ? 86 : 96, 26);
      ctx.font = `400 ${fSize}px "Archivo Black", "Syne", "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = isHero ? invText : th.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tile.text, tile.x + tile.w / 2, tile.y + tile.h / 2 + 4);

      if (isHero) {
        // Active progress underline inside hero tile
        ctx.fillStyle = invText;
        ctx.globalAlpha = 0.25;
        roundRectPath(ctx, tile.x + 18, tile.y + tile.h - 18, tile.w - 36, 6, 3);
        ctx.fill();
        ctx.globalAlpha = 0.85;
        roundRectPath(ctx, tile.x + 18, tile.y + tile.h - 18, (tile.w - 36) * 0.68, 6, 3);
        ctx.fill();
      }
      ctx.restore();
    }

    // Bottom Row: Tile C (Blocky Waveform Strip, 62%) + Tile D (Brand Stamp, 38%)
    const botY = stageY + stageH + gap;
    const botLeftW = Math.round((innerW - gap) * 0.62);
    const botRightX = pad + botLeftW + gap;
    const botRightW = innerW - botLeftW - gap;

    ctx.save();
    roundRectPath(ctx, pad, botY, botLeftW, botH, tileRad);
    ctx.fillStyle = tileBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = tileStroke;
    ctx.stroke();

    const bars = 26;
    const barGap = 8;
    const bAreaW = botLeftW - 48;
    const bW = (bAreaW - (bars - 1) * barGap) / bars;
    const bBaseY = botY + botH - 32;
    const bMaxH = botH - 64;
    for (let i = 0; i < bars; i++) {
      const hFrac = 0.22 + 0.72 * Math.abs(Math.sin(i * 0.58 + 0.7) * Math.cos(i * 0.23));
      const bh = Math.max(10, Math.round(bMaxH * hFrac));
      ctx.fillStyle = i < 16 ? th.accent : tileStroke;
      ctx.globalAlpha = i < 16 ? 0.85 : 0.6;
      roundRectPath(ctx, pad + 24 + i * (bW + barGap), bBaseY - bh, bW, bh, 3);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, botRightX, botY, botRightW, botH, tileRad);
    ctx.fillStyle = tileBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = tileStroke;
    ctx.stroke();

    let bx = botRightX + 24;
    const bMidY = botY + botH * 0.44;
    if (brandIcon) {
      const icoSz = 42;
      ctx.save();
      roundRectPath(ctx, bx, bMidY - icoSz / 2, icoSz, icoSz, 10);
      ctx.clip();
      ctx.drawImage(brandIcon, bx, bMidY - icoSz / 2, icoSz, icoSz);
      ctx.restore();
      bx += icoSz + 14;
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.text;
    ctx.font = '800 26px "Syne", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('NeyhraMusic', bx, bMidY);
    ctx.fillStyle = th.muted;
    ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('music.neyhraplayground.my.id', botRightX + 24, botY + botH - 28);
    ctx.restore();
  }

  /* ==================== BENTO TYPE (FRAMELESS 2D MODULAR TYPOGRAPHY ENGINE) ==================== */
  const BT_FONT_STACK = '"Archivo Black", "Syne", "Plus Jakarta Sans", sans-serif';
  const BT_COMPLEX_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u0900-\u0DFF\u0E00-\u0E7F\u1780-\u17FF\u200D\u0300-\u036F]/;

  function btResolveGap(density, isPreview = false) {
    if (density === 'tight') return isPreview ? 9 : 6;
    if (density === 'airy') return isPreview ? 20 : 14;
    return isPreview ? 13 : 9;
  }

  function btMeasureToken(ctx, text) {
    const basePx = 100;
    ctx.save();
    ctx.font = `400 ${basePx}px ${BT_FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const canSplit = !BT_COMPLEX_SCRIPT_RE.test(text);
    const chars = canSplit ? Array.from(text) : [text];
    const m = ctx.measureText(text);
    const abl = Number(m.actualBoundingBoxLeft);
    const abr = Number(m.actualBoundingBoxRight);
    const asc = Number(m.actualBoundingBoxAscent);
    const desc = Number(m.actualBoundingBoxDescent);
    const hasHBox = Number.isFinite(abl) && Number.isFinite(abr) && (abl + abr) > 10 && m.width > 0;
    const hasVBox = Number.isFinite(asc) && Number.isFinite(desc) && (asc + desc) > 25;

    const baseLeftPad = hasHBox ? abl : 0;
    const baseVisW = Math.max(22, hasHBox ? (abl + abr) : (m.width || text.length * 64));
    const baseAsc = hasVBox ? asc : 72;
    const baseDesc = hasVBox ? desc : 0;
    const baseCapH = Math.max(48, Math.min(96, baseAsc + baseDesc));
    const baseYBias = hasVBox ? ((baseAsc - baseDesc) * 0.5) : 36;

    const baseAdvances = [];
    if (chars.length > 1) {
      let prevW = 0;
      let prefix = '';
      for (let i = 0; i < chars.length; i++) {
        prefix += chars[i];
        const cw = ctx.measureText(prefix).width;
        baseAdvances.push(Math.max(0, cw - prevW));
        prevW = cw;
      }
    } else {
      baseAdvances.push(m.width || baseVisW);
    }
    ctx.restore();

    // Tasteful, restrained per-letter tracking bounds (never squishes letters together or stretches absurdly)
    const numGaps = Math.max(0, chars.length - 1);
    let minTrackEm = 0;
    let maxTrackEm = 0;
    if (numGaps > 0) {
      const maxTightByPct = -(baseVisW * 0.09) / (numGaps * basePx);
      const maxLooseByPct = (baseVisW * 0.28) / (numGaps * basePx);
      const maxLooseByLen = Math.max(0.11, Math.min(0.26, 0.29 - numGaps * 0.016));
      minTrackEm = Math.max(-0.045, maxTightByPct);
      maxTrackEm = Math.min(maxLooseByLen, maxLooseByPct);
    }
    const minVisW = Math.max(18, baseVisW + numGaps * minTrackEm * basePx);
    const maxVisW = Math.max(baseVisW, baseVisW + numGaps * maxTrackEm * basePx);

    return {
      chars,
      numGaps,
      baseW: baseVisW,
      baseVisW,
      baseLeftPad,
      baseCapH,
      baseYBias,
      baseAdvances,
      minTrackEm,
      maxTrackEm,
      minVisW,
      maxVisW,
      ar: baseVisW / baseCapH,
      minAr: minVisW / baseCapH,
      maxAr: maxVisW / baseCapH
    };
  }

  function btBuildCharOffsets(tok, fontSize, trackEm, drawW) {
    const scale = fontSize / 100;
    const yOff = tok.baseYBias * scale;
    const xStart = -drawW * 0.5 + tok.baseLeftPad * scale;
    if (!tok.chars || tok.chars.length <= 1 || Math.abs(trackEm) < 0.0005) {
      return { split: false, x0: xStart, yOff };
    }
    const extra = trackEm * fontSize;
    const xs = new Array(tok.chars.length);
    let cx = xStart;
    for (let i = 0; i < tok.chars.length; i++) {
      xs[i] = cx;
      cx += tok.baseAdvances[i] * scale + extra;
    }
    return { split: true, chars: tok.chars, xs, yOff };
  }

  function btDrawWordText(ctx, wd, mode = 'fill') {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const g = wd.glyphs;
    if (!g || !g.split) {
      const x0 = g ? g.x0 : -wd.drawW * 0.5;
      const y0 = g ? g.yOff : wd.fontSize * 0.36;
      if (mode === 'stroke') ctx.strokeText(wd.text, x0, y0);
      else ctx.fillText(wd.text, x0, y0);
      return;
    }
    const chars = g.chars;
    const xs = g.xs;
    const y0 = g.yOff;
    if (mode === 'stroke') {
      for (let i = 0; i < chars.length; i++) ctx.strokeText(chars[i], xs[i], y0);
    } else {
      for (let i = 0; i < chars.length; i++) ctx.fillText(chars[i], xs[i], y0);
    }
  }

  function btDrawDividers(ctx, dividers, color, lineWidth = 1, alpha = 0.09) {
    if (!dividers || !dividers.length || alpha <= 0.005) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let i = 0; i < dividers.length; i++) {
      const d = dividers[i];
      ctx.moveTo(d.x1, d.y1);
      ctx.lineTo(d.x2, d.y2);
    }
    ctx.stroke();
    ctx.restore();
  }

  function btLeaf(tok, vertical = false, rotDir = -1) {
    const ar = vertical ? (1 / tok.ar) : tok.ar;
    const minAr = vertical ? (1 / tok.maxAr) : tok.minAr;
    const maxAr = vertical ? (1 / tok.minAr) : tok.maxAr;
    return { kind: 'leaf', tok, vertical, rotDir: rotDir >= 0 ? 1 : -1, ar, minAr, maxAr };
  }

  function btH(children) {
    const flat = children.filter(Boolean);
    if (flat.length === 1) return flat[0];
    const ar = flat.reduce((sum, c) => sum + c.ar, 0) || 1;
    return { kind: 'H', children: flat, ar };
  }

  function btV(children) {
    const flat = children.filter(Boolean);
    if (flat.length === 1) return flat[0];
    const inv = flat.reduce((sum, c) => sum + (1 / Math.max(0.12, c.ar)), 0) || 1;
    return { kind: 'V', children: flat, ar: 1 / inv };
  }

  // Exact closed-form O(N) affine sizing with real pixel gaps: w(h) = a * h + b, h(w) = (w - b) / a
  // alpha in [-1, 1] monotonically shifts every leaf within its safe per-letter tracking range [minAr, maxAr].
  function btComputeAffine(node, gap, alpha = 0) {
    if (node.kind === 'leaf') {
      const a = alpha < 0
        ? (node.ar + (node.ar - node.minAr) * alpha)
        : (node.ar + (node.maxAr - node.ar) * alpha);
      const safeA = Math.max(0.12, a);
      return { node, a: safeA, b: 0, kids: null };
    }
    const kids = node.children.map((c) => btComputeAffine(c, gap, alpha));
    const gSum = gap * Math.max(0, kids.length - 1);
    if (node.kind === 'H') {
      let a = 0;
      let b = gSum;
      for (let i = 0; i < kids.length; i++) {
        a += kids[i].a;
        b += kids[i].b;
      }
      return { node, a: Math.max(0.12, a), b, kids };
    }
    let invA = 0;
    let bv = gSum;
    for (let i = 0; i < kids.length; i++) {
      invA += 1 / kids[i].a;
      bv -= kids[i].b / kids[i].a;
    }
    const safeInv = Math.max(1e-4, invA);
    return { node, a: 1 / safeInv, b: -bv / safeInv, kids };
  }

  function btFitLeaf(tok, cellW, cellH, isVert, minSz, maxSz) {
    const availAlong = Math.max(4, isVert ? cellH : cellW);
    const availAcross = Math.max(4, isVert ? cellW : cellH);
    const gaps = tok.numGaps;
    const solveTrack = (sz) => {
      if (gaps <= 0 || sz <= 0) return 0;
      const natW = (tok.baseVisW * sz) / 100;
      return (availAlong - natW) / (gaps * sz);
    };

    let fontSize = (availAcross * 100) / Math.max(1, tok.baseCapH);
    let trackEm = 0;
    if (gaps > 0) {
      const req = solveTrack(fontSize);
      if (req < tok.minTrackEm) {
        trackEm = tok.minTrackEm;
        fontSize = (availAlong * 100) / Math.max(1, tok.minVisW);
      } else if (req > tok.maxTrackEm) {
        trackEm = tok.maxTrackEm;
      } else {
        trackEm = req;
      }
    } else {
      fontSize = Math.min(fontSize, (availAlong * 100) / Math.max(1, tok.baseVisW));
    }

    fontSize = Math.max(minSz, Math.min(maxSz, fontSize));
    trackEm = gaps > 0 ? Math.max(tok.minTrackEm, Math.min(tok.maxTrackEm, solveTrack(fontSize))) : 0;

    const drawW = (tok.baseVisW * fontSize) / 100 + gaps * trackEm * fontSize;
    const drawH = (tok.baseCapH * fontSize) / 100;
    return { fontSize, trackEm, drawW, drawH };
  }

  function btShiftSubtree(items, dividers, dx, dy) {
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      it.x += dx;
      it.y += dy;
      it.cx += dx;
      it.cy += dy;
    }
    for (let i = 0; i < dividers.length; i++) {
      const d = dividers[i];
      d.x1 += dx;
      d.x2 += dx;
      d.y1 += dy;
      d.y2 += dy;
    }
  }

  function btLayoutAffine(aff, x, y, w, h, gap, minSz, maxSz) {
    const node = aff.node;
    if (node.kind === 'leaf') {
      const tok = node.tok;
      const isVert = Boolean(node.vertical);
      const fit = btFitLeaf(tok, w, h, isVert, minSz, maxSz);
      const bw = isVert ? fit.drawH : fit.drawW;
      const bh = isVert ? fit.drawW : fit.drawH;
      const cx = x + w * 0.5;
      const cy = y + h * 0.5;
      const item = {
        text: tok.text,
        startSec: tok.startSec,
        endSec: tok.endSec,
        syllables: tok.syllables || null,
        isParen: Boolean(tok.isParen),
        index: tok.index,
        x: cx - bw * 0.5,
        y: cy - bh * 0.5,
        w: bw,
        h: bh,
        cellW: w,
        cellH: h,
        drawW: fit.drawW,
        drawH: fit.drawH,
        cx,
        cy,
        fontSize: fit.fontSize,
        trackEm: fit.trackEm,
        glyphs: btBuildCharOffsets(tok, fit.fontSize, fit.trackEm, fit.drawW),
        rot: isVert ? (node.rotDir * Math.PI * 0.5) : 0,
        vertical: isVert
      };
      return {
        items: [item],
        dividers: [],
        minX: item.x,
        minY: item.y,
        maxX: item.x + item.w,
        maxY: item.y + item.h
      };
    }

    const kids = aff.kids;
    const totalGap = gap * Math.max(0, kids.length - 1);
    const items = [];
    const dividers = [];

    if (node.kind === 'H') {
      const availW = Math.max(8, w - totalGap);
      const rawWs = kids.map((k) => Math.max(6, k.a * h + k.b));
      const sumRaw = rawWs.reduce((s, v) => s + v, 0) || 1;
      const subs = [];
      let curX = x;
      let hasSlack = false;
      for (let i = 0; i < kids.length; i++) {
        const kw = availW * (rawWs[i] / sumRaw);
        const sub = btLayoutAffine(kids[i], curX, y, kw, h, gap, minSz, maxSz);
        subs.push(sub);
        if ((sub.maxX - sub.minX) < kw - 1.5) hasSlack = true;
        curX += kw + gap;
      }
      // Collapse any leftover horizontal slack caused by maxSz/minSz/single-char caps so siblings sit exact `gap` apart
      if (hasSlack) {
        const totalUsed = subs.reduce((s, sb) => s + (sb.maxX - sb.minX), 0) + totalGap;
        let packX = x + (w - totalUsed) * 0.5;
        for (let i = 0; i < subs.length; i++) {
          const sb = subs[i];
          const dx = packX - sb.minX;
          btShiftSubtree(sb.items, sb.dividers, dx, 0);
          sb.minX += dx;
          sb.maxX += dx;
          packX = sb.maxX + gap;
        }
      }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let i = 0; i < subs.length; i++) {
        const sb = subs[i];
        if (sb.minX < minX) minX = sb.minX;
        if (sb.minY < minY) minY = sb.minY;
        if (sb.maxX > maxX) maxX = sb.maxX;
        if (sb.maxY > maxY) maxY = sb.maxY;
        for (let j = 0; j < sb.items.length; j++) items.push(sb.items[j]);
        for (let j = 0; j < sb.dividers.length; j++) dividers.push(sb.dividers[j]);
      }
      for (let i = 0; i < subs.length - 1; i++) {
        const seamX = (subs[i].maxX + subs[i + 1].minX) * 0.5;
        dividers.push({ x1: seamX, y1: minY, x2: seamX, y2: maxY });
      }
      return { items, dividers, minX, minY, maxX, maxY };
    }

    const availH = Math.max(8, h - totalGap);
    const rawHs = kids.map((k) => Math.max(6, (w - k.b) / k.a));
    const sumRaw = rawHs.reduce((s, v) => s + v, 0) || 1;
    const subs = [];
    let curY = y;
    let hasSlack = false;
    for (let i = 0; i < kids.length; i++) {
      const kh = availH * (rawHs[i] / sumRaw);
      const sub = btLayoutAffine(kids[i], x, curY, w, kh, gap, minSz, maxSz);
      subs.push(sub);
      if ((sub.maxY - sub.minY) < kh - 1.5) hasSlack = true;
      curY += kh + gap;
    }
    if (hasSlack) {
      const totalUsed = subs.reduce((s, sb) => s + (sb.maxY - sb.minY), 0) + totalGap;
      let packY = y + (h - totalUsed) * 0.5;
      for (let i = 0; i < subs.length; i++) {
        const sb = subs[i];
        const dy = packY - sb.minY;
        btShiftSubtree(sb.items, sb.dividers, 0, dy);
        sb.minY += dy;
        sb.maxY += dy;
        packY = sb.maxY + gap;
      }
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < subs.length; i++) {
      const sb = subs[i];
      if (sb.minX < minX) minX = sb.minX;
      if (sb.minY < minY) minY = sb.minY;
      if (sb.maxX > maxX) maxX = sb.maxX;
      if (sb.maxY > maxY) maxY = sb.maxY;
      for (let j = 0; j < sb.items.length; j++) items.push(sb.items[j]);
      for (let j = 0; j < sb.dividers.length; j++) dividers.push(sb.dividers[j]);
    }
    for (let i = 0; i < subs.length - 1; i++) {
      const seamY = (subs[i].maxY + subs[i + 1].minY) * 0.5;
      dividers.push({ x1: minX, y1: seamY, x2: maxX, y2: seamY });
    }
    return { items, dividers, minX, minY, maxX, maxY };
  }

  function btFitRootRect(aff, stageW, stageH) {
    const hAtMaxW = (stageW - aff.b) / aff.a;
    if (Number.isFinite(hAtMaxW) && hAtMaxW > 12 && hAtMaxW <= stageH) {
      return { w: stageW, h: hAtMaxW, limitedBy: 'w' };
    }
    const wAtMaxH = aff.a * stageH + aff.b;
    return {
      w: Math.max(24, Math.min(stageW, Number.isFinite(wAtMaxH) ? wAtMaxH : stageW)),
      h: stageH,
      limitedBy: 'h'
    };
  }

  function btPickOptimalAlpha(tree, gap, stageW, stageH) {
    const natAff = btComputeAffine(tree, gap, 0);
    const natFit = btFitRootRect(natAff, stageW, stageH);
    const natRatio = (natFit.w * natFit.h) / Math.max(1, stageW * stageH);
    if (natRatio >= 0.992) return { alpha: 0, aff: natAff, rect: natFit };

    // If limited by width (too short), tighten tracking (alpha < 0) to make poster taller.
    // If limited by height (too narrow), loosen tracking (alpha > 0) to make poster wider.
    let lo = natFit.limitedBy === 'w' ? -1.0 : 0.0;
    let hi = natFit.limitedBy === 'w' ? 0.0 : 1.0;
    let best = { alpha: 0, aff: natAff, rect: natFit, area: natFit.w * natFit.h };

    for (let step = 0; step < 8; step++) {
      const mid = (lo + hi) * 0.5;
      const aff = btComputeAffine(tree, gap, mid);
      const rect = btFitRootRect(aff, stageW, stageH);
      const area = rect.w * rect.h;
      if (area > best.area + 0.5) best = { alpha: mid, aff, rect, area };
      if (rect.limitedBy === 'w') {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    // Also check the extreme endpoint in case full stage fill requires slightly past mid
    const edgeAlpha = natFit.limitedBy === 'w' ? -1.0 : 1.0;
    const edgeAff = btComputeAffine(tree, gap, edgeAlpha);
    const edgeRect = btFitRootRect(edgeAff, stageW, stageH);
    if (edgeRect.w * edgeRect.h > best.area + 0.5) {
      best = { alpha: edgeAlpha, aff: edgeAff, rect: edgeRect, area: edgeRect.w * edgeRect.h };
    }
    return best;
  }

  function btBalancedStack(list, maxPerRow = 2) {
    if (!list.length) return null;
    if (list.length === 1) return btLeaf(list[0], false);
    const rows = [];
    let i = 0;
    while (i < list.length) {
      const rem = list.length - i;
      if (rem === 1) {
        rows.push(btLeaf(list[i], false));
        i += 1;
      } else if (rem === 3 && maxPerRow >= 2) {
        rows.push(btH([btLeaf(list[i]), btLeaf(list[i + 1])]));
        rows.push(btLeaf(list[i + 2]));
        i += 3;
      } else {
        const take = Math.min(rem, maxPerRow);
        const slice = list.slice(i, i + take).map((t) => btLeaf(t, false));
        rows.push(slice.length === 1 ? slice[0] : btH(slice));
        i += take;
      }
    }
    return btV(rows);
  }

  function btPureStack(list) {
    if (!list.length) return null;
    if (list.length === 1) return btLeaf(list[0], false);
    return btV(list.map((t) => btLeaf(t, false)));
  }

  function btCanVertical(tok, allowVertical) {
    if (!allowVertical || !tok) return false;
    const len = tok.text.replace(/[^A-Z0-9]/g, '').length || tok.text.length;
    if (len < 2 || len > 10) return false;
    if (tok.hasTiming && Number.isFinite(tok.endSec) && Number.isFinite(tok.startSec)) {
      if ((tok.endSec - tok.startSec) < 0.24) return false;
      if (Number.isFinite(tok.minEdgeDt) && tok.minEdgeDt < 0.36) return false;
    }
    return true;
  }

  function btPickEmphasisIndex(tokens) {
    if (tokens.length < 3) return 0;
    let bestIdx = Math.floor(tokens.length / 2);
    let bestVal = -Infinity;
    for (let i = 1; i < tokens.length - 1; i++) {
      const t = tokens[i];
      const dur = t.hasTiming ? Math.max(0, (t.endSec || 0) - (t.startSec || 0)) : 0;
      const cleanLen = t.text.replace(/[^A-Z0-9]/g, '').length || t.text.length;
      const lenScore = (cleanLen >= 5 && cleanLen <= 10) ? 1.25 : (cleanLen === 4 ? 0.9 : (cleanLen >= 3 ? 0.4 : 0.0));
      const centerBias = 1.0 - Math.abs((i / (tokens.length - 1)) - 0.5) * 1.4;
      const val = dur * 2.2 + lenScore + centerBias * 0.45;
      if (val > bestVal) {
        bestVal = val;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function btGenerateCandidates(tokens, allowVertical, orientation = 'mixed', isFastLine = false, isSyllableMode = false) {
    const n = tokens.length;
    const cands = [];
    const add = (name, tree) => {
      if (tree) cands.push({ name, tree });
    };

    if (orientation === 'vertical') {
      const vLeaf = (t) => btLeaf(t, true, -1);
      const vStack = (list) => list.length === 1 ? vLeaf(list[0]) : btV(list.map(vLeaf));
      const vRow = (list) => list.length === 1 ? vLeaf(list[0]) : btH(list.map(vLeaf));
      if (n === 1) {
        add('v-solo', vLeaf(tokens[0]));
        return cands;
      }
      if (n === 2) {
        add('v-duet', vRow(tokens));
        add('v-stack-2', vStack(tokens));
        return cands;
      }
      const mid = Math.ceil(n / 2);
      add('v-all-row', vRow(tokens));
      add('v-twin-rows', btV([vRow(tokens.slice(0, mid)), vRow(tokens.slice(mid))]));
      if (n <= 5) {
        add('v-hero-left', btH([vLeaf(tokens[0]), vStack(tokens.slice(1))]));
        add('v-hero-right', btH([vStack(tokens.slice(0, n - 1)), vLeaf(tokens[n - 1])]));
      }
      if (n >= 4) {
        const mIdx = Math.floor(n / 2);
        add('v-hero-mid', btH([vStack(tokens.slice(0, mIdx)), vLeaf(tokens[mIdx]), vStack(tokens.slice(mIdx + 1))]));
        add('v-checker-lr', btV([
          btH([vLeaf(tokens[0]), vStack(tokens.slice(1, mid))]),
          btH([vStack(tokens.slice(mid, n - 1)), vLeaf(tokens[n - 1])])
        ]));
        add('v-checker-rl', btV([
          btH([vStack(tokens.slice(0, mid - 1)), vLeaf(tokens[mid - 1])]),
          btH([vLeaf(tokens[mid]), vStack(tokens.slice(mid + 1))])
        ]));
      }
      if (n >= 5) {
        const c1 = Math.ceil(n / 3);
        const c2 = Math.ceil((n - c1) / 2);
        add('v-tri-rows', btV([
          vRow(tokens.slice(0, c1)),
          vRow(tokens.slice(c1, c1 + c2)),
          vRow(tokens.slice(c1 + c2))
        ]));
      }
      return cands;
    }

    if (n === 1) {
      add('solo-h', btLeaf(tokens[0], false));
      if (btCanVertical(tokens[0], allowVertical)) add('solo-v', btLeaf(tokens[0], true, -1));
      return cands;
    }

    if (n === 2) {
      add('stack-2', btV([btLeaf(tokens[0]), btLeaf(tokens[1])]));
      if (btCanVertical(tokens[0], allowVertical)) {
        add('spine-l-2', btH([btLeaf(tokens[0], true, -1), btLeaf(tokens[1], false)]));
      }
      if (btCanVertical(tokens[1], allowVertical)) {
        add('spine-r-2', btH([btLeaf(tokens[0], false), btLeaf(tokens[1], true, 1)]));
      }
      if (btCanVertical(tokens[0], allowVertical) && btCanVertical(tokens[1], allowVertical)) {
        add('duet-v-2', btH([btLeaf(tokens[0], true, -1), btLeaf(tokens[1], true, -1)]));
      }
      add('pair-h-2', btH([btLeaf(tokens[0]), btLeaf(tokens[1])]));
      return cands;
    }

    // Classic ultra-tight stacked edge-to-edge Swiss block (2..4 words, up to 6 on fast lines for minimal camera travel)
    if (n <= 4 || (isFastLine && n <= 6)) {
      add('pure-stack', btPureStack(tokens));
    }
    // Compact single-column tempo stack: only merges adjacent tiny words (<=3 chars) so fast lines glide smoothly without wide wrap jumps
    if (isFastLine && n >= 5 && n <= 9) {
      const sRows = [];
      for (let i = 0; i < n; i++) {
        const cur = tokens[i];
        const nxt = tokens[i + 1];
        if (nxt && cur.text.length <= 3 && nxt.text.length <= 3 && (cur.text.length + nxt.text.length) <= 6) {
          sRows.push(btH([btLeaf(cur, false), btLeaf(nxt, false)]));
          i++;
        } else {
          sRows.push(btLeaf(cur, false));
        }
      }
      if (sRows.length < n) add('tempo-stack', btV(sRows));
    }

    const mid = Math.ceil(n / 2);
    const leftHalf = tokens.slice(0, mid);
    const rightHalf = tokens.slice(mid);

    // 1. Twin 2-Column Magazine (left stack | right stack)
    add('twin-cols', btH([btPureStack(leftHalf), btPureStack(rightHalf)]));

    // 2. Left Vertical Spine + Right Interlocking Cluster
    if (btCanVertical(tokens[0], allowVertical)) {
      add('spine-left', btH([btLeaf(tokens[0], true, -1), btBalancedStack(tokens.slice(1), n >= 6 ? 2 : 1)]));
      if (n >= 4) {
        add('spine-left-bot', btV([
          btH([btLeaf(tokens[0], true, -1), btPureStack(tokens.slice(1, n - 1))]),
          btLeaf(tokens[n - 1], false)
        ]));
      }
    }

    // 3. Right Vertical Spine (inward-facing +90deg) + Left Interlocking Cluster
    if (btCanVertical(tokens[n - 1], allowVertical)) {
      add('spine-right', btH([btBalancedStack(tokens.slice(0, n - 1), n >= 6 ? 2 : 1), btLeaf(tokens[n - 1], true, 1)]));
      if (n >= 4) {
        add('spine-right-top', btV([
          btLeaf(tokens[0], false),
          btH([btPureStack(tokens.slice(1, n - 1)), btLeaf(tokens[n - 1], true, 1)])
        ]));
      }
    }

    // 4. Double-Spine Bookend Pillars (left -90deg | center stack | right +90deg)
    if (n >= 4 && btCanVertical(tokens[0], allowVertical) && btCanVertical(tokens[n - 1], allowVertical)) {
      add('double-spine', btH([
        btLeaf(tokens[0], true, -1),
        btPureStack(tokens.slice(1, n - 1)),
        btLeaf(tokens[n - 1], true, 1)
      ]));
    }

    // 5. Center Vertical Spine Pillar
    if (n >= 3) {
      const mIdx = Math.floor(n / 2);
      if (btCanVertical(tokens[mIdx], allowVertical)) {
        add('spine-mid', btH([
          btPureStack(tokens.slice(0, mIdx)),
          btLeaf(tokens[mIdx], true, -1),
          btPureStack(tokens.slice(mIdx + 1))
        ]));
      }
    }

    // 6. Left / Right Asymmetric Hero Bento
    add('hero-left', btH([btLeaf(tokens[0], false), btPureStack(tokens.slice(1))]));
    add('hero-right', btH([btPureStack(tokens.slice(0, n - 1)), btLeaf(tokens[n - 1], false)]));

    // 7. Top Banner + Twin Split Columns & Twin Split + Bottom Punchline
    if (n >= 3) {
      const rest = tokens.slice(1);
      const rm = Math.ceil(rest.length / 2);
      add('top-banner-split', btV([
        btLeaf(tokens[0], false),
        btH([btPureStack(rest.slice(0, rm)), btPureStack(rest.slice(rm))])
      ]));
      const head = tokens.slice(0, n - 1);
      const hm = Math.ceil(head.length / 2);
      add('split-bot-punch', btV([
        btH([btPureStack(head.slice(0, hm)), btPureStack(head.slice(hm))]),
        btLeaf(tokens[n - 1], false)
      ]));
    }

    // 8. 4-word Locked 2x2 Grids (pure horizontal + diagonal mixed vertical)
    if (n === 4) {
      add('grid-2x2', btV([
        btH([btLeaf(tokens[0]), btLeaf(tokens[1])]),
        btH([btLeaf(tokens[2]), btLeaf(tokens[3])])
      ]));
      if (btCanVertical(tokens[0], allowVertical) && btCanVertical(tokens[3], allowVertical)) {
        add('cross-2x2-a', btV([
          btH([btLeaf(tokens[0], true, -1), btLeaf(tokens[1], false)]),
          btH([btLeaf(tokens[2], false), btLeaf(tokens[3], true, 1)])
        ]));
      }
      if (btCanVertical(tokens[1], allowVertical) && btCanVertical(tokens[2], allowVertical)) {
        add('cross-2x2-b', btV([
          btH([btLeaf(tokens[0], false), btLeaf(tokens[1], true, -1)]),
          btH([btLeaf(tokens[2], true, -1), btLeaf(tokens[3], false)])
        ]));
      }
    }

    // 9. Emphasis Focus Band (gives longest-sung / punchiest middle word a giant full-width banner)
    if (n >= 4) {
      const eIdx = btPickEmphasisIndex(tokens);
      const topGrp = tokens.slice(0, eIdx);
      const botGrp = tokens.slice(eIdx + 1);
      const balancedSplit = Math.min(topGrp.length, botGrp.length) >= 2 || Math.abs(topGrp.length - botGrp.length) <= 2;
      if (topGrp.length && botGrp.length && balancedSplit) {
        add('focus-band', btV([
          topGrp.length <= 3 ? btH(topGrp.map((t) => btLeaf(t))) : btBalancedStack(topGrp, 2),
          btLeaf(tokens[eIdx], false),
          botGrp.length <= 3 ? btH(botGrp.map((t) => btLeaf(t))) : btBalancedStack(botGrp, 2)
        ]));
      }
    }

    // 10. Checkerboard Bento S-Curve
    if (n >= 5) {
      const s1 = Math.max(2, Math.floor(n / 2));
      const topSeg = tokens.slice(0, s1);
      const botSeg = tokens.slice(s1);
      add('checker-lr', btV([
        topSeg.length === 2
          ? btH([btLeaf(topSeg[0]), btLeaf(topSeg[1])])
          : btH([btLeaf(topSeg[0]), btPureStack(topSeg.slice(1))]),
        botSeg.length === 2
          ? btH([btLeaf(botSeg[0]), btLeaf(botSeg[1])])
          : btH([btPureStack(botSeg.slice(0, botSeg.length - 1)), btLeaf(botSeg[botSeg.length - 1])])
      ]));
      add('checker-rl', btV([
        topSeg.length === 2
          ? btH([btLeaf(topSeg[0]), btLeaf(topSeg[1])])
          : btH([btPureStack(topSeg.slice(0, topSeg.length - 1)), btLeaf(topSeg[topSeg.length - 1])]),
        botSeg.length === 2
          ? btH([btLeaf(botSeg[0]), btLeaf(botSeg[1])])
          : btH([btLeaf(botSeg[0]), btPureStack(botSeg.slice(1))])
      ]));
    }

    // 11. 5-word & 6-word Crisp Asymmetric Horizontal Bands
    if (n === 5) {
      add('band-2-3', btV([
        btH([btLeaf(tokens[0]), btLeaf(tokens[1])]),
        btH([btLeaf(tokens[2]), btLeaf(tokens[3]), btLeaf(tokens[4])])
      ]));
      add('band-3-2', btV([
        btH([btLeaf(tokens[0]), btLeaf(tokens[1]), btLeaf(tokens[2])]),
        btH([btLeaf(tokens[3]), btLeaf(tokens[4])])
      ]));
    }
    if (n === 6) {
      add('band-2-2-2', btV([
        btH([btLeaf(tokens[0]), btLeaf(tokens[1])]),
        btH([btLeaf(tokens[2]), btLeaf(tokens[3])]),
        btH([btLeaf(tokens[4]), btLeaf(tokens[5])])
      ]));
      add('band-3-3', btV([
        btH([btLeaf(tokens[0]), btLeaf(tokens[1]), btLeaf(tokens[2])]),
        btH([btLeaf(tokens[3]), btLeaf(tokens[4]), btLeaf(tokens[5])])
      ]));
    }

    // 12. Hero Sandwich (for 5+ words)
    if (n >= 5) {
      const mIdx = Math.floor(n / 2);
      if (mIdx <= 3 && (n - mIdx - 1) <= 3) {
        add('hero-sandwich', btV([
          btH(tokens.slice(0, mIdx).map((t) => btLeaf(t))),
          btLeaf(tokens[mIdx], false),
          btH(tokens.slice(mIdx + 1).map((t) => btLeaf(t)))
        ]));
      } else {
        add('hero-sandwich-deep', btV([
          btBalancedStack(tokens.slice(0, mIdx), 2),
          btLeaf(tokens[mIdx], false),
          btBalancedStack(tokens.slice(mIdx + 1), 2)
        ]));
      }
    }

    // 13. Justified Balanced Rows + Tempo-Grouped Reading Flow (keeps rapid words physically close!)
    add('rows-asymm', btBalancedStack(tokens, n >= 7 ? 3 : 2));
    if (n >= 5) {
      add('rows-compact-3', btBalancedStack(tokens, 3));
    }
    if (isSyllableMode && n >= 10) {
      add('rows-compact-4', btBalancedStack(tokens, 4));
    }
    if (isSyllableMode && n >= 16) {
      add('rows-compact-5', btBalancedStack(tokens, 5));
    }
    if (n >= 4 && tokens[0]?.hasTiming) {
      const buildTempoFlow = (dtCut, maxRow) => {
        const rows = [];
        let cur = [];
        let curChars = 0;
        for (let i = 0; i < tokens.length; i++) {
          const tok = tokens[i];
          const tLen = tok.text.length;
          const joinFast = cur.length > 0 && (tok.dtIn || 1) <= dtCut;
          const softCap = (curChars + tLen <= 12) ? Math.min(4, maxRow + 1) : maxRow;
          if (cur.length === 0 || (joinFast && cur.length < softCap)) {
            cur.push(tok);
            curChars += tLen;
          } else {
            rows.push(cur.length === 1 ? btLeaf(cur[0], false) : btH(cur.map((t) => btLeaf(t, false))));
            cur = [tok];
            curChars = tLen;
          }
        }
        if (cur.length) rows.push(cur.length === 1 ? btLeaf(cur[0], false) : btH(cur.map((t) => btLeaf(t, false))));
        return btV(rows);
      };
      add('tempo-flow', buildTempoFlow(0.38, 3));
      add('tempo-flow-2', buildTempoFlow(0.48, 2));
    }

    // 14. 3-Column Bento Matrix (6+ words)
    if (n >= 6) {
      const c1 = Math.ceil(n / 3);
      const c2 = Math.ceil((n - c1) / 2);
      add('tri-cols', btH([
        btPureStack(tokens.slice(0, c1)),
        btPureStack(tokens.slice(c1, c1 + c2)),
        btPureStack(tokens.slice(c1 + c2))
      ]));
    }

    // 15. L-Wrap with Embedded Vertical Spine (left & mirrored right)
    if (n >= 5 && btCanVertical(tokens[1], allowVertical)) {
      add('l-wrap-v', btV([
        btLeaf(tokens[0], false),
        btH([btLeaf(tokens[1], true, -1), btBalancedStack(tokens.slice(2), 2)])
      ]));
    }
    if (n >= 5 && btCanVertical(tokens[n - 1], allowVertical)) {
      add('l-wrap-v-right', btV([
        btLeaf(tokens[0], false),
        btH([btBalancedStack(tokens.slice(1, n - 1), 2), btLeaf(tokens[n - 1], true, 1)])
      ]));
    }

    return cands;
  }

  const isCjkNoSpaceChar = (ch) => /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(String(ch || ''));

  function ensureParensText(str) {
    const s = String(str || '').trim();
    if (!s) return '';
    if ((s.startsWith('(') && s.endsWith(')')) || (s.startsWith('（') && s.endsWith('）'))) return s;
    return `(${s})`;
  }

  function groupSyllableWords(rawWords, { uppercase = false, ctx = null, refText = '' } = {}) {
    const list = Array.isArray(rawWords) ? rawWords : [];
    if (!list.length) return [];
    const hasTruePart = list.some((w) => w?.part === true);
    const hasSpaceMarker = list.some((w) => /^\s|\s$/.test(String(w?.text ?? '')));
    const hasWsOnly = list.some((w) => {
      const s = String(w?.text ?? '');
      return s.length > 0 && /^\s+$/.test(s);
    });
    const hasWhitespace = hasSpaceMarker || hasWsOnly;

    // Align against reference line text when tokens carry neither boundary spaces nor any part=true
    // (covers single-word syllable lines like ['For','ev','er'] and spaceless all-false KPoe payloads).
    let refJoinAfter = null;
    if (!hasWhitespace && !hasTruePart) {
      const nonEmptyIdx = [];
      const nonEmptyTrim = [];
      for (let i = 0; i < list.length; i++) {
        const t = String(list[i]?.text ?? '').trim();
        if (t) {
          nonEmptyIdx.push(i);
          nonEmptyTrim.push(t);
        }
      }
      if (nonEmptyTrim.length >= 2) {
        const concatNoSpace = nonEmptyTrim.join('').replace(/\s+/g, '');
        let refNorm = String(refText || '').replace(/\s+/g, ' ').trim();
        let refNoSpace = refNorm.replace(/\s+/g, '');
        if (
          refNorm &&
          refNoSpace !== concatNoSpace &&
          !/^[(（]/.test(concatNoSpace) &&
          ((refNorm.startsWith('(') && refNorm.endsWith(')')) || (refNorm.startsWith('（') && refNorm.endsWith('）')))
        ) {
          refNorm = refNorm.slice(1, -1).trim();
          refNoSpace = refNorm.replace(/\s+/g, '');
        }
        const matchesRef = Boolean(refNoSpace) && (
          refNoSpace === concatNoSpace ||
          (refNoSpace.length === concatNoSpace.length && refNoSpace.toLowerCase() === concatNoSpace.toLowerCase())
        );
        if (matchesRef) {
          refJoinAfter = new Map();
          let pos = 0;
          for (let k = 0; k < nonEmptyTrim.length; k++) {
            const tokNoSpace = nonEmptyTrim[k].replace(/\s+/g, '');
            let matched = 0;
            while (matched < tokNoSpace.length && pos < refNorm.length) {
              if (!/\s/.test(refNorm[pos])) matched++;
              pos++;
            }
            if (k + 1 < nonEmptyTrim.length) {
              const hasSpaceAfter = pos < refNorm.length && /\s/.test(refNorm[pos]);
              refJoinAfter.set(nonEmptyIdx[k], !hasSpaceAfter);
              while (pos < refNorm.length && /\s/.test(refNorm[pos])) pos++;
            }
          }
        }
      }
    }

    const out = [];
    let buf = [];
    let bufChars = 0;

    const flush = () => {
      if (!buf.length) return;
      const rawJoined = buf.map((p) => p.text).join('');
      const text = uppercase ? rawJoined.toUpperCase() : rawJoined;
      const startSec = buf[0].startSec;
      let endSec = startSec + 0.08;
      for (let k = 0; k < buf.length; k++) {
        if (buf[k].endSec > endSec) endSec = buf[k].endSec;
      }
      let syllables = null;
      if (buf.length >= 2) {
        const lens = buf.map((p) => {
          const t = uppercase ? p.text.toUpperCase() : p.text;
          if (ctx && typeof ctx.measureText === 'function') {
            return Math.max(0.5, ctx.measureText(t).width);
          }
          return Math.max(0.5, t.length);
        });
        const sumLen = lens.reduce((a, b) => a + b, 0) || 1;
        let acc = 0;
        syllables = buf.map((p, pi) => {
          const f0 = acc / sumLen;
          acc += lens[pi];
          const f1 = pi === buf.length - 1 ? 1 : acc / sumLen;
          return { text: uppercase ? p.text.toUpperCase() : p.text, startSec: p.startSec, endSec: p.endSec, f0, f1 };
        });
      }
      out.push({ text, startSec, endSec, syllables, index: out.length });
      buf = [];
      bufChars = 0;
    };

    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      const rawTxt = String(w?.text ?? '');
      if (!rawTxt) continue;
      if (/^\s+$/.test(rawTxt)) {
        flush();
        continue;
      }
      if (/^\s/.test(rawTxt) && buf.length) flush();
      const trimTxt = rawTxt.trim();
      if (!trimTxt) {
        flush();
        continue;
      }
      const startSec = Number.isFinite(w?.startSec) ? w.startSec : 0;
      const endSec = Number.isFinite(w?.endSec) ? Math.max(startSec, w.endSec) : startSec;
      buf.push({ text: trimTxt, startSec, endSec });
      bufChars += trimTxt.length;

      const endsSpace = /\s$/.test(rawTxt);
      if (endsSpace || i + 1 >= list.length) {
        flush();
        continue;
      }
      const nxt = list[i + 1];
      const nxtRaw = String(nxt?.text ?? '');
      const nxtTrim = nxtRaw.trim();
      if (!nxtTrim || /^\s/.test(nxtRaw)) {
        flush();
        continue;
      }
      // Keep non-spaced CJK (Japanese/Chinese) in readable compact chunks instead of gluing an entire line
      if (isCjkNoSpaceChar(trimTxt.slice(-1)) && isCjkNoSpaceChar(nxtTrim.slice(0, 1)) && bufChars >= 4) {
        flush();
        continue;
      }
      let joinNext = false;
      if ((trimTxt === '(' || trimTxt === '（') || (nxtTrim === ')' || nxtTrim === '）')) {
        joinNext = true;
      } else if (hasWhitespace) {
        // Explicit whitespace inside tokens is authoritative; ignore coerced all-false part flags.
        if (w?.part === true) {
          joinNext = true;
        } else {
          const nxtStart = Number.isFinite(nxt?.startSec) ? nxt.startSec : endSec;
          const gap = nxtStart - endSec;
          joinNext = gap <= 1.25;
        }
      } else if (hasTruePart) {
        joinNext = w?.part === true;
      } else if (refJoinAfter && refJoinAfter.has(i)) {
        joinNext = refJoinAfter.get(i);
      }
      if (!joinNext) flush();
    }
    flush();
    return out;
  }

  function evalWordSyllableProgress(wd, t) {
    const ws = wd.startSec;
    const we = Math.max(wd.endSec, ws + 0.08);
    if (t <= ws) return 0;
    if (t >= we) return 1;
    const syls = wd.syllables;
    if (Array.isArray(syls) && syls.length >= 2) {
      for (let i = 0; i < syls.length; i++) {
        const s = syls[i];
        const ss = s.startSec;
        const se = Math.max(s.endSec, ss + 0.03);
        if (t < ss) return s.f0;
        if (t <= se) {
          return s.f0 + (s.f1 - s.f0) * ((t - ss) / (se - ss));
        }
      }
      return 1;
    }
    return (t - ws) / (we - ws);
  }

  function tagAndSplitParenWords(words, allowTrailingSplit = false) {
    const arr = (words || []).map((w) => ({ ...w, isParen: false }));
    if (!arr.length) return { main: [], inlineBg: [] };
    // Verify balanced parentheses across the whole line so stray '(' never dims everything
    let bal = 0;
    let sawOpen = false;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i].text;
      for (let c = 0; c < s.length; c++) {
        const ch = s[c];
        if (ch === '(' || ch === '（') { bal++; sawOpen = true; }
        else if (ch === ')' || ch === '）') { bal--; if (bal < 0) return { main: arr, inlineBg: [] }; }
      }
    }
    if (!sawOpen || bal !== 0) return { main: arr, inlineBg: [] };

    let depth = 0;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i].text;
      const startsInside = depth > 0;
      const startsOpen = s.startsWith('(') || s.startsWith('（');
      for (let c = 0; c < s.length; c++) {
        const ch = s[c];
        if (ch === '(' || ch === '（') depth++;
        else if (ch === ')' || ch === '）') depth = Math.max(0, depth - 1);
      }
      const endsInside = depth > 0;
      if (startsInside || startsOpen || (endsInside && /[\(（]/.test(s))) {
        arr[i].isParen = true;
      }
    }

    if (allowTrailingSplit && arr.length >= 2 && arr[arr.length - 1].isParen) {
      let splitAt = arr.length;
      while (splitAt > 0 && arr[splitAt - 1].isParen) splitAt--;
      // Only split out when at least one non-parenthetical main word remains before it
      if (splitAt > 0 && (arr[splitAt].text.startsWith('(') || arr[splitAt].text.startsWith('（'))) {
        const main = arr.slice(0, splitAt).map((w, i) => ({ ...w, index: i }));
        const inlineBg = arr.slice(splitAt).map((w, i) => ({ ...w, isParen: true, index: i }));
        return { main, inlineBg };
      }
    }
    return { main: arr, inlineBg: [] };
  }

  function wrapTokensInParens(words) {
    const arr = (words || []).map((w) => ({ ...w }));
    if (!arr.length) return arr;
    const first = arr[0].text.trim();
    const last = arr[arr.length - 1].text.trim();
    const hasWrap = (first.startsWith('(') && last.endsWith(')')) || (first.startsWith('（') && last.endsWith('）'));
    if (!hasWrap) {
      arr[0].text = `(${first}`;
      if (Array.isArray(arr[0].syllables) && arr[0].syllables.length) {
        arr[0].syllables = arr[0].syllables.map((s) => ({ ...s }));
        arr[0].syllables[0].text = `(${arr[0].syllables[0].text}`;
      }
      const lastW = arr[arr.length - 1];
      lastW.text = `${lastW.text.trim()})`;
      if (Array.isArray(lastW.syllables) && lastW.syllables.length) {
        if (arr.length > 1) lastW.syllables = lastW.syllables.map((s) => ({ ...s }));
        const lastS = lastW.syllables[lastW.syllables.length - 1];
        lastS.text = `${lastS.text})`;
      }
    }
    return arr;
  }

  function mergeLonePunctSyllables(rawPieces) {
    const pieces = [];
    let pendingPrefix = '';
    let pendingPrefixStart = Infinity;
    for (let i = 0; i < (rawPieces || []).length; i++) {
      const p = rawPieces[i];
      const txt = String(p?.text ?? '').trim();
      if (!txt) continue;
      const ss = Number.isFinite(p?.startSec) ? p.startSec : 0;
      const es = Number.isFinite(p?.endSec) ? Math.max(ss, p.endSec) : ss;
      if (/^[(（\[“"']+$/.test(txt)) {
        pendingPrefix += txt;
        if (ss < pendingPrefixStart) pendingPrefixStart = ss;
        continue;
      }
      if (/^[)）\]”"',.!?;:…]+$/.test(txt) && pieces.length) {
        const prev = pieces[pieces.length - 1];
        prev.text += txt;
        if (es > prev.endSec) prev.endSec = es;
        continue;
      }
      const startSec = pendingPrefix ? Math.min(ss, pendingPrefixStart) : ss;
      pieces.push({ text: pendingPrefix + txt, startSec, endSec: Math.max(startSec, es) });
      pendingPrefix = '';
      pendingPrefixStart = Infinity;
    }
    if (pendingPrefix) {
      if (pieces.length) {
        pieces[pieces.length - 1].text += pendingPrefix;
      } else {
        const s0 = Number.isFinite(pendingPrefixStart) ? pendingPrefixStart : 0;
        pieces.push({ text: pendingPrefix, startSec: s0, endSec: s0 + 0.08 });
      }
    }
    return pieces;
  }

  function flattenGroupedToSyllables(grouped) {
    const out = [];
    for (let i = 0; i < (grouped || []).length; i++) {
      const w = grouped[i];
      if (!w || !w.text) continue;
      const syls = (Array.isArray(w.syllables) && w.syllables.length >= 2)
        ? mergeLonePunctSyllables(w.syllables)
        : null;
      if (syls && syls.length >= 2) {
        for (let si = 0; si < syls.length; si++) {
          out.push({
            text: syls[si].text,
            startSec: syls[si].startSec,
            endSec: syls[si].endSec,
            syllables: null,
            index: out.length
          });
        }
      } else {
        out.push({
          text: w.text,
          startSec: w.startSec,
          endSec: w.endSec,
          syllables: null,
          index: out.length
        });
      }
    }
    return out;
  }

  function expandKineticLayoutToSyllables(ctx, lay) {
    if (!lay || !Array.isArray(lay.rows) || !lay.rows.length) return lay;
    const origWords = Array.isArray(lay.words) ? lay.words.slice() : [];
    const hasAnySyl = origWords.some((w) => Array.isArray(w?.syllables) && w.syllables.length >= 2);
    if (!hasAnySyl) {
      lay.camWords = origWords;
      lay.isSyllableMode = true;
      return lay;
    }
    const newRows = [];
    const newWords = [];
    ctx.save();
    for (let ri = 0; ri < lay.rows.length; ri++) {
      const row = lay.rows[ri];
      const outRow = [];
      for (let ci = 0; ci < row.length; ci++) {
        const wd = row[ci];
        const rawSyls = (Array.isArray(wd.syllables) && wd.syllables.length >= 2) ? wd.syllables : null;
        const pieces = rawSyls ? mergeLonePunctSyllables(rawSyls) : null;
        if (!pieces || pieces.length < 2) {
          const item = { ...wd, joinPrev: false, joinNext: false, rowIdx: ri, colIdx: outRow.length, index: newWords.length, _sp: null };
          outRow.push(item);
          newWords.push(item);
          continue;
        }
        ctx.font = wd.fontStr || lay.fontStr;
        let prevCum = 0;
        let prefix = '';
        for (let si = 0; si < pieces.length; si++) {
          const pc = pieces[si];
          prefix += pc.text;
          const cum = ctx.measureText(prefix).width;
          const sw = Math.max(1.5, cum - prevCum);
          prevCum = cum;
          const item = {
            ...wd,
            text: pc.text,
            startSec: pc.startSec,
            endSec: Math.max(pc.startSec + 0.05, pc.endSec),
            syllables: null,
            w: sw,
            joinPrev: si > 0,
            joinNext: si < pieces.length - 1,
            rowIdx: ri,
            colIdx: outRow.length,
            index: newWords.length,
            _sp: null
          };
          outRow.push(item);
          newWords.push(item);
        }
      }
      newRows.push(outRow);
    }
    ctx.restore();
    lay.rows = newRows;
    lay.words = newWords;
    lay.widest = newRows.reduce((mx, r) => Math.max(mx, r.reduce((s, t, ci) => s + t.w + (ci > 0 && !t.joinPrev ? lay.gap : 0), 0)), 0);
    lay.camWords = origWords;
    lay.isSyllableMode = true;
    return lay;
  }

  function buildBentoTypeLayout(ctx, rawWords, stageX, stageY, stageW, stageH, {
    gap = 9,
    minSz = 16,
    maxSz = 280,
    variantSeed = 0,
    recentNames = [],
    orientation = 'mixed',
    allowVertical = true,
    hasTiming = false,
    isZoomMode = false,
    refText = '',
    splitSyllables = false
  } = {}) {
    ctx.save();
    ctx.font = `400 100px ${BT_FONT_STACK}`;
    const groupedRaw = groupSyllableWords(rawWords, { uppercase: true, ctx, refText });
    const grouped = splitSyllables ? flattenGroupedToSyllables(groupedRaw) : groupedRaw;
    ctx.restore();
    const tokens = [];
    for (let i = 0; i < grouped.length; i++) {
      const w = grouped[i];
      const met = btMeasureToken(ctx, w.text);
      tokens.push({
        text: w.text,
        startSec: w.startSec,
        endSec: w.endSec,
        syllables: w.syllables || null,
        hasTiming,
        index: tokens.length,
        ...met
      });
    }
    if (!tokens.length) {
      return { words: [], dividers: [], archetype: 'empty', gap, bounds: { x: stageX, y: stageY, w: stageW, h: stageH } };
    }

    // Annotate each token with adjacent vocal transition speed so fast lines stay physically close & non-dizzying
    const dts = [];
    if (hasTiming && tokens.length >= 2) {
      for (let i = 0; i < tokens.length; i++) {
        const dtIn = i > 0 ? Math.max(0.08, tokens[i].startSec - tokens[i - 1].startSec) : 1.0;
        const dtOut = i < tokens.length - 1 ? Math.max(0.08, tokens[i + 1].startSec - tokens[i].startSec) : 1.0;
        tokens[i].dtIn = dtIn;
        tokens[i].dtOut = dtOut;
        tokens[i].minEdgeDt = Math.min(dtIn, dtOut);
        if (i > 0) dts.push(dtIn);
      }
    } else {
      for (let i = 0; i < tokens.length; i++) {
        tokens[i].dtIn = 1.0;
        tokens[i].dtOut = 1.0;
        tokens[i].minEdgeDt = 1.0;
      }
    }
    dts.sort((a, b) => a - b);
    const medianDt = dts.length ? dts[Math.floor(dts.length * 0.5)] : 0.75;
    const isFastLine = Boolean(hasTiming && isZoomMode && medianDt < 0.36);
    const isUltraFastLine = Boolean(hasTiming && isZoomMode && medianDt < 0.28);

    const countLeaves = (nd) => nd.kind === 'leaf' ? 1 : nd.children.reduce((s, c) => s + countLeaves(c), 0);
    const orient = ['horizontal', 'vertical'].includes(orientation) ? orientation : 'mixed';
    const effAllowVert = orient === 'horizontal'
      ? false
      : (orient === 'vertical' ? true : (allowVertical && !isUltraFastLine));
    const candidates = btGenerateCandidates(tokens, effAllowVert, orient, isFastLine, splitSyllables).filter((c) => countLeaves(c.tree) === tokens.length);
    const stageAr = stageW / Math.max(1, stageH);
    const stageDiag = Math.max(1, Math.hypot(stageW, stageH));

    const hash01 = (s) => {
      const x = Math.sin((s + 1) * 12.9898 + tokens.length * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };

    let best = null;
    let bestScore = -Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      const opt = btPickOptimalAlpha(cand.tree, gap, stageW, stageH);
      const rx = stageX + (stageW - opt.rect.w) * 0.5;
      const ry = stageY + (stageH - opt.rect.h) * 0.5;
      const laid = btLayoutAffine(opt.aff, rx, ry, opt.rect.w, opt.rect.h, gap, 8, maxSz);
      const placed = laid.items;
      if (!placed.length) continue;

      const bw = Math.max(1, laid.maxX - laid.minX);
      const bh = Math.max(1, laid.maxY - laid.minY);
      const stageFill = (bw * bh) / Math.max(1, stageW * stageH);
      const arDiff = Math.abs(Math.log(Math.max(0.18, bw / bh) / Math.max(0.18, stageAr)));

      let minFont = Infinity;
      let maxFont = 0;
      let sumLeafArea = 0;
      let minCellFill = 1;
      let hasVert = false;
      for (let j = 0; j < placed.length; j++) {
        const p = placed[j];
        if (p.fontSize < minFont) minFont = p.fontSize;
        if (p.fontSize > maxFont) maxFont = p.fontSize;
        const la = p.w * p.h;
        sumLeafArea += la;
        const cf = la / Math.max(1, p.cellW * p.cellH);
        if (cf < minCellFill) minCellFill = cf;
        if (p.vertical) hasVert = true;
      }

      // Measure real ink-box density (penalizes awkward empty voids or maxSz-clamped floating words!)
      const inkDensity = Math.min(1, sumLeafArea / Math.max(1, bw * bh));
      const fontContrast = maxFont / Math.max(1, minFont);
      const tooTinyPenalty = minFont < minSz ? ((minSz - minFont) * 1.4) : 0;
      const extremeContrastPenalty = fontContrast > 3.2 ? ((fontContrast - 3.2) * 0.78) : 0;
      const trackPenalty = Math.abs(opt.alpha) * 0.24;
      // Penalize excessive camera travel & rotation speed between consecutive words on fast lines
      let travelPenalty = 0;
      let rotPenalty = 0;
      let slowExpressBonus = 0;
      if (hasTiming && isZoomMode && placed.length >= 2) {
        const byIdx = new Array(placed.length);
        for (let j = 0; j < placed.length; j++) byIdx[placed[j].index] = placed[j];
        let sumExcess = 0;
        let maxExcess = 0;
        let sumNormDist = 0;
        let steps = 0;
        for (let j = 1; j < byIdx.length; j++) {
          const prev = byIdx[j - 1];
          const cur = byIdx[j];
          if (!prev || !cur) continue;
          steps++;
          const dt = Math.max(0.12, cur.startSec - prev.startSec);
          const dist = Math.hypot(cur.cx - prev.cx, cur.cy - prev.cy);
          const normDist = dist / stageDiag;
          sumNormDist += normDist;
          const estZ = Math.max(1.0, Math.min(2.2, Math.min((stageW * 0.78) / Math.max(48, cur.drawW), (stageH * 0.56) / Math.max(24, cur.drawH))));
          const speed = (normDist * Math.sqrt(estZ)) / dt;
          const excess = Math.max(0, speed - 1.15);
          sumExcess += excess * excess * 0.95 + excess * 0.55;
          if (excess > maxExcess) maxExcess = excess;
          const rotDiff = Math.abs((cur.rot || 0) - (prev.rot || 0));
          if (rotDiff > 0.35) {
            const rotEx = Math.max(0, (rotDiff / dt) - 3.2);
            rotPenalty += rotEx * 0.50;
          }
        }
        if (steps > 0) {
          travelPenalty = Math.min(7.5, (sumExcess / steps) + maxExcess * 0.75);
          const avgNorm = sumNormDist / steps;
          if (medianDt >= 0.60 && avgNorm >= 0.26 && avgNorm <= 0.72) {
            slowExpressBonus = 0.32;
          }
        }
      }

      const isRecent1 = recentNames[recentNames.length - 1] === cand.name;
      const isRecent2 = recentNames[recentNames.length - 2] === cand.name;
      const repeatPenalty = isRecent1 ? (isFastLine ? 2.1 : 4.4) : (isRecent2 ? (isFastLine ? 0.9 : 1.8) : 0);
      const prev1WasVert = /spine|duet-v|solo-v|l-wrap-v|cross-2x2/.test(String(recentNames[recentNames.length - 1] || ''));
      const vertCadencePenalty = (hasVert && prev1WasVert) ? 1.15 : 0;
      const isFlowCand = cand.name === 'tempo-flow' || cand.name === 'tempo-flow-2' || cand.name === 'tempo-stack' || cand.name === 'rows-compact-3';
      const spatialBonus = isFlowCand
        ? (isFastLine ? 0.42 : 0.14)
        : (cand.name === 'rows-asymm' ? (isFastLine ? 0.18 : -0.25) : (hasVert ? (isFastLine ? 0.10 : 0.50) : 0.44));
      const contrastBonus = Math.min(0.62, (fontContrast - 1) * 0.34);
      const jitter = hash01(variantSeed * 31 + i) * 0.42;

      const score = inkDensity * 3.8 + minCellFill * 1.4 + stageFill * 1.9 - arDiff * 0.72 - trackPenalty
        - travelPenalty - rotPenalty - tooTinyPenalty - extremeContrastPenalty - repeatPenalty - vertCadencePenalty
        + spatialBonus + contrastBonus + slowExpressBonus + jitter;
      if (score > bestScore) {
        bestScore = score;
        best = { name: cand.name, laid, bw, bh };
      }
    }

    if (!best) {
      const fbTree = btBalancedStack(tokens, 2);
      const fbAff = btComputeAffine(fbTree, gap, 0);
      const fbRect = btFitRootRect(fbAff, stageW, stageH);
      const laid = btLayoutAffine(fbAff, stageX, stageY, fbRect.w, fbRect.h, gap, minSz, maxSz);
      best = { name: 'fallback', laid, bw: Math.max(1, laid.maxX - laid.minX), bh: Math.max(1, laid.maxY - laid.minY) };
    }

    const words = best.laid.items.slice().sort((a, b) => a.index - b.index);
    const dividers = best.laid.dividers.slice();

    // Prevent consecutive vertical words from triggering a jarring 180-degree camera spin
    for (let i = 1; i < words.length; i++) {
      if (words[i].vertical && words[i - 1].vertical && Math.abs(words[i].rot - words[i - 1].rot) > 2.0) {
        words[i].rot = words[i - 1].rot;
      }
    }

    // Recenter exact tight bounding box & interior hairline dividers inside stage
    const shiftX = (stageX + (stageW - best.bw) * 0.5) - best.laid.minX;
    const shiftY = (stageY + (stageH - best.bh) * 0.5) - best.laid.minY;
    btShiftSubtree(words, dividers, shiftX, shiftY);

    return {
      words,
      dividers,
      gap,
      archetype: best.name,
      bounds: { x: best.laid.minX + shiftX, y: best.laid.minY + shiftY, w: best.bw, h: best.bh }
    };
  }

  function drawSwissCrosshairs(ctx, x, y, w, h, color, size = 10, alpha = 0.28) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.5;
    const pts = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h]
    ];
    for (const [px, py] of pts) {
      ctx.beginPath();
      ctx.moveTo(px - size, py);
      ctx.lineTo(px + size, py);
      ctx.moveTo(px, py - size);
      ctx.lineTo(px, py + size);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBentoTypeStaticCanvas(ctx, { W, H, isSq, th, isLight, coverImg, brandIcon, track, lines, bentoOptions = {} }) {
    const btOrient = ['horizontal', 'vertical'].includes(bentoOptions.orientation) ? bentoOptions.orientation : 'mixed';
    const btDensity = ['tight', 'airy'].includes(bentoOptions.density) ? bentoOptions.density : 'normal';
    const btShowUnderline = bentoOptions.underline !== false;
    const btShowGrid = bentoOptions.grid !== false;
    const btUpcoming = ['dim', 'hidden'].includes(bentoOptions.upcoming) ? bentoOptions.upcoming : 'outline';
    const btSplitSyl = bentoOptions.unit === 'syllable';
    const padX = isSq ? 64 : 68;
    const padY = isSq ? 58 : 74;
    const innerW = W - padX * 2;

    // Minimal frameless top track HUD
    const covSz = isSq ? 74 : 84;
    ctx.save();
    roundRectPath(ctx, padX, padY, covSz, covSz, 14);
    ctx.clip();
    if (coverImg) {
      const s = Math.max(covSz / coverImg.width, covSz / coverImg.height);
      const dw = coverImg.width * s;
      const dh = coverImg.height * s;
      ctx.drawImage(coverImg, padX + (covSz - dw) / 2, padY + (covSz - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = th.border;
      ctx.fillRect(padX, padY, covSz, covSz);
    }
    ctx.restore();

    const metaX = padX + covSz + 22;
    const metaMaxW = W - padX - metaX;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = th.muted;
    ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('BENTO TYPE', metaX, padY + 4);
    ctx.fillStyle = th.text;
    ctx.font = `800 ${isSq ? 30 : 34}px "Syne", "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(wrapCanvasText(ctx, String(track?.t || 'Tanpa Judul'), metaMaxW)[0] || '', metaX, padY + 28);
    ctx.fillStyle = th.muted;
    ctx.font = `600 ${isSq ? 21 : 23}px "Space Grotesk", "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(wrapCanvasText(ctx, String(track?.a || 'NeyhraMusic'), metaMaxW)[0] || '', metaX, padY + (isSq ? 64 : 70));

    // Subtle Swiss drafting-table dot grid in background
    if (btShowGrid) {
      ctx.save();
      ctx.fillStyle = th.text;
      ctx.globalAlpha = isLight ? 0.06 : 0.045;
      const step = 48;
      for (let gx = padX; gx <= W - padX; gx += step) {
        for (let gy = padY + covSz + 36; gy <= H - padY - 84; gy += step) {
          ctx.fillRect(gx - 1, gy - 1, 2, 2);
        }
      }
      ctx.restore();
    }

    // Center Stage: Pure Frameless 2D Modular Bento Typography
    const stageTop = padY + covSz + (isSq ? 64 : 84);
    const stageBottom = H - padY - (isSq ? 104 : 122);
    const stageH = Math.max(240, stageBottom - stageTop);

    const chosen = (Array.isArray(lines) ? lines : [])
      .map((l) => (l && typeof l === 'object' ? String(l.text || '').trim() : String(l || '').trim()))
      .filter(Boolean);
    const firstWords = String(chosen[0] || 'NEYHRA MUSIC').split(/\s+/).filter(Boolean);
    const previewWords = firstWords.length >= 3
      ? firstWords
      : chosen.join(' ').split(/\s+/).filter(Boolean).slice(0, 8);
    const firstObj = Array.isArray(lines) && lines[0] && typeof lines[0] === 'object' ? lines[0] : null;
    const wordObjs = (firstObj && Array.isArray(firstObj.words) && firstObj.words.length >= 1)
      ? firstObj.words
      : previewWords.map((w, idx) => ({ text: w, startSec: idx, endSec: idx + 1 }));
    const titleSeed = String(track?.t || '').split('').reduce((a, ch) => a + ch.charCodeAt(0), 3);
    const btGap = btResolveGap(btDensity, true);
    const built = buildBentoTypeLayout(ctx, wordObjs, padX + 18, stageTop + 10, innerW - 36, stageH - 20, {
      gap: btGap,
      minSz: 24,
      maxSz: Math.round(stageH * 0.72),
      variantSeed: titleSeed,
      orientation: btOrient,
      allowVertical: btOrient !== 'horizontal',
      hasTiming: false,
      refText: (firstObj && Array.isArray(firstObj.words) && firstObj.words.length >= 1) ? String(firstObj.text || '') : '',
      splitSyllables: btSplitSyl
    });
    if (btShowGrid && built.bounds) {
      const chPad = Math.max(18, btGap + 10);
      btDrawDividers(ctx, built.dividers, th.text, 1.2, isLight ? 0.12 : 0.095);
      drawSwissCrosshairs(ctx, built.bounds.x - chPad, built.bounds.y - chPad, built.bounds.w + chPad * 2, built.bounds.h + chPad * 2, th.text, 10, isLight ? 0.26 : 0.24);
    }
    const placed = built.words;
    const heroIdx = Math.min(placed.length - 1, Math.max(0, Math.floor(placed.length * 0.5)));

    for (let i = 0; i < placed.length; i++) {
      const wd = placed[i];
      const isHero = i === heroIdx;
      const isPast = i < heroIdx;
      ctx.save();
      ctx.translate(wd.cx, wd.cy);
      if (wd.rot) ctx.rotate(wd.rot);
      ctx.font = `400 ${wd.fontSize}px ${BT_FONT_STACK}`;

      if (isHero) {
        ctx.fillStyle = th.accent;
        ctx.globalAlpha = 1;
        if (!isLight) {
          ctx.shadowColor = hexToRgba(th.accent, 0.42);
          ctx.shadowBlur = 28;
        }
        btDrawWordText(ctx, wd, 'fill');
        if (btShowUnderline) {
          ctx.shadowBlur = 0;
          const uH = Math.max(3, Math.min(6, btGap * 0.44));
          const uY = wd.drawH * 0.5 + Math.max(1.5, (btGap - uH) * 0.48);
          ctx.fillStyle = th.accent;
          roundRectPath(ctx, -wd.drawW * 0.5, uY, wd.drawW, uH, uH * 0.5);
          ctx.fill();
        }
      } else if (isPast) {
        ctx.fillStyle = th.text;
        ctx.globalAlpha = 0.86;
        btDrawWordText(ctx, wd, 'fill');
      } else if (btUpcoming !== 'hidden') {
        if (btUpcoming === 'dim') {
          ctx.fillStyle = th.text;
          ctx.globalAlpha = isLight ? 0.20 : 0.18;
          btDrawWordText(ctx, wd, 'fill');
        } else {
          ctx.strokeStyle = th.text;
          ctx.lineWidth = Math.max(1.6, wd.fontSize * 0.020);
          ctx.globalAlpha = isLight ? 0.28 : 0.24;
          btDrawWordText(ctx, wd, 'stroke');
        }
      }
      ctx.restore();
    }

    // Minimal frameless footer
    const footY = H - padY - 22;
    let bx = padX;
    if (brandIcon) {
      const iSz = 34;
      ctx.save();
      roundRectPath(ctx, bx, footY - iSz / 2, iSz, iSz, 8);
      ctx.clip();
      ctx.drawImage(brandIcon, bx, footY - iSz / 2, iSz, iSz);
      ctx.restore();
      bx += iSz + 12;
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.text;
    ctx.font = '800 22px "Syne", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('NeyhraMusic', bx, footY);
    ctx.textAlign = 'right';
    ctx.fillStyle = th.muted;
    ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('music.neyhraplayground.my.id', W - padX, footY);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  function drawMiniVinylDisc(ctx, cx, cy, r, angleRad, accentColor, isLight) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = isLight ? '#1e1d1b' : '#0b0b0e';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (const frac of [0.82, 0.66, 0.50]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 0.94, -0.55, 0.12);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.30, 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2);
    ctx.fillStyle = '#09090b';
    ctx.fill();
    ctx.restore();
  }


  const KR_FONT_STACK = '"Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';

  function buildKineticRowLayout(ctx, rawWords, maxW, maxH, isSq = false, {
    sizeScale = 1.0,
    weight = '700',
    italic = false,
    isBg = false,
    minFont = 16,
    skipGroup = false,
    refText = '',
    splitSyllables = false
  } = {}) {
    ctx.save();
    ctx.font = `${italic ? 'italic ' : ''}${weight} 48px ${KR_FONT_STACK}`;
    const clean = skipGroup
      ? (rawWords || []).map((w, i) => ({
          text: String(w?.text ?? '').trim(),
          startSec: Number.isFinite(w?.startSec) ? w.startSec : 0,
          endSec: Number.isFinite(w?.endSec) ? w.endSec : 0,
          syllables: w?.syllables || null,
          isParen: Boolean(w?.isParen),
          index: i
        })).filter((w) => w.text)
      : groupSyllableWords(rawWords, { uppercase: false, ctx, refText });
    ctx.restore();
    const defFontStr = `${italic ? 'italic ' : ''}${weight} ${isBg ? 22 : 44}px ${KR_FONT_STACK}`;
    if (!clean.length) {
      return { fontSize: isBg ? 22 : 44, fontStr: defFontStr, lineH: isBg ? 30 : 58, gap: isBg ? 7 : 13, rows: [], words: [], widest: 0, totalH: 0, bgText: '', isBg };
    }
    const totalChars = clean.reduce((s, w) => s + w.text.length, 0) + Math.max(0, clean.length - 1);
    const scaleRef = maxW / 580;
    let baseSz = totalChars <= 16 ? 56 : totalChars <= 26 ? 48 : totalChars <= 40 ? 42 : totalChars <= 56 ? 36 : 31;
    if (isSq) baseSz *= 0.94;
    if (isBg) baseSz = Math.min(44, baseSz);
    let fontSize = Math.max(minFont, Math.round(baseSz * scaleRef * sizeScale));
    const fontPrefix = `${italic ? 'italic ' : ''}${weight}`;

    const wrapAt = (sz) => {
      const fontStr = `${fontPrefix} ${sz}px ${KR_FONT_STACK}`;
      const parenSz = Math.max(12, Math.round(sz * 0.78));
      const parenFontStr = `italic 500 ${parenSz}px ${KR_FONT_STACK}`;
      const gap = Math.max(isBg ? 4 : 6, Math.round(sz * 0.28));
      const lineH = Math.round(sz * (isBg ? 1.36 : 1.32));
      ctx.save();
      const measured = clean.map((w) => {
        const useParenStyle = Boolean(w.isParen && !isBg);
        const fStr = useParenStyle ? parenFontStr : fontStr;
        const fSz = useParenStyle ? parenSz : sz;
        ctx.font = fStr;
        return {
          ...w,
          fontStr: fStr,
          fontSize: fSz,
          w: Math.max(6, ctx.measureText(w.text).width)
        };
      });
      ctx.restore();
      // Greedy wrap then soften target width slightly so lines balance evenly without orphan last words
      const totalSingle = measured.reduce((s, w) => s + w.w, 0) + gap * Math.max(0, measured.length - 1);
      const estLines = Math.max(1, Math.ceil(totalSingle / maxW));
      const targetW = estLines > 1 ? Math.min(maxW, (totalSingle / estLines) * 1.18) : maxW;
      const rows = [];
      let cur = [];
      let curW = 0;
      for (let i = 0; i < measured.length; i++) {
        const tok = measured[i];
        const addW = cur.length ? (gap + tok.w) : tok.w;
        if (cur.length && (curW + addW > targetW) && (curW + addW > maxW || rows.length < estLines - 1)) {
          rows.push(cur);
          cur = [tok];
          curW = tok.w;
        } else if (cur.length && curW + addW > maxW) {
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
      return { fontSize: sz, fontStr, gap, lineH, rows, words: measured, widest, totalH: rows.length * lineH, isBg };
    };

    let res = wrapAt(fontSize);
    for (let tries = 0; tries < 6; tries++) {
      if (res.totalH <= maxH && res.widest <= maxW * 1.02) break;
      const ratio = Math.min(maxH / Math.max(1, res.totalH), (maxW * 0.98) / Math.max(1, res.widest), 0.90);
      const nextSz = Math.max(minFont, Math.floor(fontSize * ratio));
      if (nextSz >= fontSize) break;
      fontSize = nextSz;
      res = wrapAt(fontSize);
    }
    res.rows.forEach((r, ri) => {
      r.forEach((t, ci) => {
        t.rowIdx = ri;
        t.colIdx = ci;
      });
    });
    const outLay = { ...res, bgText: '', bgLayout: null };
    return splitSyllables ? expandKineticLayoutToSyllables(ctx, outLay) : outLay;
  }

  function drawKineticRowStaticCanvas(ctx, { W, H, isSq, th, isLight, coverImg, brandIcon, track, lines, kineticOptions = {} }) {
    const krSizeScale = kineticOptions.size === 'sm' ? 0.86 : (kineticOptions.size === 'lg' ? 1.16 : 1.0);
    const krShowBgVocal = kineticOptions.bgVocal !== false;
    const krShowWave = kineticOptions.waveform !== false;
    const krShowUnderline = kineticOptions.underline !== false;
    const krShowBgTex = kineticOptions.bgTex !== false;
    const krSplitSyl = kineticOptions.unit === 'syllable';
    const padX = isSq ? 66 : 72;
    const padY = isSq ? 60 : 76;
    const innerW = W - padX * 2;

    // Subtle world-space background dot pattern
    if (krShowBgTex) {
      ctx.save();
      ctx.fillStyle = th.text;
      ctx.globalAlpha = isLight ? 0.055 : 0.04;
      const step = 52;
      for (let gx = padX; gx <= W - padX; gx += step) {
        for (let gy = padY + 120; gy <= H - padY - 120; gy += step) {
          ctx.fillRect(gx - 1, gy - 1, 2, 2);
        }
      }
      ctx.restore();

      // Subtle dark scanline texture
      if (!isLight) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.02)';
        for (let sy = 0; sy < H; sy += 6) ctx.fillRect(0, sy, W, 1);
        ctx.restore();
      }
    }

    // Layered editorial cover tile + track meta
    const covSz = isSq ? 72 : 82;
    ctx.save();
    ctx.shadowColor = isLight ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    roundRectPath(ctx, padX, padY, covSz, covSz, 16);
    ctx.fillStyle = th.bg2;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, padX, padY, covSz, covSz, 16);
    ctx.clip();
    if (coverImg) {
      const s = Math.max(covSz / coverImg.width, covSz / coverImg.height);
      const dw = coverImg.width * s;
      const dh = coverImg.height * s;
      ctx.drawImage(coverImg, padX + (covSz - dw) / 2, padY + (covSz - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = th.border;
      ctx.fillRect(padX, padY, covSz, covSz);
    }
    ctx.restore();

    const metaX = padX + covSz + 22;
    const metaMaxW = W - padX - metaX;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = th.muted;
    ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText('KINETIC ROW', metaX, padY + 6);
    ctx.fillStyle = th.text;
    ctx.font = `700 ${isSq ? 29 : 33}px ${KR_FONT_STACK}`;
    ctx.fillText(wrapCanvasText(ctx, String(track?.t || 'Tanpa Judul'), metaMaxW)[0] || '', metaX, padY + 29);
    ctx.fillStyle = th.muted;
    ctx.font = `500 ${isSq ? 20 : 22}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(wrapCanvasText(ctx, String(track?.a || 'NeyhraMusic'), metaMaxW)[0] || '', metaX, padY + (isSq ? 62 : 68));

    // Centered lyric rows preview
    const firstObj = Array.isArray(lines) && lines[0] && typeof lines[0] === 'object' ? lines[0] : null;
    const chosen = (lines || [])
      .map((l) => (l && typeof l === 'object' ? String(l.text || '').trim() : String(l || '').trim()))
      .filter(Boolean);
    const rawMain = (firstObj && Array.isArray(firstObj.words) && firstObj.words.length >= 1)
      ? firstObj.words
      : String(chosen[0] || 'Neyhra Music Kinetic Row').split(/\s+/).filter(Boolean).map((t, i) => ({ text: t, startSec: i, endSec: i + 1 }));
    ctx.save();
    ctx.font = `700 48px ${KR_FONT_STACK}`;
    const krRefText = (firstObj && Array.isArray(firstObj.words) && firstObj.words.length >= 1) ? String(firstObj.text || '') : '';
    const groupedMain = groupSyllableWords(rawMain, { uppercase: false, ctx, refText: krRefText });
    ctx.restore();
    const explicitBgText = firstObj && firstObj.bgText ? String(firstObj.bgText).trim() : '';
    const splitMain = tagAndSplitParenWords(groupedMain, !explicitBgText);
    const stageTop = padY + covSz + 70;
    const stageBot = H - padY - (krShowWave ? 170 : 112);
    const stageAvailH = Math.max(200, stageBot - stageTop);
    const hasBgPreview = krShowBgVocal && Boolean(explicitBgText || splitMain.inlineBg.length);
    const lay = buildKineticRowLayout(ctx, splitMain.main, innerW - 40, hasBgPreview ? Math.round(stageAvailH * 0.72) : stageAvailH, isSq, {
      sizeScale: krSizeScale,
      skipGroup: true,
      splitSyllables: krSplitSyl
    });
    let bgLay = null;
    if (hasBgPreview) {
      const rawBg = explicitBgText
        ? ((firstObj && Array.isArray(firstObj.bgWords) && firstObj.bgWords.length >= 1)
            ? groupSyllableWords(firstObj.bgWords, { uppercase: false, ctx, refText: explicitBgText })
            : explicitBgText.split(/\s+/).filter(Boolean).map((t, i) => ({ text: t, startSec: i, endSec: i + 1 })))
        : splitMain.inlineBg;
      const wrappedBg = wrapTokensInParens(rawBg);
      bgLay = buildKineticRowLayout(ctx, wrappedBg, innerW - 96, Math.max(70, Math.round(stageAvailH * 0.26)), isSq, {
        sizeScale: krSizeScale * 0.56,
        weight: '500',
        italic: true,
        isBg: true,
        minFont: 18,
        skipGroup: true,
        splitSyllables: krSplitSyl
      });
    }
    const bgGapY = bgLay && bgLay.rows.length ? Math.round(lay.fontSize * 0.42) : 0;
    const combinedH = lay.totalH + (bgLay && bgLay.rows.length ? bgGapY + bgLay.totalH : 0);
    const heroIdx = Math.min(lay.words.length - 1, Math.max(0, Math.floor(lay.words.length * 0.5)));

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const startY = stageTop + (stageBot - stageTop - combinedH) * 0.5 + lay.lineH * 0.5;
    lay.rows.forEach((row, ri) => {
      const rowW = row.reduce((s, t, ci) => s + t.w + (ci > 0 && !t.joinPrev ? lay.gap : 0), 0);
      let cx = (W - rowW) * 0.5;
      const cy = startY + ri * lay.lineH;
      row.forEach((tok, ci) => {
        if (ci > 0 && !tok.joinPrev) cx += lay.gap;
        const isHero = tok.index === heroIdx;
        const isPast = tok.index < heroIdx;
        const isP = Boolean(tok.isParen);
        ctx.save();
        ctx.font = tok.fontStr || lay.fontStr;
        const ty = isP ? lay.fontSize * 0.04 : 0;
        if (isHero) {
          ctx.fillStyle = th.accent;
          ctx.globalAlpha = isP ? 0.85 : 1;
          ctx.fillText(tok.text, cx, cy + ty);
          if (krShowUnderline && !isP) {
            ctx.globalAlpha = 0.85;
            roundRectPath(ctx, cx, cy + lay.fontSize * 0.54, tok.w, 5, 2.5);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = th.text;
          ctx.globalAlpha = isP ? (isPast ? 0.56 : 0.24) : (isPast ? 0.78 : 0.30);
          ctx.fillText(tok.text, cx, cy + ty);
        }
        ctx.restore();
        cx += tok.w;
      });
    });
    if (bgLay && bgLay.rows.length) {
      const bgStartY = startY - lay.lineH * 0.5 + lay.totalH + bgGapY + bgLay.lineH * 0.5;
      ctx.font = bgLay.fontStr;
      bgLay.rows.forEach((row, ri) => {
        const rowW = row.reduce((s, t, ci) => s + t.w + (ci > 0 && !t.joinPrev ? bgLay.gap : 0), 0);
        let cx = (W - rowW) * 0.5;
        const cy = bgStartY + ri * bgLay.lineH;
        row.forEach((tok, ci) => {
          if (ci > 0 && !tok.joinPrev) cx += bgLay.gap;
          ctx.fillStyle = th.muted;
          ctx.globalAlpha = 0.74;
          ctx.fillText(tok.text, cx, cy);
          cx += tok.w;
        });
      });
    }
    ctx.restore();

    // Static audio wave silhouette
    if (krShowWave) {
      const waveW = Math.min(480, innerW * 0.56);
      const waveY = H - padY - 102;
      const waveX = (W - waveW) * 0.5;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 44; i++) {
        const t = i / 44;
        const env = Math.sin(t * Math.PI);
        const val = Math.sin(i * 1.45) * 0.62 + Math.cos(i * 2.7) * 0.38;
        const px = waveX + t * waveW;
        const py = waveY + val * env * 22;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = th.accent;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // Clean bottom brand footer
    const footY = H - padY - 22;
    ctx.fillStyle = th.border;
    roundRectPath(ctx, padX, footY - 34, innerW, 3, 1.5);
    ctx.fill();
    ctx.fillStyle = th.accent;
    roundRectPath(ctx, padX, footY - 34, innerW * 0.42, 3, 1.5);
    ctx.fill();
    let bx = padX;
    if (brandIcon) {
      ctx.save();
      roundRectPath(ctx, bx, footY - 15, 30, 30, 8);
      ctx.clip();
      ctx.drawImage(brandIcon, bx, footY - 15, 30, 30);
      ctx.restore();
      bx += 42;
    }
    ctx.fillStyle = th.text;
    ctx.font = `700 20px ${KR_FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('NeyhraMusic', bx, footY);
  }

  let cachedBrandIcon = undefined;
  function loadBrandIcon() {
    if (cachedBrandIcon !== undefined) return Promise.resolve(cachedBrandIcon);
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => { cachedBrandIcon = null; resolve(null); }, 2500);
      img.onload = () => { clearTimeout(timer); cachedBrandIcon = img; resolve(img); };
      img.onerror = () => { clearTimeout(timer); cachedBrandIcon = null; resolve(null); };
      img.src = '/assets/logo.png';
    });
  }

  function fmtClipTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function loadCoverImage(url) {
    return new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(null), 3500);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); resolve(null); };
      img.src = url;
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').trim().split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  async function renderLyricCardCanvas(canvas, { track, lines, themeId = 'obsidian', styleId = 'glass', aspectRatio = '4:5', bentoOptions = {}, kineticOptions = {}, sceneOptions = {} }) {
    await ensureCardFonts();
    const isSq = aspectRatio === '1:1';
    const W = 1080;
    const H = isSq ? 1080 : 1350;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const th = CARD_THEMES.find((x) => x.id === themeId) || CARD_THEMES[0];
    const st = getStyleSpec(styleId);
    const isLight = th.id === 'paper';

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, th.bg1);
    grad.addColorStop(1, th.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const [coverImg, brandIcon] = await Promise.all([
      loadCoverImage(track?.img || ''),
      loadBrandIcon()
    ]);

    if (th.useBlur && coverImg) {
      ctx.save();
      ctx.filter = 'blur(68px) saturate(1.4) brightness(0.52)';
      const scale = Math.max(W / coverImg.width, H / coverImg.height) * 1.18;
      const dw = coverImg.width * scale;
      const dh = coverImg.height * scale;
      ctx.drawImage(coverImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
      const shade = ctx.createLinearGradient(0, 0, 0, H);
      shade.addColorStop(0, 'rgba(8,8,10,0.34)');
      shade.addColorStop(0.55, 'rgba(8,8,10,0.50)');
      shade.addColorStop(1, 'rgba(8,8,10,0.78)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, H);
    } else {
      const orb1 = ctx.createRadialGradient(W * 0.22, H * 0.18, 20, W * 0.22, H * 0.18, 560);
      orb1.addColorStop(0, hexToRgba(th.accent, isLight ? 0.06 : 0.12));
      orb1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, W, H);

      const orb2 = ctx.createRadialGradient(W * 0.82, H * 0.84, 20, W * 0.82, H * 0.84, 520);
      orb2.addColorStop(0, hexToRgba(th.accent, isLight ? 0.04 : 0.08));
      orb2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, W, H);
    }

    const mgSeq = ++mographStaticSeq;
    if (mographBridge?.hasScene?.(styleId)) {
      await mographBridge.loadScene?.(styleId);
      if (mgSeq !== mographStaticSeq) return;
      await mographBridge.renderStatic(styleId, ctx, { W, H, isSq, th, isLight, coverImg, brandIcon, track, lines, options: sceneOptions });
      return;
    }
    if (st.isBentoType) {
      drawBentoTypeStaticCanvas(ctx, { W, H, isSq, th, isLight, coverImg, brandIcon, track, lines, bentoOptions });
      return;
    }
    if (st.isKineticRow) {
      drawKineticRowStaticCanvas(ctx, { W, H, isSq, th, isLight, coverImg, brandIcon, track, lines, kineticOptions });
      return;
    }
    if (st.isBento) {
      drawBentoStaticCanvas(ctx, { W, H, isSq, th, isLight, coverImg, brandIcon, track, lines });
      return;
    }

    const isFrameless = Boolean(st.frameless);
    const padX = isFrameless ? (isSq ? 64 : 68) : (isSq ? 66 : 74);
    const padY = isFrameless ? (isSq ? 64 : 76) : (isSq ? 66 : 112);
    const cardX = padX;
    const cardY = padY;
    const cardW = W - padX * 2;
    const cardH = H - padY * 2;
    const cardRad = Math.round(st.cardRadius * 1.25);

    if (!isFrameless) {
      ctx.save();
      ctx.shadowColor = isLight ? 'rgba(22,21,19,0.12)' : 'rgba(0,0,0,0.48)';
      ctx.shadowBlur = 54;
      ctx.shadowOffsetY = 24;
      roundRectPath(ctx, cardX, cardY, cardW, cardH, cardRad);
      ctx.fillStyle = th.card;
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, cardX, cardY, cardW, cardH, cardRad);
      ctx.lineWidth = 2;
      ctx.strokeStyle = th.border;
      ctx.stroke();

      if (st.id === 'glass') {
        const rimGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
        rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
        rimGrad.addColorStop(0.5, isLight ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.28)');
        rimGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rimGrad;
        ctx.fillRect(cardX + 44, cardY + 1, cardW - 88, 2);
      }
      ctx.restore();
    } else if (st.id === 'poster') {
      // Swiss Brutalist Poster: crisp top & bottom hairline rules, no outer card frame
      ctx.save();
      ctx.fillStyle = th.accent;
      ctx.fillRect(cardX, cardY, cardW, 4);
      ctx.fillStyle = th.border;
      ctx.fillRect(cardX, cardY + cardH - 2, cardW, 2);
      ctx.restore();
    }

    const innerPad = isFrameless ? 0 : (isSq ? 58 : 68);
    const headX = cardX + innerPad;
    const headY = cardY + (isFrameless ? (st.id === 'poster' ? 32 : 12) : (isSq ? 54 : 68));
    const artSz = isFrameless ? (isSq ? 96 : 108) : (isSq ? 108 : 124);

    ctx.save();
    ctx.shadowColor = isLight ? 'rgba(22,21,19,0.18)' : 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    roundRectPath(ctx, headX, headY, artSz, artSz, Math.round(st.covRadius * 1.4));
    ctx.fillStyle = th.border;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, headX, headY, artSz, artSz, Math.round(st.covRadius * 1.4));
    ctx.clip();
    if (coverImg) {
      const s = Math.max(artSz / coverImg.width, artSz / coverImg.height);
      const dw = coverImg.width * s;
      const dh = coverImg.height * s;
      ctx.drawImage(coverImg, headX + (artSz - dw) / 2, headY + (artSz - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = th.border;
      ctx.fillRect(headX, headY, artSz, artSz);
      ctx.fillStyle = th.muted;
      ctx.font = '700 42px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♪', headX + artSz / 2, headY + artSz / 2);
    }
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, headX, headY, artSz, artSz, Math.round(st.covRadius * 1.4));
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isLight ? 'rgba(22,21,19,0.14)' : 'rgba(255,255,255,0.22)';
    ctx.stroke();
    ctx.restore();

    const metaX = headX + artSz + 30;
    const metaMaxW = cardX + cardW - innerPad - metaX;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    if (st.id === 'poster') {
      ctx.fillStyle = th.accent;
      ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText('01 // SWISS EDITION', metaX, headY + 2);
    }
    ctx.fillStyle = th.text;
    ctx.font = st.titleFont(isSq ? 34 : 38);
    const titleStr = String(track?.t || 'Tanpa Judul');
    const titleLines = wrapCanvasText(ctx, titleStr, metaMaxW).slice(0, 2);
    const titleStartY = headY + (st.id === 'poster' ? 28 : 10);
    titleLines.forEach((ln, idx) => {
      ctx.fillText(ln, metaX, titleStartY + idx * (isSq ? 40 : 45));
    });

    ctx.fillStyle = th.muted;
    ctx.font = st.metaFont(isSq ? 25 : 28);
    const artistY = titleStartY + titleLines.length * (isSq ? 40 : 45) + 6;
    ctx.fillText(String(track?.a || 'NeyhraMusic').slice(0, 42), metaX, artistY);

    const divY = headY + artSz + (isSq ? 34 : 44);
    if (st.id !== 'minimal') {
      const divGrad = ctx.createLinearGradient(headX, divY, cardX + cardW - innerPad, divY);
      divGrad.addColorStop(0, st.id === 'poster' ? th.accent : th.border);
      divGrad.addColorStop(0.75, th.border);
      divGrad.addColorStop(1, st.id === 'poster' ? th.border : 'rgba(255,255,255,0)');
      ctx.fillStyle = divGrad;
      ctx.fillRect(headX, divY, cardW - innerPad * 2, st.id === 'poster' ? 2 : 1.5);
    }

    // Fixed quotation mark: cleanly tucked into TOP-RIGHT of lyric stage (never collides with lyrics!)
    if (st.showQuote) {
      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = hexToRgba(th.text, isLight ? 0.08 : 0.09);
      ctx.font = '700 132px "Playfair Display", Georgia, serif';
      ctx.fillText('“', cardX + cardW - innerPad + 6, divY + 10);
      ctx.restore();
    }

    const chosen = (Array.isArray(lines) ? lines : [])
      .map((l) => {
        if (l && typeof l === 'object') {
          const text = String(l.text || '').trim();
          const bgText = String(l.bgText || '').trim();
          return text ? { text, bgText: bgText && bgText !== text ? bgText : '' } : null;
        }
        const text = String(l || '').trim();
        return text ? { text, bgText: '' } : null;
      })
      .filter(Boolean)
      .slice(0, 5);
    const bodyMaxW = cardW - innerPad * 2;
    const bodyTop = divY + (isSq ? 34 : 44);
    const bodyBottom = cardY + cardH - (isSq ? 102 : 120);
    const availH = Math.max(160, bodyBottom - bodyTop);

    const baseSz = chosen.length <= 2 ? (isSq ? 52 : 58) : chosen.length <= 3 ? (isSq ? 45 : 50) : (isSq ? 38 : 43);
    let fontSize = Math.round(baseSz * st.fontScale);
    let lineH = Math.round(fontSize * 1.34);
    let bgFontSize = Math.max(18, Math.round(fontSize * 0.66));
    let bgLineH = Math.round(bgFontSize * 1.32);
    let bgTopGap = Math.round(fontSize * 0.14);
    let blockGap = Math.round(fontSize * 0.42);
    let wrappedBlocks = [];
    let totalH = 0;

    // Auto-shrink font smoothly until EVERY selected line + background vocal fits cleanly without clipping
    for (let attempt = 0; attempt < 8; attempt++) {
      lineH = Math.round(fontSize * 1.34);
      bgFontSize = Math.max(16, Math.round(fontSize * 0.66));
      bgLineH = Math.round(bgFontSize * 1.32);
      bgTopGap = Math.round(fontSize * 0.14);
      blockGap = Math.round(fontSize * 0.40);
      wrappedBlocks = chosen.map((item) => {
        ctx.font = st.lyricFont(fontSize);
        const mainLines = wrapCanvasText(ctx, item.text, bodyMaxW);
        let bgLines = [];
        if (item.bgText) {
          ctx.font = st.metaFont(bgFontSize);
          bgLines = wrapCanvasText(ctx, item.bgText, bodyMaxW);
        }
        return { mainLines, bgLines };
      });
      totalH = wrappedBlocks.reduce((acc, b, idx) => {
        const mh = b.mainLines.length * lineH;
        const bh = b.bgLines.length ? (bgTopGap + b.bgLines.length * bgLineH) : 0;
        return acc + mh + bh + (idx < wrappedBlocks.length - 1 ? blockGap : 0);
      }, 0);
      if (totalH <= availH || fontSize <= 24) break;
      fontSize = Math.max(24, Math.floor(fontSize * 0.90));
    }

    ctx.textAlign = st.align === 'center' ? 'center' : 'left';
    ctx.textBaseline = 'top';
    let curY = Math.max(bodyTop, bodyTop + (availH - totalH) / 2);
    const drawX = st.align === 'center' ? (cardX + cardW / 2) : headX;

    for (const block of wrappedBlocks) {
      ctx.font = st.lyricFont(fontSize);
      ctx.fillStyle = th.text;
      for (const ln of block.mainLines) {
        if (curY + lineH > bodyBottom + 12) break;
        ctx.fillText(ln, drawX, curY);
        curY += lineH;
      }
      if (block.bgLines.length) {
        curY += bgTopGap;
        ctx.font = st.metaFont(bgFontSize);
        ctx.fillStyle = th.muted;
        for (const bln of block.bgLines) {
          if (curY + bgLineH > bodyBottom + 12) break;
          ctx.fillText(bln, drawX, curY);
          curY += bgLineH;
        }
      }
      curY += blockGap;
    }

    ctx.textAlign = 'left';
    const footCenterY = cardY + cardH - (isSq ? 52 : 62);
    const icoSz = 36;
    let brandTextX = headX;
    if (brandIcon) {
      ctx.save();
      roundRectPath(ctx, headX, footCenterY - icoSz / 2, icoSz, icoSz, 9);
      ctx.clip();
      ctx.drawImage(brandIcon, headX, footCenterY - icoSz / 2, icoSz, icoSz);
      ctx.restore();
      ctx.save();
      roundRectPath(ctx, headX, footCenterY - icoSz / 2, icoSz, icoSz, 9);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = th.border;
      ctx.stroke();
      ctx.restore();
      brandTextX = headX + icoSz + 14;
    }
    ctx.textBaseline = 'middle';
    ctx.fillStyle = th.text;
    ctx.font = st.titleFont(24);
    ctx.fillText('NeyhraMusic', brandTextX, footCenterY);

    ctx.textAlign = 'right';
    ctx.fillStyle = th.muted;
    ctx.font = st.metaFont(20);
    ctx.fillText('music.neyhraplayground.my.id', cardX + cardW - innerPad, footCenterY);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  /* ==================== 2.5 WEBGPU/WEBGL (OPENGL ES) GPU BLUR ENGINE ==================== */
  function createGpuBlurCanvas(sourceCanvasOrImg, outW, outH, radiusPx, { saturate = 1.0, brightness = 1.0 } = {}) {
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;

    // Try WebGL (OpenGL ES 2.0) hardware-accelerated 2-pass separable Gaussian blur
    try {
      const glCanvas = document.createElement('canvas');
      glCanvas.width = outW;
      glCanvas.height = outH;
      const gl = glCanvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true })
        || glCanvas.getContext('experimental-webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
      if (gl) {
        const vsSrc = `
          attribute vec2 a_pos;
          varying vec2 v_uv;
          void main() {
            v_uv = a_pos * 0.5 + 0.5;
            gl_Position = vec4(a_pos, 0.0, 1.0);
          }`;
        const fsSrc = `
          precision mediump float;
          uniform sampler2D u_tex;
          uniform vec2 u_dir;
          uniform float u_sat;
          uniform float u_bri;
          uniform float u_flipY;
          varying vec2 v_uv;
          void main() {
            vec2 uv = vec2(v_uv.x, u_flipY > 0.5 ? (1.0 - v_uv.y) : v_uv.y);
            vec4 sum = texture2D(u_tex, uv) * 0.2270270270;
            sum += texture2D(u_tex, uv + u_dir * 1.3846153846) * 0.3162162162;
            sum += texture2D(u_tex, uv - u_dir * 1.3846153846) * 0.3162162162;
            sum += texture2D(u_tex, uv + u_dir * 3.2307692308) * 0.0702702703;
            sum += texture2D(u_tex, uv - u_dir * 3.2307692308) * 0.0702702703;
            vec3 rgb = sum.rgb;
            if (u_sat != 1.0) {
              float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
              rgb = mix(vec3(luma), rgb, u_sat);
            }
            rgb *= u_bri;
            gl_FragColor = vec4(rgb, sum.a);
          }`;

        const compile = (type, src) => {
          const sh = gl.createShader(type);
          gl.shaderSource(sh, src);
          gl.compileShader(sh);
          if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('shader');
          return sh;
        };
        const prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
        gl.useProgram(prog);

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const posLoc = gl.getAttribLocation(prog, 'a_pos');
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        const makeTex = (src) => {
          const tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          if (src) {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
          } else {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, outW, outH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          }
          return tex;
        };

        const srcTex = makeTex(sourceCanvasOrImg);
        const texA = makeTex(null);
        const texB = makeTex(null);
        const fboA = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texA, 0);
        const fboB = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texB, 0);

        const uDir = gl.getUniformLocation(prog, 'u_dir');
        const uSat = gl.getUniformLocation(prog, 'u_sat');
        const uBri = gl.getUniformLocation(prog, 'u_bri');
        const uFlip = gl.getUniformLocation(prog, 'u_flipY');
        gl.viewport(0, 0, outW, outH);

        const passes = radiusPx >= 10 ? 3 : (radiusPx >= 3 ? 2 : 1);
        const stepScale = Math.max(0.6, radiusPx / (passes * 2.4));
        let readTex = srcTex;

        for (let p = 0; p < passes; p++) {
          const r = stepScale * (p + 1);
          // Horizontal pass -> fboA
          gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
          gl.bindTexture(gl.TEXTURE_2D, readTex);
          gl.uniform2f(uDir, r / outW, 0);
          gl.uniform1f(uSat, 1.0);
          gl.uniform1f(uBri, 1.0);
          gl.uniform1f(uFlip, p === 0 ? 1.0 : 0.0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // Vertical pass -> fboB (or screen on last pass)
          const isLast = p === passes - 1;
          gl.bindFramebuffer(gl.FRAMEBUFFER, isLast ? null : fboB);
          gl.bindTexture(gl.TEXTURE_2D, texA);
          gl.uniform2f(uDir, 0, r / outH);
          gl.uniform1f(uSat, isLast ? saturate : 1.0);
          gl.uniform1f(uBri, isLast ? brightness : 1.0);
          gl.uniform1f(uFlip, 0.0);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          readTex = texB;
        }

        const octx = out.getContext('2d');
        octx.drawImage(glCanvas, 0, 0, outW, outH);
        try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
        return out;
      }
    } catch {}

    // Fast Canvas 2D fallback (works even without WebGL)
    const octx = out.getContext('2d');
    try {
      octx.filter = `blur(${radiusPx}px) saturate(${saturate}) brightness(${brightness})`;
    } catch {}
    octx.drawImage(sourceCanvasOrImg, 0, 0, outW, outH);
    return out;
  }

  /* ==================== 3. SYNCED LYRIC VIDEO EXPORTER (720x900 30/60FPS + GPU BLUR + AUDIO) ==================== */
  function pickBestVideoMime() {
    if (typeof MediaRecorder === 'undefined') return null;
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
      { mime: 'video/mp4', ext: 'mp4' },
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
      { mime: 'video/webm', ext: 'webm' }
    ];
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mime)) return c;
      } catch {}
    }
    return { mime: '', ext: 'webm' };
  }

  function raceWithTimeout(promise, ms, onTimeoutVal = null) {
    return new Promise((resolve, reject) => {
      let done = false;
      const t = setTimeout(() => {
        if (!done) { done = true; resolve(onTimeoutVal); }
      }, ms);
      Promise.resolve(promise).then(
        (v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } },
        (e) => { if (!done) { done = true; clearTimeout(t); reject(e); } }
      );
    });
  }

  async function fetchChunkWithTimeout(url, timeoutMs, outerSignal) {
    const ac = new AbortController();
    const onOuterAbort = () => ac.abort();
    if (outerSignal) {
      if (outerSignal.aborted) throw new DOMException('Dibatalkan', 'AbortError');
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const r = await fetch(url, { credentials: 'same-origin', signal: ac.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const part = await r.arrayBuffer();
      return { r, part };
    } catch (err) {
      if (outerSignal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
      if (err?.name === 'AbortError') throw new Error('Koneksi audio terlalu lama.');
      throw err;
    } finally {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
    }
  }

  async function fetchSameOriginAudioBlobUrl(trackId, { signal = null, onProgress = null, skipCache = false } = {}) {
    if (!trackId) throw new Error('Audio lagu tidak ditemukan.');
    const checkAbort = () => {
      if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
    };
    const emit = (pct, label) => {
      if (typeof onProgress === 'function') {
        try { onProgress({ stage: 'audio', pct, label }); } catch {}
      }
    };

    // 1. Check existing browser blob cache (offline or temp) -> 0ms (2.5s safety cap)
    if (!skipCache && window.NM_API?.getCachedAudioBlobUrl) {
      const hit = await raceWithTimeout(
        window.NM_API.getCachedAudioBlobUrl(trackId).catch(() => null),
        2500,
        null
      );
      checkAbort();
      if (hit) return { url: hit, shouldRevoke: false };
    }

    // 2. Try quick preloadTrackAudio (capped at 9s so slow streams never freeze UI for 28s)
    if (!skipCache && window.NM_API?.preloadTrackAudio) {
      emit(2, 'Mengambil audio lagu...');
      const pre = await raceWithTimeout(
        window.NM_API.preloadTrackAudio(trackId, { force: true, timeoutMs: 8500 }).catch(() => null),
        9000,
        null
      );
      checkAbort();
      if (pre) return { url: pre, shouldRevoke: false };
    }

    // 3. Fallback: same-origin 2MB chunked proxy with 12s per-chunk timeout, 1 retry & live progress
    const CHUNK_SIZE = 2 * 1024 * 1024;
    const chunks = [];
    let offset = 0;
    let totalBytes = 0;
    let mime = 'audio/mp4';
    for (let guard = 0; guard < 18; guard++) {
      checkAbort();
      const end = totalBytes > 0 ? Math.min(offset + CHUNK_SIZE - 1, totalBytes - 1) : offset + CHUNK_SIZE - 1;
      const refreshParam = skipCache && offset === 0 ? '&refresh=1' : '';
      const chunkUrl = `/api/music/offline-chunk?id=${encodeURIComponent(trackId)}&start=${offset}&end=${end}${refreshParam}`;
      let fetched = null;
      let lastErr = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        checkAbort();
        try {
          fetched = await fetchChunkWithTimeout(chunkUrl, 12000, signal);
          break;
        } catch (err) {
          if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
          lastErr = err;
          await new Promise((r) => setTimeout(r, 450));
        }
      }
      if (!fetched) {
        throw new Error('Gagal memuat audio lagu. Coba putar lagu dulu lalu ulangi.');
      }
      const { r, part } = fetched;
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      if (ct && !ct.startsWith('text/') && !ct.startsWith('application/json')) {
        mime = ct.split(';')[0].trim();
      }
      const hdrTotal = Number(r.headers.get('x-total-bytes') || 0);
      if (hdrTotal > 0) totalBytes = hdrTotal;
      if (!part || !part.byteLength) break;
      chunks.push(part);
      offset += part.byteLength;
      if (totalBytes > 0) {
        const mbDone = (offset / (1024 * 1024)).toFixed(1);
        const mbTot = (totalBytes / (1024 * 1024)).toFixed(1);
        const p = Math.min(5, Math.max(2, Math.round((offset / totalBytes) * 5)));
        emit(p, `Mengunduh audio (${mbDone}/${mbTot} MB)...`);
      } else {
        emit(3, `Mengunduh audio (${(offset / (1024 * 1024)).toFixed(1)} MB)...`);
      }
      if (totalBytes > 0 && offset >= totalBytes) break;
      if (part.byteLength < CHUNK_SIZE) break;
    }
    if (!chunks.length) throw new Error('Audio lagu kosong atau tidak dapat diunduh.');
    const blob = new Blob(chunks, { type: mime });
    return { url: URL.createObjectURL(blob), shouldRevoke: true };
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#ffffff').replace('#', '').trim();
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const num = parseInt(full, 16);
    if (!Number.isFinite(num)) return `rgba(255,255,255,${alpha})`;
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function buildTimedWords(it, lineIdx, totalLines, clipStart, clipDur, hasTiming) {
    // 1. Real per-word timestamps from provider (wordSynced)
    if (Array.isArray(it.words) && it.words.length >= 1) {
      const cleaned = [];
      for (let i = 0; i < it.words.length; i++) {
        const w = it.words[i];
        const txt = String(w?.text ?? '');
        if (!txt) continue;
        const s = Number(w?.startSec);
        const e = Number(w?.endSec);
        const startSec = Number.isFinite(s) ? s : (Number.isFinite(it.startSec) ? it.startSec : clipStart);
        const endSec = Number.isFinite(e) && e > startSec ? e : startSec + 0.22;
        const tok = { text: txt, startSec, endSec };
        if (typeof w?.part === 'boolean') tok.part = w.part;
        cleaned.push(tok);
      }
      if (cleaned.length) return cleaned;
    }

    // 2. Smart proportional per-word timing fallback (for line-synced or unsynced lyrics)
    let lineStart = clipStart + (lineIdx / Math.max(1, totalLines)) * clipDur;
    let lineEnd = clipStart + ((lineIdx + 1) / Math.max(1, totalLines)) * clipDur;
    if (hasTiming && Number.isFinite(it.startSec)) {
      lineStart = Number(it.startSec);
      const rawEnd = Number.isFinite(it.endSec) && it.endSec > lineStart ? Number(it.endSec) : lineStart + 3.0;
      const rawDur = rawEnd - lineStart;
      // Avoid stretching the last word across long instrumental gaps
      const estTokens = String(it.text || '').trim().split(/\s+/).filter(Boolean).length;
      const cappedDur = Math.min(rawDur, Math.max(1.4, estTokens * 0.52));
      lineEnd = lineStart + Math.max(0.45, Math.min(rawDur, cappedDur));
    }

    const parts = String(it.text || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return [];
    const weights = parts.map((p) => Math.max(1, p.replace(/[^\p{L}\p{N}]/gu, '').length || p.length));
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    const span = Math.max(0.35, lineEnd - lineStart);
    let cursor = lineStart;
    return parts.map((p, idx) => {
      const dur = (weights[idx] / totalW) * span;
      const startSec = cursor;
      const endSec = cursor + Math.max(0.08, dur);
      cursor = endSec;
      return {
        text: idx < parts.length - 1 ? `${p} ` : p,
        startSec,
        endSec
      };
    });
  }

  function wrapTimedWords(ctx, words, maxWidth) {
    // Group non-space tokens with any immediately following space so spaces never wrap onto a new line
    const units = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!w.text) continue;
      if (/^\s+$/.test(w.text)) {
        if (units.length) {
          units[units.length - 1].text += w.text;
        }
        continue;
      }
      units.push({ ...w });
    }

    const rows = [];
    let row = [];
    let curX = 0;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      const trimmed = u.text.replace(/\s+$/, '');
      const fullW = ctx.measureText(u.text).width;
      const trimW = ctx.measureText(trimmed).width;
      if (row.length > 0 && curX + trimW > maxWidth) {
        // Trim trailing space on previous last token in row
        const last = row[row.length - 1];
        last.drawText = last.text.replace(/\s+$/, '');
        last.drawW = ctx.measureText(last.drawText).width;
        rows.push(row);
        row = [];
        curX = 0;
      }
      row.push({
        text: u.text,
        drawText: u.text,
        startSec: u.startSec,
        endSec: u.endSec,
        x: curX,
        w: fullW,
        drawW: trimW || fullW
      });
      curX += fullW;
    }
    if (row.length) {
      const last = row[row.length - 1];
      last.drawText = last.text.replace(/\s+$/, '');
      last.drawW = ctx.measureText(last.drawText).width;
      rows.push(row);
    }
    return rows;
  }

  let muxerLoadPromise = null;
  function ensureMp4Muxer() {
    if (window.Mp4Muxer?.Muxer) return Promise.resolve(window.Mp4Muxer);
    if (muxerLoadPromise) return muxerLoadPromise;
    muxerLoadPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = '/mp4-muxer.min.js';
      s.async = true;
      s.onload = () => resolve(window.Mp4Muxer || null);
      s.onerror = () => { muxerLoadPromise = null; resolve(null); };
      document.head.appendChild(s);
    });
    return muxerLoadPromise;
  }

  // Fast 256-point Radix-2 FFT for offline sample-accurate visualizer (0.04ms/frame)
  const FFT_N = 256;
  const FFT_HANN = new Float32Array(FFT_N);
  const FFT_COS = new Float32Array(FFT_N / 2);
  const FFT_SIN = new Float32Array(FFT_N / 2);
  const FFT_REV = new Uint8Array(FFT_N);
  for (let i = 0; i < FFT_N; i++) {
    FFT_HANN[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_N - 1)));
    let x = i;
    let r = 0;
    for (let b = 0; b < 8; b++) { r = (r << 1) | (x & 1); x >>= 1; }
    FFT_REV[i] = r;
  }
  for (let i = 0; i < FFT_N / 2; i++) {
    const ang = (-2 * Math.PI * i) / FFT_N;
    FFT_COS[i] = Math.cos(ang);
    FFT_SIN[i] = Math.sin(ang);
  }
  const fftRe = new Float32Array(FFT_N);
  const fftIm = new Float32Array(FFT_N);

  function computeOfflineSpectrum(monoPcm, sampleRate, timeSec, outBins) {
    const center = Math.floor(timeSec * sampleRate);
    const start = center - (FFT_N >> 1);
    const len = monoPcm.length;
    for (let i = 0; i < FFT_N; i++) {
      const idx = start + i;
      const sample = (idx >= 0 && idx < len) ? monoPcm[idx] : 0;
      const j = FFT_REV[i];
      fftRe[j] = sample * FFT_HANN[i];
      fftIm[j] = 0;
    }
    for (let size = 2; size <= FFT_N; size <<= 1) {
      const half = size >> 1;
      const step = FFT_N / size;
      for (let i = 0; i < FFT_N; i += size) {
        let tw = 0;
        for (let j = 0; j < half; j++) {
          const wr = FFT_COS[tw];
          const wi = FFT_SIN[tw];
          tw += step;
          const uIdx = i + j;
          const vIdx = uIdx + half;
          const tr = wr * fftRe[vIdx] - wi * fftIm[vIdx];
          const ti = wr * fftIm[vIdx] + wi * fftRe[vIdx];
          fftRe[vIdx] = fftRe[uIdx] - tr;
          fftIm[vIdx] = fftIm[uIdx] - ti;
          fftRe[uIdx] += tr;
          fftIm[uIdx] += ti;
        }
      }
    }
    const minDb = -92;
    const maxDb = -18;
    const invRange = 255 / (maxDb - minDb);
    const halfN = Math.min(outBins.length, FFT_N >> 1);
    for (let k = 0; k < halfN; k++) {
      const mag = Math.hypot(fftRe[k], fftIm[k]) / (FFT_N * 0.5);
      const db = 20 * Math.log10(Math.max(1e-6, mag));
      const byteVal = Math.max(0, Math.min(255, Math.round((db - minDb) * invRange)));
      // Temporal smoothing similar to AnalyserNode.smoothingTimeConstant = 0.72
      outBins[k] = Math.round(outBins[k] * 0.58 + byteVal * 0.42);
    }
  }

  async function probeWebCodecs(W, H, targetFps, sampleRate, numberOfChannels, { accelList = ['prefer-hardware', 'no-preference', 'prefer-software'] } = {}) {
    if (
      typeof VideoEncoder !== 'function' ||
      typeof AudioEncoder !== 'function' ||
      typeof VideoFrame !== 'function' ||
      typeof AudioData !== 'function'
    ) {
      return null;
    }
    const mux = await ensureMp4Muxer();
    if (!mux?.Muxer || !mux?.ArrayBufferTarget) return null;

    const bitrate = targetFps >= 60 ? 4800000 : 3000000;
    // Level 3.1 (avc1.42001f) caps at 108k MB/s, exceeded by 720x900@60 (153.9k MB/s) & 720x720@60 (121.5k MB/s)
    const videoCodecs = targetFps >= 50
      ? ['avc1.4d0028', 'avc1.640028', 'avc1.420020', 'avc1.42001f']
      : ['avc1.4d0028', 'avc1.640028', 'avc1.42001f'];
    let videoConfig = null;
    for (const c of videoCodecs) {
      for (const accel of accelList) {
        const isIOSProbe = /iPhone|iPad|iPod/i.test(navigator.userAgent || '')
          || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const cfg = {
          codec: c,
          width: W,
          height: H,
          bitrate,
          framerate: targetFps,
          latencyMode: isIOSProbe ? 'realtime' : 'quality',
          hardwareAcceleration: accel,
          avc: { format: 'avc' }
        };
        try {
          const sup = await VideoEncoder.isConfigSupported(cfg);
          if (sup?.supported) {
            videoConfig = sup.config || cfg;
            if (!videoConfig.hardwareAcceleration) videoConfig.hardwareAcceleration = accel;
            break;
          }
        } catch {}
      }
      if (videoConfig) break;
    }
    if (!videoConfig) return null;

    const audioCandidates = [
      { codec: 'mp4a.40.2', muxCodec: 'aac', sampleRate, numberOfChannels, bitrate: 128000 },
      ...(sampleRate !== 48000 ? [{ codec: 'mp4a.40.2', muxCodec: 'aac', sampleRate: 48000, numberOfChannels, bitrate: 128000 }] : []),
      ...(sampleRate !== 44100 ? [{ codec: 'mp4a.40.2', muxCodec: 'aac', sampleRate: 44100, numberOfChannels, bitrate: 128000 }] : []),
      { codec: 'opus', muxCodec: 'opus', sampleRate: 48000, numberOfChannels, bitrate: 128000 }
    ];
    let audioConfig = null;
    let audioMuxCodec = 'aac';
    for (const ac of audioCandidates) {
      try {
        const sup = await AudioEncoder.isConfigSupported({
          codec: ac.codec,
          sampleRate: ac.sampleRate,
          numberOfChannels: ac.numberOfChannels,
          bitrate: ac.bitrate
        });
        if (sup?.supported) {
          audioConfig = sup.config || {
            codec: ac.codec,
            sampleRate: ac.sampleRate,
            numberOfChannels: ac.numberOfChannels,
            bitrate: ac.bitrate
          };
          audioMuxCodec = ac.muxCodec;
          break;
        }
      } catch {}
    }
    if (!audioConfig) return null;
    return { mux, videoConfig, audioConfig, audioMuxCodec };
  }

  async function exportLyricVideo({
    track,
    items = [],
    themeId = 'obsidian',
    styleId = 'glass',
    aspectRatio = '4:5',
    lyricAnim = 'wipe',
    lyricBlur = true,
    lyricOffsetMs = 0,
    videoLayout = 'card',
    bentoCamera = 'zoom',
    bentoEasing = 'relay',
    bentoEndZoomOut = true,
    bentoTilt = true,
    bentoSoft = 'soft',
    bentoDensity = 'normal',
    bentoOrientation = 'mixed',
    bentoEcho = true,
    bentoUnderline = true,
    bentoGrid = true,
    bentoUpcoming = 'outline',
    bentoMotionBlur = true,
    bentoUnit = 'word',
    krTransition = 'slide',
    krUnit = 'word',
    krTransSpeed = 'normal',
    krSize = 'md',
    krBgVocal = true,
    krWaveform = true,
    krCamera = true,
    krBlur = true,
    krUnderline = true,
    krBgTex = true,
    sceneOptions = {},
    linesPerView = 3,
    fadeInSec = 1.0,
    fadeOutSec = 1.5,
    showSurrounding = false,
    allItems = null,
    selStartIdx = 0,
    selEndIdx = 0,
    wordSynced = false,
    fps = 60,
    synced = false,
    fallbackStartSec = 0,
    signal = null,
    onProgress = null
  }) {
    await ensureCardFonts();
    const targetFps = Number(fps) >= 50 ? 60 : 30;
    const layoutMode = videoLayout === 'scroll' ? 'scroll' : 'card';
    const perView = Math.max(1, Math.min(5, Math.round(Number(linesPerView) || 3)));
    const isSq = aspectRatio === '1:1';
    const st = getStyleSpec(styleId);
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
      || Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const codec = pickBestVideoMime();
    const hasWebCodecsApi = typeof VideoEncoder === 'function' && typeof AudioEncoder === 'function';
    if (!codec && !hasWebCodecsApi) throw new Error('Browser ini belum mendukung ekspor video.');
    if (!track?.id) throw new Error('Audio lagu tidak tersedia.');
    if (!items.length) throw new Error('Pilih minimal 1 baris lirik.');

    const notify = (info) => {
      if (typeof onProgress === 'function') {
        try { onProgress(info); } catch {}
      }
    };

    notify({ stage: 'audio', pct: 0, label: 'Menyiapkan audio lagu...' });
    const [initAudioBlobInfo, coverImg, brandIcon] = await Promise.all([
      fetchSameOriginAudioBlobUrl(track.id, { signal, onProgress: notify }),
      loadCoverImage(track.img || ''),
      loadBrandIcon()
    ]);
    let audioBlobInfo = initAudioBlobInfo;
    let retriedFreshAudio = false;

    const refreshAudioBlobOnce = async () => {
      if (retriedFreshAudio || audioBlobInfo.shouldRevoke || signal?.aborted) return false;
      retriedFreshAudio = true;
      try { window.NM_API?.evictCachedAudio?.(track.id); } catch {}
      notify({ stage: 'audio', pct: 3, label: 'Memuat ulang audio lagu...' });
      audioBlobInfo = await fetchSameOriginAudioBlobUrl(track.id, { signal, onProgress: notify, skipCache: true });
      return true;
    };

    const loadAudioElementMeta = async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
        const el = new Audio();
        el.src = audioBlobInfo.url;
        el.preload = 'auto';
        el.crossOrigin = 'anonymous';
        try {
          await new Promise((resolve, reject) => {
            const onAbort = () => { clearTimeout(t); reject(new DOMException('Dibatalkan', 'AbortError')); };
            const t = setTimeout(() => {
              signal?.removeEventListener('abort', onAbort);
              reject(new Error('Audio terlalu lama dimuat'));
            }, 12000);
            if (signal) signal.addEventListener('abort', onAbort, { once: true });
            el.addEventListener('loadedmetadata', () => { clearTimeout(t); signal?.removeEventListener('abort', onAbort); resolve(); }, { once: true });
            el.addEventListener('error', () => { clearTimeout(t); signal?.removeEventListener('abort', onAbort); reject(new Error('Gagal membaca metadata audio')); }, { once: true });
            el.load();
          });
          return el;
        } catch (err) {
          try { el.pause(); el.removeAttribute('src'); el.load(); } catch {}
          if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
          if (attempt === 0 && (await refreshAudioBlobOnce())) continue;
          throw err;
        }
      }
      throw new Error('Gagal membaca metadata audio');
    };

    if (signal?.aborted) {
      if (audioBlobInfo.shouldRevoke) URL.revokeObjectURL(audioBlobInfo.url);
      throw new DOMException('Dibatalkan', 'AbortError');
    }

    // Decode audio buffer once for sample-accurate offline WebCodecs encoding (zero dropped frames on low-end phones!)
    let decodedAudioBuf = null;
    let audioDur = Number(track.d) || 180;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (hasWebCodecsApi && Ctx) {
      let decCtx = null;
      try {
        notify({ stage: 'audio', pct: 5, label: 'Memproses audio lagu...' });
        let rawBuf = null;
        try {
          const blobRes = await fetch(audioBlobInfo.url, { signal });
          if (!blobRes.ok) throw new Error('Audio cache tidak valid');
          rawBuf = await blobRes.arrayBuffer();
          if (!rawBuf || rawBuf.byteLength < 1024) throw new Error('Audio terlalu pendek');
        } catch (fetchErr) {
          if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
          if (await refreshAudioBlobOnce()) {
            const retryRes = await fetch(audioBlobInfo.url, { signal });
            if (retryRes.ok) rawBuf = await retryRes.arrayBuffer();
          }
        }
        if (rawBuf && rawBuf.byteLength >= 1024) {
          decCtx = new Ctx();
          decodedAudioBuf = await raceWithTimeout(decCtx.decodeAudioData(rawBuf), 12000, null);
          if (decodedAudioBuf) {
            audioDur = decodedAudioBuf.duration || audioDur;
          }
        }
      } catch (err) {
        if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
        decodedAudioBuf = null;
      } finally {
        try { if (decCtx) await decCtx.close(); } catch {}
      }
    }

    let tempAudio = null;
    if (!decodedAudioBuf) {
      try {
        tempAudio = await loadAudioElementMeta();
      } catch (err) {
        if (audioBlobInfo.shouldRevoke) { try { URL.revokeObjectURL(audioBlobInfo.url); } catch {} }
        throw err;
      }
      audioDur = Number.isFinite(tempAudio.duration) && tempAudio.duration > 0 ? tempAudio.duration : audioDur;
    }

    // Compute smart clip window (6s to 28s)
    let clipStart = Math.max(0, Number(fallbackStartSec) || 0);
    let clipDur = 15;

    const hasTiming = synced && items.some((it) => Number.isFinite(it.startSec) && it.startSec >= 0);
    if (hasTiming) {
      const offsetSec = (Number(lyricOffsetMs) || 0) / 1000;
      const firstItem = items[0];
      const firstWordStart = Array.isArray(firstItem.words) && firstItem.words.length ? Number(firstItem.words[0].startSec) : NaN;
      const firstBgStart = Array.isArray(firstItem.bgWords) && firstItem.bgWords.length ? Number(firstItem.bgWords[0].startSec) : NaN;
      const rawFirst = [firstWordStart, firstBgStart, Number(firstItem.startSec)].filter((v) => Number.isFinite(v) && v >= 0);
      const firstStart = (rawFirst.length ? Math.min(...rawFirst) : 0) - offsetSec;
      const lastItem = items[items.length - 1];
      const lastWordEnd = Array.isArray(lastItem.words) && lastItem.words.length ? Number(lastItem.words[lastItem.words.length - 1].endSec) : NaN;
      const lastBgEnd = Array.isArray(lastItem.bgWords) && lastItem.bgWords.length ? Number(lastItem.bgWords[lastItem.bgWords.length - 1].endSec) : NaN;
      const endCandidates = [
        lastWordEnd,
        lastBgEnd,
        (Number.isFinite(lastItem.endSec) && lastItem.endSec > (Number(lastItem.startSec) || 0)) ? Number(lastItem.endSec) : NaN
      ].filter((v) => Number.isFinite(v) && v > (firstStart + offsetSec));
      const lastEnd = (endCandidates.length ? Math.max(...endCandidates) : ((Number(lastItem.startSec) || (firstStart + offsetSec)) + 3.2)) - offsetSec;
      const isMographStyleClip = styleId === 'mograph';
      const mgIntroOn = isMographStyleClip && sceneOptions?.intro !== false;
      const mgOutroOn = isMographStyleClip && sceneOptions?.outro !== false;
      const leadInSec = isMographStyleClip ? (mgIntroOn ? 3.4 : 0.65) : 0.35;
      const tailOutSec = isMographStyleClip ? (mgOutroOn ? 2.1 : 0.9) : 1.5;
      clipStart = Math.max(0, firstStart - leadInSec);
      clipDur = Math.max(6, Math.min(60, (lastEnd - clipStart) + tailOutSec));
    } else {
      clipDur = Math.max(8, Math.min(36, items.length * 3.2));
    }
    if (clipStart + clipDur > audioDur) {
      clipStart = Math.max(0, audioDur - clipDur);
      clipDur = Math.max(4, Math.min(clipDur, audioDur - clipStart));
    }
    const maxHalfFade = Math.max(0, clipDur * 0.45);
    const fadeIn = Math.max(0, Math.min(maxHalfFade, Number(fadeInSec) || 0));
    const fadeOut = Math.max(0, Math.min(maxHalfFade, Number(fadeOutSec) || 0));

    let liveAnalyser = null;

    // Offscreen HD canvas (4:5 = 720x900, 1:1 = 720x720)
    const W = 720;
    const H = isSq ? 720 : 900;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
    const th = CARD_THEMES.find((x) => x.id === themeId) || CARD_THEMES[0];
    const isLight = th.id === 'paper';

    const isBentoTypeStyle = Boolean(st.isBentoType && wordSynced);
    const isKineticRowStyle = Boolean(st.isKineticRow && wordSynced);
    const isBentoStyle = Boolean(st.isBento && wordSynced);
    const isMographStyle = Boolean(mographBridge?.hasScene?.(styleId));
    const isCustomSingleLine = isBentoTypeStyle || isKineticRowStyle || isBentoStyle || isMographStyle;
    let mographSession = null;
    const bentoCamMode = bentoCamera === 'static' ? 'static' : 'zoom';
    const btEasingMode = ['relay', 'ease-in-out', 'spring', 'ease-out'].includes(bentoEasing) ? bentoEasing : 'relay';
    const btUseEndZoomOut = bentoEndZoomOut !== false;
    const btUseTilt = bentoTilt !== false;
    const btSoft = bentoSoft === 'off' ? 0 : (bentoSoft === 'extra' ? 2 : 1);
    const btDensityMode = ['tight', 'airy'].includes(bentoDensity) ? bentoDensity : 'normal';
    const btOrientMode = ['horizontal', 'vertical'].includes(bentoOrientation) ? bentoOrientation : 'mixed';
    const btUseEcho = bentoEcho !== false;
    const btUseUnderline = bentoUnderline !== false;
    const btUseGrid = bentoGrid !== false;
    const btUpcomingMode = ['dim', 'hidden'].includes(bentoUpcoming) ? bentoUpcoming : 'outline';
    const btUseMotionBlur = bentoMotionBlur !== false;
    const btSplitSyl = bentoUnit === 'syllable';
    const krTransMode = ['zoom', 'fade'].includes(krTransition) ? krTransition : 'slide';
    const krSplitSyl = krUnit === 'syllable';
    const krTransDurBase = krTransSpeed === 'fast' ? 0.38 : (krTransSpeed === 'slow' ? 0.78 : 0.56);
    const krSizeScale = krSize === 'sm' ? 0.86 : (krSize === 'lg' ? 1.16 : 1.0);
    const krUseBgVocal = krBgVocal !== false;
    const krUseWaveform = krWaveform !== false;
    const krUseCamera = krCamera !== false;
    const krUseBlur = krBlur !== false;
    const krUseUnderline = krUnderline !== false;
    const krUseBgTex = krBgTex !== false;

    // Exact Alight Motion cubic-bezier solver (bracketed Newton-Raphson + bisection fallback)
    const makeCubicBezier = (x1, y1, x2, y2) => {
      const cx = 3 * x1;
      const bx = 3 * (x2 - x1) - cx;
      const ax = 1 - cx - bx;
      const cy = 3 * y1;
      const by = 3 * (y2 - y1) - cy;
      const ay = 1 - cy - by;
      const sampleX = (u) => ((ax * u + bx) * u + cx) * u;
      const sampleDX = (u) => (3 * ax * u + 2 * bx) * u + cx;
      const sampleY = (u) => ((ay * u + by) * u + cy) * u;
      return (t) => {
        if (t <= 0) return 0;
        if (t >= 1) return 1;
        let lo = 0;
        let hi = 1;
        let u = t;
        for (let i = 0; i < 8; i++) {
          const err = sampleX(u) - t;
          if (Math.abs(err) < 1e-6) break;
          if (err < 0) lo = u;
          else hi = u;
          const d = sampleDX(u);
          if (Math.abs(d) > 1e-6) {
            const next = u - err / d;
            u = (next > lo && next < hi) ? next : (lo + hi) * 0.5;
          } else {
            u = (lo + hi) * 0.5;
          }
        }
        return sampleY(u);
      };
    };

    const BT_EASE_IN = makeCubicBezier(1.00, 0.00, 0.58, 1.00);
    const BT_EASE_OUT = makeCubicBezier(0.42, 0.00, 0.00, 1.00);
    const BT_EASE_IN_OUT = makeCubicBezier(0.78, 0.00, 0.27, 1.00);
    const BT_EASE_DRIFT = makeCubicBezier(0.28, 0.00, 0.38, 1.00);
    // Exact Alight Motion Project 23.xml ping-pong Null relay curves (65%–84% overlap physics)
    const BT_AM_TAIL = makeCubicBezier(0.42, 0.00, 0.356, 1.00);
    const BT_AM_MID = makeCubicBezier(0.42, 0.00, 0.439, 1.00);
    const BT_AM_SYM = makeCubicBezier(0.42, 0.00, 0.580, 1.00);
    const BT_AM_SMOOTH = makeCubicBezier(0.42, 0.00, 0.498, 1.00);
    const BT_AM_WHIP = makeCubicBezier(0.68, 0.00, 0.280, 1.00);
    const BT_RELAY_CURVES = [BT_AM_TAIL, BT_AM_MID, BT_AM_SYM, BT_AM_SMOOTH];
    const BT_RELAY_OVERLAPS = [0.69, 0.65, 0.80, 0.76];
    const btSmooth01 = (v) => {
      const c = Math.max(0, Math.min(1, v));
      return c * c * (3 - 2 * c);
    };
    const btParseRgb = (hex) => {
      const clean = String(hex || '#ffffff').replace('#', '').trim();
      const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
      const num = parseInt(full, 16);
      if (!Number.isFinite(num)) return [255, 255, 255];
      return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    };
    const btAccRgb = btParseRgb(th.accent);
    const btTxtRgb = btParseRgb(th.text);
    const btMixAccentToText = (t) => {
      const k = Math.max(0, Math.min(1, t));
      const r = Math.round(btAccRgb[0] + (btTxtRgb[0] - btAccRgb[0]) * k);
      const g = Math.round(btAccRgb[1] + (btTxtRgb[1] - btAccRgb[1]) * k);
      const b = Math.round(btAccRgb[2] + (btTxtRgb[2] - btAccRgb[2]) * k);
      return `rgb(${r},${g},${b})`;
    };
    const BT_SPRING = (t) => {
      const x = Math.max(0, Math.min(1, t));
      const c1 = 1.22;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    };
    // Exact peak-velocity position (peakX), max slope, and 5%–95% window for keyframe-only 90deg rotation timing
    const BT_CURVE_META = new Map([
      [BT_EASE_IN,     { peakX: 0.757, peakSlope: 4.38, x05: 0.33, x95: 0.87 }],
      [BT_EASE_OUT,    { peakX: 0.243, peakSlope: 4.38, x05: 0.13, x95: 0.67 }],
      [BT_EASE_IN_OUT, { peakX: 0.522, peakSlope: 4.09, x05: 0.25, x95: 0.77 }],
      [BT_AM_TAIL,     { peakX: 0.383, peakSlope: 2.19, x05: 0.15, x95: 0.77 }],
      [BT_AM_MID,      { peakX: 0.420, peakSlope: 1.98, x05: 0.15, x95: 0.80 }],
      [BT_AM_SYM,      { peakX: 0.500, peakSlope: 1.72, x05: 0.16, x95: 0.84 }],
      [BT_AM_SMOOTH,   { peakX: 0.451, peakSlope: 1.86, x05: 0.15, x95: 0.82 }],
      [BT_AM_WHIP,     { peakX: 0.486, peakSlope: 3.34, x05: 0.22, x95: 0.76 }],
      [BT_SPRING,      { peakX: 0.080, peakSlope: 4.22, x05: 0.02, x95: 0.39 }]
    ]);
    const evalBentoEase = (t, mode = btEasingMode) => {
      if (mode === 'ease-in') return BT_EASE_IN(t);
      if (mode === 'ease-in-out') return BT_EASE_IN_OUT(t);
      if (mode === 'spring') return BT_SPRING(t);
      return BT_EASE_OUT(t);
    };
    const isFrameless = Boolean(st.frameless);
    const cardX = isFrameless ? (isSq ? 42 : 46) : (isSq ? 40 : 48);
    const cardY = isFrameless ? (isSq ? 38 : 48) : (isSq ? 38 : 58);
    const cardW = W - cardX * 2;
    const cardH = H - cardY * 2;
    const innerPad = isFrameless ? 0 : (isSq ? 38 : 44);
    const textMaxW = cardW - innerPad * 2 - 6;
    const visibleSlots = Math.min(perView, Math.max(1, items.length));
    const baseVidSz = visibleSlots <= 1 ? (isSq ? 34 : 38) : visibleSlots === 2 ? (isSq ? 30 : 34) : visibleSlots === 3 ? (isSq ? 27 : 30) : visibleSlots === 4 ? (isSq ? 23 : 26) : (isSq ? 20 : 23);
    const estBodyH = Math.max(120, (cardY + cardH - (isSq ? 138 : 154)) - (cardY + (isSq ? 34 : 42) + (isSq ? 66 : 76) + (isSq ? 18 : 24) + (isSq ? 24 : 30)));

    let fontSize = Math.round(baseVidSz * st.fontScale);
    let lineH = Math.round(fontSize * 1.38);
    let bgFontSize = Math.max(14, Math.round(fontSize * 0.68));
    let bgLineH = Math.round(bgFontSize * 1.34);
    let bgTopGap = Math.round(fontSize * 0.16);
    let blockGap = Math.round(fontSize * (isSq ? 0.50 : 0.60));
    let lyricFontStr = st.lyricFont(fontSize);
    let bgLyricFontStr = st.metaFont(bgFontSize);

    const animMode = ['wipe', 'fade', 'slide', 'classic'].includes(lyricAnim) ? lyricAnim : 'wipe';
    const textDimColor = hexToRgba(th.text, animMode === 'classic' ? 0.38 : 0.28);
    const textFullColor = hexToRgba(th.text, 1);
    const bgDimColor = hexToRgba(th.text, 0.28);
    const bgFullColor = hexToRgba(th.text, 0.80);
    const wipeGlowColor = isLight ? 'rgba(22,21,19,0.20)' : hexToRgba(th.text, 0.36);

    const useSurrounding = Boolean(showSurrounding && Array.isArray(allItems) && allItems.length > items.length);
    const renderItems = useSurrounding ? allItems : items;
    const activeStartIdx = useSurrounding ? Math.max(0, Math.min(renderItems.length - 1, Number(selStartIdx) || 0)) : 0;
    const activeEndIdx = useSurrounding ? Math.max(activeStartIdx, Math.min(renderItems.length - 1, Number(selEndIdx) || activeStartIdx)) : Math.max(0, items.length - 1);
    const selectedSpanCount = Math.max(1, activeEndIdx - activeStartIdx + 1);

    const preTimedList = renderItems.map((it, idx) => {
      const relIdx = useSurrounding ? (idx - activeStartIdx) : idx;
      let timedWords;
      if (hasTiming || !useSurrounding) {
        timedWords = buildTimedWords(it, Math.max(0, relIdx), selectedSpanCount, clipStart, clipDur, hasTiming);
      } else {
        const fakeStart = clipStart + (relIdx / selectedSpanCount) * clipDur;
        const fakeEnd = fakeStart + (clipDur / selectedSpanCount);
        timedWords = buildTimedWords({ ...it, startSec: fakeStart, endSec: fakeEnd }, 0, 1, fakeStart, Math.max(0.5, fakeEnd - fakeStart), true);
      }
      const lineStartSec = timedWords.length
        ? timedWords[0].startSec
        : (Number.isFinite(it.startSec) ? Number(it.startSec) : clipStart + (relIdx / selectedSpanCount) * clipDur);
      const lineEndSec = timedWords.length
        ? timedWords[timedWords.length - 1].endSec
        : (Number.isFinite(it.endSec) && it.endSec > lineStartSec ? Number(it.endSec) : lineStartSec + 3.0);
      let bgTimedWords = [];
      if (it.bgText) {
        bgTimedWords = buildTimedWords(
          { text: it.bgText, words: it.bgWords, startSec: lineStartSec, endSec: Math.max(lineEndSec, Number(it.endSec) || lineEndSec) },
          Math.max(0, relIdx),
          selectedSpanCount,
          clipStart,
          clipDur,
          hasTiming
        );
      }
      return { timedWords, bgTimedWords, lineStartSec };
    });

    // Auto-shrink font slightly in 'card' mode if any page (with background vocals) would overflow the frame
    let preWrapped = [];
    for (let attempt = 0; attempt < 6; attempt++) {
      lineH = Math.round(fontSize * 1.38);
      bgFontSize = Math.max(13, Math.round(fontSize * 0.68));
      bgLineH = Math.round(bgFontSize * 1.34);
      bgTopGap = Math.round(fontSize * 0.16);
      blockGap = Math.round(fontSize * (isSq ? 0.46 : 0.56));
      lyricFontStr = st.lyricFont(fontSize);
      bgLyricFontStr = st.metaFont(bgFontSize);
      preWrapped = preTimedList.map((pt) => {
        ctx.font = lyricFontStr;
        const wordRows = wrapTimedWords(ctx, pt.timedWords, textMaxW);
        let bgWordRows = [];
        if (pt.bgTimedWords.length) {
          ctx.font = bgLyricFontStr;
          bgWordRows = wrapTimedWords(ctx, pt.bgTimedWords, textMaxW);
        }
        const mainH = Math.max(1, wordRows.length) * lineH;
        const bgH = bgWordRows.length ? (bgTopGap + bgWordRows.length * bgLineH) : 0;
        return { wordRows, bgWordRows, blockH: mainH + bgH };
      });
      if (layoutMode === 'scroll' || fontSize <= 16) break;
      let maxPageH = 0;
      const measureStart = useSurrounding ? Math.max(0, activeStartIdx - perView) : 0;
      const measureEnd = useSurrounding ? Math.min(preWrapped.length, activeEndIdx + perView + 1) : preWrapped.length;
      for (let p = measureStart; p < measureEnd; p += perView) {
        const end = Math.min(measureEnd, p + perView);
        let ph = 0;
        for (let j = p; j < end; j++) ph += preWrapped[j].blockH;
        ph += Math.max(0, (end - p) - 1) * blockGap;
        if (ph > maxPageH) maxPageH = ph;
      }
      if (maxPageH <= estBodyH - 4) break;
      fontSize = Math.max(16, Math.floor(fontSize * 0.90));
    }

    const wrappedItems = renderItems.map((it, idx) => {
      const { timedWords, bgTimedWords, lineStartSec } = preTimedList[idx];
      const { wordRows, bgWordRows, blockH } = preWrapped[idx];
      // Pre-bake depth-of-field blurred lyric sprites once on GPU (0ms blur cost per frame!)
      const padBlur = 14;
      const spriteW = Math.ceil(textMaxW + padBlur * 2 + 12);
      const spriteH = Math.ceil(Math.max(lineH, blockH) + padBlur * 2 + 10);
      let blurSprites = null;
      const nearClipWindow = !useSurrounding || (idx >= activeStartIdx - 6 && idx <= activeEndIdx + 6);
      if (!isCustomSingleLine && lyricBlur && wordRows.length && nearClipWindow) {
        const sharpC = document.createElement('canvas');
        sharpC.width = spriteW;
        sharpC.height = spriteH;
        const sctx = sharpC.getContext('2d');
        sctx.font = lyricFontStr;
        sctx.fillStyle = th.text;
        let sy = padBlur + fontSize;
        for (let r = 0; r < wordRows.length; r++) {
          const rowToks = wordRows[r];
          const rowW = rowToks.length ? (rowToks[rowToks.length - 1].x + rowToks[rowToks.length - 1].drawW) : 0;
          const rowOffX = st.align === 'center' ? Math.max(0, (textMaxW - rowW) * 0.5) : 0;
          for (let k = 0; k < rowToks.length; k++) {
            sctx.fillText(rowToks[k].drawText, padBlur + rowOffX + rowToks[k].x, sy);
          }
          sy += lineH;
        }
        if (bgWordRows.length) {
          sy += bgTopGap + (bgFontSize - fontSize) * 0.35;
          sctx.font = bgLyricFontStr;
          sctx.fillStyle = hexToRgba(th.text, 0.72);
          for (let r = 0; r < bgWordRows.length; r++) {
            const rowToks = bgWordRows[r];
            const rowW = rowToks.length ? (rowToks[rowToks.length - 1].x + rowToks[rowToks.length - 1].drawW) : 0;
            const rowOffX = st.align === 'center' ? Math.max(0, (textMaxW - rowW) * 0.5) : 0;
            for (let k = 0; k < rowToks.length; k++) {
              sctx.fillText(rowToks[k].drawText, padBlur + rowOffX + rowToks[k].x, sy);
            }
            sy += bgLineH;
          }
        }
        blurSprites = {
          pad: padBlur,
          1: createGpuBlurCanvas(sharpC, spriteW, spriteH, 1.8),
          2: createGpuBlurCanvas(sharpC, spriteW, spriteH, 3.1),
          3: createGpuBlurCanvas(sharpC, spriteW, spriteH, 4.4)
        };
      }
      return {
        ...it,
        lineStartSec,
        timedWords,
        bgTimedWords,
        wordRows,
        bgWordRows,
        blockH,
        blurSprites,
        wrapped: wordRows.length ? wordRows : wrapCanvasText(ctx, it.text, textMaxW)
      };
    });

    // Pre-compute virtual stack coordinates for centered Auto Scroll mode
    let stackCursor = 0;
    for (let i = 0; i < wrappedItems.length; i++) {
      const it = wrappedItems[i];
      const h = it.blockH || Math.max(1, it.wordRows.length) * lineH;
      it.stackY = stackCursor;
      it.blockH = h;
      it.centerY = stackCursor + h * 0.5;
      stackCursor += h + blockGap;
    }
    let smoothCameraY = wrappedItems[activeStartIdx]?.centerY ?? (wrappedItems.length ? wrappedItems[0].centerY : 0);

    // Pre-bake GPU blurred album cover backdrop once via WebGL (OpenGL ES) so 60fps mobile stays silky
    let prebakedBlurBg = null;
    if (th.useBlur && coverImg) {
      prebakedBlurBg = createGpuBlurCanvas(coverImg, 240, isSq ? 240 : 300, 14, { saturate: 1.42, brightness: 0.54 });
    }
    const cachedVigGrad = ctx.createLinearGradient(0, 0, 0, H);
    cachedVigGrad.addColorStop(0, 'rgba(8,8,10,0.28)');
    cachedVigGrad.addColorStop(0.55, 'rgba(8,8,10,0.44)');
    cachedVigGrad.addColorStop(1, 'rgba(8,8,10,0.72)');
    const cachedBgGrad = ctx.createLinearGradient(0, 0, W, H);
    cachedBgGrad.addColorStop(0, th.bg1);
    cachedBgGrad.addColorStop(1, th.bg2);
    const cachedOrbSprite = document.createElement('canvas');
    cachedOrbSprite.width = 256;
    cachedOrbSprite.height = 256;
    const octx = cachedOrbSprite.getContext('2d');
    const oGrad = octx.createRadialGradient(128, 128, 6, 128, 128, 128);
    oGrad.addColorStop(0, hexToRgba(th.accent, 1));
    oGrad.addColorStop(1, hexToRgba(th.accent, 0));
    octx.fillStyle = oGrad;
    octx.fillRect(0, 0, 256, 256);

    // Pre-bake static card chrome for active style ('glass' | 'bento' | 'poster' | 'minimal')
    const headX = cardX + innerPad;
    const headY = cardY + (isFrameless ? (st.id === 'poster' ? 22 : 8) : (isSq ? 34 : 42));
    const covSize = isFrameless ? (isSq ? 60 : 68) : (isSq ? 66 : 76);
    const divY = headY + covSize + (isSq ? 18 : 24);
    const chromeCanvas = document.createElement('canvas');
    chromeCanvas.width = isCustomSingleLine ? 1 : W;
    chromeCanvas.height = isCustomSingleLine ? 1 : H;
    const cctx = isCustomSingleLine ? null : chromeCanvas.getContext('2d');

    if (cctx && !isFrameless) {
      cctx.save();
      cctx.shadowColor = isLight ? 'rgba(22,21,19,0.12)' : 'rgba(0,0,0,0.46)';
      cctx.shadowBlur = 42;
      cctx.shadowOffsetY = 18;
      roundRectPath(cctx, cardX, cardY, cardW, cardH, st.cardRadius);
      cctx.fillStyle = th.card;
      cctx.fill();
      cctx.restore();

      cctx.save();
      roundRectPath(cctx, cardX, cardY, cardW, cardH, st.cardRadius);
      cctx.lineWidth = 1.5;
      cctx.strokeStyle = th.border;
      cctx.stroke();

      if (st.id === 'glass') {
        const topRimC = cctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
        topRimC.addColorStop(0, 'rgba(255,255,255,0)');
        topRimC.addColorStop(0.5, isLight ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.26)');
        topRimC.addColorStop(1, 'rgba(255,255,255,0)');
        cctx.fillStyle = topRimC;
        cctx.fillRect(cardX + 36, cardY + 1, cardW - 72, 1.5);
      }
      cctx.restore();
    } else if (cctx && st.id === 'poster') {
      cctx.save();
      cctx.fillStyle = th.accent;
      cctx.fillRect(cardX, cardY, cardW, 3);
      cctx.fillStyle = th.border;
      cctx.fillRect(cardX, cardY + cardH - 1.5, cardW, 1.5);
      cctx.restore();
    }

    if (!isCustomSingleLine) {
      cctx.save();
      roundRectPath(cctx, headX, headY, covSize, covSize, st.covRadius);
      cctx.clip();
      if (coverImg) {
        const s = Math.max(covSize / coverImg.width, covSize / coverImg.height);
        const dw = coverImg.width * s;
        const dh = coverImg.height * s;
        cctx.drawImage(coverImg, headX + (covSize - dw) / 2, headY + (covSize - dh) / 2, dw, dh);
      } else {
        cctx.fillStyle = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.12)';
        cctx.fillRect(headX, headY, covSize, covSize);
      }
      cctx.restore();
      cctx.save();
      roundRectPath(cctx, headX, headY, covSize, covSize, st.covRadius);
      cctx.lineWidth = 1;
      cctx.strokeStyle = isLight ? 'rgba(22,21,19,0.12)' : 'rgba(255,255,255,0.22)';
      cctx.stroke();
      cctx.restore();
    }

    const metaX = headX + covSize + 20;
    const metaMaxW = cardX + cardW - innerPad - metaX;
    if (!isCustomSingleLine) {
      cctx.fillStyle = th.muted;
      cctx.font = st.id === 'poster' ? '700 11px "JetBrains Mono", ui-monospace, monospace' : '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
      cctx.fillText(st.id === 'poster' ? '01 // SWISS POSTER' : 'LYRICS · NEYHRAMUSIC', metaX + 13, headY + 12);
      cctx.fillStyle = th.text;
      cctx.font = st.titleFont(isSq ? 21 : 24);
      const titleLineBaked = wrapCanvasText(cctx, track.t || 'Tanpa Judul', metaMaxW)[0] || '';
      cctx.fillText(titleLineBaked, metaX, headY + (isSq ? 37 : 42));
      cctx.fillStyle = th.muted;
      cctx.font = st.metaFont(isSq ? 15 : 17);
      const artistLineBaked = wrapCanvasText(cctx, track.a || 'NeyhraMusic', metaMaxW)[0] || '';
      cctx.fillText(artistLineBaked, metaX, headY + (isSq ? 58 : 66));

      if (st.id !== 'minimal') {
        const hDivC = cctx.createLinearGradient(headX, divY, cardX + cardW - innerPad, divY);
        hDivC.addColorStop(0, st.id === 'poster' ? th.accent : th.border);
        hDivC.addColorStop(0.75, th.border);
        hDivC.addColorStop(1, st.id === 'poster' ? th.border : 'rgba(255,255,255,0)');
        cctx.fillStyle = hDivC;
        cctx.fillRect(headX, divY, cardW - innerPad * 2, st.id === 'poster' ? 1.5 : 1);
      }
    }

    // Pre-compute Bento Kinetic tile layouts for every lyric line when isBentoStyle is active
    const bPad = isSq ? 22 : 24;
    const bGap = isSq ? 10 : 12;
    const bRad = 14;
    const bInnerW = W - bPad * 2;
    const bTopH = isSq ? 104 : 116;
    const bBotH = isSq ? 88 : 98;
    const bStageY = bPad + bTopH + bGap;
    const bStageH = H - bPad * 2 - bTopH - bBotH - bGap * 2;
    const bTopLeftW = Math.round((bInnerW - bGap) * 0.68);
    const bTopRightX = bPad + bTopLeftW + bGap;
    const bTopRightW = bInnerW - bTopLeftW - bGap;
    const bBotY = bStageY + bStageH + bGap;
    const bBotLeftW = Math.round((bInnerW - bGap) * 0.62);
    const bBotRightX = bPad + bBotLeftW + bGap;
    const bBotRightW = bInnerW - bBotLeftW - bGap;
    const bTileBg = isLight ? 'rgba(22,21,19,0.06)' : 'rgba(255,255,255,0.055)';
    const bTileDone = isLight ? 'rgba(22,21,19,0.11)' : 'rgba(255,255,255,0.11)';
    const bTileStroke = isLight ? 'rgba(22,21,19,0.16)' : 'rgba(255,255,255,0.15)';
    const bInvText = isLight ? '#f4efe6' : '#09090b';

    const bentoLineLayouts = isBentoStyle
      ? wrappedItems.map((it) => {
          const hasBg = Boolean(it.bgText);
          const mainH = hasBg ? (bStageH - 46 - bGap) : bStageH;
          const tiles = buildBentoWordTiles(it.timedWords, bPad, bStageY, bInnerW, mainH, bGap);
          for (const tile of tiles) {
            tile.fontSize = fitBlockyTextSize(ctx, tile.text, tile.w - 22, tile.h - 28, isSq ? 58 : 64, 18);
          }
          return { tiles, bgText: it.bgText || '', bgY: bStageY + mainH + bGap, bgH: 46 };
        })
      : null;

    // Pre-compute Frameless Bento Type interlocking word layouts + smooth camera state
    const btPadX = isSq ? 42 : 46;
    const btPadY = isSq ? 38 : 46;
    const btInnerW = W - btPadX * 2;
    const btStageTop = btPadY + (isSq ? 82 : 94);
    const btStageBottom = H - btPadY - (isSq ? 78 : 88);
    const btStageH = Math.max(180, btStageBottom - btStageTop);
    const btStageMidX = W * 0.5;
    const btStageMidY = btStageTop + btStageH * 0.5;

    const btRecentArchetypes = [];
    const btTrackSeed = String(track?.t || track?.id || '').split('').reduce((a, ch) => a + ch.charCodeAt(0), 5);
    const btGap = btResolveGap(btDensityMode, false);
    const bentoTypeLayouts = isBentoTypeStyle
      ? wrappedItems.map((it, idx) => {
          const built = buildBentoTypeLayout(ctx, it.timedWords, btPadX + 10, btStageTop + 8, btInnerW - 20, btStageH - 16, {
            gap: btGap,
            minSz: 16,
            maxSz: Math.round(btStageH * 0.72),
            variantSeed: btTrackSeed + idx * 7,
            recentNames: btRecentArchetypes,
            orientation: btOrientMode,
            allowVertical: btOrientMode !== 'horizontal',
            hasTiming,
            isZoomMode: bentoCamMode === 'zoom',
            refText: String(it.text || ''),
            splitSyllables: btSplitSyl
          });
          btRecentArchetypes.push(built.archetype);
          if (btRecentArchetypes.length > 3) btRecentArchetypes.shift();
          return { words: built.words, dividers: built.dividers, bounds: built.bounds, gap: built.gap, archetype: built.archetype, bgText: it.bgText || '' };
        })
      : null;

    let btDotPattern = null;
    if ((isBentoTypeStyle && btUseGrid) || (isKineticRowStyle && krUseBgTex)) {
      const dp = document.createElement('canvas');
      const dStep = isMobile ? 54 : 44;
      dp.width = dStep;
      dp.height = dStep;
      const dctx = dp.getContext('2d');
      dctx.fillStyle = th.text;
      dctx.globalAlpha = isLight ? 0.065 : 0.05;
      dctx.fillRect(0, 0, 2, 2);
      btDotPattern = ctx.createPattern(dp, 'repeat');
    }

    const btLyricOffsetSec = (Number(lyricOffsetMs) || 0) / 1000;
    const btClipEndSec = clipStart + clipDur + btLyricOffsetSec;
    const btWidePose = { x: btStageMidX, y: btStageMidY, logZ: Math.log(0.90), rot: 0 };

    const computeBentoWordPose = (wd, minEdgeDt = 1.0) => {
      // Measure word in its upright (post-rotation) dimensions so vertical spines zoom crisply full-width
      const uprightW = Math.max(68, wd.drawW);
      const uprightH = Math.max(32, wd.drawH);
      const fitW = (W * 0.72) / uprightW;
      const fitH = (btStageH * 0.56) / uprightH;
      // Smoothly pull back max zoom & pan amplitude on rapid-fire words so the camera glides cleanly without whipping
      const tempoK = hasTiming ? Math.max(0, Math.min(1, (minEdgeDt - 0.14) / (0.50 - 0.14))) : 1;
      const tempoSmooth = btSmooth01(tempoK);
      const maxZForTempo = 1.28 + (2.38 - 1.28) * tempoSmooth;
      const z = Math.max(0.98, Math.min(maxZForTempo, Math.min(fitW, fitH)));
      const panStrength = Math.min(1, (z - 1.0) / 0.30);
      const panMul = (0.76 + 0.24 * panStrength) * (0.64 + 0.36 * tempoSmooth);
      const rawTx = btStageMidX + (wd.cx - btStageMidX) * panMul;
      const rawTy = btStageMidY + (wd.cy - btStageMidY) * panMul;
      const maxPanX = btInnerW * 0.46;
      const maxPanY = btStageH * 0.46;
      const x = Math.max(btStageMidX - maxPanX, Math.min(btStageMidX + maxPanX, rawTx));
      const y = Math.max(btStageMidY - maxPanY, Math.min(btStageMidY + maxPanY, rawTy));
      let rot = 0;
      if (wd.vertical) {
        // Counter-rotate camera so vertical spine word (-90deg left or +90deg right) locks upright & readable
        rot = -(wd.rot || (-Math.PI * 0.5));
      } else {
        // Horizontal words start level; context-aware Dutch tilt (when enabled) is applied in buildBentoCameraTrack
        rot = 0;
      }
      return { x, y, logZ: Math.log(z), rot };
    };

    // Pre-build Alight-Motion-style additive overlapping delta keyframe track (like parented Null layers).
    // Evaluates in log-zoom space so zoom velocity feels optically smooth and multiplicative.
    const buildBentoCameraTrack = (rawWords, lineIdx) => {
      if (bentoCamMode === 'static' || !rawWords || !rawWords.length) {
        return {
          base: { x: btStageMidX, y: btStageMidY, logZ: 0, rot: 0 },
          segments: [],
          wideWindows: []
        };
      }
      const ordered = [...rawWords].sort((a, b) => (a.startSec - b.startSec) || ((a.index || 0) - (b.index || 0)));
      const lastW = ordered[ordered.length - 1];
      const lastEnd = Math.max(lastW.endSec, lastW.startSec + 0.16);
      const hasNextLine = lineIdx < activeEndIdx && wrappedItems[lineIdx + 1];
      const nextLineStart = hasNextLine ? Number(wrappedItems[lineIdx + 1].lineStartSec) : NaN;
      const lineHardEnd = (hasNextLine && Number.isFinite(nextLineStart))
        ? (nextLineStart - 0.08)
        : (btClipEndSec - 0.06);

      const BT_DEG = Math.PI / 180;
      // Compute maximum readable, corner-safe Dutch tilt for a word at its framed zoom (0 when disabled)
      const calcSafeTiltMax = (uprightW, uprightH, z, isShowcaseSlice = false, maxDeg = 6.2) => {
        if (!btUseTilt) return 0;
        const availH = (btStageH + 16) * (isShowcaseSlice ? 0.44 : 0.42) - (uprightH * z * 0.5);
        const halfSpan = isShowcaseSlice ? (W * 0.40) : (uprightW * z * 0.5);
        const capByH = availH > 6 ? Math.atan2(availH, Math.max(40, halfSpan)) : 0;
        let wDamp = 1;
        if (!isShowcaseSlice) {
          const fillW = (uprightW * z) / W;
          wDamp = fillW <= 0.76 ? 1 : Math.max(0.28, 1 - (fillW - 0.76) * 2.6);
        }
        const densMul = btDensityMode === 'tight' ? 0.84 : (btDensityMode === 'airy' ? 1.08 : 1.0);
        return Math.max(0, Math.min(maxDeg * BT_DEG, capByH)) * wDamp * densMul;
      };

      // Zoomed-in left-to-right showcase tracking shot for long/wide words with enough vocal duration
      const computeShowcasePlan = (wd, idx, basePose) => {
        const cleanLen = String(wd.text || '').replace(/[^A-Z0-9\u00C0-\u024F]/gi, '').length || String(wd.text || '').length;
        const uprightW = Math.max(68, wd.drawW);
        const uprightH = Math.max(24, wd.drawH);
        const ar = uprightW / uprightH;
        const isLongWord = (cleanLen >= 8 && ar >= 5.8) || (cleanLen >= 7 && ar >= 7.2);
        if (!isLongWord || uprightW < W * 0.48) return null;

        const wEnd = Math.max(wd.endSec, wd.startSec + 0.14);
        const sungDur = wEnd - wd.startSec;
        const nextW = ordered[idx + 1];
        const nextStart = nextW ? nextW.startSec : lineHardEnd;
        const slotDur = Math.max(sungDur, nextStart - wd.startSec);
        const effHold = Math.max(sungDur, Math.min(slotDur, sungDur + 0.24));
        if (effHold < 0.48 || slotDur < 0.56) return null;

        const isFirst = idx === 0;
        const isLastWord = !nextW;
        const sweepStart = isFirst ? (wd.startSec + 0.06) : Math.max(0, wd.startSec - 0.02);
        let sweepEnd;
        if (isLastWord) {
          const desired = Math.min(1.65, Math.max(sungDur + 0.22, 0.85));
          sweepEnd = Math.min(lineHardEnd - 0.14, wd.startSec + desired);
        } else {
          const desired = Math.max(sungDur + 0.06, 0.60);
          sweepEnd = Math.min(nextStart - 0.06, wd.startSec + desired);
        }
        const sweepDur = sweepEnd - sweepStart;
        if (sweepDur < 0.42) return null;

        const normalZ = Math.exp(basePose.logZ);
        const fitH = (btStageH * 0.56) / uprightH;
        const spanK = Math.max(0, Math.min(1, (slotDur - 0.48) / (1.05 - 0.48)));
        const maxZForWord = 1.68 + (2.32 - 1.68) * btSmooth01(spanK);
        const arBoost = 1.55 + Math.min(0.85, (ar - 5.8) * 0.13);
        const targetHZoom = 128 / uprightH;
        let sweepZ = Math.max(normalZ * 1.32, Math.min(normalZ * arBoost, targetHZoom, fitH * 0.82, maxZForWord));
        // Keep visible pan speed readable (<= ~1320 screen px/s)
        const safeWinW = W * 0.80;
        const maxZBySpeed = (safeWinW + 1320 * sweepDur) / uprightW;
        sweepZ = Math.min(sweepZ, maxZBySpeed, maxZForWord);
        if (sweepZ < normalZ * 1.24) return null;

        const sweepHalf = (uprightW - safeWinW / sweepZ) * 0.5;
        if (sweepHalf < 42) return null;

        const wordRot = wd.vertical ? (wd.rot || (-Math.PI * 0.5)) : 0;
        const axisX = Math.cos(wordRot);
        const axisY = Math.sin(wordRot);
        const levelRot = wd.vertical ? -wordRot : 0;
        const maxPanX = W * 0.46;
        const maxPanY = H * 0.44;
        const clampPt = (px, py) => ({
          x: Math.max(btStageMidX - maxPanX, Math.min(btStageMidX + maxPanX, px)),
          y: Math.max(btStageMidY - maxPanY, Math.min(btStageMidY + maxPanY, py))
        });
        const pL = clampPt(wd.cx - axisX * sweepHalf, wd.cy - axisY * sweepHalf);
        const pR = clampPt(wd.cx + axisX * sweepHalf, wd.cy + axisY * sweepHalf);
        const logZ = Math.log(sweepZ);
        // Optional Dutch tilt: left edge leans left (-deg CCW), right edge leans right (+deg CW) as camera tracks L -> R
        let scTilt = 0;
        if (btUseTilt) {
          const durK = btSmooth01((sweepDur - 0.42) / (1.00 - 0.42));
          const distK = btSmooth01((sweepHalf - 42) / (140 - 42));
          const wantDeg = (4.4 + Math.min(2.2, (ar - 5.8) * 0.32)) * (0.68 + 0.32 * durK) * (0.74 + 0.26 * distK);
          const safeCap = calcSafeTiltMax(uprightW, uprightH, sweepZ, true, 6.8);
          scTilt = Math.min(wantDeg * BT_DEG, safeCap);
        }
        return {
          startPose: { x: pL.x, y: pL.y, logZ, rot: levelRot - scTilt },
          endPose: { x: pR.x, y: pR.y, logZ, rot: levelRot + scTilt },
          sweepStart,
          sweepEnd,
          sweepZ,
          scTilt
        };
      };

      const showcases = new Array(ordered.length).fill(null);
      const poses = ordered.map((wd, idx) => {
        const dtIn = idx > 0 ? Math.max(0.08, wd.startSec - ordered[idx - 1].startSec) : 1.0;
        const dtOut = idx < ordered.length - 1 ? Math.max(0.08, ordered[idx + 1].startSec - wd.startSec) : 1.0;
        const pose = computeBentoWordPose(wd, Math.min(dtIn, dtOut));
        const sc = computeShowcasePlan(wd, idx, pose);
        if (sc) {
          showcases[idx] = sc;
          wd._isShowcase = true;
          wd._targetZoom = sc.sweepZ;
          return sc.startPose;
        }
        wd._isShowcase = false;
        wd._targetZoom = Math.exp(pose.logZ);
        return pose;
      });
      // Calm rapid-burst framing: keep real word objects intact (no ghost clones!), blend tight same-orientation bursts (< 0.28s)
      const inRapidBurst = new Array(ordered.length).fill(false);
      if (hasTiming && ordered.length >= 2) {
        let rs = 0;
        while (rs < ordered.length) {
          if (showcases[rs]) { rs++; continue; }
          let re = rs;
          let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
          const refV = Boolean(ordered[rs].vertical);
          const refRot = ordered[rs].rot || 0;
          const expandBox = (wd) => {
            const bw = wd.vertical ? wd.drawH : wd.drawW;
            const bh = wd.vertical ? wd.drawW : wd.drawH;
            return [
              Math.min(bx0, wd.cx - bw * 0.5),
              Math.min(by0, wd.cy - bh * 0.5),
              Math.max(bx1, wd.cx + bw * 0.5),
              Math.max(by1, wd.cy + bh * 0.5)
            ];
          };
          [bx0, by0, bx1, by1] = expandBox(ordered[rs]);
          while (re + 1 < ordered.length && (re - rs + 1) < 5) {
            const nxt = ordered[re + 1];
            if (showcases[re + 1]) break;
            if (Boolean(nxt.vertical) !== refV || Math.abs((nxt.rot || 0) - refRot) > 0.2) break;
            if (nxt.startSec - ordered[re].startSec >= 0.28) break;
            if (nxt.startSec - ordered[rs].startSec > 1.15) break;
            const [nx0, ny0, nx1, ny1] = expandBox(nxt);
            if ((nx1 - nx0) > W * 0.86 || (ny1 - ny0) > btStageH * 0.72) break;
            bx0 = nx0; by0 = ny0; bx1 = nx1; by1 = ny1;
            re++;
          }
          if (re > rs) {
            const spanW = Math.max(80, bx1 - bx0);
            const spanH = Math.max(40, by1 - by0);
            const uW = refV ? spanH : spanW;
            const uH = refV ? spanW : spanH;
            const bCx = (bx0 + bx1) * 0.5;
            const bCy = (by0 + by1) * 0.5;
            const bZ = Math.max(0.96, Math.min(1.68, (W * 0.78) / uW, (btStageH * 0.62) / uH));
            const bLogZ = Math.log(bZ);
            for (let k = rs; k <= re; k++) {
              const p = poses[k];
              p.x += (bCx - p.x) * 0.66;
              p.y += (bCy - p.y) * 0.66;
              p.logZ = Math.min(p.logZ, p.logZ + (bLogZ - p.logZ) * 0.78);
              ordered[k]._targetZoom = Math.max(ordered[k]._targetZoom || 1, Math.exp(p.logZ));
              inRapidBurst[k] = true;
            }
          }
          rs = re + 1;
        }
      }

      // Context-aware Dutch tilt pass for non-showcase words (position, travel direction, tempo, verticality & frame safety)
      if (btUseTilt) {
        let prevRelTilt = 0;
        let prevSign = (lineIdx % 2 === 0) ? 1 : -1;
        for (let i = 0; i < ordered.length; i++) {
          if (showcases[i]) {
            const scEndRel = showcases[i].scTilt || 0;
            prevRelTilt = scEndRel;
            if (Math.abs(scEndRel) > 0.002) prevSign = scEndRel >= 0 ? 1 : -1;
            continue;
          }
          const wd = ordered[i];
          const pose = poses[i];
          const z = Math.exp(pose.logZ);
          const uprightW = Math.max(68, wd.drawW);
          const uprightH = Math.max(32, wd.drawH);
          const dtIn = i > 0 ? Math.max(0.08, wd.startSec - ordered[i - 1].startSec) : 1.0;
          const dtOut = i < ordered.length - 1 ? Math.max(0.08, ordered[i + 1].startSec - wd.startSec) : 1.0;
          const minEdgeDt = Math.min(dtIn, dtOut);
          const tempoTilt = hasTiming ? (0.30 + 0.70 * btSmooth01((minEdgeDt - 0.16) / (0.62 - 0.16))) : 1.0;
          const levelRot = wd.vertical ? -(wd.rot || (-Math.PI * 0.5)) : 0;

          let relTilt = 0;
          if (ordered.length === 1) {
            // Solo punchy line gets a confident alternating editorial tilt
            const heroSign = (lineIdx % 2 === 0) ? -1 : 1;
            const maxSolo = wd.vertical ? 2.6 : 4.2;
            const safeCap = calcSafeTiltMax(uprightW, uprightH, z, false, maxSolo);
            relTilt = heroSign * Math.min(maxSolo * BT_DEG * (0.72 + 0.28 * tempoTilt), safeCap);
          } else {
            const normX = Math.max(-1, Math.min(1, (wd.cx - btStageMidX) / Math.max(1, btInnerW * 0.5)));
            const travelX = i > 0 ? Math.max(-1, Math.min(1, (wd.cx - ordered[i - 1].cx) / Math.max(1, btInnerW * 0.75))) : 0;
            const dirScore = normX * 0.72 + travelX * 0.52;
            const nextIsSc = Boolean(showcases[i + 1]);

            let sign;
            let magDeg;
            if (Math.abs(dirScore) >= 0.16) {
              // Word on left tilts left (-deg), word on right tilts right (+deg)
              sign = dirScore < 0 ? -1 : 1;
              magDeg = 2.6 + Math.min(3.1, Math.abs(dirScore) * 2.9);
            } else if (nextIsSc && Math.abs(normX) < 0.22) {
              // Lean softly right right before a showcase word (which enters tilted left) for a pleasing swing
              sign = 1;
              magDeg = 3.2;
            } else {
              // Centered stacked words alternate subtly so the frame stays alive
              sign = -prevSign;
              magDeg = 2.5 + ((i + lineIdx) % 2) * 0.85;
            }

            if (wd.vertical) {
              // Keep 90deg vertical spine reads crisp with a restrained editorial twist
              const vMul = btOrientMode === 'vertical' ? 0.46 : 0.54;
              magDeg = Math.min(3.0, magDeg * vMul);
            }
            const safeCap = calcSafeTiltMax(uprightW, uprightH, z, false, wd.vertical ? 3.0 : 5.8);
            relTilt = sign * Math.min(magDeg * BT_DEG * tempoTilt, safeCap);

            // Prevent adjacent words from locking on the exact same angle (keeps camera breathing)
            if (i > 0 && Math.abs(relTilt - prevRelTilt) < 1.05 * BT_DEG && tempoTilt > 0.52) {
              const nudged = relTilt * 0.52 - sign * 0.4 * BT_DEG;
              relTilt = Math.abs(nudged - prevRelTilt) > Math.abs(relTilt - prevRelTilt) ? nudged : -relTilt * 0.72;
            }
            // Cap per-step swing on rapid-fire beats so quick lyrics never feel jerky
            if (i > 0 && dtIn < 0.36 && !wd.vertical && !ordered[i - 1].vertical) {
              const maxSwing = (3.4 + btSmooth01((dtIn - 0.14) / 0.22) * 2.6) * BT_DEG;
              const diff = relTilt - prevRelTilt;
              if (Math.abs(diff) > maxSwing) relTilt = prevRelTilt + Math.sign(diff) * maxSwing;
            }
            relTilt = Math.max(-safeCap, Math.min(safeCap, relTilt));
          }

          if (inRapidBurst[i]) relTilt *= 0.58;
          pose.rot = levelRot + relTilt;
          prevRelTilt = relTilt;
          if (Math.abs(relTilt) > 0.002) prevSign = relTilt >= 0 ? 1 : -1;
        }
      }

      const segments = [];
      const wideWindows = [];
      const introStart = Math.max(0, ordered[0].startSec - 0.08);
      let lastPoseSeg = null;
      let prevBigRotEnd = introStart;
      let prevBigRotTailQ = 0;
      const normAngle = (a) => {
        let r = a;
        while (r > Math.PI) r -= Math.PI * 2;
        while (r < -Math.PI) r += Math.PI * 2;
        return r;
      };

      // Push pose delta; keep X/Y/logZ beat-locked and when Putaran Smooth is active, widen ONLY the 90deg rotation keyframes around peak velocity (same exact curve & full angle!)
      const pushDelta = (fromPose, toPose, tStart, tEnd, easeFn, opts = null) => {
        const dur = Math.max(0.08, tEnd - tStart);
        const dx = toPose.x - fromPose.x;
        const dy = toPose.y - fromPose.y;
        const dLogZ = toPose.logZ - fromPose.logZ;
        const dRot = normAngle(toPose.rot - fromPose.rot);
        const isBig = Math.abs(dRot) > 0.35;

        if (!isBig || btSoft === 0) {
          const seg = { dx, dy, dLogZ, dRot, tStart, tEnd: tStart + dur, easeFn };
          segments.push(seg);
          lastPoseSeg = seg;
          return seg;
        }

        const xySeg = { dx, dy, dLogZ, dRot: 0, tStart, tEnd: tStart + dur, easeFn };
        segments.push(xySeg);
        lastPoseSeg = xySeg;

        const isEnd = Boolean(opts?.isEnd);
        const cm = BT_CURVE_META.get(easeFn) || { peakX: 0.5, peakSlope: 2.0, x05: 0.16, x95: 0.84 };
        const isSteep = cm.peakSlope > 3.0;
        const targetDegPerSec = btSoft === 2
          ? (isEnd ? 210 : (isSteep ? 265 : 185))
          : (isEnd ? 280 : (isSteep ? 340 : 235));
        const maxDurCap = btSoft === 2
          ? (isSteep ? (isEnd ? 1.65 : 1.50) : 1.24)
          : (isSteep ? (isEnd ? 1.32 : 1.18) : 0.96);
        const minScale = btSoft === 2 ? 1.36 : 1.18;
        const rawWant = (Math.abs(dRot) * cm.peakSlope) / (targetDegPerSec * BT_DEG);
        const wantDur = Math.max(dur, Math.min(maxDurCap, Math.max(dur * minScale, rawWant)));

        const anchorT = tStart + dur * cm.peakX;
        let rStart = anchorT - wantDur * cm.peakX;
        let rEnd = rStart + wantDur;

        // Overlap gently inside the previous rotation curve's quiet <5% braking tail
        const allowPrevOv = Math.max(0.14, Math.min(0.32, prevBigRotTailQ + wantDur * cm.x05 * 0.45));
        const minStart = Math.max(introStart, prevBigRotEnd - allowPrevOv);
        const nextLeadQ = Math.min(0.26, wantDur * (1 - cm.x95) * 0.65);
        const hardCapEnd = (opts?.nextTurnsBig && Number.isFinite(opts?.nextBeat))
          ? Math.min(lineHardEnd, Math.max(anchorT + 0.16, opts.nextBeat + nextLeadQ))
          : Math.min(lineHardEnd, Number.isFinite(opts?.maxRotEnd) ? opts.maxRotEnd : lineHardEnd);
        const maxEnd = Math.max(minStart + 0.22, hardCapEnd);

        // Keep peak velocity anchored near the beat (limit sideways slide when clamping to boundaries)
        const maxSlide = Math.min(0.14, dur * 0.24);
        if (rEnd > maxEnd) {
          rStart -= Math.min(rEnd - maxEnd, maxSlide);
          rEnd = maxEnd;
        }
        if (rStart < minStart) {
          rEnd = Math.min(maxEnd, rEnd + Math.min(minStart - rStart, maxSlide));
          rStart = minStart;
        }
        rStart = Math.max(introStart, Math.min(rStart, lineHardEnd - 0.08));
        rEnd = Math.max(rStart + 0.08, Math.min(lineHardEnd, rEnd));

        segments.push({ dx: 0, dy: 0, dLogZ: 0, dRot, tStart: rStart, tEnd: rEnd, easeFn });
        prevBigRotEnd = rEnd;
        prevBigRotTailQ = (rEnd - rStart) * (1 - cm.x95);
        return xySeg;
      };

      // Gentle continuous camera drift used when Zoom Out Akhir is OFF so long holds never freeze dead
      const makeHoldDriftPose = (wd, fromPose, spanSec, dirSign) => {
        const fromZ = Math.exp(fromPose.logZ);
        const maxSafeZ = Math.min(
          2.68,
          (W * 0.90) / Math.max(68, wd.drawW),
          (btStageH * 0.84) / Math.max(32, wd.drawH)
        );
        const wantStep = Math.min(0.11, Math.max(0.035, spanSec * 0.052));
        const targetZ = (maxSafeZ >= fromZ * 1.035)
          ? Math.min(maxSafeZ, fromZ * (1 + wantStep))
          : Math.max(0.92, fromZ * (1 - Math.min(0.045, wantStep * 0.6)));
        let dRot = 0;
        if (btUseTilt) {
          const levelRot = wd.vertical ? -(wd.rot || (-Math.PI * 0.5)) : 0;
          const curRel = fromPose.rot - levelRot;
          const step = Math.min(0.024, spanSec * 0.013);
          const maxRel = (wd.vertical ? 3.8 : 7.0) * BT_DEG;
          const prefSign = Math.abs(curRel) > maxRel * 0.62 ? -Math.sign(curRel) : (dirSign >= 0 ? 1 : -1);
          const nextRel = Math.max(-maxRel, Math.min(maxRel, curRel + prefSign * step));
          dRot = nextRel - curRel;
        }
        return {
          x: fromPose.x,
          y: fromPose.y,
          logZ: Math.log(targetZ),
          rot: fromPose.rot + dRot
        };
      };

      const w0 = ordered[0];
      const w0End = Math.max(w0.endSec, w0.startSec + 0.14);
      const w1 = ordered[1];
      const sc0 = showcases[0];
      const p0Target = poses[0];
      const p0Zoom = Math.exp(p0Target.logZ);

      // Keyframe 1: Smooth intro zoom-out revealing word 1 (vertical first word starts already locked at 90deg!)
      const introZoom = sc0
        ? Math.max(p0Zoom * 1.12, Math.min(2.70, p0Zoom * 1.22))
        : (ordered.length === 1
          ? Math.min(2.88, Math.max(2.10, p0Zoom * 1.48))
          : Math.max(p0Zoom * 1.18, Math.min(2.75, Math.max(1.48, p0Zoom * 1.28))));
      const base = {
        x: sc0 ? (p0Target.x + (btStageMidX - p0Target.x) * 0.22) : (btStageMidX + (p0Target.x - btStageMidX) * 0.15),
        y: sc0 ? (p0Target.y + (btStageMidY - p0Target.y) * 0.22) : (btStageMidY + (p0Target.y - btStageMidY) * 0.15),
        logZ: Math.log(introZoom),
        rot: w0.vertical
          ? p0Target.rot
          : (sc0
            ? (p0Target.rot * 0.42)
            : (ordered.length === 1 && btUseTilt
              ? Math.max(-7.2 * BT_DEG, Math.min(7.2 * BT_DEG, p0Target.rot * 1.6))
              : (p0Target.rot * 0.30)))
      };
      const firstGap = w1 ? Math.max(0.24, w1.startSec - w0.startSec) : Math.max(0.50, w0End - w0.startSec);
      const baseIntroDur = sc0
        ? Math.max(0.28, Math.min(0.48, firstGap * 0.55))
        : Math.max(0.36, Math.min(1.05, firstGap * 0.78));
      const introDur = (ordered.length === 1 && !btUseEndZoomOut && !sc0)
        ? Math.max(baseIntroDur, Math.min(1.30, (lineHardEnd - introStart) * 0.65))
        : baseIntroDur;
      pushDelta(base, p0Target, introStart, introStart + introDur, BT_EASE_OUT);

      let accPose = p0Target;
      let prevSweepEnd = -Infinity;
      if (sc0) {
        pushDelta(sc0.startPose, sc0.endPose, sc0.sweepStart, sc0.sweepEnd, BT_EASE_IN_OUT);
        accPose = sc0.endPose;
        prevSweepEnd = sc0.sweepEnd;
      }
      // Keyframes 2..N: Additive overlapping word-to-word transitions
      for (let i = 1; i < ordered.length; i++) {
        const prevW = ordered[i - 1];
        const prevEnd = Math.max(prevW.endSec, prevW.startSec + 0.10);
        const curW = ordered[i];
        const curEnd = Math.max(curW.endSec, curW.startSec + 0.12);
        const nextW = ordered[i + 1];
        const isLast = i === ordered.length - 1;
        const targetPose = poses[i];
        const pauseGap = curW.startSec - prevEnd;

        const scCur = showcases[i];
        const prevSc = showcases[i - 1];
        // Long mid-line pause: smooth zoom-out if enabled, otherwise subtle continuous drift
        if (pauseGap >= 0.95) {
          const afterPrevAt = prevSc ? (prevSweepEnd - 0.14) : -Infinity;
          if (btUseEndZoomOut) {
            const pStart = Math.max(prevW.startSec + 0.08, prevEnd - 0.12, afterPrevAt);
            const availPause = curW.startSec - 0.10 - pStart;
            if (availPause >= 0.36) {
              const pDur = Math.max(0.36, Math.min(0.95, availPause * 0.62));
              const pEnd = pStart + pDur;
              pushDelta(accPose, btWidePose, pStart, pEnd, BT_EASE_IN, { isEnd: true, maxRotEnd: curW.startSec - 0.04 });
              const fiStart = pStart + pDur * 0.42;
              const fiEnd = Math.max(fiStart + 0.18, pEnd);
              const foEnd = Math.max(fiEnd + 0.06, curW.startSec - 0.02);
              const foStart = Math.max(fiEnd, foEnd - 0.30);
              wideWindows.push({ fiStart, fiEnd, foStart, foEnd });
              accPose = btWidePose;
            }
          } else {
            const dStart = Math.max(prevW.startSec + 0.16, prevEnd - 0.08, afterPrevAt);
            const dEnd = curW.startSec - 0.12;
            if (dEnd - dStart >= 0.35) {
              const driftPose = makeHoldDriftPose(prevW, accPose, dEnd - dStart, ((lineIdx + i) % 2 === 0) ? 1 : -1);
              pushDelta(accPose, driftPose, dStart, dEnd, BT_EASE_DRIFT);
              accPose = driftPose;
            }
          }
        }

        const dtPrev = Math.max(0.18, curW.startSec - prevW.startSec);
        const dtNext = nextW ? Math.max(0.18, nextW.startSec - curW.startSec) : Math.max(0.32, curEnd - curW.startSec);
        const remainAfter = isLast ? Math.max(0, lineHardEnd - curW.startSec) : dtNext;
        const isBigRot = Math.abs(normAngle(targetPose.rot - accPose.rot)) > 0.35;
        const nextTurnsBig = Boolean(nextW && Math.abs(normAngle(poses[i + 1].rot - targetPose.rot)) > 0.35);
        const rotOpts = (isBigRot && nextTurnsBig)
          ? { nextTurnsBig: true, nextBeat: nextW.startSec }
          : null;

        if (btEasingMode === 'relay') {
          // True Project 23.xml Ping-Pong Null Relay: next move starts inside 65%–84% braking tail of previous move
          const moveDist = Math.hypot(targetPose.x - accPose.x, targetPose.y - accPose.y);
          const isFarFast = moveDist > Math.hypot(W, btStageH) * 0.40 && dtPrev < 0.44;
          const curve = (isFarFast && !isBigRot)
            ? BT_AM_WHIP
            : BT_RELAY_CURVES[(i - 1 + lineIdx) % BT_RELAY_CURVES.length];
          const baseDur = Math.max(isBigRot ? 0.46 : 0.34, Math.min(1.42, dtPrev * 0.56 + dtNext * 0.52));
          let tStart = curW.startSec - baseDur * 0.47;
          const prevSeg = lastPoseSeg;
          if (prevSc && pauseGap < 0.95) {
            const afterSc = Math.max(curW.startSec - Math.max(0.20, dtPrev * 0.46), prevSweepEnd - 0.18);
            tStart = Math.max(tStart, afterSc);
          } else if (prevSeg && pauseGap < 0.95) {
            const prevDur = Math.max(0.08, prevSeg.tEnd - prevSeg.tStart);
            const ovFrac = BT_RELAY_OVERLAPS[(i - 1) % BT_RELAY_OVERLAPS.length];
            const ovMin = prevSeg.tStart + prevDur * 0.62;
            const ovMax = prevSeg.tStart + prevDur * 0.84;
            const ovAim = prevSeg.tStart + prevDur * ovFrac;
            if (tStart > ovMax) {
              tStart = ovMax;
            } else if (tStart < ovMin && dtPrev >= 0.48) {
              tStart = Math.min(ovMin, ovAim);
            }
          }
          let tail = Math.max(isBigRot ? 0.19 : 0.16, Math.min(0.86, baseDur * 0.53));
          if (isLast && !btUseEndZoomOut && !scCur && remainAfter > tail) {
            tail = Math.min(1.26, Math.max(tail, remainAfter * 0.64));
          } else if (scCur) {
            tail = Math.min(tail, 0.34);
          }
          const tEnd = Math.max(curW.startSec + tail, tStart + 0.22);
          pushDelta(accPose, targetPose, tStart, tEnd, curve, rotOpts);
        } else if (btEasingMode === 'ease-in-out') {
          // Anticipatory overlap: starts early & settles after so peak velocity of (0.78 0 0.27 1) at x=0.520 hits the beat
          const moveDist = Math.hypot(targetPose.x - accPose.x, targetPose.y - accPose.y);
          const isFarFast = moveDist > Math.hypot(W, btStageH) * 0.42 && dtPrev < 0.42;
          const minLead = (isBigRot || isFarFast) ? 0.18 : 0.15;
          const rawLead = Math.max(minLead, Math.min(0.88, dtPrev * (isFarFast ? 0.74 : 0.66)));
          const leadCap = (prevSc && pauseGap < 0.95)
            ? Math.max(0.18, dtPrev * 0.48)
            : Math.max(0.12, dtPrev * 0.84);
          const lead = Math.min(rawLead, leadCap);
          const baseTail = Math.max(isBigRot ? 0.17 : 0.14, Math.min(0.82, lead * (0.48 / 0.52)));
          // When Zoom Out Akhir is OFF (and not already showcasing), gently extend the last word's landing tail
          const tail = (isLast && !btUseEndZoomOut && !scCur && remainAfter > baseTail)
            ? Math.min(1.18, Math.max(baseTail, Math.min(lead * 1.24, remainAfter * 0.60)))
            : (scCur ? Math.min(baseTail, 0.34) : baseTail);
          pushDelta(accPose, targetPose, curW.startSec - lead, curW.startSec + tail, BT_EASE_IN_OUT, rotOpts);
        } else if (btEasingMode === 'spring') {
          let dur = Math.max(isBigRot ? 0.30 : 0.24, Math.min(0.62, dtNext * 0.68 + (isBigRot ? 0.06 : 0)));
          if (isLast && !btUseEndZoomOut && !scCur && remainAfter > dur) {
            dur = Math.max(dur, Math.min(0.80, remainAfter * 0.50));
          }
          if (scCur) dur = Math.min(dur, 0.36);
          const tStart = curW.startSec - 0.02;
          pushDelta(accPose, targetPose, tStart, tStart + dur, BT_SPRING, rotOpts);
        } else {
          // Ease out smooth (0.42 0 0 1, peak at x=0.245): snappy whip on beat, soft glide
          let dur = Math.max(isBigRot ? 0.32 : 0.26, Math.min(0.74, dtNext * 0.72 + (isBigRot ? 0.06 : 0)));
          if (isLast && !btUseEndZoomOut && !scCur && remainAfter > dur) {
            dur = Math.max(dur, Math.min(1.12, remainAfter * 0.65));
          }
          if (scCur) dur = Math.min(dur, 0.38);
          const tStart = curW.startSec - Math.min(0.08, dur * 0.14);
          pushDelta(accPose, targetPose, tStart, tStart + dur, BT_EASE_OUT, rotOpts);
        }
        accPose = targetPose;
        if (scCur) {
          pushDelta(scCur.startPose, scCur.endPose, scCur.sweepStart, scCur.sweepEnd, BT_EASE_IN_OUT);
          accPose = scCur.endPose;
          prevSweepEnd = scCur.sweepEnd;
        }
      }

      // Keyframe N+1: Smooth ending zoom-out if enabled, or silky continuous push-in drift if OFF
      const lastSc = showcases[ordered.length - 1];
      const availAfterStart = lineHardEnd - lastW.startSec;
      let hasEndZoomOut = false;
      if (btUseEndZoomOut) {
        if (availAfterStart >= 0.42) {
          let outStart = (btEasingMode === 'ease-in-out' || btEasingMode === 'relay')
            ? (lastW.startSec + (ordered.length === 1 ? Math.min(0.45, availAfterStart * 0.25) : 0.06))
            : Math.max(lastW.startSec + 0.08, lastEnd - Math.min(0.32, (lastEnd - lastW.startSec) * 0.45));
          if (lastSc) {
            const wantOut = prevSweepEnd - 0.22;
            outStart = Math.max(outStart, Math.min(wantOut, lineHardEnd - 0.36));
          }
          const maxOutDur = lineHardEnd - outStart;
          if (maxOutDur >= 0.32) {
            const outDur = Math.min(maxOutDur, Math.min(1.90, maxOutDur * 0.94));
            const outEnd = outStart + outDur;
            pushDelta(accPose, btWidePose, outStart, outEnd, BT_EASE_IN, { isEnd: true });
            const fiStart = outStart + outDur * 0.40;
            const fiEnd = Math.max(fiStart + 0.22, outEnd);
            wideWindows.push({ fiStart, fiEnd, foStart: Infinity, foEnd: Infinity });
            hasEndZoomOut = true;
          }
        }
      } else if (availAfterStart >= 0.35) {
        let driftStart = lastW.startSec + (ordered.length === 1 ? Math.min(0.28, availAfterStart * 0.22) : 0.10);
        if (lastSc) {
          driftStart = Math.max(driftStart, prevSweepEnd - 0.18);
        }
        const driftEnd = lineHardEnd - 0.02;
        if (driftEnd - driftStart >= 0.20) {
          const driftPose = makeHoldDriftPose(lastW, accPose, driftEnd - driftStart, (lineIdx % 2 === 0) ? 1 : -1);
          pushDelta(accPose, driftPose, driftStart, driftEnd, BT_EASE_DRIFT);
        }
      }

      // Continuity audit (Anti-PowerPoint rule): bridge any uncovered camera gap > 0.14s with a C1-smooth zero-net breathe
      const auditEnd = Math.max(introStart, lineHardEnd - 0.04);
      if (segments.length && auditEnd - introStart > 0.20) {
        const ivs = segments
          .map((s) => [s.tStart, s.tEnd])
          .sort((a, b) => a[0] - b[0]);
        let cursor = introStart;
        const bridges = [];
        for (let k = 0; k < ivs.length; k++) {
          const [a, b] = ivs[k];
          if (a > cursor + 0.14) bridges.push([cursor, Math.min(a, auditEnd)]);
          if (b > cursor) cursor = b;
        }
        if (auditEnd > cursor + 0.14) bridges.push([cursor, auditEnd]);
        for (let bi = 0; bi < bridges.length; bi++) {
          const [gs, ge] = bridges[bi];
          const span = ge - gs;
          if (span <= 0.14) continue;
          const midT = (gs + ge) * 0.5;
          const pad = Math.min(0.10, span * 0.28);
          const sign = ((lineIdx + bi) % 2 === 0) ? 1 : -1;
          const ampZ = Math.min(0.032, Math.max(0.014, span * 0.022));
          const ampR = btUseTilt ? (sign * Math.min(0.010, Math.max(0.004, span * 0.007))) : 0;
          segments.push({ dx: 0, dy: 0, dLogZ: ampZ, dRot: ampR, tStart: gs - 0.05, tEnd: midT + pad * 1.15, easeFn: BT_AM_SMOOTH });
          segments.push({ dx: 0, dy: 0, dLogZ: -ampZ, dRot: -ampR, tStart: midT - pad * 0.85, tEnd: ge + 0.05, easeFn: BT_AM_SMOOTH });
        }
      }

      return { base, segments, wideWindows, hasEndZoomOut };
    };

    const evalBentoWideBlend = (track, t) => {
      const wins = track?.wideWindows;
      if (!wins || !wins.length) return 0;
      let best = 0;
      for (let i = 0; i < wins.length; i++) {
        const w = wins[i];
        if (t <= w.fiStart || t >= w.foEnd) continue;
        let v = 1;
        if (t < w.fiEnd) {
          v = btSmooth01((t - w.fiStart) / Math.max(0.05, w.fiEnd - w.fiStart));
        } else if (t > w.foStart) {
          v = 1 - btSmooth01((t - w.foStart) / Math.max(0.05, w.foEnd - w.foStart));
        }
        if (v > best) best = v;
      }
      return best;
    };

    const evalBentoCameraTrack = (track, t) => {
      let x = track.base.x;
      let y = track.base.y;
      let logZ = track.base.logZ;
      let rot = track.base.rot;
      const segs = track.segments;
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
      return {
        x,
        y,
        zoom: Math.max(0.65, Math.min(2.90, Math.exp(logZ))),
        rot
      };
    };

    const btCameraTracks = isBentoTypeStyle && bentoTypeLayouts
      ? bentoTypeLayouts.map((ly, idx) => buildBentoCameraTrack(ly.words, idx))
      : null;

    let btCamX = btStageMidX;
    let btCamY = btStageMidY;
    let btCamZoom = bentoCamMode === 'static' ? 1.0 : 0.90;
    let btCamRot = 0;
    const btDimActiveStr = hexToRgba(th.text, 0.54);
    const btUnderBgStr = hexToRgba(th.accent, 0.22);
    const btTotalTimeStr = fmtClipTime(clipDur);
    const btLnTotStr = String(selectedSpanCount).padStart(2, '0');
    const btHudCov = isSq ? 46 : 52;
    const btHudBarY = H - btPadY - 36;
    const btHudFootY = H - btPadY - 12;
    const btWmSz = isSq ? 270 : 320;
    const btMaxSpriteScale = isMobile ? 1.85 : 2.35;
    const btMaxSpriteW = isMobile ? 768 : 1024;
    const btMaxSpriteH = isMobile ? 420 : 560;
    const btUseWordGlow = !isLight && !isMobile;
    const btShowBgNumber = false;

    let btHudCanvas = null;
    let btWmCanvas = null;
    let btWmCtx = null;
    let btWipeCanvas = null;
    let btWipeCtx = null;
    if (isBentoTypeStyle) {
      btHudCanvas = document.createElement('canvas');
      btHudCanvas.width = W;
      btHudCanvas.height = H;
      const hctx = btHudCanvas.getContext('2d');
      hctx.save();
      roundRectPath(hctx, btPadX, btPadY, btHudCov, btHudCov, 10);
      hctx.clip();
      if (coverImg) {
        const s = Math.max(btHudCov / coverImg.width, btHudCov / coverImg.height);
        const dw = coverImg.width * s;
        const dh = coverImg.height * s;
        hctx.drawImage(coverImg, btPadX + (btHudCov - dw) / 2, btPadY + (btHudCov - dh) / 2, dw, dh);
      } else {
        hctx.fillStyle = th.border;
        hctx.fillRect(btPadX, btPadY, btHudCov, btHudCov);
      }
      hctx.restore();
      const hudTx = btPadX + btHudCov + 14;
      const hudMaxW = W - btPadX - hudTx - 76;
      hctx.textAlign = 'left';
      hctx.textBaseline = 'top';
      hctx.fillStyle = th.text;
      hctx.font = `800 ${isSq ? 18 : 20}px "Syne", "Plus Jakarta Sans", sans-serif`;
      hctx.fillText(wrapCanvasText(hctx, track.t || 'Tanpa Judul', hudMaxW)[0] || '', hudTx, btPadY + 4);
      hctx.fillStyle = th.muted;
      hctx.font = `500 ${isSq ? 13 : 14}px "Space Grotesk", "Plus Jakarta Sans", sans-serif`;
      hctx.fillText(wrapCanvasText(hctx, track.a || 'NeyhraMusic', hudMaxW)[0] || '', hudTx, btPadY + (isSq ? 27 : 30));
      hctx.fillStyle = th.border;
      roundRectPath(hctx, btPadX, btHudBarY, btInnerW, 3, 1.5);
      hctx.fill();
      let brX = btPadX;
      if (brandIcon) {
        const iSz = 22;
        hctx.save();
        roundRectPath(hctx, brX, btHudFootY - iSz / 2, iSz, iSz, 6);
        hctx.clip();
        hctx.drawImage(brandIcon, brX, btHudFootY - iSz / 2, iSz, iSz);
        hctx.restore();
        brX += iSz + 9;
      }
      hctx.textAlign = 'left';
      hctx.textBaseline = 'middle';
      hctx.fillStyle = th.text;
      hctx.font = '800 14px "Syne", "Plus Jakarta Sans", sans-serif';
      hctx.fillText('NeyhraMusic', brX, btHudFootY);

      if (btShowBgNumber) {
        btWmCanvas = document.createElement('canvas');
        btWmCanvas.width = Math.ceil(btWmSz * 1.65);
        btWmCanvas.height = Math.ceil(btWmSz * 1.15);
        btWmCtx = btWmCanvas.getContext('2d');
      }

      btWipeCanvas = document.createElement('canvas');
      btWipeCanvas.width = 4;
      btWipeCanvas.height = 4;
      btWipeCtx = btWipeCanvas.getContext('2d');
    }

    const btBuildWordSprite = (wd) => {
      const targetZ = bentoCamMode === 'zoom' ? Math.max(1.0, (wd._targetZoom || 1.2) * 1.12) : 1.0;
      let s = Math.max(1.0, Math.min(btMaxSpriteScale, targetZ));
      const padLogic = Math.max(4, wd.fontSize * 0.045);
      const rawLw = wd.drawW + padLogic * 2;
      const rawLh = wd.drawH + padLogic * 2;
      const maxSw = wd._isShowcase ? (isMobile ? 960 : 1408) : btMaxSpriteW;
      if (rawLw * s > maxSw) s = maxSw / rawLw;
      if (rawLh * s > btMaxSpriteH) s = btMaxSpriteH / rawLh;
      s = Math.max(0.65, s);
      const sw = Math.max(2, Math.ceil(rawLw * s));
      const sh = Math.max(2, Math.ceil(rawLh * s));
      const lw = sw / s;
      const lh = sh / s;
      const padX = (sw - wd.drawW * s) * 0.5;
      const fontStr = `400 ${wd.fontSize}px ${BT_FONT_STACK}`;

      const fill = document.createElement('canvas');
      fill.width = sw;
      fill.height = sh;
      const fctx = fill.getContext('2d');
      fctx.save();
      fctx.translate(sw * 0.5, sh * 0.5);
      fctx.scale(s, s);
      fctx.font = fontStr;
      fctx.fillStyle = th.text;
      btDrawWordText(fctx, wd, 'fill');
      fctx.restore();

      const stroke = document.createElement('canvas');
      stroke.width = sw;
      stroke.height = sh;
      const sctx = stroke.getContext('2d');
      sctx.save();
      sctx.translate(sw * 0.5, sh * 0.5);
      sctx.scale(s, s);
      sctx.font = fontStr;
      sctx.strokeStyle = th.text;
      sctx.lineWidth = Math.max(1.1, wd.fontSize * 0.020);
      btDrawWordText(sctx, wd, 'stroke');
      sctx.restore();

      let glow = null;
      let glw = 0;
      let glh = 0;
      if (btUseWordGlow) {
        const gs = Math.max(0.18, Math.min(0.45, s * 0.35));
        const blurPx = Math.max(4, Math.round(20 * gs));
        const gpad = Math.ceil(blurPx * 2.2 + 4);
        const dwG = Math.max(2, Math.ceil(lw * gs));
        const dhG = Math.max(2, Math.ceil(lh * gs));
        const gw = dwG + gpad * 2;
        const gh = dhG + gpad * 2;
        glow = document.createElement('canvas');
        glow.width = gw;
        glow.height = gh;
        const gctx = glow.getContext('2d');
        gctx.shadowColor = th.accent;
        gctx.shadowBlur = blurPx;
        gctx.drawImage(fill, gpad, gpad, dwG, dhG);
        // Punch out inner core so only pure glyph-hugging accent bloom remains
        gctx.shadowBlur = 0;
        gctx.globalCompositeOperation = 'destination-out';
        gctx.drawImage(fill, gpad, gpad, dwG, dhG);
        gctx.globalCompositeOperation = 'source-over';
        glw = gw / gs;
        glh = gh / gs;
      }

      let blur = null;
      let blw = 0;
      let blh = 0;
      if (btUseMotionBlur) {
        const bs = Math.max(0.14, Math.min(0.28, s * 0.24));
        const bpad = 4;
        const dwB = Math.max(2, Math.ceil(lw * bs));
        const dhB = Math.max(2, Math.ceil(lh * bs));
        const bw = dwB + bpad * 2;
        const bh = dhB + bpad * 2;
        blur = document.createElement('canvas');
        blur.width = bw;
        blur.height = bh;
        const bctx = blur.getContext('2d');
        bctx.imageSmoothingEnabled = true;
        if ('imageSmoothingQuality' in bctx) bctx.imageSmoothingQuality = 'high';
        bctx.shadowColor = th.text;
        bctx.shadowBlur = 3;
        bctx.drawImage(fill, bpad, bpad, dwB, dhB);
        bctx.shadowBlur = 0;
        blw = bw / bs;
        blh = bh / bs;
      }

      return { fill, stroke, glow, blur, sw, sh, lw, lh, s, padX, glw, glh, blw, blh };
    };

    const btEnsureLineSprites = (layout) => {
      if (!layout || layout._spritesReady || !layout.words?.length) return;
      for (let i = 0; i < layout.words.length; i++) {
        if (!layout.words[i]._sp) layout.words[i]._sp = btBuildWordSprite(layout.words[i]);
      }
      layout._spritesReady = true;
    };

    const btReleaseLineSprites = (layout) => {
      if (!layout || !layout._spritesReady) return;
      for (let i = 0; i < layout.words.length; i++) {
        const sp = layout.words[i]._sp;
        if (sp) {
          sp.fill.width = 0;
          sp.stroke.width = 0;
          if (sp.glow) sp.glow.width = 0;
          if (sp.blur) sp.blur.width = 0;
          layout.words[i]._sp = null;
        }
      }
      layout._spritesReady = false;
    };

    const btReleaseAllSprites = () => {
      if (bentoTypeLayouts) {
        for (let i = 0; i < bentoTypeLayouts.length; i++) btReleaseLineSprites(bentoTypeLayouts[i]);
      }
      if (btWipeCanvas) btWipeCanvas.width = 0;
      if (btWmCanvas) btWmCanvas.width = 0;
      if (btHudCanvas) btHudCanvas.width = 0;
      if (kineticRowLayouts) {
        for (let i = 0; i < kineticRowLayouts.length; i++) krReleaseLineSprites(kineticRowLayouts[i]);
      }
      if (krHudCanvas) krHudCanvas.width = 0;
      if (mographSession) {
        try { mographSession.dispose?.(); } catch {}
        mographSession = null;
      }
    };

    const btTintSprite = (sp, srcCanvas, fillStyleOrGrad) => {
      const sw = sp.sw;
      const sh = sp.sh;
      if (btWipeCanvas.width < sw || btWipeCanvas.height < sh) {
        btWipeCanvas.width = Math.max(btWipeCanvas.width, sw);
        btWipeCanvas.height = Math.max(btWipeCanvas.height, sh);
      }
      btWipeCtx.globalCompositeOperation = 'source-over';
      btWipeCtx.clearRect(0, 0, sw, sh);
      btWipeCtx.drawImage(srcCanvas, 0, 0);
      btWipeCtx.globalCompositeOperation = 'source-in';
      btWipeCtx.fillStyle = fillStyleOrGrad;
      btWipeCtx.fillRect(0, 0, sw, sh);
      btWipeCtx.globalCompositeOperation = 'source-over';
      return btWipeCanvas;
    };

    let btLastLineIdx = -1;
    let btPrevLineIdx = -1;
    let btLineEnterAt = -999;
    let btLastLnLabelIdx = -1;
    let btCachedLnStr = '';
    let btCachedBgText = '';
    let btLastTimeSecInt = -1;
    let btCachedTimeStr = '';
    let btCachedTimeW = 68;
    let btPrevCamX = btStageMidX;
    let btPrevCamY = btStageMidY;
    let btPrevCamZ = 1.0;
    let btPrevCamR = 0;
    let btPrevEffZ = 1.0;
    let btCamVelValid = false;
    let btExitCamX = btStageMidX;
    let btExitCamY = btStageMidY;
    let btExitCamZ = 1.0;
    let btExitCamR = 0;
    let btExitCamValid = false;

    // Kinetic Row (Row blur-in + auto re-center + Trans overlap + LiveWaveform) setup
    const krPadX = isSq ? 44 : 48;
    const krPadY = isSq ? 40 : 48;
    const krInnerW = W - krPadX * 2;
    const krCovSz = isSq ? 48 : 54;
    const krStageTop = krPadY + krCovSz + (isSq ? 34 : 44);
    const krStageBottom = H - krPadY - (krUseWaveform ? (isSq ? 104 : 118) : (isSq ? 66 : 76));
    const krStageH = Math.max(180, krStageBottom - krStageTop);
    const krStageMidY = krStageTop + krStageH * 0.5;
    const krWaveY = H - krPadY - 64;
    const krBarY = H - krPadY - 32;
    const krFootY = H - krPadY - 12;
    let krHudCanvas = null;
    let krScanPattern = null;
    let kineticRowLayouts = null;
    let krCamTracks = null;
    if (isKineticRowStyle) {
      if (!btWipeCanvas) {
        btWipeCanvas = document.createElement('canvas');
        btWipeCanvas.width = 4;
        btWipeCanvas.height = 4;
        btWipeCtx = btWipeCanvas.getContext('2d');
      }
      if (!isLight && krUseBgTex) {
        const spC = document.createElement('canvas');
        spC.width = 4;
        spC.height = 4;
        const spCtx = spC.getContext('2d');
        spCtx.fillStyle = 'rgba(255,255,255,0.026)';
        spCtx.fillRect(0, 0, 4, 1);
        krScanPattern = ctx.createPattern(spC, 'repeat');
      }
      krHudCanvas = document.createElement('canvas');
      krHudCanvas.width = W;
      krHudCanvas.height = H;
      const kh = krHudCanvas.getContext('2d');
      kh.save();
      kh.shadowColor = isLight ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.45)';
      kh.shadowBlur = 20;
      kh.shadowOffsetY = 8;
      roundRectPath(kh, krPadX, krPadY, krCovSz, krCovSz, 12);
      kh.fillStyle = th.bg2;
      kh.fill();
      kh.restore();
      kh.save();
      roundRectPath(kh, krPadX, krPadY, krCovSz, krCovSz, 12);
      kh.clip();
      if (coverImg) {
        const s = Math.max(krCovSz / coverImg.width, krCovSz / coverImg.height);
        const dw = coverImg.width * s;
        const dh = coverImg.height * s;
        kh.drawImage(coverImg, krPadX + (krCovSz - dw) / 2, krPadY + (krCovSz - dh) / 2, dw, dh);
      } else {
        kh.fillStyle = th.border;
        kh.fillRect(krPadX, krPadY, krCovSz, krCovSz);
      }
      kh.restore();
      const tx = krPadX + krCovSz + 15;
      const maxTw = W - krPadX - tx - 72;
      kh.textAlign = 'left';
      kh.textBaseline = 'top';
      kh.fillStyle = th.text;
      kh.font = `700 ${isSq ? 19 : 21}px ${KR_FONT_STACK}`;
      kh.fillText(wrapCanvasText(kh, track.t || 'Tanpa Judul', maxTw)[0] || '', tx, krPadY + 5);
      kh.fillStyle = th.muted;
      kh.font = `500 ${isSq ? 13 : 14}px "Plus Jakarta Sans", sans-serif`;
      kh.fillText(wrapCanvasText(kh, track.a || 'NeyhraMusic', maxTw)[0] || '', tx, krPadY + (isSq ? 28 : 31));
      kh.fillStyle = th.border;
      roundRectPath(kh, krPadX, krBarY, krInnerW, 3, 1.5);
      kh.fill();
      let bx = krPadX;
      if (brandIcon) {
        kh.save();
        roundRectPath(kh, bx, krFootY - 11, 22, 22, 6);
        kh.clip();
        kh.drawImage(brandIcon, bx, krFootY - 11, 22, 22);
        kh.restore();
        bx += 31;
      }
      kh.textBaseline = 'middle';
      kh.fillStyle = th.text;
      kh.font = `700 14px ${KR_FONT_STACK}`;
      kh.fillText('NeyhraMusic', bx, krFootY);

      kineticRowLayouts = wrappedItems.map((it) => {
        ctx.save();
        ctx.font = `700 48px ${KR_FONT_STACK}`;
        const groupedMain = groupSyllableWords(it.timedWords, { uppercase: false, ctx, refText: String(it.text || '') });
        ctx.restore();
        const hasExplicitBg = Boolean(it.bgText && String(it.bgText).trim());
        const splitMain = tagAndSplitParenWords(groupedMain, !hasExplicitBg);
        const hasBgSrc = hasExplicitBg || splitMain.inlineBg.length > 0;
        const mainMaxH = (krUseBgVocal && hasBgSrc) ? Math.round((krStageH - 20) * 0.72) : (krStageH - 20);
        const lay = buildKineticRowLayout(ctx, splitMain.main, krInnerW - 24, mainMaxH, isSq, {
          sizeScale: krSizeScale,
          skipGroup: true,
          splitSyllables: krSplitSyl
        });
        lay.bgText = hasExplicitBg ? ensureParensText(it.bgText) : '';
        lay.bgLayout = null;
        if (hasBgSrc) {
          let bgGrouped;
          if (hasExplicitBg) {
            ctx.save();
            ctx.font = `italic 500 28px ${KR_FONT_STACK}`;
            bgGrouped = groupSyllableWords(it.bgTimedWords && it.bgTimedWords.length ? it.bgTimedWords : [{ text: it.bgText, startSec: it.lineStartSec, endSec: it.lineStartSec + 2.5 }], { uppercase: false, ctx, refText: String(it.bgText || '') });
            ctx.restore();
            if (!bgGrouped.length && it.bgText) {
              bgGrouped = String(it.bgText).trim().split(/\s+/).filter(Boolean).map((t) => ({ text: t, startSec: it.lineStartSec, endSec: it.lineStartSec + 2.0, syllables: null }));
            }
          } else {
            bgGrouped = splitMain.inlineBg;
          }
          const wrappedBg = wrapTokensInParens(bgGrouped);
          if (wrappedBg.length) {
            lay.bgLayout = buildKineticRowLayout(ctx, wrappedBg, krInnerW - 56, Math.max(54, Math.round((krStageH - 20) * 0.28)), isSq, {
              sizeScale: krSizeScale * 0.56,
              weight: '500',
              italic: true,
              isBg: true,
              minFont: 13,
              skipGroup: true,
              splitSyllables: krSplitSyl
            });
            lay.bgStartSec = wrappedBg[0].startSec;
          }
        }
        return lay;
      });
      // Build gentle continuous overlapping relay micro-camera per line (zero dead frames!)
      krCamTracks = kineticRowLayouts.map((lay, idx) => {
        const ws = (lay.camWords && lay.camWords.length ? lay.camWords : lay.words) || [];
        const baseRot = (idx % 2 === 0 ? -1 : 1) * 0.010;
        const base = { x: W * 0.5, y: krStageMidY + 8, logZ: Math.log(0.965), rot: baseRot };
        const segments = [];
        const hasNext = idx < activeEndIdx && wrappedItems[idx + 1];
        const nextLs = hasNext ? Number(wrappedItems[idx + 1].lineStartSec) : NaN;
        const hardEnd = (hasNext && Number.isFinite(nextLs)) ? (nextLs - 0.04) : (btClipEndSec - 0.02);
        const t0 = ws.length ? Math.max(0, ws[0].startSec - 0.06) : 0;
        let curX = base.x, curY = base.y, curLogZ = base.logZ, curRot = base.rot;
        const addMove = (nx, ny, nz, nr, ts, te, ez) => {
          segments.push({ dx: nx - curX, dy: ny - curY, dLogZ: nz - curLogZ, dRot: nr - curRot, tStart: ts, tEnd: Math.max(ts + 0.12, te), easeFn: ez });
          curX = nx; curY = ny; curLogZ = nz; curRot = nr;
        };
        const introEnd = t0 + 0.44;
        addMove(W * 0.5, krStageMidY, Math.log(1.01), 0, t0, introEnd, BT_AM_TAIL);
        for (let i = 1; i < ws.length; i++) {
          const prevSeg = segments[segments.length - 1];
          const pDur = prevSeg.tEnd - prevSeg.tStart;
          const wt = ws[i].startSec;
          const nxt = ws[i + 1] ? ws[i + 1].startSec : hardEnd;
          const dur = Math.max(0.42, Math.min(1.15, (nxt - wt) * 0.95));
          let ts = wt - dur * 0.35;
          const ovMax = prevSeg.tStart + pDur * 0.80;
          if (ts > ovMax) ts = ovMax;
          const frac = i / Math.max(1, ws.length - 1);
          const nz = Math.log(1.01 + frac * 0.075);
          const nr = ((i + idx) % 2 === 0 ? 1 : -1) * 0.011;
          const nx = W * 0.5 + ((i % 2 === 0) ? -7 : 7);
          const ny = krStageMidY - frac * 5;
          addMove(nx, ny, nz, nr, ts, Math.max(wt + 0.28, ts + dur), BT_RELAY_CURVES[i % BT_RELAY_CURVES.length]);
        }
        const lastSeg = segments[segments.length - 1];
        if (lastSeg && hardEnd > lastSeg.tEnd - 0.12) {
          addMove(W * 0.5, krStageMidY - 9, Math.log(Math.exp(curLogZ) + 0.032), (idx % 2 === 0 ? 1 : -1) * 0.008, lastSeg.tStart + (lastSeg.tEnd - lastSeg.tStart) * 0.72, hardEnd + 0.06, BT_AM_SMOOTH);
        }
        return { base, segments, wideWindows: [] };
      });
    }

    const krBuildWordSprite = (wd, fontStr, fontSize, { allowGlow = true } = {}) => {
      const s = isMobile ? 1.35 : 1.55;
      const pad = Math.max(6, Math.ceil(fontSize * 0.22));
      const lw = wd.w + pad * 2;
      const lh = fontSize * 1.38 + pad * 2;
      const sw = Math.max(2, Math.ceil(lw * s));
      const sh = Math.max(2, Math.ceil(lh * s));
      const padX = pad * s;

      const bake = (color) => {
        const c = document.createElement('canvas');
        c.width = sw;
        c.height = sh;
        const g = c.getContext('2d');
        g.scale(s, s);
        g.font = fontStr;
        g.fillStyle = color;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText(wd.text, pad, lh * 0.5);
        return c;
      };
      const fill = bake(th.text);

      let blur = null;
      let blw = 0;
      let blh = 0;
      if (krUseBlur) {
        const bs = 0.28;
        const bpad = 4;
        const dwB = Math.max(2, Math.ceil(lw * bs));
        const dhB = Math.max(2, Math.ceil(lh * bs));
        blur = document.createElement('canvas');
        blur.width = dwB + bpad * 2;
        blur.height = dhB + bpad * 2;
        const bctx = blur.getContext('2d');
        bctx.imageSmoothingEnabled = true;
        if ('imageSmoothingQuality' in bctx) bctx.imageSmoothingQuality = 'high';
        bctx.shadowColor = th.text;
        bctx.shadowBlur = 4;
        bctx.drawImage(fill, bpad, bpad, dwB, dhB);
        bctx.shadowBlur = 0;
        blw = blur.width / bs;
        blh = blur.height / bs;
      }

      let glow = null;
      let glw = 0;
      let glh = 0;
      if (btUseWordGlow && allowGlow) {
        const gs = 0.42;
        const gpad = 14;
        const dwG = Math.max(2, Math.ceil(lw * gs));
        const dhG = Math.max(2, Math.ceil(lh * gs));
        glow = document.createElement('canvas');
        glow.width = dwG + gpad * 2;
        glow.height = dhG + gpad * 2;
        const gctx = glow.getContext('2d');
        gctx.shadowColor = th.accent;
        gctx.shadowBlur = 7;
        gctx.drawImage(fill, gpad, gpad, dwG, dhG);
        gctx.shadowBlur = 0;
        gctx.globalCompositeOperation = 'destination-out';
        gctx.drawImage(fill, gpad, gpad, dwG, dhG);
        gctx.globalCompositeOperation = 'source-over';
        glw = glow.width / gs;
        glh = glow.height / gs;
      }
      return { fill, blur, glow, sw, sh, lw: sw / s, lh: sh / s, s, pad, padX, blw, blh, glw, glh };
    };

    const krEnsureLineSprites = (lay) => {
      if (!lay || lay._spritesReady) return;
      const bakeArr = (arr, defFont, defSz, allowGlow) => {
        if (!Array.isArray(arr)) return;
        for (let i = 0; i < arr.length; i++) {
          const wd = arr[i];
          if (!wd._sp) wd._sp = krBuildWordSprite(wd, wd.fontStr || defFont, wd.fontSize || defSz, { allowGlow: allowGlow && !wd.isParen });
        }
      };
      bakeArr(lay.words, lay.fontStr, lay.fontSize, true);
      if (krUseBgVocal && lay.bgLayout) {
        bakeArr(lay.bgLayout.words, lay.bgLayout.fontStr, lay.bgLayout.fontSize, false);
        lay.bgLayout._spritesReady = true;
      }
      lay._spritesReady = true;
    };
    const krReleaseLineSprites = (lay) => {
      if (!lay || !lay._spritesReady) return;
      const dropArr = (arr) => {
        if (!Array.isArray(arr)) return;
        for (let i = 0; i < arr.length; i++) {
          const sp = arr[i]._sp;
          if (sp) {
            sp.fill.width = 0;
            if (sp.blur) sp.blur.width = 0;
            if (sp.glow) sp.glow.width = 0;
            arr[i]._sp = null;
          }
        }
      };
      dropArr(lay.words);
      if (lay.bgLayout) {
        dropArr(lay.bgLayout.words);
        lay.bgLayout._spritesReady = false;
      }
      lay._spritesReady = false;
    };
    const KR_TRANS_MID_X = 0.522;
    const KR_TRANS_MID_Y = BT_EASE_IN_OUT(KR_TRANS_MID_X);
    let krLastLineIdx = -1;
    let krPrevLineIdx = -1;
    let krLineEnterAt = -999;
    let krExitEvalSec = 0;
    let krPrevCamX = W * 0.5;
    let krPrevCamY = krStageMidY;
    let krPrevEffZ = 1.0;
    let krPrevCamR = 0;
    let krPrevFloatX = 0;
    let krPrevFloatY = 0;
    let krCamValid = false;
    let krExitCamX = W * 0.5;
    let krExitCamY = krStageMidY;
    let krExitCamZ = 1.0;
    let krExitCamR = 0;
    let krExitFloatX = 0;
    let krExitFloatY = 0;
    let krExitCamValid = false;
    let krSmoothRms = 0.22;
    const krTransState = { phase: 'none', mode: krTransMode, swapT: -1, u: 0, offY: 0, scale: 1, alpha: 1, blurMix: 0 };

    // Fixed quotation mark: cleanly tucked into TOP-RIGHT of lyric stage (never overlaps lyrics!)
    if (cctx && st.showQuote) {
      cctx.save();
      cctx.textAlign = 'right';
      cctx.textBaseline = 'top';
      cctx.fillStyle = hexToRgba(th.text, isLight ? 0.08 : 0.09);
      cctx.font = '700 86px "Playfair Display", Georgia, serif';
      cctx.fillText('“', cardX + cardW - innerPad + 4, divY + 8);
      cctx.restore();
    }

    const footCenterY = cardY + cardH - (isSq ? 28 : 32);
    const icoSize = isSq ? 24 : 26;
    let brandX = headX;
    if (cctx) {
    if (brandIcon) {
      cctx.save();
      roundRectPath(cctx, headX, footCenterY - icoSize / 2, icoSize, icoSize, 7);
      cctx.clip();
      cctx.drawImage(brandIcon, headX, footCenterY - icoSize / 2, icoSize, icoSize);
      cctx.restore();
      cctx.save();
      roundRectPath(cctx, headX, footCenterY - icoSize / 2, icoSize, icoSize, 7);
      cctx.lineWidth = 1;
      cctx.strokeStyle = th.border;
      cctx.stroke();
      cctx.restore();
      brandX = headX + icoSize + 10;
    }
    cctx.save();
    cctx.textBaseline = 'middle';
    cctx.fillStyle = th.text;
    cctx.font = st.titleFont(isSq ? 15 : 16);
    cctx.fillText('NeyhraMusic', brandX, footCenterY);
    cctx.restore();
    }

    const freqBins = new Uint8Array(128);
    const vizBars = 36;
    const smoothBars = new Float32Array(vizBars);
    const peakCaps = new Float32Array(vizBars);
    let smoothBass = 0;

    // Build randomized / organic per-bar frequency mapping so bars bounce independently (non-symmetric)
    const activeBinSpan = Math.max(vizBars, Math.floor(freqBins.length * 0.62));
    const binPool = Array.from({ length: vizBars }, (_, idx) =>
      Math.min(freqBins.length - 1, Math.floor((idx / vizBars) * activeBinSpan))
    );
    for (let i = binPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = binPool[i];
      binPool[i] = binPool[j];
      binPool[j] = tmp;
    }
    const barProfiles = binPool.map((binIdx) => ({
      binIdx,
      gain: 0.72 + Math.random() * 0.56,
      speed: 3.4 + Math.random() * 5.2,
      phase: Math.random() * Math.PI * 2
    }));

    const lyricOffsetSec = (Number(lyricOffsetMs) || 0) / 1000;
    if (isMographStyle && mographBridge) {
      notify({ stage: 'audio', pct: 5, label: 'Menyiapkan tampilan video...' });
      mographSession = await mographBridge.createSession(styleId, {
        W, H, isSq, th, isLight, coverImg, brandIcon, track,
        items: wrappedItems.slice(activeStartIdx, activeEndIdx + 1),
        allItems: wrappedItems,
        activeStartIdx, activeEndIdx,
        clipStart, clipDur, hasTiming, wordSynced, isMobile,
        lyricOffsetSec, fadeIn, fadeOut,
        options: sceneOptions
      });
      if (signal?.aborted) {
        btReleaseAllSprites();
        throw Object.assign(new Error('Dibatalkan'), { name: 'AbortError' });
      }
    }
    function drawFrame(elapsedSec, rawAudioSec, dtSec = 1 / 60) {
      const absAudioSec = Math.max(0, rawAudioSec + lyricOffsetSec);
      const dtScale = Math.max(0.25, Math.min(3, dtSec * 60));
      const prog = Math.max(0, Math.min(1, elapsedSec / clipDur));
      const breathe = Math.sin(elapsedSec * 0.7) * 0.035;

      // 1. Fast GPU-prebaked Background (0ms filter cost per frame!)
      if (prebakedBlurBg) {
        const scale = Math.max(W / prebakedBlurBg.width, H / prebakedBlurBg.height) * (1.14 + breathe + smoothBass * 0.035);
        const dw = prebakedBlurBg.width * scale;
        const dh = prebakedBlurBg.height * scale;
        ctx.drawImage(prebakedBlurBg, (W - dw) / 2, (H - dh) / 2, dw, dh);
        ctx.fillStyle = cachedVigGrad;
        ctx.fillRect(0, 0, W, H);
      } else {
        ctx.fillStyle = cachedBgGrad;
        ctx.fillRect(0, 0, W, H);

        // Dual drifting ambient glow orbs (pre-baked radial sprite, 0 gradient allocs/frame)
        ctx.save();
        const orbX = W * (0.26 + 0.14 * Math.sin(elapsedSec * 0.45));
        const orbY = H * (0.20 + 0.08 * Math.cos(elapsedSec * 0.38));
        const r1 = 410 + smoothBass * 50;
        ctx.globalAlpha = isLight ? 0.05 : (0.09 + smoothBass * 0.06);
        ctx.drawImage(cachedOrbSprite, orbX - r1, orbY - r1, r1 * 2, r1 * 2);

        const orb2X = W * (0.78 - 0.10 * Math.cos(elapsedSec * 0.35));
        const orb2Y = H * (0.82 - 0.07 * Math.sin(elapsedSec * 0.42));
        ctx.globalAlpha = isLight ? 0.035 : 0.06;
        ctx.drawImage(cachedOrbSprite, orb2X - 360, orb2Y - 360, 720, 720);
        ctx.restore();
      }

      // 1.5 Update FFT bass & spectrum early so Bento Kinetic & all styles share smooth beat reactivity
      if (liveAnalyser) liveAnalyser.getByteFrequencyData(freqBins);
      let bassSumEarly = 0;
      for (let b = 0; b < 6; b++) bassSumEarly += freqBins[b] || 0;
      const rawBassEarly = (bassSumEarly / (6 * 255));
      smoothBass += (rawBassEarly - smoothBass) * (1 - Math.pow(1 - 0.22, dtScale));

      // ==================== MODULAR MOGRAPH SCENES ====================
      if (isMographStyle && mographSession) {
        mographSession.draw(ctx, { elapsedSec, absAudioSec, dtSec, dtScale, prog, bass: smoothBass, freqBins });
        let fadeDarkMG = 0;
        if (fadeIn > 0.01 && elapsedSec < fadeIn) {
          const ft = Math.max(0, Math.min(1, elapsedSec / fadeIn));
          fadeDarkMG = Math.max(fadeDarkMG, 0.5 * (1 + Math.cos(Math.PI * ft)));
        }
        if (fadeOut > 0.01 && elapsedSec > clipDur - fadeOut) {
          const ft = Math.max(0, Math.min(1, (elapsedSec - (clipDur - fadeOut)) / fadeOut));
          fadeDarkMG = Math.max(fadeDarkMG, 0.5 * (1 - Math.cos(Math.PI * ft)));
        }
        if (fadeDarkMG > 0.002) {
          ctx.fillStyle = isLight ? `rgba(244,239,230,${fadeDarkMG.toFixed(4)})` : `rgba(0,0,0,${fadeDarkMG.toFixed(4)})`;
          ctx.fillRect(0, 0, W, H);
        }
        return;
      }

      // ==================== BENTO TYPE (FRAMELESS 2D + DIAM / ENHANCED AUTO ZOOM) ====================
      if (isBentoTypeStyle && bentoTypeLayouts) {
        let activeIdx = activeStartIdx;
        if (hasTiming) {
          for (let i = activeStartIdx; i <= activeEndIdx; i++) {
            if (absAudioSec >= (Number(wrappedItems[i].lineStartSec) || 0) - 0.08) {
              activeIdx = i;
            }
          }
        } else {
          activeIdx = Math.min(activeEndIdx, activeStartIdx + Math.floor(prog * selectedSpanCount));
        }

        if (activeIdx !== btLastLineIdx) {
          if (btLastLineIdx >= 0 && btCamVelValid) {
            btExitCamX = btPrevCamX;
            btExitCamY = btPrevCamY;
            btExitCamZ = btPrevEffZ;
            btExitCamR = btPrevCamR;
            btExitCamValid = true;
          } else {
            btExitCamValid = false;
          }
          const evictedIdx = btPrevLineIdx;
          btPrevLineIdx = btLastLineIdx;
          btLastLineIdx = activeIdx;
          btLineEnterAt = elapsedSec;
          btCamVelValid = false;
          if (evictedIdx >= 0 && evictedIdx !== activeIdx && evictedIdx !== btPrevLineIdx) {
            btReleaseLineSprites(bentoTypeLayouts[evictedIdx]);
          }
          btEnsureLineSprites(bentoTypeLayouts[activeIdx]);
        }
        const lineAgeSec = Math.max(0, elapsedSec - btLineEnterAt);
        const lineIntroP = Math.min(1, lineAgeSec / 0.22);
        if (btPrevLineIdx >= 0 && lineAgeSec >= 0.28 && btPrevLineIdx !== activeIdx) {
          btReleaseLineSprites(bentoTypeLayouts[btPrevLineIdx]);
        }

        const layout = bentoTypeLayouts[activeIdx] || bentoTypeLayouts[0];
        if (layout && !layout._spritesReady) btEnsureLineSprites(layout);
        const prevLayout = (btPrevLineIdx >= 0 && lineAgeSec < 0.26) ? bentoTypeLayouts[btPrevLineIdx] : null;
        const words = layout?.words || [];

        // Find active word & detect silent pause / last-word release for cinematic zoom-out
        let activeWord = null;
        let activeWordIdx = -1;
        for (let i = 0; i < words.length; i++) {
          const wd = words[i];
          if (absAudioSec >= wd.startSec - 0.04) {
            activeWord = wd;
            activeWordIdx = i;
          }
        }
        const btTrack = btCameraTracks?.[activeIdx] || btCameraTracks?.[0];
        const wideBlend = (bentoCamMode === 'zoom' && btTrack)
          ? evalBentoWideBlend(btTrack, absAudioSec)
          : 0;

        if (bentoCamMode === 'zoom' && btTrack) {
          const camPose = evalBentoCameraTrack(btTrack, absAudioSec);
          btCamX = camPose.x;
          btCamY = camPose.y;
          btCamZoom = camPose.zoom;
          btCamRot = camPose.rot;
        } else {
          btCamX = btStageMidX;
          btCamY = btStageMidY;
          btCamZoom = 1.0;
          btCamRot = 0;
        }

        const effectiveZoom = btCamZoom + (bentoCamMode === 'zoom' ? smoothBass * 0.030 : smoothBass * 0.014);
        const safeBtDt = Math.max(1 / 120, Math.min(0.08, dtSec));
        let btVelX = 0;
        let btVelY = 0;
        let btCamSpeed = 0;
        if (btCamVelValid && bentoCamMode === 'zoom') {
          btVelX = (btCamX - btPrevCamX) / safeBtDt;
          btVelY = (btCamY - btPrevCamY) / safeBtDt;
          const btVelZ = Math.abs(btCamZoom - btPrevCamZ) / safeBtDt;
          const btVelR = Math.abs(btCamRot - btPrevCamR) / safeBtDt;
          btCamSpeed = Math.hypot(btVelX, btVelY) * effectiveZoom + btVelZ * 260 + btVelR * 340;
        }
        btPrevCamX = btCamX;
        btPrevCamY = btCamY;
        btPrevCamZ = btCamZoom;
        btPrevCamR = btCamRot;
        btPrevEffZ = effectiveZoom;
        btCamVelValid = true;
        const btBlurK = (btUseMotionBlur && bentoCamMode === 'zoom') ? Math.max(0, Math.min(1, (btCamSpeed - 420) / 1500)) : 0;
        const introEase = evalBentoEase(lineIntroP, 'ease-out');
        // In Auto Zoom mode, the additive camera track drives the intro zoom-out; keep layer scale/slide neutral
        const lineSlideY = bentoCamMode === 'zoom' ? 0 : ((1 - introEase) * 14);
        const lineScaleIn = bentoCamMode === 'zoom' ? 1.0 : (0.95 + 0.05 * introEase);
        const lineFadeIn = (bentoCamMode === 'zoom' && btPrevLineIdx >= 0 && lineAgeSec < 0.16)
          ? btSmooth01(lineAgeSec / 0.16)
          : 1.0;

        // Update cached line label & pre-rendered giant watermark only when line changes
        if (activeIdx !== btLastLnLabelIdx) {
          btLastLnLabelIdx = activeIdx;
          const lnCur = String((activeIdx - activeStartIdx) + 1).padStart(2, '0');
          btCachedLnStr = `${lnCur} / ${btLnTotStr}`;
          btCachedBgText = layout?.bgText ? ensureParensText(layout.bgText).slice(0, 64) : '';
          if (btWmCtx && btWmCanvas) {
            btWmCtx.clearRect(0, 0, btWmCanvas.width, btWmCanvas.height);
            btWmCtx.font = `400 ${btWmSz}px "Archivo Black", "Syne", sans-serif`;
            btWmCtx.textAlign = 'center';
            btWmCtx.textBaseline = 'middle';
            btWmCtx.fillStyle = th.text;
            btWmCtx.fillText(lnCur, btWmCanvas.width * 0.5, btWmCanvas.height * 0.5);
          }
        }

        // Giant parallax line index watermark (disabled across all Bento Type themes via btShowBgNumber = false)
        if (btWmCanvas) {
          ctx.save();
          const paraX = (btStageMidX - btCamX) * 0.22;
          const paraY = (btStageMidY - btCamY) * 0.22;
          ctx.translate(btStageMidX + paraX, btStageMidY + paraY);
          if (Math.abs(btCamRot) > 0.0005) ctx.rotate(btCamRot * 0.18);
          ctx.globalAlpha = 0.032;
          ctx.drawImage(btWmCanvas, -btWmCanvas.width * 0.5, -btWmCanvas.height * 0.5);
          ctx.restore();
        }

        // Draw Clipped Frameless 2D Kinetic Typography Stage
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, btStageTop - 22, W, btStageH + 44);
        ctx.clip();

        // Tactile world-space Swiss dot grid that moves, zooms & rotates with the camera!
        ctx.save();
        ctx.translate(btStageMidX, btStageMidY);
        if (Math.abs(btCamRot) > 0.0005) ctx.rotate(btCamRot);
        ctx.scale(effectiveZoom, effectiveZoom);
        ctx.translate(-btCamX, -btCamY);
        if (btDotPattern) {
          // Shade only the visible viewport radius in world space (~7x fewer pixels than full-stage fill!)
          const viewHalf = Math.hypot(W * 0.5, (btStageH + 44) * 0.5) / Math.max(0.65, effectiveZoom) + 48;
          ctx.globalAlpha = 0.40 + 0.60 * lineFadeIn;
          ctx.fillStyle = btDotPattern;
          ctx.fillRect(btCamX - viewHalf, btCamY - viewHalf, viewHalf * 2, viewHalf * 2);
          ctx.globalAlpha = 1;
        }

        // Soft focused spotlight glow trailing the active camera point (pre-baked radial sprite)
        if (!isLight) {
          const spotR = 230 + smoothBass * 55;
          ctx.globalAlpha = activeWord ? (0.11 - 0.05 * wideBlend) : 0.06;
          ctx.drawImage(cachedOrbSprite, btCamX - spotR, btCamY - spotR, spotR * 2, spotR * 2);
          ctx.globalAlpha = 1;
        }
        ctx.restore();

        // Silky previous-line blur-dissolve rendered in its OWN exiting camera pose (zero teleport on line swap!)
        if (prevLayout && prevLayout.words?.length && btExitCamValid) {
          const exitE = BT_AM_MID(Math.max(0, Math.min(1, lineAgeSec / 0.26)));
          const exitAlpha = Math.pow(1 - exitE, 1.55) * 0.46;
          const exitScale = 1.0 + exitE * 0.085;
          if (exitAlpha > 0.008) {
            ctx.save();
            ctx.translate(btStageMidX, btStageMidY);
            if (Math.abs(btExitCamR) > 0.0005) ctx.rotate(btExitCamR);
            ctx.scale(btExitCamZ * exitScale, btExitCamZ * exitScale);
            ctx.translate(-btExitCamX, -btExitCamY);
            for (let pi = 0; pi < prevLayout.words.length; pi++) {
              const pwd = prevLayout.words[pi];
              const psp = pwd._sp;
              if (!psp) continue;
              ctx.save();
              ctx.translate(pwd.cx, pwd.cy);
              if (pwd.rot) ctx.rotate(pwd.rot);
              const sharpA = exitAlpha * (1 - exitE * 0.78);
              if (sharpA > 0.006) {
                ctx.globalAlpha = sharpA;
                ctx.drawImage(psp.fill, -psp.lw * 0.5, -psp.lh * 0.5, psp.lw, psp.lh);
              }
              if (btUseMotionBlur && psp.blur) {
                const blurA = exitAlpha * Math.min(1, 0.25 + exitE * 0.95);
                if (blurA > 0.006) {
                  ctx.globalAlpha = blurA;
                  ctx.drawImage(psp.blur, -psp.blw * 0.5, -psp.blh * 0.5, psp.blw, psp.blh);
                }
              }
              ctx.restore();
            }
            ctx.restore();
          }
        }

        // Main active Bento Type layer with camera transform + line intro motion
        ctx.save();
        ctx.translate(btStageMidX, btStageMidY + lineSlideY);
        if (Math.abs(btCamRot) > 0.0005) ctx.rotate(btCamRot);
        ctx.scale(effectiveZoom * lineScaleIn, effectiveZoom * lineScaleIn);
        ctx.translate(-btCamX, -btCamY);

        // Ultra-subtle interior Swiss hairline dividers + tight registration ticks (no word boxes!)
        if (btUseGrid && layout?.bounds) {
          const layGap = layout.gap || btGap;
          const chPad = Math.max(12, layGap + 6);
          const ruleLw = Math.max(0.75, 1.0 / Math.max(0.85, effectiveZoom));
          btDrawDividers(ctx, layout.dividers, th.text, ruleLw, (isLight ? 0.11 : 0.085) * lineFadeIn);
          drawSwissCrosshairs(
            ctx,
            layout.bounds.x - chPad,
            layout.bounds.y - chPad,
            layout.bounds.w + chPad * 2,
            layout.bounds.h + chPad * 2,
            th.text,
            7,
            (isLight ? 0.24 : 0.20) * lineFadeIn
          );
        }

        const activePopPeak = btDensityMode === 'tight' ? 1.018 : (btDensityMode === 'airy' ? 1.036 : 1.026);
        const idleLiftPx = btDensityMode === 'tight' ? 3.5 : (btDensityMode === 'airy' ? 6.0 : 4.5);
        const layGap = layout?.gap || btGap;

        for (let i = 0; i < words.length; i++) {
          const wd = words[i];
          const ws = wd.startSec;
          const we = Math.max(wd.endSec, ws + 0.08);
          const isUpcoming = absAudioSec < ws;
          const isDone = absAudioSec >= we;
          const isActiveWord = !isUpcoming && !isDone;
          const wp = isUpcoming ? 0 : (isDone ? 1 : evalWordSyllableProgress(wd, absAudioSec));
          const enterAge = absAudioSec - ws;
          const doneAge = Math.max(0, absAudioSec - we);
          const popDur = (btEasingMode === 'ease-in-out' || btEasingMode === 'relay') ? 0.24 : 0.20;
          const popT = Math.max(0, Math.min(1, enterAge / popDur));
          const popE = evalBentoEase(popT, btEasingMode === 'spring' ? 'spring' : 'ease-out');
          const doneScaleT = btSmooth01(doneAge / 0.20);
          let popScale = 0.95;
          let liftLocalY = idleLiftPx;
          if (!isUpcoming) {
            const baseScale = 0.88 + (activePopPeak - 0.88) * popE;
            const baseLift = idleLiftPx * (1 - Math.min(1.06, popE));
            if (isActiveWord) {
              popScale = baseScale + (popT >= 1 ? 0.012 * Math.sin(wp * Math.PI) : 0);
              liftLocalY = baseLift + (popT >= 1 ? -1.4 * Math.sin(wp * Math.PI) : 0);
            } else {
              popScale = baseScale + (1.0 - baseScale) * doneScaleT;
              liftLocalY = baseLift * (1 - doneScaleT);
            }
          }

          if (isUpcoming && btUpcomingMode === 'hidden') continue;
          const sp = wd._sp;
          if (!sp) continue;

          ctx.save();
          ctx.translate(wd.cx, wd.cy);
          if (wd.rot) ctx.rotate(wd.rot);
          if (liftLocalY) ctx.translate(0, liftLocalY);
          if (popScale !== 1) ctx.scale(popScale, popScale);
          const halfLw = sp.lw * 0.5;
          const halfLh = sp.lh * 0.5;

          if (isUpcoming) {
            if (btUpcomingMode === 'dim') {
              ctx.globalAlpha = (bentoCamMode === 'zoom' ? (isLight ? 0.11 : 0.10) : (isLight ? 0.14 : 0.13)) * lineFadeIn;
              ctx.drawImage(sp.fill, -halfLw, -halfLh, sp.lw, sp.lh);
            } else {
              ctx.globalAlpha = (bentoCamMode === 'zoom' ? (isLight ? 0.16 : 0.14) : (isLight ? 0.20 : 0.18)) * lineFadeIn;
              ctx.drawImage(sp.stroke, -halfLw, -halfLh, sp.lw, sp.lh);
            }
          } else if (isActiveWord) {
            // Expanding outline echo burst on word hit (first 0.24s) via cached stroke sprite
            if (btUseEcho && enterAge >= 0 && enterAge < 0.24) {
              const ep = enterAge / 0.24;
              const echoScale = 1.0 + ep * 0.16;
              btTintSprite(sp, sp.stroke, th.accent);
              ctx.save();
              ctx.scale(echoScale, echoScale);
              ctx.globalAlpha = (1 - ep) * (1 - ep) * 0.50 * lineFadeIn;
              ctx.drawImage(btWipeCanvas, 0, 0, sp.sw, sp.sh, -halfLw, -halfLh, sp.lw, sp.lh);
              ctx.restore();
            }

            // Zero-cost focus-pull (blur-in) + velocity-driven directional motion blur using cached low-res sp.blur
            if (btUseMotionBlur && sp.blur) {
              if (btBlurK > 0.02) {
                const cR = wd.rot ? Math.cos(-wd.rot) : 1;
                const sR = wd.rot ? Math.sin(-wd.rot) : 0;
                const lvx = btVelX * cR - btVelY * sR;
                const lvy = btVelX * sR + btVelY * cR;
                const lMag = Math.hypot(lvx, lvy);
                const streak = btBlurK * Math.min(24, 9 + (btCamSpeed - 420) * 0.008);
                const ox = lMag > 20 ? (lvx / lMag) * streak : 0;
                const oy = lMag > 20 ? (lvy / lMag) * streak : 0;
                ctx.globalAlpha = btBlurK * 0.24 * lineFadeIn;
                ctx.drawImage(sp.blur, -sp.blw * 0.5 + ox, -sp.blh * 0.5 + oy, sp.blw, sp.blh);
                if (!isMobile && btBlurK > 0.55) {
                  ctx.globalAlpha = btBlurK * 0.12 * lineFadeIn;
                  ctx.drawImage(sp.blur, -sp.blw * 0.5 + ox * 1.7, -sp.blh * 0.5 + oy * 1.7, sp.blw, sp.blh);
                }
              }
              if (enterAge >= 0 && enterAge < 0.16) {
                const fp = 1 - (enterAge / 0.16);
                ctx.globalAlpha = fp * fp * 0.34 * lineFadeIn;
                ctx.drawImage(sp.blur, -sp.blw * 0.5, -sp.blh * 0.5, sp.blw, sp.blh);
              }
            }

            // Pre-baked glyph-hugging outer glow halo (0 per-frame Gaussian blur!)
            if (sp.glow) {
              ctx.globalAlpha = 0.48 * (0.40 + 0.60 * wp) * lineFadeIn;
              ctx.drawImage(sp.glow, -sp.glw * 0.5, -sp.glh * 0.5, sp.glw, sp.glh);
            }

            // Smooth per-word left-to-right kinetic wipe highlight via reusable scratch canvas
            const inkPxW = wd.drawW * sp.s;
            const g0 = sp.padX - inkPxW * 0.02;
            const g1 = sp.padX + inkPxW * 1.02;
            const wGrad = btWipeCtx.createLinearGradient(g0, 0, g1, 0);
            const s0 = Math.max(0, wp - 0.10);
            const s1 = Math.min(1, wp + 0.10);
            wGrad.addColorStop(0, th.accent);
            if (s0 > 0) wGrad.addColorStop(s0, th.accent);
            if (s1 < 1) wGrad.addColorStop(s1, btDimActiveStr);
            wGrad.addColorStop(1, btDimActiveStr);
            btTintSprite(sp, sp.fill, wGrad);
            ctx.globalAlpha = lineFadeIn;
            ctx.drawImage(btWipeCanvas, 0, 0, sp.sw, sp.sh, -halfLw, -halfLh, sp.lw, sp.lh);

            // Crisp sweeping kinetic accent underline tucked cleanly inside the gap seam
            if (btUseUnderline) {
              const uH = Math.max(2, Math.min(4.2, layGap * 0.44));
              const uY = wd.drawH * 0.5 + Math.max(1.0, (layGap - uH) * 0.48);
              const uW = wd.drawW;
              ctx.fillStyle = btUnderBgStr;
              roundRectPath(ctx, -uW * 0.5, uY, uW, uH, uH * 0.5);
              ctx.fill();
              ctx.fillStyle = th.accent;
              roundRectPath(ctx, -uW * 0.5, uY, Math.max(uH, uW * wp), uH, uH * 0.5);
              ctx.fill();
            }
          } else {
            // Smoothly fade from active highlight to resting alpha, and gently brighten synced with zoom-out (zero blink!)
            const isFinalWord = i === words.length - 1;
            const wideAlpha = 0.36 + (0.88 - 0.36) * wideBlend;
            const restAlpha = bentoCamMode !== 'zoom'
              ? 0.88
              : (isFinalWord ? (btTrack?.hasEndZoomOut ? Math.max(0.76, wideAlpha) : 0.88) : wideAlpha);
            const dimT = btSmooth01(doneAge / 0.30);
            const doneAlpha = 1.0 + (restAlpha - 1.0) * dimT;
            const colT = btSmooth01(doneAge / 0.24);
            if (btUseMotionBlur && sp.blur && btBlurK > 0.08 && doneAge < 0.42) {
              const cR = wd.rot ? Math.cos(-wd.rot) : 1;
              const sR = wd.rot ? Math.sin(-wd.rot) : 0;
              const lvx = btVelX * cR - btVelY * sR;
              const lvy = btVelX * sR + btVelY * cR;
              const lMag = Math.hypot(lvx, lvy);
              const streak = btBlurK * Math.min(20, 8 + (btCamSpeed - 420) * 0.007);
              const ox = lMag > 20 ? (lvx / lMag) * streak : 0;
              const oy = lMag > 20 ? (lvy / lMag) * streak : 0;
              ctx.globalAlpha = btBlurK * 0.18 * doneAlpha * lineFadeIn;
              ctx.drawImage(sp.blur, -sp.blw * 0.5 + ox, -sp.blh * 0.5 + oy, sp.blw, sp.blh);
            }
            if (sp.glow && doneAge < 0.20) {
              const glowK = 1 - (doneAge / 0.20);
              ctx.globalAlpha = 0.48 * glowK * doneAlpha * lineFadeIn;
              ctx.drawImage(sp.glow, -sp.glw * 0.5, -sp.glh * 0.5, sp.glw, sp.glh);
            }
            ctx.globalAlpha = doneAlpha * lineFadeIn;
            if (colT < 0.995) {
              btTintSprite(sp, sp.fill, btMixAccentToText(colT));
              ctx.drawImage(btWipeCanvas, 0, 0, sp.sw, sp.sh, -halfLw, -halfLh, sp.lw, sp.lh);
            } else {
              ctx.drawImage(sp.fill, -halfLw, -halfLh, sp.lw, sp.lh);
            }
            if (btUseUnderline && doneAge < 0.20) {
              const uFade = 1 - btSmooth01(doneAge / 0.20);
              const uH = Math.max(2, Math.min(4.2, layGap * 0.44));
              const uY = wd.drawH * 0.5 + Math.max(1.0, (layGap - uH) * 0.48);
              ctx.globalAlpha = doneAlpha * uFade * lineFadeIn;
              ctx.fillStyle = th.accent;
              roundRectPath(ctx, -wd.drawW * 0.5, uY, wd.drawW, uH, uH * 0.5);
              ctx.fill();
            }
          }
          ctx.restore();
        }
        ctx.restore();
        ctx.restore();

        // Subtle background vocal subtitle pinned cleanly below stage if present
        if (btCachedBgText) {
          ctx.save();
          ctx.fillStyle = th.muted;
          ctx.globalAlpha = 0.78;
          ctx.font = '600 15px "Space Grotesk", "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(btCachedBgText, W * 0.5, btStageBottom + 12);
          ctx.restore();
        }

        // Single blit for static pre-baked Top + Bottom HUD (cover, title, artist, track bar, brand)
        if (btHudCanvas) ctx.drawImage(btHudCanvas, 0, 0);

        ctx.save();
        ctx.font = '700 12px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillStyle = th.muted;
        ctx.fillText(btCachedLnStr, W - btPadX, btPadY + 8);
        ctx.fillStyle = th.accent;
        ctx.beginPath();
        ctx.arc(W - btPadX - 4, btPadY + 32, 3.2 + smoothBass * 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Active progress bar fill
        roundRectPath(ctx, btPadX, btHudBarY, Math.max(6, btInnerW * prog), 3, 1.5);
        ctx.fill();

        // Timestamp (re-formatted & measured only once per second)
        const curSecInt = Math.floor(elapsedSec);
        if (curSecInt !== btLastTimeSecInt) {
          btLastTimeSecInt = curSecInt;
          btCachedTimeStr = `${fmtClipTime(elapsedSec)} / ${btTotalTimeStr}`;
          btCachedTimeW = ctx.measureText(btCachedTimeStr).width;
        }
        ctx.textBaseline = 'middle';
        ctx.fillStyle = th.muted;
        ctx.fillText(btCachedTimeStr, W - btPadX, btHudFootY);

        // Compact live 6-bar kinetic equalizer beside the timestamp
        const miniCount = 6;
        const miniW = 3;
        const miniGap = 3;
        const miniStartX = W - btPadX - btCachedTimeW - 14 - (miniCount * (miniW + miniGap));
        ctx.fillStyle = th.accent;
        for (let m = 0; m < miniCount; m++) {
          const prof = barProfiles[m % barProfiles.length];
          const val = Math.min(1, ((freqBins[prof.binIdx] || 0) / 255) * 0.8 + smoothBass * 0.35);
          const mh = Math.max(4, Math.round(4 + val * 14));
          ctx.globalAlpha = 0.45 + val * 0.55;
          roundRectPath(ctx, miniStartX + m * (miniW + miniGap), btHudFootY - mh / 2, miniW, mh, 1.5);
          ctx.fill();
        }
        ctx.restore();

        // Fade In / Fade Out curtain
        let fadeDarkBT = 0;
        if (fadeIn > 0.01 && elapsedSec < fadeIn) {
          const t = Math.max(0, Math.min(1, elapsedSec / fadeIn));
          fadeDarkBT = Math.max(fadeDarkBT, 0.5 * (1 + Math.cos(Math.PI * t)));
        }
        if (fadeOut > 0.01 && elapsedSec > clipDur - fadeOut) {
          const t = Math.max(0, Math.min(1, (elapsedSec - (clipDur - fadeOut)) / fadeOut));
          fadeDarkBT = Math.max(fadeDarkBT, 0.5 * (1 - Math.cos(Math.PI * t)));
        }
        if (fadeDarkBT > 0.002) {
          ctx.save();
          ctx.fillStyle = isLight ? `rgba(244,239,230,${fadeDarkBT.toFixed(4)})` : `rgba(0,0,0,${fadeDarkBT.toFixed(4)})`;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }
        return;
      }


      // ==================== KINETIC ROW (AUTO RE-CENTER + MIDPOINT EASE IN-OUT + BG VOCALS) ====================
      if (isKineticRowStyle && kineticRowLayouts) {
        const getKrSwapTime = (idx) => {
          if (hasTiming) {
            const it = wrappedItems[idx];
            const mainS = Number(it?.lineStartSec) || 0;
            const layI = kineticRowLayouts[idx];
            if (krUseBgVocal && it?.bgWords?.length && Number.isFinite(layI?.bgStartSec) && layI.bgStartSec < mainS) {
              const prevEnd = idx > activeStartIdx ? (Number(wrappedItems[idx - 1]?.lineStartSec) || 0) + 0.15 : 0;
              return Math.max(prevEnd, layI.bgStartSec) - 0.08;
            }
            return mainS - 0.08;
          }
          return clipStart + ((idx - activeStartIdx) / selectedSpanCount) * clipDur + btLyricOffsetSec;
        };
        const getKrSwapWindow = (idx) => {
          const swapT = getKrSwapTime(idx);
          const prevBound = idx - 1 > activeStartIdx ? getKrSwapTime(idx - 1) : (clipStart + btLyricOffsetSec);
          const nextBound = idx < activeEndIdx ? getKrSwapTime(idx + 1) : btClipEndSec;
          const maxPre = Math.max(0.08, (swapT - prevBound) * 0.42);
          const maxPost = Math.max(0.08, (nextBound - swapT) * 0.42);
          const maxDur = Math.min(krTransDurBase, maxPre / KR_TRANS_MID_X, maxPost / (1 - KR_TRANS_MID_X));
          const dur = Math.max(0.16, maxDur);
          const preDur = dur * KR_TRANS_MID_X;
          const postDur = dur * (1 - KR_TRANS_MID_X);
          return { swapT, dur, preDur, postDur, tStart: swapT - preDur, tEnd: swapT + postDur };
        };

        let activeIdx = activeStartIdx;
        if (hasTiming) {
          for (let i = activeStartIdx; i <= activeEndIdx; i++) {
            if (absAudioSec >= getKrSwapTime(i)) {
              activeIdx = i;
            }
          }
        } else {
          activeIdx = Math.min(activeEndIdx, activeStartIdx + Math.floor(prog * selectedSpanCount));
        }

        if (activeIdx !== krLastLineIdx) {
          if (krLastLineIdx >= 0 && krCamValid) {
            krExitCamX = krPrevCamX;
            krExitCamY = krPrevCamY;
            krExitCamZ = krPrevEffZ;
            krExitCamR = krPrevCamR;
            krExitFloatX = krPrevFloatX;
            krExitFloatY = krPrevFloatY;
            krExitCamValid = true;
          } else {
            krExitCamValid = false;
          }
          const evicted = krPrevLineIdx;
          krPrevLineIdx = krLastLineIdx;
          krLastLineIdx = activeIdx;
          krLineEnterAt = elapsedSec;
          krExitEvalSec = absAudioSec;
          if (evicted >= 0 && evicted !== activeIdx && evicted !== krPrevLineIdx) {
            krReleaseLineSprites(kineticRowLayouts[evicted]);
          }
          krEnsureLineSprites(kineticRowLayouts[activeIdx]);
          const lnCur = String((activeIdx - activeStartIdx) + 1).padStart(2, '0');
          btCachedLnStr = `${lnCur} / ${btLnTotStr}`;
          btCachedBgText = '';
        }

        const inWin = activeIdx > activeStartIdx ? getKrSwapWindow(activeIdx) : null;
        const outWin = activeIdx < activeEndIdx ? getKrSwapWindow(activeIdx + 1) : null;
        const tailDur = inWin ? Math.max(0.10, Math.min(0.18, inWin.postDur * 0.62)) : 0.14;
        const lineAge = Math.max(0, elapsedSec - krLineEnterAt);
        if (krPrevLineIdx >= 0 && lineAge >= tailDur + 0.04 && krPrevLineIdx !== activeIdx) {
          krReleaseLineSprites(kineticRowLayouts[krPrevLineIdx]);
        }

        const lay = kineticRowLayouts[activeIdx] || kineticRowLayouts[0];
        if (lay && !lay._spritesReady) krEnsureLineSprites(lay);
        const prevLay = (krPrevLineIdx >= 0 && lineAge < tailDur) ? kineticRowLayouts[krPrevLineIdx] : null;
        const krTrack = krUseCamera ? (krCamTracks?.[activeIdx] || krCamTracks?.[0]) : null;
        const cam = krTrack ? evalBentoCameraTrack(krTrack, absAudioSec) : { x: W * 0.5, y: krStageMidY, zoom: 1, rot: 0 };
        const floatX = krUseCamera ? Math.sin(elapsedSec * 1.15) * 3.5 : 0;
        const floatY = krUseCamera ? Math.cos(elapsedSec * 0.85) * 3.0 : 0;
        const effZoom = krUseCamera ? (cam.zoom + smoothBass * 0.018) : 1.0;

        krPrevCamX = cam.x;
        krPrevCamY = cam.y;
        krPrevEffZ = effZoom;
        krPrevCamR = cam.rot;
        krPrevFloatX = floatX;
        krPrevFloatY = floatY;
        krCamValid = true;

        // Compute midpoint-centered Ease In-Out transition (peak velocity & exact cut at KR_TRANS_MID_X)
        const krShiftPx = krTransMode === 'slide' ? 116 : (krTransMode === 'fade' ? 24 : 0);
        const krLogZSpan = krTransMode === 'zoom' ? 0.48 : (krTransMode === 'slide' ? 0.08 : 0.05);
        const krCutAlpha = krTransMode === 'fade' ? 0.38 : 0.48;
        let curOffY = 0;
        let curScale = 1.0;
        let curAlpha = 1.0;
        let curBlurMix = 0;
        krTransState.phase = 'none';
        krTransState.mode = krTransMode;
        krTransState.swapT = -1;
        krTransState.u = 0;
        krTransState.offY = 0;
        krTransState.scale = 1;
        krTransState.alpha = 1;
        krTransState.blurMix = 0;

        if (inWin && absAudioSec >= inWin.swapT && absAudioSec <= inWin.tEnd) {
          const u = Math.max(KR_TRANS_MID_X, Math.min(1, (absAudioSec - inWin.tStart) / inWin.dur));
          const e = BT_EASE_IN_OUT(u);
          const rem = 1 - e;
          const pIn = Math.max(0, Math.min(1, (e - KR_TRANS_MID_Y) / Math.max(1e-5, 1 - KR_TRANS_MID_Y)));
          curOffY = rem * krShiftPx;
          curScale = Math.exp(-rem * krLogZSpan);
          curAlpha = krCutAlpha + (1 - krCutAlpha) * pIn;
          curBlurMix = krUseBlur ? Math.pow(1 - pIn, 0.85) : 0;
          krTransState.phase = 'in';
          krTransState.swapT = inWin.swapT;
          krTransState.u = u;
          krTransState.offY = curOffY;
          krTransState.scale = curScale;
          krTransState.alpha = curAlpha;
          krTransState.blurMix = curBlurMix;
        } else if (outWin && absAudioSec >= outWin.tStart && absAudioSec < outWin.swapT) {
          const u = Math.max(0, Math.min(KR_TRANS_MID_X, (absAudioSec - outWin.tStart) / outWin.dur));
          const e = BT_EASE_IN_OUT(u);
          const pOut = Math.max(0, Math.min(1, e / Math.max(1e-5, KR_TRANS_MID_Y)));
          curOffY = -e * krShiftPx;
          curScale = Math.exp(e * krLogZSpan);
          curAlpha = 1 - (1 - krCutAlpha) * pOut;
          curBlurMix = krUseBlur ? Math.pow(pOut, 0.85) : 0;
          krTransState.phase = 'out';
          krTransState.swapT = outWin.swapT;
          krTransState.u = u;
          krTransState.offY = curOffY;
          krTransState.scale = curScale;
          krTransState.alpha = curAlpha;
          krTransState.blurMix = curBlurMix;
        }

        // Subtle scanlines on dark themes
        if (krScanPattern) {
          ctx.fillStyle = krScanPattern;
          ctx.fillRect(0, 0, W, H);
        }

        // Clipped kinetic stage
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, krStageTop - 16, W, krStageH + 32);
        ctx.clip();

        // World-space dot pattern driven by active camera
        if (btDotPattern) {
          ctx.save();
          ctx.translate(W * 0.5 + floatX, krStageMidY + floatY);
          if (Math.abs(cam.rot) > 0.0002) ctx.rotate(cam.rot);
          ctx.scale(effZoom, effZoom);
          ctx.translate(-cam.x, -cam.y);
          const vh = Math.hypot(W * 0.5, (krStageH + 32) * 0.5) / Math.max(0.75, effZoom) + 40;
          ctx.fillStyle = btDotPattern;
          ctx.fillRect(cam.x - vh, cam.y - vh, vh * 2, vh * 2);
          ctx.restore();
        }

        // Helper to render one row-group (main or synced background vocal) with exact auto re-centering
        const computeRowBlock = (blockLay, evalSec, isExiting, lineStartRef, isSwapEntry, isBgBlock) => {
          const rows = blockLay?.rows || [];
          if (!rows.length) return { rowProgs: [], visH: 0, revealFn: (w) => w.startSec };
          const enterDur = isBgBlock ? (blockLay.isSyllableMode ? 0.22 : 0.28) : (blockLay.isSyllableMode ? 0.26 : 0.32);
          const revealFn = (wd, ri, ci) => {
            if (!isBgBlock && ri === 0 && ci === 0 && Number.isFinite(lineStartRef)) {
              const lead = isSwapEntry ? 0.08 : 0.02;
              return Math.min(wd.startSec, Math.max(wd.startSec - 0.08, lineStartRef - lead));
            }
            return wd.startSec;
          };
          const rowProgs = rows.map((row, ri) => {
            let mx = 0;
            for (let ci = 0; ci < row.length; ci++) {
              const p = BT_EASE_OUT(Math.max(0, Math.min(1, (evalSec - revealFn(row[ci], ri, ci)) / enterDur)));
              if (p > mx) mx = p;
            }
            return isExiting ? (mx > 0.02 ? mx : 0) : mx;
          });
          let visH = 0;
          for (let ri = 0; ri < rows.length; ri++) {
            if (rowProgs[ri] > 0.001) visH += blockLay.lineH * rowProgs[ri];
          }
          return { rowProgs, visH, revealFn, enterDur };
        };

        const renderRowBlock = (blockLay, blk, startY, evalSec, baseAlpha, isExiting, exitP, transBlur, isBgBlock) => {
          const rows = blockLay.rows || [];
          let cursorY = startY;
          for (let ri = 0; ri < rows.length; ri++) {
            const rp = blk.rowProgs[ri];
            if (rp <= 0.001) continue;
            const row = rows[ri];
            const rowCenterY = cursorY + blockLay.lineH * 0.5 * rp;
            cursorY += blockLay.lineH * rp;

            const wProgs = row.map((wd, ci) => BT_EASE_OUT(Math.max(0, Math.min(1, (evalSec - blk.revealFn(wd, ri, ci)) / blk.enterDur))));
            let totalW = 0;
            for (let ci = 0; ci < row.length; ci++) {
              const p = wProgs[ci];
              if (p > 0.001) {
                const gapBefore = (ci > 0 && !row[ci].joinPrev) ? blockLay.gap : 0;
                totalW += row[ci].w * p + gapBefore * p;
              }
            }
            let cursorX = (W - totalW) * 0.5;
            for (let ci = 0; ci < row.length; ci++) {
              const wd = row[ci];
              const p = wProgs[ci];
              const gapBefore = (ci > 0 && !wd.joinPrev) ? blockLay.gap : 0;
              if (p > 0.001) cursorX += gapBefore * p;
              const wx = cursorX;
              if (p > 0.001) cursorX += wd.w * p;
              if (p <= 0.001 || !wd._sp) continue;
              const sp = wd._sp;
              const isSecondary = isBgBlock || Boolean(wd.isParen);
              const ty = isExiting ? 0 : (1 - p) * (isBgBlock ? 12 : (wd.joinPrev ? 14 : 20));
              const baseLineOff = (!isBgBlock && wd.isParen) ? blockLay.fontSize * 0.04 : 0;
              const sc = isExiting ? 1.0 : (0.90 + 0.10 * p);
              const secMul = isBgBlock ? 0.74 : (wd.isParen ? 0.78 : 1.0);
              const effBase = baseAlpha * secMul;

              ctx.save();
              ctx.translate(wx + wd.w * 0.5, rowCenterY + ty + baseLineOff);
              if (sc !== 1) ctx.scale(sc, sc);
              if (isExiting) {
                const blurA = Math.min(1, 0.55 + exitP * 0.45) * effBase;
                const sharpA = Math.max(0, 1 - exitP * 0.85) * effBase * 0.52;
                if (sharpA > 0.008) {
                  ctx.globalAlpha = sharpA;
                  ctx.drawImage(sp.fill, -sp.lw * 0.5, -sp.lh * 0.5, sp.lw, sp.lh);
                }
                if (krUseBlur && blurA > 0.008 && sp.blur) {
                  ctx.globalAlpha = blurA;
                  ctx.drawImage(sp.blur, -sp.blw * 0.5, -sp.blh * 0.5, sp.blw, sp.blh);
                }
              } else {
                const ws = wd.startSec;
                const we = Math.max(wd.endSec, ws + 0.10);
                const isDone = evalSec >= we;
                const isActiveW = !isDone && evalSec >= ws - 0.04;
                const wp = isDone ? 1 : evalWordSyllableProgress(wd, evalSec);
                const doneAge = Math.max(0, evalSec - we);
                const focusBk = (p < 0.99) ? (1 - p) * (1 - p) * 0.65 : 0;
                const totalBlur = krUseBlur ? Math.max(focusBk, transBlur * 0.72) : 0;
                const sharpMul = 1 - transBlur * 0.48;

                if (totalBlur > 0.008 && sp.blur) {
                  ctx.globalAlpha = Math.min(1, totalBlur) * p * effBase;
                  ctx.drawImage(sp.blur, -sp.blw * 0.5, -sp.blh * 0.5, sp.blw, sp.blh);
                }
                if (isActiveW) {
                  if (sp.glow) {
                    ctx.globalAlpha = 0.42 * (0.4 + 0.6 * wp) * p * effBase * sharpMul;
                    ctx.drawImage(sp.glow, -sp.glw * 0.5, -sp.glh * 0.5, sp.glw, sp.glh);
                  }
                  const inkW = wd.w * sp.s;
                  const g0 = sp.padX - inkW * 0.02;
                  const g1 = sp.padX + inkW * 1.02;
                  const wGrad = btWipeCtx.createLinearGradient(g0, 0, g1, 0);
                  const s0 = Math.max(0, wp - 0.12);
                  const s1 = Math.min(1, wp + 0.12);
                  wGrad.addColorStop(0, th.accent);
                  if (s0 > 0) wGrad.addColorStop(s0, th.accent);
                  if (s1 < 1) wGrad.addColorStop(s1, btDimActiveStr);
                  wGrad.addColorStop(1, btDimActiveStr);
                  btTintSprite(sp, sp.fill, wGrad);
                  ctx.globalAlpha = p * effBase * sharpMul;
                  ctx.drawImage(btWipeCanvas, 0, 0, sp.sw, sp.sh, -sp.lw * 0.5, -sp.lh * 0.5, sp.lw, sp.lh);
                  if (krUseUnderline && !isSecondary) {
                    ctx.fillStyle = th.accent;
                    ctx.globalAlpha = 0.85 * p * baseAlpha * sharpMul;
                    roundRectPath(ctx, -wd.w * 0.5, blockLay.fontSize * 0.54, Math.max(4, wd.w * wp), 3, 1.5);
                    ctx.fill();
                  }
                } else if (!isDone) {
                  // Gliding in slightly ahead of its exact beat: keep dimmed so it never flashes bright early
                  ctx.globalAlpha = (isSecondary ? 0.34 : 0.42) * p * effBase * sharpMul;
                  ctx.drawImage(sp.fill, -sp.lw * 0.5, -sp.lh * 0.5, sp.lw, sp.lh);
                } else {
                  const dimT = btSmooth01(doneAge / 0.28);
                  const restA = isSecondary ? 0.68 : 0.78;
                  const alpha = (1.0 + (restA - 1.0) * dimT) * p * effBase * sharpMul;
                  if (sp.glow && doneAge < 0.18) {
                    ctx.globalAlpha = 0.42 * (1 - doneAge / 0.18) * alpha;
                    ctx.drawImage(sp.glow, -sp.glw * 0.5, -sp.glh * 0.5, sp.glw, sp.glh);
                  }
                  ctx.globalAlpha = alpha;
                  if (dimT < 0.99 && th.accent !== th.text) {
                    btTintSprite(sp, sp.fill, btMixAccentToText(dimT));
                    ctx.drawImage(btWipeCanvas, 0, 0, sp.sw, sp.sh, -sp.lw * 0.5, -sp.lh * 0.5, sp.lw, sp.lh);
                  } else {
                    ctx.drawImage(sp.fill, -sp.lw * 0.5, -sp.lh * 0.5, sp.lw, sp.lh);
                  }
                }
              }
              ctx.restore();
            }
          }
        };

        const drawKrLine = (lineLay, lineIdx, evalSec, baseAlpha, isExiting, exitP, transBlur) => {
          const lineStartRef = Number(wrappedItems[lineIdx]?.lineStartSec);
          const isSwapEntry = !isExiting && lineIdx > activeStartIdx;
          const mainBlk = computeRowBlock(lineLay, evalSec, isExiting, lineStartRef, isSwapEntry, false);
          const bgLay = krUseBgVocal ? lineLay.bgLayout : null;
          const bgBlk = bgLay ? computeRowBlock(bgLay, evalSec, isExiting, NaN, false, true) : { visH: 0 };
          const hasMain = mainBlk.visH > 0.001;
          const hasBg = bgBlk.visH > 0.001;
          if (!hasMain && !hasBg) return;
          const bgGapY = (hasMain && hasBg) ? Math.round(lineLay.fontSize * 0.42) * Math.min(1, bgBlk.visH / Math.max(1, bgLay.lineH)) : 0;
          const totalH = mainBlk.visH + bgGapY + bgBlk.visH;
          const topY = krStageMidY - totalH * 0.5;
          if (hasMain) renderRowBlock(lineLay, mainBlk, topY, evalSec, baseAlpha, isExiting, exitP, transBlur, false);
          if (hasBg) renderRowBlock(bgLay, bgBlk, topY + mainBlk.visH + bgGapY, evalSec, baseAlpha, isExiting, exitP, transBlur, true);
        };

        // Exiting previous line rides the exact same BT_EASE_IN_OUT tail in its OWN camera pose (zero jump, zero black flash!)
        if (prevLay && (prevLay.words?.length || prevLay.bgLayout?.words?.length) && krExitCamValid) {
          const tailP = Math.max(0, Math.min(1, lineAge / tailDur));
          const uTail = inWin ? Math.max(KR_TRANS_MID_X, Math.min(1, (absAudioSec - inWin.tStart) / inWin.dur)) : (KR_TRANS_MID_X + tailP * 0.30);
          const eTail = BT_EASE_IN_OUT(uTail);
          const exitOffY = -eTail * krShiftPx;
          const exitScale = Math.exp(eTail * krLogZSpan);
          const exitAlpha = krCutAlpha * Math.pow(1 - tailP, 1.35);
          if (exitAlpha > 0.008) {
            ctx.save();
            ctx.translate(W * 0.5 + krExitFloatX, krStageMidY + krExitFloatY + exitOffY);
            if (Math.abs(krExitCamR) > 0.0002) ctx.rotate(krExitCamR);
            ctx.scale(krExitCamZ * exitScale, krExitCamZ * exitScale);
            ctx.translate(-krExitCamX, -krExitCamY);
            drawKrLine(prevLay, krPrevLineIdx, krExitEvalSec, exitAlpha, true, tailP, 1.0);
            ctx.restore();
          }
        }

        // Active Kinetic Row line inside its own camera + midpoint transition transform
        if (lay && (lay.words?.length || lay.bgLayout?.words?.length)) {
          ctx.save();
          ctx.translate(W * 0.5 + floatX, krStageMidY + floatY + curOffY);
          if (Math.abs(cam.rot) > 0.0002) ctx.rotate(cam.rot);
          ctx.scale(effZoom * curScale, effZoom * curScale);
          ctx.translate(-cam.x, -cam.y);
          drawKrLine(lay, activeIdx, absAudioSec, curAlpha, false, 0, curBlurMix);
          ctx.restore();
        }
        ctx.restore();

        // Live audio wave ribbon (optional)
        if (krUseWaveform) {
          let rmsSum = 0;
          for (let b = 0; b < 48; b++) rmsSum += (freqBins[b] || 0) * (freqBins[b] || 0);
          const rawRms = Math.sqrt(rmsSum / 48) / 255;
          krSmoothRms += (rawRms - krSmoothRms) * (1 - Math.pow(1 - 0.28, dtScale));
          const wAmp = Math.max(0.16, Math.min(1.0, krSmoothRms * 1.45 + smoothBass * 0.40));
          const waveW = Math.min(340, krInnerW * 0.56);
          const waveX = (W - waveW) * 0.5;
          const phase = elapsedSec * 19.5;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          // Subtle twin echo ribbon
          ctx.beginPath();
          for (let i = 0; i <= 44; i++) {
            const t = i / 44;
            const env = Math.sin(t * Math.PI);
            const y = krWaveY + (Math.sin(i * 1.35 - phase * 0.72) * 0.55 + Math.cos(i * 2.4 + phase * 0.5) * 0.45) * env * wAmp * 14;
            if (i === 0) ctx.moveTo(waveX + t * waveW, y);
            else ctx.lineTo(waveX + t * waveW, y);
          }
          ctx.strokeStyle = th.text;
          ctx.globalAlpha = 0.22;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          // Primary waveform ribbon
          ctx.beginPath();
          for (let i = 0; i <= 44; i++) {
            const t = i / 44;
            const env = Math.sin(t * Math.PI);
            const y = krWaveY + (Math.sin(i * 1.65 + phase) * 0.6 + Math.cos(i * 2.9 - phase * 1.38) * 0.4) * env * wAmp * 18;
            if (i === 0) ctx.moveTo(waveX + t * waveW, y);
            else ctx.lineTo(waveX + t * waveW, y);
          }
          ctx.strokeStyle = th.accent;
          ctx.globalAlpha = 0.84;
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.restore();
        }

        // Single blit for pre-baked HUD
        if (krHudCanvas) ctx.drawImage(krHudCanvas, 0, 0);

        ctx.save();
        ctx.font = '700 12px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillStyle = th.muted;
        ctx.fillText(btCachedLnStr, W - krPadX, krPadY + 8);
        ctx.fillStyle = th.accent;
        roundRectPath(ctx, krPadX, krBarY, Math.max(6, krInnerW * prog), 3, 1.5);
        ctx.fill();
        const curSecInt = Math.floor(elapsedSec);
        if (curSecInt !== btLastTimeSecInt) {
          btLastTimeSecInt = curSecInt;
          btCachedTimeStr = `${fmtClipTime(elapsedSec)} / ${btTotalTimeStr}`;
        }
        ctx.textBaseline = 'middle';
        ctx.fillStyle = th.muted;
        ctx.fillText(btCachedTimeStr, W - krPadX, krFootY);
        ctx.restore();

        let fadeDarkKR = 0;
        if (fadeIn > 0.01 && elapsedSec < fadeIn) {
          const t = Math.max(0, Math.min(1, elapsedSec / fadeIn));
          fadeDarkKR = Math.max(fadeDarkKR, 0.5 * (1 + Math.cos(Math.PI * t)));
        }
        if (fadeOut > 0.01 && elapsedSec > clipDur - fadeOut) {
          const t = Math.max(0, Math.min(1, (elapsedSec - (clipDur - fadeOut)) / fadeOut));
          fadeDarkKR = Math.max(fadeDarkKR, 0.5 * (1 - Math.cos(Math.PI * t)));
        }
        if (fadeDarkKR > 0.002) {
          ctx.save();
          ctx.fillStyle = isLight ? `rgba(244,239,230,${fadeDarkKR.toFixed(4)})` : `rgba(0,0,0,${fadeDarkKR.toFixed(4)})`;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }
        return;
      }

      // ==================== BENTO KINETIC FULL-BLEED FRAME RENDERER ====================
      if (isBentoStyle && bentoLineLayouts) {
        let activeIdx = activeStartIdx;
        if (hasTiming) {
          for (let i = activeStartIdx; i <= activeEndIdx; i++) {
            if (absAudioSec >= (Number(wrappedItems[i].lineStartSec) || 0) - 0.08) {
              activeIdx = i;
            }
          }
        } else {
          activeIdx = Math.min(activeEndIdx, activeStartIdx + Math.floor(prog * selectedSpanCount));
        }

        const easeOutBack = (t) => {
          const x = Math.max(0, Math.min(1, t));
          const c1 = 1.70158;
          const c3 = c1 + 1;
          return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
        };

        // Top Row Tile A: Track Cover + Title + Artist
        ctx.save();
        roundRectPath(ctx, bPad, bPad, bTopLeftW, bTopH, bRad);
        ctx.fillStyle = bTileBg;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = bTileStroke;
        ctx.stroke();

        const cPad = 14;
        const cSz = bTopH - cPad * 2;
        ctx.save();
        roundRectPath(ctx, bPad + cPad, bPad + cPad, cSz, cSz, 9);
        ctx.clip();
        if (coverImg) {
          const s = Math.max(cSz / coverImg.width, cSz / coverImg.height);
          const dw = coverImg.width * s;
          const dh = coverImg.height * s;
          ctx.drawImage(coverImg, bPad + cPad + (cSz - dw) / 2, bPad + cPad + (cSz - dh) / 2, dw, dh);
        } else {
          ctx.fillStyle = bTileStroke;
          ctx.fillRect(bPad + cPad, bPad + cPad, cSz, cSz);
        }
        ctx.restore();

        const bTx = bPad + cPad + cSz + 15;
        const bTMaxW = bPad + bTopLeftW - 14 - bTx;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = th.muted;
        ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('BENTO // WORD SYNC', bTx, bPad + 16);
        ctx.fillStyle = th.text;
        ctx.font = `800 ${isSq ? 20 : 22}px "Syne", "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(wrapCanvasText(ctx, track.t || 'Tanpa Judul', bTMaxW)[0] || '', bTx, bPad + 36);
        ctx.fillStyle = th.muted;
        ctx.font = `600 ${isSq ? 14 : 15}px "Space Grotesk", "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(wrapCanvasText(ctx, track.a || 'NeyhraMusic', bTMaxW)[0] || '', bTx, bPad + (isSq ? 66 : 72));
        ctx.restore();

        // Top Row Tile B: Live Clock + Line Counter Accent Tile
        ctx.save();
        roundRectPath(ctx, bTopRightX, bPad, bTopRightW, bTopH, bRad);
        ctx.fillStyle = th.accent;
        ctx.fill();
        ctx.fillStyle = bInvText;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const lineNum = String((activeIdx - activeStartIdx) + 1).padStart(2, '0');
        const lineTot = String(selectedSpanCount).padStart(2, '0');
        ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
        ctx.globalAlpha = 0.72;
        ctx.fillText(`LINE ${lineNum}/${lineTot}`, bTopRightX + 16, bPad + 15);
        ctx.globalAlpha = 1;
        ctx.font = `400 ${isSq ? 34 : 38}px "Archivo Black", "Syne", sans-serif`;
        ctx.fillText(fmtClipTime(elapsedSec), bTopRightX + 16, bPad + (isSq ? 36 : 40));
        // Live beat pulse dot
        const beatR = 4 + smoothBass * 4.5;
        ctx.beginPath();
        ctx.arc(bTopRightX + bTopRightW - 20, bPad + 20, beatR, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
        ctx.globalAlpha = 0.68;
        ctx.fillText(`/${fmtClipTime(clipDur)}`, bTopRightX + 16, bPad + bTopH - 22);
        ctx.restore();

        // Center Stage: Kinetic Per-Kata Bento Word Tiles
        const layout = bentoLineLayouts[activeIdx] || bentoLineLayouts[0];
        if (layout && layout.tiles.length) {
          for (let i = 0; i < layout.tiles.length; i++) {
            const tile = layout.tiles[i];
            const ws = tile.startSec;
            const we = Math.max(tile.endSec, ws + 0.08);
            const isUpcoming = absAudioSec < ws;
            const isDone = absAudioSec >= we;
            const isActiveWord = !isUpcoming && !isDone;
            const wp = isUpcoming ? 0 : (isDone ? 1 : Math.max(0, Math.min(1, (absAudioSec - ws) / (we - ws))));
            const enterAge = absAudioSec - ws;
            const popScale = isUpcoming
              ? 0.97
              : (enterAge < 0.22 ? (0.94 + 0.085 * easeOutBack(enterAge / 0.22)) : (isActiveWord ? 1.022 : 1.0));

            ctx.save();
            const cx = tile.x + tile.w / 2;
            const cy = tile.y + tile.h / 2;
            ctx.translate(cx, cy);
            ctx.scale(popScale, popScale);
            ctx.translate(-cx, -cy);

            roundRectPath(ctx, tile.x, tile.y, tile.w, tile.h, bRad);
            if (isActiveWord) {
              ctx.fillStyle = th.accent;
              ctx.fill();
            } else if (isDone) {
              ctx.fillStyle = bTileDone;
              ctx.fill();
              ctx.lineWidth = 1.5;
              ctx.strokeStyle = hexToRgba(th.text, isLight ? 0.24 : 0.26);
              ctx.stroke();
            } else {
              ctx.fillStyle = bTileBg;
              ctx.fill();
              ctx.lineWidth = 1.25;
              ctx.strokeStyle = bTileStroke;
              ctx.stroke();
            }

            // Corner micro index
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
            ctx.fillStyle = isActiveWord ? bInvText : th.muted;
            ctx.globalAlpha = isActiveWord ? 0.62 : (isDone ? 0.50 : 0.24);
            ctx.fillText(String(i + 1).padStart(2, '0'), tile.x + 12, tile.y + 10);

            // Blocky kinetic word
            ctx.globalAlpha = isActiveWord ? 1 : (isDone ? 0.95 : 0.20);
            ctx.font = `400 ${tile.fontSize}px "Archivo Black", "Syne", "Plus Jakarta Sans", sans-serif`;
            ctx.fillStyle = isActiveWord ? bInvText : th.text;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(tile.text, cx, cy + 2);

            // Word duration progress bar along bottom edge of active bento tile
            if (isActiveWord) {
              const barPad = 12;
              const barW = Math.max(12, tile.w - barPad * 2);
              ctx.fillStyle = bInvText;
              ctx.globalAlpha = 0.22;
              roundRectPath(ctx, tile.x + barPad, tile.y + tile.h - 11, barW, 4, 2);
              ctx.fill();
              ctx.globalAlpha = 0.88;
              roundRectPath(ctx, tile.x + barPad, tile.y + tile.h - 11, Math.max(4, barW * wp), 4, 2);
              ctx.fill();
            }
            ctx.restore();
          }

          if (layout.bgText) {
            ctx.save();
            roundRectPath(ctx, bPad, layout.bgY, bInnerW, layout.bgH, 10);
            ctx.fillStyle = bTileBg;
            ctx.fill();
            ctx.lineWidth = 1.25;
            ctx.strokeStyle = bTileStroke;
            ctx.stroke();
            ctx.fillStyle = th.muted;
            ctx.font = '700 15px "Space Grotesk", "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(layout.bgText.slice(0, 56), bPad + bInnerW / 2, layout.bgY + layout.bgH / 2);
            ctx.restore();
          }
        }

        // Bottom Row Tile C: Blocky Stepped Audio Visualizer + Progress Track
        ctx.save();
        roundRectPath(ctx, bPad, bBotY, bBotLeftW, bBotH, bRad);
        ctx.fillStyle = bTileBg;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = bTileStroke;
        ctx.stroke();

        const bBars = 24;
        const bBarGap = 5;
        const bVizW = bBotLeftW - 32;
        const bBarW = (bVizW - (bBars - 1) * bBarGap) / bBars;
        const bBaseY = bBotY + bBotH - 22;
        const bMaxH = bBotH - 38;
        const riseAlpha = 1 - Math.pow(1 - 0.48, dtScale);
        const fallAlpha = 1 - Math.pow(1 - 0.16, dtScale);
        for (let i = 0; i < bBars; i++) {
          const prof = barProfiles[i % barProfiles.length];
          const rawVal = ((freqBins[prof.binIdx] || 0) / 255);
          const wave = 0.5 + 0.5 * Math.sin(elapsedSec * prof.speed + prof.phase);
          const targetVal = Math.min(1, (rawVal * 0.78 + smoothBass * 0.22 * wave) * prof.gain);
          const cur = smoothBars[i];
          const next = targetVal > cur ? cur + (targetVal - cur) * riseAlpha : cur + (targetVal - cur) * fallAlpha;
          smoothBars[i] = next;
          const bh = Math.max(5, next * bMaxH);
          const bx = bPad + 16 + i * (bBarW + bBarGap);
          const filled = (i / bBars) <= prog;
          ctx.fillStyle = filled ? th.accent : th.muted;
          ctx.globalAlpha = filled ? (0.48 + next * 0.52) : (0.18 + next * 0.32);
          roundRectPath(ctx, bx, bBaseY - bh, bBarW, bh, 2);
          ctx.fill();
        }
        // Bottom progress bar inside Tile C
        ctx.globalAlpha = 1;
        ctx.fillStyle = bTileStroke;
        roundRectPath(ctx, bPad + 16, bBotY + bBotH - 12, bVizW, 3.5, 2);
        ctx.fill();
        ctx.fillStyle = th.accent;
        roundRectPath(ctx, bPad + 16, bBotY + bBotH - 12, Math.max(6, bVizW * prog), 3.5, 2);
        ctx.fill();
        ctx.restore();

        // Bottom Row Tile D: Brand Stamp
        ctx.save();
        roundRectPath(ctx, bBotRightX, bBotY, bBotRightW, bBotH, bRad);
        ctx.fillStyle = bTileBg;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = bTileStroke;
        ctx.stroke();

        let brX = bBotRightX + 16;
        const brMidY = bBotY + bBotH * 0.42;
        if (brandIcon) {
          const iSz = 28;
          ctx.save();
          roundRectPath(ctx, brX, brMidY - iSz / 2, iSz, iSz, 7);
          ctx.clip();
          ctx.drawImage(brandIcon, brX, brMidY - iSz / 2, iSz, iSz);
          ctx.restore();
          brX += iSz + 10;
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = th.text;
        ctx.font = '800 17px "Syne", "Plus Jakarta Sans", sans-serif';
        ctx.fillText('NeyhraMusic', brX, brMidY);
        ctx.fillStyle = th.muted;
        ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('music.neyhraplayground.my.id', bBotRightX + 16, bBotY + bBotH - 18);
        ctx.restore();

        // Apply Fade In / Fade Out curtain
        let fadeDarkB = 0;
        if (fadeIn > 0.01 && elapsedSec < fadeIn) {
          const t = Math.max(0, Math.min(1, elapsedSec / fadeIn));
          fadeDarkB = Math.max(fadeDarkB, 0.5 * (1 + Math.cos(Math.PI * t)));
        }
        if (fadeOut > 0.01 && elapsedSec > clipDur - fadeOut) {
          const t = Math.max(0, Math.min(1, (elapsedSec - (clipDur - fadeOut)) / fadeOut));
          fadeDarkB = Math.max(fadeDarkB, 0.5 * (1 - Math.cos(Math.PI * t)));
        }
        if (fadeDarkB > 0.002) {
          ctx.save();
          ctx.fillStyle = isLight ? `rgba(244,239,230,${fadeDarkB.toFixed(4)})` : `rgba(0,0,0,${fadeDarkB.toFixed(4)})`;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }
        return;
      }

      // 2. Blit pre-baked frosted card / frameless header + footer icon (0ms shadowBlur cost!)
      if (!isLight && smoothBass > 0.12) {
        const halo = ctx.createRadialGradient(headX + covSize / 2, headY + covSize / 2, 10, headX + covSize / 2, headY + covSize / 2, 68 + smoothBass * 28);
        halo.addColorStop(0, hexToRgba(th.accent, smoothBass * 0.28));
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(headX - 36, headY - 36, covSize + 72, covSize + 72);
      }
      ctx.drawImage(chromeCanvas, 0, 0);

      const pulse = 0.55 + 0.45 * Math.sin(elapsedSec * 4.5);
      ctx.fillStyle = hexToRgba(th.accent, pulse);
      ctx.beginPath();
      ctx.arc(metaX + 4, headY + 8, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // 4. Determine active lyric index (strictly bounded to selected lines even when surrounding lyrics are visible)
      let activeIdx = activeStartIdx;
      if (hasTiming) {
        for (let i = activeStartIdx; i <= activeEndIdx; i++) {
          if (absAudioSec >= (Number(wrappedItems[i].lineStartSec) || 0) - 0.08) {
            activeIdx = i;
          }
        }
      } else {
        activeIdx = Math.min(activeEndIdx, activeStartIdx + Math.floor(prog * selectedSpanCount));
      }

      // 5. Draw lyrics — supports 'scroll' (centered Auto Scroll) and 'card' (paged fixed block per `perView`)
      const bodyTop = divY + (isSq ? 24 : 30);
      const bodyBottom = cardY + cardH - (isSq ? 138 : 154);
      const bodyH = Math.max(120, bodyBottom - bodyTop);
      const viewportMidY = bodyTop + bodyH * 0.5;
      const easeOutCubic = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

      // Helper to render one lyric item at baseline Y = baseY
      const renderLyricItem = (it, i, baseY, extraAlpha = 1) => {
        if (extraAlpha <= 0.01) return;
        const isActive = i === activeIdx;
        const isPast = i < activeIdx;
        const dist = Math.abs(i - activeIdx);
        const lineAge = absAudioSec - (Number(it.lineStartSec) || 0);
        const lineEnter = easeOutCubic(lineAge / 0.28);
        const lineDx = (isActive && animMode === 'slide') ? (8 * lineEnter) : 0;

        ctx.save();
        if (isActive && st.align !== 'center') {
          ctx.fillStyle = th.accent;
          ctx.globalAlpha = (0.35 + 0.65 * lineEnter) * extraAlpha;
          roundRectPath(ctx, headX - 16 + lineDx * 0.5, baseY - fontSize + 4, 4, Math.max(20, (it.blockH - 6) * (0.4 + 0.6 * lineEnter)), 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        if (!isActive && it.blurSprites) {
          const blurTier = Math.min(3, Math.max(1, dist));
          const sp = it.blurSprites[blurTier];
          if (sp) {
            const baseA = isPast ? (animMode === 'fade' ? 0.46 : 0.52) : (dist === 1 ? 0.44 : 0.30);
            ctx.globalAlpha = baseA * extraAlpha;
            ctx.drawImage(sp, headX - it.blurSprites.pad, baseY - fontSize - it.blurSprites.pad);
          }
          ctx.restore();
          return;
        }

        if (isActive && it.blurSprites && lineEnter < 0.92) {
          const spNear = it.blurSprites[1];
          if (spNear) {
            ctx.save();
            ctx.globalAlpha = (1 - lineEnter) * 0.45 * extraAlpha;
            ctx.drawImage(spNear, headX + lineDx - it.blurSprites.pad, baseY - fontSize - it.blurSprites.pad);
            ctx.restore();
          }
        }

        let rowY = baseY;
        ctx.font = lyricFontStr;
        for (let r = 0; r < it.wordRows.length; r++) {
          const rowTokens = it.wordRows[r];
          const rowW = rowTokens.length ? (rowTokens[rowTokens.length - 1].x + rowTokens[rowTokens.length - 1].drawW) : 0;
          const rowOffX = st.align === 'center' ? Math.max(0, (textMaxW - rowW) * 0.5) : 0;
          if (!isActive) {
            ctx.globalAlpha = (isPast ? (animMode === 'fade' ? 0.45 : 0.50) : (animMode === 'fade' ? 0.28 : 0.34)) * extraAlpha;
            ctx.fillStyle = th.text;
            for (let k = 0; k < rowTokens.length; k++) {
              const tok = rowTokens[k];
              ctx.fillText(tok.drawText, headX + rowOffX + tok.x, rowY);
            }
          } else {
            for (let k = 0; k < rowTokens.length; k++) {
              const tok = rowTokens[k];
              const ws = tok.startSec;
              const we = Math.max(tok.endSec, ws + 0.06);
              const isUpcoming = absAudioSec < ws;
              const isDone = absAudioSec >= we;
              const wp = isUpcoming ? 0 : (isDone ? 1 : Math.max(0, Math.min(1, (absAudioSec - ws) / (we - ws))));
              const wx = headX + rowOffX + lineDx + tok.x;

              ctx.save();
              if (animMode === 'wipe') {
                if (isUpcoming) {
                  ctx.globalAlpha = extraAlpha;
                  ctx.fillStyle = textDimColor;
                  ctx.fillText(tok.drawText, wx, rowY);
                } else if (isDone) {
                  ctx.globalAlpha = extraAlpha;
                  ctx.fillStyle = textFullColor;
                  ctx.fillText(tok.drawText, wx, rowY);
                } else {
                  const liftY = -2.2 * Math.sin(wp * Math.PI);
                  const gradW = Math.max(12, tok.drawW);
                  const wGrad = ctx.createLinearGradient(wx, 0, wx + gradW, 0);
                  const s0 = Math.max(0, wp - 0.07);
                  const s1 = Math.min(1, wp + 0.07);
                  wGrad.addColorStop(0, textFullColor);
                  if (s0 > 0) wGrad.addColorStop(s0, textFullColor);
                  if (s1 < 1) wGrad.addColorStop(s1, textDimColor);
                  wGrad.addColorStop(1, textDimColor);
                  ctx.globalAlpha = extraAlpha;
                  if (!isMobile) {
                    ctx.shadowColor = wipeGlowColor;
                    ctx.shadowBlur = 10;
                  }
                  ctx.fillStyle = wGrad;
                  ctx.fillText(tok.drawText, wx, rowY + liftY);
                }
              } else if (animMode === 'fade') {
                const eased = 1 - Math.pow(1 - wp, 2);
                ctx.globalAlpha = (0.26 + 0.74 * eased) * extraAlpha;
                ctx.fillStyle = th.text;
                ctx.fillText(tok.drawText, wx, rowY);
              } else if (animMode === 'slide') {
                let dy = 3.5;
                let alpha = 0.28;
                if (!isUpcoming && !isDone) {
                  const pop = easeOutCubic(Math.min(1, wp * 2.0));
                  dy = 3.5 - 6.0 * pop;
                  alpha = 0.28 + 0.72 * pop;
                } else if (isDone) {
                  const settle = easeOutCubic((absAudioSec - we) / 0.18);
                  dy = -2.5 * (1 - settle);
                  alpha = 1;
                }
                ctx.globalAlpha = alpha * extraAlpha;
                ctx.fillStyle = th.text;
                ctx.fillText(tok.drawText, wx, rowY + dy);
              } else {
                const snap = isUpcoming ? 0 : Math.min(1, (absAudioSec - ws) / 0.12);
                ctx.globalAlpha = (0.38 + 0.62 * snap) * extraAlpha;
                ctx.fillStyle = th.text;
                ctx.fillText(tok.drawText, wx, rowY);
              }
              ctx.restore();
            }
          }
          rowY += lineH;
        }
        if (it.bgWordRows && it.bgWordRows.length) {
          rowY += bgTopGap + (bgFontSize - fontSize) * 0.35;
          ctx.font = bgLyricFontStr;
          for (let r = 0; r < it.bgWordRows.length; r++) {
            const rowTokens = it.bgWordRows[r];
            const rowW = rowTokens.length ? (rowTokens[rowTokens.length - 1].x + rowTokens[rowTokens.length - 1].drawW) : 0;
            const rowOffX = st.align === 'center' ? Math.max(0, (textMaxW - rowW) * 0.5) : 0;
            if (!isActive) {
              ctx.globalAlpha = (isPast ? 0.38 : 0.24) * extraAlpha;
              ctx.fillStyle = th.text;
              for (let k = 0; k < rowTokens.length; k++) {
                const tok = rowTokens[k];
                ctx.fillText(tok.drawText, headX + rowOffX + tok.x, rowY);
              }
            } else {
              for (let k = 0; k < rowTokens.length; k++) {
                const tok = rowTokens[k];
                const ws = tok.startSec;
                const we = Math.max(tok.endSec, ws + 0.06);
                const isUpcoming = absAudioSec < ws;
                const isDone = absAudioSec >= we;
                const wp = isUpcoming ? 0 : (isDone ? 1 : Math.max(0, Math.min(1, (absAudioSec - ws) / (we - ws))));
                const wx = headX + rowOffX + lineDx + tok.x;
                ctx.save();
                if (animMode === 'wipe') {
                  if (isUpcoming) {
                    ctx.globalAlpha = extraAlpha;
                    ctx.fillStyle = bgDimColor;
                    ctx.fillText(tok.drawText, wx, rowY);
                  } else if (isDone) {
                    ctx.globalAlpha = extraAlpha;
                    ctx.fillStyle = bgFullColor;
                    ctx.fillText(tok.drawText, wx, rowY);
                  } else {
                    const gradW = Math.max(10, tok.drawW);
                    const wGrad = ctx.createLinearGradient(wx, 0, wx + gradW, 0);
                    const s0 = Math.max(0, wp - 0.08);
                    const s1 = Math.min(1, wp + 0.08);
                    wGrad.addColorStop(0, bgFullColor);
                    if (s0 > 0) wGrad.addColorStop(s0, bgFullColor);
                    if (s1 < 1) wGrad.addColorStop(s1, bgDimColor);
                    wGrad.addColorStop(1, bgDimColor);
                    ctx.globalAlpha = extraAlpha;
                    if (!isMobile) {
                      ctx.shadowColor = wipeGlowColor;
                      ctx.shadowBlur = 7;
                    }
                    ctx.fillStyle = wGrad;
                    ctx.fillText(tok.drawText, wx, rowY - 1.2 * Math.sin(wp * Math.PI));
                  }
                } else {
                  const eased = isUpcoming ? 0 : (isDone ? 1 : wp);
                  ctx.globalAlpha = (0.28 + 0.52 * eased) * extraAlpha;
                  ctx.fillStyle = th.text;
                  ctx.fillText(tok.drawText, wx, rowY);
                }
                ctx.restore();
              }
            }
            rowY += bgLineH;
          }
        }
        ctx.restore();
      };

      if (layoutMode === 'scroll') {
        // Centered Auto-Scroll Camera (active line smoothly glides to exact vertical center)
        const targetCam = wrappedItems[activeIdx]?.centerY ?? smoothCameraY;
        const camLerp = 1 - Math.pow(1 - 0.14, dtScale);
        smoothCameraY += (targetCam - smoothCameraY) * camLerp;

        ctx.save();
        ctx.beginPath();
        ctx.rect(cardX + 12, bodyTop - 6, cardW - 24, bodyH + 12);
        ctx.clip();

        // Visible span controlled by perView (1-5): keep up to perView lines neatly framed around active line
        const baseRadius = perView === 1 ? 0.75 : (perView === 2 ? 1.15 : (perView === 3 ? 1.5 : (perView === 4 ? 2.1 : 2.55)));
        const maxRadius = useSurrounding ? Math.max(baseRadius, 4.5) : baseRadius;
        const fadeMargin = 54;

        for (let i = 0; i < wrappedItems.length; i++) {
          const it = wrappedItems[i];
          const topY = viewportMidY + (it.stackY - smoothCameraY);
          const bottomY = topY + it.blockH;
          if (bottomY < bodyTop - 20 || topY > bodyBottom + 20) continue;

          // Distance fade based on perView window + soft top/bottom viewport edge fade
          const dist = Math.abs(i - activeIdx);
          let slotAlpha = 1;
          if (dist > maxRadius) {
            slotAlpha = Math.max(0, 1 - (dist - maxRadius) * 1.4);
          }
          const midY = topY + it.blockH * 0.5;
          const topEdge = Math.max(0, Math.min(1, (midY - bodyTop) / fadeMargin));
          const botEdge = Math.max(0, Math.min(1, (bodyBottom - midY) / fadeMargin));
          const edgeAlpha = Math.min(topEdge, botEdge);
          const finalAlpha = slotAlpha * (i === activeIdx ? 1 : edgeAlpha);

          renderLyricItem(it, i, topY + fontSize, finalAlpha);
        }
        ctx.restore();
      } else {
        // Paged Card Mode (or centered context window when surrounding lyrics are enabled)
        let pageStart;
        let pageEnd;
        if (useSurrounding) {
          const half = Math.floor((perView - 1) / 2);
          pageStart = Math.max(0, Math.min(Math.max(0, wrappedItems.length - perView), activeIdx - half));
          pageEnd = Math.min(wrappedItems.length, pageStart + perView);
        } else {
          const pageIdx = Math.floor(activeIdx / perView);
          pageStart = pageIdx * perView;
          pageEnd = Math.min(wrappedItems.length, pageStart + perView);
        }
        let pageTotalH = 0;
        for (let i = pageStart; i < pageEnd; i++) {
          pageTotalH += wrappedItems[i].blockH;
        }
        pageTotalH += Math.max(0, (pageEnd - pageStart) - 1) * blockGap;

        let curY = bodyTop + Math.max(8, (bodyH - pageTotalH) / 2) + fontSize;
        ctx.save();
        ctx.beginPath();
        ctx.rect(cardX + 12, bodyTop - 6, cardW - 24, bodyH + 18);
        ctx.clip();
        for (let i = pageStart; i < pageEnd; i++) {
          const it = wrappedItems[i];
          renderLyricItem(it, i, curY, 1);
          curY += it.blockH + blockGap;
        }
        ctx.restore();
      }

      // 6. Studio Center-Mirrored Capsule Visualizer + Floating Peak Caps + Bass Aura

      const vizW = cardW - innerPad * 2;
      const vizGap = 5;
      const barW = (vizW - (vizBars - 1) * vizGap) / vizBars;
      const vizMidY = cardY + cardH - (isSq ? 78 : 86);
      const vizMaxUp = isSq ? 26 : 32;
      const vizMaxDown = isSq ? 10 : 12;
      const halfCenter = (vizBars - 1) / 2;

      // Subtle reactive center bass aura behind visualizer
      if (smoothBass > 0.04) {
        ctx.save();
        const auraR = 110 + smoothBass * 90;
        const aura = ctx.createRadialGradient(headX + vizW / 2, vizMidY, 4, headX + vizW / 2, vizMidY, auraR);
        aura.addColorStop(0, hexToRgba(th.accent, isLight ? smoothBass * 0.14 : smoothBass * 0.22));
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.fillRect(headX - 10, vizMidY - 46, vizW + 20, 72);
        ctx.restore();
      }

      // Crisp thin baseline
      ctx.save();
      ctx.fillStyle = th.border;
      ctx.fillRect(headX, vizMidY, vizW, 1);

      const riseAlpha = 1 - Math.pow(1 - 0.48, dtScale);
      const fallAlpha = 1 - Math.pow(1 - 0.16, dtScale);
      const capGravity = 0.013 * dtScale;

      for (let i = 0; i < vizBars; i++) {
        const prof = barProfiles[i];
        const b0 = prof.binIdx;
        const b1 = Math.min(freqBins.length - 1, b0 + 1);
        const rawVal = ((freqBins[b0] * 0.72 + freqBins[b1] * 0.28) / 255);
        // Organic reactive variation per bar so adjacent bars dance unpredictably with the beat
        const wave = 0.5 + 0.5 * Math.sin(elapsedSec * prof.speed + prof.phase);
        const beatMix = rawVal * 0.76 + smoothBass * 0.24 * wave;
        const targetVal = Math.min(1, Math.pow(beatMix, 1.02) * prof.gain + (smoothBass > 0.05 ? 0.04 * wave : 0));

        const cur = smoothBars[i];
        const next = targetVal > cur
          ? cur + (targetVal - cur) * riseAlpha
          : cur + (targetVal - cur) * fallAlpha;
        smoothBars[i] = next;

        if (next >= peakCaps[i]) {
          peakCaps[i] = next;
        } else {
          peakCaps[i] = Math.max(next, peakCaps[i] - capGravity);
        }

        const bx = headX + i * (barW + vizGap);
        const upH = Math.max(3, next * vizMaxUp);
        const downH = Math.max(2, next * vizMaxDown);
        const rad = Math.min(barW / 2, 3.5);

        // Upper main capsule with smooth vertical gradient
        const barGrad = ctx.createLinearGradient(0, vizMidY - upH, 0, vizMidY);
        barGrad.addColorStop(0, hexToRgba(th.accent, 0.96));
        barGrad.addColorStop(1, hexToRgba(th.text, isLight ? 0.55 : 0.42));
        ctx.fillStyle = barGrad;
        ctx.globalAlpha = 0.36 + next * 0.64;
        if (!isLight && !isMobile && next > 0.48) {
          ctx.shadowColor = hexToRgba(th.accent, 0.45);
          ctx.shadowBlur = 8;
        } else {
          ctx.shadowBlur = 0;
        }
        roundRectPath(ctx, bx, vizMidY - upH, barW, upH, rad);
        ctx.fill();

        // Lower mirrored reflection (soft, translucent)
        ctx.shadowBlur = 0;
        ctx.fillStyle = hexToRgba(th.accent, isLight ? 0.34 : 0.28);
        ctx.globalAlpha = 0.22 + next * 0.35;
        roundRectPath(ctx, bx, vizMidY + 1.5, barW, downH, rad);
        ctx.fill();

        // Floating peak-hold dot
        if (peakCaps[i] > 0.08) {
          const capY = vizMidY - (peakCaps[i] * vizMaxUp) - 5.5;
          ctx.fillStyle = th.accent;
          ctx.globalAlpha = Math.min(0.95, 0.35 + peakCaps[i] * 0.65);
          roundRectPath(ctx, bx, capY, barW, 2.4, 1.2);
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // 7. Sleek clip progress bar + scrubber dot + live timestamps + footer with web icon
      const barY = cardY + cardH - (isSq ? 56 : 64);
      const fillW = Math.max(6, vizW * prog);
      ctx.fillStyle = th.border;
      roundRectPath(ctx, headX, barY, vizW, 4, 2);
      ctx.fill();

      ctx.save();
      ctx.fillStyle = th.accent;
      if (!isLight) {
        ctx.shadowColor = hexToRgba(th.accent, 0.55);
        ctx.shadowBlur = 8;
      }
      roundRectPath(ctx, headX, barY, fillW, 4, 2);
      ctx.fill();
      // Scrubber dot
      ctx.beginPath();
      ctx.arc(headX + fillW, barY + 2, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Live clip timestamp on right (left web icon + NeyhraMusic already baked into chromeCanvas)
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.fillStyle = th.muted;
      ctx.font = '500 14px "Plus Jakarta Sans", system-ui, sans-serif';
      const timeLabel = `${fmtClipTime(elapsedSec)} / ${fmtClipTime(clipDur)}`;
      ctx.fillText(`${timeLabel}  ·  music.neyhraplayground.my.id`, cardX + cardW - innerPad, footCenterY);
      ctx.restore();

      // 8. Smooth cinematic visual Fade In / Fade Out curtain
      let fadeDark = 0;
      if (fadeIn > 0.01 && elapsedSec < fadeIn) {
        const t = Math.max(0, Math.min(1, elapsedSec / fadeIn));
        // Smooth cosine ease-out from black (1 -> 0)
        fadeDark = Math.max(fadeDark, 0.5 * (1 + Math.cos(Math.PI * t)));
      }
      if (fadeOut > 0.01 && elapsedSec > clipDur - fadeOut) {
        const t = Math.max(0, Math.min(1, (elapsedSec - (clipDur - fadeOut)) / fadeOut));
        // Smooth cosine ease-in to black (0 -> 1)
        fadeDark = Math.max(fadeDark, 0.5 * (1 - Math.cos(Math.PI * t)));
      }
      if (fadeDark > 0.002) {
        ctx.save();
        ctx.fillStyle = isLight ? `rgba(244,239,230,${fadeDark.toFixed(4)})` : `rgba(0,0,0,${fadeDark.toFixed(4)})`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }

    // ========== PATH A: OFFLINE FRAME-BY-FRAME WEBCODECS MP4 (ZERO DROPPED FRAMES ON LOW-END PHONES) ==========
    if (decodedAudioBuf) {
      const numCh = Math.min(2, decodedAudioBuf.numberOfChannels || 1);
      const sr = decodedAudioBuf.sampleRate || 44100;
      const ch0 = decodedAudioBuf.getChannelData(0);
      const ch1 = numCh > 1 ? decodedAudioBuf.getChannelData(1) : null;
      const monoPcm = ch1 ? new Float32Array(ch0.length) : ch0;
      if (ch1) {
        for (let i = 0; i < ch0.length; i++) monoPcm[i] = (ch0[i] + ch1[i]) * 0.5;
      }
      const resampleLinear = (src, fromSr, toSr, startIdx, outLen) => {
        const out = new Float32Array(outLen);
        const ratio = fromSr / toSr;
        const maxIdx = Math.max(0, src.length - 1);
        for (let i = 0; i < outLen; i++) {
          const pos = startIdx + i * ratio;
          const i0 = Math.floor(pos);
          const i1 = i0 < maxIdx ? i0 + 1 : maxIdx;
          const frac = pos - i0;
          out[i] = i0 <= maxIdx ? (src[i0] + (src[i1] - src[i0]) * frac) : 0;
        }
        return out;
      };

      notify({ stage: 'audio', pct: 6, label: 'Menyiapkan pembuat video...' });
      const accelPasses = [['prefer-hardware', 'no-preference', 'prefer-software']];
      let triedSoftware = false;
      for (let pass = 0; pass < accelPasses.length; pass++) {
        const wc = await probeWebCodecs(W, H, targetFps, sr, numCh, { accelList: accelPasses[pass] });
        if (!wc) break;
        const { mux, videoConfig, audioConfig, audioMuxCodec } = wc;
        if (videoConfig.hardwareAcceleration === 'prefer-software') triedSoftware = true;
        let vEnc = null;
        let aEnc = null;
        try {
          if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
          if (pass > 0) {
            btLastLineIdx = -1; btPrevLineIdx = -1; btLastLnLabelIdx = -1; btLastTimeSecInt = -1;
            btCamVelValid = false; btExitCamValid = false;
            krLastLineIdx = -1; krPrevLineIdx = -1; krCamValid = false; krExitCamValid = false;
          }

          const encSr = audioConfig.sampleRate || sr;
          const target = new mux.ArrayBufferTarget();
          const mp4Muxer = new mux.Muxer({
            target,
            video: { codec: 'avc', width: W, height: H },
            audio: { codec: audioMuxCodec, numberOfChannels: numCh, sampleRate: encSr },
            fastStart: 'in-memory',
            firstTimestampBehavior: 'offset'
          });

          let encoderErr = null;
          vEnc = new VideoEncoder({
            output: (chunk, meta) => { try { mp4Muxer.addVideoChunk(chunk, meta); } catch (e) { encoderErr = encoderErr || e; } },
            error: (e) => { encoderErr = encoderErr || e; }
          });
          vEnc.configure(videoConfig);

          aEnc = new AudioEncoder({
            output: (chunk, meta) => { try { mp4Muxer.addAudioChunk(chunk, meta); } catch (e) { encoderErr = encoderErr || e; } },
            error: (e) => { encoderErr = encoderErr || e; }
          });
          aEnc.configure(audioConfig);

          // Phase 1: Encode sliced audio PCM (resampled if encoder chose a different rate, e.g. Opus 48 kHz)
          notify({ stage: 'recording', pct: 6, label: 'Menyiapkan audio video...' });
          const startSampleSrc = Math.max(0, Math.floor(clipStart * sr));
          const availDurSec = Math.max(0.05, Math.min(clipDur, (ch0.length - startSampleSrc) / sr));
          const totalAudioSamples = Math.max(1, Math.floor(availDurSec * encSr));
          const encCh0 = encSr === sr
            ? ch0.subarray(startSampleSrc, startSampleSrc + totalAudioSamples)
            : resampleLinear(ch0, sr, encSr, startSampleSrc, totalAudioSamples);
          const encCh1 = (numCh > 1 && ch1)
            ? (encSr === sr
              ? ch1.subarray(startSampleSrc, startSampleSrc + totalAudioSamples)
              : resampleLinear(ch1, sr, encSr, startSampleSrc, totalAudioSamples))
            : null;
          const safeTotalAudio = encCh0.length;
          const chunkSamples = 4096;
          for (let off = 0; off < safeTotalAudio; off += chunkSamples) {
            if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
            if (encoderErr) throw encoderErr;
            if (aEnc.state !== 'configured') throw new Error('Pemrosesan audio terhenti.');
            const n = Math.min(chunkSamples, safeTotalAudio - off);
            const planar = new Float32Array(n * numCh);
            planar.set(encCh0.subarray(off, off + n), 0);
            if (numCh > 1 && encCh1) {
              planar.set(encCh1.subarray(off, off + n), n);
            }
            if (fadeIn > 0.01 || fadeOut > 0.01) {
              const fadeInSamples = Math.round(fadeIn * encSr);
              const fadeOutSamples = Math.round(fadeOut * encSr);
              const fadeOutStart = safeTotalAudio - fadeOutSamples;
              for (let s = 0; s < n; s++) {
                const gIdx = off + s;
                let gain = 1;
                if (fadeInSamples > 0 && gIdx < fadeInSamples) {
                  gain *= 0.5 * (1 - Math.cos(Math.PI * (gIdx / fadeInSamples)));
                }
                if (fadeOutSamples > 0 && gIdx >= fadeOutStart) {
                  const rem = Math.max(0, safeTotalAudio - gIdx);
                  gain *= 0.5 * (1 - Math.cos(Math.PI * (rem / fadeOutSamples)));
                }
                if (gain < 0.9999) {
                  planar[s] *= gain;
                  if (numCh > 1 && encCh1) planar[n + s] *= gain;
                }
              }
            }
            const ad = new AudioData({
              format: 'f32-planar',
              sampleRate: encSr,
              numberOfFrames: n,
              numberOfChannels: numCh,
              timestamp: Math.round((off / encSr) * 1_000_000),
              data: planar
            });
            aEnc.encode(ad);
            ad.close();
            while (aEnc.encodeQueueSize > 8 && aEnc.state === 'configured' && !encoderErr && !signal?.aborted) {
              await new Promise((r) => setTimeout(r, 4));
            }
          }
          if (aEnc.state === 'configured') {
            await raceWithTimeout(aEnc.flush(), 10000, null);
          }
          if (encoderErr) throw encoderErr;

          // Phase 2: Deterministic offline frame-by-frame video render (0 dropped frames + iOS VideoToolbox anti-stall!)
          const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '')
            || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
          const totalFrames = Math.max(1, Math.round(clipDur * targetFps));
          const frameDurUs = Math.round(1_000_000 / targetFps);
          const dtFixed = 1 / targetFps;
          const keyInterval = targetFps * 2;
          const maxQueue = isIOS ? 4 : (isMobile ? 2 : 5);
          let lastUiYield = performance.now();
          let lastNotifyAt = 0;
          let lastNotifyPct = -1;

          for (let f = 0; f < totalFrames; f++) {
            if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
            if (encoderErr) throw encoderErr;
            if (vEnc.state !== 'configured') throw new Error('Proses pembuatan video terhenti. Coba lagi.');

            // Bounded backpressure guard (never spins infinitely if WebKit encodeQueueSize stalls!)
            if (vEnc.encodeQueueSize > maxQueue) {
              const waitStart = performance.now();
              while (vEnc.encodeQueueSize > maxQueue && vEnc.state === 'configured' && !encoderErr) {
                if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
                if (performance.now() - waitStart > 1200) {
                  // Force-drain VideoToolbox / hardware queue instead of hanging at 81-88%
                  await raceWithTimeout(vEnc.flush().catch(() => {}), 2000, null);
                  break;
                }
                await new Promise((r) => setTimeout(r, 10));
              }
            }

            const elapsedSec = f / targetFps;
            const absSec = clipStart + elapsedSec;
            if (!(isBentoTypeStyle || isKineticRowStyle) || targetFps < 50 || (f & 1) === 0) {
              computeOfflineSpectrum(monoPcm, sr, absSec, freqBins);
            }
            drawFrame(elapsedSec, absSec, dtFixed);

            const vf = new VideoFrame(canvas, {
              timestamp: Math.round(f * frameDurUs),
              duration: frameDurUs
            });
            const isKey = f % keyInterval === 0;
            vEnc.encode(vf, { keyFrame: isKey });
            vf.close();

            // Periodic hardware session drain on iOS/mobile every 180 frames to prevent VideoToolbox memory stall
            if ((isIOS || isMobile) && f > 0 && f % 180 === 0 && vEnc.state === 'configured') {
              await raceWithTimeout(vEnc.flush().catch(() => {}), 2500, null);
            }

            const now = performance.now();
            if (now - lastUiYield >= 36 || f === totalFrames - 1) {
              lastUiYield = now;
              const pct = Math.min(98, 8 + Math.round(((f + 1) / totalFrames) * 90));
              if (f === totalFrames - 1 || (pct !== lastNotifyPct && now - lastNotifyAt >= 80) || now - lastNotifyAt >= 180) {
                lastNotifyAt = now;
                lastNotifyPct = pct;
                notify({
                  stage: 'recording',
                  pct,
                  label: `Membuat video · ${pct}%...`
                });
              }
              await new Promise((r) => setTimeout(r, 0));
            }
          }

          notify({ stage: 'finalizing', pct: 99, label: 'Menyelesaikan video...' });
          if (vEnc.state === 'configured') {
            await raceWithTimeout(vEnc.flush().catch(() => {}), 6000, null);
          }
          if (encoderErr) throw encoderErr;
          try { vEnc.close(); } catch {}
          try { aEnc.close(); } catch {}
          mp4Muxer.finalize();

          if (audioBlobInfo.shouldRevoke) {
            try { URL.revokeObjectURL(audioBlobInfo.url); } catch {}
          }
          btReleaseAllSprites();
          const outBlob = new Blob([target.buffer], { type: 'video/mp4' });
          notify({ stage: 'finalizing', pct: 100, label: 'Selesai!' });
          return { blob: outBlob, ext: 'mp4', durationSec: clipDur };
        } catch (err) {
          try { vEnc?.close(); } catch {}
          try { aEnc?.close(); } catch {}
          if (signal?.aborted) {
            btReleaseAllSprites();
            if (audioBlobInfo.shouldRevoke) {
              try { URL.revokeObjectURL(audioBlobInfo.url); } catch {}
            }
            throw new DOMException('Dibatalkan', 'AbortError');
          }
          console.warn('[NeyhraMusic export] WebCodecs gagal pada percobaan', pass + 1, err);
          if (!triedSoftware) {
            triedSoftware = true;
            accelPasses.push(['prefer-software']);
            continue;
          }
          // If WebCodecs failed and MediaRecorder is unavailable, surface error; else fall through to Path B
          if (!codec) {
            btReleaseAllSprites();
            if (audioBlobInfo.shouldRevoke) {
              try { URL.revokeObjectURL(audioBlobInfo.url); } catch {}
            }
            throw err?.name === 'AbortError'
              ? new Error('Proses pembuatan video terhenti. Coba lagi atau ganti ke 30 FPS.')
              : err;
          }
        }
      }
    }

    // ========== PATH B: HARDENED MEDIARECORDER FALLBACK (FOR BROWSERS WITHOUT WEBCODECS) ==========
    if (signal?.aborted) {
      btReleaseAllSprites();
      if (audioBlobInfo.shouldRevoke) { try { URL.revokeObjectURL(audioBlobInfo.url); } catch {} }
      throw new DOMException('Dibatalkan', 'AbortError');
    }
    if (!codec) {
      btReleaseAllSprites();
      if (audioBlobInfo.shouldRevoke) {
        try { URL.revokeObjectURL(audioBlobInfo.url); } catch {}
      }
      throw new Error('Browser ini belum mendukung perekaman video.');
    }
    notify({ stage: 'recording', pct: 6, label: 'Menyiapkan perekam video...' });
    btLastLineIdx = -1;
    btPrevLineIdx = -1;
    btLastLnLabelIdx = -1;
    btLastTimeSecInt = -1;
    btCamVelValid = false;
    btExitCamValid = false;
    krLastLineIdx = -1;
    krPrevLineIdx = -1;
    krCamValid = false;
    krExitCamValid = false;
    if (!tempAudio) {
      try {
        tempAudio = await loadAudioElementMeta();
      } catch (err) {
        btReleaseAllSprites();
        if (audioBlobInfo.shouldRevoke) { try { URL.revokeObjectURL(audioBlobInfo.url); } catch {} }
        throw err;
      }
    }

    tempAudio.currentTime = clipStart;
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 1500);
      tempAudio.addEventListener('seeked', () => { clearTimeout(t); resolve(); }, { once: true });
    });

    const audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') await audioCtx.resume().catch(() => {});
    const srcNode = audioCtx.createMediaElementSource(tempAudio);
    liveAnalyser = audioCtx.createAnalyser();
    liveAnalyser.fftSize = 256;
    liveAnalyser.smoothingTimeConstant = 0.76;
    const fadeGain = audioCtx.createGain();
    const dest = audioCtx.createMediaStreamDestination();
    srcNode.connect(liveAnalyser);
    liveAnalyser.connect(fadeGain);
    fadeGain.connect(dest);
    const ctxNow = audioCtx.currentTime;
    if (fadeIn > 0.01) {
      fadeGain.gain.setValueAtTime(0.0001, ctxNow);
      fadeGain.gain.linearRampToValueAtTime(1.0, ctxNow + fadeIn);
    } else {
      fadeGain.gain.setValueAtTime(1.0, ctxNow);
    }
    if (fadeOut > 0.01 && clipDur > fadeOut) {
      fadeGain.gain.setValueAtTime(1.0, ctxNow + Math.max(fadeIn, clipDur - fadeOut));
      fadeGain.gain.linearRampToValueAtTime(0.0001, ctxNow + clipDur);
    }

    const canvasStream = canvas.captureStream(targetFps);
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...dest.stream.getAudioTracks()
    ]);

    const bitrate = targetFps >= 60 ? 5200000 : 3200000;
    const recOpts = codec.mime ? { mimeType: codec.mime, videoBitsPerSecond: bitrate } : { videoBitsPerSecond: bitrate };
    const recorder = new MediaRecorder(combinedStream, recOpts);
    const recordedChunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };

    const cleanup = () => {
      btReleaseAllSprites();
      try { tempAudio.pause(); } catch {}
      try { tempAudio.removeAttribute('src'); tempAudio.load(); } catch {}
      try { canvasStream.getTracks().forEach((tr) => tr.stop()); } catch {}
      try { dest.stream.getTracks().forEach((tr) => tr.stop()); } catch {}
      try { audioCtx.close(); } catch {}
      if (audioBlobInfo.shouldRevoke) {
        try { URL.revokeObjectURL(audioBlobInfo.url); } catch {}
      }
    };

    return new Promise((resolve, reject) => {
      let rafId = 0;
      let stopped = false;
      let settled = false;
      let finalizeTimer = 0;
      let watchdogTimer = 0;

      const clearTimers = () => {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        if (finalizeTimer) { clearTimeout(finalizeTimer); finalizeTimer = 0; }
        if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = 0; }
      };

      const settleResolve = () => {
        if (settled) return;
        settled = true;
        clearTimers();
        const outBlob = new Blob(recordedChunks, { type: codec.mime || 'video/webm' });
        cleanup();
        if (!outBlob.size) {
          reject(new Error('Hasil video kosong, coba ulangi atau ganti ke mode 30 FPS.'));
          return;
        }
        resolve({ blob: outBlob, ext: codec.ext, durationSec: clipDur });
      };

      const settleReject = (err) => {
        if (settled) return;
        settled = true;
        clearTimers();
        cleanup();
        reject(err);
      };

      const finishStop = (aborted = false) => {
        if (stopped) return;
        stopped = true;
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = 0; }

        if (aborted) {
          if (recorder.state !== 'inactive') {
            try { recorder.stop(); } catch {}
          }
          settleReject(new DOMException('Dibatalkan', 'AbortError'));
          return;
        }

        btReleaseAllSprites();
        notify({ stage: 'finalizing', pct: 100, label: 'Menyelesaikan video...' });

        if (recorder.state !== 'inactive') {
          try { recorder.requestData(); } catch {}
          try { recorder.stop(); } catch {
            settleResolve();
            return;
          }
          setTimeout(() => { try { tempAudio.pause(); } catch {} }, 60);
          finalizeTimer = setTimeout(() => {
            settleResolve();
          }, 2200);
        } else {
          try { tempAudio.pause(); } catch {}
          settleResolve();
        }
      };

      if (signal) {
        signal.addEventListener('abort', () => finishStop(true), { once: true });
      }
      tempAudio.addEventListener('ended', () => finishStop(false), { once: true });

      recorder.onstop = () => {
        if (signal?.aborted) return;
        settleResolve();
      };

      recorder.onerror = () => {
        settleReject(new Error('Perekaman video gagal di browser ini.'));
      };

      const startTime = performance.now();
      let lastFrameTime = startTime;
      let lastProgressEmit = 0;
      const minFrameMs = targetFps >= 60 ? 0 : (1000 / 32);
      drawFrame(0, clipStart, 1 / targetFps);
      recorder.start(250);
      tempAudio.play().catch(() => {});

      watchdogTimer = setInterval(() => {
        if (stopped) return;
        const elapsed = (performance.now() - startTime) / 1000;
        if (elapsed >= clipDur + 0.15 || tempAudio.ended) {
          finishStop(false);
        }
      }, 300);

      const loop = (now) => {
        if (stopped) return;
        const elapsed = (now - startTime) / 1000;
        const dtMs = now - lastFrameTime;
        if (minFrameMs === 0 || dtMs >= minFrameMs) {
          const dtSec = Math.max(0.004, Math.min(0.1, dtMs / 1000));
          lastFrameTime = now;
          const absSec = Number.isFinite(tempAudio.currentTime) ? tempAudio.currentTime : (clipStart + elapsed);
          drawFrame(elapsed, absSec, dtSec);
        }
        if (now - lastProgressEmit >= 120) {
          lastProgressEmit = now;
          const pct = Math.min(99, Math.round((elapsed / clipDur) * 100));
          notify({
            stage: 'recording',
            pct,
            elapsedSec: Math.min(clipDur, elapsed),
            totalSec: clipDur,
            label: `Membuat video · ${pct}%...`
          });
        }
        if (elapsed >= clipDur || tempAudio.ended) {
          finishStop(false);
          return;
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    });
  }

  window.NM_EXTRAS = {
    AMBIENCE_MODES,
    CARD_THEMES,
    CARD_STYLES,
    getAmbience: () => ({ ...ambState }),
    setAmbience,
    setAmbienceVolume,
    renderLyricCardCanvas,
    exportLyricVideo,
    registerMographBridge
  };
})();
