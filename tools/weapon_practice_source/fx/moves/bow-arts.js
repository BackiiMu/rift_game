// Five things to do with a bow, shown the way the draw-cuts are: a body, an arrow, and the path it leaves.
//
//   const b = new BowArts({ x: 0, y: 0, bounds: { x0: -230, x1: 230, y0: -140 } });
//   b.skill = "charge";              // "charge" | "backstep" | "ricochet" | "rain" | "still"
//   b.aim(1, -1); b.press(); b.release();   // hold to charge; tap again to chain or to hang another arrow
//   b.update(dt); b.drawBack(p); b.draw(p);
//   b.touch = (arrow) => target | null;     // has it hit something? called as each arrow moves; target.pass lets it fly on
//   b.marks = () => [{ x, y, ref }];        // what a ricochet may turn towards
//   b.skill = "bcombo";              // or all of it at once: tap to shoot, up to kick them into the air, down to slide under
//   b.alt();                                // (or, in the air, to nail them down), hold to charge, alt to spring back shooting
//   b.strike = (hit) => number;             // the kick and the slide, as for the spear
//   b.frozen                                // true while time stands still: hold your own things too
//
// The module on its own plays the hanging volley.
import { Particles, P, Rng, fit, hex, clamp, lerp, smooth, ease, sparkle, lerpPose, posed, skeleton, WHITE, READY, STAND, TAU } from "../../core/index.js";

const W = 320, H = 180, OX = 100, OY = 150;
export const meta = {
  name: "Hanging volley",
  desc: "Time stops; every arrow he looses hangs in the air where it left the string, until he lowers his hand and they all go at once.",
  tags: ["bow", "arrow", "volley", "time stop", "ranged", "trail", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 3.6, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 4 },
};

export const LEVELS = [0, 0.45, 1.05]; // seconds held for each charge
export const HANG = 10, HANG_TIME = 3.2, HOPS = 3;
const WALK = 82, G = 900;
const REST = { ...READY, weapon: "bow", sa: -0.5, crouch: 1, fx: 11, fy: -19, bx: 5, by: -16, ffx: 4, fbx: -4 };
const WALKS = [[5, -5, 0, 0], [0, 1, -6, 0], [-5, 6, 0, 0], [1, 0, 0, -6]].map(([ffx, fbx, a, b]) => ({ ...REST, ffx, fbx, ...(a ? { ffy: a } : {}), ...(b ? { fby: b } : {}) }));
const HANDDOWN = { ...REST, crouch: 2, fx: 13, fy: -24, sa: -0.2, bx: 12, by: -13, ffx: 9, fbx: -8 };
// drawn (u: 0..1) along the angle a, measured from the way he faces
function aimPose(a, u, extra) {
  const c = Math.cos(a), s = Math.sin(a), k = lerp(3, -9, u);
  return { ...REST, crouch: 3 + u, lean: -2 * c * u - 3 * Math.max(0, -s), fx: 3 + 15 * c, fy: -28 + 15 * s, sa: a, bx: 3 + k * c, by: -28 + k * s, nocked: true, pull: u > 0.15, ffx: 11, fbx: -9, ...extra };
}
const loosed = (a) => ({ ...aimPose(a, 1), nocked: false, pull: false, bx: 3 - 11 * Math.cos(a), by: -31 - 11 * Math.sin(a), lean: 2 });

