/* Lightweight 2D camera rig & subtle organic ambient float for UI/UX mograph scenes */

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
