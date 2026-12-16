/* Scene: Mograph — faithful Alight Motion XML editorial motion graphics (8-null 3D perspective camera, exact cubicBezier/elastic/step curves, 45-deg diagonal stripes punchout, blink2 strobe, parallax hairlines & golden light-leak transition) */
import { clamp, lerp, smooth01, makeCubicBezier } from '../core/easing.js';
import { buildLineTimings } from '../core/timeline.js';
import { FONT_DISPLAY, FONT_BODY, roundRectPath, getTrackMeta } from '../core/draw.js';
import { parseRgb, hexToRgba, mixHex } from '../core/color.js';
import { createSpriteCache } from '../core/sprite-cache.js';
import { normalizeLines } from '../ui/status-island.js';

function blendHexStr(hexA, hexB, t) {
  const [r1, g1, b1] = parseRgb(hexA);
  const [r2, g2, b2] = parseRgb(hexB);
  const k = clamp(t, 0, 1);
  const r = clamp(Math.round(r1 + (r2 - r1) * k), 0, 255);
  const g = clamp(Math.round(g1 + (g2 - g1) * k), 0, 255);
  const b = clamp(Math.round(b1 + (b2 - b1) * k), 0, 255);
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// Reference composition geometry from Proyek Baru 40.xml (1080x1350, 30fps, 16232ms)
const REF_W = 1080;
const REF_H = 1350;
const FOCAL = 1169.13; // REF_H * sqrt(3) / 2 (exact AM 60-deg vertical FOV)
const AM_BASE_FONT = 44; // AM size="18" calibrated to 1080x1350 logical pixels
const DEG = Math.PI / 180;

// Exact cubic-bezier curves ported verbatim from Proyek Baru 40.xml
const CB_INTRO_S1 = makeCubicBezier(0.0, 1.0, 0.26913613, 0.9877154);
const CB_INTRO_S2 = makeCubicBezier(0.87041277, 0.0, 0.30545506, 1.0);
const CB_NOL1_Z = makeCubicBezier(0.0, 0.56, 0.3, 1.0);
const CB_NOL1_R = makeCubicBezier(0.0, 0.5569016, 0.29670146, 1.0);
const CB_NOL2_Z = makeCubicBezier(0.66592777, 0.0, 0.17043939, 1.0);
const CB_NOL3_Z = makeCubicBezier(0.7048901, 0.0, 0.31977916, 1.0);
const CB_NOL4_Y = makeCubicBezier(0.7900388, 0.0, 0.19404554, 1.0);
const CB_NOL5_Z = makeCubicBezier(0.7375171, 0.0, 0.3406887, 1.0);
const CB_NOL6_Z = makeCubicBezier(0.73353827, 0.0, 0.21871477, 1.0);
const CB_NOL8_X = makeCubicBezier(0.0, 0.5823238, 0.28715208, 1.0);
const CB_NOL8_R = makeCubicBezier(0.0, 0.58, 0.29, 1.0);
const CB_STRIPE_IN = makeCubicBezier(0.42, 0.0, 0.31102556, 1.0);
const CB_STRIPE_OUT = makeCubicBezier(0.8592718, 0.0, 1.0, 1.0);
const CB_STRIPE_OPEN = makeCubicBezier(0.0, 1.0, 0.58, 1.0);
const CB_TXT_XFORM = makeCubicBezier(0.42, 0.0, 0.58, 1.0);
const CB_GRP1_P2 = makeCubicBezier(0.0, 0.5, 0.4, 1.0);
const CB_GRP1_P3 = makeCubicBezier(0.0, 0.3562532, 0.31022978, 1.0);
const CB_GRP1_P3_OP = makeCubicBezier(0.0, 0.483194, 0.35161045, 1.0);
const CB_SQ_ROT = makeCubicBezier(0.0, 0.5405221, 0.58, 1.0);
// Smooth continuous Bento-style flow curves for real-time camera transitions (zero hard stop-and-go)
const CB_FLOW_IN = makeCubicBezier(0.42, 0.0, 0.48, 1.0);
const CB_FLOW_OUT = makeCubicBezier(0.18, 0.90, 0.28, 1.0);
const CB_WHIP_ZOOM = makeCubicBezier(0.20, 0.94, 0.24, 1.0);
const CB_WHIP_PAN = makeCubicBezier(0.62, 0.0, 0.22, 1.0);
const CB_INTRO_SWELL = makeCubicBezier(0.56, 0.0, 0.22, 1.0);
const CB_INTRO_DIP = makeCubicBezier(0.32, 0.02, 0.42, 1.0);

// Stateless Alight Motion elastic & reverse-elastic (calibrated to elastic 0.183 1.0 0.083 0.528)
function amElastic(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const p = 0.32;
  return 1 + Math.pow(2, -9.2 * t) * Math.sin((t - p * 0.25) * (Math.PI * 2) / p) * 0.92;
}
const amReverseElastic = (t) => 1 - amElastic(1 - t);
const STEP_HOLD = (t) => (t >= 1 ? 1 : 0);

// Stateless Alight Motion keyframe track evaluator (kfs sorted by t)
function evalKf(kfs, t) {
  if (t <= kfs[0].t) return kfs[0].v;
  const last = kfs[kfs.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 1; i < kfs.length; i++) {
    const a = kfs[i - 1];
    const b = kfs[i];
    if (t <= b.t) {
      const span = b.t - a.t;
      if (span <= 1e-7) return b.v;
      const u = (t - a.t) / span;
      const e = b.ease ? b.ease(u) : u;
      return a.v + (b.v - a.v) * e;
    }
  }
  return last.v;
}

// Soft stateless shimmer pulse replacing hard 0% blink cutouts so lyrics & cover never disappear
function amBlinkAlpha(localSec, freq, minAlpha = 0.72) {
  if (!Number.isFinite(freq) || freq <= 0.25) return 1;
  const t = Math.max(0, localSec);
  const strength = clamp((freq - 0.25) / 7.5, 0, 1);
  const wave = 0.5 + 0.5 * Math.sin(t * 10.5 * Math.PI * 2);
  return 1 - strength * (1 - minAlpha) * (1 - wave);
}

// Exact 8-null nested perspective camera chain (Nol 1..Nol 1 Copy 7, u in [0..1] over 4466..13399ms)
const KF_NOL1_Z = [{ t: 0, v: -798 }, { t: 0.199709, v: 0, ease: CB_NOL1_Z }];
const KF_NOL1_R = [{ t: 0, v: -7.682922 }, { t: 0.199709, v: 0, ease: CB_NOL1_R }];
const KF_NOL2_Z = [{ t: 0.065376, v: -188.5 }, { t: 0.218292, v: 0, ease: CB_NOL2_Z }];
const KF_NOL3_Z = [{ t: 0.154931, v: 0 }, { t: 0.311654, v: -243.5, ease: CB_NOL3_Z }];
const KF_NOL4_X = [{ t: 0.259375, v: -0.071533 }, { t: 0.494459, v: 0, ease: CB_NOL4_Y }];
const KF_NOL4_Y = [{ t: 0.259375, v: 841.552612 }, { t: 0.494459, v: -35.908569, ease: CB_NOL4_Y }];
const KF_NOL5_Z = [{ t: 0.419792, v: 0 }, { t: 0.57282, v: 191.5, ease: CB_NOL5_Z }];
const KF_NOL6_Z = [{ t: 0.528042, v: 0 }, { t: 0.692265, v: -295.478271, ease: CB_NOL6_Z }];
const KF_NOL7_Z = [
  { t: 0.58032, v: 371 },
  { t: 0.692265, v: 124, ease: STEP_HOLD },
  { t: 0.860181, v: -1 },
  { t: 1.07657, v: 0 }
];
const KF_NOL8_X = [
  { t: 0.778014, v: 540.071533 },
  { t: 0.860181, v: 540.071533, ease: STEP_HOLD },
  { t: 1.0, v: 477.981964, ease: CB_NOL8_X }
];
const KF_NOL8_Y = [
  { t: 0.778014, v: -166.552673 },
  { t: 0.860181, v: -166.552673, ease: STEP_HOLD },
  { t: 1.0, v: -169.338806, ease: CB_NOL8_X }
];
const KF_NOL8_Z = [
  { t: 0.778014, v: -182.5 },
  { t: 0.860181, v: -632.419373, ease: STEP_HOLD },
  { t: 1.0, v: -632.419373, ease: CB_NOL8_X }
];
const KF_NOL8_R = [
  { t: 0.778014, v: 0 },
  { t: 0.860181, v: -1.097565, ease: STEP_HOLD },
  { t: 0.998209, v: 0, ease: CB_NOL8_R }
];

// Intro cover keyframes (6349821, u in [0..1] over 1233..4499ms)
const KF_INTRO_SCALE = [
  { t: 0, v: 1.0 },
  { t: 0.382731, v: 0.115741, ease: CB_INTRO_S1 },
  { t: 1.0, v: 0.341667, ease: CB_INTRO_S2 }
];
const KF_INTRO_ROT = [
  { t: 0, v: -6.585358 },
  { t: 0.41335, v: 0, ease: amElastic },
  { t: 0.760257, v: -6.585358, ease: amReverseElastic },
  { t: 1.0, v: 0, ease: amElastic }
];
const KF_INTRO_BLINK = [{ t: 0.852113, v: 0.1 }, { t: 0.933864, v: 7.8 }];

// Exact blink2 ramp curves from XML
const KF_BLINK_FAST_IN = [{ t: 0, v: 16 }, { t: 0.003643, v: 7.8 }, { t: 0.103729, v: 0.1 }];
const KF_BLINK_OUTLINE = [{ t: 0.07149, v: 7.7 }, { t: 0.151552, v: 0.1 }];
const KF_BLINK_LINE2 = [{ t: 0.081539, v: 7.8 }, { t: 0.255382, v: 0.1 }];
const KF_BLINK_GRP1 = [{ t: 0.125063, v: 7.8 }, { t: 0.391696, v: 0.1 }];
const KF_BLINK_TOP_OUT = [{ t: 0.650651, v: 0.1 }, { t: 0.783784, v: 7.8 }];
const KF_BLINK_TOP_IN = [{ t: 0.041443, v: 7.8 }, { t: 0.136835, v: 0.1 }];
const KF_BLINK_OVER = [{ t: 0.223539, v: 7.8 }, { t: 0.381517, v: 0.1 }];

// Exact 3D parallax diagonal hairlines & polygons from XML (local to Nol 1)
const HAIRLINES = [
  { start: 0.000, end: 1.000, x: 0, y: 2.5, z: -385.5, sc: 0.771032, w: 1.5, blink: true, tone: 0, pts: [[-655, 26.34], [967.5, 552.34]] },
  { start: 0.026, end: 1.026, x: 0, y: 2.5, z: 96.38, sc: 1.0, w: 1.5, blink: true, tone: 0.15, pts: [[-984.5, -281.16], [1280, -615.66]] },
  { start: 0.000, end: 1.000, x: -78.6, y: -18.0, z: -242.56, sc: 0.900834, w: 1.1, blink: true, tone: 0.32, pts: [[-794.5, 931.89], [824, 111.84]] },
  { start: 0.049, end: 1.049, x: 71.5, y: -34.0, z: -357.5, sc: 0.836364, w: 1.5, blink: true, tone: 0.22, pts: [[-643.5, 125.84], [759, 1453.34]] },
  { start: 0.049, end: 1.049, x: 71.5, y: -34.0, z: -357.5, sc: 0.836364, w: 1.4, blink: true, tone: 0.42, pts: [[-983.71, 1120.19], [571.31, 1516.92], [759, 1453.34], [-983.71, 1120.19]] },
  { start: 0.049, end: 1.049, x: 71.5, y: -34.0, z: -491.0, sc: 0.798896, w: 1.2, blink: true, tone: 0.38, pts: [[-987.16, 1774.49], [575.55, 1269.86], [759, 1453.34], [-987.16, 1774.49]] }
];

const ACCENT_PALETTES = {
  sage: { main: '#6db673', line: '#98c99c', warm: '#dcca7e' },
  blue: { main: '#4f8fd4', line: '#8cb6e3', warm: '#d8c98a' },
  rose: { main: '#cf6786', line: '#e49cb1', warm: '#e6c98e' }
};

export function evalNullChain(u) {
  const t = clamp(u, 0, 1.08);
  const x = evalKf(KF_NOL4_X, t) + evalKf(KF_NOL8_X, t);
  const y = evalKf(KF_NOL4_Y, t) + evalKf(KF_NOL8_Y, t);
  const z = evalKf(KF_NOL1_Z, t)
    + evalKf(KF_NOL2_Z, t)
    + evalKf(KF_NOL3_Z, t)
    + evalKf(KF_NOL5_Z, t)
    + evalKf(KF_NOL6_Z, t)
    + evalKf(KF_NOL7_Z, t)
    + evalKf(KF_NOL8_Z, t);
  const rotDeg = evalKf(KF_NOL1_R, t) + evalKf(KF_NOL8_R, t);
  return { x, y, z, rotRad: rotDeg * DEG };
}

// Deterministic hash for stateless, rewind-safe choreography variation per track
function hashMotionSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || 'mograph');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

const STAGE_B_VARIANT_COUNT = 6;
// Per-variant camera poses & sweeps during Stage B (0=Diagonal, 1=SplitStack, 2=BoxPill, 3=Cascade, 4=MaskCurtain, 5=CrossTilt)
const STAGE_B_POSES = [
  { dx: 0, dy: 0, dz: 0, rot: 0, sx: -16, sy: -6, sz: -32, sr: 1.1 },
  { dx: -12, dy: 18, dz: -46, rot: 1.6, sx: 14, sy: -26, sz: -44, sr: -2.4 },
  { dx: 10, dy: -10, dz: -68, rot: -1.4, sx: -18, sy: 8, sz: -52, sr: 1.8 },
  { dx: 28, dy: 24, dz: -36, rot: -0.9, sx: -48, sy: -36, sz: -42, sr: 1.5 },
  { dx: -26, dy: 6, dz: -52, rot: 0.7, sx: 46, sy: -10, sz: -36, sr: -1.4 },
  { dx: 6, dy: -14, dz: -28, rot: -2.5, sx: -12, sy: 18, sz: -64, sr: 3.6 }
];

