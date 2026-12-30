// The chain and sickle: the weapon that brings them to him. The weight flies out, bites, and then it's his choice: haul them
// in, fly to them, or swing them over his head into the floor. Up close, the sickle; all round, the whirling weight.
//
//   const m = new ChainArts({ x: 0, bounds: { x0: -230, x1: 230, y0: -130 } });
//   m.skill = "ccombo";              // or "hook" | "reel" | "fling" | "whirl2" | "sweep"
//   m.strike = (hit) => number;      // as for the spear
//   m.catch = (x, y, r, seen) => ref | null;  // what the weight has bitten: { x, ly, lvy, held }, or { x, y, pass } for an anchor; heavy: too heavy to pull, so he goes to it
//   m.marks = () => [{ x, y, ref }];          // what he may aim at
//
// In a combo: tap is two sickle cuts, a lash and a full circle; up reaps them into the air; down gathers everything in front
// (or, in the air, plunges); holding whirls; alt throws the weight. Caught: wait and they come, attack and he goes, down and
// they go over his head.
import { P, hex, clamp, lerp, smooth, ease, lerpPose, posed, skeleton, sparkle, WHITE, READY, TAU } from "../../core/index.js";
import { WEAPONS } from "../../core/rig.js";
import { SpearArts } from "./spear-arts.js";
import { KatanaArts } from "./katana-arts.js";

const W = 320, H = 180, OX = 110, OY = 150;
export const meta = {
  name: "Chain and sickle",
  desc: "A weighted chain whips out, bites and hauls the enemy in; sickle cuts, a full circle of the weight, a reaping launch, and an enemy swung overhead into the floor.",
  tags: ["kusarigama", "chain", "sickle", "hook", "pull", "grab", "combo", "whip", "crowd control", "trail", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 5.6, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 12 },
};

const S = Object.fromEntries(Object.entries({ hi: "#ffffff", a: "#ccd6e6", d: "#7a87a6", w: "#8a5a32", wd: "#4f321f", g: "#c99a3a" }).map(([k, v]) => [k, hex(v) >>> 0]));
WEAPONS.sickle ??= { draw(T) {
  for (let i = -5; i <= 15; i += 0.4) for (const k of [-0.7, 0, 0.7]) T(i, k, i > 12 ? S.g : k > 0.3 ? S.wd : S.w);
  for (let u = 0; u <= 1; u += 0.02) { const i = 13 + 7 * Math.sin(u * 2.5), k = -2 + 19 * u, w = 2.7 * Math.pow(1 - u, 0.7) + 0.2; for (let e = -w; e <= w; e += 0.4) T(i + e, k, e < -w * 0.3 ? S.hi : e < w * 0.4 ? S.a : S.d); }
} };

const WALK = 90, G = 900, FAR = 178, N = 15;
const FEET = { ffx: 9, fbx: -8 }, UP = { ffx: 7, ffy: -9, fbx: -8, fby: -5 }, LUNGE = { ffx: 14, fbx: -13 };
const pose = (sa, fx, fy, bx, by, o = {}) => ({ ...READY, weapon: "sickle", sa, fx, fy, bx, by, crouch: 4, lean: 3, armsFront: true, ...FEET, ...o });
const EASY = pose(-1.15, 9, -20, 13, -26, { crouch: 2, lean: 1, ffx: 5, fbx: -5 });
const STEPS = [[5, -5, 0, 0], [0, 1, -6, 0], [-5, 6, 0, 0], [1, 0, 0, -6]].map(([ffx, fbx, a, b]) => ({ ffx, fbx, ...(a ? { ffy: a } : {}), ...(b ? { fby: b } : {}) }));

