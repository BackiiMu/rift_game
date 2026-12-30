// The spear: thrusts, a whirl, a launch and a slam, a pole vault, a throw he can follow, and all of them strung together.
//
//   const m = new SpearArts({ x: 0, bounds: { x0: -230, x1: 230, y0: -130 } });
//   m.skill = "combo";               // or "flurry" | "spin" | "launch" | "vault" | "throw" for one at a time
//   m.aim(x, y); m.press(); m.release(); m.alt();     // alt throws the spear, or calls it back
//   m.strike = (hit) => number;      // { x0, y0, x1, y1, r, push, lift, down, seen }: hit what's near the line, say how many
//
// In a combo the arrows choose: a tap thrusts, up launches, down vaults (or, in the air, slams), holding whirls.
// The module on its own plays one long string.
import { Particles, P, Rng, fit, hex, clamp, lerp, smooth, ease, lerpPose, posed, skeleton, WHITE, READY, STAND, TAU } from "../../core/index.js";

const W = 320, H = 180, OX = 110, OY = 150;
export const meta = {
  name: "Spear string",
  desc: "Three thrusts, a launch, thrusts in the air, a slam, a whirl, then the spear is thrown and he flies after it: one unbroken string.",
  tags: ["spear", "combo", "thrust", "launcher", "spin", "slam", "throw", "trail", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 5.4, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 6 },
};

const WALK = 86, G = 900, TIP = 46;
const FEET = { ffx: 9, fbx: -8 };
// the spear in both hands, along angle a, pushed out by k
const grip = (a, k, extra) => ({ ...READY, ...FEET, weapon: "spear", two: true, crouch: 4, lean: 3, sa: a, fx: 5 + k * Math.cos(a), fy: -21 + k * Math.sin(a), ...extra });
const EASY = grip(-0.5, 3, { crouch: 1, lean: 0, ffx: 4, fbx: -4 });
const WALKS = [[5, -5, 0, 0], [0, 1, -6, 0], [-5, 6, 0, 0], [1, 0, 0, -6]].map(([ffx, fbx, a, b]) => ({ ...EASY, ffx, fbx, ...(a ? { ffy: a } : {}), ...(b ? { fby: b } : {}) }));
const BARE = { ...READY, crouch: 3, lean: 2, fx: 13, fy: -24, bx: 6, by: -18, ...FEET };
const UP = { ffx: 7, ffy: -9, fbx: -8, fby: -5 }; // legs, off the floor
const THRUSTS = [-0.04, -0.2, 0.12, -0.12, 0.05];

