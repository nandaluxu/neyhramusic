/* Offscreen sprite cache for zero-filter, zero-shadowBlur 60 FPS Canvas 2D rendering */
import { roundRectPath } from './draw.js';

export function createSpriteCache({ isMobile = false } = {}) {
  const sprites = new Map();
  const resScale = isMobile ? 1.25 : 1.5;

  const tintCanvas = document.createElement('canvas');
  tintCanvas.width = 4;
  tintCanvas.height = 4;
  const tintCtx = tintCanvas.getContext('2d');

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil(w));
    c.height = Math.max(2, Math.ceil(h));
    return c;
  }

  function getTextSprite(key, text, fontStr, fontSize, width, color, { withBlur = false } = {}) {
    const hit = sprites.get(key);
    if (hit) return hit;

    const pad = Math.max(5, Math.ceil(fontSize * 0.22));
    const lw = Math.max(4, width) + pad * 2;
    const lh = fontSize * 1.34 + pad * 2;
    const sw = Math.max(2, Math.ceil(lw * resScale));
    const sh = Math.max(2, Math.ceil(lh * resScale));

    const fill = makeCanvas(sw, sh);
    const g = fill.getContext('2d');
    g.scale(resScale, resScale);
    g.font = fontStr;
    g.fillStyle = color;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(text, pad, lh * 0.5);

    let blur = null;
    let blw = 0;
    let blh = 0;
    if (withBlur) {
      const bs = 0.28;
      const bpad = 4;
      const dw = Math.max(2, Math.ceil(lw * bs));
      const dh = Math.max(2, Math.ceil(lh * bs));
      blur = makeCanvas(dw + bpad * 2, dh + bpad * 2);
      const bctx = blur.getContext('2d');
      bctx.imageSmoothingEnabled = true;
      bctx.shadowColor = color;
      bctx.shadowBlur = 4;
      bctx.drawImage(fill, bpad, bpad, dw, dh);
      bctx.shadowBlur = 0;
      blw = blur.width / bs;
      blh = blur.height / bs;
    }

    const sp = { fill, blur, sw, sh, lw: sw / resScale, lh: sh / resScale, s: resScale, pad, padX: pad * resScale, blw, blh };
    sprites.set(key, sp);
    return sp;
  }

  // Pre-bake a soft rounded card shadow once so main ctx never runs shadowBlur per frame
  function getCardShadowSprite(key, w, h, radius, { blur = 36, offsetY = 18, color = 'rgba(0,0,0,0.42)' } = {}) {
    const hit = sprites.get(key);
    if (hit) return hit;

    const ds = 0.35; // downsample factor for ultra-fast smooth shadow baking
    const pad = Math.ceil(blur * 1.45 + Math.abs(offsetY));
    const lw = w + pad * 2;
    const lh = h + pad * 2;
    const c = makeCanvas(lw * ds, lh * ds);
    const g = c.getContext('2d');
    g.scale(ds, ds);
    g.shadowColor = color;
    g.shadowBlur = blur;
    g.shadowOffsetX = 0;
    g.shadowOffsetY = offsetY;
    g.fillStyle = color;
    roundRectPath(g, pad, pad, w, h, radius);
    g.fill();
    g.shadowBlur = 0;
    // Punch out interior so translucent glass cards never muddy over their own shadow
    g.globalCompositeOperation = 'destination-out';
    roundRectPath(g, pad + 1, pad + 1, Math.max(1, w - 2), Math.max(1, h - 2), Math.max(0, radius - 1));
    g.fill();

    const sp = { canvas: c, pad, lw, lh };
    sprites.set(key, sp);
    return sp;
  }

  function tint(sp, fillStyleOrGrad) {
    if (tintCanvas.width < sp.sw || tintCanvas.height < sp.sh) {
      tintCanvas.width = Math.max(tintCanvas.width, sp.sw);
      tintCanvas.height = Math.max(tintCanvas.height, sp.sh);
    }
    tintCtx.globalCompositeOperation = 'source-over';
    tintCtx.clearRect(0, 0, sp.sw, sp.sh);
    tintCtx.drawImage(sp.fill, 0, 0);
    tintCtx.globalCompositeOperation = 'source-in';
    tintCtx.fillStyle = fillStyleOrGrad;
    tintCtx.fillRect(0, 0, sp.sw, sp.sh);
    tintCtx.globalCompositeOperation = 'source-over';
    return tintCanvas;
  }

  function dispose() {
    for (const sp of sprites.values()) {
      if (sp.fill) sp.fill.width = 0;
      if (sp.blur) sp.blur.width = 0;
      if (sp.canvas) sp.canvas.width = 0;
    }
    sprites.clear();
    tintCanvas.width = 0;
  }

  return { getTextSprite, getCardShadowSprite, tint, tintCtx, tintCanvas, dispose, size: () => sprites.size };
}
