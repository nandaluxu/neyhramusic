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

  async function renderLyricCardCanvas(canvas, { track, lines, themeId = 'obsidian' }) {
    const W = 1080;
    const H = 1350;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const th = CARD_THEMES.find((x) => x.id === themeId) || CARD_THEMES[0];

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, th.bg1);
    grad.addColorStop(1, th.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const coverImg = await loadCoverImage(track?.img || '');

    // Optional album-blur background
    if (th.useBlur && coverImg) {
      ctx.save();
      ctx.filter = 'blur(64px) saturate(1.35) brightness(0.55)';
      const scale = Math.max(W / coverImg.width, H / coverImg.height) * 1.15;
      const dw = coverImg.width * scale;
      const dh = coverImg.height * scale;
      ctx.drawImage(coverImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
      const shade = ctx.createLinearGradient(0, 0, 0, H);
      shade.addColorStop(0, 'rgba(10,10,12,0.35)');
      shade.addColorStop(1, 'rgba(10,10,12,0.72)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, H);
    }

    // Inner Swiss Zen glass card
    const pad = 76;
    const cardX = pad;
    const cardY = 120;
    const cardW = W - pad * 2;
    const cardH = H - 240;

    ctx.save();
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 42);
    ctx.fillStyle = th.card;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = th.border;
    ctx.stroke();
    ctx.restore();

    // Header: Album Art + Track Title & Artist
    const headX = cardX + 68;
    const headY = cardY + 68;
    const artSz = 124;

    ctx.save();
    roundRectPath(ctx, headX, headY, artSz, artSz, 22);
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
      ctx.font = '700 44px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♪', headX + artSz / 2, headY + artSz / 2);
    }
    ctx.restore();

    const metaX = headX + artSz + 34;
    const metaMaxW = cardX + cardW - 68 - metaX;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = th.text;
    ctx.font = '800 38px "Plus Jakarta Sans", system-ui, sans-serif';
    const titleStr = String(track?.t || 'Tanpa Judul');
    const titleLines = wrapCanvasText(ctx, titleStr, metaMaxW).slice(0, 2);
    titleLines.forEach((ln, idx) => {
      ctx.fillText(ln, metaX, headY + 14 + idx * 46);
    });

    ctx.fillStyle = th.muted;
    ctx.font = '500 29px "Plus Jakarta Sans", system-ui, sans-serif';
    const artistY = headY + 14 + titleLines.length * 46 + 6;
    ctx.fillText(String(track?.a || 'NeyhraMusic').slice(0, 42), metaX, artistY);

    // Subtle divider
    const divY = headY + artSz + 52;
    ctx.fillStyle = th.border;
    ctx.fillRect(headX, divY, cardW - 136, 1.5);

    // Lyric lines body (dynamically sized for 1-5 lines)
    const chosen = (Array.isArray(lines) ? lines : []).map((l) => String(l || '').trim()).filter(Boolean).slice(0, 5);
    const bodyMaxW = cardW - 136;
    const fontSize = chosen.length <= 2 ? 60 : chosen.length <= 3 ? 52 : 44;
    const lineH = Math.round(fontSize * 1.32);
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = th.text;

    const wrappedBlocks = chosen.map((l) => wrapCanvasText(ctx, l, bodyMaxW));
    const totalLines = wrappedBlocks.reduce((acc, b) => acc + b.length, 0);
    const blockGap = Math.round(fontSize * 0.42);
    const totalH = totalLines * lineH + Math.max(0, wrappedBlocks.length - 1) * blockGap;

    const bodyTop = divY + 52;
    const bodyBottom = cardY + cardH - 130;
    let curY = Math.max(bodyTop, bodyTop + ((bodyBottom - bodyTop) - totalH) / 2);

    for (const block of wrappedBlocks) {
      for (const ln of block) {
        if (curY + lineH > bodyBottom + 24) break;
        ctx.fillText(ln, headX, curY);
        curY += lineH;
      }
      curY += blockGap;
    }

    // Footer brand mark
    const footY = cardY + cardH - 74;
    ctx.fillStyle = th.muted;
    ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('NeyhraMusic', headX, footY);

    ctx.textAlign = 'right';
    ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('music.neyhraplayground.my.id', cardX + cardW - 68, footY);
    ctx.textAlign = 'left';
  }

  window.NM_EXTRAS = {
    AMBIENCE_MODES,
    CARD_THEMES,
    getAmbience: () => ({ ...ambState }),
    setAmbience,
    setAmbienceVolume,
    renderLyricCardCanvas
  };
})();
