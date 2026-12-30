// A sheathed katana, one breath of slowed time, one cut, and a storm of cherry blossom.
// Everything is a function of t. "World" time (petals, wind) runs on its own clock, which the grip slows down.
// The petal shape follows weather/cherry-blossoms, itself after Sprite Fusion's open-source falling leaves; the crescent
// follows its slash (https://www.spritefusion.com/pixel-art-vfx), MIT License, Copyright (c) 2026 Hugo Duprez.
import { fit, hex, mix, rand, noise2, clamp, lerp, smooth, ease, TAU, WHITE, READY, STAND, posed, posedParts, skeleton, poseAt, sparkle } from "../../core/index.js";
import { Painter, backdrop } from "../../core/index.js";

let W = 320, H = 180, OX = 128, OY = 146;
export const meta = {
  name: "Sakura iaido",
  desc: "A katana forms sheathed at his hip; he grips it and the world slows under falling cherry petals; one draw cuts across the screen and a storm of blossom sweeps everything away.",
  tags: ["iaido", "katana", "sakura", "cherry blossom", "petals", "slow motion", "slash", "ultimate", "screen", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 7.25, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#4a1832", "#8e3460", "#d26a94", "#f2a2c0", "#ffd2e2", "#fff4f8"], seed: 12, body: true, zoom: true, scene: true },
};

// the beats, in seconds
export const FORM = 0.35, FORMED = 1.15, GRIP = 1.85, CLICK = 3.95, DRAW = 4.35, STORM = 4.72, GONE = 5.27;
export const passed = (t) => front(t) - LEN > R + 130;
const SLOW = 0.13, V = 1150, LEN = 760, D = meta.duration;

// ---- the world's clock
export const RATE = (t) => {
  if (t < GRIP) return 1;
  if (t < DRAW) return lerp(1, SLOW, smooth(GRIP, GRIP + 0.55, t));
  return t < STORM - 0.12 ? 0.05 : 1;
};
const N = 480, CLOCK = new Float64Array(Math.ceil(D * N) + 2);
for (let i = 1; i < CLOCK.length; i++) CLOCK[i] = CLOCK[i - 1] + RATE((i - 0.5) / N) / N;
const world = (t) => {
  const f = clamp(t * N, 0, CLOCK.length - 2), i = Math.floor(f);
  return lerp(CLOCK[i], CLOCK[i + 1], f - i);
};
const WG = world(GRIP);
const hush = (t) => smooth(GRIP - 0.05, GRIP + 0.5, t) * (1 - smooth(GONE - 0.03, GONE, t)); // how deep the slowed world is

// ---- the body
const EASY = { ...STAND, crouch: 1, bx: 6, by: -16, ffx: 3, fbx: -4 };
const IAI = { ...READY, crouch: 6, lean: 6, fx: 13, fy: -20, bx: 6, by: -15, ffx: 11, fbx: -10, armsFront: true };
const COIL = { ...IAI, x: -2, crouch: 8, lean: 8, ffx: 13, fbx: -11 };
const CUT = { ...READY, x: 9, crouch: 8, lean: 5, fx: 19, fy: -27, bx: 1, by: -16, ffx: 15, fbx: -14, toeB: true };
export const poses = [[0, EASY], [GRIP - 0.4, EASY], [GRIP, IAI, "out"], [GRIP + 0.4, IAI], [CLICK, COIL], [DRAW, CUT, "snap"], [D, CUT]];
const HANDS = new Map();
function handOf(q) {
  const k = JSON.stringify(q);
  if (!HANDS.has(k)) HANDS.set(k, posedParts(q).find((r) => r.name === "handN"));
  return HANDS.get(k);
}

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
let L = -OX, R = W - OX, T = -OY, B = H - OY;
// The window it is drawn through: its own 320x180 picture, or, in a game, o.view = [w, h, x, y]: the size of the screen and
// where his feet are on it (measured from his back edge, whichever way he faces).
function look(v) { [W, H, OX, OY] = v ?? [...meta.size, ...meta.origin]; L = -OX; R = W - OX; T = -OY; B = H - OY; }

// ---- petals
function petal(q, x, y, len, ang, flip, C, dark = 0) {
  if (len < 0.8 || x < L - len || x > R + len || y < T - len || y > B + len) return;
  const fs = 0.3 + 0.7 * Math.abs(flip), k = dark + (flip < -0.2 ? 1 : 0), at = (i) => C[clamp(i - k, 0, 5)];
  const c = Math.cos(ang), s = Math.sin(ang), e = len + 1, base = at(2), lo = at(3), hi = at(4), tip = at(5);
  q.shade(x - e, y - e, x + e, y + e, (px, py, out) => {
    const dx = px - x, dy = py - y, u = (dx * c + dy * s) / len, v = (-dx * s + dy * c) / (len * fs);
    if (u < -1 || u > 1) return;
    const hw = 0.55 * Math.sqrt(1 - u * u) * (1 + 0.35 * u), av = Math.abs(v);
    if (av > hw || (u > 0.72 && av < 0.12)) return;
    out.c = u > 0.45 && v < 0.1 ? tip : u < -0.45 ? base : v < 0 ? hi : lo;
  });
}

// the fall: they rush in as he takes the grip, and then the air holds them
function falling(q, t, S, C, near) {
  if (t < GRIP - 0.05 || t > GONE) return;
  const w = world(t) - WG, blow = Math.max(0, t - STORM + 0.12), n = near ? 84 : 190;
  for (let i = 0; i < n; i++) {
    const r = (c) => rand(S, near, i, c), vy = (near ? 290 : 190) + r(1) * 90, a = w * 6;
    const y = T + 58 - r(2) * (near ? 250 : 220) + vy * w + 3 * Math.sin(a + r(3) * TAU);
    if (y > B + 6 || y < T - 8 || w < 0) continue;
    const x = L - 40 + r(4) * (W + 60) + (46 + r(5) * 40) * w + 6 * Math.sin(a * 0.8 + r(6) * TAU) + 3200 * blow * blow;
    const flip = Math.cos(r(7) * TAU + w * (9 + r(8) * 12)), ang = r(9) * TAU + w * (r(10) - 0.5) * 12;
    petal(q, x, y, near ? 3.8 + r(11) * 2.4 : 2.1 + r(11) * 1.2, ang, flip, C, near ? 0 : 1);
    if (flip > 0.93) q.glow(x, y, near ? 9 : 5, C[4], (near ? 0.4 : 0.22) * (flip - 0.9) * 10);
  }
}

// the storm: a slab of blossom LEN long, tearing across left to right
const LEAN = 0.45;
/** Where the head of the storm is at t, from his feet, and when the last of it has gone by. */
export const front = (t) => L - 60 + V * (t - STORM) * (0.75 + 0.25 * clamp((t - STORM) / 0.4));
function storm(q, t, S, C) {
  if (t < STORM - 0.05) return;
  const f = front(t);
  if (f - LEN > R + 130) return;
  // deep, streaming pink under everything, so nothing shows between the petals
  q.shade(L, T, R, B, (x, y, out) => {
    const s = f - x - (B - y) * LEAN, rag = 26 * noise2(y * 0.07, 3, S) + 14 * Math.sin(y * 0.09 + t * 9);
    if (s < 62 + rag || s > LEN - 96 - rag) return;
    const k = noise2((s + 900) * 0.018, y * 0.055 + Math.sin(s * 0.013) * 1.4, S + 5);
    out.c = k > 0.46 ? C[2] : C[1];
  });
  const cw = 10, ch = 9, i0 = Math.max(-2, Math.floor((f - R - 40 - H * LEAN) / cw)), i1 = Math.min(LEN / cw, Math.ceil((f - L + 40) / cw));
  for (let pass = 0; pass < 2; pass++)
    for (let i = i1; i >= i0; i--)
      for (let j = -1; j <= H / ch + 1; j++) {
        const r = (c) => rand(S, 77, i, j, c);
        if ((r(0) < 0.62 ? 0 : 1) !== pass) continue;
        const s = i * cw + r(1) * cw, edge = Math.min(smooth(-10, 100, s), smooth(LEN + 10, LEN - 150, s));
        if (r(2) > edge * 1.5 + 0.06) continue;
        const y0 = T + j * ch + r(3) * ch, x = f - s - (B - y0) * LEAN + 16 * Math.sin(t * (5 + r(4) * 5) + r(5) * TAU);
        const y = y0 + 11 * Math.sin(s * 0.022 + t * 6) + 7 * Math.sin(t * (7 + r(6) * 6) + r(7) * TAU);
        const tone = noise2((s + 900) * 0.018, y0 * 0.055 + Math.sin(s * 0.013) * 1.4, S + 5);
        const len = (pass ? 5.5 + r(8) * 4 : 6.5 + r(8) * 4) * (0.45 + 0.55 * edge);
        petal(q, x, y, len, r(9) * 1.6 - 0.8 + t * (r(10) - 0.5) * 9, Math.cos(r(11) * TAU + t * (6 + r(12) * 8)), C, tone > 0.4 ? 0 : 1);
      }
  // a few right up against the lens, faster than the rest
  for (let i = 0; i < 26; i++) {
    const r = (c) => rand(S, 99, i, c), x = L - 40 - r(1) * (LEN + 60) + V * 1.3 * (t - STORM), y = T + r(2) * H + 16 * Math.sin(t * 4 + r(3) * TAU);
    petal(q, x, y, 12 + r(4) * 11, r(5) * 1.4 - 0.7 + t * (r(6) - 0.5) * 6, Math.cos(r(7) * TAU + t * 5), C, 0);
    q.glow(x, y, 22, C[3], 0.16);
  }
}

// what the storm leaves: a few petals sinking through the quiet
function last(q, t, S, C) {
  const u = t - GONE - 0.2;
  if (u < 0) return;
  for (let i = 0; i < 24; i++) {
    const r = (c) => rand(S, 55, i, c), a = u - r(0) * 0.35;
    if (a < 0) continue;
    const x = L - 30 + r(1) * W * 0.8 + 190 * (1 - Math.exp(-a * 2.6)) + 7 * Math.sin(a * 4 + r(2) * TAU);
    const y = T + 10 + r(3) * 105 + a * (26 + r(4) * 22) + 4 * Math.sin(a * 5 + r(5) * TAU), life = 1 - smooth(1.0 + r(6) * 0.3, 1.45 + r(6) * 0.25, a + r(0) * 0.35);
    petal(q, x, y, (3 + r(7) * 2.6) * life, r(8) * TAU + a * 2, Math.cos(r(9) * TAU + a * 5), C, 0);
    q.glow(x, y, 8, C[3], 0.2 * life);
  }
}

// ---- the sword. (x, y): the mouth of the scabbard; a: which way the hilt points; k: 0..1 how much has formed, tip first
const INK = hex("#0c0810"), LAC = hex("#2a1430"), LACL = hex("#6a2f5c"), GOLD = hex("#ffd84a"), GOLDD = hex("#b8862a"), WRAP = hex("#efe2ea"), WRAPD = hex("#5b2340"), STEEL = hex("#dfe8f6"), STEELD = hex("#7f8cab");
const SAYA = 36, TSUKA = 12;
const curve = (s) => -0.0042 * s * s; // the bend, away from the edge
function along(x, y, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return (i, k) => [x + c * i - s * k, y + s * i + c * k];
}
function plot(p, P, i, k, c, heat) {
  const [x, y] = P(i, k);
  p.px(x, y, heat > 0.66 ? WHITE : heat > 0.33 ? mix(c, WHITE, 0.6) : c);
}
function saya(p, x, y, a, k, C) {
  const P = along(x, y, a), end = -SAYA + k * (SAYA + TSUKA + 3), hot = (i) => (k >= 1 ? 0 : clamp(1 - (end - i) / 11));
  for (const rim of [1, 0])
    for (let i = -SAYA; i <= Math.min(0, end); i += 0.4) {
      const b = curve(i) * -1, h = hot(i);
      if (rim) { for (const kk of [-1.9, 1.9]) plot(p, P, i, b + kk, INK, h); continue; }
      plot(p, P, i, b + 0.8, LAC, h); plot(p, P, i, b, LAC, h); plot(p, P, i, b - 0.8, i > -7 && i < -5 ? GOLD : i < -SAYA + 3 ? GOLDD : LACL, h);
    }
  return { P, end, hot };
}
function tsuka(p, P, end, hot) {
  for (let i = 1.5; i <= Math.min(TSUKA + 1.5, end); i += 0.4) {
    const h = hot(i), wrap = Math.floor(i / 1.7) % 2;
    for (const kk of [-1, 0, 0.9]) plot(p, P, i, kk + curve(i), wrap ? WRAP : WRAPD, h);
    if (i > TSUKA + 0.8) for (const kk of [-1, 0, 1]) plot(p, P, i, kk + curve(i), GOLD, h);
  }
  if (end > 0.5) for (let kk = -2.6; kk <= 2.6; kk += 0.4) plot(p, P, 0.9, kk, Math.abs(kk) > 1.8 ? GOLDD : GOLD, hot(0.9));
}
function blade(p, x, y, a, len, C) {
  const P = along(x, y, a);
  tsuka(p, along(...P(-5, 0), a), 99, () => 0);
  // the guard sits just past the fist, the blade runs on from it
  for (let kk = -2.6; kk <= 2.6; kk += 0.4) p.px(...P(4.4, kk), Math.abs(kk) > 1.8 ? GOLDD : GOLD);
  for (let i = 5; i <= len + 5; i += 0.4) {
    const b = curve(i), u = (i - 5) / len;
    p.px(...P(i, b - 0.5), STEELD); if (u < 0.95) p.px(...P(i, b + 0.5), WHITE);
    if (u < 0.85 && u > 0.02) p.px(...P(i, b - 1.2), STEEL);
  }
  p.glowLine(...P(6, 0), ...P(len, -3), 9, C[4], 0.35);
  return P;
}

// ---- the close-up: until the cut, the middle of the picture fills the screen at twice the size
let STAGE;
const ZX = -72, ZY = -73;
function closeUp(p) {
  const f = p.frame, x0 = Math.round(p.tx) - OX - p.ox, y0 = Math.round(p.ty) - OY - p.oy, sx = x0 + OX + ZX, sy = y0 + OY + ZY;
  for (const buf of [f.color, f.light]) {
    const src = new Uint32Array((W * H) / 4);
    for (let y = 0; y < H / 2; y++) for (let x = 0; x < W / 2; x++) {
      const X = sx + x, Y = sy + y;
      if (X >= 0 && Y >= 0 && X < f.w && Y < f.h) src[(y * W) / 2 + x] = buf[Y * f.w + X];
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x0 + x, Y = y0 + y;
      if (X >= 0 && Y >= 0 && X < f.w && Y < f.h) buf[Y * f.w + X] = src[((y >> 1) * W) / 2 + (x >> 1)];
    }
  }
}

// ---- layers
export function drawBack(p0, t, o) {
  look(o.view); const p = clip(p0, !!o.view), C = fit(o.palette, 6), h = hush(t);
  // the stage itself, so the close-up can hold it; the storm carries it off and the game's own picture is there again
  if (o.scene && t < GONE) {
    STAGE ??= backdrop("ground", W, H, OY);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) p.px(L + x, T + y, STAGE[y * W + x]);
  }
  // dusk falls over the slowed world
  if (h > 0) {
    const top = hex("#0a0612"), low = mix(hex("#2a1028"), C[0], 0.55);
    for (let y = T; y < B; y++) {
      const g = Math.floor(clamp((y - T) / OY) * 9) / 9, c = y < 0 ? mix(top, low, g * g) : hex("#120812"), a = (y < 0 ? 0.92 : 0.55) * h;
      for (let x = L; x < R; x++) p.blend(x, y, c, a);
    }
  }
  // quick motes on the wind: the clock you see slow down
  const w = world(t), g = 1 - smooth(DRAW, DRAW + 0.1, t), fast = clamp(RATE(t));
  if (g > 0) for (let i = 0; i < 30; i++) {
    const r = (c) => rand(o.seed, 31, i, c), sp = 150 + r(1) * 170, x = L + ((((r(2) * 380 + sp * w) % 380) + 380) % 380) - 30, y = T + 26 + r(3) * 116 + 5 * Math.sin(w * 5 + r(4) * TAU);
    const len = 1 + 8 * fast * r(5), k = g * smooth(0, 0.3, t);
    p.line(x - len, y, x, y, (u) => (u > 0.7 ? hex("#b9a9cc") : hex("#5f5376")), 0.75 * k);
  }
  falling(p, t, o.seed, C, 0);
}

