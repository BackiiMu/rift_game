// He doubles over, bone breaks out of his back, a black hand climbs out after it, and what it conjures is a black hole.
// Everything is a function of t, so a game can also ask pullAt() where a caught enemy should be.
import { Painter, backdrop, fit, hex, mix, rand, noise2, clamp, lerp, smooth, ease, luma, blend, TAU, WHITE, READY, STAND, posed, skeleton, poseAt } from "../../core/index.js";

let W = 320, H = 180, OX = 74, OY = 150, L = -OX, R = W - OX, T = -OY, B = H - OY;
export const meta = {
  name: "Abyss hand",
  desc: "Bone bursts from his bent back in a spray of blood; a black hand climbs out, spreads its claws and opens a giant black hole that drags every enemy into its centre.",
  tags: ["black hole", "gravity", "pull", "dark", "hand", "bone", "blood", "summon", "crowd control", "ultimate", "screen", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 8.6, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#12061f", "#3a1466", "#7a2ad0", "#c46aff", "#f0c4ff", "#ffffff"], blood: ["#2e0510", "#6e0a1a", "#ae1526", "#e2414a"], seed: 5, body: true, enemies: true, scene: true, zoom: true },
};

// the beats, in seconds
export const HUNCH = 0.45, BREAK = 1.5, REACH = 1.95, WIDE = 3.05, OPEN = 3.55, CLENCH = 6.1, SNAP = 6.38, REST = 7.0, D = meta.duration;
export const HOLE = { x: 146, y: -76, r: 45 };
const FADE = (t) => 1 - smooth(D - 0.75, D - 0.1, t);

// ---- bodies
const EASY = { ...STAND, crouch: 1, ffx: 3, fbx: -4 };
const HURT = { ...READY, crouch: 6, lean: 9, hy: 2, fx: 7, fy: -15, bx: 8, by: -14, ffx: 6, fbx: -6 };
const BENT = { ...HURT, crouch: 9, lean: 13, hy: 3, fx: 9, fy: -11, bx: 11, by: -10, ffx: 8, fbx: -8 };
const JOLT = { ...BENT, crouch: 6, lean: 8, hy: -2, fx: 1, fy: -13, bx: 15, by: -17, ffx: 9, fbx: -9 };
const HANG = { ...BENT, crouch: 8, lean: 11, hy: 1, fx: 8, fy: -9, bx: 13, by: -9, ffx: 9, fbx: -9 };
const WILL = { ...HANG, crouch: 7, lean: 10, hy: -1, fx: 5, fy: -10, bx: 15, by: -14 };
export const poses = [[0, EASY], [HUNCH, EASY], [HUNCH + 0.3, HURT, "out"], [BREAK - 0.15, BENT], [BREAK, JOLT, "snap"], [BREAK + 0.4, HANG], [WIDE - 0.1, HANG], [OPEN, WILL, "out"], [CLENCH, WILL], [SNAP, HANG, "out"], [REST, HANG], [REST + 0.6, HURT], [D, HURT]];
const LEFT = { ...READY, weapon: "dagger", sa: -0.8, crouch: 4 }, SHOCK = { ...READY, crouch: 6, lean: -5, fx: 8, fy: -30, bx: 12, by: -27, ffx: 10, fbx: -9 };
const FLAIL = [{ ...STAND, lean: 4, fx: -10, fy: -34, bx: 12, by: -32, ffx: 9, ffy: -9, fbx: -8, fby: -7 }, { ...STAND, lean: -3, fx: -12, fy: -24, bx: 14, by: -37, ffx: 3, ffy: -11, fbx: -10, fby: -4 }];
const SKIN = ["#0c1516", "#22403c", "#45705c", "#86ad80", "#dcefb4"].map(hex);

// a posed body, turned by ang about its middle and scaled, facing left if flip
const GRID = new Map();
function body(p, q, x, y, { ang = 0, k = 1, flip = false, a = 1, paint = (c) => c } = {}) {
  const r = posed(q);
  let g = GRID.get(r);
  if (!g) {
    g = { w: r.x1 - r.x0 + 1, h: r.y1 - r.y0 + 1 };
    g.px = new Uint32Array(g.w * g.h);
    for (let i = 0; i < r.n; i++) g.px[(r.ys[i] - r.y0) * g.w + r.xs[i] - r.x0] = r.color[i];
    GRID.set(r, g);
  }
  const c = Math.cos(ang), s = Math.sin(ang), e = 40 * k, my = y - 19;
  p.shade(x - e, my - e, x + e, my + e, (X, Y, out) => {
    const dx = (X - x) / k, dy = (Y - my) / k, u = (dx * c + dy * s) * (flip ? -1 : 1), v = -dx * s + dy * c - 19;
    const i = Math.floor(u) - r.x0, j = Math.floor(v) - r.y0;
    if (i < 0 || j < 0 || i >= g.w || j >= g.h || !g.px[j * g.w + i]) return;
    out.c = paint(g.px[j * g.w + i]);
    out.a = a;
  });
}

// ---- where the hole has an enemy that started at x0 (feet) at time t: { x, y, ang, k, held }
export function pullAt(t, x0, i = 0) {
  const hy = HOLE.y + 19, dx = x0 - HOLE.x, r0 = Math.hypot(dx, hy), th0 = Math.atan2(-hy, dx), t0 = OPEN + 0.35 + Math.abs(dx) * 0.0035, dur = 1.05 + rand(3, i) * 0.35;
  if (t < t0) {
    const s = smooth(OPEN + 0.1, t0, t); // boots scraping towards it
    return { x: x0 - Math.sign(dx) * 5 * s, y: 0, ang: 0, k: 1, held: 0, s };
  }
  if (t < SNAP) {
    const u = clamp((t - t0) / dur), e = u * u, rEnd = 15 + (i % 3) * 8, sq = smooth(CLENCH, SNAP, t);
    const x1 = x0 - Math.sign(dx) * 5, rs = Math.hypot(x1 - HOLE.x, hy), ths = Math.atan2(-hy, x1 - HOLE.x);
    const r = lerp(rs, rEnd, e) * (1 - 0.8 * sq), th = ths + 1.5 * e + 2.3 * Math.max(0, t - t0 - dur * 0.6) + 3 * sq * sq;
    return { x: HOLE.x + Math.cos(th) * r, y: hy + Math.sin(th) * r * lerp(1, 0.75, e), ang: 5 * e + 2.1 * Math.max(0, t - t0 - dur * 0.6), k: lerp(1, 0.84, e) * (1 - 0.35 * sq), held: e, s: 1, th: th0, r0 };
  }
  // let go: down in a heap
  const u = t - SNAP, tx = HOLE.x + ((i % 6) - 2.5) * 9, fall = 0.42 + (i % 3) * 0.05, f = clamp(u / fall), up = u > fall ? Math.max(0, Math.sin(Math.min(1, (u - fall) / 0.2) * Math.PI)) * 4 : 0;
  return { x: lerp(HOLE.x, tx, f), y: lerp(hy, 9 - (i % 2) * 8, f * f) - up, ang: lerp(9, (i % 2 ? Math.PI / 2 : -Math.PI / 2) + (rand(4, i) - 0.5) * 0.9, f), k: lerp(0.45, 1, f), held: 0, s: 0, down: f >= 1 };
}
const FOES = [66, 92, 116, 172, 200, 228];

// The window it is drawn through: its own 320x180 picture, or, in a game, o.view = [w, h, x, y]: the size of the screen and
// where his feet are on it (measured from his back edge, whichever way he faces).
function look(v) { [W, H, OX, OY] = v ?? [...meta.size, ...meta.origin]; L = -OX; R = W - OX; T = -OY; B = H - OY; }

// ---- clipped to the screen
class Clip extends Painter {
  ok(x, y) { if (this.loose) return true; const lx = x - this.tx + OX, ly = y - this.ty + OY; return lx >= 0 && ly >= 0 && lx < W && ly < H; }
  put(x, y, c, a) { if (this.ok(x, y)) super.put(x, y, c, a); }
  add(x, y, c, k) { if (this.ok(x, y)) super.add(x, y, c, k); }
  blendPx(x, y, c, a) { if (this.ok(x, y)) super.blendPx(x, y, c, a); }
}
const clip = (p, loose) => {
  const q = new Clip(p.frame); q.loose = loose;
  q.tx = p.tx; q.ty = p.ty; q.fx = p.fx; q.cs = p.cs; q.sn = p.sn; q.fade = p.fade; q.lightK = p.lightK;
  return q;
};

// ---- the camera: a close-up at twice the size until the cast, and a shake
const ZX = -72, ZY = -76;
function camera(p, zoom, dx, dy) {
  const f = p.frame, x0 = Math.round(p.tx) - OX - p.ox, y0 = Math.round(p.ty) - OY - p.oy;
  if (!zoom && !dx && !dy) return;
  for (const buf of [f.color, f.light]) {
    const src = buf.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x0 + x, Y = y0 + y;
      if (X < 0 || Y < 0 || X >= f.w || Y >= f.h) continue;
      const vx = clamp(x - dx, 0, W - 1), vy = clamp(y - dy, 0, H - 1);
      const sx = x0 + (zoom ? OX + ZX + (vx >> 1) : vx), sy = y0 + (zoom ? OY + ZY + (vy >> 1) : vy);
      buf[Y * f.w + X] = src[clamp(sy, 0, f.h - 1) * f.w + clamp(sx, 0, f.w - 1)];
    }
  }
}
const jolt = (t, at, life, amp) => (t < at || t > at + life ? 0 : amp * (1 - (t - at) / life));

