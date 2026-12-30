// The double-bladed spear: a blade at each end, so it never has to come back. Every half turn the other end is already
// cutting. It wheels, climbs, drills, flies out and home again, and comes apart into a blade for each hand.
//
//   const m = new TwinArts({ x: 0, bounds: { x0: -230, x1: 230, y0: -130 } });
//   m.skill = "tcombo";              // or "both" | "wheel" | "helix" | "disc" | "split"
//
// In a combo: tap turns it over and over, then splits it, then drives it both ways; up climbs in a spiral; down rolls through
// them (or, in the air, drills down); holding wheels; alt throws it spinning (steer it; press to call it home).
import { P, hex, clamp, lerp, smooth, ease, lerpPose, posed, skeleton, sparkle, Rng, WHITE, READY, TAU } from "../../core/index.js";
import { WEAPONS } from "../../core/rig.js";
import { SpearArts } from "./spear-arts.js";

const W = 320, H = 180, OX = 110, OY = 150;
export const meta = {
  name: "Twin-blade string",
  desc: "A double-bladed spear turned over and over, split into two for a flurry, joined to strike both ways, then a climbing spiral, a drill down and a spinning throw that comes home.",
  tags: ["double blade", "spear", "combo", "spin", "split", "boomerang", "launcher", "trail", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 5.8, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 9 },
};

const TIP = 43, S = Object.fromEntries(Object.entries({ hi: "#ffffff", a: "#ccd6e6", d: "#7a87a6", gold: "#d8a83c", wrap: "#a8323c", wrapD: "#5e1a26", rod: "#3a3448", rodD: "#231e30" }).map(([k, v]) => [k, hex(v) >>> 0]));
// one end: a broad leaf, a little curved, opposite ways at opposite ends
function leaf(T, from, len, sg, bend) {
  for (let i = 0; i <= len; i += 0.4) {
    const u = i / len, w = 3 * Math.sin(Math.PI * Math.pow(0.2 + 0.8 * u, 0.8)) + 0.25, c = bend * u * u * 3.4;
    for (let k = -w; k <= w; k += 0.4) T(sg * (from + i), c + k, k * bend < -w * 0.35 ? S.hi : Math.abs(k) < 0.4 ? S.d : S.a);
  }
  for (let k = -2.6; k <= 2.6; k += 0.4) T(sg * from, k, S.gold);
}
const rod = (T, a, b) => { for (let i = a; i <= b; i += 0.4) for (let k = -0.8; k <= 0.81; k += 0.4) T(i, k, Math.abs(i) < 9 ? (Math.floor((i + 40) / 2) % 2 ? S.wrap : S.wrapD) : k > 0.1 ? S.rodD : S.rod); };
WEAPONS.twin ??= { two: -7, draw(T) { rod(T, -27, 27); leaf(T, 27, 16, 1, 1); leaf(T, 27, 16, -1, -1); } };
WEAPONS.twinHalf ??= { draw(T) { rod(T, -4, 11); leaf(T, 11, 16, 1, 1); } };

const WALK = 88, G = 900;
const FEET = { ffx: 9, fbx: -8 }, UP = { ffx: 7, ffy: -9, fbx: -8, fby: -5 }, LUNGE = { ffx: 14, fbx: -13 };
const hold = (a, o = {}) => ({ ...READY, weapon: "twin", two: true, crouch: 4, lean: 3, sa: a, fx: 11, fy: -23, ...FEET, ...o });
const EASY = hold(-0.75, { crouch: 1, lean: 0, fx: 8, fy: -21, ffx: 4, fbx: -4 });
const WALKS = [[5, -5, 0, 0], [0, 1, -6, 0], [-5, 6, 0, 0], [1, 0, 0, -6]].map(([ffx, fbx, a, b]) => ({ ffx, fbx, ...(a ? { ffy: a } : {}), ...(b ? { fby: b } : {}) }));
const BARE = { ...READY, crouch: 3, lean: 2, fx: 13, fy: -24, bx: 6, by: -18, ...FEET };
const PAIR = (a, b, o = {}) => ({ ...READY, weapon: "twinHalf", offWeapon: "twinHalf", crouch: 6, lean: 6, sa: a, sb: b, armsFront: true, ...LUNGE, ...o });
const START = -2.2; // where a turn begins, over his shoulder