export class BowArts {
  constructor(o = {}) {
    this.C = fit(o.palette ?? meta.options.palette, 6);
    this.R = new Rng(o.seed ?? 4);
    this.b = { x0: -146, x1: 146, y0: -140, ...(o.bounds ?? {}) };
    this.ps = new Particles({ rng: this.R, ground: () => 0, sparks: ["#ffffff", "#e4edf8", "#b7cbe4", "#7f9ac2"] });
    Object.assign(this, { skill: "charge", x: o.x ?? 0, y: 0, vx: 0, vy: 0, face: 1, ax: 0, ay: 0, st: "idle", s: 0, t: 0, asked: 0, done: 0, held: false, level: 0, lvAt: -9, arrows: [], q: { ...REST }, dark: 0, shakeT: 0, amp: 0, stop: 0, step: 0, a: 0, rain: null, hangT: 0, gap: 0, queue: 0, rings: [], arcs: [], buf: null, heldT: 0, n: 0, hops: 0, rise: 0, last: -9, rest: 0, seen: new Set(), fan: null });
    this.touch = () => null;
    this.strike = () => 0;
    this.marks = () => [];
  }
  get busy() { return this.st !== "idle" || this.y < -1; }
  get frozen() { return this.st === "still"; }
  get shake() {
    if (this.shakeT <= 0) return [0, 0];
    const f = Math.floor(this.t * 40), k = this.amp * Math.min(1, this.shakeT / 0.14);
    return [Math.round(Math.sin(f * 2.4) * k), Math.round(Math.cos(f * 3.7) * k * 0.7)];
  }
  /** What to show on a counter: { n, max }. */
  get gauge() {
    if (this.skill === "charge") return { n: this.st === "charge" ? this.level + 1 : 0, max: 3 };
    if (this.skill === "bcombo") return { n: this.st === "charge" ? this.level + 1 : 4 - this.n, max: 4 };
    if (this.skill === "backstep") return { n: HOPS - this.asked, max: HOPS };
    if (this.skill === "still") return { n: this.st === "still" ? HANG - this.done : this.st === "idle" ? HANG : 0, max: HANG };
    return { n: this.busy || (this.skill === "rain" && this.rain) ? 0 : 1, max: 1 };
  }
  aim(x, y) { this.ax = Math.sign(x); this.ay = Math.sign(y); }
  go(st) { this.st = st; this.s = 0; }
  jolt(a, s) { this.amp = a; this.shakeT = s; }
  press() {
    this.held = true; this.heldT = 0;
    const k = this.skill;
    if (k === "bcombo") { this.buf = { k: "hit", x: this.ax, y: this.ay, t: this.t }; return true; }
    if (this.st === "idle") {
      this.asked = 1; this.done = 0; this.level = 0;
      if (k === "charge") this.go("charge");
      else if (k === "backstep") this.hop();
      else if (k === "ricochet") this.go("nock");
      else if (k === "rain") { if (this.rain) return false; this.go("nock"); }
      else if (k === "still") { this.go("still"); this.queue = 1; this.gap = 0.12; this.rings.push({ x: this.x, y: -26, t: this.t }); }
      return true;
    }
    if ((this.st === "hop" || this.st === "land") && this.asked < HOPS) { this.asked++; return true; }
    if (this.st === "still" && this.done + this.queue < HANG) { this.queue++; return true; }
    return false;
  }
  release() { this.held = false; }
  alt() { if (this.skill === "bcombo") this.buf = { k: "back", x: this.ax, y: this.ay, t: this.t }; }

