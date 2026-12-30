// Bare hands. Quick fists, long kicks, a palm that goes straight through, and, close enough to grab, knees and throws.
// Nothing glows but the blow itself: a streak behind the limb, a burst where it lands, a ring of pushed air.
//
//   const m = new FistArts({ x: 0, bounds: { x0: -230, x1: 230, y0: -130 } });
//   m.skill = "fcombo";              // or "barrage" | "cyclone" | "dragon" | "palm" | "grab"
//   m.strike = (hit) => number;      // as for the spear
//   m.catch = (x, y, r) => ref | null;   // who is there to grab: { x, ly, lvy, held }; heavy: can't be, and gets a palm instead
//   m.marks = () => [{ x, y, ref }];     // who is near: fists are short, so he steps in by himself
//
// In a combo: tap is jab, cross, body blow, roundhouse, palm; up is a rising uppercut; down sweeps the legs (or, in the air,
// drops an axe kick); holding rains fists (in the air, a cyclone of kicks); alt grabs. Grabbed: wait and they go over his
// shoulder, attack for knees, up and attack to send them skyward; in the air they go down with him.
import { P, hex, clamp, lerp, smooth, ease, lerpPose, posed, WHITE, READY, TAU } from "../../core/index.js";
import { SpearArts } from "./spear-arts.js";
import { KatanaArts } from "./katana-arts.js";
import { ChainArts } from "./chain-arts.js";

const W = 320, H = 180, OX = 110, OY = 150;
export const meta = {
  name: "Bare hands",
  desc: "Jab, cross, body blow, roundhouse and a palm that pushes the air; a rising uppercut, kicks in the air, an axe kick, and a rain of fists.",
  tags: ["martial arts", "punch", "kick", "combo", "uppercut", "grab", "throw", "palm", "barrage", "impact", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 5.4, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 14 },
};

const WALK = 104, G = 900, D = 21; // D: arm's length
const FEET = { ffx: -7, fbx: 8 }, UP = { ffx: -4, ffy: -8, fbx: 7, fby: -10 }, LUNGE = { ffx: -13, fbx: 13, toeF: true };
const pose = (fx, fy, bx, by, o = {}) => ({ ...READY, fx, fy, bx, by, crouch: 4, lean: 2, armsFront: true, ...FEET, ...o });
const GUARD = pose(8, -27, 14, -29);
const STEPS = [[5, -5, 0, 0], [0, 1, -6, 0], [-5, 6, 0, 0], [1, 0, 0, -6]].map(([ffx, fbx, a, b]) => ({ ffx, fbx, ...(a ? { ffy: a } : {}), ...(b ? { fby: b } : {}) }));