// Build deterministic motion choreography across Intro (3), Stage A (3 + cover flip), Stage B (6), Stage C (3), Outro (3)
export function buildMographMotionPlan(meta, lineCount = 4, mode = 'auto') {
  const m = (mode === 'classic' || mode === 'dynamic' || mode === 'calm') ? mode : 'auto';
  const slots = Math.max(1, Math.min(10, Number(lineCount) || 4));
  if (m === 'classic') {
    return {
      mode: 'classic',
      amp: 0.72,
      introStyle: 0,
      aFlip: false,
      aStartRight: false,
      aStyles: [0, 0],
      bSeq: Array.from({ length: slots }, () => 0),
      cStyle: 0,
      outroStyle: 0
    };
  }
  const seed = hashMotionSeed(`${meta?.title || ''}|${meta?.artist || ''}|${slots}|${m}`);
  let pool;
  if (m === 'dynamic') pool = [1, 2, 5, 3, 4, 0];
  else if (m === 'calm') pool = [4, 1, 3, 0, 2, 5];
  else {
    pool = [0, 1, 2, 3, 4, 5];
    let st = seed || 1;
    for (let i = pool.length - 1; i > 0; i--) {
      st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
      const j = st % (i + 1);
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
  }
  const offset = seed % pool.length;
  const bSeq = [];
  for (let i = 0; i < slots; i++) {
    let pick = pool[(offset + i) % pool.length];
    if (i > 0 && pick === bSeq[i - 1]) pick = (pick + 1) % STAGE_B_VARIANT_COUNT;
    bSeq.push(pick);
  }
  const a0Style = seed % 3;
  const a1Style = (a0Style + 1 + ((seed >>> 3) & 1)) % 3;
  return {
    mode: m,
    amp: m === 'dynamic' ? 1.32 : (m === 'calm' ? 0.58 : 1.0),
    introStyle: (seed >>> 1) % 3,
    aFlip: true,
    aStartRight: Boolean((seed >>> 2) & 1),
    aStyles: [a0Style, a1Style],
    bSeq,
    cStyle: m === 'dynamic' ? ((seed >>> 4) % 2) + 1 : (m === 'calm' ? ((seed >>> 4) % 2) : (seed >>> 4) % 3),
    outroStyle: (seed >>> 6) % 3
  };
}

// Compute active Stage B slot state (shared cleanly between camera choreography & renderer)
function resolveStageBState(stages, syncedMode, absAudioSec, u, mainDur) {
  const countB = stages.stageB.length;
  if (!countB) return null;
  const bEndAll = stages.lockupStartSec;
  let slot = 0;
  let slotU = 0;
  let slotElapsed = 0;
  let slotDur = 1;
  let slotStart = 0;
  let slotEnd = 1;
  if (syncedMode) {
    for (let i = 0; i < countB; i++) {
      if (absAudioSec >= stages.stageB[i].startSec - 0.05) slot = i;
    }
    slotStart = stages.stageB[slot].startSec;
    slotEnd = slot + 1 < countB ? stages.stageB[slot + 1].startSec : bEndAll;
    slotDur = Math.max(0.35, slotEnd - slotStart);
    slotElapsed = absAudioSec - slotStart;
    slotU = clamp(slotElapsed / slotDur, 0, 1);
  } else {
    const grpU = clamp((u - 0.3582) / 0.2238, 0, 1);
    slot = Math.min(countB - 1, Math.floor(grpU * countB));
    slotU = countB === 1 ? grpU : (grpU * countB - slot);
    slotDur = Math.max(0.35, (mainDur * 0.2238) / countB);
    slotElapsed = slotU * slotDur;
  }
  return { countB, slot, slotU, slotElapsed, slotDur, slotStart, slotEnd };
}

// Smooth, continuous 3D camera derived from the 8-null XML layout:
// replaces hard 1-frame STEP_HOLD teleports & dead-flat plateaus with silky whip-zooms, per-slot choreography & nonstop drift.
function smoothSeg(v, t0, t1, easeFn, a, b) {
  if (v <= t0) return a;
  if (v >= t1) return b;
  const k = (v - t0) / Math.max(1e-6, t1 - t0);
  return a + (b - a) * (easeFn ? easeFn(k) : k);
}

function evalFluidNullChain(u, ct, { syncedMode, stages, tl, mainDur, hasIntroLead, motionPlan, stageBState }) {
  const t = clamp(u, 0, 1.0);
  const amp = motionPlan ? motionPlan.amp : 1.0;
  const cStyle = motionPlan ? motionPlan.cStyle : 0;

  // 1. Entry pull-back: match Phase 2 handoff seamlessly when intro ran, slightly punchier otherwise
  const z1Start = hasIntroLead ? -520 : -680;
  const r1Start = hasIntroLead ? -4.8 : -7.2;
  const nol1Z = smoothSeg(t, 0.0, 0.24, CB_FLOW_OUT, z1Start, 0);
  const nol1R = smoothSeg(t, 0.0, 0.24, CB_FLOW_OUT, r1Start, 0);
  const nol2Z = smoothSeg(t, 0.05, 0.28, CB_FLOW_IN, -188.5, 0);
  const nol3Z = smoothSeg(t, 0.14, 0.36, CB_FLOW_IN, 0, -243.5);

  // 2. Whip-pan down from cover (Stage A) into Group 1/2 (Stage B/C)
  const nol4X = smoothSeg(t, 0.24, 0.50, CB_WHIP_PAN, -0.071533, 0);
  const nol4Y = smoothSeg(t, 0.24, 0.50, CB_WHIP_PAN, 841.552612, -35.908569);

  // 3. Softened Stage B breath-out so lyrics stay crisp & readable (not tiny), then glide toward Stage C
  const nol5Z = smoothSeg(t, 0.40, 0.58, CB_FLOW_IN, 0, 108);
  const nol6Z = smoothSeg(t, 0.50, 0.70, CB_WHIP_PAN, 0, -285);

  // 4. Replace STEP_HOLD teleports (Nol 7 @ 0.692 & Nol 8 @ 0.860) with silky whip-zoom transitions
  const tStepRef = syncedMode ? stages.stepZoomSec : (tl ? tl.mainStart + mainDur * 0.692 : mainDur * 0.692);
  const tFlashRef = syncedMode ? stages.flashSec : (tl ? tl.mainStart + mainDur * 0.860 : mainDur * 0.860);
  const stepDur = motionPlan?.mode === 'dynamic' ? 0.36 : (motionPlan?.mode === 'calm' ? 0.56 : 0.44);
  const flashDur = motionPlan?.mode === 'dynamic' ? 0.40 : (motionPlan?.mode === 'calm' ? 0.60 : 0.48);
  const stepP = syncedMode
    ? CB_WHIP_ZOOM(clamp((ct - (tStepRef - 0.04)) / stepDur, 0, 1))
    : CB_WHIP_ZOOM(clamp((t - 0.668) / 0.055, 0, 1));
  const flashP = syncedMode
    ? CB_WHIP_ZOOM(clamp((ct - (tFlashRef - 0.03)) / flashDur, 0, 1))
    : CB_WHIP_ZOOM(clamp((t - 0.842) / 0.058, 0, 1));

  // Keep continuous drift after each whip-zoom instead of parking flat
  const postStepDrift = smooth01((t - 0.692) / 0.168);
  const nol7Z = lerp(371, 124, stepP) - postStepDrift * 112;

  // Frame close-up punchy (~3.0x) without slicing off heroWord letters on the left border; vary arc by Stage C style
  const postFlashDrift = smooth01((t - 0.860) / 0.140);
  const targetX = cStyle === 2 ? 558.0 : (cStyle === 1 ? 522.0 : 526.0);
  const nol8X = lerp(540.07, targetX, CB_FLOW_OUT(postFlashDrift));
  const nol8Y = lerp(-166.55, -169.34, CB_FLOW_OUT(postFlashDrift));
  const nol8Z = lerp(-182.5, -488.0, flashP) - postFlashDrift * 42;
  const cTiltPeak = cStyle === 2 ? 2.1 : (cStyle === 1 ? -2.2 : -1.65);
  const cPreTilt = smooth01((t - 0.58) / 0.14) * (1 - flashP) * (cStyle === 2 ? -1.4 : (cStyle === 1 ? 1.1 : 0)) * amp;
  const nol8R = cPreTilt + lerp(0, cTiltPeak * Math.min(1.2, amp), flashP) * (1 - postFlashDrift * 0.78);

  // 5. Continuous subtle push-in during Stage A & dynamic a0->a1 cover-flip glide
  const stageAU = smooth01(t / 0.30);
  const stageAMask = 1 - smooth01((t - 0.28) / 0.10);
  const stageACarryZ = -48 * amp * stageAU * stageAMask;
  let swapNudgeZ = 0;
  let swapNudgeX = 0;
  let swapNudgeR = 0;
  let coverFlipP = 0;
  if (stages.stageA[1]) {
    if (syncedMode) {
      const dtA1 = ct - stages.stageA[1].startSec;
      coverFlipP = CB_WHIP_PAN(clamp((dtA1 + 0.14) / 0.56, 0, 1));
      if (dtA1 > 0 && dtA1 < 1.15) {
        const env = Math.sin(dtA1 * 7.0) * Math.exp(-dtA1 * 4.0);
        const dir = motionPlan?.aFlip ? (motionPlan.aStartRight ? -1 : 1) : 1;
        swapNudgeZ -= 38 * amp * env;
        swapNudgeR += 1.65 * amp * dir * env;
      }
      const a1U = smooth01(dtA1 / 0.75) * stageAMask;
      swapNudgeX += (motionPlan?.aFlip ? (motionPlan.aStartRight ? -14 : 14) : 10) * amp * a1U;
    } else {
      coverFlipP = CB_WHIP_PAN(clamp((t - 0.185) / 0.065, 0, 1));
    }
  }

  // 6. Per-slot dynamic camera choreography & inter-slot whip transition across Stage B (6 archetypes)
  const stageBMask = smooth01((t - 0.30) / 0.08) * (1 - smooth01((t - 0.56) / 0.08));
  let bCamX = 0;
  let bCamY = 0;
  let bCamZ = -58 * amp * smooth01((t - 0.34) / 0.24) * (1 - smooth01((t - 0.56) / 0.08));
  let bCamR = 0;
  if (stageBState && stageBMask > 0.002 && motionPlan) {
    const seq = motionPlan.bSeq;
    const curV = seq[stageBState.slot % seq.length] || 0;
    const prevV = stageBState.slot > 0 ? (seq[(stageBState.slot - 1) % seq.length] || 0) : curV;
    const curP = STAGE_B_POSES[curV] || STAGE_B_POSES[0];
    const prevP = STAGE_B_POSES[prevV] || STAGE_B_POSES[0];
    const blendIn = stageBState.slot > 0
      ? CB_WHIP_PAN(clamp(stageBState.slotElapsed / 0.46, 0, 1))
      : 1;
    const su = stageBState.slotU;
    const tx = lerp(prevP.dx + prevP.sx, curP.dx + curP.sx * su, blendIn);
    const ty = lerp(prevP.dy + prevP.sy, curP.dy + curP.sy * su, blendIn);
    const tz = lerp(prevP.dz + prevP.sz, curP.dz + curP.sz * su, blendIn);
    const tr = lerp(prevP.rot + prevP.sr, curP.rot + curP.sr * su, blendIn);
    // Smooth zero-snap inter-slot whip pulse when lines change inside Stage B
    let whipZ = 0;
    let whipR = 0;
    if (stageBState.slot > 0 && stageBState.slotElapsed > 0 && stageBState.slotElapsed < 0.75) {
      const envB = Math.sin(stageBState.slotElapsed * 10.2) * Math.exp(-stageBState.slotElapsed * 6.0);
      const sign = (stageBState.slot % 2 === 0 ? 1 : -1);
      whipZ = -34 * amp * envB;
      whipR = 1.9 * amp * sign * envB;
    }
    bCamX = tx * amp * stageBMask;
    bCamY = ty * amp * stageBMask;
    bCamZ += (tz * amp + whipZ) * stageBMask;
    bCamR = (tr * amp + whipR) * stageBMask;
  }

  return {
    x: nol4X + nol8X + swapNudgeX + bCamX,
    y: nol4Y + nol8Y + bCamY,
    z: nol1Z + nol2Z + nol3Z + nol5Z + nol6Z + nol7Z + nol8Z + stageACarryZ + bCamZ + swapNudgeZ,
    rotRad: (nol1R + nol8R + swapNudgeR + bCamR) * DEG,
    tStepRef,
    tFlashRef,
    coverFlipP
  };
}

function projectPoint(wx, wy, wz, cam, W, H, U) {
  const cr = Math.cos(cam.rotRad);
  const sr = Math.sin(cam.rotRad);
  const rx = wx * cr - wy * sr + (cam.x - REF_W * 0.5);
  const ry = wx * sr + wy * cr + (cam.y - REF_H * 0.5);
  const rz = wz + cam.z;
  const denom = FOCAL + rz;
  if (denom <= 55) return null;
  const ps = FOCAL / denom;
  const fade = denom < 88 ? clamp((denom - 55) / 33, 0, 1) : 1;
  return {
    sx: W * 0.5 + rx * ps * U,
    sy: H * 0.5 + ry * ps * U,
    ps,
    sc: ps * U,
    fade
  };
}

function extractCoverAccent(coverImg) {
  if (!coverImg || !(coverImg.naturalWidth > 0 || coverImg.width > 0)) return null;
  try {
    const c = document.createElement('canvas');
    c.width = 12;
    c.height = 12;
    const g = c.getContext('2d');
    if (!g || typeof g.getImageData !== 'function') return null;
    g.drawImage(coverImg, 0, 0, 12, 12);
    const data = g.getImageData(0, 0, 12, 12).data;
    let bestScore = -1;
    let br = 109, bg = 182, bb = 115;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 180) continue;
      const r = data[i] / 255;
      const gr = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      const mx = Math.max(r, gr, b);
      const mn = Math.min(r, gr, b);
      const sat = mx - mn;
      const lum = 0.299 * r + 0.587 * gr + 0.114 * b;
      const score = sat * (1 - Math.abs(lum - 0.50) * 1.45);
      if (score > bestScore && sat > 0.14) {
        bestScore = score;
        // Clamp brightness so it stays crisp and editorial on a white studio backdrop
        const scale = lum > 0.62 ? (0.58 / lum) : (lum < 0.24 ? (0.28 / Math.max(0.05, lum)) : 1);
        br = clamp(Math.round(r * scale * 255), 32, 208);
        bg = clamp(Math.round(gr * scale * 255), 32, 208);
        bb = clamp(Math.round(b * scale * 255), 32, 208);
      }
    }
    if (bestScore < 0) return null;
    const hex = '#' + [br, bg, bb].map((v) => v.toString(16).padStart(2, '0')).join('');
    return {
      main: hex,
      line: blendHexStr(hex, '#d8dfd8', 0.34),
      warm: '#dcca7e'
    };
  } catch {
    return null;
  }
}

function resolvePalette(choice, coverImg) {
  if (choice === 'cover') return extractCoverAccent(coverImg) || ACCENT_PALETTES.sage;
  return ACCENT_PALETTES[choice] || ACCENT_PALETTES.sage;
}

// Soft bright studio white-to-silver vertical gradient sampled directly from reference video
function drawStudioBackdrop(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.00, '#ffffff');
  g.addColorStop(0.40, '#fdfdfd');
  g.addColorStop(0.55, '#f5f5f5');
  g.addColorStop(0.70, '#e1e1e1');
  g.addColorStop(0.85, '#c4c4c4');
  g.addColorStop(0.95, '#adadad');
  g.addColorStop(1.00, '#a0a0a0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// Fast zero-filter 45-degree diagonal stripe clip wipe (reproduces AM stripes punchout)
function drawWithDiagonalStripes(ctx, cx, cy, w, h, reveal, count, angleDeg, drawFn) {
  const r = clamp(reveal, 0, 1);
  if (r <= 0.004) return;
  if (r >= 0.996) { drawFn(); return; }
  const diag = Math.hypot(w, h) * 0.62 + 8;
  const n = Math.max(4, Math.min(28, Math.round(count)));
  const pitch = (diag * 2) / n;
  const barW = pitch * r;
  const rad = angleDeg * DEG;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad);
  ctx.beginPath();
  for (let i = -1; i <= n; i++) {
    ctx.rect(-diag + i * pitch, -diag, barW, diag * 2);
  }
  ctx.clip();
  ctx.rotate(-rad);
  ctx.translate(-cx, -cy);
  drawFn();
  ctx.restore();
}

// Preserve natural word spaces when applying tight negative tracking
function pairTrack(prevCh, nextCh, trackingPx) {
  if (trackingPx < 0 && (prevCh === ' ' || nextCh === ' ')) return trackingPx * 0.1;
  return trackingPx;
}

// Measure & render text with explicit letter-spacing (matches AM textspacing across all browsers)
function measureTracked(ctx, text, trackingPx) {
  const chars = Array.from(String(text || ''));
  if (!chars.length) return 0;
  let total = 0;
  for (let i = 0; i < chars.length; i++) {
    total += ctx.measureText(chars[i]).width;
    if (i > 0) total += pairTrack(chars[i - 1], chars[i], trackingPx);
  }
  return Math.max(1, total);
}

function drawTrackedText(ctx, text, x, y, trackingPx, { align = 'center', stroke = false, fill = true } = {}) {
  const chars = Array.from(String(text || ''));
  if (!chars.length) return 0;
  const total = measureTracked(ctx, text, trackingPx);
  let cx = align === 'center' ? x - total * 0.5 : (align === 'right' ? x - total : x);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (fill) ctx.fillText(ch, cx, y);
    if (stroke) ctx.strokeText(ch, cx, y);
    if (i + 1 < chars.length) cx += ctx.measureText(ch).width + pairTrack(ch, chars[i + 1], trackingPx);
  }
  return total;
}

// Render AM texttransform staggered per-character rise (6349785 "ilove2" entrance)
function drawRiseTrackedText(ctx, text, x, y, trackingPx, progress, offsetY, overlap = 0.64, align = 'left') {
  const chars = Array.from(String(text || ''));
  if (!chars.length) return 0;
  const total = measureTracked(ctx, text, trackingPx);
  let cx = align === 'center' ? x - total * 0.5 : (align === 'right' ? x - total : x);
  const n = chars.length;
  const span = Math.max(0.18, 1 - overlap * 0.72);
  const step = n > 1 ? (1 - span) / (n - 1) : 0;
  const baseA = ctx.globalAlpha;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const ch = chars[i];
    const local = clamp((progress - i * step) / span, 0, 1);
    const e = CB_TXT_XFORM(local);
    if (e > 0.01) {
      ctx.globalAlpha = baseA * e;
      ctx.fillText(ch, cx, y + (1 - e) * offsetY);
    }
    if (i + 1 < n) cx += ctx.measureText(ch).width + pairTrack(ch, chars[i + 1], trackingPx);
  }
  ctx.globalAlpha = baseA;
  return total;
}