export class TwinArts extends SpearArts {
  constructor(o = {}) {
    super({ palette: meta.options.palette, seed: 9, ...o });
    Object.assign(this, { skill: "tcombo", disc: null, yaw: 0, q: { ...EASY } });
    this.behind = (r) => r.z < 0;
    this.before = (r) => !(r.z < 0);
  }
  get busy() { return this.st !== "idle" || !!this.disc || this.y < -1; }
  get gauge() { return this.skill === "tcombo" ? { n: this.disc ? 0 : 5 - this.n, max: 5 } : { n: this.disc || this.st !== "idle" ? 0 : 1, max: 1 }; }

  next() {
    const b = this.buf, k = this.skill;
    if (!b || this.t - b.t > 0.75) { this.buf = null; return false; } // long enough to press through the flurry
    if (this.disc) { this.buf = null; if (this.disc.st === "out") this.disc.st = "home"; return false; }
    this.buf = null; this.rest = 0;
    if (b.x) this.face = b.x;
    const go = (s) => { this.go(s); return true; };
    if (b.k === "throw" || k === "disc") { let y = b.y > 0 && !this.air ? 0 : b.y, x = b.x || (y ? 0 : this.face); const l = Math.hypot(x, y); this.tdx = x / l; this.tdy = y / l; return go("cast"); }
    if (k === "both" || k === "wheel" || k === "split") return go(this.air ? "flow" : k);
    if (k === "helix") return go(this.air ? "drill" : "helix");
    if (b.y < 0 && this.rise < 2) return go("helix");
    if (b.y > 0) return go(this.air ? "drill" : "roll");
    if (this.air) { this.n = 0; return go("flow"); }
    this.n = this.t - this.last < 0.8 ? (this.n + 1) % 5 : 0;
    return go(this.n < 3 ? "flow" : this.n === 3 ? "split" : "both");
  }
  // both ends draw as it turns; flat: he is turning with it held level
  ribbons(w, T, flat) {
    const F = this.face, j = skeleton(this.q).joints.handN, a = this.q.sa, hx = flat ? this.x : this.x + F * j[0], hy = this.y + j[1], L = flat ? 50 : TIP, id = this.st + this.n;
    for (const e of [1, -1]) {
      const c = Math.cos(flat ? this.yaw : a) * F * e, n = (flat ? Math.sin(this.yaw) * 0.22 : Math.sin(a)) * e, z = flat ? Math.sin(this.yaw) * e : 1;
      this.rib.push({ e, full: true, x: hx + c * L, y: Math.min(3, hy + n * L), c, n, hx, hy, L, t: this.t, id, w, T, z, flat });
    }
  }
  update(dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.t += dt; this.s += dt;
    if (this.held) this.heldT += dt;
    const s = this.s, st = this.st, F = this.face, R = this.R;
    let want = this.disc ? BARE : EASY, rate = 18, dark = 0, w = 0, life = 0.2, flat = false, fall = true;
    if (!this.air && st !== "helix") this.rise = 0;
    const done = (at, end) => { this.last = this.t; if (s > at && !this.next() && s > end) this.go(this.air ? "air" : "idle"); };
    if (st === "idle" || st === "air") {
      if (this.ax && st === "idle" && !this.disc) { this.face = this.ax; this.step += dt * 9; want = { ...want, ...WALKS[Math.floor(this.step) & 3] }; rate = 30; }
      if (!this.disc) this.x += this.ax * WALK * dt; // the arrows are the blade's while it is out
      if (this.air) want = { ...(this.disc ? BARE : hold(0.3)), ...UP };
      if (st === "air" && !this.air) this.go("idle"); else if (st === "idle" && this.air) this.go("air");
      if (st === "idle" && this.t - this.last > 0.8) this.n = 0;
      if (!this.next() && this.held && this.heldT > 0.3 && !this.disc && this.skill === "tcombo" && !this.air) this.go("wheel");
    } else if (st === "flow") {
      // half a turn, and the other end is where the first one started
      if (!this.did) { this.did = 1; this.from = this.n || this.air ? this.to ?? START : START; if (this.last < this.t - 0.5) this.from = START; this.to = this.from + Math.PI; }
      const u = clamp((s - 0.03) / 0.12), a = lerp(this.from, this.to, ease.inOutQuad(u)); dark = 0.12;
      want = hold(a, { crouch: 5, lean: 2 + 5 * u, fx: 12 + 3 * Math.sin(Math.PI * u), ...(this.air ? UP : LUNGE) }); rate = 99; w = u > 0 && u < 1 ? 15 : 0;
      if (this.air) { fall = false; this.vy = 12; this.y = Math.min(-2, this.y + this.vy * dt); }
      if (this.did === 1 && u > 0.5) { this.did = 2; if (!this.air) this.x += F * 6; this.hit(this.x + F * 6, this.y - 26, this.x + F * 48, this.y - 22, { r: this.air ? 22 : 12, push: F, lift: this.air ? 100 : 0, juggle: true, hold: 0.03 }); }
      if (s > 0.15 && this.held && this.heldT > 0.3 && this.skill === "tcombo") this.go("wheel"); else done(0.15, 0.4);
    } else if (st === "both") {
      // out in front, out behind, then a step through with all of it
      const k = s < 0.07 ? -3 : s < 0.16 ? 15 : s < 0.27 ? -13 : s < 0.36 ? -4 : 17; dark = s > 0.27 ? 0.3 : 0.16;
      want = hold(0, { fx: 7 + k, fy: -22, lean: k > 0 ? 9 : -5, crouch: 6, ...LUNGE }); rate = 99; const y = this.y - 22;
      for (const [i, at] of [[1, 0.07], [2, 0.16], [3, 0.36]]) if ((this.did || 0) < i && s >= at) {
        this.did = i; this.seen = new Set();
        const d = i === 2 ? -F : F, L = i === 3 ? 84 : 72;
        this.line(this.x + d * 4, y, this.x + d * L, y, i === 3 ? 9 : 5, i === 3 ? 0.4 : 0.24);
        if (i === 3) { this.x += F * 22; this.line(this.x - F * 4, y, this.x - F * 72, y, 7, 0.4); this.jolt(3.5, 0.2); this.dust(6, 1); this.dust(6, -1); this.hit(this.x, y, this.x - F * 60, y, { r: 9, push: -F * 2.4, lift: 130, hold: 0.05 }); }
        this.hit(this.x + d * 4, y, this.x + d * 62, y, { r: 9, push: d * (i === 3 ? 3 : 1.4), lift: i === 3 ? 170 : 0, hold: i === 3 ? 0.08 : 0.04 });
      }
      done(0.5, 0.72);
    } else if (st === "wheel" || st === "roll") {
      const roll = st === "roll", sp = roll ? 34 : 22 + 12 * smooth(0, 0.8, s); this.a += sp * dt; dark = 0.16; w = 17; life = 0.17;
      want = hold(this.a, { two: false, crouch: roll ? 9 : 4, lean: roll ? 14 : 3, fx: 15, fy: -25, bx: -7, by: -20, ...WALKS[Math.floor(s * 16) & 3] }); rate = 99;
      this.x += (roll ? F * 300 * (1 - smooth(0.25, 0.42, s)) : F * 34 + this.ax * WALK) * dt;
      const beat = Math.floor(s / 0.075);
      if (beat !== this.beat) { this.beat = beat; this.seen = new Set(); this.hit(this.x - F * 10, this.y - 24, this.x + F * 50, this.y - 24, { r: 16, push: F * 0.8, lift: roll ? 90 : 0, juggle: !roll, hold: 0.014 }); if (beat % 2) this.dust(2, -F); }
      if (R.chance(dt * 50)) this.ps.spawn(P.SPARK, this.x + F * 16, -1, -F * R.range(20, 160), R.range(-150, -30), R.range(0.1, 0.3));
      if (roll) done(0.36, 0.44); else if (s > 0.4 && (!this.held || s > 2.6)) { this.held = false; this.n = 4; this.last = this.t; if (!this.next()) this.go("both"); } else if (s < 0.35) this.buf = null;
    } else if (st === "helix") {
      // up, turning on the spot, both ends level
      if (s < 0.08) { want = hold(0, { crouch: 12, lean: 4 }); rate = 60; this.yaw = 0; if (!this.did) { this.did = 1; this.rise++; } fall = this.air; }
      else {
        if (this.did === 1) { this.did = 2; this.vy = this.rise > 1 ? -300 : -365; this.y = Math.min(this.y, -2); this.dust(8, 1); this.dust(8, -1); this.jolt(1.5, 0.12); }
        this.yaw += 27 * dt; flat = true; w = 20; life = 0.24; dark = 0.22; this.x += this.ax * 50 * dt;
        want = hold(0, { ...UP, fx: 9, fy: -25, crouch: 2, lean: 0, yaw: this.yaw }); rate = 99;
        const beat = Math.floor(this.yaw / Math.PI);
        if (beat !== this.beat) { this.beat = beat; this.seen = new Set(); this.hit(this.x - 46, this.y - 24, this.x + 46, this.y - 24, { r: 17, push: F * 0.4, lift: clamp(-this.vy + 25, 90, 360), hold: 0.018 }); }
      }
      if (s > 0.42 && !this.next() && this.vy > 20) this.go("air");
    } else if (st === "drill") {
      dark = 0.28; fall = false; this.a += 40 * dt; want = hold(this.a, { two: false, ...UP, fx: 11, fy: -17, crouch: 6, lean: 13 }); rate = 99; w = 18; life = 0.22;
      if (s < 0.1) { this.y -= 30 * dt; this.top = this.y; }
      else {
        if (!this.did) { this.did = 1; this.hit(this.x + F * 14, this.y - 62, this.x + F * 20, this.y + 4, { r: 26, push: F * 0.3, down: true, hold: 0.04 }); }
        this.y += 640 * dt; this.x += (this.ax * 260 + F * 40) * dt;
        const beat = Math.floor(s / 0.05); if (beat !== this.beat) { this.beat = beat; this.seen = new Set(); this.hit(this.x, this.y - 22, this.x + F * 34, this.y - 4, { r: 14, push: F * 0.4, down: true, hold: 0.01 }); }
        if (this.y >= 0) {
          this.y = 0; this.vy = 0; const x = this.x + F * 10; this.cracks.push({ x, t: this.t, seed: R.int(1, 1e6) }); this.dust(10, 1, x); this.dust(10, -1, x); this.jolt(4.5, 0.24); this.seen = new Set();
          for (let i = 0; i < 22; i++) this.ps.spawn(P.SPARK, x, -2, R.range(-260, 260), R.range(-280, -50), R.range(0.15, 0.45));
          this.line(x, -4, x + 62, -4, 5, 0.3); this.line(x, -4, x - 62, -4, 5, 0.3); this.hit(x - 48, -10, x + 48, -10, { r: 12, push: F * 1.4, lift: 185, hold: 0.06 }); this.go("land");
        }
      }
    } else if (st === "land") { want = hold(0.05, { crouch: 13, lean: 8, fx: 11, fy: -12, ...LUNGE }); rate = 60; done(0.12, 0.34);
    } else if (st === "cast") {
      const a = Math.atan2(this.tdy, Math.abs(this.tdx)); dark = 0.18; if (this.air) { fall = false; this.vy = 0; }
      if (s < 0.12) { this.a = a - 1.6; want = hold(a - 1.6 - 5 * s, { two: false, fx: -5, fy: -30, lean: -7, crouch: 6, ...(this.air ? UP : LUNGE) }); rate = 40; }
      else {
        if (!this.did) { this.did = 1; this.jolt(1.5, 0.1); this.disc = { st: "out", x: this.x + this.tdx * 18, y: Math.min(-38, this.y - 30 + this.tdy * 16), dx: this.tdx, dy: this.tdy, a: 0, t: this.t, beat: -1, seen: new Set(), pts: [] }; }
        want = { ...BARE, lean: 10, fx: 18, fy: -25, ...(this.air ? UP : LUNGE) }; rate = 60; if (s > 0.3) this.go(this.air ? "air" : "idle");
      }
    } else if (st === "split") {
      // apart: a blade in each hand, seven cuts, and the last two cross
      dark = 0.24; const n = Math.floor((s - 0.05) / 0.062), odd = n & 1, u = clamp(((s - 0.05) % 0.062) / 0.04);
      want = n >= 7 ? PAIR(0.9, 0.9, { fx: 17, fy: -17, bx: 13, by: -15, lean: 12, crouch: 8 }) : PAIR(odd ? -1.7 : lerp(-1.8, 0.8, u), odd ? lerp(-1.8, 0.8, u) : -1.7, odd ? { fx: 3, fy: -30, bx: 16, by: -22 } : { fx: 17, fy: -22, bx: 5, by: -30 }); rate = 99;
      if (n >= 0 && n < 7 && n !== this.beat) {
        this.beat = n; this.seen = new Set(); this.x += F * 3.5;
        const g = (odd ? -1 : 1) * (0.35 + 0.5 * R.range(0, 1)) + (n % 3 === 2 ? 1.2 : 0), cx = this.x + F * (30 + R.range(-5, 5)), cy = this.y - 25 + R.range(-6, 6), L = 27; this.line(cx - Math.cos(g) * L * F, cy - Math.sin(g) * L, cx + Math.cos(g) * L * F, cy + Math.sin(g) * L, 4, 0.22);
        this.hit(this.x + F * 6, this.y - 24, this.x + F * 42, this.y - 24, { r: 12, push: F * 0.5, lift: 70, juggle: true, hold: 0.016 });
      }
      if (n >= 7 && !this.did) {
        this.did = 1; this.seen = new Set(); this.jolt(3.5, 0.2); const cx = this.x + F * 32, cy = this.y - 26;
        for (const g of [0.72, -0.72]) this.line(cx - Math.cos(g) * 46 * F, cy - Math.sin(g) * 46, cx + Math.cos(g) * 46 * F, cy + Math.sin(g) * 46, 8, 0.4);
        this.hit(this.x + F * 6, this.y - 24, this.x + F * 56, this.y - 24, { r: 14, push: F * 2.4, lift: 150, hold: 0.07 });
      }
      if (n >= 9) { want = hold(0, { ...LUNGE }); if (!this.joined) { this.joined = this.t; } }
      if (s < 0.05) this.joined = 0;
      done(0.62, 0.84);
    }
    if (this.skill === "wheel" && st === "idle" && this.buf) this.next();
    if (fall && this.y < 0) { this.vy += G * dt; this.y += this.vy * dt; if (this.y >= 0) { this.y = 0; this.vy = 0; this.dust(4); } }
    this.x = clamp(this.x, this.b.x0, this.b.x1); this.y = clamp(this.y, this.b.y0 + 30, 0);
    if (this.disc) this.flyDisc(dt);
    const from = this.q.weapon === want.weapon && !this.q.yaw && !this.q.offWeapon === !want.offWeapon;
    this.q = rate > 50 || !from ? { ...want } : lerpPose(this.q, want, 1 - Math.exp(-rate * dt));
    this.q.weapon = want.weapon; this.q.two = want.two; if (want.yaw === undefined) delete this.q.yaw;
    if (w && (flat || this.q.weapon === "twin")) this.ribbons(w, life, flat);
    this.rib = this.rib.filter((r) => this.t - r.t < r.T);
    this.lines = this.lines.filter((l) => this.t - l.t < l.T);
    this.cracks = this.cracks.filter((c) => this.t - c.t < 1.8);
    this.dark += (dark - this.dark) * (1 - Math.exp(-12 * dt));
    this.ps.update(dt);
  }
  go(st) { super.go(st); this.beat = -1; }
  flyDisc(dt) {
    const d = this.disc, u = this.t - d.t, b = this.b; d.a += 38 * dt;
    if (d.st === "out") {
      const v = 640 * Math.max(0, 1 - u / 0.42); d.x += (d.dx * v + (u > 0.25 ? this.ax * 150 : 0)) * dt; d.y += (d.dy * v + (u > 0.25 ? this.ay * 130 : 0)) * dt;
      d.x = clamp(d.x, b.x0 - 6, b.x1 + 6); d.y = clamp(d.y, b.y0 + 24, -38);
      if (u > 1.15) d.st = "home";
    } else {
      d.v = Math.min(820, (d.v ?? 120) + 1700 * dt); const dx = this.x + this.face * 10 - d.x, dy = this.y - 24 - d.y, l = Math.hypot(dx, dy);
      if (l < d.v * dt + 8) { this.disc = null; this.caught = this.t; this.last = this.t; this.jolt(1, 0.08); if (this.st === "idle" || this.st === "air") this.q = hold(0.6); return; }
      d.x += (dx / l) * d.v * dt; d.y += (dy / l) * d.v * dt;
    }
    d.pts.push([d.x, d.y, this.t]); d.pts = d.pts.filter((q) => this.t - q[2] < 0.2);
    const beat = Math.floor(u / 0.085); if (beat !== d.beat) { d.beat = beat; d.seen = new Set(); }
    if (this.strike({ x0: d.x - 22, y0: d.y, x1: d.x + 22, y1: d.y, r: 14, push: Math.sign(d.dx || 1) * 0.5, lift: 115, seen: d.seen })) this.stop = Math.max(this.stop, 0.012);
  }
  drawDisc(p) {
    const d = this.disc, C = this.C; if (!d) return;
    for (const [x, y, t] of d.pts) { const k = (this.t - t) / 0.2; if (Math.round(t * 120) % 5 === 0) for (let i = 0; i < 90; i++) { const g = (i / 90) * TAU; p.dot(x + Math.cos(g) * 39, y + Math.sin(g) * 39, C[2], 0.55 * (1 - k)); } }
    p.shade(d.x - 42, d.y - 42, d.x + 42, d.y + 42, (x, y, out) => { // two arms of light behind two blades
      const dx = x - d.x, dy = y - d.y, r = Math.hypot(dx, dy); if (r > 40 || r < 15) return;
      let g = ((d.a - Math.atan2(dy, dx)) % Math.PI + Math.PI) % Math.PI; g /= 2.1; if (g > 1) return;
      const wd = 17 * (1 - g); if (r < 40 - wd) return; const q = (40 - r) / (wd || 1);
      out.c = q < 0.25 && g < 0.6 ? WHITE : C[clamp(Math.round(5 - q * 2.2 - g * 2.6), 1, 5)]; out.a = 1.4 - g * 1.2;
    });
    const c = Math.cos(d.a), n = Math.sin(d.a);
    for (let i = -39; i <= 39; i += 0.5) { const e = Math.abs(i), w = e > 25 ? 2.4 * Math.sin(Math.PI * clamp((e - 23) / 17)) : 0.8; for (let k = -w; k <= w; k += 0.5) p.px(d.x + c * i - n * k, d.y + n * i + c * k, e > 25 ? (k * i > 0 ? WHITE : hex("#ccd6e6")) : e < 9 ? hex("#a8323c") : hex("#3a3448")); }
    p.glow(d.x, d.y, 44, C[3], 0.2);
  }
  draw(p) {
    const C = this.C;
    this.drawTrails(p, this.behind);
    const r = posed(this.q), tx = p.tx, ty = p.ty, fx = p.fx;
    p.tx = Math.round(p.toX(this.x, this.y)); p.ty = Math.round(p.toY(this.x, this.y)); p.fx = fx * this.face;
    for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);
    p.tx = tx; p.ty = ty; p.fx = fx;
    this.drawTrails(p, this.before);
    this.drawDisc(p);
    const j = this.t - (this.joined || -9), c = this.t - (this.caught ?? -9);
    if (this.st === "split" && this.s < 0.12) sparkle(p, this.x + this.face * 11, this.y - 23, 12 * (1 - this.s / 0.12), WHITE, C[3], 0.7);
    if (this.st === "split" && j < 0.16) sparkle(p, this.x + this.face * 11, this.y - 23, 12 * (1 - j / 0.16), WHITE, C[3], 0.7);
    if (c < 0.16) sparkle(p, this.x + this.face * 10, this.y - 24, 9 * (1 - c / 0.16), WHITE, C[3], 0.6);
    this.ps.draw(p);
  }
}

export const STRING = [[0.3, "tap", 0, 0], [0.42, "tap", 0, 0], [0.58, "tap", 0, 0], [0.75, "tap", 0, 0], [1.3, "tap", 0, 0], [1.95, "tap", 0, -1], [2.4, "tap", 0, 0], [2.55, "tap", 0, 0], [2.75, "tap", 0, 1], [3.2, "alt", 1, 0], [3.3, "aim", 0, 0]];
export function create(o) {
  const m = new TwinArts({ ...o, x: -50, bounds: { x0: -60, x1: 160, y0: -130 } }), D = meta.duration;
  let t = 0, c = 0, n = 0;
  return {
    update(dt) {
      t += dt; if (m.stop <= 0) c += dt;
      for (; n < STRING.length && STRING[n][0] <= c; n++) { const [, k, x, y] = STRING[n]; m.aim(x, y); if (k === "alt") m.alt(); if (k === "tap") { m.press(); m.release(); } }
      m.update(dt);
    },
    drawBack(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.drawBack(p); },
    draw(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.draw(p); },
  };
}