export function draw(p0, t, o) {
  look(o.view); const p = clip(p0, !!o.view), C = fit(o.palette, 6), h = hush(t), hero = t >= DRAW && t < DRAW + 0.066, S = o.seed;
  if (hero) p.rect(L, T, W, H, C[5]); // the impact frame: the world burnt white
  if (t < GONE) {
    const q = poseAt(poses, t), up = t < GRIP - 0.4 ? Math.floor(t * 3) & 1 : 0, bx = Math.round(q.x ?? 0), cr = q.crouch ?? 0, ln = q.lean ?? 0;
    if (o.body) {
      const r = posed(up ? { ...q, crouch: cr + 1 } : q), tint = hex("#3a1636");
      for (let i = 0; i < r.n; i++) p.px(bx + r.xs[i], r.ys[i], hero ? C[0] : mix(r.color[i], tint, 0.3 * h));
    }
    // the sword at the hip: forms, waits, is loosened by a thumb, and is gone from its scabbard
    const k = smooth(FORM, FORMED, t), hx = bx + 4 + ln * 0.35, hy = -20 + cr * 0.6 + up, a = -0.24 - 0.1 * smooth(GRIP, CLICK, t), drawn = t >= DRAW;
    if (k > 0) {
      const s = saya(p, hx, hy, drawn ? a + 0.12 : a, k, C);
      if (!drawn) {
        const out = 2.4 * smooth(CLICK, CLICK + 0.05, t);
        if (out > 0) for (let i = 0; i <= out + 0.5; i += 0.4) for (const kk of [-0.8, 0, 0.8]) p.px(...s.P(i, kk), WHITE);
        tsuka(p, along(...s.P(out, 0), a), s.end, s.hot);
        if (k < 1) {
          const [x, y] = s.P(s.end, 0);
          p.glow(x, y, 26, C[3], 0.75); p.glow(x, y, 8, WHITE, 0.7);
          // light gathers to the forming point
          for (let i = 0; i < 22; i++) {
            const r = (c) => rand(S, 13, i, c), c = (t * (1.6 + r(1)) + r(2)) % 1, an = r(3) * TAU, d = (1 - c) * (14 + r(4) * 26);
            const X = x + Math.cos(an) * d, Y = y + Math.sin(an) * d * 0.8;
            p.line(X, Y, X + Math.cos(an) * 4 * (1 - c), Y + Math.sin(an) * 3 * (1 - c), c > 0.6 ? C[5] : C[3], 0.9); p.glow(X, Y, 4, C[3], 0.4);
          }
        }
      }
      if (o.body && t >= GRIP - 0.09) { // the fist closes over the hilt
        const hd = handOf(q);
        if (hd && !drawn) for (let i = 0; i < hd.n; i++) p.px(bx + hd.xs[i], hd.ys[i], mix(hd.color[i], WHITE, 0.15));
      }
      const [gx, gy] = s.P(1, 0), done = t - FORMED, held = t - GRIP, cl = t - CLICK;
      if (done > -0.04 && done < 0.36) sparkle(p, gx, gy, 12 * Math.sin(Math.PI * clamp((done + 0.04) / 0.4)), C[5], C[3], 0.7);
      if (cl > 0 && cl < 0.36) { sparkle(p, gx + 1, gy - 1, 15 * ease.outBack(clamp(cl / 0.07)) * (1 - smooth(0.1, 0.36, cl)), WHITE, C[4], 0.9); p.glow(gx, gy, 60, C[3], 0.4 * (1 - cl / 0.36)); }
      // the grip: a ring goes out from the hand, and slows as the world does
      if (held >= 0 && held < 1.3) {
        const rr = 200 * ease.outCubic(held / 1.3), al = 1 - held / 1.3;
        for (let i = 0, n = Math.ceil(rr * 6); i < n; i++) { const g = (i / n) * TAU; if (i % 3) p.dot(gx + Math.cos(g) * rr, gy + Math.sin(g) * rr, C[4], al * 0.7); }
        p.glowRing(gx, gy, rr, 12, C[3], 0.3 * al);
      }
    }
    if (drawn) {
      const u = t - DRAW, j = skeleton(q).joints.handN;
      if (!hero) {
        blade(p, bx + j[0], j[1], -0.42, 34, C);
        const hd = o.body && handOf(q);
        if (hd) for (let i = 0; i < hd.n; i++) p.px(bx + hd.xs[i], hd.ys[i], hd.color[i]);
      }
      slash(p, u, C, hero);
    }
  }
  if (!hero) falling(p, t, S, C, 1);
  storm(p, t, S, C);
  last(p, t, S, C);
  if (o.zoom && !o.view && t < DRAW) closeUp(p0);
}