/** How hard the picture shakes at t, in pixels. */
export const shakeAt = (t) => jolt(t, BREAK, 0.35, 5) + jolt(t, REACH, 0.25, 3) + jolt(t, OPEN, 0.4, 4) + (t >= OPEN && t < CLENCH ? 0.7 : 0) + jolt(t, SNAP, 0.5, 6);

// ---- a shape gathered as a mask, so black things get a lit rim
const MASK = new Uint8Array(560 * 420);
let box = [W, H, 0, 0];
const wipe = () => { MASK.fill(0); box = [W, H, 0, 0]; };
function cap(x0, y0, x1, y1, r0, r1, v = 1) {
  const m = Math.max(r0, r1) + 1, ax = Math.max(0, Math.floor(Math.min(x0, x1) - m - L)), bx = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + m - L));
  const ay = Math.max(0, Math.floor(Math.min(y0, y1) - m - T)), by = Math.min(H - 1, Math.ceil(Math.max(y0, y1) + m - T)), dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6;
  box = [Math.min(box[0], ax), Math.min(box[1], ay), Math.max(box[2], bx), Math.max(box[3], by)];
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
    const px = x + 0.5 + L - x0, py = y + 0.5 + T - y0, u = clamp((px * dx + py * dy) / l2), r = lerp(r0, r1, u);
    if ((px - dx * u) ** 2 + (py - dy * u) ** 2 <= r * r) MASK[y * W + x] = v;
  }
}
const on = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : MASK[y * W + x]);

