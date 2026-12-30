// A sword forms, he sinks into the draw, and he is gone and there, cutting what's between: plain swordsmanship, seen only
// by the path the blade leaves. Up to three in a row,
// each aimed in any of eight directions. IaidoDash is the move itself, for a game to drive:
//
//   const m = new IaidoDash({ x: 0, y: 0, bounds: { x0: -150, x1: 150, y0: -110 } });
//   m.press();                       // each press is one more dash, up to three
//   m.aim(1, -1);                    // the arrows, held; read at the instant he goes
//   m.update(dt); m.drawBack(p); m.draw(p);
//   m.onCut = (dash) => {};          // { ax, ay, bx, by, n }: hit what's near the line. onEcho: the second hit, after the click
//
// The module on its own plays a short routine: right, back to the left, then up across.
import { Particles, Lights, P, Rng, fit, hex, clamp, lerp, smooth, ease, sparkle, lerpPose, posed, posedParts, skeleton, WHITE, READY, STAND } from "../../core/index.js";
import { saya, tsuka, blade, along } from "./_katana.js";

const W = 320, H = 180, OX = 160, OY = 150;
export const meta = {
  name: "Iaido dash",
  desc: "A sword forms at his hip, he sinks into the draw and dashes through, leaving only the path of the blade; it chains up to three times in any direction.",
  tags: ["iaido", "dash", "katana", "sword", "trail", "combo", "directional", "slash", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 4.2, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 3, dirs: [[1, 0], [-1, 0], [1, -1]], body: true },
};

export const MAX = 3, FORM = 0.3, READY1 = 0.34, READY2 = 0.13, DASH = 0.066, WINDOW = 0.55, REACH = 118;
const WALK = 82, G = 900;

const IAI = { ...READY, crouch: 7, lean: 8, fx: 13, fy: -19, bx: 6, by: -15, ffx: 12, fbx: -11, armsFront: true };
const LOW = { ...IAI, crouch: 10, lean: 12, fx: 14, fy: -16, by: -13, ffx: 14, fbx: -13 };
const GO = { ...READY, crouch: 8, lean: 13, fx: 19, fy: -22, bx: 0, by: -15, ffx: 15, fbx: -16, toeB: true };
const CUT = { ...READY, crouch: 9, lean: 7, fx: 19, fy: -25, bx: 0, by: -16, ffx: 15, fbx: -14, toeB: true };
const AIR = { ...CUT, crouch: 4, lean: 5, ffx: 8, ffy: -9, fbx: -9, fby: -3 };
const WALKS = [{ ...STAND, ffx: 5, fbx: -5, fx: -6, bx: 7, by: -16 }, { ...STAND, ffx: 0, fbx: 1, ffy: -6 }, { ...STAND, ffx: -5, fbx: 6, fx: 3, bx: -1, by: -16 }, { ...STAND, ffx: 1, fbx: 0, fby: -6 }];
const HANDS = new Map();
const handOf = (q) => {
  const k = JSON.stringify(q);
  if (!HANDS.has(k)) { if (HANDS.size > 300) HANDS.clear(); HANDS.set(k, posedParts(q).find((r) => r.name === "handN")); }
  return HANDS.get(k);
};