// a: drawn back, b: landed. t0: when it lands, end: when the next may start, out: when he's back on guard
// line/arc: what it leaves; hit: from, to, and how hard
const BLOWS = {
  jab: { a: pose(8, -27, 7, -28, { lean: 1 }), b: pose(6, -28, 22, -30, { lean: 6, ...LUNGE }), t0: 0.02, end: 0.09, out: 0.26, line: [6, -30, 32, -30, 3.4], push: 0.35, hold: 0.025, k: 7 },
  cross: { a: pose(-4, -26, 14, -29, { lean: -1 }), b: pose(22, -29, 4, -27, { lean: 9, ...LUNGE }), t0: 0.03, end: 0.11, out: 0.3, line: [2, -28, 38, -29, 4.6], push: 0.6, hold: 0.035, k: 9 },
  hook: { a: pose(9, -27, -4, -17, { crouch: 8, lean: 3 }), b: pose(6, -29, 19, -20, { crouch: 7, lean: 9, ...LUNGE }), t0: 0.035, end: 0.13, out: 0.32, arc: { tilt: 0.25, sy: 0.4, R: 26, w: 9, y: -20 }, push: 0.3, hold: 0.045, k: 11, y: -20 },
  round: { a: pose(3, -28, 12, -28, { lean: 2, ffx: -9, ffy: -9, fbx: 3 }), b: pose(-8, -24, 9, -31, { lean: -8, crouch: 0, ffx: 19, ffy: -28, fbx: 1, toeB: true }), t0: 0.05, end: 0.2, out: 0.4, arc: { tilt: -0.28, sy: 0.42, R: 37, w: 12, y: -26 }, push: 1.0, hold: 0.06, k: 14, y: -31 },
  smash: { a: pose(-9, -24, 15, -28, { lean: -5, crouch: 8, ...LUNGE }), b: pose(23, -27, -3, -22, { lean: 13, crouch: 8, ffx: -17, fbx: 15, toeF: true }), t0: 0.09, end: 0.25, out: 0.46, line: [-14, -27, 58, -28, 8], push: 3, lift: 90, hold: 0.09, k: 20, step: 12, big: true },
  sweep: { a: pose(4, -13, 12, -14, { crouch: 13, lean: 6, ffx: -10, fbx: 3 }), b: pose(-9, -8, 9, -17, { crouch: 13, lean: -6, ffx: 21, ffy: -2, fbx: 0 }), t0: 0.05, end: 0.17, out: 0.4, arc: { tilt: 0.05, sy: 0.17, R: 40, w: 10, y: -6 }, push: 0.2, lift: 205, hold: 0.045, k: 11, y: -8, low: true },
  air1: { a: pose(5, -28, 12, -28, UP), b: pose(-5, -24, 10, -29, { ffx: 20, ffy: -19, fbx: -1, fby: -9, lean: -5 }), t0: 0.03, end: 0.12, out: 0.32, line: [-6, -18, 36, -20, 5], push: 0.6, lift: 95, hold: 0.035, k: 10, y: -20, juggle: true },
  air2: { a: pose(5, -28, 12, -28, { ...UP, yaw: -2.4 }), b: pose(-6, -25, 9, -30, { ffx: 19, ffy: -27, fbx: 0, fby: -8, lean: -7 }), t0: 0.06, end: 0.16, out: 0.34, arc: { tilt: -0.2, sy: 0.45, R: 38, w: 12, y: -25 }, push: 0.7, lift: 105, hold: 0.045, k: 13, y: -28, juggle: true, spin: true },
};

export class FistArts extends SpearArts {
  constructor(o = {}) {
    super({ palette: meta.options.palette, seed: 14, ...o });
    Object.assign(this, { skill: "fcombo", slashes: [], bursts: [], rings: [], w: { x: 0, y: 0, pts: [], hot: 0 }, wz: 1, ref: null, q: { ...GUARD }, last: -9, slide: null, knees: 0, lv: 0, airN: 0, spun: 0 });
    this.catch = () => null;
    this.marks = () => [];
  }
  get busy() { return this.st !== "idle" || this.y < -1; }
  get gauge() { return this.st === "wind" ? { n: this.lv + 1, max: 3 } : this.skill === "fcombo" ? { n: clamp(4 - this.n, 0, 5), max: 5 } : { n: this.st === "idle" ? 1 : 0, max: 1 }; }
  letGo() { if (this.ref) this.ref.held = false; this.ref = null; }
  go(st) { super.go(st); this.beat = -1; this.k = null; }
  hit(x0, y0, x1, y1, o) {
    const n = super.hit(x0, y0, x1, y1, o);
    if (n && o.k) this.bursts.push({ x: x1, y: y1, t: this.t, k: o.k, a: this.R.range(0, 1) });
    return n;
  }
  ring(x, y, R, T = 0.3, flat = 0.34) { this.rings.push({ x, y, R, T, flat, t: this.t }); }
  // one step in, if there's anyone just out of reach
  close(max = 46) {
    let best = null, bd = max + D;
    for (const m of this.marks()) { if (!m.ref || m.ref.pass) continue; const d = (m.x - this.x) * this.face; if (d > 4 && d < bd && Math.abs(m.y + 27 - this.y) < 42) { bd = d; best = m; } }
    if (!best) return null;
    this.slide = { dx: bd > D ? bd - D : 0, dy: this.air ? clamp(best.y + 27 - this.y, -24, 24) : 0, t: 0.045 };
    return best;
  }
  blow(k) { this.close(); this.go(k); this.last = this.t; }