  // ---- the string
  foe(range = 230) { // who he's shooting at: whoever is in the air, then whoever it was, then whoever is nearest
    let best = null, bs = Infinity;
    for (const m of this.marks()) {
      if (m.ref?.pass) continue;
      const d = Math.hypot(m.x - this.x, (m.y + 27 - this.y) * 0.7), k = d - (m.y < -36 ? 130 : 0) - (m.ref === this.mark && this.t - this.markT < 1.4 ? 110 : 0);
      if (d < range && k < bs) { bs = k; best = m; }
    }
    if (best) { this.mark = best.ref; this.markT = this.t; }
    return best;
  }
  at(f) { return f ? clamp(Math.atan2(f.y - (this.y - 28), Math.max(18, Math.abs(f.x - this.x))), -1.25, 1.1) : 0; }
  snap(fan) { this.fan = { wind: 0.075, rest: 0.3, v: 900, wide: 2.2, ...fan }; this.shot = false; this.go("snap"); }
  next() {
    const b = this.buf;
    if (!b || this.t - b.t > 0.5) { this.buf = null; return false; }
    this.buf = null; this.rest = 0;
    const f = this.foe(), air = this.y < -2;
    if (b.x) this.face = b.x; else if (f && Math.abs(f.x - this.x) > 3) this.face = Math.sign(f.x - this.x);
    if (b.k === "back") { // away, one more arrow every time
      if (air && this.hops > 2) return false;
      const { ax, ay } = this; this.ax = b.x; this.ay = 0; this.done = Math.min(2, this.hops++); this.asked = 0; this.hop(); this.ax = ax; this.ay = ay; if (air) this.vy = -120;
      this.ha = f && Math.sign(f.x - this.x) === this.face ? this.at(f) : 0.2;
      return true;
    }
    if (b.y < 0 && this.rise < 2) { this.rise++; this.seen = new Set(); this.did = false; const d = f ? f.x - this.face * 24 - this.x : 0; this.kx = Math.abs(d) < 95 ? d : 0; this.go("kick"); return true; }
    if (air) {
      if (b.y > 0) this.snap({ a: f && Math.abs(f.x - this.x) < 90 ? clamp(this.at(f) + 0.25, 0.7, 1.25) : 0.95, n: 5, gap: 0.13, wind: 0.1, down: true });
      else this.snap({ a: b.x && !f ? 0.1 : this.at(f), n: 3, gap: 0.07 });
      return true;
    }
    if (b.y > 0) { this.seen = new Set(); this.shot = false; this.go("slide"); return true; }
    this.n = this.t - this.last < 0.9 ? (this.n + 1) % 4 : 0;
    const a = f && f.y < -45 ? this.at(f) : 0;
    this.snap([{ n: 1 }, { n: 2, gap: 0.08 }, { n: 3, gap: 0.15 }, { n: 1, wind: 0.24, rest: 0.62, heavy: true }].map((q) => ({ gap: 0, a, ...q }))[this.n]);
    return true;
  }
  dir() {
    let x = this.ax, y = this.ay;
    if (y > 0 && this.y > -4) y = 0;
    if (!x && !y) x = this.face;
    if (x) this.face = x;
    const l = Math.hypot(x, y);
    return [x / l, y / l];
  }
  // where the arrow leaves the string for a direction
  nock(dx, dy) { return [this.x + this.face * 3 + dx * 20, this.y - 28 + dy * 20]; }
  shoot(dx, dy, v, o = {}) {
    const [x, y] = o.from ?? this.nock(dx, dy);
    const a = { x, y, vx: dx * v, vy: dy * v, an: Math.atan2(dy, dx), g: 0, pierce: 0, bounce: 0, wide: 1.4, keep: 0.35, at: this.t, pts: [[x, y, this.t]], hit: new Set(), stuck: 0, on: null, hang: null, ...o };
    this.arrows.push(a);
    return a;
  }
  hop() {
    let x = this.ax, up = this.ay < 0;
    if (!x && !up) x = -this.face; // away from what he's facing
    if (x) this.face = -x;
    this.hx = x * (up ? 150 : 205); this.vy = up ? -330 : -215; this.shot = false;
    this.go("hop");
    for (let i = 0; i < 8; i++) this.ps.spawn(P.DUST, this.x, -1, -x * this.R.range(20, 90), this.R.range(-24, -4), this.R.range(0.25, 0.5), hex("#9a94a8"), this.R.range(2, 4));
  }
  update(dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.t += dt; this.s += dt;
    if (this.held) this.heldT += dt;
    const combo = this.skill === "bcombo", s = this.s, R = this.R, st = this.st;
    let want = REST, rate = 18, dark = 0;
    if (st === "idle") {
      if (this.ax) { this.face = this.ax; this.step += dt * 9; want = WALKS[Math.floor(this.step) & 3]; rate = 30; }
      this.x = clamp(this.x + this.ax * WALK * dt, this.b.x0, this.b.x1);
      if (this.y >= 0) { this.rise = 0; if ((this.rest += dt) > 0.4) { this.hops = 0; this.n = 0; } }
      if (combo && !this.next() && this.held && this.heldT > 0.3 && this.y >= 0) { this.level = 0; this.go("charge"); }
    } else if (st === "kick") { // over backwards, and what's in front goes up with him
      const u = clamp((s - 0.07) / 0.12); dark = 0.18;
      want = s < 0.07 ? { ...REST, crouch: 10, lean: 6, ffx: 8, fbx: -9 } : u < 1 ? { ...REST, crouch: 1, lean: -13, ffx: 8 + 12 * Math.sin(Math.PI * u), ffy: -6 - 26 * u, fbx: -4, fby: -3, fx: 4, fy: -15, bx: -9, by: -18 } : { ...REST, crouch: 5, lean: -4, ffx: 7, ffy: -11, fbx: -5, fby: -9 }; rate = 60;
      if (s < 0.07) this.x = clamp(this.x + (this.kx * dt) / 0.07, this.b.x0, this.b.x1); // a step in
      if (s >= 0.07 && !this.did) {
        this.did = true; this.vy = this.rise > 1 ? -285 : -350; this.y = Math.min(this.y, -2);
        this.arcs.push({ x: this.x + this.face * 4, y: this.y - 20, f: this.face, t: this.t });
        for (let i = 0; i < 8; i++) this.ps.spawn(P.DUST, this.x, Math.min(-1, this.y), R.range(-70, 70), R.range(-24, -3), R.range(0.25, 0.5), hex("#9a94a8"), R.range(2, 4));
        if (this.strike({ x0: this.x, y0: this.y - 12, x1: this.x + this.face * 34, y1: this.y - 42, r: 20, push: this.face * 0.5, lift: this.rise > 1 ? 280 : 350, down: false, seen: this.seen })) { this.stop = 0.06; this.jolt(2.5, 0.14); }
      }
      if (this.did) { this.vy += G * dt; this.y = Math.min(-0.5, this.y + this.vy * dt); this.x = clamp(this.x - this.face * 34 * dt, this.b.x0, this.b.x1); }
      if (s > 0.26 && !this.next() && s > 0.34) this.go("idle");
    } else if (st === "slide") { // under them, tripping them up, and back to shoot from behind
      const f = this.face; dark = 0.16; rate = 60;
      if (!this.shot) {
        want = { ...REST, crouch: 15, lean: -13, ffx: 21, fbx: -3, fx: 10, fy: -13, bx: -10, by: -6 };
        this.x = clamp(this.x + f * 390 * (1 - s * 1.7) * dt, this.b.x0, this.b.x1);
        if (R.chance(dt * 80)) this.ps.spawn(P.DUST, this.x + f * 14, -1, -f * R.range(10, 70), R.range(-22, -4), 0.4, hex("#9a94a8"), 3);
        if (this.strike({ x0: this.x, y0: -8, x1: this.x + f * 22, y1: -8, r: 4, push: f * -0.8, lift: 285, down: false, seen: this.seen })) this.stop = 0.04;
        if (s > 0.27) { const m = this.foe(); if (m) this.face = Math.sign(m.x - this.x) || f; this.shot = true; this.snap({ a: this.at(m), n: 2, gap: 0.09, low: true }); }
      }
    } else if (st === "charge") {
      const [dx, dy] = this.dir(); this.a = Math.atan2(dy, Math.abs(dx));
      want = aimPose(this.a, smooth(0, 0.35, s)); rate = 26; dark = 0.3 * smooth(0.3, 1, s);
      const lv = s >= LEVELS[2] ? 2 : s >= LEVELS[1] ? 1 : 0;
      if (lv > this.level) { this.level = lv; this.lvAt = this.t; }
      if (s > 0.35 && R.chance(dt * (lv === 2 ? 60 : 34))) { const [tx, ty] = this.nock(dx, dy), g = R.range(0, TAU), d = R.range(18, 40); this.ps.spawn(P.STREAK, tx + Math.cos(g) * d, ty + Math.sin(g) * d, -Math.cos(g) * d * 2.6, -Math.sin(g) * d * 2.6, 0.28, this.C[4]); }
      if (!this.held && s > 0.16) {
        const v = [560, 860, 1500][lv];
        this.shoot(dx, dy, v, { g: [260, 60, 0][lv], pierce: [0, 3, 99][lv], wide: [1.4, 2.6, 7][lv], keep: [0.3, 0.4, 0.6][lv], lv });
        this.vx = -dx * [0, 50, 190][lv]; this.jolt([0, 1.5, 4][lv], 0.2);
        if (lv === 2) { this.stop = 0.05; const [x, y] = this.nock(dx, dy); this.rings.push({ x, y, t: this.t, dx, dy }); }
        this.go("loose");
      }
    } else if (st === "loose") {
      want = loosed(this.a); rate = 60; dark = 0.2 * (1 - s / 0.36);
      this.x = clamp(this.x + this.vx * dt, this.b.x0, this.b.x1); this.vx *= Math.exp(-7 * dt);
      if (Math.abs(this.vx) > 40 && R.chance(dt * 50)) this.ps.spawn(P.DUST, this.x, -1, this.vx * 0.3, R.range(-16, -4), 0.35, hex("#9a94a8"), 3);
      if (combo && s > 0.16 && this.next()) { /* on */ } else if (s > 0.36) this.go("idle");
    } else if (st === "hop") {
      this.vy += G * dt; this.y = Math.min(0, this.y + this.vy * dt); this.x = clamp(this.x + this.hx * dt, this.b.x0, this.b.x1);
      const ha = combo ? this.ha : 0.24;
      this.a = ha; want = this.shot ? loosed(this.a) : aimPose(this.a, clamp(s / 0.13)); rate = 60;
      Object.assign(want, { ffx: 8, ffy: -9, fbx: -8, fby: -6 });
      if (!this.shot && s > 0.17) { // one more arrow with each step
        this.shot = true; this.done++;
        for (let i = 0; i < this.done; i++) { const g = ha + (i - (this.done - 1) / 2) * 0.17; this.shoot(this.face * Math.cos(g), Math.sin(g), 760, { from: this.nock(this.face * Math.cos(ha), Math.sin(ha)), g: 60, wide: 2, keep: 0.36 }); }
      }
      if (combo && this.shot && s > 0.27 && this.next()) { /* on */ } else if (this.y >= 0 && s > 0.1) { this.y = 0; this.vy = 0; this.go("land"); for (let i = 0; i < 7; i++) this.ps.spawn(P.DUST, this.x, -1, Math.sign(this.hx) * R.range(10, 80), R.range(-18, -3), R.range(0.25, 0.5), hex("#9a94a8"), R.range(2, 4)); }
    } else if (st === "snap") { // a fan of arrows, loosed at once; in the air he hangs on it
      const f = this.fan; this.a = f.a; want = this.shot ? loosed(f.a) : aimPose(f.a, clamp(s / Math.min(0.07, f.wind ?? 0.07)) * (f.heavy ? smooth(0, 0.2, s) : 1)); rate = 60; dark = f.heavy ? 0.34 : 0.16;
      if (f.low) Object.assign(want, { crouch: 10, ffx: 14, fbx: -13 });
      if (this.y < -1) { Object.assign(want, { ffx: 8, ffy: -9, fbx: -8, fby: -6 }); if (f.down && this.shot) this.vy += G * dt; else this.vy = 16; this.y = Math.min(-2, this.y + this.vy * dt); }
      if (this.vx && f.heavy) { this.x = clamp(this.x + this.vx * dt, this.b.x0, this.b.x1); this.vx *= Math.exp(-7 * dt); }
      if (f.heavy && !this.shot && R.chance(dt * 70)) { const g = R.range(0, TAU), d = R.range(16, 36), [tx, ty] = this.nock(this.face * Math.cos(f.a), Math.sin(f.a)); this.ps.spawn(P.STREAK, tx + Math.cos(g) * d, ty + Math.sin(g) * d, -Math.cos(g) * d * 3, -Math.sin(g) * d * 3, 0.24, this.C[4]); }
      if (!this.shot && s > (f.wind ?? 0.085)) {
        this.shot = true; this.last = this.t; this.jolt(f.heavy ? 4 : 1.5, f.heavy ? 0.2 : 0.1);
        if (f.down) this.vy = -130; // it pushes him up
        if (f.heavy) { this.vx = -this.face * 170; const c = this.face * Math.cos(f.a), n = Math.sin(f.a), [x, y] = this.nock(c, n); this.rings.push({ x, y, t: this.t, dx: c, dy: n }); this.shoot(c, n, 1500, { pierce: 99, wide: 7, keep: 0.6, lv: 2, lift: 200 }); }
        else
        for (let i = 0; i < f.n; i++) { const g = f.a + (i - (f.n - 1) / 2) * f.gap; this.shoot(this.face * Math.cos(g), Math.sin(g), 900, { from: this.nock(this.face * Math.cos(f.a), Math.sin(f.a)), pierce: 1, wide: 2.2, keep: 0.36, down: f.down }); }
        if (this.y > -1) this.x = clamp(this.x - this.face * 5, this.b.x0, this.b.x1);
      }
      if (combo && this.shot && this.held && this.heldT > 0.3 && this.y > -1 && !f.heavy) { this.level = 0; this.buf = null; this.go("charge"); }
      else if (combo && this.shot && s > (f.heavy ? 0.44 : f.wind + 0.09) && this.next()) { /* on */ }
      else if (s > (f.rest ?? 0.34)) { this.vx = 0; this.go("idle"); }
    } else if (st === "land") {
      want = { ...loosed(0), crouch: 8, lean: 5 }; rate = 60;
      if (combo) { if (s > 0.05 && !this.next() && s > 0.28) this.go("idle"); }
      else if (this.asked > this.done && s > 0.05) this.hop();
      else if (s > 0.34) this.go("idle");
    } else if (st === "nock") {
      const up = this.skill === "rain", [dx, dy] = up ? [this.face * 0.2, -0.98] : this.dir(), T = up ? 0.42 : 0.24;
      if (up && this.ax) this.face = this.ax;
      this.a = Math.atan2(dy, Math.abs(dx)); want = aimPose(this.a, smooth(0, T * 0.8, s)); rate = 30; dark = 0.16;
      if (s > T) {
        if (up) { this.shoot(dx, dy, 900, { wide: 3, keep: 0.5, sky: true }); this.rain = { x: clamp(this.x + this.face * 104, this.b.x0 + 30, this.b.x1 - 30), t: 0, n: 0, falling: false }; this.go("call"); }
        else { this.shoot(dx, dy, 700, { bounce: 8, pierce: 99, wide: 2, keep: 1.5, rico: true }); this.go("loose"); }
      }
    } else if (st === "call") { // the sky's turn: he can still move where it will land
      want = s < 0.3 ? loosed(this.a) : HANDDOWN; rate = 14; dark = 0.3;
      if (this.ax) this.rain.x = clamp(this.rain.x + this.ax * 190 * dt, this.b.x0 + 10, this.b.x1 - 10);
      if (s > 0.8) this.go("idle");
    } else if (st === "still") {
      const [dx, dy] = this.dir(); this.a = Math.atan2(dy, Math.abs(dx)); dark = 0.5;
      want = this.gap > 0.07 ? loosed(this.a) : aimPose(this.a, 1); rate = 60;
      this.gap -= dt;
      if (this.held && this.queue === 0 && s > 0.35 && this.done < HANG) this.queue = 1;
      if (this.queue > 0 && this.gap <= 0) {
        this.queue--; const n = this.done++, off = (((n * 0.618) % 1) - 0.5) * 46, far = 26 + ((n * 0.382) % 1) * 34, [x, y] = this.nock(dx, dy);
        this.shoot(dx, dy, 0, { from: [x, y], hang: { x: x + dx * far - dy * off, y: Math.min(-5, y + dy * far + dx * off * Math.sign(dx || 1)), x0: x, y0: y, s: 0 }, dx, dy, wide: 2.4, keep: 0.5 });
        this.gap = this.held ? 0.17 : 0.13;
      }
      if (s > HANG_TIME || (this.done >= HANG && this.gap <= -0.12)) { this.go("drop"); this.held = false; }
    } else if (st === "drop") {
      want = HANDDOWN; rate = 34; dark = 0.5;
      if (s > 0.2) {
        this.arrows.filter((a) => a.hang).forEach((a, i) => { a.wait = i * 0.018; });
        this.jolt(3, 0.3); this.go("away");
      }
    } else if (st === "away") { want = HANDDOWN; dark = 0.3 * (1 - s / 0.5); if (s > 0.5) this.go("idle"); }

    if (this.y < 0 && (st === "idle" || st === "loose")) { this.vy += G * dt; this.y = Math.min(0, this.y + this.vy * dt); if (this.y >= 0) this.vy = 0; Object.assign(want = { ...want }, this.y < -2 ? { ffx: 7, ffy: -8, fbx: -8, fby: -5 } : {}); }
    this.q = rate > 50 ? { ...want } : lerpPose(this.q, want, 1 - Math.exp(-rate * dt));
    if (rate <= 50) { this.q.nocked = want.nocked; this.q.pull = want.pull; this.q.weapon = "bow"; }
    this.dark += (dark - this.dark) * (1 - Math.exp(-12 * dt));
    if (this.rain) this.pour(dt);
    for (const a of this.arrows) this.fly(a, dt);
    this.arrows = this.arrows.filter((a) => (a.gone ? this.t - a.gone < a.keep : !a.stuck || this.t - a.stuck < 1.9));
    this.arcs = this.arcs.filter((a) => this.t - a.t < 0.32);
    this.rings = this.rings.filter((r) => this.t - r.t < 0.7);
    if (!this.frozen) this.ps.update(dt); else this.ps.update(dt * 0.25);
  }
  pour(dt) {
    const r = this.rain; r.t += dt;
    if (r.t < 0.85) return;
    r.falling = true;
    const due = Math.min(64, Math.floor((r.t - 0.85) / 0.02));
    for (; r.n < due; r.n++) { const g = this.R.range(-1, 1), x = r.x + (g * Math.abs(g) * 0.45 + g * 0.55) * 58; this.shoot(0.1 * this.face / 1.005, 0.995, this.R.range(820, 1050), { from: [x - this.face * 16, this.b.y0 - 60 - this.R.range(0, 40)], wide: 1.6, keep: 0.22, rain: true }); }
    if (r.t > 0.85 + 64 * 0.02 + 0.25) this.rain = null;
  }
  fly(a, dt) {
    if (a.stuck || a.gone) return;
    if (a.hang) {
      const h = a.hang; h.s += dt;
      if (a.wait === undefined) { const u = ease.outCubic(clamp(h.s / 0.14)); a.x = lerp(h.x0, h.x, u); a.y = lerp(h.y0, h.y, u); return; }
      if ((a.wait -= dt) > 0) return;
      a.hang = null; a.vx = a.dx * 1150; a.vy = a.dy * 1150; a.pierce = 1; a.pts = [[a.x, a.y, this.t]];
    }
    const n = Math.max(1, Math.ceil((Math.hypot(a.vx, a.vy) * dt) / 6)), h = dt / n, b = this.b;
    for (let i = 0; i < n; i++) {
      a.vy += a.g * h; a.x += a.vx * h; a.y += a.vy * h; a.an = Math.atan2(a.vy, a.vx);
      const m = this.touch(a);
      if (m && !a.hit.has(m)) {
        a.hit.add(m);
        this.sparks(a, 5);
        if (a.rico) { if (!this.turn(a, m)) return this.end(a); continue; }
        if (a.lv === 2 && a.hit.size === 1) this.stop = 0.05;
        if (!m.pass && a.pierce-- <= 0) { a.stuck = this.t; a.on = m; a.pts.push([a.x, a.y, this.t]); return; }
      }
      const wall = a.x < b.x0 - 12 || a.x > b.x1 + 12, roof = a.y < b.y0, floor = a.y > -1;
      if (a.rico && (wall || roof || floor)) {
        a.x = clamp(a.x, b.x0 - 12, b.x1 + 12); a.y = clamp(a.y, b.y0, -1);
        if (wall) a.vx *= -1; if (roof || floor) a.vy *= -1;
        this.sparks(a, 7);
        if (!this.turn(a, null)) return this.end(a);
      } else if (floor) { a.y = this.R.range(-1, 2); a.stuck = this.t; a.pts.push([a.x, a.y, this.t]); if (this.R.chance(0.6)) this.ps.spawn(P.DUST, a.x, -1, this.R.range(-20, 20), this.R.range(-14, -3), 0.3, hex("#9a94a8"), 2.5); return; }
      else if (a.x < b.x0 - 170 || a.x > b.x1 + 170 || a.y < b.y0 - 120) return this.end(a);
    }
    a.pts.push([a.x, a.y, this.t]);
  }
  end(a) { a.pts.push([a.x, a.y, this.t]); a.gone = this.t; }
  // a ricochet spends a bounce, and turns towards the nearest thing it hasn't touched
  turn(a, from) {
    a.pts.push([a.x, a.y, this.t]);
    if (a.bounce-- <= 0) return false;
    let best = null, bd = 250;
    for (const m of this.marks()) if (!a.hit.has(m.ref) && m.ref !== from) { const d = Math.hypot(m.x - a.x, m.y - a.y); if (d < bd) { bd = d; best = m; } }
    const v = Math.hypot(a.vx, a.vy);
    if (best) { a.vx = ((best.x - a.x) / bd) * v; a.vy = ((best.y - a.y) / bd) * v; }
    else if (from) { const g = -this.R.range(0.5, 1.1), s = -Math.sign(a.vx || 1); a.vx = Math.cos(g) * s * v; a.vy = Math.sin(g) * v; }
    this.jolt(1, 0.08);
    return true;
  }
  sparks(a, n) { for (let i = 0; i < n; i++) { const g = Math.atan2(-a.vy, -a.vx) + this.R.range(-0.9, 0.9), v = this.R.range(50, 190); this.ps.spawn(P.SPARK, a.x, a.y, Math.cos(g) * v, Math.sin(g) * v, this.R.range(0.1, 0.28)); } }