// The path of a cut: a long blade of light with a slight bow to it, thickest past the middle, white along its edge and
// cooling behind it. head and tail (0..1) are how far it has run and how much has already faded from the start.
export function path(p, d, C, { head = 1, tail = 0, wide = 5, age = 0, over = 30, bow = 7, a = 1 }) {
  const L = d.L + over, nx = -d.dy * d.up, ny = d.dx * d.up, x0 = d.ax - d.dx * 8, y0 = d.ay - 20 - d.dy * 8, len = L + 8;
  for (let i = tail * len; i <= head * len; i += 0.5) {
    const u = i / len, v = (u - tail) / Math.max(0.01, head - tail), w = wide * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v), 1.7)), 0.75), b = -bow * Math.sin(Math.PI * u);
    const X = x0 + d.dx * i + nx * b, Y = y0 + d.dy * i + ny * b;
    for (let e = 0; e <= Math.max(0.4, w); e += 0.5) {
      const q = e / Math.max(0.5, w), c = q < 0.3 && age < 0.6 ? WHITE : C[clamp(Math.round(5 - q * 3 - age * 2.4), 1, 5)];
      p.dot(X + nx * e, Y + ny * e, c, a * Math.min(1, v / 0.3 + 0.1));
    }
    if ((i * 2) % 12 === 0) p.glow(X, Y, 9, C[3], 0.22 * (1 - age) * a);
  }
}
// the draw itself: the arc the blade swings through as it leaves the scabbard, at the end of the dash
export function arc(p, d, face, C, u) {
  if (u > 0.3) return;
  // it is swung in his own frame, tilted with the dash, and ends at the tip of the blade
  const an = Math.atan2(d.dy, Math.abs(d.dx) || 0.35) * 0.7, ca = Math.cos(an), sa = Math.sin(an), R0 = 59, a0 = 2.7, a1 = -0.6, head = ease.outExpo(clamp(u / 0.07)), tail = smooth(0.07, 0.3, u), age = clamp(u / 0.3), wd = 11 * (1 - age * 0.7);
  for (let k = tail; k <= head; k += 0.004) {
    const v = (k - tail) / Math.max(0.01, head - tail), g = lerp(a0, a1, k), w = wd * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v), 1.9)), 0.7);
    for (let e = 0; e <= w; e += 0.5) { const lx = Math.cos(g) * (R0 - e), ly = Math.sin(g) * (R0 - e) * 0.5; p.dot(d.bx + (lx * ca - ly * sa) * face, d.by - 21 + lx * sa + ly * ca, e < w * 0.3 && age < 0.6 ? WHITE : C[clamp(Math.round(5 - (e / (w || 1)) * 3 - age * 2.4), 1, 5)], Math.min(1, v / 0.3)); }
  }
}