  next() {
    const b = this.buf, k = this.skill;
    if (!b || this.t - b.t > 0.45) { this.buf = null; return false; }
    this.buf = null;
    if (b.x) this.face = b.x;
    if (b.k === "throw" || k === "grab") { this.close(56); return this.go("grab"), true; }
    if (k === "cyclone") return this.go("cyclone"), true;
    if (k === "barrage" && !this.air) { this.close(); return this.go("barrage"), true; }
    if (k === "palm" && !this.air) { this.lv = 0; return this.go("wind"), true; }
    if (k === "dragon") return this.air ? this.go("axe") : this.uppercut(), true;
    if (b.y < 0 && this.rise < 2) return this.uppercut(), true;
    if (b.y > 0) return this.air ? this.go("axe") : this.blow("sweep"), true;
    if (this.air) { this.airN ^= 1; return this.blow(this.airN ? "air1" : "air2"), true; }
    this.n = this.t - this.last < 0.75 ? (this.n + 1) % 5 : 0;
    if (this.n === 4) { this.close(); this.lv = 0; return this.go("palm"), true; }
    return this.blow(["jab", "cross", "hook", "round"][this.n]), true;
  }
  uppercut() { this.close(30); this.rise++; this.last = this.t; this.go("dragon"); }

  update(dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.t += dt; this.s += dt;
    if (this.held) this.heldT += dt;
    const s = this.s, st = this.st, F = this.face, R = this.R, B = BLOWS[st], legs = this.air ? UP : {}, combo = this.skill === "fcombo";
    let want = GUARD, rate = 20, dark = 0, fall = true, kick = null;
    if (!this.air) this.rise = 0;
    const done = (a, b) => { this.last = this.t; if (s > a && !this.next() && s > b) this.go(this.air ? "air" : "idle"); };
    const hover = (v = 12) => { if (this.air) { fall = false; this.vy = v; this.y = Math.min(-2, this.y + v * dt); } };
    if (st === "idle" || st === "air") {
      want = { ...GUARD, crouch: 4 + Math.round(Math.sin(this.t * 7) * 0.9), fy: -27 + Math.round(Math.sin(this.t * 7)) };
      if (this.ax && st === "idle") { this.face = this.ax; this.step += dt * 10; want = { ...GUARD, ...STEPS[Math.floor(this.step) & 3] }; rate = 30; }
      this.x += this.ax * WALK * dt;
      if (this.air) want = { ...GUARD, ...UP };
      if (st === "air" && !this.air) this.go("idle"); else if (st === "idle" && this.air) this.go("air");
      if (st === "idle" && this.t - this.last > 0.75) this.n = 0;
      if (!this.next() && this.held && this.heldT > 0.28 && combo) this.go(this.air ? "cyclone" : "barrage");
    } else if (B) {
      const u = clamp((s - B.t0 * 0.6) / (B.t0 * 0.4)); dark = B.big ? 0.28 : 0.1; rate = 99;
      want = u < 1 ? (B.spin ? { ...B.a, yaw: B.a.yaw * (1 - s / B.t0) } : B.a) : B.b;
      if (this.air) hover();
      if (s > B.end) { want = B.b.ffy < -8 && !this.air ? pose(4, -27, 12, -29, { lean: 1, ffx: 8, ffy: -8 }) : lerpPose(B.b, this.air ? { ...GUARD, ...UP } : GUARD, smooth(B.end, B.out, s)); }
      if (!this.did && s >= B.t0) {
        this.did = true; const y = this.y, h = B.y ?? B.line[3];
        if (B.step) this.x += F * B.step;
        if (B.line) { const [a, c, d, e, w] = B.line; this.line(this.x + F * a, y + c, this.x + F * d, y + e, w, B.big ? 0.36 : 0.16); }
        if (B.arc) { const a = B.arc; this.slashes.push({ tilt: a.tilt, sy: a.sy, x: this.x + F * 2, y: y + a.y, f: F, t: this.t, R: a.R, w: a.w, T: 0.22 }); }
        const n = this.hit(this.x + F * 4, y + h, this.x + F * (B.big ? 44 : 24), y + h, { r: this.air ? 20 : B.arc ? 11 : 8, push: F * B.push, lift: B.lift ?? 0, juggle: !!B.juggle, hold: B.hold, k: B.k });
        if (B.big) { this.jolt(4, 0.2); this.ring(this.x + F * 30, y - 28, 30, 0.32); this.dust(9, -F); } else if (n && B.k > 10) this.jolt(1.5, 0.1);
        if (B.low) this.dust(6, F);
        if (B.big) this.n = -1;
      }
      if (s > B.end && this.held && this.heldT > 0.28 && combo && !B.big) this.go(this.air ? "cyclone" : "barrage"); else done(B.end, B.out);
    } else if (st === "barrage") { // more fists than he has
      const beat = Math.floor(s / 0.048), far = beat & 1, e = (s / 0.048) % 1; dark = 0.16; rate = 99;
      const h = this.hgt ?? -28; want = far ? pose(4, -26, lerp(12, 22, 1 - e), h, { lean: 7, crouch: 6, ...LUNGE }) : pose(lerp(12, 22, 1 - e), h, 8, -27, { lean: 7, crouch: 6, ...LUNGE });
      this.x += (this.ax === F ? 46 : 0) * dt;
      if (beat !== this.beat) {
        this.beat = beat; this.hgt = -R.int(19, 38); const y = this.y + this.hgt; this.seen = new Set(); if (beat % 4 === 0) this.close(24);
        this.line(this.x + F * 8, this.y - 27 + R.range(-3, 3), this.x + F * R.range(30, 40), y, 3.2, 0.13);
        for (let i = 0; i < 2; i++) { const q = this.y - R.range(16, 42); this.line(this.x + F * R.range(10, 16), q, this.x + F * R.range(26, 36), q + R.range(-2, 2), 1.6, 0.1); }
        this.hit(this.x + F * 4, y, this.x + F * 24, y, { r: 11, push: F * 0.12, light: true, hold: 0.01, k: 7 });
      }
      if (s > 0.36 && (!this.held || s > 2.4)) { this.held = false; this.buf = null; this.go("smash"); }
    } else if (st === "cyclone") { // one leg out, and round, and round
      this.spun = s <= dt * 1.5 ? 0 : this.spun + 23 * smooth(0, 0.1, s) * dt; const g = this.spun, rad = 33; dark = 0.16; rate = 99;
      want = pose(-7, -29, 9, -29, { lean: -5, crouch: 1, ffx: 20, ffy: -21, fbx: 0, fby: this.air ? -7 : -2, yaw: g, toeB: true }); kick = [this.x + F * Math.cos(g) * rad, this.y - 22 + Math.sin(g) * rad * 0.24, Math.sin(g)];
      this.x += (this.ax || F * 0.5) * WALK * 0.9 * dt; hover(26);
      const beat = Math.floor(g / Math.PI); if (beat !== this.beat) { this.beat = beat; this.seen = new Set(); this.hit(this.x - F * 26, this.y - 24, this.x + F * 27, this.y - 24, { r: 11, push: F * 0.55, lift: this.air ? 88 : 0, juggle: true, hold: 0.025, k: 10 }); if (!this.air) this.dust(2); }
      if (s > 0.5 && (!this.held || s > 2.4)) { this.held = false; this.n = 2; if (this.air) { this.airN = 1; this.blow("air2"); } else this.blow("round"); } else if (s < 0.4) this.buf = null;
    } else if (st === "dragon") {
      const u = clamp((s - 0.045) / 0.08); rate = 99; dark = 0.16;
      want = s < 0.045 ? pose(8, -12, 13, -26, { crouch: 12, lean: 8 }) : pose(lerp(16, 8, u), lerp(-14, -45, u), 4, -22, { crouch: 0, lean: -3, ffx: -3, ffy: -5, fbx: 8, fby: -13, yaw: s > 0.16 ? 0 : 0 }); if (s < 0.045) fall = this.air;
      if (!this.did && s >= 0.045) {
        this.did = true; this.vy = this.rise > 1 ? -285 : -350; this.y = Math.min(this.y, -2); this.dust(8); this.jolt(1.5, 0.12);
        this.slashes.push({ tilt: -1.15, sy: 0.55, x: this.x + F * 6, y: this.y - 26, f: F, t: this.t, R: 36, w: 12, T: 0.26, back: true }); this.up = { x: this.x + F * 10, y: this.y - 14 };
        this.hit(this.x + F * 3, this.y - 14, this.x + F * 22, this.y - 34, { r: 15, push: F * 0.3, lift: this.rise > 1 ? 265 : 338, hold: 0.07, k: 16 });
      }
      if (this.up && s > 0.16) { this.line(this.up.x, this.up.y, this.x + F * 9, this.y - 50, 5, 0.26); this.up = null; }
      this.x += this.ax * 40 * dt; if (s > 0.18 && !this.next() && s > 0.26) this.go("air");
    } else if (st === "axe") { // the heel goes up, then everything comes down
      fall = false; dark = 0.26; rate = 99; const x = this.x + F * 13;
      want = s < 0.1 ? pose(-6, -26, 9, -29, { lean: -7, crouch: 0, ffx: 11, ffy: -36, fbx: -1, fby: -6 }) : pose(-9, -27, 5, -33, { lean: 3, crouch: 2, ffx: 14, ffy: -3, fbx: -3, fby: -13 });
      if (s < 0.1) { this.y -= 34 * dt; this.top = this.y; }
      else {
        if (!this.did) { this.did = true; this.slashes.push({ tilt: 1.0, sy: 0.7, x: this.x, y: this.y - 22, f: F, t: this.t, R: 38, w: 13, T: 0.26 }); this.hit(this.x + F * 10, this.y - 52, this.x + F * 18, this.y + 2, { r: 22, push: F * 0.3, down: true, hold: 0.06, k: 15 }); }
        this.y += 900 * dt; this.x += this.ax * 220 * dt; this.hit(this.x, this.y - 20, x, this.y + 2, { r: 13, push: F * 0.3, down: true, hold: 0 });
        if (this.y >= 0) {
          this.y = 0; this.vy = 0; this.slam(x, 4.5); this.line(x - (this.ax * -this.top) * 0.24, this.top - 6, x, -2, 7, 0.32); this.seen = new Set();
          this.hit(x - 38, -10, x + 38, -10, { r: 12, push: F * 1.3, lift: 185, hold: 0.06 }); this.go("land");
        }
      }
    } else if (st === "land") { want = pose(4, -14, 13, -17, { crouch: 12, lean: 9, ffx: 12, fbx: -9 }); rate = 60; done(0.11, 0.3);
    } else if (st === "wind") { // still, then not
      this.lv = s > 0.85 ? 2 : s > 0.4 ? 1 : 0; dark = 0.12 + 0.1 * this.lv; rate = 26; if (this.ax) this.face = this.ax;
      want = pose(-9 + (this.lv > 1 ? R.int(0, 1) : 0), -20, 15, -25, { lean: -5, crouch: 9, ...LUNGE });
      if (this.lv !== this.was) { this.was = this.lv; if (this.lv) { this.ring(this.x - F * 7, this.y - 21, 12 + 5 * this.lv, 0.24, 1); this.dust(5 * this.lv); } }
      if (s > 0.1 && (!this.held || s > 2.2)) { this.held = false; this.buf = null; const l = this.lv; this.close(40 + 20 * l); this.go("palm"); this.lv = l; }
    } else if (st === "palm") {
      const lv = this.lv, L = [46, 92, 190][lv]; dark = 0.18 + 0.1 * lv; rate = 99;
      want = s < 0.06 ? pose(-8, -20, 15, -25, { lean: -4, crouch: 9, ...LUNGE }) : pose(23, -25, -6, -19, { lean: 12, crouch: 9, ffx: -17, fbx: 16, toeF: true });
      if (!this.did && s >= 0.06) {
        this.did = true; const y = this.y - 25; this.x += F * 4; this.jolt(3 + 1.6 * lv, 0.18 + 0.06 * lv); this.dust(8 + 5 * lv, -F);
        this.line(this.x + F * 8, y, this.x + F * (20 + L), y, 6 + 3 * lv, 0.3 + 0.08 * lv);
        for (let i = 0; i <= lv * 2 + 1; i++) this.rings.push({ x: this.x + F * (25 + i * (lv === 2 ? 34 : 20)), y, R: (22 + 9 * lv) * (1 - i * 0.11), T: 0.34, flat: 0.3, t: this.t + i * 0.03 });
        this.hit(this.x + F * 4, y, this.x + F * (18 + (lv ? L : 18)), y, { r: 9 + 3 * lv, push: F * (2.2 + 1.2 * lv), lift: 70 + 60 * lv, hold: 0.07 + 0.03 * lv });
        this.bursts.push({ x: this.x + F * 24, y, t: this.t, k: 16 + 6 * lv, a: 0 });
        for (let i = 0; i < 10 + 8 * lv; i++) this.ps.spawn(P.DUST, this.x + F * R.range(14, 30 + L * 0.8), -1, F * R.range(60, 260), R.range(-34, -4), R.range(0.25, 0.6), hex("#9a94a8"), R.range(2, 4.5));
      }
      this.n = -1; done(0.2, 0.42 + 0.12 * lv);
    } else if (st === "grab") {
      want = pose(18, -29, 21, -25, { lean: 10, crouch: 5, ...LUNGE, ...legs }); rate = 60; hover(0); this.x += F * (s < 0.09 ? 120 : 0) * dt;
      if (s < 0.14) { const r = this.catch(this.x + F * 17, this.y - 26, 13); if (r?.heavy && (r.x - this.x) * F > 0) { this.close(56); this.lv = 1; return this.go("palm"); }
        if (r && !r.pass && !r.held && (r.x - this.x) * F > 0) { this.ref = r; r.held = true; this.knees = 0; this.gx = r.x; this.gy = r.ly; this.buf = null; this.jolt(1, 0.08); this.stop = 0.03; this.go("clinch"); return; } }
      done(0.2, 0.34);
    } else if (st === "clinch" || st === "knee") {
      const r = this.ref, k = clamp(s / 0.05); hover(0); dark = 0.16; rate = 60; if (st === "clinch") this.slide = null;
      if (!r) return this.go("idle");
      if (!this.knees) { this.gx = lerp(this.gx, this.x + F * 17, k); this.gy = lerp(this.gy, this.y, k); } r.x = this.gx; r.ly = Math.min(0, this.gy);
      want = pose(15, -31, 18, -29, { lean: 6, crouch: 4, ...FEET, ...legs });
      if (st === "knee") {
        want = s < 0.05 ? pose(15, -31, 18, -29, { lean: 8, ffx: -11, ffy: -3 }) : s < 0.13 ? pose(12, -28, 15, -27, { lean: 3, crouch: 0, ffx: 8, ffy: -12, fbx: 0, toeB: true }) : want; rate = 99;
        if (!this.did && s >= 0.05) { this.did = true; r.held = false; this.hit(this.x + F * 4, this.y - 20, this.x + F * 13, this.y - 21, { r: 8, push: F * 0.15, light: true, hold: 0.05, k: 11 + this.knees * 2 }); r.held = true; this.line(this.x - F * 6, this.y - 8, this.x + F * 16, this.y - 24, 4.5, 0.16); this.jolt(1.5, 0.09); }
      }
      const b = this.buf, ready = st === "clinch" ? s > 0.05 : s > 0.14;
      if (ready && b && b.y < 0) { this.buf = null; if (b.x) this.face = b.x; this.go("heave"); }
      else if (ready && this.air) this.go("drop");
      else if (ready && this.knees >= 3) { this.buf = null; this.letGo(); this.n = 2; this.blow("round"); }
      else if (ready && b && b.k === "hit") { this.buf = null; this.knees++; this.go("knee"); }
      else if (s > (st === "knee" ? 0.3 : 0.24)) { this.buf = null; this.go("toss"); }
    } else if (st === "toss") { // over the shoulder
      const r = this.ref, u = clamp(s / 0.24), e = ease.inOutQuad(u), g = Math.PI * e, L = lerp(17, 32, e); if (!r) return this.go("idle"); dark = 0.24; rate = 60;
      want = pose(lerp(15, -9, e), -30 - 12 * Math.sin(g), lerp(18, -12, e), -28 - 13 * Math.sin(g), { lean: lerp(6, -10, e) + 6 * Math.sin(g), crouch: 5 + 6 * Math.sin(g), ffx: 11, fbx: -9 });
      r.x = clamp(this.x + F * Math.cos(g) * L, this.b.x0 - 8, this.b.x1 + 8); r.ly = -44 * Math.sin(g); this.sweepTo(r.x, r.ly - 27, 5);
      if (u >= 1) { const x = r.x; r.ly = 0; this.letGo(); r.lvy = -220; this.face = -F; this.slam(x, 5.5); this.last = this.t; this.n = -1; this.go("land"); this.hit(x - 30, -14, x + 30, -14, { r: 13, push: -F * 2.2, lift: 215, hold: 0.09 }); this.bursts.push({ x, y: -6, t: this.t, k: 20, a: 0.2 }); }
    } else if (st === "heave") { // up they go
      const r = this.ref; if (!r) return this.go("idle"); const u = clamp(s / 0.09); rate = 60; dark = 0.16; hover(0);
      want = pose(lerp(14, 9, u), lerp(-20, -44, u), lerp(17, 14, u), lerp(-20, -44, u), { lean: lerp(8, -4, u), crouch: lerp(10, 0, u), ...legs }); r.ly = Math.min(0, this.y - 22 * u); r.x = this.x + F * 17; this.sweepTo(r.x, r.ly - 20, 4);
      if (u >= 1) { this.letGo(); r.ly -= 1; this.hit(this.x + F * 10, this.y - 44, this.x + F * 17, this.y - 44, { r: 16, push: F * 0.2, lift: 345, hold: 0.04, k: 12 }); r.lvy = -330; this.last = this.t; this.n = -1; this.go("home"); }
    } else if (st === "home") { want = pose(9, -44, 14, -44, { crouch: 1, lean: -3, ...legs }); rate = 60; done(0.05, 0.24);
    } else if (st === "drop") { // and down they go, with him on top
      const r = this.ref; if (!r) return this.go("idle"); fall = false; dark = 0.28; rate = 60; want = pose(13, -16, 16, -14, { lean: 12, crouch: 6, ffx: -7, ffy: -12, fbx: -2, fby: -14 });
      if (s < 0.07) { this.y -= 40 * dt; this.top = this.y; } else this.y += 940 * dt; r.x = this.x + F * 15; r.ly = Math.min(0, this.y + 8); this.sweepTo(r.x, r.ly - 20, s < 0.07 ? 0 : 6);
      if (this.y >= -2) { const x = r.x; this.y = 0; this.vy = 0; this.letGo(); r.ly = 0; r.lvy = -200; this.slam(x, 6); this.line(x, this.top - 20, x, -2, 8, 0.34); this.last = this.t; this.n = -1; this.go("land"); this.hit(x - 40, -12, x + 40, -12, { r: 13, push: F * 1.6, lift: 215, hold: 0.09 }); this.bursts.push({ x, y: -6, t: this.t, k: 22, a: 0.2 }); }
    }

    if (this.slide) { const q = this.slide, k = Math.min(dt, q.t) / 0.045; this.x += this.face * q.dx * k; if (this.air) this.y = Math.min(-2, this.y + q.dy * k); if ((q.t -= dt) <= 1e-6) this.slide = null; }
    if (fall && this.y < 0) { this.vy += G * dt; this.y += this.vy * dt; if (this.y >= 0) { this.y = 0; this.vy = 0; this.dust(4); } }
    this.x = clamp(this.x, this.b.x0, this.b.x1); this.y = clamp(this.y, this.b.y0 + 30, 0);
    this.q = rate > 50 ? { ...want } : lerpPose(this.q, want, 1 - Math.exp(-rate * dt)); this.q.armsFront = true;
    if (!this.q.yaw || rate <= 50) this.q.yaw = want.yaw ?? 0;
    if (kick) { this.wz = kick[2]; this.w.pts.push([kick[0], kick[1], this.t, 4.2, kick[2]]); }
    this.w.pts = this.w.pts.filter((q) => this.t - q[2] < 0.2);
    const live = (l) => this.t - l.t < l.T;
    this.lines = this.lines.filter(live); this.slashes = this.slashes.filter(live); this.rings = this.rings.filter(live); this.bursts = this.bursts.filter((b) => this.t - b.t < 0.2); this.cracks = this.cracks.filter((c) => this.t - c.t < 1.8);
    this.dark += (dark - this.dark) * (1 - Math.exp(-12 * dt));
    this.ps.update(dt);
  }
  sweepTo(x, y, h) { this.w.pts.push([x, y, this.t, h, 1]); }
  slam(x, a) {
    this.jolt(a, 0.26); this.cracks.push({ x, t: this.t, seed: this.R.int(1, 1e6) }); this.dust(11, 1, x); this.dust(11, -1, x); this.line(x - 46, -3, x + 46, -3, 5, 0.32);
    for (let i = 0; i < 14; i++) this.ps.spawn(P.SPARK, x, -3, this.R.range(-220, 220), this.R.range(-270, -60), this.R.range(0.15, 0.4));
  }

