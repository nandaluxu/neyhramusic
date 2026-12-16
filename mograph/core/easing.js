/* Easing, cubic-bezier, and damped spring math shared across all mograph effects & scenes */

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (Math.abs(b - a) < 1e-9 ? 0 : (v - a) / (b - a));
export const smooth01 = (v) => {
  const c = clamp(v, 0, 1);
  return c * c * (3 - 2 * c);
};

// Bracketed Newton-Raphson + bisection cubic-bezier solver (matches extras.js)
export function makeCubicBezier(x1, y1, x2, y2) {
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
        u = next > lo && next < hi ? next : (lo + hi) * 0.5;
      } else {
        u = (lo + hi) * 0.5;
      }
    }
    return sampleY(u);
  };
}

export const EASE_IN = makeCubicBezier(0.68, 0.0, 0.92, 0.65);
export const EASE_OUT = makeCubicBezier(0.16, 1.0, 0.30, 1.0);
export const EASE_IN_OUT = makeCubicBezier(0.76, 0.0, 0.24, 1.0);
export const EASE_OUT_BACK = makeCubicBezier(0.22, 1.18, 0.36, 1.0);
export const EASE_UI_SNAPPY = makeCubicBezier(0.20, 0.90, 0.22, 1.0);
export const EASE_AM_IN_OUT = makeCubicBezier(0.78, 0.0, 0.27, 1.0);
export const EASE_AM_SMOOTH = makeCubicBezier(0.42, 0.0, 0.498, 1.0);
export const EASE_AM_WHIP = makeCubicBezier(0.68, 0.0, 0.28, 1.0);

// Analytical underdamped spring response evaluated in seconds (stateless & frame-rate independent)
export function spring01(elapsedSec, { stiffness = 240, damping = 22, mass = 1 } = {}) {
  if (elapsedSec <= 0) return 0;
  const w0 = Math.sqrt(Math.max(1, stiffness) / Math.max(0.05, mass));
  const zeta = Math.max(0.15, damping / (2 * Math.sqrt(stiffness * mass)));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const env = Math.exp(-zeta * w0 * elapsedSec);
    if (env < 1e-4) return 1;
    return 1 - env * (Math.cos(wd * elapsedSec) + (zeta * w0 / wd) * Math.sin(wd * elapsedSec));
  }
  const env = Math.exp(-w0 * elapsedSec);
  if (env < 1e-4) return 1;
  return 1 - env * (1 + w0 * elapsedSec);
}
