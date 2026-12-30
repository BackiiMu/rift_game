// The greatsword: slow to start, impossible to stop. A charged cleave, a whirl that builds, a dragging charge, a leap,
// a wave of cut air, and a string that ties them together. It shares the spear's bones: aim, press, release, alt, strike.
//
//   const m = new GreatArts({ x: 0, bounds: { x0: -230, x1: 230, y0: -130 } });
//   m.skill = "gcombo";              // or "heavy" | "whirl" | "drag" | "leap" | "wave"
//
// In a combo: tap, tap, tap, tap is a cut, a back-cut, a turn and a slab brought down; up launches, and up again leaps after;
// down sends a wave (or, in the air, dives); holding charges; alt drags the blade in a charge.
import { P, hex, clamp, lerp, smooth, ease, lerpPose, posed, skeleton, sparkle, Rng, WHITE, READY, STAND, TAU } from "../../core/index.js";
import { WEAPONS } from "../../core/rig.js";
import { SpearArts } from "./spear-arts.js";

const W = 320, H = 180, OX = 110, OY = 150;
export const meta = {
  name: "Greatsword string",
  desc: "A cut, a back-cut, a full turn and a slab brought down that splits the floor; then a dragging charge that ends in a launch, a leap after it and a dive.",
  tags: ["greatsword", "combo", "heavy", "cleave", "launcher", "spin", "slam", "trail", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 6, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 8 },
};

// a slab of a sword, as long as he is tall
const TIP = 47, S = { hi: "#ffffff", a: "#ccd6e6", b: "#8f9cb8", d: "#5a6684", k: "#2c3348", gold: "#c99a3a", grip: "#4a2a2a", gripD: "#2c181c" };
for (const k in S) S[k] = hex(S[k]) >>> 0;
WEAPONS.slab ??= { two: -6, draw(T) {
  for (let i = -9; i <= 2; i += 0.4) for (let k = -0.9; k <= 0.9; k += 0.4) T(i, k, i < -8 ? S.gold : k > 0.1 ? S.gripD : S.grip);
  for (let k = -5.4; k <= 5.4; k += 0.4) for (const i of [2.4, 2.9, 3.4]) T(i, k, i > 3 ? S.k : S.gold);
  for (let i = 4; i <= TIP; i += 0.4) {
    const u = (i - 4) / (TIP - 4), top = -4.2, bot = u > 0.84 ? lerp(4.2, -4, (u - 0.84) / 0.16) : 4.2; // a chisel tip
    for (let k = top; k <= bot; k += 0.4) T(i, k, k > bot - 1.1 ? S.hi : k > bot - 2 ? S.a : k < top + 0.8 ? S.k : Math.abs(k + 0.8) < 0.5 && u > 0.05 && u < 0.72 ? S.d : S.b);
  }
} };

export const LEVELS = [0, 0.5, 1.15];
const WALK = 62, G = 960;
const hold = (a, o = {}) => ({ ...READY, weapon: "slab", two: true, crouch: 5, lean: 3, sa: a, fx: 3 + 11 * Math.cos(a), fy: -23 + 10 * Math.sin(a), ffx: 10, fbx: -9, ...o });
const SHOULDER = { ...READY, weapon: "slab", two: true, crouch: 2, lean: 2, sa: -2.72, fx: 8, fy: -26, ffx: 5, fbx: -5 };
const WALKS = [[5, -5, 0, 0], [0, 1, -6, 0], [-5, 6, 0, 0], [1, 0, 0, -6]].map(([ffx, fbx, a, b]) => ({ ...SHOULDER, ffx, fbx, ...(a ? { ffy: a } : {}), ...(b ? { fby: b } : {}) }));
const UP = { ffx: 7, ffy: -9, fbx: -8, fby: -5 };
const LUNGE = { ffx: 16, fbx: -14 };