export class SpearArts {
  constructor(o = {}) {
    this.C = fit(o.palette ?? meta.options.palette, 6);
    this.R = new Rng(o.seed ?? 6);
    this.b = { x0: -146, x1: 146, y0: -130, ...(o.bounds ?? {}) };
    this.ps = new Particles({ rng: this.R, ground: () => 0, sparks: ["#ffffff", "#e4edf8", "#b7cbe4", "#7f9ac2"] });
    Object.assign(this, { skill: "combo", x: o.x ?? 0, y: 0, vx: 0, vy: 0, face: 1, ax: 0, ay: 0, st: "idle", s: 0, t: 0, n: 0, held: false, heldT: 0, buf: null, q: { ...EASY }, dark: 0, shakeT: 0, amp: 0, stop: 0, step: 0, rise: 0, spear: { st: "hand" }, lines: [], rib: [], cracks: [], seen: new Set(), a: 0 });
    this.strike = () => 0;
  }
  get busy() { return this.st !== "idle" || this.spear.st !== "hand"; }
  get air() { return this.y < -1; }
  get shake() {
    if (this.shakeT <= 0) return [0, 0];
    const f = Math.floor(this.t * 40), k = this.amp * Math.min(1, this.shakeT / 0.14);
    return [Math.round(Math.sin(f * 2.4) * k), Math.round(Math.cos(f * 3.7) * k * 0.7)];
  }
  get gauge() { return this.skill === "flurry" ? { n: 5 - Math.min(5, this.st === "thrust" ? this.n + 1 : 0), max: 5 } : { n: this.spear.st === "hand" ? 1 : 0, max: 1 }; }
  aim(x, y) { this.ax = Math.sign(x); this.ay = Math.sign(y); }
  press() { this.held = true; this.heldT = 0; this.buf = { k: "hit", x: this.ax, y: this.ay, t: this.t }; return true; }
  alt() { this.buf = { k: "throw", x: this.ax, y: this.ay, t: this.t }; return true; }
  release() { this.held = false; }
  go(st) { this.st = st; this.s = 0; this.seen = new Set(); this.did = false; }
  jolt(a, s) { this.amp = a; this.shakeT = s; }
  dust(n, dir = 0, x = this.x) { for (let i = 0; i < n; i++) this.ps.spawn(P.DUST, x + this.R.range(-6, 6), -1, (dir || this.R.sign()) * this.R.range(15, 95), this.R.range(-26, -3), this.R.range(0.25, 0.6), hex("#9a94a8"), this.R.range(2, 4.5)); }
  line(x0, y0, x1, y1, w, T = 0.2) { this.lines.push({ x0, y0, x1, y1, w, T, t: this.t }); }
  hit(x0, y0, x1, y1, o) {
    const n = this.strike({ x0, y0, x1, y1, r: 6, push: this.face, lift: 0, down: false, seen: this.seen, ...o });
    if (n) this.stop = Math.max(this.stop, o.hold ?? 0.035);
    return n;
  }

  // ---- what a press means right now
  next() {
    const b = this.buf, k = this.skill;
    if (!b || this.t - b.t > 0.4) { this.buf = null; return false; }
    if (this.spear.st === "fly" || this.spear.st === "back") return false; // wait for it
    this.buf = null;
    if (b.x && !(this.st === "thrust" && b.x === this.face)) this.face = b.x;
    if (this.spear.st === "stuck") {
      if (b.k === "throw" || b.y > 0) this.recall(); else this.follow();
      return true;
    }
    if (b.k === "throw" || k === "throw") return this.wind(b), true;
    if (k === "spin") return this.go("spin"), true;
    if (k === "vault") return this.go(this.air ? "slam" : "vault"), true;
    if (k === "launch") return this.air ? this.go("slam") : this.launch(), true;
    if (k === "combo") {
      if (b.y < 0 && this.rise < 2) return this.launch(), true;
      if (b.y > 0) return this.go(this.air ? "slam" : "vault"), true;
    }
    const last = k === "flurry" ? 5 : 3;
    this.n = this.st === "thrust" ? this.n + 1 : 0;
    if (this.n >= last && !this.air) { this.n = 0; this.go("pierce"); }
    else this.go("thrust");
    return true;
  }
  launch() { this.rise++; this.go("launch"); }
  wind(b) {
    let { x, y } = b;
    if (y > 0 && !this.air) y = 0;
    if (!x && !y) x = this.face;
    const l = Math.hypot(x, y); this.tdx = x / l; this.tdy = y / l;
    this.go("throw");
  }
  recall() { const s = this.spear; s.st = "back"; s.seen = new Set(); if (this.st === "idle" || this.st === "wait") this.go("wait"); }
  follow() {
    const s = this.spear, tx = clamp(s.x - Math.cos(s.a) * 30, this.b.x0, this.b.x1), ty = Math.min(0, s.y - Math.sin(s.a) * 30 + 20);
    if (Math.abs(tx - this.x) > 4) this.face = Math.sign(tx - this.x);
    this.fx0 = this.x; this.fy0 = this.y; this.fx1 = tx; this.fy1 = ty > -14 ? 0 : ty;
    if (!this.air) this.dust(8, -this.face);
    this.go("follow");
  }