// ---- the hand: [t, wrist x, y, way it points, size, curl of the fingers, how far the arm has grown]
const ARM = [
  [REACH, -7, -30, -2.0, 0.55, 1.5, 0], [REACH + 0.3, -17, -44, -1.9, 0.7, 1.5, 0.75], [REACH + 0.55, -17, -43, -1.6, 0.78, 1.35, 1], [REACH + 0.75, -16, -45, -1.5, 0.84, 0.22, 1],
  [WIDE, -15, -46, -1.45, 0.86, 0.34, 1], [WIDE + 0.12, -22, -76, -1.9, 1.35, 0.5, 1], [OPEN - 0.12, 4, -88, -0.12, 1.75, 0.3, 1], [CLENCH - 0.15, 7, -90, -0.06, 1.8, 0.42, 1],
  [CLENCH + 0.12, 0, -92, -0.12, 1.6, 1.65, 1], [REST - 0.1, -4, -86, -0.3, 1.5, 1.6, 1], [REST + 0.35, -14, -52, -1.5, 0.9, 1.6, 1], [REST + 0.65, -7, -30, -2, 0.5, 1.6, 0],
];
function handAt(t) {
  if (t <= ARM[0][0]) return ARM[0];
  for (let i = 1; i < ARM.length; i++) if (t < ARM[i][0]) {
    const a = ARM[i - 1], b = ARM[i], u = smooth(a[0], b[0], t);
    return a.map((v, k) => lerp(v, b[k], u));
  }
  return ARM[ARM.length - 1];
}
const bez = (a, b, c, d, u) => { const v = 1 - u; return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d; };