export class GreatArts extends SpearArts {
  constructor(o = {}) {
    super({ palette: meta.options.palette, seed: 8, ...o });
    Object.assign(this, { skill: "gcombo", level: 0, lvAt: -9, waves: [], yaw: 0, spinV: 0, q: { ...SHOULDER } });
    this.behind = (r) => r.z < 0;
    this.before = (r) => !(r.z < 0);
  }
  get busy() { return this.st !== "idle"; }
  get gauge() { return this.st === "charge" ? { n: this.level + 1, max: 3 } : this.skill === "heavy" ? { n: 0, max: 3 } : this.skill === "gcombo" ? { n: this.st === "cut" || this.st === "over" ? 3 - this.n : 4, max: 4 } : { n: this.busy ? 0 : 1, max: 1 }; }

  next() {
    const b = this.buf, k = this.skill;
    if (!b || this.t - b.t > 0.55) { this.buf = null; return false; } // a heavy thing forgives an early press
    this.buf = null;
    if (b.x) this.face = b.x;
    if (this.air) { this.go(b.y > 0 || k === "leap" ? "dive" : "wheel"); return true; }
    if (b.k === "throw" || k === "drag") return this.go("drag"), true;
    if (k === "heavy") return this.charge(), true;
    if (k === "whirl") { this.yaw = 0; this.spinV = 7; return this.go("whirl"), true; }
    if (k === "leap") return this.go("leap"), true;
    if (k === "wave") return this.go("wave"), true;
    if (b.y < 0) { this.go(this.rose && this.t - this.rose < 0.9 ? "leap" : "rise"); return true; }
    if (b.y > 0) return this.go("wave"), true;
    this.n = this.st === "cut" ? this.n + 1 : 0;
    if (this.n >= 3) this.go("over"); else this.go("cut");
    this.yaw = 0;
    return true;
  }
  charge() { this.level = 0; this.go("charge"); }
  // the blade lands in the floor
  quake(reach, big) {
    const F = this.face, x = this.x + F * reach, R = this.R;
    this.cracks.push({ x, t: this.t, seed: R.int(1, 1e6) });
    if (big) this.cracks.push({ x: x + F * 24, t: this.t, seed: R.int(1, 1e6) });
    this.dust(big ? 16 : 10, 1, x); this.dust(big ? 16 : 10, -1, x);
    for (let i = 0; i < (big ? 26 : 14); i++) this.ps.spawn(P.SPARK, x, -2, R.range(-60, 260) * F, R.range(-320, -60), R.range(0.15, 0.5));
    for (let i = 0; i < (big ? 16 : 8); i++) this.ps.spawn(P.GRIT, x + R.range(-10, 10), -2, R.range(-120, 120), R.range(-260, -90), R.range(0.6, 1.1), hex("#5a5070"), 2);
    this.line(x - 44, -3, x + 44, -3, big ? 7 : 5, 0.36);
  }

