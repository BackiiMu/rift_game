// The katana, with nothing before a cut and nothing after it. Every cut lands on the frame it is asked for and he can walk
// through all of them; they are short, and barely move what they hit. The price is paid once, by the great draw: a long
// stillness, one cut the width of the screen, and a long breath after it.
//
//   const m = new KatanaArts({ x: 0, bounds: { x0: -230, x1: 230, y0: -130 } });
//   m.skill = "scombo";              // or "iaido" | "rapid" | "rise" | "moon"
//   m.strike = (hit) => number;      // as for the spear; light: true means don't stagger them
//   m.onCut = (dash) => bool; m.onEcho = (dash) => {};   // the draw-dash, and what's felt after he sheathes
//
// In a combo: tap to cut (hold to keep cutting), up to rise with them, down for the great draw (or, in the air, straight down
// through them), alt to draw and dash, three times, any way the arrows say.
import { P, hex, clamp, lerp, smooth, ease, rand, lerpPose, posed, skeleton, sparkle, WHITE, READY, STAND, TAU } from "../../core/index.js";
import { WEAPONS } from "../../core/rig.js";
import { SpearArts } from "./spear-arts.js";
import { path, arc } from "./iaido-dash.js";
import { saya, tsuka, along } from "./_katana.js";

const W = 320, H = 180, OX = 110, OY = 150;
export const meta = {
  name: "Katana string",
  desc: "Cuts with nothing before or after them, three draw-dashes as fast as they can be asked for, and one great draw: a long stillness, then a cut the width of the screen.",
  tags: ["katana", "iaido", "combo", "rapid", "dash", "slash", "ultimate", "trail", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 6, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 3 },
};
const COL = { lac: hex("#1c1a2c"), lacL: hex("#5a5680"), wrap: hex("#3c4258") };
const K = { hi: hex("#ffffff") >>> 0, a: hex("#dfe8f6") >>> 0, d: hex("#7f8cab") >>> 0, gold: hex("#d8a83c") >>> 0, w: hex("#f2ece0") >>> 0, wd: hex("#3c4258") >>> 0 };
WEAPONS.katana ??= { draw(T) {
  for (let i = -8; i <= 3; i += 0.4) for (const k of [-0.8, 0, 0.8]) T(i, k, Math.floor((i + 20) / 1.7) % 2 ? K.w : K.wd);
  for (let k = -2.4; k <= 2.4; k += 0.4) T(3.6, k, K.gold);
  for (let i = 4.4; i <= 35; i += 0.4) { const u = (i - 4.4) / 30.6, b = -0.0042 * i * i; T(i, b - 0.6, K.d); T(i, b, K.a); if (u < 0.96) T(i, b + 0.6, K.hi); }
} };

export const CHARGES = 3, WIND = 1.0, AFTER = 1.0;
const WALK = 96, G = 900, DASH = 0.045, REACH = 112;
const HIP = { ...READY, crouch: 2, lean: 2, fx: 11, fy: -20, bx: 6, by: -16, ffx: 5, fbx: -5, armsFront: true };
const LOW = { ...HIP, crouch: 11, lean: 13, fx: 14, fy: -15, by: -12, ffx: 15, fbx: -14 };
const STEPS = [[5, -5, 0, 0], [0, 1, -6, 0], [-5, 6, 0, 0], [1, 0, 0, -6]].map(([ffx, fbx, a, b]) => ({ ffx, fbx, ...(a ? { ffy: a } : {}), ...(b ? { fby: b } : {}) }));
const UP = { ffx: 7, ffy: -9, fbx: -8, fby: -4 };
const bare = (a, fx, fy, o = {}) => ({ ...READY, weapon: "katana", sa: a, fx, fy, crouch: 4, lean: 5, bx: -1, by: -16, ffx: 10, fbx: -9, ...o });
const GO = bare(-0.1, 19, -23, { crouch: 8, lean: 13, ffx: 15, fbx: -16 });
// the ways he cuts: where the blade ends up, and the crescent it leaves { tilt, back?, flat }
const CUTS = [
  { q: [0.45, 17, -19], tilt: 0.12, sy: 0.34 }, { q: [-0.65, 16, -27], tilt: -0.22, sy: 0.32, back: true }, { q: [0.95, 16, -17], tilt: 0.75, sy: 0.5 },
  { q: [-1.25, 13, -32], tilt: -0.8, sy: 0.5, back: true }, { q: [0, 21, -23], line: true },
];