export class IaidoDash {
  constructor(o = {}) {
    this.C = fit(o.palette ?? meta.options.palette, 6);
    this.R = new Rng(o.seed ?? 3);
    this.b = { x0: -146, x1: 146, y0: -96, ...(o.bounds ?? {}) };
    this.showBody = o.body !== false;
    this.ps = new Particles({ rng: this.R, ground: () => 0, sparks: ["#ffffff", "#e4edf8", "#b7cbe4", "#7f9ac2"] });
    this.lights = new Lights();
    Object.assign(this, { x: o.x ?? 0, y: o.y ?? 0, vx: 0, vy: 0, face: 1, ax: 0, ay: 0, st: "idle", s: 0, t: 0, asked: 0, done: 0, dashes: [], ghosts: [], q: { ...STAND }, dark: 0, shakeT: 0, amp: 0, stop: 0, step: 0, clickAt: -9, sword: 0, struck: 0, echoes: [] });
    this.onCut = this.onEcho = null;
  }
  get busy() { return this.st !== "idle"; }
  /** Dashes left to ask for. */
  get left() { return this.st === "sheathe" || this.st === "rest" ? 0 : MAX - this.asked; }
  get shake() {
    if (this.shakeT <= 0) return [0, 0];
    const f = Math.floor(this.t * 40), k = this.amp * Math.min(1, this.shakeT / 0.16);
    return [Math.round(Math.sin(f * 2.4) * k), Math.round(Math.cos(f * 3.7) * k * 0.7)];
  }
  aim(x, y) { this.ax = Math.sign(x); this.ay = Math.sign(y); }
  press() {
    if (this.st === "sheathe" || this.st === "rest" || this.asked >= MAX) return false;
    this.asked++;
    if (this.st === "idle") { this.go("form"); this.dashes = []; this.done = 0; this.struck = 0; }
    return true;
  }
  go(st) { this.st = st; this.s = 0; }
  jolt(amp, s) { this.amp = amp; this.shakeT = s; }
  dir() {
    if (this.lock) { const [x, y] = this.lock; if (x) this.face = Math.sign(x); return [x, y]; }
    let x = this.ax, y = this.ay;
    if (y > 0 && this.y > -8) y = 0; // nowhere to go but the floor
    if (!x && !y) x = this.face;
    const l = Math.hypot(x, y);
    return [x / l, y / l];
  }
  dash() {
    const [dx, dy] = this.dir(), b = this.b;
    let L = this.reach ?? REACH; // stop at the edges, not through them
    if (dx > 0) L = Math.min(L, (b.x1 - this.x) / dx); if (dx < 0) L = Math.min(L, (b.x0 - this.x) / dx);
    if (dy < 0) L = Math.min(L, (b.y0 - this.y) / dy); if (dy > 0) L = Math.min(L, -this.y / dy);
    L = Math.max(L, 0);
    if (dx) this.face = Math.sign(dx);
    const d = { ax: this.x, ay: this.y, bx: this.x + dx * L, by: Math.min(0, this.y + dy * L), dx, dy, L, n: this.done + 1, at: this.t, up: this.done % 2 ? -1 : 1 };
    this.dashes.push(d);
    this.done++;
    this.go("dash");
    this.jolt(1.5 + this.done * 0.5, 0.14);
    const R = this.R;
    // a kick of dust, and that's all
    if (this.y > -1) for (let i = 0; i < 9; i++) this.ps.spawn(P.DUST, this.x - dx * R.range(0, 12), -R.range(0, 4), -dx * R.range(20, 90) + R.range(-15, 15), R.range(-26, -4), R.range(0.25, 0.55), hex("#9a94a8"), R.range(2, 4));
  }
  arrive() {
    const d = this.dashes[this.dashes.length - 1];
    this.x = d.bx; this.y = d.by; this.vy = 0;
    this.go("after");
    if (this.onCut?.(d)) this.stop = 0.06; // it bites: everything holds for a moment
  }
  update(dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.t += dt; this.s += dt;
    const s = this.s, air = this.y < -0.5;
    let want = STAND, rate = 16, dark = 0;
    if (this.st === "idle") {
      this.vx = this.ax * WALK;
      if (this.ax) { this.face = this.ax; this.step += dt * 9; want = WALKS[Math.floor(this.step) & 3]; rate = 30; }
      this.x = clamp(this.x + this.vx * dt, this.b.x0, this.b.x1);
      this.fall(dt);
      this.sword = Math.max(0, this.sword - dt * 4);
    } else if (this.st === "form") {
      this.sword = 1; want = IAI; rate = 13; dark = 0.2 * clamp(s / FORM);
      if (this.ax) this.face = this.ax;
      if (s >= FORM) this.go("ready");
    } else if (this.st === "ready") {
      want = LOW; dark = 0.38; rate = this.done ? 60 : 15;
      if (this.ax) this.face = this.ax;
      if (s >= (this.quick ? 0.02 : this.done ? READY2 : READY1)) this.dash();
    } else if (this.st === "dash") {
      const d = this.dashes[this.dashes.length - 1], u = clamp(s / DASH);
      this.x = lerp(d.ax, d.bx, u); this.y = lerp(d.ay, d.by, u); this.q = GO; want = GO; dark = 0.42;
      if (s >= DASH) this.arrive();
    } else if (this.st === "after") {
      want = air ? AIR : CUT; rate = 60; dark = 0.36 * (1 - s / WINDOW) + 0.08;
      if (air) { this.vy = 26 * s; this.y = Math.min(0, this.y + this.vy * dt); } // he hangs there while the chain is open
      if (this.asked > this.done && s >= 0.12) this.go("ready");
      else if (s >= (this.done >= MAX ? 0.26 : WINDOW)) this.go("sheathe");
    } else if (this.st === "sheathe") {
      this.fall(dt);
      dark = 0.26; want = IAI; rate = 9;
      if (this.y > -0.5 && s > 0.34) { // home. The click, and then the cuts are seen again
        this.clickAt = this.t; this.go("rest");
        this.echoes = this.dashes.map((d, i) => ({ ...d, at: this.t + 0.14 + i * 0.07, hit: false }));
      }
    } else if (this.st === "rest") {
      want = IAI; dark = 0.3 * (1 - smooth(0.2, 0.65, s));
      if (s > 0.85) { this.asked = 0; this.go("idle"); }
    }
    for (const h of this.echoes) if (!h.hit && this.t >= h.at) {
      h.hit = true;
      this.jolt(1.5, 0.12);
      this.onEcho?.(h);
    }
    if (this.st !== "dash") this.q = rate > 50 ? { ...want } : lerpPose(this.q, want, 1 - Math.exp(-rate * dt));
    this.dark += (dark - this.dark) * (1 - Math.exp(-14 * dt));
    this.ps.update(dt); this.lights.update(dt);
    this.dashes = this.dashes.filter((d) => this.busy || this.t - d.at < 2);
    this.echoes = this.echoes.filter((h) => this.t - h.at < 0.7);
  }
  fall(dt) {
    if (this.y >= 0) { this.y = 0; this.vy = 0; return; }
    this.vy += G * dt; this.y += this.vy * dt;
    if (this.y >= 0) { this.y = 0; this.vy = 0; for (let i = 0; i < 8; i++) this.ps.spawn(P.DUST, this.x + this.R.range(-8, 8), -1, this.R.range(-50, 50), this.R.range(-14, -2), this.R.range(0.25, 0.5), hex("#b8a890"), this.R.range(2, 4)); }
  }