// the cut: a flat crescent as wide as the screen, then the hairline it leaves in the air, which splits into petals
function slash(p, u, C, hero) {
  const cx = 14, cy = -64, R0 = 168, sy = 0.24, rot = -0.2, c = Math.cos(rot), s = Math.sin(rot), age = clamp(u / 0.34), wide = 40 * (1 - age * 0.8), tail = smooth(0.1, 0.36, u);
  if (age < 1)
    p.shade(L, T, R, B, (x, y, out) => {
      const dx = x - cx, dy = y - cy, lx = dx * c + dy * s, ly = (-dx * s + dy * c) / sy, r = Math.hypot(lx, ly);
      if (r > R0 || r < R0 - wide) return;
      let g = (Math.PI * 1.08 - Math.atan2(ly, lx)) / (Math.PI * 1.16); // near half, from behind him round to the right
      if (ly < 0 && lx > 0) g = (Math.PI * 1.08 - Math.atan2(ly, lx)) / (Math.PI * 1.16);
      if (g < tail || g > 1) return;
      const v = (g - tail) / (1 - tail), ww = wide * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.7)), 0.7), k = (R0 - r) / ww;
      if (!(k >= 0 && k <= 1)) return;
      out.c = hero ? (k < 0.5 ? C[1] : C[2]) : k < 0.32 && age < 0.6 ? WHITE : C[clamp(Math.round(5 - k * 3 - age * 2.5), 1, 5)];
      out.a = Math.min(1, v / 0.25);
      if (!hero) { out.l = C[3]; out.k = 0.35 * (1 - age); }
    });
  if (hero) return;
  const lineK = 1 - smooth(0.26, 0.55, u), y0 = (x) => -27 + (x - cx) * -0.2;
  if (lineK > 0) {
    p.line(L, y0(L), R, y0(R), WHITE, lineK);
    p.line(L, y0(L) + 1, R, y0(R) + 1, C[3], lineK * 0.7);
    p.glowLine(L, y0(L), R, y0(R), 16, C[3], 0.55 * lineK);
  }
  // petals burst off the line
  for (let i = 0; i < 110; i++) {
    const r = (k) => rand(7, 41, i, k), a = u - 0.07, x = L + r(1) * W + a * (120 + r(2) * 260), sgn = r(3) < 0.5 ? -1 : 1;
    const y = y0(L + r(1) * W) + sgn * (10 + r(4) * 80) * (1 - Math.exp(-a * 6)) + 40 * a * a;
    if (a > 0) petal(p, x, y, (2.4 + r(5) * 3) * clamp(a / 0.05), r(6) * TAU + a * 9, Math.cos(r(7) * TAU + a * 14), C, 0);
  }
}