  update(dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.t += dt; this.s += dt;
    if (this.held) this.heldT += dt;
    const s = this.s, st = this.st, F = this.face, R = this.R;
    let want = SHOULDER, rate = 12, dark = 0, swing = 0, fall = true, yaw = 0, life = 0.24;
    if (st === "idle" || st === "air") {
      if (st === "idle" && this.ax) { this.face = this.ax; this.step += dt * 7; want = WALKS[Math.floor(this.step) & 3]; rate = 26; }
      this.x += this.ax * WALK * dt;
      if (this.air) { want = hold(-1.9, UP); rate = 20; }
      if (st === "air" && !this.air) this.go("idle"); else if (st === "idle" && this.air) this.go("air");
      this.next();
    } else if (st === "cut") {
      // 0: down across him; 1: back up the way it came; 2: all the way round
      const n = this.n; dark = 0.16;
      if (n === 2) {
        const u = clamp((s - 0.1) / 0.3); yaw = TAU * ease.inOutQuad(u); swing = s > 0.1 && u < 1 ? 30 : 0; life = 0.26;
        want = hold(0.04, { fx: 13, fy: -21, crouch: 7, lean: 3, ...LUNGE }); rate = 99;
        if (u > 0 && u < 1) this.x += F * 110 * dt;
        for (const [i, at] of [[0, 0.2], [1, 0.36]]) if (this.did !== i + 1 && s > at && (this.did || 0) < i + 1) { this.did = i + 1; this.seen = new Set(); this.jolt(2, 0.12); this.hit(this.x - 46, this.y - 22, this.x + 50, this.y - 22, { r: 12, push: F * 1.8, lift: i ? 110 : 0, hold: 0.05 }); }
        if (s > 0.44 && !this.next() && s > 0.66) this.go("idle");
      } else {
        const w = n ? 0.09 : 0.15, u = clamp((s - w) / 0.075), from = n ? 0.95 : -2.75, to = n ? -2.5 : 1.0, a = lerp(from, to, ease.outQuad(u));
        want = s < w ? hold(from - (n ? -0.1 : 0.15) * smooth(0, w, s), n ? { crouch: 9, lean: 8, ...LUNGE } : { crouch: 6, lean: -5 }) : hold(a, n ? { crouch: 3, lean: 6 - 9 * u } : { crouch: 7, lean: 2 + 7 * u, ...LUNGE }); rate = s < w ? 40 : 99;
        swing = s >= w && u < 1 ? 28 : 0;
        if (!this.did && u >= 0.5) { this.did = true; this.x += F * 7; this.jolt(2.5, 0.14); this.hit(this.x + F * 8, this.y - 34, this.x + F * 50, this.y - 14, { r: 14, push: F * 2, lift: n ? 120 : 0, hold: 0.06 }); if (!n) this.dust(4, F, this.x + F * 40); }
        if (n === 0 && s > 0.24 && this.held && this.heldT > 0.28 && this.skill === "gcombo") this.charge();
        else if (s > (n ? 0.27 : 0.31) && !this.next() && s > 0.6) this.go("idle");
      }
    } else if (st === "over") {
      const u = clamp((s - 0.24) / 0.06); dark = 0.3;
      want = s < 0.24 ? hold(-2.2 - 0.5 * smooth(0, 0.24, s), { crouch: 1, lean: -7, fy: -34, fx: -1, toeB: true }) : hold(lerp(-2.7, 1.12, ease.inQuad(u)), { crouch: 10, lean: 12, fx: 15, fy: -13 - 8 * (1 - u), ...LUNGE }); rate = s < 0.24 ? 30 : 99;
      swing = s >= 0.24 && u < 1 ? 38 : 0; life = 0.34;
      if (!this.did && u >= 1) { this.did = true; this.jolt(6, 0.32); this.quake(46, true); this.hit(this.x + F * 8, this.y - 26, this.x + F * 74, this.y - 12, { r: 16, push: F * 3, lift: 230, hold: 0.1 }); this.stop = Math.max(this.stop, 0.08); }
      if (s > 0.56 && !this.next() && s > 0.85) this.go("idle");
    } else if (st === "charge") {
      const lv = s >= LEVELS[2] ? 2 : s >= LEVELS[1] ? 1 : 0; dark = 0.36 * smooth(0.2, 1, s);
      if (this.ax) this.face = this.ax;
      if (lv > this.level) { this.level = lv; this.lvAt = this.t; this.dust(6 + lv * 4); this.jolt(lv, 0.1); }
      want = hold(-2.85 + (lv === 2 ? 0.03 * Math.sin(s * 80) : 0), { crouch: 6 + 2 * lv, lean: -6, fx: -5, fy: -29, ffx: 13, fbx: -11 }); rate = 22;
      if (!this.held && s > 0.12) this.go("cleave");
    } else if (st === "cleave") {
      const lv = this.level, u = clamp((s - 0.03) / 0.055); dark = 0.3;
      want = hold(lerp(-2.8, 1.12, ease.inQuad(u)), { crouch: 9 + lv, lean: 12, fx: 15, fy: -14 - 9 * (1 - u), ...LUNGE }); rate = 99; swing = u < 1 ? 26 + 9 * lv : 0; life = 0.24 + 0.1 * lv;
      if (u < 1) this.x += F * (120 + 170 * lv) * dt;
      if (!this.did && u >= 1) {
        this.did = true; this.quake(46, lv > 0); this.jolt(3 + 2.5 * lv, 0.2 + 0.1 * lv); this.stop = 0.04 + 0.05 * lv;
        const far = [58, 84, 170][lv];
        this.hit(this.x, this.y - 28, this.x + F * far, this.y - 12, { r: 15, push: F * (1.8 + lv), lift: [0, 170, 290][lv], hold: 0.05 + 0.04 * lv });
        if (lv) this.line(this.x + F * 20, -5, this.x + F * (far + 26), -4, 5 + lv * 5, 0.3 + 0.14 * lv); // the cut runs on along the floor
        if (lv === 2) for (let i = 1; i < 6; i++) { this.cracks.push({ x: this.x + F * (46 + i * 24), t: this.t, seed: R.int(1, 1e6) }); this.dust(5, 0, this.x + F * (46 + i * 24)); }
      }
      if (s > 0.36 + 0.08 * lv && !this.next() && s > 0.66 + 0.1 * lv) this.go("idle");
    } else if (st === "whirl") {
      // it builds as long as he holds it
      this.spinV = Math.min(19, this.spinV + 11 * dt); this.yaw += this.spinV * dt; yaw = this.yaw; swing = 32; life = 0.28; dark = 0.2;
      want = hold(0.03 + 0.05 * Math.sin(this.yaw), { fx: 13, fy: -22, crouch: 6, lean: 2, ffx: 9, fbx: -9 }); rate = 99;
      this.x += this.ax * (46 + this.spinV * 4) * dt;
      const beat = Math.floor(this.yaw / Math.PI);
      if (beat !== this.beat) { this.beat = beat; this.seen = new Set(); this.hit(this.x - 48, this.y - 22, this.x + 48, this.y - 22, { r: 12, push: (beat & 1 ? -1 : 1) * F * 1.4, lift: 0, hold: 0.03 }); this.dust(3); if (this.spinV > 14) this.jolt(1, 0.08); }
      if ((!this.held && s > 0.75) || s > 3) { this.held = false; this.yaw = 0; this.n = 3; this.go("over"); }
      if (s < 0.6) this.buf = null;
    } else if (st === "rise") {
      const u = clamp((s - 0.16) / 0.1), a = lerp(2.75, -1.35, ease.outQuad(u)); dark = 0.24;
      want = s < 0.16 ? hold(2.7, { crouch: 11, lean: 8, fx: -3, fy: -14, ...LUNGE }) : hold(a, { crouch: 7 - 6 * u, lean: 8 - 12 * u, ...(u > 0.6 ? {} : LUNGE) }); rate = s < 0.16 ? 30 : 99; swing = s >= 0.16 && u < 1 ? 32 : 0; life = 0.3;
      if (s >= 0.16 && u < 0.6) for (let i = 0; i < 2; i++) this.ps.spawn(P.SPARK, this.x + F * (-20 + 60 * u), -1, F * R.range(40, 260), R.range(-200, -30), R.range(0.12, 0.35));
      if (!this.did && u > 0.55) { this.did = true; this.rose = this.t; this.jolt(3.5, 0.2); this.dust(8, F, this.x + F * 20); this.hit(this.x + F * 4, this.y - 14, this.x + F * 52, this.y - 26, { r: 17, push: F * 1.2, lift: 365, hold: 0.085 }); }
      if (s > 0.32 && !this.next() && s > 0.66) this.go("idle");
    } else if (st === "leap") {
      if (s < 0.1) { want = hold(2.6, { crouch: 13, lean: 7, fx: -2, fy: -13 }); rate = 40; }
      else {
        if (!this.did) { this.did = true; this.vy = -385; this.y = -2; this.dust(10); this.leapV = this.skill === "leap" ? F * 120 : F * 26; }
        this.x += (this.leapV + this.ax * 70) * dt; want = hold(-2.5, { ...UP, crouch: 5, lean: -4, fy: -33, fx: 0 }); rate = 18;
        if (this.skill === "leap" ? this.vy > -40 : false) this.go("dive");
        else if (s > 0.2 && this.next()) { /* on to the next */ } else if (s > 0.3 && this.vy > 0) this.go("air");
      }
    } else if (st === "wheel") { // in the air he goes over with it
      const u = clamp((s - 0.06) / 0.24), a = -2.3 + TAU * ease.inOutQuad(u); dark = 0.2; fall = false; this.vy = 20; this.y = Math.min(-2, this.y + (s < 0.3 ? 8 : 60) * dt);
      want = hold(a, { ...UP, crouch: 5, lean: 4 }); rate = 99; swing = s > 0.06 && u < 1 ? 30 : 0; life = 0.26;
      for (const [i, at] of [[1, 0.16], [2, 0.27]]) if (s > at && (this.did || 0) < i) { this.did = i; this.seen = new Set(); this.jolt(2, 0.1); this.hit(this.x - F * 10, this.y - 24, this.x + F * 48, this.y - 24, { r: 24, push: F * 1.2, lift: 150, juggle: true, hold: 0.05 }); }
      if (s > 0.32 && !this.next() && s > 0.4) this.go("air");
    } else if (st === "dive") {
      fall = false; dark = 0.34;
      if (s < 0.14) { this.y -= 46 * dt; this.top = this.y; want = hold(-2.8, { ...UP, crouch: 4, lean: -7, fx: -3, fy: -33 }); rate = 40; }
      else {
        if (!this.did) { this.did = true; this.hit(this.x + F * 18, this.y - 64, this.x + F * 26, this.y + 6, { r: 27, push: F * 0.4, down: true, hold: 0.06 }); }
        this.y += 860 * dt; this.x += (this.ax || 0) * 300 * dt; const u = clamp(1 + this.y / 60); want = hold(lerp(-2.6, 1.1, u * u), { ...UP, crouch: 7, lean: 10, fx: 14, fy: -20 }); rate = 99; swing = 40; life = 0.36;
        this.hit(this.x, this.y - 24, this.x + F * 30, this.y, { r: 14, push: F * 0.4, down: true, hold: 0 });
        if (this.y >= 0) {
          this.y = 0; this.vy = 0; this.quake(42, true); this.jolt(7, 0.36); this.seen = new Set();
          this.line(this.x + F * 44 - (this.ax || 0) * -this.top * 0.3, this.top - 34, this.x + F * 44, -3, 11, 0.42);
          this.hit(this.x - 30, -12, this.x + F * 86, -12, { r: 13, push: F * 2.6, lift: 240, hold: 0.1 }); this.stop = Math.max(this.stop, 0.09);
          this.go("land");
        }
      }
    } else if (st === "land") {
      want = hold(1.12, { crouch: 12, lean: 13, fx: 15, fy: -11, ...LUNGE }); rate = 60;
      if (s > 0.24 && !this.next() && s > 0.55) this.go("idle");
    } else if (st === "drag") {
      // he runs, and the point ploughs the floor behind him
      dark = 0.22; const run = s > 0.1, step = Math.floor(s * 15) & 3;
      want = hold(2.86, { crouch: 7, lean: 13, fx: -7, fy: -15, ffx: [14, 4, -9, 3][step], fbx: [-11, -2, 12, 2][step], ...(step & 1 ? { ffy: -8 } : {}) }); rate = run ? 60 : 24;
      if (this.ax && s < 0.1) this.face = this.ax;
      if (run) {
        this.x += this.face * 285 * dt; const tx = this.x - this.face * 48;
        if (R.chance(dt * 110)) this.ps.spawn(P.SPARK, tx, -1, -F * R.range(20, 160), R.range(-190, -40), R.range(0.12, 0.4));
        if (R.chance(dt * 40)) this.ps.spawn(P.DUST, tx, -1, -F * R.range(10, 40), R.range(-14, -3), 0.45, hex("#9a94a8"), 3);
        if (!this.did) { this.did = true; this.dragX = tx; }
        const wall = this.x <= this.b.x0 + 1 || this.x >= this.b.x1 - 1;
        const near = this.strike({ x0: this.x + F * 26, y0: -22, x1: this.x + F * 36, y1: -22, r: 0, probe: true, seen: new Set() });
        if ((near && s > 0.2) || s > 0.62 || wall) { this.line(this.dragX, 0, this.x + F * 10, 0, 3, 0.6); this.go("rise"); this.s = 0.12; }
      }
    } else if (st === "wave") {
      const u = clamp((s - 0.2) / 0.08); dark = 0.24;
      want = s < 0.2 ? hold(2.75, { crouch: 10, lean: -3, fx: -5, fy: -16, ...LUNGE }) : hold(lerp(2.7, -0.7, ease.outQuad(u)), { crouch: 7, lean: 11, ...LUNGE }); rate = s < 0.2 ? 26 : 99; swing = s >= 0.2 && u < 1 ? 26 : 0;
      if (!this.did && u > 0.7) { this.did = true; this.waves.push({ x: this.x + F * 34, dir: F, t: this.t, seen: new Set() }); this.jolt(2.5, 0.16); this.hit(this.x + F * 6, this.y - 24, this.x + F * 44, this.y - 20, { r: 14, push: F * 1.4, hold: 0.04 }); }
      if (s > 0.4 && !this.next() && s > 0.66) this.go("idle");
    }
    if (fall && this.y < 0) { this.vy += G * dt; this.y += this.vy * dt; if (this.y >= 0) { this.y = 0; this.vy = 0; this.dust(8); this.jolt(1.5, 0.1); } }
    this.x = clamp(this.x, this.b.x0, this.b.x1); this.y = clamp(this.y, this.b.y0 + 30, 0);
    for (const w of this.waves) {
      w.x += w.dir * 430 * dt; const u = (this.t - w.t) / 0.62, h = 58 * (1 - u * 0.4);
      this.strike({ x0: w.x, y0: -4, x1: w.x, y1: -h, r: 3, push: w.dir * 2, lift: 120, seen: w.seen });
      if (R.chance(dt * 60)) this.ps.spawn(P.DUST, w.x - w.dir * 6, -1, -w.dir * R.range(5, 40), R.range(-20, -4), 0.4, hex("#9a94a8"), 3);
    }
    this.waves = this.waves.filter((w) => this.t - w.t < 0.62);
    this.q = rate > 50 ? { ...want } : lerpPose(this.q, want, 1 - Math.exp(-rate * dt));
    this.q.weapon = "slab"; this.q.two = true;
    if (yaw) this.q.yaw = yaw; else delete this.q.yaw;
    if (swing) {
      const j = skeleton(this.q).joints.handN, hx = this.x + F * j[0], hy = this.y + j[1], a = this.q.sa;
      if (yaw) { const c = Math.cos(yaw) * F, z = Math.sin(yaw); this.rib.push({ e: 1, x: hx + c * TIP, y: hy + z * TIP * 0.2, c, n: z * 0.2, hx, hy, L: TIP, t: this.t, id: st + this.n, w: swing, T: life, z, flat: true }); }
      else { const c = Math.cos(a) * F, n = Math.sin(a); this.rib.push({ e: 1, x: hx + c * TIP, y: Math.min(3, hy + n * TIP), c, n, hx, hy, L: TIP, t: this.t, id: st + this.n, w: swing, T: life }); }
    }
    this.rib = this.rib.filter((r) => this.t - r.t < r.T);
    this.lines = this.lines.filter((l) => this.t - l.t < l.T);
    this.cracks = this.cracks.filter((c) => this.t - c.t < 1.8);
    this.dark += (dark - this.dark) * (1 - Math.exp(-12 * dt));
    this.ps.update(dt);
  }