  // ---- drawing. p's origin is the middle of the floor
  drawBack(p, area = [-OX, -OY, W, H]) {
    const [x0, y0, w, h] = area, k = this.dark;
    if (k > 0.01) for (let y = y0; y < y0 + h; y++) { const c = y < 0 ? hex("#05040a") : hex("#080508"), a = k * (0.75 + 0.25 * (Math.floor((-y / 150) * 6) / 6)); for (let x = x0; x < x0 + w; x++) p.blend(x, y, c, clamp(a)); }
  }
  at(p, x, y, face, fn) { // draw in the body's own space
    const tx = p.tx, ty = p.ty, fx = p.fx;
    p.tx = Math.round(p.toX(x, y)); p.ty = Math.round(p.toY(x, y)); p.fx = fx * face;
    fn();
    p.tx = tx; p.ty = ty; p.fx = fx;
  }
  draw(p) {
    const C = this.C, t = this.t, s = this.s, st = this.st, col = { lac: hex("#1c1a2c"), lacL: hex("#5a5680"), wrap: hex("#3c4258") };
    // the way he'll go, while he can still change his mind
    if ((st === "form" || st === "ready" || (st === "after" && this.done < MAX && s > 0.1)) && this.showBody && !this.quick) {
      const [dx, dy] = this.dir(), a = st === "after" ? 0.4 : 0.9;
      for (let i = 22; i < 62; i += 4) p.dot(this.x + dx * i, this.y - 18 + dy * i, C[(i + Math.floor(t * 40)) % 12 < 5 ? 5 : 3], a * (1 - i / 90));
      const ex = this.x + dx * 64, ey = this.y - 18 + dy * 64;
      for (let i = 0; i < 5; i++) for (const q of [-1, 1]) p.dot(ex - dx * i - dy * q * i, ey - dy * i + dx * q * i, C[4], a);
    }
    // the path of each cut
    for (const d of this.dashes) {
      const u = t - d.at, on = d === this.dashes[this.dashes.length - 1] && st === "dash" ? clamp(s / DASH) : 1, v = Math.max(0, u - DASH);
      if (u > 0.62 || d.L < 2) continue;
      const tail = smooth(0.1, 0.55, u), age = clamp(u / 0.62);
      path(p, d, C, { head: on, tail, wide: 8 * (1 - age * 0.75), age });
      // a hair's breadth beside it, a beat behind
      if (on === 1) path(p, d, C, { head: 1, tail: smooth(0.05, 0.4, u), wide: 0.4, age: 0.75, bow: -5, over: 12, a: 0.8 * (1 - age) });
      if (on === 1) arc(p, d, d.dx ? Math.sign(d.dx) : this.face, C, v);
    }
    // and after the click, all of them once more, thin and still
    for (const h of this.echoes) {
      const u = t - h.at;
      if (u < 0 || u > 0.4) continue;
      path(p, h, C, { head: ease.outExpo(clamp(u / 0.07)), tail: smooth(0.12, 0.4, u), wide: 2.6 * (1 - u / 0.4), age: u, over: 46, bow: 7 });
    }
    if (this.showBody) this.at(p, this.x, this.y, this.face, () => this.figure(p, col));
    this.ps.draw(p); this.lights.draw(p);
    // how many are asked for, and gone
    if (st !== "idle" && st !== "rest" && this.showBody && !this.quick) for (let i = 0; i < MAX; i++) {
      const x = this.x - 9 + i * 8, y = this.y - 52, on = i < this.done, c = on ? C[2] : i < this.asked ? WHITE : hex("#4a4458");
      for (const [a, b] of [[4, 0], [3, 1], [2, 2], [1, 3], [0, 4]]) p.px(x + a, y + b, c);
    }
  }
  figure(p, col) {
    const C = this.C, q = this.q, st = this.st, s = this.s, cr = q.crouch ?? 0, ln = q.lean ?? 0, r = posed(q);
    for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);
    if (this.sword <= 0) return;
    const hx = 4 + ln * 0.35, hy = -20 + cr * 0.6, a = -0.26 - (st === "ready" ? 0.1 : 0), f = this.sword, k = st === "form" ? smooth(0, FORM * 0.9, s) : 1;
    const out = st === "dash" || st === "after" || (st === "sheathe" && s < 0.12), S = saya(p, hx, hy, out ? a + 0.1 : a, k, col, f);
    const hand = () => { const hd = handOf(q); if (hd) for (let i = 0; i < hd.n; i++) p.px(hd.xs[i], hd.ys[i], hd.color[i]); };
    if (out) {
      const j = skeleton(q).joints.handN, d = this.dashes[this.dashes.length - 1], an = d ? Math.atan2(d.dy, Math.abs(d.dx) || 0.35) * 0.7 - 0.25 : -0.3;
      const B = blade(p, j[0], j[1], an, 32, col, f);
      p.glowLine(...B(5, 0), ...B(34, -4), 6, C[3], 0.25);
      hand();
    } else {
      // going home, the hilt slides down onto the mouth
      const gap = st === "sheathe" ? 13 * (1 - smooth(0.12, 0.34, s)) : st === "ready" ? 1.6 : 0;
      if (gap > 0.4) for (let i = 0; i <= gap + 0.5; i += 0.4) for (const kk of [-0.8, 0, 0.8]) p.px(...S.P(i, kk), WHITE);
      tsuka(p, along(...S.P(gap, 0), a), S.end, S.hot, col, f);
      if (k < 1) { const [x, y] = S.P(S.end, 0); p.glow(x, y, 24, C[3], 0.5); p.glow(x, y, 7, WHITE, 0.6); }
      if (st !== "idle") hand();
      const cl = this.t - this.clickAt, [gx, gy] = S.P(1, 0);
      if (cl < 0.3) sparkle(p, gx, gy, 14 * ease.outBack(clamp(cl / 0.06)) * (1 - smooth(0.08, 0.3, cl)), WHITE, C[3], 0.9);
      if (st === "ready" && !this.done && s < 0.2) sparkle(p, gx, gy, 9 * (1 - s / 0.2), WHITE, C[3], 0.7);
    }
  }
}

// ---- on its own: a routine
export function create(o) {
  const m = new IaidoDash({ ...o, x: -70 }), D = meta.duration;
  let t = 0, n = 0;
  return {
    update(dt) {
      t += dt;
      if (t > 0.35 && n < o.dirs.length && (n === 0 || (m.st === "after" && m.s > 0.2 && m.asked === m.done))) { m.press(); n++; }
      if (n) m.aim(...o.dirs[n - 1]);
      if (m.st === "rest" || m.st === "sheathe" || m.st === "idle") m.aim(0, 0);
      m.update(dt);
    },
    drawBack(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.drawBack(p); },
    draw(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.draw(p); },
  };
}