  update(dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.t += dt; this.s += dt;
    if (this.held) this.heldT += dt;
    const s = this.s, st = this.st, F = this.face, R = this.R, have = this.spear.st === "hand";
    let want = have ? EASY : BARE, rate = 18, dark = 0, swing = false, fall = true;
    if (!this.air && st !== "launch") this.rise = 0;
    if (st === "idle" || st === "air" || st === "wait") {
      if (st !== "wait" || !this.air) {
        if (this.ax && st === "idle") { this.face = this.ax; this.step += dt * 9; want = have ? WALKS[Math.floor(this.step) & 3] : { ...BARE, ...pick(WALKS[Math.floor(this.step) & 3]) }; rate = 30; }
        this.x += this.ax * WALK * dt;
      }
      if (this.air) { want = { ...(have ? grip(0.35, 4) : BARE), ...UP }; }
      if (st === "air" && !this.air) this.go("idle");
      else if (st === "idle" && this.air) this.go("air");
      if (st === "wait" && have) this.go(this.air ? "air" : "idle");
      this.next();
    } else if (st === "thrust") {
      const a = THRUSTS[this.n % 5] + (this.air ? 0.14 : 0), out = s < 0.035 ? -9 : 15 * (1 - smooth(0.07, 0.16, s));
      want = grip(a, out, { lean: s < 0.035 ? 1 : 8, crouch: 5, ...(this.air ? UP : { ffx: 12, fbx: -11 }) }); rate = 99; dark = 0.12;
      if (this.air) { fall = false; this.vy = 12; this.y = Math.min(-2, this.y + this.vy * dt); }
      if (!this.did && s >= 0.035) {
        this.did = true;
        const c = Math.cos(a) * F, n = Math.sin(a), x0 = this.x + F * 6 + c * 6, y0 = this.y - 22 + n * 6;
        this.x += F * 3.5;
        this.line(x0, y0, x0 + c * 72, y0 + n * 72, 3.4, 0.2);
        for (const e of [-7, 6]) this.line(x0 + c * 26, y0 + e, x0 + c * 58, y0 + e * 0.7 + n * 58, 0.6, 0.14); // the ones the eye misses
        this.hit(x0, y0, x0 + c * 62, y0 + n * 62, { push: F * 0.9, lift: this.air ? 95 : 0, juggle: true, r: this.air ? 20 : 6 });
      }
      if (s > 0.1 && this.held && this.heldT > 0.3 && this.skill === "combo") this.go("spin");
      else if (s > 0.1 && this.held && this.skill === "flurry" && !this.buf) this.buf = { k: "hit", x: 0, y: 0, t: this.t };
      if (this.st === "thrust" && s > 0.1 && !this.next() && s > 0.34) this.go(this.air ? "air" : "idle");
    } else if (st === "pierce") {
      const u = clamp((s - 0.16) / 0.07);
      want = s < 0.16 ? grip(0.02, -11, { lean: -4, crouch: 9, ffx: 11, fbx: -12 }) : grip(0, 17, { lean: 12, crouch: 9, ffx: 17, fbx: -16, toeB: true }); rate = 99; dark = 0.3;
      if (s >= 0.16 && u < 1) this.x += (F * 62 / 0.07) * dt;
      if (!this.did && u >= 1) {
        this.did = true;
        const y = this.y - 21; this.line(this.x - F * 62, y, this.x + F * 92, y, 9, 0.42); this.line(this.x - F * 40, y + 8, this.x + F * 60, y + 7, 0.8, 0.3);
        this.dust(8, -F); this.jolt(3, 0.2);
        this.hit(this.x - F * 50, y, this.x + F * 74, y, { push: F * 3, lift: 130, hold: 0.07, r: 8 });
      }
      if (s > 0.34 && !this.next() && s > 0.55) this.go("idle");
    } else if (st === "spin") {
      const w = 25 * smooth(0, 0.12, s); this.a += w * dt; swing = s > 0.04; dark = 0.16;
      want = { ...READY, weapon: "spear", crouch: 3, lean: 1, fx: 12, fy: -26, sa: this.a, bx: -5, by: -20, ...(this.air ? UP : { ffx: 7 + 3 * Math.sin(s * 9), fbx: -7 + 3 * Math.sin(s * 9) }) }; rate = 99;
      this.x += this.ax * WALK * 0.95 * dt;
      if (this.air) { fall = false; this.vy = 30; this.y = Math.min(0, this.y + this.vy * dt); }
      const beat = Math.floor(s / 0.11);
      if (beat !== this.beat) { this.beat = beat; this.seen = new Set(); const x = this.x + F * 12, y = this.y - 26; this.hit(x - 44, y, x + 44, y, { r: 14, push: F * 0.7, lift: this.air ? 80 : 0, juggle: true, hold: 0.015 }); if (!this.air && beat % 2) this.dust(2); }
      if (s > 0.42 && (!this.held || s > 2.6)) { this.held = false; if (!this.next()) this.go(this.air ? "air" : "idle"); }
      else if (this.buf && s > 0.25 && this.buf.k === "throw") this.next();
      else if (s < 0.4 && this.buf) this.buf = null;
    } else if (st === "launch") {
      const u = clamp((s - 0.09) / 0.11), a = lerp(0.95, -1.5, ease.outQuad(u));
      want = s < 0.09 ? grip(0.85, 5, { crouch: 10, lean: 9, ffx: 12, fbx: -10 }) : grip(a, 11, { crouch: 2, lean: -3 * u, ...(this.air ? UP : {}) }); rate = 99; swing = s >= 0.09 && u < 1; dark = 0.18;
      if (s >= 0.09 && !this.did) { this.did = true; this.vy = this.rise > 1 ? -260 : -345; this.y = Math.min(this.y, -2); this.dust(9); this.hit(this.x + F * 6, this.y - 8, this.x + F * 52, this.y - 24, { r: 16, push: F * 0.5, lift: this.rise > 1 ? 270 : 335, hold: 0.06 }); this.jolt(1.5, 0.12); }
      if (s < 0.09) fall = !this.air;
      this.x += this.ax * 40 * dt;
      if (s > 0.24) { this.go("air"); }
    } else if (st === "slam") {
      const hang = 0.11; dark = 0.28;
      want = { ...grip(1.32, 6, { crouch: 6, lean: 9, ...UP }), fx: 7, fy: -20 }; rate = 60; fall = false;
      if (s < hang) { this.y -= 40 * dt; this.top = this.y; }
      else {
        if (!this.did) { this.did = true; this.hit(this.x + F * 16, this.y - 62, this.x + F * 22, this.y + 6, { r: 24, push: F * 0.4, down: true, hold: 0.04 }); }
        this.y += 780 * dt; this.x += (this.ax || 0) * 330 * dt; swing = true;
        this.hit(this.x, this.y - 24, this.x + F * 12, this.y + 8, { r: 14, push: F * 0.4, down: true, hold: 0 });
        if (this.y >= 0) {
          this.y = 0; this.vy = 0; const x = this.x + F * 12;
          this.seen = new Set(); this.jolt(5, 0.26); this.stop = 0.06; this.dust(12, 1, x); this.dust(12, -1, x);
          this.cracks.push({ x, t: this.t, seed: R.int(1, 1e6) });
          this.line(x - 58, -3, x + 58, -3, 4.5, 0.32); this.line(x - (this.ax || 0) * (-this.top) * 0.42, this.top - 26, x, -2, 7, 0.36);
          for (let i = 0; i < 16; i++) this.ps.spawn(P.SPARK, x, -2, R.range(-240, 240), R.range(-260, -60), R.range(0.15, 0.4));
          this.hit(x - 46, -10, x + 46, -10, { r: 12, push: F * 1.6, lift: 170, hold: 0.06 });
          this.go("land");
        }
      }
    } else if (st === "land") {
      want = { ...grip(1.2, 5, { crouch: 11, lean: 11, ffx: 13, fbx: -11 }), fx: 9, fy: -15 }; rate = 60;
      if (s > 0.13 && !this.next() && s > 0.36) this.go("idle");
    } else if (st === "vault") {
      // plant it, let it bend, and be thrown over
      const px = F * 34; dark = 0.14; fall = false;
      if (s < 0.13) { want = grip(0.75, 8, { crouch: 8, lean: 9, ffx: 13, fbx: -9 }); rate = 60; if (!this.did) { this.did = true; this.plant = this.x + px + F * 8; } }
      else {
        const u = clamp((s - 0.13) / 0.26), g = lerp(0.62, 1.9, ease.outQuad(u)), L = lerp(42, 66, u), X = this.plant - F * Math.cos(g) * L, Y = -Math.sin(g) * L;
        this.x = X; this.y = Math.min(0, Y + 18); want = { ...grip(Math.PI - g > 1.57 ? g : g, 6), ...UP, lean: 6 - 10 * u }; rate = 99; this.bent = Math.sin(Math.PI * u) * 11;
        if (u >= 1) { this.vy = -235; this.leap = F * 95; this.dust(5, 0, this.plant); this.go("over"); }
      }
    } else if (st === "over") {
      want = { ...grip(0.2 - s * 2, 6), ...UP }; rate = 40; swing = s < 0.16;
      this.x += (this.leap + this.ax * 60) * dt;
      if (this.skill === "vault" ? s > 0.26 : false) this.go("slam");
      else if (!this.air) this.go("idle");
      else if (s > 0.06) this.next();
    } else if (st === "throw") {
      const a = Math.atan2(this.tdy, Math.abs(this.tdx)); dark = 0.2;
      if (this.tdx) this.face = Math.sign(this.tdx);
      if (this.air) { fall = false; this.vy = 0; }
      if (s < 0.15) { want = { ...READY, weapon: "spear", sa: a, crouch: 5, lean: -6, fx: -6, fy: -33, bx: 13, by: -25, ...(this.air ? UP : { ffx: 11, fbx: -10 }) }; rate = 40; }
      else {
        if (!this.did) {
          this.did = true;
          const x = this.x + this.tdx * 14, y = this.y - 27 + this.tdy * 14;
          this.spear = { st: "fly", x, y, a: Math.atan2(this.tdy, this.tdx), vx: this.tdx * 1050, vy: this.tdy * 1050, x0: x, y0: y, seen: new Set(), at: this.t };
          this.jolt(1.5, 0.1);
        }
        want = { ...BARE, lean: 10, crouch: 6, fx: 17, fy: -23, bx: -8, by: -20, ...(this.air ? UP : { ffx: 13, fbx: -12 }) }; rate = 60;
        if (s > 0.24 && !this.next() && s > 0.4) this.go(this.air ? "air" : "idle");
      }
    } else if (st === "follow") {
      const u = clamp(s / 0.075); fall = false; dark = 0.3;
      this.x = lerp(this.fx0, this.fx1, u); this.y = lerp(this.fy0, this.fy1, u); want = { ...BARE, lean: 14, crouch: 7, fx: 18, fy: -24, bx: -9, by: -22, ...UP }; rate = 99;
      if (u >= 1) {
        const y = -20; this.line(this.fx0, this.fy0 + y, this.fx1, this.fy1 + y, 6, 0.36);
        this.hit(this.fx0, this.fy0 + y, this.fx1 + F * 16, this.fy1 + y, { push: F * 1.8, lift: this.air ? 150 : 60, hold: 0.05, r: 10 });
        this.spear = { st: "hand" }; this.vy = this.air ? -150 : 0; this.jolt(2.5, 0.15); this.go("catch");
        if (!this.air) this.dust(7, F);
      }
    } else if (st === "catch") {
      want = grip(-0.3, 12, { lean: 6, crouch: 7, ...(this.air ? UP : { ffx: 14, fbx: -13 }) }); rate = 60;
      if (s > 0.07 && !this.next() && s > 0.26) this.go(this.air ? "air" : "idle");
    }
    if (fall && this.y < 0) { this.vy += G * dt; this.y += this.vy * dt; if (this.y >= 0) { this.y = 0; this.vy = 0; this.dust(4); } }
    this.x = clamp(this.x, this.b.x0, this.b.x1); this.y = clamp(this.y, this.b.y0 + 30, 0);
    this.flySpear(dt);
    this.q = rate > 50 ? { ...want } : lerpPose(this.q, want, 1 - Math.exp(-rate * dt));
    this.q.weapon = want.weapon; this.q.two = want.two;
    // the ribbon the blade draws while it swings
    if (swing) {
      const h = skeleton(this.q).joints.handN, a = this.q.sa, hx = this.x + F * h[0], hy = this.y + h[1], c = Math.cos(a) * F, n = Math.sin(a);
      for (const e of this.st === "spin" ? [1, -0.42] : [1]) this.rib.push({ e, x: hx + c * TIP * e, y: Math.min(3, hy + n * TIP * e), c: c * Math.sign(e), n: n * Math.sign(e), hx, hy, L: TIP * Math.abs(e), t: this.t, id: this.st });
    }
    this.rib = this.rib.filter((r) => this.t - r.t < (r.T ?? 0.2));
    this.lines = this.lines.filter((l) => this.t - l.t < l.T);
    this.cracks = this.cracks.filter((c) => this.t - c.t < 1.8);
    this.dark += (dark - this.dark) * (1 - Math.exp(-12 * dt));
    this.ps.update(dt);
  }
  flySpear(dt) {
    const s = this.spear, b = this.b;
    if (s.st === "fly") {
      const n = Math.ceil((1050 * dt) / 6);
      for (let i = 0; i < n; i++) {
        s.x += (s.vx * dt) / n; s.y += (s.vy * dt) / n;
        this.strike({ x0: s.x, y0: s.y, x1: s.x + Math.cos(s.a) * 14, y1: s.y + Math.sin(s.a) * 14, r: 3, push: Math.cos(s.a) * 2.2, lift: 60, seen: s.seen });
        const tx = s.x + Math.cos(s.a) * 20, ty = s.y + Math.sin(s.a) * 20, far = Math.hypot(s.x - s.x0, s.y - s.y0) > 175;
        if (tx < b.x0 - 8 || tx > b.x1 + 8 || ty < b.y0 || ty > 3 || far) {
          // it bites into the floor or a wall, or hangs quivering at the end of its reach
          s.st = "stuck"; s.x = tx; s.y = ty; s.at = this.t; this.line(s.x0, s.y0, tx, ty, 4, 0.45); this.jolt(1.5, 0.1);
          for (let k = 0; k < 6; k++) this.ps.spawn(P.SPARK, tx, ty, -Math.cos(s.a) * this.R.range(40, 160) + this.R.range(-50, 50), -Math.sin(s.a) * 80 + this.R.range(-90, 20), 0.25);
          return;
        }
      }
    } else if (s.st === "stuck") { if (this.t - s.at > 4.5) this.recall(); }
    else if (s.st === "back") {
      const dx = this.x + this.face * 8 - s.x, dy = this.y - 24 - s.y, d = Math.hypot(dx, dy), v = 760 * dt;
      s.a += 30 * dt;
      if (d <= v + 6) { this.spear = { st: "hand" }; if (this.st === "wait") this.go("catch"); return; }
      const x = s.x, y = s.y; s.x += (dx / d) * v; s.y += (dy / d) * v;
      this.line(x, y, s.x, s.y, 1.6, 0.22);
      this.strike({ x0: s.x - 14, y0: s.y, x1: s.x + 14, y1: s.y, r: 8, push: Math.sign(dx) * 1.4, lift: 90, seen: s.seen });
    }
  }