  drawWave(p, w) {
    const C = this.C, u = (this.t - w.t) / 0.62, h = 60 * (1 - u * 0.4), a = 1.5 * (1 - u);
    for (let i = 0; i <= h; i += 0.5) {
      const v = i / h, bow = Math.sin(Math.PI * v) * 15, th = 11 * Math.pow(Math.sin(Math.PI * clamp(v * 0.94 + 0.03)), 0.8) * (1 - u * 0.5);
      for (let e = 0; e <= th; e += 0.5) { const q = e / (th || 1); p.dot(w.x + w.dir * (bow - e), -i, q < 0.25 ? WHITE : C[clamp(Math.round(5 - q * 3.2 - u), 1, 5)], a * (1 - q * 0.4)); }
      if (i % 7 === 0) { const L = 10 + 22 * Math.abs(Math.sin(i * 1.7)); p.line(w.x + w.dir * (bow - th - 4), -i, w.x + w.dir * (bow - th - 4 - L), -i, C[3], a * 0.5); }
    }
    p.glow(w.x, -h / 2, 34, C[3], 0.3 * (1 - u));
  }
  draw(p) {
    this.drawTrails(p, this.behind);
    for (const w of this.waves) this.drawWave(p, w);
    const r = posed(this.q), tx = p.tx, ty = p.ty, fx = p.fx;
    p.tx = Math.round(p.toX(this.x, this.y)); p.ty = Math.round(p.toY(this.x, this.y)); p.fx = fx * this.face;
    for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);
    p.tx = tx; p.ty = ty; p.fx = fx;
    this.drawTrails(p, this.before);
    if (this.st === "charge") {
      const u = this.t - this.lvAt, j = skeleton(this.q).joints.handN, a = this.q.sa, k = this.s % 0.5 / 0.5, x = this.x + this.face * (j[0] + Math.cos(a) * lerp(6, TIP, k)), y = this.y + j[1] + Math.sin(a) * lerp(6, TIP, k);
      if (this.level) { p.glow(x, y, 12 + 5 * this.level, WHITE, 0.4); p.px(x, y, WHITE); } // a gleam runs up the edge
      if (u < 0.3) { const ex = this.x + this.face * (j[0] + Math.cos(a) * TIP), ey = this.y + j[1] + Math.sin(a) * TIP; sparkle(p, ex, ey, (9 + 5 * this.level) * (1 - u / 0.3), WHITE, this.C[3], 0.8); }
      for (let i = 0; i < 3; i++) for (let q = 0; q < 6; q++) for (let z = 0; z < 2; z++) p.px(this.x - 11 + i * 8 + q, this.y - 56 + z, i <= this.level ? WHITE : hex("#4a4458"));
    }
    this.ps.draw(p);
  }
}

export const STRING = [[0.3, "tap", 0, 0], [0.6, "tap", 0, 0], [0.9, "tap", 0, 0], [1.3, "tap", 0, 0], [1.95, "alt", 1, 0], [2.05, "aim", 0, 0], [2.6, "tap", 0, -1], [2.95, "tap", 0, 0], [3.3, "tap", 0, 1], [3.5, "aim", 0, 0]];
export function create(o) {
  const m = new GreatArts({ ...o, x: -50, bounds: { x0: -90, x1: 190, y0: -130 } }), D = meta.duration;
  let t = 0, c = 0, n = 0;
  return {
    update(dt) {
      t += dt;
      if (m.stop <= 0) c += dt;
      for (; n < STRING.length && STRING[n][0] <= c; n++) { const [, k, x, y] = STRING[n]; m.aim(x, y); if (k === "alt") m.alt(); if (k === "tap") { m.press(); m.release(); } }
      m.update(dt);
    },
    drawBack(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.drawBack(p); },
    draw(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.draw(p); },
  };
}