export class ChainArts extends SpearArts {
  constructor(o = {}) {
    super({ palette: meta.options.palette, seed: 12, ...o });
    Object.assign(this, { skill: "ccombo", slashes: [], w: { x: this.x + 12, y: -24, pts: [], hot: 0 }, ref: null, spun: 0, q: { ...EASY }, rope: null, last: -9, hung: [] });
    this.catch = () => null;
    this.marks = () => [];
  }
  get busy() { return this.st !== "idle" || this.y < -1; }
  get gauge() { return this.skill === "ccombo" ? { n: this.ref ? 0 : 4 - this.n, max: 4 } : { n: this.st === "idle" ? 1 : 0, max: 1 }; }
  letGo() { for (const r of [this.ref, ...this.hung]) if (r) r.held = false; this.ref = null; this.hung = []; }
  go(st) { super.go(st); this.beat = -1; }

  next() {
    const b = this.buf, k = this.skill;
    if (!b || this.t - b.t > 0.5) { this.buf = null; return false; }
    this.buf = null;
    if (b.x) this.face = b.x;
    if (b.k === "throw" || k === "hook" || k === "reel" || k === "fling") return this.cast(b), true;
    if (k === "whirl2" && !this.air) return this.go("whirl"), true;
    if (k === "sweep") return this.go(this.air ? "plunge" : "sweep"), true;
    if (b.y < 0 && this.rise < 2) return this.reap(), true;
    if (b.y > 0) return this.go(this.air ? "plunge" : "sweep"), true;
    if (this.air) { this.n = (this.n + 1) % 2; return this.go("cut"), true; }
    this.n = this.t - this.last < 0.8 ? (this.n + 1) % 4 : 0;
    return this.go(["cut", "cut", "lash", "orbit"][this.n]), true;
  }
  // at whatever is that way, if anything is
  cast(b) {
    let x = b.x, y = b.y; if (y > 0 && !this.air) y = 0;
    let an = Math.atan2(y, x || (y ? 0 : this.face));
    if (!x && !y) { let bd = FAR; for (const m of this.marks()) { const dx = m.x - this.x, dy = m.y - (this.y - 24), d = Math.hypot(dx, dy); if (!m.ref?.pass && dx * this.face > 6 && Math.abs(dy) < Math.abs(dx) * 1.3 && d < bd) { bd = d; an = Math.atan2(dy, dx); } } }
    this.dx = Math.cos(an); this.dy = Math.sin(an); this.go("cast");
  }
  reap() {
    const F = this.face; this.rise++; this.last = this.t; this.go("reap");
    this.slashes.push({ tilt: -1.1, sy: 0.6, back: true, x: this.x + F * 8, y: this.y - 24, f: F, t: this.t + 0.05, R: 42, w: 12, T: 0.26 });
  }
  hand(joint) { const j = skeleton(this.q).joints[joint]; return [this.x + this.face * j[0], this.y + j[1]]; }