function arm(p, t, ax, ay, C, S, fade) {
  if (t < REACH || t > REST + 0.65) return null;
  const [, wx, wy, dir, z, curl, grow] = handAt(t), c = Math.cos(dir), s = Math.sin(dir), sway = Math.sin(t * 5) * 1.2;
  // out of the back, over, and into the wrist from behind the palm
  const P = (u) => [bez(ax, ax - 17 * z, wx - c * 22 * z - 4, wx, u) + sway * u * (1 - u) * 3, bez(ay, ay - 20 * z, wy - s * 22 * z + 8 * (1 - Math.abs(s)), wy, u)];
  // smoke pours off it
  for (let i = 0; i < 46; i++) {
    const r = (k) => rand(S, 8, i, k), c1 = (t * (0.7 + r(1) * 0.6) + r(2)) % 1, [x, y] = P(r(3));
    p.disc(x + (r(4) - 0.5) * 12 * z - 9 * c1, y - c1 * (10 + r(5) * 12) * z, (2 + 5 * Math.sin(Math.PI * c1)) * z, i % 3 ? C[0] : C[1], 0.34 * (1 - c1) * grow * fade);
  }
  // lit from behind, so that black reads as black
  const lit = mix(C[1], C[2], 0.45);
  for (let i = 0; i <= 12; i++) { const [x, y] = P(i / 12); p.disc(x, y, 13 * z, lit, (d) => 0.13 * (1 - d) * grow * fade); }
  for (const [m, a] of [[30, 0.6], [20, 0.55]]) p.disc(wx + c * 13 * z, wy + s * 13 * z, m * z, lit, (d) => a * (1 - d * d) * grow * fade);
  p.glow(wx + c * 9 * z, wy + s * 9 * z, 52 * z, C[2], 0.34 * grow * fade);
  wipe();
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = P(i / n), b = P((i + 1) / n), bulge = (u) => (5.6 - 3 * u + 2.2 * Math.exp(-((u - 0.62) ** 2) * 40)) * z + 0.5 * Math.sin(i * 1.9);
    cap(...a, ...b, bulge(i / n), bulge((i + 1) / n), 1);
  }
  // the palm, four fingers and a thumb, jointed, ending in claws
  const at = (f, k) => [wx + c * f * z - s * k * z, wy + s * f * z + c * k * z];
  cap(...at(0, 0), ...at(8, 0), 3.6 * z, 5.4 * z, 2);
  const finger = (f, k, a0, len, side, i) => {
    let [x, y] = at(f, k), a = dir + a0 * (1 - 0.6 * clamp(curl)) + 0.05 * Math.sin(t * 7 + i * 1.7), l = len * z, w = 2.5 * z;
    for (let j = 0; j < 3; j++) {
      const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l, w1 = j === 2 ? 0.25 : w * 0.8;
      cap(x, y, x1, y1, w, w1, 3 + i);
      cap(x1, y1, x1, y1, j === 2 ? 0.2 : w * 0.98, j === 2 ? 0.2 : w * 0.98, 3 + i); // the knuckle
      x = x1; y = y1; w = w1; l *= 0.86; a += side * (curl * 1.15 + 0.1);
    }
  };
  [-4.4, -1.6, 1.4, 4.2].forEach((k, i) => finger(11.5 - Math.abs(k) * 0.3, k, k * 0.2 - 0.12, [7.6, 9, 8.6, 7][i], 1, i));
  finger(3, 4.6, 1.15, 7, -0.7, 4);
  const inkA = hex("#050208"), inkB = hex("#1b0e2b"), rim = C[3], rimD = C[1];
  for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) {
    const v = on(x, y);
    if (!v) continue;
    const lx = p.cellX(x + L, y + T) - p.ox, ly = p.cellY(x + L, y + T) - p.oy;
    if (lx >= 0 && ly >= 0 && lx < p.w && ly < p.h) p.L[ly * p.w + lx] = 0; // no glow lands on it
    const up = !on(x, y - 1) || (v < 3 && !on(x + 1, y)), lo = v < 3 && (!on(x - 1, y) || !on(x, y + 1)), seam = on(x, y - 1) && on(x, y - 1) !== v && v > 2, X = x + L, Y = y + T;
    p.dot(X, Y, up ? rim : lo ? rimD : seam ? C[1] : noise2(x * 0.3, y * 0.18 - t * 2, S) > 0.62 ? inkB : inkA, fade);
    if (up) p.light(X, Y, C[2], 0.35 * fade);
  }
  return { x: wx + c * 17 * z, y: wy + s * 17 * z, z, dir };
}