export class KatanaArts extends SpearArts {
  constructor(o = {}) {
    super({ palette: meta.options.palette, seed: 3, ...o });
    Object.assign(this, { skill: "scombo", dashes: [], echoes: [], slashes: [], used: 0, cutT: -9, clickAt: -9, out: false, walk: 0, q: { ...HIP } });
    this.onCut = this.onEcho = null;
  }
  get busy() { return this.st !== "idle" || this.y < -1; }
  get gauge() { return this.st === "wind" ? { n: Math.ceil(3 * clamp(this.s / WIND)), max: 3 } : { n: CHARGES - this.used, max: CHARGES }; }

  next() {
    const b = this.buf, k = this.skill;
    if (!b || this.t - b.t > 0.35) { this.buf = null; return false; }
    if (b.k === "throw" || k === "iaido") { if (this.used >= CHARGES) { if (this.t - this.cutT < 0.3) this.buf = null; return false; } this.buf = null; return this.dash(b), true; } // three, then the click gives them back
    this.buf = null;
    if (b.x) this.face = b.x;
    if (k === "moon" && !this.air) { this.go("wind"); return true; }
    if (k === "rise" || (k === "scombo" && b.y < 0 && this.rise < 2)) { if (this.air && k === "rise") return this.cut(), true; this.climb(); return true; }
    if (k === "scombo" && b.y > 0) { if (this.air) this.dash({ x: b.x, y: 1 }, true); else this.go("wind"); return true; }
    this.cut();
    return true;
  }
  // no before, no after: the hit is now
  cut() {
    const F = this.face;
    this.n = this.t - this.cutT < 0.5 ? (this.n + 1) % CUTS.length : 0;
    const c = CUTS[this.n], y = this.y - 23;
    this.cutT = this.t; this.out = true; this.go("cut");
    if (c.line) this.line(this.x + F * 6, y, this.x + F * 62, y, 4.5, 0.17); else this.slashes.push({ ...c, x: this.x + F * 6, y, f: F, t: this.t, R: 41, w: 11, T: 0.18 });
    this.hit(this.x + F * 4, y, this.x + F * 40, y, { r: this.air ? 19 : 10, push: F * 0.22, lift: 0, light: true, hold: 0 });
    if (this.air) this.vy = Math.min(this.vy, 14);
  }
  climb() {
    const F = this.face; this.rise++; this.cutT = this.t; this.out = true; this.n = 3; this.go("climb");
    this.vy = this.rise > 1 ? -270 : -335; this.y = Math.min(this.y, -2); this.dust(4);
    this.slashes.push({ tilt: -1.15, sy: 0.55, back: true, x: this.x + F * 8, y: this.y - 26, f: F, t: this.t, R: 46, w: 11, T: 0.24 });
    this.hit(this.x + F * 4, this.y - 14, this.x + F * 40, this.y - 30, { r: 16, push: F * 0.2, lift: this.rise > 1 ? 250 : 320, hold: 0.02 });
  }
  dash(b, free) {
    let { x, y } = b;
    if (y > 0 && !this.air) y = 0;
    if (!x && !y) x = this.face;
    if (x) this.face = x;
    const l = Math.hypot(x, y), dx = x / l, dy = y / l, B = this.b;
    let L = free ? 400 : REACH;
    if (dx > 0) L = Math.min(L, (B.x1 - this.x) / dx); if (dx < 0) L = Math.min(L, (B.x0 - this.x) / dx);
    if (dy < 0) L = Math.min(L, (B.y0 + 34 - this.y) / dy); if (dy > 0) L = Math.min(L, -this.y / dy);
    L = Math.max(0, L);
    if (!free) this.used++;
    const d = { ax: this.x, ay: this.y, bx: this.x + dx * L, by: Math.min(0, this.y + dy * L), dx, dy, L, at: this.t, up: this.dashes.length % 2 ? 1 : -1, light: true };
    this.dashes.push(d); this.cutT = this.t; this.out = true; this.go("dash");
    if (!this.air) this.dust(5, -this.face);
    this.onCut?.(d); // what's on the line is cut before he has arrived
    if (free) this.hit(d.ax, d.ay - 24, d.bx, d.by - 14, { r: 16, push: 0, down: true, light: true, hold: 0 });
    this.jolt(1.5, 0.08);
  }
  update(dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.t += dt; this.s += dt;
    if (this.held) this.heldT += dt;
    const s = this.s, st = this.st, F = this.face, R = this.R;
    let want = this.out ? bare(-0.4, 15, -21, { crouch: 2, lean: 2, ffx: 6, fbx: -6 }) : HIP, rate = 20, dark = 0, fall = true, free = false;
    if (!this.air) this.rise = 0;
    if (st === "idle" || st === "air") {
      free = true;
      if (st === "air" && !this.air) this.go("idle"); else if (st === "idle" && this.air) this.go("air");
      if (!this.next() && this.held && this.heldT > 0.16 && (this.skill === "scombo" || this.skill === "rapid")) this.cut();
    } else if (st === "cut") {
      const [a, fx, fy] = CUTS[this.n].q; want = bare(a, fx, fy, { lean: 7 }); rate = 99; free = true;
      if (this.air) { fall = false; this.vy = 14; this.y = Math.min(-2, this.y + this.vy * dt); }
      if (s > 0.04 && this.next()) { /* already the next one */ } else if (s > 0.068 && this.held && this.heldT > 0.16 && (this.skill === "scombo" || this.skill === "rapid")) this.cut();
      else if (s > 0.1) this.go(this.air ? "air" : "idle");
    } else if (st === "climb") {
      want = bare(-1.45, 11, -36, { crouch: 0, lean: -4 }); rate = 99; free = true;
      if (s > 0.09 && this.next()) { /* on */ } else if (s > 0.16) this.go("air");
    } else if (st === "dash") {
      const d = this.dashes[this.dashes.length - 1], u = clamp(s / DASH); fall = false; want = GO; rate = 99; dark = 0.18;
      this.x = lerp(d.ax, d.bx, u); this.y = lerp(d.ay, d.by, u);
      if (u >= 1) { this.vy = this.air ? -30 : 0; if (d.dy > 0) { this.dust(6, 1); this.dust(6, -1); this.jolt(2, 0.1); } if (!this.next()) this.go(this.air ? "air" : "idle"); }
    } else if (st === "wind") {
      // the one thing that takes its time
      this.buf = null; this.out = false; want = { ...LOW, x: s > 0.75 ? 0.6 * Math.sin(s * 90) : 0 }; rate = 9; dark = 0.78 * smooth(0, 0.5, s);
      if (s < 0.75 && R.chance(dt * (30 + 70 * s))) { const g = R.range(0, TAU), d = R.range(40, 90); this.ps.spawn(P.STREAK, this.x + F * 12 + Math.cos(g) * d, this.y - 18 + Math.sin(g) * d * 0.7, -Math.cos(g) * d * 2.4, -Math.sin(g) * d * 1.7, 0.34, this.C[4]); }
      if (s >= WIND) this.great();
    } else if (st === "breath") {
      this.buf = null; dark = 0.6 * (1 - smooth(0.35, AFTER, s)); rate = 40;
      want = s < 0.42 ? bare(-0.12, 21, -24, { crouch: 10, lean: 12, ffx: 18, fbx: -17 }) : LOW; if (s >= 0.42) { rate = 10; this.out = false; }
      if (s >= 0.6 && !this.did) { // home, and only now does it land
        this.did = true; this.clickAt = this.t; this.echoes = [];
        for (let i = 0; i < 6; i++) { const g = -0.5 + i * 0.2 + R.range(-0.12, 0.12), L = 150, cx = this.gx + R.range(-40, 40), cy = -30 + R.range(-16, 10); this.echoes.push({ ax: cx - Math.cos(g) * L, ay: cy - Math.sin(g) * L + 20, dx: Math.cos(g), dy: Math.sin(g), L: 2 * L, up: i & 1 ? 1 : -1, at: this.t + 0.08 + i * 0.035, big: true }); }
      }
      if (s >= AFTER) this.go("idle");
    }
    if (free && !this.out) this.used = 0; // sheathed, however that came about: three again
    if (free) {
      this.x += this.ax * WALK * dt;
      if (this.ax && st !== "climb") { if (st !== "cut") this.face = this.ax; this.walk += dt * 10; if (!this.air) { want = { ...want, ...STEPS[Math.floor(this.walk) & 3] }; if (st !== "cut") rate = 34; } }
      if (this.air) want = { ...want, ...UP };
      // the blade goes home by itself, while he does something else
      if (this.out && this.t - this.cutT > 0.4 && st !== "cut") {
        this.out = false; this.clickAt = this.t; this.used = 0;
        this.echoes = this.dashes.filter((d) => this.t - d.at < 2).map((d, i) => ({ ...d, at: this.t + 0.06 + i * 0.05 })); this.dashes = this.dashes.filter((d) => this.t - d.at < 0.7);
      }
    }
    for (const e of this.echoes) if (!e.hit && this.t >= e.at) {
      e.hit = true;
      if (e.big) { if (!this.swept) { this.swept = true; this.seen = new Set(); this.jolt(5, 0.3); this.hit(this.gx - 120, -30, this.gx + 120, -30, { r: 40, push: F * 2, lift: 260, hold: 0.09 }); } } else this.onEcho?.(e);
    }
    if (fall && this.y < 0) { this.vy += G * dt; this.y += this.vy * dt; if (this.y >= 0) { this.y = 0; this.vy = 0; this.dust(3); } }
    this.x = clamp(this.x, this.b.x0, this.b.x1); this.y = clamp(this.y, this.b.y0 + 30, 0);
    const same = this.q.weapon === want.weapon;
    this.q = rate > 50 || !same ? { ...want } : lerpPose(this.q, want, 1 - Math.exp(-rate * dt)); if (want.weapon) this.q.weapon = want.weapon; else delete this.q.weapon;
    this.lines = this.lines.filter((l) => this.t - l.t < l.T);
    this.slashes = this.slashes.filter((l) => this.t - l.t < l.T);
    this.dashes = this.dashes.filter((d) => this.t - d.at < 2.2);
    this.echoes = this.echoes.filter((d) => this.t - d.at < 0.6);
    this.dark += (dark - this.dark) * (1 - Math.exp(-14 * dt));
    this.ps.update(dt);
  }
  great() {
    const F = this.face; this.go("breath"); this.out = true; this.cutT = this.t; this.swept = false; this.gx = clamp(this.x + F * 95, this.b.x0, this.b.x1);
    this.slashes.push({ tilt: -0.1, sy: 0.3, x: this.x + F * 6, y: -30, f: F, t: this.t, R: 168, w: 46, T: 0.55 });
    this.line(this.x - F * 70, -25, this.x + F * 300, -31, 13, 0.7);
    this.jolt(8, 0.4); this.dust(16, -F);
    for (let i = 0; i < 30; i++) this.ps.spawn(P.SPARK, this.x + F * this.R.range(20, 200), -28, F * this.R.range(60, 420), this.R.range(-160, 60), this.R.range(0.15, 0.5));
    this.hit(this.x - F * 30, -30, this.x + F * 205, -30, { r: 34, push: F * 4, lift: 215, hold: 0.16 });
    this.stop = Math.max(this.stop, 0.12);
  }

