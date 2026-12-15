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
    { id: 'editorial', name: 'Editorial Serif' },
    { id: 'vinyl', name: 'Vinyl Retro' },
    { id: 'mono', name: 'Terminal Mono' }
  ];

  let cardFontsLoaded = false;
  function ensureCardFonts() {
    if (cardFontsLoaded) return Promise.resolve();
    cardFontsLoaded = true;
    try {
      if (!document.getElementById('nmCardExtraFonts')) {
        const link = document.createElement('link');
        link.id = 'nmCardExtraFonts';
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Playfair+Display:ital,wght@0,700;1,700&family=Space+Grotesk:wght@600;700&display=swap';
        document.head.appendChild(link);
      }
      if (document.fonts && document.fonts.ready) {
        return Promise.race([
          document.fonts.ready.catch(() => {}),
          new Promise((r) => setTimeout(r, 900))
        ]);
      }
    } catch {}
    return Promise.resolve();
  }

  function getStyleSpec(styleId) {
    switch (styleId) {
      case 'editorial':
        return {
          id: 'editorial',
          lyricFont: (sz) => `italic 700 ${sz}px "Playfair Display", Georgia, "Times New Roman", serif`,
          titleFont: (sz) => `700 ${sz}px "Playfair Display", Georgia, serif`,
          metaFont: (sz) => `500 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`,
          cardRadius: 16,
          covRadius: 12,
          align: 'center',
          showQuote: true,
          fontScale: 1.02
        };
      case 'vinyl':
        return {
          id: 'vinyl',
          lyricFont: (sz) => `700 ${sz}px "Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif`,
          titleFont: (sz) => `700 ${sz}px "Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif`,
          metaFont: (sz) => `500 ${sz}px "Space Grotesk", system-ui, sans-serif`,
          cardRadius: 24,
          covRadius: 12,
          align: 'left',
          showQuote: true,
          fontScale: 0.98
        };
      case 'mono':
        return {
          id: 'mono',
          lyricFont: (sz) => `700 ${sz}px "JetBrains Mono", ui-monospace, Consolas, monospace`,
          titleFont: (sz) => `700 ${sz}px "JetBrains Mono", ui-monospace, monospace`,
          metaFont: (sz) => `500 ${sz}px "JetBrains Mono", ui-monospace, monospace`,
          cardRadius: 8,
          covRadius: 6,
          align: 'left',
          showQuote: false,
          fontScale: 0.86
        };
      default:
        return {
          id: 'glass',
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

  async function renderLyricCardCanvas(canvas, { track, lines, themeId = 'obsidian', styleId = 'glass', aspectRatio = '4:5' }) {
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

    const padX = isSq ? 66 : 74;
    const padY = isSq ? 66 : 112;
    const cardX = padX;
    const cardY = padY;
    const cardW = W - padX * 2;
    const cardH = H - padY * 2;
    const cardRad = Math.round(st.cardRadius * 1.25);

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
    ctx.lineWidth = st.id === 'mono' ? 2.5 : 2;
    ctx.strokeStyle = th.border;
    ctx.stroke();

    if (st.id === 'editorial') {
      roundRectPath(ctx, cardX + 16, cardY + 16, cardW - 32, cardH - 32, Math.max(8, cardRad - 8));
      ctx.lineWidth = 1;
      ctx.strokeStyle = hexToRgba(th.text, isLight ? 0.14 : 0.16);
      ctx.stroke();
    } else if (st.id === 'glass') {
      const rimGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
      rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
      rimGrad.addColorStop(0.5, isLight ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.28)');
      rimGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rimGrad;
      ctx.fillRect(cardX + 44, cardY + 1, cardW - 88, 2);
    } else if (st.id === 'mono') {
      ctx.fillStyle = th.accent;
      ctx.fillRect(cardX + 22, cardY + 22, 16, 2);
      ctx.fillRect(cardX + 22, cardY + 22, 2, 16);
      ctx.fillRect(cardX + cardW - 38, cardY + 22, 16, 2);
      ctx.fillRect(cardX + cardW - 24, cardY + 22, 2, 16);
    }
    ctx.restore();

    const innerPad = isSq ? 58 : 68;
    const headX = cardX + innerPad;
    const headY = cardY + (isSq ? 54 : 68);
    const artSz = isSq ? 108 : 124;

    if (st.id === 'vinyl') {
      drawMiniVinylDisc(ctx, headX + artSz + 10, headY + artSz / 2, artSz * 0.45, 0.35, th.accent, isLight);
    }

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

    const metaX = headX + artSz + (st.id === 'vinyl' ? 66 : 32);
    const metaMaxW = cardX + cardW - innerPad - metaX;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    if (st.id === 'mono') {
      ctx.fillStyle = th.accent;
      ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText('TRACK // LYRIC SHEET', metaX, headY + 4);
    }
    ctx.fillStyle = th.text;
    ctx.font = st.titleFont(isSq ? 34 : 38);
    const titleStr = String(track?.t || 'Tanpa Judul');
    const titleLines = wrapCanvasText(ctx, titleStr, metaMaxW).slice(0, 2);
    const titleStartY = headY + (st.id === 'mono' ? 30 : 12);
    titleLines.forEach((ln, idx) => {
      ctx.fillText(ln, metaX, titleStartY + idx * (isSq ? 40 : 45));
    });

    ctx.fillStyle = th.muted;
    ctx.font = st.metaFont(isSq ? 25 : 28);
    const artistY = titleStartY + titleLines.length * (isSq ? 40 : 45) + 6;
    ctx.fillText(String(track?.a || 'NeyhraMusic').slice(0, 42), metaX, artistY);

    const divY = headY + artSz + (isSq ? 36 : 48);
    const divGrad = ctx.createLinearGradient(headX, divY, cardX + cardW - innerPad, divY);
    divGrad.addColorStop(0, th.border);
    divGrad.addColorStop(0.75, th.border);
    divGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = divGrad;
    ctx.fillRect(headX, divY, cardW - innerPad * 2, 1.5);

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
      if (err?.name === 'AbortError') throw new Error('Koneksi audio timeout');
      throw err;
    } finally {
      clearTimeout(timer);
      if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
    }
  }

  async function fetchSameOriginAudioBlobUrl(trackId, { signal = null, onProgress = null } = {}) {
    if (!trackId) throw new Error('ID lagu tidak ditemukan');
    const checkAbort = () => {
      if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
    };
    const emit = (pct, label) => {
      if (typeof onProgress === 'function') {
        try { onProgress({ stage: 'audio', pct, label }); } catch {}
      }
    };

    // 1. Check existing browser blob cache (offline or temp) -> 0ms (2.5s safety cap)
    if (window.NM_API?.getCachedAudioBlobUrl) {
      const hit = await raceWithTimeout(
        window.NM_API.getCachedAudioBlobUrl(trackId).catch(() => null),
        2500,
        null
      );
      checkAbort();
      if (hit) return { url: hit, shouldRevoke: false };
    }

    // 2. Try quick preloadTrackAudio (capped at 9s so slow streams never freeze UI for 28s)
    if (window.NM_API?.preloadTrackAudio) {
      emit(2, 'Mengambil audio dari cache/server...');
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
      const chunkUrl = `/api/music/offline-chunk?id=${encodeURIComponent(trackId)}&start=${offset}&end=${end}`;
      let fetched = null;
      let lastErr = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        checkAbort();
        try {
          fetched = await fetchChunkWithTimeout(chunkUrl, 12000, signal);
          break;
        } catch (err) {
          if (err?.name === 'AbortError') throw err;
          lastErr = err;
          await new Promise((r) => setTimeout(r, 450));
        }
      }
      if (!fetched) {
        throw new Error(`Gagal memuat audio lagu (${lastErr?.message || 'timeout'}). Coba putar lagu dulu lalu ekspor lagi.`);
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
        cleaned.push({ text: txt, startSec, endSec });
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

  async function probeWebCodecs(W, H, targetFps, sampleRate, numberOfChannels) {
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
    const videoCodecs = ['avc1.42001f', 'avc1.4d0028', 'avc1.640028'];
    let videoConfig = null;
    for (const c of videoCodecs) {
      for (const accel of ['prefer-hardware', 'no-preference']) {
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
            break;
          }
        } catch {}
      }
      if (videoConfig) break;
    }
    if (!videoConfig) return null;

    const audioCandidates = [
      { codec: 'mp4a.40.2', muxCodec: 'aac', sampleRate, numberOfChannels, bitrate: 128000 },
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
    if (!track?.id) throw new Error('Lagu tidak memiliki ID audio.');
    if (!items.length) throw new Error('Pilih minimal 1 baris lirik.');

    const notify = (info) => {
      if (typeof onProgress === 'function') {
        try { onProgress(info); } catch {}
      }
    };

    notify({ stage: 'audio', pct: 0, label: 'Menyiapkan audio lagu...' });
    const [audioBlobInfo, coverImg, brandIcon] = await Promise.all([
      fetchSameOriginAudioBlobUrl(track.id, { signal, onProgress: notify }),
      loadCoverImage(track.img || ''),
      loadBrandIcon()
    ]);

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
        notify({ stage: 'audio', pct: 5, label: 'Mendekode audio untuk render halus...' });
        const rawBuf = await (await fetch(audioBlobInfo.url, { signal })).arrayBuffer();
        decCtx = new Ctx();
        decodedAudioBuf = await raceWithTimeout(decCtx.decodeAudioData(rawBuf), 12000, null);
        if (decodedAudioBuf) {
          audioDur = decodedAudioBuf.duration || audioDur;
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
        decodedAudioBuf = null;
      } finally {
        try { if (decCtx) await decCtx.close(); } catch {}
      }
    }

    let tempAudio = null;
    if (!decodedAudioBuf) {
      tempAudio = new Audio();
      tempAudio.src = audioBlobInfo.url;
      tempAudio.preload = 'auto';
      tempAudio.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('Audio terlalu lama dimuat')), 12000);
        tempAudio.addEventListener('loadedmetadata', () => { clearTimeout(t); resolve(); }, { once: true });
        tempAudio.addEventListener('error', () => { clearTimeout(t); reject(new Error('Gagal membaca metadata audio')); }, { once: true });
        tempAudio.load();
      });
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
      clipStart = Math.max(0, firstStart - 0.35);
      clipDur = Math.max(6, Math.min(60, (lastEnd - clipStart) + 1.5));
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
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
    const th = CARD_THEMES.find((x) => x.id === themeId) || CARD_THEMES[0];
    const isLight = th.id === 'paper';

    const cardX = isSq ? 40 : 48;
    const cardY = isSq ? 38 : 58;
    const cardW = W - cardX * 2;
    const cardH = H - cardY * 2;
    const innerPad = isSq ? 38 : 44;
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
      if (lyricBlur && wordRows.length && nearClipWindow) {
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

    // Pre-bake static card chrome for active style ('glass' | 'editorial' | 'vinyl' | 'mono')
    const headX = cardX + innerPad;
    const headY = cardY + (isSq ? 34 : 42);
    const covSize = isSq ? 66 : 76;
    const divY = headY + covSize + (isSq ? 18 : 24);
    const chromeCanvas = document.createElement('canvas');
    chromeCanvas.width = W;
    chromeCanvas.height = H;
    const cctx = chromeCanvas.getContext('2d');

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
    cctx.lineWidth = st.id === 'mono' ? 2 : 1.5;
    cctx.strokeStyle = th.border;
    cctx.stroke();

    if (st.id === 'editorial') {
      roundRectPath(cctx, cardX + 11, cardY + 11, cardW - 22, cardH - 22, Math.max(6, st.cardRadius - 6));
      cctx.lineWidth = 1;
      cctx.strokeStyle = hexToRgba(th.text, isLight ? 0.14 : 0.16);
      cctx.stroke();
    } else if (st.id === 'glass') {
      const topRimC = cctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
      topRimC.addColorStop(0, 'rgba(255,255,255,0)');
      topRimC.addColorStop(0.5, isLight ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.26)');
      topRimC.addColorStop(1, 'rgba(255,255,255,0)');
      cctx.fillStyle = topRimC;
      cctx.fillRect(cardX + 36, cardY + 1, cardW - 72, 1.5);
    } else if (st.id === 'mono') {
      cctx.fillStyle = th.accent;
      cctx.fillRect(cardX + 16, cardY + 16, 12, 2);
      cctx.fillRect(cardX + 16, cardY + 16, 2, 12);
      cctx.fillRect(cardX + cardW - 28, cardY + 16, 12, 2);
      cctx.fillRect(cardX + cardW - 18, cardY + 16, 2, 12);
    }
    cctx.restore();

    if (st.id !== 'vinyl') {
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

    const metaX = headX + covSize + (st.id === 'vinyl' ? 44 : 20);
    const metaMaxW = cardX + cardW - innerPad - metaX;
    cctx.fillStyle = th.muted;
    cctx.font = st.id === 'mono' ? '700 11px "JetBrains Mono", ui-monospace, monospace' : '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
    cctx.fillText(st.id === 'mono' ? 'REC // NEYHRAMUSIC' : 'LYRICS · NEYHRAMUSIC', metaX + 13, headY + 12);
    cctx.fillStyle = th.text;
    cctx.font = st.titleFont(isSq ? 21 : 24);
    const titleLineBaked = wrapCanvasText(cctx, track.t || 'Tanpa Judul', metaMaxW)[0] || '';
    cctx.fillText(titleLineBaked, metaX, headY + (isSq ? 37 : 42));
    cctx.fillStyle = th.muted;
    cctx.font = st.metaFont(isSq ? 15 : 17);
    const artistLineBaked = wrapCanvasText(cctx, track.a || 'NeyhraMusic', metaMaxW)[0] || '';
    cctx.fillText(artistLineBaked, metaX, headY + (isSq ? 58 : 66));

    const hDivC = cctx.createLinearGradient(headX, divY, cardX + cardW - innerPad, divY);
    hDivC.addColorStop(0, th.border);
    hDivC.addColorStop(0.75, th.border);
    hDivC.addColorStop(1, 'rgba(255,255,255,0)');
    cctx.fillStyle = hDivC;
    cctx.fillRect(headX, divY, cardW - innerPad * 2, 1);

    // Fixed quotation mark: cleanly tucked into TOP-RIGHT of lyric stage (never overlaps lyrics!)
    if (st.showQuote) {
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
        const vig = ctx.createLinearGradient(0, 0, 0, H);
        vig.addColorStop(0, 'rgba(8,8,10,0.28)');
        vig.addColorStop(0.55, 'rgba(8,8,10,0.44)');
        vig.addColorStop(1, 'rgba(8,8,10,0.72)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
      } else {
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, th.bg1);
        grad.addColorStop(1, th.bg2);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // Dual drifting ambient glow orbs
        const orbX = W * (0.26 + 0.14 * Math.sin(elapsedSec * 0.45));
        const orbY = H * (0.20 + 0.08 * Math.cos(elapsedSec * 0.38));
        const rad1 = ctx.createRadialGradient(orbX, orbY, 20, orbX, orbY, 410 + smoothBass * 50);
        rad1.addColorStop(0, hexToRgba(th.accent, isLight ? 0.05 : (0.09 + smoothBass * 0.06)));
        rad1.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rad1;
        ctx.fillRect(0, 0, W, H);

        const orb2X = W * (0.78 - 0.10 * Math.cos(elapsedSec * 0.35));
        const orb2Y = H * (0.82 - 0.07 * Math.sin(elapsedSec * 0.42));
        const rad2 = ctx.createRadialGradient(orb2X, orb2Y, 20, orb2X, orb2Y, 360);
        rad2.addColorStop(0, hexToRgba(th.accent, isLight ? 0.035 : 0.06));
        rad2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rad2;
        ctx.fillRect(0, 0, W, H);
      }

      // 2. Blit pre-baked frosted card + cover + header + footer icon (0ms shadowBlur cost!)
      if (!isLight && smoothBass > 0.12) {
        const halo = ctx.createRadialGradient(headX + covSize / 2, headY + covSize / 2, 10, headX + covSize / 2, headY + covSize / 2, 68 + smoothBass * 28);
        halo.addColorStop(0, hexToRgba(th.accent, smoothBass * 0.28));
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(headX - 36, headY - 36, covSize + 72, covSize + 72);
      }
      ctx.drawImage(chromeCanvas, 0, 0);

      if (st.id === 'vinyl') {
        drawMiniVinylDisc(ctx, headX + covSize + 6, headY + covSize / 2, covSize * 0.45, elapsedSec * 1.45, th.accent, isLight);
        ctx.save();
        roundRectPath(ctx, headX, headY, covSize, covSize, st.covRadius);
        ctx.clip();
        if (coverImg) {
          const s = Math.max(covSize / coverImg.width, covSize / coverImg.height);
          const dw = coverImg.width * s;
          const dh = coverImg.height * s;
          ctx.drawImage(coverImg, headX + (covSize - dw) / 2, headY + (covSize - dh) / 2, dw, dh);
        } else {
          ctx.fillStyle = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.12)';
          ctx.fillRect(headX, headY, covSize, covSize);
        }
        ctx.restore();
        ctx.save();
        roundRectPath(ctx, headX, headY, covSize, covSize, st.covRadius);
        ctx.lineWidth = 1;
        ctx.strokeStyle = isLight ? 'rgba(22,21,19,0.12)' : 'rgba(255,255,255,0.22)';
        ctx.stroke();
        ctx.restore();
      }

      const pulse = 0.55 + 0.45 * Math.sin(elapsedSec * 4.5);
      ctx.fillStyle = st.id === 'mono' ? hexToRgba('#ef4444', pulse) : hexToRgba(th.accent, pulse);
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
      if (liveAnalyser) liveAnalyser.getByteFrequencyData(freqBins);
      let bassSum = 0;
      for (let b = 0; b < 6; b++) bassSum += freqBins[b] || 0;
      const rawBass = (bassSum / (6 * 255));
      smoothBass += (rawBass - smoothBass) * (1 - Math.pow(1 - 0.22, dtScale));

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
      const wc = await probeWebCodecs(W, H, targetFps, sr, numCh);
      if (wc) {
        const { mux, videoConfig, audioConfig, audioMuxCodec } = wc;
        let vEnc = null;
        let aEnc = null;
        try {
          if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');

          const target = new mux.ArrayBufferTarget();
          const mp4Muxer = new mux.Muxer({
            target,
            video: { codec: 'avc', width: W, height: H },
            audio: { codec: audioMuxCodec, numberOfChannels: numCh, sampleRate: audioConfig.sampleRate || sr },
            fastStart: 'in-memory',
            firstTimestampBehavior: 'offset'
          });

          let encoderErr = null;
          vEnc = new VideoEncoder({
            output: (chunk, meta) => mp4Muxer.addVideoChunk(chunk, meta),
            error: (e) => { encoderErr = e; }
          });
          vEnc.configure(videoConfig);

          aEnc = new AudioEncoder({
            output: (chunk, meta) => mp4Muxer.addAudioChunk(chunk, meta),
            error: (e) => { encoderErr = e; }
          });
          aEnc.configure(audioConfig);

          // Build mono PCM mix for fast offline FFT visualizer
          const ch0 = decodedAudioBuf.getChannelData(0);
          const ch1 = numCh > 1 ? decodedAudioBuf.getChannelData(1) : null;
          const monoPcm = ch1 ? new Float32Array(ch0.length) : ch0;
          if (ch1) {
            for (let i = 0; i < ch0.length; i++) monoPcm[i] = (ch0[i] + ch1[i]) * 0.5;
          }

          // Phase 1: Encode sliced audio PCM (takes < 0.4s)
          notify({ stage: 'recording', pct: 6, label: 'Menyusun trek audio MP4...' });
          const startSample = Math.max(0, Math.floor(clipStart * sr));
          const totalAudioSamples = Math.min(ch0.length - startSample, Math.max(1, Math.floor(clipDur * sr)));
          const chunkSamples = 4096;
          for (let off = 0; off < totalAudioSamples; off += chunkSamples) {
            if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
            if (encoderErr) throw encoderErr;
            const n = Math.min(chunkSamples, totalAudioSamples - off);
            const planar = new Float32Array(n * numCh);
            planar.set(ch0.subarray(startSample + off, startSample + off + n), 0);
            if (numCh > 1 && ch1) {
              planar.set(ch1.subarray(startSample + off, startSample + off + n), n);
            }
            if (fadeIn > 0.01 || fadeOut > 0.01) {
              const fadeInSamples = Math.round(fadeIn * sr);
              const fadeOutSamples = Math.round(fadeOut * sr);
              const fadeOutStart = totalAudioSamples - fadeOutSamples;
              for (let s = 0; s < n; s++) {
                const gIdx = off + s;
                let gain = 1;
                if (fadeInSamples > 0 && gIdx < fadeInSamples) {
                  gain *= 0.5 * (1 - Math.cos(Math.PI * (gIdx / fadeInSamples)));
                }
                if (fadeOutSamples > 0 && gIdx >= fadeOutStart) {
                  const rem = Math.max(0, totalAudioSamples - gIdx);
                  gain *= 0.5 * (1 - Math.cos(Math.PI * (rem / fadeOutSamples)));
                }
                if (gain < 0.9999) {
                  planar[s] *= gain;
                  if (numCh > 1 && ch1) planar[n + s] *= gain;
                }
              }
            }
            const ad = new AudioData({
              format: 'f32-planar',
              sampleRate: sr,
              numberOfFrames: n,
              numberOfChannels: numCh,
              timestamp: Math.round((off / sr) * 1_000_000),
              data: planar
            });
            aEnc.encode(ad);
            ad.close();
            while (aEnc.encodeQueueSize > 8) {
              await new Promise((r) => setTimeout(r, 4));
            }
          }
          await aEnc.flush();

          // Phase 2: Deterministic offline frame-by-frame video render (0 dropped frames + iOS VideoToolbox anti-stall!)
          const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '')
            || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
          const totalFrames = Math.max(1, Math.round(clipDur * targetFps));
          const frameDurUs = Math.round(1_000_000 / targetFps);
          const dtFixed = 1 / targetFps;
          const keyInterval = targetFps * 2;
          const maxQueue = isIOS ? 4 : (isMobile ? 2 : 5);
          let lastUiYield = performance.now();

          for (let f = 0; f < totalFrames; f++) {
            if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
            if (encoderErr) throw encoderErr;
            if (vEnc.state !== 'configured') throw new Error('Encoder video berhenti mendadak.');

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
            computeOfflineSpectrum(monoPcm, sr, absSec, freqBins);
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
            if (now - lastUiYield >= 75 || f === totalFrames - 1) {
              lastUiYield = now;
              const pct = Math.min(98, 8 + Math.round(((f + 1) / totalFrames) * 90));
              notify({
                stage: 'recording',
                pct,
                label: `Merender MP4 ${targetFps}fps · ${pct}% (frame ${f + 1}/${totalFrames})...`
              });
              await new Promise((r) => setTimeout(r, 0));
            }
          }

          notify({ stage: 'finalizing', pct: 99, label: 'Menyelesaikan file MP4...' });
          if (vEnc.state === 'configured') {
            await raceWithTimeout(vEnc.flush().catch(() => {}), 6000, null);
          }
          try { vEnc.close(); } catch {}
          try { aEnc.close(); } catch {}
          mp4Muxer.finalize();

          if (audioBlobInfo.shouldRevoke) {
            try { URL.revokeObjectURL(audioBlobInfo.url); } catch {}
          }
          const outBlob = new Blob([target.buffer], { type: 'video/mp4' });
          notify({ stage: 'finalizing', pct: 100, label: 'Selesai!' });
          return { blob: outBlob, ext: 'mp4', durationSec: clipDur };
        } catch (err) {
          try { vEnc?.close(); } catch {}
          try { aEnc?.close(); } catch {}
          if (err?.name === 'AbortError' || signal?.aborted) {
            if (audioBlobInfo.shouldRevoke) {
              try { URL.revokeObjectURL(audioBlobInfo.url); } catch {}
            }
            throw new DOMException('Dibatalkan', 'AbortError');
          }
          // If WebCodecs failed mid-way and MediaRecorder is unavailable, surface error; else fall through to fallback
          if (!codec) {
            if (audioBlobInfo.shouldRevoke) {
              try { URL.revokeObjectURL(audioBlobInfo.url); } catch {}
            }
            throw err;
          }
        }
      }
    }

    // ========== PATH B: HARDENED MEDIARECORDER FALLBACK (FOR BROWSERS WITHOUT WEBCODECS) ==========
    if (!codec) {
      if (audioBlobInfo.shouldRevoke) {
        try { URL.revokeObjectURL(audioBlobInfo.url); } catch {}
      }
      throw new Error('Browser ini belum mendukung perekaman video.');
    }
    if (!tempAudio) {
      tempAudio = new Audio();
      tempAudio.src = audioBlobInfo.url;
      tempAudio.preload = 'auto';
      tempAudio.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('Audio terlalu lama dimuat')), 12000);
        tempAudio.addEventListener('loadedmetadata', () => { clearTimeout(t); resolve(); }, { once: true });
        tempAudio.addEventListener('error', () => { clearTimeout(t); reject(new Error('Gagal membaca metadata audio')); }, { once: true });
        tempAudio.load();
      });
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

        notify({ stage: 'finalizing', pct: 100, label: 'Menyelesaikan file video...' });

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
            label: `Merekam video ${targetFps}fps · ${pct}% (${Math.min(Math.round(clipDur), Math.round(elapsed))}/${Math.round(clipDur)} dtk)...`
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
    exportLyricVideo
  };
})();