// ---- bone and blood
const BONE = ["#5c4a44", "#a8957f", "#e6dcc4", "#fffaf0"].map(hex), DARKB = hex("#1a0c10");
function spikes(p, t, J, BL, S, fade) {
  const back = smooth(REST + 0.5, REST + 0.8, t);
  if (t < BREAK || back >= 1) return;
  const [px, py] = J.pelvis, [nx, ny] = J.neck, dx = nx - px, dy = ny - py, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, ox = uy, oy = -ux; // out of the back
  for (let i = 0; i < 5; i++) {
    const u = ease.outBack(clamp((t - BREAK - i * 0.035) / 0.09)) * (1 - back), f = 0.1 + i * 0.2, x0 = px + dx * f + ox * 3, y0 = py + dy * f + oy * 3;
    const len = [13, 20, 25, 22, 14][i] * u, lean = (i - 1.7) * 0.36 + 0.03 * Math.sin(t * 9 + i), c = Math.cos(lean), s = Math.sin(lean), vx = ox * c - oy * s, vy = ox * s + oy * c;
    if (len < 1) continue;
    for (const pass of [0, 1]) for (let d = 0; d <= len; d += 0.4) {
      const k = d / len, bend = 0.3 * len * k * k, w = 1.7 * (1 - k * k) + 0.15 + (Math.abs(k - 0.45) < 0.07 ? 0.5 : 0), X = x0 + vx * d + ux * bend, Y = y0 + vy * d + uy * bend;
      for (let e = -w - (pass ? 0 : 1); e <= w + (pass ? 0 : 1); e += 0.5) {
        const xx = X - vy * e, yy = Y + vx * e;
        p.dot(xx, yy, !pass ? DARKB : k < 0.22 ? BL[1 + (i & 1)] : k < 0.36 && (i + Math.floor(d)) % 2 ? BL[2] : BONE[e < -w * 0.3 ? 1 : e < w * 0.35 ? 2 : 3], fade);
      }
    }
  }
}
function blood(p, t, J, BL, S, fade) {
  const x0 = J.chest[0] - 3, y0 = J.chest[1] - 2, G = 430;
  // one great spray, then spurts, and a second when the hand comes through
  for (let i = 0; i < 230; i++) {
    const r = (k) => rand(S, 21, i, k), wave = i < 120 ? 0 : i < 175 ? 1 : 2, t0 = [BREAK, BREAK + 0.12 + r(1) * 0.7, REACH + r(1) * 0.12][wave] + r(2) * 0.06, u = t - t0;
    if (u < 0) continue;
    const an = -Math.PI / 2 - 0.55 + (r(3) - 0.5) * 2.1, v = (wave === 1 ? 50 : 70) + r(4) * r(4) * (wave === 1 ? 90 : 190), vx = Math.cos(an) * v, vy = Math.sin(an) * v, sx = x0 + (r(5) - 0.5) * 10, sy = y0 + (r(6) - 0.5) * 8, fy = r(7) * 8;
    const tl = (-vy + Math.sqrt(vy * vy + 2 * G * (fy - sy))) / G;
    if (u < tl) {
      const x = sx + vx * u, y = sy + vy * u + (G * u * u) / 2, k = 0.022, big = r(8) > 0.7;
      p.line(x - vx * k, y - (vy + G * u) * k, x, y, (q) => (q > 0.6 ? BL[3] : BL[2]), fade);
      if (big) { p.px(x + 1, y, BL[2]); p.px(x, y + 1, BL[1]); p.px(x + 1, y + 1, BL[1]); }
    } else {
      const x = sx + vx * tl, w = 1 + r(9) * 2, wet = u - tl < 0.12, a = fade * (1 - smooth(4.2, 5.6, u));
      for (let q = -w; q <= w; q++) p.dot(x + q, fy, wet ? BL[2] : BL[1], a);
      if (r(8) > 0.5) p.dot(x + 1, fy + 1, BL[0], a);
      if (wet) { p.px(x - 2 - u, fy - 2, BL[3]); p.px(x + 2, fy - 1, BL[2]); }
    }
  }
  // what runs down off him while he hangs there
  if (t > BREAK + 0.3 && t < REST) for (let i = 0; i < 5; i++) {
    const c = (t * 1.3 + i * 0.37) % 1, x = J.chest[0] - 6 + i * 2.4;
    p.line(x, y0 + 4 + c * c * 24 - 2, x, Math.min(1, y0 + 4 + c * c * 24), BL[2], fade);
  }
}