  // ---- drawing
  burst(p, b) { // where it landed: spikes, and gone
    const u = (this.t - b.t) / 0.2, C = this.C, n = b.k > 12 ? 10 : 7, r0 = b.k * 0.9 * ease.outQuad(u) * 0.8;
    for (let i = 0; i < n; i++) {
      const g = (i / n) * TAU + b.a * 2, L = b.k * (i % 2 ? 0.75 : 1.25) * (0.55 + 0.45 * ease.outQuad(clamp(u * 3))), w0 = (b.k > 12 ? 2 : 1.4) * (1 - u), c = Math.cos(g), s = Math.sin(g);
      for (let d = r0; d < L; d += 0.5) { const w = w0 * (1 - (d - r0) / Math.max(1, L - r0)); for (let e = -w; e <= w; e += 0.5) p.dot(b.x + c * d - s * e, b.y + s * d + c * e, u < 0.4 ? WHITE : C[4], 1.4 - u); }
    }
    if (u < 0.35) { const r = b.k * 0.36 * (1 - u); for (let y = -r; y <= r; y += 0.5) for (let x = -r; x <= r; x += 0.5) if (x * x + y * y <= r * r) p.dot(b.x + x, b.y + y, WHITE, 1.4); }
    p.glow(b.x, b.y, b.k * 1.9, C[4], 0.4 * (1 - u));
  }
  air_(p, o) { // a ring of pushed air
    const u = (this.t - o.t) / o.T; if (u < 0) return; const C = this.C, r = o.R * ease.outCubic(clamp(u * 1.1 + 0.12)), w = 2.6 * (1 - u);
    for (let g = 0; g < TAU; g += 0.6 / r) for (let e = 0; e <= w; e += 0.5) { const y = o.y + Math.sin(g) * (r - e); if (y < 2) p.dot(o.x + Math.cos(g) * (r - e) * o.flat, y, u < 0.35 ? WHITE : C[clamp(Math.round(5 - u * 3), 1, 5)], 1.2 - u); }
  }
  fx(p) {
    this.drawTrails(p); ChainArts.prototype.ribbon.call(this, p, false); ChainArts.prototype.ribbon.call(this, p, true);
    for (const c of this.slashes) KatanaArts.prototype.crescent.call(this, p, c);
    for (const o of this.rings) this.air_(p, o); for (const b of this.bursts) this.burst(p, b); this.ps.draw(p);
  }
  draw(p) {
    const ribbon = ChainArts.prototype.ribbon; ribbon.call(this, p, false);
    const r = posed(this.q), tx = p.tx, ty = p.ty, fx = p.fx;
    p.tx = Math.round(p.toX(this.x, this.y)); p.ty = Math.round(p.toY(this.x, this.y)); p.fx = fx * this.face;
    for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);
    p.tx = tx; p.ty = ty; p.fx = fx;
    for (const l of this.lines) this.lens(p, l);
    for (const c of this.slashes) KatanaArts.prototype.crescent.call(this, p, c);
    ribbon.call(this, p, true);
    for (const o of this.rings) this.air_(p, o);
    for (const b of this.bursts) this.burst(p, b);
    this.ps.draw(p);
  }
}

export const STRING = [[0.3, "tap", 0, 0], [0.42, "tap", 0, 0], [0.56, "tap", 0, 0], [0.74, "tap", 0, 0], [1.0, "tap", 0, 0], [1.6, "tap", 0, -1], [1.9, "tap", 0, 0], [2.05, "tap", 0, 0], [2.25, "tap", 0, 1], [2.8, "press", 0, 0], [3.8, "release", 0, 0]];
export function create(o) {
  const m = new FistArts({ ...o, x: -40, bounds: { x0: -100, x1: 180, y0: -130 } }), T = meta.duration;
  let t = 0, c = 0, n = 0;
  return {
    update(dt) {
      t += dt; if (m.stop <= 0) c += dt;
      for (; n < STRING.length && STRING[n][0] <= c; n++) { const [, k, x, y] = STRING[n]; m.aim(x, y); if (k === "tap" || k === "press") m.press(); if (k === "tap" || k === "release") m.release(); m.aim(0, 0); }
      m.update(dt);
    },
    drawBack(p) { p.fade *= 1 - smooth(T - 0.35, T - 0.03, t); m.drawBack(p); },
    draw(p) { p.fade *= 1 - smooth(T - 0.35, T - 0.03, t); m.draw(p); },
  };
}