  // ---- drawing
  drawBack(p, area = [-OX, -OY, W, H]) {
    const [x0, y0, w, h] = area, k = this.dark;
    if (k > 0.01) for (let y = y0; y < y0 + h; y++) { const c = y < 0 ? hex("#05040a") : hex("#080508"); for (let x = x0; x < x0 + w; x++) p.blend(x, y, c, k); }
    for (const c of this.cracks) { // where a slam landed
      const u = this.t - c.t, a = 1 - smooth(0.8, 1.8, u), R = new Rng(c.seed);
      for (let i = 0; i < 9; i++) { let x = c.x, y = 1; const d = R.range(-1, 1), L = R.range(12, 44) * ease.outCubic(clamp(u / 0.08)); for (let q = 0; q < L; q++) { x += d > 0 ? 1 : -1; if (R.chance(0.3 + 0.3 * (1 - Math.abs(d)))) y += R.chance(0.85) ? 1 : -1; p.dot(x, Math.max(1, y), hex("#08060c"), a); if (R.chance(0.2)) p.dot(x, Math.max(1, y) + 1, hex("#5a5070"), a); } }
    }
  }
  lens(p, l) {
    const C = this.C, k = (this.t - l.t) / l.T, L = Math.hypot(l.x1 - l.x0, l.y1 - l.y0) || 1, dx = (l.x1 - l.x0) / L, dy = (l.y1 - l.y0) / L, tail = smooth(0.15, 1, k);
    for (let i = tail * L; i <= L; i += 0.5) {
      const v = (i / L - tail) / Math.max(0.01, 1 - tail), w = (l.w / 2) * (1 - k * 0.8) * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v), 1.6)), 0.7);
      for (let e = -w; e <= w + 0.01; e += 0.5) { const q = w > 0.3 ? Math.abs(e) / w : 0; p.dot(l.x0 + dx * i - dy * e, l.y0 + dy * i + dx * e, q < 0.5 && k < 0.5 ? WHITE : C[clamp(Math.round(5 - q - k * 3), 1, 5)], Math.min(1, v / 0.25) * (1.3 - k)); }
    }
    if (l.w > 3) p.glowLine(lerp(l.x0, l.x1, tail), lerp(l.y0, l.y1, tail), l.x1, l.y1, 6 + l.w, C[3], 0.22 * (1 - k));
  }
  drawTrails(p, only) { // only: just the ribbons for which it says yes
    const C = this.C;
    if (!only || only === this.behind) for (const l of this.lines) this.lens(p, l);
    const last = {};
    for (const r of this.rib) {
      const b = last[r.e]; last[r.e] = r;
      if (!b || r.t - b.t > 0.03 || b.id !== r.id || (only && !only(r))) continue;
      const k = (this.t - r.t) / (r.T ?? 0.2), w = (r.w ?? 13) * (1 - k) * (r.e < 0 && !r.full ? 0.45 : 1), n = Math.ceil(Math.hypot(r.x - b.x, r.y - b.y) * 1.4) + 1;
      for (let i = 0; i < n; i++) {
        const u = i / n; let c = lerp(b.c, r.c, u), s = lerp(b.n, r.n, u); if (!r.flat) { const l = Math.hypot(c, s) || 1; c /= l; s /= l; }
        const hx = lerp(b.hx, r.hx, u), hy = lerp(b.hy, r.hy, u);
        for (let e = 0; e <= w; e += 0.6) { const q = e / (w || 1), y = hy + s * (r.L - e); if (y < 5) p.dot(hx + c * (r.L - e), y, q < 0.25 && k < 0.5 ? WHITE : C[clamp(Math.round(5 - q * 2.4 - k * 2.6), 1, 5)], 1.5 - k * 1.3); }
      }
    }
  }
  drawSpear(p) {
    const s = this.spear;
    if (s.st === "hand") return;
    const back = s.st === "back", c = Math.cos(s.a), n = Math.sin(s.a), shake = s.st === "stuck" ? Math.sin((this.t - s.at) * 60) * 2.5 * Math.exp(-(this.t - s.at) * 7) : 0, tip = back ? 28 : s.st === "stuck" ? 0 : 20;
    for (let i = 0; i <= 62; i += 0.5) {
      const d = tip - i, wob = shake * Math.pow(i / 62, 2), x = s.x + c * d - n * wob, y = s.y + n * d + c * wob;
      if (i < 11) { const w = Math.min(1.8, i * 0.4); for (let e = -w; e <= w; e += 0.5) p.px(x - n * e, y + c * e, e < 0 ? WHITE : hex("#a4afc6")); }
      else { p.px(x, y, i < 13 ? hex("#b8862a") : hex("#8a5a32")); p.px(x - n * 0.8, y + c * 0.8, hex("#5a3820")); }
    }
  }
  draw(p) {
    this.drawTrails(p);
    if (this.st === "vault" && this.s >= 0.13) { // the pole, bent like a bow under him
      const h = skeleton(this.q).joints.handN, x0 = this.plant, y0 = 0, x1 = this.x + this.face * h[0], y1 = this.y + h[1], L = Math.hypot(x1 - x0, y1 - y0) || 1;
      for (let i = -0.18; i <= 1.12; i += 0.006) { const b = Math.sin(Math.PI * clamp(i)) * this.bent, x = lerp(x0, x1, i) + ((y1 - y0) / L) * b * -this.face, y = Math.min(1, lerp(y0, y1, i) + Math.abs((x1 - x0) / L) * b * 0.4); if (i < 0) continue; p.px(x, y, i < 0.16 ? WHITE : hex("#8a5a32")); p.px(x + 1, y, i < 0.16 ? hex("#a4afc6") : hex("#5a3820")); }
    }
    this.drawSpear(p);
    const q = this.st === "vault" && this.s >= 0.13 ? { ...this.q, weapon: undefined } : this.q;
    const r = posed(q), tx = p.tx, ty = p.ty, fx = p.fx;
    p.tx = Math.round(p.toX(this.x, this.y)); p.ty = Math.round(p.toY(this.x, this.y)); p.fx = fx * this.face;
    for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);
    p.tx = tx; p.ty = ty; p.fx = fx;
    this.ps.draw(p);
  }
}
const pick = ({ ffx, ffy, fbx, fby }) => Object.fromEntries(Object.entries({ ffx, ffy, fbx, fby }).filter(([, v]) => v !== undefined));

// ---- one long string: [seconds, what, x, y]
export const STRING = [[0.3, "tap", 0, 0], [0.42, "tap", 0, 0], [0.55, "tap", 0, 0], [0.72, "tap", 0, -1], [1.12, "tap", 0, 0], [1.24, "tap", 0, 0], [1.36, "tap", 0, 0], [1.5, "tap", 0, 1], [1.95, "press", 0, 0], [2.6, "release", 0, 0], [2.68, "alt", 1, -1], [3.1, "tap", 0, 0], [3.3, "tap", 0, 1], [3.9, "aim", 0, 0]];
export function create(o) {
  const m = new SpearArts({ ...o, x: -50, bounds: { x0: -90, x1: 190, y0: -130 } }), D = meta.duration;
  let t = 0, n = 0;
  return {
    update(dt) {
      t += dt;
      for (; n < STRING.length && STRING[n][0] <= t; n++) { const [, k, x, y] = STRING[n]; m.aim(x, y); if (k === "alt") m.alt(); if (k === "tap" || k === "press") m.press(); if (k === "tap" || k === "release") m.release(); }
      m.update(dt);
    },
    drawBack(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.drawBack(p); },
    draw(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.draw(p); },
  };
}