// ---- the hole
const size = (t) => {
  if (t < OPEN || t > SNAP) return 0;
  const u = t - OPEN, s = 0.12 * ease.outCubic(clamp(u / 0.1)) + 0.88 * ease.outBack(clamp((u - 0.14) / 0.5));
  return t < CLENCH ? s * (1 + 0.025 * Math.sin(t * 9)) : (1 + 0.16 * Math.sin(Math.PI * clamp((t - CLENCH) / 0.12))) * (1 - ease.inCubic(clamp((t - CLENCH - 0.06) / (SNAP - CLENCH - 0.06))));
};
const TILT = -0.22, tc = Math.cos(TILT), ts = Math.sin(TILT);
function disk(p, t, C, k, near) {
  const r0 = HOLE.r * k, E = r0 * 2.75;
  if (r0 < 1) return;
  p.shade(HOLE.x - E, HOLE.y - E * 0.8, HOLE.x + E, HOLE.y + E * 0.8, (x, y, out) => {
    const dx = x - HOLE.x, dy = y - HOLE.y, X = dx * tc + dy * ts, Y = -dx * ts + dy * tc, r = Math.hypot(X, Y) / r0;
    if (!near) {
      // light bent up over and under the shadow, then the shadow itself
      if (r < 1) { out.c = hex("#020104"); return; }
      const an = Math.atan2(Y, X), n = noise2(Math.cos(an) * 3 + r * 5, Math.sin(an) * 3 + t * 1.6, 9), h = 1.36 + 0.16 * n + 0.1 * Math.max(0, -Math.sin(an));
      if (r < 1.07) { out.c = C[5]; out.l = C[4]; out.k = 0.5; return; }
      if (r < h) { const q = (r - 1.07) / (h - 1.07); out.c = blend(C, clamp(0.88 - q * 0.75 + (n - 0.5) * 0.35)); out.a = 1.25 - q; out.l = C[3]; out.k = 0.35 * (1 - q); return; }
    }
    // the disk, seen nearly edge on: the far side goes behind, the near side across the front
    if (near !== Y > 0) return;
    const yy = Y / 0.2, d = Math.hypot(X, yy) / r0;
    if (d < 1.12 || d > 2.7) return;
    const q = (d - 1.12) / 1.58, an = Math.atan2(yy, X), n = noise2(d * 7 - t * 1.5, 0, 3) * 0.55 + noise2(Math.cos(an - t * 5 + d * 2.2) * 2.6 + 9, Math.sin(an - t * 5 + d * 2.2) * 2.6 + d * 3, 6) * 0.6;
    const v = (1 - q) * 0.75 + (n - 0.5) * 0.7 + 0.12 * -Math.cos(an) + 0.12;
    if (v < 0.06) return;
    out.c = blend(C, clamp(v, 0, 0.999)); out.a = clamp(1.35 - q * 1.2); out.l = C[3]; out.k = 0.4 * clamp(v) * (1 - q);
  });
}
function infall(p, t, C, S, k) {
  const g = smooth(OPEN + 0.1, OPEN + 0.6, t) * (1 - smooth(CLENCH, SNAP - 0.05, t));
  if (g <= 0) return;
  // streaks of torn light winding in
  for (let i = 0; i < 150; i++) {
    const r = (q) => rand(S, 61, i, q), c = (t * (0.55 + r(1) * 0.6) + r(2)) % 1, e = c * c;
    const pt = (q) => { const rr = lerp(75 + r(3) * 120, HOLE.r * 1.05, q), th = r(4) * TAU + q * 2.6; return [HOLE.x + Math.cos(th) * rr, HOLE.y + Math.sin(th) * rr * 0.8]; };
    const [x0, y0] = pt(Math.max(0, e - 0.02 - 0.05 * c)), [x1, y1] = pt(e);
    if (y1 < B - 24) p.line(x0, y0, x1, y1, (u) => (u > 0.6 ? C[c > 0.6 ? 4 : 3] : C[2]), g * Math.min(1, c * 3) * 0.85);
  }
  // and stones torn off the floor
  for (let i = 0; i < 34; i++) {
    const r = (q) => rand(S, 62, i, q), c = (t * (0.4 + r(1) * 0.35) + r(2)) % 1, e = c * c * c, sx = HOLE.x + (r(3) - 0.5) * 250, dx = sx - HOLE.x, rs = Math.hypot(dx, HOLE.y), th = Math.atan2(-HOLE.y, dx) + 1.7 * e, rr = lerp(rs, HOLE.r * 0.9, e);
    const x = HOLE.x + Math.cos(th) * rr, y = HOLE.y + Math.sin(th) * rr, w = Math.round(1 + r(4) * 3 * (1 - e * 0.6));
    if (g < 0.3) continue;
    p.rect(x, y - w, w + 1, w, hex("#3b3350")); p.rect(x, y - w, w, 1, e > 0.4 ? C[3] : hex("#6a5f88"));
  }
}

function foes(p, t, C, front, fade, own) {
  if (typeof own === "function") return own(p, front); // the game has its own to draw, before the hole or behind it
  const hero = t >= BREAK && t < BREAK + 0.066;
  FOES.forEach((x0, i) => {
    const s = pullAt(t, x0, i);
    if ((s.held > 0.5) !== front) return;
    const lift = s.held > 0.02 || (t > SNAP && !s.down), q = lift ? FLAIL[(Math.floor(t * 8) + i) & 1] : t < OPEN ? { ...LEFT, crouch: 4 + ((Math.floor(t * 3 + i * 0.4)) & 1) } : s.down ? EASY : SHOCK;
    const shk = !lift && s.s > 0 && t < SNAP ? Math.round(Math.sin(t * 70 + i)) * 0.6 : 0;
    body(p, q, s.x + shk, s.y, { ang: s.ang, k: s.k, flip: x0 > 0, a: fade, paint: (c) => { const v = blend(SKIN, clamp(luma(c) * 1.05)); if (hero) return hex("#14030a"); return s.held > 0 ? mix(v, C[4], 0.22 * s.held) : v; } });
    if (!lift && s.s > 0.1 && t < SNAP) for (let j = 0; j < 4; j++) p.dot(s.x + Math.sign(x0 - HOLE.x) * (4 + j * 3 + 3 * Math.sin(t * 30 + j)), -1 - (j & 1), hex("#8f8693"), 0.8);
  });
}