  // ---- drawing
  crescent(p, c) {
    const C = this.C, u = (this.t - c.t) / c.T, head = ease.outExpo(clamp(u / 0.3 + 0.35)), tail = smooth(0.3, 1, u), ct = Math.cos(c.tilt), stt = Math.sin(c.tilt), st = 0.17 / c.R;
    for (let k = tail; k <= head; k += st) {
      const v = (k - tail) / Math.max(0.01, head - tail), g = lerp(-2.0, 1.25, c.back ? 1 - k : k), w = c.w * (1 - u * 0.75) * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v), 1.6)), 0.7);
      for (let e = 0; e <= w; e += 0.5) { const q = e / (w || 1), lx = Math.cos(g) * (c.R - e), ly = Math.sin(g) * (c.R - e) * c.sy, y = c.y + lx * stt + ly * ct; if (y < 6) p.dot(c.x + c.f * (lx * ct - ly * stt), y, q < 0.35 && u < 0.6 ? WHITE : C[clamp(Math.round(5 - q * 3 - u * 2.2), 1, 5)], 1.5 - u); }
    }
    if (c.R > 100) p.glow(c.x + c.f * 90, c.y, 150, C[3], 0.35 * (1 - u));
  }
  draw(p) {
    const C = this.C, t = this.t;
    for (const l of this.lines) this.lens(p, l);
    for (const c of this.slashes) this.crescent(p, c);
    for (const d of this.dashes) {
      const u = t - d.at; if (u > 0.5 || d.L < 2) continue;
      const age = clamp(u / 0.5); path(p, d, C, { head: clamp(u / DASH + 0.3), tail: smooth(0.08, 0.45, u), wide: 7 * (1 - age * 0.75), age, over: 26 });
      if (u > DASH && d.dy <= 0) arc(p, d, d.dx ? Math.sign(d.dx) : this.face, C, u - DASH);
    }
    for (const h of this.echoes) { const u = t - h.at, T = h.big ? 0.5 : 0.32; if (u >= 0 && u < T) path(p, h, C, { head: ease.outExpo(clamp(u / 0.07)), tail: smooth(0.1, T, u), wide: (h.big ? 5 : 2.4) * (1 - u / T), age: u, over: 40, bow: 6 }); }
    const q = this.q, r = posed(q), tx = p.tx, ty = p.ty, fx = p.fx, sheathed = !q.weapon, cr = q.crouch ?? 0, ln = q.lean ?? 0;
    p.tx = Math.round(p.toX(this.x, this.y)); p.ty = Math.round(p.toY(this.x, this.y)); p.fx = fx * this.face;
    const own = !sheathed; if (own) saya(p, 3 + ln * 0.3, -19 + cr * 0.6, -0.14, 1, COL); // behind his arm when the blade is out
    for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);
    if (sheathed) {
      const a = -0.26 - (this.st === "wind" ? 0.1 : 0), S = saya(p, 4 + ln * 0.35, -20 + cr * 0.6, a, 1, COL), gap = this.st === "wind" && this.s > 0.75 ? 1.8 : 0;
      if (gap) for (let i = 0; i < 2.4; i += 0.4) for (const k of [-0.8, 0, 0.8]) p.px(...S.P(i, k), WHITE);
      tsuka(p, along(...S.P(gap, 0), a), 99, () => 0, COL);
      const [gx, gy] = S.P(1, 0), cl = t - this.clickAt;
      if (cl < 0.22) sparkle(p, gx, gy, 10 * (1 - cl / 0.22), WHITE, C[3], 0.6);
      if (this.st === "wind" && this.s > 0.75) { const u = (this.s - 0.75) / 0.25; sparkle(p, gx, gy, 18 * Math.sin(Math.PI * clamp(u * 0.8 + 0.1)), WHITE, C[3], 0.9); p.glow(gx, gy, 50, C[3], 0.4 * u); }
    }
    p.tx = tx; p.ty = ty; p.fx = fx;
    if (this.st === "wind") { const u = clamp(this.s / WIND), rr = lerp(74, 8, ease.inQuad(u)); for (let i = 0; i < 160; i++) if (i % 4) { const g = (i / 160) * TAU; p.dot(this.x + this.face * 12 + Math.cos(g) * rr, this.y - 20 + Math.sin(g) * rr, C[4], 0.35 + 0.5 * u); } }
    this.ps.draw(p);
  }
}

export const STRING = [[0.3, "press", 0, 0], [0.95, "release", 0, 0], [1.0, "tap", 0, -1], [1.2, "tap", 0, 0], [1.28, "tap", 0, 0], [1.36, "tap", 0, 0], [1.44, "tap", 0, 0], [1.55, "tap", 0, 1], [1.7, "alt", 1, 0], [1.8, "alt", -1, 0], [1.9, "alt", 1, 0], [2.0, "aim", 0, 0], [2.9, "tap", 0, 1], [3.0, "aim", 0, 0]];
export function create(o) {
  const m = new KatanaArts({ ...o, x: -50, bounds: { x0: -90, x1: 180, y0: -130 } }), D = meta.duration;
  let t = 0, c = 0, n = 0;
  return {
    update(dt) {
      t += dt; if (m.stop <= 0) c += dt;
      for (; n < STRING.length && STRING[n][0] <= c; n++) { const [, k, x, y] = STRING[n]; m.aim(x, y); if (k === "alt") m.alt(); if (k === "tap" || k === "press") m.press(); if (k === "tap" || k === "release") m.release(); }
      m.update(dt);
    },
    drawBack(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.drawBack(p); },
    draw(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.draw(p); },
  };
}