function drawCoverSquare(ctx, coverImg, size, radius, fallbackBg, fallbackFg, monogram) {
  const half = size * 0.5;
  const hasImg = Boolean(coverImg && (coverImg.naturalWidth > 0 || coverImg.width > 0));
  ctx.save();
  if (radius > 0.5) {
    roundRectPath(ctx, -half, -half, size, size, radius);
    ctx.clip();
  }
  if (hasImg) {
    const iw = coverImg.naturalWidth || coverImg.width || 1;
    const ih = coverImg.naturalHeight || coverImg.height || 1;
    const sc = Math.max(size / iw, size / ih);
    const dw = iw * sc;
    const dh = ih * sc;
    ctx.drawImage(coverImg, -dw * 0.5, -dh * 0.5, dw, dh);
  } else {
    ctx.fillStyle = fallbackBg;
    ctx.fillRect(-half, -half, size, size);
    ctx.strokeStyle = fallbackFg;
    ctx.lineWidth = Math.max(1.5, size * 0.012);
    ctx.beginPath();
    ctx.moveTo(-half * 0.75, half * 0.75);
    ctx.lineTo(half * 0.75, -half * 0.75);
    ctx.stroke();
    ctx.fillStyle = fallbackFg;
    ctx.font = `800 ${Math.max(16, Math.round(size * 0.34))}px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(monogram || 'M', 0, 2);
  }
  ctx.restore();
}

// Build dynamic decorative background glyphs from track metadata (never hardcoded)
function buildBgGlyphs(meta) {
  const title = String(meta.title || 'Mograph').trim();
  const artist = String(meta.artist || '').trim();
  const cjk = title.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g);
  let topRight = 'MO';
  let botLeft = 'GR';
  let outline = 'MOGRAPH';
  if (cjk && cjk.join('').length >= 2) {
    const chars = Array.from(cjk.join(''));
    outline = chars.slice(0, 4).join('');
    topRight = chars[chars.length - 1];
    botLeft = chars.slice(0, 2).join('');
  } else {
    const cleanT = title.replace(/[^A-Za-z0-9\s]/g, '').trim();
    const words = cleanT.split(/\s+/).filter(Boolean);
    const compact = words.join('').toUpperCase() || 'MOGRAPH';
    const compactA = artist.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    outline = (words[0] ? words[0].toUpperCase() : compact).slice(0, 6);
    if (outline.length < 2) outline = compact.slice(0, 5);
    topRight = compact.slice(-2);
    botLeft = (compactA.length >= 2 ? compactA : compact).slice(0, 2);
  }
  const micro = artist
    ? `${title.toLowerCase()} — ${artist.toLowerCase()} · editorial edition`
    : `${title.toLowerCase()} · kinetic motion edition`;
  return {
    topRight,
    botLeft,
    outline,
    micro,
    monogram: (Array.from(title.replace(/[^A-Za-z0-9\u3040-\u9fff]/g, ''))[0] || 'M').toUpperCase()
  };
}

// Read un-padded end timestamp of a lyric item (before buildLineTimings stretches to clipEnd)
function getRawItemEndSec(item) {
  if (!item) return NaN;
  const tw = Array.isArray(item.timedWords) && item.timedWords.length ? item.timedWords : null;
  const rawW = !tw && Array.isArray(item.words) && item.words.length ? item.words : null;
  const lastW = tw ? tw[tw.length - 1] : (rawW ? rawW[rawW.length - 1] : null);
  if (Number.isFinite(lastW?.endSec)) return Number(lastW.endSec);
  if (Number.isFinite(item.endSec)) return Number(item.endSec);
  return NaN;
}

// Extract ordered word-level startSec array if the lyric line is word-synced (handles KPoe syllables)
function getWordStarts(item) {
  if (!item) return null;
  const tw = Array.isArray(item.timedWords) && item.timedWords.length ? item.timedWords
    : (Array.isArray(item.words) && item.words.length ? item.words : null);
  if (!tw) return null;
  const starts = [];
  for (let i = 0; i < tw.length; i++) {
    const w = tw[i];
    if (!w) continue;
    const joinPrev = Boolean(w.joinPrev || w.isContinuation);
    const s = Number(w.startSec);
    if (!joinPrev && Number.isFinite(s)) starts.push(s);
  }
  return starts.length >= 2 ? starts : null;
}

// Pick the word-start timestamp closest to a target fraction inside a lyric item
function snapWordSec(item, frac, fallbackSec, minSec, maxSec) {
  const starts = getWordStarts(item);
  if (!starts) return clamp(fallbackSec, minSec, maxSec);
  const idx = clamp(Math.round(frac * (starts.length - 1)), 0, starts.length - 1);
  const cand = starts[idx];
  if (cand >= minSec && cand <= maxSec) return cand;
  let best = fallbackSec;
  let bestDist = Infinity;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] >= minSec && starts[i] <= maxSec) {
      const d = Math.abs(starts[i] - fallbackSec);
      if (d < bestDist) { bestDist = d; best = starts[i]; }
    }
  }
  return clamp(best, minSec, maxSec);
}

// Split a lyric string into 3 crisp staggered chunks (mirrors "Get" / "2" / "oN")
// Returns { parts: [p1, p2, p3], sec2, sec3 } with word-synced cues when available
function splitThreeChunks(text, item = null) {
  const raw = String(text || '').trim();
  if (!raw) return { parts: ['get', '2', 'on'], sec2: NaN, sec3: NaN };
  const words = raw.split(/\s+/).filter(Boolean);
  const starts = getWordStarts(item);
  if (words.length >= 3) {
    const midStart = Math.ceil(words.length / 3);
    const midEnd = Math.min(words.length - 1, midStart + Math.max(1, Math.floor(words.length / 3)));
    const a = words.slice(0, midStart).join(' ');
    const b = words.slice(midStart, midEnd).join(' ');
    const c = words.slice(midEnd).join(' ');
    const mapIdx = (wi) => {
      if (!starts || !starts.length) return NaN;
      const si = clamp(Math.round((wi / words.length) * starts.length), 0, starts.length - 1);
      return starts[si];
    };
    return { parts: [a, b, c], sec2: mapIdx(midStart), sec3: mapIdx(midEnd) };
  }
  if (words.length === 2) {
    const w1 = words[0];
    const w2 = words[1];
    const chars = Array.from(w2);
    const s2 = starts && starts.length >= 2 ? starts[Math.floor(starts.length * 0.5)] : NaN;
    if (chars.length >= 3) {
      const cut = Math.ceil(chars.length * 0.45);
      return { parts: [w1, chars.slice(0, cut).join(''), chars.slice(cut).join('')], sec2: s2, sec3: NaN };
    }
    return { parts: [w1, '·', w2], sec2: NaN, sec3: s2 };
  }
  const chars = Array.from(raw);
  if (chars.length >= 3) {
    const c1 = Math.max(1, Math.floor(chars.length * 0.42));
    const c2 = Math.max(c1 + 1, Math.floor(chars.length * 0.68));
    return { parts: [chars.slice(0, c1).join(''), chars.slice(c1, c2).join(''), chars.slice(c2).join('')], sec2: NaN, sec3: NaN };
  }
  return { parts: [raw, '', ''], sec2: NaN, sec3: NaN };
}

// Build iconic asymmetric hero lockup (mirrors "when" / "the drink" / "be way" -> "too strong")
// Keeps subTopA strictly from lineA so lineB is never spoiled before it is sung
function buildHeroLockup(lineA, lineB, fallbackTitle) {
  const wordsA = String(lineA || '').trim().split(/\s+/).filter(Boolean);
  const wordsB = String(lineB || '').trim().split(/\s+/).filter(Boolean);
  const all = wordsA.length ? wordsA : String(fallbackTitle || 'when').trim().split(/\s+/).filter(Boolean);

  // Pick a punchy bold centerpiece word (prefer 3..7 chars for tight editorial weight)
  let heroIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(all.length, 4); i++) {
    const len = Array.from(all[i]).length;
    const score = (len >= 3 && len <= 7 ? 3 : 1) + (i === 0 ? 1.2 : 0) - Math.abs(len - 5) * 0.25;
    if (score > bestScore) { bestScore = score; heroIdx = i; }
  }
  const heroWord = (all[heroIdx] || 'when').toLowerCase();
  const restA = all.filter((_, i) => i !== heroIdx);
  let subLeft = '';
  let subTopA = '';
  let subTopB = '';
  let subTopC = '';
  if (wordsB.length) {
    subLeft = restA.length ? restA.slice(0, 3).join(' ').toLowerCase() : '';
    subTopA = restA.length > 3 ? restA.slice(3).join(' ').toLowerCase() : '';
    const halfB = Math.max(1, Math.ceil(wordsB.length / 2));
    subTopB = wordsB.slice(0, halfB).join(' ').toLowerCase();
    subTopC = (wordsB.length >= 3 ? wordsB.slice(halfB).join(' ') : wordsB.join(' ')).toLowerCase();
  } else if (restA.length >= 4) {
    const h = Math.ceil(restA.length / 2);
    subLeft = restA.slice(0, h).join(' ').toLowerCase();
    const r2 = restA.slice(h);
    const h2 = Math.max(1, Math.ceil(r2.length / 2));
    subTopA = r2.slice(0, h2).join(' ').toLowerCase();
    subTopB = r2.slice(h2).join(' ').toLowerCase() || subTopA;
    subTopC = subTopB;
  } else if (restA.length >= 2) {
    subLeft = restA[0].toLowerCase();
    subTopA = restA.slice(1).join(' ').toLowerCase();
    subTopB = all.slice(-2).join(' ').toLowerCase();
    subTopC = subTopB;
  } else {
    subLeft = restA[0] ? restA[0].toLowerCase() : heroWord;
    subTopA = String(fallbackTitle || '').trim().toLowerCase().slice(0, 14) || heroWord;
    subTopB = subLeft;
    subTopC = subLeft;
  }
  const overlayText = (wordsB.length ? wordsB.join(' ') : (restA.length ? restA.join(' ') : all.join(' '))).toLowerCase();
  return { heroWord, subLeft, subTopA, subTopB, subTopC, overlayText };
}

// Compute timeline stage boundaries.
// When hasTiming is true, intro & outro ONLY occupy real lead-in/tail room around sung lyrics
// so vocals are never delayed or cut off. Unsynced clips keep the proportional XML pacing.
export function resolveMographTimeline(clipStart, clipDur, {
  intro = true,
  outro = true,
  hasTiming = false,
  firstLyricSec = NaN,
  lastLyricSec = NaN,
  lyricOffsetSec = 0
} = {}) {
  const dur = Math.max(1.2, Number.isFinite(clipDur) ? clipDur : 12);
  const t0 = Math.max(0, (Number.isFinite(clipStart) ? clipStart : 0) + (Number.isFinite(lyricOffsetSec) ? lyricOffsetSec : 0));
  const clipEnd = t0 + dur;

  if (hasTiming && Number.isFinite(firstLyricSec)) {
    const actualLead = Math.max(0, firstLyricSec - t0);
    let preEnd = t0;
    let introStart = t0;
    let introEnd = t0;
    let mainStart = t0;

    if (intro && actualLead >= 2.2) {
      const stripeLead = Math.min(0.82, actualLead * 0.24);
      const introPool = actualLead - stripeLead;
      const preDur = Math.min(1.05, introPool * 0.36);
      preEnd = t0 + preDur;
      introStart = preEnd;
      introEnd = t0 + introPool;
      mainStart = introEnd;
    } else if (intro && actualLead >= 1.0) {
      const introDur = actualLead * 0.56;
      preEnd = t0;
      introStart = t0;
      introEnd = t0 + introDur;
      mainStart = introEnd;
    } else {
      mainStart = Math.max(t0, firstLyricSec - Math.min(0.70, actualLead));
      preEnd = mainStart;
      introStart = mainStart;
      introEnd = mainStart;
    }

    let mainEnd = clipEnd;
    if (outro && Number.isFinite(lastLyricSec) && clipEnd - lastLyricSec >= 0.72) {
      mainEnd = Math.min(clipEnd - 0.55, Math.max(mainStart + 0.6, lastLyricSec + 0.14));
    }
    const mainDur = Math.max(0.4, mainEnd - mainStart);
    return {
      dur, t0, preEnd, introStart, introEnd, mainStart, mainEnd, mainDur,
      outroStart: mainEnd, outroEnd: clipEnd, hasTiming: true
    };
  }

  const wPre = intro ? (dur >= 9 ? 0.068 : 0.036) : 0;
  const wIntro = intro ? (dur >= 9 ? 0.175 : 0.115) : 0;
  const wOutro = outro ? (dur >= 9 ? 0.145 : 0.095) : 0;
  const wMain = Math.max(0.55, 1 - wPre - wIntro - wOutro);
  const wSum = wPre + wIntro + wMain + wOutro;
  const preEnd = t0 + dur * (wPre / wSum);
  const introStart = preEnd;
  const introEnd = introStart + dur * (wIntro / wSum);
  const mainStart = introEnd;
  const mainDur = dur * (wMain / wSum);
  const mainEnd = mainStart + mainDur;
  return {
    dur, t0, preEnd, introStart, introEnd, mainStart, mainEnd, mainDur,
    outroStart: mainEnd, outroEnd: clipEnd, hasTiming: false
  };
}

// Distribute 1..10 user lyric lines onto Stage A (cover side), Stage B (Group 1), Stage C (Group 2)
export function resolveMographStages(norm, timings, meta, tl) {
  const n = Math.max(1, norm.length);
  const makeEntry = (idx) => {
    const it = norm[clamp(idx, 0, n - 1)] || { text: meta.title };
    const tm = timings[clamp(idx, 0, timings.length - 1)] || { startSec: tl.mainStart, endSec: tl.mainEnd };
    const rawEnd = getRawItemEndSec(it);
    return {
      idx,
      item: it,
      text: String(it.text || '').trim() || meta.title,
      startSec: tm.startSec,
      endSec: Number.isFinite(rawEnd) && rawEnd > tm.startSec + 0.15 ? rawEnd : tm.endSec
    };
  };

  let stageA = [];
  let stageB = [];
  let lockupA = null;
  let lockupB = null;

  if (n === 1) {
    const e0 = makeEntry(0);
    stageA = [
      { ...e0, text: meta.artist ? meta.artist.toLowerCase() : meta.title.toLowerCase() },
      { ...e0, text: meta.title.toLowerCase() }
    ];
    stageB = [e0];
    lockupA = e0;
  } else if (n === 2) {
    const e0 = makeEntry(0);
    const e1 = makeEntry(1);
    const mid0 = lerp(e0.startSec, Math.max(e0.startSec + 0.5, e1.startSec), 0.52);
    stageA = [e0];
    stageB = [{ ...e0, startSec: mid0, endSec: e1.startSec }];
    lockupA = e1;
  } else if (n === 3) {
    stageA = [makeEntry(0)];
    stageB = [makeEntry(1)];
    lockupA = makeEntry(2);
  } else if (n === 4) {
    stageA = [makeEntry(0), makeEntry(1)];
    stageB = [makeEntry(2)];
    lockupA = makeEntry(3);
  } else {
    stageA = [makeEntry(0), makeEntry(1)];
    // Cycle middle lines across Stage B (Group 1)
    const midEnd = n >= 6 ? n - 2 : n - 1;
    for (let i = 2; i < midEnd; i++) stageB.push(makeEntry(i));
    if (!stageB.length) stageB.push(makeEntry(2));
    lockupA = makeEntry(midEnd);
    lockupB = midEnd + 1 < n ? makeEntry(midEnd + 1) : null;
  }

  const lockup = buildHeroLockup(lockupA.text, lockupB ? lockupB.text : '', meta.title);
  const lockupStartSec = lockupA.startSec;
  const stageCEnd = Math.max(lockupStartSec + 0.8, tl.mainEnd);
  let stepZoomSec;
  let flashSec;

  if (lockupB) {
    stepZoomSec = clamp(lockupB.startSec, lockupStartSec + 0.25, stageCEnd - 0.5);
    const bDur = Math.max(0.5, stageCEnd - stepZoomSec);
    const midFallback = stepZoomSec + bDur * 0.46;
    const minF = Math.min(stageCEnd - 0.35, stepZoomSec + Math.min(0.42, bDur * 0.32));
    const maxF = Math.max(minF + 0.05, stageCEnd - Math.min(0.55, bDur * 0.28));
    flashSec = snapWordSec(lockupB.item, 0.52, midFallback, minF, maxF);
  } else {
    const cDur = Math.max(0.8, stageCEnd - lockupStartSec);
    stepZoomSec = snapWordSec(
      lockupA.item, 0.36, lockupStartSec + cDur * 0.34,
      lockupStartSec + 0.2, stageCEnd - 0.48
    );
    flashSec = snapWordSec(
      lockupA.item, 0.68, lockupStartSec + cDur * 0.64,
      stepZoomSec + 0.2, stageCEnd - 0.32
    );
  }

  return {
    n, stageA, stageB, lockup,
    lockupStartSec,
    lockupSecondSec: lockupB ? lockupB.startSec : NaN,
    stepZoomSec,
    flashSec
  };
}

// Build a strictly monotonic piecewise-linear map [tSec, u] locking the 8-null XML camera
// onto real lyric timestamps while preserving crisp pan & flash-ramp durations.
export function buildMographTimeMap(stages, tl, hasTiming) {
  const tStart = tl.mainStart;
  const tEnd = Math.max(tStart + 0.4, tl.mainEnd);
  if (!hasTiming || stages.n <= 1) {
    return [[tStart, 0], [tEnd, 1]];
  }
  const raw = [[tStart, 0]];
  const push = (t, u) => {
    const ct = clamp(t, tStart, tEnd);
    raw.push([ct, clamp(u, 0, 1)]);
  };

  const a0 = stages.stageA[0];
  const a1 = stages.stageA[1];
  const b0 = stages.stageB[0];
  const cStart = stages.lockupStartSec;
  const tStep = stages.stepZoomSec;
  const tFlash = stages.flashSec;

  if (a0) push(a0.startSec, 0.093);
  if (a1) push(a1.startSec, 0.190);

  if (b0) {
    const prevA = a1 ? a1.startSec : (a0 ? a0.startSec : tStart);
    const spanAB = Math.max(0.25, b0.startSec - prevA);
    // Hold camera steady beside cover, then launch a snappy downward whip-pan into Group 1
    const panDur = clamp(spanAB * 0.42, 0.32, 1.15);
    const tPanStart = Math.max(prevA + 0.12, b0.startSec - panDur);
    push(tPanStart, 0.259);
    push(b0.startSec - Math.min(0.10, panDur * 0.2), 0.358);
    push(b0.startSec + Math.min(0.14, Math.max(0.05, (cStart - b0.startSec) * 0.12)), 0.415);
  }

  push(cStart, 0.578);
  push(tStep, 0.692);

  // Keep white flash build-up sharp (~0.45s) and golden fade crisp (~0.85s) regardless of line length
  const preFlashRamp = clamp((tFlash - tStep) * 0.42, 0.16, 0.50);
  push(tFlash - preFlashRamp, 0.785);
  push(tFlash, 0.860);
  const postGoldFade = clamp((tEnd - tFlash) * 0.56, 0.22, 0.95);
  push(tFlash + postGoldFade, 0.945);
  push(tEnd, 1.0);

  // Enforce strict monotonic increase in both t and u (protects against ultra-short/overlapping lines)
  const anchors = [];
  for (let i = 0; i < raw.length; i++) {
    const [t, u] = raw[i];
    if (!anchors.length) {
      anchors.push([t, u]);
      continue;
    }
    const prev = anchors[anchors.length - 1];
    if (u <= prev[1] + 1e-4) continue;
    const nt = Math.max(prev[0] + 0.008, t);
    anchors.push([Math.min(tEnd, nt), u]);
  }
  if (anchors[anchors.length - 1][0] < tEnd - 1e-4) {
    anchors.push([tEnd, 1]);
  } else {
    anchors[anchors.length - 1][1] = 1;
  }
  return anchors;
}

// Fritsch-Carlson monotone cubic Hermite interpolation (PCHIP):
// C1-continuous velocity across interior anchors (zero stop-and-go braking), strictly monotonic, exact anchor hits.
export function evalMographU(anchors, absAudioSec) {
  if (!anchors || !anchors.length) return 0;
  const n = anchors.length;
  if (absAudioSec <= anchors[0][0]) return anchors[0][1];
  const last = anchors[n - 1];
  if (absAudioSec >= last[0]) return last[1];
  if (n === 2) {
    const span = last[0] - anchors[0][0];
    return span <= 1e-6 ? last[1] : anchors[0][1] + ((absAudioSec - anchors[0][0]) / span) * (last[1] - anchors[0][1]);
  }
  const h = new Array(n - 1);
  const d = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = Math.max(1e-6, anchors[i + 1][0] - anchors[i][0]);
    d[i] = (anchors[i + 1][1] - anchors[i][1]) / h[i];
  }
  const m = new Array(n);
  const clampEnd = (val, di) => {
    if (di <= 0 || val <= 0) return 0;
    return val > 3 * di ? 3 * di : val;
  };
  m[0] = clampEnd(((2 * h[0] + h[1]) * d[0] - h[0] * d[1]) / (h[0] + h[1]), d[0]);
  m[n - 1] = clampEnd(((2 * h[n - 2] + h[n - 3]) * d[n - 2] - h[n - 2] * d[n - 3]) / (h[n - 2] + h[n - 3]), d[n - 2]);
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] <= 0 || d[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    if (absAudioSec <= anchors[i + 1][0]) {
      const s = (absAudioSec - anchors[i][0]) / h[i];
      const s2 = s * s;
      const s3 = s2 * s;
      const val = (2 * s3 - 3 * s2 + 1) * anchors[i][1]
        + (s3 - 2 * s2 + s) * h[i] * m[i]
        + (-2 * s3 + 3 * s2) * anchors[i + 1][1]
        + (s3 - s2) * h[i] * m[i + 1];
      return clamp(val, Math.min(anchors[i][1], anchors[i + 1][1]), Math.max(anchors[i][1], anchors[i + 1][1]));
    }
  }
  return last[1];
}

function wrapMicroLines(ctx, text, maxW, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const out = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const cand = cur ? `${cur} ${words[i]}` : words[i];
    if (cur && ctx.measureText(cand).width > maxW) {
      out.push(cur);
      if (out.length >= maxLines) return out;
      cur = words[i];
    } else {
      cur = cand;
    }
  }
  if (cur && out.length < maxLines) out.push(cur);
  return out;
}

// Word-preserving balanced wrap for real lyric lines (never drops trailing words)
function wrapLyricLines(ctx, text, maxW, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words;
  const fullW = ctx.measureText(words.join(' ')).width;
  if (fullW <= maxW || maxLines <= 1) return [words.join(' ')];
  const nLines = Math.min(maxLines, Math.max(2, Math.ceil(fullW / maxW)));
  const target = fullW / nLines;
  const out = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const cand = cur ? `${cur} ${words[i]}` : words[i];
    const rem = words.length - i;
    const slotsLeft = nLines - out.length;
    if (cur && slotsLeft > 1 && (ctx.measureText(cand).width > target * 1.12 && rem >= slotsLeft)) {
      out.push(cur);
      cur = words[i];
    } else {
      cur = cand;
    }
  }
  if (cur) out.push(cur);
  return out;
}

// Compute blurred large background glyph once via offscreen sprite cache (zero main-ctx filter)
function drawBlurredBgGlyph(ctx, spriteCache, key, text, x, y, sc, rotDeg, color, alpha) {
  if (alpha <= 0.006 || sc <= 0.02) return;
  const basePx = 128;
  const fontStr = `800 ${basePx}px ${FONT_DISPLAY}`;
  ctx.save();
  ctx.font = fontStr;
  const tw = Math.max(32, measureTracked(ctx, text, -basePx * 0.12));
  ctx.restore();
  const sp = spriteCache.getTextSprite(key, text, fontStr, basePx, tw * 1.15, color, { withBlur: true });
  const img = sp.blur || sp.fill;
  const drawW = (sp.blur ? sp.blw : sp.lw) * sc;
  const drawH = (sp.blur ? sp.blh : sp.lh) * sc;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotDeg * DEG);
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.restore();
}

// Draw crisp corner L-bracket registration marks (zero filter/shadowBlur)
function drawCornerBrackets(ctx, w, h, arm, lw, color) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(-hw, -hh + arm); ctx.lineTo(-hw, -hh); ctx.lineTo(-hw + arm, -hh);
  ctx.moveTo(hw - arm, -hh); ctx.lineTo(hw, -hh); ctx.lineTo(hw, -hh + arm);
  ctx.moveTo(-hw, hh - arm); ctx.lineTo(-hw, hh); ctx.lineTo(-hw + arm, hh);
  ctx.moveTo(hw - arm, hh); ctx.lineTo(hw, hh); ctx.lineTo(hw, hh - arm);
  ctx.stroke();
  ctx.restore();
}

// Draw Stage A lyric lines with 3 entrance styles (0=stagger rise, 1=baseline mask curtain + bar, 2=split push)
function drawStageALines(ctx, { lines, maxW, fSz, lh, yBase, align, style, inP, sc, color }) {
  const trk = -fSz * 0.07;
  const xAnchor = align === 'right' ? -maxW * 0.08 : maxW * 0.08;
  const eIn = CB_FLOW_OUT(clamp(inP, 0, 1));
  ctx.fillStyle = color;
  if (style === 1) {
    // Slim expanding vertical accent bar beside text
    const barX = align === 'right' ? xAnchor + 10 * sc : xAnchor - 10 * sc;
    const barH = (lines.length * lh) * eIn;
    if (barH > 1) {
      ctx.save();
      ctx.fillRect(barX - 1.5 * sc, -barH * 0.5, Math.max(1.5, 3 * sc), barH);
      ctx.restore();
    }
    for (let li = 0; li < lines.length; li++) {
      const ly = yBase + li * lh;
      const lp = CB_FLOW_OUT(clamp((inP - li * 0.14) / Math.max(0.28, 1 - li * 0.14), 0, 1));
      ctx.save();
      ctx.beginPath();
      const clipX = align === 'right' ? (xAnchor - maxW - 18) : (xAnchor - 18);
      ctx.rect(clipX, ly - lh * 0.56, maxW + 36, lh * 1.12);
      ctx.clip();
      ctx.translate(0, (1 - lp) * lh * 0.92);
      drawTrackedText(ctx, lines[li], xAnchor, ly, trk, { align });
      ctx.restore();
    }
    return;
  }
  if (style === 2) {
    // Alternating horizontal split-push with crisp ease-out
    const curTrk = lerp(-fSz * 0.02, trk, eIn);
    for (let li = 0; li < lines.length; li++) {
      const ly = yBase + li * lh;
      const lp = CB_FLOW_OUT(clamp((inP - li * 0.12) / Math.max(0.32, 1 - li * 0.12), 0, 1));
      const dir = (li % 2 === 0 ? -1 : 1) * (align === 'right' ? 1 : -1);
      ctx.save();
      ctx.globalAlpha *= lp;
      drawTrackedText(ctx, lines[li], xAnchor + dir * (1 - lp) * 26 * sc, ly, curTrk, { align });
      ctx.restore();
    }
    return;
  }
  // Style 0: classic AM per-character rise stagger
  for (let li = 0; li < lines.length; li++) {
    drawRiseTrackedText(ctx, lines[li], xAnchor, yBase + li * lh, trk, inP, -28 * sc, 0.64, align);
  }
}

// Render 1 of 6 distinct editorial kinetic-typography layouts for a Stage B line
// (0=DiagonalStagger, 1=KineticSplitStack, 2=EditorialBoxPill, 3=MirrorCascade, 4=MaskCurtain, 5=CrossTilt)
function drawStageBVariant(ctx, {
  variant, slot, slotU, ct, fSz, pSc, fade, exitAlpha, exitWipe,
  p1Txt, p2Txt, p3Txt, rev1, show2, pos2, op2, show3, pos3, op3,
  activeAccent, activeLine, grpBreath
}) {
  const trk = -fSz * 0.06;
  const maxSpan = 540 * pSc;
  const e1 = CB_FLOW_OUT(clamp(rev1, 0, 1));

  if (variant === 1) {
    // Kinetic Split Stack: 3 crisp stacked rows sliding opposite ways + animated hairline rule
    const midSz = fSz * 1.18;
    const lh = fSz * 1.24;
    ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
    const w1 = measureTracked(ctx, p1Txt, trk);
    const w3 = p3Txt ? measureTracked(ctx, p3Txt, trk) : 0;
    ctx.font = `700 ${midSz.toFixed(1)}px ${FONT_DISPLAY}`;
    const w2 = p2Txt ? measureTracked(ctx, p2Txt, -midSz * 0.06) : 0;
    const widest = Math.max(w1, w2, w3, 40);
    const fit = widest > maxSpan ? maxSpan / widest : 1;
    ctx.scale(fit * grpBreath, fit * grpBreath);
    drawWithDiagonalStripes(ctx, 0, 0, widest + 140, lh * 4.4, exitWipe, 10, 45, () => {
      // Row 1 (slides from left)
      ctx.save();
      ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
      ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * e1);
      drawTrackedText(ctx, p1Txt, -(1 - e1) * 44 * pSc, -lh, trk, { align: 'center' });
      ctx.restore();
      // Expanding hairline divider
      const lineW = Math.min(widest * 0.78, 320 * pSc) * e1;
      ctx.fillStyle = hexToRgba(activeLine, fade * exitAlpha * 0.75);
      ctx.fillRect(-lineW * 0.5, -lh * 0.48, lineW, Math.max(1.2, 2 * pSc));
      // Row 2 (bold center pop)
      if (show2) {
        const sc2 = lerp(0.86, 1.0, pos2);
        ctx.save();
        ctx.translate(0, 0);
        ctx.scale(sc2, sc2);
        ctx.font = `700 ${midSz.toFixed(1)}px ${FONT_DISPLAY}`;
        ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * op2);
        drawTrackedText(ctx, p2Txt, 0, 0, -midSz * 0.06, { align: 'center' });
        ctx.restore();
      }
      // Row 3 (slides from right)
      if (show3) {
        ctx.save();
        ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
        ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * op3);
        drawTrackedText(ctx, p3Txt, (1 - pos3) * 44 * pSc, lh, trk, { align: 'center' });
        ctx.restore();
      }
    });
    return;
  }

  if (variant === 2) {
    // Editorial Box Highlight: p2 inside a solid rounded accent pill with crisp white text
    const midSz = fSz * 1.08;
    const lh = fSz * 1.38;
    ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
    const w1 = measureTracked(ctx, p1Txt, trk);
    const w3 = p3Txt ? measureTracked(ctx, p3Txt, trk) : 0;
    ctx.font = `700 ${midSz.toFixed(1)}px ${FONT_DISPLAY}`;
    const w2 = p2Txt ? measureTracked(ctx, p2Txt, -midSz * 0.05) : 0;
    const pillPadX = midSz * 0.52;
    const pillPadY = midSz * 0.24;
    const widest = Math.max(w1, w2 + pillPadX * 2, w3, 40);
    const fit = widest > maxSpan ? maxSpan / widest : 1;
    ctx.scale(fit * grpBreath, fit * grpBreath);
    drawWithDiagonalStripes(ctx, 0, 0, widest + 140, lh * 4.5, exitWipe, 10, 45, () => {
      // Corner registration marks breathing lightly around composition
      drawCornerBrackets(ctx, widest + 42 * pSc, lh * 3.1, 14 * pSc * e1, Math.max(1.1, 1.8 * pSc), hexToRgba(activeLine, fade * exitAlpha * 0.65));
      ctx.save();
      ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
      ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * e1);
      drawTrackedText(ctx, p1Txt, -w1 * 0.06, -lh + (1 - e1) * 14 * pSc, trk, { align: 'center' });
      ctx.restore();
      if (show2) {
        const sc2 = lerp(0.84, 1.0, pos2);
        const pw = w2 + pillPadX * 2;
        const ph = midSz + pillPadY * 2;
        ctx.save();
        ctx.translate(0, 0);
        ctx.rotate(lerp(-3.2, -1.2, pos2) * DEG);
        ctx.scale(sc2, sc2);
        ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * op2);
        roundRectPath(ctx, -pw * 0.5, -ph * 0.5, pw, ph, ph * 0.28);
        ctx.fill();
        ctx.font = `700 ${midSz.toFixed(1)}px ${FONT_DISPLAY}`;
        ctx.fillStyle = `rgba(255, 255, 255, ${(fade * exitAlpha * op2 * 0.98).toFixed(3)})`;
        drawTrackedText(ctx, p2Txt, 0, 0.5, -midSz * 0.05, { align: 'center' });
        ctx.restore();
      }
      if (show3) {
        ctx.save();
        ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
        ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * op3);
        drawTrackedText(ctx, p3Txt, w3 * 0.06 + (1 - pos3) * 28 * pSc, lh, trk, { align: 'center' });
        ctx.restore();
      }
    });
    return;
  }

  if (variant === 3) {
    // Mirror Step Cascade: diagonal staircase descending left -> center -> right with sweeping vertical accent bar
    const lh = fSz * 1.28;
    ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
    const w1 = measureTracked(ctx, p1Txt, trk);
    const w3 = p3Txt ? measureTracked(ctx, p3Txt, trk) : 0;
    ctx.font = `600 ${(fSz * 1.08).toFixed(1)}px ${FONT_BODY}`;
    const w2 = p2Txt ? measureTracked(ctx, p2Txt, -fSz * 1.08 * 0.06) : 0;
    const stepX = 52 * pSc;
    const totalSpan = Math.max(w1, stepX + w2, stepX * 2 + w3) + 28 * pSc;
    const fit = totalSpan > maxSpan ? maxSpan / totalSpan : 1;
    ctx.scale(fit * grpBreath, fit * grpBreath);
    const baseLeft = -totalSpan * 0.5 + 22 * pSc;
    drawWithDiagonalStripes(ctx, 0, 0, totalSpan + 120, lh * 4.4, exitWipe, 10, 45, () => {
      // Vertical sweeping editorial progress rail
      const railH = lh * 2.7;
      ctx.fillStyle = hexToRgba(activeLine, fade * exitAlpha * 0.35);
      ctx.fillRect(baseLeft - 14 * pSc, -railH * 0.5, Math.max(1.2, 2.2 * pSc), railH);
      ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * 0.9);
      ctx.fillRect(baseLeft - 14 * pSc, -railH * 0.5, Math.max(1.2, 2.2 * pSc), railH * clamp(0.2 + slotU * 0.8, 0, 1));
      ctx.save();
      ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
      ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * e1);
      drawTrackedText(ctx, p1Txt, baseLeft - (1 - e1) * 22 * pSc, -lh, trk, { align: 'left' });
      ctx.restore();
      if (show2) {
        ctx.save();
        ctx.font = `600 ${(fSz * 1.08).toFixed(1)}px ${FONT_BODY}`;
        ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * op2);
        drawTrackedText(ctx, p2Txt, baseLeft + stepX - (1 - pos2) * 26 * pSc, 0, -fSz * 1.08 * 0.06, { align: 'left' });
        ctx.restore();
      }
      if (show3) {
        ctx.save();
        ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
        ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * op3);
        drawTrackedText(ctx, p3Txt, baseLeft + stepX * 2 - (1 - pos3) * 30 * pSc, lh, trk, { align: 'left' });
        ctx.restore();
      }
    });
    return;
  }

  if (variant === 4) {
    // Mask Curtain Reveal: rows rise out of crisp horizontal baseline clip masks with sweeping horizontal guide
    const midSz = fSz * 1.14;
    const lh = fSz * 1.28;
    ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
    const w1 = measureTracked(ctx, p1Txt, trk);
    const w3 = p3Txt ? measureTracked(ctx, p3Txt, trk) : 0;
    ctx.font = `700 ${midSz.toFixed(1)}px ${FONT_DISPLAY}`;
    const w2 = p2Txt ? measureTracked(ctx, p2Txt, -midSz * 0.06) : 0;
    const widest = Math.max(w1, w2, w3, 40) + 28 * pSc;
    const fit = widest > maxSpan ? maxSpan / widest : 1;
    ctx.scale(fit * grpBreath, fit * grpBreath);
    const drawMaskedRow = (txt, y, pIn, fontStr, trkPx, ghost = false) => {
      if (!txt || pIn <= 0.01) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-widest * 0.65, y - lh * 0.56, widest * 1.3, lh * 1.12);
      ctx.clip();
      ctx.font = fontStr;
      const dy = (1 - pIn) * lh * 0.96;
      if (ghost) {
        ctx.strokeStyle = hexToRgba(activeAccent, fade * exitAlpha * pIn * 0.24);
        ctx.lineWidth = Math.max(1, 1.4 * pSc);
        drawTrackedText(ctx, txt, 6 * pSc * pIn, y + dy + 4 * pSc, trkPx, { align: 'center', fill: false, stroke: true });
      }
      ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * pIn);
      drawTrackedText(ctx, txt, 0, y + dy, trkPx, { align: 'center' });
      ctx.restore();
    };
    drawWithDiagonalStripes(ctx, 0, 0, widest + 140, lh * 4.4, exitWipe, 10, 45, () => {
      drawMaskedRow(p1Txt, -lh, e1, `500 ${fSz.toFixed(1)}px ${FONT_BODY}`, trk, false);
      if (show2) drawMaskedRow(p2Txt, 0, pos2, `700 ${midSz.toFixed(1)}px ${FONT_DISPLAY}`, -midSz * 0.06, true);
      if (show3) drawMaskedRow(p3Txt, lh, pos3, `500 ${fSz.toFixed(1)}px ${FONT_BODY}`, trk, false);
      // Sweeping baseline guide line
      const gw = widest * 0.9 * clamp(e1 * 0.4 + slotU * 0.6, 0, 1);
      ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * 0.55);
      ctx.fillRect(-gw * 0.5, lh * 1.62, gw, Math.max(1.2, 1.8 * pSc));
    });
    return;
  }

  if (variant === 5) {
    // Cross-Tilt Editorial: p1 tilted -4.8deg, oversized upright bold p2 with pop, p3 tilted +4.2deg
    const midSz = fSz * 1.24;
    const lh = fSz * 1.32;
    ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
    const w1 = measureTracked(ctx, p1Txt, trk);
    const w3 = p3Txt ? measureTracked(ctx, p3Txt, trk) : 0;
    ctx.font = `800 ${midSz.toFixed(1)}px ${FONT_DISPLAY}`;
    const w2 = p2Txt ? measureTracked(ctx, p2Txt, -midSz * 0.06) : 0;
    const widest = Math.max(w1, w2, w3, 40) + 32 * pSc;
    const fit = widest > maxSpan ? maxSpan / widest : 1;
    ctx.scale(fit * grpBreath, fit * grpBreath);
    drawWithDiagonalStripes(ctx, 0, 0, widest + 160, lh * 4.8, exitWipe, 10, 45, () => {
      ctx.save();
      ctx.translate(-18 * pSc, -lh + (1 - e1) * 12 * pSc);
      ctx.rotate(lerp(-9, -4.8, e1) * DEG + Math.sin(ct * 1.9) * 0.7 * DEG);
      ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
      ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * e1);
      drawTrackedText(ctx, p1Txt, 0, 0, trk, { align: 'center' });
      ctx.restore();
      if (show2) {
        const over = pos2 < 1 ? Math.sin(pos2 * Math.PI) * 0.06 : 0;
        const sc2 = lerp(0.84, 1.0, pos2) + over;
        ctx.save();
        ctx.scale(sc2, sc2);
        ctx.font = `800 ${midSz.toFixed(1)}px ${FONT_DISPLAY}`;
        ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * op2);
        drawTrackedText(ctx, p2Txt, 0, 0, -midSz * 0.06, { align: 'center' });
        ctx.restore();
      }
      if (show3) {
        ctx.save();
        ctx.translate(18 * pSc, lh + (1 - pos3) * 14 * pSc);
        ctx.rotate(lerp(9, 4.2, pos3) * DEG + Math.cos(ct * 1.9) * 0.7 * DEG);
        ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
        ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha * op3);
        drawTrackedText(ctx, p3Txt, 0, 0, trk, { align: 'center' });
        ctx.restore();
      }
    });
    return;
  }

  // Variant 0 (Classic): AM staggered 3-part diagonal lyric (6349794/5/6)
  ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
  const w1 = measureTracked(ctx, p1Txt, trk);
  const w2 = measureTracked(ctx, p2Txt, trk);
  const w3 = measureTracked(ctx, p3Txt, trk);
  const gap = fSz * 0.36;
  const totW = w1 + (w2 ? gap + w2 : 0) + (w3 ? gap + w3 : 0);
  const fit = totW > maxSpan ? maxSpan / totW : 1;
  ctx.scale(fit * grpBreath, fit * grpBreath);
  drawWithDiagonalStripes(ctx, 0, 0, totW + 110, fSz * 4.0, exitWipe, 10, 45, () => {
    ctx.fillStyle = hexToRgba(activeAccent, fade * exitAlpha);
    const x1 = -totW * 0.5 + w1 * 0.5;
    const y1 = -fSz * 0.34;
    const sc1 = lerp(0.93, 1.0, e1);
    const dy1 = (1 - e1) * 14 * pSc + Math.sin(ct * 2.0) * 1.8 * pSc;
    drawWithDiagonalStripes(ctx, x1, y1, w1 + 28, fSz * 2.1, rev1, 14, 45, () => {
      ctx.save();
      ctx.translate(x1, y1 + dy1);
      ctx.scale(sc1, sc1);
      drawTrackedText(ctx, p1Txt, 0, 0, trk, { align: 'center' });
      ctx.restore();
    });
    if (show2) {
      const x2 = x1 + w1 * 0.5 + gap * 0.95 + w2 * 0.5 + (1 - pos2) * 32.6 * pSc;
      const y2 = fSz * 0.24 + (1 - pos2) * 35.5 * pSc;
      const rot2 = lerp(35.0, 26.341463, pos2) + Math.cos(ct * 2.1) * 1.05;
      const sc2 = lerp(0.88, 1.0, pos2);
      ctx.save();
      ctx.translate(x2, y2);
      ctx.rotate(rot2 * DEG);
      ctx.scale(sc2, sc2);
      ctx.globalAlpha = fade * op2 * exitAlpha;
      drawTrackedText(ctx, p2Txt, 0, 0, trk, { align: 'center' });
      ctx.restore();
    }
    if (show3) {
      const x3 = totW * 0.5 - w3 * 0.5 + (1 - pos3) * 59.8 * pSc;
      const y3 = fSz * 0.34;
      const sc3 = lerp(0.90, 1.0, pos3);
      ctx.save();
      ctx.translate(x3, y3);
      ctx.scale(sc3, sc3);
      ctx.globalAlpha = fade * op3 * exitAlpha;
      drawTrackedText(ctx, p3Txt, 0, 0, trk, { align: 'center' });
      ctx.restore();
    }
  });
}

function drawWorld3D(ctx, {
  W, H, isSq, coverImg, meta,
  u, mainDur, bass,
  absAudioSec = NaN, hasTiming = false, tl = null,
  palette, glyphs, stages,
  showBgType, showFlash, hasIntroLead = false,
  motionPlan = null,
  spriteCache, staticMode
}) {
  const syncedMode = Boolean(!staticMode && hasTiming && tl && stages.n > 1 && Number.isFinite(absAudioSec));
  const U = isSq ? Math.min(W / REF_W, H / REF_H) * 1.08 : W / REF_W;
  const ct = Number.isFinite(absAudioSec) ? absAudioSec : (u * mainDur);
  const plan = motionPlan || buildMographMotionPlan(meta, stages?.n || 4, 'auto');
  const stageBState = !staticMode ? resolveStageBState(stages, syncedMode, absAudioSec, u, mainDur) : null;
  let cam;
  let coverFlipP = 0;
  if (staticMode) {
    cam = { x: REF_W * 0.5, y: 420, z: 185, rotRad: 0 };
  } else {
    const rawCam = evalFluidNullChain(u, ct, { syncedMode, stages, tl, mainDur, hasIntroLead, motionPlan: plan, stageBState });
    coverFlipP = rawCam.coverFlipP || 0;
    // Smoothly attenuate handheld float across u=0.80..0.90 (never a hard 1-frame step!)
    const driftAmp = lerp(1.0, 0.42, smooth01((u - 0.80) / 0.10)) * plan.amp * (hasIntroLead ? smooth01(u / 0.06) : 1);
    const fx = (Math.sin(ct * 1.15) * 9.0 + Math.sin(ct * 2.31 + 1.3) * 3.0) * driftAmp;
    const fy = (Math.cos(ct * 0.93 + 0.7) * 7.5 + Math.sin(ct * 1.97) * 2.4) * driftAmp;
    const frDeg = (Math.sin(ct * 0.82 + 2.1) * 0.82 + Math.cos(ct * 1.81) * 0.24) * driftAmp;
    const fz = (Math.sin(ct * 1.07 + 0.4) * 18 - bass * 26) * driftAmp;

    // Zero-snap sine-enveloped spring recoil (starts at 0 at dt=0, swells cleanly, then settles)
    let recoilZ = 0;
    let recoilRot = 0;
    const dtStep = ct - rawCam.tStepRef;
    if (dtStep > 0 && dtStep < 0.85) {
      const envS = Math.sin(dtStep * 10.5) * Math.exp(-dtStep * 6.2);
      recoilZ -= 42 * envS;
      recoilRot -= 1.65 * envS;
    }
    const dtFlash = ct - rawCam.tFlashRef;
    if (dtFlash > 0 && dtFlash < 0.95) {
      const envF = Math.sin(dtFlash * 9.2) * Math.exp(-dtFlash * 5.6);
      recoilZ -= 36 * envF;
      recoilRot += 1.45 * envF;
    }
    // Keep near-plane distance safely above the hollow square (wz=-85.25) during close-up
    const safeZ = u >= 0.80 ? Math.max(-1004, rawCam.z + fz + recoilZ) : (rawCam.z + fz + recoilZ);
    cam = {
      x: rawCam.x + fx,
      y: rawCam.y + fy,
      z: safeZ,
      rotRad: rawCam.rotRad + (frDeg + recoilRot) * DEG
    };
  }
  // Golden transition color wash (capped white flash <= 0.50 so lyrics never wash out invisible)
  let warmMix = 0;
  let flashWhite = 0;
  if (!staticMode && showFlash && u >= 0.785 && u <= 0.945) {
    if (u < 0.860) {
      const k = (u - 0.785) / 0.075;
      flashWhite = k * k * k * 0.50;
      warmMix = k * 0.38;
    } else if (u < 0.888) {
      const k = (u - 0.860) / 0.028;
      flashWhite = (1 - smooth01(k)) * 0.50;
      warmMix = 0.92;
    } else {
      const k = (u - 0.888) / 0.057;
      flashWhite = 0;
      warmMix = (1 - smooth01(k)) * 0.92;
    }
  }
  const activeAccent = warmMix > 0.01 ? blendHexStr(palette.main, palette.warm, warmMix) : palette.main;
  const activeLine = warmMix > 0.01 ? blendHexStr(palette.line, palette.warm, warmMix * 0.6) : palette.line;

  // 1. Giant blurred decorative typography (far/mid corners, pre-baked via spriteCache)
  if (showBgType && (staticMode || u <= 0.545)) {
    const fadeOut = staticMode ? 1 : clamp((0.545 - u) / 0.05, 0, 1);
    const pTop = staticMode
      ? { sx: W * 0.88, sy: H * 0.14, sc: U * 1.9, fade: 1 }
      : projectPoint(227.72, -300.19, -763.49, cam, W, H, U);
    if (pTop) {
      drawBlurredBgGlyph(
        ctx, spriteCache, `bg_tr_${palette.main}`, glyphs.topRight,
        pTop.sx, pTop.sy, pTop.sc * 1.48, 0.07 + cam.rotRad / DEG,
        palette.main, 0.86 * pTop.fade * fadeOut
      );
    }
    const pBot = staticMode
      ? { sx: W * 0.09, sy: H * 0.84, sc: U * 1.65, fade: 1 }
      : projectPoint(-398.84, 293.67, -408.99, cam, W, H, U);
    if (pBot) {
      drawBlurredBgGlyph(
        ctx, spriteCache, `bg_bl_${palette.main}`, glyphs.botLeft,
        pBot.sx, pBot.sy, pBot.sc * 1.54, 13.17 + cam.rotRad / DEG,
        palette.main, 0.86 * pBot.fade * fadeOut
      );
    }
  }

  // 2. Giant outline decorative typography (6349790 & 6349815, fillType=none, stroke only)
  if (showBgType && (staticMode || u >= 0.34)) {
    const outU = staticMode ? 1 : clamp((u - 0.347) / 0.653, 0, 1);
    const outFreq = evalKf(KF_BLINK_OUTLINE, outU);
    const outBlink = staticMode ? 1 : amBlinkAlpha(outU * mainDur * 0.65, outFreq, 0.55);
    const outIn = staticMode ? 1 : smooth01((u - 0.34) / 0.06);
    const items = [
      { wx: -280.6, wy: 538.07, wz: -466.49, lw: 1.8, sxS: W * 0.24, syS: H * 0.28 },
      { wx: 437.67, wy: 1303.94, wz: -466.49, lw: 1.2, sxS: W * 0.84, syS: H * 0.88 }
    ];
    for (const it of items) {
      const p = staticMode
        ? { sx: it.sxS, sy: it.syS, sc: U * 0.92, fade: 0.72 }
        : projectPoint(it.wx, it.wy, it.wz, cam, W, H, U);
      if (!p) continue;
      const fSz = Math.max(24, AM_BASE_FONT * 5.3125 * p.sc);
      ctx.save();
      ctx.translate(p.sx, p.sy);
      ctx.rotate(13.170732 * DEG + cam.rotRad);
      ctx.font = `800 ${fSz.toFixed(1)}px ${FONT_DISPLAY}`;
      ctx.strokeStyle = hexToRgba(activeAccent, 0.36 * p.fade * outBlink * outIn);
      ctx.lineWidth = Math.max(0.8, it.lw * p.sc);
      ctx.lineJoin = 'round';
      drawTrackedText(ctx, glyphs.outline, 0, 0, -fSz * 0.16, { align: 'center', fill: false, stroke: true });
      ctx.restore();
    }
  }

  // 3. Exact 3D parallax diagonal geometric hairlines (Bentuk 1..5)
  for (let i = 0; i < HAIRLINES.length; i++) {
    const hl = HAIRLINES[i];
    if (!staticMode && (u < hl.start || u > hl.end)) continue;
    let hlAlpha = 1;
    if (!staticMode) {
      const lu = clamp(u - hl.start, 0, 1);
      hlAlpha = smooth01(lu / 0.035) * (hl.blink ? amBlinkAlpha(lu * mainDur, evalKf(KF_BLINK_FAST_IN, lu), 0.55) : 1);
    }
    const baseP = projectPoint(hl.x, hl.y, hl.z, cam, W, H, U);
    if (!baseP) continue;
    ctx.save();
    ctx.beginPath();
    let started = false;
    for (let pi = 0; pi < hl.pts.length; pi++) {
      const px = hl.x + hl.pts[pi][0] * hl.sc;
      const py = hl.y + hl.pts[pi][1] * hl.sc;
      const pp = projectPoint(px, py, hl.z, cam, W, H, U);
      if (!pp) continue;
      if (!started) { ctx.moveTo(pp.sx, pp.sy); started = true; }
      else ctx.lineTo(pp.sx, pp.sy);
    }
    if (started) {
      ctx.strokeStyle = mixHex(activeLine, '#4a5256', hl.tone, 0.78 * baseP.fade * hlAlpha);
      ctx.lineWidth = Math.max(0.75, hl.w * Math.min(2.2, baseP.sc));
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Tilted thin horizontal outline strip (Persegi panjang 2: 2367x100 @ y=814.2, z=-500.7)
  if (staticMode || (u >= 0.35 && u <= 0.96)) {
    const pStrip = projectPoint(71.01, 814.24, -500.74, cam, W, H, U);
    if (pStrip) {
      const sw = 2367 * 0.265057 * 2 * pStrip.sc;
      const sh = 100 * 0.265057 * 2 * pStrip.sc;
      ctx.save();
      ctx.translate(pStrip.sx, pStrip.sy);
      ctx.rotate(6.585366 * DEG + cam.rotRad);
      ctx.strokeStyle = mixHex(activeLine, '#3c4246', 0.35, 0.65 * pStrip.fade);
      ctx.lineWidth = Math.max(0.8, 1.5 * pStrip.sc);
      ctx.beginPath();
      ctx.rect(-sw * 0.5, -sh * 0.5, sw, sh);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Two micro-editorial metadata captions (6349819 & 6349818)
  const captions = [
    { wx: -278.01, wy: 496.49, wz: -49.31, start: 0, end: 1 },
    { wx: -197.51, wy: 1413.49, wz: -119.53, start: 0.34, end: 0.76 }
  ];
  for (let ci = 0; ci < captions.length; ci++) {
    const cap = captions[ci];
    if (staticMode && ci > 0) continue;
    if (!staticMode && (u < cap.start || u > cap.end)) continue;
    const p = staticMode
      ? { sx: W * 0.11, sy: H * 0.135, sc: U * 0.96, fade: 0.78 }
      : projectPoint(cap.wx, cap.wy, cap.wz, cam, W, H, U);
    if (!p) continue;
    const fSz = Math.max(5.5, AM_BASE_FONT * 0.2898 * p.sc);
    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(4.390244 * DEG + cam.rotRad);
    ctx.font = `700 ${fSz.toFixed(1)}px ${FONT_DISPLAY}`;
    ctx.fillStyle = hexToRgba(activeAccent, 0.85 * p.fade);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const lines = wrapMicroLines(ctx, glyphs.micro, 340 * p.sc, 3);
    const lh = fSz * 0.92;
    for (let li = 0; li < lines.length; li++) {
      ctx.fillText(lines[li], 0, li * lh);
    }
    ctx.restore();
  }

  // 6. Hero cover card: solid accent backing (6349775) + 45-deg diagonal-stripe photo reveal (6349776)
  // Fade cleanly across u=0.32..0.39 AND before reaching the top edge so zero sliver ever peeks into Stage B
  const coverUExit = staticMode ? 1 : (1 - smooth01((u - 0.32) / 0.072));
  const coverExitFade = coverUExit;
  if (coverExitFade > 0.005) {
    const heroU = staticMode ? 1 : clamp(u / 0.5223, 0, 1);
    const flipLead = hasIntroLead ? smooth01(u / 0.085) : 1;
    const flipShift = (!staticMode && plan.aFlip)
      ? (plan.mode === 'calm' ? 44 : 68) * lerp(plan.aStartRight ? -1 : 1, plan.aStartRight ? 1 : -1, coverFlipP) * flipLead
      : 0;
    const flipRoll = (!staticMode && plan.aFlip)
      ? Math.sin(coverFlipP * Math.PI) * (plan.aStartRight ? -3.4 : 3.4) * DEG * flipLead
      : 0;
    const backP = staticMode
      ? { sx: W * 0.5, sy: H * 0.39, sc: U * 0.58, fade: 1 }
      : projectPoint(1.0 + flipShift, -17.5, 0, cam, W, H, U);
    const frontP = staticMode
      ? { sx: W * 0.5, sy: H * 0.39, sc: U * 0.58, fade: 1 }
      : projectPoint(flipShift, -18.5, 0, cam, W, H, U);
    const edgeFade = (staticMode || !frontP) ? 1 : smooth01((frontP.sy - H * 0.06) / (H * 0.16));
    const cardAlpha = coverExitFade * edgeFade;

    if (cardAlpha > 0.005) {
      const bassBump = staticMode ? 1 : (1 + bass * 0.022);
      const backBump = staticMode ? 1 : (1 + bass * 0.030);
      const cardSway = staticMode ? 0 : (Math.sin(ct * 1.12) * 0.72 * DEG);
      const entryFade = (staticMode || !hasIntroLead) ? 1 : smooth01(u / 0.032);
      if (backP) {
        const backBlink = staticMode ? 1 : amBlinkAlpha(heroU * mainDur * 0.52, evalKf(KF_BLINK_FAST_IN, heroU), 0.78);
        const bSz = 540 * 1.18 * 0.565741 * backP.sc * backBump * lerp(hasIntroLead ? 0.94 : 1, 1, entryFade);
        ctx.save();
        ctx.translate(backP.sx, backP.sy);
        ctx.rotate(cam.rotRad + cardSway + flipRoll);
        ctx.fillStyle = hexToRgba(palette.main, backP.fade * cardAlpha * backBlink * lerp(hasIntroLead ? 0.45 : 1, 1, entryFade));
        roundRectPath(ctx, -bSz * 0.5, -bSz * 0.5, bSz, bSz, bSz * 0.09);
        ctx.fill();
        ctx.restore();
      }
      if (frontP) {
        const fSz = 540 * 1.18 * 0.476852 * frontP.sc * bassBump;
        const rawP = clamp(heroU / (syncedMode ? 0.165 : 0.22), 0, 1);
        const revealRaw = staticMode ? 1 : (hasIntroLead ? lerp(0.42, 1, CB_STRIPE_IN(rawP)) : CB_STRIPE_IN(rawP));
        ctx.save();
        ctx.translate(frontP.sx, frontP.sy);
        ctx.rotate(cam.rotRad + cardSway * 0.85 + flipRoll * 0.85);
        ctx.globalAlpha = frontP.fade * cardAlpha;
        drawWithDiagonalStripes(ctx, 0, 0, fSz * 1.15, fSz * 1.15, revealRaw, 16, 45, () => {
          drawCoverSquare(ctx, coverImg, fSz, fSz * 0.07, '#eef3ee', palette.main, glyphs.monogram);
        });
        ctx.restore();
      }
    }
  }

  // 7. Stage A: side lyrics beside the cover (6349785 "ilove2" + 6349786 "get2on")
  if (!staticMode) {
    const a0 = stages.stageA[0];
    const a1 = stages.stageA[1];
    const b0Start = stages.stageB[0] ? stages.stageB[0].startSec : (tl ? tl.mainEnd : 1e9);
    const a0Next = a1 ? a1.startSec : b0Start;
    const a0End = syncedMode ? Math.max(a0.startSec + 0.45, Math.min(a0Next, a0.endSec + 0.8)) : 0;
    const a0Visible = a0 && (syncedMode
      ? (absAudioSec >= a0.startSec - 0.04 && absAudioSec <= a0End + 0.16)
      : (u >= 0.092 && u <= 0.232));
    if (a0Visible) {
      const a0Right = Boolean(plan.aFlip && plan.aStartRight);
      const a0Wx = plan.aFlip ? (a0Right ? 128 : -128) : -186.42;
      const a0Align = a0Right ? 'left' : 'right';
      const p = projectPoint(a0Wx, -43.45, -189.75, cam, W, H, U);
      if (p) {
        let riseP;
        let reveal;
        if (syncedMode) {
          const span0 = Math.max(0.35, a0End - a0.startSec);
          const inDur = clamp(span0 * 0.28, 0.22, 0.48);
          const outDur = clamp(span0 * 0.16, 0.14, 0.28);
          riseP = clamp((absAudioSec - a0.startSec) / inDur, 0, 1);
          const sIn = CB_STRIPE_IN(riseP);
          const outStart = a0End - outDur * 0.55;
          const sOut = absAudioSec > outStart ? clamp(1 - (absAudioSec - outStart) / outDur, 0, 1) : 1;
          reveal = Math.min(sIn, sOut);
        } else {
          const lu = clamp((u - 0.093) / 0.134, 0, 1);
          riseP = clamp(lu / 0.486644, 0, 1);
          const stripeIn = CB_STRIPE_IN(riseP);
          const stripeOut = lu > 0.486644 ? clamp(1 - (lu - 0.486644) / 0.513356, 0, 1) : 1;
          reveal = Math.min(stripeIn, stripeOut);
        }
        const fSz = Math.max(12, AM_BASE_FONT * 0.74 * p.sc);
        const eIn0 = CB_FLOW_OUT(riseP);
        const floatY0 = Math.sin(ct * 1.8) * 3.8 * p.sc;
        const slideX0 = (a0Right ? 1 : -1) * (1 - eIn0) * 16 * p.sc;
        const scIn0 = lerp(0.95, 1.0, eIn0);
        ctx.save();
        ctx.translate(p.sx + slideX0, p.sy + floatY0);
        ctx.rotate((a0Right ? -0.27 : 0.27) * DEG + cam.rotRad);
        ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
        const a0Lines = wrapLyricLines(ctx, a0.text, 240 * p.sc, 3);
        const maxW0 = Math.max(...a0Lines.map((ln) => measureTracked(ctx, ln, -fSz * 0.07)));
        const fit = maxW0 > 240 * p.sc ? (240 * p.sc) / maxW0 : 1;
        ctx.scale(fit * scIn0, fit * scIn0);
        const lh0 = fSz * 1.14;
        const y0Base = -((a0Lines.length - 1) * lh0) * 0.5;
        const wipeCx = a0Right ? maxW0 * 0.58 : -maxW0 * 0.58;
        drawWithDiagonalStripes(ctx, wipeCx, 0, maxW0 + 48, fSz * (2.6 + a0Lines.length * 0.9), reveal, 14, 45, () => {
          drawStageALines(ctx, {
            lines: a0Lines, maxW: maxW0, fSz, lh: lh0, yBase: y0Base,
            align: a0Align, style: plan.aStyles[0] || 0, inP: riseP, sc: p.sc,
            color: hexToRgba(palette.main, p.fade)
          });
        });
        ctx.restore();
      }
    }

    const a1End = syncedMode && a1 ? Math.max(a1.startSec + 0.45, Math.min(b0Start, a1.endSec + 1.2)) : 0;
    const a1Visible = a1 && (syncedMode
      ? (absAudioSec >= a1.startSec - 0.03 && absAudioSec <= a1End + 0.18)
      : (u >= 0.188 && u <= 0.535));
    if (a1Visible && coverExitFade > 0.005) {
      const span1 = syncedMode ? Math.max(0.35, a1End - a1.startSec) : Math.max(0.35, mainDur * 0.343);
      const el1 = syncedMode ? (absAudioSec - a1.startSec) : (u - 0.190) * mainDur;
      const lu = clamp(el1 / span1, 0, 1);
      const blinkU1 = syncedMode ? clamp(el1 / Math.min(span1, 1.6), 0, 1) : lu;
      const blinkA1 = amBlinkAlpha(el1, evalKf(KF_BLINK_LINE2, blinkU1), 0.76);
      const a1Right = Boolean(plan.aFlip && !plan.aStartRight);
      const a1Wx = plan.aFlip ? (a1Right ? 128 : -128) : -178.60;
      const a1Align = a1Right ? 'left' : 'right';
      const p = projectPoint(a1Wx, -72.0, -189.75, cam, W, H, U);
      if (p) {
        const inP1 = syncedMode
          ? clamp(el1 / clamp(span1 * 0.20, 0.18, 0.38), 0, 1)
          : clamp(lu / 0.19015, 0, 1);
        const reveal = CB_STRIPE_IN(inP1);
        const fSz = Math.max(12, AM_BASE_FONT * 0.74 * p.sc);
        const eIn1 = CB_FLOW_OUT(inP1);
        const floatY1 = Math.sin(ct * 1.65 + 1.0) * 4.0 * p.sc;
        const riseY1 = (1 - eIn1) * 16 * p.sc;
        const scIn1 = lerp(0.94, 1.0, eIn1);
        ctx.save();
        ctx.translate(p.sx, p.sy + riseY1 + floatY1);
        ctx.rotate((a1Right ? -0.27 : 0.27) * DEG + cam.rotRad);
        ctx.font = `500 ${fSz.toFixed(1)}px ${FONT_BODY}`;
        const a1Lines = wrapLyricLines(ctx, a1.text, 250 * p.sc, 3);
        const maxW1 = Math.max(...a1Lines.map((ln) => measureTracked(ctx, ln, -fSz * 0.07)));
        const fit = maxW1 > 250 * p.sc ? (250 * p.sc) / maxW1 : 1;
        ctx.scale(fit * scIn1, fit * scIn1);
        const lh1 = fSz * 1.14;
        const y1Base = -((a1Lines.length - 1) * lh1) * 0.5;
        const wipeCx = a1Right ? maxW1 * 0.58 : -maxW1 * 0.58;
        const a1Style = plan.aStyles[1] || 0;
        drawWithDiagonalStripes(ctx, wipeCx, 0, maxW1 + 48, fSz * (2.4 + a1Lines.length * 0.9), a1Style === 0 ? reveal : 1, 14, 45, () => {
          drawStageALines(ctx, {
            lines: a1Lines, maxW: maxW1, fSz, lh: lh1, yBase: y1Base,
            align: a1Align, style: a1Style, inP: a1Style === 0 ? 1 : inP1, sc: p.sc,
            color: hexToRgba(palette.main, p.fade * coverExitFade * blinkA1)
          });
        });
        ctx.restore();
      }
    }
  }

  // 8. Stage B: cycles middle lines across 6 distinct editorial kinetic-typography layouts
  const bStartAll = stages.stageB.length ? stages.stageB[0].startSec : 1e9;
  const bEndAll = stages.lockupStartSec;
  const bVisible = !staticMode && stageBState && (syncedMode
    ? (absAudioSec >= bStartAll - 0.06 && absAudioSec <= bEndAll + 0.06)
    : (u >= 0.352 && u <= 0.586));
  if (bVisible) {
    const { slot, slotU, slotElapsed, slotDur, slotStart, slotEnd } = stageBState;
    const entry = stages.stageB[slot];
    const { parts: [p1Txt, p2Txt, p3Txt], sec2, sec3 } = splitThreeChunks(entry.text, entry.item);
    const variant = plan.bSeq[slot % plan.bSeq.length] || 0;

    const blinkUg = syncedMode ? clamp(slotElapsed / Math.min(slotDur, 1.4), 0, 1) : slotU;
    const blinkAg = amBlinkAlpha(slotElapsed, evalKf(KF_BLINK_GRP1, blinkUg), 0.78);
    const pGrp = projectPoint(19.65, 870.31, -402.81, cam, W, H, U);
    if (pGrp) {
      let exitWipe = 1;
      if (syncedMode) {
        const exitDur = clamp(slotDur * 0.14, 0.14, 0.26);
        const rem = slotEnd - absAudioSec;
        if (rem < exitDur) exitWipe = 1 - CB_STRIPE_OUT(clamp(1 - rem / exitDur, 0, 1));
      } else if (slotU > 0.742371) {
        exitWipe = 1 - CB_STRIPE_OUT(clamp((slotU - 0.742371) / 0.257629, 0, 1));
      }
      const t2 = syncedMode
        ? (Number.isFinite(sec2) ? clamp(sec2, slotStart + 0.08, slotEnd - 0.20) : (slotStart + slotDur * 0.18))
        : 0;
      const t3 = syncedMode
        ? (Number.isFinite(sec3) ? clamp(sec3, t2 + 0.08, slotEnd - 0.16) : (slotStart + slotDur * 0.46))
        : 0;
      const f2 = syncedMode ? smooth01((absAudioSec - t2) / 0.45) : smooth01((slotU - 0.22) / 0.18);
      const f3 = syncedMode ? smooth01((absAudioSec - t3) / 0.45) : smooth01((slotU - 0.48) / 0.18);
      const followX = (variant === 0 ? (14 - f2 * 14 - f3 * 14) : (variant === 3 ? (18 - f2 * 16 - f3 * 18) : (6 - f2 * 6 - f3 * 6))) * pGrp.sc;
      const followRot = (-0.85 + f2 * 0.85 + f3 * 0.85) * DEG * plan.amp;

      const fSz = Math.max(15, AM_BASE_FONT * 0.96 * pGrp.sc);
      const grpBreath = (1 + bass * 0.026) * lerp(0.96, 1.05, slotU);
      const grpTilt = Math.sin(ct * 1.35) * 0.72 * DEG * plan.amp + followRot;
      const grpFloatY = Math.sin(ct * 1.85 + 0.5) * 4.2 * pGrp.sc;

      const rev1 = syncedMode
        ? CB_STRIPE_IN(clamp(slotElapsed / clamp(slotDur * 0.20, 0.16, 0.36), 0, 1))
        : CB_STRIPE_IN(clamp(slotU / 0.291646, 0, 1));
      const show2 = Boolean(p2Txt) && (syncedMode ? absAudioSec >= t2 - 0.02 : slotU >= 0.067);
      let pos2 = 0; let op2 = 0;
      if (show2) {
        if (syncedMode) {
          const p2In = clamp((absAudioSec - t2) / clamp(slotDur * 0.18, 0.16, 0.34), 0, 1);
          pos2 = CB_GRP1_P2(p2In);
          op2 = CB_TXT_XFORM(p2In);
        } else {
          const u2 = clamp((slotU - 0.067) / 0.933, 0, 1);
          pos2 = CB_GRP1_P2(clamp(u2 / 0.419839, 0, 1));
          op2 = CB_TXT_XFORM(clamp((u2 - 0.008579) / (0.402145 - 0.008579), 0, 1));
        }
      }
      const show3 = Boolean(p3Txt) && (syncedMode ? absAudioSec >= t3 - 0.02 : slotU >= 0.44);
      let pos3 = 0; let op3 = 0;
      if (show3) {
        if (syncedMode) {
          const p3In = clamp((absAudioSec - t3) / clamp(slotDur * 0.18, 0.16, 0.34), 0, 1);
          pos3 = CB_GRP1_P3(p3In);
          op3 = CB_GRP1_P3_OP(p3In);
        } else {
          const u3 = clamp((slotU - 0.44) / 0.56, 0, 1);
          pos3 = CB_GRP1_P3(clamp(u3 / 0.741587, 0, 1));
          op3 = CB_GRP1_P3_OP(clamp(u3 / 0.741587, 0, 1));
        }
      }
      const exitAlpha = clamp(exitWipe * 1.25, 0, 1) * blinkAg;
      ctx.save();
      ctx.translate(pGrp.sx + followX, pGrp.sy + grpFloatY);
      ctx.rotate(cam.rotRad + grpTilt);
      drawStageBVariant(ctx, {
        variant, slot, slotU, ct, fSz, pSc: pGrp.sc, fade: pGrp.fade,
        exitAlpha, exitWipe, p1Txt, p2Txt, p3Txt,
        rev1, show2, pos2, op2, show3, pos3, op3,
        activeAccent, activeLine, grpBreath
      });
      ctx.restore();
    }
  }

  // 9. Stage C: Group 2 hero editorial stacked lockup (6349805, u=0.578..1.0)
  const cVisible = staticMode || (syncedMode ? absAudioSec >= stages.lockupStartSec - 0.04 : u >= 0.575);
  if (cVisible) {
    const g2U = staticMode ? 0.42 : clamp((u - 0.5784) / 0.4216, 0, 1);
    const pG2 = staticMode
      ? { sx: W * 0.5, sy: H * 0.675, sc: U * 1.48, fade: 1 }
      : projectPoint(-0.07, 877.46, 56.01, cam, W, H, U);

    if (pG2) {
      const openWipe = staticMode
        ? 1
        : (syncedMode
          ? CB_STRIPE_OPEN(clamp((absAudioSec - stages.lockupStartSec) / clamp((stages.stepZoomSec - stages.lockupStartSec) * 0.24, 0.20, 0.46), 0, 1))
          : CB_STRIPE_OPEN(clamp(g2U / 0.18136, 0, 1)));
      const { heroWord, subLeft, subTopA, subTopB, subTopC, overlayText } = stages.lockup;
      const baseSc = pG2.sc;
      const heroSz = Math.max(20, AM_BASE_FONT * 2.085938 * baseSc);
      const subLSz = Math.max(11, AM_BASE_FONT * 0.6875 * baseSc);
      const subTSz = Math.max(10, AM_BASE_FONT * 0.572266 * baseSc);

      // Final horizontal smear ghosts (reproduces Rectangle 3 Copy offset+dblur at 13.33..13.41s)
      let smearK = 0;
      if (!staticMode && showFlash) {
        if (syncedMode) {
          const smearDur = clamp((tl.mainEnd - stages.flashSec) * 0.14, 0.10, 0.20);
          const remEnd = tl.mainEnd - absAudioSec;
          if (remEnd < smearDur) smearK = clamp(1 - remEnd / smearDur, 0, 1);
        } else if (u >= 0.986) {
          smearK = clamp((u - 0.986) / 0.014, 0, 1);
        }
      }
      const passes = smearK > 0.02
        ? [
          { dx: -smearK * W * 0.14, a: 0.20, sx: 1 + smearK * 0.55 },
          { dx: smearK * W * 0.10, a: 0.26, sx: 1 + smearK * 0.42 },
          { dx: smearK * W * 0.24, a: 0.18, sx: 1 + smearK * 0.68 },
          { dx: 0, a: 0.72 * (1 - smearK * 0.35), sx: 1 + smearK * 0.28 }
        ]
        : [{ dx: 0, a: 1, sx: 1 }];

      let cPunch = 1;
      if (!staticMode) {
        const dtOpen = syncedMode ? (absAudioSec - stages.lockupStartSec) : (u - 0.5784) * mainDur;
        if (dtOpen > 0 && dtOpen < 0.65) cPunch += 0.055 * Math.sin(dtOpen * 11) * Math.exp(-dtOpen * 6.8);
        const dtSt = syncedMode ? (absAudioSec - stages.stepZoomSec) : (u - 0.692) * mainDur;
        if (dtSt > 0 && dtSt < 0.65) cPunch += 0.065 * Math.sin(dtSt * 11.5) * Math.exp(-dtSt * 6.8);
        cPunch *= lerp(0.97, 1.05, g2U) * (1 + bass * 0.018);
      }
      for (const ps of passes) {
        ctx.save();
        ctx.translate(pG2.sx + ps.dx, pG2.sy);
        ctx.rotate(cam.rotRad);
        ctx.scale(ps.sx * cPunch, cPunch);
        ctx.font = `800 ${heroSz.toFixed(1)}px ${FONT_DISPLAY}`;
        const heroW = measureTracked(ctx, heroWord, -heroSz * 0.06);
        const maxHeroW = 340 * baseSc;
        const fit = heroW > maxHeroW ? maxHeroW / heroW : 1;
        ctx.scale(fit, fit);
        const effHeroW = heroW;

        ctx.font = `500 ${subLSz.toFixed(1)}px ${FONT_BODY}`;
        const subLW = subLeft ? measureTracked(ctx, subLeft, -subLSz * 0.05) : 0;
        const maxSubLW = Math.max(effHeroW * 1.15, 295 * baseSc);
        const subFit = subLW > maxSubLW ? maxSubLW / subLW : 1;
        const clipW = Math.max(effHeroW, subLW * subFit) + 180 * baseSc;

        drawWithDiagonalStripes(ctx, 0, 0, clipW, heroSz * 4.2, openWipe, 14, 45, () => {
          ctx.font = `800 ${heroSz.toFixed(1)}px ${FONT_DISPLAY}`;
          // Stage C style 1: drifting hollow echo outlines above & below hero word
          if (!staticMode && plan.cStyle === 1 && ps.dx === 0) {
            const echoSpread = heroSz * lerp(0.68, 0.96, g2U) + bass * 8 * baseSc;
            const echoA = pG2.fade * ps.a * 0.18 * (1 - warmMix * 0.35);
            ctx.save();
            ctx.strokeStyle = hexToRgba(activeAccent, echoA);
            ctx.lineWidth = Math.max(1, 1.8 * baseSc);
            drawTrackedText(ctx, heroWord, 0, -echoSpread, -heroSz * 0.06, { align: 'center', fill: false, stroke: true });
            drawTrackedText(ctx, heroWord, 0, echoSpread, -heroSz * 0.06, { align: 'center', fill: false, stroke: true });
            ctx.restore();
          }
          // Stage C style 2: expanding horizontal editorial band rules framing hero lockup (above subTop & below subLeft)
          if (!staticMode && plan.cStyle === 2 && ps.dx === 0) {
            const ruleW = Math.max(effHeroW * 1.18, 280 * baseSc) * CB_FLOW_OUT(clamp(g2U / 0.28, 0, 1)) * lerp(1, 1.18, g2U);
            const ruleH = Math.max(1.2, 2.2 * baseSc);
            ctx.fillStyle = hexToRgba(activeAccent, pG2.fade * ps.a * 0.58);
            ctx.fillRect(-ruleW * 0.5, -heroSz * 0.88, ruleW, ruleH);
            ctx.fillRect(-ruleW * 0.5, heroSz * 0.90, ruleW, ruleH);
          }
          ctx.fillStyle = hexToRgba(activeAccent, pG2.fade * ps.a);
          // Giant bold center word ("when")
          drawTrackedText(ctx, heroWord, 0, 0, -heroSz * 0.06, { align: 'center' });

          // Bottom-left secondary phrase ("the drink"), clamped to stay safely inside frame during close-up
          if (subLeft) {
            ctx.save();
            ctx.font = `500 ${subLSz.toFixed(1)}px ${FONT_BODY}`;
            const leftAnchor = -Math.min(effHeroW * 0.49, (subLW * subFit) * 0.5);
            ctx.translate(leftAnchor, 54 * baseSc);
            ctx.scale(subFit, subFit);
            drawTrackedText(ctx, subLeft, 0, 0, -subLSz * 0.05, { align: 'left' });
            ctx.restore();
          }

          // Top-right phrase swap with smooth cross-dissolve & rise (zero hard blink cutouts)
          ctx.font = `500 ${subTSz.toFixed(1)}px ${FONT_BODY}`;
          const activeTopB = (staticMode || (syncedMode ? absAudioSec >= stages.flashSec : u >= 0.860))
            ? (subTopC || subTopB)
            : subTopB;
          const topX = Math.max(-effHeroW * 0.08, 34 * baseSc - measureTracked(ctx, activeTopB || subTopB || subTopA, -subTSz * 0.05) * 0.22);
          const topYBase = -52 * baseSc;
          const drawSubTop = (txt, alpha, dy = 0) => {
            if (!txt || alpha <= 0.01) return;
            ctx.save();
            ctx.fillStyle = hexToRgba(activeAccent, pG2.fade * ps.a * clamp(alpha, 0, 1));
            drawTrackedText(ctx, txt, topX, topYBase + dy, -subTSz * 0.05, { align: 'left' });
            ctx.restore();
          };
          if (staticMode) {
            drawSubTop(subTopC || subTopB || subTopA, 1, 0);
          } else if (syncedMode) {
            const tStep = stages.stepZoomSec;
            const cSpanA = Math.max(0.25, tStep - stages.lockupStartSec);
            if (absAudioSec < tStep + 0.16 && subTopA) {
              const elA = absAudioSec - stages.lockupStartSec;
              const uA = clamp(elA / cSpanA, 0, 1);
              const inA = CB_FLOW_OUT(clamp(elA / 0.28, 0, 1));
              const outA = absAudioSec > tStep - 0.12 ? (1 - smooth01((absAudioSec - (tStep - 0.12)) / 0.22)) : 1;
              const shimA = amBlinkAlpha(elA, evalKf(KF_BLINK_TOP_OUT, uA), 0.84);
              drawSubTop(subTopA, inA * outA * shimA, (1 - inA) * 10 * baseSc - (1 - outA) * 6 * baseSc);
            }
            if (absAudioSec >= tStep - 0.06 && activeTopB) {
              const isC = absAudioSec >= stages.flashSec;
              const elB = isC ? (absAudioSec - stages.flashSec) : (absAudioSec - tStep);
              const inB = CB_FLOW_OUT(clamp((elB + 0.06) / 0.28, 0, 1));
              const uB = clamp((absAudioSec - tStep) / Math.max(0.35, stages.flashSec - tStep), 0, 1);
              const shimB = isC ? 1 : amBlinkAlpha(elB, evalKf(KF_BLINK_TOP_IN, uB), 0.86);
              drawSubTop(activeTopB, inB * shimB, (1 - inB) * 10 * baseSc);
            }
          } else {
            const outA = g2U > 0.23 ? (1 - smooth01((g2U - 0.23) / 0.05)) : 1;
            if (subTopA && outA > 0.01) drawSubTop(subTopA, outA, -(1 - outA) * 6 * baseSc);
            const inB = g2U >= 0.24 ? smooth01((g2U - 0.24) / 0.05) : 0;
            if (activeTopB && inB > 0.01) drawSubTop(activeTopB, inB, (1 - inB) * 8 * baseSc);
          }
        });
        ctx.restore();
      }

      // 10. Close-up crisp overlay lyric nested over giant hero word inside a sleek high-contrast pill
      const ovActive = !staticMode && overlayText && (syncedMode ? absAudioSec >= stages.flashSec - 0.02 : u >= 0.858);
      if (ovActive) {
        const ovElapsed = Math.max(0, syncedMode ? (absAudioSec - stages.flashSec) : (u - 0.8582) * mainDur);
        const pOv = projectPoint(68.92, 888.21, 5.04, cam, W, H, U);
        if (pOv) {
          const ovIn = CB_FLOW_OUT(clamp(ovElapsed / 0.30, 0, 1));
          const ovAlpha = pOv.fade * ovIn;
          if (ovAlpha > 0.01) {
            const ovSz = clamp(AM_BASE_FONT * 0.24 * pOv.sc, 13 * U, 28 * U);
            const ovRise = (1 - ovIn) * 12 * U;
            const ovSc = lerp(0.94, 1.0, ovIn);
            ctx.save();
            ctx.font = `600 ${ovSz.toFixed(1)}px ${FONT_BODY}`;
            const ovLines = wrapLyricLines(ctx, overlayText, Math.min(360 * U, W * 0.62), 3);
            const maxOvW = Math.max(1, ...ovLines.map((ln) => ctx.measureText(ln).width));
            const ovFit = maxOvW > W * 0.64 ? (W * 0.64) / maxOvW : 1;
            const lh = ovSz * 1.22;
            const textBlockH = ovLines.length * lh;
            const padX = ovSz * 0.68;
            const padY = ovSz * 0.36;
            const pillW = (maxOvW + padX * 2) * ovFit;
            const pillH = (textBlockH + padY * 2) * ovFit;
            const ovX = clamp(pOv.sx, pillW * 0.5 + W * 0.08, W - pillW * 0.5 - W * 0.08);
            const ovY = clamp(pOv.sy, H * 0.36, H * 0.66) + ovRise;

            ctx.translate(ovX, ovY);
            ctx.rotate(cam.rotRad);
            ctx.scale(ovSc * ovFit, ovSc * ovFit);
            const rawPW = maxOvW + padX * 2;
            const rawPH = textBlockH + padY * 2;
            const rad = Math.min(rawPH * 0.42, ovSz * 0.46);
            ctx.fillStyle = `rgba(14, 17, 22, ${(0.78 * ovAlpha).toFixed(3)})`;
            roundRectPath(ctx, -rawPW * 0.5, -rawPH * 0.5, rawPW, rawPH, rad);
            ctx.fill();
            ctx.strokeStyle = `rgba(255, 255, 255, ${(0.16 * ovAlpha).toFixed(3)})`;
            ctx.lineWidth = Math.max(1, 1.2 * U);
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = `rgba(255, 255, 255, ${(0.98 * ovAlpha).toFixed(3)})`;
            const y0 = -((ovLines.length - 1) * lh) * 0.5;
            for (let i = 0; i < ovLines.length; i++) {
              ctx.fillText(ovLines[i], 0, y0 + i * lh);
            }
            ctx.restore();
          }
        }
      }

      // 11. Tiny rotating hollow square/diamond below hero text (6349812, -65.85 deg -> 0 deg)
      const sqActive = staticMode || (syncedMode ? absAudioSec >= stages.flashSec - 0.02 : u >= 0.858);
      if (sqActive) {
        const sqU = staticMode
          ? 0.52
          : (syncedMode
            ? clamp((absAudioSec - stages.flashSec) / Math.max(0.35, tl.mainEnd - stages.flashSec), 0, 1)
            : clamp((u - 0.8582) / 0.1418, 0, 1));
        const pSq = staticMode
          ? { sx: W * 0.54, sy: H * 0.785, sc: U * 3.8, fade: 1 }
          : projectPoint(50.08, 929.58, -85.25, cam, W, H, U);
        if (pSq) {
          const rotDeg = lerp(-65.853668, 0, CB_SQ_ROT(sqU));
          const side = Math.max(8, 200 * 0.035 * pSq.sc);
          ctx.save();
          ctx.translate(pSq.sx, pSq.sy);
          ctx.rotate(rotDeg * DEG + cam.rotRad);
          ctx.strokeStyle = hexToRgba(activeAccent, 0.94 * pSq.fade);
          ctx.lineWidth = Math.max(2, side * 0.13);
          ctx.lineJoin = 'miter';
          ctx.beginPath();
          ctx.rect(-side * 0.5, -side * 0.5, side, side);
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  // 12. Procedural golden light-leak & white flash overlay (transisi 1.MP4 replacement)
  if (!staticMode && showFlash && (flashWhite > 0.005 || warmMix > 0.05)) {
    if (flashWhite > 0.005) {
      ctx.save();
      ctx.fillStyle = `rgba(255, 254, 248, ${clamp(flashWhite, 0, 0.50).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (warmMix > 0.05) {
      ctx.save();
      const rg = ctx.createRadialGradient(W * 0.52, H * 0.44, W * 0.06, W * 0.5, H * 0.5, Math.max(W, H) * 0.68);
      rg.addColorStop(0, `rgba(248, 232, 168, ${(warmMix * 0.18).toFixed(3)})`);
      rg.addColorStop(0.55, `rgba(220, 202, 126, ${(warmMix * 0.07).toFixed(3)})`);
      rg.addColorStop(1, 'rgba(220, 202, 126, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }
}

// Minimalist NeyhraMusic watermark drawn strictly at the end of the video (zero mid-video clutter)
function drawEndWatermark(ctx, { W, H, U, brandIcon, accentHex, alpha, risePx = 0, align = 'center' }) {
  const a = clamp(alpha, 0, 1);
  if (a <= 0.008) return;
  const label = 'NeyhraMusic';
  const fontSz = Math.max(12, Math.round(18 * U));
  const hasIcon = Boolean(brandIcon && brandIcon.width > 0 && brandIcon.height > 0);
  const iconSz = hasIcon ? Math.round(21 * U) : Math.round(10 * U);
  const gap = Math.round(8 * U);
  const tracking = 0.45 * U;

  ctx.save();
  ctx.font = `700 ${fontSz}px ${FONT_DISPLAY}`;
  const textW = measureTracked(ctx, label, tracking);
  const totalW = iconSz + gap + textW;
  const cy = (align === 'right' ? H * 0.945 : H * 0.905) + risePx;
  const startX = align === 'right' ? (W * 0.945 - totalW) : (W * 0.5 - totalW * 0.5);

  ctx.globalAlpha = a;
  if (hasIcon) {
    ctx.save();
    roundRectPath(ctx, startX, cy - iconSz * 0.5, iconSz, iconSz, Math.round(5 * U));
    ctx.clip();
    ctx.drawImage(brandIcon, startX, cy - iconSz * 0.5, iconSz, iconSz);
    ctx.restore();
  } else {
    ctx.fillStyle = hexToRgba(accentHex || '#6db673', 0.92);
    ctx.beginPath();
    ctx.arc(startX + iconSz * 0.5, cy, iconSz * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(14, 16, 20, 0.72)';
  drawTrackedText(ctx, label, startX + iconSz + gap, cy + 0.5, tracking, { align: 'left' });
  ctx.restore();
}

export function renderStatic(ctx, env) {
  const { W, H, isSq, coverImg, track, lines = [], options = {}, isMobile = false } = env;
  const meta = getTrackMeta(track);
  const norm = normalizeLines(lines, meta.title);
  const tl = resolveMographTimeline(0, 16, { intro: true, outro: true });
  const timings = buildLineTimings(norm, 0, 16, false);
  const stages = resolveMographStages(norm, timings, meta, tl);
  const palette = resolvePalette(options.accent || 'sage', coverImg);
  const glyphs = buildBgGlyphs(meta);
  const showBgType = options.bgType !== false;
  const spriteCache = createSpriteCache({ isMobile });

  drawStudioBackdrop(ctx, W, H);
  drawWorld3D(ctx, {
    W, H, isSq, coverImg, meta,
    u: 0.72, mainDur: tl.mainDur, bass: 0,
    palette, glyphs, stages,
    showBgType, showFlash: false,
    spriteCache, staticMode: true
  });
  spriteCache.dispose();
}

export function createSession(env) {
  const {
    W, H, isSq, coverImg, brandIcon = null, track,
    items = [], clipStart = 0, clipDur = 12,
    hasTiming = false, isMobile = false,
    lyricOffsetSec = 0,
    options = {}
  } = env;

  const meta = getTrackMeta(track);
  const showIntro = options.intro !== false;
  const showOutro = options.outro !== false;
  const showBgType = options.bgType !== false;
  const showFlash = options.flash !== false;
  const motionMode = options.motion || 'auto';

  const norm = normalizeLines(items, meta.title);
  const rawLastEnd = getRawItemEndSec(norm[norm.length - 1]);
  const timings = buildLineTimings(norm, clipStart, clipDur, hasTiming);
  const firstLyricSec = timings[0]?.startSec;
  const lastLyricSec = Number.isFinite(rawLastEnd) ? rawLastEnd : timings[timings.length - 1]?.endSec;
  const tl = resolveMographTimeline(clipStart, clipDur, {
    intro: showIntro,
    outro: showOutro,
    hasTiming,
    firstLyricSec,
    lastLyricSec,
    lyricOffsetSec
  });
  const stages = resolveMographStages(norm, timings, meta, tl);
  const motionPlan = buildMographMotionPlan(meta, stages.n, motionMode);
  const timeMap = buildMographTimeMap(stages, tl, hasTiming);
  const palette = resolvePalette(options.accent || 'sage', coverImg);
  const glyphs = buildBgGlyphs(meta);
  const spriteCache = createSpriteCache({ isMobile });
  const U = isSq ? Math.min(W / REF_W, H / REF_H) * 1.08 : W / REF_W;

  return {
    draw(ctx, frame) {
      const elapsedSec = Number.isFinite(frame?.elapsedSec) ? frame.elapsedSec : 0;
      const absAudioSec = Number.isFinite(frame?.absAudioSec) ? frame.absAudioSec : (clipStart + elapsedSec);
      const bass = Number.isFinite(frame?.bass) ? clamp(frame.bass, 0, 1) : 0;

      drawStudioBackdrop(ctx, W, H);

      // Phase 1: Pre-intro micro-credit with gentle fade & continuous drift
      if (showIntro && absAudioSec < tl.preEnd) {
        const credit = meta.artist || meta.title;
        const preDur = Math.max(0.25, tl.preEnd - tl.t0);
        const preEl = Math.max(0, absAudioSec - tl.t0);
        const preU = clamp(preEl / preDur, 0, 1);
        const fadeIn = CB_FLOW_OUT(clamp(preEl / Math.min(0.26, preDur * 0.35), 0, 1));
        const fadeOut = 1 - smooth01(1 - (tl.preEnd - absAudioSec) / Math.min(0.24, preDur * 0.30));
        const rise = (1 - fadeIn) * 8 * U;
        const sc = lerp(0.96, 1.04, preU);
        ctx.save();
        ctx.translate(W * 0.5, H * 0.5 + rise);
        ctx.scale(sc, sc);
        ctx.font = `500 ${Math.max(12, Math.round(18 * U))}px ${FONT_BODY}`;
        ctx.fillStyle = `rgba(20, 22, 24, ${(0.90 * fadeIn * fadeOut).toFixed(3)})`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(credit, 0, 0);
        ctx.restore();
        return;
      }

      const hasIntroLead = showIntro && (tl.introEnd - tl.introStart >= 0.25);

      // Phase 2: 3 flowing intro cover variations (all converging seamlessly to Phase 3 handoff pose)
      if (hasIntroLead && absAudioSec >= tl.introStart && absAudioSec < tl.introEnd) {
        const iu = clamp((absAudioSec - tl.introStart) / Math.max(0.2, tl.introEnd - tl.introStart), 0, 1);
        const introIn = smooth01(iu / 0.14);
        const iStyle = motionPlan.introStyle;
        let sc;
        let rotDeg;
        let offY = 0;
        let stripeRev = 1;
        if (iStyle === 1) {
          // Swing Rise: glides up from below with pendulum arc + brisk diagonal stripe reveal
          const riseP = CB_FLOW_OUT(clamp(iu / 0.62, 0, 1));
          sc = lerp(0.28, 0.44, riseP) + lerp(0, 0.21, CB_INTRO_SWELL(clamp((iu - 0.56) / 0.44, 0, 1)));
          rotDeg = lerp(-10.5, 3.6, smooth01(iu / 0.55)) + lerp(0, -8.4, CB_INTRO_SWELL(clamp((iu - 0.55) / 0.45, 0, 1)));
          offY = (1 - riseP) * 95 * U;
          stripeRev = CB_STRIPE_IN(clamp(iu / 0.36, 0, 1));
        } else if (iStyle === 2) {
          // Crisp Frame Expand: steady rise framed by an expanding/converging thin accent square outline
          sc = lerp(0.20, 0.38, CB_FLOW_IN(clamp(iu / 0.55, 0, 1))) + lerp(0, 0.27, CB_INTRO_SWELL(clamp((iu - 0.50) / 0.50, 0, 1)));
          rotDeg = lerp(5.4, -1.2, smooth01(iu / 0.55)) + lerp(0, -3.6, CB_INTRO_SWELL(clamp((iu - 0.55) / 0.45, 0, 1)));
        } else {
          // Dip & Swell (default)
          const scDip = lerp(0.84, 0.24, CB_INTRO_DIP(clamp(iu / 0.48, 0, 1)));
          const scMidDrift = -Math.sin(clamp(iu, 0, 1) * Math.PI) * 0.03;
          const scSwell = iu > 0.42 ? lerp(0, 0.41, CB_INTRO_SWELL(clamp((iu - 0.42) / 0.58, 0, 1))) : 0;
          sc = Math.max(0.18, scDip + scMidDrift + scSwell);
          rotDeg = lerp(-6.2, 2.2, smooth01(iu / 0.52)) + lerp(0, -7.0, CB_INTRO_SWELL(clamp((iu - 0.52) / 0.48, 0, 1)));
        }
        sc *= (1 + bass * 0.025);
        const blinkFreq = evalKf(KF_INTRO_BLINK, iu);
        const blinkA = amBlinkAlpha(absAudioSec - tl.introStart, blinkFreq, 0.78);
        const side = Math.max(24, 920 * sc * U);
        const borderP = smooth01((iu - 0.76) / 0.24);
        ctx.save();
        ctx.translate(W * 0.5 + lerp(2, -2.6, borderP) * U, H * 0.5 + lerp(8, -33, borderP) * U + offY * (1 - borderP));
        ctx.rotate(rotDeg * DEG);
        ctx.globalAlpha = introIn * blinkA;
        if (iStyle === 2) {
          const ringSide = side * lerp(1.65, 1.18, CB_FLOW_IN(iu));
          ctx.strokeStyle = hexToRgba(palette.main, 0.55 * (1 - borderP * 0.6));
          ctx.lineWidth = Math.max(1.2, 2.2 * U);
          roundRectPath(ctx, -ringSide * 0.5, -ringSide * 0.5, ringSide, ringSide, ringSide * 0.08);
          ctx.stroke();
        }
        if (borderP > 0.01) {
          const pad = side * 0.09 * borderP;
          ctx.fillStyle = hexToRgba(palette.main, 0.48 * borderP);
          roundRectPath(ctx, -(side * 0.5 + pad), -(side * 0.5 + pad), side + pad * 2, side + pad * 2, (side + pad * 2) * 0.085);
          ctx.fill();
        }
        drawWithDiagonalStripes(ctx, 0, 0, side * 1.15, side * 1.15, Math.max(0.08, stripeRev), 14, 45, () => {
          drawCoverSquare(ctx, coverImg, side, side * lerp(0.03, 0.07, borderP), '#e6ede6', palette.main, glyphs.monogram);
        });
        ctx.restore();
        return;
      }

      const hasOutroRoom = showOutro && (tl.outroEnd - tl.outroStart >= 0.45);

      // Phase 3: Main 3D perspective kinetic mograph world with seamless outro dissolve
      if (absAudioSec < tl.mainEnd || !hasOutroRoom) {
        const u = evalMographU(timeMap, absAudioSec);
        drawWorld3D(ctx, {
          W, H, isSq, coverImg, meta,
          u, mainDur: tl.mainDur, bass,
          absAudioSec, hasTiming, tl,
          palette, glyphs, stages,
          showBgType, showFlash, hasIntroLead,
          motionPlan,
          spriteCache, staticMode: false
        });
        if (hasOutroRoom) {
          const remOutro = tl.mainEnd - absAudioSec;
          if (remOutro >= 0 && remOutro < 0.26) {
            ctx.save();
            ctx.globalAlpha = smooth01(1 - remOutro / 0.26);
            drawStudioBackdrop(ctx, W, H);
            ctx.restore();
          }
        }
        // If outro is disabled or tail is too short, reveal NeyhraMusic watermark only on the final 1.25s
        if (!hasOutroRoom) {
          const wmWin = Math.min(1.25, tl.mainDur * 0.35);
          const wmStart = Math.max(tl.mainStart + tl.mainDur * 0.65, tl.outroEnd - wmWin);
          if (absAudioSec >= wmStart) {
            const k = CB_TXT_XFORM(clamp((absAudioSec - wmStart) / Math.min(0.36, wmWin * 0.45), 0, 1));
            drawEndWatermark(ctx, { W, H, U, brandIcon, accentHex: palette.main, alpha: k * 0.88, risePx: (1 - k) * 8 * U, align: 'right' });
          }
        }
        return;
      }

      // Phase 4: Clean studio outro micro-title + NeyhraMusic watermark (13.38..16.23s)
      const outroDur = Math.max(0.45, tl.outroEnd - tl.mainEnd);
      const outroEl = Math.max(0, absAudioSec - tl.mainEnd);
      const outroU = clamp(outroEl / outroDur, 0, 1);
      const titleIn = CB_TXT_XFORM(clamp(outroEl / Math.min(0.28, outroDur * 0.35), 0, 1));
      const outroSc = lerp(0.975, 1.028, outroU);
      const outroText = meta.artist
        ? `${meta.title.toLowerCase()} — ${meta.artist.toLowerCase()}`
        : meta.title.toLowerCase();
      ctx.save();
      ctx.translate(W * 0.5 + 4 * U, H * 0.49 + 10 * U * (1 - titleIn));
      ctx.scale(outroSc, outroSc);
      ctx.font = `500 ${Math.max(11, Math.round(AM_BASE_FONT * 0.396484 * U))}px ${FONT_BODY}`;
      ctx.fillStyle = `rgba(12, 13, 16, ${titleIn.toFixed(3)})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(outroText, 0, 0);
      if (motionPlan.outroStyle === 1) {
        const lw = 86 * U * titleIn;
        ctx.fillStyle = hexToRgba(palette.main, 0.72 * titleIn);
        ctx.fillRect(-lw * 0.5, 22 * U, lw, Math.max(1.2, 2 * U));
      } else if (motionPlan.outroStyle === 2) {
        ctx.fillStyle = hexToRgba(palette.main, 0.85 * titleIn);
        ctx.beginPath();
        ctx.arc(0, -22 * U, Math.max(2, 3.2 * U) * titleIn, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      const wmIn = CB_TXT_XFORM(clamp((outroEl - 0.06) / Math.min(0.32, outroDur * 0.4), 0, 1));
      drawEndWatermark(ctx, {
        W, H, U, brandIcon,
        accentHex: palette.main,
        alpha: wmIn,
        risePx: (1 - wmIn) * 8 * U
      });
    },
    dispose() {
      spriteCache.dispose();
    }
  };
}

export default {
  id: 'mograph',
  name: 'Mograph',
  wordSyncedOnly: false,
  isMograph: true,
  verifiedOnly: false,
  renderStatic,
  createSession
};