// ---- layers
let STAGE;
export function drawBack(p0, t, o) {
  if (t >= D) return;
  look(o.view); const p = clip(p0, !!o.view), C = fit(o.palette, 6), f = FADE(t);
  if (o.scene) {
    STAGE ??= backdrop("ground", W, H, OY);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) p.px(L + x, T + y, STAGE[y * W + x]);
  }
  // the dark closes in
  const g = 0.45 * smooth(HUNCH, BREAK, t) * f + 0.3 * smooth(WIDE, OPEN, t) * (1 - smooth(SNAP, REST, t));
  if (g > 0.01) for (let y = T; y < B; y++) { const c = mix(hex("#050309"), C[0], Math.floor(clamp((y - T) / OY) * 8) / 8); for (let x = L; x < R; x++) p.blend(x, y, c, g); }
}

export function draw(p0, t, o) {
  if (t >= D) return;
  look(o.view); const p = clip(p0, !!o.view), C = fit(o.palette, 6), BL = fit(o.blood, 4), S = o.seed, f = FADE(t), k = size(t), hero = t >= BREAK && t < BREAK + 0.066, white = t >= SNAP && t < SNAP + 0.05;
  const q = poseAt(poses, t), J = skeleton(q).joints, tremble = (t > HUNCH + 0.3 && t < BREAK) || (t > REACH - 0.1 && t < REACH + 0.5) ? Math.round(Math.sin(t * 75) * 0.8) : 0;
  if (hero) p.rect(L, T, W, H, BL[2]);
  if (k > 0) {
    p.glow(HOLE.x, HOLE.y, 150 * k, C[2], 0.5 * Math.min(1, k));
    p.glow(HOLE.x, 0, 90 * k, C[2], 0.3 * k);
    disk(p, t, C, k, false);
  }
  infall(p, t, C, S, k);
  if (o.enemies) foes(p, t, C, false, f, o.enemies);
  // the arm roots behind the shoulder; he's in front of it
  const ax = J.chest[0] - 3 + tremble, ay = J.chest[1] - 1, hand = arm(p, t, ax, ay, C, S, f);
  if (!hero) spikes(p, t, J, BL, S, f);
  if (o.body) {
    const dark = 0.25 * smooth(BREAK, OPEN, t) * (1 - smooth(REST, REST + 0.6, t));
    body(p, q, tremble, 0, { a: f, paint: (c) => (hero ? hex("#14030a") : mix(c, C[0], dark)) });
  }
  if (hero) { // a black figure on red, bone already through
    const D1 = hex("#14030a");
    spikes({ dot: (x, y, c) => p.px(x, y, c === DARKB ? D1 : WHITE) }, BREAK + 0.2, J, BL, S, 1);
  }
  // under the skin, something pushes
  if (t > HUNCH + 0.35 && t < BREAK) {
    const u = smooth(HUNCH + 0.35, BREAK, t), b = Math.abs(Math.sin(t * 13));
    p.glow(J.chest[0] - 4, J.chest[1] - 1, 8 + 14 * u, BL[3], 0.75 * u * (0.4 + 0.6 * b));
    for (let i = 0; i < 4; i++) p.px(J.chest[0] - 6 + i * 1.5 + tremble, J.chest[1] - 5 + i * 0.5 - b * u * 1.6, BL[2]);
  }
  blood(p, t, J, BL, S, f);
  // his eyes go the colour of it
  if (t > REACH + 0.3 && t < REST + 0.4) { const e = smooth(REACH + 0.3, REACH + 0.8, t); p.px(J.head[0] + 3, J.head[1], C[4]); p.glow(J.head[0] + 3, J.head[1], 9, C[3], 0.7 * e); }
  if (hand && t > WIDE + 0.2 && t < CLENCH + 0.1) {
    // the spell: a turning sigil before the palm, and what it sends across
    const a = smooth(WIDE + 0.2, OPEN - 0.05, t) * (1 - smooth(CLENCH - 0.05, CLENCH + 0.1, t)), hx = hand.x + 24, hy = hand.y;
    for (const [rr, n, sp] of [[34, 3, 1.4], [27, 5, -2]]) for (let i = 0; i < 130; i++) {
      const g = (i / 130) * TAU, m = ((g + t * sp) * n) / TAU, tooth = (((m % 1) + 1) % 1) < 0.12 ? 3 : 0;
      p.dot(hx + Math.cos(g) * (rr + tooth) * 0.34 * a, hy + Math.sin(g) * (rr + tooth) * a, tooth ? C[5] : C[3], a);
      if (i % 5 === 0) p.glow(hx + Math.cos(g) * rr * 0.34, hy + Math.sin(g) * rr, 5, C[3], 0.2 * a);
    }
    p.glow(hx, hy, 40, C[3], 0.35 * a);
    const send = smooth(OPEN - 0.3, OPEN - 0.1, t) * (1 - 0.7 * smooth(OPEN + 0.3, OPEN + 0.7, t));
    for (let i = 0; i < 60 * send; i++) {
      const r = (z) => rand(S, 71, i, z), c = (t * (1.8 + r(1)) + r(2)) % 1, amp = 13 * Math.sin(Math.PI * c), X = lerp(hx, HOLE.x, c), Y = lerp(hy, HOLE.y, c) + amp * Math.sin(c * 7 + r(3) * TAU);
      p.line(X - 5, Y, X, Y, r(4) > 0.5 ? C[4] : C[3], a); p.glow(X, Y, 4, C[3], 0.3);
    }
  }
  if (k > 0) {
    if (o.enemies) foes(p, t, C, true, f, o.enemies);
    disk(p, t, C, k, true);
    const u = t - OPEN; // the instant it opens
    if (u < 0.45) { const r = 170 * ease.outCubic(u / 0.45); for (let i = 0; i < r * 5; i++) { const g = (i / (r * 5)) * TAU; p.dot(HOLE.x + Math.cos(g) * r, HOLE.y + Math.sin(g) * r * 0.8, C[4], 1 - u / 0.45); } p.glow(HOLE.x, HOLE.y, 90, WHITE, 0.8 * (1 - u / 0.45) ** 2); }
  } else if (o.enemies && t >= OPEN) foes(p, t, C, true, f, o.enemies);
  // it shuts: everything it held comes back out as light
  const u = t - SNAP;
  if (white) p.rect(L, T, W, H, C[4]);
  if (white) { p.circle(HOLE.x, HOLE.y, 9, hex("#020104")); return; }
  if (u >= 0 && u < 0.8) {
    const e = ease.outCubic(u / 0.8), a = 1 - u / 0.8;
    for (const [m, w] of [[190, 3], [120, 1]]) for (let j = 0; j < w; j++) { const r = m * e - j; for (let i = 0; i < r * 6; i++) { const g = (i / (r * 6)) * TAU; p.dot(HOLE.x + Math.cos(g) * r, HOLE.y + Math.sin(g) * r * 0.8, C[j ? 3 : 5], a); } }
    p.glow(HOLE.x, HOLE.y, 130, C[3], 0.9 * a * a);
    for (let i = 0; i < 90; i++) {
      const r = (z) => rand(S, 81, i, z), g = r(1) * TAU, d = (30 + r(2) * 150) * (1 - Math.exp(-u * 5)), X = HOLE.x + Math.cos(g) * d, Y = HOLE.y + Math.sin(g) * d * 0.8 + 60 * u * u, l = 9 * Math.exp(-u * 6);
      p.line(X - Math.cos(g) * l, Y - Math.sin(g) * l, X, Y, r(3) > 0.4 ? C[4] : C[3], a * 1.2);
    }
  }
  const land = t - SNAP - 0.45;
  if (land > 0 && land < 0.7) for (let i = 0; i < 26; i++) { const r = (z) => rand(S, 91, i, z), s = i & 1 ? 1 : -1; p.disc(HOLE.x + s * (12 + 50 * r(1) * (1 - Math.exp(-land * 5))), 1 - 9 * r(2) * land, 2 + 4 * r(3) * land * 2, hex("#8f8693"), 0.4 * (1 - land / 0.7)); }
  // he, the hand and the heap come apart into motes
  if (t > D - 0.75) { const e = (t - D + 0.75) / 0.7; for (let i = 0; i < 60 && e < 1; i++) { const r = (z) => rand(S, 95, i, z), at = i % 3 ? HOLE.x + (r(1) - 0.5) * 80 : (r(1) - 0.5) * 24; p.dot(at + 8 * e, -r(2) * (i % 3 ? 16 : 32) - 26 * e * r(3), C[3], Math.sin(Math.PI * e)); } }
  const amp = shakeAt(t), fr = Math.floor(t * 30);
  if (!o.view) camera(p0, o.zoom && t < WIDE, Math.round(Math.sin(fr * 2.4) * amp), Math.round(Math.cos(fr * 3.7) * amp * 0.7));
}