  // ---- drawing
  drawBack(p, area = [-OX, -OY, W, H]) {
    const [x0, y0, w, h] = area, k = this.dark, C = this.C;
    if (k > 0.01) for (let y = y0; y < y0 + h; y++) { const c = y < 0 ? hex("#05040a") : hex("#080508"); for (let x = x0; x < x0 + w; x++) p.blend(x, y, c, k); }
    const r = this.rain;
    if (r) { // where it will come down
      const u = clamp(r.t / 0.85), a = r.falling ? 0.5 * (1 - clamp((r.t - 1.6) / 0.5)) : 0.9, rx = lerp(84, 60, ease.outCubic(u));
      for (let i = 0; i < 150; i++) { const g = (i / 150) * TAU + r.t; if (i % 5 < 3) p.dot(r.x + Math.cos(g) * rx, 4 + Math.sin(g) * 6, C[3], a); }
      for (let i = -rx * u; i <= rx * u; i += 3) p.dot(r.x + i, 4, C[2], a * 0.6);
    }
  }
  trail(p, a) {
    const C = this.C, pts = a.pts, T = a.keep, end = a.gone || a.stuck || this.t;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0, t0] = pts[i - 1], [x1, y1, t1] = pts[i], k0 = (this.t - t0) / T;
      if ((this.t - t1) / T >= 1) continue;
      const L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / (L || 1), ny = (x1 - x0) / (L || 1);
      for (let d = 0; d < L; d += 0.7) {
        const u = d / L, k = clamp(k0 + ((this.t - t1) / T - k0) * u);
        if (k >= 1) continue;
        const w = a.wide * (1 - k) * (a.lv === 2 ? smooth(0, 0.05, k) : 1) * 0.5, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
        for (let e = -w; e <= w + 0.01; e += 0.5) { const q = w ? Math.abs(e) / w : 0; p.dot(x + nx * e, y + ny * e, k < 0.35 && q < 0.5 ? WHITE : C[clamp(Math.round(5 - k * 3.4 - q), 1, 5)], 1.7 * (1 - k)); }
      }
      if (a.wide > 2.2 && i % 2 === 0) p.glow(x1, y1, 6 + a.wide * 2, C[3], 0.18 * (1 - clamp(k0)));
    }
  }
  arrow(p, a) {
    if (a.gone) return;
    const fade = a.stuck ? 1 - smooth(1.3, 1.85, this.t - a.stuck) : 1, c = Math.cos(a.an), s = Math.sin(a.an), sway = a.on?.theta ? Math.tan(a.on.theta) * -a.y * 0.8 : 0;
    const x = a.x + sway + (a.stuck ? c * 3 : 0), y = a.y + (a.stuck ? s * 3 : 0), quiver = a.stuck ? Math.sin((this.t - a.stuck) * 70) * 1.6 * Math.exp(-(this.t - a.stuck) * 9) : 0;
    for (let i = 0; i <= 14; i += 0.5) p.dot(x - c * i - s * quiver * (i / 14), y - s * i + c * quiver * (i / 14), i < 3 ? WHITE : i > 11 ? this.C[4] : hex("#a07a4c"), fade);
    for (const e of [-1, 1]) { p.dot(x - c * 2.4 - s * e, y - s * 2.4 + c * e, this.C[4], fade); p.dot(x - c * 13 - s * e * 1.4, y - s * 13 + c * e * 1.4, this.C[3], fade); p.dot(x - c * 12 - s * e * 1.2, y - s * 12 + c * e * 1.2, this.C[3], fade); }
    if (a.hang) p.glow(x, y, 7, this.C[4], 0.3 + 0.15 * Math.sin(this.t * 6 + a.x));
  }
  draw(p) {
    const C = this.C, st = this.st, t = this.t, s = this.s;
    for (const a of this.arrows) this.trail(p, a);
    for (const a of this.arcs) { // the kick
      const u = (t - a.t) / 0.32, head = ease.outCubic(clamp(u / 0.35)), tail = smooth(0.25, 1, u);
      for (let k = tail; k <= head; k += 0.006) { const v = (k - tail) / Math.max(0.01, head - tail), g = lerp(1.0, -1.9, k), w = 10 * (1 - u * 0.7) * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v), 1.7)), 0.7); for (let e = 0; e <= w; e += 0.5) p.dot(a.x + a.f * Math.cos(g) * (33 - e), a.y + Math.sin(g) * (33 - e), e < w * 0.3 && u < 0.6 ? WHITE : C[clamp(Math.round(5 - (e / (w || 1)) * 3 - u * 2), 1, 5)], 1.4 - u); }
    }
    for (const r of this.rings) {
      const u = (t - r.t) / 0.6, k = 1 - u;
      if (u >= 1) continue;
      if (r.dx !== undefined) { const rr = 26 * ease.outCubic(u); for (let i = 0; i < 90; i++) { const g = (i / 90) * TAU, A = Math.cos(g) * rr * 0.28, B = Math.sin(g) * rr; p.dot(r.x + r.dx * A - r.dy * B, r.y + r.dy * A + r.dx * B, C[4], k); } }
      else { const rr = 240 * ease.outCubic(u); for (let i = 0; i < rr * 4; i++) { const g = (i / (rr * 4)) * TAU; if (i % 3) p.dot(r.x + Math.cos(g) * rr, r.y + Math.sin(g) * rr, C[3], k * 0.8); } }
    }
    // him
    const r = posed(this.q), tx = p.tx, ty = p.ty, fx = p.fx;
    p.tx = Math.round(p.toX(this.x, this.y)); p.ty = Math.round(p.toY(this.x, this.y)); p.fx = fx * this.face;
    for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);
    p.tx = tx; p.ty = ty; p.fx = fx;
    for (const a of this.arrows) this.arrow(p, a);
    if (st === "charge" || st === "still" || (st === "nock" && this.skill !== "rain")) { // where it will go
      const c = Math.cos(this.a) * this.face, n = Math.sin(this.a), [x, y] = this.nock(c, n);
      for (let i = 12; i < 58; i += 4) p.dot(x + c * i, y + n * i, C[3], 0.9 - i / 80);
      if (st === "charge") {
        const lv = this.level, u = t - this.lvAt;
        if (lv) p.glow(x, y, 10 + lv * 6, C[4], 0.25 + 0.2 * lv);
        if (u < 0.3) { sparkle(p, x, y, (8 + lv * 4) * (1 - u / 0.3), WHITE, C[3], 0.6); const rr = 24 * (1 - u / 0.3); for (let i = 0; i < 60; i++) p.dot(x + Math.cos(i) * rr, y + Math.sin(i) * rr, C[4], 1); }
        for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) p.px(this.x - 9 + i * 7 + j, this.y - 54, i <= lv ? WHITE : hex("#4a4458"));
      }
      if (st === "still") { const u = 1 - s / HANG_TIME; for (let i = 0; i < 24; i++) p.px(this.x - 12 + i, this.y - 54, i < 24 * u ? WHITE : hex("#4a4458")); }
    }
    this.ps.draw(p);
  }
}

// ---- on its own: the hanging volley
export function create(o) {
  const b = new BowArts({ ...o, x: -50, bounds: { x0: -80, x1: 200, y0: -140 } }), D = meta.duration;
  let t = 0, n = 0;
  b.skill = "still";
  return {
    update(dt) {
      t += dt;
      if (n < HANG && t > 0.3 + n * 0.15) { b.aim(1, n % 3 === 2 ? -1 : 0); b.press(); b.release(); n++; }
      if (!b.busy) b.aim(0, 0);
      b.update(dt);
    },
    drawBack(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); b.drawBack(p); },
    draw(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); b.draw(p); },
  };
}