  update(dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.t += dt; this.s += dt;
    if (this.held) this.heldT += dt;
    const s = this.s, st = this.st, F = this.face, R = this.R, w = this.w;
    let want = EASY, rate = 18, dark = 0, fall = true, at = null, hot = 0;
    if (!this.air) this.rise = 0;
    const done = (a, b) => { this.last = this.t; if (s > a && !this.next() && s > b) this.go(this.air ? "air" : "idle"); };
    if (st === "idle" || st === "air") {
      if (this.ax && st === "idle") { this.face = this.ax; this.step += dt * 9; want = { ...EASY, ...STEPS[Math.floor(this.step) & 3] }; rate = 30; }
      this.x += this.ax * WALK * dt;
      if (this.air) want = { ...EASY, ...UP };
      if (st === "air" && !this.air) this.go("idle"); else if (st === "idle" && this.air) this.go("air");
      if (st === "idle" && this.t - this.last > 0.8) this.n = 0;
      if (!this.next() && this.held && this.heldT > 0.3 && this.skill === "ccombo" && !this.air) this.go("whirl");
    } else if (st === "cut") {
      const odd = this.n & 1, u = clamp((s - 0.035) / 0.05); dark = 0.1;
      want = odd ? pose(lerp(1.0, -1.5, u), lerp(12, 14, u), lerp(-14, -31, u), -4, -18) : pose(lerp(-2.2, 0.7, u), lerp(4, 17, u), lerp(-34, -18, u), -5, -18, { lean: 7, ...LUNGE }); rate = 99;
      if (this.air) { Object.assign(want, UP); fall = false; this.vy = 12; this.y = Math.min(-2, this.y + this.vy * dt); }
      if (!this.did && s > 0.035) {
        this.did = true; if (!this.air) this.x += F * 5;
        this.slashes.push({ tilt: odd ? -0.35 : 0.3, sy: 0.5, back: !!odd, x: this.x + F * 5, y: this.y - 23, f: F, t: this.t, R: 37, w: 10, T: 0.2 });
        this.hit(this.x + F * 4, this.y - 24, this.x + F * 36, this.y - 22, { r: this.air ? 21 : 11, push: F * 0.7, lift: this.air ? 95 : 0, juggle: true, hold: 0.025 });
      }
      if (s > 0.13 && this.held && this.heldT > 0.3 && this.skill === "ccombo" && !this.air) this.go("whirl"); else done(0.13, 0.32);
    } else if (st === "lash") { // behind him, then out like a whip
      const [hx, hy] = this.hand("handF"), out = clamp((s - 0.07) / 0.08), inn = smooth(0.18, 0.34, s); dark = 0.14; hot = out > 0 && inn < 0.6 ? 3.4 : 0;
      want = s < 0.07 ? pose(-1.4, 6, -22, -11, -30, { lean: -5 }) : pose(-1.6, 2, -20, 18, -25, { lean: 9, ...LUNGE }); rate = 60;
      at = s < 0.07 ? [this.x - F * 26, this.y - 38 + 60 * s] : [lerp(lerp(this.x - F * 26, this.x + F * 106, ease.outQuad(out)), hx + F * 14, inn), lerp(lerp(this.y - 36, this.y - 22, out), hy + 8, inn) - 12 * Math.sin(Math.PI * out) * (1 - inn)];
      if (!this.did && out >= 0.8) { this.did = true; this.jolt(1.5, 0.1); this.hit(this.x + F * 8, this.y - 23, this.x + F * 106, this.y - 22, { r: 9, push: F * 1.5, lift: 0, hold: 0.045 }); for (let i = 0; i < 6; i++) this.ps.spawn(P.SPARK, this.x + F * 104, this.y - 22, F * R.range(20, 180), R.range(-90, 60), R.range(0.1, 0.25)); }
      done(0.25, 0.42);
    } else if (st === "orbit" || st === "whirl") {
      // the weight round him, wider and wider, and what it touches comes inward
      const hold = st === "whirl", sp = hold ? 14 + 6 * smooth(0, 0.9, s) : TAU / 0.3, rad = hold ? lerp(40, 84, smooth(0, 0.6, s)) : 80 * smooth(0, 0.08, s); this.spun = s <= dt * 1.5 ? 0 : this.spun + sp * dt; const g = this.spun; dark = 0.18; hot = 4;
      want = pose(-1.5, 8, -17, 4 + 3 * Math.cos(g), -41, { lean: 0, crouch: 4 }); rate = 60; at = [this.x + F * Math.cos(g) * rad, this.y - 27 + Math.sin(g) * rad * 0.24]; this.wz = Math.sin(g);
      if (hold) { this.x += this.ax * WALK * 0.55 * dt; if (this.ax) want = { ...want, ...STEPS[Math.floor(s * 9) & 3] }; }
      const beat = Math.floor(g / Math.PI);
      if (beat !== this.beat) { this.beat = beat; this.seen = new Set(); const d = beat & 1 ? -F : F; this.hit(this.x + d * 12, this.y - 26, this.x + d * rad, this.y - 26, { r: 10, push: -d * 0.9, lift: hold ? 0 : 90, juggle: hold, hold: 0.02 }); }
      for (const m of this.marks()) if (!m.ref?.pass && m.ref && !m.ref.heavy && !m.ref.held && Math.abs(m.x - this.x) < rad + 12 && Math.abs(m.x - this.x) > 30 && Math.abs(m.y - this.y + 26) < 60) m.ref.x += Math.sign(this.x - m.x) * (hold ? 62 : 90) * dt;
      if (!hold) done(0.36, 0.5); else if (s > 0.45 && (!this.held || s > 3)) { this.held = false; this.n = 2; this.last = this.t; this.go("lash"); } else if (s < 0.4) this.buf = null;
    } else if (st === "cast") {
      const out = s - 0.07; dark = 0.16; hot = 3; want = s < 0.07 ? pose(-1.3, 7, -20, -11, -29, { lean: -6, ...(this.air ? UP : {}) }) : pose(-1.6, 1, -20, 17, -25 + this.dy * 10, { lean: 9, ...(this.air ? UP : LUNGE) }); rate = 60;
      if (this.dx) this.face = Math.sign(this.dx) || F;
      if (this.air) { fall = false; this.vy = 0; }
      const x0 = this.x + F * 8, y0 = this.y - 25, d = Math.max(0, out) * 1150; at = s < 0.07 ? [this.x - F * 18, this.y - 42] : [x0 + this.dx * d, y0 + this.dy * d];
      if (out > 0) {
        this.prev = this.prev === undefined || out <= dt ? 0 : this.prev;
        for (let q = this.prev; q <= d && !this.ref; q += 6) { const x = x0 + this.dx * q, y = y0 + this.dy * q, r = this.catch(x, y, 11); if (r) { this.ref = r; at = [x, y]; } }
        this.prev = d;
        if (this.ref) {
          if (!this.ref.pass) this.ref.held = true;
          this.go("caught"); this.gx = at[0]; this.gy = at[1]; this.jolt(2, 0.1); this.stop = 0.04;
          if (!this.ref.pass) this.hit(at[0] - 4, at[1], at[0] + 4, at[1], { r: 8, push: this.face * 0.6, hold: 0.04 });
          for (let i = 0; i < 8; i++) this.ps.spawn(P.SPARK, at[0], at[1], R.range(-150, 150), R.range(-150, 80), R.range(0.1, 0.3));
        } else if (d >= FAR || at[1] > -1 || at[0] < this.b.x0 - 12 || at[0] > this.b.x1 + 12) { this.go("back"); }
      }
    } else if (st === "back") { // nothing there: it comes home
      want = pose(-1.2, 8, -20, 8, -24, this.air ? UP : {}); const [hx, hy] = this.hand("handF"); const u = smooth(0, 0.16, s); at = [lerp(w.x, hx + F * 8, u * 0.4 + 0.02), lerp(w.y, hy + 6, u * 0.4 + 0.02)]; if (this.air) this.vy = Math.min(this.vy, 60);
      done(0.1, 0.2);
    } else if (st === "caught") {
      const r = this.ref, k = this.skill, anchor = r.pass; dark = 0.2; if (this.air) { fall = false; this.vy = 0; }
      want = pose(-1.6, -2, -19, 14, -24, { lean: -7, crouch: 6, ...(this.air ? UP : LUNGE) }); rate = 40; at = [anchor ? r.x : r.x - F * 6, anchor ? r.y : r.ly - 25];
      const b = this.buf; if (b && b.x && b.x !== F && b.y <= 0) b.x = 0;
      if (anchor || r.heavy || k === "reel" || (b && b.y <= 0 && b.k === "hit" && k === "ccombo")) { this.buf = null; this.sx = this.x; this.sy = this.y; this.go("zip"); }
      else if (k === "fling" || (b && b.y > 0)) { this.buf = null; if (s > 0.05) { this.dir = Math.sign(r.x - this.x) || F; this.rad = Math.hypot(r.x - this.x, 0); this.a0 = Math.atan2(r.ly - this.y + 4, r.x - this.x); this.go("fling"); } else this.buf = b ?? null; }
      else if (s > (k === "hook" ? 0.07 : 0.22)) { this.hx0 = r.x; this.hy0 = r.ly; this.go("haul"); }
    } else if (st === "haul") { // come here
      const r = this.ref, u = clamp(s / 0.15), e = ease.inQuad(u); dark = 0.18; hot = 2; want = pose(-1.9, 3, -30, lerp(12, -13, u), lerp(-24, -20, u), { lean: lerp(2, -9, u), crouch: 6, ...(this.air ? UP : LUNGE) }); rate = 60; if (this.air) { fall = false; this.vy = 0; }
      r.x = lerp(this.hx0, this.x + F * 27, e); r.ly = lerp(this.hy0, Math.min(0, this.y), e) - 16 * Math.sin(Math.PI * e); at = [r.x - F * 6, r.ly - 25];
      if (R.chance(dt * 60)) this.ps.spawn(P.DUST, r.x, -1, F * R.range(10, 60), R.range(-16, -3), 0.4, hex("#9a94a8"), 3);
      if (u >= 1) { this.letGo(); r.lvy = -150; this.jolt(1.5, 0.1); this.n = -1; this.last = this.t; this.go("home"); }
    } else if (st === "home") { want = pose(-2.2, 4, -34, -8, -20, { lean: -2, ...(this.air ? UP : LUNGE) }); rate = 60; if (this.air) this.vy = Math.min(this.vy, 10); done(0.03, 0.26);
    } else if (st === "zip") { // or he goes there
      const r = this.ref, u = clamp(s / 0.1), ry = r.pass ? r.y + 24 : r.ly; fall = false; dark = 0.26; want = pose(-0.4, 17, -26, 12, -30, { lean: 14, crouch: 6, ...UP }); rate = 99; at = [r.pass ? r.x : r.x - F * 6, r.pass ? r.y : r.ly - 25];
      const tx = r.x - F * (r.pass ? 4 : 25); this.x = lerp(this.sx, tx, u); this.y = Math.min(0, lerp(this.sy, ry, u));
      if (u >= 1) {
        this.line(this.sx, this.sy - 22, this.x, this.y - 22, 5, 0.32); this.letGo(); this.did = false; this.jolt(2.5, 0.14); this.n = 0; this.last = this.t;
        this.slashes.push({ tilt: 0.35, sy: 0.55, x: this.x + F * 5, y: this.y - 23, f: F, t: this.t, R: 42, w: 13, T: 0.26 });
        this.go("arrive"); this.hit(this.x + F * 2, this.y - 24, this.x + F * 40, this.y - 24, { r: 14, push: F * 1.6, lift: this.y < -8 ? 150 : 0, hold: 0.06 }); this.vy = this.y < -2 ? -170 : 0;
      }
    } else if (st === "arrive") { want = pose(0.8, 17, -18, -5, -20, { lean: 9, ...(this.air ? UP : LUNGE) }); rate = 60; done(0.07, 0.26);
    } else if (st === "fling") { // over his head, and down the other side
      const r = this.ref, u = clamp((s - 0.03) / 0.3), e = ease.inOutQuad(u), g = lerp(this.dir > 0 ? this.a0 : Math.PI - this.a0, -Math.PI, e), L = lerp(this.rad, 62, smooth(0, 0.5, u)); dark = 0.26; hot = 4; if (this.air) { fall = false; this.vy = 0; }
      want = pose(-1.8, lerp(6, -4, u), -24, lerp(14, -14, e), -30 - 14 * Math.sin(Math.PI * e), { lean: lerp(9, -11, e), crouch: 6, ...(this.air ? UP : LUNGE) }); rate = 60;
      r.x = clamp(this.x + this.dir * Math.cos(g) * L, this.b.x0 - 8, this.b.x1 + 8); r.ly = Math.min(0, this.y + Math.sin(g) * L * 1.15 - 4 * Math.sin(Math.PI * e)); at = [r.x, r.ly - 27];
      if (u >= 1) {
        const x = r.x; r.ly = 0; this.letGo(); r.lvy = -230; this.face = -this.dir; this.jolt(6, 0.3); this.stop = 0.08; this.cracks.push({ x, t: this.t, seed: R.int(1, 1e6) }); this.dust(13, 1, x); this.dust(13, -1, x); this.line(x - 50, -3, x + 50, -3, 6, 0.36);
        for (let i = 0; i < 18; i++) this.ps.spawn(P.SPARK, x, -3, R.range(-230, 230), R.range(-290, -60), R.range(0.15, 0.45));
        this.last = this.t; this.n = -1; this.go("flung"); this.hit(x - 34, -14, x + 34, -14, { r: 14, push: -this.dir * 2.4, lift: 220, hold: 0.09 });
      }
    } else if (st === "flung") { want = pose(-1.3, 6, -18, 15, -15, { lean: 10, crouch: 9, ...LUNGE }); rate = 60; done(0.14, 0.36);
    } else if (st === "reap") {
      const u = clamp((s - 0.04) / 0.07); want = s < 0.04 ? pose(1.2, 9, -11, -4, -18, { crouch: 9, lean: 8 }) : pose(lerp(1.2, -1.7, u), 12, lerp(-11, -39, u), -6, -22, { crouch: 1, lean: -4, ...UP }); rate = 99; dark = 0.14; hot = 2.5; at = [this.x - F * lerp(6, 26, u), this.y - lerp(10, 48, u)]; if (s < 0.04) fall = this.air;
      if (!this.did && s >= 0.04) { this.did = true; this.vy = this.rise > 1 ? -285 : -350; this.y = Math.min(this.y, -2); this.dust(7); this.jolt(1.5, 0.12); this.hit(this.x + F * 3, this.y - 14, this.x + F * 40, this.y - 32, { r: 17, push: F * 0.4, lift: this.rise > 1 ? 265 : 338, hold: 0.05 }); }
      this.x += this.ax * 40 * dt; if (s > 0.17 && !this.next() && s > 0.24) this.go("air");
    } else if (st === "sweep") { // low and wide, and everything in front comes home with it
      const out = ease.outQuad(clamp((s - 0.06) / 0.1)), inn = ease.inQuad(clamp((s - 0.17) / 0.17)); dark = 0.2; hot = 3.4; want = s < 0.17 ? pose(-1.2, 5, -14, 17, -13, { crouch: 13, lean: 10, ffx: 17, fbx: -13 }) : pose(-1.5, 4, -22, lerp(15, -12, inn), -18, { crouch: 9, lean: lerp(8, -8, inn), ...LUNGE }); rate = 60;
      const reach = 12 + 116 * out * (1 - inn) + 14 * inn; at = [this.x + F * reach, this.y - 5];
      if (!this.did && out >= 1) {
        this.did = true; const seen = this.seen; this.hit(this.x + F * 6, -9, this.x + F * 126, -9, { r: 7, push: -F * 1.2, hold: 0.04 }); this.jolt(1.5, 0.1);
        this.hung = this.marks().filter((m) => m.ref && !m.ref.pass && !m.ref.heavy && seen.has(m.ref)).map((m) => m.ref); this.hung.forEach((r) => { r.held = true; r.hx = r.x; });
      }
      this.hung.forEach((r, i) => { r.x = lerp(r.hx, this.x + F * (26 + i * 9), inn); r.ly = -9 * Math.sin(Math.PI * inn); });
      if (R.chance(dt * 90)) this.ps.spawn(P.DUST, w.x, -1, -F * R.range(-40, 60), R.range(-18, -3), 0.4, hex("#9a94a8"), 3);
      if (inn >= 1 && this.hung.length) { const h = this.hung; this.letGo(); h.forEach((r) => { r.lvy = -165; }); this.n = -1; }
      done(0.36, 0.5);
    } else if (st === "plunge") { // the weight first, then him after it
      fall = false; dark = 0.26; hot = 4; const tx = this.x + F * 22; want = pose(0.9, 14, -18, 12, -12, { crouch: 6, lean: 13, ...UP }); rate = 60;
      if (!this.did) { this.did = true; this.top = this.y; this.hit(this.x + F * 14, this.y - 60, this.x + F * 22, this.y + 6, { r: 25, push: F * 0.3, down: true, hold: 0.04 }); }
      at = [tx, lerp(this.top - 20, -3, clamp(s / 0.07))]; if (s < 0.1) this.y -= 16 * dt; else { this.y += 880 * dt; this.x += this.ax * 200 * dt; this.hit(this.x, this.y - 22, this.x + F * 24, this.y, { r: 14, push: F * 0.3, down: true, hold: 0 }); }
      if (this.y >= 0) {
        this.y = 0; this.vy = 0; this.cracks.push({ x: tx, t: this.t, seed: R.int(1, 1e6) }); this.dust(10, 1, tx); this.dust(10, -1, tx); this.jolt(4.5, 0.24); this.seen = new Set(); this.line(tx, this.top - 20, tx, -2, 6, 0.32); this.line(tx - 46, -3, tx + 46, -3, 4.5, 0.3);
        this.hit(tx - 42, -10, tx + 42, -10, { r: 12, push: F * 1.4, lift: 180, hold: 0.06 }); this.go("land");
      }
    } else if (st === "land") { want = pose(0.9, 14, -11, 13, -9, { crouch: 12, lean: 11, ...LUNGE }); rate = 60; at = [this.x + F * 22, -3]; done(0.12, 0.34); }

    if (fall && this.y < 0) { this.vy += G * dt; this.y += this.vy * dt; if (this.y >= 0) { this.y = 0; this.vy = 0; this.dust(4); } }
    this.x = clamp(this.x, this.b.x0, this.b.x1); this.y = clamp(this.y, this.b.y0 + 30, 0);
    this.q = rate > 50 ? { ...want } : lerpPose(this.q, want, 1 - Math.exp(-rate * dt)); this.q.weapon = "sickle"; this.q.armsFront = true;
    // the weight: where the move puts it, or turning idly by his hand
    const [hx, hy] = this.hand("handF");
    if (!at) { const g = this.t * 13; at = [hx + F * Math.cos(g) * 11, hy + 2 + Math.sin(g) * 11]; const k = 1 - Math.exp(-26 * dt); at = [lerp(w.x, at[0], k), lerp(w.y, at[1], k)]; }
    w.x = at[0]; w.y = Math.min(-2, at[1]); w.hot = hot; if (st !== "orbit" && st !== "whirl") this.wz = 1;
    w.pts.push([w.x, w.y, this.t, hot, this.wz]); w.pts = w.pts.filter((q) => this.t - q[2] < 0.2);
    this.swing(dt, hx, hy);
    this.lines = this.lines.filter((l) => this.t - l.t < l.T); this.slashes = this.slashes.filter((l) => this.t - l.t < l.T); this.cracks = this.cracks.filter((c) => this.t - c.t < 1.8);
    this.dark += (dark - this.dark) * (1 - Math.exp(-12 * dt));
    this.ps.update(dt);
  }
  // the chain itself: links with weight, pinned at his hand and at the end
  swing(dt, hx, hy) {
    const w = this.w; let r = this.rope;
    if (!r || Math.hypot(r[0].x - hx, r[0].y - hy) > 130) r = this.rope = Array.from({ length: N }, (_, i) => { const u = i / (N - 1), x = lerp(hx, w.x, u), y = lerp(hy, w.y, u); return { x, y, px: x, py: y }; });
    const span = Math.hypot(w.x - hx, w.y - hy), taut = ["caught", "haul", "zip", "fling", "whirl", "orbit"].includes(this.st), L = Math.max(11, span * (taut ? 1.005 : 1.09)) / (N - 1);
    for (const q of r) { const vx = (q.x - q.px) * 0.93, vy = (q.y - q.py) * 0.93; q.px = q.x; q.py = q.y; q.x += vx; q.y += vy + 520 * dt * dt; }
    for (let k = 0; k < 14; k++) {
      r[0].x = hx; r[0].y = hy; r[N - 1].x = w.x; r[N - 1].y = w.y;
      for (let i = 1; i < N; i++) { const a = r[i - 1], b = r[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-3, m = ((d - L) / d) * 0.5; a.x += dx * m; a.y += dy * m; b.x -= dx * m; b.y -= dy * m; }
      for (const q of r) if (q.y > -1) q.y = -1;
    }
    r[0].x = hx; r[0].y = hy; r[N - 1].x = w.x; r[N - 1].y = w.y;
  }

  // ---- drawing
  ribbon(p, front) { // the light behind the weight
    const C = this.C, pts = this.w.pts;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0, t0, h0] = pts[i - 1], [x1, y1, t1, h1, z] = pts[i]; if (!h0 || !h1 || (z >= 0) !== front) continue;
      const k = (this.t - t1) / 0.2, L = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / (L || 1), ny = (x1 - x0) / (L || 1), wd = h1 * (1 - k); if (L > 80) continue;
      for (let d = 0; d < L; d += 0.7) for (let e = -wd; e <= wd; e += 0.5) { const q = Math.abs(e) / (wd || 1); p.dot(lerp(x0, x1, d / L) + nx * e, lerp(y0, y1, d / L) + ny * e, k < 0.35 && q < 0.5 ? WHITE : C[clamp(Math.round(5 - k * 3 - q), 1, 5)], 1.4 - k); }
    }
  }
  links(p) {
    const r = this.rope, w = this.w; if (!r) return;
    let acc = 0;
    for (let i = 1; i < N; i++) { const a = r[i - 1], b = r[i], L = Math.hypot(b.x - a.x, b.y - a.y); for (let d = 0; d < L; d += 0.5) { const u = d / L, x = lerp(a.x, b.x, u), y = lerp(a.y, b.y, u), m = (acc + d) % 4; p.px(x, y + 1, hex("#171421")); p.px(x, y, m < 2.4 ? hex("#c3cde0") : hex("#6d7893")); } acc += L; }
    p.disc(w.x, w.y, 3.7, (d, a) => (d > 0.78 ? hex("#171421") : a < -0.6 && a > -2.4 ? hex("#e4edf8") : hex("#7f8cab")));
    if (w.hot) p.glow(w.x, w.y, 13, this.C[4], 0.35);
  }
  fx(p) { this.drawTrails(p); for (const c of this.slashes) if (this.t >= c.t) KatanaArts.prototype.crescent.call(this, p, c); this.ps.draw(p); }
  draw(p) {
    for (const l of this.lines) this.lens(p, l);
    this.ribbon(p, false); const far = this.wz < 0; if (far) this.links(p);
    const r = posed(this.q), tx = p.tx, ty = p.ty, fx = p.fx;
    p.tx = Math.round(p.toX(this.x, this.y)); p.ty = Math.round(p.toY(this.x, this.y)); p.fx = fx * this.face;
    for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);
    p.tx = tx; p.ty = ty; p.fx = fx;
    for (const c of this.slashes) if (this.t >= c.t) KatanaArts.prototype.crescent.call(this, p, c);
    this.ribbon(p, true); if (!far) this.links(p);
    if (this.st === "caught" && this.s < 0.14) sparkle(p, this.w.x, this.w.y, 12 * (1 - this.s / 0.14), WHITE, this.C[3], 0.8);
    this.ps.draw(p);
  }
}

export const STRING = [[0.3, "tap", 0, 0], [0.45, "tap", 0, 0], [0.62, "tap", 0, 0], [0.9, "tap", 0, 0], [1.4, "alt", 1, 0], [2.0, "tap", 0, -1], [2.3, "tap", 0, 0], [2.45, "tap", 0, 0], [2.6, "tap", 0, 1], [3.05, "press", 0, 0], [4.1, "release", 0, 0]];
export function create(o) {
  const m = new ChainArts({ ...o, x: -40, bounds: { x0: -100, x1: 100, y0: -130 } }), D = meta.duration;
  let t = 0, c = 0, n = 0;
  return {
    update(dt) {
      t += dt; if (m.stop <= 0) c += dt;
      for (; n < STRING.length && STRING[n][0] <= c; n++) { const [, k, x, y] = STRING[n]; m.aim(x, y); if (k === "alt") m.alt(); if (k === "tap" || k === "press") m.press(); if (k === "tap" || k === "release") m.release(); m.aim(0, 0); }
      m.update(dt);
    },
    drawBack(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.drawBack(p); },
    draw(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.draw(p); },
  };
}
